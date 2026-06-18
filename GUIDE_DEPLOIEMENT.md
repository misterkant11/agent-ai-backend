# Guide de déploiement — Backend Agent AI (multi-utilisateurs)

Ce backend remplace le stockage local (`localStorage`) de l'application web "Agent AI" par de vrais comptes utilisateurs et une vraie base de données partagée. Comptez 20 à 30 minutes pour le déploiement initial.

---

## Étape 1 — Mettre le code sur GitHub

1. Créez un compte sur [github.com](https://github.com) si vous n'en avez pas déjà un.
2. Créez un nouveau dépôt, par exemple nommé `agent-ai-backend`.
3. Téléversez tous les fichiers fournis dans ce projet (`package.json`, le dossier `src/`, `.env.example`, `.gitignore`) — utilisez l'option "uploader des fichiers" de l'interface web GitHub si vous n'êtes pas familier avec les commandes `git`.
   - **Important** : ne téléversez jamais un fichier `.env` rempli avec vos vraies valeurs.

---

## Étape 2 — Créer le projet sur Railway

1. Allez sur [railway.app](https://railway.app) et connectez-vous (vous pouvez utiliser votre compte GitHub directement).
2. Cliquez sur **New Project** > **Deploy from GitHub repo**, sélectionnez le dépôt `agent-ai-backend`.
3. Railway détecte automatiquement le projet Node.js et commence à le déployer (il échouera au premier essai, c'est normal — il manque encore la base de données et les variables, voir ci-dessous).

---

## Étape 3 — Ajouter une base de données PostgreSQL

1. Toujours dans votre projet Railway, cliquez sur **+ New** (ou clic droit dans la zone du projet) > **Database** > **Add PostgreSQL**.
2. Railway crée automatiquement le service de base de données et **injecte automatiquement** la variable `DATABASE_URL` dans votre service backend — vous n'avez rien à copier-coller manuellement pour cette variable.

---

## Étape 4 — Configurer les variables d'environnement restantes

Dans l'onglet **Variables** de votre service backend (pas celui de la base de données, celui de votre code Node.js) :

1. Ajoutez `JWT_SECRET` avec une longue chaîne aléatoire que vous inventez (par exemple générée sur [randomkeygen.com](https://randomkeygen.com)). C'est ce qui sécurise les sessions de connexion — gardez-la secrète et ne la réutilisez pas ailleurs.
2. Ajoutez `ENCRYPTION_KEY` : cette valeur doit être exactement 64 caractères hexadécimaux. Générez-la en exécutant cette commande sur votre ordinateur (si Node.js y est installé) :
   ```
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
   Si vous n'avez pas Node.js sur votre machine, demandez-moi de vous en générer une. Cette clé protège les tokens WhatsApp de vos utilisateurs — ne la perdez jamais, et ne la partagez avec personne.
3. Ajoutez `ANTHROPIC_API_KEY` avec votre clé Claude (voir [console.anthropic.com](https://console.anthropic.com) > API Keys).
4. La variable `PORT` n'a généralement pas besoin d'être définie manuellement, Railway s'en occupe.

Railway redéploie automatiquement après chaque ajout de variable.

---

## Étape 5 — Vérifier que le backend fonctionne

1. Dans l'onglet **Settings** > **Networking** de votre service backend, cliquez sur **Generate Domain** pour obtenir une URL publique (ex: `https://agent-ai-backend-production.up.railway.app`).
2. Ouvrez cette URL dans votre navigateur : vous devriez voir `{"status":"ok", "service":"Agent AI - backend", ...}`.
3. Si ce n'est pas le cas, consultez l'onglet **Deployments** > **Logs** pour voir le message d'erreur exact (généralement une variable manquante ou mal orthographiée).

---

## Étape 6 — Connecter l'interface web à ce backend

1. Ouvrez le fichier `AgentAI.html` (l'application web) dans un éditeur de texte.
2. Cherchez la ligne :
   ```js
   var API_BASE_URL = "";
   ```
3. Remplacez-la par l'URL Railway obtenue à l'étape 5, sans slash à la fin :
   ```js
   var API_BASE_URL = "https://agent-ai-backend-production.up.railway.app";
   ```
4. Sauvegardez le fichier. L'application bascule désormais automatiquement en mode réel : inscription, connexion et agents passent par votre backend et sont partagés entre tous les appareils du même compte.
5. Republiez ce fichier `AgentAI.html` mis à jour là où vous l'aviez déployé (Netlify, Vercel, GitHub Pages...).

---

## Sécurité — CORS (à faire avant une vraie mise en ligne publique)

Par défaut, si la variable `ALLOWED_ORIGIN` n'est pas définie, le backend autorise **toutes les origines** à l'appeler. C'est pratique pour tester, mais avant une mise en ligne publique réelle, ajoutez la variable d'environnement `ALLOWED_ORIGIN` sur Railway (onglet Variables de votre service backend) avec l'adresse exacte de votre interface web, par exemple :
```
ALLOWED_ORIGIN=https://votre-site-agent-ai.netlify.app
```
Le serveur n'acceptera alors les requêtes que depuis ce domaine précis.

---

## Étape 7 — Comment vos utilisateurs connectent leur propre WhatsApp

Chaque utilisateur de votre plateforme qui veut connecter WhatsApp à un de ses agents doit suivre cette procédure une fois (depuis son propre compte Meta for Developers — voir le guide précédent `GUIDE_DEPLOIEMENT.md` du projet `agent-ai-whatsapp-server` pour le détail pas-à-pas de la création du compte Meta) :

1. Créer son app Meta for Developers et obtenir un `Phone Number ID` + un token d'accès (temporaire pour tester, permanent via un "utilisateur système" pour la production).
2. Inventer un `verify_token` (n'importe quelle chaîne de caractères de son choix).
3. Dans Meta for Developers > WhatsApp > Configuration > Webhook, renseigner :
   - **URL de rappel** : `https://votre-backend.up.railway.app/webhook/whatsapp` (la même URL pour tous les utilisateurs — c'est le même webhook partagé qui route chaque message vers le bon agent)
   - **Verify token** : celui qu'il a inventé à l'étape 2
4. S'abonner au champ webhook `messages`.
5. Dans l'interface Agent AI, renseigner ces trois informations (Phone Number ID, token d'accès, verify token) sur l'agent qu'il veut connecter.

Techniquement, ces informations passent par la route `POST /api/agents/:id/whatsapp`, qui vérifie immédiatement auprès de Meta que les identifiants sont valides avant de les enregistrer (chiffrés) en base.

### Sécurité de cette approche

Le token d'accès WhatsApp de chaque utilisateur est chiffré (AES-256-GCM) avant stockage grâce à `ENCRYPTION_KEY`, et n'est jamais renvoyé par l'API une fois enregistré (la route `GET .../whatsapp` ne renvoie que le `phoneNumberId` et la date de connexion). Un numéro WhatsApp ne peut être connecté qu'à un seul agent à la fois sur toute la plateforme (contrainte technique en base de données).

### Limite actuelle

Cette approche demande à chaque utilisateur de créer lui-même son compte Meta Developer — ce n'est pas le flux le plus fluide possible. Une alternative existe ("Embedded Signup" de Meta, où l'utilisateur autorise directement depuis un bouton dans votre interface sans quitter votre site), mais elle nécessite que vous soyez approuvé par Meta comme "Solution Partner / Tech Provider", une démarche d'entreprise plus lourde à entreprendre séparément si vous voulez fluidifier l'inscription plus tard.
