import assert from "node:assert/strict";
import { nouvelleBase, charger, jeton, appel } from "./harness.mjs";
import { hashPinPartenaire } from "./functions/_shared/auth.ts";

const ADMIN = "ad000000-0000-4000-8000-000000000001";
const ACQ = "ad000000-0000-4000-8000-000000000002";
const LECT = "ad000000-0000-4000-8000-000000000003";
const STAFF = "ad000000-0000-4000-8000-000000000004";
const PARTENAIRE = "ad000000-0000-4000-8000-000000000005";
const B1 = "00000000-0000-4000-8000-0000000000b1";
const B2 = "00000000-0000-4000-8000-0000000000b2";
const B3 = "00000000-0000-4000-8000-0000000000b3";
const ANCIENNE_ORG = "00000000-0000-4000-8000-0000000000d1";
const UUID_INCONNU = "00000000-0000-4000-8000-0000000000ff";

const db = nouvelleBase();
db.t.comptes = [
  { id: ADMIN, login: "admin.orga", nom: "Admin Organisation", role: "admin", actif: true },
  { id: ACQ, login: "acq.orga", nom: "Acquisition", role: "admin", equipe_role: "acquisition", actif: true },
  { id: LECT, login: "lect.orga", nom: "Lecture", role: "admin", equipe_role: "lecture", actif: true },
  { id: STAFF, login: "staff.orga", nom: "Staff", role: "staff", actif: true },
  { id: PARTENAIRE, login: "partner.orga", nom: "Partenaire", role: "partner", actif: true },
];
db.t.organisations = [{ id: ANCIENNE_ORG, nom: "Ancienne organisation", type: "partenaire", statut: "actif", metadata: {}, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" }];
db.t.boutiques = [
  { id: B1, organisation_id: ANCIENNE_ORG, slug: "boutique-un", nom_public: "Boutique Un", est_boutique_proprietaire: false, statut: "active" },
  { id: B2, organisation_id: ANCIENNE_ORG, slug: "boutique-principale", nom_public: "Boutique Principale", est_boutique_proprietaire: true, statut: "active" },
  { id: B3, organisation_id: ANCIENNE_ORG, slug: "boutique-trois", nom_public: "Boutique Trois", est_boutique_proprietaire: false, statut: "active" },
];

const h = await charger("admin-organisations");
const tAdmin = await jeton({ sub: ADMIN, nom: "Admin Organisation", role: "admin" });
const tAcq = await jeton({ sub: ACQ, nom: "Acquisition", role: "admin" });
const tLect = await jeton({ sub: LECT, nom: "Lecture", role: "admin" });
const tStaff = await jeton({ sub: STAFF, nom: "Staff", role: "staff" });
const tPart = await jeton({ sub: PARTENAIRE, nom: "Partenaire", role: "partner" });
const rq = (methode, url, jetonStr, corps) => appel(h, methode, "admin-organisations" + url, jetonStr, corps);
const get = (jetonStr, url = "") => rq("GET", url, jetonStr);
const post = (jetonStr, corps) => rq("POST", "", jetonStr, corps);

// Preflight et authentification
assert.equal((await rq("OPTIONS", "", null)).status, 204);
assert.equal((await get(null)).status, 401);
assert.equal((await get(tStaff)).status, 401);
assert.equal((await get(tPart)).status, 401);
assert.equal((await post(null, {})).status, 401);
assert.equal((await post(tStaff, {})).status, 401);
assert.equal((await post(tPart, {})).status, 401);
assert.equal((await post(tAdmin, "{")).status, 400);

// Droits : lecture peut consulter, pas créer ; acquisition peut créer et rattacher
let r = await get(tLect);
assert.equal(r.status, 200);
assert.ok(Array.isArray(await r.json()));
r = await post(tLect, { action: "creer", nom: "Refusé", login: "refuse.orga" });
assert.equal(r.status, 403);
assert.equal((await r.json()).code, "permission_refusee");
assert.equal(db.t.organisations.some((o) => o.nom === "Refusé"), false);

// Création : normalisation, PIN temporaire et propriétaire
r = await post(tAcq, {
  nom: "  Atelier Ndiaye  ",
  type: "partenaire",
  statut: "actif",
  telephone: " 77 000 00 00 ",
  email: " Contact@Atelier.SN ",
  adresse: " Dakar Plateau ",
  ville: " Dakar ",
  pays: "sn",
  activite: " mode ",
  proprietaire: { login: " Awa.Pro ", nom: " Awa Ndiaye " },
});
assert.equal(r.status, 201, JSON.stringify(await r.clone().json().catch(() => ({}))));
const cree = await r.json();
const PIN_AWA = cree.pin_temporaire;
assert.equal(cree.ok, true);
assert.match(cree.id, /^[0-9a-f-]{36}$/);
assert.equal(cree.organisation_id, cree.id);
assert.equal(cree.organisation.nom, "Atelier Ndiaye");
assert.equal(cree.organisation.email, "contact@atelier.sn");
assert.equal(cree.organisation.pays, "SN");
assert.equal(cree.organisation.adresse, "Dakar Plateau");
assert.equal(cree.organisation.activite, "mode");
assert.match(PIN_AWA, /^\d{6}$/);
assert.equal(cree.pin_a_changer, true);
assert.equal(cree.proprietaire.login, "awa.pro");
assert.equal(cree.proprietaire.nom, "Awa Ndiaye");
assert.equal(cree.proprietaire.role, "proprietaire");
assert.equal(cree.proprietaire.actif, true);
assert.equal(db.rpcs.at(-1)[0], "creer_organisation_proprietaire");
assert.equal(db.rpcs.at(-1)[1].p_login, "awa.pro");
assert.equal(db.rpcs.at(-1)[1].p_nom_proprietaire, "Awa Ndiaye");

const ORG = cree.id;
const org = db.t.organisations.find((o) => o.id === ORG);
assert.ok(org);
assert.equal(org.type, "partenaire");
assert.equal(org.statut, "actif");
assert.equal(org.metadata.activite, "mode");
assert.equal(org.metadata.cree_via, "admin-organisations");

const awa = db.t.comptes.find((c) => c.login === "awa.pro");
assert.ok(awa);
assert.equal(awa.role, "partner");
assert.equal(awa.nom, "Awa Ndiaye");
assert.equal(awa.actif, true);
assert.equal(awa.pin_a_changer, true);
assert.equal(awa.token_version, 0);
assert.equal(awa.equipe_role, null);
assert.equal(awa.boutique_id, null);
assert.equal(awa.pin_hash, await hashPinPartenaire(PIN_AWA, awa.pin_salt));

const membresAwa = db.t.membres_organisation.filter((m) => m.compte_id === awa.id);
assert.equal(membresAwa.length, 1);
assert.equal(membresAwa[0].organisation_id, ORG);
assert.equal(membresAwa[0].role, "proprietaire");
assert.equal(membresAwa[0].actif, true);

let journal = db.t.journal.at(-1);
assert.equal(journal.action, "organisation.cree");
assert.equal(journal.ressource, "organisation");
assert.equal(journal.ressource_id, ORG);
assert.equal(journal.organisation_id, ORG);
assert.equal(journal.acteur_id, ACQ);
assert.equal(journal.apres.proprietaire.login, "awa.pro");
assert.equal(JSON.stringify(journal).includes(PIN_AWA), false);

// Doublons et validations
const nbOrg = db.t.organisations.length;
r = await post(tAcq, { nom: "Doublon", login: "AWA.PRO" });
assert.equal(r.status, 409);
assert.equal(db.t.organisations.length, nbOrg);
const nbComptesAvantEchec = db.t.comptes.length;
const nbMembresAvantEchec = (db.t.membres_organisation ?? []).length;
db.rpcErreur = "ERREUR_SIMULEE";
r = await post(tAcq, { nom: "Transaction Annulée", login: "transaction.annulee" });
assert.equal(r.status, 500);
assert.equal((await r.json()).error, "Erreur serveur");
assert.equal(db.t.organisations.some((o) => o.nom === "Transaction Annulée"), false);
assert.equal(db.t.comptes.length, nbComptesAvantEchec);
assert.equal((db.t.membres_organisation ?? []).length, nbMembresAvantEchec);
db.rpcErreur = null;
assert.equal((await post(tAcq, { nom: "", login: "sans.nom" })).status, 400);
assert.equal((await post(tAcq, { nom: "Type invalide", login: "type.orga", type: "inconnu" })).status, 400);
assert.equal((await post(tAcq, { nom: "Statut invalide", login: "statut.orga", statut: "inconnu" })).status, 400);
assert.equal((await post(tAcq, { nom: "Email invalide", login: "email.orga", email: "pas-un-email" })).status, 400);
assert.equal((await post(tAcq, { nom: "Pays invalide", login: "pays.orga", pays: "SEN" })).status, 400);
assert.equal((await post(tAcq, { nom: "Login invalide", login: "AB" })).status, 400);
assert.equal((await post(tAcq, { action: "inconnue" })).status, 400);

// Seconde organisation, de type interne, pour le filtre
r = await post(tAcq, { nom: "Équipe Interne", type: "interne", statut: "actif", login: "agent.interne", nom_proprietaire: "Agent Interne" });
assert.equal(r.status, 201);
const creeInterne = await r.json();
const ORG_INTERNE = creeInterne.id;
const interne = db.t.organisations.find((o) => o.id === ORG_INTERNE);
assert.equal(interne.type, "interne");
assert.equal(interne.pays, "SN");
assert.equal(interne.statut, "actif");

// Configuration : création, mise à jour, suppression
r = await post(tLect, { action: "configuration", organisation_id: ORG, cle: "fidelite", valeur: { actif: true } });
assert.equal(r.status, 403);
r = await post(tAcq, { action: "configuration", organisation_id: ORG, cle: " Fidelite.Seulement ", valeur: { actif: true, remise: 5 } });
assert.equal(r.status, 200);
let configs = db.t.organisation_configuration.filter((c) => c.organisation_id === ORG);
assert.equal(configs.length, 1);
assert.equal(configs[0].cle, "fidelite.seulement");
assert.deepEqual(configs[0].valeur, { actif: true, remise: 5 });
journal = db.t.journal.at(-1);
assert.equal(journal.action, "organisation.configuration");
assert.equal(journal.organisation_id, ORG);
assert.equal(journal.avant, null);
assert.deepEqual(journal.apres, { cle: "fidelite.seulement", valeur: { actif: true, remise: 5 } });

r = await post(tAcq, { action: "configuration", organisation_id: ORG, cle: "fidelite.seulement", valeur: { actif: false } });
assert.equal(r.status, 200);
configs = db.t.organisation_configuration.filter((c) => c.organisation_id === ORG);
assert.equal(configs.length, 1);
assert.deepEqual(configs[0].valeur, { actif: false });
journal = db.t.journal.at(-1);
assert.equal(journal.action, "organisation.configuration");
assert.deepEqual(journal.avant, { cle: "fidelite.seulement", valeur: { actif: true, remise: 5 } });
assert.deepEqual(journal.apres, { cle: "fidelite.seulement", valeur: { actif: false } });

assert.equal((await post(tAcq, { action: "configuration", organisation_id: ORG, cle: "clé invalide", valeur: 1 })).status, 400);
assert.equal((await post(tAcq, { action: "configuration", organisation_id: ORG, cle: "livraison" })).status, 400);
assert.equal((await post(tAcq, { action: "configuration", organisation_id: "pas-un-uuid", cle: "livraison", valeur: 1 })).status, 400);
assert.equal((await post(tAcq, { action: "configuration", organisation_id: UUID_INCONNU, cle: "livraison", valeur: 1 })).status, 404);

r = await post(tAcq, { action: "configuration_supprimer", organisation_id: ORG, cle: "FIDELITE.SEULEMENT" });
assert.equal(r.status, 200);
assert.equal(db.t.organisation_configuration.filter((c) => c.organisation_id === ORG).length, 0);
journal = db.t.journal.at(-1);
assert.equal(journal.action, "organisation.configuration_supprimee");
assert.equal(journal.organisation_id, ORG);
assert.deepEqual(journal.avant, { cle: "fidelite.seulement", valeur: { actif: false } });
assert.equal((await post(tAcq, { action: "configuration_supprimer", organisation_id: ORG, cle: "fidelite.seulement" })).status, 404);
assert.equal((await post(tAcq, { action: "configuration_supprimer", organisation_id: ORG, cle: "a b" })).status, 400);
assert.equal((await post(tAcq, { action: "configuration_supprimer", organisation_id: ORG, cle: "livraison" })).status, 404);

r = await post(tAcq, { action: "configuration", organisation_id: ORG, cle: "livraison", valeur: { zones: ["A", "B"] } });
assert.equal(r.status, 200);

// Modification et changement de statut, y compris action implicite
r = await post(tAcq, { id: ORG, nom: "Atelier Ndiaye & Fils", statut: "suspendu" });
assert.equal(r.status, 200);
assert.equal(db.t.organisations.find((o) => o.id === ORG).nom, "Atelier Ndiaye & Fils");
assert.equal(db.t.organisations.find((o) => o.id === ORG).statut, "suspendu");
journal = db.t.journal.at(-1);
assert.equal(journal.action, "organisation.statut");
assert.equal(journal.avant.statut, "actif");
assert.equal(journal.apres.statut, "suspendu");

r = await post(tAcq, { organisation_id: ORG, activite: "Maison" });
assert.equal(r.status, 200);
const modifiee = db.t.organisations.find((o) => o.id === ORG);
assert.equal(modifiee.metadata.activite, "Maison");
assert.equal(modifiee.metadata.cree_via, "admin-organisations");
assert.equal(modifiee.nom, "Atelier Ndiaye & Fils");
journal = db.t.journal.at(-1);
assert.equal(journal.action, "organisation.modifiee");
assert.equal(journal.avant.activite, "mode");
assert.equal(journal.apres.activite, "Maison");

r = await post(tAcq, { action: "statut", id: ORG, statut: "actif" });
assert.equal(r.status, 200);
assert.equal(db.t.journal.at(-1).action, "organisation.statut");
assert.equal((await post(tAcq, { statut: "actif" })).status, 400);
assert.equal((await post(tAcq, { action: "modifier", id: UUID_INCONNU, nom: "Absente" })).status, 404);
assert.equal((await post(tAcq, { action: "modifier", id: ORG, statut: "inconnu" })).status, 400);
assert.equal((await post(tAcq, { action: "modifier", id: ORG, type: "inconnu" })).status, 400);
assert.equal((await post(tAcq, { action: "modifier", id: ORG, email: "invalide" })).status, 400);
assert.equal((await post(tAcq, { action: "modifier", id: ORG, nom: "   " })).status, 400);

// Rattachement de boutiques
r = await post(tLect, { action: "rattacher_boutique", organisation_id: ORG, boutique_id: B1 });
assert.equal(r.status, 403);
assert.equal((await post(tAcq, { action: "rattacher_boutique", organisation_id: ORG, boutique_id: B1 })).status, 400);
assert.equal((await post(tAcq, { action: "rattacher_boutique", organisation_id: ORG, boutique_id: B1, confirmation: "mauvais" })).status, 400);
assert.equal(db.t.boutiques.find((b) => b.id === B1).organisation_id, ANCIENNE_ORG);
r = await post(tAcq, { action: "rattacher_boutique", organisation_id: ORG, boutique_id: B1, confirmation: "boutique-un" });
assert.equal(r.status, 200);
const rattachee = await r.json();
assert.equal(rattachee.ok, true);
assert.equal(rattachee.deja_rattachee, undefined);
assert.equal(rattachee.ancienne_organisation_id, ANCIENNE_ORG);
assert.equal(db.t.boutiques.find((b) => b.id === B1).organisation_id, ORG);
journal = db.t.journal.at(-1);
assert.equal(journal.action, "boutique.rattachee");
assert.equal(journal.ressource, "boutique");
assert.equal(journal.ressource_id, B1);
assert.equal(journal.boutique_id, B1);
assert.equal(journal.organisation_id, ORG);
assert.equal(journal.avant.organisation_id, ANCIENNE_ORG);
assert.equal(journal.apres.organisation_id, ORG);

const nbJournal = db.t.journal.length;
r = await post(tAcq, { action: "rattacher_boutique", organisation_id: ORG, boutique_id: B1, confirmation: "boutique-un" });
assert.equal(r.status, 200);
assert.equal((await r.json()).deja_rattachee, true);
assert.equal(db.t.journal.length, nbJournal);

const avantPrincipale = db.t.boutiques.find((b) => b.id === B2).organisation_id;
r = await post(tAcq, { action: "rattacher_boutique", organisation_id: ORG, boutique_id: B2, confirmation: "boutique-principale" });
assert.equal(r.status, 409);
assert.equal(db.t.boutiques.find((b) => b.id === B2).organisation_id, avantPrincipale);

r = await post(tAcq, { action: "rattacher_boutique", organisation_id: ORG, boutique_id: B3, confirmation: "boutique-trois" });
assert.equal(r.status, 200);
assert.equal((await post(tAcq, { action: "rattacher_boutique", organisation_id: "bad", boutique_id: B1 })).status, 400);
assert.equal((await post(tAcq, { action: "rattacher_boutique", organisation_id: ORG, boutique_id: "bad" })).status, 400);
assert.equal((await post(tAcq, { action: "rattacher_boutique", organisation_id: UUID_INCONNU, boutique_id: B1 })).status, 404);
assert.equal((await post(tAcq, { action: "rattacher_boutique", organisation_id: ORG, boutique_id: UUID_INCONNU })).status, 404);

// Lecture : agrégats, filtre de type et configuration
r = await get(tAcq);
assert.equal(r.status, 200);
const liste = await r.json();
assert.equal(liste.length, 3);
const vueOrg = liste.find((o) => o.id === ORG);
assert.ok(vueOrg);
assert.equal(vueOrg.activite, "Maison");
assert.equal(vueOrg.nom, "Atelier Ndiaye & Fils");
assert.equal(vueOrg.boutiques.length, 2);
assert.deepEqual(vueOrg.boutiques.map((b) => b.id).sort(), [B1, B3].sort());
assert.equal(vueOrg.nb_boutiques, 2);
assert.equal(vueOrg.membres.length, 1);
assert.equal(vueOrg.membres[0].login, "awa.pro");
assert.equal(vueOrg.membres[0].compte_actif, true);
assert.equal(vueOrg.membres[0].actif, true);
assert.equal(vueOrg.nb_membres_actifs, 1);
assert.equal(vueOrg.nb_proprietaires_actifs, 1);
assert.equal(vueOrg.configuration.length, 1);
assert.equal(vueOrg.configuration[0].cle, "livraison");
assert.deepEqual(vueOrg.configuration[0].valeur, { zones: ["A", "B"] });

r = await get(tLect, "?type=interne");
assert.equal(r.status, 200);
let filtre = await r.json();
assert.deepEqual(filtre.map((o) => o.id), [ORG_INTERNE]);

r = await get(tAcq, "?type=partenaire");
assert.equal(r.status, 200);
filtre = await r.json();
assert.equal(filtre.some((o) => o.id === ORG), true);
assert.equal(filtre.some((o) => o.id === ORG_INTERNE), false);
assert.equal((await get(tAcq, "?type=autre")).status, 400);

console.log("lot1-admin-organisations.test.mjs OK");
