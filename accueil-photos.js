// Photos, bannières et messages de la page d'accueil (kit graphique SN Market).
// Pour ajouter un visuel : déposer le fichier dans images/accueil/ puis ajouter une ligne ci-dessous.
// BANNIERES : format paysage 16/9 (ordinateur). PORTRAITS : format 4/5 (téléphone).
// AFFICHES : action = "boutiques" | "vendre" | "cat:<mode|tech|electromenager|beaute|alimentation>" | "shop:<slug>".
window.SNM_BANNIERES = [
  { src: "images/accueil/banniere-hero-dakar.webp", alt: "SN Market : toutes les boutiques, un seul marché. Cliente souriante avec des sacs de courses devant le monument de la Renaissance africaine" },
  { src: "images/accueil/banniere-livraison.webp", alt: "SN Market : commandez en un clic, livré partout au Sénégal" },
  { src: "images/accueil/banniere-vitrine.webp", alt: "SN Market : mode, tech, beauté et alimentation au meilleur prix" }
];
window.SNM_PORTRAITS = [
  { src: "images/accueil/affiche-lancement-dakar.webp", alt: "SN Market : toutes les boutiques, un seul marché" },
  { src: "images/accueil/affiche-multi-categories.webp", alt: "SN Market : tout ce dont vous avez besoin, au meilleur prix" },
  { src: "images/accueil/affiche-sombre-premium.webp", alt: "SN Market : le shopping nouvelle génération au Sénégal" },
  { src: "images/accueil/affiche-pop-geometrique.webp", alt: "SN Market : vos boutiques préférées, livrées chez vous" }
];
window.SNM_AFFICHES = [
  { src: "images/accueil/affiche-mode-wax.webp", alt: "Mode, wax et tendances", action: "cat:mode" },
  { src: "images/accueil/affiche-high-tech.webp", alt: "High-tech et électroménager", action: "cat:tech" },
  { src: "images/accueil/affiche-beaute.webp", alt: "Beauté et soins naturels", action: "cat:beaute" },
  { src: "images/accueil/affiche-ventes-flash.webp", alt: "Ventes flash", action: "boutiques" },
  { src: "images/accueil/affiche-partenaire-commander.webp", alt: "Maison Casa : comment commander sur SN Market", action: "shop:maison-casa" },
  { src: "images/accueil/affiche-partenaire-pack.webp", alt: "Maison Casa : le pack mensuel", action: "shop:maison-casa" },
  { src: "images/accueil/affiche-vendez.webp", alt: "Vendez sur SN Market : ouvrez votre boutique", action: "vendre" },
  { src: "images/accueil/affiche-lancement-dakar.webp", alt: "SN Market : lancement à Dakar", action: "boutiques" }
];
// Messages de bienvenue tirés au hasard (le premier est aléatoire à chaque visite).
window.SNM_MOTS = [
  "Dalal ak jàmm sur SN Market !",
  "Teranga : ici, on vous reçoit comme à la maison.",
  "Mode, tech, beauté, alimentation : tout est à portée de main.",
  "Le marché vient à vous, où que vous soyez au Sénégal.",
  "Soutenez les boutiques de chez nous.",
  "Aujourd'hui, offrez-vous quelque chose qui vous ressemble.",
  "Faites votre marché sans quitter votre canapé."
];
