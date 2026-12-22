-- Firefly Bot v2 PostgreSQL Schema
-- Ported from backups/17.12.2022/firefly.sql (all 16 tables + 1 view)

CREATE TABLE IF NOT EXISTS bans (
  user_id VARCHAR(30) PRIMARY KEY,
  moderator_id VARCHAR(30) NOT NULL,
  time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason TEXT NOT NULL,
  permanent BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS commands (
  guild_id VARCHAR(30) NOT NULL,
  command TEXT NOT NULL,
  response TEXT NOT NULL,
  PRIMARY KEY (guild_id, command)
);

CREATE INDEX IF NOT EXISTS idx_commands_guild_id ON commands (guild_id);

CREATE TABLE IF NOT EXISTS embed_creations (
  creation_key VARCHAR(25) PRIMARY KEY,
  user_id VARCHAR(30) NOT NULL,
  guild_id VARCHAR(30) NOT NULL,
  channel_id VARCHAR(30) NOT NULL,
  time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent BOOLEAN NOT NULL DEFAULT FALSE,
  sent_time TIMESTAMPTZ,
  sent_data JSONB
);

CREATE TABLE IF NOT EXISTS guilds (
  id VARCHAR(30) PRIMARY KEY,
  prefix TEXT NOT NULL DEFAULT '$',
  welcome_channel VARCHAR(30),
  autorole VARCHAR(30),
  premium BOOLEAN NOT NULL DEFAULT FALSE,
  modlog VARCHAR(30),
  language VARCHAR(10) NOT NULL DEFAULT 'en',
  counting_channel VARCHAR(30),
  counting_last_user VARCHAR(30),
  counting_last_number INTEGER NOT NULL DEFAULT 0
);

-- Safe migrations for existing PostgreSQL databases created before v2.1
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS language VARCHAR(10) NOT NULL DEFAULT 'en';
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS counting_channel VARCHAR(30);
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS counting_last_user VARCHAR(30);
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS counting_last_number INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS level (
  guild_id VARCHAR(30) NOT NULL,
  user_id VARCHAR(30) NOT NULL,
  points BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (guild_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_level_guild_points ON level (guild_id, points DESC);

CREATE TABLE IF NOT EXISTS log (
  id SERIAL PRIMARY KEY,
  code INTEGER NOT NULL,
  msg TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_log_code ON log (code);
CREATE INDEX IF NOT EXISTS idx_log_timestamp ON log (timestamp);

CREATE TABLE IF NOT EXISTS premium (
  id SERIAL PRIMARY KEY,
  token TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS reaction_roles (
  message_id VARCHAR(30) PRIMARY KEY,
  guild_id VARCHAR(30) NOT NULL,
  channel_id VARCHAR(30) NOT NULL,
  role_id VARCHAR(30) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reaction_roles_guild_id ON reaction_roles (guild_id);

CREATE TABLE IF NOT EXISTS stats (
  id SERIAL PRIMARY KEY,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  guild_count BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS team (
  user_id VARCHAR(30) PRIMARY KEY,
  note TEXT,
  rank TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS votes (
  user_id VARCHAR(30) PRIMARY KEY,
  last_voted TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  vote_count INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS web_blacklist (
  ip VARCHAR(255) PRIMARY KEY,
  reason TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS web_file_uploads (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  ip TEXT NOT NULL,
  time TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS web_redirects (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  target TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS web_requests (
  id SERIAL PRIMARY KEY,
  url TEXT NOT NULL,
  ip TEXT NOT NULL,
  time TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_web_requests_ip ON web_requests (ip);

CREATE TABLE IF NOT EXISTS web_sessions (
  session_id VARCHAR(255) PRIMARY KEY,
  discord_id VARCHAR(30) NOT NULL,
  discord_tag TEXT NOT NULL,
  discord_avatar_hash TEXT,
  created TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE VIEW used_prefixes AS
SELECT prefix, COUNT(*)::int AS count
FROM guilds
GROUP BY prefix;
