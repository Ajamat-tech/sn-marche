# SN Market — Architecture du Partner Dashboard

Statut : **conception documentaire**. Aucun code, aucune migration et aucun déploiement ne sont réalisés par ce document.

## 1. Objet et périmètre

Le Partner Dashboard est l'espace de gestion des organisations partenaires de SN Market. Il permet à une organisation de piloter ses boutiques, son catalogue, son stock, ses commandes, ses clients dans le strict nécessaire, ses finances et règlements, ses promotions, sa vitrine, ses avis, son équipe, son assistance et ses notifications.

Le périmètre est complet. Les lots L2 à L10 décrivent un ordre de livraison, pas une réduction de périmètre : aucun module n'est désactivé ou reporté pour cette raison.

Il ne remplace pas :

- l'administration SN Market, qui garde la gouvernance, la validation, les plans, les litiges, les relevés et les règlements de commission ;
- l'espace client ;
- l'espace livreur ;
- l'espace vendeur existant, qui reste en service jusqu'à parité fonctionnelle.

Le Partner Dashboard est une page statique du même dépôt, servie avec les mêmes Edge Functions et la même base PostgreSQL. Il n'y a pas de SaaS séparé, pas de second backend et pas de duplication de la base.

## 2. Contraintes structurantes

1. **Lot 1 déjà engagé.** Les étapes 0 à 2 sont livrées : socle multi-boutiques, matrice de 22 permissions `partenaire.*`, tests et verrouillage des frontières. Les étapes 3 à 7 du prompt initial restent à réaliser : migration `membres_organisation`, authentification partenaire, permissions, `admin-partenaires`, tests. Le Lot 1 correspond à L2 dans la roadmap ; il n'est pas « non détaillé ».
2. **Authentification maison.** Les jetons sont signés HMAC-SHA256 et les PIN sont vérifiés avec PBKDF2. Un jeton `partner` n'est accepté que par une fonction qui demande explicitement `["partner"]`. Un jeton partenaire ne peut donc pas appeler les fonctions `vendeur-*` actuelles, qui exigent `["staff", "admin"]`.
3. **Portée par boutique dans l'existant.** `comptes.boutique_id` lie un compte staff à une seule boutique. Les fonctions `vendeur-*` supposent souvent cette boutique unique. Le Partner Dashboard raisonne au niveau de l'organisation et de ses boutiques.
4. **Identité partenaire tranchée (D1).** `membres_organisation` utilisera `compte_id -> comptes(id)`. L'option `auth_user_id` et la table de correspondance ne sont pas retenues.
5. **Rôles tranchés (D2).** `membres_organisation.role` est limité aux 8 rôles cibles : `proprietaire`, `responsable`, `acquisition`, `catalogue`, `relation`, `logistique`, `finance`, `lecture`. La table est vide ; la contrainte est remplacée sans table de correspondance des anciens rôles.
6. **Aucun reversement (D8).** Les clients paient directement la boutique ; SN Market ne détient pas les fonds des partenaires. Aucune table, permission ou fonction de reversement n'est prévue. Les tables `releves_commission` et `reglements_commissions` concernent la commission due par la boutique à la plateforme.
7. **Fonctions par abonnement non exploitées (D11).** `plans_boutiques.fonctionnalites` existe mais n'est pas appliqué aujourd'hui. Le relevé de l'existant est documenté dans `DECISIONS_OUVERTES.md` ; aucune grille n'est proposée et aucune activation n'est appliquée sans accord.
8. **Configuration par organisation.** L'activation d'un module se fait par une table de configuration par organisation, lisible côté serveur, sans redéploiement. Une variable d'environnement seule n'est pas suffisante.
9. **Aucune donnée réelle à exposer inutilement.** Les clients, téléphones, adresses et historiques sont limités au nécessaire de la commande et de la livraison.

## 3. Principes d'architecture

