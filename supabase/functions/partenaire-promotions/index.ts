// GET /partenaire-promotions?organisation_id=&boutique_id=&page=&limite= : prix promotionnels en vigueur.
// Aucune table de promotions (nom, période, conditions) : seuls les prix promotionnels des offres et variantes existent.
import { decouper, lecturePartenaire, lirePage, lireProduits, lireTout, nombre, pagination } from "../_shared/partenaire.ts";

Deno.serve(lecturePartenaire({ permission: "partenaire.promotions.voir", module: "module.promotions" }, async (c) => {
  const { db, boutiqueIds } = c;
  const page = lirePage(c.params);
  const [offres, variantes] = boutiqueIds.length
    ? await Promise.all([
      lireTout(() => db.from("offres_boutique").select("id,boutique_id,produit_id,sku_boutique,prix_xof,prix_promotionnel_xof,couleur,taille")
        .in("boutique_id", boutiqueIds).eq("statut", "active").gte("prix_promotionnel_xof", 1).order("id")),
      lireTout(() => db.from("product_variants").select("id,boutique_id,produit_id,sku,options,price_fcfa,promo_price_fcfa")
        .in("boutique_id", boutiqueIds).eq("actif", true).gte("promo_price_fcfa", 1).order("id")),
    ])
    : [[], []];
  const produits = await lireProduits(db, [...offres, ...variantes].map((x) => x.produit_id));

  const liste = [
    ...offres.map((o) => ({ ligne: o, sku: o.sku_boutique, options: [o.couleur, o.taille].filter(Boolean).join(", "), prix: nombre(o.prix_xof), promo: nombre(o.prix_promotionnel_xof) })),
    ...variantes.map((v) => ({ ligne: v, sku: v.sku, options: Object.values(v.options ?? {}).join(", "), prix: nombre(v.price_fcfa), promo: nombre(v.promo_price_fcfa) })),
  ].flatMap(({ ligne, sku, options, prix, promo }) => {
    const p = produits.get(ligne.produit_id);
    if (!p || p.actif !== true) return []; // produit archivé
    return [{
      id: ligne.id, produit_id: ligne.produit_id, nom: String(p.name), categorie: p.category, image: p.img, options: options || null, sku,
      boutique_id: ligne.boutique_id, boutique: c.nomBoutique(ligne.boutique_id),
      prix_xof: prix, prix_promotionnel_xof: promo, remise_pct: prix > 0 ? Math.round((1 - promo / prix) * 100) : 0,
    }];
  }).sort((a, b) => a.nom.localeCompare(b.nom, "fr") || String(a.sku).localeCompare(String(b.sku)) || String(a.id).localeCompare(String(b.id)));

  return {
    campagnes_disponibles: false,
    resume: {
      nb_prix_promotionnels: liste.length, nb_produits: new Set(liste.map((x) => `${x.boutique_id}|${x.produit_id}`)).size,
      remise_max_pct: liste.reduce((n, x) => Math.max(n, x.remise_pct), 0),
    },
    pagination: pagination(page, liste.length),
    promotions: decouper(liste, page),
  };
}));
