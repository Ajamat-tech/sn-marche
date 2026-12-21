# Vérification des constats — SN-Market

Date : 20 décembre 2026  
Périmètre : dépôt `Maison-casa-v13`, API publique SN-Market, base Supabase (requêtes agrégées en lecture seule).  
Statut : vérification terminée, aucun fichier ni aucune donnée SN-Market modifiés.

## Méthode et limites

- Lecture statique des Edge Functions, du schéma et des migrations.
- Appels `GET` sur l’API publique du catalogue.
- Requêtes SQL agrégées en lecture seule via la Management API Supabase, sans extraction de données nominatives.
- Les constats « code » ne sont pas des tests d’exploitation ; les constats « live » correspondent au snapshot du 20 décembre 2026.
- Les mesures Lighthouse (CLS 0,133, 29 nœuds) n’ont pas été remesurées.
- La suppression risquée de `admin-produits` n’a pas été testée en production.

## Synthèse

| Réf. | Constat vérifié | Verdict | Preuve principale |
|---|---|---|---|
| A1 | Tables multi-tenant définies sans migration de création | CONFIRMÉ (dérive de migration) | `schema.sql:77,333,401,446,456` ; migrations sans `CREATE TABLE` |
| A2 | `admin-boutiques` crée une organisation par boutique | CONFIRMÉ | `admin-boutiques/index.ts:1-3,259,273,284,295` |
| A3 | Tables multi-tenant inutilisées | PARTIEL | `organisations` et `plans_boutiques` utilisés ; `membres_organisation` et `partenaires` inutilisés |
| A4 | Les rôles de connexion et de création excluent `partner` | CONFIRMÉ | `login.ts` ; `admin-comptes/index.ts` |
| A5 | `auth_user_id` et `membres_organisation` sans usage applicatif | CONFIRMÉ (code) | `schema.sql:198,915,933,992` ; recherche code |
| A6 | Aucun reversement partenaire | PARTIEL | Reversement absent, mais commissions plateforme actives : 5 relevés réglés |
| A7 | Aucun login `partner` exploitable | CONFIRMÉ (non exploitable) | `_shared/auth.ts`, `_shared/login.ts`, `Profil` |
| A8 | `admin-comptes` peut gérer un compte `partner` s’il existe | CONFIRMÉ (code), non exploitable live | `admin-comptes/index.ts:16-25` ; 0 compte partner en base |
| A9 | Deux modèles de stock incohérents | CONFIRMÉ | `vendeur-catalogue` / `vendeur-produit-variantes` / `vendeur-stock` |
| A10 | Fusion générale `prete` + `en_livraison` | PARTIEL | Seul `vendeur-statut` fusionne ces statuts |
| A11 | 28 permissions au 20 décembre | CONFIRMÉ (snapshot) | 28 clés dans `_shared/permissions.ts` au 20 décembre ; `stock.gerer` ajoutée le 21 décembre (`8108930`) |
| B1 | Multi-boutiques non exploitable via l’API actuelle | CONFIRMÉ | 5 organisations pour 5 boutiques, 1 chacune ; 0 membre |
| B2 | Aucun flux de reversement partenaire | CONFIRMÉ | 5 relevés de commission réglés ; 0 règlement partenaire |
| C1 | 5 boutiques, 24 produits, 23 offres | CONFIRMÉ | API live ; 23 offres de base + 49 variantes legacy |
| C2 | 7 produits invisibles par le mapping de catégories | CONFIRMÉ | `catalogue-store.js:487-505` |
| C3 | 5 écarts de prix confirmés | CONFIRMÉ | 6 écarts bruts, 1 expliqué par une promotion |
| C4 | Produit orphelin et deux formats de variantes | CONFIRMÉ | API live ; `catalogue/index.ts:94-137` |
| C5 | SEO incomplet, sitemap et robots absents | CONFIRMÉ | 11 pages HTML ; URLs live en 404 |
| C6 | 43 tables avec RLS, 0 politique | CONFIRMÉ | Dépôt et base live : 43/43, 0 policy |
| C7 | Suppression produit risquée | CONFIRMÉ (code) | `admin-produits/index.ts:35-53` |

## A. Multi-tenant et espace partenaire

### A1 — Tables définies sans migration

`schema.sql` contient les définitions de `organisations` (l.401), `membres_organisation` (l.333), `partenaires` (l.446), `plans_boutiques` (l.456) et `boutiques.organisation_id` (l.77-112). Aucune migration ne crée ces tables : elles sont seulement référencées par les migrations `20261212100000_boutique_medias_suppression.sql` (l.32, 56-60) et `20261216100000_produits_variantes_persistance.sql` (l.297).

En base live : 5 organisations, 5 boutiques, 3 plans, 0 membre d’organisation, 0 partenaire. Les tables existent donc bien, mais le dépôt ne permet pas de reconstruire leur création par migrations.

