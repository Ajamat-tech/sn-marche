import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nouvelleBase, charger } from "./harness.mjs";
import { newPartnerPinRecord } from "./functions/_shared/auth.ts";
import {
  MODULES_PARTENAIRES,
  MODULE_TABLEAU,
  filtrerModulesActifs,
  messageModuleDesactive,
  moduleActif,
  moduleConnu,
  valeurDesactiveModule,
} from "./functions/_shared/configuration.ts";
import { resoudrePortee } from "./functions/_shared/scope.ts";
import { appartenancesOrganisation } from "./functions/_shared/scope.ts";

const configSupabase = readFileSync(new URL("../supabase/config.toml", import.meta.url), "utf8");
assert.equal(/^\s*project_id\s*=/m.test(configSupabase), false, "config.toml ne doit pas figer de projet");
assert.match(configSupabase, /^\[functions\.partenaire-auth\]$/m);
assert.equal((configSupabase.match(/^\[functions\.[a-z0-9-]+\]$/gm) ?? []).length, 45);
const readmeSupabase = readFileSync(new URL("../supabase/README.md", import.meta.url), "utf8");
assert.match(readmeSupabase, /--project-ref <ref>/i);
assert.match(readmeSupabase, /PIN_PEPPER/);

const ORG_A = "00000000-0000-4000-8000-0000000000a1";
const ORG_B = "00000000-0000-4000-8000-0000000000a2";
const C_A = "00000000-0000-4000-8000-000000000001";
const C_MULTI = "00000000-0000-4000-8000-000000000002";

const attendus = [
  "module.tableau",
  "module.commandes",
  "module.catalogue",
  "module.stock",
  "module.clients",
  "module.finance",
  "module.reglements",
  "module.statistiques",
  "module.promotions",
  "module.vitrine",
  "module.avis",
  "module.equipe",
  "module.assistance",
  "module.notifications",
  "module.journal",
];
assert.deepEqual([...MODULES_PARTENAIRES], attendus);
assert.equal(MODULE_TABLEAU, "module.tableau");
assert.equal(moduleConnu("module.tableau"), true);
assert.equal(moduleConnu("module.declaration_paiement"), false);
assert.equal(moduleConnu("tableau"), false);
assert.equal(moduleConnu(42), false);

assert.equal(valeurDesactiveModule({ actif: false }), true);
assert.equal(valeurDesactiveModule({ actif: false, raison: "test" }), true);
assert.equal(valeurDesactiveModule({ actif: true }), false);
assert.equal(valeurDesactiveModule({ actif: "false" }), false);
assert.equal(valeurDesactiveModule({ actif: 0 }), false);
assert.equal(valeurDesactiveModule({}), false);
assert.equal(valeurDesactiveModule(null), false);
assert.equal(valeurDesactiveModule(false), false);
assert.equal(valeurDesactiveModule([{ actif: false }]), false);
assert.match(messageModuleDesactive(MODULE_TABLEAU), /désactivé pour votre organisation/);
assert.match(messageModuleDesactive("module.commandes"), /^Le module Commandes est désactivé/);

const nouvelle = () => {
  const db = nouvelleBase();
  db.t.organisations = [
    { id: ORG_A, nom: "Alpha", type: "partenaire", statut: "actif" },
    { id: ORG_B, nom: "Bêta", type: "partenaire", statut: "actif" },
  ];
  db.t.membres_organisation = [
    { id: "m-a", organisation_id: ORG_A, compte_id: C_A, role: "proprietaire", actif: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "m-multi-a", organisation_id: ORG_A, compte_id: C_MULTI, role: "proprietaire", actif: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "m-multi-b", organisation_id: ORG_B, compte_id: C_MULTI, role: "lecture", actif: true, created_at: "2026-01-02T00:00:00.000Z" },
  ];
  db.t.organisation_configuration = [];
  db.t.journal = [];
  return db;
};

{
  const db = nouvelle();
  assert.equal(await moduleActif(db, ORG_A), true);
  assert.equal(db.t.organisation_configuration.length, 0);
  assert.deepEqual((await filtrerModulesActifs(db, [{ id: ORG_A }, { id: ORG_B }]))?.map((o) => o.id), [ORG_A, ORG_B]);
  assert.equal(db.t.organisation_configuration.length, 0);

  db.t.organisation_configuration.push({ organisation_id: ORG_A, cle: "module.tableau", valeur: { actif: false } });
  assert.equal(await moduleActif(db, ORG_A), false);
  assert.equal(await moduleActif(db, ORG_B), true);
  assert.equal(await moduleActif(db, ORG_A, "module.commandes"), true);
  assert.deepEqual((await filtrerModulesActifs(db, [{ id: ORG_A }, { id: ORG_B }]))?.map((o) => o.id), [ORG_B]);
  assert.equal(db.t.organisation_configuration.length, 1);

  db.t.organisation_configuration[0].valeur = { actif: true };
  assert.equal(await moduleActif(db, ORG_A), true);
  for (const valeur of [{ actif: "false" }, { actif: 0 }, { autre: false }, null, [], "false"]) {
    db.t.organisation_configuration[0].valeur = valeur;
    assert.equal(await moduleActif(db, ORG_A), true, JSON.stringify(valeur));
  }

  db.t.organisation_configuration[0].valeur = { actif: false };
  db.t.organisation_configuration[0].cle = "module.commandes";
  assert.equal(await moduleActif(db, ORG_A), true);
  assert.equal(await moduleActif(db, ORG_A, "module.commandes"), false);
  await assert.rejects(() => moduleActif(db, ORG_A, "module.inconnu"), /Module inconnu/);
  await assert.rejects(() => filtrerModulesActifs(db, [{ id: ORG_A }], "tableau"), /Module inconnu/);
}

