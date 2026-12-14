// Équipe (jeton admin).
//   GET ?moi=1  -> mon profil : rôle, permissions, droits temporaires, liste des rôles (tout membre)
//   GET         -> membres de l'équipe (permission equipe.gerer)
//   POST {action:"creer", login, nom, pin, role_equipe}
//   POST {action:"role", id, role_equipe} | {action:"actif", id, actif} | {action:"pin", id, pin}
import { json, newPinRecord, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { exiger, PERMISSIONS, permissionsDe, NON_ACCORDABLES, peutApprouver, ROLES, roleValide } from "../_shared/permissions.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const db = getDb();
  const acteur = await verifyActeur(req, ["admin"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);

  const url = new URL(req.url);
  if (req.method === "GET" && url.searchParams.get("moi") === "1") {
    const p = await permissionsDe(db, acteur);
    // Demandes à traiter (compteur du menu) : seulement pour ceux qui peuvent approuver.
    let aTraiter = 0;
    const { data: att } = await db.from("demandes_acces").select("id,permission,compte_id").eq("statut", "en_attente");
    // deno-lint-ignore no-explicit-any
    aTraiter = (att ?? []).filter((d: any) => d.compte_id !== acteur.sub && peutApprouver(p.role, d.permission)).length;
    return json({
      nom: acteur.nom, role: p.role, role_libelle: ROLES[p.role].libelle,
      permissions: p.permissions, temporaires: p.temporaires, a_traiter: aTraiter,
      roles: Object.entries(ROLES).map(([code, r]) => ({ code, libelle: r.libelle, permissions: r.permissions })),
      catalogue: PERMISSIONS, non_accordables: NON_ACCORDABLES,
    });
  }

  { const r = await exiger(db, acteur, "equipe.gerer", req.method === "POST"); if (r) return r; }

  if (req.method === "GET") {
    const { data, error } = await db.from("comptes").select("*").eq("role", "admin").order("created_at", { ascending: true });
    if (error) return json({ error: "Erreur serveur" }, 500);
    // deno-lint-ignore no-explicit-any
    return json((data ?? []).map((c: any) => ({ id: c.id, login: c.login, nom: c.nom, equipe_role: roleValide(c.equipe_role) ? c.equipe_role : "proprietaire", actif: c.actif, created_at: c.created_at, derniere_connexion: c.derniere_connexion ?? null })));
  }
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }
  const pinOk = (p: unknown) => typeof p === "string" && /^\d{4,8}$/.test(p);

  if (b.action === "creer") {
    const login = typeof b.login === "string" ? b.login.trim().toLowerCase() : "";
    const nom = typeof b.nom === "string" ? b.nom.trim().slice(0, 60) : "";
    if (!/^[a-z0-9._-]{3,30}$/.test(login)) return json({ error: "Identifiant : 3 à 30 caractères (lettres, chiffres, . _ -)" }, 400);
    if (!nom) return json({ error: "Nom obligatoire" }, 400);
    if (!roleValide(b.role_equipe)) return json({ error: "Rôle invalide" }, 400);
    if (!pinOk(b.pin)) return json({ error: "Le PIN doit contenir de 4 à 8 chiffres" }, 400);
    const rec = await newPinRecord(b.pin);
    const { data, error } = await db.from("comptes").insert({ login, nom, role: "admin", equipe_role: b.role_equipe, pin_salt: rec.salt, pin_hash: rec.hash, actif: true }).select("id");
    if (error) {
      if (error.code === "23505") return json({ error: "Cet identifiant existe déjà" }, 409);
      console.error("Création membre :", error.message);
      return json({ error: "Erreur serveur" }, 500);
    }
    await journaliser(db, acteur, "equipe.cree", "compte", data?.[0]?.id ?? login, null, { login, nom, role_equipe: b.role_equipe });
    return json({ ok: true, id: data?.[0]?.id });
  }

  const id = String(b.id ?? "");
  const { data: cur } = id ? await db.from("comptes").select("*").eq("id", id).eq("role", "admin") : { data: [] };
  const c = cur?.[0];
  if (!c) return json({ error: "Membre introuvable" }, 404);

  if (b.action === "role") {
    if (!roleValide(b.role_equipe)) return json({ error: "Rôle invalide" }, 400);
    if (id === acteur.sub) return json({ error: "Vous ne pouvez pas changer votre propre rôle" }, 400);
    const avant = roleValide(c.equipe_role) ? c.equipe_role : "proprietaire";
    const { error } = await db.from("comptes").update({ equipe_role: b.role_equipe }).eq("id", id);
    if (error) return json({ error: "Erreur serveur" }, 500);
    await journaliser(db, acteur, "equipe.role", "compte", id, { role_equipe: avant }, { role_equipe: b.role_equipe, login: c.login });
    return json({ ok: true });
  }
  if (b.action === "actif") {
    if (typeof b.actif !== "boolean") return json({ error: "Valeur invalide" }, 400);
    if (id === acteur.sub && !b.actif) return json({ error: "Vous ne pouvez pas suspendre votre propre compte" }, 400);
    const { error } = await db.from("comptes").update({ actif: b.actif }).eq("id", id);
    if (error) return json({ error: "Erreur serveur" }, 500);
    await journaliser(db, acteur, b.actif ? "equipe.active" : "equipe.suspendu", "compte", id, { actif: c.actif }, { actif: b.actif, login: c.login });
    return json({ ok: true });
  }
  if (b.action === "pin") {
    if (!pinOk(b.pin)) return json({ error: "Le PIN doit contenir de 4 à 8 chiffres" }, 400);
    const rec = await newPinRecord(b.pin);
    const { error } = await db.from("comptes").update({ pin_salt: rec.salt, pin_hash: rec.hash }).eq("id", id);
    if (error) return json({ error: "Erreur serveur" }, 500);
    await journaliser(db, acteur, "equipe.pin", "compte", id, null, { login: c.login });
    return json({ ok: true });
  }
  return json({ error: "Action inconnue" }, 400);
});
