// Comptes individuels (jeton admin).
//   GET  -> liste (jamais d'empreinte de PIN)
//   POST {action:"creer", login, nom, role:"staff"|"admin", pin}
//   POST {action:"pin", id, pin}            (réinitialise le PIN)
//   POST {action:"actif", id, actif:bool}   (désactiver = révocation immédiate)
import { json, newPinRecord, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const db = getDb();
  const acteur = await verifyActeur(req, ["admin"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);

  if (req.method === "GET") {
    const { data, error } = await db.from("comptes").select("*").order("created_at", { ascending: true });
    if (error) return json({ error: "Erreur serveur" }, 500);
    // deno-lint-ignore no-explicit-any
    return json((data ?? []).map((c: any) => ({ id: c.id, login: c.login, nom: c.nom, role: c.role, actif: c.actif, created_at: c.created_at, derniere_connexion: c.derniere_connexion ?? null })));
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
    if (!["staff", "admin"].includes(b.role)) return json({ error: "Rôle invalide" }, 400);
    if (!pinOk(b.pin)) return json({ error: "Le PIN doit contenir de 4 à 8 chiffres" }, 400);
    const rec = await newPinRecord(b.pin);
    const { data, error } = await db.from("comptes").insert({ login, nom, role: b.role, pin_salt: rec.salt, pin_hash: rec.hash, actif: true }).select("id");
    if (error) {
      if (error.code === "23505") return json({ error: "Cet identifiant existe déjà" }, 409);
      console.error("Création compte :", error.message);
      return json({ error: "Erreur serveur" }, 500);
    }
    await journaliser(db, acteur, "compte.cree", "compte", data?.[0]?.id ?? login, null, { login, nom, role: b.role });
    return json({ ok: true, id: data?.[0]?.id });
  }

  const id = String(b.id ?? "");
  const { data: cur } = id ? await db.from("comptes").select("*").eq("id", id) : { data: [] };
  const c = cur?.[0];
  if (!c) return json({ error: "Compte introuvable" }, 404);

  if (b.action === "pin") {
    if (!pinOk(b.pin)) return json({ error: "Le PIN doit contenir de 4 à 8 chiffres" }, 400);
    const rec = await newPinRecord(b.pin);
    const { error } = await db.from("comptes").update({ pin_salt: rec.salt, pin_hash: rec.hash }).eq("id", id);
    if (error) return json({ error: "Erreur serveur" }, 500);
    await journaliser(db, acteur, "compte.pin", "compte", id, null, { login: c.login });
    return json({ ok: true });
  }
  if (b.action === "actif") {
    if (typeof b.actif !== "boolean") return json({ error: "Valeur invalide" }, 400);
    if (id === acteur.sub && !b.actif) return json({ error: "Vous ne pouvez pas désactiver votre propre compte" }, 400);
    const { error } = await db.from("comptes").update({ actif: b.actif }).eq("id", id);
    if (error) return json({ error: "Erreur serveur" }, 500);
    await journaliser(db, acteur, b.actif ? "compte.active" : "compte.desactive", "compte", id, { actif: c.actif }, { actif: b.actif, login: c.login });
    return json({ ok: true });
  }
  return json({ error: "Action inconnue" }, 400);
});
