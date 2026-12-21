# Audit SN-Market — plateforme, catalogue et socle technique

**Date de l'audit :** 19 décembre 2026  
**Périmètre :** PWA publique `https://ajamat-tech.github.io/sn-marche/`, API Supabase publique utilisée par le front, dépôt local `Maison-casa-v13`, documentation interne et mesures Lighthouse mobiles.  
**Nature :** lecture seule. Aucun parcours authentifié, aucune commande, aucune suppression, aucune modification de données et aucun contournement de sécurité.

> **Distinction d'entités :** SN-Market est la place de marché. Maison Casa est une boutique partenaire de cette plateforme. Les deux marques, logos et responsabilités ne doivent pas être confondus.

## 1. Synthèse exécutive

SN-Market est une plateforme jeune, techniquement structurée et encore très petite en volume : **5 boutiques**, **24 produits**, **23 offres actives**, **0 avis**. Le socle technique est réel : 42 Edge Functions, 18 modules partagés, 26 migrations, 90 fichiers de tests, CI et PWA installable.

La qualité perçue est toutefois freinée par des défauts très concrets :

- **7 produits sur 24 n'apparaissent pas dans les catégories de l'accueil** à cause d'un mappage incomplet dans `catalogue-store.js:487-505` ;
- **5 écarts de prix** entre le produit et son offre sont identifiés ;
- **17 produits sur 24 n'ont pas de description** ;
- **un produit orphelin** n'a ni boutique de rattachement ni offre, alors que le live l'attribue via une variante ;
- **7 produits utilisent encore l'ancien format de variantes** (49 variantes) contre un seul produit au nouveau format ;
- les fondations SEO sont incomplètes : aucune balise canonique, Open Graph ou JSON-LD sur les 11 pages, `robots.txt` et `sitemap.xml` en 404 ;
- les informations légales de l'éditeur sont incomplètes ;
- le rapport Lighthouse mobile relève un **CLS de 0,133** et **29 nœuds en contraste insuffisant**.

Le potentiel est bon : l'application est légère, les images se chargent, la PWA existe, la modération et les avis sont déjà outillés côté code, et les fonctions métier sont nombreuses. La priorité n'est pas d'ajouter des fonctionnalités, mais de **fiabiliser la donnée, clarifier les promesses et sécuriser la confiance**.

## 2. Méthode et niveaux de preuve

- **Vérifié** : relevé API, lecture du dépôt, comptages reproductibles et mesures du rapport Lighthouse.
- **Déclaré** : informations affichées par la plateforme ou ses boutiques.
- **Inféré** : conséquence fonctionnelle ou produit, signalée comme telle.
- **Non observé** : tunnel authentifié, frais réels de livraison, paiement, stocks vivants après commande, qualité de service, conversion, sécurité complète.

Le relevé API du 19 décembre 2026 est identique aux snapshots initiaux. Les chiffres ci-dessous décrivent donc un état stable au moment de l'audit, pas une moyenne.

## 3. Vue d'ensemble et architecture

- **Front :** pages HTML/CSS/JS statiques servies par GitHub Pages, client Supabase.
- **API :** Edge Functions Supabase sous `https://sxnljgluhkldmztgyopk.supabase.co/functions/v1` (`config.js:5`).
- **Données :** PostgreSQL Supabase, schéma `supabase/schema.sql`, 26 migrations.
- **Codes :** 42 Edge Functions avec `index.ts`, 18 modules dans `_shared`, 90 fichiers dans `tests/` dont 30 à la racine, CI Node 22.
- **PWA :** `manifest.json` et service worker `sw.js` (cache `sn-marche-cache-v69`, `sw.js:1`).
- **Mobile :** 11 pages HTML, dont une page hors ligne.

### Boutiques

