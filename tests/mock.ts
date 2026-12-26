const BOUTIQUE_ID = "360bce3b-d8e8-492f-a76e-be92deb44d5e";

const boutique = () => ({
  id: BOUTIQUE_ID,
  slug: "maison-casa",
  nom_public: "Maison Casa",
  logo_path: "images/boutiques/maison-casa.webp",
  banniere_path: null,
  categories: ["alimentation"],
  quartier: "Sicap",
  whatsapp: "221781234567",
  wave_link: "https://pay.wave.com/m/maison-casa",
  om_numero: "770000000",
  statut: "active",
  est_boutique_proprietaire: true,
  accepte_commandes: true,
  ouverte: true,
  message_fermeture: "",
  horaire_debut: "00:00",
  horaire_fin: "23:59",
  jours_fermes: [],
  modes_livraison: ["plateforme", "boutique"],
  frais_zone_a: 1000,
  frais_zone_b: 1500,
  ordre: 1,
  plan_code: "starter",
  organisation_id: "11111111-1111-4111-8111-111111111111",
});

const organisation = () => ({
  id: "11111111-1111-4111-8111-111111111111",
  nom: "Maison Casa",
  type: "partenaire",
  statut: "actif",
  telephone: "221781234567",
  email: null,
  adresse: "Sicap",
  ville: "Dakar",
  pays: "SN",
  metadata: { activite: "Alimentaire" },
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
});

const offres = (produits: any[]) => produits.map((p) => ({
  id: crypto.randomUUID(),
  boutique_id: BOUTIQUE_ID,
  produit_id: p.id,
  prix_xof: p.price,
  prix_promotionnel_xof: null,
  gestion_stock: true,
  stock_disponible: 100,
  est_disponible: true,
  statut: "active",
  mis_en_avant: false,
}));

const initial = (produits: any[] = []) => ({
  organisations: [organisation()],
  boutiques: [boutique()],
  boutiques_compteurs: [],
  boutique_bannieres: [],
  plans_boutiques: [
    { code: "starter", nom: "Starter", commission_pct: 3, prix_mensuel_xof: 0 },
    { code: "business", nom: "Business", commission_pct: 2.5, prix_mensuel_xof: 5000 },
    { code: "premium", nom: "Premium", commission_pct: 2, prix_mensuel_xof: 15000 },
  ],
  offres_boutique: offres(produits),
  product_variants: [],
  ventes_produits_30j: [],
  produits,
  commandes: [],
  commandes_principales: [],
  sous_commandes: [],
  sous_commande_lignes: [],
  sous_commande_evenements: [],
  evaluations: [],
  paiements: [],
  commissions: [],
  commissions_eligibles: [],
  releves_commission: [],
  profils: [],
  adresses_clients: [],
  stocks_mouvements: [],
  parametres: [{ cle: "frais_zone_a", valeur: 1000 }, { cle: "frais_zone_b", valeur: 1500 }],
  contenu_site: [],
  acces: [],
  demandes_acces: [],
  comptes: [],
  membres_organisation: [],
  journal: [],
  login_attempts: [],
  livreurs_dossiers: [],
  livreurs_documents: [],
  missions_logistiques: [],
  push_config: [{ id: true, endpoint_url: "https://push.example.test/push-envoyer", cron_secret: "a".repeat(64), rappel_minutes: 2, actif: true }],
  push_abonnements: [],
  push_envois: [],
});

export let tables: Record<string, any[]> = initial();
export const storageFiles = new Map<string, Map<string, any>>();
export const reset = (seed: any[]) => {
  tables = initial(seed.map((p) => ({ disponible: true, actif: true, ...p })));
  storageFiles.clear();
};

const pk: Record<string, string> = {
  organisations: "id", boutiques: "id", plans_boutiques: "code", offres_boutique: "id", product_variants: "id", produits: "id", commandes: "id",
  commandes_principales: "id", sous_commandes: "id", sous_commande_lignes: "id", evaluations: "id",
  sous_commande_evenements: "id", paiements: "id", profils: "id", adresses_clients: "id",
  stocks_mouvements: "id", parametres: "cle", contenu_site: "cle", acces: "role", login_attempts: "id",
  comptes: "id", membres_organisation: "id", journal: "id", commissions: "id", releves_commission: "id", livreurs_dossiers: "id", livreurs_documents: "id", missions_logistiques: "id", demandes_acces: "id",
  push_config: "id", push_abonnements: "id",
};
let seq = 0;
/** Index unique de la base : une référence par prestataire (paiements_provider_reference_unique). */
const DOUBLON_REFERENCE = { code: "23505", message: 'duplicate key value violates unique constraint "paiements_provider_reference_unique"' };
const referencePrise = (r: any) => Boolean(r.reference_prestataire) && tables.paiements.some((x) =>
  x.id !== r.id && x.prestataire === r.prestataire && x.reference_prestataire === r.reference_prestataire);
