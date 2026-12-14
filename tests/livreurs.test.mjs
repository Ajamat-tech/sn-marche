import assert from "node:assert/strict";
import { nouvelleBase, charger, jeton, appel, png } from "./harness.mjs";
import { controleDossier, piecesRequises, expirations, complet } from "../supabase/functions/_shared/livreurs.ts";

// --- Règles pures ---
assert.deepEqual(piecesRequises("pied"), ["cni_recto", "cni_verso", "selfie", "casier", "domicile"]);
assert.ok(piecesRequises("moto").includes("permis") && piecesRequises("moto").includes("carte_grise"));
const futur = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10), passe = "2020-01-01", bientot = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
const tous = (m, extra = {}) => piecesRequises(m).map((t) => ({ type: t, statut: "valide", expire_le: ["permis", "carte_grise"].includes(t) ? futur : null, ...extra }));
const fiche = { mode_transport: "moto", garant_nom: "G", garant_telephone: "770000000", charte_signee_le: "2026-12-01", adresse_domicile: "Pikine" };
assert.ok(complet(controleDossier(fiche, tous("moto"))));
assert.ok(!complet(controleDossier({ ...fiche, garant_nom: "" }, tous("moto"))));
assert.ok(!complet(controleDossier(fiche, tous("moto").slice(1))));
assert.ok(!complet(controleDossier(fiche, tous("moto").map((d) => d.type === "permis" ? { ...d, expire_le: passe } : d))));       // permis expiré
assert.ok(!complet(controleDossier(fiche, tous("moto").map((d, i) => i === 0 ? { ...d, statut: "a_verifier" } : d))));
assert.equal(expirations([{ type: "permis", statut: "valide", expire_le: bientot }, { type: "carte_grise", statut: "valide", expire_le: futur }]).length, 1);

// --- Fonction ---
const db = nouvelleBase();
db.t.comptes = [["own", "admin", null], ["logi", "admin", "logistique"], ["resp", "admin", "responsable"], ["lec", "admin", "lecture"], ["fin", "admin", "finance"], ["acq", "admin", "acquisition"]]
  .map(([id, role, equipe_role]) => ({ id, login: id, nom: id, role, equipe_role, actif: true }));
const T = {};
for (const k of ["own", "logi", "resp", "lec", "fin", "acq"]) T[k] = await jeton({ sub: k, nom: k, role: "admin" });
T.root = await jeton({ sub: "root", nom: "Root", role: "admin" });
T.v = await jeton({ sub: "v1", nom: "V", role: "staff" });
const h = await charger("admin-livreurs");
const call = (m, t, c, q = "") => appel(h, m, "admin-livreurs" + q, t, c);
const st = async (p) => (await p).status;
const corps = { action: "creer", nom: "Moussa Diop", telephone: "+221 77 123 45 67", mode_transport: "moto", zone: "Pikine", adresse_domicile: "Pikine rue 10", garant_nom: "Fatou Diop", garant_telephone: "776543210", garant_lien: "Mère" };

// Droits
assert.equal(await st(call("GET", T.v)), 401);
assert.equal(await st(call("GET", T.acq)), 403);
assert.equal(await st(call("GET", T.lec)), 200);                                 // lecture seule voit
assert.equal(await st(call("POST", T.lec, corps)), 403);
assert.equal(await st(call("POST", T.fin, corps)), 403);
// Création (logistique)
let r = await call("POST", T.logi, corps); assert.equal(r.status, 201);
const id = (await r.json()).id;
assert.equal(db.t.livreurs_dossiers[0].telephone, "221771234567");
assert.equal(await st(call("POST", T.logi, corps)), 409);                         // même numéro
assert.equal(await st(call("POST", T.logi, { ...corps, telephone: "12" })), 400);
assert.equal(await st(call("POST", T.logi, { ...corps, telephone: "770000001", mode_transport: "avion" })), 400);
assert.equal(await st(call("POST", T.logi, { ...corps, telephone: "770000001", nom: "<b>x</b>" })), 400);

