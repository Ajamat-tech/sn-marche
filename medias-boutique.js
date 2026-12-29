/* Préparation des images de boutique côté navigateur : recadrage, redimensionnement, compression WebP.
   Le serveur vérifie quand même le vrai format et la taille (900 Ko maximum). */
(function () {
  "use strict";
  var FORMATS = {
    logo: { largeur: 480, hauteur: 480, mode: "contain", ajuster: true, libelle: "le logo", aide: "Cadrez le logo dans le carré. Le fond transparent est conservé." },      // carré, sans rognage
    banniere: { largeur: 1200, hauteur: 400, mode: "cover", ajuster: true, libelle: "la bannière", aide: "Déplacez l’image pour choisir la partie visible. Le cadre est en format paysage." },   // paysage 3:1, recadrée
    logo_plateforme: { largeur: 960, hauteur: 360, mode: "contain", fixe: true, ajuster: true, libelle: "le logo de la plateforme", aide: "Cadrez le logo dans le bandeau. Le fond transparent est conservé." },
    banniere_accueil: { largeur: 1600, hauteur: 900, mode: "cover", ajuster: true, libelle: "la bannière d’accueil", aide: "Déplacez l’image pour choisir la partie visible. Le cadre est en 16/9." },
    portrait_accueil: { largeur: 960, hauteur: 1200, mode: "cover", ajuster: true, libelle: "la bannière portrait", aide: "Déplacez l’image pour choisir la partie visible. Le cadre est en 4/5 pour le téléphone." },
    affiche_accueil: { largeur: 960, hauteur: 1200, mode: "cover", ajuster: true, libelle: "l’affiche", aide: "Déplacez l’image pour choisir la partie visible. Le cadre est en 4/5." },
    categorie_accueil: { largeur: 640, hauteur: 480, mode: "cover", ajuster: true, libelle: "la photo de la catégorie", aide: "Déplacez l’image pour choisir la partie visible. Le cadre est en 4/3." },
    qr_paiement: { largeur: 900, hauteur: 1200, mode: "contain", qualites: [0.95, 0.9, 0.86] },   // QR code net, envoyé tel quel
    produit: { largeur: 900, hauteur: 900, mode: "cover", max: 250 * 1024, qualites: [0.82, 0.74, 0.66, 0.56, 0.46, 0.36] },   // photo produit : carré centré, léger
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

  function dessiner(ctx, src, largeur, hauteur, f, options) {
    var o = options || {};
    var zoom = Math.min(3, Math.max(0.5, Number(o.zoom) || 1));
    var base = f.mode === "cover" ? Math.max(largeur / src.width, hauteur / src.height) : Math.min(largeur / src.width, hauteur / src.height, 1);
    var dw = src.width * base * zoom, dh = src.height * base * zoom;
    var maxX = Math.max(0, (dw - largeur) / 2), maxY = Math.max(0, (dh - hauteur) / 2);
    var x = (largeur - dw) / 2 + Math.max(-1, Math.min(1, Number(o.x) || 0)) * maxX;
    var y = (hauteur - dh) / 2 + Math.max(-1, Math.min(1, Number(o.y) || 0)) * maxY;
    ctx.drawImage(src, x, y, dw, dh);
    return { maxX: maxX, maxY: maxY, dw: dw, dh: dh };
  }

  function verifierFichier(fichier) {
    if (!fichier || !/^image\//.test(fichier.type)) throw new Error("Choisissez une image (JPEG, PNG ou WebP)");
    if (fichier.size > MAX_ENTREE) throw new Error("Image trop lourde (15 Mo maximum)");
  }

  /** fichier -> { base64, apercu, octets, type } prêt à envoyer à la fonction boutique-media. */
  async function preparer(fichier, nomFormat, options) {
    var f = FORMATS[nomFormat];
    if (!f) throw new Error("Format inconnu");
    verifierFichier(fichier);
    var src;
    try { src = await ouvrirImage(fichier); } catch (e) { throw new Error("Image illisible : essayez un fichier JPEG, PNG ou WebP"); }
    var c = document.createElement("canvas");
    if (f.mode === "cover" || f.fixe) {
      c.width = f.largeur; c.height = f.hauteur;
    } else {
      var echelle = Math.min(f.largeur / src.width, f.hauteur / src.height, 1);
      c.width = Math.round(src.width * echelle); c.height = Math.round(src.height * echelle);
    }
    var ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    dessiner(ctx, src, c.width, c.height, f, options);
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

  var STYLE = '' +
    '.snm-ajust{position:fixed;inset:0;z-index:10000;background:rgba(30,16,8,.62);display:flex;align-items:center;justify-content:center;padding:14px;font-family:Montserrat,Arial,sans-serif}' +
    '.snm-ajust *{box-sizing:border-box}' +
    '.snm-ajust-carte{width:min(560px,100%);max-height:calc(100dvh - 28px);overflow:auto;background:#FFF7E8;color:#4A1700;border-radius:18px;box-shadow:0 24px 70px rgba(0,0,0,.35);padding:18px}' +
    '.snm-ajust-tete{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:4px}' +
    '.snm-ajust-tete h3{margin:0;font-size:1.12rem}' +
    '.snm-ajust-x{border:1px solid #EAD9B8;background:#fff;color:#4A1700;border-radius:10px;width:36px;height:36px;cursor:pointer}' +
    '.snm-ajust-aide{margin:0 0 10px;color:#7a5a46;font-size:.82rem;line-height:1.4}' +
    '.snm-ajust-apercu{border:1px solid #EAD9B8;border-radius:12px;overflow:hidden;background-color:#f2e8d7;background-image:linear-gradient(45deg,#e7dbc7 25%,transparent 25%),linear-gradient(-45deg,#e7dbc7 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e7dbc7 75%),linear-gradient(-45deg,transparent 75%,#e7dbc7 75%);background-size:18px 18px;background-position:0 0,0 9px,9px -9px,-9px 0}' +
    '.snm-ajust-apercu canvas{display:block;width:100%;height:auto;max-height:310px;object-fit:contain;touch-action:none;cursor:grab}' +
    '.snm-ajust-apercu canvas.snm-ajust-logo{width:100%;max-width:340px;max-height:none;margin:0 auto}' +
    '.snm-ajust-apercu canvas:active{cursor:grabbing}' +
    '.snm-ajust-reglage{display:grid;grid-template-columns:86px 1fr 52px;align-items:center;gap:8px;margin-top:10px;font-size:.82rem;font-weight:600}' +
    '.snm-ajust-reglage input{width:100%;accent-color:#FF7800}' +
    '.snm-ajust-reglage output{text-align:right;font-variant-numeric:tabular-nums;color:#7a5a46}' +
    '.snm-ajust-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:16px}' +
    '.snm-ajust-actions button{border-radius:10px;padding:10px 14px;font:inherit;font-weight:700;cursor:pointer}' +
    '.snm-ajust-reset{background:#fff;border:1px solid #EAD9B8;color:#4A1700;margin-right:auto}' +
    '.snm-ajust-annuler{background:#fff;border:1px solid #EAD9B8;color:#4A1700}' +
    '.snm-ajust-ok{background:#FF7800;border:1px solid #FF7800;color:#fff}' +
    '.snm-ajust-ok:disabled{opacity:.55;cursor:wait}' +
    '.snm-ajust-err{min-height:1.2em;margin:8px 0 0;color:#b3261e;font-size:.8rem}' +
    '@media(max-width:520px){.snm-ajust{padding:8px}.snm-ajust-carte{padding:14px;border-radius:14px}.snm-ajust-reglage{grid-template-columns:76px 1fr 46px}}';

  function ouvrirAjusteur(fichier, nom, f) {
    return new Promise(function (resolve) {
      var ancien = document.querySelector(".snm-ajust");
      if (ancien) ancien.remove();
      var style = document.createElement("style"); style.textContent = STYLE; document.head.appendChild(style);
      var overlay = document.createElement("div");
      overlay.className = "snm-ajust";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.setAttribute("aria-labelledby", "snmAjustTitre");
      var ratio = f.hauteur / f.largeur;
      overlay.innerHTML = '<div class="snm-ajust-carte">' +
        '<div class="snm-ajust-tete"><h3 id="snmAjustTitre">Ajuster ' + (f.libelle || "l’image") + '</h3><button type="button" class="snm-ajust-x" aria-label="Fermer"><i class="fa-solid fa-xmark"></i></button></div>' +
        '<p class="snm-ajust-aide">' + (f.aide || "Déplacez l’image pour choisir la partie visible.") + '</p>' +
        '<div class="snm-ajust-apercu"><canvas' + (nom === "logo" ? ' class="snm-ajust-logo"' : '') + ' width="600" height="' + Math.round(600 * ratio) + '" aria-label="Aperçu à ajuster"></canvas></div>' +
        '<label class="snm-ajust-reglage">Zoom<input type="range" min="' + (f.mode === "contain" ? 80 : 100) + '" max="250" step="1" value="100" data-r="zoom" /><output>100 %</output></label>' +
        '<label class="snm-ajust-reglage">Horizontal<input type="range" min="-100" max="100" step="1" value="0" data-r="x" /><output>0</output></label>' +
        '<label class="snm-ajust-reglage">Vertical<input type="range" min="-100" max="100" step="1" value="0" data-r="y" /><output>0</output></label>' +
        '<p class="snm-ajust-err" role="status"></p>' +
        '<div class="snm-ajust-actions"><button type="button" class="snm-ajust-reset">Réinitialiser</button><button type="button" class="snm-ajust-annuler">Annuler</button><button type="button" class="snm-ajust-ok">Utiliser cette image</button></div>' +
        '</div>';
      document.body.appendChild(overlay);
      var ancienOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = "hidden";
      var canvas = overlay.querySelector("canvas"), ctx = canvas.getContext("2d");
      var options = { zoom: 1, x: 0, y: 0 };
      var pan = { maxX: 0, maxY: 0 };
      var glisser = null;
      var boutonOk = overlay.querySelector(".snm-ajust-ok");
      var err = overlay.querySelector(".snm-ajust-err");
      function regler(nomReglage, valeur) {
        options[nomReglage] = valeur;
        var input = overlay.querySelector('[data-r="' + nomReglage + '"]');
        input.value = String(Math.round(valeur * 100));
        input.nextElementSibling.textContent = nomReglage === "zoom" ? input.value + " %" : input.value;
      }
      function dessinerApercu() {
        if (!src) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        pan = dessiner(ctx, src, canvas.width, canvas.height, f, options);
      }
      function majDepuisSliders() {
        options.zoom = Number(overlay.querySelector('[data-r=zoom]').value) / 100;
        options.x = Number(overlay.querySelector('[data-r=x]').value) / 100;
        options.y = Number(overlay.querySelector('[data-r=y]').value) / 100;
        overlay.querySelectorAll(".snm-ajust-reglage").forEach(function (label) {
          var input = label.querySelector("input"), out = label.querySelector("output");
          out.textContent = input.dataset.r === "zoom" ? input.value + " %" : input.value;
        });
        dessinerApercu();
      }
      var src;
      ouvrirImage(fichier).then(function (image) {
        src = image; dessinerApercu();
      }).catch(function () { err.textContent = "Image illisible : essayez un JPEG, PNG ou WebP."; boutonOk.disabled = true; });
      overlay.querySelectorAll("input[type=range]").forEach(function (input) { input.addEventListener("input", majDepuisSliders); });
      canvas.addEventListener("pointerdown", function (e) {
        if (!pan.maxX && !pan.maxY) return;
        glisser = { x: e.clientX, y: e.clientY, ox: options.x, oy: options.y, w: canvas.getBoundingClientRect().width };
        canvas.setPointerCapture(e.pointerId);
      });
      canvas.addEventListener("pointermove", function (e) {
        if (!glisser) return;
        var facteur = canvas.width / Math.max(1, glisser.w);
        if (pan.maxX) options.x = Math.max(-1, Math.min(1, glisser.ox + (e.clientX - glisser.x) * facteur / pan.maxX));
        if (pan.maxY) options.y = Math.max(-1, Math.min(1, glisser.oy + (e.clientY - glisser.y) * facteur / pan.maxY));
        regler("x", options.x); regler("y", options.y); dessinerApercu();
      });
      canvas.addEventListener("pointerup", function () { glisser = null; });
      canvas.addEventListener("pointercancel", function () { glisser = null; });
      overlay.querySelector(".snm-ajust-reset").addEventListener("click", function () {
        options = { zoom: 1, x: 0, y: 0 };
        overlay.querySelectorAll("input[type=range]").forEach(function (input) {
          input.value = input.dataset.r === "zoom" ? "100" : "0";
          input.nextElementSibling.textContent = input.dataset.r === "zoom" ? "100 %" : "0";
        });
        dessinerApercu();
      });
      function fermer(image) {
        overlay.remove(); style.remove(); document.documentElement.style.overflow = ancienOverflow;
        document.removeEventListener("keydown", touche);
        resolve(image);
      }
      function touche(e) { if (e.key === "Escape") fermer(null); }
      document.addEventListener("keydown", touche);
      overlay.querySelector(".snm-ajust-x").addEventListener("click", function () { fermer(null); });
      overlay.querySelector(".snm-ajust-annuler").addEventListener("click", function () { fermer(null); });
      overlay.addEventListener("click", function (e) { if (e.target === overlay) fermer(null); });
      boutonOk.addEventListener("click", function () {
        boutonOk.disabled = true; boutonOk.textContent = "Préparation…"; err.textContent = "";
        preparer(fichier, nom, options).then(function (image) { fermer(image); }).catch(function (e) {
          boutonOk.disabled = false; boutonOk.textContent = "Utiliser cette image"; err.textContent = e.message;
        });
      });
      setTimeout(function () { boutonOk.focus(); }, 0);
    });
  }

  /** Ouvre l'ajusteur pour un logo ou une bannière, puis renvoie l'image prête à envoyer. */
  function ajuster(fichier, nomFormat) {
    var f = FORMATS[nomFormat];
    if (!f) return Promise.reject(new Error("Format inconnu"));
    try { verifierFichier(fichier); } catch (e) { return Promise.reject(e); }
    if (!f.ajuster) return preparer(fichier, nomFormat);
    return ouvrirAjusteur(fichier, nomFormat, f);
  }

  window.SNMMedias = { preparer: preparer, ajuster: ajuster, FORMATS: FORMATS };
})();
