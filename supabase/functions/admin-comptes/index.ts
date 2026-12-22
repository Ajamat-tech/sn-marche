// Comptes individuels (jeton admin).
//   GET  -> liste (jamais d'empreinte de PIN)
//   POST {action:"creer", login, nom, role:"staff"|"admin", pin}
//   POST {action:"pin", id, pin}            (réinitialise le PIN)
//   POST {action:"actif", id, actif:bool}   (désactiver = révocation immédiate)
//   POST {action:"boutique", id, boutique_id} (rattache un compte à une boutique)
import { exiger } from "../_shared/permissions.ts";
import { json, newPinRecord, preflight, verifyActeur } from "../_shared/auth.ts";
import { boutiqueParDefaut, getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const db = getDb();
  const acteur = await verifyActeur(req, ["admin"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);
  const droitEquipe = (await exiger(db, acteur, "equipe.gerer")) === null;
  { const r = await exiger(db, acteur, "comptes.vendeurs", req.method === "POST"); if (r) return r; }

  if (req.method === "GET") {
    const { data, error } = await db.from("comptes").select("*").order("created_at", { ascending: true });
    if (error) return json({ error: "Erreur serveur" }, 500);
    // deno-lint-ignore no-explicit-any
    return json((data ?? []).filter((c: any) => c.role !== "partner" && (droitEquipe || c.role !== "admin")).map((c: any) => ({ id: c.id, login: c.login, nom: c.nom, role: c.role, equipe_role: c.equipe_role ?? null, actif: c.actif, boutique_id: c.boutique_id ?? null, created_at: c.created_at, derniere_connexion: c.derniere_connexion ?? null })));
  }
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }
  const pinOk = (p: unknown) => typeof p === "string" && /^\d{4,8}$/.test(p);
  const uuidOk = (v: unknown) => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
  const verifierBoutique = async (v: unknown): Promise<string | null> => {
    const id = typeof v === "string" && v.trim() ? v.trim() : await boutiqueParDefaut(db);
    if (!id || !uuidOk(id)) return null;
    const { data } = await db.from("boutiques").select("id").eq("id", id);
    return data && data[0] ? id : null;
  };

  if (b.action === "creer") {
    const login = typeof b.login === "string" ? b.login.trim().toLowerCase() : "";
    const nom = typeof b.nom === "string" ? b.nom.trim().slice(0, 60) : "";
    if (!/^[a-z0-9._-]{3,30}$/.test(login)) return json({ error: "Identifiant : 3 à 30 caractères (lettres, chiffres, . _ -)" }, 400);
    if (!nom) return json({ error: "Nom obligatoire" }, 400);
    if (b.role === "partner") return json({ error: "Les comptes partenaires ne se gèrent pas ici" }, 403);
    if (!["staff", "admin"].includes(b.role)) return json({ error: "Rôle invalide" }, 400);
    if (b.role === "admin" && !droitEquipe) return json({ error: "Seul le propriétaire peut créer un compte administrateur (onglet Équipe)" }, 403);
    if (!pinOk(b.pin)) return json({ error: "Le PIN doit contenir de 4 à 8 chiffres" }, 400);
    const boutique_id = await verifierBoutique(b.boutique_id);
    if (!boutique_id) return json({ error: "Boutique introuvable" }, 400);
    const rec = await newPinRecord(b.pin);
    const { data, error } = await db.from("comptes").insert({ login, nom, role: b.role, pin_salt: rec.salt, pin_hash: rec.hash, actif: true, boutique_id }).select("id");
    if (error) {
      if (error.code === "23505") return json({ error: "Cet identifiant existe déjà" }, 409);
      console.error("Création compte :", error.message);
      return json({ error: "Erreur serveur" }, 500);
    }
    await journaliser(db, acteur, "compte.cree", "compte", data?.[0]?.id ?? login, null, { login, nom, role: b.role, boutique_id }, boutique_id);
    return json({ ok: true, id: data?.[0]?.id, boutique_id });
  }

  const id = String(b.id ?? "");
  const { data: cur } = id ? await db.from("comptes").select("*").eq("id", id) : { data: [] };
  const c = cur?.[0];
  if (!c) return json({ error: "Compte introuvable" }, 404);
  if (c.role === "partner") return json({ error: "Les comptes partenaires ne se gèrent pas ici" }, 403);
  // Les comptes de l'équipe (admin) ne se gèrent que depuis l'onglet Équipe.
  if (c.role === "admin" && !droitEquipe) return json({ error: "Seul le propriétaire gère les comptes de l'équipe", code: "permission_refusee", permission: "equipe.gerer", accordable: false }, 403);

  if (b.action === "pin") {
    if (!pinOk(b.pin)) return json({ error: "Le PIN doit contenir de 4 à 8 chiffres" }, 400);
    const rec = await newPinRecord(b.pin);
    const { error } = await db.from("comptes").update({ pin_salt: rec.salt, pin_hash: rec.hash }).eq("id", id);
    if (error) return json({ error: "Erreur serveur" }, 500);
    await journaliser(db, acteur, "compte.pin", "compte", id, null, { login: c.login }, c.boutique_id ?? null);
    return json({ ok: true });
  }
  if (b.action === "actif") {
    if (typeof b.actif !== "boolean") return json({ error: "Valeur invalide" }, 400);
    if (id === acteur.sub && !b.actif) return json({ error: "Vous ne pouvez pas désactiver votre propre compte" }, 400);
    const { error } = await db.from("comptes").update({ actif: b.actif }).eq("id", id);
    if (error) return json({ error: "Erreur serveur" }, 500);
    await journaliser(db, acteur, b.actif ? "compte.active" : "compte.desactive", "compte", id, { actif: c.actif }, { actif: b.actif, login: c.login }, c.boutique_id ?? null);
    return json({ ok: true });
  }
  if (b.action === "boutique") {
    const boutique_id = await verifierBoutique(b.boutique_id);
    if (!boutique_id) return json({ error: "Boutique introuvable" }, 400);
    const { error } = await db.from("comptes").update({ boutique_id }).eq("id", id);
    if (error) return json({ error: "Erreur serveur" }, 500);
    await journaliser(db, acteur, "compte.boutique", "compte", id, { boutique_id: c.boutique_id ?? null }, { boutique_id, login: c.login }, boutique_id);
    return json({ ok: true, boutique_id });
  }
  return json({ error: "Action inconnue" }, 400);
});
