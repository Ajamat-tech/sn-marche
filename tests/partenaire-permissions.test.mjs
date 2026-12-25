import assert from "node:assert/strict";
import { nouvelleBase } from "./harness.mjs";
import {
  PERMISSIONS_PARTENAIRE,
  ROLES_PARTENAIRE,
  aPermissionPartenaire,
  exiger,
  exigerPartenaire,
  permissionsDe,
  permissionsPartenaire,
} from "./functions/_shared/permissions.ts";
import { ROLES_ORGANISATION, roleOrganisationValide } from "./functions/_shared/scope.ts";

const ATTENDU = {
  proprietaire: [
    "partenaire.tableau.voir",
    "partenaire.organisation.voir",
    "partenaire.organisation.modifier",
    "partenaire.organisation.encaissement",
    "partenaire.boutiques.voir",
    "partenaire.boutiques.modifier",
    "partenaire.boutiques.exploiter",
    "partenaire.catalogue.voir",
    "partenaire.catalogue.modifier",
    "partenaire.stock.voir",
    "partenaire.stock.gerer",
    "partenaire.commandes.voir",
    "partenaire.commandes.gerer",
    "partenaire.livraison.voir",
    "partenaire.livraison.gerer",
    "partenaire.finance.voir",
    "partenaire.journal.voir",
    "partenaire.avis.voir",
    "partenaire.avis.repondre",
    "partenaire.avis.signaler",
    "partenaire.equipe.voir",
    "partenaire.equipe.gerer",
    "partenaire.clients.voir",
    "partenaire.clients.modifier",
    "partenaire.promotions.voir",
    "partenaire.promotions.gerer",
    "partenaire.finance.declarer_paiement",
    "partenaire.assistance.voir",
    "partenaire.assistance.creer",
    "partenaire.notifications.voir",
    "partenaire.notifications.gerer",
  ],
  responsable: [
    "partenaire.tableau.voir",
    "partenaire.organisation.voir",
    "partenaire.organisation.modifier",
    "partenaire.boutiques.voir",
    "partenaire.boutiques.modifier",
    "partenaire.boutiques.exploiter",
    "partenaire.catalogue.voir",
    "partenaire.catalogue.modifier",
    "partenaire.stock.voir",
    "partenaire.stock.gerer",
    "partenaire.commandes.voir",
    "partenaire.commandes.gerer",
    "partenaire.livraison.voir",
    "partenaire.livraison.gerer",
    "partenaire.finance.voir",
    "partenaire.journal.voir",
    "partenaire.avis.voir",
    "partenaire.avis.repondre",
    "partenaire.avis.signaler",
    "partenaire.equipe.voir",
    "partenaire.clients.voir",
    "partenaire.clients.modifier",
    "partenaire.promotions.voir",
    "partenaire.promotions.gerer",
    "partenaire.finance.declarer_paiement",
    "partenaire.assistance.voir",
    "partenaire.assistance.creer",
    "partenaire.notifications.voir",
    "partenaire.notifications.gerer",
  ],
  acquisition: [
    "partenaire.tableau.voir",
    "partenaire.organisation.voir",
    "partenaire.boutiques.voir",
    "partenaire.boutiques.modifier",
    "partenaire.catalogue.voir",
    "partenaire.promotions.voir",
    "partenaire.promotions.gerer",
    "partenaire.assistance.voir",
    "partenaire.assistance.creer",
    "partenaire.notifications.voir",
    "partenaire.notifications.gerer",
  ],
  catalogue: [
    "partenaire.tableau.voir",
    "partenaire.organisation.voir",
    "partenaire.boutiques.voir",
    "partenaire.catalogue.voir",
    "partenaire.catalogue.modifier",
    "partenaire.stock.voir",
    "partenaire.stock.gerer",
    "partenaire.avis.voir",
    "partenaire.avis.signaler",
    "partenaire.promotions.voir",
    "partenaire.promotions.gerer",
    "partenaire.assistance.voir",
    "partenaire.assistance.creer",
    "partenaire.notifications.voir",
    "partenaire.notifications.gerer",
  ],
  relation: [
    "partenaire.tableau.voir",
    "partenaire.organisation.voir",
    "partenaire.boutiques.voir",
    "partenaire.boutiques.exploiter",
    "partenaire.catalogue.voir",
    "partenaire.stock.voir",
    "partenaire.commandes.voir",
    "partenaire.commandes.gerer",
    "partenaire.livraison.voir",
    "partenaire.avis.voir",
    "partenaire.avis.repondre",
    "partenaire.avis.signaler",
    "partenaire.clients.voir",
    "partenaire.clients.modifier",
    "partenaire.promotions.voir",
    "partenaire.assistance.voir",
    "partenaire.assistance.creer",
    "partenaire.notifications.voir",
    "partenaire.notifications.gerer",
  ],
  logistique: [
    "partenaire.tableau.voir",
    "partenaire.organisation.voir",
    "partenaire.boutiques.voir",
    "partenaire.boutiques.exploiter",
    "partenaire.catalogue.voir",
    "partenaire.stock.voir",
    "partenaire.commandes.voir",
    "partenaire.commandes.gerer",
    "partenaire.livraison.voir",
    "partenaire.livraison.gerer",
    "partenaire.clients.voir",
    "partenaire.assistance.voir",
    "partenaire.assistance.creer",
    "partenaire.notifications.voir",
    "partenaire.notifications.gerer",
  ],
  finance: [
    "partenaire.tableau.voir",
    "partenaire.organisation.voir",
    "partenaire.boutiques.voir",
    "partenaire.commandes.voir",
    "partenaire.finance.voir",
    "partenaire.finance.declarer_paiement",
    "partenaire.assistance.voir",
    "partenaire.assistance.creer",
    "partenaire.notifications.voir",
    "partenaire.notifications.gerer",
  ],
  lecture: [
    "partenaire.tableau.voir",
    "partenaire.organisation.voir",
    "partenaire.boutiques.voir",
    "partenaire.catalogue.voir",
    "partenaire.stock.voir",
    "partenaire.commandes.voir",
    "partenaire.livraison.voir",
    "partenaire.avis.voir",
    "partenaire.avis.signaler",
    "partenaire.equipe.voir",
    "partenaire.promotions.voir",
    "partenaire.assistance.voir",
    "partenaire.notifications.voir",
    "partenaire.notifications.gerer",
  ],
};

