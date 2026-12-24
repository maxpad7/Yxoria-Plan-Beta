-- ============================================================
-- YP-98 — Dossier remplaçant : informations école
-- À exécuter dans phpMyAdmin (Infomaniak), UNE SEULE FOIS.
-- Purement additif : trois nouvelles tables, aucune donnée existante touchée.
-- ============================================================

CREATE TABLE school_infos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  school_name VARCHAR(150) NOT NULL DEFAULT '',
  address VARCHAR(255) NOT NULL DEFAULT '',
  postal_code VARCHAR(10) NOT NULL DEFAULT '',
  city VARCHAR(100) NOT NULL DEFAULT '',
  building VARCHAR(100) NOT NULL DEFAULT '',
  floor VARCHAR(50) NOT NULL DEFAULT '',
  room VARCHAR(50) NOT NULL DEFAULT '',
  parking_available BOOLEAN NOT NULL DEFAULT FALSE,
  parking_location VARCHAR(255) NOT NULL DEFAULT '',
  parking_access TEXT NOT NULL DEFAULT '',
  parking_image MEDIUMTEXT NOT NULL DEFAULT '',
  printer_mac TEXT NOT NULL DEFAULT '',
  printer_pc TEXT NOT NULL DEFAULT '',
  keys_pickup TEXT NOT NULL DEFAULT '',
  keys_return TEXT NOT NULL DEFAULT '',
  keys_notes TEXT NOT NULL DEFAULT '',
  emergency_contacts JSON NULL,
  lunch_school TEXT NOT NULL DEFAULT '',
  lunch_around TEXT NOT NULL DEFAULT '',
  it_equipment TEXT NOT NULL DEFAULT '',
  other_info TEXT NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY school_infos_user_id_key (user_id),
  CONSTRAINT school_infos_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE school_contacts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  firstname VARCHAR(100) NOT NULL DEFAULT '',
  lastname VARCHAR(100) NOT NULL DEFAULT '',
  role VARCHAR(100) NOT NULL DEFAULT '',
  phone VARCHAR(30) NOT NULL DEFAULT '',
  email VARCHAR(255) NOT NULL DEFAULT '',
  student_ids JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX school_contacts_user_id_idx (user_id),
  CONSTRAINT school_contacts_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE school_duties (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  day VARCHAR(10) NOT NULL DEFAULT '',
  start_time VARCHAR(5) NOT NULL DEFAULT '',
  end_time VARCHAR(5) NOT NULL DEFAULT '',
  location VARCHAR(150) NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX school_duties_user_id_idx (user_id),
  CONSTRAINT school_duties_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Vérifications après exécution
-- ------------------------------------------------------------
-- SHOW TABLES LIKE 'school_%';           -- attendu : 3 lignes
-- SHOW COLUMNS FROM school_infos;        -- 26 colonnes
-- SHOW COLUMNS FROM school_contacts;     -- 9 colonnes
-- SHOW COLUMNS FROM school_duties;       -- 8 colonnes
