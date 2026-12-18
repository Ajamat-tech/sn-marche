# SN MARKET — Rapport complet de plateforme

> **Version** : 2.0 — 8 décembre 2026  
> **Périmètre** : produit, architecture, backend, frontend, données, sécurité, tests, déploiement et passation  
> **Destinataire** : collègue technique / reprise du projet  
> **Statut** : document de travail interne. Aucun secret, token ou mot de passe de production n’est inclus.

## 1. Résumé exécutif

SN MARKET est une marketplace multiservices et multiboutiques destinée au Sénégal. La plateforme permet à un client de parcourir le catalogue de plusieurs boutiques, de composer un panier, de commander avec livraison SN MARKET, de payer par Orange Money ou Wave, puis de suivre sa commande. Les vendeurs gèrent leurs commandes, leurs statuts, leur stock et leurs offres. L’administration pilote le catalogue global, les boutiques, les comptes, les frais, les paramètres et le journal d’activité.

Le socle live actuel est fonctionnel sur la boutique historique **Maison Casa** : 1 boutique active, 76 articles actifs (72 produits et 4 packs), frais de livraison 1 000 FCFA en zone A et 1 500 FCFA en zone B. Le site public répond sur `https://ajamat-tech.github.io/sn-marche/`.

La version 2.0 applique l’identité **SN MARKET** (Brand Book v2) : logo horizontal, emblème, palette orange `#FF7800`, marron `#4A1700`, crème `#FDF2D4`, blanc crème `#FFF7E8`, icônes PWA et cache `sn-marche-cache-v32`. La plateforme est **SN MARKET**, marketplace générale multiservices et multiboutiques ; **Maison Casa** reste la première boutique partenaire, avec son propre logo et son catalogue. Le sélecteur de boutiques affiche désormais chaque boutique avec son identité visuelle, même lorsqu’une seule boutique est active.

Le rebranding est **testé localement** : tests backend et marketplace `TOUT PASSE`, syntaxe et scripts inline valides, rendu desktop/mobile et sélecteur multi-boutiques vérifiés en navigateur. Il n’est **pas encore déployé** : le live affiche toujours « Sen Marché », la migration `20261208060000_identite_sn_market.sql` n’est pas appliquée et les Edge Functions ne sont pas redéployées. Les principaux chantiers restants sont la mise en production du rebranding, la validation live avec une deuxième boutique, la création de produits par les vendeurs, la gestion des images, le paiement Wave automatique et le renforcement de l’exploitation (staging, monitoring, sauvegardes).

## 2. Positionnement et acteurs

- **Groupe** : Ajamat Business Group.
- **Filiale opératrice** : Ajamat Digitale.
- **Produit** : SN MARKET, anciennement Maison Casa, SN Marché puis Sen Marché.
- **Signature** : « Votre marché, toutes vos envies. »
- **Boutique historique** : `maison-casa`, conservée comme identifiant technique.
- **Identité plateforme** : SN MARKET, marketplace générale, logo horizontal `images/brand/sn-market-logo.svg`.
- **Identité boutique** : Maison Casa, boutique partenaire, logo `images/boutiques/maison-casa.png`.
- **Dépôt** : `Ajamat-tech/sn-marche`.
- **Projet Supabase** : `sn-marche-prod`, référence `sxnljgluhkldmztgyopk`.
- **Domaine cible** : `snmarche.sn`, achat reporté.

Acteurs prévus :

| Acteur | Usage actuel |
|---|---|
| Client | Catalogue, panier, compte, adresses, commande, paiement, suivi |
| Vendeur / staff | Commandes de sa boutique, statuts, stock, offres, alertes |
| Administrateur | Catalogue global, boutiques, comptes, frais, paramètres, journal, alertes |
| Partenaire | Réservé, non actif |
| Livreur | Réservé, non actif |

## 3. Fonctionnalités

### 3.1 Parcours client

