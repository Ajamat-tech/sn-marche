// GET /suivi?id=CMD-XXXX&tel=1234 : statut d'une commande pour le client (public).
// Le client doit connaître le numéro de commande ET les 4 derniers chiffres de son téléphone.
// Réponse minimale : aucune adresse ni nom n'est renvoyé.
import { clientIp, json, preflight } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";

const MAX_REQUETES = 30; // par adresse IP et par 10 minutes

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);

  const q = new URL(req.url).searchParams;
  const id = (q.get("id") ?? "").trim().toUpperCase();
  const tel = (q.get("tel") ?? "").trim();
  if (!/^CMD-[A-Z0-9]{4,14}$/.test(id) || !/^\d{4}$/.test(tel)) {
    return json({ error: "Numéro de commande ou 4 derniers chiffres invalides" }, 400);
  }

  const db = getDb();
  const cle = `suivi:${clientIp(req)}`;
  const depuis = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count } = await db.from("login_attempts").select("id", { count: "exact", head: true }).eq("ip", cle).gte("created_at", depuis);
  if ((count ?? 0) >= MAX_REQUETES) return json({ error: "Trop de recherches. Réessayez dans quelques minutes." }, 429);
  await db.from("login_attempts").insert({ ip: cle });

  const { data } = await db.from("commandes").select("*").eq("id", id);
  const c = data && data[0];
  const chiffres = c ? String(c.tel).replace(/\D/g, "") : "";
  if (!c || chiffres.slice(-4) !== tel) return json({ error: "Commande introuvable" }, 404); // même réponse dans les deux cas

  return json({
    id: c.id, statut: c.statut, date: c.created_at, heure: c.heure, total: c.total,
    motif: c.statut === "annulee" ? (c.motif_annulation ?? null) : null,
    // deno-lint-ignore no-explicit-any
    articles: (c.panier ?? []).map((p: any) => ({ name: p.name, quantity: p.quantity })),
  });
});
