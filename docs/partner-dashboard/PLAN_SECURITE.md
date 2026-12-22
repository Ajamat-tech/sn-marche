# SN Market — Plan de sécurité du Partner Dashboard

Statut : **plan documentaire**. Aucun contrôle n'est implémenté par ce document. Les constats de l'audit sont rappelés pour cadrer les travaux.

## 1. Objectifs

- Garantir qu'un partenaire ne voit et ne modifie que les données de son organisation et des boutiques de celle-ci.
- Garantir qu'un jeton partenaire ne peut jamais déclencher une action staff, admin, vendeur ou livreur.
- Protéger les données personnelles des clients et les données financières.
- Tracer les actions sensibles et permettre leur revue.
- Empêcher qu'une fonctionnalité du dashboard devienne un contournement de l'administration ou de la plateforme.
- Préparer un assistant IA qui ne divulgue aucune donnée et n'invente aucun chiffre.

## 2. Périmètre

### 2.1 Dans le périmètre

- Authentification et session partenaire.
- Autorisation par rôle et par portée.
- API `partenaire-*` et administration des partenaires.
- Base de données, migrations, RLS et journal.
- Interface `partenaire.html`.
- Médias et pièces jointes.
- Finances, relevés et règlements.
- Avis et réponses.
- Assistant IA en phase 2.

### 2.2 Hors périmètre

- Sécurité de l'infrastructure Supabase elle-même.
- Sécurité des fournisseurs de paiement.
- Sécurité des appareils personnels des partenaires.
- Refonte complète de l'authentification staff, admin, vendeur et livreur.
- Correction des constats de l'audit qui ne concernent pas le Partner Dashboard, sauf dépendance directe.

## 3. Actifs et classification des données

| Niveau | Données | Exemples | Protection |
|---|---|---|---|
| Critique | Secrets, jetons, clés, PIN | `TOKEN_SECRET`, clé de service, PIN hashé | Jamais exposés, jamais journalisés, accès serveur uniquement. |
| Très sensible | Données financières et bancaires | Relevés, commissions, coordonnées d'encaissement, références de paiement | Permission finance, journal, minimisation, pas d'export non contrôlé. |
| Sensible | Données personnelles clients | Nom, téléphone, adresse, historique de commande | Finalité limitée à la commande, accès par organisation, pas d'export. |
| Interne | Données commerciales | Prix, stocks, marges, performances | Accès selon rôle, pas d'accès inter-organisations. |
| Public | Vitrine | Nom, description, horaires, photos | Destiné à la publication, validation de contenu. |

## 4. Modèle de menaces

| Menace | Scénario | Impact | Contrôle |
|---|---|---|---|
| Accès inter-organisations | Un partenaire modifie un `boutique_id` ou un `commande_id` dans la requête. | Critique | Résolution serveur de la portée, contrôle de chaîne de rattachement, tests d'IDOR. |
| Élévation de privilèges | Un jeton `partner` est accepté par une fonction `admin-*` ou `vendeur-*`. | Critique | `verifyActeur` avec rôles explicites, tests de refus croisés, pas de jeton partagé. |
| Contournement de permission | Un membre `lecture` appelle directement une action `gerer`. | Élevé | Contrôle serveur de la permission, pas seulement masquage UI. |
| Fuite de données clients | Export massif ou accès à des commandes hors organisation. | Élevé | Minimisation, pagination, pas d'export, filtrage par commande et par organisation. |
| Compromission de compte | PIN faible, partagé ou deviné. | Élevé | Limitation des tentatives, PIN 6–8 chiffres pour les nouveaux comptes (D13), révocation, journal. |
| Vol de jeton | XSS ou accès physique à la session. | Élevé | `sessionStorage`, échappement, expiration, déconnexion, pas de jeton dans l'URL. |
| Rejeu de requête | Double clic sur une action financière ou de commande. | Moyen | Idempotence, confirmation, contrôle de transition, journal. |
| Falsification de média | Upload d'un fichier dangereux ou d'un chemin hors périmètre. | Moyen | Validation MIME/taille, chemin imposé, contrôle d'accès, pas d'exécution. |
| Injection dans l'IA | Un texte client ou produit tente de détourner l'assistant. | Moyen | Périmètre d'agrégats, pas d'outils d'action, filtrage des entrées, sortie contrôlée. |
| Déni de service | Requêtes massives ou agrégats coûteux. | Moyen | Pagination, limites serveur, rate limiting, index, timeouts. |
| Journal falsifié | Un partenaire modifie ou supprime une trace. | Élevé | Journal append-only, accès en écriture réservé au serveur, pas d'API de modification. |