const ROLES = Object.keys(ATTENDU);
const ORG_A = "00000000-0000-4000-8000-0000000000a1";
const ORG_B = "00000000-0000-4000-8000-0000000000a2";
const ORG_S = "00000000-0000-4000-8000-0000000000a3";
const B_A1 = "00000000-0000-4000-8000-0000000000b1";
const B_A2 = "00000000-0000-4000-8000-0000000000b2";
const B_B1 = "00000000-0000-4000-8000-0000000000b3";
const B_S1 = "00000000-0000-4000-8000-0000000000b4";

const COMPTE = {};
ROLES.forEach((role, i) => {
  COMPTE[role] = `00000000-0000-4000-8000-0000000001${i.toString(16).padStart(2, "0")}`;
});
const C_INACTIF = "00000000-0000-4000-8000-000000000201";
const C_SUSP = "00000000-0000-4000-8000-000000000202";
const C_ROLE_BAD = "00000000-0000-4000-8000-000000000203";
const C_NONE = "00000000-0000-4000-8000-000000000204";

const acteur = (sub, extra = {}) => ({
  sub,
  nom: "Test",
  role: "partner",
  boutique_id: null,
  token_version: 0,
  ...extra,
});

const nouvelle = () => {
  const db = nouvelleBase();
  db.t.organisations = [
    { id: ORG_A, nom: "Alpha", type: "partenaire", statut: "actif" },
    { id: ORG_B, nom: "Beta", type: "partenaire", statut: "actif" },
    { id: ORG_S, nom: "Suspendue", type: "partenaire", statut: "suspendu" },
  ];
  db.t.boutiques = [
    { id: B_A1, organisation_id: ORG_A, slug: "a1", nom_public: "Boutique A1", statut: "active" },
    { id: B_A2, organisation_id: ORG_A, slug: "a2", nom_public: "Boutique A2", statut: "brouillon" },
    { id: B_B1, organisation_id: ORG_B, slug: "b1", nom_public: "Boutique B1", statut: "active" },
    { id: B_S1, organisation_id: ORG_S, slug: "s1", nom_public: "Boutique S1", statut: "active" },
  ];
  db.t.membres_organisation = [
    ...ROLES.map((role) => ({
      id: `m-${role}`,
      compte_id: COMPTE[role],
      organisation_id: ORG_A,
      role,
      actif: true,
      created_at: "2026-01-01T00:00:00.000Z",
    })),
    { id: "m-inactif", compte_id: C_INACTIF, organisation_id: ORG_A, role: "proprietaire", actif: false, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "m-susp", compte_id: C_SUSP, organisation_id: ORG_S, role: "proprietaire", actif: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "m-role-bad", compte_id: C_ROLE_BAD, organisation_id: ORG_A, role: "superadmin", actif: true, created_at: "2026-01-01T00:00:00.000Z" },
  ];
  return db;
};

