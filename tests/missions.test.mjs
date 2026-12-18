import assert from "node:assert/strict";
import { nouvelleBase, charger, jeton, appel } from "./harness.mjs";
import { newPinRecord } from "./functions/_shared/auth.ts";

const CP = "00000000-0000-4000-8000-0000000000c0";
const SC1 = "00000000-0000-4000-8000-0000000000c1";
const SC2 = "00000000-0000-4000-8000-0000000000c2";
const SC3 = "00000000-0000-4000-8000-0000000000c3";
const SC4 = "00000000-0000-4000-8000-0000000000c4";
const SC5 = "00000000-0000-4000-8000-0000000000c5";
const BTQ = "00000000-0000-4000-8000-0000000000b1";
const L1 = "00000000-0000-4000-8000-0000000000d1";
const L2 = "00000000-0000-4000-8000-0000000000d2";
const LOGI = "00000000-0000-4000-8000-0000000000e1";
const LEC = "00000000-0000-4000-8000-0000000000e2";

const db = nouvelleBase();
const pin = await newPinRecord("123456");
const compte = (id, login, nom, role, equipe_role = null) => ({
  id, login, nom, role, equipe_role, actif: true, pin_salt: pin.salt, pin_hash: pin.hash,
});
db.t.comptes = [
  compte(L1, "moussa", "Moussa", "livreur"),
  compte(L2, "fatou", "Fatou", "livreur"),
  compte(LOGI, "logi", "Logistique", "admin", "logistique"),
  compte(LEC, "lecture", "Lecture", "admin", "lecture"),
];
db.t.livreurs_dossiers = [
  { id: "00000000-0000-4000-8000-0000000000a1", compte_id: L1, nom: "Moussa", telephone: "770000001", mode_transport: "moto", zone: "Dakar", niveau: 1, statut: "valide" },
  { id: "00000000-0000-4000-8000-0000000000a2", compte_id: L2, nom: "Fatou", telephone: "770000002", mode_transport: "scooter", zone: "Pikine", niveau: 3, statut: "valide" },
];
db.t.boutiques = [{ id: BTQ, slug: "maison-casa", nom_public: "Maison Casa", quartier: "Sicap" }];
db.t.commandes_principales = [{
  id: CP, reference: "MC-TEST", client_nom: "Awa", client_telephone: "771111111",
  adresse_livraison: "Rue 10", ville_livraison: "Dakar", instructions_livraison: "Appeler",
  latitude: 14.75, longitude: -17.4, date_livraison: "2026-12-15", heure_livraison: "10:00",
}];

let seq = 0;
function course(id, { total = 6000, statut = "prete", mode = "especes_livraison", paiement = "en_attente" } = {}) {
  seq++;
  db.t.sous_commandes ??= [];
  db.t.sous_commande_lignes ??= [];
  db.t.paiements ??= [];
  db.t.sous_commandes.push({
    id, reference: `SMC-TEST-${seq}`, commande_principale_id: CP, boutique_id: BTQ,
    statut, mode_livraison: "plateforme", frais_livraison_xof: 1000, total_a_payer_xof: total,
    created_at: `2026-12-14T10:0${seq}:00.000Z`,
  });
  db.t.sous_commande_lignes.push({ id: `00000000-0000-4000-8000-0000000009${seq}`, sous_commande_id: id, nom_produit_snapshot: "Riz", quantite: 2, prix_unitaire_xof: 2500 });
  if (paiement) {
    db.t.paiements.push({
      id: `00000000-0000-4000-8000-0000000008${seq}`, sous_commande_id: id,
      mode_paiement: mode, statut: paiement, montant_xof: total, reference_prestataire: null,
      created_at: `2026-12-14T10:0${seq}:00.000Z`,
    });
  }
}
course(SC1);
course(SC2, { mode: "wave", paiement: "initie" });
course(SC3, { total: 8000 });
course(SC4, { total: 30000 });

const T = {
  logi: await jeton({ sub: LOGI, nom: "Logistique", role: "admin" }),
  lec: await jeton({ sub: LEC, nom: "Lecture", role: "admin" }),
};
const HAdmin = await charger("admin-missions");
const HLiv = await charger("livreur-missions");
const admin = (m, t, c) => appel(HAdmin, m, "admin-missions", t, c);
const liv = (m, t, c) => appel(HLiv, m, "livreur-missions", t, c);

// --- Accès admin ---
assert.equal((await admin("GET")).status, 401);
assert.equal((await admin("GET", T.lec)).status, 200);
let r = await admin("GET", T.logi);
assert.equal(r.status, 200);
let vue = await r.json();
assert.equal(vue.courses.length, 4);
assert.equal(vue.stats.a_affecter, 4);
assert.equal(vue.couriers.length, 2);
assert.equal(vue.couriers[0].missions_actives, 0);
r = await admin("POST", T.lec, { action: "affecter", sous_commande_id: SC1, livreur_compte_id: L1 });
assert.equal(r.status, 403);
assert.equal((await admin("POST", T.logi, { action: "inconnue" })).status, 400);

