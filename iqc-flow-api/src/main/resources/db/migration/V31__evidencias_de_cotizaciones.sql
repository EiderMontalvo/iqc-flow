-- Evidencias de cada cotización para las auditorías que recibe IQC (ADR-060): solicitud, cálculo de días, propuesta, respuesta, contrato
ALTER TABLE documentos DROP CONSTRAINT documentos_categoria_check;
ALTER TABLE documentos ADD CONSTRAINT documentos_categoria_check CHECK (categoria IN ('ACTA_COMITE_IMPARCIALIDAD',
  'DECLARACION_CONFLICTO', 'CHECKLIST_SUSPENSION', 'TRADUCCION_CERTIFICADO', 'CERTIFICADO_PDF', 'LOGO_MARCA',
  'CARTA_PDF', 'FIRMA_USUARIO', 'EVIDENCIA_COTIZACION', 'OTRO'));

-- No se borran: una evidencia se retira con motivo, y su fila y su archivo se conservan
CREATE TABLE cotizaciones_evidencias (
  id              UUID PRIMARY KEY,
  organizacion_id UUID        NOT NULL REFERENCES organizaciones (id),
  cotizacion_id   UUID        NOT NULL REFERENCES cotizaciones (id),
  documento_id    UUID        NOT NULL REFERENCES documentos (id),
  tipo            VARCHAR(20) NOT NULL CHECK (tipo IN ('SOLICITUD', 'CALCULO_DIAS', 'PROPUESTA', 'RESPUESTA', 'CONTRATO', 'OTRO')),
  descripcion     VARCHAR(500),
  subida_por      UUID        NOT NULL REFERENCES usuarios (id),
  subida_en       TIMESTAMPTZ NOT NULL,
  retirada_por    UUID        REFERENCES usuarios (id),
  retirada_en     TIMESTAMPTZ,
  motivo_retiro   VARCHAR(500),
  CHECK ((retirada_en IS NULL) = (retirada_por IS NULL) AND (retirada_en IS NULL) = (motivo_retiro IS NULL))
);
CREATE INDEX cotizaciones_evidencias_cotizacion ON cotizaciones_evidencias (cotizacion_id, tipo);
