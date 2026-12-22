# Lot 1 — Étape 3 : préparation base et documentation

Statut : **Partie A terminée en lecture seule ; migrations, rollbacks et corrections de l'étape 3 validés localement sous PostgreSQL 17.12 ; aucun changement appliqué en production, aucun déploiement, aucun `git push`.**

## 1. Périmètre

- Partie A : constats en lecture seule sur la production, sans écriture ni migration.
- Partie B : migration de base idempotente, migrations D1/D2, D10 et configuration par organisation, rollbacks, tests sur base vide et sur copie locale du schéma live, mise à jour de `validate-schema.py` et de la CI.
- Partie C : corrections documentaires D7, relevé de `permissions.ts`, proposition de nom de table et de clés de configuration.
- Aucune modification de `schema.sql`, qui reste le snapshot de la production au 2026-12-18.

## 2. Partie A — constats en lecture seule

### 2.1 Migration non appliquée

La migration `20261220100000_lot1_socle_multi_boutiques.sql` n'est pas enregistrée dans `supabase_migrations.schema_migrations` (23 lignes, de `20261206004454` à `20261218120000`).

En production :

- `membres_organisation` conserve `user_id`, la clé étrangère vers `auth.users`, l'unicité `(organisation_id, user_id)` et l'ancienne contrainte de rôles ;
- `journal` ne possède pas `organisation_id` ;
- les tables `organisations`, `plans_boutiques`, `partenaires` et `membres_organisation` existent déjà, ainsi que `boutiques.organisation_id`.

### 2.2 Données de test

Les comptages ci-dessous proviennent uniquement de la production active `sn-marche-prod` (`sxnljgluhkldmztgyopk`, `eu-west-3`). Le projet de test `maison-casa-test` (`jnbyhtzqlwuvfjnfhkga`, `eu-west-3`) n'a pas pu être interrogé : les appels à la Management API ont échoué sur des délais d'attente `HTTP 544 Connection terminated due to connection timeout`. Aucun comptage de `maison-casa-test` n'est donc vérifié ni présenté ici ; les lignes marquées « test » ci-dessous sont des lignes de test observées dans la base de production.

`commissions` contient 12 lignes : 7 annulées de test pour 469 XOF et 5 réglées pour 1260 XOF.

| Commande annulée | Date | Montant |
|---|---|---:|
| `cc2f11af-5943-49be-ac13-974891eaefc2` | 2026-12-09 22:47:24 | 12 |
| `bd2c347b-ee5a-4c96-85df-f727a785efb5` | 2026-12-09 22:48:51 | 12 |
| `b56f0d98-d2ca-4ad2-8da4-41ea0a7ef024` | 2026-12-10 01:43:29 | 300 |
| `9f702480-b7d6-4eeb-ad68-2969fc2c60df` | 2026-12-10 01:43:32 | 3 |
| `2e884351-78d6-429c-9c61-cef05c046cf4` | 2026-12-10 01:43:32 | 60 |
| `3f519a01-b72d-449a-837e-e6f373415c12` | 2026-12-10 01:43:49 | 45 |
| `5e95652b-3279-4d78-a29d-9f5e096aa99b` | 2026-12-10 02:46:26 | 37 |

`sous_commandes` contient 16 lignes : 11 annulées de test et 5 livrées.