## 5. Authentification et session

### 5.1 Existant

- Jeton signé HMAC-SHA256, durée par défaut 12 heures (`signActeur`). La session partenaire est limitée à 8 heures (D13).
- PIN haché avec PBKDF2-SHA256, 100 000 itérations. PIN de 6 à 8 chiffres pour les nouveaux comptes partenaires (D13) ; la politique existante est conservée pour staff, admin, vendeur et livreur.
- `verifyActeur` vérifie la signature, l'expiration, le rôle autorisé et l'état actif du compte.
- `comptes` contient `actif`, `derniere_connexion`, `role`, `auth_user_id`, `boutique_id`. `comptes.auth_user_id` existe mais n'est pas utilisé pour l'identité partenaire : le rattachement passe par `membres_organisation.compte_id -> comptes(id)` (D1).
- `sessionStorage` est utilisé par `admin.html`, `vendeur.html` et `livreur.html` pour le jeton.
- Table `login_attempts` présente pour la limitation des tentatives.
- `ALLOWED_ORIGIN` est obligatoire en production ; sans lui, aucune origine navigateur n'est autorisée.
- Les réponses JSON sont en `Cache-Control: no-store`.

### 5.2 Règles pour le partenaire

1. **Jeton distinct.** Le jeton partenaire est émis par un flux partenaire, avec `role: "partner"`. Il n'est jamais émis par `vendeur-login`.
2. **Durée.** 8 heures pour les partenaires (D13). Ne pas dépasser 12 heures.
3. **Stockage.** `sessionStorage` uniquement. Pas de `localStorage`, pas de cookie non `HttpOnly`, pas de jeton dans l'URL.
4. **Révocation.** La désactivation du compte ou le retrait de l'organisation invalide l'accès immédiatement, même si le jeton n'est pas expiré. `verifyActeur` vérifie déjà le compte ; `scope.ts` doit vérifier l'appartenance active à chaque requête.
5. **Connexion.** Message générique en cas d'échec. Limitation par identifiant et par IP. Verrouillage temporaire après un nombre défini de tentatives.
6. **PIN.** 6 à 8 chiffres pour les nouveaux comptes partenaires (D13). Le PIN ne doit jamais être affiché, journalisé ou renvoyé par l'API.
7. **Première connexion.** Si un PIN temporaire est créé par l'administration (premier propriétaire) ou par le propriétaire (autres membres) (D4), forcer son changement à la première connexion.
8. **Déconnexion.** Supprimer le jeton, vider l'état en mémoire et revenir à l'écran de connexion.
9. **Sessions multiples.** En cas de changement de rôle ou de retrait d'organisation, invalider les sessions concernées. Un mécanisme de version de session peut être ajouté si nécessaire.
10. **Pas de « mot de passe oublié » automatique** tant que le canal de récupération n'est pas validé. Le partenaire contacte l'administration.

### 5.3 Points à vérifier

- `TOKEN_SECRET` et la clé de service ne sont jamais exposés dans le front, les journaux ou les réponses.
- `ALLOWED_ORIGIN` est défini en production.
- Aucune fonction n'accepte un jeton sans vérifier le rôle et l'état actif.
- Le compte `partner` ne peut pas utiliser `ACTEUR_ROOT` ni `ACTEUR_HERITE`.

## 6. Autorisation et isolation multi-tenant

### 6.1 Principe

L'autorisation est vérifiée en deux temps :

1. **Permission** : le rôle du membre possède la permission `partenaire.*` requise.
2. **Portée** : la ressource appartient à l'organisation active. Tout membre actif voit toutes les boutiques de son organisation (D3) ; le sélecteur de boutique filtre l'affichage, il ne restreint pas les droits.

Une permission sans portée ne donne rien. Une portée sans permission ne donne rien.

### 6.2 Résolution de portée

