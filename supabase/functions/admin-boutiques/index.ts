// Boutiques de la marketplace (jeton admin).
//   GET  -> liste des boutiques
//   POST -> crée une boutique + son organisation, ou modifie une boutique existante
import { exiger } from "../_shared/permissions.ts";
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { fusionner } from "../_shared/contenu.ts";
import { BUCKET_MEDIAS, listeControle, manquants } from "../_shared/vitrine.ts";
import { normaliserPlanning, planningBoutique, planningDepuisLegacy, type HoraireJour } from "../_shared/horaires.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9-]{2,60}$/;
const STATUTS = ["brouillon", "en_attente", "active", "suspendue", "refusee", "archivee"];
const PLANS = ["starter", "business", "premium"];
const MODES = ["plateforme", "boutique"];
const MODES_ALIASES: Record<string, string> = { livraison: "plateforme", retrait: "boutique" };
const MODES_DEFAUT = ["plateforme"];
const CATEGORIES = ["mode", "tech", "electromenager", "beaute", "alimentation"];

const txt = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const slugifier = (s: string): string =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/œ/g, "oe")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

const statutOrganisation = (statut: string): string =>
  statut === "active" ? "actif"
    : statut === "suspendue" ? "suspendu"
    : statut === "refusee" ? "refuse"
    : statut === "archivee" ? "archive"
    : "en_attente";

const courriel = (v: unknown): string | null => {
  const e = txt(v, 120).toLowerCase();
  return e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
};

