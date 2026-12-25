// Banc d'essai : exécute la copie des fonctions Edge (Deno.serve) préparée par tests/prepare.sh,
// avec une base et un stockage simulés.
export const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k", TOKEN_SECRET: "secret-de-test", ALLOW_ANY_ORIGIN: "1", PIN_PEPPER: "poivre-de-test" };
const handlers = [];
globalThis.Deno = { env: { get: (k) => ENV[k] }, serve: (h) => handlers.push(h) };

class Q {
  constructor(db, t) { this.db = db; this.t = t; this.f = []; this.op = "select"; this.ord = []; this.single = false; }
  select(c, o) { (this.db.selects ??= []).push([this.t, c]); this.cols = c; if (o?.count && o?.head) this.cnt = true; return this; }
  eq(k, v) { this.f.push((r) => r[k] === v); return this; }
  lt(k, v) { this.f.push((r) => r[k] != null && r[k] < v); return this; }
  is(k, v) { this.f.push((r) => (r[k] ?? null) === v); return this; }
  or(expr) { const conds = expr.split(",").map((c) => { const [k, op, ...v] = c.split("."); const val = v.join("."); return (r) => op === "is" ? (r[k] ?? null) === null : r[k] === val; }); this.f.push((r) => conds.some((c) => c(r))); return this; }
  upsert(p, o) { this.op = "upsert"; this.pay = p; this.key = o?.onConflict ?? "id"; return this; }
  limit(n) { this.max = n; return this; }
  range(a, b) { this.plage = [a, b]; return this; }
  gte(k, v) { this.f.push((r) => r[k] >= v); return this; }
  in(k, vs) { this.f.push((r) => vs.includes(r[k])); return this; }
  order(k, o) { this.ord.push([k, o?.ascending === false ? -1 : 1]); return this; }
  insert(p) { this.op = "insert"; this.pay = p; return this; }
  update(p) { this.op = "update"; this.pay = p; return this; }
  delete() { this.op = "delete"; return this; }
  maybeSingle() { this.single = true; return this; }
  then(res, rej) { return Promise.resolve(this.run()).then(res, rej); }
  run() {
    const rows = (this.db.t[this.t] ??= []);
    const m = rows.filter((r) => this.f.every((f) => f(r)));
    if (this.op === "insert") { for (const k of (this.db.unique?.[this.t] ?? [])) if (rows.some((r) => r[k] === this.pay[k])) return { data: null, error: { code: "23505", message: "duplicate" } }; if (this.t === "livreurs_dossiers" && rows.some((r) => r.telephone === this.pay.telephone && r.statut !== "archive")) return { data: null, error: { code: "23505", message: "duplicate" } }; if (this.t === "demandes_acces" && rows.some((r) => r.compte_id === this.pay.compte_id && r.permission === this.pay.permission && r.statut === (this.pay.statut ?? "en_attente") && (this.pay.statut ?? "en_attente") === "en_attente")) return { data: null, error: { code: "23505", message: "duplicate" } }; const row = { id: crypto.randomUUID(), statut: this.t === "demandes_acces" ? "en_attente" : undefined, created_at: new Date().toISOString(), ...this.pay }; rows.push(row); return { data: [row], error: null }; }
    if (this.op === "upsert") { const ex = rows.find((r) => r[this.key] === this.pay[this.key]); if (ex) Object.assign(ex, this.pay); else rows.push({ ...this.pay }); return { data: [this.pay], error: null }; }
    if (this.op === "update") { m.forEach((r) => Object.assign(r, this.pay)); return { data: m, error: null }; }
    if (this.op === "delete") { this.db.t[this.t] = rows.filter((r) => !m.includes(r)); return { data: m, error: null }; }
    if (this.cnt) return { data: null, count: m.length, error: null };
    let out = [...m];
    if (this.ord.length) out.sort((a, b) => { for (const [k, sens] of this.ord) if (a[k] !== b[k]) return a[k] == null ? 1 : b[k] == null ? -1 : (a[k] < b[k] ? -1 : 1) * sens; return 0; });
    if (this.plage) out = out.slice(this.plage[0], this.plage[1] + 1);
    out = out.slice(0, Math.min(this.max ?? 1000, 1000));   // comme PostgREST : 1000 lignes au plus par réponse
    out = out.map((r) => ({ ...r }));   // comme la vraie base : des copies
    if (this.db.projeter && this.cols && this.cols !== "*") out = out.map((r) => Object.fromEntries(this.cols.split(",").map((c) => [c.trim(), r[c.trim()] ?? null])));   // colonnes demandées seulement
    return { data: this.single ? (out[0] ?? null) : out, error: null };
  }
}
export function nouvelleBase() {
  const db = { unique: { comptes: ["login"], demandes_acces: [] }, t: {}, files: new Set(), rpcs: [], rpcErreur: null };
  db.from = (t) => new Q(db, t);
  db.rpc = async (n, a) => {
    db.rpcs.push([n, a]);
    if (db.rpcErreur) return { data: null, error: { code: db.rpcErreurCode ?? "P0001", message: db.rpcErreur } };
    const maintenant = new Date().toISOString();
    if (n === "creer_organisation_proprietaire") {
      const comptes = (db.t.comptes ??= []);
      const organisations = (db.t.organisations ??= []);
      const membres = (db.t.membres_organisation ??= []);
      if (comptes.some((c) => c.login === a.p_login)) return { data: null, error: { code: "23505", message: "LOGIN_EXISTANT" } };
      const organisation = {
        id: crypto.randomUUID(), nom: a.p_nom, type: a.p_type, statut: a.p_statut,
        telephone: a.p_telephone ?? null, email: a.p_email ?? null, adresse: a.p_adresse ?? null,
        ville: a.p_ville ?? null, pays: a.p_pays ?? "SN", metadata: a.p_metadata ?? {},
        created_at: maintenant, updated_at: maintenant,
      };
      const compte = {
        id: crypto.randomUUID(), login: a.p_login, nom: a.p_nom_proprietaire, role: "partner",
        pin_salt: a.p_pin_salt, pin_hash: a.p_pin_hash, actif: true, pin_a_changer: true,
        token_version: 0, boutique_id: null, equipe_role: null, derniere_connexion: null,
      };
      const membre = {
        id: crypto.randomUUID(), organisation_id: organisation.id, compte_id: compte.id,
        role: "proprietaire", actif: true, created_at: maintenant,
      };
      if (db.rpcErreurApresMutation) return { data: null, error: { code: "P0001", message: "ERREUR_SIMULEE" } };
      organisations.push(organisation); comptes.push(compte); membres.push(membre);
      return { data: { organisation_id: organisation.id, compte_id: compte.id, membre_id: membre.id, login: compte.login, nom: compte.nom }, error: null };
    }
    if (n === "supprimer_compte_partenaire") {
      const comptes = (db.t.comptes ??= []);
      const membres = (db.t.membres_organisation ??= []);
      const journal = (db.t.journal ??= []);
      const compte = comptes.find((c) => c.id === a.p_compte_id);
      if (!compte) return { data: null, error: { code: "P0002", message: "COMPTE_INTROUVABLE" } };
      if (compte.role !== "partner") return { data: null, error: { code: "P0001", message: "COMPTE_NON_PARTENAIRE" } };
      if (String(a.p_confirmation ?? "").trim().toLowerCase() !== String(compte.login).toLowerCase()) {
        return { data: null, error: { code: "22023", message: "CONFIRMATION_INCORRECTE" } };
      }
      const appartenances = membres.filter((m) => m.compte_id === a.p_compte_id);
      for (const m of appartenances) {
        if (m.role === "proprietaire" && m.actif === true && !membres.some((m2) => m2.organisation_id === m.organisation_id && m2.id !== m.id && m2.role === "proprietaire" && m2.actif === true)) {
          return { data: null, error: { code: "P0001", message: "DERNIER_PROPRIETAIRE_ACTIF" } };
        }
      }
      if ((compte.derniere_connexion !== null && compte.derniere_connexion !== undefined) || journal.some((j) => j.acteur_id === a.p_compte_id || (j.ressource === "compte" && j.ressource_id === a.p_compte_id))) {
        return { data: null, error: { code: "P0001", message: "HISTORIQUE_PRESENT" } };
      }
      const organisations = [...new Set(appartenances.map((m) => m.organisation_id))];
      db.t.membres_organisation = membres.filter((m) => m.compte_id !== a.p_compte_id);
      db.t.comptes = comptes.filter((c) => c.id !== a.p_compte_id);
      return { data: { compte_id: a.p_compte_id, login: compte.login, nom: compte.nom, organisations }, error: null };
    }
    return { data: { slug: "x", nom_public: "X", comptes_desactives: 1 }, error: null };
  };
  db.storage = { from: (bucket) => ({
    upload: async (p) => { db.files.add(bucket + "/" + p); return { error: null }; },
    remove: async (ps) => { ps.forEach((p) => db.files.delete(bucket + "/" + p)); return { error: null }; },
    createSignedUrl: async (p) => ({ data: { signedUrl: "https://x.supabase.co/storage/v1/object/sign/" + bucket + "/" + p + "?token=t" }, error: null }),
    list: async (prefix) => ({ data: [...db.files].filter((f) => f.startsWith(bucket + "/" + prefix + "/")).map((f) => ({ name: f.split("/").pop() })), error: null }),
  }) };
  globalThis.__fakeDb = db;
  return db;
}
export async function charger(fonction) {
  handlers.length = 0;
  await import(`./functions/${fonction}/index.ts?${Math.random()}`);
  return handlers[0];
}
export async function jeton(acteur) {
  const { signActeur } = await import("./functions/_shared/auth.ts");
  return signActeur(acteur);
}
export const appel = (h, methode, url, jetonStr, corps) => h(new Request("https://x.supabase.co/functions/v1/" + url, {
  method: methode, headers: { ...(jetonStr ? { authorization: "Bearer " + jetonStr } : {}), "content-type": "application/json" },
  body: corps === undefined ? undefined : (typeof corps === "string" ? corps : JSON.stringify(corps)),
}));
// Fichiers de test
export const png = (n = 600) => { const o = new Uint8Array(n); o.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); return Buffer.from(o).toString("base64"); };
