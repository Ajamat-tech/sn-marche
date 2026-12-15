// Web Push sans dépendance npm : VAPID (ES256) et chiffrement aes128gcm (RFC 8291/8188).

const enc = new TextEncoder();

export type AbonnementPush = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

export type ResultatPush = {
  ok: boolean;
  status: number;
  detail: string;
};

const B64U = /^[A-Za-z0-9_-]+$/;

export function b64u(buf: ArrayBuffer | Uint8Array): string {
  return btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromB64u(value: string): Uint8Array {
  if (!B64U.test(value)) throw new Error("Base64url invalide");
  const pad = "=".repeat((4 - (value.length % 4)) % 4);
  const bin = atob(value.replace(/-/g, "+").replace(/_/g, "/") + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function concat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) { out.set(part, offset); offset += part.length; }
  return out;
}

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Variable d'environnement manquante : ${name}`);
  return value;
}

export function clePubliqueVapid(): string {
  const publique = env("VAPID_PUBLIC_KEY");
  if (fromB64u(publique).length !== 65) throw new Error("VAPID_PUBLIC_KEY invalide");
  return publique;
}

async function hkdf(ikm: Uint8Array, salt: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info },
    key,
    length * 8,
  ));
}

type CleVapid = { privateKey: CryptoKey; publique: string };
let vapidCache: CleVapid | null = null;

async function cleVapid(): Promise<CleVapid> {
  if (vapidCache) return vapidCache;
  const publique = clePubliqueVapid();
  const privee = fromB64u(env("VAPID_PRIVATE_KEY"));
  if (privee.length !== 32) throw new Error("VAPID_PRIVATE_KEY invalide");
  const brut = fromB64u(publique);
  const privateKey = await crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC", crv: "P-256", ext: true,
      d: b64u(privee),
      x: b64u(brut.slice(1, 33)),
      y: b64u(brut.slice(33, 65)),
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  vapidCache = { privateKey, publique };
  return vapidCache;
}

const jwtCache = new Map<string, { jeton: string; expire: number }>();

async function vapidAuthorization(endpoint: string): Promise<string> {
  const aud = new URL(endpoint).origin;
  const maintenant = Math.floor(Date.now() / 1000);
  const cache = jwtCache.get(aud);
  if (cache && cache.expire > maintenant + 60) return `vapid t=${cache.jeton}, k=${(await cleVapid()).publique}`;
  const { privateKey, publique } = await cleVapid();
  const sujet = env("VAPID_SUBJECT");
  if (!/^(mailto:|https:)/.test(sujet)) throw new Error("VAPID_SUBJECT doit être un mailto: ou https:");
  const entete = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const expire = maintenant + 12 * 3600;
  const charge = b64u(enc.encode(JSON.stringify({ aud, exp: expire, sub: sujet })));
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    privateKey,
    enc.encode(`${entete}.${charge}`),
  );
  const jeton = `${entete}.${charge}.${b64u(signature)}`;
  jwtCache.set(aud, { jeton, expire });
  return `vapid t=${jeton}, k=${publique}`;
}

/** Chiffre un message JSON pour un abonnement (aes128gcm, sans padding). */
export async function chiffrerPush(abonnement: AbonnementPush, charge: unknown): Promise<Uint8Array> {
  const uaPublic = fromB64u(abonnement.p256dh);
  const authSecret = fromB64u(abonnement.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) throw new Error("Clé p256dh invalide");
  if (authSecret.length !== 16) throw new Error("Secret auth invalide");

  const paire = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", paire.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, paire.privateKey, 256));

  const info = concat(enc.encode("WebPush: info\0"), uaPublic, asPublic);
  const prk = await hkdf(ecdh, authSecret, info, 32);
  const sel = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(prk, sel, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(prk, sel, enc.encode("Content-Encoding: nonce\0"), 12);

  const clair = concat(enc.encode(JSON.stringify(charge)), new Uint8Array([0x02]));
  const aes = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce, tagLength: 128 }, aes, clair));

  const entete = new Uint8Array(16 + 4 + 1 + 65);
  entete.set(sel, 0);
  new DataView(entete.buffer).setUint32(16, 4096, false);
  entete[20] = 65;
  entete.set(asPublic, 21);
  return concat(entete, chiffre);
}

/** Envoie une notification. Les endpoints expirés (404/410) doivent être désactivés par l'appelant. */
export async function envoyerPush(abonnement: AbonnementPush, charge: unknown): Promise<ResultatPush> {
  try {
    const corps = await chiffrerPush(abonnement, charge);
    const reponse = await fetch(abonnement.endpoint, {
      method: "POST",
      headers: {
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        "Authorization": await vapidAuthorization(abonnement.endpoint),
        "TTL": "3600",
        "Urgency": "high",
      },
      body: corps,
    });
    const detail = (await reponse.text().catch(() => "")).slice(0, 300);
    return { ok: reponse.ok, status: reponse.status, detail };
  } catch (error) {
    return { ok: false, status: 0, detail: String((error as Error)?.message ?? error).slice(0, 300) };
  }
}
