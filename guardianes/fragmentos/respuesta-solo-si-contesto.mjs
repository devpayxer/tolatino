// 23 dic · Guardián respuestaSoloSiContesto (Iglesias, Ig-1; docs/diseno/plan/iglesias-completa.md §2 «Promesas que nadie comprobó»). La página de una iglesia
//   contestaba por ella: «Sí, visitamos la cárcel», «Lo que hablas se queda ahí», «Hay ayuda hoy» con la despensa cerrada, «hasta 12 pagos», «nada se agrega después».
//   (1) Las frases de cada respuesta viven SOLO en PREGUNTAS_FE (lib/fe-comun.ts) y salen por respuestaFe, que devuelve null si el lugar no contestó.
//   (2) Las frases inventadas de antes no vuelven a ningún texto de Iglesias.
//   (3) «La ayuda de hoy» sale de ayudaHoyTexto (su horario), no de una frase fija; la base guarda lo contestado (fe_settings.answers, vacío de fábrica).
//   (4) El enlace a la transmisión pasa por enlaceTransmision en el servidor: solo sitios de video y nunca una página para dar dinero (GV 1).
// Lo integra guardianes/run.mjs solo. Al revés: pruebas/alreves/alrevesRespuestaSoloSiContesto.cjs. Lo que pasa de verdad: pruebas/e2e/fe-respuestas.cjs.
const G = "respuestaSoloSiContesto";
export const NOMBRE = G;
const CO = "apps/web/lib/fe-comun.ts", PU = "apps/web/lib/fe-publico.ts", SE = "apps/web/lib/fe.ts", FI = "apps/web/app/(app)/n/[id]/Fe.tsx", PA = "apps/web/app/panel/Fe.tsx";
const INVENTADAS = [/se queda ahí/i, /nadie te pide nada/i, /se quedan con sus papás/i, /para cualquiera/i, /de cualquier país/i, /hay ayuda hoy/i, /hasta (en )?12 pagos/i, /nada se agrega después/i, /ni pedir cita/i, /contesta una persona/i,
  /stays there/i, /nobody asks you for anything/i, /kids stay with their parents/i, /for anyone/i, /any country/i, /help available today/i, /up to 12 payments/i, /nothing is added later/i, /a person answers/i];

export function respuestaSoloSiContesto({ readFileSync, readdirSync, existsSync, falla, sinComent }) {
  const T = {};
  for (const f of [CO, PU, SE, FI, PA]) { if (!existsSync(f)) { falla(G, f, 0, "falta el archivo"); return; } T[f] = sinComent(f); }
  // (1)
  if (!/export function respuestaFe\(r: RespFe, k: PregFe, es: boolean\): string \| null \{\s*const o = PREGUNTAS_FE\.find\(\(p\) => p\.k === k\)\?\.op\.find\(\(x\) => x\.v === r\[k\]\);\s*return o \? \(es \? o\.a\.es : o\.a\.en\) : null;/.test(T[CO]))
    falla(G, CO, 0, "respuestaFe devuelve la frase de lo que el lugar contestó, y null si no contestó");
  const frases = [...T[CO].matchAll(/\ba: \{ es: "([^"]+)", en: "([^"]+)" \}/g)].flatMap((m) => [m[1], m[2]]);
  if (frases.length < 30) falla(G, CO, 0, `PREGUNTAS_FE trae la frase exacta de cada respuesta (se leyeron ${frases.length}): el guardián no está mirando nada`);
  for (const f of [PU, FI, PA]) for (const x of frases) if (x.length > 14 && T[f].includes(x)) falla(G, f, 0, `una respuesta del lugar escrita a mano («${x.slice(0, 60)}»): sale por respuestaFe, solo si la contestó`);
  if (!/const P = \(q: string, a: string \| null\): P => \(\{ q, a: a \?\? NO, si: !!a \}\);/.test(T[PU])) falla(G, PU, 0, "una pregunta sin respuesta dice «No lo dice en su página. Pregúntales.»");
  // (2)
  for (const f of [CO, PU, SE, FI, PA]) T[f].split("\n").forEach((l, i) => { for (const re of INVENTADAS) if (re.test(l)) falla(G, f, i + 1, `frase que el lugar no dijo: ${re.source}`); });
  // (3)
  for (const f of [PU, FI, SE]) if (!/ayudaHoyTexto\(/.test(T[f])) falla(G, f, 0, "«La ayuda de hoy» sale de ayudaHoyTexto (el horario de la ayuda), nunca de una frase fija");
  const mig = readdirSync("packages/db/migrations").filter((x) => x.endsWith(".sql")).map((x) => readFileSync(`packages/db/migrations/${x}`, "utf8")).join("\n");
  if (!/add column if not exists answers jsonb not null default '\{\}'::jsonb/.test(mig)) falla(G, "packages/db/migrations", 0, "fe_settings.answers nace vacío: nadie contestó por el lugar");
  // (4)
  if (!/u = t \? enlaceTransmision\(t\) : null;\s*if \(t && !u\) return err\(/.test(T[SE])) falla(G, SE, 0, "el servidor revisa el enlace de la transmisión con enlaceTransmision antes de guardarlo");
  if ((T[SE].match(/stream_url = /g) ?? []).length !== 1) falla(G, SE, 0, "stream_url se escribe en un solo lugar (el que revisa el enlace)");
  if (!/return PARA_DAR\.test\(claro\)[^;]*\? null : u\.href;/.test(T[CO]) || !/!SITIOS_VIDEO\.includes\(host\)\) return null;/.test(T[CO])) falla(G, CO, 0, "enlaceTransmision acepta solo sitios de video y nunca una página para dar dinero");
}
