// POST /client-avis : note une boutique (1 à 5) après réception de la sous-commande.
import { clientIp, json, preflight } from "../_shared/auth.ts";
import { tentatives, verifyClient } from "../_shared/client.ts";
import { getDb } from "../_shared/db.ts";

const MAX_PAR_IP = 20, FENETRE = 10;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  const db = getDb();
  const client = await verifyClient(req, db);
  if (!client) return json({ error: "Non autorisé" }, 401);

  const cle = `avis:${clientIp(req)}`;
  if (await tentatives(db, cle, FENETRE) >= MAX_PAR_IP) {
    return json({ error: "Trop de tentatives. Réessayez dans quelques minutes." }, 429);
  }
  const refuser = async (reponse: Response) => {
    await db.from("login_attempts").insert({ ip: cle });
    return reponse;
  };

  let body;
  try { body = await req.json(); } catch { return await refuser(json({ error: "JSON invalide" }, 400)); }
  const sousCommandeId = typeof body?.sous_commande_id === "string" ? body.sous_commande_id.trim() : "";
  const note = body?.note;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sousCommandeId)) return await refuser(json({ error: "Sous-commande invalide" }, 400));
  if (!Number.isInteger(note) || note < 1 || note > 5) return await refuser(json({ error: "La note doit être comprise entre 1 et 5" }, 400));
  let commentaire: string | null = null;
  if (body?.commentaire !== undefined && body?.commentaire !== null) {
    if (typeof body.commentaire !== "string") return await refuser(json({ error: "Commentaire invalide" }, 400));
    const texte = body.commentaire.replace(/\r\n?/g, "\n").trim();
    if (texte.includes("\u0000")) return await refuser(json({ error: "Commentaire invalide" }, 400));
    if (texte.length > 500) return await refuser(json({ error: "Le commentaire ne doit pas dépasser 500 caractères" }, 400));
    commentaire = texte || null;
  }

  const { data: sc } = await db.from("sous_commandes")
    .select("id,boutique_id,commande_principale_id,statut")
    .eq("id", sousCommandeId)
    .maybeSingle();
  if (!sc) return await refuser(json({ error: "Commande introuvable" }, 404));

  const { data: parent } = await db.from("commandes_principales")
    .select("client_user_id")
    .eq("id", sc.commande_principale_id)
    .maybeSingle();
  if (!parent || parent.client_user_id !== client.user_id) {
    return await refuser(json({ error: "Cette commande ne vous appartient pas" }, 403));
  }
  if (sc.statut !== "livree") {
    return await refuser(json({ error: "Vous pourrez noter la boutique une fois la commande livrée" }, 409));
  }

  const { data: existante } = await db.from("evaluations")
    .select("id")
    .eq("sous_commande_id", sc.id)
    .eq("auteur_type", "client")
    .eq("cible_type", "boutique")
    .maybeSingle();
  if (existante) return await refuser(json({ error: "Cette commande a déjà été notée" }, 409));

  const { error } = await db.from("evaluations").insert({
    sous_commande_id: sc.id,
    auteur_type: "client",
    auteur_user_id: client.user_id,
    cible_type: "boutique",
    cible_boutique_id: sc.boutique_id,
    note,
    commentaire,
    visibilite: "public",
    statut: "en_attente",
  });
  if (error) {
    if (String(error.code ?? "") === "23505") return await refuser(json({ error: "Cette commande a déjà été notée" }, 409));
    console.error("client-avis :", error.message);
    return json({ error: "Enregistrement impossible" }, 500);
  }
  return json({ ok: true, note, commentaire: commentaire !== null, statut: "en_attente" }, 201);
});
