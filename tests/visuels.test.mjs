import assert from "node:assert/strict";
import { nouvelleBase, charger, jeton, appel, png } from "./harness.mjs";

const db = nouvelleBase();
const adm = await jeton({ sub: "root", nom: "Ajamat", role: "admin" });
const h = await charger("admin-visuels");
const post = (t, c) => appel(h, "POST", "admin-visuels", t, c);

assert.equal((await post(null, { action: "image", type: "logo", data: png() })).status, 401);
assert.equal((await post(adm, { action: "image", type: "inconnu", data: png() })).status, 400);
assert.equal((await post(adm, { action: "image", type: "logo", data: "pas du base64 !" })).status, 400);
assert.equal((await post(adm, { action: "image", type: "logo", data: png(950 * 1024) })).status, 413);
assert.equal((await post(adm, { action: "image", type: "logo", data: Buffer.from("<svg onload=alert(1)>".padEnd(300, " ")).toString("base64") })).status, 415);

let r = await post(adm, { action: "image", type: "logo", data: png() });
assert.equal(r.status, 201);
const logo = (await r.json()).url;
assert.match(logo, /^https:\/\/x\.supabase\.co\/storage\/v1\/object\/public\/boutiques-medias\/_plateforme\/logo-[0-9a-f-]{36}\.png$/);
assert.ok([...db.files].some((f) => f.startsWith("boutiques-medias/_plateforme/logo-")));

r = await post(adm, { action: "image", type: "banniere", data: png(700) });
assert.equal(r.status, 201);
const ban = (await r.json()).url;
assert.match(ban, /\/_plateforme\/banniere-[0-9a-f-]{36}\.png$/);

r = await post(adm, { action: "image", type: "categorie", data: png(650) });
assert.equal(r.status, 201);
const photoCategorie = (await r.json()).url;
assert.match(photoCategorie, /\/_plateforme\/categorie-[0-9a-f-]{36}\.png$/);
assert.ok([...db.files].some((f) => f.startsWith("boutiques-medias/_plateforme/categorie-")));

assert.equal((await post(adm, { action: "supprimer", url: "https://evil.test/x.png" })).status, 400);
assert.equal((await post(adm, { action: "supprimer", url: logo })).status, 200);
assert.ok(![...db.files].some((f) => f.endsWith(logo.split("/").pop())));
assert.equal((await post(adm, { action: "supprimer", url: logo })).status, 200);
assert.equal((await post(adm, { action: "supprimer", url: photoCategorie })).status, 200);
const actions = db.t.journal.map((j) => j.action);
assert.ok(actions.includes("visuel.ajoute") && actions.includes("visuel.supprime"));
console.log("visuels.test.mjs OK");
