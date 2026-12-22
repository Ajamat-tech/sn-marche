// Utilitaires partagés : CORS, réponses JSON, PIN (PBKDF2) et jeton signé (HMAC-SHA256).

const enc = new TextEncoder();

export function env(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`Variable d'environnement manquante : ${name}`);
  return v;
}

export function corsHeaders(): Record<string, string> {
  // Production : ALLOWED_ORIGIN obligatoire. Sans elle, aucun site web n'est autorisé (sauf ALLOW_ANY_ORIGIN=1, pour les tests).
  const origine = Deno.env.get("ALLOWED_ORIGIN") ?? (Deno.env.get("ALLOW_ANY_ORIGIN") === "1" ? "*" : "");
  if (!origine) console.error("ALLOWED_ORIGIN non défini : les requêtes depuis un navigateur seront bloquées");
  return {
    ...(origine ? { "Access-Control-Allow-Origin": origine } : {}),
    "Access-Control-Allow-Headers": "authorization, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
  };
}

export function json(body: unknown, status = 200, cacheControl = "no-store"): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(), "Content-Type": "application/json; charset=utf-8", "Cache-Control": cacheControl },
  });
}

export function preflight(req: Request): Response | null {
  return req.method === "OPTIONS" ? new Response(null, { status: 204, headers: corsHeaders() }) : null;
}

export function clientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const fwd = (req.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((partie) => partie.trim())
    .filter(Boolean);
  return fwd.at(-1) ?? "inconnue";
}

const b64u = (buf: ArrayBuffer | Uint8Array): string =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const fromB64u = (s: string): Uint8Array => {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

const hex = (buf: ArrayBuffer): string =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

// Comparaison en temps constant (évite les attaques par chronométrage).
export function safeEqual(a: string, b: string): boolean {
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** Empreinte PBKDF2 d'un PIN (même algorithme que scripts/hash-pin.mjs). */
export async function hashPin(pin: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100_000 },
    key,
    256,
  );
  return hex(bits);
}

export function pinPepper(): string {
  return env("PIN_PEPPER");
}

async function hashPinPartenaireAvec(pin: string, salt: string, pepper: string): Promise<string> {
  const pepperKey = await crypto.subtle.importKey("raw", enc.encode(pepper), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", pepperKey, enc.encode(pin));
  const key = await crypto.subtle.importKey("raw", signature, "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100_000 },
    key,
    256,
  );
  return "v2$" + hex(bits);
}

export async function hashPinPartenaire(pin: string, salt: string): Promise<string> {
  return hashPinPartenaireAvec(pin, salt, pinPepper());
}

export async function newPartnerPinRecord(pin: string): Promise<{ salt: string; hash: string }> {
  const pepper = pinPepper();
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)).buffer);
  return { salt, hash: await hashPinPartenaireAvec(pin, salt, pepper) };
}

export async function pinPartenaireMatches(pin: string, salt: string, hash: string): Promise<boolean> {
  const pepper = pinPepper();
  if (hash.startsWith("v2$")) {
    return safeEqual(await hashPinPartenaireAvec(pin, salt, pepper), hash);
  }
  return safeEqual(await hashPin(pin, salt), hash);
}

export type Role = "vendeur" | "admin";

/** Génère salt + empreinte pour un nouveau PIN (utilisé par admin-comptes). */
export async function newPinRecord(pin: string): Promise<{ salt: string; hash: string }> {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)).buffer);
  return { salt, hash: await hashPin(pin, salt) };
}

// deno-lint-ignore no-explicit-any
/** Vérifie le PIN du compte principal (admin) ou du PIN partagé hérité (vendeur), via secrets ou table `acces`. */
export async function pinMatches(pin: string, role: Role, db?: any): Promise<boolean> {
  let salt: string | undefined, hash: string | undefined;
  if (db) {
    // PIN modifié depuis l'espace admin : prioritaire sur les secrets d'environnement.
    const { data } = await db.from("acces").select("*").eq("role", role);
    if (data && data[0]) { salt = data[0].salt; hash = data[0].hash; }
  }
  const prefix = role.toUpperCase();
  salt ??= env(`${prefix}_PIN_SALT`);
  hash ??= env(`${prefix}_PIN_HASH`);
  return safeEqual(await hashPin(pin, salt!), hash!);
}