| Boutique | Produits rattachés | Mode publié | Ouverte maintenant au relevé | Note / avis |
|---|---:|---|---|---|
| Maison Casa | 7 | plateforme + boutique | oui | aucune / 0 |
| Beugue Fallou électroménager | 2 | plateforme | non | aucune / 0 |
| Élite Business groupe | 7 | plateforme + boutique | oui | aucune / 0 |
| Maison alkhalifa by Janna (MAJ) | 1 | plateforme + boutique | non | aucune / 0 |
| Diza Shop | 6 | plateforme | non | aucune / 0 |
| **Total** | **23 + 1 orphelin** | | **2 ouvertes maintenant** | **0 avis** |

Toutes les boutiques sont actives et acceptent les commandes. Les horaires sont renseignés ; l'état « ouvert maintenant » reflète l'heure du relevé et ne constitue pas une anomalie en soi. Les coordonnées WhatsApp publiques n'ont pas été recopiées dans ce rapport.

Aucune note ni aucun avis n'est encore visible sur les boutiques. Ce n'est pas un échec en soi pour une plateforme jeune, mais cela prive SN-Market de preuve sociale au moment où la confiance est décisive.

## 4. Catalogue : volumes, catégories et prix

### 4.1 Volumes vérifiés

| Indicateur | Valeur |
|---|---:|
| Produits | 24 |
| Offres | 23 |
| Offres actives | 23 |
| Offres inactives | 0 |
| Produits indisponibles | 0 |
| Produits sans description | 17 sur 24 |
| Descriptions présentes | 7 sur 24 |
| Produits avec variantes (ancien format) | 7 produits, 49 variantes |
| Produit au nouveau format `variantes_produit` | 1 produit, 1 variante |
| Produits sans boutique | 1 |
| Produits sans offre | 1 |
| Valeurs numériques produit/offre analysées | 47 |
| Prix minimum | 200 FCFA |
| Prix médian | 5 000 FCFA |
| Prix maximum | 200 000 FCFA |

Le prix médian des offres seules est également de 5 000 FCFA. Ces statistiques décrivent uniquement le catalogue public au 19 décembre ; elles ne renseignent pas sur le chiffre d'affaires ni sur la demande.

### 4.2 Répartition par catégorie brute

| Catégorie brute | Produits |
|---|---:|
| accessoires | 5 |
| parfums | 4 |
| secs | 4 |
| soins | 3 |
| électroménager | 2 |
| feuilles | 1 |
| deodorant | 1 |
| huile | 1 |
| mode | 1 |
| chaussures | 1 |
| fruits | 1 |
| **Total** | **24** |

### 4.3 Cause racine : 7 produits invisibles dans la navigation par catégories

Dans `catalogue-store.js:487-505`, la table `CORRESPONDANCE_CATEGORIES` mappe plusieurs catégories vers les univers du menu :

- `accessoires`, `chaussures`, `mode`, etc. → `mode` ;
- `parfums`, `soins`, `cosmetique` → `beaute` ;
- `electromenager`, `cuisine`, `froid` → `electromenager` ;
- `fruits`, `legumes`, `epicerie`, etc. → `alimentation`.

En revanche, **`feuilles`, `secs`, `deodorant` et `huile` ne sont pas mappées**. Elles restent des identifiants inconnus des catégories du menu. Le calcul des compteurs de l'accueil (`home.js:23` et suivantes) ne retient que les catégories connues.

Conséquence vérifiée :

- **17 produits visibles** dans les filtres de catégories : 7 en mode/accessoires, 7 en beauté/parfums, 2 en électroménager, 1 en alimentation ;
- **7 produits absents de ces filtres** : 1 `feuille`, 4 `secs`, 1 `deodorant`, 1 `huile` ;
- la liste complète expose bien les 24 produits ;
- les compteurs par catégorie et la recherche par filtre sont donc incomplets.

**Correction prioritaire :** normaliser les catégories côté serveur (liste contrôlée), prévoir un fallback explicite et ajouter un test automatisé garantissant que `somme(catégories affichées) = total des produits publiés`.

### 4.4 Description, images et disponibilité

- **17 produits sans description**, soit 71 % du catalogue.
- **7 descriptions présentes**, notamment Dove Invisible Dry, Brume Parfumée Corporelle, Disaar Vitamin C, gels bain et douche Agrado, huile de palme, Bain de bouche à la menthe fraîche et Sérum à Lèvres.
- **45 images chargées**, aucune image cassée détectée lors du contrôle navigateur.
- Aucun produit marqué indisponible.
- La fiche produit peut donc afficher des images correctes mais un texte vide, ce qui pénalise la conversion et le référencement.

