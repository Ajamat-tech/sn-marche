// Règle de stock (décision D5) : sans variante, le stock est celui de l'offre ; avec variantes, celui de chaque variante.
// Une variante est une offre active portant une couleur ou une taille, ou une ligne active de product_variants.
type LigneVente = Record<string, unknown>;

/** Un même produit peut être vendu par plusieurs boutiques : la règle s'applique par boutique. */
export const cleVente = (x: LigneVente): string => `${x.boutique_id}|${x.produit_id}`;
export const offreDeBase = (o: LigneVente): boolean => !o.couleur && !o.taille;
export const produitsAVariantes = (offres: LigneVente[], variantes: LigneVente[]): Set<string> =>
  new Set([...offres.filter((o) => o.statut === "active" && !offreDeBase(o)), ...variantes].map(cleVente));
