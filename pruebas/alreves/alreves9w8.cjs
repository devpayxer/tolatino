// Prueba al revés del bloque 9w-8 (4 dic; plan repartidor-envios-mandao.md §8 9w-8): Ganancias y Cuenta de la app del Repartidor. Solo textos (sin base):
// cada caso siembra el defecto de gananciasSoloDelLibro y el guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura
// siempre y los guardianes quedan limpios. Los escenarios con dinero (sin viajes, pago en tránsito, pago fallido, «Cobrar ahora», «Entregado» con asiento)
// están de punta a punta en pruebas/e2e/dlv9w8.cjs; el doble toque al interruptor, en dlv9w7. 9w-8 (revisión de Opus): sin vista previa que escriba (0274), el cargo
// que se vio se compara al cobrar, el asiento que falla deja alerta y el interruptor espera su acción (interruptorEsperaSuAccion). Segunda revisión (B1, B2):
// ningún «no» de cobrarTramo se tira, el barrido asienta lo que capturó y su red lo que quedó fuera del libro; cada interruptor tiene su pendiente y se ve ocupado.
// Uso: node pruebas/alreves/alreves9w8.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const GA = 'apps/web/lib/repartidor-ganancias.ts', CB = 'apps/web/app/repartidor/cuenta-bloques.ts', AC = 'apps/web/app/repartidor/acciones.ts', RP = 'apps/web/app/repartidor/Repartidor.tsx';
const DI = 'apps/web/lib/repartidor-dinero.ts', TB = 'apps/web/app/repartidor/turno-bloques.ts', MG = 'packages/db/migrations/0274_cobrar_ahora_lectura.sql', UI = 'packages/ui/src/panel/Bloques.tsx';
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
  [G1, 'el disparador vuelve a tener su propia fórmula del cargo', MG, 'new.fee_cents := driver_cobro_cargo(r, new.amount_cents);', 'new.fee_cents := ceil(new.amount_cents::numeric * r.cashout_bp / 10000)::integer;', true],
  [G1, 'el disparador lee la tarifa otra vez para el cargo', MG, 'new.fee_cents := driver_cobro_cargo(r, new.amount_cents);', 'new.fee_cents := driver_cobro_cargo(reparto_tarifa_vigente(a.city_id), new.amount_cents);', true],
  [G1, 'driver_cobro_ahora llama a una función que el guardián no conoce (podría escribir)', MG, '  minimo := r.cashout_min_cents;\n', '  minimo := r.cashout_min_cents; perform driver_anotar_vista(u);\n', true],
  [G1, 'driver_cobro_ahora toma un candado', MG, "select * into a from driver_stripe_accounts x where x.user_id = u;", "select * into a from driver_stripe_accounts x where x.user_id = u for update;", true],
  [G1, 'una consulta de Ganancias que declara a otra identidad (Seguridad · S-02)', GA, 'qAcceso<PagoEnCamino>({ usuario: userId }', 'qAcceso<PagoEnCamino>({ sistema: "ganancias" }', true],
  [G1, 'una consulta de Ganancias con el usuario equivocado como $1', GA, "where p.user_id = $1::uuid and p.status in ('created', 'in_transit') order by p.created_at desc, p.id desc limit 5`, [userId])", "where p.user_id = $1::uuid and p.status in ('created', 'in_transit') order by p.created_at desc, p.id desc limit 5`, [H.z])", true],
  [G1, 'una consulta de Ganancias que nombra $1::uuid sin filtrar por la persona', GA, "from driver_profiles where user_id = $1::uuid`, [userId])).rows[0] ?? null;", "from driver_profiles where $1::uuid is not null`, [userId])).rows[0] ?? null;", true],
  [G1, 'Ganancias lee con otro cliente', GA, VC, 'const otra = (c: { query: (q: string) => Promise<unknown> }) => c.query("select 1");\n' + VC, true],
  [G1, 'Ganancias toma un candado', GA, "from driver_profiles where user_id = $1::uuid`, [userId])).rows[0] ?? null;", "from driver_profiles where user_id = $1::uuid for update`, [userId])).rows[0] ?? null;", true],
  [G1, 'driver_cobro_ahora deja de ser stable', MG, 'language plpgsql stable as $$\ndeclare a driver_stripe_accounts; r delivery_rates; tz text; hoy integer; disp bigint; m bigint; m2 bigint;', 'language plpgsql as $$\ndeclare a driver_stripe_accounts; r delivery_rates; tz text; hoy integer; disp bigint; m bigint; m2 bigint;', true],
  [G1, 'driver_cobro_ahora escribe', MG, '  minimo := r.cashout_min_cents;\n', '  minimo := r.cashout_min_cents; insert into audit_entries (actor_kind, action) values (\'system\', \'x\');\n', true],
  [G1, 'viajesDe sin tope de fechas', GA, " and coalesce(l.returned_at, l.delivered_at) >= now() - interval '90 days'", '', true],
  // (2) La pantalla no hace cuentas.
  [G1, 'la pantalla suma el saldo', CB, 'v: money(s.saldo)', 'v: money(s.disponible + s.retenido)', true],
  [G1, 'la pantalla calcula el total de la semana', CB, 'v: money(g.semana.total)', 'v: money(g.semana.pago * 1.1)', true],
  [G1, 'la pantalla redondea', CB, 'v: money(g.semana.total)', 'v: money(Math.round(g.semana.total))', true],
  [G1, 'la pantalla reduce una lista', CB, 'v: money(g.semana.total)', 'v: money(g.viajes.reduce((a, x) => a + (x.pagoCents ?? 0), 0))', true],
  [G1, 'Repartidor.tsx calcula un total de dinero', RP, '  const llaveCobro = useRef(nuevaLlave());', '  const llaveCobro = useRef(nuevaLlave());\n  const totalMostrado = Math.round(gan ? gan.semana.total * 1.1 : 0);', true],
  [G1, 'Repartidor.tsx suma monto y cargo por su cuenta', RP, '  const llaveCobro = useRef(nuevaLlave());', '  const llaveCobro = useRef(nuevaLlave());\n  const sumaVista = cobroAhora && cobroAhora.ok ? cobroAhora.monto + cobroAhora.cargo : null;', true],
  [G1, 'Repartidor.tsx formatea con toFixed', RP, '  const llaveCobro = useRef(nuevaLlave());', '  const llaveCobro = useRef(nuevaLlave());\n  const textoVista = cobroAhora && cobroAhora.ok ? String((cobroAhora.monto / 100).toFixed(2)) : "";', true],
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
  [G1, 'asentar se traga el fallo', AC, '.catch((e) => alertarAsiento(String(tramo), `asiento-tramo:${tramo}`, ', '.catch(() => 0).then((e) => alertarAsiento(String(tramo), `asiento-tramo:${tramo}`, ', true],
  [G1, 'la alerta del asiento ya no se deja', DI, 'await (await import("./dinero-alertas")).alertarOReabrir("gateway_review", sujeto, ', 'await (await import("./dinero-alertas")).registrar("gateway_review", sujeto, ', true],
  [G1, 'la alerta del asiento lanza', DI, '} catch (x) { console.error(`[asiento] tramo', '} finally { console.error(`[asiento] tramo', true],
  // (3b) B1: ningún «no» de cobrarTramo se tira; lo capturado llega al libro.
  [G1, 'asentarEntrega vuelve a tirar el «no» de la propina', DI, 'await cobrarPropina(p.id, drv, t);', 'await cobrarTramo(p.id, drv);', true],
  [G1, 'la propina que no se cobró no alerta', DI, 'await alertarAsiento(tramo, `cobro-tramo:${cobro}`, ', 'void (tramo, `cobro-tramo:${cobro}`, ', true],
  [G1, 'la propina «sin respuesta» se da por perdida (alerta y nadie la reintenta: o al revés, no se mira)', DI, 'if (e?.st === "held" && /^cobrar:/.test(e.fc ?? "")) return false;\n  // 9w-12', 'if (e?.st) return false;\n  // 9w-12', true],
  [G1, 'el barrido captura y no asienta (el hueco de 9w-2)', DI, 'if (r.ok) { await asentarYCerrar(x.tramo); return; }', 'if (r.ok) return;', true],
  [G1, 'el barrido tira el resultado de la captura', DI, 'const r = await cobrarTramo(x.id, x.drv);', 'await cobrarTramo(x.id, x.drv); const r = { ok: true as const };', true],
  [G1, 'el barrido no alerta el «no» de la captura', DI, 'await alertarAsiento(x.tramo, `cobro-tramo:${x.id}`', 'console.error(x.tramo, `cobro-tramo:${x.id}`', true],
  // 9w-12 · El texto de la RED (con su ledger_tried_at): la consulta de los tramos cancelados también mira el libro.
  [G1, 'la red del barrido deja de mirar el libro', DI, "make_interval(mins => $1::int))\n        and not exists (select 1 from driver_ledger g where g.idempotency_key = 'cargo:' || c.id)", "make_interval(mins => $1::int))\n        and c.updated_at < now()", true],
  [G1, 'la red asienta lo de un tramo que sigue en camino', DI, "        and (c.kind in ('cancel', 'return') or l.status in ('delivered', 'returned')) order by c.id", "        order by c.id", true],
  [G1, 'el barrido ya no llama a la red', DI, '  await capturasTramoAlLibro(B);\n', '\n', true],
  // 4 dic (revisión 3 de 9w-8, M1) · la propina retenida sin intento y la alerta que se cerraba encima de ella.
  [G1, 'la red cierra la alerta del tramo con la propina todavía retenida', DI, "  if (n && !(await db().query(`select 1 from leg_charges where leg_id = $1::bigint and kind = 'tip' and status = 'held' limit 1`, [tramo])).rowCount)\n", '  if (n)\n', true],
  [G1, 'la red vuelve a cerrar la alerta por su cuenta', DI, '    try { await asentarYCerrar(x.tramo); } catch', '    try { if (await asentarSiToca(x.tramo)) await (await import("./dinero-alertas")).cerrarAlertaSola("gateway_review", `asiento-tramo:${x.tramo}`, { es: "", en: "" }); } catch', true],
  [G1, 'el barrido deja la propina retenida sin intento (nadie la cobra)', DI, '  await B.cada(props, (x) => `propina ${x.id}`, async (x) => { if (x.drv && await cobrarPropina(x.id, x.drv, x.tramo)) await asentarYCerrar(x.tramo); });\n', '', true],
  [G1, 'el barrido cobra también la propina que se está soltando', DI, "where c.kind = 'tip' and c.status = 'held' and c.failure_code is null and c.pi is not null", "where c.kind = 'tip' and c.status = 'held' and c.pi is not null", true],
  [G1, 'el barrido cobra la propina de un tramo que sigue en camino', DI, "     where c.kind = 'tip' and c.status = 'held' and c.failure_code is null and c.pi is not null and l.status_at < now() - interval '5 minutes'\n       and l.status in ('delivered', 'returned')", "     where c.kind = 'tip' and c.status = 'held' and c.failure_code is null and c.pi is not null and l.status_at < now() - interval '5 minutes'\n       and l.status is not null", true],
  [G1, 'asentar también en otra acción', AC, 'export async function repTramoCodigo(', 'export async function repAsentar(t: string) { await asentarEntrega(t); }\nexport async function repTramoCodigo(', true],
  [G1, 'la pantalla pide el cobro por su cuenta', RP, '  const llaveCobro = useRef(nuevaLlave());', '  const llaveCobro = useRef(nuevaLlave());\n  const cobrarYa = () => cobrarAhora("u", 1, "t");', true],
  [G1, 'vuelve repVistaCobro (una acción que nadie usa)', AC, 'export async function repMovimientos(', 'export async function repVistaCobro() { return null; }\nexport async function repMovimientos(', true],
  // (4) La invitación con el teléfono de la sesión.
  [G1, 'la invitación con el teléfono que manda el cliente', AC, 'export async function repInvitacion(codigo: string)', 'export async function repInvitacion(codigo: string, phone?: string)', true],
  [G1, 'la invitación sin sesión', AC, 'invitacionConTerminos(u.phone, String(codigo ?? ""))', 'invitacionConTerminos(String(codigo ?? ""), String(codigo ?? ""))', true],
  // (A4) El interruptor espera su acción.
  [G2, 'el interruptor manda lo contrario sin esperar su acción anterior', TB, 'onTg: () => { if (!a.ocupadas[f.id]) a.fuente(f.id, !(f.receiving && f.puede)); }', 'onTg: () => a.fuente(f.id, !(f.receiving && f.puede))', true],
  [G2, 'el interruptor manda un ternario sin «!» y sin esperar', TB, 'onTg: () => { if (!a.ocupadas[f.id]) a.fuente(f.id, !(f.receiving && f.puede)); }', 'onTg: () => a.fuente(f.id, f.receiving && f.puede ? false : true)', true],
  [G2, 'el interruptor por referencia (no se ve si espera)', TB, 'onTg: () => { if (!a.ocupadas[f.id]) a.fuente(f.id, !(f.receiving && f.puede)); }', 'onTg: alternar(f)', true, '  const on = t.enLinea,', '  const alternar = (f: Turno["fuentes"][number]) => () => a.fuente(f.id, !(f.receiving && f.puede));\n  const on = t.enLinea,'],
  [G2, 'el interruptor espera el pendiente de TODA la pantalla (no el suyo)', TB, 'onTg: () => { if (!a.ocupadas[f.id]) a.fuente(f.id, !(f.receiving && f.puede)); }', 'onTg: () => { if (!a.pend) a.fuente(f.id, !(f.receiving && f.puede)); }', true],
  // 4 dic (revisión 3 de 9w-8, m7) · el if vacío o con la acción después: empieza bien y no protege.
  [G2, 'el if del pendiente vacío y la acción fuera', TB, 'onTg: () => { if (!a.ocupadas[f.id]) a.fuente(f.id, !(f.receiving && f.puede)); }', 'onTg: () => { if (!a.ocupadas[f.id]) {} a.fuente(f.id, !(f.receiving && f.puede)); }', true],
  [G2, 'el if del pendiente protege otra cosa y la acción va después', TB, 'onTg: () => { if (!a.ocupadas[f.id]) a.fuente(f.id, !(f.receiving && f.puede)); }', 'onTg: () => { if (!a.ocupadas[f.id]) void 0; a.fuente(f.id, !(f.receiving && f.puede)); }', true],
  [G2, 'el interruptor no se ve ocupado', TB, 'tgBusy: !!a.ocupadas[f.id], ', '', true],
  [G2, 'se ve ocupado con otro pendiente del que espera', TB, 'tgBusy: !!a.ocupadas[f.id], ', 'tgBusy: !!a.ocupadas["x"], ', true],
  [G2, 'la acción no guarda su pendiente síncrono', RP, '        if (fuenteEnCurso.current.has(id)) return;\n', '', true],
  [G2, 'el pendiente no se pinta', RP, '      ocupadas: fuentePend,', '      ocupadas: {},', true],
  [G2, 'el turno nuevo borra lo que sigue en camino', RP, 'useEffect(() => { setFuenteOpt((o) => Object.fromEntries(Object.entries(o).filter(([id]) => fuenteEnCurso.current.has(id)))); }, [turno]);', 'useEffect(() => { setFuenteOpt({}); }, [turno]);', true],
  [G2, 'el interruptor del sistema ignora tgBusy al tocarlo', UI, '    if (busy || llave.current || !onTg) return;', '    if (llave.current || !onTg) return;', true],
  [G2, 'el interruptor del sistema no pone su candado antes de llamar a onTg (W4)', UI, '    llave.current = true; setEspera(true);\n', '    setEspera(true);\n', true],
  [G2, 'el candado del interruptor nunca se suelta al llegar el valor nuevo (W4)', UI, '  useEffect(() => { soltar(); }, [on]);', '  useEffect(() => { /* nada */ }, [on]);', true],
  [G2, 'el interruptor del sistema suelto, sin candado (W4)', UI, '{tg ? <Interruptor on={!!x.tgOn} label={x.t} busy={x.tgBusy} onTg={x.onTg} /> : null}', '{tg ? <span role="switch" aria-checked={!!x.tgOn} onClick={() => x.onTg?.()} /> : null}', true],
  [G2, 'el interruptor del sistema no dice aria-busy', UI, ' aria-busy={ocupado || undefined}', '', true],
  [G2, 'la pantalla pinta el interruptor con las props viejas', RP, 'f.id in fuenteOpt ? { ...f, receiving: fuenteOpt[f.id]! } : f', 'f', true],
  [G2, 'lo tocado no se deshace si la acción falla', RP, 'if (!r || !r.ok) { setFuenteOpt((o) => { const n = { ...o }; delete n[id]; return n; });', 'if (!r || !r.ok) {', true],
  [G2, 'lo tocado nunca se limpia con el turno nuevo', RP, 'useEffect(() => { setFuenteOpt((o) => Object.fromEntries(Object.entries(o).filter(([id]) => fuenteEnCurso.current.has(id)))); }, [turno]);', '', true],
  [G2, 'otro interruptor de la app con el mismo patrón', TB, '  const on = t.enLinea,', '  const otroTg = { onTg: () => a.fuente("x", !t.enLinea) };\n  const on = t.enLinea,', true],
  // Controles: no deben caer.
  [G1, 'control: otro texto en la nota de «en espera»', CB, 'what you can', 'what you may', false],
  [G1, 'control: un comentario que nombra la suma', GA, VC, '// reduce( y Math.round( solo en comentario: insert into driver_ledger\n' + VC, false],
  [G1, 'control: la pantalla formatea otro campo del servidor', CB, 'v: money(g.semana.total)', 'v: money(g.hoy.total)', false],
  [G1, 'control: un comentario con asentarEntrega( en la pantalla', RP, '  const llaveCobro = useRef(nuevaLlave());', '  // asentarEntrega( y cobrarAhora( solo en las acciones\n  const llaveCobro = useRef(nuevaLlave());', false],
  [G2, 'control: otro texto del interruptor', TB, 'E2("Pedidos independientes", "Independent orders")', 'E2("Pedidos de To\'Latino", "To\'Latino orders")', false],
  ['llamadasDePedidoEnElAdmin', 'las llamadas de un pedido sin pedir el permiso (W4)', 'apps/web/lib/llamada-pedidos-admin.ts', 'if (!s.puede("tx", "ver") || !NUM_REPARTO.test(String(numero ?? ""))) return null;', 'if (!NUM_REPARTO.test(String(numero ?? ""))) return null;', true],
  ['llamadasDePedidoEnElAdmin', 'la consulta de las llamadas deja salir la huella del que llama (W4)', 'apps/web/lib/llamada-pedidos-admin.ts', 'm.end_reason as motivo', 'm.end_reason as motivo, m.caller_hash as huella', true],
  ['llamadasDePedidoEnElAdmin', 'las llamadas de un pedido sin el filtro de ciudades del rol (W4)', 'apps/web/lib/llamada-pedidos-admin.ts', 'from masked_calls m where m.order_id = $1::bigint and (cardinality($2::text[]) = 0 or m.city_id = any($2::text[]))', 'from masked_calls m where m.order_id = $1::bigint', true],
  ['llamadasDePedidoEnElAdmin', 'la consulta deja salir quién llamó (caller_user) (W4)', 'apps/web/lib/llamada-pedidos-admin.ts', 'm.end_reason as motivo', 'm.end_reason as motivo, m.caller_user as quien', true],
  ['interruptorEsperaSuAccion', 'el interruptor sin tope de seguridad de 15 s (W4)', UI, '    tope.current = setTimeout(soltar, 15000);', '    tope.current = null;', true],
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
