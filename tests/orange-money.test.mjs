// Orange Money par boutique : chaque boutique n'expose que son numéro et son QR code ; seul l'admin change le QR code.
import assert from "node:assert/strict";
import fs from "node:fs";
import { png } from "./harness.mjs";
process.env.MAINJS = process.argv[2];
const { server, mock, auth } = await import("./server.ts");
process.env.SUPABASE_URL = "https://x.supabase.co";
await new Promise((r) => server.listen(9050, r));
const t = mock.tables;
const call = async (n, body, token) => {
  const r = await fetch("http://localhost:9050/functions/v1/" + n, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, b: await r.json() };
};
const A = t.boutiques[0], QR_A = "images/qr-orange-money.png";
Object.assign(A, { om_numero: "770000001", om_qr_path: QR_A });
const B = { ...A, id: crypto.randomUUID(), slug: "autre", nom_public: "Autre", om_numero: "780000002", om_qr_path: null, ordre: 2 };
const C = { ...A, id: crypto.randomUUID(), slug: "rien", nom_public: "Rien", om_numero: null, om_qr_path: null, ordre: 3 };
t.boutiques.push(B, C);
const compte = { id: crypto.randomUUID(), login: "v", nom: "V", role: "staff", actif: true, boutique_id: B.id }; t.comptes.push(compte);
const V = await auth.signActeur({ sub: compte.id, nom: "V", role: "staff", boutique_id: B.id });
const ADMIN = await auth.signActeur({ sub: "root", nom: "Admin", role: "admin" });
const om = async () => Object.fromEntries((await call("catalogue")).b.boutiques.map((b) => [b.slug, [b.om_numero, b.om_qr]]));

assert.deepEqual(await om(), { "maison-casa": ["770000001", QR_A], autre: ["780000002", null], rien: [null, null] });

// Le vendeur ne change pas un moyen d'encaissement, et ne voit pas ce réglage
const data = png(400);
let r = await call("boutique-media", { action: "om_qr", data }, V);
assert.deepEqual([r.s, r.b.code, B.om_qr_path], [403, "reserve_admin", null]);
assert.equal((await call("boutique-media", { action: "om_qr_retirer" }, V)).s, 403);
assert.equal("om_qr" in (await call("boutique-media", null, V)).b, false);
assert.equal((await call("boutique-media", { action: "om_qr", data }, null)).s, 401);

// L'admin l'envoie pour une seule boutique, avec trace dans le journal
r = await call("boutique-media", { action: "om_qr", data, boutique_id: B.id }, ADMIN);
assert.equal(r.s, 201, JSON.stringify(r.b));
assert.match(r.b.url, /boutiques-medias\/autre\/omqr-[0-9a-f-]{36}\.png$/);
assert.deepEqual(await om(), { "maison-casa": ["770000001", QR_A], autre: ["780000002", r.b.url], rien: [null, null] });
assert.equal((await call(`boutique-media?boutique_id=${B.id}`, null, ADMIN)).b.om_qr, r.b.url);
let j = t.journal.at(-1);
assert.deepEqual([j.action, j.boutique_id, j.organisation_id, j.avant.om_qr, j.apres.om_qr], ["media.om_qr", B.id, B.organisation_id, null, r.b.url]);
assert.equal((await call("boutique-media", { action: "om_qr", data: Buffer.from("<svg>".padEnd(400)).toString("base64"), boutique_id: B.id }, ADMIN)).s, 415);
r = await call("boutique-media", { action: "om_qr_retirer", boutique_id: B.id }, ADMIN);
assert.deepEqual([r.s, (await om()).autre[1]], [200, null]);

// Site : aucun numéro ni QR code en dur
for (const f of ["main.js", "boutique.html"]) {
  const s = fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
  assert.doesNotMatch(s, /qr-orange-money|OM_NUMBER|7840\d{5}/, f);
}
console.log("orange-money.test OK");
process.exit(0);
