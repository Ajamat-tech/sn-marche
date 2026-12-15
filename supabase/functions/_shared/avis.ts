// Notes moyennes publiques des boutiques (avis publiés uniquement).
// deno-lint-ignore no-explicit-any
export async function notesBoutiques(db: any): Promise<Map<string, { moyenne: number; nb_avis: number }>> {
  const { data, error } = await db.from("evaluations")
    .select("cible_boutique_id,note")
    .eq("cible_type", "boutique")
    .eq("statut", "publie");
  if (error) {
    console.error("Notes boutiques :", error.message);
    return new Map();
  }
  const cumul = new Map<string, { somme: number; nb: number }>();
  // deno-lint-ignore no-explicit-any
  for (const e of (data ?? []) as any[]) {
    const id = String(e.cible_boutique_id ?? "").toLowerCase();
    const note = Number(e.note);
    if (!id || !Number.isInteger(note) || note < 1 || note > 5) continue;
    const c = cumul.get(id) ?? { somme: 0, nb: 0 };
    c.somme += note;
    c.nb += 1;
    cumul.set(id, c);
  }
  const resultat = new Map<string, { moyenne: number; nb_avis: number }>();
  for (const [id, c] of cumul) resultat.set(id, { moyenne: Math.round((c.somme / c.nb) * 100) / 100, nb_avis: c.nb });
  return resultat;
}
