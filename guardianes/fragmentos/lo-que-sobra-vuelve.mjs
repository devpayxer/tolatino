// 23 dic (Hogar H-1a, P3; decisión DS) · Guardián loQueSobraVuelve: en Auto y Hogar el cliente nunca paga más que el total final. El fallo real: con $50 de depósito y nada aprobado, la cuenta
// subía el total hasta el depósito y el negocio se quedaba con dinero que nadie aprobó.
//   (1) el piso del depósito sale de las dos cuentas a la vez (cita_total_final, la última versión, y dineroDe) y solo en Auto y Hogar;
//   (2) la sobra la escribe solo la base, al cerrar, sin la parte de la rebaja acordada ni lo que ya va de vuelta;
//   (3) se devuelve por devolverOperacion, con la llave de la cita, nunca más de lo que queda cobrado, y espera si hay otra devolución en camino o una disputa que no ganó el negocio;
//   (4) la piden el cierre y el barrido;  (5) una visita «Lista» se cierra sola por el mismo camino que las demás, nunca con una Ayuda abierta o en revisión ni con el carro en el taller;
//   con una contestada (D-3), solo 48 horas después de avisarle al cliente; de más de 60 días no se cierra ni se cobra sola; y lo que acepta después de cerrada vale una vez.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesLoQueSobra.cjs. Lo que pasa de verdad: pruebas/e2e/deposito-sobra.cjs y cierre-con-ayuda.cjs.
const G = "loQueSobraVuelve";
export const NOMBRE = G;
const D = "apps/web/lib/deposito-sobra.ts", E = "apps/web/lib/estimados.ts", S = "apps/web/lib/citas-salidas.ts", A = "apps/web/lib/ayuda-acuerdo.ts", B = "apps/web/lib/barrido.ts", M = "packages/db/migrations/0587_deposito_que_sobra.sql";

