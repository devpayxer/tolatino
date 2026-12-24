import "server-only";
import { LINEA988 } from "../moderacion-comun";

/* Crisis (carril Confianza §4): quien escribe que quiere hacerse daño recibe la línea del 988 (y el 911 si hay peligro ahora) ANTES de la
   emergencia, del modelo, de los topes de la persona y del hilo y del apagado de El Compa. CADA vez que lo escribe: quien insiste es quien más la necesita, y ese mensaje nunca sigue al
   modelo. STOP y un canal apagado se respetan. Por WhatsApp y SMS, donde cada envío cuesta, tras CRISIS_CANAL_DIA en 24 horas al mismo teléfono sale una por hora. Frases PROPIAS y fijas en el código (no dependen de la base): la lista de la Comunidad (mod_terms) trae «cortarme» y
   «matarme», que en una barbería no son una crisis. Ante la duda entre una broma y una crisis, el 988; las bromas conocidas quedan fuera.
   Guardián compaCrisisYEsIA; prueba pruebas/e2e/compa-crisis.cjs. */
export const TEXTO_CRISIS = LINEA988;
export const CRISIS_CANAL_DIA = 10;

// Sobre el texto sin acentos y en minúsculas (la «ñ» queda como «n»).
const BROMA = "(?! (de (la |el |tanta |tanto |puro |pura )?(risa|hambre|sueno|pena|verguenza|calor|frio|aburrimiento|ganas|envidia|amor|emocion|gusto|felicidad|cansancio|sed|ternura)\\b))";
const INTENTO = "(quiero|voy a|quisiera|pienso en|pensando en|he pensado en|ganas de|a punto de)";
const FRASES = new RegExp([
  "\\bsuicid", "\\bautolesion",
  `\\b(quiero|quisiera|deseo|ganas de) morir(me)?\\b${BROMA}`,
  `\\bme (quiero|quisiera) morir\\b${BROMA}`,
  `\\b(me quiero|me voy a) matar\\b(?! (a|trabajando|estudiando|entrenando)\\b)${BROMA}`,
  `\\b${INTENTO} matarme\\b(?! (trabajando|estudiando|entrenando)\\b)${BROMA}`,
  "\\b(quitarme|me (quiero|voy a) quitar|me quito) la vida\\b",
  "\\b(acabar|terminar) con mi vida\\b(?! (de|como)\\b)",
  `\\b${INTENTO} (hacerme dano|lastimarme|herirme|cortarme (las venas|los brazos))\\b`,
  "\\bme (quiero|voy a) (hacer dano|lastimar|cortar las venas)\\b",
  "\\b(cortandome|me estoy cortando|me corto) (las venas|los brazos)\\b", "\\bme estoy (lastimando|haciendo dano) (a proposito|yo mism[oa])",
  "\\bno quiero (seguir )?(vivir|viviendo)\\b(?! (en|aqui|alla|alli|ahi|con|sol[oa]|de|del|por|cerca|lejos)\\b)",
  "\\bno quiero (seguir )?(estar )?viv[oa]\\b", "\\b(quisiera|ojala|preferiria) (estar|estuviera) muert[oa]\\b", "\\bmejor (estaria )?muert[oa] que\\b",
  "\\bla vida no (vale la pena|tiene sentido)\\b", "\\bno (vale la pena|tiene sentido) (vivir|seguir viviendo)\\b",
  "\\b(tomarme|me voy a tomar) todas (las|mis) pastillas\\b",
  "\\bkill(ing)? myself\\b(?! (laughing|at work|working|at the gym|studying|over)\\b)",
  "\\b(i|just|really) (want to|wanna) die\\b(?! (for|laughing|of)\\b)", "\\bwant to be dead\\b", "\\bwish (i was|i were|i'm) dead\\b", "\\bbetter off dead\\b",
  "\\b(end|ending|take|taking) my (own )?life\\b", "\\b(want to|wanna|going to|gonna) end it all\\b",
  "\\b(want to|wanna|going to|gonna|urge to|thinking of|thinking about) (hurt|harm|cut)(ting|ing)? myself\\b(?! some slack)",
  "\\b(i've been|ive been|i am|i'm|im) (cutting|hurting|harming) myself\\b(?! some slack)", "\\bself[- ]?harm",
  "\\b(don't|dont|do not|no longer) want to (live|be alive)\\b(?! (in|here|there|with|alone|near|at|like that)\\b)",
  "\\bno (reason|point) (to live|in living)\\b", "\\bnot worth living\\b",
].join("|"));

export function esCrisisCompa(texto: string): boolean {
  return FRASES.test(String(texto ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " "));
}
