// Administration des courses SN MARKET (jeton admin).
//   GET  -> courses à affecter, missions en cours, historique récent, livreurs disponibles.
//   POST { action:"affecter", sous_commande_id, livreur_compte_id }
//   POST { action:"annuler", id, motif? }
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { detailsCourses, type CourseDetail } from "../_shared/courses.ts";
import { NIVEAUX } from "../_shared/livreurs.ts";
import { exiger } from "../_shared/permissions.ts";
import { estMissionActive, estMissionTerminee, genererCodeLivraison, libelleMission, libellePaiement, MISSION_ACTIFS } from "../_shared/missions.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HISTORIQUE_MAX = 30;

// deno-lint-ignore no-explicit-any
const vue = (c: CourseDetail, mission: any | null) => {
  const sc = c.sous_commande, p = c.parent;
  return {
    id: sc.id,
    reference: sc.reference,
    statut_commande: sc.statut,
    client: p?.client_nom ?? "",
    telephone: p?.client_telephone ?? "",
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
    paiement: c.paiement
      ? {
          mode: c.paiement.mode_paiement,
          mode_libelle: libellePaiement(c.paiement.mode_paiement),
          statut: c.paiement.statut,
          montant_xof: Number(c.paiement.montant_xof ?? 0),
        }
      : null,
    mission: mission
      ? {
          id: mission.id,
          numero: mission.numero_mission,
          statut: mission.statut,
          statut_libelle: libelleMission(mission.statut),
          livreur_compte_id: mission.livreur_compte_id,
          motif_echec: mission.motif_echec ?? null,
          attribuee_le: mission.attribuee_at ?? null,
          acceptee_le: mission.acceptee_at ?? null,
          retiree_le: mission.retiree_at ?? null,
          livree_le: mission.livree_at ?? null,
          cree_le: mission.created_at,
        }
      : null,
  };
};

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const db = getDb();
  const acteur = await verifyActeur(req, ["admin"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);

  if (req.method === "GET") {
    const r = await exiger(db, acteur, "livreurs.voir");
    if (r) return r;

    const [{ data: toutesMissions }, { data: scs }] = await Promise.all([
      db.from("missions_logistiques").select("*").order("created_at", { ascending: false }).limit(300),
      db.from("sous_commandes").select("*").in("statut", ["prete", "en_livraison"]).eq("mode_livraison", "plateforme")
        .order("created_at", { ascending: false }).limit(200),
    ]);
    const missions = (toutesMissions ?? []).filter((m: any) => m.livreur_compte_id);
    const actives = missions.filter((m: any) => estMissionActive(m.statut));
    const terminees = missions.filter((m: any) => estMissionTerminee(m.statut)).slice(0, HISTORIQUE_MAX);

    const ids = [...new Set([
      ...(scs ?? []).map((s: any) => s.id),
      ...actives.map((m: any) => m.sous_commande_id),
      ...terminees.map((m: any) => m.sous_commande_id),
    ])];
    const details = await detailsCourses(db, ids);
    const parSc = new Map(details.map((c) => [c.sous_commande.id, c]));

    // Une mission active par sous-commande ; sinon la plus récente pour l'historique.
    const activeParSc = new Map<string, any>();
    for (const m of actives) if (!activeParSc.has(m.sous_commande_id)) activeParSc.set(m.sous_commande_id, m);
    const derniereParSc = new Map<string, any>();
    for (const m of missions) if (!derniereParSc.has(m.sous_commande_id)) derniereParSc.set(m.sous_commande_id, m);

    const eligible = new Set((scs ?? []).map((s: any) => s.id));
    const coursesIds = [...new Set([...(scs ?? []).map((s: any) => s.id), ...activeParSc.keys()])];
    const courses = coursesIds.flatMap((id) => {
      const c = parSc.get(id);
      if (!c) return [];
      const m = activeParSc.get(id) ?? null;
      return [{ ...vue(c, m), eligible: eligible.has(id), statut: m?.statut ?? "a_affecter" }];
    });

    const historique = terminees.flatMap((m: any) => {
      const c = parSc.get(m.sous_commande_id);
      if (!c) return [];
      return [{ ...vue(c, m), statut: m.statut }];
    });

    const { data: dossiers } = await db.from("livreurs_dossiers").select("*").eq("statut", "valide");
    const charges = new Map<string, number>();
    for (const m of actives) charges.set(m.livreur_compte_id, (charges.get(m.livreur_compte_id) ?? 0) + 1);
    const couriers = (dossiers ?? []).filter((d: any) => d.compte_id).map((d: any) => {
      const niveau = Number(d.niveau) || 1;
      return {
        compte_id: d.compte_id,
        nom: d.nom,
        telephone: d.telephone,
        mode_transport: d.mode_transport,
        zone: d.zone ?? "",
        niveau,
        niveau_libelle: NIVEAUX[niveau]?.libelle ?? `Niveau ${niveau}`,
        plafond_xof: NIVEAUX[niveau]?.plafond_xof ?? NIVEAUX[1].plafond_xof,
        missions_actives: charges.get(d.compte_id) ?? 0,
      };
    }).sort((a: any, b: any) => a.missions_actives - b.missions_actives || a.nom.localeCompare(b.nom));

    const parCompte = new Map(couriers.map((d: any) => [d.compte_id, d]));
    for (const c of [...courses, ...historique]) {
      // deno-lint-ignore no-explicit-any
      const cc: any = c;
      cc.livreur = cc.mission?.livreur_compte_id ? parCompte.get(cc.mission.livreur_compte_id) ?? null : null;
    }

    return json({
      courses,
      historique,
      couriers,
      stats: {
        a_affecter: courses.filter((c: any) => !c.mission || c.statut === "a_affecter").length,
        en_cours: courses.filter((c: any) => c.mission && estMissionActive(c.mission.statut)).length,
        terminees: historique.length,
      },
      statuts: MISSION_ACTIFS,
    });
  }

  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  const r = await exiger(db, acteur, "livreurs.gerer", true);
  if (r) return r;

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }
  const action = String(b?.action ?? "");
  const maintenant = new Date().toISOString();

  if (action === "affecter") {
    const scId = String(b.sous_commande_id ?? ""), compteId = String(b.livreur_compte_id ?? "");
    if (!UUID.test(scId) || !UUID.test(compteId)) return json({ error: "Données invalides" }, 400);

    const { data: scs } = await db.from("sous_commandes").select("*").eq("id", scId).limit(1);
    const sc = scs?.[0];
    if (!sc) return json({ error: "Commande introuvable" }, 404);
    if (sc.mode_livraison !== "plateforme") return json({ error: "Cette commande n'est pas une livraison SN MARKET" }, 409);
    if (!["prete", "en_livraison"].includes(sc.statut)) return json({ error: "La commande n'est pas prête pour une course" }, 409);

    const { data: comptes } = await db.from("comptes").select("*").eq("id", compteId).eq("role", "livreur").eq("actif", true).limit(1);
    if (!comptes?.length) return json({ error: "Compte livreur introuvable ou inactif" }, 404);
    const { data: dossiers } = await db.from("livreurs_dossiers").select("*").eq("compte_id", compteId).eq("statut", "valide").limit(1);
    const dossier = dossiers?.[0];
    if (!dossier) return json({ error: "Le dossier de ce livreur n'est pas validé" }, 409);
    const plafond = NIVEAUX[Number(dossier.niveau) || 1]?.plafond_xof ?? NIVEAUX[1].plafond_xof;
    if (Number(sc.total_a_payer_xof ?? 0) > plafond) {
      return json({ error: `Colis trop élevé pour ce livreur (plafond ${plafond.toLocaleString("fr-FR")} FCFA)` }, 409);
    }

    const { data: existantes } = await db.from("missions_logistiques").select("*").eq("sous_commande_id", sc.id)
      .order("created_at", { ascending: false }).limit(20);
    const active = (existantes ?? []).find((m: any) => estMissionActive(m.statut));
    if (active && active.livreur_compte_id === compteId) return json({ ok: true, inchange: true, mission_id: active.id });
    if (active && ["retrait_effectue", "en_route"].includes(active.statut)) {
      return json({ error: "Le livreur a déjà récupéré le colis : réaffectation impossible", code: "colis_recupere" }, 409);
    }
    if (active) {
      await db.from("missions_logistiques").update({
        statut: "annulee", motif_echec: "Réaffectée par l'administration", updated_at: maintenant,
      }).eq("id", active.id).eq("statut", active.statut);
    }

    const numero = Math.max(0, ...(existantes ?? []).map((m: any) => Number(m.numero_mission) || 0)) + 1;
    const { data: creee, error } = await db.from("missions_logistiques").insert({
      sous_commande_id: sc.id,
      numero_mission: numero,
      type_prestataire: "plateforme",
      livreur_compte_id: compteId,
      statut: "proposee",
      code_livraison: genererCodeLivraison(),
      frais_livraison_xof: Number(sc.frais_livraison_xof ?? 0),
      attribuee_at: maintenant,
      created_at: maintenant,
      updated_at: maintenant,
    }).select("id");
    if (error) {
      console.error("Création mission :", error.message);
      return json({ error: "Erreur serveur" }, 500);
    }
    const missionId = creee?.[0]?.id;
    await journaliser(db, acteur, "mission.affectee", "mission_logistique", missionId ?? null,
      active ? { statut: active.statut, livreur_compte_id: active.livreur_compte_id } : null,
      { statut: "proposee", livreur_compte_id: compteId, reference: sc.reference }, sc.boutique_id);
    return json({ ok: true, mission_id: missionId, statut: "proposee" }, 201);
  }

  if (action === "annuler") {
    const id = String(b.id ?? ""), motif = typeof b.motif === "string" ? b.motif.trim().slice(0, 200) : "";
    if (!UUID.test(id)) return json({ error: "Mission invalide" }, 400);
    const { data: ms } = await db.from("missions_logistiques").select("*").eq("id", id).limit(1);
    const m = ms?.[0];
    if (!m) return json({ error: "Mission introuvable" }, 404);
    if (m.statut === "annulee") return json({ ok: true, inchange: true });
    if (!["proposee", "acceptee"].includes(m.statut)) {
      return json({ error: "Cette mission ne peut plus être annulée (colis déjà récupéré)", code: "transition_interdite" }, 409);
    }
    const { data: maj } = await db.from("missions_logistiques").update({
      statut: "annulee", motif_echec: motif || "Annulée par l'administration", updated_at: maintenant,
    }).eq("id", id).eq("statut", m.statut).select("id");
    if (!maj?.length) return json({ error: "La mission a changé entre-temps", code: "conflit" }, 409);
    const { data: scs } = await db.from("sous_commandes").select("id,boutique_id").eq("id", m.sous_commande_id);
    await journaliser(db, acteur, "mission.annulee", "mission_logistique", id,
      { statut: m.statut }, { statut: "annulee", motif }, scs?.[0]?.boutique_id ?? null);
    return json({ ok: true, statut: "annulee" });
  }

  return json({ error: "Action inconnue" }, 400);
});
