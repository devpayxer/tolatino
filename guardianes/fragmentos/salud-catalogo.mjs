// 23 dic (Doctores · DO-2, docs/diseno/plan/doctores-do2.md; decisión GL) · Guardián saludCatalogo: las formas de cobro, los seguros y las preguntas de Doctores.
//   (1) pedir una consulta nunca crea depósito, retención ni cobro, sea cual sea la forma;  (2) «Sin costo» sale solo con el seguro que el consultorio marcó en ESE
//   servicio, y el servidor guarda solo de los que acepta;  (3) los idiomas son los que dijo (nada de fábrica);  (4) ningún sugerido de Doctores pregunta por la
//   salud de nadie: solo logística;  (5) la licencia de una persona no pasa por la del negocio, ni al revés;  (6) una aseguradora se lee con su estado, y el Medicaid de otro estado no se da por aceptado;
//   (7) un servicio con edad mínima no se pide para un hijo ni sin confirmarla, y lo decide el servidor.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesSaludCatalogo.cjs. Lo que pasa de verdad: pruebas/e2e/doc-catalogo.cjs.
import { readdirSync } from "node:fs";
const G = "saludCatalogo";
export const NOMBRE = G;
const CI = "apps/web/lib/citas-salud.ts", CO = "apps/web/lib/salud-compat.ts", AS = "apps/web/app/panel/acciones-servicios.ts", PRO = "apps/web/lib/salud-pro.ts", CAT = "packages/db/catalogo/doctores.json",
  PN = "apps/web/lib/permisos-negocio.ts", AC = "apps/web/app/panel/acciones.ts", MIG = "packages/db/migrations", BASE = `${MIG}/1072_salud_idiomas_declarados.sql`;
const DE_SALUD = /embaraz|diab[eé]t|presi[oó]n alta|dolor|duele|s[ií]ntoma|enfermedad|enferm[oa]\b|medicament|medicinas?\b|al[eé]rgi|condici[oó]n|diagn[oó]stic|silla de ruedas|ayunas|compensaci[oó]n|cirug[ií]a|operad|drogas|alcohol|fumas|\bvih\b|marcapasos|pregnan|\bpain\b|symptom|allerg|diagnos|wheelchair|fasting|surger|\bhiv\b/i;

export function saludCatalogo({ codigo, readFileSync, existsSync, falla, sinComent }) {
  for (const f of [CI, CO, AS, PRO, CAT, PN, AC, BASE]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del catálogo de Doctores");
  const ci = sinComent(CI), co = sinComent(CO), as = sinComent(AS), pro = sinComent(PRO);
  // (1)
  if (!/values \(\$1, 'appointment',[\s\S]{0,260}?\$12, \$12, 0, 'local',/.test(ci)) falla(G, CI, 0, "la cita de Doctores nace sin depósito y se paga en el consultorio");
  if (/stripe|held_cents|insert into payments|retener|cobrarAhora/i.test(ci)) falla(G, CI, 0, "pedir una consulta no toca pagos: ni cobro ni retención");
  // (2)
  if (!/export const sinCostoCon = \(it: SvcSalud, c: Clinica, x: SeguroRef \| null\): boolean => !!x && aceptan\(c, x\) && it\.k === "free" && \(it\.seg \?\? \[\]\)\.includes\(x\.kind === "priv" \? x\.insurer \?\? "" : x\.kind\);/.test(co)) falla(G, CO, 0, "«sin costo» mira el seguro que el consultorio marcó en el servicio");
  if (!/if \(sinCostoCon\(it, c, x\)\) return \{ l: E2\("Sin costo"/.test(co) || (co.match(/"Sin costo"/g) ?? []).length !== 1) falla(G, CO, 0, "«Sin costo» sale solo por sinCostoCon");
  if (!/attrs\.seg = \(attrs\.seg \?\? \[\]\)\.filter\(\(s\) => mios\.includes\(s\)\);\s*if \(!attrs\.seg\.length\) return no\(/.test(as)) falla(G, AS, 0, "«gratis con tu seguro» se guarda con seguros que el consultorio acepta, y al menos uno");
  // (3)
  if (!/const langs = Array\.isArray\(tool\?\.langs\)/.test(pro) || /langs: \["es", "en"\]/.test(pro)) falla(G, PRO, 0, "los idiomas salen de lo que dijo el consultorio, sin valor de fábrica");
  if (!/alter column langs set default '\{\}'/.test(readFileSync(BASE, "utf8").replace(/^\s*--.*$/gm, ""))) falla(G, BASE, 0, "health_settings.langs nace vacío");
  for (const f of readdirSync(MIG).filter((x) => x.endsWith(".sql") && x >= "1072")) if (/alter column langs set default '\{\w/i.test(readFileSync(`${MIG}/${f}`, "utf8").replace(/^\s*--.*$/gm, ""))) falla(G, `${MIG}/${f}`, 0, "health_settings.langs no vuelve a tener idiomas de fábrica");
  // (6)
  for (const f of codigo.filter((x) => /^apps\/web\/(?:lib|app)\/.*\.tsx?$/.test(x)))
    for (const q of sinComent(f).split("`")) if (/\b(?:from|join|update)\s+insurers\b/.test(q) && !/\bstate\s*(?:=|<>)|\bstate\b[^`]*\bgroup by\b|select distinct state\b/.test(q)) falla(G, f, 0, "una aseguradora se lee o se cambia con su estado: (state, key)");
  if (!/!deOtroEstado\(c\.st, x\)/.test(co)) falla(G, CO, 0, "el Medicaid o CHIP de otro estado no se da por aceptado");
  // (7)
  if (!/const edadMin = conSeguro \? await edadMinima\(negocio, \[s\.id\], c\) : 0;\s*if \(edadMin && para === "hijo"\) \{ await c\.query\("rollback"\); return no\([^;]*;\s*\}\s*if \(edadMin && f\.mayor !== true\) \{ await c\.query\("rollback"\); return no\(/.test(ci)) falla(G, CI, 0, "la cita exige la edad mínima del servicio: ni para un hijo ni sin confirmarla");
  // (4) · en la lista y en toda migración que cargue sugeridos de Doctores
  let n = 0;
  const mirar = (o) => { if (Array.isArray(o)) o.forEach(mirar); else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) { if (k === "preguntas" && Array.isArray(v)) for (const q of v) { n++; if (DE_SALUD.test(`${q?.es} ${q?.en}`)) falla(G, CAT, 0, `un sugerido pregunta por la salud: ${String(q?.es).slice(0, 80)} (va como aviso, no como respuesta)`); } else mirar(v); } };
  mirar(JSON.parse(readFileSync(CAT, "utf8")));
  if (!n) falla(G, CAT, 0, "no encuentro las preguntas de los sugeridos: revisar este guardián");
  // (5)
  if (!/x\.category_id = \$2 and k\.holder <> 'persona'\) as de_cat/.test(readFileSync(PN, "utf8"))) falla(G, PN, 0, "la licencia de una persona no se carga como del negocio");
  if (!/kc\.category_id = \$4 and k\.holder <> 'negocio'/.test(readFileSync(AC, "utf8"))) falla(G, AC, 0, "la licencia del negocio no se carga a una persona");
}
