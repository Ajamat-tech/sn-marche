/* Préparation des images de boutique côté navigateur : recadrage, redimensionnement, compression WebP.
   Le serveur vérifie quand même le vrai format et la taille (900 Ko maximum). */
(function () {
  "use strict";
  var FORMATS = {
    logo: { largeur: 480, hauteur: 480, mode: "contain" },      // carré, sans rognage
    banniere: { largeur: 1200, hauteur: 400, mode: "cover" },   // paysage 3:1, recadrée
    document: { largeur: 1600, hauteur: 1600, mode: "contain", max: 1400 * 1024, qualites: [0.86, 0.78, 0.7, 0.62] }   // pièce d'identité lisible
  };
  var MAX_SORTIE = 850 * 1024;
  var MAX_ENTREE = 15 * 1024 * 1024;

  function ouvrirImage(fichier) {
    if (window.createImageBitmap) return createImageBitmap(fichier);
    return new Promise(function (ok, ko) {
      var url = URL.createObjectURL(fichier), img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); ok(img); };
      img.onerror = function () { URL.revokeObjectURL(url); ko(new Error("Image illisible")); };
      img.src = url;
    });
  }
  function versBlob(canvas, type, qualite) {
    return new Promise(function (ok) { canvas.toBlob(ok, type, qualite); });
  }
  function versDataUrl(blob) {
    return new Promise(function (ok, ko) {
      var r = new FileReader();
      r.onload = function () { ok(String(r.result)); };
      r.onerror = function () { ko(new Error("Lecture impossible")); };
      r.readAsDataURL(blob);
    });
  }

  /** fichier -> { base64, apercu, octets, type } prêt à envoyer à la fonction boutique-media. */
  async function preparer(fichier, nomFormat) {
    var f = FORMATS[nomFormat];
    if (!f) throw new Error("Format inconnu");
    if (!fichier || !/^image\//.test(fichier.type)) throw new Error("Choisissez une image (JPEG, PNG ou WebP)");
    if (fichier.size > MAX_ENTREE) throw new Error("Image trop lourde (15 Mo maximum)");
    var src;
    try { src = await ouvrirImage(fichier); } catch (e) { throw new Error("Image illisible : essayez un fichier JPEG, PNG ou WebP"); }
    var w = src.width, h = src.height;
    var echelle = f.mode === "cover" ? Math.max(f.largeur / w, f.hauteur / h) : Math.min(f.largeur / w, f.hauteur / h, 1);
    var dw = Math.round(w * echelle), dh = Math.round(h * echelle);
    var c = document.createElement("canvas");
    c.width = f.mode === "cover" ? f.largeur : dw; c.height = f.mode === "cover" ? f.hauteur : dh;
    var ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, Math.round((c.width - dw) / 2), Math.round((c.height - dh) / 2), dw, dh);
    var qualites = f.qualites || [0.86, 0.78, 0.7, 0.6, 0.5, 0.4], blob = null, maxSortie = f.max || MAX_SORTIE;
    for (var i = 0; i < qualites.length; i++) {
      blob = await versBlob(c, "image/webp", qualites[i]);
      if (!blob || blob.type !== "image/webp") {             // navigateur sans export WebP : JPEG sur fond blanc
        var c2 = document.createElement("canvas"); c2.width = c.width; c2.height = c.height;
        var x2 = c2.getContext("2d"); x2.fillStyle = "#fff"; x2.fillRect(0, 0, c2.width, c2.height); x2.drawImage(c, 0, 0);
        blob = await versBlob(c2, "image/jpeg", qualites[i]);
      }
      if (blob && blob.size <= maxSortie) break;
    }
    if (!blob || blob.size > maxSortie) throw new Error("Image trop détaillée : choisissez-en une plus simple");
    var url = await versDataUrl(blob);
    return { base64: url.slice(url.indexOf(",") + 1), apercu: url, octets: blob.size, type: blob.type };
  }

  window.SNMMedias = { preparer: preparer, FORMATS: FORMATS };
})();
