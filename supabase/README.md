# Backend Supabase – SN MARKET

Ce dossier contient tout le backend de la plateforme SN MARKET : commandes de tous les clients, catalogue multi-boutiques, stock, espace vendeur et espace administrateur. La boutique historique `maison-casa` conserve son identifiant technique.

## 1. Créer le projet et la base
1. Créer un projet sur https://supabase.com.
2. Ouvrir **SQL Editor**, exécuter `schema.sql` (baseline complète : 43 tables, 16 fonctions, 6 vues), puis `seed.sql`.
   Les migrations de `supabase/migrations/` documentent l'historique déjà intégré à cette baseline, y compris `20261212100000_boutique_medias_suppression.sql`, `20261213100000_equipe_roles_acces.sql`, `20261214100000_livreurs_dossiers.sql` et `20261214120000_missions_livreur_compte.sql` : ne pas les rejouer sur une base créée avec `schema.sql`. Pour une base existante, appliquer uniquement les nouvelles migrations dans l'ordre.
   La sécurité repose sur RLS active et aucun grant `anon`/`authenticated` : le navigateur ne peut rien lire ni écrire directement, seules les fonctions `service_role` y accèdent.

## 2. Générer les PIN et les secrets
Sur votre ordinateur (Node.js installé) :
```
node supabase/scripts/hash-pin.mjs 123456 vendeur
node supabase/scripts/hash-pin.mjs 654321 admin
```
Le premier affiche `VENDEUR_PIN_SALT`, `VENDEUR_PIN_HASH` et `TOKEN_SECRET` ; le second `ADMIN_PIN_SALT` et `ADMIN_PIN_HASH`.
Choisissez un PIN admin différent de celui du vendeur (6 à 8 chiffres conseillés). Les PIN ne sont stockés nulle part en clair.
Ensuite, l'admin pourra changer le PIN du vendeur depuis son interface.

## 3. Installer la CLI et déployer
```
npm i -g supabase
supabase login
supabase init                      # une seule fois, à la racine du projet
supabase link --project-ref <REF>  # REF = identifiant du projet
```

Sous Termux, le binaire téléchargé est un exécutable glibc. Le lancer via `grun`, pas directement :
```
alias supabase='grun /data/data/com.termux/files/home/dl/supabase'
supabase --version
```
Fusionner `config.toml.example` dans `supabase/config.toml` (les fonctions gèrent leur propre authentification).

Enregistrer les secrets (remplacer par les valeurs affichées) :
```
supabase secrets set VENDEUR_PIN_SALT=... VENDEUR_PIN_HASH=... ADMIN_PIN_SALT=... ADMIN_PIN_HASH=... TOKEN_SECRET=... ALLOWED_ORIGIN=https://VOTRE-COMPTE.github.io
```

### Poivre des PIN partenaires
Les fonctions partenaires (`partenaire-auth`, `admin-partenaires`, `admin-organisations`) exigent le secret `PIN_PEPPER` en plus des secrets ci-dessus. Générer 32 octets aléatoires hors dépôt, par exemple :
```
openssl rand -hex 32
```
Enregistrer la valeur avec `supabase secrets set PIN_PEPPER=<valeur>` avant de déployer ces fonctions. Ne jamais écrire le pepper dans le dépôt, les journaux ou les rapports. Les PIN partenaires sont stockés avec le préfixe `v2$` : HMAC-SHA256 du PIN avec `PIN_PEPPER`, puis PBKDF2-SHA256 à 100 000 itérations avec un sel par compte. Les anciens hash partenaires sans préfixe sont refusés : réinitialiser leur PIN depuis l'administration avant toute connexion. La perte ou la rotation de `PIN_PEPPER` invalide tous les hash `v2$` ; prévoir la réinitialisation de tous les PIN partenaires avant toute rotation.

### Blocage des modules partenaires selon le plan
Désactivé par défaut. `supabase secrets set PARTENAIRE_BLOCAGE_PLAN=actif` l'active et `supabase secrets unset PARTENAIRE_BLOCAGE_PLAN` le retire, sans redéployer. La grille est `plans_boutiques.fonctionnalites` : `statistiques_avancees` commande Statistiques, `marketing_avance` commande Promotions ; seule la valeur `false` bloque. Les organisations de type `interne` ne sont jamais bloquées.

