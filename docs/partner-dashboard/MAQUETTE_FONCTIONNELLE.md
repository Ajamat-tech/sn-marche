# SN Market — Maquette fonctionnelle du Partner Dashboard

Statut : **spécification d'interface**. Aucun écran n'est développé dans ce document.

Ce document décrit la structure, les contenus, les actions et les états des écrans sur mobile et sur bureau. Les valeurs visuelles de référence sont dans `docs/design/TOKENS.md`. Les permissions de référence sont dans `docs/lot1/LOT1_MATRICE_PARTENAIRE.md`.

## 1. Principes d'expérience

- **Une seule question par écran.** L'utilisateur doit comprendre en moins de cinq secondes ce qui demande son attention.
- **Le travail quotidien d'abord.** Commandes, stock, produits et alertes sont accessibles en un geste.
- **Le mobile est le cas nominal.** Le gérant consulte souvent son téléphone ; le bureau est une version enrichie.
- **Aucune surprise financière.** Les montants sont datés, libellés et rattachés à une commande ou à un relevé. Un montant « estimé » est explicitement distingué d'un montant « réglé ».
- **Aucune donnée client inutile.** Un client est identifié par ce qui sert à traiter et livrer sa commande, pas par une fiche exhaustive.
- **Les états vides expliquent quoi faire.** Un écran vide n'est jamais une impasse.
- **Les erreurs sont actionnables.** Le message dit ce qui s'est passé et ce que l'utilisateur peut faire.

## 2. Structure de navigation

### 2.1 Bureau (>= 1024 px)

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ [Logo SN Market]  Organisation ▾   Boutique ▾   Recherche   Alertes  Profil │
├───────────────┬──────────────────────────────────────────────────────────────┤
│ Vue d'ensemble│                                                              │
│ Commandes     │  Titre de page + action principale                           │
│ Produits      │  ┌────────────────────────────────────────────────────────┐  │
│ Stock         │  │ Contenu principal                                      │  │
│ Clients       │  │                                                        │  │
│ Statistiques  │  └────────────────────────────────────────────────────────┘  │
│ Finances      │                                                              │
│ Règlements    │                                                              │
│ Promotions    │                                                              │
│ Vitrine       │                                                              │
│ Avis          │                                                              │
│ Équipe        │                                                              │
│ Assistance    │                                                              │
│ Notifications │                                                              │
│ Journal       │                                                              │
└───────────────┴──────────────────────────────────────────────────────────────┘
```

- Largeur de la barre latérale : `240 px`. Elle reste fixe au défilement.
- L'entrée active est signalée par un fond `--brun`, un texte blanc et, éventuellement, un liseré `--orange`.
- Les entrées non autorisées par le rôle sont masquées. Un accès direct à une route interdite affiche un écran « Accès non autorisé ».
- Le sélecteur de boutique n'apparaît que si l'organisation compte plus d'une boutique. Avec une seule boutique, son nom est affiché en texte. Tout membre actif voit toutes les boutiques de son organisation (D3) ; le sélecteur filtre l'affichage, il ne restreint pas les droits.
- La recherche globale cherche dans les commandes, produits et clients de la boutique active, selon les permissions. Elle n'est pas un moteur de recherche inter-organisations.

### 2.2 Mobile (< 1024 px)

```text
┌──────────────────────────────────────┐
│ ☰  Ma boutique ▾          Alertes  ● │
├──────────────────────────────────────┤
│                                      │
│  Titre de page                       │
│  ┌────────────────────────────────┐  │
│  │ Contenu principal              │  │
│  │                                │  │
│  └────────────────────────────────┘  │
│                                      │
├──────────────────────────────────────┤
│ Accueil  Commandes  Produits  Stock  Plus │
└──────────────────────────────────────┘
```

- Barre supérieure : menu ou titre, sélecteur de boutique, cloche d'alertes, accès au profil.
- Barre basse : cinq entrées maximum. « Plus » ouvre une feuille avec les modules secondaires.
- Les actions principales sont placées dans une barre d'action collante en bas ou dans un bouton flottant, jamais dans un menu caché.
- Les tableaux deviennent des cartes empilées. Les filtres deviennent une rangée de puces défilantes ou une feuille de filtres.

### 2.3 Routes proposées

| Route | Écran | Permission minimale |
|---|---|---|
| `#/connexion` | Connexion | Publique |
| `#/accueil` | Vue d'ensemble | `partenaire.tableau.voir` |
| `#/commandes` | Liste des commandes | `partenaire.commandes.voir` |
| `#/commandes/:id` | Détail commande | `partenaire.commandes.voir` |
| `#/produits` | Catalogue | `partenaire.catalogue.voir` |
| `#/produits/:id` | Fiche produit | `partenaire.catalogue.voir` |
| `#/stock` | Stocks | `partenaire.stock.voir` |
| `#/clients` | Clients | `partenaire.clients.voir` (D7, à valider) |
| `#/statistiques` | Statistiques | `partenaire.tableau.voir` |
| `#/finances` | Finances | `partenaire.finance.voir` |
| `#/reglements` | Règlements | `partenaire.finance.voir` |
| `#/promotions` | Promotions | `partenaire.promotions.voir` (D7, à valider) |
| `#/vitrine` | Vitrine | `partenaire.boutiques.modifier` |
| `#/avis` | Avis | `partenaire.avis.voir` |
| `#/equipe` | Équipe | `partenaire.equipe.voir` |
| `#/assistance` | Assistance | `partenaire.assistance.voir` (D7, à valider) |
| `#/notifications` | Notifications | `partenaire.notifications.voir` (D7, à valider) |
| `#/journal` | Journal | `partenaire.journal.voir` |
| `#/profil` | Profil et préférences | Session |

