// Statuts marketplace partagés entre le suivi public et l'espace client.
/** Statut marketplace d'une sous-commande -> statut de suivi client. */
export function statutAffiche(statut: string): string {
  if (statut === "livree") return "livree";
  if (statut === "en_livraison") return "livraison";
  if (["annulee", "refusee", "echec"].includes(statut)) return "annulee";
  if (["acceptee", "preparation", "prete"].includes(statut)) return "preparation";
  return "nouvelle";
}

/** Statut agrégé d'une commande principale marketplace. */
export function statutCommande(statuts: string[]): string {
  if (statuts.length === 0) return "nouvelle";
  if (statuts.some((s) => s === "en_livraison")) return "livraison";
  if (statuts.every((s) => s === "livree")) return "livree";
  if (statuts.some((s) => ["acceptee", "preparation", "prete"].includes(s))) return "preparation";
  if (statuts.every((s) => ["annulee", "refusee", "echec"].includes(s))) return "annulee";
  if (statuts.some((s) => s === "livree")) return "livree";
  return "nouvelle";
}
