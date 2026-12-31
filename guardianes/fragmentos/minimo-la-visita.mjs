// 23 dic (decisión IP; dinero) · Guardián minimoLaVisita: en Auto y Hogar se paga lo mayor entre la visita (o el diagnóstico) y lo aprobado, y lo ya aprobado se queda como se aprobó.
//   (1) las dos cuentas del descuento, la de la base (cita_descuento, la última versión) y la de la app (lib/cuenta-cita.ts), se calculan aquí con una tabla de casos y dan lo mismo;
//   (2) cita_total_final y dineroDe las usan, y nadie más resta la visita por su cuenta;
//   (3) la marca nace en la regla de antes y solo la pone decidirEstimado, al aprobar, si la pantalla dijo la regla de hoy;
//   (4) la pantalla dice lo mínimo antes de aprobar;
//   (5) 24 dic · «gratis si lo arreglan» (la visita con esa opción y el diagnóstico en $0 con su «si no») no lleva mínimo, y solo eso: se copia en la cita al reservar, y la ficha dice lo que se cobra;
//   (6) 24 dic · la analítica cuenta lo mínimo en lo aprobado y en lo cobrado, con el mismo descuento de la base.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesVisitaMinimo.cjs. Contra la base y la pantalla de verdad: pruebas/e2e/visita-minimo.cjs.
const G = "minimoLaVisita";
const PL = "apps/web/app/(app)/cita/[num]/limpio/Estimado.tsx"; // la misma pantalla con cliente.limpio
export const NOMBRE = G;
const T = "apps/web/lib/cuenta-cita.ts", E = "apps/web/lib/estimados.ts", P = "apps/web/app/(app)/cita/[num]/EstimadoCliente.tsx", M = "packages/db/migrations/0733_minimo_la_visita.sql";
const X = "apps/web/lib/oficios-texto.ts", V = "apps/web/lib/visitas.ts", AN = "apps/web/lib/admin-analitica.ts";
const LEEN = [E, "apps/web/lib/disputas.ts", "apps/web/lib/resenas.ts"]; // los que leen credit_cents: el recibo de la disputa y la reseña usan el mismo descuento
const RESTAN = /^apps\/web\/(?:app\/\(app\)\/cita\/|app\/panel\/(?:Citas|Estimado)\.tsx|lib\/(?:estimados|disputas|resenas|cita-[a-z]+|citas[a-z-]*|ayuda-[a-z]+)\.ts)/; // donde vive la cuenta de una cita
// visita, líneas, aprobó, regla de hoy → descuento
const CASOS = [
  [8900, 3180, true, true, 3180], [8900, 3180, true, false, 8900], [8900, 8900, true, true, 8900], [8900, 8899, true, true, 8899], [8900, 20000, true, true, 8900], [8900, 20000, true, false, 8900],
  [8900, 0, true, true, 0], [8900, 0, true, false, 8900], [8900, 5000, false, true, 0], [8900, 5000, false, false, 0], [0, 5000, true, true, 0], [0, 5000, true, false, 0], [17800, 10600, true, true, 10600], [1, 1, true, true, 1],
];

