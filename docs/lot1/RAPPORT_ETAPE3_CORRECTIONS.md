# Lot 1 — Étape 3 : rapport des corrections

Statut : **les neuf corrections sont appliquées localement et validées sous PostgreSQL 17.12. Aucune écriture en production, aucune migration distante, aucun déploiement, aucun `git push`.**

## 1. Objet

Ce rapport récapitule les corrections apportées aux migrations, aux rollbacks, aux tests, à la CI et à la documentation de l'étape 3. Le rapport principal `docs/lot1/RAPPORT_ETAPE3.md` et sa copie `/sdcard/Download/RAPPORT_ETAPE3.md` sont alignés sur ces corrections.

## 2. Les neuf corrections

### 2.1 Sémantique de la configuration par organisation

Le commentaire de `supabase/migrations/20261220130000_lot1_organisation_configuration.sql` indique désormais que l'absence de clé signifie que le module est **actif par défaut**. Une ligne n'est créée que pour désactiver explicitement un module avec `{"actif": false}`. La valeur `{"actif": true}` est équivalente à l'absence de la clé et ne doit pas être insérée par défaut.

Aucun comportement SQL n'est modifié et aucune ligne n'est injectée dans `organisation_configuration`.

### 2.2 Garde du rollback de baseline

`supabase/rollbacks/20261206000000_lot1_baseline_schema_down.sql` exige maintenant `current_setting('app.rollback_baseline', true) = 'autorise'`. Sans cette confirmation, la présence d'un objet dans `pg_class`, `pg_proc` ou `pg_type` du schéma `public` fait échouer le script avec `ROLLBACK_BASELINE_REFUSE`. Un schéma vide reste rollbackable sans option.

La confirmation ponctuelle s'utilise avec `PGOPTIONS='-c app.rollback_baseline=autorise' psql ...`. Cette garde évite un effacement accidentel ; elle ne prétend pas être une frontière de privilèges.

### 2.3 Distinguer production et projet de test

Les constats sont explicitement rattachés aux projets suivants :

| Projet | Identifiant | État | Région |
|---|---|---|---|
| `sn-marche-prod` | `sxnljgluhkldmztgyopk` | actif | `eu-west-3` |
| `maison-casa-test` | `jnbyhtzqlwuvfjnfhkga` | actif | `eu-west-3` |
| ancien projet inactif | `rwpfvunnalddynhjrumf` | inactif | `eu-west-1` |

Les comptages de `commissions`, `sous_commandes`, `journal` et `membres_organisation` présentés dans `RAPPORT_ETAPE3.md` sont ceux de la production `sn-marche-prod`. Les lignes marquées « test » dans cette base sont des données de test observées en production ; elles ne constituent pas des comptages du projet `maison-casa-test`.

### 2.4 Comptages de `maison-casa-test` non vérifiés

Le projet `maison-casa-test` n'a pas pu être interrogé : les appels à la Management API ont échoué sur des délais d'attente `HTTP 544 Connection terminated due to connection timeout`. Le rapport principal précise que les comptages de ce projet ne sont pas vérifiés et ne figurent donc pas comme des constats acquis. Aucun chiffre de test n'est avancé sans preuve.

### 2.5 Contrôles D10, trace d'audit et limites

`supabase/migrations/20261220120000_lot1_journal_organisation.sql` :

- ajoute `journal.organisation_id` et l'index `journal_organisation_idx (organisation_id, created_at desc)` ;
- vérifie la présence du trigger `journal_no_update` ;
- utilise une table temporaire `journal_organisation_avant` (`on commit drop`) pour relever les lignes, lignes déjà rattachées, lignes à rattacher, lignes modifiées et une empreinte MD5 agrégée hors `organisation_id` ;
- désactive le trigger dans la transaction, rattache les lignes dont la boutique est connue, récupère le nombre de lignes modifiées avec `GET DIAGNOSTICS`, puis réactive le trigger ;
- vérifie le trigger actif, les compteurs, l'empreinte inchangée, l'égalité `modifiees = a_rattacher`, la progression des lignes rattachées et l'absence de ligne rattachable restante ; un écart lève `JOURNAL_CONTROLE_ECHEC` et annule la migration ;
- insère une trace idempotente `action = 'migration.journal_organisation'`, `ressource = 'journal'`, `ressource_id = '20261220120000'`, `acteur_id = 'migration:20261220120000'`, `acteur_nom = 'Migration D10'`, `acteur_role = 'service_role'`, avec l'état avant et après.

