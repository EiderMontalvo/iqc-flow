-- Normas y ediciones que emite cada esquema de acreditación (dato del usuario, 30/11/2026). Un esquema SIN filas aquí
-- emite cualquier norma del catálogo; con filas, solo esas. Los datos reales coinciden: con SAE solo hay
-- ISO 14001:2015, ISO 37001:2016 e ISO 37001:2025
CREATE TABLE esquemas_normas (
  esquema_codigo VARCHAR(20) NOT NULL REFERENCES esquemas_acreditacion (codigo),
  norma_codigo   VARCHAR(20) NOT NULL,
  edicion        VARCHAR(20) NOT NULL,
  PRIMARY KEY (esquema_codigo, norma_codigo, edicion),
  FOREIGN KEY (norma_codigo, edicion) REFERENCES ediciones_norma (norma_codigo, edicion)
);

INSERT INTO esquemas_normas (esquema_codigo, norma_codigo, edicion) VALUES
  ('SAE', 'ISO_14001', '2015'),
  ('SAE', 'ISO_37001', '2016'),
  ('SAE', 'ISO_37001', '2025');
