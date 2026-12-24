// Prueba al revés de driveNoLlevaProhibidos (9dd-4 · plan doordash-drive.md §5; BP, BQ): un pedido que DoorDash no lleva (artículo marcado o de 21+, valor
// o distancia por encima del máximo de su ciudad, categoría fuera de la lista de su ciudad) nunca llega a drive-proveedor.ts. Cada caso mete el defecto y el
// guardián tiene que fallar con SU mensaje (también lo de la revisión: límites congelados, listas que heredan, «solo para recoger» solo sin forma propia
// de entregar, la marca que conserva una pestaña de antes); después se restaura y los guardianes quedan limpios. De punta a punta: dlv9dd4.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'driveNoLlevaProhibidos';
const MIG = 'packages/db/migrations/0424_drive_prohibidos.sql', OP = 'packages/db/migrations/0711_drive_peso_mercado.sql' /* la última drive_prohibido_op */, DD = 'apps/web/lib/drive-despacho.ts', CL = 'apps/web/lib/drive-clases.ts';
const PE = 'apps/web/lib/pedir.ts', ME = 'apps/web/lib/mercado.ts', DC = 'apps/web/lib/drive-cliente.ts';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const casos = [
  // (1) la base
  [MIG, "  if not drive_categoria_ok(b.id) then return jsonb_build_object('motivo', 'categoria', 'clase', null, 'es', null, 'en', null); end if;\n", '', 'drive_prohibido no mira la categoría'],
  [MIG, 'x.business_id = b.id and x.restricted is not null order by x.id limit 1;', 'x.business_id = b.id and false order by x.id limit 1;', 'drive_prohibido no mira un artículo marcado'],
  [MIG, 'x.business_id = b.id and x.age_min > 0 order by x.id limit 1;', 'x.business_id = b.id and x.age_min > 21 order by x.id limit 1;', 'drive_prohibido no mira un artículo de 21+'],
  [MIG, 'if coalesce(p_sub, 0) > vmax then', 'if coalesce(p_sub, 0) > vmax * 10 then', 'drive_prohibido no mira el valor máximo'],
  [MIG, 'if p_millas is not null and p_millas > mmax then', 'if p_millas is not null and p_millas > 99 then', 'drive_prohibido no mira la distancia máxima'],
  [MIG, "x.business_id = b.id and x.age_min > 0 order by x.id limit 1;", "x.business_id = b.id and x.age_min > 0 and not flag_en_ciudad('reparto.drive_alcohol', b.city_id) order by x.id limit 1;", 'no depende de un interruptor'],
  [MIG, '  p := drive_prohibido_op(new.operation_id);\n  if p is not null then', '  p := drive_prohibido_op(new.operation_id);\n  if false then', 'la base no deja crear la entrega de un pedido prohibido'],
  [MIG, 'select tolatino_privilegios();', 'drop trigger if exists drive_deliveries_prohibidos on drive_deliveries;\nselect tolatino_privilegios();', 'falta el disparador drive_deliveries_prohibidos'],
  [MIG, 'select tolatino_privilegios();', 'drop trigger if exists business_drive_rules_categoria on business_drive_rules;\nselect tolatino_privilegios();', 'falta el disparador business_drive_rules_categoria'],
  [MIG, "  if new.drive_mode <> 'off' and not drive_categoria_ok(new.business_id) then", "  if new.drive_mode = 'always' and not drive_categoria_ok(new.business_id) then", 'fuera de la lista de su ciudad no se enciende'],
  [MIG, 'vmax := coalesce(p_pedido_max, l.pedido_max);', 'vmax := l.pedido_max;', 'los límites congelados del pedido'],
  [OP, 'select * into sp from operation_drive_splits where operation_id = o.id;', 'sp := null;', 'se mide con los límites congelados de su reparto'],
  [OP, "q.ids, vmax, mmax),", "q.ids),", 'se mide con los límites congelados de su reparto'],
  [MIG, '    new.categories := coalesce(new.categories, v.categorias);', "    new.categories := coalesce(new.categories, '{NEG-FOOD,NEG-MERC}');", 'hereda las vigentes de su ciudad'],
  [MIG, 'alter table drive_city_rules add column if not exists categories text[];', "alter table drive_city_rules add column if not exists categories text[] default '{NEG-FOOD,NEG-MERC}';", 'hereda las vigentes de su ciudad'],
  [MIG, 'where r.city_id = p_city and r.categories is not null order by r.id desc limit 1;', 'where r.city_id = p_city order by r.id desc limit 1;', 'hereda las vigentes de su ciudad'],
  // (2) las clases
  [CL, '"tarjetas_regalo", "animales"] as const;', '"tarjetas_regalo"] as const;', 'CLASES_RESTRINGIDAS'],
  // (3) el despacho
  [DD, '  if (!pr.ok && pr.prohibido && ', '  if (false && !pr.ok && pr.prohibido && ', null, 'cotizarYAceptar: pregunta a driveSePuede'],
  [DD, '  const pr = await driveSePuede(db(), opId, { alCotizar: true });\n', '  const pr = { ok: true } as never as Puede & { ok: false };\n', 'cotizarYAceptar: pregunta a driveSePuede'],
  [DD, '    const ok = await driveSePuede(c, opId);\n    if (!ok.ok) return { no: ok.motivo, msg: ok.msg };\n', '    const ok = { ok: true } as Puede;\n', 'mandarDrive: driveSePuede'],
  [DD, '  if (r.p) return noPuede(r.p.motivo, r.p);\n  if (r.pay !== "app")', '  if (r.pay !== "app")', 'driveSePuede pregunta a la base'],
  [DD, 'export async function soloPickupDrive(', 'export async function atajoDrive(p: PedidoDrive) { return cotizarDrive(p); }\nexport async function soloPickupDrive(', 'atajoDrive llama a DoorDash'],
  [null, 'apps/web/lib/drive-atajo.ts', 'import { cotizarDrive } from "./drive-proveedor";\nexport const atajo = (p: never) => cotizarDrive(p);\n', 'solo el despacho (lib/drive-despacho.ts) cotiza'],
  // (4) el checkout
  [PE, '        if (!pd.ok) R0 = null;\n', '', 'crearPedido: driveSePuede con el carrito'],
  [ME, '        if (sp) { await c.query("rollback"); return no(sp.es, sp.en); }\n', '', 'crearPedidoMercado: driveSePuede con el carrito'],
  [DD, "(drive_regla_negocio(b.id)).drive_mode = 'always' and ", '', 'soloPickupDrive: «solo para recoger» solo cuando el negocio no tiene ninguna forma propia'],
  [DD, "coalesce(s.who, 'team') = 'team'\n", "true\n", 'soloPickupDrive: «solo para recoger» solo cuando el negocio no tiene ninguna forma propia'],
  ['apps/web/app/panel/acciones-menu.ts', '    const rest = restLlega === undefined ? (prev?.restricted ?? null) : restLlega;', '    const rest = restLlega ?? null;', 'conserva su marca'],
  // 9dd-10 · La herencia de listas, probada de verdad (dlv9dd4): la versión sin listas, que las herede tal cual y que Tiendas siga permitida.
  ['pruebas/e2e/dlv9dd4.cjs', "insert into drive_city_rules (city_id, customer_min_cents, business_cap_max_cents, order_min_cents, order_max_cents, max_miles, team_wait_min, created_by, reason)\n      select city_id,", "insert into drive_city_rules_x (city_id, customer_min_cents, business_cap_max_cents, order_min_cents, order_max_cents, max_miles, team_wait_min, created_by, reason)\n      select city_id,", 'dlv9dd4 prueba el COMPORTAMIENTO de la herencia'],
  ['pruebas/e2e/dlv9dd4.cjs', 'JSON.stringify(sinListas.categories) === JSON.stringify(C1.categorias) &&', 'sinListas.categories != null &&', 'dlv9dd4 prueba el COMPORTAMIENTO de la herencia'],
  ['pruebas/e2e/dlv9dd4.cjs', "CH.categorias.includes('NEG-TIENDA') && (await q1(`select drive_categoria_ok($1) as a`, [NT.id])).a === true &&", "(await q1(`select drive_categoria_ok($1) as a`, [NT.id])).a === true &&", 'dlv9dd4 prueba el COMPORTAMIENTO de la herencia'],
  [DC, 'const pd = await DD.driveSePuede(q as never, car)', 'const pd = { ok: true } as never as Awaited<ReturnType<typeof DD.driveSePuede>>; void car', 'ofertaDriveCliente'],
].map((x) => (x.length === 5 ? [x[0], x[1], x[2], x[4]] : x));
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
for (const [f, a, b, msg] of casos) {
  if (f === null) { // un archivo nuevo de la app: se crea, se corre el guardián y se quita
    const ruta = path.join(R, a);
    if (fs.existsSync(ruta)) { total++; console.log(`  ✗ ${a} ya existe`); continue; }
    fs.writeFileSync(ruta, b);
    let lineas; try { lineas = correr(); } finally { fs.rmSync(ruta, { force: true }); }
    const l = lineas.find((x) => x.includes(msg) && x.includes(a));
    caso(!!l, `${G} al revés (un archivo nuevo: ${path.basename(a)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
    continue;
  }
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