assert.deepEqual([...ROLES_ORGANISATION], ROLES);
assert.deepEqual(Object.keys(ROLES_PARTENAIRE), ROLES);
assert.equal(Object.keys(PERMISSIONS_PARTENAIRE).length, 31);
assert.equal(ATTENDU.proprietaire.length, 31);
assert.equal(ATTENDU.responsable.length, 29);
assert.equal(ATTENDU.acquisition.length, 11);
assert.equal(ATTENDU.catalogue.length, 15);
assert.equal(ATTENDU.relation.length, 19);
assert.equal(ATTENDU.logistique.length, 15);
assert.equal(ATTENDU.finance.length, 10);
assert.equal(ATTENDU.lecture.length, 14);
for (const role of ["acquisition", "finance", "lecture"]) assert.ok(!ATTENDU[role].includes("partenaire.clients.voir"));
assert.equal(new Set(Object.values(ATTENDU).flat()).size, 31);

for (const role of ROLES) {
  assert.deepEqual([...ROLES_PARTENAIRE[role].permissions].sort(), [...ATTENDU[role]].sort());
  assert.deepEqual(permissionsPartenaire(role).sort(), [...ATTENDU[role]].sort());
  assert.ok(ROLES_PARTENAIRE[role].libelle.length > 0);
  for (const permission of ATTENDU[role]) {
    assert.equal(typeof PERMISSIONS_PARTENAIRE[permission], "string");
    assert.ok(PERMISSIONS_PARTENAIRE[permission].length > 0);
  }
  assert.ok(roleOrganisationValide(role));
}
for (const invalide of ["partner", "admin", "", "__proto__", "constructor", null, undefined, 3]) {
  assert.equal(roleOrganisationValide(invalide), false);
}

for (const role of ROLES) {
  for (const permission of Object.keys(PERMISSIONS_PARTENAIRE)) {
    assert.equal(aPermissionPartenaire(role, permission), ATTENDU[role].includes(permission), `${role} / ${permission}`);
  }
  assert.equal(aPermissionPartenaire(role, "toString"), false);
  assert.equal(aPermissionPartenaire(role, "__proto__"), false);
}
assert.equal(aPermissionPartenaire("inconnu", "partenaire.tableau.voir"), false);

{
  const db = nouvelle();
  for (const role of ROLES) {
    for (const permission of Object.keys(PERMISSIONS_PARTENAIRE)) {
      const resultat = await exigerPartenaire(db, acteur(COMPTE[role]), permission);
      if (ATTENDU[role].includes(permission)) {
        assert.equal(resultat.erreur, undefined, `${role} devrait avoir ${permission}`);
        assert.equal(resultat.portee.role, role);
        assert.equal(resultat.portee.organisation.id, ORG_A);
        assert.equal(resultat.portee.boutiques.length, 2);
        assert.equal(resultat.portee.boutiqueActive.id, B_A1);
      } else {
        assert.ok(resultat.erreur, `${role} ne devrait pas avoir ${permission}`);
        assert.equal(resultat.portee, undefined);
        assert.equal(resultat.erreur.status, 403);
        const corps = await resultat.erreur.json();
        assert.equal(corps.code, "permission_refusee");
        assert.equal(corps.permission, permission);
        assert.equal(corps.role, role);
        assert.equal(corps.accordable, false);
      }
    }
  }
}

{
  const db = nouvelle();
  const from = db.from;
  let appelsBase = 0;
  db.from = (table) => {
    appelsBase++;
    return from(table);
  };
  const inconnues = [
    "partenaire.inconnue",
    "partenaire.clients.exporter",
    "partenaire.equipe.supprimer",
    "tableau.voir",
    "boutiques.voir",
    "PARTENAIRE.TABLEAU.VOIR",
    "partenaire.tableau.voir ",
    "toString",
    "constructor",
    "__proto__",
    "",
    42,
    null,
    undefined,
    {},
  ];
  for (const permission of inconnues) {
    const resultat = await exigerPartenaire(db, acteur(COMPTE.proprietaire), permission);
    assert.ok(resultat.erreur, String(permission));
    assert.equal(resultat.portee, undefined);
    assert.equal(resultat.erreur.status, 403);
    const corps = await resultat.erreur.json();
    assert.equal(corps.code, "permission_refusee");
    assert.equal(corps.role, "partner");
    assert.equal(corps.accordable, false);
    assert.equal("permission" in corps, false);
  }
  for (const role of ["staff", "admin", "vendeur", "livreur", "root"]) {
    const resultat = await exigerPartenaire(db, acteur(COMPTE.proprietaire, { role }), "partenaire.tableau.voir");
    assert.ok(resultat.erreur, role);
    assert.equal(resultat.portee, undefined);
    assert.equal(resultat.erreur.status, 403);
    const corps = await resultat.erreur.json();
    assert.equal(corps.code, "permission_refusee");
    assert.equal(corps.role, role);
    assert.equal(corps.permission, "partenaire.tableau.voir");
    assert.equal(corps.accordable, false);
  }
  db.from = from;
  assert.equal(appelsBase, 0);
}