- Catalogue chargé depuis l’API, avec cache local et catalogue de secours hors ligne.
- 72 produits et 4 packs, répartis en 9 catégories.
- Recherche, filtres par catégorie, favoris et packs composés.
- Sélecteur de boutiques avec logo, filtrage du catalogue et repli sur une icône si le logo est absent.
- Panier multi-boutiques : les articles de boutiques différentes restent dans le même panier.
- Calcul des frais selon la zone géographique : zone A à 1 000 FCFA, zone B à 1 500 FCFA par défaut, valeurs remplacées par les réglages plateforme.
- Livraison SN MARKET obligatoire et facturée **une seule fois** par commande, même avec plusieurs boutiques.
- Checkout avec nom, téléphone, adresse, heure souhaitée, géolocalisation et instructions.
- Compte client : inscription et connexion par téléphone + mot de passe, sans SMS.
- Historique des 20 dernières commandes et carnet d’adresses.
- Paiement Orange Money (USSD / QR) et Wave (déclaration manuelle d’une référence).
- File d’attente locale des commandes non confirmées par le serveur, avec nouvel essai automatique.
- Page de suivi par référence + 4 derniers chiffres du téléphone.
- PWA installable, service worker et page hors ligne.

### 3.2 Parcours vendeur

- Connexion par identifiant et PIN, avec limitation des tentatives.
- Tableau des commandes de la boutique, y compris les commandes marketplace.
- Statistiques simples : commandes à traiter, commandes du jour, chiffre d’affaires du jour.
- Changement de statut : nouvelle → préparation → livraison → livrée.
- Annulation avec motif avant livraison.
- Alertes sonores et vibration à l’arrivée d’une commande.
- Onglet **Stock** : bascule disponible / rupture.
- Onglet **Catalogue** : création et modification d’une offre à partir d’un produit plateforme.
- Une offre contient : prix, prix promotionnel facultatif, gestion du stock, quantité, disponibilité et statut (`active`, `brouillon`, `archivee`).
- Le vendeur ne crée pas encore de produit global et ne téléverse pas d’image.

### 3.3 Parcours administrateur

- Tableau de bord avec alertes et indicateurs.
- Commandes : filtres, recherche, changement de statut, annulation, retour en arrière, rétablissement.
- Catalogue : création et modification de produits et packs, prix, composition, archivage.
- Boutiques : création, modification, statut, plan, contacts, Wave/Orange Money, modes de livraison, frais, ordre d’affichage.
- Création automatique de l’organisation partenaire associée à une boutique.
- Équipe : création de comptes, réinitialisation de PIN, activation/désactivation, rattachement à une boutique.
- Journal d’activité en ajout seul, avec filtres.
- Paramètres : frais, ouverture/fermeture, message de fermeture, horaires, jours fermés.
- Export CSV des commandes.
- Alertes : connexions échouées, produits en rupture, commandes anciennes, boutique fermée.
- Vérification manuelle des paiements Wave : confirmation ou rejet avec motif.

### 3.4 Commande multi-boutiques

Le client peut ajouter des articles de plusieurs boutiques. À la validation :

1. Le frontend construit une commande principale et une sous-commande par boutique.
2. Chaque sous-commande contient les lignes avec `offre_id`, quantité et prix attendu.
3. Le serveur vérifie la boutique, son statut, ses horaires, ses modes de livraison, les offres, les prix et le stock.
4. Le serveur ajoute un seul frais plateforme à la première sous-commande ; les autres sous-commandes portent `frais_livraison_xof: 0`.
5. Le mode de livraison est `plateforme` pour toutes les sous-commandes.
6. La commande est idempotente grâce à une clé d’idempotence.
7. Une commande principale est créée avec ses sous-commandes, ses lignes et ses paiements.

Règles actuellement appliquées :

