// GET /partenaire-stock?organisation_id=&boutique_id=&etat=&seuil=&page=&limite= : état du stock et 50 derniers mouvements.
import { decouper, lecturePartenaire, lireEntier, lirePage, lireParIds, lireProduits, lireTout, pagination, parametreInvalide, plusRecent } from "../_shared/partenaire.ts";
import { cleVente, offreDeBase, produitsAVariantes } from "../_shared/variantes.ts";

const NB_MOUVEMENTS = 50;
// Du plus urgent au moins urgent.
const ETATS = ["rupture", "indisponible", "faible", "disponible", "non_suivi"];

function etat(disponible: boolean, stock: number | null, seuil: number): string {
  if (stock !== null && stock <= 0) return "rupture";
  if (!disponible) return "indisponible";
  if (stock === null) return "non_suivi";
  return stock <= seuil ? "faible" : "disponible";
}

Deno.serve(lecturePartenaire({ permission: "partenaire.stock.voir", module: "module.stock" }, async (c) => {
  const { db, boutiqueIds } = c;
  const page = lirePage(c.params);
  const seuil = lireEntier(c.params, "seuil", 5, 0, 100_000);
  const filtre = c.params.get("etat") || null;
  if (filtre && !ETATS.includes(filtre)) throw parametreInvalide("etat");

  // Offres et variantes archivées comprises : leurs mouvements passés restent visibles.
  const [offres, variantes] = boutiqueIds.length
    ? await Promise.all([
      lireTout(() => db.from("offres_boutique")
        .select("id,boutique_id,produit_id,sku_boutique,gestion_stock,stock_disponible,est_disponible,statut,couleur,taille,updated_at")
        .in("boutique_id", boutiqueIds).order("id")),
      lireTout(() => db.from("product_variants")
        .select("id,boutique_id,produit_id,sku,options,stock,est_disponible,actif,updated_at")
        .in("boutique_id", boutiqueIds).order("id")),
    ])
    : [[], []];

  const produits = await lireProduits(db, [...offres, ...variantes].map((x) => x.produit_id));
  const aVariantes = produitsAVariantes(offres, variantes.filter((v) => v.actif === true));
  const articles = [
    ...offres.map((o) => ({
      ligne: o, cle: { offre_id: o.id }, sku: o.sku_boutique, options: [o.couleur, o.taille].filter(Boolean).join(", "),
      stock: o.gestion_stock === true ? Number(o.stock_disponible ?? 0) : null,
      enVente: o.statut === "active" && !(offreDeBase(o) && aVariantes.has(cleVente(o))),
    })),
    ...variantes.map((v) => ({
      ligne: v, cle: { variante_id: v.id }, sku: v.sku, options: Object.values(v.options ?? {}).join(", "),
      stock: v.stock === null || v.stock === undefined ? null : Number(v.stock), enVente: v.actif === true,
    })),
  ].map((a) => ({
    enVente: a.enVente && produits.get(a.ligne.produit_id)?.actif === true,
    id: a.ligne.id as string,
    article: {
      ...a.cle, boutique_id: a.ligne.boutique_id as string, boutique: c.nomBoutique(a.ligne.boutique_id),
      produit_id: a.ligne.produit_id as string, nom: String(produits.get(a.ligne.produit_id)?.name ?? a.ligne.produit_id),
      options: a.options || null, sku: a.sku, stock: a.stock,
      etat: etat(a.ligne.est_disponible === true, a.stock, seuil), maj: a.ligne.updated_at ?? null,
    },
  }));

  const enVente = articles.filter((a) => a.enVente).map((a) => a.article);
  const parEtat = Object.fromEntries(ETATS.map((e) => [e, enVente.filter((a) => a.etat === e).length]));
  const liste = enVente.filter((a) => !filtre || a.etat === filtre)
    .sort((a, b) => ETATS.indexOf(a.etat) - ETATS.indexOf(b.etat) || a.nom.localeCompare(b.nom, "fr") || String(a.sku).localeCompare(String(b.sku)));

  const parId = new Map(articles.map((a) => [a.id, a.article]));
  const mouvementsDe = (colonne: string, ids: string[]) => lireParIds(ids, (lot) => db.from("stocks_mouvements")
    .select("id,offre_id,variante_id,type_mouvement,variation,stock_avant,stock_apres,motif,created_at")
    .in(colonne, lot).order("created_at", { ascending: false }).order("id", { ascending: false }), NB_MOUVEMENTS);
  const mouvements = (await Promise.all([
    mouvementsDe("offre_id", offres.map((o) => o.id)),
    mouvementsDe("variante_id", variantes.map((v) => v.id)),
  ])).flat().sort((a, b) => plusRecent(a.created_at, b.created_at)).slice(0, NB_MOUVEMENTS);

  return {
    seuil,
    resume: { nb_articles: enVente.length, par_etat: parEtat },
    pagination: pagination(page, liste.length),
    articles: decouper(liste, page),
    mouvements: mouvements.map((m) => {
      const a = parId.get(m.offre_id ?? m.variante_id);
      return {
        id: m.id, date: m.created_at, type: m.type_mouvement, variation: m.variation, stock_avant: m.stock_avant, stock_apres: m.stock_apres,
        motif: m.motif ?? null, boutique: a?.boutique ?? null, produit_id: a?.produit_id ?? null, nom: a?.nom ?? null, options: a?.options ?? null, sku: a?.sku ?? null,
      };
    }),
  };
}));
