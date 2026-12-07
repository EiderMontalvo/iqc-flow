-- Encuestas de satisfacción del cliente (ADR-061): una por empresa, servicio y año, que se responde una sola vez con su enlace
CREATE TABLE encuestas (
  id                  UUID PRIMARY KEY,
  organizacion_id     UUID          NOT NULL REFERENCES organizaciones (id),
  cliente_id          UUID          NOT NULL REFERENCES clientes (id),
  servicio            VARCHAR(20)   NOT NULL CHECK (servicio IN ('CERTIFICACION', 'VIGILANCIA', 'RECERTIFICACION', 'OTRO')),
  anio                INTEGER       NOT NULL CHECK (anio BETWEEN 2000 AND 2100),
  -- Normas certificadas del cliente al crearla: los resultados por norma no cambian si después cambian sus certificados
  normas              VARCHAR(20)[] NOT NULL DEFAULT '{}',
  token               VARCHAR(64)   NOT NULL UNIQUE,
  estado              VARCHAR(12)   NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'RESPONDIDA', 'ANULADA')),
  vence_en            DATE          NOT NULL,
  creada_por          UUID          NOT NULL REFERENCES usuarios (id),
  creada_en           TIMESTAMPTZ   NOT NULL,
  -- Último envío por correo
  enviada_en          TIMESTAMPTZ,
  enviada_a           VARCHAR(1000),
  enviada_por         UUID          REFERENCES usuarios (id),
  anulada_en          TIMESTAMPTZ,
  anulada_por         UUID          REFERENCES usuarios (id),
  motivo_anulacion    VARCHAR(500),
  -- Respuesta. Calificaciones de 1 a 5 (nulo: no aplica) y recomendación de 0 a 10
  respondida_en       TIMESTAMPTZ,
  respondida_por      VARCHAR(200),
  cargo               VARCHAR(150),
  version_preguntas   INTEGER,
  atencion            SMALLINT CHECK (atencion BETWEEN 1 AND 5),
  planificacion       SMALLINT CHECK (planificacion BETWEEN 1 AND 5),
  equipo_auditor      SMALLINT CHECK (equipo_auditor BETWEEN 1 AND 5),
  informe             SMALLINT CHECK (informe BETWEEN 1 AND 5),
  plazos              SMALLINT CHECK (plazos BETWEEN 1 AND 5),
  satisfaccion        SMALLINT CHECK (satisfaccion BETWEEN 1 AND 5),
  recomendacion       SMALLINT CHECK (recomendacion BETWEEN 0 AND 10),
  comentario          VARCHAR(4000),
  CHECK ((estado = 'RESPONDIDA') = (respondida_en IS NOT NULL)),
  CHECK (estado <> 'RESPONDIDA' OR (respondida_por IS NOT NULL AND satisfaccion IS NOT NULL AND recomendacion IS NOT NULL AND version_preguntas IS NOT NULL)),
  CHECK ((estado = 'ANULADA') = (anulada_en IS NOT NULL))
);
-- La empresa no puede tener dos encuestas (ni dos respuestas) del mismo servicio y año
CREATE UNIQUE INDEX encuestas_una_por_servicio ON encuestas (organizacion_id, cliente_id, servicio, anio) WHERE estado <> 'ANULADA';
CREATE INDEX encuestas_lista ON encuestas (organizacion_id, anio, creada_en DESC);

-- Una respuesta es evidencia: ni se cambia ni se borra
CREATE FUNCTION encuesta_respondida_inmutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.estado = 'RESPONDIDA' THEN RAISE EXCEPTION 'La encuesta % ya fue respondida y no se puede modificar', OLD.id; END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER encuestas_inmutables BEFORE UPDATE OR DELETE ON encuestas FOR EACH ROW EXECUTE FUNCTION encuesta_respondida_inmutable();

INSERT INTO permisos (codigo, modulo, descripcion) VALUES
  ('encuestas:leer',      'encuestas', 'Ver las encuestas de satisfacción y sus resultados'),
  ('encuestas:gestionar', 'encuestas', 'Crear, enviar y anular encuestas de satisfacción');

-- MASTER recibe todos los permisos al arrancar. Quien audita no las ve: el cliente opina sobre el equipo auditor
INSERT INTO roles_permisos (rol_id, permiso_codigo)
SELECT r.id, p.codigo FROM roles r JOIN permisos p ON p.codigo IN ('encuestas:leer', 'encuestas:gestionar')
WHERE r.organizacion_id IS NULL AND r.codigo IN ('ADMINISTRADOR', 'COMERCIAL', 'ADMINISTRACION_LOGISTICA')
  AND NOT EXISTS (SELECT 1 FROM roles_permisos x WHERE x.rol_id = r.id AND x.permiso_codigo = p.codigo);
