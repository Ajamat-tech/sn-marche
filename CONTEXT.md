# Maison Casa (ancien nom : Sama Panier Ndougou) – Contexte du projet

> À lire en premier à chaque session. Objectif : ne pas relire tout le code ni redemander ce qui est déjà décidé.
> Mettre à jour la section "État" à la fin de chaque session.

## Présentation
PWA de courses en ligne pour Dakar (légumes, fruits, poisson, viande, produits secs, packs repas).
Commande envoyée par WhatsApp ; paiement Orange Money (USSD / QR) ou Wave (lien marchand). Livraison Zone A / Zone B.
Développeur : Ajamat (travaille en français). Déploiement prévu : GitHub Pages + Supabase.

## Règles impératives (préférences de l'utilisateur)
- **Nom de la boutique : Maison Casa** (remplace "Sama Panier Ndougou", renommé le 2026-12-05). Charte : Brand Book v1 appliquée (orange #F7931A, marron #542000, crème #FFF3DF, vert #548044 ; Playfair Display pour les titres, Montserrat pour le reste via Google Fonts, mis en cache par sw.js). Icônes PWA = symbole sans texte sur fond orange plein.
- **Aucun émoji dans l'application** (HTML, JS, toasts, messages WhatsApp, commentaires visibles). Tout doit rester professionnel.
- **Icônes : Font Awesome 6.5.1 (Free) uniquement**, via CDN cdnjs (`fa-solid`, `fa-regular`, `fa-brands`). Jamais de caractères Unicode décoratifs (✓ ↻ ⌫ etc.).
- Textes de l'interface en français.
- JS/HTML/CSS purs, sans framework ni étape de build.

## Carte des fichiers
| Fichier | Rôle |
|---|---|
| `index.html` | Page client (catalogue, panier, paiement) |
| `main.js` | Toute la logique client : produits (`produits`), packs (`packs`), panier, favoris, géoloc, frais, commande, paiements |
| `style.css` | Styles client |
| `vendeur.html` | Espace vendeur autonome : PIN, commandes, statuts, onglet Stock (ruptures), alerte sonore (WebAudio + vibration, rappel 60 s, bouton son) |
| `config.js` | **Configuration unique** : `API_URL` (Supabase) et numéro WhatsApp, lue par toutes les pages |
| `suivi.html` | Suivi de commande client (numéro + 4 derniers chiffres du téléphone, frise de statut, actualisation 20 s) |
| `admin.html` | Espace administrateur autonome : PIN, tableau de bord, catalogue (produits/packs/prix/archivage), frais, PIN vendeur, export CSV |
| `sw.js` | Service worker (cache `maison-casa-cache-vN`, **incrémenter N à chaque déploiement**) |
| `offline.html`, `manifest.json`, `icons/`, `images/` | PWA et médias |
| `supabase/` | Backend : `schema.sql`, `seed.sql`, `functions/` (13 fonctions + `_shared/`), `scripts/hash-pin.mjs`, `README.md` (déploiement pas à pas) |
| `tests/` | Tests : base simulée + serveur local des vraies fonctions (`prepare.sh`, `run2.ts`, `e2e.cjs`). Voir l'en-tête de `prepare.sh` |

## Constantes clés (`main.js`)
- `API_URL` (vide = mode local sans serveur) ; `API_ENABLED` en découle.
- `WHATSAPP_NUMBER`, `OM_NUMBER`, `WAVE_PAYMENT_LINK`.
- `DELIVERY_FEES` : valeurs par défaut 1000 / 1500, remplacées par celles du serveur (réglables dans l'admin) ; zone B si latitude < 14.72 (à valider métier).
- Catalogue : `PRODUITS_DEFAUT` / `PACKS_DEFAUT` (secours hors ligne) ; en mode serveur, `produits` et `packs` viennent de `/catalogue` (cache `localStorage.catalogue_cache`). Les boutons Ajouter utilisent `data-add` (pas de nom dans les `onclick`).

## Modèle de commande (envoyé à l'API et stocké en local sous `localStorage.commandes`)
`{ id: "CMD-XXXX", date (ISO), nom, tel, adresse, heure, lat, lng, panier: [{name, price, quantity}], sousTotal, fraisLivraison, total, statut }`
Statuts : `nouvelle` → `preparation` → `livraison` → `livree` (ou `annulee`).

## API (Edge Functions Supabase)
Base : `API_URL` = `https://<ref>.supabase.co/functions/v1`, renseignée **uniquement dans `config.js`** (vide = mode local).
- Public : `GET /catalogue`, `POST /commande` (prix, stock et frais vérifiés côté serveur), `GET /suivi?id=&tel=` (4 derniers chiffres).
- Vendeur ou admin (Bearer) : `GET /vendeur-commandes?limit=`, `POST /vendeur-statut`, `POST /vendeur-stock {id, disponible}`.
- Admin (Bearer) : `GET|POST /admin-comptes` (créer, pin, actif), `GET /admin-journal?limit=&action=`, `GET|POST /admin-produits`, `GET|POST /admin-parametres` (frais, boutique_ouverte, message_fermeture, horaire_debut/fin, jours_fermes ; POST partiel), `GET /admin-alertes`.
- `POST /vendeur-statut {id, statut, motif?}` : le motif n'est conservé que pour `annulee` et est renvoyé par `/vendeur-commandes` et `/suivi`.
- `GET /catalogue` renvoie aussi `boutique {ouvert_maintenant, message, debut, fin, jours_fermes}` ; `POST /commande` refuse (409 `boutique_fermee`, 400 `creneau_invalide`) selon ces réglages. Jours et heures = heure du Sénégal (UTC).
- Connexion : `POST /vendeur-login {login, pin}` et `POST /admin-login {login?, pin}` -> `{token, nom, role}`. Jeton = {sub, nom, role} ; le compte est revérifié en base à chaque appel (désactivation immédiate). Sans `login` : admin = compte principal (PIN en secret), vendeur = ancien PIN partagé, valable seulement tant qu'aucun compte staff n'existe.

## Pièges connus
- Les noms d'images contiennent des accents et espaces (`maïs.jpg`, `pomme de terre.jpg`) : risque sur GitHub Pages. À renommer à terme (modifier `main.js` en même temps).
- Les `onclick` inline utilisent les noms de produits : éviter les apostrophes dans les noms ou échapper.
- `showToast(msg, type)` : types `success` (défaut), `error`, `warning`, `info`. Ne pas y mettre d'émoji.
- Le PIN local de test (`LOCAL_PIN`) de `vendeur.html` n'est valable qu'en mode local. Jamais en production.

## Test rapide (sans rien installer)
```
python3 -m http.server 8765      # dans ce dossier
node --check main.js             # syntaxe
```
Parcours à vérifier : ajout panier, panier vide bloqué, favoris, commande, puis `vendeur.html` (PIN) → la commande apparaît.
Contrôle "pas d'émoji" : rechercher les caractères hors lettres/ponctuation courantes dans `*.html`, `main.js`.

## Conseils pour économiser du temps et des tokens
1. Ne pas relire `main.js` en entier : utiliser `grep -n` sur le nom de fonction (`handleOrderSubmit`, `renderProduits`, `showToast`…).
2. Ne pas lister les 83 images ; seul le dossier `images/` compte.
3. Modifier par petites éditions ciblées plutôt que de réécrire un fichier.
4. Tester avec Playwright en local plutôt que de décrire le résultat.
5. Une seule livraison finale (zip) par lot de modifications.

## Comptes, rôles, journal, statuts (v13, audit P1)
- Schéma v5 : tables `comptes` (login, nom, role staff|admin, PIN haché, actif) et `journal` (append-only par déclencheur). Rôles `partner` et `livreur` réservés, non actifs.
- Profils : `staff` (commandes, statuts, stock), `admin` (tout). `verifyActeur(req, roles, db)` remplace l'ancien `verifyToken`. `journaliser()` dans `_shared/journal.ts` : appelé par statut, stock, produits, réglages, comptes, connexions.
- Machine à états (`vendeur-statut`) : nouvelle > préparation > livraison > livrée ; annulation avant livraison avec motif obligatoire ; retours en arrière et rétablissement : admin seulement ; mise à jour conditionnelle (409 `conflit`).
- Admin : onglet Équipe (comptes + journal). Vendeur : champ identifiant + PIN, nom affiché. `admin-pin` supprimé.
- Tests : `run2.ts` (backend) et `e2e.cjs` (navigateur) mis à jour et passent.

## Audit V11 : correctifs P0 appliqués (v12)
- Serveur injoignable : WhatsApp part quand même, mais la modale dit "Transmise par WhatsApp" (pas "enregistrée"), sans lien de suivi ; la commande est mise en file (`localStorage.commandes_en_attente`, même numéro) et renvoyée toutes les 30 s / au retour du réseau, puis la modale passe à "Commande envoyée".
- `POST /commande` idempotent : même numéro renvoyé = 200 `{deja:true}` sans doublon.
- Zone de livraison calculée côté serveur (latitude < 14.72 = B, sinon A) ; tarif client différent = 409 `frais_modifies`.
- CORS : `ALLOWED_ORIGIN` obligatoire, sinon aucun navigateur autorisé (`ALLOW_ANY_ORIGIN=1` réservé aux tests).
- Paiement Wave affiché "déclaré (non vérifié)". P1 fait (voir ci-dessus). Reste P2 à P5 : partenaires, livreurs, collaborateurs, finance.

## État (2026-12-05, fin de session 5)
Fait et testé (backend avec base simulée : plus de 85 vérifications ; navigateur client + vendeur + admin + suivi + Wave : 60) :
- Site client : catalogue dynamique, ruptures, commande validée par le serveur, numéro de commande, bandeau "boutique fermée", heure de livraison limitée, lien "Suivi".
- **Paiement Wave guidé** : le bouton Wave ouvre une modale (montant exact, bouton Copier, bouton Ouvrir Wave via `WAVE_PAYMENT_LINK`, saisie de la référence de transaction). La référence est envoyée avec la commande (`paiement {mode:"wave", ref}`), écartée si le panier change, affichée au vendeur et à l'admin, exportée dans le CSV. Le vendeur vérifie le montant dans son application Wave. Colonnes `paiement_mode` / `paiement_ref` (schéma v4).
- Vendeur : PIN, commandes, statuts, stock, alerte sonore, motif d'annulation.
- Suivi client avec motif d'annulation.
- Admin centre de contrôle : tableau de bord (boutique, alertes, KPI), commandes (annulation avec motif), catalogue, paramètres (boutique, horaires, jours fermés, frais, PIN vendeur), export CSV.

Paiement Wave automatique (non fait) : nécessite une clé d'API Wave Business (portail, section développeur) ; le lien marchand seul ne permet ni montant pré-rempli (non documenté par Wave) ni confirmation automatique. Prévoir 2 fonctions (création de session de paiement `POST https://api.wave.com/v1/checkout/sessions`, réception de la confirmation), clé stockée en secret Supabase, jamais dans le site.

Reste à faire par l'utilisateur : créer le projet Supabase, `schema.sql` (v1 à v4) puis `seed.sql`, générer les PIN, déployer les 12 fonctions, mettre `API_URL` dans `config.js` (voir `supabase/README.md`). Jamais exécuté sur un vrai Supabase.

Fonctionnalités restantes (par effort) :
- Petit : journal d'activité ; fiche client par téléphone ; renommer les images sans accents (et la colonne `img`).
- Moyen : rapports avancés ; codes promo ; envoi d'images produits (Storage) ; quantités au poids (kg).
- Gros : comptes multiples avec droits ; message WhatsApp automatique (API WhatsApp Business) ; notifications push ; paiement Wave automatique (clé d'API).
