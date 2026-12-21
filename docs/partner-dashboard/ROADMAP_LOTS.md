# SN Market — Roadmap par lots du Partner Dashboard

Statut : **proposition de séquencement**. Aucune date d'engagement n'est fixée avant validation de la matrice v2 et des derniers points de configuration. Les charges sont relatives (S, M, L, XL), pas des estimations calendaires.

## 1. Principes de séquencement

- Le périmètre est complet : les lots L2 à L10 décrivent un ordre de livraison, pas une réduction de périmètre. Aucun module n'est désactivé ou reporté pour cette raison.
- L2 correspond au Lot 1 (étapes 0–7 du prompt initial). Les étapes 0–2 sont livrées : socle multi-boutiques, matrice de 22 permissions `partenaire.*`, tests et verrouillage des frontières. Les étapes 3–7 restent à réaliser.
- Les lots ci-dessous ne refont ni le socle multi-boutiques, ni la matrice existante, ni le verrouillage des frontières.
- Chaque lot est une tranche verticale testable : schéma, service, API, écran, tests, journal.
- Chaque lot est livrable derrière la configuration d'activation par organisation, sans casser `vendeur.html`.
- Un lot ne démarre que si ses décisions bloquantes sont tranchées.
- Aucun module sans permission validée n'est développé. La matrice v2 (D7) doit être validée avant les lots qui en dépendent.
- Aucun flux de reversement n'est développé (D8). Les clients paient directement la boutique ; le seul flux financier est la commission due par la boutique à la plateforme.
- La priorité est le travail quotidien du partenaire : commandes, stock, produits, puis pilotage et relation client.

## 2. Vue d'ensemble

| Lot | Nom | Priorité | Charge | Dépend de | Résultat attendu |
|---|---|---|---|---|---|
| L2 | Socle et accès partenaire | P0 | L | D1–D4, D10, D13 | Un partenaire peut se connecter, voir son organisation et ses boutiques. |
| L3 | Pilotage et lecture | P0 | L | L2, D7 | Vue d'ensemble, commandes, produits, stock, clients, statistiques, finances et règlements en lecture. |
| L4 | Catalogue et stock | P0 | XL | L3, D5 | Le partenaire gère offres, variantes, médias et stocks. |
| L5 | Commandes et livraison | P0 | L | L3, D6 | Le partenaire traite les commandes et les livraisons boutique. |
| L6 | Relation client, vitrine, promotions et avis | P1 | M | L3, D7, D9 | Le partenaire gère les clients autorisés, personnalise sa vitrine, ses promotions et répond aux avis. |
| L7 | Finances et règlements | P1 | M | L3, D7, D8 | Finances et règlements en lecture, déclaration de paiement ; aucun reversement. |
| L8 | Équipe, assistance, notifications, paramètres et admin | P1 | L | L2, D4, D7, D10 | Équipe gérée, administration outillée, support, alertes et paramètres. |
| L9 | Alertes avancées et assistant | P2 | M | L3, L8, D12 | Alertes par règles puis assistant encadré. |
| L10 | Bascule et stabilisation | P1 | M | L2–L8 | `vendeur.html` redirigé après parité, supervision en place. |

## 3. Première tranche livrable

La première tranche peut être atteinte avec **L2 + L3 + L4 + L5**, complétée par la lecture des clients, des avis, des finances et des règlements lorsque la matrice v2 est validée. Elle permet déjà :

- connexion partenaire ;
- sélection d'organisation et de boutique ;
- vue d'ensemble ;
- traitement des commandes ;
- gestion du catalogue et du stock ;
- consultation des statistiques de base ;
- consultation des finances et règlements sans action de règlement.

Les modules suivants restent dans le périmètre complet et sont livrés dans les lots suivants : promotions, vitrine, réponse aux avis, équipe, assistance, notifications, journal complet, paramètres, alertes avancées, assistant et bascule de `vendeur.html`.

## 4. Détail des lots

### L2 — Socle et accès partenaire

**Objectif :** rendre le Partner Dashboard accessible sans ouvrir de brèche.

**Contenu :**

