// Missions du livreur connecté (jeton livreur).
//   GET  -> profil + missions assignées + statistiques.
//   POST { id, action:"accepter"|"recuperer"|"en_route"|"livrer"|"echec", motif?, code? }
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { detailsCourses, type CourseDetail } from "../_shared/courses.ts";
import { NIVEAUX } from "../_shared/livreurs.ts";
import { codeLivraisonValide, libelleMission, libellePaiement, paiementNonConfirme, transitionMission } from "../_shared/missions.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTIONS = ["accepter", "recuperer", "en_route", "livrer", "echec"] as const;
const MOTIF_MAX = 200;
const MAX_CODES_ERREUR = 5;
const FENETRE_CODE_MIN = 10;

// deno-lint-ignore no-explicit-any
const vueProfil = (d: any) => {
  const niveau = Number(d.niveau) || 1;
  return {
    nom: d.nom,
    telephone: d.telephone,
    mode_transport: d.mode_transport,
    zone: d.zone ?? "",
    niveau,
    niveau_libelle: NIVEAUX[niveau]?.libelle ?? `Niveau ${niveau}`,
    plafond_xof: NIVEAUX[niveau]?.plafond_xof ?? NIVEAUX[1].plafond_xof,
  };
};

// deno-lint-ignore no-explicit-any
const vueMission = (m: any, c: CourseDetail) => {
  const sc = c.sous_commande, p = c.parent;
  const paiement = c.paiement
    ? {
        mode: c.paiement.mode_paiement,
        mode_libelle: libellePaiement(c.paiement.mode_paiement),
        statut: c.paiement.statut,
        montant_xof: Number(c.paiement.montant_xof ?? 0),
        reference: c.paiement.reference_prestataire ?? null,
      }
    : null;
  return {
    id: m.id,
    sous_commande_id: sc.id,
    reference: sc.reference,
    statut: m.statut,
    statut_libelle: libelleMission(m.statut),
    cree_le: m.created_at,
    acceptee_le: m.acceptee_at ?? null,
    retiree_le: m.retiree_at ?? null,
    livree_le: m.livree_at ?? null,
    motif_echec: m.motif_echec ?? null,
    client: {
      nom: p?.client_nom ?? "",
      telephone: p?.client_telephone ?? "",
    },
    adresse: p?.adresse_livraison ?? "",
    ville: p?.ville_livraison ?? "",
    instructions: p?.instructions_livraison ?? "",
    latitude: p?.latitude ?? null,
    longitude: p?.longitude ?? null,
    date_livraison: p?.date_livraison ?? null,
    heure_livraison: p?.heure_livraison ?? null,
    boutique: c.boutique ? { nom: c.boutique.nom_public, quartier: c.boutique.quartier ?? "" } : null,
    nb_articles: c.nb_articles,
    lignes: c.lignes.map((x: any) => ({ nom: x.nom_produit_snapshot, quantite: Number(x.quantite) })),
    total_a_payer_xof: Number(sc.total_a_payer_xof ?? 0),
    frais_livraison_xof: Number(sc.frais_livraison_xof ?? 0),
    paiement,
    paiement_non_confirme: paiementNonConfirme(c.paiement),
    peut_livrer: !paiementNonConfirme(c.paiement) && ["retrait_effectue", "en_route"].includes(m.statut),
  };
};

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const db = getDb();
  const acteur = await verifyActeur(req, ["livreur"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);

  const { data: dossiers } = await db.from("livreurs_dossiers").select("*").eq("compte_id", acteur.sub).eq("statut", "valide").limit(1);
  const dossier = dossiers?.[0];
  if (!dossier) return json({ error: "Compte livreur inactif ou dossier non validé" }, 403);
  const profil = vueProfil(dossier);

  if (req.method === "GET") {
    const { data: ms } = await db.from("missions_logistiques").select("*")
      .eq("livreur_compte_id", acteur.sub).order("created_at", { ascending: false }).limit(100);
    const details = await detailsCourses(db, (ms ?? []).map((m: any) => m.sous_commande_id));
    const parSousCommande = new Map(details.map((c) => [c.sous_commande.id, c]));
    const missions = (ms ?? []).flatMap((m: any) => {
      const c = parSousCommande.get(m.sous_commande_id);
      return c ? [vueMission(m, c)] : [];
    });
    const actives = missions.filter((m) => ["proposee", "acceptee", "retrait_effectue", "en_route"].includes(m.statut)).length;
    const livrees = missions.filter((m) => m.statut === "livree").length;
    return json({
      profil,
      missions,
      stats: {
        a_accepter: missions.filter((m) => m.statut === "proposee").length,
        en_cours: actives,
        livrees,
      },
    });
  }

  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }
  const id = String(b?.id ?? ""), action = String(b?.action ?? "");
  if (!UUID.test(id) || !(ACTIONS as readonly string[]).includes(action)) return json({ error: "Données invalides" }, 400);
  const motif = typeof b.motif === "string" ? b.motif.trim().slice(0, MOTIF_MAX) : "";
  if (action === "echec" && motif.length < 3) return json({ error: "Le motif d'échec est obligatoire", code: "motif_requis" }, 400);

  const { data: missions } = await db.from("missions_logistiques").select("*").eq("id", id).eq("livreur_compte_id", acteur.sub).limit(1);
  const mission = missions?.[0];
  if (!mission) return json({ error: "Mission introuvable" }, 404);
  const cible = transitionMission(mission.statut, action);
  if (!cible) {
    if (mission.statut === "livree" && action === "livrer") return json({ ok: true, inchange: true, statut: "livree" });
    return json({ error: `Action impossible depuis le statut « ${libelleMission(mission.statut)} »`, code: "transition_interdite" }, 409);
  }

  const { data: scs } = await db.from("sous_commandes").select("*").eq("id", mission.sous_commande_id).limit(1);
  const sc = scs?.[0];
  if (!sc) return json({ error: "Commande introuvable" }, 404);
  if (sc.mode_livraison !== "plateforme") return json({ error: "Cette course n'est pas une livraison SN MARKET" }, 409);
  if (!["prete", "en_livraison"].includes(sc.statut) && !(action === "echec" && ["proposee", "acceptee"].includes(mission.statut))) {
    return json({ error: "La commande n'est plus disponible pour cette action", code: "commande_indisponible" }, 409);
  }

  const maintenant = new Date().toISOString();

  if (action === "livrer") {
    const code = typeof b.code === "string" ? b.code.trim() : "";
    if (!codeLivraisonValide(code)) {
      return json({ error: "Saisissez le code de livraison à 6 chiffres fourni par le client", code: "code_livraison_requis" }, 400);
    }
    const cleCode = `mission-code:${mission.id}`;
    const depuisCode = new Date(Date.now() - FENETRE_CODE_MIN * 60 * 1000).toISOString();
    const { count: essaisCode } = await db.from("login_attempts").select("id", { count: "exact", head: true })
      .eq("ip", cleCode).gte("created_at", depuisCode);
    if ((essaisCode ?? 0) >= MAX_CODES_ERREUR) {
      return json({ error: "Trop de codes de livraison incorrects. Réessayez dans quelques minutes.", code: "code_livraison_bloque" }, 429);
    }
    if (!codeLivraisonValide(mission.code_livraison)) {
      return json({ error: "Code de livraison indisponible pour cette course. Contactez SN MARKET.", code: "code_livraison_indisponible" }, 409);
    }
    if (code !== mission.code_livraison) {
      await db.from("login_attempts").insert({ ip: cleCode });
      return json({ error: "Code de livraison incorrect", code: "code_livraison_invalide" }, 403);
    }
    const { data: paiements } = await db.from("paiements").select("*").eq("sous_commande_id", sc.id)
      .order("created_at", { ascending: false }).limit(1);
    if (paiementNonConfirme(paiements?.[0])) {
      return json({ error: "Le paiement doit être confirmé avant la livraison", code: "paiement_non_verifie" }, 409);
    }
  }

  // Mise à jour conditionnelle : deux clics ne créent pas deux transitions.
  // deno-lint-ignore no-explicit-any
  const champs: any = { statut: cible, updated_at: maintenant };
  if (action === "accepter") champs.acceptee_at = maintenant;
  if (action === "recuperer") champs.retiree_at = maintenant;
  if (action === "livrer") champs.livree_at = maintenant;
  if (action === "echec") champs.motif_echec = motif;
  const { data: maj, error: eMaj } = await db.from("missions_logistiques")
    .update(champs).eq("id", mission.id).eq("statut", mission.statut).select("id");
  if (eMaj || !maj?.length) return json({ error: "La mission a changé entre-temps. Actualisez.", code: "conflit" }, 409);

  if (action === "recuperer" && sc.statut === "prete") {
    const { data: scMaj, error: eSc } = await db.from("sous_commandes")
      .update({ statut: "en_livraison", updated_at: maintenant }).eq("id", sc.id).eq("statut", "prete").select("id");
    if (eSc) console.error("Passage en livraison :", eSc.message);
    if (!scMaj?.length) console.error("Sous-commande non passée en livraison :", sc.id);
    else {
      await db.from("sous_commande_evenements").insert({
        sous_commande_id: sc.id,
        acteur_user_id: null,
        acteur_type: "livreur_plateforme",
        evenement: "statut_modifie",
        ancien_statut: "prete",
        nouveau_statut: "en_livraison",
        details: { par_compte: acteur.sub, par_nom: acteur.nom, mission_id: mission.id },
      });
    }
  }

  if (action === "livrer") {
    const { data: scMaj, error: eSc } = await db.from("sous_commandes")
      .update({ statut: "livree", updated_at: maintenant }).eq("id", sc.id)
      .in("statut", ["prete", "en_livraison"]).select("id");
    if (eSc) console.error("Livraison sous-commande :", eSc.message);
    if (!scMaj?.length) {
      return json({ error: "La commande ne peut pas être marquée livrée dans son état actuel", code: "commande_indisponible" }, 409);
    }
    await db.from("sous_commande_evenements").insert({
      sous_commande_id: sc.id,
      acteur_user_id: null,
      acteur_type: "livreur_plateforme",
      evenement: "statut_modifie",
      ancien_statut: sc.statut,
      nouveau_statut: "livree",
      details: { par_compte: acteur.sub, par_nom: acteur.nom, mission_id: mission.id },
    });
  }

  if (action === "livrer") await db.from("login_attempts").delete().eq("ip", `mission-code:${mission.id}`);
  const actionJournal = action === "recuperer" ? "mission.recuperee" : `mission.${action}`;
  await journaliser(db, acteur, actionJournal, "mission_logistique", mission.id,
    { statut: mission.statut }, { statut: cible, ...(action === "echec" ? { motif } : {}) }, sc.boutique_id);
  return json({ ok: true, statut: cible, statut_libelle: libelleMission(cible) });
});