class Q {
  op = "select"; payload: any; filters: ((r: any) => boolean)[] = []; opts: any = {}; _order: any; _limit = 1e9; _res: any; _single = false; _cols: string[] | null = null;
  constructor(public t: string) {}
  // Comme la vraie base : une colonne non demandée n'est pas renvoyée (jointures et alias laissés tels quels).
  select(c?: string, o?: any) {
    if (this.op === "select") { this.opts = o ?? {}; this._cols = c && /^[\w\s,]+$/.test(c) ? c.split(",").map((x) => x.trim()) : null; }
    return this;
  }
  insert(p: any) {
    const r: any = { created_at: new Date().toISOString(), ...(this.t === "commandes" ? { statut: "nouvelle" } : {}), ...p };
    if (this.t === "comptes") r.id = "uuid-" + (++seq);
    if (this.t === "journal") r.id = ++seq;
    if (this.t !== "comptes" && this.t !== "journal" && !r.id && pk[this.t] === "id") r.id = crypto.randomUUID();
    if (this.t === "comptes" && tables.comptes.some((x) => x.login === r.login)) { this._res = { error: { code: "23505", message: "dup" } }; return this; }
    if (this.t === "comptes") { r.actif ??= true; r.derniere_connexion ??= null; }
    if (this.t === "produits") r.cree_le ??= new Date().toISOString();
    if (this.t === "livreurs_dossiers" && tables.livreurs_dossiers.some((x) => x.telephone === r.telephone && x.statut !== "archive")) { this._res = { error: { code: "23505", message: "dup" } }; return this; }
    if (this.t === "livreurs_documents" && tables.livreurs_documents.some((x) => x.dossier_id === r.dossier_id && x.type === r.type)) { this._res = { error: { code: "23505", message: "dup" } }; return this; }
    if (this.t === "paiements" && referencePrise(r)) { this._res = { data: null, error: DOUBLON_REFERENCE }; return this; }
    if (this.t === "push_envois" && tables.push_envois.some((x) => x.abonnement_id === r.abonnement_id && x.cle_evenement === r.cle_evenement)) { this._res = { error: { code: "23505", message: "dup" } }; return this; }
    if (this.t !== "login_attempts" && pk[this.t] && tables[this.t].some((x) => x[pk[this.t]] === r[pk[this.t]])) {
      this._res = { error: { code: "23505", message: "dup" } };
    } else {
      tables[this.t].push(r); this._res = { data: [{ ...r }], error: null };
    }
    return this;
  }
  upsert(p: any, o?: any) {
    const rows = Array.isArray(p) ? p : [p]; const k = o?.onConflict ?? pk[this.t];
    for (const r of rows) {
      if (this.t === "produits" && tables.produits.some((x) => x.name === r.name && x.id !== r.id)) { this._res = { error: { code: "23505", message: "dup" } }; return this; }
      if (!r.id && pk[this.t] === "id") r.id = crypto.randomUUID();
      const i = tables[this.t].findIndex((x) => x[k] === r[k]);
      if (i >= 0) Object.assign(tables[this.t][i], r); else tables[this.t].push({ ...r });
    }
    this._res = { error: null }; return this;
  }
  update(p: any) { this.op = "update"; this.payload = p; return this; }
  delete() { this.op = "delete"; return this; }
  eq(k: string, v: any) { this.filters.push((r) => r[k] === v); return this; }
  neq(k: string, v: any) { this.filters.push((r) => r[k] !== v); return this; }
  in(k: string, v: any[]) { this.filters.push((r) => v.includes(r[k])); return this; }
  is(k: string, v: any) { this.filters.push((r) => (v === null ? r[k] == null : r[k] === v)); return this; }
  gte(k: string, v: any) { this.filters.push((r) => r[k] >= v); return this; }
  lte(k: string, v: any) { this.filters.push((r) => r[k] <= v); return this; }
  or(expr: string) {
    const parts = expr.split(",");
    this.filters.push((r) => parts.some((part) => {
      const [k, op, v] = part.split(".");
      if (op === "eq") return String(r[k]) === v;
      if (op === "neq") return String(r[k]) !== v;
      if (op === "is") return v === "null" ? r[k] == null : String(r[k]) === v;
      return false;
    }));
    return this;
  }
  order(k: string, o: any) { this._order = [k, o?.ascending !== false]; return this; }
  limit(n: number) { this._limit = n; return this; }
  maybeSingle() { this._single = true; this._limit = 1; return this; }
  single() { this._single = true; this._limit = 1; return this; }
  then(res: any, rej?: any) { return Promise.resolve(this.run()).then(res, rej); }
  run() {
    if (this._res) {
      if (this._single && Array.isArray(this._res.data)) return { ...this._res, data: this._res.data[0] ?? null };
      return this._res;
    }
    const m = tables[this.t].filter((r) => this.filters.every((f) => f(r)));
    if (this.op === "update" && this.t === "paiements" && m.some((r) => referencePrise({ ...r, ...this.payload }))) return { data: null, error: DOUBLON_REFERENCE };
    if (this.op === "update") { m.forEach((r) => Object.assign(r, this.payload)); return { data: m.map((r) => ({ ...r })), error: null }; }
    if (this.op === "delete") { tables[this.t] = tables[this.t].filter((r) => !m.includes(r)); return { error: null }; }
    if (this.opts.count) return { count: m.length, error: null };
    let out = [...m];
    if (this._order) { const [k, asc] = this._order; out.sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * (asc ? 1 : -1)); }
    out = out.slice(0, this._limit);
    if (this._cols) out = out.map((r) => Object.fromEntries(this._cols!.filter((k) => k in r).map((k) => [k, r[k]])));
    if (this._single) return { data: out[0] ?? null, error: null };
    return { data: out.map((r) => ({ ...r })), error: null };
  }
}
const rpcCreerCommande = (p: any) => {
  const existante = tables.commandes_principales.find((c) => c.cle_idempotence === p.cle_idempotence);
  if (existante) {
    if (existante.client_user_id !== p.client_user_id) return { data: null, error: { message: "CLE_UTILISEE" } };
    return {
      data: {
        deja: true, reference: existante.reference, total: existante.total_commande_xof,
        sous_commandes: tables.sous_commandes
          .filter((s) => s.commande_principale_id === existante.id)
          .map((s) => ({ reference: s.reference, boutique_id: s.boutique_id, total: s.total_a_payer_xof })),
      },
      error: null,
    };
  }
  if (p.sous_commandes.some((raw: any) => raw.paiement?.reference && referencePrise({ prestataire: raw.paiement.mode, reference_prestataire: String(raw.paiement.reference).toUpperCase() }))) {
    return { data: null, error: DOUBLON_REFERENCE };
  }
  const maintenant = new Date().toISOString();
  const cp: any = {
    id: crypto.randomUUID(),
    reference: "MC-" + crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase(),
    client_user_id: p.client_user_id,
    client_nom: p.client_nom,
    client_telephone: p.client_telephone,
    adresse_livraison: p.adresse_livraison,
    ville_livraison: p.ville_livraison ?? null,
    instructions_livraison: p.instructions_livraison ?? null,
    latitude: p.latitude ?? null,
    longitude: p.longitude ?? null,
    cle_idempotence: p.cle_idempotence,
    sous_total_produits_xof: 0,
    total_livraison_xof: 0,
    total_commande_xof: 0,
    total_remises_xof: 0,
    created_at: maintenant,
  };
  tables.commandes_principales.push(cp);

  const sorties: any[] = [];
  let totalBrut = 0, totalLivraison = 0, totalCommande = 0;
  const vues = new Set<string>();
  for (const raw of p.sous_commandes) {
    const bq = tables.boutiques.find((b) => b.id === raw.boutique_id);
    if (!bq || bq.statut !== "active" || !bq.accepte_commandes) return { data: null, error: { message: "BOUTIQUE_INDISPONIBLE" } };
    if (vues.has(raw.boutique_id)) return { data: null, error: { message: "BOUTIQUE_EN_DOUBLE" } };
    vues.add(raw.boutique_id);
    const modes = Array.isArray(bq.modes_livraison) ? bq.modes_livraison : [];
    if (!raw.mode_livraison || !modes.includes(raw.mode_livraison)) return { data: null, error: { message: "MODE_LIVRAISON_INVALIDE" } };
    const frais = Number(raw.frais_livraison_xof ?? 0);
    if (!Number.isInteger(frais) || frais < 0) return { data: null, error: { message: "FRAIS_INVALIDES" } };
    const plan = tables.plans_boutiques.find((p) => p.code === (bq.plan_code ?? "starter"));

    const sc: any = {
      id: crypto.randomUUID(),
      reference: "SMC-" + crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase(),
      commande_principale_id: cp.id,
      boutique_id: bq.id,
      statut: "nouvelle",
      paiement_statut: "en_attente",
      mode_livraison: raw.mode_livraison,
      frais_livraison_beneficiaire: frais > 0 ? raw.mode_livraison : null,
      frais_livraison_xof: frais,
      sous_total_brut_xof: 0,
      remise_boutique_xof: 0,
      remise_plateforme_xof: 0,
      montant_produits_xof: 0,
      base_commission_xof: 0,
      total_a_payer_xof: frais,
      plan_code_snapshot: plan?.code ?? bq.plan_code ?? "starter",
      commission_pct_snapshot: Number(plan?.commission_pct ?? 0),
      devise: "XOF",
      created_at: maintenant,
      updated_at: maintenant,
    };
    tables.sous_commandes.push(sc);
    let sousTotal = 0;
    for (const ligne of raw.lignes) {
      if (ligne.offre_id) {
        const offre = tables.offres_boutique.find((o) => o.id === ligne.offre_id);
        if (!offre || offre.boutique_id !== bq.id) return { data: null, error: { message: "OFFRE_INCONNUE" } };
        const prod = tables.produits.find((x) => x.id === offre.produit_id);
        if (!prod || prod.actif !== true) return { data: null, error: { message: "OFFRE_INCONNUE" } };
        if (offre.statut !== "active" || offre.est_disponible !== true) return { data: null, error: { message: "INDISPONIBLE" } };
        const prix = Number(offre.prix_promotionnel_xof ?? offre.prix_xof);
        if (ligne.prix_attendu !== undefined && ligne.prix_attendu !== null && ligne.prix_attendu !== prix) {
          return { data: null, error: { message: "PRIX_MODIFIES" } };
        }
        if (offre.gestion_stock === true) {
          if (Number(offre.stock_disponible ?? 0) < ligne.quantite) return { data: null, error: { message: "STOCK_INSUFFISANT" } };
          const avant = Number(offre.stock_disponible);
          offre.stock_disponible = avant - ligne.quantite;
          offre.updated_at = maintenant;
          tables.stocks_mouvements.push({ id: crypto.randomUUID(), offre_id: offre.id, type_mouvement: "reservation", variation: -ligne.quantite, stock_avant: avant, stock_apres: offre.stock_disponible, motif: "Commande client", reference_type: "sous_commande", reference_id: sc.id, created_at: maintenant });
        }
        tables.sous_commande_lignes.push({
          id: crypto.randomUUID(), sous_commande_id: sc.id, offre_id: offre.id, produit_id: prod.id,
          nom_produit_snapshot: prod.name, sku_snapshot: offre.sku_boutique ?? prod.id,
          prix_unitaire_xof: prix, quantite: ligne.quantite,
          remise_boutique_xof: 0, remise_plateforme_xof: 0, created_at: maintenant,
        });
        sousTotal += prix * ligne.quantite;
        continue;
      }
      const variante = tables.product_variants.find((v) => v.boutique_id === bq.id && v.sku === ligne.variante_sku);
      if (!variante || variante.actif === false) return { data: null, error: { message: "VARIANTE_INCONNUE" } };
      const prod = tables.produits.find((x) => x.id === variante.produit_id);
      if (!prod || prod.actif !== true) return { data: null, error: { message: "VARIANTE_INCONNUE" } };
      if (variante.est_disponible === false || prod.disponible !== true) return { data: null, error: { message: "INDISPONIBLE" } };
      const prix = Number(variante.promo_price_fcfa ?? variante.price_fcfa);
      if (ligne.prix_attendu !== undefined && ligne.prix_attendu !== null && ligne.prix_attendu !== prix) {
        return { data: null, error: { message: "PRIX_MODIFIES" } };
      }
      if (variante.stock !== null && variante.stock !== undefined) {
        if (Number(variante.stock) < ligne.quantite) return { data: null, error: { message: "STOCK_INSUFFISANT" } };
        const avant = Number(variante.stock);
        variante.stock = avant - ligne.quantite;
        variante.updated_at = maintenant;
        tables.stocks_mouvements.push({ id: crypto.randomUUID(), variante_id: variante.id, type_mouvement: "reservation", variation: -ligne.quantite, stock_avant: avant, stock_apres: variante.stock, motif: "Commande client", reference_type: "sous_commande", reference_id: sc.id, created_at: maintenant });
      }
      tables.sous_commande_lignes.push({
        id: crypto.randomUUID(), sous_commande_id: sc.id, offre_id: null, variante_id: variante.id,
        variante_sku: variante.sku, produit_id: prod.id, nom_produit_snapshot: prod.name,
        sku_snapshot: variante.sku, prix_unitaire_xof: prix, quantite: ligne.quantite,
        remise_boutique_xof: 0, remise_plateforme_xof: 0, created_at: maintenant,
      });
      sousTotal += prix * ligne.quantite;
    }
    sc.sous_total_brut_xof = sousTotal;
    sc.montant_produits_xof = sousTotal;
    sc.base_commission_xof = sousTotal;
    sc.total_a_payer_xof = sousTotal + frais;
    tables.commissions.push({
      id: crypto.randomUUID(), sous_commande_id: sc.id, boutique_id: bq.id,
      plan_code_snapshot: sc.plan_code_snapshot, taux_snapshot: sc.commission_pct_snapshot,
      base_eligible_xof: sc.base_commission_xof,
      montant_commission_xof: Math.round(sc.base_commission_xof * sc.commission_pct_snapshot / 100),
      statut: "a_regler", echeance_at: null, created_at: maintenant, updated_at: maintenant,
    });
    if (raw.paiement) {
      tables.paiements.push({
        id: crypto.randomUUID(), sous_commande_id: sc.id, nature: "produits", beneficiaire_type: "boutique",
        beneficiaire_organisation_id: bq.organisation_id, mode_paiement: raw.paiement.mode,
        prestataire: raw.paiement.mode, reference_prestataire: raw.paiement.reference ? String(raw.paiement.reference).toUpperCase() : null,
        cle_idempotence: `cmd:${sc.id}:produits`, montant_xof: sousTotal, devise: "XOF", statut: "initie",
        metadata: {}, created_at: maintenant, updated_at: maintenant,
      });
    }
    tables.sous_commande_evenements.push({
      id: crypto.randomUUID(), sous_commande_id: sc.id, acteur_user_id: p.client_user_id, acteur_type: "client",
      evenement: "creation", ancien_statut: null, nouveau_statut: "nouvelle",
      details: { mode_livraison: raw.mode_livraison, total: sc.total_a_payer_xof }, created_at: maintenant,
    });
    totalBrut += sousTotal; totalLivraison += frais; totalCommande += sc.total_a_payer_xof;
    sorties.push({ reference: sc.reference, boutique_id: bq.id, total: sc.total_a_payer_xof });
  }
  cp.sous_total_produits_xof = totalBrut;
  cp.total_livraison_xof = totalLivraison;
  cp.total_commande_xof = totalCommande;
  return { data: { deja: false, reference: cp.reference, total: totalCommande, sous_commandes: sorties }, error: null };
};