- Décisions : identité `compte_id -> comptes(id)`, rôles `membres_organisation`, multi-boutiques, portée organisation (D3).
- Migrations : `membres_organisation.compte_id`, contrainte des 8 rôles, `journal.organisation_id` avec reprise et index, `validate-schema.py`.
- `_shared/scope.ts` : résolution de l'organisation active, des boutiques de l'organisation (`boutiquesAutorisees`) et de la boutique active.
- `_shared/permissions.ts` : matrice partenaire et contrôle dédié, sans modification des 22 permissions existantes.
- `partenaire-auth` : connexion, profil, appartenances, déconnexion, session 8 h.
- `admin-organisations` et `admin-partenaires` : création, désactivation, rôles, rattachement des boutiques, premier propriétaire.
- Écran de connexion et sélecteur d'organisation/boutique.
- Configuration d'activation par organisation, lue côté serveur, sans redéploiement.
- Journalisation des actions de portée organisation.

**Tests :**

- Connexion, PIN, compte désactivé, compte sans organisation, organisation sans boutique.
- Refus croisé des jetons : un jeton partenaire n'appelle aucune fonction `vendeur-*`.
- Isolation entre deux organisations.
- Révocation immédiate.
- Migration sur base vide et copie du schéma.
- Contrôle de la configuration d'activation côté serveur.

**Critères de sortie :**

- Un partenaire de test se connecte et ne voit que son organisation.
- Aucun jeton partenaire n'est accepté par une fonction non partenaire.
- Les tests existants restent verts.
- Les décisions D1 à D4, D10 et D13 sont appliquées.
- Aucun emoji, aucun secret exposé.

**Risque principal :** l'identité et la portée. Ne pas démarrer sans décision écrite.

### L3 — Pilotage et lecture

**Objectif :** donner une vision fiable de l'activité, sans écriture métier.

**Contenu :**

- `partenaire-organisation` : lecture de l'organisation, des boutiques et de la configuration.
- `partenaire-commandes` : liste et détail en lecture.
- `partenaire-catalogue` : lecture des produits, offres et variantes.
- `partenaire-stock` : lecture des stocks et seuils.
- `partenaire-clients` : lecture des clients rattachés aux commandes, sans export, sous réserve de la permission v2 validée.
- `partenaire-statistiques` : agrégats.
- `partenaire-finances` : lecture des commissions et relevés ; aucun règlement.
- `partenaire-avis` : lecture.
- `partenaire-journal` : lecture.
- Écrans : vue d'ensemble, commandes, produits, stock, clients, statistiques, finances, règlements, avis, journal.
- Alertes par règles simples : rupture, commande en retard, avis sans réponse.
- Pagination, filtres, états vides, accessibilité de base.

**Tests :**

- Portée sur chaque lecture.
- Agrégats filtrés par organisation et boutique.
- Pagination et cas extrêmes.
- Aucune donnée inter-organisations.
- Absence d'action d'écriture ou de règlement.

**Critères de sortie :**

- Tous les écrans de lecture fonctionnent sur mobile et bureau.
- Aucune donnée inter-organisations.
- Les montants et statuts sont libellés sans ambiguïté.
- Les écrans Finances et Règlements distinguent `estimé`, `en attente`, `validé`, `réglé` et `en retard`.

**Risque principal :** performance des agrégats. Prévoir index et limites.

### L4 — Catalogue et stock

**Objectif :** permettre la mise à jour du catalogue et du stock.

**Contenu :**

- Extraction des règles catalogue et stock dans `_shared/services`.
- `partenaire-catalogue` : création, modification, médias, variantes, disponibilité.
- `partenaire-stock` : ajustements, motifs, mouvements, seuils.
- Écrans produits, fiche produit, formulaire, stock.
- Journalisation des modifications.
- Gestion des conflits de modification.
- Respect de D5 : lecture des deux modèles en transition, écriture dans le modèle canonique.

**Tests :**

- Création et modification d'offre.
- Variantes et stock par variante.
- Stock négatif refusé ou confirmé selon la règle.
- Médias : type, taille, chemin.
- Conflit de modification.
- Non-régression `vendeur-catalogue`, `vendeur-stock`, `vendeur-produit-variantes`.

