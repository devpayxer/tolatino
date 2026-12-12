// Prueba al revés del guardián disputaSinCobro (E2, 10 dic, 0380: la disputa sin su cobro y la devolución de la cola de Soporte que Stripe da por fallida).
// Cada caso siembra UN defecto (sin el candado del intento en un orden o en el otro, el candado de sesión, sin refunds_al_banco al unir una perdida, sin
// failure_code ni negocio en Colas al unir, sin un trigger, una disputa que cambia de cobro, una migración posterior que quita un trigger, registrarDisputa
// sin guardar el intento o con lo leído sin candado, la alerta que no se abre o no se cierra, el negocio sin aviso al unirse tarde, la resta de la cola sin
// su marca, el paso 3 que lee la devolución antes de tomar la solicitud o no deja la marca, la marca que se puede borrar), corre el guardián solo y exige
// SU renglón; después restaura el archivo (try/finally). No toca la base.
// Uso: node pruebas/alreves/alrevesDisputaSinCobro.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'disputaSinCobro';
const M = 'packages/db/migrations/0380_disputa_sin_cobro_y_devolucion_cola.sql', DI = 'apps/web/lib/disputas.ts', DA = 'apps/web/lib/dinero-alertas.ts',
  CO = 'apps/web/lib/cobros.ts', AC = 'apps/web/app/admin/acciones-colas.ts', NUEVA = 'packages/db/migrations/0389_alreves_disputa.sql';