Les permissions marquées « D7, à valider » sont proposées dans la matrice v2 et ne doivent pas être utilisées avant validation. Les routes `#/clients`, `#/promotions`, `#/assistance` et `#/notifications` restent conditionnelles à cette validation. `#/reglements` remplace `#/reversements` : aucun flux de reversement n'existe (D8).

## 3. Écran de connexion

### Objectif

Authentifier un partenaire sans révéler si un identifiant existe.

### Contenu

- Logo SN Market et libellé « Espace partenaire ».
- Champ « Identifiant » et champ « Code PIN ».
- Bouton « Se connecter ».
- Lien « Mot de passe oublié ? » ou « Contacter l'administration » selon le flux décidé.
- Mention de sécurité discrète : « Ne partagez jamais votre code. »

### États

- Chargement : bouton désactivé avec indicateur.
- Erreur d'identifiants : message générique, pas de distinction identifiant inconnu / PIN incorrect.
- Compte désactivé : message invitant à contacter l'administration.
- Compte sans organisation active : message explicite, sans afficher de données.
- Trop de tentatives : message avec délai d'attente.

### Mobile et bureau

Carte centrée, largeur maximale `420 px`, fond crème, logo en tête. Sur mobile, la carte occupe la largeur disponible avec une marge de `16 px`.

## 4. Vue d'ensemble

### Objectif

Répondre à trois questions : que se passe-t-il, que dois-je faire, où en sont mes ventes ?

### Contenu bureau

1. **En-tête** : « Bonjour {prénom} », nom de l'organisation, date, sélecteur de boutique.
2. **Bandeau d'état** : boutique ouverte/fermée, commandes acceptées ou non, organisation active ou suspendue.
3. **Indicateurs** : chiffre d'affaires de la période, commandes, panier moyen, taux d'annulation, avec période et variation.
4. **À traiter** : commandes à accepter, à préparer, en retard, ruptures, avis sans réponse.
5. **Ventes récentes** : sept derniers jours, graphique simple et tableau accessible.
6. **Top produits** : cinq produits par chiffre d'affaires ou volume, avec stock restant.
7. **Alertes** : rupture, stock bas, fiche incomplète, commande en retard, variation anormale.

### Contenu mobile

Ordre : état de la boutique, « À traiter », indicateurs clés (deux par ligne), ventes récentes, alertes. Les graphiques sont simplifiés et accompagnés d'un résumé textuel.

### Règles

