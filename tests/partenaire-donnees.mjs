// Jeu de données partagé : organisations Alpha (deux boutiques) et Beta (rivale), un compte par rôle.
// Les valeurs SECRET_* ne doivent jamais sortir de l'API.
import { nouvelleBase } from "./harness.mjs";

export const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const ORG_A = uuid(1), ORG_B = uuid(2), ORG_VIDE = uuid(3), ORG_SUSPENDUE = uuid(4);
export const A1 = uuid(11), A2 = uuid(12), B1 = uuid(21);
export const ROLES = ["proprietaire", "responsable", "acquisition", "catalogue", "relation", "logistique", "finance", "lecture"];
export const compteDe = Object.fromEntries(ROLES.map((r, i) => [r, uuid(100 + i)]));
export const BI = uuid(120), PB = uuid(121), VIDE = uuid(122), NOUVEAU = uuid(123), INACTIF = uuid(124), RETIRE = uuid(125), SUSPENDU = uuid(126), STAFF = uuid(127), ADMIN = uuid(128), LIVREUR = uuid(129);


export const db = nouvelleBase();
db.projeter = true;
export const compte = (id, extra = {}) => ({
  id, login: "c" + id.slice(-4), nom: "Compte " + id.slice(-3), role: "partner", equipe_role: null, actif: true,
  pin_salt: "s", pin_hash: "h", boutique_id: null, pin_a_changer: false, token_version: 0, ...extra,
});
export const membre = (id, organisation_id, compte_id, role, extra = {}) => ({ id, organisation_id, compte_id, role, actif: true, created_at: "2026-01-01T00:00:00.000Z", ...extra });
db.t.comptes = [
  ...ROLES.map((r) => compte(compteDe[r])),
  compte(BI), compte(PB), compte(VIDE), compte(NOUVEAU, { pin_a_changer: true }), compte(INACTIF, { actif: false }), compte(RETIRE), compte(SUSPENDU),
  compte(STAFF, { role: "staff", boutique_id: A1 }), compte(ADMIN, { role: "admin" }), compte(LIVREUR, { role: "livreur" }),
];
db.t.organisations = [
  { id: ORG_A, nom: "Alpha", type: "partenaire", statut: "actif", telephone: "770000001", email: "a@exemple.sn", adresse: null, ville: "Dakar", pays: "SN", metadata: { interne: "NE_PAS_EXPOSER" }, created_at: "2026-01-01T00:00:00.000Z" },
  { id: ORG_B, nom: "Beta", type: "partenaire", statut: "actif" },
  { id: ORG_VIDE, nom: "Vide", type: "partenaire", statut: "actif" },
  { id: ORG_SUSPENDUE, nom: "Suspendue", type: "partenaire", statut: "suspendu" },
];
db.t.membres_organisation = [
  ...ROLES.map((r, i) => membre("m" + i, ORG_A, compteDe[r], r)),
  membre("bi1", ORG_A, BI, "lecture"), membre("bi2", ORG_B, BI, "proprietaire"),
  membre("pb", ORG_B, PB, "proprietaire"), membre("vi", ORG_VIDE, VIDE, "proprietaire"),
  membre("no", ORG_A, NOUVEAU, "proprietaire"), membre("in", ORG_A, INACTIF, "proprietaire"),
  membre("re", ORG_A, RETIRE, "proprietaire", { actif: false }), membre("su", ORG_SUSPENDUE, SUSPENDU, "proprietaire"),
];
export const boutique = (id, organisation_id, nom_public, extra = {}) => ({ id, organisation_id, slug: nom_public.toLowerCase(), nom_public, statut: "active", plan_code: "starter", wave_link: "https://pay.exemple/" + nom_public, om_numero: "77", ...extra });
db.t.boutiques = [boutique(A1, ORG_A, "Un"), boutique(A2, ORG_A, "Deux", { statut: "suspendue" }), boutique(B1, ORG_B, "Rivale")];
db.t.organisation_configuration = [];
db.t.contenu_site = [];