export function loQueSobraVuelve({ existsSync, falla, ultimaFn, sinComent, archivos, readFileSync }) {
  for (const f of [D, E, S, A, B, M]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de lo que sobra del depósito");
  const t = Object.fromEntries([D, E, S, B, A].map((f) => [f, sinComent(f)]));
  const fn = (f, n) => { const i = t[f].search(new RegExp(`(?:export )?async function ${n}\\(`)); return i < 0 ? "" : t[f].slice(i, t[f].indexOf("\n}", i)); };
  const orden = (x, ...p) => { let i = -1; for (const y of p) { i = x.indexOf(y, i + 1); if (i < 0) return false; } return true; };
  const ultima = (re) => { const f = archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x) && existsSync(x) && re.test(readFileSync(x, "utf8"))).sort().at(-1) ?? M; return [f, readFileSync(f, "utf8").replace(/--[^\n]*/g, "").replace(/\s+/g, " ")]; };
  // (1)
  const [ft, qt] = ultima(/create or replace function cita_total_final\(/);
  if (!/\+ l\.fin, case when coalesce\(o\.details->>'rubro', ''\) in \('auto', 'hogar'\) then 0 else cita_deposito\(o\.id\) end\)::integer/.test(qt)) falla(G, ft, 0, "cita_total_final: en Auto y Hogar el total no sube hasta el depósito; en lo demás, sí");
  if (!/oficio = \["auto", "hogar"\]\.includes\(o\.det\?\.rubro \?\? ""\), piso = oficio \? 0 : Number\(/.test(t[E])) falla(G, E, 0, "dineroDe pone el mismo piso que cita_total_final");
  // (2)
  const [fs, qs] = ultima(/create or replace function operations_sobra\(\)/), [, qc] = ultima(/create or replace function cita_sobra\(/); // la cuenta, desde la 0612, en cita_sobra
  if (!/new\.surplus_cents := cita_sobra\(new\.id, new\.total_cents\);/.test(qs) || !/greatest\(0, greatest\(0, coalesce\(sum\(greatest\(0, p\.amount_cents - cobro_devuelto\(p\.id\)\)\), 0\) - p_total\) - \(select coalesce\(sum\(case when h\.agreed_state = 'agreed' then h\.agreed_cents else greatest\(0, coalesce\(h\.agreed_due_cents, 0\) - coalesce/.test(qc)) falla(G, fs, 0, "la sobra no cuenta la parte de la rebaja acordada ni lo que ya va de vuelta");
  const [ftr, qtr] = ultima(/create trigger operations_sobra /);
  if (!/before update of status on operations for each row when \(new\.kind = 'appointment' and new\.status = 'done' and new\.status_detail = 'done' and old\.status is distinct from 'done' and coalesce\(new\.details->>'rubro', ''\) in \('auto', 'hogar'\)\)/.test(qtr)) falla(G, ftr, 0, "la sobra se anota una vez, al cerrar una cita de Auto o de Hogar que se dio");
  for (const f of archivos.filter((x) => /^(apps\/web|packages|services)\/.*\.(tsx?|mjs|js)$/.test(x) && existsSync(x)))
    if (/\bset\b[^`]*\bsurplus_cents\s*=/.test(sinComent(f))) falla(G, f, 0, "la sobra la escribe solo la base, al cerrar");
  // (2b) lo que vuelve por la rebaja tampoco cuenta lo que ya va en camino, y ninguna pantalla dice «volvió» sin leer lo que salió
  if (!/agreed_due_cents = least\(h\.agreed_cents, greatest\(0, coalesce\(\(select sum\(cobro_queda\(p\.id\)\) from payments p[^`]*?\), 0\) - o\.total_cents\)\)::integer/.test(sinComent(A))) falla(G, A, 0, "la rebaja descuenta lo que ya va en camino");
  if (!/r\.status = 'done'\s+and \(r\.idem_key like 'dsb-'/.test(t[E]) || !/\+ v\.due - v\.perdido\)/.test(t[E]) || !/\["pending", "change_proposed", "confirmed"\]\.includes\(o\.status\)/.test(t[E])) falla(G, E, 0, "lo que «volvió» sale de las devoluciones hechas; una cancelada o una disputa perdida no prometen nada");
  // (3)
  const dv = fn(D, "devolverSobra"), fal = t[D].slice(t[D].indexOf("const FALTA"), t[D].indexOf("export async function devolverSobra"));
  if (!/Math\.min\(o\.sobra, o\.ya \+ Math\.max\(0, o\.libre\)\)/.test(dv) || !/devolverOperacion\(\{[^}]*idem: `dsb-\$\{opId\}`/.test(dv)) falla(G, D, 0, "devolverSobra: por devolverOperacion, con la llave de la cita y nunca más de lo que queda cobrado");
  if (!/r\.status = 'pending'/.test(fal) || !/from disputes d [^`]*d\.status in \('needs_response', 'under_review'\)/.test(fal) || !/split_part\(r\.idem_key, '~fallida-', 1\)/.test(fal) || (t[D].match(/\$\{FALTA\}/g) ?? []).length < 3 || !/surplus_cents - \$\{PERDIDO\} as sobra/.test(dv)) falla(G, D, 0, "la sobra espera a la devolución en camino y a la disputa, y una que Stripe rechazó no se repite sola");
  // (4)
  if (!orden(fn(E, "cobrarLiquidacion"), "await devolverRebaja(opId)", "await devolverSobra(opId)", ".length) return")) falla(G, E, 0, "cobrarLiquidacion devuelve la sobra aunque no quede nada por cobrar");
  if (!/"depositoSobra", async \(\) => \(await import\("\.\/deposito-sobra"\)\)\.barrerSobras\(\)/.test(t[B])) falla(G, B, 0, "el barrido termina las que se cortaron a la mitad");
  // (5)
  const li = t[S].slice(t[S].indexOf("const ESPERA_H = `"), t[S].indexOf("async function cerrarListas("));
  if (!/o\.status_detail = 'ready' and \$\{DOM_SQL\}/.test(li) || !li.includes("h.operation_id = o.id and h.status <> 'resolved' and not (h.status = 'answered' and ${AVISADA} and h.close_notice_at < now() - ${ESPERA_H}))`") || !/const LISTA = `[^`]*and not \$\{AYUDA_FRENA\} and not \$\{DISPUTA_ABIERTA\}`/.test(li) || !/e\.kind = 'ready'/.test(li)) falla(G, S, 0, "una visita «Lista» se cierra sola solo a domicilio, contando desde que se marcó y sin una Ayuda abierta");
  if (!li.includes("coalesce(h.close_notice_at > greatest(h.reply_at, ${LISTA_EN}), false)") || !orden(fn(S, "avisarCierre"), 'a.cliente(x.number, "cita_cierra_ayuda"', "set close_notice_at = now()", "and exists (select 1 from notif_once")) falla(G, S, 0, "con la Ayuda contestada, el plazo del cierre cuenta desde un aviso que sí le quedó al cliente, posterior a la respuesta");
  if (!/const LISTA = `\$\{ES_LISTA\} and \$\{RECIENTE\}/.test(li) || !fn(S, "atascadasAlEquipo").includes("not ${RECIENTE}")) falla(G, S, 0, "una visita lista de más de 60 días no se cierra ni se cobra sola, tampoco al abrirla: con la Ayuda contestada pasa al equipo");
  if (!orden(fn(A, "aceptarTarde"), "pg_advisory_xact_lock(hashtext('cita:' || $1))", "from refunds r", "and status = 'answered' and decision = 'alt' and agreed_state is null", "if (!h.rowCount) return null")) falla(G, A, 0, "una propuesta aceptada con la cita ya cerrada vale una sola vez, y descuenta lo que ya volvió a la tarjeta");
  if (!orden(fn(S, "cerrarLista"), "pg_advisory_xact_lock(hashtext('cita:' || $1))", "${LISTA} for update of o", "status <> 'resolved' for update", "and ${LISTA}`", "depositoPendiente(c, x.id)", "cerrarCita(c, x.id)", "planLiquidar(c, x.id", "cobrarLiquidacion(x.id)")) falla(G, S, 0, "cerrarLista cierra como los demás cierres: con el candado, el total final y la liquidación");
  // (6) Seguridad · S-112 · nada se cierra ni se cobra solo en medio de un reclamo que el negocio conoce; y en las categorías con citas no hay motivos reservados: ese freno los delataría.
  const de = (n) => (t[S].match(new RegExp(`const ${n} = \`([^;]*?)\`;`)) ?? [])[1] ?? "", AC = "apps/web/lib/ayuda-cita.ts", ac = sinComent(AC), res = sinComent("apps/web/lib/ayuda-estafa.ts");
  if (!/^cita_en_disputa\(o\.id\)$/.test(de("DISPUTA_ABIERTA")) || !/d\.operation_id = p_op and d\.status in \('needs_response', 'under_review'\)\) or exists \(select 1 from payments p where p\.operation_id = p_op and cobro_en_disputa\(p\.id\)\)/.test(ultimaFn("cita_en_disputa").replace(/\s+/g, " ")) || !de("LISTA").endsWith("and not ${DISPUTA_ABIERTA}") || !de("SIN_MARCAR").includes("and not ${DISPUTA_ABIERTA} and not exists") || !de("DECIDE_EQUIPO").includes("or ${DISPUTA_ABIERTA})")) falla(G, S, 0, "con una disputa abierta la cita no se cierra ni se cobra sola");
  for (const f of ["citas-no-atendida.ts", "cita-no-llego.ts"]) if (!/not cita_en_disputa\(o\.id\)/.test(sinComent(`apps/web/lib/${f}`)) || !/not cita_en_disputa\(operation_id\)/.test(sinComent(`apps/web/lib/${f}`))) falla(G, `apps/web/lib/${f}`, 0, "un reclamo se cierra solo con una disputa abierta: se mira al elegirlo y con la cita tomada");
  if (!de("RECLAMO_ABIERTO").includes("(h.reason = 'noatendio' or o.status_detail = 'live')") || !de("SIN_MARCAR").includes("and not ${RECLAMO_ABIERTO}")) falla(G, S, 0, "una cita «En atención» con cualquier Ayuda sin contestar no se cierra sola");
  // (7) Seguridad · S-128 · lo ya acordado y lo que el equipo ya resolvió esperan al banco: se mira justo antes de cobrar y al cerrar, y el equipo lo sabe una vez.
  const cl = fn(E, "cobrarLiquidacion"), CS = "apps/web/lib/cita-silencio.ts", cs = sinComent(CS);
  if (!orden(cl, "for (const p of P) {", "if (p.t > 0) {", "select cita_en_disputa($1::bigint) as d", "?.d !== false", '"hold_stuck", `disputa:${opId}`', "continue;", "pasarela.cobrar(p.pi")) falla(G, E, 0, "cobrarLiquidacion cobra lo acordado con una disputa abierta: se mira cada retención justo antes de cobrarla, y el equipo lo sabe una vez");
  if (!/not \(p\.capture_target_cents > 0 and cita_en_disputa\(o\.id\) and exists \(select 1 from money_alerts a where a\.kind = 'hold_stuck' and a\.subject_id = 'disputa:' \|\| o\.id::text\)\)/.test(fn(E, "repararEstimados"))) falla(G, E, 0, "el barrido deja de mirar una liquidación en disputa solo cuando el equipo ya tiene su alerta");
  if (!/z\.status in \('held', 'released'\) and z\.capture_target_cents > 0\) then 'pending' else 'released' end\s+from operations y where a\.kind = 'hold_stuck' and a\.subject_id ~ '\^disputa:/.test(sinComent("apps/web/lib/dinero-alertas.ts"))) falla(G, "apps/web/lib/dinero-alertas.ts", 0, "la alerta de lo que no se cobró por una disputa se cierra sola con la retención vencida y sin cobrar");
  if (!de("SIN_MARCAR").includes("or (${LA_TIENE_EL_EQUIPO} and ${EQUIPO_RESOLVIO} and not ${DISPUTA_ABIERTA})")) falla(G, S, 0, "la cita que el equipo ya resolvió se cierra con una disputa abierta");
  if (!/\$\{EQUIPO_RESOLVIO\} and \$\{DISPUTA_ABIERTA\} [^;]*?not exists \(select 1 from money_alerts m where m\.kind = 'visit_stuck' and m\.subject_id = 'disputa:' \|\| o\.id\)/.test(cs) || !cs.includes('alertar("visit_stuck", `disputa:${x.id}`')) falla(G, CS, 0, "el equipo no se entera, una vez, de que la cita que resolvió espera al banco");
  const reservados = [...(res.match(/export const esReservada = [^;]*;/)?.[0] ?? "").matchAll(/=== "(\w+)"/g), ...(res.match(/export const esEstafa = [^;]*;/)?.[0] ?? "").matchAll(/reason === "(ver|mudar)"/g)].map((m) => m[1]);
  if (reservados.length < 4) falla(G, "apps/web/lib/ayuda-estafa.ts", 0, "no encuentro los motivos reservados");
  for (const r of ["belleza", "auto", "hogar", "salud", "pro"]) { const l = ac.match(new RegExp(`\\b${r}: \\[([^\\]]*)\\]`))?.[1]; if (!l || reservados.some((m) => l.includes(`"${m}"`))) falla(G, AC, 0, `${r}: un motivo reservado en una cita frenaría su cierre, y el negocio lo notaría`); }
}
