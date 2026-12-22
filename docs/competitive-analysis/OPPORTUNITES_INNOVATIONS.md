# Opportunités et innovations — SN-Market

**Date :** 19 décembre 2026  
**Objet :** identifier les améliorations à forte valeur et faible complexité, puis séparer les paris à tester des fausses bonnes idées.

## 1. Principes de sélection

Une opportunité est retenue si elle remplit au moins trois critères :

- **Preuve** : elle répond à un problème observé dans l'audit.
- **Valeur** : elle améliore la confiance, la conversion ou la capacité des vendeurs.
- **Faisabilité** : elle est réaliste avec un catalogue de 24 produits, 5 boutiques et une petite équipe.
- **Mesure** : un indicateur simple permet de savoir si elle fonctionne.
- **Réversibilité** : elle peut être testée sans engager lourdement la plateforme.

L'innovation utile ici n'est pas d'ajouter de la technologie. C'est de **réduire l'incertitude de l'acheteur et le travail du vendeur**.

## 2. Opportunités classées

| # | Opportunité | Problème observé | Valeur attendue | Effort | Priorité |
|---:|---|---|---|---|---|
| 1 | **Catalogue vérifié : fiche complète à 100 %** | 17/24 produits sans description, 5 prix incohérents, 1 orphelin | Confiance, conversion, SEO | Faible à moyen | **Immédiat** |
| 2 | **Moteur de catégories fiable avec fallback** | 7 produits invisibles dans les filtres | Découvrabilité immédiate | Faible | **Immédiat** |
| 3 | **Promesse livraison/paiement unique et lisible** | Délais, zones et paiement non validés | Réduction de l'abandon | Faible | **Immédiat** |
| 4 | **Fiche boutique enrichie et identifiable** | 0 avis, informations vendeur disparates | Confiance, différenciation | Faible | **Court terme** |
| 5 | **Avis vérifiés après livraison** | 0 preuve sociale ; code avis/modération déjà présent | Conversion, qualité vendeur | Moyen | **Court terme** |
| 6 | **Tableau de bord qualité vendeur** | Défauts de données répétés | Autonomie et qualité | Moyen | **Court terme** |
| 7 | **Commande assistée par WhatsApp contextualisée** | Canaux de contact déjà utilisés au Sénégal | Conversion accompagnée | Faible | **Test rapide** |
| 8 | **Paiement et suivi plus compréhensibles** | Parcours non observé ; confiance à construire | Moins de litiges | Moyen | **Test rapide** |
| 9 | **Points de retrait partenaires** | Pression logistique et coût de livraison | Coût et couverture | Moyen à fort | **Pilote** |
| 10 | **Guides d'achat locaux et SEO structuré** | Pas de canoniques, sitemap 404, descriptions faibles | Acquisition organique | Moyen | **Après nettoyage** |
| 11 | **Expérience mobile/PWA irréprochable** | CLS 0,133, 29 nœuds en contraste insuffisant | Conversion mobile | Faible à moyen | **Continu** |
| 12 | **PWA comme canal d'acquisition, pas comme gadget** | Application installable déjà présente | Rétention | Faible | **Après preuve** |

## 3. Détail des opportunités

### 3.1 Catalogue vérifié

**Constat :** 71 % des produits n'ont pas de description, 5 écarts de prix existent et un produit est orphelin.

**Proposition :** définir un score de complétude par produit :

- description utile ;
- catégorie normalisée ;
- boutique active ;
- offre active et prix cohérent ;
- stock ou disponibilité explicite ;
- au moins une image fonctionnelle ;
- variante valide si le produit en a.

**Règle :** un produit incomplet n'est pas mis en avant et n'est pas indexé tant que le score minimal n'est pas atteint.

**Indicateur :** 100 % des produits publiés conformes au score minimal.

### 3.2 Moteur de catégories fiable

**Constat :** les catégories `feuilles`, `secs`, `deodorant` et `huile` ne sont pas mappées dans `catalogue-store.js:487-505`.

**Proposition :**

- normaliser la catégorie côté serveur ;
- refuser ou classer automatiquement toute valeur inconnue ;
- ajouter un test qui compare le total des filtres au total publié.

**Indicateur :** aucun produit publié sans catégorie affichable.

### 3.3 Promesse livraison/paiement unique

**Constat :** Jumia documente finement ses frais et Dioulabi communique plusieurs formulations de délais. SN-Market doit être plus clair, pas plus bruyant.

**Proposition :** afficher une seule grille validée :

- zones couvertes ;
- délai réaliste par zone ;
- frais exacts ;
- mode de paiement accepté ;
- procédure en cas de retard.

**Indicateur :** une commande test aboutit avec un coût et un délai annoncés conformes.

### 3.4 Fiche boutique enrichie

**Proposition :** sur `boutique.html`, rendre visibles :

- identité et activité vérifiée ;
- localisation générale sans publier de coordonnées personnelles non consenties ;
- horaires et état d'ouverture ;
- conditions de retour ;
- note et nombre d'avis dès qu'ils existent ;
- délégation de livraison ou prise en charge par la plateforme.

**Indicateur :** chaque boutique active a une fiche complète.

### 3.5 Avis vérifiés après livraison

**Constat :** 0 avis sur 5 boutiques, alors que le code de modération existe depuis le commit `e390613`.

**Proposition :** inviter à noter uniquement après une commande livrée. Distinguer :

- avis vérifié ;
- avis modéré ;
- droit de réponse du vendeur.

**Garde-fous :** pas de suppression des avis négatifs, pas de faux avis, pas de note affichée avant le premier avis réel.

