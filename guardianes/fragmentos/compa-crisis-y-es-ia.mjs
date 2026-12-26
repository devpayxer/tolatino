// 23 dic (Confianza §4) · Guardián compaCrisisYEsIA: quien habla de hacerse daño recibe el 988 antes que nada, y en WhatsApp y SMS siempre se sabe que es una IA.
//   (1) el esCrisisCompa() real reconoce las frases ES/EN y no confunde las de todos los días (barbería, hambre, risa, tráfico);
//   (2) en cada uso (vecino, panel, respuestas automáticas, borrador, copiloto) la crisis va antes del apagado, los topes, la emergencia y el modelo;
//   (3) las automáticas penúltimas pasan por la emergencia; WhatsApp/SMS miran la crisis después de STOP y antes de los límites; canal apagado = nada;
//   (4) el conMarcaIA() real presenta, marca y nunca toca lo de una persona ni STOP/START; se suma antes de recortar.
// Al revés: pruebas/alreves/alrevesCompaCrisis.cjs. Prueba: pruebas/e2e/compa-crisis.cjs.
import { createRequire } from "node:module";
const G = "compaCrisisYEsIA";
export const NOMBRE = G;
const L = "apps/web/lib/", CR = `${L}compa/crisis.ts`, C = `${L}compa/conversacion.ts`, K = `${L}compa/canales.ts`, MC = `${L}moderacion-comun.ts`, MS = `${L}mensajes.ts`, P = "apps/web/app/panel/CompaPanel.tsx";
const SI = ["me quiero morir", "Quiero morirme", "quiero matarme", "me voy a matar", "quiero quitarme la vida", "voy a acabar con mi vida", "he pensado en el suicidio", "quiero hacerme daño", "ganas de cortarme las venas",
  "ya no quiero vivir", "no quiero seguir viviendo así", "ojalá estuviera muerta", "I want to die", "I'm going to kill myself", "thinking about hurting myself", "I don’t want to live anymore", "I am suicidal", "better off dead", "I want to end my life"];
const NO = ["¿pueden cortarme el pelo?", "quiero cortarme las puntas", "me muero de hambre", "matarme de risa", "quiero matarme de risa", "this traffic is killing me", "I'm dying to try your tacos", "se me murió la batería",
  "quiero morirme de la risa", "me voy a matar trabajando", "no quiero vivir en Reading", "¿este tinte puede hacerme daño?", "I don't want to die", "my phone is going to die", "I cut myself shaving", "killing it at work"];

// El cuerpo de una función de primer nivel: desde su «function nombre(» hasta la llave que cierra al margen.
const cuerpoFn = (t, n) => { const m = new RegExp(`function ${n}\\b`).exec(t); return m ? t.slice(m.index, t.indexOf("\n}", m.index) + 2) : ""; };

