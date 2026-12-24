// 24 dic · Guardián reclamoFrenaLosPasos (S-85; dinero: CE, nace con su «al revés»). Con «No me atendieron» sin contestar, ningún paso del negocio mueve la cita ni cambia lo que se le dijo al cliente.
//   (1) Una sola pregunta (lib/ayuda-etapa › frenoPorReclamo): abierto o en revisión. (2) citaPaso la hace antes de cualquier paso de una cita confirmada, y citaCambio antes de mover la hora.
//   (2b) Tampoco manda un estimado, ni pide «Algo más», ni cambia la hora de «listo».
//   (3) «Sí se atendió» le llega al cliente con su plazo.   Al revés: pruebas/alreves/alrevesReclamoFrenaLosPasos.cjs. De verdad: pruebas/e2e/ayuda-media-cita.cjs (7).
export const NOMBRE = "reclamoFrenaLosPasos";
const F = "apps/web/lib/citas-flujo.ts", E = "apps/web/lib/ayuda-etapa.ts", A = "apps/web/lib/ayuda-cita.ts", N = "apps/web/lib/citas-negocio.ts", ES = "apps/web/lib/estimados.ts";
const FRENO = (p) => `const freno = await frenoPorReclamo(c, o.id, ${p}); if (freno) return { ok: false, msg: freno };`;
export function reclamoFrenaLosPasos({ falla, sinComent }) {
  const f = sinComent(F), fn = (n) => { const i = f.indexOf(`export async function ${n}(`); return i < 0 ? "" : f.slice(i).split(/\n}\n/)[0]; };
  if (!sinComent(E).includes("where operation_id = $1::bigint and reason = 'noatendio' and status in ('open', 'escalated')")) falla(NOMBRE, E, 0, "el freno no mira el reclamo abierto y el que está en revisión");
  const p = fn("citaPaso"), i = p.indexOf(FRENO("paso")), conf = p.indexOf('if (o.status !== "confirmed") return ya;'), primero = p.search(/if \(\["recibido", "camino"/), belleza = p.indexOf('if (paso === "llego")');
  if (i < 0) falla(NOMBRE, F, 0, "citaPaso mueve la cita sin mirar si el cliente reclamó que no lo atendieron");
  else if (conf < 0 || i < conf || primero < 0 || i > primero || belleza < 0 || i > belleza) falla(NOMBRE, F, 0, "el freno va antes de todos los pasos de una cita confirmada, no dentro de uno");
  const c = fn("citaCambio"), j = c.indexOf(FRENO('"cambio"')), m = c.indexOf("moverHora(");
  if (j < 0 || m < 0 || j > m) falla(NOMBRE, F, 0, "citaCambio mueve la hora con el reclamo abierto");
  const es = sinComent(ES), cu = (t, x) => { const i = t.indexOf(`export async function ${x}(`); return i < 0 ? "" : t.slice(i).split(/\n}\n/)[0]; };
  for (const [t, a, x, paso, antes] of [[es, ES, "mandarEstimado", "estimado", "update estimates set"], [es, ES, "pedirExtra", "extra", "update operations set"], [f, F, "citaEta", "eta", "update operations set"]]) {
    const b = cu(t, x), v = b.indexOf(FRENO(`"${paso}"`)), w = b.indexOf(antes);
    if (v < 0 || w < 0 || v > w) falla(NOMBRE, a, 0, `${x} sigue adelante con el reclamo abierto`);
  }
  const n = sinComent(N), k = n.indexOf("export async function pasarCita("), q = k < 0 ? "" : n.slice(k).split(/\n}\n/)[0], y = q.indexOf(FRENO('"pasar"')), z = q.indexOf("aQuien(");
  if (y < 0 || z < 0 || y > z) falla(NOMBRE, N, 0, "pasarCita cambia a quien atiende con el reclamo abierto");
  // 24 dic · Tampoco se propone, se acepta ni se cambia la hora por ningún lado: el negocio, el cliente en su cita, y al reservar encima de ella.
  for (const [ruta, nombre, freno, mueve, dice] of [[N, "proponerHora", FRENO('"cambio"'), "abrirPropuesta(", "el negocio propone otra hora"], [F, "citaCliente", FRENO('"cliente"'), "moverHora(", "el cliente acepta la otra hora"],
    ["apps/web/lib/visitas-cambio.ts", "", 'const freno = await frenoPorReclamo(c, o.id, "cliente"); if (freno) return await mal(', "moverHora(c", "el cliente cambia la hora"], ["apps/web/lib/citas.ts", "", 'const freno = cam ? await frenoPorReclamo(c, cam.id, "cliente") : null; if (freno) {', "moverHora(c", "el cliente cambia la cita al reservar"]]) {
    const s = sinComent(ruta), d = nombre ? s.indexOf(`export async function ${nombre}(`) : 0, t = d < 0 ? "" : s.slice(d), a = t.indexOf(freno), b = t.indexOf(mueve);
    if (a < 0 || b < 0 || a > b) falla(NOMBRE, ruta, 0, `${dice} con el reclamo abierto`);
  }
  if (!sinComent(A).includes('if (noAtendio && dec === "no") await (await import("./citas-no-atendida")).avisarSiAtendio(numero);')) falla(NOMBRE, A, 0, "«sí se atendió» no le llega al cliente con su plazo");
}