- Les indicateurs financiers ne s'affichent que si `partenaire.finance.voir` est accordé.
- Les alertes de stock ne s'affichent que si `partenaire.stock.voir` est accordé.
- Les alertes d'avis ne s'affichent que si `partenaire.avis.voir` est accordé.
- Une alerte sans action possible pour le rôle est affichée en lecture ou masquée.
- Les montants sont en FCFA, sans décimales, avec séparateur de milliers.
- La période par défaut est « 7 derniers jours » ; options : aujourd'hui, 7 jours, 30 jours, mois en cours, personnalisé si la permission et le volume le permettent.

### États

- **Nouvelle organisation sans commande** : message « Votre espace est prêt », checklist : compléter la vitrine, ajouter un produit, ouvrir la boutique, inviter l'équipe.
- **Boutique fermée** : bandeau explicite et action « Ouvrir la boutique » si `boutiques.exploiter`.
- **Organisation suspendue** : bandeau rouge, modules en lecture, actions désactivées, motif si l'administration l'a fourni.
- **Erreur de chargement** : carte d'erreur avec « Réessayer ».

## 5. Commandes

### 5.1 Liste

**Objectif :** traiter rapidement les commandes du jour.

**Contenu :**

- Filtres : statut, période, mode de livraison, recherche par numéro ou client.
- Onglets ou puces : « À accepter », « À préparer », « Prêtes », « En livraison », « Terminées », « Annulées ».
- Chaque ligne : numéro, date, client (nom et téléphone masqué selon le rôle), nombre d'articles, montant, statut, prochaine action.
- Tri par défaut : action requise d'abord, puis date décroissante.
- Pagination ou chargement progressif.

**Mobile :** cartes avec numéro, montant, statut, action principale. Le détail s'ouvre au toucher.

**Permissions :** `commandes.voir` pour la liste ; les actions n'apparaissent qu'avec `commandes.gerer`. La livraison n'apparaît qu'avec `livraison.voir`.

**Statuts :** le dashboard expose les statuts réels de la commande, notamment `prete` et `en_livraison` séparément (D6). Il ne reproduit pas la fusion opérée par `vendeur-statut`.

### 5.2 Détail d'une commande

**Contenu :**

- En-tête : numéro, date, statut, montant, mode de livraison.
- Client : nom, téléphone, adresse de livraison, instructions. Les données sont limitées à la commande.
- Articles : produit, variante, quantité, prix unitaire, sous-total, stock restant.
- Paiement : méthode, statut, référence si disponible. Aucune donnée de carte.
- Livraison : transporteur ou livreur, statut, suivi, code de confirmation masqué.
- Historique : événements horodatés et acteur.
- Actions : accepter, refuser, préparer, marquer prête, remettre au livreur, annuler. Les actions disponibles dépendent du statut et des permissions.
- Motif obligatoire pour un refus ou une annulation.
- Les remboursements sont affichés en lecture et renvoient vers l'administration ; ils ne sont jamais exécutés depuis le Partner Dashboard.

**Mobile :** sections repliables, actions dans une barre collante. La confirmation d'annulation est une feuille avec motif obligatoire.

**États :** commande introuvable ou hors périmètre → écran « Commande introuvable » sans détail ; commande déjà traitée par un autre membre → message de conflit et rechargement.

## 6. Produits et catalogue

### 6.1 Liste

- Recherche, filtre par statut, catégorie, disponibilité, stock.
- Vue tableau sur bureau, cartes sur mobile.
- Colonnes : visuel, nom, référence, prix, stock, statut, dernière modification.
- Action principale : « Ajouter un produit » si `catalogue.modifier`.
- Actions de ligne : voir, modifier, dupliquer si autorisé, activer/désactiver l'offre.

### 6.2 Fiche produit

- Identité : nom, description, catégorie, visuels.
- Offre boutique : prix, prix promotionnel, disponibilité, gestion de stock.
- Variantes : nom, référence, prix, stock, statut.
- Médias : logo ou images de la boutique ; les règles de taille et de format sont affichées avant l'envoi.
- Aperçu client : rendu de la fiche telle qu'elle apparaît dans la boutique.
- Historique des modifications si disponible.

### 6.3 Formulaire

