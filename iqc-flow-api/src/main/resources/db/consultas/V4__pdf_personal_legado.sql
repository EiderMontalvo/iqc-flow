-- Certificados personales importados: su PDF sigue en la plataforma anterior (como url_documento_legado en
-- certificados_publicos). La consulta lo ofrece mientras no se haya copiado a IQC Flow
ALTER TABLE personales_publicos ADD COLUMN url_documento_legado VARCHAR(2048);