- Le jeton identifie le compte, pas l'organisation.
- Le serveur lit les appartenances actives dans `membres_organisation`.
- Le serveur vérifie que l'organisation est active et que la boutique appartient à l'organisation.
- Pour une ressource fille, le serveur remonte la chaîne : `sous_commande → commande`, `évaluation → boutique`, `commission → sous_commande → boutique`, etc.
- Un identifiant fourni par le client est une demande. S'il est hors portée, la réponse est `404` ou `403` selon la convention, sans divulguer l'existence de la ressource.
- Les listes sont filtrées par portée avant pagination.

### 6.3 Règles par module

| Module | Contrôle de portée |
|---|---|
| Organisation | `membres_organisation.organisation_id = organisation active` et `actif = true`. |
| Boutique | `boutique.organisation_id = organisation active` (toutes les boutiques de l'organisation, D3). |
| Produit / offre | `offre.boutique_id` appartient à l'organisation active, ou produit privé d'une de ses boutiques. |
| Variante | `variante.boutique_id` ou `offre` parente appartient à l'organisation active. |
| Commande | `sous_commande.boutique_id` appartient à l'organisation active ; la commande principale n'est visible que pour les sous-commandes de l'organisation. |
| Client | Uniquement via les commandes de l'organisation ; toutes ses boutiques sont accessibles (D3). |
| Commission / relevé | `commission.boutique_id` ou `releve` des boutiques de l'organisation. |
| Règlement / déclaration | Relevé ou déclaration des boutiques de l'organisation ; aucun flux de reversement (D8). |
| Avis | `evaluation.cible_boutique_id` appartient à l'organisation active. |
| Membre | `membre.organisation_id = organisation active`. |
| Journal | `journal.organisation_id = organisation active` (D10). |

### 6.4 Matrice de permissions

- La matrice de référence validée est `LOT1_MATRICE_PARTENAIRE.md` (22 permissions). Les 22 permissions existantes ne changent pas.
- La matrice v2 proposée (D7) ajoute `partenaire.clients.voir`, `partenaire.clients.modifier`, `partenaire.promotions.voir`, `partenaire.promotions.gerer`, `partenaire.assistance.voir`, `partenaire.assistance.creer`, `partenaire.notifications.voir`, `partenaire.notifications.gerer` et `partenaire.finance.declarer_paiement`. Elle doit être validée avant tout code ou usage.
- L2 n'ajoute aucune permission v2 ; elles relèvent de L3, L6, L7 et L8.
- Le contrôle serveur doit être exhaustif : chaque endpoint déclare la permission requise.
- Un endpoint sans permission déclarée est refusé par défaut.
- Les permissions staff et partenaires sont dans des namespaces séparés. Aucune correspondance automatique n'est autorisée.
- Les modules sans permission validée (Clients, Promotions, Assistance, Notifications, déclaration de paiement) ne doivent pas être activés avant validation de D7.

### 6.5 Tests d'isolation obligatoires

- Deux organisations A et B, chacune avec une boutique, un produit, une commande, un avis, un membre.
- Pour chaque endpoint, un appel avec les identifiants de B depuis un jeton de A doit échouer.
- Test des identifiants aléatoires, des UUID valides mais inexistants, des identifiants d'une autre organisation.
- Test des listes : aucune ligne de B dans la réponse de A.
- Test des agrégats : les totaux de A n'incluent pas B.
- Test des médias : un fichier de B n'est pas accessible par A.

## 7. Base de données et RLS

### 7.1 État actuel

- 43 tables, 43 avec RLS activée, 0 politique.
- Aucune fonction `SECURITY DEFINER` en base live.
- L'accès applicatif passe par les Edge Functions avec la clé de service.
- Une RLS active sans politique refuse par défaut les accès `anon` et `authenticated`.

### 7.2 Conséquence

L'absence de politique n'est pas une faille en soi si aucun accès direct n'est accordé. Elle signifie cependant que **toute la sécurité repose sur les Edge Functions**. Une erreur de portée dans une fonction est donc directement exploitable.

### 7.3 Règles

- Ne pas accorder d'accès direct `anon` ou `authenticated` aux tables partenaires.
- Ne pas désactiver RLS.
- Ne pas ajouter de politique permissive sans revue de sécurité.
- La clé de service reste exclusivement côté serveur.
- Les migrations doivent être testées sur une base vide et sur une copie du schéma live.
- Les vues ou fonctions exposées doivent vérifier la portée ou être réservées au service role.
- Les contraintes d'intégrité (FK, `UNIQUE`, `CHECK`) sont la dernière barrière contre les incohérences.

### 7.4 Journal

- `journal` est append-only côté base : `public.journal_interdit()` lève `Le journal est en ajout seul` ; le trigger `journal_no_update` couvre `DELETE OR UPDATE` (`supabase/schema.sql:1864`).
- Ajouter `organisation_id` au journal (D10), avec reprise des données existantes et index ; c'est une migration du L2.
- Le partenaire ne peut que lire le journal de son organisation, jamais l'écrire directement.
- Les actions sensibles sont journalisées avec avant/après, sans secret.
- L'administration doit pouvoir consulter le journal complet.

## 8. Sécurité des Edge Functions

### 8.1 Règles générales

- Chaque fonction vérifie la méthode HTTP.
- Chaque fonction authentifie l'acteur avant de lire le corps ou d'accéder aux données.
- Chaque fonction déclare les rôles autorisés et la permission requise.
- Chaque fonction valide les entrées : type, longueur, format, liste blanche.
- Les erreurs internes ne sont jamais renvoyées au client. Les logs serveur ne contiennent ni jeton ni PIN.
- Les requêtes sont limitées en taille et en durée.
- Les réponses sont en `no-store`.
- CORS : `ALLOWED_ORIGIN` strict, pas de `*` en production.

### 8.2 Rate limiting

- Connexion : par identifiant et par IP.
- Actions d'écriture : limite par compte et par endpoint.
- Recherche et agrégats : limite et pagination obligatoire.
- Upload : limite de taille, de nombre et de débit.
- Réponse aux avis : limite anti-spam.
- Assistance : limite de création de demandes.

### 8.3 Idempotence

- Actions de transition de commande : contrôle de l'état courant avant application.
- Déclaration de paiement de commission : clé d'idempotence obligatoire ; une déclaration ne règle jamais un relevé (D8).
- Création de membre : unicité `(organisation_id, compte)`.
- Upload : nom de fichier généré côté serveur, pas de confiance au nom fourni.

## 9. Sécurité frontend

- Échapper toutes les données serveur avant insertion HTML.
- Ne pas utiliser `innerHTML` avec des données non fiables ; préférer `textContent` ou un échappement centralisé.
- Pas de script inline non nécessaire ; si présent, compatible avec une CSP.
- Aucun secret dans le code source, les commentaires, les données de test ou les logs.
- Le jeton est en `sessionStorage`, supprimé à la déconnexion.
- Le front ne décide pas des permissions : il masque ce que le serveur refuse, mais le serveur reste l'autorité.
- Les erreurs `403` affichent un message générique sans détails sur la ressource.
- Les liens externes utilisent `rel="noopener noreferrer"`.
- Les téléchargements de justificatifs vérifient l'origine et le type.
- Les champs de formulaire sont validés côté client pour le confort, jamais comme seule validation.
- Le service worker ne met pas en cache les réponses API contenant des données personnelles ou financières.
- Les données sensibles ne sont pas écrites dans `localStorage`, `IndexedDB` ou les paramètres d'URL.

## 10. Médias et pièces jointes

- Valider le type MIME réel, pas seulement l'extension.
- Limiter la taille et les dimensions des images.
- Générer un nom de fichier côté serveur.
- Stocker les médias dans un chemin lié à l'organisation et à la boutique.
- Vérifier la portée avant de servir un fichier non public.
- Ne pas servir de SVG non assaini, de HTML ou de fichier exécutable.
- Les logos et bannières publics sont séparés des pièces jointes privées.
- Les pièces jointes d'assistance ou de litige sont dans un bucket privé avec URL signée à durée courte, après validation de D7 et définition du stockage.
- Les métadonnées EXIF peuvent être supprimées à l'upload pour protéger la vie privée.

## 11. Sécurité financière et règlements

### 11.1 Règles

- Les montants sont stockés en entiers (FCFA), jamais en flottants.
- Les calculs sont faits côté serveur.
- Les clients paient directement la boutique. Le seul flux financier est la commission due par la boutique à la plateforme (`commissions`, `releves_commission`, `reglements_commissions`, `admin-commissions`).
- Aucun reversement n'existe et aucun flag de reversement n'est créé (D8).
- Le partenaire ne peut pas modifier un taux, une commission, un relevé ou un règlement.
- Les remboursements restent côté plateforme.
- Toute action financière est journalisée.
- Les écrans distinguent `estimé`, `en attente`, `validé`, `réglé` et `en retard`.
- Le partenaire peut déclarer un paiement de commission avec référence de transaction, date et preuve, si `partenaire.finance.declarer_paiement` est accordée (D7, à valider).
- Une déclaration crée un élément à vérifier ; elle ne règle jamais un relevé. Seul l'administration règle via `admin-commissions`.
- La déclaration est idempotente et journalisée.
- Les coordonnées d'encaissement sont modifiables par le propriétaire uniquement, avec PIN, journal et notification admin.

### 11.2 Audit

- Revue croisée des montants entre `commandes`, `sous_commandes`, `commissions`, `releves_commission` et `reglements_commissions`.
- Contrôle des sommes : brut − commission = net.
- Contrôle des doublons de règlement et de déclaration.
- Contrôle des commissions annulées et de leurs motifs ; les 7 commissions annulées pour 469 XOF doivent rester rattachées à des sous-commandes annulées avec paiement annulé.
- Journal des consultations de données financières si le volume le permet.

## 12. Données personnelles et minimisation

- Les données clients sont collectées et utilisées pour la commande, la livraison et le service.
- Le Partner Dashboard n'affiche que le nécessaire : nom, téléphone, adresse de livraison, instructions.
- Pas d'export de base clients.
- Pas de recherche globale inter-organisations.
- Pas d'accès aux données d'une autre organisation. Toutes les boutiques de l'organisation active sont accessibles (D3).
- Les données sensibles ne sont pas utilisées pour l'IA.
- Les durées de conservation doivent être définies avec l'administration et le conseil juridique.
- Les demandes d'accès, de rectification ou de suppression doivent avoir une procédure et un contact.
- Les sous-traitants (hébergement, paiement, notifications) doivent être listés et encadrés.
- Le cadre réglementaire sénégalais applicable aux données personnelles doit être confirmé par un conseil compétent ; ce document ne constitue pas un avis juridique.

## 13. Journalisation et supervision

### 13.1 Événements à journaliser

- Connexion réussie et échouée (sans PIN).
- Déconnexion.
- Création, modification, désactivation, réactivation d'un membre.
- Changement de rôle.
- Modification d'un produit, d'un prix, d'un stock.
- Transition de commande, refus, annulation.
- Réponse à un avis, signalement.
- Modification de la vitrine et des coordonnées d'encaissement.
- Consultation d'un justificatif financier.
- Déclaration de paiement de commission et décision de vérification (D8).
- Action admin sur une organisation.

### 13.2 Règles

- Ne jamais journaliser de PIN, jeton, clé, numéro de carte, contenu complet d'un message client.
- Journaliser l'acteur, son rôle, l'organisation, la boutique, l'action, la ressource, l'horodatage, l'avant/après utile.
- Le journal est en lecture seule pour les partenaires autorisés.
- L'administration peut filtrer par organisation, acteur, action, période.
- Prévoir une alerte sur les actions anormales : nombreuses tentatives, modifications massives, changements de coordonnées d'encaissement.

## 14. Assistant IA

### 14.1 Phase 1 — alertes par règles

- Aucun modèle de langage.
- Règles serveur : rupture, stock bas, fiche incomplète, prix incohérent, commande en retard, variation hebdomadaire anormale.
- Les alertes sont calculées sur les données de l'organisation et filtrées par les permissions.
- Chaque alerte indique la règle, la période et la source.
- Pas de données personnelles dans les alertes.

### 14.2 Phase 2 — assistant en langage naturel

- Périmètre : agrégats de l'organisation active (toutes ses boutiques, D3).
- Aucune donnée personnelle, aucun message client, aucun autre organisation.
- Aucun calcul libre : l'assistant appelle des fonctions d'agrégat contrôlées.
- Chaque chiffre est accompagné de sa source et de sa période.
- Aucune action d'écriture : l'assistant ne modifie pas les prix, les stocks, les commandes ou les finances.
- Les réponses sont journalisées sans conserver le texte sensible.
- Limites de taux et de taille.
- Protection contre l'injection de prompt : les données utilisateur sont traitées comme des données, jamais comme des instructions.
- Validation humaine obligatoire pour toute décision.
- Alertes par règles d'abord, assistant en langage naturel ensuite après revue de sécurité (D12).
- Aucun gating par plan n'est appliqué (D11).

## 15. Réponse à incident

1. Détecter : alerte, signalement, anomalie de journal.
2. Contenir : désactiver le compte, l'organisation ou la configuration d'activation de l'organisation.
3. Révoquer : jetons, sessions, accès.
4. Constater : journal, horodatage, périmètre des données concernées.
5. Notifier : administration, personnes concernées si nécessaire, autorités selon le cadre applicable.
6. Corriger : correctif, test de non-régression, revue.
7. Documenter : cause, impact, mesures.

Un contact sécurité et une procédure écrite doivent être définis avant la mise en production.

## 16. Checklist de tests de sécurité

- [ ] Jeton partenaire refusé par `admin-*`, `vendeur-*`, `livreur-*`.
- [ ] Jeton staff/admin/vendeur/livreur refusé par `partenaire-*`.
- [ ] Jeton expiré refusé.
- [ ] Jeton d'un compte désactivé refusé.
- [ ] Membre retiré de l'organisation refusé immédiatement.
- [ ] Identifiant de boutique d'une autre organisation refusé.
- [ ] Identifiant de commande, produit, avis, commission d'une autre organisation refusé.
- [ ] Listes et agrégats filtrés par portée.
- [ ] Permission `lecture` ne peut pas écrire.
- [ ] Permission `catalogue` ne peut pas gérer l'équipe.
- [ ] Permission `finance` ne peut pas modifier un relevé.
- [ ] Une déclaration de paiement ne règle jamais un relevé ; seul l'admin règle via `admin-commissions`.
- [ ] Aucun endpoint ni écran de reversement n'existe (D8).
- [ ] Toutes les boutiques de l'organisation active sont dans la portée (D3) ; aucune autre organisation n'est accessible.
- [ ] `equipe.gerer` réservée au propriétaire.
- [ ] `organisation.encaissement` réservée au propriétaire et protégée par PIN.
- [ ] Aucun secret dans les réponses, les logs ou le dépôt.
- [ ] Upload : type, taille, chemin, accès.
- [ ] XSS : noms, descriptions, avis, messages.
- [ ] CSRF : jeton en en-tête, pas en cookie.
- [ ] Rate limiting sur connexion, recherche, écriture, upload.
- [ ] Idempotence des actions critiques.
- [ ] Journal complet et non modifiable par le partenaire.
- [ ] RLS active, aucune politique permissive non revue.
- [ ] Service worker ne cache pas les données métier.
- [ ] Test d'accès direct à l'API Supabase avec la clé publique : refus.

## 17. Points ouverts

- Validation de la matrice v2 (D7) : Clients, Promotions, Assistance, Notifications et déclaration de paiement.
- Double authentification pour les propriétaires (ultérieure, D13).
- Stockage des demandes d'assistance et de leurs pièces jointes.
- Politique de conservation des données et des médias.
- Cadre juridique applicable et registre des traitements.
- Nom définitif de la table de configuration par organisation (`organisation_configuration` proposé).
- Toute application future des plans et de leurs fonctionnalités (D11) ; aucune grille ni aucun gating à ce stade.

Points tranchés : identité `membres_organisation.compte_id -> comptes(id)` (D1), rôles (D2), toutes les boutiques de l'organisation (D3), création de l'organisation et du premier propriétaire par l'administration (D4), stock unifié (D5), statuts `prete` et `en_livraison` séparés (D6), aucun reversement (D8), réponse aux avis (D9), journal par organisation (D10), session partenaire 8 h et PIN 6 à 8 chiffres (D13), alertes par règles puis assistant après revue (D12).
