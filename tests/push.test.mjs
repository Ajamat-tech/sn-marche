import assert from "node:assert/strict";
import { createECDH, hkdfSync, randomBytes } from "node:crypto";
import { nouvelleBase, charger, jeton, appel } from "./harness.mjs";

const b64u = (b) => Buffer.from(b).toString("base64url");
const u8 = (s) => new Uint8Array(Buffer.from(s, "base64url"));

const vapid = createECDH("prime256v1");
vapid.generateKeys();
const VAPID_PUBLIC = b64u(vapid.getPublicKey());
const VAPID_PRIVATE = b64u(vapid.getPrivateKey());
const VAPID_SUBJECT = "mailto:test@example.com";

const env = { VAPID_PUBLIC_KEY: VAPID_PUBLIC, VAPID_PRIVATE_KEY: VAPID_PRIVATE, VAPID_SUBJECT };
const envGet = globalThis.Deno.env.get;
globalThis.Deno.env.get = (k) => env[k] ?? envGet(k);

function abonnement(label, endpoint = `https://fcm.googleapis.com/wp/${label}`) {
  const ua = createECDH("prime256v1");
  ua.generateKeys();
  const auth = randomBytes(16);
  return {
    endpoint,
    p256dh: b64u(ua.getPublicKey()),
    auth: b64u(auth),
    uaPrivate: ua,
    authSecret: auth,
  };
}

function dechiffrer(sub, corps) {
  const body = new Uint8Array(corps);
  assert.equal(body[20], 65);
  const sel = body.slice(0, 16);
  const asPublic = body.slice(21, 86);
  const chiffre = body.slice(86);
  const ecdh = sub.uaPrivate.computeSecret(asPublic);
  const info = Buffer.concat([Buffer.from("WebPush: info\0"), sub.uaPrivate.getPublicKey(), asPublic]);
  const prk = Buffer.from(hkdfSync("sha256", ecdh, sub.authSecret, info, 32));
  const cek = Buffer.from(hkdfSync("sha256", prk, sel, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", prk, sel, Buffer.from("Content-Encoding: nonce\0"), 12));
  return (async () => {
    const cle = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
    const clair = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce, tagLength: 128 }, cle, chiffre));
    assert.equal(clair.at(-1), 0x02);
    return JSON.parse(Buffer.from(clair.slice(0, -1)).toString("utf8"));
  })();
}

async function verifierVapid(authorization) {
  const m = /^vapid t=([^,]+), k=(.+)$/.exec(authorization || "");
  assert.ok(m, "en-tête VAPID présent");
  assert.equal(m[2], VAPID_PUBLIC);
  const [entete, charge, signature] = m[1].split(".");
  const h = JSON.parse(Buffer.from(entete, "base64url").toString());
  const p = JSON.parse(Buffer.from(charge, "base64url").toString());
  assert.equal(h.alg, "ES256");
  assert.equal(p.aud, "https://fcm.googleapis.com");
  assert.equal(p.sub, VAPID_SUBJECT);
  assert.ok(p.exp > Date.now() / 1000);
  const cle = await crypto.subtle.importKey("raw", u8(VAPID_PUBLIC), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, cle, u8(signature), Buffer.from(`${entete}.${charge}`));
  assert.ok(ok, "signature JWT VAPID valide");
}

const BTQ = "00000000-0000-4000-8000-0000000000b1";
const STAFF = "00000000-0000-4000-8000-0000000000a1";
const ADMIN = "00000000-0000-4000-8000-0000000000a2";
const LIV = "00000000-0000-4000-8000-0000000000a3";
const SANS = "00000000-0000-4000-8000-0000000000a4";
const CMD = "00000000-0000-4000-8000-0000000000c1";
const CP = "00000000-0000-4000-8000-0000000000c2";
const SCN = "00000000-0000-4000-8000-0000000000c3";
const SCP = "00000000-0000-4000-8000-0000000000c4";
const MIS = "00000000-0000-4000-8000-0000000000c5";

