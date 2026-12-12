// POST /boutique-image {boutique_id, type: "logo"|"banniere", data: <base64>}
// Envoie le logo ou la bannière d'une boutique dans le bucket public « boutiques-images ».
import { env, json, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { detecterImage } from "../_shared/produits.ts";

const BUCKET = "boutiques-images";
const TAILLE_MAX = 900 * 1024;
const COLONNES = { logo: "logo_path", banniere: "banniere_path" } as const;
type TypeImage = keyof typeof COLONNES;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  const db = getDb();
  const acteur = await verifyActeur(req, ["admin", "staff"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);

  // deno-lint-ignore no-explicit-any
  let corps: any;
  try { corps = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }
  if (!corps || typeof corps !== "object" || Array.isArray(corps)) return json({ error: "JSON invalide" }, 400);

  const type = corps.type as TypeImage;
  if (!Object.hasOwn(COLONNES, type)) return json({ error: "Type d'image invalide" }, 400);
  const demandee = typeof corps.boutique_id === "string" ? corps.boutique_id.trim() : "";
  if (acteur.role === "staff" && demandee && demandee !== acteur.boutique_id) {
    return json({ error: "Boutique non autorisée" }, 403);
  }
  const boutiqueId = acteur.role === "staff" ? acteur.boutique_id : demandee;
  if (!boutiqueId) return json({ error: "Boutique requise" }, 400);

  const { data: b } = await db.from("boutiques")
    .select("id,slug,logo_path,banniere_path").eq("id", boutiqueId).maybeSingle();
  if (!b?.slug) return json({ error: "Boutique introuvable" }, 404);

  const brut = typeof corps.data === "string" ? corps.data : "";
  if (!brut || !/^[A-Za-z0-9+/=]+$/.test(brut)) return json({ error: "Image invalide" }, 400);
  if (brut.length > 1_500_000) return json({ error: "Image trop lourde" }, 413);
  let octets: Uint8Array;
  try {
    octets = Uint8Array.from(atob(brut), (c) => c.charCodeAt(0));
  } catch { return json({ error: "Image invalide" }, 400); }
  if (octets.length < 200 || octets.length > TAILLE_MAX) {
    return json({ error: "Image trop lourde (900 Ko maximum)" }, 413);
  }
  const mime = detecterImage(octets);
  if (!mime) return json({ error: "Format non accepté (WebP, JPEG ou PNG)" }, 415);

  const chemin = `${b.slug}/${type}-${Date.now()}.${mime.ext}`;
  const stockage = db.storage.from(BUCKET);
  const { error } = await stockage.upload(chemin, octets, {
    contentType: mime.mime, upsert: false, cacheControl: "31536000",
  });
  if (error) {
    console.error("Envoi image boutique :", error.message);
    return json({ error: "Erreur serveur" }, 500);
  }

  const url = `${env("SUPABASE_URL").replace(/\/$/, "")}/storage/v1/object/public/${BUCKET}/${chemin}`;
  const colonne = COLONNES[type];
  const { error: eMaj } = await db.from("boutiques")
    .update({ [colonne]: url, updated_at: new Date().toISOString() }).eq("id", boutiqueId);
  if (eMaj) {
    console.error("Mise à jour boutique :", eMaj.message);
    await stockage.remove([chemin]).catch(() => {});
    return json({ error: "Erreur serveur" }, 500);
  }

  const ancien = type === "logo" ? b.logo_path : b.banniere_path;
  const prefixe = `${env("SUPABASE_URL").replace(/\/$/, "")}/storage/v1/object/public/${BUCKET}/`;
  if (typeof ancien === "string" && ancien.startsWith(prefixe)) {
    await stockage.remove([ancien.slice(prefixe.length)]).catch(() => {});
  }

  await journaliser(db, acteur, `boutique.${type}`, "boutique", boutiqueId, null, {
    chemin, taille: octets.length,
  }, boutiqueId);
  return json({ ok: true, url }, 201);
});
