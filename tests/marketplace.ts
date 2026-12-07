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

r = await call("client-compte?commandes=1", "GET", undefined, token);
ck("client-compte : historique", r.s === 200 && r.b.commandes?.length === 1 && r.b.commandes[0].reference === mcRef && r.b.commandes[0].sous_commandes?.[0]?.reference === smcRef && r.b.commandes[0].sous_commandes[0].articles[0].nom === "Oignons", JSON.stringify(r.b));

const AUTRE = crypto.randomUUID();
mock.tables.profils.push({ user_id: AUTRE, actif: true, type_compte: "client", nom_complet: "Autre Client", telephone: "771112233" });
r = await call("client-compte?commandes=1", "GET", undefined, "client:" + AUTRE);
ck("client-compte : historique isolé", r.s === 200 && r.b.commandes?.length === 0);
r = await call("client-compte?commandes=1", "GET");
ck("client-compte : authentification requise", r.s === 401);

r = await call("client-compte", "POST", { action: "adresse_enregistrer", libelle: "Maison", adresse: "Sicap Liberté 6", ville: "Dakar", principale: true }, token);
ck("client-compte : adresse ajoutée", r.s === 201 && !!r.b.id);
const adresseId = r.b.id;
r = await call("client-compte", "GET", undefined, token);
ck("client-compte : adresse listée", r.s === 200 && r.b.adresses?.some((a: any) => a.id === adresseId && a.principale === true));
r = await call("client-compte", "POST", { action: "adresse_supprimer", id: adresseId }, token);
ck("client-compte : adresse supprimée", r.s === 200 && r.b.ok === true);
r = await call("client-compte", "GET", undefined, token);
ck("client-compte : adresse absente", r.s === 200 && !r.b.adresses?.some((a: any) => a.id === adresseId));

r = await call("commande-marketplace", "POST", base, token);
ck("marketplace : idempotence", r.s === 200 && r.b.deja === true && r.b.reference === mcRef);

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

console.log(fails ? `\n${fails} ECHEC(S)` : "\nTOUT PASSE");
server.close();
process.exit(fails ? 1 : 0);
