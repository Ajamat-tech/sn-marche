// Chargement groupé des informations utiles à une course (sous-commande, client, boutique, articles, paiement).
// Sans dépendance Deno : le client Supabase est injecté.

// deno-lint-ignore no-explicit-any
export type CourseDetail = {
  // deno-lint-ignore no-explicit-any
  sous_commande: any;
  // deno-lint-ignore no-explicit-any
  parent: any | null;
  // deno-lint-ignore no-explicit-any
  boutique: any | null;
  // deno-lint-ignore no-explicit-any
  lignes: any[];
  // deno-lint-ignore no-explicit-any
  paiement: any | null;
  nb_articles: number;
};

// deno-lint-ignore no-explicit-any
export async function detailsCourses(db: any, ids: string[]): Promise<CourseDetail[]> {
  const uniques = [...new Set(ids.filter(Boolean))];
  if (!uniques.length) return [];

  const { data: scs } = await db.from("sous_commandes").select("*").in("id", uniques);
  if (!scs?.length) return [];

  const parentIds = [...new Set(scs.map((s: any) => s.commande_principale_id).filter(Boolean))];
  const boutiqueIds = [...new Set(scs.map((s: any) => s.boutique_id).filter(Boolean))];

  const [parents, boutiques, lignes, paiements] = await Promise.all([
    parentIds.length ? db.from("commandes_principales").select("*").in("id", parentIds) : { data: [] },
    boutiqueIds.length ? db.from("boutiques").select("id,slug,nom_public,quartier").in("id", boutiqueIds) : { data: [] },
    db.from("sous_commande_lignes").select("*").in("sous_commande_id", uniques),
    db.from("paiements").select("*").in("sous_commande_id", uniques).order("created_at", { ascending: false }).limit(2000),
  ]);

  const parentMap = new Map((parents?.data ?? []).map((x: any) => [x.id, x]));
  const boutiqueMap = new Map((boutiques?.data ?? []).map((x: any) => [x.id, x]));
  const paiementMap = new Map<string, any>();
  for (const p of paiements?.data ?? []) if (!paiementMap.has(p.sous_commande_id)) paiementMap.set(p.sous_commande_id, p);

  return scs.map((sc: any) => {
    const articles = (lignes?.data ?? []).filter((x: any) => x.sous_commande_id === sc.id);
    return {
      sous_commande: sc,
      parent: parentMap.get(sc.commande_principale_id) ?? null,
      boutique: boutiqueMap.get(sc.boutique_id) ?? null,
      lignes: articles,
      paiement: paiementMap.get(sc.id) ?? null,
      nb_articles: articles.reduce((n: number, x: any) => n + Number(x.quantite ?? 0), 0),
    };
  });
}
