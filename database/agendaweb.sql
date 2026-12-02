CREATE DATABASE IF NOT EXISTS agendaweb
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE agendaweb;

CREATE TABLE IF NOT EXISTS eventos (
  id CHAR(36) NOT NULL,
  titulo VARCHAR(120) NOT NULL,
  fecha DATE NOT NULL,
  hora TIME NULL,
  categoria ENUM('Trabajo', 'Personal', 'Estudio', 'Ocio / Deporte') NOT NULL,
  descripcion VARCHAR(500) NOT NULL DEFAULT '',
  creado_en DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  INDEX idx_eventos_fecha_hora (fecha, hora)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