{
  const db = nouvelle();
  const prop = acteur(COMPTE.proprietaire, { boutique_id: B_B1 });
  let resultat = await exigerPartenaire(db, prop, "partenaire.tableau.voir", { organisation_id: ORG_B });
  assert.equal(resultat.erreur.status, 403);
  assert.equal((await resultat.erreur.json()).code, "organisation_hors_portee");

  resultat = await exigerPartenaire(db, prop, "partenaire.tableau.voir", { organisation_id: ORG_A, boutique_id: B_B1 });
  assert.equal(resultat.erreur.status, 403);
  assert.equal((await resultat.erreur.json()).code, "boutique_hors_portee");

  resultat = await exigerPartenaire(db, prop, "partenaire.tableau.voir", { organisation_id: "pas-un-uuid" });
  assert.equal(resultat.erreur.status, 400);
  assert.equal((await resultat.erreur.json()).code, "organisation_invalide");

  resultat = await exigerPartenaire(db, prop, "partenaire.tableau.voir", { boutique_id: "pas-un-uuid" });
  assert.equal(resultat.erreur.status, 400);
  assert.equal((await resultat.erreur.json()).code, "boutique_invalide");

  resultat = await exigerPartenaire(db, prop, "partenaire.tableau.voir");
  assert.equal(resultat.portee.boutiqueActive.id, B_A1);
  assert.equal(resultat.portee.boutiques.length, 2);
  assert.ok(!resultat.portee.boutiques.some((b) => b.organisation_id === ORG_B));
  assert.ok(!resultat.portee.boutiques.some((b) => b.secret));

  resultat = await exigerPartenaire(db, prop, "partenaire.tableau.voir", { organisation_id: ORG_A, boutique_id: B_A2 });
  assert.equal(resultat.portee.boutiqueActive.id, B_A2);

  const membre = db.t.membres_organisation.find((m) => m.compte_id === COMPTE.proprietaire);
  membre.actif = false;
  resultat = await exigerPartenaire(db, prop, "partenaire.tableau.voir");
  assert.equal(resultat.erreur.status, 403);
  assert.equal((await resultat.erreur.json()).code, "organisation_hors_portee");
  membre.actif = true;

  for (const compte of [C_INACTIF, C_SUSP, C_ROLE_BAD, C_NONE]) {
    resultat = await exigerPartenaire(db, acteur(compte), "partenaire.tableau.voir");
    assert.equal(resultat.erreur.status, 403, compte);
    assert.equal((await resultat.erreur.json()).code, "organisation_hors_portee");
  }
}

{
  const db = nouvelle();
  const fin = acteur(COMPTE.finance);
  const refusInitial = await exiger(db, fin, "tableau.voir");
  assert.equal(refusInitial.status, 403);
  assert.equal((await refusInitial.json()).code, "permission_refusee");

  db.t.demandes_acces = [{
    id: "acces-1",
    compte_id: COMPTE.finance,
    permission: "partenaire.catalogue.voir",
    statut: "accordee",
    expire_le: null,
    usages_restants: null,
  }];
  let resultat = await exigerPartenaire(db, fin, "partenaire.catalogue.voir");
  assert.equal(resultat.erreur.status, 403);
  assert.equal((await resultat.erreur.json()).code, "permission_refusee");

  const droits = await permissionsDe(db, fin);
  assert.equal(droits.role, "partner");
  assert.deepEqual(droits.permissions, []);
  assert.deepEqual(droits.temporaires, []);

  const prop = acteur(COMPTE.proprietaire);
  const refusStaff = await exiger(db, prop, "tableau.voir");
  assert.equal(refusStaff.status, 403);
  const corps = await refusStaff.json();
  assert.equal(corps.code, "permission_refusee");
  assert.equal(corps.role, "partner");
  assert.equal(corps.accordable, false);

  resultat = await exigerPartenaire(db, fin, "tableau.voir");
  assert.equal(resultat.erreur.status, 403);
  assert.equal((await resultat.erreur.json()).code, "permission_refusee");
}

console.log("partenaire-permissions.test OK");