### 4.5 Doublons et modélisation

Cinq produits distincts portent le nom **« sacs à main »**, dont un porte à lui seul 24 variantes. Les autres sont des produits simples au même prix. Cette situation peut provenir d'imports successifs ou d'une séparation insuffisante entre modèle, variante et offre.

Conséquences :

- recherche et comparaison brouillées ;
- difficulté à comprendre si les fiches sont des doublons ou des modèles différents ;
- risque d'erreur de stock et de prix ;
- mauvaise qualité perçue.

**Recommandation :** dédupliquer progressivement, sans suppression brutale, en migrant les variantes vers le format cible et en conservant l'historique des commandes.

### 4.6 Incohérences de prix produit / offre

Cinq écarts sont identifiés :

| Produit | Prix produit | Prix de l'offre | Observation |
|---|---:|---:|---|
| Bouye | 1 500 FCFA | 200 FCFA | Écart de 1 300 FCFA |
| Dove Invisible Dry (Édition Limitée) | 1 000 FCFA | 2 000 FCFA | L'offre est deux fois plus chère |
| Brume Parfumée Corporelle — Compagnie Dolce | 1 000 FCFA | 1 500 FCFA | Écart de 500 FCFA |
| Disaar Vitamin C & Hyaluronic Acid | 15 000 FCFA | 5 000 FCFA | Écart de 10 000 FCFA |
| Sérum à Lèvres 2-en-1 — Ever Rosa Strawberry Milk Lip Serum | 1 000 FCFA | 500 FCFA | Écart de 500 FCFA |

Le cas `gels bain et douche Agrado` est cohérent avec la promotion : prix produit 2 500 FCFA, offre courante 3 000 FCFA, prix promotionnel 2 500 FCFA.

**Inférence :** l'affichage public peut montrer un prix différent selon la fiche ou le contexte. La règle de vérité commerciale doit être documentée : le prix de l'offre est-il le prix courant, le prix produit sert-il de prix de référence, et comment les promotions sont-elles calculées ?

### 4.7 Stock, mise en avant et promotions

Quatre offres gèrent explicitement un stock :

| Offre | Stock |
|---|---:|
| machine à laver | 15 |
| Gucci Bloom | 4 |
| Black Opuim | 1 |
| Disaar Vitamin C & Hyaluronic Acid | 3 |

Six offres sont marquées `mis_en_avant` : Dove Invisible Dry, Brume Parfumée Corporelle, Black Opuim, Disaar Vitamin C, gels Agrado et Sérum à Lèvres.

Une seule promotion de prix est observée : `gels bain et douche Agrado` à 2 500 FCFA au lieu de 3 000 FCFA.

L'absence de stock sur la majorité des offres ne signifie pas nécessairement stock infini : cela peut être un choix de modélisation. En revanche, sans règle explicite, il est impossible de savoir si une commande peut être acceptée.

### 4.8 Variantes, produit orphelin et offre manquante

- 7 produits utilisent encore le champ historique `variantes` avec 49 entrées : Dove Invisible Dry (2), sacs à main (24), Brume Parfumée Corporelle (4), Disaar Vitamin C (2), gels Agrado (4), chaussures Hello kiti (9), Sérum à Lèvres (4).
- Un seul produit utilise le nouveau couple `has_variants` / `variantes_produit` : **Bain de bouche à la menthe fraîche**, avec une variante et des axes `500ml` / `menthe`.
- Ce produit est `featured`, classé en `mode`, n'a **ni boutique de rattachement ni offre** et vaut 3 000 FCFA.
- Le live l'attribue pourtant à « Élite Business groupe · Agrado » via sa variante. Il y a donc une incohérence de rattachement entre le produit de base et la variante.

