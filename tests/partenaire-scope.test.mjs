import assert from "node:assert/strict";
import { nouvelleBase } from "./harness.mjs";
import {
  appartenancesOrganisation,
  boutiquesAutorisees,
  resoudrePortee,
} from "./functions/_shared/scope.ts";

const ORG_A = "00000000-0000-4000-8000-0000000000a1";
const ORG_B = "00000000-0000-4000-8000-0000000000a2";
const ORG_S = "00000000-0000-4000-8000-0000000000a3";
const ORG_G = "00000000-0000-4000-8000-0000000000a4";
const B_A1 = "00000000-0000-4000-8000-0000000000c1";
const B_A2 = "00000000-0000-4000-8000-0000000000c2";
const B_A3 = "00000000-0000-4000-8000-0000000000c3";
const B_B1 = "00000000-0000-4000-8000-0000000000d1";
const B_S1 = "00000000-0000-4000-8000-0000000000e1";
const B_G1 = "00000000-0000-4000-8000-0000000000e2";

const C_A = "00000000-0000-4000-8000-000000000001";
const C_MULTI = "00000000-0000-4000-8000-000000000002";
const C_INACTIF = "00000000-0000-4000-8000-000000000003";
const C_SUSP = "00000000-0000-4000-8000-000000000004";
const C_B = "00000000-0000-4000-8000-000000000005";
const C_ROLE_BAD = "00000000-0000-4000-8000-000000000006";
const C_NONE = "00000000-0000-4000-8000-000000000007";
const C_REVOKE = "00000000-0000-4000-8000-000000000008";
const C_GAMMA = "00000000-0000-4000-8000-000000000009";

const donnees = {
  organisations: [
    { id: ORG_A, nom: "Alpha", type: "partenaire", statut: "actif" },
    { id: ORG_B, nom: "Beta", type: null, statut: "actif" },
    { id: ORG_S, nom: "Suspendue", type: "partenaire", statut: "suspendu" },
    { id: ORG_G, nom: "Gamma", type: "partenaire", statut: "actif" },
  ],
  boutiques: [
    { id: B_A1, organisation_id: ORG_A, slug: "a1", nom_public: "Boutique A1", statut: "active", secret: "ne-pas-fuiter" },
    { id: B_A2, organisation_id: ORG_A, slug: "a2", nom_public: "Boutique A2", statut: "brouillon", secret: "ne-pas-fuiter" },
    { id: B_A3, organisation_id: ORG_A, slug: "a3", nom_public: "Boutique A3", statut: "suspendue" },
    { id: B_B1, organisation_id: ORG_B, slug: "b1", nom_public: "Boutique B1", statut: "active" },
    { id: B_S1, organisation_id: ORG_S, slug: "s1", nom_public: "Boutique S1", statut: "active" },
    { id: B_G1, organisation_id: ORG_G, slug: "g1", nom_public: "Boutique G1", statut: "brouillon" },
  ],
  membres_organisation: [
    { id: "m-a", compte_id: C_A, organisation_id: ORG_A, role: "proprietaire", actif: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "m-multi-a", compte_id: C_MULTI, organisation_id: ORG_A, role: "proprietaire", actif: true, created_at: "2026-01-02T00:00:00.000Z" },
    { id: "m-multi-b", compte_id: C_MULTI, organisation_id: ORG_B, role: "lecture", actif: true, created_at: "2026-01-03T00:00:00.000Z" },
    { id: "m-inactif", compte_id: C_INACTIF, organisation_id: ORG_A, role: "lecture", actif: false, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "m-susp", compte_id: C_SUSP, organisation_id: ORG_S, role: "lecture", actif: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "m-b", compte_id: C_B, organisation_id: ORG_B, role: "lecture", actif: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "m-role-bad", compte_id: C_ROLE_BAD, organisation_id: ORG_A, role: "superadmin", actif: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "m-revoke", compte_id: C_REVOKE, organisation_id: ORG_A, role: "lecture", actif: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "m-gamma", compte_id: C_GAMMA, organisation_id: ORG_G, role: "lecture", actif: true, created_at: "2026-01-01T00:00:00.000Z" },
  ],
};

const nouvelle = () => {
  const db = nouvelleBase();
  Object.assign(db.t, structuredClone(donnees));
  return db;
};