// Pièces
const doc = (type, extra = {}) => call("POST", T.logi, { action: "document", id, type, data: png(900), ...extra });
assert.equal(await st(doc("cni_recto")), 201);
assert.equal(await st(doc("inconnu")), 400);
assert.equal(await st(doc("permis")), 400);                                       // date de validité exigée
assert.equal(await st(doc("permis", { expire_le: "2020-01-01" })), 400);          // déjà expirée
assert.equal(await st(call("POST", T.logi, { action: "document", id, type: "cni_verso", data: "!!!" })), 400);
assert.equal(await st(call("POST", T.logi, { action: "document", id, type: "cni_verso", data: Buffer.from("%PDF-1.4 ".repeat(100)).toString("base64") })), 415);
assert.equal(await st(call("POST", T.logi, { action: "document", id, type: "cni_verso", data: png(1_700_000) })), 413);
for (const t of ["cni_verso", "selfie", "casier", "domicile"]) assert.equal(await st(doc(t)), 201);
assert.equal(await st(doc("permis", { expire_le: "2030-05-01" })), 201);
assert.equal(await st(doc("carte_grise", { expire_le: "2030-05-01" })), 201);
assert.equal(db.files.size, 7);
const ancien = db.t.livreurs_documents.find((x) => x.type === "cni_recto").path;
assert.equal(await st(doc("cni_recto")), 201);                                    // remplacement : ancien fichier retiré
assert.ok(!db.files.has("livreurs-documents/" + ancien)); assert.equal(db.files.size, 7);
assert.equal(db.t.livreurs_documents.filter((x) => x.type === "cni_recto").length, 1);

// Soumission : tant que charte non signée => refus
r = await call("POST", T.logi, { action: "soumettre", id }); assert.equal(r.status, 400);
assert.deepEqual((await r.json()).manquants, ["charte"]);
assert.equal(await st(call("POST", T.logi, { action: "charte", id })), 200);
assert.equal(await st(call("POST", T.logi, { action: "caution", id, montant: 20000, statut: "versee" })), 200);
assert.equal(await st(call("POST", T.logi, { action: "caution", id, montant: -5, statut: "versee" })), 400);
assert.equal(await st(call("POST", T.logi, { action: "soumettre", id })), 200);
assert.equal(db.t.livreurs_dossiers[0].statut, "a_valider");

// Validation impossible tant que les pièces ne sont pas vérifiées
assert.equal(await st(call("POST", T.logi, { action: "valider", id, login: "moussa", pin: "1234" })), 403);   // logistique ne valide pas
r = await call("POST", T.resp, { action: "valider", id, niveau: 1, login: "moussa", pin: "123456" });
assert.equal(r.status, 400); assert.ok((await r.json()).manquants.includes("cni_recto"));
// Vérification des pièces
const docsIds = db.t.livreurs_documents.map((x) => x.id);
assert.equal(await st(call("POST", T.logi, { action: "document_verifier", id, doc_id: docsIds[0], decision: "refuse" })), 400);      // motif requis
assert.equal(await st(call("POST", T.logi, { action: "document_verifier", id, doc_id: docsIds[0], decision: "refuse", motif: "Photo floue" })), 200);
let ctrl = (await (await call("GET", T.lec, undefined, "?id=" + id)).json());
assert.equal(ctrl.pieces.find((x) => x.id === docsIds[0]).motif, "Photo floue");
assert.equal(await st(call("POST", T.resp, { action: "valider", id, niveau: 1, login: "moussa", pin: "123456" })), 400);
assert.equal(await st(doc("cni_recto")), 201);                                    // remplacement après refus
for (const x of db.t.livreurs_documents) assert.equal(await st(call("POST", T.logi, { action: "document_verifier", id, doc_id: x.id, decision: "valide" })), 200);

