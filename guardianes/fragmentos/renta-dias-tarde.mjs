// Seguridad · S-86 · Guardián diasTardeConRespuesta (dinero: CE, nace con su «al revés»). Los días tarde no se cobran sin la respuesta de quien rentó o las 24 h de su aviso, ni pasan del día que
// dijo, ni del tope.
//   (1) «La devolvió» pide la cuenta (pedirTarde) y nunca cobra: ni pasarela ni intención de «tarde» en rentaNegocio.
//   (2) La cuenta: hasta el menor de los dos días y con el tope (el depósito o lo que costó la renta); la diferencia, aparte.
//   (3) El cierre se fija una vez, con la renta tomada y sin nada abierto, ANTES de la pasarela.
//   (4) El silencio cobra solo pasadas las 24 h de su aviso, y nunca si algo lo frena.
//   (5) El equipo decide de $0 a lo pedido, nunca su propia renta. (6) «Ya la devolví»: foto suya y sin usar, una vez, con la fecha del servidor.
// Al revés: pruebas/alreves/alrevesRentaDiasTarde.cjs. Lo que pasa de verdad: pruebas/e2e/s86-tarde.cjs.
export const NOMBRE = "diasTardeConRespuesta";
const R = "apps/web/lib/rentas.ts";
export function diasTardeConRespuesta({ falla, sinComent }) {
  const s = sinComent(R), no = (m) => falla(NOMBRE, R, 0, m);
  const fn = (n) => { const i = s.search(new RegExp(`function ${n}\\(`)); return i < 0 ? "" : s.slice(i).split(/\n}\n/)[0]; };
  const orden = (z, ...L) => { let i = -1; for (const x of L) { const j = z.indexOf(x, i + 1); if (j < 0) return false; i = j; } return true; };
  // (1)
  const n = fn("rentaNegocio"), dv = n.slice(Math.max(0, n.lastIndexOf('a.que === "devolvio"')));
  if (!dv || !orden(dv, "await cuentaDevuelta(c, x, dia,", "late_status = case when $4::int > 0 then 'asked' else null end", "if (q.pide) await pedirTarde(x.rid);", "await liquidarDeposito(x.rid);") || /pasarela\.|anotarCobro\(/.test(dv)) no("«La devolvió» pide la cuenta de los días tarde y no cobra nada");
  // (2)
  const q = fn("cuentaDevuelta");
  if (!/const hasta = \(dicho: string \| null, hoy: string\) => \(dicho && dicho < hoy \? dicho : hoy\);/.test(s) || !q.includes("diasEntre(y.due, hasta(y.dicho, d))")) no("los días tarde no pasan del día en que el cliente dijo que la devolvió");
  if (!/const topeDe = \(x: \{ dep: number; rent: number \}\) => x\.dep \|\| x\.rent;/.test(s) || !/tope = topeDe\(y\)/.test(q) || !/pide = Math\.min\(tarde \* y\.p, tope\), queda = tope - pide/.test(q) || !/dif: Math\.min\(\(todos - tarde\) \* y\.p, queda - dano\)/.test(q)) no("lo que se pide nunca pasa del tope: el depósito, o lo que costó la renta");
  // (3)
  const f = fn("fijarCierre"), l = fn("liquidarDeposito");
  if (!orden(f, "const y = await tomarRenta(c, x);", 'if (y.st !== "back" || r.abierta) return null;', "set settle_cents = $2") || !/r\.fijo \?\? Math\.min\(P\.held, total\)/.test(f) || !/const ABIERTA = `\(coalesce\(r\.late_status in \('asked', 'disputed'\), false\) or \(r\.gap_cents > 0 and r\.gap_decided_cents is null\) or coalesce\(r\.damage_status in \('asked', 'disputed'\), false\)\)`;/.test(s)) no("el cierre se fija una vez, con la renta tomada y sin nada abierto");
  if (!orden(l, "const x = await fijarCierre(rid);", "if (!x) return;", "pasarela.cobrar(") || (s.match(/pasarela\.cobrar\(/g) ?? []).length !== 1) no("el depósito se captura solo después de fijar el cierre");
  // (4)
  const b = fn("barrerRentas"), i = b.indexOf("negocio_se_fue(r.business_id)"), v = i < 0 ? "" : b.slice(Math.max(0, i - 900), i + 1100);
  if (!/const HORAS_TARDE = 24,/.test(s) || !v.includes("select coalesce(r.late_asked_at < now() - make_interval(hours => $2::int), false) as vencio") || !v.includes("[x.rid, HORAS_TARDE]") || !v.includes("if (!v.vencio && !v.frena) return null;")) no("callar acepta solo pasadas las 24 horas de su aviso");
  if (!v.includes("(r.late_asked_at is null or negocio_se_fue(r.business_id) or not persona_recibe(r.user_id) or u.status not in ('active', 'muted')") || !/from disputes d join payments p [^`]*d\.status in \('needs_response', 'under_review'\)\)\) as frena/.test(v) || !v.includes('v.frena ? "disputed" : "accepted"')) no("el silencio no cobra si el aviso no salió, el negocio se fue, la cuenta se cierra o hay una disputa del banco");
  const p = fn("pedirTarde"); if (!/if \([^\n]*avisar\([^\n]*"renta_tarde_pide"[\s\S]*late_asked_at = now\(\)/.test(p) && !orden(p, '"renta_tarde_pide"', "late_asked_at = now()")) no("las 24 horas empiezan cuando el aviso salió");
  // (5)
  const d = fn("resolverDano");
  if (!orden(d, "await esSuPersona(db(), adminId, x.uid)", "await tomarRenta(c, x);") || (d.match(/const mal = hasta\$\(/g) ?? []).length !== 4 || !/cents <= max \? null : no\(/.test(d)) no("el equipo decide de $0 a lo pedido, y nunca su propia renta");
  // (6)
  const w = fn("rentaVolvi");
  if (!orden(w, "await tomarFotoNueva(c, d.foto, userId)", "const y = await tomarRenta(c, x);", 'if (y.dicho) return "ya";', "said_on = $2::date") || !/said_at is null`, \[x\.rid, y\.hoy, d\.foto, millas\]\)/.test(w)) no("«Ya la devolví»: con una foto suya y sin usar, una vez, y con la fecha del servidor");
}
