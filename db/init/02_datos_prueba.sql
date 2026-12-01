-- Datos de prueba generados con tools/excel_a_sql.py a partir de datos/Base_de_Datos.xlsx
SET NAMES utf8mb4;

-- Usuarios (3)
INSERT INTO usuarios (correo, nombre) VALUES
  ('jr.pellicermarco@edu.gva.es', 'José Ramón Pellicer Marco'),
  ('mc.safontricharte@edu.gva.es', 'María Carmen Safont Richarte'),
  ('m.arnauhuerta@edu.gva.es', 'Manuel Arnau Huerta');

-- Tipos de Aula (3)
INSERT INTO tipos_aula (codigo, descripcion) VALUES
  ('INF', 'Aula Informática'),
  ('GEN', 'Aula General'),
  ('OTR', 'Otras');

-- Tipos de Incidencia (6)
INSERT INTO tipos_incidencia (codigo, descripcion, responsable) VALUES
  ('EQ-INF', 'Incidencias de equipos de aula de informática', NULL),
  ('EQ-AULA', 'Incidencias de equipos de aula genérica', 'mc.safontricharte@edu.gva.es'),
  ('EQ-CENTRO', 'Incidencias de equipos del centro', 'mc.safontricharte@edu.gva.es'),
  ('RED', 'Incidencias de la red', 'm.arnauhuerta@edu.gva.es'),
  ('RED-FISICA', 'Incidencias del cableado de red', 'm.arnauhuerta@edu.gva.es'),
  ('MANTENIMIENTO', 'Incidencias de mantenimiento general', 'jr.pellicermarco@edu.gva.es');

-- Incidencia-Aula (12)
INSERT INTO incidencia_aula (tipo_incidencia, tipo_aula) VALUES
  ('EQ-INF', 'INF'),
  ('EQ-AULA', 'GEN'),
  ('EQ-CENTRO', 'OTR'),
  ('RED', 'INF'),
  ('RED', 'GEN'),
  ('RED', 'OTR'),
  ('RED-FISICA', 'INF'),
  ('RED-FISICA', 'GEN'),
  ('RED-FISICA', 'OTR'),
  ('MANTENIMIENTO', 'INF'),
  ('MANTENIMIENTO', 'GEN'),
  ('MANTENIMIENTO', 'OTR');

-- Aulas (49)
INSERT INTO aulas (codigo, descripcion, tipo_aula, responsable) VALUES
  ('I-1', 'Aula I-1', 'INF', 'jr.pellicermarco@edu.gva.es'),
  ('I-2', 'Aula I-2', 'INF', 'jr.pellicermarco@edu.gva.es'),
  ('I-3', 'Aula I-3', 'INF', 'jr.pellicermarco@edu.gva.es'),
  ('I-4', 'Aula I-4', 'INF', 'jr.pellicermarco@edu.gva.es'),
  ('I-5', 'Aula I-5', 'INF', 'jr.pellicermarco@edu.gva.es'),
  ('I-6', 'Aula I-6', 'INF', 'jr.pellicermarco@edu.gva.es'),
  ('I-7', 'Aula I-7', 'INF', 'jr.pellicermarco@edu.gva.es'),
  ('I-8', 'Aula I-8', 'INF', 'jr.pellicermarco@edu.gva.es'),
  ('I-9', 'Aula I-9', 'INF', 'jr.pellicermarco@edu.gva.es'),
  ('I-55', 'Aula I-55', 'INF', 'jr.pellicermarco@edu.gva.es'),
  ('E-10', 'Aula E-10', 'GEN', NULL),
  ('E-11', 'Aula E-11', 'GEN', NULL),
  ('E-12', 'Aula E-12', 'GEN', NULL),
  ('E-13', 'Aula E-13', 'GEN', NULL),
  ('E-14', 'Aula E-14', 'GEN', NULL),
  ('E-15', 'Aula E-15', 'GEN', NULL),
  ('E-16', 'Aula E-16', 'GEN', NULL),
  ('E-17', 'Aula E-17', 'GEN', NULL),
  ('E-18', 'Aula E-18', 'GEN', NULL),
  ('E-19', 'Aula E-19', 'GEN', NULL),
  ('E-20', 'Aula E-20', 'GEN', NULL),
  ('E-21', 'Aula E-21', 'GEN', NULL),
  ('E-22', 'Aula E-22', 'GEN', NULL),
  ('E-23', 'Aula E-23', 'GEN', NULL),
  ('E-24', 'Aula E-24', 'GEN', NULL),
  ('E-25', 'Aula E-25', 'GEN', NULL),
  ('E-26', 'Aula E-26', 'GEN', NULL),
  ('E-27', 'Aula E-27', 'GEN', NULL),
  ('E-28', 'Aula E-28', 'GEN', NULL),
  ('E-29', 'Aula E-29', 'GEN', NULL),
  ('B-10', 'Aula B-10', 'GEN', NULL),
  ('B-11', 'Aula B-11', 'GEN', NULL),
  ('B-12', 'Aula B-12', 'GEN', NULL),
  ('B-20', 'Aula B-20', 'GEN', NULL),
  ('B-21', 'Aula B-21', 'GEN', NULL),
  ('B-22', 'Aula B-22', 'GEN', NULL),
  ('C-10', 'Aula C-10', 'GEN', NULL),
  ('C-11', 'Aula C-11', 'GEN', NULL),
  ('C-12', 'Aula C-12', 'GEN', NULL),
  ('C-13', 'Aula C-13', 'GEN', NULL),
  ('D-1', 'Aula D-1', 'GEN', NULL),
  ('D-2', 'Aula D-2', 'GEN', NULL),
  ('D-3', 'Aula D-3', 'GEN', NULL),
  ('D-4', 'Aula D-4', 'GEN', NULL),
  ('D-5', 'Aula D-5', 'GEN', NULL),
  ('P-1', 'Aula P-1', 'GEN', NULL),
  ('P-2', 'Aula P-2', 'GEN', NULL),
  ('Biblioteca', 'Biblioteca', 'OTR', NULL),
  ('Otros', 'Otros', 'OTR', NULL);
