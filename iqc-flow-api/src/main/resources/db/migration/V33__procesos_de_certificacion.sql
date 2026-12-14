-- Tablero de procesos (ADR-065): de la solicitud al certificado publicado en IQC Core y en el IAF, por empresa y acreditadora
ALTER TABLE documentos DROP CONSTRAINT documentos_categoria_check;
ALTER TABLE documentos ADD CONSTRAINT documentos_categoria_check CHECK (categoria IN ('ACTA_COMITE_IMPARCIALIDAD',
  'DECLARACION_CONFLICTO', 'CHECKLIST_SUSPENSION', 'TRADUCCION_CERTIFICADO', 'CERTIFICADO_PDF', 'LOGO_MARCA',
  'CARTA_PDF', 'FIRMA_USUARIO', 'EVIDENCIA_COTIZACION', 'EVIDENCIA_PROCESO', 'OTRO'));

-- Formatos que pide cada paso. Al abrir un proceso se copian a él con su versión: los ya enviados no cambian si sale una nueva
CREATE TABLE procesos_catalogo (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  esquema_codigo  VARCHAR(20)   NOT NULL REFERENCES esquemas_acreditacion (codigo),
  paso            VARCHAR(20)   NOT NULL,
  tipos           VARCHAR(20)[] NOT NULL,
  orden           INTEGER       NOT NULL,
  codigo          VARCHAR(30),
  nombre          VARCHAR(200)  NOT NULL,
  version         VARCHAR(10),
  firma_cliente   BOOLEAN       NOT NULL DEFAULT FALSE,
  -- REMOTA e INTEGRADA: solo si la auditoría lo es. OPCIONAL: no cuenta como faltante
  condicion       VARCHAR(10)   CHECK (condicion IN ('REMOTA', 'INTEGRADA', 'OPCIONAL')),
  activo          BOOLEAN       NOT NULL DEFAULT TRUE
);

CREATE TABLE procesos (
  id              UUID PRIMARY KEY,
  organizacion_id UUID         NOT NULL REFERENCES organizaciones (id),
  cliente_id      UUID         NOT NULL REFERENCES clientes (id),
  esquema_codigo  VARCHAR(20)  NOT NULL REFERENCES esquemas_acreditacion (codigo),
  tipo            VARCHAR(20)  NOT NULL CHECK (tipo IN ('INICIAL', 'VIGILANCIA_1', 'VIGILANCIA_2', 'RENOVACION')),
  estado          VARCHAR(10)  NOT NULL DEFAULT 'ABIERTO' CHECK (estado IN ('ABIERTO', 'TERMINADO', 'RECHAZADO', 'CANCELADO')),
  espera_a        VARCHAR(20)  NOT NULL CHECK (espera_a IN ('COMERCIAL', 'OPERACIONES', 'JEFATURA_TECNICA', 'CERTIFICADOS', 'ADMINISTRACION', 'CLIENTE', 'INDIA')),
  remota          BOOLEAN      NOT NULL DEFAULT FALSE,
  -- Desde cuándo cuenta: un certificado emitido antes no es de este proceso
  iniciado_en     DATE         NOT NULL,
  fase1_en        DATE,
  fase2_en        DATE,
  fase2_fin       DATE,
  limite_en       DATE,
  notas           VARCHAR(4000),
  decidido_en     TIMESTAMPTZ,
  decidido_por    UUID         REFERENCES usuarios (id),
  cerrado_en      TIMESTAMPTZ,
  cerrado_por     UUID         REFERENCES usuarios (id),
  motivo_cierre   VARCHAR(500),
  creado_por      UUID         NOT NULL REFERENCES usuarios (id),
  creado_en       TIMESTAMPTZ  NOT NULL,
  CHECK ((estado = 'ABIERTO') = (cerrado_en IS NULL)),
  CHECK (fase2_fin IS NULL OR fase2_fin >= fase2_en)
);
CREATE INDEX procesos_lista ON procesos (organizacion_id, estado);
CREATE INDEX procesos_cliente ON procesos (cliente_id);

