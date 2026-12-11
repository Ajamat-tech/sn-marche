import assert from "node:assert/strict";
import { messageReleve } from "../supabase/functions/_shared/releves.ts";
const m = messageReleve({ reference: "REL-261210-AB12C", jusqu_au: "2026-12-10", nb_commandes: 2, base_xof: 30000, montant_xof: 3000, echeance: "2026-12-17" },
  "Mariste", [{ reference: "SMC-AAAA1", base_xof: 20000, taux: "10", commission_xof: 2000 }, { reference: "SMC-BBBB2", base_xof: 10000, taux: 10, commission_xof: 1000 }], "Wave 76 206 36 29");
assert.ok(m.includes("Commission à régler : 3 000 FCFA"));
assert.ok(m.includes("- SMC-AAAA1 : 20 000 FCFA x 10 % = 2 000 FCFA"));
assert.ok(m.includes("17/12/2026") && m.includes("Wave 76 206 36 29"));
assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(m));
console.log("releves.test OK");
