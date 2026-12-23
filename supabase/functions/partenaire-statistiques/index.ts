// GET /partenaire-statistiques?organisation_id=&boutique_id=&du=&au= : ventes, commandes et produits (30 derniers jours par défaut).
// Vente = commande livrée, hors frais de livraison ; période = date de la commande.
// Les montants et commandes exigent aussi partenaire.commandes.voir, le palmarès partenaire.catalogue.voir ou commandes.voir.
import { borner, lecturePartenaire, lireParIds, lirePeriode, lireProduits, lireTout, nombre } from "../_shared/partenaire.ts";
import { statutAffiche } from "../_shared/statuts.ts";

const NB_PRODUITS = 10;

Deno.serve(lecturePartenaire({ permission: "partenaire.tableau.voir", module: "module.statistiques" }, async (c) => {
  const { db, boutiqueIds } = c;
  const { jours, ...periode } = lirePeriode(c.params);
  const voirVentes = c.peut("partenaire.commandes.voir");
  const voirProduits = voirVentes || c.peut("partenaire.catalogue.voir");

  const lireSource = (table: string, colonnes: string) => boutiqueIds.length && voirProduits
    ? lireTout(() => borner(db.from(table).select(colonnes).in("boutique_id", boutiqueIds), periode).order("id"))
    : Promise.resolve([]);
  const [scs, historiques] = await Promise.all([
    lireSource("sous_commandes", "id,boutique_id,statut,montant_produits_xof,created_at"),
    lireSource("commandes", "id,boutique_id,statut,sous_total,panier,created_at"),
  ]);

  const parStatut: Record<string, number> = { nouvelle: 0, preparation: 0, livraison: 0, livree: 0, annulee: 0 };
  const cumul = () => ({ nb_commandes: 0, nb_ventes: 0, ventes_xof: 0 });
  const total = cumul();
  const parJour = new Map(jours.map((j) => [j, cumul()]));
  const parBoutique = new Map(boutiqueIds.map((id) => [id, cumul()]));
  for (const x of [
    ...scs.map((s) => ({ statut: statutAffiche(String(s.statut)), montant: nombre(s.montant_produits_xof), ligne: s })),
    ...historiques.map((h) => ({ statut: String(h.statut), montant: nombre(h.sous_total), ligne: h })),
  ]) {
    if (x.statut in parStatut) parStatut[x.statut]++;
    const jour = new Date(x.ligne.created_at).toISOString().slice(0, 10);
    for (const t of [total, parJour.get(jour), parBoutique.get(x.ligne.boutique_id)]) {
      if (!t) continue;
      t.nb_commandes++;
      if (x.statut === "livree") { t.nb_ventes++; t.ventes_xof += x.montant; }
    }
  }

  // Palmarès : lignes des seules commandes livrées.
  const lignes = await lireParIds(scs.filter((s) => s.statut === "livree").map((s) => s.id), (ids) => db.from("sous_commande_lignes")
    .select("id,sous_commande_id,produit_id,nom_produit_snapshot,quantite,montant_client_xof").in("sous_commande_id", ids).order("id"));
  const noms = await lireProduits(db, lignes.map((l) => l.produit_id));
  // Les commandes historiques n'ont que le nom du produit : regroupement par nom.
  const palmares = new Map<string, { nom: string; quantite: number; ventes_xof: number }>();
  const ajouter = (nom: string, quantite: number, montant: number) => {
    const p = palmares.get(nom) ?? { nom, quantite: 0, ventes_xof: 0 };
    p.quantite += quantite; p.ventes_xof += montant; palmares.set(nom, p);
  };
  for (const l of lignes) ajouter(String(noms.get(l.produit_id)?.name ?? l.nom_produit_snapshot), nombre(l.quantite), nombre(l.montant_client_xof));
  for (const h of historiques) {
    if (h.statut !== "livree" || !Array.isArray(h.panier)) continue;
    for (const l of h.panier) if (l?.name) ajouter(String(l.name), nombre(l.quantity), nombre(l.price) * nombre(l.quantity));
  }

  return {
    periode: { du: periode.du, au: periode.au },
    ventes: voirVentes ? {
      ...total,
      panier_moyen_xof: total.nb_ventes ? Math.round(total.ventes_xof / total.nb_ventes) : 0,
      par_statut: parStatut,
      par_jour: [...parJour].map(([jour, t]) => ({ jour, ...t })),
      par_boutique: c.boutiques.map((b) => ({ boutique_id: b.id, boutique: b.nom_public, ...parBoutique.get(b.id)! })),
    } : null,
    produits: voirProduits
      ? [...palmares.values()]
        .sort((a, b) => b.quantite - a.quantite || a.nom.localeCompare(b.nom, "fr"))
        .slice(0, NB_PRODUITS)
        .map((p) => ({ nom: p.nom, quantite: p.quantite, ventes_xof: voirVentes ? p.ventes_xof : null }))
      : null,
  };
}));
