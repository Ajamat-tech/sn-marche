// POST /client-paiement { id, tel, sous_commande?, reference } : le client déclare son paiement Wave après la commande,
// ou corrige une référence refusée. Même accès que le suivi : numéro de commande et téléphone.
// Le paiement passe à « déclaré » ; seul le vendeur ou l'admin le confirme (paiement-verifier).
import { json, preflight } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { DECLARES, journaliserDeclaration, lienWave, MESSAGE_DOUBLON, MESSAGE_REFERENCE, normaliserReference, referenceUtilisee } from "../_shared/paiement-wave.ts";
import { limiteur, normalizePhoneInput, telSaisiValide, trouverCommande } from "../_shared/suivi-acces.ts";

const MAX_DECLARATIONS = 5; // par sous-commande : au-delà, le client contacte la boutique
const TERMINEES = ["annulee", "refusee", "echec"];

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }
  const id = String(b?.id ?? "").trim().toUpperCase();
  const tel = normalizePhoneInput(b?.tel);
  const cible = String(b?.sous_commande ?? "").trim().toUpperCase();
  if (!/^(MC|SMC)-[A-Z0-9]{4,14}$/.test(id) || !telSaisiValide(tel)) {
    return json({ error: "Numéro de commande ou téléphone invalide" }, 400);
  }
  const reference = normaliserReference(b?.reference);
  if (!reference) return json({ error: MESSAGE_REFERENCE, code: "reference_invalide" }, 400);

  const db = getDb();
  const limite = await limiteur(db, req);
  if (limite.bloque) return json({ error: "Trop de recherches. Réessayez dans quelques minutes." }, 429);
  const trouvee = await trouverCommande(db, id, tel);
  if (!trouvee) { await limite.rate(); return json({ error: "Commande introuvable" }, 404); }
  const { parent, sousCommandes } = trouvee;
  const sc = cible ? sousCommandes.find((s) => s.reference === cible) : sousCommandes.length === 1 ? sousCommandes[0] : null;
  if (!sc) return json({ error: "Précisez la boutique payée", code: "sous_commande_requise" }, 400);
  if (TERMINEES.includes(sc.statut)) return json({ error: "Cette commande est annulée : ne payez pas", code: "commande_terminee" }, 409);

  const { data: boutique } = await db.from("boutiques").select("id,organisation_id,wave_link").eq("id", sc.boutique_id).maybeSingle();
  if (!boutique) return json({ error: "Boutique introuvable" }, 404);

  const { data: paiements, error: eLecture } = await db.from("paiements").select("*").eq("sous_commande_id", sc.id)
    .order("created_at", { ascending: false }).limit(1);
  if (eLecture) { console.error("Paiement :", eLecture.message); return json({ error: "Erreur serveur" }, 500); }
  const actuel = paiements?.[0] ?? null;
  const reponse = { ok: true, sous_commande: sc.reference, statut: "declare", montant: sc.total_a_payer_xof };
  if (actuel) {
    if (DECLARES.includes(actuel.statut) && actuel.reference_prestataire === reference) return json({ ...reponse, inchange: true });
    if (DECLARES.includes(actuel.statut) && actuel.reference_prestataire) {
      return json({ error: "Votre paiement est déjà déclaré, la boutique le vérifie", code: "deja_declare" }, 409);
    }
    if (actuel.statut === "echec" && actuel.reference_prestataire === reference) {
      return json({ error: "Cette référence a été refusée. Saisissez-en une autre ou contactez la boutique.", code: "reference_refusee" }, 409);
    }
    if (!DECLARES.includes(actuel.statut) && actuel.statut !== "echec") {
      return json({ error: actuel.statut === "confirme" ? "Ce paiement est déjà confirmé" : "Ce paiement ne peut plus être modifié", code: "paiement_verrouille" }, 409);
    }
  } else if (!lienWave(boutique.wave_link)) {
    return json({ error: "Cette boutique n'accepte pas encore Wave. Contactez-la pour payer.", code: "wave_indisponible" }, 409);
  }

  const { count } = await db.from("sous_commande_evenements").select("id", { count: "exact", head: true })
    .eq("sous_commande_id", sc.id).eq("evenement", "paiement_declare");
  if ((count ?? 0) >= MAX_DECLARATIONS) {
    return json({ error: "Trop de références déclarées. Contactez la boutique.", code: "trop_de_declarations" }, 429);
  }
  if (await referenceUtilisee(db, reference, sc.boutique_id, { paiement: actuel?.id })) {
    return json({ error: MESSAGE_DOUBLON, code: "reference_utilisee" }, 409);
  }

  const maintenant = new Date().toISOString();
  const champs = { mode_paiement: "wave", prestataire: "wave", reference_prestataire: reference, statut: "initie" };
  // Mise à jour conditionnelle : si le vendeur vient de décider, rien n'est écrasé.
  const { data, error } = actuel
    ? await db.from("paiements").update({
      ...champs, motif_rejet: null, verifie_at: null, verifie_par_compte_id: null, confirme_at: null, updated_at: maintenant,
    }).eq("id", actuel.id).eq("statut", actuel.statut).select("id")
    : await db.from("paiements").insert({
      ...champs, sous_commande_id: sc.id, nature: "produits", beneficiaire_type: "boutique",
      beneficiaire_organisation_id: boutique.organisation_id, cle_idempotence: `cmd:${sc.id}:produits`,
      montant_xof: sc.montant_produits_xof,
    }).select("id");
  if (error?.code === "23505") {
    return String(error.message ?? "").includes("cle_idempotence")
      ? json({ error: "Votre paiement est déjà déclaré, la boutique le vérifie", code: "deja_declare" }, 409)
      : json({ error: MESSAGE_DOUBLON, code: "reference_utilisee" }, 409);
  }
  if (error) { console.error("Déclaration paiement :", error.message); return json({ error: "Erreur serveur" }, 500); }
  if (!data?.length) return json({ error: "Le paiement vient d'être modifié. Actualisez.", code: "conflit" }, 409);

  const { error: eStatut } = await db.from("sous_commandes").update({ paiement_statut: "en_attente", updated_at: maintenant }).eq("id", sc.id);
  if (eStatut) console.error("Statut paiement sous-commande :", eStatut.message);
  const { error: eEvent } = await db.from("sous_commande_evenements").insert({
    sous_commande_id: sc.id, acteur_user_id: parent.client_user_id ?? null, acteur_type: "client",
    evenement: "paiement_declare", ancien_statut: sc.statut, nouveau_statut: sc.statut,
    details: { paiement_id: data[0].id, mode: "wave", reference, reference_refusee: actuel?.reference_prestataire ?? null },
  });
  if (eEvent) console.error("Événement paiement :", eEvent.message);
  await journaliserDeclaration(db, {
    acteurId: parent.client_user_id ?? "client", acteurNom: parent.client_nom ?? "Client", boutiqueId: sc.boutique_id,
    ressource: "sous_commande", ressourceId: sc.reference, reference, montant: sc.total_a_payer_xof,
    avant: actuel ? { statut: actuel.statut, reference: actuel.reference_prestataire, motif: actuel.motif_rejet ?? null } : null,
  });
  return json(reponse, 201);
});
