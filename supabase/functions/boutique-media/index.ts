// Médias d'une boutique : logo et bannières (jeton vendeur ou admin), QR code Orange Money (admin seulement).
//   GET  [?boutique_id=<uuid> (admin)]                    -> { logo, bannieres: [{ id, url, alt, ordre }], om_qr (admin) }
//   POST { action: "logo", data: <base64>, boutique_id? }  -> remplace le logo
//        { action: "logo_retirer", boutique_id? }
//        { action: "banniere_ajouter", data, alt?, boutique_id? }  (3 maximum)
//        { action: "banniere_retirer", id, boutique_id? }
//        { action: "banniere_ordre", ids: [<uuid>...], boutique_id? }
//        { action: "om_qr", data, boutique_id } | { action: "om_qr_retirer", boutique_id }  (admin : c'est un moyen d'encaissement)
// Un vendeur agit toujours sur SA boutique. Un admin désigne la boutique par boutique_id.
import { exiger } from "../_shared/permissions.ts";
import { env, json, preflight, verifyActeur } from "../_shared/auth.ts";
import { boutiqueParDefaut, getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { detecterImage } from "../_shared/produits.ts";
import { BUCKET_MEDIAS, cheminMedia, MAX_BANNIERES, TAILLE_MEDIA_MAX, texteAlt, urlMedia } from "../_shared/vitrine.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const db = getDb();
  const acteur = await verifyActeur(req, ["staff", "admin"], db, { equipe: true });
  if (!acteur) return json({ error: "Non autorisé" }, 401);
  if (acteur.role === "admin") { const r = await exiger(db, acteur, req.method === "POST" ? "boutiques.modifier" : "boutiques.voir", req.method === "POST"); if (r) return r; }
  const supabaseUrl = env("SUPABASE_URL");

  // deno-lint-ignore no-explicit-any
  let b: any = {};
  if (req.method === "POST") {
    const brut = await req.text();
    if (brut.length > 1_400_000) return json({ error: "Image trop lourde" }, 413);
    try { b = JSON.parse(brut); } catch { return json({ error: "JSON invalide" }, 400); }
  } else if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);

  // Boutique visée : un vendeur n'a pas le choix ; un admin doit la désigner.
  const demandee = req.method === "GET" ? new URL(req.url).searchParams.get("boutique_id") : b?.boutique_id;
  let boutiqueId: string | null;
  if (acteur.role === "admin") {
    if (!demandee || !UUID.test(demandee)) return json({ error: "Boutique requise" }, 400);
    boutiqueId = demandee;
  } else boutiqueId = acteur.boutique_id ?? await boutiqueParDefaut(db);
  if (!boutiqueId) return json({ error: "Aucune boutique associée" }, 409);
  const { data: bq } = await db.from("boutiques").select("id,slug,logo_path").eq("id", boutiqueId).maybeSingle();
  if (!bq?.slug) return json({ error: "Boutique introuvable" }, 404);

  const logoActuel: string | null = bq.logo_path ?? null;   // valeur avant toute modification
  const stockage = db.storage.from(BUCKET_MEDIAS);
  const lister = async () => {
    const { data } = await db.from("boutique_bannieres").select("id,image_path,alt,ordre,actif").eq("boutique_id", bq.id).order("ordre");
    // deno-lint-ignore no-explicit-any
    return (data ?? []).map((x: any) => ({ id: x.id, url: x.image_path, alt: x.alt ?? "", ordre: x.ordre }));
  };
  const supprimerFichier = async (url: string | null) => {
    const chemin = url ? cheminMedia(url, supabaseUrl, bq.slug) : null;
    if (chemin) await stockage.remove([chemin]).catch(() => {});   // meilleur effort : une image orpheline est inoffensive
  };
  // deno-lint-ignore no-explicit-any
  const lireImage = (): { octets: Uint8Array; type: { ext: string; mime: string } } | Response => {
    let octets: Uint8Array;
    try {
      if (typeof b.data !== "string" || !/^[A-Za-z0-9+/=]+$/.test(b.data)) throw new Error("format");
      octets = Uint8Array.from(atob(b.data), (c) => c.charCodeAt(0));
    } catch { return json({ error: "Image invalide" }, 400); }
    if (octets.length < 200 || octets.length > TAILLE_MEDIA_MAX) return json({ error: "Image trop lourde (900 Ko maximum)" }, 413);
    const type = detecterImage(octets);
    if (!type) return json({ error: "Format non accepté (WebP, JPEG ou PNG)" }, 415);
    return { octets, type };
  };

  // Lu à part : le logo et les bannières restent utilisables si la colonne om_qr_path manque encore.
  const lireQr = async (): Promise<string | null> => {
    const { data, error } = await db.from("boutiques").select("om_qr_path").eq("id", bq.id).maybeSingle();
    if (error) console.error("QR Orange Money :", error.message);
    return data?.om_qr_path ?? null;
  };

  if (req.method === "GET") return json({ logo: logoActuel, bannieres: await lister(), ...(acteur.role === "admin" ? { om_qr: await lireQr() } : {}) });

  const action = b?.action;
  if (action === "logo") {
    const img = lireImage(); if (img instanceof Response) return img;
    const chemin = `${bq.slug}/logo-${crypto.randomUUID()}.${img.type.ext}`;
    const { error } = await stockage.upload(chemin, img.octets, { contentType: img.type.mime, upsert: false, cacheControl: "31536000" });
    if (error) { console.error("Envoi logo :", error.message); return json({ error: "Erreur serveur" }, 500); }
    const url = urlMedia(supabaseUrl, chemin);
    const { error: e2 } = await db.from("boutiques").update({ logo_path: url, updated_at: new Date().toISOString() }).eq("id", bq.id);
    if (e2) { console.error("Logo :", e2.message); await stockage.remove([chemin]).catch(() => {}); return json({ error: "Erreur serveur" }, 500); }
    await supprimerFichier(logoActuel);
    await journaliser(db, acteur, "media.logo", "boutique", bq.id, { logo: logoActuel }, { logo: url }, bq.id);
    return json({ ok: true, url }, 201);
  }
  if (action === "logo_retirer") {
    await db.from("boutiques").update({ logo_path: null, updated_at: new Date().toISOString() }).eq("id", bq.id);
    await supprimerFichier(logoActuel);
    await journaliser(db, acteur, "media.logo", "boutique", bq.id, { logo: logoActuel }, { logo: null }, bq.id);
    return json({ ok: true });
  }
  if (action === "om_qr" || action === "om_qr_retirer") {
    // Comme le lien Wave et le numéro Orange Money : l'argent des clients en dépend, le vendeur ne le change pas seul.
    if (acteur.role !== "admin") return json({ error: "Le QR code Orange Money se change dans l'administration", code: "reserve_admin" }, 403);
    const avant = await lireQr();
    let url: string | null = null, chemin = "";
    if (action === "om_qr") {
      const img = lireImage(); if (img instanceof Response) return img;
      chemin = `${bq.slug}/omqr-${crypto.randomUUID()}.${img.type.ext}`;
      const { error } = await stockage.upload(chemin, img.octets, { contentType: img.type.mime, upsert: false, cacheControl: "31536000" });
      if (error) { console.error("Envoi QR Orange Money :", error.message); return json({ error: "Erreur serveur" }, 500); }
      url = urlMedia(supabaseUrl, chemin);
    }
    const { error } = await db.from("boutiques").update({ om_qr_path: url, updated_at: new Date().toISOString() }).eq("id", bq.id);
    if (error) {
      console.error("QR Orange Money :", error.message);
      if (chemin) await stockage.remove([chemin]).catch(() => {});
      return json({ error: "Erreur serveur" }, 500);
    }
    // L'ancien fichier est gardé : le journal permet de retrouver quel QR code était affiché.
    await journaliser(db, acteur, "media.om_qr", "boutique", bq.id, { om_qr: avant }, { om_qr: url }, bq.id);
    return json({ ok: true, url }, url ? 201 : 200);
  }
  if (action === "banniere_ajouter") {
    const alt = texteAlt(b.alt); if (alt === null) return json({ error: "Description invalide (120 caractères, sans balise)" }, 400);
    const existantes = await lister();
    if (existantes.length >= MAX_BANNIERES) return json({ error: `${MAX_BANNIERES} bannières maximum : retirez-en une d'abord` }, 409);
    const img = lireImage(); if (img instanceof Response) return img;
    const chemin = `${bq.slug}/banniere-${crypto.randomUUID()}.${img.type.ext}`;
    const { error } = await stockage.upload(chemin, img.octets, { contentType: img.type.mime, upsert: false, cacheControl: "31536000" });
    if (error) { console.error("Envoi bannière :", error.message); return json({ error: "Erreur serveur" }, 500); }
    const url = urlMedia(supabaseUrl, chemin);
    const ordre = existantes.length ? Math.max(...existantes.map((x: { ordre: number }) => x.ordre)) + 1 : 0;
    const { data, error: e2 } = await db.from("boutique_bannieres").insert({ boutique_id: bq.id, image_path: url, alt: alt || null, ordre }).select("id");
    if (e2 || !data?.[0]?.id) { console.error("Bannière :", e2?.message); await stockage.remove([chemin]).catch(() => {}); return json({ error: "Erreur serveur" }, 500); }
    await journaliser(db, acteur, "media.banniere", "boutique", bq.id, null, { ajoutee: data[0].id, url }, bq.id);
    return json({ ok: true, id: data[0].id, url }, 201);
  }
  if (action === "banniere_retirer") {
    if (typeof b.id !== "string" || !UUID.test(b.id)) return json({ error: "Bannière invalide" }, 400);
    const { data } = await db.from("boutique_bannieres").select("id,image_path").eq("id", b.id).eq("boutique_id", bq.id).maybeSingle();
    if (!data) return json({ error: "Bannière introuvable" }, 404);
    await db.from("boutique_bannieres").delete().eq("id", b.id).eq("boutique_id", bq.id);
    await supprimerFichier(data.image_path);
    await journaliser(db, acteur, "media.banniere", "boutique", bq.id, { retiree: b.id, url: data.image_path }, null, bq.id);
    return json({ ok: true });
  }
  if (action === "banniere_ordre") {
    const existantes = await lister();
    const ids: unknown = b.ids;
    if (!Array.isArray(ids) || ids.length !== existantes.length
      || new Set(ids).size !== ids.length || ids.some((i: unknown) => !existantes.some((x: { id: string }) => x.id === i))) {
      return json({ error: "Ordre invalide" }, 400);
    }
    for (let i = 0; i < ids.length; i++) await db.from("boutique_bannieres").update({ ordre: i }).eq("id", ids[i]).eq("boutique_id", bq.id);
    await journaliser(db, acteur, "media.banniere", "boutique", bq.id, null, { ordre: ids }, bq.id);
    return json({ ok: true });
  }
  return json({ error: "Action inconnue" }, 400);
});