- Sections : informations, prix, stock, variantes, médias, visibilité.
- Validation en ligne et message d'erreur sous le champ.
- Enregistrement : bouton principal « Enregistrer », action secondaire « Annuler ».
- Si le produit est publié, le message de confirmation précise l'impact visible côté client.
- Les champs non autorisés par le rôle sont en lecture seule ou masqués.
- Aucune suppression définitive sans confirmation ; préférer la désactivation de l'offre.

### 6.4 États

- Catalogue vide : « Aucun produit dans cette boutique » avec action « Ajouter un produit » ou « Importer » si le flux existe.
- Produit sans visuel : badge « Visuel manquant » et action.
- Variante en rupture : badge « Rupture ».
- Conflit de modification : message « Ce produit a été modifié par un autre membre » et bouton « Recharger ».

## 7. Stocks

### Objectif

Voir ce qui est disponible, ce qui manque et ce qui a bougé.

### Contenu

- Indicateurs : références en rupture, stocks bas, valeur du stock si disponible.
- Filtres : boutique, catégorie, statut, recherche.
- Tableau : produit, variante, stock, seuil, statut, dernière mise à jour.
- Sur mobile : cartes avec produit, variante, stock et action.
- Action « Ajuster » : ajout, retrait, correction d'inventaire, motif obligatoire.
- Historique des mouvements : date, acteur, avant, après, motif.
- Seuil d'alerte par produit ou par variante si le modèle le permet ; sinon seuil global documenté.

### Règles

- `partenaire.stock.voir` pour consulter, `partenaire.stock.gerer` pour ajuster.
- Un ajustement négatif ne peut pas rendre le stock inférieur à zéro sans confirmation explicite.
- Toute correction manuelle est journalisée.
- Les mouvements automatiques liés aux commandes sont en lecture seule.
- Le stock est unifié après inventaire (D5). Pendant la transition, l'écran lit `offres_boutique` et `product_variants` et signale la source sans afficher deux stocks contradictoires ; l'écriture se fait dans le modèle canonique.

## 8. Clients

### Objectif

Retrouver un client pour traiter une commande, sans constituer une base clients exportable.

### Contenu

- Liste : nom, téléphone masqué, nombre de commandes, dernière commande, montant total si autorisé.
- Recherche par nom ou téléphone.
- Fiche client : coordonnées utiles à la commande, commandes récentes de cette boutique, notes éventuelles.
- Aucun export et aucune vue des commandes d'une autre organisation.
- Les données sont limitées à l'organisation active. Toutes les boutiques de l'organisation sont dans la portée du membre (D3) ; le sélecteur de boutique filtre l'affichage.
- Un client ayant commandé dans plusieurs boutiques de l'organisation est visible dans cette portée. Aucune donnée d'une autre organisation n'est accessible.

### Permission

La matrice v2 propose `partenaire.clients.voir` et `partenaire.clients.modifier` (D7, à valider). La modification ne couvre que les données utiles au suivi de commande et ne permet ni export ni suppression. L'écran reste conditionnel jusqu'à validation.

## 9. Statistiques

### Contenu

- Sélecteur de période et de boutique.
- Indicateurs : chiffre d'affaires, commandes, panier moyen, taux d'annulation, taux de livraison, nouveaux clients si disponible.
- Graphiques : ventes par jour, par catégorie, top produits, répartition des statuts.
- Comparaison avec la période précédente, avec libellé explicite.
- Tableau accessible sous chaque graphique.
- Aucune statistique inter-organisations.
- Les agrégats sont calculés côté serveur ; le front ne télécharge pas toutes les commandes pour compter.

### États

- Période sans donnée : message et suggestion d'élargir la période.
- Données partielles : mention de la période couverte et du retard éventuel.
- Permission insuffisante : écran « Accès non autorisé ».

## 10. Finances et règlements

### 10.1 Finances

**Contenu :**

- Montants en attente, montants réglés, commissions, plan de la boutique à titre d'information.
- Liste des relevés de commission : période, montant brut, commission, net, statut, date, échéance.
- Détail d'un relevé : commandes concernées, commissions ligne par ligne, net.
- Téléchargement d'un justificatif uniquement si le fichier existe et si la permission le permet.
- Aucune modification de taux, de commission ou de règlement.
- Aucune grille tarifaire ni aucun gating par plan n'est affiché ou appliqué (D11).