Pour les notifications Web Push, générer une paire VAPID P-256 et enregistrer :
```
supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:contact@votre-domaine.sn
```
`VAPID_PUBLIC_KEY` fait 65 octets (base64url, commence par `B`), `VAPID_PRIVATE_KEY` 32 octets. Après déploiement de `push-envoyer`, renseigner l'endpoint puis activer le cron :
```sql
update public.push_config
set endpoint_url = 'https://<ref>.supabase.co/functions/v1/push-envoyer',
    actif = true,
    rappel_minutes = 2
where id;
```
Le `cron_secret` est généré par la migration ; le job `sn-market-push-rappels` l'utilise automatiquement chaque minute.
`ALLOWED_ORIGIN` = adresse exacte du site, sans slash final. Elle est obligatoire : sans elle, les navigateurs bloquent tous les appels (aucun site n'est autorisé).

Déployer les 39 fonctions :
```
supabase functions deploy catalogue --no-verify-jwt
supabase functions deploy boutiques --no-verify-jwt
supabase functions deploy boutique-image --no-verify-jwt
supabase functions deploy boutique-media --no-verify-jwt
supabase functions deploy boutique-bannieres --no-verify-jwt
supabase functions deploy commande --no-verify-jwt
supabase functions deploy commande-marketplace --no-verify-jwt
supabase functions deploy client-compte --no-verify-jwt
supabase functions deploy client-commandes --no-verify-jwt
supabase functions deploy client-paiement --no-verify-jwt
supabase functions deploy client-avis --no-verify-jwt
supabase functions deploy avis-boutique --no-verify-jwt
supabase functions deploy admin-avis --no-verify-jwt
supabase functions deploy paiement-verifier --no-verify-jwt
supabase functions deploy vendeur-login --no-verify-jwt
supabase functions deploy vendeur-commandes --no-verify-jwt
supabase functions deploy vendeur-statut --no-verify-jwt
supabase functions deploy vendeur-stock --no-verify-jwt
supabase functions deploy vendeur-catalogue --no-verify-jwt
supabase functions deploy vendeur-image --no-verify-jwt
supabase functions deploy vendeur-produit --no-verify-jwt
supabase functions deploy vendeur-variantes --no-verify-jwt
supabase functions deploy admin-login --no-verify-jwt
supabase functions deploy admin-produits --no-verify-jwt
supabase functions deploy admin-parametres --no-verify-jwt
supabase functions deploy admin-comptes --no-verify-jwt
supabase functions deploy admin-boutiques --no-verify-jwt
supabase functions deploy admin-equipe --no-verify-jwt
supabase functions deploy admin-acces --no-verify-jwt
supabase functions deploy admin-journal --no-verify-jwt
supabase functions deploy admin-livreurs --no-verify-jwt
supabase functions deploy livreur-login --no-verify-jwt
supabase functions deploy livreur-missions --no-verify-jwt
supabase functions deploy admin-missions --no-verify-jwt
supabase functions deploy suivi --no-verify-jwt
supabase functions deploy admin-alertes --no-verify-jwt
supabase functions deploy admin-commissions --no-verify-jwt
supabase functions deploy contenu-site --no-verify-jwt
supabase functions deploy admin-contenu --no-verify-jwt
supabase functions deploy admin-visuels --no-verify-jwt
supabase functions deploy push-abonnement --no-verify-jwt
supabase functions deploy push-envoyer --no-verify-jwt
```

## 4. Brancher le site
Renseigner **une seule ligne**, dans `config.js` (partagé par le site, le vendeur, l'admin et le suivi) :
```
API_URL: "https://<REF>.supabase.co/functions/v1",
```
Puis incrémenter la version du cache dans `sw.js` et redéployer le site.

## 5. Vérifier
1. Le site affiche le catalogue (si le serveur est injoignable, il utilise la copie en cache ou le catalogue par défaut).
2. Passer une commande en choisissant le **jour** et l'heure de livraison : elle apparaît dans **Table Editor > commandes** et dans `vendeur.html` (PIN vendeur), avec le créneau demandé.
3. Dans `vendeur.html > Catalogue`, créer une offre (prix, stock) : elle apparaît sur le site. Dans `Stock`, mettre un produit en rupture : il devient « Indisponible ».
4. Après une commande, le client voit son numéro et `suivi.html` affiche l'avancement ; le vendeur entend une alerte à chaque nouvelle commande (touchez l'écran une fois pour activer le son).
5. Dans `admin.html` (PIN admin) : ajouter un produit, changer un prix, modifier les frais, exporter le CSV, annuler une commande avec motif (le client le voit sur `suivi.html`), fermer la boutique (bandeau rouge sur le site et commandes refusées), régler les horaires de livraison.

**Mise à jour d'une installation existante** : appliquer les migrations de `supabase/migrations/` dans l'ordre, en terminant par `20261218120000_avis_moderes.sql`, puis redéployer les fonctions concernées. Le lot missions sécurisées est déployé en production depuis le 2026-12-18 (`admin-missions` v3, `livreur-missions` v3, `suivi` v11). Le lot avis commentés et modérés est déployé depuis le 2026-12-18 : migration `20261218120000_avis_moderes.sql` appliquée et historisée, `client-avis`, `avis-boutique`, `admin-avis`, `admin-equipe` et `admin-acces` redéployées, 42/42 fonctions ACTIVE, cache SW v69. Les fonctions `livreur-login`, `livreur-missions` et `admin-missions` complètent le lot Livreurs autonome et sont déployées en production depuis le 2026-12-14, avec la migration appliquée et historisée. Le lot avis boutique est déployé depuis le 2026-12-15 (commit `034c406`, CI `49576533337`, Pages `49576533410`, cache SW v60) : 37/37 fonctions ACTIVE (`client-avis` v1, `boutiques` v5, `catalogue` v15, `client-compte` v6, `client-commandes` v3), aucun changement de schéma. Le lot Web Push est déployé côté backend le 2026-12-15 : migration `20261215130000_web_push.sql` appliquée, `push-abonnement` v1 et `push-envoyer` v1 ACTIVE, 39/39 fonctions ; le frontend `alertes.js`, les boutons de notifications et le cache SW v61 sont prêts mais pas encore publiés. Le frontend `livreur.html` et l'onglet admin **Courses** sont publiés (commit `ddd8e47`, cache SW v48). Les lots Boutique et Équipe sont déployés en production depuis le 2026-12-14, avec les migrations appliquées et historisées. Le projet live est déjà en v9 : ne pas réappliquer la RPC `creer_commande_marketplace`.

## 6. Schéma de référence
- `supabase/schema.sql` est la baseline complète de l'état cible des lots Boutique, Équipe, Livreurs, Variantes, Catalogue persistant, Web Push et Code de livraison : 43 tables, 6 vues, 16 fonctions. Les migrations restent l'historique ; la baseline décrit l'état final. La migration `20261209220000_annulation_marketplace.sql` ajoute la RPC `annuler_sous_commande_marketplace` ; `20261209230000_commissions_marketplace.sql` ajoute le trigger de commissions ; `20261210160000_date_heure_livraison.sql` ajoute le jour et l'heure de livraison ; `20261210213000_releves_commission.sql` ajoute les relevés et règlements ; `20261211150000_contenu_site.sql` ajoute `contenu_site` ; `20261212120000_boutiques_logo_banniere.sql` ajoute `boutiques.banniere_path` et le bucket `boutiques-images` ; `20261212100000_boutique_medias_suppression.sql` ajoute `boutique_bannieres`, le backfill, la vue `boutiques_compteurs` et la fonction `supprimer_boutique_vide` ; `20261213100000_equipe_roles_acces.sql` ajoute `comptes.equipe_role` et `demandes_acces` ; `20261214100000_livreurs_dossiers.sql` ajoute `livreurs_dossiers`, `livreurs_documents`, leurs index et le bucket privé `livreurs-documents` ; `20261214120000_missions_livreur_compte.sql` rattache `missions_logistiques` aux comptes livreurs (`livreur_compte_id`, FK et index) ; `20261215130000_web_push.sql` ajoute `push_config`, `push_abonnements`, `push_envois`, leurs index et le job `pg_cron` `sn-market-push-rappels` ; `20261216100000_produits_variantes_persistance.sql` ajoute `product_variants` et les colonnes de variantes ; `20261218090000_code_livraison_missions.sql` ajoute `missions_logistiques.code_livraison` (code à 6 chiffres du client, vérifié par le livreur pour livrer) ; `20261218120000_avis_moderes.sql` fixe le statut par défaut des évaluations à `en_attente` et étend la contrainte aux quatre statuts.
- Régénérer après une migration : `SUPABASE_ACCESS_TOKEN=... python3 supabase/scripts/generate-schema.py supabase/schema.sql`.
- Valider sur un PostgreSQL local jetable : `python3 supabase/scripts/validate-schema.py` (nécessite `initdb`, `pg_ctl` et `psql`). Le script vérifie la structure, les privilèges et l'absence d'accès `anon`/`authenticated`.
- Ne pas rejouer `schema.sql` sur une base existante : appliquer uniquement les nouvelles migrations.

## Ce que fait chaque fonction
| Fonction | Accès | Rôle |
|---|---|---|
| `catalogue` | public (lecture) | produits actifs, offres par boutique, stock, frais de livraison et note moyenne/nombre d'avis publiés par boutique |
| `boutiques` | public (lecture) | boutiques actives, identifiant public = slug, sans UUID ; note moyenne et nombre d'avis publiés |
| `boutique-image` | admin ou staff (sa boutique) | ancienne route de téléversement logo/bannière unique, conservée pour compatibilité ; le front utilise `boutique-media` |
| `boutique-media` | admin ou staff (sa boutique) | téléverse le logo et jusqu'à 3 bannières (900 Ko, WebP/JPEG/PNG) dans `boutiques-medias`, les enregistre dans `boutique_bannieres` et journalise `media.logo` / `media.banniere` |
| `boutique-bannieres` | public (lecture) | liste les bannières d'une boutique active pour la vitrine, avec CORS contrôlé |
| `commande` | public | enregistre une commande historique après vérification, avec jour et heure de livraison demandés |
| `commande-marketplace` | client connecté | commande multi-boutiques via la RPC v9, paiement déclaré, jour et heure enregistrés sur la commande principale |
| `client-compte` | public / client | inscription, connexion, session, profil, adresses et historique des 20 dernières commandes (`GET ?commandes=1`, avec identifiant de sous-commande et note boutique éventuelle) |
| `client-commandes` | client connecté | historique des 20 dernières commandes du client, sans données d’un autre client |
| `client-paiement` | numéro de commande et téléphone | déclare ou corrige la référence d'un paiement Wave ; ne confirme jamais |
| `client-avis` | client connecté | note une boutique de 1 à 5 après une sous-commande livrée, avec commentaire facultatif de 500 caractères maximum, une seule fois par sous-commande ; le nouvel avis reste `en_attente` ; limite 20 refus par IP et 10 minutes |
| `avis-boutique` | public (lecture) | derniers commentaires publiés d'une boutique active (`GET ?b=slug`), 20 maximum, sans identité client |
| `admin-avis` | admin avec `avis.modérer` | liste, statistiques et modération des avis (`approuver`, `refuser`, `masquer`, rétablir), motifs et journalisation |
| `paiement-verifier` | staff, ou admin avec `commandes.gerer` | confirme ou rejette un paiement Wave déclaré, avec motif et audit |
| `vendeur-login` / `admin-login` | identifiant + PIN | délivre un jeton signé (12 h) au nom du compte |
| `vendeur-commandes`, `vendeur-statut`, `vendeur-stock`, `vendeur-catalogue` | staff ou admin | commandes historiques et marketplace (avec jour/heure de livraison), statuts, ruptures, offres du catalogue de la boutique ; admin avec `toutes=1` : toutes les boutiques, avec leur nom |
| `vendeur-produit`, `vendeur-image` | staff ou admin | créer/modifier/archiver ses produits privés et téléverser une photo (700 Ko maximum) |
| `admin-produits` | admin | créer, modifier, archiver produits et packs |
| `admin-parametres` | admin | frais, boutique ouverte/fermée, message, horaires de livraison, jours fermés |
| `admin-alertes` | admin | connexions échouées (24 h), produits en rupture et nouvelles commandes en attente |
| `admin-boutiques` | admin avec permission | créer/modifier les boutiques, leur organisation, statut, plan, contacts, modes de livraison, horaires, logo/bannières ; publication soumise à la liste de contrôle, sauf permission `boutiques.forcer` ; suppression d'une boutique vide via `supprimer_boutique_vide` |
| `admin-equipe` | propriétaire ou permission `equipe.gerer` | créer/modifier les comptes de l'équipe, attribuer un rôle et consulter les permissions effectives |
| `admin-acces` | admin connecté | demander une permission ; approuver ou refuser selon le rôle (`peutApprouver`), avec expiration et nombre d'usages (`demandes_acces`) |
| `admin-comptes` | admin | créer des comptes vendeurs, réinitialiser un PIN, activer ou désactiver un compte, rattacher un compte à une boutique |
| `admin-livreurs` | admin avec permission | dossiers livreurs : création, modification, pièces, charte, caution, soumission, validation, refus, suspension, réactivation, archivage et niveau, avec journal |
| `livreur-login` | identifiant + PIN | connexion du compte livreur créé à la validation du dossier |
| `livreur-missions` | livreur connecté | missions assignées, profil et transitions accepter, récupérer, en route, livrer (code client à 6 chiffres obligatoire, 5 erreurs bloquent 10 min), échec ; paiement non confirmé bloquant |
| `admin-missions` | admin avec `livreurs.voir` / `livreurs.gerer` | courses à affecter, missions actives, historique, affectation/réaffectation (nouveau code de livraison) et annulation |
| `admin-journal` | admin | journal d'activité (qui a fait quoi, avant et après) |
| `admin-commissions` | admin | relevés de commission par boutique, message WhatsApp, règlement et annulation |
| `contenu-site` | public (lecture) | annonce, textes d'accueil, catégories, contact, mentions légales et visuels modifiables ; cache 60 s |
| `admin-contenu` | admin | lecture et enregistrement d'une section de contenu, avec journal `contenu.modifie` |
| `admin-visuels` | admin | téléverse le logo de la plateforme et les bannières/affiches d'accueil (900 Ko, WebP/JPEG/PNG) dans `boutiques-medias/_plateforme`, puis journalise `visuel.ajoute` / `visuel.supprime` |
| `push-abonnement` | public GET ; vendeur/admin/livreur connecté POST | retourne la clé publique VAPID ou enregistre/supprime l'abonnement Web Push de l'appareil, lié au compte et à l'espace |
| `push-envoyer` | secret cron `Bearer` | envoie les alertes commandes/courses/missions et les rappels, journalise `push_envois`, désactive les abonnements expirés ; appelé chaque minute par `pg_cron` |
| `suivi` | public (numéro + 4 derniers chiffres du téléphone) | statut d'une commande, jour/heure demandés, code de livraison des missions actives, sans nom ni adresse ; 30 recherches max par IP et par 10 min |

> Le vendeur ne voit que les produits de son catalogue : ses produits privés et les produits plateforme déjà associés à une offre de sa boutique. Il ne peut pas ajouter un produit plateforme qui n'y figure pas ; l'admin conserve la base plateforme complète.

## Comptes et journal (staff/admin)
- **Compte principal** : l'admin se connecte avec le PIN des secrets (`ADMIN_PIN_*`), sans identifiant. Dans l'onglet Équipe, créer d'abord un compte staff par personne (identifiant + PIN).
- Dès qu'un compte staff existe, l'ancien PIN vendeur partagé (`VENDEUR_PIN_*`) est refusé. Désactiver un compte coupe son accès immédiatement.
- Statuts : nouvelle, préparation, livraison, livrée à la suite ; annulation possible avant la livraison avec un motif obligatoire ; les retours en arrière (et le rétablissement d'une commande annulée) sont réservés à l'admin.
- Le journal enregistre connexions, changements de statut, de stock, de produits, de réglages, de comptes et créations de commandes marketplace, avec `boutique_id` quand il est connu. Il est en ajout seul : un déclencheur SQL interdit toute modification ou suppression.
- Mise à jour d'une installation existante : appliquer uniquement les nouvelles migrations de `supabase/migrations/` dans l'ordre ; ne pas rejouer `schema.sql` sur une base déjà créée.

## Sécurité en place
- PIN hachés (PBKDF2, 100 000 itérations), vérifiés uniquement côté serveur ; blocage après 5 échecs en 10 minutes, séparément pour vendeur et admin.
- Jetons signés (HMAC-SHA256) avec identité et rôle : un jeton staff ne peut jamais appeler une fonction admin ; le compte est revérifié à chaque appel.
- **Prix, stock et frais vérifiés par le serveur** : le prix envoyé par le navigateur est ignoré, un produit en rupture, archivé ou inconnu est refusé, les frais doivent correspondre aux réglages de l'admin.
- Limite de 10 commandes par IP toutes les 10 minutes.
- Aucune clé secrète dans le code du site.
- **RLS sans accès direct** : 43 tables publiques, RLS active partout, 0 policy, 0 grant `anon`/`authenticated`/`PUBLIC`, 0 fonction exécutable par `anon`/`authenticated`, 0 fonction `SECURITY DEFINER`.
- **Privilèges par défaut durcis** : les droits par défaut de `postgres` sur `public` ont été révoqués pour `anon` et `authenticated` (tables, séquences, fonctions) ; `service_role` est conservé. Toute nouvelle table doit activer RLS et rester sans grant navigateur.
- Audit reproductible : exécuter `supabase/scripts/audit-securite.sql` dans le SQL Editor.

## Limites connues
- Les images du catalogue plateforme restent des chemins (`images/mangue.jpg`) : pour une nouvelle image, il faut d'abord l'ajouter au dossier `images/` du site. Les produits créés par un vendeur utilisent le bucket public `produits-images`, alimenté uniquement par `vendeur-image` (WebP/JPEG/PNG, 700 Ko maximum, 400 images par boutique). Les logos et bannières de boutique utilisent le bucket public `boutiques-medias`, alimenté par `boutique-media` (WebP/JPEG/PNG, 900 Ko maximum côté serveur, 3 bannières maximum ; compression navigateur 480 px pour le logo et 1200 × 400 px pour la bannière). Le logo de la plateforme et les visuels d'accueil utilisent le même bucket via `admin-visuels` (compression navigateur 960 × 360 pour le logo, 16/9 pour les bannières d'ordinateur et 4/5 pour les portraits et affiches). L’ancien bucket `boutiques-images` et `boutique-image` restent en lecture pour la compatibilité.
- Le jour et l'heure de livraison sont des souhaits du client : aucun créneau n'est garanti, aucune capacité par jour n'est contrôlée et le vendeur peut les ajuster lors de la préparation.
- Un PIN de 4 chiffres reste faible face à un attaquant déterminé qui change d'adresse IP : préférer 6 chiffres ou plus pour l'admin.
- Les fonctions sont testées sur le projet live et avec une base simulée : `bash tests/prepare.sh`, puis `cd tests && npx tsx run2.ts ../main.js` et `npx tsx marketplace.ts ../main.js`. La suite marketplace couvre aussi l'historique client et les adresses. `node --experimental-strip-types tests/produits.test.mjs` couvre les aides produits (slug, détection d'image, URL autorisée) ; `tests/releves.test.mjs` couvre le message de relevé. La CI exécute les suites.
- La baseline `schema.sql` est validée localement, mais la restauration complète d'une sauvegarde Supabase n'est pas encore testée ; une sauvegarde de référence existe dans `backups/maison-casa/`.
