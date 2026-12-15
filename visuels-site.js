/* Applique le logo configuré dans l'administration aux pages publiques. */
(function () {
  "use strict";
  var CFG = window.APP_CONFIG || {};
  var API = CFG.API_URL || "";
  var IMAGE = /^(https:\/\/[^\s<>"']+|images\/[A-Za-z0-9_.\/-]+\.(png|webp|jpe?g|svg))$/i;
  function sur(u) { return typeof u === "string" && IMAGE.test(u) && u.indexOf("..") === -1; }
  function telLisible(v) {
    var n = String(v || "").replace(/\D/g, "");
    if (n.length === 12 && n.indexOf("221") === 0) return "+221 " + n.slice(3, 5) + " " + n.slice(5, 8) + " " + n.slice(8, 10) + " " + n.slice(10);
    return String(v || "").trim();
  }
  function appliquer(c) {
    var v = c && c.visuels;
    if (v) {
      if (sur(v.logo)) document.querySelectorAll("img[data-logo]").forEach(function (img) { img.src = v.logo; });
      if (sur(v.logo_sombre)) document.querySelectorAll("img[data-logo-sombre]").forEach(function (img) { img.src = v.logo_sombre; });
    }
    var ct = c && c.contact;
    if (ct) {
      var wa = String(ct.whatsapp_partenaires || "").replace(/\D/g, "");
      if (wa) document.querySelectorAll('[data-contact="whatsapp"]').forEach(function (n) {
        n.textContent = telLisible(wa); if (n.tagName === "A") n.href = "https://wa.me/" + wa;
      });
      var tel = String(ct.telephone || "").trim();
      if (tel) document.querySelectorAll('[data-contact="telephone"]').forEach(function (n) {
        n.textContent = telLisible(tel); if (n.tagName === "A") n.href = "tel:" + tel.replace(/[^\d+]/g, "");
      });
      var mail = String(ct.email || "").trim();
      if (mail) document.querySelectorAll('[data-contact="email"]').forEach(function (n) {
        n.textContent = mail; if (n.tagName === "A") n.href = "mailto:" + mail;
      });
    }
    var ed = c && c.legal && c.legal.editeur;
    if (ed) document.querySelectorAll("[data-editeur]").forEach(function (n) { n.textContent = ed; });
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
