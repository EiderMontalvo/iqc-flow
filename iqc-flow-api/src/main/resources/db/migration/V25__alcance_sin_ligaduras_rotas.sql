-- Los alcances importados de la plataforma anterior se copiaron de PDF: la ligadura «fi»/«fl» quedó como el carácter de
-- control 0x1F («edi?caciones», «?exible»). Se repone: «fl» antes de «exib» (único caso visto) y «fi» en el resto. El
-- importador ya lo limpia (AnalizadorLegado.alcanceLegible); esto arregla lo ya importado. La publicación vuelve a
-- escribir sola los certificados que cambian (huella)
UPDATE certificados SET alcance = replace(regexp_replace(alcance, chr(31) || '(exib)', 'fl\1', 'g'), chr(31), 'fi')
WHERE alcance LIKE '%' || chr(31) || '%';
UPDATE expedientes SET alcance = replace(regexp_replace(alcance, chr(31) || '(exib)', 'fl\1', 'g'), chr(31), 'fi')
WHERE alcance LIKE '%' || chr(31) || '%';
