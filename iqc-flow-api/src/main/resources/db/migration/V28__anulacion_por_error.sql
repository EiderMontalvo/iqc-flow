-- Dos clases de anulación de un certificado personal (ADR-054): por ERROR DE REGISTRO (datos mal llenados, se emitió por
-- equivocación: nunca debió existir) se oculta de la consulta pública y se puede eliminar; la anulación FORMAL de uno que sí se
-- entregó se sigue mostrando como anulado, para que quien tenga el PDF impreso vea que ya no vale, y no se puede eliminar
ALTER TABLE certificados_personales ADD COLUMN anulado_por_error BOOLEAN NOT NULL DEFAULT FALSE;
-- Los anulados hasta hoy (01/12/2026) fueron todos «emitido por error», recién registrados y anulados minutos después
UPDATE certificados_personales SET anulado_por_error = TRUE WHERE estado = 'ANULADO' AND motivo_anulacion ILIKE '%error%';