**Règles :**

- Distinguer clairement `estimé`, `en attente`, `validé`, `réglé`, `en retard`.
- Ne pas afficher de solde comme disponible s'il n'est pas encore validé.
- Les montants sont en FCFA.
- `partenaire.finance.voir` couvre la lecture.

### 10.2 Règlements

**Principe (D8) :** les clients paient directement la boutique. Le seul flux financier est la commission due par la boutique à la plateforme, via `commissions`, `releves_commission`, `reglements_commissions` et `admin-commissions`. Aucun reversement n'existe et aucun écran de reversement n'est proposé.

**Contenu :**

- Liste des relevés : période, montant brut, commission, net, statut, échéance.
- Détail : commandes concernées, commissions ligne par ligne, net, référence de règlement si disponible.
- Action « Déclarer un paiement » avec référence de transaction, date et preuve, si `partenaire.finance.declarer_paiement` est accordée (D7, à valider).
- La déclaration crée une déclaration à vérifier ; elle ne règle jamais un relevé.
- Seul l'administration règle un relevé via `admin-commissions`.
- Chaque déclaration est journalisée et protégée contre le double envoi.

**Règles :**

- Aucune action « payer » ni « régler » côté partenaire.
- Aucune demande, validation ou exécution de reversement.
- Le partenaire ne peut pas modifier un taux, une commission, un relevé ou un règlement.
- Les statuts de déclaration sont affichés sans ambiguïté : en attente de vérification, vérifiée ou rejetée avec motif.

## 11. Promotions

### Objectif

Créer et suivre une promotion sans ambiguïté sur la période, le périmètre et le prix final.

### Contenu

- Liste : nom, type, période, produits concernés, statut, performance.
- Formulaire : nom, type (pourcentage, montant fixe, prix promotionnel), valeur, date de début, date de fin, produits ou catégories, conditions, cumul.
- Aperçu du prix final pour un produit exemple.
- Activation/désactivation.
- Historique des modifications.

### Permission

La matrice v2 propose `partenaire.promotions.voir` et `partenaire.promotions.gerer` (D7, à valider). Aucune permission `partenaire.promotions.*` n'existe dans la matrice validée. L'écran reste conditionnel jusqu'à validation et ne doit pas être rattaché par défaut à `partenaire.catalogue.modifier`.

## 12. Vitrine

### Objectif

Modifier ce que voit le client, sans toucher aux paramètres de plateforme.

### Contenu

- Identité : nom public, description, logo, bannière.
- Contact : téléphone, WhatsApp, adresse, ville, quartier.
- Horaires : horaires par jour, jours fermés, message de fermeture.
- Livraison : modes, frais par zone, délais.
- Réseaux et liens : Wave, Orange Money, autres liens autorisés.
- Aperçu mobile et bureau de la fiche publique.
- Liste blanche de champs : seuls les champs prévus sont modifiables. Les champs d'encaissement sont réservés au propriétaire et exigent un PIN.
- Les modifications sensibles sont journalisées et notifient l'administration.

### Permission

- `partenaire.boutiques.modifier` pour la vitrine de la boutique.
- `partenaire.organisation.modifier` pour l'identité de l'organisation.
- `partenaire.boutiques.exploiter` pour ouvrir/fermer et accepter les commandes.
- `partenaire.organisation.encaissement` pour les coordonnées d'encaissement, propriétaire uniquement, avec PIN.

### États

- Média en cours d'envoi : progression et possibilité d'annuler.
- Média refusé : format ou taille, message explicite.
- Aperçu indisponible : ne pas bloquer l'enregistrement des champs texte.

## 13. Avis

### Objectif

Comprendre la satisfaction client et répondre publiquement, sans modérer.

### Contenu

- Indicateurs : note moyenne, nombre d'avis, répartition par note, taux de réponse.
- Filtres : note, statut de réponse, période, produit.
- Liste : auteur (nom public ou « Client »), note, commentaire, date, commande associée si autorisée, réponse existante.
- Actions : répondre, signaler. Pas de masquer, supprimer ou modifier l'avis.
- Formulaire de réponse : texte limité, aperçu, mention « Votre réponse sera publique ».
- Signalement : motif, commentaire, confirmation.

