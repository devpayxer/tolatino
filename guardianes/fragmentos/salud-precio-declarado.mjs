// 23 dic (Doctores · DO-1, docs/diseno/plan/doctores-do1.md; decisión GL) · Guardián saludPrecioDeclarado: en Doctores la app solo dice lo que el consultorio dijo.
// Los fallos reales: un consultorio que no puso precio enseñaba $85; con Medicaid la ficha decía «$0» y «no pagas la consulta»; y a quien no le aceptaban el
// seguro se le decía después de pedir la cita.
//   (1) el precio de la consulta sin seguro no tiene un valor de reserva en ningún lado (ni en la base, ni en el alta);  (2) nadie escribe «no pagas»
//   ni «$0» en Doctores; «Gratis» sale solo de la marca del consultorio;  (3) el servidor rechaza un seguro que no aceptan si la persona no eligió pagar sin
//   seguro, y no confirma solo una cita con un seguro por revisar, ni deja
//   seguir sin seguro donde no atienden sin seguro;  (4) las citas de Doctores no cuentan para el tope de Free;  (5) lo que dijo al publicar
//   llega a su herramienta;  (6) el recordatorio no dice qué llevar, y «qué traer» sale de una lista cerrada y solo en pantalla, nunca en un aviso;  (7) (KE) lo que sale sin precio dice «Pregunta el precio» y, antes de pedir la cita, que no se cobra
//   nada en la app; la cita guarda la forma y un total de $0, nunca un cobro;  (8) (DO-7) las visitas de un tratamiento nunca dicen otro precio que el del servicio.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesSaludPrecioDeclarado.cjs. Lo que pasa de verdad: pruebas/e2e/doc-precios.cjs.
import { readdirSync } from "node:fs";
const G = "saludPrecioDeclarado";
export const NOMBRE = G;
const PRO = "apps/web/lib/salud-pro.ts", CO = "apps/web/lib/salud-compat.ts", CI = "apps/web/lib/citas-salud.ts", ON = "apps/web/lib/onb/datos.ts", PU = "apps/web/app/(app)/publica/acciones.ts", PL = "apps/web/lib/plan.ts", FL = "apps/web/lib/citas-flujo.ts";
const PANTALLAS = [CO, "apps/web/app/(app)/n/[id]/Salud.tsx", "apps/web/app/(app)/n/[id]/consulta/Consulta.tsx", "apps/web/lib/salud-publico.ts"];
const MIG = "packages/db/migrations", BASE = `${MIG}/1070_salud_precio_declarado.sql`;

