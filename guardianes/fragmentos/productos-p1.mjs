// 22 dic (Productos P-1; plan docs/diseno/plan/productos-p1.md) · Guardián apartadoPagado: lo que se paga en línea y se recoge en la tienda (dinero, permisos y
// datos: CE, nace con su «al revés»). Reglas:
//   - Se ofrece solo si lo dice el servidor (tienda, su interruptor, su ciudad y la tarjeta encendida), y lo que manda el teléfono es la tarjeta y el total que
//     vio, que solo se compara. Nunca se guarda más de RETENCION_MAX_DIAS (6).
//   - No se cobra antes de entregarlo ni después de pasarlo a la caja; se cobra lo menor entre el total y lo retenido.
//   - Entregar pide el código o la identificación (desde la hora elegida), con candado y con tope de intentos.
//   - El código solo lo lee quien hizo el apartado: ni el panel, ni los avisos, ni la auditoría.
//   - A la caja se pasa con un update condicionado y con el cobro releído y bloqueado; el barrido nunca cobra lo que ya se paga en la caja.
//   - El impuesto sale de tasa_articulo, se guarda en la línea y solo se recalcula con lo guardado.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesApartadoPagado.cjs.
const G = "apartadoPagado";
export const NOMBRE = G;

export function apartadoPagado({ readFileSync, readdirSync, existsSync, falla, ultimaFn, sinComent }) {
  const A = "apps/web/lib/apartados.ts", P = "apps/web/app/panel/acciones-apartados.ts", R = "apps/web/app/panel/acciones-retail.ts", DM = "packages/db/migrations", M = `${DM}/0540_tiendas_pago_recoger.sql`;
  for (const f of [A, P, R, M]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de lo pagado en línea que se recoge");
  const a = sinComent(A), no = (f, m) => falla(G, f, 0, m);
  // El cuerpo de una función de primer nivel: hasta la llave que cierra al principio de la línea.
  const fn = (n) => { const i = a.search(new RegExp(`(?:async )?function ${n}\\(`)); return i < 0 ? "" : a.slice(i, a.indexOf("\n}", i)); };

  // (1) Quién lo ofrece y qué se acepta del teléfono.
  const of = fn("pagoRecogerDe");
  if (!/b\.category_id = 'NEG-TIENDA'/.test(of) || !/r\.pay_pickup/.test(of) || !/flag_en_ciudad\('tiendas\.pago_recoger', b\.city_id\)/.test(of) || !/tarjetaDe\(negocio\)\)\.on/.test(of)) no(A, "pagoRecogerDe: lo ofrece una tienda con su interruptor, su ciudad y la tarjeta encendidos (los cuatro)");
  const ap = fn("apartar");
  const cand = ap.indexOf("pg_advisory_xact_lock(hashtextextended('apartar:' || $1::text, 0))"), clave = ap.indexOf("client_key = $2::uuid");
  if (cand < 0 || clave < 0 || cand > clave) no(A, "apartar: el candado por persona va ANTES de mirar la clave (dos toques a la vez soltaban la retención del que sí se guardó)");
  if (!/if \(conPago && !o\.pagoLinea\) return no\(/.test(ap)) no(A, "apartar: «pago» se rechaza si el servidor no lo ofrece (o.pagoLinea)");
  if (!/if \(conPago && ship\) return no\(/.test(ap)) no(A, "apartar: pagar ahora para recoger no se combina con envío ni con plan");
  if (!/pago\?: \{ pm: string \} \| null;/.test(a)) no(A, "ApartarIn.pago lleva solo la tarjeta (pm): ningún importe del teléfono");
  if (!/export const RETENCION_MAX_DIAS = [1-6];/.test(a) || !/if \(conPago && !retencionCabe\(cuando!\.seg\)\) return no\(/.test(ap)) no(A, "un pagado en línea nunca se guarda más de 6 días (la retención de la tarjeta dura unos 7)");
  if (!/const vio = montoVisto\(\{ total: f\.visto, [^\n]*\}, \{ total: cta\.total, [^\n]*\n\s*if \(!vio\.vale\) \{ await ponerAcceso\(c, \{ usuario: userId \}\); await \(await import\("\.\/cobros"\)\)\.soltarVerificacionVieja\(c, userId, f\.clave\); \}\s*if \(!vio\.vale\) return \{ ok: false, msg: vio\.msg, cambio: true \};/.test(ap)) no(A, "apartar: si el total que calcula el servidor es más que el que vio (o no llegó), no se retiene (S-48: monto-visto.ts)");
  const iVio = ap.indexOf("if (!vio.vale) return { ok: false, msg: vio.msg, cambio: true };"), iRet = ap.indexOf("retenerPedido(");
  if (iVio < 0 || iRet < 0 || iVio > iRet) no(A, "apartar: el total visto se compara ANTES de retener");

  // (2) El cobro.
  const co = fn("cobrarApartado");
  if (!/and not \(coalesce\(o\.details->>'como', ''\) = 'pagado' and \(o\.pay_mode is distinct from 'app' or o\.status <> 'done' or o\.stage <> 'picked_up'\)\)/.test(co)) no(A, "cobrarApartado: un pagado en línea se cobra solo ya entregado (done + picked_up) y mientras no pase a la caja");
  if (!/const monto = Math\.min\(p\.tot, p\.held\);/.test(co)) no(A, "cobrarApartado: nunca más de lo retenido");
  if (!/capturaSinRespuesta\(\{ ok: false, codigo \}\) \? "sin_respuesta" : "rechazado"/.test(co)) no(A, "cobrarApartado: «sin respuesta» y «rechazado» no se confunden");
  if (!/if \(!mostrador && cob\.CAPTURA_TERMINAL\.has\(codigo\)\) await cob\.alertarNoSeCobra\(/.test(co)) no(A, "cobrarApartado: lo que ya no se deja cobrar avisa al equipo de dinero");
  const re = fn("repararApartados");
  if (!/o\.status in \('confirmed', 'done'\) and \(o\.pay_mode is distinct from 'local' and \(o\.stage in \('on_the_way', 'delivered'\) or \(o\.stage = 'picked_up' and o\.status = 'done'\)\)\) as cobra/.test(re) || !/if \(x\.cobra\) await cobrarApartado\(/.test(re)) no(A, "repararApartados: lo que se paga en la caja, o ya se canceló, nunca se cobra en la tarjeta (solo se suelta)");
  if ((re.match(/a\.subject_id = 'cobrar:' \|\| p\.id::text/g) ?? []).length !== 2) no(A, "repararApartados: lo que ya no se deja cobrar, con su alerta anotada, no se reintenta");

  // (3) Entregar.
  const en = fn("entregarPagado");
  if (!/details->>'como' = 'pagado' for update`/.test(en) || !/select cliente, intentos as n from delivery_codes where operation_id = \$1::bigint for update/.test(en)) no(A, "entregarPagado: la operación y su código se leen con candado");
  if (!/if \(!o\.ya\) return no\(/.test(en) || !/scheduled_at <= now\(\) as ya/.test(en)) no(A, "entregarPagado: con identificación solo desde la hora elegida (lo dice la base)");
  if (!/if \(!codigo\) return no\(/.test(en) || !/if \(!k \|\| k\.n >= max\) return/.test(en) || !/if \(codigo !== k\.cliente\) \{\s*const n = [^\n]*intentos = intentos \+ 1/.test(en) || !/valor\("entrega_codigo_intentos"\)/.test(en)) no(A, "entregarPagado: el código es obligatorio, se compara en el servidor, cuenta los fallos y tiene tope");
  if (en.indexOf("status = 'done', stage = 'picked_up'") < 0 || en.indexOf("status = 'done', stage = 'picked_up'") > en.indexOf("cobrarApartado(")) no(A, "entregarPagado: primero queda entregado (nada lo cancela ni lo vence) y después se cobra");
  if (!/if \(q\.r === "rechazado"\) await pasarACaja\(x\.op, \{ negocio \}, true\);/.test(en)) no(A, "entregarPagado: solo un «rechazado» pasa a la caja con la tarjeta todavía retenida");
  const ng = fn("apartadoNegocio");
  if (!/if \(a\?\.que === "recogio" && x\.pagado\) return entregarPagado\(/.test(ng) || !/mode = 'pickup' and not \(coalesce\(details->>'como', ''\) = 'pagado' and pay_mode = 'app'\)/.test(ng)) no(A, "«Lo recogió» de un pagado en línea va siempre por entregarPagado (código o identificación)");
  if (!/from payments where operation_id = \$1::bigint and kind = 'full' order by id desc limit 1 for update[^\n]*\n\s*if \(!pg \|\| pg\.st === "released"\) \{ suelta = true; return no\(/.test(en) || !/if \(q\.r === "ya"\) await pasarACaja\(/.test(en)) no(A, "entregarPagado: si lo retenido ya se soltó, no se entrega como pagado: a la caja");
  if (!/o\.done_at > now\(\) - interval '2 minutes'/.test(re) || !/if \(x\.tarde\) await cob\.alertarNoSeCobra\(/.test(re)) no(A, "repararApartados: no se cruza con el mostrador (2 min) y lo entregado hace rato sin cobro avisa al equipo, no se reabre");
  if (!/p\.status = 'released'\s+where o\.kind = 'hold' and o\.status = 'done' and o\.pay_mode = 'app'/.test(sinComent("apps/web/lib/barrido.ts"))) no("apps/web/lib/barrido.ts", "el barrido central busca también lo entregado pagado en línea que quedó sin cobrar");
  // 22 dic · Interbloqueo visto: entregar tomaba la operación y después el cobro, y pasar a la caja al revés. El cobro va siempre primero.
  const cobroAntes = /select 1 from payments where operation_id = \$1::bigint and kind = 'full' order by id for update`/;
  const EN = "apps/web/lib/apartados-encargo.ts", et = sinComent(EN), ie = et.indexOf("async function entregarEncargo("), ee = ie < 0 ? "" : et.slice(ie, et.indexOf("\n}", ie));
  if (en.search(cobroAntes) < 0 || en.search(cobroAntes) > en.indexOf("from operations where id = $1::bigint")) no(A, "entregarPagado: el candado del cobro va antes que el de la operación (si no, dos toques a la vez se bloquean entre sí)");
  if (ee.search(cobroAntes) < 0 || ee.search(cobroAntes) > ee.indexOf("conCandado(")) no(EN, "entregarEncargo: el candado del cobro va antes que el de la operación");
  const EC = "apps/web/lib/encargos.ts", ec = sinComent(EC);
  for (const n of ["cancelarEncargo", "cancelarEncargoNegocio"]) {
    const i = ec.indexOf(`async function ${n}(`), t = i < 0 ? "" : ec.slice(i, ec.indexOf("\n}", i));
    if (t.indexOf("await tomarCobro(c, ") < 0 || t.indexOf("await tomarCobro(c, ") > t.indexOf("for update of o")) no(EC, `${n}: el candado del cobro va antes que el de la operación`);
  }
  const ca = fn("pasarACaja");
  if (ca.indexOf("await tomarCobros(c, op);") < 0 || ca.indexOf("await tomarCobros(c, op);") > ca.indexOf("kind = 'full' order by id desc limit 1") || !/if \(!p \|\| !\(p\.st === "released" \|\| \(p\.st === "held" && rechazada\)\)\) return null;/.test(ca)) no(A, "pasarACaja: relee el cobro con candado; si resultó cobrado, no se mueve");
  if (ca.indexOf("await deberCaja(c, op, u.num);") < ca.indexOf("update operations set status = 'confirmed'") || ca.indexOf("await saldar(`caja-${x.num}`)") < ca.indexOf("await deberCaja(c, op, u.num);")) no(A, "pasarACaja: la deuda de lo retenido se escribe en la misma transacción y se salda después");
  if (!/\(status = 'done' and stage = 'picked_up' or status = 'confirmed' and \$2 = 'released'\) and pay_mode = 'app' and details->>'como' = 'pagado'\s*returning/.test(ca)) no(A, "pasarACaja: un update condicionado desde el estado exacto de la entrega");

  // (4) El código no sale de la vista del cliente.
  const cc = fn("codigoDelCliente");
  if (!/o\.user_id = \$2::uuid/.test(cc)) no(A, "codigoDelCliente: el código se lee solo para quien hizo el apartado");
  const resto = a.replace(cc, "").replace(en, "");
  if (/\bdc\.cliente\b|select cliente\b|\bdc\.\*|select \* from delivery_codes|dc\.recogida\b/.test(resto)) no(A, "el código de recogida se lee fuera de la vista del cliente (codigoDelCliente) y de la entrega");
  if ((a.match(/codigoDelCliente\(/g) ?? []).length !== 2 || !/codigoDelCliente\(x\.op, userId\)/.test(fn("apartadoVista"))) no(A, "codigoDelCliente se llama solo desde apartadoVista");
  if (/\bk\.cliente\b(?!\) \{)/.test(en.replace("codigo !== k.cliente", ""))) no(A, "entregarPagado: el código guardado solo se compara; no sale en una respuesta, un evento ni un aviso");
  for (const l of a.split("\n")) if (/(avisar|avisarNegocio|ev)\(/.test(l) && /\$\{codigo|\bcodigo[,:]|codigo \}/.test(l)) no(A, `un aviso o un evento lleva el código: ${l.trim().slice(0, 80)}`);
  if (/a\.codigo/.test(sinComent(P))) no(P, "la auditoría del panel no lleva el código que se escribió");
  if (["apartadoAccionPanel", "apartadoNoEntregado"].some((f2) => !/accesoPanel\(id, "ord"\)/.test(sinComent(P).split(`export async function ${f2}(`)[1]?.split("export async function ")[0] ?? ""))) no(P, "entregar pide la parte de órdenes del panel (ord)");
  const migs = readdirSync(DM).filter((f) => f.endsWith(".sql")).sort().map((f) => readFileSync(`${DM}/${f}`, "utf8").replace(/--[^\n]*/g, ""));
  if (migs.some((t) => /'apt_\w+'[^\n]*\n?[^\n]*\{(codigo|code|pin)\}/.test(t))) no(DM, "una plantilla de aviso de apartados lleva el código");

  // (5) El impuesto.
  if (/\b(?:i|items|it)\.tax_pct\b|(?<!l\.)\btax_pct::/.test(a)) no(A, "el impuesto de lo que se paga en línea no sale de items.tax_pct: sale de tasa_articulo (tasasDe)");
  const ta = fn("tasasDe");
  if (!/tasa_articulo\(i\.id, coalesce\(\(select a\.city_id from user_addresses a where a\.id = \$3::uuid and a\.user_id = \$4::uuid and a\.removed_at is null\), b\.city_id\)\)/.test(ta)) no(A, "tasasDe: la tasa es la de la ciudad de destino (la dirección de esa persona) y, si no, la del negocio");
  if (!/coalesce\(\(x\.details->>'imp'\)::boolean, false\) then coalesce\(sum\(round\(l\.line_total_cents \* tasa_de_linea\(l\) \/ 100\)\), 0\)/.test(a)) no(A, "recalcular: el impuesto sale de la tasa guardada en la línea y solo si el apartado nació con impuesto (details.imp)");
  if (!/a\.city_id is null and a\.state <> bc\.state\) then 0/.test(ta)) no(A, "tasasDe: a otro estado (sin regla cargada) no se cobra el impuesto del estado del negocio");
  for (const x of ["apps/web/lib/mercado.ts", "apps/web/lib/pedir.ts"]) if (/(?<!l\.)\btax_pct::/.test(sinComent(x)) || !/tasa_articulo_o_nula\(i\.id, /.test(sinComent(x))) no(x, "el impuesto de un producto sale de tasa_articulo_o_nula (su ciudad; sin tasa no se vende), no de items.tax_pct");
  const m = readFileSync(M, "utf8").replace(/--[^\n]*/g, "");
  if (/create or replace function tasa_articulo/.test(m) || !/if to_regprocedure\('tasa_articulo\(bigint, text\)'\) is null then/.test(m)) no(M, "tasa_articulo se crea aquí solo si no existe (otra migración la define con más detalle)");
  if (migs.some((t) => { const c = /function tasa_articulo\([\s\S]*?\$(q?)\$([\s\S]*?)\$\1\$/.exec(t); return c && !/raise exception/.test(c[2]); })) no(DM, "tasa_articulo: sin tasa da error, nunca null ni un valor supuesto");

  // (6) La base y el panel.
  if (!/new\.kind = 'hold' and new\.details->>'como' = 'pagado' and new\.pay_mode = 'app' and new\.status = 'confirmed'/.test(ultimaFn("operations_codigos"))) no(DM, "operations_codigos: el apartado pagado en línea recibe su código al confirmarse");
  if (!/\('tiendas\.pago_recoger', legal_entorno\(\) = 'pruebas', true,/.test(m)) no(M, "tiendas.pago_recoger nace encendido solo en una base de pruebas, y por ciudad");
  if (!/if \(p\.payPickup && h\.payPickupFalta === "tarjeta"\) return no\(/.test(sinComent(R)) || !/if \(p\.payPickup && h\.payPickupFalta === "ciudad"\) return no\(/.test(sinComent(R))) no(R, "«Cobrar en línea lo que recogen» pide la tarjeta encendida y su ciudad");
}