**Verdict : CONFIRMÉ pour la dérive de migration ; présence live confirmée.**

### A2 — Création d’une organisation par boutique

`admin-boutiques/index.ts` annonce « crée une boutique + son organisation » (l.1-3). Le flux crée l’organisation (l.259), l’utilise pour la boutique (l.273-284), puis met à jour l’organisation (l.295). La migration de suppression supprime l’organisation lorsqu’elle n’a plus de boutique.

En live, les 5 organisations correspondent à 5 boutiques, une seule boutique par organisation.

**Verdict : CONFIRMÉ.**

### A3 — Utilisation réelle des tables multi-tenant

- `membres_organisation` : aucune utilisation dans le code ; 0 ligne en base.
- `partenaires` : aucune utilisation DB applicative ; occurrences limitées aux textes, pages HTML, données partagées et tests ; 0 ligne en base.
- `organisations` : utilisée par `admin-boutiques` et les tests ; 5 lignes.
- `plans_boutiques` : aucune Edge Function, mais utilisée par les FK et la RPC `creer_commande_marketplace` (`schema.sql:1292-1301`) ; 3 lignes.

**Verdict : PARTIEL.** L’affirmation « tables multi-tenant inutilisées » est trop large : `organisations` et `plans_boutiques` sont utilisés.

### A4 — Rôles de connexion et de création

`makeLogin` n’accepte que `vendeur`, `admin` et `livreur`. `admin-comptes` ne crée que `staff` ou `admin`. `Profil` ne gère pas `partner`.

En base, `comptes` contient 8 lignes : 7 `staff`, 1 `livreur`, aucun `admin`, aucun `partner`.

**Verdict : CONFIRMÉ.**

### A5 — `auth_user_id` et `membres_organisation`

`comptes.auth_user_id` existe (`schema.sql:198`), avec FK (`schema.sql:915`) et index unique (`schema.sql:992`). `membres_organisation.user_id` référence `auth.users` (`schema.sql:933`). Aucun code applicatif ne les utilise.

**Verdict : CONFIRMÉ au niveau code.** L’usage réel de `auth_user_id` n’a pas été audité nominativement.

### A6 — Reversements et commissions

`admin-commissions/index.ts` décrit `emettre`, `regler` et `annuler` (l.1-6), vérifie le rôle admin (l.21) et exige `finance.voir` (l.25). Le flux est l’encaissement de commissions plateforme auprès des boutiques :

- `emettre_releve_commission` : `schema.sql:1408-1433` ;
- `regler_releve_commission` : `schema.sql:1468` ;
- `annuler_releve_commission` : `schema.sql:1046` ;
- `commissions_eligibles` : `schema.sql:1804`.

Aucun flux, champ ou endpoint de reversement/payout partenaire n’est implémenté. `reglements_commissions` est une table historique sans usage applicatif. `partenaires.commission_pct` (`schema.sql:450`) n’est pas utilisé ; `plans_boutiques.commission_pct` (`schema.sql:459`) est utilisé par la RPC de commande (`schema.sql:1292-1301`).

En live : 5 relevés de commission, tous `regle` ; 0 ligne dans `reglements_commissions` ; 12 commissions (5 `reglee`, 7 `annulee`).

**Verdict : PARTIEL.** « Aucun reversement partenaire » est confirmé ; « aucun flux de commission » serait faux.

### A7 — Absence de login partenaire

`verifyActeur` n’autorise pas `partner` ; `Profil` et `makeLogin` excluent ce rôle ; aucun jeton partenaire n’est émis. Le repli `roleEquipe` vers `proprietaire` lorsque `equipe_role` est nul reste un défaut latent.

**Verdict : CONFIRMÉ, non exploitable en l’état.**

### A8 — Gestion des comptes partenaires

`admin-comptes/index.ts` vérifie le rôle admin (l.16), exige `equipe.gerer` ou `comptes.vendeurs` (l.18-19), liste les comptes non-admin (l.22-25), masque les admins sans `equipe.gerer`, et expose `role`, `equipe_role`, `actif`, `boutique_id`. Les actions `pin`, `actif` et `boutique` ne filtrent pas le rôle cible. La création reste limitée à `staff|admin`.

En live, aucun compte `partner` n’existe : l’impact est théorique aujourd’hui.

**Verdict : CONFIRMÉ au niveau code ; non exploitable en l’état.**

### A9 — Deux modèles de stock

Deux modèles coexistent :

1. `offres_boutique` : `gestion_stock`, `stock_disponible`, utilisé par `vendeur-catalogue` et `vendeur-variantes`.
2. `product_variants.stock` : utilisé par `vendeur-produit-variantes`.

