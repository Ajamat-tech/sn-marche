import assert from "node:assert/strict";
process.env.MAINJS = process.argv[2];
const { server, mock } = await import("./server.ts");
await new Promise((r) => server.listen(9011, r));
const B = "http://localhost:9011/functions/v1/";
const call = async (n, method = "GET", body, token) => {
  const r = await fetch(B + n, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { s: r.status, b: await r.json().catch(() => ({})) };
};

const BOUTIQUE = mock.tables.boutiques[0].id;
const CLIENT = crypto.randomUUID();
const AUTRE = crypto.randomUUID();
const T = "client:" + CLIENT;
const T_AUTRE = "client:" + AUTRE;
mock.tables.profils.push(
  { user_id: CLIENT, actif: true, type_compte: "client", nom_complet: "Awa Diop", telephone: "781234567" },
  { user_id: AUTRE, actif: true, type_compte: "client", nom_complet: "Autre Client", telephone: "771112233" },
);

let seq = 0;
const commande = (clientId, statut = "livree") => {
  seq += 1;
  const cpId = crypto.randomUUID();
  const scId = crypto.randomUUID();
  mock.tables.commandes_principales.push({
    id: cpId, reference: "MC-AVIS-" + seq, client_user_id: clientId,
    client_nom: "Client", client_telephone: "+221781234567", adresse_livraison: "Sicap",
    created_at: new Date(Date.now() + seq * 1000).toISOString(),
    sous_total_produits_xof: 1000, total_remises_xof: 0, total_livraison_xof: 0, total_commande_xof: 1000,
  });
  mock.tables.sous_commandes.push({
    id: scId, reference: "SMC-AVIS-" + seq, commande_principale_id: cpId, boutique_id: BOUTIQUE,
    statut, paiement_statut: "confirme", total_a_payer_xof: 1000,
    sous_total_brut_xof: 1000, remise_boutique_xof: 0, remise_plateforme_xof: 0, frais_livraison_xof: 0,
  });
  mock.tables.sous_commande_lignes.push({
    id: crypto.randomUUID(), sous_commande_id: scId, nom_produit_snapshot: "Oignons", quantite: 1, prix_unitaire_xof: 1000,
  });
  return scId;
};
const sc1 = commande(CLIENT);
const sc2 = commande(CLIENT);
const scAutre = commande(AUTRE);
const scNonLivree = commande(CLIENT, "en_livraison");

let r = await call("client-avis", "POST", { sous_commande_id: sc1, note: 5 });
assert.equal(r.s, 401, "avis anonyme refusé");
r = await call("client-avis", "POST", { sous_commande_id: "pas-un-uuid", note: 5 }, T);
assert.equal(r.s, 400, "identifiant invalide refusé");
r = await call("client-avis", "POST", { sous_commande_id: sc1, note: 0 }, T);
assert.equal(r.s, 400, "note 0 refusée");
r = await call("client-avis", "POST", { sous_commande_id: sc1, note: 6 }, T);
assert.equal(r.s, 400, "note 6 refusée");
r = await call("client-avis", "POST", { sous_commande_id: sc1, note: 2.5 }, T);
assert.equal(r.s, 400, "note non entière refusée");
r = await call("client-avis", "POST", { sous_commande_id: sc1, note: 5 }, T_AUTRE);
assert.equal(r.s, 403, "commande d'autrui refusée");
r = await call("client-avis", "POST", { sous_commande_id: scNonLivree, note: 5 }, T);
assert.equal(r.s, 409, "commande non livrée refusée");
assert.equal(mock.tables.evaluations.length, 0, "aucune évaluation enregistrée après les refus");

r = await call("client-avis", "POST", { sous_commande_id: sc1, note: 5 }, T);
assert.equal(r.s, 201, JSON.stringify(r.b));
assert.equal(r.b.note, 5);
const eval1 = mock.tables.evaluations.find((e) => e.sous_commande_id === sc1);
assert.ok(eval1, "évaluation créée");
assert.equal(eval1.auteur_type, "client");
assert.equal(eval1.auteur_user_id, CLIENT);
assert.equal(eval1.cible_type, "boutique");
assert.equal(eval1.cible_boutique_id, BOUTIQUE);
assert.equal(eval1.commentaire, null);
assert.equal(eval1.visibilite, "public");
assert.equal(eval1.statut, "publie");

r = await call("client-avis", "POST", { sous_commande_id: sc1, note: 1 }, T);
assert.equal(r.s, 409, "doublon refusé");
assert.equal(mock.tables.evaluations.filter((e) => e.sous_commande_id === sc1).length, 1);

r = await call("client-avis", "POST", { sous_commande_id: sc2, note: 4 }, T);
assert.equal(r.s, 201);

r = await call("client-commandes", "GET", undefined, T);
assert.equal(r.s, 200);
const c1 = r.b.commandes.find((c) => c.sous_commandes.some((s) => s.id === sc1));
assert.ok(c1, "historique client retrouve la commande");
const h1 = c1.sous_commandes.find((s) => s.id === sc1);
assert.equal(h1.avis_boutique, 5, "note visible dans l'historique");
assert.equal(h1.boutique, mock.tables.boutiques[0].nom_public);
assert.equal(r.b.commandes.some((c) => c.sous_commandes.some((s) => s.id === scAutre)), false, "historique limité au client");

r = await call("client-compte?commandes=1", "GET", undefined, T);
assert.equal(r.s, 200);
assert.equal(r.b.commandes.some((c) => c.sous_commandes.some((s) => s.id === sc2 && s.avis_boutique === 4)), true, "client-compte expose les notes");

const moyenne = (5 + 4) / 2;
r = await call("catalogue");
assert.equal(r.s, 200);
const bqCat = r.b.boutiques.find((b) => b.id === BOUTIQUE);
assert.equal(bqCat.note_moyenne, moyenne, "moyenne publique catalogue");
assert.equal(bqCat.nb_avis, 2);
assert.equal(JSON.stringify(r.b).includes(CLIENT), false, "aucune identité client exposée");

r = await call("boutiques");
assert.equal(r.s, 200);
const bqPub = r.b.find((b) => b.slug === mock.tables.boutiques[0].slug);
assert.equal(bqPub.note_moyenne, moyenne, "moyenne publique boutiques");
assert.equal(bqPub.nb_avis, 2);

const scMasque = commande(CLIENT);
mock.tables.evaluations.push({
  id: crypto.randomUUID(), sous_commande_id: scMasque, auteur_type: "client", auteur_user_id: CLIENT,
  cible_type: "boutique", cible_boutique_id: BOUTIQUE, note: 1, commentaire: null, visibilite: "public", statut: "masque",
});
r = await call("boutiques");
assert.equal(r.b.find((b) => b.slug === mock.tables.boutiques[0].slug).note_moyenne, moyenne, "avis masqué exclu de la moyenne");
assert.equal(r.b.find((b) => b.slug === mock.tables.boutiques[0].slug).nb_avis, 2);

console.log("avis boutique : tous les contrôles passent");
await new Promise((res) => server.close(res));
