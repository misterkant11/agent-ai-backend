/**
 * routes/whatsapp-connections.js
 * --------------------------------------------------------------------------
 * Routes permettant a un utilisateur de connecter ou deconnecter son
 * propre numero WhatsApp (obtenu via son propre compte Meta for
 * Developers) a un de ses agents.
 *
 * Montees sous /api/agents/:agentId/whatsapp dans server.js.
 *
 * POST   /api/agents/:agentId/whatsapp  -> connecte un numero WhatsApp a l'agent
 * GET    /api/agents/:agentId/whatsapp  -> consulte le statut de connexion (sans exposer le token)
 * DELETE /api/agents/:agentId/whatsapp  -> deconnecte le numero
 */

const express = require("express");
const pool = require("../db/pool");
const { requireAuth } = require("../middleware/auth");
const { encrypt } = require("../whatsapp/crypto");
const { verifyCredentials } = require("../whatsapp/whatsappClient");

const router = express.Router({ mergeParams: true });
router.use(requireAuth);

/**
 * Verifie que l'agent existe et appartient bien a l'utilisateur connecte.
 * Retourne l'agent si oui, ou envoie une reponse 404 et retourne null si non.
 */
async function getOwnedAgentOrRespond(req, res) {
  const result = await pool.query("SELECT * FROM agents WHERE id = $1 AND user_id = $2", [
    req.params.agentId,
    req.userId
  ]);
  if (result.rows.length === 0) {
    res.status(404).json({ error: "Agent introuvable." });
    return null;
  }
  return result.rows[0];
}

// ----------------------------------------------------------------------------
// GET /api/agents/:agentId/whatsapp
// ----------------------------------------------------------------------------
router.get("/", async (req, res) => {
  try {
    const agent = await getOwnedAgentOrRespond(req, res);
    if (!agent) return;

    const result = await pool.query(
      "SELECT phone_number_id, connected_at FROM whatsapp_connections WHERE agent_id = $1",
      [agent.id]
    );

    if (result.rows.length === 0) {
      return res.status(200).json({ connected: false });
    }

    return res.status(200).json({
      connected: true,
      phoneNumberId: result.rows[0].phone_number_id,
      connectedAt: result.rows[0].connected_at
    });
  } catch (err) {
    console.error("Erreur lors de la consultation de la connexion WhatsApp :", err);
    return res.status(500).json({ error: "Une erreur est survenue." });
  }
});

// ----------------------------------------------------------------------------
// POST /api/agents/:agentId/whatsapp
// Body attendu : { phoneNumberId, accessToken, verifyToken }
// ----------------------------------------------------------------------------
router.post("/", async (req, res) => {
  try {
    const agent = await getOwnedAgentOrRespond(req, res);
    if (!agent) return;

    const { phoneNumberId, accessToken, verifyToken } = req.body;

    if (!phoneNumberId || !phoneNumberId.trim()) {
      return res.status(400).json({ error: "Le Phone Number ID est requis." });
    }
    if (!accessToken || !accessToken.trim()) {
      return res.status(400).json({ error: "Le token d'accès WhatsApp est requis." });
    }
    if (!verifyToken || !verifyToken.trim()) {
      return res.status(400).json({ error: "Le verify token est requis (vous le choisissez vous-même, voir le guide)." });
    }

    // Verifie que ce Phone Number ID n'est pas deja utilise par un autre agent
    // (contrainte d'unicite en base, mais on verifie ici pour un message d'erreur clair).
    const existing = await pool.query(
      "SELECT agent_id FROM whatsapp_connections WHERE phone_number_id = $1",
      [phoneNumberId.trim()]
    );
    if (existing.rows.length > 0 && existing.rows[0].agent_id !== agent.id) {
      return res.status(409).json({ error: "Ce numéro WhatsApp est déjà connecté à un autre agent." });
    }

    // Verifie auprès de Meta que les identifiants sont valides AVANT de les enregistrer.
    try {
      await verifyCredentials(phoneNumberId.trim(), accessToken.trim());
    } catch (verifyErr) {
      return res.status(400).json({
        error: "Impossible de vérifier ces identifiants auprès de WhatsApp : " + verifyErr.message
      });
    }

    const encryptedToken = encrypt(accessToken.trim());

    // Upsert : remplace la connexion existante de cet agent si elle existe deja
    // (un agent ne peut avoir qu'une seule connexion, contrainte UNIQUE sur agent_id).
    await pool.query(
      `INSERT INTO whatsapp_connections (agent_id, phone_number_id, access_token_encrypted, verify_token)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (agent_id)
       DO UPDATE SET phone_number_id = $2, access_token_encrypted = $3, verify_token = $4, connected_at = now()`,
      [agent.id, phoneNumberId.trim(), encryptedToken, verifyToken.trim()]
    );

    return res.status(200).json({ status: "ok", connected: true, phoneNumberId: phoneNumberId.trim() });
  } catch (err) {
    console.error("Erreur lors de la connexion WhatsApp :", err);

    if (err.code === "23505") {
      // Violation de contrainte unique (phone_number_id deja pris par un autre agent,
      // cas de course rare entre la verification ci-dessus et l'insertion).
      return res.status(409).json({ error: "Ce numéro WhatsApp est déjà connecté à un autre agent." });
    }

    return res.status(500).json({ error: "Une erreur est survenue lors de la connexion WhatsApp." });
  }
});

// ----------------------------------------------------------------------------
// DELETE /api/agents/:agentId/whatsapp
// ----------------------------------------------------------------------------
router.delete("/", async (req, res) => {
  try {
    const agent = await getOwnedAgentOrRespond(req, res);
    if (!agent) return;

    await pool.query("DELETE FROM whatsapp_connections WHERE agent_id = $1", [agent.id]);

    return res.status(200).json({ status: "ok", connected: false });
  } catch (err) {
    console.error("Erreur lors de la déconnexion WhatsApp :", err);
    return res.status(500).json({ error: "Une erreur est survenue." });
  }
});

module.exports = router;
