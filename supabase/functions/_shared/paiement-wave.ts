// Paiement Wave déclaré par le client : il paie la boutique dans Wave, puis donne la référence de la transaction.
// La référence n'est jamais une preuve : seul le vendeur (ou l'admin) confirme, après contrôle dans son application Wave.
// À ne pas confondre avec les relevés de commission, que la boutique règle à SN Market.
import { organisationDeBoutique } from "./journal.ts";

/** Statuts d'un paiement déclaré et pas encore vérifié. */
export const DECLARES = ["initie", "en_attente"];
export const MESSAGE_REFERENCE = "Référence Wave invalide : 8 à 30 lettres et chiffres, comme dans le reçu Wave";
export const MESSAGE_DOUBLON = "Cette référence Wave a déjà servi pour une autre commande. Vérifiez votre reçu.";

/** Référence en majuscules et sans espaces, ou null. Un numéro ou un montant (chiffres seuls) est refusé. */
export function normaliserReference(brut: unknown): string | null {
  if (typeof brut !== "string") return null;
  const ref = brut.replace(/\s+/g, "").toUpperCase();
  return /^[A-Z0-9_-]{8,30}$/.test(ref) && /[A-Z]/.test(ref) ? ref : null;
}

/** Lien de paiement Wave d'une boutique : uniquement une adresse https de Wave. */
export function lienWave(v: unknown): string | null {
  try {
    const u = new URL(String(v ?? ""));
    return u.protocol === "https:" && u.hostname === "pay.wave.com" ? u.href : null;
  } catch { return null; }
}

/** Une référence ne sert qu'une fois. L'index unique de `paiements` reste le dernier rempart en cas d'envois simultanés. */
// deno-lint-ignore no-explicit-any
export async function referenceUtilisee(db: any, reference: string, boutiqueId: string | null, sauf: { paiement?: string | null; commande?: string } = {}): Promise<boolean> {
  const [{ data: paiements }, { data: commandes }] = await Promise.all([
    db.from("paiements").select("id").eq("prestataire", "wave").eq("reference_prestataire", reference),
    boutiqueId
      ? db.from("commandes").select("id").eq("boutique_id", boutiqueId).eq("paiement_ref", reference)
      : { data: [] },
  ]);
  return (paiements ?? []).some((p: { id: string }) => p.id !== sauf.paiement)
    || (commandes ?? []).some((c: { id: string }) => c.id !== sauf.commande);
}

type Declaration = {
  acteurId: string; acteurNom: string; boutiqueId: string | null; ressource: "sous_commande" | "commande";
  ressourceId: string; reference: string; montant: number; avant?: unknown;
};

/** Trace une déclaration, rattachée à l'organisation de la boutique. Ne bloque jamais la commande. */
// deno-lint-ignore no-explicit-any
export async function journaliserDeclaration(db: any, d: Declaration): Promise<void> {
  const { error } = await db.from("journal").insert({
    acteur_id: d.acteurId, acteur_nom: d.acteurNom, acteur_role: "client",
    action: "paiement.declare", ressource: d.ressource, ressource_id: d.ressourceId,
    avant: d.avant ?? null, apres: { mode: "wave", reference: d.reference, montant_attendu: d.montant },
    boutique_id: d.boutiqueId, organisation_id: await organisationDeBoutique(db, d.boutiqueId),
  });
  if (error) console.error("Journal déclaration :", error.message);
}
