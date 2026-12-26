/* 23 y 24 dic · El Compa no entra en los mensajes de Doctores y Medicina ni en los de abogados e inmigración: ni contesta solo (app, WhatsApp, SMS, prueba)
   ni redacta un borrador; ese texto no va al proveedor de IA. Lo mismo («reservado») donde la base dice que no puede leer (guardián delicadoReservado). En el resto de Profesionales no contesta solo; sí propone un borrador que manda una persona.
   Lo decide el servidor en un solo lugar (interruptores.ts), no el panel. Vigila:
   (1) la lista SIN_COMPA_EN_MENSAJES lleva NEG-SALUD y las doce subcategorías; COMPA_SOLO_BORRADOR, NEG-PRO; basta CUALQUIER subcategoría del negocio; el
       borrador solo se suelta en «profesionales»; «reservado» va antes, y es la respuesta ante la duda; disponible() lo mira para auto_reply y para lo que lee mensajes, ANTES de los interruptores;
   (2) respuestaAuto() (el único camino de la respuesta y del borrador al modelo) lo vuelve a mirar como su primera línea;
   (3) borradorNegocio y sugerirDisponible dicen que leen mensajes; encender se rechaza;
   (4) el panel y el Super Admin lo dicen;
   (6) el chat del cliente con esos negocios lleva la línea fija del 911 y el 988, en ES y EN, pegada arriba y sin depender de lo escrito;
   (5) nadie más lee chat_messages y habla con el modelo: los archivos que hacen las dos cosas son los de SABIDOS. Al revés: alrevesCompaFueraDeSalud. */
