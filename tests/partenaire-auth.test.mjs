import assert from "node:assert/strict";
import { nouvelleBase, charger, jeton, ENV } from "./harness.mjs";
import { newPinRecord, newPartnerPinRecord, hashPinPartenaire, signActeur } from "./functions/_shared/auth.ts";

const ORG1 = "00000000-0000-4000-8000-0000000000b1";
const ORG2 = "00000000-0000-4000-8000-0000000000b2";
const ORG3 = "00000000-0000-4000-8000-0000000000b3";
const ORG4 = "00000000-0000-4000-8000-0000000000b4";
const ORG5 = "00000000-0000-4000-8000-0000000000b5";
const ORG_INCONNUE = "00000000-0000-4000-8000-0000000000ff";
const P1 = "00000000-0000-4000-8000-0000000000a1";
const P2 = "00000000-0000-4000-8000-0000000000a2";
const P3 = "00000000-0000-4000-8000-0000000000a3";
const P4 = "00000000-0000-4000-8000-0000000000a4";
const VERROU = "00000000-0000-4000-8000-0000000000a5";
const STAFF = "00000000-0000-4000-8000-0000000000a6";
const ADMIN = "00000000-0000-4000-8000-0000000000a7";
const LIVREUR = "00000000-0000-4000-8000-0000000000a8";
const INACTIF = "00000000-0000-4000-8000-0000000000a9";
const P5 = "00000000-0000-4000-8000-0000000000aa";
const LEGACY = "00000000-0000-4000-8000-0000000000ab";

const db = nouvelleBase();
const pin = await newPartnerPinRecord("123456");
const pinLegacy = await newPinRecord("123456");
const mkCompte = (id, login, nom, role = "partner", extra = {}) => ({
  id, login, nom, role, equipe_role: null, actif: true,
  pin_salt: pin.salt, pin_hash: pin.hash, derniere_connexion: null, boutique_id: null,
  pin_a_changer: false, token_version: 0, ...extra,
});
db.t.comptes = [
  mkCompte(P1, "awa", "Awa Ndiaye"),
  mkCompte(P2, "moussa", "Moussa Ba"),
  mkCompte(P3, "sansboutique", "Sans Boutique"),
  mkCompte(P4, "isole", "Compte Isole"),
  mkCompte(P5, "nouveau", "Compte Nouveau", "partner", { pin_a_changer: true }),
  mkCompte(LEGACY, "legacy", "Compte Legacy", "partner", { pin_salt: pinLegacy.salt, pin_hash: pinLegacy.hash }),
  mkCompte(VERROU, "verrou", "Compte Verrou"),
  mkCompte(INACTIF, "inactif", "Compte Inactif", "partner", { actif: false }),
  mkCompte(STAFF, "vendeur1", "Vendeur", "staff"),
  mkCompte(ADMIN, "admin1", "Admin", "admin"),
  mkCompte(LIVREUR, "livreur1", "Livreur", "livreur"),
];
db.t.organisations = [
  { id: ORG1, nom: "Boutique Alpha", type: "partenaire", statut: "actif" },
  { id: ORG2, nom: "Boutique Zêta", type: "partenaire", statut: "actif" },
  { id: ORG3, nom: "Boutique Fermée", type: "partenaire", statut: "suspendu" },
  { id: ORG4, nom: "Boutique Ancienne", type: "partenaire", statut: "actif" },
  { id: ORG5, nom: "Sans Vitrine", type: null, statut: "actif" },
];
db.t.boutiques = [
  { id: "00000000-0000-4000-8000-0000000000c1", organisation_id: ORG1, slug: "alpha", nom_public: "Alpha" },
  { id: "00000000-0000-4000-8000-0000000000c2", organisation_id: ORG2, slug: "zeta", nom_public: "Zêta" },
];
const D1 = "2026-01-15T10:00:00.000Z";
const D2 = "2026-02-20T09:30:00.000Z";
const D3 = "2026-03-01T08:00:00.000Z";
db.t.membres_organisation = [
  { id: "m1", organisation_id: ORG1, compte_id: P1, role: "lecture", actif: true, created_at: D1 },
  { id: "m2", organisation_id: ORG2, compte_id: P1, role: "proprietaire", actif: true, created_at: D2 },
  { id: "m3", organisation_id: ORG3, compte_id: P1, role: "proprietaire", actif: true, created_at: "2026-01-01T00:00:00.000Z" },
  { id: "m4", organisation_id: ORG4, compte_id: P1, role: "lecture", actif: false, created_at: "2026-01-02T00:00:00.000Z" },
  { id: "m5", organisation_id: ORG1, compte_id: P2, role: "lecture", actif: true, created_at: D3 },
  { id: "m6", organisation_id: ORG5, compte_id: P3, role: "proprietaire", actif: true, created_at: D3 },
  { id: "m7", organisation_id: ORG2, compte_id: P2, role: "lecture", actif: false, created_at: D3 },
  { id: "m8", organisation_id: ORG1, compte_id: P5, role: "lecture", actif: true, created_at: D3 },
  { id: "m9", organisation_id: ORG1, compte_id: LEGACY, role: "lecture", actif: true, created_at: D3 },
];

