# SN Market — Changelog documentaire du Partner Dashboard

Date : 20 décembre 2026. Aucun code, aucune migration et aucun déploiement ne sont modifiés par ces changements.

## Décisions intégrées

- **D1** : identité partenaire par `membres_organisation.compte_id -> comptes(id)` ; pas d'`auth_user_id` dans `membres_organisation`, pas de table de correspondance.
- **D2** : huit rôles cibles (`proprietaire`, `responsable`, `acquisition`, `catalogue`, `relation`, `logistique`, `finance`, `lecture`) ; `membres_organisation` étant vide, la contrainte est remplacée sans migration d'anciens rôles.
- **D3** : tout membre actif voit toutes les boutiques de son organisation ; le sélecteur de boutique filtre l'affichage, pas les droits. L'abstraction `boutiquesAutorisees` est conservée.
- **D4** : l'administration crée l'organisation et le premier propriétaire ; le propriétaire crée les autres membres.
- **D5** : stock unifié après inventaire, lecture des deux modèles en transition, écriture dans le modèle canonique.
- **D6** : `prete` et `en_livraison` sont exposés séparément.
- **D8** : aucun reversement. Les clients paient directement la boutique ; le seul flux financier est la commission due à la plateforme. L'écran « Reversements » devient « Règlements » (`#/reglements`), avec déclaration de paiement partenaire non réglante et règlement réservé à `admin-commissions`.
- **D9** : réponse aux avis via `reponse`, `repondue_at`, `repondu_par`, avec historique dans le journal.
- **D10** : `journal.organisation_id` ajouté avec reprise des données et index.
- **D13** : session partenaire 8 h et PIN 6–8 chiffres pour les nouveaux comptes ; 2FA ultérieure.
- **D12** : alertes par règles d'abord, assistant en langage naturel ensuite après revue de sécurité.

## Points proposés ou en attente

- **D7** : matrice v2 proposée avec neuf permissions (Clients, Promotions, Assistance, Notifications, déclaration de paiement). Les 22 permissions existantes restent inchangées. Aucun ajout avant validation écrite.
- **D11** : relevé des plans et fonctionnalités effectué en lecture seule ; aucune grille proposée, aucun gating par plan appliqué.
- **D8** : motifs agrégés des sept commissions annulées relevés (469 XOF) sans données nominatives.

## Documents mis à jour

- `ARCHITECTURE.md` : périmètre complet, architecture cible, matrice v2, portées, D8/D11/D12/D13.
- `DECISIONS_OUVERTES.md` : registre D1–D13, relevés D8 et D11.
- `MAQUETTE_FONCTIONNELLE.md` : navigation et routes, écrans, portée D3, statuts D6, Règlements D8, équipe D1/D2/D4, notifications, microcopy.
- `PLAN_INTEGRATION_LOT1.md` : plan L2, étapes 3–7, rattachement aux lots L2–L10, tests et configuration.
- `PLAN_SECURITE.md` : menaces, portée organisation, matrice v2, journal D10, sécurité financière et règlements D8, points ouverts.
- `ROADMAP_LOTS.md` : lots L2–L10 sans réduction de périmètre.
- `docs/design/TOKENS.md` : `--orange-action: #B84600` conservé ; l'ancien orange action écarté est retiré des combinaisons de contraste.

## Prochaine étape

Valider la matrice v2 (D7) et les derniers points de configuration, puis attendre le feu vert explicite pour reprendre le Lot 1 étape 3 (migration `membres_organisation`).
