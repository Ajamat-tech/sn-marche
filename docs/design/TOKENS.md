# SN Market — Tokens de design

Statut : **proposition documentaire**. Aucun fichier CSS ou HTML n'est modifié par ce document.

Sources inspectées : `accueil.css`, `index.html`, `admin.html`, `vendeur.html`, `livreur.html`, `home.css`, `style.css`, `product.css`, `seller-dashboard.css`, `boutique-polish.css`.

Objectif : figer un vocabulaire visuel commun au Partner Dashboard et aux espaces existants, sans inventer une nouvelle identité. Les écarts constatés dans l'existant sont documentés, pas corrigés ici.

## 1. Principes

- La charte existante reste la référence : orange `#FF7800`, brun `#4A1700`, crème `#FDF2D4`, crème claire `#FFF9EA`, bordure `#EAD9B8`.
- L'orange de marque est **décoratif** : il ne porte jamais de texte blanc en taille normale.
- Les textes courants utilisent le brun ou les bruns secondaires. Les couleurs sémantiques sont toujours associées à un fond clair et à un texte foncé.
- Cible d'accessibilité : WCAG 2.1 AA, soit 4,5:1 minimum pour le texte normal et 3:1 pour le texte large, les icônes porteuses de sens et les contours d'interface.
- Les jetons ci-dessous sont la source unique. Les composants ne doivent pas réintroduire de valeurs hexadécimales au cas par cas.

## 2. Palette

### 2.1 Couleurs de marque et neutres

| Jeton | Valeur | Origine | Usage |
|---|---|---|---|
| `--orange` | `#FF7800` | `accueil.css`, `admin.html`, `vendeur.html` | Décor, aplats, icônes sur fond brun, accents. Jamais texte blanc. |
| `--orange-fonce` | `#E65600` | `accueil.css`, `admin.html` | Ancien survol. Acceptable pour de grands libellés ou des icônes, pas pour du texte courant blanc. |
| `--orange-action` | `#B84600` | Proposé | Fond de bouton primaire avec texte blanc, liens sur fond crème. |
| `--orange-action-hover` | `#9E3C00` | Proposé | Survol et état pressé du bouton primaire. |
| `--brun` | `#4A1700` | `accueil.css` | Texte principal, en-tête, onglet actif, bouton sombre. |
| `--creme` | `#FDF2D4` | `accueil.css` | Fond général du tableau de bord. |
| `--creme-2` | `#FFF9EA` | `accueil.css` | Fond de page publique et zones secondaires. |
| `--bord` | `#EAD9B8` | `accueil.css` | Bordures de cartes, champs et séparateurs sur fond crème. |
| `--doux` | `#7A5A44` | `accueil.css` | Texte secondaire sur crème et crème claire. |
| `--muted` | `#7A7066` | `admin.html`, `vendeur.html` | Texte tertiaire sur blanc ou `--creme-2` uniquement. |
| `--texte-3` | `#6F5A45` | Proposé | Variante plus foncée de `--muted` pour les fonds crème. |
| `--surface` | `#FFFFFF` | Existant (`#fff`) | Cartes, champs, modales. |
| `--surface-2` | `#FFF9EA` | Existant | Surface secondaire, lignes de tableau au survol. |
| `--surface-3` | `#FDF2D4` | Existant | Surface tertiaire, fond de page. |
| `--overlay` | `rgba(0, 0, 0, 0.45)` | `admin.html` | Voile de modale. |

### 2.2 Couleurs sémantiques

| Jeton | Valeur | Usage |
|---|---|---|
| `--succes-fond` | `#E6F4EA` | Fond des badges et bandeaux de succès. |
| `--succes-texte` | `#17603A` | Texte et icône de succès. |
| `--succes-bord` | `#9BD7B1` | Bordure de succès. |
| `--alerte-fond` | `#FFF3CD` | Fond des badges et bandeaux d'attention. |
| `--alerte-texte` | `#7A5200` | Texte et icône d'attention. |
| `--alerte-bord` | `#FFE08A` | Bordure d'attention. |
| `--danger-fond` | `#FDE2E1` | Fond des badges et bandeaux d'erreur. |
| `--danger-texte` | `#9B1C1C` | Texte et icône d'erreur. |
| `--danger-bord` | `#F0B4B4` | Bordure d'erreur. |
| `--info-fond` | `#E8F0FE` | Fond des badges et bandeaux d'information. |
| `--info-texte` | `#1D4ED8` | Texte et icône d'information. |
| `--info-bord` | `#B6CDFB` | Bordure d'information. |