const rpcAnnulerSousCommande = (id: string) => {
  const sc = tables.sous_commandes.find((s) => s.id === id);
  if (!sc) return { data: null, error: { message: "SOUS_COMMANDE_INTROUVABLE" } };
  if (["annulee", "refusee", "echec"].includes(sc.statut)) {
    return { data: { deja: true, statut: sc.statut, liberations: [], paiements_annules: 0 }, error: null };
  }
  if (sc.statut === "livree") return { data: null, error: { message: "SOUS_COMMANDE_LIVREE" } };

  const maintenant = new Date().toISOString();
  sc.statut = "annulee";
  sc.updated_at = maintenant;

  const liberations: any[] = [];
  for (const ligne of tables.sous_commande_lignes.filter((l) => l.sous_commande_id === sc.id)) {
    if (ligne.variante_id) {
      const variante = tables.product_variants.find((v) => v.id === ligne.variante_id);
      if (!variante) continue;
      const reserve = tables.stocks_mouvements.some((m) => m.reference_type === "sous_commande" &&
        m.reference_id === sc.id && m.type_mouvement === "reservation" && m.variante_id === variante.id);
      if (!reserve) continue;
      const avant = Number(variante.stock ?? 0);
      variante.stock = avant + ligne.quantite;
      variante.updated_at = maintenant;
      tables.stocks_mouvements.push({
        id: crypto.randomUUID(), variante_id: variante.id, type_mouvement: "liberation",
        variation: ligne.quantite, stock_avant: avant, stock_apres: variante.stock,
        motif: "Annulation commande", reference_type: "sous_commande", reference_id: sc.id,
        created_at: maintenant,
      });
      liberations.push({ variante_id: variante.id, variante_sku: variante.sku, quantite: ligne.quantite, stock_avant: avant, stock_apres: variante.stock });
      continue;
    }
    const offre = tables.offres_boutique.find((o) => o.id === ligne.offre_id);
    if (!offre || offre.gestion_stock !== true) continue;
    const avant = Number(offre.stock_disponible ?? 0);
    offre.stock_disponible = avant + ligne.quantite;
    offre.updated_at = maintenant;
    tables.stocks_mouvements.push({
      id: crypto.randomUUID(), offre_id: offre.id, type_mouvement: "liberation",
      variation: ligne.quantite, stock_avant: avant, stock_apres: offre.stock_disponible,
      motif: "Annulation commande", reference_type: "sous_commande", reference_id: sc.id,
      created_at: maintenant,
    });
    liberations.push({ offre_id: offre.id, quantite: ligne.quantite, stock_avant: avant, stock_apres: offre.stock_disponible });
  }

  let confirmes = 0;
  let annules = 0;
  for (const paiement of tables.paiements.filter((p) => p.sous_commande_id === sc.id)) {
    if (["confirme", "collecte_signalee"].includes(paiement.statut)) {
      confirmes++;
    } else if (["en_attente", "initie"].includes(paiement.statut)) {
      paiement.statut = "annule";
      paiement.updated_at = maintenant;
      annules++;
    }
  }
  if (confirmes === 0) sc.paiement_statut = "annule";

  for (const commission of tables.commissions.filter((c) => c.sous_commande_id === sc.id)) {
    if (["a_calculer", "a_regler", "partiellement_reglee"].includes(commission.statut)) {
      commission.statut = "annulee";
      commission.updated_at = maintenant;
    }
  }

  const parent = tables.commandes_principales.find((c) => c.id === sc.commande_principale_id);
  if (parent && !tables.sous_commandes.some((s) =>
    s.commande_principale_id === parent.id && !["annulee", "refusee", "echec"].includes(s.statut)
  )) {
    if (!["terminee", "annulee"].includes(parent.statut)) {
      parent.statut = "annulee";
      parent.updated_at = maintenant;
    }
  }

  return {
    data: { deja: false, statut: "annulee", parent_statut: parent?.statut, liberations, paiements_annules: annules },
    error: null,
  };
};