- **Un seul produit, plusieurs surfaces.** Le Partner Dashboard est une nouvelle surface du produit existant, pas une réécriture.
- **Le serveur décide.** Chaque requête partenaire est authentifiée, la portée organisation/boutique est résolue côté serveur, la permission est vérifiée côté serveur. Le front n'est jamais une barrière de sécurité.
- **Zéro accès direct aux tables.** Le front appelle des Edge Functions. La clé de service reste côté serveur et n'apparaît jamais dans le dépôt ni dans le code front.
- **Moindre privilège.** Un rôle ne voit que les modules et les actions de sa matrice ; un partenaire ne voit que les boutiques de son organisation.
- **Réutilisation des règles métier.** Les règles de stock, variantes, commandes, commissions et avis sont extraites dans des services partagés ou appelées via des adaptateurs. Elles ne sont pas réécrites dans le Partner Dashboard.
- **Compatibilité descendante.** `vendeur.html` et les fonctions `vendeur-*` restent opérationnels jusqu'à la bascule. Les nouvelles fonctions `partenaire-*` sont additives.
- **Progressive enhancement.** Le dashboard fonctionne sans framework, avec des modules JavaScript natifs et un rendu serveur minimal. Les écrans critiques restent utilisables sur mobile et en connexion lente.
- **Traçabilité.** Toute action sensible est journalisée avec l'acteur, l'organisation, la boutique, l'action, la ressource et l'état avant/après.

## 4. Acteurs et rôles

### 4.1 Acteurs

| Acteur | Accès | Rôle |
|---|---|---|
| Administration SN Market | `admin.html`, fonctions `admin-*` | Valide les organisations, crée l'organisation et le premier propriétaire, gère les plans, les litiges, les déclarations de paiement et les règlements de commission via `admin-commissions`. |
| Propriétaire partenaire | Partner Dashboard | Portée organisation, membres, finances, paramètres, toutes les boutiques de l'organisation. |
| Membre partenaire | Partner Dashboard | Portée limitée par son rôle ; toutes les boutiques de son organisation (D3). |
| Staff vendeur existant | `vendeur.html` | Continue d'utiliser les fonctions `vendeur-*` jusqu'à la migration. |
| Client | Site public | Ne voit que les données publiques de la boutique et ses propres commandes. |
| Livreur | `livreur.html` | Ne voit que les missions qui lui sont affectées. |

### 4.2 Rôles partenaires et couverture des modules

La source de vérité est la matrice validée du Lot 1 (`docs/lot1/LOT1_MATRICE_PARTENAIRE.md`), qui contient 22 permissions `partenaire.*` :

| Rôle | Permissions | Accès clés |
|---|---:|---|
| `proprietaire` | 22 | Toutes les permissions, dont `organisation.encaissement` et `equipe.gerer`. |
| `responsable` | 20 | Tout sauf `organisation.encaissement` et `equipe.gerer`. |
| `acquisition` | 5 | Tableau, organisation (voir), boutiques (voir, modifier), catalogue (voir). |
| `catalogue` | 9 | Tableau, organisation (voir), boutiques (voir), catalogue (voir, modifier), stock (voir, gérer), avis (voir, signaler). |
| `relation` | 12 | Tableau, organisation (voir), boutiques (voir, exploiter), catalogue (voir), stock (voir), commandes (voir, gérer), livraison (voir), avis (voir, répondre, signaler). |
| `logistique` | 10 | Tableau, organisation (voir), boutiques (voir, exploiter), catalogue (voir), stock (voir), commandes (voir, gérer), livraison (voir, gérer). |
| `finance` | 5 | Tableau, organisation (voir), boutiques (voir), commandes (voir), finance (voir). |
| `lecture` | 10 | Tableau, organisation (voir), boutiques (voir), catalogue (voir), stock (voir), commandes (voir), livraison (voir), avis (voir, signaler), équipe (voir). |

### 4.3 Matrice v2 proposée — à valider avant tout code

Les 22 permissions ci-dessus restent inchangées. La v2 ajoute les permissions dédiées aux modules qui n'en avaient pas, ainsi que la déclaration de paiement partenaire. Elle ne contient aucune permission de reversement.

Nouvelles permissions proposées :

| Permission v2 | Objet |
|---|---|
| `partenaire.clients.voir` | Lire les clients rattachés aux commandes des boutiques de l'organisation, sans export. |
| `partenaire.clients.modifier` | Corriger les informations de contact autorisées et ajouter une note interne. |
| `partenaire.promotions.voir` | Lire les promotions et leur état. |
| `partenaire.promotions.gerer` | Créer, modifier, activer ou arrêter une promotion. |
| `partenaire.assistance.voir` | Lire les demandes d'assistance de l'organisation. |
| `partenaire.assistance.creer` | Ouvrir une demande et répondre dans son fil. |
| `partenaire.notifications.voir` | Lire ses notifications et celles de l'organisation. |
| `partenaire.notifications.gerer` | Gérer ses préférences et marquer comme lu. |
| `partenaire.finance.declarer_paiement` | Déclarer un paiement de commission avec référence, date et preuve ; crée une déclaration à vérifier, sans régler aucun relevé. |