| Sous-commande | Référence | Date | Motif |
|---|---|---|---|
| `af3e2f66-99c2-44bc-ae4f-2d27c7282c89` | `SMC-CD1D14CCAAF7` | 2026-12-09 21:18:32 | `TEST P0 cleanup - annulation mono` |
| `f9eea9aa-f9ed-49c1-a0e9-f60d83c81947` | `SMC-5BECF0C8019C` | 2026-12-09 21:18:52 | `TEST P0 cleanup - annulation MC` |
| `37b45a95-31d6-4643-8e23-6d98e708e85c` | `SMC-AFC5B178151E` | 2026-12-09 21:18:52 | `TEST P0 cleanup - annulation multi test` |
| `4c403d22-aa85-4bf7-95fc-d401bc9c4ac0` | `SMC-589923E0A8F7` | 2026-12-09 21:19:50 | `TEST P0 cleanup - annulation concurrence` |
| `788e0809-c797-4f64-9abc-0e93e8f922a7` | `SMC-89ADF7F3FB96` | 2026-12-09 22:47:24 | `test post-deploiement` |
| `3a27fd8f-b53b-4f1d-9a92-3dbd27ac5c9e` | `SMC-5C6974CD7961` | 2026-12-09 22:48:51 | `fin test post-deploiement` |
| `75940ba9-3464-47c4-9f46-337856c4c407` | `SMC-33823CC0EC71` | 2026-12-10 01:43:29 | `Fin test OPENCODE-BOUTIQUE-TEST` |
| `8cfdea4c-3fd3-4aa9-890d-760f7e5d120c` | `SMC-509D461B93A2` | 2026-12-10 01:43:32 | `Fin test OPENCODE-BOUTIQUE-TEST` |
| `ef4d9469-1cf8-4d36-8d68-300679e6d1db` | `SMC-EA527980D282` | 2026-12-10 01:43:32 | `Fin test OPENCODE-BOUTIQUE-TEST` |
| `b2d12e2b-bd46-4cad-91ff-5a8813db50be` | `SMC-8A7FCC7C1947` | 2026-12-10 01:43:49 | `Fin test OPENCODE-BOUTIQUE-TEST` |
| `570dfe69-0c23-4152-a822-74672059c8c2` | `SMC-7CA51186BC77` | 2026-12-10 02:46:26 | `Test lot vendeur produit` |

Il n'existe pas de table `events` : les tables réelles sont `commande_evenements` (0 ligne) et `sous_commande_evenements` (43 lignes). Les événements de test sont au nombre de **23** : 11 créations (`19`, `20`, `21`, `22`, `27`, `29`, `32`, `33`, `34`, `35`, `40`), 11 `statut_modifie` vers `annulee` avec motif (`23`, `24`, `25`, `26`, `28`, `31`, `36`, `37`, `38`, `39`, `41`) et 1 `paiement_rejete` (`30`, motif `test post-deploiement`).

### 2.3 Projets et accès

- Projet `sxnljgluhkldmztgyopk` : `sn-marche-prod`, actif, `eu-west-3`.
- Projet de test `jnbyhtzqlwuvfjnfhkga` : `maison-casa-test`, actif, `eu-west-3` ; comptages non vérifiables lors de cette étape à cause des délais d'attente `HTTP 544` de la Management API.
- Le dépôt `https://github.com/Ajamat-tech/sn-marche` est public : aucune donnée personnelle ne doit être publiée dans la documentation. L'adresse e-mail personnelle auparavant citée dans ce rapport et dans sa copie de téléchargement a été retirée.
- `config.js` pointe vers `https://sxnljgluhkldmztgyopk.supabase.co/functions/v1` ; `supabase/.temp/linked-project.json` pointe vers `sxnljgluhkldmztgyopk`.
- Aucun nouveau projet n'est à créer. Le jeton Management API est stocké dans `~/.supabase/access-token` et n'a jamais été affiché. Aucune URL ou mot de passe PostgreSQL direct n'est disponible localement.

## 3. Partie B — migrations et rollbacks

### 3.1 Inventaire de `schema.sql`

Le snapshot `supabase/schema.sql` contient 43 tables, 6 vues, 16 fonctions, 4 séquences, 43 tables avec RLS, 0 policy, 43 clés primaires, 18 contraintes uniques, 154 contraintes check, 76 clés étrangères, 128 index et 10 triggers. Il comporte 291 lignes `alter table ... add constraint` (215 contraintes et 76 clés étrangères) et 67 lignes `CREATE INDEX`.

`validate-schema.py` attendait encore l'état antérieur à 43 tables et échouait sur sept compteurs. Il est aligné sur le snapshot actuel : 43 tables, 6 vues, 16 fonctions, 4 séquences, 43 RLS, 0 policy, 43 PK, 18 uniques, 154 checks, 76 FK, 128 index et 10 triggers. `schema.sql` n'est pas modifié : il reste la référence de la production actuelle, tandis que la CI vérifie l'état final après migrations.

### 3.2 Migration de base

`supabase/migrations/20261206000000_lot1_baseline_schema.sql` est antérieure à la première migration existante (`20261206004454`). Elle est générée depuis `schema.sql` avec des gardes d'idempotence : tables, séquences et index en `IF NOT EXISTS`, contraintes dans des blocs `DO` vérifiant `pg_constraint`, triggers dans des blocs `DO` vérifiant `pg_trigger`, fonctions et vues remplacées, privilèges et propriété conservés.

