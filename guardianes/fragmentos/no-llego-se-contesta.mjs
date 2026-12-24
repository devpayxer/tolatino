// 24 dic · Guardián noLlegoSeContesta (S-104; dinero: CE, nace con su «al revés»). Que marquen «No llegó» no le da el depósito al negocio: la persona tiene su tiempo para contestar.
//   (1) «No llegó» abre la espera en la misma transacción y su aviso no dice que el depósito ya es del negocio. (2) Detenido = corre la espera, o su reclamo está abierto o en revisión.
//   (3) Si el negocio calla, no pasa al equipo: se cierra a favor de la persona y lo que se debe queda escrito en esa transacción; el barrido lo corre. (4) Si dice que no, pasa al equipo solo.
//   (5) Nadie propone ni acepta a medias. (6) Deshacerlo no vale si la persona ya contestó.   Al revés: pruebas/alreves/alrevesNoLlegoSeContesta.cjs. De verdad: pruebas/e2e/cita-si-fui.cjs.
export const NOMBRE = "noLlegoSeContesta";
const L = "apps/web/lib/", F = L + "citas-flujo.ts", E = L + "ayuda-etapa.ts", A = L + "ayuda-cita.ts", N = L + "cita-no-llego.ts", Y = L + "ayuda.ts", B = L + "barrido.ts";
export function noLlegoSeContesta({ falla, sinComent }) {
  const s = Object.fromEntries([F, E, A, N, Y, B].map((x) => [x, sinComent(x)])), no = (f, m) => falla(NOMBRE, f, 0, m);
  const tramo = (t, a, b) => { const i = t.indexOf(a); if (i < 0) return ""; const j = t.indexOf(b, i + a.length); return t.slice(i, j < 0 ? undefined : j); };
  const nl = tramo(s[F], 'if (paso === "nollego") {', 'if (o.detail !== "live") return ya;');
  if (!/if \(!pro\) \{\s*const hasta = await abrirEspera\(c, o\.id, o\.detail\);/.test(nl)) no(F, "«No llegó» no abre el tiempo para contestar «Sí fui»");
  if (!nl.includes('avisarCliente(numero, bellDom(o.det) ? "cita_nadie" : "cita_noshow", { dinero: dineroEspera(hasta, queda) })') || nl.includes("QUEDA_BI")) no(F, "el aviso de «No llegó» da el depósito por perdido antes de que pueda contestar");
  if (!/export const DETENIDO_SQL = .*SIFUI_HASTA\} > now\(\) and not \$\{RECLAMO\(""\)\}\) or \$\{RECLAMO\(" and hs\.status in \('open', 'escalated'\)"\)/.test(s[E])) no(E, "el depósito deja de estar detenido con el reclamo sin resolver");
  if (!/export const PUEDE_SIFUI = .*SIFUI_HASTA\} > now\(\) and not \$\{RECLAMO\(""\)\}/.test(s[E])) no(E, "«Sí fui» vale fuera de su tiempo o más de una vez");
  if (!/export const DESHACE_SQL = .*cita_nollego_deshacer_min.* and not \$\{RECLAMO\(""\)\}/.test(s[E]) || !tramo(s[N], "export async function deshacerNoLlego", "\n}\n").includes("and ${DESHACE_SQL}`")) no(N, "se deshace «No llegó» cuando la persona ya contestó o pasó el tiempo");
  if (!tramo(s[Y], "export async function escalarVencidas", "\n}\n").includes("and reason <> 'sifui'")) no(Y, "un «Sí fui» que el negocio no contestó pasa al equipo en vez de devolverse");
  const b = tramo(s[N], "export async function barrerSiFui", "\n}\n"), t = tramo(b, "const si = await tx(", "\n    });"), i = t.indexOf("and status = 'open' and reason = 'sifui'"), k = t.indexOf("await seDebe(c, { opId: x.op, idem: llave,");
  if (i < 0 || k < i) no(N, "si el negocio calla, lo que se debe no queda escrito en la transacción que cierra el reclamo");
  if (!s[B].includes('(await import("./cita-no-llego")).barrerSiFui()')) no(B, "nadie corre barrerSiFui");
  const r = tramo(s[A], "export async function responderAyudaCita", "\nexport ");
  if (!r.includes('if (siFui && dec === "alt") return no(') || !r.includes('if (siFui && dec === "ok" && maxi > 0 && pedido != null && pedido !== maxi) return no(')) no(A, "el negocio propone o acepta a medias un «Sí fui»");
  if (!/if \(siFui && dec === "no" && maxi > 0\) \{\s*await c\.query\(`update help_requests set status = 'escalated'/.test(r)) no(A, "el negocio dice que no y el depósito queda sin que nadie lo decida");
}
