// 24 dic (VIII · 1144) · Guardián cuentaDelDuenoNuevo: una cuenta de cobro por dueño. Al cambiar de dueño la del anterior se guarda y deja de recibir cobros nuevos; lo que cobró sigue
// con ella (renovar, extras, días tarde, lo que devuelve DoorDash, la liquidación de sus eventos, sus pagos al banco) y el dueño nuevo no la ve. Lo carga cargarFragmentos.
// Al revés: pruebas/alreves/alrevesCuentaDuenoNuevo.cjs. De punta a punta: pruebas/e2e/cuenta-dueno-nuevo.cjs.
const G = "cuentaDelDuenoNuevo";
export const NOMBRE = G;

export function cuentaDelDuenoNuevo({ falla, sinComent, ultimaFn, readFileSync }) {
  const L = "apps/web/lib/", M = "packages/db/migrations/1144_cuenta_de_cobro_por_dueno.sql", M5 = "packages/db/migrations/1145_cobro_recuerda_su_cuenta.sql";
  const uno = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " "), lee = (f) => sinComent(f).replace(/\s+/g, " "), pide = (f, t, re, m) => { if (!re.test(t)) falla(G, f, 0, m); };
  const fn = (n, re, m) => pide(M, uno(ultimaFn(n)), re, m), mig = uno(readFileSync(M, "utf8"));
  // S-157 (1475) · La misma persona con sus cuentas juntadas, y un aviso solo a quien tiene su cuenta.
  const M9 = "packages/db/migrations/1475_de_quien_es.sql", m9 = uno(readFileSync(M9, "utf8"));
  pide(M9, uno(ultimaFn("cuenta_de_otra_persona")), /p\.restored_at is null and \(cuenta_que_queda\(p\.owner_user_id\) = cuenta_que_queda\(b\.owner_user_id\)\) is not true\)/, "lo cobrado con tarjeta no mira si las dos cuentas son de la misma persona");
  pide(M9, uno(ultimaFn("operacion_de_dueno_anterior")), /case when x\.cta is not null then cuenta_de_otra_persona\(p_negocio, x\.cta\) else coalesce\(negocio_dueno_al/, "de quién es una venta con tarjeta no mira a la persona");
  pide(M9, uno(ultimaFn("operacion_de_banco_anterior")), /case when x\.cta is not null then cuenta_de_dueno_anterior\(p_negocio, x\.cta\) else coalesce\(negocio_dueno_al/, "a qué banco llega una venta no mira su cuenta");
  pide(M9, uno(ultimaFn("cuenta_de_dueno_anterior")), /p\.stripe_account_id = p_cuenta and p\.restored_at is null\) ?/, "a qué banco llega un cobro mira a la persona y no a la cuenta");
  // La semana de Cobros es de un banco: ninguna de sus partes pregunta por la persona.
  { const c = lee(`${L}cobros.ts`), sem = c.slice(c.indexOf("export async function arrastreDeViajes("), c.indexOf("order by p.id desc limit 30")).replace(/and not cuenta_de_otra_persona\(\$1, p\.cuenta_cobro\) $/, "") + c.slice(c.indexOf("order by p.id desc limit 30"));
    for (const [f, t] of [["cobros.ts", sem], ["reparto-paga.ts", lee(`${L}reparto-paga.ts`)], ["drive-panel.ts", lee(`${L}drive-panel.ts`)], ["admin-dinero.ts", lee(`${L}admin-dinero.ts`)]]) if (/cuenta_de_otra_persona|operacion_de_dueno_anterior/.test(t)) falla(G, `${L}${f}`, 0, "lo que llega al banco esta semana pregunta por la persona y no por la cuenta"); }
  pide(M9, uno(ultimaFn("notifications_a_quien_esta")), /where u\.id = new\.user_id and u\.status <> 'deleted' and u\.purged_at is null for key share; if not found then return null; end if; return new;/, "se deja un aviso en una cuenta borrada");
  pide(M9, m9, /create trigger notifications_a_quien_esta before insert on notifications for each row execute function notifications_a_quien_esta\(\);/, "la tabla de avisos no mira a quién van");
  pide(`${L}avisos.ts`, lee(`${L}avisos.ts`), /cfg_int\('com_resumen_hora'\) and u\.status <> 'deleted' and u\.purged_at is null/, "el resumen de la Comunidad se arma para una cuenta borrada");
  // La base: ningún camino que cambie el dueño se la salta.
  pide(M, mig, /create trigger negocio_cambia_cuenta after update of owner_user_id on businesses for each row execute function negocio_cambia_cuenta\(\)/, "cambiar de dueño no suelta la cuenta de cobro");
  fn("negocio_cambia_cuenta", /insert into stripe_accounts_past .* delete from stripe_accounts where business_id = new\.id;/, "la cuenta del dueño anterior no se guarda antes de quitarla");
  fn("negocio_cambia_cuenta", /cuenta_que_queda\(p\.owner_user_id\) = cuenta_que_queda\(new\.owner_user_id\) and p\.restored_at is null/, "vuelve la cuenta de otra persona");
  fn("stripe_accounts_nace", /if found and p\.payouts_paused and p\.restored_at is null and not new\.payouts_paused then new\.payouts_paused := true;/, "cambiar de dueño quita la pausa del equipo");
  pide(M, mig, /force row level security;.{0,120}create policy acceso on stripe_accounts_past to tolatino_app using \(\(select acceso_ve_todo\(\)\)\) with check \(\(select acceso_ve_todo\(\)\)\);/, "el dueño nuevo ve la cuenta del anterior");
  pide(M, mig, /create trigger stripe_accounts_past_no_borra before delete/, "una cuenta anterior se puede borrar");
  // Cada cobro recuerda la suya
  pide(M5, uno(readFileSync(M5, "utf8")), /create trigger payments_cuenta before insert or update of cuenta_cobro on payments/, "un cobro no recuerda la cuenta con la que se hizo");
  fn("payments_cuenta", /if old\.cuenta_cobro is not null then new\.cuenta_cobro := old\.cuenta_cobro; end if;/, "la cuenta de un cobro se puede cambiar");
  fn("payments_cuenta", /where p\.id = new\.renewed_from\), \(select c\.destination from card_attempts c .*?\), \(select o\.destination from offsession_charges o .*?\), \(select a\.stripe_account_id from stripe_accounts a/, "un cobro que salió a una cuenta se anota en otra");
  // S-72 (1247) · Eventos: el boleto es de quien era el dueño al VENDERSE. Un tramo por dueño, y cada uno con su cuenta, sus devoluciones, sus disputas y su deuda.
  const M7 = "packages/db/migrations/1247_boletos_del_dueno_que_vendio.sql", f7 = (n, re, m) => pide(M7, uno(ultimaFn(n)), re, m);
  f7("evt_tramo", /from business_owner_changes o where o\.business_id = p_negocio and o\.at <= p_at order by o\.at desc, o\.id desc limit 1\), 0\)/, "de quién es un boleto no sale de cuándo se vendió");
  f7("evt_tramo_dueno", /negocio_dueno_al\(p_negocio, /, "quién era el dueño se calcula aparte de la regla única");
  f7("evt_tramo_cuenta", /evt_tramo_dueno\(e\.business_id, p_tramo\) as uid .*where cuenta_que_queda\(a\.owner_user_id\) = d\.uid or not exists .*from d join stripe_accounts_past p on p\.business_id = d\.biz and cuenta_que_queda\(p\.owner_user_id\) = d\.uid/, "los boletos de un dueño se le pagan a otro");
  for (const n of ["evt_tramo_otro_lado", "evt_tramo_fallidas"]) f7(n, /p_tramo is null or evt_tramo\(o\.business_id, o\.sent_at\) = p_tramo/, `${n}: cuenta ventas de otro dueño`);
  if ((uno(ultimaFn("evt_tramo_calc")).match(/p_tramo is null or evt_tramo\(o\.business_id, o\.sent_at\) = p_tramo/g) ?? []).length !== 2) falla(G, M7, 0, "evt_tramo_calc: cuenta ventas de otro dueño");
  f7("evt_tramo_retener_nuevo", /negocio_dueno_al\(biz, o\.payout_cleared_at\) is not distinct from k\.uid.*s\.cleared_nuevo and evt_tramo_dueno\(biz, s\.tramo\) is not distinct from k\.uid.*s\.net_cents > 0 and evt_tramo_dueno\(biz, s\.tramo\) is not distinct from k\.uid/, "el organizador nuevo hereda la confianza del anterior");
  f7("event_settlements_antes", /from evt_tramo_calc\(new\.event_date_id, new\.tramo\).* from evt_tramo_cuenta\(new\.event_date_id, new\.tramo\).* evt_liq_deuda_de\(new\.business_id, a\.stripe_account_id, new\.id\).* new\.destination := a\.stripe_account_id;/, "la liquidación no va a la cuenta de quien vendió, o descuenta la deuda de otro dueño");
  f7("evt_liq_deuda_de", /\(evt_tramo_calc\(s\.event_date_id, s\.tramo\)\)\.base.* s\.destination = acct and s\.status in .* s\.destination = acct\), 0\)/, "un dueño paga la deuda de otro");
  // S-156 (1474) · El historial también cuando el negocio pasa un tiempo sin dueño.
  const M8 = "packages/db/migrations/1474_dueno_que_se_va.sql", m8 = uno(readFileSync(M8, "utf8")), f8 = (n, re, m) => pide(M8, uno(ultimaFn(n)), re, m);
  pide(M8, m8, /create trigger negocio_sin_dueno after update of owner_user_id on businesses for each row when \(\(old\.owner_user_id is null\) <> \(new\.owner_user_id is null\)\) execute function negocio_sin_dueno\(\)/, "quedarse sin dueño, o volver a tenerlo, no se anota");
  f8("negocio_sin_dueno", /if new\.owner_user_id is null then insert into business_owner_exits \(business_id, owner\) values \(new\.id, old\.owner_user_id\);/, "no queda quién era el dueño");
  f8("negocio_sin_dueno", /cuenta_que_queda\(v\) <> cuenta_que_queda\(new\.owner_user_id\) then insert into business_owner_changes \(business_id, from_owner, to_owner\) values \(new\.id, v, new\.owner_user_id\);/, "el siguiente dueño no entra en el historial");
  f8("negocio_ultimo_dueno", /where x\.business_id = p_negocio order by x\.at desc, x\.id desc limit 1/, "el último dueño es otro");
  f8("negocio_dueno_al", /o\.at > p_at order by o\.at, o\.id limit 1\), \(select b\.owner_user_id from businesses b where b\.id = p_negocio\), negocio_ultimo_dueno\(p_negocio\)\)\)/, "sin dueño, lo vendido se queda sin nadie");
  pide(M8, m8, /alter table business_owner_exits force row level security;.{0,120}create policy acceso on business_owner_exits to tolatino_app using \(\(select acceso_ve_todo\(\)\)\) with check \(\(select acceso_ve_todo\(\)\)\);/, "se lee quién se fue");
  pide(M8, m8, /create trigger business_owner_exits_fija before update or delete/, "lo anotado se puede cambiar");
  pide(M8, m8, /'applied'\) and not exists \(select 1 from event_settlements s where s\.business_id = a\.negocio\) and not exists \(select 1 from fogon_liquidaciones l where l\.business_id = a\.negocio\)/, "rellenar lo de antes parte una liquidación ya hecha");
  pide(M8, m8, /where a\.llega is not null .{0,120}and not exists \(select 1 from lo_de_antes z where z\.negocio = a\.negocio and not z\.sabido and \(not z\.limpia or /, "lo de antes se rellena sin que conste");
  pide(M8, m8, /u\.purged_at is not null and m\.removed_reason = 'left' as limpia/, "vale como prueba una fila que no cerró la purga");
  pide(M8, m8, /and o\.at >= a\.salio and cuenta_que_queda\(o\.from_owner\) = cuenta_que_queda\(a\.era\)\) or a\.n = 1 and a\.hoy is null and not exists \(.{0,90}\) on conflict \(business_id\) do nothing returning 1\) select count\(\*\) into quedan from n;/, "lo dudoso no queda en la lista del equipo");
  pide(M8, m8, /revoke execute on function negocio_sin_dueno\(\), negocio_ultimo_dueno\(text\), .* from public;/, "cualquiera pregunta quién se fue");
  // El código
  const C = "apps/web/app/panel/acciones-cobros.ts", c = lee(C), D = `${L}cuenta-cobro-dueno.ts`, d = lee(D);
  pide(C, c, /const k = await claveDeCuenta\(a\.negocio\.id\); .{0,300}acct = await pasarela\.cuentaCrear\(k\.clave, a\.negocio\.name, \{ meta: \{ business_id: a\.negocio\.id \}, idem: k\.idem \}\);/, "la cuenta del dueño nuevo se pide con la clave de la anterior (Stripe devuelve la vieja)");
  pide(C, c, /if \(!\(await mismoDueno\(c, a\.negocio\.id, k\.dueno\)\)\) return null; await c\.query\(`insert into stripe_accounts/, "quien sale puede dejar puesta su cuenta mientras se cambia el dueño");
  pide(D, d, /where id = \$1 for update`, \[negocio\]/, "el dueño se mira sin tomar el negocio");
  pide(D, d, /createHash\("sha256"\)\.update\(r\.dueno \?\? "sin-dueno"\)/, "dos dueños reciben la misma cuenta de Stripe");
  const R = (f, re, m) => pide(L + f, lee(L + f), re, m);
  R("rentas.ts", /const destino = p\.cta \?\? \(await cuentaDe\(db\(\), p\.biz\)\);/, "renovar el depósito de una renta mira la cuenta de hoy (se suelta o cambia de manos)");
  R("rentas.ts", /return s \? \(s\.cobra \? s\.cuenta : null\) : cuentaDe\(db\(\), negocio\);/, "los días tarde de una renta no van a la cuenta que la cobró");
  R("estimados.ts", /destino: p\.cta \?\? \(t\.on \? t\.cuenta : null\)/, "renovar lo retenido de una cita mira la cuenta de hoy");
  R("estimados.ts", /const suya = await cuentaDeOperacion\(c, o\.id\), t = suya \? \{ on: suya\.cobra, cuenta: suya\.cuenta \} : await tarjetaDe\(o\.biz\);/, "lo que falta de una cita se parte entre dos cuentas");
  R("mercado.ts", /T = suya \? \{ on: suya\.cobra, cuenta: suya\.cuenta \} : await tarjetaDe\(p\.biz\), cuenta = T\.cuenta;.*destino: cuenta, pm: p\.pm/, "el extra de un pedido va a otra cuenta que su cobro");
  R("drive-dinero.ts", /coalesce\(operacion_cuenta_cobro\(r\.operation_id\), \(select k\.cuenta from negocio_cuenta_cobro\(r\.business_id\) k\)\) as acct/, "lo que DoorDash devuelve va a la cuenta de hoy (o dos veces)");
  R("cobros.ts", /where business_id = \$1 and stripe_account_id = \$6`/, "el estado leído de una cuenta se guarda en otra");
  R("evt-liquidacion.ts", /select evt_liq_deuda_de\(\$1, \$2\) as d`, \[biz, dest\]/, "las deudas de eventos se cobran por negocio y no por cuenta");
  if (/from stripe_accounts a where a\.business_id = [se]\.business_id and (?:evt_liq|evt_tramo|a\.stripe_account_id is not null)/.test(lee(`${L}evt-liquidacion.ts`))) falla(G, `${L}evt-liquidacion.ts`, 0, "el martes mira la cuenta de hoy y no la de esa fecha");
  R("pagos-banco.ts", /stripe_account_id = \(select a\.stripe_account_id from stripe_accounts a where a\.business_id = \$1::text\)/, "el dueño nuevo ve los pagos al banco del anterior");
  for (const f of ["pagos-banco.ts", "conciliacion.ts", "saldo-conectadas.ts", "stripe-eventos.ts"]) R(f, /stripe_accounts_past/, "las cuentas de dueños anteriores quedan fuera (su dinero se sigue moviendo)");
  fn("negocio_cambia_cuenta", /insert into business_owner_changes \(business_id, from_owner, to_owner\) values \(new\.id, old\.owner_user_id, new\.owner_user_id\)/, "un dueño sin cuenta no queda en el historial: los boletos de su tiempo se le pagarían al siguiente");
  fn("negocio_cambia_cuenta", /then insert into business_owner_changes .* if found then if cuenta_que_queda\(a\.owner_user_id\) = /, "una cuenta sin dueño conocido pasa a quien llega");
  R("evt-liquidacion.ts", /\(\$3::boolean or evt_tramo_de_hoy\(e\.business_id, t\.tramo\)\)/, "el dueño nuevo ve lo liquidado al anterior");
  const HOY = String.raw`evt_tramo_de_hoy\(o\.business_id, evt_tramo\(o\.business_id, o\.sent_at\)\)`, re = (x) => new RegExp(x);
  R("evt-liquidacion.ts", re(String.raw`on conflict \(event_date_id, tramo\)`), "una fecha con ventas de dos dueños no tiene dos liquidaciones");
  if ((lee(`${L}evt-liquidacion.ts`).match(/\$\{MIA\("/g) ?? []).length < 3) falla(G, `${L}evt-liquidacion.ts`, 0, "quien vendió suelta o retiene su propio pago desde el equipo");
  R("boletos.ts", re(String.raw`cross join lateral \(select ${HOY} as hoy\) h where o\.kind = 'tickets' and o\.business_id = \$2`), "la ficha del evento le suma al dueño nuevo lo que vendió el anterior");
  R("boletos.ts", /case when h\.hoy then coalesce\(\(select sum\(r\.amount_cents\)/, "el dueño nuevo ve lo que se le devolvió a un comprador del anterior");
  R("boletos-despues.ts", re(String.raw`${HOY} as hoy, .*if \(!o\.hoy\) throw no\(`), "el dueño nuevo devuelve boletos que cobró el anterior");
  R("boletos-despues.ts", re(String.raw`o\.business_id = \$2 and ${HOY} and \(o\.details->>'event_id'\)`), "la ficha enseña las devoluciones de lo que vendió el anterior");
  R("datos/exportar.ts", /const SUYO = `\(not \(select negocio_tuvo_otro_dueno\(\$1\)\) or case when o\.kind = 'tickets' then evt_tramo_de_hoy\(.* else not coalesce\(operacion_de_dueno_anterior\(o\.business_id, o\.id\), false\) end\)`.*siX = \(que: string, col: string\) => `case when \$\{SUYO\} then \$\{que\} end as \$\{col\}`.*const siD = \(que: string, col: string\) => siX\(`.*\$\{siD\(".*", "subtotal_cents"\)\}, \$\{siX\(".*", "delivery_cents"\)\}, \$\{si\("tip_cents"\)\}, \$\{siD\(".*", "tax_cents"\)\}, \$\{siD\("o\.discount_cents", "discount_cents"\)\}, \$\{siD\(".*", "total_cents"\)\}.*sum\(case when \$\{SUYO\} and not \$\{DE_DOCTORES\} then case when o\.mayoreo then/, "el archivo del negocio trae lo que valían las operaciones del dueño anterior");
  const EC = lee(`${L}evt-cambios.ts`);
  if ((EC.match(/await avisarAntesCx\(/g) ?? []).length !== 3) falla(G, `${L}evt-cambios.ts`, 0, "se cancela y el dueño anterior no sabe que sale de su pago (al cancelar y, si se cortó, en el barrido)");
  R("evt-cambios.ts", /r\.idem_key = 'evtcx-' \|\| \$2 \|\| '-' \|\| o\.id and r\.status in \('pending', 'done'\)/, "el aviso de cancelación le dice al dueño anterior un monto que no es lo devuelto");
  R("evt-cambios.ts", /avisar\(v\.uid, "evt_movido_antes"/, "se mueve la fecha y quien vendió antes no sabe que su pago espera");
  R("evt-cambios.ts", re(String.raw`coalesce\(sum\(z\.vuelve\) filter \(where \$2::boolean or z\.hoy\), 0\)::int as monto.*${HOY} as hoy, case when`), "el dueño nuevo ve cuánto se devuelve de lo que vendió el anterior");
  R("evt-cambios.ts", /case when \$2::boolean then x\.refunded_cents else greatest\(0, x\.refunded_cents - /, "lo cancelado le enseña al dueño nuevo lo devuelto del anterior");
  R("disputas.ts", /const antes = await deAntes\(r\.op\);.*const antes = await deAntes\(d\.op\), biz.*const antes = await deAntes\(d\.op\);/, "la disputa de un boleto del dueño anterior se le avisa al nuevo");
  R("evt-liquidacion.ts", /if \(d\) await avisarDeSuDinero\(biz, tramo, "evt_pago_retenido"/, "retener lo del dueño anterior se le avisa al nuevo");
  R("boletos-despues.ts", re(String.raw`o\.pay_mode = 'app' and ${HOY} and t\.status <> 'replaced'`), "el dueño nuevo abre los boletos (y precios) de una orden del anterior");
  R("ayuda-cita.ts", /if \(daDinero && \(await qAcceso\(\{ negocio \}, `select 1 from evt_venta_dueno\(\$1::bigint\) v where not v\.hoy`, \[h\.op\]\)\)\.rowCount\) return no\(/, "contestando la Ayuda, el dueño nuevo devuelve lo que cobró el anterior");
  pide("apps/web/app/admin/acciones-colas.ts", lee("apps/web/app/admin/acciones-colas.ts"), /if \(await vendioEsosBoletos\(c, s\.id, q\.op\)\) return E2\(.*?if \(!\(cents > 0\)\) return \{ rf: \[\], pend: \[\] \};/, "quien vendió decide en Colas la ayuda de sus propios boletos, con monto o sin él");
  pide(`${L}soporte-equipo.ts`, lee(`${L}soporte-equipo.ts`), /if \(await vendioEsosBoletos\(c, s\.id, k\.operation_id\)\) return E2\(.*?insert into support_refunds/, "quien vendió devuelve sus propios boletos desde Soporte");
  if ((c.match(/select stripe_account_id as a from stripe_accounts where business_id = \$1 and \(owner_user_id is null or cuenta_que_queda\(owner_user_id\) = cuenta_que_queda\(\$2::uuid\)\)`, \[a\.negocio\.id, a\.yo\.id\]/g) ?? []).length !== 2) falla(G, C, 0, "«Conectar con Stripe» puede abrir la cuenta de otro dueño");
  f7("evt_venta_dueno", /evt_tramo_de_hoy\(.*evt_tramo_dueno\(.*o\.kind = 'tickets'/, "de quién es una orden de boletos sale mal");
  if ((lee(`${L}dinero-alertas.ts`).match(/if \(await vendioEsosBoletos\(db\(\), s\.id, /g) ?? []).length !== 3) falla(G, `${L}dinero-alertas.ts`, 0, "quien vendió decide una devolución de sus propios boletos desde el equipo");
  pide("apps/web/app/admin/acciones-colas.ts", lee("apps/web/app/admin/acciones-colas.ts"), /if \(await vendioEsosBoletos\(db\(\), s\.id, vd\?\.op\)\) return no\(/, "quien vendió decide la disputa de sus propios boletos");
  R("cobros.ts", /p\.transfer_group is null and not cuenta_de_otra_persona\(\$1, p\.cuenta_cobro\) order by p\.id desc limit 30/, "el dueño nuevo ve los cobros que le llegan al anterior");
  if ((lee(`${L}cobros.ts`).match(/not cuenta_de_dueno_anterior\(\$1, /g) ?? []).length !== 4) falla(G, `${L}cobros.ts`, 0, "la semana de Cobros mezcla el dinero de dos dueños");
  R("pagos/pasarela.ts", /!\(await soltarOtraCuenta\(x\.idem, x\.destino, x\.usuario\.id\)\)\) return .{0,90}if \(x\.usuario && !x\.fuera && !\(await soltarOtrasDelPago\(x, x\.usuario\.id\)\)\) return .{0,90}const v = await this\.verificacionPrevia/, "una verificación del banco para la cuenta anterior paga un pedido del dueño nuevo");
  R("rentas.ts", /payment_method, cuenta_cobro\) values .{0,700}a\.pm, a\.destino\]\);/, "el depósito de una renta se anota en una cuenta que no lo recibió");
  pide(C, c, /if \(k\.anterior && k\.dueno !== a\.yo\.id\) return no\(/, "quien manejaba Cobros con el dueño anterior puede poner su propia cuenta");
  // 1147 · Lo que la mirada corta encontró: el archivo del negocio, DoorDash y los viajes también separan el dinero por dueño.
  R("datos/exportar.ts", /and \(not \(select negocio_tuvo_otro_dueno\(\$1\)\) or not coalesce\(case when p\.cuenta_cobro is not null then cuenta_de_otra_persona\(\$1, p\.cuenta_cobro\) else operacion_de_dueno_anterior\(\$1, p\.operation_id\) end, false\)\)/, "el archivo del negocio trae lo que cobró el dueño anterior");
  R("drive-panel.ts", /from drive_recoveries r, c, w where r\.business_id = \$1 and not cuenta_de_dueno_anterior\(\$1, operacion_cuenta_cobro\(r\.operation_id\)\)/, "DoorDash de la semana suma viajes del dueño anterior");
  for (const f of ["reparto-paga.ts", "cobros.ts"]) R(f, /from business_trip_ledger l, c, w where l\.business_id = \$1 and \(not \(select negocio_tuvo_otro_dueno\(\$1\)\) or not operacion_de_banco_anterior\(\$1, l\.operation_id\)\)/, "los viajes que cubrió el dueño anterior se le restan al nuevo");
  fn("negocio_dueno_al", /o\.at > p_at order by o\.at, o\.id limit 1/, "quién era el dueño en un momento sale mal");
  R("pagos/intento-tarjeta.ts", /f\.monto !== x\.centavos \|\| \(f\.destino && f\.destino !== \(x\.destino \?\? null\)\)/, "lo retenido para la cuenta anterior se da por retenido para la nueva");
}
