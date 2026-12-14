// POST /vendeur-statut {id, statut, motif?} (staff ou admin).
// Machine à états :
//   nouvelle -> preparation -> livraison -> livree          (staff et admin)
//   toute commande non terminée -> annulee, motif obligatoire (staff et admin)
//   corrections (admin seulement) : retour d'une étape en arrière, annulee -> nouvelle
// Les sous-commandes marketplace (SMC-…) suivent la même machine à états côté interface vendeur.
import { exiger } from "../_shared/permissions.ts";
import { json, preflight, verifyActeur, type Profil } from "../_shared/auth.ts";
import { boutiqueParDefaut, getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";

const STATUTS = ["nouvelle", "preparation", "livraison", "livree", "annulee"];
const SUIVANT: Record<string, string> = { nouvelle: "preparation", preparation: "livraison", livraison: "livree" };
const PRECEDENT: Record<string, string> = { preparation: "nouvelle", livraison: "preparation", livree: "livraison", annulee: "nouvelle" };
/** Statuts marketplace -> statuts de l'interface vendeur historique. */
function statutAffichage(statut: string): string {
  if (statut === "livree") return "livree";
  if (statut === "en_livraison" || statut === "prete") return "livraison";
  if (["annulee", "refusee", "echec"].includes(statut)) return "annulee";
  if (["acceptee", "preparation"].includes(statut)) return "preparation";
  return "nouvelle";
}

/** Statuts de l'interface vendeur -> statuts marketplace. */
function statutMarketplace(statut: string): string {
  if (statut === "livraison") return "en_livraison";
  return statut;
}

export function transitionPermise(de: string, vers: string, role: Profil): boolean {
  if (vers === "annulee") return de !== "livree" && de !== "annulee";
  if (SUIVANT[de] === vers) return true;
  return role === "admin" && PRECEDENT[de] === vers;
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  const db = getDb();
  const acteur = await verifyActeur(req, ["staff", "admin"], db, { equipe: true });
  if (!acteur) return json({ error: "Non autorisé" }, 401);
  if (acteur.role === "admin") { const r = await exiger(db, acteur, "commandes.gerer", true); if (r) return r; }

  let id = "", statut = "", motif = "";
  try {
    const b = await req.json();
    id = String(b.id ?? ""); statut = String(b.statut ?? "");
    motif = typeof b.motif === "string" ? b.motif.trim().slice(0, 200) : "";
  } catch { return json({ error: "JSON invalide" }, 400); }
  if (!/^(CMD|SMC)-[A-Z0-9]{4,14}$/.test(id) || !STATUTS.includes(statut)) return json({ error: "Données invalides" }, 400);

  if (id.startsWith("SMC-")) {
    const { data: cur } = await db.from("sous_commandes").select("*").eq("reference", id);
    const sc = cur?.[0];
    if (!sc) return json({ error: "Commande introuvable" }, 404);
    const boutiqueId = acteur.boutique_id ?? await boutiqueParDefaut(db);
    if (acteur.role !== "admin" && boutiqueId && sc.boutique_id !== boutiqueId) {
      return json({ error: "Non autorisé" }, 403);
    }
    const de = statutAffichage(sc.statut);
    if (de === statut) return json({ ok: true, inchange: true }); // idempotent (double clic)
    if (!transitionPermise(de, statut, acteur.role)) {
      return json({ error: `Passage de « ${de} » à « ${statut} » non autorisé`, code: "transition_interdite" }, 409);
    }
    if (statut === "annulee" && !motif) return json({ error: "Le motif d'annulation est obligatoire", code: "motif_requis" }, 400);

    const { data: paiements } = await db.from("paiements")
      .select("id,mode_paiement,statut,motif_rejet").eq("sous_commande_id", sc.id)
      .order("created_at", { ascending: false }).limit(1);
    const paiement = paiements?.[0];
    if (paiement && paiement.mode_paiement !== "especes_livraison" && paiement.statut !== "confirme"
      && acteur.role !== "admin" && ["preparation", "livraison", "livree"].includes(statut)) {
      const rejete = ["echec", "annule"].includes(paiement.statut);
      return json({
        error: rejete
          ? "Paiement rejeté : vérifiez avec le client avant d'avancer cette commande."
          : "Vérifiez le paiement Wave avant d'avancer cette commande.",
        code: "paiement_non_verifie",
      }, 409);
    }

    if (statut === "annulee") {
      // Annulation atomique : statut, libération du stock, paiements et parent.
      const { data: annulation, error: eAnnulation } = await db.rpc("annuler_sous_commande_marketplace", {
        p_sous_commande_id: sc.id,
        p_motif: motif,
      });
      if (eAnnulation) {
        const msg = eAnnulation.message ?? "";
        if (msg.includes("SOUS_COMMANDE_LIVREE")) {
          return json({ error: "Une commande livrée ne peut pas être annulée", code: "transition_interdite" }, 409);
        }
        if (msg.includes("SOUS_COMMANDE_INTROUVABLE")) {
          return json({ error: "Commande introuvable" }, 404);
        }
        console.error("Annulation marketplace :", msg);
        return json({ error: "Erreur serveur" }, 500);
      }
      // deno-lint-ignore no-explicit-any
      const resultat = (annulation ?? {}) as any;
      if (resultat.deja) return json({ ok: true, inchange: true, source: "marketplace" });

      const { error: eEvent } = await db.from("sous_commande_evenements").insert({
        sous_commande_id: sc.id,
        acteur_user_id: null,
        acteur_type: acteur.role,
        evenement: "statut_modifie",
        ancien_statut: sc.statut,
        nouveau_statut: "annulee",
        details: {
          motif,
          par_compte: acteur.sub,
          par_nom: acteur.nom,
          liberations: resultat.liberations ?? [],
        },
      });
      if (eEvent) console.error("Événement statut marketplace :", eEvent.message);
      await journaliser(db, acteur, "sous_commande.statut", "sous_commande", sc.id,
        { statut: sc.statut }, { statut: "annulee", motif }, sc.boutique_id);
      return json({
        ok: true,
        source: "marketplace",
        liberations: resultat.liberations ?? [],
        parent_statut: resultat.parent_statut ?? null,
        paiements_annules: resultat.paiements_annules ?? 0,
      });
    }

    const nouveau = statutMarketplace(statut);
    const { data, error } = await db.from("sous_commandes")
      .update({ statut: nouveau, updated_at: new Date().toISOString() })
      .eq("id", sc.id).eq("statut", sc.statut).select("id");
    if (error) {
      console.error("Mise à jour statut marketplace :", error.message);
      return json({ error: "Erreur serveur" }, 500);
    }
    if (!data || data.length === 0) return json({ error: "La commande vient d'être modifiée. Actualisez.", code: "conflit" }, 409);
    const { error: eEvent } = await db.from("sous_commande_evenements").insert({
      sous_commande_id: sc.id,
      acteur_user_id: null,
      acteur_type: acteur.role,
      evenement: "statut_modifie",
      ancien_statut: sc.statut,
      nouveau_statut: nouveau,
      details: {
        par_compte: acteur.sub,
        par_nom: acteur.nom,
      },
    });
    if (eEvent) console.error("Événement statut marketplace :", eEvent.message);
    await journaliser(db, acteur, "sous_commande.statut", "sous_commande", sc.id, { statut: sc.statut }, { statut: nouveau }, sc.boutique_id);
    return json({ ok: true, source: "marketplace" });
  }

  const { data: cur } = await db.from("commandes").select("*").eq("id", id);
  if (!cur || cur.length === 0) return json({ error: "Commande introuvable" }, 404);
  const de: string = cur[0].statut;
  if (de === statut) return json({ ok: true, inchange: true }); // idempotent (double clic)
  if (!transitionPermise(de, statut, acteur.role)) {
    return json({ error: `Passage de « ${de} » à « ${statut} » non autorisé`, code: "transition_interdite" }, 409);
  }
  if (statut === "annulee" && !motif) return json({ error: "Le motif d'annulation est obligatoire", code: "motif_requis" }, 400);

  // Mise à jour conditionnelle : refus si quelqu'un d'autre a changé le statut entre-temps.
  const { data, error } = await db.from("commandes")
    .update({ statut, motif_annulation: statut === "annulee" ? motif : null })
    .eq("id", id).eq("statut", de).select("id");
  if (error) {
    console.error("Mise à jour statut :", error.message);
    return json({ error: "Erreur serveur" }, 500);
  }
  if (!data || data.length === 0) return json({ error: "La commande vient d'être modifiée. Actualisez.", code: "conflit" }, 409);
  await journaliser(db, acteur, "commande.statut", "commande", id, { statut: de }, { statut, ...(statut === "annulee" ? { motif } : {}) }, cur[0].boutique_id ?? null);
  return json({ ok: true });
});
