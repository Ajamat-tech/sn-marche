# SN Market — Décisions et points ouverts

Statut : **registre de décisions validées et de relevés en lecture seule**. Aucune modification de code, de base ou de déploiement n'est réalisée par ce document.

## 1. Synthèse

| Réf. | Sujet | Statut | Résumé |
|---|---|---|---|
| D1 | Identité partenaire | Validée | Option A : `membres_organisation.compte_id -> comptes(id)`. |
| D2 | Rôles partenaires | Validée | Option A : 8 rôles cibles, table vide, contrainte remplacée, aucune table de correspondance. |
| D3 | Portée boutiques | Validée | Tout membre voit toutes les boutiques de son organisation ; abstraction `boutiquesAutorisees` conservée. |
| D4 | Création des membres | Validée | L'admin crée l'organisation et le premier propriétaire ; le propriétaire crée les autres membres. |
| D5 | Modèle de stock | Validée | Unifier après inventaire ; lire les deux modèles en transition ; écrire dans le modèle canonique. |
| D6 | Statuts de commande | Validée | Exposer `prete` et `en_livraison` séparément. |
| D7 | Matrice v2 | Proposée | Ajout de `clients.*`, `promotions.*`, `assistance.*`, `notifications.*` et de la déclaration de paiement ; à valider avant tout code. |
| D8 | Reversements et règlements | Validée | Aucun reversement ; écran « Règlements » sur `#/reglements` ; déclaration de paiement partenaire non réglante ; motifs agrégés des commissions annulées relevés. |
| D9 | Réponse aux avis | Validée | Ajouter `reponse`, `repondue_at`, `repondu_par` sur `evaluations` ; historique dans le journal. |
| D10 | Journal par organisation | Validée | Ajouter `organisation_id` au journal avec reprise et index. |
| D11 | Plans et fonctionnalités | Relevé effectué | Relevé des plans, de la répartition et des références ; aucune grille proposée ; aucune application sans accord. |
| D12 | Alertes et assistant | Validée | Alertes par règles d'abord ; assistant en langage naturel ensuite, après revue de sécurité. |
| D13 | Session et PIN | Validée | Session partenaire 8 h et PIN 6–8 chiffres pour les nouveaux comptes ; politique existante conservée pour les autres rôles ; 2FA ultérieure. |

## 2. Décisions détaillées

### D1 — Identité partenaire

**Décision :** option A. `membres_organisation.compte_id` référence `comptes(id)`.

Conséquences :

- l'identité applicative reste `comptes.id` ; le jeton partenaire identifie le compte ;
- `auth_user_id` n'est pas utilisé pour les partenaires ;
- aucune table `comptes_organisations` ou table de correspondance n'est créée ;
- l'appartenance à une organisation est lue dans `membres_organisation` par `compte_id` ;
- un compte peut appartenir à plusieurs organisations, avec un rôle par organisation.

### D2 — Rôles partenaires

**Décision :** option A. `membres_organisation` est vide. La contrainte de rôle est remplacée par les 8 rôles cibles :

`proprietaire`, `responsable`, `acquisition`, `catalogue`, `relation`, `logistique`, `finance`, `lecture`.

Conséquences :

- aucune table de correspondance des anciens rôles n'est créée ;
- aucun ancien rôle n'est conservé dans la contrainte ;
- le rôle `partner` reste un rôle technique de `comptes.role`, distinct des rôles d'organisation ;
- la matrice existante de 22 permissions `partenaire.*` reste la base de la v2.

### D3 — Portée des boutiques

**Décision :** tout membre d'une organisation voit toutes les boutiques de son organisation.

Conséquences :

- `boutiquesAutorisees` est une abstraction serveur, pas une permission par boutique ;
- une restriction par membre pourra être ajoutée plus tard sans réécrire les endpoints ;
- la portée est toujours revérifiée côté serveur à partir de l'organisation active ;
- un identifiant de boutique fourni par le client reste une demande, jamais une autorisation.

### D4 — Création des membres

**Décision :** l'administration crée l'organisation et son premier propriétaire ; le propriétaire crée les autres membres.

Conséquences :

- `admin-organisations` porte la création de l'organisation et du premier propriétaire ;
- `partenaire-equipe` permet au propriétaire d'inviter ou de créer les autres membres ;
- `admin-partenaires` garde la capacité de supervision, de suspension et de correction ;
- `admin-comptes` ne gère pas les partenaires.

### D5 — Modèle de stock

**Décision :** unifier le stock après inventaire ; lire les deux modèles en transition ; écrire dans le modèle canonique.

Conséquences :

