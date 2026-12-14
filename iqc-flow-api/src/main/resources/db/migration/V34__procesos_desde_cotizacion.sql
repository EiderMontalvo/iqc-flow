-- Un proceso puede nacer de una cotización aceptada (ADR-066) y recibir sus archivos. Una cotización puede abrir varios: uno por acreditadora
ALTER TABLE procesos ADD COLUMN cotizacion_id UUID REFERENCES cotizaciones (id);
CREATE INDEX procesos_cotizacion ON procesos (cotizacion_id) WHERE cotizacion_id IS NOT NULL;

-- El archivo es el mismo documento de la evidencia: no se duplica
ALTER TABLE procesos_archivos ADD COLUMN evidencia_id UUID REFERENCES cotizaciones_evidencias (id);
CREATE INDEX procesos_archivos_evidencia ON procesos_archivos (evidencia_id) WHERE evidencia_id IS NOT NULL;

-- Qué evidencias de la cotización van a cada formato. No depende del código, que MASTER puede cambiar
ALTER TABLE procesos_catalogo ADD COLUMN evidencias VARCHAR(20)[] NOT NULL DEFAULT '{}';
UPDATE procesos_catalogo SET evidencias = '{SOLICITUD}' WHERE paso = 'SOLICITUD' AND nombre = 'Solicitud de certificación';
UPDATE procesos_catalogo SET evidencias = '{CALCULO_DIAS}' WHERE codigo = 'GCO-FRM-015';
UPDATE procesos_catalogo SET evidencias = '{PROPUESTA,RESPUESTA}' WHERE codigo = 'GCO-FRM-003';
UPDATE procesos_catalogo SET evidencias = '{CONTRATO}' WHERE codigo = 'GCO-FRM-004';