function base(actif = true) {
  const db = nouvelleBase();
  db.t.boutiques = [{ id: BTQ, slug: "maison-casa", nom_public: "Maison Casa" }];
  db.t.comptes = [
    { id: STAFF, nom: "Vendeur", role: "staff", actif: true, boutique_id: BTQ },
    { id: ADMIN, nom: "Admin", role: "admin", actif: true, equipe_role: "proprietaire", boutique_id: null },
    { id: LIV, nom: "Livreur", role: "livreur", actif: true, boutique_id: null },
    { id: SANS, nom: "Sans dossier", role: "livreur", actif: true, boutique_id: null },
  ];
  db.t.livreurs_dossiers = [{ id: "00000000-0000-4000-8000-0000000000d1", compte_id: LIV, statut: "valide" }];
  db.t.push_config = [{ id: true, endpoint_url: "https://push.example.test/push-envoyer", cron_secret: "s".repeat(64), rappel_minutes: 2, actif }];
  db.t.push_abonnements = [];
  db.t.push_envois = [];
  db.t.commandes = [];
  db.t.commandes_principales = [];
  db.t.sous_commandes = [];
  db.t.missions_logistiques = [];
  return db;
}

function commande(db) {
  const maintenant = new Date().toISOString();
  db.t.commandes.push({ id: CMD, nom: "Awa", total: 6000, boutique_id: BTQ, statut: "nouvelle", created_at: maintenant });
  db.t.commandes_principales.push({ id: CP, reference: "MC-PUSH", client_nom: "Awa", client_telephone: "771111111", adresse_livraison: "Rue 10", ville_livraison: "Dakar" });
  db.t.sous_commandes.push(
    { id: SCN, reference: "SMC-NEW", statut: "nouvelle", mode_livraison: "plateforme", boutique_id: BTQ, total_a_payer_xof: 5000, commande_principale_id: CP, created_at: maintenant },
    { id: SCP, reference: "SMC-PRETE", statut: "prete", mode_livraison: "plateforme", boutique_id: BTQ, total_a_payer_xof: 7000, commande_principale_id: CP, created_at: maintenant },
  );
  db.t.missions_logistiques.push({ id: MIS, sous_commande_id: SCN, livreur_compte_id: LIV, statut: "proposee", created_at: maintenant });
}

// --- Abonnements ---
let db = base();
globalThis.__fakeDb = db;
const H = await charger("push-abonnement");
let r = await appel(H, "GET", "push-abonnement");
assert.equal(r.status, 200);
assert.equal((await r.json()).publicKey, VAPID_PUBLIC);
assert.equal((await appel(H, "POST", "push-abonnement", null, { action: "enregistrer" })).status, 401);

const vendor = abonnement("vendeur");
const admin = abonnement("admin");
const livreur = abonnement("livreur");
const sans = abonnement("sans-dossier");
const tv = await jeton({ sub: STAFF, nom: "Vendeur", role: "staff" });
const ta = await jeton({ sub: "root", nom: "Admin", role: "admin" });
const tl = await jeton({ sub: LIV, nom: "Livreur", role: "livreur" });
const ts = await jeton({ sub: SANS, nom: "Sans", role: "livreur" });
const enregistrer = (t, sub) => appel(H, "POST", "push-abonnement", t, { action: "enregistrer", subscription: { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth }, expirationTime: null } });

r = await enregistrer(tv, vendor);
assert.equal(r.status, 201);
assert.equal((await r.json()).espace, "vendeur");
r = await enregistrer(tv, vendor);
assert.equal(r.status, 201);
assert.equal(db.t.push_abonnements.length, 1, "upsert par endpoint");
let ligneVendeur = db.t.push_abonnements[0];
assert.equal(ligneVendeur.boutique_id, BTQ);
assert.equal(ligneVendeur.compte_id, STAFF);
ligneVendeur.id ??= crypto.randomUUID();

