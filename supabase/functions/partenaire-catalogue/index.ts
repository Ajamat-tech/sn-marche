// GET /partenaire-catalogue?organisation_id=&boutique_id=&page=&limite= : produits, offres et variantes des boutiques.
import { decouper, lecturePartenaire, lirePage, lireProduits, lireTout, pagination } from "../_shared/partenaire.ts";
import { cleVente, offreDeBase, produitsAVariantes } from "../_shared/variantes.ts";

type Fiche = {
  boutique_id: string;
  produit_id: string;
  propre: boolean;
  offre: Record<string, unknown> | null;
  variantes: Record<string, unknown>[];
};

Deno.serve(lecturePartenaire({ permission: "partenaire.catalogue.voir", module: "module.catalogue" }, async (c) => {
  const { db, boutiqueIds } = c;
  const page = lirePage(c.params);
  const [offres, variantes, propres] = boutiqueIds.length
    ? await Promise.all([
      lireTout(() => db.from("offres_boutique")
        .select("id,boutique_id,produit_id,sku_boutique,prix_xof,prix_promotionnel_xof,gestion_stock,stock_disponible,est_disponible,statut,mis_en_avant,couleur,couleur_hex,taille,image_variante,updated_at")
        .in("boutique_id", boutiqueIds).in("statut", ["active", "brouillon", "suspendue"]).order("id")),
      lireTout(() => db.from("product_variants")
        .select("id,boutique_id,produit_id,sku,options,price_fcfa,promo_price_fcfa,stock,image_url,est_disponible,updated_at")
        .in("boutique_id", boutiqueIds).eq("actif", true).order("id")),
      lireTout(() => db.from("produits").select("id,boutique_proprietaire_id").in("boutique_proprietaire_id", boutiqueIds).eq("actif", true).order("id")),
    ])
    : [[], [], []];

  const fiches = new Map<string, Fiche>();
  const fiche = (boutiqueId: string, produitId: string): Fiche => {
    const cle = `${boutiqueId}|${produitId}`;
    let f = fiches.get(cle);
    if (!f) fiches.set(cle, f = { boutique_id: boutiqueId, produit_id: produitId, propre: false, offre: null, variantes: [] });
    return f;
  };
  for (const p of propres) fiche(p.boutique_proprietaire_id, p.id).propre = true;
  const aVariantes = produitsAVariantes(offres, variantes);
  for (const o of offres) {
    const f = fiche(o.boutique_id, o.produit_id);
    const commun = {
      offre_id: o.id, sku: o.sku_boutique, prix_xof: o.prix_xof, prix_promotionnel_xof: o.prix_promotionnel_xof ?? null,
      stock: o.gestion_stock ? o.stock_disponible ?? 0 : null, est_disponible: o.est_disponible, statut: o.statut, maj: o.updated_at ?? null,
    };
    if (!offreDeBase(o)) {
      f.variantes.push({ ...commun, options: { ...(o.couleur ? { couleur: o.couleur } : {}), ...(o.taille ? { taille: o.taille } : {}) }, couleur_hex: o.couleur_hex ?? null, image: o.image_variante ?? null });
    } else f.offre ??= { ...commun, ...(aVariantes.has(cleVente(o)) ? { stock: null } : {}), mis_en_avant: o.mis_en_avant === true };
  }
  for (const v of variantes) {
    fiche(v.boutique_id, v.produit_id).variantes.push({
      variante_id: v.id, sku: v.sku, prix_xof: v.price_fcfa, prix_promotionnel_xof: v.promo_price_fcfa ?? null,
      stock: v.stock ?? null, est_disponible: v.est_disponible, statut: "active", maj: v.updated_at ?? null,
      options: v.options ?? {}, couleur_hex: null, image: v.image_url ?? null,
    });
  }

  const produits = await lireProduits(db, [...fiches.values()].map((f) => f.produit_id));
  const liste = [...fiches.values()].flatMap((f) => {
    const p = produits.get(f.produit_id);
    if (!p || p.actif !== true) return []; // produit archivé
    const ventes = [...(f.offre ? [f.offre] : []), ...f.variantes];
    const actives = ventes.filter((v) => v.statut === "active");
    const stockees = aVariantes.has(cleVente(f)) ? actives.filter((v) => v !== f.offre) : actives;
    return [{
      ...f, boutique: c.nomBoutique(f.boutique_id), nom: p.name, categorie: p.category, image: p.img,
      en_vente: actives.length > 0,
      disponible: stockees.some((v) => v.est_disponible === true && (v.stock === null || Number(v.stock) > 0)),
      en_promotion: actives.some((v) => v.prix_promotionnel_xof !== null),
    }];
  }).sort((a, b) => String(a.nom).localeCompare(String(b.nom), "fr") || a.boutique_id.localeCompare(b.boutique_id) || a.produit_id.localeCompare(b.produit_id));

  const parCategorie = new Map<string, number>();
  for (const p of liste) parCategorie.set(p.categorie, (parCategorie.get(p.categorie) ?? 0) + 1);
  return {
    resume: {
      nb_produits: liste.length,
      nb_en_vente: liste.filter((p) => p.en_vente).length,
      nb_indisponibles: liste.filter((p) => p.en_vente && !p.disponible).length,
      nb_en_promotion: liste.filter((p) => p.en_promotion).length,
      nb_variantes: liste.reduce((n, p) => n + p.variantes.length, 0),
      par_categorie: [...parCategorie].map(([categorie, nb]) => ({ categorie, nb })).sort((a, b) => b.nb - a.nb || a.categorie.localeCompare(b.categorie)),
    },
    pagination: pagination(page, liste.length),
    produits: decouper(liste, page),
  };
}));
