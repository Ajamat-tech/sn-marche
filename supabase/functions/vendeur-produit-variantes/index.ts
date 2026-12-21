// POST /vendeur-produit-variantes : persiste un produit du catalogue vendeur et ses variantes SKU.
//   { action?: "enregistrer"|"supprimer", id?, boutique_id?, name, category, ..., has_variants, variants[] }
import { env, json, preflight, verifyActeur } from "../_shared/auth.ts";
import { boutiqueParDefaut, getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { exiger } from "../_shared/permissions.ts";
import { imageAutorisee, slug } from "../_shared/produits.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CATEGORIES = new Set(["mode", "tech", "beaute", "electromenager", "alimentation", "maison", "bebe", "sante", "sports", "bricolage"]);
const MAX_VARIANTES = 120;
const MAX_AXES = 8;
const txt = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const entier = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isInteger(n) ? n : null;
};
const bool = (v: unknown): boolean => v === true;

// deno-lint-ignore no-explicit-any
function texteListe(v: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.map((x) => txt(x, maxLen)).filter(Boolean))].slice(0, maxItems);
}

// deno-lint-ignore no-explicit-any
async function resoudreBoutique(db: any, acteur: any, demande: unknown): Promise<string | null> {
  if (acteur.role === "admin") {
    const d = txt(demande, 36);
    if (d && UUID.test(d)) return d;
    if (acteur.boutique_id) return acteur.boutique_id;
    return await boutiqueParDefaut(db);
  }
  return acteur.boutique_id ?? await boutiqueParDefaut(db);
}

