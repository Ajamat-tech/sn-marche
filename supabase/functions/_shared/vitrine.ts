// Vitrine d'une boutique : liste de contrôle de publication et règles des médias. Sans dépendance Deno (testable avec Node).

export const MIN_PRODUITS = 10;          // règle des conditions partenaires
export const MAX_BANNIERES = 3;
export const TAILLE_MEDIA_MAX = 900 * 1024;
export const BUCKET_MEDIAS = "boutiques-medias";

export type ControleItem = { code: "vendeur" | "paiement" | "produits" | "logo"; libelle: string; ok: boolean; bloquant: boolean };

/** Liste de contrôle avant publication. Les éléments « bloquant » empêchent de passer la boutique en « active ». */
export function listeControle(
  b: { wave_link?: string | null; om_numero?: string | null; logo_path?: string | null },
  c: { nb_vendeurs?: number; nb_produits?: number },
): ControleItem[] {
  const produits = Number(c.nb_produits ?? 0);
  return [
    { code: "vendeur", libelle: "Un vendeur est rattaché à la boutique", ok: Number(c.nb_vendeurs ?? 0) >= 1, bloquant: true },
    { code: "paiement", libelle: "Un moyen de paiement est renseigné (Wave ou Orange Money)", ok: Boolean(b.wave_link || b.om_numero), bloquant: true },
    { code: "produits", libelle: `Au moins ${MIN_PRODUITS} produits actifs (${produits} actuellement)`, ok: produits >= MIN_PRODUITS, bloquant: true },
    { code: "logo", libelle: "Le logo est ajouté", ok: Boolean(b.logo_path), bloquant: false },
  ];
}

export const manquants = (l: ControleItem[]): ControleItem[] => l.filter((x) => x.bloquant && !x.ok);

/** Chemin de stockage d'une image de la boutique, déduit de son adresse publique ; null si elle n'appartient pas à cette boutique. */
export function cheminMedia(url: string, supabaseUrl: string, slug: string): string | null {
  const base = `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/${BUCKET_MEDIAS}/`;
  if (typeof url !== "string" || !url.startsWith(base)) return null;
  const chemin = url.slice(base.length);
  if (!chemin.startsWith(slug + "/") || chemin.includes("..") || chemin.includes("//")) return null;
  return /^[a-z0-9-]+\/(logo|banniere)-[0-9a-f-]{36}\.(webp|jpg|png)$/.test(chemin) ? chemin : null;
}

export const urlMedia = (supabaseUrl: string, chemin: string): string =>
  `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/${BUCKET_MEDIAS}/${chemin}`;

export const texteAlt = (v: unknown): string | null => {
  if (v === undefined || v === null || v === "") return "";
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim();
  return t.length <= 120 && !/[<>]/.test(t) ? t : null;
};