**Critères de sortie :**

- Le partenaire gère son catalogue sans passer par l'administration.
- Le stock affiché distingue offre et variante.
- Toute modification est journalisée.

**Risque principal :** A9, deux modèles de stock. La règle doit être unifiée ou explicitement affichée.

### L5 — Commandes et livraison

**Objectif :** traiter les commandes du quotidien.

**Contenu :**

- Extraction des règles commandes.
- `partenaire-commandes` : accepter, refuser, préparer, prête, remettre au livreur, annuler.
- `partenaire-livraison` : missions de livraison boutique.
- Écrans liste et détail, actions, motifs, historique.
- Idempotence et contrôle de transition.
- Notifications internes sur nouvelle commande.
- Respect de D6 : `prete` et `en_livraison` exposés séparément.

**Tests :**

- Chaque transition et ses conditions.
- Double clic, conflit, commande déjà traitée.
- Annulation et motif.
- Livraison boutique uniquement.
- Non-régression `vendeur-commandes`, `vendeur-statut`.

**Critères de sortie :**

- Une commande peut être traitée de bout en bout depuis le dashboard.
- Les remboursements restent côté plateforme.
- Les statuts réels sont affichés, sans fusion `prete`/`en_livraison`.

**Risque principal :** A10, fusion des statuts. Ne pas masquer la distinction.

### L6 — Relation client, vitrine, promotions et avis

**Objectif :** compléter la relation client et la présence en ligne.

**Contenu :**

- `partenaire-clients` : modification des informations de contact autorisées et note interne, avec `partenaire.clients.modifier` de la matrice v2.
- `partenaire-vitrine` : logo, bannières, description, horaires, contacts, réseaux, modes de livraison.
- `partenaire-promotions` : promotions, codes, périodes, produits concernés, avec `partenaire.promotions.*` de la matrice v2.
- `partenaire-avis` : réponse et signalement, après migration D9 (`reponse`, `repondue_at`, `repondu_par`).
- Aperçu public.
- Liste blanche de champs.
- Journalisation et notification admin pour les changements sensibles.

**Tests :**

- Portée des médias.
- Champs autorisés/interdits.
- Réponse publique, signalement.
- Aperçu.
- Permissions `boutiques.modifier`, `organisation.modifier`, `avis.repondre`, `avis.signaler`, `clients.modifier`, `promotions.voir`, `promotions.gerer`.
- Isolation entre organisations.

**Critères de sortie :**

- La vitrine est modifiable sans exposer les champs d'encaissement.
- Les avis peuvent être répondus ou signalés.
- Les clients ne sont modifiables que dans les champs autorisés, sans export.
- Les promotions fonctionnent avec les permissions validées de la matrice v2.

**Risque principal :** périmètre des données clients et des promotions. Ne pas exposer plus que le nécessaire.

### L7 — Finances et règlements

**Objectif :** donner de la visibilité financière et permettre une déclaration de paiement contrôlée, sans risque comptable.

**Contenu :**

- Finances en lecture : commissions, relevés, net, statut, justificatifs.
- Écran Règlements sur `#/reglements`, remplaçant l'écran « Reversements ».
- Statuts `estimé`, `en attente`, `validé`, `réglé`, `en retard`, échéances et détail ligne par ligne.
- Déclaration de paiement partenaire avec référence de transaction, date et preuve, sous la permission `partenaire.finance.declarer_paiement`.
- La déclaration crée une demande à vérifier ; elle ne règle jamais un relevé.
- Seule `admin-commissions` règle un relevé ; journalisation de chaque déclaration.
- Idempotence et séparation des rôles.
- Export ou téléchargement contrôlé, sans donnée d'une autre organisation.
- Aucun flux, aucune permission et aucun flag de reversement.

**Tests :**

