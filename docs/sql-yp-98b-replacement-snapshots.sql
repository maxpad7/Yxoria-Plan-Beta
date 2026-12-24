-- ============================================================
-- YP-98B — Instantanés historiques des dossiers de remplacement
-- À exécuter dans phpMyAdmin (Infomaniak), UNE SEULE FOIS.
-- Purement additif : une nouvelle table, aucune donnée existante touchée.
-- PRIMARY KEY (id) explicite sur la colonne AUTO_INCREMENT (bug #1075).
-- ============================================================

CREATE TABLE replacement_snapshots (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  alias_id INT NULL,
  period_start VARCHAR(20) NOT NULL,
  period_end VARCHAR(20) NOT NULL,
  class_ids JSON NOT NULL,
  class_names JSON NOT NULL,
  dossier JSON NOT NULL,
  format_version INT NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX replacement_snapshots_user_id_created_at_idx (user_id, created_at DESC),
  CONSTRAINT replacement_snapshots_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Vérifications après exécution
-- ------------------------------------------------------------
-- SHOW TABLES LIKE 'replacement_snapshots';   -- attendu : 1 ligne
-- SHOW COLUMNS FROM replacement_snapshots;    -- 11 colonnes