Répartition proposée par rôle :

| Permission v2 | `proprietaire` | `responsable` | `acquisition` | `catalogue` | `relation` | `logistique` | `finance` | `lecture` |
|---|---|---|---|---|---|---|---|---|
| `partenaire.clients.voir` | oui | oui | non | non | oui | oui | non | non |
| `partenaire.clients.modifier` | oui | oui | non | non | oui | non | non | non |
| `partenaire.promotions.voir` | oui | oui | oui | oui | oui | non | non | oui |
| `partenaire.promotions.gerer` | oui | oui | oui | oui | non | non | non | non |
| `partenaire.assistance.voir` | oui | oui | oui | oui | oui | oui | oui | oui |
| `partenaire.assistance.creer` | oui | oui | oui | oui | oui | oui | oui | non |
| `partenaire.notifications.voir` | oui | oui | oui | oui | oui | oui | oui | oui |
| `partenaire.notifications.gerer` | oui | oui | oui | oui | oui | oui | oui | oui |
| `partenaire.finance.declarer_paiement` | oui | oui | non | non | non | non | oui | non |
| **Total v2** | **31** | **29** | **11** | **15** | **19** | **15** | **10** | **14** |

Correction documentaire : `partenaire.clients.voir` est retirée à `acquisition`, `finance` et `lecture` (moindre privilège). Les totaux ci-dessus en tiennent compte.

Cette matrice est une proposition soumise à validation. Aucune permission n'est ajoutée au code, à la migration ou à `permissions.ts` avant l'accord écrit.

### 4.4 Correspondance modules demandés / permissions

| Module | Permission(s) v2 | Statut |
|---|---|---|
| Vue d'ensemble | `partenaire.tableau.voir` + permissions de lecture des données | Existante |
| Commandes | `partenaire.commandes.voir`, `partenaire.commandes.gerer`, `partenaire.livraison.voir`, `partenaire.livraison.gerer` | Existantes |
| Produits et catalogue | `partenaire.catalogue.voir`, `partenaire.catalogue.modifier` | Existantes |
| Stocks | `partenaire.stock.voir`, `partenaire.stock.gerer` | Existantes |
| Clients | `partenaire.clients.voir`, `partenaire.clients.modifier` | Proposition v2 |
| Finances | `partenaire.finance.voir` | Existante |
| Règlements | `partenaire.finance.voir`, `partenaire.finance.declarer_paiement` | Lecture existante ; déclaration proposée v2 |
| Statistiques | `partenaire.tableau.voir` + permissions de lecture | Existante |
| Promotions | `partenaire.promotions.voir`, `partenaire.promotions.gerer` | Proposition v2 |
| Vitrine | `partenaire.boutiques.modifier`, `partenaire.organisation.modifier`, `partenaire.boutiques.exploiter` | Existantes |
| Avis | `partenaire.avis.voir`, `partenaire.avis.repondre`, `partenaire.avis.signaler` | Existantes ; colonnes de réponse validées D9 |
| Équipe | `partenaire.equipe.voir`, `partenaire.equipe.gerer` | Existantes ; `equipe.gerer` réservée au propriétaire |
| Assistance | `partenaire.assistance.voir`, `partenaire.assistance.creer` | Proposition v2 |
| Notifications | `partenaire.notifications.voir`, `partenaire.notifications.gerer` | Proposition v2 |
| Journal | `partenaire.journal.voir` | Existante |

Aucun contrôle n'est dupliqué dans le front sans contrôle serveur correspondant.

### 4.5 Portées

