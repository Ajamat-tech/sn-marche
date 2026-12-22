# Comparaison concurrentielle — Jumia Sénégal, Dioulabi, SN-Market

**Date :** 19 décembre 2026  
**Objet :** comparer les trois acteurs sur les dimensions utiles à la décision : offre, distribution, paiement, confiance, mobile, SEO, économie vendeur et qualité de la preuve.

## 1. Grille de lecture

Les trois acteurs ne jouent pas exactement le même jeu :

- **Jumia Sénégal** est une marketplace horizontale et une infrastructure logistique et commerciale.
- **Dioulabi** est un spécialiste de l'outillage, de la quincaillerie et de l'électroménager, avec une composante marketplace (« devenir vendeur ») et une forte animation promotionnelle.
- **SN-Market** est une marketplace locale multi-boutiques, encore à un stade précoce (5 boutiques, 24 produits).

Une comparaison honnête doit donc distinguer **ce qui est mesuré**, **ce qui est déclaré** et **ce qui n'est pas observable**.

## 2. Tableau comparatif

| Dimension | Jumia Sénégal | Dioulabi | SN-Market |
|---|---|---|---|
| **Positionnement** | Marketplace généraliste nationale ; infrastructure de vente pour PME | Boutique spécialisée outillage / quincaillerie / électroménager ; programme vendeurs | Marketplace locale multi-boutiques, axe communauté et proximité |
| **Catalogue observé** | Très large et multi-catégories ; non dénombré dans cet audit | **3 052 URL produit uniques**, **117 catégories**, 9 marques | **24 produits**, 23 offres, 5 boutiques |
| **Profondeur** | Largeur horizontale | Très forte dans son domaine | Faible ; 1 à 7 produits par boutique |
| **Cible** | Grand public national et vendeurs | Professionnels du bâtiment, artisans, ménages, institutions | Clients locaux et petits commerçants partenaires |
| **Couverture logistique** | Plus de 150 points de retrait, plus de 60 localités, 14 régions ; >55 % des commandes hors Dakar (déclaré, oct. 2026) | Livraison J+1 Dakar, régions 1–5 jours (autre module : J+2) ; 14 régions annoncées | Frais publiés 1 000 / 1 500 FCFA ; zones et délais non établis dans le relevé public |
| **Paiement** | ~30 % en ligne, ~70 % à la livraison ; 60–70 % du total via mobile money ; Wave, Orange Money, Mixx (déclaré) | Paiement à la livraison, espèces, Orange Money, Wave ; 0 acompte annoncé | Non validé dans un parcours de commande |
| **Retours / SAV** | Retours gratuits, service client, avis et notation | Retours 7 jours, échange gratuit si non utilisé, garantie fabricant 6–24 mois (déclaré) | Pages d'information présentes ; informations légales incomplètes ; 0 avis |
| **Application / mobile** | Application grand public ; 4,5★, 2,83 M d'avis et 100 M+ téléchargements (chiffres globaux) | Applications iOS et Android annoncées ; 1 avis iOS, interface listée en anglais | PWA installable, page hors ligne, service worker ; pas d'application native |
| **Économie vendeur** | Commissions 8–20 % TTC, frais de traitement, stockage Jumia Express, contribution expédition | Programme vendeur annoncé mais conditions économiques non documentées ; plusieurs cartes de boutiques partenaires à 0 produit | 42 Edge Functions, gestion admin/vendeur, règles d'archivage ; conditions vendeur non auditées |
| **SEO / surface publique** | Non audité directement (protection anti-bot) | Sitemaps produits et catégories, 3 052 URL produit | Pas de canonique/OG/JSON-LD, sitemap 404, 17/24 produits sans description |
| **Preuve sociale** | Avis et notes produits/vendeurs | 1 avis iOS ; promesses d'authenticité et de garantie | 0 avis, 0 note sur les 5 boutiques |
| **Preuve disponible** | Déclarations officielles et presse | Pages publiques, sitemaps, fiches d'application | API, dépôt, Lighthouse, tests |
| **Limite principale** | Chiffres surtout déclaratifs ; interface non auditée | Promesses non vérifiées, compteurs incohérents, délais divergents | Volume très faible, données incomplètes, SEO et confiance à construire |

## 3. Lecture par acteur

### 3.1 Jumia Sénégal

**Forces structurantes :**

- échelle et notoriété ;
- réseau logistique et points de retrait ;
- paiements multiples et paiement à la livraison ;
- cadre vendeur documenté : KYC, commissions, frais, stockage, qualité ;
- avis et notation ;
- application grand public.

**Faiblesses ou limites pour SN-Market :**

- structure de coûts complexe pour les petits vendeurs ;
- barème de commissions et frais difficile à simuler sans outil ;
- couverture territoriale encore perfectible hors Dakar, comme le reconnaissent ses propres dirigeants ;
- promesse de marque peu personnalisée pour une petite boutique locale.

**Ce que SN-Market ne doit pas imiter :** la course à l'exhaustivité, la multiplication des frais, la promesse nationale sans capacité logistique mesurée.

**Ce que SN-Market peut reprendre :** la lisibilité des frais, les points de retrait, la notation, le suivi de commande et la discipline de catalogue.

### 3.2 Dioulabi

**Forces structurantes :**

