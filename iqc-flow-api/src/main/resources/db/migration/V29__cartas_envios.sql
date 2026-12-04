-- Envíos por correo de cada carta (ADR-056): a quién, con qué cuenta, quién y cuándo. Al eliminar la carta se van sus envíos;
-- la bitácora conserva el rastro
CREATE TABLE cartas_envios (
  id               UUID PRIMARY KEY,
  organizacion_id  UUID          NOT NULL REFERENCES organizaciones (id),
  carta_id         UUID          NOT NULL REFERENCES cartas (id) ON DELETE CASCADE,
  cuenta           VARCHAR(40)   NOT NULL,
  para             VARCHAR(1000) NOT NULL,
  asunto           VARCHAR(400)  NOT NULL,
  mensaje_id       VARCHAR(500),
  enviado_por      UUID          NOT NULL REFERENCES usuarios (id),
  enviado_en       TIMESTAMPTZ   NOT NULL
);
CREATE INDEX cartas_envios_carta ON cartas_envios (carta_id, enviado_en DESC);
