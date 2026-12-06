export let tables: Record<string, any[]> = { commandes: [], login_attempts: [], produits: [], parametres: [{cle:"frais_zone_a",valeur:1000},{cle:"frais_zone_b",valeur:1500}], acces: [], comptes: [], journal: [] };
export const reset = (seed: any[]) => { tables = { commandes: [], login_attempts: [], produits: seed.map(p => ({ disponible: true, actif: true, ...p })), parametres: [{cle:"frais_zone_a",valeur:1000},{cle:"frais_zone_b",valeur:1500}], acces: [], comptes: [], journal: [] }; };
const pk: Record<string,string> = { commandes: "id", produits: "id", parametres: "cle", acces: "role", login_attempts: "id", comptes: "id", journal: "id" };
let seq = 0;
class Q {
  op = "select"; payload: any; filters: ((r:any)=>boolean)[] = []; opts: any = {}; _order: any; _limit = 1e9; _res: any; opt2: any;
  constructor(public t: string) {}
  select(_c?: string, o?: any) { if (this.op === "select") this.opts = o ?? {}; return this; }
  insert(p: any) { const r: any = { created_at: new Date().toISOString(), ...(this.t === "commandes" ? { statut: "nouvelle" } : {}), ...p };
    if (this.t === "comptes" || this.t === "journal") r.id = this.t === "comptes" ? "uuid-" + (++seq) : ++seq;
    if (this.t === "comptes" && tables.comptes.some(x => x.login === r.login)) { this._res = { error: { code: "23505", message: "dup" } }; return this; }
    if (this.t === "comptes") { r.actif ??= true; r.derniere_connexion ??= null; }
    if (tables[this.t].some(x => pk[this.t] !== "id" || this.t !== "login_attempts" ? x[pk[this.t]] === r[pk[this.t]] && this.t !== "login_attempts" : false)) this._res = { error: { code: "23505", message: "dup" } };
    else { tables[this.t].push(r); this._res = { data: [{ ...r }], error: null }; } return this; }
  upsert(p: any, o: any) { const rows = Array.isArray(p) ? p : [p]; const k = pk[this.t];
    for (const r of rows) {
      if (this.t === "produits" && tables.produits.some(x => x.name === r.name && x.id !== r.id)) { this._res = { error: { code: "23505", message: "dup" } }; return this; }
      const i = tables[this.t].findIndex(x => x[k] === r[k]); if (i >= 0) Object.assign(tables[this.t][i], r); else tables[this.t].push({ ...r });
    } this._res = { error: null }; return this; }
  update(p: any) { this.op = "update"; this.payload = p; return this; }
  delete() { this.op = "delete"; return this; }
  eq(k: string, v: any) { this.filters.push(r => r[k] === v); return this; }
  gte(k: string, v: any) { this.filters.push(r => r[k] >= v); return this; }
  order(k: string, o: any) { this._order = [k, o?.ascending !== false]; return this; }
  limit(n: number) { this._limit = n; return this; }
  then(res: any, rej?: any) { return Promise.resolve(this.run()).then(res, rej); }
  run() {
    if (this._res) return this._res;
    const m = tables[this.t].filter(r => this.filters.every(f => f(r)));
    if (this.op === "update") { m.forEach(r => Object.assign(r, this.payload)); return { data: m.map(r => ({ ...r })), error: null }; }
    if (this.op === "delete") { tables[this.t] = tables[this.t].filter(r => !m.includes(r)); return { error: null }; }
    if (this.opts.count) return { count: m.length, error: null };
    let out = [...m]; if (this._order) { const [k, asc] = this._order; out.sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * (asc ? 1 : -1)); }
    return { data: out.slice(0, this._limit).map(r => ({ ...r })), error: null };
  }
}
export const createClient = () => ({ from: (t: string) => new Q(t) });
