// 23 dic · Guardián ayudaSinNotasInternas: el Centro de ayuda y El Compa enseñan a personas lo que dice docs/ayuda/. Fuera de una sección <!-- solo-equipo -->, un
// artículo de vecino, negocio o portero no trae notas del equipo: claves de configuración o de base, códigos internos, documentos o archivos del repo, el ambiente
// de pruebas, el Super Admin como lugar, marcadores sin llenar ni rutas con marcador. Se mira el título y las secciones (ES y EN). La línea _Pantallas_ no se mira:
// el indexador la guarda en help_articles.screens_text, que ninguna consulta del Centro de ayuda ni de El Compa lee. Lo que FASE_INTERNA ya caza es de ayudaSinFaseInterna.
// Permitido: «`otro-articulo.md`» (o [texto](otro-articulo.md)) cuando quien lee este artículo puede abrir aquél: la pantalla lo vuelve un enlace con su título.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesAyudaSinNotasInternas.cjs.
import { leerAyuda } from "../../scripts/ayuda/forma.mjs";

const G = "ayudaSinNotasInternas";
export const NOMBRE = G;
const PUEDE_ABRIR = { vecino: ["vecino"], negocio: ["vecino", "negocio"], portero: ["vecino", "portero"] };
const REGLAS = [
  [/(?<![\w/.\-@])[a-z][a-z0-9]*(?:_[a-z0-9]+)+(?!\w)/, "una clave de configuración o de base"],
  [/(?<![\w\-/{.#])[1-9][a-z]{1,3}-\d+[a-z0-9]*(?![\w-])|\bH-\d{1,2}[a-z]?\b|(?<![\w-])[A-Z]-\d{3}(?![\w-])|\b[Dd]ecisi(?:ón|on) [A-Z]{1,2}\d*(?![\w])|[Dd]ecidió el fundador|[Tt]he founder decided/, "un código interno (fase, pantalla o decisión)"],
  [/LAUNCH-CHECKLIST|\bDECISIONES\b|\b(?:REVISION|PROGRESS|DECISIONES|CLAUDE)\.md\b|\((?:REVISION|PROGRESS)\)|\b(?:en|in|ver|see) (?:REVISION|PROGRESS)\b|[\w\-./[\]()]*\.(?:tsx?|mjs|cjs|sql|md)\b|(?<![\w/])(?:docs|apps|packages|scripts|infra|guardianes|pruebas)\/[\w.-]+/, "un documento o archivo del repo"],
  [/[Ss]andbox|MODO PRUEBAS|TEST MODE|\b[Ss]imulador\b|\b[Ss]imulator\b|4242(?: ?4242|…)|[Tt]arjetas? de prueba|[Tt]est cards?\b|[Tt]est keys?\b|llaves de prueba/, "el ambiente de pruebas"],
  // «My account › Settings › Payments» y «Settings › Accessibility» (el teléfono) son pantallas de la persona; «Settings › Events» es la Configuración del equipo.
  [/Super ?[Aa]dmin|superadmin|Configuración ›|Configuration ›|› (?:Configuración|Configuration)|Settings › (?:Events|Money|Community|Drivers?|Growth)\b|\((?:Equipo|Team)\)|(?<![\w-])\/admin\b|(?:\(|, |\b(?:en|in) )(?:Configuración|Configuration)(?:\)|;|, | \(\d)|\((?:Configuración|Configuration)[:;]/, "el panel del equipo contado como lugar"],
  [/[{}]/, "un marcador sin llenar"],
  [/\/[a-z][\w-]*(?:\/[\w-]+)*\/[:[<{][^\s`)»]*/, "una ruta técnica con marcador"],
];

export function ayudaSinNotasInternas({ falla, archivos, readFileSync }) {
  const arts = archivos.filter((f) => /^docs\/ayuda\/[^/]+\.md$/.test(f)).map((f) => ({ f, texto: readFileSync(f, "utf8") })).map((a) => ({ ...a, r: leerAyuda(a.texto, a.f) }));
  if (arts.length < 100) return falla(G, "docs/ayuda", 0, "no encuentro la ayuda (docs/ayuda/*.md)");
  const audiencia = new Map(arts.map((a) => [a.r.slug, a.r.meta?.audiencia]));
  for (const { f, texto, r } of arts) {
    const abre = PUEDE_ABRIR[r.meta?.audiencia];
    if (!abre) continue;
    const L = texto.replace(/\r/g, "").split("\n");
    const S = [...r.secciones].sort((a, b) => a.linea - b.linea);
    // Solo lo que se publica: el título (línea 1) y, desde la primera sección, lo que no es solo-equipo.
    const visibles = new Set([1]);
    S.forEach((s, k) => { if (!s.equipo) for (let n = s.linea; n < (S[k + 1]?.linea ?? L.length + 1); n++) visibles.add(n); });
    for (const n of visibles) {
      const l = (L[n - 1] ?? "").replace(/`([a-z0-9-]+)\.md`|\]\((?:\/ayuda\/)?([a-z0-9-]+)\.md\)/g, (m, a, b) => (abre.includes(audiencia.get(a ?? b)) ? "" : m));
      for (const [re, que] of REGLAS) {
        const m = re.exec(l);
        if (m) falla(G, f, n, `nota interna para quien lee la ayuda: ${que} («${m[0].trim()}»); dilo para personas o va en una sección <!-- solo-equipo -->`);
      }
    }
  }
}
