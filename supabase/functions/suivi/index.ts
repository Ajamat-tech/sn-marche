// GET /suivi?id=CMD-XXXX&tel=1234 : statut d'une commande pour le client (public).
// Accepte aussi les références marketplace MC-… (commande principale) et SMC-… (sous-commande).
// Le client doit connaître le numéro de commande ET les 4 derniers chiffres de son téléphone.
// Réponse minimale : aucune adresse ni nom de client n'est renvoyé. L'état du paiement Wave et le motif d'un refus y figurent.
import { json, preflight } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { codeLivraisonValide, MISSION_ACTIFS } from "../_shared/missions.ts";
import { DECLARES, lienWave } from "../_shared/paiement-wave.ts";
import { statutAffiche, statutCommande } from "../_shared/statuts.ts";
import { isPhoneMatching, limiteur, normalizePhoneInput, telSaisiValide, trouverCommande } from "../_shared/suivi-acces.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);

  const q = new URL(req.url).searchParams;
  const id = (q.get("id") ?? "").trim().toUpperCase();
  const tel = normalizePhoneInput(q.get("tel") ?? "");
  if (!/^(CMD|MC|SMC)-[A-Z0-9]{4,14}$/.test(id) || !telSaisiValide(tel)) {
    return json({ error: "Numéro de commande ou téléphone invalide" }, 400);
  }

  const db = getDb();
  const limite = await limiteur(db, req);
  if (limite.bloque) return json({ error: "Trop de recherches. Réessayez dans quelques minutes." }, 429);
  // Seules les recherches ratées comptent dans la limite : un client qui suit sa commande
  // (rafraîchissement automatique) ne doit jamais être bloqué.
  const repondre = async (rep: Response): Promise<Response> => {
    if (rep.status === 404) await limite.rate();
    return rep;
  };

  if (id.startsWith("MC-") || id.startsWith("SMC-")) {
    return await repondre(await suiviMarketplace(db, id, tel));
  }

  const { data } = await db.from("commandes").select("*").eq("id", id);
  const c = data && data[0];
  if (!c || !isPhoneMatching(c.tel, tel)) return await repondre(json({ error: "Commande introuvable" }, 404)); // même réponse dans les deux cas

  return json({
    id: c.id, statut: c.statut, date: c.created_at, heure: c.heure, dateLivraison: c.date_livraison ?? null, total: c.total,
    motif: c.statut === "annulee" ? (c.motif_annulation ?? null) : null,
    // deno-lint-ignore no-explicit-any
    articles: (c.panier ?? []).map((p: any) => ({ name: p.name, quantity: p.quantity })),
  });
});

// deno-lint-ignore no-explicit-any
async function suiviMarketplace(db: any, id: string, tel: string): Promise<Response> {
  const trouvee = await trouverCommande(db, id, tel);
  if (!trouvee) return json({ error: "Commande introuvable" }, 404);
  const { parent, sousCommande, sousCommandes } = trouvee;

  const ids = sousCommandes.map((s: { id: string }) => s.id);
  // deno-lint-ignore no-explicit-any
  const lignes: any[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await db.from("sous_commande_lignes")
      .select("sous_commande_id,nom_produit_snapshot,prix_unitaire_xof,quantite")
      .in("sous_commande_id", ids.slice(i, i + 100));
    if (data) lignes.push(...data);
  }

  // deno-lint-ignore no-explicit-any
  let missions: any[] = [];
  if (ids.length) {
    const { data } = await db.from("missions_logistiques")
      .select("id,sous_commande_id,statut,code_livraison,created_at")
      .in("sous_commande_id", ids)
      .in("statut", [...MISSION_ACTIFS])
      .order("created_at", { ascending: false });
    missions = data ?? [];
  }
  const codesParSousCommande = new Map<string, string>();
  for (const m of missions) {
    if (codeLivraisonValide(m.code_livraison) && !codesParSousCommande.has(m.sous_commande_id)) {
      codesParSousCommande.set(m.sous_commande_id, m.code_livraison);
    }
  }
  const codesLivraison = sousCommandes.flatMap((s: { id: string; reference: string }) => {
    const code = codesParSousCommande.get(s.id);
    return code ? [{ reference: s.reference, code_livraison: code }] : [];
  });

  const statut = sousCommande ? statutAffiche(sousCommande.statut) : statutCommande(sousCommandes.map((s: { statut: string }) => s.statut));
  return json({
    id: sousCommande ? sousCommande.reference : parent.reference,
    statut,
    date: sousCommande ? sousCommande.created_at : parent.created_at,
    heure: parent.heure_livraison ?? null,
    dateLivraison: parent.date_livraison ?? null,
    total: sousCommande ? sousCommande.total_a_payer_xof : parent.total_commande_xof,
    motif: statut === "annulee" ? "Commande annulée" : null,
    // deno-lint-ignore no-explicit-any
    articles: lignes.map((l: any) => ({ name: l.nom_produit_snapshot, quantity: l.quantite })),
    code_livraison: codesLivraison[0]?.code_livraison ?? null,
    codes_livraison: codesLivraison,
    paiements: await suiviPaiements(db, sousCommandes),
  });
}

/** État du paiement de chaque boutique. La référence déclarée est masquée, sauf ses 4 derniers caractères. */
// deno-lint-ignore no-explicit-any
async function suiviPaiements(db: any, sousCommandes: any[]) {
  if (!sousCommandes.length) return [];
  const [{ data: boutiques }, { data: paiements }] = await Promise.all([
    db.from("boutiques").select("id,nom_public,wave_link").in("id", [...new Set(sousCommandes.map((s) => s.boutique_id))]),
    db.from("paiements").select("id,sous_commande_id,mode_paiement,reference_prestataire,statut,motif_rejet,created_at")
      .in("sous_commande_id", sousCommandes.map((s) => s.id)).order("created_at", { ascending: false }),
  ]);
  return sousCommandes.flatMap((s) => {
    // deno-lint-ignore no-explicit-any
    const boutique = (boutiques ?? []).find((b: any) => b.id === s.boutique_id);
    // deno-lint-ignore no-explicit-any
    const p = (paiements ?? []).find((x: any) => x.sous_commande_id === s.id);
    const lien = lienWave(boutique?.wave_link);
    const annulee = ["annulee", "refusee", "echec"].includes(s.statut);
    if (!p && (!lien || annulee)) return [];
    const statut = !p || (DECLARES.includes(p.statut) && !p.reference_prestataire) ? "a_payer"
      : DECLARES.includes(p.statut) ? "declare" : p.statut === "echec" ? "refuse" : p.statut;
    const declarable = !annulee && ["a_payer", "refuse"].includes(statut);
    return [{
      sous_commande: s.reference, boutique: boutique?.nom_public ?? "", montant: s.total_a_payer_xof, mode: p?.mode_paiement ?? "wave", statut,
      reference_fin: p?.reference_prestataire ? String(p.reference_prestataire).slice(-4) : null,
      motif: statut === "refuse" ? (p.motif_rejet ?? null) : null,
      declarable, lien_wave: declarable ? lien : null,
    }];
  });
}
