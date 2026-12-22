// Banc d'essai : exécute la copie des fonctions Edge (Deno.serve) préparée par tests/prepare.sh,
// avec une base et un stockage simulés.
export const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k", TOKEN_SECRET: "secret-de-test", ALLOW_ANY_ORIGIN: "1", PIN_PEPPER: "poivre-de-test" };
const handlers = [];
globalThis.Deno = { env: { get: (k) => ENV[k] }, serve: (h) => handlers.push(h) };

class Q {
  constructor(db, t) { this.db = db; this.t = t; this.f = []; this.op = "select"; this.ord = null; this.single = false; }
  select(c, o) { if (o?.count && o?.head) this.cnt = true; return this; }
  eq(k, v) { this.f.push((r) => r[k] === v); return this; }
  lt(k, v) { this.f.push((r) => r[k] != null && r[k] < v); return this; }
  is(k, v) { this.f.push((r) => (r[k] ?? null) === v); return this; }
  or(expr) { const conds = expr.split(",").map((c) => { const [k, op, ...v] = c.split("."); const val = v.join("."); return (r) => op === "is" ? (r[k] ?? null) === null : r[k] === val; }); this.f.push((r) => conds.some((c) => c(r))); return this; }
  upsert(p, o) { this.op = "upsert"; this.pay = p; this.key = o?.onConflict ?? "id"; return this; }
  limit() { return this; }
  gte(k, v) { this.f.push((r) => r[k] >= v); return this; }
  in(k, vs) { this.f.push((r) => vs.includes(r[k])); return this; }
  order(k) { this.ord = k; return this; }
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
    let out = [...m]; if (this.ord) out.sort((a, b) => a[this.ord] - b[this.ord]);
    out = out.map((r) => ({ ...r }));   // comme la vraie base : des copies
    return { data: this.single ? (out[0] ?? null) : out, error: null };
  }
}
export function nouvelleBase() {
  const db = { unique: { comptes: ["login"], demandes_acces: [] }, t: {}, files: new Set(), rpcs: [], rpcErreur: null };
  db.from = (t) => new Q(db, t);
  db.rpc = async (n, a) => { db.rpcs.push([n, a]); return db.rpcErreur ? { data: null, error: { message: db.rpcErreur } } : { data: { slug: "x", nom_public: "X", comptes_desactives: 1 }, error: null }; };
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