- Maximum 10 sous-commandes et 50 lignes par sous-commande.
- Une seule sous-commande par boutique.
- 10 commandes maximum par client sur 10 minutes.
- Prix, stock et frais toujours vérifiés côté serveur ; le prix du navigateur est ignoré.
- Refus si une boutique est fermée, suspendue, n’accepte pas les commandes ou n’accepte pas la livraison SN MARKET.

## 4. Architecture technique

```mermaid
flowchart LR
  C[Navigateur client / PWA] -->|HTTPS JSON| EF[Edge Functions Supabase]
  V[Espace vendeur] --> EF
  A[Espace admin] --> EF
  S[Page de suivi] --> EF
  EF -->|service_role| DB[(PostgreSQL Supabase)]
  C -->|Message de secours| WA[WhatsApp]
  C -->|Paiement manuel| PAY[Wave / Orange Money]
  GH[GitHub Pages] --> C
  EF -->|Journal| AUD[(Journal append-only)]
```

### 4.1 Frontend

- HTML, CSS et JavaScript purs, sans framework ni étape de build.
- Hébergement statique GitHub Pages.
- `config.js` centralise `API_URL` et le numéro WhatsApp.
- `main.js` contient la logique client : catalogue, boutiques, panier, compte, commandes, paiement, suivi et file d’attente.
- `vendeur.html` est autonome : login PIN, commandes, statuts, stock, catalogue.
- `admin.html` est autonome : dashboard, catalogue, boutiques, équipe, journal, paramètres.
- `suivi.html` interroge l’API avec la référence et les 4 derniers chiffres du téléphone.
- `sw.js` gère le cache PWA. Le live sert `sn-marche-cache-v31` ; la version locale prête à déployer est `sn-marche-cache-v32`. Le cache doit être incrémenté à chaque déploiement frontend.
- `manifest.json` fournit le nom, les icônes, le thème et le mode standalone.
- Les logos sont dans `images/brand/` pour SN MARKET et `images/boutiques/` pour les boutiques partenaires.

### 4.2 Backend

- Supabase Edge Functions en TypeScript, exécutées sur Deno.
- 18 fonctions métier, plus un dossier partagé `_shared`.
- Les fonctions utilisent la clé `service_role` côté serveur et ne sont jamais appelées directement par le navigateur pour lire la base.
- `verify_jwt=false` au niveau Supabase, mais chaque fonction applique sa propre authentification applicative : PIN + jeton HMAC pour les comptes, session client pour les clients.
- Les réponses JSON, les codes d’erreur métier et les messages sont en français.
- CORS contrôlé par `ALLOWED_ORIGIN`.

### 4.3 Base de données

- PostgreSQL Supabase.
- Baseline `supabase/schema.sql` : 33 tables, 3 vues, 12 fonctions, 62 clés étrangères, 95 index, 10 triggers.
- RLS activée partout, aucune policy, aucun grant direct à `anon` ou `authenticated`.
- Accès uniquement via les Edge Functions en `service_role`.
- Privilèges par défaut durcis pour les nouveaux objets.
- Le RPC v9 `creer_commande_marketplace` est déjà en place dans la baseline live ; ne pas le recréer sur une base existante.

## 5. Modèle de données

### 5.1 Identité et accès

- `comptes` : comptes staff/admin, PIN haché, rôle, activation.
- `acces`, `profils` : structures d’accès et profils.
- `login_attempts` : limitation des tentatives de connexion.
- `journal` : audit append-only.

### 5.2 Organisations et boutiques

- `organisations` : partenaire ou autre structure.
- `membres_organisation` : rattachement des comptes.
- `boutiques` : fiche publique, statut, plan, contact, livraison, frais, horaires, `logo_path`.
- `plans_boutiques`, `abonnements_boutiques` : préparation de l’offre commerciale.
- `offres_boutique` : prix et stock d’un produit pour une boutique.

### 5.3 Catalogue

- `produits` : catalogue global, prix de référence, catégorie, image, type produit/pack, actif.
- Les offres par boutique référencent `produits.id`.
- Un produit peut avoir une offre différente par boutique.
- Le prix affiché au client est le prix de l’offre, avec promotion éventuelle.

