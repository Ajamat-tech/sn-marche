# SN Market — Plan d'intégration du Lot 1 (L2)

Statut : **plan documentaire**. Aucune migration, aucun code et aucun déploiement ne sont réalisés.

## 1. Point de départ

### 1.1 Ce qui est déjà fait

- Lot 1, étape 0 : cadrage et audit de vérification (`docs/verification/VERIFICATION_AUDIT.md`).
- Lot 1, étape 1 : matrice des 22 permissions `partenaire.*` validée (`docs/lot1/LOT1_MATRICE_PARTENAIRE.md`).
- Lot 1, étape 2 : verrouillage des frontières partenaire (`docs/lot1/LOT1_ETAPE2.md`).
  - `Profil` accepte `partner`.
  - Un jeton partenaire n'est accepté que par une fonction demandant explicitement `["partner"]`.
  - `roleEquipe()` et `permissionsDe()` ne s'appliquent pas aux partenaires.
  - `exiger()` refuse les partenaires.
  - `admin-comptes` exclut et refuse les comptes `partner`.
- Branche `feat/partenaire-lot1`, commits `b74fa14`, `5e8a8aa`, `9c680f2`, `270772d`.
- Aucune migration appliquée, aucune écriture live.

### 1.2 Ce qui reste : étapes 3 à 7 du Lot 1

Le Lot 1 correspond à **L2** dans la roadmap. Les étapes 0–2 sont livrées ; les étapes 3–7 restent à réaliser. Le plan ci-dessous ne remplace pas le découpage officiel : chaque étape est rattachée à L2 et les modules suivants à L3–L10 dans `ROADMAP_LOTS.md`.

| Étape | Travail restant | Référence | Dépend de |
|---|---|---|---|
| 3 | Migration `membres_organisation` : `compte_id -> comptes(id)`, contrainte des 8 rôles, index, `journal.organisation_id`, mise à jour de `validate-schema.py`. | D1, D2, D10, audit A1, A5, A11 | Décisions validées. |
| 4 | Authentification partenaire : `partenaire-auth`, session 8 h, PIN 6–8 chiffres pour les nouveaux comptes, appartenances, sélection d'organisation. | D13, L2 | Étape 3. |
| 5 | Portée et permissions : `_shared/scope.ts`, `_shared/permissions.ts`, contrôle `exigerPartenaire()`, résolution des boutiques de l'organisation (`boutiquesAutorisees`). | D3, L2 | Étape 4. |
| 6 | Administration des partenaires : `admin-organisations`, `admin-partenaires`, création de l'organisation et du premier propriétaire, gestion des membres, rattachement des boutiques. | D4, audit A2, A4, A8 | Étape 5. |
| 7 | Tests, configuration d'activation par organisation, documentation d'exploitation, revue de sécurité et critères de sortie de L2. | L2, D10, D13 | Étapes 3–6. |

Travaux complémentaires rattachés à L2 :

- ajouter les migrations manquantes de création des tables multi-tenant (A1) ;
- rattacher une boutique à une organisation existante dans `admin-boutiques` (A2) ;
- conserver `admin-comptes` sans gestion des partenaires ;
- préparer la table de configuration d'activation par organisation, lue côté serveur ;
- ne pas ajouter les permissions v2 dans L2 : elles relèvent de L3, L6, L7 et L8 après validation de D7.

## 2. Stratégie d'intégration

### 2.1 Principes

1. **Additif d'abord.** Les nouvelles fonctions `partenaire-*` et les nouveaux écrans sont ajoutés sans modifier le comportement de `vendeur.html` ni des fonctions `vendeur-*`.
2. **Extraire, ne pas dupliquer.** Les règles de catalogue, stock, commandes, commissions et avis sont extraites dans `_shared/services/` ou partagées via des adaptateurs testés.
3. **Une seule source de portée.** Un module `scope.ts` résout l'organisation et la boutique à partir du compte authentifié. Aucune fonction ne refait cette résolution à sa manière.
4. **Migration avant activation.** Une fonctionnalité n'est activée que si sa migration, ses tests d'isolation et ses tests de permission sont verts.
5. **Configuration par organisation.** Le dashboard est activé par organisation via une table de configuration lue côté serveur, sans redéploiement. Une variable d'environnement seule ne suffit pas.
6. **Coexistence.** `vendeur.html` reste accessible tant que la parité n'est pas démontrée et la communication faite.
7. **Aucun reversement.** Aucun flux, aucune permission et aucun flag de reversement ne sont créés (D8).

