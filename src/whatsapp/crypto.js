/**
 * crypto.js
 * --------------------------------------------------------------------------
 * Chiffre/dechiffre les secrets sensibles (token d'acces WhatsApp) avant
 * de les stocker en base de donnees, avec AES-256-GCM (chiffrement
 * authentifie, standard et robuste).
 *
 * La cle de chiffrement vient de la variable d'environnement
 * ENCRYPTION_KEY. Elle doit etre une chaine de 64 caracteres hexadecimaux
 * (= 32 octets), generable avec :
 *   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
 *
 * IMPORTANT : si vous perdez ou changez cette cle, tous les tokens WhatsApp
 * deja chiffres en base deviennent indechiffrables (les utilisateurs
 * devront reconnecter leur numero). Conservez-la precieusement, au meme
 * niveau de securite qu'un mot de passe administrateur.
 */

const crypto = require("crypto");

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // taille recommandee pour GCM

function getKey() {
  const keyHex = process.env.ENCRYPTION_KEY;
  if (!keyHex || keyHex.length !== 64) {
    throw new Error(
      "ENCRYPTION_KEY doit etre definie et contenir exactement 64 caracteres hexadecimaux (32 octets). " +
      "Generez-la avec : node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\""
    );
  }
  return Buffer.from(keyHex, "hex");
}

/**
 * Chiffre une chaine de texte. Retourne une chaine encodee en base64
 * contenant l'IV + le tag d'authentification + le texte chiffre, prete a
 * etre stockee directement dans une colonne TEXT.
 */
function encrypt(plainText) {
  const key = getKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  // Format stocke : iv (12 octets) + authTag (16 octets) + donnees chiffrees
  return Buffer.concat([iv, authTag, encrypted]).toString("base64");
}

/**
 * Dechiffre une chaine produite par encrypt().
 */
function decrypt(encoded) {
  const key = getKey();
  const data = Buffer.from(encoded, "base64");

  const iv = data.subarray(0, IV_LENGTH);
  const authTag = data.subarray(IV_LENGTH, IV_LENGTH + 16);
  const encrypted = data.subarray(IV_LENGTH + 16);

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}

module.exports = { encrypt, decrypt };
