/**
 * routes/auth.js
 * --------------------------------------------------------------------------
 * Routes d'inscription et de connexion.
 *
 * POST /api/auth/signup  -> cree un nouveau compte
 * POST /api/auth/login   -> connecte un utilisateur existant
 * GET  /api/auth/me      -> renvoie les infos de l'utilisateur connecte
 *                            (utile pour que l'interface web sache qui est
 *                            connecte au rechargement de la page)
 */

const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../db/pool");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

const BCRYPT_ROUNDS = 10;
const TOKEN_EXPIRY = "30d"; // duree de validite de la session

function isValidEmail(email) {
  return typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function signToken(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: TOKEN_EXPIRY });
}

function toPublicUser(row) {
  return { id: row.id, name: row.name, email: row.email, plan: row.plan };
}

// ----------------------------------------------------------------------------
// POST /api/auth/signup
// ----------------------------------------------------------------------------
router.post("/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: "Le nom est requis." });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: "Adresse e-mail invalide." });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ error: "Le mot de passe doit contenir au moins 6 caracteres." });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existing = await pool.query("SELECT id FROM users WHERE email = $1", [normalizedEmail]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: "Un compte existe deja avec cette adresse e-mail." });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const result = await pool.query(
      "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email, plan",
      [name.trim(), normalizedEmail, passwordHash]
    );

    const user = result.rows[0];
    const token = signToken(user.id);

    return res.status(201).json({ token, user: toPublicUser(user) });
  } catch (err) {
    console.error("Erreur lors de l'inscription :", err);
    return res.status(500).json({ error: "Une erreur est survenue lors de la creation du compte." });
  }
});

// ----------------------------------------------------------------------------
// POST /api/auth/login
// ----------------------------------------------------------------------------
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!isValidEmail(email) || !password) {
      return res.status(400).json({ error: "Adresse e-mail ou mot de passe invalide." });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const result = await pool.query(
      "SELECT id, name, email, password_hash, plan FROM users WHERE email = $1",
      [normalizedEmail]
    );

    if (result.rows.length === 0) {
      // Message volontairement generique (ne pas reveler si l'email existe ou non).
      return res.status(401).json({ error: "Adresse e-mail ou mot de passe incorrect." });
    }

    const user = result.rows[0];
    const passwordMatches = await bcrypt.compare(password, user.password_hash);

    if (!passwordMatches) {
      return res.status(401).json({ error: "Adresse e-mail ou mot de passe incorrect." });
    }

    const token = signToken(user.id);
    return res.status(200).json({ token, user: toPublicUser(user) });
  } catch (err) {
    console.error("Erreur lors de la connexion :", err);
    return res.status(500).json({ error: "Une erreur est survenue lors de la connexion." });
  }
});

// ----------------------------------------------------------------------------
// GET /api/auth/me
// ----------------------------------------------------------------------------
router.get("/me", requireAuth, async (req, res) => {
  try {
    const result = await pool.query("SELECT id, name, email, plan FROM users WHERE id = $1", [req.userId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Utilisateur introuvable." });
    }

    return res.status(200).json({ user: toPublicUser(result.rows[0]) });
  } catch (err) {
    console.error("Erreur lors de la recuperation du profil :", err);
    return res.status(500).json({ error: "Une erreur est survenue." });
  }
});

module.exports = router;
