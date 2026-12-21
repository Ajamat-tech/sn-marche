// POST /vendeur-variantes : le vendeur définit les couleurs / tailles d'un produit de SA boutique.
//   { produit_id, variantes: [{ couleur?, couleur_hex?, taille?, image?, prix_xof?, prix_promotionnel_xof?,
//                               gestion_stock?, stock_disponible?, est_disponible? }] }
// La liste envoyée est la liste COMPLÈTE : les variantes créées, mises à jour, ou archivées si elles ont disparu
// (jamais supprimées : les commandes passées y font référence). Une variante = une offre de la boutique.
import { env, json, preflight, verifyActeur } from "../_shared/auth.ts";
import { boutiqueParDefaut, getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { exiger } from "../_shared/permissions.ts";
import { imageAutorisee } from "../_shared/produits.ts";

const MAX_VARIANTES = 60;
const txt = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");
const entier = (v: unknown): number | null => { const n = typeof v === "number" ? v : Number(v); return Number.isInteger(n) ? n : null; };
const cle = (c: string | null, t: string | null) => `${(c ?? "").toLowerCase()}|${(t ?? "").toLowerCase()}`;
const lettres = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 20);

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
  if (!b || typeof b !== "object" || Array.isArray(b) || !Array.isArray(b.variantes)) return json({ error: "JSON invalide" }, 400);
  if (b.variantes.length > MAX_VARIANTES) return json({ error: `Au plus ${MAX_VARIANTES} variantes par produit` }, 400);

  const boutiqueId = acteur.boutique_id ?? await boutiqueParDefaut(db);
  if (!boutiqueId) return json({ error: "Aucune boutique associée" }, 409);
  const { data: boutique } = await db.from("boutiques").select("id,slug").eq("id", boutiqueId).maybeSingle();
  if (!boutique?.slug) return json({ error: "Boutique introuvable" }, 404);

  const produitId = txt(b.produit_id, 60);
  if (!/^[a-z0-9-]{2,60}$/.test(produitId)) return json({ error: "Produit invalide" }, 400);
  const { data: produit } = await db.from("produits").select("id,name,actif,boutique_proprietaire_id").eq("id", produitId).maybeSingle();
  if (!produit || produit.actif !== true || (produit.boutique_proprietaire_id && produit.boutique_proprietaire_id !== boutiqueId)) {
    return json({ error: "Produit introuvable ou archivé" }, 404);
  }

  const { data: toutes, error: e1 } = await db.from("offres_boutique").select("*").eq("boutique_id", boutiqueId).eq("produit_id", produitId);
  if (e1) { console.error("Variantes :", e1.message); return json({ error: "Erreur serveur" }, 500); }
  // deno-lint-ignore no-explicit-any
  const lignes = (toutes ?? []) as any[];
  const base = lignes.find((o) => !o.couleur && !o.taille && o.statut !== "archivee");
  if (!base) return json({ error: "Créez d'abord l'offre de ce produit (prix), puis ses variantes", code: "offre_base_absente" }, 409);

  // Validation de toute la liste avant la moindre écriture.
  // deno-lint-ignore no-explicit-any
  const voulues: any[] = [];
  const vues = new Set<string>();
  for (const raw of b.variantes) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return json({ error: "Variante invalide" }, 400);
    const couleur = txt(raw.couleur, 30) || null;
    const taille = txt(raw.taille, 20) || null;
    if (!couleur && !taille) return json({ error: "Chaque variante a une couleur ou une taille" }, 400);
    const k = cle(couleur, taille);
    if (vues.has(k)) return json({ error: `Variante en double : ${[couleur, taille].filter(Boolean).join(" ")}` }, 400);
    vues.add(k);
    let hex: string | null = txt(raw.couleur_hex, 7) || null;
    if (hex && (!couleur || !/^#[0-9a-fA-F]{6}$/.test(hex))) return json({ error: "Code couleur invalide" }, 400);
    if (!couleur) hex = null;
    const image = txt(raw.image, 300) || null;
    if (image && !imageAutorisee(image, env("SUPABASE_URL"), boutique.slug)) return json({ error: "Image invalide" }, 400);
    let prix: number | null = null, promo: number | null = null, prixDefini = false;
    if (raw.prix_xof !== undefined && raw.prix_xof !== null && raw.prix_xof !== "") {
      prix = entier(raw.prix_xof) as number;
      if (prix === null || prix < 1 || prix > 1_000_000) return json({ error: "Prix invalide" }, 400);
      prixDefini = true;
      if (raw.prix_promotionnel_xof !== undefined && raw.prix_promotionnel_xof !== null && raw.prix_promotionnel_xof !== "") {
        promo = entier(raw.prix_promotionnel_xof);
        if (promo === null || promo < 1 || promo >= prix) return json({ error: "Le prix promotionnel doit être inférieur au prix normal" }, 400);
      }
    }
    const gestion = raw.gestion_stock === true;
    let stock: number | null = null;
    if (gestion) {
      stock = entier(raw.stock_disponible);
      if (stock === null || stock < 0 || stock > 100_000) return json({ error: "Stock invalide" }, 400);
    }
    voulues.push({ couleur, taille, hex, image, prix, promo, prixDefini, gestion, stock, dispo: raw.est_disponible !== false, k });
  }

  const parCle = new Map<string, any>(); // deno-lint-ignore no-explicit-any
  for (const o of lignes) if ((o.couleur || o.taille)) {
    const k = cle(o.couleur, o.taille);
    const deja = parCle.get(k);
    if (!deja || (deja.statut === "archivee" && o.statut !== "archivee")) parCle.set(k, o);
  }
  const skus = new Set(lignes.map((o) => o.sku_boutique));
  const maintenant = new Date().toISOString();
  let crees = 0, modifiees = 0, archivees = 0;

  for (const v of voulues) {
    const ex = parCle.get(v.k);
    const donnees = {
      couleur: v.couleur, couleur_hex: v.hex, taille: v.taille, image_variante: v.image,
      prix_xof: v.prixDefini ? v.prix : (ex?.prix_xof ?? base.prix_xof),
      prix_promotionnel_xof: v.prixDefini ? v.promo : (ex ? ex.prix_promotionnel_xof ?? null : base.prix_promotionnel_xof ?? null),
      gestion_stock: v.gestion, stock_disponible: v.stock,
      est_disponible: v.dispo, statut: "active", updated_at: maintenant,
    };
    if (ex) {
      const { error } = await db.from("offres_boutique").update(donnees).eq("id", ex.id);
      if (error) { console.error("Variantes :", error.message); return json({ error: "Erreur serveur" }, 500); }
      modifiees++;
    } else {
      let sku = `${produitId}-${[v.couleur, v.taille].filter(Boolean).map((x: string) => lettres(x)).join("-")}`.slice(0, 80);
      if (skus.has(sku)) sku = `${sku}-${Date.now().toString(36)}`;
      skus.add(sku);
      const { error } = await db.from("offres_boutique").insert({ boutique_id: boutiqueId, produit_id: produitId, sku_boutique: sku, ...donnees });
      if (error) {
        console.error("Variantes :", error.message);
        return json({ error: error.code === "23505" ? "Cette variante existe déjà" : "Erreur serveur" }, error.code === "23505" ? 409 : 500);
      }
      crees++;
    }
  }
  for (const [k, o] of parCle) {
    if (vues.has(k) || o.statut === "archivee") continue;
    const { error } = await db.from("offres_boutique").update({ statut: "archivee", updated_at: maintenant }).eq("id", o.id);
    if (error) { console.error("Variantes :", error.message); return json({ error: "Erreur serveur" }, 500); }
    archivees++;
  }

  await journaliser(db, acteur, "variantes.synchronisees", "produit", produitId, null,
    { produit_nom: produit.name, total: voulues.length, crees, modifiees, archivees }, boutiqueId);
  return json({ ok: true, produit_id: produitId, total: voulues.length, crees, modifiees, archivees });
});
