// Contenu du site : valeurs par defaut, validation et fusion. Aucune dependance Deno (testable avec Node).

export type Garantie = { icone: string; titre: string; texte: string };
export type Categorie = { code: string; libelle: string; icone: string; actif: boolean; image: string };
export type Visuel = { url: string; alt: string };
export type Affiche = Visuel & { action: string };

export const SECTIONS = ["annonce", "accueil", "categories", "contact", "legal", "visuels"] as const;
export type Section = typeof SECTIONS[number];

export const DEFAUTS = {
  annonce: { actif: false, texte: "", lien: "", libelle_lien: "" },
  accueil: {
    messages: [
      "Dalal ak jàmm sur SN Market !",
      "Teranga : ici, on vous reçoit comme à la maison.",
      "Mode, tech, beauté, alimentation : tout est à portée de main.",
      "Le marché vient à vous, où que vous soyez au Sénégal.",
      "Soutenez les boutiques de chez nous.",
      "Aujourd'hui, offrez-vous quelque chose qui vous ressemble.",
      "Faites votre marché sans quitter votre canapé.",
    ],
    defilant: ["Mode", "Téléphones", "Électroménager", "Beauté", "Alimentation", "Livraison au Sénégal", "Wave", "Orange Money"],
    garanties: [
      { icone: "fa-shield-halved", titre: "Achats sécurisés", texte: "Prix et stock vérifiés" },
      { icone: "fa-truck-fast", titre: "Livraison au Sénégal", texte: "Zones de Dakar et au-delà" },
      { icone: "fa-mobile-screen-button", titre: "Wave et Orange Money", texte: "Paiement simple" },
    ] as Garantie[],
    vendre_titre: "Vous avez une boutique ?",
    vendre_texte: "Rejoignez SN Market : vous gérez votre catalogue, vos prix et vos commandes, et vous encaissez directement vos paiements.",
  },
  categories: [
    { code: "mode", libelle: "Mode & Accessoires", icone: "fa-shirt", actif: true, image: "images/accueil/cat-mode.webp" },
    { code: "tech", libelle: "Téléphones & Tech", icone: "fa-mobile-screen-button", actif: true, image: "images/accueil/cat-tech.webp" },
    { code: "beaute", libelle: "Beauté & Parfums", icone: "fa-spray-can-sparkles", actif: true, image: "images/accueil/cat-beaute.webp" },
    { code: "electromenager", libelle: "Électroménager", icone: "fa-blender", actif: true, image: "images/accueil/cat-electromenager.webp" },
    { code: "alimentation", libelle: "Alimentation & Épicerie", icone: "fa-basket-shopping", actif: true, image: "images/accueil/cat-alimentation.webp" },
    { code: "maison", libelle: "Maison & Bureau", icone: "fa-couch", actif: true, image: "" },
    { code: "bebe", libelle: "Bébé/Enfants & Jouets", icone: "fa-baby", actif: true, image: "" },
    { code: "sante", libelle: "Santé & Bien-être", icone: "fa-heart-pulse", actif: true, image: "" },
    { code: "sports", libelle: "Sports & Loisirs", icone: "fa-futbol", actif: true, image: "" },
    { code: "bricolage", libelle: "Bricolage / Auto & Énergie", icone: "fa-screwdriver-wrench", actif: true, image: "" },
  ] as Categorie[],
  contact: { whatsapp_partenaires: "221762063629", telephone: "", email: "" },
  legal: { editeur: "", forme_juridique: "", ninea: "", rccm: "" },
  visuels: { logo: "", logo_sombre: "", bannieres: [] as Visuel[], portraits: [] as Visuel[], affiches: [] as Affiche[] },
};

