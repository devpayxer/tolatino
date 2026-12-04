// Prueba al revés del bloque 9w-8 (4 dic; plan repartidor-envios-mandao.md §8 9w-8): Ganancias y Cuenta de la app del Repartidor. Solo textos (sin base):
// cada caso siembra el defecto de gananciasSoloDelLibro y el guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura
// siempre y los guardianes quedan limpios. Los escenarios con dinero (sin viajes, pago en tránsito, pago fallido, «Cobrar ahora», «Entregado» con asiento)
// están de punta a punta en pruebas/e2e/dlv9w8.cjs; el doble toque al interruptor, en dlv9w7. 9w-8 (revisión de Opus): sin vista previa que escriba (0275), el cargo
// que se vio se compara al cobrar, el asiento que falla deja alerta y el interruptor espera su acción (interruptorEsperaSuAccion).
// Uso: node pruebas/alreves/alreves9w8.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const GA = 'apps/web/lib/repartidor-ganancias.ts', CB = 'apps/web/app/repartidor/cuenta-bloques.ts', AC = 'apps/web/app/repartidor/acciones.ts', RP = 'apps/web/app/repartidor/Repartidor.tsx';
const DI = 'apps/web/lib/repartidor-dinero.ts', TB = 'apps/web/app/repartidor/turno-bloques.ts', MG = 'packages/db/migrations/0275_cobrar_ahora_lectura.sql';
const G1 = 'gananciasSoloDelLibro', G2 = 'interruptorEsperaSuAccion';
const VC = 'export async function vistaCobrarAhora(';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // (1) El libro; Ganancias solo lee.
  [G1, 'el saldo ya no sale de miSaldo', GA, 'H.conperfil ? miSaldo(userId) : Promise.resolve(null),', 'H.conperfil ? Promise.resolve({ saldo: 0, disponible: 0, retenido: 0 } as never) : Promise.resolve(null),', true],
  [G1, 'Ganancias lee driver_balances por su cuenta', GA, "from driver_ledger l where l.user_id = $1::uuid and l.kind in ('delivery_pay'", "from driver_balances b, driver_ledger l where l.user_id = $1::uuid and l.kind in ('delivery_pay'", true],
  [G1, 'una suma del libro sin decir qué asientos', GA, "from driver_ledger g where g.leg_id = l.id and g.user_id = d.user_id and g.kind = 'tip'", "from driver_ledger g where g.leg_id = l.id and g.user_id = d.user_id", true],
  [G1, 'Ganancias escribe en el libro', GA, VC, 'const apuntar = (c: { query: (q: string) => Promise<unknown> }) => c.query("insert into driver_ledger (user_id) values (null)");\n' + VC, true],
  [G1, 'Ganancias actualiza una cuenta', GA, VC, 'const tocar = (c: { query: (q: string) => Promise<unknown> }) => c.query("update driver_payouts set status = \'paid\'");\n' + VC, true],
  [G1, 'vuelve la vista previa que abre una transacción y revierte (con un return condicional que la confirmaría)', GA, VC, 'async function probar(c: { query: (q: string) => Promise<{ rows: { cargo: number }[] }> }) { const r = await c.query("select 1"); const f = r.rows[0]; if (f) return f; throw new Error("x"); }\n' + VC, true],
  [G1, 'la vista previa abre una transacción', GA, 'import { db } from "./db";', 'import { db, tx } from "./db";\nconst vista = () => tx(async () => 1);', true],
  [G1, 'una consulta de Ganancias sin el usuario de la sesión', GA, "from driver_payouts p left join driver_stripe_accounts a on a.user_id = p.user_id where p.user_id = $1::uuid and p.status in ('created', 'in_transit')", "from driver_payouts p left join driver_stripe_accounts a on a.user_id = p.user_id where p.status in ('created', 'in_transit')", true],
  [G1, 'los movimientos de otro: el usuario viene de otro lado', GA, 'from driver_cobro_ahora($1::uuid)', 'from driver_cobro_ahora(null)', true],
  [G1, 'el cargo se calcula en TypeScript', GA, VC, 'const cargoDe = (m: number) => Math.ceil((m * 150) / 10000) + 0 * 0; // cashout_bp\n' + VC, true],
  [G1, 'el disparador vuelve a tener su propia fórmula del cargo', MG, 'new.fee_cents := driver_cobro_cargo(a.city_id, new.amount_cents);', 'new.fee_cents := ceil(new.amount_cents::numeric * r.cashout_bp / 10000)::integer;', true],
  [G1, 'driver_cobro_ahora deja de ser stable', MG, 'language plpgsql stable as $$\ndeclare a driver_stripe_accounts; r delivery_rates; tz text; hoy integer; disp bigint; m bigint; m2 bigint;', 'language plpgsql as $$\ndeclare a driver_stripe_accounts; r delivery_rates; tz text; hoy integer; disp bigint; m bigint; m2 bigint;', true],
  [G1, 'driver_cobro_ahora escribe', MG, '  minimo := r.cashout_min_cents;\n', '  minimo := r.cashout_min_cents; insert into audit_entries (actor_kind, action) values (\'system\', \'x\');\n', true],
  [G1, 'viajesDe sin tope de fechas', GA, " and coalesce(l.returned_at, l.delivered_at) >= now() - interval '90 days'", '', true],
  // (2) La pantalla no hace cuentas.
  [G1, 'la pantalla suma el saldo', CB, 'v: money(s.saldo)', 'v: money(s.disponible + s.retenido)', true],
  [G1, 'la pantalla calcula el total de la semana', CB, 'v: money(g.semana.total)', 'v: money(g.semana.pago * 1.1)', true],
  [G1, 'la pantalla redondea', CB, 'v: money(g.semana.total)', 'v: money(Math.round(g.semana.total))', true],
  [G1, 'la pantalla reduce una lista', CB, 'v: money(g.semana.total)', 'v: money(g.viajes.reduce((a, x) => a + (x.pagoCents ?? 0), 0))', true],
  [G1, 'Repartidor.tsx calcula un total de dinero', RP, '  const llaveCobro = useRef(nuevaLlave());', '  const llaveCobro = useRef(nuevaLlave());\n  const totalMostrado = Math.round(gan ? gan.semana.total * 1.1 : 0);', true],
  // (3) Cobrar y asentar.
  [G1, 'el cobro se pide con otro monto', AC, 'cobrarAhora(u.id, Number(centavos), String(token ?? ""), Number(cargoVisto))', 'cobrarAhora(u.id, Number(centavos) + 100, String(token ?? ""), Number(cargoVisto))', true],
  [G1, 'el cobro con el usuario que manda el cliente', AC, 'cobrarAhora(u.id, Number(centavos), String(token ?? ""), Number(cargoVisto))', 'cobrarAhora(String(token ?? ""), Number(centavos), String(token ?? ""), Number(cargoVisto))', true],
  [G1, 'el cobro sin comparar el cargo que se vio', AC, 'cobrarAhora(u.id, Number(centavos), String(token ?? ""), Number(cargoVisto))', 'cobrarAhora(u.id, Number(centavos), String(token ?? ""))', true],
  [G1, 'repCobrarAhora recibe el cargo como dato (no como comprobación)', AC, 'token: string, cargoVisto: number)', 'token: string, cargo: number)', true],
  [G1, 'la base cobra aunque el cargo cambió', DI, 'if (nuevo) { if (cargoVisto !== undefined && nuevo.cargo !== cargoVisto) throw CAMBIO; return nuevo; }', 'if (nuevo) { return nuevo; }', true],
  [G1, 'el cargo se compara fuera de la transacción del insert', DI, 'p = await tx(async (c) =>', 'p = await (async (c: { query: typeof db.prototype.query }) =>', true],
  [G1, 'la pantalla no manda el cargo que enseñó', RP, 'repCobrarAhora(cobroAhora.monto, llaveCobro.current, cobroAhora.cargo)', 'repCobrarAhora(cobroAhora.monto, llaveCobro.current, 0)', true],
  [G1, 'otra acción cobra', AC, 'export async function repMovimientos(', 'export async function repCobrarOtra(c: number) { const u = await quien(); return u ? cobrarAhora(u.id, c, "x") : null; }\nexport async function repMovimientos(', true],
  [G1, 'asentar sin mirar si fue «Entregado» o «Devuelto»', AC, 'if (r.ok && (a === "delivered" || a === "returned")) await asentarEntrega', 'if (r.ok) await asentarEntrega', true],
  [G1, 'asentar se traga el fallo', AC, '.catch((e) => alertaAsiento(String(tramo), e))', '.catch(() => 0)', true],
  [G1, 'la alerta del asiento ya no se deja', AC, 'alertar("gateway_review", `asiento-tramo:${tramo}`', 'alertar("gateway_review", `otra-cosa:${tramo}`', true],
  [G1, 'asentar también en otra acción', AC, 'export async function repTramoCodigo(', 'export async function repAsentar(t: string) { await asentarEntrega(t); }\nexport async function repTramoCodigo(', true],
  [G1, 'la pantalla pide el cobro por su cuenta', RP, '  const llaveCobro = useRef(nuevaLlave());', '  const llaveCobro = useRef(nuevaLlave());\n  const cobrarYa = () => cobrarAhora("u", 1, "t");', true],
  [G1, 'vuelve repVistaCobro (una acción que nadie usa)', AC, 'export async function repMovimientos(', 'export async function repVistaCobro() { return null; }\nexport async function repMovimientos(', true],
  // (4) La invitación con el teléfono de la sesión.
  [G1, 'la invitación con el teléfono que manda el cliente', AC, 'export async function repInvitacion(codigo: string)', 'export async function repInvitacion(codigo: string, phone?: string)', true],
  [G1, 'la invitación sin sesión', AC, 'invitacionConTerminos(u.phone, String(codigo ?? ""))', 'invitacionConTerminos(String(codigo ?? ""), String(codigo ?? ""))', true],
  // (A4) El interruptor espera su acción.
  [G2, 'el interruptor manda lo contrario sin esperar su acción anterior', TB, 'onTg: () => { if (!a.pend) a.fuente(f.id, !(f.receiving && f.puede)); }', 'onTg: () => a.fuente(f.id, !(f.receiving && f.puede))', true],
  [G2, 'la pantalla pinta el interruptor con las props viejas', RP, 'f.id in fuenteOpt ? { ...f, receiving: fuenteOpt[f.id]! } : f', 'f', true],
  [G2, 'lo tocado no se deshace si la acción falla', RP, 'if (!r || !r.ok) { setFuenteOpt((o) => { const n = { ...o }; delete n[id]; return n; });', 'if (!r || !r.ok) {', true],
  [G2, 'lo tocado nunca se limpia con el turno nuevo', RP, 'useEffect(() => { setFuenteOpt({}); }, [turno]);', '', true],
  [G2, 'otro interruptor de la app con el mismo patrón', TB, '  const on = t.enLinea,', '  const otroTg = { onTg: () => a.fuente("x", !t.enLinea) };\n  const on = t.enLinea,', true],
  // Controles: no deben caer.
  [G1, 'control: otro texto en la nota de «en espera»', CB, 'what you can', 'what you may', false],
  [G1, 'control: un comentario que nombra la suma', GA, VC, '// reduce( y Math.round( solo en comentario: insert into driver_ledger\n' + VC, false],
  [G1, 'control: la pantalla formatea otro campo del servidor', CB, 'v: money(g.semana.total)', 'v: money(g.hoy.total)', false],
  [G1, 'control: un comentario con asentarEntrega( en la pantalla', RP, '  const llaveCobro = useRef(nuevaLlave());', '  // asentarEntrega( y cobrarAhora( solo en las acciones\n  const llaveCobro = useRef(nuevaLlave());', false],
  [G2, 'control: otro texto del interruptor', TB, 'E2("Pedidos independientes", "Independent orders")', 'E2("Pedidos de To\'Latino", "To\'Latino orders")', false],
];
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
