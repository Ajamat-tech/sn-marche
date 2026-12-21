# Roadmap SN-Market — de la fiabilité du catalogue à la preuve opérationnelle

**Date :** 19 décembre 2026  
**Horizon :** 6 mois, en phases séquencées. Les durées sont indicatives et supposent une équipe produit/tech et des vendeurs disponibles.  
**Principe :** aucune dépense d'acquisition à grande échelle avant que le catalogue, les promesses et le parcours de commande ne soient prouvés.

## 1. Point de départ

- 5 boutiques, 24 produits, 23 offres, 0 avis.
- 17 produits sans description, 5 écarts de prix, 1 produit orphelin.
- 7 produits invisibles dans les filtres de catégories.
- 7 produits utilisent encore l'ancien format de variantes (49 variantes), 1 produit le nouveau format.
- 11 pages HTML, PWA et fonctionnalités d'avis/modération déjà présentes dans le code.
- Lighthouse mobile : accessibilité 94, bonnes pratiques 100, SEO 100, Agentic Browsing 41, CLS 0,133.

La roadmap ne part donc pas d'une page blanche. Elle part d'un bon socle technique à mettre au niveau de la promesse commerciale.

## 2. Séquencement

| Phase | Durée | Objectif | Porte de sortie |
|---|---:|---|---|
| **0 — Intégrité** | Semaines 1–2 | Corriger les défauts qui faussent l'achat | Aucun écart P0 ; règles de prix, stock et suppression validées |
| **1 — Catalogue de confiance** | Semaines 3–6 | Rendre chaque fiche complète, unique et trouvable | 100 % des produits publiés conformes au score de complétude |
| **2 — Parcours et preuve** | Semaines 7–12 | Prouver la commande, la livraison et la relation | Une commande pilote aboutit avec prix, frais, délai et suivi conformes |
| **3 — Pilote de croissance** | Mois 4–6 | Tester quelques leviers sans casser l'opération | Coûts, incidents et satisfaction mesurés ; décision d'extension documentée |

## 3. Phase 0 — Intégrité du catalogue et des règles

### Actions

1. **Valider les règles métier** : prix de référence, prix d'offre, promotion, stock absent, disponibilité, variantes, suppression/archivage.
2. **Corriger le mappage des catégories** (`catalogue-store.js:487-505`) et ajouter une catégorie de secours.
3. **Arbitrer les 5 incohérences de prix** :
   - Bouye : 1 500 / 200 ;
   - Dove Invisible Dry : 1 000 / 2 000 ;
   - Brume Parfumée Corporelle : 1 000 / 1 500 ;
   - Disaar Vitamin C : 15 000 / 5 000 ;
   - Sérum à Lèvres 2-en-1 : 1 000 / 500.
4. **Traiter le produit orphelin** `Bain de bouche à la menthe fraîche` : boutique, offre, variante et catégorie.
5. **Vérifier la protection des produits commandés** : suppression refusée en HTTP 409, archivage privilégié (`admin-produits/index.ts:35-53`).
6. **Préparer le nettoyage Maison Casa** uniquement après réception de la nouvelle liste complète des 7 produits. Ne supprimer que les produits concernés et leurs offres ; archiver ceux qui ont déjà été commandés.
7. **Mettre en place une mesure de référence** : erreurs console, erreurs de chargement, paniers, commandes, questions support, délais.

### Livrables

- Règles métier écrites.
- Correction catégories testée.
- Prix et produit orphelin corrigés.
- Tests automatisés de cohérence catalogue.
- Tableau de bord initial.

### Porte G0

- 0 prix incohérent.
- 0 produit sans boutique ou sans offre publiée.
- 0 produit dans une catégorie non affichable.
- Règle d'archivage confirmée.

## 4. Phase 1 — Catalogue de confiance

### Actions