const hmacKey = (usages: KeyUsage[]) =>
  crypto.subtle.importKey("raw", enc.encode(env("TOKEN_SECRET")), { name: "HMAC", hash: "SHA-256" }, false, usages);

/** Profils actifs : admin (tout), staff (commandes + stock), livreur (missions assignées) et partner (espace partenaire). */
export type Profil = "staff" | "admin" | "livreur" | "partner";
export type Acteur = { sub: string; nom: string; role: Profil; boutique_id?: string | null; token_version?: number; pin_a_changer?: boolean };

/** Compte principal (PIN en secret d'environnement) et PIN partagé hérité (tant qu'aucun compte staff n'existe). */
export const ACTEUR_ROOT = "root";
export const ACTEUR_HERITE = "heritage";

/** Jeton signé : base64url(payload).base64url(signature), valable `ttlSeconds`. */
export async function signActeur(a: Acteur, ttlSeconds = 12 * 3600): Promise<string> {
  const payload = b64u(enc.encode(JSON.stringify({ ...a, exp: Math.floor(Date.now() / 1000) + ttlSeconds })));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(["sign"]), enc.encode(payload));
  return `${payload}.${b64u(sig)}`;
}

/**
 * Retourne l'acteur du jeton s'il est valide, autorisé et que son compte est toujours actif
 * (un compte désactivé perd l'accès immédiatement, sans attendre l'expiration du jeton).
 * `opts.equipe` : la fonction relève de l'espace admin et accepte les membres d'équipe même si elle admet aussi « staff ».
 */
// deno-lint-ignore no-explicit-any
export async function verifyActeur(req: Request, allowed: Profil[], db: any, opts?: { equipe?: boolean }): Promise<Acteur | null> {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!m) return null;
  const [payload, sig] = m[1].split(".");
  if (!payload || !sig) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(["verify"]), fromB64u(sig), enc.encode(payload));
    if (!ok) return null;
    const d = JSON.parse(new TextDecoder().decode(fromB64u(payload)));
    if (typeof d.exp !== "number" || d.exp <= Date.now() / 1000) return null;
    if (typeof d.sub !== "string" || !allowed.includes(d.role)) return null;
    const acteur: Acteur = { sub: d.sub, nom: String(d.nom ?? ""), role: d.role, boutique_id: typeof d.boutique_id === "string" ? d.boutique_id : null };
    if (d.sub === ACTEUR_ROOT) return acteur.role === "admin" ? acteur : null;
    if (d.sub === ACTEUR_HERITE) {
      const { data } = await db.from("comptes").select("id").eq("role", "staff").eq("actif", true);
      return !data || data.length === 0 ? acteur : null; // le PIN partagé s'éteint dès qu'un compte staff existe
    }
    const { data } = await db.from("comptes").select("*").eq("id", d.sub);
    const c = data?.[0];
    if (!(c && c.actif && c.role === d.role)) return null;
    // Un membre d'équipe (rôle autre que propriétaire) n'agit que dans l'espace admin : jamais dans l'espace vendeur.
    if (c.role === "admin" && c.equipe_role && c.equipe_role !== "proprietaire" && !opts?.equipe && allowed.includes("staff")) return null;
    if (c.role === "partner") {
      const version = Number.isInteger(d.token_version) ? d.token_version : -1;
      const versionCompte = Number.isInteger(c.token_version) ? c.token_version : 0;
      if (version < 0 || version !== versionCompte) return null;
      return { sub: c.id, nom: c.nom, role: c.role, boutique_id: null, token_version: versionCompte, pin_a_changer: c.pin_a_changer === true };
    }
    return { sub: c.id, nom: c.nom, role: c.role, boutique_id: c.boutique_id ?? null };
  } catch {
    return null;
  }
}