const acteur = (sub, extra = {}) => ({
  sub,
  nom: "Test",
  role: "partner",
  boutique_id: null,
  token_version: 0,
  ...extra,
});

const boutiqueAttendue = (id, organisation_id, slug, nom_public, statut) => ({ id, organisation_id, slug, nom_public, statut });

{
  const db = nouvelle();
  const ba = await boutiquesAutorisees(db, ORG_A);
  assert.deepEqual(ba, [
    boutiqueAttendue(B_A1, ORG_A, "a1", "Boutique A1", "active"),
    boutiqueAttendue(B_A2, ORG_A, "a2", "Boutique A2", "brouillon"),
    boutiqueAttendue(B_A3, ORG_A, "a3", "Boutique A3", "suspendue"),
  ]);
  assert.ok(ba.every((b) => !("secret" in b)));
  assert.deepEqual(await boutiquesAutorisees(db, ORG_B), [boutiqueAttendue(B_B1, ORG_B, "b1", "Boutique B1", "active")]);
  assert.deepEqual(await boutiquesAutorisees(db, ORG_A.replace("a1", "ff")), []);
}

{
  const db = nouvelle();
  const app = await appartenancesOrganisation(db, C_A);
  assert.equal(app.organisations.length, 1);
  assert.deepEqual(app.active, {
    id: ORG_A,
    nom: "Alpha",
    type: "partenaire",
    statut: "actif",
    role: "proprietaire",
    membre_id: "m-a",
    depuis: "2026-01-01T00:00:00.000Z",
  });
  const multi = await appartenancesOrganisation(db, C_MULTI);
  assert.deepEqual(multi.organisations.map((o) => o.id), [ORG_A, ORG_B]);
  const b = await appartenancesOrganisation(db, C_MULTI, ORG_B);
  assert.equal(b.active.role, "lecture");
  assert.equal((await appartenancesOrganisation(db, C_SUSP)).active, null);
  assert.equal((await appartenancesOrganisation(db, C_INACTIF)).active, null);
  assert.equal((await appartenancesOrganisation(db, C_ROLE_BAD)).active, null);
  assert.deepEqual((await appartenancesOrganisation(db, C_NONE)).organisations, []);
}

{
  const db = nouvelle();
  const resultat = await resoudrePortee(db, acteur(C_A, { boutique_id: B_B1 }));
  assert.equal(resultat.erreur, undefined);
  assert.deepEqual(resultat.portee, {
    compteId: C_A,
    membreId: "m-a",
    organisation: { id: ORG_A, nom: "Alpha", type: "partenaire", statut: "actif" },
    role: "proprietaire",
    depuis: "2026-01-01T00:00:00.000Z",
    boutiques: [
      boutiqueAttendue(B_A1, ORG_A, "a1", "Boutique A1", "active"),
      boutiqueAttendue(B_A2, ORG_A, "a2", "Boutique A2", "brouillon"),
      boutiqueAttendue(B_A3, ORG_A, "a3", "Boutique A3", "suspendue"),
    ],
    boutiqueActive: boutiqueAttendue(B_A1, ORG_A, "a1", "Boutique A1", "active"),
  });

  const choisie = await resoudrePortee(db, acteur(C_A), { organisation_id: ORG_A.toUpperCase(), boutique_id: B_A2.toUpperCase() });
  assert.equal(choisie.portee.organisation.id, ORG_A);
  assert.equal(choisie.portee.boutiqueActive.id, B_A2);
  assert.equal(choisie.portee.boutiqueActive.statut, "brouillon");

  const sansDemande = await resoudrePortee(db, acteur(C_A), null);
  assert.equal(sansDemande.portee.organisation.id, ORG_A);

  const multiB = await resoudrePortee(db, acteur(C_MULTI), { organisation_id: ORG_B });
  assert.equal(multiB.portee.role, "lecture");
  assert.equal(multiB.portee.organisation.id, ORG_B);
  assert.equal(multiB.portee.boutiqueActive.id, B_B1);

  const gamma = await resoudrePortee(db, acteur(C_GAMMA));
  assert.equal(gamma.portee.organisation.id, ORG_G);
  assert.equal(gamma.portee.boutiqueActive, null);
  assert.deepEqual(gamma.portee.boutiques, [boutiqueAttendue(B_G1, ORG_G, "g1", "Boutique G1", "brouillon")]);
}

