// Seguridad · S-86 · Guardián diasTardeConRespuesta (dinero: CE, nace con su «al revés»). Los días tarde no se cobran sin la respuesta de quien rentó o el plazo de su aviso (24 h, y 6 h desde un recordatorio de día), ni pasan del día que
// dijo, ni del tope.
//   (1) «La devolvió» pide la cuenta (pedirTarde) y nunca cobra: ni pasarela ni intención de «tarde» en rentaNegocio.
//   (2) La cuenta: hasta el menor de los dos días y con el tope (el depósito o lo que costó la renta); la diferencia, aparte.
//   (3) El cierre se fija una vez, con la renta tomada y sin nada abierto, ANTES de la pasarela.
//   (4) El silencio cobra solo pasadas las 24 h de su aviso y las 6 h de su recordatorio (que sale fuera de las horas de silencio de la ciudad), y nunca si algo lo frena.
//   (5) El equipo decide de $0 a lo pedido, solo lo que ya le toca (nunca con el plazo del cliente vivo) y nunca su propia renta. (7) Contesta solo quien la rentó, y solo lo que espera respuesta. (6) «Ya la devolví»: foto suya y sin usar, una vez, con la fecha del servidor.
// Al revés: pruebas/alreves/alrevesRentaDiasTarde.cjs. Lo que pasa de verdad: pruebas/e2e/s86-tarde.cjs.
export const NOMBRE = "diasTardeConRespuesta";
const R = "apps/web/lib/rentas.ts";
export function diasTardeConRespuesta({ falla, sinComent }) {
  const s = sinComent(R), no = (m) => falla(NOMBRE, R, 0, m);
  const fn = (n) => { const i = s.search(new RegExp(`function ${n}\\(`)); return i < 0 ? "" : s.slice(i).split(/\n}\n/)[0]; };
  const orden = (z, ...L) => { let i = -1; for (const x of L) { const j = z.indexOf(x, i + 1); if (j < 0) return false; i = j; } return true; };
  // (1)
  const n = fn("rentaNegocio"), dv = n.slice(Math.max(0, n.lastIndexOf('a.que === "devolvio"')));
  if (!dv || !orden(dv, "await cuentaDevuelta(c, x, dia,", "late_status = case when $4::int > 0 then 'asked' else null end", "if (q.pide) await pedirTarde(x.rid);", "await liquidarDeposito(x.rid);") || /pasarela\.|anotarCobro\(/.test(dv) || /\b(late_cents|settle_cents)\s*=/.test(n)) no("«La devolvió» pide la cuenta de los días tarde y no cobra nada");
  // (2)
  const q = fn("cuentaDevuelta");
  if (!/const hasta = \(dicho: string \| null, hoy: string\) => \(dicho && dicho < hoy \? dicho : hoy\);/.test(s) || !q.includes("diasEntre(y.due, hasta(y.dicho, d))")) no("los días tarde no pasan del día en que el cliente dijo que la devolvió");
  if (!/const topeDe = \(x: \{ dep: number; rent: number \}\) => x\.dep \|\| x\.rent;/.test(s) || !/tope = topeDe\(y\)/.test(q) || !/pide = Math\.min\(tarde \* y\.p, tope\), queda = tope - pide/.test(q) || !/dif: Math\.min\(\(todos - tarde\) \* y\.p, queda - dano\)/.test(q)) no("lo que se pide nunca pasa del tope: el depósito, o lo que costó la renta");
  // (3)
  const f = fn("fijarCierre"), l = fn("liquidarDeposito");
  if (!orden(f, "const y = await tomarRenta(c, x);", 'if (y.st !== "back" || r.abierta) return null;', "set settle_cents = $2") || !/r\.fijo \?\? Math\.min\(P\.held, total\)/.test(f) || !/const ABIERTA = `\(coalesce\(r\.late_status in \('asked', 'disputed'\), false\) or \(r\.gap_cents > 0 and r\.gap_decided_cents is null\) or coalesce\(r\.damage_status in \('asked', 'disputed'\), false\)\)`;/.test(s)) no("el cierre se fija una vez, con la renta tomada y sin nada abierto");
  if (!orden(l, "const x = await fijarCierre(rid);", "if (!x) return;", "pasarela.cobrar(") || (s.match(/pasarela\.cobrar\(/g) ?? []).length !== 1) no("el depósito se captura solo después de fijar el cierre");
  // Fijar un monto es solo en fijarCierre, y solo si no había otro; los demás solo lo quitan (la retención se perdió) o lo cierran en 0.
  if (!/set settle_cents = \$2,[^`]*where id = \$1::bigint and settle_cents is null`, \[rid, monto, late, r\.dif\]\)/.test(f) || (s.match(/settle_cents = (?!0,|null,)/g) ?? []).length !== 1) no("el monto del cierre, una vez fijado, no se reescribe");
  // (4)
  const b = fn("barrerRentas"), i = b.indexOf("negocio_se_fue(r.business_id)"), v = i < 0 ? "" : b.slice(Math.max(0, i - 1100), i + 1500);
  if (!/const HORAS_TARDE = 24,/.test(s) || !v.includes("select coalesce(r.late_asked_at < now() - make_interval(hours => $2::int) and r.late_reminded_at < now() - make_interval(hours => $3::int), false) as vencio") || !/HORAS_TARDE_TRAS = 6,/.test(s) || !v.includes("[x.rid, HORAS_TARDE, HORAS_TARDE_TRAS, HORAS_TARDE_EQUIPO]") || !v.includes("if (!v.vencio && !v.frena) return null;")) no("callar acepta solo pasadas las 24 horas de su aviso y las 6 de su recordatorio");
  if (!v.includes("(r.late_asked_at is null or (r.late_reminded_at is null and r.late_asked_at < now() - make_interval(hours => $4::int)) or negocio_se_fue(r.business_id) or not persona_recibe(r.user_id) or u.status not in ('active', 'muted')") || !/from disputes d join payments p [^`]*d\.status in \('needs_response', 'under_review'\)\)\) as frena/.test(v) || !v.includes('equipo ? "disputed" : "accepted"')) no("el silencio no cobra si el aviso no salió, el negocio se fue, la cuenta se cierra o hay una disputa del banco");
  if (!orden(v, "if (!v.vencio && !v.frena) return null;", "const equipo = v.frena || y.revisa;", 'equipo ? "disputed" : "accepted"', 'return equipo ? "equipo" : "cobra";') || (s.match(/late_answer_by = 'silence'/g) ?? []).length !== 3) no("si se revisaba si volvió, callar nunca acepta la cuenta: la decide el equipo");
  const p = fn("pedirTarde"); if (!orden(p, 'const pedida = new Date();', 'const salio = await', 'avisar(x.uid, "renta_tarde_pide"', 'hasta: hastaTarde(pedida, null, x.tz)', "if (salio === true) await db().query(`update rentals set late_asked_at = $2::timestamptz", '[rid, pedida]') || (s.match(/late_asked_at = (?:now\(\)|\$\d)/g) ?? []).length !== 1) no("las 24 horas empiezan cuando el aviso salió");
  if (!orden(b, "r.late_reminded_at is null and not (${SILENCIO(\"ci.timezone\")})", 'const salio = await av.avisar(x.uid, "renta_recuerda"', "if (salio === true) await db().query(`update rentals set late_reminded_at = now()") || (s.match(/late_reminded_at = now\(\)/g) ?? []).length !== 1) no("el recordatorio cuenta solo si salió, y sale fuera de las horas de silencio de la ciudad");
  // (5)
  const d = fn("resolverDano");
  if (!orden(d, "await esSuPersona(db(), adminId, x.uid)", "await tomarRenta(c, x);") || (d.match(/const mal = hasta\$\(/g) ?? []).length !== 4 || !/cents <= max \? null : no\(/.test(d)) no("el equipo decide de $0 a lo pedido, y nunca su propia renta");
  if (!orden(d, 'if (y.dmgSt === "asked") return no(', "set damage_status = $2, damage_decided_cents = $3", 'if (y.st !== "back" || y.lateSt !== "disputed") return YA;', "set late_status = $2, late_cents = $3, late_answer_by = 'admin'")) no("el equipo decide solo lo que ya le toca: con el plazo del cliente vivo, no");
  // (6)
  const w = fn("rentaVolvi");
  if (!orden(w, "await tomarFotoNueva(c, d.foto, userId)", "const y = await tomarRenta(c, x);", 'if (y.dicho) return "ya";', "said_on = $2::date") || !/said_at is null`, \[x\.rid, y\.hoy, d\.foto, millas\]\)/.test(w)) no("«Ya la devolví»: con una foto suya y sin usar, una vez, y con la fecha del servidor");
  // (7)
  if (["rentaVista", "rentaCliente", "rentaVolvi"].some((z) => !fn(z).includes("where o.number = $1 and r.user_id = $2`, [numero, userId])"))) no("la renta la ve, la contesta y la da por devuelta solo quien la rentó");
  if (!orden(fn("contestar"), "const y = await tomarRenta(c, x)", 'if (y.st !== "back" || !(st === "asked" || (st === "disputed" && calla))) return null;', "update rentals set")) no("se contesta solo lo que espera respuesta");
  if (!orden(fn("contestar"), 'if (que === "tarde_ok") { const v = montoVisto(visto, { total: monto }', "if (!v.vale) return { msg: v.msg }; }", "update rentals set") || !sinComent("apps/web/app/(app)/renta/[num]/RentaEstado.tsx").includes('que === "tarde_ok" ? r.lateAsk : undefined')) no("la cuenta se acepta con el monto que la persona vio");
  // (8) REN-1 · Las dos versiones, siempre: el cliente puede decir que la devolvió aunque el negocio lo niegue antes; la del negocio guarda su hora, y mientras no se decida no se cobra.
  const V = sinComent("apps/web/app/(app)/renta/[num]/RentaEstado.tsx"), K = sinComent("apps/web/lib/admin-colas.ts");
  if (!V.includes('{r.st === "out" && !r.dicho && r.banco?.que !== "dia" && <div className="grid"><Button block icon="check" disabled={ocupado} onClick={() => setVolvi(true)}>') || /if \([^\n]*revisa[^\n]*\) return/.test(w)) no("el cliente siempre puede decir que la devolvió, con su foto, aunque el negocio lo haya negado antes");
  const nv = n.slice(n.indexOf('a.que === "no_volvio"'));
  if (!orden(nv, "const y = await tomarRenta(c, x);", 'if (y.negado) return "ya";', "review_at = coalesce(review_at, now()), not_back_at = now()") || !/r\.said_at at time zone 'UTC'[^`]*as dicho_at/.test(K) || !/r\.not_back_at at time zone 'UTC'[^`]*as no_volvio_at/.test(K)) no("la versión del negocio guarda su hora y el equipo ve las dos con la suya");
  const cl = fn("rentaCliente");
  if (!orden(cl, 'if (y.dicho || y.revisa) return "dicho";', "CF.anotarCobro(") || !/r\.said_at is null and r\.review_at is null and r\.due_on < /.test(b)) no("mientras se revisa si volvió no se vende un día más ni se avisa que corre lo tarde");
  for (const z of ["esperaTarde", "falloRenta", "terminarCobroRenta"]) if (/días tarde|late.days/i.test(fn(z)) || !/porQue\(x\.perdida\)/.test(fn(z))) no("el cobro de una renta que no volvió nunca dice «días tarde»: el porqué sale de porQue");
  // (9) REN-5 · «Un día más» solo si la pone al corriente. (10) REN-2 · Lo que no se pudo cobrar, el negocio lo sabe siempre, una vez.
  if (!orden(cl, 'if (!y.enCamino && addD(y.due, 1) < y.hoy) return "pasada";', "CF.anotarCobro(")) no("«Un día más» no se vende si la renta sigue vencida después de pagarlo");
  if (!fn("falloRenta").includes("sinVerificar || desdeBarrido ? [cliente, negocio] : [negocio]);") || !orden(l, 'if (q.e === "sin_cuenta") {', "avisarNegocio(x.biz,", "unaVez: `renta_sin_cuenta:${rid}`", "return;")) no("lo aceptado que no se pudo cobrar lo sabe el negocio, una vez");
}
