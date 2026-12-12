// Planning d'ouverture d'une boutique, par jour (0 = dimanche, 6 = samedi).
// Le stockage canonique est boutiques.horaires_semaine ; les anciennes colonnes
// horaire_debut/horaire_fin/jours_fermes servent de repli et restent synchronisées.

export type HoraireJour = {
  jour: number;
  debut: string;
  fin: string;
  ferme: boolean;
};

export const JOURS_COURTS = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
export const JOURS_LONGS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const heureValide = (v: unknown): v is string => typeof v === "string" && HEURE.test(v);

const heureOu = (v: unknown, defaut: string): string => heureValide(v) ? v : defaut;

/** Valide un planning complet de 7 jours. Retourne null si le format est incorrect. */
export function normaliserPlanning(brut: unknown): HoraireJour[] | null {
  if (!Array.isArray(brut) || brut.length !== 7) return null;
  const vus = new Set<number>();
  const planning: HoraireJour[] = [];
  for (const item of brut) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const raw = item as Record<string, unknown>;
    const jour = typeof raw.jour === "number" ? raw.jour : Number(raw.jour);
    if (!Number.isInteger(jour) || jour < 0 || jour > 6 || vus.has(jour)) return null;
    const ferme = raw.ferme === true;
    const debut = heureOu(raw.debut, "08:00");
    const fin = heureOu(raw.fin, "21:00");
    if (!ferme && debut >= fin) return null;
    vus.add(jour);
    planning.push({ jour, debut, fin, ferme });
  }
  return planning.sort((a, b) => a.jour - b.jour);
}

/** Construit un planning uniforme depuis les anciennes colonnes d'une boutique. */
// deno-lint-ignore no-explicit-any
export function planningDepuisLegacy(b: any): HoraireJour[] {
  const debut = heureOu(b?.horaire_debut, "08:00");
  const finBrute = heureOu(b?.horaire_fin, "21:00");
  const fin = debut < finBrute ? finBrute : "21:00";
  const debutFinal = debut < fin ? debut : "08:00";
  const jours = Array.isArray(b?.jours_fermes)
    ? new Set(b.jours_fermes.map(Number).filter((j: number) => Number.isInteger(j) && j >= 0 && j <= 6))
    : new Set<number>();
  return [0, 1, 2, 3, 4, 5, 6].map((jour) => ({
    jour,
    debut: debutFinal,
    fin,
    ferme: jours.has(jour),
  }));
}

/** Planning utilisable d'une boutique, avec repli sur les champs historiques. */
// deno-lint-ignore no-explicit-any
export function planningBoutique(b: any): HoraireJour[] {
  return normaliserPlanning(b?.horaires_semaine) ?? planningDepuisLegacy(b);
}

export function creneauJour(planning: HoraireJour[], jour: number): HoraireJour {
  return planning.find((h) => h.jour === jour) ?? { jour, debut: "08:00", fin: "21:00", ferme: false };
}

export function jourDeDate(dateIso?: string | null, maintenant = new Date()): number {
  if (dateIso && /^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
    const d = new Date(`${dateIso}T00:00:00Z`);
    if (!Number.isNaN(d.getTime())) return d.getUTCDay();
  }
  return maintenant.getUTCDay();
}

/** Boutique ouverte maintenant (statut, prise de commandes, ouverture manuelle et créneau). */
// deno-lint-ignore no-explicit-any
export function boutiqueOuverteMaintenant(b: any, maintenant = new Date()): boolean {
  if (b?.statut !== "active" || !b?.accepte_commandes || !b?.ouverte) return false;
  const jour = creneauJour(planningBoutique(b), maintenant.getUTCDay());
  if (jour.ferme) return false;
  const heure = maintenant.toISOString().slice(11, 16);
  return heure >= jour.debut && heure <= jour.fin;
}
