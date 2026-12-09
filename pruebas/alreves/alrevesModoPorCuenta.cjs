// Prueba al revés del encargo «modo por cuenta» (9 dic): con las llaves de PRUEBA de Stripe en el llavero del sandbox, modoPago() dice «stripe» y los
// negocios de ejemplo (acct_sim_) perdían la tarjeta. Ahora, fuera de producción, cada operación de la pasarela va al modo de SU id (lo simulado al
// simulador aunque haya clave; lo real a Stripe) y en producción el simulador no existe. El guardián modoPorCuenta EJECUTA la pasarela real en los cuatro
// entornos con ids de los dos lados (y mezclados). Solo textos (sin base): cada caso siembra un defecto de la clase y el guardián lo caza ([guardián] en la
// salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios. De punta a punta: pruebas/e2e/din9mc.cjs.
// Uso: node pruebas/alreves/alrevesModoPorCuenta.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const PA = 'apps/web/lib/pagos/pasarela.ts', CO = 'apps/web/lib/cobros.ts', CI = 'apps/web/lib/citas.ts', PL = 'apps/web/lib/planes.ts';
const PG = 'apps/web/app/(app)/n/[id]/pagar/page.tsx', RT = 'apps/web/app/(app)/renta/[num]/page.tsx';
const BO = 'apps/web/lib/boletos.ts', EL = 'apps/web/lib/evt-liquidacion.ts', RD = 'apps/web/lib/repartidor-dinero.ts', ES = 'apps/web/lib/estimados.ts';
const G = 'modoPorCuenta';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // (1) La regla misma.
  [G, 'modoDe manda lo simulado al simulador también en producción', PA, '  if (esIdSim(id)) return haySimulador() ? "simulador" : "apagado";', '  if (esIdSim(id)) return "simulador";', true],
  [G, 'modoDe manda lo real a Stripe sin mirar la clave', PA, '  return llaveYa("STRIPE_SECRET_KEY") ? "stripe" : "apagado";\n}', '  return "stripe";\n}', true],
  [G, 'el simulador «existe» en producción', PA, 'export const haySimulador = (): boolean => ENTORNO !== "produccion";', 'export const haySimulador = (): boolean => true;', true],
  // (2) Los métodos vuelven a decidir con modoPago() (el modo de lo nuevo) en vez del de su id.
  [G, 'retener decide por modoPago() (un negocio acct_sim_ con clave va a Stripe)', PA, '    // 9 dic (modo por cuenta) · El modo es el de la cuenta del negocio (destino): acct_sim_ al simulador aunque haya clave; una real, a Stripe.\n    const modo = modoDe(x.destino);', '    const modo = modoPago();', true],
  [G, 'retener manda una tarjeta simulada a Stripe (cuenta real, tarjeta pm_sim_)', PA, '    if (modoPm(x.pm) !== "stripe") return { ok: false, codigo: "modo", mensaje: MEZCLA }; // nunca una tarjeta simulada hacia Stripe\n    try {\n      const pi = await stripe<{ id: string; status: string; client_secret: string; payment_method?: { card?: { brand?: string; last4?: string; fingerprint?: string } } }>("POST", "/v1/payment_intents", {\n        amount: x.centavos, currency: "usd", capture_method: "manual", confirm: true, payment_method: x.pm, customer: x.cliente ?? undefined, off_session: x.fuera ? true : undefined,', '    try {\n      const pi = await stripe<{ id: string; status: string; client_secret: string; payment_method?: { card?: { brand?: string; last4?: string; fingerprint?: string } } }>("POST", "/v1/payment_intents", {\n        amount: x.centavos, currency: "usd", capture_method: "manual", confirm: true, payment_method: x.pm, customer: x.cliente ?? undefined, off_session: x.fuera ? true : undefined,', true],
  [G, 'retenerPlataforma decide por modoPago() (una tarjeta pm_sim_ con clave va a Stripe)', PA, '    const modo = modoPm(x.pm);\n    if (modo === "simulador") {\n      const m = SIM_PM.exec(x.pm);\n      if (!m) return { ok: false, codigo: "card_declined", mensaje: { es: "Esa tarjeta no es de prueba.', '    const modo = modoPago();\n    if (modo === "simulador") {\n      const m = SIM_PM.exec(x.pm);\n      if (!m) return { ok: false, codigo: "card_declined", mensaje: { es: "Esa tarjeta no es de prueba.', true],
  [G, 'transferir decide por modoPago() (a una cuenta acct_sim_ con clave, Stripe)', PA, '    const modo = modoDe(x.destino);\n    if (modo === "apagado") return { ok: false, codigo: sinLado(x.destino) };', '    const modo = modoPago();\n    if (modo === "apagado") return { ok: false, codigo: sinLado(x.destino) };', true],
  [G, 'pagarCuentaRepartidor decide por modoPago()', PA, '    const modo = modoDe(x.cuenta);\n    if (modo === "apagado") return { ok: false, codigo: sinLado(x.cuenta) };', '    const modo = modoPago();\n    if (modo === "apagado") return { ok: false, codigo: sinLado(x.cuenta) };', true],
  [G, 'buscarDevolucion decide por modoPago()', PA, '    const modo = modoDe(objeto);', '    const modo = modoPago();', true],
  [G, 'cobrar sin el candado: un pi_sim_ en producción toca el simulador', PA, '  async cobrar(pi: string, centavos: number, comision: number): Promise<Captura> {\n    if (modoDe(pi) === "apagado") return { ok: false, codigo: sinLado(pi) };\n', '  async cobrar(pi: string, centavos: number, comision: number): Promise<Captura> {\n', true],
  [G, 'devolver sin el candado', PA, '  async devolver(pi: string, centavos: number, idem: string, o: { plataforma?: boolean; meta?: Record<string, string> } = {}): Promise<{ ok: boolean; id?: string; codigo?: string }> {\n    if (modoDe(pi) === "apagado") return { ok: false, codigo: sinLado(pi) };\n', '  async devolver(pi: string, centavos: number, idem: string, o: { plataforma?: boolean; meta?: Record<string, string> } = {}): Promise<{ ok: boolean; id?: string; codigo?: string }> {\n', true],
  [G, 'el cliente de Stripe se crea para un cobro simulado (llama a Stripe)', PA, '    if ((para ? modoDe(para) : modoPago()) !== "stripe") return null;', '    if (modoPago() !== "stripe") return null;', true],
  [G, 'la conciliación con clave deja fuera al simulador', PA, '    const sim = haySimulador() ? await simDelDia(desde, hasta) : null;', '    const sim = haySimulador() && !llaveYa("STRIPE_SECRET_KEY") ? await simDelDia(desde, hasta) : null;', true],
  [G, 'el pago al banco del sandbox mete cuentas reales al simulador', PA, '    const cuentas = cuentas0.filter((x) => esIdSim(x)); // 9 dic (modo por cuenta) · solo las simuladas: una real nunca entra al simulador', '    const cuentas = cuentas0;', true],
  [G, 'un método nuevo sin su caso', PA, '  /* ── 9k · 3-D Secure ── */', '  async zzNuevo(pi: string): Promise<string> { return pi; },\n  /* ── 9k · 3-D Secure ── */', true],
  // (3) Lo de alrededor: la tarjeta del negocio, las cuentas de los flujos y las pantallas de pago.
  [G, 'tarjetaDe vuelve a apagar las cuentas acct_sim_ con clave', CO, '  if (!r || !pasarela.cuentaUsable(r.acct)) return { on: false, cuenta: null, modo: "apagado" };', '  if (!r || pasarela.modo() === "apagado" || r.acct.startsWith("acct_sim_") !== (pasarela.modo() === "simulador")) return { on: false, cuenta: null, modo: "apagado" };', true],
  [G, 'las citas comparan el prefijo de la cuenta con modoPago()', CI, '  const cuenta = pasarela.cuentaUsable(b.acct);', '  const modo = pasarela.modo(), cuenta = b.acct && modo !== "apagado" && b.acct.startsWith("acct_sim_") === (modo === "simulador") ? b.acct : null;', true],
  [G, 'los planes en espera de cuenta comparan con el modo de lo nuevo', PL, "and case when left(a.stripe_account_id, 9) = 'acct_sim_' then $2::text in ('simulador', 'ambos') else $2::text in ('stripe', 'ambos') end)\n                  union select id from plan_subscriptions where notice_owed", "and (left(a.stripe_account_id, 9) = 'acct_sim_') = ($2::text = 'simulador'))\n                  union select id from plan_subscriptions where notice_owed", true],
  [G, 'la pantalla del pedido toma el modo de lo nuevo', PG, 'modo = T.modo;', 'modo = pasarela.modo();', true],
  [G, 'la pantalla de la renta toma el modo de lo nuevo', RT, 'const modo = await modoDeOperacion(num);', 'const modo = pasarela.modo();', true],
  // (4) 9 dic (revisión) · La pareja cobro de la plataforma → transferencia, del mismo lado; la tarjeta simulada de otra persona no pasa con clave.
  [G, 'mismoLado no mira la cuenta (una tarjeta simulada «sirve» para una cuenta real)', PA, '  return m !== "apagado" && m === modoDe(cuenta);', '  return m !== "apagado";', true],
  [G, 'retener decide por la tarjeta (una cuenta simulada lleva la tarjeta real a Stripe)', PA, '    // 9 dic (modo por cuenta) · El modo es el de la cuenta del negocio (destino): acct_sim_ al simulador aunque haya clave; una real, a Stripe.\n    const modo = modoDe(x.destino);', '    const modo = modoPm(x.pm);', true],
  [G, 'boletos cobran sin mirar el lado de la cuenta del organizador', BO, '    if (!pasarela.mismoLado(pm, v.cuenta)) throw no(`${pasarela.mezcla.es} No se cobró nada.`, `${pasarela.mezcla.en} Nothing was charged.`, { tarjeta: true, codigo: "modo" });\n', '', true],
  [G, 'el martes paga una liquidación con cobros del otro lado', EL, '\n                        and not ${COBRO_DEL_OTRO_LADO("s.event_date_id", "a.stripe_account_id")}) as acc,', ') as acc,', true],
  [G, 'pagarUna transfiere sin mirar el lado de los cobros', EL, "    if ((await db().query(`select ${COBRO_DEL_OTRO_LADO(\"$1::bigint\", \"$2::text\")} as x`, [s.fid, s.dest])).rows[0]?.x) {", '    if (false) {', true],
  [G, 'el pago al repartidor sale aunque sus tramos sean del otro lado', RD, "    if ((await db().query(`select 1 from leg_charges c where c.driver_user = $1::uuid and c.captured_at is not null and c.simulated <> (left($2::text, 9) = 'acct_sim_') limit 1`, [p.u, p.acct])).rowCount) return falla(\"modo\");\n", '', true],
  [G, '«esa tarjeta es tuya» se salta para cualquier pm_sim_ con clave', ES, '  if (!own && pasarela.modo() !== "simulador") return no("Esa tarjeta no es tuya.",', '  if (!own && pasarela.modoDe(pm) !== "simulador") return no("Esa tarjeta no es tuya.",', true],
  // Controles: no deben caer.
  [G, 'control: otro texto para la tarjeta del otro lado', PA, 'const MEZCLA = { es: "Esa tarjeta no sirve para este negocio. Elige otra.",', 'const MEZCLA = { es: "Esa tarjeta no sirve para este negocio. Prueba con otra.",', false],
  [G, 'control: otro comentario en la regla', PA, '/* Una tarjeta (pm): la simulada va al simulador; la real, a Stripe si hay clave.', '/* Una tarjeta (pm): la simulada va al simulador; la real, a Stripe (si hay clave).', false],
];
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nCada defecto de la clase lo caza modoPorCuenta');
  for (const [g, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${g} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
