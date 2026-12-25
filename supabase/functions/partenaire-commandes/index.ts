// GET /partenaire-commandes?organisation_id=&boutique_id=&statut=&du=&au=&page=&limite= : liste et compteurs.
// GET /partenaire-commandes?reference=<référence> : détail d'une commande de la portée.
// Réunit les commandes marketplace (sous_commandes) et historiques (commandes), comme l'espace vendeur.
import { json } from "../_shared/auth.ts";
import { borner, compter, lecturePartenaire, lire, lireBornes, lirePage, lireParIds, lireTout, nombre, pagination, parametreInvalide, plusRecent, Refus, type ContexteLecture } from "../_shared/partenaire.ts";
import { statutAffiche } from "../_shared/statuts.ts";

/** Statut affiché -> statuts en base (inverse de statutAffiche ; les commandes historiques portent déjà le statut affiché). */
const STATUTS: Record<string, string[]> = {
  nouvelle: ["nouvelle"],
  preparation: ["acceptee", "preparation", "prete"],
  livraison: ["en_livraison", "livraison"],
  livree: ["livree"],
  annulee: ["annulee", "refusee", "echec"],
};
const COLONNES_SC = "id,reference,commande_principale_id,boutique_id,statut,paiement_statut,mode_livraison,montant_produits_xof,frais_livraison_xof,total_a_payer_xof,created_at";
const COLONNES_HISTO = "id,boutique_id,nom,tel,adresse,heure,date_livraison,panier,sous_total,frais_livraison,total,statut,motif_annulation,paiement_mode,paiement_ref,created_at";

type Ligne = Record<string, unknown>;

const depuisHistorique = (c: ContexteLecture, h: Ligne) => ({
  reference: h.id, commande_reference: null, source: "historique", date: h.created_at,
  boutique_id: h.boutique_id, boutique: c.nomBoutique(h.boutique_id),
  statut: h.statut, statut_detail: h.statut, paiement_statut: null,
  client_nom: h.nom, date_livraison: h.date_livraison ?? null, heure_livraison: h.heure ?? null, mode_livraison: null,
  nb_articles: (Array.isArray(h.panier) ? h.panier : []).reduce((s: number, l: Ligne) => s + nombre(l?.quantity), 0),
  montant_produits_xof: nombre(h.sous_total), frais_livraison_xof: nombre(h.frais_livraison), total_xof: nombre(h.total),
});

const depuisMarketplace = (c: ContexteLecture, s: Ligne, parent: Ligne | undefined, lignes: Ligne[]) => ({
  reference: s.reference, commande_reference: parent?.reference ?? null, source: "marketplace", date: s.created_at,
  boutique_id: s.boutique_id, boutique: c.nomBoutique(s.boutique_id),
  statut: statutAffiche(String(s.statut)), statut_detail: s.statut, paiement_statut: s.paiement_statut,
  client_nom: parent?.client_nom ?? null, date_livraison: parent?.date_livraison ?? null,
  heure_livraison: parent?.heure_livraison ?? null, mode_livraison: s.mode_livraison ?? null,
  nb_articles: lignes.reduce((n, l) => n + nombre(l.quantite), 0),
  montant_produits_xof: nombre(s.montant_produits_xof), frais_livraison_xof: nombre(s.frais_livraison_xof), total_xof: nombre(s.total_a_payer_xof),
});

const introuvable = () => new Refus(json({ error: "Commande introuvable", code: "commande_introuvable" }, 404));

