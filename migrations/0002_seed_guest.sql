PRAGMA foreign_keys = ON;

INSERT OR IGNORE INTO users (
  id,
  username,
  display_name,
  password_hash,
  password_salt,
  role
) VALUES (
  'guest-elite',
  'elite',
  'Elite',
  '28vzmHiqdsdutHiwWd26ry2BfWXWCzNP7cBUBUCSVuA',
  'elite-readonly-2026',
  'viewer'
);