CREATE TABLE procesos_normas (
  proceso_id      UUID         NOT NULL REFERENCES procesos (id),
  cliente_id      UUID         NOT NULL REFERENCES clientes (id),
  esquema_codigo  VARCHAR(20)  NOT NULL,
  norma_codigo    VARCHAR(20)  NOT NULL,
  edicion         VARCHAR(20)  NOT NULL,
  abierto         BOOLEAN      NOT NULL DEFAULT TRUE,
  -- El IAF se marca a mano; IQC Core se sabe por el certificado publicado
  iaf_en          DATE,
  iaf_enlace      VARCHAR(500),
  iaf_por         UUID         REFERENCES usuarios (id),
  PRIMARY KEY (proceso_id, norma_codigo),
  FOREIGN KEY (norma_codigo, edicion) REFERENCES ediciones_norma (norma_codigo, edicion),
  CHECK ((iaf_en IS NULL) = (iaf_por IS NULL))
);
-- Una empresa no puede tener dos procesos abiertos de la misma norma con la misma acreditadora
CREATE UNIQUE INDEX procesos_normas_un_abierto ON procesos_normas (cliente_id, esquema_codigo, norma_codigo) WHERE abierto;

CREATE TABLE procesos_pasos (
  proceso_id  UUID        NOT NULL REFERENCES procesos (id),
  paso        VARCHAR(20) NOT NULL,
  orden       INTEGER     NOT NULL,
  estado      VARCHAR(10) NOT NULL CHECK (estado IN ('PENDIENTE', 'ACTUAL', 'HECHO', 'OMITIDO')),
  -- Nulos en los pasos ya hechos cuando el proceso se registró en IQC Core
  desde       TIMESTAMPTZ,
  hasta       TIMESTAMPTZ,
  hecho_por   UUID        REFERENCES usuarios (id),
  PRIMARY KEY (proceso_id, paso)
);
CREATE UNIQUE INDEX procesos_pasos_un_actual ON procesos_pasos (proceso_id) WHERE estado = 'ACTUAL';

CREATE TABLE procesos_documentos (
  id              UUID PRIMARY KEY,
  proceso_id      UUID         NOT NULL REFERENCES procesos (id),
  catalogo_id     UUID         REFERENCES procesos_catalogo (id),
  paso            VARCHAR(20)  NOT NULL,
  orden           INTEGER      NOT NULL,
  codigo          VARCHAR(30),
  nombre          VARCHAR(200) NOT NULL,
  version         VARCHAR(10),
  firma_cliente   BOOLEAN      NOT NULL DEFAULT FALSE,
  condicion       VARCHAR(10),
  estado          VARCHAR(10)  NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'ENVIADO', 'LISTO', 'NO_APLICA')),
  -- NO_APLICA puesto por el sistema (auditoría presencial, paso omitido): se deshace solo si deja de ser cierto
  automatico      BOOLEAN      NOT NULL DEFAULT FALSE,
  nota            VARCHAR(500),
  actualizado_por UUID         REFERENCES usuarios (id),
  actualizado_en  TIMESTAMPTZ
);
CREATE INDEX procesos_documentos_proceso ON procesos_documentos (proceso_id);

-- No se borran: se retiran con motivo, y su fila y su archivo se conservan
CREATE TABLE procesos_archivos (
  id            UUID PRIMARY KEY,
  proceso_id    UUID        NOT NULL REFERENCES procesos (id),
  formato_id    UUID        NOT NULL REFERENCES procesos_documentos (id),
  documento_id  UUID        NOT NULL REFERENCES documentos (id),
  subido_por    UUID        NOT NULL REFERENCES usuarios (id),
  subido_en     TIMESTAMPTZ NOT NULL,
  retirado_por  UUID        REFERENCES usuarios (id),
  retirado_en   TIMESTAMPTZ,
  motivo_retiro VARCHAR(500),
  CHECK ((retirado_en IS NULL) = (retirado_por IS NULL) AND (retirado_en IS NULL) = (motivo_retiro IS NULL))
);
CREATE INDEX procesos_archivos_proceso ON procesos_archivos (proceso_id);

-- Sin importes: solo si están conformes y hasta cuándo se esperan
CREATE TABLE procesos_pagos (
  proceso_id   UUID         NOT NULL REFERENCES procesos (id),
  numero       INTEGER      NOT NULL,
  concepto     VARCHAR(200) NOT NULL,
  -- Nulo: la fecha sale de la regla (firma del contrato o fecha de la auditoría)
  vence_en     DATE,
  pagado_en    DATE,
  pagado_por   UUID         REFERENCES usuarios (id),
  PRIMARY KEY (proceso_id, numero)
);

CREATE TABLE procesos_historial (
  id          UUID PRIMARY KEY,
  proceso_id  UUID          NOT NULL REFERENCES procesos (id),
  en          TIMESTAMPTZ   NOT NULL,
  por         UUID          NOT NULL REFERENCES usuarios (id),
  hecho       VARCHAR(500)  NOT NULL,
  motivo      VARCHAR(500)
);
CREATE INDEX procesos_historial_proceso ON procesos_historial (proceso_id, en);

