// 24 dic · Guardián razonesDeCita (Seguridad · S-87; dinero: CE, nace con su «al revés»). Por qué se canceló una cita y qué se le debe a quien pagó, en una sola lista (apps/web/lib/cita-razones.ts).
//   (1) Toda razón que escribe el motor de citas está en la lista, con su llave.   (2) Quien cancela devolviendo lo anota (deberDevolucion) DENTRO de esa transacción, después de cancelar y antes del dinero.
//   (3) Se anota una vez por cita, solo si hay depósito de por medio, y nunca lo que se perdió.   (4) El barrido lee de lo anotado, sin límite de días, y se cierra con lo que pasó de verdad.
//   (5) Otra devolución de ese cobro en camino no es un fallo: se dice «en camino» y se espera.   (6) Los planes y la Ayuda leen la misma lista, y la garantía (la base) conoce las que la devuelven.
// Al revés: pruebas/alreves/alrevesRazonesDeCita.cjs. De verdad: pruebas/e2e/llegada-devuelve.cjs.
export const NOMBRE = "razonesDeCita";
const L = "apps/web/lib/", RZ = `${L}cita-razones.ts`, S = `${L}citas-salidas.ts`, F = `${L}citas-flujo.ts`, N = `${L}citas-negocio.ts`, NA = `${L}citas-no-atendida.ts`, P = `${L}planes.ts`, A = `${L}ayuda-cita.ts`;
/* Cancelan sin que haya nada cobrado: solo se suelta lo retenido, y eso lo termina el barrido de cobros. */
const SIN_COBRO = ["alt_no", "alt_vencida", "seg_vencida"];
export function razonesDeCita({ existsSync, falla, sinComent, archivos, readFileSync }) {
  for (const f of [RZ, S, F, N, NA, P, A]) if (!existsSync(f)) return falla(NOMBRE, f, 0, "falta una pieza de las razones de una cita");
  const mal = (f, m) => falla(NOMBRE, f, 0, m), u = (t) => t.replace(/\s+/g, " ");
  const t = Object.fromEntries([RZ, S, F, N, NA, P, A].map((f) => [f, sinComent(f)]));
  const fn = (f, n) => { const i = t[f].search(new RegExp(`(?:export )?async function ${n}\\(`)); return i < 0 ? "" : u(t[f].slice(i, t[f].indexOf("\n}", i))); };
  const orden = (x, ...p) => { let i = -1; for (const y of p) { i = x.indexOf(y, i + 1); if (i < 0) return false; } return true; };
  // (1)
  const filas = [...t[RZ].matchAll(/^ {2}(\w+):\s+\{ vuelve: (true|"si_no_perdio"), llave: "(cx-|cbx-|ayr-)", repone: (true|false), garantia: (true|false), cuenta: ("negocio"|"cliente"|null)[^}]*\}/gm)], R = new Map(filas.map((x) => [x[1], x]));
  if (R.size < 9 || R.get("tarde")?.[2] !== '"si_no_perdio"' || R.get("negocio")?.[3] !== "cbx-" || R.get("no_atendio")?.[3] !== "ayr-") mal(RZ, "la lista de razones no se lee, o «tarde» devuelve lo que se perdió");
  for (const [c, si] of [["REPONEN_SQL", (x) => x[4] === "true"], ["SIN_AYUDA_SQL", (x) => /sinAyuda: true/.test(x[0])]]) {
    const dice = [...(new RegExp(`${c} = "\\(([^"]*)\\)"`).exec(t[RZ])?.[1] ?? "").matchAll(/'(\w+)'/g)].map((x) => x[1]).sort().join(), debe = filas.filter(si).map((x) => x[1]).sort().join();
    if (dice !== debe) mal(RZ, `${c} no dice lo mismo que la lista de razones`);
  }
  for (const f of [S, F, N, NA]) for (const m of t[f].matchAll(/cancel_reason = '(\w+)', ?(?:details|updated_at)/g)) if (!R.has(m[1]) && !SIN_COBRO.includes(m[1])) mal(f, `la razón «${m[1]}» no está en cita-razones.ts: nadie sabría si devuelve ni con qué llave`);
  if (!t[F].includes('const razon: Razon = nadie ? "no_llego"')) mal(F, "la razón de la cancelación del cliente sale de la lista (Razon)");
  // (2)
  const cl = fn(F, "citaCliente"), ne = fn(N, "cancelarCitaNegocio"), na = fn(NA, "cancelarNoAtendida");
  if (!orden(cl, "set status = 'cancelled', cancelled_by = 'user'", "await deberDevolucion(c, { opId: o.id, razon, perdio: pierde });", "despues = async () => {", "await devolverTodo(o, {", "await cerrarDebidas(o.id);")) mal(F, "lo que se debe se anota en la misma transacción que cancela el cliente");
  if (!orden(ne, "cancel_reason = 'negocio'", 'await deberDevolucion(c, { opId: o.id, razon: "negocio" });', "if (!r.ok) return r;", "await devolverTodo(o, {", "await cerrarDebidas(o.id);")) mal(N, "lo que se debe se anota en la misma transacción que cancela el negocio");
  if (!orden(na, "cancel_reason = 'no_atendio'", "if (!u.rowCount) return false;", '.deberDevolucion(c, { opId, razon: "no_atendio" });')) mal(NA, "lo que se debe se anota en la misma transacción que cancela por «No me atendieron»");
  // (3)
  const de = fn(S, "deberDevolucion");
  if (!orden(de, "if (!seDebe(x.razon, x.perdio === true)) return;", "insert into refund_dues", "p.status = 'held' or (p.status in ('captured', 'partially_refunded') and p.amount_cents > coalesce(p.refunded_cents, 0))", "on conflict (operation_id) do nothing", "RAZON[x.razon].llave")) mal(S, "deberDevolucion: una por cita, con la llave de su razón, solo con depósito de por medio y nunca lo que se perdió");
  if (!/seDebe = \(razon: Razon, perdio: boolean\) => RAZON\[razon\]\.vuelve === true \|\| \(RAZON\[razon\]\.vuelve === "si_no_perdio" && !perdio\);/.test(t[RZ])) mal(RZ, "tarde: se debe solo si no se perdió");
  // (4)
  const re = fn(S, "repararCanceladas"), ce = fn(S, "cerrarDebidas");
  if (!orden(re, "from refund_dues d", "d.done_at is null", "order by d.created_at") || /scheduled_at|interval '\d+ days'/.test(re)) mal(S, "el barrido devuelve lo que está anotado, sin límite de días");
  if (!orden(re, "await reparar(a, x)", "await cerrarDebidas(")) mal(S, "el barrido cierra lo que ya no se debe");
  if (!/\(r\.status = 'done' or r\.manual_at is not null\) or p\.status = 'refunded' then 'hecha' when p\.status = 'released' then 'soltada' when r\.status = 'failed' then 'fallida'/.test(ce) || !ce.includes("d.done_at is null and z.q is not null")) mal(S, "una deuda se cierra solo con lo que pasó de verdad en el cobro");
  // (5)
  const dt = fn(S, "devolverTodo"), ot = fn(S, "otraEnCamino");
  if (!orden(dt, "await otraEnCamino(o, x.idem);", "if (otra) return otra;", "await devolverAlCancelar(o, x)") || !ot.includes("r.status = 'pending' and r.manual_at is null and r.idem_key <> $2") || !ot.includes('e: "en_camino"')) mal(S, "con otra devolución de ese cobro en camino se dice «en camino» y se espera, sin alertar");
  // (6)
  if (t[P].split("cancel_reason in ${REPONEN_SQL}").length !== 3 || /cancel_reason in \('/.test(t[P])) mal(P, "qué visita de plan se repone sale de cita-razones");
  if (!t[A].includes("coalesce(o.cancel_reason, '') not in ${SIN_AYUDA_SQL}")) mal(A, "la que ya devolvió todo por no darse no se amplía en la Ayuda (cita-razones)");
  const ult = archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x) && existsSync(x) && /create or replace function garantia_perdida\(/.test(readFileSync(x, "utf8"))).sort().at(-1), g = ult ? readFileSync(ult, "utf8") : "";
  const lista = /o\.cancel_reason in \(([^)]*)\)/.exec(g.slice(g.indexOf("function garantia_perdida(")))?.[1] ?? "";
  for (const [k, x] of R) if (x[5] === "true" && k !== "negocio" && !lista.includes(`'${k}'`)) mal(ult ?? RZ, `garantia_perdida no conoce «${k}»: la visita de garantía que no se dio no se podría volver a reservar`); // negocio: por quién la canceló
}
