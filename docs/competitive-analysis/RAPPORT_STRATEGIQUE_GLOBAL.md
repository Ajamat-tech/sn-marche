# Rapport stratégique global — SN-Market

**Date :** 19 décembre 2026  
**Destinataires :** direction, produit, technique et partenaires vendeurs.  
**Objet :** synthèse des audits Jumia Sénégal, Dioulabi et SN-Market, options stratégiques et décision proposée.

## 1. Message clé

SN-Market dispose d'un socle technique réel, mais son actif commercial est encore fragile : **24 produits, 5 boutiques, 0 avis, 29 % du catalogue invisible dans les filtres de catégories, 71 % des fiches sans description et plusieurs prix incohérents**.

Face à Jumia, qui apporte échelle, logistique et confiance, et à Dioulabi, qui apporte profondeur de gamme et spécialisation, SN-Market ne gagnera pas sur le volume. Sa voie crédible est une **marketplace locale de proximité, courte et fiable**, où chaque fiche est complète, chaque prix cohérent, chaque vendeur identifié et chaque promesse mesurée.

La recommandation est donc de **consacrer les 90 premiers jours à la fiabilité et à la preuve**, pas à l'acquisition de masse ni à de nouvelles fonctionnalités spectaculaires.

## 2. Photographie du marché observée

### Jumia Sénégal

- Marketplace généraliste et infrastructure pour vendeurs.
- Plus de 150 points de retrait, plus de 60 localités, 14 régions et plus de 55 % des commandes hors Dakar (déclaré, octobre 2026).
- Paiement : environ 30 % en ligne et 70 % à la livraison ; 60–70 % du total via mobile money, selon une communication de décembre 2026.
- Économie vendeur structurée : commissions de 8 à 20 % TTC, frais de traitement, stockage et contribution logistique.
- Application : 4,5★, 2,83 M d'avis et 100 M+ téléchargements, chiffres globaux.
- **Limite :** plusieurs chiffres sont déclaratifs ; le site n'a pas été audité directement dans le navigateur automatisé.

### Dioulabi

- Spécialiste outillage, quincaillerie, électricité, plomberie, jardin, sécurité et électroménager.
- **3 052 URL produit uniques** dans les sitemaps, 117 catégories, 9 marques.
- Forte animation commerciale : FIDAK, remises par marque, ventes flash, retrait au stand.
- Réassurance déclarée : paiement à la livraison, retours 7 jours, garantie 6–24 mois, support 7 j/7.
- **Limites :** compteurs de marques incohérents, délais régionaux formulés différemment, allégation comparative non vérifiée, plusieurs boutiques partenaires vides.

### SN-Market

- **Forces :** PWA installable, 42 Edge Functions, 18 modules partagés, 26 migrations, 90 fichiers de tests, CI, architecture produit/offre/boutique, règles d'archivage protectrices.
- **Faiblesses :** très faible volume, catalogue incomplet, 7 produits cachés, 5 prix incohérents, produit orphelin, variantes sur deux formats, SEO incomplet, mentions légales incomplètes.
- **Expérience :** Lighthouse mobile accessibilité 94, bonnes pratiques 100, SEO 100, Agentic Browsing 41 ; CLS 0,133 ; 29 nœuds en contraste insuffisant.

## 3. Ce que la comparaison démontre

1. **La confiance est le produit.** Jumia vend d'abord une promesse logistique et un cadre ; Dioulabi vend une expertise et une réassurance. SN-Market doit vendre une certitude locale : ce qui est affiché est vrai et disponible.
2. **Le catalogue est le premier levier commercial.** Corriger 24 fiches est rapide ; c'est l'investissement au meilleur retour avant toute campagne.
3. **La transparence est un avantage de petite structure.** Une grille simple de livraison, de paiement et de retour peut être plus lisible que les barèmes complexes d'un grand acteur.
4. **La proximité doit être prouvée, pas proclamée.** Vendeurs réels, produits disponibles, délais tenus, retours effectifs.
5. **Les promesses non mesurées se retournent contre la marque.** Délais multiples, promesses comparatives et compteurs incohérents érodent la confiance.

## 4. Options stratégiques

| Option | Description | Avantages | Risques | Verdict |
|---|---|---|---|---|
| **A — Marketplace locale fiable** | Se concentrer sur un catalogue court, complet et vérifié, avec vendeurs identifiés, promesse logistique unique et avis vérifiés | Réaliste, différenciante, faible coût, réparable vite | Croissance lente ; exige de la discipline | **Recommandée** |
| **B — Niche spécialisée** | Se spécialiser sur un univers (ex. produits locaux, beauté, mode) | Plus lisible, meilleur SEO, offre plus profonde | Réduit l'ouverture ; dépend d'une catégorie porteuse | **Option de repli ou pilote** |
| **C — Marketplace généraliste de volume** | Multiplier catégories, vendeurs et références pour concurrencer Jumia | Potentiel de volume | Coûts logistiques, qualité incontrôlable, guerre des prix perdue | **Non recommandée à ce stade** |

## 5. Recommandation

