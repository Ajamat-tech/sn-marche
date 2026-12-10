// Aides pour les produits créés par les vendeurs.
export const slug = (s: string): string =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

export const TAILLE_IMAGE_MAX = 700 * 1024;

/** Type réel d'une image d'après ses premiers octets (le type annoncé par le client n'est pas cru). */
export function detecterImage(o: Uint8Array): { ext: string; mime: string } | null {
  if (o.length > 12 && o[0] === 0x52 && o[1] === 0x49 && o[2] === 0x46 && o[3] === 0x46
    && o[8] === 0x57 && o[9] === 0x45 && o[10] === 0x42 && o[11] === 0x50) return { ext: "webp", mime: "image/webp" };
  if (o.length > 3 && o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (o.length > 8 && o[0] === 0x89 && o[1] === 0x50 && o[2] === 0x4e && o[3] === 0x47) return { ext: "png", mime: "image/png" };
  return null;
}

/** Image acceptée pour un produit : fichier du dépôt (images/…) ou image envoyée par CETTE boutique. */
export function imageAutorisee(img: string, supabaseUrl: string, slugBoutique: string): boolean {
  if (/^images\/[A-Za-z0-9._\/-]+$/.test(img) && !img.includes("..")) return true;
  const prefixe = `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/produits-images/${slugBoutique}/`;
  return img.startsWith(prefixe) && /^[0-9a-f-]{36}\.(webp|jpg|png)$/.test(img.slice(prefixe.length));
}
