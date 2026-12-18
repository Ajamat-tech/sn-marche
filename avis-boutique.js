(function () {
  "use strict";
  var API = (window.APP_CONFIG && window.APP_CONFIG.API_URL) || "";
  var zone = document.getElementById("avisBoutique");
  if (!zone || !API || API.indexOf("TON-PROJECT-REF") !== -1) return;
  var affiche = "";

  function slugCourant() {
    var p = "";
    try { p = new URLSearchParams(location.search).get("b") || ""; } catch (e) { /* ignoré */ }
    if (p) return p.trim().toLowerCase();
    try { return (localStorage.getItem("sn_boutique_slug") || "").trim().toLowerCase(); } catch (e) { return ""; }
  }

  function dateFr(iso) {
    var d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
  }

  function afficher(liste) {
    zone.textContent = "";
    var avis = (Array.isArray(liste) ? liste : []).filter(function (x) {
      var note = Number(x && x.note);
      return x && Number.isInteger(note) && note >= 1 && note <= 5 && typeof x.commentaire === "string" && x.commentaire.trim();
    }).slice(0, 20);
    if (!avis.length) { zone.hidden = true; return; }

    var entete = document.createElement("div");
    entete.className = "avis-entete";
    var titre = document.createElement("h2");
    titre.id = "avisBoutiqueTitre";
    var icone = document.createElement("i");
    icone.className = "fa-regular fa-comment-dots";
    icone.setAttribute("aria-hidden", "true");
    titre.appendChild(icone);
    titre.appendChild(document.createTextNode(" Avis des clients"));
    var compte = document.createElement("span");
    compte.className = "avis-compte";
    compte.textContent = avis.length === 1 ? "1 commentaire publié" : avis.length + " commentaires publiés";
    entete.appendChild(titre);
    entete.appendChild(compte);
    zone.appendChild(entete);

    var ul = document.createElement("ul");
    ul.className = "avis-liste";
    avis.forEach(function (a) {
      var li = document.createElement("li");
      li.className = "avis-item";

      var haut = document.createElement("div");
      haut.className = "avis-item-top";
      var etoiles = document.createElement("span");
      etoiles.className = "avis-etoiles";
      etoiles.setAttribute("role", "img");
      etoiles.setAttribute("aria-label", "Note : " + a.note + " sur 5");
      for (var i = 1; i <= 5; i += 1) {
        var et = document.createElement("i");
        et.className = i <= a.note ? "fa-solid fa-star on" : "fa-regular fa-star";
        et.setAttribute("aria-hidden", "true");
        etoiles.appendChild(et);
      }
      haut.appendChild(etoiles);

      var date = dateFr(a.date);
      if (date) {
        var t = document.createElement("time");
        t.className = "avis-date";
        if (typeof a.date === "string") t.dateTime = a.date;
        t.textContent = date;
        haut.appendChild(t);
      }
      li.appendChild(haut);

      var texte = document.createElement("p");
      texte.className = "avis-texte";
      texte.textContent = a.commentaire.trim().slice(0, 500);
      li.appendChild(texte);
      ul.appendChild(li);
    });
    zone.appendChild(ul);
    zone.hidden = false;
  }

  function charger() {
    var slug = slugCourant();
    if (!slug || slug === affiche) return;
    affiche = slug;
    zone.hidden = true;
    fetch(API + "/avis-boutique?b=" + encodeURIComponent(slug), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : { avis: [] }; })
      .then(function (d) { if (affiche === slug) afficher(d && d.avis); })
      .catch(function () { if (affiche === slug) { affiche = ""; zone.hidden = true; } });
  }

  charger();
  var info = document.getElementById("shopInfo");
  if (info && window.MutationObserver) new MutationObserver(charger).observe(info, { childList: true, subtree: true, characterData: true });
})();
