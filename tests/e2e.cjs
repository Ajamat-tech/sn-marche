const { chromium } = require('playwright');
const SITE = 'http://localhost:8765';
let fails = 0; const ck = (n, c, i = '') => { if (!c) fails++; console.log(c ? 'OK  ' : 'FAIL', n, i); };
(async () => {
  await fetch('http://localhost:9000/__reset');
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const errs = [];
  const mk = async () => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: true }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept()); return p; };

  // --- client
  const cl = await mk(); await cl.goto(SITE + '/index.html'); await cl.waitForTimeout(800);
  ck('client : 72 produits + 4 packs depuis le serveur', (await cl.locator('#menu .item').count()) === 72 && (await cl.locator('#packs .item').count()) === 4);

  // --- vendeur : met Oignons en rupture
  const v = await mk(); await v.goto(SITE + '/vendeur.html');
  for (const k of '4321') await v.click(`#keypad button[data-k="${k}"]`);
  await v.waitForTimeout(600);
  ck('vendeur connecté (serveur)', await v.isVisible('#app'));
  await v.click('#views button[data-view="stock"]'); await v.waitForTimeout(500);
  ck('stock : 76 lignes', (await v.locator('.stock-row').count()) === 76);
  await v.fill('#stockSearch', 'Oignons'); await v.click('.stock-row .sw'); await v.waitForTimeout(400);
  ck('stock : Oignons en rupture', (await v.locator('.sw.off').count()) === 1);

  // --- client : voit la rupture
  await cl.reload(); await cl.waitForTimeout(800);
  const card = cl.locator('#menu .item', { hasText: 'Oignons' });
  ck('client : Oignons indisponible (bouton désactivé)', (await card.locator('.cp-rupture').count()) === 1 && (await card.locator('button[data-add]').count()) === 0);
  await cl.evaluate(() => addToCart('Oignons', 400, 1));
  ck('client : ajout d\'un produit en rupture bloqué', (await cl.evaluate(() => panier.length)) === 0);

  // --- vendeur remet en stock
  await v.click('.stock-row .sw'); await v.waitForTimeout(400);

  // --- client : commande complète (prix + stock vérifiés par le serveur)
  await cl.reload(); await cl.waitForTimeout(800);
  await cl.evaluate(() => { window.open = () => ({ location: { href: '' }, close() {}, opener: null }); });
  await cl.click('#menu .item:has-text("Oignons") button[data-add]');
  await cl.click('#menu .item:has-text("Mangue") button[data-add]');
  ck('client : 2 articles au panier', (await cl.evaluate(() => panier.length)) === 2);
  await cl.fill('#clientName', 'Awa Diop'); await cl.fill('#clientPhone', '781234567');
  await cl.fill('#clientAddress', 'Sicap Liberté 6'); await cl.fill('#deliveryTime', '18:30');
  await v.evaluate(() => { window.__sons = 0; sonner = () => { window.__sons++; }; });
  await cl.evaluate(() => document.getElementById('orderForm').requestSubmit()); await cl.waitForTimeout(800);
  const numero = await cl.textContent('#orderDoneId');
  ck('client : numéro de commande affiché', /^CMD-[A-Z0-9]+$/.test(numero) && await cl.isVisible('#orderDoneModal'), numero);

  // --- vendeur : alerte sonore à la nouvelle commande, une seule fois
  await v.click('#views button[data-view="commandes"]'); await v.click('#refreshBtn'); await v.waitForTimeout(500);
  ck('vendeur : alerte sonore déclenchée', (await v.evaluate(() => window.__sons)) === 1);
  ck('vendeur : titre avec compteur', (await v.title()).startsWith('(1)'), await v.title());
  await v.click('#refreshBtn'); await v.waitForTimeout(400);
  ck('vendeur : pas de nouvelle alerte sans nouvelle commande', (await v.evaluate(() => window.__sons)) === 1);

  // --- client : suivi de commande
  const sp = await cl.context().newPage(); sp.on('pageerror', e => errs.push(e.message));
  await sp.goto(SITE + '/suivi.html?id=' + numero); await sp.waitForTimeout(800);
  ck('suivi : page remplie automatiquement', await sp.isVisible('#result') && (await sp.textContent('#rId')) === numero);
  ck('suivi : étape "Commande reçue" en cours', (await sp.locator('.steps li.now').textContent()).includes('Commande reçue'));
  await v.click('button[data-act="preparation"]'); await v.waitForTimeout(500);
  await sp.click('#form button[type=submit]'); await sp.waitForTimeout(600);
  ck('suivi : passe à "En préparation"', (await sp.locator('.steps li.now').textContent()).includes('En préparation') && (await sp.locator('.steps li.done').count()) === 1);
  await sp.fill('#tel', '0000'); await sp.click('#form button[type=submit]'); await sp.waitForTimeout(500);
  ck('suivi : mauvais chiffres -> introuvable', (await sp.textContent('#msg')).includes('introuvable') && !(await sp.isVisible('#result')));
  await v.click('#tabs button[data-f="preparation"]'); await v.click('button[data-act="livraison"]'); await v.click('#tabs button[data-f="livraison"]'); await v.click('button[data-act="livree"]'); await v.waitForTimeout(400);
  await v.click('#tabs button[data-f="nouvelle"]');
  await sp.close();

  // --- client : commande refusée quand le vendeur met un produit en rupture entre-temps
  await cl.evaluate(() => { localStorage.setItem('panier', JSON.stringify([])); });
  await cl.reload(); await cl.waitForTimeout(600);
  await cl.click('#menu .item:has-text("Mangue") button[data-add]');
  await v.click('#views button[data-view="stock"]'); await v.waitForTimeout(400);
  await v.fill('#stockSearch', 'Mangue'); await v.click('.stock-row .sw'); await v.waitForTimeout(400);
  await cl.evaluate(() => { window.open = () => ({ location: { href: '' }, close() { window.__closed = true; }, opener: null }); });
  await cl.fill('#clientName', 'Awa'); await cl.fill('#clientPhone', '781234567'); await cl.fill('#clientAddress', 'Sicap'); await cl.fill('#deliveryTime', '19:00');
  await cl.evaluate(() => document.getElementById('orderForm').requestSubmit()); await cl.waitForTimeout(900);
  ck('client : commande refusée si article en rupture', (await cl.evaluate(() => panier.length)) === 0 && (await cl.locator('#confirmationToast').textContent()).length > 0, await cl.locator('#confirmationToast').textContent());
  await v.click('.stock-row .sw'); await v.waitForTimeout(300);

  // --- vendeur voit la commande
  await v.click('#views button[data-view="commandes"]'); await v.click('#tabs button[data-f="livree"]'); await v.click('#refreshBtn'); await v.waitForTimeout(500);
  ck('vendeur : voit la commande reçue (livrée)', (await v.locator('.order').count()) === 1, await v.locator('.o-id').first().textContent());

  // --- admin
  const a = await mk(); await a.goto(SITE + '/admin.html');
  await a.fill('#pin', '4321'); await a.click('#loginForm button[type=submit]'); await a.waitForTimeout(400);
  ck('admin : PIN vendeur refusé', await a.isVisible('#login'));
  await a.fill('#pin', '654321'); await a.click('#loginForm button[type=submit]'); await a.waitForTimeout(800);
  ck('admin : connecté', await a.isVisible('#app'));
  ck('admin : KPI commandes = 1', (await a.textContent('#kN')) === '1', await a.textContent('#kCA'));
  ck('admin : top produits affiché', (await a.locator('#top tr').count()) >= 3);
  const [dl] = await Promise.all([a.waitForEvent('download'), a.click('#csvBtn')]);
  const csv = require('fs').readFileSync(await dl.path(), 'utf8');
  ck('admin : export CSV', csv.includes('Awa Diop') && csv.includes('Oignons x1') && csv.startsWith('﻿'));

  await a.click('#tabs button[data-t="cat"]'); await a.waitForTimeout(300);
  ck('admin : catalogue 76 actifs', (await a.locator('.prod').count()) === 76);
  await a.click('#addBtn'); await a.fill('#mName', 'Citron jaune'); await a.fill('#mPrice', '250'); await a.fill('#mCat', 'fruits'); await a.click('#mSave'); await a.waitForTimeout(600);
  await cl.reload(); await cl.waitForTimeout(800);
  ck('client : nouveau produit visible', (await cl.locator('#menu .item', { hasText: 'Citron jaune' }).count()) === 1);
  await a.fill('#catSearch', 'Citron jaune'); await a.click('.prod button[data-a="edit"]'); await a.fill('#mPrice', '300'); await a.click('#mSave'); await a.waitForTimeout(600);
  await cl.reload(); await cl.waitForTimeout(800);
  ck('client : prix modifié (300)', (await cl.locator('#menu .item', { hasText: 'Citron jaune' }).textContent()).includes('300 FCFA'));
  await a.click('.prod button[data-a="arch"]'); await a.waitForTimeout(600);
  await cl.reload(); await cl.waitForTimeout(800);
  ck('client : produit archivé disparu', (await cl.locator('#menu .item', { hasText: 'Citron jaune' }).count()) === 0);
  // pack
  await a.fill('#catSearch', ''); await a.click('#addBtn'); await a.selectOption('#mKind', 'pack'); await a.fill('#mName', 'Pack Test'); await a.fill('#mPrice', '3000'); await a.fill('#mCat', 'packs');
  await a.fill('#packLines .pack-line input >> nth=0', 'Oignons'); await a.click('#mSave'); await a.waitForTimeout(600);
  await cl.reload(); await cl.waitForTimeout(800);
  ck('client : nouveau pack visible (5 packs)', (await cl.locator('#packs .item').count()) === 5);

  // paramètres : frais
  await a.click('#tabs button[data-t="set"]'); await a.fill('#fA', '1200'); await a.fill('#fB', '2000'); await a.click('#saveFrais'); await a.waitForTimeout(500);
  await cl.reload(); await cl.waitForTimeout(800);
  ck('client : nouveaux frais affichés', (await cl.textContent('#delivery-fee')).includes('1200'), await cl.textContent('#delivery-fee'));
  // comptes individuels (onglet Equipe)
  await a.click('#tabs button[data-t="eq"]'); await a.waitForTimeout(400);
  await a.fill('#cNom', 'Awa'); await a.fill('#cLogin', 'awa'); await a.selectOption('#cRole', 'staff'); await a.fill('#cPin', '2468'); await a.click('#creerCompte'); await a.waitForTimeout(600);
  ck('admin : compte staff créé et listé', (await a.textContent('#comptes')).includes('awa'), await a.textContent('#comptes'));
  ck('admin : journal affiche la création', (await a.textContent('#journal')).includes('Compte créé'));
  const v2 = await mk(); await v2.goto(SITE + '/vendeur.html');
  for (const k of '4321') await v2.click(`#keypad button[data-k="${k}"]`); await v2.waitForTimeout(500);
  ck('vendeur : PIN partagé refusé (identifiant requis)', !(await v2.isVisible('#app')) && (await v2.textContent('#loginMsg')).includes('identifiant'), await v2.textContent('#loginMsg'));
  await v2.fill('#loginId', 'awa');
  for (const k of '2468') await v2.click(`#keypad button[data-k="${k}"]`); await v2.waitForTimeout(600);
  ck('vendeur : connexion avec identifiant + PIN', await v2.isVisible('#app'));
  ck('vendeur : nom affiché', (await v2.textContent('#userName')).includes('Awa'));

  // ===== centre de contrôle : commandes, alertes, boutique =====
  const API = 'http://localhost:9000/functions/v1/';
  const post = (n, body, ip) => fetch(API + n, { method: 'POST', headers: { 'content-type': 'application/json', ...(ip ? { 'x-forwarded-for': ip } : {}) }, body: JSON.stringify(body) });
  const ordre = { nom: 'Moussa Ba', tel: '779998877', adresse: 'Parcelles 12', heure: '18:30', fraisLivraison: 1200, panier: [{ name: 'Oignons', price: 400, quantity: 2 }] };
  let rr = await post('commande', { ...ordre, id: 'CMD-ADM001' }); ck('création d\'une commande de test', rr.status === 201);
  await fetch('http://localhost:9000/__age?id=CMD-ADM001&minutes=15');
  await a.click('#tabs button[data-t="dash"]'); await a.evaluate(() => chargerCommandes()); await a.waitForTimeout(600);
  ck('alerte : commande en attente depuis plus de 10 min', (await a.textContent('#alerts')).includes('en attente d\'acceptation'));
  ck('badge alertes et commandes', (await a.textContent('#badgeAlertes')) !== '' && (await a.textContent('#badgeCmd')) === '1');
  await a.click('#alerts li.go >> nth=0'); await a.waitForTimeout(300);
  ck('clic sur l\'alerte : ouvre la commande', await a.isVisible('#t-cmd') && (await a.locator('#cmdList .order').count()) === 1);

  // annulation avec motif depuis l'admin
  await a.click('#cmdList button[data-oa="annuler"]'); await a.waitForTimeout(200);
  ck('modale d\'annulation ouverte', await a.isVisible('#cancelModal'));
  await a.selectOption('#cReason', 'Client injoignable'); await a.fill('#cNote', '3 appels'); await a.click('#cOk'); await a.waitForTimeout(600);
  ck('commande retirée des nouvelles', (await a.locator('#cmdList .order').count()) === 0);
  await a.click('#cmdFilters button[data-cs="annulee"]'); await a.waitForTimeout(200);
  ck('motif affiché dans l\'onglet Annulées', (await a.textContent('#cmdList')).includes('Client injoignable : 3 appels'));
  const sp2 = await a.context().newPage(); await sp2.goto(SITE + '/suivi.html?id=CMD-ADM001'); await sp2.fill('#tel', '8877'); await sp2.click('#form button[type=submit]'); await sp2.waitForTimeout(600);
  ck('le client voit le motif sur la page de suivi', (await sp2.textContent('#rCancel')).includes('3 appels')); await sp2.close();
  await a.fill('#cmdSearch', 'Moussa'); await a.waitForTimeout(200);
  ck('recherche sur tous les statuts', (await a.locator('#cmdList .order').count()) === 1); await a.fill('#cmdSearch', '');
  await a.click('#cmdList button[data-oa="nouvelle"]'); await a.waitForTimeout(500); await a.click('#cmdFilters button[data-cs="nouvelle"]');
  ck('rétablissement d\'une commande annulée', (await a.locator('#cmdList .order').count()) === 1);

  // alerte de rupture prolongée + connexions échouées
  await post('vendeur-login', { pin: '0000' }, '8.8.8.8'); // PIN vendeur faux (le PIN est 2468)
  const tokV = (await (await post('vendeur-login', { login: 'awa', pin: '2468' }, '7.7.7.7')).json()).token;
  await fetch(API + 'vendeur-stock', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tokV }, body: JSON.stringify({ id: 'mangue', disponible: false }) });
  await fetch('http://localhost:9000/__age?produit=mangue&jours=4');
  for (let i = 0; i < 3; i++) await post('admin-login', { pin: '000000' }, '8.8.8.8');
  await a.click('#tabs button[data-t="dash"]'); await a.evaluate(() => chargerAlertes()); await a.waitForTimeout(500);
  const al = await a.textContent('#alerts');
  ck('alerte : rupture de plus de 3 jours', al.includes('Mangue'));
  ck('alerte : tentatives de connexion admin échouées', al.includes('connexion administrateur'));
  await fetch(API + 'vendeur-stock', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tokV }, body: JSON.stringify({ id: 'mangue', disponible: true }) });

  // fermeture de la boutique depuis le tableau de bord
  ck('boutique ouverte au départ', (await a.textContent('#shopState')).includes('ouverte'));
  await a.click('#shopToggle'); await a.waitForTimeout(700);
  ck('boutique fermée (admin)', (await a.textContent('#shopState')).includes('fermée'));
  await cl.reload(); await cl.waitForTimeout(800);
  ck('client : bandeau boutique fermée', await cl.isVisible('#shopClosed'));
  await cl.evaluate(() => { addToCart('Oignons', 400, 1); openQrModal(); }); await cl.waitForTimeout(300);
  ck('client : paiement bloqué boutique fermée', !(await cl.evaluate(() => document.getElementById('qrModal').classList.contains('active'))));
  await a.click('#shopToggle'); await a.waitForTimeout(700);
  ck('boutique rouverte (admin)', (await a.textContent('#shopState')).includes('ouverte'));
  await cl.reload(); await cl.waitForTimeout(800);
  ck('client : bandeau masqué après réouverture', !(await cl.isVisible('#shopClosed')));

  // horaires de livraison et jours fermés depuis les paramètres
  await a.click('#tabs button[data-t="set"]');
  await a.fill('#msgFermeture', 'Fermé pour le week-end'); await a.fill('#hDebut', '09:00'); await a.fill('#hFin', '20:00');
  const jourUtc = await a.evaluate(() => new Date().getUTCDay());
  await a.locator(`#days input[value="${jourUtc}"]`).check(); await a.click('#saveBoutique'); await a.waitForTimeout(700);
  await cl.reload(); await cl.waitForTimeout(800);
  ck('jour fermé : bandeau avec le message', (await cl.isVisible('#shopClosed')) && (await cl.textContent('#shopClosed')).includes('Fermé pour le week-end'));
  await a.locator(`#days input[value="${jourUtc}"]`).uncheck(); await a.click('#saveBoutique'); await a.waitForTimeout(700);
  await cl.reload(); await cl.waitForTimeout(800);
  ck('client : heure de livraison limitée 09:00-20:00', (await cl.getAttribute('#deliveryTime', 'min')) === '09:00' && (await cl.getAttribute('#deliveryTime', 'max')) === '20:00');
  await cl.fill('#clientName', 'T'); await cl.fill('#clientPhone', '781234567'); await cl.fill('#clientAddress', 'Sicap');
  await cl.evaluate(() => { document.getElementById('deliveryTime').value = '22:00'; });
  ck('client : le champ heure bloque 22:00 (validation du navigateur)', await cl.evaluate(() => document.getElementById('deliveryTime').validity.rangeOverflow));
  await cl.evaluate(() => { addToCart('Oignons', 400, 1); handleOrderSubmit({ preventDefault() {} }); }); await cl.waitForTimeout(400);
  ck('client : contrôle JavaScript aussi (heure hors plage)', (await cl.locator('#confirmationToast').textContent()).includes('09:00') && (await cl.evaluate(() => panier.length)) > 0);
  await a.fill('#hDebut', '23:00'); await a.fill('#hFin', '08:00'); await a.click('#saveBoutique'); await a.waitForTimeout(500);
  ck('admin : horaires incohérents refusés', (await a.textContent('#toast')).includes('Horaires invalides'));
  await a.fill('#hDebut', '08:00'); await a.fill('#hFin', '21:00'); await a.click('#saveBoutique'); await a.waitForTimeout(500);

  // ===== paiement Wave guidé =====
  await cl.reload(); await cl.waitForTimeout(800);
  await cl.evaluate(() => { window.open = () => ({ location: { href: '' }, close() {}, opener: null }); addToCart('Oignons', 400, 1); });
  const attendu = await cl.evaluate(() => calculerTotal() + deliveryFee);
  await cl.evaluate(() => toggleCart()); await cl.waitForTimeout(400);
  await cl.click('#waveBtn'); await cl.waitForTimeout(200);
  ck('Wave : modale avec le montant exact', (await cl.isVisible('#waveModal')) && (await cl.textContent('#waveAmount')).includes(String(attendu)), await cl.textContent('#waveAmount'));
  await cl.fill('#waveRef', 'ab'); await cl.click('#waveConfirm'); await cl.waitForTimeout(200);
  ck('Wave : référence trop courte refusée', (await cl.locator('#confirmationToast').textContent()).includes('invalide') && (await cl.isVisible('#waveModal')));
  await cl.fill('#waveRef', 't_abc12345'); await cl.click('#waveConfirm'); await cl.waitForTimeout(200);
  ck('Wave : référence enregistrée, modale fermée', !(await cl.isVisible('#waveModal')) && (await cl.evaluate(() => paiementDeclare && paiementDeclare.ref)) === 'T_ABC12345');
  await cl.fill('#clientName', 'Fatou Sow'); await cl.fill('#clientPhone', '771112233'); await cl.fill('#clientAddress', 'Mermoz'); await cl.fill('#deliveryTime', '10:00');
  await cl.evaluate(() => document.getElementById('orderForm').requestSubmit()); await cl.waitForTimeout(900);
  const liste = await (await fetch(API + 'vendeur-commandes?limit=10', { headers: { authorization: 'Bearer ' + tokV } })).json();
  const cw = liste.find(c => c.nom === 'Fatou Sow');
  ck('Wave : la commande enregistre la référence', cw && cw.paiement && cw.paiement.ref === 'T_ABC12345' && cw.total === attendu, JSON.stringify(cw && cw.paiement));
  await a.click('#tabs button[data-t="cmd"]'); await a.click('#cmdRefresh'); await a.waitForTimeout(500);
  ck('admin : référence Wave affichée sur la commande', (await a.textContent('#cmdList')).includes('T_ABC12345'));
  await cl.reload(); await cl.waitForTimeout(600);
  await cl.evaluate(() => { addToCart('Oignons', 400, 1); ouvrirModaleWave(500); document.getElementById('waveRef').value = 'REF12345'; confirmerPaiementWave(); });
  await cl.evaluate(() => { addToCart('Mangue', 300, 1); });
  await cl.fill('#clientName', 'X'); await cl.fill('#clientPhone', '771112233'); await cl.fill('#clientAddress', 'Y'); await cl.fill('#deliveryTime', '10:00');
  await cl.evaluate(() => document.getElementById('orderForm').requestSubmit()); await cl.waitForTimeout(500);
  ck('Wave : paiement déclaré écarté si le montant ne correspond plus au panier', (await cl.locator('#confirmationToast').textContent()).includes('Refaites le paiement') && (await cl.evaluate(() => paiementDeclare)) === null);
  await a.screenshot({ path: process.env.SHOT_A }); await v.screenshot({ path: process.env.SHOT_V });
  console.log('erreurs JS :', JSON.stringify(errs)); ck('aucune erreur JavaScript', errs.length === 0);
  console.log(fails ? fails + ' ECHEC(S)' : 'TOUT PASSE'); await b.close(); process.exit(fails ? 1 : 0);
})();
