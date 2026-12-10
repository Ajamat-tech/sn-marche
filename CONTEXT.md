# SN MARKET (plateforme) / Maison Casa (boutique partenaire) – Contexte du projet

> À lire en premier à chaque session. Objectif : ne pas relire tout le code ni redemander ce qui est déjà décidé.
> Mettre à jour la section "État" à la fin de chaque session.

## Présentation
Marketplace multiservices et multiboutiques pour le Sénégal, réunissant commerçants, clients, livreurs, partenaires et administration centrale. La première boutique partenaire est Maison Casa (courses à Dakar : légumes, fruits, poisson, viande, produits secs, packs repas).
Signature : « Votre marché, toutes vos envies. » Commande envoyée par WhatsApp ; paiement Orange Money (USSD / QR) ou Wave (lien marchand). Livraison Zone A / Zone B.
Développeur : Ajamat Tech (travaille en français). Déploiement : GitHub Pages + Supabase.

## Règles impératives (préférences de l'utilisateur)
- **Deux identités distinctes** : **SN MARKET** est la plateforme (marketplace générale, logo principal, accueille toutes les catégories et regroupe plusieurs vendeurs) ; **Maison Casa** est la première boutique partenaire (logo propre, catalogue de courses, vend ses produits aux clients). Ne jamais utiliser le logo Maison Casa comme logo de la plateforme, ni l'inverse.
- **Plateforme : SN MARKET** (décision 2026-12-08 ; anciens noms Maison Casa, SN Marché, Sen Marché). Signature : « Votre marché, toutes vos envies. » Positionnement : marketplace multiservices et multiboutiques. La boutique historique `maison-casa` reste la première boutique partenaire ; le slug boutique et la référence Supabase sont conservés. Dépôt GitHub : `Ajamat-tech/sn-marche` ; URL live : `https://ajamat-tech.github.io/sn-marche/`. Charte : Brand Book v2 (orange #FF7800, marron #4A1700, crème #FDF2D4, blanc crème #FFF7E8 ; Playfair Display pour les titres, Montserrat pour le reste via Google Fonts, mis en cache par sw.js). Logos : `images/brand/sn-market-logo.svg` (plateforme), `images/boutiques/maison-casa.png` (boutique). Icônes PWA = emblème SN sur fond crème.
- **Aucun émoji dans l'application** (HTML, JS, toasts, messages WhatsApp, commentaires visibles). Tout doit rester professionnel.
- **Icônes : Font Awesome 6.5.1 (Free) uniquement**, via CDN cdnjs (`fa-solid`, `fa-regular`, `fa-brands`). Jamais de caractères Unicode décoratifs (✓ ↻ ⌫ etc.).
- Textes de l'interface en français.
- JS/HTML/CSS purs, sans framework ni étape de build.

## Nommage (décision 2026-12-07, identité finale 2026-12-08)
- **Groupe** : Ajamat Business Group.
- **Filiale opératrice** : Ajamat Tech (conception d'applications, sites web et infrastructure technique).
- **Produit** : SN MARKET, namespace produit `sn-marche`.
- **`maison-casa`** : identifiant historique de la première boutique partenaire, pas le nom de la plateforme.
- **Cible technique** : organisation GitHub `Ajamat-tech`, dépôt `sn-marche`, projet Supabase `sn-marche-prod`, domaine `snmarche.sn` (achat reporté).
- Les noms de fonctions et d'API restent stables ; un préfixe `sn-marche-` pourra être introduit plus tard avec des alias.
- **Mention** : « SN MARKET, une plateforme éditée par Ajamat Tech, filiale de Ajamat Business Group. »
- **Statut (2026-12-07)** : projet Supabase renommé `sn-marche-prod` (référence `sxnljgluhkldmztgyopk` inchangée). Dépôt transféré dans l'organisation `Ajamat-tech` et renommé `sn-marche` ; URL live `https://ajamat-tech.github.io/sn-marche/` (ancienne URL `.../maison-casa/` en 404). `ALLOWED_ORIGIN` mis à jour vers `https://ajamat-tech.github.io`. Achat de domaine reporté.

## Carte des fichiers
| Fichier | Rôle |
|---|---|
| `index.html` | Page client (catalogue, panier, paiement) |
| `main.js` | Toute la logique client : produits (`produits`), packs (`packs`), panier, favoris, géoloc, frais, commande, paiements |
| `style.css` | Styles client |
| `vendeur.html` | Espace vendeur autonome : PIN, commandes, statuts, catalogue/offres de la boutique, onglet Stock (ruptures), alerte sonore (WebAudio + vibration, rappel 60 s, bouton son) |
| `config.js` | **Configuration unique** : `API_URL` (Supabase) et numéro WhatsApp, lue par toutes les pages |
| `suivi.html` | Suivi de commande client (numéro + 4 derniers chiffres du téléphone, frise de statut, actualisation 20 s) |
| `a-propos.html`, `mentions-legales.html`, `conditions.html`, `confidentialite.html` | Pages d'information autonomes (styles `accueil.css`), liens de pied de page |
| `admin.html` | Espace administrateur autonome : PIN, tableau de bord, catalogue (produits/packs/prix/archivage), boutiques (création/statut/contacts), frais, équipe, export CSV |
| `sw.js` | Service worker (cache `sn-marche-cache-vN`, **incrémenter N à chaque déploiement**) |
| `offline.html`, `manifest.json`, `icons/`, `images/` | PWA et médias |
| `supabase/` | Backend : `schema.sql` (baseline live v9), `seed.sql`, `functions/` (22 fonctions + `_shared/`), `migrations/`, `scripts/hash-pin.mjs`, `scripts/audit-securite.sql`, `scripts/generate-schema.py`, `scripts/validate-schema.py`, `README.md` |
| `tests/` | Tests : base simulée + serveur local (`prepare.sh`, `run2.ts`, `marketplace.ts`, `e2e.cjs`) ; backend et marketplace v9 couverts |
| `.github/workflows/` | `pages.yml` (déploiement) et `ci.yml` (syntaxe JS, scripts inline, Edge Functions, migrations) |

## Constantes clés (`main.js`)
- `API_URL` (vide = mode local sans serveur) ; `API_ENABLED` en découle.
- `WHATSAPP_NUMBER`, `OM_NUMBER`, `WAVE_PAYMENT_LINK`.
- `DELIVERY_FEES` : valeurs par défaut 1000 / 1500, remplacées par les frais plateforme du serveur (réglables dans l'admin) ; zone B si latitude < 14.72 (à valider métier). Un seul frais SN MARKET par commande, même multi-boutiques.
- Catalogue : `PRODUITS_DEFAUT` / `PACKS_DEFAUT` (secours hors ligne) ; en mode serveur, `produits` et `packs` viennent de `/catalogue` (cache `localStorage.catalogue_cache`). Les boutons Ajouter utilisent `data-add` (pas de nom dans les `onclick`).

## Modèle de commande (envoyé à l'API et stocké en local sous `localStorage.commandes`)
`{ id: "CMD-XXXX", date (ISO), nom, tel, adresse, heure, lat, lng, panier: [{name, price, quantity}], sousTotal, fraisLivraison, total, statut }`
Statuts : `nouvelle` → `preparation` → `livraison` → `livree` (ou `annulee`).

## API (Edge Functions Supabase)
Base : `API_URL` = `https://<ref>.supabase.co/functions/v1`, renseignée **uniquement dans `config.js`** (vide = mode local).
- Public : `GET /boutiques` (boutiques actives, id = slug), `GET /catalogue` (`?b=<slug>` optionnel), `POST /commande` (historique, prix/stock/frais vérifiés), `GET /suivi?id=&tel=` (4 derniers chiffres), `POST /client-compte` (inscription/connexion/session/profil/adresses).
- Client connecté (Bearer) : `GET|POST /client-compte`, `GET /client-compte?commandes=1` (profil, adresses, 20 dernières commandes), `GET /client-commandes` (même historique, isolé par client), `POST /commande-marketplace` (RPC v9, paiement déclaré).
- Vendeur ou admin (Bearer) : `GET /vendeur-commandes?limit=`, `POST /vendeur-statut`, `POST /vendeur-stock {id, disponible}`, `GET|POST /vendeur-catalogue` (offres de la boutique), `POST /vendeur-produit` (créer/modifier/archiver ses produits), `POST /vendeur-image {data}` (photo), `POST /paiement-verifier {paiement_id, statut, motif?}`.
- Admin (Bearer) : `GET|POST /admin-comptes` (créer, pin, actif, boutique), `GET|POST /admin-boutiques` (créer/modifier une boutique et son organisation, horaires/jours fermés), `GET /admin-journal?limit=&action=`, `GET|POST /admin-produits`, `GET|POST /admin-parametres`, `GET /admin-alertes` (connexions échouées, ruptures, nouvelles commandes).
- `POST /vendeur-statut {id, statut, motif?}` : le motif n'est conservé que pour `annulee` et est renvoyé par `/vendeur-commandes` et `/suivi`.
- `GET /catalogue` renvoie aussi `boutique {ouvert_maintenant, message, debut, fin, jours_fermes}` ; `POST /commande` refuse (409 `boutique_fermee`, 400 `creneau_invalide`) selon ces réglages. Jours et heures = heure du Sénégal (UTC).
- Connexion : `POST /vendeur-login {login, pin}` et `POST /admin-login {login?, pin}` -> `{token, nom, role}`. Jeton = {sub, nom, role} ; le compte est revérifié en base à chaque appel (désactivation immédiate). Sans `login` : admin = compte principal (PIN en secret), vendeur = ancien PIN partagé, valable seulement tant qu'aucun compte staff n'existe.

## Pièges connus
- Les images accentées ont été renommées en ASCII le 2026-12-07 (`mais.jpg`, `clementine.webp`, etc.) et `produits.img` a été mis à jour ; certains noms avec espaces restent (`pomme de terre.jpg`) mais fonctionnent sur GitHub Pages.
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
- Schéma live v9 : 33 tables, 3 vues, 12 fonctions ; `comptes` (login, nom, role staff|admin, PIN haché, actif) et `journal` (append-only par déclencheur). Rôles `partner` et `livreur` réservés, non actifs.
- Profils : `staff` (commandes, statuts, stock), `admin` (tout). `verifyActeur(req, roles, db)` remplace l'ancien `verifyToken`. `journaliser()` dans `_shared/journal.ts` : appelé par statut, stock, produits, réglages, comptes, connexions.
- Machine à états (`vendeur-statut`) : nouvelle > préparation > livraison > livrée ; annulation avant livraison avec motif obligatoire ; retours en arrière et rétablissement : admin seulement ; mise à jour conditionnelle (409 `conflit`).
- Admin : onglet Équipe (comptes + journal). Vendeur : champ identifiant + PIN, nom affiché. `admin-pin` supprimé.
- Tests : `run2.ts` (backend historique) et `marketplace.ts` (RPC v9, paiements, suivi, historique client, adresses, admin boutiques, panier multi-boutiques et frais plateforme unique) passent sur la base simulée ; `e2e.cjs` couvre le navigateur. `schema.sql` est validé localement par `scripts/validate-schema.py`.

## Audit V11 : correctifs P0 appliqués (v12)
- Serveur injoignable : WhatsApp part quand même, mais la modale dit "Transmise par WhatsApp" (pas "enregistrée"), sans lien de suivi ; la commande est mise en file (`localStorage.commandes_en_attente`, même numéro) et renvoyée toutes les 30 s / au retour du réseau, puis la modale passe à "Commande envoyée".
- `POST /commande` idempotent : même numéro renvoyé = 200 `{deja:true}` sans doublon.
- Zone de livraison calculée côté serveur (latitude < 14.72 = B, sinon A) ; tarif client différent = 409 `frais_modifies`.
- CORS : `ALLOWED_ORIGIN` obligatoire, sinon aucun navigateur autorisé (`ALLOW_ANY_ORIGIN=1` réservé aux tests).
- Paiement Wave affiché "déclaré (non vérifié)". P1 fait (voir ci-dessus). Reste P2 à P5 : partenaires, livreurs, collaborateurs, finance.

## État (2026-12-08)
Backend live sur le projet Supabase `sxnljgluhkldmztgyopk` (projet renommé `sn-marche-prod`) ; frontend GitHub Pages.
- **Phase 1 en cours de clôture** : auth staff/admin, isolation boutique, machine à états, stock, journal, vérification manuelle des paiements Wave, marketplace multi-boutiques et espace client sont en place.
- **Fonctions** : 22 Edge Functions dans le dépôt, dont `commande`, `commande-marketplace`, `client-compte`, `client-commandes`, `boutiques`, `catalogue`, `paiement-verifier`, `vendeur-*`, `admin-*`, `suivi`. Toutes en `verify_jwt=false` avec authentification applicative. `admin-boutiques` et `vendeur-catalogue` ajoutées et déployées le 2026-12-08 ; `vendeur-image` v1 et `vendeur-produit` v1 déployées le 2026-12-10 avec `vendeur-catalogue` v3, `catalogue` v9 et `commande` v9 (v7 puis v8 lors des déploiements intermédiaires). `boutiques` v1 et `client-commandes` v1 déployées le 2026-12-10 (commit `e3f3738`).
- **Déploiements backend du 2026-12-07** : `commande` v5, `vendeur-stock` v5, `admin-alertes` v4, `client-compte` v2 ; vérification live `commande` → 409 `frais_modifies` sur frais falsifiés, aucune insertion.
- **Base** : 33 tables publiques, RLS active partout, 0 policy, 0 grant `anon`/`authenticated`/`PUBLIC`, 0 fonction exécutable par ces rôles, 0 fonction `SECURITY DEFINER`. Privilèges par défaut de `postgres` durcis ; audit via `supabase/scripts/audit-securite.sql`.
- **E2E validé** : commande marketplace, paiement Wave déclaré, vérification staff, rejet avec motif, réouverture admin, stock, suivi, nettoyage complet des données de test.
- **Migrations** : `20261207190000_phase1_paiement_verification.sql`, `20261207193000_phase1_legacy_boutique.sql`, `20261207200000_phase2_nom_plateforme.sql`, `20261207233000_phase1_images_ascii.sql` et `20261208030000_renommage_sen_marche.sql` appliquées ; RPC v9 `creer_commande_marketplace` déjà en place, ne pas réappliquer. Migration `20261208060000_identite_sn_market.sql` : `nom_plateforme = 'SN MARKET'` et `logo_path` de `maison-casa` (passé ensuite en `.webp`) ; **appliquée en production le 2026-12-09** avec `20261209090000_categories_boutiques.sql` et `20261209091000_logo_maison_casa_webp.sql`.
- **CI** : `.github/workflows/ci.yml` vérifie la syntaxe JS, les scripts inline, les Edge Functions, les tests backend/marketplace et les noms de migrations.
- **Baseline schéma** : `supabase/schema.sql` reconstruit l'état live v9 (33 tables, 3 vues, 12 fonctions, 62 FK, 95 index, 10 triggers), généré par `scripts/generate-schema.py` et validé localement par `scripts/validate-schema.py` (PostgreSQL jetable) ; régénéré le 2026-12-10 après les migrations vendeur et jour/heure.
- **Wave automatique** : non fait ; nécessite une clé API Wave Business. Le flux manuel (déclaré → vérifié/rejeté) est le mode supporté.
- **Dettes Phase 1** : pas de staging, monitoring ni restauration testée ; rôles `partner`/`livreur` réservés ; écart d'affichage des paiements legacy.
- **Phase 2 Client (déployée le 2026-12-07)** : historique des 20 dernières commandes et carnet d'adresses (ajout, suppression, utilisation au checkout) dans la modale compte ; fonction `client-compte` v2 et frontend GitHub Pages (commit `29602ed`).
- **Renommage plateforme (2026-12-07, historique)** : SN Marché, signature « Le marché du Sénégal, à portée de main. » ; `plateforme_configuration.nom_plateforme` mis à jour en base, frontend et PWA rebrandés, mention légale Ajamat Tech, images ASCII, visuels placeholder SN Marché, cache SW v29. La boutique `maison-casa`, la référence Supabase et les noms de fonctions restent inchangés ; le dépôt GitHub est désormais `Ajamat-tech/sn-marche`.
- **Renommage intermédiaire (2026-12-08, commit `67658ab`, historique)** : « SN Marché » devient « Sen Marché » dans le frontend, l'admin, l'espace vendeur, la PWA, les messages, le schéma et le rapport. Ce nom est abandonné le même jour (déjà pris par une autre plateforme). Les identifiants techniques `sn-marche` et `maison-casa` restent inchangés ; le live affiche encore Sen Marché tant que le nouveau rebranding n'est pas déployé.
- **Identité finale SN MARKET (2026-12-08, local)** : la plateforme devient **SN MARKET** avec le kit de marque v2 fourni. Logos SVG clair/sombre, emblème, icônes PWA 180/192/512, palettes `#FF7800` / `#4A1700` / `#FDF2D4` / `#FFF7E8`, en-tête crème, logo horizontal, signature « Votre marché, toutes vos envies. », cache SW v32. La boutique **Maison Casa** conserve sa propre identité et son logo (`logo_path`), affiché dans le sélecteur de boutique. Migration `20261208060000_identite_sn_market.sql` préparée ; frontend, fonctions et tests modifiés localement, **pas encore commités ni déployés**.
- **Validation rebranding (2026-12-08, local)** : `run2.ts` et `marketplace.ts` passent `TOUT PASSE`, `node --check` et scripts inline valides, manifest JSON valide. Rendu navigateur desktop/mobile vérifié ; sélecteur multi-boutiques testé sur API mock (Maison Casa avec logo, `Tech Plus Démo` avec icône de repli). L’ancien service worker v31 a été désinscrit localement. Rapport de passation renommé `RAPPORT-SN-MARKET.md` et exports HTML/PDF dans `/storage/emulated/0/Download/SN-MARKET-Rapport-Complet.*`. Aucun commit ni déploiement effectué.
- **Suite** : l'onboarding multi-boutiques et la création de produits vendeur sont fonctionnels ; reste la Phase 2 fidélité, Partner, Delivery, Staff, Admin.

- **Onboarding multi-boutiques (2026-12-08)** : onglet admin **Boutiques** + fonction `admin-boutiques` ; création d'une organisation partenaire et d'une fiche boutique (slug, activité, contacts, Wave/OM, statut, plan, modes de livraison, frais), activation/suspension, et rattachement d'un compte vendeur à une boutique. Le site public propose un sélecteur de boutiques, filtre le catalogue par boutique et gère un panier multi-boutiques. La livraison SN MARKET est obligatoire pour toutes les boutiques et facturée une seule fois par commande (frais plateforme, portés par la première sous-commande). Le vendeur crée et modifie ses offres (prix, stock, disponibilité, statut) depuis l’onglet **Catalogue** à partir des produits plateforme. Limite levée le 2026-12-10 : le vendeur crée ses propres produits et téléverse ses photos (`vendeur-produit`, `vendeur-image`).
- **P0 multi-boutiques (2026-12-09, déployé le 2026-12-10, commit `e3f3738`)** : commission boutique créée automatiquement à la création de la sous-commande (`20261209230000_commissions_marketplace.sql`), annulée avec la commande ; journal rattaché à `boutique_id`, y compris les créations de commande marketplace ; alertes admin des nouvelles commandes ; `admin-boutiques` accepte horaires, jours fermés, message de fermeture et les alias de modes `livraison`/`retrait` (normalisés en `plateforme`/`boutique`). `/client-commandes` expose l’historique isolé du client connecté. Migrations `20261209220000_annulation_marketplace.sql` et `20261209230000_commissions_marketplace.sql` appliquées en production dans cet ordre ; `boutiques` v1 et `client-commandes` v1 déployées, avec 12 fonctions déployées ou redéployées au total (`commande-marketplace` v6, `client-compte` v4, `vendeur-statut` v7, `admin-boutiques` v4, `admin-alertes` v6, `admin-comptes` v6, `vendeur-stock` v7, `vendeur-catalogue` v2, `paiement-verifier` v3, `catalogue` v8) ; 20/20 fonctions actives en `verify_jwt=false` avec authentification applicative. `marketplace.ts` et `run2.ts` passent `TOUT PASSE` ; E2E production validé sur `boutique-test` (commandes de test annulées, stock restitué, boutique remise suspendue, aucune donnée supprimée), dump natif restauré et vérifié en local (33 tables, 292 lignes identiques).

- **Produits vendeur + photos (2026-12-10, déployé)** : migration `20261210120000_produits_vendeur.sql` appliquée (colonne `produits.boutique_proprietaire_id`, index partiel, bucket public `produits-images` 700 Ko, WebP/JPEG/PNG) ; nouvelles fonctions `vendeur-image` v1 et `vendeur-produit` v1, `vendeur-catalogue` v3, et filtrage des produits privés dans `catalogue` v9 et `commande` v7. Le vendeur crée ses produits, les photos sont redimensionnées en WebP côté navigateur et téléversées dans le dossier de sa boutique (slug), puis archivage sans suppression. Backups avant migration : `/data/data/com.termux/files/home/backups/boutique-test/vendeur-20261210T023807Z` (dump logique, 33 tables, SHA256 `89b4364f84d9412eb3a5459dfc42369a9920cf51497464a41c685e8edc22ac2f`). Vérifications : `tests/produits.test.mjs` OK ; création + photo + offre + commande marketplace + annulation + stock restitué ; isolation Maison Casa (GET absent, POST 404) ; image SVG/HTML en PNG refusée 415, >700 Ko 413, URL externe/autre boutique 400 ; produit privé sans offre absente du catalogue public ; 22/22 fonctions en `verify_jwt=false` ; CORS `https://ajamat-tech.github.io`. Branche `vendeur-produits` fusionnée dans `main` le 2026-12-10 (commit de fusion `4c500b4`).

- **Multi-boutiques (2026-12-08, commit `3da35fa`)** : `admin-boutiques` + onglet admin Boutiques, affectation d'un compte à une boutique, livraison plateforme unique et panier client multi-boutiques. UI testée sur API mock : création de `Tech Plus`, compte `techplus` rattaché, sélection `Tech Plus Démo` / `Maison Casa`, deux lignes panier, frais unique 1000 FCFA et total 1850 FCFA. `vendeur-catalogue` validé en navigateur avec `Tech Browser` : création puis modification d'une offre Oignons (prix 470, promo 450, stock 8), statut archivé masqué du catalogue public. `run2.ts` et `marketplace.ts` passent `TOUT PASSE`, `esbuild`, `node --check` et les scripts inline aussi. Le CLI Supabase fonctionne sous Termux via `grun /data/data/com.termux/files/home/dl/supabase` (`3.5.0`) ; l'appel direct du binaire et `npx supabase` échouent. Backend déployé le 2026-12-08 : `admin-boutiques` v1, `vendeur-catalogue` v1, `commande-marketplace` v3, actives et vérifiées. Frontend publié par GitHub Pages (commit `3da35fa`, cache SW v30) ; `index.html`, `vendeur.html` et `admin.html` live contiennent les nouvelles interfaces. Vérification live : catalogue 200, 76 articles, aucune erreur console hors géolocalisation. Le token est stocké dans `~/.supabase/access-token`.

- **Accueil SN Market (2026-12-09, déployé)** : nouvelle accueil autonome multi-boutiques (`index.html`, `accueil.css/js`, `images/accueil/`), ancien catalogue renommé `boutique.html?b=<slug>` avec redirection vers l'accueil si aucune boutique, bandeau boutique (logo, quartier, ouvert/fermé) et URL mémorisée. Catégories d'accueil : migrations `20261208060000_identite_sn_market.sql`, `20261209090000_categories_boutiques.sql` et `20261209091000_logo_maison_casa_webp.sql` appliquées et historisées ; champ `categories` dans `catalogue` et `admin-boutiques` ; cases à cocher dans l'admin. Frontend fusionné sur `main` (commit `68258ed`, cache SW v34) et publié par GitHub Pages après ajout de `boutique.html`/`accueil.*` au workflow Pages ; fonctions `catalogue`, `admin-boutiques` et `commande-marketplace` redéployées. Vérifications live : accueil 2 boutiques, filtres catégorie, logos, `?b=`, redirection slug inconnu et cache v33 uniques OK. Tests `run2.ts`/`marketplace.ts` `TOUT PASSE`, syntaxe, scripts inline et esbuild OK ; commande de test validée sur mock. **Aucune commande de test créée en production.**

- **Finitions boutique + catégories photo (2026-12-09, déployé)** : `boutique-polish.css` ajouté après `style.css` ; en-tête ramené à une ligne avec retour « Boutiques », onglets et filtres sur une seule ligne sans barre visible, point vert/gris sur l'onglet actif, infos boutique compactées sous les onglets, hero mobile réduit (196 px total) et nom de boutique en fond crème/orange hors alimentation, packs génériques remplacés par une icône sobre, badge « Indisponible » discret, panier flottant sans chevauchement des prix. Accueil : 5 tuiles catégories photo (`images/accueil/cat-*.webp`), grille 5/3/2 colonnes et filtre conservé. Commit `8c5f94d`, cache SW v35, workflow Pages `48394326578` réussi. Vérifications live mobile 390 px et desktop : assets 200, commande mock complète `MC-A9DD7825F400` (panier vidé, suivi OK), `run2.ts` et `marketplace.ts` `TOUT PASSE`, syntaxe et scripts inline valides. Aucun changement backend ; **aucune commande de test créée en production**.

- **Accueil v5 (2026-12-10, déployé)** : section « Comment ça marche ? » avec onglets Client/Partenaire accessibles au clavier (`#partenaire`), quatre pages d'information (`a-propos.html`, `mentions-legales.html`, `conditions.html`, `confidentialite.html`) et liens de pied de page. Adapté au dépôt live : logos `images/brand/...`, navigation `suivi.html`/boutiques conservée (pas de `client.js` ni `commandes.html`), aucun changement de `main.js`/`boutique.html` ni du chargement `/catalogue`. Cache SW v36, précache des 4 pages et workflow Pages mis à jour. Vérifications locales (API mockée, desktop 1280 px et mobile 390 px) : `node --check`, scripts inline, liens/ancres et assets OK ; onglets souris et clavier, ancre `index.html#partenaire`, cache v36 ; aucune erreur console ni débordement. Fusionné dans `main` le 2026-12-10 (commit `3f4c6e9`) et déployé avec le correctif panier.

- **Correctif panier mobile + jour de livraison (2026-12-10, déployé)** : le panneau `#cart` utilise `100dvh` avec `max-height`, safe-area, défilement tactile et `overscroll-behavior` ; les champs date/heure sont à 16 px pour éviter le zoom iOS et le bouton panier flottant est neutralisé quand le panier est ouvert. Ajout du champ **Jour de livraison** (`input type=date`, aujourd'hui par défaut) dans la boutique, avec validation locale et serveur. Migration `20261210160000_date_heure_livraison.sql` appliquée (`commandes.date_livraison`, `commandes_principales.date_livraison` et `heure_livraison`) ; la RPC marketplace reste inchangée, `commande-marketplace` écrit le créneau du parent après l'appel via `cle_idempotence`. Fonctions live : `commande-marketplace` v7, `commande` v9 (v9 redéployée après fusion pour conserver le filtrage des produits privés), `vendeur-commandes` v8, `suivi` v6 ; 22/22 fonctions actives en `verify_jwt=false`. Le vendeur, l'admin et le suivi affichent le jour et l'heure choisis. Merge `3f4c6e9`, commit de test mock `8efa031`, push `main`, workflow Pages `48467350017` réussi, cache SW v37. Vérifications : `run2.ts` et `marketplace.ts` `TOUT PASSE`, `produits.test.mjs` OK, syntaxe et scripts inline valides ; live mobile 390 px : date préremplie, panier défilable jusqu'au bouton Fermer, pas de débordement horizontal, SW v37, pages d'information 200 ; aucune commande de test créée en production.

- **Informations légales (2026-12-10, déployé)** : éditeur, directeur de publication et responsable du traitement **Aba Diedhiou (Ajamat Tech)** ; siège **Parcelle Assainie, Dakar, Sénégal** ; téléphone **+221 78 103 37 96**, WhatsApp **+221 76 206 36 29**, e-mail **ajamatholding@gmail.com** ; commandes et journaux conservés **30 jours**, sauf obligation légale plus longue. Commit `ee321f7`, Pages réussi. Restent à fournir : forme juridique, NINEA et RCCM.

- **Contact commandes (2026-12-10, déployé)** : le WhatsApp de commande passe de `+221 78 103 37 96` à **+221 76 206 36 29** dans `config.js`, `main.js`, `accueil.js` et `a-propos.html` ; cache SW v38, workflow Pages `48470755793`, commit `78fd68c`. Le téléphone `+221 78 103 37 96` reste le contact du responsable du traitement.

Fonctionnalités restantes (par effort) :
- Petit : fiche client par téléphone ; renommer les images sans accents (et la colonne `img`).
- Moyen : rapports avancés ; codes promo ; quantités au poids (kg).
- Gros : comptes Partner/Delivery ; message WhatsApp automatique ; notifications push ; paiement Wave automatique (clé d'API).