- profondeur de gamme dans un domaine clair ;
- marques identifiables et confiance technique ;
- prix couvrant les petits consommables et les gros équipements ;
- animation commerciale : FIDAK, ventes flash, remises par marque ;
- réassurance : paiement à la livraison, retours, garantie, conseil ;
- présence mobile et canaux de contact multiples.

**Faiblesses et signaux à surveiller :**

- compteurs de catégories et de marques incohérents selon les modules ;
- promesse de délai régional divergente (J+2 contre 1–5 jours) ;
- allégation comparative « plus rapide que Jumia » non étayée ;
- plusieurs boutiques partenaires affichées avec 0 produit ;
- promesses d'authenticité et de garantie non vérifiées ;
- forte densité promotionnelle, qui peut brouiller la décision.

**Ce que SN-Market peut reprendre :** la spécialisation par univers, la fiche marque, la réassurance explicite et l'animation événementielle.

**Ce que SN-Market doit éviter :** les compteurs non fiables, les délais multiples et les promesses comparatives non mesurées.

### 3.3 SN-Market

**Forces :**

- catalogue court, donc rapide à corriger ;
- architecture claire : boutiques, produits, offres, variantes ;
- PWA installable et page hors ligne ;
- Edge Functions et modules partagés ;
- tests et CI ;
- fonctionnalités d'avis et de modération déjà présentes dans le code ;
- positionnement local et multi-boutiques.

**Faiblesses :**

- 24 produits seulement, dont 17 sans description ;
- 7 produits invisibles dans les filtres de catégories ;
- 5 incohérences de prix ;
- doublons et variantes sur deux formats ;
- 0 avis ;
- informations légales incomplètes ;
- SEO technique incomplet ;
- CLS et contrastes à améliorer.

**Conclusion :** SN-Market n'a pas aujourd'hui d'avantage concurrentiel mesurable sur le catalogue ou la logistique. Son avantage potentiel est la **vitesse d'exécution sur un périmètre local**, la **qualité de la donnée** et la **relation de confiance avec les vendeurs de proximité**.

## 4. Où SN-Market peut gagner

| Terrain | Pourquoi SN-Market peut y gagner | Condition |
|---|---|---|
| **Fiabilité de la fiche produit** | Petit catalogue, correction rapide | 100 % des produits avec description, offre, catégorie, stock explicite et prix cohérent |
| **Transparence des frais et délais** | Peut afficher une règle simple | Une règle unique, par zone, visible avant la commande |
| **Sélection locale curatée** | Positionnement multi-boutiques locales | Vendeurs réels, produits vérifiés, contenus éditoriaux |
| **Expérience mobile légère** | PWA déjà en place | Corriger CLS, contrastes, SEO et parcours d'installation |
| **Relation vendeur** | Petite structure, accompagnement direct | Outils de qualité catalogue et suivi des commandes |
| **Points de retrait partenaires** | Peut s'appuyer sur des commerces locaux | Tests pilotes et responsabilités claires |

## 5. Où SN-Market ne peut pas gagner à court terme

- **Nombre de références** face à Jumia et Dioulabi.
- **Couverture nationale** sans réseau logistique vérifié.
- **Notoriété et volume d'avis** face à une application grand public.
- **Événementiel de masse** sans partenaires et sans capacité opérationnelle.
- **Guerre des prix** sans achats en volume ni marge logistique.

## 6. Cinq enseignements pour la stratégie

1. **La confiance est le premier produit.** Avant d'ajouter des fonctionnalités, corriger les prix, catégories, descriptions et mentions légales.
2. **Le catalogue est le premier actif commercial.** 7 produits cachés et 17 fiches sans description détruisent plus de valeur que bien des optimisations cosmétiques.
3. **La promesse logistique doit être unique et mesurée.** Jumia et Dioulabi communiquent sur la livraison ; SN-Market doit pouvoir dire précisément quoi, où, en combien de temps et à quel coût.
4. **Le paiement doit être observé, pas supposé.** Jumia mesure la séparation entre moment et moyen de paiement. SN-Market doit instrumenter les mêmes dimensions avant de conclure.
5. **La différenciation est locale et relationnelle.** Elle ne sera crédible que si elle s'appuie sur des preuves : vendeurs identifiés, produits disponibles, retours effectifs, délais tenus.

## 7. Limites de la comparaison

- Les chiffres Jumia sont majoritairement déclarés par l'entreprise ou relayés par la presse.
- Le site Jumia n'a pas pu être audité dans le navigateur automatisé.
- Dioulabi a été observé sur ses pages publiques, sans test de commande ni de livraison.
- SN-Market a été audité sur un seul relevé et un seul Lighthouse mobile.
- Les applications mobiles ne sont pas comparées sur leur qualité réelle.
- Aucun chiffre de trafic, de conversion, de chiffre d'affaires ou de part de marché n'est disponible pour les trois acteurs.

## 8. Sources

- `AUDIT_JUMIA_SENEGAL.md` : sources Jumia VendorHub, AfricaBusiness, Google Play.
- `AUDIT_DIOULABI.md` : site Dioulabi, sitemaps, App Store, page DSL.
- `AUDIT_SN_MARKET.md` : API live, dépôt local, Lighthouse.
- `OPPORTUNITES_INNOVATIONS.md`, `ROADMAP_SN_MARKET.md`, `RAPPORT_STRATEGIQUE_GLOBAL.md` : suites stratégiques.
