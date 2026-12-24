// Prueba al revés del encargo «paga» (9 dic, decisión BI): quién paga el viaje del independiente en un pedido (cliente, negocio, o el negocio hasta un
// monto) es dinero. Cada caso siembra el defecto de la clase (la cotización que no pisa lo que llega, la cuenta sin tope, el pedido que copia del cliente o
// se congela ya aceptado, el libro del negocio con el monto de quien llama o sin candado, un libro que se puede editar, otro archivo que escribe las tablas
// o hace la cuenta, el tope de la app distinto del de la base, el cambio sin permiso, sin motivo o con uno fijo, Cobros sin restar los viajes y la ayuda
// sin inglés) y su guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios.
// Lo que pasa con el dinero, de punta a punta en pruebas/e2e/din9paga.cjs. 9dd-6 · también driveTeLlegaConserva (keep_transfer en «Te llega» y el tope
// de la devolución tras un recobro de Drive; de punta a punta en din9dd2).
// 0432 · y devolucionUnaTrasDrive: tras un reverso de Drive, UNA devolución que paga To'Latino con la parte del negocio anotada con ella (din9dd2 §6 y §7).
// Uso: node pruebas/alreves/alrevesPagaViaje.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const M = 'packages/db/migrations/0312_quien_paga_el_viaje.sql', M2 = 'packages/db/migrations/0313_quien_paga_carreras.sql', L = 'apps/web/lib/reparto-paga.ts', C = 'apps/web/lib/cobros.ts', A = 'apps/web/app/admin/acciones-tarifas.ts';
const T = 'apps/web/app/admin/Tarifas.tsx', AY = 'docs/ayuda/panel-quien-paga-el-viaje.md';
const G = 'pagaViajeCongelado', D = 'adminDineroConMotivo', K = 'driveTeLlegaConserva', P = 'apps/web/lib/pagos/pasarela.ts', U = 'devolucionUnaTrasDrive', PC = 'apps/web/app/panel/Cobros.tsx', DD = 'apps/web/lib/drive-dinero.ts', M5 = 'packages/db/migrations/0432_drive_parte_devolucion.sql';
const MFN = require('../lib/ultima-fn.cjs').archivoUltimaFn('refunds_conserva_drive'); // la última definición (23 dic: 0818)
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
  [G, 'Cobros escribe el libro del negocio', C, 'export async function cobrosPanel(negocio: string, mira: string | null = null): Promise<CobrosPanel> {\n', 'export async function cobrosPanel(negocio: string, mira: string | null = null): Promise<CobrosPanel> {\n  await db().query(`insert into business_trip_ledger (operation_id) values (1)`);\n', true],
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
  [D, 'la acción manda un motivo fijo', A, 'nuevaReglaPaga(s, String(ciudad ?? ""), m, centavos, String(motivo ?? ""), vista ? String(vista) : null, confirmado);', 'nuevaReglaPaga(s, String(ciudad ?? ""), m, centavos, "Cambio", vista ? String(vista) : null, confirmado);', true],
  [D, 'la pantalla llama a la función sin la acción', T, '    hacer: ((dos) => (mot) => dos((ok) => conRedAdm(() => pagaGuardar(vista.ciudad.id, m, topeTxt, mot, vigente?.id ?? null, ok), E2("", "x") === "x")))(confirmaAlRepetir()) });', '    hacer: ((dos) => (mot) => dos((ok) => conRedAdm(() => pagaGuardar(vista.ciudad.id, m, topeTxt, mot, vigente?.id ?? null, ok), E2("", "x") === "x")))(confirmaAlRepetir()) }); const _y = () => nuevaReglaPaga(null);', true],
  // (4) Cobros resta los viajes; la ayuda.
  [G, 'Cobros no resta los viajes del martes', C, 'const neto = k.cobrado - k.devuelto - k.comision - viajes.neto - drive;', 'const neto = k.cobrado - k.devuelto - k.comision - drive;', true],
  // 9dd-6 (BV) · «Te llega» resta lo recobrado de DoorDash menos lo devuelto (la fórmula exacta, la consulta de la semana y el arrastre).
  [G, 'Cobros no resta lo de DoorDash', C, 'const neto = k.cobrado - k.devuelto - k.comision - viajes.neto - drive;', 'const neto = k.cobrado - k.devuelto - k.comision - viajes.neto;', true],
  [G, 'Cobros resta DoorDash dos veces', C, 'const neto = k.cobrado - k.devuelto - k.comision - viajes.neto - drive;', 'const neto = k.cobrado - k.devuelto - k.comision - viajes.neto - drive - drive;', true],
  [G, 'Cobros resta también la deuda de DoorDash (no sale de la transferencia)', C, "from drive_recoveries r, c, w where r.business_id = $1 and (r.kind in ('reverse', 'return') or (r.kind = 'refund_share' and (exists (select 1 from drive_recovery_results z where z.recovery_id = r.id and z.outcome = 'done') or (exists (select 1 from refunds k where k.id = r.refund_id and k.status = 'done') and not exists (select 1 from drive_recovery_results z where z.recovery_id = r.id and z.code <> all ($2::text[]))))))\n          and r.created_at at time zone c.tz >= w.ini and not cuenta_de_dueno_anterior($1, operacion_cuenta_cobro(r.operation_id))`", "from drive_recoveries r, c, w where r.business_id = $1\n          and r.created_at at time zone c.tz >= w.ini and not cuenta_de_dueno_anterior($1, operacion_cuenta_cobro(r.operation_id))`", true],
  [G, 'el arrastre semanal sin DoorDash', C, ' - coalesce(lv.via, 0) - coalesce(dd.dd, 0))::int as neto', ' - coalesce(lv.via, 0))::int as neto', true],
  // 9dd-6 (revisión de 2186245e, A) · Lo que paga To'Latino (keep_transfer) no sale de la transferencia: ni devuelto ni comisión en proporción lo cuentan.
  [K, 'Cobros cuenta como devuelto lo que pagó To\'Latino (keep_transfer)', C, 'coalesce(sum(kt.dev), 0)::int as devuelto', 'coalesce(sum(p.refunded_cents), 0)::int as devuelto', true],
  [K, 'la comisión de la semana se prorratea con todo lo devuelto', C, 'coalesce(sum(p.fee_cents::bigint * (p.amount_cents - kt.dev) / p.amount_cents), 0)::int as comision', 'coalesce(sum(p.fee_cents::bigint * (p.amount_cents - p.refunded_cents) / p.amount_cents), 0)::int as comision', true],
  [K, 'el arrastre semanal cuenta lo que pagó To\'Latino', C, 'sum(kt.dev)::bigint as dev', 'sum(p.refunded_cents)::bigint as dev', true],
  [K, 'lo que se descuenta deja de mirar keep_transfer', C, "and k.keep_transfer and k.status = 'done') kt", "and k.status = 'done') kt", true],
  // (B) Cancelar el viaje y después el pedido: el simulador topa como Stripe y la devolución va partida.
  [K, 'el simulador revierte más de lo que queda de la transferencia', P, "\n                                    and ($3::boolean or transfer_reversed_cents + ((refunded_cents - platform_refunded_cents + $2)::bigint * (captured_cents - fee_cents) / captured_cents) <= captured_cents - fee_cents)`", '`', true],
  // (B, 0432) Una sola devolución por todo: la cancelación ni la parte ni decide quién la paga.
  [K, "la cancelación manda la devolución como «la paga To'Latino» por su cuenta", C, "motivo: x.motivo, idem: x.idem, nadieMira: true });\n  if (r.ok) return { e: \"hecha\", monto: falta };", "motivo: x.motivo, idem: x.idem, nadieMira: true, conservar: true });\n  if (r.ok) return { e: \"hecha\", monto: falta };", true],
  [K, "la cancelación arma una segunda llave (-dd)", C, "motivo: x.motivo, idem: x.idem, nadieMira: true });\n  if (r.ok) return { e: \"hecha\", monto: falta };", "motivo: x.motivo, idem: `${x.idem}-dd`, nadieMira: true });\n  if (r.ok) return { e: \"hecha\", monto: falta };", true],
  [K, "Cobros no dice aparte la parte del negocio de las devoluciones", C, "driveDev: dd.rows[0]?.dev ?? 0, neto: Math.max(0, queda)", "driveDev: 0, neto: Math.max(0, queda)", true],
  [K, "la pantalla calla la parte del negocio", PC, "s: x.semana.driveDev > 0", "s: x.semana.driveDev > 1e12", true],
  // 0432 · devolucionUnaTrasDrive: una fila keep_transfer por el total y la parte del negocio anotada con ella.
  [U, "tras un recobro de Drive la devolución vuelve a ser estándar", C, "const drive = x.conservar || (x.delCierre && !(await cierreYaFallo(c, p.id, x.idem))) ? null : await parteTrasDrive(c, p.id, n);", "const drive = null as Awaited<ReturnType<typeof parteTrasDrive>>;", true],
  [U, "la fila no nace keep_transfer aunque haya reverso", C, "x.otraVezDe ?? null, !!x.conservar || !!drive])", "x.otraVezDe ?? null, !!x.conservar])", true],
  [U, "la parte del negocio no se anota con la devolución", C, "  if (drive && drive.parte + drive.credito > 0) await (await import(\"./drive-dinero\")).anotarParteDevolucion(c, { entrega: drive.entrega, devolucion: id, centavos: drive.parte, credito: drive.credito, actorId: x.actorId });\n", "", true],
  [U, "la parte se anota fuera de la transacción de la devolución", C, ".anotarParteDevolucion(c, { entrega: drive.entrega,", ".anotarParteDevolucion(db() as never, { entrega: drive.entrega,", true],
  [U, "la parte del negocio sin el tope de lo que queda de la transferencia", C, "Math.min(parteDelNegocio(centavos, r.t, r.f), r.resta + r.huerfana))", "Math.min(parteDelNegocio(centavos, r.t, r.f), 1e9))", true],
  [U, "la parte se busca aunque el pedido no tenga reverso de Drive", C, "join drive_recoveries x on x.operation_id = p.operation_id and x.kind = 'reverse'", "join drive_recoveries x on x.operation_id = p.operation_id", true],
  [U, "cualquiera pide la devolución estándar del cierre", C, "nadieMira: true });\n  if (r.ok) return { e: \"hecha\", monto: falta };", "nadieMira: true, delCierre: true });\n  if (r.ok) return { e: \"hecha\", monto: falta };", true],
  [U, "hecha la devolución, la parte del negocio no se manda", C, "  if (h.conserva) {", "  if (false) {", true],
  [U, "la parte se le revierte al negocio con la devolución todavía en camino", DD, "(r.kind = 'refund_share' and exists (select 1 from refunds k where k.id = r.refund_id and (k.status = 'done' or k.manual_at is not null)))", "(r.kind = 'refund_share')", true],
  [U, "un «no» de Stripe a la parte no avisa a nadie", DD, "    if (!r.parte) return;", "    if (r.parte) return;", true],
  [U, "lo que queda de la transferencia se calcula en la app", DD, "`select drive_transferencia_resta($1::bigint) as n`, [p.id]", "`select $1::bigint as n`, [p.neto]", true],
  [U, "la base deja una devolución estándar después del reverso", MFN, "  if not new.keep_transfer and exists (select 1 from payments p join drive_recoveries r on r.operation_id = p.operation_id and r.kind = 'reverse' where p.id = new.payment_id)", "  if false and not new.keep_transfer and exists (select 1 from payments p join drive_recoveries r on r.operation_id = p.operation_id and r.kind = 'reverse' where p.id = new.payment_id)", true],
  [U, "la base acepta la parte de una devolución de otra transacción", M5, " or dv.created_at <> now() or", " or", true],
  [U, "la base acepta la parte de una devolución estándar", M5, "if dv.id is null or not dv.keep_transfer or", "if dv.id is null or", true],
  [U, "la base deja la parte pasar de lo que queda de la transferencia", M5, "if new.amount_cents > drive_transferencia_resta(p.id) then", "if new.amount_cents > 1000000 then", true],
  [U, "dos partes para la misma devolución", M5, "create unique index if not exists drive_recoveries_una_parte", "create index if not exists drive_recoveries_una_parte", true],
  // Quinta revisión (menores de 95ff91ae).
  [U, "la devolución del cierre que se hace otra vez vuelve a ir estándar", C, "(x.delCierre && !(await cierreYaFallo(c, p.id, x.idem)))", "x.delCierre", true],
  [U, "«ya falló» mira cualquier devolución del cobro, no la de esa llave", C, " and split_part(idem_key, '~fallida-', 1) = $2 limit 1`, [pid, idem]", " limit 1`, [pid]", true],
  [U, "la parte huérfana no cuenta: al negocio se le cobra otra vez", C, "credito = Math.min(todo, r.huerfana);", "credito = 0;", true],
  [U, "el crédito de la parte huérfana no se anota", DD, "  if ((x.credito ?? 0) > 0) await c.query(", "  if (false) await c.query(", true],
  [U, "con la parte recién hecha no se vuelve a mirar su devolución (carrera con el webhook)", DD, "  if (hechos > 0 && R.some((r) => r.parte)) {", "  if (false) {", true],
  [U, "la base reconoce la devolución del cierre por un cierre que paga To'Latino", MFN, "where p.id = new.payment_id and not k.keep_transfer and k.customer_refund_cents > 0 and new.idem_key", "where p.id = new.payment_id and k.customer_refund_cents > 0 and new.idem_key", true],
  [U, "la base reconoce la devolución del cierre por la llave de otro cobro", MFN, "new.idem_key = 'drive-dev-' || k.delivery_id || '-p' || p.id)", "new.idem_key like 'drive-dev-' || k.delivery_id || '-p%')", true],
  [U, "la base cuenta un crédito mayor que lo ya cobrado", M5, "      if new.amount_cents > drive_parte_huerfana(p.id) then", "      if false then", true],
  [U, "la huérfana cuenta también la de una devolución resuelta a mano", M5, "and k.status = 'failed' and k.manual_at is null\n", "and k.status = 'failed'\n", true],
  [U, "lo que queda de la transferencia, nulo con un cobro de $0", M5, "/ nullif(p.amount_cents, 0))::integer, 0)\n", "/ nullif(p.amount_cents, 0))::integer)\n", true],
  [G, "«Te llega» no resta la parte sin respuesta (y cambia una semana cerrada)", C, "and z.code <> all ($2::text[]))))))\n          and r.created_at at time zone c.tz >= w.ini and not cuenta_de_dueno_anterior($1, operacion_cuenta_cobro(r.operation_id))`", "))))))\n          and r.created_at at time zone c.tz >= w.ini and not cuenta_de_dueno_anterior($1, operacion_cuenta_cobro(r.operation_id))`", true],
  [G, "el arrastre semanal no resta la parte sin respuesta", C, "and z.code <> all ($2::text[]))))))\n                    and r.created_at at time zone c.tz < w.ini", "))))))\n                    and r.created_at at time zone c.tz < w.ini", true],
  [U, "«sin respuesta» distinto en cobros y en drive-dinero", DD, "const SIN_RESPUESTA = new Set([\"red\", \"api_error\",", "const SIN_RESPUESTA = new Set([\"api_error\",", true],
  [U, "la alerta de la parte huérfana calla que hay que marcar la fallida resuelta a mano", C, " Cuando la resuelvas por fuera, marca la devolución fallida como resuelta a mano (manual_at) para que esta parte no se acredite otra vez.`", "`", true],
  [U, "la alerta promete que la parte cuenta sola", C, "revisa que la devolución nueva ya la contó", "cuenta sola para la nueva", true],
  [U, "control: otro texto en el error de la base", M5, "'drive: la parte del negocio va con su devolución, en la misma transacción'", "'drive: la parte del negocio va con su devolucion, en la misma transaccion'", false],
  [U, "control: otro texto en el aviso al equipo", DD, "El cliente ya tiene su dinero", "El cliente ya recibió su dinero", false],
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
