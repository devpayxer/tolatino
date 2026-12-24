// Prueba al revés del guardián mesaSinCallejon (24 dic, C-11a). Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'mesaSinCallejon';
const L = 'apps/web/lib/', V = L + 'reservas.ts', M = L + 'mensajes.ts', AP = 'apps/web/app/panel/acciones-reservas.ts', AM = 'apps/web/app/panel/acciones-mensajes.ts', AC = 'apps/web/app/(app)/reserva/[num]/acciones.ts';
const casos = [
  [V, "where o.business_id = $1 and o.number = $2 and o.kind = 'table' for update of o", "where $1::text is not null and o.number = $2 and o.kind = 'table' for update of o", 'una mesa de ESE negocio'],
  [V, '      if (o.yaPaso) return no("La hora de esta mesa', '      if (false) return no("La hora de esta mesa', 'antes de que se acabe'],
  [V, 'if (!motivo || !Object.hasOwn(MOTIVOS_CX_MESA, motivo)) return no(', 'if (!motivo) return no(', 'uno de la lista'],
  [V, "cancelled_by = 'business', cancel_reason = $2", "cancelled_by = 'user', cancel_reason = $2", 'que la canceló el restaurante'],
  [AP, 'if (paso === "cancelar") await avisarMesa(', 'if (paso === "cancelar") void (', 'el cliente se entera'],
  [AP, 'nollegaron: "rsv_noshow", ', '', 'el cliente se entera'],
  [V, "where o.number = $1 and o.user_id = $2 and o.kind = 'table' for update", "where o.number = $1 and $2::text is not null and o.kind = 'table' for update", 'solo quien reservó'],
  [V, " and details->>'siFuimos' is null`", '`', 'se dice una vez'],
  [V, "set status_detail = null, updated_at = now() where id = $1 and kind = 'table' and status = 'done' and status_detail = 'noshow' and", "set status_detail = null, updated_at = now() where id = $1 and kind = 'table' and", 'corrige solo'],
  [AC, 'await avisarSiFuimos(', 'void (', 'el restaurante se entera'],
  [M, "      where o.business_id = $1 and o.number = $2 and o.kind in ('table', 'order')", "      where $1::text is not null and o.number = $2 and o.kind in ('table', 'order')", 'solo a quien tiene'],
  [M, "then greatest(o.scheduled_at, o.sent_at) else", "then now() else", 'a los 7 días'],
  [M, ' and t.blocked_at is not null) order by', ' and false) order by', 'a quien bloqueó'],
  [M, '    if (t.bloq) return "bloq" as const;', '', 'a quien bloqueó'],
  [M, 'on conflict (user_id, business_id) do update set last_at = chat_threads.last_at returning id::text`, [o.uid', 'on conflict (user_id, business_id) do update set context = excluded.context returning id::text`, [o.uid', 'no le cambia nada'],
  [M, "const t = (await qAcceso<{ id: string }>({ negocio },\n", "const t = (await db().query<{ id: string }>(\n", 'el acceso de ese negocio'],
  [M, '    if (t.vacia && !CITA_HILO.test(threadId) && !(', '    if (false && !(', 'a los 7 días'],
  [V, '    if (o.abierta) return no(', '    if (false) return no(', 'sin otro cambio esperando'],
  [V, "      where o.business_id = $1 and o.kind = 'table' and o.status = 'confirmed' and o.status_detail is null and ${PROP_VIVA(\"p\")} and", "      where o.business_id = $1 and o.kind = 'table' and o.status = 'confirmed' and o.status_detail is null and", 'queda guardada'],
  [V, " and p.respond_by > clock_timestamp()", "", 'la hora que vio'],
  [V, "      if (!areaLibre(x, d, hm2m(p.proposed.at)", "      if (false && !areaLibre(x, d, hm2m(p.proposed.at)", 'la hora que vio'],
  [AP, 'await avisarMesa(String(numero), "rsv_prop");', '', 'el cliente se entera'],
  [AM, '  if (!a) return SIN_ACCESO;\n  const r = await abrirHiloDe(', '  if (!a) return { ok: true };\n  const r = await abrirHiloDe(', 'el permiso «Mensajes»'],
  [AM, 'accesoPanel(id, "msg")', 'accesoPanel(id, "ord")', 'el permiso «Mensajes»'],
];
let bien = 0;
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  let l;
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); }
  catch (e) { l = String(e.stderr).split('\n').find((x) => x.includes(`[${G}]`) && x.includes(dice)); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 50)}) → ${(l ?? 'no lo cazó').trim().slice(0, 170)}`);
  if (l) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== casos.length || !limpio) process.exit(1);
