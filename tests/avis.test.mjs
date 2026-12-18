import assert from "node:assert/strict";
process.env.MAINJS = process.argv[2];
const { server, mock, auth } = await import("./server.ts");
await new Promise((r) => server.listen(9011, r));
const B = "http://localhost:9011/functions/v1/";
const call = async (n, method = "GET", body, token, query = "") => {
  const r = await fetch(B + n + query, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) },
    body: body === undefined || method === "GET" || method === "OPTIONS" ? undefined : JSON.stringify(body),
  });
  const texte = await r.text();
  let b = {};
  try { b = texte ? JSON.parse(texte) : {}; } catch { b = {}; }
  return { s: r.status, b, h: r.headers };
};

const BOUTIQUE = mock.tables.boutiques[0].id;
const SLUG = mock.tables.boutiques[0].slug;
const CLIENT = crypto.randomUUID();
const AUTRE = crypto.randomUUID();
const T = "client:" + CLIENT;
const T_AUTRE = "client:" + AUTRE;
mock.tables.profils.push(
  { user_id: CLIENT, actif: true, type_compte: "client", nom_complet: "Awa Diop", telephone: "781234567" },
  { user_id: AUTRE, actif: true, type_compte: "client", nom_complet: "Autre Client", telephone: "771112233" },
);

const CAT_ID = crypto.randomUUID();
const REL_ID = crypto.randomUUID();
const RESP_ID = crypto.randomUUID();
const FIN_ID = crypto.randomUUID();
const ACQ_ID = crypto.randomUUID();
const LEC_ID = crypto.randomUUID();
const STAFF_ID = crypto.randomUUID();
for (const [id, login, nom, role, equipe_role] of [
  [CAT_ID, "cat", "Catalogue", "admin", "catalogue"],
  [REL_ID, "rel", "Relation", "admin", "relation"],
  [RESP_ID, "resp", "Responsable", "admin", "responsable"],
  [FIN_ID, "fin", "Finance", "admin", "finance"],
  [ACQ_ID, "acq", "Acquisition", "admin", "acquisition"],
  [LEC_ID, "lec", "Lecture", "admin", "lecture"],
  [STAFF_ID, "staff", "Staff", "staff", null],
]) mock.tables.comptes.push({ id, login, nom, role, equipe_role, actif: true, pin_salt: "s", pin_hash: "h", created_at: "2026-01-01" });
const ROOT = await auth.signActeur({ sub: "root", nom: "Root", role: "admin" });
const CAT = await auth.signActeur({ sub: CAT_ID, nom: "Catalogue", role: "admin" });
const REL = await auth.signActeur({ sub: REL_ID, nom: "Relation", role: "admin" });
const RESP = await auth.signActeur({ sub: RESP_ID, nom: "Responsable", role: "admin" });
const FIN = await auth.signActeur({ sub: FIN_ID, nom: "Finance", role: "admin" });
const ACQ = await auth.signActeur({ sub: ACQ_ID, nom: "Acquisition", role: "admin" });
const LEC = await auth.signActeur({ sub: LEC_ID, nom: "Lecture", role: "admin" });
const STAFF = await auth.signActeur({ sub: STAFF_ID, nom: "Staff", role: "staff" });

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
const evalDe = (sc) => mock.tables.evaluations.find((e) => e.sous_commande_id === sc);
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
r = await call("client-avis", "POST", { sous_commande_id: sc1, note: 5, commentaire: 42 }, T);
assert.equal(r.s, 400, "commentaire non texte refusé");
r = await call("client-avis", "POST", { sous_commande_id: sc1, note: 5, commentaire: "a".repeat(501) }, T);
assert.equal(r.s, 400, "commentaire de plus de 500 caractères refusé");
r = await call("client-avis", "POST", { sous_commande_id: sc1, note: 5, commentaire: "a\u0000b" }, T);
assert.equal(r.s, 400, "commentaire avec caractère nul refusé");
r = await call("client-avis", "POST", { sous_commande_id: sc1, note: 5 }, T_AUTRE);
assert.equal(r.s, 403, "commande d'autrui refusée");
r = await call("client-avis", "POST", { sous_commande_id: scNonLivree, note: 5 }, T);
assert.equal(r.s, 409, "commande non livrée refusée");
assert.equal(mock.tables.evaluations.length, 0, "aucune évaluation enregistrée après les refus");