Limite : `supabase/functions/_shared/journal.ts` insère encore les nouvelles lignes sans `organisation_id`. D10 ne rattrape que les lignes existantes ; les futures écritures resteront sans organisation jusqu'à une évolution séparée du helper, non réalisée ici. Aucune clé étrangère n'est ajoutée à `journal.organisation_id`.

### 2.6 Repli `proprietaire` : risque documenté, code conservé

Le repli de `roleEquipe()` dans `supabase/functions/_shared/permissions.ts` n'est pas modifié. Il concerne les comptes non partenaires dont `equipe_role` est nul ou invalide et retourne `proprietaire`. Le rapport documente le risque latent : un compte `staff`, `vendeur` ou `livreur` avec un `equipe_role` nul ou invalide pourrait recevoir les permissions propriétaire si `exiger()` était atteint.

Les routes importatrices contrôlent aujourd'hui les rôles et l'appartenance à l'équipe (`verifyActeur()` avec `{ equipe: true }`), ce qui empêche cette combinaison sur les chemins testés. Une évolution ultérieure devra renseigner explicitement `equipe_role` ou réduire ce repli ; aucune modification de `permissions.ts` n'est faite à cette étape.

### 2.7 Tests de non-régression `livreur` et audit des importateurs

L'audit recense 18 fonctions qui importent `permissions.ts` :

- 14 fonctions `admin-*` : `admin-acces`, `admin-alertes`, `admin-avis`, `admin-boutiques`, `admin-commissions`, `admin-comptes`, `admin-contenu`, `admin-equipe`, `admin-journal`, `admin-livreurs`, `admin-missions`, `admin-parametres`, `admin-produits`, `admin-visuels` ;
- `boutique-media`, `vendeur-commandes` et `vendeur-statut`, qui acceptent `staff`/`admin` et exigent `{ equipe: true }` ;
- l'exception `push-envoyer`, qui n'utilise pas `verifyActeur()` mais compare le secret cron avec `memeSecret(..., config.cron_secret)`.

`push-abonnement` accepte `livreur` mais n'importe pas `permissions.ts`. Les fonctions `vendeur-catalogue`, `vendeur-image`, `vendeur-produit`, `vendeur-produit-variantes`, `vendeur-stock` et `vendeur-variantes` appellent `verifyActeur(req, ["staff", "admin"], db)` sans importer `permissions.ts`.

`tests/equipe.test.mjs` ajoute un compte `livreur` avec `equipe_role` nul et vérifie un refus `HTTP 401` :

- GET sur les 14 routes `admin-*` et sur `boutique-media` ;
- GET sur `vendeur-commandes` ;
- POST sur `vendeur-statut` avec une charge utile valide (`id` et `statut`).

Le test statique lit les 18 importateurs, vérifie l'exception `push-envoyer`, refuse le rôle `livreur` dans les rôles acceptés et impose `{ equipe: true }` lorsqu'un importateur accepte `staff` et `admin`.

### 2.8 Adresse personnelle et dépôt public

L'adresse e-mail personnelle a été retirée de `docs/lot1/RAPPORT_ETAPE3.md` et de sa copie `/sdcard/Download/RAPPORT_ETAPE3.md`. Elle n'est pas reproduite dans ce rapport. La documentation signale que le dépôt `https://github.com/Ajamat-tech/sn-marche` est public et qu'aucune donnée personnelle ou secret ne doit y être publié.

### 2.9 Ordre de déploiement, baseline et `migration repair`

La procédure production est détaillée au paragraphe 5 de `RAPPORT_ETAPE3.md` et n'est pas exécutée. Points essentiels :

