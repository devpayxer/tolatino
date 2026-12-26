// 24 dic (Seguridad · S-98) · Guardián devolverConDisputa: con una disputa del banco, la misma regla en toda vía por la que sale dinero (0617, lib/cobros.ts, lib/cobro-queda.ts).
//   (1) la base: la regla de cada estado, y refunds_tope la exige con el cobro tomado; ninguna migración posterior la afloja;
//   (2) la puerta de la app: se mira con el cobro tomado y antes de anotar, y otra vez justo antes de mandar la que nunca salió;
//   (3) boletos, que anota las suyas, igual;
//   (4) lo automático queda como deuda o llega al equipo, nunca en silencio;
//   (5) quien ofrece devolver (Soporte, Colas, el panel, la Ayuda, la cita) lo sabe antes;
//   (6) los envíos y los viajes (leg_charges), con las mismas reglas en la base y en la app;
//   (7) una vía nueva que anote devoluciones se agrega aquí a propósito.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesDevolverConDisputa.cjs. Lo que pasa de verdad: pruebas/e2e/devolver-con-disputa.cjs.
const G = "devolverConDisputa";
export const NOMBRE = G;
const L = "apps/web/lib/", A = "apps/web/app/", M = "packages/db/migrations/0617_devolver_con_disputa.sql", C = L + "cobros.ts", B = L + "boletos-despues.ts";
const ANOTAN = new Set([C, B]);
export function devolverConDisputa({ existsSync, falla, sinComent, archivos, readFileSync }) {
  const usa = { cobros: C, bol: B, cita: L + "ayuda-cita.ts", sop: L + "soporte-equipo.ts", col: L + "admin-colas.ts", alc: L + "alcohol-entrega.ts", drv: L + "drive-dinero.ts", mer: L + "mercado.ts", rep: L + "repartidor-dinero.ts", enc: L + "encargos.ts", noe: L + "encargo-no-entregado.ts", pla: L + "planes.ts", sola: L + "devolucion-sola.ts", cit: L + "citas.ts",
    acc: A + "admin/acciones-colas.ts", tx: A + "admin/acciones-tx.ts", uiS: A + "admin/SoporteAdmin.tsx", uiC: A + "admin/Colas.tsx", uiP: A + "panel/Citas.tsx", uiO: A + "panel/Pedidos.tsx", uiE: A + "(app)/cita/[num]/Estado.tsx", uiA: A + "(app)/cita/[num]/ayuda/AyudaCita.tsx" };
  for (const f of [M, ...Object.values(usa)]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la regla de las disputas");
  const t = Object.fromEntries(Object.entries(usa).map(([k, f]) => [k, sinComent(f)])), mal = (k, m) => falla(G, usa[k] ?? k, 0, m);
  const fn = (k, n) => { const i = t[k].search(new RegExp(`(?:export )?async function ${n}\\(`)); return i < 0 ? "" : t[k].slice(i, t[k].indexOf("\n}", i)); };
  const orden = (x, ...p) => { let i = -1; for (const y of p) { i = x.indexOf(y, i + 1); if (i < 0) return false; } return true; };
  // (1)
  const sqlDe = (f) => readFileSync(f, "utf8").replace(/--[^\n]*/g, "").replace(/\s+/g, " ");
  const mig = [M, ...archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x) && existsSync(x) && x > M).sort()];
  const cuerpo = (n) => { const re = new RegExp(`create or replace function (?:public\\.)?${n}\\(`), f = mig.filter((x) => re.test(sqlDe(x))).at(-1) ?? M, x = sqlDe(f), i = x.search(re); return [f, i < 0 ? "" : x.slice(i, x.indexOf("$$;", i))]; };
  const pide = (n, q, ...res) => { const [f, x] = cuerpo(n); if (!res.every((re) => re.test(x))) falla(G, f, 0, `${n}: ${q}`); };
  pide("cobro_en_disputa", "abierta es needs_response o under_review, también la que llegó sin su cobro", /d\.payment_id = p\.id and d\.status in \('needs_response', 'under_review'\)/, /d\.payment_id is null and d\.operation_id = p\.operation_id and d\.status in \('needs_response', 'under_review'\)/, /d\.payment_id is null and d\.leg_charge_id is null and d\.payment_intent = p\.stripe_payment_intent and d\.status in \('needs_response', 'under_review'\)/);
  pide("cobro_al_banco", "lo que ya devolvió el banco es lo perdido y lo aceptado", /sum\(d\.amount_cents\) from disputes d where d\.payment_id = p\.id and d\.status in \('lost', 'accepted'\)/);
  pide("cobro_queda", "lo que queda no cuenta lo que ya devolvió el banco", /- cobro_devuelto\(p\.id\) - cobro_al_banco\(p\.id\)\)/);
  pide("cobro_tope_equipo", "el tope del equipo tampoco", /- cobro_al_banco\(p\.id\)\) else cobro_queda\(p\.id\) end/);
  pide("refunds_tope", "la base lo exige con el cobro tomado", /where id = new\.payment_id for update;.*if cobro_en_disputa\(p\.id\) then raise exception 'devolucion_en_disputa/, /banco := cobro_al_banco\(p\.id\);.*if ya \+ new\.amount_cents > p\.amount_cents - banco then raise exception 'devolucion_del_banco/);
  // (2)
  if (!orden(fn("cobros", "anotarDevolucionPago"), "for update`", "await quedaDe(c, p0.id)", "if (q0.disputa) return { ok: false", "if (q0.banco > 0 && p.amount - p.refunded <= 0) return { ok: false", "insert into refunds")) mal("cobros", "la puerta común mira la disputa con el cobro tomado y antes de anotar");
  if (!/refunded: q0\.devuelto \+ q0\.banco \}/.test(fn("cobros", "anotarDevolucionPago"))) mal("cobros", "la puerta común descuenta lo que ya devolvió el banco");
  if (!orden(fn("cobros", "ejecutarDevolucionPago"), "sent_at is null and (cobro_en_disputa(refunds.payment_id) or (cobro_al_banco(refunds.payment_id) > 0", '"charge_disputed"', "null, false, true)", "update refunds set gateway_ref", "pasarela.devolver(")) mal("cobros", "la que nunca se mandó no sale si el banco abrió una disputa");
  for (const n of ["devolverOperacion", "anotarDevolucionOperacion"]) if (!/not cobro_en_disputa\(p\.id\) then/.test(fn("cobros", n)) || !/disputa: true \}/.test(fn("cobros", n))) mal("cobros", `${n}: un cobro en disputa no ofrece nada, y lo dice`);
  // (3)
  if (!orden(fn("bol", "anotarDevolucion"), "for update`", "await quedaDe(", "if (q.disputa) throw", "if (q.banco > 0 && x.k.total > q.queda) throw", "insert into refunds")) mal("bol", "boletos: con el cobro tomado y antes de anotar");
  if (!orden(fn("bol", "ejecutarDevolucion"), "r.sent_at is null and (cobro_en_disputa(r.payment_id)", '"charge_disputed", true)', "update refunds set gateway_ref")) mal("bol", "boletos: la que nunca se mandó no sale con una disputa");
  for (const [n, f, c] of [["cobros", "ejecutarDevolucionPago", "refunds"], ["bol", "ejecutarDevolucion", "r"]]) if (!fn(n, f).includes(`- cobro_devuelto_al_mandar(${c}.id) < cobro_al_banco(${c}.payment_id)`)) mal(n, "antes de mandar, lo resuelto a mano no se cuenta dos veces");
  // (4)
  const cx = fn("cobros", "devolverAlCancelar");
  if (!/if \(q\.disputa\) \{[\s\S]{0,220}?await deber\(\);\s*return \{ e: "disputada"/.test(cx) || !/if \(!f && r\.disputa\) \{ await deber\(\);/.test(cx)) mal("cobros", "cancelar con una disputa deja la deuda, que espera al banco");
  if (!/\|\| p\.disp\b|p\.disp \|\|/.test(t.sola)) mal("sola", "la deuda espera mientras la disputa sigue abierta");
  if (!/"disputa" in d && d\.disputa\) \{[\s\S]{0,400}?seDebe\(/.test(t.alc)) mal("alc", "alcohol: con una disputa queda la deuda, no un error cada minuto");
  if (!/"disputa" in d1 && d1\.disputa\) await [^\n]*alertar\("refund_stuck"/.test(t.drv)) mal("drv", "el cierre de DoorDash avisa al equipo si la disputa lo frena");
  if (!/const toca = b\.banco > 0 \? Math\.min\(r\.refund, b\.cabe\) : r\.refund;/.test(t.drv) || /centavos: r\.refund/.test(t.drv)) mal("drv", "el cierre de DoorDash devuelve solo lo que no devolvió el banco");
  if (!/cobro_en_disputa\(\$1::bigint\) as disputa, \(select \$\{DEL_EQUIPO_SQL\} from payments p join operations o on o\.id = p\.operation_id where p\.id = \$1::bigint\) as equipo from refunds r where r\.payment_id = \$1::bigint/.test(t.mer) || !/cobro_queda\(p\.id\) > 0 and not cobro_en_disputa\(p\.id\)/.test(t.mer)) mal("mer", "un pedido cancelado con una disputa perdida en parte devuelve el resto");
  // S-82 · Encargos y lo que salió y no se entregó: la deuda se escribe aunque haya disputa (espera al banco sin plazo) y el barrido de los que no la tienen no la salta.
  for (const [k, n] of [["enc", "barrerEncargosSinDevolver"], ["noe", "barrerNoEntregados"]]) if (!/not exists \(select 1 from refund_dues d where d\.operation_id = o\.id\)\s*and cobro_queda\(p\.id\) > 0/.test(fn(k, n)) || /en_disputa|from disputes/.test(fn(k, n))) mal(k, `${n}: con una disputa la deuda se escribe igual y vuelve solo lo que no devolvió el banco`);
  if (!/if \(q\.disputa\) L\.push\(\{ e: "disputada"/.test(fn("noe", "comoVa")) || !/q\.banco > 0\) L\.push\(\{ e: "banco"/.test(fn("noe", "comoVa"))) mal("noe", "comoVa: con una disputa no dice que va en camino");
  if (!/r\.que === "duda" \|\| r\.que === "disputa"\) \? \{[^}]*revisar: r\.que !== "sin_dar" \|\| r\.equipo, disputa: r\.que === "disputa" \} : null;/.test(t.pla) || !/cobro_queda\(p\.id\) as monto/.test(t.pla) || !/cobro_en_disputa\(p\.id\) as disputa/.test(t.pla) || !/r\.monto <= 0 \? "devuelto"/.test(t.pla)) mal("pla", "la visita sin dar de un plan con disputa le llega al equipo");
  if (!/if \(b\.disputa \|\| b\.banco > 0\) \{[\s\S]{0,340}?"alc_devuelto_banco"/.test(t.alc) || !/return espera \? 0 : m;/.test(t.alc)) mal("alc", "el aviso del alcohol no promete lo que el banco tiene en disputa");
  if (!/else if \(p\.disputa\) suma\("disputada"/.test(t.mer)) mal("mer", "Mercados dice que espera al banco, no que se cobró");
  // (5)
  if (!/case when cobro_en_disputa\(id\) then amount_cents else amount_cents - cobro_queda\(id\) end/.test(t.cita) || (t.cita.match(/bancoDice\(p\) === "disputa"/g) ?? []).length < 2) mal("cita", "la Ayuda no ofrece ni acepta devolver un cobro en disputa");
  if (!/cobro_en_disputa\(p\.id\) as disputa/.test(t.sop) || !/pago && !pago\.disputa \? pago\.queda : 0/.test(t.uiS) || !/pago\.disputa \|\| pago\.banco > 0/.test(t.uiS)) mal("uiS", "Soporte enseña la disputa antes de ofrecer devolver");
  if (!/case when cobro_en_disputa\(p\.id\) then 0 else/.test(t.col) || (t.uiC.match(/if \(h\.banco\) cuerpoB\.push/g) ?? []).length !== 2) mal("uiC", "Colas › Ayuda enseña la disputa antes de ofrecer devolver");
  if (!/cobro_en_disputa\(id\)\), false\) as disputa/.test(t.acc) || !/if \(disputa\) return E2\(EN_DISPUTA/.test(t.acc)) mal("acc", "«No me atendieron» desde Colas no promete devolver un cobro en disputa");
  if (!/from payments p where p\.operation_id = \$1::bigint and cobro_en_disputa\(p\.id\)`/.test(t.tx)) mal("tx", "Transacciones no devuelve con una disputa abierta");
  if (!/a\.banco \? \(a\.banco === "disputa"/.test(t.uiP) || !/puedeDev = enCobro && !pg!\.disputa && pgMax > 0/.test(t.uiO)) mal("uiP", "el panel del negocio no ofrece devolver un cobro en disputa");
  if (!/abierta: r\.disputa, devolvio: r\.del_banco/.test(t.cit) || !/pendT, bancoT\]/.test(t.uiE) || !/v\.banco \? \["rev"/.test(t.uiA)) mal("uiE", "la persona lee que su banco lo está resolviendo o que ya se lo devolvió");
  // (6)
  pide("tramo_en_disputa", "abierta es needs_response o under_review, también la que llegó sin su cobro", /d\.leg_charge_id = c\.id and d\.status in \('needs_response', 'under_review'\)/, /d\.leg_charge_id is null and d\.payment_id is null and d\.payment_intent = c\.pi and d\.status in \('needs_response', 'under_review'\)/);
  pide("tramo_queda", "lo que queda de un envío no cuenta lo que ya devolvió el banco", /- tramo_al_banco\(c\.id\)\)/);
  pide("tramo_al_banco", "lo que ya devolvió el banco es lo perdido y lo aceptado", /d\.leg_charge_id = c\.id and d\.status in \('lost', 'accepted'\)/);
  pide("leg_charge_refunds_disputa", "la base no deja anotar la de un envío en disputa, ni lo que ya devolvió el banco", /if tramo_en_disputa\(new\.charge_id\) then raise exception/, /new\.amount_cents > tramo_queda\(new\.charge_id\) then raise exception/);
  if (!mig.some((f) => /create trigger leg_charge_refunds_disputa before insert on leg_charge_refunds/.test(sqlDe(f)))) falla(G, M, 0, "falta el disparador de los envíos");
  if (!orden(fn("rep", "intencionDevolucionTramo"), "from leg_charges where id = $1::bigint for update", "tramo_en_disputa(c.id) as disputa", "if (t?.disputa) return { ok: false", "t.resto = Math.max(0, t.resto - t.banco)", "insert into leg_charge_refunds")) mal("rep", "envíos: la disputa se mira con el cobro tomado y antes de anotar");
  for (const [a, f] of [["cobros", "fallarDevolucionPago"], ["bol", "fallarDevolucionBoletos"], ["rep", "fallarDevolucionTramo"]]) if (!/not \$3::boolean or (r\.)?sent_at is null/.test(fn(a, f))) mal(a, `${f}: daría por fallida, por una disputa, una devolución que otro ya mandó`);
  if (!orden(fn("rep", "ejecutarDevolucionTramo"), "r.sent_at is null and (tramo_en_disputa(c.id)", '"charge_disputed", true)', "pasarela.devolver(")) mal("rep", "envíos: la que nunca se mandó no sale con una disputa");
  // (7)
  for (const f of archivos.filter((x) => /^(apps\/web|services)\/.*\.(tsx?|mjs|js)$/.test(x) && !ANOTAN.has(x) && existsSync(x))) if (/insert into refunds\b/.test(readFileSync(f, "utf8")) && /insert into refunds\b/.test(sinComent(f))) falla(G, f, 0, "anota una devolución por su cuenta: pasa por lib/cobros.ts (mira la disputa) o suma aquí su freno");
}
