import { exiger } from "../_shared/permissions.ts";
import { json, newPartnerPinRecord, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOGIN = /^[a-z0-9._-]{3,30}$/;
const COURIER = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STATUTS = ["en_attente", "actif", "suspendu", "refuse", "archive"];
const TYPES = ["partenaire", "interne"];
const CLES = /^[a-z0-9._-]{1,100}$/;

const txt = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const uuid = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase();
  return UUID.test(s) ? s : null;
};
const pays = (v: unknown): string => (typeof v === "string" ? v.trim().toUpperCase() : "");
const present = (b: Record<string, unknown>, k: string): boolean => Object.prototype.hasOwnProperty.call(b, k);
const activiteDe = (metadata: unknown): string | null => {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const a = (metadata as Record<string, unknown>).activite;
  return typeof a === "string" ? a : null;
};

async function genererPin(): Promise<string> {
  const max = 1000000;
  const limite = Math.floor(4294967296 / max) * max;
  const octets = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(octets);
    if (octets[0] < limite) return String(octets[0] % max).padStart(6, "0");
  }
}

async function chargerOrganisation(db: any, id: string): Promise<{ organisation: any | null; erreur: Response | null }> {
  const { data, error } = await db.from("organisations").select("*").eq("id", id);
  if (error) return { organisation: null, erreur: json({ error: "Erreur serveur" }, 500) };
  const organisation = data?.[0] ?? null;
  if (!organisation) return { organisation: null, erreur: json({ error: "Organisation introuvable" }, 404) };
  return { organisation, erreur: null };
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const db = getDb();
  const acteur = await verifyActeur(req, ["admin"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);

  if (req.method === "GET") {
    const r = await exiger(db, acteur, "boutiques.voir");
    if (r) return r;
    const filtreType = new URL(req.url).searchParams.get("type");
    if (filtreType !== null && !TYPES.includes(filtreType)) return json({ error: "Type invalide" }, 400);
    const [orgsRes, boutiquesRes, membresRes, comptesRes, configsRes] = await Promise.all([
      db.from("organisations").select("*"),
      db.from("boutiques").select("*"),
      db.from("membres_organisation").select("*"),
      db.from("comptes").select("*"),
      db.from("organisation_configuration").select("*"),
    ]);
    if (orgsRes.error || boutiquesRes.error || membresRes.error || comptesRes.error || configsRes.error) {
      return json({ error: "Erreur serveur" }, 500);
    }
    const comptes = new Map<string, any>((comptesRes.data ?? []).map((c: any) => [c.id, c]));
    const organisations = (orgsRes.data ?? [])
      .filter((o: any) => filtreType === null || o.type === filtreType)
      .map((o: any) => {
        const boutiques = (boutiquesRes.data ?? [])
          .filter((b: any) => b.organisation_id === o.id)
          .map((b: any) => ({ ...b }))
          .sort((a: any, b: any) => String(a.nom_public ?? "").localeCompare(String(b.nom_public ?? ""), "fr"));
        const membres = (membresRes.data ?? [])
          .filter((m: any) => m.organisation_id === o.id)
          .map((m: any) => {
            const c = comptes.get(m.compte_id);
            return {
              id: m.id,
              compte_id: m.compte_id,
              login: c?.login ?? null,
              nom: c?.nom ?? null,
              role: m.role,
              actif: m.actif === true,
              compte_actif: c?.actif === true,
              derniere_connexion: c?.derniere_connexion ?? null,
              created_at: m.created_at ?? null,
            };
          })
          .sort((a: any, b: any) => String(a.nom ?? a.login ?? "").localeCompare(String(b.nom ?? b.login ?? ""), "fr"));
        const configuration = (configsRes.data ?? [])
          .filter((c: any) => c.organisation_id === o.id)
          .map((c: any) => ({ cle: c.cle, valeur: c.valeur ?? null, updated_at: c.updated_at ?? null }))
          .sort((a: any, b: any) => String(a.cle).localeCompare(String(b.cle)));
        return {
          ...o,
          activite: activiteDe(o.metadata),
          boutiques,
          membres,
          configuration,
          nb_boutiques: boutiques.length,
          nb_membres_actifs: membres.filter((m: any) => m.actif && m.compte_actif).length,
          nb_proprietaires_actifs: membres.filter((m: any) => m.role === "proprietaire" && m.actif && m.compte_actif).length,
        };
      })
      .sort((a: any, b: any) => String(a.nom).localeCompare(String(b.nom), "fr"));
    return json(organisations);
  }

  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  let b: Record<string, any>;
  try {
    const brut = await req.json();
    if (!brut || typeof brut !== "object" || Array.isArray(brut)) return json({ error: "JSON invalide" }, 400);
    b = brut;
  } catch {
    return json({ error: "JSON invalide" }, 400);
  }

  const action = txt(b.action, 40) || ((b.id || b.organisation_id) ? "modifier" : "creer");
  const permission = action === "rattacher_boutique" ? "boutiques.modifier" : "comptes.vendeurs";
  const r = await exiger(db, acteur, permission, true);
  if (r) return r;

  if (action === "creer") {
    const nom = txt(b.nom, 120);
    if (!nom) return json({ error: "Nom obligatoire" }, 400);
    const type = present(b, "type") ? txt(b.type, 20) : "partenaire";
    if (!TYPES.includes(type)) return json({ error: "Type d'organisation invalide" }, 400);
    const statut = present(b, "statut") ? txt(b.statut, 20) : "en_attente";
    if (!STATUTS.includes(statut)) return json({ error: "Statut invalide" }, 400);
    const email = txt(b.email, 160).toLowerCase();
    if (email && !COURIER.test(email)) return json({ error: "Courriel invalide" }, 400);
    const codePays = present(b, "pays") ? pays(b.pays) : "SN";
    if (!/^[A-Z]{2}$/.test(codePays)) return json({ error: "Code pays invalide" }, 400);
    const proprietaire = b.proprietaire && typeof b.proprietaire === "object" && !Array.isArray(b.proprietaire) ? b.proprietaire : {};
    const login = txt(proprietaire.login ?? b.login ?? b.proprietaire_login, 30).toLowerCase();
    if (!LOGIN.test(login)) return json({ error: "Identifiant du propriétaire : 3 à 30 caractères (lettres minuscules, chiffres, . _ -)" }, 400);
    const nomProprietaire = txt(proprietaire.nom ?? b.nom_proprietaire ?? b.proprietaire_nom, 60) || nom;
    const activite = present(b, "activite") ? (txt(b.activite, 60) || null) : null;

    const { data: existants, error: errLogin } = await db.from("comptes").select("id").eq("login", login);
    if (errLogin) return json({ error: "Erreur serveur" }, 500);
    if (existants && existants.length > 0) return json({ error: "Cet identifiant existe déjà" }, 409);

    const pin = await genererPin();
    let rec: { salt: string; hash: string };
    try {
      rec = await newPartnerPinRecord(pin);
    } catch (erreur) {
      console.error("Préparation du PIN propriétaire impossible :", erreur instanceof Error ? erreur.message : "erreur inconnue");
      return json({ error: "Configuration serveur incomplète" }, 500);
    }

    const maintenant = new Date().toISOString();
    const { data: orgs, error: errOrg } = await db.from("organisations").insert({
      nom, type, statut,
      telephone: txt(b.telephone, 30) || null,
      email: email || null,
      adresse: txt(b.adresse, 200) || null,
      ville: txt(b.ville, 80) || null,
      pays: codePays,
      metadata: { activite, cree_via: "admin-organisations" },
      created_at: maintenant,
      updated_at: maintenant,
    }).select("id");
    if (errOrg || !orgs?.[0]?.id) {
      console.error("Création organisation :", errOrg?.message ?? "identifiant absent");
      return json({ error: "Erreur serveur" }, 500);
    }
    const orgId = orgs[0].id as string;

    const { data: comptes, error: errCompte } = await db.from("comptes").insert({
      login,
      nom: nomProprietaire,
      role: "partner",
      pin_salt: rec.salt,
      pin_hash: rec.hash,
      actif: true,
      pin_a_changer: true,
      token_version: 0,
      boutique_id: null,
      equipe_role: null,
      derniere_connexion: null,
    }).select("id, login, nom");
    if (errCompte || !comptes?.[0]?.id) {
      await db.from("organisations").delete().eq("id", orgId);
      if (errCompte?.code === "23505") return json({ error: "Cet identifiant existe déjà" }, 409);
      console.error("Création propriétaire :", errCompte?.message ?? "identifiant absent");
      return json({ error: "Erreur serveur" }, 500);
    }
    const compteId = comptes[0].id as string;

    const { data: membres, error: errMembre } = await db.from("membres_organisation").insert({
      organisation_id: orgId,
      compte_id: compteId,
      role: "proprietaire",
      actif: true,
    }).select("id");
    if (errMembre || !membres?.[0]?.id) {
      await db.from("comptes").delete().eq("id", compteId);
      await db.from("organisations").delete().eq("id", orgId);
      if (errMembre?.code === "23505") return json({ error: "Ce compte est déjà membre de l'organisation" }, 409);
      console.error("Création membre propriétaire :", errMembre?.message ?? "identifiant absent");
      return json({ error: "Erreur serveur" }, 500);
    }
    const membreId = membres[0].id as string;
    const proprietaireReponse = { compte_id: compteId, membre_id: membreId, login, nom: nomProprietaire, role: "proprietaire", actif: true };
    await journaliser(db, acteur, "organisation.cree", "organisation", orgId, null, {
      nom, type, statut, activite,
      proprietaire: { compte_id: compteId, membre_id: membreId, login, nom: nomProprietaire, role: "proprietaire" },
    }, null, orgId);
    return json({
      ok: true,
      id: orgId,
      organisation_id: orgId,
      organisation: {
        id: orgId, nom, type, statut,
        telephone: txt(b.telephone, 30) || null,
        email: email || null,
        adresse: txt(b.adresse, 200) || null,
        ville: txt(b.ville, 80) || null,
        pays: codePays,
        activite,
      },
      proprietaire: proprietaireReponse,
      pin_temporaire: pin,
      pin_a_changer: true,
    }, 201);
  }

  if (action === "modifier" || action === "statut") {
    const orgId = uuid(b.organisation_id ?? b.id);
    if (!orgId) return json({ error: "Organisation invalide" }, 400);
    const { organisation: o, erreur: errOrganisation } = await chargerOrganisation(db, orgId);
    if (errOrganisation) return errOrganisation;
    const nom = present(b, "nom") ? txt(b.nom, 120) : (txt(o.nom, 120) || "Organisation");
    if (!nom) return json({ error: "Nom obligatoire" }, 400);
    const type = present(b, "type") ? txt(b.type, 20) : (txt(o.type, 20) || "partenaire");
    if (!TYPES.includes(type)) return json({ error: "Type d'organisation invalide" }, 400);
    const statut = present(b, "statut") ? txt(b.statut, 20) : (txt(o.statut, 20) || "en_attente");
    if (!STATUTS.includes(statut)) return json({ error: "Statut invalide" }, 400);
    const email = present(b, "email") ? txt(b.email, 160).toLowerCase() : (txt(o.email, 160).toLowerCase());
    if (email && !COURIER.test(email)) return json({ error: "Courriel invalide" }, 400);
    const codePays = present(b, "pays") ? pays(b.pays) : (txt(o.pays, 2).toUpperCase() || "SN");
    if (!/^[A-Z]{2}$/.test(codePays)) return json({ error: "Code pays invalide" }, 400);
    const telephone = present(b, "telephone") ? (txt(b.telephone, 30) || null) : (o.telephone ?? null);
    const adresse = present(b, "adresse") ? (txt(b.adresse, 200) || null) : (o.adresse ?? null);
    const ville = present(b, "ville") ? (txt(b.ville, 80) || null) : (o.ville ?? null);
    const ancienneMeta = o.metadata && typeof o.metadata === "object" && !Array.isArray(o.metadata) ? o.metadata : {};
    const metadata = present(b, "activite") ? { ...ancienneMeta, activite: txt(b.activite, 60) || null } : ancienneMeta;
    const maintenant = new Date().toISOString();
    const { error } = await db.from("organisations").update({
      nom, type, statut, telephone, email: email || null, adresse, ville, pays: codePays, metadata, updated_at: maintenant,
    }).eq("id", orgId);
    if (error) {
      console.error("Modification organisation :", error.message);
      return json({ error: "Erreur serveur" }, 500);
    }
    const avant = { nom: o.nom, type: o.type, statut: o.statut, telephone: o.telephone ?? null, email: o.email ?? null, adresse: o.adresse ?? null, ville: o.ville ?? null, pays: o.pays ?? null, activite: activiteDe(o.metadata) };
    const apres = { nom, type, statut, telephone, email: email || null, adresse, ville, pays: codePays, activite: activiteDe(metadata) };
    const actionJournal = o.statut !== statut ? "organisation.statut" : "organisation.modifiee";
    await journaliser(db, acteur, actionJournal, "organisation", orgId, avant, apres, null, orgId);
    return json({ ok: true, id: orgId, organisation_id: orgId, nom, type, statut, activite: activiteDe(metadata) });
  }

  if (action === "configuration") {
    const orgId = uuid(b.organisation_id ?? b.id);
    if (!orgId) return json({ error: "Organisation invalide" }, 400);
    const { organisation: o, erreur: errOrganisation } = await chargerOrganisation(db, orgId);
    if (errOrganisation) return errOrganisation;
    const cle = txt(b.cle, 100).toLowerCase();
    if (!CLES.test(cle)) return json({ error: "Clé de configuration invalide" }, 400);
    if (!present(b, "valeur") || b.valeur === undefined || b.valeur === null) return json({ error: "Valeur obligatoire" }, 400);
    const { data: existantes, error: errLecture } = await db.from("organisation_configuration").select("*").eq("organisation_id", orgId).eq("cle", cle);
    if (errLecture) return json({ error: "Erreur serveur" }, 500);
    const avant = existantes?.[0] ?? null;
    if (avant) {
      const { error } = await db.from("organisation_configuration").update({ valeur: b.valeur, updated_at: new Date().toISOString() }).eq("organisation_id", orgId).eq("cle", cle);
      if (error) {
        console.error("Configuration organisation :", error.message);
        return json({ error: "Erreur serveur" }, 500);
      }
    } else {
      const { error } = await db.from("organisation_configuration").insert({ organisation_id: orgId, cle, valeur: b.valeur });
      if (error) {
        if (error.code === "23505") {
          const { error: errMaj } = await db.from("organisation_configuration").update({ valeur: b.valeur, updated_at: new Date().toISOString() }).eq("organisation_id", orgId).eq("cle", cle);
          if (errMaj) return json({ error: "Erreur serveur" }, 500);
        } else {
          console.error("Configuration organisation :", error.message);
          return json({ error: "Erreur serveur" }, 500);
        }
      }
    }
    await journaliser(db, acteur, "organisation.configuration", "organisation", orgId, avant ? { cle, valeur: avant.valeur ?? null } : null, { cle, valeur: b.valeur }, null, orgId);
    return json({ ok: true, organisation_id: orgId, cle, valeur: b.valeur });
  }

  if (action === "configuration_supprimer") {
    const orgId = uuid(b.organisation_id ?? b.id);
    if (!orgId) return json({ error: "Organisation invalide" }, 400);
    const { organisation: o, erreur: errOrganisation } = await chargerOrganisation(db, orgId);
    if (errOrganisation) return errOrganisation;
    const cle = txt(b.cle, 100).toLowerCase();
    if (!CLES.test(cle)) return json({ error: "Clé de configuration invalide" }, 400);
    const { data: existantes, error: errLecture } = await db.from("organisation_configuration").select("*").eq("organisation_id", orgId).eq("cle", cle);
    if (errLecture) return json({ error: "Erreur serveur" }, 500);
    const avant = existantes?.[0] ?? null;
    if (!avant) return json({ error: "Clé de configuration introuvable" }, 404);
    const { error } = await db.from("organisation_configuration").delete().eq("organisation_id", orgId).eq("cle", cle);
    if (error) {
      console.error("Suppression configuration organisation :", error.message);
      return json({ error: "Erreur serveur" }, 500);
    }
    await journaliser(db, acteur, "organisation.configuration_supprimee", "organisation", orgId, { cle, valeur: avant.valeur ?? null }, null, null, orgId);
    return json({ ok: true, organisation_id: orgId, cle });
  }

  if (action === "rattacher_boutique") {
    const orgId = uuid(b.organisation_id);
    if (!orgId) return json({ error: "Organisation invalide" }, 400);
    const boutiqueId = uuid(b.boutique_id);
    if (!boutiqueId) return json({ error: "Boutique invalide" }, 400);
    const { organisation: o, erreur: errOrganisation } = await chargerOrganisation(db, orgId);
    if (errOrganisation) return errOrganisation;
    const { data: boutiques, error: errBoutique } = await db.from("boutiques").select("*").eq("id", boutiqueId);
    if (errBoutique) return json({ error: "Erreur serveur" }, 500);
    const boutique = boutiques?.[0];
    if (!boutique) return json({ error: "Boutique introuvable" }, 404);
    if (txt(b.confirmation, 120) !== String(boutique.slug)) {
      return json({ error: "Confirmation incorrecte : saisissez le slug de la boutique" }, 400);
    }
    if (boutique.est_boutique_proprietaire === true) return json({ error: "La boutique principale ne peut pas être rattachée à une organisation" }, 409);
    if (boutique.organisation_id === orgId) return json({ ok: true, organisation_id: orgId, boutique_id: boutiqueId, deja_rattachee: true });
    const maintenant = new Date().toISOString();
    const { error } = await db.from("boutiques").update({ organisation_id: orgId, updated_at: maintenant }).eq("id", boutiqueId);
    if (error) {
      console.error("Rattachement boutique :", error.message);
      return json({ error: "Erreur serveur" }, 500);
    }
    await db.from("organisations").update({ updated_at: maintenant }).eq("id", orgId);
    if (boutique.organisation_id) await db.from("organisations").update({ updated_at: maintenant }).eq("id", boutique.organisation_id);
    await journaliser(db, acteur, "boutique.rattachee", "boutique", boutiqueId, {
      organisation_id: boutique.organisation_id ?? null, slug: boutique.slug ?? null, nom_public: boutique.nom_public ?? null,
    }, {
      organisation_id: orgId, slug: boutique.slug ?? null, nom_public: boutique.nom_public ?? null,
    }, boutiqueId, orgId);
    return json({ ok: true, organisation_id: orgId, boutique_id: boutiqueId, ancienne_organisation_id: boutique.organisation_id ?? null });
  }

  return json({ error: "Action inconnue" }, 400);
});
