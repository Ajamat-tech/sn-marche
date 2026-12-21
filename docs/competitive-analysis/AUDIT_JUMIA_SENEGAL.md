# Audit concurrentiel — Jumia Sénégal

**Date de l'audit :** 19 décembre 2026  
**Périmètre :** Jumia Sénégal en tant que marketplace et infrastructure de vente pour les PME sénégalaises.  
**Nature :** recherche documentaire en sources ouvertes ; aucune reproduction de compte, aucun test de transaction, aucun contournement de protection anti-bot.

## 1. Synthèse exécutive

Jumia Sénégal ne se présente pas seulement comme une vitrine en ligne. Les sources officielles consultées décrivent un système complet : marketplace, espace vendeur, commissions et frais de 2026, entrepôt Jumia Express, réseau de points de retrait, paiement à la livraison et mobile money.

Trois enseignements pour SN-Market :

1. **La concurrence porte sur un système, pas sur une page web.** Catalogue, stock, paiement, livraison, retours et accompagnement vendeur sont présentés comme un tout.
2. **La couverture nationale est un argument central.** Jumia indique que plus de 55 % de ses commandes proviennent de l'extérieur de Dakar et déclare plus de 150 points de retrait dans plus de 60 localités (réponses d'octobre 2026).
3. **Le paiement à la livraison reste dominant mais n'est pas synonyme de cash.** Le DG de Jumia Sénégal estime qu'environ 70 % des commandes sont payées à la livraison et 30 % en ligne, et que 60 à 70 % de l'ensemble des commandes sont réglées via mobile money.

SN-Market ne peut pas rivaliser aujourd'hui sur la profondeur de catalogue ni sur la couverture logistique. Son espace de différenciation réaliste est la **fiabilité locale de l'offre**, la **transparence des promesses** et la **qualité de service aux petits vendeurs**.

## 2. Niveaux de preuve

- **Vérifié** : texte lisible sur une source officielle ou déclaration attribuée à un dirigeant dans un article consulté.
- **Déclaré** : chiffre avancé par l'entreprise, non recoupé par une mesure indépendante.
- **Inféré** : conséquence raisonnable pour SN-Market, signalée comme telle.
- **Non observé** : parcours d'achat, prix effectifs, catalogue exhaustif et performances du site n'ont pas pu être mesurés directement ; les pages Jumia ont bloqué l'inspection navigateur automatisée.

## 3. Positionnement et offre

Jumia Sénégal combine :

- une marketplace grand public multi-catégories ;
- un espace vendeur (Vendor Center) avec obligations KYC, politiques de qualité et gestion des commandes ;
- des services logistiques, dont Jumia Express et un réseau de points de retrait ;
- des moyens de paiement numériques et le paiement à la livraison ;
- une application mobile grand public et des services vendeurs.

Les catégories visibles dans le barème 2026 couvrent notamment mode, santé et beauté, téléphonie, informatique, maison, électroménager, télévision et audio, jeux, bébé, sport, supermarché, automobile, papeterie, livres et musique.

**Lecture SN-Market :** Jumia est un concurrent horizontal et une infrastructure. Toute stratégie qui consiste à l'affronter frontalement sur le nombre de références est structurellement défavorable à court terme.

## 4. Économie vendeur 2026

### 4.1 Mise en ligne, commissions et frais

Source officielle : `https://vendorhub.jumia.sn/fr/fees-2026/` et `https://vendorhub.jumia.sn/fr/commissions-2026-2/` (consultées le 19 décembre 2026).

