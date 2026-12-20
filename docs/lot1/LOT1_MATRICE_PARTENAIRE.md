# Lot 1 — Étape 1 : matrice des permissions partenaire

Statut : **en attente de validation**. Aucun code n'est modifié à cette étape.

## 1. Extraction de l'existant

Source : `supabase/functions/_shared/permissions.ts`.

- **8 rôles** : `proprietaire`, `responsable`, `acquisition`, `catalogue`, `relation`, `logistique`, `finance`, `lecture`.
- **28 permissions** existantes, toutes côté staff/admin.
- **4 permissions réservées au propriétaire** (`RESERVEES_PROPRIETAIRE`) : `equipe.gerer`, `commissions.taux`, `boutiques.supprimer`, `boutiques.forcer`.
- **6 permissions non accordables** (`NON_ACCORDABLES`) : les 4 réservées + `livreurs.valider`, `livreurs.documents`.
- Le repli actuel `roleEquipe()` vers `proprietaire` quand `equipe_role` est nul ou inconnu est un défaut à corriger à l'étape 2 ; il ne doit jamais s'appliquer à un partenaire.

Répartition staff actuelle (pour référence) :

| Rôle | Nb permissions |
|---|---:|
| `proprietaire` | 28 |
| `responsable` | 22 |
| `acquisition` | 7 |
| `catalogue` | 6 |
| `relation` | 7 |
| `logistique` | 8 |
| `finance` | 6 |
| `lecture` | 8 |

## 2. Principes de la matrice partenaire

- Nouveau namespace `partenaire.*`, distinct des 28 permissions staff : aucun jeton partenaire ne doit satisfaire une permission staff.
- Refus par défaut : toute permission absente de la matrice est refusée.
- Portée obligatoire : toute requête partenaire est limitée à l'organisation du jeton et aux boutiques autorisées de cette organisation.
- Aucun accès partenaire aux données d'une autre organisation, à `partenaires.commission_pct`, aux notes internes, aux paramètres plateforme, au contenu du site, aux comptes vendeurs ou aux livreurs de la plateforme.
- Pas de création, suppression, publication, archivage ou forçage de boutique partenaire à ce stade : le multi-boutiques n'est pas décidé.
- Pas de droit temporaire (`demandes_acces`) pour les partenaires : la matrice est portée uniquement par le rôle du membre.
- Les champs d'encaissement d'une boutique (`wave_link`, `om_numero`) ne relèvent pas de `partenaire.boutiques.modifier` ; ils sont réservés à `partenaire.organisation.modifier` (propriétaire).

## 3. Catalogue proposé des permissions `partenaire.*`

| Permission | Libellé | Remarque |
|---|---|---|
| `partenaire.tableau.voir` | Voir le tableau de bord partenaire | Alertes et synthèse limitées à l'organisation |
| `partenaire.organisation.voir` | Voir le profil de l'organisation | Données de contact et statut |
| `partenaire.organisation.modifier` | Modifier le profil et les coordonnées d'encaissement de l'organisation | Réservée au propriétaire |
| `partenaire.boutiques.voir` | Voir les boutiques autorisées | Liste filtrée par la portée du membre |
| `partenaire.boutiques.modifier` | Modifier les informations, visuels, horaires et règles de livraison d'une boutique | Hors coordonnées d'encaissement |
| `partenaire.boutiques.exploiter` | Ouvrir/fermer une boutique et accepter ou refuser les commandes | Exploitation quotidienne |
| `partenaire.catalogue.voir` | Voir le catalogue de la boutique | Produits, offres et variantes |
| `partenaire.catalogue.modifier` | Modifier le catalogue de la boutique | Produits privés et offres de la boutique |
| `partenaire.stock.voir` | Voir le stock et les mouvements | |
| `partenaire.stock.gerer` | Ajuster le stock et enregistrer un mouvement | |
| `partenaire.commandes.voir` | Voir les commandes de la boutique | |
| `partenaire.commandes.gerer` | Traiter les commandes (accepter, préparer, remettre au livreur, annuler) | Les remboursements restent un flux plateforme |
| `partenaire.livraison.voir` | Voir les missions de livraison de la boutique | |
| `partenaire.livraison.gerer` | Gérer les missions de livraison de la boutique | Livraison boutique uniquement |
| `partenaire.avis.voir` | Voir les avis concernant la boutique | Pas de modération partenaire |
| `partenaire.finance.voir` | Voir les commissions, relevés et abonnement de la boutique | Sans `partenaires.commission_pct` ni notes internes |
| `partenaire.equipe.voir` | Voir les membres de l'organisation | |
| `partenaire.equipe.gerer` | Gérer les membres, rôles, activation et PIN | Réservée au propriétaire |
| `partenaire.journal.voir` | Voir le journal d'activité de l'organisation | Limité aux ressources de l'organisation |

