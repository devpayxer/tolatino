// Prueba al revés del encargo 9w-12j2 (5 dic; LAUNCH «Lo que la red del barrido de 9w-8 no cubre» y «Consultar a Stripe pasadas 23 h y "a mano"»): la
// captura de un tramo que Stripe no contesta tiene tope y alerta (capturaSinRespuestaConTope); la propina de un tramo sin viaje cobrado queda retenida y con
// alerta, y no tapa a las demás (propinaSinViajeConAlerta); lo que sale de la ventana de la red sin asiento deja su alerta (redDelLibroSinHuecos); la propina
// de «Entregado» se cobra después de contestar (propinaEnSegundoPlano); y Repartidores › Pagos y costos enseña lo que espera a Stripe con las acciones que
// decide el servidor (pagosEsperanAStripe). Solo textos (sin base): cada caso siembra el defecto de una clase cazada y su guardián lo caza ([guardián] en la
// salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios. Lo que pasa con dinero, de punta a punta en
// pruebas/e2e/din9w12j2.cjs.
// Uso: node pruebas/alreves/alreves9w12j2.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const RD = 'apps/web/lib/repartidor-dinero.ts', AC = 'apps/web/app/repartidor/acciones.ts', M = 'packages/db/migrations/0294_captura_tramo_con_tope.sql';
const P = 'apps/web/app/admin/repartidores/pagos/page.tsx', V = 'apps/web/app/admin/Reparto9w.tsx', DA = 'apps/web/lib/dinero-alertas.ts';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // (1) La captura sin respuesta, con tope y alerta.
  ['capturaSinRespuestaConTope', 'la captura sin respuesta no cuenta el intento (se reintenta para siempre)', RD, 'failure_code = $2, capture_tries = least(capture_tries + 1, 10000) where id', 'failure_code = $2 where id', true],
  ['capturaSinRespuestaConTope', 'llega al tope y no alerta', RD, '      if (v && v.n >= CAPTURA_TOPE) await alertarCapturaAtascada({', '      if (v && v.n >= CAPTURA_TOPE) void ({', true],
  ['capturaSinRespuestaConTope', 'un tope que nunca llega', RD, 'export const CAPTURA_TOPE = 5;', 'export const CAPTURA_TOPE = 500;', true],
  ['capturaSinRespuestaConTope', 'la alerta se traga el error y lanza', RD, '  } catch (e) { console.error(`[captura] cobro ${x.cobro}: la alerta no se anotó:', '  } finally { console.error(`[captura] cobro ${x.cobro}: la alerta no se anotó:', true],
  ['capturaSinRespuestaConTope', 'pasado el tope, el barrido la sigue reintentando en cada vuelta', RD, " and (c.capture_tries < $1::int or c.updated_at < now() - make_interval(mins => $2::int))\n", '\n', true],
  ['capturaSinRespuestaConTope', 'la alerta no se cierra cuando Stripe cobra', RD, '  if (k.rowCount && /^cobrar:/.test(c.fc ?? "")) await cerrarCapturaAtascada(cobro, ', '  if (false && k.rowCount && /^cobrar:/.test(c.fc ?? "")) await cerrarCapturaAtascada(cobro, ', true],
  ['capturaSinRespuestaConTope', 'la base deja bajar el contador', M, "  if new.capture_tries < old.capture_tries then raise exception 'leg_charges: los intentos de captura solo crecen'; end if;\n", '', true],
  // (2) La propina de un tramo sin viaje cobrado: retenida y con alerta; no tapa a las demás.
  ['propinaSinViajeConAlerta', 'el paso 1b vuelve a leer las propinas sin repartidor (tapan a las demás)', RD, '      cross join lateral (select b.driver_user::text as drv', '      left join lateral (select b.driver_user::text as drv', true],
  ['propinaSinViajeConAlerta', 'la propina sin viaje cobrado sin alerta', RD, "await (await import(\"./dinero-alertas\")).alertar(\"gateway_review\", `propina-sin-viaje:${x.id}`", "await (await import(\"./dinero-alertas\")).alertarOtroMonto(\"leg_charges\", `propina-sin-viaje:${x.id}`", true],
  ['propinaSinViajeConAlerta', 'una alerta en cada vuelta (sin mirar la que ya está)', RD, "\n       and not exists (select 1 from money_alerts a where a.kind = 'gateway_review' and a.subject_id = 'propina-sin-viaje:' || c.id)", '', true],
  ['propinaSinViajeConAlerta', 'alerta de «sin viaje» con el viaje todavía esperando a Stripe (falsa: se cobra en cuanto conteste)', RD, "\n       and not exists (select 1 from leg_charges b where b.leg_id = c.leg_id and b.kind = 'leg' and b.status in ('pending', 'held'))", '', true],
  ['capturaSinRespuestaConTope', 'la alerta anotada después de que otro intento cobró se queda abierta', RD, "      if (v && v.n >= CAPTURA_TOPE && !(await db().query(`select 1 from leg_charges where id = $1::bigint and status = 'held' and failure_code like 'cobrar:%'`, [cobro])).rowCount)\n", '      if (false)\n', true],
  ['propinaSinViajeConAlerta', 'la propina sin viaje se le cobra a alguien', RD, '  await B.cada(huerfanas, (x) => `propina sin viaje ${x.id}`, async (x) => {\n', '  await B.cada(huerfanas, (x) => `propina sin viaje ${x.id}`, async (x) => {\n    await cobrarPropina(x.id, x.tramo, x.tramo);\n', true],
  // (3) Lo que sale de la ventana de la red sin asiento.
  ['redDelLibroSinHuecos', 'lo que sale de la ventana sin asiento, sin alerta', RD, "alertar(\"gateway_review\", `asiento-viejo:${x.id}`", "alertarOReabrir(\"gateway_review\", `asiento-tramo:${x.id}`", true],
  ['redDelLibroSinHuecos', 'una franja que no empieza donde acaba la red (queda un hueco)', RD, "c.captured_at < now() - interval '14 days' and c.captured_at >= now() - interval '16 days'", "c.captured_at < now() - interval '20 days' and c.captured_at >= now() - interval '22 days'", true],
  ['redDelLibroSinHuecos', 'la alerta también de lo que ya está en el libro', RD, "       and not exists (select 1 from driver_ledger g where g.idempotency_key = 'cargo:' || c.id)\n       and not exists (select 1 from money_alerts a where a.kind = 'gateway_review' and a.subject_id = 'asiento-viejo:' || c.id)", "       and not exists (select 1 from money_alerts a where a.kind = 'gateway_review' and a.subject_id = 'asiento-viejo:' || c.id)", true],
  // (4) La propina de «Entregado», después de contestar.
  ['propinaEnSegundoPlano', 'el toque vuelve a esperar a Stripe por la propina', AC, 'await asentarEntrega(String(tramo), { luego: after })', 'await asentarEntrega(String(tramo))', true],
  ['propinaEnSegundoPlano', 'con `luego` la propina se cobra igual antes de contestar', RD, '    const n = await asentarSiToca(t);\n    o.luego(async () => {', '    await propinas();\n    const n = await asentarSiToca(t);\n    o.luego(async () => {', true],
  ['propinaEnSegundoPlano', 'lo que falla después no deja alerta', RD, '      catch (e) { await alertarAsiento(t, `asiento-tramo:${t}`,', '      catch (e) { void (t, `asiento-tramo:${t}`,', true],
  // (5) Pagos y costos: lo que espera a Stripe, con lo que decide el servidor.
  ['pagosEsperanAStripe', 'la pantalla ofrece «Resolver a mano» aunque el servidor no lo ofrezca', V, '      ...(a.aMano ? [{ l: E2("Resolver a mano", "Resolve manually")', '      ...(true ? [{ l: E2("Resolver a mano", "Resolve manually")', true],
  ['pagosEsperanAStripe', 'las acciones sin el permiso del dinero', P, 'dinero={s.puede("tx", "aprobar")}', 'dinero={s.puede("tx", "ver")}', true],
  ['pagosEsperanAStripe', 'la lista con todas las alertas (no solo las del repartidor)', P, 'A.alertasDinero(s, true, null, 20, 14, "repartidor")', 'A.alertasDinero(s, true, null, 20, 14)', true],
  ['pagosEsperanAStripe', 'el filtro del repartidor deja pasar todo', DA, "export const SOLO_REPARTIDOR = `(a.subject_id ~ '^(leg_charge_refunds|driver_payout_reversals|captura-tramo):[0-9]{1,18}$'", "export const SOLO_REPARTIDOR = `(a.subject_id ~ '^(leg_charge_refunds|driver_payout_reversals|captura-tramo|.*):[0-9]{1,18}$'", true],
  // Controles: no deben caer.
  ['capturaSinRespuestaConTope', 'control: otro texto en la alerta de la captura', RD, 'Míralo en Stripe; se cierra sola cuando Stripe conteste.', 'Revísalo en Stripe; se cierra sola cuando Stripe conteste.', false],
  ['redDelLibroSinHuecos', 'control: otro tope de la franja', RD, "'asiento-viejo:' || c.id) order by c.captured_at, c.id limit 50", "'asiento-viejo:' || c.id) order by c.captured_at, c.id limit 40", false],
  ['pagosEsperanAStripe', 'control: otro texto en la lista vacía', V, 'E2("Nada espera a Stripe", "Nothing is waiting on Stripe")', 'E2("Nada espera a Stripe ahora", "Nothing is waiting on Stripe now")', false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nCada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
