# Audit concurrentiel — Dioulabi

**Date de l'audit :** 19 décembre 2026  
**Périmètre :** boutique en ligne Dioulabi, positionnement outillage / quincaillerie / électroménager, catalogue public, proposition de livraison, paiement, SAV et application mobile.  
**Nature :** observation de pages publiques, des sitemaps et des fiches d'application ; aucune commande, aucun compte et aucune donnée privée.

## 1. Synthèse exécutive

Dioulabi est un concurrent spécialisé, crédible sur la profondeur de catalogue dans son domaine. Les sitemaps publics recensent **3 052 URL produit uniques** et **117 catégories**. Le site met en avant les marques INGCO, WADFOW, TOTAL, DECAKILA, Enduro, Beko, Astech, Hublot et Ingelec, ainsi que plusieurs univers : outillage, quincaillerie, plomberie, électricité, luminaires, froid, cuisson, petit et gros électroménager.

Sa proposition commerciale repose sur quatre piliers visibles :

1. **Largeur de gamme spécialisée** et marques identifiables.
2. **Promotions datées**, notamment la FIDAK 2026 au CICES du 10 au 31 décembre.
3. **Réassurance** : livraison annoncée J+1 à Dakar, paiement à la livraison, retours 7 jours, produits présentés comme authentiques.
4. **Présence mobile** : application iOS et Android annoncée.

La lecture concurrentielle doit toutefois rester prudente : les promesses commerciales ne sont pas des performances mesurées, les délais de livraison varient selon les modules du site et certains compteurs affichés sont incohérents.

## 2. Niveaux de preuve

- **Vérifié** : contenu lisible sur le site ou les sitemaps au 19 décembre 2026.
- **Déclaré** : promesse commerciale ou chiffre affiché par Dioulabi, sans mesure indépendante.
- **Inféré** : interprétation utile pour SN-Market, signalée comme telle.
- **Non observé** : tunnel de commande complet, délais réels, taux de rupture, qualité de service, accessibilité et performance.

## 3. Base technique et surface publique

Les URL publiques observées — `/wp-sitemap.xml`, `/wp-content/`, `/product-category/`, paramètres de panier WooCommerce — indiquent une base **WordPress / WooCommerce**. Cette observation décrit la vitrine publique, pas un audit de sécurité ni une revue du code.

Éléments vérifiés :

- **3 052 URL produit uniques** dans les quatre sitemaps produit ;
- **3 223 URL uniques** tous sitemaps confondus ;
- **117 catégories** publiques ;
- **9 marques** référencées dans les sitemaps ;
- **35 pages** dans le sitemap de pages.

Une page de présentation DSL consacrée à Dioulabi revendique « plus de 2 100 références ». Ce chiffre n'est pas nécessairement contradictoire avec les 3 052 URL produit : une URL peut correspondre à une déclinaison, un ancien produit ou une page indexée sans stock actif. Les deux mesures ne répondent pas à la même question et ne doivent pas être additionnées.

## 4. Catalogue et positionnement

### 4.1 Univers couverts

Le catalogue public couvre notamment :

- outillage à main, outils électroportatifs, outils sans fil et accessoires à batterie ;
- quincaillerie, équipements de sécurité, équipements de construction et de garage ;
- plomberie et sanitaire ;
- électricité, luminaires et projecteurs ;
- jardinage et pompes à eau ;
- petit électroménager : mixeurs, autocuiseurs, ventilateurs, cafetières, réchauds, air fryers, batteurs, micro-ondes ;
- gros électroménager : congélateurs, réfrigérateurs, machines à laver, cuisinières, climatiseurs, chauffe-eau, aspirateurs ;
- vaisselle, télévision, accessoires et high-tech.

Les marques mises en avant sont cohérentes avec un positionnement utilitaire et professionnel : INGCO, WADFOW, TOTAL, DECAKILA, ENDURO, BEKO, HUBLOT, INGELEC et ASTECH. Les noms de catégories sont parfois peu normalisés (« Equipements de garages et mecaniques », « Modes »), ce qui peut nuire à la clarté de la navigation.

### 4.2 Profondeur et prix

La profondeur est réelle à l'échelle des 3 052 URL produit : les univers outillage, quincaillerie, sécurité, électricité et électroménager rassemblent de nombreuses gammes. Les prix observés couvrent un spectre large, depuis de petits consommables jusqu'à des équipements ménagers et professionnels :

- pinceau plat : 500 FCFA ;
- gants de protection : 900 FCFA ;
- clé pneumatique 3/4 de pouce : 46 500 FCFA ;
- congélateur vertical : 365 800 FCFA ;
- réfrigérateur combiné : 418 900 FCFA ;
- téléviseur : 454 300 FCFA.