1. Rédiger les **17 descriptions manquantes** et enrichir les 7 existantes si nécessaire.
2. Dédupliquer les **5 « sacs à main »** en distinguant modèles, variantes et offres.
3. Migrer les **7 produits à l'ancien format de variantes** vers le format cible, avec sauvegarde et vérification des commandes liées.
4. Décider et afficher la règle de **stock** pour les offres qui n'en ont pas, et corriger les stocks 15 / 4 / 1 / 3 si les quantités sont réelles.
5. Compléter les **mentions légales** : identité de l'éditeur, forme juridique, NINEA/RCCM si applicables, contact exploitable, conditions de vente, confidentialité, retours.
6. Enrichir `boutique.html` : identité, activité, horaires, zone de livraison, conditions de retour et avis.
7. Corriger le **SEO technique** : canoniques, Open Graph, Twitter Cards, JSON-LD, `robots.txt`, `sitemap.xml`, titres et descriptions manquants.
8. Améliorer l'accessibilité : contrastes (`#motAlea`, `.hero-cta`, `.home-badge.promo`), focus, libellés.
9. Réduire le **CLS** et le rendu bloquant de `admin.html`.

### Livrables

- Catalogue complété et dédoublonné.
- Politique stock publiée.
- Pages légales validées.
- Sitemap et données structurées accessibles.
- Rapport Lighthouse de contrôle sur trois passages.

### Porte G1

- 100 % des produits publiés ont description, catégorie, boutique, offre et stock explicite.
- 100 % des produits sont accessibles depuis les catégories et la recherche.
- 0 doublon non justifié.
- Pages légales validées.
- CLS < 0,1 et aucun contraste majeur signalé.
- Sitemap et canoniques opérationnels.

## 5. Phase 2 — Parcours, livraison et preuve

### Actions

1. **Tester un parcours de commande de bout en bout** avec une commande pilote : panier, frais, confirmation, paiement, préparation, livraison, suivi, clôture.
2. Publier une **grille unique de livraison et paiement** : zones, délais, frais, modes acceptés, procédure de réclamation.
3. Activer les **avis après livraison** et la modération, sans suppression des avis négatifs.
4. Afficher un **statut de commande clair** et notifier chaque changement.
5. Lancer le **tableau de bord vendeur** : complétude, offres sans stock, commandes en attente, avis à traiter.
6. Tester la **commande assistée par WhatsApp** avec message prérempli et numéro de commande.
7. Former les vendeurs à la qualité de fiche, au stock et aux délais.
8. Mesurer les incidents : retards, annulations, erreurs de prix, réclamations.

### Livrables

- Grille logistique et paiement validée.
- Parcours pilote documenté.
- Avis et statuts actifs.
- Tableau de bord vendeur.
- Compte rendu d'incidents.

### Porte G2

- Une commande pilote complète a respecté le prix, les frais, le délai et le suivi annoncés, ou les écarts sont documentés et corrigés.
- 100 % des commandes pilotes ont un statut visible et une preuve de livraison.
- Les vendeurs savent corriger leurs fiches sans intervention administrateur.
- Les avis ne peuvent être déposés que selon la règle définie.

## 6. Phase 3 — Pilote de croissance

### Actions

1. Tester **un ou deux points de retrait** avec convention écrite et mesure du coût par colis.
2. Publier des **guides d'achat** locaux et des pages catégories uniquement lorsque le catalogue les rend utiles.
3. Tester une **campagne locale ciblée** avec suivi par source et coût d'acquisition.
4. Expérimenter la **fidélisation simple** : suivi de commande, offre de réachat, pas de gamification complexe.
5. Mesurer la **contribution** après frais de livraison, retours et incidents.
6. Décider d'étendre ou d'arrêter chaque levier sur la base des coûts et de la satisfaction.

### Porte G3 — scale / no-scale

Ne pas étendre si l'un des éléments suivants n'est pas prouvé :

- catalogue complet et prix fiables ;
- délais tenus de façon répétable ;
- incidents maîtrisés ;
- coût logistique connu ;
- demande récurrente observée ;
- capacité vendeur suffisante.

## 7. Backlog priorisé

### P0 — bloquant la confiance

- [ ] Corriger les catégories non mappées.
- [ ] Corriger les 5 prix incohérents.
- [ ] Résoudre le produit orphelin.
- [ ] Vérifier et documenter la règle de suppression/archivage.
- [ ] Obtenir la liste complète Maison Casa avant tout nettoyage.

