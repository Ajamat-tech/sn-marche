// GET /partenaire-finances?organisation_id=&boutique_id= : commissions à relever, relevés, plan et abonnement.
// GET /partenaire-finances?releve=<uuid> : détail d'un relevé de la portée.
// Les relevés dépendent aussi du module Règlements.
import { json } from "../_shared/auth.ts";
import { lecturePartenaire, lire, lireParIds, lireTout, moduleOuvert, nombre, parametreInvalide, plusRecent, Refus, refusModule } from "../_shared/partenaire.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLONNES_RELEVE = "id,reference,boutique_id,jusqu_au,nb_commandes,base_xof,montant_xof,statut,echeance,mode_reglement,reference_paiement,regle_at,created_at";

Deno.serve(lecturePartenaire({ permission: "partenaire.finance.voir", module: "module.finance" }, async (c) => {
  const { db, boutiqueIds } = c;
  const reglements = await moduleOuvert(db, c.portee.organisation.id, "module.reglements");
  const aujourdhui = new Date().toISOString().slice(0, 10);
  // deno-lint-ignore no-explicit-any
  const presenter = (r: any) => ({
    ...r, boutique: c.nomBoutique(r.boutique_id),
    en_retard: r.statut === "emis" && Boolean(r.echeance) && r.echeance < aujourdhui,
  });

  const releveId = c.params.get("releve");
  if (releveId) {
    if (!UUID.test(releveId)) throw parametreInvalide("releve");
    if (!reglements) throw refusModule("module.reglements");
    const [r] = boutiqueIds.length
      ? await lire(db.from("releves_commission").select(COLONNES_RELEVE).eq("id", releveId.toLowerCase()).in("boutique_id", boutiqueIds))
      : [];
    if (!r) throw new Refus(json({ error: "Relevé introuvable", code: "releve_introuvable" }, 404));
    const lignes = await lireTout(() => db.from("commissions")
      .select("id,sous_commande_id,base_eligible_xof,taux_snapshot,montant_commission_xof")
      .eq("releve_id", r.id).eq("boutique_id", r.boutique_id).order("id"));
    const commandes = await lireParIds(lignes.map((l) => l.sous_commande_id), (ids) =>
      db.from("sous_commandes").select("id,reference,created_at").in("id", ids).order("id"));
    const parId = new Map(commandes.map((s) => [s.id, s]));
    return {
      releve: presenter(r),
      lignes: lignes.map((l) => ({
        reference: parId.get(l.sous_commande_id)?.reference ?? null, date: parId.get(l.sous_commande_id)?.created_at ?? null,
        base_xof: nombre(l.base_eligible_xof), taux: nombre(l.taux_snapshot), commission_xof: nombre(l.montant_commission_xof),
      })).sort((a, b) => plusRecent(a.date, b.date)),
    };
  }

  const [eligibles, releves, details, abonnements, plans] = boutiqueIds.length
    ? await Promise.all([
      lireTout(() => db.from("commissions_eligibles").select("commission_id,boutique_id,base_eligible_xof,montant_commission_xof")
        .in("boutique_id", boutiqueIds).order("commission_id")),
      reglements
        ? lireTout(() => db.from("releves_commission").select(COLONNES_RELEVE).in("boutique_id", boutiqueIds).order("id"))
        : [],
      lireTout(() => db.from("boutiques").select("id,plan_code").eq("organisation_id", c.portee.organisation.id).in("id", boutiqueIds).order("id")),
      lireTout(() => db.from("abonnements_boutiques")
        .select("id,boutique_id,plan_code,statut,prix_mensuel_snapshot_xof,commission_pct_snapshot,periode_debut,periode_fin,mode_renouvellement")
        .in("boutique_id", boutiqueIds).eq("statut", "actif").order("id")),
      lire(db.from("plans_boutiques").select("code,nom,commission_pct,abonnement_mensuel_xof")),
    ])
    : [[], [], [], [], []];

  const planParCode = new Map(plans.map((p) => [p.code, p]));
  const planDe = new Map(details.map((b) => [b.id, planParCode.get(b.plan_code)]));
  const parBoutique = c.boutiques.map((b) => {
    const lignes = eligibles.filter((e) => e.boutique_id === b.id);
    const plan = planDe.get(b.id);
    const abonnement = abonnements.filter((a) => a.boutique_id === b.id).sort((x, y) => plusRecent(x.periode_debut, y.periode_debut))[0];
    return {
      boutique_id: b.id, boutique: b.nom_public,
      a_relever: {
        nb_commandes: lignes.length,
        base_xof: lignes.reduce((n, l) => n + nombre(l.base_eligible_xof), 0),
        commission_xof: lignes.reduce((n, l) => n + nombre(l.montant_commission_xof), 0),
      },
      plan: plan ? { code: plan.code, nom: plan.nom, commission_pct: nombre(plan.commission_pct), abonnement_mensuel_xof: nombre(plan.abonnement_mensuel_xof) } : null,
      abonnement: abonnement ? {
        plan_code: abonnement.plan_code, statut: abonnement.statut, prix_mensuel_xof: nombre(abonnement.prix_mensuel_snapshot_xof),
        commission_pct: nombre(abonnement.commission_pct_snapshot), periode_debut: abonnement.periode_debut, periode_fin: abonnement.periode_fin ?? null,
        mode_renouvellement: abonnement.mode_renouvellement,
      } : null,
    };
  });
  const liste = releves.map(presenter).sort((a, b) => plusRecent(a.created_at, b.created_at));
  const somme = (filtre: (r: { statut: string; en_retard: boolean }) => boolean) => {
    const choisis = liste.filter(filtre);
    return { nb: choisis.length, montant_xof: choisis.reduce((n, r) => n + nombre(r.montant_xof), 0) };
  };
  return {
    resume: {
      a_relever: {
        nb_commandes: eligibles.length,
        base_xof: parBoutique.reduce((n, b) => n + b.a_relever.base_xof, 0),
        commission_xof: parBoutique.reduce((n, b) => n + b.a_relever.commission_xof, 0),
      },
      releves: reglements ? {
        a_regler: somme((r) => r.statut === "emis"),
        en_retard: somme((r) => r.en_retard),
        regles: somme((r) => r.statut === "regle"),
      } : null,
    },
    par_boutique: parBoutique,
    releves: reglements ? liste : null,
  };
}));
