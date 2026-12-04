-- Alta de una persona con su buzón de correo corporativo (@iqcperu.net, cPanel de BanaHosting). Cada buzón ocupa espacio
-- del plan: solo MASTER (recibe todos los permisos al arrancar, PermisosPorParametros); ningún otro rol lo trae
INSERT INTO permisos (codigo, modulo, descripcion) VALUES
  ('buzones:crear', 'identidad', 'Crear el buzón de correo de la empresa al dar de alta a una persona');