r = await call("client-avis", "POST", { sous_commande_id: sc1, note: 5, commentaire: "  Produits frais\r\nLivraison rapide.  " }, T);
assert.equal(r.s, 201, JSON.stringify(r.b));
assert.deepEqual(r.b, { ok: true, note: 5, commentaire: true, statut: "en_attente" });
const eval1 = evalDe(sc1);
assert.ok(eval1, "évaluation créée");
assert.equal(eval1.auteur_type, "client");
assert.equal(eval1.auteur_user_id, CLIENT);
assert.equal(eval1.cible_type, "boutique");
assert.equal(eval1.cible_boutique_id, BOUTIQUE);
assert.equal(eval1.commentaire, "Produits frais\nLivraison rapide.", "commentaire normalisé");
assert.equal(eval1.visibilite, "public");
assert.equal(eval1.statut, "en_attente", "avis en attente par défaut");

r = await call("client-avis", "POST", { sous_commande_id: sc1, note: 1 }, T);
assert.equal(r.s, 409, "doublon refusé");
assert.equal(mock.tables.evaluations.filter((e) => e.sous_commande_id === sc1).length, 1);

r = await call("client-avis", "POST", { sous_commande_id: sc2, note: 4, commentaire: " \r\n " }, T);
assert.equal(r.s, 201);
assert.equal(r.b.commentaire, false, "commentaire vide normalisé en null");
const eval2 = evalDe(sc2);
assert.equal(eval2.commentaire, null);
assert.equal(eval2.statut, "en_attente");

r = await call("client-commandes", "GET", undefined, T);
assert.equal(r.s, 200);
const c1 = r.b.commandes.find((c) => c.sous_commandes.some((s) => s.id === sc1));
assert.ok(c1, "historique client retrouve la commande");
assert.equal(c1.sous_commandes.find((s) => s.id === sc1).avis_boutique, 5, "note visible dans l'historique même en attente");
assert.equal(c1.sous_commandes.find((s) => s.id === sc1).boutique, mock.tables.boutiques[0].nom_public);
assert.equal(r.b.commandes.some((c) => c.sous_commandes.some((s) => s.id === scAutre)), false, "historique limité au client");

r = await call("client-compte?commandes=1", "GET", undefined, T);
assert.equal(r.s, 200);
assert.equal(r.b.commandes.some((c) => c.sous_commandes.some((s) => s.id === sc2 && s.avis_boutique === 4)), true, "client-compte expose les notes");

r = await call("avis-boutique", "GET", undefined, undefined, "?b=" + SLUG);
assert.equal(r.s, 200);
assert.deepEqual(r.b, { avis: [] }, "aucun avis en attente publié publiquement");
r = await call("catalogue");
assert.equal(r.s, 200);
let bqCat = r.b.boutiques.find((b) => b.id === BOUTIQUE);
assert.equal(bqCat.note_moyenne, null, "avis en attente exclus de la moyenne");
assert.equal(bqCat.nb_avis, 0);

