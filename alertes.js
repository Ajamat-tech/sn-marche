// Alertes SN MARKET : sonnerie forte dans l'application et abonnement Web Push.
// Utilisé par vendeur.html, admin.html et livreur.html.
(function () {
  const API_URL = (window.APP_CONFIG && window.APP_CONFIG.API_URL) || "";
  let token = null;
  let espace = null;
  let onMessage = null;
  let audioCtx = null;
  let sonActif = true;
  let pushActif = true;
  let enCours = false;
  let clePublique = null;

  try {
    const ancien = localStorage.getItem("vendeurSon");
    sonActif = localStorage.getItem("snSonActif") !== "off" && ancien !== "off";
    pushActif = localStorage.getItem("snPushActif") !== "off";
  } catch {}

  const $ = (id) => document.getElementById(id);
  const dire = (texte, erreur) => { if (typeof onMessage === "function") onMessage(texte, erreur); };
  const supporte = () => "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;

  function b64EnOctets(value) {
    const padding = "=".repeat((4 - (value.length % 4)) % 4);
    const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(base64);
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  }

  async function requete(methode, body, jeton = token) {
    if (!API_URL) throw new Error("Le service de notifications n'est pas configuré.");
    const r = await fetch(`${API_URL}/push-abonnement`, {
      method: methode,
      headers: { "Content-Type": "application/json", ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || "Service de notifications indisponible");
    return data;
  }

  async function cleVapid() {
    if (clePublique) return clePublique;
    const data = await requete("GET");
    if (!data.publicKey) throw new Error("Clé de notification absente");
    clePublique = data.publicKey;
    return clePublique;
  }

  async function enregistrement() {
    if (!("serviceWorker" in navigator)) return null;
    try {
      const existant = await navigator.serviceWorker.getRegistration("./");
      if (existant) return existant;
      await navigator.serviceWorker.register("./sw.js", { scope: "./", updateViaCache: "none" });
      return await navigator.serviceWorker.ready;
    } catch { return null; }
  }

  async function abonnementActuel() {
    const reg = await enregistrement();
    if (!reg || !reg.pushManager) return null;
    return await reg.pushManager.getSubscription();
  }

  async function synchroniser() {
    if (!token || !supporte() || Notification.permission !== "granted") return false;
    const reg = await enregistrement();
    if (!reg) return false;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const publique = b64EnOctets(await cleVapid());
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publique });
    }
    await requete("POST", { action: "enregistrer", subscription: sub.toJSON() });
    pushActif = true;
    try { localStorage.setItem("snPushActif", "on"); } catch {}
    await majBoutons();
    return true;
  }

  async function activerNotifications() {
    if (enCours) return;
    if (!supporte()) { dire("Ce navigateur ne gère pas les notifications push. Sur iPhone, ajoutez le site à l'écran d'accueil.", true); return; }
    enCours = true;
    try {
      const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
      if (permission !== "granted") {
        dire(permission === "denied" ? "Notifications bloquées. Autorisez-les dans les réglages du navigateur ou du téléphone." : "Notifications non autorisées.", true);
        return;
      }
      await synchroniser();
      dire("Notifications activées sur cet appareil");
    } catch (error) {
      dire((error && error.message) || "Impossible d'activer les notifications", true);
    } finally {
      enCours = false;
      await majBoutons();
    }
  }

  async function desactiverNotifications() {
    if (enCours) return;
    enCours = true;
    try {
      const sub = await abonnementActuel();
      if (sub) {
        await requete("POST", { action: "supprimer", endpoint: sub.endpoint }).catch(() => {});
        await sub.unsubscribe().catch(() => {});
      }
      pushActif = false;
      try { localStorage.setItem("snPushActif", "off"); } catch {}
      dire("Notifications désactivées sur cet appareil");
    } catch (error) {
      dire((error && error.message) || "Impossible de désactiver les notifications", true);
    } finally {
      enCours = false;
      await majBoutons();
    }
  }

  async function basculerNotifications() {
    if (!supporte()) { dire("Notifications non prises en charge par ce navigateur.", true); return; }
    if (Notification.permission === "granted") {
      const sub = await abonnementActuel();
      if (sub) {
        if (confirm("Désactiver les notifications SN MARKET sur cet appareil ?")) await desactiverNotifications();
        return;
      }
    }
    await activerNotifications();
  }

  function deverrouillerAudio() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch {}
  }

  function sonner() {
    if (!sonActif) return;
    try { navigator.vibrate?.([400, 120, 400, 120, 650]); } catch {}
    deverrouillerAudio();
    if (!audioCtx || audioCtx.state !== "running") return;
    try {
      const t0 = audioCtx.currentTime + 0.02;
      const master = audioCtx.createGain();
      master.gain.value = 0.82;
      const comp = audioCtx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 8;
      comp.attack.value = 0.003; comp.release.value = 0.18;
      master.connect(comp); comp.connect(audioCtx.destination);
      const notes = [
        [880, 0.00, 0.20], [1320, 0.22, 0.20], [1760, 0.44, 0.30],
        [880, 0.92, 0.20], [1320, 1.14, 0.20], [1760, 1.36, 0.30],
        [988, 1.84, 0.22], [1480, 2.08, 0.22], [1976, 2.32, 0.34],
      ];
      for (const [freq, decalage, duree] of notes) {
        const debut = t0 + decalage;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, debut);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.01, debut + duree);
        gain.gain.setValueAtTime(0.0001, debut);
        gain.gain.exponentialRampToValueAtTime(0.24, debut + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, debut + duree);
        osc.connect(gain); gain.connect(master);
        osc.start(debut); osc.stop(debut + duree + 0.03);
      }
    } catch {}
  }

  function majBoutonSon() {
    const bouton = $("soundBtn");
    if (!bouton) return;
    bouton.innerHTML = `<i class="fa-solid ${sonActif ? "fa-volume-high" : "fa-volume-xmark"}"></i>`;
    bouton.setAttribute("aria-pressed", String(sonActif));
    bouton.title = sonActif ? "Couper la sonnerie des alertes" : "Activer la sonnerie des alertes";
  }

  async function majBoutons() {
    majBoutonSon();
    const bouton = $("notifBtn");
    if (!bouton) return;
    const ok = supporte() && Notification.permission === "granted" && Boolean(await abonnementActuel().catch(() => null));
    bouton.innerHTML = `<i class="fa-solid ${ok ? "fa-bell" : "fa-bell-slash"}"></i>`;
    bouton.setAttribute("aria-pressed", String(ok));
    bouton.title = ok ? "Notifications push activées sur cet appareil" : "Activer les notifications sur cet appareil";
    bouton.disabled = !supporte() || !API_URL;
    bouton.classList.toggle("actif", ok);
  }

  function lierBoutons() {
    const son = $("soundBtn");
    if (son && !son.dataset.snAlerte) {
      son.dataset.snAlerte = "1";
      son.addEventListener("click", () => {
        sonActif = !sonActif;
        try { localStorage.setItem("snSonActif", sonActif ? "on" : "off"); } catch {}
        majBoutonSon();
        if (sonActif) { deverrouillerAudio(); setTimeout(sonner, 40); dire("Sonnerie des alertes activée"); }
        else dire("Sonnerie des alertes coupée");
      });
    }
    const notif = $("notifBtn");
    if (notif && !notif.dataset.snAlerte) {
      notif.dataset.snAlerte = "1";
      notif.addEventListener("click", () => { basculerNotifications(); });
    }
    majBoutons();
  }

  function configurer(options) {
    token = options && options.token ? options.token : null;
    espace = options && options.espace ? options.espace : null;
    onMessage = options && options.onMessage ? options.onMessage : null;
    lierBoutons();
    if (pushActif && token && supporte() && Notification.permission === "granted") synchroniser().catch(() => {});
  }

  async function deconnecter() {
    const jeton = token;
    try {
      const sub = await abonnementActuel();
      if (sub) {
        await requete("POST", { action: "supprimer", endpoint: sub.endpoint }, jeton).catch(() => {});
        await sub.unsubscribe().catch(() => {});
      }
    } catch {}
    token = null;
    espace = null;
    await majBoutons();
  }

  ["pointerdown", "touchstart", "keydown"].forEach((ev) =>
    document.addEventListener(ev, deverrouillerAudio, { passive: true })
  );

  window.SNMAlerte = {
    configurer,
    deconnecter,
    sonner,
    activerNotifications,
    desactiverNotifications,
    estSonActif: () => sonActif,
    estPushActif: () => pushActif,
    espace: () => espace,
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", lierBoutons);
  else lierBoutons();
})();
