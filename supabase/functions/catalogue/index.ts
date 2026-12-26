// GET /catalogue : produits, packs et frais de livraison (public, lecture seule).
import { notesBoutiques } from "../_shared/avis.ts";
import { json, preflight } from "../_shared/auth.ts";
import { boutiqueOuverte, getDb, lireParametres, messageFermeture } from "../_shared/db.ts";
import { boutiqueOuverteMaintenant, creneauJour, planningBoutique } from "../_shared/horaires.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);

  const db = getDb();
  const url = new URL(req.url, "http://localhost");
  if (url.searchParams.has("boutique")) {
    return json({ error: "Paramètre « boutique » non autorisé ; utilisez « b=<slug> »", code: "parametre_invalide" }, 400);
  }
  const slugBrut = url.searchParams.get("b");
  const slug = slugBrut === null ? null : slugBrut.trim().toLowerCase();
  if (slug !== null && !/^[a-z0-9-]{2,60}$/.test(slug)) {
    return json({ error: "Slug de boutique invalide", code: "slug_invalide" }, 400);
  }

  const [produits, boutiques, offres, ventes, variantesNouvelles, qrOrange] = await Promise.all([
    db.from("produits").select("*").eq("actif", true).order("sort", { ascending: true }),
    db.from("boutiques")
      .select("id,slug,nom_public,logo_path,banniere_path,categories,quartier,whatsapp,wave_link,om_numero,statut,est_boutique_proprietaire,accepte_commandes,ouverte,message_fermeture,horaire_debut,horaire_fin,jours_fermes,horaires_semaine,modes_livraison,frais_zone_a,frais_zone_b,ordre")
      .eq("statut", "active").order("ordre", { ascending: true }),
    db.from("offres_boutique")
      .select("id,boutique_id,produit_id,prix_xof,prix_promotionnel_xof,gestion_stock,stock_disponible,est_disponible,statut,mis_en_avant,couleur,couleur_hex,taille,image_variante")
      .eq("statut", "active"),
    db.from("ventes_produits_30j").select("boutique_id,produit_id,quantite"),
    db.from("product_variants")
      .select("id,produit_id,boutique_id,sku,options,price_fcfa,promo_price_fcfa,stock,image_url,est_disponible")
      .eq("actif", true),
    db.from("boutiques").select("id,om_qr_path").eq("statut", "active"),
  ]);

  const erreur = produits.error ?? boutiques.error ?? offres.error ?? ventes.error ?? variantesNouvelles.error;
  if (erreur) {
    console.error("Catalogue :", erreur.message);
    return json({ error: "Erreur serveur" }, 500);
  }

  // Lu à part : si la colonne manque encore, le QR code est masqué mais le catalogue reste servi.
  if (qrOrange.error) console.error("QR Orange Money :", qrOrange.error.message);
  // deno-lint-ignore no-explicit-any
  const qrParBoutique = new Map(((qrOrange.data ?? []) as any[]).map((b) => [b.id, b.om_qr_path ?? null]));

  // deno-lint-ignore no-explicit-any
  const boutiquesActives = (boutiques.data ?? []) as any[];
  const selection = slug === null ? null : boutiquesActives.find((b) => b.slug === slug) ?? null;
  if (slug !== null && !selection) {
    return json({ error: "Boutique introuvable", code: "boutique_introuvable" }, 404);
  }
  // deno-lint-ignore no-explicit-any
  const boutiquesVisibles = (selection ? [selection] : boutiquesActives) as any[];
  const idsVisibles = new Set(boutiquesVisibles.map((b) => String(b.id).toLowerCase()));
  // Une offre ne doit jamais être visible si sa boutique n'est plus active.
  // deno-lint-ignore no-explicit-any
  const offresVisibles = ((offres.data ?? []) as any[]).filter((o) => idsVisibles.has(String(o.boutique_id).toLowerCase()));

  // Variantes du catalogue vendeur persistant (source de verite pour le stock et le prix).
  // deno-lint-ignore no-explicit-any
  const variantesNouvellesVisibles = ((variantesNouvelles.data ?? []) as any[])
    .filter((v) => idsVisibles.has(String(v.boutique_id).toLowerCase()));
  // deno-lint-ignore no-explicit-any
  const variantesNouvellesParProduit = new Map<string, any[]>();
  for (const v of variantesNouvellesVisibles) {
    const stock = v.stock === null || v.stock === undefined ? null : Number(v.stock);
    const liste = variantesNouvellesParProduit.get(v.produit_id) ?? [];
    liste.push({
      id: v.id, boutique_id: v.boutique_id, sku: v.sku, options: v.options ?? {},
      price_fcfa: Number(v.price_fcfa), promo_price_fcfa: v.promo_price_fcfa === null ? null : Number(v.promo_price_fcfa),
      stock, image_url: v.image_url ?? null, est_disponible: v.est_disponible,
      epuise: v.est_disponible !== true || (stock !== null && stock <= 0),
    });
    variantesNouvellesParProduit.set(v.produit_id, liste);
  }

  const notes = await notesBoutiques(db);
  const par = await lireParametres(db);
  const frais = { A: par.frais_zone_a, B: par.frais_zone_b };
  const boutique = {
    ouvert_maintenant: boutiqueOuverte(par), message: boutiqueOuverte(par) ? "" : messageFermeture(par),
    debut: par.horaire_debut, fin: par.horaire_fin, jours_fermes: par.jours_fermes,
  };

  // Ventes livrées sur 30 jours par boutique et produit (pastille « Populaire »).
  const ventesParOffre = new Map<string, number>();
  // deno-lint-ignore no-explicit-any
  for (const v of (ventes.data ?? []) as any[]) ventesParOffre.set(`${String(v.boutique_id).toLowerCase()}:${v.produit_id}`, Number(v.quantite) || 0);

  // deno-lint-ignore no-explicit-any
  const offresParProduit = new Map<string, any[]>();
  // deno-lint-ignore no-explicit-any
  const toutesParProduit = new Map<string, any[]>();
  // Variantes (couleur / taille) : offres portant une couleur ou une taille. Elles ne sont jamais mêlées aux offres de base.
  // deno-lint-ignore no-explicit-any
  const variantesParProduit = new Map<string, any[]>();
  for (const o of offresVisibles) {
    if (o.couleur || o.taille) {
      const stock = o.gestion_stock === true ? Number(o.stock_disponible ?? 0) : null;
      const liste = variantesParProduit.get(o.produit_id) ?? [];
      liste.push({
        boutique_id: o.boutique_id, offre_id: o.id,
        couleur: o.couleur ?? null, couleur_hex: o.couleur_hex ?? null, taille: o.taille ?? null, image: o.image_variante ?? null,
        prix: Number(o.prix_promotionnel_xof ?? o.prix_xof), prix_xof: o.prix_xof, prix_promotionnel_xof: o.prix_promotionnel_xof,
        gestion_stock: o.gestion_stock, stock_disponible: stock, est_disponible: o.est_disponible,
        epuise: o.est_disponible !== true || (stock !== null && stock <= 0),
      });
      variantesParProduit.set(o.produit_id, liste);
      continue;
    }
    const offre = {
      boutique_id: o.boutique_id,
      offre_id: o.id,
      prix: Number(o.prix_promotionnel_xof ?? o.prix_xof),
      prix_xof: o.prix_xof,
      prix_promotionnel_xof: o.prix_promotionnel_xof,
      gestion_stock: o.gestion_stock,
      stock_disponible: o.stock_disponible,
      est_disponible: o.est_disponible,
      statut: o.statut,
      mis_en_avant: o.mis_en_avant === true,
      ventes_30j: ventesParOffre.get(`${String(o.boutique_id).toLowerCase()}:${o.produit_id}`) ?? 0,
    };
    const toutes = toutesParProduit.get(o.produit_id) ?? [];
    toutes.push(offre);
    toutesParProduit.set(o.produit_id, toutes);

    if (o.est_disponible !== true) continue;
    if (o.gestion_stock === true && Number(o.stock_disponible ?? 0) <= 0) continue;
    const liste = offresParProduit.get(o.produit_id) ?? [];
    liste.push(offre);
    offresParProduit.set(o.produit_id, liste);
  }

  // deno-lint-ignore no-explicit-any
  const produitsVisibles = ((produits.data ?? []) as any[]).filter((p) => {
    const aOffre = (toutesParProduit.get(p.id)?.length ?? 0) > 0 ||
      (variantesNouvellesParProduit.get(p.id)?.length ?? 0) > 0;
    return slug === null ? (p.boutique_proprietaire_id == null || aOffre) : aOffre;
  });

  // deno-lint-ignore no-explicit-any
  return json({
    frais,
    boutique,
    boutiques: boutiquesVisibles.map((b: any) => {
      const planning = planningBoutique(b);
      const jour = creneauJour(planning, new Date().getUTCDay());
      const note = notes.get(String(b.id).toLowerCase());
      return {
        id: b.id,
        slug: b.slug,
        nom_public: b.nom_public,
        logo_path: b.logo_path,
        banniere_path: b.banniere_path,
        categories: Array.isArray(b.categories) ? b.categories : [],
        quartier: b.quartier,
        whatsapp: b.whatsapp,
        wave_link: b.wave_link,
        om_numero: b.om_numero,
        om_qr: qrParBoutique.get(b.id) ?? null,
        statut: b.statut,
        est_boutique_proprietaire: b.est_boutique_proprietaire,
        accepte_commandes: b.accepte_commandes,
        ouverte: b.ouverte,
        ouvert_maintenant: boutiqueOuverteMaintenant(b),
        message_fermeture: b.message_fermeture,
        horaires_semaine: planning,
        horaire_debut: jour.debut,
        horaire_fin: jour.fin,
        jours_fermes: planning.filter((h) => h.ferme).map((h) => h.jour),
        modes_livraison: b.modes_livraison,
        frais: { A: b.frais_zone_a, B: b.frais_zone_b },
        note_moyenne: note?.moyenne ?? null,
        nb_avis: note?.nb_avis ?? 0,
      };
    }),
    produits: produitsVisibles.map((p: any) => {
      const liste = offresParProduit.get(p.id) ?? [];
      return {
        id: p.id, name: p.name, price: p.price, category: p.category, img: p.img,
        kind: p.kind, contenu: p.contenu, disponible: p.disponible,
        public_cible: p.public_cible ?? null, description: p.description ?? null, cree_le: p.cree_le ?? null,
        image_url: p.img ?? null, brand: p.brand ?? null, rayon: p.rayon ?? null,
        shop_collection: p.shop_collection ?? null, tags: Array.isArray(p.tags) ? p.tags : [],
        badges: Array.isArray(p.badges) ? p.badges : [], option_axes: Array.isArray(p.option_axes) ? p.option_axes : [],
        has_variants: p.has_variants === true, made_in_senegal: p.made_in_senegal === true,
        terroir: p.terroir === true, featured: p.featured === true,
        variantes_produit: variantesNouvellesParProduit.get(p.id) ?? [],
        offre_id: liste[0]?.offre_id ?? null,
        boutique_id: liste[0]?.boutique_id ?? null,
        offres: liste,
        offres_toutes: toutesParProduit.get(p.id) ?? [],
        variantes: variantesParProduit.get(p.id) ?? [],
      };
    }),
  }, 200, "public, max-age=15, stale-while-revalidate=60");
});