const H = await charger("partenaire-auth");
let ipSeq = 0;
const ipNeuve = () => `10.20.0.${++ipSeq}`;
const call = (corps, opts = {}) => {
  const methode = opts.methode ?? "POST";
  const ip = opts.ip ?? ipNeuve();
  const headers = { "content-type": "application/json", "x-forwarded-for": ip, ...(opts.headers ?? {}) };
  if (opts.token) headers.authorization = "Bearer " + opts.token;
  const body = ["GET", "HEAD", "OPTIONS"].includes(methode) || corps === undefined
    ? undefined
    : (typeof corps === "string" ? corps : JSON.stringify(corps));
  return H(new Request("https://x.supabase.co/functions/v1/partenaire-auth", { method: methode, headers, body }));
};
const lectureJwt = (t) => JSON.parse(Buffer.from(t.split(".")[0].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));

assert.equal((await call(undefined, { methode: "GET" })).status, 405);
assert.equal((await call(undefined, { methode: "OPTIONS" })).status, 204);
assert.equal((await call("{")).status, 400);
assert.equal((await call("[]")).status, 400);
assert.equal((await call("null")).status, 400);
assert.equal((await call({ action: "inconnue" })).status, 401);

let r = await call({ action: "connexion" });
assert.equal(r.status, 400);
assert.equal((await r.json()).code, "identifiant_invalide");
assert.equal((await call({ login: "ab", pin: "123456" })).status, 400);
assert.equal((await call({ login: "a b c", pin: "123456" })).status, 400);
r = await call({ login: "awa" });
assert.equal(r.status, 400);
assert.equal((await r.json()).code, "pin_invalide");
for (const mauvais of ["12345", "123456789", "12345a", 123456]) {
  r = await call({ login: "awa", pin: mauvais });
  assert.equal(r.status, 400, String(mauvais));
  assert.equal((await r.json()).code, "pin_invalide");
}
r = await call({ login: "awa", pin: "123456", organisation_id: "pas-un-uuid" });
assert.equal(r.status, 400);
assert.equal((await r.json()).code, "organisation_invalide");

r = await call({ login: "vendeur1", pin: "123456" });
assert.equal(r.status, 401);
const messageEchec = (await r.json()).error;
assert.equal(messageEchec, "Identifiant ou PIN incorrect");
for (const corps of [
  { login: "admin1", pin: "123456" },
  { login: "livreur1", pin: "123456" },
  { login: "inconnu", pin: "123456" },
  { login: "inactif", pin: "123456" },
  { login: "awa", pin: "000000" },
]) {
  r = await call(corps);
  assert.equal(r.status, 401, corps.login);
  assert.equal((await r.json()).error, messageEchec);
}
const legacyAvant = db.t.comptes.find((c) => c.id === LEGACY);
assert.ok(!legacyAvant.pin_hash.startsWith("v2$"));
r = await call({ login: "legacy", pin: "123456" });
assert.equal(r.status, 401);
assert.equal((await r.json()).error, messageEchec);
assert.equal(db.t.comptes.find((c) => c.id === LEGACY).pin_hash, pinLegacy.hash);
assert.equal(db.t.comptes.find((c) => c.id === LEGACY).derniere_connexion, null);

