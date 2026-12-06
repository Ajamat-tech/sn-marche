// Usage : node supabase/scripts/hash-pin.mjs 123456 vendeur   (ou : ... 654321 admin)
// Génère les 3 secrets à enregistrer dans Supabase (jamais dans le code du site).
import { pbkdf2Sync, randomBytes } from "node:crypto";

const pin = process.argv[2];
const role = (process.argv[3] ?? "vendeur").toLowerCase();
if (!["vendeur", "admin"].includes(role)) { console.error("Rôle : vendeur ou admin"); process.exit(1); }
const P = role.toUpperCase();
if (!/^\d{4,8}$/.test(pin ?? "")) {
  console.error("Donnez un PIN de 4 à 8 chiffres : node hash-pin.mjs 123456 vendeur");
  process.exit(1);
}
const salt = randomBytes(16).toString("hex");
const hash = pbkdf2Sync(pin, salt, 100_000, 32, "sha256").toString("hex");
console.log(`${P}_PIN_SALT=${salt}`);
console.log(`${P}_PIN_HASH=${hash}`);
if (role === "vendeur") console.log(`TOKEN_SECRET=${randomBytes(32).toString("hex")}   # une seule fois, à garder identique`);
