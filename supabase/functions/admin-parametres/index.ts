// Réglages de la boutique (jeton admin) : GET -> tous les réglages ; POST -> mise à jour partielle.
//   frais_zone_a, frais_zone_b, boutique_ouverte, message_fermeture, horaire_debut, horaire_fin, jours_fermes
import { exiger } from "../_shared/permissions.ts";
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb, lireParametres } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";

const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;
const frais = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 50_000;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const acteur = await verifyActeur(req, ["admin"], getDb());
  if (!acteur) return json({ error: "Non autorisé" }, 401);
  const db = getDb();

  if (req.method === "GET") {
    const r = await exiger(db, acteur, "parametres.voir"); if (r) return r;
    return json(await lireParametres(db));
  }
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  { const r = await exiger(db, acteur, "parametres.modifier", true); if (r) return r; }

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }

  const rows: { cle: string; valeur: unknown }[] = [];
  const set = (cle: string, valeur: unknown) => rows.push({ cle, valeur });
  for (const k of ["frais_zone_a", "frais_zone_b"]) if (k in b) { if (!frais(b[k])) return json({ error: "Frais invalides" }, 400); set(k, b[k]); }
  if ("boutique_ouverte" in b) { if (typeof b.boutique_ouverte !== "boolean") return json({ error: "Valeur invalide" }, 400); set("boutique_ouverte", b.boutique_ouverte); }
  if ("message_fermeture" in b) { if (typeof b.message_fermeture !== "string") return json({ error: "Message invalide" }, 400); set("message_fermeture", b.message_fermeture.trim().slice(0, 200)); }
  if ("jours_fermes" in b) {
    const j = b.jours_fermes;
    if (!Array.isArray(j) || j.some((x: unknown) => !Number.isInteger(x) || (x as number) < 0 || (x as number) > 6)) return json({ error: "Jours invalides" }, 400);
    set("jours_fermes", [...new Set(j)].sort());
  }
  if ("horaire_debut" in b || "horaire_fin" in b) {
    const cur = await lireParametres(db);
    const debut = b.horaire_debut ?? cur.horaire_debut, fin = b.horaire_fin ?? cur.horaire_fin;
    if (!HEURE.test(String(debut)) || !HEURE.test(String(fin)) || debut >= fin) return json({ error: "Horaires invalides (début avant fin)" }, 400);
    set("horaire_debut", debut); set("horaire_fin", fin);
  }
  if (!rows.length) return json({ error: "Aucun réglage fourni" }, 400);

  const avantTous = await lireParametres(db);
  const { error } = await db.from("parametres").upsert(rows, { onConflict: "cle" });
  if (error) { console.error("Paramètres :", error.message); return json({ error: "Erreur serveur" }, 500); }
  // deno-lint-ignore no-explicit-any
  const avant: Record<string, unknown> = {}, apres: Record<string, unknown> = {};
  for (const r of rows) { avant[r.cle] = (avantTous as any)[r.cle]; apres[r.cle] = r.valeur; }
  await journaliser(db, acteur, "parametres.modifie", "parametres", null, avant, apres);
  return json({ ok: true });
});