`vendeur-catalogue` ne lit que `offres_boutique` pour le GET et ignore `product_variants`. `vendeur-produit-variantes` vérifie `data.boutique_proprietaire_id !== boutiqueId` (l.190-270) et gère les variantes SKU. `vendeur-stock` ne gère que la disponibilité des offres, pas les quantités ni `product_variants`.

**Verdict : CONFIRMÉ, avec incohérence fonctionnelle.**

### A10 — Fusion des statuts de commande

`vendeur-commandes/index.ts` vérifie staff/admin avec `equipe:true` (l.10), exige `commandes.voir` pour admin (l.12), réserve `toutes=1` aux admins (l.15), limite à 300/2000 (l.16), lit `commandes` (l.27) et `sous_commandes` (l.47), puis fusionne historique et marketplace (l.115). Son `statutAffichage` mappe `prete` vers `preparation` et `en_livraison` vers `livraison`.

Seul `vendeur-statut` fusionne `prete` et `en_livraison` en `livraison`.

**Verdict : PARTIEL.** La formulation générale est incorrecte ; la fusion est localisée.

### A11 — Nombre de permissions

`_shared/permissions.ts` contenait **28 clés au 20 décembre**, pas 29. `ROLES` contient 8 rôles : `proprietaire`, `responsable`, `acquisition`, `catalogue`, `relation`, `logistique`, `finance`, `lecture`. `RESERVEES_PROPRIETAIRE` contient 4 permissions ; `NON_ACCORDABLES` en contient 6. La matrice ne présente pas d’anomalie évidente. La permission `stock.gerer` a été ajoutée le 21 décembre 2026 (`8108930`) et porte le code courant à 29 permissions.

**Verdict : CONFIRMÉ au 20 décembre.** Le constat initial de 29 était erroné à cette date ; le code courant compte 29 permissions.

## B. Impacts des décisions ouvertes

### B1 — Multi-boutiques

La base permet plusieurs boutiques par organisation : `boutiques.organisation_id` est `uuid not null` (`schema.sql:79`) et aucune contrainte unique sur `organisation_id` n’existe (vérifié en live ; seul `slug` est unique). Toutefois :

- `admin-boutiques` crée toujours une nouvelle organisation par boutique ;
- aucun endpoint ne rattache une boutique à une organisation existante ;
- `membres_organisation` est inutilisé ;
- `comptes.boutique_id` rattache un compte à une seule boutique ;
- `plans_boutiques` et `commissions` sont par boutique ;
- `creer_commande_marketplace` gère déjà des `sous_commandes` par boutique, chacune avec son plan et sa commission snapshot.

En live : 5 organisations, 5 boutiques, une seule boutique par organisation ; 0 membre.

**Verdict : CONFIRMÉ.** Le groupement multi-boutiques n’est pas exploitable via l’API actuelle, même si la commande multi-boutiques est gérée au niveau plateforme.

### B2 — Reversements partenaires

Le flux existant est l’encaissement de commissions plateforme auprès des boutiques (`releves_commission`, `commissions_eligibles`, émission/règlement/annulation). Aucun compte de reversement, aucune fonction de paiement partenaire et aucun flux de payout ne sont présents.

En live : 5 relevés de commission tous réglés, 12 commissions (5 réglées, 7 annulées), 0 règlement dans `reglements_commissions`, 0 partenaire.

**Verdict : CONFIRMÉ.** Les commissions plateforme existent et sont utilisées ; le reversement partenaire, non.

## C. Catalogue, SEO et sécurité

### C1 — Volumétrie du catalogue

API publique (`GET /functions/v1/catalogue`) :

- 5 boutiques ;
- 24 produits actifs ;
- 23 offres de base ;
- 49 variantes legacy ;
- 1 variante nouveau format ;
- 17 produits sans description ;
- 1 produit sans boutique et sans offre.

Base live : 92 produits au total (24 actifs, 68 inactifs) ; 148 offres (136 actives, 12 autres). Parmi les offres actives, 64 portent sur des produits inactifs et sont masquées par l’API ; 72 concernent les produits actifs (23 offres de base + 49 variantes legacy).

Un avis publié existe : Diza Shop, note 5/5. Le constat « 0 avis » de l’audit est dépassé.

**Verdict : CONFIRMÉ, avec la nuance « 23 offres de base + 49 variantes legacy » et 1 avis publié.**

### C2 — Produits invisibles par catégorie

Répartition brute : `accessoires` 5, `parfums` 4, `secs` 4, `soins` 3, `electromenager` 2, `feuilles` 1, `deodorant` 1, `huile` 1, `mode` 1, `chaussures` 1, `fruits` 1.

Le mapping `catalogue-store.js:487-505` rend invisibles 7 produits : `feuilles` 1, `secs` 4, `deodorant` 1, `huile` 1. `/contenu-site` retourne 10 catégories actives. Le filtrage associé est dans `home.js:23` ; la reconstruction dynamique des catégories est dans `accueil.js:480+`.