Deux gardes spécifiques vérifient que la colonne `membres_organisation.user_id` existe avant de recréer l'ancienne clé étrangère et l'ancienne unicité. Cette précaution permet de rejouer la baseline après la migration D1/D2, qui renomme `user_id` en `compte_id`.

Le rollback `supabase/rollbacks/20261206000000_lot1_baseline_schema_down.sql` vide le schéma public et restaure les privilèges par défaut. Il supprime aussi les objets des migrations suivantes : il est réservé à une base créée par la baseline ou à une base sauvegardée.

Pour éviter un effacement accidentel d'un schéma déjà peuplé, ce rollback exige `current_setting('app.rollback_baseline', true) = 'autorise'`. Sans cette confirmation, la présence d'un objet dans `pg_class`, `pg_proc` ou `pg_type` du schéma `public` provoque l'erreur `ROLLBACK_BASELINE_REFUSE` et l'échec du script ; un schéma vide reste rollbackable. La confirmation s'ajoute ponctuellement avec `PGOPTIONS='-c app.rollback_baseline=autorise' psql ...`. Cette garde évite une erreur de cible, elle ne constitue pas une frontière de privilèges.

### 3.3 Migration D1/D2 — `membres_organisation`

`supabase/migrations/20261220110000_lot1_membres_organisation.sql` :

- refuse la migration si `membres_organisation` n'est pas vide (`MEMBRES_ORGANISATION_NON_VIDE: migration D1/D2 attend une table vide`) ;
- renomme `user_id` en `compte_id` ou ajoute `compte_id`, puis le rend non nul ;
- supprime l'ancienne clé étrangère `auth.users`, l'ancienne unicité et l'ancienne contrainte de rôles ;
- ajoute `membres_organisation_compte_id_fkey` vers `public.comptes(id) on delete cascade` ;
- ajoute l'unicité `(organisation_id, compte_id)` ;
- remplace la contrainte de rôles par les huit rôles cibles : `proprietaire`, `responsable`, `acquisition`, `catalogue`, `relation`, `logistique`, `finance`, `lecture` ;
- ajoute l'index `membres_organisation_compte_idx (compte_id)` ;
- active RLS, retire tout accès à `public`, `anon` et `authenticated`, et accorde les droits à `service_role`.

Le rollback `supabase/rollbacks/20261220110000_lot1_membres_organisation_down.sql` refuse si la table n'est pas vide (`MEMBRES_ORGANISATION_NON_VIDE: rollback impossible sans conversion explicite`), puis rétablit les anciennes contraintes et le nom `user_id`.

### 3.4 Migration D10 — `journal.organisation_id`

`supabase/migrations/20261220120000_lot1_journal_organisation.sql` :

- ajoute `organisation_id uuid` si la colonne est absente ;
- vérifie la présence du trigger `journal_no_update`, sinon échoue avec `JOURNAL_TRIGGER_MISSING: journal_no_update introuvable` ;
- crée la table temporaire `journal_organisation_avant` (`on commit drop`) qui mémorise le nombre de lignes, le nombre de lignes déjà rattachées, le nombre de lignes restant à rattacher, le nombre de lignes réellement modifiées et une empreinte MD5 agrégée calculée hors `organisation_id` ;
- désactive `journal_no_update` uniquement dans la transaction, reprend `organisation_id` depuis `boutiques.organisation_id` pour les lignes dont `boutique_id` correspond et dont `organisation_id` est nul, récupère le nombre réel de lignes modifiées avec `GET DIAGNOSTICS`, puis réactive le trigger ;
- contrôle que le trigger est bien réactivé, que le nombre de lignes est inchangé, que l'empreinte hors `organisation_id` est inchangée, que le nombre de lignes modifiées correspond au nombre de lignes à rattacher, que le nombre de lignes rattachées a augmenté de ce nombre et qu'aucune ligne rattachable ne reste sans `organisation_id`. Un écart lève `JOURNAL_CONTROLE_ECHEC` et annule la migration ;
- insère une seule trace idempotente dans `journal` : `action = 'migration.journal_organisation'`, `ressource = 'journal'`, `ressource_id = '20261220120000'`, `acteur_id = 'migration:20261220120000'`, `acteur_nom = 'Migration D10'`, `acteur_role = 'service_role'`, avec les comptages et l'empreinte avant dans `avant` et les comptages et l'empreinte après dans `apres` ;
- crée l'index `journal_organisation_idx (organisation_id, created_at desc)`.