- **Mise en ligne gratuite** des produits sur le site.
- **Commission due après livraison réussie**, calculée sur le prix affiché par le vendeur et selon la catégorie.
- **Frais de traitement de commande** selon la taille du produit.
- **Contribution aux frais d'expédition** selon la catégorie, avec des montants distincts pour le drop shipping et Jumia Express ; le barème affiché s'applique à partir du 15 janvier 2026.
- **Stockage Jumia Express** selon la taille et la durée ; les 15 premiers jours sont gratuits, puis le tarif journalier est progressif.
- **TVA de 18 % incluse dans les frais**.
- La page cite par exemple **1 700 FCFA de frais de traitement** pour les grands articles, notamment le gros électroménager, hors mobilier.
- Jumia indique que les commissions et frais de traitement sont facturés lorsque la commande est livrée avec succès, et qu'aucuns frais d'expédition ne s'appliquent aux commandes non livrées.

Jumia publie aussi une formule d'aide au calcul du prix de vente :

`Prix Jumia = (Prix vendeur + frais fixes) / (1 - commission)`

**Inférence :** le prix affiché ne peut pas être raisonné comme une simple marge ajoutée au prix d'achat. Le vendeur doit intégrer commission, frais fixes, éventuels coûts de stockage et contribution logistique.

### 4.2 Barème des commissions (TVA incluse)

| Famille | Sous-catégorie | Commission |
|---|---|---:|
| Mode | Toutes | 20 % |
| Santé et beauté | Toutes | 18 % |
| Téléphones et tablettes | Smartphones | 8 % |
| Téléphones et tablettes | Téléphones basiques | 12 % |
| Téléphones et tablettes | Tablettes, montres connectées, accessoires | 15 % |
| Informatique | Ordinateurs portables | 8 % |
| Informatique | Ordinateurs et écrans | 10 % |
| Informatique | Accessoires et pièces de rechange | 15 % |
| Informatique | Stockage, réseau, programmation, projecteurs, impression et consommables | 10 % |
| Maison | Cuisine, literie et décoration, mobilier, décoration d'intérieur, jardin | 20 % |
| Maison | Petits appareils électroménagers | 13 % |
| Maison | Gros appareils électroménagers | 12 % |
| TV et audio | Téléviseurs | 9 % |
| TV et audio | Accessoires TV, lecteurs, écouteurs, home cinéma, hi-fi | 15 % |
| TV et audio | GPS et audio automobile | 20 % |
| Jeux et loisirs | Consoles | 10 % |
| Jeux et loisirs | Jeux, accessoires, jeux de société et de cartes | 15 % |
| Caméras | Caméras, objectifs et accessoires | 15 % |
| Bébé et jouets | Couches, poussettes, puériculture, jouets | 15 % |
| Sport et fitness | Vêtements et équipements sportifs | 20 % |
| Supermarché | Tous | 20 % |
| Automobile | Pneus, audio/vidéo, huiles et fluides, batteries, autres | 20 % |
| Papeterie, livres, équipement de musique | Tous | 20 % |

**Lecture :** l'écart va de 8 % à 20 %. Pour un même prix de vente, la structure de coût peut donc varier fortement selon la catégorie.

## 5. Distribution et opérations

Sources : entretien publié par AfricaBusiness le 15 décembre 2026 (`https://africabusiness.com/2026/12/15/jumia-senegal-delivery-mobile-money/`), informations d'octobre 2026 citées dans cet entretien et éléments de communication Jumia.

- **Plus de 55 % des commandes** proviennent de zones situées hors de Dakar sur la période de trois mois couverte par les réponses de Jumia.
- Jumia déclare **plus de 150 points de retrait** dans **plus de 60 localités** réparties dans les **14 régions** du Sénégal, avec **plus de 20 partenaires logistiques locaux**.
- Les points de retrait permettent de regrouper plusieurs commandes vers un même lieu et de réduire le coût unitaire de transport.
- Les coûts interurbains, les adresses difficiles à localiser, les clients absents et les refus à la livraison peuvent provoquer un trajet aller-retour sans vente.
- La taille du panier est présentée comme un levier : un panier plus important dilue le coût de livraison sur davantage de produits.

### Précaution de lecture