### Règles

- `partenaire.avis.voir` pour lire.
- `partenaire.avis.repondre` pour répondre.
- `partenaire.avis.signaler` pour signaler.
- La réponse est persistée dans `evaluations` via `reponse`, `repondue_at` et `repondue_par` (D9). L'historique des réponses est journalisé. La migration est à réaliser en L6 ; l'écran ne doit pas être activé avant.
- Un avis signalé reste visible jusqu'à décision de l'administration.

## 14. Équipe

### Objectif

Gérer les accès à l'organisation et à ses boutiques.

### Contenu

- Liste des membres : nom, identifiant, rôle, boutiques de l'organisation, statut, dernière connexion.
- Création d'un compte partenaire par le propriétaire (D4).
- Modification du rôle.
- Activation/désactivation.
- Réinitialisation du PIN.
- Historique des actions d'équipe.
- Aucune attribution de boutiques par membre : tout membre actif voit toutes les boutiques de l'organisation (D3).

### Règles

- `partenaire.equipe.voir` pour consulter.
- `partenaire.equipe.gerer` pour créer, modifier, désactiver, réinitialiser. Réservée au propriétaire.
- L'administration crée l'organisation et le premier propriétaire ; le propriétaire crée ensuite les autres membres (D4).
- Un propriétaire ne peut pas se retirer lui-même le rôle propriétaire s'il est le dernier.
- Un membre ne peut pas modifier son propre rôle.
- Les actions sensibles demandent une confirmation et sont journalisées.
- Le membre est rattaché à l'organisation par `membres_organisation.compte_id -> comptes(id)` (D1). Aucun `auth_user_id` n'est ajouté à `membres_organisation` et aucune table de correspondance n'est créée.
- Les rôles sont ceux de la matrice validée : `proprietaire`, `responsable`, `acquisition`, `catalogue`, `relation`, `logistique`, `finance`, `lecture` (D2).

### Mobile

Liste de cartes, fiche membre en feuille, actions dans un menu secondaire. La création de compte est un formulaire en plusieurs étapes : identité, rôle, PIN.

## 15. Assistance

### Objectif

Ouvrir une demande et suivre sa résolution sans quitter le dashboard.

### Contenu proposé

- Liste des demandes : sujet, catégorie, priorité, statut, dernière mise à jour.
- Formulaire : catégorie, sujet, description, commande ou produit concerné, pièces jointes autorisées.
- Fil de suivi : messages, acteur, date, statut.
- Réponse à une demande.

### Permission

La matrice v2 propose `partenaire.assistance.voir` et `partenaire.assistance.creer` (D7, à valider). Aucune permission `partenaire.assistance.*` n'existe dans la matrice validée. Le stockage des demandes et des pièces jointes reste à définir avant l'activation ; l'écran reste conditionnel.

## 16. Journal

### Contenu

- Liste chronologique des actions de l'organisation : date, acteur, action, ressource, boutique.
- Filtres : période, acteur, type d'action, boutique.
- Détail : avant/après pour les champs autorisés, sans secret.
- Lecture seule : le journal est append-only, aucune modification ni suppression n'est possible.
- `organisation_id` est ajouté au journal pour rattacher chaque entrée à l'organisation active (D10), avec reprise des données existantes et index.
- `partenaire.journal.voir` uniquement.

## 17. Profil, préférences et notifications

- Nom, identifiant, rôle, organisation(s), boutiques de l'organisation.
- Changement de PIN : 6 à 8 chiffres pour les nouveaux comptes partenaires (D13). La session partenaire expire après 8 heures.
- Préférences de notifications : e-mail, push, alertes de stock, commandes, avis.
- Langue et fuseau horaire si nécessaire.
- Déconnexion.
- Aucune suppression de compte par le membre sans procédure validée.

### Notifications

- Liste des notifications de l'organisation : date, type, titre, statut de lecture, lien vers la ressource.
- Filtres : non lues, type, période.
- Marquer comme lu et tout marquer comme lu.
- Aucune suppression.
- La matrice v2 propose `partenaire.notifications.voir` et `partenaire.notifications.gerer` (D7, à valider). L'écran reste conditionnel jusqu'à validation.

