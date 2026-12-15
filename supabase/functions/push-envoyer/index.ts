// Envoi des alertes Web Push (appelé par pg_cron ou manuellement avec le secret cron).
// Chaque événement est envoyé immédiatement puis rappelé toutes les `rappel_minutes`
// tant que la commande, la course ou la mission reste dans l'état attendu.
import { json, preflight, type Acteur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { MISSION_ACTIFS } from "../_shared/missions.ts";
import { permissionsDe } from "../_shared/permissions.ts";
import { envoyerPush } from "../_shared/webpush.ts";

const FENETRE_HEURES = 24;
const MAX_ABONNEMENTS = 500;
const MAX_ENVOIS = 220;
const MAX_ECHECS = 5;
const ACTIFS = new Set<string>(MISSION_ACTIFS);

type Abonnement = {
  id: string;
  espace: "vendeur" | "admin" | "livreur";
  acteur_cle: string;
  compte_id: string | null;
  boutique_id: string | null;
  endpoint: string;
  p256dh: string;
  auth: string;
  echecs: number;
};

type Evenement = {
  espace: "vendeur" | "admin" | "livreur";
  cible: string | null;
  cle: string;
  permission?: string;
  charge: { title: string; body: string; url: string; tag: string; icon: string };
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fcfa = (n: unknown) => `${Number(n || 0).toLocaleString("fr-FR")} FCFA`;
const court = (id: string) => String(id).replace(/-/g, "").slice(0, 8).toUpperCase();

function memeSecret(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

async function permissionsAdmin(
  db: ReturnType<typeof getDb>,
  compteId: string | null,
  cache: Map<string, Set<string> | null>,
): Promise<Set<string> | null> {
  if (!compteId) return new Set(["*"]);
  if (cache.has(compteId)) return cache.get(compteId) ?? null;
  const { data } = await db.from("comptes").select("id,nom,role,actif,boutique_id,equipe_role").eq("id", compteId).maybeSingle();
  if (!data || !data.actif || data.role !== "admin") { cache.set(compteId, null); return null; }
  const acteur: Acteur = { sub: data.id, nom: data.nom, role: "admin", boutique_id: data.boutique_id ?? null };
  const perms = new Set((await permissionsDe(db, acteur)).permissions);
  cache.set(compteId, perms);
  return perms;
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  const db = getDb();
  const { data: configs } = await db.from("push_config").select("*").eq("id", true).limit(1);
  const config = configs?.[0];
  if (!config || !config.actif || !config.endpoint_url) return json({ error: "Notifications non configurées" }, 503);
  const entete = req.headers.get("authorization") ?? "";
  if (!entete.startsWith("Bearer ") || !memeSecret(entete.slice(7).trim(), config.cron_secret)) {
    return json({ error: "Non autorisé" }, 401);
  }

  const maintenant = Date.now();
  const depuis = new Date(maintenant - FENETRE_HEURES * 3600_000).toISOString();
  const [{ data: commandes }, { data: sousCommandes }, { data: missionsProposees }, { data: abonnements }] = await Promise.all([
    db.from("commandes").select("id,nom,total,boutique_id,created_at").eq("statut", "nouvelle").gte("created_at", depuis).order("created_at", { ascending: false }).limit(120),
    db.from("sous_commandes").select("id,reference,statut,mode_livraison,boutique_id,total_a_payer_xof,commande_principale_id,created_at")
      .in("statut", ["nouvelle", "prete"]).gte("created_at", depuis).order("created_at", { ascending: false }).limit(160),
    db.from("missions_logistiques").select("id,sous_commande_id,livreur_compte_id,created_at")
      .eq("statut", "proposee").gte("created_at", depuis).order("created_at", { ascending: false }).limit(120),
    db.from("push_abonnements").select("id,espace,acteur_cle,compte_id,boutique_id,endpoint,p256dh,auth,echecs").eq("actif", true).limit(MAX_ABONNEMENTS),
  ]);

  const listeAbonnements = (abonnements ?? []) as Abonnement[];
  const scs = (sousCommandes ?? []) as any[]; // deno-lint-ignore no-explicit-any
  const preteIds = scs.filter((s) => s.statut === "prete" && s.mode_livraison === "plateforme").map((s) => s.id);
  const parentsIds = [...new Set(scs.map((s) => s.commande_principale_id))];
  // deno-lint-ignore no-explicit-any
  const [{ data: parents }, { data: missionsActives }] = await Promise.all([
    parentsIds.length ? db.from("commandes_principales").select("id,reference,client_nom,client_telephone,adresse_livraison,ville_livraison").in("id", parentsIds) : Promise.resolve({ data: [] }),
    preteIds.length ? db.from("missions_logistiques").select("sous_commande_id,statut").in("sous_commande_id", preteIds).in("statut", [...ACTIFS]) : Promise.resolve({ data: [] }),
  ]);
  // deno-lint-ignore no-explicit-any
  const parentParId = new Map((parents ?? []).map((p: any) => [p.id, p]));
  const missionActive = new Set((missionsActives ?? []).map((m: any) => m.sous_commande_id)); // deno-lint-ignore no-explicit-any

  const events: Evenement[] = [];
  const ajouter = (e: Evenement) => { if (events.length < 400) events.push(e); };
  // deno-lint-ignore no-explicit-any
  for (const c of commandes ?? [] as any[]) {
    const corps = `#${court(c.id)} · ${c.nom || "Client"} · ${fcfa(c.total)}`;
    if (c.boutique_id) ajouter({ espace: "vendeur", cible: c.boutique_id, cle: `commande:${c.id}`, charge: { title: "Nouvelle commande", body: corps, url: "vendeur.html", tag: `commande:${c.id}`, icon: "icons/icon-192.png" } });
    ajouter({ espace: "admin", cible: null, cle: `commande:${c.id}`, permission: "commandes.voir", charge: { title: "Nouvelle commande", body: corps, url: "admin.html", tag: `commande:${c.id}`, icon: "icons/icon-192.png" } });
  }
  // deno-lint-ignore no-explicit-any
  for (const sc of scs) {
    const p: any = parentParId.get(sc.commande_principale_id);
    if (!p) continue;
    if (sc.statut === "nouvelle") {
      const corps = `#${sc.reference} · ${p.client_nom || "Client"} · ${fcfa(sc.total_a_payer_xof)}`;
      if (sc.boutique_id) ajouter({ espace: "vendeur", cible: sc.boutique_id, cle: `sc:${sc.id}`, charge: { title: "Nouvelle commande marketplace", body: corps, url: "vendeur.html", tag: `sc:${sc.id}`, icon: "icons/icon-192.png" } });
      ajouter({ espace: "admin", cible: null, cle: `sc:${sc.id}`, permission: "commandes.voir", charge: { title: "Nouvelle commande marketplace", body: corps, url: "admin.html", tag: `sc:${sc.id}`, icon: "icons/icon-192.png" } });
    } else if (sc.statut === "prete" && sc.mode_livraison === "plateforme" && !missionActive.has(sc.id)) {
      const adresse = [p.adresse_livraison, p.ville_livraison].filter(Boolean).join(", ");
      ajouter({
        espace: "admin", cible: null, cle: `course:${sc.id}:a_affecter`, permission: "livreurs.voir",
        charge: { title: "Course à affecter", body: `#${sc.reference} · ${p.client_nom || "Client"} · ${adresse}`, url: "admin.html", tag: `course:${sc.id}:a_affecter`, icon: "icons/icon-192.png" },
      });
    }
  }
  // deno-lint-ignore no-explicit-any
  const scParId = new Map(scs.map((s) => [s.id, s]));
  // deno-lint-ignore no-explicit-any
  for (const m of missionsProposees ?? [] as any[]) {
    if (!m.livreur_compte_id) continue;
    // deno-lint-ignore no-explicit-any
    const sc: any = scParId.get(m.sous_commande_id);
    const p: any = sc ? parentParId.get(sc.commande_principale_id) : null; // deno-lint-ignore no-explicit-any
    const adresse = p ? [p.adresse_livraison, p.ville_livraison].filter(Boolean).join(", ") : "";
    ajouter({
      espace: "livreur", cible: m.livreur_compte_id, cle: `mission:${m.id}:proposee`,
      charge: { title: "Nouvelle course à accepter", body: sc ? `#${sc.reference} · ${p?.client_nom || "Client"} · ${adresse}` : "Une course vous attend", url: "livreur.html", tag: `mission:${m.id}:proposee`, icon: "icons/icon-192.png" },
    });
  }

  const idsComptes = [...new Set(listeAbonnements.map((a) => a.compte_id).filter((x): x is string => Boolean(x)))];
  const idsLivreurs = listeAbonnements.filter((a) => a.espace === "livreur").map((a) => a.acteur_cle).filter((x) => UUID.test(x));
  const [{ data: comptes }, { data: dossiers }, { data: staffs }] = await Promise.all([
    idsComptes.length ? db.from("comptes").select("id,actif,role,boutique_id").in("id", idsComptes) : Promise.resolve({ data: [] }),
    idsLivreurs.length ? db.from("livreurs_dossiers").select("compte_id").eq("statut", "valide").in("compte_id", idsLivreurs) : Promise.resolve({ data: [] }),
    db.from("comptes").select("id").eq("role", "staff").eq("actif", true).limit(1),
  ]);
  // deno-lint-ignore no-explicit-any
  const compteParId = new Map((comptes ?? []).map((c: any) => [c.id, c]));
  const dossiersValides = new Set((dossiers ?? []).map((d: any) => d.compte_id)); // deno-lint-ignore no-explicit-any
  const staffActif = Boolean((staffs ?? []).length);

  const abonnementsValides: Abonnement[] = [];
  const aDesactiver: string[] = [];
  for (const a of listeAbonnements) {
    if (a.espace === "vendeur") {
      if (!a.boutique_id) { aDesactiver.push(a.id); continue; }
      if (!a.compte_id) {
        if (staffActif) { aDesactiver.push(a.id); continue; }
      } else {
        const c = compteParId.get(a.compte_id);
        if (!c || !c.actif || !["staff", "admin"].includes(c.role)) { aDesactiver.push(a.id); continue; }
      }
    } else if (a.espace === "admin") {
      if (a.compte_id) {
        const c = compteParId.get(a.compte_id);
        if (!c || !c.actif || c.role !== "admin") { aDesactiver.push(a.id); continue; }
      }
    } else {
      const c = a.compte_id ? compteParId.get(a.compte_id) : null;
      if (!c || !c.actif || c.role !== "livreur" || !dossiersValides.has(a.acteur_cle)) { aDesactiver.push(a.id); continue; }
    }
    abonnementsValides.push(a);
  }
  for (const id of aDesactiver) {
    await db.from("push_abonnements").update({ actif: false, maj_le: new Date().toISOString() }).eq("id", id);
  }

  const idsAbonnements = abonnementsValides.map((a) => a.id);
  const { data: journal } = idsAbonnements.length
    ? await db.from("push_envois").select("*").in("abonnement_id", idsAbonnements).limit(3000)
    : { data: [] };
  // deno-lint-ignore no-explicit-any
  const journalParCle = new Map((journal ?? []).map((j: any) => [`${j.abonnement_id}|${j.cle_evenement}`, j]));

  const cachePerms = new Map<string, Set<string> | null>();
  const aEnoyer: { abonnement: Abonnement; evenement: Evenement }[] = [];
  for (const e of events) {
    const candidats = abonnementsValides.filter((a) => {
      if (a.espace !== e.espace) return false;
      if (e.espace === "vendeur") return a.boutique_id === e.cible;
      if (e.espace === "livreur") return a.acteur_cle === e.cible;
      return true;
    });
    if (e.espace === "admin" && e.permission) {
      for (const a of candidats) {
        const perms = await permissionsAdmin(db, a.compte_id, cachePerms);
        if (!perms || (!perms.has("*") && !perms.has(e.permission))) continue;
        aEnoyer.push({ abonnement: a, evenement: e });
      }
    } else {
      for (const a of candidats) aEnoyer.push({ abonnement: a, evenement: e });
    }
  }

  const rappelMs = Math.max(1, Number(config.rappel_minutes) || 2) * 60_000;
  let envoyes = 0, rappels = 0, echecs = 0, desactives = 0, ignores = 0;
  const abonnementsCoupes = new Set<string>();
  for (const { abonnement, evenement } of aEnoyer.slice(0, MAX_ENVOIS)) {
    if (abonnementsCoupes.has(abonnement.id)) { ignores++; continue; }
    const cle = `${abonnement.id}|${evenement.cle}`;
    // deno-lint-ignore no-explicit-any
    const deja: any = journalParCle.get(cle);
    if (deja?.statut === "desactive") { ignores++; continue; }
    if (deja && new Date(deja.dernier_envoi).getTime() + rappelMs > maintenant) { ignores++; continue; }
    const resultat = await envoyerPush(
      { endpoint: abonnement.endpoint, p256dh: abonnement.p256dh, auth: abonnement.auth },
      { ...evenement.charge, data: { espace: evenement.espace, cle: evenement.cle } },
    );
    const date = new Date().toISOString();
    const nb = Number(deja?.nb_envois || 0) + 1;
    if (resultat.ok) {
      envoyes++;
      if (deja) rappels++;
      await enregistrerLigne(db, deja, abonnement.id, evenement.cle, date, nb, "envoye");
      if (abonnement.echecs) await db.from("push_abonnements").update({ echecs: 0, maj_le: date }).eq("id", abonnement.id);
    } else {
      echecs++;
      const expire = resultat.status === 404 || resultat.status === 410;
      const totalEchecs = Number(abonnement.echecs || 0) + 1;
      await enregistrerLigne(db, deja, abonnement.id, evenement.cle, date, nb, expire ? "desactive" : "echec");
      const coupe = expire || totalEchecs >= MAX_ECHECS;
      if (coupe) { desactives++; abonnementsCoupes.add(abonnement.id); }
      await db.from("push_abonnements").update({
        echecs: totalEchecs,
        actif: !coupe,
        maj_le: date,
      }).eq("id", abonnement.id);
    }
  }

  return json({
    ok: true,
    evenements: events.length,
    abonnements: abonnementsValides.length,
    a_envoyer: aEnoyer.length,
    envoyes, rappels, echecs, desactives, ignores,
    tronque: aEnoyer.length > MAX_ENVOIS,
  });
});

// deno-lint-ignore no-explicit-any
async function enregistrerLigne(
  db: ReturnType<typeof getDb>,
  deja: any,
  abonnementId: string,
  cle: string,
  date: string,
  nbEnvois: number,
  statut: string,
): Promise<void> {
  if (deja) {
    await db.from("push_envois").update({ dernier_envoi: date, nb_envois: nbEnvois, statut })
      .eq("abonnement_id", abonnementId).eq("cle_evenement", cle);
    deja.dernier_envoi = date; deja.nb_envois = nbEnvois; deja.statut = statut;
    return;
  }
  const { error } = await db.from("push_envois").insert({
    abonnement_id: abonnementId, cle_evenement: cle, dernier_envoi: date, nb_envois: nbEnvois, statut,
  });
  if (error && error.code === "23505") {
    await db.from("push_envois").update({ dernier_envoi: date, nb_envois: nbEnvois, statut })
      .eq("abonnement_id", abonnementId).eq("cle_evenement", cle);
  } else if (error) {
    console.error("push-envoyer journal :", error.message);
  }
}
