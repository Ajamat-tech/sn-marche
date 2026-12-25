// GET /partenaire-assistance?organisation_id= : moyens de joindre SN Market.
// Aucune table de demandes d'assistance : rien n'est suivi en ligne (suivi_disponible = false).
import { fusionner } from "../_shared/contenu.ts";
import { lecturePartenaire, lire, texte } from "../_shared/partenaire.ts";

Deno.serve(lecturePartenaire({ permission: "partenaire.assistance.voir", module: "module.assistance" }, async (c) => {
  const { contact } = fusionner(await lire(c.db.from("contenu_site").select("cle,valeur").eq("cle", "contact")));
  return {
    suivi_disponible: false,
    contact: { whatsapp: texte(contact.whatsapp_partenaires), telephone: texte(contact.telephone), email: texte(contact.email) },
  };
}));