### 2.2 Ordre logique de L2

```text
D1–D4, D10, D13 validées
  → étape 3 : schéma et migrations
  → étape 4 : authentification partenaire
  → étape 5 : portée et permissions existantes
  → étape 6 : administration des organisations et partenaires
  → étape 7 : tests, configuration, revue de sécurité
  → sortie de L2
```

## 3. Contenu du plan rattaché aux lots L2 à L10

Le plan d'intégration initial est conservé comme contenu, mais il n'utilise plus de lots A à J. Chaque bloc est rattaché au lot correspondant de `ROADMAP_LOTS.md`.

| Bloc d'intégration | Lot | Contenu |
|---|---|---|
| Décisions et gel du modèle | L2 (D1–D4, D10, D13), puis L6/L7/L8 (D7, D9), L7 (D8), L9 (D12), D11 transversal | Les décisions sont déjà tranchées ou proposées dans `DECISIONS_OUVERTES.md`. Le relevé D11 ne produit aucune grille. |
| Schéma et migrations | L2, L6, L7, L8 | L2 : `membres_organisation`, `journal.organisation_id`, A1, A11. L6 : réponse aux avis (D9). L7 : déclarations de paiement (D8). L8 : équipe, assistance, notifications, configuration. |
| Services partagés et portée | L2, L4, L5, L6, L7 | L2 : `scope.ts`, `permissions.ts`, `journal.ts`. L4 : catalogue et stock. L5 : commandes. L6 : clients, vitrine, promotions, avis. L7 : finances et règlements. |
| Authentification et comptes partenaires | L2 | `partenaire-auth`, `admin-organisations`, `admin-partenaires`, sélecteur d'organisation. |
| API partenaire en lecture | L3 | Organisation, catalogue, stock, commandes, clients, statistiques, finances, règlements, avis, journal. |
| Écrans de lecture | L3 | Coque `partenaire.html`, navigation, routage, session, états, responsive, accessibilité. |
| Actions catalogue et stock | L4 | Offres, variantes, médias, ajustements, seuils, D5. |
| Actions commandes et livraison | L5 | Transitions, motifs, idempotence, D6. |
| Relation client, vitrine, promotions et avis | L6 | `clients.modifier`, vitrine, promotions, réponse aux avis, D9. |
| Finances et règlements | L7 | Lecture des commissions et relevés, écran `#/reglements`, déclaration de paiement, aucun reversement, D8. |
| Équipe, assistance, notifications, paramètres et admin | L8 | `partenaire-equipe`, `partenaire-assistance`, `partenaire-notifications`, paramètres, configuration, `admin-organisations`, `admin-partenaires`. |
| Alertes avancées et assistant | L9 | Règles serveur puis assistant encadré, D12, sans gating par plan sans décision D11. |
| Recette, déploiement et bascule | L10 | Parité, configuration d'activation, supervision, retour arrière, redirection de `vendeur.html`. |
| Tests et vérifications | Tous les lots | Tests d'isolation, de permissions, de non-régression, de journalisation et de contrat. |

## 4. Points de contact dans le code

