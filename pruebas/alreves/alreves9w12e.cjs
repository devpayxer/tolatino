// Prueba al revés del encargo 9w-12e (5 dic; cierre de 9w-12). Solo textos (sin base): cada caso siembra el defecto y su guardián lo caza ([guardián] en
// la salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios.
//   · retencionDelViaje (LAUNCH «Retención de lo de Envíos y Mandao»; plan §9w-12 «retención de las delivery_quotes atadas a un tramo»): el mapa sin el
//     lugar vacío o sin terminar el «cada semana»; shipment_parties_antes que no espera o deja cambiar más; tramo_necesita_direccion sin un estado en
//     curso o sin el programado y cotizado; tramo_puntos_vaciar sin mirar que el lugar ya se vació o tocando más; el trigger que la llama sin su
//     condición; las ramas de delivery_legs_antes y delivery_quotes_antes que dejan más; delivery_legs_puntos que deja un tramo en curso sin puntos; la
//     marca puesta fuera de su función. Desde la 0493 (decisión CS): la otra persona de un Mandao se vacía por el envío de quien pidió y la de un Envío de
//     negocio no; de quién es el envío lo pone la base y no se edita; la otra persona nace con teléfono y sin cuenta.
//   · tramoConEstadoValido y tarifaSoloInsercion: un update de delivery_legs o de delivery_quotes en otra función de la migración nueva sigue cayendo.
//   · pruebaConfirmaSoloEnSuBase (LAUNCH, revisión de Fable a 9w-7b): la batería de El Compa o la carga que vuelven a leer process.env.DATABASE_URL; la
//     prueba que se guarda y sube fotos sin sacarlas del almacén antes de cerrar().
//   · mandaoDeCuentaEnBorrado (revisión por otro modelo, regla 14): el despacho que abre lo programado de una cuenta en borrado, el «cada semana» que
//     pide, lo de fuera de sesión que retiene, el barrido que no cancela (o cancela de más) y pedir programado con el borrado pedido.
//   · filaDeLista (LAUNCH «beta8f INESTABLE en 47431801342»): PanelBloques sin role=list/listitem, fila() por <div>, beta8f u otra prueba con la fila
//     por `locator('div', { has }).filter({ has })` (el div más hondo puede ser la lista entera), el trinquete que no baja.
// Lo que pasa en la base (la purga real, lo que espera, lo que niega) está de punta a punta en pruebas/e2e/ret9w12e.cjs.
// Uso: node pruebas/alreves/alreves9w12e.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const M = 'packages/db/migrations/0286_retencion_envios_mandao.sql', N = 'packages/db/migrations/0493_otra_persona_envio_purga.sql', MAPA = 'packages/db/mapa-de-datos.json', LE = 'apps/web/lib/reparto-envios.ts';
const BAT = 'scripts/compa/bateria/servidor.mjs', CARGA = 'scripts/carga/lib/comun.mjs', SUBIR = 'scripts/ci/subir.mjs', DLV = 'pruebas/e2e/dlv9w7.cjs';
const ANCLA = 'import { ENTORNO } from "./entorno";';
const extra = (q) => `${ANCLA}\nexport const sembrado = () => \`${q}\`;`;
// dlv9w7: sacar las fotos DESPUÉS de cerrar() (cuando sus filas de media ya no están).
const DLV_ANTES = "        const q = await quitarFotosDe(sql, [X.pide, X.uIndep, X.uFijo, X.uOtroRep]);\n        console.log(`  ✓ las fotos de la prueba salieron del almacén: ${q.fotos} foto(s), ${q.archivos} archivo(s) con sus variantes`);\n      } catch (e) { console.error('✗ sacar del almacén las fotos de la prueba:', e.message); process.exitCode = 1; }\n      const r = await X.cerrar().catch((e) => { console.error('✗', e.message); process.exitCode = 1; return null; });\n";
const DLV_DESPUES = "        console.log('  (las fotos, después)');\n      } catch (e) { console.error('✗ sacar del almacén las fotos de la prueba:', e.message); process.exitCode = 1; }\n      const r = await X.cerrar().catch((e) => { console.error('✗', e.message); process.exitCode = 1; return null; });\n      await quitarFotosDe(sql, [X.pide, X.uIndep, X.uFijo, X.uOtroRep]);\n";
const casos = [
  // ── retencionDelViaje ──
  ['retencionDelViaje', 'el mapa deja el punto del lugar de quien pidió', MAPA, '"instructions": "null", "geo": "null", "address_by": "null" } } ] },', '"instructions": "null", "address_by": "null" } } ] },', true],
  ['retencionDelViaje', 'el mapa no termina el «cada semana»', MAPA, '"exporta": "mandao_cada_semana", "fusion": "no", "set": { "status": "\'ended\'" } }', '"exporta": "mandao_cada_semana", "fusion": "no" }', true],
  ['retencionDelViaje', 'la purga vacía el lugar aunque el envío lo necesite', N, '    if tramo_necesita_direccion(old.operation_id) then return null; end if;\n', '', true],
  ['retencionDelViaje', 'la purga deja cambiar de quién es la fila', N, "if (to_jsonb(new) - 'name' - 'phone_enc' - 'phone_hash' - 'phone_last2' - 'street' - 'apt' - 'zip' - 'instructions' - 'geo' - 'address_by') <>", "if (to_jsonb(new) - 'name' - 'phone_enc' - 'phone_hash' - 'phone_last2' - 'street' - 'apt' - 'zip' - 'instructions' - 'geo' - 'address_by' - 'user_id') <>", true],
  ['retencionDelViaje', 'la purga deja el teléfono de la otra persona', N, ' or new.phone_enc is not null or new.phone_hash is not null or new.phone_last2 is not null then', ' then', true],
  ['retencionDelViaje', 'la purga vacía la otra persona de un Envío de negocio', N, "    if old.role <> 'requester' and old.de_quien is distinct from 'persona' then raise exception 'shipment_parties: la otra persona de un Envío de negocio es del negocio'; end if;\n", '', true],
  ['retencionDelViaje', 'la purga vuelve a ser solo de quien pidió', N, "if tg_op = 'UPDATE' and current_setting('tl.purga', true) = 'si' then\n    if (to_jsonb(new) - 'name'", "if tg_op = 'UPDATE' and current_setting('tl.purga', true) = 'si' and old.role = 'requester' then\n    if (to_jsonb(new) - 'name'", true],
  ['retencionDelViaje', 'la base ya no pone de quién es el envío', N, "    new.de_quien := case when s.business_id is null then 'persona' else 'negocio' end;\n", '', true],
  ['retencionDelViaje', 'de quién es el envío se puede editar', N, "if (to_jsonb(new) - 'street' - 'apt' - 'zip' - 'instructions' - 'geo' - 'address_by' - 'address_at') <>", "if (to_jsonb(new) - 'street' - 'apt' - 'zip' - 'instructions' - 'geo' - 'address_by' - 'address_at' - 'de_quien') <>", true],
  ['retencionDelViaje', 'la otra persona puede nacer sin teléfono', N, "    if new.role <> 'requester' and new.phone_enc is null then raise exception 'shipment_parties: la otra persona va con su teléfono'; end if;\n", '', true],
  ['retencionDelViaje', 'la otra persona puede nacer con cuenta', N, "    if new.role <> 'requester' and new.user_id is not null then raise exception 'shipment_parties: la otra persona va sin cuenta'; end if;\n", '', true],
  ['retencionDelViaje', 'el mapa vacía también la otra persona de un Envío de negocio', MAPA, `"si": "role in ('counterpart', 'origin') and de_quien in ('persona')"`, `"si": "role in ('counterpart', 'origin')"`, true],
  ['purgaPorPadre', 'el mapa vacía también la otra persona de un Envío de negocio', MAPA, `"si": "role in ('counterpart', 'origin') and de_quien in ('persona')"`, `"si": "role in ('counterpart', 'origin')"`, true],
  ['retencionDelViaje', 'el mapa deja el teléfono de la otra persona', MAPA, `"set": { "name": "'Cuenta borrada'", "phone_enc": "null", "phone_hash": "null", "phone_last2": "null", "street"`, `"set": { "name": "'Cuenta borrada'", "phone_hash": "null", "phone_last2": "null", "street"`, true],
  ['purgaPorPadre', 'el mapa deja el nombre de la otra persona', MAPA, `"set": { "name": "'Cuenta borrada'", "phone_enc": "null", "phone_hash": "null", "phone_last2": "null", "street"`, `"set": { "phone_enc": "null", "phone_hash": "null", "phone_last2": "null", "street"`, true],
  ['retencionDelViaje', 'la purga del lugar deja otro nombre', N, "       or new.name is distinct from 'Cuenta borrada' or new.street is not null", "       or new.street is not null", true],
  ['retencionDelViaje', 'un tramo recogido ya no necesita la dirección', 'packages/db/migrations/0556_lo_vivo_con_tope.sql', "'accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning')", "'accepted', 'at_pickup', 'at_dropoff', 'returning')", true],
  ['retencionDelViaje', 'el programado y cotizado ya no necesita la dirección', 'packages/db/migrations/0556_lo_vivo_con_tope.sql', "                        or (l.status = 'scheduled' and l.seq = 1 and l.quote_id is not null)))", ')', true],
  ['retencionDelViaje', 'tramo_puntos_vaciar sin mirar que el lugar ya se vació', N, "where id = p_party and geo is null and phone_enc is null;", "where id = p_party;", true],
  ['retencionDelViaje', 'tramo_puntos_vaciar con la otra persona que todavía no puso su dirección', N, "where id = p_party and geo is null and phone_enc is null;", "where id = p_party and geo is null;", true],
  ['retencionDelViaje', 'tramo_puntos_vaciar cambia también el estado del tramo', N, "  with u as (update delivery_legs l set pickup = null, dropoff = null\n", "  with u as (update delivery_legs l set pickup = null, dropoff = null, status = 'cancelled'\n", true],
  ['retencionDelViaje', 'tramo_puntos_vaciar sin su marca', N, "  perform set_config('tl.tramo_puntos_purga', '1', true);\n", '', true],
  ['retencionDelViaje', 'el trigger que la llama sin su condición', N, "  when (old.geo is not null and new.geo is null) execute function shipment_parties_purga();", '  execute function shipment_parties_purga();', true],
  ['retencionDelViaje', 'el tramo pierde sus puntos aunque el envío los necesite', N, "       and not tramo_necesita_direccion(old.operation_id)\n       and exists (select 1 from shipment_parties p where p.id in (old.pickup_party_id, old.dropoff_party_id)", "       and exists (select 1 from shipment_parties p where p.id in (old.pickup_party_id, old.dropoff_party_id)", true],
  ['retencionDelViaje', 'con la marca, el tramo deja cambiar más que los puntos', N, "       and (to_jsonb(new) - 'pickup' - 'dropoff') = (to_jsonb(old) - 'pickup' - 'dropoff')\n", '', true],
  ['retencionDelViaje', 'la cotización atada se vacía sin la marca de tramo_puntos_vaciar', N, "  if tg_op = 'UPDATE' and current_setting('tl.tramo_puntos_purga', true) = '1' and old.leg_id is not null", "  if tg_op = 'UPDATE' and old.leg_id is not null", true],
  ['retencionDelViaje', 'la cotización atada se vacía con el lugar entero', N, "                  where l.id = old.leg_id and p.geo is null and p.phone_enc is null and not tramo_necesita_direccion", "                  where l.id = old.leg_id and not tramo_necesita_direccion", true],
  ['retencionDelViaje', 'el tramo se vacía con la otra persona que todavía no puso su dirección', N, "where p.id in (old.pickup_party_id, old.dropoff_party_id) and p.geo is null and p.phone_enc is null) then", "where p.id in (old.pickup_party_id, old.dropoff_party_id) and p.geo is null) then", true],
  ['retencionDelViaje', 'delivery_legs_puntos deja un tramo en curso sin puntos', M, "  or (status in ('delivered', 'returned', 'no_driver') and pickup is null and dropoff is null)) not valid;", "  or (pickup is null and dropoff is null)) not valid;", true],
  ['retencionDelViaje', 'otro archivo pone la marca de la retención', LE, ANCLA, extra("select set_config('tl.tramo_puntos_purga', '1', true)"), true],
  ['retencionDelViaje', 'control: un comentario en la migración nombra la marca', M, 'commit;', "-- tl.tramo_puntos_purga: solo tramo_puntos_vaciar la pone\ncommit;", false],
  ['retencionDelViaje', 'control: un comentario en la 0493 nombra de quién es el envío', N, 'commit;', "-- de_quien: la pone la base al insertar\ncommit;", false],
  ['retencionDelViaje', 'control: otro archivo solo lee la marca', LE, ANCLA, extra("select current_setting('tl.tramo_puntos_purga', true) = '1'"), false],
  // ── tramoConEstadoValido y tarifaSoloInsercion: la excepción es SOLO tramo_puntos_vaciar ──
  ['tramoConEstadoValido', 'otra función de la migración cambia los tramos', M, 'commit;', "create or replace function tramo_otra(p bigint) returns void language sql as $$ update delivery_legs set pickup = null where id = p $$;\ncommit;", true],
  ['tramoConEstadoValido', 'otra función de la 0493 cambia los tramos', N, 'select tolatino_privilegios();\ncommit;', "create or replace function tramo_otra(p bigint) returns void language sql as $$ update delivery_legs set pickup = null where id = p $$;\nselect tolatino_privilegios();\ncommit;", true],
  ['tarifaSoloInsercion', 'otra función de la 0493 cambia las cotizaciones', N, 'select tolatino_privilegios();\ncommit;', "create or replace function cotizacion_otra(p bigint) returns void language sql as $$ update delivery_quotes set pickup = null where id = p $$;\nselect tolatino_privilegios();\ncommit;", true],
  ['tarifaSoloInsercion', 'otra función de la migración cambia las cotizaciones', M, 'commit;', "create or replace function cotizacion_otra(p bigint) returns void language sql as $$ update delivery_quotes set pickup = null where id = p $$;\ncommit;", true],
  // ── pruebaConfirmaSoloEnSuBase: también scripts/ ──
  ['pruebaConfirmaSoloEnSuBase', 'la batería de El Compa vuelve a la DATABASE_URL del proceso', BAT, '  _pg = new Pool({ connectionString: url, max: 2 });', '  _pg = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });', true],
  ['pruebaConfirmaSoloEnSuBase', 'la carga vuelve a la DATABASE_URL del proceso', CARGA, 'try { URL = BASE.urlDeLaBase(process.env, BASE.esWorktree(RAIZ)); }', 'try { URL = process.env.DATABASE_URL ?? ""; }', true],
  ['pruebaConfirmaSoloEnSuBase', 'una herramienta nueva de scripts/ lee la URL con corchetes', SUBIR, '/** 3 dic · La DATABASE_URL de un secretos.env', 'export const _sembrado = () => process.env["DATABASE_URL"];\n/** 3 dic · La DATABASE_URL de un secretos.env', true],
  ['pruebaConfirmaSoloEnSuBase', 'la prueba que se guarda sube fotos y no las saca del almacén', DLV, '        const q = await quitarFotosDe(sql, [X.pide, X.uIndep, X.uFijo, X.uOtroRep]);\n', '        const q = { fotos: 0, archivos: 0 };\n', true],
  ['pruebaConfirmaSoloEnSuBase', 'las saca DESPUÉS de cerrar() (sus filas ya no están: no saca nada)', DLV, DLV_ANTES, DLV_DESPUES, true],
  ['pruebaConfirmaSoloEnSuBase', 'control: las saca antes de cerrar() con la lista en otro orden', DLV, '[X.pide, X.uIndep, X.uFijo, X.uOtroRep]', '[X.uOtroRep, X.uFijo, X.uIndep, X.pide]', false],
  ['pruebaConfirmaSoloEnSuBase', 'control: una herramienta de scripts/ pone la URL (no la lee)', SUBIR, '/** 3 dic · La DATABASE_URL de un secretos.env', 'export const _sembrado = (u) => { process.env.DATABASE_URL = u; };\n/** 3 dic · La DATABASE_URL de un secretos.env', false],
];
// ── filaDeLista (LAUNCH «beta8f INESTABLE en 47431801342») ──
const BL = 'packages/ui/src/panel/Bloques.tsx', FI = 'pruebas/lib/fila.cjs', B8 = 'pruebas/e2e/beta8f.cjs';
const B8_VIEJO = "pa.locator('div', { has: pa.getByText(/^Marisol/) }).filter({ has: boton(pa, 'Ya está en la lista') }).last().getByRole('button', { name: 'Ya está en la lista' })";
casos.push(
  ['filaDeLista', 'la lista de PanelBloques sin role=list', BL, '<div role={b.items.length ? "list" : undefined} style={{ display: "grid"', '<div style={{ display: "grid"', true],
  ['filaDeLista', 'cada fila sin role=listitem', BL, '<div key={x.key ?? i} role="listitem" style=', '<div key={x.key ?? i} style=', true],
  ['filaDeLista', 'fila() vuelve a buscar un <div> cualquiera', FI, "const fila = (p, texto) => p.getByRole('listitem').filter({ has: p.getByText(texto) });", "const fila = (p, texto) => p.locator('div', { has: p.getByText(texto) }).last();", true],
  ['filaDeLista', 'beta8f vuelve a la fila por <div> (la causa del INESTABLE)', B8, "botonDeFila(pa, /^Marisol/, 'Ya está en la lista')", B8_VIEJO, true],
  ['filaDeLista', 'una prueba nueva busca la fila por <div>', 'pruebas/e2e/cat9n.cjs', "const ENT = require('../lib/entorno.cjs');", "const ENT = require('../lib/entorno.cjs');\nconst _f = (a) => a.locator('div', { has: a.getByText('X') }).filter({ has: a.getByText('Y') }).last();", true],
  ['filaDeLista', 'una prueba de la lista pasa a fila() y el trinquete no baja', 'pruebas/e2e/rsvadmin.cjs', "a.locator('div', { has: a.getByText('Reservaciones', { exact: true }) }).filter({ has: a.getByText('Pausar', { exact: true }) }).last()", "require('../lib/fila.cjs').fila(a, 'Reservaciones')", true],
  ['filaDeLista', 'control: beta8f busca a Marisol con otra expresión', B8, "botonDeFila(pa, /^Marisol/, 'Ya está en la lista')", "botonDeFila(pa, /^Marisol P/, 'Ya está en la lista')", false],
);

