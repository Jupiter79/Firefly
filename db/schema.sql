-- Firefly Bot v2 PostgreSQL Schema (Idempotent)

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
  premium_type VARCHAR(20),
  premium_expires_at TIMESTAMPTZ,
  premium_note TEXT,
  embed_color VARCHAR(10),
  level_roles JSONB NOT NULL DEFAULT '{}'::jsonb,
  modlog VARCHAR(30),
  language VARCHAR(10) NOT NULL DEFAULT 'en',
  counting_channel VARCHAR(30),
  counting_last_user VARCHAR(30),
  counting_last_number INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE guilds ADD COLUMN IF NOT EXISTS language VARCHAR(10) NOT NULL DEFAULT 'en';
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS counting_channel VARCHAR(30);
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS counting_last_user VARCHAR(30);
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS counting_last_number INTEGER NOT NULL DEFAULT 0;
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS premium_type VARCHAR(20);
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS premium_expires_at TIMESTAMPTZ;
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS premium_note TEXT;
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS embed_color VARCHAR(10);
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS level_roles JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS owner_id VARCHAR(30);
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS owner_tag TEXT;
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS member_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS members JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS scanned_at TIMESTAMPTZ;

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

CREATE TABLE IF NOT EXISTS command_usage (
  id SERIAL PRIMARY KEY,
  command_name VARCHAR(64) NOT NULL,
  guild_id VARCHAR(30),
  user_id VARCHAR(30) NOT NULL,
  is_slash BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_command_usage_created_at ON command_usage (created_at);
CREATE INDEX IF NOT EXISTS idx_command_usage_command_name ON command_usage (command_name);

CREATE TABLE IF NOT EXISTS giveaways (
  message_id VARCHAR(30) PRIMARY KEY,
  guild_id VARCHAR(30) NOT NULL,
  channel_id VARCHAR(30) NOT NULL,
  host_id VARCHAR(30) NOT NULL,
  prize TEXT NOT NULL,
  winner_count INTEGER NOT NULL DEFAULT 1,
  ends_at TIMESTAMPTZ NOT NULL,
  ended BOOLEAN NOT NULL DEFAULT FALSE,
  entries JSONB NOT NULL DEFAULT '[]'::jsonb,
  winners JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_giveaways_active ON giveaways (ended, ends_at);

CREATE TABLE IF NOT EXISTS reminders (
  id SERIAL PRIMARY KEY,
  user_id VARCHAR(30) NOT NULL,
  guild_id VARCHAR(30),
  channel_id VARCHAR(30) NOT NULL,
  message TEXT NOT NULL,
  remind_at TIMESTAMPTZ NOT NULL,
  sent BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reminders_due ON reminders (sent, remind_at);

CREATE TABLE IF NOT EXISTS afk_users (
  guild_id VARCHAR(30) NOT NULL,
  user_id VARCHAR(30) NOT NULL,
  reason TEXT NOT NULL DEFAULT 'AFK',
  since TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (guild_id, user_id)
);

CREATE TABLE IF NOT EXISTS broadcast_presets (
  id SERIAL PRIMARY KEY,
  slug VARCHAR(64) UNIQUE NOT NULL,
  name TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  color VARCHAR(10) NOT NULL DEFAULT '#5865F2',
  footer TEXT,
  image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE broadcast_presets ADD COLUMN IF NOT EXISTS image_url TEXT;

CREATE TABLE IF NOT EXISTS broadcast_logs (
  id SERIAL PRIMARY KEY,
  preset_slug VARCHAR(64),
  title TEXT NOT NULL,
  target_mode VARCHAR(32) NOT NULL,
  total_guilds INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  initiated_by VARCHAR(30),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

-- Seed default broadcast presets (never sent automatically)
INSERT INTO broadcast_presets (slug, name, title, message, color, footer, image_url)
VALUES
  (
    'comeback-free-premium',
    'Comeback & 30 Days Free Premium Campaign',
    'Firefly is Back Online — Get 30 Days of FREE Premium!',
    E'Hey everyone! After a long break, **Firefly is finally back online** — completely rebuilt from the ground up, faster, more reliable than ever, and loaded with tons of brand-new commands and features!\n\n**Some of our new & updated commands:**\n• `/giveaway` — Persistent button giveaways\n• `/remind` & `/afk` — Personal reminders & AFK auto-replies\n• `/rps` & `/8ball` — Interactive mini-games\n• `/timeout`, `/slowmode`, `/lock`, `/unlock` — Full moderation suite\n• `/quote` & `/rank` — Canvas-rendered quote & rank cards\n• `/embed` & `/banner` — Native custom embeds & user banners\n• `/config language` — 29 languages supported\n\nTo celebrate our comeback, we are giving away **30 Days of FREE Premium** to servers that help us grow!\n\n**How to claim 30 Days of FREE Premium:**\n1. Recommend Firefly to at least **3 friends** with Discord servers and have them add Firefly.\n2. Join our official Support Server: {{supportURL}}\n3. Open **#free-premium**, click **Threads → + Create → Private Thread**, and submit the **3 server names (or IDs)** where Firefly was added — plus your **own server ID**.\n\n*Submissions are completely private (only you and our team can see your thread — no DM screenshots needed!).*\n\nOnce verified by our team, we will activate **30 Days of Premium** on your server right away (unlocking Canvas `/rank` cards, `/config levelrole`, `/config color`, unlimited giveaways, custom commands & reaction roles).\n\n*This is a one-time comeback announcement sent to servers with Firefly installed.*',
    '#F59E0B',
    'Firefly Bot • Back Online',
    'https://media.giphy.com/media/peAFQfg7Ol6IE/giphy.gif'
  ),
  (
    'update-announcement',
    'General Update Announcement',
    'Firefly Update Available',
    E'Firefly has just been updated with performance improvements, bug fixes, and full slash command support.\n\nUse `/help` to explore all commands or join our Support Server for help and feedback: {{supportURL}}',
    '#5865F2',
    'Firefly Bot • Changelog',
    NULL
  ),
  (
    'new-features-showcase',
    'New Features Showcase',
    'Check Out Firefly''s New Features',
    E'We just rolled out exciting new commands for your server:\n• `/giveaway` — Persistent giveaways with button entry\n• `/remind` — Personal reminders\n• `/afk` — AFK status & auto-replies\n• `/rps` & `/8ball` — Interactive mini-games\n• `/timeout`, `/slowmode`, `/lock`, `/unlock` — Pro moderation\n• `/rank` — Canvas-rendered rank cards (Premium)\n\nTry them out today! Need help? {{supportURL}}',
    '#10B981',
    'Firefly Bot • Feature Highlights',
    NULL
  )
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  title = EXCLUDED.title,
  message = EXCLUDED.message,
  color = EXCLUDED.color,
  footer = EXCLUDED.footer,
  image_url = EXCLUDED.image_url;
