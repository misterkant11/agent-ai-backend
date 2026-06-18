/**
 * pool.js
 * --------------------------------------------------------------------------
 * Pool de connexions PostgreSQL partage par toute l'application.
 *
 * Un "pool" garde plusieurs connexions ouvertes a la base de donnees et les
 * reutilise entre les requetes, au lieu d'ouvrir/fermer une connexion a
 * chaque fois (ce qui serait lent). C'est la pratique standard recommandee
 * pour toute application Node.js + PostgreSQL en production.
 */

const { Pool } = require("pg");

if (!process.env.DATABASE_URL) {
  console.warn(
    "ATTENTION : DATABASE_URL n'est pas definie. La connexion a la base de donnees echouera. " +
    "Sur Railway, cette variable est generalement injectee automatiquement quand vous ajoutez un service PostgreSQL au projet."
  );
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Railway (et la plupart des hebergeurs cloud) exigent une connexion SSL.
  // rejectUnauthorized: false est necessaire car Railway utilise des certificats
  // auto-signes internes ; ce n'est pas un risque dans ce contexte (la connexion
  // reste chiffree, on desactive seulement la verification de l'autorite du certificat).
  ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false }
});

pool.on("error", (err) => {
  console.error("Erreur inattendue sur une connexion PostgreSQL inactive :", err);
});

module.exports = pool;
