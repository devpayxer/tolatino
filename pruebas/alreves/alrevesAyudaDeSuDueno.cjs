// Prueba al revés del guardián ayudaDeSuDueno (1 ene: la ayuda es de quien vendió).
const W = 'apps/web', S = `${W}/lib/de-quien-sql.ts`, R = `${W}/lib/ayuda-de-quien.ts`, AY = `${W}/lib/ayuda.ts`, AC = `${W}/lib/ayuda-cita.ts`, H = ' and ${AYUDA_DE_HOY()}';
const bien = require('../lib/alreves-casos.cjs')('ayudaDeSuDueno', [
  [S, '${p}.operation_id), true))`', '${p}.operation_id), false))`', 'la regla es la de Cobros'],
  [S, "${h}.reason in ('noatendio', 'sifui') and ", '', 'de quien atendió la visita'],
  [R, ' and not ${AYUDA_DE_HOY()} for update of h skip locked', ' for update of h skip locked', 'pasa al equipo'],
  [AY, `and o.kind = 'order'${H} order by`, "and o.kind = 'order' order by", 'sin mirar de quién son'],
  [AY, `h.status = 'open'${H}\``, "h.status = 'open'`", 'de quién es la ayuda en 5 sitios'],
  [AC, `'private_event')${H} order by`, "'private_event') order by", 'sin mirar de quién son'],
  [`${W}/lib/fotos-privadas.ts`, H, '', 'de quién es la ayuda en 1 sitio'],
  [`${W}/lib/boletos-despues.ts`, H, '', 'de quién es la ayuda en 1 sitio'],
  [`${W}/lib/ve-telefono.ts`, ' and ${AYUDA_DE_HOY("hr")}', '', 'de quién es la ayuda en 1 sitio'],
  [`${W}/lib/garantia-reclamo.ts`, H, '', 'de quién es la ayuda en 1 sitio'],
  [`${W}/lib/soporte.ts`, 'import ', 'export const espia = "select 1 from help_requests h where h.business_id = $1";\nimport ', 'sin mirar de quién son'],
  [AY, 'if (tpl === "biz_help" && !h.deHoy) return;', '', 'solo sale si la ayuda es suya'],
  [AC, '(tpl.startsWith("biz_") && !h.deHoy)', 'false', 'solo sale si la ayuda es suya'],
  [AC, 'await pasarLoDeAntes(c, o.business_id, o.id);', '', 'desde el principio'],
  [`${W}/lib/negocio-cambios.ts`, 'if (b.owner !== uid) await (await import("./ayuda-de-quien")).pasarLoDeAntes(c, bid);', '', 'las ayudas abiertas pasan al equipo'],
  [`${W}/app/panel/acciones-pedidos.ts`, 'if (!p.suyo) return no(', 'if (false) return no(', 'lo decide el equipo'],
  [`${W}/lib/mesa-qr-cobro.ts`, 'if (!o.deHoy) return no(', 'if (false) return no(', 'lo decide el equipo'],
  [`${W}/lib/mayoreo.ts`, 'if (o.status === "done" && !(await c.query', 'if (false && !(await c.query', 'lo decide el equipo'],
  [`${W}/lib/lugar-pedido.ts`, ' and ${AYUDA_DE_HOY("hr")}', '', 'de quién es la ayuda en 2 sitios'],
  [`${W}/lib/ayuda-plan.ts`, H, '', 'de quién es la ayuda en 1 sitio'],
  [AC, 'if (!h.deHoy && h.offer && h.offer > maxi) return NO_ESTA;', '', 'la arregla el equipo'],
  [AC, 'if (!h.deHoy) return NO_ESTA; ', '', 'la arregla el equipo'],
  [AC, '    alEquipo ||= o.aus;\n', '    await pasarLoDeAntes(c, o.business_id, o.id);\n    alEquipo ||= o.aus;\n', 'con su prioridad alta'],
  [`${W}/app/admin/acciones-colas.ts`, H, '', 'de quién es la ayuda en 1 sitio'],
  [`${W}/lib/citas-no-atendida.ts`, 'if (o.deHoy) await avisarNegocio(', 'await avisarNegocio(', 'solo le llega al negocio si la ayuda es suya'],
  [`${W}/lib/cita-no-llego.ts`, 'if (o.deHoy) await avisarNegocio(', 'await avisarNegocio(', 'solo le llega al negocio si la ayuda es suya'],
  [`${W}/app/api/ayuda/foto/[id]/route.ts`, '!m.reservada && m.deHoy', '!m.reservada', 'solo si es suya'],
]);
console.log(bien ? '✓ todos los defectos se cazaron' : '✗ algún defecto no se cazó');
process.exit(bien ? 0 : 1);
