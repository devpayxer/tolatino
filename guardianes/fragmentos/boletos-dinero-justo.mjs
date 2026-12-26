// 23 dic · Guardián boletosDineroJusto: el dinero de los boletos dice y hace lo que pasó. Los fallos reales: la tarjeta que pagó no quedaba predeterminada; la ficha del evento sumaba la comisión sin restar lo devuelto; y «me cobraron dos veces» se devolvía del dinero del organizador, con
// el boleto valiendo, sin mirar si de verdad había dos cobros.
//   (1) la regla de la predeterminada tiene UNA copia (cobros › dejarPredeterminada) y los boletos la usan solo con el cobro hecho y la tarjeta viva;
//   (2) en Eventos nadie suma la comisión de los cobros: sale del libro (evt_liq_calc), que no le resta al organizador lo que pagó To'Latino;
//   (3) una devolución de boletos que hace el equipo (Colas y Soporte) pasa por lib/boletos-devolucion-equipo: mira otra vez con las órdenes bloqueadas, exige la huella de lo que enseñó la
//       hoja, solo la cortesía la paga To'Latino, y deja UNA frase para todos.
//   (4) (S-61) los plazos de un boleto cuentan desde SU primer día (lib/boletos-ventana), nunca desde la fecha de la orden, donde se decide y en lo que dice la pantalla.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesBoletosDineroJusto.cjs. Lo que pasa de verdad: pruebas/e2e/evt-equipo-dinero.cjs.
import { createRequire } from "node:module";
const G = "boletosDineroJusto";
export const NOMBRE = G;
const L = "apps/web/lib/", B = L + "boletos.ts", C = L + "cobros.ts", Q = L + "boletos-devolucion-equipo.ts", S = L + "soporte-equipo.ts", K = "apps/web/app/admin/acciones-colas.ts", H = "apps/web/app/admin/Colas.tsx", V = L + "boletos-ventana.ts", D = L + "boletos-despues.ts";
const EVT = /^apps\/web\/lib\/(boletos|evt|evento|patrocinio-evento|puerta)[^/]*\.ts$/;
export function boletosDineroJusto({ existsSync, falla, sinComent, archivos, readFileSync }) {
  for (const f of [B, C, Q, S, K, H, V, D]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del dinero de los boletos");
  const ultima = (n) => { let f; try { f = createRequire(import.meta.url)("../../pruebas/lib/ultima-fn.cjs").archivoUltimaFn(n); } catch { /* nadie la define */ }
    return [f ?? B, f ? readFileSync(f, "utf8").replace(/--[^\n]*/g, "").replace(/\s+/g, " ") : ""]; };
  const evt = archivos.filter((x) => EVT.test(x) && existsSync(x));
  // (1)
  for (const f of archivos.filter((x) => /^apps\/web\/(lib|app)\/.*\.tsx?$/.test(x) && existsSync(x))) {
    const s = readFileSync(f, "utf8"); if (!s.includes("is_default")) continue;
    const n = (sinComent(f).match(/set is_default = \(stripe_pm_id/g) ?? []).length;
    if (n > (f === C ? 1 : 0)) falla(G, f, 0, "la regla de la tarjeta predeterminada tiene una sola copia: cobros › dejarPredeterminada");
  }
  const b = sinComent(B), mc = b.slice(b.indexOf("async function marcarCobrado("), b.indexOf("\n}", b.indexOf("async function marcarCobrado(")));
  if (!/if \(pid\) await txAcceso\([\s\S]*tarjeta_viva\(p\.user_id, p\.payment_method\)[\s\S]*\.dejarPredeterminada\(c, p\.uid, p\.pm\)/.test(mc)) falla(G, B, 0, "la tarjeta que pagó los boletos queda predeterminada, con el cobro hecho y si sigue viva");
  // (2)
  for (const f of [...evt, "apps/web/app/admin/EventosAdmin.tsx"]) if (existsSync(f) && /sum\(\s*(?:\w+\.)?fee_cents\b/.test(sinComent(f).replace(/sum\(t\.fee_cents\)/g, ""))) falla(G, f, 0, "la comisión de un evento sale del libro (evt_liq_calc), nunca de sumar la de los cobros: lo devuelto la baja");
  const [fl, l] = ultima("evt_tramo_calc"), fn = l.slice(l.indexOf("create or replace function evt_tramo_calc("), l.indexOf("create or replace function evt_liq_calc(")); // un solo cuerpo desde la 1372 (liquidacionUnaSola)
  // 24 dic (S-46 con S-61, 1267) · Dos ramas la escribieron a la vez y la última en aplicarse pisaba a la otra: la vigente lleva las dos reglas.
  if (!/d\.id = fid and d\.status = 'cancelled'\) as cx/.test(fn) || !/t\.status in \('valid', 'used'\) and d\.status = 'cancelled' and \(p_tramo is null/.test(fn) || /e\.status = 'cancelled'/.test(fn)) falla(G, fl, 0, "la liquidación mira la FECHA cancelada, no el evento: la que ya pasó se liquida como cualquier otra");
  if (!/greatest\(0, coalesce\(t\.price_cents, n\.line_total_cents, 0\) - l\.fee_kept_cents\) as venta/.test(fn) || !/v\.id = r\.id or v\.lines_of = r\.id\)\), 0\) as boletos/.test(fn) || !/not v\.keep_transfer and v\.lines_of is null/.test(fn)) falla(G, fl, 0, "el libro resta la venta de cada boleto devuelto (también con su devolución de otra vez) y no la cortesía de To'Latino");
  if (!/l\.refund_id is null\), 0\) as sin_saldo/.test(fn) || !/least\(case when sobra then amt else sin_saldo end, amt - dev0 - lost2\)/.test(fn)) falla(G, fl, 0, "unos boletos anulados sin saldo no dejan dinero al organizador (la constancia de ticket_refund_lines)");
  if (!/case when lost > 0 then lost \+ nuestro else 0 end/.test(fn)) falla(G, fl, 0, "con una disputa perdida, la cortesía de antes no queda como dinero del organizador");
  const [fc, cd] = ultima("refunds_conserva_drive");
  if (!/new\.initiated_by <> 'admin' or new\.actor_id is null/.test(cd)) falla(G, fc, 0, "una cortesía de boletos solo la pide una persona del equipo");
  // (4)
  if (!/min\(z\.starts_at\), d\.starts_at\) from unnest\(bol_fechas_validas\(t\.id\)\) f\(id\) join event_dates z on z\.id = f\.id/.test(sinComent(V))) falla(G, V, 0, "el plazo de un boleto cuenta desde el primero de SUS días (bol_fechas_validas)");
  for (const f of archivos.filter((x) => /^apps\/web\/(lib|app)\/.*\.tsx?$/.test(x) && existsSync(x))) {
    if (!/bol_(cancelar|transferir)_h/.test(readFileSync(f, "utf8"))) continue;
    if (/\bstarts_at\s*-\s*make_interval\(hours => [^)]*bol_(cancelar|transferir)_h/.test(sinComent(f))) falla(G, f, 0, "un plazo de los boletos se cuenta desde la fecha de la orden (la última en varios días): usa INICIO_BOLETO");
  }
  const dd = sinComent(D), cb = dd.slice(dd.indexOf("export async function cancelarBoletos("), dd.indexOf("export async function devolverDesdePanel(")), i5 = cb.search(/\$\{INICIO_BOLETO\} - make_interval\(hours => \$\{cfgSql\("bol_cancelar_h"\)\}\) <= now\(\)[^\n]*\n\s*if \(tarde\) throw no\(/);
  if (i5 < 0 || i5 > cb.indexOf("await calcular(") || !/\$\{CANCELAR_HASTA\} > now\(\) as abierto/.test(dd)) falla(G, D, 0, "cancelar mira el plazo de CADA boleto elegido, en el servidor y antes de devolver");
  const tf = dd.slice(dd.indexOf("export async function transferir("), dd.indexOf("export async function cancelarTransferencia("));
  if (!/\$\{TRANSFERIR_HASTA\} > now\(\) as abierto/.test(tf) || !/if \(!b\.abierto\) throw/.test(tf) || !/\$9, \$\{TRANSFERIR_HASTA\} from tickets t/.test(tf)) falla(G, D, 0, "transferir mira el plazo del boleto, y quien lo recibe tiene hasta esa misma hora");
  // (3)
  const q = sinComent(Q);
  if (!/export async function planEquipo\([\s\S]*?mirar\(c, opId, true\)[\s\S]*?p\.k === e\.modo && p\.huella === e\.huella/.test(q) || !/operations where id = any\(\$1::bigint\[\]\) order by id for update[\s\S]*payments where operation_id = any\(\$1::bigint\[\]\) order by id for update/.test(q)) falla(G, Q, 0, "lo elegido se mira otra vez con las órdenes y sus cobros bloqueados, y tiene que ser lo que enseñó la hoja");
  if (!/conservar: plan\.k === "cortesia"/.test(q)) falla(G, Q, 0, "solo la cortesía la paga To'Latino");
  if (!/centavos > plan\.monto/.test(q)) falla(G, Q, 0, "una cortesía no pasa de lo que queda cobrado");
  if (!/if \(!rep \|\| rep\.iguales\)/.test(q)) falla(G, Q, 0, "con un cobro repetido de verdad, lo que se devuelve es el repetido");
  if (!/'team_refund'/.test(q) || !/dinero = dineroDevolucion\("hecha", d\.monto\);[^]*?que: d\.que, dinero \}/.test(q) || !/num: o\.num, que: d\.que \}/.test(q)) falla(G, Q, 0, "la persona y el organizador leen la misma frase que queda anotada");
  if (!/const buenaDe = \(p: Cobro\) => p\.st === "confirmed" && !p\.disp &&/.test(q) || !/if \(mios\.length > 1 && mios\.some\(\(p\) => p\.disp\)\) return/.test(q)) falla(G, Q, 0, "la compra que se queda no puede estar en disputa con el banco");
  const at = dd.slice(dd.indexOf("export async function anotarDevolucionTotal("), dd.indexOf("export async function previoDevolucionTotal("));
  if (!/p\.amount_cents - \$\{DEVUELTO_COBRO\}\)::int as resto/.test(q) || !/for update`, \[o\.pid\]\);\s*const cobro = [\s\S]*?\$\{DEVUELTO_COBRO\} as ya/.test(at)) falla(G, Q, 0, "lo que queda de un cobro es la misma cuenta en la hoja y al anotar (DEVUELTO_COBRO), con el cobro bloqueado");
  if (!/insert into ticket_refund_lines \(refund_id,[^`]*select null::bigint, \$1::bigint, q\.t/.test(at)) falla(G, D, 0, "al anular boletos sin saldo queda su línea en $0: sin ella el organizador cobraría por ellos");
  const w = sinComent(C);
  if (!sinComent(V).includes("export const DEVUELTO_COBRO = `cobro_devuelto(p.id)`;")) falla(G, V, 0, "lo que ya volvió de un cobro de boletos es la cuenta de la base (cobro_devuelto)");
  // 24 dic · Sin saber cuánto volvió ya (una nuestra en camino que Stripe pudo hacer), nadie decide: ni la hoja ofrece ni se anota nada.
  const ve = sinComent(V);
  if (!/export const DEVUELTO_EN_DUDA = `\(p\.refunded_cents > \$\{HECHAS\} and p\.refunded_cents < p\.amount_cents and exists \(select 1 from refunds r\s+where r\.payment_id = p\.id and r\.status = 'pending' and r\.sent_at is not null and r\.manual_at is null and r\.amount_cents <= p\.refunded_cents - \$\{HECHAS\}\)\)`/.test(ve)
    || !/\$\{DEVUELTO_EN_DUDA\} as duda[\s\S]*?if \(cobro\?\.duda && !cobro\.disp && \["captured", "partially_refunded"\]\.includes\(cobro\.pst\)\) throw new NoD\(EN_DUDA\);[\s\S]*?update ticket_transfers/.test(at)
    || !/if \(L\.some\(\(p\) => p\.op === opId && p\.duda && !p\.disp\)\) return \{ planes: \[\], aviso: EN_DUDA \};/.test(q) || !/!p\.disp && !p\.duda && p\.resto > 0/.test(q)) falla(G, V, 0, "con una devolución nuestra en camino que Stripe pudo hacer ya, no se decide cuánto falta: se espera (DEVUELTO_EN_DUDA)");
  if (!/export async function deEquipo\(id: string\): Promise<boolean> \{\s*return !!\(await qAcceso\(\{ sistema: "cobros" \}/.test(sinComent(C))) falla(G, C, 0, "si la devolución la hizo el equipo se pregunta declarando quién (el cobro tiene RLS)");
  if (!/const vale = \(p: Cobro\) => p\.st === "confirmed" && p\.validos > 0;/.test(q) || (q.match(/sigue valiendo/g) ?? []).length !== (q.match(/(?:vale\((?:buena|p)\)|x\.vale) \? (?:\{ es: )?[`"][^`"?]*sigue valiendo/g) ?? []).length) falla(G, Q, 0, "«sigue valiendo» solo de una orden confirmada con un boleto válido");
  if (!/where r\.id = \$1::bigint and r\.status = 'done' limit 1/.test(q) || !/if \(equipo\) await [^\n]*avisarHecha\(id, h\.caso\);\s*else if \(!\(await sinDecir\(h\.op\)\)\) await [^\n]*"pay_refund"/.test(w) || !/if \(h\.caso && !equipo\)/.test(w)) falla(G, C, 0, "la devolución del equipo se avisa una vez y solo cuando el dinero salió");
  if (!/stripe_pm_id = \$2 and status = 'active'\)`, \[userId, pm\]/.test(w)) falla(G, C, 0, "solo una tarjeta viva queda predeterminada");
  const k = sinComent(K), ds = k.slice(k.indexOf("export async function decidirSop(")), s = sinComent(S), rd = s.slice(s.indexOf("export async function resolverYDevolver("));
  const i1 = ds.search(/if \(q\.k === "tickets"\) \{\s*if \(!elec\) return/), i2 = ds.indexOf("cobros.anotarDevolucionPago(");
  if (i1 < 0 || i1 > i2 || !/que: b\.d\.que\.es/.test(ds)) falla(G, K, 0, "Colas: una orden de boletos se devuelve diciendo cuál devolución es, y la auditoría guarda la misma frase");
  const j1 = rd.indexOf("if (deBoletos && !elec) return"), j2 = rd.indexOf("equipoB.anotarEquipo("), j3 = rd.indexOf("cobros.anotarDevolucionPago(");
  if (j1 < 0 || j2 < j1 || j3 < j2 || !/que: b\.d\.que\.es/.test(rd)) falla(G, S, 0, "Soporte: una orden de boletos se devuelve diciendo cuál devolución es, y la auditoría guarda la misma frase");
  if (!/warning=\{(?:\([^\n]*\) \?\? )?c\.elegir\?\.items\.find\(\(x\) => x\.k === elegido\)\?\.dice\}/.test(sinComent(H)) || !/dice: t\(x\.dice\)/.test(sinComent(H))) falla(G, H, 0, "la hoja dice quién lo paga y qué pasa con el boleto antes de confirmar");
}
