import { statutAffiche, statutCommande } from "./statuts.ts";

// deno-lint-ignore no-explicit-any
export async function historiqueClient(db: any, userId: string, limite = 20) {
  const { data: parents } = await db.from("commandes_principales")
    .select("id,reference,created_at,total_commande_xof")
    .eq("client_user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limite);
  const liste = parents ?? [];
  const ids = liste.map((p) => p.id);
  // deno-lint-ignore no-explicit-any
  let sous: any[] = [], lignes: any[] = [], boutiques: any[] = [];
  if (ids.length) {
    const { data: scs } = await db.from("sous_commandes")
      .select("id,reference,commande_principale_id,boutique_id,statut,paiement_statut,total_a_payer_xof")
      .in("commande_principale_id", ids);
    sous = scs ?? [];
    const scIds = sous.map((s) => s.id);
    const bIds = [...new Set(sous.map((s) => s.boutique_id))];
    if (scIds.length) {
      const { data: ls } = await db.from("sous_commande_lignes")
        .select("sous_commande_id,nom_produit_snapshot,quantite,prix_unitaire_xof")
        .in("sous_commande_id", scIds);
      lignes = ls ?? [];
    }
    if (bIds.length) {
      const { data: bs } = await db.from("boutiques").select("id,nom_public").in("id", bIds);
      boutiques = bs ?? [];
    }
  }
  const nomsBoutiques = new Map(boutiques.map((b) => [b.id, b.nom_public]));
  const lignesParSc = new Map();
  for (const l of lignes) {
    const arr = lignesParSc.get(l.sous_commande_id) ?? [];
    arr.push({ nom: l.nom_produit_snapshot, quantite: l.quantite, prix: l.prix_unitaire_xof });
    lignesParSc.set(l.sous_commande_id, arr);
  }
  const scParParent = new Map();
  for (const sc of sous) {
    const arr = scParParent.get(sc.commande_principale_id) ?? [];
    arr.push(sc);
    scParParent.set(sc.commande_principale_id, arr);
  }
  return liste.map((p) => {
    const scs = scParParent.get(p.id) ?? [];
    return {
      reference: p.reference,
      date: p.created_at,
      total: p.total_commande_xof,
      statut: statutCommande(scs.map((s) => s.statut)),
      sous_commandes: scs.map((sc) => ({
        reference: sc.reference,
        boutique: nomsBoutiques.get(sc.boutique_id) ?? "",
        statut: statutAffiche(sc.statut),
        paiement_statut: sc.paiement_statut,
        total: sc.total_a_payer_xof,
        articles: lignesParSc.get(sc.id) ?? [],
      })),
    };
  });
}
