// POST /paiement-verifier {paiement_id, statut:"confirme"|"echec", motif?, reference?} (staff, ou admin avec « commandes.gerer »).
// `reference` : celle affichée à l'écran ; si le client l'a changée entre-temps, rien n'est décidé.
// Vérification manuelle d'un paiement Wave déclaré : aucune confirmation automatique.
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { boutiqueParDefaut, getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { exiger } from "../_shared/permissions.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUTS = ["confirme", "echec"];

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  const db = getDb();
  const acteur = await verifyActeur(req, ["staff", "admin"], db, { equipe: true });
  if (!acteur) return json({ error: "Non autorisé" }, 401);

  let paiementId = "", cible = "", motif = "", reference = "";
  try {
    const b = await req.json();
    paiementId = String(b.paiement_id ?? "");
    cible = String(b.statut ?? "");
    reference = typeof b.reference === "string" ? b.reference.trim() : "";
    motif = typeof b.motif === "string" ? b.motif.trim().slice(0, 200) : "";
  } catch { return json({ error: "JSON invalide" }, 400); }
  if (!UUID.test(paiementId) || !STATUTS.includes(cible)) return json({ error: "Données invalides" }, 400);
  if (cible === "echec" && !motif) return json({ error: "Le motif de rejet est obligatoire", code: "motif_requis" }, 400);

  if (acteur.role === "admin") { const r = await exiger(db, acteur, "commandes.gerer", true); if (r) return r; }

  const { data: paiements, error: ePaiement } = await db.from("paiements").select("*").eq("id", paiementId);
  if (ePaiement) { console.error("Paiement :", ePaiement.message); return json({ error: "Erreur serveur" }, 500); }
  const paiement = paiements?.[0];
  if (!paiement) return json({ error: "Paiement introuvable" }, 404);

  const { data: scs, error: eSc } = await db.from("sous_commandes")
    .select("id,reference,boutique_id,statut,paiement_statut,total_a_payer_xof").eq("id", paiement.sous_commande_id);
  if (eSc) { console.error("Sous-commande :", eSc.message); return json({ error: "Erreur serveur" }, 500); }
  const sc = scs?.[0];
  if (!sc) return json({ error: "Sous-commande introuvable" }, 404);

  if (acteur.role !== "admin") {
    const boutiqueId = acteur.boutique_id ?? await boutiqueParDefaut(db);
    if (!boutiqueId || sc.boutique_id !== boutiqueId) return json({ error: "Non autorisé" }, 403);
  }

  if (reference && reference !== paiement.reference_prestataire) {
    return json({ error: "Le client a changé la référence. Actualisez avant de décider.", code: "conflit" }, 409);
  }
  if (paiement.statut === cible) {
    return json({ ok: true, inchange: true, paiement_id: paiement.id, statut: cible, sous_commande_id: sc.id, reference: sc.reference });
  }
  const reouvertureAdmin = acteur.role === "admin" && paiement.statut === "echec" && cible === "confirme";
  if (!["initie", "en_attente"].includes(paiement.statut) && !reouvertureAdmin) {
    return json({ error: "Ce paiement ne peut plus être modifié", code: "paiement_verrouille" }, 409);
  }

  const maintenant = new Date().toISOString();
  const { data, error } = await db.from("paiements").update({
    statut: cible,
    confirme_at: cible === "confirme" ? maintenant : null,
    verifie_at: maintenant,
    verifie_par_compte_id: UUID.test(acteur.sub) ? acteur.sub : null,
    motif_rejet: cible === "echec" ? motif : null,
  }).eq("id", paiement.id).eq("statut", paiement.statut).select("id");
  if (error) { console.error("Vérification paiement :", error.message); return json({ error: "Erreur serveur" }, 500); }
  if (!data || data.length === 0) return json({ error: "Le paiement vient d'être modifié. Actualisez.", code: "conflit" }, 409);

  const { error: eScMaj } = await db.from("sous_commandes")
    .update({ paiement_statut: cible === "confirme" ? "confirme" : "echec", updated_at: maintenant })
    .eq("id", sc.id);
  if (eScMaj) console.error("Statut paiement sous-commande :", eScMaj.message);

  const { error: eEvent } = await db.from("sous_commande_evenements").insert({
    sous_commande_id: sc.id,
    acteur_user_id: null,
    acteur_type: acteur.role,
    evenement: cible === "confirme" ? "paiement_confirme" : "paiement_rejete",
    ancien_statut: sc.statut,
    nouveau_statut: sc.statut,
    details: {
      paiement_id: paiement.id,
      mode: paiement.mode_paiement,
      reference: paiement.reference_prestataire,
      motif: cible === "echec" ? motif : null,
      par_compte: acteur.sub,
      par_nom: acteur.nom,
      reouverture_admin: reouvertureAdmin,
    },
  });
  if (eEvent) console.error("Événement paiement :", eEvent.message);

  await journaliser(db, acteur, cible === "confirme" ? "paiement.verifie" : "paiement.rejete",
    "paiement", paiement.id,
    { statut: paiement.statut, sous_commande_id: sc.id },
    { statut: cible, sous_commande: sc.reference, reference: paiement.reference_prestataire ?? null, montant_attendu: sc.total_a_payer_xof ?? null,
      motif: cible === "echec" ? motif : null, reouverture_admin: reouvertureAdmin },
    sc.boutique_id);

  return json({ ok: true, paiement_id: paiement.id, statut: cible, sous_commande_id: sc.id, reference: sc.reference });
});
