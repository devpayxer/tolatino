// Prueba al revés de Seguridad · S-11 (14 dic; LAUNCH › 9w-12, la llamada con número oculto antes de encender Telnyx real): el presupuesto del mensaje
// corto de toda la plataforma y el barrido sin costo 0 (llamadaPresupuestoGlobal, 0460), y la lista blanca entera de EE. UU. con la orden de puentear
// que la vuelve a mirar (llamadaSoloEEUU endurecido; lib/destino-eeuu.ts).
//   A. La base y el servidor dicen «no», en una transacción que se deshace al final (pruebas/lib/llamada-prueba.cjs), con el SIMULADOR de Telnyx: con
//      el presupuesto de la hora lleno, un teléfono nuevo no recibe el mensaje corto (la cuenta es de toda la plataforma, no por teléfono); un valor
//      de Configuración sobre su techo no entra; la orden de puentear a un número fuera de la lista no sale.
//   B. Cada guardián caza su defecto sembrado ([guardián] en la salida) y los controles no caen; cada archivo se restaura siempre y los guardianes
//      quedan limpios.
// De punta a punta: pruebas/e2e/lla-s11.cjs.
// Uso: DATABASE_URL=… node pruebas/alreves/alrevesS11.cjs   (la parte A no corre en la pasada de solo textos)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

