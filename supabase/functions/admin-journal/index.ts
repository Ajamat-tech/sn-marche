// GET /admin-journal?limit=100&action=commande.statut (jeton admin) : journal d'activité, du plus récent au plus ancien.
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);
  const db = getDb();
  if (!(await verifyActeur(req, ["admin"], db))) return json({ error: "Non autorisé" }, 401);

  const u = new URL(req.url);
  const limit = Math.min(Math.max(parseInt(u.searchParams.get("limit") ?? "100", 10) || 100, 1), 300);
  const action = u.searchParams.get("action") ?? "";
  let q = db.from("journal").select("*");
  if (/^[a-z]+\.[a-z]+$|^connexion$/.test(action)) q = q.eq("action", action);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(limit);
  if (error) { console.error("Journal :", error.message); return json({ error: "Erreur serveur" }, 500); }
  return json(data ?? []);
});