import { readFileSync, existsSync, readdirSync } from "node:fs";
export const NOMBRE = "compaFueraDeSalud";
const G = NOMBRE, L = "apps/web/lib/compa/", SABIDOS = new Set([`${L}conversacion.ts`]);
const cuerpo = (t, n) => { const i = t.search(new RegExp(`export async function ${n}\\(`)); if (i < 0) return ""; const j = t.indexOf("\n}\n", i); return t.slice(i, j < 0 ? undefined : j); };
const sinCom = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const archivos = (d) => readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.name === "node_modules" || x.name === ".next" ? [] : x.isDirectory() ? archivos(`${d}/${x.name}`) : /\.tsx?$/.test(x.name) ? [`${d}/${x.name}`] : []));
export function compaFueraDeSalud({ falla }) {
  const mal = (f, m) => falla(G, f, 0, m);
  const F = { I: `${L}interruptores.ts`, C: `${L}conversacion.ts`, R: `${L}respuesta-auto.ts`, K: `${L}canales.ts`, P: "apps/web/app/panel/CompaPanel.tsx", N: "apps/web/app/admin/N360.tsx",
    A: "apps/web/app/admin/ElCompaAdmin.tsx", M: "apps/web/lib/mensajes.ts", H: "apps/web/app/(app)/cuenta/mensajes/[negocio]/Chat.tsx", J: "apps/web/app/panel/MensajesPanel.tsx" };
  for (const f of Object.values(F)) if (!existsSync(f)) return mal(f, "falta una pieza de las respuestas de El Compa");
  const T = Object.fromEntries(Object.entries(F).map(([k, f]) => [k, sinCom(readFileSync(f, "utf8"))]));
  if (!/export const SIN_COMPA_EN_MENSAJES = \[[^\]]*"NEG-SALUD"/.test(T.I)) mal(F.I, "SIN_COMPA_EN_MENSAJES lleva Doctores y Medicina (NEG-SALUD)");
  const lista = /export const SIN_COMPA_EN_MENSAJES = \[([^\]]*)\]/.exec(T.I)?.[1] ?? "";
  for (const n of ["01", "02", "04", "05", "06", "07", "08", "09", "10", "11", "12", "13"]) if (!lista.includes(`"NEG-PRO-${n}"`)) mal(F.I, `SIN_COMPA_EN_MENSAJES lleva los abogados y la ayuda de inmigración (falta NEG-PRO-${n})`);
  if (!/export const COMPA_SOLO_BORRADOR = \["NEG-PRO"\]/.test(T.I)) mal(F.I, "COMPA_SOLO_BORRADOR lleva Profesionales entero (NEG-PRO)");
  if (!/category_id = any \(\$\{sin\}::text\[\]\) then 'salud'/.test(T.I) || !/category_id = any \(\$\{solo\}::text\[\]\) then 'profesionales'/.test(T.I)) mal(F.I, "casoSql() lee la categoría del negocio en la base");
  if (!T.I.includes("or (${b}.category_id = any (${solo}::text[]) and cardinality(${b}.subcategory_ids) = 0) then 'abogados'")) mal(F.I, "un negocio de Profesionales sin subcategoría cuenta como abogado: todavía no dice a qué se dedica");
  if (!/subcategory_ids && \$\{sin\}::text\[\] or /.test(T.I)) mal(F.I, "casoSql() mira TODAS las subcategorías del negocio, no solo la principal");
  const fm = cuerpo(T.I, "frenoMensajes");
  if (!fm.includes('const args: unknown[] = [String(negocio ?? ""), SIN_COMPA_EN_MENSAJES, COMPA_SOLO_BORRADOR];') || !['donde === null ? `select ${casoSql("b", "$2", "$3")}', 'donde === "ajustes" ? `select ${casoAjustesSql("b", "$2", "$3")}', ': `select ${casoHiloSql("b", "$2", "$3", "$4")}'].every((q) => fm.includes(`${q} as caso from businesses b where b.id = $1\``))) mal(F.I, "frenoMensajes() pregunta a la base con las dos listas");
  const casoCon = (firma, lee) => T.I.includes(`export const ${firma} => casoDe(b, sin, solo, \`${lee}\`);`), PRIN = "when negocio_compa_principal(${b}.id) is not true then 'reservado'";
  if (!T.I.includes("then 'abogados' ${lee} when ${b}.category_id = any (${solo}::text[]) then 'profesionales' end`") || !casoCon("casoSql = (b: string, sin: string, solo: string)", "when negocio_compa_lee(${b}.id) is not true then 'reservado'") || !casoCon("casoAjustesSql = (b: string, sin: string, solo: string)", PRIN) || !casoCon("casoHiloSql = (b: string, sin: string, solo: string, hilo: string)", `${PRIN} when hilo_compa_lee(\${hilo}::bigint, \${b}.id) is not true then 'chat'`)) mal(F.I, "casoSql() dice «reservado» donde la base dice que El Compa no puede leer, antes de soltar el borrador en Profesionales");
  if (!/let caso: CasoMensajes \| null = "reservado";\s*try \{/.test(fm) || !/if \(r\) caso = r\.caso;\s*\} catch \{\s*\}\s*return borrador/.test(fm)) mal(F.I, "ante la duda (la base falla o el negocio no aparece), frenoMensajes() frena");
  if (!fm.includes('return borrador && caso === "profesionales" ? null : caso;')) mal(F.I, "el borrador solo se permite en el resto de Profesionales, nunca en Doctores ni abogados");
  const d = cuerpo(T.I, "disponible"), k = d.indexOf('const freno = (x.uso === "auto_reply" || x.mensajes) && x.negocio ? await frenoMensajes(x.negocio, x.uso !== "auto_reply", x.donde ?? null) : null;');
  if (k < 0 || !d.includes("if (freno) return { ok: false, por: freno };") || d.indexOf("if (freno)") > d.indexOf("feature_flags")) mal(F.I, "disponible() frena los mensajes con un consultorio antes de mirar los interruptores");
  const ra = cuerpo(T.C, "respuestaAuto"), g = ra.search(/const freno = await frenoMensajes\(x\.negocio\.id, x\.borrador, x\.donde \?\? null\);\s*if \(freno\) return \{ off: true, porque: freno \};/);
  if (g < 0 || g > ra.indexOf("detectar(") || g > ra.indexOf("await consultar(")) mal(F.C, "respuestaAuto() empieza por mirar si el negocio es de Doctores, abogados o Profesionales");
  if (!/if \(\(await frenoMensajes\(negocio, false, donde\)\) \|\| !esCrisisCompa\(texto\)\) return false;/.test(cuerpo(T.C, "crisisEnHilo"))) mal(F.C, "la línea de crisis tampoco entra en el hilo de un consultorio");
  const ur = T.C.slice(T.C.indexOf("async function unaRespuestaAuto(")), fr = ur.indexOf('if (await frenoMensajes(t.negocio, false, t.id)) return comoAntes(t, "ya_no");');
  if (fr < 0 || fr > ur.indexOf("chat_messages")) mal(F.C, "el turno de El Compa mira el freno antes de leer el hilo");
  if (!/\|\| \(await frenoMensajes\(negocio\)\)\) return \{ result: "auto_nada" \};/.test(T.K)) mal(F.K, "por WhatsApp o SMS, El Compa no contesta por un consultorio, ni en una crisis");
  if (!/disponible\(\{ uso: "owner", canal: "app", ciudad, negocio, mensajes: true, donde: b\.hilo \}\)/.test(cuerpo(T.C, "borradorNegocio"))) mal(F.C, "el borrador de «Sugerir respuesta» dice que lee los mensajes (mensajes: true)");
  if (!/const freno = await frenoMensajes\(negocio, true, b\.hilo\);\s*if \(freno\) return \{ ok: false, msg: TXT_FRENO\[freno\] \};/.test(cuerpo(T.C, "borradorNegocio"))) mal(F.C, "el borrador pedido a mano se rechaza en Doctores y abogados, con su motivo");
  if (!/const freno = await frenoMensajes\(String\(x\.negocio\), false, "ajustes"\);\s*if \(freno\) return \{ ok: false, msg: TXT_FRENO\[freno\] \};/.test(cuerpo(T.C, "probarAuto"))) mal(F.C, "«Pruébalo como cliente» se rechaza donde El Compa no contesta solo");
  if (!/mensajes: true, donde: hilo \}\)/.test(cuerpo(T.R, "sugerirDisponible"))) mal(F.R, "«Sugerir respuesta» no se ofrece a un consultorio (mensajes: true)");
  if (!/const freno = x\.enabled === true \? await frenoMensajes\(negocio, false, "ajustes"\) : null;\s*if \(freno\) return \{ ok: false, msg: TXT_FRENO\[freno\] \};/.test(cuerpo(T.R, "guardarAuto"))) mal(F.R, "encenderlas en Doctores, abogados o Profesionales se rechaza en el servidor");
  if (!/enabled = !!s\?\.enabled && !caso;/.test(cuerpo(T.R, "ajustesAuto")) || !/caso, unos: !caso && !!todos, enabled/.test(cuerpo(T.R, "estadoAutoMensajes")) || !/\$\{casoAjustesSql\("b", "\$3", "\$4"\)\} as caso/.test(cuerpo(T.R, "autoNegocios"))) mal(F.R, "el panel, Mensajes y el Super Admin reciben el caso del negocio");
  const dice = (t) => /a\.caso === "abogados"/.test(t) && /a\.caso === "reservado"/.test(t) && /lo que te escriben es confidencial|MENSAJES CONFIDENCIALES/.test(t) && /Doctores y Medicina|DOCTORES Y MEDICINA/.test(t) && /abogados e inmigración|ABOGADOS E INMIGRACIÓN/.test(t) && /En Profesionales, El Compa no contesta solo|APAGADAS EN PROFESIONALES/.test(t);
  if (!dice(T.P)) mal(F.P, "el panel dice por qué en cada caso (Doctores, abogados, reservado, Profesionales)");
  if (!dice(T.N)) mal(F.N, "el Super Admin (360) dice por qué en cada caso (Doctores, abogados, reservado, Profesionales)");
  if (!["APAGADAS · DOCTORES", "APAGADAS · ABOGADOS E INMIGRACIÓN", "APAGADAS · CONFIDENCIAL", "APAGADAS · PROFESIONALES"].every((x) => T.A.includes(x))) mal(F.A, "El Compa › Negocios dice por qué en cada caso");
  if (!/!c\.msj\.compa\.caso \?/.test(T.J)) mal(F.J, "Mensajes no ofrece «El Compa contesta por ti» donde no se puede encender");
  if (!/const emergencia = await \(await import\("\.\/compa\/respuesta-auto"\)\)\.lineaEmergencia\(b\.id, t\?\.id \?\? null\)\.catch\(\(\) => true\);/.test(cuerpo(T.M, "conversacionCliente")) || !/return !!\(await frenoMensajes\(negocio\)\) \|\| \(!!hilo && !!\(await frenoMensajes\(negocio, false, hilo\)\)\);/.test(cuerpo(T.R, "lineaEmergencia"))) mal(F.M, "la línea del 911 y el 988 sale en todos los negocios donde El Compa no contesta solo, sin leer lo escrito");
  if (!/if \(c\.emergencia\) B\.unshift\(/.test(T.H) || !T.H.includes('role="note"') || !T.H.includes('className="sticky ') || !T.H.includes('E2("Emergencia: 911. Crisis emocional: 988.", "Emergency: 911. Emotional crisis: 988.")')) mal(F.H, "el chat lleva la línea fija del 911 y el 988 (ES y EN), pegada arriba");
  if (!/if \(a\.caso\) \{/.test(T.P)) mal(F.P, "el panel del consultorio dice que El Compa no lee ni contesta esos mensajes");
  if (!/if \(a\.caso\) return \[/.test(T.N)) mal(F.N, "el Super Admin ve que están apagadas en Doctores y Medicina");
  // Lo escrito antes de cambiar a qué se dedica no va al modelo, y ninguna función nueva de conversacion.ts lee los mensajes para él por su cuenta.
  if (!T.I.includes("${m}.created_at >= coalesce((select b.compa_mensajes_desde from businesses b")) mal(F.I, "DESDE_COMPA_SQL() corta en businesses.compa_mensajes_desde");
  if (!T.I.includes("and ${m}.created_at >= compa_hilo_desde(${m}.thread_id)`;")) mal(F.I, "DESDE_COMPA_SQL() corta también en chat_threads.compa_origen_at: lo de antes de saberse de qué servicio nace la conversación no va");
  const lecturas = [...T.C.matchAll(/select \* from chat_messages[^`]*/g)].map((x) => x[0]);
  if (lecturas.length !== 2 || lecturas.some((x) => !x.includes('${DESDE_COMPA_SQL("m", "$2")}'))) mal(F.C, "las dos lecturas de mensajes que van al modelo llevan DESDE_COMPA_SQL (y no hay más)");
  for (const f of [...archivos("apps/web/lib"), ...archivos("apps/web/app")]) {
    if (SABIDOS.has(f)) continue;
    const t = sinCom(readFileSync(f, "utf8"));
    if (/\bchat_messages\b/.test(t) && /\bmodelo\(/.test(t)) mal(f, "lee los mensajes con un negocio y habla con el modelo: pasa por lib/compa/conversacion.ts, que deja fuera a los consultorios");
  }
}
