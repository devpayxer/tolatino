// Prueba al revés del encargo 9dd-2 (11 dic; BN y BO; plan docs/diseno/plan/doordash-drive.md §4.2–§4.9): el DINERO de DoorDash Drive. Cada caso siembra un
// defecto de la clase y su guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios.
// Las cuatro familias que pidió el encargo:
//   · DOBLE REVERSO: sin el índice único, un reverso al aceptar (antes del cierre), por otro camino (application_fee, otra reversión) o desde otro archivo.
//   · PROPINA CON COMISIÓN: la comisión del pedido sobre subtotal + propina; el recobro sin la propina entera; DoorDash con otra propina; propina después.
//   · EL CLIENTE PAGA DISTINTO DE LO QUE VIO: el cargo de entrega del cliente, sin exigir la regla que vio, la base sin comprobar la cuenta.
//   · UNA REGLA NUEVA MUEVE UN PEDIDO VIEJO: sin congelar el cargo y la propina, el reparto editable, el cierre con la regla de hoy.
// Lo que pasa con el dinero, de punta a punta (con la base de verdad): pruebas/e2e/din9dd2.cjs.
// Uso: node pruebas/alreves/alrevesDriveDinero.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const MP = require('../lib/ultima-fn.cjs').archivoUltimaFn('drive_puede_negocio');
const M1 = 'packages/db/migrations/0421_drive_reglas.sql', M2 = 'packages/db/migrations/0422_drive_entregas.sql', M3 = 'packages/db/migrations/0423_drive_dinero.sql', M5 = 'packages/db/migrations/0432_drive_parte_devolucion.sql'; // 0432 redefine drive_recoveries_antes, drive_recovery_results_antes y refunds_conserva_drive
const D = 'apps/web/lib/drive-dinero.ts', K = 'apps/web/lib/drive-dinero-calculo.ts', P = 'apps/web/lib/pedir.ts', C = 'apps/web/lib/cobros.ts';
const U = 'driveRecobroUnCamino', T = 'drivePropinaIntegra', L = 'driveLibroSoloInsercion', S = 'drivePrecioDelServidor';
const MFN = require('../lib/ultima-fn.cjs').archivoUltimaFn('refunds_conserva_drive'); // la última definición (23 dic: 0818)
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // Doble reverso y un solo camino.
  [U, 'doble reverso: sin el índice único de un reverso por pedido', M3, "create unique index if not exists drive_recoveries_un_reverso on drive_recoveries (operation_id) where kind = 'reverse';", "create index if not exists drive_recoveries_un_reverso on drive_recoveries (operation_id) where kind = 'reverse';", true],
  [U, 'doble reverso: el recobro ya no espera al cierre (reverso al aceptar y otro al reintentar)', M5, "  if not exists (select 1 from drive_closures k where k.delivery_id = d.id) then\n    raise exception 'drive: el recobro va con el cierre de la entrega'", "  if false then\n    raise exception 'drive: el recobro va con el cierre de la entrega'", true],
  [U, 'se recobra más de lo que DoorDash cobró', M5, ' + new.amount_cents > drive_cobrado_entrega(d.id) then', ' + new.amount_cents > drive_cobrado_entrega(d.id) + 100000 then', true],
  [U, 'el recobro por application_fee', D, 'const meta = { tl_drive: r.idem, operation_id: opId },', 'const meta = { tl_drive: r.idem, operation_id: opId, application_fee: String(r.n) },', true],
  [U, 'otro archivo recobra al negocio', C, 'export async function cobrarOperacion(opId: string)', 'export const recobrarDrive = (pi: string, n: number) => pasarela.revertirCobro(pi, n, "x");\nexport async function cobrarOperacion(opId: string)', true],
  [U, 'keep_transfer sin reverso previo', MFN, "  if new.keep_transfer and not exists (select 1 from payments p join drive_recoveries r on r.operation_id = p.operation_id and r.kind = 'reverse' where p.id = new.payment_id) then", '  if false then', true],
  // Dos créditos de DoorDash no devuelven N dos veces (B1).
  [U, 'dos créditos devuelven N cada uno (la cuenta no resta lo ya devuelto)', K, 'cubreNegocio(costo, cliente) - devuelto, tomado - devuelto', 'cubreNegocio(costo, cliente), tomado - devuelto', true],
  [U, 'dos créditos devuelven N cada uno (la base no suma lo ya devuelto)', M5, '  if new.amount_cents > greatest(0, d.fee_cents + d.tax_cents - s.customer_cents) - devuelto then', '  if new.amount_cents > greatest(0, d.fee_cents + d.tax_cents - s.customer_cents) then', true],
  [U, 'el crédito se calcula con lo vivo en vez de lo ya devuelto', D, 'devolverAlNegocio(n, k.costo, k.cliente, k.tomado, k.devuelto)', 'devolverAlNegocio(n, k.costo, k.cliente, k.tomado - k.devuelto, 0)', true],
  // M1: pasadas las horas de la llave, no se repite a ciegas.
  [U, 'M1: la llave del reverso no vence (se repite con ella para siempre)', D, '    if (r.horas >= H && (r.kind === "reverse" ? r.pi : r.acct)) {', '    if (false && r.horas >= H) {', true],
  [U, 'M1: pasada la llave se manda con otra sin preguntar a Stripe', D, '      if (b.hallado) { await hecho(', '      if (false) { await hecho(', true],
  [U, 'M1: la consulta no contesta y se manda igual', D, '      if (!b.ok) { pendientes++; continue; }', '      if (!b.ok) { b; }', true],
  [U, 'M1: las horas de la llave pasan de las 24 h de Stripe', D, 'export const HORAS_LLAVE_DRIVE = 20;', 'export const HORAS_LLAVE_DRIVE = 30;', true],
  // M2: dos corridas a la vez.
  [U, 'M2: el «hecho» de la segunda corrida revienta con 23505', D, "values ($1::bigint, 'done', $2)`, [id, sid]).catch(yaHecho);", "values ($1::bigint, 'done', $2)`, [id, sid]);", true],
  [U, 'M2: la nota de Ayuda revienta con 23505 después de devolver', D, "[x.entrega, n, `drive-ayuda-${x.idem}`, x.actorId, m]).catch(yaHecho);", "[x.entrega, n, `drive-ayuda-${x.idem}`, x.actorId, m]);", true],
  [U, 'M2: «ya hecho» se traga cualquier error', D, 'const yaHecho = (e: unknown) => { if ((e as { code?: string })?.code !== "23505") throw e; };', 'const yaHecho = (e: unknown) => { void e; };', true],
  [U, 'M2: el mismo crédito otra vez dice que devolvió', D, '      if (nuevo && ((k.closing', '      if (((k.closing', true],
  [U, 'M7: el crédito por una entrega perdida se queda con To\'Latino (el negocio pagó y no recibe lo que cubrió)', D, ' || k.closing === "lost")) {', ')) {', true],
  // M5: lo menor del recobro.
  [U, 'M5: los resultados del recobro sin ciudad', M5, "  new.city_id := r.city_id; new.created_at := now();", "  new.created_at := now();", true],
  [U, 'M5: el barrido sin su índice', M3, "create index if not exists drive_recoveries_por_mandar on drive_recoveries (created_at) where kind in ('reverse', 'return');", "", true],
  [U, 'M5: un pedido entregado se cierra como perdido', M3, "(d.picked_up_at is null or d.status not in ('cancelled', 'returned'))", "d.picked_up_at is null", true],
  [U, 'M5: el crédito de DoorDash con la llave del cierre (choca con drive-credit-<entrega>)', D, "`drive-dd-credit-${x.ref}`", "`drive-credit-${x.ref}`", true],
  [U, 'M5: lo que DoorDash se quedó con el pedido vivo queda sin dueño', K, '{ if (queda) { plan.absorbe = queda; plan.libro.push({ kind: "absorbed", centavos: queda }); } return plan; }', '{ return plan; }', true],
  // M6: la vuelta, los primeros 60 días.
  [U, 'M6: la vuelta la pone To\'Latino para siempre', K, 'if (d.vueltaAbsorbe) { plan.libro.push', 'if (true) { plan.libro.push', true],
  [U, 'M6: los 60 días escritos en el código en vez de salir de la base', D, 'drive_vuelta_absorbe(d.city_id, coalesce(d.returned_at, now())) as absorbe', 'true as absorbe', true],
  [U, 'M6: el día de inicio lo pone quien escribe (se puede atrasar)', M2, "  new.started_at := now(); new.created_at := now();", "  new.created_at := now();", true],
  [U, 'M6: 90 días en vez de 60', M3, "p_at < s.started_at + interval '60 days'", "p_at < s.started_at + interval '90 days'", true],
  [L, 'M6: el inicio de la ciudad se puede editar', M2, 'create trigger drive_city_starts_inmutable before update or delete on drive_city_starts', 'create trigger drive_city_starts_inmutable before delete on drive_city_starts', true],
  // BP: los de solo servicios no encienden DoorDash.
  [S, 'BP: un negocio de servicios con «pedidos» encendido enciende DoorDash (la categoría no se mira)', MP, "where b.id = p_business and c.allowed_modules ? 'pedidos' and 'pedidos' = any (b.modules_on)", "where b.id = p_business and 'pedidos' = any (b.modules_on)", true],
  [S, 'BP: cualquier negocio enciende DoorDash', M1, "  if new.drive_mode <> 'off' and not drive_puede_negocio(b.id) then", "  if false then", true],
  [S, 'BP: la clave de las cocinas de casa al revés (encendida las deja, apagada las saca)', MP, "and not (drive_cocina_casa(b.id) and flag_en_ciudad('reparto.drive_sin_cocinas_casa', b.city_id))", "and not (drive_cocina_casa(b.id) and not flag_en_ciudad('reparto.drive_sin_cocinas_casa', b.city_id))", true],
  [S, 'BP: la clave de las cocinas de casa no se mira', MP, "and not (drive_cocina_casa(b.id) and flag_en_ciudad('reparto.drive_sin_cocinas_casa', b.city_id))", "and true", true],
  [S, 'BP: la regla del negocio saca a las cocinas de casa con la clave APAGADA', M1, "  if new.drive_mode <> 'off' and drive_cocina_casa(b.id) and flag_en_ciudad('reparto.drive_sin_cocinas_casa', b.city_id) then", "  if new.drive_mode <> 'off' and drive_cocina_casa(b.id) and not flag_en_ciudad('reparto.drive_sin_cocinas_casa', b.city_id) then", true],
  [S, 'BP: la regla guardada rige aunque el negocio ya no pueda llevar DoorDash (reglaDriveDe)', D, "and r.city_id = $2 and drive_puede_negocio($1)`", "and r.city_id = $2`", true],
  [S, 'BP: la base congela Drive aunque el negocio ya no pueda llevarlo', M2, "  if not drive_puede_negocio(o.business_id) then raise exception", "  if false then raise exception", true],
  [U, 'el crédito devuelve N aunque Ayuda devolvió poco al cliente', D, '        if (k.closing === "delivered") alNegocio = Math.min(alNegocio, Math.max(0, k.ayuda - k.devuelto));', '', true],
  // Propina con comisión.
  [T, 'la propina paga comisión (subtotal + propina)', P, 'total, subtotal: sub - desc, pm, userId', 'total, subtotal: sub - desc + propina, pm, userId', true],
  [T, 'el recobro sin la propina entera', K, 'export const recobroDe = (costo: number, propina: number) => costo + propina;', 'export const recobroDe = (costo: number, propina: number) => costo + Math.floor(propina * 0.9);', true],
  [T, 'DoorDash acepta otra propina que la del pedido', M2, '      if new.tip_cents <> s.tip_cents then', '      if false then', true],
  [T, 'propina después con DoorDash', M3, "  if new.kind = 'tip' and exists (select 1 from drive_deliveries d where d.operation_id = new.operation_id and d.accepted_at is not null) then", '  if false then', true],
  // El cliente paga distinto de lo que vio.
  [S, 'el cargo de entrega lo pone el cliente', P, '{ RD = R0; envio = cargoDrive(RD, sub); }', '{ RD = R0; envio = Number(p.envio ?? cargoDrive(RD, sub)); }', true],
  [S, 'no se exige la regla que vio el cliente', P, 'if (!reglaDriveVistaVale(p.reglaEntrega, RD ? claveDrive(RD) : null)) {', 'if (false) {', true],
  [S, 'B2: solo se compara la regla del negocio (un mínimo de la ciudad cambiado pasa)', P, 'reglaDriveVistaVale(p.reglaEntrega, RD ? claveDrive(RD) : null)', 'reglaDriveVistaVale(p.reglaEntrega, RD ? RD.regla : null)', true],
  [S, 'B2: la clave no lleva los límites de la ciudad', K, 'export const claveDrive = (R: { regla: string; limites: string | null }) => `${R.regla}:${R.limites ?? "0"}`;', 'export const claveDrive = (R: { regla: string; limites: string | null }) => `${R.regla}`;', true],
  [S, 'B2: la base sobrescribe los límites en vez de exigir los que vio el cliente', M2, '  if new.limits_rule_id is distinct from l.regla_id then raise exception', '  new.limits_rule_id := l.regla_id; if false then raise exception', true],
  [S, 'B2: se congela sin decir qué límites vio el cliente', D, '[opId, R.regla, R.limites]', '[opId, R.regla, null]', true],
  [S, 'la base no comprueba que el pedido cobra LA cuenta', M2, '  if o.delivery_cents <> cargo then', '  if false then', true],
  [S, 'la base congela con otra regla que la que rige', M2, '  if new.rule_id is distinct from r.id then', '  if false then', true],
  // Una regla nueva mueve un pedido viejo.
  [S, 'una regla nueva mueve el cargo o la propina de un pedido hecho', M2, 'create trigger operations_drive_fijo before update of delivery_cents, tip_cents on operations', 'create trigger operations_drive_fijo before update of tip_cents on operations', true],
  [S, 'el cierre usa la regla de hoy', D, '      const p = await cobroDe(c, d.op);', "      const p = await cobroDe(c, d.op); await c.query(`select drive_regla_negocio('x')`);", true],
  [L, 'el reparto congelado se puede editar', M2, 'create trigger operation_drive_splits_inmutable before update or delete on operation_drive_splits', 'create trigger operation_drive_splits_inmutable before delete on operation_drive_splits', true],
  [L, 'el libro con DoorDash se puede editar', M3, 'create trigger drive_ledger_inmutable before update or delete on drive_ledger', 'create trigger drive_ledger_inmutable before delete on drive_ledger', true],
  [L, 'la app corrige un asiento en vez de agregar otro', D, '/* El barrido: los pedidos con un recobro sin respuesta', "export const corregir = (id: string) => db().query(`update drive_ledger set amount_cents = 0 where id = $1`, [id]);\n/* El barrido: los pedidos con un recobro sin respuesta", true],
  // Controles: no deben caer.
  [U, 'control: otra palabra en un error de la base', M5, "'drive: no se devuelve más de lo recobrado'", "'drive: no se devuelve más de lo que se recobró'", false],
  [T, 'control: otra palabra en un comentario de la cuenta', K, 'redondeo a la mitad hacia arriba', 'redondeado a la mitad hacia arriba', false],
  [S, 'control: otro texto en el mensaje al cliente', P, '"El cargo de entrega cambió. Revisa el total antes de enviar."', '"El cargo de entrega cambió: revisa el total antes de enviar."', false],
];
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
console.log('\nCada guardián caza su defecto');
for (const [g, forma, f, a, b, debeCaer] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  ok(r[0] === debeCaer, `${g} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