// --- Affectation et plafond ---
r = await admin("POST", T.logi, { action: "affecter", sous_commande_id: SC1, livreur_compte_id: L1 });
assert.equal(r.status, 201);
const mission1 = (await r.json()).mission_id;
assert.ok(mission1);
assert.equal(db.t.missions_logistiques.length, 1);
assert.equal(db.t.missions_logistiques[0].statut, "proposee");
assert.equal(db.t.missions_logistiques[0].numero_mission, 1);
assert.match(db.t.missions_logistiques[0].code_livraison, /^\d{6}$/);
const code1 = db.t.missions_logistiques[0].code_livraison;
assert.equal(JSON.stringify(vue).includes("code_livraison"), false);
r = await admin("POST", T.logi, { action: "affecter", sous_commande_id: SC1, livreur_compte_id: L1 });
assert.equal(r.status, 200);
assert.equal((await r.json()).inchange, true);
assert.equal(db.t.missions_logistiques.length, 1);

r = await admin("POST", T.logi, { action: "affecter", sous_commande_id: SC4, livreur_compte_id: L1 });
assert.equal(r.status, 409);
assert.match((await r.json()).error, /plafond/);
r = await admin("POST", T.logi, { action: "affecter", sous_commande_id: SC3, livreur_compte_id: L2 });
assert.equal(r.status, 201);
const mission3 = (await r.json()).mission_id;
r = await admin("POST", T.logi, { action: "affecter", sous_commande_id: SC3, livreur_compte_id: L2 });
assert.equal((await r.json()).inchange, true);

// --- Connexion livreur ---
const HLogin = await charger("livreur-login");
const loginCall = (c) => appel(HLogin, "POST", "livreur-login", null, c);
assert.equal((await loginCall({ pin: "123456" })).status, 400);
assert.equal((await loginCall({ login: "moussa", pin: "000000" })).status, 401);
assert.equal((await loginCall({ login: "inconnu", pin: "123456" })).status, 401);
assert.equal((await loginCall({ login: "logi", pin: "123456" })).status, 401);
r = await loginCall({ login: "moussa", pin: "123456" });
assert.equal(r.status, 200);
const token1 = (await r.json()).token;
assert.ok(token1);
r = await loginCall({ login: "fatou", pin: "123456" });
assert.equal(r.status, 200);
const token2 = (await r.json()).token;

// --- Missions du livreur ---
r = await liv("GET", token1);
assert.equal(r.status, 200);
vue = await r.json();
assert.equal(vue.profil.nom, "Moussa");
assert.equal(vue.profil.plafond_xof, 25000);
assert.equal(vue.missions.length, 1);
assert.equal(vue.missions[0].statut, "proposee");
assert.equal(JSON.stringify(vue).includes("code_livraison"), false);
assert.equal(vue.stats.a_accepter, 1);
assert.equal((await liv("GET", token2)).status, 200);
assert.equal((await liv("GET")).status, 401);

// Mauvais livreur / mauvaise action
r = await liv("POST", token2, { id: mission1, action: "accepter" });
assert.equal(r.status, 404);

r = await liv("POST", token1, { id: mission1, action: "accepter" });
assert.equal(r.status, 200);
assert.equal(db.t.missions_logistiques[0].statut, "acceptee");
assert.ok(db.t.missions_logistiques[0].acceptee_at);
assert.equal(db.t.sous_commandes.find((s) => s.id === SC1).statut, "prete");
assert.equal((await liv("POST", token1, { id: mission1, action: "accepter" })).status, 409);

r = await liv("POST", token1, { id: mission1, action: "recuperer" });
assert.equal(r.status, 200);
assert.equal(db.t.missions_logistiques[0].statut, "retrait_effectue");
assert.equal(db.t.sous_commandes.find((s) => s.id === SC1).statut, "en_livraison");
const evt = db.t.sous_commande_evenements.find((e) => e.sous_commande_id === SC1);
assert.equal(evt.acteur_type, "livreur_plateforme");
assert.equal(evt.acteur_user_id, null);
assert.equal(evt.nouveau_statut, "en_livraison");

r = await admin("POST", T.logi, { action: "affecter", sous_commande_id: SC1, livreur_compte_id: L2 });
assert.equal(r.status, 409);
assert.equal((await r.json()).code, "colis_recupere");
r = await admin("POST", T.logi, { action: "annuler", id: mission1 });
assert.equal(r.status, 409);

