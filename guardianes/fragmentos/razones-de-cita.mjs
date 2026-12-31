// 24 dic · Guardián razonesDeCita (Seguridad · S-87; dinero: CE, nace con su «al revés»). Por qué se canceló una cita y qué se le debe a quien pagó, en una sola lista (apps/web/lib/cita-razones.ts).
//   (1) Toda razón que escribe el motor de citas está en la lista, con su llave.   (2) Quien cancela devolviendo lo anota (deberDevolucion) DENTRO de esa transacción, después de cancelar y antes del dinero.
//   (3) Se anota por la única puerta (lib/devolucion-sola.ts), con la llave de su razón, y nunca lo que se perdió.   (4) Nadie más devuelve ni suelta por esas cancelaciones: ni otra tabla, ni otro camino.
//   (5) El aviso dice lo que pasó y después se marca dicho.   (6) Los planes y la Ayuda leen la misma lista, y la garantía (la base) conoce las que la devuelven.
// Al revés: pruebas/alreves/alrevesRazonesDeCita.cjs. De verdad: pruebas/e2e/llegada-devuelve.cjs.
export const NOMBRE = "razonesDeCita";
const L = "apps/web/lib/", RZ = `${L}cita-razones.ts`, S = `${L}citas-salidas.ts`, F = `${L}citas-flujo.ts`, N = `${L}citas-negocio.ts`, NA = `${L}citas-no-atendida.ts`, D = `${L}devolucion-sola.ts`, P = `${L}planes.ts`, A = `${L}ayuda-cita.ts`, U = `${L}urgencia-otra.ts`, CB = `${L}cobros.ts`; // cobros › deberResto (S-95): lo que falta de UN cobro que hoy no puede salir
/* Cancelan sin que haya nada cobrado: solo se suelta lo retenido, y eso lo termina el barrido de cobros. */
const SIN_COBRO = ["alt_no", "alt_vencida", "seg_vencida"];
export function razonesDeCita({ existsSync, falla, sinComent, archivos, readFileSync }) {
  for (const f of [RZ, S, F, N, NA, D, P, A, U]) if (!existsSync(f)) return falla(NOMBRE, f, 0, "falta una pieza de las razones de una cita");
  const mal = (f, m) => falla(NOMBRE, f, 0, m), u = (t) => t.replace(/\s+/g, " ");
  const t = Object.fromEntries([RZ, S, F, N, NA, D, P, A, U].map((f) => [f, sinComent(f)]));
  const fn = (f, n) => { const i = t[f].search(new RegExp(`(?:export )?async function ${n}\\(`)); return i < 0 ? "" : u(t[f].slice(i, t[f].indexOf("\n}", i))); };
  const orden = (x, ...p) => { let i = -1; for (const y of p) { i = x.indexOf(y, i + 1); if (i < 0) return false; } return true; };
  // (1)
  const filas = [...t[RZ].matchAll(/^ {2}"?(\w+)"?:\s+\{ vuelve: (true|"si_no_perdio"), llave: "(cx-|cbx-|ayr-)", repone: (true|false), garantia: (true|false), cuenta: ("negocio"|"cliente"|null)[^}]*\}/gm)], R = new Map(filas.map((x) => [x[1], x]));
  if (R.size < 9 || R.get("tarde")?.[2] !== '"si_no_perdio"' || R.get("negocio")?.[3] !== "cbx-" || R.get("no_atendio")?.[3] !== "ayr-" || R.get("nadie_vino")?.[3] !== "cx-" || R.get("nadie_vino")?.[2] !== "true") mal(RZ, "la lista de razones no se lee, o «tarde» devuelve lo que se perdió");
  for (const [c, si] of [["REPONEN_SQL", (x) => x[4] === "true"], ["SIN_AYUDA_SQL", (x) => /sinAyuda: true/.test(x[0])]]) {
    const dice = [...(new RegExp(`${c} = "\\(([^"]*)\\)"`).exec(t[RZ])?.[1] ?? "").matchAll(/'(\w+)'/g)].map((x) => x[1]).sort().join(), debe = filas.filter(si).map((x) => x[1]).sort().join();
    if (dice !== debe) mal(RZ, `${c} no dice lo mismo que la lista de razones`);
  }
  for (const f of [S, F, N, NA]) for (const m of t[f].matchAll(/cancel_reason = '(\w+)', ?(?:details|updated_at)/g)) if (!R.has(m[1]) && !SIN_COBRO.includes(m[1])) mal(f, `la razón «${m[1]}» no está en cita-razones.ts: nadie sabría si devuelve ni con qué llave`);
  // 31 dic · La que elige entre dos (sin empezar o en «Llegó»): cada una de las dos está en la lista.
  for (const f of [S, F, N, NA]) for (const m of t[f].matchAll(/cancel_reason = case when [^`]*? then '(\w+)' else '(\w+)' end, ?(?:details|updated_at)/g)) for (const k of [m[1], m[2]]) if (!R.has(k) && !SIN_COBRO.includes(k)) mal(f, `la razón «${k}» no está en cita-razones.ts: nadie sabría si devuelve ni con qué llave`);
  if (!t[F].includes('const razon: Razon = nadie ? "no_llego"')) mal(F, "la razón de la cancelación del cliente sale de la lista (Razon)");
  // (2)
  const cl = fn(F, "citaCliente"), ne = fn(N, "cancelarCitaNegocio"), na = fn(NA, "cancelarNoAtendida");
  if (!orden(cl, "set status = 'cancelled', cancelled_by = 'user'", "const deuda = await deberDevolucion(c, { opId: o.id, razon, perdio: pierde, actorId: userId });", "despues = async () => {", "const L = deuda ? await saldar(deuda) : [];")) mal(F, "lo que se debe se anota en la misma transacción que cancela el cliente");
  if (!orden(ne, "cancel_reason = 'negocio'", 'deuda = await deberDevolucion(c, { opId: o.id, razon: "negocio", actorId });', "if (!r.ok) return r;", "await saldar(deuda!)")) mal(N, "lo que se debe se anota en la misma transacción que cancela el negocio");
  if (!orden(na, "cancel_reason = case when ${LLEGO_SIN_MAS} then 'nadie_vino' else 'no_atendio' end", "returning o.cancel_reason as razon", "if (!u.rowCount) return null;", "const { razon, plan } = u.rows[0]!", '.deberDevolucion(c, { opId, razon, actorId: q.actorId });')) mal(NA, "lo que se debe se anota en la misma transacción que cancela por «No me atendieron»");
  const ur = fn(U, "urgenciaCliente");
  if (!orden(ur, 'const razon: Razon = cx ? "a_tiempo" : "no_llego";', "set status = 'cancelled', cancelled_by = 'user'", "deuda = await deberDevolucion(c, { opId: o.id, razon, perdio: false, actorId: userId });", "D = deuda ? await saldar(deuda) : [];", "await avisarSuDinero(deuda, D)")) mal(U, "lo que se debe de una urgencia que se cancela se anota en la misma transacción y sale por la puerta común");
  // (3)
  const de = fn(S, "deberDevolucion");
  if (!orden(de, "if (!vuelveTodo(x.razon, x.perdio === true)) return null;", "const idem = llaveCita(x.razon, o.num, o.hid);", "await seDebe(c, { opId: x.opId, idem,", 'x.razon === "negocio" ? "business" : "policy"', "return idem;")) mal(S, "deberDevolucion: por la puerta común (seDebe), con la llave de su razón y nunca lo que se perdió");
  if (!/vuelveTodo = \(razon: Razon, perdio: boolean\) => RAZON\[razon\]\.vuelve === true \|\| \(RAZON\[razon\]\.vuelve === "si_no_perdio" && !perdio\);/.test(t[RZ])) mal(RZ, "tarde: se debe solo si no se perdió");
  if (!t[RZ].includes('(RAZON[razon].llave === "ayr-" && ayuda ? `ayr-${ayuda}` : `${RAZON[razon].llave}${numero}`)')) mal(RZ, "la llave de lo que se debe sale de la lista de razones");
  // (4)
  for (const f of [S, F, N, NA, U]) if (/\b(?:devolverAlCancelar|devolverPago|devolverOperacion|anotarDevolucion\w*|ejecutarDevolucionPago)\(/.test(t[f])) mal(f, "una cita que se cancela devuelve por un segundo camino: solo lib/devolucion-sola.ts (seDebe y saldar)");
  for (const f of archivos.filter((x) => /^(apps\/web|packages|services)\/.*\.(tsx?|mjs|js)$/.test(x) && x !== D && x !== S && existsSync(x))) if (/insert into refund_dues\b/.test(f === CB ? sinComent(f).replace(/export async function deberResto\([\s\S]*?\n\}/, "") : sinComent(f))) mal(f, "lo que se debe se escribe solo por lib/devolucion-sola.ts");
  if ((t[S].match(/insert into refund_dues\b/g) ?? []).length !== 1 || !fn(S, "anotarDeAntes").includes("insert into refund_dues")) mal(S, "solo anotarDeAntes (lo que canceló la app anterior) escribe la deuda aparte");
  const tablas = archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x) && existsSync(x) && /create table (?:if not exists )?refund_dues\b/.test(readFileSync(x, "utf8")));
  if (tablas.length !== 1) mal(tablas.at(-1) ?? S, "refund_dues se crea en una sola migración: hay una sola lista de lo que se debe");
  // (5)
  const nv = fn(NA, "devolverNoAtendida");
  if (!orden(cl, "const L = deuda ? await saldar(deuda) : [];", "await avisarSuDinero(deuda, L)", '"biz_cita_nollego", { dinero: soloCobros(dineroNegocio(L)) }', "await dicho(deuda)", '"biz_cita_cx"', "await dicho(deuda)")) mal(F, "el aviso de la cancelación dice lo que pasó con el dinero y después se marca dicho");
  if (!orden(ne, "await saldar(deuda!)", '"cita_biz_cx"', "await dicho(deuda!)")) mal(N, "el aviso de la cancelación del negocio dice lo que pasó con el dinero y después se marca dicho");
  if (!orden(nv, "o.cancel_reason in ('no_atendio', 'nadie_vino')", 'llaveCita(o.razon, o.num, o.hid)', "await saldar(deuda)", '"cita_nadie_vino" : "cita_noatendio"', '"biz_cita_nadie_vino" : "biz_cita_noatendio"', "await dicho(deuda)")) mal(NA, "los avisos de «No me atendieron» dicen lo que pasó con el dinero y después se marca dicho");
  // (6)
  if (t[P].split("cancel_reason in ${REPONEN_SQL}").length !== 4 || /cancel_reason in \('(?!ya_no_disponible'|plan_pausa', 'plan_sin_cuenta')/.test(t[P])) mal(P, "qué visita de plan se repone sale de cita-razones");
  if (!t[A].includes("coalesce(o.cancel_reason, '') not in ${SIN_AYUDA_SQL}")) mal(A, "la que ya devolvió todo por no darse no se amplía en la Ayuda (cita-razones)");
  const ult = archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x) && existsSync(x) && /create or replace function garantia_perdida\(/.test(readFileSync(x, "utf8"))).sort().at(-1), g = ult ? readFileSync(ult, "utf8") : "";
  const lista = /o\.cancel_reason in \(([^)]*)\)/.exec(g.slice(g.indexOf("function garantia_perdida(")))?.[1] ?? "";
  for (const [k, x] of R) if (x[5] === "true" && k !== "negocio" && !lista.includes(`'${k}'`)) mal(ult ?? RZ, `garantia_perdida no conoce «${k}»: la visita de garantía que no se dio no se podría volver a reservar`); // negocio: por quién la canceló
}
