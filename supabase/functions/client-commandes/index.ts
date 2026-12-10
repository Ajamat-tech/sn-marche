// GET /client-commandes (client connecté) : historique des 20 dernières commandes du client.
import { json, preflight } from "../_shared/auth.ts";
import { verifyClient } from "../_shared/client.ts";
import { getDb } from "../_shared/db.ts";
import { historiqueClient } from "../_shared/historique-client.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);
  const db = getDb();
  const client = await verifyClient(req, db);
  if (!client) return json({ error: "Non autorisé" }, 401);
  return json({ commandes: await historiqueClient(db, client.user_id) });
});
