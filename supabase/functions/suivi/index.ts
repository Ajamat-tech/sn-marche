// GET /suivi?id=CMD-XXXX&tel=1234 : statut d'une commande pour le client (public).
// Accepte aussi les références marketplace MC-… (commande principale) et SMC-… (sous-commande).
// Le client doit connaître le numéro de commande ET les 4 derniers chiffres de son téléphone.
// Réponse minimale : aucune adresse ni nom n'est renvoyé.
import { clientIp, json, preflight } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { codeLivraisonValide, MISSION_ACTIFS } from "../_shared/missions.ts";
import { statutAffiche, statutCommande } from "../_shared/statuts.ts";

const MAX_REQUETES = 30; // par adresse IP et par 10 minutes

function normalizePhoneInput(value: unknown): string {
  let digits = String(value ?? "").replace(/\D/g, "");
  if (digits.length === 14 && digits.startsWith("00221")) digits = digits.slice(5);
  else if (digits.length === 12 && digits.startsWith("221")) digits = digits.slice(3);
  return digits;
}

function isPhoneMatching(stored: unknown, provided: unknown): boolean {
  const reference = normalizePhoneInput(stored);
  const saisie = normalizePhoneInput(provided);
  if (!reference || !saisie) return false;
  if (saisie.length === 9) return reference === saisie;
  if (saisie.length === 4) return reference.endsWith(saisie);
  return false;
}


Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);

  const q = new URL(req.url).searchParams;
  const id = (q.get("id") ?? "").trim().toUpperCase();
  const tel = normalizePhoneInput(q.get("tel") ?? "");
  if (!/^(CMD|MC|SMC)-[A-Z0-9]{4,14}$/.test(id) || (!/^\d{4}$/.test(tel) && !/^\d{9}$/.test(tel))) {
    return json({ error: "Numéro de commande ou téléphone invalide" }, 400);
  }

  const db = getDb();
  const cle = `suivi:${clientIp(req)}`;
  const depuis = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count } = await db.from("login_attempts").select("id", { count: "exact", head: true }).eq("ip", cle).gte("created_at", depuis);
  if ((count ?? 0) >= MAX_REQUETES) return json({ error: "Trop de recherches. Réessayez dans quelques minutes." }, 429);
  // Seules les recherches ratées comptent dans la limite : un client qui suit sa commande
  // (rafraîchissement automatique) ne doit jamais être bloqué.
  const repondre = async (rep: Response): Promise<Response> => {
    if (rep.status === 404) await db.from("login_attempts").insert({ ip: cle });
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
  // deno-lint-ignore no-explicit-any
  let sousCommande: any = null;
  // deno-lint-ignore no-explicit-any
  let parent: any = null;

  if (id.startsWith("SMC-")) {
    const { data } = await db.from("sous_commandes").select("*").eq("reference", id);
    sousCommande = data?.[0] ?? null;
    if (!sousCommande) return json({ error: "Commande introuvable" }, 404);
    const { data: ps } = await db.from("commandes_principales").select("*").eq("id", sousCommande.commande_principale_id);
    parent = ps?.[0] ?? null;
  } else {
    const { data: ps } = await db.from("commandes_principales").select("*").eq("reference", id);
    parent = ps?.[0] ?? null;
    if (!parent) return json({ error: "Commande introuvable" }, 404);
  }

  if (!parent || !isPhoneMatching(parent.client_telephone, tel)) return json({ error: "Commande introuvable" }, 404); // même réponse dans les deux cas

  // deno-lint-ignore no-explicit-any
  let sousCommandes: any[] = [];
  if (sousCommande) {
    sousCommandes = [sousCommande];
  } else {
    const { data } = await db.from("sous_commandes").select("*").eq("commande_principale_id", parent.id);
    sousCommandes = data ?? [];
  }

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
  });
}
