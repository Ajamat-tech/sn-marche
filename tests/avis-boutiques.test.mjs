// Note moyenne et nombre d'avis renvoyés par GET /boutiques : avis publiés de chaque boutique uniquement.
import assert from "node:assert/strict";
process.env.MAINJS = process.argv[2];
const { server, mock } = await import("./server.ts");
await new Promise((r) => server.listen(9047, r));
const lire = async (nom) => {
  const r = await fetch("http://localhost:9047/functions/v1/" + nom);
  assert.equal(r.status, 200, nom);
  return await r.json();
};

const modele = mock.tables.boutiques[0];
const ajouter = (slug, statut = "active") => {
  const b = { ...modele, id: crypto.randomUUID(), slug, nom_public: slug, statut, ordre: mock.tables.boutiques.length + 1 };
  mock.tables.boutiques.push(b);
  return b;
};
const avec = ajouter("avec-avis"), autre = ajouter("autre-avis"), attente = ajouter("en-attente"), sans = ajouter("sans-avis");
const fermee = ajouter("suspendue", "suspendue");
const avis = (b, note, statut) => mock.tables.evaluations.push({
  id: crypto.randomUUID(), auteur_type: "client", cible_type: "boutique", cible_boutique_id: b.id,
  note, statut, visibilite: "public", created_at: "2026-12-20T10:00:00Z",
});
avis(avec, 5, "publie"); avis(avec, 4, "publie"); avis(avec, 4, "publie");
avis(avec, 1, "en_attente"); avis(avec, 1, "refuse"); avis(avec, 1, "masque");
avis(autre, 2, "publie");
avis(attente, 5, "en_attente");
avis(fermee, 5, "publie");

const liste = await lire("boutiques");
const chiffres = (l, b) => { const x = l.find((y) => y.slug === b.slug); return [x.note_moyenne, x.nb_avis]; };
assert.deepEqual(chiffres(liste, avec), [4.33, 3], "seuls les avis publiés comptent");
assert.deepEqual(chiffres(liste, autre), [2, 1], "les avis d'une boutique ne passent pas à une autre");
assert.deepEqual(chiffres(liste, attente), [null, 0], "aucun avis publié");
assert.deepEqual(chiffres(liste, sans), [null, 0], "boutique sans avis");
assert.equal(liste.some((b) => b.slug === fermee.slug), false, "boutique non active absente");

// L'identifiant public reste le slug : l'UUID lu pour compter les avis ne sort pas.
for (const b of mock.tables.boutiques) assert.equal(JSON.stringify(liste).includes(b.id), false, "aucun UUID exposé");
assert.equal(liste.every((b) => b.id === b.slug), true);

// Mêmes chiffres que le catalogue, lu par le site.
const { boutiques } = await lire("catalogue");
for (const b of [avec, autre, attente, sans]) assert.deepEqual(chiffres(boutiques, b), chiffres(liste, b), b.slug);

console.log("avis-boutiques.test OK");
process.exit(0);
