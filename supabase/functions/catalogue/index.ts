// GET /catalogue : produits, packs et frais de livraison (public, lecture seule).
import { json, preflight } from "../_shared/auth.ts";
import { boutiqueOuverte, getDb, lireParametres, messageFermeture } from "../_shared/db.ts";

const heure = (d: Date) => d.toISOString().slice(11, 16);

// deno-lint-ignore no-explicit-any
const estOuverte = (b: any, maintenant = new Date()) => {
  if (b.statut !== "active" || !b.accepte_commandes || !b.ouverte) return false;
  const jours = Array.isArray(b.jours_fermes) ? b.jours_fermes : [];
  if (jours.includes(maintenant.getUTCDay())) return false;
  const h = heure(maintenant);
  return h >= String(b.horaire_debut ?? "00:00") && h <= String(b.horaire_fin ?? "23:59");
};

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);

  const db = getDb();
  const [produits, boutiques, offres] = await Promise.all([
    db.from("produits").select("*").eq("actif", true).order("sort", { ascending: true }),
    db.from("boutiques")
      .select("id,slug,nom_public,logo_path,categories,quartier,whatsapp,wave_link,om_numero,statut,est_boutique_proprietaire,accepte_commandes,ouverte,message_fermeture,horaire_debut,horaire_fin,jours_fermes,modes_livraison,frais_zone_a,frais_zone_b,ordre")
      .eq("statut", "active").order("ordre", { ascending: true }),
    db.from("offres_boutique")
      .select("id,boutique_id,produit_id,prix_xof,prix_promotionnel_xof,gestion_stock,stock_disponible,est_disponible,statut")
      .eq("statut", "active"),
  ]);

  const erreur = produits.error ?? boutiques.error ?? offres.error;
  if (erreur) {
    console.error("Catalogue :", erreur.message);
    return json({ error: "Erreur serveur" }, 500);
  }

  const par = await lireParametres(db);
  const frais = { A: par.frais_zone_a, B: par.frais_zone_b };
  const boutique = {
    ouvert_maintenant: boutiqueOuverte(par), message: boutiqueOuverte(par) ? "" : messageFermeture(par),
    debut: par.horaire_debut, fin: par.horaire_fin, jours_fermes: par.jours_fermes,
  };

  // deno-lint-ignore no-explicit-any
  const offresParProduit = new Map<string, any[]>();
  // deno-lint-ignore no-explicit-any
  const toutesParProduit = new Map<string, any[]>();
  for (const o of offres.data ?? []) {
    const offre = {
      boutique_id: o.boutique_id,
      offre_id: o.id,
      prix: Number(o.prix_promotionnel_xof ?? o.prix_xof),
      prix_xof: o.prix_xof,
      prix_promotionnel_xof: o.prix_promotionnel_xof,
      gestion_stock: o.gestion_stock,
      stock_disponible: o.stock_disponible,
      est_disponible: o.est_disponible,
      statut: o.statut,
    };
    const toutes = toutesParProduit.get(o.produit_id) ?? [];
    toutes.push(offre);
    toutesParProduit.set(o.produit_id, toutes);

    if (o.est_disponible !== true) continue;
    if (o.gestion_stock === true && Number(o.stock_disponible ?? 0) <= 0) continue;
    const liste = offresParProduit.get(o.produit_id) ?? [];
    liste.push(offre);
    offresParProduit.set(o.produit_id, liste);
  }

  // deno-lint-ignore no-explicit-any
  return json({
    frais,
    boutique,
    boutiques: (boutiques.data ?? []).map((b: any) => ({
      id: b.id,
      slug: b.slug,
      nom_public: b.nom_public,
      logo_path: b.logo_path,
      categories: Array.isArray(b.categories) ? b.categories : [],
      quartier: b.quartier,
      whatsapp: b.whatsapp,
      wave_link: b.wave_link,
      om_numero: b.om_numero,
      statut: b.statut,
      est_boutique_proprietaire: b.est_boutique_proprietaire,
      accepte_commandes: b.accepte_commandes,
      ouverte: b.ouverte,
      ouvert_maintenant: estOuverte(b),
      message_fermeture: b.message_fermeture,
      horaire_debut: b.horaire_debut,
      horaire_fin: b.horaire_fin,
      jours_fermes: b.jours_fermes,
      modes_livraison: b.modes_livraison,
      frais: { A: b.frais_zone_a, B: b.frais_zone_b },
    })),
    produits: (produits.data ?? []).map((p: any) => {
      const liste = offresParProduit.get(p.id) ?? [];
      return {
        id: p.id, name: p.name, price: p.price, category: p.category, img: p.img,
        kind: p.kind, contenu: p.contenu, disponible: p.disponible,
        offre_id: liste[0]?.offre_id ?? null,
        boutique_id: liste[0]?.boutique_id ?? null,
        offres: liste,
        offres_toutes: toutesParProduit.get(p.id) ?? [],
      };
    }),
  });
});