Aucune clé étrangère n'est ajoutée sur `journal.organisation_id` : la décision D10 ne la demande pas et le trigger append-only rendrait notamment `ON DELETE SET NULL` problématique. Les lignes sans boutique ou sans correspondance restent avec `organisation_id` nul ; aucune valeur n'est inventée.

Le rollback `supabase/rollbacks/20261220120000_lot1_journal_organisation_down.sql` supprime l'index et la colonne ; le trigger append-only reste en place.

### 3.5 Migration de configuration par organisation

`supabase/migrations/20261220130000_lot1_organisation_configuration.sql` crée `public.organisation_configuration` :

- `organisation_id uuid not null` ;
- `cle text not null` ;
- `valeur jsonb not null` ;
- `created_at timestamptz default now() not null` ;
- `updated_at timestamptz default now() not null` ;
- clé primaire `(organisation_id, cle)` ;
- clé étrangère `organisation_id` vers `public.organisations(id) on delete cascade` ;
- contrainte `char_length(cle) >= 1 and char_length(cle) <= 100` ;
- RLS activée, aucun accès `public`, `anon` ou `authenticated`, droits accordés à `service_role`.

Aucune ligne n'est insérée. Le rollback `supabase/rollbacks/20261220130000_lot1_organisation_configuration_down.sql` supprime la table et ses éventuelles valeurs.

### 3.6 Tests locaux

Les corrections de l'étape 3 ont été validées sur des bases PostgreSQL 17.12 locales temporaires, sans connexion à la production. La CI utilise la même version `postgres:17.12`.

Résultats de la validation de l'étape 3 :

- baseline seule sur base vide : 43 tables, 6 vues, 16 fonctions, 0 policy ;
- chaîne complète des migrations, avec le schéma `storage` et `storage.buckets`, appliquée deux fois sur base vide : 44 tables, 6 vues, 16 fonctions, 10 triggers non internes, une trace D10, trigger `journal_no_update` actif, colonne `journal.organisation_id` et index `journal_organisation_idx` présents ;
- validation D10 avec données : quatre lignes `journal` injectées, dont trois rattachables à une boutique et une sans boutique ; après D10, trois lignes sont rattachées à leur organisation, la ligne sans boutique reste nulle, l'empreinte hors `organisation_id` est inchangée et une seule trace `migration.journal_organisation` est créée ; un second passage ne crée pas de doublon de trace ;
- après migration, `UPDATE` sur `journal` échoue toujours avec le message d'ajout seul ; le rollback D10 retire la colonne et l'index, puis la migration réappliquée rétablit le rattachement et conserve une seule trace ;
- garde du rollback de baseline sur un schéma peuplé : sans confirmation, code de sortie 3 et message `ROLLBACK_BASELINE_REFUSE`, objets conservés ; une valeur autre que `autorise` est également refusée ; avec `app.rollback_baseline=autorise`, le schéma est vidé (0 table, 0 vue, 0 fonction, 0 type) ; le rollback sans confirmation sur un schéma vide réussit ;
- rollback puis réapplication de la migration de configuration : table absente après rollback, puis recréée avec RLS et 0 ligne ;
- `validate-schema.py` réussit sur le snapshot : 43 tables, 6 vues, 16 fonctions, 76 clés étrangères, aucun accès `anon`/`authenticated` au snapshot ;
- `tests/equipe.test.mjs` réussit : 14 routes `admin-*`, `boutique-media`, `vendeur-commandes` et `vendeur-statut` refusent le rôle `livreur` avec `HTTP 401` ; l'audit statique retrouve les 18 importateurs, l'exception `push-envoyer` par `memeSecret(..., config.cron_secret)`, aucun rôle `livreur` accepté et l'exigence `{ equipe: true }` lorsque `staff` et `admin` sont acceptés.

Les scripts D1/D2 n'ont pas été modifiés par les corrections de l'étape 3.

### 3.7 Intégration continue

`.github/workflows/ci.yml` est étendu et utilise l'image `postgres:17.12` :

- l'étape « Migrations sur la baseline » applique les migrations `20261220110000`, `20261220120000` et `20261220130000`, deux fois, et vérifie l'état final (44 tables, colonnes et contraintes D1/D2, D10 et configuration), dont une trace `migration.journal_organisation` unique et le trigger `journal_no_update` actif ;
- une étape « Baseline sur base vide » repart d'un schéma public vide, applique toutes les migrations deux fois et vérifie les mêmes compteurs et objets ;
- une étape « Garde du rollback baseline » tente le rollback sans confirmation et exige un échec non nul avec `ROLLBACK_BASELINE_REFUSE` et conservation des objets, puis confirme avec `app.rollback_baseline=autorise` jusqu'à un schéma vide et vérifie qu'un rollback sans confirmation réussit sur ce schéma vide ;
- l'étape « Valider la baseline SQL » conserve les compteurs du snapshot `schema.sql` (43 tables, 6 vues, 16 fonctions, 0 policy).