- `offres_boutique` et `product_variants` sont lus pendant la transition ;
- le modèle canonique est choisi avant l'implémentation du module Stock ;
- les écrans et services ne doivent pas créer un troisième modèle ;
- la migration de stock est testée sur les données existantes avant bascule.

### D6 — Statuts de commande

**Décision :** exposer `prete` et `en_livraison` séparément.

Conséquences :

- `vendeur-statut` ne doit plus fusionner les deux états pour le Partner Dashboard ;
- les transitions de commande sont centralisées dans un service partagé ;
- les libellés et filtres de l'interface reflètent les deux statuts distincts.

### D7 — Matrice v2

**Décision proposée :** ajouter à la matrice les permissions `partenaire.clients.*`, `partenaire.promotions.*`, `partenaire.assistance.*`, `partenaire.notifications.*` et `partenaire.finance.declarer_paiement`.

Les 22 permissions existantes ne sont pas modifiées. La proposition complète, par rôle, figure au tableau ci-dessous et dans `ARCHITECTURE.md`. Elle doit être validée avant tout code.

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

Définition des permissions :

- `partenaire.clients.voir` : lire les clients rattachés aux commandes des boutiques de l'organisation, sans export ;
- `partenaire.clients.modifier` : corriger les informations de contact autorisées et ajouter une note interne ;
- `partenaire.promotions.voir` : lire les promotions et leur état ;
- `partenaire.promotions.gerer` : créer, modifier, activer ou arrêter une promotion ;
- `partenaire.assistance.voir` : lire les demandes d'assistance de l'organisation ;
- `partenaire.assistance.creer` : ouvrir une demande et répondre dans son fil ;
- `partenaire.notifications.voir` : lire ses notifications et celles de l'organisation ;
- `partenaire.notifications.gerer` : gérer ses préférences et marquer comme lu ;
- `partenaire.finance.declarer_paiement` : déclarer un paiement de commission avec référence, date et preuve ; crée une déclaration à vérifier, sans régler aucun relevé.

Totaux proposés : `proprietaire` 31, `responsable` 29, `acquisition` 11, `catalogue` 15, `relation` 19, `logistique` 15, `finance` 10, `lecture` 14.

Correction documentaire : `partenaire.clients.voir` est retirée à `acquisition`, `finance` et `lecture` (moindre privilège).

Aucune permission de reversement n'est ajoutée.

### D8 — Reversements, règlements et commissions

**Décision :** aucun flux de reversement. Les clients paient directement la boutique. Seul flux financier : la commission due par la boutique à la plateforme.

Conséquences :

- supprimer le flux, la permission et le flag de reversement ;
- retirer la partie « reversements » de `partenaire-finances` ;
- renommer l'écran « Reversements » en « Règlements » avec la route `#/reglements` ;
- afficher les relevés de commission en lecture seule : statuts `estimé`, `en attente`, `validé`, `réglé`, `en retard`, échéances et détail ligne par ligne ;
- conserver `admin-commissions` comme seule fonction qui règle un relevé ;
- une déclaration de paiement partenaire crée une déclaration à vérifier, avec référence de transaction, date et preuve ; elle ne règle jamais un relevé ;
- journaliser chaque déclaration de paiement.

Tables existantes concernées :

- `commissions` : commission par sous-commande ; colonnes principales `id`, `sous_commande_id`, `boutique_id`, `plan_code_snapshot`, `taux_snapshot`, `base_eligible_xof`, `montant_commission_xof`, `statut`, `echeance_at`, `created_at`, `updated_at`, `releve_id` ;
- `releves_commission` : relevé ; colonnes principales `id`, `reference`, `boutique_id`, `jusqu_au`, `nb_commandes`, `base_xof`, `montant_xof`, `statut`, `echeance`, `mode_reglement`, `reference_paiement`, `regle_at`, `note`, `cree_par`, `created_at` ;
- `reglements_commissions` : règlement d'un relevé ;
- `ajustements_commissions` : ajustement éventuel, vide pour les commissions annulées observées ;
- `sous_commandes` et `sous_commande_evenements` : traçabilité des annulations.

**Relevé des commissions annulées.** En lecture seule, `commissions` contient 12 lignes : 7 `annulee` pour un total de 469 XOF et 5 `reglee` pour un total de 1260 XOF. Les 7 commissions annulées sont liées à des `sous_commandes` en `statut='annulee'`, `paiement_statut='annule'`. La table `commissions` n'a pas de colonne `motif` et aucune ligne `ajustements_commissions` ne correspond à ces 7 lignes.

Les motifs sont portés par les événements `statut_modifie` de `sous_commande_evenements`, passage `nouvelle` -> `annulee`, dans `details->>'motif'` :