const echec = {
  select: () => echec,
  eq: () => echec,
  in: () => echec,
  then: (res, rej) => Promise.resolve({ data: null, error: { message: "panne simulee" } }).then(res, rej),
};

{
  const db = nouvelle();
  const from = db.from;
  db.from = (t) => (t === "organisation_configuration" ? echec : from(t));
  assert.equal(await moduleActif(db, ORG_A), null);
  assert.equal(await filtrerModulesActifs(db, [{ id: ORG_A }]), null);
  const resultat = await resoudrePortee(db, { sub: C_A, nom: "Alpha", role: "partner", boutique_id: null, token_version: 0 }, { module: MODULE_TABLEAU });
  assert.equal(resultat.erreur?.status, 500);
  assert.equal((await resultat.erreur?.json())?.error, "Erreur serveur");
  db.from = from;
}

{
  const db = nouvelle();
  const acteur = { sub: C_A, nom: "Alpha", role: "partner", boutique_id: null, token_version: 0 };
  const sansModule = await resoudrePortee(db, acteur);
  assert.equal(sansModule.portee.organisation.id, ORG_A);
  const avecModule = await resoudrePortee(db, acteur, { module: "module.commandes" });
  assert.equal(avecModule.portee.organisation.id, ORG_A);
  assert.equal(db.t.organisation_configuration.length, 0);

  db.t.organisation_configuration.push({ organisation_id: ORG_A, cle: "module.commandes", valeur: { actif: false } });
  const actif = await resoudrePortee(db, acteur, { module: MODULE_TABLEAU });
  assert.equal(actif.portee.organisation.id, ORG_A);
  const refuse = await resoudrePortee(db, acteur, { module: "module.commandes" });
  assert.equal(refuse.portee, undefined);
  assert.equal(refuse.erreur?.status, 403);
  const corps = await refuse.erreur?.json();
  assert.deepEqual(corps, {
    error: messageModuleDesactive("module.commandes"),
    code: "module_desactive",
    module: "module.commandes",
  });
  const toujours = await resoudrePortee(db, acteur);
  assert.equal(toujours.portee.organisation.id, ORG_A);
  await assert.rejects(
    () => resoudrePortee(db, acteur, { module: "module.inconnu" }),
    /Module inconnu/,
  );
}