## 4. Partie C — documentation

### 4.1 Correction D7

`partenaire.clients.voir` est retirée aux rôles `acquisition`, `finance` et `lecture` afin de respecter le moindre privilège : ces rôles n'ont pas besoin de lire les données clients pour leurs missions. La correction est appliquée dans `docs/partner-dashboard/ARCHITECTURE.md` et `docs/partner-dashboard/DECISIONS_OUVERTES.md`.

Nouveaux totaux de la matrice v2 proposée :

| Rôle | Total |
|---|---:|
| `proprietaire` | 31 |
| `responsable` | 29 |
| `acquisition` | 11 |
| `catalogue` | 15 |
| `relation` | 19 |
| `logistique` | 15 |
| `finance` | 10 |
| `lecture` | 14 |

D7 reste une proposition soumise à validation ; aucune permission n'est ajoutée au code.

### 4.2 Relevé de `permissions.ts`

- `roleEquipe()` retourne `partner` pour un acteur partenaire avant toute lecture de `equipe_role` (`supabase/functions/_shared/permissions.ts:81-86`).
- `permissionsDe()` retourne une liste vide pour un partenaire (`permissions.ts:100-101`).
- `exiger()` refuse un partenaire avant la vérification de rôle (`permissions.ts:118-119`).

Conclusion : il n'existe pas d'escalade partenaire vers les permissions staff. Le repli `proprietaire` de la ligne 86 ne concerne que les comptes non partenaires dont `equipe_role` est nul ou invalide ; il est conservé pour les 7 comptes staff historiques conformément à l'étape 2. Ce repli reste toutefois un risque latent : un compte `staff`, `vendeur` ou `livreur` dont `equipe_role` est nul ou invalide serait résolu en `proprietaire`, et `permissionsDe()` accorderait alors les permissions propriétaire si `exiger()` était atteint. Les routes HTTP actuelles ne présentent pas cette combinaison pour les fonctions importatrices : `verifyActeur()` contrôle les rôles acceptés et `exiger()` avec `{ equipe: true }` refuse un rôle sans appartenance d'équipe. Le repli ne doit pas être retiré à cette étape ; une évolution ultérieure devra renseigner explicitement `equipe_role` ou réduire ce repli.

Les 18 fonctions qui importent `permissions.ts` sont les 14 `admin-*` (`admin-acces`, `admin-alertes`, `admin-avis`, `admin-boutiques`, `admin-commissions`, `admin-comptes`, `admin-contenu`, `admin-equipe`, `admin-journal`, `admin-livreurs`, `admin-missions`, `admin-parametres`, `admin-produits`, `admin-visuels`), puis `boutique-media`, `vendeur-commandes`, `vendeur-statut` et `push-envoyer`. Les 14 `admin-*` appellent `verifyActeur(req, ["admin"], ...)`. `boutique-media`, `vendeur-commandes` et `vendeur-statut` exigent les rôles `staff`/`admin` et `{ equipe: true }`. `push-envoyer` est l'exception sans `verifyActeur` : elle compare le secret cron avec `memeSecret(..., config.cron_secret)`. `push-abonnement` accepte `livreur` mais n'importe pas `permissions.ts`. Les fonctions `vendeur-catalogue`, `vendeur-image`, `vendeur-produit`, `vendeur-produit-variantes`, `vendeur-stock` et `vendeur-variantes` appellent `verifyActeur(req, ["staff", "admin"], db)` sans importer `permissions.ts`.

`tests/equipe.test.mjs` couvre les non-régressions : un compte `livreur` avec `equipe_role` nul reçoit `HTTP 401` sur les 14 routes `admin-*` (GET), sur `boutique-media` (GET), sur `vendeur-commandes` (GET) et sur `vendeur-statut` (POST avec une charge utile valide). Un contrôle statique parcourt les 18 importateurs, vérifie l'exception `push-envoyer` par le motif `memeSecret(..., config.cron_secret)`, refuse la présence du rôle `livreur` dans les rôles acceptés et impose `{ equipe: true }` lorsqu'un importateur accepte à la fois `staff` et `admin`.