Le cas `Bain de bouche` est emblématique : il réunit plusieurs défauts de migration. Il faut le traiter avec une règle unique : le produit doit avoir une boutique, une offre, des variantes structurées et une catégorie normalisée.

## 5. Expérience d'achat et confiance

### Points favorables

- PWA installable et page hors ligne.
- 45 images chargées, aucune cassée.
- Thème clair, typographie et composants cohérents.
- `lang="fr"`, `prefers-reduced-motion` et `:focus-visible` présents.
- Pages publiques d'information présentes : à propos, conditions, confidentialité, mentions légales.
- Fonctions d'avis et de modération déjà présentes dans le code (commit `e390613`, 18 décembre 2026 : « feat(avis): commentaires clients et modération admin »).

### Points de friction

- 71 % des produits sans description.
- 5 incohérences de prix.
- 7 produits absents des filtres de catégories.
- Doublons visibles.
- Absence totale d'avis et de note.
- Informations légales incomplètes.
- Promesse de livraison et de paiement non documentée dans ce relevé (voir limite ci-dessous).

**Inférence :** un visiteur qui arrive par une catégorie peut ne jamais voir 29 % du catalogue. S'il arrive par la recherche, il peut voir des fiches vides, des doublons ou des prix contradictoires. C'est un problème de conversion et de confiance, pas seulement de données.

## 6. SEO, PWA, accessibilité et performance

### 6.1 Métadonnées des 11 pages HTML

Pages : `a-propos.html`, `admin.html`, `boutique.html`, `conditions.html`, `confidentialite.html`, `index.html`, `livreur.html`, `mentions-legales.html`, `offline.html`, `suivi.html`, `vendeur.html`.

- **canonical : 0 sur 11**.
- **Open Graph / Twitter : 0 sur 11**.
- **JSON-LD : 0 sur 11**.
- Balises `robots.txt` et `sitemap.xml` : **404**.
- Descriptions manquantes sur 5 pages : `admin.html`, `livreur.html`, `offline.html`, `suivi.html`, `vendeur.html`.
- `boutique.html` a un titre générique « SN Market ».
- Les pages publiques à visée d'information ont bien une description.
- Le `manifest.json` est présent et le service worker est accessible.

**Lecture :** le score Lighthouse SEO de 100 ne signifie pas que le référencement est bon. Lighthouse vérifie un ensemble limité de règles ; il ne détecte pas l'absence de sitemap, de canoniques, de données structurées ni de balises sociales. Pour un catalogue, ces éléments sont structurants.

### 6.2 PWA

- `manifest.json` : mode `standalone`, icônes 192 et 512, `start_url`.
- Service worker : cache `sn-marche-cache-v69`.
- Page `offline.html` disponible.
- Pas de `screenshots` ni de `shortcuts` dans le manifest.
- Les images de catalogue se chargent correctement.

### 6.3 Lighthouse mobile du 19 décembre 2026

| Catégorie | Score |
|---|---:|
| Accessibilité | 94 |
| Best Practices | 100 |
| SEO | 100 |
| Agentic Browsing | 41 |

- **54 audits réussis, 5 audits en échec**.
- **CLS : 0,133**, au-dessus du seuil usuel de 0,1.
- **29 nœuds** signalés pour contraste insuffisant, dont :
  - `#motAlea` : `#e65600` sur `#fff9ea`, ratio 3,5 ;
  - `.hero-cta` et `.home-badge.promo` : blanc sur `#ff7800`, ratio 2,64.
- 45 images, 0 image sans `alt`, 0 iframe.

Un relevé antérieur, à revalider, mesurait 57 requêtes, 1 063 093 octets décodés, un DCL à 6,15 s, un load à 12,62 s et un TTFB à 1,33 s. Ces chiffres ne sont pas un SLA et ne doivent pas être présentés comme une performance actuelle garantie.

### 6.4 Ressources bloquantes

- `admin.html:13-18` charge Google Fonts et FontAwesome de façon bloquante.
- `index.html:9-11` utilise un chargement asynchrone des feuilles de style.
- `suivi.html:9-14` utilise `preconnect` et un chargement asynchrone.