### 5.4 Commandes

- `commandes_principales` : commande client, adresse, totaux, statut, idempotence.
- `sous_commandes` : une par boutique, avec mode de livraison, frais, totaux et statut.
- `sous_commande_lignes` : lignes avec prix, quantité, remises et snapshots.
- `commande_evenements`, `sous_commande_evenements` : événements et audit.
- Les noms, SKU et prix sont snapshotés pour préserver l’historique.

### 5.5 Paiements, commissions et logistique

- `paiements` : Wave, Orange Money, autres modes, référence et statut.
- `commissions`, `reglements_commissions`, `ajustements_commissions` : préparation du modèle économique.
- `livreurs`, `livreurs_boutique`, `missions_livraison`, `missions_logistiques` : préparation de la livraison interne.
- `partenaires`, `evaluations`, `remboursements` : extensions prévues.

## 6. API Edge Functions

| Fonction | Accès | Rôle |
|---|---|---|
| `catalogue` | Public | Catalogue actif, boutiques, offres, stock, frais |
| `commande` | Public | Commande historique, vérification prix/stock/frais |
| `commande-marketplace` | Client connecté | Commande multi-boutiques via RPC v9, paiement déclaré |
| `client-compte` | Public / client | Inscription, connexion, session, profil, adresses, historique |
| `paiement-verifier` | Staff / admin | Confirmation ou rejet d’un paiement avec motif et audit |
| `vendeur-login` | PIN | Jeton vendeur signé |
| `admin-login` | PIN | Jeton admin signé |
| `vendeur-commandes` | Staff / admin | Commandes historiques et marketplace de la boutique |
| `vendeur-statut` | Staff / admin | Transitions de statut et annulation |
| `vendeur-stock` | Staff / admin | Disponibilité et rupture |
| `vendeur-catalogue` | Staff / admin | Lecture et création/modification des offres de la boutique |
| `admin-produits` | Admin | Produits et packs |
| `admin-parametres` | Admin | Frais, ouverture, horaires, jours fermés |
| `admin-boutiques` | Admin | Boutiques et organisations |
| `admin-comptes` | Admin | Comptes, PIN, activation, rattachement boutique |
| `admin-journal` | Admin | Journal d’activité |
| `admin-alertes` | Admin | Alertes opérationnelles |
| `suivi` | Public limité | Statut par référence + 4 derniers chiffres |

Points d’attention :

- `vendeur-catalogue` résout la boutique du staff via son `boutique_id`. Pour un admin, passer `?boutique_id=` en query ; le body n’est pas utilisé pour cette résolution.
- `commande-marketplace` exige un client connecté et refuse les commandes sans compte.
- Le mode de livraison accepté est `plateforme` uniquement.
- Un paiement Wave déclaré reste « non vérifié » jusqu’à l’action du staff.

## 7. Sécurité

- PIN hachés avec PBKDF2 et sel, jamais stockés en clair.
- Jetons signés HMAC-SHA256, durée 12 heures.
- Compte revérifié à chaque appel : une désactivation coupe l’accès immédiatement.
- Rôles staff/admin séparés ; un staff ne peut pas appeler une fonction admin.
- Limitation des connexions échouées : 5 tentatives sur 10 minutes.
- Prix, stock et frais vérifiés côté serveur.
- Limite de commandes et de recherches de suivi.
- CORS restrictif via `ALLOWED_ORIGIN`.
- RLS active, zéro policy, zéro grant navigateur.
- Journal en ajout seul avec triggers anti-modification.
- Aucun secret dans le dépôt ; `config.js` ne contient que l’URL publique de l’API et le numéro WhatsApp.

Risques résiduels :