const ipConnexion = "10.30.0.1";
const t0 = Math.floor(Date.now() / 1000);
r = await call({ login: " AWA ", pin: "123456" }, { ip: ipConnexion });
assert.equal(r.status, 200);
const t1 = Math.ceil(Date.now() / 1000);
const connexion = await r.json();
const tokenA = connexion.token;
assert.ok(tokenA);
assert.equal(connexion.nom, "Awa Ndiaye");
assert.equal(connexion.role, "partner");
assert.equal(connexion.expires_in, 28800);
assert.equal(connexion.pin_a_changer, false);
assert.deepEqual(Object.keys(connexion.compte).sort(), ["derniere_connexion", "id", "login", "nom", "role"]);
assert.equal(connexion.compte.id, P1);
assert.equal(connexion.compte.login, "awa");
assert.equal(connexion.compte.nom, "Awa Ndiaye");
assert.equal(connexion.compte.role, "partner");
assert.ok(connexion.compte.derniere_connexion);
assert.equal(db.t.comptes.find((c) => c.id === P1).derniere_connexion, connexion.compte.derniere_connexion);
assert.deepEqual(connexion.organisations, [
  { id: ORG1, nom: "Boutique Alpha", type: "partenaire", statut: "actif", role: "lecture", membre_id: "m1", depuis: D1 },
  { id: ORG2, nom: "Boutique Zêta", type: "partenaire", statut: "actif", role: "proprietaire", membre_id: "m2", depuis: D2 },
]);
assert.deepEqual(connexion.organisation_active, connexion.organisations[0]);
assert.ok(Array.isArray(connexion.permissions) && connexion.permissions.length > 0 && connexion.permissions.every((p) => typeof p === "string" && p.startsWith("partenaire.")), "permissions de l'organisation active");
const charge = lectureJwt(tokenA);
assert.equal(charge.sub, P1);
assert.equal(charge.nom, "Awa Ndiaye");
assert.equal(charge.role, "partner");
assert.equal(charge.boutique_id, null);
assert.equal(charge.token_version, 0);
assert.ok(charge.exp >= t0 + 28800 && charge.exp <= t1 + 28800);
const { token: _jeton, ...connexionSansJeton } = connexion;
const texteConnexion = JSON.stringify(connexionSansJeton);
for (const interdit of ["pin_hash", "pin_salt", "123456", pin.hash, pin.salt]) assert.equal(texteConnexion.includes(interdit), false);
assert.equal(db.t.login_attempts.filter((x) => x.ip === "partenaire-login:awa" || x.ip === "partenaire-ip:" + ipConnexion).length, 0);

r = await call({ login: "awa", pin: "123456", organisation_id: ORG2.toUpperCase() });
assert.equal(r.status, 200);
let b = await r.json();
assert.equal(b.organisation_active.id, ORG2);
assert.deepEqual(b.organisations.map((o) => o.id), [ORG1, ORG2]);
assert.equal(db.t.comptes.find((c) => c.id === P1).derniere_connexion, b.compte.derniere_connexion);

for (const org of [ORG3, ORG4]) {
  r = await call({ login: "awa", pin: "123456", organisation_id: org });
  assert.equal(r.status, 403);
  b = await r.json();
  assert.equal(b.code, "organisation_hors_portee");
  assert.equal(b.token, undefined);
}

r = await call({ login: "sansboutique", pin: "123456" });
assert.equal(r.status, 200);
const b3 = await r.json();
const tokenP3 = b3.token;
assert.equal(b3.compte.id, P3);
assert.deepEqual(b3.organisations, [{ id: ORG5, nom: "Sans Vitrine", type: null, statut: "actif", role: "proprietaire", membre_id: "m6", depuis: D3 }]);
assert.equal(b3.organisation_active.id, ORG5);
assert.equal(db.t.boutiques.some((x) => x.organisation_id === ORG5), false);

r = await call({ login: "isole", pin: "123456" });
assert.equal(r.status, 200);
const b4 = await r.json();
const tokenP4 = b4.token;
assert.equal(b4.compte.id, P4);
assert.deepEqual(b4.organisations, []);
assert.equal(b4.organisation_active, null);

r = await call({ login: "moussa", pin: "123456" });
assert.equal(r.status, 200);
const b2 = await r.json();
const tokenB = b2.token;
assert.equal(b2.compte.id, P2);
assert.equal(b2.organisations.length, 1);
assert.equal(b2.organisations[0].id, ORG1);
assert.equal(b2.organisations[0].role, "lecture");
assert.equal(b2.organisations[0].membre_id, "m5");
assert.equal(b2.organisation_active.id, ORG1);