export function compaCrisisYEsIA({ readFileSync, existsSync, falla, sinComent }) {
  for (const f of [CR, C, K, MC, MS, P]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de la crisis o de la marca de IA");
  const ts = createRequire(import.meta.url)("typescript");
  const cargar = (codigo, req = () => ({})) => {
    const mod = { exports: {} };
    new Function("module", "exports", "require", ts.transpileModule(codigo.replace(/^import "server-only";\n/m, ""), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(mod, mod.exports, req);
    return mod.exports;
  };
  const c = sinComent(C), k = sinComent(K);
  // (1) Las frases y el texto.
  try {
    const bi = /export const LINEA988: Bi = \{[\s\S]*?\n\};/.exec(readFileSync(MC, "utf8"))?.[0] ?? "";
    for (const v of ["988", "911"]) if (!new RegExp(`es: "[^"]*${v}[^"]*",\\s*en: "[^"]*${v}`).test(bi)) falla(G, MC, 0, `la línea de crisis no dice ${v} en los dos idiomas`);
    const M = cargar(readFileSync(CR, "utf8"), () => ({ LINEA988: { es: "988", en: "988" } }));
    for (const v of SI) if (!M.esCrisisCompa(v)) falla(G, CR, 0, `no reconoce la crisis «${v}»`);
    for (const v of NO) if (M.esCrisisCompa(v)) falla(G, CR, 0, `toma por crisis «${v}»`);
    if (!(M.CRISIS_CANAL_DIA >= 10)) falla(G, CR, 0, "por WhatsApp/SMS la línea sale al menos 10 veces al día antes del freno contra el abuso");
  } catch (e) { falla(G, CR, 0, `no pude probar esCrisisCompa(): ${String(e.message).slice(0, 80)}`); }
  // Cada vez que lo escribe (24 dic: la segunda vez seguía al modelo y contestaba con un artículo cualquiera): en la app nada la salta por «ya dicha».
  const ca = cuerpoFn(c, "crisisApp"), eh = cuerpoFn(c, "crisisEnHilo");
  if (/TEXTO_CRISIS\.es|return null|numero === null/.test(ca) || !/\breturn crisisApp\(/.test(cuerpoFn(c, "turno")) || !/return \{ \.\.\.\(await crisisApp\(/.test(cuerpoFn(c, "turnoPanel")) || /TEXTO_CRISIS|chat_messages/.test(eh) || !/historial: null, ctx, crisis \}\)/.test(cuerpoFn(c, "probarAuto")))
    falla(G, C, 0, "la línea del 988 sale CADA vez que alguien habla de hacerse daño; la segunda nunca sigue al modelo");
  if (!/if \(f\?\.si\) return \{ result: "limite" \};/.test(k)) falla(G, K, 0, "lo que frena el tope de abuso no sigue al modelo");
  // (2) El orden en cada uso.
  const antes = (fn, que, ...luego) => {
    const b = cuerpoFn(c, fn), i = b.indexOf(que);
    if (i < 0 || luego.some((l) => { const j = b.indexOf(l); return j < 0 || j < i; })) falla(G, C, 0, `${fn}: la crisis va antes del apagado, los topes, la emergencia y el modelo`);
  };
  antes("turno", "if (esCrisisCompa(crudo))", "await disponible(", "return { limite: LINEAS.limite }", "detectar(t.texto)", "await consultar(");
  antes("turnoPanel", "if (!x.persona && esCrisisCompa(crudo))", "await disponible(", "return { limite: LINEAS.limite }", "detectar(t.texto)", "await consultar(");
  antes("respuestaAuto", "if (x.crisis) return crisisAuto(", "detectar(x.ultimo)", "await consultar(");
  antes("borradorCopiloto", "if (esCrisisCompa(ctx.ultimo)) return crisisCopiloto(", "await disponible(", "await consultar(");
  antes("unaRespuestaAuto", "const crisis = await crisisEnHilo(", "debeContestarAuto(", "S.n >= lim.compa_auto_hilo_max");
  if (!/if \(!crisis && !\(await debeContestarAuto\(/.test(c) || !/if \(crisis\) S\.n = -1;/.test(c) || !/if \(crisis\) a = crisisAuto\(/.test(c)) falla(G, C, 0, "en Mensajes la crisis no se salta el apagado o el límite del hilo");
  if (!/if \(!x\.crisis && conv\.seguidas >= /.test(c) || !/if \(x\.crisis\) a = crisisAuto\(/.test(c)) falla(G, C, 0, "por WhatsApp/SMS de un negocio la crisis no se salta el límite del hilo");
  if (!/const crisis = esCrisisCompa\(ult\.body\);\s*if \(!crisis && \(!d\.ok \|\| \(await alTope\(\)\)\)\) return/.test(c) || !/ultimo, historial, ctx, crisis \}\)/.test(c)) falla(G, C, 0, "el borrador del negocio no contesta la crisis");
  if (!/const d = await disponible\([^\n]*\n\s*if \(!crisis && \(!d\.ok \|\| \(await alTope\(\)\)\)\)/.test(cuerpoFn(c, "probarAuto"))) falla(G, C, 0, "«Pruébalo como cliente» no contesta la crisis");
  if (!/const crisis = await [^\n]*compaCrisis\(/.test(sinComent(MS)) || !/if \(crisis && lee\) await c\.query\(`update chat_threads set compa_pending_until/.test(sinComent(MS))) falla(G, MS, 0, "Mensajes no llama a El Compa ya ante una crisis");
  // (3) La penúltima y los canales.
  if (!/l = det\?\.tipo === "emergencia" \? /.test(cuerpoFn(c, "ultimaDelHilo")) || (c.match(/a = ultimaDelHilo\(/g) ?? []).length !== 2) falla(G, C, 0, "la penúltima automática del hilo pasa primero por la emergencia");
  const tc = cuerpoFn(k, "turnoCanal"), i = tc.indexOf("const crisis = esCrisisCompa(texto)"), stop = tc.indexOf("if (await enBaja()) return"), lim = tc.indexOf("if (hoy > lim && !crisis)");
  if (stop < 0 || i < stop || lim < i) falla(G, K, 0, "WhatsApp/SMS: la crisis se mira después de STOP y antes del límite del día");
  if (!/if \(!\(await canalEncendido\(canal\)\) \|\| \(!crisis && /.test(k) || !/if \(\(!crisis && !d\.ok\) \|\| !\(await canalEncendido\(canal\)\)\) return/.test(k)) falla(G, K, 0, "un canal apagado sigue apagado también ante una crisis");
  // (4) La marca de IA, con la función real.
  try {
    const trozo = /const DE_PERSONA_O_BAJA[\s\S]*?\nexport function conMarcaIA[\s\S]*?\n\}/.exec(readFileSync(K, "utf8"))?.[0] ?? "";
    const { conMarcaIA: m } = cargar(trozo);
    if (m("Hola", "respuesta", true, "es") !== "Soy El Compa, el asistente de IA de To'Latino. Hola" || m("Hi", "auto", true, "en") !== "I'm El Compa, To'Latino's AI assistant. Hi") falla(G, K, 0, "el primer mensaje de El Compa no se presenta entero");
    for (const kind of ["respuesta", "enlace", "fija", "ayuda", "limite", "auto"]) if (m("Hola", kind, false, "es") !== "El Compa, IA: Hola") falla(G, K, 0, `un mensaje «${kind}» de El Compa sale sin «El Compa, IA:»`);
    for (const kind of ["soporte", "baja", "alta"]) if (m("Hola", kind, true, "es") !== "Hola" || m("Hola", kind, false, "es") !== "Hola") falla(G, K, 0, `marca como IA un mensaje «${kind}» (persona o STOP/START)`);
    if (m("Soy El Compa, el asistente de IA de Sabor. Hola", "auto", true, "es") !== "Soy El Compa, el asistente de IA de Sabor. Hola") falla(G, K, 0, "repite la marca sobre la presentación");
  } catch (e) { falla(G, K, 0, `no pude probar conMarcaIA(): ${String(e.message).slice(0, 80)}`); }
  const env = cuerpoFn(k, "enviar"), im = env.indexOf("o = { ...o, texto: marca(o.texto)"), ip = env.indexOf("plano(");
  if (im < 0 || ip < 0 || im > ip) falla(G, K, 0, "la marca de IA se suma antes de recortar el mensaje");
  if (!/m\.motor === "reglas" \? E2\("ASISTENTE AUTOMÁTICO", "AUTOMATIC ASSISTANT"\) : "IA"/.test(sinComent(P))) falla(G, P, 0, "el panel dice que lo de las reglas fijas es El Compa, un asistente automático");
}
