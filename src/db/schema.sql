-- ============================================================================
-- schema.sql
-- ----------------------------------------------------------------------------
-- Schema de la base de donnees pour Agent AI.
-- Ce fichier est applique automatiquement au demarrage par src/db/migrate.js
-- (voir ce fichier pour les details). Vous pouvez aussi l'executer vous-meme
-- directement sur votre base PostgreSQL si vous preferez.
-- ============================================================================

-- gen_random_uuid() est integre nativement a PostgreSQL depuis la version 13,
-- aucune extension n'est necessaire (Railway fournit PostgreSQL 16/17 par defaut).

-- ----------------------------------------------------------------------------
-- Table des utilisateurs (comptes)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free',      -- 'free' | 'pro' (pour plus tard si vous ajoutez un plan payant)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- Table des agents IA
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  prompt TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'brouillon',  -- 'brouillon' | 'publie'
  channel TEXT NOT NULL DEFAULT 'Web',       -- 'Web' | 'WhatsApp' | 'Instagram' | 'Messenger'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agents_user_id ON agents(user_id);

-- ----------------------------------------------------------------------------
-- Table de connexion WhatsApp par agent.
-- Un agent peut avoir au plus une connexion WhatsApp (contrainte UNIQUE sur
-- agent_id). access_token est stocke CHIFFRE (voir src/whatsapp/crypto.js),
-- jamais en clair.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS whatsapp_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL UNIQUE REFERENCES agents(id) ON DELETE CASCADE,
  phone_number_id TEXT NOT NULL UNIQUE,
  access_token_encrypted TEXT NOT NULL,
  verify_token TEXT NOT NULL,
  connected_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_phone_number_id ON whatsapp_connections(phone_number_id);
