// 24 dic (VIII · 1144) · Guardián cuentaDelDuenoNuevo: una cuenta de cobro por dueño. Al cambiar de dueño la del anterior se guarda y deja de recibir cobros nuevos; lo que cobró sigue
// con ella (renovar, extras, días tarde, lo que devuelve DoorDash, la liquidación de sus eventos, sus pagos al banco) y el dueño nuevo no la ve. Lo carga cargarFragmentos.
// Al revés: pruebas/alreves/alrevesCuentaDuenoNuevo.cjs. De punta a punta: pruebas/e2e/cuenta-dueno-nuevo.cjs.
const G = "cuentaDelDuenoNuevo";
export const NOMBRE = G;

export function cuentaDelDuenoNuevo({ falla, sinComent, ultimaFn, readFileSync }) {
  const L = "apps/web/lib/", M = "packages/db/migrations/1144_cuenta_de_cobro_por_dueno.sql", M5 = "packages/db/migrations/1145_cobro_recuerda_su_cuenta.sql";
  const uno = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " "), lee = (f) => sinComent(f).replace(/\s+/g, " "), pide = (f, t, re, m) => { if (!re.test(t)) falla(G, f, 0, m); };
  const fn = (n, re, m) => pide(M, uno(ultimaFn(n)), re, m), mig = uno(readFileSync(M, "utf8"));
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
  fn("evt_liq_cuenta", /o\.at >= d\.ends_at order by o\.at, o\.id limit 1\).* cuenta_que_queda\(a\.owner_user_id\) = \(select cuenta_que_queda\(h\.uid\) from h\)/, "la fecha que terminó con el dueño anterior se le liquida al nuevo");
  fn("event_settlements_antes", /from evt_liq_cuenta\(new\.event_date_id\).* evt_liq_deuda_de\(new\.business_id, a\.stripe_account_id, new\.id\).* new\.destination := a\.stripe_account_id;/, "la liquidación no va a la cuenta de esa fecha, o descuenta la deuda de otro dueño");
  fn("evt_liq_deuda_de", /s\.destination = acct and s\.status in .* s\.destination = acct\), 0\)/, "un dueño paga la deuda de otro");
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
  if (/from stripe_accounts a where a\.business_id = [se]\.business_id and (?:evt_liq|a\.stripe_account_id is not null)/.test(lee(`${L}evt-liquidacion.ts`))) falla(G, `${L}evt-liquidacion.ts`, 0, "el martes mira la cuenta de hoy y no la de esa fecha");
  R("pagos-banco.ts", /stripe_account_id = \(select a\.stripe_account_id from stripe_accounts a where a\.business_id = \$1::text\)/, "el dueño nuevo ve los pagos al banco del anterior");
  for (const f of ["pagos-banco.ts", "conciliacion.ts", "saldo-conectadas.ts", "stripe-eventos.ts"]) R(f, /stripe_accounts_past/, "las cuentas de dueños anteriores quedan fuera (su dinero se sigue moviendo)");
  fn("negocio_cambia_cuenta", /insert into business_owner_changes \(business_id, from_owner, to_owner\) values \(new\.id, old\.owner_user_id, new\.owner_user_id\)/, "un dueño sin cuenta no queda en el historial: los boletos de su tiempo se le pagarían al siguiente");
  fn("negocio_cambia_cuenta", /then insert into business_owner_changes .* if found then if cuenta_que_queda\(a\.owner_user_id\) = /, "una cuenta sin dueño conocido pasa a quien llega");
  R("evt-liquidacion.ts", /\(\$3::boolean or evt_liq_de_hoy\(d\.id\)\)/, "el dueño nuevo ve lo liquidado al anterior");
  R("cobros.ts", /p\.transfer_group is null and not cuenta_de_dueno_anterior\(\$1, p\.cuenta_cobro\) order by p\.id desc limit 30/, "el dueño nuevo ve los cobros que le llegan al anterior");
  if ((lee(`${L}cobros.ts`).match(/not cuenta_de_dueno_anterior\(\$1, /g) ?? []).length !== 5) falla(G, `${L}cobros.ts`, 0, "la semana de Cobros mezcla el dinero de dos dueños");
  R("pagos/pasarela.ts", /!\(await soltarOtraCuenta\(x\.idem, x\.destino, x\.usuario\.id\)\)\) return .{0,90}(?:if \(x\.usuario && !x\.fuera && !\(await soltarOtrasDelPago\(x, x\.usuario\.id\)\)\) return .{0,90})?const v = await this\.verificacionPrevia/, "una verificación del banco para la cuenta anterior paga un pedido del dueño nuevo");
  R("rentas.ts", /payment_method, cuenta_cobro\) values .{0,700}a\.pm, a\.destino\]\);/, "el depósito de una renta se anota en una cuenta que no lo recibió");
  pide(C, c, /if \(k\.anterior && k\.dueno !== a\.yo\.id\) return no\(/, "quien manejaba Cobros con el dueño anterior puede poner su propia cuenta");
  // 1147 · Lo que la mirada corta encontró: el archivo del negocio, DoorDash y los viajes también separan el dinero por dueño.
  R("datos/exportar.ts", /and \(not \(select negocio_tuvo_otro_dueno\(\$1\)\) or not coalesce\(case when p\.cuenta_cobro is not null then cuenta_de_dueno_anterior\(\$1, p\.cuenta_cobro\) else operacion_de_dueno_anterior\(\$1, p\.operation_id\) end, false\)\)/, "el archivo del negocio trae lo que cobró el dueño anterior");
  R("drive-panel.ts", /from drive_recoveries r, c, w where r\.business_id = \$1 and not cuenta_de_dueno_anterior\(\$1, operacion_cuenta_cobro\(r\.operation_id\)\)/, "DoorDash de la semana suma viajes del dueño anterior");
  for (const f of ["reparto-paga.ts", "cobros.ts"]) R(f, /from business_trip_ledger l, c, w where l\.business_id = \$1 and \(not \(select negocio_tuvo_otro_dueno\(\$1\)\) or not operacion_de_dueno_anterior\(\$1, l\.operation_id\)\)/, "los viajes que cubrió el dueño anterior se le restan al nuevo");
  fn("negocio_dueno_al", /o\.at > p_at order by o\.at, o\.id limit 1/, "quién era el dueño en un momento sale mal");
  R("pagos/intento-tarjeta.ts", /f\.monto !== x\.centavos \|\| \(f\.destino && f\.destino !== \(x\.destino \?\? null\)\)/, "lo retenido para la cuenta anterior se da por retenido para la nueva");
}
