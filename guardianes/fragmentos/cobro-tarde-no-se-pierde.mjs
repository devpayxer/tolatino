// 24 dic (0829) · Guardián cobroTardeNoSePierde (dinero y permisos: CE, nace con su «al revés»). El efectivo que un repartidor dice que cobró y sube tarde. Afirma:
//   (a) «Entregado» que ya no se puede hacer se guarda y se contesta «guardado», nunca «listo» ni un «no» sin rastro; la cola del teléfono solo suelta un paso con «hecho» o «guardado».
//   (b) Mientras espera, el pedido no pasa a otro, no se cobra, no se cierra ni se cancela: lo impide la base, y quien asigna, ofrece o toma lo dice en palabras.
//   (c) Lo decide una persona que no es el repartidor (ni su cuenta juntada), con «Hoy y pedidos» o del equipo; con alcohol sin revisar, solo el equipo; con su auditoría en la misma transacción.
//   (e) El efectivo decidido sale en el corte del día en que se decide y queda por entregar hasta que se marca; lo que el cliente pagó dos veces, por devolver hasta que se marca; a quien lo
//       lleva mientras tanto no se le pide cobrar; el caso del equipo no se cierra sin decidir.
//   (d) Hay UN cierre de la entrega y es el mismo para el paso y para la decisión. El barrido avisa y nunca decide.
// Al revés: pruebas/alreves/alrevesCobroTarde.cjs. Contra la base: pruebas/e2e/cobro-tardio.cjs.
import { readdirSync, readFileSync } from "node:fs";
export const NOMBRE = "cobroTardeNoSePierde";