| Fichier / dossier | Modification prévue | Risque |
|---|---|---|
| `supabase/functions/_shared/auth.ts` | Aucune extension de rôle supplémentaire ; le support `partner` existe déjà. | Faible. |
| `supabase/functions/_shared/permissions.ts` | Ajouter la matrice partenaire et un contrôle dédié, sans casser `exiger()`. | Moyen. |
| `supabase/functions/_shared/login.ts` | Extraire les primitives ou ajouter un flux partenaire sans modifier `vendeur-login`. | Moyen. |
| `supabase/functions/_shared/journal.ts` | Ajouter l'organisation. | Moyen. |
| `supabase/functions/_shared/scope.ts` | Nouveau module de portée. | Élevé. |
| `supabase/functions/_shared/services/*` | Nouveaux services extraits, à partir de L4. | Élevé. |
| `supabase/functions/vendeur-*` | Refactorisation progressive vers les services, à partir de L4. | Élevé. |
| `supabase/functions/admin-boutiques/index.ts` | Rattachement à une organisation existante. | Moyen. |
| `supabase/functions/admin-comptes/index.ts` | Rester sans gestion des partenaires. | Faible. |
| `supabase/functions/admin-organisations/*` | Nouveau. | Moyen. |
| `supabase/functions/admin-partenaires/*` | Nouveau. | Moyen. |
| `supabase/functions/partenaire-*` | Nouveaux endpoints. | Élevé. |
| `partenaire.html`, `partenaire.css`, `partenaire.js` | Nouveaux fichiers, à partir de L3. | Moyen. |
| `sw.js`, `manifest-partenaire.json` | Nouveau shell et cache, à partir de L3. | Moyen. |
| `supabase/scripts/validate-schema.py` | Mise à jour du nombre de tables et des contraintes. | Faible. |
| `tests/*.test.mjs` | Nouveaux tests et tests de non-régression. | Faible. |

## 5. Matrice de dépendances

| Élément | Dépend de | Peut démarrer sans |
|---|---|---|
| L2 — étape 3 (schéma) | D1–D4, D10, D13 | — |
| L2 — étape 4 (auth) | Étape 3 | — |
| L2 — étape 5 (portée et permissions) | Étape 4 | D7 pour les permissions v2 |
| L2 — étape 6 (admin) | Étape 5 | Écrans partenaires |
| L2 — étape 7 (tests et configuration) | Étapes 3–6 | L3 |
| L3 — lecture | L2, D7 pour les lectures clients | Écritures |
| L4 — catalogue et stock | L3, D5 | Finances |
| L5 — commandes et livraison | L3, D6 | Finances |
| L6 — relation client, vitrine, promotions, avis | L3, D7, D9 | Finances |
| L7 — finances et règlements | L3, D7, D8 | Équipe |
| L8 — équipe, assistance, notifications, paramètres, admin | L2, D4, D7, D10 | L9 |
| L9 — alertes avancées et assistant | L3, L8, D12 | Bascule |
| L10 — bascule | L2–L8 | L9 |

## 6. Tests et commandes de vérification

### 6.1 Tests existants

Le dossier `tests/` contient notamment :

- `admin.test.mjs`
- `avis.test.mjs`
- `catalogue-admin.test.mjs`
- `catalogue-panier.test.mjs`
- `commandes-admin.test.mjs`
- `equipe.test.mjs`
- `livreurs.test.mjs`
- `missions.test.mjs`
- `produits.test.mjs`
- `push.test.mjs`
- `releves.test.mjs`
- `suivi.test.mjs`
- `variantes.test.mjs`
- `visuels.test.mjs`
- `vitrine.test.mjs`

Le harness est `tests/harness.mjs`. Les tests ont été exécutés lors de l'étape 2 et étaient verts.

### 6.2 Nouveaux tests à prévoir pour L2

- `partenaire-auth.test.mjs`
- `partenaire-scope.test.mjs`
- `partenaire-permissions.test.mjs`
- `partenaire-admin.test.mjs`

Les tests des modules L3 à L10 sont définis dans les lots correspondants de `ROADMAP_LOTS.md`.

### 6.3 Vérifications obligatoires

- Exécuter la suite `tests/*.test.mjs` avant et après chaque étape.
- Vérifier le bundling des Edge Functions avec `esbuild`.
- Exécuter `supabase/scripts/validate-schema.py` après chaque migration.
- Vérifier l'isolation avec deux organisations de test.
- Vérifier qu'aucune fonction non partenaire n'accepte un jeton partenaire.
- Vérifier qu'aucune fonction partenaire n'accepte un jeton staff, admin, vendeur ou livreur.
- Vérifier qu'aucun secret n'apparaît dans le dépôt, les réponses ou les journaux.
- Vérifier que `admin-comptes` exclut et refuse toujours les comptes `partner`.