export const createClient = () => (globalThis as any).__fakeDb ?? ({
  from: (t: string) => new Q(t),
  storage: {
    from: (bucket: string) => ({
      list: async (prefix: string) => {
        const fichiers = storageFiles.get(bucket) ?? new Map();
        const debut = `${prefix.replace(/\/$/, "")}/`;
        return { data: [...fichiers.keys()].filter((p) => p.startsWith(debut)).map((p) => ({ name: p.slice(debut.length) })), error: null };
      },
      upload: async (chemin: string, octets: Uint8Array, options: any) => {
        if (!storageFiles.has(bucket)) storageFiles.set(bucket, new Map());
        const fichiers = storageFiles.get(bucket)!;
        if (fichiers.has(chemin)) return { data: null, error: { message: "objet déjà présent" } };
        fichiers.set(chemin, { octets, ...options });
        return { data: { path: chemin }, error: null };
      },
      remove: async (chemins: string[]) => {
        const fichiers = storageFiles.get(bucket);
        for (const chemin of chemins) fichiers?.delete(chemin);
        return { data: chemins.map((path) => ({ name: path })), error: null };
      },
      createSignedUrl: async (chemin: string) => ({ data: { signedUrl: "https://x.supabase.co/storage/v1/object/sign/" + bucket + "/" + chemin + "?token=t" }, error: null }),
    }),
  },
  auth: {
    getUser: async (token: string) => {
      const id = token.startsWith("client:") ? token.slice(7) : "";
      return id
        ? { data: { user: { id } }, error: null }
        : { data: { user: null }, error: { message: "jeton invalide" } };
    },
  },
  rpc: async (nom: string, params: any) => {
    if (nom === "creer_commande_marketplace") return rpcCreerCommande(params.p);
    if (nom === "annuler_sous_commande_marketplace") return rpcAnnulerSousCommande(params.p_sous_commande_id);
    return { data: null, error: { message: "rpc inconnue" } };
  },
});
