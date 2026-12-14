// Bannières publiques d'une boutique : GET ?b=<slug> -> { bannieres: [{ url, alt }] }. Sans authentification.
import { json, preflight } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);
  const slug = new URL(req.url).searchParams.get("b") ?? "";
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) return json({ bannieres: [] });
  const db = getDb();
  const { data: b } = await db.from("boutiques").select("id,statut").eq("slug", slug).maybeSingle();
  if (!b || b.statut !== "active") return json({ bannieres: [] });
  const { data } = await db.from("boutique_bannieres").select("image_path,alt").eq("boutique_id", b.id).eq("actif", true).order("ordre");
  const r = json({ bannieres: (data ?? []).map((x: { image_path: string; alt: string | null }) => ({ url: x.image_path, alt: x.alt ?? "" })) });
  r.headers.set("Cache-Control", "public, max-age=60");
  return r;
});
