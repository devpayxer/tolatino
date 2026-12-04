// Prueba al revés del bloque 9w-8 (4 dic; plan repartidor-envios-mandao.md §8 9w-8): Ganancias y Cuenta de la app del Repartidor. Solo textos (sin base):
// cada caso siembra el defecto de gananciasSoloDelLibro y el guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura
// siempre y los guardianes quedan limpios. Los escenarios con dinero (sin viajes, pago en tránsito, pago fallido, «Cobrar ahora», «Entregado» con asiento)
// están de punta a punta en pruebas/e2e/dlv9w8.cjs.
// Uso: node pruebas/alreves/alreves9w8.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const GA = 'apps/web/lib/repartidor-ganancias.ts', CB = 'apps/web/app/repartidor/cuenta-bloques.ts', AC = 'apps/web/app/repartidor/acciones.ts', RP = 'apps/web/app/repartidor/Repartidor.tsx';
const G1 = 'gananciasSoloDelLibro';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // (1) El libro.
  [G1, 'el saldo ya no sale de miSaldo', GA, 'H.conperfil ? miSaldo(userId) : Promise.resolve(null),', 'H.conperfil ? Promise.resolve({ saldo: 0, disponible: 0, retenido: 0 } as never) : Promise.resolve(null),', true],
  [G1, 'Ganancias lee driver_balances por su cuenta', GA, "from driver_ledger l where l.user_id = $1::uuid and l.kind in ('delivery_pay'", "from driver_balances b, driver_ledger l where l.user_id = $1::uuid and l.kind in ('delivery_pay'", true],
  [G1, 'una suma del libro sin decir qué asientos', GA, "from driver_ledger g where g.leg_id = l.id and g.user_id = d.user_id and g.kind = 'tip'", "from driver_ledger g where g.leg_id = l.id and g.user_id = d.user_id", true],
  [G1, 'Ganancias escribe en el libro', GA, 'async function probar(', 'const apuntar = (c: { query: (q: string) => Promise<unknown> }) => c.query("insert into driver_ledger (user_id) values (null)");\nasync function probar(', true],
  [G1, 'Ganancias actualiza una cuenta', GA, 'async function probar(', 'const tocar = (c: { query: (q: string) => Promise<unknown> }) => c.query("update driver_payouts set status = \'paid\'");\nasync function probar(', true],
  [G1, 'la vista previa se confirma (no lanza Deshacer)', GA, 'throw new Deshacer({ cargo: r.rows[0]?.cargo ?? 0 });', 'return { cargo: r.rows[0]?.cargo ?? 0 };', true],
  [G1, 'la vista previa sin transacción propia', GA, 'await tx(async (c) => {\n      const r = await c.query<{ cargo: number }>(', 'await (async (c: typeof dbQ) => {\n      const r = await c.query<{ cargo: number }>(', true],
  [G1, 'la vista previa con la llave de un cobro real', GA, "'vista:' || gen_random_uuid()::text", "'cobro:' || gen_random_uuid()::text", true],
  [G1, 'el cargo se calcula aquí, no lo pone la base', GA, 'returning fee_cents as cargo', 'returning 0 as cargo, 150 as fee_bps', true],
  // (2) La pantalla no hace cuentas.
  [G1, 'la pantalla suma el saldo', CB, 'v: money(s.saldo)', 'v: money(s.disponible + s.retenido)', true],
  [G1, 'la pantalla calcula el total de la semana', CB, 'v: money(g.semana.total)', 'v: money(g.semana.pago * 1.1)', true],
  [G1, 'la pantalla redondea', CB, 'v: money(g.semana.total)', 'v: money(Math.round(g.semana.total))', true],
  [G1, 'la pantalla reduce una lista', CB, 'v: money(g.semana.total)', 'v: money(g.viajes.reduce((a, x) => a + (x.pagoCents ?? 0), 0))', true],
  // (3) Cobrar y asentar.
  [G1, 'el cobro se pide con el token del cliente y otro monto', AC, 'cobrarAhora(u.id, Number(centavos), String(token ?? ""))', 'cobrarAhora(u.id, Number(centavos) + 100, String(token ?? ""))', true],
  [G1, 'el cobro con el usuario que manda el cliente', AC, 'cobrarAhora(u.id, Number(centavos), String(token ?? ""))', 'cobrarAhora(String(token ?? ""), Number(centavos), String(token ?? ""))', true],
  [G1, 'repCobrarAhora recibe el cargo del cliente', AC, 'export async function repCobrarAhora(centavos: number, token: string)', 'export async function repCobrarAhora(centavos: number, token: string, cargo: number)', true],
  [G1, 'otra acción cobra', AC, 'export async function repVistaCobro()', 'export async function repCobrarOtra(c: number) { const u = await quien(); return u ? cobrarAhora(u.id, c, "x") : null; }\nexport async function repVistaCobro()', true],
  [G1, 'asentar sin mirar si fue «Entregado» o «Devuelto»', AC, 'if (r.ok && (a === "delivered" || a === "returned")) await asentarEntrega(String(tramo))', 'if (r.ok) await asentarEntrega(String(tramo))', true],
  [G1, 'asentar también al aceptar', AC, 'export async function repTramoCodigo(', 'export async function repAsentar(t: string) { await asentarEntrega(t); }\nexport async function repTramoCodigo(', true],
  [G1, 'la pantalla pide el cobro por su cuenta', RP, '  const llaveCobro = useRef(nuevaLlave());', '  const llaveCobro = useRef(nuevaLlave());\n  const cobrarYa = () => cobrarAhora("u", 1, "t");', true],
  // (4) La invitación con el teléfono de la sesión.
  [G1, 'la invitación con el teléfono que manda el cliente', AC, 'export async function repInvitacion(codigo: string)', 'export async function repInvitacion(codigo: string, phone?: string)', true],
  [G1, 'la invitación sin sesión', AC, 'invitacionConTerminos(u.phone, String(codigo ?? ""))', 'invitacionConTerminos(String(codigo ?? ""), String(codigo ?? ""))', true],
  // Controles: no deben caer.
  [G1, 'control: otro texto en la nota de «en espera»', CB, 'what you can', 'what you may', false],
  [G1, 'control: un comentario que nombra la suma', GA, 'async function probar(', '// reduce( y Math.round( solo en comentario: insert into driver_ledger\nasync function probar(', false],
  [G1, 'control: la pantalla formatea otro campo del servidor', CB, 'v: money(g.semana.total)', 'v: money(g.hoy.total)', false],
  [G1, 'control: un comentario con asentarEntrega( en la pantalla', RP, '  const llaveCobro = useRef(nuevaLlave());', '  // asentarEntrega( y cobrarAhora( solo en las acciones\n  const llaveCobro = useRef(nuevaLlave());', false],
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