export function cobroTardeNoSePierde({ existsSync, falla, sinComent, archivos }) {
  const G = NOMBRE, W = "apps/web", R = `${W}/lib/repartidor.ts`, C = `${W}/lib/cobro-tardio.ts`, O = `${W}/lib/repartidor-ofertas.ts`, U = `${W}/lib/repartidor-auto.ts`, B = `${W}/lib/barrido.ts`,
    P = `${W}/app/repartidor/Repartidor.tsx`, Q = `${W}/app/repartidor/sin-conexion/local.ts`, AP = `${W}/app/panel/acciones-repartidores.ts`, AA = `${W}/app/admin/acciones-repartidores.ts`, D = "packages/db/migrations", M = `${D}/0829_cobro_tardio.sql`;
  for (const f of [R, C, O, U, B, P, Q, AP, AA, M]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del cobro que sube tarde");
  const no = (f, t) => falla(G, f, 0, t), r = sinComent(R), c = sinComent(C), o = sinComent(O), p = sinComent(P), l = sinComent(Q);
  const de = (t, n) => { const i = t.search(new RegExp(`function ${n}\\(`)); return i < 0 ? "" : t.slice(i, t.indexOf("\n}", i)); };
  const antes = (t, a, b) => t.includes(a) && t.includes(b) && t.indexOf(a) < t.indexOf(b);

  // (a)
  const paso = de(r, "pasoRepartidor"), g = de(c, "guardarTarde");
  if (!/if \(!o\) return paso === "entregado" \? guardar\(op\)/.test(paso) || !/tomarSuyo\(c, userId, numero\)/.test(paso)) no(R, "«Entregado» de quien ya no tiene el pedido se guarda");
  if (!/if \(o\.status !== "confirmed"\) return paso === "entregado" \? guardar\(o\.id\)/.test(paso)) no(R, "«Entregado» de un pedido que se canceló se guarda");
  if (!antes(paso, "if (dejado?.n !== Number(efectivo)) return guardar(o.id);", "if (ya) return { ok: true }")) no(R, "un efectivo que no quedó en el pedido cerrado no se contesta «listo»: se guarda");
  if (!/from delivery_assignments a join operations o/.test(g) || !/cuenta_que_queda\(a\.driver_user\) = cuenta_que_queda\(\$2::uuid\)/.test(g) || !/if \(!a\) return \{ ok: false \};/.test(g)) no(C, "se guarda solo de quien tuvo el pedido");
  if (!/const y = L\.find\(\(l\) => l\.status === "open"\);/.test(g) || !/set other_cents = \$2::int, changes = changes \+ 1/.test(g) || !/if \(L\.length && \(cents === null \|\| L\.some\(\(l\) => \[l\.cash, l\.otro, l\.era\]\.includes\(cents\)\)\)\) return \{[^\n]*msg: YA_DECIDIDO \};/.test(g)) no(C, "una sola declaración abierta por pedido y persona, con el segundo monto al lado; decidida, lo ya dicho no abre otra (y se dice) y un monto nuevo se guarda");
  if ((g.match(/if \(await tope\(\)\) return \{ ok: false, msg: TOPE_DIA, espera: true \};/g) ?? []).length !== 2 || !/cfgSql\("cobro_tarde_dia"\)/.test(g)) no(C, "un tope por persona y día para declarar cobros y cambiar su monto");
  // Un efectivo por pedido y repartidor: el mismo no se guarda otra vez, otro monto corrige (no suma) y el corte pregunta con la regla única.
  const rc = sinComent(`${W}/lib/reparto-comun.ts`), ap = rc.slice(rc.indexOf("export const cuentaAparteSql"));
  if (!/if \(cents !== null && a\.anotado === cents\) return \{ ok: true, hecho: true \};/.test(g)) no(C, "el mismo efectivo que ya quedó en el pedido no se guarda otra vez");
  if (!/cash_collected_cents is not null and \$\{MISMO\} then 'corrige'/.test(c) || !/if \(corrige\) \{\s*await c\.query\(`update operations set cash_collected_cents = \$2::int/.test(c)) no(C, "otro monto de quien ya dejó efectivo en el pedido lo sustituye: nunca se suma");
  if (!/cash_collected_cents is not null and exists \(select 1 from delivery_drivers dm/.test(ap) || !/settled_cents - coalesce\(\$\{l\}\.was_cents, 0\)/.test(rc) || !/const EN_CORTE = `\(l\.outcome = 'cobro' and \(l\.in_order or \$\{cuentaAparteSql\(\)\}\)\)`;/.test(c) || !/and \$\{EN_CORTE\} and/.test(de(c, "efectivoDecidido")) || !/corrige \? f\.anotado : toca \? null : f\.antes\]/.test(c)) no(`${W}/lib/reparto-comun.ts`, "por pedido y repartidor cuenta un solo efectivo en el corte (cuentaAparteSql)");
  // (e)
  const cd = de(r, "corteDe"), ed = de(c, "efectivoDecidido"), RA2 = `${W}/lib/repartidor-admin.ts`, ri = de(sinComent(RA2), "resolverIncidencia"), mk = de(c, "marcar"), pm = de(c, "puedeMarcar");
  if (!/efectivoDecidido\(negocio, D\)/.test(cd) || !/\(l\.resolved_at at time zone c\.timezone\)::date = coalesce\(\$2::date/.test(ed) || !/x\.outcome = 'cobro' and x\.in_order order by/.test(cd) || !/case when pr\.hay then pr\.era else o\.cash_collected_cents end/.test(cd)) no(R, "el efectivo decidido entra una vez, en el corte del día en que se decide");
  if (!/sum\(\$\{negocioDeSql\("k\.dado"\)\}\)::int as efectivo, sum\(k\.dado - \$\{negocioDeSql\("k\.dado"\)\}\)::int as propinas/.test(cd) || !/negocioDeSql = \(x: string, a = "o"\) => `least\(\$\{x\}, \$\{suyoSql\(a\)\}\)`/.test(rc)) no(R, "el corte reparte cada efectivo con la cuenta de siempre: al negocio, sin la propina");
  if (!/or \$2::date is null and t\."porEntregar"/.test(ed) || !/or d\.id = any\(\$3::bigint\[\]\)/.test(cd)) no(R, "lo decidido que falta por entregar sigue saliendo, también de quien ya no está en el equipo");
  if (!/if \(!L\.length && a\.mio && a\.cerrado && !a\.otra && cents === a\.total\) \{/.test(g)) no(C, "sin decidir solo se anota lo que nadie contradice: su mismo repartidor, el total, sin efectivo anotado ni otra persona que lo diga");
  if (!/\$\{devolverSql\(\)\} > 0/.test(de(c, "listarPorDevolver")) || !/case when p\.antes > 0 then greatest\(0, least\(/.test(c) || !/`greatest\(\$\{negocioDeSql\(`\$\{l\}\.settled_cents`, o\)\}, \$\{sobraSql\(l, o, hasta, antes\)\}\)`/.test(c)) no(C, "lo que el cliente pagó dos veces queda por devolver hasta que se marca, y no cuenta como propina");
  if (!/q\.equipo\.puede\("tx", "aprobar"\) : !q\.cobros\) return/.test(pm) || !/if \(await esSuPersona\(c, quien, \.\.\.f\.uids\)\) return PROPIO;/.test(pm) || !/if \(mal\) return \{ ok: false, msg: mal \};/.test(mk) || !/hay !== Number\(monto\)/.test(mk) || !/\(\$2::text is null or business_id = \$2\) and \(cardinality\(\$3::text\[\]\) = 0 or city_id = any\(\$3::text\[\]\)\)/.test(mk)) no(C, "marcar lo recibido o lo devuelto: con el permiso de dinero, en su negocio o sus ciudades, el monto que se vio y nunca el repartidor");
  if (!antes(mk, "select 1 from operations where id = $1::bigint for update", "select 1 from delivery_late_steps where id = $1::bigint for update") || !/await auditar\(c, \{/.test(mk) || !/await c\.query\(`insert into audit_entries/.test(mk)) no(C, "marcar toma el pedido y después la fila, con su auditoría en la misma transacción");
  if (!/op_cobro_por_aclarar\(o\.id\) as aclarar/.test(de(r, "misEntregas")) || !/x\.pay_mode === "entrega" && !x\.aclarar \? x\.total_cents : null, cobroPorAclarar: x\.aclarar/.test(de(r, "misEntregas")) || !/\(await cobroPorAclarar\(c, o\.id\)\)\) return efectivo == null \? \{ ok: false, msg: NO_COBRES \} as const : guardar\(o\.id\);/.test(paso)) no(R, "a quien lo lleva con un cobro por aclarar no se le pide cobrar, y si cobró se guarda");
  if (!antes(ri, "if (cobro) return { ok: false,", "update delivery_incidents set status = 'resolved'") || !/if \(f\.inc && !hereda && !debeDevolver\)/.test(c)) no(RA2, "el caso del equipo de un cobro sin decidir no se cierra: se resuelve decidiendo");
  for (const f of archivos.filter((x) => /^apps\/web\/(lib|app)\/.*\.tsx?$/.test(x) && x !== C && x !== R)) // Fusionar cuentas solo pregunta si hay uno sin decidir (ese texto exacto): no lee ningún monto.
  if (/from delivery_late_steps (?!lz)/.test(f.endsWith("/datos/fusion-dinero.ts") ? sinComent(f).replace("exists (select 1 from delivery_late_steps s where s.driver_user = u.id and s.status = 'open')", "") : sinComent(f))) no(f, "el efectivo anotado aparte se lee en el corte (cuentaAparteSql) o en lib/cobro-tardio.ts");
  const cola = p.slice(p.indexOf("const enviarCola ="), p.indexOf("}, [router, iniciar, es]);"));
  if (!/if \(!r\.guardado && !\(r\.fin && x\.efectivo === undefined\)\) \{ resto\.push\([^\n]*; continue; \}/.test(cola)) no(P, "la cola suelta un paso solo con «hecho» o «guardado» (lo que lleva efectivo, siempre)");
  if (!/resto\.push\(r\.fin \? \{ \.\.\.x, alto: r\.msg \} : x\)/.test(cola) || !/todo\.filter\(\(x\) => toca\(x, yaMismo\)\)/.test(cola) || !/x\.no \|\| x\.alto \? x : conEspera\(x\)/.test(cola) || !/!x\.alto && !x\.no && \(yaMismo \|\| /.test(l)) no(P, "los reintentos se espacian, y un cobro que no se puede guardar queda parado y a la vista");
  if (!/dentroDelTope\("ruta_pos", `paso:\$\{u\.id\}`, TOPE_PASO\)/.test(de(sinComent(`${W}/app/repartidor/acciones.ts`), "repPaso"))) no(`${W}/app/repartidor/acciones.ts`, "repPaso con su tope por persona");
  if (!antes(cola, "if (Date.now() - enviando.current < 90000) return;", "const todo = await leerCola();")) no(P, "no corren dos envíos de la cola a la vez");
  if (/guardarCola/.test(p + l) || !antes(de(l, "reemplazarPaso"), "await ponerPaso(x);", "await quitarPaso(y)")) no(Q, "la cola se cambia paso por paso, nunca se vacía para volver a escribirla");

  // (b) La última definición de cada función, no la del día en que nació.
  const sql = readdirSync(D).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort().map((f) => readFileSync(`${D}/${f}`, "utf8"));
  const ultima = (n) => { const t = [...sql].reverse().find((x) => x.includes(`create or replace function ${n}(`)) ?? "", i = t.lastIndexOf(`create or replace function ${n}(`); return i < 0 ? "" : t.slice(i, t.indexOf("$$;", i)).replace(/--.*$/gm, ""); };
  const ab = ultima("operations_cobro_abierto"), por = ultima("op_cobro_por_aclarar"), an = ultima("delivery_late_steps_antes"), m = readFileSync(M, "utf8");
  if (!/o\.status = 'confirmed' and s\.status = 'open' and s\.blocks\)/.test(por) || !/volatile/.test(por)) no(M, "op_cobro_por_aclarar: un cobro para el pedido solo mientras está sin decidir");
  if (!/x\.refund_at >= i\.created_at\)`/.test(c) || !/set refund_at = clock_timestamp\(\)/.test(c)) no(C, "el caso del equipo con dinero por devolver no se cierra al decidir el cobro de otra persona");
  const dvl = c.slice(c.indexOf("const devolverSql"), c.indexOf("const aparteNegocioSql")), dbe = c.slice(c.indexOf("const debeSql"), c.indexOf("const quedaSinEntregarSql"));
  if (!/\$\{ultimoCobroSql\("lw"\)\}/.test(dvl) || !/- \(select coalesce\(sum\(lr\.returned_cents\), 0\)/.test(dvl) || !/and \$\{ultimoCobroSql\(l\)\} then/.test(dbe) || !/- \$\{entregadoSql\(l\)\} else 0/.test(dbe) || !/debe: suyo\.reduce\(\(n, t\) => n \+ t\.debe, 0\)/.test(r)) no(C, "lo que falta devolver y entregar sale de lo último decidido de cada persona, menos lo ya marcado");
  if (!/\$\{ultimoCobroSql\(\)\} and \(\$\{quedaSinEntregarSql\(\)\} > 0/.test(c)) no(C, "lo que ya se le devolvió al cliente no se vuelve a pedir, ni un monto que se corrigió");
  if (!/const POR_DEVOLVER = `l\.outcome = 'cobro' and not l\.in_order and l\.refund_at is null and \(o\.status = 'cancelled'/.test(c) || !/if \(decision === "cobro"\) await porDevolver\(f\.id\)/.test(c) || !/B\.uno\("devolver"/.test(c)) no(C, "cobrado y sin entregar: el equipo recibe el caso para devolver ese efectivo");
  if (!/new\.driver_id is not null and new\.driver_id is distinct from old\.driver_id then\s+raise exception/.test(ab)) no(M, "con un cobro por aclarar el pedido no pasa a otro repartidor");
  if (!/new\.cash_collected_cents is distinct from old\.cash_collected_cents then\s+raise exception/.test(ab)) no(M, "con un cobro por aclarar no se cobra otra vez");
  if (!/new\.cancelled_by is not distinct from 'admin' then return new/.test(ab) || !/raise exception 'cobro por aclarar: el pedido no se cierra ni se cancela'/.test(ab)) no(M, "con un cobro por aclarar solo cancela el equipo");
  if (!/create trigger operations_cobro_abierto before update of driver_id, status, cash_collected_cents on operations/.test(m) || !/create trigger drive_deliveries_aclarar_cobro before insert on drive_deliveries/.test(m)) no(M, "los disparadores que paran el pedido y a DoorDash");
  for (const [t2, n] of [["operations_cobro_abierto", "operations"], ["drive_deliveries_aclarar_cobro", "drive_deliveries"], ["operations_asignaciones", "operations"], ["operations_asignaciones_nueva", "operations"], ["delivery_late_steps_antes", "delivery_late_steps"], ["delivery_assignments_antes", "delivery_assignments"]]) {
    const todo = sql.join("\n").replace(/--.*$/gm, ""), u = todo.lastIndexOf(`create trigger ${t2} `), q2 = Math.max(todo.lastIndexOf(`drop trigger if exists ${t2} on`), todo.lastIndexOf(`drop trigger ${t2} on`));
    if (u < 0 || q2 > u || new RegExp(`alter table (?:only )?${n} disable trigger (?:${t2}|all|user)\\b`, "i").test(todo)) no(D, `la última migración que toca ${t2} lo deja puesto`);
  }
  if (!/driverId !== null && \(await cobroPorAclarar\(c, o\.id\)\)/.test(de(r, "asignarRepartidor")) || !/await cobroPorAclarar\(c, o\.id\)/.test(de(o, "ofrecer")) || !/await cobroPorAclarar\(c, op\)/.test(de(o, "aceptarOferta"))) no(R, "asignar, ofrecer y tomar un pedido miran si hay un cobro por aclarar");
  if (!/not op_cobro_por_aclarar\(o\.id\)/.test(sinComent(U))) no(U, "«Ofrecer solo» se salta los pedidos con un cobro por aclarar");

  // (c)
  if (!/cuenta_que_queda\(x\.driver_user\) = cuenta_que_queda\(new\.resolved_by\)/.test(an) || !/old\.disputed_at is not null and new\.resolved_as <> 'admin'/.test(an)) no(M, "la base no deja que decida el repartidor ni una cuenta juntada con la suya; lo que no aceptó, solo el equipo");
  if (!/cuenta_que_queda\(x\.driver_user\) = cuenta_que_queda\(new\.handed_by\)/.test(an) || !/cuenta_que_queda\(x\.driver_user\) = cuenta_que_queda\(new\.returned_by\)/.test(an) || !/lo marcado ya no cambia/.test(an)) no(M, "la base: lo recibido y lo devuelto se marcan una vez y nunca lo marca el repartidor");
  if (!/not exists \(select 1 from delivery_late_steps x where x\.operation_id = new\.operation_id and x\.status = 'resolved'/.test(an)) no(M, "lo decidido de una persona no vuelve a parar el pedido");
  if (!/tg_op = 'DELETE' then raise exception/.test(an) || !/hint = 'cobro_ajeno'/.test(an) || !/interval '72 hours'/.test(an)) no(M, "la base: no se borra, solo declara quien tuvo el pedido y pasadas 72 horas no lo para");
  if (!/new\.phone_at >= a\.from_at - interval '5 minutes' and new\.phone_at <= least\(coalesce\(a\.to_at, now\(\)\), now\(\)\)/.test(an) || !/case when l\.clock_ok then greatest\(a\.from_at, least\(l\.phone_at, l\.received_at\)\) else l\.received_at end/.test(c)) no(M, "la hora del teléfono: nunca en el futuro ni antes de tener el pedido; si no cuadra, la de la subida");
  const pd = de(c, "puedeDecidir"), rs = de(c, "resolverCobro");
  if (!/if \(await esSuPersona\(c, quien, \.\.\.f\.uids\)\) return/.test(pd) || !/esSuNegocio\(c, quien, f\.biz\)/.test(pd)) no(C, "nadie decide lo suyo");
  if (!/if \(equipo \? !q\.equipo\.puede\("tx", "aprobar"\) : !q\.cobros\) return \{ puede: \[\]/.test(pd)) no(C, "decidir es de quien puede mover dinero: «Cobros» en el panel, el permiso de dinero en el equipo");
  // Con «Pasar un pedido» (1282): por aclarar, ni se pide ni se confirma un cambio; y el que estuviera abierto cuando llega el cobro se cierra.
  const PS = `${W}/lib/repartidor-pase.ts`, ps = sinComent(PS);
  if (!antes(de(ps, "abrirPase"), "if (await cobroPorAclarar(c, p.op)) return { ok: false, msg: COBRO_ABIERTO };", "insert into delivery_handoffs") || !antes(de(ps, "responderPase"), "if (tengo && (await cobroPorAclarar(c, op))) return { ok: false, msg: COBRO_ESPERA }", "update operations set driver_id")) no(PS, "con un cobro por aclarar no se abre ni se confirma un cambio de repartidor");
  if (!/update delivery_handoffs h set status = 'cancelled' where h\.operation_id = \$1::bigint and h\.status = 'open' and op_cobro_por_aclarar\(\$1::bigint\)/.test(g)) no(C, "al guardar el cobro se cierra el cambio de repartidor que estuviera abierto");
  // De qué negocio y de qué ciudades: en la consulta, con lo que dice la sesión.
  const ls = de(c, "listarCobros"), nd = de(c, "noDeAcuerdo"), mc = de(c, "misCobrosTarde");
  if (!/\(\$1::text is null or l\.business_id = \$1\) and \(cardinality\(\$2::text\[\]\) = 0 or l\.city_id = any\(\$2::text\[\]\)\)/.test(ls) || !/\[equipo \? null : q\.negocio, equipo \? q\.equipo\.cities : \[\],/.test(ls)) no(C, "se ven solo los cobros de su negocio, y el equipo los de sus ciudades");
  if (!/\(\$2::text is null or business_id = \$2\) and \(cardinality\(\$3::text\[\]\) = 0 or city_id = any\(\$3::text\[\]\)\)/.test(rs) || !/\[id, equipo \? null : q\.negocio, equipo \? q\.equipo\.cities : \[\]\]/.test(rs)) no(C, "se deciden solo los cobros de su negocio, y el equipo los de sus ciudades");
  if (!/cuenta_que_queda\(driver_user\) = cuenta_que_queda\(\$2::uuid\) as mio/.test(nd) || !/if \(!l\?\.mio\) return/.test(nd)) no(C, "«no estoy de acuerdo» lo dice solo el repartidor de ese cobro");
  if (!/where l\.driver_user = any \(sus_cuentas\(cuenta_que_queda\(\$1::uuid\)\)::uuid\[\]\) and/.test(mc)) no(C, "cada repartidor ve solo sus cobros");
  for (const [f2, t2] of [["noDeAcuerdo", nd], ["porDevolver", de(c, "porDevolver")], ["barrerCobrosTarde", de(c, "barrerCobrosTarde")]]) if (!antes(t2, "select 1 from operations where id = (select operation_id from delivery_late_steps", "update delivery_late_steps")) if (f2 !== "barrerCobrosTarde" || !/select 1 from operations where id = \(select operation_id[^\n]*\n\s*if \(!\(await c\.query\(`update delivery_late_steps set team_at/.test(t2)) no(C, `${f2}: primero se toma el pedido y después la fila`);
  if (!/if \(!equipo && f\.caso === "alcohol"\) return \{ puede: \["no_cobro", "sin_efecto"\]/.test(pd)) no(C, "con alcohol sin la identificación revisada, «ya cobró» es solo del equipo");
  if (!antes(rs, "select 1 from operations where id = $1::bigint for update", "select 1 from delivery_late_steps where id = $1::bigint for update") || !/if \(!p\.puede\.includes\(decision\)\) return/.test(rs)) no(C, "se decide con el pedido y la fila tomados, y con la misma regla que ve la pantalla");
  if (!/await auditar\(c, \{/.test(rs) || !/await c\.query\(`insert into audit_entries/.test(rs)) no(C, "la decisión y su auditoría van en la misma transacción");
  const dec = de(sinComent(AP), "repCobroDecidir"), ver = de(sinComent(AP), "repCobros"), da = de(sinComent(AA), "dlvCobroDecidir"), dv = de(sinComent(AA), "dlvCobros");
  if (![dec, ver].every((x) => /await entrar\(id, "ord"\);\s*if \(!a\) return/.test(x))) no(AP, "en el panel, ver y decidir un cobro pide «Hoy y pedidos»; «Entrega» sola no alcanza");
  if (!/if \(!conCobros\(a\)\) return no\(/.test(dec) || !/const conCobros = \(a: Acceso\) => a\.kind === "owner" \|\| a\.partes\.includes\("all"\) \|\| a\.partes\.includes\("pay"\);/.test(sinComent(AP))) no(AP, "en el panel, decidir un cobro pide además «Cobros»");
  if (![dec, ver].every((x) => /\{ negocio: a\.negocio\.id, userId: a\.yo\.id, cobros: /.test(x))) no(AP, "el negocio y la persona salen de la sesión, no de lo que manda el cliente");
  if (![da, dv].every((x) => /!s\.puede\("dlv", "editar"\)\) return/.test(x))) no(AA, "en el Super Admin, ver y decidir piden Repartidores › editar");
  if (!/if \(!s\.puede\("tx", "aprobar"\)\) return/.test(da)) no(AA, "en el Super Admin, decidir pide además el permiso de dinero");
  for (const f of archivos.filter((x) => /^apps\/web\/(lib|app)\/.*\.tsx?$/.test(x) && x !== C)) if (/(?:update|insert into|delete from) (?:delivery_late_steps|delivery_assignments)\b/.test(sinComent(f))) no(f, "un cobro que sube tarde se guarda y se decide solo en lib/cobro-tardio.ts");

  // (d)
  if (!/await cerrarEntrega\(c, o, dado, ef,/.test(paso) || !/await cerrarEntrega\(c, \{ id: f\.op \}, monto, ef,/.test(rs) || !/repartirEfectivo\(monto, f\.total, f\.tip\)/.test(rs)) no(C, "el paso y la decisión cierran con la misma función y la misma cuenta");
  if (/set status = 'done'/.test(c)) no(C, "otro cierre de la entrega: es el de cerrarEntrega");
  const ba = de(c, "barrerCobrosTarde");
  if (!/barrerCobrosTarde\(\)/.test(sinComent(B)) || !/interval '2 hours'/.test(ba) || !/interval '24 hours'/.test(ba) || !/interval '72 hours'/.test(ba)) no(B, "el plazo de 2, 24 y 72 horas corre en el barrido");
  if (/resolverCobro|set outcome|'resolved'/.test(ba)) no(C, "el barrido avisa: nunca decide un cobro");
}