### 4.3 Configuration par organisation

Nom proposé et retenu pour la table : `organisation_configuration`.

Clés proposées, namespacées et sans valeur par défaut insérée :

- `module.tableau`
- `module.commandes`
- `module.catalogue`
- `module.stock`
- `module.clients`
- `module.finance`
- `module.reglements`
- `module.statistiques`
- `module.promotions`
- `module.vitrine`
- `module.avis`
- `module.equipe`
- `module.assistance`
- `module.notifications`
- `module.journal`

Valeur proposée : `{"actif": boolean}`. L'absence de clé signifie que le module est actif par défaut : aucune ligne n'est nécessaire pour l'activer. Une ligne n'est créée que pour désactiver explicitement un module avec `{"actif": false}`. La valeur `{"actif": true}` est équivalente à l'absence de la clé et ne doit pas être injectée par défaut. La clé `module.declaration_paiement` pourra être ajoutée après validation de D7. Aucun seed n'est écrit à cette étape.

## 5. Risques, ordre de déploiement et limites

- La baseline est un snapshot de la production au 2026-12-18 ; toute dérive live postérieure devra être traitée par une migration dédiée.
- La baseline `20261206000000` est antérieure aux 23 migrations déjà enregistrées en production (`20261206004454` à `20261218120000`). Elle ne doit pas être rejouée comme une migration en attente sur cette base peuplée. Après vérification que l'état de production correspond à son snapshot, `supabase migration repair --status applied 20261206000000` peut aligner l'historique : cette commande ne fait que marquer la migration dans l'historique et n'exécute jamais son SQL. Elle ne doit jamais servir à considérer D1/D2, D10 ou la configuration comme appliquées avant leur exécution réelle. Sur une base vide, la baseline reste appliquée normalement avant les migrations suivantes.
- `20261220100000_lot1_socle_multi_boutiques.sql` n'est pas enregistrée en production alors que les objets qu'elle déclare y existent déjà (notamment `organisations`, `boutiques.organisation_id`, `plans_boutiques`, `partenaires` et `membres_organisation`). Elle est idempotente et doit être appliquée avant D1/D2, ou son état doit être strictement vérifié puis aligné par `migration repair` si l'outil l'exige ; ne pas la marquer appliquée sans ce contrôle.
- Ordre production proposé, sous réserve d'une autorisation écrite et d'une sauvegarde vérifiable : (1) contrôler l'état live et l'équivalence avec la baseline, puis aligner l'historique de la baseline si nécessaire ; (2) appliquer `20261220100000` (socle multi-boutiques) et vérifier colonnes, contraintes et privilèges ; (3) revérifier que `membres_organisation` est vide, appliquer D1/D2 `20261220110000` et contrôler `compte_id`, les clés étrangères, les huit rôles, les index et RLS ; (4) appliquer D10 `20261220120000` et contrôler le rattachement, l'empreinte, les compteurs, le trigger actif, l'index et la trace unique ; (5) appliquer la configuration `20261220130000` et contrôler la table, RLS, les droits et l'absence de lignes par défaut ; (6) effectuer les contrôles finaux et consigner les résultats. Aucune étape n'est exécutée à ce stade.
- Un `migration repair --status applied` ne remplace jamais l'exécution de D1/D2, D10 ou de la configuration. La migration D1/D2 échoue volontairement si `membres_organisation` n'est pas vide ; l'état vide constaté en production doit être revérifié au moment de l'application.
- Les lignes `journal` sans boutique rattachée ou sans correspondance restent sans `organisation_id`. D10 ne fournit pas de règle de rattachement pour ces lignes. De plus, `journal.ts` continue d'insérer les nouvelles lignes sans `organisation_id` : D10 ne corrige que le passé, et une évolution séparée du helper sera nécessaire pour les écritures futures.
- Les comptages du projet `maison-casa-test` n'ont pas pu être vérifiés (`HTTP 544`) et ne doivent pas être présentés comme acquis. Le dépôt GitHub est public : les rapports ne doivent contenir ni adresse personnelle ni secret ; l'adresse personnelle a été retirée de ce rapport et de sa copie.
- Les tests de l'étape 3 ont utilisé PostgreSQL 17.12 local, comme la CI (`postgres:17.12`). Aucune migration n'est appliquée en production, aucun déploiement et aucun `git push` n'ont été effectués.
