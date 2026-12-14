// Demandes d'accès (jeton admin, tout membre).
//   GET  -> { mes_demandes, a_traiter }  (a_traiter : celles que je peux approuver)
//   POST {action:"demander", permission, motif}
//   POST {action:"annuler", id}                       (ma demande en attente)
//   POST {action:"decider", id, decision:"accorder"|"refuser", duree:"une_fois"|"24h"|"7j", reponse?}
//   POST {action:"revoquer", id}                      (retire une autorisation encore valable)
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { NON_ACCORDABLES, PERMISSIONS, peutApprouver, permissionsDe, ROLES, roleEquipe } from "../_shared/permissions.ts";

const JOUR = 24 * 3600 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const db = getDb();
  const acteur = await verifyActeur(req, ["admin"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);
  const role = await roleEquipe(db, acteur);
  const maintenant = Date.now();

  // Nettoyage paresseux : demandes sans réponse depuis 7 jours, autorisations échues.
  const iso = (ms: number) => new Date(ms).toISOString();
  await db.from("demandes_acces").update({ statut: "expiree" }).eq("statut", "en_attente").lt("created_at", iso(maintenant - 7 * JOUR));
  await db.from("demandes_acces").update({ statut: "expiree" }).eq("statut", "accordee").lt("expire_le", iso(maintenant));

  if (req.method === "GET") {
    const { data: toutes } = await db.from("demandes_acces").select("*").order("created_at", { ascending: false });
    // deno-lint-ignore no-explicit-any
    const liste = (toutes ?? []) as any[];
    const vue = (d: any) => ({ ...d, permission_libelle: PERMISSIONS[d.permission] ?? d.permission });
    return json({
      mes_demandes: liste.filter((d) => d.compte_id === acteur.sub).slice(0, 30).map(vue),
      a_traiter: liste.filter((d) => d.compte_id !== acteur.sub && peutApprouver(role, d.permission) && (d.statut === "en_attente" || (d.statut === "accordee"))).slice(0, 100).map(vue),
    });
  }
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }

  if (b.action === "demander") {
    const permission = String(b.permission ?? "");
    const motif = typeof b.motif === "string" ? b.motif.trim() : "";
    if (!(permission in PERMISSIONS)) return json({ error: "Permission inconnue" }, 400);
    if (NON_ACCORDABLES.includes(permission)) return json({ error: "Cette permission ne s'obtient pas par une demande : elle dépend du rôle attribué par le propriétaire" }, 400);
    if (motif.length < 5 || motif.length > 400) return json({ error: "Expliquez en quelques mots ce que vous voulez faire (5 à 400 caractères)" }, 400);
    const p = await permissionsDe(db, acteur);
    if (p.permissions.includes(permission)) return json({ error: "Vous avez déjà cette permission" }, 400);
    const { data: compte } = await db.from("comptes").select("id").eq("id", acteur.sub);
    if (!compte?.length) return json({ error: "Compte introuvable" }, 404);
    const { data, error } = await db.from("demandes_acces").insert({ compte_id: acteur.sub, compte_nom: acteur.nom, role_equipe: role, permission, motif }).select("id");
    if (error) {
      if (error.code === "23505") return json({ error: "Une demande est déjà en attente pour cette permission" }, 409);
      console.error("Demande d'accès :", error.message);
      return json({ error: "Erreur serveur" }, 500);
    }
    await journaliser(db, acteur, "acces.demande", "demande_acces", data?.[0]?.id ?? null, null, { permission, motif });
    return json({ ok: true, id: data?.[0]?.id });
  }

  const id = String(b.id ?? "");
  if (!UUID.test(id)) return json({ error: "Demande invalide" }, 400);
  const { data: cur } = await db.from("demandes_acces").select("*").eq("id", id);
  const d = cur?.[0];
  if (!d) return json({ error: "Demande introuvable" }, 404);

  if (b.action === "annuler") {
    if (d.compte_id !== acteur.sub) return json({ error: "Non autorisé" }, 403);
    if (d.statut !== "en_attente") return json({ error: "Cette demande n'est plus en attente" }, 409);
    await db.from("demandes_acces").update({ statut: "annulee", decide_le: iso(maintenant) }).eq("id", id);
    await journaliser(db, acteur, "acces.annule", "demande_acces", id, null, { permission: d.permission });
    return json({ ok: true });
  }

  if (b.action === "decider" || b.action === "revoquer") {
    if (d.compte_id === acteur.sub) return json({ error: "Vous ne pouvez pas traiter votre propre demande" }, 403);
    if (!peutApprouver(role, d.permission)) return json({ error: "Vous n'avez pas le droit de décider de cette demande" }, 403);

    if (b.action === "revoquer") {
      if (d.statut !== "accordee") return json({ error: "Aucune autorisation active" }, 409);
      await db.from("demandes_acces").update({ statut: "annulee", reponse: "Autorisation retirée", decide_par: acteur.nom, decide_le: iso(maintenant) }).eq("id", id);
      await journaliser(db, acteur, "acces.revoque", "demande_acces", id, { statut: "accordee" }, { permission: d.permission, compte: d.compte_nom });
      return json({ ok: true });
    }

    if (d.statut !== "en_attente") return json({ error: "Cette demande a déjà été traitée" }, 409);
    const reponse = typeof b.reponse === "string" ? b.reponse.trim().slice(0, 300) : "";
    if (b.decision === "refuser") {
      await db.from("demandes_acces").update({ statut: "refusee", reponse: reponse || null, decide_par: acteur.nom, decide_le: iso(maintenant) }).eq("id", id);
      await journaliser(db, acteur, "acces.refuse", "demande_acces", id, null, { permission: d.permission, compte: d.compte_nom, reponse });
      return json({ ok: true });
    }
    if (b.decision !== "accorder") return json({ error: "Décision invalide" }, 400);
    const duree = ["une_fois", "24h", "7j"].includes(b.duree) ? b.duree : "une_fois";
    // « une seule fois » : une action, valable au plus 7 jours si elle n'est pas utilisée.
    const expire = maintenant + (duree === "24h" ? JOUR : 7 * JOUR);
    const { data: ok } = await db.from("demandes_acces").update({
      statut: "accordee", duree, reponse: reponse || null, decide_par: acteur.nom, decide_le: iso(maintenant),
      expire_le: iso(expire), usages_restants: duree === "une_fois" ? 1 : null,
    }).eq("id", id).eq("statut", "en_attente").select("id");
    if (!ok?.length) return json({ error: "Cette demande a déjà été traitée" }, 409);
    await journaliser(db, acteur, "acces.accorde", "demande_acces", id, null, { permission: d.permission, compte: d.compte_nom, duree, jusqu_a: iso(expire) });
    return json({ ok: true, expire_le: iso(expire) });
  }
  return json({ error: "Action inconnue" }, 400);
});