async function base() {
  if (SOLO_TEXTOS) return;
  if (!ENT.DBURL) { ok(false, 'falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); return; }
  console.log('\nA. La base y el servidor dicen «no»');
  let X = null;
  try {
    X = await require('../lib/llamada-prueba.cjs').preparar();
    const { L, V, CIF, v1, falla, atrasar, config, telLibreNuevo, ordenes } = X;
    await atrasar(`update masked_call_unknowns set created_at = now() - interval '2 days' where created_at > now() - interval '2 days'`);
    await config('llamada_sin_intento_dia', 10);
    await config('llamada_sin_intento_hora_total', 1);
    const h1 = CIF.huella(await telLibreNuevo()), h2 = CIF.huella(await telLibreNuevo());
    const r1 = (await v1(`select llamada_sin_intento($1) as r`, [h1])).r, r2 = (await v1(`select llamada_sin_intento($1) as r`, [h2])).r;
    ok(r1 === 'contestada' && r2 === 'presupuesto', `con la hora llena (1), otro teléfono no recibe el mensaje corto: la cuenta es de toda la plataforma (${r1}, ${r2})`);
    const r3 = await L.simularLlamada(await telLibreNuevo());
    ok(r3?.resultado === 'rechazada', `por el webhook, igual: se rechaza sin contestar (${r3?.resultado})`);
    const f = await falla(`insert into platform_config (key, value) values ('llamada_sin_intento_hora_total', to_jsonb(100000)) on conflict (key) do update set value = excluded.value`);
    ok(!!f, `Configuración no acepta un presupuesto por hora sobre su techo (${(f ?? 'pasó').slice(0, 80)})`);
    const antes = V.ordenesSimulador().length;
    const fuera = await V.comando('v3:sim-alreves-s11', { accion: 'transfer', a: '+13875550123', limiteSeg: 60, estado: V.estadoCliente({ k: '1' }) }, 'tl-alreves-s11');
    ok(fuera === false && ordenes(antes).length === 0, 'la orden de puentear a un número fuera de la lista (387, Canadá) no sale');
  } catch (e) {
    ok(false, `la parte A se cayó: ${String(e?.message ?? e).slice(0, 200)}`);
  } finally {
    if (X) await X.cerrar();
  }
}

// ── B. Los guardianes ──
const ULT = require('../lib/ultima-fn.cjs').archivoUltimaFn;
const SIN = ULT('llamada_sin_intento'), PRE = ULT('llamada_aviso_en_presupuesto'), BRR = ULT('llamada_barrido'), M460 = 'packages/db/migrations/0460_llamada_presupuesto_global.sql';
const DE = 'apps/web/lib/destino-eeuu.ts', PU = 'apps/web/lib/llamada-puente.ts', L = 'apps/web/lib/llamada.ts', V = 'apps/web/lib/voz-proveedor.ts', CP = 'apps/web/lib/compa/canales-proveedor.ts';
const TE = 'apps/web/lib/repartidor-terminos.ts', ANCLA_TE = 'const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });';
const extraTE = (x) => `${ANCLA_TE}\n${x}`;
const casos = [
  ['llamadaPresupuestoGlobal', 'sin el presupuesto, se contesta', SIN, "                 when not llamada_aviso_en_presupuesto() then 'presupuesto'\n", '', true],
  ['llamadaPresupuestoGlobal', 'el presupuesto por teléfono (no de toda la plataforma)', PRE, "where u.outcome = 'contestada' and u.created_at", "where u.outcome = 'contestada' and u.caller_hash is not null and u.created_at", true],
  ['llamadaPresupuestoGlobal', 'sin el presupuesto por hora', PRE, "  select x.hora < coalesce(cfg_int('llamada_sin_intento_hora_total'), 20)\n     and ", '  select ', true],
  ['llamadaPresupuestoGlobal', 'sin su parte del tope del mes', PRE, "\n     and llamada_aviso_mes_cents() * 100 < coalesce(cfg_int('llamada_tope_mes_cents'), 5000)::bigint * coalesce(cfg_int('llamada_sin_intento_parte_mes'), 10)", '', true],
  ['llamadaPresupuestoGlobal', 'sin el candado del tope', SIN, "  perform pg_advisory_xact_lock(hashtext('llamada:tope'));\n", '', true],
  ['llamadaPresupuestoGlobal', 'un presupuesto por hora sin techo', M460, "('llamada_sin_intento_hora_total', 0, 500, 20,", "('llamada_sin_intento_hora_total', 0, 1000000, 20,", true],
  ['llamadaPresupuestoGlobal', 'sin el índice de las contestadas', M460, "create index if not exists masked_call_unknowns_contestadas on masked_call_unknowns (created_at) where outcome = 'contestada';\n", '', true],
  ['llamadaPresupuestoGlobal', 'el barrido deja la puenteada en costo 0', BRR, "  update masked_calls m set status = 'connected' where m.id = any(ids);\n", "  update masked_calls m set status = 'failed', end_reason = 'sin_aviso' where m.id = any(ids);\n", true],
  ['llamadaPresupuestoGlobal', 'el barrido toma las puenteadas sin candado', BRR, ' limit lim for update skip locked) x;', ' limit lim) x;', true],
  ['llamadaPresupuestoGlobal', 'control: el presupuesto por hora más bajo de fábrica', M460, "('llamada_sin_intento_hora_total', 0, 500, 20,", "('llamada_sin_intento_hora_total', 0, 500, 10,", false],
  ['nuncaAlNumeroReal', 'la fallida sin reintento', L, "} catch { try { await db().query(`select llamada_evento($1::bigint, 'fallo', null, $2)`, [id, motivo]); } catch { /* sin base dos veces: el barrido la cierra (sin_aviso) */ } }\n", "} catch { /* sin base: el barrido la cierra (sin_aviso) */ }\n", true],
  ['llamadaSoloEEUU', 'Canadá (257) en la lista', DE, '/* WA */ "206 ', '/* WA */ "257 206 ', true],
  ['llamadaSoloEEUU', 'un código que el guardián no conoce', DE, '/* WA */ "206 ', '/* WA */ "299 206 ', true],
  ['llamadaSoloEEUU', 'falta una superposición (729)', DE, '423 615 629 729 731', '423 615 629 731', true],
  ['llamadaSoloEEUU', 'un código repetido', DE, '/* PA */ "215 ', '/* PA */ "570 215 ', true],
  ['llamadaSoloEEUU', 'llamada-puente con su propia lista', PU, 'export { destinoEEUU };', 'export { destinoEEUU };\nconst AREAS_EEUU = new Set(["809"]);', true],
  ['llamadaSoloEEUU', 'la orden del simulador sin la lista', V, '  if (o.accion === "transfer" && !destinoEEUU(o.a)) return false;', '  if (o.accion === "transfer" && !/^\\+1\\d{10}$/.test(o.a)) return false;', true],
  ['llamadaSoloEEUU', 'la orden a Telnyx sin la lista', CP, '    if (!de || !destinoEEUU(o.a)) return null;', '    if (!de || !/^\\+1\\d{10}$/.test(o.a)) return null;', true],
  ['llamadaSoloEEUU', 'el puente a otro número que el validado', L, 'ok = await V.comando(e.llamada, { accion: "transfer", a: d.a, ', 'ok = await V.comando(e.llamada, { accion: "transfer", a: String(d.a ?? ""), ', true],
  ['llamadaSoloEEUU', 'otro archivo arma un puente', TE, ANCLA_TE, extraTE('export const sembrado = (a: string) => ({ accion: "transfer", a, limiteSeg: 60, estado: "" });'), true],
  ['llamadaSoloEEUU', 'destino-eeuu importa algo', DE, 'import "server-only";\n', 'import "server-only";\nimport { db } from "./db";\n', true],
  ['llamadaSoloEEUU', 'control: otro archivo mira si una orden es un puente', TE, ANCLA_TE, extraTE('export const sembrado = (o: { accion: string }) => o.accion === "transfer";'), false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nB. Cada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    const n = orig.split(a).length - 1;
    if (n !== 1) { total++; console.log(`  ✗ ${forma}: el texto a cambiar está ${n} veces en ${f} (tiene que estar una): ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}

(async () => {
  await base();
  guardianes();
  const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
  console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
  if (bien !== total || !limpio) process.exit(1);
})();
