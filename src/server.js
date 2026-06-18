/**
 * server.js
 * --------------------------------------------------------------------------
 * Point d'entree du backend Agent AI.
 *
 * Au demarrage :
 *   1. Applique automatiquement le schema de base de donnees (migration).
 *   2. Demarre le serveur Express avec les routes d'authentification et
 *      de gestion des agents.
 */

require("dotenv").config();

const express = require("express");
const cors = require("cors");

const { runMigration } = require("./db/migrate");
const authRoutes = require("./routes/auth");
const agentsRoutes = require("./routes/agents");
const whatsappConnectionsRoutes = require("./routes/whatsapp-connections");
const whatsappWebhookRoutes = require("./routes/whatsapp-webhook");

const app = express();

// ALLOWED_ORIGIN restreint les domaines autorises a appeler cette API.
// Si non definie, l'API reste ouverte a tous les domaines (pratique pour
// tester rapidement, mais a restreindre avant une mise en ligne publique
// reelle -- voir GUIDE_DEPLOIEMENT.md, section Securite).
if (process.env.ALLOWED_ORIGIN) {
  app.use(cors({ origin: process.env.ALLOWED_ORIGIN }));
} else {
  console.warn(
    "ATTENTION : ALLOWED_ORIGIN n'est pas definie, l'API accepte les requetes de n'importe quel site. " +
    "Definissez cette variable avec l'URL exacte de votre interface web avant une mise en production publique."
  );
  app.use(cors());
}
app.use(express.json());

const PORT = process.env.PORT || 4000;

app.get("/", (req, res) => {
  res.status(200).json({ status: "ok", service: "Agent AI - backend", time: new Date().toISOString() });
});

app.use("/api/auth", authRoutes);
app.use("/api/agents", agentsRoutes);
app.use("/api/agents/:agentId/whatsapp", whatsappConnectionsRoutes);
app.use("/webhook/whatsapp", whatsappWebhookRoutes);

// Gestionnaire generique pour les routes inexistantes
app.use((req, res) => {
  res.status(404).json({ error: "Route introuvable." });
});

async function start() {
  if (!process.env.JWT_SECRET) {
    console.error(
      "ERREUR FATALE : JWT_SECRET n'est pas defini. " +
      "Definissez cette variable d'environnement avant de demarrer le serveur (voir .env.example)."
    );
    process.exit(1);
  }

  if (!process.env.ENCRYPTION_KEY || process.env.ENCRYPTION_KEY.length !== 64) {
    console.error(
      "ERREUR FATALE : ENCRYPTION_KEY n'est pas definie ou n'a pas la bonne longueur (64 caracteres hexadecimaux attendus). " +
      "Generez-la avec : node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\""
    );
    process.exit(1);
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    console.warn(
      "ATTENTION : ANTHROPIC_API_KEY n'est pas definie. La connexion WhatsApp fonctionnera, " +
      "mais les agents ne pourront pas generer de reponses tant que cette cle n'est pas configuree."
    );
  }

  try {
    await runMigration();
  } catch (err) {
    console.error("Impossible d'appliquer la migration de la base de donnees au demarrage :", err);
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`Backend Agent AI demarre sur le port ${PORT}.`);
  });
}

start();