r = await liv("POST", token1, { id: mission1, action: "en_route" });
assert.equal(r.status, 200);
assert.equal(db.t.missions_logistiques[0].statut, "en_route");
r = await liv("POST", token1, { id: mission1, action: "livrer" });
assert.equal(r.status, 400);
assert.equal((await r.json()).code, "code_livraison_requis");
const mauvaisCode1 = code1 === "000000" ? "111111" : "000000";
r = await liv("POST", token1, { id: mission1, action: "livrer", code: mauvaisCode1 });
assert.equal(r.status, 403);
assert.equal((await r.json()).code, "code_livraison_invalide");
assert.equal(db.t.missions_logistiques[0].statut, "en_route");
assert.equal(db.t.login_attempts.filter((a) => a.ip === `mission-code:${mission1}`).length, 1);
r = await liv("POST", token1, { id: mission1, action: "livrer", code: code1 });
assert.equal(r.status, 200);
assert.equal(db.t.missions_logistiques[0].statut, "livree");
assert.equal(db.t.sous_commandes.find((s) => s.id === SC1).statut, "livree");
assert.equal(db.t.sous_commande_evenements.filter((e) => e.sous_commande_id === SC1 && e.nouveau_statut === "livree").length, 1);
r = await liv("POST", token1, { id: mission1, action: "livrer" });
assert.equal(r.status, 200);
assert.equal((await r.json()).inchange, true);

// --- Paiement non confirmé : livraison bloquée ---
r = await admin("POST", T.logi, { action: "affecter", sous_commande_id: SC2, livreur_compte_id: L1 });
assert.equal(r.status, 201);
const mission2 = (await r.json()).mission_id;
const code2 = db.t.missions_logistiques.find((m) => m.id === mission2).code_livraison;
assert.match(code2, /^\d{6}$/);
assert.equal((await liv("POST", token1, { id: mission2, action: "accepter" })).status, 200);
assert.equal((await liv("POST", token1, { id: mission2, action: "recuperer" })).status, 200);
r = await liv("POST", token1, { id: mission2, action: "livrer", code: code2 });
assert.equal(r.status, 409);
assert.equal((await r.json()).code, "paiement_non_verifie");
assert.equal(db.t.sous_commandes.find((s) => s.id === SC2).statut, "en_livraison");
db.t.paiements.find((p) => p.sous_commande_id === SC2).statut = "confirme";
assert.equal((await liv("POST", token1, { id: mission2, action: "livrer", code: code2 })).status, 200);
assert.equal(db.t.missions_logistiques.find((m) => m.id === mission2).statut, "livree");

// --- Réaffectation admin avant récupération, puis annulation ---
r = await admin("POST", T.logi, { action: "affecter", sous_commande_id: SC3, livreur_compte_id: L1 });
assert.equal(r.status, 201);
const mission3b = (await r.json()).mission_id;
assert.notEqual(mission3b, mission3);
assert.match(db.t.missions_logistiques.find((m) => m.id === mission3b).code_livraison, /^\d{6}$/);
assert.equal(db.t.missions_logistiques.find((m) => m.id === mission3).statut, "annulee");
assert.equal(db.t.missions_logistiques.find((m) => m.id === mission3).motif_echec, "Réaffectée par l'administration");
assert.equal((await liv("POST", token2, { id: mission3, action: "accepter" })).status, 409);
r = await admin("POST", T.logi, { action: "annuler", id: mission3b, motif: "Client absent" });
assert.equal(r.status, 200);
assert.equal(db.t.missions_logistiques.find((m) => m.id === mission3b).statut, "annulee");
assert.equal((await admin("POST", T.logi, { action: "annuler", id: mission3b })).status, 200);

// --- Statistiques et historique admin ---
r = await admin("GET", T.logi);
vue = await r.json();
assert.equal(vue.stats.en_cours, 0);
assert.equal(vue.stats.a_affecter, 2);
assert.equal(vue.stats.terminees, 4);
assert.equal(vue.historique.length, 4);
assert.equal(vue.couriers.find((c) => c.compte_id === L1).missions_actives, 0);
assert.deepEqual(vue.historique.map((c) => c.reference).sort(), ["SMC-TEST-1", "SMC-TEST-2", "SMC-TEST-3", "SMC-TEST-3"]);

// --- Limitation des codes de livraison incorrects ---
course(SC5);
r = await admin("POST", T.logi, { action: "affecter", sous_commande_id: SC5, livreur_compte_id: L1 });
assert.equal(r.status, 201);
const mission5 = (await r.json()).mission_id;
const code5 = db.t.missions_logistiques.find((m) => m.id === mission5).code_livraison;
assert.match(code5, /^\d{6}$/);
for (const action of ["accepter", "recuperer", "en_route"]) {
  assert.equal((await liv("POST", token1, { id: mission5, action })).status, 200);
}
const mauvaisCode5 = code5 === "000000" ? "111111" : "000000";
for (let i = 0; i < 5; i++) {
  r = await liv("POST", token1, { id: mission5, action: "livrer", code: mauvaisCode5 });
  assert.equal(r.status, 403);
  assert.equal((await r.json()).code, "code_livraison_invalide");
}
assert.equal(db.t.login_attempts.filter((a) => a.ip === `mission-code:${mission5}`).length, 5);
r = await liv("POST", token1, { id: mission5, action: "livrer", code: code5 });
assert.equal(r.status, 429);
assert.equal((await r.json()).code, "code_livraison_bloque");
db.t.login_attempts = [];
r = await liv("POST", token1, { id: mission5, action: "livrer", code: code5 });
assert.equal(r.status, 200);
assert.equal(db.t.missions_logistiques.find((m) => m.id === mission5).statut, "livree");

console.log("Missions : parcours admin et livreur OK");
