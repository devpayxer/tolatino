// Prueba al revés de loParadoNoSeCobra (23 dic, dinero; guardianes/fragmentos/lo-parado-no-se-cobra.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final
// todo queda limpio. Solo textos (sin base). Lo que pasa de verdad con el dinero: pruebas/e2e/plan-pausa-sin-atrasos.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'loParadoNoSeCobra', P = 'apps/web/lib/planes.ts', S = 'apps/web/lib/suscripcion.ts', PA = 'apps/web/lib/patrocinio.ts', PE = 'apps/web/lib/patrocinio-evento.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [P, 'while (f < hoy) f = mesSiguiente(f, dia); return f;', 'return f;', 'la primera fecha de cobro que no quede en el pasado'],
  [P, 'const cobro = w.cobro && !w.camino ? primerCobro(w.cobro, w.day, hoy) : w.cobro;', 'const cobro = w.cobro;', 'la pausa que terminó mueve el próximo cobro'],
  [P, "set status = 'active', paused_until = null, next_charge_on = $2::date, notice_owed", "set status = 'active', paused_until = null, notice_owed", 'vuelve a activo sin decir cuándo es su próximo cobro'],
  [P, 'tpl: "plan_vuelve"', 'tpl: "plan_sigue"', 'se avisa a la persona y al negocio'],
  [P, 'if (!s?.suelto) return;', 'if (!s) return;', 'no toca un plan con un cobro en camino'],
  [P, 'if (v.dada || (fin > hoy && !v.quitada)) return;', 'if (fin > hoy) return;', 'solo se cobra el mes que corre o el que tuvo su visita'],
  [P, '  await sinAtrasos(x.id, hoy);\n', '', 'después lo atrasado y al final el cobro'],
  [P, 'primerCobro(mesSiguiente(d.next, d.day), d.day, await hoyDe(c, p.city))', 'mesSiguiente(d.next, d.day)', 'terminarCobroPlan: el cierre deja la siguiente fecha en el pasado'],
  [P, '[a.ref, primerCobro(mesSiguiente(d.next, d.day), d.day, hoy), d.next]', '[a.ref, mesSiguiente(d.next, d.day), d.next]', 'periodoYaPagado: el cierre deja la siguiente fecha en el pasado'],
  [P, 'if (r.ok && (que === "tarjeta" || que === "reanudar")) await', 'if (r.ok && que === "reanudar") await', 'después de arreglar la tarjeta corre el barrido'],
  [P, 'if (que === "pausar" && s.meses?.length) return', 'if (que === "pausar" && !s.next) return', 'no se acepta en un plan de meses fijos'],
  [P, 'const vuelve = charge && charge < next ? charge : next;', 'const vuelve = next;', 'la pausa termina antes del cobro'],
  ['apps/web/app/(app)/plan/[num]/PlanEstado.tsx', '...(p.meses?.length ? [] : ', '...(false ? [] : ', 'la pantalla no ofrece'],
  [S, 'if (!(fin > desde) || fin > Date.now()) break;', 'break;', 'el período que se cobra es el que corre hoy'],
  [S, 'await periodoQueCorre(k, s, Date.parse(s.current_period_end!))', 'Date.parse(s.current_period_end!)', 'los tres cobros de Pro salen del período que corre'],
  [PA, 'if (!mandada && Date.parse(f.b) <= Date.now()) motivo = RENOV_PASADA;', '', 'vencerUno: un período de patrocinio que ya pasó entero no se cobra'],
  [PE, 'if (f && !mandada && Date.parse(f.b) <= Date.now()) motivo = RENOV_PASADA;', 'if (f && Date.parse(f.b) <= Date.now()) motivo = RENOV_PASADA;', 'vencerUnoEvt: un período de patrocinio que ya pasó entero no se cobra'],
  [P, 'perd = await perdonadas(c, subId, cobro);', '', 'sinAtrasos: un mes perdonado con su visita dada avisa'],
  [P, 'perd = await perdonadas(c, a.ref, sigue, mesSiguiente(d.next, d.day));', '', 'terminarCobroPlan: un mes perdonado con su visita dada avisa'],
  [P, 'perd = await perdonadas(c, s.id, addD(hoy, 1));', '', 'planCliente › cancelar'],
  [P, 'if (charge) perd = await perdonadas(c, s.id, charge);', '', 'planCliente › saltar y pausar'],
  [P, 'perd = await perdonadas(c, s.id, next);', '', 'planCliente › reanudar'],
  [P, 'if (!sale || paso) {', 'if (!sale) {', 'una intención que nunca salió, de un mes que ya pasó entero'],
  ...[[PA, 'vencerUno', 'sponsorships', 'categoria: s.category_id', 'if (mandada) f =', ''], [PE, 'vencerUnoEvt', 'event_sponsorships', 'evento: s.event_id', 'if (f && mandada) f =', ' as "week" | "month"']].flatMap(([f, n, t, k, m, tipo]) => [
    [f, `if (tarde) f = (await fechasPeriodo(c, s.city_id, "hoy", s.duration${tipo}, { tabla: "${t}", negocio: s.business_id, ${k} }))!;`, '', `${n}: vencido hace más de un día`],
    [f, 'if (tarde && camino && !(await CF.soltarSinMandar(camino.id, "empieza_hoy"))) return null;', '', `${n}: la intención que nunca salió`],
    [f, `${m} { ...f, ...fechasMandadas(camino!.detalle) };`, '', `${n}: una renovación ya mandada`]]),
  [P, '.dada) continue;', '.quitada) continue;', 'perdonadas: solo con su visita dada'],
  [S, 'await perdonadoPro(k, s, desde);', '', 'el que se perdona se avisa'],
  [S, "z.status in ('pending', 'action', 'done')", "z.status in ('done')", 'perdonadoPro: solo con Pro encendido'],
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
