// 23 dic (Niños y Deporte) · Guardián puertaInsc: lo que la ficha dice que no se pide por la app, el servidor tampoco lo recibe.
//   (1) la regla es UNA (lib/puerta-insc-comun.ts) y se ejecuta aquí con su tabla de casos: niñera nunca, cuidado solo con licencia vigente y con cupos por edad,
//       temporada de una liga hasta su fecha límite incluida, y nada de eso toca a los demás;
//   (2) el motor la pregunta en cada paso que mete a alguien, con el cliente de su transacción y antes de retener la tarjeta;
//   (3) la ficha, la herramienta y la página de inscribirse salen de la misma regla;
//   (4) la edad o el grado del niño se comparan con el cupo o con lo que el lugar atiende (lib/ninos-edad.ts), antes de retener.
// Al revés: pruebas/alreves/alrevesPuertaInsc.cjs. Prueba: pruebas/e2e/ninos-puerta.cjs.
import { createRequire } from "node:module";
const G = "puertaInsc";
export const NOMBRE = G;
const L = "apps/web/lib/", RC = `${L}puerta-insc-comun.ts`, RS = `${L}puerta-insc.ts`, IN = `${L}inscripciones.ts`, NC = `${L}ninos-comun.ts`, ED = `${L}ninos-edad.ts`, PUB = `${L}inscripciones-publico.ts`,
  FI = "apps/web/app/(app)/n/[id]/Insc.tsx", PG = "apps/web/app/(app)/n/[id]/inscribirme/page.tsx";
const u = (t) => t.replace(/\s+/g, " ");

