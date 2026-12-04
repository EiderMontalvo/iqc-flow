-- Seguimientos que avanzan solos (ADR-052): cada tipo puede tener el rol que lo atiende; las tareas automáticas se asignan a
-- una persona de ese rol (la que menos tiene abiertas) si el responsable del expediente no lo tiene. Tipos nuevos de la cadena
-- auditoría → decisión → entrega
ALTER TABLE tipos_tarea ADD COLUMN rol_responsable VARCHAR(40);

INSERT INTO tipos_tarea (codigo, nombre, prioridad_por_defecto, orden) VALUES
  ('EJECUTAR_AUDITORIA', 'Ejecutar auditoría', 'ALTA', 75),
  ('DECISION_CERTIFICACION', 'Decisión de certificación', 'ALTA', 76),
  ('ENTREGA_CERTIFICADOS', 'Entrega de certificados', 'NORMAL', 77)
ON CONFLICT (codigo) DO NOTHING;

UPDATE tipos_tarea SET rol_responsable = 'COORDINADOR_AUDITORIAS' WHERE codigo IN ('PROGRAMAR_AUDITORIA', 'EJECUTAR_AUDITORIA');
UPDATE tipos_tarea SET rol_responsable = 'RESPONSABLE_CERTIFICACIONES' WHERE codigo IN ('DECISION_CERTIFICACION', 'SEGUIMIENTO_SUSPENSION');
UPDATE tipos_tarea SET rol_responsable = 'ADMINISTRACION_LOGISTICA' WHERE codigo IN ('ENTREGA_CERTIFICADOS', 'SEGUIMIENTO_PAGO', 'ENVIO_CARTA', 'ENVIO_DOCUMENTO');
UPDATE tipos_tarea SET rol_responsable = 'COMERCIAL' WHERE codigo IN ('RECORDATORIO_COTIZACION', 'SEGUIMIENTO_COMERCIAL');
