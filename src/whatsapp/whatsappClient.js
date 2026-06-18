/**
 * whatsappClient.js
 * --------------------------------------------------------------------------
 * Client pour envoyer des messages via l'API WhatsApp Cloud (Meta Graph
 * API). Contrairement a une integration mono-compte, chaque appel recoit
 * explicitement le phoneNumberId et l'access token a utiliser, puisque
 * chaque utilisateur de la plateforme a sa propre connexion WhatsApp.
 */

const GRAPH_API_VERSION = "v21.0";

/**
 * @param {object} connection - { phoneNumberId, accessToken }
 * @param {string} to - Numero destinataire, format international sans "+"
 * @param {string} text - Texte du message
 */
async function sendTextMessage(connection, to, text) {
  const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${connection.phoneNumberId}/messages`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${connection.accessToken}`
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: { body: text, preview_url: false }
    })
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Echec de l'envoi du message WhatsApp (HTTP ${response.status}) : ${errorBody}`);
  }

  return response.json();
}

async function markMessageAsRead(connection, messageId) {
  const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${connection.phoneNumberId}/messages`;

  try {
    await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${connection.accessToken}`
      },
      body: JSON.stringify({ messaging_product: "whatsapp", status: "read", message_id: messageId })
    });
  } catch (err) {
    console.warn("Impossible de marquer le message comme lu :", err.message);
  }
}

/**
 * Verifie qu'un Phone Number ID + access token forment bien une paire
 * valide, en interrogeant l'API Graph. Utilise lors de la connexion d'un
 * nouveau numero WhatsApp pour eviter d'enregistrer des identifiants
 * invalides sans le savoir.
 */
async function verifyCredentials(phoneNumberId, accessToken) {
  const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${phoneNumberId}?fields=display_phone_number,verified_name`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Identifiants WhatsApp invalides ou Phone Number ID incorrect (HTTP ${response.status}) : ${body}`);
  }

  return response.json(); // { display_phone_number, verified_name, id }
}

module.exports = { sendTextMessage, markMessageAsRead, verifyCredentials };