- Un PIN de 4 chiffres reste faible face à un attaquant déterminé.
- Pas encore de staging, de monitoring centralisé ni de restauration complète testée.
- Pas de scan de dépendances ni de test de charge dans la CI.
- La rotation des PIN et des secrets doit être documentée et planifiée.
- Les tests E2E navigateur existent mais ne sont pas exécutés dans la CI actuelle.

## 8. État actuel

### 8.1 Live

- Site public : `https://ajamat-tech.github.io/sn-marche/` — HTTP 200.
- Manifest PWA : HTTP 200.
- Catalogue public : 1 boutique active, Maison Casa.
- 76 articles actifs : 72 produits, 4 packs, 9 catégories.
- Frais : zone A 1 000 FCFA, zone B 1 500 FCFA.
- Backend multi-boutiques déployé le 2026-12-08 : `admin-boutiques` v2, `vendeur-catalogue` v1, `commande-marketplace` v4, toutes actives.
- Frontend live encore sur l’ancienne identité : commit `67658ab`, cache `sn-marche-cache-v31`, affichage « Sen Marché ».
- Base live encore sur l’ancienne identité : `plateforme_configuration.nom_plateforme = 'Sen Marché'`, `boutiques.logo_path` non renseigné pour Maison Casa.
- Le sélecteur de boutiques live reste masqué tant que le nouveau frontend et la migration d’identité ne sont pas déployés.

### 8.2 Version locale

- Branche `main`, HEAD `bf5cdc5` ; le rebranding SN MARKET est **non commité**.
- `index.html`, `style.css`, `main.js`, `admin.html`, `vendeur.html`, `suivi.html`, `offline.html`, `manifest.json` et `sw.js` sont rebrandés.
- Cache PWA local : `sn-marche-cache-v32`, avec logo horizontal, logo Maison Casa et icône 180 px.
- Assets : `images/brand/sn-market-logo.svg`, `images/brand/sn-market-logo-sombre.svg`, `images/brand/sn-market-embleme.png`, `images/boutiques/maison-casa.png`, `icons/icon-180.png` ; `logo.png`, `logo.webp`, `icons/icon-192.png` et `icons/icon-512.png` remplacés.
- Migration locale : `20261208060000_identite_sn_market.sql`, non appliquée en production.
- `catalogue` local retourne `logo_path` ; `admin.html` affiche le logo de la boutique.
- `tests/functions` a été synchronisé manuellement pour `admin-boutiques`, `commande-marketplace` et `catalogue`.
- `supabase/config.toml` est ignoré par Git ; `config.toml.example` documente les 18 fonctions.
- `RAPPORT-SEN-MARCHE.md` reste un document local non versionné, pour éviter de publier un rapport interne dans le dépôt public.

### 8.3 Validation locale

- `run2.ts` : `TOUT PASSE`.
- `marketplace.ts` : `TOUT PASSE`, y compris catalogue vendeur et commande multi-boutiques.
- `check-inline-js.py` : scripts inline valides.
- `node --check` : `main.js`, `sw.js`, `config.js` OK.
- `manifest.json` : JSON valide.
- Navigateur local : titre, logo horizontal, palette, header crème et manifest SN MARKET vérifiés ; ancien service worker `v31` désinscrit pour éviter le cache.
- Mock multi-boutiques : Maison Casa avec logo 512 px, `Tech Plus Démo` avec icône de repli ; sélecteur visible même avec une seule boutique réelle.
- Captures desktop/mobile : header, hero, sélecteur, cartes et panier vérifiés ; la capture mobile finale est conservée dans `/data/data/com.termux/files/usr/tmp/opencode/sn-market-mock-mobile.jpeg`.
- Pages secondaires : connexion admin, connexion vendeur, suivi et hors ligne vérifiées en captures ; le logo dupliqué de la page hors ligne a été retiré.
- `bash tests/prepare.sh` n’a pas été relancé : le script utilise `rm -rf`, interdit par les consignes.
- Live : `catalogue` 200 ; `admin-boutiques` et `vendeur-catalogue` 401 sans jeton ; `commande-marketplace` 400 `format_invalide` sur payload vide. Les trois fonctions sont `ACTIVE`.
- Live frontend : `index.html`, `vendeur.html` et `admin.html` répondent 200 ; le live sert encore « Sen Marché » et le cache `v31`.
- CORS local attendu : l’API live n’autorise que `https://ajamat-tech.github.io`, d’où le test avec serveur mock local.

