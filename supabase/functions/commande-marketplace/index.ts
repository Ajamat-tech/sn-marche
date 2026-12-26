import { json, preflight } from "../_shared/auth.ts";
import { verifyClient } from "../_shared/client.ts";
import { getDb, lireParametres } from "../_shared/db.ts";
import { organisationDeBoutique } from "../_shared/journal.ts";
import { journaliserDeclaration, MESSAGE_DOUBLON, MESSAGE_REFERENCE, normaliserReference } from "../_shared/paiement-wave.ts";
import { JOURS_LONGS, creneauJour, jourDeDate, planningBoutique } from "../_shared/horaires.ts";
import { cleVente, offreDeBase, produitsAVariantes } from "../_shared/variantes.ts";

const ZONE_B_LAT_MAX = 14.72;
const MAX_COMMANDES_PAR_CLIENT = 10;
const MAX_SOUS_COMMANDES = 10;
const MAX_LIGNES = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SKU = /^[A-Za-z0-9._:-]{1,120}$/;
const MODES_PAIEMENT = new Set([
  "wave", "orange_money", "free_money", "carte", "virement", "especes_livraison", "autre",
]);

const txt = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const entier = (v: unknown, min: number, max: number): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null;
const coord = (v: unknown, lim: number): number | null => {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= lim ? n : null;
};
const uuid = (v: unknown): string | null => {
  const s = txt(v, 36).toLowerCase();
  return UUID.test(s) ? s : null;
};
const dateIso = (v: unknown): string => {
  const s = txt(v, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "";
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s ? s : "";
};

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }

  if (!Array.isArray(b.sous_commandes)) {
    return json({ error: "Format de commande marketplace attendu", code: "format_invalide" }, 400);
  }
  if (b.sous_commandes.length < 1 || b.sous_commandes.length > MAX_SOUS_COMMANDES) {
    return json({ error: "Nombre de boutiques invalide", code: "panier_invalide" }, 400);
  }

  const db = getDb();
  const client = await verifyClient(req, db);
  if (!client) return json({ error: "Connectez-vous pour commander", code: "connexion_requise" }, 401);

  const nom = txt(client.nom, 100) || txt(b.nom, 100);
  const tel = txt(client.tel, 20);
  const adresse = txt(b.adresse, 300);
  const ville = txt(b.ville, 60);
  const instructions = txt(b.instructions, 200);
  const heure = txt(b.heure, 5);
  const dateLivraison = dateIso(b.date_livraison);
  if (!nom || !tel) return json({ error: "Profil client incomplet", code: "profil_incomplet" }, 400);
  if (adresse.length < 5) return json({ error: "Adresse de livraison invalide", code: "adresse_invalide" }, 400);
  if (!/^\d{2}:\d{2}$/.test(heure)) return json({ error: "Heure de livraison invalide", code: "heure_invalide" }, 400);
  if (b.date_livraison !== undefined && b.date_livraison !== null && b.date_livraison !== "" && !dateLivraison) {
    return json({ error: "Jour de livraison invalide", code: "date_livraison_invalide" }, 400);
  }
  if (dateLivraison && dateLivraison < new Date().toISOString().slice(0, 10)) {
    return json({ error: "Le jour de livraison est déjà passé", code: "date_livraison_invalide" }, 400);
  }

  const lat = coord(b.lat, 90);
  const lng = coord(b.lng, 180);
  const zone = lat !== null && lat < ZONE_B_LAT_MAX ? "B" : "A";
  const par = await lireParametres(db);
  const fraisPlateforme = zone === "B" ? Number(par.frais_zone_b) : Number(par.frais_zone_a);
  if (!Number.isInteger(fraisPlateforme) || fraisPlateforme < 0) {
    return json({ error: "Frais de livraison SN MARKET non configurés", code: "frais_invalides" }, 409);
  }

  const depuis = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count } = await db.from("commandes_principales")
    .select("id", { count: "exact", head: true })
    .eq("client_user_id", client.user_id)
    .gte("created_at", depuis);
  if ((count ?? 0) >= MAX_COMMANDES_PAR_CLIENT) {
    return json({ error: "Trop de commandes, réessayez plus tard" }, 429);
  }

  // deno-lint-ignore no-explicit-any
  const sousCommandes: any[] = [];
  const boutiquesVues = new Set<string>();
  const jourLivraison = jourDeDate(dateLivraison || null);

  for (const raw of b.sous_commandes) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return json({ error: "Sous-commande invalide", code: "panier_invalide" }, 400);
    }
    const boutiqueId = uuid(raw.boutique_id);
    if (!boutiqueId) return json({ error: "Boutique invalide", code: "boutique_invalide" }, 400);
    if (boutiquesVues.has(boutiqueId)) {
      return json({ error: "Une seule sous-commande par boutique", code: "boutique_double" }, 400);
    }
    boutiquesVues.add(boutiqueId);

    const { data: bq, error: eBq } = await db.from("boutiques")
      .select("id,statut,accepte_commandes,ouverte,message_fermeture,horaire_debut,horaire_fin,jours_fermes,horaires_semaine,modes_livraison")
      .eq("id", boutiqueId).maybeSingle();
    if (eBq) {
      console.error("Boutique :", eBq.message);
      return json({ error: "Erreur serveur" }, 500);
    }
    if (!bq || bq.statut !== "active" || !bq.accepte_commandes) {
      return json({ error: "Cette boutique ne prend pas de commande", code: "boutique_indisponible" }, 409);
    }
    if (!bq.ouverte) {
      return json({
        error: bq.message_fermeture || "Cette boutique est fermée pour le moment",
        code: "boutique_fermee",
      }, 409);
    }
    const jour = creneauJour(planningBoutique(bq), jourLivraison);
    if (jour.ferme) {
      return json({
        error: bq.message_fermeture || `Cette boutique est fermée le ${JOURS_LONGS[jourLivraison]}`,
        code: "boutique_fermee",
      }, 409);
    }
    if (heure < jour.debut || heure > jour.fin) {
      return json({ error: `Livraison possible entre ${jour.debut} et ${jour.fin}`, code: "creneau_invalide" }, 400);
    }

    const mode = txt(raw.mode_livraison, 20);
    const modes = Array.isArray(bq.modes_livraison) ? bq.modes_livraison : [];
    if (mode !== "plateforme" || !modes.includes("plateforme")) {
      return json({ error: "Cette boutique n'accepte pas la livraison SN MARKET", code: "mode_livraison_invalide" }, 400);
    }

    if (!Array.isArray(raw.lignes) || raw.lignes.length < 1 || raw.lignes.length > MAX_LIGNES) {
      return json({ error: "Panier invalide", code: "panier_invalide" }, 400);
    }

    const parLigne = new Map<string, { offre_id?: string; variante_sku?: string; quantite: number; prix_attendu: number | null }>();
    for (const ligne of raw.lignes) {
      const quantite = entier(ligne?.quantite, 1, 100);
      if (quantite === null) return json({ error: "Ligne de panier invalide", code: "panier_invalide" }, 400);
      let cleLigne: string;
      let cible: { offre_id?: string; variante_sku?: string };
      const offreBrute = txt(ligne?.offre_id, 36);
      if (offreBrute) {
        const offreId = uuid(offreBrute);
        if (!offreId) return json({ error: "Ligne de panier invalide", code: "panier_invalide" }, 400);
        cleLigne = `o:${offreId}`;
        cible = { offre_id: offreId };
      } else {
        const sku = txt(ligne?.variante_sku, 120);
        if (!SKU.test(sku)) return json({ error: "Ligne de panier invalide", code: "panier_invalide" }, 400);
        cleLigne = `v:${sku}`;
        cible = { variante_sku: sku };
      }
      let prix: number | null = null;
      if (ligne?.prix_attendu !== undefined && ligne?.prix_attendu !== null) {
        prix = entier(ligne.prix_attendu, 1, 10_000_000);
        if (prix === null) return json({ error: "Prix invalide", code: "prix_invalide" }, 400);
      }
      const actuel = parLigne.get(cleLigne);
      if (actuel) {
        actuel.quantite += quantite;
        if (actuel.quantite > 100) return json({ error: "Quantité trop élevée", code: "quantite_invalide" }, 400);
        if (actuel.prix_attendu === null) actuel.prix_attendu = prix;
        else if (prix !== null && actuel.prix_attendu !== prix) {
          return json({ error: "Prix incohérent dans le panier", code: "prix_invalide" }, 400);
        }
      } else {
        parLigne.set(cleLigne, { ...cible, quantite, prix_attendu: prix });
      }
    }

    const lignes = [...parLigne.values()];

    let paiement: { mode: string; reference: string | null } | null = null;
    if (raw.paiement !== undefined && raw.paiement !== null) {
      if (typeof raw.paiement !== "object" || Array.isArray(raw.paiement)) {
        return json({ error: "Paiement invalide", code: "paiement_invalide" }, 400);
      }
      const modePaiement = txt(raw.paiement.mode, 30);
      if (!MODES_PAIEMENT.has(modePaiement)) {
        return json({ error: "Mode de paiement invalide", code: "paiement_invalide" }, 400);
      }
      if (modePaiement === "especes_livraison") {
        return json({ error: "Le paiement à la livraison sera disponible prochainement", code: "paiement_indisponible" }, 400);
      }
      const wave = modePaiement === "wave";
      const reference = wave ? normaliserReference(raw.paiement.reference) : txt(raw.paiement.reference, 40);
      if (wave && !reference) return json({ error: MESSAGE_REFERENCE, code: "paiement_invalide" }, 400);
      if (wave && sousCommandes.some((sc) => sc.paiement?.mode === "wave" && sc.paiement.reference === reference)) {
        return json({ error: "Chaque boutique est payée à part : donnez une référence Wave par boutique", code: "reference_utilisee" }, 409);
      }
      if (reference && !/^[A-Za-z0-9_-]{4,40}$/.test(reference)) {
        return json({ error: "Référence de paiement invalide", code: "paiement_invalide" }, 400);
      }
      paiement = { mode: modePaiement, reference: reference || null };
    }

    sousCommandes.push({
      boutique_id: boutiqueId,
      mode_livraison: "plateforme",
      frais_livraison_xof: 0,
      lignes,
      paiement,
    });
  }

  // Livraison SN MARKET : un seul frais pour toute la commande, quelle que soit
  // le nombre de boutiques. Il est porté par la première sous-commande.
  sousCommandes[0].frais_livraison_xof = fraisPlateforme;

  const offreIds = [...new Set(sousCommandes.flatMap((sc) =>
    sc.lignes.filter((l: { offre_id?: string }) => l.offre_id).map((l: { offre_id: string }) => l.offre_id)))];
  const skus = [...new Set(sousCommandes.flatMap((sc) =>
    sc.lignes.filter((l: { variante_sku?: string }) => l.variante_sku).map((l: { variante_sku: string }) => l.variante_sku)))];

  const [reqOffres, reqVariantes] = await Promise.all([
    offreIds.length
      ? db.from("offres_boutique").select("id,boutique_id,produit_id,couleur,taille,prix_xof,prix_promotionnel_xof,statut,est_disponible").in("id", offreIds)
      : Promise.resolve({ data: [], error: null }),
    skus.length
      ? db.from("product_variants").select("id,boutique_id,produit_id,sku,price_fcfa,promo_price_fcfa,stock,actif,est_disponible").in("sku", skus)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (reqOffres.error || reqVariantes.error) {
    console.error("Articles commande :", reqOffres.error?.message ?? reqVariantes.error?.message);
    return json({ error: "Erreur serveur" }, 500);
  }
  const parOffreDb = new Map((reqOffres.data ?? []).map((o) => [String(o.id).toLowerCase(), o]));
  const varianteDb = new Map((reqVariantes.data ?? []).map((v) => [`${String(v.boutique_id).toLowerCase()}:${String(v.sku)}`, v]));

  const produitIds = [...new Set((reqVariantes.data ?? []).map((v) => String(v.produit_id)))];
  const { data: produitsDb, error: eProduits } = produitIds.length
    ? await db.from("produits").select("id,actif,disponible").in("id", produitIds)
    : { data: [], error: null };
  if (eProduits) {
    console.error("Produits commande :", eProduits.message);
    return json({ error: "Erreur serveur" }, 500);
  }
  const parProduitDb = new Map((produitsDb ?? []).map((p) => [String(p.id), p]));

  // Un produit vendu par variantes ne se commande pas sur son offre de base : le mauvais stock baisserait.
  const bases = (reqOffres.data ?? []).filter(offreDeBase);
  let aVariantes = new Set<string>();
  if (bases.length) {
    const idsProduits = [...new Set(bases.map((o) => o.produit_id))];
    const idsBoutiques = [...new Set(bases.map((o) => o.boutique_id))];
    const [offresLiees, variantesLiees] = await Promise.all([
      db.from("offres_boutique").select("boutique_id,produit_id,couleur,taille,statut")
        .in("produit_id", idsProduits).in("boutique_id", idsBoutiques).eq("statut", "active"),
      db.from("product_variants").select("boutique_id,produit_id,options")
        .in("produit_id", idsProduits).in("boutique_id", idsBoutiques).eq("actif", true),
    ]);
    if (offresLiees.error || variantesLiees.error) {
      console.error("Variantes commande :", offresLiees.error?.message ?? variantesLiees.error?.message);
      return json({ error: "Erreur serveur" }, 500);
    }
    // Un produit simple du nouvel éditeur a une ligne interne sans option : le client n'a rien à choisir, sa commande passe.
    aVariantes = produitsAVariantes(offresLiees.data ?? [], (variantesLiees.data ?? []).filter((v) => Object.keys(v.options ?? {}).length > 0));
  }

  for (const sc of sousCommandes) {
    for (const ligne of sc.lignes) {
      if (ligne.offre_id) {
        const o = parOffreDb.get(ligne.offre_id);
        if (!o || String(o.boutique_id).toLowerCase() !== sc.boutique_id) {
          return json({ error: "Article inconnu dans cette boutique", code: "article_inconnu" }, 400);
        }
        if (o.statut !== "active" || o.est_disponible !== true) {
          return json({ error: "Un article n'est plus disponible", code: "indisponible" }, 409);
        }
        if (offreDeBase(o) && aVariantes.has(cleVente(o))) {
          return json({ error: "Un article se vend maintenant par variante. Choisissez sa couleur ou sa taille.", code: "variante_requise" }, 409);
        }
        const prixServeur = Number(o.prix_promotionnel_xof ?? o.prix_xof);
        if (!Number.isInteger(prixServeur) || prixServeur <= 0) {
          return json({ error: "Prix serveur invalide", code: "prix_invalide" }, 500);
        }
        if (ligne.prix_attendu === null) ligne.prix_attendu = prixServeur;
        else if (ligne.prix_attendu !== prixServeur) {
          return json({ error: "Les prix ont changé. Actualisez la page.", code: "prix_modifies" }, 409);
        }
      } else {
        const v = varianteDb.get(`${sc.boutique_id}:${ligne.variante_sku}`);
        if (!v) return json({ error: "Article inconnu dans cette boutique", code: "article_inconnu" }, 400);
        const prod = parProduitDb.get(String(v.produit_id));
        if (!prod || prod.actif !== true) {
          return json({ error: "Article inconnu dans cette boutique", code: "article_inconnu" }, 400);
        }
        if (v.actif !== true || v.est_disponible !== true || prod.disponible !== true) {
          return json({ error: "Un article n'est plus disponible", code: "indisponible" }, 409);
        }
        const prixServeur = Number(v.promo_price_fcfa ?? v.price_fcfa);
        if (!Number.isInteger(prixServeur) || prixServeur <= 0) {
          return json({ error: "Prix serveur invalide", code: "prix_invalide" }, 500);
        }
        if (ligne.prix_attendu === null) ligne.prix_attendu = prixServeur;
        else if (ligne.prix_attendu !== prixServeur) {
          return json({ error: "Les prix ont changé. Actualisez la page.", code: "prix_modifies" }, 409);
        }
      }
    }
  }

  let cle = txt(b.cle_idempotence, 100);
  if (cle) {
    if (!/^[A-Za-z0-9:_-]{8,100}$/.test(cle)) {
      return json({ error: "Clé d'idempotence invalide", code: "cle_invalide" }, 400);
    }
  } else {
    const id = txt(b.id, 40);
    cle = /^[A-Za-z0-9:_-]{8,40}$/.test(id)
      ? `cmd:${client.user_id}:${id}`
      : `cmd:${client.user_id}:${crypto.randomUUID()}`;
  }

  const payload = {
    client_user_id: client.user_id,
    client_nom: nom,
    client_telephone: tel,
    adresse_livraison: adresse,
    ville_livraison: ville || null,
    instructions_livraison: instructions || null,
    latitude: lat,
    longitude: lng,
    cle_idempotence: cle,
    sous_commandes: sousCommandes,
  };

  const { data, error } = await db.rpc("creer_commande_marketplace", { p: payload });
  if (error) {
    const msg = error.message ?? "";
    if (msg.includes("CLE_UTILISEE")) {
      return json({ error: "Cette commande a déjà été utilisée avec un autre compte", code: "cle_utilisee" }, 409);
    }
    if (msg.includes("BOUTIQUE_INDISPONIBLE")) {
      return json({ error: "Une boutique n'accepte plus de commande", code: "boutique_indisponible" }, 409);
    }
    if (msg.includes("BOUTIQUE_EN_DOUBLE")) {
      return json({ error: "Une seule sous-commande par boutique", code: "boutique_double" }, 400);
    }
    if (msg.includes("MODE_LIVRAISON_INVALIDE")) {
      return json({ error: "Mode de livraison invalide", code: "mode_livraison_invalide" }, 400);
    }
    if (msg.includes("FRAIS_INVALIDES")) {
      return json({ error: "Frais de livraison invalides", code: "frais_invalides" }, 400);
    }
    if (msg.includes("PANIER_VIDE")) {
      return json({ error: "Panier vide", code: "panier_invalide" }, 400);
    }
    if (msg.includes("QUANTITE_INVALIDE")) {
      return json({ error: "Quantité invalide", code: "quantite_invalide" }, 400);
    }
    if (msg.includes("OFFRE_INCONNUE") || msg.includes("VARIANTE_INCONNUE")) {
      return json({ error: "Article inconnu", code: "article_inconnu" }, 400);
    }
    if (msg.includes("LIGNE_INVALIDE")) {
      return json({ error: "Ligne de panier invalide", code: "panier_invalide" }, 400);
    }
    if (msg.includes("INDISPONIBLE")) {
      return json({ error: "Un article n'est plus disponible", code: "indisponible" }, 409);
    }
    if (msg.includes("PRIX_MODIFIES")) {
      return json({ error: "Les prix ont changé. Actualisez la page.", code: "prix_modifies" }, 409);
    }
    if (msg.includes("STOCK_INSUFFISANT")) {
      return json({ error: "Stock insuffisant pour un article", code: "stock_insuffisant" }, 409);
    }
    if (error.code === "23505" && msg.includes("provider_reference")) {
      return json({ error: MESSAGE_DOUBLON, code: "reference_utilisee" }, 409);
    }
    if (error.code === "23505") {
      return json({ error: "Cette commande ou ce paiement existe déjà", code: "conflit" }, 409);
    }
    if (error.code === "23503") {
      return json({ error: "Compte client ou boutique invalide", code: "reference_invalide" }, 400);
    }
    console.error("Création commande marketplace :", msg);
    return json({ error: "Erreur serveur" }, 500);
  }

  const resultat = (data ?? {}) as Record<string, unknown>;
  const { error: eCreneau } = await db.from("commandes_principales")
    .update({ date_livraison: dateLivraison || null, heure_livraison: heure })
    .eq("cle_idempotence", cle);
  if (eCreneau) console.error("Enregistrement jour/heure livraison :", eCreneau.message);

  if (resultat.deja !== true) {
    // deno-lint-ignore no-explicit-any
    const sous = Array.isArray(resultat.sous_commandes) ? resultat.sous_commandes as any[] : [];
    for (const sc of sous) {
      const { error: eJournal } = await db.from("journal").insert({
        acteur_id: client.user_id,
        acteur_nom: nom,
        acteur_role: "client",
        action: "commande.creee",
        ressource: "sous_commande",
        ressource_id: sc.reference ?? null,
        avant: null,
        apres: {
          commande_principale: resultat.reference,
          boutique_id: sc.boutique_id ?? null,
          total: sc.total ?? null,
          date_livraison: dateLivraison || null,
          heure,
        },
        boutique_id: sc.boutique_id ?? null,
        organisation_id: await organisationDeBoutique(db, sc.boutique_id),
      });
      if (eJournal) console.error("Journal commande :", eJournal.message);
      const paiement = sousCommandes.find((x) => x.boutique_id === sc.boutique_id)?.paiement;
      if (paiement?.mode === "wave") {
        await journaliserDeclaration(db, {
          acteurId: client.user_id, acteurNom: nom, boutiqueId: sc.boutique_id ?? null, ressource: "sous_commande",
          ressourceId: sc.reference, reference: paiement.reference, montant: sc.total,
        });
      }
    }
  }
  return json({
    ok: true,
    deja: resultat.deja === true,
    reference: resultat.reference,
    total: resultat.total,
    sous_commandes: resultat.sous_commandes ?? [],
    cle_idempotence: cle,
    date_livraison: dateLivraison || null,
    heure,
  }, resultat.deja === true ? 200 : 201);
});