r = await enregistrer(ta, admin);
assert.equal(r.status, 201);
assert.equal((await r.json()).espace, "admin");
const ligneAdmin = db.t.push_abonnements.find((x) => x.endpoint === admin.endpoint);
assert.equal(ligneAdmin.compte_id, null);
assert.equal(ligneAdmin.boutique_id, null);
ligneAdmin.id ??= crypto.randomUUID();

r = await enregistrer(tl, livreur);
assert.equal(r.status, 201);
assert.equal((await r.json()).espace, "livreur");
const ligneLivreur = db.t.push_abonnements.find((x) => x.endpoint === livreur.endpoint);
assert.equal(ligneLivreur.boutique_id, null);
ligneLivreur.id ??= crypto.randomUUID();

assert.equal((await enregistrer(ts, sans)).status, 403, "livreur sans dossier refusé");
assert.equal((await enregistrer(tv, { ...vendor, endpoint: "https://evil.example.com/x" })).status, 400);
assert.equal((await enregistrer(tv, { ...vendor, p256dh: b64u(randomBytes(65)) })).status, 400);

r = await appel(H, "POST", "push-abonnement", tv, { action: "supprimer", endpoint: vendor.endpoint });
assert.equal(r.status, 200);
assert.equal(db.t.push_abonnements.some((x) => x.endpoint === vendor.endpoint), false, "suppression par le propriétaire");
// Ré-enregistre pour l'envoi
r = await enregistrer(tv, vendor);
assert.equal(r.status, 201);
ligneVendeur = db.t.push_abonnements.find((x) => x.endpoint === vendor.endpoint);
ligneVendeur.id ??= crypto.randomUUID();

// --- Envoi, permissions, rappels, VAPID et chiffrement ---
db = base();
commande(db);
globalThis.__fakeDb = db;
const E = await charger("push-envoyer");
const pushes = [];
globalThis.fetch = async (url, init) => { pushes.push({ url, init }); return new Response("", { status: 201 }); };
const config = db.t.push_config[0];

const vsub = abonnement("vendeur");
const asub = abonnement("admin");
const lsub = abonnement("livreur");
db.t.push_abonnements = [
  { id: "10000000-0000-4000-8000-000000000001", espace: "vendeur", acteur_cle: STAFF, compte_id: STAFF, boutique_id: BTQ, endpoint: vsub.endpoint, p256dh: vsub.p256dh, auth: vsub.auth, actif: true, echecs: 0 },
  { id: "10000000-0000-4000-8000-000000000002", espace: "admin", acteur_cle: "root", compte_id: null, boutique_id: null, endpoint: asub.endpoint, p256dh: asub.p256dh, auth: asub.auth, actif: true, echecs: 0 },
  { id: "10000000-0000-4000-8000-000000000003", espace: "livreur", acteur_cle: LIV, compte_id: LIV, boutique_id: null, endpoint: lsub.endpoint, p256dh: lsub.p256dh, auth: lsub.auth, actif: true, echecs: 0 },
];
const lancer = (secret = config.cron_secret) => appel(E, "POST", "push-envoyer", secret);
assert.equal((await lancer("mauvais")).status, 401);
r = await lancer();
assert.equal(r.status, 200);
let bilan = await r.json();
assert.ok(bilan.envoyes >= 6, JSON.stringify(bilan));
assert.equal(bilan.abonnements, 3);
assert.equal(pushes.length, bilan.envoyes);

const parEndpoint = new Map([vsub, asub, lsub].map((s) => [s.endpoint, s]));
const cles = new Set();
for (const p of pushes) {
  const sub = parEndpoint.get(String(p.url));
  assert.ok(sub, "endpoint connu");
  assert.equal(p.init.headers["Content-Encoding"], "aes128gcm");
  assert.equal(p.init.headers["TTL"], "3600");
  assert.equal(p.init.headers["Urgency"], "high");
  await verifierVapid(p.init.headers.Authorization);
  const charge = await dechiffrer(sub, p.init.body);
  assert.ok(charge.title && charge.body && charge.url);
  assert.ok(charge.data.espace && charge.data.cle);
  cles.add(charge.data.cle);
}
assert.ok(cles.has(`commande:${CMD}`));
assert.ok(cles.has(`sc:${SCN}`));
assert.ok(cles.has(`course:${SCP}:a_affecter`));
assert.ok(cles.has(`mission:${MIS}:proposee`));
assert.ok(db.t.push_envois.length >= 6);

