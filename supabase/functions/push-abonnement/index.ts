// Abonnement Web Push par espace (vendeur, admin, livreur).
//   GET  -> clé publique VAPID.
//   POST { action:"enregistrer", subscription:{endpoint,keys:{p256dh,auth},expirationTime} }
//   POST { action:"supprimer", endpoint }
import { ACTEUR_HERITE, ACTEUR_ROOT, json, preflight, verifyActeur } from "../_shared/auth.ts";
import { boutiqueParDefaut, getDb } from "../_shared/db.ts";
import { clePubliqueVapid, fromB64u } from "../_shared/webpush.ts";

const HOSTES = new Set([
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
]);
function endpointValide(endpoint: string): boolean {
  if (endpoint.length < 20 || endpoint.length > 2048) return false;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:") return false;
    return HOSTES.has(url.hostname)
      || url.hostname.endsWith(".notify.windows.com")
      || url.hostname.endsWith(".push.services.mozilla.com");
  } catch { return false; }
}

function clesValides(p256dh: string, auth: string): boolean {
  if (!/^[A-Za-z0-9_-]{80,120}$/.test(p256dh) || !/^[A-Za-z0-9_-]{20,40}$/.test(auth)) return false;
  try {
    const publique = fromB64u(p256dh);
    return publique.length === 65 && publique[0] === 0x04 && fromB64u(auth).length === 16;
  } catch { return false; }
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  if (req.method === "GET") {
    try { return json({ publicKey: clePubliqueVapid() }); }
    catch (error) {
      console.error("push-abonnement GET :", (error as Error).message);
      return json({ error: "Notifications non configurées" }, 503);
    }
  }
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  const db = getDb();
  const acteur = await verifyActeur(req, ["staff", "admin", "livreur"], db, { equipe: true });
  if (!acteur) return json({ error: "Non autorisé" }, 401);

  const espace = acteur.role === "staff" ? "vendeur" : acteur.role === "admin" ? "admin" : "livreur";
  const compteId = acteur.sub === ACTEUR_ROOT || acteur.sub === ACTEUR_HERITE ? null : acteur.sub;

  // deno-lint-ignore no-explicit-any
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }
  const action = String(body?.action ?? "enregistrer");

  if (action === "supprimer") {
    const endpoint = String(body?.endpoint ?? "").trim();
    if (!endpointValide(endpoint)) return json({ error: "Abonnement invalide" }, 400);
    const { error } = await db.from("push_abonnements").delete()
      .eq("endpoint", endpoint).eq("acteur_cle", acteur.sub).eq("espace", espace);
    if (error) { console.error("push-abonnement delete :", error.message); return json({ error: "Suppression impossible" }, 500); }
    return json({ ok: true, espace });
  }

  if (action !== "enregistrer") return json({ error: "Action inconnue" }, 400);
  const subscription = body?.subscription;
  const endpoint = typeof subscription?.endpoint === "string" ? subscription.endpoint.trim() : "";
  const p256dh = typeof subscription?.keys?.p256dh === "string" ? subscription.keys.p256dh.trim() : "";
  const auth = typeof subscription?.keys?.auth === "string" ? subscription.keys.auth.trim() : "";
  if (!endpointValide(endpoint)) return json({ error: "Endpoint push invalide" }, 400);
  if (!clesValides(p256dh, auth)) return json({ error: "Clés push invalides" }, 400);

  let boutiqueId: string | null = null;
  if (espace === "vendeur") {
    boutiqueId = acteur.boutique_id ?? await boutiqueParDefaut(db);
    if (!boutiqueId) return json({ error: "Aucune boutique associée à ce compte" }, 409);
  }
  if (espace === "livreur") {
    const { data: dossiers } = await db.from("livreurs_dossiers").select("id")
      .eq("compte_id", acteur.sub).eq("statut", "valide").limit(1);
    if (!dossiers?.length) return json({ error: "Compte livreur inactif ou dossier non validé" }, 403);
  }

  const expiration = subscription?.expirationTime;
  const expirationEpoch = typeof expiration === "number" && Number.isFinite(expiration) && expiration > 0
    ? Math.floor(expiration > 10_000_000_000 ? expiration / 1000 : expiration)
    : null;
  const userAgent = (req.headers.get("user-agent") ?? "").slice(0, 500) || null;
  const maintenant = new Date().toISOString();

  const { error } = await db.from("push_abonnements").upsert({
    espace,
    acteur_cle: acteur.sub,
    compte_id: compteId,
    boutique_id: boutiqueId,
    endpoint,
    p256dh,
    auth,
    expiration_epoch: expirationEpoch,
    user_agent: userAgent,
    actif: true,
    echecs: 0,
    maj_le: maintenant,
  }, { onConflict: "endpoint" });
  if (error) {
    console.error("push-abonnement upsert :", error.message);
    return json({ error: "Enregistrement impossible" }, 500);
  }
  return json({ ok: true, espace }, 201);
});