const ICONE = /^fa-[a-z0-9]+(-[a-z0-9]+)*$/;
const CODE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const IMAGE = /^(https:\/\/[^\s<>"']+|images\/[A-Za-z0-9_.\/-]+\.(png|webp|jpe?g|svg))$/i;
const ACTION = /^(boutiques|vendre|cat:[a-z0-9-]{1,30}|shop:[a-z0-9-]{1,60})$/;
const CHIFFRES = /^\d{8,15}$/;
const EMAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;
const TEL = /^[0-9 +().-]{6,25}$/;

type Res = { ok: true; valeur: unknown } | { ok: false; erreur: string };
const ko = (erreur: string): Res => ({ ok: false, erreur });
const ok = (valeur: unknown): Res => ({ ok: true, valeur });

/** Texte court : chaine nettoyee, sans balise, longueur bornee. Retourne null si invalide. */
export function texte(v: unknown, max: number, requis = false): string | null {
  if (v === undefined || v === null) return requis ? null : "";
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim();
  if (/[<>]/.test(t)) return null;
  if (t.length > max) return null;
  if (requis && !t) return null;
  return t;
}

/** Lien autorise : page du site (relative) ou https. Jamais javascript:, data:, etc. */
export function lienSur(v: string): boolean {
  if (!v) return true;
  if (/^https:\/\/[^\s<>"']+$/.test(v)) return true;
  return /^[A-Za-z0-9_.\/#?=&-]+$/.test(v) && !v.startsWith("//") && !/^[a-z]+:/i.test(v);
}

function imageUrl(v: unknown): string | null {
  if (v === undefined || v === null) return "";
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!t) return "";
  if (t.length > 400 || t.includes("..") || !IMAGE.test(t)) return null;
  return t;
}

function listeVisuels(v: unknown, min: number, max: number, nom: string): Visuel[] | string {
  if (!Array.isArray(v)) return `${nom} : liste attendue`;
  if (v.length < min) return `${nom} : au moins ${min} visuel(s)`;
  if (v.length > max) return `${nom} : ${max} visuels maximum`;
  const out: Visuel[] = [];
  for (const x of v) {
    const url = imageUrl(x?.url), alt = texte(x?.alt, 120);
    if (url === null || !url || alt === null) return `${nom} : adresse d'image et description obligatoires`;
    out.push({ url, alt });
  }
  return out;
}

function listeAffiches(v: unknown): Affiche[] | string {
  const l = listeVisuels(v, 0, 12, "Affiches"); if (typeof l === "string") return l;
  const out: Affiche[] = [];
  for (let i = 0; i < l.length; i++) {
    const action = texte(v[i]?.action, 80, true);
    if (action === null || !ACTION.test(action)) return "Affiches : lien invalide (boutiques, vendre, cat:code ou shop:slug)";
    out.push({ ...l[i], action });
  }
  return out;
}

function liste(v: unknown, min: number, max: number, maxLen: number, nom: string): string[] | string {
  if (!Array.isArray(v)) return `${nom} : liste attendue`;
  const out: string[] = [];
  for (const x of v) {
    const t = texte(x, maxLen);
    if (t === null) return `${nom} : texte invalide ou trop long (${maxLen} caracteres max)`;
    if (t) out.push(t);
  }
  if (out.length < min) return `${nom} : au moins ${min} ligne(s)`;
  if (out.length > max) return `${nom} : ${max} lignes maximum`;
  return out;
}

export function validerSection(cle: string, v: unknown): Res {
  // deno-lint-ignore no-explicit-any
  const b: any = v;
  if (!b || typeof b !== "object" || Array.isArray(b) && cle !== "categories") return ko("Donnees invalides");
  switch (cle) {
    case "annonce": {
      if (typeof b.actif !== "boolean") return ko("Annonce : actif doit etre vrai ou faux");
      const t = texte(b.texte, 140), l = texte(b.lien, 200), ll = texte(b.libelle_lien, 30);
      if (t === null || l === null || ll === null) return ko("Annonce : texte invalide ou trop long");
      if (!lienSur(l)) return ko("Annonce : le lien doit etre une adresse https ou une page du site");
      if (b.actif && !t) return ko("Annonce : un texte est obligatoire pour l'activer");
      if (l && !ll) return ko("Annonce : indiquez le texte du bouton du lien");
      return ok({ actif: b.actif, texte: t, lien: l, libelle_lien: ll });
    }
    case "accueil": {
      const m = liste(b.messages, 1, 12, 120, "Messages d'accueil"); if (typeof m === "string") return ko(m);
      const d = liste(b.defilant, 3, 12, 40, "Bandeau defilant"); if (typeof d === "string") return ko(d);
      if (!Array.isArray(b.garanties) || b.garanties.length !== 3) return ko("Engagements : exactement 3 attendus");
      const g: Garantie[] = [];
      for (const x of b.garanties) {
        const ic = texte(x?.icone, 40, true), ti = texte(x?.titre, 40, true), tx = texte(x?.texte, 80, true);
        if (ic === null || ti === null || tx === null || !ICONE.test(ic)) return ko("Engagements : icone, titre (40) et texte (80) obligatoires");
        g.push({ icone: ic, titre: ti, texte: tx });
      }
      const vt = texte(b.vendre_titre, 80, true), vx = texte(b.vendre_texte, 240, true);
      if (vt === null || vx === null) return ko("Bloc « Vous avez une boutique ? » : titre (80) et texte (240) obligatoires");
      return ok({ messages: m, defilant: d, garanties: g, vendre_titre: vt, vendre_texte: vx });
    }
    case "categories": {
      if (!Array.isArray(b)) return ko("Categories : liste attendue");
      if (b.length < 1 || b.length > 12) return ko("Categories : de 1 a 12");
      const vus = new Set<string>(), out: Categorie[] = [];
      for (const x of b) {
        const code = texte(x?.code, 30, true), lib = texte(x?.libelle, 40, true), ic = texte(x?.icone, 40, true);
        if (code === null || lib === null || ic === null || !CODE.test(code) || !ICONE.test(ic) || typeof x.actif !== "boolean")
          return ko("Categories : code (a-z, 0-9, tirets), nom (40) et icone obligatoires");
        if (vus.has(code)) return ko(`Categories : code « ${code} » en double`);
        const image = x?.image === undefined
          ? (DEFAUTS.categories.find((c) => c.code === code)?.image || "")
          : imageUrl(x.image);
        if (image === null) return ko("Categories : adresse d'image invalide");
        vus.add(code); out.push({ code, libelle: lib, icone: ic, actif: x.actif, image });
      }
      if (!out.some((c) => c.actif)) return ko("Categories : au moins une categorie doit etre affichee");
      return ok(out);
    }
    case "contact": {
      const w = texte(b.whatsapp_partenaires, 25, true)?.replace(/[ +]/g, "") ?? null;
      const t = texte(b.telephone, 25), e = texte(b.email, 120);
      if (w === null || !CHIFFRES.test(w)) return ko("WhatsApp : chiffres uniquement avec l'indicatif, par exemple 221762063629");
      if (t === null || (t && !TEL.test(t))) return ko("Telephone invalide");
      if (e === null || (e && !EMAIL.test(e))) return ko("E-mail invalide");
      return ok({ whatsapp_partenaires: w, telephone: t, email: e });
    }
    case "legal": {
      const e = b.editeur === undefined ? "" : texte(b.editeur, 80);
      const f = texte(b.forme_juridique, 80), n = texte(b.ninea, 40), r = texte(b.rccm, 40);
      if (e === null || f === null || n === null || r === null) return ko("Mentions legales : texte invalide ou trop long");
      return ok({ editeur: e, forme_juridique: f, ninea: n, rccm: r });
    }
    case "visuels": {
      if (!b || typeof b !== "object" || Array.isArray(b)) return ko("Visuels : donnees invalides");
      const logo = imageUrl(b.logo), logo_sombre = imageUrl(b.logo_sombre);
      if (logo === null || logo_sombre === null) return ko("Logo : adresse d'image invalide");
      const bannieres = listeVisuels(b.bannieres, 0, 8, "Bannieres"); if (typeof bannieres === "string") return ko(bannieres);
      const portraits = listeVisuels(b.portraits, 0, 8, "Portraits"); if (typeof portraits === "string") return ko(portraits);
      const affiches = listeAffiches(b.affiches); if (typeof affiches === "string") return ko(affiches);
      return ok({ logo, logo_sombre, bannieres, portraits, affiches });
    }
    default: return ko("Section inconnue");
  }
}

const ANCIENS_LIBELLES: Record<string, string> = {
  mode: "Mode",
  tech: "Téléphones et tech",
  beaute: "Beauté",
  alimentation: "Alimentation",
};

function normCat(v: string): string {
  return String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Complete une ancienne liste de categories avec les 10 univers de l'accueil. */
function harmoniserCategories(liste: Categorie[]): Categorie[] {
  const canoniques = DEFAUTS.categories;
  const parCode = new Map(liste.map((c) => [c.code, c]));
  if (canoniques.every((c) => parCode.has(c.code))) return liste;

  const utilises = new Set<string>();
  function trouver(c: Categorie): Categorie | undefined {
    const direct = parCode.get(c.code);
    if (direct) { utilises.add(c.code); return direct; }
    const libelle = normCat(c.libelle);
    const alias = liste.find((x) => !utilises.has(x.code) && normCat(x.libelle) === libelle);
    if (alias) { utilises.add(alias.code); return alias; }
    return undefined;
  }

  const out: Categorie[] = canoniques.map((c) => {
    const ancien = trouver(c);
    if (!ancien) return { ...c };
    const libelle = ANCIENS_LIBELLES[c.code] === ancien.libelle ? c.libelle : ancien.libelle;
    return { ...ancien, code: c.code, libelle };
  });
  liste.forEach((c) => { if (!utilises.has(c.code)) out.push({ ...c }); });
  return out;
}

/** Fusionne les lignes de la base avec les valeurs par defaut ; une ligne invalide est ignoree. */
export function fusionner(lignes: { cle: string; valeur: unknown }[]) {
  // deno-lint-ignore no-explicit-any
  const out: any = structuredClone(DEFAUTS);
  for (const l of lignes ?? []) {
    if (!(SECTIONS as readonly string[]).includes(l.cle)) continue;
    const r = validerSection(l.cle, l.valeur);
    if (r.ok) out[l.cle] = l.cle === "categories" ? harmoniserCategories(r.valeur as Categorie[]) : r.valeur;
  }
  return out as typeof DEFAUTS;
}
