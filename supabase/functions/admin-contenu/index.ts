// Contenu du site (jeton admin). GET -> toutes les sections ; POST { section, valeur } -> remplace une section.
import { exiger } from "../_shared/permissions.ts";
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { fusionner, SECTIONS, validerSection } from "../_shared/contenu.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const db = getDb();
  const acteur = await verifyActeur(req, ["admin"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);

  { const r = await exiger(db, acteur, req.method === "POST" ? "contenu.modifier" : "contenu.voir", req.method === "POST"); if (r) return r; }
  const { data } = await db.from("contenu_site").select("cle,valeur,maj_le,maj_par");
  if (req.method === "GET") {
    return json({ contenu: fusionner(data ?? []), maj: Object.fromEntries((data ?? []).map((l: { cle: string; maj_le: string; maj_par: string }) => [l.cle, { le: l.maj_le, par: l.maj_par }])) });
  }
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }
  if (!(SECTIONS as readonly string[]).includes(b?.section)) return json({ error: "Section inconnue" }, 400);
  const r = validerSection(b.section, b.valeur);
  if (!r.ok) return json({ error: r.erreur }, 400);

  const avant = fusionner(data ?? [])[b.section as typeof SECTIONS[number]];
  const { error } = await db.from("contenu_site").upsert(
    { cle: b.section, valeur: r.valeur, maj_le: new Date().toISOString(), maj_par: acteur.nom }, { onConflict: "cle" });
  if (error) { console.error("Contenu :", error.message); return json({ error: "Erreur serveur" }, 500); }
  await journaliser(db, acteur, "contenu.modifie", "contenu_site", b.section, avant, r.valeur);
  return json({ ok: true, valeur: r.valeur });
});
