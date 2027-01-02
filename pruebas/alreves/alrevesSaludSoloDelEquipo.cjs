// Prueba al revés del guardián saludSoloDelEquipo (1 ene: un reporte de salud sobre un pedido).
const L = 'apps/web/lib/salud-pedido.ts', S = 'packages/db/migrations/1516_salud_con_un_pedido.sql';
const bien = require('../lib/alreves-casos.cjs')('saludSoloDelEquipo', [
  [L, ' and ${ABIERTO("health_report", "$1", "h.id::text")}', '', 'con el caso abierto'],
  [L, 'if (!h.abierto) return no(', 'if (false) return no(', 'con el caso abierto, y nunca'],
  [L, 'if (await esSuPersona(c, s.id, ...P.cuentas)) return SUYO;', '', 'nunca lo suyo'],
  [L, 'after: { caso: "contestado" }, reason: "Reservado: la respuesta está en el caso." }', 'after: { caso: "contestado" }, reason: t }', 'de qué se trata'],
  ['apps/web/lib/colas.ts', '["salud", "cuidado", ', '["cuidado", "salud", ', 'la primera'],
  ['apps/web/lib/delicado-equipo.ts', ".queue = 'salud' then true", ".queue = 'salud' then false", 'siempre reservados'],
  ['apps/web/lib/fotos-privadas.ts', ' and ${ABIERTO("health_report", "$2", "q.subject_id")}', '', 'su foto'],
  ['apps/web/lib/ayuda.ts', 'import "server-only";', 'import "server-only";\nexport const malo = `select body from health_reports`;', 'dato de salud'],
  [S, 'create policy acceso on health_reports to tolatino_app using ((select acceso_ve_todo())', 'create policy acceso on health_reports to tolatino_app using (business_id = (select acceso_negocio()) or (select acceso_ve_todo())', 'no tiene paso'],
  [S, 'and new.reply is not null and acceso_ve_todo()', 'and new.reply is not null', 'solo el equipo lo contesta'],
]);
console.log(bien ? '✓ todos los defectos se cazaron' : '✗ algún defecto no se cazó');
process.exit(bien ? 0 : 1);
