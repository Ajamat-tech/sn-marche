// Gestion du catalogue (jeton admin) :
//   GET  -> tous les produits (y compris archivés)
//   POST -> crée ou modifie un produit / pack (archiver = actif:false)
import { exiger } from "../_shared/permissions.ts";
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";

const txt = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const slug = (s: string): string =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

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

  const name = txt(b.name, 80);
  const id = txt(b.id, 60) || slug(name);
  const category = slug(txt(b.category, 30));
  const img = txt(b.img, 200) || "images/placeholder.png";
  const kind = b.kind === "pack" ? "pack" : "produit";
  const price = b.price;
  if (!name || !/^[a-z0-9-]{2,60}$/.test(id) || !category) return json({ error: "Nom, identifiant ou catégorie invalide" }, 400);
  if (!Number.isInteger(price) || price < 1 || price > 1_000_000) return json({ error: "Prix invalide" }, 400);
  if (!/^(images\/[^\s<>"']+|https:\/\/[^\s<>"']+)$/.test(img)) return json({ error: "Image invalide" }, 400);

  let contenu = null;
  if (kind === "pack") {
    if (!Array.isArray(b.contenu) || b.contenu.length < 1 || b.contenu.length > 30) return json({ error: "Composition du pack invalide" }, 400);
    // deno-lint-ignore no-explicit-any
    contenu = b.contenu.map((c: any) => ({ name: txt(c?.name, 80), qty: Number(c?.qty) }));
    // deno-lint-ignore no-explicit-any
    if (contenu.some((c: any) => !c.name || !Number.isInteger(c.qty) || c.qty < 1 || c.qty > 50)) return json({ error: "Composition du pack invalide" }, 400);
  }

  const disponible = b.disponible !== false;
  const { data: existant } = await db.from("produits").select("*").eq("id", id);
  const row = {
    id, name, price, category, img, kind, contenu,
    disponible,
    rupture_depuis: disponible ? null : (existant?.[0]?.rupture_depuis ?? new Date().toISOString()),
    actif: b.actif !== false,
    sort: Number.isInteger(b.sort) ? b.sort : 1000,
    updated_at: new Date().toISOString(),
  };
  const e0 = existant?.[0];
  const resume = (p: any) => p ? { name: p.name, price: p.price, category: p.category, disponible: p.disponible, actif: p.actif } : null;
  const { error } = await db.from("produits").upsert(row, { onConflict: "id" });
  if (error) {
    if (error.code === "23505") return json({ error: "Un produit porte déjà ce nom" }, 409);
    console.error("Upsert produit :", error.message);
    return json({ error: "Erreur serveur" }, 500);
  }
  await journaliser(db, acteur, e0 ? "produit.modifie" : "produit.cree", "produit", id, resume(e0), resume(row));
  return json({ ok: true, id });
});
