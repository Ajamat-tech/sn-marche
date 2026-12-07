// Comptes clients (Supabase Auth). Identifiant = numéro de téléphone + mot de passe.
// Aucun SMS ni e-mail réel n'est envoyé : l'adresse e-mail technique est dérivée du numéro.
import { getDb } from "./db.ts";

export const DOMAINE_EMAIL = "clients.maisoncasa.sn";

/** Numéro sénégalais normalisé sur 9 chiffres (7x xxx xx xx ou 33/30), ou null. */
export function normaliserTel(brut: unknown): string | null {
  let t = String(brut ?? "").replace(/[\s.\-()]/g, "");
  if (t.startsWith("+")) t = t.slice(1);
  if (t.startsWith("00221")) t = t.slice(5);
  else if (t.startsWith("221") && t.length === 12) t = t.slice(3);
  return /^(7[05678]\d{7}|3[03]\d{7})$/.test(t) ? t : null;
}

export const emailDe = (tel: string) => `${tel}@${DOMAINE_EMAIL}`;

export type ClientAuth = { user_id: string; nom: string; tel: string };

/** Vérifie le jeton Supabase du client et son profil (actif, type « client »). */
// deno-lint-ignore no-explicit-any
export async function verifyClient(req: Request, db: any = getDb()): Promise<ClientAuth | null> {
  const m = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  const { data, error } = await db.auth.getUser(m[1]);
  const u = data?.user;
  if (error || !u) return null;
  const { data: p } = await db.from("profils").select("*").eq("user_id", u.id);
  const profil = p?.[0];
  if (!profil || !profil.actif || profil.type_compte !== "client") return null;
  return { user_id: u.id, nom: profil.nom_complet ?? "", tel: profil.telephone ?? "" };
}

/** Nombre de tentatives récentes pour une clé (table login_attempts). */
// deno-lint-ignore no-explicit-any
export async function tentatives(db: any, cle: string, minutes: number): Promise<number> {
  const depuis = new Date(Date.now() - minutes * 60 * 1000).toISOString();
  const { count } = await db.from("login_attempts").select("id", { count: "exact", head: true }).eq("ip", cle).gte("created_at", depuis);
  return count ?? 0;
}