export function puertaInsc({ readFileSync, existsSync, falla, sinComent }) {
  for (const f of [RC, RS, ED, IN, NC, PUB, FI, PG]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la puerta de inscripciones");
  // (1) La regla, ejecutada.
  let R, N;
  try {
    const ts = createRequire(new URL("../../apps/web/package.json", import.meta.url))("typescript");
    const carga = (f, req) => { const m = { exports: {} }; new Function("module", "exports", "require", ts.transpileModule(readFileSync(f, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(m, m.exports, req); return m.exports; };
    const T = carga(`${L}tipo-negocio-comun.ts`, () => ({}));
    const pide = (n) => (n.endsWith("tipo-negocio-comun") ? T : n.endsWith("ninos-comun") ? N : n.endsWith("deporte-comun") ? carga(`${L}deporte-comun.ts`, pide) : {});
    N = carga(NC, pide); R = carga(RC, pide);
  } catch (e) { return falla(G, RC, 0, `no pude ejecutar la regla: ${String(e?.message ?? e).slice(0, 160)}`); }
  const n = (kn, o = {}) => ({ rubro: "ninos", kn, licencia: true, kd: null, hasta: null, hoy: "2026-12-23", bandas: 3, ...o }), d = (kd, hasta) => ({ rubro: "dep", kn: null, licencia: false, kd, hasta, hoy: "2026-12-23", bandas: 0 });
  const casos = [
    [n("ninera"), "hora", true, "contacto"], [n("guard", { licencia: false }), "semana", false, "licencia"], [n("casa", { licencia: false }), "clase", true, "licencia"], [n("guard"), "semana", false, null],
    [n("guard", { bandas: 0 }), "semana", false, "edades"], [n("casa", { bandas: 0 }), "mes", false, "edades"], [n("guard", { bandas: 0 }), "mes", true, null], [n("camp", { licencia: false, bandas: 0 }), "curso", true, null],
    [d("liga", "2026-12-22"), "curso", true, "fecha"], [d("cancha", "2026-12-22"), "curso", true, "fecha"], [d("liga", "2026-12-23"), "curso", true, null], [d("liga", null), "curso", true, null], [d("liga", "2026-12-22"), "hora", true, null], [d("gym", "2026-12-22"), "curso", true, null],
    [{ ...n("guard", { licencia: false }), rubro: "edu", kn: null }, "curso", true, null],
  ];
  for (const [x, k, g, esp] of casos) { let r; try { r = R.cierreInsc(x, k, g); } catch { r = { cual: "error" }; } if ((r?.cual ?? null) !== esp || (r && !(r.msg?.es && r.msg?.en))) falla(G, RC, 0, `la regla no da lo que toca: ${x.kn ?? x.kd ?? x.rubro} · ${k} debía ser «${esp ?? "abierto"}» y da «${r?.cual ?? "abierto"}»`); }
  for (const [e, g, b, esp] of [[2, null, [2, 2], true], [3, null, [2, 2], false], [null, "8", [2, 2], false], [null, "8", [2, 5], false], [null, "Pre-K", [4, 5], true], [null, "K", [6, 13], true], [2, null, [6, 13], false], [null, "1", [6, 13], true], [0, null, [0, 1], true]])
    if (N.cabeEnEdades({ edad: e, grado: g }, b) !== esp) falla(G, NC, 0, `la edad del niño no se compara bien: ${e ?? `grado ${g}`} en ${b.join("–")} debía ${esp ? "caber" : "no caber"}`);
  // (2) El motor: en cada función, con su cliente, y en las que retienen, antes de retener.
  const t = u(sinComent(IN)), fn = (x) => { const i = t.indexOf(`export async function ${x}(`); if (i < 0) return ""; const j = t.indexOf(" export ", i + 10); return t.slice(i, j < 0 ? undefined : j); };
  for (const [f, veces] of [["inscribirme", 1], ["anotarmeEspera", 1], ["ofrecerCupo", 1], ["responderInsc", 1], ["inscCliente", 1]]) {
    const c = fn(f), p = c.match(/const cierre = [^;]*await puertaInsc\([^;]*, c\)[^;]*; if \(cierre\)/g) ?? [];
    if (p.length < veces) falla(G, IN, 0, `${f} no pregunta puertaInsc dentro de su transacción: recibe lo que la ficha dice cerrado`);
  }
  const ins = fn("inscribirme"), ret = ins.indexOf("pasarela.retener("), pu = ins.indexOf("await puertaInsc("), ed = ins.indexOf("await edadNoCabe(c, ");
  if (ret < 0 || pu < 0 || pu > ret) falla(G, IN, 0, "inscribirme pregunta puertaInsc después de retener la tarjeta (o nunca)");
  if (ed < 0 || ed > ret) falla(G, IN, 0, "inscribirme no compara la edad o el grado del niño con el cupo antes de retener (edadNoCabe)");
  if (!fn("bookingInsc").includes("await puertaInsc(")) falla(G, IN, 0, "bookingInsc no dice si el servicio está cerrado: la página deja llenar una solicitud que no entra");
  // (3) Lo que se ve sale de la misma regla.
  if (!u(sinComent(`${L}ninos.ts`)).includes('recibe: !cierreInsc({ rubro: "ninos", kn: kind, licencia: lic.estado === "valid"')) falla(G, `${L}ninos.ts`, 0, "la herramienta de Niños decide «recibe» por su cuenta, no con cierreInsc");
  if (!u(sinComent(PUB)).includes("cerrado: puerta ? cierreInsc(puerta, x.k,")) falla(G, PUB, 0, "la ficha no recibe si cada servicio está cerrado");
  const fi = u(sinComent(FI));
  if (!fi.includes("enApp = ip.booking && !s.cerrado") || !fi.includes("(s.cerrado ? null :") || !fi.includes("s.grupos.length > 0 && !s.cerrado &&")) falla(G, FI, 0, "la ficha ofrece inscribirse o enseña cupos en un servicio cerrado");
  if (!u(sinComent(PG)).includes("if (b.cerrado) redirect(")) falla(G, PG, 0, "la página de inscribirse se abre para un servicio cerrado");
  if (!/l\.status = 'valid' and licencia_vale\(l\.id\) and coalesce\(coalesce\(l\.expires_on, l\.next_review\) >= hoy_en_ciudad\(b\.city_id\), true\)\) as lic/.test(sinComent(RS))) falla(G, RS, 0, "la puerta no exige la licencia vigente (estado y fecha)");
  const nt = u(sinComent(`${L}ninos.ts`));
  if (!nt.includes("l.status = 'valid' and licencia_vale(l.id) and coalesce(") || !nt.includes('L.vigente ? "valid" : (L.status === "valid" && !L.comprobar) || L.status === "expired" ? "expired" : "review"')) falla(G, `${L}ninos.ts`, 0, "la herramienta enseña vigente una licencia con su fecha pasada");
}
