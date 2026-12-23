import { clientIp, json, newPartnerPinRecord, pinPartenaireMatches, preflight, signActeur, verifyActeur, type Acteur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { permissionsPartenaire } from "../_shared/permissions.ts";
import { journaliser } from "../_shared/journal.ts";
import { appartenancesOrganisation, type AppartenancePartenaire } from "../_shared/scope.ts";
import { filtrerModulesActifs, messageModuleDesactive, MODULE_TABLEAU, moduleActif } from "../_shared/configuration.ts";

const DUREE_SESSION = 8 * 3600;
const MAX_ECHECS = 5;
const FENETRE_MIN = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOGIN = /^[a-z0-9._-]{3,30}$/;
const PIN = /^\d{6,8}$/;
const ACTIONS_PIN = new Set(["changer_pin", "pin"]);
const ACTIONS_SESSION = new Set(["profil", "choisir_organisation", "deconnexion"]);

type Db = { from: (table: string) => any };
const permissionsDe = (o: AppartenancePartenaire | null) => (o ? permissionsPartenaire(o.role) : []);
type Compte = {
  id: string;
  login: string;
  nom: string;
  role: string;
  pin_salt: string;
  pin_hash: string;
  actif: boolean;
  derniere_connexion?: string | null;
  boutique_id?: string | null;
  pin_a_changer?: boolean;
  token_version?: number;
};
type Appartenance = AppartenancePartenaire;

const refusModule = () => json({
  error: messageModuleDesactive(MODULE_TABLEAU),
  code: "module_desactive",
  module: MODULE_TABLEAU,
}, 403);

const cleIp = (req: Request) => `partenaire-ip:${clientIp(req)}`;
const cleLogin = (login: string) => `partenaire-login:${login}`;
const clePin = (compteId: string) => `partenaire-pin:${compteId}`;

const lireOrganisation = (v: unknown): string | undefined | null => {
  if (v === undefined || v === null || v === "") return undefined;
  return typeof v === "string" && UUID.test(v) ? v.toLowerCase() : null;
};

async function tropEssais(db: Db, cles: string[]): Promise<boolean> {
  const depuis = new Date(Date.now() - FENETRE_MIN * 60 * 1000).toISOString();
  try {
    for (const cle of cles) {
      const { count, error } = await db.from("login_attempts")
        .select("id", { count: "exact", head: true })
        .eq("ip", cle)
        .gte("created_at", depuis);
      if (error || typeof count !== "number") return true;
      if (count >= MAX_ECHECS) return true;
    }
    return false;
  } catch (erreur) {
    console.error("Lecture des tentatives de connexion impossible :", erreur instanceof Error ? erreur.message : "erreur inconnue");
    return true;
  }
}

async function enregistrerEchec(db: Db, cles: string[]): Promise<boolean> {
  try {
    for (const cle of cles) {
      const { error } = await db.from("login_attempts").insert({ ip: cle });
      if (error) return false;
    }
    return true;
  } catch (erreur) {
    console.error("Enregistrement d'une tentative de connexion impossible :", erreur instanceof Error ? erreur.message : "erreur inconnue");
    return false;
  }
}

async function reinitialiserEssais(db: Db, cles: string[]): Promise<void> {
  for (const cle of cles) await db.from("login_attempts").delete().eq("ip", cle);
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  let b: Record<string, unknown>;
  try {
    const valeur = await req.json();
    if (!valeur || typeof valeur !== "object" || Array.isArray(valeur)) return json({ error: "JSON invalide" }, 400);
    b = valeur as Record<string, unknown>;
  } catch {
    return json({ error: "JSON invalide" }, 400);
  }

  const action = typeof b.action === "string" ? b.action : "connexion";
  const db = getDb();

  if (action === "connexion") {
    const login = typeof b.login === "string" ? b.login.trim().toLowerCase() : "";
    const pin = typeof b.pin === "string" ? b.pin : "";
    if (!LOGIN.test(login)) return json({ error: "Identifiant invalide", code: "identifiant_invalide" }, 400);
    if (!PIN.test(pin)) return json({ error: "Le PIN doit contenir de 6 à 8 chiffres", code: "pin_invalide" }, 400);
    const demande = lireOrganisation(b.organisation_id);
    if (demande === null) return json({ error: "Organisation invalide", code: "organisation_invalide" }, 400);

    const cles = [cleIp(req), cleLogin(login)];
    if (await tropEssais(db, cles)) return json({ error: "Trop d'essais. Réessayez dans quelques minutes." }, 429);

    const { data: comptes, error } = await db.from("comptes").select("*").eq("login", login);
    if (error) return json({ error: "Erreur serveur" }, 500);
    const compte = ((comptes ?? []) as Compte[])[0] ?? null;
    let valide = false;
    try {
      if (compte && compte.actif === true && compte.role === "partner" && typeof compte.pin_hash === "string") {
        valide = await pinPartenaireMatches(pin, compte.pin_salt ?? "inconnu", compte.pin_hash);
      } else {
        await pinPartenaireMatches(pin, "inconnu", "v2$" + "0".repeat(64));
      }
    } catch (erreur) {
      console.error("Vérification du PIN partenaire impossible :", erreur instanceof Error ? erreur.message : "erreur inconnue");
      return json({ error: "Configuration serveur incomplète" }, 500);
    }

    if (!valide || !compte) {
      if (!(await enregistrerEchec(db, cles))) return json({ error: "Erreur serveur" }, 500);
      return json({ error: "Identifiant ou PIN incorrect" }, 401);
    }

    const app = await appartenancesOrganisation(db, compte.id, demande);
    if (!app) return json({ error: "Erreur serveur" }, 500);
    if (demande && !app.active) return json({ error: "Organisation non autorisée", code: "organisation_hors_portee" }, 403);
    const actives = await filtrerModulesActifs(db, app.organisations, MODULE_TABLEAU);
    if (!actives) return json({ error: "Erreur serveur" }, 500);
    if (app.organisations.length > 0 && actives.length === 0) return refusModule();
    if (demande && !actives.some((o) => o.id === demande)) return refusModule();
    const active = demande ? actives.find((o) => o.id === demande) ?? null : actives[0] ?? null;

    await reinitialiserEssais(db, cles);
    const maintenant = new Date().toISOString();
    const { error: erreurConnexion } = await db.from("comptes").update({ derniere_connexion: maintenant }).eq("id", compte.id);
    if (erreurConnexion) return json({ error: "Erreur serveur" }, 500);

    const version = Number.isInteger(compte.token_version) ? compte.token_version! : 0;
    const pinAChanger = compte.pin_a_changer === true;
    const acteur: Acteur = { sub: compte.id, nom: compte.nom, role: "partner", boutique_id: null, token_version: version };
    const token = await signActeur(acteur, DUREE_SESSION);
    await journaliser(db, acteur, "connexion", "session", null, null, null, null, active?.id ?? null);
    return json({
      token,
      nom: compte.nom,
      role: "partner",
      expires_in: DUREE_SESSION,
      pin_a_changer: pinAChanger,
      compte: { id: compte.id, login: compte.login, nom: compte.nom, role: compte.role, derniere_connexion: maintenant },
      organisations: app.organisations,
      organisation_active: active,
      permissions: permissionsDe(active),
    });
  }

  const acteur = await verifyActeur(req, ["partner"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);
  if (acteur.pin_a_changer === true && !ACTIONS_PIN.has(action)) {
    const actionJournal = ACTIONS_SESSION.has(action) ? action : "inconnue";
    await journaliser(db, acteur, "session.bloquee", "session", null, null, { action: actionJournal, motif: "pin_a_changer" });
    return json({ error: "Changement de PIN requis", code: "pin_a_changer" }, 403);
  }

  if (action === "profil") {
    const demande = lireOrganisation(b.organisation_id);
    if (demande === null) return json({ error: "Organisation invalide", code: "organisation_invalide" }, 400);
    const { data: comptes, error } = await db.from("comptes")
      .select("id, login, nom, role, derniere_connexion")
      .eq("id", acteur.sub);
    if (error) return json({ error: "Erreur serveur" }, 500);
    const compte = ((comptes ?? []) as Compte[])[0];
    if (!compte) return json({ error: "Non autorisé" }, 401);
    const app = await appartenancesOrganisation(db, acteur.sub, demande);
    if (!app) return json({ error: "Erreur serveur" }, 500);
    if (demande && !app.active) return json({ error: "Organisation non autorisée", code: "organisation_hors_portee" }, 403);
    const actives = await filtrerModulesActifs(db, app.organisations, MODULE_TABLEAU);
    if (!actives) return json({ error: "Erreur serveur" }, 500);
    if (app.organisations.length > 0 && actives.length === 0) return refusModule();
    if (demande && !actives.some((o) => o.id === demande)) return refusModule();
    const active = demande ? actives.find((o) => o.id === demande) ?? null : actives[0] ?? null;
    return json({
      ok: true,
      compte: { id: compte.id, login: compte.login, nom: compte.nom, role: compte.role, derniere_connexion: compte.derniere_connexion ?? null },
      organisations: app.organisations,
      organisation_active: active,
      permissions: permissionsDe(active),
    });
  }

  if (action === "choisir_organisation") {
    const demande = lireOrganisation(b.organisation_id);
    if (!demande) return json({ error: "Organisation invalide", code: "organisation_invalide" }, 400);
    const app = await appartenancesOrganisation(db, acteur.sub);
    if (!app) return json({ error: "Erreur serveur" }, 500);
    const organisation = app.organisations.find((o) => o.id === demande);
    if (!organisation) return json({ error: "Organisation non autorisée", code: "organisation_hors_portee" }, 403);
    const actif = await moduleActif(db, organisation.id, MODULE_TABLEAU);
    if (actif === null) return json({ error: "Erreur serveur" }, 500);
    if (!actif) return refusModule();
    await journaliser(db, acteur, "organisation.choisie", "organisation", organisation.id, null, null, null, organisation.id);
    return json({ ok: true, organisation, permissions: permissionsPartenaire(organisation.role) });
  }

  if (action === "deconnexion") {
    const version = acteur.token_version ?? 0;
    const { data, error } = await db.from("comptes")
      .update({ token_version: version + 1 })
      .eq("id", acteur.sub).eq("actif", true).eq("token_version", version)
      .select("id");
    if (error) return json({ error: "Erreur serveur" }, 500);
    if (!data || data.length === 0) return json({ error: "Non autorisé" }, 401);
    await journaliser(db, acteur, "deconnexion", "session", null);
    return json({ ok: true });
  }

  if (action === "changer_pin" || action === "pin") {
    const actuel = typeof b.pin_actuel === "string" ? b.pin_actuel : "";
    const nouveau = typeof b.nouveau_pin === "string" ? b.nouveau_pin : "";
    if (!PIN.test(actuel) || !PIN.test(nouveau)) return json({ error: "Le PIN doit contenir de 6 à 8 chiffres", code: "pin_invalide" }, 400);
    if (actuel === nouveau) return json({ error: "Le nouveau PIN doit être différent du PIN actuel", code: "pin_identique" }, 400);

    const cle = clePin(acteur.sub);
    if (await tropEssais(db, [cle])) return json({ error: "Trop d'essais. Réessayez dans quelques minutes." }, 429);
    const { data: comptes, error } = await db.from("comptes").select("*").eq("id", acteur.sub);
    if (error) return json({ error: "Erreur serveur" }, 500);
    const compte = ((comptes ?? []) as Compte[])[0];
    if (!compte) return json({ error: "Non autorisé" }, 401);

    try {
      const actuelValide = typeof compte.pin_hash === "string"
        && await pinPartenaireMatches(actuel, compte.pin_salt, compte.pin_hash);
      if (!actuelValide) {
        if (!(await enregistrerEchec(db, [cle]))) return json({ error: "Erreur serveur" }, 500);
        return json({ error: "PIN actuel incorrect" }, 401);
      }
    } catch (erreur) {
      console.error("Vérification du PIN partenaire impossible :", erreur instanceof Error ? erreur.message : "erreur inconnue");
      return json({ error: "Configuration serveur incomplète" }, 500);
    }

    let rec: { salt: string; hash: string };
    try {
      rec = await newPartnerPinRecord(nouveau);
    } catch (erreur) {
      console.error("Préparation du nouveau PIN partenaire impossible :", erreur instanceof Error ? erreur.message : "erreur inconnue");
      return json({ error: "Configuration serveur incomplète" }, 500);
    }
    const version = acteur.token_version ?? 0;
    const { data, error: erreurPin } = await db.from("comptes")
      .update({ pin_salt: rec.salt, pin_hash: rec.hash, pin_a_changer: false, token_version: version + 1 })
      .eq("id", acteur.sub).eq("actif", true).eq("token_version", version)
      .select("id");
    if (erreurPin) return json({ error: "Erreur serveur" }, 500);
    if (!data || data.length === 0) return json({ error: "Non autorisé" }, 401);
    await reinitialiserEssais(db, [cle]);
    await journaliser(db, acteur, "compte.pin", "compte", acteur.sub, null, { login: compte.login, origine: "partenaire" });
    return json({ ok: true });
  }

  return json({ error: "Action inconnue" }, 400);
});