**Indicateur :** taux de commandes livrées ayant reçu une demande d'avis et taux de réponse.

### 3.6 Tableau de bord qualité vendeur

**Proposition :** donner au vendeur une vue simple :

- produits incomplets ;
- offres sans stock ;
- prix incohérents ;
- commandes en attente ;
- avis à traiter ;
- délai moyen de confirmation.

**Valeur :** moins de corrections manuelles par l'administrateur et responsabilisation des boutiques.

### 3.7 Commande assistée par WhatsApp

**Constat :** les boutiques et la plateforme utilisent déjà WhatsApp comme canal relationnel.

**Proposition :** générer un message prérempli depuis le panier avec le contexte de commande, sans exposer les numéros dans les rapports publics. L'acheteur garde la main et la plateforme conserve la trace de la commande.

**Garde-fous :** pas de capture de contacts sans consentement, pas de message automatique non demandé, pas de sortie du cadre de la plateforme sans numéro de commande.

**Indicateur :** part des paniers assistés aboutissant à une commande enregistrée.

### 3.8 Paiement et suivi plus compréhensibles

**Proposition :**

- montant total et frais avant validation ;
- rappel du mode de paiement ;
- statut de commande lisible en langage clair ;
- notification à chaque changement ;
- procédure de réclamation accessible.

**Indicateur :** nombre de demandes de clarification par commande ; délai entre commande et confirmation.

### 3.9 Points de retrait partenaires

**Constat :** Jumia revendique plus de 150 points de retrait ; Dioulabi s'appuie sur son maillage et son retrait au stand pendant le FIDAK.

**Proposition :** tester un nombre limité de points de retrait volontaires chez des commerçants locaux, avec :

- dépôt, retrait, responsabilité et horaires formalisés ;
- preuve de remise ;
- retour possible ;
- rémunération claire du point.

**Indicateur :** coût par colis, taux de retrait effectif, incidents.

### 3.10 SEO et contenus utiles

**Constat :** aucun canonical, Open Graph, JSON-LD ni sitemap accessible.

**Proposition :** corriger d'abord la technique, puis publier des contenus utiles :

- guides d'achat par besoin ;
- pages catégories seulement si elles ont assez de produits ;
- pages boutiques complètes ;
- données structurées Product, Offer, Organization et BreadcrumbList.

**Indicateur :** pages indexables, sitemap valide, requêtes organiques de longue traîne.

### 3.11 Expérience mobile/PWA

**Proposition :**

- corriger les contrastes et le CLS ;
- alléger `admin.html` ;
- tester le parcours panier sur petits écrans ;
- proposer l'installation après une interaction utile, jamais au premier écran.

**Indicateur :** CLS < 0,1, aucun contraste bloquant, parcours mobile sans blocage.

### 3.12 PWA avant application native

**Lecture :** SN-Market a déjà une PWA. Une application native n'est pas le prochain levier : le volume est faible et la qualité des fiches est incomplète.

**Décision recommandée :** consolider la PWA et mesurer son installation/rétention avant d'envisager une application native.

## 4. Expériences à faible coût

| Expérience | Hypothèse | Mesure | Critère d'arrêt |
|---|---|---|---|
| **Complétude** | Des fiches complètes augmentent la mise en panier | Taux de produits complets, paniers par produit | Aucun gain observable après un cycle complet |
| **Délai unique** | Une promesse unique réduit les questions | Questions par commande | Incidents de délai en hausse |
| **Avis post-livraison** | Une demande au bon moment produit des avis | Taux de réponse, notes | Taux très faible après deux relances |
| **Paiement assisté** | Un parcours plus clair réduit l'abandon | Commandes confirmées / paniers | Coût opérationnel supérieur au bénéfice |
| **Point de retrait** | Un point partenaire réduit le coût logistique | Coût par colis, incidents | Incidents ou coût supérieurs à la livraison |

Aucun taux de conversion actuel n'étant fourni, les objectifs chiffrés doivent être fixés après la mise en place d'une mesure de référence.

## 5. À écarter pour l'instant

- **Chatbot IA générique** : ne corrige ni les prix, ni les descriptions, ni la logistique.
- **Application native immédiate** : coût élevé pour un catalogue de 24 produits.
- **Gamification** : peut masquer les défauts de fiabilité et créer de la défiance.
- **Fausse rareté ou faux compte à rebours** : contraire à la confiance recherchée.
- **Expansion nationale avant preuve locale** : risque de promesses non tenues.
- **Marketplace généraliste massive** : SN-Market ne peut pas gagner sur le nombre de références.
- **Programme de fidélité complexe** : prématuré avant des commandes récurrentes.

## 6. Dépendances et risques

- Les corrections de données doivent être faites avant toute campagne d'acquisition.
- Une refonte des catégories doit être testée pour ne pas casser les URLs ou les filtres existants.
- Les avis doivent être encadrés pour éviter la manipulation.
- Les points de retrait exigent un cadre de responsabilité écrite.
- Les promesses de livraison doivent être validées avec les transporteurs ou les boutiques avant publication.
- La migration des variantes doit préserver l'historique des commandes.

## 7. Sources

- `AUDIT_SN_MARKET.md` : constats détaillés, preuves et limites.
- `COMPARAISON_CONCURRENTIELLE.md` : positionnement relatif.
- `ROADMAP_SN_MARKET.md` : séquencement et portes de décision.
- `RAPPORT_STRATEGIQUE_GLOBAL.md` : synthèse pour décideurs.