INSERT INTO procesos_catalogo (esquema_codigo, paso, tipos, orden, codigo, nombre, version, firma_cliente, condicion)
SELECT 'SAE', paso, CASE ambito WHEN 'TODOS' THEN ARRAY['INICIAL', 'RENOVACION', 'VIGILANCIA_1', 'VIGILANCIA_2']
  WHEN 'CERTIFICA' THEN ARRAY['INICIAL', 'RENOVACION'] ELSE ARRAY['VIGILANCIA_1', 'VIGILANCIA_2'] END, orden, codigo, nombre, version, firma, condicion
FROM (VALUES
  ('SOLICITUD',        'TODOS',     10, 'DDC-FRM-011', 'Debida diligencia',                       '02', FALSE, NULL),
  ('SOLICITUD',        'TODOS',     20, 'DDC-FRM-012', 'Matriz de prohibiciones',                 '05', FALSE, NULL),
  ('SOLICITUD',        'TODOS',     30, 'GCO-FRM-008', 'Solicitud de certificación',              '12', TRUE,  NULL),
  ('CONTRATO',         'TODOS',     10, 'GCO-FRM-015', 'Cálculo de días',                         '07', FALSE, NULL),
  ('CONTRATO',         'TODOS',     20, 'GCO-FRM-002', 'Tarifas internas por días auditor',        '01', FALSE, NULL),
  ('CONTRATO',         'TODOS',     30, 'GCO-FRM-004', 'Contrato',                                '10', TRUE,  NULL),
  ('CONTRATO',         'TODOS',     40, 'GCO-FRM-003', 'Cotización',                              '07', TRUE,  NULL),
  ('CONTRATO',         'TODOS',     50, 'GCO-FRM-005', 'Requisitos de certificación',             '05', TRUE,  NULL),
  ('EQUIPO',           'TODOS',     10, 'PDA-FRM-008', 'Programa de auditoría',                   '09', FALSE, NULL),
  ('EQUIPO',           'TODOS',     20, 'PDA-FRM-003', 'Estudio de conflicto de intereses',       '03', TRUE,  NULL),
  ('EQUIPO',           'TODOS',     30, 'PDA-FRM-002', 'Asignación del equipo auditor',           '03', FALSE, NULL),
  ('EQUIPO',           'TODOS',     40, 'PDA-FRM-006', 'Aprobación del equipo auditor',           '03', TRUE,  NULL),
  ('EQUIPO',           'TODOS',     50, 'PDA-FRM-009', 'Pruebas técnicas de auditoría remota',    '04', FALSE, 'REMOTA'),
  ('FASE1',            'CERTIFICA', 10, 'PDA-FRM-004', 'Plan de auditoría de fase 1',             '05', FALSE, NULL),
  ('FASE1',            'CERTIFICA', 20, 'EDA-FRM-003', 'Informe de fase 1',                       '06', FALSE, NULL),
  ('FASE2',            'CERTIFICA', 10, 'PDA-FRM-007', 'Plan de auditoría de fase 2',             '06', FALSE, NULL),
  ('FASE2',            'CERTIFICA', 20, 'EDA-FRM-011', 'Medición del nivel de integración',       '02', FALSE, 'INTEGRADA'),
  ('FASE2',            'CERTIFICA', 30, 'EDA-FRM-005', 'Informe de fase 2',                       '08', TRUE,  NULL),
  ('FASE2',            'CERTIFICA', 40, 'EDA-FRM-006', 'Lista de verificación',                   '07', FALSE, NULL),
  ('AUDITORIA',        'VIGILANCIA', 10, 'PDA-FRM-007', 'Plan de auditoría',                      '06', FALSE, NULL),
  ('AUDITORIA',        'VIGILANCIA', 20, 'EDA-FRM-011', 'Medición del nivel de integración',      '02', FALSE, 'INTEGRADA'),
  ('AUDITORIA',        'VIGILANCIA', 30, 'EDA-FRM-005', 'Informe de auditoría',                   '08', TRUE,  NULL),
  ('AUDITORIA',        'VIGILANCIA', 40, 'EDA-FRM-006', 'Lista de verificación',                  '07', FALSE, NULL),
  ('NO_CONFORMIDADES', 'TODOS',     10, 'EDA-FRM-007', 'Plan de acción correctivo',               '04', FALSE, NULL),
  ('DECISION',         'TODOS',     10, 'DDC-FRM-008', 'Decisión de certificación',               '04', FALSE, NULL),
  ('DECISION',         'CERTIFICA', 20, 'DDC-FRM-007', 'Orden de emisión',                        '07', FALSE, NULL),
  ('EMISION',          'CERTIFICA', 10, 'DDC-FRM-015', 'Certificado',                             '08', FALSE, NULL),
  ('EMISION',          'CERTIFICA', 20, 'DDC-FRM-013', 'Matriz de cumplimiento',                  '03', FALSE, NULL),
  ('EMISION',          'CERTIFICA', 30, 'DDC-FRM-018', 'Checklist de emisión',                    '1',  FALSE, NULL),
  ('ENTREGA',          'CERTIFICA', 10, NULL,          'Carta de entrega',                        NULL, TRUE,  NULL),
  ('ENTREGA',          'CERTIFICA', 20, 'EDA-FRM-009', 'Evaluación del equipo auditor',           '2',  FALSE, NULL),
  ('ENTREGA',          'CERTIFICA', 30, 'EDA-FRM-010', 'Evaluación del experto técnico',          '1',  FALSE, 'OPCIONAL'),
  ('ENTREGA',          'CERTIFICA', 40, 'GCO-FRM-012', 'Encuesta de satisfacción',                '5',  FALSE, 'OPCIONAL'),
  ('CONTINUIDAD',      'VIGILANCIA', 10, NULL,         'Carta de continuidad firmada por Gerencia', NULL, FALSE, NULL),
  ('CONTINUIDAD',      'VIGILANCIA', 20, 'EDA-FRM-009', 'Evaluación del equipo auditor',          '2',  FALSE, NULL),
  ('CONTINUIDAD',      'VIGILANCIA', 30, 'EDA-FRM-010', 'Evaluación del experto técnico',         '1',  FALSE, 'OPCIONAL'),
  ('CONTINUIDAD',      'VIGILANCIA', 40, 'GCO-FRM-012', 'Encuesta de satisfacción',               '5',  FALSE, 'OPCIONAL')
) AS f (paso, ambito, orden, codigo, nombre, version, firma, condicion);