- la baseline `20261206000000` est antérieure aux 23 migrations déjà enregistrées (`20261206004454` à `20261218120000`) et ne doit pas être rejouée sur une production peuplée ; après vérification de l'équivalence du schéma, `supabase migration repair --status applied 20261206000000` peut aligner l'historique, sans exécuter son SQL ;
- `20261220100000_lot1_socle_multi_boutiques.sql` n'est pas enregistrée en production alors que les objets correspondants existent déjà ; elle est idempotente et doit être appliquée avant D1/D2, ou strictement vérifiée puis alignée par `migration repair` si nécessaire ;
- ordre proposé : vérification de la baseline et de l'historique, socle `20261220100000`, D1/D2 `20261220110000` après revérification que `membres_organisation` est vide, D10 `20261220120000`, configuration `20261220130000`, puis contrôles finaux ;
- `migration repair` ne fait que marquer l'historique et ne remplace jamais l'exécution de D1/D2, D10 ou de la configuration.

## 3. Fichiers modifiés et livrables

- `supabase/migrations/20261220130000_lot1_organisation_configuration.sql` : commentaire de sémantique.
- `supabase/migrations/20261220120000_lot1_journal_organisation.sql` : contrôles, empreinte, trace idempotente.
- `supabase/rollbacks/20261206000000_lot1_baseline_schema_down.sql` : garde `app.rollback_baseline`.
- `.github/workflows/ci.yml` : image `postgres:17.12`, assertions trace/trigger et étape de garde du rollback.
- `tests/equipe.test.mjs` : compte `livreur`, contrôles HTTP et audit statique des importateurs.
- `docs/lot1/RAPPORT_ETAPE3.md` : rapport corrigé.
- `/sdcard/Download/RAPPORT_ETAPE3.md` : copie identique du rapport corrigé.
- `docs/lot1/RAPPORT_ETAPE3_CORRECTIONS.md` : présent rapport.

Les scripts D1/D2, `schema.sql`, `permissions.ts` et `journal.ts` ne sont pas modifiés. Aucun fichier n'est supprimé du dépôt.

## 4. Validation locale PostgreSQL 17.12

Les étapes CI ont été reproduites localement avec PostgreSQL 17.12, sans connexion à la production. Le workflow hébergé GitHub n'a pas été exécuté.

- Baseline sur base vide : 43 tables, 6 vues, 16 fonctions, 0 policy.
- Chaîne complète avec `storage`/`storage.buckets`, deux passages : 44 tables, 6 vues, 16 fonctions, 10 triggers non internes, 1 trace D10, trigger `journal_no_update` actif, colonne `organisation_id` et index `journal_organisation_idx` présents.
- D10 avec données : 4 lignes `journal` injectées (3 rattachables, 1 sans boutique) ; 3 lignes rattachées, 1 restée nulle, empreinte hors `organisation_id` inchangée (`e45b0a3202a5ad96442a97f111fc1339`), une trace unique avec `avant` et `apres` ; second passage sans doublon de trace ; `UPDATE` refusé avant et après migration par le trigger d'ajout seul.
- Rollback D10 : colonne et index supprimés ; réapplication : rattachement rétabli et trace toujours unique.
- Garde de baseline : sans bypass, code 3 et `ROLLBACK_BASELINE_REFUSE` sur schéma peuplé, objets conservés ; valeur autre que `autorise` refusée ; avec `app.rollback_baseline=autorise`, schéma vidé (0 table, 0 vue, 0 fonction, 0 type) ; rollback sans bypass sur schéma vide réussi (code 0).
- Rollback puis réapplication de la configuration : table supprimée puis recréée avec RLS et 0 ligne.
- `tests/equipe.test.mjs` : succès.
- `validate-schema.py` : succès (43 tables, 6 vues, 16 fonctions, 76 clés étrangères, aucun accès `anon`/`authenticated` au snapshot).
- Contrôles de syntaxe Python et JavaScript et `git diff --check` : succès.

## 5. Limites et état final

- Aucune écriture distante, migration en production, suppression distante, création de projet, de branche distante, de PR, de déploiement ou `git push`.
- Les comptages de `maison-casa-test` restent non vérifiés à cause des `HTTP 544`.
- Le repli `proprietaire` reste en place et devra être traité par une évolution dédiée.
- Les nouvelles lignes `journal` restent sans `organisation_id` tant que `journal.ts` n'est pas adapté par une évolution séparée.
- Les migrations D1/D2, D10, la configuration et le socle ne sont pas appliqués en production. Toute suite exige une autorisation écrite.
