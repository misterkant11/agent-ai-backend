/**
 * claudeClient.js
 * --------------------------------------------------------------------------
 * Appelle l'API Claude (Anthropic) pour generer la reponse d'un agent,
 * en lui donnant son prompt systeme et l'historique de conversation.
 */

const Anthropic = require("@anthropic-ai/sdk");

let client = null;

function getClient() {
  if (!client) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error(
        "ANTHROPIC_API_KEY n'est pas definie cote serveur. " +
        "Recuperez une cle sur https://console.anthropic.com et ajoutez-la aux variables d'environnement."
      );
    }
    client = new Anthropic({ apiKey });
  }
  return client;
}

const MODEL = "claude-sonnet-4-6";
const DEFAULT_MAX_TOKENS = 500;
const DEFAULT_TEMPERATURE = 0.6;

/**
 * @param {string} systemPrompt - Le prompt de l'agent (sa personnalite/role)
 * @param {Array<{role: "user"|"assistant", content: string}>} history
 */
async function generateReply(systemPrompt, history) {
  const anthropic = getClient();

  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: DEFAULT_MAX_TOKENS,
    temperature: DEFAULT_TEMPERATURE,
    system: systemPrompt || "Tu es un assistant utile et concis.",
    messages: history
  });

  const textBlock = response.content.find((block) => block.type === "text");
  if (!textBlock || !textBlock.text) {
    throw new Error("Claude n'a renvoye aucun contenu textuel exploitable.");
  }

  return textBlock.text.trim();
}

module.exports = { generateReply, MODEL };