r = await call("admin-avis", "GET");
assert.equal(r.s, 401, "admin-avis exige un jeton admin");
r = await call("admin-avis", "GET", undefined, STAFF);
assert.equal(r.s, 401, "compte staff refusé sur admin-avis");
for (const [token, nom] of [[FIN, "finance"], [ACQ, "acquisition"], [LEC, "lecture"]]) {
  r = await call("admin-avis", "GET", undefined, token);
  assert.equal(r.s, 403, nom + " sans avis.modérer");
  assert.equal(r.b.code, "permission_refusee");
  assert.equal(r.b.permission, "avis.modérer");
}
r = await call("admin-equipe?moi=1", "GET", undefined, CAT);
assert.equal(r.s, 200);
assert.equal(r.b.role, "catalogue");
assert.ok(r.b.permissions.includes("avis.modérer"), "le rôle catalogue inclut avis.modérer");
assert.ok(r.b.catalogue["avis.modérer"], "la permission figure au catalogue");
r = await call("admin-avis", "GET", undefined, REL);
assert.equal(r.s, 200);
assert.equal(r.b.avis.length, 2);
assert.deepEqual(r.b.stats, { en_attente: 2, publie: 0, refuse: 0, masque: 0 });
const vue1 = r.b.avis.find((a) => a.id === eval1.id);
assert.equal(vue1.sous_commande_id, sc1);
assert.equal(vue1.reference, "SMC-AVIS-1");
assert.equal(vue1.boutique, mock.tables.boutiques[0].nom_public);
assert.equal(vue1.commentaire, "Produits frais\nLivraison rapide.");
assert.equal(vue1.statut, "en_attente");
assert.equal(JSON.stringify(r.b).includes(CLIENT), false, "aucune identité client dans admin-avis");
assert.equal(JSON.stringify(r.b).includes(AUTRE), false);

r = await call("admin-avis", "POST", { id: "pas-un-uuid", action: "approuver" }, CAT);
assert.equal(r.s, 400);
r = await call("admin-avis", "POST", { id: eval1.id, action: "inconnue" }, CAT);
assert.equal(r.s, 400);
r = await call("admin-avis", "POST", { id: eval1.id, action: "refuser", motif: 42 }, CAT);
assert.equal(r.s, 400);
r = await call("admin-avis", "POST", { id: eval1.id, action: "refuser", motif: "x".repeat(301) }, CAT);
assert.equal(r.s, 400);
assert.equal(mock.tables.journal.length, 0, "aucune action invalide journalisée");

r = await call("admin-avis", "POST", { id: eval1.id, action: "approuver" }, CAT);
assert.equal(r.s, 200);
assert.equal(r.b.statut, "publie");
assert.equal(eval1.statut, "publie");
assert.equal(eval1.motif_masquage, null);
assert.equal(eval1.masque_par_compte_id, null);
let journal = mock.tables.journal[mock.tables.journal.length - 1];
assert.equal(journal.action, "avis.approuve");
assert.equal(journal.ressource, "evaluation");
assert.equal(journal.ressource_id, eval1.id);
assert.equal(journal.acteur_id, CAT_ID);
assert.equal(journal.boutique_id, BOUTIQUE);
assert.equal(journal.avant.statut, "en_attente");
assert.equal(journal.apres.statut, "publie");
r = await call("admin-avis", "POST", { id: eval1.id, action: "approuver" }, CAT);
assert.equal(r.s, 409, "déjà publié");
r = await call("admin-avis", "POST", { id: eval1.id, action: "refuser" }, CAT);
assert.equal(r.s, 409, "un avis publié ne se refuse pas");

r = await call("avis-boutique", "GET", undefined, undefined, "?b=" + SLUG);
assert.equal(r.s, 200);
assert.equal(r.b.avis.length, 1);
assert.equal(r.b.avis[0].note, 5);
assert.equal(r.b.avis[0].commentaire, "Produits frais\nLivraison rapide.");
assert.equal(JSON.stringify(r.b).includes(CLIENT), false);
assert.equal(JSON.stringify(r.b).includes(eval1.id), false);
r = await call("catalogue");
bqCat = r.b.boutiques.find((b) => b.id === BOUTIQUE);
assert.equal(bqCat.note_moyenne, 5);
assert.equal(bqCat.nb_avis, 1);
r = await call("boutiques");
assert.equal(r.s, 200);
let bqPub = r.b.find((b) => b.slug === SLUG);
assert.equal(bqPub.note_moyenne, 5);
assert.equal(bqPub.nb_avis, 1);