assert.equal((await call({ action: "profil" })).status, 401);
const tStaff = await jeton({ sub: STAFF, nom: "Vendeur", role: "staff" });
const tAdmin = await jeton({ sub: ADMIN, nom: "Admin", role: "admin" });
const tLivreur = await jeton({ sub: LIVREUR, nom: "Livreur", role: "livreur" });
for (const t of [tStaff, tAdmin, tLivreur, await jeton({ sub: "fantome", nom: "Fantome", role: "partner" })]) {
  assert.equal((await call({ action: "profil" }, { token: t })).status, 401);
}
const jetonExpire = await signActeur({ sub: P1, nom: "Awa Ndiaye", role: "partner", boutique_id: null, token_version: 0 }, -10);
assert.equal((await call({ action: "profil" }, { token: jetonExpire })).status, 401);
for (const version of [undefined, -1, 1, "0"]) {
  const jetonInvalide = await signActeur({ sub: P1, nom: "Awa Ndiaye", role: "partner", boutique_id: null, token_version: version });
  assert.equal((await call({ action: "profil" }, { token: jetonInvalide })).status, 401, String(version));
}
const [chargeToken, signatureToken] = tokenA.split(".");
const altere = (chargeToken[0] === "e" ? "f" : "e") + chargeToken.slice(1) + "." + signatureToken;
assert.equal((await call({ action: "profil" }, { token: altere })).status, 401);
db.t.comptes.find((c) => c.id === P1).actif = false;
assert.equal((await call({ action: "profil" }, { token: tokenA })).status, 401);
db.t.comptes.find((c) => c.id === P1).actif = true;
assert.equal((await call({ action: "profil" }, { token: tokenA })).status, 200);

r = await call({ action: "profil" }, { token: tokenA });
assert.equal(r.status, 200);
b = await r.json();
assert.equal(b.ok, true);
assert.deepEqual(b.compte, {
  id: P1, login: "awa", nom: "Awa Ndiaye", role: "partner",
  derniere_connexion: db.t.comptes.find((c) => c.id === P1).derniere_connexion,
});
assert.deepEqual(b.organisations.map((o) => o.id), [ORG1, ORG2]);
assert.equal(b.organisation_active.id, ORG1);
const texteProfil = JSON.stringify(b);
for (const interdit of ["pin_hash", "pin_salt", pin.hash, pin.salt]) assert.equal(texteProfil.includes(interdit), false);
r = await call({ action: "profil", organisation_id: ORG2 }, { token: tokenA });
assert.equal(r.status, 200);
b = await r.json();
assert.equal(b.organisation_active.id, ORG2);
r = await call({ action: "profil", organisation_id: ORG3 }, { token: tokenA });
assert.equal(r.status, 403);
assert.equal((await r.json()).code, "organisation_hors_portee");
r = await call({ action: "profil", organisation_id: "oups" }, { token: tokenA });
assert.equal(r.status, 400);
assert.equal((await r.json()).code, "organisation_invalide");
r = await call({ action: "profil", id: P1, compte_id: P1, sub: P1 }, { token: tokenB });
assert.equal(r.status, 200);
b = await r.json();
assert.equal(b.compte.id, P2);
assert.deepEqual(b.organisations.map((o) => o.id), [ORG1]);
r = await call({ action: "profil", organisation_id: ORG2 }, { token: tokenB });
assert.equal(r.status, 403);
assert.equal((await r.json()).code, "organisation_hors_portee");
r = await call({ action: "profil" }, { token: tokenP3 });
assert.equal(r.status, 200);
b = await r.json();
assert.equal(b.organisations[0].id, ORG5);
assert.equal(b.organisation_active.id, ORG5);

assert.equal((await call({ action: "choisir_organisation", organisation_id: ORG1 })).status, 401);
for (const corps of [{ action: "choisir_organisation" }, { action: "choisir_organisation", organisation_id: "" }, { action: "choisir_organisation", organisation_id: "123" }]) {
  r = await call(corps, { token: tokenA });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).code, "organisation_invalide");
}
r = await call({ action: "choisir_organisation", organisation_id: ORG1 }, { token: tokenA });
assert.equal(r.status, 200);
b = await r.json();
assert.equal(b.ok, true);
assert.deepEqual(b.organisation, { id: ORG1, nom: "Boutique Alpha", type: "partenaire", statut: "actif", role: "lecture", membre_id: "m1", depuis: D1 });
r = await call({ action: "choisir_organisation", organisation_id: ORG2 }, { token: tokenA });
assert.equal(r.status, 200);
assert.equal((await r.json()).organisation.id, ORG2);
const journalChoix = db.t.journal.filter((j) => j.action === "organisation.choisie");
assert.equal(journalChoix.length, 2);
assert.ok(journalChoix.every((j) => j.acteur_id === P1 && j.acteur_role === "partner" && j.ressource === "organisation" && j.ressource_id === j.organisation_id && j.boutique_id === null && j.avant === null && j.apres === null));
assert.deepEqual(journalChoix.map((j) => j.organisation_id), [ORG1, ORG2]);
const journalAvantRefusChoix = db.t.journal.length;
for (const org of [ORG3, ORG4, ORG_INCONNUE]) {
  r = await call({ action: "choisir_organisation", organisation_id: org }, { token: tokenA });
  assert.equal(r.status, 403, org);
  assert.equal((await r.json()).code, "organisation_hors_portee");
}
r = await call({ action: "choisir_organisation", organisation_id: ORG2 }, { token: tokenB });
assert.equal(r.status, 403);
assert.equal((await r.json()).code, "organisation_hors_portee");
r = await call({ action: "choisir_organisation", organisation_id: ORG1 }, { token: tokenP4 });
assert.equal(r.status, 403);
assert.equal((await r.json()).code, "organisation_hors_portee");
assert.equal(db.t.journal.length, journalAvantRefusChoix);

