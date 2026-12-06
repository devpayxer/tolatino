// Prueba al revés de retencionSinFilaSeSuelta (revisión), mandaoSinRepartidorSalidas, mandaoRevocarLink, mandaoCancelarConGracia, mandaoLinkNoSalio, mandaoViejoConTope y mandaoLinkConSuNombre (9w-12i2: el Mandao del
// lado de quien lo pide). Se inyecta cada defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const RD = 'apps/web/lib/repartidor-dinero.ts', MC = 'apps/web/lib/mandao-cliente.ts', V = 'apps/web/lib/mandao-vista.ts', P = 'apps/web/app/(app)/mandao/Mandao.tsx', AC = 'apps/web/app/(app)/mandao/acciones.ts';
const MIG = 'packages/db/migrations/0291_mandao_sin_repartidor_y_cancelar.sql';
// 9w-12j1 · mandao_programar la redefine 0293 (el tope de la ventana): su caso sigue a la definición vigente.
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const MPR = archivoUltimaFn('mandao_programar');
const casos = [
  // «Nadie lo tomó»: Intentar de nuevo y Programarlo, con dinero.
  ['mandaoSinRepartidorSalidas', MIG, "  if s.service is distinct from 'mandao' or s.business_id is not null or s.requested_by is distinct from p_user then raise exception 'mandao: ese Mandao no existe'; end if;\n", '', 'otra persona mueve el Mandao'],
  ['mandaoSinRepartidorSalidas', archivoUltimaFn('mandao_reintentar'), "  l := mandao_tramo_de(p_leg, p_user);\n  if l.status <> 'no_driver' then return l.status; end if;\n  perform tramo_mover(l.id, 'searching'", "  l := mandao_tramo_de(p_leg, p_user);\n  perform tramo_mover(l.id, 'searching'", 'intentar de nuevo desde cualquier estado'],
  ['mandaoSinRepartidorSalidas', MPR, "  if exists (select 1 from users u where u.id = p_user and u.delete_at is not null) then raise exception 'mandao: la cuenta se está borrando'; end if;\n", '', 'se programa con la cuenta en borrado'],
  ['mandaoSinRepartidorSalidas', archivoUltimaFn('shipments_antes'), "l.seq = 1 and l.status = 'no_driver') then\n      raise exception 'shipments: se programa otra vez solo lo que nadie tomó';", "l.seq = 1) then\n      raise exception 'shipments: se programa otra vez solo lo que nadie tomó';", 'la marca cambia la hora de un Mandao en curso'],
  ['mandaoSinRepartidorSalidas', archivoUltimaFn('shipments_antes'), "    if (to_jsonb(new) - 'when_mode' - 'window_start' - 'window_end' - 'updated_at') <> (to_jsonb(old) - 'when_mode' - 'window_start' - 'window_end' - 'updated_at') then", "    if false then", 'con la marca se edita lo pedido'],
  ['mandaoSinRepartidorSalidas', MIG, "and q.rate_id = (reparto_tarifa_vigente(q.city_id)).id\n", "\n", 'la cotización vencida vale con otra tarifa'],
  ['mandaoSinRepartidorSalidas', MIG, "                            and (select e.actor_role from delivery_leg_events e where e.leg_id = l.id order by e.id desc limit 1) = 'requester')) then", "                            ) then", 'la cotización vencida vale sin que quien lo pidió acabe de moverlo'],
  ['mandaoSinRepartidorSalidas', MC, '  const r = await retenerOtraVez(x);\n  if (!r.ok) {\n    // Sin retención el tramo no busca', '  const r = { ok: true as const, espera: false };\n  if (!r.ok) {\n    // Sin retención el tramo no busca', 'busca sin retener'],
  ['mandaoSinRepartidorSalidas', MC, '  if (p.cents !== precioVistoCents) return { ok: false, msg: { es: `El precio es ${usd(p.cents)}. Revísalo antes de intentar de nuevo.`', '  if (false) return { ok: false, msg: { es: `El precio es ${usd(p.cents)}. Revísalo antes de intentar de nuevo.`', 'se cobra un precio que la persona no vio'],
  ['mandaoSinRepartidorSalidas', MC, '  if (!l.tarifaOk) return no(', '  if (false) return no(', 'el precio viejo con otra tarifa vigente'],
  ['mandaoSinRepartidorSalidas', MC, '  if (x.tope != null && x.suma > x.tope) return no(', '  if (false) return no(', 'más de lo más que aceptó'],
  ['mandaoSinRepartidorSalidas', MC, '  if (l.vivos.some((k) => !otras.has(k))) return no(', '  if (false) return no(', 'dos retenciones a la vez (lo de antes sin soltar)'],
  ['mandaoSinRepartidorSalidas', MC, 'leg: `mdo-otra:${x.clave}:${x.leg!.seq}:${x.leg!.n}`', 'leg: `mdo-otra:${x.clave}:${x.leg!.seq}:${Date.now()}`', 'cada toque, otra llave (doble cobro)'],
  ['mandaoSinRepartidorSalidas', MC, '    await moverTramo({ userId: null, papel: "system" }, l.id, "no_driver", { nota: r.sinRespuesta ? "El banco no respondió" : "El pago no pasó" }).catch(() => null);\n', '', 'el rechazo deja el tramo buscando sin dinero'],
  ['mandaoSinRepartidorSalidas', MC, '  if (x.borrando) return NO_PROGRAMAR_BORRADO();\n', '', 'la app programa con la cuenta en borrado'],
  ['mandaoSinRepartidorSalidas', P, 'const r = await mReintentar(s.numero, ov?.cents ?? 0); if (V.pide(r, reintentar)) return;', 'const r = await mReintentar(s.numero, ov?.cents ?? 0);', 'la pantalla ignora que el banco pide verificar'],
  // Revisión de 9w-12i2 · lo que el barrido está soltando no se reusa; el intento a medias se termina; buscar solo si sigue buscando; la retención huérfana.
  ['mandaoSinRepartidorSalidas', MC, '  if (l.estado === "no_driver" && l.soltando) return no(', '  if (false) return no(', 'se reusa lo retenido que el barrido está soltando'],
  ['mandaoSinRepartidorSalidas', MC, 'const sigue = (l.estado === "searching" || l.estado === "offered") && l.pendOtra;', 'const sigue = l.estado === "searching" && !l.soltando && l.pendOtra;', 'la propina por verificar se queda pendiente con el viaje retenido'],
  ['mandaoSinRepartidorSalidas', MC, '.rows[0]?.s === "searching")\n    await (await import("./repartidor-ofertas"))', '.rows[0]?.s !== "nunca")\n    await (await import("./repartidor-ofertas"))', 'otro toque le quita la oferta al repartidor'],
  ['retencionSinFilaSeSuelta', RD, '  if (!u.rowCount) {', '  if (false) {', '«retenido» con la fila ya fallida'],
  ['retencionSinFilaSeSuelta', RD, '    if (ya?.pi !== r.pi) await (await import("./cobros")).soltarSuelta(r.pi, ', '    if (false) await (await import("./cobros")).soltarSuelta(r.pi, ', 'la retención huérfana no se suelta'],
  ['mandaoCancelarConGracia', MIG, "       and l.accepted_at is not null and p.last_point_at > l.accepted_at), false)", "       ), false)", 'un punto de antes de aceptar cobra la cancelación'],
  ['mandaoCancelarConGracia', MIG, "and p.last_geom is not null\n       and l.accepted_at is not null and p.last_point_at > l.accepted_at", "and p.last_geom is not null and p.online\n       and l.accepted_at is not null and p.last_point_at > l.accepted_at and p.last_point_at > now() - make_interval(secs => cfg_int('despacho_punto_seg'))", 'sin señal dos minutos, el repartidor pierde su cargo'],
  // «Quitar el link».
  ['mandaoRevocarLink', MC, '  if (s.estado !== "confirmed") return no("Ese Mandao ya terminó.", "That Mandao already ended.");\n  if (!s.vivo)', '  if (!s.vivo)', 'se quita el link de un Mandao que ya terminó'],
  ['mandaoRevocarLink', MC, "where o.number = $1 and s.requested_by = $2::uuid and s.service = 'mandao' and s.business_id is null`, [numero, userId])).rows[0];\n  if (!s) return NO_EXISTE();\n  if (s.estado", "where o.number = $1 and s.service = 'mandao' and s.business_id is null`, [numero])).rows[0];\n  if (!s) return NO_EXISTE();\n  if (s.estado", 'cualquiera quita el link de otro'],
  ['mandaoRevocarLink', P, 'on: () => setQuitar(true) });', 'on: () => start(async () => { await mRevocarLink(s.numero); }) });', 'se quita el link sin confirmar'],
  // Cancelar con minutos gratis.
  ['mandaoCancelarConGracia', MIG, "  ('mandao_cancelar_gratis_min', 0, 15, 2, ", "  ('mandao_cancelar_gratis_min', 0, 600, 2, ", 'los minutos gratis sin límite'],
  ['mandaoCancelarConGracia', MIG, "             when l.accepted_at is null or l.accepted_at > now() - make_interval(mins => cfg_int('mandao_cancelar_gratis_min')) then 0\n", '', 'se cobra en los minutos gratis'],
  ['mandaoCancelarConGracia', MIG, "             when mandao_repartidor_se_acerco(l.id) then r.cancel_cents\n             else 0 end", "             else r.cancel_cents end", 'se cobra aunque el repartidor no se acerque'],
  ['mandaoCancelarConGracia', MIG, '  if mandao_cancel_cobra(new.id) > 0 and not exists', '  if true and not exists', 'la base exige el cobro aunque sea gratis'],
  ['mandaoCancelarConGracia', MIG, "  if acc is not null and acc > now() - make_interval(mins => cfg_int('mandao_cancelar_gratis_min')) then raise exception 'leg_charges: cancelar todavía es gratis'; end if;\n", '', 'nace un cobro de cancelación en los minutos gratis'],
  ['mandaoCancelarConGracia', MC, "'cancelCents', mandao_cancel_cobra(l.id),", "'cancelCents', coalesce((select r.cancel_cents from delivery_quotes q join delivery_rates r on r.id = q.rate_id where q.id = l.quote_id), 0),", 'la pantalla dice el cargo de la tarifa siempre'],
  ['mandaoCancelarConGracia', P, ': s.cancelarPorQue ? `${L(s.cancelarPorQue)} ${E2("Ahora se te devuelve todo.", "Right now you get everything back.")}`', '', 'la confirmación no dice hasta cuándo es gratis'],
  // El link que no salió.
  ['mandaoLinkNoSalio', MC, '  return falla ? { ...s, linkNo: falla } : s;', '  return s;', 'el link que no salió no se dice'],
  ['mandaoLinkNoSalio', AC, '...(r.linkNo ? { linkNo: r.linkNo } : {})', '', 'la acción no pasa por qué no salió'],
  ['mandaoLinkNoSalio', P, 'esperando: s.linkNo ? L(s.linkNo) : s.linkVivo ?', 'esperando: s.linkVivo ?', 'el seguimiento dice «Le llegó el link» sin link'],
  // El Mandao viejo sin tope.
  ['mandaoViejoConTope', MC, '  return r ? { ...r, tope: r.tope ?? r.topeHoy } : null;', '  return r;', 'el viejo sin tope se cobra sin tope'],
  ['mandaoViejoConTope', MC, '  if (m.laPone && m.tope == null && !m.tramos.some((t) => t.leg)) {', '  if (false) {', 'sin ningún tope se retiene igual'],
  // La persona del link con su nombre (en «Que me traigan algo» es quien entrega, no «Tú»).
  ['mandaoLinkConSuNombre', P, 'esperando: E2(`Esperando que ${ql} confirme`, `Waiting for ${ql} to confirm`)', 'esperando: E2(`Esperando que ${pq} confirme`, `Waiting for ${pq} to confirm`)', '«Esperando que Tú confirme»'],
  ['mandaoLinkConSuNombre', P, 'E2(`¿Quitar el link de ${ql}?`, `Remove ${ql}\'s link?`)', 'E2(`¿Quitar el link de ${pq}?`, `Remove ${pq}\'s link?`)', '«¿Quitar el link de Tú?»'],
  ['mandaoLinkConSuNombre', P, ', ql = s.paraTi ? dq : pq,', ', ql = pq,', 'la persona del link es siempre paraQuien'],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [g, f, a, b, que] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0];
  console.log(`  ${ok ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
