// POST /vendeur-produit : le vendeur crée / modifie / archive SES produits (privés à sa boutique).
//   { action?: "creer"|"modifier"|"archiver", id?, name, category, price, img?, gestion_stock?, stock_disponible?, est_disponible? }
// Création = produit + offre de la boutique, en une fois (si l'offre échoue, le produit est retiré).
import { env, json, preflight, verifyActeur } from "../_shared/auth.ts";
import { boutiqueParDefaut, getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { exiger } from "../_shared/permissions.ts";
import { imageAutorisee, slug } from "../_shared/produits.ts";

const txt = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const entier = (v: unknown): number | null => { const n = typeof v === "number" ? v : Number(v); return Number.isInteger(n) ? n : null; };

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

  const boutiqueId = acteur.boutique_id ?? await boutiqueParDefaut(db);
  if (!boutiqueId) return json({ error: "Aucune boutique associée" }, 409);
  const { data: boutique } = await db.from("boutiques").select("id,slug,statut").eq("id", boutiqueId).maybeSingle();
  if (!boutique?.slug) return json({ error: "Boutique introuvable" }, 404);

  const action = txt(b.action, 10) || (b.id ? "modifier" : "creer");
  if (!["creer", "modifier", "archiver"].includes(action)) return json({ error: "Action invalide" }, 400);

  // ----- Modifier / archiver : uniquement un produit appartenant à cette boutique -----
  if (action !== "creer") {
    const id = txt(b.id, 60);
    if (!/^[a-z0-9-]{2,60}$/.test(id)) return json({ error: "Produit invalide" }, 400);
    const { data: p } = await db.from("produits").select("*").eq("id", id).maybeSingle();
    if (!p || p.boutique_proprietaire_id !== boutiqueId) return json({ error: "Produit introuvable pour cette boutique" }, 404);

    if (action === "archiver") {
      const { error } = await db.from("produits").update({ actif: false, updated_at: new Date().toISOString() }).eq("id", id);
      if (error) { console.error("Archivage produit :", error.message); return json({ error: "Erreur serveur" }, 500); }
      await db.from("offres_boutique").update({ statut: "archivee", updated_at: new Date().toISOString() })
        .eq("boutique_id", boutiqueId).eq("produit_id", id);
      await journaliser(db, acteur, "produit.archive", "produit", id, { actif: true }, { actif: false }, boutiqueId);
      return json({ ok: true, id });
    }

    const patch = validerChamps(b, boutique.slug, p);
    if (typeof patch === "string") return json({ error: patch }, 400);
    const { error } = await db.from("produits").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) { console.error("Modification produit :", error.message); return json({ error: "Erreur serveur" }, 500); }
    await journaliser(db, acteur, "produit.modifie", "produit", id,
      { name: p.name, price: p.price, category: p.category }, { name: patch.name, price: patch.price, category: patch.category }, boutiqueId);
    return json({ ok: true, id });
  }

  // ----- Création -----
  if (boutique.statut !== "active") return json({ error: "Boutique non active : création impossible" }, 409);
  const champs = validerChamps(b, boutique.slug, null);
  if (typeof champs === "string") return json({ error: champs }, 400);

  const gestion = b.gestion_stock === true;
  let stock: number | null = null;
  if (gestion) {
    stock = entier(b.stock_disponible);
    if (stock === null || stock < 0 || stock > 100_000) return json({ error: "Stock invalide" }, 400);
  }

  // Identifiant préfixé par la boutique : jamais de collision avec la plateforme ni une autre boutique.
  const base = slug(`${boutique.slug}-${champs.name}`);
  if (base.length < 4) return json({ error: "Nom de produit invalide" }, 400);
  let id = base;
  const { data: pris } = await db.from("produits").select("id").eq("id", id).maybeSingle();
  if (pris) id = `${base.slice(0, 50)}-${Date.now().toString(36)}`;

  const { error: eP } = await db.from("produits").insert({
    id, ...champs, kind: "produit", contenu: null, disponible: true, rupture_depuis: null, actif: true, sort: 1000,
    boutique_proprietaire_id: boutiqueId, updated_at: new Date().toISOString(),
  });
  if (eP) {
    console.error("Création produit :", eP.message);
    return json({ error: eP.code === "23505" ? "Un produit porte déjà ce nom" : "Erreur serveur" }, eP.code === "23505" ? 409 : 500);
  }

  const { data: offre, error: eO } = await db.from("offres_boutique").insert({
    boutique_id: boutiqueId, produit_id: id, sku_boutique: id, prix_xof: champs.price,
    prix_promotionnel_xof: null, gestion_stock: gestion, stock_disponible: stock,
    est_disponible: b.est_disponible !== false, statut: "active", updated_at: new Date().toISOString(),
  }).select("id");
  if (eO || !offre?.[0]) {
    console.error("Création offre :", eO?.message);
    await db.from("produits").delete().eq("id", id).eq("boutique_proprietaire_id", boutiqueId); // retour arrière : rien d'orphelin
    return json({ error: "Erreur serveur" }, 500);
  }

  await journaliser(db, acteur, "produit.cree", "produit", id, null,
    { name: champs.name, price: champs.price, category: champs.category, offre_id: offre[0].id }, boutiqueId);
  return json({ ok: true, id, offre_id: offre[0].id }, 201);
});

const PUBLICS = ["femme", "homme", "enfant", "tous"];
type Champs = { name: string; price: number; category: string; img: string; public_cible: string | null; description: string | null };

// deno-lint-ignore no-explicit-any
function validerChamps(b: any, slugBoutique: string, existant: any): string | Champs {
  const name = txt(b.name, 80);
  if (name.length < 2) return "Nom du produit obligatoire";
  const category = slug(txt(b.category, 30));
  if (!category) return "Catégorie obligatoire";
  const price = entier(b.price);
  if (price === null || price < 1 || price > 1_000_000) return "Prix invalide";
  const img = txt(b.img, 300) || existant?.img || "images/placeholder.png";
  if (!imageAutorisee(img, env("SUPABASE_URL"), slugBoutique)) return "Image invalide";

  // Champs facultatifs : absents = on garde la valeur existante ; vides = effacés.
  let public_cible: string | null = existant?.public_cible ?? null;
  if ("public_cible" in b) {
    const v = txt(b.public_cible, 10).toLowerCase();
    if (v && !PUBLICS.includes(v)) return "Public visé invalide";
    public_cible = v || null;
  }
  let description: string | null = existant?.description ?? null;
  if ("description" in b) description = txt(b.description, 500) || null;
  return { name, price, category, img, public_cible, description };
}
