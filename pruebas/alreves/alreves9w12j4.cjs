// Prueba al revés del encargo 9w-12j4 (5 dic; lo bajo que dejaron las revisiones 9w-12i1 y 9w-12i4): la lista completa de viajes por cursor (viajesPaginaPorCursor),
// soltar lo retenido con el candado del tramo (soltarConCandadoDeTramo), el aviso al negocio cuando el equipo cancela su Envío (cancelarAvisaAlNegocio), el intento
// de contacto que cuenta solo la llamada marcada y a quien recibe (intentoSoloSiSeMarco), el «Llegué» rechazado por distancia que no se pierde
// (llegueRechazadoNoSePierde), la nota de «Nadie en el origen» que se agrega a la incidencia abierta (nadieOrigenGuardaSuNota), Pagos y costos por índice
// (corridasPorIndice); y los guardianes de herramientas que cerró este encargo: pruebaConfirmaSoloEnSuBase ya ve los parámetros ({…}) y
// sinRetornoTrasEscribir cuenta el nextval (reponerEn). Solo textos (sin base): cada caso siembra el defecto de una clase cazada y su guardián lo caza
// ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios. El A11 de alrevesLibro (que dejaba una
// semana 2099) se comprueba en esa suite; lo que pasa de punta a punta, en pruebas/e2e/rep9w12j4.cjs.
// Uso: node pruebas/alreves/alreves9w12j4.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const GA = 'apps/web/lib/repartidor-ganancias.ts', AC = 'apps/web/app/repartidor/acciones.ts', RP = 'apps/web/app/repartidor/Repartidor.tsx', CB = 'apps/web/app/repartidor/cuenta-bloques.ts';
const TB = 'apps/web/app/repartidor/turno-bloques.ts', LO = 'apps/web/app/repartidor/sin-conexion/local.ts', TR = 'apps/web/lib/repartidor-tramo.ts';
const O = 'apps/web/lib/repartidor-ofertas.ts', V = 'apps/web/lib/reparto-admin-vivo.ts', AR = 'apps/web/lib/admin-reparto-9w.ts', AY = 'apps/web/lib/ayuda.ts';
const MIG = 'packages/db/migrations/0296_cierre_reparto_12j4.sql';
const TI = archivoUltimaFn('tramo_intentos'), NO = archivoUltimaFn('tramo_nadie_origen'), DI = archivoUltimaFn('delivery_incidents_antes');
const H1 = 'pruebas/alreves/alreves9w12h1.cjs';
const ANCLA = 'let bien = 0, total = 0;\n';
const FN = "create or replace function tramo_mover(a int) returns int language sql as $$ select 1 $$";
const VIEJO = "'open' do update\n    set note = delivery_incidents.note || jsonb_build_object('es', coalesce(delivery_incidents.note->>'es' || E'\\n', '') || (excluded.note->>'es'), 'en', coalesce(delivery_incidents.note->>'en' || E'\\n', '') || (excluded.note->>'en'))\n  returning id into inc;";
const BLOQUE_VER_MAS = '  if (a.hayMas) B.push({ type: "acts", items: [{ l: a.pend ? E2("Cargando…", "Loading…") : E2("Ver más", "See more"), v: "secondary", off: a.pend, onClick: a.verMas }] });\n';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer, (segundo texto, su cambio)]
  // (1) La lista completa de viajes, por cursor.
  ['viajesPaginaPorCursor', 'la página sin el orden estable (cuándo, id)', GA, 'order by coalesce(l.returned_at, l.delivered_at) desc, l.id desc limit $4', 'order by l.id desc limit $4', true],
  ['viajesPaginaPorCursor', 'la página sin la fila de más (nunca sabe si hay otra)', GA, '[userId, c?.[0] ?? null, c?.[1] ?? null, n + 1]', '[userId, c?.[0] ?? null, c?.[1] ?? null, n]', true],
  ['viajesPaginaPorCursor', 'la página con otra ventana que el conteo (400 días)', GA, "interval '90 days'\n        and ($2::timestamptz is null", "interval '400 days'\n        and ($2::timestamptz is null", true],
  ['viajesPaginaPorCursor', 'el cursor solo por la hora (los empates se repiten o se pierden)', GA, '(coalesce(l.returned_at, l.delivered_at), l.id) < ($2::timestamptz, $3::bigint)', '(coalesce(l.returned_at, l.delivered_at)) < ($2::timestamptz)', true],
  ['viajesPaginaPorCursor', 'repViajes sin la sesión (pide los de quien sea)', AC, 'return u ? viajesPagina(u.id, typeof cursor === "string" ? cursor : null, 30) : null;', 'return viajesPagina(String(cursor ?? ""), null, 30);', true],
  ['viajesPaginaPorCursor', 'la pantalla pide siempre la primera página', RP, 'repViajes(viaSig)', 'repViajes(null)', true],
  ['viajesPaginaPorCursor', 'la lista de Viajes sin «Ver más»', CB, BLOQUE_VER_MAS, '', true],
  ['viajesPaginaPorCursor', '«VIAJES · N» no enlaza a la lista completa', CB, '...(g.viajesTotal > g.viajes.length ? { link: E2("Ver todos", "See all"), onLink: a.verViajes } : {}), ', '', true],
  ['viajesPaginaPorCursor', 'control: otro tope por omisión de la página', GA, 'cursor: string | null, tope = 30): Promise<{ filas: ViajeG[]; siguiente', 'cursor: string | null, tope = 25): Promise<{ filas: ViajeG[]; siguiente', false],
  // (2) Soltar lo retenido con el candado del tramo.
  ['soltarConCandadoDeTramo', 'el candado por el pool (otra conexión: no se suelta el que se tomó)', O, '    const c = await db().connect();\n    let tomado', '    const c = db();\n    let tomado', true],
  ['soltarConCandadoDeTramo', 'espera el candado para siempre (pg_advisory_lock)', O, 'select pg_try_advisory_lock(hashtextextended($1, 0)) as ok', 'select pg_advisory_lock(hashtextextended($1, 0))::text is not null as ok', true],
  ['soltarConCandadoDeTramo', 'sin el candado, suelta igual', O, 'return { soltados: 0, quedan, deja: false };', 'void quedan;', true],
  ['soltarConCandadoDeTramo', 'nunca suelta el candado', O, "      const suelto = await c.query<{ ok: boolean }>(`select pg_advisory_unlock(hashtextextended($1, 0)) as ok`, [llave]).then((r) => r.rows[0]?.ok === true, () => false);\n", '      const suelto = true;\n', true],
  // Revisión de Opus (9w-12j4): una conexión de la que no se sabe si tiene el candado nunca vuelve al pool; la petición web espera poco.
  ['soltarConCandadoDeTramo', 'el try del candado por c.query directo (su error deja la conexión en el pool, quizá con el candado)', O, '[llave]).catch(rota)).rows[0]?.ok;', '[llave])).rows[0]?.ok;', true],
  ['soltarConCandadoDeTramo', 'una consulta por c que falla no marca la conexión rota', O, 'const rota = (e: unknown): never => { roto = true; throw e; };', 'const rota = (e: unknown): never => { throw e; };', true],
  ['soltarConCandadoDeTramo', 'la consulta de lo que queda, por c, sin marcar rota', O, "k.pi is not null`, [t]).catch(rota)).rows[0]?.n ?? 0;", "k.pi is not null`, [t])).rows[0]?.n ?? 0;", true],
  ['soltarConCandadoDeTramo', 'el desbloqueo que dice «no lo tenía» devuelve la conexión al pool', O, '      if (!suelto) roto = true;\n', '', true],
  ['soltarConCandadoDeTramo', 'desbloquea por una conexión que ya falló (y la devuelve)', O, 'if (tomado && !roto) {', 'if (tomado) {', true],
  ['soltarConCandadoDeTramo', 'la espera que pide quien llama no se acota', O, 'espera = Math.min(Math.max(0, Math.floor(Number(o.esperaMs ?? SOLTAR_ESPERA_MS) || 0)), SOLTAR_ESPERA_MS);', 'espera = Number(o.esperaMs ?? SOLTAR_ESPERA_MS);', true],
  ['soltarConCandadoDeTramo', 'la petición web del equipo espera los 15 s del barrido', V, 'soltarTramoConCandado(id, { esperaMs: SOLTAR_ESPERA_WEB_MS })', 'soltarTramoConCandado(id)', true],
  ['soltarConCandadoDeTramo', 'la espera web vuelve a ser larga', O, 'SOLTAR_ESPERA_WEB_MS = 5_000', 'SOLTAR_ESPERA_WEB_MS = 15_000', true],
  ['soltarConCandadoDeTramo', 'la conexión cuyo desbloqueo falló vuelve al pool con el candado', O, 'c.release(roto || undefined);', 'c.release();', true],
  ['soltarConCandadoDeTramo', 'una espera sin tope', O, 'if (tomado || Date.now() >= fin) break;', 'if (tomado) break;', true],
  ['soltarConCandadoDeTramo', 'el barrido suelta lo retenido sin el candado', O, 'async (x) => { await nadie(x, await soltarTramoConCandado(x.leg)); });\n  // A1', 'async (x) => { await nadie(x, await RD.sinRepartidorDetalle(x.leg)); });\n  // A1', true],
  ['soltarConCandadoDeTramo', 'cancelar suelta sin el candado', V, 'const x = await soltarTramoConCandado(id, { esperaMs: SOLTAR_ESPERA_WEB_MS }).catch(() => null);', 'const x = await (await import("./repartidor-dinero")).sinRepartidorDetalle(id).catch(() => null);', true],
  ['soltarConCandadoDeTramo', 'control: otra espera máxima', O, 'export const SOLTAR_ESPERA_MS = 15_000,', 'export const SOLTAR_ESPERA_MS = 20_000,', false],
  ['soltarConCandadoDeTramo', 'control: otro paso de la espera', O, 'setTimeout(r, 250)', 'setTimeout(r, 500)', false],
  // (3) El aviso al negocio.
  ['cancelarAvisaAlNegocio', 'el aviso del negocio sin la clave de una vez (llega cada vez que se cancela)', V, ', unaVez: `env-cancel-equipo:${e.op}` }', ' }', true],
  ['cancelarAvisaAlNegocio', 'el aviso con la plantilla de otro paso', V, '"biz_env_cancelado_equipo", { numero', '"biz_env_cancelado", { numero', true],
  ['cancelarAvisaAlNegocio', 'el aviso del negocio cuyo fallo se calla', V, '} catch (x) { console.error(`[reparto] cancelar ${e.op}: el aviso al negocio', '} catch (x) { void (`[reparto] cancelar ${e.op}: el aviso al negocio', true],
  ['cancelarAvisaAlNegocio', 'la plantilla sin su mensaje en inglés (sin {numero})', MIG, 'The To\'\'Latino team canceled delivery {numero}.', 'The To\'\'Latino team canceled the delivery.', true],
  ['cancelarAvisaAlNegocio', 'la plantilla le manda un SMS al negocio', MIG, "false, 'nunca', true, false, 'negocio', 'pedidos'", "true, 'siempre', true, false, 'negocio', 'pedidos'", true],
  ['cancelarAvisaAlNegocio', 'control: otro título de la plantilla', MIG, '"es":"El equipo canceló un envío"', '"es":"El equipo canceló tu envío"', false],
  // (4) El intento de contacto: la llamada que se marcó, a quien recibe.
  ['intentoSoloSiSeMarco', 'tocar «Llamar» cuenta aunque nadie marque', TI, ' and m.claimed_at is not null', '', true],
  ['intentoSoloSiSeMarco', 'llamar a cualquiera cuenta (no solo a quien recibe)', TI, 'm.callee_role = case when l.status', 'm.callee_role is not null and case when l.status', true],
  ['intentoSoloSiSeMarco', 'la llamada de antes de llegar cuenta', TI, 'm.caller_user = d.user_id and m.created_at >= p_desde', 'm.caller_user = d.user_id', true],
  ['intentoSoloSiSeMarco', 'el mensaje de antes de llegar cuenta', TI, 'c.driver_id = l.driver_id and c.at >= p_desde', 'c.driver_id = l.driver_id', true],
  ['intentoSoloSiSeMarco', 'quien lo exige recuenta por su cuenta (cualquier fila de masked_calls)', TI, 'select tramo_intentos(p_leg, p_desde) > 0', 'select exists (select 1 from masked_calls m where m.leg_id = p_leg and m.created_at >= p_desde)', true],
  ['intentoSoloSiSeMarco', 'la pantalla cuenta las llamadas por su cuenta (el «intent»)', TR, 'tramo_intentos(l.id, x.desde) as intentos,', "(select count(*)::int from masked_calls m where m.leg_id = l.id and m.caller_role = 'driver' and m.created_at >= x.desde) as intentos,", true],
  ['intentoSoloSiSeMarco', 'control: otro comentario de la función', TI, '-- (3) El intento de contacto (§3.6) cuenta SOLO la llamada', '-- (3) El intento (§3.6) cuenta SOLO la llamada', false],
  // (5) El «Llegué» guardado y enviado lejos no se pierde.
  ['llegueRechazadoNoSePierde', 'el «no» por distancia sin la marca de reintentar', AC, 'esPorDistancia(e) ? { ok: false, msg: m, reintentar: true } : { ok: false, msg: m }', '{ ok: false, msg: m }', true],
  ['llegueRechazadoNoSePierde', 'la cola descarta el «Llegué» rechazado por distancia', RP, ' else if (r.reintentar) resto.push({ ...x, no: r.msg });', '', true],
  ['llegueRechazadoNoSePierde', 'la cola reenvía sola lo rechazado (seguiría lejos)', RP, '          if (x.no) { resto.push(x); continue; }\n', '', true],
  ['llegueRechazadoNoSePierde', 'la pantalla del viaje no ofrece reintentar', RP, 'reintentar: reintentarViaje', 'reintentar: () => undefined', true],
  ['llegueRechazadoNoSePierde', 'la pantalla no dice el motivo en palabras', TB, 'Retry «I\'m here» from here', 'Retry', true],
  ['llegueRechazadoNoSePierde', 'la cola del teléfono pierde el motivo', LO, 'at: number; no?: { es: string; en: string }; de?: string }[]', 'at: number; de?: string }[]', true],
  ['llegueRechazadoNoSePierde', 'el servidor deja de contar «sin ubicación» como distancia', TR, 'lejos del lugar|sin tu ubicación', 'lejos del lugar', true],
  ['llegueRechazadoNoSePierde', 'el aviso de otro viaje solo abre ?v= (si ya no es suyo, el aviso queda para siempre)', RP, 'onClick: () => reintentarCola(x.numero) }] }); }', 'onClick: () => ir(`?v=${x.numero}`) }] }); }', true],
  ['llegueRechazadoNoSePierde', 'reintentar desde otro viaje guarda también el «no» que no es de distancia (nunca sale de la cola)', RP, 'else if (r.reintentar) await volver({ ...x, no: r.msg }); setErr(', 'else await volver({ ...x, no: r.msg }); setErr(', true],
  ['llegueRechazadoNoSePierde', 'control: otro texto del botón sin cambiar las palabras que se guardan', TB, 'v: "primary", icon: "pin", off: a.pend, onClick: a.reintentar', 'v: "primary", icon: "pin", off: a.pend || false, onClick: a.reintentar', false],
  // (6) «Nadie en el origen» guarda su nota.
  ['nadieOrigenGuardaSuNota', 'con la incidencia abierta, la nota nueva se pierde (do nothing)', NO, VIEJO, "'open' do nothing\n  returning id into inc;", true],
  ['nadieOrigenGuardaSuNota', 'la incidencia abierta ya no deja crecer su nota', DI, "and starts_with(new.note->>'es', coalesce(old.note->>'es', '')) and starts_with(new.note->>'en', coalesce(old.note->>'en', ''))", '', true],
  // Revisión de Opus (9w-12j4): un nulo (una nota sin «es»/«en», o '{}') dejaba pasar cualquier cambio; y lo que se agrega a una nota sin «en» la volvía nula.
  ['nadieOrigenGuardaSuNota', 'un nulo deja pasar el cambio de la nota (sin el coalesce a «no»)', DI, "                           else false end, false) then", "                           else false end, true) then", true],
  ['nadieOrigenGuardaSuNota', 'la nota nueva puede quedarse sin «es» o sin «en»', DI, " and new.note ? 'es' and new.note ? 'en'", '', true],
  ['nadieOrigenGuardaSuNota', 'otras llaves de la nota cambian', DI, "(new.note - 'es' - 'en') = (old.note - 'es' - 'en') and ", '', true],
  ['nadieOrigenGuardaSuNota', 'agregar a una nota sin «en» la vuelve nula', NO, "coalesce(delivery_incidents.note->>'en' || E'\\n', '') || (excluded.note->>'en')", "delivery_incidents.note->>'en' || E'\\n' || (excluded.note->>'en')", true],
  ['nadieOrigenGuardaSuNota', 'una incidencia resuelta cambia', DI, "  if old.status = 'resolved' then raise exception 'una incidencia resuelta no cambia'; end if;\n", '', true],
  ['nadieOrigenGuardaSuNota', 'la incidencia que no llega a la cola se calla', TR, 'incidenciaACola(inc, true).catch((x) => console.error(', 'incidenciaACola(inc, true).catch((x) => void (', true],
  ['nadieOrigenGuardaSuNota', 'control: otra frase de la nota', NO, 'Llama a quien lo pidió y decide qué sigue', 'Llama a quien lo pidió y decide qué hacer', false],
  // (7) Pagos y costos cuesta lo de la página.
  ['corridasPorIndice', 'sin el índice de las corridas', MIG, "create index if not exists driver_payouts_corrida_semana on driver_payouts (week desc) where kind = 'weekly';\n", '', true],
  ['corridasPorIndice', 'sin el índice de «Cobrar ahora»', MIG, "create index if not exists driver_payouts_instante_dia on driver_payouts (((created_at at time zone 'America/New_York')::date) desc) where kind = 'instant';\n", '', true],
  ['corridasPorIndice', 'las corridas vuelven a agregar una ventana de 400 días', AR, "from driver_payouts p where p.kind = 'weekly' and (", "from driver_payouts p where p.kind = 'weekly' and p.created_at > now() - interval '400 days' and (", true],
  ['corridasPorIndice', 'los cobros sin límite (leen todos los días)', AR, 'group by 1 order by 1 desc limit 15) x', 'group by 1 order by 1 desc) x', true],
  ['corridasPorIndice', 'las corridas sin su cursor de semana', AR, "and ($2::text is null or p.week < $2::text)", "and ($2::text is null or true)", true],
  ['corridasPorIndice', 'control: otro alias en los cobros', AR, 'order by x.d desc`, [ciudades(s), dia]),', 'order by x.d desc `, [ciudades(s), dia]),', false],
  // (8) reponerEn: el nextval que se gasta antes de escribir no puede ir seguido de un «no».
  ['sinRetornoTrasEscribir', 'un «no» después del nextval de reponerEn (deja un hueco en la numeración)', AY, "select nextval('operations_order_seq')::text as n`)).rows[0]!.n;\n", "select nextval('operations_order_seq')::text as n`)).rows[0]!.n;\n  if (!num) return no(\"x\", \"y\") as NoA;\n", true],
];
// pruebaConfirmaSoloEnSuBase ve los parámetros ({…}): cada defecto se agrega a un archivo sin ayudantes (H1) en el ancla de arriba. Cada uno es una función cuyo
// primer «{» desde el nombre es el de sus parámetros: antes, su cuerpo caía en «(el archivo)» y un create or replace function dentro quedaba sin mirar.
const CON = (cuerpo, ps = '({ C })', p = 'const sembradaJ4 = async ') => `${ANCLA}${p}${ps} => {\n${cuerpo}\n};\n`;
const sembrar = (b) => ({ a: ANCLA, b });
const defectos = [
  ['reemplaza una función de la base sin begin, con parámetros ({…})', CON(`  await C.query(\`${FN}\`);`), true],
  ['lo mismo con una función de primer nivel y valor por omisión ({…} = {})', `${ANCLA}async function sembradaJ4({ C } = {}) {\n  await C.query(\`${FN}\`);\n}\n`, true],
  ['confirma el reemplazo (begin … commit) con parámetros ({…})', CON(`  await C.query('begin');\n  await C.query(\`${FN}\`);\n  await C.query('commit');`), true],
  ['control: begin … rollback con parámetros ({…})', CON(`  await C.query('begin');\n  await C.query(\`${FN}\`);\n  await C.query('rollback');`), false],
  ['control: begin … rollback con parámetros ({…} = {})', `${ANCLA}async function sembradaJ4({ C } = {}) {\n  await C.query('begin');\n  await C.query(\`${FN}\`);\n  await C.query('rollback');\n}\n`, false],
];
for (const [forma, b, debeCaer] of defectos) casos.push(['pruebaConfirmaSoloEnSuBase', forma, H1, ANCLA, b, debeCaer]);
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nCada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer, a2, b2] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a) || (a2 && !orig.includes(a2))) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${(orig.includes(a) ? a2 : a).slice(0, 70)}`); continue; }
    const sembrado = orig.replace(a, () => b);
    fs.writeFileSync(ruta, a2 ? sembrado.replace(a2, () => b2) : sembrado);
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
