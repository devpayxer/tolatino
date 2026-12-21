// Prueba al revés del mandato E de Auto, pieza E-1 Alta del taller (21 dic): altaConServicios (regla 1: el alta crea servicios reales, relee las plantillas,
// con las reglas del panel y el candado de la persona), servicioSinPrecioOculto (dinero: un servicio de Auto sin precio nunca se vende ni sale) y
// puntoBaseNuncaExacto (datos personales: el punto base del taller a domicilio nunca sale exacto). Se inyecta el defecto, el guardián debe fallar; se
// restaura. Solo textos (sin base). Lo que pasa de verdad en el servidor y en la base: pruebas/e2e/alta-auto.cjs.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const AA = 'apps/web/lib/onb/alta-auto.ts', PA = 'apps/web/app/(app)/publica/acciones.ts', AO = 'apps/web/app/panel/acciones-oficios.ts', AS = 'apps/web/app/panel/acciones-servicios.ts',
  VP = 'apps/web/lib/visible-publico.ts', OF = 'apps/web/lib/oficios.ts', M = 'packages/db/migrations/0509_auto_e1_conteo_servicios.sql', PT = 'apps/web/lib/punto.ts';
const A = 'altaConServicios', D = 'servicioSinPrecioOculto', P = 'puntoBaseNuncaExacto';
// [guardián, archivo, texto, defecto, ¿debe caer? (por defecto sí)]
const casos = [
  // altaConServicios
  [A, AA, 'sort, subcategory_id, template_id)', 'sort)'], // filas sin subcategoría ni plantilla
  [A, AA, "where t.status = 'on' and", 'where'], // también las plantillas apagadas por el Super Admin
  [A, AA, '.filter((i) => ID.test(i) && porId.has(i))', '.filter((i) => ID.test(i))'], // confía en los ids de la pantalla
  [A, AA, '    if (!p || !p.kinds.includes(t.k)) continue;', '    if (!p) continue;'], // una forma de cobrar que el perfil no admite
  [A, AA, 'if (Object.keys(esp).length) { const r = await espAplicar(c, x.negocio, esp);', 'if (Object.keys(esp).length) { const r = { ok: true as const }; await c.query("update businesses set category_attrs = category_attrs where id = $1", [x.negocio]);'], // esp a mano
  [A, AA, "  await c.query(`insert into booking_policies (business_id) values ($1) on conflict (business_id) do nothing`, [x.negocio]);\n", ''], // sin booking_policies
  [A, PA, "    await c.query(`select pg_advisory_xact_lock(hashtext('publicar:' || $1::text))`, [me.id]);\n", ''], // sin el candado: dos toques, dos negocios
  [A, PA, '  if (auto && !subIds.length) return no(', '  if (false && !subIds.length) return no('], // un taller sin especialidad
  [A, PA, '...(auto ? {} : { items: productos })', 'items: productos'], // Auto vuelve al JSON
  [A, PA, '.filter((x) => !(auto && Object.hasOwn(CHIP_ESP, x))).map(claveAmenidad)', '.map(claveAmenidad)'], // «Sala de espera» vuelve a amenities
  [A, AO, 'const r = await espAplicar(c, a.negocio.id, esp);', 'const r = await espAplicar(c, a.negocio.id, esp); const _copia = MARCAS_TALLER;'], // una copia de la regla en el panel
  // servicioSinPrecioOculto
  [D, AA, 'r.descr, 0, r.dur,', 'r.descr, 100, r.dur,'], // el alta inventa un precio
  [D, AA, 'r.k, r.a, false, r.n - 1', 'r.k, r.a, true, r.n - 1'], // el alta lo deja a la venta
  [D, OF, ': k === "diag" ? c || Number(x.alt) > 0 : c;', ': true;'], // «tener precio» sin precio
  [D, VP, "and ${AUTO_CON_PRECIO(i)} and ", 'and '], // la ficha y Buscar muestran un servicio de Auto a $0
  [A, AA, '  if (!filas.length) no(', '  if (!filas.length) return no('], // un «no» que devuelve en vez de lanzar (confirma media alta)
  [D, AO, ' && p?.visible !== false && !tienePrecio(v.v.k, v.v.cents, v.v.dur, v.v.a)) return no(', ' && false) return no('], // editar lo deja visible sin precio
  [D, AS, '      if (x && !tienePrecio(x.k, x.cents, x.dur, x.a)) return no(', '      if (false) return no('], // «Mostrar» lo deja reservable a $0
  [D, M, "and not (i.subcategory_id like 'NEG-AUTO-%' and i.price_cents <= 0 and not (i.svc_kind = 'diag'", "and not (i.subcategory_id like 'X-%' and i.price_cents <= 0 and not (i.svc_kind = 'diag'"], // la fuerza cuenta lo que no se ve
  // puntoBaseNuncaExacto
  [P, PA, 'op === "home" || autoCasa, zona, tel,', 'op === "home", zona, tel,'], // el taller a domicilio con su casa exacta en el mapa
  [P, PA, 'op === "casa" ? null : d.addr.trim() || null', 'd.addr.trim() || null'], // guarda la dirección de su casa
  [P, PT, 'when ${x}.works_from_home then round(st_y(${x}.geo::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS}', 'when ${x}.works_from_home then st_y(${x}.geo::geometry)'], // sin redondeo
  [A, AA, 'export const _no = 1;', 'export const _no = 1;', false], // (relleno, se reemplaza abajo)
];
casos[casos.length - 1] = [A, AA, 'import "server-only";', 'import "server-only";\n// un comentario', false]; // control: un comentario no cae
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
