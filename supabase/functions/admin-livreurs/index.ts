// Dossiers livreurs (jeton admin).
//   GET                -> liste { dossiers:[{...,controle,complet,nb_docs}], niveaux, alertes }
//   GET ?id=<uuid>     -> détail + pièces (liens signés de 5 min si permission livreurs.documents)
//   POST {action:"creer", nom, telephone, mode_transport, zone?, adresse_domicile?, garant_nom?, garant_telephone?, garant_lien?}
//   POST {action:"modifier", id, ...mêmes champs}
//   POST {action:"document", id, type, data:<base64>, expire_le?}      (envoie ou remplace une pièce)
//   POST {action:"document_verifier", id, doc_id, decision:"valide"|"refuse", motif?}
//   POST {action:"charte", id}    POST {action:"caution", id, montant, statut}    POST {action:"soumettre", id}
//   POST {action:"valider", id, niveau, login, pin}   (crée le compte livreur ; une autre personne que le créateur, sauf propriétaire)
//   POST {action:"refuser"|"suspendre", id, motif}    POST {action:"reactiver"|"archiver", id}    POST {action:"niveau", id, niveau}
import { json, newPinRecord, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { exiger, roleEquipe } from "../_shared/permissions.ts";
import { detecterImage } from "../_shared/produits.ts";
import {
  AVEC_EXPIRATION, BUCKET_LIVREURS, CHARTE_VERSION, cheminDoc, cheminDocValide, complet, controleDossier, dateValide, expirations,
  MODES, NIVEAUX, TAILLE_DOC_MAX, TYPES_DOC,
} from "../_shared/livreurs.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const sansBalise = (s: string) => !/[<>]/.test(s);
const tel = (v: unknown) => String(v ?? "").replace(/[\s+().-]/g, "");

// deno-lint-ignore no-explicit-any
const vue = (d: any, docs: any[]) => {
  const controle = controleDossier(d, docs);
  return {
    id: d.id, nom: d.nom, telephone: d.telephone, mode_transport: d.mode_transport, zone: d.zone ?? "", adresse_domicile: d.adresse_domicile ?? "",
    garant_nom: d.garant_nom ?? "", garant_telephone: d.garant_telephone ?? "", garant_lien: d.garant_lien ?? "",
    charte_signee_le: d.charte_signee_le ?? null, caution_xof: d.caution_xof, caution_statut: d.caution_statut, niveau: d.niveau,
    statut: d.statut, motif: d.motif ?? null, cree_par: d.cree_par ?? null, valide_par: d.valide_par ?? null, valide_le: d.valide_le ?? null,
    compte_id: d.compte_id ?? null, created_at: d.created_at, nb_docs: docs.length, controle, complet: complet(controle),
  };
};

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const db = getDb();
  const acteur = await verifyActeur(req, ["admin"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);
  const stockage = db.storage.from(BUCKET_LIVREURS);

  if (req.method === "GET") {
    { const r = await exiger(db, acteur, "livreurs.voir"); if (r) return r; }
    const id = new URL(req.url).searchParams.get("id");
    if (id) {
      if (!UUID.test(id)) return json({ error: "Dossier invalide" }, 400);
      const { data: d } = await db.from("livreurs_dossiers").select("*").eq("id", id);
      if (!d?.[0]) return json({ error: "Dossier introuvable" }, 404);
      const { data: docs } = await db.from("livreurs_documents").select("*").eq("dossier_id", id);
      const voirPieces = (await exiger(db, acteur, "livreurs.documents")) === null;
      const pieces = [];
      // deno-lint-ignore no-explicit-any
      for (const x of (docs ?? []) as any[]) {
        let url: string | null = null;
        if (voirPieces && cheminDocValide(id, x.path)) {
          const s = await stockage.createSignedUrl(x.path, 300);
          url = s?.data?.signedUrl ?? null;
        }
        pieces.push({ id: x.id, type: x.type, libelle: TYPES_DOC[x.type], statut: x.statut, motif: x.motif ?? null, expire_le: x.expire_le ?? null, verifie_par: x.verifie_par ?? null, url });
      }
      return json({ ...vue(d[0], docs ?? []), pieces, pieces_visibles: voirPieces });
    }
    const { data: ds } = await db.from("livreurs_dossiers").select("*").order("created_at", { ascending: false });
    const { data: docs } = await db.from("livreurs_documents").select("dossier_id,type,statut,expire_le");
    // deno-lint-ignore no-explicit-any
    const liste = ((ds ?? []) as any[]).map((d) => vue(d, (docs ?? []).filter((x: { dossier_id: string }) => x.dossier_id === d.id)));
    // Pièces qui expirent bientôt chez les livreurs validés.
    // deno-lint-ignore no-explicit-any
    const alertes = ((ds ?? []) as any[]).filter((d) => d.statut === "valide").flatMap((d) =>
      // deno-lint-ignore no-explicit-any
      expirations((docs ?? []).filter((x: any) => x.dossier_id === d.id)).map((x) => ({ dossier_id: d.id, nom: d.nom, type: x.type, libelle: TYPES_DOC[x.type], expire_le: x.expire_le })));
    return json({ dossiers: liste, niveaux: NIVEAUX, alertes });
  }
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  const brut = await req.text();
  if (brut.length > 2_400_000) return json({ error: "Image trop lourde" }, 413);
  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = JSON.parse(brut); } catch { return json({ error: "JSON invalide" }, 400); }
  const action = String(b?.action ?? "");

  // Permission par action
  const perm = ["valider", "refuser", "suspendre", "reactiver", "niveau"].includes(action) ? "livreurs.valider" : "livreurs.gerer";
  { const r = await exiger(db, acteur, perm, true); if (r) return r; }

  // Champs communs de la fiche
  // deno-lint-ignore no-explicit-any
  const champs = (src: any, actuel: any = {}): { ok: true; v: Record<string, unknown> } | { ok: false; e: string } => {
    const nom = txt("nom" in src ? src.nom : actuel.nom, 80);
    const telephone = tel("telephone" in src ? src.telephone : actuel.telephone);
    const mode = "mode_transport" in src ? src.mode_transport : actuel.mode_transport;
    if (nom.length < 2 || !sansBalise(nom)) return { ok: false, e: "Nom invalide" };
    if (!/^[0-9]{8,15}$/.test(telephone)) return { ok: false, e: "Numéro de téléphone invalide (8 à 15 chiffres)" };
    if (!(MODES as readonly string[]).includes(mode)) return { ok: false, e: "Mode de transport invalide" };
    const g = (k: string, max: number) => txt(k in src ? src[k] : actuel[k], max);
    const gt = "garant_telephone" in src ? tel(src.garant_telephone) : (actuel.garant_telephone ?? "");
    if (gt && !/^[0-9]{8,15}$/.test(gt)) return { ok: false, e: "Téléphone du garant invalide" };
    const t = { zone: g("zone", 80), adresse_domicile: g("adresse_domicile", 200), garant_nom: g("garant_nom", 80), garant_lien: g("garant_lien", 60) };
    if (Object.values(t).some((x) => !sansBalise(x))) return { ok: false, e: "Texte invalide" };
    return { ok: true, v: { nom, telephone, mode_transport: mode, ...t, garant_telephone: gt || null } };
  };

  if (action === "creer") {
    const c = champs(b); if (!c.ok) return json({ error: c.e }, 400);
    const { data, error } = await db.from("livreurs_dossiers").insert({ ...c.v, statut: "brouillon", cree_par_id: acteur.sub, cree_par: acteur.nom }).select("id");
    if (error) {
      if (error.code === "23505") return json({ error: "Un dossier existe déjà pour ce numéro de téléphone" }, 409);
      console.error("Création dossier livreur :", error.message);
      return json({ error: "Erreur serveur" }, 500);
    }
    await journaliser(db, acteur, "livreur.cree", "livreur_dossier", data?.[0]?.id ?? null, null, { nom: c.v.nom, mode_transport: c.v.mode_transport });
    return json({ ok: true, id: data?.[0]?.id }, 201);
  }

  const id = String(b.id ?? "");
  if (!UUID.test(id)) return json({ error: "Dossier invalide" }, 400);
  const { data: cur } = await db.from("livreurs_dossiers").select("*").eq("id", id);
  const d = cur?.[0];
  if (!d) return json({ error: "Dossier introuvable" }, 404);
  const { data: docsAll } = await db.from("livreurs_documents").select("*").eq("dossier_id", id);
  const docs = docsAll ?? [];
  const maj = async (patch: Record<string, unknown>) => {
    const { error } = await db.from("livreurs_dossiers").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
    return error;
  };
  const figé = () => ["valide", "archive"].includes(d.statut);

  if (action === "modifier") {
    if (figé()) return json({ error: "Dossier validé ou archivé : suspendez-le d'abord pour le modifier" }, 409);
    const c = champs(b, d); if (!c.ok) return json({ error: c.e }, 400);
    const { data: dbl } = await db.from("livreurs_dossiers").select("id,telephone,statut");
    // deno-lint-ignore no-explicit-any
    if ((dbl ?? []).some((x: any) => x.id !== id && x.telephone === c.v.telephone && x.statut !== "archive")) return json({ error: "Un dossier existe déjà pour ce numéro de téléphone" }, 409);
    if (await maj(c.v)) return json({ error: "Erreur serveur" }, 500);
    await journaliser(db, acteur, "livreur.modifie", "livreur_dossier", id, { nom: d.nom, mode_transport: d.mode_transport }, { nom: c.v.nom, mode_transport: c.v.mode_transport });
    return json({ ok: true });
  }

  if (action === "document") {
    if (figé()) return json({ error: "Dossier validé ou archivé : suspendez-le d'abord pour remplacer une pièce" }, 409);
    const type = String(b.type ?? "");
    if (!(type in TYPES_DOC)) return json({ error: "Type de pièce inconnu" }, 400);
    let expire: string | null = null;
    if (AVEC_EXPIRATION.includes(type)) {
      if (!dateValide(b.expire_le)) return json({ error: "Indiquez la date de fin de validité (AAAA-MM-JJ)" }, 400);
      if (b.expire_le < new Date().toISOString().slice(0, 10)) return json({ error: "Cette pièce est déjà expirée" }, 400);
      expire = b.expire_le;
    }
    if (typeof b.data !== "string" || !/^[A-Za-z0-9+/=]+$/.test(b.data)) return json({ error: "Image invalide" }, 400);
    let octets: Uint8Array;
    try { octets = Uint8Array.from(atob(b.data), (c) => c.charCodeAt(0)); } catch { return json({ error: "Image invalide" }, 400); }
    if (octets.length > TAILLE_DOC_MAX) return json({ error: "Image trop lourde (1,5 Mo maximum)" }, 413);
    const img = detecterImage(octets);
    if (!img) return json({ error: "Format non accepté : photo JPEG, PNG ou WebP" }, 415);
    if (octets.length < 500) return json({ error: "Image trop petite" }, 400);
    const chemin = cheminDoc(id, type, crypto.randomUUID(), img.ext);
    const { error } = await stockage.upload(chemin, octets, { contentType: img.mime, upsert: false });
    if (error) { console.error("Envoi pièce :", error.message); return json({ error: "Erreur serveur" }, 500); }
    // deno-lint-ignore no-explicit-any
    const ancien = docs.find((x: any) => x.type === type);
    if (ancien) {
      const { error: e2 } = await db.from("livreurs_documents").update({ path: chemin, statut: "a_verifier", motif: null, verifie_par: null, verifie_le: null, expire_le: expire }).eq("id", ancien.id);
      if (e2) { await stockage.remove([chemin]).catch(() => {}); return json({ error: "Erreur serveur" }, 500); }
      if (cheminDocValide(id, ancien.path)) await stockage.remove([ancien.path]).catch(() => {});
    } else {
      const { error: e2 } = await db.from("livreurs_documents").insert({ dossier_id: id, type, path: chemin, expire_le: expire });
      if (e2) { await stockage.remove([chemin]).catch(() => {}); return json({ error: "Erreur serveur" }, 500); }
    }
    if (d.statut === "a_valider" || d.statut === "refuse") await maj({ statut: "brouillon" });
    await journaliser(db, acteur, "livreur.document", "livreur_dossier", id, null, { type, remplace: Boolean(ancien) });
    return json({ ok: true }, 201);
  }

  if (action === "document_verifier") {
    if (figé()) return json({ error: "Dossier validé ou archivé" }, 409);
    // deno-lint-ignore no-explicit-any
    const x = docs.find((y: any) => y.id === b.doc_id);
    if (!x) return json({ error: "Pièce introuvable" }, 404);
    if (!["valide", "refuse"].includes(b.decision)) return json({ error: "Décision invalide" }, 400);
    const motif = txt(b.motif, 200);
    if (b.decision === "refuse" && !motif) return json({ error: "Indiquez le motif du refus" }, 400);
    if (!sansBalise(motif)) return json({ error: "Texte invalide" }, 400);
    await db.from("livreurs_documents").update({ statut: b.decision, motif: motif || null, verifie_par: acteur.nom, verifie_le: new Date().toISOString() }).eq("id", x.id);
    await journaliser(db, acteur, "livreur.piece", "livreur_dossier", id, { type: x.type, statut: x.statut }, { type: x.type, statut: b.decision, motif });
    return json({ ok: true });
  }

  if (action === "charte") {
    if (figé()) return json({ error: "Dossier validé ou archivé" }, 409);
    if (await maj({ charte_signee_le: new Date().toISOString(), charte_version: CHARTE_VERSION })) return json({ error: "Erreur serveur" }, 500);
    await journaliser(db, acteur, "livreur.charte", "livreur_dossier", id, null, { version: CHARTE_VERSION });
    return json({ ok: true });
  }

  if (action === "caution") {
    const montant = b.montant;
    if (!Number.isInteger(montant) || montant < 0 || montant > 1_000_000) return json({ error: "Montant invalide" }, 400);
    if (!["aucune", "versee", "rendue", "retenue"].includes(b.statut)) return json({ error: "Statut de caution invalide" }, 400);
    if (await maj({ caution_xof: montant, caution_statut: b.statut })) return json({ error: "Erreur serveur" }, 500);
    await journaliser(db, acteur, "livreur.caution", "livreur_dossier", id, { caution_xof: d.caution_xof, statut: d.caution_statut }, { caution_xof: montant, statut: b.statut });
    return json({ ok: true });
  }

  if (action === "soumettre") {
    if (d.statut !== "brouillon") return json({ error: "Ce dossier n'est pas un brouillon" }, 409);
    const manque = controleDossier(d, docs).filter((x) => !x.ok && x.detail !== "À vérifier");
    if (manque.length) return json({ error: "Dossier incomplet : " + manque.map((x) => x.libelle).join(" ; "), manquants: manque.map((x) => x.code) }, 400);
    if (await maj({ statut: "a_valider", motif: null })) return json({ error: "Erreur serveur" }, 500);
    await journaliser(db, acteur, "livreur.soumis", "livreur_dossier", id, null, null);
    return json({ ok: true });
  }

  if (action === "valider") {
    if (!["a_valider", "brouillon", "suspendu"].includes(d.statut)) return json({ error: "Ce dossier ne peut pas être validé dans son état actuel" }, 409);
    // Deux paires d'yeux : le créateur du dossier ne le valide pas (le propriétaire reste libre).
    if (d.cree_par_id === acteur.sub && (await roleEquipe(db, acteur)) !== "proprietaire") return json({ error: "Le dossier doit être validé par une autre personne que celle qui l'a créé" }, 403);
    const ctrl = controleDossier(d, docs);
    if (!complet(ctrl)) return json({ error: "Dossier incomplet : " + ctrl.filter((x) => !x.ok).map((x) => x.libelle).join(" ; "), manquants: ctrl.filter((x) => !x.ok).map((x) => x.code) }, 400);
    const niveau = b.niveau ?? d.niveau;
    if (!Number.isInteger(niveau) || !(niveau in NIVEAUX)) return json({ error: "Niveau invalide" }, 400);
    let compteId = d.compte_id;
    let identifiants: { login: string } | null = null;
    if (!compteId) {
      const login = txt(b.login, 30).toLowerCase();
      if (!/^[a-z0-9._-]{3,30}$/.test(login)) return json({ error: "Identifiant : 3 à 30 caractères (lettres, chiffres, . _ -)" }, 400);
      if (typeof b.pin !== "string" || !/^\d{4,8}$/.test(b.pin)) return json({ error: "Le PIN doit contenir de 4 à 8 chiffres" }, 400);
      const rec = await newPinRecord(b.pin);
      const { data, error } = await db.from("comptes").insert({ login, nom: d.nom, role: "livreur", pin_salt: rec.salt, pin_hash: rec.hash, actif: true }).select("id");
      if (error) {
        if (error.code === "23505") return json({ error: "Cet identifiant existe déjà" }, 409);
        console.error("Création compte livreur :", error.message);
        return json({ error: "Erreur serveur" }, 500);
      }
      compteId = data?.[0]?.id; identifiants = { login };
    } else await db.from("comptes").update({ actif: true }).eq("id", compteId);
    if (await maj({ statut: "valide", niveau, valide_par: acteur.nom, valide_le: new Date().toISOString(), motif: null, compte_id: compteId })) return json({ error: "Erreur serveur" }, 500);
    await journaliser(db, acteur, "livreur.valide", "livreur_dossier", id, { statut: d.statut }, { statut: "valide", niveau, compte: identifiants?.login ?? "existant" });
    return json({ ok: true, compte_id: compteId, ...(identifiants ?? {}) });
  }

  if (action === "refuser" || action === "suspendre") {
    const motif = txt(b.motif, 200);
    if (!motif || !sansBalise(motif)) return json({ error: "Indiquez le motif" }, 400);
    if (action === "refuser" && !["brouillon", "a_valider"].includes(d.statut)) return json({ error: "Seul un dossier en cours peut être refusé" }, 409);
    if (action === "suspendre" && d.statut !== "valide") return json({ error: "Seul un livreur validé peut être suspendu" }, 409);
    if (await maj({ statut: action === "refuser" ? "refuse" : "suspendu", motif })) return json({ error: "Erreur serveur" }, 500);
    if (d.compte_id) await db.from("comptes").update({ actif: false }).eq("id", d.compte_id);       // accès coupé immédiatement
    await journaliser(db, acteur, action === "refuser" ? "livreur.refuse" : "livreur.suspendu", "livreur_dossier", id, { statut: d.statut }, { motif });
    return json({ ok: true });
  }

  if (action === "reactiver") {
    if (d.statut !== "suspendu") return json({ error: "Ce livreur n'est pas suspendu" }, 409);
    const ctrl = controleDossier(d, docs);
    if (!complet(ctrl)) return json({ error: "Une pièce est expirée ou à remplacer : " + ctrl.filter((x) => !x.ok).map((x) => x.libelle).join(" ; ") }, 400);
    if (await maj({ statut: "valide", motif: null })) return json({ error: "Erreur serveur" }, 500);
    if (d.compte_id) await db.from("comptes").update({ actif: true }).eq("id", d.compte_id);
    await journaliser(db, acteur, "livreur.reactive", "livreur_dossier", id, { statut: "suspendu" }, { statut: "valide" });
    return json({ ok: true });
  }

  if (action === "niveau") {
    if (!Number.isInteger(b.niveau) || !(b.niveau in NIVEAUX)) return json({ error: "Niveau invalide" }, 400);
    if (await maj({ niveau: b.niveau })) return json({ error: "Erreur serveur" }, 500);
    await journaliser(db, acteur, "livreur.niveau", "livreur_dossier", id, { niveau: d.niveau }, { niveau: b.niveau });
    return json({ ok: true });
  }

  if (action === "archiver") {
    if (d.statut === "valide") return json({ error: "Suspendez le livreur avant de l'archiver" }, 409);
    if (await maj({ statut: "archive" })) return json({ error: "Erreur serveur" }, 500);
    if (d.compte_id) await db.from("comptes").update({ actif: false }).eq("id", d.compte_id);
    await journaliser(db, acteur, "livreur.archive", "livreur_dossier", id, { statut: d.statut }, null);
    return json({ ok: true });
  }
  return json({ error: "Action inconnue" }, 400);
});
