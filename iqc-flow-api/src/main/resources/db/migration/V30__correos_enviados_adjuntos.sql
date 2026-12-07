-- Adjuntos de lo enviado desde la bandeja (ADR-059): sus datos van con el correo (como en correos_recibidos) y el contenido aparte,
-- para que listar lo enviado no lo cargue
ALTER TABLE correos_enviados ADD COLUMN adjuntos JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE correos_enviados_adjuntos (
  enviado_id UUID     NOT NULL REFERENCES correos_enviados (id) ON DELETE CASCADE,
  indice     SMALLINT NOT NULL,
  contenido  BYTEA    NOT NULL,
  PRIMARY KEY (enviado_id, indice)
);
