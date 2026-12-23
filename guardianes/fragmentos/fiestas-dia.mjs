// 23 dic (Fiestas · FI-1a, P2; decisión GO) · Guardián fiestasDia: el día de la fiesta decide si el depósito vuelve o se queda (dinero) y mira dónde está un teléfono (datos personales).
//   (1) cada paso toma el candado de la fiesta, bloquea la fila y vuelve a mirar antes de decidir; qué se puede lo dice solo puedeEl;
//   (2) con una llegada que se sostiene no se devuelve solo, y «el cliente no estaba» nunca cierra en el acto;
//   (3) la coordenada solo se compara: no se guarda, ni se escribe en el historial, ni sale en un registro;
//   (4) el teléfono del cliente sale solo por «Llamar», con el paso abierto;
//   (6) el equipo decide el caso con el candado de la fiesta antes que la fila de la cola, con la fiesta decidida y la auditoría en la misma transacción;
//   (5) «Terminó» pregunta puedeTerminar con la fila bloqueada, y el cierre solo deja fuera lo que tiene algo abierto.
// Al revés: pruebas/alreves/alrevesFiestasDia.cjs. Prueba: pruebas/e2e/fi1a-dia.cjs.
const G = "fiestasDia";
export const NOMBRE = G;
const C = "apps/web/app/admin/acciones-colas.ts";
const D = "apps/web/lib/fiestas-dia.ts", R = "apps/web/lib/fiestas-reservas.ts";
const u = (t) => t.replace(/\s+/g, " ");
const tramo = (t, a, b) => { const i = t.indexOf(a); if (i < 0) return ""; const j = t.indexOf(b, i + a.length); return t.slice(i, j < 0 ? undefined : j); };

export function fiestasDia({ existsSync, falla, sinComent }) {
  for (const f of [C, D, R]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del día de la fiesta");
  const t = u(sinComent(D)), r = u(sinComent(R)), con = tramo(t, "async function conFiesta<", "type Actor");
  const candado = con.indexOf("pg_advisory_xact_lock(hashtext('fiesta:'"), fila = con.indexOf("await leer(true)"), decide = con.indexOf("return f(c, (await leer(true))!)");
  if (candado < 0 || fila < candado || decide < fila || !con.includes('" for update of o"')) falla(G, D, 0, "un paso del día decide sin el candado de la fiesta y la fila bloqueada");
  for (const [fn, sig, que] of [["yaLlegue", "contestarTarde", "llegue"], ["contestarTarde", "llamarCliente", "contestar"], ["llamarCliente", "clienteNoEstaba", "llamar"], ["clienteNoEstaba", "diaCliente", "noEstaba"], ["cancelarNoLlego", "devolver", "cancelar"]]) {
    const x = tramo(t, `async function ${fn}(`, `${sig}(`);
    if (!x.includes("conFiesta(") || !x.includes(`if (!puedeEl(x).${que}) return CAMBIO;`)) falla(G, D, 0, `${fn} no pregunta puedeEl con la fila bloqueada`);
  }
  const cli = tramo(t, "export async function diaCliente(", "const soltarDia");
  for (const p of ["if (!P.noHaLlegado) return CAMBIO;", "if (!P.yaLlego) return CAMBIO;", 'if (que === "siestaba" ? !P.siEstaba : !P.revisar) return CAMBIO;']) if (!cli.includes(p)) falla(G, D, 0, "diaCliente no pregunta puedeEl con la fila bloqueada");
  if (!t.includes("(noVa || (pasoElRato && !llegada))")) falla(G, D, 0, "con una llegada que se sostiene la fiesta se devuelve sola: eso lo decide el equipo");
  const noEst = tramo(t, "export async function clienteNoEstaba(", "export type QueDia");
  if (/update operations|devolver\(|devolverTodo\(/.test(noEst) || !noEst.includes('x.llego === "sin_medir"')) falla(G, D, 0, "«El cliente no estaba» cierra en el acto, o corre su plazo sin saber que el negocio estuvo ahí");
  const llegue = tramo(t, "export async function yaLlegue(", "export async function contestarTarde(");
  if (/console\.|JSON\.stringify\(p/.test(llegue) || (llegue.match(/p\.(lat|lng)/g) ?? []).length !== 2 || !llegue.includes("set arrived_at = now(), arrived_where = $2,")) falla(G, D, 0, "la coordenada del teléfono sale de la comparación: solo se guarda cerca, lejos o sin medir");
  if ((t.match(/select phone/g) ?? []).length !== 1 || !tramo(t, "export async function llamarCliente(", "export async function clienteNoEstaba(").includes("select phone")) falla(G, D, 0, "el teléfono del cliente sale por otro lado que «Llamar»");
  const fin = tramo(r, "export async function terminarFiesta(", "export async function"), pregunta = fin.indexOf("if (!(await puedeTerminar(c, o.id))) return no("), cierra = fin.indexOf("await marcarTerminada(c, o.id);");
  if (!fin.includes("pg_advisory_xact_lock(hashtext('fiesta:'") || pregunta < 0 || cierra < pregunta) falla(G, R, 0, "«Terminó» cierra sin preguntar puedeTerminar con el candado puesto");
  if (!tramo(r, "const fin = (await db().query", "for (const v of fin)").includes("d.case_at is null and (d.late_at is not null or d.noshow_at is not null)")) falla(G, R, 0, "el cierre solo se lleva una fiesta con algo abierto de ese día");
  const sop = tramo(u(sinComent(C)), "export async function decidirSop(", "export async function"), can = sop.indexOf("await fiestaDia.candadoCaso(c, id)"), cola = sop.indexOf("for update of q"), dec = sop.indexOf("await fiestaDia.decidirCaso(c, q.op, cents, s.id)"), aud = sop.indexOf("fiesta: f.cancelada.num"), sale = sop.indexOf("return { rf: null, estado: null, fiesta: f }");
  if (can < 0 || cola < can || dec < cola || aud < dec || sale < aud) falla(G, C, 0, "el equipo decide el caso de una fiesta sin su candado, sin decidir la fiesta o sin auditoría");
}
