// Prueba al revés del guardián estimadoSinRespuesta (dinero, 24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'estimadoSinRespuesta', L = 'apps/web/lib/', X = L + 'estimado-silencio.ts', E = L + 'estimados.ts', S = L + 'citas-salidas.ts', B = L + 'barrido.ts', F = L + 'citas-flujo.ts', C = L + 'cita-silencio.ts', A = 'apps/web/app/(app)/cita/[num]/EstimadoCliente.tsx';
let bien = 0, total = 0;
const casos = [
  [X, "<= now() and ${LE_QUEDO} and ${DE_DIA}", "<= now() and ${DE_DIA}", "sin la marca del recordatorio"],
  [X, "<= now() and ${LE_QUEDO} and not ${FRENA} for update", "<= now() and not ${FRENA} for update", "sin la marca del recordatorio"],
  [X, "'{ee,p2}', to_jsonb(now())) where o.id = $1::bigint and o.details #>> '{ee,k}' = $2 and o.details #>> '{ee,p2}' is null\n        and exists (select 1 from notif_once n where n.key = $3)", "'{ee,p2}', to_jsonb(now())) where o.id = $1::bigint and o.details #>> '{ee,k}' = $2 and o.details #>> '{ee,p2}' is null and $3::text is not null", "cuenta solo si quedó escrito"],
  [X, "${LE_QUEDO} and ${DE_DIA} and not ${FRENA}", "${LE_QUEDO} and not ${FRENA}", "no vence de noche"],
  [X, "and ${LE_QUEDO} and not ${FRENA} for update", "and ${LE_QUEDO} for update", "no vence de noche"],
  [X, "h.status <> 'resolved')\n", "h.status = 'open')\n", "qué deja el plazo en pausa"],
  [X, "    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [biz]);\n", "", "con el candado puesto"],
  [X, "return { id: o.id, k: w.k,", "await cobrarOperacion(o.id); return { id: o.id, k: w.k,", "no retiene, no cobra"],
  [X, "where estimate_id = $1::bigint and decision is null`, [id]", "where estimate_id = $1::bigint`, [id]", "y a nada más"],
  [X, "[id, !siNoCita(o)]", "[id, false]", "lo mismo que con «No hacer arreglos»"],
  [E, "set status_detail = 'est', details = details - 'ee', updated_at", "set status_detail = 'est', updated_at", "borran el plazo"],
  [E, "if (vio.v == null ? !sel.length && e.v > 1 : vio.v !== e.v) return VERSION_NUEVA;", "", "la versión que vio"],
  [E, "if (si && vio.retiene != null && vio.retiene !== falta) return OTRO_NUMERO;", "", "la versión que vio"],
  // Cada contestación en la pantalla nueva (masSi, masNo, nada, aprobar) y en la de siempre, por separado.
  [A, "masNo={() => { if (xt) correr(() => extraDecidir(c.numero, false, null, { linea: xt.id })", "masNo={() => { if (xt) correr(() => extraDecidir(c.numero, false, null)", "la versión que vio"],
  [A, "disabled={ocupado} onClick={() => correr(() => extraDecidir(c.numero, false, null, { linea: xt.id })", "disabled={ocupado} onClick={() => correr(() => extraDecidir(c.numero, false, null)", "la versión que vio"],
  [A, "masSi={() => { if (xt) correr(() => extraDecidir(c.numero, true, pm, { linea: xt.id, ", "masSi={() => { if (xt) correr(() => extraDecidir(c.numero, true, pm, { ", "la versión que vio"],
  [A, "onClick={() => correr(() => extraDecidir(c.numero, true, pm, { linea: xt.id, ", "onClick={() => correr(() => extraDecidir(c.numero, true, pm, { ", "la versión que vio"],
  [A, "if (est) correr(() => estimadoDecidir(c.numero, [], pm, est.minimo, { v: est.v, ", "if (est) correr(() => estimadoDecidir(c.numero, [], pm, est.minimo, { ", "la versión que vio"],
  [A, "if (est) correr(() => estimadoDecidir(c.numero, sel, pm, est.minimo, { v: est.v, ", "if (est) correr(() => estimadoDecidir(c.numero, sel, pm, est.minimo, { ", "la versión que vio"],
  [A, "onClick={() => correr(() => estimadoDecidir(c.numero, [], pm, est.minimo, { v: est.v, ", "onClick={() => correr(() => estimadoDecidir(c.numero, [], pm, est.minimo, { ", "la versión que vio"],
  [A, "setSeguro(true) : correr(() => estimadoDecidir(c.numero, sel, pm, est.minimo, { v: est.v, ", "setSeguro(true) : correr(() => estimadoDecidir(c.numero, sel, pm, est.minimo, { ", "la versión que vio"],
  [X, "cfgSql(\"est_aviso1_h\")", "\"4\"", "est_aviso1_h sale de Configuración"],
  [B, "barrerEstimadosSinRespuesta(citas.AVISOS)", "nada()", "el barrido llama"],
  [S, "(!o.aprobado && (o.detail === \"est\"", "((o.detail === \"est\"", "el negocio no cancela solo"],
  [S, "o.details #>> '{sm,pide}' is not null and o.status_detail in ('work', 'xtra')", "false and o.status_detail in ('work', 'xtra')", "la conserva el equipo"],
  [E, "    if (si && pidioParar(o)) return EN_REVISION;", "", "el «sí» del cliente no retiene"],
  [E, "    if (pidioParar(o)) return EN_REVISION;\n", "", "no se pregunta por algo más"],
  [X, "    if (pidioParar(o)) return EN_REVISION;\n", "", "no se retira lo mandado"],
  [F, " #- '{sm,pide}'", "", "terminarlo suelta"],
  [C, ":${x.eq}`", "`", "la llave de esa vez"],
  [A, "{c.parar ? <div", "{false ? <div", "no tiene botones"],
  ["apps/web/app/(app)/cita/[num]/limpio/Estimado.tsx", "{c.parar ? <p", "{false ? <p", "en la pantalla nueva"],
  [A, "nada={() => { if (est) correr(() => estimadoDecidir(c.numero, [], pm, est.minimo, { v: est.v, ...(conTarjeta ? { retiene: baseHold }", "nada={() => { if (est) correr(() => estimadoDecidir(c.numero, [], pm, est.minimo, { v: est.v, ...(conTarjeta ? { retiene: selHold }", "otro monto que el que se vio"],
  [A, "onClick={() => correr(() => estimadoDecidir(c.numero, [], pm, est.minimo, { v: est.v, ...(conTarjeta ? { retiene: baseHold }", "onClick={() => correr(() => estimadoDecidir(c.numero, [], pm, est.minimo, { v: est.v, ...(conTarjeta ? { retiene: selHold }", "otro monto que el que se vio"],
  [X, "?.v !== false) return null;", "?.v === null) return null;", "con la cita ya bloqueada"],
];
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  if (!orig.includes(a)) { console.log(`  ✗ no encontré en ${f}: ${a.slice(0, 80)}`); continue; }
  let r = [false, 'el guardián no dijo nada'];
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { const Z = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = Z.find((x) => x.includes(dice)); r = [!!l, l ?? `esperaba «${dice}» y salió: ${Z.join(' | ') || String(e.stderr).slice(0, 200)}`]; } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} ${path.basename(f)}: ${a.trim().slice(0, 45)} → ${r[1].trim().slice(0, 200)}`);
}
console.log(`${G} al revés: ${bien}/${total}`); process.exit(bien === total ? 0 : 1);
