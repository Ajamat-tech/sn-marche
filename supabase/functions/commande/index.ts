// POST /commande : enregistre une commande. Prix, stock et frais sont vérifiés côté serveur.
import { clientIp, json, preflight } from "../_shared/auth.ts";
import { journaliserDeclaration, MESSAGE_DOUBLON, MESSAGE_REFERENCE, normaliserReference, referenceUtilisee } from "../_shared/paiement-wave.ts";
import { boutiqueOuverte, boutiqueParDefaut, getDb, lireParametres, messageFermeture } from "../_shared/db.ts";

const MAX_COMMANDES_PAR_IP = 10; // par fenêtre de 10 minutes
const ZONE_B_LAT_MAX = 14.72;    // règle métier à valider (identique à main.js)

const txt = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const entier = (v: unknown, min: number, max: number): number | null =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : null;
const coord = (v: unknown, lim: number): number | null => {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= lim ? n : null;
};

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }

  const nom = txt(b.nom, 100), tel = txt(b.tel, 20), adresse = txt(b.adresse, 300), heure = txt(b.heure, 10);
  const dateLivraison = txt(b.date_livraison ?? b.dateLivraison, 10);
  if (!nom || !adresse || !/^[0-9+\s().-]{7,20}$/.test(tel) || !/^\d{2}:\d{2}$/.test(heure)) {
    return json({ error: "Informations client invalides" }, 400);
  }
  if (dateLivraison) {
    const d = new Date(`${dateLivraison}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateLivraison) || Number.isNaN(d.getTime()) ||
        d.toISOString().slice(0, 10) !== dateLivraison || dateLivraison < new Date().toISOString().slice(0, 10)) {
      return json({ error: "Jour de livraison invalide" }, 400);
    }
  }
  if (!Array.isArray(b.panier) || b.panier.length < 1 || b.panier.length > 50) {
    return json({ error: "Panier invalide" }, 400);
  }

  const db = getDb();
  const par = await lireParametres(db);
  if (!boutiqueOuverte(par)) return json({ error: messageFermeture(par), code: "boutique_fermee" }, 409);
  if (heure < par.horaire_debut || heure > par.horaire_fin) {
    return json({ error: `Livraison possible entre ${par.horaire_debut} et ${par.horaire_fin}`, code: "creneau_invalide" }, 400);
  }
  const { data: catalogue } = await db.from("produits").select("*").eq("actif", true).is("boutique_proprietaire_id", null);
  // deno-lint-ignore no-explicit-any
  const parNom = new Map((catalogue ?? []).map((p: any) => [p.name, p]));

  // Une offre active de la boutique principale doit être disponible. Si aucune offre n'existe
  // encore (base historique), on conserve le comportement legacy base sur `produits.disponible`.
  const boutiqueId = await boutiqueParDefaut(db);
  // deno-lint-ignore no-explicit-any
  const offresParProduit = new Map<string, any[]>();
  if (boutiqueId) {
    const { data: offres } = await db.from("offres_boutique")
      .select("produit_id,est_disponible,gestion_stock,stock_disponible,statut")
      .eq("boutique_id", boutiqueId).eq("statut", "active");
    // deno-lint-ignore no-explicit-any
    for (const o of (offres ?? []) as any[]) {
      const liste = offresParProduit.get(o.produit_id) ?? [];
      liste.push(o); offresParProduit.set(o.produit_id, liste);
    }
  }

  const panier: { name: string; price: number; quantity: number }[] = [];
  const indisponibles: string[] = [];
  let prixChanges = false;
  for (const it of b.panier) {
    const name = txt(it?.name, 80), quantity = entier(it?.quantity, 1, 100);
    // deno-lint-ignore no-explicit-any
    const p: any = parNom.get(name);
    if (!name || quantity === null || !p) return json({ error: `Article inconnu : ${name || "?"}`, code: "article_inconnu" }, 400);
    const listeOffres = offresParProduit.get(p.id) ?? [];
    const offreDisponible = listeOffres.length === 0
      || listeOffres.some((o) => o.est_disponible === true
        && (o.gestion_stock !== true || Number(o.stock_disponible ?? 0) > 0));
    if (!p.disponible || !offreDisponible) indisponibles.push(name);
    if (it?.price !== p.price) prixChanges = true;
    panier.push({ name, price: p.price, quantity }); // le prix vient TOUJOURS de la base
  }
  if (indisponibles.length) return json({ error: `Indisponible : ${indisponibles.join(", ")}`, code: "indisponible", articles: indisponibles }, 409);
  if (prixChanges) return json({ error: "Les prix ont changé. Actualisez la page.", code: "prix_modifies" }, 409);

  // Paiement déclaré par le client (informatif : le vendeur le vérifie dans son application Wave)
  let paiementMode: string | null = null, paiementRef: string | null = null;
  if (b.paiement !== undefined && b.paiement !== null) {
    paiementRef = normaliserReference(b.paiement.ref);
    if (b.paiement.mode !== "wave" || !paiementRef) return json({ error: MESSAGE_REFERENCE, code: "paiement_invalide" }, 400);
    paiementMode = "wave";
  }
  // Zone calculée côté serveur depuis la position (même règle que le site : latitude < 14.72 = zone B,
  // sans position = zone A). Le tarif envoyé par le client doit correspondre, sinon refus.
  const lat = coord(b.lat, 90);
  const fraisLivraison = lat !== null && lat < ZONE_B_LAT_MAX ? par.frais_zone_b : par.frais_zone_a;
  if (entier(b.fraisLivraison, 0, 100_000) !== fraisLivraison) {
    return json({ error: "Frais de livraison modifiés. Actualisez la page.", code: "frais_modifies" }, 409);
  }

  const sousTotal = panier.reduce((s, p) => s + p.price * p.quantity, 0);
  const total = sousTotal + fraisLivraison;

  const ip = clientIp(req);
  const depuis = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count } = await db.from("commandes").select("id", { count: "exact", head: true }).eq("ip", ip).gte("created_at", depuis);
  if ((count ?? 0) >= MAX_COMMANDES_PAR_IP) return json({ error: "Trop de commandes, réessayez plus tard" }, 429);

  const id = /^CMD-[A-Z0-9]{4,14}$/.test(String(b.id ?? ""))
    ? String(b.id)
    : "CMD-" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();

  if (paiementRef && await referenceUtilisee(db, paiementRef, boutiqueId, { commande: id })) {
    return json({ error: MESSAGE_DOUBLON, code: "reference_utilisee" }, 409);
  }

  const { error } = await db.from("commandes").insert({
    id, nom, tel, adresse, heure, date_livraison: dateLivraison || null, boutique_id: boutiqueId,
    lat, lng: coord(b.lng, 180),
    panier, sous_total: sousTotal, frais_livraison: fraisLivraison, total, ip,
    paiement_mode: paiementMode, paiement_ref: paiementRef,
  });
  if (error) {
    // Même numéro renvoyé (nouvel essai du client) : accusé de réception, sans doublon.
    if (error.code === "23505") return json({ id, total, deja: true }, 200);
    console.error("Insertion commande :", error.message);
    return json({ error: "Erreur serveur" }, 500);
  }
  if (paiementRef) {
    await journaliserDeclaration(db, { acteurId: "client", acteurNom: nom, boutiqueId, ressource: "commande", ressourceId: id, reference: paiementRef, montant: total });
  }
  return json({ id, total }, 201);
});
