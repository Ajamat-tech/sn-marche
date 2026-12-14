process.env.MAINJS = process.argv[2];
const { server, mock, auth } = await import("./server.ts");
await new Promise<void>(r => server.listen(9001, r));
const B = "http://localhost:9001/functions/v1/";
const call = async (n: string, method = "GET", body?: any, token?: string, ip = "1.1.1.1") => {
  const r = await fetch(B + n, { method, headers: { "content-type": "application/json", "x-forwarded-for": ip, ...(token ? { authorization: "Bearer " + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, b: await r.json().catch(() => null) as any };
};
let fails = 0; const ck = (name: string, cond: boolean, info = "") => { if (!cond) fails++; console.log(cond ? "OK  " : "FAIL", name, info); };
const prix = (n: string) => mock.tables.produits.find((p: any) => p.name === n).price;

const cat = await call("catalogue");
ck("catalogue public", cat.s === 200 && cat.b.produits.length === 76 && cat.b.frais.A === 1000, `${cat.b.produits.length} lignes`);
const base = { nom: "Awa Diop", tel: "781234567", adresse: "Sicap", heure: "18:30", fraisLivraison: 1000, panier: [{ name: "Oignons", price: 400, quantity: 2 }], id: "CMD-ABC123" };
let r = await call("commande", "POST", base); ck("commande valide", r.s === 201 && r.b.total === 1800);
r = await call("commande", "POST", { ...base, id: "CMD-ABC124", panier: [{ name: "Oignons", price: 1, quantity: 2 }] }); ck("prix falsifié refusé", r.s === 409 && r.b.code === "prix_modifies");
r = await call("commande", "POST", { ...base, id: "CMD-ABC125", panier: [{ name: "Produit inventé", price: 100, quantity: 1 }] }); ck("article inconnu refusé", r.s === 400);
r = await call("commande", "POST", { ...base, id: "CMD-ABC126", fraisLivraison: 0 }); ck("frais falsifiés refusés", r.s === 409);

// suivi client
r = await call("suivi?id=CMD-ABC123&tel=4567"); ck("suivi : bon numéro + 4 derniers chiffres", r.s === 200 && r.b.statut === "nouvelle" && r.b.articles[0].name === "Oignons" && !("nom" in r.b) && !("adresse" in r.b), JSON.stringify(Object.keys(r.b)));
r = await call("suivi?id=CMD-ABC123&tel=0000"); ck("suivi : mauvais chiffres refusés", r.s === 404);
r = await call("suivi?id=CMD-NOPE99&tel=4567"); ck("suivi : numéro inconnu (même réponse)", r.s === 404 && r.b.error === "Commande introuvable");
r = await call("suivi?id=abc&tel=4567"); ck("suivi : format invalide", r.s === 400);
for (let i = 0; i < 30; i++) await call("suivi?id=CMD-NOPE99&tel=1111", "GET", undefined, undefined, "9.9.9.9");
r = await call("suivi?id=CMD-ABC123&tel=4567", "GET", undefined, undefined, "9.9.9.9"); ck("suivi : limite de recherches par IP", r.s === 429);

// vendeur
r = await call("vendeur-login", "POST", { pin: "4321" }); const V = r.b.token; ck("login vendeur", r.s === 200 && !!V);
r = await call("admin-login", "POST", { pin: "4321" }); ck("PIN vendeur refusé sur admin-login", r.s === 401);
r = await call("admin-login", "POST", { pin: "654321" }); const A = r.b.token; ck("login admin", r.s === 200 && !!A);
r = await call("vendeur-stock", "POST", { id: "oignons", disponible: false }, V); ck("vendeur met Oignons en rupture", r.s === 200);
r = await call("commande", "POST", { ...base, id: "CMD-ABC127" }); ck("commande d'un produit en rupture refusée", r.s === 409 && r.b.code === "indisponible");
r = await call("vendeur-stock", "POST", { id: "oignons", disponible: true }, V); r = await call("commande", "POST", { ...base, id: "CMD-ABC128" }); ck("remise en stock puis commande", r.s === 201);
r = await call("vendeur-stock", "POST", { id: "oignons", disponible: false }); ck("stock sans jeton refusé", r.s === 401);

// séparation des rôles
for (const [n, m, b] of [["admin-produits","GET"],["admin-parametres","GET"],["admin-comptes","GET"],["admin-journal","GET"],["admin-produits","POST",{name:"x"}]] as any)
  { r = await call(n, m, b, V); ck(`vendeur interdit sur ${n}`, r.s === 401); r = await call(n, m, b); ck(`anonyme interdit sur ${n}`, r.s === 401); }
r = await call("vendeur-commandes", "GET", undefined, A); ck("admin lit les commandes", r.s === 200 && r.b.length === 2);

// admin : catalogue
r = await call("admin-produits", "POST", { name: "Citron jaune", price: 250, category: "Fruits", img: "images/citron.jpg" }, A); ck("création produit", r.s === 200 && r.b.id === "citron-jaune");
r = await call("catalogue"); ck("nouveau produit visible", r.b.produits.some((p: any) => p.name === "Citron jaune" && p.category === "fruits"));
r = await call("admin-produits", "POST", { id: "citron-jaune", name: "Citron jaune", price: 300, category: "fruits", img: "images/citron.jpg", disponible: true }, A); ck("modification prix", r.s === 200 && prix("Citron jaune") === 300);
r = await call("admin-produits", "POST", { name: "Citron jaune", id: "autre-id", price: 100, category: "fruits" }, A); ck("nom en double refusé", r.s === 409);
r = await call("admin-produits", "POST", { name: "Mauvais", price: -5, category: "fruits" }, A); ck("prix négatif refusé", r.s === 400);
r = await call("admin-produits", "POST", { name: "Mauvais", price: 100, category: "fruits", img: "javascript:alert(1)" }, A); ck("image dangereuse refusée", r.s === 400);
r = await call("admin-produits", "POST", { name: "Pack Test", kind: "pack", price: 3000, category: "packs", contenu: [{ name: "Oignons", qty: 2 }] }, A); ck("création pack", r.s === 200);
r = await call("admin-produits", "POST", { name: "Pack Cassé", kind: "pack", price: 3000, category: "packs", contenu: [] }, A); ck("pack sans contenu refusé", r.s === 400);
r = await call("admin-produits", "POST", { id: "citron-jaune", name: "Citron jaune", price: 300, category: "fruits", actif: false }, A);
ck("archivage partiel conserve l'image", r.s === 200 && mock.tables.produits.find((p: any) => p.id === "citron-jaune").img === "images/citron.jpg");
r = await call("catalogue"); ck("produit archivé invisible", !r.b.produits.some((p: any) => p.name === "Citron jaune"));
r = await call("admin-produits", "GET", undefined, A); ck("admin voit les archivés", r.b.some((p: any) => p.id === "citron-jaune" && p.actif === false));
r = await call("commande", "POST", { ...base, id: "CMD-ABC129", panier: [{ name: "Citron jaune", price: 300, quantity: 1 }] }); ck("produit archivé non commandable", r.s === 400);

// frais
r = await call("admin-parametres", "POST", { frais_zone_a: 1200, frais_zone_b: 2000 }, A); ck("modif frais", r.s === 200);
r = await call("catalogue"); ck("catalogue reflète les frais", r.b.frais.A === 1200 && r.b.frais.B === 2000);
r = await call("commande", "POST", { ...base, id: "CMD-ABC130" }); ck("anciens frais refusés", r.s === 409 && r.b.code === "frais_modifies");
r = await call("commande", "POST", { ...base, id: "CMD-ABC131", fraisLivraison: 1200, panier: [{ name: "Oignons", price: 400, quantity: 1 }] }); ck("nouveaux frais acceptés", r.s === 201 && r.b.total === 1600);
r = await call("admin-parametres", "POST", { frais_zone_a: -1, frais_zone_b: 2000 }, A); ck("frais négatifs refusés", r.s === 400);

// comptes individuels
r = await call("admin-comptes", "POST", { action: "creer", login: "awa", nom: "Awa", role: "staff", pin: "98" }, A); ck("compte : PIN trop court refusé", r.s === 400);
r = await call("admin-comptes", "POST", { action: "creer", login: "A!", nom: "Awa", role: "staff", pin: "7777" }, A); ck("compte : identifiant invalide refusé", r.s === 400);
r = await call("admin-comptes", "POST", { action: "creer", login: "awa", nom: "Awa", role: "staff", pin: "7777" }, V); ck("compte : staff ne peut pas créer", r.s === 401);
r = await call("admin-comptes", "POST", { action: "creer", login: "awa", nom: "Awa", role: "staff", pin: "7777" }, A); ck("compte staff créé", r.s === 200 && !!r.b.id); const AWA = r.b.id;
r = await call("admin-comptes", "POST", { action: "creer", login: "awa", nom: "Autre", role: "staff", pin: "1234" }, A); ck("compte : identifiant en double refusé", r.s === 409);
r = await call("vendeur-commandes", "GET", undefined, V); ck("ancien jeton PIN partagé révoqué dès qu'un compte existe", r.s === 401);
r = await call("vendeur-login", "POST", { pin: "4321" }); ck("PIN partagé refusé : identifiant requis", r.s === 400 && r.b.code === "identifiant_requis");
r = await call("vendeur-login", "POST", { login: "awa", pin: "4321" }); ck("mauvais PIN refusé", r.s === 401);
r = await call("vendeur-login", "POST", { login: "inconnu", pin: "4321" }, undefined, "9.9.9.1"); ck("vendeur : identifiant inconnu refusé", r.s === 401);
r = await call("admin-login", "POST", { login: "inconnu", pin: "654321" }, undefined, "9.9.9.2"); ck("admin : identifiant inconnu refusé", r.s === 401);
r = await call("vendeur-login", "POST", { login: "awa", pin: "7777" }); ck("connexion compte staff", r.s === 200 && r.b.role === "staff" && r.b.nom === "Awa");
r = await call("admin-login", "POST", { login: "awa", pin: "7777" }); ck("staff refusé sur l'espace admin", r.s === 401);
r = await call("admin-comptes", "GET", undefined, A); ck("liste des comptes sans empreinte", r.s === 200 && r.b.length === 1 && !("pin_hash" in r.b[0]) && !("pin_salt" in r.b[0]));
// blocage séparé par rôle
for (let i = 0; i < 5; i++) await call("admin-login", "POST", { pin: "000000" }, undefined, "3.3.3.3");
r = await call("admin-login", "POST", { pin: "654321" }, undefined, "3.3.3.3"); ck("admin bloqué après 5 échecs", r.s === 429);
r = await call("vendeur-login", "POST", { login: "awa", pin: "7777" }, undefined, "3.3.3.3"); ck("vendeur non affecté par le blocage admin", r.s === 200);
r = await call("vendeur-commandes", "GET", undefined, await auth.signActeur({ sub: "root", nom: "x", role: "admin" }, -5)); ck("jeton expiré refusé", r.s === 401);

// ===== boutique ouverte / fermée, créneaux =====
const V2 = (await call("vendeur-login", "POST", { login: "awa", pin: "7777" }, undefined, "5.5.5.5")).b.token;
const cmd = (id: string, heure = "18:30") => call("commande", "POST", { ...base, id, heure, fraisLivraison: 1200 });
r = await call("admin-parametres", "GET", undefined, A); ck("réglages complets (admin)", r.s === 200 && r.b.boutique_ouverte === true && r.b.horaire_debut === "08:00" && r.b.horaire_fin === "21:00" && Array.isArray(r.b.jours_fermes));
r = await call("admin-parametres", "POST", { boutique_ouverte: false, message_fermeture: "Fermé pour inventaire" }, A); ck("fermeture manuelle", r.s === 200);
r = await call("catalogue"); ck("catalogue : boutique fermée + message", r.b.boutique.ouvert_maintenant === false && r.b.boutique.message === "Fermé pour inventaire");
r = await cmd("CMD-OPN001"); ck("commande refusée boutique fermée", r.s === 409 && r.b.code === "boutique_fermee" && r.b.error === "Fermé pour inventaire");
r = await call("admin-parametres", "POST", { boutique_ouverte: true }, A); r = await cmd("CMD-OPN002"); ck("réouverture puis commande", r.s === 201);
r = await cmd("CMD-OPN003", "23:30"); ck("créneau après la fin refusé", r.s === 400 && r.b.code === "creneau_invalide");
r = await cmd("CMD-OPN004", "07:00"); ck("créneau avant le début refusé", r.s === 400);
r = await call("admin-parametres", "POST", { horaire_debut: "21:00", horaire_fin: "08:00" }, A); ck("horaires inversés refusés", r.s === 400);
r = await call("admin-parametres", "POST", { horaire_debut: "9h", horaire_fin: "20:00" }, A); ck("format d'heure invalide refusé", r.s === 400);
r = await call("admin-parametres", "POST", { horaire_debut: "09:00", horaire_fin: "20:00" }, A); ck("nouveaux horaires", r.s === 200);
r = await cmd("CMD-OPN005", "20:30"); ck("créneau hors nouveaux horaires refusé", r.s === 400);
r = await cmd("CMD-OPN006", "09:00"); ck("créneau aux limites accepté", r.s === 201);
const jour = new Date().getUTCDay();
r = await call("admin-parametres", "POST", { jours_fermes: [9] }, A); ck("jour invalide refusé", r.s === 400);
r = await call("admin-parametres", "POST", { jours_fermes: [jour] }, A); ck("jour de fermeture aujourd'hui", r.s === 200);
r = await cmd("CMD-OPN007"); ck("commande refusée un jour fermé", r.s === 409 && r.b.code === "boutique_fermee", r.b.error);
r = await call("catalogue"); ck("catalogue : fermé aujourd'hui", r.b.boutique.ouvert_maintenant === false);
r = await call("admin-parametres", "POST", { jours_fermes: [], horaire_debut: "08:00", horaire_fin: "21:00" }, A); ck("retour aux réglages normaux", r.s === 200);
r = await call("admin-parametres", "POST", {}, A); ck("POST sans réglage refusé", r.s === 400);
r = await call("admin-parametres", "POST", { boutique_ouverte: "oui" }, A); ck("type invalide refusé", r.s === 400);

// ===== paiement Wave déclaré =====
r = await call("commande", "POST", { ...base, id: "CMD-ZON001", heure: "18:30", fraisLivraison: 1200, lat: 14.65, lng: -17.4 }); ck("zone B : tarif A refusé (calcul serveur)", r.s === 409 && r.b.code === "frais_modifies");
r = await call("commande", "POST", { ...base, id: "CMD-ZON002", heure: "18:30", fraisLivraison: 2000, lat: 14.65, lng: -17.4 }); ck("zone B : tarif B accepté", r.s === 201 && r.b.total === 2800);
r = await call("commande", "POST", { ...base, id: "CMD-ZON003", heure: "18:30", fraisLivraison: 2000, lat: 14.75, lng: -17.4 }); ck("zone A : tarif B refusé", r.s === 409);
r = await call("commande", "POST", { ...base, id: "CMD-ZON002", heure: "18:30", fraisLivraison: 2000, lat: 14.65, lng: -17.4 }); ck("renvoi du même numéro : accusé sans doublon", r.s === 200 && r.b.deja === true);
r = await call("commande", "POST", { ...base, id: "CMD-PAY001", heure: "18:30", fraisLivraison: 1200, paiement: { mode: "wave", ref: "t_abc12345" } }); ck("commande avec référence Wave", r.s === 201);
ck("référence enregistrée en majuscules", mock.tables.commandes.find((c: any) => c.id === "CMD-PAY001").paiement_ref === "T_ABC12345");
r = await call("vendeur-commandes?limit=50", "GET", undefined, A); ck("liste : paiement renvoyé", r.b.find((c: any) => c.id === "CMD-PAY001")?.paiement?.ref === "T_ABC12345" && r.b.find((c: any) => c.id === "CMD-OPN002")?.paiement === null);
r = await call("commande", "POST", { ...base, id: "CMD-PAY002", heure: "18:30", fraisLivraison: 1200, paiement: { mode: "wave", ref: "ab" } }); ck("référence trop courte refusée", r.s === 400 && r.b.code === "paiement_invalide");
r = await call("commande", "POST", { ...base, id: "CMD-PAY003", heure: "18:30", fraisLivraison: 1200, paiement: { mode: "carte", ref: "ABCD1234" } }); ck("mode de paiement inconnu refusé", r.s === 400);
r = await call("commande", "POST", { ...base, id: "CMD-PAY004", heure: "18:30", fraisLivraison: 1200, paiement: { mode: "wave", ref: "<script>x" } }); ck("référence avec caractères dangereux refusée", r.s === 400);

// ===== annulation avec motif =====
r = await call("vendeur-statut", "POST", { id: "CMD-OPN002", statut: "annulee", motif: "Client injoignable" }, V2); ck("annulation avec motif", r.s === 200);
r = await call("vendeur-commandes?limit=50", "GET", undefined, A); ck("motif visible dans la liste", r.b.find((c: any) => c.id === "CMD-OPN002")?.motif === "Client injoignable");
r = await call("suivi?id=CMD-OPN002&tel=4567"); ck("motif visible pour le client (suivi)", r.b.statut === "annulee" && r.b.motif === "Client injoignable");
r = await call("vendeur-statut", "POST", { id: "CMD-OPN002", statut: "nouvelle" }, A);
r = await call("suivi?id=CMD-OPN002&tel=4567"); ck("motif effacé quand la commande est rétablie", r.b.statut === "nouvelle" && r.b.motif === null);
r = await call("vendeur-statut", "POST", { id: "CMD-OPN006", statut: "livree", motif: "ignoré" }, V2);
r = await call("suivi?id=CMD-OPN006&tel=4567"); ck("motif ignoré hors annulation", r.b.motif === null);

// ===== alertes =====
r = await call("admin-alertes"); ck("alertes : anonyme refusé", r.s === 401);
r = await call("admin-alertes", "GET", undefined, V2); ck("alertes : vendeur refusé", r.s === 401);
r = await call("vendeur-stock", "POST", { id: "mangue", disponible: false }, V2);
const offreMangue = () => mock.tables.offres_boutique.find((o: any) => o.produit_id === "mangue" && o.boutique_id === "360bce3b-d8e8-492f-a76e-be92deb44d5e");
const t1 = offreMangue().updated_at; ck("offre mangue marquée indisponible", offreMangue().est_disponible === false && !!t1);
await new Promise(res => setTimeout(res, 15));
await call("vendeur-stock", "POST", { id: "mangue", disponible: false }, V2);
ck("date de rupture conservée si déjà indisponible", offreMangue().updated_at === t1);
r = await call("admin-alertes", "GET", undefined, A); ck("alertes : rupture listée avec date", r.s === 200 && r.b.ruptures.some((x: any) => x.id === "mangue" && x.depuis === t1));
ck("alertes : échecs de connexion admin comptés", r.b.connexions_echouees.admin >= 5, JSON.stringify(r.b.connexions_echouees));
await call("vendeur-stock", "POST", { id: "mangue", disponible: true }, V2);
r = await call("admin-alertes", "GET", undefined, A); ck("alertes : plus de rupture après remise en stock", !r.b.ruptures.some((x: any) => x.id === "mangue") && offreMangue().est_disponible === true);
await call("admin-produits", "POST", { id: "mangue", name: "Mangue", price: 300, category: "fruits", disponible: false, actif: true }, A);
ck("admin-produits renseigne rupture_depuis", !!mock.tables.produits.find((p: any) => p.id === "mangue").rupture_depuis);
await call("admin-produits", "POST", { id: "mangue", name: "Mangue", price: 300, category: "fruits", disponible: true, actif: true }, A);

// ===== machine à états, journal, révocation =====
const st = (id: string, statut: string, tok: string, motif?: string) => call("vendeur-statut", "POST", { id, statut, motif }, tok);
r = await st("CMD-OPN006", "livree", V2); ck("staff : nouvelle -> livrée interdit", r.s === 409 && r.b.code === "transition_interdite");
r = await st("CMD-OPN006", "preparation", V2); ck("staff : nouvelle -> préparation", r.s === 200);
r = await st("CMD-OPN006", "preparation", V2); ck("même statut : accepté sans effet", r.s === 200 && r.b.inchange === true);
r = await st("CMD-OPN006", "nouvelle", V2); ck("staff : retour en arrière interdit", r.s === 409);
r = await st("CMD-OPN006", "nouvelle", A); ck("admin : retour d'une étape permis", r.s === 200);
r = await st("CMD-OPN006", "annulee", V2); ck("annulation sans motif refusée", r.s === 400 && r.b.code === "motif_requis");
r = await st("CMD-OPN006", "annulee", V2, "Doublon"); ck("annulation avec motif", r.s === 200);
r = await st("CMD-OPN006", "preparation", V2); ck("staff : annulée -> préparation interdit", r.s === 409);
r = await st("CMD-OPN006", "nouvelle", V2); ck("staff ne peut pas rétablir", r.s === 409);
r = await st("CMD-OPN006", "nouvelle", A); ck("admin rétablit une commande annulée", r.s === 200);
await st("CMD-OPN006", "preparation", V2); await st("CMD-OPN006", "livraison", V2); r = await st("CMD-OPN006", "livree", V2); ck("parcours complet jusqu'à livrée", r.s === 200);
r = await st("CMD-OPN006", "annulee", A, "Erreur"); ck("livrée : annulation interdite même pour l'admin", r.s === 409);
r = await call("admin-journal?limit=300", "GET", undefined, A);
ck("journal : accessible à l'admin", r.s === 200 && r.b.length > 5);
ck("journal : changement de statut tracé avec acteur, avant et après", r.b.some((j: any) => j.action === "commande.statut" && j.ressource_id === "CMD-OPN006" && j.acteur_nom === "Awa" && j.avant?.statut === "nouvelle" && j.apres?.statut === "preparation"));
ck("journal : statut rattaché à la boutique", r.b.some((j: any) => j.action === "commande.statut" && j.ressource_id === "CMD-OPN006" && j.boutique_id === mock.tables.boutiques[0].id));
ck("journal : connexion et création de compte tracées", r.b.some((j: any) => j.action === "connexion") && r.b.some((j: any) => j.action === "compte.cree"));
ck("journal : stock tracé", r.b.some((j: any) => j.action === "stock.modifie" && j.acteur_nom === "Awa"));
ck("journal : jamais de PIN", !JSON.stringify(r.b).match(/7777|pin_hash|pin_salt/));
r = await call("admin-journal", "GET", undefined, V2); ck("journal : staff refusé", r.s === 401);
r = await call("admin-journal?action=compte.cree", "GET", undefined, A); ck("journal : filtre par action", r.b.length === 1);
await call("admin-parametres", "POST", { frais_zone_a: 1200 }, A);
await call("admin-produits", "POST", { id: "mangue", name: "Mangue", price: 350, category: "fruits", disponible: true, actif: true }, A);
r = await call("admin-journal?limit=300", "GET", undefined, A);
ck("journal : réglages et produits tracés", r.b.some((j: any) => j.action === "parametres.modifie") && r.b.some((j: any) => j.action === "produit.modifie" && j.avant?.price === 300 && j.apres?.price === 350));
await call("admin-produits", "POST", { id: "mangue", name: "Mangue", price: 300, category: "fruits", disponible: true, actif: true }, A);
r = await call("admin-comptes", "POST", { action: "actif", id: AWA, actif: false }, A); ck("compte désactivé", r.s === 200);
r = await call("vendeur-commandes", "GET", undefined, V2); ck("jeton d'un compte désactivé refusé aussitôt", r.s === 401);
r = await call("vendeur-login", "POST", { login: "awa", pin: "7777" }, undefined, "8.8.8.8"); ck("connexion d'un compte désactivé refusée", r.s === 401);
r = await call("admin-comptes", "POST", { action: "pin", id: AWA, pin: "5555" }, A); ck("réinitialisation du PIN", r.s === 200);
await call("admin-comptes", "POST", { action: "actif", id: AWA, actif: true }, A);
r = await call("vendeur-login", "POST", { login: "awa", pin: "7777" }, undefined, "8.8.8.9"); ck("ancien PIN refusé après réinitialisation", r.s === 401);
r = await call("vendeur-login", "POST", { login: "awa", pin: "5555" }, undefined, "8.8.8.9"); ck("nouveau PIN accepté", r.s === 200);
r = await call("admin-comptes", "POST", { action: "actif", id: "inconnu", actif: false }, A); ck("compte inconnu", r.s === 404);
r = await call("admin-comptes", "POST", { action: "creer", login: "chef", nom: "Chef", role: "admin", pin: "246810" }, A); ck("compte admin créé", r.s === 200);
r = await call("admin-login", "POST", { login: "chef", pin: "246810" }, undefined, "7.7.7.7"); const A2 = r.b.token; ck("connexion d'un compte admin nominatif", r.s === 200 && r.b.nom === "Chef");
r = await call("admin-comptes", "GET", undefined, A2); const chef = r.b.find((c: any) => c.login === "chef");
r = await call("admin-comptes", "POST", { action: "actif", id: chef.id, actif: false }, A2); ck("auto-désactivation interdite", r.s === 400);
r = await call("admin-comptes", "POST", { action: "actif", id: chef.id, actif: false }, A); r = await call("admin-comptes", "GET", undefined, A2); ck("admin désactivé : jeton refusé", r.s === 401);
r = await call("admin-parametres", "GET", undefined, A); ck("compte principal inchangé", r.s === 200);

console.log(fails ? `\n${fails} ECHEC(S)` : "\nTOUT PASSE"); server.close(); process.exit(fails ? 1 : 0);
