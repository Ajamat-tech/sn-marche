// GET /partenaire-clients?organisation_id=&boutique_id=&q=&page=&limite= : clients des commandes de la portée, téléphone masqué.
// GET /partenaire-clients?client=<référence d'une de ses commandes> : fiche du client et ses commandes dans la portée.
// Aucune table de fiches client : un client est le regroupement des commandes portant le même téléphone.
import { json } from "../_shared/auth.ts";
import { decouper, lecturePartenaire, lirePage, lireParIds, lireTout, nombre, pagination, parametreInvalide, plusRecent, Refus, texte } from "../_shared/partenaire.ts";
import { statutAffiche } from "../_shared/statuts.ts";

type Commande = {
  reference: string; date: string; boutique_id: string; statut: string; montant_xof: number;
  nom: string | null; telephone: string | null; adresse: string | null; ville: string | null; instructions: string | null;
};

/** Numéro comparable : chiffres seuls, sans l'indicatif du Sénégal. */
function numero(v: unknown): string {
  const d = String(v ?? "").replace(/\D/g, "").replace(/^00/, "");
  return d.length === 12 && d.startsWith("221") ? d.slice(3) : d;
}
const masquer = (tel: string): string | null => tel.length >= 6 ? tel.slice(0, 2) + "*".repeat(tel.length - 4) + tel.slice(-2) : null;
const simplifier = (v: string): string => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// Un numéro absent ou trop court ne prouve pas qu'il s'agit de la même personne : chaque commande reste seule.
const cle = (c: Commande): string => { const n = numero(c.telephone); return n.length >= 8 ? n : "commande:" + c.reference; };

Deno.serve(lecturePartenaire({ permission: "partenaire.clients.voir", module: "module.clients" }, async (c) => {
  const { db, boutiqueIds } = c;
  const page = lirePage(c.params);
  const q = (c.params.get("q") ?? "").trim();
  if (q.length > 60) throw parametreInvalide("q");
  const reference = c.params.get("client");
  if (reference && !/^[A-Za-z0-9-]{3,40}$/.test(reference)) throw parametreInvalide("client");

  const [scs, historiques] = boutiqueIds.length
    ? await Promise.all([
      lireTout(() => db.from("sous_commandes").select("id,reference,commande_principale_id,boutique_id,statut,montant_produits_xof,created_at")
        .in("boutique_id", boutiqueIds).order("id")),
      lireTout(() => db.from("commandes").select("id,boutique_id,nom,tel,adresse,statut,sous_total,created_at").in("boutique_id", boutiqueIds).order("id")),
    ])
    : [[], []];
  const parents = new Map((await lireParIds(scs.map((s) => s.commande_principale_id), (ids) => db.from("commandes_principales")
    .select("id,client_nom,client_telephone,adresse_livraison,ville_livraison,instructions_livraison").in("id", ids).order("id"))).map((p) => [p.id, p]));

  const commandes: Commande[] = [
    ...scs.map((s) => {
      const p = parents.get(s.commande_principale_id);
      return {
        reference: s.reference, date: s.created_at, boutique_id: s.boutique_id, statut: statutAffiche(String(s.statut)), montant_xof: nombre(s.montant_produits_xof),
        nom: texte(p?.client_nom), telephone: texte(p?.client_telephone), adresse: texte(p?.adresse_livraison), ville: texte(p?.ville_livraison), instructions: texte(p?.instructions_livraison),
      };
    }),
    ...historiques.map((h) => ({
      reference: h.id, date: h.created_at, boutique_id: h.boutique_id, statut: String(h.statut), montant_xof: nombre(h.sous_total),
      nom: texte(h.nom), telephone: texte(h.tel), adresse: texte(h.adresse), ville: null, instructions: null,
    })),
  ].sort((a, b) => plusRecent(a.date, b.date) || a.reference.localeCompare(b.reference));

  const groupes = new Map<string, Commande[]>();
  for (const x of commandes) {
    const g = groupes.get(cle(x));
    if (g) g.push(x); else groupes.set(cle(x), [x]);
  }
  // Commandes déjà triées : la première est la plus récente et donne le nom et les coordonnées.
  const resumer = (g: Commande[]) => ({
    reference: g[0].reference, nom: g[0].nom, nb_commandes: g.length, derniere_commande: g[0].date,
    nb_livrees: g.filter((x) => x.statut === "livree").length,
    achats_xof: g.reduce((n, x) => n + (x.statut === "livree" ? x.montant_xof : 0), 0),
  });

  if (reference) {
    const trouvee = commandes.find((x) => x.reference === reference);
    if (!trouvee) throw new Refus(json({ error: "Client introuvable", code: "client_introuvable" }, 404));
    const g = groupes.get(cle(trouvee))!;
    return {
      client: { ...resumer(g), telephone: g[0].telephone, adresse: g[0].adresse, ville: g[0].ville, instructions: g[0].instructions },
      pagination: pagination(page, g.length),
      commandes: decouper(g, page).map((x) => ({
        reference: x.reference, date: x.date, boutique_id: x.boutique_id, boutique: c.nomBoutique(x.boutique_id), statut: x.statut, montant_xof: x.montant_xof,
      })),
    };
  }

  const parTelephone = /^[\d\s+().-]+$/.test(q);
  const cherche = parTelephone ? numero(q) : simplifier(q);
  const liste = [...groupes.values()].filter((g) => !q || (cherche !== "" && g.some((x) =>
    (parTelephone ? numero(x.telephone) : simplifier(x.nom ?? "")).includes(cherche))));
  return {
    resume: { nb_clients: groupes.size, nb_fideles: [...groupes.values()].filter((g) => g.length > 1).length },
    pagination: pagination(page, liste.length),
    clients: decouper(liste, page).map((g) => ({ ...resumer(g), telephone_masque: masquer(numero(g[0].telephone)) })),
  };
}));
