/**
 * routes/agents.js
 * --------------------------------------------------------------------------
 * Routes de gestion des agents IA. Toutes protegees par requireAuth : un
 * utilisateur ne peut voir/modifier/supprimer que SES PROPRES agents,
 * jamais ceux d'un autre utilisateur (verifie systematiquement via
 * "WHERE user_id = $1" dans chaque requete SQL).
 *
 * GET    /api/agents       -> liste des agents de l'utilisateur connecte
 * POST   /api/agents       -> creer un nouvel agent
 * PATCH  /api/agents/:id   -> modifier un agent existant
 * DELETE /api/agents/:id   -> supprimer un agent
 */

const express = require("express");
const pool = require("../db/pool");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);

const VALID_STATUSES = ["brouillon", "publie"];
const VALID_CHANNELS = ["Web", "WhatsApp", "Instagram", "Messenger"];
const FREE_PLAN_AGENT_LIMIT = 5;

function toPublicAgent(row) {
  return {
    id: row.id,
    name: row.name,
    prompt: row.prompt,
    status: row.status,
    channel: row.channel,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

// ----------------------------------------------------------------------------
// GET /api/agents
// ----------------------------------------------------------------------------
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM agents WHERE user_id = $1 ORDER BY created_at DESC",
      [req.userId]
    );
    return res.status(200).json({ agents: result.rows.map(toPublicAgent) });
  } catch (err) {
    console.error("Erreur lors de la recuperation des agents :", err);
    return res.status(500).json({ error: "Une erreur est survenue." });
  }
});

// ----------------------------------------------------------------------------
// POST /api/agents
// ----------------------------------------------------------------------------
router.post("/", async (req, res) => {
  try {
    const { name, prompt, status, channel } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: "Le nom de l'agent est requis." });
    }

    const finalStatus = VALID_STATUSES.includes(status) ? status : "brouillon";
    const finalChannel = VALID_CHANNELS.includes(channel) ? channel : "Web";

    // Verifie la limite du plan gratuit avant de creer un nouvel agent.
    const countResult = await pool.query("SELECT COUNT(*) FROM agents WHERE user_id = $1", [req.userId]);
    const currentCount = parseInt(countResult.rows[0].count, 10);

    const userResult = await pool.query("SELECT plan FROM users WHERE id = $1", [req.userId]);
    const plan = userResult.rows[0]?.plan || "free";

    if (plan === "free" && currentCount >= FREE_PLAN_AGENT_LIMIT) {
      return res.status(403).json({
        error: `Limite du plan gratuit atteinte (${FREE_PLAN_AGENT_LIMIT} agents maximum). Passez au plan superieur pour en creer davantage.`
      });
    }

    const result = await pool.query(
      `INSERT INTO agents (user_id, name, prompt, status, channel)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [req.userId, name.trim(), prompt || "", finalStatus, finalChannel]
    );

    return res.status(201).json({ agent: toPublicAgent(result.rows[0]) });
  } catch (err) {
    console.error("Erreur lors de la creation de l'agent :", err);
    return res.status(500).json({ error: "Une erreur est survenue." });
  }
});

// ----------------------------------------------------------------------------
// PATCH /api/agents/:id
// ----------------------------------------------------------------------------
router.patch("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { name, prompt, status, channel } = req.body;

    // Verifie que l'agent existe ET appartient bien a l'utilisateur connecte.
    const existing = await pool.query("SELECT * FROM agents WHERE id = $1 AND user_id = $2", [id, req.userId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: "Agent introuvable." });
    }

    const current = existing.rows[0];

    const updatedName = name !== undefined && name.trim() ? name.trim() : current.name;
    const updatedPrompt = prompt !== undefined ? prompt : current.prompt;
    const updatedStatus = VALID_STATUSES.includes(status) ? status : current.status;
    const updatedChannel = VALID_CHANNELS.includes(channel) ? channel : current.channel;

    const result = await pool.query(
      `UPDATE agents
       SET name = $1, prompt = $2, status = $3, channel = $4, updated_at = now()
       WHERE id = $5 AND user_id = $6
       RETURNING *`,
      [updatedName, updatedPrompt, updatedStatus, updatedChannel, id, req.userId]
    );

    return res.status(200).json({ agent: toPublicAgent(result.rows[0]) });
  } catch (err) {
    console.error("Erreur lors de la modification de l'agent :", err);
    return res.status(500).json({ error: "Une erreur est survenue." });
  }
});

// ----------------------------------------------------------------------------
// DELETE /api/agents/:id
// ----------------------------------------------------------------------------
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query("DELETE FROM agents WHERE id = $1 AND user_id = $2 RETURNING id", [
      id,
      req.userId
    ]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Agent introuvable." });
    }

    return res.status(200).json({ status: "ok" });
  } catch (err) {
    console.error("Erreur lors de la suppression de l'agent :", err);
    return res.status(500).json({ error: "Une erreur est survenue." });
  }
});

module.exports = router;