export function saludPrecioDeclarado({ readFileSync, existsSync, falla, sinComent }) {
  for (const f of [PRO, CO, CI, ON, PU, PL, FL, BASE, ...PANTALLAS]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del precio de Doctores");
  const linea = (t, i) => t.slice(0, i).split("\n").length;
  // (1)
  for (const f of [PRO, CO, CI, "apps/web/lib/salud-pro-comun.ts", "apps/web/lib/salud-publico.ts", "apps/web/app/panel/acciones-salud-pro.ts", "apps/web/app/panel/SaludPro.tsx"]) {
    const t = sinComent(f);
    for (const m of t.matchAll(/\bcash\b[^;\n]{0,30}?(?:\?\?|\|\|)\s*[1-9]\d*/g)) falla(G, f, linea(t, m.index), "el precio sin seguro no tiene un valor de reserva: si el consultorio no lo dijo, falta (null)");
  }
  const pro = sinComent(PRO), ci = sinComent(CI), co = sinComent(CO);
  if (!/cash: cashValido\(Number\(b\.attrs\?\.cash\) \* 100\)/.test(pro)) falla(G, PRO, 0, "sin herramienta guardada, el precio sale de lo que dijo el consultorio (cashValido) o falta");
  const b = readFileSync(BASE, "utf8");
  if (!/alter column cash_cents drop not null, alter column cash_cents drop default/.test(b)) falla(G, BASE, 0, "health_settings.cash_cents puede faltar y no tiene valor de fábrica");
  for (const f of readdirSync(MIG).filter((x) => x.endsWith(".sql") && x >= "1070")) if (/cash_cents[^;]{0,40}set (?:default|not null)/i.test(readFileSync(`${MIG}/${f}`, "utf8"))) falla(G, `${MIG}/${f}`, 0, "health_settings.cash_cents no vuelve a tener valor de fábrica ni a ser obligatorio");
  const on = sinComent(ON), sal = on.slice(on.indexOf("k: ['TUS SEGUROS'"), on.indexOf("k: 'tele', type: 'yn', t: ['Telemedicina'"));
  if (!/k: 'ins'[^\n]*?def: \[\]/.test(sal) || !/k: 'cash'[^\n]*?def: 0 \}/.test(sal)) falla(G, ON, 0, "al publicar, Doctores no trae seguros marcados ni un precio puesto");
  // (2)
  for (const f of PANTALLAS) {
    const t = sinComent(f);
    for (const m of t.matchAll(/no pagas|you pay nothing|nothing to pay|["'`]\$0\b/gi)) falla(G, f, linea(t, m.index), "Doctores no promete lo que cubre un seguro: ni «no pagas» ni «$0»");
  }
  const ps = co.slice(co.indexOf("export function precioSalud"), co.indexOf("export function queLlevar")), gr = [...ps.matchAll(/E2\("Gratis"/g)].length;
  if (gr !== 1 || !/if \(it\.gratis\) return \{ l: E2\("Gratis", "Free"\)/.test(ps)) falla(G, CO, 0, "«Gratis» sale solo si el consultorio marcó el servicio gratis");
  // (3)
  if (!/if \(!acc && !H\.sin\) \{ await c\.query\("rollback"\)/.test(ci)) falla(G, CI, 0, "el servidor rechaza un seguro que no aceptan donde no atienden sin seguro");
  if (!/if \(pagoSin && f\.pagoSin !== true\) \{ await c\.query\("rollback"\)/.test(ci)) falla(G, CI, 0, "el servidor pide elegir el precio sin seguro cuando no aceptan ese seguro");
  if (!/const auto = x\.pol\.auto && !acc\b/.test(ci)) falla(G, CI, 0, "una cita con un seguro por revisar no se confirma sola");
  const fl = sinComent(FL), i9 = fl.indexOf('if (que === "sinseguro")'), sg = i9 < 0 ? "" : fl.slice(i9, fl.indexOf("return { ok: true }", i9)), pide = sg.search(/select 1 from health_settings where business_id = \$1 and uninsured`, \[o\.biz\]\)\)\.rowCount\) return no\(/), pasa = sg.indexOf("update operations");
  if (pide < 0 || pasa < pide) falla(G, FL, 0, "seguir sin seguro solo se puede donde atienden sin seguro: el servidor lo mira antes de confirmar");
  // (4)
  if (/free_ops_cap|topeFree/.test(ci) || !/citasSinTope = \([^)]*\) => cat === "NEG-SALUD"/.test(sinComent(PL))) falla(G, CI, 0, "las citas de Doctores no tienen tope al mes en Free");
  // (5)
  if (!/if \(d\.cat === "NEG-SALUD"\) await nacerSalud\(c, slug, me\.id,/.test(sinComent(PU))) falla(G, PU, 0, "publicar un consultorio guarda sus seguros y su precio en su herramienta");
  // (7)
  const cons = sinComent("apps/web/app/(app)/n/[id]/consulta/Consulta.tsx"), pg = cons.slice(cons.indexOf("const pago = ("), cons.indexOf("const toggle = "));
  if (!/precioSePregunta = \([^)]*\): boolean => !it\.gratis && !P\.declarado && sinSeguroDe\(it\) == null;/.test(co) || !/\{precioSePregunta\(s, P\) && <div data-pieza="precio-se-pregunta"[^\n]*En la app no se cobra nada\.[^\n]*Nothing is charged in the app\./.test(pg)) falla(G, CO, 0, "sin precio puesto, la reserva dice antes de confirmar que el precio se pregunta y que en la app no se cobra nada");
  if ((co.match(/E2\("Pregunta el precio", "Ask the price"\)/g) ?? []).length < 2 || !/deposit_cents, pay_mode[\s\S]{0,400}\$12, \$12, 0, 'local'/.test(ci)) falla(G, CI, 0, "un servicio de Doctores sin precio dice «Pregunta el precio», y su cita no lleva depósito ni cobro en la app");
  const ap = sinComent("apps/web/app/panel/acciones-salud-pro.ts");
  if (!/if \(p\?\.ins !== undefined\) await c\.query\(`update items i set svc_attrs = jsonb_set\(i\.svc_attrs, '\{seg\}'[\s\S]{0,260}?unnest\(h\.insurers\)/.test(ap)) falla(G, "apps/web/app/panel/acciones-salud-pro.ts", 0, "al dejar de aceptar un seguro, «gratis con tu seguro» lo pierde: sin ninguno y sin precio, deja de salir");
  // (8) DO-7 · las visitas de un tratamiento
  if (!/if \(!fasesCuadran\(F, cents, k, a\.esc === true\)\) return \{ ok: false/.test(sinComent("apps/web/lib/servicios.ts"))) falla(G, "apps/web/lib/servicios.ts", 0, "lo que cuestan las visitas de un tratamiento cuadra con el precio del servicio, o no se guarda");
  if (!/return !sinPrecio && fasesCuadran\(L, cents, k, esc\) \? L : L\.map\(\(x\) => \(\{ \.\.\.x, cents: 0 \}\)\);/.test(co) || !/fases: fasesDe\(s\.fases, s\.cents, s\.k, s\.esc, s\.gratis \|\| \(tipo !== "mascota" && !h\.sin\)\)/.test(sinComent("apps/web/lib/salud-publico.ts"))) falla(G, CO, 0, "si las visitas ya no cuadran con el precio, es gratis o no atienden sin seguro, salen sin precio");
  // (6)
  for (const f of ["apps/web/lib/citas-flujo.ts", "apps/web/lib/citas-aviso-abrir.ts", CI, "apps/web/lib/avisos.ts"]) if (existsSync(f) && /\btraeTxt\b|\btraeValido\b|->\s*'trae'/.test(sinComent(f))) falla(G, f, 0, "«qué traer» se lee en la app: nunca sale en un aviso ni se guarda en la cita");
  if (!/traeValido = \(v: unknown\): string\[\] => \(Array\.isArray\(v\) \? TRAE\.map\(\(x\) => x\[0\]\)\.filter\(\(k\) => v\.includes\(k\)\) : \[\]\);/.test(co) || !/const trae = traeValido\(x\.trae\);/.test(sinComent("apps/web/lib/servicios.ts"))) falla(G, CO, 0, "«qué traer» solo guarda lo de la lista cerrada, sin texto libre");
  for (const f of readdirSync(MIG).filter((x) => x.endsWith(".sql") && x >= "1070")) for (const l of readFileSync(`${MIG}/${f}`, "utf8").split("\n"))
    if (/^\s*(update|insert|\()/.test(l) && /sal_cita_rec|"Tu cita es \{cuando\}/.test(l) && /set body = [^;]*(tarjeta|identificaci|15 minutos)/.test(l)) falla(G, `${MIG}/${f}`, 0, "el recordatorio de Doctores no dice qué llevar: está en la app");
}
