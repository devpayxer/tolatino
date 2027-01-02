// Prueba al revés de mandaoVueltaSinIda, mandaoVerificacionVencida, mandaoProgramarVentanaTope, mandaoSmsDiceLaVerdad, mandaoSinCobroNoCero,
// mandaoCancelarDiceLoCobrado y mandaoDineroNoSeQueda (9w-12j1: el dinero y las salidas del Mandao de quien lo pide). Se inyecta cada defecto, el guardián
// debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const MC = 'apps/web/lib/mandao-cliente.ts', MB = 'apps/web/lib/mandao-barrido.ts', AV = 'apps/web/lib/mandao-avisos.ts', V = 'apps/web/lib/mandao-vista.ts', CF = 'apps/web/lib/config.ts';
const P = 'apps/web/app/(app)/mandao/Mandao.tsx', AC = 'apps/web/app/(app)/mandao/acciones.ts';
const MIG = 'packages/db/migrations/0293_mandao_programar_ventana.sql';
const casos = [
  // La vuelta de una ida que nadie tomó se suelta; «otra vez» la vuelve a retener.
  ['mandaoVueltaSinIda', MC, "if (!uno || !dos || uno.s !== \"no_driver\" || dos.s !== \"scheduled\" || (!ya && !uno.quieta)) return [];", "if (!uno || !dos) return [];", 'se suelta la vuelta con la ida ya buscando otra vez'],
  ['mandaoVueltaSinIda', MC, "`select id::text, seq, status as s, status_at < now() - interval '2 minutes' as quieta from delivery_legs where operation_id = $1::bigint order by seq for update`", "`select id::text, seq, status as s, status_at < now() - interval '2 minutes' as quieta from delivery_legs where operation_id = $1::bigint order by seq`", 'sin candado: se suelta lo que un intento nuevo acaba de retener'],
  ['mandaoVueltaSinIda', MC, '    if (await soltarCobro(id)) { n++; continue; }', '    { n++; continue; }', 'se marca y no se suelta'],
  ['mandaoVueltaSinIda', MC, '  if (x.vta && !x.vta.guardada) {\n    const kv = llaveVuelta(x);', '  if (false) {\n    const kv = llaveVuelta(x);', 'otra vez la ida, sin la vuelta retenida'],
  ['mandaoVueltaSinIda', MC, '  return { ok: true, cents: l.precio + propinaDe(x) + vueltaDe(x) };', '  return { ok: true, cents: l.precio + propinaDe(x) };', 'se retiene la vuelta sin decirla en el precio'],
  ['mandaoVueltaSinIda', MC, '  if (v?.soltando) return no(', '  if (false) return no(', 'dos retenciones de la vuelta a la vez'],
  ['mandaoVueltaSinIda', MC, '    if (x.vta) await soltarVueltaSinIda(x.op, true).catch(() => 0);\n', '', 'el intento que no pasa deja la vuelta retenida'],
  ['mandaoVueltaSinIda', MC, "and c.idem_key not like 'tramo:mdo-otra:%'),", "),", 'el precio cambia a medias del intento (la vuelta de «otra vez» cuenta como guardada)'],
  ['mandaoVueltaSinIda', MC, '      if (!v || v.soltando || v.guardada !== x.vta.guardada) throw new Error("mandao: la vuelta cambió");\n', '', 'el barrido suelta la vuelta entre el precio y el toque: la ida busca con la vuelta sin dinero'],
  ['mandaoVueltaSinIda', MC, "    await c.query(`select id from delivery_legs where operation_id = $1::bigint order by seq for update`, [x.op]);\n    if (x.vta) {", "    if (x.vta) {", 'la vuelta se mira sin el candado de los tramos'],
  ['mandaoVueltaSinIda', MC, "const m = await enSql(() => moverConVuelta(x, userId, null));", "const m = await enSql(async () => (await db().query<{ s: string }>(`select mandao_reintentar($1::bigint, $2::uuid) as s`, [l.id, userId])).rows[0]?.s);", '«Intentar de nuevo» mueve la ida sin mirar la vuelta bajo candado'],
  ['mandaoVueltaSinIda', MC, "const m = await enSql(() => moverConVuelta(x, userId, { desde: d.toISOString(), hasta: h.toISOString() }));", "const m = await enSql(async () => (await db().query<{ s: string }>(`select mandao_programar($1::bigint, $2::uuid, $3::timestamptz, $4::timestamptz) as s`, [l.id, userId, d.toISOString(), h.toISOString()])).rows[0]?.s);", '«Programarlo» mueve la ida sin mirar la vuelta bajo candado'],
  ['mandaoVueltaSinIda', MB, '  await B.cada(VI, (x) => `vuelta sin ida ${x.op}`, (x) => M.soltarVueltaSinIda(x.op));\n', '', 'el barrido no suelta la vuelta'],
  // La verificación del banco que nadie terminó.
  ['mandaoVerificacionVencida', MC, "          and not exists (select 1 from payment_actions a where a.base_idem = 'tramo-' || c.id and a.expires_at > now() - interval '2 minutes')\n        for update of c`, [id, k.op])).rows[0];", "\n        for update of c`, [id, k.op])).rows[0];", 'se cancela con la verificación todavía viva'],
  ['mandaoVerificacionVencida', MC, "        if (e && e !== \"cancelled\") await c.query(`select (tramo_mover($1::bigint, 'cancelled', null, 'system', null, $2)).id`, [t.id, NOTA]);", "        void e;", 'queda programado sin retención'],
  ['mandaoVerificacionVencida', MC, "      await c.query(`select (tramo_mover($1::bigint, 'no_driver', null, 'system', null, $2)).id`, [busca.id, NOTA]);", "      void busca;", 'el intento a medias queda buscando sin dinero para siempre'],
  ['mandaoVerificacionVencida', MC, '  if (r.ok && r.verificando) {', '  if (false) {', 'fuera de sesión, el «verificar» deja el Mandao sin retención'],
  ['mandaoVerificacionVencida', MC, 'totalCents: m.total, verificar: r.verificar, verificando: true };', 'totalCents: m.total, verificar: r.verificar };', 'sin la hoja del banco, la verificación fuera de sesión pasa por buena'],
  ['mandaoVerificacionVencida', MB, '  await B.cada(VV, (x) => `verificación ${x.id}`, (x) => M.verificacionVencida(x.id));\n', '', 'el barrido no mira las verificaciones vencidas'],
  ['mandaoVerificacionVencida', AC, ', ...(r.verificar ? { verificar: r.verificar } : {}) };', ' };', 'mPedir se traga la verificación'],
  ['mandaoVerificacionVencida', P, '      if (V.pide(r, pedir)) return;\n', '', 'la pantalla de pedir ignora la verificación'],
  ['mandaoVerificacionVencida', P, '      {V.hoja}\n      {aviso ?', '      {aviso ?', 'la hoja del banco no sale en el asistente'],
  // El largo de la ventana al programar otra vez.
  ['mandaoProgramarVentanaTope', MIG, "  ('mandao_programar_ventana_max_min', 30, 120, 120, ", "  ('mandao_programar_ventana_max_min', 30, 10080, 120, ", 'la clave sin límite'],
  ['mandaoProgramarVentanaTope', archivoUltimaFn('mandao_programar'), "  if p_hasta - p_desde > make_interval(mins => cfg_int('mandao_programar_ventana_max_min')) then", "  if false then", 'la base acepta una ventana de días'],
  ['mandaoProgramarVentanaTope', MC, '    if (h.getTime() - d.getTime() > max * 60_000) return no(', '    if (false) return no(', 'la app no lo dice en palabras'],
  ['mandaoProgramarVentanaTope', AC, 'Math.trunc(Number(hora)), await ventanaProgramarMin(), ', 'Math.trunc(Number(hora)), 120, ', 'con el tope en 60, la hoja manda 2 horas y ninguna pasa'],
  ['mandaoProgramarVentanaTope', AC, ', await zonaDelMandao(numero, u.id));', ');', '«Programarlo» arma la ventana en la hora del Este y no en la de la ciudad del viaje'],
  ['mandaoProgramarVentanaTope', P, '{ventana(h, ov.ventanaMin)}', '{ventana(h)}', 'la hoja enseña 2 horas y manda otra cosa'],
  ['mandaoProgramarVentanaTope', MC, 'programar: r!.leg!.seq === 1 && !r!.borrando, ventanaMin: await ventanaProgramarMin(),', 'programar: r!.leg!.seq === 1 && !r!.borrando, ventanaMin: 120,', 'la pantalla no sabe el tope'],
  ['mandaoProgramarVentanaTope', V, 'hasta: aUtc(hora + Math.floor(minutos / 60), minutos % 60)', 'hasta: aUtc(hora + 2)', 'la ventana siempre de 2 horas'],
  // 5 dic · al juntar 9w-12j la clave dejó de cerrar la unión (siguen las de 9w-12j3): se quita su renglón entero.
  ['mandaoProgramarVentanaTope', CF, '  | "mandao_programar_ventana_max_min"\n', '', 'la clave fuera de ClaveConfig'],
  // El SMS del link dice la verdad.
  ['mandaoSmsDiceLaVerdad', AV, 'origen: { kind: "telefono", id: `mandao:${opId}` }', 'origen: { kind: "telefono", id: null }', 'el SMS no queda atado a su Mandao'],
  ['mandaoSmsDiceLaVerdad', AV, '  return r?.estado ?? false;', '  return r ? "enviado" : false;', 'el SMS fallido cuenta como enviado'],
  ['mandaoSmsDiceLaVerdad', MC, '  if (sms === "fallo" || sms === "vencido") return { ok: false, msg: LINK_SMS_FALLO };\n', '', '«Reenviar link» dice listo con el SMS fallido'],
  ['mandaoSmsDiceLaVerdad', MC, 'x.linkEstado === "vivo" ? (linkSms === "fallo" ? LINK_SMS_FALLO : null)', 'x.linkEstado === "vivo" ? null', 'el seguimiento calla el SMS fallido'],
  ['mandaoSmsDiceLaVerdad', P, 's.linkVivo ? (s.linkSms === "entregado" ? E2("Le llegó el link por mensaje", "The link reached them by text")', 's.linkVivo ? (true ? E2("Le llegó el link por mensaje", "The link reached them by text")', '«Le llegó» sin saberlo'],
  // «Sin cobro», no «$0».
  ['mandaoSinCobroNoCero', MC, '(select case when count(*) > 0 then sum(c.amount_cents - c.refunded_cents)::int end from delivery_legs l', '(select coalesce(sum(c.amount_cents - c.refunded_cents), 0)::int from delivery_legs l', 'nadie lo tomó sale «$0.00»'],
  ['mandaoSinCobroNoCero', V, ': EN_CURSO(e) ? { k: "en_curso", es: "En curso", en: "In progress" } : { k: "sin_cobro", es: "Sin cobro", en: "No charge" };', ': { k: "monto", es: usd(0), en: usd(0) };', 'la vista convierte «sin cobro» en «$0»'],
  ['mandaoSinCobroNoCero', P, 'data-sin-cobro={f.cobro.k} style={{ font: "700 12px Manrope,sans-serif", color: "var(--tl-text-3)", flex: "none" }}>{es ? f.cobro.es : f.cobro.en}</span>}', 'data-sin-cobro={f.cobro.k} style={{ font: "700 12px Manrope,sans-serif", color: "var(--tl-text-3)", flex: "none" }}>{null}</span>}', 'la fila sin cobro no dice nada'],
  // «Cancelar» dice lo cobrado.
  ['mandaoCancelarDiceLoCobrado', MC, '  return { ok: true, cargoCents: cobrado };', '  return { ok: true, cargoCents: cargo };', 'responde el cargo de la primera lectura'],
  ['mandaoCancelarDiceLoCobrado', MC, '      cobrado += c.monto;\n', '', 'nunca suma lo cobrado'],
  // El dinero que no se queda quieto.
  ['mandaoDineroNoSeQueda', MB, "      where c.status = 'held' and c.held_at < now() - interval '6 days' and s.service = 'mandao'", "      where c.status = 'held' and c.held_at < now() - interval '8 days' and s.service = 'mandao'", 'la alerta llega cuando Stripe ya la venció'],
  ['mandaoDineroNoSeQueda', MB, '  await B.uno("retenciones por vencer", () => retencionesPorVencer());\n', '', 'el barrido no alerta lo retenido por vencer'],
  ['mandaoDineroNoSeQueda', MB, '  for (const a of F) await DA.cerrarAlertaSola("hold_stuck", a.sujeto,', '  for (const a of F) void ("hold_stuck", a.sujeto,', 'la alerta no se cierra al dejar de estar retenido'],
  ['mandaoDineroNoSeQueda', MB, "    `update leg_charges set failure_code = 'corte:sin_respuesta'", "    `update leg_charges set updated_at = now()", 'el pendiente sin intento nunca va a la consulta'],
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