**Verdict : CONFIRMÉ.**

### C3 — Écarts de prix

6 écarts bruts produit/offre, dont 1 expliqué par une promotion. Les 5 écarts confirmés hors Agrado sont :

| Produit | Prix produit | Prix offre |
|---|---:|---:|
| Bouye | 1 500 | 200 |
| Dove Invisible Dry (Édition Limitée) | 1 000 | 2 000 |
| Brume Parfumée Corporelle — Compagnie Dolce | 1 000 | 1 500 |
| Disaar Vitamin C & Hyaluronic Acid | 15 000 | 5 000 |
| Sérum à Lèvres 2-en-1 — Ever Rosa Strawberry Milk Lip Serum | 1 000 | 500 |

Cas expliqué : gels bain et douche Agrado, 2 500 → 3 000 avec promotion à 2 500.

**Verdict : CONFIRMÉ.**

### C4 — Variantes et produit orphelin

7 produits utilisent l’ancien format, avec 49 variantes : Dove 2, sacs à main 24, Brume 4, Disaar 2, gels 4, chaussures Hello kiti 9, Sérum 4. Un produit utilise le nouveau format avec 1 variante : `Bain de bouche à la menthe fraîche`, `category: "mode"`, `price: 3000`, `has_variants: true`, axes `volume` (500 ml) et `senteur` (menthe). La variante porte un `boutique_id` alors que le produit n’a ni boutique ni offre.

Cela est cohérent avec un `boutique_proprietaire_id` nul, non lu directement en base ; le catalogue public rend visible un produit sans propriétaire (`catalogue/index.ts:136`).

Stock/mise en avant : 4 offres avec `gestion_stock` (machine à laver 15, Gucci Bloom 4, Black Opuim 1, Disaar 3), 6 offres `mis_en_avant`, 1 promotion.

**Verdict : CONFIRMÉ.**

### C5 — SEO

Sur 11 pages HTML : `canonical=0`, `og=0`, `twitter=0`, `jsonld=0`, `title=1` partout. Descriptions présentes sur 6 pages (`a-propos`, `boutique`, `conditions`, `confidentialite`, `index`, `mentions-legales`) et absentes sur 5 (`admin`, `livreur`, `offline`, `suivi`, `vendeur`). `boutique.html` porte le titre générique `SN Market`.

En live, `https://ajamat-tech.github.io/sn-marche/sitemap.xml` et `robots.txt` répondent 404. `index.html`, `boutique.html`, `manifest.json` et `sw.js` répondent 200 ; le cache `sw.js` est en `sn-marche-cache-v69`.

**Verdict : CONFIRMÉ.**

### C6 — RLS et politiques

Dépôt : 43 tables `public`, 43 `ENABLE ROW LEVEL SECURITY`, 0 `CREATE POLICY`. Les migrations contiennent 10 RLS réparties sur 7 migrations : `20261210213000` 1, `20261211150000` 1, `20261212100000` 1, `20261213100000` 1, `20261214100000` 2, `20261215130000` 3, `20261216100000` 1.

Live (requêtes agrégées) : 43 tables, 43 avec RLS, 0 politique, 0 fonction `SECURITY DEFINER`.

Une RLS active sans politique refuse par défaut les accès anon/authenticated ; l’accès applicatif passe par les Edge Functions avec service role. L’absence de politique n’est donc pas en soi une faille, mais confirme que la protection repose sur ces fonctions et les grants.

**Verdict : CONFIRMÉ.**

### C7 — Suppression d’un produit

`admin-produits/index.ts:35-53` : action `supprimer`, confirmation par nom exact (l.41-43), HTTP 409 si le produit a déjà été commandé (l.44-46), HTTP 409 sur FK `23503` (l.50-53). Les offres sont supprimées (l.48) avant le produit (l.50) : un échec FK peut donc laisser un produit sans offres.

**Verdict : CONFIRMÉ au niveau code.** Aucun test destructif n’a été effectué.

## Corrections et points de vigilance

- Le nombre de permissions était **28 au 20 décembre**, pas 29 ; `stock.gerer` ajoutée le 21 décembre (`8108930`) porte le code courant à **29**.
- Le catalogue compte **1 avis publié** (Diza Shop, 5/5), pas 0.
- Les **23 offres** de l’audit sont les offres de base ; s’y ajoutent 49 variantes legacy et 1 variante nouveau format.
- Les **5 relevés de commission** réglés montrent que le flux de commission plateforme est actif ; l’absence de reversement partenaire ne signifie pas absence de flux financier.
- Les **5 organisations / 5 boutiques** et l’absence de membre confirment que le groupement multi-boutiques n’est pas exploitable en l’état.
- La dérive de migration sur les tables multi-tenant doit être corrigée avant toute nouvelle installation reconstruite depuis le dépôt.
