// Prueba al revés del guardián nadaDeQuienSeFue (Equipo E-4): cada caso quita una de las reglas de qué pasa con lo de quien se va, y el guardián tiene que decirlo con SU mensaje.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const RZ = ENT.RAIZ, G = 'nadaDeQuienSeFue';
const S = 'apps/web/lib/equipo-salida.ts', R = 'apps/web/lib/citas-relevo.ts', N = 'apps/web/lib/citas-negocio.ts', F = 'apps/web/lib/citas-flujo.ts', B = 'apps/web/lib/barrido.ts', A = 'apps/web/app/panel/acciones-equipo.ts', M = 'packages/db/migrations/1245_quitar_sin_dejar_citas.sql';
const casos = [
  [M, "o.status in ('pending', 'change_proposed', 'confirmed') and coalesce(o.status_detail, '') not in ('done', 'noshow')", "o.status = 'confirmed'", 'viva = pendiente'],
  [M, 'set member_id = null, updated_at', 'set updated_at', 'la cita queda por asignar'],
  [M, "    update change_proposals set status = 'declined', answered_at = now() where operation_id = r.id and kind = 'time' and status = 'open';\n", '', 'se cierran sus propuestas'],
  [M, '    update chat_threads set assigned_user_id = null where', '    perform 1 from chat_threads where', 'sus conversaciones se sueltan'],
  [M, "m.id = new.member_id and m.business_id = new.business_id and m.status = 'active' for share", 'm.id = new.member_id for share', 'solo con quien está activo'],
  [M, "when (new.status = 'removed' and old.status is distinct from 'removed') execute", "when (new.removed_reason = 'owner') execute", 'el disparador de quien sale'],
  [M, 'before insert or update of member_id, status on operations', 'before insert on operations', 'el disparador de la cita con quien está'],
  [A, 'if (t && t.citas + t.empezadas > 0) {', 'if (x) {', 'primero se decide qué pasa con ellas'],
  [A, 'exige(await puedeTocar(c, a, mid)); });', '});', 'resolver: pasa por puedeTocar'],
  [A, 'pay: !!(await accesoPanel(id, "pay"))', 'pay: true', 'los permisos los dice el servidor'],
  [A, 'if (a.kind === "owner") return no("Quien es dueño', 'if (!a.kind) return no("Quien es dueño', 'no puede salirse'],
  [S, "where m.id = $1::uuid and m.kind <> 'owner' and", 'where m.id = $1::uuid and', 'no lo saca una baja a medias'],
  ['apps/web/lib/negocio-cambios.ts', "panel_access = '{all}', leaving = null,", "panel_access = '{all}',", 'ya no está saliendo'],
  [S, 'exists (select 1 from citas_vivas_de(m.id))', "exists (select 1 from citas_vivas_de(m.id) v where v.scheduled_at > now())", 'también empezada o sin marcar'],
  [S, "takes_bookings = false, panel_access = '{}', leaving", 'takes_bookings = false, leaving', 'corta el acceso y las citas nuevas'],
  [A, 'await empezarSalida(c, m.id, a.yo.id);', '', 'queda saliendo, con su acceso cortado'],
  [S, "d.status <> 'done'", "d.status = 'x'", 'ni con una devolución sin salir'],
  ['apps/web/lib/citas-salidas.ts', '(negocio_se_fue(o.business_id) or ${POR_ASIGNAR}) as ido', 'negocio_se_fue(o.business_id) as ido', 'no pierde el depósito'],
  [S, 'if (!x.ord) return no(', 'if (false) return no(', 'pide Hoy y pedidos'],
  [S, 'cancela.some((v) => v.dinero) && !x.pay', 'false', 'pide Cobros'],
  [S, 'x.que === "cancelar" || v.silla', 'x.que === "cancelar"', 'la silla se cancela siempre'],
  [S, 'r.devolucion && fallo(r.devolucion)) return no(', 'r.devolucion && false) return no(', 'detiene la salida'],
  [F, 'if (ok && (await porAsignar(c, o))) return SIN_QUIEN;', '', 'no se confirma sin decir'],
  [F, '    if (await porAsignar(c, o)) return SIN_QUIEN;\n', '', 'no se acepta otra hora'],
  [F, 'if (await porAsignar(c, o)) return SIN_QUIEN; // E-4 · ni', '// E-4 · ni', 'ningún paso de la cita'],
  ['apps/web/lib/total-escrito.ts', 'if (await sinNadie(c, o.id)) return SIN_QUIEN;\n    if (una && paso', 'if (una && paso', 'pasoPro: sin nadie'],
  ['apps/web/lib/citas-salidas.ts', 'and not ${POR_ASIGNAR}', '', 'no se cierra sola'],
  [R, 'and not exists (select 1 from payments p where p.operation_id = o.id', 'and not exists (select 1 from payments p where false', 'mirando el dinero'],
  [A, 'if (debe) return no(', 'if (false) return no(', 'con una devolución sin salir'],
  ['apps/web/lib/datos/exportar.ts', ', notifications: " and aviso_vive(member_id, tpl)"', '', 'el archivo de sus datos'],
  [R, 'await aQuien(c, o, true), p = q.L.find', 'await aQuien(c, { ...o, det: {} }, true), p = q.L.find', 'relevar mira quién puede'],
  [R, "and coalesce(o.status_detail, '') in ('', 'road') and o.scheduled_at", 'and o.scheduled_at', 'un trabajo ya empezado se cancela solo'],
  [R, 'set avisado_at = now() where operation_id = $1::bigint and avisado_at is null and', 'set avisado_at = avisado_at where operation_id = $1::bigint and', 'se reclama antes'],
  ['apps/web/app/panel/EnVivo.tsx', '{ morir(); refrescar(T.router); return; }', '{ morir(); return; }', 'no sigue enseñando'],
  ['apps/web/lib/panel-vivo.ts', 'f(esParte(parte) ? parte : null)', 'f(parte as ParteViva)', 'vuelva a mirar su acceso'],
  [M, 'after update of status, panel_access, panel_off_at, hidden_by_admin on', 'after update of status on', 'paneles abiertos se enteran'],
  [B, '["relevos", async', '["relevosNo", async', 'el barrido manda'],
  ['apps/web/lib/cita-por-asignar.ts', "eq.id = s.member_id and eq.status = 'active')`", 'eq.id = s.member_id)`', 'MARCA_VIVA: solo cuenta'],
  ['apps/web/lib/cita-por-asignar.ts', ' and eq.leaving is null', '', 'MARCA_LIBRE: tampoco cuenta'],
  [N, 'where ${MARCA_VIVA} and s.item_id', 'where s.item_id', 'cuenta la marca de quien ya salió'],
  ['apps/web/lib/fuera-de-horario.ts', ' and ${MARCA_VIVA}', '', 'cuenta la marca de quien ya salió'],
  ['apps/web/lib/citas.ts', 'where ${MARCA_LIBRE} and s.item_id = case', 'where s.item_id = case', 'cuenta la marca de quien ya salió'],
  ['apps/web/lib/citas.ts', 's.item_id = $1::bigint and ${MARCA_LIBRE}) or', 's.item_id = $1::bigint) or', 'haceServicio: sin nadie marcado'],
  [N, 'M.find((m) => m.kind === "owner" && m.si)', 'M.find((m) => m.kind === "x" && m.si)', 'trae al dueño aunque'],
  [N, 'return vale ? { no: null, L: [...q.L, D] } : q;', 'return q;', 'el dueño siempre puede tomar'],
  [N, '!q.fijo && o.det?.rubro', 'o.det?.rubro', 'cobrado por una silla ni lo que pide licencia'],
  [N, '(actorId === null || (await esDuenoHoy(c, negocio, actorId)))', '(actorId === null || pagar)', 'lo cancela solo el dueño'],
  [N, 'if (suelta || o.detail === "in"', 'if (o.detail === "in"', 'se suelta en el momento'],
  [N, 'if (!sinTerminar(o) || !(await porAsignar(c, o))) return null;', 'if (!sinTerminar(o)) return null;', 'solo si quedó sin nadie'],
  [N, 'cancelar: { puede: soy, no: soy ? null : SOLO_DUENO, ...m }', 'cancelar: { puede: true, no: null, ...m }', 'se lo ofrece solo al dueño'],
];
let bien = 0;
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: RZ, stdio: 'pipe' }); return []; } catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); } };
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(RZ, f), orig = fs.readFileSync(ruta, 'utf8');
  if (orig.split(a).length !== 2) { console.log(`  ✗ el texto a cambiar tiene que estar una vez en ${f}: ${a.slice(0, 80)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let L; try { L = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = L.find((x) => x.includes(msg)); if (l) bien++;
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${path.basename(f)}: «${msg}»)${l ? ' → ' + l.trim().slice(0, 170) : ' → ' + (L[0] ?? 'el guardián no falló').trim().slice(0, 170)}`);
}
const limpio = require('../lib/alreves-fin.cjs')(RZ, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