export const JOUR = "2026-12-10", T = (h) => `${JOUR}T${h}:00:00.000Z`;
db.t.commandes_principales = [
  { id: "cp1", reference: "MC-1", client_user_id: "SECRET_USER", client_nom: "Fatou", client_telephone: "771112233", adresse_livraison: "Rue 10", ville_livraison: "Dakar", instructions_livraison: null, date_livraison: null, heure_livraison: null, total_commande_xof: 999999 },
  { id: "cp2", reference: "MC-2", client_nom: "Ibou", client_telephone: "774445566", adresse_livraison: "Rue 20" },
];
export const sc = (id, boutique_id, statut, montant, created_at, cp = "cp1") => ({
  id, reference: "SMC-" + id, commande_principale_id: cp, boutique_id, statut, paiement_statut: "en_attente", mode_livraison: "plateforme",
  montant_produits_xof: montant, frais_livraison_xof: 1000, total_a_payer_xof: montant + 1000, created_at,
});
db.t.sous_commandes = [
  sc("S1", A1, "livree", 5000, T("08")), sc("S2", A2, "livree", 3000, T("09"), "cp2"), sc("S3", A1, "prete", 7000, T("10")),
  sc("S4", A1, "refusee", 100, T("11")), sc("S5", A1, "livree", 4000, "2026-10-01T08:00:00.000Z"),
  sc("SB", B1, "livree", 88888, T("08")),
];
db.t.commandes = [
  { id: "CMD-H1", boutique_id: A1, nom: "Awa", tel: "778889900", adresse: "Rue 30", heure: "10:00", panier: [{ name: "Riz", price: 1000, quantity: 2 }], sous_total: 2000, frais_livraison: 1000, total: 3000, statut: "livree", ip: "SECRET_IP", created_at: T("12") },
  { id: "CMD-H2", boutique_id: A1, nom: "Awa", tel: "778889900", adresse: "Rue 30", heure: "10:00", panier: [], sous_total: 0, frais_livraison: 0, total: 0, statut: "annulee", motif_annulation: "Doublon", created_at: T("13") },
  { id: "CMD-B", boutique_id: B1, nom: "Autre", tel: "0", adresse: "x", heure: "x", panier: [], sous_total: 77777, frais_livraison: 0, total: 77777, statut: "livree", created_at: T("12") },
];
export const ligne = (id, s, produit_id, nom, quantite, prix) => ({ id, sous_commande_id: s, produit_id, nom_produit_snapshot: nom, sku_snapshot: produit_id, prix_unitaire_xof: prix, quantite, montant_client_xof: prix * quantite });
db.t.sous_commande_lignes = [
  ligne("l1", "S1", "riz", "Riz (5 kg)", 5, 1000), ligne("l2", "S2", "the", "Thé", 3, 1000), ligne("l3", "S3", "the", "Thé", 7, 1000), ligne("l4", "SB", "rival", "Rival", 99, 100),
];
db.t.paiements = [{ id: "p1", sous_commande_id: "S1", nature: "produits", mode_paiement: "wave", reference_prestataire: "REF1", montant_xof: 5000, statut: "confirme" }];
db.t.missions_logistiques = [{ id: "ml", sous_commande_id: "S1", code_livraison: "SECRET_CODE" }];

db.t.produits = [
  { id: "riz", name: "Riz", category: "epicerie", img: "r.png", actif: true, boutique_proprietaire_id: null },
  { id: "the", name: "Thé", category: "boisson", img: "t.png", actif: true, boutique_proprietaire_id: A2 },
  { id: "seul", name: "Sans offre", category: "epicerie", img: "s.png", actif: true, boutique_proprietaire_id: A1 },
  { id: "vieux", name: "Archivé", category: "epicerie", img: "v.png", actif: false, boutique_proprietaire_id: A1 },
  { id: "rival", name: "Rival", category: "epicerie", img: "x.png", actif: true, boutique_proprietaire_id: B1 },
];
export const offre = (id, boutique_id, produit_id, extra = {}) => ({ id, boutique_id, produit_id, sku_boutique: "sku-" + id, prix_xof: 1000, prix_promotionnel_xof: null, gestion_stock: true, stock_disponible: 50, est_disponible: true, statut: "active", mis_en_avant: false, couleur: null, taille: null, updated_at: T("08"), ...extra });
db.t.offres_boutique = [
  offre("o1", A1, "riz", { stock_disponible: 0 }), offre("o2", A2, "riz", { stock_disponible: 4, prix_promotionnel_xof: 900 }), offre("o3", A2, "the", { gestion_stock: false, stock_disponible: null }),
  offre("o4", A1, "the", { statut: "archivee", stock_disponible: 0 }), offre("o5", A1, "vieux"), offre("oB", B1, "rival", { stock_disponible: 0 }),
];
db.t.product_variants = [
  { id: "v1", boutique_id: A1, produit_id: "seul", sku: "seul-m", options: { taille: "M" }, price_fcfa: 2000, promo_price_fcfa: null, stock: 20, actif: true, est_disponible: true, updated_at: T("08") },
  { id: "v2", boutique_id: A1, produit_id: "seul", sku: "seul-l", options: { taille: "L" }, price_fcfa: 2000, promo_price_fcfa: null, stock: null, actif: false, est_disponible: false, updated_at: T("08") },
];
export const mouvement = (id, src, created_at) => ({ id, ...src, type_mouvement: "sortie", variation: -1, stock_avant: 2, stock_apres: 1, motif: "Commande client", acteur_user_id: "SECRET_USER", created_at });
db.t.stocks_mouvements = [mouvement("mv1", { offre_id: "o1" }, T("08")), mouvement("mv2", { variante_id: "v1" }, T("10")), mouvement("mv3", { offre_id: "o4" }, T("09")), mouvement("mvB", { offre_id: "oB" }, T("11"))];

