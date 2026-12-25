// Prueba al revés de citaReservadaAlEquipo (25 dic, Seguridad · S-99): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda limpio. Solo textos.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'citaReservadaAlEquipo', F = 'apps/web/lib/citas-panel.ts', AY = 'apps/web/lib/ayuda-cita.ts', UI = 'apps/web/app/panel/Citas.tsx';
// [texto (una vez), defecto, mensaje que tiene que salir (null: no cae), archivo (si no es citas-panel)]
const casos = [
  ['import { OPERACION_DELICADA } from "./operacion-delicada";', 'const OPERACION_DELICADA = (_o: string) => "false";', 'lo dice OPERACION_DELICADA'],
  ['${soloLectura() ? OPERACION_DELICADA("o") : "false"} as reservada,', 'false as reservada,', 'pregunta si es reservada'],
  ['({ reservada, ...x }: T & { reservada?: boolean })', '(x: T & { reservada?: boolean }, reservada = x.reservada)', 'no viaja a la pantalla'],
  ['(x.salud || reservada)', '(x.salud || (reservada && false))', 'se tapa como una de Doctores'],
  ['tapada: true, dep: 0, silla: null,', 'tapada: true,', 'no dice su depósito'],
  ['road: "ok", work: "in"', 'work: "in"', 'el paso del trabajo'],
  ['pago: null, pfallo: null, devuelto: 0,', '', 'no lleva su dinero'],
  ['"arrived", "done"]);', '"arrived", "done", "refunded"]);', 'no dice el trabajo ni el dinero'],
  ['(r.tapada && !LO_QUE_SALE.has(e.kind))', '(r.tapada && r.id === "")', 'pasa por ese filtro'],
  ['${NOSHOW} and ${OPERACION_DELICADA("o")} is false', '${NOSHOW} and true', 'trata igual'],
  ["'done' and ${APARTE} is", "'done' and ${NOSHOW} is", 'Terminadas'],
  ['or ${APARTE})`', 'or ${NOSHOW})`', 'No se dieron'],
  ['cuenta: r.tapada ? null', 'cuenta: false ? null', 'la cuenta de una cita reservada'],
  ['  Object.assign(r, paraEquipo(r));\n', '', 'antes de decidir'],
  ['b.category_id as cat, ${OPERACION_DELICADA("o")} as reservada,', 'b.category_id as cat, false as reservada,', 'la Ayuda de una cita pregunta', AY],
  ['(r.cat === "NEG-SALUD" || r.reservada)', '(r.cat === "NEG-SALUD")', 'no se abre en la vista', AY],
  ['o.number as num, ${OPERACION_DELICADA("o")} as reservada,', 'o.number as num, false as reservada,', 'la Ayuda en Hoy pregunta', AY],
  ['(x.rub === "salud" || reservada) &&', '(x.rub === "salud") &&', 'Hoy no dice el motivo', AY],
  ['...((x.tapada || ((x.salud', '...((false || ((x.salud', 'no enseña un total', UI],
  ['else if (x.tapada && !x.salud) out.push(', 'else if (x.tapada && x.st === "nunca") out.push(', 'no dice que lo es', UI],
  ['else if (!x.tapada && (x.st', 'else if ((x.st', 'no dice qué se cobra', UI],
  ['/* Lo vivo: pendientes', '/* Lo que está vivo: pendientes', null],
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
