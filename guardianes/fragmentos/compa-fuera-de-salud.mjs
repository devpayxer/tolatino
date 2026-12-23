/* 23 dic · El Compa no entra en los mensajes entre un consultorio y su paciente (Doctores y Medicina): ni contesta solo (app, WhatsApp, SMS, prueba) ni
   redacta un borrador; ese texto no va al proveedor de IA. Lo decide el servidor en un solo lugar (interruptores.ts), no el panel. Vigila:
   (1) la lista SIN_COMPA_EN_MENSAJES lleva NEG-SALUD y disponible() la mira para auto_reply y para lo que lee mensajes, ANTES de los interruptores;
   (2) respuestaAuto() (el único camino de la respuesta y del borrador al modelo) la vuelve a mirar como su primera línea;
   (3) borradorNegocio y sugerirDisponible dicen que leen mensajes; encender se rechaza;
   (4) el panel y el Super Admin lo dicen;
   (5) nadie más lee chat_messages y habla con el modelo: los archivos que hacen las dos cosas son los de SABIDOS. Al revés: alrevesCompaFueraDeSalud. */
import { readFileSync, existsSync, readdirSync } from "node:fs";
export const NOMBRE = "compaFueraDeSalud";
const G = NOMBRE, L = "apps/web/lib/compa/", SABIDOS = new Set([`${L}conversacion.ts`]);
const cuerpo = (t, n) => { const i = t.search(new RegExp(`export async function ${n}\\(`)); if (i < 0) return ""; const j = t.indexOf("\n}\n", i); return t.slice(i, j < 0 ? undefined : j); };
const sinCom = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const archivos = (d) => readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.name === "node_modules" || x.name === ".next" ? [] : x.isDirectory() ? archivos(`${d}/${x.name}`) : /\.tsx?$/.test(x.name) ? [`${d}/${x.name}`] : []));
export function compaFueraDeSalud({ falla }) {
  const mal = (f, m) => falla(G, f, 0, m);
  const F = { I: `${L}interruptores.ts`, C: `${L}conversacion.ts`, R: `${L}respuesta-auto.ts`, K: `${L}canales.ts`, P: "apps/web/app/panel/CompaPanel.tsx", N: "apps/web/app/admin/N360.tsx" };
  for (const f of Object.values(F)) if (!existsSync(f)) return mal(f, "falta una pieza de las respuestas de El Compa");
  const T = Object.fromEntries(Object.entries(F).map(([k, f]) => [k, sinCom(readFileSync(f, "utf8"))]));
  if (!/export const SIN_COMPA_EN_MENSAJES = \[[^\]]*"NEG-SALUD"/.test(T.I)) mal(F.I, "SIN_COMPA_EN_MENSAJES lleva Doctores y Medicina (NEG-SALUD)");
  if (!/category_id = any \(\$2::text\[\]\)`, \[String\(negocio \?\? ""\), SIN_COMPA_EN_MENSAJES\]/.test(cuerpo(T.I, "sinCompaEnMensajes"))) mal(F.I, "sinCompaEnMensajes() lee la categoría del negocio en la base");
  const d = cuerpo(T.I, "disponible"), k = d.indexOf('if ((x.uso === "auto_reply" || x.mensajes) && x.negocio && (await sinCompaEnMensajes(x.negocio))) return { ok: false, por: "salud" };');
  if (k < 0 || k > d.indexOf("feature_flags")) mal(F.I, "disponible() frena los mensajes con un consultorio antes de mirar los interruptores");
  const ra = cuerpo(T.C, "respuestaAuto"), g = ra.indexOf('if (await sinCompaEnMensajes(x.negocio.id)) return { off: true, porque: "salud" };');
  if (g < 0 || g > ra.indexOf("detectar(") || g > ra.indexOf("await consultar(")) mal(F.C, "respuestaAuto() empieza por mirar si el negocio es de Doctores y Medicina");
  if (!/if \(!esCrisisCompa\(texto\) \|\| \(await sinCompaEnMensajes\(negocio\)\)\) return false;/.test(cuerpo(T.C, "crisisEnHilo"))) mal(F.C, "la línea de crisis tampoco entra en el hilo de un consultorio");
  if (!/\|\| \(await sinCompaEnMensajes\(negocio\)\)\) return \{ result: "auto_nada" \};/.test(T.K)) mal(F.K, "por WhatsApp o SMS, El Compa no contesta por un consultorio, ni en una crisis");
  if (!/disponible\(\{ uso: "owner", canal: "app", ciudad, negocio, mensajes: true \}\)/.test(cuerpo(T.C, "borradorNegocio"))) mal(F.C, "el borrador de «Sugerir respuesta» dice que lee los mensajes (mensajes: true)");
  if (!/mensajes: true \}\)/.test(cuerpo(T.R, "sugerirDisponible"))) mal(F.R, "«Sugerir respuesta» no se ofrece a un consultorio (mensajes: true)");
  if (!/if \(x\.enabled === true && \(await sinCompaEnMensajes\(negocio\)\)\) return no\(/.test(cuerpo(T.R, "guardarAuto"))) mal(F.R, "encenderlas en Doctores y Medicina se rechaza en el servidor");
  if (!/if \(a\.salud\) \{/.test(T.P)) mal(F.P, "el panel del consultorio dice que El Compa no lee ni contesta esos mensajes");
  if (!/if \(a\.salud\) return \[/.test(T.N)) mal(F.N, "el Super Admin ve que están apagadas en Doctores y Medicina");
  for (const f of [...archivos("apps/web/lib"), ...archivos("apps/web/app")]) {
    if (SABIDOS.has(f)) continue;
    const t = sinCom(readFileSync(f, "utf8"));
    if (/\bchat_messages\b/.test(t) && /\bmodelo\((?:motor|motorActivo\(\))/.test(t)) mal(f, "lee los mensajes con un negocio y habla con el modelo: pasa por lib/compa/conversacion.ts, que deja fuera a los consultorios");
  }
}