### P1 — crédibilité du catalogue

- [ ] Rédiger les 17 descriptions.
- [ ] Dédupliquer les sacs à main.
- [ ] Migrer les variantes.
- [ ] Définir l'affichage du stock.
- [ ] Compléter les mentions légales et conditions.
- [ ] Corriger le SEO technique.
- [ ] Corriger contrastes, CLS et chargement bloquant.

### P2 — preuve et opérations

- [ ] Tester le parcours de commande complet.
- [ ] Publier la grille livraison/paiement.
- [ ] Activer les avis vérifiés.
- [ ] Livrer le tableau de bord vendeur.
- [ ] Tester la commande assistée.
- [ ] Mettre en place la mesure des incidents.

### P3 — croissance conditionnelle

- [ ] Pilote de points de retrait.
- [ ] Guides d'achat et SEO éditorial.
- [ ] Campagne locale mesurée.
- [ ] Fidélisation simple.

## 8. Indicateurs et cibles

| Indicateur | Cible | Source |
|---|---|---|
| Produits conformes au score de complétude | 100 % | API / admin |
| Produits accessibles par catégorie | 100 % | Test automatisé |
| Écarts prix produit/offre | 0 | Contrôle automatisé |
| Produits avec offre active et stock explicite | 100 % | API |
| Pages publiques avec canonical et métadonnées sociales | 100 % | Audit SEO |
| Sitemap et robots accessibles | 200 | Contrôle HTTP |
| CLS mobile | < 0,10 | Lighthouse ×3 |
| Nœuds à contraste insuffisant | 0 | Lighthouse / audit manuel |
| Informations légales obligatoires | 100 % validées | Revue juridique |
| Commandes pilotes avec statut visible | 100 % | Suivi opérationnel |
| Taux de demande d'avis après livraison | 100 % des commandes livrées | Admin |
| Taux de réponse aux avis | À établir après 4 semaines | Admin |
| Incident de délai | Mesuré ; tendance à réduire | Support / ops |
| Conversion | Mesurée ; objectif fixé après baseline | Analytics |

Les cibles de disponibilité et de conversion ne sont pas des engagements de résultat. Ce sont des critères de pilotage à valider avec l'équipe.

## 9. Définition de « terminé »

Pour chaque changement :

- revue de code et test automatisé ;
- migration sauvegardée et réversible ;
- contrôle visuel mobile et desktop ;
- vérification des données avant/après ;
- documentation de la règle métier ;
- indicateur mis à jour ;
- aucune suppression de produit commandé.

## 10. Gouvernance et risques

### Gouvernance

- Un responsable produit pilote la roadmap et arbitre les priorités.
- Un responsable technique garantit les migrations, tests et sauvegardes.
- Un référent juridique valide les mentions et conditions.
- Les vendeurs sont formés et responsabilisés sur la qualité de leurs fiches.
- Revue hebdomadaire courte : blocages, incidents, indicateurs, prochaine porte.

### Risques

| Risque | Prévention |
|---|---|
| Perte de données lors de la déduplication | Sauvegarde, archivage, pas de suppression brutale |
| Migration de variantes cassant les commandes | Script réversible, test sur copie, contrôle des clés |
| Promesse de livraison non tenue | Publier seulement après test réel et accord du transporteur |
| Avis manipulés | Achat vérifié, modération transparente, droit de réponse |
| Fuite de données personnelles | Minimisation, accès restreint, pas de coordonnées publiques inutiles |
| Adoption vendeur faible | Tableau de bord simple, formation, rappels ciblés |
| Dépense d'acquisition prématurée | Portes G0–G2 obligatoires avant campagne |

## 11. Dix jours pour démarrer

1. Valider les règles de prix, stock, variantes et archivage.
2. Corriger catégories, prix et produit orphelin.
3. Ajouter les tests de cohérence.
4. Obtenir la liste Maison Casa complète.
5. Lancer la rédaction des descriptions.
6. Préparer les contenus légaux.
7. Mettre en place la mesure de référence.
8. Fixer la date du premier parcours pilote.
