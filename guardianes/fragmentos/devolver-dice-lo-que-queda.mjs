// 24 dic (dinero: nace con su «al revés») · Guardián devolverDiceLoQueQueda: lo que Transacciones ofrece devolver es lo mismo que el servidor deja devolver. Afirma:
//   (1) una sola cuenta de lo que queda por devolver de un cobro: QUEDA_COBRO (lib/devolver-equipo) es la de la base (0612 y 0617), la misma con que devolverOperacion y anotarDevolucionOperacion ponen el tope a una persona del equipo;
//   (2) la pantalla la lee de porDevolverTx, con esa misma cuenta, los mismos cobros por tipo que devolverTx (COBROS_TX) y la misma pregunta por la disputa;
//   (3) «Devolver» sale solo si queda algo y ninguna disputa lo frena, y el monto propuesto y el «Hasta» salen de ahí, nunca del depósito o del total de la operación;
//   (5) Colas › Ayuda y Soporte devuelven de TODOS los cobros de una cita por anotarDevolucionOperacion, con la cuenta única en la ficha, y cada parte cierra su caso por su llave; la puerta toma los cobros por id antes de leer lo que queda;
//   (2b) HGR-63: la comisión de la fila es la que queda tras lo devuelto, cobro por cobro, con la misma cuenta que el panel del negocio;
//   (4) todo tipo que la pantalla deja devolver tiene sus cobros en COBROS_TX.
//   (6) tras una devolución rechazada, el intento siguiente manda a la pasarela otra llave (LLAVES_GASTADAS), siempre la misma para esa fila;
//   (7) la hoja de Colas, con una parte ya hecha, propone el total del caso; y el mensaje de Soporte a la persona cuenta todo lo que volvió desde el anterior.
//   (8) Seguridad · S-124: lo que la app de antes dejó a medias lo revisa el equipo de dinero; nada de eso se manda solo.
//   (9) SOP-1: un intento que no salió no se dice devuelto ni traba la hoja: se corrige el monto y sale.
// Al revés: pruebas/alreves/alreves9k.cjs. De punta a punta: pruebas/e2e/tx-devolver-queda.cjs.
export const NOMBRE = "devolverDiceLoQueQueda";

