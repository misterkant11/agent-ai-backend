/**
 * routes/whatsapp-webhook.js
 * --------------------------------------------------------------------------
 * Webhook UNIQUE et PARTAGE pour tous les numeros WhatsApp connectes par
 * tous les utilisateurs de la plateforme. C'est cette meme URL que chaque
 * utilisateur doit renseigner dans SA propre app Meta for Developers (voir
 * le guide).
 *
 * Quand un message arrive, on identifie quel agent doit y repondre en
 * regardant le "phone_number_id" cible (fourni par Meta dans la charge
 * utile du webhook), qu'on recherche dans whatsapp_connections.
 *
 * GET  /webhook/whatsapp -> verification (Meta l'appelle une fois par
 *                           utilisateur, au moment ou il configure son
 *                           propre webhook -- voir note importante plus bas)
 * POST /webhook/whatsapp -> reception des messages entrants
 */

const express = require("express");
const pool = require("../db/pool");
const { decrypt } = require("../whatsapp/crypto");
const { sendTextMessage, markMessageAsRead } = require("../whatsapp/whatsappClient");
const { generateReply } = require("../whatsapp/claudeClient");
const { getHistory, appendMessage } = require("../whatsapp/conversationStore");

const router = express.Router();

// ============================================================================
// GET /webhook/whatsapp - Verification du webhook
// ----------------------------------------------------------------------------
// IMPORTANT : avec un webhook partage entre plusieurs utilisateurs, le
// "verify_token" attendu depend de QUI configure le webhook. Comme Meta
// n'envoie aucune information permettant d'identifier l'utilisateur a ce
// stade (seulement le token qu'il a saisi), on accepte la verification si
// le token fourni correspond a N'IMPORTE QUEL verify_token enregistre en
// base. Cela reste sur : un attaquant devrait deja connaitre un token valide
// existant pour passer cette etape, ce qui ne lui donnerait acces a rien de
// plus (la verification ne fait que confirmer l'URL, elle ne lit aucune
// donnee).
// ============================================================================
router.get("/", async (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode !== "subscribe" || !token) {
    return res.sendStatus(403);
  }

  try {
    const result = await pool.query(
      "SELECT id FROM whatsapp_connections WHERE verify_token = $1 LIMIT 1",
      [token]
    );

    if (result.rows.length === 0) {
      console.warn("Tentative de verification de webhook avec un verify_token inconnu.");
      return res.sendStatus(403);
    }

    console.log("Webhook WhatsApp verifie avec succes pour une connexion existante.");
    return res.status(200).send(challenge);
  } catch (err) {
    console.error("Erreur lors de la verification du webhook :", err);
    return res.sendStatus(500);
  }
});

// ============================================================================
// POST /webhook/whatsapp - Reception des messages entrants
// ============================================================================
router.post("/", async (req, res) => {
  // Reponse immediate a Meta pour accuser reception (sinon Meta reessaiera).
  res.sendStatus(200);

  try {
    const entry = req.body.entry && req.body.entry[0];
    const change = entry && entry.changes && entry.changes[0];
    const value = change && change.value;

    if (!value || !value.messages || value.messages.length === 0) {
      return; // notification de statut (livre/lu), pas un message -- on ignore
    }

    const incomingMessage = value.messages[0];
    const fromNumber = incomingMessage.from;
    const messageId = incomingMessage.id;

    // Le "phone_number_id" qui a recu le message est fourni dans value.metadata.
    const targetPhoneNumberId = value.metadata && value.metadata.phone_number_id;
    if (!targetPhoneNumberId) {
      console.warn("Message recu sans phone_number_id cible, impossible de router.");
      return;
    }

    // Recherche quel agent (et donc quel prompt, quel token chiffre) est
    // connecte a ce numero WhatsApp precis.
    const connectionResult = await pool.query(
      `SELECT wc.phone_number_id, wc.access_token_encrypted, a.id AS agent_id, a.name AS agent_name,
              a.prompt AS agent_prompt, a.status AS agent_status
       FROM whatsapp_connections wc
       JOIN agents a ON a.id = wc.agent_id
       WHERE wc.phone_number_id = $1`,
      [targetPhoneNumberId]
    );

    if (connectionResult.rows.length === 0) {
      console.warn(`Aucun agent connecte au phone_number_id ${targetPhoneNumberId}.`);
      return;
    }

    const conn = connectionResult.rows[0];

    if (conn.agent_status !== "publie") {
      console.log(`Message recu pour l'agent "${conn.agent_name}" mais celui-ci est en brouillon, pas de reponse envoyee.`);
      return;
    }

    const connectionForSend = {
      phoneNumberId: conn.phone_number_id,
      accessToken: decrypt(conn.access_token_encrypted)
    };

    if (incomingMessage.type !== "text") {
      await sendTextMessage(
        connectionForSend,
        fromNumber,
        "Je ne peux traiter que des messages texte pour le moment. Pouvez-vous reformuler votre demande par ecrit ?"
      );
      return;
    }

    const userText = incomingMessage.text.body;
    console.log(`Message recu de ${fromNumber} pour l'agent "${conn.agent_name}" : "${userText}"`);

    markMessageAsRead(connectionForSend, messageId); // non bloquant

    const history = getHistory(conn.agent_id, fromNumber);
    appendMessage(conn.agent_id, fromNumber, "user", userText);

    const replyText = await generateReply(conn.agent_prompt, [...history, { role: "user", content: userText }]);

    appendMessage(conn.agent_id, fromNumber, "assistant", replyText);
    await sendTextMessage(connectionForSend, fromNumber, replyText);

    console.log(`Reponse envoyee a ${fromNumber} via l'agent "${conn.agent_name}".`);
  } catch (error) {
    console.error("Erreur lors du traitement du message WhatsApp entrant :", error);
  }
});

module.exports = router;
