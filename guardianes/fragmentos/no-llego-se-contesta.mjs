// 24 dic · Guardián noLlegoSeContesta (S-104; dinero: CE, nace con su «al revés»). Que marquen «No llegó» no le da el depósito al negocio: la persona tiene su tiempo para contestar.
//   (1) «No llegó» abre la espera en la misma transacción y su aviso no dice que el depósito ya es del negocio. (2) Detenido = corre la espera, o su reclamo está abierto o en revisión.
//   (3) Si el negocio calla, no pasa al equipo: se cierra a favor de la persona y lo que se debe queda escrito en esa transacción; el barrido lo corre. (4) Si dice que no, pasa al equipo solo.
//   (5) Nadie propone ni acepta a medias. (6) Deshacerlo no vale si la persona ya contestó, y borra también lo de «No pude entrar».
//   (7) «No había nadie» (a domicilio) abre la misma espera; solo la visita de un plan no, que no tiene depósito y reclama por su plan. (8) Lo de «No pude entrar» (details.ausencia) lo decide el equipo: barrerSiFui no lo toca.
//   (9) AUT-90 · En el panel nadie marca «No llegó» ni «No había nadie» al primer toque: pasa por la pregunta (confirmaNoLlego) o por el formulario de «No pude entrar».
//   (10) AUT-19 · «No llegó» en Auto es solo del taller (a domicilio y en urgencias manda «No había nadie»), y en ninguna categoría vale si ya la tiene el equipo (nadie contestó, o el negocio dijo «No se hizo»), ni el panel lo ofrece.
//   Al revés: pruebas/alreves/alrevesNoLlegoSeContesta.cjs. De verdad: pruebas/e2e/cita-si-fui.cjs y taller-no-llego.cjs.
export const NOMBRE = "noLlegoSeContesta";
const L = "apps/web/lib/", F = L + "citas-flujo.ts", E = L + "ayuda-etapa.ts", A = L + "ayuda-cita.ts", N = L + "cita-no-llego.ts", Y = L + "ayuda.ts", B = L + "barrido.ts", P = "apps/web/app/panel/Citas.tsx";
export function noLlegoSeContesta({ falla, sinComent, codigo }) {
  const s = Object.fromEntries([F, E, A, N, Y, B].map((x) => [x, sinComent(x)])), no = (f, m) => falla(NOMBRE, f, 0, m);
  const tramo = (t, a, b) => { const i = t.indexOf(a); if (i < 0) return ""; const j = t.indexOf(b, i + a.length); return t.slice(i, j < 0 ? undefined : j); };
  const nl = tramo(s[F], 'if (paso === "nollego") {', 'if (o.detail !== "live") return ya;');
  if (!/if \(!pro\) \{\s*const hasta = await abrirEspera\(c, o\.id, o\.detail\);/.test(nl)) no(F, "«No llegó» no abre el tiempo para contestar «Sí fui»");
  if (!nl.includes('const v = { dinero: dineroEspera(hasta, queda, bellDom(o.det) ? "casa" : "local") }; await avisarCliente(numero, bellDom(o.det) ? "cita_nadie" : "cita_noshow", v)') || nl.includes("QUEDA_BI")) no(F, "el aviso de «No llegó» da el depósito por perdido antes de que pueda contestar");
  const na = tramo(s[F], 'const espera = llegadaPuede(o, "nadie");', 'if (paso === "llego") {');
  if (!/if \(P && rep\) \{ despues = [^\n]*avisarReposicion\(numero, rep, "nadie"\); \}; return \{ ok: true \}; \}[^\n]*\n\s*(?:\/\/[^\n]*\n\s*)*const hasta = await abrirEspera\(c, o\.id, o\.detail\);/.test(na) || !/const P = typeof o\.det\?\.plan === "string" \? await import\("\.\/planes"\) : null, rep = P \? await P\.reponerVisita\(c, o\.id, "nadie"\) : null;/.test(na)) no(F, "«No había nadie» no abre el tiempo para contestar «Sí estuve»");
  if (!na.includes('"cita_noentro", E.avisoNoEntro(aus, dineroEspera(hasta, queda, vuelve ? "vuelve" : "ausente"))') || !na.includes('const v = { dinero: dineroEspera(hasta, queda, "casa") }; await avisarCliente(numero, autoDom ? "cita_nadie_auto" : "cita_nadie", v)') || /QUEDA_BI|se queda/.test(na)) no(F, "el aviso de «No había nadie» da el depósito por perdido antes de que pueda contestar");
  if (!/export const DETENIDO_SQL = .*SIFUI_HASTA\} > now\(\) and not \$\{RECLAMO\(""\)\}\) or \$\{RECLAMO\(" and hs\.status in \('open', 'escalated'\)"\)/.test(s[E])) no(E, "el depósito deja de estar detenido con el reclamo sin resolver");
  if (!/export const PUEDE_SIFUI = .*SIFUI_HASTA\} > now\(\) and not \$\{RECLAMO\(""\)\}/.test(s[E])) no(E, "«Sí fui» vale fuera de su tiempo o más de una vez");
  if (!/export const DESHACE_SQL = .*cita_nollego_deshacer_min.* and not \$\{RECLAMO\(""\)\}/.test(s[E]) || !tramo(s[N], "export async function deshacerNoLlego", "\n}\n").includes("and ${DESHACE_SQL}`")) no(N, "se deshace «No llegó» cuando la persona ya contestó o pasó el tiempo");
  if (!tramo(s[Y], "export async function escalarVencidas", "\n}\n").includes("and reason <> 'sifui'")) no(Y, "un «Sí fui» que el negocio no contestó pasa al equipo en vez de devolverse");
  const b = tramo(s[N], "export async function barrerSiFui", "\n}\n"), t = tramo(b, "const si = await tx(", "\n    });"), i = t.indexOf("and status = 'open' and reason = 'sifui'"), k = t.indexOf("await seDebe(c, { opId: x.op, idem: llave,");
  if (i < 0 || k < i) no(N, "si el negocio calla, lo que se debe no queda escrito en la transacción que cierra el reclamo");
  if (!s[B].includes('(await import("./cita-no-llego")).barrerSiFui()')) no(B, "nadie corre barrerSiFui");
  if (!tramo(s[N], "export async function deshacerNoLlego", "\n}\n").includes("details = o.details - 'nl' - 'ausencia'")) no(N, "al deshacerlo queda lo de «No pude entrar» en la cita");
  if (!b.includes("h.reason = 'sifui' and not o.details ? 'ausencia' and")) no(N, "lo que decide el equipo («No pude entrar») se cierra solo por el silencio del negocio");
  // (9) Se quitan los tres caminos buenos, palabra por palabra; si queda «nadie» o «nollego» en algún sitio que marca, es un toque sin pregunta.
  const p = sinComent(P), conf = tramo(p, "function confirmaNoLlego(", "\n}\n"), form = tramo(p, "function noPudeEntrar(", "\n}\n"), M = /["'`](?:nadie|nollego)["'`]/;
  if (!conf.includes("if (c.ui.nlNum !== x.numero) return null;") || !conf.includes('onClick: () => { c.setUi({ nlNum: "" }); marcar(); } }') || (conf.match(/\bmarcar\b/g) ?? []).length !== 2) no(P, "la pregunta de «No llegó» marca sin que la confirmen");
  if (!/off: c\.pending \|\| !nad\.puede, onClick: \(\) => c\.run\(\(\) => citaResponder\(c\.d\.id, x\.numero, "nadie", null, null, \{ motivo: d\.m \|\| null, nota: d\.t, foto: d\.foto \}\)/.test(form) || !form.includes("if (!d.on) return [")) no(P, "«No pude entrar» se marca sin su formulario");
  const resto = p.replace(/^type Paso = .*$/m, "").replace(form, form.replace('citaResponder(c.d.id, x.numero, "nadie", null, null, {', "")).replace(/confirmaNoLlego\(c, x, \(\) => paso\(c, who, "(?:nadie|nollego)"\)\)/g, "").replace(/confirmaNoLlego\(c, x, \(\) => c\.run\(\(\) => citaResponder\(id, x\.numero, "nollego", null\),/g, "");
  if (M.test(resto)) no(P, "el panel marca «No llegó» o «No había nadie» al primer toque, sin la pregunta");
  if (!p.includes('noHubo = nad?.puede && !nad.ausente ? confirmaNoLlego(c, x, () => paso(c, who, "nadie")) : null;') || !/if \(noHubo\) return \{ blocks: \[\.\.\.out, \.\.\.noHubo,/.test(p)) no(P, "con la pregunta de «No había nadie» abierta se ven los otros pasos de la cita");
  for (const f of codigo.filter((x) => /^apps\/web\/app\/.+\.tsx?$/.test(x) && x !== P && x !== "apps/web/app/panel/acciones-citas.ts")) if (/\bcitaResponder\b/.test(sinComent(f))) no(f, "una cita se marca desde fuera de panel/Citas.tsx, donde vive la pregunta");
  if (!s[F].includes('const noTrajo = paso === "nollego" && rubro === "auto" && !aDom(o.det) && !o.det?.emer;') || !s[F].includes('if ((rubro === "auto" || rubro === "hogar") && !noTrajo) return no(')) no(F, "«No llegó» en Auto o Hogar se marca fuera del taller");
  const eq = s[F].indexOf('if ((paso === "nollego" || paso === "nadie") && enManosDelEquipo(o.det, o.detail)) return no('); if (eq < 0 || eq > s[F].indexOf('if (["recibido", "camino", "llegue"')) no(F, "con la cita en manos del equipo, el negocio marca «No llegó» y se queda el depósito");
  if (!sinComent(L + "citas-salidas.ts").includes('return !!s?.eq && ["", "road"].includes(paso ?? "") && ["", "road"].includes(s.ep ?? "");')) no(L + "citas-salidas.ts", "enManosDelEquipo ya no mira si el equipo tiene la cita");
  if (!p.includes("noTrajo = enTaller(x) && !Q.si && !Q.no && !Q.equipo,") || !p.includes("niega = Q.equipo ? null :") || !p.includes("&& !abre && !Q?.equipo && enTaller(x),")) no(P, "con la cita en manos del equipo, el panel ofrece «No llegó»");
  const r = tramo(s[A], "export async function responderAyudaCita", "\nexport ");
  if (!r.includes('if (siFui && dec === "alt") return no(') || !r.includes('if (siFui && dec === "ok" && maxi > 0 && pedido != null && pedido !== maxi) return no(')) no(A, "el negocio propone o acepta a medias un «Sí fui»");
  if (!/if \(siFui && dec === "no" && maxi > 0\) \{\s*await c\.query\(`update help_requests set status = 'escalated'/.test(r)) no(A, "el negocio dice que no y el depósito queda sin que nadie lo decida");
}