| Motif | Nombre |
|---|---:|
| `Fin test OPENCODE-BOUTIQUE-TEST` | 4 |
| `fin test post-deploiement` | 1 |
| `Test lot vendeur produit` | 1 |
| `test post-deploiement` | 1 |
| **Total** | **7** |

Un événement `paiement_rejete` porte également le motif `test post-deploiement`. Les champs nominatifs `par_nom`, `par_compte` et les identifiants de personnes ne sont pas recopiés dans la documentation.

### D9 — Réponse aux avis

**Décision :** ajouter `reponse`, `repondue_at`, `repondu_par` sur `evaluations` ; historique dans le journal.

Conséquences :

- la réponse est affichée avec l'avis public ;
- `repondu_par` référence le compte partenaire auteur ;
- la modification ou la suppression de la réponse est journalisée ;
- la modération plateforme reste possible via `admin-avis`.

### D10 — Journal par organisation

**Décision :** ajouter `organisation_id` au journal avec reprise et index.

Conséquences :

- les actions de portée organisation sont lisibles par le propriétaire ;
- les actions de portée boutique restent rattachées à la boutique et à son organisation ;
- la reprise complète les lignes existantes à partir de `boutiques.organisation_id` ;
- le trigger append-only existant reste en place ;
- le journal n'est jamais modifiable ni supprimable par l'application.

### D11 — Plans et fonctionnalités

**Décision :** aucun plan tarifaire n'est proposé dans ce chantier. Le présent relevé documente l'existant. Toute activation ou tout rapprochement tarifaire reste soumis à accord.

#### D11.1 Lignes de `plans_boutiques`

| `code` | `nom` | `abonnement_mensuel_xof` | `commission_pct` | `fonctionnalites` |
|---|---|---:|---:|---|
| `starter` | Starter | 0 | 3.00 | `catalogue: true`, `commandes: true`, `gestion_stock: true`, `marketing_avance: false`, `statistiques_avancees: false` |
| `business` | Business | 5000 | 2.50 | `catalogue: true`, `commandes: true`, `gestion_stock: true`, `marketing_avance: true`, `statistiques_avancees: true` ; pas de clé `rapports_avances` |
| `premium` | Premium | 15000 | 2.00 | `catalogue: true`, `commandes: true`, `gestion_stock: true`, `marketing_avance: true`, `rapports_avances: true`, `statistiques_avancees: true` |

#### D11.2 Répartition dans `abonnements_boutiques`

`abonnements_boutiques` contient 0 ligne (`total = 0`, `actifs = 0`). La répartition est vide ; aucune conclusion sur les abonnements actifs ne peut être tirée de cette table.

En complément, `boutiques.plan_code` retourne : `starter` 4, `premium` 1, `business` 0. `business` est donc absent des boutiques observées.

#### D11.3 Références à `starter`, `business` et `premium`

| Emplacement | Constat |
|---|---|
| `admin.html:432` | Options du sélecteur de plan. |
| `admin.html:1320` | Repli d'affichage `b.plan_code || "starter"`. |
| `admin.html:1754` | Création de boutique avec `plan_code: "starter"`. |
| `supabase/schema.sql:91` | `plan_code` avec valeur par défaut `'starter'`. |
| `supabase/schema.sql:456` | Table `plans_boutiques`. |
| `supabase/schema.sql:462` | Colonne `fonctionnalites`. |
| `supabase/schema.sql:809` | Contrainte limitant `plan_code` à `starter`, `business`, `premium`. |
| `supabase/migrations/20261220100000_lot1_socle_multi_boutiques.sql:32,37` | Références aux plans dans la migration du socle. |
| `supabase/functions/admin-boutiques/index.ts:15` | Constante `PLANS`. |
| `supabase/functions/admin-boutiques/index.ts:128` | Plan par défaut `starter`. |
| `supabase/functions/admin-boutiques/index.ts:221` | Permission `commissions.taux` requise lors d'un changement de plan. |
| `tests/mock.ts:26,64-66,235,253` | Données de test des plans ; utilisent `prix_mensuel_xof` au lieu de `abonnement_mensuel_xof`. |
| `tests/functions/admin-boutiques/index.ts:15,128` | Constantes et défaut de plan dans les tests. |
| `docs/partner-dashboard/ARCHITECTURE.md:26` | Mentionne `fonctionnalites` dans l'état des lieux. |
| `docs/partner-dashboard/DECISIONS_OUVERTES.md` | Présent registre. |

Aucune autre référence à ces trois plans n'a été trouvée dans le code, les pages HTML ou les données partagées.

#### D11.4 Ce que chaque plan accorde déjà

