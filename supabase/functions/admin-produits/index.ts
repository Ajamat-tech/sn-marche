// Gestion du catalogue (jeton admin) :
//   GET  -> tous les produits (y compris archivés)
//   POST -> crée, modifie, archive ou supprime un produit / pack
import { exiger } from "../_shared/permissions.ts";
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";

const txt = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const slug = (s: string): string =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
const imageOk = (v: string): boolean =>
  (/^images\/[^\r\n<>"']+$/.test(v) && !v.includes("..")) || /^https:\/\/[^\s<>"']+$/.test(v);

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const acteur = await verifyActeur(req, ["admin"], getDb());
  if (!acteur) return json({ error: "Non autorisé" }, 401);
  const db = getDb();

  if (req.method === "GET") {
    const r = await exiger(db, acteur, "catalogue.voir"); if (r) return r;
    const { data, error } = await db.from("produits").select("*").order("sort", { ascending: true });
    if (error) return json({ error: "Erreur serveur" }, 500);
    return json(data ?? []);
  }
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  { const r = await exiger(db, acteur, "catalogue.modifier", true); if (r) return r; }

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }

  if (b.action === "supprimer") {
    const id = txt(b.id, 60);
    if (!id) return json({ error: "Produit invalide" }, 400);
    const { data } = await db.from("produits").select("*").eq("id", id);
    const existant = data?.[0] ?? null;
    if (!existant) return json({ error: "Produit introuvable" }, 404);
    if (txt(b.confirmation, 80).trim().toLowerCase() !== String(existant.name).trim().toLowerCase()) {
      return json({ error: "Confirmation incorrecte : retapez le nom exact du produit" }, 400);
    }
    const { count } = await db.from("sous_commande_lignes").select("id", { count: "exact", head: true }).eq("produit_id", id);
    if ((count ?? 0) > 0) {
      return json({ error: "Ce produit a déjà été commandé : archivez-le au lieu de le supprimer" }, 409);
    }
    const { error: eOffres } = await db.from("offres_boutique").delete().eq("produit_id", id);
    if (eOffres) { console.error("Suppression offres :", eOffres.message); return json({ error: "Erreur serveur" }, 500); }
    const { error } = await db.from("produits").delete().eq("id", id);
    if (error) {
      if (error.code === "23503") return json({ error: "Ce produit a un historique : archivez-le au lieu de le supprimer" }, 409);
      console.error("Suppression produit :", error.message);
      return json({ error: "Erreur serveur" }, 500);
    }
    await journaliser(db, acteur, "produit.supprime", "produit", id,
      { name: existant.name, price: existant.price, category: existant.category, actif: existant.actif }, { supprime: true }, existant.boutique_proprietaire_id ?? null);
    return json({ ok: true });
  }

  const idDemande = txt(b.id, 60);
  const id = idDemande || slug(txt(b.name, 80));
  const { data: lignes } = id ? await db.from("produits").select("*").eq("id", id) : { data: [] };
  // deno-lint-ignore no-explicit-any
  const existant: any = lignes?.[0] ?? null;
  if (!idDemande && existant) return json({ error: "Un produit porte déjà ce nom" }, 409);
  const creation = !existant;

  const name = "name" in b ? txt(b.name, 80) : (existant?.name ?? "");
  const category = "category" in b ? slug(txt(b.category, 30)) : (existant?.category ?? "");
  const img = "img" in b ? (txt(b.img, 200) || "images/placeholder.png") : (existant?.img || "images/placeholder.png");
  const kind = "kind" in b ? (b.kind === "pack" ? "pack" : "produit") : (existant?.kind === "pack" ? "pack" : "produit");
  const price = "price" in b ? b.price : existant?.price;
  if (!name || !/^[a-z0-9-]{2,60}$/.test(id) || !category) return json({ error: "Nom, identifiant ou catégorie invalide" }, 400);
  if (!Number.isInteger(price) || price < 1 || price > 1_000_000) return json({ error: "Prix invalide" }, 400);
  if ((creation || img !== existant.img) && !imageOk(img)) return json({ error: "Image invalide" }, 400);

  // deno-lint-ignore no-explicit-any
  let contenu: any = null;
  if (kind === "pack") {
    if ("contenu" in b || creation) {
      if (!Array.isArray(b.contenu) || b.contenu.length < 1 || b.contenu.length > 30) return json({ error: "Composition du pack invalide" }, 400);
      // deno-lint-ignore no-explicit-any
      contenu = b.contenu.map((c: any) => ({ name: txt(c?.name, 80), qty: Number(c?.qty) }));
      // deno-lint-ignore no-explicit-any
      if (contenu.some((c: any) => !c.name || !Number.isInteger(c.qty) || c.qty < 1 || c.qty > 50)) return json({ error: "Composition du pack invalide" }, 400);
    } else {
      contenu = existant.contenu;
      if (!Array.isArray(contenu) || !contenu.length) return json({ error: "Composition du pack invalide" }, 400);
    }
  }

  const disponible = "disponible" in b ? b.disponible !== false : (existant?.disponible ?? true);
  const actif = "actif" in b ? b.actif !== false : (existant?.actif ?? true);
  const sort = Number.isInteger(b.sort) ? b.sort : (existant?.sort ?? 1000);
  const row = {
    id, name, price, category, img, kind, contenu,
    disponible,
    rupture_depuis: disponible ? null : (existant?.rupture_depuis ?? new Date().toISOString()),
    actif,
    sort,
    updated_at: new Date().toISOString(),
  };
  // deno-lint-ignore no-explicit-any
  const resume = (p: any) => p ? { name: p.name, price: p.price, category: p.category, disponible: p.disponible, actif: p.actif } : null;
  const { error } = await db.from("produits").upsert(row, { onConflict: "id" });
  if (error) {
    if (error.code === "23505") return json({ error: "Un produit porte déjà ce nom" }, 409);
    console.error("Upsert produit :", error.message);
    return json({ error: "Erreur serveur" }, 500);
  }
  await journaliser(db, acteur, creation ? "produit.cree" : "produit.modifie", "produit", id, resume(existant), resume(row), existant?.boutique_proprietaire_id ?? null);
  return json({ ok: true, id });
});
