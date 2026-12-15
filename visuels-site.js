/* Applique le logo configuré dans l'administration aux pages publiques. */
(function () {
  "use strict";
  var CFG = window.APP_CONFIG || {};
  var API = CFG.API_URL || "";
  var IMAGE = /^(https:\/\/[^\s<>"']+|images\/[A-Za-z0-9_.\/-]+\.(png|webp|jpe?g|svg))$/i;
  function sur(u) { return typeof u === "string" && IMAGE.test(u) && u.indexOf("..") === -1; }
  function appliquer(c) {
    var v = c && c.visuels; if (!v) return;
    if (sur(v.logo)) document.querySelectorAll("img[data-logo]").forEach(function (img) { img.src = v.logo; });
    if (sur(v.logo_sombre)) document.querySelectorAll("img[data-logo-sombre]").forEach(function (img) { img.src = v.logo_sombre; });
  }
  try { var cache = JSON.parse(localStorage.getItem("snm_contenu") || "null"); if (cache) appliquer(cache); } catch (e) { /* ignoré */ }
  if (!API || API.indexOf("TON-PROJECT-REF") !== -1) return;
  fetch(API + "/contenu-site").then(function (r) { return r.ok ? r.json() : null; })
    .then(function (c) {
      if (!c) return;
      try { localStorage.setItem("snm_contenu", JSON.stringify(c)); } catch (e) { /* ignoré */ }
      appliquer(c);
    }).catch(function () { /* on garde le logo déjà affiché */ });
})();
