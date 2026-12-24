// Prueba al revés de moverHoraUnaPuerta (22 dic, Citas · salidas; guardianes/fragmentos/mover-hora-una-puerta.mjs): un defecto por regla; el guardián tiene que fallar con SU
// mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/cita-salidas.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'moverHoraUnaPuerta', L = 'apps/web/lib/', S = L + 'citas-salidas.ts', F = L + 'citas-flujo.ts', C = L + 'citas.ts', V = L + 'visitas-cambio.ts';
const MANO = 'cambia la hora de una cita a mano', SOLA = 'los caminos que cambian la hora usan moverHora';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [F, 'const libre = await sigueLibre(c, o, p.ymd, p.m, con);', "const libre = await sigueLibre(c, o, p.ymd, p.m, con); await c.query(`update operations set status = 'confirmed', scheduled_at = ($2::date + make_interval(mins => $3::int)) at time zone $4 where id = $1::bigint`, [o.id, p.ymd, p.m, o.tz]);", MANO], // la línea del fallo real
  [L + 'reservas.ts', 'update operations set scheduled_at = ($2::date + make_interval(mins => $3::int)) at time zone $4, party_size = $5, details = details || $6::', "update operations set scheduled_at = (case when kind = 'appointment' then null end), party_size = $5, details = details || $6::", MANO],
  [S, "(${WIN_CON}) - 'rec24' - 'rec2' - 'late' - 'espera' - 'plazoAntes' - 'sm'", "details - 'rec24' - 'rec2' - 'late' - 'espera' - 'plazoAntes' - 'sm'", 'con la hora se mueve la franja'],
  [S, "(${WIN_CON}) - 'rec24' - 'rec2' - 'late' - 'espera' - 'plazoAntes' - 'sm'", '(${WIN_CON})', 'con la hora se mueve la franja'],
  [S, "and status in ('pending', 'change_proposed', 'confirmed') and coalesce(status_detail, '') = any(case when $6::boolean then array['', 'road'] else array[''] end) returning", 'returning', 'solo mueve una cita viva'],
  [S, "array['', 'road'] else array['']", "array['', 'road'] else array['', 'road']", 'solo mueve una cita viva'],
  [F, 'confirma: true, tarde, por:', 'confirma: true, tarde: true, por:', 'solo con el sí del cliente'],
  [F, 'tz: o.tz, con, por: { evento: "change_accepted"', 'tz: o.tz, con, tarde: true, por: { evento: "change_accepted"', 'solo con el sí del cliente'],
  [S, " - 'espera' - 'plazoAntes' - 'sm'", " - 'espera' - 'plazoAntes'", 'lo que se le preguntó'],
  [S, 'set scheduled_at = ${at}, late_notice_at = null, details', 'set scheduled_at = ${at}, late_notice_at = null, total_cents = 0, details', 'nunca toca el dinero'],
  [C, 'const movida = await moverHora(c,', 'const movida = await otraCosa(c,', SOLA],
  [V, 'if (!(await moverHora(c,', 'if (!(await otraCosa(c,', SOLA],
  [F, '      if (libre) return { ok: false, msg: libre };\n', '', 'mira, dentro del candado, el plazo, la persona y la hora'],
  [F, 'const S = alCancelar(o), nadie', 'const S = { ...alCancelar(o), queda: 0 }, nadie', 'sale de alCancelar'],
  [S, '(!d || road) && o.fin >= o.nl_min ? "no_llego"', '(!d || road) ? "no_llego"', '«no llegó» solo a domicilio'],
  [S, 'bellDom(o.det) && !d && o.fin >= o.nl_min ? "no_llego"', 'bellDom(o.det) && !d ? "no_llego"', '«no llegó» solo a domicilio'],
  [S, '(razon === "tarde" || razon === "camino") &&', 'razon === "tarde" &&', 'en camino, cuenta como tarde'],
  [V, '(A.x.pol.auto && !cambioTarde(o, A.x.pol.cxh))) {', 'A.x.pol.auto) {', 'un cambio de hora tardío no se confirma solo'],
  [C, '(quien.auto && !cambioTarde(cam, P.x.pol.cxh))) {', 'quien.auto) {', 'un cambio de hora tardío no se confirma solo'],
  [S, "(status <> 'pending' or (coalesce(respond_by > now(), true) and ${CABE_MOVER})) and kind", 'kind', 'la solicitud vencida no revive'],
  [S, 'plazo_cita(q.business_id, ${at}, q.sent_at)', 'plazo_cita(q.business_id, ${at}, now())', 'la solicitud vencida no revive'],
  [S, 'o.conf_tarde && o.mins_to > 0 ?', 'o.conf_tarde ?', 'cancelar gratis por una confirmación tardía'],
  [S, ' and ${LIBRE_HASTA} > greatest(o.sent_at,', ' and ${LIBRE_HASTA} > least(o.sent_at,', 'cancelar gratis por una confirmación tardía'],
  [L + 'cambio-cita.ts', 'o.mins < cxh * 60;', 'o.mins < 0;', 'un cambio de hora tardío no se confirma solo'],
  [S, '  const L = await saldar(llaveSalida(x.number)), t =', '  await devolverTodo({ id: x.id } as never, {} as never);\n  const L = await saldar(llaveSalida(x.number)), t =', 'va solo por seDebe y saldar'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
