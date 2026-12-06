# Backend Supabase – Maison Casa

Ce dossier contient tout le backend : commandes de tous les clients, catalogue modifiable, stock, espace vendeur et espace administrateur.

## 1. Créer le projet et la base
1. Créer un projet sur https://supabase.com.
2. Ouvrir **SQL Editor**, exécuter `schema.sql` (en entier : il contient les versions 1 à 5), puis `seed.sql` (catalogue de départ : 72 produits et 4 packs).
   La sécurité (RLS) est activée sans politique : le navigateur ne peut rien lire ni écrire directement, seules les fonctions y accèdent.

## 2. Générer les PIN et les secrets
Sur votre ordinateur (Node.js installé) :
```
node supabase/scripts/hash-pin.mjs 123456 vendeur
node supabase/scripts/hash-pin.mjs 654321 admin
```
Le premier affiche `VENDEUR_PIN_SALT`, `VENDEUR_PIN_HASH` et `TOKEN_SECRET` ; le second `ADMIN_PIN_SALT` et `ADMIN_PIN_HASH`.
Choisissez un PIN admin différent de celui du vendeur (6 à 8 chiffres conseillés). Les PIN ne sont stockés nulle part en clair.
Ensuite, l'admin pourra changer le PIN du vendeur depuis son interface.

## 3. Installer la CLI et déployer
```
npm i -g supabase
supabase login
supabase init                      # une seule fois, à la racine du projet
supabase link --project-ref <REF>  # REF = identifiant du projet
```
Fusionner `config.toml.example` dans `supabase/config.toml` (les fonctions gèrent leur propre authentification).