export function minimoLaVisita({ existsSync, falla, sinComent, archivos, readFileSync }) {
  for (const f of [T, E, P, M, X, V, AN]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la visita como mínimo");
  const u = (s) => s.replace(/\s+/g, " "), t = u(sinComent(T)), e = u(sinComent(E)), p = u(sinComent(P));
  const sql = (f) => u(readFileSync(f, "utf8").replace(/--[^\n]*/g, ""));
  const migs = archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x) && existsSync(x)).sort();
  const ultima = (re) => { const f = migs.filter((x) => re.test(readFileSync(x, "utf8"))).at(-1) ?? M; return [f, sql(f)]; };
  // (1)
  const [fd, qd] = ultima(/create or replace function cita_descuento\(/);
  const cs = /function cita_descuento\(p_visita integer, p_lineas bigint, p_aprobo boolean, p_minimo boolean\)[^$]*\$\$ select \((case .*? end)\)::integer \$\$/.exec(qd)?.[1];
  const ct = /function descuentoVisita\(visita: number, lineas: number, aprobo: boolean, minimo: boolean\): number \{ return ([^;]+); \}/.exec(t)?.[1];
  const hacer = (args, x) => { try { return new Function(...args, `return ${x}`); } catch { return null; } };
  const js = cs && !/[;`"']/.test(cs) ? hacer(["p_visita", "p_lineas", "p_aprobo", "p_minimo"], cs.replace(/^case when /, "(").replace(/ end$/, ")").replace(/ when /g, " : ").replace(/ then /g, " ? ").replace(/ else /g, " : ").replace(/\bnot /g, "!").replace(/\bleast\(/g, "Math.min(").replace(/\bgreatest\(/g, "Math.max(")) : null;
  const ts = ct ? hacer(["visita", "lineas", "aprobo", "minimo"], ct) : null;
  if (!js) falla(G, fd, 0, "no se pudo leer la cuenta de cita_descuento"); if (!ts) falla(G, T, 0, "no se pudo leer la cuenta de descuentoVisita");
  const corre = (f, c) => { try { return f(...c); } catch { return NaN; } };
  for (const [v, l, a, m, d] of CASOS) {
    if (js && corre(js, [v, l, a, m]) !== d) { falla(G, fd, 0, `cita_descuento(${v}, ${l}, ${a}, ${m}) no da ${d}: la base y la app cobrarían distinto`); break; }
    if (ts && corre(ts, [v, l, a, m]) !== d) { falla(G, T, 0, `descuentoVisita(${v}, ${l}, ${a}, ${m}) no da ${d}: la base y la app cobrarían distinto`); break; }
  }
  if (!/return x\.base - descuentoVisita\(x\.credit, x\.lineas, x\.aprobo, x\.minimo\) \+ x\.lineas; \}/.test(t)) falla(G, T, 0, "totalCita: lo reservado, menos el descuento, más las líneas");
  // (2)
  const [ft, qt] = ultima(/create or replace function cita_total_final\(/);
  if (!/coalesce\(e\.base_cents, o\.subtotal_cents\) - cita_descuento\(coalesce\(e\.credit_cents, 0\), l\.fin, l\.aprobo, coalesce\(e\.visit_min, false\)\) \+ l\.fin,/.test(qt)) falla(G, ft, 0, "cita_total_final descuenta con cita_descuento y con la regla con que se aprobó");
  if (!/const credito = descuentoVisita\(r\.credit, finLineas, aprobo, r\.minimo\), apCredito = descuentoVisita\(r\.credit, aprobado, aprobo, r\.minimo\), apTotal = r\.base - apCredito \+ aprobado; const final = Math\.max\(piso, r\.base - credito \+ finLineas\);/.test(e)
    || !/objetivo = Math\.max\(0, apTotal - dep - mostrador\)/.test(e)) falla(G, E, 0, "dineroDe: lo que se retiene y lo que se cobra salen del mismo descuento");
  if (!/\{ base: e\.base, credit: e\.credit, minimo: e\.minimo \}/.test(e)) falla(G, E, 0, "dineroDe usa la regla con que se aprobó, no la de hoy");
  for (const f of archivos.filter((x) => /^apps\/web\/(app|lib)\/.*\.(tsx?|mjs)$/.test(x) && existsSync(x))) {
    const s = sinComent(f);
    if (/\bcredit_cents\b/.test(s) && /\b(?:from|join|into|update) estimates\b/.test(s) && !LEEN.includes(f)) falla(G, f, 0, "la visita que se descuenta la lee solo la cuenta de la cita");
    if (RESTAN.test(f) && /[-−]\s*\(?\$?\{?(?:\w+[!?]?\.)+credit\b(?!_)/.test(s)) falla(G, f, 0, "nadie resta la visita por su cuenta: descuentoVisita o totalCita");
    // 24 dic · El silencio (lib/estimado-silencio.ts) contesta lo mismo que «No hacer arreglos»: la escribe una vez y con la misma regla.
    const calla = f === "apps/web/lib/estimado-silencio.ts" && (s.match(/\bvisit_min\s*=/g) ?? []).length === 1 && s.includes("visit_min = $2 where id = $1::bigint and status = 'sent'`, [id, !siNoCita(o)]");
    if (f !== E && !calla && /\bvisit_min\s*=/.test(s)) falla(G, f, 0, "la regla nueva la pone solo decidirEstimado");
  }
  // (3)
  if (!migs.some((f) => /add column if not exists visit_min boolean not null default false/.test(sql(f))) || migs.some((f) => /set visit_min|visit_min\s*=\s*true|visit_min set default true/.test(sql(f)))) falla(G, M, 0, "la marca nace en la regla de antes y ninguna migración la pone");
  const i = e.indexOf("export async function decidirEstimado("), de = i < 0 ? "" : e.slice(i, e.indexOf("export async function pedirExtra(", i));
  if ((e.match(/visit_min\s*=/g) ?? []).length !== 1 || !/update estimates set status = 'answered', answered_at = now\(\), visit_min = \$2 where id = \$1::bigint`, \[e\.id, minimo\]\);/.test(de)) falla(G, E, 0, "la regla nueva se pone una vez, en el momento de aprobar");
  const v = de.indexOf("const minimo = !siNoCita(o); if (vioMinimo !== minimo && descuentoVisita(e.credit, apr, sel.length > 0, true) !== descuentoVisita(e.credit, apr, sel.length > 0, false))"), g = de.indexOf("update estimate_lines set decision");
  if (v < 0 || g < 0 || v > g) falla(G, E, 0, "si la pantalla no dijo la regla de hoy y el total cambia, no se guarda nada");
  // (4)
  if (!/est\.credit > 0 && <div data-screen-label="Cita · mínimo la visita"/.test(p) || (p.match(/estimadoDecidir\(c\.numero, sel, pm, est\.minimo, \{ v: est\.v, \.\.\.\(conTarjeta \? \{ retiene: selHold \} : \{\}\), \.\.\.vioT\(selT\) \}\)/g) ?? []).length !== 2 /* la pantalla nueva y la de siempre */) falla(G, P, 0, "lo mínimo se dice antes de aprobar, y la pantalla manda qué regla dijo");
  if (!sinComent(PL).includes('{est.credit > 0 && <p data-screen-label="Cita · mínimo la visita" className="ci-nota">{T.minimoT}</p>}') || !/textos=\{\{[^}]*\bminimoT\b/.test(p)) falla(G, PL, 0, "lo mínimo se dice antes de aprobar también en la pantalla nueva");
  // (5)
  const x = u(sinComent(X)), v5 = u(sinComent(V));
  const sn = /siNoDe = \([^)]*\{[^}]*\}, visita: number\): number => (s\.gratis \?.*?);/.exec(x)?.[1], fn = sn && hacer(["s", "visita"], sn);
  const SI = [[{ k: "visita", a: { free: true } }, 9900, 9900], [{ k: "visita", a: { cred: true } }, 9900, 0], [{ k: "visita", a: { free: true }, gratis: true }, 0, 0], [{ k: "diag", a: { alt: 9500 } }, 0, 9500], [{ k: "diag", a: { alt: 9500 } }, 8900, 0], [{ k: "diag", a: null }, 0, 0], [{ k: "fijo", a: { free: true, alt: 9500 } }, 0, 0]];
  if (!fn || SI.some(([s, c, d]) => corre(fn, [s, c]) !== d)) falla(G, X, 0, "siNoDe: solo la visita con «gratis si lo arreglan» y el diagnóstico en $0 con su «si no»");
  if (!/function siNoCita\(o: Op\): number \{ const k = o\.det\?\.k \?\? o\.k \?\? "fijo", v = Number\(o\.det\?\.siNo\); if \(!seDescuenta\(k\)\) return 0; if \(o\.det\?\.siNo != null\) return Number\.isInteger\(v\) && v > 0 \? v : 0; return k === "visita" && o\.free \? Math\.max\(0, o\.sub - extrasDe\(o\)\) : 0; \}/.test(e)
    || !/minimo: e\.st === "sent" \? !siNo : e\.minimo,/.test(e)) falla(G, E, 0, "sin mínimo solo si la cita se reservó como «gratis si lo arreglan»; ya aprobada, con la regla con que se aprobó");
  if (!/siHoy = siNoDe\(s, visita\), siNo = f\.vistoSiNo == null && s\.k === "diag" \? 0 : siHoy;/.test(v5) || !/if \(f\.vistoSiNo != null && f\.vistoSiNo !== siHoy\) \{ await c\.query\("rollback"\); return no\(/.test(v5) || !/\.\.\.\(seDescuenta\(s\.k\) \? \{ siNo \} : \{\}\)/.test(v5)) falla(G, V, 0, "la cita guarda, al reservar, la opción que la persona vio");
  if (!/mínimo, el diagnóstico/.test(x) || !/se descuenta si lo arreglan · mínimo, la visita/.test(x)) falla(G, X, 0, "la ficha dice que lo mínimo es la visita o el diagnóstico");
  // (6)
  const an = u(sinComent(AN)), [fa, qa] = ultima(/create or replace view citas_visita_aparte as/);
  if (!an.includes("x.ap + coalesce(v.aprobado, 0)") || !an.includes("x.fin + coalesce(v.cobrado, 0)") || !an.includes("left join citas_visita_aparte v on v.operation_id = x.id")) falla(G, AN, 0, "aprobado y cobrado cuentan lo mínimo, con citas_visita_aparte");
  if (!/e\.credit_cents - cita_descuento\(e\.credit_cents, l\.ap, true, e\.visit_min\) as aprobado, e\.credit_cents - cita_descuento\(e\.credit_cents, l\.fin, true, e\.visit_min\) as cobrado from estimates e /.test(qa) || !/where e\.status = 'answered' and l\.aprobo and not exists \(select 1 from estimates m where m\.operation_id = e\.operation_id and m\.status = 'answered' and m\.version > e\.version\)/.test(qa)) falla(G, fa, 0, "citas_visita_aparte: la visita menos cita_descuento, con la regla con que se aprobó");
}
