import { exiger } from "../_shared/permissions.ts";
import { json, newPartnerPinRecord, preflight, verifyActeur, type Acteur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { roleOrganisationValide } from "../_shared/scope.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOGIN = /^[a-z0-9._-]{3,30}$/;
const PIN = /^\d{6,8}$/;

const txt = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const uuid = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase();
  return UUID.test(s) ? s : null;
};
const present = (b: Record<string, unknown>, k: string): boolean => Object.prototype.hasOwnProperty.call(b, k);

async function genererPin(): Promise<string> {
  const max = 1000000;
  const limite = Math.floor(4294967296 / max) * max;
  const octets = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(octets);
    if (octets[0] < limite) return String(octets[0] % max).padStart(6, "0");
  }
}

async function chargerCompte(db: any, id: string): Promise<{ compte: any | null; erreur: Response | null }> {
  const { data, error } = await db.from("comptes").select("*").eq("id", id);
  if (error) return { compte: null, erreur: json({ error: "Erreur serveur" }, 500) };
  const compte = data?.[0] ?? null;
  if (!compte) return { compte: null, erreur: json({ error: "Compte introuvable" }, 404) };
  if (compte.role !== "partner") return { compte: null, erreur: json({ error: "Ce compte n'est pas un compte partenaire" }, 403) };
  return { compte, erreur: null };
}

async function chargerOrganisation(db: any, id: string): Promise<{ organisation: any | null; erreur: Response | null }> {
  const { data, error } = await db.from("organisations").select("*").eq("id", id);
  if (error) return { organisation: null, erreur: json({ error: "Erreur serveur" }, 500) };
  const organisation = data?.[0] ?? null;
  if (!organisation) return { organisation: null, erreur: json({ error: "Organisation introuvable" }, 404) };
  return { organisation, erreur: null };
}

async function trouverMembre(db: any, b: Record<string, any>): Promise<{ membre: any | null; erreur: Response | null }> {
  if (present(b, "membre_id")) {
    const id = uuid(b.membre_id);
    if (!id) return { membre: null, erreur: json({ error: "Membre invalide" }, 400) };
    const { data, error } = await db.from("membres_organisation").select("*").eq("id", id);
    if (error) return { membre: null, erreur: json({ error: "Erreur serveur" }, 500) };
    if (!data?.[0]) return { membre: null, erreur: json({ error: "Membre introuvable" }, 404) };
    return { membre: data[0], erreur: null };
  }
  const organisationId = uuid(b.organisation_id);
  const compteId = uuid(b.compte_id ?? b.id);
  if (!organisationId) return { membre: null, erreur: json({ error: "Organisation invalide" }, 400) };
  if (!compteId) return { membre: null, erreur: json({ error: "Compte invalide" }, 400) };
  const { data, error } = await db.from("membres_organisation").select("*").eq("organisation_id", organisationId).eq("compte_id", compteId);
  if (error) return { membre: null, erreur: json({ error: "Erreur serveur" }, 500) };
  if (!data?.[0]) return { membre: null, erreur: json({ error: "Membre introuvable" }, 404) };
  return { membre: data[0], erreur: null };
}

async function estDernierProprietaireActif(db: any, membre: any): Promise<boolean | null> {
  if (membre.role !== "proprietaire" || membre.actif !== true) return false;
  const { data, error } = await db.from("membres_organisation").select("id").eq("organisation_id", membre.organisation_id).eq("role", "proprietaire").eq("actif", true);
  if (error) return null;
  return (data ?? []).filter((m: any) => m.id !== membre.id).length === 0;
}