Les anciennes couleurs `--green: #1f9d55`, `--red: #d64545` et `--blue: #2f6fdb` ne doivent pas être utilisées comme texte blanc sur fond coloré. Elles restent des couleurs d'accent ou de bordure, pas des paires texte/fond.

## 3. Contrastes vérifiés

Calculs effectués selon la formule de luminance relative WCAG 2.1.

| Combinaison | Rapport | Verdict | Usage autorisé |
|---|---:|---|---|
| `#FF7800` sur `#FFFFFF` | 2,65:1 | Échec | Décor uniquement. |
| `#FF7800` sur `#FDF2D4` | 2,37:1 | Échec | Décor uniquement. |
| `#E65600` sur `#FFFFFF` | 3,69:1 | Échec texte normal, OK grand texte/UI | Icônes, bordures, libellés >= 24 px ou >= 18,66 px gras. |
| `#E65600` sur `#FDF2D4` | 3,31:1 | Échec texte normal, OK UI | Icônes et bordures. |
| `#B84600` sur `#FFFFFF` | 5,37:1 | OK | Bouton primaire, liens. |
| `#B84600` sur `#FDF2D4` | 4,81:1 | OK | Liens et accents textuels sur crème. |
| `#B84600` sur `#FFF9EA` | 5,11:1 | OK | Liens et accents sur crème claire. |
| `#9E3C00` sur `#FFFFFF` | 6,77:1 | OK | Survol du bouton primaire. |
| `#4A1700` sur `#FDF2D4` | 13,32:1 | OK | Texte principal. |
| `#4A1700` sur `#FF7800` | 5,62:1 | OK | Texte brun sur aplat orange, alternative au texte blanc. |
| `#7A5A44` sur `#FDF2D4` | 5,58:1 | OK | Texte secondaire sur crème. |
| `#7A5A44` sur `#FFF9EA` | 5,93:1 | OK | Texte secondaire sur crème claire. |
| `#7A5A44` sur `#FFFFFF` | 6,23:1 | OK | Texte secondaire sur blanc. |
| `#7A7066` sur `#FFFFFF` | 4,84:1 | OK | Texte tertiaire sur blanc. |
| `#7A7066` sur `#FFF9EA` | 4,61:1 | OK | Texte tertiaire sur crème claire. |
| `#7A7066` sur `#FDF2D4` | 4,34:1 | Échec | À éviter sur le fond crème. |
| `#777777` sur `#FFFFFF` | 4,48:1 | Échec de peu | Ne pas utiliser pour du texte courant. |
| `#1f9d55` sur `#FFFFFF` | 3,49:1 | Échec texte normal | Icône ou grand texte uniquement. |
| `#d64545` sur `#FFFFFF` | 4,38:1 | Échec de peu | Préférer `--danger-texte` sur `--danger-fond`. |
| `#2f6fdb` sur `#FFFFFF` | 4,75:1 | OK | Information. |
| `#17603A` sur `#E6F4EA` | 6,67:1 | OK | Badge succès. |
| `#7A5200` sur `#FFF3CD` | 6,25:1 | OK | Badge attention. |
| `#9B1C1C` sur `#FDE2E1` | 6,65:1 | OK | Badge erreur. |
| `#1D4ED8` sur `#E8F0FE` | 5,85:1 | OK | Badge information. |

Un orange action plus clair a été écarté : il passait sur blanc mais échouait sur le fond crème (4,46:1). `--orange-action` (`#B84600`) reste la seule valeur retenue pour le texte et les boutons primaires.

### 3.1 Règles de décision

- **Bouton primaire :** fond `--orange-action`, texte blanc, survol `--orange-action-hover`. Le couple `#FF7800` + texte blanc est interdit.
- **Alternative de marque :** un aplat `--orange` peut porter du texte `--brun` (5,62:1), mais pas du blanc.
- **Onglet actif :** fond `--brun` et texte blanc, comme les catégories actives de l'accueil. Ne pas utiliser `--orange` avec texte blanc.
- **Texte secondaire :** `--doux` sur crème et crème claire ; `--muted` uniquement sur blanc ou `--creme-2`.
- **Sémantique :** toujours associer le texte foncé au fond clair de la même famille. Ne pas poser blanc sur `--green`, `--red` ou `--orange`.
- **Focus :** contour `3px solid var(--brun)` avec décalage `2px`. Sur fond brun, utiliser un contour clair `#FFF9EA`.

