// Prueba al revés de avisoDineroSinCobros (25 dic; guardianes/fragmentos/aviso-dinero-sin-cobros.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda limpio.
// Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/aviso-dinero-sin-cobros.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'avisoDineroSinCobros', L = 'apps/web/lib/', D = L + 'aviso-dinero.ts', A = L + 'avisos.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [D, '"tarjeta", "precio", "dice"] as const', '"precio", "dice"] as const', 'falta «tarjeta»'],
  [D, '?: "" | DineroEquipo };', '?: string | Bi };', 'no compila'],
  [D, 'new Set<string>(LLAVES_DINERO)', 'new Set<string>([])', 'la red recorta'],
  [A, 'tpl: string, v: VarsNegocio, o: {', 'tpl: string, v: Vars, o: {', 'pide VarsNegocio'],
  [A, 'Object.entries(sinMontos(v)).map(', 'Object.entries(v).map(', 'pide VarsNegocio'],
  [L + 'citas-flujo.ts', 'async function avisarNeg(numero: string, tpl: string, extra: VarsNegocio = {}', 'async function avisarNeg(numero: string, tpl: string, extra: Record<string, string | Bi> = {}', 'van con el tipo VarsNegocio'],
  [L + 'pedido-cancelar.ts', 'num, motivo, dinero: soloCobros(dinNeg) }', 'num, motivo, dinero: { es: money(1), en: money(1) } }', 'le falta lo que lee'],
  [L + 'mercado.ts', '{ monto: soloCobros(money(t.cobrado), { es: "los artículos", en: "the total" }) }', '{ monto: money(t.cobrado) }', 'le falta lo que lee'],
  [L + 'layaway.ts', ', sin: { es: "se atrasó en su plan", en: "fell behind on their plan" } }', ' }', 'le falta lo que lee'],
  [L + 'rentas.ts', 'que: soloCobros(sinVerificar ?', 'que: ((x: Bi, _: Bi) => x)(sinVerificar ?', 'le falta lo que lee'],
  [L + 'layaway.ts', 'sin: { es: "se atrasó en su plan", en: "fell behind on their plan" }', 'sin: { es: `debe ${money(y.monto)}`, en: `owes ${money(y.monto)}` }', 'no trae montos'],
  [L + 'mercado.ts', '{ es: "los artículos", en: "the total" }', '{ es: money(t.cobrado), en: money(t.cobrado) }', 'no trae montos'],
  [L + 'encargos-ciclo.ts', 'dinero: soloCobros(dineroAlNegocio(r.devolucion))', 'dinero: ((paraTodos: (x: Bi) => import("./aviso-dinero").DineroEquipo) => paraTodos(dineroAlNegocio(r.devolucion)))(soloCobros)', 'paraTodos() es solo'],
  [L + 'viajes-salidas.ts', '  negocio: (numero: string, tpl: string, extra?: import("./aviso-dinero").VarsNegocio', '  negocio: (numero: string, tpl: string, extra?: Record<string, string | Bi>', 'el camino por el que otro archivo'],
  [L + 'admin-viajes.ts', 'dinero: soloCobros(dineroAlNegocio(d)) }', 'dinero: { ...dineroAlNegocio(d), sin: dineroAlNegocio(d) } }', 'le falta lo que lee'],
  [L + 'patrocinio.ts', 'monto: soloCobros(todo.monto)', 'monto: soloCobros("")', 'patrocinio llevan'],
  [L + 'inscripciones.ts', 'en: ` ${usdI(o.mat)} fee held.` }, { es: "", en: "" })', 'en: ` ${usdI(o.mat)} fee held.` }, { es: usdI(o.mat), en: "" })', 'no trae montos'],
  [L + 'inscripciones.ts', 'en: x.en, sin });', 'en: x.en, ...{ s: sin } } as never);', 'conSin pone'],
  ['packages/db/migrations/1385_encargo_que_no_quedo_en_pie.sql', 'no quedó en pie: el pago no se completó. No lo armes', 'no quedó en pie: la tarjeta no pasó. No lo armes', 'biz_may_tarjeta dice lo mismo'],
  ['packages/db/migrations/1385_encargo_que_no_quedo_en_pie.sql', 'no quedó en pie: el pago no se completó. No lo prepares', 'no quedó en pie{dinero}. No lo prepares', 'biz_enc_tarjeta dice lo mismo'],
  [D, 'biz_mesa_gar_nopaso: null,', '', 'DE_EQUIPO dice qué lee de biz_mesa_gar_nopaso'],
  [D, 'biz_hold_fallo: "biz_hold_fallo_eq"', 'biz_hold_fallo: "biz_hold_fallo"', 'DE_EQUIPO dice qué lee de biz_hold_fallo '],
  [A, 'avisar(u.id, laDe(u.id, u.cobros),', 'avisar(u.id, tpl,', 'manda la plantilla del equipo'],
  [A, '(cobros || u === tambien ? tpl : suya)', '(cobros ? tpl : suya)', 'manda la plantilla del equipo'],
  ['packages/db/migrations/1386_avisos_del_equipo_con_su_texto.sql', 'Cita {num}: el pago no está confirmado. Avísale a quien lleva los cobros. Se cobra', 'Cita {num}: el banco no dejó. Avísale a quien lleva los cobros. Se cobra', 'biz_hold_fallo_eq no cuenta cómo va el cobro'],
  ['packages/db/migrations/1386_avisos_del_equipo_con_su_texto.sql', 'The visit on {dia} at {hora}: the payment is not confirmed.', 'The visit on {dia} at {hora}: the {dep} deposit was not charged.', 'biz_sal_dep_no_eq no cuenta cómo va el cobro'],
  ['packages/db/migrations/1386_avisos_del_equipo_con_su_texto.sql', 'Cita {num}: el pago no está confirmado. Avísale a quien lleva los cobros.{dinero}', 'Cita {num}: mira tu panel.{dinero}', 'biz_hold_fallo_suelta_eq dice lo mismo que el panel'],
  ['packages/db/migrations/1386_avisos_del_equipo_con_su_texto.sql', 'si no va a venir, cancélalo.', 'si no va a venir, cancélalo y se suelta lo retenido.', 'biz_merc_abierto_eq no cuenta cómo va el cobro'],
  [D, 'biz_env_nadie_retenido: "biz_env_nadie_retenido_eq", ', '', 'DE_EQUIPO dice qué lee de biz_env_nadie_retenido '],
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
