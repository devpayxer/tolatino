// Prueba al revés de alcoholVentaDecidida (9al-5 · plan alcohol.md §4, §5 y §9; BQ): LA decisión de venta de alcohol. Cada caso mete un defecto en la última
// definición de lo que cuida (0442, lib/pedir.ts, lib/mercado.ts, lib/alcohol-venta.ts): un motivo que deja de preguntar a su fuente, los motivos fuera de
// orden, un parámetro que lo salte, el candado o las banderas abiertas por una migración, un disparador que ya no exige, la app que retiene sin preguntar
// o filtra 21+ sin alcohol_vendible. El guardián tiene que fallar con SU mensaje (y solo con ese); después se restaura y vuelve a quedar limpio.
// De punta a punta: pruebas/e2e/alc9al5edad.cjs, alc9al5horas.cjs y alc9al5direccion.cjs.
// Corre el guardián integrado (node guardianes/run.mjs --solo alcoholVentaDecidida) si ya está en run.mjs; si no, el fragmento
// (guardianes/fragmentos/alcohol-venta.mjs), que imprime con el mismo formato.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ, G = 'alcoholVentaDecidida';
const PV = archivoUltimaFn('alcohol_puede_vender'), VEN = archivoUltimaFn('alcohol_vendible'), CAN = archivoUltimaFn('alcohol_candado_produccion');
const ABO = archivoUltimaFn('platform_config_alcohol_abogado'), EDA = archivoUltimaFn('operations_alcohol_edad'), QL = archivoUltimaFn('alcohol_quien_lleva');
const M442 = 'packages/db/migrations/0442_alcohol_venta.sql';
const P = 'apps/web/lib/pedir.ts', MER = 'apps/web/lib/mercado.ts', AV = 'apps/web/lib/alcohol-venta.ts';
const integrado = new RegExp(`\\n  ${G}\\(\\) \\{`).test(fs.readFileSync(path.join(R, 'guardianes/run.mjs'), 'utf8'));
const ORDEN = integrado ? `node guardianes/run.mjs --solo ${G}` : 'node guardianes/fragmentos/alcohol-venta.mjs';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
// [archivo, texto que se cambia (aparece UNA vez), por qué, mensaje que tiene que salir]
const casos = [
  // Los 12 motivos, cada uno sin su fuente.
  [PV, '  if alcohol_candado_produccion() then\n', '  if false and alcohol_candado_produccion() then\n', 'saltar el candado de producción', 'lo primero con alcohol es el candado de producción'],
  [PV, "  if b.id is null or not flag_en_ciudad('alcohol.venta', b.city_id) then\n", '  if b.id is null then\n', 'vender con la bandera apagada', 'apagado: la bandera alcohol.venta'],
  [PV, '  if lic is not null and prog is not null and alcohol_licencia_vigente(b.id, prog) is distinct from lic then lic := null; end if;\n', '', 'programado con la licencia vencida a esa hora', 'licencia: también a la hora del pedido programado'],
  [PV, " or not coalesce(nr.vende, false) then\n", ' then\n', 'vender sin que el negocio lo encienda', 'negocio: que el negocio la haya encendido'],
  [PV, '   where a.q < 1 or not alcohol_articulo_ok(a.item, b.id, r.id, al.permiso_vino, al.permiso_rtd);\n', '   where a.q < 1;\n', 'vender un artículo que no cumple', 'articulo: alcohol_articulo_ok por línea'],
  [PV, '    if x.total > alcohol_limite_ml(r.id, x.clase, al.permiso_vino, al.permiso_rtd) then\n', '    if false then\n', 'pasar el límite por pedido', 'limite: alcohol_limite_ml por clase'],
  [PV, '  if not alcohol_en_horas(r.id, al.permiso_domingo, ahora, b.tz) then\n', '  if false then\n', 'vender fuera de horas', 'hora: alcohol_en_horas ahora'],
  [PV, "  if r.solo_tarjeta and p_pago is distinct from 'tarjeta' then\n", '  if false then\n', 'pagar en efectivo con solo tarjeta', 'pago: solo con tarjeta'],
  [PV, '  if p_user is null or not edad_21_vigente(p_user) then\n', '  if p_user is null then\n', 'vender sin 21+', 'edad: edad_21_vigente de la persona'],
  [PV, "    if not nr.entrega_equipo or not flag_en_ciudad('alcohol.entrega', b.city_id) or alcohol_quien_lleva(b.id, clases) is null then\n", '    if not nr.entrega_equipo then\n', 'a domicilio sin bandera ni quién lo lleve', 'modo: a domicilio con el equipo'],
  [PV, '                      else alcohol_direccion_prohibida(d.geo, d.zip, d.state, d.geo_quality) end;\n', '                      else null end;\n', 'entregar en una zona sin entrega', 'direccion: alcohol_direccion_prohibida'],
  [PV, '  if r.un_pedido_activo and exists (select 1 from operations o where o.user_id = p_user and', '  if r.un_pedido_activo and exists (select 1 from operations o where o.user_id = o.user_id and', 'el pedido activo de cualquiera', 'activo: un pedido con alcohol a la vez'],
  // El orden y la firma.
  [PV, '  -- 1 · produccion\n', "  -- 1 · produccion\n  if p_excluir = -1 then return jsonb_build_object('ok', false, 'motivo', 'activo'); end if;\n", 'un motivo antes de su turno', 'el motivo «activo» salió de su orden'],
  [PV, 'p_cuando timestamptz, p_excluir bigint)\n  returns jsonb', 'p_cuando timestamptz, p_excluir bigint, p_saltar boolean default false)\n  returns jsonb', 'un parámetro para saltar', 'cambió de firma'],
  // El candado, la llave y las banderas.
  [CAN, "c.key = 'alcohol.abogado_ok')\n$$", "c.key like 'alcohol.%')\n$$", 'cualquier llave abre el candado', 'alcohol_candado_produccion: cerrado fuera del sandbox'],
  [ABO, "'platform_config'::regclass), 'member') then\n", "'platform_config'::regclass), 'usage') then\n", 'la app escribe la llave', 'la llave alcohol.abogado_ok solo la escribe el dueño'],
  [M442, 'select tolatino_privilegios();\n', "insert into platform_config (key, value) values ('alcohol.abogado_ok', 'true');\nselect tolatino_privilegios();\n", 'una migración abre el candado', 'una migración pone alcohol.abogado_ok'],
  [M442, 'select tolatino_privilegios();\n', "update feature_flags set enabled = true where key = 'alcohol.venta';\nselect tolatino_privilegios();\n", 'una migración enciende la venta', 'una migración enciende alcohol.venta'],
  // El catálogo y la base.
  [VEN, "  if not flag_en_ciudad('alcohol.venta', it.city_id) then return false; end if;\n", '', 'el catálogo sin la bandera', 'alcohol_vendible no revisa la bandera'],
  [EDA, '  if new.user_id is null or not edad_21_vigente(new.user_id) then\n', '  if new.user_id is null then\n', 'la operación con alcohol sin 21+', 'operations_alcohol_edad no exige 21+'],
  [M442, 'operation_lines_alcohol_venta after insert on operation_lines deferrable initially deferred', 'operation_lines_alcohol_venta after insert on operation_lines deferrable initially immediate', 'cambiar el disparador de la decisión', 'falta el disparador operation_lines_alcohol_venta'],
  [QL, " and d.kind = 'fixed'", '', 'contar un independiente', 'alcohol_quien_lleva solo cuenta repartidores fijos'],
  // La app: comida.
  [P, '    if (!AL.ok) { await c.query("rollback"); return no(AL.msg.es,', '    if (AL.ok === null) { await c.query("rollback"); return no(AL.msg.es,', 'seguir aunque diga que no', 'crearPedido: si la decisión dice que no'],
  [P, 'numero: num, alcohol: conAlcohol, regla:', 'numero: num, regla:', 'retener sin el vendedor', 'crearPedido pasa alcohol a retenerPedido'],
  [P, 'insert into operations (alcohol, alcohol_license_id,', 'insert into operations (alcohol_license_id,', 'el alcohol fuera del INSERT', 'crearPedido pone alcohol en el INSERT'],
  [P, 'nosell: !i.sell || i.tienda || (i.edad > 0 && !i.alc_ok),', 'nosell: !i.sell,', 'el menú deja pedir 21+ y lo de la tienda', 'el menú (menuPublico y crearPedido)'],
  [P, '    if (conAlcohol && modo === "delivery"', '    if (false && modo === "delivery"', 'alcohol en la puerta', 'no se deja en la puerta'],
  // La app: mercado.
  [MER, '    const AL = await decidirAlcohol(c, {', '    const AL = await (async (..._: unknown[]) => ({ ok: true as const, alcohol: false as const }))(c, {', 'el mercado retiene sin preguntar', 'crearPedidoMercado pregunta decidirAlcohol'],
  [MER, 'tipo: "merc", alcohol: conAlcohol, regla:', 'tipo: "merc", regla:', 'el mercado retiene sin el vendedor', 'crearPedidoMercado pasa alcohol a retenerPedido'],
  [MER, '(i.age_min = 0 or alcohol_vendible(i.id)) and i.status = \'live\' and not ${AGOTADO_SQL("i", "$2")}', '(i.age_min = 0 or true) and i.status = \'live\' and not ${AGOTADO_SQL("i", "$2")}', 'opciones del mercado con 21+', 'los dos filtros del mercado'],
  [MER, '(i.age_min = 0 or alcohol_vendible(i.id)) and i.status = \'live\' and not ${AGOTADO_SQL("i", "$3")}', '(i.age_min = 0 or true) and i.status = \'live\' and not ${AGOTADO_SQL("i", "$3")}', 'pedir en el mercado con 21+', 'los dos filtros del mercado'],
  [MER, '(alcohol_vendible(id) and exists (select 1 from operations x', '(exists (select 1 from operations x', 'sustituto de 21+ sin licencia', 'un sustituto de 21+ solo si es alcohol vendible'],
  [MER, '      ...(aNombreDe ? { aNombreDe } : {}) });\n', '      });\n', 'el extra por peso a otro vendedor', 'el extra por peso se retiene a nombre del mismo vendedor'],
  // La edad y la falla cerrada.
  [AV, 'if (typeof fecha !== "string" || !FECHA.test(fecha)) return', 'if (typeof fecha !== "string") return', 'adivinar la fecha', 'solo como AAAA-MM-DD'],
  [AV, 'esMotivoAlcohol(x.motivo) ? x.motivo : "produccion";', 'esMotivoAlcohol(x.motivo) ? x.motivo : "edad";', 'lo que no se entiende pide la edad', 'lo que no se entiende de la base no vende'],
];
const correr = () => {
  try { execSync(ORDEN, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
console.log(`al revés de ${G} con: ${ORDEN}`);
const limpio0 = correr();
if (limpio0.length) { console.log(`  ✗ el guardián ya falla ANTES de meter defectos: ${limpio0[0].trim().slice(0, 200)}`); process.exit(1); }
for (const [f, a, b, que, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  const veces = orig.split(a).length - 1;
  if (veces !== 1) { total++; console.log(`  ✗ «${que}»: el texto a cambiar aparece ${veces} veces en ${f} (tiene que ser una): ${a.trim().slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  const otros = lineas.filter((x) => !x.includes(msg));
  // Rojo por SU motivo (y solo por ese) y verde al deshacer.
  const despues = correr();
  caso(!!l && !otros.length && !despues.length, `${G} al revés (${path.basename(f)}: «${que}»)`,
    !l ? (lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló')
      : otros.length ? 'además falló por otro motivo: ' + otros[0].trim().slice(0, 160)
        : despues.length ? 'al deshacer sigue rojo: ' + despues[0].trim().slice(0, 160) : l.trim().slice(0, 200));
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
