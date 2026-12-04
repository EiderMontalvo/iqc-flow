-- Tipos de correo nuevos: APELACION (separada de RECLAMO, como en ISO/IEC 17021-1), REBOTE (aviso de no entregado) y
-- SOSPECHOSO (phishing). Los dos últimos, como PUBLICIDAD, son correo no deseado y se ven aparte de la bandeja
ALTER TABLE correos_recibidos DROP CONSTRAINT IF EXISTS correos_recibidos_tipo_check;
ALTER TABLE correos_recibidos ADD CONSTRAINT correos_recibidos_tipo_check
  CHECK (tipo IN ('COTIZACION', 'PAGO', 'AUDITORIA', 'CERTIFICADO', 'RECLAMO', 'APELACION', 'PUBLICIDAD', 'REBOTE', 'SOSPECHOSO', 'OTRO'));