r = await call("admin-avis", "POST", { id: eval2.id, action: "approuver" }, REL);
assert.equal(r.s, 200);
r = await call("catalogue");
bqCat = r.b.boutiques.find((b) => b.id === BOUTIQUE);
assert.equal(bqCat.note_moyenne, 4.5, "moyenne des avis publiés");
assert.equal(bqCat.nb_avis, 2);

const sc3 = commande(CLIENT);
r = await call("client-avis", "POST", { sous_commande_id: sc3, note: 3, commentaire: "Correct sans plus" }, T);
assert.equal(r.s, 201);
const eval3 = evalDe(sc3);
r = await call("admin-avis", "POST", { id: eval3.id, action: "refuser", motif: "Contenu inapproprié" }, REL);
assert.equal(r.s, 200);
assert.equal(eval3.statut, "refuse");
assert.equal(eval3.motif_masquage, "Contenu inapproprié");
assert.equal(eval3.masque_par_compte_id, REL_ID);
journal = mock.tables.journal[mock.tables.journal.length - 1];
assert.equal(journal.action, "avis.refuse");
assert.equal(journal.apres.motif_masquage, "Contenu inapproprié");
assert.equal(journal.apres.statut, "refuse");
r = await call("admin-avis", "POST", { id: eval3.id, action: "refuser" }, REL);
assert.equal(r.s, 409);
r = await call("admin-avis", "POST", { id: eval3.id, action: "approuver" }, REL);
assert.equal(r.s, 200);
assert.equal(eval3.statut, "publie");
assert.equal(eval3.motif_masquage, null);
assert.equal(eval3.masque_par_compte_id, null);
assert.equal(evalDe(sc3).statut, "publie");

r = await call("admin-avis", "POST", { id: eval3.id, action: "masquer", motif: "Hors sujet" }, CAT);
assert.equal(r.s, 200);
assert.equal(eval3.statut, "masque");
assert.equal(eval3.motif_masquage, "Hors sujet");
assert.equal(eval3.masque_par_compte_id, CAT_ID);
journal = mock.tables.journal[mock.tables.journal.length - 1];
assert.equal(journal.action, "avis.masque");
r = await call("admin-avis", "POST", { id: eval3.id, action: "masquer" }, CAT);
assert.equal(r.s, 409);
r = await call("avis-boutique", "GET", undefined, undefined, "?b=" + SLUG);
assert.equal(r.b.avis.some((a) => a.commentaire === "Correct sans plus"), false, "avis masqué absent du public");
r = await call("catalogue");
bqCat = r.b.boutiques.find((b) => b.id === BOUTIQUE);
assert.equal(bqCat.note_moyenne, 4.5, "avis masqué exclu de la moyenne");
assert.equal(bqCat.nb_avis, 2);

r = await call("admin-avis", "POST", { id: eval1.id, action: "masquer", motif: "Signalé" }, ROOT);
assert.equal(r.s, 200);
assert.equal(eval1.masque_par_compte_id, null, "acteur root non-UUID non enregistré comme compte");
r = await call("admin-avis", "POST", { id: eval1.id, action: "approuver" }, REL);
assert.equal(r.s, 200);
assert.equal(eval1.statut, "publie");
assert.equal(eval1.motif_masquage, null);
r = await call("admin-avis", "POST", { id: eval3.id, action: "approuver" }, ROOT);
assert.equal(r.s, 200);
assert.equal(eval3.statut, "publie");
r = await call("catalogue");
bqCat = r.b.boutiques.find((b) => b.id === BOUTIQUE);
assert.equal(bqCat.note_moyenne, 4);
assert.equal(bqCat.nb_avis, 3);