async function journaliserComptes(db: any, acteur: Acteur, action: string, compteId: string, avant: unknown, apres: unknown, organisations: string[]): Promise<void> {
  const uniques = [...new Set(organisations.filter((id) => typeof id === "string" && id))];
  if (uniques.length === 0) {
    await journaliser(db, acteur, action, "compte", compteId, avant, apres, null, null);
    return;
  }
  for (const organisationId of uniques) {
    await journaliser(db, acteur, action, "compte", compteId, avant, apres, null, organisationId);
  }
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const db = getDb();
  const acteur = await verifyActeur(req, ["admin"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);

  if (req.method === "GET") {
    const r = await exiger(db, acteur, "comptes.vendeurs");
    if (r) return r;
    const filtreBrut = new URL(req.url).searchParams.get("organisation_id");
    let filtreOrganisation: string | null = null;
    if (filtreBrut !== null) {
      filtreOrganisation = uuid(filtreBrut);
      if (!filtreOrganisation) return json({ error: "Organisation invalide" }, 400);
    }
    const [comptesRes, membresRes, orgsRes] = await Promise.all([
      db.from("comptes").select("*").eq("role", "partner"),
      db.from("membres_organisation").select("*"),
      db.from("organisations").select("*"),
    ]);
    if (comptesRes.error || membresRes.error || orgsRes.error) return json({ error: "Erreur serveur" }, 500);
    const orgs = new Map<string, any>((orgsRes.data ?? []).map((o: any) => [o.id, o]));
    const membres = (membresRes.data ?? []).filter((m: any) => filtreOrganisation === null || m.organisation_id === filtreOrganisation);
    const comptes = (comptesRes.data ?? [])
      .map((c: any) => {
        const appartenances = membres
          .filter((m: any) => m.compte_id === c.id)
          .map((m: any) => {
            const o = orgs.get(m.organisation_id);
            return {
              id: m.id,
              membre_id: m.id,
              organisation_id: m.organisation_id,
              organisation_nom: o?.nom ?? null,
              organisation_type: o?.type ?? null,
              organisation_statut: o?.statut ?? null,
              role: m.role,
              role_organisation: m.role,
              actif: m.actif === true,
              depuis: m.created_at ?? null,
            };
          });
        return {
          id: c.id,
          compte_id: c.id,
          login: c.login,
          nom: c.nom,
          role: "partner",
          actif: c.actif === true,
          pin_a_changer: c.pin_a_changer === true,
          derniere_connexion: c.derniere_connexion ?? null,
          created_at: c.created_at ?? null,
          membres: appartenances,
          nb_organisations: appartenances.length,
        };
      })
      .filter((c: any) => filtreOrganisation === null || c.membres.length > 0)
      .sort((a: any, b: any) => String(a.nom ?? "").localeCompare(String(b.nom ?? ""), "fr") || String(a.login).localeCompare(String(b.login)));
    return json(comptes);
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

  const r = await exiger(db, acteur, "comptes.vendeurs", true);
  if (r) return r;
  const action = txt(b.action, 40);
  if (!action) return json({ error: "Action obligatoire" }, 400);

  if (action === "creer") {
    const organisationId = uuid(b.organisation_id);
    if (!organisationId) return json({ error: "Organisation invalide" }, 400);
    const { erreur: errOrg } = await chargerOrganisation(db, organisationId);
    if (errOrg) return errOrg;
    const login = txt(b.login, 30).toLowerCase();
    if (!LOGIN.test(login)) return json({ error: "Identifiant : 3 à 30 caractères (lettres minuscules, chiffres, . _ -)" }, 400);
    const nom = txt(b.nom, 60);
    if (!nom) return json({ error: "Nom obligatoire" }, 400);
    const role = b.role_organisation ?? b.role;
    if (!roleOrganisationValide(role)) return json({ error: "Rôle d'organisation invalide" }, 400);
    let pin: string;
    let genere = false;
    if (present(b, "pin") && b.pin !== null && b.pin !== "") {
      if (typeof b.pin !== "string" || !PIN.test(b.pin)) return json({ error: "Le PIN doit contenir de 6 à 8 chiffres" }, 400);
      pin = b.pin;
    } else {
      pin = await genererPin();
      genere = true;
    }
    const { data: existants, error: errLogin } = await db.from("comptes").select("id").eq("login", login);
    if (errLogin) return json({ error: "Erreur serveur" }, 500);
    if (existants && existants.length > 0) return json({ error: "Cet identifiant existe déjà" }, 409);
    let rec: { salt: string; hash: string };
    try {
      rec = await newPartnerPinRecord(pin);
    } catch (erreur) {
      console.error("Préparation du PIN partenaire impossible :", erreur instanceof Error ? erreur.message : "erreur inconnue");
      return json({ error: "Configuration serveur incomplète" }, 500);
    }
    const { data: comptes, error: errCompte } = await db.from("comptes").insert({
      login,
      nom,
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
      if (errCompte?.code === "23505") return json({ error: "Cet identifiant existe déjà" }, 409);
      console.error("Création compte partenaire :", errCompte?.message ?? "identifiant absent");
      return json({ error: "Erreur serveur" }, 500);
    }
    const compteId = comptes[0].id as string;
    const { data: membres, error: errMembre } = await db.from("membres_organisation").insert({
      organisation_id: organisationId,
      compte_id: compteId,
      role,
      actif: true,
    }).select("id");
    if (errMembre || !membres?.[0]?.id) {
      await db.from("comptes").delete().eq("id", compteId);
      if (errMembre?.code === "23505") return json({ error: "Ce compte est déjà membre de l'organisation" }, 409);
      console.error("Création membre partenaire :", errMembre?.message ?? "identifiant absent");
      return json({ error: "Erreur serveur" }, 500);
    }
    const membreId = membres[0].id as string;
    await journaliser(db, acteur, "partenaire.cree", "compte", compteId, null, {
      login, nom, organisation_id: organisationId, role_organisation: role, pin_a_changer: true,
    }, null, organisationId);
    return json({
      ok: true,
      id: compteId,
      compte_id: compteId,
      membre_id: membreId,
      organisation_id: organisationId,
      login,
      nom,
      role_organisation: role,
      actif: true,
      pin_a_changer: true,
      ...(genere ? { pin_temporaire: pin } : {}),
    }, 201);
  }

  if (action === "role" || action === "membre_role") {
    const { membre, erreur } = await trouverMembre(db, b);
    if (erreur) return erreur;
    const nouveauRole = b.role_organisation ?? b.role;
    if (!roleOrganisationValide(nouveauRole)) return json({ error: "Rôle d'organisation invalide" }, 400);
    const { compte, erreur: errCompte } = await chargerCompte(db, membre.compte_id);
    if (errCompte) return errCompte;
    if (membre.role === nouveauRole) {
      return json({ ok: true, inchange: true, membre_id: membre.id, organisation_id: membre.organisation_id, compte_id: membre.compte_id, role_organisation: nouveauRole });
    }
    if (membre.role === "proprietaire" && nouveauRole !== "proprietaire") {
      const dernier = await estDernierProprietaireActif(db, membre);
      if (dernier === null) return json({ error: "Erreur serveur" }, 500);
      if (dernier) return json({ error: "Impossible de rétrograder le dernier propriétaire actif de l'organisation" }, 409);
    }
    const { error } = await db.from("membres_organisation").update({ role: nouveauRole }).eq("id", membre.id);
    if (error) {
      console.error("Rôle membre partenaire :", error.message);
      return json({ error: "Erreur serveur" }, 500);
    }
    await journaliser(db, acteur, "partenaire.role", "membre", membre.id, {
      organisation_id: membre.organisation_id, compte_id: membre.compte_id, login: compte?.login ?? null, role_organisation: membre.role,
    }, {
      organisation_id: membre.organisation_id, compte_id: membre.compte_id, login: compte?.login ?? null, role_organisation: nouveauRole,
    }, null, membre.organisation_id);
    return json({ ok: true, membre_id: membre.id, organisation_id: membre.organisation_id, compte_id: membre.compte_id, role_organisation: nouveauRole });
  }

  if (action === "actif") {
    const compteId = uuid(b.compte_id ?? b.id);
    if (!compteId) return json({ error: "Compte invalide" }, 400);
    if (typeof b.actif !== "boolean") return json({ error: "Statut actif invalide" }, 400);
    const { compte, erreur } = await chargerCompte(db, compteId);
    if (erreur) return erreur;
    if ((compte.actif === true) === b.actif) {
      return json({ ok: true, inchange: true, compte_id: compteId, actif: b.actif });
    }
    const version = Number.isInteger(compte.token_version) ? compte.token_version : 0;
    const nouvelleVersion = b.actif ? version : version + 1;
    const { data: comptes, error } = await db.from("comptes").update(b.actif ? { actif: true } : { actif: false, token_version: nouvelleVersion }).eq("id", compteId).eq("role", "partner").select("id");
    if (error || !comptes || comptes.length === 0) {
      console.error("Statut compte partenaire :", error?.message ?? "compte introuvable");
      return json({ error: "Erreur serveur" }, 500);
    }
    const { data: membres } = await db.from("membres_organisation").select("organisation_id").eq("compte_id", compteId);
    const organisations = (membres ?? []).map((m: any) => m.organisation_id);
    await journaliserComptes(db, acteur, b.actif ? "partenaire.active" : "partenaire.desactive", compteId, {
      login: compte.login, actif: compte.actif === true, token_version: version,
    }, {
      login: compte.login, actif: b.actif, token_version: nouvelleVersion,
    }, organisations);
    return json({ ok: true, compte_id: compteId, actif: b.actif });
  }

  if (action === "pin") {
    const compteId = uuid(b.compte_id ?? b.id);
    if (!compteId) return json({ error: "Compte invalide" }, 400);
    const { compte, erreur } = await chargerCompte(db, compteId);
    if (erreur) return erreur;
    let pin: string;
    let genere = false;
    if (present(b, "pin") && b.pin !== null && b.pin !== "") {
      if (typeof b.pin !== "string" || !PIN.test(b.pin)) return json({ error: "Le PIN doit contenir de 6 à 8 chiffres" }, 400);
      pin = b.pin;
    } else {
      pin = await genererPin();
      genere = true;
    }
    let rec: { salt: string; hash: string };
    try {
      rec = await newPartnerPinRecord(pin);
    } catch (erreur) {
      console.error("Préparation du nouveau PIN partenaire impossible :", erreur instanceof Error ? erreur.message : "erreur inconnue");
      return json({ error: "Configuration serveur incomplète" }, 500);
    }
    const version = Number.isInteger(compte.token_version) ? compte.token_version : 0;
    const nouvelleVersion = version + 1;
    const { data: comptes, error } = await db.from("comptes").update({
      pin_salt: rec.salt, pin_hash: rec.hash, pin_a_changer: true, token_version: nouvelleVersion,
    }).eq("id", compteId).eq("role", "partner").select("id");
    if (error || !comptes || comptes.length === 0) {
      console.error("Réinitialisation PIN partenaire :", error?.message ?? "compte introuvable");
      return json({ error: "Erreur serveur" }, 500);
    }
    const { data: membres } = await db.from("membres_organisation").select("organisation_id").eq("compte_id", compteId);
    const organisations = (membres ?? []).map((m: any) => m.organisation_id);
    await journaliserComptes(db, acteur, "partenaire.pin", compteId, null, {
      login: compte.login, pin_a_changer: true, token_version: nouvelleVersion,
    }, organisations);
    return json({
      ok: true, compte_id: compteId, pin_a_changer: true, token_revoque: true,
      ...(genere ? { pin_temporaire: pin } : {}),
    });
  }

  if (action === "supprimer") {
    const compteId = uuid(b.compte_id ?? b.id);
    if (!compteId) return json({ error: "Compte invalide" }, 400);
    const { compte, erreur } = await chargerCompte(db, compteId);
    if (erreur) return erreur;
    if (txt(b.confirmation, 30).toLowerCase() !== String(compte.login).toLowerCase()) {
      return json({ error: "Confirmation incorrecte : saisissez l'identifiant du compte" }, 400);
    }
    const { data: membres, error: errMembres } = await db.from("membres_organisation").select("*").eq("compte_id", compteId);
    if (errMembres) return json({ error: "Erreur serveur" }, 500);
    for (const membre of membres ?? []) {
      const dernier = await estDernierProprietaireActif(db, membre);
      if (dernier === null) return json({ error: "Erreur serveur" }, 500);
      if (dernier) return json({ error: "Impossible de supprimer le dernier propriétaire actif d'une organisation" }, 409);
    }
    const [journalActeur, journalCible] = await Promise.all([
      db.from("journal").select("id").eq("acteur_id", compteId).limit(1),
      db.from("journal").select("id").eq("ressource", "compte").eq("ressource_id", compteId).limit(1),
    ]);
    if (journalActeur.error || journalCible.error) return json({ error: "Erreur serveur" }, 500);
    const aDejaConnexion = compte.derniere_connexion !== null && compte.derniere_connexion !== undefined;
    if (aDejaConnexion || (journalActeur.data ?? []).length > 0 || (journalCible.data ?? []).length > 0) {
      return json({ error: "Suppression impossible : ce compte possède déjà un historique. Désactivez le compte pour le conserver." }, 409);
    }
    const { data: suppression, error: errSuppression } = await db.rpc("supprimer_compte_partenaire", {
      p_compte_id: compteId,
      p_confirmation: String(b.confirmation ?? ""),
    });
    if (errSuppression || !suppression || typeof suppression.compte_id !== "string") {
      const message = String(errSuppression?.message ?? "");
      if (errSuppression?.code === "P0002" || message.includes("COMPTE_INTROUVABLE")) return json({ error: "Compte introuvable" }, 404);
      if (errSuppression?.code === "22023" || message.includes("CONFIRMATION_INCORRECTE")) {
        return json({ error: "Confirmation incorrecte : saisissez l'identifiant du compte" }, 400);
      }
      if (message.includes("DERNIER_PROPRIETAIRE_ACTIF")) {
        return json({ error: "Impossible de supprimer le dernier propriétaire actif d'une organisation" }, 409);
      }
      if (message.includes("HISTORIQUE_PRESENT")) {
        return json({ error: "Suppression impossible : ce compte possède déjà un historique. Désactivez le compte pour le conserver." }, 409);
      }
      if (message.includes("COMPTE_NON_PARTENAIRE")) return json({ error: "Action interdite sur ce compte" }, 403);
      console.error("Suppression transactionnelle compte partenaire :", errSuppression?.message ?? "réponse incomplète");
      return json({ error: "Erreur serveur" }, 500);
    }
    const organisations = Array.isArray(suppression.organisations)
      ? suppression.organisations.filter((id: any) => typeof id === "string")
      : [];
    await journaliserComptes(db, acteur, "partenaire.supprime", compteId, {
      login: typeof suppression.login === "string" ? suppression.login : compte.login,
      nom: typeof suppression.nom === "string" ? suppression.nom : compte.nom,
      organisations,
    }, null, organisations);
    return json({ ok: true, compte_id: compteId, supprime: true });
  }

  if (action === "membre_ajouter") {
    const organisationId = uuid(b.organisation_id);
    if (!organisationId) return json({ error: "Organisation invalide" }, 400);
    const compteId = uuid(b.compte_id ?? b.id);
    if (!compteId) return json({ error: "Compte invalide" }, 400);
    const role = b.role_organisation ?? b.role;
    if (!roleOrganisationValide(role)) return json({ error: "Rôle d'organisation invalide" }, 400);
    const { erreur: errOrg } = await chargerOrganisation(db, organisationId);
    if (errOrg) return errOrg;
    const { compte, erreur: errCompte } = await chargerCompte(db, compteId);
    if (errCompte) return errCompte;
    const { data: existants, error: errExistant } = await db.from("membres_organisation").select("id").eq("organisation_id", organisationId).eq("compte_id", compteId);
    if (errExistant) return json({ error: "Erreur serveur" }, 500);
    if (existants && existants.length > 0) return json({ error: "Ce compte est déjà membre de l'organisation" }, 409);
    const { data: membres, error } = await db.from("membres_organisation").insert({
      organisation_id: organisationId, compte_id: compteId, role, actif: true,
    }).select("id");
    if (error || !membres?.[0]?.id) {
      if (error?.code === "23505") return json({ error: "Ce compte est déjà membre de l'organisation" }, 409);
      console.error("Ajout membre partenaire :", error?.message ?? "identifiant absent");
      return json({ error: "Erreur serveur" }, 500);
    }
    const membreId = membres[0].id as string;
    await journaliser(db, acteur, "partenaire.membre_ajoute", "membre", membreId, null, {
      organisation_id: organisationId, compte_id: compteId, login: compte.login, role_organisation: role, actif: true,
    }, null, organisationId);
    return json({ ok: true, membre_id: membreId, organisation_id: organisationId, compte_id: compteId, role_organisation: role, actif: true }, 201);
  }

  if (action === "membre_actif") {
    const { membre, erreur } = await trouverMembre(db, b);
    if (erreur) return erreur;
    if (typeof b.actif !== "boolean") return json({ error: "Statut actif invalide" }, 400);
    const { compte, erreur: errCompte } = await chargerCompte(db, membre.compte_id);
    if (errCompte) return errCompte;
    if ((membre.actif === true) === b.actif) {
      return json({ ok: true, inchange: true, membre_id: membre.id, organisation_id: membre.organisation_id, compte_id: membre.compte_id, actif: b.actif });
    }
    if (!b.actif) {
      const dernier = await estDernierProprietaireActif(db, membre);
      if (dernier === null) return json({ error: "Erreur serveur" }, 500);
      if (dernier) return json({ error: "Impossible de désactiver le dernier propriétaire actif de l'organisation" }, 409);
    }
    const { error } = await db.from("membres_organisation").update({ actif: b.actif }).eq("id", membre.id);
    if (error) {
      console.error("Statut membre partenaire :", error.message);
      return json({ error: "Erreur serveur" }, 500);
    }
    await journaliser(db, acteur, b.actif ? "partenaire.membre_active" : "partenaire.membre_desactive", "membre", membre.id, {
      organisation_id: membre.organisation_id, compte_id: membre.compte_id, login: compte?.login ?? null, role_organisation: membre.role, actif: membre.actif === true,
    }, {
      organisation_id: membre.organisation_id, compte_id: membre.compte_id, login: compte?.login ?? null, role_organisation: membre.role, actif: b.actif,
    }, null, membre.organisation_id);
    return json({ ok: true, membre_id: membre.id, organisation_id: membre.organisation_id, compte_id: membre.compte_id, actif: b.actif });
  }

  if (action === "membre_retirer") {
    const { membre, erreur } = await trouverMembre(db, b);
    if (erreur) return erreur;
    const { compte, erreur: errCompte } = await chargerCompte(db, membre.compte_id);
    if (errCompte) return errCompte;
    const dernier = await estDernierProprietaireActif(db, membre);
    if (dernier === null) return json({ error: "Erreur serveur" }, 500);
    if (dernier) return json({ error: "Impossible de retirer le dernier propriétaire actif de l'organisation" }, 409);
    const { data: supprimes, error } = await db.from("membres_organisation").delete().eq("id", membre.id).select("id");
    if (error || !supprimes || supprimes.length === 0) {
      console.error("Retrait membre partenaire :", error?.message ?? "membre introuvable");
      return json({ error: "Erreur serveur" }, 500);
    }
    await journaliser(db, acteur, "partenaire.membre_retire", "membre", membre.id, {
      organisation_id: membre.organisation_id, compte_id: membre.compte_id, login: compte?.login ?? null, role_organisation: membre.role, actif: membre.actif === true,
    }, null, null, membre.organisation_id);
    return json({ ok: true, membre_id: membre.id, organisation_id: membre.organisation_id, compte_id: membre.compte_id, retire: true });
  }

  return json({ error: "Action inconnue" }, 400);
});
