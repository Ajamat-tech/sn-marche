// Dossier livreur : pièces requises, liste de contrôle, niveaux. Sans dépendance Deno (testable avec Node).

export const BUCKET_LIVREURS = "livreurs-documents";
export const TAILLE_DOC_MAX = 1536 * 1024;
export const CHARTE_VERSION = "2026-12";
export const MODES = ["moto", "velo", "voiture", "pied"] as const;
export const ALERTE_EXPIRATION_JOURS = 30;

export const TYPES_DOC: Record<string, string> = {
  cni_recto: "Carte d'identité (recto)",
  cni_verso: "Carte d'identité (verso)",
  selfie: "Photo du visage, prise en présence de l'équipe",
  permis: "Permis de conduire",
  carte_grise: "Carte grise du véhicule",
  casier: "Extrait de casier judiciaire (moins de 3 mois)",
  domicile: "Justificatif de domicile",
};
/** Pièces avec une date de validité à saisir. */
export const AVEC_EXPIRATION = ["permis", "carte_grise"];

/** Plafond de valeur d'un colis confié, par niveau (utilisé par les missions). */
export const NIVEAUX: Record<number, { libelle: string; plafond_xof: number }> = {
  1: { libelle: "Niveau 1 : débutant", plafond_xof: 25_000 },
  2: { libelle: "Niveau 2 : confirmé", plafond_xof: 75_000 },
  3: { libelle: "Niveau 3 : de confiance", plafond_xof: 200_000 },
};

export const piecesRequises = (mode: string): string[] =>
  ["cni_recto", "cni_verso", "selfie", "casier", "domicile", ...(mode === "moto" || mode === "voiture" ? ["permis", "carte_grise"] : [])];

export type Doc = { type: string; statut: string; expire_le?: string | null };
export type Dossier = { mode_transport: string; garant_nom?: string | null; garant_telephone?: string | null; charte_signee_le?: string | null; adresse_domicile?: string | null };
export type Controle = { code: string; libelle: string; ok: boolean; detail?: string };

const aujourdhui = () => new Date().toISOString().slice(0, 10);

/** Liste de contrôle : tout doit être vert pour valider le dossier. */
export function controleDossier(d: Dossier, docs: Doc[], jour = aujourdhui()): Controle[] {
  const out: Controle[] = [];
  for (const t of piecesRequises(d.mode_transport)) {
    const x = docs.find((y) => y.type === t);
    let detail = "À fournir", ok = false;
    if (x) {
      if (x.statut === "refuse") detail = "Refusée : à remplacer";
      else if (x.expire_le && x.expire_le < jour) detail = "Expirée";
      else if (x.statut === "valide") { ok = true; detail = "Vérifiée"; }
      else detail = "À vérifier";
    }
    out.push({ code: t, libelle: TYPES_DOC[t], ok, detail });
  }
  out.push({ code: "garant", libelle: "Garant (nom et téléphone)", ok: Boolean(d.garant_nom && d.garant_telephone) });
  out.push({ code: "adresse", libelle: "Adresse du domicile renseignée", ok: Boolean(d.adresse_domicile) });
  out.push({ code: "charte", libelle: "Charte du livreur signée", ok: Boolean(d.charte_signee_le) });
  return out;
}
export const complet = (c: Controle[]) => c.every((x) => x.ok);

/** Pièces qui expirent bientôt ou sont expirées (livreurs validés). */
export function expirations(docs: Doc[], jour = aujourdhui(), jours = ALERTE_EXPIRATION_JOURS): Doc[] {
  const limite = new Date(Date.parse(jour) + jours * 86400000).toISOString().slice(0, 10);
  return docs.filter((x) => x.expire_le && x.expire_le <= limite);
}

export const dateValide = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export const cheminDoc = (dossierId: string, type: string, uuid: string, ext: string) => `${dossierId}/${type}-${uuid}.${ext}`;
export const cheminDocValide = (dossierId: string, p: unknown): p is string =>
  typeof p === "string" && p.startsWith(dossierId + "/") && /^[0-9a-f-]{36}\/[a-z_]+-[0-9a-f-]{36}\.(webp|jpg|png)$/.test(p);
