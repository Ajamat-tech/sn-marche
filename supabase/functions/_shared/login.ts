// Connexion par identifiant + PIN (comptes individuels). Blocage après trop d'échecs.
//  - Espace admin : sans identifiant = compte principal (PIN en secret) ; avec identifiant = compte admin.
//  - Espace vendeur : identifiant obligatoire (compte staff ou admin). Tant qu'aucun compte staff n'existe,
//    l'ancien PIN partagé reste accepté pour la transition.
//  - Espace livreur : identifiant et PIN du compte livreur obligatoires, sans PIN partagé.
import { ACTEUR_HERITE, ACTEUR_ROOT, clientIp, hashPin, json, pinMatches, preflight, signActeur, type Acteur } from "./auth.ts";
import { getDb } from "./db.ts";
import { journaliser } from "./journal.ts";

const MAX_ECHECS = 5;
const FENETRE_MIN = 10;

export function makeLogin(espace: "vendeur" | "admin" | "livreur") {
  return async (req: Request): Promise<Response> => {
    const pre = preflight(req);
    if (pre) return pre;
    if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

    let pin = "", login = "";
    try {
      const b = await req.json();
      pin = String(b.pin ?? "");
      login = typeof b.login === "string" ? b.login.trim().toLowerCase() : "";
    } catch { return json({ error: "JSON invalide" }, 400); }
    if (!/^\d{4,8}$/.test(pin)) return json({ error: "PIN invalide" }, 400);
    if (login && !/^[a-z0-9._-]{3,30}$/.test(login)) return json({ error: "Identifiant invalide" }, 400);
    if (!login && espace === "livreur") return json({ error: "Identifiant requis", code: "identifiant_requis" }, 400);

    const cle = `${espace}:${clientIp(req)}`;
    const db = getDb();
    const depuis = new Date(Date.now() - FENETRE_MIN * 60 * 1000).toISOString();
    const { count } = await db.from("login_attempts").select("id", { count: "exact", head: true }).eq("ip", cle).gte("created_at", depuis);
    if ((count ?? 0) >= MAX_ECHECS) return json({ error: "Trop d'essais. Réessayez dans quelques minutes." }, 429);

    let acteur: Acteur | null = null;
    if (login) {
      const { data } = await db.from("comptes").select("*").eq("login", login);
      const c = data?.[0];
      // Calcul de l'empreinte même si le compte n'existe pas (temps de réponse identique).
      const h = await hashPin(pin, c?.pin_salt ?? "inconnu");
      const membre = c && c.role === "admin" && c.equipe_role && c.equipe_role !== "proprietaire"; // les membres d'équipe n'entrent que par l'espace admin
      const roleOk = espace === "vendeur"
        ? ["staff", "admin"].includes(c?.role) && !membre
        : espace === "livreur" ? c?.role === "livreur" : c?.role === "admin";
      const ok = c && c.actif && h === c.pin_hash && roleOk;
      if (ok) {
        acteur = { sub: c.id, nom: c.nom, role: c.role, boutique_id: c.boutique_id ?? null };
        await db.from("comptes").update({ derniere_connexion: new Date().toISOString() }).eq("id", c.id);
      }
    } else if (espace === "admin") {
      if (await pinMatches(pin, "admin", db)) acteur = { sub: ACTEUR_ROOT, nom: "Administrateur principal", role: "admin" };
    } else {
      const { data } = await db.from("comptes").select("id").eq("role", "staff").eq("actif", true);
      if (data && data.length > 0) return json({ error: "Identifiant requis", code: "identifiant_requis" }, 400);
      if (await pinMatches(pin, "vendeur", db)) acteur = { sub: ACTEUR_HERITE, nom: "Vendeur (PIN partagé)", role: "staff" };
    }

    if (!acteur) {
      await db.from("login_attempts").insert({ ip: cle });
      return json({ error: login ? "Identifiant ou PIN incorrect" : "PIN incorrect" }, 401);
    }
    await db.from("login_attempts").delete().eq("ip", cle);
    await journaliser(db, acteur, "connexion", "session", null);
    return json({ token: await signActeur(acteur), nom: acteur.nom, role: acteur.role, boutique_id: acteur.boutique_id ?? null });
  };
}