// Deuxième passage immédiat : aucun renvoi avant le délai de rappel.
const avant = pushes.length;
r = await lancer();
bilan = await r.json();
assert.equal(bilan.envoyes, 0);
assert.ok(bilan.ignores >= 6);
assert.equal(pushes.length, avant);

// Un rappel dû repart, les autres restent ignorés.
const ligne = db.t.push_envois.find((x) => x.cle_evenement === `commande:${CMD}` && x.abonnement_id === "10000000-0000-4000-8000-000000000001");
ligne.dernier_envoi = new Date(Date.now() - 3600_000).toISOString();
r = await lancer();
bilan = await r.json();
assert.equal(bilan.rappels, 1);
assert.equal(bilan.envoyes, 1);

// Permission absente : un admin d'acquisition ne reçoit pas les commandes.
db = base();
commande(db);
db.t.comptes.find((c) => c.id === ADMIN).equipe_role = "acquisition";
const asub2 = abonnement("admin-acquisition");
db.t.push_abonnements = [{ id: "10000000-0000-4000-8000-000000000004", espace: "admin", acteur_cle: ADMIN, compte_id: ADMIN, boutique_id: null, endpoint: asub2.endpoint, p256dh: asub2.p256dh, auth: asub2.auth, actif: true, echecs: 0 }];
globalThis.__fakeDb = db;
r = await lancer();
bilan = await r.json();
assert.equal(bilan.envoyes, 0);
assert.equal(bilan.a_envoyer, 0);

// 410 : l'abonnement est désactivé et le journal le trace.
db = base();
commande(db);
db.t.sous_commandes = [];
db.t.missions_logistiques = [];
const mort = abonnement("mort");
db.t.push_abonnements = [{ id: "10000000-0000-4000-8000-000000000005", espace: "vendeur", acteur_cle: STAFF, compte_id: STAFF, boutique_id: BTQ, endpoint: mort.endpoint, p256dh: mort.p256dh, auth: mort.auth, actif: true, echecs: 0 }];
globalThis.__fakeDb = db;
globalThis.fetch = async () => new Response("gone", { status: 410 });
r = await lancer();
bilan = await r.json();
assert.equal(bilan.desactives, 1);
assert.equal(bilan.echecs, 1);
assert.equal(db.t.push_abonnements[0].actif, false);
assert.equal(db.t.push_envois.find((x) => x.abonnement_id === "10000000-0000-4000-8000-000000000005").statut, "desactive");

// Abonnement vendeur historique coupé dès qu'un compte staff actif existe.
db = base();
commande(db);
db.t.sous_commandes = [];
db.t.missions_logistiques = [];
const ancien = abonnement("heritage");
db.t.push_abonnements = [{ id: "10000000-0000-4000-8000-000000000006", espace: "vendeur", acteur_cle: "heritage", compte_id: null, boutique_id: BTQ, endpoint: ancien.endpoint, p256dh: ancien.p256dh, auth: ancien.auth, actif: true, echecs: 0 }];
globalThis.__fakeDb = db;
globalThis.fetch = async () => new Response("", { status: 201 });
r = await lancer();
bilan = await r.json();
assert.equal(bilan.abonnements, 0);
assert.equal(db.t.push_abonnements[0].actif, false);

// Configuration inactive : 503.
db = base(false);
globalThis.__fakeDb = db;
r = await lancer();
assert.equal(r.status, 503);

console.log("TOUT PASSE");