// deno-lint-ignore no-explicit-any
async function boutiqueExistante(db: any, id: string) {
  const { data } = await db.from("boutiques").select("*").eq("id", id);
  return data?.[0] ?? null;
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const db = getDb();
  const acteur = await verifyActeur(req, ["admin"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);

  if (req.method === "GET") {
    { const r = await exiger(db, acteur, "boutiques.voir"); if (r) return r; }
    const [{ data, error }, { data: orgs }] = await Promise.all([
      db.from("boutiques").select("*").order("ordre", { ascending: true }),
      db.from("organisations").select("id,metadata"),
    ]);
    if (error) { console.error("Boutiques :", error.message); return json({ error: "Erreur serveur" }, 500); }
    // deno-lint-ignore no-explicit-any
    const activites = new Map((orgs ?? []).map((o: any) => [o.id, o.metadata?.activite ?? null]));
    const { data: cpt } = await db.from("boutiques_compteurs").select("*");
    // deno-lint-ignore no-explicit-any
    const compteurs = new Map((cpt ?? []).map((c: any) => [c.boutique_id, c]));
    // deno-lint-ignore no-explicit-any
    return json((data ?? []).map((b: any) => {
      // deno-lint-ignore no-explicit-any
      const c: any = compteurs.get(b.id) ?? {};
      return {
        ...b, activite: activites.get(b.organisation_id) ?? null,
        nb_produits: c.nb_produits ?? 0, nb_vendeurs: c.nb_vendeurs ?? 0, nb_commandes: c.nb_commandes ?? 0, nb_bannieres: c.nb_bannieres ?? 0,
        controle: listeControle(b, c),
        supprimable: !b.est_boutique_proprietaire && (c.nb_commandes ?? 0) === 0,
      };
    }));
  }
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }
  if (!b || typeof b !== "object" || Array.isArray(b)) return json({ error: "JSON invalide" }, 400);

  if (b.action === "supprimer") {
    { const r = await exiger(db, acteur, "boutiques.supprimer", true); if (r) return r; }
    const sid = txt(b.id, 36);
    if (!UUID.test(sid)) return json({ error: "Boutique invalide" }, 400);
    const cible = await boutiqueExistante(db, sid);
    if (!cible) return json({ error: "Boutique introuvable" }, 404);
    // Garde-fou : l'administrateur doit retaper le nom exact de la boutique.
    if (txt(b.confirmation, 80).toLowerCase() !== String(cible.nom_public).trim().toLowerCase()) {
      return json({ error: "Confirmation incorrecte : retapez le nom exact de la boutique" }, 400);
    }
    const { data: res, error } = await db.rpc("supprimer_boutique_vide", { p_id: sid });
    if (error) {
      const m = error.message ?? "";
      if (m.includes("a_historique")) return json({ error: "Cette boutique a déjà des commandes ou des commissions : archivez-la au lieu de la supprimer" }, 409);
      if (m.includes("boutique_principale")) return json({ error: "La boutique principale ne peut pas être supprimée" }, 409);
      console.error("Suppression boutique :", m);
      return json({ error: "Erreur serveur" }, 500);
    }
    // Fichiers de la boutique (logo, bannières) : meilleur effort.
    try {
      const st = db.storage.from(BUCKET_MEDIAS);
      const { data: fichiers } = await st.list(cible.slug, { limit: 100 });
      if (fichiers?.length) await st.remove(fichiers.map((f: { name: string }) => `${cible.slug}/${f.name}`));
    } catch { /* ignoré */ }
    await journaliser(db, acteur, "boutique.supprime", "boutique", sid,
      { nom_public: cible.nom_public, slug: cible.slug, statut: cible.statut, plan_code: cible.plan_code }, res, sid, cible.organisation_id ?? null); // la boutique n'existe plus : organisation lue avant
    return json({ ok: true, ...res });
  }

  const id = txt(b.id, 36);
  const creation = !id;
  if (!creation && !UUID.test(id)) return json({ error: "Boutique invalide" }, 400);

  const actuelle = creation ? null : await boutiqueExistante(db, id);
  if (!creation && !actuelle) return json({ error: "Boutique introuvable" }, 404);

  const orgFournie = "organisation_id" in b ? b.organisation_id : undefined;
  const orgFourniePresente = orgFournie !== undefined && orgFournie !== null && orgFournie !== "";
  let nouvelleOrganisationId: string | null = creation ? null : actuelle.organisation_id;
  let organisationCible: { id: string; metadata?: Record<string, unknown> | null } | null = null;
  if (orgFourniePresente) {
    const oid = txt(orgFournie, 36).toLowerCase();
    if (!UUID.test(oid)) return json({ error: "Organisation invalide" }, 400);
    const { data: orgRows, error: errOrg } = await db.from("organisations").select("*").eq("id", oid);
    if (errOrg) return json({ error: "Erreur serveur" }, 500);
    organisationCible = orgRows?.[0] ?? null;
    if (!organisationCible) return json({ error: "Organisation introuvable" }, 400);
    if (!creation && oid !== actuelle.organisation_id && actuelle.est_boutique_proprietaire === true) {
      return json({ error: "La boutique principale ne peut pas changer d'organisation" }, 409);
    }
    nouvelleOrganisationId = oid;
  }

  // Les champs absents d'un PATCH conservent leur valeur actuelle.
  const champ = <T>(nom: string, valeur: T): T => (nom in b ? (b[nom] as T) : valeur);
  const nomPublic = txt(champ("nom_public", actuelle?.nom_public ?? ""), 80);
  if (!nomPublic) return json({ error: "Le nom public est obligatoire" }, 400);

  const slug = txt(champ("slug", actuelle?.slug ?? "") || slugifier(nomPublic), 60);
  if (!SLUG.test(slug)) return json({ error: "Adresse de boutique invalide (2 à 60 caractères : a-z, 0-9, -)" }, 400);

  const statut = champ("statut", actuelle?.statut ?? "en_attente");
  if (!STATUTS.includes(statut)) return json({ error: "Statut invalide" }, 400);
  const planCode = champ("plan_code", actuelle?.plan_code ?? "starter");
  if (!PLANS.includes(planCode)) return json({ error: "Plan invalide" }, 400);

  const modesBruts = champ("modes_livraison", actuelle?.modes_livraison ?? MODES_DEFAUT);
  if (!Array.isArray(modesBruts) || !modesBruts.length) {
    return json({ error: "Modes de livraison invalides" }, 400);
  }
  // Compatibilité protocole : livraison/retrait sont les libellés publics de plateforme/boutique.
  const modesNormalises = modesBruts.map((m: unknown) => typeof m === "string" ? (MODES_ALIASES[m] ?? m) : m);
  if (modesNormalises.some((m: unknown) => !MODES.includes(m as string))) {
    return json({ error: "Modes de livraison invalides (plateforme/boutique ou livraison/retrait)" }, 400);
  }
  const modes = [...new Set(modesNormalises as string[])];
  if (!modes.includes("plateforme")) {
    return json({ error: "La livraison SN MARKET est obligatoire pour toutes les boutiques" }, 400);
  }

  const categoriesBrutes = champ("categories", actuelle?.categories ?? []);
  // Catégories autorisées : les cinq historiques + celles définies dans « Contenu du site ».
  const { data: lignesCat } = await db.from("contenu_site").select("cle,valeur").eq("cle", "categories");
  const codesAutorises = new Set<string>([...CATEGORIES, ...fusionner(lignesCat ?? []).categories.map((c) => c.code)]);
  if (!Array.isArray(categoriesBrutes) || categoriesBrutes.some((c: unknown) => !codesAutorises.has(c as string))) {
    return json({ error: "Catégories invalides" }, 400);
  }
  const categories = [...new Set(categoriesBrutes as string[])];

  const fraisA = champ("frais_zone_a", actuelle?.frais_zone_a ?? 1000);
  const fraisB = champ("frais_zone_b", actuelle?.frais_zone_b ?? 1500);
  const fraisOk = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 50000;
  if (!fraisOk(fraisA) || !fraisOk(fraisB)) return json({ error: "Frais de livraison invalides" }, 400);

  const whatsapp = txt(champ("whatsapp", actuelle?.whatsapp ?? ""), 20) || null;
  if (whatsapp && !/^[0-9]{8,15}$/.test(whatsapp)) return json({ error: "Numéro WhatsApp invalide" }, 400);
  const waveLink = txt(champ("wave_link", actuelle?.wave_link ?? ""), 200) || null;
  if (waveLink && !/^https:\/\/pay\.wave\.com\//.test(waveLink)) return json({ error: "Lien Wave invalide" }, 400);
  const omNumero = txt(champ("om_numero", actuelle?.om_numero ?? ""), 20) || null;
  if (omNumero && !/^[0-9]{8,15}$/.test(omNumero)) return json({ error: "Numéro Orange Money invalide" }, 400);
  const telephone = txt(champ("telephone_public", actuelle?.telephone_public ?? ""), 20) || null;
  const emailBrut = txt(champ("email_public", actuelle?.email_public ?? ""), 120);
  const email = emailBrut ? courriel(emailBrut) : null;
  if (emailBrut && !email) return json({ error: "Adresse e-mail invalide" }, 400);

  const ordre = champ("ordre", actuelle?.ordre ?? 0);
  if (!Number.isInteger(ordre) || ordre < 0 || ordre > 9999) return json({ error: "Ordre invalide" }, 400);
  const accepteCommandes = champ("accepte_commandes", actuelle?.accepte_commandes ?? true);
  const ouverte = champ("ouverte", actuelle?.ouverte ?? true);
  if (typeof accepteCommandes !== "boolean" || typeof ouverte !== "boolean") return json({ error: "Valeur invalide" }, 400);

  const heureOk = (v: unknown) => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  const horaireDebutBrut = txt(champ("horaire_debut", actuelle?.horaire_debut ?? "08:00"), 5);
  const horaireFinBrut = txt(champ("horaire_fin", actuelle?.horaire_fin ?? "21:00"), 5);
  if (!heureOk(horaireDebutBrut) || !heureOk(horaireFinBrut) || horaireDebutBrut >= horaireFinBrut) {
    return json({ error: "Horaires invalides (format HH:MM, début avant fin)" }, 400);
  }
  const joursBruts = champ("jours_fermes", actuelle?.jours_fermes ?? []);
  if (!Array.isArray(joursBruts) || joursBruts.some((j: unknown) => !Number.isInteger(j) || (j as number) < 0 || (j as number) > 6)) {
    return json({ error: "Jours de fermeture invalides" }, 400);
  }
  const joursFermesBruts = [...new Set(joursBruts as number[])].sort((a, b) => a - b);

  // Le planning 7 jours est la source de vérité. Les anciens champs restent
  // acceptés : s'ils sont envoyés sans planning, ils s'appliquent à tous les jours ouverts.
  let planning: HoraireJour[];
  if ("horaires_semaine" in b) {
    const valide = normaliserPlanning(b.horaires_semaine);
    if (!valide) {
      return json({ error: "Planning d'ouverture invalide : fournissez les 7 jours (jour 0 à 6, heures HH:MM, début avant fin)" }, 400);
    }
    planning = valide;
  } else if (creation || "horaire_debut" in b || "horaire_fin" in b || "jours_fermes" in b) {
    planning = planningDepuisLegacy({
      horaire_debut: horaireDebutBrut,
      horaire_fin: horaireFinBrut,
      jours_fermes: joursFermesBruts,
    });
  } else {
    planning = planningBoutique(actuelle);
  }
  const joursOuverts = planning.filter((h) => !h.ferme);
  if (!joursOuverts.length) {
    return json({ error: "Laissez au moins un jour ouvert dans le planning" }, 400);
  }
  const reference = joursOuverts[0];
  const horaireDebut = reference?.debut ?? horaireDebutBrut;
  const horaireFin = reference?.fin ?? horaireFinBrut;
  const joursFermes = planning.filter((h) => h.ferme).map((h) => h.jour);
  const messageFermeture = txt(champ("message_fermeture", actuelle?.message_fermeture ?? ""), 200);

  // Permissions : création, publication, changement de statut, plan, forçage, sinon simple modification.
  {
    const ancien = actuelle?.statut ?? null;
    const requises: string[] = [creation ? "boutiques.creer" : "boutiques.modifier"];
    if (statut !== ancien && (statut === "active" || !creation)) requises.push(statut === "active" ? "boutiques.publier" : "boutiques.archiver");
    if (planCode !== (actuelle?.plan_code ?? "starter")) requises.push("commissions.taux");
    if (b.forcer === true && statut === "active" && ancien !== "active") requises.push("boutiques.forcer");
    for (const p of [...new Set(requises)]) { const r = await exiger(db, acteur, p, true); if (r) return r; }
  }

  // Publication : une boutique ne passe « active » que si la liste de contrôle est complète (forcer = décision explicite de l'administrateur).
  if (statut === "active" && (creation || actuelle?.statut !== "active") && b.forcer !== true) {
    const { data: cpt } = id ? await db.from("boutiques_compteurs").select("*").eq("boutique_id", id) : { data: [] };
    const manques = manquants(listeControle({ wave_link: waveLink, om_numero: omNumero, logo_path: actuelle?.logo_path ?? null }, cpt?.[0] ?? {}));
    if (manques.length) {
      return json({ error: "Publication impossible : " + manques.map((m) => m.libelle.replace(/ \(.*\)$/, "")).join(" ; "), manquants: manques.map((m) => m.code) }, 400);
    }
  }

  const { data: doublon } = await db.from("boutiques").select("id").eq("slug", slug);
  if ((doublon ?? []).some((x: { id: string }) => x.id !== id)) return json({ error: "Cette adresse de boutique est déjà prise" }, 409);

  const commun = {
    slug, nom_public: nomPublic,
    description: txt(champ("description", actuelle?.description ?? ""), 500) || null,
    telephone_public: telephone, email_public: email,
    adresse: txt(champ("adresse", actuelle?.adresse ?? ""), 200) || null,
    ville: txt(champ("ville", actuelle?.ville ?? ""), 80) || null,
    quartier: txt(champ("quartier", actuelle?.quartier ?? ""), 80) || null,
    categories,
    whatsapp, wave_link: waveLink, om_numero: omNumero,
    statut, plan_code: planCode,
    modes_livraison: modes,
    accepte_commandes: accepteCommandes, ouverte,
    horaire_debut: horaireDebut, horaire_fin: horaireFin,
    jours_fermes: joursFermes, horaires_semaine: planning,
    message_fermeture: messageFermeture,
    frais_zone_a: fraisA, frais_zone_b: fraisB, ordre,
    updated_at: new Date().toISOString(),
  };

  if (creation) {
    const activite = organisationCible
      ? (typeof organisationCible.metadata?.activite === "string" ? organisationCible.metadata.activite : null)
      : (txt(b.activite, 60) || null);
    let organisationId: string;
    let organisationCreee: string | null = null;
    if (organisationCible) {
      organisationId = organisationCible.id;
    } else {
      const { data: org, error: eOrg } = await db.from("organisations").insert({
        nom: nomPublic, type: "partenaire", statut: statutOrganisation(statut),
        telephone, email, adresse: commun.adresse, ville: commun.ville,
        metadata: { activite, cree_via: "admin-boutiques", slug },
      }).select("id");
      if (eOrg || !org?.[0]?.id) {
        console.error("Création organisation :", eOrg?.message);
        return json({ error: "Erreur serveur" }, 500);
      }
      organisationId = org[0].id;
      organisationCreee = organisationId;
    }
    const { data, error } = await db.from("boutiques").insert({
      ...commun, organisation_id: organisationId, est_boutique_proprietaire: false,
    }).select("id");
    if (error || !data?.[0]?.id) {
      console.error("Création boutique :", error?.message);
      if (organisationCreee) await db.from("organisations").delete().eq("id", organisationCreee);
      if (error?.code === "23505") return json({ error: "Cette adresse de boutique est déjà prise" }, 409);
      return json({ error: "Erreur serveur" }, 500);
    }
    await journaliser(db, acteur, "boutique.cree", "boutique", data[0].id, null, {
      nom_public: nomPublic, slug, statut, plan_code: planCode, activite, organisation_id: organisationId,
    }, data[0].id, organisationId);
    return json({ ok: true, id: data[0].id, slug, organisation_id: organisationId }, 201);
  }

  const deplacee = nouvelleOrganisationId !== actuelle.organisation_id;
  const { error } = await db.from("boutiques").update({
    ...commun,
    ...(deplacee ? { organisation_id: nouvelleOrganisationId as string } : {}),
  }).eq("id", id);
  if (error) {
    console.error("Modification boutique :", error.message);
    if (error.code === "23505") return json({ error: "Cette adresse de boutique est déjà prise" }, 409);
    return json({ error: "Erreur serveur" }, 500);
  }
  const { data: orgRowsCible } = await db.from("organisations").select("*").eq("id", nouvelleOrganisationId);
  const orgCible = organisationCible ?? orgRowsCible?.[0];
  const { data: boutiquesOrg } = await db.from("boutiques").select("id").eq("organisation_id", nouvelleOrganisationId);
  const orgSeule = (boutiquesOrg ?? []).filter((x: { id: string }) => x.id !== id).length === 0;
  const creeVia = orgCible?.metadata?.cree_via ?? "admin-boutiques";
  if (orgCible && orgSeule && creeVia === "admin-boutiques") {
    const activite = "activite" in b ? (txt(b.activite, 60) || null) : (orgCible.metadata?.activite ?? null);
    const metadata = { ...(orgCible.metadata ?? {}), activite };
    const { error: eOrg } = await db.from("organisations").update({
      nom: nomPublic, statut: statutOrganisation(statut), telephone, email,
      adresse: commun.adresse, ville: commun.ville, metadata, updated_at: new Date().toISOString(),
    }).eq("id", nouvelleOrganisationId);
    if (eOrg) console.error("Synchronisation organisation :", eOrg.message);
  }
  const avant = {
    nom_public: actuelle.nom_public, slug: actuelle.slug, statut: actuelle.statut,
    plan_code: actuelle.plan_code, modes_livraison: actuelle.modes_livraison,
    organisation_id: actuelle.organisation_id,
  };
  const apres = {
    nom_public: nomPublic, slug, statut, plan_code: planCode, modes_livraison: modes,
    organisation_id: nouvelleOrganisationId,
  };
  await journaliser(db, acteur, deplacee ? "boutique.rattachee" : "boutique.modifie", "boutique", id, avant, apres, id, nouvelleOrganisationId);
  return json({ ok: true, id, slug, organisation_id: nouvelleOrganisationId });
});