Les clés de `fonctionnalites` ne sont lues par aucun flux. `admin-boutiques` valide seulement le code du plan et exige `commissions.taux` pour un changement de plan. `creer_commande_marketplace` lit seulement `commission_pct` pour figer le taux lors de la création d'une commande. Les fonctionnalités déclaratives ne sont donc pas des permissions appliquées.

| Clé | `starter` | `business` | `premium` | Effet constaté |
|---|---|---|---|---|
| `catalogue` | oui | oui | oui | Aucun contrôle trouvé. |
| `commandes` | oui | oui | oui | Aucun contrôle trouvé. |
| `gestion_stock` | oui | oui | oui | Aucun contrôle trouvé. |
| `marketing_avance` | non | oui | oui | Aucun contrôle trouvé. |
| `statistiques_avancees` | non | oui | oui | Aucun contrôle trouvé. |
| `rapports_avances` | absent | absent | oui | Aucun contrôle trouvé. |

#### D11.5 Modules non couverts par les fonctionnalités

En rapprochant les clés de `fonctionnalites` des modules du Partner Dashboard, les modules suivants ne sont **pas couverts** par une clé dédiée :

- Clients ;
- Finances / Règlements ;
- Vitrine ;
- Avis ;
- Équipe ;
- Assistance ;
- Notifications ;
- Journal ;
- Organisation / Paramètres.

Promotions ne dispose pas d'une clé dédiée : seule `marketing_avance` s'en approche, sans être une permission appliquée. Les modules Catalogue, Commandes et Stock sont couverts par `catalogue`, `commandes` et `gestion_stock` ; les statistiques et rapports le sont par `statistiques_avancees` et `rapports_avances`.

Cette liste est un constat, pas une proposition de grille. Aucun contrôle de plan n'est ajouté sans décision ultérieure.

### D12 — Alertes et assistant

**Décision :** alertes par règles d'abord ; assistant en langage naturel ensuite, après revue de sécurité.

Conséquences :

- les règles sont explicites, testables et journalisées ;
- l'assistant ne reçoit que des données filtrées par portée ;
- l'assistant ne déclenche aucune action sensible sans confirmation ;
- la revue de sécurité précède toute mise en service de l'assistant.

### D13 — Session et PIN

**Décision :** session partenaire de 8 h et PIN de 6 à 8 chiffres pour les nouveaux comptes ; conserver la politique existante pour staff, admin, vendeur et livreur ; 2FA ultérieure.

Conséquences :

- le jeton partenaire expire au bout de 8 h ;
- les nouveaux PIN partenaires font 6 à 8 chiffres ;
- les comptes existants ne sont pas modifiés par cette décision ;
- la 2FA est un sujet ultérieur, non inclus dans cette étape.

## 3. Points restant ouverts

1. **Validation de la matrice v2 (D7).** Les suffixes exacts et les totaux par rôle doivent être validés avant toute modification de `permissions.ts` ou des migrations.
2. **Déclaration de paiement.** Le circuit de vérification admin, les pièces acceptées et le format de la référence de transaction restent à préciser avant l'implémentation.
3. **Configuration par organisation.** Le nom de la table, les clés de modules et les valeurs par défaut restent à arrêter.
4. **Modèle de stock canonique (D5).** Le choix final entre `offres_boutique` et `product_variants` doit être confirmé avant le module Stock.
5. **Bascule de `vendeur.html`.** Les critères de parité et la date de bascule restent à définir.
6. **Assistant (D12).** Périmètre exact, fournisseur et revue de sécurité restent à cadrer.
7. **Plans (D11).** Aucune grille n'est proposée ; toute évolution reste soumise à une décision séparée.

## 4. Sources du relevé

Le relevé D11 et le relevé des commissions annulées ont été effectués en lecture seule via l'API Management Supabase du projet `sxnljgluhkldmztgyopk` (« Maison Casa », organisation `syarswwjyxqwfpnsjmpx`). Toutes les requêtes étaient des `SELECT`. Le jeton d'accès n'est pas recopié dans ce document.

Références de code et de schéma :

- `supabase/schema.sql` : `plans_boutiques`, `abonnements_boutiques`, `boutiques`, `commissions`, `releves_commission`, `reglements_commissions`, `sous_commandes`, `sous_commande_evenements`, `ajustements_commissions`, `evaluations`, `journal` ;
- `supabase/functions/admin-boutiques/index.ts` : plans, défaut et contrôle `commissions.taux` ;
- `supabase/functions/admin-commissions/` : règlement des relevés ;
- `admin.html` : sélection et création de plan ;
- `tests/mock.ts` et `tests/functions/admin-boutiques/index.ts` : données de test des plans.