- Contrôle des montants et des statuts.
- Aucune action de règlement pour le partenaire.
- Aucun accès aux données d'une autre organisation.
- Déclaration : référence obligatoire, date, preuve, double soumission, idempotence.
- Une déclaration ne modifie pas le statut d'un relevé.
- Seul l'admin règle via `admin-commissions`.
- Non-régression de `admin-commissions`.

**Critères de sortie :**

- Les montants affichés sont traçables jusqu'aux commandes.
- Les écrans distinguent `estimé`, `en attente`, `validé`, `réglé` et `en retard`.
- La déclaration de paiement est tracée et vérifiable par l'administration.
- Aucun flux de reversement n'existe.

**Risque principal :** confusion entre règlement de commission et reversement. Le vocabulaire et les statuts doivent être sans ambiguïté.

### L8 — Équipe, assistance, notifications, paramètres et admin

**Objectif :** rendre le dashboard exploitable par une équipe et par l'administration.

**Contenu :**

- `partenaire-equipe` : membres, rôles, activation, PIN, invitations (aucune affectation de boutiques par membre, D3).
- `admin-organisations` : liste, rattachement de boutiques, comptes, suspension, journal.
- `admin-partenaires` : supervision des comptes partenaires sans passer par `admin-comptes`.
- `partenaire-assistance` : demandes et suivi, avec `partenaire.assistance.*` de la matrice v2.
- `partenaire-notifications` : préférences, alertes, accusés de lecture, avec `partenaire.notifications.*` de la matrice v2.
- `partenaire-organisation` : paramètres de l'organisation, configuration des modules, journal complet.
- Écran admin « Organisations & partenaires ».
- Journalisation des actions d'équipe, de paramètres et de configuration.

**Tests :**

- `equipe.gerer` réservée au propriétaire.
- Un membre ne peut pas s'auto-promouvoir.
- Dernier propriétaire protégé.
- Suspension d'organisation : accès perdu immédiatement.
- Journal complet.
- Non-régression `admin-comptes`.
- Activation/désactivation d'un module par organisation, sans redéploiement.
- Isolation des notifications et de l'assistance entre organisations.

**Critères de sortie :**

- Une organisation gère son équipe.
- L'administration gère les organisations et les comptes partenaires sans contourner `admin-comptes`.
- Les notifications fonctionnent sans devenir l'unique canal d'une alerte critique.
- Les paramètres et la configuration sont journalisés.

**Risque principal :** création de comptes partenaires et mapping d'identité. À cadrer avec L2.

### L9 — Alertes avancées et assistant

**Objectif :** aider le partenaire à prioriser, sans risque de données ni de chiffres inventés.

**Phase 1 — alertes par règles :**

- Rupture, stock bas, fiche incomplète, prix incohérent, commande en retard, variation hebdomadaire.
- Règles serveur, sans modèle de langage.
- Alertes filtrées par permission.
- Source et période affichées.
- Aucune donnée personnelle inutile.

**Phase 2 — assistant en langage naturel :**

- Agrégats de l'organisation active, toutes boutiques comprises (D3).
- Aucune donnée personnelle.
- Fonctions d'agrégat contrôlées.
- Aucune action d'écriture.
- Source de chaque chiffre.
- Protection contre l'injection de prompt.
- Aucun gating par plan sans décision ultérieure (D11).
- Revue de sécurité préalable obligatoire (D12).

**Tests :**

- Aucune fuite inter-organisations.
- Aucune donnée client dans les requêtes.
- Chiffres conformes aux agrégats.
- Requêtes hostiles.
- Limites de taux.
- Refus des actions d'écriture.

**Critères de sortie :**

- L'assistant ne répond que sur des agrégats autorisés.
- Chaque chiffre est traçable.
- Aucune action n'est exécutée par l'assistant.
- La revue de sécurité est validée avant mise en service.

**Risque principal :** divulgation ou hallucination. La phase 2 est conditionnée à la revue de sécurité.

### L10 — Bascule et stabilisation

**Objectif :** retirer progressivement `vendeur.html` sans régression.

**Contenu :**