const verifierRefus = async (resultat, status, code, message) => {
  assert.ok(resultat.erreur, JSON.stringify(resultat));
  assert.equal(resultat.portee, undefined);
  assert.equal(resultat.erreur.status, status);
  const corps = await resultat.erreur.json();
  assert.equal(corps.code, code);
  if (message) assert.equal(corps.error, message);
};

{
  const db = nouvelle();
  await verifierRefus(await resoudrePortee(db, acteur(C_A), { organisation_id: ORG_B }), 403, "organisation_hors_portee", "Organisation non autorisée");
  await verifierRefus(await resoudrePortee(db, acteur(C_A), { organisation_id: ORG_A, boutique_id: B_B1 }), 403, "boutique_hors_portee", "Boutique non autorisée");
  await verifierRefus(await resoudrePortee(db, acteur(C_A), { organisation_id: "pas-un-uuid" }), 400, "organisation_invalide");
  await verifierRefus(await resoudrePortee(db, acteur(C_A), { organisation_id: 42 }), 400, "organisation_invalide");
  await verifierRefus(await resoudrePortee(db, acteur(C_A), { boutique_id: "pas-un-uuid" }), 400, "boutique_invalide");
  await verifierRefus(await resoudrePortee(db, acteur(C_A), { organisation_id: ORG_A, boutique_id: 42 }), 400, "boutique_invalide");

  await verifierRefus(await resoudrePortee(db, acteur(C_B), { organisation_id: ORG_A }), 403, "organisation_hors_portee");
  await verifierRefus(await resoudrePortee(db, acteur(C_INACTIF)), 403, "organisation_hors_portee");
  await verifierRefus(await resoudrePortee(db, acteur(C_SUSP)), 403, "organisation_hors_portee");
  await verifierRefus(await resoudrePortee(db, acteur(C_ROLE_BAD)), 403, "organisation_hors_portee");
  await verifierRefus(await resoudrePortee(db, acteur(C_NONE)), 403, "organisation_hors_portee");
  await verifierRefus(await resoudrePortee(db, { ...acteur(C_A), role: "staff" }), 403, "non_autorise");
  await verifierRefus(await resoudrePortee(db, { ...acteur(C_A), role: "admin" }), 403, "non_autorise");
}

{
  const db = nouvelle();
  const avant = await resoudrePortee(db, acteur(C_REVOKE));
  assert.equal(avant.portee.organisation.id, ORG_A);
  const membre = db.t.membres_organisation.find((m) => m.compte_id === C_REVOKE);
  membre.actif = false;
  await verifierRefus(await resoudrePortee(db, acteur(C_REVOKE)), 403, "organisation_hors_portee");
  membre.actif = true;
  assert.equal((await resoudrePortee(db, acteur(C_REVOKE))).portee.organisation.id, ORG_A);
}

const echec = {
  select: () => echec,
  eq: () => echec,
  in: () => echec,
  then: (res, rej) => Promise.resolve({ data: null, error: { message: "panne simulatee" } }).then(res, rej),
};

const avecPanne = async (db, table, action) => {
  const from = db.from;
  db.from = (t) => (t === table ? echec : from(t));
  try {
    return await action();
  } finally {
    db.from = from;
  }
};

{
  const db = nouvelle();
  await verifierRefus(
    await avecPanne(db, "membres_organisation", () => resoudrePortee(db, acteur(C_A))),
    500,
    undefined,
    "Erreur serveur",
  );
  await verifierRefus(
    await avecPanne(db, "organisations", () => resoudrePortee(db, acteur(C_A))),
    500,
    undefined,
    "Erreur serveur",
  );
  await verifierRefus(
    await avecPanne(db, "boutiques", () => resoudrePortee(db, acteur(C_A))),
    500,
    undefined,
    "Erreur serveur",
  );
  assert.equal(await avecPanne(db, "boutiques", () => boutiquesAutorisees(db, ORG_A)), null);
  assert.equal(await avecPanne(db, "membres_organisation", () => appartenancesOrganisation(db, C_A)), null);
}

console.log("partenaire-scope.test OK");