L'impact de `admin.html` n'a pas été mesuré dans le Lighthouse public, mais le risque de rendu bloquant est identifié statiquement.

## 7. Backend, données, tests et sécurité défensive

### 7.1 Décomptes vérifiés

| Élément | Valeur |
|---|---:|
| Edge Functions | 42 |
| Modules `_shared` | 18 |
| Migrations | 26 |
| Tables dans `schema.sql` | 43 |
| Fonctions dans `schema.sql` | 16 |
| Vues dans `schema.sql` | 6 |
| Tables avec RLS activée | 43 |
| `CREATE POLICY` dans `schema.sql` | 0 |
| `SECURITY DEFINER` dans `schema.sql` | 0 |
| Fichiers de tests | 90 |
| Fichiers de tests à la racine | 30 |

### 7.2 CI et tests

- CI Node 22 avec `node --check`.
- Script `tests/check-inline-js.py`.
- Bundling esbuild.
- Suites de tests.
- Branche `main`, commit `e390613` du 18 décembre 2026, arbre propre.

### 7.3 Lecture sécurité

L'activation de RLS sur 43 tables est un bon signal. L'absence de `CREATE POLICY` dans `schema.sql` ne prouve toutefois pas qu'il n'existe aucune politique en base : elle peut être créée par migration ou par une autre voie. De même, l'absence de `SECURITY DEFINER` dans le fichier ne constitue pas une preuve globale.

**Recommandation :** vérifier les politiques réelles dans l'environnement Supabase, documenter les rôles et les politiques par table, et ajouter un test de non-régression sur les fonctions sensibles. Aucun test d'intrusion n'a été réalisé.

### 7.4 Règle de suppression et archivage

`supabase/functions/admin-produits/index.ts:35-53` :

- en cas de commande existante, la suppression renvoie **HTTP 409** avec le message « Ce produit a déjà été commandé : archivez-le au lieu de le supprimer » ;
- une contrainte d'intégrité `23503` renvoie le même type de message ;
- la suppression des offres est effectuée avant celle du produit.

`vendeur-produit-variantes/index.ts` gère aussi l'action `supprimer`.

Cette règle est essentielle pour le nettoyage futur des produits Maison Casa : les produits déjà commandés doivent être archivés, pas supprimés. Aucun nettoyage n'a été effectué dans cet audit.

### 7.5 Dérive documentaire interne

Le rapport interne `RAPPORT-SN-MARKET.md` (v2.0, 8 décembre 2026) mentionne encore 1 boutique active et 76 articles actifs (72 produits + 4 packs), contre 5 boutiques et 24 produits dans l'API live. `CONTEXT.md` est également partiellement dépassé.

**Inférence :** les décisions produit ne doivent plus s'appuyer sur ces compteurs sans les rafraîchir. Les documents stratégiques doivent citer la date et la source de vérité.

## 8. Informations légales et contenu éditorial

- `/contenu-site` contient `annonce`, `accueil`, `categories`, `contact`, `legal`, `visuels`.
- L'annonce est inactive.
- L'éditeur déclaré est **Ajamat Digitale**.
- Les champs `forme_juridique`, `ninea`, `rccm`, e-mail et téléphone sont absents ou vides.
- Un contact WhatsApp partenaires est renseigné, mais il ne remplace pas une identité légale complète.
- 10 catégories sont configurées avec une image.
- Les visuels contiennent 8 portraits ; aucun bandeau ou affiche n'est configuré.

**Inférence :** pour une place de marché, l'identité de l'éditeur, les conditions de vente, la politique de retour, les responsabilités vendeur/plateforme et un contact exploitable sont des éléments de confiance de base. Les pages existent, mais leur contenu doit être complété et validé juridiquement.

## 9. Forces, faiblesses et risques

### Forces

- Base technique sérieuse : Edge Functions, modules partagés, migrations, CI et tests.
- PWA installable, page hors ligne et images fonctionnelles.
- Fonctions d'avis et de modération déjà présentes dans le code.
- API stable et cohérente sur la période observée.
- Catalogue court, donc rapide à corriger.
- Séparation produit / offre / boutique / variante déjà modélisée.
- Règle de protection des produits commandés déjà implémentée.
- Bon score Lighthouse en accessibilité (94), bonnes pratiques (100) et SEO technique (100).

