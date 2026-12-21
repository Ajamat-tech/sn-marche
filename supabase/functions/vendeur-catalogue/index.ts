// Catalogue du vendeur : gère uniquement les produits de son catalogue.
//   GET  -> produits privés de la boutique + produits plateforme déjà offerts par elle
//   POST -> met à jour une offre existante ou crée l'offre d'un produit privé de la boutique
//           { produit_id, prix_xof, prix_promotionnel_xof?, gestion_stock?, stock_disponible?, est_disponible?, statut? }
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { boutiqueParDefaut, getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { exiger } from "../_shared/permissions.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUTS = ["active", "brouillon", "archivee"];
const txt = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const entier = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isInteger(n) ? n : null;
};
// deno-lint-ignore no-explicit-any
const resume = (o: any) => ({
  produit_id: o.produit_id,
  prix_xof: o.prix_xof,
  prix_promotionnel_xof: o.prix_promotionnel_xof,
  gestion_stock: o.gestion_stock,
  stock_disponible: o.stock_disponible,
  est_disponible: o.est_disponible,
  statut: o.statut,
});

// deno-lint-ignore no-explicit-any
async function resoudreBoutique(db: any, acteur: any, demande?: string) {
  if (acteur.role === "admin") {
    const id = txt(demande, 36) || txt(acteur.boutique_id, 36);
    if (id && !UUID.test(id)) return null;
    return id || await boutiqueParDefaut(db);
  }
  return acteur.boutique_id ?? await boutiqueParDefaut(db);
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const db = getDb();
  const acteur = await verifyActeur(req, ["staff", "admin"], db, { equipe: true });
  if (!acteur) return json({ error: "Non autorisé" }, 401);
  if (req.method === "GET") {
    const refus = await exiger(db, acteur, "catalogue.voir");
    if (refus) return refus;
  } else if (req.method === "POST") {
    const refus = await exiger(db, acteur, "catalogue.modifier", true);
    if (refus) return refus;
  }
  const estAdmin = acteur.role === "admin";

  const url = new URL(req.url);
  const boutiqueId = await resoudreBoutique(db, acteur, url.searchParams.get("boutique_id") ?? undefined);
  if (!boutiqueId || !UUID.test(boutiqueId)) return json({ error: "Aucune boutique associée" }, 409);

  const { data: boutiques, error: eBoutique } = await db.from("boutiques")
    .select("id,nom_public,statut").eq("id", boutiqueId);
  if (eBoutique) { console.error("Catalogue vendeur :", eBoutique.message); return json({ error: "Erreur serveur" }, 500); }
  const boutique = boutiques?.[0];
  if (!boutique) return json({ error: "Boutique introuvable" }, 404);

  if (req.method === "GET") {
    const [{ data: produits, error: eProduits }, { data: offres, error: eOffres }] = await Promise.all([
      db.from("produits")
        .select("id,name,price,category,img,kind,disponible,actif,sort,boutique_proprietaire_id,public_cible,description")
        .eq("actif", true)
        // base plateforme + produits privés de CETTE boutique ; le filtrage vendeur est ci-dessous
        .or(`boutique_proprietaire_id.is.null,boutique_proprietaire_id.eq.${boutiqueId}`)
        .order("sort", { ascending: true }),
      db.from("offres_boutique")
        .select("id,produit_id,sku_boutique,prix_xof,prix_promotionnel_xof,gestion_stock,stock_disponible,est_disponible,statut,mis_en_avant,updated_at,couleur,couleur_hex,taille,image_variante")
        .eq("boutique_id", boutiqueId),
    ]);
    const erreur = eProduits ?? eOffres;
    if (erreur) { console.error("Catalogue vendeur :", erreur.message); return json({ error: "Erreur serveur" }, 500); }

    // deno-lint-ignore no-explicit-any
    const parProduit = new Map<string, any>();
    // deno-lint-ignore no-explicit-any
    const variantes = new Map<string, any[]>();
    for (const o of offres ?? []) {
      if (o.couleur || o.taille) {
        if (o.statut === "archivee") continue;
        const l = variantes.get(o.produit_id) ?? []; l.push({ ...o, offre_id: o.id }); variantes.set(o.produit_id, l);
        continue;
      }
      if (!parProduit.has(o.produit_id)) parProduit.set(o.produit_id, { ...o, offre_id: o.id });
    }

    // Un vendeur ne voit que son catalogue : ses produits privés et les produits
    // plateforme qu'il propose déjà. L'admin conserve la base plateforme complète.
    // deno-lint-ignore no-explicit-any
    const produitsCatalogue = (produits ?? []).filter((p: any) =>
      estAdmin || p.boutique_proprietaire_id === boutiqueId || (p.boutique_proprietaire_id == null && parProduit.has(p.id))
    );

    return json({
      boutique_id: boutiqueId,
      boutique: { id: boutique.id, nom_public: boutique.nom_public, statut: boutique.statut },
      // deno-lint-ignore no-explicit-any
      produits: produitsCatalogue.map((p: any) => ({
        ...p, mien: p.boutique_proprietaire_id === boutiqueId, boutique_proprietaire_id: undefined, offre: parProduit.get(p.id) ?? null, variantes: variantes.get(p.id) ?? [],
      })),
    });
  }

  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }
  if (!b || typeof b !== "object" || Array.isArray(b)) return json({ error: "JSON invalide" }, 400);

  const produitId = txt(b.produit_id, 60);
  if (!/^[a-z0-9-]{2,60}$/.test(produitId)) return json({ error: "Produit invalide" }, 400);

  const { data: produits, error: eProduit } = await db.from("produits")
    .select("id,name,price,actif,boutique_proprietaire_id").eq("id", produitId).eq("actif", true).maybeSingle();
  if (eProduit) { console.error("Catalogue vendeur :", eProduit.message); return json({ error: "Erreur serveur" }, 500); }
  if (!produits) return json({ error: "Produit introuvable ou archivé" }, 404);
  // Un produit privé n'est utilisable que par sa boutique.
  if (produits.boutique_proprietaire_id && produits.boutique_proprietaire_id !== boutiqueId) {
    return json({ error: "Produit introuvable ou archivé" }, 404);
  }

  const { data: existantes, error: eExistante } = await db.from("offres_boutique")
    .select("*").eq("boutique_id", boutiqueId).eq("produit_id", produitId).is("couleur", null).is("taille", null).limit(1);
  if (eExistante) { console.error("Catalogue vendeur :", eExistante.message); return json({ error: "Erreur serveur" }, 500); }
  const existante = existantes?.[0] ?? null;

  // Un vendeur ne peut pas ajouter un produit plateforme absent de son catalogue.
  if (!estAdmin && produits.boutique_proprietaire_id == null && !existante) {
    return json({ error: "Produit introuvable dans votre catalogue" }, 404);
  }

  const prix = entier(b.prix_xof);
  if (prix === null || prix < 1 || prix > 1_000_000) return json({ error: "Prix invalide" }, 400);

  let promo: number | null = null;
  if (b.prix_promotionnel_xof !== undefined && b.prix_promotionnel_xof !== null && b.prix_promotionnel_xof !== "") {
    promo = entier(b.prix_promotionnel_xof);
    if (promo === null || promo < 1 || promo >= prix) {
      return json({ error: "Le prix promotionnel doit être inférieur au prix normal" }, 400);
    }
  }

  const gestionStock = b.gestion_stock === true;
  let stock: number | null = null;
  if (gestionStock) {
    stock = entier(b.stock_disponible);
    if (stock === null || stock < 0 || stock > 100_000) return json({ error: "Stock invalide" }, 400);
  }

  const estDisponible = b.est_disponible !== false;
  const statut = txt(b.statut, 20) || "active";
  if (!STATUTS.includes(statut)) return json({ error: "Statut d'offre invalide" }, 400);

  let sku = existante?.sku_boutique ?? produitId;
  if (!existante) {
    const { data: skuPris } = await db.from("offres_boutique")
      .select("id").eq("boutique_id", boutiqueId).eq("sku_boutique", sku).limit(1);
    if (skuPris?.[0]) sku = `${produitId}-${Date.now().toString(36)}`;
  }

  const row = {
    boutique_id: boutiqueId,
    produit_id: produitId,
    sku_boutique: sku,
    prix_xof: prix,
    prix_promotionnel_xof: promo,
    gestion_stock: gestionStock,
    stock_disponible: stock,
    est_disponible: estDisponible,
    statut,
    ...(typeof b.mis_en_avant === "boolean" ? { mis_en_avant: b.mis_en_avant } : {}),
    updated_at: new Date().toISOString(),
  };

  let offreId = existante?.id ?? null;
  if (existante) {
    const { data, error } = await db.from("offres_boutique")
      .update(row).eq("id", existante.id).select("id");
    if (error) { console.error("Catalogue vendeur :", error.message); return json({ error: "Erreur serveur" }, 500); }
    if (!data?.[0]) return json({ error: "Offre introuvable" }, 404);
    // Les variantes qui suivaient l'ancien prix suivent le nouveau (celles qui ont un prix propre ne bougent pas).
    if (existante.prix_xof !== prix || (existante.prix_promotionnel_xof ?? null) !== promo) {
      const { data: vs } = await db.from("offres_boutique").select("id,prix_xof,prix_promotionnel_xof,couleur,taille")
        .eq("boutique_id", boutiqueId).eq("produit_id", produitId);
      // deno-lint-ignore no-explicit-any
      for (const x of (vs ?? []) as any[]) {
        if (!(x.couleur || x.taille)) continue;
        if (x.prix_xof === existante.prix_xof && (x.prix_promotionnel_xof ?? null) === (existante.prix_promotionnel_xof ?? null)) {
          await db.from("offres_boutique").update({ prix_xof: prix, prix_promotionnel_xof: promo, updated_at: new Date().toISOString() }).eq("id", x.id);
        }
      }
    }
  } else {
    const { data, error } = await db.from("offres_boutique").insert(row).select("id");
    if (error) {
      console.error("Catalogue vendeur :", error.message);
      if (error.code === "23505") return json({ error: "Cette offre existe déjà" }, 409);
      return json({ error: "Erreur serveur" }, 500);
    }
    offreId = data?.[0]?.id ?? null;
  }
  if (!offreId) return json({ error: "Erreur serveur" }, 500);

  await journaliser(
    db, acteur, existante ? "offre.modifiee" : "offre.creee", "offre_boutique", offreId,
    existante ? resume(existante) : null,
    { ...resume(row), produit_nom: produits.name, boutique_id: boutiqueId },
    boutiqueId,
  );

  return json({
    ok: true, id: offreId, offre_id: offreId, boutique_id: boutiqueId,
    produit_id: produitId, prix: promo ?? prix, ...resume(row),
  }, existante ? 200 : 201);
});
