// Prueba al revés de inscripcionReservadaAlEquipo (25 dic, Seguridad · S-99): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda limpio. Solo textos.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'inscripcionReservadaAlEquipo', F = 'apps/web/lib/inscripciones.ts', UI = 'apps/web/app/panel/Inscripciones.tsx', CN = 'apps/web/lib/citas-negocio.ts', ED = 'apps/web/lib/edu.ts', CB = 'apps/web/lib/cobros.ts', UC = 'apps/web/app/panel/Cobros.tsx', UE = 'apps/web/app/panel/Edu.tsx', CP = 'apps/web/lib/citas-panel.ts', AC = 'apps/web/lib/panel-actividad.ts', PA = 'apps/web/lib/panel.ts', UH = 'apps/web/app/panel/Pedidos.tsx';
// [texto (una vez), defecto, mensaje que tiene que salir (null: no cae), archivo (si no es inscripciones)]
const casos = [
  ['import { OPERACION_DELICADA } from "./operacion-delicada";', 'const OPERACION_DELICADA = (_o: string) => "false";', 'lo dice OPERACION_DELICADA'],
  ['as libres, ${OPERACION_DELICADA("o")} as reservada', 'as libres, false as reservada', 'pregunta si cada inscripción'],
  ['.rows.map((x) => paraEquipo<FilaInsc>(x))', '.rows', 'pasa por paraEquipo'],
  ['({ reservada, ...x }: T & { reservada: boolean }) => (soloLectura() && reservada ?', '({ reservada, ...x }: T & { reservada: boolean }) => (soloLectura() && reservada && false ?', 'sale tapada y sin su marca'],
  ['svc: INSC_TAPADA, grupo: null, inicio: null,', 'svc: INSC_TAPADA, inicio: null,', 'sin servicio, grupo'],
  ['grupo: null, inicio: null, para: "yo",', 'grupo: null, para: "yo",', 'sin servicio, grupo, fecha'],
  ['if (lugar) for (const w of espera)', 'if (lugar && !espera) for (const w of espera)', 'la lista de espera'],
  ['if ((await contexto(db(), negocio))?.neutro !== false) return true;', '', 'en un lugar reservado'],
  ["o.kind = 'enrollment' and ${OPERACION_DELICADA(\"o\")}) as si`", "o.kind = 'enrollment' and o.status = 'confirmed' and ${OPERACION_DELICADA(\"o\")}) as si`", 'también una cancelada'],
  ['const tapados = await gruposTapados(negocio);', 'const tapados = lugar;', 'pregunta si van tapados'],
  ['if (soloLectura() && (await (await import("./inscripciones")).gruposTapados(negocio)))', 'if (false)', 'no dice cuántos hay', ED],
  ['...(g.tapado ? [] : [', '...(g.id === "" ? [] : [', 'no enseña sus cupos', UE],
  ['const reservada = soloLectura() ? RESERVADA_PANEL : "false";', 'const reservada = "false";', 'Cobros pregunta', CB],
  ["(coalesce(o.details->>'rubro', '') = 'salud' or ${OPERACION_DELICADA(\"o\")})`", "(coalesce(o.details->>'rubro', '') = 'salud')`", 'qué cobro es reservado', CB],
  ['tarjeta: null, disputa: null, silla: null };', 'tarjeta: null, disputa: r.disputa, silla: null };', 'su disputa ni su silla', CB],
  ['at: r.dia, tarjeta: null', 'at: r.at, tarjeta: null', 'sin la hora', CB],
  ['if (soloLectura()) L.rows.sort(', 'if (!L.rows) L.rows.sort(', 'al final de los de su día', CB],
  ['semana: tapada ? null : {', 'semana: {', 'las cifras de la semana', CB],
  ['const tapada = await semanaTapada(negocio, arrastre);', 'const tapada = L.rows.some((x) => x.reservada);', 'con su propia consulta', CB],
  ["'refunded') and ${RESERVADA_PANEL} is not false\n", "'refunded') and ${RESERVADA_PANEL}\n", 'de esa semana', CB],
  ["interval '26 hours' and ${RESERVADA_PANEL} is not false", "interval '26 hours' and ${RESERVADA_PANEL}", 'Vendido hoy no sale', CB],
  ['c.vendido === null ?', 'c.vendido === undefined ?', 'no enseña $0', UH],
  ["o.kind = 'appointment' and ${OPERACION_DELICADA(\"o\")} is not false", "o.kind = 'appointment' and o.status = 'confirmed' and ${OPERACION_DELICADA(\"o\")} is not false", 'en cualquier estado', CP],
  ['and not $3::boolean group by 1)', 'and $3::boolean is not null group by 1)', 'por servicio', AC],
  ['citas: tapadas ? null : x.citas,', 'citas: x.citas,', 'no dice cuántas', AC],
  ['sale: m.sale != null && citasTap ? 0 : m.sale,', 'sale: m.sale,', 'a quien sale', PA],
  ['`select ${reservada} is not false as reservada,', '`select false as reservada,', 'Cobros lee si', CB],
  ['tipo: "", quien: "", monto: 0,', 'tipo: "", quien: r.quien, monto: r.monto,', 'el cobro reservado', CB],
  ['p.tapada ? { key: `r${i}`', 'p.num === "-" ? { key: `r${i}`', 'no enseña $0', UC],
  ['grupos: tapados ? [] : grupos,', 'grupos,', 'los grupos tapados no viajan'],
  ['if (x.estado === "pending" && !x.tapada) {', 'if (x.estado === "pending") {', 'no ofrece grupos', UI],
  ['.rows[0]?.si !== false) {', '.rows[0]?.si === true) {', 'ante la duda la tapa'],
  ['fin: null, pasos: [], precio: 0,', 'fin: null, precio: 0,', 'no lleva precio'],
  ['nota: null, ninoPanel: null, notaPrivada: false,', 'nota: null, notaPrivada: false,', 'ni los datos del niño'],
  ['.map((e) => ({ ...e, note: null }))', '', 'sin sus frases'],
  ['"insc_cancel_req", "insc_cancel_ok"]);', '"insc_cancel_req", "insc_cancel_ok", "refunded"]);', 'los pasos que salen'],
  ['x.tapada ? "" : paraL(c, x.para)', 'paraL(c, x.para)', 'para quién es', UI],
  ['{ type: "kv", items: x.tapada ? [{ k: E2("PERSONA", "PERSON"), v: x.cliente }] : [', '{ type: "kv", items: x.tapada ? [{ k: E2("PERSONA", "PERSON"), v: `${x.cliente} ${x.inicio}` }] : [', 'no dice precio', UI],
  ['delicada = o.det?.rubro === "salud" || (', 'delicada = o.det?.rubro === "salud" || !!(', 'no nombra a quien atiende', CN],
  ['/* Panel › Hoy e Inscripciones. */', '/* Panel: Hoy e Inscripciones. */', null],
];
let bien = 0;
for (const [a, b, msg, de = F] of casos) {
  const ruta = path.join(R, de), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = msg === null ? l.length === 0 : l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg ?? 'control: no cae'}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
