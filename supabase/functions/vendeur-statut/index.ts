// POST /vendeur-statut {id, statut, motif?} (staff ou admin).
// Machine à états :
//   nouvelle -> preparation -> livraison -> livree          (staff et admin)
//   toute commande non terminée -> annulee, motif obligatoire (staff et admin)
//   corrections (admin seulement) : retour d'une étape en arrière, annulee -> nouvelle
import { json, preflight, verifyActeur, type Profil } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";

const STATUTS = ["nouvelle", "preparation", "livraison", "livree", "annulee"];
const SUIVANT: Record<string, string> = { nouvelle: "preparation", preparation: "livraison", livraison: "livree" };
const PRECEDENT: Record<string, string> = { preparation: "nouvelle", livraison: "preparation", livree: "livraison", annulee: "nouvelle" };

export function transitionPermise(de: string, vers: string, role: Profil): boolean {
  if (vers === "annulee") return de !== "livree" && de !== "annulee";
  if (SUIVANT[de] === vers) return true;
  return role === "admin" && PRECEDENT[de] === vers;
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  const db = getDb();
  const acteur = await verifyActeur(req, ["staff", "admin"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);

  let id = "", statut = "", motif = "";
  try {
    const b = await req.json();
    id = String(b.id ?? ""); statut = String(b.statut ?? "");
    motif = typeof b.motif === "string" ? b.motif.trim().slice(0, 200) : "";
  } catch { return json({ error: "JSON invalide" }, 400); }
  if (!/^CMD-[A-Z0-9]{4,14}$/.test(id) || !STATUTS.includes(statut)) return json({ error: "Données invalides" }, 400);

  const { data: cur } = await db.from("commandes").select("*").eq("id", id);
  if (!cur || cur.length === 0) return json({ error: "Commande introuvable" }, 404);
  const de: string = cur[0].statut;
  if (de === statut) return json({ ok: true, inchange: true }); // idempotent (double clic)
  if (!transitionPermise(de, statut, acteur.role)) {
    return json({ error: `Passage de « ${de} » à « ${statut} » non autorisé`, code: "transition_interdite" }, 409);
  }
  if (statut === "annulee" && !motif) return json({ error: "Le motif d'annulation est obligatoire", code: "motif_requis" }, 400);

  // Mise à jour conditionnelle : refus si quelqu'un d'autre a changé le statut entre-temps.
  const { data, error } = await db.from("commandes")
    .update({ statut, motif_annulation: statut === "annulee" ? motif : null })
    .eq("id", id).eq("statut", de).select("id");
  if (error) {
    console.error("Mise à jour statut :", error.message);
    return json({ error: "Erreur serveur" }, 500);
  }
  if (!data || data.length === 0) return json({ error: "La commande vient d'être modifiée. Actualisez.", code: "conflit" }, 409);
  await journaliser(db, acteur, "commande.statut", "commande", id, { statut: de }, { statut, ...(statut === "annulee" ? { motif } : {}) });
  return json({ ok: true });
});