// Deux paires d'yeux : le créateur (non propriétaire) ne valide pas
db.t.comptes.find((c) => c.id === "logi").equipe_role = "responsable";            // devient responsable : peut valider en droit, mais c'est le créateur
assert.equal(await st(call("POST", T.logi, { action: "valider", id, niveau: 1, login: "moussa", pin: "123456" })), 403);
db.t.comptes.find((c) => c.id === "logi").equipe_role = "logistique";
// Validation par une autre personne
assert.equal(await st(call("POST", T.resp, { action: "valider", id, niveau: 9, login: "moussa", pin: "123456" })), 400);
assert.equal(await st(call("POST", T.resp, { action: "valider", id, niveau: 1, login: "x", pin: "123456" })), 400);
assert.equal(await st(call("POST", T.resp, { action: "valider", id, niveau: 1, login: "moussa", pin: "12" })), 400);
r = await call("POST", T.resp, { action: "valider", id, niveau: 2, login: "moussa", pin: "123456" });
assert.equal(r.status, 200, JSON.stringify(await r.clone().json()));
const dossier = db.t.livreurs_dossiers[0];
assert.equal(dossier.statut, "valide"); assert.equal(dossier.niveau, 2); assert.equal(dossier.valide_par, "resp");
const compte = db.t.comptes.find((c) => c.login === "moussa");
assert.equal(compte.role, "livreur"); assert.equal(compte.actif, true); assert.notEqual(compte.pin_hash, "123456"); assert.equal(dossier.compte_id, compte.id);
// Dossier validé : figé
assert.equal(await st(doc("selfie")), 409);
assert.equal(await st(call("POST", T.logi, { action: "modifier", id, nom: "Autre" })), 409);
// Pièces : visibles pour logistique/propriétaire seulement ; liens signés
let det = await (await call("GET", T.logi, undefined, "?id=" + id)).json();
assert.equal(det.pieces_visibles, true); assert.match(det.pieces[0].url, /^https:\/\/x\.supabase\.co\/storage\/v1\/object\/sign\/livreurs-documents\//);
det = await (await call("GET", T.lec, undefined, "?id=" + id)).json();
assert.equal(det.pieces_visibles, false); assert.ok(det.pieces.every((x) => x.url === null));
assert.ok(!JSON.stringify(det).includes("pin_hash"));
// Suspension : accès coupé aussitôt
assert.equal(await st(call("POST", T.logi, { action: "suspendre", id, motif: "Plainte client" })), 403);            // logistique ne suspend pas
assert.equal(await st(call("POST", T.resp, { action: "suspendre", id })), 400);                                   // motif requis
assert.equal(await st(call("POST", T.resp, { action: "suspendre", id, motif: "Plainte client" })), 200);
assert.equal(db.t.comptes.find((c) => c.login === "moussa").actif, false);
assert.equal(await st(call("POST", T.resp, { action: "archiver", id })), 200);
assert.equal(db.t.livreurs_dossiers[0].statut, "archive");
// Un nouveau dossier avec le même numéro est possible après archivage
assert.equal(await st(call("POST", T.logi, corps)), 201);
// Réactivation avec pièce expirée refusée
const idB = db.t.livreurs_dossiers[1].id;
db.t.livreurs_dossiers[1] = { ...db.t.livreurs_dossiers[1], statut: "suspendu", compte_id: compte.id, cree_par_id: "x" };
assert.equal(await st(call("POST", T.resp, { action: "reactiver", id: idB })), 400);                              // pièces absentes
// Alertes d'expiration
db.t.livreurs_dossiers[0].statut = "valide";
db.t.livreurs_documents.find((x) => x.type === "permis").expire_le = bientot;
const liste = await (await call("GET", T.lec)).json();
assert.equal(liste.alertes.length, 1); assert.equal(liste.alertes[0].type, "permis");
// Journal
const actions = db.t.journal.map((j) => j.action);
for (const a of ["livreur.cree", "livreur.document", "livreur.piece", "livreur.charte", "livreur.soumis", "livreur.valide", "livreur.suspendu", "livreur.archive", "livreur.caution"]) assert.ok(actions.includes(a), a);
assert.ok(!JSON.stringify(db.t.journal).includes("123456"));                         // jamais de PIN dans le journal
console.log("livreurs.test OK");