## 9. Déploiement

### 9.1 Prérequis

- Organisation GitHub `Ajamat-tech` et dépôt `sn-marche`.
- Projet Supabase `sn-marche-prod`.
- Token d’accès Supabase.
- Secrets Supabase : `VENDEUR_PIN_SALT`, `VENDEUR_PIN_HASH`, `ADMIN_PIN_SALT`, `ADMIN_PIN_HASH`, `TOKEN_SECRET`, `ALLOWED_ORIGIN`.
- CLI Supabase via `grun` sous Termux, ou sur une machine Linux/macOS, ou via GitHub Actions.

### 9.2 Ordre recommandé

1. Vérifier les secrets et `ALLOWED_ORIGIN`.
2. Appliquer la migration `20261208060000_identite_sn_market.sql` (`nom_plateforme = 'SN MARKET'`, logo Maison Casa).
3. Déployer `catalogue`, `admin-boutiques` et `commande-marketplace` avec les versions locales synchronisées.
4. Vérifier les fonctions avec un compte admin et un compte vendeur de test.
5. Vérifier que `sw.js` sert bien `sn-marche-cache-v32` et les nouveaux assets.
6. Déployer le frontend GitHub Pages.
7. Tester le parcours client, le sélecteur de boutiques et les logos en production.
8. Contrôler le journal, les alertes et les frais.

### 9.3 Environnement Termux

- Le binaire Supabase local est un binaire glibc. Il fonctionne via `grun` (glibc-runner) :
  `grun /data/data/com.termux/files/home/dl/supabase --version` → `3.5.0`.
- L’invocation directe du binaire échoue, car Termux utilise Bionic et ne trouve pas `/lib/ld-linux-aarch64.so.1`. `npx supabase` échoue aussi avec `Unsupported platform: android`.
- Le CLI peut donc déployer depuis Termux avec `grun`, à condition de fournir `SUPABASE_ACCESS_TOKEN` ou d’utiliser `supabase login --token`.
- Une machine Linux/macOS ou GitHub Actions reste une alternative plus robuste pour l’automatisation.
- Le token peut aussi être utilisé avec l’API Management via `curl`, mais le déploiement des fonctions est plus simple via la CLI.

## 10. Tests et qualité

### 10.1 Couverture actuelle

- `run2.ts` : backend historique, authentification, comptes, stock, statuts, journal, alertes, réinitialisation de PIN.
- `marketplace.ts` : RPC v9, commande marketplace, paiements, suivi, historique client, adresses, boutiques, catalogue vendeur, panier multi-boutiques, frais unique.
- `check-inline-js.py` : validation syntaxique des scripts inline.
- `esbuild` : compilation de contrôle des Edge Functions.
- `schema.sql` : validation sur PostgreSQL 17 via la CI.
- `e2e.cjs` : scénario navigateur Playwright présent, non exécuté dans la CI et à maintenir séparément.

### 10.2 Manques

- Pas de test de charge.
- Pas de test d’intrusion ni de scan de secrets automatisé.
- Pas de test de restauration complète.
- Pas de test de déploiement automatisé des Edge Functions.
- Pas de validation live après déploiement.

## 11. Limites et dette technique

