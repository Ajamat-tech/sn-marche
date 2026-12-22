# Lot 1 — Étape 2 : verrouillage des frontières partenaire

Statut : **terminée**. Aucune écriture live, aucune migration appliquée.

## 1. Comptage live préalable (lecture seule)

Requête sur `comptes` via l'API de lecture :

| Indicateur | Valeur |
|---|---:|
| Comptes `staff` | 7 |
| Comptes `staff` avec `equipe_role` nul | 7 |
| Comptes `partner` | 0 |

Décision : le repli `proprietaire` des comptes `staff` historiques est conservé pour ne pas casser les 7 comptes existants. Il ne s'applique jamais à un compte `partner`.

Migration explicite proposée mais **non appliquée** : après décision individuelle du propriétaire sur le rôle de chaque compte, renseigner `comptes.equipe_role` par un `update` ciblé sur chaque `id` (`role = 'staff'`, `equipe_role is null`). Aucun rôle par défaut ne doit être inventé pour ces 7 comptes.

## 2. Changements

- `supabase/functions/_shared/auth.ts` : `Profil` accepte `partner` ; un jeton partenaire n'est accepté que par une fonction qui demande explicitement `["partner"]`. Les fonctions staff/admin continuent de le refuser.
- `supabase/functions/_shared/permissions.ts` :
  - `roleEquipe()` retourne `partner` pour un acteur partenaire, sans lecture de `equipe_role` et sans repli `proprietaire`.
  - `permissionsDe()` retourne une liste vide pour un partenaire.
  - `exiger()` refuse tout partenaire avant toute vérification de rôle staff.
  - `refus()` marque une permission partenaire comme non accordable.
- `supabase/functions/admin-comptes/index.ts` :
  - `GET` exclut les comptes `partner`, même pour le propriétaire.
  - `POST` refuse `pin`, `actif`, `boutique` sur un compte `partner`.
  - `POST creer` refuse explicitement `role: "partner"`.
- `tests/equipe.test.mjs` : ajout d'un compte et d'un jeton `partner`, vérification du refus staff/admin, de l'absence de repli, de `exiger()` et de l'exclusion de `admin-comptes`.

## 3. Preuves

- `esbuild` : toutes les Edge Functions se bundlent.
- `equipe.test.mjs`, `admin.test.mjs`, `avis.test.mjs`, `livreurs.test.mjs`, `commandes-admin.test.mjs`, `releves.test.mjs`, `catalogue-admin.test.mjs`, `missions.test.mjs`, `push.test.mjs`, `vitrine.test.mjs`, `suivi.test.mjs`, `contenu.test.mjs` : OK.
- Aucun changement live ; le comptage est la seule opération distante.
