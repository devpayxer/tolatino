// Prueba al revés del mandato C-2b, primera parte (20 dic): la cantidad en los servicios «por llanta», «por sensor» y «por eje» (llantaPorCantidad) y
// las plantillas de lo que se cotiza sin preguntas de dirección (plantillaSinDireccion). Se inyecta el defecto, el guardián debe fallar; se restaura.
// Solo textos (sin base). Lo que pasa de verdad en el servidor y en la base está en pruebas/e2e/llanta-cantidad.cjs y plantillas-sin-direccion.cjs.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const OT = 'apps/web/lib/oficios-texto.ts', V = 'apps/web/lib/visitas.ts', C = 'apps/web/lib/citas.ts', CP = 'apps/web/lib/citas-panel.ts', TX = 'apps/web/lib/admin-tx.ts';
const CAT = 'packages/db/catalogo/auto.json', PZ = 'apps/web/app/(app)/n/[id]/pieza/Pieza.tsx', PQ = 'apps/web/app/(app)/n/[id]/presupuestos/PresupuestosAuto.tsx';
const L = 'llantaPorCantidad', P = 'plantillaSinDireccion';
// [guardián, archivo, texto, defecto, ¿debe caer? (por defecto sí)]
const casos = [
  // ── llantaPorCantidad ──
  [L, OT, '{ goma: 6, sensor: 6, eje: 3, ', '{ goma: 99, sensor: 6, eje: 3, '], // 99 llantas en una cita
  [L, OT, 'return typeof n === "number" && Number.isInteger(n) && n >= minimoUnidad(s)', 'return Number.isInteger(Number(n)) && Number(n) >= minimoUnidad(s)'], // un texto «4» pasa
  [L, OT, 's.k === "area" ? 0 : 1);', 's.k === "area" ? 0 : 6);'], // cantidad en un servicio sin unidad
  [L, OT, 'd.n <= TOPE_UNIDAD[u] ? d.n : 1, u };', 'd.n <= 999 ? d.n : 1, u };'], // la vista cree cualquier cantidad guardada
  [L, V, '  if (!cantidadValida(s, n)) return null;\n', ''], // la cuenta sin validar la cantidad
  [L, V, 'Math.max(unit * n, cobroMinimo(s))', 'Math.max(unit, cobroMinimo(s))'], // se cobra una sola unidad
  [L, V, 'totalSinRecorte(base, al.map((x) => x.cents))', 'totalSinRecorte(base, al.map((x) => x.cents * n))'], // los extras, por unidad
  [L, V, 'dur: Math.max(15, Math.min(600, dur)), ol, al };', 'dur: Math.max(15, Math.min(600, dur * n)), ol, al };'], // la duración por la cantidad
  [L, V, 'n: cantidadPedida(f.n) };', 'n: f.n === undefined ? 1 : f.n };'], // C-2b: la cantidad cruda (sin Number ni Math.trunc) llega a calcularVisita
  [L, 'apps/web/lib/visita-garantia.ts', 'if (f.n != null && Number(f.n) !== 1) return no(', 'if (false) return no('], // garantía por varias unidades
  [L, V, 'depositoDe(pol, sd, calc.cents,', 'depositoDe(pol, sd, calc.unit,'], // el depósito sobre una unidad
  [L, V, '$6::int, $4::int, $4::int * $6::int, 0, $5::jsonb)', '1, $4::int, $4::int, 0, $5::jsonb)'], // la línea de la cita con cantidad 1
  [L, V, 'JSON.stringify(s.name), calc.linea.unit, JSON.stringify(calc.ol.map(', 'JSON.stringify(s.name), calc.cents, JSON.stringify(calc.ol.map('], // el total como precio unitario
  [L, V, '...(calc.u ? { n: calc.n, u: calc.u } : {}),', ''], // la cita pierde la cantidad
  [L, C, 'cant: cantidadMedidaDe(r.det)', 'cant: { n: Number((r.det as { n?: number })?.n ?? 1), u: null }'], // la cita del cliente lee la cantidad cruda
  [L, CP, 'cant: cantidadMedidaDe(r.det)', 'cant: { n: Number((r.det as { n?: number })?.n ?? 1), u: null }'], // el panel, igual
  [L, TX, 'cant: x.cant ? cantidadMedidaDe(x.cant) : null', 'cant: x.cant ?? null'], // el Super Admin, igual
  [L, C, 'import { cantidadMedidaDe } from "./oficios-texto";', 'import { cantidadMedidaDe } from "./oficios-texto";\nimport { calcularVisita } from "./visitas";\nexport const otroTotal = (s: never, q: never) => calcularVisita(s, q, null);'], // otra cuenta del mismo dinero
  // 23 dic (Hogar H-1a) · por medida y por hora
  [L, V, 'Math.max(unit * n, cobroMinimo(s))', 'unit * n'], // el depósito sale de un pie², no del mínimo
  [L, V, '  if (al.reduce((t, x) => t + x.cents, base) > TOTAL_MAX) return null;\n', ''], // una reserva que no se podría cerrar
  [L, V, 'if (u === "hora") dur += n * 60 - (s.dur ?? 60);', ''], // 10 horas ocupan una en la agenda
  [L, V, 'visto.total !== monto || otroTope || dep > visto.dep', 'visto.total !== monto || otroTope'], // se retiene más depósito del que se vio
  [L, V, ' : puedeNoSaber(calc.u) || !!vale.cot) {', ' : false) {'], // una pantalla vieja reserva con otro precio
  [L, V, '...(calc.nose ? { nose: true } : {}),', ''], // nadie sabe que falta la medida
  [L, OT, '|| (n === null && puedeNoSaber(unidadDe(s)))', '|| n === null'], // «no sé» cuántas llantas
  [L, 'apps/web/lib/citas-flujo.ts', 'if (sinPrecio(o.det) && !(await', 'if (false && !(await'], // «Listo» sin que el cliente aprobara una medida
  // 23 dic (Hogar H-2) · las unidades
  [L, OT, 'pie: 5000, ', 'pie: 500000, '], // un tope que nadie decidió
  [L, OT, 's.k === "area" ? 0 : 1);', '1);'], // por medida sin unidad se reserva como si fuera una
  [L, OT, 'x === u) ?? null; }', 'x === u) ?? "pie2"; }'], // lo que no dice su unidad vale pie²
  [L, 'apps/web/lib/oficios.ts', 'HOGAR.unidades.find((x) => x === s.u);', 'HOGAR.unidades.find((x) => x === s.u) ?? "pie2";'], // el servidor elige la unidad por el dueño
  [L, 'apps/web/lib/cobro/hogar.ts', '"yarda", ', ''], // la base y el código dicen unidades distintas
  [L, V, ' || (visto.u !== undefined && visto.u !== calc.u)', ''], // vio pie² y reserva yardas
  [L, 'packages/db/catalogo/hogar.json', '"u": "punto"', '"cred": true'], // un sugerido por medida sin unidad
  [L, V, 'export function calcularVisita(', '// calcularVisita: (precio + opciones) × cantidad + extras\nexport function calcularVisita(', false], // control: un comentario
  // ── plantillaSinDireccion ──
  [P, CAT, '"es": "¿Qué subasta?"', '"es": "¿Dónde se recoge y a dónde se lleva?"'], // la dirección en texto libre vuelve a la plantilla de traslado (la 0499 dejó «¿Qué subasta?»)
  [P, CAT, '"en": "Which auction?"', '"en": "What is the pickup address?"'], // lo mismo en inglés
  [P, PZ, 'E2("No escribas direcciones ni teléfonos: el negocio te responde aquí', 'E2("Cuéntales lo que necesitas'], // el formulario de la pieza sin el aviso
  [P, PZ, 'E2("No escribas direcciones ni teléfonos: el negocio te responde aquí y la recoges', 'E2("Cuéntales lo que necesitas'], // la forma de la pieza sin el aviso (la de llanta lo conserva)
  [P, PQ, 'E2("No escribas direcciones ni teléfonos: la dirección se pide al reservar', 'E2("Cuéntales lo que necesitas'], // el de cotizar, igual
];
let bien = 0;
for (const [g, f, a, b, debeCaer = true] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  const ok = falla === debeCaer;
  console.log(`  ${ok ? '✓' : '✗'} ${g} ${debeCaer ? 'al revés' : 'no cae (control)'} (${f.split('/').pop()}: ${b.slice(0, 40).replace(/\n/g, ' ')})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (ok) bien++;
}
let limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
