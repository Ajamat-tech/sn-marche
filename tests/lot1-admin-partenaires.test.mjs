import assert from "node:assert/strict";
import { nouvelleBase, charger, jeton, appel } from "./harness.mjs";
import { readFileSync } from "node:fs";
import { hashPinPartenaire } from "./functions/_shared/auth.ts";
import { ROLES_PARTENAIRE } from "./functions/_shared/permissions.ts";

// L'onglet Partenaires d'admin.html : mêmes rôles que le serveur, aucun innerHTML, console ni stockage.
const ecran = readFileSync(new URL("../admin.html", import.meta.url), "utf8").split("/* ===== PARTENAIRES ===== */")[1].split("/* ===== INITIALISATION ===== */")[0];
assert.deepEqual(new Function("return " + ecran.match(/const ROLES_PARTENAIRE = (\{.*?\});/)[1])(), Object.fromEntries(Object.entries(ROLES_PARTENAIRE).map(([k, v]) => [k, v.libelle])));
assert.doesNotMatch(ecran, /\.innerHTML|insertAdjacentHTML|console\.|store\.|Storage/);

const ORG1 = "10000000-0000-4000-8000-000000000001";
const ORG2 = "10000000-0000-4000-8000-000000000002";
const ORG_INCONNUE = "10000000-0000-4000-8000-0000000000ff";
const ADMIN = "20000000-0000-4000-8000-000000000001";
const ACQ = "20000000-0000-4000-8000-000000000002";
const LECT = "20000000-0000-4000-8000-000000000003";
const STAFF = "20000000-0000-4000-8000-000000000004";
const UUID_INCONNU = "20000000-0000-4000-8000-0000000000ff";

