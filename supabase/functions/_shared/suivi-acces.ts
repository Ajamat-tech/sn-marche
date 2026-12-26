// Accès public à une commande : numéro de commande ET téléphone du client (complet ou 4 derniers chiffres).
import { clientIp } from "./auth.ts";
import { tentatives } from "./client.ts";

const MAX_ECHECS = 30, FENETRE_MIN = 10; // recherches ratées, par adresse IP

export function normalizePhoneInput(value: unknown): string {
  let digits = String(value ?? "").replace(/\D/g, "");
  if (digits.length === 14 && digits.startsWith("00221")) digits = digits.slice(5);
  else if (digits.length === 12 && digits.startsWith("221")) digits = digits.slice(3);
  return digits;
}

export function isPhoneMatching(stored: unknown, provided: unknown): boolean {
  const reference = normalizePhoneInput(stored);
  const saisie = normalizePhoneInput(provided);
  if (!reference || !saisie) return false;
  if (saisie.length === 9) return reference === saisie;
  if (saisie.length === 4) return reference.endsWith(saisie);
  return false;
}

export const telSaisiValide = (tel: string): boolean => /^(\d{4}|\d{9})$/.test(tel);

/** Limite commune au suivi et à la déclaration de paiement : seules les recherches ratées comptent. */
// deno-lint-ignore no-explicit-any
export async function limiteur(db: any, req: Request): Promise<{ bloque: boolean; rate: () => Promise<void> }> {
  const cle = `suivi:${clientIp(req)}`;
  return {
    bloque: await tentatives(db, cle, FENETRE_MIN) >= MAX_ECHECS,
    rate: async () => { await db.from("login_attempts").insert({ ip: cle }); },
  };
}

/** Commande marketplace (MC-… ou SMC-…) si le téléphone correspond, sinon null (même réponse dans les deux cas). */
// deno-lint-ignore no-explicit-any
export async function trouverCommande(db: any, id: string, tel: string): Promise<{ parent: any; sousCommande: any | null; sousCommandes: any[] } | null> {
  // deno-lint-ignore no-explicit-any
  let sousCommande: any = null;
  if (id.startsWith("SMC-")) {
    const { data } = await db.from("sous_commandes").select("*").eq("reference", id);
    sousCommande = data?.[0] ?? null;
    if (!sousCommande) return null;
  }
  const { data: ps } = sousCommande
    ? await db.from("commandes_principales").select("*").eq("id", sousCommande.commande_principale_id)
    : await db.from("commandes_principales").select("*").eq("reference", id);
  const parent = ps?.[0];
  if (!parent || !isPhoneMatching(parent.client_telephone, tel)) return null;
  if (sousCommande) return { parent, sousCommande, sousCommandes: [sousCommande] };
  const { data } = await db.from("sous_commandes").select("*").eq("commande_principale_id", parent.id);
  return { parent, sousCommande: null, sousCommandes: data ?? [] };
}