## 4. Matrice rôle × permission

`X` = accordée, `—` = refusée.

| Permission | `proprietaire` | `responsable` | `acquisition` | `catalogue` | `relation` | `logistique` | `finance` | `lecture` |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| `partenaire.tableau.voir` | X | X | X | X | X | X | X | X |
| `partenaire.organisation.voir` | X | X | X | X | X | X | X | X |
| `partenaire.organisation.modifier` | X | — | — | — | — | — | — | — |
| `partenaire.boutiques.voir` | X | X | X | X | X | X | X | X |
| `partenaire.boutiques.modifier` | X | X | X | — | — | — | — | — |
| `partenaire.boutiques.exploiter` | X | X | — | — | X | X | — | — |
| `partenaire.catalogue.voir` | X | X | X | X | X | X | — | X |
| `partenaire.catalogue.modifier` | X | X | — | X | — | — | — | — |
| `partenaire.stock.voir` | X | X | — | X | X | X | — | X |
| `partenaire.stock.gerer` | X | X | — | X | — | — | — | — |
| `partenaire.commandes.voir` | X | X | — | — | X | X | X | X |
| `partenaire.commandes.gerer` | X | X | — | — | X | X | — | — |
| `partenaire.livraison.voir` | X | X | — | — | X | X | — | X |
| `partenaire.livraison.gerer` | X | X | — | — | — | X | — | — |
| `partenaire.avis.voir` | X | X | — | X | X | — | — | X |
| `partenaire.finance.voir` | X | X | — | — | — | — | X | X |
| `partenaire.equipe.voir` | X | X | — | — | — | — | — | X |
| `partenaire.equipe.gerer` | X | — | — | — | — | — | — | — |
| `partenaire.journal.voir` | X | X | — | — | — | — | — | — |
| **Total** | **19** | **17** | **5** | **8** | **10** | **10** | **5** | **10** |

## 5. Permissions réservées / non accordables

- Réservées au `proprietaire` partenaire : `partenaire.equipe.gerer`, `partenaire.organisation.modifier`.
- Aucune permission partenaire n'est accordable temporairement.
- Les permissions staff restent interdites aux jetons partenaires, y compris `finance.voir`, `commandes.gerer`, `equipe.gerer` et `catalogue.modifier`.

## 6. Points soumis à validation

1. Le rôle `acquisition` est un rôle staff orienté acquisition de partenaires ; côté partenaire, sa matrice est volontairement minimale (visibilité et modification des informations de boutique, sans création de boutique). Faut-il le conserver, le renommer ou l'exclure de l'espace partenaire ?
2. `partenaire.organisation.modifier` est réservée au propriétaire, y compris pour les coordonnées d'encaissement. Confirmez-vous cette restriction ?
3. `partenaire.stock.gerer` est accordée à `catalogue` et `responsable` ; `logistique` et `relation` n'ont que `partenaire.stock.voir`. Confirmez-vous ce partage ?
4. `partenaire.finance.voir` ne donne aucun droit de règlement ni de reversement ; le flux de reversement partenaire reste hors périmètre.
5. `partenaire.avis.voir` ne donne aucun droit de modération : la modération reste côté plateforme.
