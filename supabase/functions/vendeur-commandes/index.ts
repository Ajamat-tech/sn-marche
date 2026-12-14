// GET /vendeur-commandes?limit=300 : liste des commandes (jeton vendeur ou admin).
import { exiger } from "../_shared/permissions.ts";
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { boutiqueParDefaut, getDb } from "../_shared/db.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);
  const acteur = await verifyActeur(req, ["staff", "admin"], getDb(), { equipe: true });
  if (!acteur) return json({ error: "Non autorisé" }, 401);
  if (acteur.role === "admin") { const r = await exiger(getDb(), acteur, "commandes.voir"); if (r) return r; }

  const url = new URL(req.url);
  const toutesBoutiques = url.searchParams.get("toutes") === "1" && acteur.role === "admin";
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") ?? "300") || 300, 1), 2000);
  const db = getDb();
  const boutiqueId = acteur.boutique_id ?? await boutiqueParDefaut(db);

  const nomsBoutiques = new Map<string, string>();
  if (toutesBoutiques) {
    const { data: bqs, error: eBq } = await db.from("boutiques").select("id,nom_public");
    if (eBq) console.error("Lecture boutiques :", eBq.message);
    else for (const b of bqs ?? []) nomsBoutiques.set(b.id, b.nom_public);
  }

  let requete = db.from("commandes").select("*").order("created_at", { ascending: false }).limit(limit);
  if (!toutesBoutiques && boutiqueId) requete = requete.eq("boutique_id", boutiqueId);
  const { data, error } = await requete;
  if (error) {
    console.error("Lecture commandes :", error.message);
    return json({ error: "Erreur serveur" }, 500);
  }

  // deno-lint-ignore no-explicit-any
  const historique = (data ?? []).map((c: any) => ({
    id: c.id, date: c.created_at, nom: c.nom, tel: c.tel, adresse: c.adresse, heure: c.heure,
    dateLivraison: c.date_livraison ?? null,
    lat: c.lat, lng: c.lng, panier: c.panier,
    sousTotal: c.sous_total, fraisLivraison: c.frais_livraison, total: c.total, statut: c.statut, motif: c.motif_annulation ?? null,
    paiement: c.paiement_mode ? { mode: c.paiement_mode, ref: c.paiement_ref } : null,
    boutique: nomsBoutiques.get(c.boutique_id) ?? null,
    source: "historique",
  }));

  const marketplace: Record<string, unknown>[] = [];
  if (toutesBoutiques || boutiqueId) {
    let scRequete = db.from("sous_commandes")
      .select("id,reference,commande_principale_id,boutique_id,statut,total_a_payer_xof,created_at,mode_livraison,frais_livraison_xof,paiement_statut");
    if (!toutesBoutiques && boutiqueId) scRequete = scRequete.eq("boutique_id", boutiqueId);
    const { data: scs, error: eSc } = await scRequete.order("created_at", { ascending: false }).limit(limit);
    if (eSc) {
      console.error("Lecture sous-commandes :", eSc.message);
    } else if (scs && scs.length) {
      const ids = scs.map((s: { id: string }) => s.id);
      const parentIds = [...new Set(scs.map((s: { commande_principale_id: string }) => s.commande_principale_id))];
      // deno-lint-ignore no-explicit-any
      const parLots = async (table: string, select: string, colonne: string, valeurs: string[]): Promise<any[]> => {
        // deno-lint-ignore no-explicit-any
        const sortie: any[] = [];
        for (let i = 0; i < valeurs.length; i += 100) {
          const { data: lot, error: eLot } = await db.from(table).select(select).in(colonne, valeurs.slice(i, i + 100));
          if (eLot) console.error(`Lecture ${table} :`, eLot.message);
          else sortie.push(...(lot ?? []));
        }
        return sortie;
      };
      const [parents, lignes, paiements] = await Promise.all([
        parLots("commandes_principales", "id,reference,client_nom,client_telephone,adresse_livraison,ville_livraison,instructions_livraison,latitude,longitude,date_livraison,heure_livraison,created_at", "id", parentIds),
        parLots("sous_commande_lignes", "sous_commande_id,nom_produit_snapshot,prix_unitaire_xof,quantite", "sous_commande_id", ids),
        parLots("paiements", "id,sous_commande_id,mode_paiement,reference_prestataire,cle_idempotence,statut,verifie_at,motif_rejet", "sous_commande_id", ids),
      ]);
      // deno-lint-ignore no-explicit-any
      const parentsParId = new Map(parents.map((p: any) => [p.id, p]));
      // deno-lint-ignore no-explicit-any
      const lignesParSousCommande = new Map<string, any[]>();
      // deno-lint-ignore no-explicit-any
      for (const l of lignes as any[]) {
        const liste = lignesParSousCommande.get(l.sous_commande_id) ?? [];
        liste.push(l); lignesParSousCommande.set(l.sous_commande_id, liste);
      }
      // deno-lint-ignore no-explicit-any
      const paiementParSousCommande = new Map<string, any>();
      // deno-lint-ignore no-explicit-any
      for (const p of paiements as any[]) if (!paiementParSousCommande.has(p.sous_commande_id)) paiementParSousCommande.set(p.sous_commande_id, p);

      // deno-lint-ignore no-explicit-any
      for (const s of scs as any[]) {
        // deno-lint-ignore no-explicit-any
        const parent: any = parentsParId.get(s.commande_principale_id);
        if (!parent) continue;
        const p = paiementParSousCommande.get(s.id);
        const adresse = [parent.adresse_livraison, parent.ville_livraison, parent.instructions_livraison].filter(Boolean).join(" · ");
        marketplace.push({
          id: s.reference, date: s.created_at, nom: parent.client_nom, tel: parent.client_telephone,
          adresse, heure: parent.heure_livraison || "dès que possible", dateLivraison: parent.date_livraison ?? null,
          lat: parent.latitude, lng: parent.longitude,
          // deno-lint-ignore no-explicit-any
          panier: (lignesParSousCommande.get(s.id) ?? []).map((l: any) => ({ name: l.nom_produit_snapshot, price: l.prix_unitaire_xof, quantity: l.quantite })),
          sousTotal: s.total_a_payer_xof - s.frais_livraison_xof,
          fraisLivraison: s.frais_livraison_xof, total: s.total_a_payer_xof,
          statut: statutAffichage(s.statut), motif: null,
          paiement: p ? {
            id: p.id, mode: p.mode_paiement, ref: p.reference_prestataire ?? p.cle_idempotence,
            statut: p.statut, verifie_at: p.verifie_at ?? null, motif_rejet: p.motif_rejet ?? null,
          } : null,
          paiement_statut: s.paiement_statut,
          boutique: nomsBoutiques.get(s.boutique_id) ?? null,
          source: "marketplace", commande_ref: parent.reference, mode_livraison: s.mode_livraison,
        });
      }
    }
  }

  const toutes = [...historique, ...marketplace]
    // deno-lint-ignore no-explicit-any
    .sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, limit);
  return json(toutes);
});

/** Statuts marketplace -> statuts de l'interface vendeur historique. */
function statutAffichage(statut: string): string {
  if (statut === "livree") return "livree";
  if (statut === "en_livraison") return "livraison";
  if (["annulee", "refusee", "echec"].includes(statut)) return "annulee";
  if (["acceptee", "preparation", "prete"].includes(statut)) return "preparation";
  return "nouvelle";
}