// [qué, archivo, buscar, poner] · buscar === null: archivo nuevo con «poner».
const casos = [
  ['el candado del intento es de sesión', M, "select pg_advisory_xact_lock(hashtextextended('disputa-pi:' || pi, 0))", "select pg_advisory_lock(hashtextextended('disputa-pi:' || pi, 0))"],
  ['la disputa nueva busca su cobro sin el candado', M, '  perform disputa_candado_pi(new.payment_intent);\n', ''],
  ['el cobro une sus disputas sin el candado', M, '  perform disputa_candado_pi(new.stripe_payment_intent);\n', ''],
  ['la perdida que se une tarde no resuelve las fallidas', M, "    if d.status in ('lost', 'accepted') then perform refunds_al_banco(new.id); end if;\n", ''],
  ['al unirla tarde, el caso de Colas sigue sin negocio', M, 'update queue_items set business_id = coalesce(business_id, d.business_id), city_id = coalesce(city_id, d.city_id)', 'update queue_items set city_id = coalesce(city_id, d.city_id)'],
  ['sin el trigger al insertar la disputa', M, 'create trigger disputes_une_cobro before insert on disputes for each row', 'create trigger disputes_une_cobro after insert on disputes for each row'],
  ['sin el trigger cuando el cobro recibe su intento (solo al crearse)', M, 'after insert or update of stripe_payment_intent on payments', 'after insert on payments'],
  ['una disputa unida puede cambiar de cobro', M, 'if old.payment_id is not null and new.payment_id is distinct from old.payment_id then', 'if false then'],
  ['una migración posterior quita la unión', NUEVA, null, '-- prueba\ndrop trigger if exists payments_une_disputas on payments;\n'],
  ['una migración posterior redefine el candado sin él', NUEVA, null, "-- prueba\ncreate or replace function disputa_candado_pi(pi text) returns void language sql as $$\n  select null::void\n$$;\n"],
  ['registrarDisputa no guarda el intento', DI, 'x.pi && x.pi.length >= 3 ? x.pi.slice(0, 200) : null', 'null'],
  ['el caso de Colas con lo leído sin candado', DI, 'await abrirCaso(c, d.id, d.biz, d.city);', 'await abrirCaso(c, d.id, p?.biz ?? null, p?.city ?? null);'],
  ['registrarDisputa devuelve el negocio leído sin candado', DI, 'return { id: d.id, nuevo: d.nuevo, biz: d.biz, op: d.op,', 'return { id: d.id, nuevo: d.nuevo, biz: p?.biz ?? null, op: p?.op ?? null,'],
  ['la disputa sin cobro no alerta', DA, 'alertar("dispute_unlinked", d.id,', 'alertar("gateway_review", d.id,'],
  ['la alerta de la disputa sin cobro no se cierra sola', DA, "where a.kind in ('dispute_unlinked', 'charge_stuck',", "where a.kind in ('charge_stuck',"],
  ['el negocio no se entera de la disputa unida tarde', DA, '.avisarDisputa(d, d.amt)', '.disputaNoAvisa?.(d, d.amt)'],
  ['la cola de Soporte resta sin la marca del paso 3', CO, ' and exists (select 1 from help_queue_refunds z where z.refund_id = $3::bigint)`, [sq[1], r.amt, r.id]);', '`, [sq[1], r.amt]);'],
  ['el paso 3 lee la devolución antes de tomar la solicitud', AC, "    await c.query(`select 1 from help_requests where id = $1::bigint for update`, [q.subject_id]);\n", ''],
  ['el paso 3 no deja la marca', AC, 'if (devuelto > 0 && par) for (const x of par.partes) await c.query(`insert into help_queue_refunds', 'if (devuelto > 0 && par && false) for (const x of par.partes) await c.query(`insert into help_queue_refunds'],
  // Revisión independiente (1) · El orden de los candados: el del intento y DESPUÉS la fila de la disputa (al revés, deadlock con el cobro del mismo intento).
  ['registrarDisputa bloquea la disputa sin el candado del intento', DI, "    if (piD) await c.query(`select disputa_candado_pi($1)`, [piD]);\n", ''],
  ['registrarDisputa bloquea la disputa ANTES del candado', DI, "    if (piD) await c.query(`select disputa_candado_pi($1)`, [piD]);\n    // m1 · El estado de antes (para la auditoría del cierre, si este evento la deja ganada, perdida o devuelta).\n    const antes = (await c.query<{ st: string }>(`select status as st from disputes where stripe_dispute_id = $1 for update`, [x.stripeId])).rows[0]?.st ?? null;",
    "    // m1 · El estado de antes (para la auditoría del cierre, si este evento la deja ganada, perdida o devuelta).\n    const antes = (await c.query<{ st: string }>(`select status as st from disputes where stripe_dispute_id = $1 for update`, [x.stripeId])).rows[0]?.st ?? null;\n    if (piD) await c.query(`select disputa_candado_pi($1)`, [piD]);"],
  ['cerrarDisputa bloquea la disputa sin el candado', DI, '    await candadoDeDisputa(c, stripeId);\n', ''],
  ['candadoDeDisputa no toma el candado', DI, 'select disputa_candado_pi(d.payment_intent) from disputes d where', 'select d.payment_intent from disputes d where'],
  ['el cierre del webhook bloquea la disputa sin el candado', 'apps/web/lib/stripe-eventos.ts', '    await candadoDeDisputa(c, String(ev.data.object.id));', '    void candadoDeDisputa;'],
  ['otro archivo bloquea una disputa por su cuenta', 'apps/web/lib/alreves-disputa-tmp.ts', null, 'export const q = `select id from disputes where id = $1::bigint for update`;\n'],
  // (2) · La unión que falla no tumba el cobro.
  ['si unir una disputa falla, se cae el INSERT del cobro', M, "    exception when others then\n", "    exception when no_data_found then\n"],
  ['si unir una disputa falla, no queda su alerta', M, "      values ('dispute_unlinked', v.id::text, v.city_id, v.amount_cents,", "      values ('gateway_review', v.id::text, v.city_id, v.amount_cents,"],
  // (3, 4) · Sin falsas alarmas del histórico y sin crecer con él.
  ['la alerta mira las disputas sin intento (las de antes de 0380)', DA, 'where d.payment_id is null and d.leg_charge_id is null and d.payment_intent is not null\n', 'where d.payment_id is null and d.leg_charge_id is null\n'],
  ['la alerta mira todo el histórico', DA, ' and d.created_at > now() - make_interval(days => $2::int)', ''],
  ['la marca se puede borrar', M, 'create trigger help_queue_refunds_no_cambia before update or delete on help_queue_refunds', 'create trigger help_queue_refunds_no_cambia before update on help_queue_refunds'],
];
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; }
  catch (e) { return String(e.stderr) + String(e.stdout); }
};
const renglon = (salida) => salida.split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? '';
total++; const limpio = !renglon(correr()); if (limpio) bien++; console.log(`  ${limpio ? '✓' : '✗'} ${G} pasa limpio antes de inyectar`);
for (const [que, rel, buscar, poner] of casos) {
  total++;
  const f = path.join(R, rel), nuevo = buscar === null, antes = nuevo ? null : fs.readFileSync(f, 'utf8');
  if (!nuevo && !antes.includes(buscar)) { console.log(`  ✗ ${que}: no encontré el texto a cambiar en ${rel}: ${buscar.slice(0, 80)}`); continue; }
  if (nuevo && fs.existsSync(f)) { console.log(`  ✗ ${que}: ${rel} ya existe`); continue; }
  try {
    fs.writeFileSync(f, nuevo ? poner : antes.replace(buscar, poner));
    const r = renglon(correr());
    if (r) { bien++; console.log(`  ✓ ${que} → ${r.trim().slice(0, 160)}`); } else console.log(`  ✗ ${que}: el guardián no lo vio`);
  } finally { if (nuevo) fs.rmSync(f, { force: true }); else fs.writeFileSync(f, antes); }
}
total++; const despues = !renglon(correr()); if (despues) bien++; console.log(`  ${despues ? '✓' : '✗'} ${G} pasa limpio al terminar (todo restaurado)`);
console.log(`\n${bien}/${total} comprobaciones`);
process.exit(bien === total ? 0 : 1);