## 4. Typographie

Police unique pour les espaces opérationnels : `Montserrat`, avec `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` en secours. `Playfair Display` reste réservé aux pages éditoriales publiques ; le Partner Dashboard ne l'utilise pas.

| Rôle | Mobile | Bureau | Graisse | Interligne |
|---|---|---|---|---|
| Titre de page | 1,75 rem | 2,25 rem | 800 | 1,1 |
| Titre de section | 1,25 rem | 1,5 rem | 700 | 1,2 |
| Titre de carte | 1 rem | 1,05 rem | 700 | 1,3 |
| Corps | 0,95 rem | 1 rem | 400–500 | 1,5 |
| Texte compact | 0,85 rem | 0,875 rem | 400–600 | 1,4 |
| Légende | 0,78 rem | 0,82 rem | 500–600 | 1,35 |
| Micro-libellé | 0,7 rem | 0,72 rem | 700 | 1,2 |

Règles : casse normale pour les titres, majuscules réservées aux micro-libellés avec `letter-spacing: .04em` ; chiffres tabulaires pour les montants et compteurs ; pas de texte justifié ; pas de texte inférieur à 0,7 rem.

## 5. Espacement et mise en page

Échelle : `4, 8, 12, 16, 20, 24, 28, 32, 40, 48, 64` px.

| Jeton | Valeur | Usage |
|---|---|---|
| `--espace-1` | 4 px | Écart icône/texte. |
| `--espace-2` | 8 px | Groupe de contrôles. |
| `--espace-3` | 12 px | Padding compact. |
| `--espace-4` | 16 px | Padding standard mobile. |
| `--espace-5` | 20 px | Padding standard bureau. |
| `--espace-6` | 24 px | Séparation de sections. |
| `--espace-7` | 32 px | Grande séparation. |
| `--espace-8` | 40 px | Marge de page. |
| `--espace-9` | 48 px | Marge de page bureau. |

- Largeur maximale du Partner Dashboard : `1280 px`, avec contenu principal confortable autour de `960 px`.
- Largeur de lecture des formulaires : `640 px`.
- En-tête mobile : `56 px` minimum, avec zone sûre supérieure.
- Barre de navigation basse mobile : `64 px` minimum, avec zone sûre inférieure.
- Barre latérale bureau : `240 px`, fixe, avec contenu défilant indépendamment.
- Cible tactile : `44 px` minimum ; `48 px` pour les actions principales.

## 6. Rayons, ombres et mouvement

### 6.1 Rayons

`8 px` pour les petits contrôles, `10–12 px` pour les boutons et champs, `14–18 px` pour les cartes, `20–28 px` pour les blocs de tête, `999 px` pour les pastilles et boutons pilules.

### 6.2 Ombres

| Jeton | Valeur | Usage |
|---|---|---|
| `--ombre-1` | `0 2px 8px rgba(74, 23, 0, .06)` | Carte au repos. |
| `--ombre-2` | `0 8px 24px rgba(74, 23, 0, .08)` | Carte survolée, panneau. |
| `--ombre-3` | `0 16px 40px rgba(74, 23, 0, .12)` | Modale, panneau mobile. |
| `--ombre-cta` | `0 6px 18px rgba(255, 120, 0, .30)` | Bouton primaire, avec parcimonie. |

### 6.3 Mouvement

- Survol et focus : `150 ms`, `ease-out`.
- Apparition de panneau : `200 ms`, `ease-out`.
- Modale et feuille mobile : `250 ms`, `cubic-bezier(.2, .8, .2, 1)`.
- Respecter `prefers-reduced-motion: reduce` : supprimer translations et animations non essentielles.
- Ne pas animer les montants, les tableaux ni les alertes en continu.

## 7. Composants

### 7.1 Boutons