for (let i = 0; i < 5; i++) {
  r = await call({ login: "verrou", pin: "000000" }, { ip: `10.40.0.${i + 1}` });
  assert.equal(r.status, 401);
}
assert.equal(db.t.login_attempts.filter((x) => x.ip === "partenaire-login:verrou").length, 5);
r = await call({ login: "verrou", pin: "123456" }, { ip: "10.40.0.6" });
assert.equal(r.status, 429);
assert.match((await r.json()).error, /Trop d'essais/);
assert.equal(db.t.comptes.find((c) => c.id === VERROU).derniere_connexion, null);
const ancien = new Date(Date.now() - 11 * 60 * 1000).toISOString();
for (const a of db.t.login_attempts) if (a.ip === "partenaire-login:verrou") a.created_at = ancien;
r = await call({ login: "verrou", pin: "123456" }, { ip: "10.40.0.7" });
assert.equal(r.status, 200);
assert.equal(db.t.login_attempts.filter((x) => x.ip === "partenaire-login:verrou").length, 0);
assert.ok(db.t.comptes.find((c) => c.id === VERROU).derniere_connexion);

for (let i = 0; i < 5; i++) {
  r = await call({ login: `inconnu${i}`, pin: "123456" }, { ip: "10.41.0.1" });
  assert.equal(r.status, 401);
}
assert.equal(db.t.login_attempts.filter((x) => x.ip === "partenaire-ip:10.41.0.1").length, 5);
r = await call({ login: "awa", pin: "123456" }, { ip: "10.41.0.1" });
assert.equal(r.status, 429);
assert.equal(db.t.login_attempts.filter((x) => x.ip === "partenaire-login:awa").length, 0);
r = await call({ login: "awa", pin: "123456" }, { ip: "10.41.0.2" });
assert.equal(r.status, 200);

assert.equal((await call({ action: "changer_pin", pin_actuel: "123456", nouveau_pin: "654321" })).status, 401);
assert.equal((await call({ action: "changer_pin", pin_actuel: "123456", nouveau_pin: "654321" }, { token: tStaff })).status, 401);
r = await call({ action: "changer_pin", pin_actuel: "12345", nouveau_pin: "654321" }, { token: tokenB });
assert.equal(r.status, 400);
assert.equal((await r.json()).code, "pin_invalide");
r = await call({ action: "changer_pin", pin_actuel: "123456", nouveau_pin: "1234567x" }, { token: tokenB });
assert.equal(r.status, 400);
assert.equal((await r.json()).code, "pin_invalide");
r = await call({ action: "changer_pin", pin_actuel: "123456", nouveau_pin: "123456" }, { token: tokenB });
assert.equal(r.status, 400);
assert.equal((await r.json()).code, "pin_identique");
assert.equal(db.t.login_attempts.filter((x) => x.ip === "partenaire-pin:" + P2).length, 0);

const hashInitialP2 = db.t.comptes.find((c) => c.id === P2).pin_hash;
const journalP2AvantEchecs = db.t.journal.length;
for (let i = 0; i < 5; i++) {
  r = await call({ action: "changer_pin", pin_actuel: "000000", nouveau_pin: "654321" }, { token: tokenB });
  assert.equal(r.status, 401);
}
r = await call({ action: "changer_pin", pin_actuel: "123456", nouveau_pin: "654321" }, { token: tokenB });
assert.equal(r.status, 429);
assert.equal(db.t.journal.length, journalP2AvantEchecs);
assert.equal(db.t.comptes.find((c) => c.id === P2).pin_hash, hashInitialP2);
assert.equal(db.t.login_attempts.filter((x) => x.ip === "partenaire-pin:" + P2).length, 5);
for (const a of db.t.login_attempts) if (a.ip === "partenaire-pin:" + P2) a.created_at = ancien;
r = await call({ action: "changer_pin", pin_actuel: "123456", nouveau_pin: "98765432" }, { token: tokenB });
assert.equal(r.status, 200);
assert.equal((await r.json()).ok, true);
assert.equal(db.t.journal.length, journalP2AvantEchecs + 1);
assert.equal(db.t.journal.at(-1).action, "compte.pin");
let compteP2 = db.t.comptes.find((c) => c.id === P2);
assert.notEqual(compteP2.pin_salt, pin.salt);
assert.notEqual(compteP2.pin_hash, hashInitialP2);
assert.match(compteP2.pin_hash, /^v2\$/);
assert.equal(compteP2.pin_hash, await hashPinPartenaire("98765432", compteP2.pin_salt));
assert.equal(db.t.login_attempts.filter((x) => x.ip === "partenaire-pin:" + P2).length, 0);
const journalPin = db.t.journal.filter((j) => j.action === "compte.pin" && j.acteur_id === P2);
assert.equal(journalPin.length, 1);
assert.equal(journalPin[0].acteur_nom, "Moussa Ba");
assert.equal(journalPin[0].acteur_role, "partner");
assert.equal(journalPin[0].ressource, "compte");
assert.equal(journalPin[0].ressource_id, P2);
assert.equal(journalPin[0].avant, null);
assert.deepEqual(journalPin[0].apres, { login: "moussa", origine: "partenaire" });
assert.equal(journalPin[0].boutique_id, null);
const texteJournalPin = JSON.stringify(db.t.journal);
for (const interdit of ["98765432", "123456", compteP2.pin_hash, compteP2.pin_salt]) assert.equal(texteJournalPin.includes(interdit), false);

r = await call({ login: "moussa", pin: "123456" });
assert.equal(r.status, 401);
r = await call({ login: "moussa", pin: "98765432" });
assert.equal(r.status, 200);
const b2bis = await r.json();
assert.equal(b2bis.pin_a_changer, false);
const tokenB2 = b2bis.token;

r = await call({ action: "pin", pin_actuel: "98765432", nouveau_pin: "1234567" }, { token: tokenB2 });
assert.equal(r.status, 200);
compteP2 = db.t.comptes.find((c) => c.id === P2);
assert.equal(compteP2.pin_hash, await hashPinPartenaire("1234567", compteP2.pin_salt));
assert.equal(compteP2.token_version, 2);
assert.equal((await call({ action: "profil" }, { token: tokenB2 })).status, 401);
r = await call({ login: "moussa", pin: "98765432" });
assert.equal(r.status, 401);
r = await call({ login: "moussa", pin: "1234567" });
assert.equal(r.status, 200);
const tokenB3 = (await r.json()).token;
assert.equal((await call({ action: "profil" }, { token: tokenB3 })).status, 200);

const tokenLegacy = await signActeur({ sub: LEGACY, nom: "Compte Legacy", role: "partner", boutique_id: null, token_version: 0 });
r = await call({ action: "changer_pin", pin_actuel: "123456", nouveau_pin: "654321" }, { token: tokenLegacy });
assert.equal(r.status, 401);
assert.equal((await r.json()).error, "PIN actuel incorrect");
assert.equal(db.t.comptes.find((c) => c.id === LEGACY).pin_hash, pinLegacy.hash);
assert.equal(db.t.comptes.find((c) => c.id === LEGACY).token_version, 0);

r = await call({ action: "changer_pin", pin_actuel: "123456", nouveau_pin: "654321" }, { token: tokenA });
assert.equal(r.status, 200);
const compteP1 = db.t.comptes.find((c) => c.id === P1);
assert.match(compteP1.pin_hash, /^v2\$/);
assert.equal(compteP1.pin_hash, await hashPinPartenaire("654321", compteP1.pin_salt));
assert.equal(compteP1.token_version, 1);
assert.equal((await call({ action: "profil" }, { token: tokenA })).status, 401);
r = await call({ login: "awa", pin: "123456" });
assert.equal(r.status, 401);
r = await call({ login: "awa", pin: "654321" });
assert.equal(r.status, 200);
const tokenA2 = (await r.json()).token;
assert.equal((await call({ action: "profil" }, { token: tokenA2 })).status, 200);

r = await call({ login: "nouveau", pin: "123456" });
assert.equal(r.status, 200);
const b5 = await r.json();
assert.equal(b5.compte.id, P5);
assert.equal(b5.pin_a_changer, true);
const tokenP5 = b5.token;
assert.equal(lectureJwt(tokenP5).token_version, 0);
for (const corps of [
  { action: "profil" },
  { action: "choisir_organisation", organisation_id: ORG1 },
  { action: "deconnexion" },
  { action: "inconnue" },
]) {
  r = await call(corps, { token: tokenP5 });
  assert.equal(r.status, 403, corps.action);
  assert.equal((await r.json()).code, "pin_a_changer");
}
r = await call({ action: "x".repeat(500) }, { token: tokenP5 });
assert.equal(r.status, 403);
assert.equal((await r.json()).code, "pin_a_changer");
let journalP5 = db.t.journal.filter((j) => j.acteur_id === P5);
const blocagesP5 = journalP5.filter((j) => j.action === "session.bloquee");
assert.equal(blocagesP5.length, 5);
assert.deepEqual(blocagesP5.map((j) => j.apres), [
  { action: "profil", motif: "pin_a_changer" },
  { action: "choisir_organisation", motif: "pin_a_changer" },
  { action: "deconnexion", motif: "pin_a_changer" },
  { action: "inconnue", motif: "pin_a_changer" },
  { action: "inconnue", motif: "pin_a_changer" },
]);
assert.ok(blocagesP5.every((j) => j.ressource === "session" && j.ressource_id === null && j.avant === null && j.boutique_id === null && j.acteur_role === "partner"));
assert.equal(JSON.stringify(journalP5).includes("x".repeat(10)), false);
assert.equal(journalP5.some((j) => j.action === "compte.pin"), false);
const journalP5AvantPin = db.t.journal.length;
r = await call({ action: "changer_pin", pin_actuel: "000000", nouveau_pin: "246810" }, { token: tokenP5 });
assert.equal(r.status, 401);
assert.equal(db.t.journal.length, journalP5AvantPin);
let compteP5 = db.t.comptes.find((c) => c.id === P5);
assert.equal(compteP5.token_version, 0);
r = await call({ action: "changer_pin", pin_actuel: "123456", nouveau_pin: "246810" }, { token: tokenP5 });
assert.equal(r.status, 200);
assert.equal(db.t.journal.length, journalP5AvantPin + 1);
assert.equal(db.t.journal.at(-1).action, "compte.pin");
assert.equal(db.t.journal.at(-1).acteur_id, P5);
compteP5 = db.t.comptes.find((c) => c.id === P5);
assert.equal(compteP5.pin_a_changer, false);
assert.equal(compteP5.token_version, 1);
assert.equal((await call({ action: "profil" }, { token: tokenP5 })).status, 401);
r = await call({ login: "nouveau", pin: "123456" });
assert.equal(r.status, 401);
r = await call({ login: "nouveau", pin: "246810" });
assert.equal(r.status, 200);
const b5bis = await r.json();
assert.equal(b5bis.pin_a_changer, false);
assert.equal(lectureJwt(b5bis.token).token_version, 1);
const tokenP5b = b5bis.token;
assert.equal((await call({ action: "profil" }, { token: tokenP5b })).status, 200);

assert.equal((await call({ action: "deconnexion" })).status, 401);
r = await call({ action: "deconnexion" }, { token: tokenP4 });
assert.equal(r.status, 200);
assert.deepEqual(await r.json(), { ok: true });
const journalDeconnexion = db.t.journal.filter((j) => j.action === "deconnexion" && j.acteur_id === P4);
assert.equal(journalDeconnexion.length, 1);
assert.equal(journalDeconnexion[0].ressource, "session");
assert.equal(journalDeconnexion[0].acteur_role, "partner");
assert.equal(journalDeconnexion[0].boutique_id, null);
assert.equal(db.t.comptes.find((c) => c.id === P4).token_version, 1);
assert.equal((await call({ action: "profil" }, { token: tokenP4 })).status, 401);
r = await call({ action: "inconnue" }, { token: tokenP4 });
assert.equal(r.status, 401);
r = await call({ login: "isole", pin: "123456" });
assert.equal(r.status, 200);
const tokenP4b = (await r.json()).token;
r = await call({ action: "inconnue" }, { token: tokenP4b });
assert.equal(r.status, 400);
assert.equal((await r.json()).error, "Action inconnue");

const journalConnexions = db.t.journal.filter((j) => j.action === "connexion");
assert.ok(journalConnexions.length >= 6);
assert.ok(journalConnexions.every((j) => j.acteur_role === "partner" && j.ressource === "session" && j.ressource_id === null && j.boutique_id === null && Object.hasOwn(j, "organisation_id")));
assert.ok(journalConnexions.some((j) => j.acteur_id === P1 && j.acteur_nom === "Awa Ndiaye"));
const connexionsP1 = journalConnexions.filter((j) => j.acteur_id === P1);
assert.equal(connexionsP1[0].organisation_id, ORG1);
assert.equal(connexionsP1[1].organisation_id, ORG2);
assert.ok(connexionsP1.slice(2).every((j) => j.organisation_id === ORG1));
assert.ok(journalConnexions.filter((j) => j.acteur_id === P2).every((j) => j.organisation_id === ORG1));
assert.ok(journalConnexions.filter((j) => j.acteur_id === P3).every((j) => j.organisation_id === ORG5));
assert.ok(journalConnexions.filter((j) => j.acteur_id === P4).every((j) => j.organisation_id === null));
assert.ok(db.t.journal.filter((j) => j.action === "organisation.choisie").every((j) => j.organisation_id === j.ressource_id));
const texteJournal = JSON.stringify(db.t.journal);
for (const interdit of ["123456", "654321", "98765432", "1234567", "246810", "pin_hash", "pin_salt"]) assert.equal(texteJournal.includes(interdit), false);

// A2 — panne de login_attempts : refus fermé, sans connexion ni écriture du compte.
const fromOrigine = db.from;
const compteIsoleAvant = db.t.comptes.find((c) => c.id === P4).derniere_connexion;
db.from = (t) => {
  if (t !== "login_attempts") return fromOrigine(t);
  return {
    select() { return this; }, eq() { return this; }, gte() { return this; },
    then(res, rej) { return Promise.resolve({ data: null, count: null, error: { message: "panne de lecture simulée" } }).then(res, rej); },
  };
};
r = await call({ login: "isole", pin: "123456" }, { ip: "10.60.0.1" });
assert.equal(r.status, 429);
assert.equal((await r.json()).token, undefined);
assert.equal(db.t.comptes.find((c) => c.id === P4).derniere_connexion, compteIsoleAvant);
db.from = (t) => {
  if (t !== "login_attempts") return fromOrigine(t);
  return {
    select() { return { eq() { return { gte() { return Promise.resolve({ count: 0, error: null }); } }; } }; },
    insert() { return Promise.resolve({ data: null, error: { message: "panne d'écriture simulée" } }); },
  };
};
r = await call({ login: "isole", pin: "000000" }, { ip: "10.60.0.2" });
assert.equal(r.status, 500);
assert.equal((await r.json()).error, "Erreur serveur");
assert.equal(db.t.comptes.find((c) => c.id === P4).derniere_connexion, compteIsoleAvant);
db.from = fromOrigine;

// A3 — l'adresse de confiance est Cloudflare, sinon la dernière entrée XFF.
r = await call({ login: "inconnu-a3", pin: "123456" }, { headers: { "cf-connecting-ip": "10.70.0.1", "x-forwarded-for": "198.51.100.1, 10.70.0.2" } });
assert.equal(r.status, 401);
assert.equal(db.t.login_attempts.filter((x) => x.ip === "partenaire-ip:10.70.0.1").length, 1);
assert.equal(db.t.login_attempts.some((x) => x.ip.includes("10.70.0.2") || x.ip.includes("198.51.100.1")), false);
r = await call({ login: "inconnu-a3", pin: "123456" }, { headers: { "cf-connecting-ip": "", "x-forwarded-for": "198.51.100.1, 10.70.0.2" } });
assert.equal(r.status, 401);
assert.equal(db.t.login_attempts.filter((x) => x.ip === "partenaire-ip:10.70.0.2").length, 1);
assert.equal(db.t.login_attempts.some((x) => x.ip.includes("198.51.100.1")), false);
r = await call({ login: "inconnu-a3", pin: "123456" }, { headers: { "cf-connecting-ip": "", "x-forwarded-for": " , " } });
assert.equal(r.status, 401);
assert.equal(db.t.login_attempts.filter((x) => x.ip === "partenaire-ip:inconnue").length, 1);

// A4 — le poivre est obligatoire, même pour un ancien hash sans préfixe.
const pepperInitial = ENV.PIN_PEPPER;
ENV.PIN_PEPPER = "";
r = await call({ login: "isole", pin: "123456" }, { ip: "10.71.0.1" });
assert.equal(r.status, 500);
assert.equal((await r.json()).error, "Configuration serveur incomplète");
assert.equal(db.t.login_attempts.some((x) => x.ip === "partenaire-ip:10.71.0.1"), false);
r = await call({ login: "awa", pin: "123456" }, { ip: "10.71.0.2" });
assert.equal(r.status, 500);
r = await call({ login: "legacy", pin: "123456" }, { ip: "10.71.0.3" });
assert.equal(r.status, 500);
r = await call({ action: "changer_pin", pin_actuel: "123456", nouveau_pin: "135790" }, { token: tokenP5b });
assert.equal(r.status, 500);
assert.equal((await r.json()).error, "Configuration serveur incomplète");
ENV.PIN_PEPPER = pepperInitial;
assert.match(compteP1.pin_hash, /^v2\$/);
assert.equal(await hashPinPartenaire("654321", compteP1.pin_salt) === compteP1.pin_hash, true);

console.log("partenaire-auth.test OK");