function cleOptions(options: Record<string, string>): string {
  return Object.keys(options).sort().map((k) => `${k}=${options[k]}`).join("|");
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  const db = getDb();
  const acteur = await verifyActeur(req, ["staff", "admin"], db, { equipe: true });
  if (!acteur) return json({ error: "Non autorisé" }, 401);
  const refus = await exiger(db, acteur, "catalogue.modifier", true);
  if (refus) return refus;

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }
  if (!b || typeof b !== "object" || Array.isArray(b)) return json({ error: "JSON invalide" }, 400);

  const boutiqueId = await resoudreBoutique(db, acteur, b.boutique_id);
  if (!boutiqueId || !UUID.test(boutiqueId)) return json({ error: "Aucune boutique associée" }, 409);
  const { data: boutique } = await db.from("boutiques").select("id,slug,statut").eq("id", boutiqueId).maybeSingle();
  if (!boutique?.slug) return json({ error: "Boutique introuvable" }, 404);

  const action = txt(b.action, 20) || (b.id ? "enregistrer" : "enregistrer");
  if (!["enregistrer", "supprimer"].includes(action)) return json({ error: "Action invalide" }, 400);
  const supabaseUrl = env("SUPABASE_URL");

  if (action === "supprimer") {
    const id = txt(b.id, 60);
    if (!/^[a-z0-9-]{2,120}$/.test(id)) return json({ error: "Produit invalide" }, 400);
    const { data: existant } = await db.from("produits").select("*").eq("id", id).maybeSingle();
    if (!existant || existant.boutique_proprietaire_id !== boutiqueId) {
      return json({ error: "Produit introuvable pour cette boutique" }, 404);
    }
    const maintenant = new Date().toISOString();
    const { data: vars } = await db.from("product_variants").select("id").eq("produit_id", id).eq("boutique_id", boutiqueId);
    for (const v of vars ?? []) {
      await db.from("product_variants").update({ actif: false, est_disponible: false, updated_at: maintenant }).eq("id", v.id);
    }
    await db.from("offres_boutique").update({ statut: "archivee", updated_at: maintenant })
      .eq("boutique_id", boutiqueId).eq("produit_id", id);
    const { error } = await db.from("produits").update({ actif: false, disponible: false, updated_at: maintenant }).eq("id", id);
    if (error) { console.error("Suppression produit :", error.message); return json({ error: "Erreur serveur" }, 500); }
    await journaliser(db, acteur, "produit.archive", "produit", id, { actif: true }, { actif: false }, boutiqueId);
    return json({ ok: true, id });
  }

  // ----- Validation du produit -----
  const name = txt(b.name, 80);
  if (name.length < 2) return json({ error: "Nom du produit obligatoire" }, 400);
  const category = slug(txt(b.category, 30));
  if (!CATEGORIES.has(category)) return json({ error: "Catégorie invalide" }, 400);
  const brand = txt(b.brand, 60);
  const description = txt(b.description, 500);
  const rayon = txt(b.rayon, 60);
  const shopCollection = txt(b.shop_collection, 60);
  const tags = texteListe(b.tags, 20, 30);
  const imageProduit = txt(b.image_url || b.img, 500) || "images/placeholder.png";
  if (!imageAutorisee(imageProduit, supabaseUrl, boutique.slug)) return json({ error: "Image de produit invalide" }, 400);

  const hasVariants = bool(b.has_variants);

  // ----- Validation des axes -----
  // deno-lint-ignore no-explicit-any
  const axes: any[] = [];
  const valeursParAxe = new Map<string, Map<string, any>>();
  const brutesAxes = Array.isArray(b.option_axes) ? b.option_axes : [];
  if (hasVariants) {
    if (brutesAxes.length < 1 || brutesAxes.length > MAX_AXES) return json({ error: "Axes de variantes invalides" }, 400);
    const idsAxes = new Set<string>();
    for (const brute of brutesAxes) {
      const id = slug(txt(brute?.id, 30));
      if (!id || idsAxes.has(id)) return json({ error: "Axe de variante invalide" }, 400);
      idsAxes.add(id);
      const libelle = txt(brute?.libelle, 40) || id;
      const valeurs: any[] = [];
      const map = new Map<string, any>();
      const vues = new Set<string>();
      for (const vb of Array.isArray(brute?.valeurs) ? brute.valeurs : []) {
        const vid = slug(txt(vb?.id, 40)) || slug(txt(vb?.libelle, 40));
        if (!vid || vues.has(vid)) return json({ error: "Valeur de variante invalide" }, 400);
        vues.add(vid);
        const item: Record<string, unknown> = { id: vid, libelle: txt(vb?.libelle, 40) || vid };
        if (id === "couleur") {
          item.hex = /^#[0-9a-fA-F]{6}$/.test(String(vb?.hex || "")) ? vb.hex : "#d97706";
          const img = txt(vb?.image_url, 500);
          if (img) {
            if (!imageAutorisee(img, supabaseUrl, boutique.slug)) return json({ error: "Image de couleur invalide" }, 400);
            item.image_url = img;
          }
        }
        if (vb?.valeur !== undefined) item.valeur = Number(vb.valeur);
        if (vb?.unite !== undefined) item.unite = txt(vb.unite, 10);
        valeurs.push(item);
        map.set(vid, item);
      }
      if (!valeurs.length) return json({ error: "Chaque axe doit avoir au moins une valeur" }, 400);
      axes.push({ id, libelle, valeurs });
      valeursParAxe.set(id, map);
    }
  }

  // ----- Validation des variantes -----
  // deno-lint-ignore no-explicit-any
  const variantesBrutes: any[] = Array.isArray(b.variants) ? b.variants : [];
  // deno-lint-ignore no-explicit-any
  const variantesValides: any[] = [];
  const combinaisonsVues = new Set<string>();

  if (hasVariants) {
    if (!variantesBrutes.length || variantesBrutes.length > MAX_VARIANTES) {
      return json({ error: `Le produit doit avoir entre 1 et ${MAX_VARIANTES} variantes` }, 400);
    }
    for (const vb of variantesBrutes) {
      const options: Record<string, string> = {};
      const brutes = vb?.options && typeof vb.options === "object" && !Array.isArray(vb.options) ? vb.options : {};
      for (const axe of axes) {
        const val = slug(txt(brutes[axe.id], 40));
        if (!val || !valeursParAxe.get(axe.id)?.has(val)) {
          return json({ error: `Option manquante ou invalide pour l'axe « ${axe.libelle} »` }, 400);
        }
        options[axe.id] = val;
      }
      const cle = cleOptions(options);
      if (combinaisonsVues.has(cle)) return json({ error: "Combinaison de variantes en double" }, 400);
      combinaisonsVues.add(cle);
      const price = entier(vb?.price_fcfa ?? vb?.price);
      if (price === null || price < 1 || price > 1_000_000) return json({ error: "Prix de variante invalide" }, 400);
      const promo = entier(vb?.promo_price_fcfa);
      if (promo !== null && (promo < 1 || promo >= price)) return json({ error: "Prix promotionnel de variante invalide" }, 400);
      const stock = entier(vb?.stock);
      if (stock !== null && (stock < 0 || stock > 100_000)) return json({ error: "Stock de variante invalide" }, 400);
      const img = txt(vb?.image_url, 500);
      if (img && !imageAutorisee(img, supabaseUrl, boutique.slug)) return json({ error: "Image de variante invalide" }, 400);
      const item: Record<string, unknown> = {
        id: UUID.test(String(vb?.id || "")) ? String(vb.id).toLowerCase() : null,
        options, price_fcfa: price, promo_price_fcfa: promo, stock, image_url: img || null,
        est_disponible: vb?.est_disponible !== false,
      };
      variantesValides.push(item);
    }
  } else {
    const price = entier(b.price_fcfa ?? b.price);
    if (price === null || price < 1 || price > 1_000_000) return json({ error: "Prix de vente invalide" }, 400);
    const promo = entier(b.promo_price_fcfa);
    if (promo !== null && (promo < 1 || promo >= price)) return json({ error: "Prix promotionnel invalide" }, 400);
    const stock = entier(b.stock);
    if (stock !== null && (stock < 0 || stock > 100_000)) return json({ error: "Stock invalide" }, 400);
    variantesValides.push({
      id: null, options: {}, price_fcfa: price, promo_price_fcfa: promo, stock, image_url: null, est_disponible: true,
    });
  }

  const prixMin = Math.min(...variantesValides.map((v) => v.price_fcfa));

  // ----- Produit existant ou création -----
  const idDemande = txt(b.id, 120);
  // deno-lint-ignore no-explicit-any
  let existant: any = null;
  if (idDemande) {
    if (!/^[a-z0-9-]{2,120}$/.test(idDemande)) return json({ error: "Produit invalide" }, 400);
    const { data } = await db.from("produits").select("*").eq("id", idDemande).maybeSingle();
    if (!data || data.boutique_proprietaire_id !== boutiqueId) {
      return json({ error: "Produit introuvable pour cette boutique" }, 404);
    }
    existant = data;
  }

  let produitId = existant?.id as string | undefined;
  if (!produitId) {
    if (boutique.statut !== "active") return json({ error: "Boutique non active : création impossible" }, 409);
    const base = slug(`${boutique.slug}-${name}`).slice(0, 100);
    if (base.length < 4) return json({ error: "Nom de produit invalide" }, 400);
    produitId = base;
    const { data: pris } = await db.from("produits").select("id").eq("id", produitId).maybeSingle();
    if (pris) produitId = `${base.slice(0, 84)}-${Date.now().toString(36)}`;
  }

  const maintenant = new Date().toISOString();
  const badgeList = [
    bool(b.featured) ? "coup_de_coeur" : null,
    bool(b.terroir) ? "terroir" : null,
    bool(b.made_in_senegal) ? "made_in_senegal" : null,
  ].filter(Boolean);

  const patchProduit = {
    name, category, brand, description, rayon, shop_collection: shopCollection || null,
    tags, option_axes: hasVariants ? axes : [], has_variants: hasVariants,
    made_in_senegal: bool(b.made_in_senegal), terroir: bool(b.terroir), featured: bool(b.featured),
    badges: badgeList, img: imageProduit, price: prixMin, public_cible: existant?.public_cible ?? null,
    actif: true, disponible: true, updated_at: maintenant, boutique_proprietaire_id: boutiqueId,
  };

  if (existant) {
    const { error } = await db.from("produits").update(patchProduit).eq("id", produitId).eq("boutique_proprietaire_id", boutiqueId);
    if (error) { console.error("Modification produit :", error.message); return json({ error: "Erreur serveur" }, 500); }
  } else {
    const { error } = await db.from("produits").insert({
      id: produitId, ...patchProduit, kind: "produit", contenu: null, rupture_depuis: null, sort: 1000,
      cree_par_boutique_id: boutiqueId, cree_le: maintenant,
    });
    if (error) {
      console.error("Création produit :", error.message);
      return json({ error: error.code === "23505" ? "Un produit porte déjà ce nom" : "Erreur serveur" }, error.code === "23505" ? 409 : 500);
    }
  }

  // ----- Synchronisation des variantes -----
  const { data: existantes } = await db.from("product_variants").select("*")
    .eq("produit_id", produitId).eq("boutique_id", boutiqueId);
  // deno-lint-ignore no-explicit-any
  const parId = new Map<string, any>();
  // deno-lint-ignore no-explicit-any
  const parCle = new Map<string, any>();
  // deno-lint-ignore no-explicit-any
  for (const v of (existantes ?? []) as any[]) {
    parId.set(String(v.id).toLowerCase(), v);
    parCle.set(cleOptions(v.options || {}), v);
  }
  const { data: toutesBoutique } = await db.from("product_variants").select("id,sku").eq("boutique_id", boutiqueId);
  const skusUtilises = new Set((toutesBoutique ?? []).map((v) => String(v.sku)));

  const vues = new Set<string>();
  // deno-lint-ignore no-explicit-any
  const variantesEnregistrees: any[] = [];
  for (let i = 0; i < variantesValides.length; i++) {
    const vb = variantesValides[i];
    const cle = cleOptions(vb.options);
    let actuelle = vb.id ? parId.get(String(vb.id).toLowerCase()) : null;
    if (!actuelle) actuelle = parCle.get(cle) || null;
    let idVar = actuelle?.id as string | undefined;
    let sku = actuelle?.sku as string | undefined;

    if (!sku) {
      const suffixe = hasVariants
        ? Object.keys(vb.options).sort().map((k) => vb.options[k]).join("-")
        : "standard";
      const baseSku = `${slug(produitId)}-${slug(suffixe) || "variante"}`.slice(0, 100);
      sku = baseSku;
      let n = 2;
      while (skusUtilises.has(sku) && (!actuelle || sku !== actuelle.sku)) { sku = `${baseSku.slice(0, 90)}-${n}`; n += 1; }
    }
    skusUtilises.add(sku);

    const champs = {
      produit_id: produitId, boutique_id: boutiqueId, sku, options: vb.options,
      price_fcfa: vb.price_fcfa, promo_price_fcfa: vb.promo_price_fcfa, stock: vb.stock,
      image_url: vb.image_url, est_disponible: vb.est_disponible, actif: true, updated_at: maintenant,
    };

    if (actuelle && idVar) {
      const { error } = await db.from("product_variants").update(champs).eq("id", idVar);
      if (error) { console.error("Variante :", error.message); return json({ error: "Erreur serveur" }, 500); }
      vues.add(String(idVar).toLowerCase());
      variantesEnregistrees.push({ ...actuelle, ...champs });
    } else {
      const { data: creee, error } = await db.from("product_variants")
        .insert({ ...champs, created_at: maintenant }).select("*").single();
      if (error) { console.error("Variante :", error.message); return json({ error: "Erreur serveur" }, 500); }
      if (!creee?.id) return json({ error: "Erreur serveur" }, 500);
      vues.add(String(creee.id).toLowerCase());
      variantesEnregistrees.push(creee);
    }
  }

  // Les variantes retirées du formulaire sont désactivées (jamais supprimées si référencées).
  for (const v of (existantes ?? []) as any[]) {
    if (vues.has(String(v.id).toLowerCase())) continue;
    if (v.actif === false && v.est_disponible === false) continue;
    await db.from("product_variants").update({ actif: false, est_disponible: false, updated_at: maintenant }).eq("id", v.id);
  }

  // Aux fins de l'affichage vendeur, on renvoie la même forme que SNMCatalogue.
  const variantesActives = variantesEnregistrees.filter((v) => v.actif !== false).map((v) => ({
    id: v.id, sku: v.sku, options: v.options || {}, price_fcfa: v.price_fcfa,
    promo_price_fcfa: v.promo_price_fcfa ?? null, stock: v.stock ?? null,
    image_url: v.image_url ?? "", est_disponible: v.est_disponible !== false,
  }));

  const produit = {
    id: produitId, name, category, brand, description, rayon, shop_collection: shopCollection || "",
    boutique_id: boutiqueId, image_url: imageProduit, img: imageProduit, tags,
    option_axes: hasVariants ? axes : [], has_variants: hasVariants,
    made_in_senegal: bool(b.made_in_senegal), terroir: bool(b.terroir), featured: bool(b.featured),
    variants: hasVariants ? variantesActives : [],
    ...(hasVariants ? {} : {
      variant_sku: variantesActives[0]?.sku ?? null,
      variant_id: variantesActives[0]?.id ?? null,
      price_fcfa: variantesActives[0]?.price_fcfa ?? prixMin,
      promo_price_fcfa: variantesActives[0]?.promo_price_fcfa ?? null,
      stock: variantesActives[0]?.stock ?? null,
      est_disponible: true,
    }),
  };

  await journaliser(db, acteur, existant ? "produit.modifie" : "produit.cree", "produit", produitId, null,
    { name, price: prixMin, category, has_variants: hasVariants, nb_variantes: variantesActives.length }, boutiqueId);

  return json({ ok: true, produit }, existant ? 200 : 201);
});