### Positionnement proposé

> **SN-Market : la marketplace locale où chaque produit est décrit, disponible et vendu par un commerçant identifié.**

Cette promesse est volontairement modeste et vérifiable. Elle doit se traduire par des engagements mesurables, pas par un slogan.

### Trois paris prioritaires

#### Pari 1 — Un catalogue vérifié

- 100 % des produits avec description, catégorie, boutique, offre, prix cohérent et stock explicite.
- Aucun produit orphelin.
- Aucun doublon non justifié.
- Un seul format de variantes.
- Un score de complétude visible par le vendeur.

#### Pari 2 — Une promesse unique et tenue

- Une seule grille de zones, délais, frais et paiements.
- Un suivi de commande lisible.
- Une procédure de retour et de réclamation accessible.
- Un test pilote de bout en bout avant toute communication nationale.

#### Pari 3 — Des vendeurs outillés et responsables

- Tableau de bord de qualité catalogue.
- Formation courte à la fiche produit et au stock.
- Avis vérifiés après livraison.
- Droit de réponse et transparence de la modération.
- Archivage des produits commandés plutôt que suppression.

## 6. Feuille de route en quatre portes

### Porte 0 — Intégrité (semaines 1–2)

Corriger catégories, prix, produit orphelin, règles de stock et d'archivage. Obtenir la nouvelle liste Maison Casa. Aucun investissement d'acquisition.

### Porte 1 — Crédibilité (semaines 3–6)

Compléter les descriptions, dédupliquer, migrer les variantes, finaliser les mentions légales, corriger le SEO technique, l'accessibilité et le CLS.

### Porte 2 — Preuve (semaines 7–12)

Tester une commande réelle, publier une grille logistique unique, activer les avis vérifiés et le tableau de bord vendeur.

### Porte 3 — Croissance conditionnelle (mois 4–6)

Tester points de retrait, contenus locaux et campagnes ciblées uniquement si les portes précédentes sont franchies.

## 7. Ce qu'il ne faut pas faire maintenant

- Lancer une application native alors que la PWA existe et que le catalogue est incomplet.
- Investir en publicité avant d'avoir corrigé les fiches et les prix.
- Ajouter un chatbot IA, de la gamification ou des promotions complexes.
- Supprimer des produits sans vérifier leur historique de commande.
- Publier des promesses de délai ou de couverture non testées.
- Copier le modèle de commissions de Jumia sans connaître les coûts réels de SN-Market.

## 8. Économie et mesure

L'audit ne permet pas de calculer une marge : les revenus de SN-Market, son coût logistique réel, son taux de commissions ou de frais vendeur et son volume de commandes ne sont pas documentés dans les sources observées. Les frais publics A/B (1 000 / 1 500 FCFA) ne suffisent pas à établir un coût de revient.

Avant toute décision de croissance, il faut mesurer :

- panier moyen et nombre de commandes ;
- coût réel de livraison et de retour ;
- frais de paiement ;
- temps de support par commande ;
- taux d'annulation et de litige ;
- contribution par commande ;
- coût d'acquisition par canal.

Les cibles de conversion et de coût doivent être fixées après une période de référence, pas inventées.

## 9. Décisions demandées

1. **Valider l'orientation A** : marketplace locale fiable, catalogue court et preuve opérationnelle.
2. **Valider les règles métier** : prix de référence, prix d'offre, promotion, stock, variantes, archivage.
3. **Valider les priorités P0** et le principe de ne pas acheter de trafic avant la porte G1.
4. **Fournir la nouvelle liste complète des 7 produits Maison Casa** avec prix, variantes et images.
5. **Autoriser le nettoyage Maison Casa** selon la règle : suppression uniquement des produits non commandés, archivage des produits déjà commandés.
6. **Désigner un référent juridique** pour valider les mentions et conditions de vente.
7. **Valider un pilote de commande réelle** avant toute promesse publique de livraison.

## 10. Limites

- Un seul relevé SN-Market et un seul Lighthouse mobile.
- Aucun parcours authentifié ni commande réelle testés.
- Aucune mesure de conversion, de trafic ou de marge.
- Chiffres Jumia majoritairement déclaratifs.
- Dioulabi non testé sur la commande et la livraison.
- Aucun test de sécurité offensive, de charge ou de continuité.
- Les documents internes `CONTEXT.md` et `RAPPORT-SN-MARKET.md` sont partiellement obsolètes.

## 11. Dossier documentaire

- `AUDIT_JUMIA_SENEGAL.md` — audit concurrent Jumia.
- `AUDIT_DIOULABI.md` — audit concurrent Dioulabi.
- `AUDIT_SN_MARKET.md` — audit plateforme, catalogue, technique et expérience.
- `COMPARAISON_CONCURRENTIELLE.md` — comparaison structurée.
- `OPPORTUNITES_INNOVATIONS.md` — opportunités et expériences à tester.
- `ROADMAP_SN_MARKET.md` — séquencement, indicateurs et portes de décision.
- `RAPPORT_STRATEGIQUE_GLOBAL.md` — présent document.
