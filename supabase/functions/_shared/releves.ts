// Message WhatsApp d'un relevé de commission (texte brut, prêt à copier).
const fcfa = (n: number) => `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} FCFA`;
const dateFr = (iso: string) => { const [a, m, j] = iso.slice(0, 10).split("-"); return `${j}/${m}/${a}`; };

export function messageReleve(
  r: { reference: string; jusqu_au: string; nb_commandes: number; base_xof: number; montant_xof: number; echeance: string | null },
  boutique: string,
  lignes: { reference: string; base_xof: number; taux: number | string; commission_xof: number }[],
  destination: string,
): string {
  const detail = lignes.map((l) => `- ${l.reference} : ${fcfa(l.base_xof)} x ${Number(l.taux)} % = ${fcfa(l.commission_xof)}`).join("\n");
  return [
    `Bonjour ${boutique},`,
    ``,
    `Voici votre relevé de commission SN MARKET (${r.reference}).`,
    `Commandes livrées jusqu'au ${dateFr(r.jusqu_au)} : ${r.nb_commandes}`,
    `Ventes concernées : ${fcfa(r.base_xof)}`,
    `Commission à régler : ${fcfa(r.montant_xof)}`,
    r.echeance ? `Échéance : ${dateFr(r.echeance)}` : "",
    `Paiement : ${destination || "Wave ou Orange Money, coordonnées communiquées par SN MARKET"}`,
    `Merci d'indiquer la référence ${r.reference} et de nous envoyer la preuve de paiement.`,
    ``,
    `Détail :`,
    detail,
    ``,
    `Merci pour votre confiance. L'équipe SN MARKET`,
  ].filter((x, i, a) => !(x === "" && a[i - 1] === "")).join("\n");
}