Ces montants sont des exemples de vitrine, pas un minimum et un maximum exhaustifs.

### 4.3 Incohérences de compteurs

La page d'accueil affiche plusieurs compteurs qui ne concordent pas toujours d'un module à l'autre. Exemples relevés le 19 décembre 2026 :

| Marque | Compteur en tête de page | Compteur en section « marques partenaires » |
|---|---:|---:|
| INGCO | 791 | 780 |
| WADFOW | 686 | 675 |
| TOTAL | 607 | 602 |
| DECAKILA | 428 | 371 |

Les 14 compteurs de catégories/marques du bandeau supérieur totalisent 4 780 mentions, mais ils se recoupent largement : INGCO recoupe l'outillage, « Outils sans fil » recoupe plusieurs marques, etc. Ce total n'est donc pas un nombre de produits uniques.

**Inférence :** ces écarts peuvent venir de périmètres différents (produits publiés, disponibles, variations, caches), mais l'ambiguïté nuit à la confiance et brouille la lecture du catalogue.

## 5. Proposition commerciale et animation

### 5.1 FIDAK 2026

Le site annonce la présence de Dioulabi à la **34e Foire internationale de Dakar (FIDAK)**, au **CICES**, du **10 au 31 décembre 2026**, avec démonstrations quotidiennes d'outils.

Promesses visibles :

- stand Dioulabi avec l'outillage INGCO, TOTAL, WADFOW et l'électroménager DECAKILA ;
- promotions jusqu'à **-20 % sur INGCO et TOTAL** et **-5 % sur DECAKILA et WADFOW** ;
- « même prix au stand et en ligne » ;
- sélection FIDAK commandable en ligne et livrable partout au Sénégal ;
- retrait au stand via WhatsApp ;
- cadeaux liés à certaines opérations, dont les modalités détaillées restent à confirmer sur le site.

### 5.2 Promotions récurrentes

Le site met en avant des ventes flash, un bandeau « plus de 80 produits » en promotion et des remises par marque. Les taux affichés sur les produits observés sont cohérents avec les annonces générales, avec quelques arrondis ou dépassements d'un point.

La mécanique est intensive : le client voit à la fois des remises, des ventes flash, des compteurs, des sélections de marques et des opérations événementielles. Cela crée de l'animation commerciale, au risque d'une hiérarchie visuelle chargée.

## 6. Livraison, paiement, retours et réassurance

### 6.1 Livraison

La page d'accueil annonce :

- **Dakar en J+1** ;
- **régions en 1 à 5 jours** dans certains modules ;
- **14 régions desservies** ;
- livraison partout au Sénégal via les modules de livraison.

Une autre accroche affiche « **J+1 sur Dakar, J+2 en région** », et une mention plus ancienne ou distincte évoque également J+2 en région. Il existe donc une divergence de formulation entre J+2 et 1 à 5 jours pour les régions.

**Lecture :** la promesse logistique est présente et différenciante, mais elle doit être unifiée. Un acheteur ou un vendeur ne peut pas savoir quel délai fait foi.

### 6.2 Paiement

Moyens présentés :

- paiement à la livraison ;
- espèces ;
- Orange Money ;
- Wave.

Le site précise « 0 acompte » et « vérifiez avant de payer ». C'est un discours de réassurance classique sur le marché sénégalais, cohérent avec les pratiques observées chez Jumia.

### 6.3 Retours et garanties

Dioulabi annonce :

- retours sous 7 jours ;
- échange gratuit si le produit n'est pas utilisé ;
- produits authentiques ;
- garantie fabricant de 6 à 24 mois selon les produits ;
- conseil technique gratuit et hotline annoncée 9 h–18 h ;
- support annoncé 7 jours sur 7, avec WhatsApp réactif.

Ces éléments sont des **promesses publiées**, pas des taux de résolution vérifiés. Aucune statistique de litige, de retour ou de délai de remboursement n'a été consultée.

### 6.4 Comparaison directe avec Jumia

La page d'accueil affiche l'allégation « **Plus rapide que Jumia · Garanti ou remboursé** ». Il s'agit d'un message marketing comparatif. Aucune mesure indépendante des délais des deux acteurs ne permet de le valider dans cet audit.

## 7. Application mobile

Fiche App Store consultée le 19 décembre 2026 (`https://apps.apple.com/sn/app/dioulabi/id6836296337`) :

