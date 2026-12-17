process.env.MAINJS = process.argv[2];
const { server, mock } = await import("./server.ts");
await new Promise<void>((r) => server.listen(9002, r));
const B = "http://localhost:9002/functions/v1/";
const call = async (n: string, method = "GET", body?: any, token?: string, ip = "2.2.2.2") => {
  const r = await fetch(B + n, { method, headers: { "content-type": "application/json", "x-forwarded-for": ip, ...(token ? { authorization: "Bearer " + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, b: await r.json().catch(() => null) as any };
};
let fails = 0;
const ck = (name: string, cond: boolean, info = "") => { if (!cond) fails++; console.log(cond ? "OK  " : "FAIL", name, info); };

const BOUTIQUE = mock.tables.boutiques[0].id;
const CLIENT = crypto.randomUUID();
const offre = mock.tables.offres_boutique.find((o: any) => o.produit_id === "oignons");
mock.tables.profils.push({ user_id: CLIENT, actif: true, type_compte: "client", nom_complet: "Awa Diop", telephone: "781234567" });
const token = "client:" + CLIENT;
const base = {
  adresse: "Sicap Liberté 6", ville: "Dakar", instructions: "Appeler avant", heure: "18:30",
  lat: 14.75, lng: -17.45, cle_idempotence: "cmd:test:marketplace-0001",
  sous_commandes: [{ boutique_id: BOUTIQUE, mode_livraison: "plateforme", lignes: [{ offre_id: offre.id, quantite: 2, prix_attendu: offre.prix_xof }], paiement: { mode: "wave", reference: "WAVE-TEST-0001" } }],
};

let r = await call("commande-marketplace", "POST", base, token);
ck("marketplace : commande créée", r.s === 201 && r.b.ok === true && /^MC-/.test(r.b.reference) && r.b.total === 1800, JSON.stringify(r.b));
const mcRef = r.b.reference;
const smcRef = r.b.sous_commandes?.[0]?.reference;
const sc = mock.tables.sous_commandes.find((s: any) => s.reference === smcRef);
const paiement = mock.tables.paiements.find((p: any) => p.sous_commande_id === sc?.id);
ck("marketplace : sous-commande et paiement créés", !!sc && sc.statut === "nouvelle" && !!paiement && paiement.statut === "initie");
ck("marketplace : stock réservé", mock.tables.offres_boutique.find((o: any) => o.id === offre.id).stock_disponible === 98);
ck("marketplace : événement de création", mock.tables.sous_commande_evenements.some((e: any) => e.sous_commande_id === sc.id && e.evenement === "creation"));
const commission = mock.tables.commissions.find((c: any) => c.sous_commande_id === sc.id);
ck("marketplace : commission calculée",
  !!commission && commission.statut === "a_regler" &&
  commission.montant_commission_xof === Math.round(sc.base_commission_xof * sc.commission_pct_snapshot / 100),
  JSON.stringify(commission));
ck("marketplace : création journalisée avec boutique",
  mock.tables.journal.some((j: any) => j.action === "commande.creee" && j.ressource_id === smcRef && j.boutique_id === BOUTIQUE));

r = await call("client-compte?commandes=1", "GET", undefined, token);
ck("client-compte : historique", r.s === 200 && r.b.commandes?.length === 1 && r.b.commandes[0].reference === mcRef && r.b.commandes[0].sous_commandes?.[0]?.reference === smcRef && r.b.commandes[0].sous_commandes[0].articles[0].nom === "Oignons", JSON.stringify(r.b));

const AUTRE = crypto.randomUUID();
mock.tables.profils.push({ user_id: AUTRE, actif: true, type_compte: "client", nom_complet: "Autre Client", telephone: "771112233" });
r = await call("client-compte?commandes=1", "GET", undefined, "client:" + AUTRE);
ck("client-compte : historique isolé", r.s === 200 && r.b.commandes?.length === 0);
r = await call("client-compte?commandes=1", "GET");
ck("client-compte : authentification requise", r.s === 401);

r = await call("client-commandes", "GET", undefined, token);
ck("client-commandes : historique du client", r.s === 200 && r.b.commandes?.length === 1 && r.b.commandes[0].reference === mcRef && r.b.commandes[0].sous_commandes?.[0]?.reference === smcRef);
r = await call("client-commandes", "GET", undefined, "client:" + AUTRE);
ck("client-commandes : historique isolé", r.s === 200 && r.b.commandes?.length === 0);
r = await call("client-commandes", "GET");
ck("client-commandes : authentification requise", r.s === 401);
r = await call("client-commandes", "POST", {}, token);
ck("client-commandes : méthode refusée", r.s === 405);

r = await call("client-compte", "POST", { action: "adresse_enregistrer", libelle: "Maison", adresse: "Sicap Liberté 6", ville: "Dakar", principale: true }, token);
ck("client-compte : adresse ajoutée", r.s === 201 && !!r.b.id);
const adresseId = r.b.id;
r = await call("client-compte", "GET", undefined, token);
ck("client-compte : adresse listée", r.s === 200 && r.b.adresses?.some((a: any) => a.id === adresseId && a.principale === true));
r = await call("client-compte", "POST", { action: "adresse_supprimer", id: adresseId }, token);
ck("client-compte : adresse supprimée", r.s === 200 && r.b.ok === true);
r = await call("client-compte", "GET", undefined, token);
ck("client-compte : adresse absente", r.s === 200 && !r.b.adresses?.some((a: any) => a.id === adresseId));

const journalAvantRejeu = mock.tables.journal.filter((j: any) => j.action === "commande.creee").length;
r = await call("commande-marketplace", "POST", base, token);
ck("marketplace : idempotence", r.s === 200 && r.b.deja === true && r.b.reference === mcRef);
ck("marketplace : rejeu sans nouvelle journalisation", mock.tables.journal.filter((j: any) => j.action === "commande.creee").length === journalAvantRejeu);

r = await call("commande-marketplace", "POST", { ...base, cle_idempotence: "cmd:test:marketplace-0002", sous_commandes: [{ ...base.sous_commandes[0], lignes: [{ offre_id: offre.id, quantite: 1, prix_attendu: 1 }] }] }, token);
ck("marketplace : prix falsifié refusé", r.s === 409 && r.b.code === "prix_modifies");

r = await call("commande-marketplace", "POST", { ...base, cle_idempotence: "cmd:test:marketplace-0003", sous_commandes: [{ ...base.sous_commandes[0], lignes: [{ offre_id: crypto.randomUUID(), quantite: 1 }] }] }, token);
ck("marketplace : offre inconnue refusée", r.s === 400 && r.b.code === "article_inconnu");

offre.est_disponible = false;
r = await call("commande-marketplace", "POST", { ...base, cle_idempotence: "cmd:test:marketplace-0004" }, token);
ck("marketplace : offre indisponible refusée", r.s === 409 && r.b.code === "indisponible");
offre.est_disponible = true;

r = await call("commande-marketplace", "POST", base);
ck("marketplace : authentification requise", r.s === 401 && r.b.code === "connexion_requise");

const v = await call("vendeur-login", "POST", { pin: "4321" });
const V = v.b.token;
ck("marketplace : staff connecté", v.s === 200 && !!V);

r = await call("vendeur-statut", "POST", { id: smcRef, statut: "preparation" }, V);
ck("marketplace : transition bloquée avant vérification", r.s === 409 && r.b.code === "paiement_non_verifie");

r = await call("paiement-verifier", "POST", { paiement_id: paiement.id, statut: "echec" }, V);
ck("paiement : rejet sans motif refusé", r.s === 400 && r.b.code === "motif_requis");
r = await call("paiement-verifier", "POST", { paiement_id: paiement.id, statut: "confirme" }, V);
ck("paiement : confirmation staff", r.s === 200 && r.b.statut === "confirme");
ck("paiement : sous-commande confirmée", sc.paiement_statut === "confirme" && paiement.statut === "confirme");

r = await call("vendeur-statut", "POST", { id: smcRef, statut: "preparation" }, V);
ck("marketplace : transition après paiement confirmé", r.s === 200 && sc.statut === "preparation");

r = await call("suivi?id=" + encodeURIComponent(smcRef) + "&tel=4567");
ck("suivi marketplace : sous-commande", r.s === 200 && r.b.statut === "preparation" && r.b.articles[0].name === "Oignons" && !("nom" in r.b));
r = await call("suivi?id=" + encodeURIComponent(mcRef) + "&tel=4567");
ck("suivi marketplace : commande principale", r.s === 200 && r.b.statut === "preparation" && r.b.articles.length === 1);

r = await call("vendeur-commandes?limit=50", "GET", undefined, V);
const ligne = r.b.find((c: any) => c.id === smcRef);
ck("vendeur-commandes : marketplace fusionnée", r.s === 200 && !!ligne && ligne.source === "marketplace" && ligne.paiement?.statut === "confirme");

const base2 = { ...base, cle_idempotence: "cmd:test:marketplace-0005", sous_commandes: [{ ...base.sous_commandes[0], paiement: { mode: "wave", reference: "WAVE-TEST-0002" } }] };
r = await call("commande-marketplace", "POST", base2, token);
const sc2 = mock.tables.sous_commandes.find((s: any) => s.reference === r.b.sous_commandes[0].reference);
const p2 = mock.tables.paiements.find((p: any) => p.sous_commande_id === sc2.id);
r = await call("paiement-verifier", "POST", { paiement_id: p2.id, statut: "echec", motif: "Référence introuvable" }, V);
ck("paiement : rejet avec motif", r.s === 200 && p2.statut === "echec" && sc2.paiement_statut === "echec");
r = await call("vendeur-statut", "POST", { id: sc2.reference, statut: "preparation" }, V);
ck("marketplace : transition bloquée après rejet", r.s === 409 && r.b.code === "paiement_non_verifie");
const a = await call("admin-login", "POST", { pin: "654321" });
r = await call("vendeur-statut", "POST", { id: sc2.reference, statut: "preparation" }, a.b.token);
ck("marketplace : admin peut avancer malgré rejet", r.s === 200 && sc2.statut === "preparation");
r = await call("paiement-verifier", "POST", { paiement_id: p2.id, statut: "confirme" }, a.b.token);
ck("paiement : réouverture admin", r.s === 200 && p2.statut === "confirme");

r = await call("admin-boutiques", "GET");
ck("boutiques : authentification admin requise", r.s === 401);
r = await call("boutique-image", "POST", { boutique_id: mock.tables.boutiques[0].id, type: "logo", data: "x" });
ck("images boutique : authentification admin requise", r.s === 401);

r = await call("admin-boutiques", "GET", undefined, a.b.token);
ck("boutiques : liste avec activité", r.s === 200 && r.b.length === 1 && r.b[0].slug === "maison-casa" && r.b[0].activite === "Alimentaire");

const nouvelleBoutique = {
  nom_public: "Tech Plus", slug: "tech-plus", activite: "Téléphonie", statut: "active", forcer: true,
  plan_code: "business", modes_livraison: ["livraison", "retrait"], frais_zone_a: 1500, frais_zone_b: 2000,
  whatsapp: "221770000000", om_numero: "770000001",
  horaire_debut: "08:00", horaire_fin: "21:00", jours_fermes: [],
};
r = await call("admin-boutiques", "POST", nouvelleBoutique, a.b.token);
ck("boutiques : création", r.s === 201 && !!r.b.id && r.b.slug === "tech-plus", JSON.stringify(r.b));
const boutiqueId = r.b.id;
ck("boutiques : organisation et fiche créées", mock.tables.organisations.length === 2 && mock.tables.boutiques.length === 2 && mock.tables.organisations.some((o: any) => o.metadata?.activite === "Téléphonie"));
const boutiqueTech = mock.tables.boutiques.find((b: any) => b.id === boutiqueId);
ck("boutiques : modes livraison/retrait normalisés", JSON.stringify(boutiqueTech?.modes_livraison) === '["plateforme","boutique"]');
ck("boutiques : horaires enregistrés", boutiqueTech?.horaire_debut === "08:00" && boutiqueTech?.horaire_fin === "21:00");
r = await call("boutique-image", "POST", { boutique_id: boutiqueId, type: "logo", data: "x" }, a.b.token);
ck("images boutique : image invalide refusée", r.s === 400);
r = await call("boutique-image", "POST", { boutique_id: boutiqueId, type: "inconnu", data: "x" }, a.b.token);
ck("images boutique : type inconnu refusé", r.s === 400);
const fauxPng = Buffer.alloc(300);
fauxPng.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
r = await call("boutique-image", "POST", { boutique_id: boutiqueId, type: "logo", data: fauxPng.toString("base64") }, a.b.token);
ck("images boutique : logo enregistré", r.s === 201 && /\/boutiques-images\/tech-plus\/logo-/.test(r.b.url || "") && boutiqueTech?.logo_path === r.b.url, JSON.stringify(r.b));
boutiqueTech.banniere_path = "https://exemple.test/banniere.webp";

r = await call("admin-boutiques", "POST", { id: boutiqueId, horaire_debut: "22:00", horaire_fin: "08:00" }, a.b.token);
ck("boutiques : horaires inversés refusés", r.s === 400);
r = await call("admin-boutiques", "POST", { id: boutiqueId, jours_fermes: [0, 7] }, a.b.token);
ck("boutiques : jour de fermeture invalide refusé", r.s === 400);
r = await call("admin-boutiques", "POST", { id: boutiqueId, horaire_debut: "09:00", horaire_fin: "20:00", jours_fermes: [0, 6] }, a.b.token);
ck("boutiques : horaires modifiés", r.s === 200 && boutiqueTech?.horaire_debut === "09:00" && boutiqueTech?.horaire_fin === "20:00" && JSON.stringify(boutiqueTech?.jours_fermes) === "[0,6]");
r = await call("admin-boutiques", "POST", { id: boutiqueId, horaire_debut: "08:00", horaire_fin: "21:00", jours_fermes: [] }, a.b.token);
ck("boutiques : horaires réinitialisés", r.s === 200 && JSON.stringify(boutiqueTech?.jours_fermes) === "[]");

const aujourdhui = new Date().getUTCDay();
const jourDemain = (aujourdhui + 1) % 7;
const jourFerme = (aujourdhui + 2) % 7;
const planningSemaine = [0, 1, 2, 3, 4, 5, 6].map(j => ({
  jour: j,
  debut: j === aujourdhui ? "00:00" : j === jourDemain ? "10:00" : "08:00",
  fin: j === aujourdhui ? "23:59" : j === jourDemain ? "14:00" : "21:00",
  ferme: j === jourFerme,
}));
r = await call("admin-boutiques", "POST", { id: boutiqueId, horaires_semaine: planningSemaine }, a.b.token);
ck("boutiques : planning 7 jours enregistré", r.s === 200 && JSON.stringify(boutiqueTech?.horaires_semaine) === JSON.stringify(planningSemaine), JSON.stringify(boutiqueTech?.horaires_semaine));
r = await call("admin-boutiques", "POST", { id: boutiqueId, horaires_semaine: planningSemaine.slice(0, 6) }, a.b.token);
ck("boutiques : planning incomplet refusé", r.s === 400);
r = await call("admin-boutiques", "POST", { id: boutiqueId, horaires_semaine: planningSemaine.map((h, i) => i === 1 ? { ...h, jour: planningSemaine[0].jour } : h) }, a.b.token);
ck("boutiques : jour dupliqué refusé", r.s === 400);
r = await call("admin-boutiques", "POST", { id: boutiqueId, horaires_semaine: planningSemaine.map((h, i) => i === jourDemain ? { ...h, debut: "15:00", fin: "10:00" } : h) }, a.b.token);
ck("boutiques : horaires de jour inversés refusés", r.s === 400);
r = await call("admin-boutiques", "POST", { id: boutiqueId, horaires_semaine: planningSemaine.map(h => ({ ...h, ferme: true })) }, a.b.token);
ck("boutiques : planning sans jour ouvert refusé", r.s === 400);
r = await call("boutiques");
const techPublique = r.b.find((b: any) => b.slug === "tech-plus");
ck("boutiques publiques : planning exposé", techPublique?.horaires_semaine?.length === 7);
ck("boutiques publiques : bannière exposée", techPublique?.banniere_path === "https://exemple.test/banniere.webp" && techPublique?.banniere === techPublique.banniere_path);
r = await call("catalogue?b=tech-plus");
ck("catalogue : bannière de la boutique exposée", r.s === 200 && r.b.boutiques?.[0]?.banniere_path === "https://exemple.test/banniere.webp");

r = await call("boutiques");
ck("boutiques publiques : actives avec id = slug",
  r.s === 200 && r.b.length === 2 && r.b.every((b: any) => b.id === b.slug && b.statut === "active") &&
  r.b.some((b: any) => b.slug === "maison-casa") && r.b.some((b: any) => b.slug === "tech-plus"),
  JSON.stringify(r.b));
ck("boutiques publiques : aucun UUID exposé",
  r.b.every((b: any) => !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(b.id)));

r = await call("admin-boutiques", "POST", { ...nouvelleBoutique, nom_public: "Autre" }, a.b.token);
ck("boutiques : slug déjà pris refusé", r.s === 409);

r = await call("admin-boutiques", "POST", { ...nouvelleBoutique, slug: "statut-invalide", statut: "inconnu" }, a.b.token);
ck("boutiques : statut invalide refusé", r.s === 400);

r = await call("admin-boutiques", "POST", { id: boutiqueId, categories: ["tech", "inconnue"] }, a.b.token);
ck("boutiques : catégories invalides refusées", r.s === 400);

r = await call("admin-boutiques", "POST", { id: boutiqueId, categories: ["tech", "electromenager"] }, a.b.token);
ck("boutiques : catégories enregistrées", r.s === 200 && JSON.stringify(mock.tables.boutiques.find((x: any) => x.id === boutiqueId)?.categories) === '["tech","electromenager"]');

const catsContenu = [
  { code: "mode", libelle: "Mode", icone: "fa-shirt", actif: true },
  { code: "tech", libelle: "Téléphones et tech", icone: "fa-mobile-screen-button", actif: true },
  { code: "electromenager", libelle: "Électroménager", icone: "fa-blender", actif: true },
  { code: "beaute", libelle: "Beauté", icone: "fa-spray-can-sparkles", actif: true },
  { code: "alimentation", libelle: "Alimentation", icone: "fa-basket-shopping", actif: true },
  { code: "chaussures", libelle: "Chaussures", icone: "fa-shoe-prints", actif: true, image: "https://x.supabase.co/storage/v1/object/public/boutiques-medias/_plateforme/categorie-test.webp" },
];
r = await call("admin-contenu", "POST", { section: "categories", valeur: catsContenu }, a.b.token);
ck("contenu : catégories enregistrées par admin", r.s === 200 && r.b.ok === true);
r = await call("admin-boutiques", "POST", { id: boutiqueId, categories: ["chaussures"] }, a.b.token);
ck("boutiques : catégorie du contenu acceptée", r.s === 200 && JSON.stringify(mock.tables.boutiques.find((x: any) => x.id === boutiqueId)?.categories) === '["chaussures"]');
r = await call("contenu-site");
ck("contenu-site : lecture publique sans jeton", r.s === 200 && r.b.categories?.some((c: any) => c.code === "chaussures"));
ck("contenu-site : photo de categorie exposee", r.s === 200 && r.b.categories?.find((c: any) => c.code === "chaussures")?.image === "https://x.supabase.co/storage/v1/object/public/boutiques-medias/_plateforme/categorie-test.webp");
ck("contenu-site : photo par defaut des categories d'origine", r.s === 200 && r.b.categories?.find((c: any) => c.code === "mode")?.image === "images/accueil/cat-mode.webp");
const codesCats = r.b.categories?.map((c: any) => c.code) || [];
ck("contenu-site : 10 univers harmonises avec l'accueil", r.s === 200 && codesCats.length === 11 && codesCats.slice(0, 10).join(",") === "mode,tech,beaute,electromenager,alimentation,maison,bebe,sante,sports,bricolage" && r.b.categories?.find((c: any) => c.code === "mode")?.libelle === "Mode & Accessoires");
r = await call("admin-contenu", "GET", undefined, a.b.token);
const codesAdmin = r.b.contenu?.categories?.map((c: any) => c.code) || [];
ck("admin-contenu : 10 univers harmonises pour l'editeur", r.s === 200 && codesAdmin.slice(0, 10).join(",") === "mode,tech,beaute,electromenager,alimentation,maison,bebe,sante,sports,bricolage" && r.b.contenu?.categories?.find((c: any) => c.code === "mode")?.libelle === "Mode & Accessoires");
r = await call("admin-contenu", "POST", { section: "annonce", valeur: { actif: false, texte: "Test", lien: "", libelle_lien: "" } }, V);
ck("admin-contenu : staff refusé", r.s === 401);

r = await call("admin-boutiques", "POST", { id: boutiqueId, nom_public: "Tech Plus Dakar", statut: "suspendue" }, a.b.token);
const bq = mock.tables.boutiques.find((x: any) => x.id === boutiqueId);
const org = mock.tables.organisations.find((x: any) => x.id === bq?.organisation_id);
ck("boutiques : modification et synchronisation organisation", r.s === 200 && bq?.nom_public === "Tech Plus Dakar" && bq?.statut === "suspendue" && org?.nom === "Tech Plus Dakar" && org?.statut === "suspendu");
r = await call("boutiques");
ck("boutiques publiques : suspendue absente", r.s === 200 && r.b.length === 1 && r.b[0].slug === "maison-casa");

r = await call("admin-comptes", "POST", { action: "creer", nom: "Awa Tech", login: "techplus", role: "staff", pin: "112233", boutique_id: boutiqueId }, a.b.token);
ck("boutiques : compte vendeur rattaché", r.s === 200 && r.b.boutique_id === boutiqueId, JSON.stringify(r.b));
const compteId = r.b.id;

r = await call("vendeur-login", "POST", { login: "techplus", pin: "112233" });
ck("boutiques : vendeur connecté sur sa boutique", r.s === 200 && r.b.boutique_id === boutiqueId);
const VT = r.b.token;

r = await call("vendeur-catalogue", "GET");
ck("catalogue vendeur : authentification requise", r.s === 401);
r = await call("vendeur-catalogue", "GET", undefined, VT);
ck("catalogue vendeur : catalogue vide au départ", r.s === 200 && r.b.produits?.length === 0, `${r.b.produits?.length} produits`);
r = await call("vendeur-catalogue", "POST", { produit_id: offre.produit_id, prix_xof: 450 }, VT);
ck("catalogue vendeur : produit plateforme hors catalogue refusé", r.s === 404 && r.b.error === "Produit introuvable dans votre catalogue", JSON.stringify(r.b));

const produitTechId = "tech-plus-produit-test";
const offreTechInitialeId = crypto.randomUUID();
mock.tables.produits.push({
  id: produitTechId, name: "Produit Tech", price: 900, category: "tech", img: "images/placeholder.png",
  kind: "produit", contenu: null, disponible: true, actif: true, sort: 1000,
  boutique_proprietaire_id: boutiqueId, cree_le: new Date().toISOString(),
});
mock.tables.offres_boutique.push({
  id: offreTechInitialeId, boutique_id: boutiqueId, produit_id: produitTechId, sku_boutique: produitTechId,
  prix_xof: 900, prix_promotionnel_xof: null, gestion_stock: false, stock_disponible: null,
  est_disponible: true, statut: "active", mis_en_avant: false, updated_at: new Date().toISOString(),
});

r = await call("vendeur-catalogue", "GET", undefined, VT);
ck("catalogue vendeur : produit privé visible",
  r.s === 200 && r.b.produits?.length === 1 && r.b.produits[0].id === produitTechId &&
  r.b.produits[0].mien === true && r.b.produits[0].offre?.id === offreTechInitialeId, JSON.stringify(r.b));
r = await call("vendeur-catalogue", "POST", { produit_id: produitTechId, prix_xof: 0 }, VT);
ck("catalogue vendeur : prix nul refusé", r.s === 400);
r = await call("vendeur-catalogue", "POST", { produit_id: produitTechId, prix_xof: 450, prix_promotionnel_xof: 450 }, VT);
ck("catalogue vendeur : promo >= prix refusée", r.s === 400);
r = await call("vendeur-catalogue", "POST", { produit_id: "produit-inconnu", prix_xof: 450 }, VT);
ck("catalogue vendeur : produit inconnu refusé", r.s === 404);
r = await call("vendeur-catalogue", "POST", { produit_id: produitTechId, prix_xof: 450, gestion_stock: true, stock_disponible: 10 }, VT);
ck("catalogue vendeur : offre modifiée", r.s === 200 && r.b.id === offreTechInitialeId && r.b.boutique_id === boutiqueId && r.b.prix === 450 && r.b.stock_disponible === 10, JSON.stringify(r.b));
const offreVendeurId = r.b.id;
r = await call("vendeur-catalogue", "POST", { produit_id: produitTechId, prix_xof: 450, gestion_stock: true, stock_disponible: 10 }, VT);
ck("catalogue vendeur : mise à jour sans doublon", r.s === 200 && r.b.id === offreVendeurId && mock.tables.offres_boutique.filter((o: any) => o.boutique_id === boutiqueId && o.produit_id === produitTechId).length === 1);

const produitArchiveId = "tech-plus-produit-archive";
const offreArchiveId = crypto.randomUUID();
mock.tables.produits.push({
  id: produitArchiveId, name: "Produit Tech Archive", price: 700, category: "tech", img: "images/placeholder.png",
  kind: "produit", contenu: null, disponible: true, actif: true, sort: 1001,
  boutique_proprietaire_id: boutiqueId, cree_le: new Date().toISOString(),
});
mock.tables.offres_boutique.push({
  id: offreArchiveId, boutique_id: boutiqueId, produit_id: produitArchiveId, sku_boutique: produitArchiveId,
  prix_xof: 700, prix_promotionnel_xof: null, gestion_stock: false, stock_disponible: null,
  est_disponible: true, statut: "active", mis_en_avant: false, updated_at: new Date().toISOString(),
});
r = await call("vendeur-catalogue", "POST", { produit_id: produitArchiveId, prix_xof: 700, statut: "archivee" }, VT);
ck("catalogue vendeur : offre archivée", r.s === 200 && r.b.statut === "archivee" && r.b.id === offreArchiveId);
r = await call("vendeur-catalogue", "GET", undefined, VT);
ck("catalogue vendeur : offres rattachées à la boutique",
  r.s === 200 && r.b.produits?.length === 2 &&
  r.b.produits?.find((p: any) => p.id === produitTechId)?.offre?.id === offreVendeurId &&
  r.b.produits?.find((p: any) => p.id === produitArchiveId)?.offre?.statut === "archivee");

const offrePlateformeTechId = crypto.randomUUID();
mock.tables.offres_boutique.push({
  id: offrePlateformeTechId, boutique_id: boutiqueId, produit_id: "tomates", sku_boutique: "tomates",
  prix_xof: 650, prix_promotionnel_xof: null, gestion_stock: false, stock_disponible: null,
  est_disponible: true, statut: "active", mis_en_avant: false, updated_at: new Date().toISOString(),
});
r = await call("vendeur-catalogue", "GET", undefined, VT);
ck("catalogue vendeur : produit plateforme déjà offert visible",
  r.s === 200 && r.b.produits?.length === 3 && r.b.produits?.find((p: any) => p.id === "tomates")?.offre?.id === offrePlateformeTechId);
r = await call("vendeur-catalogue", "POST", { produit_id: "tomates", prix_xof: 675 }, VT);
ck("catalogue vendeur : offre plateforme existante modifiable", r.s === 200 && r.b.id === offrePlateformeTechId && r.b.prix === 675);
r = await call("catalogue");
ck("catalogue public : offre boutique suspendue invisible",
  r.s === 200 && !r.b.produits?.find((p: any) => p.id === produitTechId)?.offres?.some((o: any) => o.boutique_id === boutiqueId));
r = await call("catalogue?b=tech-plus");
ck("catalogue ?b : boutique suspendue refusée", r.s === 404 && r.b.code === "boutique_introuvable", JSON.stringify(r.b));
r = await call("catalogue?boutique=" + boutiqueId);
ck("catalogue ?boutique refusé", r.s === 400 && r.b.code === "parametre_invalide", JSON.stringify(r.b));
r = await call("catalogue?b=inconnue");
ck("catalogue ?b : slug inconnu refusé", r.s === 404 && r.b.code === "boutique_introuvable");

r = await call("admin-comptes", "POST", { action: "boutique", id: compteId, boutique_id: BOUTIQUE }, a.b.token);
ck("boutiques : compte réaffecté", r.s === 200 && mock.tables.comptes.find((c: any) => c.id === compteId)?.boutique_id === BOUTIQUE);

r = await call("admin-boutiques", "POST", { id: boutiqueId, statut: "active", forcer: true }, a.b.token);
ck("boutiques : réactivation", r.s === 200 && mock.tables.boutiques.find((x: any) => x.id === boutiqueId)?.statut === "active");
r = await call("boutiques");
ck("boutiques publiques : réactivée visible",
  r.s === 200 && r.b.length === 2 && r.b.some((b: any) => b.id === "tech-plus" && b.id === b.slug));

r = await call("catalogue?b=tech-plus");
ck("catalogue ?b : uniquement la boutique demandée",
  r.s === 200 && r.b.boutiques?.length === 1 && r.b.boutiques[0].slug === "tech-plus" &&
  r.b.produits?.flatMap((p: any) => p.offres_toutes ?? []).every((o: any) => o.boutique_id === boutiqueId));
r = await call("catalogue?b=maison-casa");
ck("catalogue ?b : pas de fuite vers l'autre boutique",
  r.s === 200 && r.b.boutiques?.length === 1 && r.b.boutiques[0].slug === "maison-casa" &&
  r.b.produits?.flatMap((p: any) => p.offres_toutes ?? []).every((o: any) => o.boutique_id === BOUTIQUE));
r = await call("catalogue");
ck("catalogue public : offre vendeur visible après réactivation",
  r.s === 200 && r.b.produits?.find((p: any) => p.id === produitTechId)?.offres?.some((o: any) => o.boutique_id === boutiqueId && o.prix === 450));

const offreTech = mock.tables.offres_boutique.find((o: any) => o.id === offreVendeurId);
ck("marketplace multi-boutiques : offre Tech Plus prête", !!offreTech && offreTech.prix_xof === 450);
const multi = {
  ...base,
  cle_idempotence: "cmd:test:marketplace-multi-0001",
  sous_commandes: [
    { boutique_id: BOUTIQUE, mode_livraison: "plateforme", lignes: [{ offre_id: offre.id, quantite: 1, prix_attendu: offre.prix_xof }] },
    { boutique_id: boutiqueId, mode_livraison: "plateforme", lignes: [{ offre_id: offreTech.id, quantite: 1, prix_attendu: offreTech.prix_xof }] },
  ],
};
r = await call("commande-marketplace", "POST", multi, token);
const parentMulti = mock.tables.commandes_principales.find((c: any) => c.reference === r.b?.reference);
ck("marketplace multi-boutiques : un seul frais SN MARKET",
  r.s === 201 && r.b.total === offre.prix_xof + offreTech.prix_xof + 1000 &&
  parentMulti?.total_livraison_xof === 1000 && r.b.sous_commandes?.length === 2,
  JSON.stringify(r.b));

// ===== annulation marketplace : libération du stock et statuts =====
const stockAvantAnnulation = Number(offre.stock_disponible);
const annulationPayload = {
  ...base,
  cle_idempotence: "cmd:test:marketplace-annulation-0001",
  sous_commandes: [{
    ...base.sous_commandes[0],
    lignes: [{ offre_id: offre.id, quantite: 1, prix_attendu: offre.prix_xof }],
    paiement: { mode: "wave", reference: "WAVE-TEST-CANCEL" },
  }],
};
r = await call("commande-marketplace", "POST", annulationPayload, token);
ck("annulation : commande créée", r.s === 201, JSON.stringify(r.b));
const scAnnRef = r.b.sous_commandes?.[0]?.reference;
const scAnn = mock.tables.sous_commandes.find((s: any) => s.reference === scAnnRef);
const parentAnn = mock.tables.commandes_principales.find((c: any) => c.id === scAnn?.commande_principale_id);
const paiementAnn = mock.tables.paiements.find((p: any) => p.sous_commande_id === scAnn?.id);
const commissionAnn = mock.tables.commissions.find((c: any) => c.sous_commande_id === scAnn?.id);
ck("annulation : stock réservé", !!scAnn && Number(offre.stock_disponible) === stockAvantAnnulation - 1);
r = await call("admin-alertes", "GET", undefined, a.b.token);
ck("alertes : nouvelle commande marketplace listée",
  r.s === 200 && r.b.nouvelles_commandes?.some((c: any) => c.reference === scAnnRef && c.source === "marketplace" && c.boutique_id === BOUTIQUE),
  JSON.stringify(r.b.nouvelles_commandes));

r = await call("vendeur-statut", "POST", { id: scAnnRef, statut: "annulee", motif: "Test P0" }, VT);
ck("annulation : réponse avec libérations",
  r.s === 200 && r.b.ok === true && Array.isArray(r.b.liberations) && r.b.liberations.length === 1 && r.b.parent_statut === "annulee",
  JSON.stringify(r.b));
ck("annulation : stock libéré", Number(offre.stock_disponible) === stockAvantAnnulation);
const liberation = mock.tables.stocks_mouvements.find((m: any) =>
  m.reference_id === scAnn?.id && m.type_mouvement === "liberation");
ck("annulation : mouvement inverse cohérent",
  !!liberation && liberation.variation === 1 &&
  liberation.stock_avant === stockAvantAnnulation - 1 &&
  liberation.stock_apres === stockAvantAnnulation);
ck("annulation : paiement et sous-commande annulés",
  paiementAnn?.statut === "annule" && scAnn?.paiement_statut === "annule");
ck("annulation : parent annulé", parentAnn?.statut === "annulee");
ck("annulation : commission annulée", commissionAnn?.statut === "annulee");
ck("annulation : journal de statut rattaché à la boutique",
  mock.tables.journal.some((j: any) => j.action === "sous_commande.statut" && j.ressource_id === scAnn?.id && j.boutique_id === BOUTIQUE));
ck("annulation : événement tracé avec motif",
  mock.tables.sous_commande_evenements.some((e: any) =>
    e.sous_commande_id === scAnn?.id && e.nouveau_statut === "annulee" && e.details?.motif === "Test P0"));
r = await call("admin-alertes", "GET", undefined, a.b.token);
ck("alertes : commande annulée retirée des nouvelles", r.s === 200 && !r.b.nouvelles_commandes?.some((c: any) => c.reference === scAnnRef));

r = await call("vendeur-statut", "POST", { id: scAnnRef, statut: "annulee", motif: "Test P0" }, VT);
const nbLiberations = mock.tables.stocks_mouvements.filter((m: any) =>
  m.reference_id === scAnn?.id && m.type_mouvement === "liberation").length;
ck("annulation : rejeu sans double libération",
  r.s === 200 && r.b.inchange === true && nbLiberations === 1);

// ===== horaires par jour : contrôle du jour de livraison =====
const dansJours = (n: number) => {
  const d = new Date(Date.now() + n * 86400000);
  return d.toISOString().slice(0, 10);
};
const horaireTech = {
  ...base,
  sous_commandes: [{
    boutique_id: boutiqueId,
    mode_livraison: "plateforme",
    lignes: [{ offre_id: offreTech.id, quantite: 1, prix_attendu: offreTech.prix_xof }],
    paiement: null,
  }],
};
r = await call("commande-marketplace", "POST", {
  ...horaireTech,
  cle_idempotence: "cmd:test:marketplace-horaire-0001",
  date_livraison: dansJours(1),
  heure: "11:00",
}, token);
ck("horaires : jour futur ouvert accepté", r.s === 201, JSON.stringify(r.b));
r = await call("commande-marketplace", "POST", {
  ...horaireTech,
  cle_idempotence: "cmd:test:marketplace-horaire-0002",
  date_livraison: dansJours(1),
  heure: "15:00",
}, token);
ck("horaires : créneau hors du jour refusé", r.s === 400 && r.b.code === "creneau_invalide", JSON.stringify(r.b));
r = await call("commande-marketplace", "POST", {
  ...horaireTech,
  cle_idempotence: "cmd:test:marketplace-horaire-0003",
  date_livraison: dansJours(2),
  heure: "11:00",
}, token);
ck("horaires : jour fermé refusé", r.s === 409 && r.b.code === "boutique_fermee", JSON.stringify(r.b));

console.log(fails ? `\n${fails} ECHEC(S)` : "\nTOUT PASSE");
server.close();
process.exit(fails ? 1 : 0);