- Création de produits réservée à l’admin ; le vendeur ne peut créer que des offres.
- Téléversement d’images non disponible depuis le vendeur ou l’admin ; les images doivent être ajoutées au dépôt.
- Attributs non alimentaires non modélisés : marque, modèle, garantie, variantes.
- Paiement Wave automatique non intégré ; vérification manuelle.
- Rôles Partner et Livreur réservés, non actifs.
- Commissions et abonnements préparés en base mais pas encore exploités dans l’interface.
- Domaine `snmarche.sn` non acheté.
- Pas de staging, monitoring ni restauration testée.
- `e2e.cjs` à réactiver et intégrer à la CI.
- Le token Supabase est maintenant stocké localement dans `~/.supabase/access-token` ; ne jamais le committer.

## 12. Feuille de route recommandée

### Priorité 0 — Mise en production

1. [Fait le 2026-12-08] Déployer `admin-boutiques`, `vendeur-catalogue` et `commande-marketplace`.
2. [Fait le 2026-12-08] Déployer le frontend avec cache `sw.js` incrémenté.
3. [Fait le 2026-12-08] Déployer l’ancien renommage « Sen Marché » (frontend, cache `sw.js` v31, migration `20261208030000_renommage_sen_marche.sql`).
4. [À faire] Déployer l’identité SN MARKET : migration `20261208060000_identite_sn_market.sql`, fonctions synchronisées, cache `sw.js` v32 et frontend GitHub Pages.
5. Créer une deuxième boutique réelle de test et valider le parcours complet.
6. Vérifier les paiements, le journal, les alertes et les frais.

### Priorité 1 — Autonomie vendeur

1. Création de produits par le vendeur, avec validation admin.
2. Téléversement d’images via Supabase Storage.
3. Gestion des variantes et attributs non alimentaires.
4. Amélioration de l’expérience de stock et de catalogue.

### Priorité 2 — Exploitation et qualité

1. Staging et préproduction.
2. Monitoring, sauvegardes et test de restauration.
3. CI E2E navigateur.
4. Rotation des secrets et audit de sécurité.
5. Tests de charge et de concurrence.

### Priorité 3 — Extensions métier

1. Commissions et abonnements boutiques.
2. Comptes Partner et Delivery.
3. Notifications push.
4. Wave automatique.
5. Fidélité, promotions et codes promo.
6. Domaine `snmarche.sn`.

## 13. Checklist de passation

- [ ] Accès au dépôt GitHub `Ajamat-tech/sn-marche`.
- [ ] Accès au projet Supabase `sn-marche-prod`.
- [ ] Token Supabase disponible et stocké hors dépôt.
- [ ] Secrets Supabase vérifiés.
- [ ] `ALLOWED_ORIGIN` à jour.
- [ ] CLI Supabase disponible sur une machine compatible.
- [ ] `supabase/config.toml` fusionné depuis `config.toml.example`.
- [ ] Fonctions nouvelles déployées.
- [ ] `sw.js` incrémenté.
- [ ] Frontend déployé.
- [ ] Parcours client multi-boutiques testé en production.
- [ ] Parcours vendeur testé avec une boutique réelle.
- [ ] Journal et alertes vérifiés.
- [ ] Sauvegarde de référence identifiée.
- [ ] Procédure de rollback documentée.

## 14. Annexe — Obtenir un token Supabase

1. Se connecter à `https://supabase.com/dashboard`.
2. Ouvrir `https://supabase.com/dashboard/account/tokens`.
3. Créer un token nommé par exemple `sn-marche-deploy-2026-12`.
4. Le limiter au projet `sn-marche-prod` (`sxnljgluhkldmztgyopk`) ou à l’organisation Ajamat.
5. Accorder :
   - **Edge Functions** : lecture et écriture ;
   - **Project settings** : lecture ;
   - **API keys** : lecture ;
   - **API key secrets** : lecture ;
   - **Edge function secrets** : lecture/écriture si les secrets sont gérés par la CLI ;
   - **Projects (account-wide)** : lecture seule si vous utilisez `supabase projects list`.