- Recette de parité fonctionnelle.
- Formation et communication.
- Activation par organisation via la configuration serveur.
- Redirection `vendeur.html` vers `partenaire.html` après décision.
- Supervision : erreurs, latence, journal, alertes.
- Plan de retour arrière.
- Nettoyage progressif des fonctions vendeur, sans suppression brutale.

**Tests :**

- Parcours vendeur actuel comparé au parcours partenaire.
- Aucun parcours bloqué.
- Retour arrière testé.
- Monitoring actif.
- Aucun jeton partenaire accepté par les anciennes fonctions.

**Critères de sortie :**

- Les boutiques pilotes utilisent le Partner Dashboard.
- `vendeur.html` redirige ou reste disponible selon la décision.
- Aucune régression de commande, stock ou paiement.

**Risque principal :** régression pour les boutiques actuelles. Maintenir la coexistence le temps nécessaire.

## 5. Chemin critique

```text
D1–D4, D10, D13
  → L2 Socle et accès
  → L3 Lecture
  → L4 Catalogue et stock
  → L5 Commandes et livraison
  → première tranche livrable

L3 + D7 → L6 Relation client, vitrine, promotions et avis
L3 + D7 + D8 → L7 Finances et règlements
L2 + D4 + D7 + D10 → L8 Équipe, assistance, notifications, paramètres et admin
L3 + L8 + D12 → L9 Alertes avancées et assistant
L2–L8 → L10 Bascule
```

La validation de la matrice v2 (D7) conditionne L3 pour les lectures clients, L6, L7 et L8. Les autres décisions sont déjà tranchées.

## 6. Définition de « terminé »

Un lot est terminé lorsque :

- le code est revu et les tests nouveaux et existants sont verts ;
- les tests d'isolation et de permission sont verts ;
- le bundling `esbuild` est vert ;
- `validate-schema.py` est vert si le schéma change ;
- la documentation d'exploitation est à jour ;
- la configuration d'activation par organisation permet de désactiver la fonctionnalité sans redéploiement ;
- aucun secret n'est exposé ;
- l'accessibilité de base est vérifiée ;
- le journal et les erreurs sont exploitables ;
- le plan de retour arrière est écrit ;
- l'utilisateur a donné son accord pour le déploiement.

## 7. Risques de planning

| Risque | Effet | Mitigation |
|---|---|---|
| Matrice v2 non validée | Bloque L3 (clients), L6, L7 et L8 | Proposer la matrice v2 et obtenir une validation écrite. |
| Modèle de stock non unifié | Bloque L4 | Décision D5, lecture des deux modèles en transition. |
| Statuts de commande ambigus | Bloque L5 | Décision D6, tests de transition. |
| Confusion règlement / reversement | Bloque L7 | D8 : aucun reversement ; écran Règlements ; déclaration non réglante. |
| Permissions manquantes | Bloque L6 et L8 | Valider la matrice v2 avant les écrans. |
| Extraction des services vendeur | Risque de régression | Tests de non-régression, lots progressifs. |
| Multi-boutiques | Complexifie L2 et L3 | Résolution serveur de la portée, tests d'isolation. |
| Charge de l'administration | Retarde L8 | Prioriser la création de comptes et la suspension. |
| Performance mobile | Dégrade l'adoption | Agrégats serveur, pagination, tests sur appareils réels. |
| Configuration non maîtrisée | Risque d'activation involontaire | Table par organisation, lecture serveur, journal des changements. |

## 8. Indicateurs de succès

- Nombre d'organisations actives sur le dashboard.
- Temps moyen de traitement d'une commande.
- Taux de commandes traitées sans passer par l'administration.
- Taux de rupture signalée et corrigée.
- Taux de réponse aux avis.
- Nombre d'incidents de sécurité et d'accès inter-organisations : cible zéro.
- Taux d'erreur des Edge Functions.
- Satisfaction des boutiques pilotes.

## 9. Prochaines étapes immédiates

1. Valider les livrables documentaires.
2. Valider la matrice v2 (D7) et les suffixes de permissions.
3. Arrêter le nom et les clés de la table de configuration par organisation.
4. Planifier L2 et obtenir l'autorisation explicite de coder.
5. Ne rien déployer sans accord écrit.