async function detail(c: ContexteLecture, reference: string) {
  if (!/^[A-Za-z0-9-]{3,40}$/.test(reference)) throw parametreInvalide("reference");
  if (!c.boutiqueIds.length) throw introuvable();
  // Coordonnées du client : seulement pour les rôles qui traitent les commandes.
  const contact = c.peut("partenaire.commandes.gerer");
  const { db } = c;

  const [s] = await lire(db.from("sous_commandes").select(COLONNES_SC).eq("reference", reference).in("boutique_id", c.boutiqueIds));
  if (s) {
    const [[parent], lignes, paiements] = await Promise.all([
      lire(db.from("commandes_principales")
        .select("id,reference,client_nom,client_telephone,adresse_livraison,ville_livraison,instructions_livraison,date_livraison,heure_livraison")
        .eq("id", s.commande_principale_id)),
      lireTout(() => db.from("sous_commande_lignes")
        .select("id,produit_id,nom_produit_snapshot,sku_snapshot,prix_unitaire_xof,quantite,montant_client_xof")
        .eq("sous_commande_id", s.id).order("id")),
      lire(db.from("paiements").select("id,nature,mode_paiement,reference_prestataire,montant_xof,statut,verifie_at,motif_rejet").eq("sous_commande_id", s.id)),
    ]);
    return {
      commande: {
        ...depuisMarketplace(c, s, parent, lignes),
        motif_annulation: null,
        client: contact ? {
          nom: parent?.client_nom ?? null, telephone: parent?.client_telephone ?? null, adresse: parent?.adresse_livraison ?? null,
          ville: parent?.ville_livraison ?? null, instructions: parent?.instructions_livraison ?? null,
        } : null,
        lignes: lignes.map((l) => ({
          produit_id: l.produit_id, nom: l.nom_produit_snapshot, sku: l.sku_snapshot,
          prix_unitaire_xof: nombre(l.prix_unitaire_xof), quantite: nombre(l.quantite), montant_xof: nombre(l.montant_client_xof),
        })),
        paiements: paiements.map((p) => ({
          nature: p.nature, mode: p.mode_paiement, reference: p.reference_prestataire ?? null,
          montant_xof: nombre(p.montant_xof), statut: p.statut, verifie_at: p.verifie_at ?? null, motif_rejet: p.motif_rejet ?? null,
        })),
      },
    };
  }

  const [h] = await lire(db.from("commandes").select(COLONNES_HISTO).eq("id", reference).in("boutique_id", c.boutiqueIds));
  if (!h) throw introuvable();
  return {
    commande: {
      ...depuisHistorique(c, h),
      motif_annulation: h.motif_annulation ?? null,
      client: contact ? { nom: h.nom, telephone: h.tel, adresse: h.adresse, ville: null, instructions: null } : null,
      lignes: (Array.isArray(h.panier) ? h.panier : []).map((l: Ligne) => ({
        produit_id: null, nom: l?.name ?? "", sku: null,
        prix_unitaire_xof: nombre(l?.price), quantite: nombre(l?.quantity), montant_xof: nombre(l?.price) * nombre(l?.quantity),
      })),
      paiements: h.paiement_mode
        ? [{ nature: "produits", mode: h.paiement_mode, reference: h.paiement_ref ?? null, montant_xof: nombre(h.total), statut: "declare", verifie_at: null, motif_rejet: null }]
        : [],
    },
  };
}

Deno.serve(lecturePartenaire({ permission: "partenaire.commandes.voir", module: "module.commandes" }, async (c) => {
  const reference = c.params.get("reference");
  if (reference) return await detail(c, reference);

  const { db, boutiqueIds } = c;
  const page = lirePage(c.params);
  const bornes = lireBornes(c.params);
  const statut = c.params.get("statut") || null;
  if (statut && !Object.hasOwn(STATUTS, statut)) throw parametreInvalide("statut");
  const filtres = { statut, du: bornes.du, au: bornes.au };
  if (!boutiqueIds.length) {
    return { filtres, compteurs: Object.fromEntries(Object.keys(STATUTS).map((s) => [s, 0])), pagination: pagination(page, 0), commandes: [] };
  }

  const compteurs = Object.fromEntries(await Promise.all(Object.entries(STATUTS).map(async ([cle, statuts]) => {
    const [sc, histo] = await Promise.all(["sous_commandes", "commandes"].map((table) =>
      compter(borner(db.from(table).select("id", { count: "exact", head: true }).in("boutique_id", boutiqueIds).in("statut", statuts), bornes))));
    return [cle, sc + histo] as [string, number];
  })));

  // Les deux sources sont fusionnées : il faut les premières lignes de chacune jusqu'à la fin de la page demandée.
  const fin = page.debut + page.limite;
  const premieres = (table: string, colonnes: string) => lireTout(() => {
    const q = borner(db.from(table).select(colonnes).in("boutique_id", boutiqueIds), bornes);
    return (statut ? q.in("statut", STATUTS[statut]) : q).order("created_at", { ascending: false }).order("id", { ascending: false });
  }, fin);
  const [scs, historiques] = await Promise.all([premieres("sous_commandes", COLONNES_SC), premieres("commandes", COLONNES_HISTO)]);
  const lot = [
    ...scs.map((ligne) => ({ marketplace: true, ligne })),
    ...historiques.map((ligne) => ({ marketplace: false, ligne })),
  ].sort((a, b) => plusRecent(a.ligne.created_at, b.ligne.created_at)).slice(page.debut, fin);

  const scPage = lot.filter((x) => x.marketplace).map((x) => x.ligne);
  const [parents, lignes] = await Promise.all([
    lireParIds(scPage.map((s) => s.commande_principale_id), (ids) => db.from("commandes_principales")
      .select("id,reference,client_nom,date_livraison,heure_livraison").in("id", ids).order("id")),
    lireParIds(scPage.map((s) => s.id), (ids) => db.from("sous_commande_lignes")
      .select("id,sous_commande_id,quantite").in("sous_commande_id", ids).order("id")),
  ]);
  const parentParId = new Map(parents.map((p) => [p.id, p]));
  return {
    filtres,
    compteurs,
    pagination: pagination(page, statut ? compteurs[statut] : Object.values(compteurs).reduce((a, b) => a + b, 0)),
    commandes: lot.map(({ marketplace, ligne }) => marketplace
      ? depuisMarketplace(c, ligne, parentParId.get(ligne.commande_principale_id), lignes.filter((l) => l.sous_commande_id === ligne.id))
      : depuisHistorique(c, ligne)),
  };
}));