// ── mandaoDeCuentaEnBorrado (revisión de 9w-12e por otro modelo: el Mandao de una cuenta que se está borrando no sale ni se cobra) ──
const M87 = require('../lib/ultima-fn.cjs').archivoUltimaFn('despacho_programados'), MC = 'apps/web/lib/mandao-cliente.ts', MBR = 'apps/web/lib/mandao-barrido.ts', BRR = 'pruebas/e2e/brr9w12e.cjs';
const G87 = 'mandaoDeCuentaEnBorrado';
casos.push(
  [G87, 'el despacho abre lo programado de una cuenta en borrado', M87, "              and not (s.service = 'mandao' and exists (select 1 from users u where u.id = s.requested_by and u.delete_at is not null))\n", '', true],
  [G87, 'el despacho se salta también el Envío de un negocio', M87, "and not (s.service = 'mandao' and exists (", 'and not (exists (', true],
  [G87, 'el despacho solo mira la cuenta ya vencida', M87, 'u.id = s.requested_by and u.delete_at is not null))', 'u.id = s.requested_by and u.delete_at <= now()))', true],
  [G87, 'el «cada semana» pide con el borrado pedido', MC, '  if (t.borrando) {', '  if (false) {', true],
  [G87, 'la plantilla ya no lee el borrado de la base', MC, 'exists (select 1 from users u where u.id = r.user_id and u.delete_at is not null) as borrando,', 'false as borrando,', true],
  [G87, 'fuera de sesión se retiene de una cuenta en borrado', MC, '  if (o.fuera && m.borrando) {\n    const b = await cancelarSiBorra(m.op);', '  if (false) {\n    const b = await cancelarSiBorra(m.op);', true],
  [G87, 'fuera de sesión vuelve a cancelar a ciegas (cancelarPorSistema, sin candado)', MC, '    const b = await cancelarSiBorra(m.op);', '    await cancelarPorSistema(m.tramos, NOTA_BORRADO); const b = "cancelado";', true],
  [G87, 'el pago ya no lee el borrado de la base', MC, 'exists (select 1 from users u where u.id = s.requested_by and u.delete_at is not null) as borrando,', 'false as borrando,', true],
  [G87, 'cancelarPorBorrado cancela aunque la persona canceló el borrado', MC, 'if (!vivo || !L.length) return "sigue";', 'if (!L.length) return "sigue";', true],
  [G87, 'cancelarPorBorrado cancela un viaje que ya salió', MC, '    if (L.some((t) => t.s !== "scheduled" && t.s !== "waiting_counterpart" && t.s !== "cancelled")) return "salio";\n', '', true],
  [G87, 'cancelarPorBorrado mira sin el candado de los tramos', MC, 'order by seq for update`, [op])', 'order by seq`, [op])', true],
  [G87, 'cancelarPorBorrado cancela fuera de su transacción (moverTramo)', MC, "await c.query(`select (tramo_mover($1::bigint, 'cancelled', null, 'system', null, $2)).id`, [t.id, NOTA_BORRADO]);", 'await moverTramo({ userId: null, papel: "system" }, t.id, "cancelled", { nota: NOTA_BORRADO });', true],
  [G87, 'cancelarPorBorrado suelta lo retenido aunque no canceló', MC, '  if (!Array.isArray(r)) return r;\n', '', true],
  [G87, 'repetirCadaSemana hace nacer un «cada semana» con el borrado pedido', MC, '  if (UUIDRE.test(String(userId)) && (await cuentaEnBorrado(userId))) return NO_PROGRAMAR_BORRADO();\n', '', true],
  [G87, 'cobrarSemana avisa al cancelar por el borrado', MC, '  if (r.borrado) return false;\n', '', true],
  [G87, 'se acepta programar con el borrado pedido', MC, '  if ((p.cuando !== "asap" || p.direccion === "laPone") && (await cuentaEnBorrado(userId)))\n', '  if (false)\n', true],
  [G87, 'el barrido del Mandao no cancela lo de cuentas en borrado', MBR, '  await B.uno("deBorrado", () => cancelarDeCuentasEnBorrado());\n', '', true],
  [G87, 'el barrido espera a la ventana para cancelar lo programado (decisión DE, 5: se cancela al pedirlo)', MBR, "u.delete_at is not null\n        and ($2::uuid is null or u.id = $2)", "u.delete_at is not null\n        and s.window_start <= now() and ($2::uuid is null or u.id = $2)", true],
  [G87, 'pedir el borrado no cancela el Mandao programado', 'apps/web/lib/partes-cierre.ts', 'cancelarDeCuentasEnBorrado(f.persona!)', 'barrerMandao()', true],
  [G87, 'el barrido cancela también el Envío de un negocio', MBR, "where l.status = 'scheduled' and l.seq = 1 and s.service = 'mandao' and o.status = 'confirmed' and u.delete_at is not null", "where l.status = 'scheduled' and l.seq = 1 and o.status = 'confirmed' and u.delete_at is not null", true],
  [G87, 'la prueba ya no corre el barrido real', BRR, 'const nB = await MB.cancelarDeCuentasEnBorrado();', 'const nB = 1;', true],
  [G87, 'la prueba no corre el despacho de la base', BRR, 'select leg_id::text as l from despacho_programados()', "select null::text as l where false", true],
  [G87, 'control: un comentario en la migración', M87, 'commit;', '-- despacho_programados: la de 0280 con una condición más\ncommit;', false],
);

const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
console.log('\nCada guardián caza su defecto');
for (const [G, forma, f, a, b, debeCaer] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