Enregistrer les secrets (remplacer par les valeurs affichées) :
```
supabase secrets set VENDEUR_PIN_SALT=... VENDEUR_PIN_HASH=... ADMIN_PIN_SALT=... ADMIN_PIN_HASH=... TOKEN_SECRET=... ALLOWED_ORIGIN=https://VOTRE-COMPTE.github.io
```
`ALLOWED_ORIGIN` = adresse exacte du site, sans slash final. Elle est obligatoire : sans elle, les navigateurs bloquent tous les appels (aucun site n'est autorisé).

Déployer les 13 fonctions :
```
supabase functions deploy catalogue --no-verify-jwt
supabase functions deploy commande --no-verify-jwt
supabase functions deploy vendeur-login --no-verify-jwt
supabase functions deploy vendeur-commandes --no-verify-jwt
supabase functions deploy vendeur-statut --no-verify-jwt
supabase functions deploy vendeur-stock --no-verify-jwt
supabase functions deploy admin-login --no-verify-jwt
supabase functions deploy admin-produits --no-verify-jwt
supabase functions deploy admin-parametres --no-verify-jwt
supabase functions deploy admin-comptes --no-verify-jwt
supabase functions deploy admin-journal --no-verify-jwt
supabase functions deploy suivi --no-verify-jwt
supabase functions deploy admin-alertes --no-verify-jwt
```

## 4. Brancher le site
Renseigner **une seule ligne**, dans `config.js` (partagé par le site, le vendeur, l'admin et le suivi) :
```
API_URL: "https://<REF>.supabase.co/functions/v1",
```
Puis incrémenter la version du cache dans `sw.js` et redéployer le site.

## 5. Vérifier
1. Le site affiche le catalogue (si le serveur est injoignable, il utilise la copie en cache ou le catalogue par défaut).
2. Passer une commande : elle apparaît dans **Table Editor > commandes** et dans `vendeur.html` (PIN vendeur).
3. Dans `vendeur.html > Stock`, mettre un produit en rupture : il devient « Indisponible » sur le site.
4. Après une commande, le client voit son numéro et `suivi.html` affiche l'avancement ; le vendeur entend une alerte à chaque nouvelle commande (touchez l'écran une fois pour activer le son).
5. Dans `admin.html` (PIN admin) : ajouter un produit, changer un prix, modifier les frais, exporter le CSV, annuler une commande avec motif (le client le voit sur `suivi.html`), fermer la boutique (bandeau rouge sur le site et commandes refusées), régler les horaires de livraison.

**Mise à jour d'une installation existante** : exécuter à nouveau uniquement les parties « Version 3 » et « Version 4 » de `schema.sql`, puis déployer `admin-alertes` et redéployer `catalogue`, `commande`, `suivi`, `vendeur-commandes`, `vendeur-statut`, `vendeur-stock`, `admin-produits`, `admin-parametres`.

## Ce que fait chaque fonction
| Fonction | Accès | Rôle |
|---|---|---|
| `catalogue` | public (lecture) | produits actifs, stock, frais de livraison |
| `commande` | public | enregistre une commande après vérification |
| `vendeur-login` / `admin-login` | identifiant + PIN | délivre un jeton signé (12 h) au nom du compte |
| `vendeur-commandes`, `vendeur-statut`, `vendeur-stock` | staff ou admin | commandes, statuts (transitions contrôlées), ruptures |
| `admin-produits` | admin | créer, modifier, archiver produits et packs |
| `admin-parametres` | admin | frais, boutique ouverte/fermée, message, horaires de livraison, jours fermés |
| `admin-alertes` | admin | connexions échouées (24 h), produits en rupture et depuis quand |
| `admin-comptes` | admin | créer des comptes, réinitialiser un PIN, activer ou désactiver un compte |
| `admin-journal` | admin | journal d'activité (qui a fait quoi, avant et après) |
| `suivi` | public (numéro + 4 derniers chiffres du téléphone) | statut d'une commande, sans nom ni adresse ; 30 recherches max par IP et par 10 min |

## Comptes et journal (version 5)
- **Compte principal** : l'admin se connecte avec le PIN des secrets (`ADMIN_PIN_*`), sans identifiant. Dans l'onglet Équipe, créer d'abord un compte staff par personne (identifiant + PIN).
- Dès qu'un compte staff existe, l'ancien PIN vendeur partagé (`VENDEUR_PIN_*`) est refusé. Désactiver un compte coupe son accès immédiatement.
- Statuts : nouvelle, préparation, livraison, livrée à la suite ; annulation possible avant la livraison avec un motif obligatoire ; les retours en arrière (et le rétablissement d'une commande annulée) sont réservés à l'admin.
- Le journal enregistre connexions, changements de statut, de stock, de produits, de réglages et de comptes. Il est en ajout seul : un déclencheur SQL interdit toute modification ou suppression.
- Mise à jour d'une installation existante : exécuter la partie « Version 5 » de `schema.sql`, déployer `admin-comptes` et `admin-journal`, supprimer `admin-pin`, redéployer toutes les autres fonctions.

## Sécurité en place
- PIN hachés (PBKDF2, 100 000 itérations), vérifiés uniquement côté serveur ; blocage après 5 échecs en 10 minutes, séparément pour vendeur et admin.
- Jetons signés (HMAC-SHA256) avec identité et rôle : un jeton staff ne peut jamais appeler une fonction admin ; le compte est revérifié à chaque appel.
- **Prix, stock et frais vérifiés par le serveur** : le prix envoyé par le navigateur est ignoré, un produit en rupture, archivé ou inconnu est refusé, les frais doivent correspondre aux réglages de l'admin.
- Limite de 10 commandes par IP toutes les 10 minutes.
- Aucune clé secrète dans le code du site.

## Limites connues
- Les images du catalogue sont des chemins (`images/mangue.jpg`) : pour une nouvelle image, il faut d'abord l'ajouter au dossier `images/` du site. L'envoi d'images depuis l'admin (Supabase Storage) est une évolution possible.
- Un PIN de 4 chiffres reste faible face à un attaquant déterminé qui change d'adresse IP : préférer 6 chiffres ou plus pour l'admin.
- Les fonctions ont été testées avec une base simulée (voir `tests/`), pas encore sur un vrai projet Supabase.
