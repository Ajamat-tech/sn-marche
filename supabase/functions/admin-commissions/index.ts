// Commissions (jeton admin) :
//   GET  /admin-commissions                -> { a_relever: [par boutique], releves: [...] }
//   GET  /admin-commissions?releve=<uuid>  -> détail d'un relevé + message WhatsApp
//   POST { action: "emettre", boutique_id, jusqu_au?, echeance_jours? }
//   POST { action: "regler",  releve_id, mode, reference?, note? }
//   POST { action: "annuler", releve_id, motif? }
import { exiger } from "../_shared/permissions.ts";
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { messageReleve } from "../_shared/releves.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MODES = ["wave", "orange_money", "especes", "autre"];
const txt = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const db = getDb();
  const acteur = await verifyActeur(req, ["admin"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);

  if (req.method === "GET") {
    { const r = await exiger(db, acteur, "finance.voir"); if (r) return r; }
    const u = new URL(req.url);
    const releveId = u.searchParams.get("releve");
    if (releveId) {
      if (!UUID.test(releveId)) return json({ error: "Relevé invalide" }, 400);
      const { data: r } = await db.from("releves_commission").select("*").eq("id", releveId).maybeSingle();
      if (!r) return json({ error: "Relevé introuvable" }, 404);
      const [{ data: b }, { data: lignes }, { data: param }] = await Promise.all([
        db.from("boutiques").select("nom_public").eq("id", r.boutique_id).maybeSingle(),
        db.from("commissions").select("sous_commande_id,base_eligible_xof,taux_snapshot,montant_commission_xof").eq("releve_id", r.id),
        db.from("parametres").select("valeur").eq("cle", "commission_paiement").maybeSingle(),
      ]);
      // deno-lint-ignore no-explicit-any
      const ids = ((lignes ?? []) as any[]).map((l) => l.sous_commande_id);
      const { data: scs } = ids.length ? await db.from("sous_commandes").select("id,reference").in("id", ids) : { data: [] };
      // deno-lint-ignore no-explicit-any
      const refs = new Map(((scs ?? []) as any[]).map((s) => [s.id, s.reference]));
      // deno-lint-ignore no-explicit-any
      const detail = ((lignes ?? []) as any[]).map((l) => ({
        reference: refs.get(l.sous_commande_id) ?? "", base_xof: l.base_eligible_xof, taux: l.taux_snapshot, commission_xof: l.montant_commission_xof,
      }));
      const destination = typeof param?.valeur === "string" ? param.valeur : "";
      return json({ releve: r, boutique: b?.nom_public ?? "", lignes: detail, message: messageReleve(r, b?.nom_public ?? "", detail, destination) });
    }

    const [{ data: elig, error: e1 }, { data: releves, error: e2 }, { data: boutiques }] = await Promise.all([
      db.from("commissions_eligibles").select("boutique_id,base_eligible_xof,montant_commission_xof"),
      db.from("releves_commission").select("*").order("created_at", { ascending: false }).limit(200),
      db.from("boutiques").select("id,nom_public,slug,plan_code"),
    ]);
    if (e1 || e2) { console.error("Commissions :", (e1 ?? e2)?.message); return json({ error: "Erreur serveur" }, 500); }
    // deno-lint-ignore no-explicit-any
    const noms = new Map(((boutiques ?? []) as any[]).map((b) => [b.id, b]));
    const cumul = new Map<string, { nb: number; base: number; montant: number }>();
    // deno-lint-ignore no-explicit-any
    for (const e of (elig ?? []) as any[]) {
      const c = cumul.get(e.boutique_id) ?? { nb: 0, base: 0, montant: 0 };
      c.nb++; c.base += e.base_eligible_xof ?? 0; c.montant += e.montant_commission_xof ?? 0;
      cumul.set(e.boutique_id, c);
    }
    const aujourdhui = new Date().toISOString().slice(0, 10);
    return json({
      a_relever: [...cumul.entries()].map(([id, c]) => ({
        boutique_id: id, boutique: noms.get(id)?.nom_public ?? id, plan: noms.get(id)?.plan_code ?? null,
        nb_commandes: c.nb, base_xof: c.base, montant_xof: c.montant,
      })).sort((a, b) => b.montant_xof - a.montant_xof),
      // deno-lint-ignore no-explicit-any
      releves: ((releves ?? []) as any[]).map((r) => ({
        ...r, boutique: noms.get(r.boutique_id)?.nom_public ?? "", en_retard: r.statut === "emis" && r.echeance && r.echeance < aujourdhui,
      })),
    });
  }

  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }
  const action = txt(b?.action, 10);

  if (["emettre", "annuler"].includes(action)) { const r = await exiger(db, acteur, "finance.emettre", true); if (r) return r; }
  if (action === "regler") { const r = await exiger(db, acteur, "finance.regler", true); if (r) return r; }

  if (action === "emettre") {
    const boutiqueId = txt(b.boutique_id, 36);
    if (!UUID.test(boutiqueId)) return json({ error: "Boutique invalide" }, 400);
    const jusquAu = txt(b.jusqu_au, 10) || new Date().toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(jusquAu) || Number.isNaN(Date.parse(jusquAu))) return json({ error: "Date invalide" }, 400);
    const jours = Number.isInteger(b.echeance_jours) ? Math.min(Math.max(b.echeance_jours, 0), 60) : 7;
    const { data, error } = await db.rpc("emettre_releve_commission", {
      p_boutique_id: boutiqueId, p_jusqu_au: jusquAu, p_echeance_jours: jours, p_acteur: acteur.nom || acteur.sub,
    });
    if (error) {
      if ((error.message ?? "").includes("AUCUNE_COMMISSION")) return json({ error: "Aucune commission livrée à relever pour cette boutique", code: "aucune" }, 409);
      if ((error.message ?? "").includes("BOUTIQUE_INTROUVABLE")) return json({ error: "Boutique introuvable" }, 404);
      console.error("Émission relevé :", error.message); return json({ error: "Erreur serveur" }, 500);
    }
    await journaliser(db, acteur, "releve.emis", "releve_commission", data?.id ?? null, null, data, boutiqueId);
    return json({ ok: true, ...data }, 201);
  }

  const releveId = txt(b?.releve_id, 36);
  if (!UUID.test(releveId)) return json({ error: "Relevé invalide" }, 400);
  const { data: avant } = await db.from("releves_commission").select("id,reference,boutique_id,statut,montant_xof").eq("id", releveId).maybeSingle();
  if (!avant) return json({ error: "Relevé introuvable" }, 404);

  if (action === "regler") {
    const mode = txt(b.mode, 20);
    if (!MODES.includes(mode)) return json({ error: "Mode de règlement invalide" }, 400);
    const reference = txt(b.reference, 80);
    if (mode !== "especes" && !reference) return json({ error: "La référence du paiement est obligatoire" }, 400);
    const { data, error } = await db.rpc("regler_releve_commission", { p_releve_id: releveId, p_mode: mode, p_reference: reference, p_note: txt(b.note, 200) });
    if (error) {
      if ((error.message ?? "").includes("RELEVE_NON_REGLABLE")) return json({ error: "Ce relevé ne peut pas être réglé", code: "non_reglable" }, 409);
      console.error("Règlement relevé :", error.message); return json({ error: "Erreur serveur" }, 500);
    }
    if (!data?.deja) await journaliser(db, acteur, "releve.regle", "releve_commission", releveId, { statut: avant.statut }, { statut: "regle", mode, reference, montant_xof: avant.montant_xof }, avant.boutique_id);
    return json({ ok: true, inchange: data?.deja === true });
  }

  if (action === "annuler") {
    const { data, error } = await db.rpc("annuler_releve_commission", { p_releve_id: releveId, p_motif: txt(b.motif, 200) });
    if (error) {
      if ((error.message ?? "").includes("RELEVE_NON_ANNULABLE")) return json({ error: "Un relevé réglé ne peut pas être annulé", code: "non_annulable" }, 409);
      console.error("Annulation relevé :", error.message); return json({ error: "Erreur serveur" }, 500);
    }
    if (!data?.deja) await journaliser(db, acteur, "releve.annule", "releve_commission", releveId, { statut: avant.statut }, { statut: "annule", motif: txt(b.motif, 200) }, avant.boutique_id);
    return json({ ok: true, inchange: data?.deja === true });
  }
  return json({ error: "Action invalide" }, 400);
});