| Variante | Fond | Texte | Bordure | Usage |
|---|---|---|---|---|
| Primaire | `--orange-action` | `#FFFFFF` | `--orange-action` | Action principale unique par écran. |
| Secondaire | `#FFFFFF` | `--brun` | `--bord` | Actions courantes. |
| Sombre | `--brun` | `#FFFFFF` | `--brun` | Action forte secondaire, navigation. |
| Fantôme | Transparent | `--brun` | Transparent | Actions de ligne, fermeture. |
| Danger | `--danger-fond` | `--danger-texte` | `--danger-bord` | Annulation, archivage, retrait. |

Hauteur : `44 px` minimum, `48 px` pour la primaire. États : survol, focus visible, pressé, désactivé avec opacité `0.55` et curseur interdit, chargement avec libellé stable et indicateur.

### 7.2 Champs

- Fond blanc, bordure `--bord`, rayon `12 px`, hauteur `44–48 px`, texte `1rem` minimum pour éviter le zoom iOS.
- Libellé toujours visible au-dessus, pas seulement en placeholder.
- Aide sous le champ, erreur en `--danger-texte` avec icône et `aria-describedby`.
- Focus : bordure `--brun` et contour `3px` à `2px` de décalage.
- Recherche : icône à gauche, bouton d'effacement accessible à droite.

### 7.3 Cartes et indicateurs

- Carte : fond blanc, bordure `--bord`, rayon `16 px`, padding `16–20 px`.
- Indicateur : libellé `--doux`, valeur `1,5 rem` en `--brun` ou `--orange-action`, variation avec flèche et texte, jamais la couleur seule.
- Alerte : fond sémantique, bordure, icône, titre court, action unique.
- Badge de statut : fond sémantique, texte foncé, pastille ou icône ; ne pas coder l'état par la couleur seule.

### 7.4 Navigation

- Bureau : barre latérale brun foncé ou surface blanche avec en-tête brun ; élément actif sur fond `--brun` et texte blanc, ou liseré orange et fond crème.
- Mobile : barre supérieure avec sélecteur de boutique et barre basse à cinq entrées : Accueil, Commandes, Produits, Stock, Plus. Les autres modules sont dans « Plus ».
- Le sélecteur de boutique est toujours visible lorsque l'organisation en compte plusieurs.
- Un fil d'Ariane textuel est obligatoire dans les écrans profonds.

### 7.5 Tableaux et listes

- Bureau : tableau avec en-tête collant, lignes de `48 px` minimum, colonnes numériques alignées à droite, montants en chiffres tabulaires.
- Mobile : transformation en cartes ou lignes empilées ; ne jamais imposer un défilement horizontal pour les actions principales.
- Toujours prévoir un état vide, un état de chargement et un état d'erreur avec réessai.

### 7.6 Modales et feuilles

- Bureau : modale centrée, largeur maximale `560 px`, voile `--overlay`.
- Mobile : feuille depuis le bas, coins supérieurs arrondis, poignée visible, fermeture par bouton et par `Échap`.
- Focus piégé, retour du focus à l'élément déclencheur, titre relié par `aria-labelledby`.

### 7.7 Notifications

- Toast en bas au centre sur mobile, en bas à droite sur bureau, fond `--brun`, texte blanc, durée `4 s` pour un succès et persistante pour une erreur actionnable.
- `aria-live="polite"` pour les succès, `role="alert"` pour les erreurs bloquantes.
- Les notifications système push restent un complément, jamais le seul canal d'une alerte critique.

### 7.8 Graphiques

- Graphiques simples en barres ou courbes, sans dépendance lourde.
- Chaque graphique porte un titre, une période, une unité et une table de données accessible ou un résumé textuel.
- Ne pas utiliser la couleur seule pour distinguer les séries ; ajouter motif, libellé ou forme.

### 7.9 Icônes

- Font Awesome 6.5.1, comme l'existant.
- Icône décorative : `aria-hidden="true"`. Icône seule actionnable : `aria-label` obligatoire.
- Taille `16 px` dans le texte, `20 px` dans les boutons, `24 px` dans la navigation.
- Aucun emoji dans l'interface.

## 8. Responsive et adaptation

Points de rupture : `480 px`, `600 px`, `768 px`, `1024 px`, `1280 px`.

