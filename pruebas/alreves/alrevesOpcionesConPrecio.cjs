// Prueba al revés de opcionesConPrecio (23 dic, Hogar H-2, pieza 4; guardianes/fragmentos/opciones-con-precio.mjs) y de lo que esa pieza cambió en servicioSinPrecioOculto y
// llantaPorCantidad: un defecto por regla; el guardián tiene que fallar con SU mensaje. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/hogar-opciones.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'opcionesConPrecio', L = 'apps/web/lib/', P = 'apps/web/app/panel/', N = 'apps/web/app/(app)/n/[id]/';
const OS = L + 'opciones-svc.ts', AO = P + 'acciones-oficios.ts', AS = P + 'acciones-servicios.ts', V = L + 'visitas.ts', AC = L + 'onb/alta-catalogo.ts';
// [archivo, texto (una vez), cambio, mensaje que tiene que salir (null = control), guardián]
const casos = [
  [OS, 'if (typeof x?.p !== "string" || !x.p.trim()) return no(', 'if (false) return no(', 'rechaza lo que no vale'],
  [OS, 'const p = leerDinero(x.p, LIM_OPCION);', 'const p = { ok: true as const, v: Math.round(Number(x.p) * 100), msg: { es: "", en: "" } };', 'rechaza lo que no vale'],
  [OS, 'if (v.length > L.grupos) return no(', 'if (v.length > 99) return no(', 'rechaza lo que no vale'],
  [AO, 'const o = opcionesDeOficio(p.opts);', 'const o = { ok: true as const, v: p.opts as unknown as OpcionSvc[], es: "", en: "" };', 'pasaron por sus reglas'],
  [AO, 'gratisCobra(v.v.a, opts)', 'gratisCobra(v.v.a, antes?.opts)', 'pasaron por sus reglas'],
  [AO, 'confirmado ?? p?.confirma);\n    if (pide) return pide;\n', 'confirmado ?? p?.confirma);\n', 'pasaron por sus reglas'],
  [AO, '      suben.push(...cambiosDeOpciones(opts, o.v));\n', '', 'pasaron por sus reglas'],
  [AO, 'let opts: OpcionSvc[] = antes?.opts ?? [];', 'let opts: OpcionSvc[] = [];', 'las conserva si no se mandan'],
  [AO, 'peorCombinacion(v.v.a.sz ?? [v.v.cents], opts)', 'peorCombinacion(v.v.a.sz ?? [v.v.cents], antes?.opts)', 'cuya peor combinación queda en $0', 'servicioSinPrecioOculto'],
  [AO, 'if (presCobra(v.v.k, opts)) return no(', 'if (false) return no(', 'un presupuesto no cobra por sus opciones'],
  [OS, 'g.o.some((o) => o.p !== 0));\n\n', 'g.o.some((o) => o.p > 0));\n\n', 'un presupuesto no cobra por sus opciones'],
  [AS, 'extra ? [] : opcionesDeBelleza(p?.opts)', 'extra ? [] : (p?.opts as never)', 'por opcionesDeBelleza'],
  [V, '!mismosNombres(visto.o, nombresElegidos(calc.ol, calc.al))', 'false', 'compara los nombres'],
  [V, 'rubro === "hogar" && calc.ol.length > 0)', 'false)', 'compara los nombres'],
  [V, 'calcularVisita(s, qc,', 'calcularVisita(s, q,', 'la medida o las horas no salen de la pantalla', 'llantaPorCantidad'],
  [N + 'visita/Visita.tsx', 'u: uni0, o: nombresElegidos(', 'u: uni0, p: nombresElegidos(', 'manda los nombres'],
  [L + 'citas.ts', 'optIdx: await eleccionVigente(r.det)', 'optIdx: Object.entries(d.sel ?? {}).map(([g, k]) => `${g}-${k}`).join(",")', 'solo si hoy se llama igual'],
  [AC, 'insert into items (business_id, module, ', 'insert into items (business_id, svc_opts, module, ', 'solo al guardarlo en su editor'],
  [P + 'Oficios.tsx', 'ejemploOpcion({ ...svcU,', 'ejemploOpcio({ ...svcU,', 'enseña un total de ejemplo'],
  [N + 'Oficios.tsx', 'price: precioOpcionL(s, o.p, es)', 'price: dinero(o.p)', 'con su unidad'],
  [AO, '    let opts: OpcionSvc[] = antes?.opts ?? [];', '    // las opciones\n    let opts: OpcionSvc[] = antes?.opts ?? [];', null],
];
let bien = 0;
for (const [f, a, b, msg, g = G] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${g}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = msg === null ? l.length === 0 : l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg ?? 'control: no cae'}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos bien · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