## 18. Parcours clés

### 18.1 Première connexion

```text
Connexion
  → vérification du compte et des appartenances
  → choix de l'organisation si plusieurs
  → choix de la boutique si plusieurs
  → vue d'ensemble avec checklist de démarrage
```

Si aucune organisation active : écran « Votre accès est en attente d'activation » avec contact administration. Si organisation sans boutique : écran « Aucune boutique rattachée » avec contact administration.

### 18.2 Traiter une commande

```text
Accueil → alerte « 3 commandes à accepter »
  → liste filtrée
  → détail
  → accepter
  → préparer
  → marquer prête
  → remettre au livreur / attendre le retrait
```

Chaque transition demande une confirmation si elle est irréversible ou si elle annule la commande.

### 18.3 Ajuster un stock

```text
Stock → filtre « Rupture » → produit
  → Ajuster → motif → nouvelle quantité
  → confirmation → journal
```

### 18.4 Répondre à un avis

```text
Avis → filtre « Sans réponse » → avis
  → Répondre → texte → aperçu
  → Publier → réponse visible
```

### 18.5 Créer un membre

```text
Équipe → Ajouter un membre
  → identité → rôle → PIN 6 à 8 chiffres
  → confirmation → journal
```

Le premier propriétaire est créé par l'administration avec l'organisation (D4).

## 19. Microcopie et ton

- Ton direct, professionnel, sans jargon technique.
- Boutons à l'infinitif : « Enregistrer », « Accepter », « Annuler la commande », « Répondre ».
- Messages d'erreur : ce qui s'est passé, ce qui est conservé, ce qu'il faut faire.
- Exemples :
  - « Cette commande a déjà été acceptée par un autre membre. Rechargez pour voir son état. »
  - « Le stock ne peut pas être négatif. Corrigez la quantité ou choisissez un motif d'inventaire. »
  - « Votre réponse sera visible publiquement sur la boutique. »
  - « Aucun reversement n'est proposé. Vos relevés de commission restent consultables dans Règlements. »
  - « Votre déclaration de paiement a été transmise. Elle sera vérifiée par l'administration. »
- Ne pas utiliser « Erreur 500 », « undefined », « null » ou un message technique dans l'interface.

## 20. Accessibilité et robustesse

- Tous les champs ont un libellé visible et un nom accessible.
- Contraste conforme à `TOKENS.md`.
- Navigation clavier complète, focus visible, piège de focus dans les modales.
- Les tableaux ont des en-têtes, les graphiques un résumé textuel.
- Les messages d'état utilisent `aria-live`.
- Les couleurs ne sont jamais le seul indicateur d'un statut.
- Test avec zoom 200 %, texte agrandi, lecteur d'écran de base, clavier mobile.
- Test des cas extrêmes : nom de boutique long, produit sans image, montant élevé, commande à 30 lignes, client sans téléphone, avis sans commentaire, stock nul, organisation sans boutique.
- Test hors ligne : shell disponible, données métier non servies depuis un cache obsolète, message clair.

## 21. Ce qui reste à décider avant de dessiner les écrans définitifs

1. Validation de la matrice v2 (D7) : Clients, Promotions, Assistance, Notifications et déclaration de paiement.
2. Nom définitif de la table de configuration par organisation (`organisation_configuration` proposé).
3. Stockage et rétention des demandes d'assistance et de leurs pièces jointes.
4. Politique de conservation et de suppression des médias et justificatifs.
5. Assistant en langage naturel : périmètre et revue de sécurité (D12, L9).
6. Application future des plans et de leurs fonctionnalités : aucune grille ni aucun gating n'est retenu à ce stade (D11).

Les autres points sont tranchés : identité `compte_id` (D1), rôles (D2), toutes les boutiques de l'organisation (D3), création de l'organisation et du premier propriétaire par l'administration (D4), stock unifié (D5), statuts `prete` et `en_livraison` séparés (D6), aucun reversement (D8), réponse aux avis (D9), journal par organisation (D10), session partenaire 8 h et PIN 6 à 8 chiffres (D13).