## 7. Migration progressive et bascule

### 7.1 Configuration par organisation

La table de configuration par organisation, dont le nom reste à valider, porte au minimum :

- `organisation_id` ;
- la clé du module ;
- l'état actif ou inactif ;
- les paramètres propres au module ;
- l'auteur et la date de la dernière modification.

Le contrôle est fait côté serveur, pas seulement dans l'interface. Un partenaire hors configuration reçoit un message explicite. Aucune variable `PARTENAIRE_REVERSEMENTS_ENABLED` n'est créée : le flux de reversement n'existe pas (D8).

### 7.2 Coexistence vendeur

- `vendeur.html` reste en service.
- Les fonctions `vendeur-*` ne sont pas supprimées.
- Les tests de non-régression vendeur sont exécutés à chaque lot.
- La bascule est décidée après parité fonctionnelle, formation et communication.
- La redirection de `vendeur.html` vers `partenaire.html` n'est réalisée qu'à la bascule, avec un message de transition.

### 7.3 Plan de retour arrière

- Désactiver la configuration d'activation de l'organisation.
- Conserver les fonctions `vendeur-*` opérationnelles.
- Ne pas supprimer les données partenaires.
- Les migrations doivent être compatibles avec l'ancien code ou accompagnées d'une migration de retour.
- Le journal et les données financières ne sont jamais supprimés lors d'un retour arrière.
- Aucun flux de reversement n'est concerné.

## 8. Risques d'intégration

| Risque | Lot | Parade |
|---|---|---|
| Décisions non prises et schéma figé trop tôt | L2 | D1–D4, D10 et D13 sont validées ; geler le schéma avant migration. |
| Rupture de `vendeur-*` lors de l'extraction | L4, L5 | Tests de non-régression, revue de diff, déploiement progressif. |
| Fuite inter-organisations | L2, L3, L4, L5 | `scope.ts` unique, tests d'isolation, revue de chaque requête. |
| Jeton partenaire accepté par erreur | L2 | Tests de refus croisés, revue de `verifyActeur`. |
| Stock incohérent | L4 | D5, affichage explicite offre/variante, tests. |
| Statut de commande ambigu | L5 | D6, affichage des statuts réels. |
| Confusion règlement / reversement | L7 | D8 : aucun reversement, écran Règlements, déclaration non réglante. |
| Régression de performance | L3 | Pagination, agrégats serveur, mesure sur mobile. |
| Dépendance au plan non appliqué | L3–L8 | Relevé D11, aucune grille ni gating sans décision. |
| Dérive du schéma | L2 | `validate-schema.py` et migrations reconstructibles. |
| Matrice v2 non validée | L3, L6, L7, L8 | Proposer la matrice v2 et obtenir validation écrite avant usage. |

## 9. Checklist avant le premier commit de code

- [ ] D1–D4, D10 et D13 appliquées dans le plan de migration.
- [ ] Matrice v2 (D7) validée avant toute utilisation des permissions v2.
- [ ] `validate-schema.py` aligné sur le nombre réel de tables.
- [ ] Modèle de stock D5 et statuts D6 confirmés pour L4/L5.
- [ ] Table de configuration par organisation nommée et spécifiée.
- [ ] Tests existants verts.
- [ ] Plan de migration et de retour arrière écrit.
- [ ] Autorisation explicite de coder obtenue.
- [ ] Aucun secret dans le dépôt, les réponses ou les journaux.

## 10. Hors périmètre de ce plan

- Le développement des écrans.
- L'application des migrations.
- Le déploiement des Edge Functions.
- La modification de `vendeur.html`.
- La suppression de `vendeur.html`.
- La mise en place d'un fournisseur de paiement.
- Tout flux de reversement partenaire.
- Toute grille tarifaire ou tout gating par plan (D11).
- La correction des constats A9, A10, C2, C3, C4, C5, C7 hors du périmètre strict du Partner Dashboard.
