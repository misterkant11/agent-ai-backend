# Agent AI — Backend multi-utilisateurs

Backend qui remplace le stockage local (`localStorage`) de l'application web "Agent AI" par de vrais comptes utilisateurs et une base de données PostgreSQL partagée.

**Pour le guide complet de déploiement, voir [`GUIDE_DEPLOIEMENT.md`](./GUIDE_DEPLOIEMENT.md). Ce fichier décrit uniquement la structure technique.**

## Structure du projet

```
src/
  server.js              -> Point d'entree, configuration CORS, montage des routes
  db/
    schema.sql            -> Schema SQL (tables users, agents, whatsapp_connections)
    pool.js                -> Pool de connexions PostgreSQL
    migrate.js             -> Applique schema.sql automatiquement au demarrage
  middleware/
    auth.js                -> Verifie le token JWT sur les routes protegees
  routes/
    auth.js                  -> POST /api/auth/signup, /login, GET /me
    agents.js                -> CRUD complet sur /api/agents (scope par utilisateur)
    whatsapp-connections.js  -> POST/GET/DELETE /api/agents/:id/whatsapp (connexion par utilisateur)
    whatsapp-webhook.js      -> GET/POST /webhook/whatsapp (webhook partage, route vers le bon agent)
  whatsapp/
    crypto.js                -> Chiffrement AES-256-GCM des tokens WhatsApp avant stockage
    whatsappClient.js        -> Envoi de messages + verification des identifiants via l'API Graph
    claudeClient.js          -> Appel a l'API Claude pour generer les reponses
    conversationStore.js     -> Memoire de conversation en memoire (par agent + numero)
.env.example              -> Modele des variables d'environnement
```

## Démarrage en local

Necessite un serveur PostgreSQL accessible (local ou distant) pour fonctionner reellement.

```bash
npm install
cp .env.example .env   # remplissez DATABASE_URL, JWT_SECRET, ENCRYPTION_KEY, ANTHROPIC_API_KEY
npm start
```

Le schema de base de donnees est applique automatiquement au demarrage (pas de commande de migration separee a lancer).

## Sécurité implémentée

- Mots de passe hashés avec bcrypt (jamais stockés en clair)
- Sessions via JWT signé, expiration 30 jours
- Toute route `/api/agents/*` vérifie que l'agent appartient bien à l'utilisateur authentifié avant lecture/modification/suppression (`WHERE user_id = $1` systématique)
- Limite du plan gratuit (5 agents) appliquée côté serveur, pas seulement dans l'interface
- Tokens d'accès WhatsApp chiffrés (AES-256-GCM) avant stockage en base, jamais renvoyés en lecture par l'API
- Un numéro WhatsApp ne peut être connecté qu'à un seul agent à la fois (contrainte unique en base)
- Les identifiants WhatsApp sont vérifiés auprès de l'API Meta avant d'être enregistrés

## Limites connues de cette version

- Pas de récupération de mot de passe oublié.
- Pas de vérification d'adresse e-mail à l'inscription.
- Mémoire de conversation WhatsApp en mémoire processus (perdue au redémarrage) — voir le commentaire dans `conversationStore.js` pour la piste Redis si besoin de monter en charge.
- Connexion WhatsApp manuelle (l'utilisateur doit créer lui-même son compte Meta Developer et coller ses identifiants) plutôt qu'un flux "Embedded Signup" en un clic — voir `GUIDE_DEPLOIEMENT.md`.
