import assert from "node:assert/strict";
import { nouvelleBase, charger, jeton, appel } from "./harness.mjs";

const ORG_EXISTANT = "30000000-0000-4000-8000-000000000001";
const ORG_CIBLE = "30000000-0000-4000-8000-000000000002";
const ORG_LEGACY = "30000000-0000-4000-8000-000000000003";
const ORG_INCONNUE = "30000000-0000-4000-8000-0000000000ff";
const B_PRINCIPALE = "40000000-0000-4000-8000-000000000001";
const B_SIMPLE = "40000000-0000-4000-8000-000000000002";
const B_LEGACY = "40000000-0000-4000-8000-000000000003";
const B_INCONNUE = "40000000-0000-4000-8000-0000000000ff";

const db = nouvelleBase();
db.t.organisations = [
  { id: ORG_EXISTANT, nom: "Organisation Existante", type: "partenaire", statut: "actif", telephone: "330000000", email: "existante@example.com", adresse: "Rue Existante", ville: "Dakar", metadata: { activite: "mode", cree_via: "espace-partenaire" }, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" },
  { id: ORG_CIBLE, nom: "Organisation Cible", type: "partenaire", statut: "actif", metadata: { cree_via: "espace-partenaire" }, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" },
  { id: ORG_LEGACY, nom: "Ancienne Organisation", type: "partenaire", statut: "en_attente", metadata: {}, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" },
];
const boutiqueSeed = (id, organisationId, slug, nomPublic, principal = false) => ({
  id, organisation_id: organisationId, slug, nom_public: nomPublic, statut: "en_attente", plan_code: "starter",
  modes_livraison: ["plateforme"], categories: [], est_boutique_proprietaire: principal,
  wave_link: null, om_numero: null, logo_path: null,
});
db.t.boutiques = [
  boutiqueSeed(B_PRINCIPALE, ORG_EXISTANT, "principale-existante", "Principale Existante", true),
  boutiqueSeed(B_SIMPLE, ORG_EXISTANT, "boutique-simple", "Boutique Simple"),
  boutiqueSeed(B_LEGACY, ORG_LEGACY, "boutique-legacy", "Boutique Legacy"),
];
db.t.boutiques_compteurs = db.t.boutiques.map((b) => ({ boutique_id: b.id, nb_produits: 0, nb_vendeurs: 0, nb_commandes: 0, nb_bannieres: 0 }));
db.t.comptes = [{ id: "staff.lot1", login: "staff.lot1", nom: "Staff", role: "staff", actif: true }];

const h = await charger("admin-boutiques");
const adm = await jeton({ sub: "root", nom: "Admin", role: "admin" });
const staff = await jeton({ sub: "staff.lot1", nom: "Staff", role: "staff" });
const post = (t, c) => appel(h, "POST", "admin-boutiques", t, c);
const boutique = (id) => db.t.boutiques.find((b) => b.id === id);
const organisation = (id) => db.t.organisations.find((o) => o.id === id);
const dernierJournal = () => db.t.journal.at(-1);

assert.equal((await post(null, {})).status, 401);
assert.equal((await post(staff, {})).status, 401);

// Création : organisation fournie invalide ou inconnue
let nbOrganisations = db.t.organisations.length;
let nbBoutiques = db.t.boutiques.length;
let r = await post(adm, { nom_public: "Boutique Invalide", organisation_id: "pas-un-uuid" });
assert.equal(r.status, 400);
assert.equal((await r.json()).error, "Organisation invalide");
r = await post(adm, { nom_public: "Boutique Inconnue", organisation_id: ORG_INCONNUE });
assert.equal(r.status, 400);
assert.equal((await r.json()).error, "Organisation introuvable");
assert.equal(db.t.organisations.length, nbOrganisations);
assert.equal(db.t.boutiques.length, nbBoutiques);

// Création rattachée à une organisation existante : aucune nouvelle organisation
r = await post(adm, { nom_public: "Boutique Existante", slug: "boutique-existante", organisation_id: ORG_EXISTANT, activite: "ignoree" });
assert.equal(r.status, 201, JSON.stringify(await r.clone().json().catch(() => ({}))));
const creeExistante = await r.json();
const B_EXISTANTE = creeExistante.id;
assert.equal(creeExistante.ok, true);
assert.equal(creeExistante.organisation_id, ORG_EXISTANT);
assert.equal(db.t.organisations.length, nbOrganisations);
assert.equal(boutique(B_EXISTANTE).organisation_id, ORG_EXISTANT);
assert.equal(boutique(B_EXISTANTE).est_boutique_proprietaire, false);
assert.deepEqual(organisation(ORG_EXISTANT).metadata, { activite: "mode", cree_via: "espace-partenaire" });
let j = dernierJournal();
assert.equal(j.action, "boutique.cree");
assert.equal(j.ressource, "boutique");
assert.equal(j.ressource_id, B_EXISTANTE);
assert.equal(j.organisation_id, ORG_EXISTANT);
assert.equal(j.apres.organisation_id, ORG_EXISTANT);
assert.equal(j.apres.activite, "mode");

// Création sans organisation : l'organisation est créée avec l'activité et cree_via
r = await post(adm, { nom_public: "Boutique Auto", slug: "boutique-auto", activite: "alimentation" });
assert.equal(r.status, 201, JSON.stringify(await r.clone().json().catch(() => ({}))));
const creeAuto = await r.json();
const B_AUTO = creeAuto.id;
const ORG_AUTO = creeAuto.organisation_id;
assert.ok(ORG_AUTO);
assert.equal(db.t.organisations.length, nbOrganisations + 1);
const orgAuto = organisation(ORG_AUTO);
assert.equal(orgAuto.nom, "Boutique Auto");
assert.equal(orgAuto.type, "partenaire");
assert.equal(orgAuto.statut, "en_attente");
assert.deepEqual(orgAuto.metadata, { activite: "alimentation", cree_via: "admin-boutiques", slug: "boutique-auto" });
assert.equal(boutique(B_AUTO).organisation_id, ORG_AUTO);
j = dernierJournal();
assert.equal(j.action, "boutique.cree");
assert.equal(j.organisation_id, ORG_AUTO);
assert.equal(j.apres.organisation_id, ORG_AUTO);
assert.equal(j.apres.activite, "alimentation");

// Déplacement d'une boutique vers une organisation cible
let avantJournal = db.t.journal.length;
r = await post(adm, { id: B_SIMPLE, organisation_id: ORG_CIBLE, nom_public: "Boutique Déplacée" });
assert.equal(r.status, 200);
const deplace = await r.json();
assert.equal(deplace.organisation_id, ORG_CIBLE);
assert.equal(boutique(B_SIMPLE).organisation_id, ORG_CIBLE);
assert.equal(boutique(B_SIMPLE).nom_public, "Boutique Déplacée");
j = dernierJournal();
assert.equal(j.action, "boutique.rattachee");
assert.equal(j.ressource_id, B_SIMPLE);
assert.equal(j.organisation_id, ORG_CIBLE);
assert.equal(j.avant.organisation_id, ORG_EXISTANT);
assert.equal(j.apres.organisation_id, ORG_CIBLE);
assert.equal(organisation(ORG_CIBLE).nom, "Organisation Cible");
assert.deepEqual(organisation(ORG_CIBLE).metadata, { cree_via: "espace-partenaire" });
assert.equal(db.t.journal.length, avantJournal + 1);

// La boutique principale ne peut pas changer d'organisation
avantJournal = db.t.journal.length;
r = await post(adm, { id: B_PRINCIPALE, organisation_id: ORG_CIBLE });
assert.equal(r.status, 409);
assert.match((await r.json()).error, /principale/);
assert.equal(boutique(B_PRINCIPALE).organisation_id, ORG_EXISTANT);
assert.equal(db.t.journal.length, avantJournal);
r = await post(adm, { id: B_PRINCIPALE, organisation_id: "bad" });
assert.equal(r.status, 400);
r = await post(adm, { id: B_PRINCIPALE, organisation_id: ORG_INCONNUE });
assert.equal(r.status, 400);

// Mise à jour sans changement d'organisation : pas d'événement de rattachement
r = await post(adm, { id: B_PRINCIPALE, nom_public: "Principale Renommée" });
assert.equal(r.status, 200);
assert.equal((await r.json()).organisation_id, ORG_EXISTANT);
assert.equal(boutique(B_PRINCIPALE).organisation_id, ORG_EXISTANT);
j = dernierJournal();
assert.equal(j.action, "boutique.modifie");
assert.equal(j.avant.organisation_id, ORG_EXISTANT);
assert.equal(j.apres.organisation_id, ORG_EXISTANT);

// Même organisation fournie explicitement : autorisé pour la principale
r = await post(adm, { id: B_PRINCIPALE, organisation_id: ORG_EXISTANT, nom_public: "Principale Toujours Là" });
assert.equal(r.status, 200);
assert.equal(boutique(B_PRINCIPALE).organisation_id, ORG_EXISTANT);
assert.equal(dernierJournal().action, "boutique.modifie");

// organisation_id null ou vide ignoré en mise à jour
r = await post(adm, { id: B_SIMPLE, organisation_id: "", nom_public: "Boutique Déplacée Vide" });
assert.equal(r.status, 200);
assert.equal((await r.json()).organisation_id, ORG_CIBLE);
assert.equal(boutique(B_SIMPLE).organisation_id, ORG_CIBLE);
assert.equal(dernierJournal().action, "boutique.modifie");
r = await post(adm, { id: B_SIMPLE, organisation_id: null, nom_public: "Boutique Déplacée Nulle" });
assert.equal(r.status, 200);
assert.equal((await r.json()).organisation_id, ORG_CIBLE);
assert.equal(boutique(B_SIMPLE).organisation_id, ORG_CIBLE);
assert.equal(dernierJournal().action, "boutique.modifie");

// Organisation cree_via non admin-boutiques : pas de synchronisation même si elle est seule
r = await post(adm, { id: B_SIMPLE, nom_public: "Boutique Déplacée Finale", activite: "beaute" });
assert.equal(r.status, 200);
assert.equal(organisation(ORG_CIBLE).nom, "Organisation Cible");
assert.deepEqual(organisation(ORG_CIBLE).metadata, { cree_via: "espace-partenaire" });

// Organisation legacy sans cree_via et boutique unique : synchronisation autorisée
r = await post(adm, { id: B_LEGACY, nom_public: "Boutique Legacy Renommée", activite: "tech", telephone_public: "770001122", email_public: "Legacy@Example.com" });
assert.equal(r.status, 200);
const orgLegacy = organisation(ORG_LEGACY);
assert.equal(orgLegacy.nom, "Boutique Legacy Renommée");
assert.equal(orgLegacy.telephone, "770001122");
assert.equal(orgLegacy.email, "legacy@example.com");
assert.equal(orgLegacy.statut, "en_attente");
assert.deepEqual(orgLegacy.metadata, { activite: "tech" });
assert.equal(boutique(B_LEGACY).nom_public, "Boutique Legacy Renommée");

// Organisation créée par admin-boutiques et boutique unique : synchronisation du statut et de l'activité
r = await post(adm, { id: B_AUTO, nom_public: "Boutique Auto Renommée", telephone_public: "770001123", email_public: "auto@example.com", adresse: "Rue Auto", ville: "Thiès", activite: "mode" });
assert.equal(r.status, 200);
assert.equal(organisation(ORG_AUTO).nom, "Boutique Auto Renommée");
assert.equal(organisation(ORG_AUTO).telephone, "770001123");
assert.equal(organisation(ORG_AUTO).email, "auto@example.com");
assert.equal(organisation(ORG_AUTO).adresse, "Rue Auto");
assert.equal(organisation(ORG_AUTO).ville, "Thiès");
assert.equal(organisation(ORG_AUTO).statut, "en_attente");
assert.deepEqual(organisation(ORG_AUTO).metadata, { activite: "mode", cree_via: "admin-boutiques", slug: "boutique-auto" });
assert.equal(dernierJournal().action, "boutique.modifie");
assert.equal(dernierJournal().organisation_id, ORG_AUTO);

r = await post(adm, { id: B_AUTO, nom_public: "Boutique Auto Renommée", statut: "active", forcer: true, om_numero: "770001124" });
assert.equal(r.status, 200);
assert.equal(boutique(B_AUTO).statut, "active");
assert.equal(organisation(ORG_AUTO).statut, "actif");
assert.equal(organisation(ORG_AUTO).nom, "Boutique Auto Renommée");
assert.deepEqual(organisation(ORG_AUTO).metadata, { activite: "mode", cree_via: "admin-boutiques", slug: "boutique-auto" });

// Une seconde boutique dans la même organisation bloque la synchronisation
r = await post(adm, { nom_public: "Boutique Auto 2", slug: "boutique-auto-2", organisation_id: ORG_AUTO });
assert.equal(r.status, 201);
const B_AUTO_2 = (await r.json()).id;
assert.equal(boutique(B_AUTO_2).organisation_id, ORG_AUTO);
assert.equal(db.t.organisations.length, nbOrganisations + 1);
r = await post(adm, { id: B_AUTO, nom_public: "Boutique Auto Sans Sync", activite: "tech" });
assert.equal(r.status, 200);
assert.equal(boutique(B_AUTO).nom_public, "Boutique Auto Sans Sync");
assert.equal(organisation(ORG_AUTO).nom, "Boutique Auto Renommée");
assert.deepEqual(organisation(ORG_AUTO).metadata, { activite: "mode", cree_via: "admin-boutiques", slug: "boutique-auto" });

// Erreurs de mise à jour
r = await post(adm, { id: B_INCONNUE, nom_public: "Fantôme" });
assert.equal(r.status, 404);
r = await post(adm, { id: "pas-un-uuid", nom_public: "Fantôme" });
assert.equal(r.status, 400);

console.log("lot1-admin-boutiques.test.mjs OK");
