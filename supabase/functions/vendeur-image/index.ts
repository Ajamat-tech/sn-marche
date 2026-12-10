// POST /vendeur-image {data: <base64>} -> {ok, url}
// Envoie une photo de produit dans le bucket public « produits-images », sous le dossier du slug de la boutique.
import { env, json, preflight, verifyActeur } from "../_shared/auth.ts";
import { boutiqueParDefaut, getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { detecterImage, TAILLE_IMAGE_MAX } from "../_shared/produits.ts";

const MAX_PAR_BOUTIQUE = 400;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  const db = getDb();
  const acteur = await verifyActeur(req, ["staff", "admin"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);

  const boutiqueId = acteur.boutique_id ?? await boutiqueParDefaut(db);
  if (!boutiqueId) return json({ error: "Aucune boutique associée" }, 409);
  const { data: b } = await db.from("boutiques").select("id,slug,statut").eq("id", boutiqueId).maybeSingle();
  if (!b?.slug) return json({ error: "Boutique introuvable" }, 404);

  const brut = await req.text();
  if (brut.length > 1_100_000) return json({ error: "Image trop lourde" }, 413);
  let octets: Uint8Array;
  try {
    const d = JSON.parse(brut)?.data;
    if (typeof d !== "string" || !/^[A-Za-z0-9+/=]+$/.test(d)) throw new Error("format");
    octets = Uint8Array.from(atob(d), (c) => c.charCodeAt(0));
  } catch { return json({ error: "Image invalide" }, 400); }
  if (octets.length < 200 || octets.length > TAILLE_IMAGE_MAX) {
    return json({ error: "Image trop lourde (700 Ko maximum)" }, 413);
  }
  const type = detecterImage(octets);
  if (!type) return json({ error: "Format non accepté (WebP, JPEG ou PNG)" }, 415);

  const stockage = db.storage.from("produits-images");
  const { data: existants } = await stockage.list(b.slug, { limit: MAX_PAR_BOUTIQUE + 1 });
  if ((existants?.length ?? 0) > MAX_PAR_BOUTIQUE) return json({ error: "Limite d'images atteinte pour cette boutique" }, 409);

  const chemin = `${b.slug}/${crypto.randomUUID()}.${type.ext}`;
  const { error } = await stockage.upload(chemin, octets, { contentType: type.mime, upsert: false, cacheControl: "31536000" });
  if (error) { console.error("Envoi image :", error.message); return json({ error: "Erreur serveur" }, 500); }

  const url = `${env("SUPABASE_URL").replace(/\/$/, "")}/storage/v1/object/public/produits-images/${chemin}`;
  await journaliser(db, acteur, "image.envoyee", "produit_image", null, null, { chemin, taille: octets.length }, boutiqueId);
  return json({ ok: true, url }, 201);
});