const db = nouvelleBase();
db.t.organisations = [
  { id: ORG1, nom: "Organisation Un", type: "partenaire", statut: "actif", metadata: {}, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" },
  { id: ORG2, nom: "Organisation Deux", type: "partenaire", statut: "actif", metadata: {}, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" },
];
db.t.comptes = [
  { id: ADMIN, login: "admin.part", nom: "Admin Partenaires", role: "admin", actif: true, equipe_role: null },
  { id: ACQ, login: "acq.part", nom: "Acquisition", role: "admin", equipe_role: "acquisition", actif: true },
  { id: LECT, login: "lect.part", nom: "Lecture", role: "admin", equipe_role: "lecture", actif: true },
  { id: STAFF, login: "staff.part", nom: "Staff", role: "staff", actif: true },
];
db.t.boutiques = [{ id: "00000000-0000-4000-8000-0000000000b0", slug: "boutique-part", nom_public: "Boutique Part", organisation_id: ORG1, est_boutique_proprietaire: true }];

const h = await charger("admin-partenaires");
const tAdmin = await jeton({ sub: ADMIN, nom: "Admin Partenaires", role: "admin" });
const tAcq = await jeton({ sub: ACQ, nom: "Acquisition", role: "admin" });
const tLect = await jeton({ sub: LECT, nom: "Lecture", role: "admin" });
const tStaff = await jeton({ sub: STAFF, nom: "Staff", role: "staff" });
const rq = (methode, url, jetonStr, corps) => appel(h, methode, "admin-partenaires" + url, jetonStr, corps);
const get = (jetonStr, url = "") => rq("GET", url, jetonStr);
const post = (jetonStr, corps) => rq("POST", "", jetonStr, corps);
const compte = (login) => db.t.comptes.find((c) => c.login === login);
const membre = (organisationId, compteId) => db.t.membres_organisation.find((m) => m.organisation_id === organisationId && m.compte_id === compteId);
const dernierJournal = () => db.t.journal.at(-1);
const nbJournaux = () => db.t.journal.length;
const ajouterFixture = (id, login, connexion = null) => {
  db.t.comptes.push({
    id, login, nom: `Fixture ${login}`, role: "partner", actif: true, equipe_role: null,
    pin_a_changer: false, token_version: 0, pin_salt: "sel", pin_hash: "hash", derniere_connexion: connexion,
  });
  db.t.membres_organisation.push({
    id: crypto.randomUUID(), organisation_id: ORG1, compte_id: id, role: "lecture", actif: true,
    created_at: "2026-01-01T00:00:00.000Z",
  });
};

// Preflight et authentification
assert.equal((await rq("OPTIONS", "", null)).status, 204);
assert.equal((await get(null)).status, 401);
assert.equal((await get(tStaff)).status, 401);
assert.equal((await post(null, {})).status, 401);
assert.equal((await post(tStaff, {})).status, 401);
assert.equal((await rq("DELETE", "", tAdmin)).status, 405);
assert.equal((await post(tAdmin, "{")).status, 400);
assert.equal((await post(tAdmin, "[]")).status, 400);
assert.equal((await get(tLect)).status, 403);
assert.equal((await rq("GET", "", tLect)).status, 403);
let r = await get(tAcq);
assert.equal(r.status, 200);
assert.deepEqual(await r.json(), []);
r = await post(tLect, { action: "creer", organisation_id: ORG1, login: "refuse.part", nom: "Refusé", role: "lecture" });
assert.equal(r.status, 403);
assert.equal((await r.json()).code, "permission_refusee");
assert.equal((await post(tAcq, {})).status, 400);

// Création : validations
const nbComptes = db.t.comptes.length;
assert.equal((await post(tAcq, { action: "creer", login: "sans.org", nom: "Sans Org", role: "lecture" })).status, 400);
assert.equal((await post(tAcq, { action: "creer", organisation_id: "pas-un-uuid", login: "mauvaise.org", nom: "X", role: "lecture" })).status, 400);
assert.equal((await post(tAcq, { action: "creer", organisation_id: ORG_INCONNUE, login: "absente.org", nom: "X", role: "lecture" })).status, 404);
assert.equal((await post(tAcq, { action: "creer", organisation_id: ORG1, login: "ab", nom: "X", role: "lecture" })).status, 400);
assert.equal((await post(tAcq, { action: "creer", organisation_id: ORG1, login: "sans.nom", nom: "   ", role: "lecture" })).status, 400);
assert.equal((await post(tAcq, { action: "creer", organisation_id: ORG1, login: "mauvais.role", nom: "X", role: "inconnu" })).status, 400);
assert.equal((await post(tAcq, { action: "creer", organisation_id: ORG1, login: "pin.court", nom: "X", role: "lecture", pin: "12345" })).status, 400);
assert.equal((await post(tAcq, { action: "creer", organisation_id: ORG1, login: "pin.nombre", nom: "X", role: "lecture", pin: 123456 })).status, 400);
assert.equal((await post(tAcq, { action: "creer", organisation_id: ORG1, login: "pin.long", nom: "X", role: "lecture", pin: "123456789" })).status, 400);
assert.equal(db.t.comptes.length, nbComptes);

// Création : PIN généré pour un propriétaire
r = await post(tAcq, { action: "creer", organisation_id: ORG1, login: " AWA.OWNER ", nom: " Awa Owner ", role_organisation: "proprietaire" });
assert.equal(r.status, 201, JSON.stringify(await r.clone().json().catch(() => ({}))));
const cree1 = await r.json();
const P1 = cree1.id;
const M1 = cree1.membre_id;
const PIN1 = cree1.pin_temporaire;
assert.equal(cree1.ok, true);
assert.equal(cree1.compte_id, P1);
assert.equal(cree1.organisation_id, ORG1);
assert.equal(cree1.login, "awa.owner");
assert.equal(cree1.nom, "Awa Owner");
assert.equal(cree1.role_organisation, "proprietaire");
assert.equal(cree1.actif, true);
assert.equal(cree1.pin_a_changer, true);
assert.match(PIN1, /^\d{6}$/);
const awa = compte("awa.owner");
assert.ok(awa);
assert.equal(awa.id, P1);
assert.equal(awa.role, "partner");
assert.equal(awa.actif, true);
assert.equal(awa.pin_a_changer, true);
assert.equal(awa.token_version, 0);
assert.equal(awa.equipe_role, null);
assert.equal(awa.boutique_id, null);
assert.equal(awa.pin_hash, await hashPinPartenaire(PIN1, awa.pin_salt));
const m1 = membre(ORG1, P1);
assert.ok(m1);
assert.equal(m1.id, M1);
assert.equal(m1.role, "proprietaire");
assert.equal(m1.actif, true);
let j = dernierJournal();
assert.equal(j.action, "partenaire.cree");
assert.equal(j.ressource, "compte");
assert.equal(j.ressource_id, P1);
assert.equal(j.organisation_id, ORG1);
assert.equal(j.apres.login, "awa.owner");
assert.equal(j.apres.role_organisation, "proprietaire");
assert.equal(JSON.stringify(j).includes(PIN1), false);

// Doublon de login
r = await post(tAcq, { action: "creer", organisation_id: ORG2, login: "AWA.OWNER", nom: "Doublon", role: "proprietaire", pin: "123456" });
assert.equal(r.status, 409);
assert.equal(db.t.comptes.filter((c) => c.login === "awa.owner").length, 1);

// Création : PIN explicite et alias de rôle
r = await post(tAcq, { action: "creer", organisation_id: ORG1, login: "moussa.resp", nom: "Moussa Responsable", role: "responsable", pin: "654321" });
assert.equal(r.status, 201);
const cree2 = await r.json();
const P2 = cree2.id;
const M2 = cree2.membre_id;
assert.equal("pin_temporaire" in cree2, false);
assert.equal(cree2.role_organisation, "responsable");
const moussa = compte("moussa.resp");
assert.equal(moussa.id, P2);
assert.equal(moussa.pin_hash, await hashPinPartenaire("654321", moussa.pin_salt));
assert.equal(moussa.pin_a_changer, true);
assert.equal(membre(ORG1, P2).role, "responsable");

// Création dans la seconde organisation
r = await post(tAcq, { action: "creer", organisation_id: ORG2, login: "fatou.owner", nom: "Fatou Owner", role: "proprietaire" });
assert.equal(r.status, 201);
const cree3 = await r.json();
const P3 = cree3.id;
const M3 = cree3.membre_id;
const PIN3 = cree3.pin_temporaire;
assert.match(PIN3, /^\d{6}$/);
assert.equal(compte("fatou.owner").pin_hash, await hashPinPartenaire(PIN3, compte("fatou.owner").pin_salt));

// Un partenaire ne peut pas appeler l'API admin
const tP1 = await jeton({ sub: P1, nom: "Awa Owner", role: "partner" });
assert.equal((await get(tP1)).status, 401);

// Ajout d'un membre à une autre organisation
r = await post(tAcq, { action: "membre_ajouter", organisation_id: ORG2, compte_id: P1, role: "proprietaire" });
assert.equal(r.status, 201);
const ajout = await r.json();
const M_P1_O2 = ajout.membre_id;
assert.equal(ajout.organisation_id, ORG2);
assert.equal(ajout.compte_id, P1);
assert.equal(ajout.role_organisation, "proprietaire");
assert.equal(ajout.actif, true);
assert.equal(db.t.membres_organisation.filter((m) => m.compte_id === P1).length, 2);
j = dernierJournal();
assert.equal(j.action, "partenaire.membre_ajoute");
assert.equal(j.ressource, "membre");
assert.equal(j.ressource_id, M_P1_O2);
assert.equal(j.organisation_id, ORG2);

assert.equal((await post(tAcq, { action: "membre_ajouter", organisation_id: ORG2, compte_id: P1, role: "lecture" })).status, 409);
assert.equal((await post(tAcq, { action: "membre_ajouter", organisation_id: "bad", compte_id: P1, role: "lecture" })).status, 400);
assert.equal((await post(tAcq, { action: "membre_ajouter", organisation_id: ORG1, compte_id: "bad", role: "lecture" })).status, 400);
assert.equal((await post(tAcq, { action: "membre_ajouter", organisation_id: ORG_INCONNUE, compte_id: P1, role: "lecture" })).status, 404);
assert.equal((await post(tAcq, { action: "membre_ajouter", organisation_id: ORG1, compte_id: UUID_INCONNU, role: "lecture" })).status, 404);
assert.equal((await post(tAcq, { action: "membre_ajouter", organisation_id: ORG1, compte_id: ADMIN, role: "lecture" })).status, 403);
assert.equal((await post(tAcq, { action: "membre_ajouter", organisation_id: ORG1, compte_id: P3, role: "inconnu" })).status, 400);

// Lecture : données minimales, filtre par organisation
r = await get(tAcq);
assert.equal(r.status, 200);
const liste = await r.json();
assert.equal(liste.length, 3);
assert.equal(liste.some((c) => c.id === ADMIN || c.id === ACQ || c.id === LECT || c.id === STAFF), false);
const vue1 = liste.find((c) => c.id === P1);
assert.ok(vue1);
assert.equal(vue1.login, "awa.owner");
assert.equal(vue1.nom, "Awa Owner");
assert.equal(vue1.role, "partner");
assert.equal(vue1.compte_id, P1);
assert.equal(vue1.actif, true);
assert.equal(vue1.pin_a_changer, true);
assert.equal(vue1.membres.length, 2);
assert.equal(vue1.nb_organisations, 2);
const app1 = vue1.membres.find((m) => m.organisation_id === ORG1);
const app2 = vue1.membres.find((m) => m.organisation_id === ORG2);
assert.equal(app1.organisation_nom, "Organisation Un");
assert.equal(app2.organisation_nom, "Organisation Deux");
assert.equal(app1.role, "proprietaire");
assert.equal(app1.role_organisation, "proprietaire");
assert.equal(app1.membre_id, M1);
assert.equal(app2.membre_id, M_P1_O2);
const texteListe = JSON.stringify(liste);
assert.equal(texteListe.includes("pin_hash"), false);
assert.equal(texteListe.includes("pin_salt"), false);
assert.equal(texteListe.includes(PIN1), false);
assert.equal((await get(tAdmin)).status, 200);

r = await get(tAcq, "?organisation_id=" + ORG2);
assert.equal(r.status, 200);
let filtre = await r.json();
assert.deepEqual(filtre.map((c) => c.id).sort(), [P1, P3].sort());
assert.ok(filtre.every((c) => c.membres.every((m) => m.organisation_id === ORG2)));
r = await get(tAcq, "?organisation_id=" + ORG1);
assert.deepEqual((await r.json()).map((c) => c.id).sort(), [P1, P2].sort());
assert.equal((await get(tAcq, "?organisation_id=bad")).status, 400);
r = await get(tAcq, "?organisation_id=" + ORG_INCONNUE);
assert.equal(r.status, 200);
assert.deepEqual(await r.json(), []);

// Rôle : dernier propriétaire protégé, alias et membre_id
let avantJournal = nbJournaux();
assert.equal((await post(tAcq, { action: "role", organisation_id: ORG1, compte_id: P1, role: "responsable" })).status, 409);
assert.equal(membre(ORG1, P1).role, "proprietaire");
assert.equal(nbJournaux(), avantJournal);

assert.equal((await post(tAcq, { action: "role", organisation_id: ORG1, compte_id: P2, role: "inconnu" })).status, 400);
assert.equal((await post(tAcq, { action: "role", organisation_id: ORG1, compte_id: "bad", role: "lecture" })).status, 400);
assert.equal((await post(tAcq, { action: "role", organisation_id: ORG1, compte_id: P3, role: "lecture" })).status, 404);
assert.equal((await post(tAcq, { action: "role", membre_id: "bad", role: "lecture" })).status, 400);
assert.equal((await post(tAcq, { action: "role", membre_id: UUID_INCONNU, role: "lecture" })).status, 404);

r = await post(tAcq, { action: "role", organisation_id: ORG2, compte_id: P3, role: "lecture" });
assert.equal(r.status, 200);
assert.equal(membre(ORG2, P3).role, "lecture");
j = dernierJournal();
assert.equal(j.action, "partenaire.role");
assert.equal(j.ressource, "membre");
assert.equal(j.ressource_id, M3);
assert.equal(j.organisation_id, ORG2);
assert.equal(j.avant.role_organisation, "proprietaire");
assert.equal(j.apres.role_organisation, "lecture");

assert.equal((await post(tAcq, { action: "role", organisation_id: ORG2, compte_id: P1, role: "responsable" })).status, 409);
assert.equal(membre(ORG2, P1).role, "proprietaire");

r = await post(tAcq, { action: "membre_role", membre_id: M2, role: "lecture" });
assert.equal(r.status, 200);
assert.equal(membre(ORG1, P2).role, "lecture");
j = dernierJournal();
assert.equal(j.action, "partenaire.role");
assert.equal(j.avant.role_organisation, "responsable");
assert.equal(j.apres.role_organisation, "lecture");

avantJournal = nbJournaux();
r = await post(tAcq, { action: "role", membre_id: M2, role: "lecture" });
assert.equal(r.status, 200);
assert.equal((await r.json()).inchange, true);
assert.equal(nbJournaux(), avantJournal);

// Statut d'un membre
r = await post(tAcq, { action: "membre_actif", organisation_id: ORG1, compte_id: P2, actif: false });
assert.equal(r.status, 200);
assert.equal(membre(ORG1, P2).actif, false);
j = dernierJournal();
assert.equal(j.action, "partenaire.membre_desactive");
assert.equal(j.ressource, "membre");
assert.equal(j.ressource_id, M2);
assert.equal(j.organisation_id, ORG1);
assert.equal(j.avant.actif, true);
assert.equal(j.apres.actif, false);

avantJournal = nbJournaux();
r = await post(tAcq, { action: "membre_actif", organisation_id: ORG1, compte_id: P2, actif: false });
assert.equal(r.status, 200);
assert.equal((await r.json()).inchange, true);
assert.equal(nbJournaux(), avantJournal);

r = await post(tAcq, { action: "membre_actif", organisation_id: ORG1, compte_id: P2, actif: true });
assert.equal(r.status, 200);
assert.equal(membre(ORG1, P2).actif, true);
assert.equal(dernierJournal().action, "partenaire.membre_active");

assert.equal((await post(tAcq, { action: "membre_actif", organisation_id: ORG1, compte_id: P1, actif: false })).status, 409);
assert.equal(membre(ORG1, P1).actif, true);
assert.equal((await post(tAcq, { action: "membre_actif", organisation_id: ORG2, compte_id: P1, actif: false })).status, 409);
assert.equal(membre(ORG2, P1).actif, true);
assert.equal((await post(tAcq, { action: "membre_actif", organisation_id: ORG1, compte_id: P2, actif: "false" })).status, 400);
assert.equal((await post(tAcq, { action: "membre_actif", membre_id: "bad", actif: false })).status, 400);
assert.equal((await post(tAcq, { action: "membre_actif", membre_id: UUID_INCONNU, actif: false })).status, 404);

r = await post(tAcq, { action: "membre_actif", membre_id: M2, actif: false });
assert.equal(r.status, 200);
assert.equal(membre(ORG1, P2).actif, false);
r = await post(tAcq, { action: "membre_actif", membre_id: M2, actif: true });
assert.equal(r.status, 200);
assert.equal(membre(ORG1, P2).actif, true);

// Retrait d'un membre
r = await post(tAcq, { action: "membre_ajouter", organisation_id: ORG2, compte_id: P2, role: "lecture" });
assert.equal(r.status, 201);
const M_P2_O2 = (await r.json()).membre_id;
r = await post(tAcq, { action: "membre_retirer", organisation_id: ORG2, compte_id: P2 });
assert.equal(r.status, 200);
assert.equal((await r.json()).retire, true);
assert.equal(membre(ORG2, P2), undefined);
assert.ok(compte("moussa.resp"));
j = dernierJournal();
assert.equal(j.action, "partenaire.membre_retire");
assert.equal(j.ressource, "membre");
assert.equal(j.ressource_id, M_P2_O2);
assert.equal(j.organisation_id, ORG2);
assert.equal((await post(tAcq, { action: "membre_retirer", organisation_id: ORG2, compte_id: P2 })).status, 404);

assert.equal((await post(tAcq, { action: "membre_retirer", organisation_id: ORG1, compte_id: P1 })).status, 409);
assert.equal((await post(tAcq, { action: "membre_retirer", organisation_id: ORG2, compte_id: P1 })).status, 409);
assert.equal((await post(tAcq, { action: "membre_retirer", organisation_id: ORG2, compte_id: P3 })).status, 200);
assert.equal(membre(ORG2, P3), undefined);
assert.equal(dernierJournal().organisation_id, ORG2);
assert.equal((await post(tAcq, { action: "membre_retirer", organisation_id: "bad", compte_id: P1 })).status, 400);
assert.equal((await post(tAcq, { action: "membre_retirer", membre_id: UUID_INCONNU })).status, 404);

// Statut du compte : révocation des jetons et journal par organisation
avantJournal = nbJournaux();
r = await post(tAcq, { action: "actif", compte_id: P1, actif: false });
assert.equal(r.status, 200);
assert.equal(compte("awa.owner").actif, false);
assert.equal(compte("awa.owner").token_version, 1);
const journalDesactive = db.t.journal.slice(avantJournal);
assert.equal(journalDesactive.length, 2);
assert.ok(journalDesactive.every((x) => x.action === "partenaire.desactive" && x.ressource === "compte" && x.ressource_id === P1));
assert.deepEqual(journalDesactive.map((x) => x.organisation_id).sort(), [ORG1, ORG2].sort());
assert.ok(journalDesactive.every((x) => x.avant.token_version === 0 && x.apres.token_version === 1 && x.apres.actif === false));

avantJournal = nbJournaux();
r = await post(tAcq, { action: "actif", compte_id: P1, actif: false });
assert.equal(r.status, 200);
assert.equal((await r.json()).inchange, true);
assert.equal(compte("awa.owner").token_version, 1);
assert.equal(nbJournaux(), avantJournal);

r = await post(tAcq, { action: "actif", compte_id: P1, actif: true });
assert.equal(r.status, 200);
assert.equal(compte("awa.owner").actif, true);
assert.equal(compte("awa.owner").token_version, 1);
const journalActive = db.t.journal.slice(avantJournal);
assert.equal(journalActive.length, 2);
assert.ok(journalActive.every((x) => x.action === "partenaire.active" && x.apres.actif === true));
assert.deepEqual(journalActive.map((x) => x.organisation_id).sort(), [ORG1, ORG2].sort());

assert.equal((await post(tAcq, { action: "actif", compte_id: P1, actif: "oui" })).status, 400);
assert.equal((await post(tAcq, { action: "actif", compte_id: "bad", actif: false })).status, 400);
assert.equal((await post(tAcq, { action: "actif", compte_id: UUID_INCONNU, actif: false })).status, 404);
assert.equal((await post(tAcq, { action: "actif", compte_id: ADMIN, actif: false })).status, 403);

// Réinitialisation du PIN : génération, PIN explicite, révocation
avantJournal = nbJournaux();
r = await post(tAcq, { action: "pin", compte_id: P1, pin: "12345" });
assert.equal(r.status, 400);
r = await post(tAcq, { action: "pin", compte_id: P1, pin: 123456 });
assert.equal(r.status, 400);
r = await post(tAcq, { action: "pin", compte_id: P1, pin: "123456789" });
assert.equal(r.status, 400);
assert.equal(compte("awa.owner").token_version, 1);
assert.equal(nbJournaux(), avantJournal);

r = await post(tAcq, { action: "pin", compte_id: P1 });
assert.equal(r.status, 200);
const reset = await r.json();
const PIN_TEMP = reset.pin_temporaire;
assert.match(PIN_TEMP, /^\d{6}$/);
assert.equal(reset.ok, true);
assert.equal(reset.compte_id, P1);
assert.equal(reset.pin_a_changer, true);
assert.equal(reset.token_revoque, true);
assert.equal(compte("awa.owner").token_version, 2);
assert.equal(compte("awa.owner").pin_a_changer, true);
assert.equal(compte("awa.owner").pin_hash, await hashPinPartenaire(PIN_TEMP, compte("awa.owner").pin_salt));
const journalPin = db.t.journal.slice(avantJournal);
assert.equal(journalPin.length, 2);
assert.ok(journalPin.every((x) => x.action === "partenaire.pin" && x.ressource === "compte" && x.ressource_id === P1 && x.avant === null && x.apres.token_version === 2));
assert.deepEqual(journalPin.map((x) => x.organisation_id).sort(), [ORG1, ORG2].sort());
assert.equal(JSON.stringify(journalPin).includes(PIN_TEMP), false);

avantJournal = nbJournaux();
r = await post(tAcq, { action: "pin", compte_id: P1, pin: "87654321" });
assert.equal(r.status, 200);
const resetExplicite = await r.json();
assert.equal("pin_temporaire" in resetExplicite, false);
assert.equal(compte("awa.owner").token_version, 3);
assert.equal(compte("awa.owner").pin_a_changer, true);
assert.equal(compte("awa.owner").pin_hash, await hashPinPartenaire("87654321", compte("awa.owner").pin_salt));
assert.equal(db.t.journal.length - avantJournal, 2);
assert.ok(db.t.journal.slice(avantJournal).every((x) => x.action === "partenaire.pin" && x.apres.token_version === 3));

assert.equal((await post(tAcq, { action: "pin", compte_id: ADMIN })).status, 403);
assert.equal((await post(tAcq, { action: "pin", compte_id: UUID_INCONNU })).status, 404);
assert.equal((await post(tAcq, { action: "pin", compte_id: "bad" })).status, 400);

// Suppression d'un compte partenaire
assert.equal((await post(tAcq, { action: "supprimer", compte_id: P2 })).status, 400);
assert.equal((await post(tAcq, { action: "supprimer", compte_id: P2, confirmation: "mauvais" })).status, 400);
assert.ok(compte("moussa.resp"));
assert.equal((await post(tAcq, { action: "supprimer", compte_id: "bad", confirmation: "x" })).status, 400);
assert.equal((await post(tAcq, { action: "supprimer", compte_id: UUID_INCONNU, confirmation: "x" })).status, 404);
assert.equal((await post(tAcq, { action: "supprimer", compte_id: ADMIN, confirmation: "admin.part" })).status, 403);

avantJournal = nbJournaux();
r = await post(tAcq, { action: "supprimer", compte_id: P1, confirmation: "awa.owner" });
assert.equal(r.status, 409);
assert.ok(compte("awa.owner"));
assert.equal(db.t.membres_organisation.filter((m) => m.compte_id === P1).length, 2);
assert.equal(nbJournaux(), avantJournal);

r = await post(tAcq, { action: "supprimer", compte_id: P2, confirmation: "  MOUSSA.RESP  " });
assert.equal(r.status, 409);
assert.match((await r.json()).error, /Désactivez le compte/);
assert.ok(compte("moussa.resp"));
assert.equal(db.t.membres_organisation.filter((m) => m.compte_id === P2).length, 1);
assert.equal(nbJournaux(), avantJournal);
assert.equal((await post(tAcq, { action: "supprimer", compte_id: P2, confirmation: "moussa.resp" })).status, 409);

const F_CONNEXION = "20000000-0000-4000-8000-0000000000c1";
const F_ACTEUR = "20000000-0000-4000-8000-0000000000c2";
const F_CIBLE = "20000000-0000-4000-8000-0000000000c3";
const F_LIBRE = "20000000-0000-4000-8000-0000000000c4";
ajouterFixture(F_CONNEXION, "fixture.connexion", "2026-12-22T10:00:00.000Z");
ajouterFixture(F_ACTEUR, "fixture.acteur");
ajouterFixture(F_CIBLE, "fixture.cible");
ajouterFixture(F_LIBRE, "fixture.libre");
db.t.journal.push(
  { id: crypto.randomUUID(), acteur_id: F_ACTEUR, action: "fixture.acteur", ressource: "autre", ressource_id: "fixture", organisation_id: ORG1, boutique_id: null, avant: null, apres: null },
  { id: crypto.randomUUID(), acteur_id: ADMIN, action: "fixture.cible", ressource: "compte", ressource_id: F_CIBLE, organisation_id: ORG1, boutique_id: null, avant: null, apres: null },
);
avantJournal = nbJournaux();
for (const [id, login] of [[F_CONNEXION, "fixture.connexion"], [F_ACTEUR, "fixture.acteur"], [F_CIBLE, "fixture.cible"]]) {
  r = await post(tAcq, { action: "supprimer", compte_id: id, confirmation: login });
  assert.equal(r.status, 409);
  assert.match((await r.json()).error, /Désactivez le compte/);
  assert.ok(compte(login));
  assert.equal(db.t.membres_organisation.some((m) => m.compte_id === id), true);
}
assert.equal(nbJournaux(), avantJournal);

r = await post(tAcq, { action: "supprimer", compte_id: F_LIBRE, confirmation: "mauvais" });
assert.equal(r.status, 400);
db.rpcErreur = "ERREUR_SIMULEE";
r = await post(tAcq, { action: "supprimer", compte_id: F_LIBRE, confirmation: "fixture.libre" });
assert.equal(r.status, 500);
assert.equal((await r.json()).error, "Erreur serveur");
assert.ok(compte("fixture.libre"));
assert.equal(db.t.membres_organisation.filter((m) => m.compte_id === F_LIBRE).length, 1);
assert.equal(nbJournaux(), avantJournal);
db.rpcErreur = null;
r = await post(tAcq, { action: "supprimer", compte_id: F_LIBRE, confirmation: "  FIXTURE.LIBRE  " });
assert.equal(r.status, 200);
assert.equal(db.rpcs.at(-1)[0], "supprimer_compte_partenaire");
assert.equal(db.rpcs.at(-1)[1].p_compte_id, F_LIBRE);
const suppr = await r.json();
assert.equal(suppr.ok, true);
assert.equal(suppr.supprime, true);
assert.equal(compte("fixture.libre"), undefined);
assert.equal(db.t.membres_organisation.some((m) => m.compte_id === F_LIBRE), false);
j = dernierJournal();
assert.equal(j.action, "partenaire.supprime");
assert.equal(j.ressource, "compte");
assert.equal(j.ressource_id, F_LIBRE);
assert.equal(j.organisation_id, ORG1);
assert.equal(j.avant.login, "fixture.libre");
assert.deepEqual(j.avant.organisations, [ORG1]);
assert.equal(j.apres, null);
assert.equal((await post(tAcq, { action: "supprimer", compte_id: F_LIBRE, confirmation: "fixture.libre" })).status, 404);

for (const id of [F_CONNEXION, F_ACTEUR, F_CIBLE]) {
  db.t.comptes = db.t.comptes.filter((c) => c.id !== id);
  db.t.membres_organisation = db.t.membres_organisation.filter((m) => m.compte_id !== id);
}

// Les comptes partenaires restent hors de admin-comptes
r = await get(tAcq);
assert.equal(r.status, 200);
const finalListe = await r.json();
assert.deepEqual(finalListe.map((c) => c.id).sort(), [P1, P2, P3].sort());

const hc = await charger("admin-comptes");
r = await appel(hc, "GET", "admin-comptes", tAdmin);
assert.equal(r.status, 200);
const comptesAdmin = await r.json();
assert.equal(comptesAdmin.some((c) => c.id === P1 || c.id === P2 || c.id === P3), false);
assert.equal(comptesAdmin.some((c) => c.id === ADMIN), true);
r = await appel(hc, "POST", "admin-comptes", tAdmin, { action: "pin", id: P1, pin: "123456" });
assert.equal(r.status, 403);
assert.match((await r.json()).error, /partenaires/);

// Aucun PIN en clair dans le journal
const journalTexte = JSON.stringify(db.t.journal);
for (const pin of [PIN1, PIN3, PIN_TEMP, "654321", "87654321"]) {
  assert.equal(journalTexte.includes(pin), false, "PIN présent dans le journal");
}

console.log("lot1-admin-partenaires.test.mjs OK");