export function devolverDiceLoQueQueda({ existsSync, readFileSync, falla, sinComent }) {
  const G = NOMBRE, W = "apps/web", C = `${W}/lib/cobros.ts`, L = `${W}/lib/admin-tx.ts`, TX = `${W}/app/admin/acciones-tx.ts`, UI = `${W}/app/admin/Transacciones.tsx`,
    DE = `${W}/lib/devolver-equipo.ts`, AC = `${W}/lib/admin-colas.ts`, CO = `${W}/app/admin/acciones-colas.ts`, SE = `${W}/lib/soporte-equipo.ts`;
  for (const f of [C, L, TX, UI, DE, AC, CO, SE]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de «Devolver»");
  const c = sinComent(C), l = sinComent(L), tx = sinComent(TX), ui = sinComent(UI), de = sinComent(DE), junto = (x) => x.replace(/\s+/g, " ").trim();
  const fn = (t, n) => { const i = t.indexOf(`export async function ${n}(`); return i < 0 ? "" : t.slice(i, t.indexOf("\n}", i)); };
  // (1)
  const q = junto(/export const QUEDA_COBRO = `([^`]*)`;/.exec(de)?.[1] ?? "");
  for (const n of ["devolverOperacion", "anotarDevolucionOperacion"]) if (!q || junto(/`select p\.id::text, ([\s\S]*?) as resto\b/.exec(fn(c, n))?.[1] ?? "").replace("case when $3::boolean then cobro_tope_equipo(p.id) else cobro_queda(p.id) end", "cobro_tope_equipo(p.id)") !== q) falla(G, DE, 0, `QUEDA_COBRO es la misma cuenta con que ${n} pone el tope`);
  // (2)
  const p = fn(l, "porDevolverTx");
  if (!p.includes("coalesce(sum(${QUEDA_COBRO}), 0)::int as queda") || !/import \{ COBROS_TX, QUEDA_COBRO \} from "\.\/devolver-equipo";/.test(l)) falla(G, L, 0, "lo que enseña la pantalla sale de la cuenta única (QUEDA_COBRO)");
  if (!p.includes("($2::jsonb -> o.kind) ? p.kind") || !p.includes("JSON.stringify(COBROS_TX)") || !/import \{ COBROS_TX as KINDS \} from "@\/lib\/devolver-equipo";/.test(tx) || /const KINDS\b/.test(tx) || !/devolverOperacion\(\{[^}]*kinds: KINDS\[o\.kind\]!/.test(tx)) falla(G, TX, 0, "la pantalla y la acción devuelven de los mismos cobros (COBROS_TX)");
  if (!p.includes("exists (select 1 from payments p2 where p2.operation_id = o.id and cobro_en_disputa(p2.id)) as frena") || !/from payments p where p\.operation_id = \$1::bigint and cobro_en_disputa\(p\.id\)`/.test(tx)) falla(G, L, 0, "la disputa que frena es la misma en la pantalla y en la acción: de cualquiera de sus cobros");
  if (!/dev: devs\.get\(x\.num\) \?\? null/.test(l)) falla(G, L, 0, "cada fila lleva lo que se puede devolver (dev)");
  // (2b) HGR-63 (27 dic)
  { const COM = '(p.fee_cents::bigint * (p.amount_cents - ${DEV_NEGOCIO("p")}) / nullif(p.amount_cents, 0) - ', RES = 'p.service_cents::bigint * (p.amount_cents - ${DEV_NEGOCIO("p")}) / nullif(p.amount_cents, 0))';
    if (!p.includes(`sum(coalesce(${COM}${RES.replace("p.service_cents", "coalesce(p.service_cents, 0)")}, 0)), 0)::int as comision`) || !c.includes(`${COM}${RES}::int as comision`) || !/import \{ DEV_NEGOCIO \} from "\.\/cobros";/.test(l)) falla(G, L, 0, "la comisión de la fila no baja con lo devuelto, o no es la misma cuenta que el panel del negocio");
    const AD = `${W}/lib/admin-dinero.ts`; if (!existsSync(AD) || !sinComent(AD).includes(`coalesce(${COM}${RES.replace("p.service_cents", "coalesce(p.service_cents, 0)")}::int, 0) as comision, p.refunded_cents as devuelto`)) falla(G, AD, 0, "la comisión de los últimos cobros del negocio no baja con lo devuelto, o no es la misma cuenta que el panel del negocio"); }
  // (3)
  const b = ui.split("\n").find((x) => x.includes("DEVUELVE.has(x.k) &&")) ?? "";
  if (!/&& !!x\.dev && x\.dev\.queda > 0 && !x\.dev\.frena && !x\.dev\.camino \? \[/.test(b)) falla(G, UI, 0, "«Devolver» sale si queda algo por devolver, ninguna disputa lo frena y no hay otra en camino");
  if (!/const resto = x\.dev!\.queda; setConf\(/.test(b) || !/ini: \(resto \/ 100\)\.toFixed\(2\)/.test(ui) || (ui.match(/\bconst resto = /g) ?? []).length !== 1 || !/sub: E2\(`\$\{hastaTx\(E2, x\.k, x\.dev!\)\} [^`]*`, `\$\{hastaTx\(E2, x\.k, x\.dev!\)\} /.test(ui) || !/`Hasta \$\{money\(d\.queda\)\}/.test(ui)) falla(G, UI, 0, "el monto propuesto y el «Hasta» son lo que queda según el servidor");
  if ((ui.match(/\$\{dineroTx\(E2, x\)\}/g) ?? []).length !== 1 || !/yaTx\(x\.dev\) >= x\.dev\.cobrado \? "refunded" : yaTx\(x\.dev\) \? "partially_refunded" : "captured"/.test(ui) || !/const yaTx = \(d: DevTx\) => d\.devuelto - d\.camino;/.test(ui)) falla(G, UI, 0, "la fila dice lo cobrado, lo devuelto (sin lo que va en camino, que dice aparte) y lo que se puede devolver, contando todos los cobros");
  // (4)
  const tipos = [...(/const DEVUELVE = new Set\(\[([^\]]*)\]\)/.exec(ui)?.[1] ?? "").matchAll(/"(\w+)"/g)].map((x) => x[1]), mapa = /export const COBROS_TX: Record<string, string\[\]> = \{([^}]*)\};/.exec(de)?.[1] ?? "";
  const con = [...mapa.matchAll(/(\w+): \[/g)].map((x) => x[1]);
  if (!tipos.length || tipos.slice().sort().join() !== con.slice().sort().join()) falla(G, DE, 0, "los tipos que la pantalla deja devolver (DEVUELVE) y los de COBROS_TX son los mismos");
  // (5)
  const kc = /appointment: \[([^\]]*)\]/.exec(de)?.[1]?.replace(/"/g, "'"), kq = /const DE_CITA = `from payments p where p\.operation_id = o\.id and p\.kind in \(([^)]*)\) /.exec(de)?.[1];
  if (!kc || kc !== kq) falla(G, DE, 0, "DE_CITA suma los mismos cobros que COBROS_TX.appointment");
  if (!sinComent(AC).includes("coalesce(case when o.kind = 'appointment' then ${QUEDA_CITA}") || !de.includes("export const QUEDA_CITA = `(select sum(${QUEDA_COBRO}) ${DE_CITA})`;")) falla(G, AC, 0, "la ficha de Colas suma lo que queda de todos los cobros de la cita");
  // Un pedido del mercado sale de UN cobro: la ficha enseña el mayor de ellos con la misma cuenta con que decidirSop elige de cuál sale, y lo que ya salió por el caso.
  if (!sinComent(AC).includes("when o.kind = 'market_order' then (select max(${TOPE_COBRO_SQL}) from payments p") || !sinComent(CO).includes("order by (o.kind = 'market_order' and ${TOPE_COBRO_SQL} >= $2::int) desc, case when o.kind = 'market_order' and ${TOPE_COBRO_SQL} < $2::int then ${TOPE_COBRO_SQL} end desc nulls last, p.id desc limit 1`")
    || !sinComent(AC).includes("case when o.kind = 'market_order' then jsonb_set(${YA_DEL_CASO}, '{sigue}', 'false') when o.kind = 'appointment' then ${YA_DEL_CASO} end as ya")) falla(G, AC, 0, "la ficha de un pedido del mercado enseña lo que Colas puede devolver de un solo cobro, y lo que ya salió por el caso");
  if (!/libre = suma\(\(x\) => \(x\.disputa \? 0 : x\.queda\)\)/.test(sinComent(SE)) || !/queda: libre, disputa: hayDisputa && !libre/.test(sinComent(SE))) falla(G, SE, 0, "la ficha de Soporte suma lo que queda de los cobros que no están en disputa");
  if (!/if \(q\.k === "appointment"\) \{[\s\S]{0,60}?const d = await cobros\.anotarDevolucionOperacion\(c, \{ opId: q\.op, centavos: cents, kinds: COBROS_TX\.appointment!/.test(sinComent(CO))) falla(G, CO, 0, "Colas devuelve de todos los cobros de la cita");
  const se = sinComent(SE), ad = se.slice(se.indexOf("async function anotarDeCita("), se.indexOf("async function mandarDeCita("));
  if (!/if \(op\?\.k === "appointment" && !previa\) return anotarDeCita\(/.test(se) || !/anotarDevolucionOperacion\(c, \{[^}]*kinds: COBROS_TX\.appointment![^}]*\}, async \(c2, x\) => \{\s*await c2\.query\(FILA, /.test(ad)) falla(G, SE, 0, "Soporte devuelve de todos los cobros de la cita, cada parte con su fila (el tope del rol, en la base)");
  const an = fn(c, "anotarDevolucionOperacion"), toma = an.indexOf("await c.query(`select 1 from payments where operation_id = $1::bigint and kind = any($2::text[]) order by id for update`, [x.opId, x.kinds]);");
  if (toma < 0 || toma > an.indexOf("`select p.id::text")) falla(G, C, 0, "anotarDevolucionOperacion toma todos los cobros, por id, antes de leer lo que queda: dos a la vez esperan y no se bloquean entre sí");
  if (!/anotarDevolucionPago\(c, \{[^}]*idem: `\$\{x\.idem\}-p\$\{p\.id\}`, total: n \}/.test(an)) falla(G, C, 0, "cada parte lleva el total que mandó la persona: la llave es de una sola devolución repartida");
  // Dos a la vez no se bloquean: el candado de la cita, sus cobros por id y después la cita, en todos los que devuelven con la cita tomada.
  for (const [f, n, cita] of [[`${W}/lib/ayuda-etapa.ts`, "etapaConCandado", "for update of o"], [`${W}/lib/deposito-tope.ts`, "devolverExceso", "o.status = 'confirmed' for update"]]) {
    const x = fn(sinComent(f), n), a = x.indexOf("pg_advisory_xact_lock(hashtext('cita:'"), b2 = x.indexOf("await c.query(`select 1 from payments where operation_id = $1::bigint order by id for update`, [opId]);"), d = x.indexOf(cita);
    if (a < 0 || b2 < a || d < b2) falla(G, f, 0, `${n}: el candado de la cita, los cobros y después la cita (el orden de quien cierra una devolución)`);
  }
  // Lo que va en camino nunca se dice devuelto, y con una parte rechazada el caso de Soporte no se dice resuelto.
  if (!/filter \(where status = 'done' or manual_at is not null\), 0\)::int as salio/.test(sinComent(CO)) || !/if \(va\) return no\(/.test(sinComent(CO))) falla(G, CO, 0, "la cola dice devuelto solo lo hecho; lo que va en camino, aparte");
  { const md = se.slice(se.indexOf("async function mandarDeCita("), se.indexOf("async function otrasPartes(")); if (!/r\.idem_key like left\(\$1::text, 39\)/.test(md) || !/if \(mal && !st\) return no\(/.test(md)) falla(G, SE, 0, "Soporte mira todas las partes del intento antes de decir «Resuelto»"); }
  // (6)
  if (!c.includes("const LLAVES_GASTADAS = `(select coalesce(sum(x.key_n + 1), 0)::int from refunds x where x.payment_id = r.payment_id and x.id < r.id and x.status = 'failed' and split_part(x.idem_key, '~fallida-', 1) = left(r.idem_key, 180))`;") || !fn(c, "ejecutarDevolucionPago").includes("r.key_n + ${LLAVES_GASTADAS} as kn")) falla(G, C, 0, "tras un rechazo, la llave que va a la pasarela es otra (cuenta las que ya gastaron las fallidas de esa misma llave)");
  // (9) SOP-1
  { const ry = fn(se, "resolverYDevolver"), pa = sinComent(`${W}/lib/llave-pantalla.ts`), cae = ry.indexOf('if (fila?.status === "failed") return no('), otro = ry.indexOf("otroMonto(fila.amount)");
    if (cae < 0 || cae > otro || !/if \(fila\.status !== "done"\) return no\(YA_VA\(/.test(ry) || !/if \(P\.some\(\(x\) => x\.status !== "done"\)\) return no\(YA_VA\(/.test(ry)) falla(G, SE, 0, "Soporte dice «ya se devolvieron» solo de lo que quedó hecho");
    if ((ry.match(/if \(!previa\) await conLlavePropia\(\);/g) ?? []).length !== 2 || // las dos vías: el depósito y el cobro suelto
       (se.match(/`tk-\$\{randomUUID\(\)\}`/g) ?? []).length !== 2) falla(G, SE, 0, "un intento que no cabe no gasta la llave de la hoja: corregir el monto vale");
    if (!pa.includes("(r as { otra?: unknown }).otra)") || !fn(c, "anotarDevolucionPago").includes("!(await algoVivo(c, p.id, x.idem))) return { ok: false, msg: NO_SALIO, otra: true };") || !c.includes("msg: STRIPE_NO, otra: true };")) falla(G, C, 0, "lo que la pasarela rechazó entero no cuenta como devuelto: el monto corregido es otro intento");
    if (!/r\.status <> 'failed' and starts_with\(r\.idem_key, \$1\)/.test(sinComent(`${W}/lib/drive-staff.ts`)) || !/if \(ya\?\.estado === "failed" && centavos !== "resto" && centavos !== Number\(ya\.monto\)\) return \{ ok: false, msg: NO_SALIO, otra: true \};/.test(sinComent(`${W}/lib/repartidor-dinero.ts`))) falla(G, C, 0, "una devolución de DoorDash o de un tramo que la pasarela rechazó se dice devuelta"); }
  // (8) Seguridad · S-124
  { const ej = fn(c, "ejecutarDevolucionPago"), rev = ej.indexOf("if (r.sinsaber) return aRevision(r);"), dc = sinComent(`${W}/lib/devolucion-consulta.ts`), M = "packages/db/migrations/0774_soporte_devuelve_varios_cobros.sql", mg = existsSync(M) ? readFileSync(M, "utf8").replace(/--.*$/gm, "") : "";
    if (!/export const LLAVE_SIN_SABER = `\(r\.sent_at is not null and r\.sent_key_n is null and \$\{LLAVES_GASTADAS\} > 0 and /.test(c) || !ej.includes("${LLAVE_SIN_SABER} as sinsaber") || rev < 0 || rev > ej.indexOf("update refunds set gateway_ref")
      || !ej.includes("sent_key_n = case when sent_at is null then $2::int else sent_key_n end") || !/if \(m\.skn === null && r\.gast > 0\) return aRevision\(r\);[\s\S]*pasarela\.devolver\(/.test(ej)) falla(G, C, 0, "una devolución que ya se mandó sin anotar su llave, con otra gastada antes, va a revisión: no se manda sola");
    if (!dc.includes("${LLAVE_SIN_SABER} as sinsaber") || !dc.includes("and not ${LLAVE_SIN_SABER}) as igual") || !/if \(v\?\.noLlego && r\.sinsaber && !persona\) return "sigue";\s*if \(v\?\.noLlego\) \{/.test(dc) || !dc.includes('cerrarConVeredicto(r, o.origen === "equipo")')) falla(G, `${W}/lib/devolucion-consulta.ts`, 0, "la que está en revisión no vuelve a valer por la consulta: la cierra una persona");
    if (!/!vivas\.some\(\(x\) => x\.antes\)/.test(sinComent(CO)) || !sinComent(CO).includes("r.idem_key = $1::text as antes") || !de.includes("and not bool_or(r.idem_key = 'sop-q' || $3::text)")) falla(G, CO, 0, "un caso que ya devolvió con la llave de antes no se completa desde Colas");
    if (!/sent_key_n is distinct from old\.sent_key_n and \(old\.sent_at is not null or new\.sent_at is null\)/.test(mg) || !/insert into money_alerts \([^)]*\)\s*select 'refund_stuck', s\.sujeto/.test(mg) || !/'reabierta_sola'/.test(mg) || !/r\.idem_key = 'sop-q' \|\| q\.id/.test(mg) || /update refunds\b/.test(mg)) falla(G, M, 0, "la migración pasa a revisión lo que quedó a medias, sin tocar ninguna devolución"); }
  // (7)
  if (!sinComent(AC).includes("then ${YA_DEL_CASO} end as ya") || !/ini: \(totalCaso \/ 100\)\.toFixed\(2\)/.test(sinComent(`${W}/app/admin/Colas.tsx`)) || !/totalCaso = Math\.max\(salido, Math\.min\(h\.amount \?\? tope, tope\)\)/.test(sinComent(`${W}/app/admin/Colas.tsx`))) falla(G, AC, 0, "la hoja de Colas cuenta lo que ya salió por el caso: propone el total");
  if (!/monto: money\(amt \+ sinDecir\)/.test(fn(se, "cerrarCasoDevuelto")) || !/r\.status = 'done'\s+and r\.done_at > coalesce\(\(select max\(m\.at\)[^`]*m\.sys_key = 'devuelto'\)/.test(fn(se, "cerrarCasoDevuelto"))) falla(G, SE, 0, "«Te devolvimos» cuenta todo lo que volvió desde el anterior");
  if (!/if \(otras\.faltan\) \{[\s\S]*?return null;/.test(fn(se, "cerrarCasoDevuelto"))) falla(G, SE, 0, "el caso de Soporte se cierra con la última parte, no con la primera");
  if (c.split("/^sop-q(\\d{1,18})(?:-p\\d{1,18})?$/").length !== 3 || c.split("/^tk-[0-9a-f-]{36}(?:-p\\d{1,18})?$/").length !== 3) falla(G, C, 0, "cada parte (…-p<cobro>) de Colas y de Soporte toca su caso al quedar hecha o fallar");
}
