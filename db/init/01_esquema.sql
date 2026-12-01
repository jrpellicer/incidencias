-- Esquema de la aplicación de incidencias (MySQL 8)
SET NAMES utf8mb4;

CREATE TABLE usuarios (
  correo  VARCHAR(190) NOT NULL PRIMARY KEY,
  nombre  VARCHAR(150) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE tipos_aula (
  codigo       VARCHAR(20)  NOT NULL PRIMARY KEY,
  descripcion  VARCHAR(150) NOT NULL
) ENGINE=InnoDB;

-- Si "responsable" es NULL, el responsable se toma del aula de la incidencia
CREATE TABLE tipos_incidencia (
  codigo       VARCHAR(30)  NOT NULL PRIMARY KEY,
  descripcion  VARCHAR(200) NOT NULL,
  responsable  VARCHAR(190) NULL,
  CONSTRAINT fk_tipoinc_resp FOREIGN KEY (responsable) REFERENCES usuarios (correo)
    ON UPDATE CASCADE
) ENGINE=InnoDB;

-- Qué tipos de aula admite cada tipo de incidencia
CREATE TABLE incidencia_aula (
  tipo_incidencia  VARCHAR(30) NOT NULL,
  tipo_aula        VARCHAR(20) NOT NULL,
  PRIMARY KEY (tipo_incidencia, tipo_aula),
  CONSTRAINT fk_ia_tipoinc  FOREIGN KEY (tipo_incidencia) REFERENCES tipos_incidencia (codigo)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_ia_tipoaula FOREIGN KEY (tipo_aula) REFERENCES tipos_aula (codigo)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE aulas (
  codigo       VARCHAR(30)  NOT NULL PRIMARY KEY,
  descripcion  VARCHAR(150) NOT NULL,
  tipo_aula    VARCHAR(20)  NOT NULL,
  responsable  VARCHAR(190) NULL,
  CONSTRAINT fk_aula_tipo FOREIGN KEY (tipo_aula) REFERENCES tipos_aula (codigo)
    ON UPDATE CASCADE,
  CONSTRAINT fk_aula_resp FOREIGN KEY (responsable) REFERENCES usuarios (correo)
    ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE incidencias (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tipo_incidencia  VARCHAR(30)  NOT NULL,
  aula             VARCHAR(30)  NOT NULL,
  descripcion      TEXT         NOT NULL,
  propietario      VARCHAR(190) NOT NULL,          -- quien la graba
  responsable      VARCHAR(190) NOT NULL,          -- quien la tiene asignada ahora
  estado           ENUM('Pendiente','Resuelta','No resuelta') NOT NULL DEFAULT 'Pendiente',
  texto_cierre     TEXT         NULL,
  cerrada_por      VARCHAR(190) NULL,
  creada           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizada      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  cerrada          DATETIME     NULL,
  CONSTRAINT fk_inc_tipo  FOREIGN KEY (tipo_incidencia) REFERENCES tipos_incidencia (codigo) ON UPDATE CASCADE,
  CONSTRAINT fk_inc_aula  FOREIGN KEY (aula)            REFERENCES aulas (codigo)            ON UPDATE CASCADE,
  CONSTRAINT fk_inc_prop  FOREIGN KEY (propietario)     REFERENCES usuarios (correo)         ON UPDATE CASCADE,
  CONSTRAINT fk_inc_resp  FOREIGN KEY (responsable)     REFERENCES usuarios (correo)         ON UPDATE CASCADE,
  CONSTRAINT fk_inc_cerr  FOREIGN KEY (cerrada_por)     REFERENCES usuarios (correo)         ON UPDATE CASCADE,
  KEY idx_inc_prop (propietario, estado),
  KEY idx_inc_resp (responsable, estado)
) ENGINE=InnoDB;

-- Historial: cada acción sobre una incidencia
CREATE TABLE seguimiento (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  incidencia_id  INT UNSIGNED NOT NULL,
  usuario        VARCHAR(190) NOT NULL,
  accion         ENUM('CREADA','INFORMACION','REBOTADA','CERRADA') NOT NULL,
  texto          TEXT         NULL,
  destino        VARCHAR(190) NULL,                -- nuevo responsable (solo en REBOTADA)
  estado         ENUM('Pendiente','Resuelta','No resuelta') NULL,  -- estado tras la acción
  fecha          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_seg_inc  FOREIGN KEY (incidencia_id) REFERENCES incidencias (id) ON DELETE CASCADE,
  CONSTRAINT fk_seg_usu  FOREIGN KEY (usuario)       REFERENCES usuarios (correo) ON UPDATE CASCADE,
  CONSTRAINT fk_seg_dest FOREIGN KEY (destino)       REFERENCES usuarios (correo) ON UPDATE CASCADE,
  KEY idx_seg_inc (incidencia_id, fecha)
) ENGINE=InnoDB;