const sc4 = commande(CLIENT);
const commentaireSpecial = "<script>alert(1)</script> & \"test\"\nLigne 2";
r = await call("client-avis", "POST", { sous_commande_id: sc4, note: 1, commentaire: commentaireSpecial }, T);
assert.equal(r.s, 201);
const eval4 = evalDe(sc4);
const demande = { id: crypto.randomUUID(), compte_id: LEC_ID, permission: "avis.modérer", statut: "accordee", usages_restants: 1, expire_le: null };
mock.tables.demandes_acces.push(demande);
r = await call("admin-avis", "GET", undefined, LEC);
assert.equal(r.s, 200, "permission temporaire permet la lecture");
assert.equal(demande.usages_restants, 1, "la lecture ne consomme pas la permission");
r = await call("admin-avis", "POST", { id: eval4.id, action: "approuver" }, LEC);
assert.equal(r.s, 200, "permission temporaire permet une action");
assert.equal(demande.usages_restants, 0, "permission une fois consommée");
r = await call("admin-avis", "GET", undefined, LEC);
assert.equal(r.s, 403, "permission temporaire épuisée");
r = await call("avis-boutique", "GET", undefined, undefined, "?b=" + SLUG);
assert.equal(r.s, 200);
const special = r.b.avis.find((a) => a.commentaire === commentaireSpecial);
assert.ok(special, "commentaire avec caractères spéciaux retourné tel quel");
assert.equal(special.note, 1);
assert.equal(JSON.stringify(r.b).includes(CLIENT), false);

r = await call("avis-boutique", "GET", undefined, undefined, "?boutique=" + SLUG);
assert.equal(r.s, 400);
r = await call("avis-boutique", "GET", undefined, undefined, "?b=x");
assert.equal(r.s, 400);
r = await call("avis-boutique", "GET", undefined, undefined, "?b=inconnue");
assert.equal(r.s, 404);
r = await call("avis-boutique", "POST", {});
assert.equal(r.s, 405);
r = await call("avis-boutique", "OPTIONS");
assert.equal(r.s, 204);
const statutBoutique = mock.tables.boutiques[0].statut;
mock.tables.boutiques[0].statut = "suspendue";
r = await call("avis-boutique", "GET", undefined, undefined, "?b=" + SLUG);
assert.equal(r.s, 404, "boutique suspendue invisible");
mock.tables.boutiques[0].statut = statutBoutique;

const base = Date.now() + 60000;
for (let i = 0; i < 25; i += 1) {
  mock.tables.evaluations.push({
    id: crypto.randomUUID(), sous_commande_id: crypto.randomUUID(), auteur_type: "client",
    auteur_user_id: crypto.randomUUID(), cible_type: "boutique", cible_boutique_id: BOUTIQUE,
    note: 5, commentaire: "Public " + i, visibilite: "public", statut: "publie",
    created_at: new Date(base + i * 1000).toISOString(),
  });
}
for (const [statut, visibilite, commentaire] of [["en_attente", "public", "En attente"], ["refuse", "public", "Refusé"], ["masque", "public", "Masqué"], ["publie", "prive", "Privé"]]) {
  mock.tables.evaluations.push({
    id: crypto.randomUUID(), sous_commande_id: crypto.randomUUID(), auteur_type: "client",
    auteur_user_id: CLIENT, cible_type: "boutique", cible_boutique_id: BOUTIQUE,
    note: 5, commentaire, visibilite, statut, created_at: new Date(base + 900000).toISOString(),
  });
}
r = await call("avis-boutique", "GET", undefined, undefined, "?b=" + SLUG);
assert.equal(r.s, 200);
assert.equal(r.b.avis.length, 20, "20 commentaires publiés maximum");
assert.equal(r.b.avis[0].commentaire, "Public 24", "les plus récents d'abord");
assert.equal(r.b.avis.some((a) => ["En attente", "Refusé", "Masqué", "Privé"].includes(a.commentaire)), false);
assert.equal(JSON.stringify(r.b).includes("auteur"), false);
assert.equal(JSON.stringify(r.b).includes(CLIENT), false);

console.log("avis boutique : tous les contrôles passent");
await new Promise((res) => server.close(res));
