// Espace Client : inscription, connexion, profil et adresses.
// POST { action: "inscription" | "connexion" | "rafraichir" | "profil" | "mot_de_passe" | "adresse_enregistrer" | "adresse_supprimer" }
// GET  ?  (avec jeton)  -> profil + adresses
// GET  ?commandes=1     -> profil + adresses + 20 dernières commandes marketplace
import { clientIp, json, preflight } from "../_shared/auth.ts";
import { emailDe, normaliserTel, tentatives, verifyClient } from "../_shared/client.ts";
import { getAnon, getDb } from "../_shared/db.ts";
import { statutAffiche, statutCommande } from "../_shared/statuts.ts";

const MAX_ECHECS_IP = 10, MAX_ECHECS_TEL = 5, FENETRE = 10;     // connexions
const MAX_INSCRIPTIONS_IP = 5, FENETRE_INSCRIPTION = 60;        // inscriptions
const MDP_MIN = 6, MDP_MAX = 72;

// deno-lint-ignore no-explicit-any
const sessionDe = (s: any) => ({ access_token: s.access_token, refresh_token: s.refresh_token, expires_in: s.expires_in });
const mdpValide = (m: unknown): m is string => typeof m === "string" && m.length >= MDP_MIN && m.length <= MDP_MAX;
const texte = (v: unknown, max: number) => typeof v === "string" ? v.trim().slice(0, max) : "";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const db = getDb();

  if (req.method === "GET") {
    const c = await verifyClient(req, db);
    if (!c) return json({ error: "Non autorisé" }, 401);
    const { data: adr } = await db.from("adresses_clients").select("*").eq("user_id", c.user_id);
    const adresses = (adr ?? []).map(a => ({ id: a.id, libelle: a.libelle, adresse: a.adresse, ville: a.ville, instructions: a.instructions, lat: a.lat, lng: a.lng, principale: a.principale }));
    const client = { nom: c.nom, tel: c.tel };
    if (new URL(req.url).searchParams.get("commandes") !== "1") return json({ client, adresses });

    const { data: parents } = await db.from("commandes_principales")
      .select("id,reference,created_at,total_commande_xof")
      .eq("client_user_id", c.user_id)
      .order("created_at", { ascending: false })
      .limit(20);
    const liste = parents ?? [];
    const ids = liste.map(p => p.id);
    // deno-lint-ignore no-explicit-any
    let sous: any[] = [], lignes: any[] = [], boutiques: any[] = [];
    if (ids.length) {
      const { data: scs } = await db.from("sous_commandes")
        .select("id,reference,commande_principale_id,boutique_id,statut,paiement_statut,total_a_payer_xof")
        .in("commande_principale_id", ids);
      sous = scs ?? [];
      const scIds = sous.map(s => s.id);
      const bIds = [...new Set(sous.map(s => s.boutique_id))];
      if (scIds.length) {
        const { data: ls } = await db.from("sous_commande_lignes")
          .select("sous_commande_id,nom_produit_snapshot,quantite,prix_unitaire_xof")
          .in("sous_commande_id", scIds);
        lignes = ls ?? [];
      }
      if (bIds.length) {
        const { data: bs } = await db.from("boutiques").select("id,nom_public").in("id", bIds);
        boutiques = bs ?? [];
      }
    }
    const nomsBoutiques = new Map(boutiques.map(b => [b.id, b.nom_public]));
    const lignesParSc = new Map();
    for (const l of lignes) {
      const arr = lignesParSc.get(l.sous_commande_id) ?? [];
      arr.push({ nom: l.nom_produit_snapshot, quantite: l.quantite, prix: l.prix_unitaire_xof });
      lignesParSc.set(l.sous_commande_id, arr);
    }
    const scParParent = new Map();
    for (const sc of sous) {
      const arr = scParParent.get(sc.commande_principale_id) ?? [];
      arr.push(sc);
      scParParent.set(sc.commande_principale_id, arr);
    }
    const commandes = liste.map(p => {
      const scs = scParParent.get(p.id) ?? [];
      return {
        reference: p.reference,
        date: p.created_at,
        total: p.total_commande_xof,
        statut: statutCommande(scs.map(s => s.statut)),
        sous_commandes: scs.map(sc => ({
          reference: sc.reference,
          boutique: nomsBoutiques.get(sc.boutique_id) ?? "",
          statut: statutAffiche(sc.statut),
          paiement_statut: sc.paiement_statut,
          total: sc.total_a_payer_xof,
          articles: lignesParSc.get(sc.id) ?? [],
        })),
      };
    });
    return json({ client, adresses, commandes });
  }
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }
  const ip = clientIp(req);

  // ---------------------------------------------------------------- inscription
  if (b.action === "inscription") {
    const tel = normaliserTel(b.tel), nom = texte(b.nom, 60);
    if (!tel) return json({ error: "Numéro de téléphone invalide", code: "tel_invalide" }, 400);
    if (nom.length < 2) return json({ error: "Nom requis", code: "nom_invalide" }, 400);
    if (!mdpValide(b.mot_de_passe)) return json({ error: `Mot de passe : ${MDP_MIN} caractères minimum`, code: "mdp_invalide" }, 400);
    if (b.mot_de_passe === tel) return json({ error: "Le mot de passe ne peut pas être le numéro de téléphone", code: "mdp_invalide" }, 400);

    const cle = `inscription:${ip}`;
    if (await tentatives(db, cle, FENETRE_INSCRIPTION) >= MAX_INSCRIPTIONS_IP) return json({ error: "Trop d'inscriptions. Réessayez plus tard." }, 429);
    await db.from("login_attempts").insert({ ip: cle });

    const { data: cree, error } = await db.auth.admin.createUser({
      email: emailDe(tel), password: b.mot_de_passe, email_confirm: true,
      app_metadata: { type_compte: "client" }, user_metadata: { nom },
    });
    if (error || !cree?.user) {
      if (error?.code === "email_exists" || /already|exists|registered/i.test(error?.message ?? "")) return json({ error: "Ce numéro a déjà un compte. Connectez-vous.", code: "tel_deja_inscrit" }, 409);
      console.error("createUser", error?.message);
      return json({ error: "Création du compte impossible" }, 500);
    }
    const uid = cree.user.id;
    const { error: e2 } = await db.from("profils").upsert({ user_id: uid, type_compte: "client", nom_complet: nom, telephone: tel, actif: true }, { onConflict: "user_id" });
    if (e2) {
      await db.auth.admin.deleteUser(uid);   // pas de compte à moitié créé
      console.error("profil", e2.message);
      return json({ error: "Création du compte impossible" }, 500);
    }
    const { data: s, error: e3 } = await getAnon().auth.signInWithPassword({ email: emailDe(tel), password: b.mot_de_passe });
    if (e3 || !s?.session) return json({ error: "Compte créé. Connectez-vous.", code: "connexion_requise" }, 201);
    return json({ ...sessionDe(s.session), client: { nom, tel } }, 201);
  }

  // ---------------------------------------------------------------- connexion
  if (b.action === "connexion") {
    const tel = normaliserTel(b.tel);
    if (!tel || typeof b.mot_de_passe !== "string" || !b.mot_de_passe) return json({ error: "Numéro ou mot de passe incorrect" }, 401);
    const cIp = `client:${ip}`, cTel = `clienttel:${tel}`;
    if (await tentatives(db, cIp, FENETRE) >= MAX_ECHECS_IP || await tentatives(db, cTel, FENETRE) >= MAX_ECHECS_TEL)
      return json({ error: "Trop d'essais. Réessayez dans quelques minutes." }, 429);
    const { data: s, error } = await getAnon().auth.signInWithPassword({ email: emailDe(tel), password: b.mot_de_passe });
    const uid = s?.user?.id;
    const { data: p } = uid ? await db.from("profils").select("*").eq("user_id", uid) : { data: null };
    const profil = p?.[0];
    if (error || !s?.session || !profil || !profil.actif || profil.type_compte !== "client") {
      await db.from("login_attempts").insert({ ip: cIp });
      await db.from("login_attempts").insert({ ip: cTel });
      return json({ error: "Numéro ou mot de passe incorrect" }, 401);
    }
    await db.from("login_attempts").delete().eq("ip", cIp);
    await db.from("login_attempts").delete().eq("ip", cTel);
    return json({ ...sessionDe(s.session), client: { nom: profil.nom_complet, tel } });
  }

  // ---------------------------------------------------------------- rafraichir la session
  if (b.action === "rafraichir") {
    if (typeof b.refresh_token !== "string" || !b.refresh_token) return json({ error: "Session invalide" }, 401);
    const { data: s, error } = await getAnon().auth.refreshSession({ refresh_token: b.refresh_token });
    if (error || !s?.session) return json({ error: "Session expirée" }, 401);
    return json(sessionDe(s.session));
  }

  // ---------------------------------------------------------------- actions connectées
  const c = await verifyClient(req, db);
  if (!c) return json({ error: "Non autorisé" }, 401);

  if (b.action === "profil") {
    const nom = texte(b.nom, 60);
    if (nom.length < 2) return json({ error: "Nom requis" }, 400);
    await db.from("profils").update({ nom_complet: nom, updated_at: new Date().toISOString() }).eq("user_id", c.user_id);
    return json({ ok: true, client: { nom, tel: c.tel } });
  }

  if (b.action === "mot_de_passe") {
    if (!mdpValide(b.nouveau) || b.nouveau === c.tel) return json({ error: `Mot de passe : ${MDP_MIN} caractères minimum`, code: "mdp_invalide" }, 400);
    const cle = `clienttel:${c.tel}`;
    if (await tentatives(db, cle, FENETRE) >= MAX_ECHECS_TEL) return json({ error: "Trop d'essais. Réessayez dans quelques minutes." }, 429);
    const { error } = await getAnon().auth.signInWithPassword({ email: emailDe(c.tel), password: String(b.ancien ?? "") });
    if (error) { await db.from("login_attempts").insert({ ip: cle }); return json({ error: "Ancien mot de passe incorrect" }, 401); }
    const { error: e2 } = await db.auth.admin.updateUserById(c.user_id, { password: b.nouveau });
    if (e2) return json({ error: "Modification impossible" }, 500);
    return json({ ok: true });
  }

  if (b.action === "adresse_enregistrer") {
    const adresse = texte(b.adresse, 200);
    if (adresse.length < 5) return json({ error: "Adresse trop courte" }, 400);
    const lat = typeof b.lat === "number" && b.lat >= -90 && b.lat <= 90 ? b.lat : null;
    const lng = typeof b.lng === "number" && b.lng >= -180 && b.lng <= 180 ? b.lng : null;
    const { data: existantes } = await db.from("adresses_clients").select("id").eq("user_id", c.user_id);
    if ((existantes?.length ?? 0) >= 10) return json({ error: "10 adresses maximum", code: "limite_adresses" }, 409);
    const principale = b.principale === true || (existantes?.length ?? 0) === 0;
    if (principale) await db.from("adresses_clients").update({ principale: false }).eq("user_id", c.user_id);
    const { data, error } = await db.from("adresses_clients").insert({
      user_id: c.user_id, libelle: texte(b.libelle, 40) || null, adresse, ville: texte(b.ville, 60) || null,
      instructions: texte(b.instructions, 200) || null, lat, lng, principale,
    }).select("id");
    if (error) return json({ error: "Enregistrement impossible" }, 500);
    return json({ ok: true, id: data?.[0]?.id }, 201);
  }

  if (b.action === "adresse_supprimer") {
    if (typeof b.id !== "string" || !b.id) return json({ error: "Adresse invalide" }, 400);
    const { data } = await db.from("adresses_clients").select("id").eq("id", b.id).eq("user_id", c.user_id);
    if (!data?.length) return json({ error: "Adresse introuvable" }, 404);
    await db.from("adresses_clients").delete().eq("id", b.id).eq("user_id", c.user_id);
    return json({ ok: true });
  }

  return json({ error: "Action inconnue" }, 400);
});