- développeur : **DIOULABI SARL** ;
- application classée en Shopping, n°79 dans sa catégorie au moment de la consultation ;
- taille : **27,4 Mo** ;
- **1 seul avis**, noté 5,0 ;
- interface listée en anglais ;
- fonctionnalités annoncées : J+1 Dakar / J+2 région, Wave et Orange Money, retours 7 jours, support 7 j/7, recherche par photo, fidélité, synchronisation panier/favoris, suivi et notifications ;
- commande possible par WhatsApp ou téléphone selon la fiche.

Le site renvoie aussi vers Google Play. Le nombre d'installations Android n'a pas été vérifié.

**Lecture :** l'existence d'une application est un signal de maturité. Le faible nombre d'avis iOS ne permet pas de conclure à une adoption forte ou faible ; c'est simplement une donnée de visibilité.

## 8. Points forts

- Catalogue spécialisé profond et cohérent avec un usage quotidien et professionnel.
- Marques identifiables et structuration par univers.
- Prix étalés, du consommable à l'équipement lourd.
- Animation commerciale concrète : FIDAK, ventes flash, remises par marque.
- Réassurance explicite : paiement à la livraison, retours, garantie, conseil.
- Présence mobile et canaux de contact multiples.
- Base WordPress/WooCommerce permettant une diffusion rapide du catalogue et des sitemaps.

## 9. Faiblesses et risques observés

- **Compteurs incohérents** et total de catégories trompeur si lu comme un nombre de produits uniques.
- **Délais de livraison divergents** selon les modules (J+2 contre 1–5 jours).
- **Promesses comparatives non étayées** (« plus rapide que Jumia »).
- **Page d'accueil très dense**, avec de nombreux carrousels et modules de promotion.
- **Boutiques partenaires peu remplies dans la capture** : plusieurs cartes affichaient « 0 produits » le 19 décembre. Cela peut relever d'un affichage dynamique ou d'un défaut de données ; en l'état, la promesse marketplace est moins démontrée que la promesse de boutique spécialisée.
- **Pas de mesure indépendante** de la performance, de l'accessibilité, de la disponibilité réelle des stocks ou de la qualité du SAV.
- Certaines catégories utilisent des libellés imprécis ou non normalisés.
- Le nom et la promesse mobile sont mis en avant avant que l'adoption de l'application ne soit démontrée.

## 10. Opportunités pour SN-Market

| Observation Dioulabi | Opportunité pour SN-Market |
|---|---|
| Catalogue très profond mais navigation chargée | Construire des universalités plus petites, mieux structurées et faciles à filtrer. |
| Promesses de livraison ambiguës | Afficher un délai unique, daté et par zone, avec coût et responsabilité clairs. |
| Promesses d'authenticité et de garantie | Mettre en place des preuves vérifiables : fiche vendeur, numéro de lot, conditions de retour. |
| Événement FIDAK | Tester des opérations locales ciblées avec des vendeurs partenaires, sans course aux remises. |
| Application mobile | Améliorer la PWA installable (raccourcis, captures d'écran, suivi hors ligne) avant d'envisager une application native. |
| Boutiques partenaires à 0 produit | Faire de la qualité de catalogue une règle de publication, avec tableau de bord vendeur. |
| Compteurs multiples | Publier un seul compteur de référence, calculé côté serveur à partir des produits réellement disponibles. |

## 11. Limites de l'audit

- L'accès automatisé par Chrome a été bloqué par Cloudflare. Les observations proviennent de pages publiques accessibles via `webfetch`, des sitemaps et des fiches d'application.
- Aucun achat, aucune inscription et aucun test de livraison n'ont été effectués.
- Les compteurs, stocks, prix et délais sont ceux affichés au moment de la lecture ; ils peuvent changer à tout moment.
- Les promesses commerciales et les allégations comparatives ne sont pas des faits mesurés.
- Aucun test de performance, d'accessibilité ou de sécurité n'a été réalisé sur Dioulabi.

## 12. Sources

- Site Dioulabi, page d'accueil : `https://dioulabi.com/` (consultée le 19 décembre 2026).
- Sitemaps publics : `https://dioulabi.com/wp-sitemap.xml`, `page-sitemap.xml`, `product-sitemap.xml`, `product-sitemap2.xml`, `product-sitemap3.xml`, `product-sitemap4.xml`, `product_brand-sitemap.xml`, `product_cat-sitemap.xml`.
- Fiche App Store : `https://apps.apple.com/sn/app/dioulabi/id6836296337` (consultée le 19 décembre 2026).
- Page de présentation DSL consacrée à Dioulabi : `https://dsl.sn/dioulabi/`.
- Autres pages publiques : livraison, retours, devenir vendeur, FAQ et conditions.