### Faiblesses

- Très petit volume : 24 produits, 0 avis.
- 7 produits invisibles dans la navigation par catégories.
- 17 produits sans description.
- 5 incohérences de prix.
- Doublons de sacs à main.
- Produit orphelin et absence d'offre.
- Deux modèles de variantes coexistent.
- Fondations SEO incomplètes.
- CLS perfectible et contrastes insuffisants.
- Informations légales incomplètes.
- Documentation interne partiellement obsolète.

### Risques

- **Risque de confiance** : prix contradictoires et fiches incomplètes.
- **Risque de conversion** : produits invisibles et absence de preuve sociale.
- **Risque de stock** : stock non renseigné sur la majorité des offres.
- **Risque juridique** : informations d'éditeur incomplètes.
- **Risque de dette technique** : deux formats de variantes et données non normalisées.
- **Risque de sécurité** : politiques RLS non auditées dans l'environnement réel.
- **Risque de pilotage** : décisions fondées sur des rapports internes périmés.

## 10. Priorités de correction

### P0 — fiabiliser immédiatement

1. Normaliser les catégories côté serveur et corriger le mappage des 7 produits (`catalogue-store.js:487-505`).
2. Arbitrer et corriger les 5 incohérences de prix.
3. Traiter le produit orphelin `Bain de bouche` : boutique, offre, variante, catégorie.
4. Ajouter un test de cohérence : somme des catégories = total publié ; chaque produit a une offre ; chaque offre a un prix cohérent.

### P1 — rendre le catalogue crédible

5. Compléter les 17 descriptions manquantes.
6. Dédupliquer les 5 « sacs à main ».
7. Migrer les 7 produits à l'ancien format de variantes.
8. Rendre le stock explicite : quantité ou règle de disponibilité claire.
9. Compléter les informations légales et les conditions de vente.
10. Ajouter canoniques, Open Graph, JSON-LD, `robots.txt` et `sitemap.xml`.

### P2 — améliorer l'expérience et la preuve

11. Corriger les contrastes et le CLS.
12. Supprimer les ressources bloquantes de `admin.html`.
13. Rendre les avis visibles et organiser leur collecte après livraison.
14. Mettre en place un tableau de bord de qualité catalogue pour les vendeurs.
15. Documenter les délais, frais de livraison et moyens de paiement réellement disponibles.

## 11. Limites de l'audit

- Un seul relevé API, complété par des snapshots identiques ; pas de mesure longitudinale.
- Lighthouse mobile unique, non reproduit sur desktop ni sur plusieurs jours.
- Aucun parcours authentifié testé : administration, vendeur, livreur, commande réelle.
- Aucun test de charge, de sécurité offensive ou de qualité de service.
- Les règles de livraison et de paiement n'ont pas été validées dans un parcours de commande.
- Les avis à 0 et les notes nulles sont ceux du relevé, pas une preuve d'absence future.
- Aucune donnée personnelle, aucun secret et aucune coordonnée téléphonique publique ne sont reproduits.

## 12. Sources et fichiers

- Live : `https://ajamat-tech.github.io/sn-marche/`
- API : `https://sxnljgluhkldmztgyopk.supabase.co/functions/v1`
- Snapshots : boutiques, catalogue et contenu-site du 19 décembre 2026.
- Dépôt : `config.js`, `manifest.json`, `sw.js`, pages HTML, `catalogue-store.js`, `home.js`.
- Backend : `supabase/functions/admin-produits/index.ts`, `supabase/functions/vendeur-produit-variantes/index.ts`, `supabase/functions/_shared/`.
- Base : `supabase/schema.sql`, `supabase/migrations/`.
- Qualité : `tests/`, `.github/workflows/ci.yml`, `.github/workflows/pages.yml`.
- Documentation interne : `CONTEXT.md`, `RAPPORT-SN-MARKET.md` (à rafraîchir).
