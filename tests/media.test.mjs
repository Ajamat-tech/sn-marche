import assert from "node:assert/strict";
import { nouvelleBase, charger, jeton, appel, png } from "./harness.mjs";

const B1 = "00000000-0000-4000-8000-0000000000b1", B2 = "00000000-0000-4000-8000-0000000000b2";
const db = nouvelleBase();
db.t.boutiques = [{ id: B1, slug: "pieds-nus", logo_path: null }, { id: B2, slug: "autre", logo_path: null }];
db.t.comptes = [{ id: "c1", nom: "Vendeur Pieds", role: "staff", actif: true, boutique_id: B1 }];
const vend = await jeton({ sub: "c1", nom: "Vendeur Pieds", role: "staff", boutique_id: B1 });
const adm = await jeton({ sub: "root", nom: "Ajamat", role: "admin" });
const h = await charger("boutique-media");
const post = (t, c) => appel(h, "POST", "boutique-media", t, c);

assert.equal((await post(null, { action: "logo", data: png() })).status, 401);

// Logo : vendeur
let r = await post(vend, { action: "logo", data: png() });
assert.equal(r.status, 201);
const logo1 = (await r.json()).url;
assert.match(logo1, /^https:\/\/x\.supabase\.co\/storage\/v1\/object\/public\/boutiques-medias\/pieds-nus\/logo-[0-9a-f-]{36}\.png$/);
assert.equal(db.t.boutiques[0].logo_path, logo1);
assert.equal(db.files.size, 1);
r = await post(vend, { action: "logo", data: png(700) });                       // remplacement : l'ancien fichier est retiré
assert.equal(r.status, 201); assert.equal(db.files.size, 1); assert.notEqual(db.t.boutiques[0].logo_path, logo1);

// Fichiers refusés
assert.equal((await post(vend, { action: "logo", data: Buffer.from("<svg onload=alert(1)>".padEnd(300, " ")).toString("base64") })).status, 415);
assert.equal((await post(vend, { action: "logo", data: png(950 * 1024) })).status, 413);
assert.equal((await post(vend, { action: "logo", data: "pas du base64 !" })).status, 400);
assert.equal((await post(vend, { action: "logo", data: png(50) })).status, 413);   // trop petit pour une vraie image
assert.equal((await post(vend, { action: "inconnue" })).status, 400);
assert.equal(db.files.size, 1);

// Bannières : 3 maximum, ordre, retrait
const ids = [];
for (let i = 0; i < 3; i++) { r = await post(vend, { action: "banniere_ajouter", data: png(300 + i), alt: "Soldes " + i }); assert.equal(r.status, 201); ids.push((await r.json()).id); }
assert.equal((await post(vend, { action: "banniere_ajouter", data: png() })).status, 409);
assert.equal((await post(vend, { action: "banniere_ajouter", data: png(), alt: "<b>x" })).status, 400, "alt invalide");
let liste = await (await appel(h, "GET", "boutique-media", vend)).json();
assert.deepEqual(liste.bannieres.map((x) => x.id), ids);
assert.equal((await post(vend, { action: "banniere_ordre", ids: [ids[2], ids[0]] })).status, 400);               // incomplet
assert.equal((await post(vend, { action: "banniere_ordre", ids: [ids[2], ids[2], ids[0]] })).status, 400);       // doublon
assert.equal((await post(vend, { action: "banniere_ordre", ids: [ids[2], ids[0], ids[1]] })).status, 200);
liste = await (await appel(h, "GET", "boutique-media", vend)).json();
assert.deepEqual(liste.bannieres.map((x) => x.id), [ids[2], ids[0], ids[1]]);
assert.equal((await post(vend, { action: "banniere_retirer", id: ids[0] })).status, 200);
assert.equal(db.t.boutique_bannieres.length, 2);
assert.equal(db.files.size, 3);                                                   // logo + 2 bannières
assert.equal((await post(vend, { action: "banniere_retirer", id: ids[0] })).status, 404);

// Un vendeur ne peut pas viser une autre boutique (boutique_id ignoré)
r = await post(vend, { action: "banniere_ajouter", data: png(), boutique_id: B2 });
assert.equal(r.status, 201);
assert.equal(db.t.boutique_bannieres.filter((x) => x.boutique_id === B2).length, 0);
assert.equal(db.t.boutique_bannieres.filter((x) => x.boutique_id === B1).length, 3);
// ... ni retirer la bannière d'une autre boutique
db.t.boutique_bannieres.push({ id: "00000000-0000-4000-8000-0000000000e1", boutique_id: B2, image_path: "x", ordre: 0, actif: true });
assert.equal((await post(vend, { action: "banniere_retirer", id: "00000000-0000-4000-8000-0000000000e1" })).status, 404);

// Admin : doit désigner la boutique
assert.equal((await post(adm, { action: "logo", data: png() })).status, 400);
r = await post(adm, { action: "logo", data: png(), boutique_id: B2 });
assert.equal(r.status, 201); assert.match(db.t.boutiques[1].logo_path, /\/autre\/logo-/);
assert.equal((await post(adm, { action: "logo_retirer", boutique_id: B2 })).status, 200);
assert.equal(db.t.boutiques[1].logo_path, null);

// Journal
const actions = db.t.journal.map((j) => j.action);
assert.ok(actions.includes("media.logo") && actions.includes("media.banniere"));
console.log("media.test.mjs OK");