- **Portée organisation :** membres, paramètres, finances consolidées, règlements, assistance, notifications, accès à toutes les boutiques de l'organisation.
- **Portée boutique (toutes les boutiques de l'organisation, D3) :** produits, stocks, commandes, clients, avis, vitrine, statistiques, promotions.
- **Portée personnelle :** profil, préférences, sessions, notifications personnelles.
- **D3 :** tout membre autorisé voit toutes les boutiques de son organisation. L'abstraction `boutiquesAutorisees` est conservée pour permettre plus tard une restriction par membre sans réécrire les endpoints.

## 5. Modèle de données existant

### 5.1 Tables principales

| Table | Rôle | Portée |
|---|---|---|
| `organisations` | Entité juridique ou commerciale partenaire. | Organisation |
| `boutiques` | Vitrine et point de vente, rattachée à une organisation. | Boutique |
| `membres_organisation` | Appartenance d'un compte à une organisation et rôle cible. | Organisation |
| `comptes` | Identité applicative, PIN, rôle technique, `boutique_id`. | Compte |
| `partenaires` | Table historique, non exploitée par les flux actuels. | À clarifier |
| `plans_boutiques` | Plans, commissions et fonctionnalités déclaratives. | Boutique |
| `organisation_configuration` | Configuration d'activation des modules par organisation, à créer. | Organisation |
| `produits` | Catalogue global. | Plateforme |
| `offres_boutique` | Offre d'une boutique pour un produit, prix, stock. | Boutique |
| `product_variants` | Variantes et stock par variante. | Boutique/produit |
| `commandes` | Commande principale. | Client/plateforme |
| `sous_commandes` | Part boutique d'une commande. | Boutique |
| `sous_commande_lignes` | Lignes de la sous-commande. | Boutique |
| `commissions` | Commission plateforme sur une sous-commande. | Boutique |
| `releves_commission` | Relevés de commissions dus par la boutique. | Boutique |
| `reglements_commissions` | Règlements de commissions. | Boutique |
| `abonnements_boutiques` | Abonnements des boutiques. | Boutique |
| `evaluations` | Avis et notes. | Boutique/client/livreur |
| `journal` | Journal append-only des actions. | Boutique ou globale |

### 5.2 Relations

```text
organisations 1 ─── N boutiques 1 ─── N offres_boutique ─── N product_variants
       │                    │
       │                    ├── N sous_commandes ─── N sous_commande_lignes
       │                    ├── N commissions ─── N releves_commission ─── N reglements_commissions
       │                    ├── N evaluations
       │                    ├── N abonnements_boutiques
       │                    └── N journal
       ├── N membres_organisation ─── 1 comptes (compte_id)
       └── N organisation_configuration
```

### 5.3 Constats à intégrer

- `boutiques.organisation_id` est `NOT NULL` et référence `organisations(id)`. Une boutique appartient toujours à une organisation.
- `admin-boutiques` crée aujourd'hui **une organisation par boutique**. Le modèle permet plusieurs boutiques par organisation, mais l'administration ne sait pas encore rattacher une nouvelle boutique à une organisation existante.
- `membres_organisation` est vide en production et n'est utilisé par aucun flux. Les 5 organisations et 5 boutiques n'ont aucun membre.
- `membres_organisation` a une contrainte `UNIQUE (organisation_id, user_id)`, une FK `organisation_id` en `ON DELETE CASCADE` et une FK `user_id` vers `auth.users` en `ON DELETE CASCADE`. La migration de l'étape 3 remplace `user_id` par `compte_id -> comptes(id)` et la contrainte de rôle par les 8 rôles cibles, sans table de correspondance.
- `comptes.boutique_id` reste le rattachement staff historique. Pour un partenaire, il ne détermine pas la portée.
- `evaluations` ne possède pas de colonne de réponse partenaire. D9 valide l'ajout de `reponse`, `repondue_at`, `repondu_par` ; l'historique est dans le journal.
- `journal` ne possède pas de colonne `organisation_id`. D10 valide son ajout avec reprise et index.
- `journal` est append-only par trigger : `public.journal_interdit()` lève `Le journal est en ajout seul` et le trigger `journal_no_update` interdit `DELETE` et `UPDATE`.
- `plans_boutiques.fonctionnalites` existe mais n'est lu par aucun flux. `admin-boutiques` valide seulement le code du plan ; `creer_commande_marketplace` lit seulement `commission_pct`.
- Aucune table de reversement partenaire n'existe et aucune n'est prévue. Les règlements concernent les relevés de commission dus à la plateforme.

## 6. Résolution de la portée partenaire

### 6.1 Chaîne d'authentification cible

```text
Requête HTTP
  → verifyActeur(req, ["partner"], db)
  → jeton valide, compte actif, rôle technique "partner"
  → résolution des appartenances actives dans membres_organisation par compte_id
  → sélection de l'organisation active (une seule par défaut)
  → résolution de boutiquesAutorisees (toutes les boutiques de l'organisation en D3)
  → sélection de la boutique active parmi ces boutiques
  → contrôle de la permission partenaire.* pour le rôle
  → contrôle de la portée de la ressource
  → service métier partagé
  → réponse filtrée
```

### 6.2 Règles

1. Le jeton partenaire ne porte pas l'organisation comme source de vérité. Il identifie le compte ; le serveur résout les appartenances par `compte_id`.
2. Toute requête portant sur une boutique vérifie que `boutique.organisation_id` correspond à l'organisation active et que la boutique appartient à `boutiquesAutorisees`.
3. Toute requête portant sur une ressource fille (commande, produit, avis, commission, déclaration) vérifie la chaîne de rattachement jusqu'à l'organisation.
4. Un identifiant de boutique ou d'organisation fourni par le client est une **demande**, jamais une autorisation.
5. Si le compte appartient à plusieurs organisations, l'interface propose un sélecteur d'organisation. La valeur active est stockée côté client pour l'affichage, mais revérifiée à chaque requête.
6. Si le compte appartient à une organisation sans boutique active, l'interface affiche un état vide explicite et n'appelle pas les modules boutique.
7. Un compte partenaire désactivé ou retiré d'une organisation perd l'accès immédiatement, même si son jeton n'est pas expiré.

### 6.3 Identité partenaire

D1 est tranchée : `membres_organisation.compte_id` référence `comptes(id)`. `auth_user_id` n'est pas utilisé pour les partenaires et aucune table `comptes_organisations` n'est créée.

## 7. Architecture frontend

### 7.1 Fichiers proposés

| Fichier | Rôle |
|---|---|
| `partenaire.html` | Coque de l'application, point d'entrée, navigation et vues. |
| `partenaire.css` | Styles du dashboard, importe les jetons de `docs/design/TOKENS.md`. |
| `partenaire.js` | Authentification, routage, état, appels API, rendu. |
| `manifest-partenaire.json` | Manifest PWA propre au Partner Dashboard. |
| `sw.js` | Mise à jour du service worker existant pour le shell partenaire. |

Le dépôt place ses pages et scripts à la racine (`admin.html`, `vendeur.html`, `livreur.html`, `seller-dashboard.js`, etc.). Le Partner Dashboard suit cette convention pour rester déployable sans build.

### 7.2 Découpage interne de `partenaire.js`

- `api.js` : `fetch` avec jeton, gestion `401/403`, normalisation des erreurs, `AbortController`.
- `session.js` : stockage du jeton en `sessionStorage`, expiration, déconnexion, rafraîchissement des appartenances.
- `router.js` : routes par hash (`#/accueil`, `#/commandes`, `#/produits`, `#/stock`, `#/clients`, `#/finances`, `#/reglements`, etc.), historique, garde de route.
- `store.js` : état léger (organisation active, boutique active, profil, permissions, configuration des modules, données de la vue).
- `ui.js` : composants (carte, badge, tableau, modale, toast, état vide, squelette).
- `vues/` : un module par domaine (`accueil`, `produits`, `stock`, `commandes`, `clients`, `finances`, `reglements`, `statistiques`, `promotions`, `vitrine`, `avis`, `equipe`, `assistance`, `notifications`, `journal`).

Sans bundler, les modules peuvent être chargés en `<script type="module">` ou regroupés dans un seul fichier IIFE selon la contrainte de déploiement. Le choix est fait avant l'implémentation ; il ne change pas l'architecture.

### 7.3 Sécurité côté client

- Jeton en `sessionStorage`, jamais en `localStorage` pour le partenaire. L'administration et le vendeur utilisent déjà `sessionStorage` pour leur jeton.
- Aucun secret, aucune clé de service, aucun PIN en clair dans le code ou les journaux.
- Échappement systématique des données serveur avant insertion HTML. Pas de `innerHTML` sur des données non fiables sans échappement.
- Contrôle d'accès à l'affichage basé sur les permissions retournées par le serveur, mais toujours doublé côté serveur.
- En cas de `401`, déconnexion et retour à l'écran de connexion. En cas de `403`, message explicite sans divulgation de données.
- Aucun jeton dans les URL, les paramètres de requête ou les messages d'erreur.
- Aucun emoji dans l'interface ; les icônes utilisent Font Awesome 6.5.1.

### 7.4 Navigation

- **Bureau :** barre latérale avec les modules autorisés, en-tête avec sélecteur d'organisation, sélecteur de boutique, recherche globale, notifications, profil.
- **Mobile :** barre supérieure avec sélecteur de boutique, barre basse à cinq entrées (Accueil, Commandes, Produits, Stock, Plus), le reste dans « Plus ».
- **Routes profondes :** chaque écran a une URL partageable dans l'application, sans exposer de données sensibles dans le hash.
- **Écran Règlements :** route `#/reglements`, remplace l'ancien écran « Reversements ».
- **États :** chargement, vide, erreur, hors ligne, accès refusé, organisation suspendue, boutique fermée, module désactivé par la configuration de l'organisation.

### 7.5 PWA et hors ligne

- Le shell et les assets statiques peuvent être mis en cache avec version.
- Les réponses API contenant des données métier ne sont pas mises en cache par défaut.
- Une page « hors ligne » informe l'utilisateur et propose de réessayer.
- Les notifications push ne remplacent pas les alertes dans l'application.

## 8. Architecture backend

### 8.1 Fonctions cibles

Les noms sont proposés, pas encore créés. Le préfixe `partenaire-` isole la surface et évite de mélanger les jetons.

| Fonction | Responsabilité | Méthodes |
|---|---|---|
| `partenaire-auth` | Connexion, déconnexion, profil, appartenances, changement de PIN. | `POST` |
| `partenaire-organisation` | Organisation active, boutiques de l'organisation, paramètres, configuration des modules. | `GET`, `POST` |
| `partenaire-catalogue` | Produits, offres, variantes, médias, publication. | `GET`, `POST` |
| `partenaire-stock` | Stocks, seuils, ruptures, ajustements. | `GET`, `POST` |
| `partenaire-commandes` | Commandes, sous-commandes, statuts, préparation, litiges. | `GET`, `POST` |
| `partenaire-clients` | Clients liés aux commandes des boutiques de l'organisation, sans export de base. | `GET`, `POST` |
| `partenaire-finances` | Commissions, relevés, règlements en lecture et déclarations de paiement. Aucun reversement. | `GET`, `POST` |
| `partenaire-statistiques` | Agrégats de ventes, stocks, commandes, avis. | `GET` |
| `partenaire-promotions` | Promotions, codes, périodes, produits concernés. | `GET`, `POST` |
| `partenaire-vitrine` | Logo, bannières, description, horaires, réseaux, liste blanche. | `GET`, `POST` |
| `partenaire-avis` | Avis des boutiques de l'organisation, réponse, signalement. | `GET`, `POST` |
| `partenaire-equipe` | Membres, rôles, invitations, désactivation. | `GET`, `POST` |
| `partenaire-assistance` | Demandes d'assistance et suivi. | `GET`, `POST` |
| `partenaire-notifications` | Alertes, préférences, accusés de lecture. | `GET`, `POST` |
| `admin-organisations` | Création d'organisation, premier propriétaire, rattachement des boutiques, configuration. | `GET`, `POST` |
| `admin-partenaires` | Comptes partenaires, rôles, membres, suspension. | `GET`, `POST` |
| `admin-commissions` | Existant : émission, règlement et annulation des relevés de commission. Seule fonction qui règle un relevé. | `GET`, `POST` |

Une fonction par domaine est préférable à une fonction fourre-tout : elle limite la surface, facilite les tests et permet d'appliquer la permission au plus près. Les fonctions trop petites peuvent être regroupées si le déploiement Edge Functions impose une limite de taille.

### 8.2 Services partagés

Les règles suivantes doivent être extraites de `vendeur-*` ou réutilisées via des services communs :

- validation d'une offre et d'un prix ;
- gestion des variantes et du stock ;
- transitions de statut d'une commande ;
- calcul et lecture des commissions et des relevés ;
- déclaration de paiement de commission et journalisation ;
- publication et modération des avis ;
- médias et liste blanche de la vitrine ;
- journalisation.

Exemple de cible :

```text
supabase/functions/_shared/
  auth.ts
  permissions.ts
  journal.ts
  scope.ts            → résolution organisation/boutique et boutiquesAutorisees
  configuration.ts    → activation des modules par organisation
  services/
    catalogue.ts      → règles produits/offres/variantes
    stock.ts          → règles de stock
    commandes.ts      → règles de commandes
    finances.ts       → commissions, relevés, déclarations de paiement
    avis.ts           → règles d'avis
    vitrine.ts        → règles de personnalisation
```

Les fonctions `vendeur-*` peuvent continuer à appeler ces services avec une portée boutique, tandis que les fonctions `partenaire-*` les appellent avec une portée organisation/boutique vérifiée. Les adaptateurs ne doivent pas contenir de règles métier divergentes.

### 8.3 Contrat d'API

- JSON uniquement, UTF-8, réponses cohérentes.
- Succès : `{ "ok": true, ... }` ou ressource directe selon la convention existante.
- Erreur : `{ "error": "message lisible", "code": "..." }`, sans détail interne ni trace.
- Codes HTTP : `400` validation, `401` non authentifié, `403` permission ou portée, `404` ressource hors périmètre, `409` conflit, `422` règle métier, `429` limitation, `500` erreur interne.
- Pagination : `limit` plafonné côté serveur, curseur ou `offset` ; retour `total` uniquement si le coût est maîtrisé.
- Tri et filtres : liste blanche de champs, jamais de colonne arbitraire.
- Idempotence : la déclaration de paiement et les transitions critiques portent une clé d'idempotence.
- Chaque réponse est filtrée par portée avant sérialisation.
- La configuration d'activation d'un module est lue côté serveur ; le front ne peut pas l'activer.

### 8.4 Journalisation

`journaliser()` écrit dans `journal` avec `acteur_id`, `acteur_nom`, `acteur_role`, `action`, `ressource`, `ressource_id`, `avant`, `apres`, `boutique_id`. Pour le partenaire :

- ajouter `organisation_id` (D10 validée) pour les actions de portée organisation ;
- ne jamais journaliser de PIN, de jeton, de numéro de carte ou de contenu client inutile ;
- journaliser les actions sensibles : création/modification d'équipe, changement de rôle, désactivation, modification de prix, annulation, réponse à un avis, signalement, ouverture d'assistance, déclaration de paiement ;
- journaliser chaque déclaration de paiement avec sa référence, sa date et la preuve associée, sans donnée bancaire sensible ;
- rendre le journal consultable par l'administration et, en lecture, par le propriétaire pour son organisation.

## 9. Intégration avec l'administration

L'administration doit pouvoir :

1. lister les organisations et leurs boutiques, avec statut, plan, membres et activité ;
2. créer une organisation et son premier propriétaire (D4), puis rattacher une ou plusieurs boutiques ;
3. créer, désactiver, réinitialiser et supprimer un compte partenaire ;
4. laisser le propriétaire créer les autres membres (D4), tout en gardant la capacité d'administration ;
5. consulter les journaux d'activité de l'organisation ;
6. consulter les déclarations de paiement et régler les relevés via `admin-commissions` ; une déclaration ne règle jamais un relevé ;
7. suspendre une organisation ou une boutique et répercuter l'accès partenaire ;
8. consulter les avis et litiges ;
9. activer ou désactiver un module par organisation via la table de configuration, sans redéploiement.

`admin-comptes` exclut aujourd'hui explicitement les comptes `partner`. La gestion des comptes partenaires passe par une fonction dédiée (`admin-organisations` ou `admin-partenaires`), et non par une extension silencieuse de `admin-comptes`.

## 10. Intégration avec l'existant

| Élément existant | Décision | Justification |
|---|---|---|
| `vendeur.html` et `vendeur-*` | Conservés jusqu'à parité. | Éviter une régression pour les boutiques actuelles. |
| `comptes.role = partner` | Conservé comme rôle technique. | Compatible avec `verifyActeur` et les tests du Lot 1. |
| `membres_organisation` | Devient la source des appartenances via `compte_id`. | D1 validée. |
| `comptes.boutique_id` | Non utilisé pour la portée partenaire. | Un partenaire peut gérer plusieurs boutiques. |
| `admin-boutiques` | À étendre pour rattacher une boutique à une organisation existante. | Aujourd'hui une organisation par boutique. |
| `admin-comptes` | Ne gère pas les partenaires. | Refus explicite existant. |
| `admin-commissions` | Seule fonction qui règle un relevé. | Une déclaration partenaire crée seulement une demande à vérifier. |
| `vendeur-catalogue` | Règles à extraire ou à adapter. | Jeton et portée incompatibles avec le partenaire. |
| `vendeur-commandes` | Règles à extraire ou à adapter. | Idem. |
| `vendeur-stock` | Règles à extraire ou à adapter. | Idem. |
| `vendeur-statut` | Règles à extraire ou à adapter ; D6 sépare `prete` et `en_livraison`. | Le partenaire ne doit pas hériter de la fusion actuelle. |
| `admin-avis` | Réutilisé pour la modération plateforme. | La réponse partenaire est ajoutée par D9. |
| `journal` | Étendu à l'organisation par D10. | Le journal actuel est centré boutique. |
| `plans_boutiques` | Relevé D11 uniquement ; aucune grille appliquée. | Les fonctionnalités ne sont pas exploitées aujourd'hui. |
| `sw.js` | Mise à jour du cache et du manifest. | Nouveau point d'entrée. |

## 11. Ce que le Partner Dashboard ne fait pas

- Il ne crée pas de boutique : la création reste côté administration.
- Il ne valide pas une organisation : la validation reste côté administration.
- Il n'exécute aucun reversement et ne détient aucun fonds partenaire.
- Il ne règle pas un relevé de commission : la déclaration de paiement crée une demande, l'administration règle via `admin-commissions`.
- Il ne donne pas accès aux données des autres organisations.
- Il n'exporte pas la base clients.
- Il ne remplace pas le back-office de la plateforme.
- Il ne modifie pas les commandes des autres boutiques d'une commande multi-boutiques.

## 12. Risques et parades

| Risque | Impact | Parade |
|---|---|---|
| Fuite inter-organisations | Critique | Résolution serveur de la portée, tests d'isolation, revue systématique des requêtes. |
| Jeton partenaire accepté par une fonction vendeur | Critique | `verifyActeur` avec rôles explicites, tests de refus, pas de partage de jeton. |
| Confusion règlement / reversement | Élevé | Aucun flux de reversement ; vocabulaire « règlements » ; déclaration partenaire non réglante ; `admin-commissions` seule à régler. |
| Déclaration de paiement non vérifiée | Élevé | Preuve obligatoire, statut à vérifier, journalisation, contrôle admin, idempotence. |
| Mapping d'identité incohérent | Élevé | D1 tranchée, migration testée, contrainte d'unicité. |
| Rôles anciens dans `membres_organisation` | Élevé | D2 : table vide, contrainte remplacée par les 8 rôles, aucune table de correspondance. |
| Duplication des règles métier | Élevé | Extraction dans `_shared/services`, revue de non-divergence. |
| Exposition de données clients | Élevé | Minimisation, filtrage par commande, pas d'export, journalisation des accès sensibles. |
| Régression de `vendeur.html` | Moyen | Fonctions additives, tests de non-régression, période de coexistence. |
| Performance mobile | Moyen | Pagination, agrégats serveur, pas de chargement global, cache shell uniquement. |
| Dépendance à un plan non appliqué | Moyen | Relevé D11, aucune grille proposée, décision ultérieure explicite. |
| Configuration non maîtrisée | Moyen | Table par organisation, lecture serveur, journal des changements. |

## 13. Décisions et suites

Les décisions D1 à D6, D8 à D10, D12 et D13 sont tranchées et détaillées dans `DECISIONS_OUVERTES.md`. D7 (matrice v2) est proposée ci-dessus et attend validation. D11 fait l'objet d'un relevé de l'existant, sans grille proposée et sans application.

Sujets restant à cadrer avant implémentation :

1. Validation de la matrice v2 et des suffixes de permissions.
2. Portée par membre : toutes les boutiques en D3, abstraction conservée pour plus tard.
3. Configuration par organisation : nom de table, clés de modules et valeurs par défaut.
4. Réponse aux avis : colonnes validées D9, migration à écrire à l'étape prévue.
5. Journal : ajout de `organisation_id` validé D10.
6. Bascule de `vendeur.html` : date, critères de parité, communication.
7. Assistant en langage naturel : après revue de sécurité, les alertes par règles étant livrées d'abord (D12).
