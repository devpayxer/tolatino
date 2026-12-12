// Prueba al revés del encargo «paga» (9 dic, decisión BI): quién paga el viaje del independiente en un pedido (cliente, negocio, o el negocio hasta un
// monto) es dinero. Cada caso siembra el defecto de la clase (la cotización que no pisa lo que llega, la cuenta sin tope, el pedido que copia del cliente o
// se congela ya aceptado, el libro del negocio con el monto de quien llama o sin candado, un libro que se puede editar, otro archivo que escribe las tablas
// o hace la cuenta, el tope de la app distinto del de la base, el cambio sin permiso, sin motivo o con uno fijo, Cobros sin restar los viajes y la ayuda
// sin inglés) y su guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios.
// Lo que pasa con el dinero, de punta a punta en pruebas/e2e/din9paga.cjs. 9dd-6 · también driveTeLlegaConserva (keep_transfer en «Te llega» y el tope
// de la devolución tras un recobro de Drive; de punta a punta en din9dd2).
// Uso: node pruebas/alreves/alrevesPagaViaje.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const M = 'packages/db/migrations/0312_quien_paga_el_viaje.sql', M2 = 'packages/db/migrations/0313_quien_paga_carreras.sql', L = 'apps/web/lib/reparto-paga.ts', C = 'apps/web/lib/cobros.ts', A = 'apps/web/app/admin/acciones-tarifas.ts';
const T = 'apps/web/app/admin/Tarifas.tsx', AY = 'docs/ayuda/panel-quien-paga-el-viaje.md';
const G = 'pagaViajeCongelado', D = 'adminDineroConMotivo', K = 'driveTeLlegaConserva', P = 'apps/web/lib/pagos/pasarela.ts';
// 9dd-6 (tercera revisión) · devolucionEnPareja: la devolución partida se lee entera (cobros › parDevolucion); de punta a punta en din9dd2 §7.
const J = 'devolucionEnPareja', CL = 'apps/web/app/admin/acciones-colas.ts', SE = 'apps/web/lib/soporte-equipo.ts', EP = 'apps/web/lib/evento-privado.ts';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // (1) La base decide y congela.
  [G, 'la cotización deja el reparto que manda quien inserta', M, "  new.payer_rule_id := null; new.payer_mode := 'customer'; new.business_cents := 0;\n", '', true],
  [G, 'la cotización reparte también en un Envío', M, "  if new.kind = 'pedido' then\n    r := paga_viaje_regla(new.city_id);", '  if true then\n    r := paga_viaje_regla(new.city_id);', true],
  [G, 'la cuenta deja que el negocio cubra más que el viaje', M, "when 'split' then least(greatest(p_cap, 0), greatest(p_cargo, 0))", "when 'split' then greatest(p_cap, 0)", true],
  [G, 'la cotización ya no toma el reparto al insertarse', M, 'create trigger delivery_quotes_paga before insert on delivery_quotes', 'create trigger delivery_quotes_paga before update on delivery_quotes', true],
  [G, 'el pedido copia lo que manda el cliente', M2, 'new.business_cents := q.business_cents; new.customer_cents', 'new.business_cents := coalesce(new.business_cents, q.business_cents); new.customer_cents', true],
  [G, 'el pedido se congela ya aceptado', M2, "  if o.status not in ('pending', 'change_proposed') then raise exception 'viaje: el pedido ya no está por aceptar (%)', o.status; end if;\n", '', true],
  [G, 'el pedido se congela con una cotización vencida', M2, '  if q.expires_at < now() or q.purged_at is not null then raise exception', '  if q.purged_at is not null then raise exception', true],
  [G, 'el pedido toma una cotización que no sale del negocio', M2, 'st_dwithin(b.geo, q.pickup, 200)', 'b.geo is not null', true],
  [G, 'el libro del negocio toma el monto de quien llama', M2, "    new.amount_cents := s.business_cents;\n", '', true],
  [G, 'el libro devuelve sin haber cubierto', M2, "    if c.id is null then raise exception 'viaje: no hay nada que devolverle al negocio en el pedido %', new.operation_id; end if;\n", '', true],
  [G, 'el libro sin el candado del reparto (cubrir y devolver a la vez)', M2, 'where operation_id = new.operation_id for update;', 'where operation_id = new.operation_id;', true],
  [G, 'el libro cubre un pedido cancelado', M2, "    if o.status in ('declined', 'expired', 'cancelled') then raise exception 'viaje: el pedido % ya no sigue (%)', new.operation_id, o.status; end if;\n", '', true],
  [G, 'dos «cover» del mismo pedido', M, 'create unique index if not exists business_trip_ledger_uno on business_trip_ledger (operation_id, kind);', 'create index if not exists business_trip_ledger_uno on business_trip_ledger (operation_id, kind);', true],
  [G, 'el libro del negocio se puede editar', M, 'create trigger business_trip_ledger_inmutable before update or delete on business_trip_ledger', 'create trigger business_trip_ledger_inmutable before delete on business_trip_ledger', true],
  [G, 'la regla se puede truncar', M, 'create trigger delivery_payer_rules_sin_truncate before truncate', 'create trigger delivery_payer_rules_sin_truncado before truncate', true],
  [G, 'una migración le quita el trigger al reparto', M, '\ncommit;', '\ndrop trigger if exists operation_trip_splits_inmutable on operation_trip_splits;\ncommit;', true],
  [G, 'la regla sin tope en la base', M, 'cap_cents   integer not null default 0 check (cap_cents between 0 and 5000)', 'cap_cents   integer not null default 0 check (cap_cents >= 0)', true],
  // (2) Solo lib/reparto-paga.ts escribe; nadie más hace la cuenta.
  [G, 'Cobros escribe el libro del negocio', C, 'export async function cobrosPanel(negocio: string): Promise<CobrosPanel> {\n', 'export async function cobrosPanel(negocio: string): Promise<CobrosPanel> {\n  await db().query(`insert into business_trip_ledger (operation_id) values (1)`);\n', true],
  [G, 'la pantalla hace la cuenta de la base', T, '  const MP = MODO_PAGA(E2), vigente = paga?.vigente ?? null;\n', '  const MP = MODO_PAGA(E2), vigente = paga?.vigente ?? null; const _x = "select paga_viaje_negocio(1)";\n', true],
  [G, 'el libro con el monto que calcula la app', L, "'cover', 1, $2) on conflict do nothing", "'cover', $3, $2) on conflict do nothing", true],
  [G, 'el reparto del pedido con montos de la app', L, '`insert into operation_trip_splits (operation_id, quote_id) values ($1::bigint, $2::bigint)`', '`insert into operation_trip_splits (operation_id, quote_id, business_cents) values ($1::bigint, $2::bigint, 0)`', true],
  [G, 'la app borra una regla', L, 'export async function reglaPaga(ciudad: string): Promise<ReglaPaga> {\n', 'export async function reglaPaga(ciudad: string): Promise<ReglaPaga> {\n  if (ciudad === "x") await db().query(`delete from delivery_payer_rules where id = 0`);\n', true],
  // (3) Quién la cambia: permiso, ciudad, tope, motivo y auditoría.
  [G, 'el tope de la app distinto del de la base', L, 'export const TOPE_PAGA_CENTS = 5000;', 'export const TOPE_PAGA_CENTS = 50000;', true],
  [G, 'la regla de una ciudad que no es del rol', L, '  if (s.cities.length && !s.cities.includes(ciudad)) return no("Esa ciudad no es tuya.", "That city isn\'t yours.");\n  const m = String(motivo', '  const m = String(motivo', true],
  [G, 'dos cambios a la vez se pisan (sin candado)', L, "await c.query(`select pg_advisory_xact_lock(hashtext('paga:' || $1))`, [ciudad]);", 'await c.query(`select 1`);', true],
  [D, 'se cambia sin permiso', L, 'if (!s.puede("plan", "aprobar")) return no("No tienes permiso para cambiar quién paga el viaje."', 'if (!s.puede("plan", "ver")) return no("No tienes permiso para cambiar quién paga el viaje."', true],
  [D, 'se cambia sin motivo en la auditoría', L, 'after: { regla: id, modo, tope }, reason: m });', 'after: { regla: id, modo, tope }, reason: null });', true],
  [D, 'la acción manda un motivo fijo', A, 'nuevaReglaPaga(s, String(ciudad ?? ""), m, centavos, String(motivo ?? ""), vista ? String(vista) : null);', 'nuevaReglaPaga(s, String(ciudad ?? ""), m, centavos, "Cambio", vista ? String(vista) : null);', true],
  [D, 'la pantalla llama a la función sin la acción', T, '    hacer: (mot) => pagaGuardar(vista.ciudad.id, m, topeTxt, mot, vigente?.id ?? null) });', '    hacer: (mot) => pagaGuardar(vista.ciudad.id, m, topeTxt, mot, vigente?.id ?? null) }); const _y = () => nuevaReglaPaga(null);', true],
  // (4) Cobros resta los viajes; la ayuda.
  [G, 'Cobros no resta los viajes del martes', C, 'const neto = k.cobrado - k.devuelto - k.comision - viajes.neto - drive;', 'const neto = k.cobrado - k.devuelto - k.comision - drive;', true],
  // 9dd-6 (BV) · «Te llega» resta lo recobrado de DoorDash menos lo devuelto (la fórmula exacta, la consulta de la semana y el arrastre).
  [G, 'Cobros no resta lo de DoorDash', C, 'const neto = k.cobrado - k.devuelto - k.comision - viajes.neto - drive;', 'const neto = k.cobrado - k.devuelto - k.comision - viajes.neto;', true],
  [G, 'Cobros resta DoorDash dos veces', C, 'const neto = k.cobrado - k.devuelto - k.comision - viajes.neto - drive;', 'const neto = k.cobrado - k.devuelto - k.comision - viajes.neto - drive - drive;', true],
  [G, 'Cobros resta también la deuda de DoorDash (no sale de la transferencia)', C, "from drive_recoveries r, c, w where r.business_id = $1 and r.kind in ('reverse', 'return') and r.created_at at time zone c.tz >= w.ini`", "from drive_recoveries r, c, w where r.business_id = $1 and r.created_at at time zone c.tz >= w.ini`", true],
  [G, 'el arrastre semanal sin DoorDash', C, ' - coalesce(lv.via, 0) - coalesce(dd.dd, 0))::int as neto', ' - coalesce(lv.via, 0))::int as neto', true],
  // 9dd-6 (revisión de 2186245e, A) · Lo que paga To'Latino (keep_transfer) no sale de la transferencia: ni devuelto ni comisión en proporción lo cuentan.
  [K, 'Cobros cuenta como devuelto lo que pagó To\'Latino (keep_transfer)', C, 'coalesce(sum(kt.dev), 0)::int as devuelto', 'coalesce(sum(p.refunded_cents), 0)::int as devuelto', true],
  [K, 'la comisión de la semana se prorratea con todo lo devuelto', C, 'coalesce(sum(p.fee_cents::bigint * (p.amount_cents - kt.dev) / p.amount_cents), 0)::int as comision', 'coalesce(sum(p.fee_cents::bigint * (p.amount_cents - p.refunded_cents) / p.amount_cents), 0)::int as comision', true],
  [K, 'el arrastre semanal cuenta lo que pagó To\'Latino', C, 'sum(kt.dev)::bigint as dev', 'sum(p.refunded_cents)::bigint as dev', true],
  [K, 'lo que se descuenta deja de mirar keep_transfer', C, "and k.keep_transfer and k.status = 'done') kt", "and k.status = 'done') kt", true],
  // (B) Cancelar el viaje y después el pedido: el simulador topa como Stripe y la devolución va partida.
  [K, 'el simulador revierte más de lo que queda de la transferencia', P, "\n                                    and ($3::boolean or transfer_reversed_cents + ((refunded_cents - platform_refunded_cents + $2)::bigint * (captured_cents - fee_cents) / captured_cents) <= captured_cents - fee_cents)`", '`', true],
  // (B, revisión de cc21957a) Un solo punto para todos, las dos filas juntas, las dos se mandan, el caso y lo hecho por llave las cuentan.
  [K, 'tras un recobro, todo por la estándar (Stripe la rechaza)', C, '    [p.id, n - aparte, x.motivo.slice(0, 300)', '    [p.id, n, x.motivo.slice(0, 300)', true],
  [K, 'anotar ya no mira lo que cabe tras un recobro', C, 'const cabe = x.conservar ? null : await cabeEstandarTrasDrive(c, p.id);', 'const cabe = null as number | null;', true],
  [K, 'la parte que no cabe sale de la transferencia del negocio', C, "'pending', $6, true)`,\n    [p.id, aparte,", "'pending', $6, false)`,\n    [p.id, aparte,", true],
  [K, 'repetir una llave cuya parte de To\'Latino ya salió', C, "  if ((await c.query(`select 1 from refunds where idem_key = any($1::text[])`, [[x.idem, `${x.idem}-dd`]])).rowCount) return { ok: false", "  if (false) return { ok: false", true],
  [K, 'quien manda la estándar olvida su parte (-dd)', C, '  if (!o.sola) {', '  if (false) {', true],
  [K, 'la parte que no salió se calla', C, '      res = d1.ok && !d2.ok ? d2 : d1;', '      res = d1;', true],
  [K, 'el caso se cierra con cada parte', C, 'const caso = await cerrarDelCaso(c, { idem: base, parte: u.amt, total: completa ? par!.monto : null }, !!alCerrar);', 'const caso = await cerrarDelCaso(c, { idem: base, parte: u.amt, total: u.amt }, !!alCerrar);', true],
  [K, 'el candado del caso no reconoce la parte -dd', C, '  const idem = llaveBase(llave);', '  const idem = llave;', true],
  [K, 'lo hecho por llave olvida la parte -dd (Transacciones)', C, "leer = () => paresDevolucion(db(), P.map((p) => llave(p.id)));", "leer = () => paresDevolucion(db(), [x.idem]);", true],
  [K, 'un llamador hace su propio reparto', C, 'idem: x.idem, nadieMira: true });\n  if (r.ok) return { e: "hecha", monto: falta };', 'idem: x.idem, nadieMira: true, conservar: true });\n  if (r.ok) return { e: "hecha", monto: falta };', true],
  [K, 'lo que cabe no mira lo ya revertido', C, '(neto - Math.min(neto, r.rev))', '(neto)', true],
  [K, 'lo que cabe cuenta como estándar lo que pagó To\'Latino', C, "and not k.keep_transfer), 0)::int as est", "), 0)::int as est", true],
  [K, 'lo de una llave olvida su parte de To\'Latino (-dd)', C, '{ e: "fallida", monto: par.falta } : { e: "hecha", monto: par.monto };', '{ e: "fallida", monto: par.falta } : { e: "hecha", monto: par.hecho };', true],
  // (pareja, tercera revisión) Cada llamador lee el monto y el estado de la PAREJA; una parte rechazada se dice, se alerta y se termina.
  [J, 'Colas cierra el caso leyendo una sola fila (B1)', CL, 'const par = a.rf ? await cobros.parDevolucion(c, idem) : null;', "const par = a.rf ? await cobros.parDevolucion(c, idem) : null; const _uno = a.rf ? await c.query(`select amount_cents as amt from refunds where id = $1::bigint and (status = 'done' or manual_at is not null)`, [a.rf]) : null;", true],
  [J, 'Colas lee la devolución del caso por su llave, una fila (B1)', CL, 'const ya = await cobros.parDevolucion(c, idem);', 'const ya = await cobros.parDevolucion(c, idem); const _f = await c.query(`select status as st, amount_cents as amt from refunds where idem_key = $1`, [idem]);', true],
  [J, 'Colas compara el total contra una parte (el reintento legítimo se rechaza)', CL, 'if (cents > 0 && cents !== ya.monto) return E2(', 'if (cents > 0 && cents !== ya.hecho) return E2(', true],
  [J, 'Colas cierra el caso con una parte en camino o rechazada', CL, '(par && (par.estado === "done" || par.estado === "manual") ? par.monto : -1)', '(par ? par.hecho : -1)', true],
  [J, 'Colas resuelve sin monto una devolución a medias', CL, '      if (!(cents > 0)) return E2(`A la devolución de este caso le faltan', '      if (false) return E2(`A la devolución de este caso le faltan', true],
  [J, 'Soporte no mira si a la devolución le falta una parte', SE, 'aMedias = !!par0 && par0.falta > 0 && par0.camino === 0;', 'aMedias = false;', true],
  [J, 'Soporte da por fallida una devolución con parte del dinero ya en la tarjeta', SE, '    if (d.incompleta) return no(d.msg.es);\n', '', true],
  [J, 'el reintento con una parte rechazada contesta «ok» sin mover nada (H2)', C, 'if (!par.rota) return { ok: true, id: par.id, monto: par.monto', 'if (par) return { ok: true, id: par.id, monto: par.monto', true],
  [J, 'al terminarla se anota todo otra vez, no lo que falta', C, '[p.id, par.falta, x.motivo.slice(0, 300), x.por, x.actorId, par.rota.dd', '[p.id, Math.round(x.centavos), x.motivo.slice(0, 300), x.por, x.actorId, par.rota.dd', true],
  [J, 'lo que falta se anota sin su auditoría', C, '    await alGuardar?.(c, { pago: p.id, centavos: par.falta });\n', '', true],
  [J, 'la misma llave contesta el monto de una sola fila', C, 'if (!par.rota) return { ok: true, id: par.id, monto: par.monto,', 'if (!par.rota) return { ok: true, id: par.id, monto: par.partes[0]!.monto,', true],
  [J, 'quien la manda calla que quedó a medias (H2)', C, '    return parejaTras(id, res);', '    return res;', true],
  [J, 'a medias y sin alerta', C, '  await (await import("./dinero-alertas")).alertar("refund_stuck", par.rota.id,', '  if (res.ok) await (await import("./dinero-alertas")).alertar("refund_stuck", par.rota.id,', true],
  [J, 'el caso se cierra con una parte rechazada por Stripe (H1)', C, 'completa = !!par && (par.estado === "done" || par.estado === "manual");', 'completa = !!par && par.camino === 0;', true],
  [J, 'la respuesta de Soporte sale con media devolución', C, '    if (completa) await alCerrar?.(c);', '    await alCerrar?.(c);', true],
  [J, 'la fila de Soporte queda fallida con la otra parte viva', C, "      if (!(await parDevolucion(c, r.idem))) await c.query(`update support_refunds", "      await c.query(`update support_refunds", true],
  [J, 'la lectura dice «done» con una mitad rechazada', C, 'estado: camino > 0 ? "pending" : rota ? "incompleta" : uno.mano ? "manual" : "done",', 'estado: camino > 0 ? "pending" : uno.mano ? "manual" : "done",', true],
  [J, 'la lectura no ve las fallidas (su llave cambió)', C, "where split_part(r.idem_key, '~fallida-', 1) = any(array[v.base, v.base || '-dd']) order by r.id desc", "where r.idem_key = any(array[v.base, v.base || '-dd']) order by r.id desc", true],
  [J, 'lo que falta no mira lo que al cobro le queda', C, 'falta = cand ? Math.min(cand.amt, F[0]!.libre) : 0;', 'falta = cand ? cand.amt : 0;', true],
  [J, 'la parte -dd que Stripe da por fallida no resta de su caso', C, '    r.idem = llaveBase(r.idem);\n', '', true],
  [J, 'el reparto por cobro mueve dinero antes de saber si cabe todo', C, '  if (falta > 0) return { ok: false, msg: { es: `Una devolución de aquí quedó a medias', '  if (false) return { ok: false, msg: { es: `Una devolución de aquí quedó a medias', true],
  [J, 'otro archivo lee la devolución de una llave por una sola fila', EP, '  const ya = await devDeLaLlave(o.pid, idem);\n', "  const ya = await devDeLaLlave(o.pid, idem);\n  const _v = await db().query(`select status as st, amount_cents as amt from refunds where payment_id = $1::bigint and split_part(idem_key, '~fallida-', 1) = $2 order by id desc limit 1`, [o.pid, idem]);\n", true],
  [J, 'cobros lee el estado de la estándar sola por su llave', C, '  const par = await parDevolucion(c, x.idem);\n  if (par) {', '  const par = await parDevolucion(c, x.idem);\n  const _ya = await c.query(`select status as st, amount_cents as amt from refunds where idem_key = $1`, [x.idem]);\n  if (par) {', true],
  [J, 'control: otro texto en el mensaje de lo que falta', C, 'Toca otra vez para terminarla.', 'Toca de nuevo para terminarla.', false],
  [J, 'control: la suma de las devoluciones de un caso (no una fila) sigue valiendo', 'apps/web/lib/ayuda-cita.ts', "where p.operation_id = $1::bigint and r.idem_key like $2`", "where p.operation_id = $1::bigint and r.idem_key like $2 and true`", false],
  [K, 'control: otra forma de decir «sin reverso»', C, 'if (!r || r.rev <= 0 || !(r.t - r.f > 0)) return null;', 'if (!r || !(r.rev > 0) || !(r.t - r.f > 0)) return null;', false],
  [G, 'la ayuda sin inglés', AY, '\n## English\n', '\n## Inglés\n', true],
  // (5) 0313 · Las carreras, de quién es la cotización y la semana negativa.
  [G, 'cubrir sin bloquear la fila del pedido (una cancelación se cruza)', M2, "    select * into o from operations where id = new.operation_id for no key update;\n", "    select * into o from operations where id = new.operation_id;\n", true],
  [G, 'cubrir bloquea el reparto antes que el pedido (orden de candados al revés)', M2, "  if new.kind = 'cover' then\n    select * into o from operations where id = new.operation_id for no key update;\n  end if;\n", '', true],
  [G, 'devolver mira si hubo «cover» antes del candado', L, ' from operation_trip_splits s where s.operation_id = $1::bigint for update`', ' from operation_trip_splits s where s.operation_id = $1::bigint`', true],
  [G, 'devolver sin transacción (el candado se suelta enseguida)', L, 'return c ? hacer(c) : tx(hacer);', 'return hacer(c ?? (db() as unknown as PoolClient));', true],
  [G, 'el pedido toma la cotización de otra persona', M2, "  if q.created_by is null or q.created_by <> o.user_id then raise exception 'viaje: la cotización no es de quien pide'; end if;\n", '', true],
  [G, 'el pedido toma una cotización a otra dirección', M2, 'st_dwithin(a.geo, q.dropoff, 200)', 'a.geo is not null', true],
  [G, 'Cobros pierde la semana negativa', C, 'neto: Math.max(0, queda), martes: k.martes', 'neto: Math.max(0, neto), martes: k.martes', true],
  [G, 'el arrastre olvida lo que venía de antes', C, 'arrastre = Math.max(0, arrastre - x.neto);', 'arrastre = Math.max(0, -x.neto);', true],
  // Controles: no deben caer.
  [G, 'control: otra palabra en un error de la base', M2, "'viaje: la cotización no sale de este negocio'", "'viaje: la cotización no sale de ese negocio'", false],
  [G, 'control: otro texto en un mensaje de la app', L, '"Eso es lo que ya vale: no cambia nada."', '"Eso es lo que ya vale; no cambia nada."', false],
  [D, 'control: otra plantilla en la pantalla', T, 'E2("Promoción de delivery gratis", "Free delivery promotion")', 'E2("Promoción de envío gratis", "Free delivery promotion")', false],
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