{
  const db = nouvelle();
  const pin = await newPartnerPinRecord("123456");
  const mkCompte = (id, login) => ({
    id, login, nom: login, role: "partner", equipe_role: null, actif: true,
    pin_salt: pin.salt, pin_hash: pin.hash, derniere_connexion: null, boutique_id: null,
    pin_a_changer: false, token_version: 0,
  });
  db.t.comptes = [mkCompte(C_A, "alpha"), mkCompte(C_MULTI, "multi")];

  const h = await charger("partenaire-auth");
  let ip = 0;
  const call = (corps, token) => h(new Request("https://x.supabase.co/functions/v1/partenaire-auth", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": `10.50.0.${++ip}`,
      ...(token ? { authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(corps),
  }));
  const message = messageModuleDesactive(MODULE_TABLEAU);
  const journalAvant = db.t.journal.length;

  let r = await call({ action: "connexion", login: "alpha", pin: "123456" });
  assert.equal(r.status, 200);
  const tokenA = (await r.json()).token;
  assert.equal(db.t.organisation_configuration.length, 0);

  r = await call({ action: "connexion", login: "multi", pin: "123456" });
  assert.equal(r.status, 200);
  const tokenMulti = (await r.json()).token;

  db.t.organisation_configuration.push({ organisation_id: ORG_A, cle: "module.tableau", valeur: { actif: false } });
  const journalApresDesactivation = db.t.journal.length;
  const connexionsAvant = db.t.journal.filter((j) => j.action === "connexion").length;
  const derniereAlpha = db.t.comptes.find((c) => c.id === C_A).derniere_connexion;

  r = await call({ action: "connexion", login: "alpha", pin: "123456" });
  assert.equal(r.status, 403);
  let corps = await r.json();
  assert.equal(corps.code, "module_desactive");
  assert.equal(corps.error, message);
  assert.equal(corps.module, MODULE_TABLEAU);
  assert.equal(corps.token, undefined);
  assert.equal(db.t.comptes.find((c) => c.id === C_A).derniere_connexion, derniereAlpha);
  assert.equal(db.t.journal.length, journalApresDesactivation);

  r = await call({ action: "connexion", login: "multi", pin: "123456" });
  assert.equal(r.status, 200);
  const multiSansOrg = await r.json();
  assert.deepEqual(multiSansOrg.organisations.map((o) => o.id), [ORG_A, ORG_B]);
  assert.equal(multiSansOrg.organisation_active.id, ORG_B);

  r = await call({ action: "connexion", login: "multi", pin: "123456", organisation_id: ORG_A });
  assert.equal(r.status, 403);
  assert.equal((await r.json()).code, "module_desactive");
  r = await call({ action: "connexion", login: "multi", pin: "123456", organisation_id: ORG_B });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).organisation_active.id, ORG_B);

  r = await call({ action: "profil" }, tokenMulti);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).organisation_active.id, ORG_B);
  r = await call({ action: "profil", organisation_id: ORG_A }, tokenMulti);
  assert.equal(r.status, 403);
  assert.equal((await r.json()).code, "module_desactive");
  r = await call({ action: "profil" }, tokenA);
  assert.equal(r.status, 403);
  assert.equal((await r.json()).code, "module_desactive");

  const choixAvant = db.t.journal.filter((j) => j.action === "organisation.choisie").length;
  r = await call({ action: "choisir_organisation", organisation_id: ORG_A }, tokenMulti);
  assert.equal(r.status, 403);
  assert.equal((await r.json()).code, "module_desactive");
  assert.equal(db.t.journal.filter((j) => j.action === "organisation.choisie").length, choixAvant);
  r = await call({ action: "choisir_organisation", organisation_id: ORG_B }, tokenMulti);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).organisation.id, ORG_B);

  r = await call({ action: "changer_pin", pin_actuel: "123456", nouveau_pin: "654321" }, tokenA);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).ok, true);
  assert.equal(db.t.organisation_configuration.length, 1);

  db.t.organisation_configuration.push({ organisation_id: ORG_B, cle: "module.tableau", valeur: { actif: false } });
  r = await call({ action: "profil" }, tokenMulti);
  assert.equal(r.status, 403);
  assert.equal((await r.json()).code, "module_desactive");
  r = await call({ action: "connexion", login: "multi", pin: "123456" });
  assert.equal(r.status, 403);
  assert.equal((await r.json()).code, "module_desactive");

  db.t.organisation_configuration[0].valeur = { actif: true };
  db.t.organisation_configuration[1].valeur = { actif: "false" };
  r = await call({ action: "connexion", login: "multi", pin: "123456", organisation_id: ORG_A });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).organisation_active.id, ORG_A);
  assert.equal(db.t.organisation_configuration.length, 2);
  assert.equal(db.t.journal.filter((j) => j.action === "connexion").length, connexionsAvant + 3);

  db.t.organisation_configuration[0].valeur = { actif: false };
  db.t.organisation_configuration[1].valeur = { actif: false };
  const beforePanne = db.from;
  db.from = (t) => (t === "organisation_configuration" ? echec : beforePanne(t));
  r = await call({ action: "connexion", login: "multi", pin: "123456" });
  assert.equal(r.status, 500);
  assert.equal((await r.json()).error, "Erreur serveur");
  db.from = beforePanne;

  db.t.organisation_configuration.length = 0;
  r = await call({ action: "connexion", login: "alpha", pin: "654321" });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).organisation_active.id, ORG_A);
  assert.equal(db.t.organisation_configuration.length, 0);

  const app = await appartenancesOrganisation(db, C_MULTI);
  assert.deepEqual(app.organisations.map((o) => o.id), [ORG_A, ORG_B]);
  assert.equal(db.t.journal.length > journalAvant, true);
}

// A5 : RPC transactionnelles et privilèges fermés
const migrationA5 = readFileSync(new URL("../supabase/migrations/20261222100000_lot1_transactions_comptes.sql", import.meta.url), "utf8");
const rollbackA5 = readFileSync(new URL("../supabase/rollbacks/20261222100000_lot1_transactions_comptes_down.sql", import.meta.url), "utf8");
assert.match(migrationA5, /create or replace function public\.creer_organisation_proprietaire\(/);
assert.match(migrationA5, /create or replace function public\.supprimer_compte_partenaire\(/);
assert.match(migrationA5, /security definer/g);
assert.match(migrationA5, /revoke all on function public\.creer_organisation_proprietaire[^;]+ from public, anon, authenticated;/);
assert.match(migrationA5, /grant execute on function public\.creer_organisation_proprietaire[^;]+ to service_role;/);
assert.match(migrationA5, /revoke all on function public\.supprimer_compte_partenaire[^;]+ from public, anon, authenticated;/);
assert.match(migrationA5, /grant execute on function public\.supprimer_compte_partenaire[^;]+ to service_role;/);
assert.match(migrationA5, /for update/);
assert.match(rollbackA5, /drop function if exists public\.supprimer_compte_partenaire\(uuid, text\);/);
assert.match(rollbackA5, /drop function if exists public\.creer_organisation_proprietaire\(/);

console.log("lot1-configuration.test OK");
