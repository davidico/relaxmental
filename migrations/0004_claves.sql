-- Claves personales para conectar la app con Claude (Perfil › Conectar con Claude).
-- Solo se guarda el SHA-256 de la clave; cada persona tiene como mucho una.
CREATE TABLE IF NOT EXISTS claves (
  hash TEXT PRIMARY KEY,
  user_email TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS claves_email ON claves (user_email);
