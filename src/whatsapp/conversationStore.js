/**
 * conversationStore.js
 * --------------------------------------------------------------------------
 * Garde en memoire l'historique de conversation par PAIRE (agent, numero
 * de telephone de l'utilisateur WhatsApp). La cle combine les deux, pour
 * eviter que deux agents differents (de deux utilisateurs Agent AI
 * differents) ne melangent leurs conversations si jamais le meme visiteur
 * WhatsApp leur ecrit a tous les deux.
 *
 * LIMITE DE CETTE VERSION : stockage en memoire (Map), perdu au redemarrage
 * du serveur. Voir la meme remarque dans le projet precedent : pour une
 * vraie montee en charge, remplacez ce module par Redis.
 */

const MAX_MESSAGES = 20;
const MAX_AGE_MS = 1000 * 60 * 60 * 6; // 6 heures d'inactivite

const store = new Map();

function makeKey(agentId, phoneNumber) {
  return agentId + ":" + phoneNumber;
}

function getHistory(agentId, phoneNumber) {
  const key = makeKey(agentId, phoneNumber);
  const entry = store.get(key);
  if (!entry) return [];

  if (Date.now() - entry.lastActivity > MAX_AGE_MS) {
    store.delete(key);
    return [];
  }

  return entry.messages;
}

function appendMessage(agentId, phoneNumber, role, content) {
  const key = makeKey(agentId, phoneNumber);
  const existing = store.get(key) || { messages: [], lastActivity: Date.now() };

  existing.messages.push({ role, content });
  existing.lastActivity = Date.now();

  if (existing.messages.length > MAX_MESSAGES) {
    existing.messages = existing.messages.slice(-MAX_MESSAGES);
  }

  store.set(key, existing);
}

const cleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of store.entries()) {
    if (now - entry.lastActivity > MAX_AGE_MS) {
      store.delete(key);
    }
  }
}, 1000 * 60 * 30);
cleanupInterval.unref();

module.exports = { getHistory, appendMessage };
