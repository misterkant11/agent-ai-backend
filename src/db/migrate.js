/**
 * migrate.js
 * --------------------------------------------------------------------------
 * Applique le schema SQL (schema.sql) a la base de donnees.
 *
 * Ce script est concu pour etre execute :
 *   1. Manuellement avec `npm run migrate` (utile en local ou pour debugger)
 *   2. Automatiquement au demarrage du serveur (voir server.js), pour que
 *      les tables soient toujours creees meme sur un tout nouvel environnement
 *      de deploiement (Railway), sans etape manuelle supplementaire.
 *
 * Le schema utilise "CREATE TABLE IF NOT EXISTS", donc relancer ce script
 * plusieurs fois ne casse rien : il ne recree pas des tables qui existent
 * deja.
 */

const fs = require("fs");
const path = require("path");
const pool = require("./pool");

async function runMigration() {
  const schemaPath = path.join(__dirname, "schema.sql");
  const schemaSql = fs.readFileSync(schemaPath, "utf8");

  await pool.query(schemaSql);
  console.log("Migration de la base de donnees appliquee avec succes.");
}

// Si ce fichier est execute directement (node src/db/migrate.js / npm run migrate)
if (require.main === module) {
  require("dotenv").config();
  runMigration()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Echec de la migration :", err);
      process.exit(1);
    });
}

module.exports = { runMigration };