- Mobile d'abord : une colonne, actions principales accessibles au pouce, filtres en défilement horizontal.
- À partir de `768 px` : grille à deux colonnes pour les cartes et indicateurs.
- À partir de `1024 px` : barre latérale fixe, tableaux complets, panneaux latéraux.
- Les zones sûres iOS/Android sont respectées : `env(safe-area-inset-top)`, `env(safe-area-inset-bottom)`.
- Le clavier mobile ne doit pas masquer le champ actif ni le bouton de validation.
- Les libellés longs, montants élevés, noms de boutiques et références de commande doivent être testés en cas extrême ; prévoir troncature avec info-bulle ou passage à la ligne, jamais de débordement.

## 9. Écarts constatés dans l'existant

| Fichier | Constat | Décision pour le Partner Dashboard |
|---|---|---|
| `accueil.css` | `--orange` + texte blanc sur CTA et annonce ; ratio 2,65:1 | Ne pas reproduire. Utiliser `--orange-action` + blanc ou `--orange` + brun. |
| `admin.html` | `.btn.primary` et `nav.tabs button.sel` en orange + blanc | Remplacer par `--orange-action` + blanc ou `--brun` + blanc. |
| `vendeur.html` | En-tête orange + texte blanc ; badges `--red`, `--green` + blanc | En-tête brun, badges sémantiques foncés sur fond clair. |
| `admin.html`, `vendeur.html` | `--muted: #777` ou `#7a7066` sur crème | Utiliser `--doux` ou `--texte-3` sur crème. |
| `livreur.html` | Styles inline avec variables locales | Réutiliser les jetons communs, sans copier les valeurs. |
| `admin.html` | `--cream`/`--brown` dans `.rolechip` avec repli local | Utiliser `--creme` et `--brun`. |
| `index.html` | `theme-color` orange `#FF7800` | Pour le Partner Dashboard, `theme-color` brun `#4A1700`, comme l'administration. |

## 10. Bloc `:root` proposé

Ce bloc est la référence unique. Il ne doit pas être copié dans un fichier `tokens.css` séparé à ce stade.

```css
:root {
  /* Marque */
  --orange: #FF7800;
  --orange-fonce: #E65600;
  --orange-action: #B84600;
  --orange-action-hover: #9E3C00;
  --brun: #4A1700;

  /* Neutres */
  --creme: #FDF2D4;
  --creme-2: #FFF9EA;
  --bord: #EAD9B8;
  --doux: #7A5A44;
  --muted: #7A7066;
  --texte-3: #6F5A45;
  --surface: #FFFFFF;
  --surface-2: #FFF9EA;
  --surface-3: #FDF2D4;
  --overlay: rgba(0, 0, 0, .45);

  /* Sémantique */
  --succes-fond: #E6F4EA;
  --succes-texte: #17603A;
  --succes-bord: #9BD7B1;
  --alerte-fond: #FFF3CD;
  --alerte-texte: #7A5200;
  --alerte-bord: #FFE08A;
  --danger-fond: #FDE2E1;
  --danger-texte: #9B1C1C;
  --danger-bord: #F0B4B4;
  --info-fond: #E8F0FE;
  --info-texte: #1D4ED8;
  --info-bord: #B6CDFB;

  /* Typographie */
  --police: "Montserrat", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;

  /* Espacement */
  --espace-1: 4px;
  --espace-2: 8px;
  --espace-3: 12px;
  --espace-4: 16px;
  --espace-5: 20px;
  --espace-6: 24px;
  --espace-7: 32px;
  --espace-8: 40px;
  --espace-9: 48px;

  /* Rayons */
  --rayon-sm: 8px;
  --rayon-md: 12px;
  --rayon-lg: 16px;
  --rayon-xl: 20px;
  --rayon-2xl: 28px;
  --rayon-pilule: 999px;

  /* Ombres */
  --ombre-1: 0 2px 8px rgba(74, 23, 0, .06);
  --ombre-2: 0 8px 24px rgba(74, 23, 0, .08);
  --ombre-3: 0 16px 40px rgba(74, 23, 0, .12);
  --ombre-cta: 0 6px 18px rgba(255, 120, 0, .30);

  /* Mouvement */
  --duree-rapide: 150ms;
  --duree-moyenne: 200ms;
  --duree-lente: 250ms;
  --courbe: cubic-bezier(.2, .8, .2, 1);

  /* Mise en page */
  --largeur-dashboard: 1280px;
  --largeur-lecture: 640px;
  --hauteur-entete: 56px;
  --hauteur-nav-mobile: 64px;
  --largeur-sidebar: 240px;
}
```