-- India: IQC aún no confirma qué documentos lleva cada fase; en cada proceso se pueden agregar los que falten
INSERT INTO procesos_catalogo (esquema_codigo, paso, tipos, orden, nombre, firma_cliente, condicion)
SELECT 'IQC_GLOBAL', paso, ARRAY['INICIAL', 'RENOVACION'], orden, nombre, firma, condicion
FROM (VALUES
  ('SOLICITUD',         10, 'Solicitud de certificación',             TRUE,  NULL),
  ('APPLICATION',       10, 'Application',                            FALSE, NULL),
  ('PROPOSAL',          10, 'Proposal',                               FALSE, NULL),
  ('PAQUETE',           10, 'Paquete de India o borradores propios',  FALSE, NULL),
  ('OBSERVACIONES',     10, 'Respuesta a las observaciones',          FALSE, NULL),
  ('CERTIFICADO_INDIA', 10, 'Certificado emitido por India',          FALSE, NULL),
  ('TRADUCCION',        10, 'Certificado traducido al español',       FALSE, NULL),
  ('TRADUCCION',        20, 'Carta de entrega',                       TRUE,  NULL),
  ('TRADUCCION',        30, 'Encuesta de satisfacción',               FALSE, 'OPCIONAL')
) AS f (paso, orden, nombre, firma, condicion);

INSERT INTO permisos (codigo, modulo, descripcion) VALUES
  ('procesos:leer',      'procesos', 'Ver el tablero de procesos de certificación y sus documentos'),
  ('procesos:gestionar', 'procesos', 'Abrir procesos, avanzarlos y registrar sus documentos y pagos');

-- MASTER recibe todos los permisos al arrancar. Cada área lleva una parte del proceso, así que todas lo gestionan
INSERT INTO roles_permisos (rol_id, permiso_codigo)
SELECT r.id, p.codigo FROM roles r JOIN permisos p ON p.codigo IN ('procesos:leer', 'procesos:gestionar')
WHERE r.organizacion_id IS NULL
  AND r.codigo IN ('ADMINISTRADOR', 'COMERCIAL', 'COORDINADOR_AUDITORIAS', 'RESPONSABLE_CERTIFICACIONES', 'ADMINISTRACION_LOGISTICA', 'CERTIFICADOS')
  AND NOT EXISTS (SELECT 1 FROM roles_permisos x WHERE x.rol_id = r.id AND x.permiso_codigo = p.codigo);
