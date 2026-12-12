// Contenu public du site (annonce, accueil, categories, contact, mentions legales). Lecture seule, sans authentification.
import { json, preflight } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { fusionner } from "../_shared/contenu.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);
  const { data, error } = await getDb().from("contenu_site").select("cle,valeur");
  if (error) { console.error("Contenu :", error.message); return json({ error: "Erreur serveur" }, 500); }
  const r = json(fusionner(data ?? []));
  r.headers.set("Cache-Control", "public, max-age=60");
  return r;
});
