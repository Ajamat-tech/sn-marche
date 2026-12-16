// Visuels de la plateforme (jeton admin) : logo, bannières, affiches et photos de catégories.
//   POST { action: "image", type: "logo"|"logo_sombre"|"banniere"|"portrait"|"affiche"|"categorie", data: <base64> } -> { url }
//   POST { action: "supprimer", url } -> retire un fichier envoyé par cette fonction.
// Le contenu (adresses, descriptions, ordre) est enregistré dans la section « visuels » par admin-contenu.
import { exiger } from "../_shared/permissions.ts";
import { env, json, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { detecterImage } from "../_shared/produits.ts";
import { BUCKET_MEDIAS, TAILLE_MEDIA_MAX, urlMedia } from "../_shared/vitrine.ts";

const TYPES = new Set(["logo", "logo_sombre", "banniere", "portrait", "affiche", "categorie"]);
const FICHIER = /^_plateforme\/(logo|logo_sombre|banniere|portrait|affiche|categorie)-[0-9a-f-]{36}\.(webp|jpg|png)$/;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const db = getDb();
  const acteur = await verifyActeur(req, ["admin"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);
  { const r = await exiger(db, acteur, "contenu.modifier", true); if (r) return r; }
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  const brut = await req.text();
  if (brut.length > 1_300_000) return json({ error: "Image trop lourde" }, 413);
  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = JSON.parse(brut); } catch { return json({ error: "JSON invalide" }, 400); }

  const supabaseUrl = env("SUPABASE_URL");
  const stockage = db.storage.from(BUCKET_MEDIAS);

  if (b?.action === "supprimer") {
    const url = typeof b.url === "string" ? b.url : "";
    const base = urlMedia(supabaseUrl, "");
    if (!url.startsWith(base)) return json({ error: "Fichier invalide" }, 400);
    const chemin = url.slice(base.length);
    if (!FICHIER.test(chemin)) return json({ error: "Fichier invalide" }, 400);
    const { error } = await stockage.remove([chemin]);
    if (error) { console.error("Visuel supprimer :", error.message); return json({ error: "Erreur serveur" }, 500); }
    await journaliser(db, acteur, "visuel.supprime", "contenu_site", chemin, { url }, null);
    return json({ ok: true });
  }

  if (b?.action !== "image" || typeof b.type !== "string" || !TYPES.has(b.type)) return json({ error: "Type de visuel invalide" }, 400);
  let octets: Uint8Array;
  try {
    if (typeof b.data !== "string" || !/^[A-Za-z0-9+/=]+$/.test(b.data)) throw new Error("format");
    octets = Uint8Array.from(atob(b.data), (c) => c.charCodeAt(0));
  } catch { return json({ error: "Image invalide" }, 400); }
  if (octets.length < 200 || octets.length > TAILLE_MEDIA_MAX) return json({ error: "Image trop lourde (900 Ko maximum)" }, 413);
  const type = detecterImage(octets);
  if (!type) return json({ error: "Format non accepté (WebP, JPEG ou PNG)" }, 415);

  const chemin = `_plateforme/${b.type}-${crypto.randomUUID()}.${type.ext}`;
  const { error } = await stockage.upload(chemin, octets, { contentType: type.mime, upsert: false, cacheControl: "31536000" });
  if (error) { console.error("Visuel :", error.message); return json({ error: "Erreur serveur" }, 500); }
  const url = urlMedia(supabaseUrl, chemin);
  await journaliser(db, acteur, "visuel.ajoute", "contenu_site", b.type, null, { url });
  return json({ ok: true, url }, 201);
});