db.t.commissions_eligibles = [
  { commission_id: "c1", boutique_id: A1, base_eligible_xof: 5000, montant_commission_xof: 500 },
  { commission_id: "c2", boutique_id: A2, base_eligible_xof: 3000, montant_commission_xof: 300 },
  { commission_id: "cB", boutique_id: B1, base_eligible_xof: 88888, montant_commission_xof: 8888 },
];
export const RA = uuid(51), RB = uuid(52);
export const releve = (id, boutique_id, statut, montant_xof, echeance, created_at) => ({ id, reference: "REL-" + id.slice(-2), boutique_id, jusqu_au: JOUR, nb_commandes: 1, base_xof: montant_xof * 10, montant_xof, statut, echeance, note: "SECRET_NOTE", cree_par: "SECRET_ADMIN", created_at });
db.t.releves_commission = [
  releve(RA, A1, "emis", 400, "2026-01-01", T("08")), releve(uuid(53), A2, "emis", 200, "2999-01-01", T("09")),
  releve(uuid(54), A1, "regle", 100, "2026-01-01", T("07")), releve(uuid(55), A1, "annule", 9, "2026-01-01", T("06")), releve(RB, B1, "emis", 8888, "2026-01-01", T("08")),
];
db.t.commissions = [{ id: "k1", sous_commande_id: "S5", boutique_id: A1, base_eligible_xof: 4000, taux_snapshot: "10.00", montant_commission_xof: 400, releve_id: RA }];
db.t.plans_boutiques = [{ code: "starter", nom: "Starter", commission_pct: "10.00", abonnement_mensuel_xof: 0 }];
db.t.abonnements_boutiques = [{ id: "ab1", boutique_id: A1, plan_code: "starter", statut: "actif", prix_mensuel_snapshot_xof: 0, commission_pct_snapshot: "10.00", periode_debut: "2026-01-01", mode_renouvellement: "manuel" }];

export const avis = (id, b, note, extra = {}) => ({ id, sous_commande_id: "S1", auteur_type: "client", auteur_user_id: "SECRET_USER", cible_type: "boutique", cible_boutique_id: b, note, commentaire: "Avis " + id, visibilite: "public", statut: "publie", created_at: T("08"), ...extra });
db.t.evaluations = [avis("e1", A1, 5), avis("e2", A1, 4, { created_at: T("10"), commentaire: " " }), avis("e3", A2, 1, { created_at: T("09") }), avis("e4", A1, 1, { statut: "en_attente" }), avis("e5", A1, 1, { statut: "masque" }), avis("e6", A1, 1, { visibilite: "prive" }), avis("eB", B1, 1)];

export const jrn = (id, organisation_id, boutique_id, action, acteur_role, acteur_nom, created_at) => ({ id, organisation_id, boutique_id, action, ressource: "x", ressource_id: null, acteur_id: "SECRET_USER", acteur_nom, acteur_role, avant: { tel: "SECRET_AVANT" }, apres: { tel: "SECRET_APRES" }, created_at });
db.t.journal = [
  jrn(1, ORG_A, null, "connexion", "partner", "Awa", T("08")), jrn(2, ORG_A, A1, "stock.modifie", "staff", "Vendeur Un", T("09")),
  jrn(3, ORG_A, A2, "boutique.modifie", "admin", "SECRET_ADMIN", T("10")), jrn(4, ORG_B, B1, "connexion", "partner", "Rival", T("11")), jrn(5, null, A1, "stock.modifie", "staff", "Sans organisation", T("12")),
];
