/**
 * auth.js (middleware)
 * --------------------------------------------------------------------------
 * Verifie que la requete contient un token JWT valide dans l'en-tete
 * "Authorization: Bearer <token>", et attache l'utilisateur identifie
 * (req.userId) pour que les routes suivantes sachent qui fait la demande.
 *
 * Toute route qui doit etre reservee a un utilisateur connecte utilise
 * ce middleware (voir routes/agents.js par exemple).
 */

const jwt = require("jsonwebtoken");

function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Authentification requise. Veuillez vous connecter." });
  }

  if (!process.env.JWT_SECRET) {
    console.error("JWT_SECRET n'est pas defini cote serveur.");
    return res.status(500).json({ error: "Erreur de configuration serveur." });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = payload.userId;
    next();
  } catch (err) {
    return res.status(401).json({ error: "Session invalide ou expiree. Veuillez vous reconnecter." });
  }
}

module.exports = { requireAuth };
