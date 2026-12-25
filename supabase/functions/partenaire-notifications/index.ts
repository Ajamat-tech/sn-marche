// GET /partenaire-notifications?organisation_id=&boutique_id=&type=&du=&au=&page=&limite= : événements récents (30 jours par défaut).
// Aucune table de notifications partenaire : la liste est calculée depuis les commandes, avis et relevés, sans état lu ou non lu.
// Chaque source exige la permission et les modules de son propre écran.
import type { ModulePartenaire } from "../_shared/configuration.ts";
import { borner, decouper, lecturePartenaire, lirePage, lirePeriode, lireTout, moduleOuvert, nombre, pagination, parametreInvalide, plusRecent } from "../_shared/partenaire.ts";

const SOURCES: Record<string, { permission: string; modules: ModulePartenaire[] }> = {
  commande: { permission: "partenaire.commandes.voir", modules: ["module.commandes"] },
  avis: { permission: "partenaire.avis.voir", modules: ["module.avis"] },
  releve: { permission: "partenaire.finance.voir", modules: ["module.finance", "module.reglements"] },
};

Deno.serve(lecturePartenaire({ permission: "partenaire.notifications.voir", module: "module.notifications" }, async (c) => {
  const { db, boutiqueIds } = c;
  const page = lirePage(c.params);
  const { du, au, debut, fin } = lirePeriode(c.params);
  const type = c.params.get("type") || null;
  if (type && !Object.hasOwn(SOURCES, type)) throw parametreInvalide("type");

  const types: string[] = [];
  for (const [nom, s] of Object.entries(SOURCES)) {
    if (!c.peut(s.permission)) continue;
    const ouverts = await Promise.all(s.modules.map((m) => moduleOuvert(db, c.portee.organisation.id, m)));
    if (ouverts.every(Boolean)) types.push(nom);
  }
  const voir = (nom: string) => boutiqueIds.length > 0 && types.includes(nom) && (!type || type === nom);
  const source = (nom: string, table: string, colonnes: string) => voir(nom)
    ? lireTout(() => borner(db.from(table).select(colonnes).in("boutique_id", boutiqueIds), { debut, fin }).order("id"))
    : Promise.resolve([]);
  const [scs, historiques, avis, releves] = await Promise.all([
    source("commande", "sous_commandes", "id,reference,boutique_id,montant_produits_xof,created_at"),
    source("commande", "commandes", "id,boutique_id,sous_total,created_at"),
    voir("avis")
      ? lireTout(() => borner(db.from("evaluations").select("id,cible_boutique_id,note,created_at")
        .eq("auteur_type", "client").eq("cible_type", "boutique").eq("statut", "publie").eq("visibilite", "public")
        .in("cible_boutique_id", boutiqueIds), { debut, fin }).order("id"))
      : [],
    voir("releve")
      ? lireTout(() => borner(db.from("releves_commission").select("id,reference,boutique_id,montant_xof,statut,created_at")
        .in("boutique_id", boutiqueIds).in("statut", ["emis", "regle"]), { debut, fin }).order("id"))
      : [],
  ]);

  const evenement = (nom: string, date: string, boutiqueId: string, cible: string | null, reference: string | null, extra: Record<string, unknown>) =>
    ({ type: nom, date, boutique_id: boutiqueId, boutique: c.nomBoutique(boutiqueId), cible, reference, montant_xof: null, note: null, ...extra });
  const liste = [
    ...scs.map((s) => evenement("commande", s.created_at, s.boutique_id, s.reference, s.reference, { montant_xof: nombre(s.montant_produits_xof) })),
    ...historiques.map((h) => evenement("commande", h.created_at, h.boutique_id, h.id, h.id, { montant_xof: nombre(h.sous_total) })),
    ...avis.map((e) => evenement("avis", e.created_at, e.cible_boutique_id, null, null, { note: Number(e.note) })),
    ...releves.map((r) => evenement("releve", r.created_at, r.boutique_id, r.id, r.reference, { montant_xof: nombre(r.montant_xof) })),
  ].sort((a, b) => plusRecent(a.date, b.date));
  return {
    lecture_disponible: false,
    periode: { du, au }, types,
    pagination: pagination(page, liste.length),
    notifications: decouper(liste, page),
  };
}));