6. Définir une expiration courte, par exemple 7 à 30 jours.
7. Copier la valeur `sbp_fc...` immédiatement : elle n’est affichée qu’une fois.
8. Utiliser le token via `SUPABASE_ACCESS_TOKEN` ou `supabase login --token`.
9. Ne jamais committer le token, l’écrire dans `config.js`, le mettre dans un rapport ou le partager dans un message non sécurisé.
10. En cas de fuite, révoquer immédiatement le token dans le dashboard.

Exemple d’utilisation sur une machine compatible, ou sous Termux avec l’alias `grun` :

```bash
export SUPABASE_ACCESS_TOKEN="sbp_fc..."
alias supabase='grun /data/data/com.termux/files/home/dl/supabase'
supabase projects list
supabase functions deploy catalogue --project-ref sxnljgluhkldmztgyopk --no-verify-jwt
supabase functions deploy admin-boutiques --project-ref sxnljgluhkldmztgyopk --no-verify-jwt
supabase functions deploy vendeur-catalogue --project-ref sxnljgluhkldmztgyopk --no-verify-jwt
supabase functions deploy commande-marketplace --project-ref sxnljgluhkldmztgyopk --no-verify-jwt
```

Pour GitHub Actions, stocker la valeur dans **Settings → Secrets and variables → Actions → New repository secret**, sous le nom `SUPABASE_ACCESS_TOKEN`. Le workflow ne doit jamais afficher le token.

## 15. Fichiers de référence

| Fichier | Contenu |
|---|---|
| `CONTEXT.md` | Contexte, décisions, état et limites du projet |
| `supabase/README.md` | Déploiement backend, secrets, fonctions, sécurité |
| `supabase/schema.sql` | Baseline complète de la base |
| `supabase/config.toml.example` | Déclaration des 18 Edge Functions |
| `main.js` | Logique client, panier, commandes, compte, paiements |
| `vendeur.html` | Espace vendeur autonome |
| `admin.html` | Espace administrateur autonome |
| `suivi.html` | Suivi client |
| `sw.js` | Service worker et cache PWA |
| `images/brand/` | Logos SN MARKET clair, sombre et emblème |
| `images/boutiques/maison-casa.png` | Logo de la boutique partenaire Maison Casa |
| `supabase/migrations/20261208060000_identite_sn_market.sql` | Migration d’identité SN MARKET et logo boutique |
| `tests/run2.ts` | Tests backend historique |
| `tests/marketplace.ts` | Tests marketplace, boutiques, offres, multi-boutiques |
| `tests/server.ts` | Serveur local et base simulée |
| `.github/workflows/ci.yml` | Vérification automatique |
| `.github/workflows/pages.yml` | Déploiement GitHub Pages |

- **Avis clients commentés et modérés (2026-12-18)** : les clients peuvent joindre un commentaire facultatif (500 caractères) à leur note après livraison ; l’avis est créé `en_attente`. L’onglet admin **Avis** permet d’approuver, refuser ou masquer avec motif et journalisation (`avis.modérer`, rôles `catalogue`/`relation`). La boutique affiche jusqu’à 20 commentaires publiés dans une section dédiée, sans exposer l’identité client. Backend déployé (42/42 fonctions, migration `20261218120000_avis_moderes.sql` appliquée et historisée, sauvegarde `backups/boutique-test/avis-pre-20261218/`), 14 suites backend et validation PostgreSQL locale OK, rendu public et parcours client vérifiés en navigateur mobile local. Cache SW v69.

---

**Conclusion** : SN MARKET dispose d’un socle fonctionnel sérieux pour une marketplace multiboutiques, avec une architecture simple, une sécurité applicative cohérente et une couverture de tests backend significative. Le backend et le frontend multi-boutiques sont déployés ; l’identité SN MARKET est finalisée et testée localement, mais reste à publier. La prochaine étape critique est le déploiement du rebranding et de la migration d’identité, puis la validation live avec une deuxième boutique réelle, suivie de la création de produits par les vendeurs et du renforcement de l’exploitation.
