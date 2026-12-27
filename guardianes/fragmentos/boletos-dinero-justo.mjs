// 23 dic · Guardián boletosDineroJusto: el dinero de los boletos dice y hace lo que pasó. Los fallos reales: la tarjeta que pagó no quedaba predeterminada; la ficha del evento sumaba la comisión sin restar lo devuelto; y «me cobraron dos veces» se devolvía del dinero del organizador, con
// el boleto valiendo, sin mirar si de verdad había dos cobros.
//   (1) la regla de la predeterminada tiene UNA copia (cobros › dejarPredeterminada) y los boletos la usan solo con el cobro hecho y la tarjeta viva;
//   (2) en Eventos nadie suma la comisión de los cobros: sale del libro (evt_liq_calc), que no le resta al organizador lo que pagó To'Latino;
//   (3) una devolución de boletos que hace el equipo (Colas y Soporte) pasa por lib/boletos-devolucion-equipo: mira otra vez con las órdenes bloqueadas, exige la huella de lo que enseñó la
//       hoja, solo la cortesía la paga To'Latino, y deja UNA frase para todos.
//   (4) (S-61) los plazos de un boleto cuentan desde SU primer día (lib/boletos-ventana), nunca desde la fecha de la orden, donde se decide y en lo que dice la pantalla.
//   (5) (24 dic) lo que falta por devolver en una fecha cancelada (disputa ganada, segundo cobro) se anota una vez, con su llave, y lo termina el barrido; quien cancela tras una cortesía
//       recibe lo que queda; una nuestra en duda no se marca a mano sin preguntar; el panel dice lo que va a volver; cada boleto dice su día.
//   (7) (Seguridad · S-123) con el cobro en disputa se espera al banco; al cerrarse vuelve solo lo que falta, una vez, y la base no deja pagarlo de más.
//   (6) (Seguridad · S-69) el dinero de un evento solo sale del servidor para quien tiene «Cobros».
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesBoletosDineroJusto.cjs. Lo que pasa de verdad: pruebas/e2e/evt-equipo-dinero.cjs.
import { createRequire } from "node:module";
const G = "boletosDineroJusto";
export const NOMBRE = G;
const L = "apps/web/lib/", B = L + "boletos.ts", C = L + "cobros.ts", Q = L + "boletos-devolucion-equipo.ts", S = L + "soporte-equipo.ts", K = "apps/web/app/admin/acciones-colas.ts", H = "apps/web/app/admin/Colas.tsx", V = L + "boletos-ventana.ts", D = L + "boletos-despues.ts", X = L + "boletos-deuda.ts", W = L + "disputas.ts", E = L + "evt-cambios.ts", P = "apps/web/app/panel/[id]/[[...r]]/page.tsx", N = "apps/web/app/panel/acciones-eventos.ts";
const EVT = /^apps\/web\/lib\/(boletos|evt|evento|patrocinio-evento|puerta)[^/]*\.ts$/;
export function boletosDineroJusto({ existsSync, falla, sinComent, archivos, readFileSync }) {
  for (const f of [B, C, Q, S, K, H, V, D, X, W, E, P, N]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del dinero de los boletos");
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
  const [fl, l] = ultima("evt_tramo_calc"), i0 = l.indexOf("create or replace function evt_tramo_calc("), fn = l.slice(i0, l.indexOf("$$;", i0)); // 1372: la cuenta vive ahí (liquidacionUnaSola)
  // 24 dic (S-46 con S-61) · Dos ramas la escribieron a la vez y la última en aplicarse pisaba a la otra: la vigente lleva las dos reglas.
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
  if (!/'team_refund'/.test(q) || !/que = decirEquipo\(d\.que\)[^]*?dinero = dineroDevolucion\("hecha", d\.monto\);[^]*?que, dinero \}/.test(q) || (q.match(/num: o\.num, que \}/g) ?? []).length < 2) falla(G, Q, 0, "la persona y el organizador leen la misma frase que queda anotada");
  if (!/const buenaDe = \(p: Cobro\) => p\.st === "confirmed" && !p\.disp &&/.test(q) || !/if \(mios\.length > 1 && mios\.some\(\(p\) => p\.disp\)\) return/.test(q)) falla(G, Q, 0, "la compra que se queda no puede estar en disputa con el banco");
  const at = dd.slice(dd.indexOf("export async function anotarDevolucionTotal("), dd.indexOf("export async function previoDevolucionTotal("));
  if (!/greatest\(0, \$\{QUEDA_EQUIPO\} - \$\{POR_FUERA\}\)::int as resto/.test(q) || !/for update`, \[o\.pid\]\);\s*const cobro = [\s\S]*?\$\{x\.por === "admin" \? `p\.amount_cents - \$\{QUEDA_EQUIPO\}` : DEVUELTO_COBRO\} as ya/.test(at)) falla(G, Q, 0, "lo que queda de un cobro es la misma cuenta en la hoja y al anotar (la de la base; el equipo, la suya), con el cobro bloqueado");
  if (!/insert into ticket_refund_lines \(refund_id,[^`]*select null::bigint, \$1::bigint, q\.t/.test(at)) falla(G, D, 0, "al anular boletos sin saldo queda su línea en $0: sin ella el organizador cobraría por ellos");
  const w = sinComent(C);
  if (!sinComent(V).includes("export const DEVUELTO_COBRO = `cobro_devuelto(p.id)`;")) falla(G, V, 0, "lo que ya volvió de un cobro de boletos es la cuenta de la base (cobro_devuelto)");
  // 24 dic · Sin saber cuánto volvió ya (una nuestra en camino que Stripe pudo hacer), nadie decide: ni la hoja ofrece ni se anota nada.
  const ve = sinComent(V);
  if (!/export const DEVUELTO_COBRO = `cobro_devuelto\(p\.id\)`;/.test(ve) || !/export const DEVUELTO_EN_DUDA = `\(cobro_en_duda\(p\.id\) is not null\)`;/.test(ve)
    || !/export const QUEDA_EQUIPO = `cobro_tope_equipo\(p\.id\)`;/.test(ve) || !/export const EN_CAMINO = `\(cobro_en_duda\(p\.id\) is not distinct from 'camino'\)`;/.test(ve)
    || !/\$\{EN_CAMINO\} as duda/.test(q)
    || !/\$\{x\.por === "admin" \? EN_CAMINO : DEVUELTO_EN_DUDA\} as duda[\s\S]*?if \(cobro\?\.duda && !cobro\.disp && \["captured", "partially_refunded"\]\.includes\(cobro\.pst\)\) throw new NoD\(EN_DUDA\);[\s\S]*?update ticket_transfers/.test(at)
    || !/if \(L\.some\(\(p\) => p\.op === opId && p\.duda && !p\.disp\)\) return \{ planes: \[\], aviso: EN_DUDA \};/.test(q) || !/!p\.disp && !p\.duda && p\.resto > 0/.test(q)) falla(G, V, 0, "con una devolución nuestra en camino que Stripe pudo hacer ya, no se decide cuánto falta: se espera (DEVUELTO_EN_DUDA)");
  if (!/export async function deEquipo\(id: string\): Promise<boolean> \{\s*return !!\(await qAcceso\(\{ sistema: "cobros" \}/.test(sinComent(C))) falla(G, C, 0, "si la devolución la hizo el equipo se pregunta declarando quién (el cobro tiene RLS)");
  if (!/const vale = \(p: Cobro\) => p\.st === "confirmed" && p\.validos > 0;/.test(q) || (q.match(/sigue valiendo/g) ?? []).length !== (q.match(/(?:vale\((?:buena|p)\)|x\.vale) \? (?:\{ es: )?[`"][^`"?]*sigue valiendo/g) ?? []).length) falla(G, Q, 0, "«sigue valiendo» solo de una orden confirmada con un boleto válido");
  // EVT-32 · Lo guardado no dice si la compra vale: eso se mira al leer, con el evento y sus boletos de ahora, y quien lee la nota la dice con decirEquipo.
  const qh = q.slice(q.indexOf("function queSeHizo("), q.indexOf("\n}", q.indexOf("function queSeHizo(")));
  if (/valiendo|valid|conserva|keeps/.test(qh) || !/JSON\.stringify\(\{ \.\.\.hecho, devolucion: rf, modo: plan\.k, buena \}\)/.test(q)) falla(G, Q, 0, "lo que se guarda de una devolución del equipo es solo lo que se hizo, nunca si el boleto vale");
  if (!/d\.status <> 'cancelled' and e\.status <> 'cancelled'\) then null\s+when exists \(select 1 from tickets t where t\.operation_id = b\.id and t\.status = 'valid'[^`]*z\.ends_at > now\(\)\)\) then 'vale'/.test(ve) || (ve.match(/sigue valiendo/g) ?? []).length !== (ve.match(/x\.hoy === "vale" \? con\([`"][^`"]*sigue valiendo/g) ?? []).length) falla(G, V, 0, "«sigue valiendo» se decide con el estado de ahora: el evento en pie y un boleto válido de un día que no pasó");
  for (const f of archivos.filter((z) => /^apps\/web\/(lib|app)\/.*\.tsx?$/.test(z) && existsSync(z))) if (/select v\.note from operation_events v[^`]*'team_refund'/.test(readFileSync(f, "utf8"))) falla(G, f, 0, "la frase de una devolución del equipo se lee con NOTA_EQUIPO y se dice con decirEquipo");
  if (!/where r\.id = \$1::bigint and r\.status = 'done' limit 1/.test(q) || !/if \(equipo\) await [^\n]*avisarHecha\(id, h\.caso\);\s*else if \(!\(await sinDecir\(h\.op\)\)\) await [^\n]*"pay_refund"/.test(w) || !/if \(h\.caso && !equipo\)/.test(w)) falla(G, C, 0, "la devolución del equipo se avisa una vez y solo cuando el dinero salió");
  if (!/stripe_pm_id = \$2 and status = 'active'\)`, \[userId, pm\]/.test(w)) falla(G, C, 0, "solo una tarjeta viva queda predeterminada");
  const k = sinComent(K), ds = k.slice(k.indexOf("export async function decidirSop(")), s = sinComent(S), rd = s.slice(s.indexOf("export async function resolverYDevolver("));
  const i1 = ds.search(/if \(q\.k === "tickets"\) \{\s*if \(!elec\) return/), i2 = ds.indexOf("cobros.anotarDevolucionPago(");
  if (i1 < 0 || i1 > i2 || !/que: b\.d\.que\.es/.test(ds)) falla(G, K, 0, "Colas: una orden de boletos se devuelve diciendo cuál devolución es, y la auditoría guarda la misma frase");
  const j1 = rd.indexOf("if (deBoletos && !elec) return"), j2 = rd.indexOf("equipoB.anotarEquipo("), j3 = rd.indexOf("cobros.anotarDevolucionPago(");
  if (j1 < 0 || j2 < j1 || j3 < j2 || !/que: b\.d\.que\.es/.test(rd)) falla(G, S, 0, "Soporte: una orden de boletos se devuelve diciendo cuál devolución es, y la auditoría guarda la misma frase");
  if (!/warning=\{\[[^\n]*previo\.t, c\.elegir\?\.items\.find\(\(x\) => x\.k === elegido\)\?\.dice\]\.filter\(Boolean\)\.join\(" "\) \|\| undefined\}/.test(sinComent(H)) || !/dice: t\(x\.dice\)/.test(sinComent(H))) falla(G, H, 0, "la hoja dice quién lo paga y qué pasa con el boleto antes de confirmar");
  // (5)
  const x = sinComent(X), dw = sinComent(W), ev = sinComent(E), av = x.slice(x.indexOf("export async function anotarVueltaDisputa("), x.indexOf("async function dejarEscrito("));
  if (!/if \(!FINAL\.includes\(st\) \|\|[\s\S]*boletos = o\?\.k === "tickets";\s*if \(boletos\) await \(await import\("\.\/boletos-deuda"\)\)\.anotarVueltaDisputa\(d\.id\)/.test(dw)) falla(G, W, 0, "al ganar una disputa de una fecha cancelada (o al cerrarse como sea) se anota lo que se le debe a la persona");
  if (!/if \(!v \|\| v\.ya \|\| v\.duda \|\| !\(v\.monto > 0\)\) return null;/.test(av) || !/idem: v\.llave,/.test(av) || !/const LLAVE = `'evtdsp-' \|\| x\.id \|\| case when \$\{DEL_BANCO\} > 0 then '-parte' else '' end`;/.test(x) || !/\$\{YA_ANOTADA\(LLAVE\)\} as ya,[^`]*\$\{LLAVE\} as llave/.test(x) || !/from operations o where[^\n]*for update[\s\S]*from payments p where[^`]*for update/.test(av)) falla(G, X, 0, "la devolución de una disputa ganada va una vez, con su llave, con el cobro bloqueado y nunca en duda");
  if (!/then \$\{RESTO_COBRO\} - \$\{POR_FUERA\}\s/.test(x) || !/export const QUEDA_COBRO = `cobro_queda\(p\.id\)`/.test(ve)) falla(G, X, 0, "lo que se debe de un cobro sale de la misma cuenta de lo devuelto (QUEDA_COBRO)");
  // (7) Seguridad · S-123
  if (!/export const EN_EL_BANCO = `exists \(select 1 from disputes w where w\.status in \('needs_response', 'under_review'\) and \(w\.payment_id = p\.id or \(w\.payment_id is null/.test(ve) || (x.match(/and not \$\{EN_EL_BANCO\}/g) ?? []).length < 3) falla(G, X, 0, "con una disputa abierta de ese cobro se espera al banco");
  if (!/export const RESTO_COBRO = `greatest\(0, least\(\$\{QUEDA_COBRO\}, p\.amount_cents - \$\{DEVUELTO_COBRO\} - \$\{DEL_BANCO\}\)\)`/.test(ve) || !/const CERRADA = `x\.status in \('won', 'lost', 'accepted'\)`/.test(x) || !/least\(f\.amount_cents - refunds_banco_libre\(p\.id\), \$\{RESTO_COBRO\} - \$\{POR_FUERA\} - \$\{CARGOS\}\)/.test(x) || !/z\.status in \('won', 'lost', 'accepted'\) and not v\.ya/.test(x)) falla(G, X, 0, "cerrada la disputa, vuelve solo lo que falta después de lo que dio el banco");
  const otra = ultima("refunds_otra_vez")[1], alb = ultima("refunds_al_banco")[1], fuera = ultima("refunds_por_fuera")[1];
  if (!/'\^evtdsp-\[0-9\]\{1,18\}-parte\$'/.test(otra) || !/new\.amount_cents <= f\.amount_cents - refunds_banco_libre\(new\.payment_id\)/.test(otra)) falla(G, X, 0, "la base: el resto de una fallida nunca pasa de lo que el banco no dio");
  if (!/usado := greatest\(usado, tope - refunds_banco_libre\(pid\)\);/.test(alb)) falla(G, X, 0, "la base: el dinero del banco no da por pagado también el resto que falló");
  if (!/h\.id = coalesce\(r\.lines_of, r\.id\) and h\.initiated_by in \('event_cancelled', 'event_moved'\)/.test(x) || !/h\.id = coalesce\(old\.lines_of, old\.id\) and h\.initiated_by in \('event_cancelled', 'event_moved'\)/.test(fuera) || !/h\.id = coalesce\(z\.lines_of, z\.id\) and h\.initiated_by in \('event_cancelled', 'event_moved'\)/.test(sinComent(L + "dinero-alertas.ts"))) falla(G, X, 0, "de una devolución fallida decide la primera de su cadena, no quién pidió la última");
  const eq = sinComent(Q), an = sinComent(L + "dinero-alertas.ts");
  if (!/: p\.solo \? \{ es: `El banco cerró[^`]*`?/.test(eq) || !/solo: solo\.has\(enBanco\.id\)/.test(eq) || !/p\.deOtro && !solo\.has\(p\.id\) && p\.validos \+ p\.usados === 0\) p\.disp = false/.test(eq)) falla(G, Q, 0, "la hoja solo dice que sale solo si de verdad va a salir; la fallida de otra persona la devuelve el equipo");
  if (!/or cobro_sin_boletos\(old\.payment_id\)\)/.test(fuera) || !/or cobro_sin_boletos\(z\.payment_id\)\)/.test(an)) falla(G, X, 0, "por fuera tampoco se paga entera la fallida de otra persona que el banco cubrió en parte");
  if (!/if cobro_tras_banco\(pid\) = 0 and not exists/.test(alb) || !/YA_LO_TIENE\)/.test(x)) falla(G, X, 0, "una fallida de quien ya lo tiene todo se cierra sola: no retiene la liquidación para siempre");
  if (!/raise exception 'por_fuera: el banco ya devolvió una parte/.test(fuera)) falla(G, X, 0, "la base: una fallida que el banco cubrió en parte no se paga entera por fuera");
  if (!/`evtsob-\$\{x\.pid\}`/.test(x) || !/if \(!v \|\| v\.duda\) return null;/.test(x) || !/anotarCobroDeMas\(/.test(ev)) falla(G, X, 0, "el segundo cobro de una orden cancelada vuelve, una vez");
  if (!/await barrerElecciones\(B\)/.test(ev) || !/boletos-deuda"\)\)\.barrerDeudas\(\)/.test(sinComent(L + "barrido.ts"))) falla(G, E, 0, "lo que quedó sin anotar lo termina el barrido");
  if (!/dineroDeDisputaCerrada\(d\.id\)[\s\S]*if \(deQuien\) return/.test(dw)) falla(G, W, 0, "al organizador no se le dice que se queda un dinero que vuelve a la persona");
  if (!/if \(k\.total > 0\) topar\(k, await restoDe\(c, o\.pid\)\)/.test(cb) || !/const k = topar\(await calcular\([^\n]*await restoDe\(c, o\.pid\)\)/.test(dd)) falla(G, D, 0, "quien cancela después de una cortesía recibe lo que queda del cobro");
  if (!/qAcceso<[^\n]*>\(\{ negocio \}, POR_DEVOLVER, \[eventoId, todas\]\)/.test(ev) || !/count\(distinct z\.op\) filter \(where z\.vuelve > 0\)::int as ordenes/.test(ev) || !/ordenes: g\?\.ordenes \?\? 0/.test(ev) || !/end as vuelve[\s\S]{0,400}not exists \(select 1 from disputes w where w\.payment_id = p\.id/.test(ev) || !/d\.ends_at > now\(\) as cae/.test(ev) || /p\.amount_cents - p\.refunded_cents/.test(ev)) falla(G, E, 0, "el panel dice lo que se va a devolver, con la misma cuenta del servidor y la fecha en curso");
  const [fo, ov] = ultima("refunds_otra_vez");
  if (!/if not \(new\.actor_id is null and new\.initiated_by = 'policy' and new\.idem_key ~ '\^evtdsp-\[0-9\]\{1,18\}\$' and exists \(select 1 from disputes d where d\.id = split_part\(new\.idem_key, '-', 2\)::bigint and d\.payment_id = new\.payment_id and d\.status = 'won'\)\) then/.test(ov)) falla(G, fo, 0, "el sistema solo hace otra vez la de una disputa ganada de ese mismo cobro");
  const [fm, am] = ultima("refunds_a_mano_en_duda");
  if (!/dinero_a_mano_en_duda/.test(am) || !/gateway_checks/.test(am) || !/create trigger refunds_a_mano_en_duda before update/.test(am)) falla(G, fm, 0, "una devolución nuestra que Stripe pudo hacer no se marca a mano sin preguntarle");
  if (!/unnest\(bol_fechas_validas\(t\.id\)\) f where t\.id = any/.test(sinComent(B)) || !/ev\.dias\.flatMap/.test(sinComent("apps/web/app/(app)/eventos/orden/[num]/Orden.tsx"))) falla(G, B, 0, "un boleto dice y pone en el calendario SU día (bol_fechas_validas)");
  if (!/if \(k\.devBoletos\?\.aviso && !k\.devBoletos\.opciones\.length\) cuerpoB\.push\(/.test(sinComent(H)) || !/k\.devBoletos && !k\.devBoletos\.opciones\.length \? E2\("Nada ahora"/.test(sinComent(H))) falla(G, H, 0, "sin nada que devolver ahora, Colas dice por qué");
  // (6)
  const pg = sinComent(P);
  if (!/const cobra = puedeParte\(acc\.partes, "pay"\);/.test(pg) || !/ventasPanel\(d\.id, eid, fver, cobra\)/.test(pg) || !/despuesPanel\(d\.id, eid, cobra\)/.test(pg) || !/cambiosPanel\(d\.id, eid, cobra\)\.then\(\(x\) => sinCob\(x, SC\.cambiosSinCobros\)\), cobra \? \(await import\("@\/lib\/evt-liquidacion"\)\)\.liquidacionesPanel/.test(pg)) falla(G, P, 0, "los montos de un evento se piden solo con la parte «Cobros»");
  if (!/dinero: cobra \? \{/.test(sinComent(B)) || !/devuelto: cobra \? x\.devuelto : null/.test(sinComent(B)) || !/D\.rows\.map\(\(x\) => \(cobra \? \{ \.\.\.x, que: x\.que && decirEquipo\(x\.que\) \} : \{ \.\.\.x, monto: null, que: null \}\)\)/.test(dd) || !/monto: cobra \? g\?\.monto \?\? 0 : null/.test(ev) || !/devuelto: cobra \? X\.rows\[0\]\.devuelto : null/.test(ev)) falla(G, B, 0, "sin la parte «Cobros» ningún monto sale del servidor");
  if (!/evtBoletosOrden\([^\n]*\n[^\n]*\n(?:[^\n]*\n)?\s*if \(!a \|\| !\(await accesoPanel\(a\.negocio\.id, "pay"\)\)\) return \[\];/.test(sinComent(N))) falla(G, N, 0, "la hoja de devolver (lo que pagó cada boleto) pide «Cobros»");
}