D'autres déclarations publiques, plus anciennes, font état de 140 points de retrait avec un objectif de 200 fin 2026, puis de 150 points dans un article d'octobre. Ces chiffres ne sont pas nécessairement contradictoires : ils peuvent correspondre à des dates et des périmètres différents. Ils ne doivent pas être additionnés ni présentés comme un chiffre unique vérifié.

## 6. Paiement et confiance

### Paiement

Déclarations du DG de Jumia Sénégal dans l'entretien AfricaBusiness :

- environ **30 %** des commandes seraient payées en ligne au moment de la commande via mobile money ;
- environ **70 %** seraient payées à la livraison ;
- dans ce dernier groupe, environ la moitié serait réglée en espèces et la moitié par mobile money ;
- au total, **60 à 70 %** des commandes seraient payées via mobile money ;
- services cités : **Wave, Orange Money et Mixx**.

**Inférence :** le paiement à la livraison n'est pas l'opposé du paiement numérique. Il peut être un mode de déclenchement commercial combiné à un règlement mobile.

### Confiance et service client

- Retours gratuits et service client présentés comme des services Jumia.
- Notation des produits et des vendeurs, avec avis clients.
- Paiement à la livraison pour rassurer l'acheteur.
- Fiche Google Play consultée le 19 décembre 2026 : **4,5 étoiles, 2,83 millions d'avis et plus de 100 millions de téléchargements**.

**Limite importante :** ces chiffres d'application sont globaux et ne mesurent pas la base d'utilisateurs sénégalaise. Ils ne doivent pas être présentés comme une part de marché au Sénégal.

## 7. Enseignements pour SN-Market

| Constat Jumia | Implication pour SN-Market |
|---|---|
| Offre horizontale très large | Ne pas concurrencer sur l'exhaustivité ; construire des verticales curatées et fiables. |
| Frais et commissions nombreux | Afficher aux vendeurs un coût total compréhensible et un simulateur de prix. |
| Plus de 55 % des commandes hors Dakar | Penser les points de retrait, le regroupement et la logistique interurbaine avant de promettre une couverture nationale. |
| 70 % de paiement à la livraison, mobile money majoritaire au total | Rendre les paiements lisibles et mesurer séparément le moment du paiement et le moyen de paiement. |
| Points de retrait et partenaires logistiques | Tester des points de retrait partenaires locaux avant d'investir dans une flotte propre. |
| Avis et notation | Prioriser les avis vérifiés après commande et la modération. |
| Application grand public | Une PWA rapide et installable est un bon socle ; elle ne remplace pas la fiabilité des données. |

## 8. Limites de l'audit

- Les pages publiques de Jumia Sénégal n'ont pas pu être auditées dans un navigateur automatisé en raison d'une protection anti-bot. Aucun contournement n'a été tenté.
- Le catalogue, les prix réels, les délais constatés, le taux de rupture et l'expérience de commande n'ont pas été mesurés.
- Les chiffres opérationnels et de paiement sont des déclarations d'entreprise relayées par la presse.
- Le barème officiel peut évoluer et comporter des exceptions, plafonds ou frais minimaux non détaillés ici.
- Aucune donnée confidentielle, aucun compte vendeur et aucune transaction n'ont été utilisés.

## 9. Sources

- Jumia VendorHub Sénégal — « Nouveaux frais de traitement 2026 » : `https://vendorhub.jumia.sn/fr/fees-2026/`
- Jumia VendorHub Sénégal — « Commissions 2026 » : `https://vendorhub.jumia.sn/fr/commissions-2026-2/`
- AfricaBusiness, 15 décembre 2026 — « Selling Online Beyond Dakar: Jumia Senegal on Delivery Costs and Mobile Money » : `https://africabusiness.com/2026/12/15/jumia-senegal-delivery-mobile-money/`
- Fiche Google Play de l'application Jumia, consultée le 19 décembre 2026.
- Autres déclarations publiques de Jumia Sénégal et entretiens de presse antérieurs, utilisés uniquement avec leur date et leur périmètre.
