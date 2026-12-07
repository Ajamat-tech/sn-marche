import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { env } from "./auth.ts";

export const getDb = () =>
  createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

export type Parametres = {
  frais_zone_a: number; frais_zone_b: number;
  boutique_ouverte: boolean; message_fermeture: string;
  horaire_debut: string; horaire_fin: string; jours_fermes: number[];
};
const DEFAUTS: Parametres = {
  frais_zone_a: 1000, frais_zone_b: 1500,
  boutique_ouverte: true, message_fermeture: "",
  horaire_debut: "08:00", horaire_fin: "21:00", jours_fermes: [],
};

/** Réglages de la boutique (valeurs par défaut si une ligne manque). */
// deno-lint-ignore no-explicit-any
export async function lireParametres(db: any): Promise<Parametres> {
  const { data } = await db.from("parametres").select("*");
  // deno-lint-ignore no-explicit-any
  const p: any = { ...DEFAUTS };
  // deno-lint-ignore no-explicit-any
  for (const r of data ?? []) if (r.cle in DEFAUTS) p[r.cle] = r.valeur;
  p.frais_zone_a = Number(p.frais_zone_a); p.frais_zone_b = Number(p.frais_zone_b);
  return p as Parametres;
}

/** Frais de livraison configurés (modifiables par l'admin). */
// deno-lint-ignore no-explicit-any
export async function lireFrais(db: any): Promise<{ A: number; B: number }> {
  const p = await lireParametres(db);
  return { A: p.frais_zone_a, B: p.frais_zone_b };
}

/** La boutique accepte-t-elle des commandes maintenant ? (fuseau du Sénégal = UTC) */
export function boutiqueOuverte(p: Parametres, now = new Date()): boolean {
  return p.boutique_ouverte && !p.jours_fermes.includes(now.getUTCDay());
}

export function messageFermeture(p: Parametres): string {
  return p.message_fermeture || (p.boutique_ouverte ? "La boutique est fermée aujourd'hui." : "La boutique est fermée pour le moment.");
}

/** Boutique principale (Maison Casa) utilisée comme repli pour les comptes historiques. */
// deno-lint-ignore no-explicit-any
export async function boutiqueParDefaut(db: any): Promise<string | null> {
  const { data } = await db.from("boutiques").select("id").eq("slug", "maison-casa").maybeSingle();
  return data?.id ?? null;
}

/** Client « anon » : sert uniquement à vérifier un mot de passe client auprès de Supabase Auth. */
export const getAnon = () =>
  createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
