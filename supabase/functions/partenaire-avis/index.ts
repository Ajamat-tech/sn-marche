// GET /partenaire-avis?organisation_id=&boutique_id=&note=&page=&limite= : notes et avis publiés des boutiques.
// Comme sur le site public, l'auteur n'est jamais renvoyé ; un avis non publié relève de la modération SN Market.
import { decouper, lecturePartenaire, lireEntier, lirePage, lireTout, pagination, plusRecent, texte } from "../_shared/partenaire.ts";

Deno.serve(lecturePartenaire({ permission: "partenaire.avis.voir", module: "module.avis" }, async (c) => {
  const page = lirePage(c.params);
  const note = lireEntier(c.params, "note", 0, 1, 5);
  const evaluations = (c.boutiqueIds.length
    ? await lireTout(() => c.db.from("evaluations").select("id,cible_boutique_id,note,commentaire,created_at")
      .eq("auteur_type", "client").eq("cible_type", "boutique").eq("statut", "publie").eq("visibilite", "public")
      .in("cible_boutique_id", c.boutiqueIds).order("id"))
    : []).map((e) => ({ ...e, note: Number(e.note) }));

  const synthese = (lignes: { note: number }[]) => ({
    nb_avis: lignes.length,
    moyenne: lignes.length ? Math.round(lignes.reduce((n, e) => n + e.note, 0) / lignes.length * 100) / 100 : null,
    repartition: Object.fromEntries([5, 4, 3, 2, 1].map((n) => [n, lignes.filter((e) => e.note === n).length])),
  });
  const liste = evaluations.filter((e) => !note || e.note === note).sort((a, b) => plusRecent(a.created_at, b.created_at));
  return {
    resume: {
      ...synthese(evaluations),
      par_boutique: c.boutiques.map((b) => ({ boutique_id: b.id, boutique: b.nom_public, ...synthese(evaluations.filter((e) => e.cible_boutique_id === b.id)) })),
    },
    pagination: pagination(page, liste.length),
    avis: decouper(liste, page).map((e) => ({
      id: e.id, boutique_id: e.cible_boutique_id, boutique: c.nomBoutique(e.cible_boutique_id),
      note: e.note, commentaire: texte(e.commentaire), date: e.created_at ?? null,
    })),
  };
}));
