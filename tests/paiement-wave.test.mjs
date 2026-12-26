// Paiement Wave déclaré : déclaration, vérification humaine, refus avec motif, correction, unicité et journal.
import assert from "node:assert/strict";
process.env.MAINJS = process.argv[2];
const { server, mock, auth } = await import("./server.ts");
const { normaliserReference, lienWave } = await import("./functions/_shared/paiement-wave.ts");
await new Promise((r) => server.listen(9048, r));
const t = mock.tables;
const call = async (n, body, token, ip = "1.1.1.1") => {
  const r = await fetch("http://localhost:9048/functions/v1/" + n, {
    method: body ? "POST" : "GET", headers: { "content-type": "application/json", "cf-connecting-ip": ip, ...(token ? { authorization: "Bearer " + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { s: r.status, b: await r.json() };
};
const code = (r) => [r.s, r.b.code];

// Format et lien
assert.equal(normaliserReference(" t_ab cd1234 "), "T_ABCD1234");
for (const v of ["court1", "77123456789", "A".repeat(31), "<script>x1", "REF 1234!", null, 12345678, {}]) assert.equal(normaliserReference(v), null, String(v));
assert.equal(lienWave("https://pay.wave.com/m/x"), "https://pay.wave.com/m/x");
for (const v of ["http://pay.wave.com/m/x", "https://pay.wave.com.pirate.sn/", "javascript:alert(1)", "", null]) assert.equal(lienWave(v), null);

// Deux boutiques de deux organisations, la seconde avec son propre lien Wave
const A = t.boutiques[0], ORG_B = crypto.randomUUID();
const B = { ...A, id: crypto.randomUUID(), organisation_id: ORG_B, slug: "autre", nom_public: "Autre", wave_link: "https://pay.wave.com/m/autre", ordre: 2 };
t.boutiques.push(B);
const offreA = t.offres_boutique.find((o) => o.produit_id === "oignons");
const offreB = { ...offreA, id: crypto.randomUUID(), boutique_id: B.id };
t.offres_boutique.push(offreB);
const CLIENT = crypto.randomUUID(), TEL = "781234567";
t.profils.push({ user_id: CLIENT, actif: true, type_compte: "client", nom_complet: "Awa Diop", telephone: TEL });
const compte = (login, role, extra = {}) => { const c = { id: crypto.randomUUID(), login, nom: login, role, actif: true, boutique_id: null, equipe_role: null, ...extra }; t.comptes.push(c); return c; };
const jeton = (c) => auth.signActeur({ sub: c.id, nom: c.nom, role: c.role, boutique_id: c.boutique_id });
const VA = await jeton(compte("va", "staff", { boutique_id: A.id })), VB = await jeton(compte("vb", "staff", { boutique_id: B.id }));
const RELATION = await jeton(compte("rel", "admin", { equipe_role: "relation" })), LECTURE = await jeton(compte("lec", "admin", { equipe_role: "lecture" }));

let n = 0;
const sous = (o, reference) => ({ boutique_id: o.boutique_id, mode_livraison: "plateforme", lignes: [{ offre_id: o.id, quantite: 1, prix_attendu: o.prix_xof }], paiement: reference ? { mode: "wave", reference } : null });
const commander = (sous_commandes, cle) => {
  t.commandes_principales.forEach((c) => { c.created_at = "2026-01-01T00:00:00Z"; }); // hors limite de fréquence
  return call("commande-marketplace", { adresse: "Sicap Liberté 6", heure: "18:30", lat: 14.75, lng: -17.45, cle_idempotence: cle ?? `cmd:test:wave-${String(++n).padStart(4, "0")}`, sous_commandes }, "client:" + CLIENT);
};
const scDe = (ref) => t.sous_commandes.find((s) => s.reference === ref);
const payDe = (ref) => t.paiements.find((p) => p.sous_commande_id === scDe(ref).id);
const journal = (action) => t.journal.filter((j) => j.action === action);
const suivi = async (id) => (await call(`suivi?id=${id}&tel=${TEL}`)).b;

// Déclaration à la commande : déclaré, jamais confirmé, journalisé avec l'organisation
let r = await commander([sous(offreA, "t_aaa 11111")]);
assert.equal(r.s, 201, JSON.stringify(r.b));
const MC1 = r.b.reference, S1 = r.b.sous_commandes[0].reference;
assert.deepEqual([payDe(S1).statut, payDe(S1).reference_prestataire, scDe(S1).paiement_statut], ["initie", "T_AAA11111", "en_attente"]);
let j = journal("paiement.declare");
assert.equal(j.length, 1);
assert.deepEqual([j[0].ressource_id, j[0].boutique_id, j[0].organisation_id, j[0].acteur_role], [S1, A.id, A.organisation_id, "client"]);
assert.deepEqual(j[0].apres, { mode: "wave", reference: "T_AAA11111", montant_attendu: scDe(S1).total_a_payer_xof });

// Références refusées à la commande : format, doublon, même référence pour deux boutiques
const avant = t.sous_commandes.length;
assert.deepEqual(code(await commander([sous(offreA, "12345678")])), [400, "paiement_invalide"]);
assert.deepEqual(code(await commander([{ ...sous(offreA), paiement: { mode: "wave" } }])), [400, "paiement_invalide"]);
assert.deepEqual(code(await commander([sous(offreA, "T_AAA11111")])), [409, "reference_utilisee"]);
assert.deepEqual(code(await commander([sous(offreA, "T_DEUX2222"), sous(offreB, "t_deux2222")])), [409, "reference_utilisee"]);
assert.equal(t.sous_commandes.length, avant, "rien n'est écrit après un refus");
// Renvoi de la même commande (réseau coupé) : toujours accepté, sans seconde déclaration
r = await commander([sous(offreA, "T_AAA11111")], "cmd:test:wave-0001");
assert.deepEqual([r.s, r.b.deja, journal("paiement.declare").length], [200, true, 1]);

// Suivi : montant et état, référence masquée
let p = (await suivi(MC1)).paiements;
assert.deepEqual([p.length, p[0].statut, p[0].reference_fin, p[0].declarable, p[0].lien_wave, p[0].montant], [1, "declare", "1111", false, null, scDe(S1).total_a_payer_xof]);
assert.equal(JSON.stringify(p).includes("T_AAA11111"), false);

// Vérification : bonne boutique, motif, référence affichée, droits de l'équipe
const verifier = (ref, corps, token) => call("paiement-verifier", { paiement_id: payDe(ref).id, ...corps }, token);
assert.equal((await verifier(S1, { statut: "confirme" }, VB)).s, 403, "vendeur d'une autre boutique");
assert.deepEqual(code(await verifier(S1, { statut: "confirme" }, LECTURE)), [403, "permission_refusee"]);
assert.deepEqual(code(await verifier(S1, { statut: "echec" }, VA)), [400, "motif_requis"]);
assert.deepEqual(code(await verifier(S1, { statut: "confirme", reference: "T_ANCIENNE1" }, VA)), [409, "conflit"]);
assert.equal(payDe(S1).statut, "initie");
assert.deepEqual(code(await call("client-paiement", { id: MC1, tel: TEL, reference: "T_AUTRE1111" })), [409, "deja_declare"]);
assert.equal((await verifier(S1, { statut: "echec", motif: "Montant reçu incorrect", reference: "T_AAA11111" }, VA)).s, 200);
j = journal("paiement.rejete").at(-1);
assert.deepEqual([j.organisation_id, j.apres.motif, j.apres.reference, j.apres.montant_attendu], [A.organisation_id, "Montant reçu incorrect", "T_AAA11111", scDe(S1).total_a_payer_xof]);

// Refus visible du client, qui corrige ; l'ancienne référence ne repasse pas
p = (await suivi(S1)).paiements[0];
assert.deepEqual([p.statut, p.motif, p.declarable, p.lien_wave], ["refuse", "Montant reçu incorrect", true, A.wave_link]);
const declarer = (reference, extra = {}) => call("client-paiement", { id: MC1, tel: "4567", reference, ...extra });
assert.deepEqual(code(await declarer("T_AAA11111")), [409, "reference_refusee"]);
assert.deepEqual(code(await declarer("123")), [400, "reference_invalide"]);
assert.equal((await declarer("T_BBB22222", { tel: "9999" })).s, 404, "téléphone faux");
r = await declarer("t_bbb22222");
assert.deepEqual([r.s, r.b.statut], [201, "declare"]);
assert.deepEqual([payDe(S1).statut, payDe(S1).reference_prestataire, payDe(S1).motif_rejet, payDe(S1).confirme_at, scDe(S1).paiement_statut], ["initie", "T_BBB22222", null, null, "en_attente"]);
assert.equal((await declarer("T_BBB22222")).b.inchange, true, "double envoi sans effet");
j = journal("paiement.declare").at(-1);
assert.deepEqual([j.organisation_id, j.avant.reference, j.avant.motif, j.apres.reference], [A.organisation_id, "T_AAA11111", "Montant reçu incorrect", "T_BBB22222"]);
assert.deepEqual(code(await call("vendeur-statut", { id: S1, statut: "preparation" }, VA)), [409, "paiement_non_verifie"]);

// Un membre d'équipe habilité confirme ; plus rien n'est modifiable ensuite
assert.equal((await verifier(S1, { statut: "confirme", reference: "T_BBB22222" }, RELATION)).s, 200);
assert.equal(journal("paiement.verifie").at(-1).organisation_id, A.organisation_id);
assert.deepEqual(code(await declarer("T_CCC33333")), [409, "paiement_verrouille"]);
assert.equal((await suivi(MC1)).paiements[0].statut, "confirme");
assert.equal((await call("vendeur-statut", { id: S1, statut: "preparation" }, VA)).s, 200);

// Deux boutiques : une référence chacune, la seconde déclarée après la commande
r = await commander([sous(offreA, "T_DDD44444"), sous(offreB)]);
assert.equal(r.s, 201);
const MC2 = r.b.reference, SA = r.b.sous_commandes[0].reference, SB = r.b.sous_commandes[1].reference;
p = (await suivi(MC2)).paiements.find((x) => x.sous_commande === SB);
assert.deepEqual([p.statut, p.declarable, p.lien_wave, p.boutique], ["a_payer", true, B.wave_link, "Autre"]);
const declarer2 = (reference, sous_commande) => call("client-paiement", { id: MC2, tel: TEL, reference, sous_commande });
assert.deepEqual(code(await declarer2("T_EEE55555")), [400, "sous_commande_requise"]);
assert.deepEqual(code(await declarer2("T_EEE55555", S1)), [400, "sous_commande_requise"], "sous-commande d'une autre commande");
assert.deepEqual(code(await declarer2("T_DDD44444", SB)), [409, "reference_utilisee"]);
assert.equal((await declarer2("T_EEE55555", SB)).s, 201);
assert.deepEqual([payDe(SB).statut, payDe(SB).beneficiaire_organisation_id, payDe(SB).montant_xof, payDe(SB).confirme_at ?? null], ["initie", ORG_B, scDe(SB).montant_produits_xof, null]);
assert.equal(journal("paiement.declare").at(-1).organisation_id, ORG_B);
assert.equal(t.paiements.filter((x) => x.sous_commande_id === scDe(SB).id).length, 1);

// Envois simultanés de la même référence : une seule passe, l'index unique de la base a le dernier mot
const [X, Y] = [await commander([sous(offreB)]), await commander([sous(offreB)])].map((x) => x.b.sous_commandes[0].reference);
const duel = await Promise.all([X, Y].map((id) => call("client-paiement", { id, tel: TEL, reference: "T_DUEL00001" })));
assert.deepEqual(duel.map((x) => x.s).sort(), [201, 409]);
assert.equal(duel.find((x) => x.s === 409).b.code, "reference_utilisee");
assert.equal(t.paiements.filter((x) => x.reference_prestataire === "T_DUEL00001").length, 1);

r = await commander([sous(offreB)]);
const S3 = r.b.sous_commandes[0].reference;
// Boutique sans lien Wave : rien à déclarer
B.wave_link = null;
assert.deepEqual((await suivi(S3)).paiements, []);
assert.deepEqual(code(await call("client-paiement", { id: S3, tel: TEL, reference: "T_FFF66666" })), [409, "wave_indisponible"]);
B.wave_link = "https://pay.wave.com/m/autre";
// Au plus 5 déclarations par sous-commande
for (let i = 0; i < 5; i++) {
  assert.equal((await call("client-paiement", { id: S3, tel: TEL, reference: "T_ESSAI000" + i })).s, 201);
  assert.equal((await verifier(S3, { statut: "echec", motif: "Introuvable" }, VB)).s, 200);
}
assert.deepEqual(code(await call("client-paiement", { id: S3, tel: TEL, reference: "T_ESSAI0009" })), [429, "trop_de_declarations"]);
// Commande annulée : le client ne doit plus payer
scDe(SA).statut = "annulee"; payDe(SA).statut = "echec";
assert.deepEqual(code(await declarer2("T_GGG77777", SA)), [409, "commande_terminee"]);
assert.equal((await suivi(SA)).paiements[0].declarable, false);

// Devinettes limitées, avec le même compteur que le suivi
for (let i = 0; i < 30; i++) await call("client-paiement", { id: MC2, tel: "0000", reference: "T_HHH88888" }, null, "2.2.2.2");
assert.equal((await call("client-paiement", { id: MC2, tel: TEL, reference: "T_HHH88888", sous_commande: SB }, null, "2.2.2.2")).s, 429);
assert.equal((await call(`suivi?id=${MC2}&tel=${TEL}`, null, null, "2.2.2.2")).s, 429);

// Aucune confirmation sans action humaine : autant de confirmations que de lignes de journal
assert.equal(t.paiements.filter((x) => x.statut === "confirme").length, journal("paiement.verifie").length);
console.log("paiement-wave.test OK");
process.exit(0);
