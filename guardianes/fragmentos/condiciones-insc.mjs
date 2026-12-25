// 23 dic (Niños y Deporte · ND-2 y ND-8) · Guardián condicionesInsc.
//   (1) Dinero: el contrato, lo que cuesta salirse y la cuota de inscripción de una membresía se dicen antes de enviar, el servidor los compara con lo que la persona vio
//       (condicionesVistas, ejecutada aquí) antes de retener, se copian en la solicitud y los ven la persona y el negocio;
//   (2) Datos de menores: la escuela del niño solo se pide y solo se guarda en los programas de después de la escuela (pideEscuela, ejecutada aquí).
// Al revés: pruebas/alreves/alrevesCondicionesInsc.cjs. Prueba: pruebas/e2e/insc-condiciones.cjs.
import { createRequire } from "node:module";
const G = "condicionesInsc";
export const NOMBRE = G;
const L = "apps/web/lib/", DC = `${L}deporte-comun.ts`, NC = `${L}ninos-comun.ts`, IN = `${L}inscripciones.ts`, A = "apps/web/app/", PG = `${A}(app)/n/[id]/inscribirme/Inscribirme.tsx`, ES = `${A}(app)/insc/[num]/InscEstado.tsx`, PA = `${A}panel/Inscripciones.tsx`;
const u = (t) => t.replace(/\s+/g, " ");

export function condicionesInsc({ readFileSync, existsSync, falla, sinComent }) {
  for (const f of [DC, NC, IN, PG, ES, PA]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de las condiciones de una inscripción");
  let D, N;
  try {
    const ts = createRequire(new URL("../../apps/web/package.json", import.meta.url))("typescript");
    const carga = (f, req) => { const m = { exports: {} }; new Function("module", "exports", "require", ts.transpileModule(readFileSync(f, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(m, m.exports, req); return m.exports; };
    const T = carga(`${L}tipo-negocio-comun.ts`, () => ({})), pide = (n) => (n.endsWith("tipo-negocio-comun") ? T : {});
    D = carga(DC, pide); N = carga(NC, pide);
  } catch (e) { return falla(G, DC, 0, `no pude ejecutar la regla: ${String(e?.message ?? e).slice(0, 160)}`); }
  const hoy = { contrato: 6, salir: 5000, inscripcion: 3000 };
  for (const [v, vale, que] of [[hoy, true, "lo mismo"], [{ ...hoy, inscripcion: 4500 }, true, "la cuota bajó"], [{ ...hoy, inscripcion: 0 }, false, "la cuota subió"], [{ ...hoy, salir: 0 }, false, "salirse cuesta más"], [{ ...hoy, contrato: 0 }, false, "ahora hay contrato"],
    [undefined, false, "la pantalla no lo mandó"], [{ contrato: 6, salir: 5000 }, false, "falta la cuota"], [{ ...hoy, inscripcion: "3000" }, false, "la cuota no es un número"]]) {
    let r; try { r = D.condicionesVistas(v, hoy); } catch { r = "error"; }
    if (vale ? r !== null : !(r?.es?.includes("$30") && r?.en?.includes("$30"))) falla(G, DC, 0, `condicionesVistas: «${que}» ${vale ? "debía valer" : "debía parar y decir lo nuevo"}`);
  }
  for (const k of ["guard", "casa", "ninera", "camp", "clase", "terapia", "familia", null]) if (N.pideEscuela(k)) falla(G, NC, 0, `la escuela del niño no hace falta en «${k}»: ni se pide ni se guarda`);
  if (!N.pideEscuela("after")) falla(G, NC, 0, "un programa de después de la escuela sí pide la escuela: lo recogen ahí");
  const t = u(sinComent(IN)), i = t.indexOf("export async function inscribirme("), ins = t.slice(i, t.indexOf(" export ", i + 10)), pone = (s, f, trozo, msg) => { if (!s.includes(trozo)) falla(G, f, 0, msg); };
  const c = ins.indexOf('const cond = x.rubro === "dep" && s.k === "mes" ? condicionesVistas(f.cond, x) : null; if (cond) { await c.query("rollback");'), r = ins.indexOf("pasarela.retener(");
  if (c < 0 || r < 0 || c > r) falla(G, IN, 0, "inscribirme no compara las condiciones que la persona vio antes de retener o guardar");
  pone(ins, IN, "{ signup_cents: x.inscripcion }", "la cuota de inscripción no se copia en la solicitud");
  pone(ins, IN, "guardarNino(c, op, pideEscuela(x.kn) ? f.nino : { ...(f.nino as object), escuela: null })", "el servidor guarda la escuela del niño donde no hace falta");
  const p = u(sinComent(PG));
  pone(p, PG, "cond: { contrato: b.contrato, salir: b.salir, inscripcion: b.inscripcion }", "la pantalla no manda las condiciones que enseñó");
  pone(p, PG, "cuotaEntradaTexto(b.inscripcion, es)", "«Revisa y envía» no dice la cuota de inscripción");
  pone(p, PG, "{b.escuela && <label", "la pantalla pide la escuela en todo programa");
  pone(u(sinComent(ES)), ES, "cuotaEntradaTexto(x.inscripcion, es)", "la persona no ve la cuota de inscripción en su solicitud");
  pone(u(sinComent(PA)), PA, "cuotaEntradaTexto(x.inscripcion, es)", "el negocio no ve la cuota de inscripción que se aceptó");
}
