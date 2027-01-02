#!/usr/bin/env node
/* 22 nov · Revisión del CI (tanda 6a) · La herramienta de subida: del árbol de la rama de trabajo al sandbox sin pasos a mano.
   Medido en la semana: 13 dirigidas lanzadas con partes=1, 4 dobles, 1 con un nombre de prueba que no existía; «verde» de una corrida que no era
   del árbol que se subió; pushes a `pruebas` antes de que `main` construyera la imagen; 102 comprobaciones del sandbox lanzadas a mano.
   Lo que hace (y lo que nunca hace: commits en la rama local, empujes forzados, reescribir historia, tocar la rama de producción):
     --plan [--base origin/main] [--cabeza <commit>] [--mas "a b"]   sin red y sin escribir: las clases de la entrega, la dirigida propuesta con la
                                                                     orden exacta de «gh workflow run», y qué falta para subir.
     --dirigida [--mas "a b"]      lanza la dirigida (SIEMPRE en partes, decisión AM) en la rama de trabajo, espera sondeando y dice por trabajo
                                   verde/rojo/inestable; de un trabajo rojo, sus 30 últimas líneas útiles. No empuja HEAD. Solo reintenta lo de la red
                                   (abajo, «reintento de red»). 4 dic (decisión BE) · la dirigida es una corrida COMPLETA (ordenCompleta: alcance=todo,
                                   sin «solo», en PARTES_DIRIGIDA partes; dispositivos incluidos), no la regresión de lo propuesto: el push a main del
                                   mismo árbol la reusa (scripts/ci/reuso.mjs) en vez de repetir los carriles largos. Las pruebas de lo tocado siguen
                                   corriendo aquí a la vez (AY). --repaso no cambia (las rojas + lo tocado, con «solo»).
       varios encargos a la vez    3 dic (punto 3 del fundador) · desde cualquier worktree (rama local que no existe en origin, o HEAD separada) y sin
                                   hacer fila: la corrida va a la RAMA REMOTA DE TRABAJO (SUBIR_RAMA_REMOTA; si no, la local si existe en origin; si no,
                                   la de la copia principal; nunca main, pruebas ni producción). Si su punta no es HEAD, --dirigida y --repaso empujan
                                   una INSTANTÁNEA (un commit nuevo con el árbol de HEAD encima de la punta remota, sin forzar ni reescribir), lanzan la
                                   corrida sobre ella y enseguida empujan su VUELTA (otro commit con el árbol de antes): la rama queda con el árbol que
                                   tenía y la historia lo guarda todo. Un cerrojo en el directorio común de git ordena a los worktrees de esta máquina
                                   solo durante esos segundos; la corrida de otro encargo sigue en el CI. --subir busca la evidencia en la rama remota
                                   por ÁRBOL (como siempre), desde un encargo empuja HEAD a main y pruebas sin tocar la rama remota, y para si lo que
                                   sube trae una instantánea sin su vuelta. El repaso y la cadena miden ascendencia y diff desde el origen de la
                                   instantánea (anclaDe). Límite: las corridas no verdes de OTROS encargos posteriores a R1 cuentan para el repaso y la
                                   cadena (lo estricto); con ellas, toca la dirigida entera.
     --subir [--ensayo]            a. árbol limpio y al día con origin/main · b. tipos, guardianes y textos sobre ese árbol · c. evidencia del CI
                                   para ESE árbol · d. empuja sin forzar (main primero si hay despliegue) · e. espera a que el sandbox lo sirva.
                                   4 dic (decisión BE) · la evidencia de c. es una corrida COMPLETA en verde de ese árbol (buscarEvidencia pasa
                                   completa: true; una dirigida con «solo» ya no vale sola), o la cadena del repaso (AU) que ya existía.
                                   Con --ensayo hace a–c y dice qué empujaría. Cada comprobación imprime «CORRIÓ: …» o «FALTA: …».
       vía rápida de diseño        23 nov (decisión AL, aprobada por el fundador): si la entrega es SOLO de diseño (clase «diseno»: todo lo que no
                                   es documento de trabajo cae en la lista blanca DISENO, nada en NUNCA_DISENO ni con una palabra de
                                   PALABRAS_NO_DISENO en la ruta, sin clases vigiladas ni señales en sus renglones, y lo dicen las listas de la
                                   cabeza Y las de origin/main), b. tipos, guardianes y textos como siempre, SIN build local (decisión AR, 24 nov:
                                   la app la construye el servidor y, si no construye, el sandbox sigue con lo de antes; el CI de main la vuelve a
                                   construir), c. no se exige, y al final dice dónde corren DESPUÉS la punta a punta y «al revés» (la corrida del push
                                   a main) con la lista de pruebas que la dirigida habría propuesto. No espera esa corrida. No cambia producción
                                   ni la confirmación completa.
       vía rápida de código        APAGADA (VIA_RAPIDA_CODIGO = false, 24 nov, tras la revisión de 6eb4c17): no se pudo hacer segura con un alcance
                                   útil; todo el código va por el camino normal y encenderla necesita una decisión nueva del fundador. Lo que sigue
                                   describe lo que haría encendida (se queda en el código con sus casos).
                                   24 nov (decisión AV, aprobada por el fundador): el código que no es sensible sube como los ajustes, sin corrida
                                   previa del CI. La gana una entrega cuyos archivos (fuera de los documentos de trabajo) caen todos en la lista blanca
                                   CODIGO (apps/web, packages/ui, lo de DISENO y las pruebas sueltas de pruebas/e2e y pruebas/alreves: la prueba nueva
                                   viaja con su código), ninguno en NUNCA_CODIGO (la base, infra, services, scripts, semgrep, .github, guardianes,
                                   dependencias, .env, el JS que apps/web/public sirve tal cual, .well-known, la configuración de la raíz de apps/web y
                                   de packages/ui) ni en SENSIBLE, DESPLIEGUE o HERRAMIENTAS ni con una palabra de PALABRAS_NO_DISENO en la ruta, sin
                                   señales en sus renglones, y lo dicen las listas de la cabeza Y las de origin/main. Si es de diseño, sigue siendo de
                                   diseño. Exige: main en verde (la última corrida terminada de ci.yml de un push a main; en rojo o sin saberlo, camino
                                   normal: primero se arregla); tipos, guardianes y textos a la vez; y DESPUÉS las pruebas de lo tocado aquí (la misma
                                   selección que la dirigida, al menos una, con tope de 25 pruebas y ~10 min: pruebas/reparto.json › seg, 60 s la que
                                   no está medida, ×1,5 por el servidor de desarrollo, +150 s si corre alguna al revés), con pruebas/correr.mjs
                                   --reintentar contra el servidor de DESARROLLO de este árbol (PRUEBAS_URL; sin ella, :3199; lo levanta la sesión):
                                   antes, ese servidor tiene que ser «next dev» desde apps/web de este árbol (se mira en /proc), su /api/salud ok y su
                                   base con tantas migraciones como trae HEAD; se calientan las rutas que tocan las pruebas; y su línea RESULTADOS
                                   tiene que decir completa:true sin rojas (las inestables se dicen). Más que el tope, o ninguna prueba, = camino
                                   normal, y se dice por qué. La punta a punta entera y «al revés» corren DESPUÉS, en la corrida del push a main.
                                   Con main en rojo, diseño sigue subiendo (AN), pero toda subida lo avisa.
                                   Revisión de 31e2974 (código sensible la ganaba; ante cualquier duda, camino normal): apps/web/lib FUERA salvo
                                   LIB_CODIGO (nombre.ts, solo texto); nunca acciones*, route, .sql, migraciones, packages/ui/scripts,
                                   lo de public que no es imagen o fuente, un enlace simbólico o un submódulo; las señales se miran en el archivo
                                   ENTERO de la cabeza (también partidas en varios renglones; y truncate, merge into, stripe., refunds); quitar una
                                   comprobación (redirect, notFound, throw, permisos, CSP) la saca; de pruebas/, solo pruebas NUEVAS (textos.cjs es
                                   herramienta); si toca apps/web o packages/ui, al menos una de punta a punta; el servidor (next dev en /proc, por
                                   dirección y puerto, y su orden o la de quien lo lanzó) y su base se miran siempre; un reloj para el corredor al
                                   pasar del tope (FALTA); y main en verde es la corrida MÁS NUEVA de main (push o programada), terminada, en su primer
                                   intento y de origin/main (o un ancestro que difiere solo en documentos). La salud se compara por la cuenta de
                                   migraciones (/api/salud no da el nombre de la última y cambiarla toca app/api).
   --subir --sin-via-rapida      fuerza el camino normal (con evidencia del CI) aunque la entrega sea de diseño o de código.
       al final                    24 nov · imprime la orden exacta para vigilar la corrida de main de lo subido («vigila la corrida de main: node
                                   scripts/ci/subir.mjs --vigilar <sha>»); no la espera.
     --vigilar [<sha>]             espera la corrida de ci.yml del push a main de ese commit (sin sha, el de origin/main), sondeando como --dirigida,
                                   y dice verde o rojo; en rojo, por cada trabajo rojo, sus líneas ✗ y FALLÓ. Sale 0 en verde y 1 si no.
                                   Dice el intento (verde en otro que el primero no es verde, AG); si la canceló un push más nuevo, dice
                                   «reemplazada por X» y vigila la que cubre el commit; avisa si no corrieron los carriles largos. 3 dic · Si se
                                   canceló con un trabajo rojo (uno en failure o timed_out sin contar «la tubería» ni «cortar al primer rojo», o la
                                   constancia de ese corte), dice «CANCELADA con un trabajo rojo: …» y sale con 1 sin buscar reemplazo (un fallo de
                                   la API al leer sus trabajos se reintenta una vez; si vuelve a fallar, roja).
     --local [--base origin/main] [--mas "a b"]
                                   las pruebas de lo tocado aquí, como las correría la vía rápida de código, sin subir ni lanzar nada.
     --dirigida/--repaso --sin-local
                                   24 nov (AV) · antes de lanzar nada en GitHub, la parte DIRECTA de la selección corre aquí (en el repaso, primero las
                                   rojas de R1; luego las cambiadas y las que nombran un archivo cambiado de apps/ o packages/; luego las más cortas;
                                   lo que no cabe en el tope queda solo para el CI y se dice). Con una roja aquí no se lanza. --sin-local lo salta, y
                                   lo dice: «SALTADO: pruebas locales (--sin-local)». Las de punta a punta solo con un servidor de desarrollo de
                                   ESTE árbol con su base al día; sin él, «SALTADO: pruebas locales (sin servidor de desarrollo de este árbol)» y
                                   se lanza igual (las al revés corren: no usan el servidor).
                                   29 nov · lo que no cabe en el tope local NO se arranca aquí (una prueba cuya duración estimada no cabe en lo que
                                   queda: 25 pruebas, 10 min × 1,5 de margen): queda solo para el CI y se dice, una línea por prueba, «SOLO EN EL CI
                                   (no cabe en el tope local: ~N s): <prueba>»; eso NO cancela la corrida del CI (allí sigue). La duración se estima con
                                   lo medido AQUÍ la última vez ($PRUEBAS_SALIDA/duraciones-locales.json, fuera del repo, se anota tras cada corrida
                                   local) y, sin eso, con pruebas/reparto.json y pruebas/reparto-alreves.json (60 s la que no está medida). Si una
                                   prueba pasa del tope a mitad (estimación mala), se corta como siempre, el FALTA lo dice y se anota lo que llevaba
                                   para que la próxima vez quede solo para el CI. --local aplica la misma regla.
                                   28 nov (AY) · la corrida del CI sale YA, a la vez que esas pruebas locales (no después): una roja aquí, o no poder
                                   correrlas, la CANCELA (gh run cancel; si no puede, «NO PUDE CANCELAR … cancélala a mano») y se reporta como siempre;
                                   en verde se espera al CI, y el éxito solo se declara con las dos terminadas. Ctrl-C/SIGTERM mientras corren las dos
                                   la cancela también. Antes de correr nada local, la base de pruebas contesta (pg_isready) o se levanta (dockerd,
                                   docker start); si no, «la base local de pruebas no contesta: …» y no corre ninguna.
                                   5 dic (decisión BF, punto 1) · Con la base contestando y antes de correr nada (también en --local y en la vía
                                   rápida): las migraciones pendientes de packages/db/migrations a la base local, por el camino de base.sh
                                   (packages/db/migrar.sh con pruebas/fakecompose.sh, el contenedor de PRUEBAS_DB_CONT; sin la semilla de pruebas, que
                                   el guardián «semilla» reserva al sandbox y al CI). Dice «CORRIÓ: apliqué N migración(es) pendiente(s) a la base local
                                   (nombres)» o «CORRIÓ: la base local tiene todas las migraciones»; si falla, «FALTA: …» y no corre ninguna prueba.
                                   5 dic (BF, punto 2) · La parte DIRECTA suma las suites al revés que nombran lo tocado: fuera de apps/ y packages/ (y
                                   de los documentos de trabajo), la que trae la RUTA ENTERA de un archivo cambiado («pruebas/lib/puertos.cjs»); de
                                   guardianes/run.mjs, la que nombra (entre comillas o tras «--solo ») un guardián cuyas líneas cambiaron entre la base
                                   (origin/main en --dirigida, A en --repaso) y HEAD. Un cambio de run.mjs fuera de todo guardián no elige ninguna (lo
                                   dice; lo cubre «al revés» entero en el CI). Con el mismo tope: lo que no cabe, «SOLO EN EL CI».
     --repaso <id> [--mas "a b"] [--ensayo]
                                   24 nov (decisión AU, «repaso corto tras una roja»): tras una dirigida roja R1 (commit A) y con el arreglo en HEAD,
                                   lanza SOLO rojas(R1) ∪ inestables(R1) ∪ rojas e inestables de las corridas no verdes posteriores a R1 en la rama
                                   ∪ dirigida(diff A..HEAD) ∪ --mas ∪ las de punta a punta de la propuesta de la entrega que no salieron en verde en
                                   R1, validadas con pruebas/correr.mjs --comprobar, con la MISMA orden que la dirigida (ordenDirigida, en partes) y
                                   esperando igual. R1: ci.yml de este repo, de esta rama, a mano, alcance=regresion con «solo», primer intento,
                                   terminada en rojo SOLO por pruebas con nombre (todo lo que no es «todas las fases» ni «la tubería», en verde; los
                                   trabajos fijos, presentes; anchos, confirmación y dispositivos, saltados), A ancestro de HEAD; cada parte de «todas
                                   las fases» completa (verde o roja) con su línea RESULTADOS (pruebas/correr.mjs con pruebas/lib/resultados.cjs) y
                                   completa:true; al menos una roja con nombre. Entre A y HEAD tiene que haber arreglo (más que documentos de trabajo:
                                   una roja dos veces es roja, AG) y nada de HERRAMIENTAS (.github/ incluido). Cada corrida de la rama posterior a R1
                                   que no terminó en verde A LA PRIMERA (de cualquier evento; una que se volvió a correr hasta el verde también, con
                                   las rojas de su primer intento) tiene que haber terminado y traer RESULTADOS en cada parte que corrió, y si salió
                                   con rojas, su árbol no puede ser ya el de HEAD (sin arreglo después de ella tampoco hay repaso). Una parte cancelada
                                   antes de arrancar cuenta como «corrió sin RESULTADOS». Si no, dice que toca la dirigida entera. Con --ensayo no
                                   lanza.
                                   5 dic (decisión BF, punto 3) · R1 también vale si, además de «todas las fases», lo rojo son partes de «al revés»
                                   («punta a punta · al revés · n/12», en failure) con su línea RESULTADOS completa y coherente, rojas con nombre y todas
                                   suites al revés del commit de R1: sus rojas entran al repaso (y corren aquí primero). Una parte de «al revés» cancelada,
                                   sin RESULTADOS o con uno que no se entiende, y cualquier otro trabajo rojo (build, guardianes…), siguen sin repaso.
       evidencia encadenada        --subir acepta, además de una corrida verde que cubra la propuesta, la cadena de UN eslabón R1 (dirigida roja de la
                                   rama, las condiciones de --repaso) + R2 (corrida verde de este árbol con todo lo que se le exige a una corrida:
                                   primer intento, árbol, EVIDENCIA, trabajos fijos, «al revés» entero, tubería y trabajos en verde) tal que R2.solo ⊇
                                   rojas e inestables de R1 y de las corridas no verdes entre R1 y R2 ∪ propuesta(A..HEAD), y verdes(R1) ∪ R2.solo ⊇
                                   propuesta(origin/main..HEAD) (evaluarCadena). Con .github/ en la entrega no vale (corrida COMPLETA). El cableado
                                   (qué corridas, qué commit, qué propuesta) vive en buscarEvidencia y prepararRepaso con la API y git inyectados
                                   (ioReal), y los casos lo prueban entero. No cambia producción: corrida.mjs y promover.sh siguen exigiendo la
                                   corrida entera.
     toda evidencia                24 nov (revisión de bc9a893): solo vale el PRIMER intento de una corrida (y su línea EVIDENCIA): volver a correr a
                                   mano lo que falló es otro reintento, contra AG. Y los trabajos fijos (alcance, la verificación, tipos · build ·
                                   guardianes, seguridad, web) tienen que estar y en verde, ni saltados ni ausentes.
       reintento de red            3 dic (punto 5 del fundador, cambia AG) · si en el intento 1 de una dirigida o un repaso TODOS los trabajos rojos
                                   cayeron por la infraestructura, demostrable en lo que GitHub guardó de cada uno (fallaDeInfra: el trabajo «failure», o
                                   cancelado CON la anotación de su tope de tiempo; cada paso rojo de la API es de preparación —Set up job, checkout,
                                   setup-node/python, pnpm/action-setup, cache, bajar o subir artefactos— o una acción compuesta cuyas sub-acciones rojas
                                   o sin terminar lo son; cada «##[error]» está dentro de uno de esos pasos y trae una firma de la lista cerrada
                                   FIRMAS_INFRA: ECONNRESET, ETIMEDOUT y compañía, «Unable to make request», «Could not resolve host», 502/503/504, el
                                   runner apagado o sin comunicación; con el tope de tiempo, «The operation was canceled.» (la preparación colgada:
                                   47202192768); ninguna prueba INESTABLE en su registro; «la tubería» solo roja en «Cada parte terminó en verde»), la
                                   herramienta pide UNA vez «gh api -X POST …/runs/<id>/rerun-failed-jobs» (reintentarRed, tras decidirReintento) y
                                   espera el intento 2. Nunca un fallo dentro de un paso de pruebas, guardianes o «al revés» (aunque su salida diga
                                   ECONNRESET): una roja de pruebas en el intento 1 nunca se blanquea; una corrida cancelada a mano o cortada al primer
                                   rojo por el vigía de ci.yml, tampoco; cualquier duda = no. --subir acepta el intento 2 como evidencia (y como R2 de
                                   la cadena) solo si, leído otra vez de la API, su intento 1 pasa esa misma clasificación (intento1DeRed), y lo dice
                                   con la firma hallada; el 3 o más, nunca. R1 del repaso sigue exigiendo el primer intento; --vigilar (main) y
                                   producción (corrida.mjs, promover.sh), también.
     --casos                       los casos puros (sin red, sin tocar el repo); los corre el guardián subidaConHerramienta.
   Las clases solo SUMAN exigencias, nunca certifican: «sensible» es mejor esfuerzo (rutas + señales en los renglones cambiados) y lo que no
   caza sube como normal. La garantía que no depende de la clase es tipos + guardianes siempre y la evidencia del CI del mismo árbol.
   Juzga con sus listas y con las de origin/main (si allí existe esta herramienta) y manda lo más estricto (la unión). Las clases que aflojan,
   «diseno» y «codigo», exigen que las dos la den: sin la herramienta de main, con una de main sin esa vía rápida o con un error, no la hay.
   La evidencia es la línea «EVIDENCIA {json}» que imprime el trabajo final de ci.yml («la tubería») solo si todo lo pedido dio verde; la línea
   sola no vale: la conclusión de la corrida y de ese trabajo se leen de la API (como scripts/ci/corrida.mjs). Guardián subidaConHerramienta;
   al revés: alrevesSubir. */
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync, mkdirSync, openSync, readFileSync, readdirSync, readlinkSync, realpathSync, renameSync, linkSync, statSync, utimesSync } from "node:fs";
import { EventEmitter } from "node:events";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DOCUMENTOS, veredicto } from "./alcance.mjs";
import { carrilCompleto, DISPOSITIVOS, trabajosCompletos } from "./corrida.mjs";
import { reusoDe, arbolGit } from "./reuso.mjs";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
/* 29 nov · El disco se mira ANTES de lanzar nada local (pruebas/lib/disco.cjs: el mínimo medido y su porqué). El 29 nov el corredor cayó con ENOSPC al copiar
   el árbol de referencia, tras 130 s de guardianes y con la corrida del CI ya lanzada (que hubo que cancelar): ~5 min perdidos sin saber antes que faltaba
   disco. Mismo mensaje y misma cuenta que pruebas/correr.mjs; nada se borra solo (para eso, node pruebas/correr.mjs --limpiar). Guardián discoLibreAntesDeEmpezar. */
const DISCO = createRequire(import.meta.url)("../../pruebas/lib/disco.cjs");
const BASE_EXPLICITA = createRequire(import.meta.url)("../../pruebas/lib/base-explicita.cjs");
/** → { ok, linea }: «CORRIÓ: disco: …» o «FALTA: poco disco libre …» (con qué ocupa espacio y cómo liberarlo). conCopia: va a correr alguna prueba al revés. */
export function comprobarDisco({ conCopia = false, conSalida = true, env = process.env, comprobar = (o) => DISCO.comprobar(o) } = {}) {
  const d = comprobar({ raiz: RAIZ, conCopia, conSalida, env });
  return d.ok ? { ok: true, linea: `CORRIÓ: ${DISCO.linea(d)}` } : { ok: false, linea: `FALTA: ${d.mensaje}` };
}
export const REPO = "devpayxer/tolatino";
// Decisión AM: una dirigida va SIEMPRE en partes (las de una parte tardaban 86–128 min). Guardián subidaConHerramienta.
// 24 nov · En 8 (4 dic: en 12), repartidas POR TIEMPO (pruebas/correr.mjs, LPT con pruebas/reparto.json): en 4 por posición, la de 283 pruebas de 45422260550 tuvo
// partes de 26 a 40 min. Guardián dirigidaEnPartes.
export const PARTES_DIRIGIDA = 12;
// 24 nov (medido: dirigida 45491710105, 3 pruebas de punta a punta, 18 min) · Con 4 o menos de punta a punta, 8 partes dejaban 5 vacías que ocupan
// máquinas: las de «al revés» esperaron 4 min en cola y son el camino crítico. Hasta 4, van en PARTES_DIRIGIDA_CHICA (4: sigue en partes, decisión
// AM, y ci.yml solo acepta 1, 4, 8 o 12). Las al revés no cuentan: corren enteras en su carril de 8. 4 dic (decisión BE): la dirigida
// de --dirigida es completa y va siempre en PARTES_DIRIGIDA; la chica queda para la de --repaso. Guardián subidaConHerramienta.
export const PARTES_DIRIGIDA_CHICA = 4;
/** Cuántas partes pide la dirigida: 4 si lleva 4 o menos de punta a punta, si no PARTES_DIRIGIDA. */
export const partesDirigida = (e2e) => (e2e <= PARTES_DIRIGIDA_CHICA ? PARTES_DIRIGIDA_CHICA : PARTES_DIRIGIDA);
const esE2eDelRepo = (n) => existsSync(join(RAIZ, "pruebas", "e2e", `${n}.cjs`));
export const SONDEO_MS = 25_000;
const DOC = new Set(DOCUMENTOS);
const SHA40 = /^[0-9a-f]{40}$/;

/** 3 dic · El motivo de una excepción NUNCA se corta en la línea del registro (antes: la primera línea y 100–200 caracteres: «Command failed: …» sin el stderr que decía
    por qué). Todo el texto (stderr si lo hay, si no el mensaje), las líneas unidas con « ⏎ ». Solo si pasa de TOPE_MOTIVO (algo patológico: un volcado entero) se corta
    y el texto COMPLETO queda en un archivo (tmpdir/tolatino-subir-motivo-<hora>.log) cuya ruta va en la misma línea. */
export const TOPE_MOTIVO = 4000;
export function motivoDe(e, { tope = TOPE_MOTIVO, dir = tmpdir() } = {}) {
  const crudo = (typeof e === "string" ? e : String((e?.stderr || e?.message || e) ?? "")).trim();
  const t = crudo.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join(" ⏎ ") || "sin texto";
  if (t.length <= tope) return t;
  let donde = "";
  try { const f = join(dir, `tolatino-subir-motivo-${Date.now()}.log`); writeFileSync(f, crudo + "\n"); donde = ` (texto completo, ${crudo.length} caracteres, en ${f})`; } catch { donde = " (y no pude guardar el texto completo)"; }
  return t.slice(0, tope) + "…" + donde;
}
const NOMBRE_PRUEBA = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;
const no = (motivo) => ({ ok: false, motivo });
const nombreJ = (j) => String(j?.name ?? "");
const verde = (j) => j?.status === "completed" && j?.conclusion === "success";

/* ── Las listas ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
// 24 nov (revisión de 31e2974) · pruebas/alreves/textos.cjs también: corre en cada subida (el paso «textos») y decide si las al revés siguen vivas.
// 24 nov · pruebas/reparto-alreves.json también: decide qué suites corre cada parte del carril «al revés».
export const HERRAMIENTAS = Object.freeze([/^\.github\//, /^scripts\/ci\//, /^pruebas\/correr\.mjs$/, /^pruebas\/lib\//, /^guardianes\//, /^pruebas\/reparto\.json$/, /^pruebas\/reparto-alreves\.json$/, /^pruebas\/alreves\/textos\.cjs$/]);
// Lo que leen de verdad infra/pruebas/deploy.sh (sus «$REPO/…», migrar.sh, los demos, los servicios que compose construye) y el trabajo
// «imagenes» de ci.yml (las dos imágenes con su contexto y su .dockerignore, y pruebas/infra/correr.sh). El guardián subidaConHerramienta saca esas
// rutas del repo y exige que cada una caiga aquí.
export const DESPLIEGUE = Object.freeze([
  /^infra\//, /^packages\/db\/(migrar|roles)\.sh$/, /^\.dockerignore$/, /(^|\/)Dockerfile[^/]*$/, /(^|\/)docker-compose[^/]*$/, /(^|\/)nginx[^/]*$/,
  /^services\/[^/]+\//, /^scripts\/semilla\/demos\//, /^pruebas\/infra\//,
  // 10 dic: lo lee el trabajo «imagenes» (age para los sobres sellados).
  /^scripts\/ci\/instalar-age\.sh$/,
  // 12 dic: lo lee el trabajo «imagenes» (quita la fuente de Microsoft antes de pedir índices de apt; guardián ciFuentesExternas).
  /^scripts\/ci\/preparar-apt\.sh$/,
]);
export const SENSIBLE = Object.freeze([
  /^packages\/db\//, /^infra\//, /^scripts\/(produccion|sandbox|semilla|datos)\//, /^services\//, /^semgrep\//,
  /^apps\/web\/(middleware|next\.config|instrumentation[^/]*)\.ts$/, /^apps\/web\/app\/api\//,
  /^apps\/web\/lib\/(pagos|datos|equipo|llaves|sms|canales|pases|push|tiendas|sistema|correo)\//,
  // Lo de pagos, cobro, cuenta, equipo, llaves, tarjeta, cifrado, admin y panel, en cualquier carpeta o nombre de archivo de apps/.
  /^apps\/.*(^|\/|-)(pagos?|pagar|cobros?|cobro-fuera|cuentas?|equipo|llaves?|tarjetas?|cifrado|admin|panel)([./-]|$)/,
  // La propia herramienta y sus listas.
  /^scripts\/ci\/(subir|alcance|corrida)\.mjs$/,
]);
export const SENALES = Object.freeze([
  [/(["'])use server\1/, "«use server»"],
  [/\b(insert\s+into|update\s+[\w."]+\s+set|delete\s+from|upsert)\b|\.(insert|update|delete|upsert)\s*\(/i, "una escritura (insert/update/delete)"],
  [/\b(grant|revoke)\b|security\s+definer|row\s+level\s+security/i, "permisos de la base (grant/revoke)"],
  [/centavos|\bcents\b|_cents\b/i, "centavos"],
  // 24 nov (revisión de 31e2974) · Lo que borra o mueve dinero aunque no diga «delete» ni «centavos». El «truncate» de SQL, no la clase de Tailwind
  // (className="truncate …" sacaba de diseño a media app): en mayúsculas, con «table» o dentro de un sql`…`.
  [/\bTRUNCATE\b|\btruncate\s+table\b|\bsql\s*`[^`]*\btruncate\b|\b(merge|MERGE)\s+(into|INTO)\b|\bstripe\.|\brefunds\b/, "truncate, merge into o Stripe (stripe., refunds)"],
]);
export const AL_REVES_ENTERO = Object.freeze([/^guardianes\/run\.mjs$/, /^pruebas\/correr\.mjs$/, /^pruebas\/lib\//]);
const casa = (lista, f) => lista.some((re) => re.test(f));
export const esDespliegue = (f) => casa(DESPLIEGUE, f);

/* 23 nov · La vía rápida de diseño (decisión AL). Una entrega es «solo diseño» cuando TODOS sus archivos que no son documentos de trabajo caen en
   la lista blanca DISENO, ninguno cae en NUNCA_DISENO ni lleva en su ruta una palabra de PALABRAS_NO_DISENO, la entrega no tiene ninguna clase
   vigilada (herramientas, despliegue, sensible, con sus señales) y ningún renglón cambiado de esos archivos trae una SENAL_DISENO. Cualquier duda
   (un archivo de código sin sus renglones, la herramienta de origin/main que no la da por diseño o no responde) = no es diseño. Guardián
   subidaConHerramienta. Por qué cada pieza:
   - packages/ui/src: las piezas del sistema de diseño (no leen datos ni hablan con el servidor).
   - apps/web/app: solo componentes .tsx y estilos .css; NO page/layout/route ni ningún otro archivo especial de Next (page y layout leen datos y
     deciden quién entra; AL deja pasar «los datos de lectura que esa pantalla pinta», pero esa lectura vive en page.tsx y en lib/, que quedan
     fuera: lo más estrecho), NO acciones*, NO nada bajo app/api/ y NO un .ts (local.ts, yo.ts… son lógica).
   - apps/web/public/paginas: las fotos de categoría (.webp con su huella).
   - docs/ayuda (El Compa), docs/LAUNCH-CHECKLIST.md (lo que queda pendiente) y pruebas/visual/**.png (las capturas de referencia). */
export const DISENO = Object.freeze([
  /^packages\/ui\/src\/.*\.(tsx|ts|js|css|svg)$/,
  /^apps\/web\/app\/(?!api\/).*\.(tsx|css)$/,
  /^apps\/web\/public\/paginas\/[^/]+\.webp$/,
  // El catálogo GENERADO de las cadenas ES/EN de las pantallas (scripts/cms/extraer.mjs): cambia con cualquier texto nuevo y el guardián cadenaConLlave exige que sea el que sale del código.
  /^apps\/web\/lib\/cms-cadenas-e2\.json$/,
  /^docs\/ayuda\/.*\.md$/,
  /^docs\/LAUNCH-CHECKLIST\.md$/,
  /^pruebas\/visual\/.*\.png$/,
]);
// Lo que nunca es diseño aunque la lista blanca lo cubriera (cinturón y tirantes: el guardián prueba las dos).
export const NUNCA_DISENO = Object.freeze([
  /^apps\/web\/lib\/(?!cms-cadenas-e2\.json$)/, /^apps\/web\/app\/api\//, /(^|\/)(acciones[^/]*|route)\.[jt]sx?$/,
  /(^|\/)(page|layout|template|default|loading|error|global-error|not-found|forbidden|unauthorized|opengraph-image|twitter-image|icon|apple-icon|sitemap|robots|manifest)\.[jt]sx?$/,
  /(^|\/)(middleware|instrumentation[^/]*|next\.config)\.[mc]?[jt]s$/,
  /^packages\/db\//, /(^|\/)migraciones?\//, /\.sql$/, /^scripts\//, /^infra\//, /^\.github\//, /^guardianes\//, /^services\//, /^semgrep\//,
  /^pruebas\/(?!visual\/)/,
]);
// Una ruta con estas palabras (en cualquier carpeta o nombre, sin importar mayúsculas ni camelCase) toca dinero, cuenta, permisos o datos personales.
export const PALABRAS_NO_DISENO = Object.freeze([
  "pago", "pagos", "pagar", "cobro", "cobros", "cuenta", "cuentas", "equipo", "llave", "llaves", "tarjeta", "tarjetas", "cifrado", "admin", "panel",
  "pay", "payment", "payments", "checkout", "billing", "wallet", "account", "staff", "auth", "login", "sesion", "permiso", "permisos", "rol", "roles",
  "seguridad", "legal", "privado", "privacidad", "exportar", "sistema", "entrar", "acceso", "recuperar", "password", "contrasena", "verificar", "dinero",
]);
const PALABRAS_NO = new Set(PALABRAS_NO_DISENO);
const palabrasDe = (f) => String(f).replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9ñ]+/).filter(Boolean);
// Renglones que sacan un archivo de la lista blanca: algo que ya no es solo «cómo se ve» (leer o escribir datos, cambiar quién entra, red, secretos).
export const SENALES_DISENO = Object.freeze([
  [/(["'])use (server|client)\1/, "«use server/use client»"],
  [/["'`][^"'`]*(@\/lib\/|\/lib\/|acciones|next\/headers|next\/server|server-only|@tolatino\/(?!ui\b))[^"'`]*["'`]/, "un import de lib/, acciones, la base o el servidor"],
  [/\bawait\b|\bfetch\s*\(|XMLHttpRequest|sendBeacon|new\s+(WebSocket|EventSource)\b/, "una espera o una llamada de red (await/fetch)"],
  [/\b(cookies|headers|redirect|permanentRedirect|notFound|unauthorized|forbidden)\s*\(|document\.cookie|localStorage|sessionStorage/, "cookies, cabeceras, redirecciones o almacenamiento del navegador"],
  [/\bprocess\.env\b|dangerouslySetInnerHTML|\beval\s*\(|new\s+Function\b|<script\b|next\/script/, "secretos, HTML crudo o guiones"],
  [/\bformAction\b|\baction=\{/, "un formulario conectado a una acción"],
  [/\bsql\s*`|\btx\s*\(/, "una consulta a la base"],
  [/@import\b|url\(\s*["']?(https?:)?\/\//, "un recurso de fuera (estilos o fuentes de otro sitio)"],
]);
const SIN_RENGLONES = /\.(png|webp|md)$/;
/** Por qué un archivo NO es de diseño ("" si lo es). */
export function porQueNoDiseno(f) {
  if (typeof f !== "string" || !f) return "un nombre de archivo vacío";
  if (casa(NUNCA_DISENO, f)) return `${f} nunca es de diseño (lib/, api/, route, acciones, page/layout, migraciones, scripts, infra, .github, guardianes o pruebas)`;
  if (!casa(DISENO, f)) return `${f} no está en la lista blanca de diseño`;
  const p = palabrasDe(f).find((x) => PALABRAS_NO.has(x));
  if (p) return `${f} lleva «${p}» en la ruta (dinero, cuenta, permisos o datos personales)`;
  return "";
}
export const esDiseno = (f) => porQueNoDiseno(f) === "";
const VIGILADAS = Object.freeze(["herramientas", "despliegue", "sensible"]);

/* 24 nov · La vía rápida de código (decisión AV, aprobada por el fundador): el código que no toca dinero, permisos, datos personales, migraciones,
   el despliegue ni el CI sube como los ajustes (sin corrida previa del CI) con tipos + guardianes + textos Y las pruebas de lo tocado corridas
   aquí, contra el servidor de desarrollo de este árbol, con un tope. Una entrega la gana cuando TODOS sus archivos que no son documentos de
   trabajo caen en la lista blanca CODIGO, ninguno en NUNCA_CODIGO (ni en SENSIBLE, DESPLIEGUE o HERRAMIENTAS) ni lleva una palabra de
   PALABRAS_NO_DISENO en la ruta, la entrega no tiene ninguna clase vigilada (las señales de los renglones ya la hacen «sensible»), se pudieron
   leer los renglones de cada archivo de código, y lo dicen las listas de la cabeza Y las de origin/main (si la de main no conoce «codigo», no
   hay vía rápida de código). Si además es «diseno», sigue siendo «diseno» (sin pruebas locales). Cualquier duda = camino normal. Por qué cada
   pieza:
   - apps/web y packages/ui: la app y sus piezas; lo sensible de ahí ya lo sacan SENSIBLE, las señales de los renglones y las palabras de la ruta
     (más estricto que la letra de AV: «cuenta», «sesion», «permiso», «verificar»… también sacan una ruta de código).
   - pruebas/e2e/*.cjs|mjs y pruebas/alreves/*.cjs sueltas: la prueba nueva viaja con su código (pruebas/lib, el corredor y el reparto no: son
     HERRAMIENTAS).
   - Nunca: la base, infra, services, scripts, semgrep, .github y guardianes; las dependencias (package.json, pnpm-lock.yaml, pnpm-workspace.yaml,
     .npmrc: la cadena de suministro); los .env*; lo que el navegador ejecuta tal cual desde apps/web/public (cualquier .js/.mjs/.cjs: los
     service workers) y .well-known (los enlaces de las apps); y la configuración de la raíz de apps/web y de packages/ui (tsconfig, postcss,
     next.config, middleware, instrumentation…). Guardián subidaConHerramienta (sección 9); al revés: alrevesSubir.
   24 nov (revisión de 31e2974: quitar la comprobación del canje en lib/cupones.ts o abrir frame-ancestors en lib/csp.ts ganaba «codigo») · Más
   estrecho, y ante cualquier duda camino normal:
   - apps/web/lib/ FUERA, salvo la lista cerrada LIB_CODIGO (módulos de solo texto que el guardián comprueba inofensivos en el archivo ENTERO).
   - Nunca acciones*, route, .sql, migraciones, packages/ui/scripts, ni nada de apps/web/public que no sea una imagen o una fuente (png, jpg,
     webp, avif, woff2; el svg no: puede llevar guion), ni un enlace simbólico (modo 120000) o un submódulo.
   - Las señales (SENALES) se miran en el archivo ENTERO de la cabeza, no solo en los renglones (una escritura partida en varios renglones
     también), y un renglón QUITADO que era una comprobación (SENALES_QUITADAS) la saca.
   - De pruebas/e2e y pruebas/alreves, solo archivos NUEVOS (A): cambiar o borrar una prueba que ya existe es camino normal. */
export const CODIGO = Object.freeze([/^apps\/web\//, /^packages\/ui\//, /^pruebas\/e2e\/[^/]+\.(cjs|mjs)$/, /^pruebas\/alreves\/[^/]+\.cjs$/, ...DISENO]);
// Los módulos de apps/web/lib que sí pueden ir por la vía rápida de código: solo texto, sin imports, sin red, sin base, sin secretos (guardián
// subidaConHerramienta, sobre el archivo entero; y clases() vuelve a mirar SENALES_LIB en la cabeza de cada entrega).
export const LIB_CODIGO = Object.freeze(["apps/web/lib/nombre.ts"]);
const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const NUNCA_CODIGO = Object.freeze([
  /^\.github\//, /^packages\/db\//, /^infra\//, /^services\//, /^scripts\//, /^semgrep\//, /^guardianes\//,
  /(^|\/)(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|\.npmrc)$/, /(^|\/)\.env[^/]*$/,
  /^apps\/web\/public\/(?!.*\.(png|jpe?g|webp|avif|woff2)$)/,
  new RegExp(`^apps\\/web\\/lib\\/(?!(${LIB_CODIGO.map((f) => escRe(f.slice("apps/web/lib/".length))).join("|") || "(?!)"})$)`),
  /(^|\/)(acciones[^/]*|route)\.[jt]sx?$/, /\.sql$/, /(^|\/)migraciones?\//,
  /^packages\/ui\/scripts\//,
  /^(apps\/web|packages\/ui)\/[^/]+$/,
  /^pruebas\/(?!(e2e\/[^/]+\.(cjs|mjs)|alreves\/[^/]+\.cjs|visual\/.*\.png)$)/,
]);
// Lo que un módulo de LIB_CODIGO no puede llevar en ningún renglón (además de SENALES).
export const SENALES_LIB = Object.freeze([
  [/(["'])use (server|client)\1/, "«use server/use client»"],
  [/\bimport\b|\brequire\s*\(/, "un import"],
  [/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource/, "una llamada de red"],
  [/\b(cookies|headers)\s*\(|document\.cookie/, "cookies o cabeceras"],
  [/\bcrypto\b|\bstripe\b|\bsms\b|\btwilio\b|process\.env|\beval\s*\(|new\s+Function\b/i, "crypto, Stripe, SMS, secretos o eval"],
  [/\bsql\s*`|\btx\s*\(|\bawait\b/, "una consulta o una espera"],
]);
// Un renglón QUITADO con esto era una comprobación (quién entra, permisos, un límite): quitarla va por el camino normal.
export const SENALES_QUITADAS = Object.freeze([
  [/\b(redirect|permanentRedirect|notFound|unauthorized|forbidden)\s*\(|\bthrow\b|\bexigir\w*|\bpermiso|\bpuede\w*\s*\(|\brol(es)?\b|\bsesion\b|frame-ancestors|Content-Security-Policy/i, "una comprobación (redirect, notFound, throw, permisos, sesión o CSP)"],
]);
const MODOS_BIEN = new Set(["100644", "100755", "000000"]);
/** Por qué un archivo NO es de la vía rápida de código ("" si lo es). */
export function porQueNoCodigo(f) {
  if (typeof f !== "string" || !f) return "un nombre de archivo vacío";
  if (casa(NUNCA_CODIGO, f)) return `${f} nunca es de la vía rápida de código (la base, migraciones, .sql, infra, services, scripts, semgrep, .github, guardianes, dependencias, .env, lib/ fuera de LIB_CODIGO, acciones, route, lo de public que no es imagen ni fuente o la configuración de la app)`;
  for (const [k, re] of [["herramientas", HERRAMIENTAS], ["despliegue", DESPLIEGUE], ["sensible", SENSIBLE]]) if (casa(re, f)) return `${f} es «${k}»`;
  if (!casa(CODIGO, f)) return `${f} no está en la lista blanca de código`;
  const p = palabrasDe(f).find((x) => PALABRAS_NO.has(x));
  if (p) return `${f} lleva «${p}» en la ruta (dinero, cuenta, permisos o datos personales)`;
  return "";
}
export const esCodigo = (f) => porQueNoCodigo(f) === "";

/** Las clases de una entrega (solo suman). renglones: { archivo: [renglones añadidos o quitados] }. info (para la vía rápida de código; sin él no
    hay «codigo»): { estados: { archivo: "A"|"M"|"D"… } (git diff --name-status), modos: { archivo: [antes, después] } (git diff --raw),
    textos: { archivo: el archivo entero en la cabeza }, quitados: { archivo: [renglones quitados] } }. */
export function clases(archivos, renglones = {}, info = null) {
  const cl = new Set(), motivos = [];
  const lista = Array.isArray(archivos) ? archivos.filter((f) => typeof f === "string" && f) : [];
  const soloDocumentos = veredicto(lista) === "documentos";
  const docs = lista.filter((f) => DOC.has(f));
  if (docs.length) { cl.add("documentos"); motivos.push(`documentos: ${docs.join(", ")}`); }
  const de = (nombre, re) => { const fs = lista.filter((f) => casa(re, f)); if (fs.length) { cl.add(nombre); motivos.push(`${nombre}: ${fs.slice(0, 6).join(", ")}${fs.length > 6 ? ` (+${fs.length - 6})` : ""}`); } };
  de("herramientas", HERRAMIENTAS);
  de("despliegue", DESPLIEGUE);
  de("sensible", SENSIBLE);
  for (const [f, ls] of Object.entries(renglones ?? {})) {
    // Las señales miran el código del producto y de la máquina: no los documentos, ni las pruebas ni los guardianes (que escriben SQL a propósito).
    if (DOC.has(f) || /\.md$/.test(f) || /^(pruebas|guardianes|docs)\//.test(f) || !Array.isArray(ls)) continue;
    for (const [re, que] of SENALES) {
      const l = ls.find((x) => re.test(String(x)));
      if (l !== undefined) { cl.add("sensible"); motivos.push(`sensible por señal: ${que} en ${f} («${String(l).trim().slice(0, 80)}»)`); break; }
    }
  }
  const otros = lista.filter((f) => !DOC.has(f)).length;
  const github = lista.some((f) => f.startsWith(".github/"));
  const alrevesEntero = lista.some((f) => casa(AL_REVES_ENTERO, f));
  // La vía rápida de diseño (AL): el primer motivo que la saca basta, con su archivo.
  let noDiseno = "";
  const codigo = lista.filter((f) => !DOC.has(f));
  if (!codigo.length) noDiseno = soloDocumentos ? "solo documentos de trabajo (van por su propio camino)" : "no hay archivos";
  for (const f of codigo) { if (noDiseno) break; noDiseno = porQueNoDiseno(f); }
  if (!noDiseno) { const v = VIGILADAS.find((k) => cl.has(k)); if (v) noDiseno = `la entrega es «${v}» (${motivos.find((m) => m.startsWith(v) || m.startsWith(`${v} por señal`)) ?? v})`; }
  if (!noDiseno && github) noDiseno = "toca .github/";
  for (const f of codigo) {
    if (noDiseno) break;
    if (SIN_RENGLONES.test(f)) continue;
    const ls = renglones?.[f];
    if (!Array.isArray(ls)) { noDiseno = `sin los renglones cambiados de ${f}: no se puede mirar`; break; }
    for (const [re, que] of SENALES_DISENO) {
      const l = ls.find((x) => re.test(String(x)));
      if (l !== undefined) { noDiseno = `señal: ${que} en ${f} («${String(l).trim().slice(0, 80)}»)`; break; }
    }
  }
  const diseno = !noDiseno;
  if (diseno) { cl.add("diseno"); motivos.push(`diseno: ${codigo.slice(0, 6).join(", ")}${codigo.length > 6 ? ` (+${codigo.length - 6})` : ""}`); }
  // La vía rápida de código (AV): su lista blanca, las mismas dudas que diseño (cada archivo de código con sus renglones) y sin mirar SENALES_DISENO
  // (el código puede leer datos, esperar y llamar a la red); las SENALES ya la hicieron «sensible» arriba.
  let noCodigo = "";
  if (!codigo.length) noCodigo = soloDocumentos ? "solo documentos de trabajo (van por su propio camino)" : "no hay archivos";
  for (const f of codigo) { if (noCodigo) break; noCodigo = porQueNoCodigo(f); }
  if (!noCodigo) { const v = VIGILADAS.find((k) => cl.has(k)); if (v) noCodigo = `la entrega es «${v}» (${motivos.find((m) => m.startsWith(v) || m.startsWith(`${v} por señal`)) ?? v})`; }
  if (!noCodigo && github) noCodigo = "toca .github/";
  for (const f of codigo) { if (noCodigo) break; if (!SIN_RENGLONES.test(f) && !Array.isArray(renglones?.[f])) noCodigo = `sin los renglones cambiados de ${f}: no se puede mirar`; }
  if (!noCodigo) noCodigo = porQueNoCodigoEntero(codigo, renglones, info);
  const deCodigo = !noCodigo;
  if (deCodigo && !diseno) { cl.add("codigo"); motivos.push(`codigo: ${codigo.slice(0, 6).join(", ")}${codigo.length > 6 ? ` (+${codigo.length - 6})` : ""}`); }
  return { clases: [...cl].sort(), soloDocumentos, otros, github, alrevesEntero, motivos, diseno, noDiseno, codigo: deCodigo, noCodigo };
}

/** Lo que la vía rápida de código mira más allá de las rutas (revisión de 31e2974): el estado y el modo de cada archivo (solo pruebas NUEVAS; ningún
    enlace simbólico ni submódulo), las señales en el archivo ENTERO de la cabeza (y en los renglones juntos: una escritura partida en varios),
    SENALES_LIB en los módulos de LIB_CODIGO y los renglones quitados que eran una comprobación. Sin esa información, no ("" si vale). */
export function porQueNoCodigoEntero(codigo, renglones, info) {
  if (!info || typeof info !== "object") return "sin el estado, el modo y el archivo entero de cada archivo: no se puede mirar (cualquier duda = camino normal)";
  for (const f of codigo) {
    const est = String(info.estados?.[f] ?? "");
    if (!/^[AMD]$/.test(est)) return `sin el estado de ${f} en git diff --name-status (${est || "ninguno"}): no se puede mirar`;
    const md = info.modos?.[f];
    if (!Array.isArray(md) || md.length !== 2) return `sin el modo de ${f} en git diff --raw: no se puede mirar`;
    if (md.some((x) => !MODOS_BIEN.has(String(x)))) return `${f} es un enlace simbólico o un submódulo (modo ${md.join(" → ")}): nunca es de la vía rápida de código`;
    if (/^pruebas\/(e2e|alreves)\//.test(f) && est !== "A") return `${f} ${est === "D" ? "borra" : "cambia"} una prueba que ya existe: solo las pruebas NUEVAS viajan por la vía rápida de código`;
    if (SIN_RENGLONES.test(f) || /^pruebas\//.test(f)) continue;
    const entero = est === "D" ? "" : info.textos?.[f];
    if (typeof entero !== "string") return `sin el archivo entero de ${f} en la cabeza: no se puede mirar`;
    const juntos = (renglones?.[f] ?? []).join("\n");
    const senales = LIB_CODIGO.includes(f) ? [...SENALES, ...SENALES_LIB] : SENALES;
    for (const [re, que] of senales) {
      for (const [donde, t] of [["el archivo entero", entero], ["los renglones cambiados", juntos]]) {
        const m = re.exec(t);
        if (m) return `señal: ${que} en ${donde} de ${f} («${m[0].replace(/\s+/g, " ").slice(0, 80)}»)`;
      }
    }
    if (!Array.isArray(info.quitados?.[f])) return `sin los renglones quitados de ${f}: no se puede mirar`;
    const q = info.quitados[f].map(String);
    for (const [re, que] of SENALES_QUITADAS) { const l = q.find((x) => re.test(x)); if (l !== undefined) return `quita ${que} en ${f} («${l.trim().slice(0, 80)}»)`; }
  }
  return "";
}

/** Las clases de la cabeza (c) juzgadas también con las de origin/main (c2; null si no se pudo): manda lo más estricto. Las vigiladas se suman;
    las que AFLOJAN, «diseno» y «codigo» (AV), solo quedan si las dos la dan y la unión no tiene ninguna vigilada. Si las dos dan diseño, diseño
    (sin pruebas locales); si no, código si las dos lo dan. */
export function combinar(c, c2, sinMain = "no pude juzgarla con las listas de origin/main") {
  const union = [...new Set([...(c?.clases ?? []), ...(c2?.clases ?? [])])].filter((k) => k !== "diseno" && k !== "codigo");
  let noDiseno = "";
  if (!c?.diseno) noDiseno = c?.noDiseno || "la cabeza no la da por diseño";
  else if (!c2) noDiseno = `${sinMain} (cualquier duda = no es diseño)`;
  else if (c2.diseno === undefined) noDiseno = "la herramienta de origin/main todavía no tiene la vía rápida de diseño: manda lo más estricto (camino normal)";
  else if (!c2.diseno) noDiseno = `con las listas de origin/main no es diseño: ${c2.noDiseno || "sin motivo"}`;
  else if (union.some((k) => VIGILADAS.includes(k)) || c.github || c2.github) noDiseno = `la entrega es «${union.find((k) => VIGILADAS.includes(k)) ?? "herramientas"}» con alguna de las dos listas`;
  const diseno = !noDiseno;
  let noCodigo = "";
  if (!c?.codigo) noCodigo = c?.noCodigo || "la cabeza no la da por código";
  else if (!c2) noCodigo = `${sinMain} (cualquier duda = camino normal)`;
  else if (c2.codigo === undefined) noCodigo = "la herramienta de origin/main todavía no tiene la vía rápida de código: manda lo más estricto (camino normal)";
  else if (!c2.codigo) noCodigo = `con las listas de origin/main no es código de la vía rápida: ${c2.noCodigo || "sin motivo"}`;
  else if (union.some((k) => VIGILADAS.includes(k)) || c.github || c2.github) noCodigo = `la entrega es «${union.find((k) => VIGILADAS.includes(k)) ?? "herramientas"}» con alguna de las dos listas`;
  const codigo = !noCodigo;
  return { ...c, clases: (diseno ? [...union, "diseno"] : codigo ? [...union, "codigo"] : union).sort(), soloDocumentos: !!(c?.soloDocumentos && (c2 ? c2.soloDocumentos : true)), github: !!(c?.github || c2?.github),
    alrevesEntero: !!(c?.alrevesEntero || c2?.alrevesEntero), motivos: [...new Set([...(c?.motivos ?? []), ...(c2?.motivos ?? [])])].filter((m) => (diseno || !m.startsWith("diseno:")) && ((codigo && !diseno) || !m.startsWith("codigo:"))),
    diseno, noDiseno, disenoCabeza: !!c?.diseno, codigo, noCodigo, codigoCabeza: !!c?.codigo };
}

/* 24 nov · La vía rápida de código (decisión AV) queda APAGADA. No se puede hacer segura con un alcance útil: tras dos revisiones, un page.tsx nuevo
   que lee y pinta datos personales, o un cambio de permiso en una página, seguían ganando «codigo»; y medido sobre los 40 últimos cambios de la app,
   ninguno la habría ganado con las reglas estrictas. La velocidad sale del CI más rápido, no de saltarse la dirigida. Con false, exigencias nunca da
   la vía rápida de código: todo código va por el camino normal. Las listas, las señales, pruebasAqui y el freno con main en rojo se quedan con sus
   casos por si un día se enciende. Encenderla (true) necesita una decisión NUEVA del fundador. Guardián subidaConHerramienta; al revés: alrevesSubir. */
export const VIA_RAPIDA_CODIGO = false;
export const APAGADA_CODIGO = "vía rápida de código: APAGADA (AV, 24 nov): todo el código va por el camino normal; encenderla necesita una decisión nueva del fundador";

/** Lo que exige una entrega según sus clases. sinViaRapida (--sin-via-rapida) fuerza el camino normal aunque sea de diseño o de código.
    main: el estado de main (estadoDeMain; null = sin mirar, como en --plan). local: la cuenta de las pruebas de lo tocado (estimarLocal).
    viaRapidaCodigo: VIA_RAPIDA_CODIGO (apagada); los casos lo ponen en true para probar la lógica que queda guardada. */
export function exigencias(c, { sinViaRapida = false, main = null, local = null, viaRapidaCodigo = VIA_RAPIDA_CODIGO } = {}) {
  if (c.soloDocumentos) return { locales: ["guardianes"], corrida: "ninguna", mainPrimero: false };
  // Vía rápida de diseño (AL): sin corrida previa; tipos, guardianes y textos aquí. Sin build local (decisión AR, 24 nov): la app se construía tres
  // veces (aquí 171 s, en el servidor y en el CI de main); la del servidor es la compuerta (deploy.sh sale ANTES de recrear si la imagen no se
  // construye: el sandbox sigue con lo de antes) y la del CI la vuelve a mirar. Las pruebas de punta a punta y al revés corren DESPUÉS, en la
  // corrida del push a main. Nunca con una clase vigilada ni con .github/ (se vuelve a mirar aquí). Con main en rojo, diseño sigue (AN): se avisa.
  if (c.diseno === true && !sinViaRapida && !c.github && !c.clases.some((k) => VIGILADAS.includes(k)) && c.clases.includes("diseno"))
    return { locales: ["tipos", "guardianes", "textos"], corrida: "despues", mainPrimero: false };
  // Vía rápida de código (AV): lo mismo que diseño Y las pruebas de lo tocado aquí, antes de empujar. Nunca con main en rojo (ni sin saberlo),
  // nunca por encima del tope, nunca sin ninguna prueba de lo tocado. Si no, camino normal y se dice por qué (noRapida).
  let noRapida = "";
  if (c.codigo === true && !c.github && !c.clases.some((k) => VIGILADAS.includes(k)) && c.clases.includes("codigo")) {
    noRapida = viaRapidaCodigo !== true ? APAGADA_CODIGO : sinViaRapida ? "--sin-via-rapida fuerza el camino normal" : frenoDeCodigo({ main, local });
    if (!noRapida) return { locales: ["tipos", "guardianes", "textos"], corrida: "despues", mainPrimero: false, pruebasAqui: true };
  }
  return { locales: ["tipos", "guardianes", "textos"], corrida: c.github ? "completa" : "dirigida", mainPrimero: c.clases.includes("despliegue"), ...(noRapida ? { noRapida } : {}) };
}

/** Por qué una entrega de código NO sale por la vía rápida aunque su clase lo permita ("" si sale): main que no está en verde (rojo, o sin saber:
    cualquier duda = camino normal), o las pruebas de lo tocado sin contar, ninguna, o más que el tope. */
export function frenoDeCodigo({ main, local }) {
  if (main?.estado !== "verde") return main?.estado === "rojo" ? `${main.motivo}: primero se arregla; esto va por el camino normal (AV)` : `no sé si main está en verde (${main?.motivo ?? "sin mirar"}): cualquier duda = camino normal (AV)`;
  if (!local) return "sin la cuenta de las pruebas de lo tocado: cualquier duda = camino normal";
  if (!local.ok) return `${local.motivo}: camino normal`;
  return "";
}

/** El estado de main (revisión de 31e2974: lo más estricto). La corrida MÁS NUEVA de ci.yml en main de un push o de la programada, terminada o no
    (se piden sin status=completed). «rojo» si terminó en failure (también la programada). «verde» solo si terminó en success, en su PRIMER intento
    (AG) y de origin/main o de un ancestro que difiere solo en documentos de trabajo (cubre(sha), que da quien llama; sin él, solo el mismo sha).
    3 dic · «rojo» también si terminó «cancelled» (con un trabajo rojo, o a mano: en main la concurrencia no cancela una que corre).
    Cualquier otra cosa (sin terminar, otro intento, de otro commit, ninguna, la API sin responder) es «duda». */
export function estadoDeMain(corridas, { repo = REPO, shaMain = null, cubre = null } = {}) {
  const r = (Array.isArray(corridas) ? [...corridas] : []).sort((a, b) => Number(b?.id) - Number(a?.id))
    .find((x) => x && x.path === ".github/workflows/ci.yml" && (x.event === "push" || x.event === "schedule") && x.head_branch === "main" && x.repository?.full_name === repo);
  if (!r) return { estado: "duda", motivo: "no encuentro ninguna corrida de ci.yml de main (push o programada)" };
  const de = `${r.event === "schedule" ? "la programada" : "la del push"} ${r.id}, ${String(r.head_sha).slice(0, 12)}`;
  if (r.status !== "completed") return { estado: "duda", id: r.id, sha: r.head_sha, motivo: `la corrida más nueva de main (${de}) no terminó (${r.status})` };
  if (r.conclusion === "failure") return { estado: "rojo", id: r.id, sha: r.head_sha, motivo: `main está en rojo (corrida ${r.id}${r.event === "schedule" ? ", la programada" : ""})` };
  // 3 dic · Una corrida cancelada con un trabajo rojo (o a mano) termina «cancelled». En main la concurrencia no cancela una corrida que corre
  // (cancel-in-progress solo fuera de main; solo reemplaza a una EN ESPERA, que nunca es la más nueva): la más nueva de main cancelada es roja,
  // nunca duda. (El corte al primer rojo en ci.yml quedó aparcado: hoy no hay vigía.)
  if (r.conclusion === "cancelled") return { estado: "rojo", id: r.id, sha: r.head_sha, motivo: `main está en rojo (corrida ${r.id}${r.event === "schedule" ? ", la programada" : ""} cancelada)` };
  if (r.conclusion !== "success") return { estado: "duda", id: r.id, sha: r.head_sha, motivo: `la corrida más nueva de main (${de}) terminó ${r.conclusion}` };
  if (Number(r.run_attempt) !== 1) return { estado: "duda", id: r.id, sha: r.head_sha, motivo: `la corrida más nueva de main (${de}) salió verde en el intento ${r.run_attempt ?? "?"}: solo vale el primero (AG)` };
  // Revisión de 6eb4c17 · Otra corrida del MISMO commit que salió roja (el push rojo y después la programada verde) no se borra: una segunda pasada
  // en verde no es verde (AG).
  const roja = (Array.isArray(corridas) ? corridas : []).find((x) => x && x !== r && x.path === ".github/workflows/ci.yml" && (x.event === "push" || x.event === "schedule") && x.head_branch === "main"
    && x.repository?.full_name === repo && x.head_sha === r.head_sha && x.status === "completed" && x.conclusion !== "success" && x.conclusion !== "skipped");
  if (roja) return { estado: "duda", id: r.id, sha: r.head_sha, motivo: `la corrida verde más nueva de main (${de}) es del mismo commit que ${roja.event === "schedule" ? "la programada" : "el push"} ${roja.id}, que terminó ${roja.conclusion}: otra pasada en verde no lo borra (AG)` };
  const vale = typeof cubre === "function" ? (() => { try { return cubre(r.head_sha) === true; } catch { return false; } })() : !!shaMain && r.head_sha === shaMain;
  if (!vale) return { estado: "duda", id: r.id, sha: r.head_sha, motivo: `la corrida verde más nueva de main (${de}) no es de origin/main${shaMain ? ` (${String(shaMain).slice(0, 12)})` : ""} ni de un ancestro que difiera solo en documentos de trabajo` };
  return { estado: "verde", id: r.id, sha: r.head_sha };
}

/* Las pruebas de lo tocado, aquí (AV): el tope. Con pruebas/reparto.json › seg (lo medido en el CI), una prueba sin medir cuenta 60 s, todo por
   1,5 (el servidor de desarrollo compila al primer pedido) y, si corre alguna al revés, las dos pasadas reales de guardianes de su carril (~150 s). */
export const TOPE_LOCAL = Object.freeze({ pruebas: 25, seg: 600, sinMedir: 60, factor: 1.5, carrilAlReves: 150 });
const segDe = (t, seg, tope) => Math.round((Number.isFinite(seg?.[t.nombre]) ? seg[t.nombre] : tope.sinMedir) * tope.factor);

/** ¿Las pruebas de lo tocado (la misma selección que la dirigida) caben en el tope? → { ok, motivo, n, seg, lista: [{ nombre, carril, por, s }] }.
    Sin ninguna, no (una entrega de código sin ninguna prueba de lo tocado va por el camino normal: cualquier duda). */
export function estimarLocal(pruebas, seg = {}, tope = TOPE_LOCAL, archivos = []) {
  const lista = (pruebas ?? []).map((t) => ({ nombre: t.nombre, carril: t.carril, por: t.por ?? [], s: segDe(t, seg, tope) }));
  const total = lista.reduce((a, t) => a + t.s, 0) + (lista.some((t) => t.carril === "alreves") ? tope.carrilAlReves : 0);
  // Revisión de 31e2974 · Si la entrega toca la app (apps/web) o sus piezas (packages/ui), al menos una prueba de punta a punta las mira de verdad;
  // con solo al revés (que miran guardianes) no se sabe si la pantalla sirve.
  const app = (archivos ?? []).find((f) => /^(apps\/web|packages\/ui)\//.test(String(f)));
  let motivo = "";
  if (!lista.length) motivo = "ninguna prueba nombra lo tocado: no hay pruebas de lo tocado que correr aquí (la prueba nueva puede viajar con su código)";
  else if (app && !lista.some((t) => t.carril === "e2e")) motivo = `toca ${app} y ninguna prueba de punta a punta lo nombra (solo al revés): no se sabe si la app sirve`;
  else if (lista.length > tope.pruebas || total > tope.seg) motivo = `${lista.length} prueba(s), ~${Math.ceil(total / 60)} min: más que el tope (${tope.pruebas} pruebas y ${tope.seg / 60} min en el servidor de desarrollo)`;
  return { ok: !motivo, motivo, n: lista.length, seg: total, lista };
}

/** Antes de --dirigida y --repaso: lo que se corre aquí, dentro del tope. Primero las de «primero» (las rojas de R1), luego las cambiadas, luego las
    más cortas; las que no caben quedan solo para el CI. → { correr, soloCI, seg }. */
export function recortarLocal(pruebas, seg = {}, { primero = [] } = {}, tope = TOPE_LOCAL) {
  // arreglo-t7 (revisión de Fable) · Las que SOLO entran a la ruta de una pantalla cambiada (rango 3) van después de las que nombran el archivo (2):
  // en /admin y /panel la ruta trae ~140 y, por más cortas, dejaban «solo en el CI» a las que nombran el archivo (la roja temprana de AY).
  const soloRuta = (t) => { const p = t.por ?? []; return p.length > 0 && p.every((x) => /^entra a \//.test(x)); };
  const rango = (t) => (primero.includes(t.nombre) ? 0 : (t.por ?? []).includes("cambiada") ? 1 : soloRuta(t) ? 3 : 2);
  const orden = estimarLocal(pruebas, seg, tope).lista.map((t, i) => ({ ...t, i })).sort((a, b) => rango(a) - rango(b) || (rango(a) >= 2 ? a.s - b.s : 0) || a.i - b.i);
  const correr = [], soloCI = [];
  let total = 0, conAlReves = false;
  for (const t of orden) {
    const mas = t.s + (t.carril === "alreves" && !conAlReves ? tope.carrilAlReves : 0);
    if (correr.length < tope.pruebas && total + mas <= tope.seg) { correr.push(t); total += mas; conAlReves ||= t.carril === "alreves"; }
    else soloCI.push(t);
  }
  return { correr, soloCI, seg: total };
}

/** 29 nov · Una migración que redefine una función («create or replace function X(») cambia lo que miran las pruebas que la nombran, aunque no nombren
    el archivo de la migración (alreves5b inyectaba su defecto en la 0244; la 0246 redefinió com_votes_antes y nadie lo vio). Por cada migración tocada
    (packages/db/migrations/*.sql) y cada función X que define: (a) las pruebas «al revés» que nombran X; (b) las que nombran el archivo de la última
    definición de X ANTES de esta migración. migr = { texto(f): el texto de la migración, antes(X, f): el archivo con la última definición de X anterior a f
    (o null) }; buscar(aguja): las pruebas que contienen esa aguja. → [{ prueba, por }] (cada una con su motivo en una línea). */
export const RE_MIGRACION = /^packages\/db\/migrations\/[^/]+\.sql$/;
export function funcionesDe(texto) {
  const out = new Set();
  for (const m of String(texto ?? "").matchAll(/\bcreate\s+(?:or\s+replace\s+)?function\s+(?:"?[a-z_][\w]*"?\.)?"?([a-z_][\w]*)"?\s*\(/gi)) out.add(m[1].toLowerCase());
  return [...out];
}
/** 3 dic · Las columnas con nombre de nota o motivo (reason, *_reason, note, *_note, notes, motivo, *_motivo, nota, *_nota, notas: la misma regla que ES_NOTA de
    apps/web/lib/datos/mapa.ts, que clasifica cada una en «notas» de packages/db/mapa-de-datos.json) que una migración crea: `alter table T … add column C` y las
    columnas de `create table T (…)`. Sin comentarios ni textos entre comillas. → [{ tabla, columna }] (sin repetir). */
export const RE_COLUMNA_NOTA = /(^|_)(reason|note|notes|motivo|nota|notas)$/;
/** Quita comentarios (-- y /* *​/ anidados) y textos entre comillas simples en UNA sola pasada que sigue las comillas: un «--» dentro de un texto no es un comentario, ni un
    «'» dentro de un comentario abre un texto. Los textos quedan como '' y los identificadores entre comillas dobles se conservan. */
const DOLAR = /^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/;
export function sinComentariosNiTextos(t) {
  const n = t.length;
  let o = "", i = 0;
  while (i < n) {
    const c = t[i], d = t[i + 1];
    if (c === "-" && d === "-") { while (i < n && t[i] !== "\n") i++; o += " "; }
    else if (c === "/" && d === "*") {
      let h = 1; i += 2;
      while (i < n && h) { if (t[i] === "/" && t[i + 1] === "*") { h++; i += 2; } else if (t[i] === "*" && t[i + 1] === "/") { h--; i += 2; } else i++; }
      o += " ";
    } else if (c === "'") {
      i++;
      while (i < n) { if (t[i] === "'") { if (t[i + 1] === "'") { i += 2; continue; } break; } i++; }
      i++; o += "''";
    } else if (c === "$" && DOLAR.test(t.slice(i, i + 64)) && t.indexOf(DOLAR.exec(t.slice(i, i + 64))[0], i + 1) > i) {
      // $tag$…$tag$ (y $$…$$): su contenido se sigue leyendo como SQL (un do $$ … alter table … add column … $$ cuenta), pero se limpia APARTE: un apóstrofo suelto dentro no abre un texto que se coma lo que sigue.
      const ab = DOLAR.exec(t.slice(i, i + 64))[0], cierre = t.indexOf(ab, i + ab.length);
      o += ab + sinComentariosNiTextos(t.slice(i + ab.length, cierre)) + ab; i = cierre + ab.length;
    } else if (c === '"') { let j = i + 1; while (j < n && t[j] !== '"') j++; o += t.slice(i, j + 1); i = j + 1; }
    else { o += c; i++; }
  }
  return o;
}
// [esquema.]tabla: se toma la tabla (una migración puede decir «alter table app.foo»).
const TABLA_SQL = '(?:"?[a-z_][a-z0-9_]*"?\\s*\\.\\s*)?"?([a-z_][a-z0-9_]*)"?';
const PALABRA_DE_RESTRICCION = /^(constraint|primary|foreign|unique|check|exclude)$/i;
export function columnasDeNota(texto) {
  const t = sinComentariosNiTextos(String(texto ?? "")), out = new Map();
  const ver = (tabla, col) => { if (RE_COLUMNA_NOTA.test(col)) out.set(`${tabla}.${col}`, { tabla, columna: col }); };
  for (const m of t.matchAll(new RegExp(`\\balter\\s+table\\s+(?:if\\s+exists\\s+)?(?:only\\s+)?${TABLA_SQL}([^;]*)`, "gi"))) {
    const tabla = m[1].toLowerCase();
    // add [column] [if not exists] C   (sin «column» no puede ser constraint, primary, unique, foreign, check ni exclude)
    for (const c of m[2].matchAll(/\badd\s+(column\s+)?(?:if\s+not\s+exists\s+)?"?([a-z_][a-z0-9_]*)"?/gi)) if (c[1] || !PALABRA_DE_RESTRICCION.test(c[2])) ver(tabla, c[2].toLowerCase());
    // rename [column] A to C   (la columna que se llama C después)
    for (const c of m[2].matchAll(/\brename\s+(?:column\s+)?"?[a-z_][a-z0-9_]*"?\s+to\s+"?([a-z_][a-z0-9_]*)"?/gi)) ver(tabla, c[1].toLowerCase());
  }
  for (const m of t.matchAll(new RegExp(`\\bcreate\\s+(?:unlogged\\s+|temp(?:orary)?\\s+)?table\\s+(?:if\\s+not\\s+exists\\s+)?${TABLA_SQL}\\s*\\(`, "gi"))) {
    let d = 1, cur = "";
    const defs = [];
    for (let i = m.index + m[0].length; i < t.length; i++) {
      const ch = t[i];
      if (ch === "(") d++; else if (ch === ")" && --d === 0) break;
      if (ch === "," && d === 1) { defs.push(cur); cur = ""; } else cur += ch;
    }
    defs.push(cur);
    for (const df of defs) {
      const mm = /^\s*"?([a-z_][a-z0-9_]*)"?\s+/i.exec(df);
      if (mm && !/^(constraint|primary|foreign|unique|check|like|exclude)$/i.test(mm[1])) ver(m[1].toLowerCase(), mm[1].toLowerCase());
    }
  }
  return [...out.values()];
}
/** Las pruebas que miran cada nota nueva: la de punta a punta que clasifica contra la base (nota9u2) y su al revés (alreves9u2). */
export const PRUEBAS_DE_NOTA = Object.freeze(["pruebas/e2e/nota9u2.cjs", "pruebas/alreves/alreves9u2.cjs"]);
export function porMigracion({ archivos = [], catalogo = [], buscar = () => [], migr = null }) {
  if (!migr) return [];
  const porArchivo = new Map(catalogo.filter((t) => t.carril === "alreves").map((t) => [t.archivo, t])), out = [];
  const hallar = (aguja) => { try { return buscar(aguja) ?? []; } catch { return []; } };
  for (const f of archivos.filter((x) => RE_MIGRACION.test(x))) {
    let texto = "";
    try { texto = migr.texto(f) ?? ""; } catch { texto = ""; }
    // 3 dic · Una migración que añade una columna de nota o motivo cambia lo que clasifica nota9u2 (y lo que cazan sus «al revés»): las dos van a la parte local.
    const nuevas = columnasDeNota(texto);
    if (nuevas.length) for (const a of PRUEBAS_DE_NOTA) { const t = catalogo.find((x) => x.archivo === a); if (t) out.push({ prueba: t, por: `${f.split("/").pop()} añade la columna de nota ${nuevas.map((c) => `${c.tabla}.${c.columna}`).slice(0, 3).join(", ")}${nuevas.length > 3 ? "…" : ""} (se clasifica en «notas» del mapa de datos)` }); }
    for (const x of funcionesDe(texto)) {
      for (const r of hallar(x)) { const t = porArchivo.get(r); if (t) out.push({ prueba: t, por: `nombra la función ${x}, que redefine ${f.split("/").pop()}` }); }
      let antes = null;
      try { antes = migr.antes(x, f) ?? null; } catch { antes = null; }
      if (antes) for (const r of hallar(antes)) { const t = porArchivo.get(r); if (t) out.push({ prueba: t, por: `nombra ${antes.split("/").pop()}, la última definición de ${x} antes de ${f.split("/").pop()}` }); }
      // 30 nov · y las DEMÁS definiciones anteriores (la 0138 y la 0183 definían featured_reglas antes de la 0260): una prueba que muta una definición más vieja
      // que la inmediata también deja de cazar. Solo las pruebas que nombran ese archivo; la función ya viene de esta migración (sin «tocados» masivos).
      let todas = [];
      try { todas = migr.todas?.(x, f) ?? []; } catch { todas = []; }
      for (const a of todas) if (a !== antes) for (const r of hallar(a)) { const t = porArchivo.get(r); if (t) out.push({ prueba: t, por: `nombra ${a.split("/").pop()}, una definición anterior de ${x} (la redefine ${f.split("/").pop()})` }); }
    }
  }
  return out;
}
/* 5 dic (decisión BF, punto 2) · «Lo tocado» que corre aquí incluye las suites al revés que nombran un archivo cambiado. Un commit cambió
   pruebas/lib/puertos.cjs: aquí solo corrió alrevesRepartoAdmin (la que nombraba otro archivo) y alreves9vc (que MUTA puertos.cjs) salió roja en el CI 20 min
   después. La regla (la fiable): fuera de apps/ y packages/ (esos ya entran por su aguja, agujaDe), una suite al revés entra si su texto trae la RUTA
   ENTERA del archivo cambiado («pruebas/lib/puertos.cjs», como la escribe en sus casos para mutarlo); el nombre suelto o una ruta relativa
   («../lib/entorno.cjs», que casi todas cargan) no cuenta. guardianes/run.mjs es la excepción: 210 de 220 suites lo nombran (lo corren), así que de él
   cuentan los GUARDIANES que cambiaron (las líneas del diff dentro de un método de «const guardianes = {», o en el comentario que lo precede) y entra la
   suite que nombra ese guardián entre comillas o tras «--solo » (agujasDeGuardian: «'idioma'», no la palabra suelta). Un cambio en run.mjs fuera de
   todo guardián (el corredor, los ayudantes) no elige ninguna: lo cubre «al revés» entero en el CI (AL_REVES_ENTERO). Los documentos de trabajo
   (DOCUMENTOS: LAUNCH, PROGRESS, REVISION…) tampoco: cambian en casi cada commit, una decena de suites los nombran y un push de solo documentos no corre
   «al revés» ni en el CI. Lo que no cabe en el tope queda solo para el CI, como siempre (recortarLocal). Guardián subidaConHerramienta (alRevesQueNombranLoTocado); al revés: alrevesSubir. */
export const RUTA_GUARDIANES = "guardianes/run.mjs";
const CABEZA_GUARDIAN = /^ {2}([A-Za-z_][A-Za-z0-9_]*)\(\) \{$/;
/** Las líneas de la CABEZA que toca un diff -U0: las añadidas o cambiadas y, de un borrado puro, la anterior y la siguiente. */
export function lineasDelDiff(texto) {
  const out = new Set();
  for (const m of String(texto ?? "").matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
    const c = Number(m[1]), n = m[2] === undefined ? 1 : Number(m[2]);
    if (n > 0) for (let i = c; i < c + n; i++) out.add(i);
    else { if (c > 0) out.add(c); out.add(c + 1); }
  }
  return [...out].sort((a, b) => a - b);
}
/** Los guardianes de guardianes/run.mjs (texto de la cabeza) a los que pertenecen esas líneas (1 = la primera): la del método «  nombre() {» hasta su
    «  },» y el comentario que lo precede. → { nombres, fuera } (fuera: cuántas líneas cayeron fuera de todo guardián: el corredor, los ayudantes). */
export function guardianesDeLineas(texto, lineas) {
  const L = String(texto ?? "").split("\n"), dueno = new Array(L.length).fill(null);
  const ini = L.indexOf("const guardianes = {"), fin = ini < 0 ? -1 : L.indexOf("};", ini);
  if (ini >= 0 && fin > ini) {
    let actual = null, pendientes = [];
    for (let i = ini + 1; i < fin; i++) {
      if (actual) { dueno[i] = actual; if (L[i] === "  },") actual = null; continue; }
      const m = CABEZA_GUARDIAN.exec(L[i]);
      if (m) { actual = m[1]; dueno[i] = actual; for (const k of pendientes) dueno[k] = actual; pendientes = []; }
      else pendientes.push(i);
    }
  }
  const nombres = new Set();
  let fuera = 0;
  for (const n of lineas ?? []) { const d = dueno[n - 1]; if (d) nombres.add(d); else if (n >= 1 && n <= L.length) fuera++; }
  return { nombres: [...nombres], fuera };
}
/** Cómo una suite al revés nombra el guardián que ejercita: entre comillas (G = 'x', el 5.º elemento de un caso) o tras «--solo ». */
export const agujasDeGuardian = (g) => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(String(g ?? "")) ? [`'${g}'`, `"${g}"`, `\`${g}\``, `--solo ${g}`] : []);
/** Las suites al revés que nombran lo tocado (la regla de arriba): [{ prueba, por }]. guardianes = los nombres que cambiaron en guardianes/run.mjs. */
export function alRevesQueNombran({ archivos = [], catalogo = [], buscar = () => [], guardianes = [] }) {
  const porArchivo = new Map(catalogo.filter((t) => t.carril === "alreves").map((t) => [t.archivo, t])), out = [];
  const hallar = (aguja) => { try { return buscar(aguja) ?? []; } catch { return []; } };
  for (const f of archivos.filter((x) => !/^(apps|packages)\//.test(x) && x !== RUTA_GUARDIANES && !DOC.has(x))) {
    for (const r of hallar(f)) { const t = porArchivo.get(r); if (t && t.archivo !== f) out.push({ prueba: t, por: `nombra ${f}` }); }
  }
  if (archivos.includes(RUTA_GUARDIANES)) for (const g of guardianes ?? []) {
    const vistas = new Set();
    for (const a of agujasDeGuardian(g)) for (const r of hallar(a)) { const t = porArchivo.get(r); if (t && !vistas.has(r)) { vistas.add(r); out.push({ prueba: t, por: `ejercita el guardián ${g}, que cambió en ${RUTA_GUARDIANES}` }); } }
  }
  return out;
}
/** La parte DIRECTA de la selección (antes de --dirigida y --repaso): las de «primero» (las rojas de R1, en el repaso), las pruebas cambiadas y las
    que nombran un archivo cambiado de apps/ o packages/. No el abanico que traen pruebas/lib, el corredor o los guardianes: de ellos, solo las al revés
    que nombran su ruta entera o el guardián que cambió (5 dic, BF punto 2: alRevesQueNombran). */
export function seleccionDirecta({ archivos = [], catalogo = [], buscar = () => [], primero = [], migr = null, guardianes = [] }) {
  const porNombre = new Map(catalogo.map((t) => [t.nombre, t])), porArchivo = new Map(catalogo.map((t) => [t.archivo, t])), sel = new Map();
  const pon = (t, por) => { if (!sel.has(t.nombre)) sel.set(t.nombre, { ...t, por: [] }); if (!sel.get(t.nombre).por.includes(por)) sel.get(t.nombre).por.push(por); };
  for (const n of primero) { const t = porNombre.get(n); if (t) pon(t, "roja en R1"); }
  for (const f of archivos) { const t = porArchivo.get(f); if (t) pon(t, "cambiada"); }
  for (const f of archivos.filter((x) => /^(apps|packages)\//.test(x))) {
    let rutas = [];
    try { rutas = buscar(agujaDe(f)) ?? []; } catch { rutas = []; }
    for (const r of rutas) { const t = porArchivo.get(r); if (t) pon(t, `nombra ${agujaDe(f)}`); }
  }
  // arreglo-t7 · Las que entran a la ruta de una pantalla cambiada (la misma regla que la dirigida).
  for (const { ruta, rutas } of quienesEntran(archivos, buscar)) for (const r of rutas) { const t = porArchivo.get(r); if (t) pon(t, `entra a ${ruta}`); }
  for (const { prueba, por } of alRevesQueNombran({ archivos, catalogo, buscar, guardianes })) pon(prueba, por);
  for (const { prueba, por } of porMigracion({ archivos, catalogo, buscar, migr })) pon(prueba, por);
  return [...sel.values()];
}

/** ¿El servidor de las pruebas locales sirve ESTE árbol? Lo que escucha en su puerto (proc: { ok, pid, cwd, nodeEnv }) tiene que ser el servidor de
    DESARROLLO (next dev: compila lo que hay en el disco) y su carpeta, apps/web de este árbol. Un build (servir.sh, :3100) puede ser de otro árbol. */
export function evaluarServidor({ url, proc, raiz }) {
  if (!proc?.ok) return no(proc?.motivo ?? "no sé qué proceso lo sirve");
  const app = join(raiz, "apps", "web");
  if (proc.cwd !== app) return no(`${url} lo sirve el proceso ${proc.pid} desde ${proc.cwd || "(no se ve)"}, no este árbol (${app}): levanta «next dev» desde aquí, o pon PRUEBAS_URL en el tuyo`);
  if (proc.nodeEnv !== "development") return no(`${url} no es el servidor de desarrollo (NODE_ENV=${proc.nodeEnv ?? "sin poner"}): un build puede ser de otro árbol; levanta «next dev» desde este árbol`);
  // Revisión de 31e2974 · Y su orden: «next dev» en él o en quien lo lanzó (next-server lo arranca «next dev»); nunca «next start» ni standalone.
  const cad = Array.isArray(proc.cadena) ? proc.cadena.map(String) : [];
  const mala = cad.find((c) => NEXT_NO_DEV.test(c));
  if (mala !== undefined) return no(`${url} lo sirve un build («${mala.slice(0, 80)}»), no «next dev»: levanta «next dev» desde este árbol`);
  if (!cad.some((c) => NEXT_DEV.test(c))) return no(`${url}: ni el proceso ${proc.pid} ni quien lo lanzó es «next dev» (${cad.map((c) => `«${c.slice(0, 50)}»`).join(" ← ") || "sin su orden"})`);
  return { ok: true };
}
const NEXT_DEV = /(^|[\s/])next(\.js)?\s+dev(\s|$)/, NEXT_NO_DEV = /(^|[\s/])next(\.js)?\s+start(\s|$)|standalone|(^|[\s/])server\.js(\s|$)/;

/** ¿La salud del servidor dice que su base es la de este árbol? ok:true y tantas migraciones aplicadas como trae HEAD.
    (Revisión de 31e2974: lo justo sería comparar la ÚLTIMA migración aplicada por su nombre, pero /api/salud hoy solo da la cuenta de
    schema_migrations y cambiarla toca app/api (sensible): se compara la cuenta y queda anotado.) */
export function evaluarSalud(s, migraciones) {
  if (!s || typeof s !== "object") return no("/api/salud no respondió JSON");
  if (s.ok !== true || s.base?.ok !== true) return no(`/api/salud no dice ok (${s.base?.error ?? s.error ?? "ok:false"})`);
  if (!Number.isInteger(migraciones) || migraciones < 1) return no("no sé cuántas migraciones trae HEAD");
  if (s.base?.migraciones !== migraciones) return no(`su base tiene ${s.base?.migraciones} migraciones y HEAD trae ${migraciones}: no es la base de este árbol (aplícalas, o usa la base que corresponde)`);
  return { ok: true };
}
export const contarMigraciones = (rutas) => (rutas ?? []).filter((f) => /^packages\/db\/migrations\/[^/]+\.sql$/.test(f)).length;

/** Las rutas de las páginas de la app (de sus page.tsx): «/buscar», «/n/[id]» (dinámica), sin los grupos «(app)» ni los paralelos «@x». */
export function rutasDeLaApp(archivos) {
  const out = [];
  for (const f of archivos ?? []) {
    const m = /^apps\/web\/app\/(?:(.*)\/)?page\.(tsx|ts|jsx|js)$/.exec(f);
    if (!m) continue;
    const segs = (m[1] ?? "").split("/").filter((x) => x && !/^\(.*\)$/.test(x) && !x.startsWith("@"));
    const re = new RegExp(`^/${segs.map((x) => (/^\[\[?\.\.\./.test(x) ? ".+" : /^\[.+\]$/.test(x) ? "[^/]+" : x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).join("/")}$`);
    out.push({ ruta: `/${segs.join("/")}`, dinamica: segs.some((x) => /^\[.+\]$/.test(x)), re });
  }
  return out;
}

/** Qué calentar antes de las pruebas locales (el servidor de desarrollo compila al primer pedido): la portada, las páginas cambiadas sin partes
    dinámicas y las rutas que las pruebas escriben (tras una comilla o tras «${B}») que son páginas de la app. Nada de /api (un GET puede hacer algo). */
export function rutasACalentar({ textos = [], paginas = [], cambiados = [], tope = 30 }) {
  const pats = rutasDeLaApp(paginas), out = ["/"];
  for (const p of rutasDeLaApp(cambiados)) if (!p.dinamica) out.push(p.ruta);
  for (const t of textos) {
    for (const m of String(t).matchAll(/(?:['"`]|\$\{B\})(\/[a-z0-9][a-z0-9\-_.~/]*)/gi)) {
      const r = m[1].replace(/\/+$/, "") || "/";
      if (/^\/(api|_next|medios|assets)(\/|$)/.test(r) || /\.[a-z0-9]{2,5}$/i.test(r)) continue;
      if (pats.some((p) => p.re.test(r))) out.push(r);
    }
  }
  return [...new Set(out)].slice(0, tope);
}

/** ¿Las pruebas de lo tocado salieron bien aquí? La línea RESULTADOS de pruebas/correr.mjs: las pedidas, completa:true y ninguna roja. */
export function evaluarLocal({ salida, codigo, nombres }) {
  const x = resultadosDelRegistro(salida);
  if (!x.ok) return no(`pruebas/correr.mjs no dejó su línea RESULTADOS (${x.motivo}): no se sabe qué pasó`);
  const r = x.r, pedidas = new Set(r.pedidas), pedi = new Set(nombres);
  if (pedi.size !== pedidas.size || [...pedi].some((n) => !pedidas.has(n))) return no("la línea RESULTADOS no es de las pruebas pedidas");
  if (r.rojas.length) return no(`en rojo aquí: ${r.rojas.join(" ")}`);
  if (!r.completa) return no(`no todas corrieron hasta su resultado (completa:false)${Array.isArray(r.delCarril) && r.delCarril.length ? `; falló el carril: ${r.delCarril.join(" ")}` : ""}`);
  if (codigo !== 0) return no(`pruebas/correr.mjs salió con ${codigo}`);
  return { ok: true, verdes: r.verdes, inestables: r.inestables };
}

/* ── La dirigida ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
/** El catálogo de pruebas con la regla de pruebas/correr.mjs: pruebas/e2e y pruebas/alreves, primer nivel, .cjs/.mjs/.sh, sin «_» delante. */
export function catalogoDe(rutas) {
  const out = [];
  for (const f of rutas ?? []) {
    const m = /^pruebas\/(e2e|alreves)\/([^/]+)\.(cjs|mjs|sh)$/.exec(f);
    if (!m || m[2].startsWith("_")) continue;
    out.push({ nombre: m[2], archivo: f, carril: m[1] });
  }
  return out;
}

/** La aguja de un archivo para buscarlo en las pruebas: con su carpeta inmediata (para no casar medio repo). */
export const agujaDe = (f) => { const p = String(f).split("/"); return p.length >= 2 ? p.slice(-2).join("/") : p[0]; };

/** 4 dic (arreglo-t7, CI 47431801342) · La RUTA de la pantalla a la que pertenece un archivo de apps/web/app («/repartidor» para
    app/repartidor/Repartidor.tsx o turno-bloques.ts): las pruebas que ENTRAN a esa ruta son de lo tocado aunque no nombren el archivo. 9w-7 cambió la
    pantalla del Repartidor y rep2l, neg9n y merc9n (que entran a /repartidor, sin nombrar Repartidor.tsx) no se corrieron hasta la corrida entera.
    Solo rutas fijas (sin [dinámicas]: «/n/» casaría medio repo), sin /api, sin carpetas privadas «_x» ni la raíz; sin grupos «(x)» ni paralelas «@x». */
export function rutaDePantalla(f) {
  const m = /^apps\/web\/app\/(.+)\/[^/]+$/.exec(String(f ?? ""));
  if (!m) return null;
  const segs = m[1].split("/").filter((x) => x && !/^\(.*\)$/.test(x) && !x.startsWith("@"));
  if (!segs.length || segs[0] === "api" || segs.some((x) => x.startsWith("_") || /[\[\]]/.test(x) || !/^[a-z0-9][a-z0-9\-.]*$/i.test(x))) return null;
  return `/${segs.join("/")}`;
}
/** Cómo la escribe una prueba: entre comillas (o tras «B + '»), o en plantilla tras «${B}» (abre con «}»), y seguida de comilla, «?», «/» o «#»
    («'/repartidor'», «`/repartidor?p=${n}`», «`${B}/repartidor`»). Así «/repartidor» no casa «/admin/repartidores» ni «lib/repartidor.ts». */
export const agujasDeRuta = (ruta) => (ruta ? ["'", "`", '"', "}"].flatMap((q) => ["'", "`", '"', "?", "/", "#"].map((e) => `${q}${ruta}${e}`)) : []);
/** Las pruebas que entran a la ruta de una pantalla cambiada: [{ ruta, rutas: [archivos de prueba] }], una búsqueda por aguja y por ruta (sin repetir). */
export function quienesEntran(archivos, buscar) {
  const out = [];
  for (const ruta of [...new Set((archivos ?? []).map(rutaDePantalla).filter(Boolean))]) {
    const rutas = new Set();
    for (const a of agujasDeRuta(ruta)) { let r = []; try { r = buscar(a) ?? []; } catch { r = []; } for (const x of r) rutas.add(x); }
    out.push({ ruta, rutas: [...rutas] });
  }
  return out;
}

/** La dirigida propuesta: las pruebas cambiadas o nuevas + las que nombran un archivo cambiado + --mas. Nunca resta.
    buscar(aguja) → rutas de pruebas que la contienen. validar(nombres) → { ok, motivo }. */
export function dirigida({ archivos, catalogo, buscar = () => [], mas = [], validar = null, migr = null }) {
  const porNombre = new Map(catalogo.map((t) => [t.nombre, t])), porArchivo = new Map(catalogo.map((t) => [t.archivo, t]));
  const sel = new Map(), errores = [];
  const pon = (t, por) => { if (!sel.has(t.nombre)) sel.set(t.nombre, { ...t, por: [] }); if (!sel.get(t.nombre).por.includes(por)) sel.get(t.nombre).por.push(por); };
  for (const f of archivos) { const t = porArchivo.get(f); if (t) pon(t, "cambiada"); }
  for (const f of archivos) {
    let rutas = [];
    try { rutas = buscar(agujaDe(f)) ?? []; } catch { rutas = []; }
    // guardianes/run.mjs, pruebas/correr.mjs y pruebas/lib/ los nombran casi todas las suites al revés: con ellos «al revés» va entero (su
    // trabajo, que no mira «solo»), así que de ellos solo se suman las de punta a punta que los nombran.
    const entero = casa(AL_REVES_ENTERO, f);
    for (const r of rutas) { const t = porArchivo.get(r); if (t && t.archivo !== f && !(entero && t.carril === "alreves")) pon(t, `nombra ${agujaDe(f)}`); }
  }
  // arreglo-t7 · Y las que entran a la ruta de una pantalla cambiada (rutaDePantalla).
  for (const { ruta, rutas } of quienesEntran(archivos, buscar)) for (const r of rutas) { const t = porArchivo.get(r); if (t && !archivos.includes(t.archivo)) pon(t, `entra a ${ruta}`); }
  for (const { prueba, por } of porMigracion({ archivos, catalogo, buscar, migr })) pon(prueba, por);
  for (const n of mas) {
    if (!NOMBRE_PRUEBA.test(n)) { errores.push(`«${n}» no es un nombre de prueba`); continue; }
    const t = porNombre.get(n);
    if (!t) { errores.push(`no existe la prueba «${n}»`); continue; }
    pon(t, "--mas");
  }
  const pruebas = [...sel.values()].sort((a, b) => (a.carril === b.carril ? a.nombre.localeCompare(b.nombre) : a.carril === "e2e" ? -1 : 1));
  if (!errores.length && validar && pruebas.length) {
    const v = validar(pruebas.map((t) => t.nombre));
    if (!v?.ok) errores.push(`los nombres no pasan pruebas/correr.mjs --comprobar: ${v?.motivo ?? "sin motivo"}`);
  }
  const alrevesEntero = archivos.some((f) => casa(AL_REVES_ENTERO, f));
  return { pruebas, alrevesEntero, errores };
}

/** La orden de la dirigida (argumentos de gh). Siempre alcance=regresion y en partes: partesDirigida(cuántas de punta a punta lleva; esE2e dice cuál
    lo es, por omisión la que tiene su archivo en pruebas/e2e). Sin nombres, no hay orden. */
export function ordenDirigida({ rama, nombres, repo = REPO, esE2e = esE2eDelRepo }) {
  if (!rama || !Array.isArray(nombres) || !nombres.length || nombres.some((n) => !NOMBRE_PRUEBA.test(n))) return null;
  const partes = partesDirigida(nombres.filter((n) => esE2e(n)).length);
  return ["workflow", "run", "ci.yml", "--repo", repo, "--ref", rama, "-f", "alcance=regresion", "-f", `partes=${partes}`, "-f", `solo=${nombres.join(" ")}`];
}
/** 4 dic (decisión BE) · La orden de --dirigida: una corrida COMPLETA de ci.yml en la rama de trabajo (alcance=todo, sin «solo»: la punta a punta
    entera por la asignación de pruebas/reparto.json, «al revés» entero y los 9 dispositivos), en PARTES_DIRIGIDA partes. Es la que reusa el push a
    main del mismo árbol (scripts/ci/reuso.mjs). El repaso sigue con ordenDirigida. Sin rama, no hay orden. */
export function ordenCompleta({ rama, repo = REPO }) {
  if (!rama) return null;
  return ["workflow", "run", "ci.yml", "--repo", repo, "--ref", rama, "-f", "alcance=todo", "-f", `partes=${PARTES_DIRIGIDA}`];
}
const comoTexto = (args) => "gh " + args.map((a) => (/^[\w./=:@-]+$/.test(a) ? a : `'${a.replace(/'/g, "'\\''")}'`)).join(" ");

/* ── La evidencia ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
/** La línea EVIDENCIA del registro de «la tubería» (con o sin la hora que GitHub pone delante). Tiene que haber exactamente una. */
export function evidenciaDelRegistro(texto) {
  const ls = String(texto ?? "").replace(/^\uFEFF/, "").split(/\r?\n/).map((l) => l.replace(/^\uFEFF?\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z /, ""));
  const hs = ls.filter((l) => l.startsWith("EVIDENCIA "));
  if (!hs.length) return no("el registro de «la tubería» no trae la línea EVIDENCIA (corrida de antes del cambio en ci.yml, o algo no dio verde)");
  if (hs.length > 1) return no(`el registro de «la tubería» trae ${hs.length} líneas EVIDENCIA (tiene que haber una)`);
  let ev;
  try { ev = JSON.parse(hs[0].slice("EVIDENCIA ".length)); } catch { return no("la línea EVIDENCIA no es JSON"); }
  if (!ev || typeof ev !== "object" || !SHA40.test(ev.sha ?? "") || !SHA40.test(ev.arbol ?? "") || !/^\d+$/.test(String(ev.corrida ?? "")) || typeof ev.evento !== "string")
    return no("la línea EVIDENCIA no trae corrida, sha, árbol y evento");
  if (!(ev.solo === "todas" || (Array.isArray(ev.solo) && ev.solo.length && ev.solo.every((n) => typeof n === "string" && NOMBRE_PRUEBA.test(n)))))
    return no("la línea EVIDENCIA no dice qué pruebas pidió («todas» o la lista de «solo»)");
  return { ok: true, ev };
}

/* 24 nov (revisión de bc9a893) · Los trabajos que corren en TODA corrida de ci.yml que no sea un push de solo documentos (los de scripts/ci/corrida.mjs,
   FIJOS, sin la tubería, que se mira aparte): en una evidencia tienen que estar, uno cada uno, y en verde. Saltado o ausente no vale. */
export const FIJOS_EVIDENCIA = Object.freeze([
  ["alcance", /^alcance \(/], ["verificación · señal rápida", /^verificación · señal rápida /], ["verificación · contratos", /^verificación · contratos /],
  ["verificación · imágenes", /^verificación · imágenes /], ["verificación · base real", /^verificación · base real /],
  ["tipos · build · guardianes", /^tipos · build · guardianes$/], ["seguridad", /^seguridad · /], ["web", /^web · /],
]);
/** "" si cada trabajo fijo está, uno, y en verde; si no, por qué. */
export function faltaFijo(trabajos) {
  for (const [que, re] of FIJOS_EVIDENCIA) {
    const k = (trabajos ?? []).filter((j) => re.test(nombreJ(j)));
    if (k.length !== 1 || !verde(k[0])) return `«${que}»: ${k.length} trabajo(s)${k.length === 1 ? `, terminó ${k[0]?.status}/${k[0]?.conclusion}` : ""}; tiene que haber uno, en verde (ni saltado ni ausente)`;
  }
  return "";
}

/** ¿Esta corrida es evidencia para subir el árbol de HEAD? Todo lo que decide sale de la API (corrida y trabajos) y de git; la línea EVIDENCIA
    solo dice el árbol y lo que se pidió, y se cruza con la API. Vale el PRIMER intento: volver a correr a mano lo que falló es otro reintento, y va
    contra AG (una prueba se repite una vez, dentro de la corrida). 3 dic (punto 5, cambia AG) · y el SEGUNDO solo con «reintento»: lo que
    reintentoDeRed dijo del intento 1 de ESTA corrida (todos sus rojos, de infraestructura, con su firma); el tercero o más, nunca. */
export function evaluarCorrida({ run, trabajos, registro, rama, repo = REPO, arbolHead, arbolDeRun, difRunHead, propuesta = [], completa = false, reintento = null }) {
  try {
    if (!run || typeof run !== "object") return no("corrida vacía");
    if (run.path !== ".github/workflows/ci.yml") return no(`flujo ${run.path}`);
    if (run.repository?.full_name !== repo || run.head_repository?.full_name !== repo) return no("de otro repositorio");
    if (!rama || run.head_branch !== rama) return no(`de la rama ${run.head_branch}, no de ${rama}`);
    if (!["workflow_dispatch", "push"].includes(run.event)) return no(`evento ${run.event}`);
    if (run.status !== "completed" || run.conclusion !== "success") return no(`la corrida terminó ${run.status}/${run.conclusion}`);
    const deRed = run.run_attempt === 2 && reintento?.ok === true && Array.isArray(reintento.firmas) && reintento.firmas.length > 0;
    if (run.run_attempt !== 1 && !deRed) return no(`es el intento ${run.run_attempt} de la corrida: solo vale el primero (volver a correr lo que falló es otro reintento, AG), o el segundo si el primero cayó SOLO por la infraestructura${run.run_attempt === 2 ? ` (${reintento?.motivo ?? "sin mirar su intento 1"})` : ""}`);
    if (!Array.isArray(trabajos) || !trabajos.length) return no("sin trabajos");
    const tub = trabajos.filter((j) => /^la tubería /.test(nombreJ(j)));
    if (tub.length !== 1) return no(`«la tubería»: ${tub.length} trabajo(s); tiene que haber uno`);
    if (!verde(tub[0])) return no(`«la tubería» terminó ${tub[0]?.status}/${tub[0]?.conclusion}: su línea EVIDENCIA no vale`);
    const malo = trabajos.find((j) => !(verde(j) || (j?.status === "completed" && j?.conclusion === "skipped")));
    if (malo) return no(`«${nombreJ(malo).slice(0, 80)}» terminó ${malo?.status}/${malo?.conclusion}`);
    const fijo = faltaFijo(trabajos);
    if (fijo) return no(fijo);
    const e = evidenciaDelRegistro(registro);
    if (!e.ok) return e;
    const ev = e.ev;
    if (Number(ev.intento) !== run.run_attempt) return no(`la línea EVIDENCIA es del intento ${ev.intento} y la corrida está en el ${run.run_attempt}: solo vale el primero (AG), o el segundo tras un reintento de red`);
    if (String(ev.corrida) !== String(run.id)) return no(`la línea EVIDENCIA es de la corrida ${ev.corrida}, no de ${run.id}`);
    if (ev.sha !== run.head_sha) return no("la línea EVIDENCIA es de otro commit que la corrida");
    if (!SHA40.test(arbolDeRun ?? "") || ev.arbol !== arbolDeRun) return no("el árbol de la línea EVIDENCIA no es el del commit de la corrida");
    if (!SHA40.test(arbolHead ?? "")) return no("sin el árbol de lo que se sube");
    if (ev.arbol !== arbolHead && !(Array.isArray(difRunHead) && difRunHead.length && veredicto(difRunHead) === "documentos"))
      return no(`es de otro árbol (difiere en ${Array.isArray(difRunHead) ? difRunHead.slice(0, 4).join(", ") + (difRunHead.length > 4 ? "…" : "") : "?"}; solo valen diferencias de documentos de trabajo)`);
    const al = carrilCompleto(trabajos, "punta a punta · al revés");
    if (!al.ok) return no(`«al revés» no corrió entero: ${al.motivo}`);
    if (completa) {
      const ent = ev.entradas ?? {};
      const entera = ev.evento === "push" || ((ent.alcance ?? "todo") === "todo" && !String(ent.solo ?? "").trim());
      if (!entera || ev.solo !== "todas") return no("hace falta una corrida COMPLETA (alcance=todo, sin «solo») de ese árbol (decisiones BE y, si la entrega toca .github/, AM)");
      const t = trabajosCompletos(trabajos);
      if (!t.ok) return no(`la corrida no es completa: ${t.motivo}`);
    }
    const regOk = carrilCompleto(trabajos, "punta a punta · todas las fases").ok || carrilCompleto(trabajos, "confirmación · dos veces seguidas").ok;
    const cubre = (p) => p.carril === "alreves" || (regOk && (ev.solo === "todas" || ev.solo.includes(p.nombre)));
    const faltan = propuesta.filter((p) => !cubre(p));
    if (faltan.length) return no(`no corrió la dirigida propuesta: faltan ${faltan.map((p) => p.nombre).slice(0, 10).join(" ")}${regOk ? "" : " (la punta a punta no corrió entera)"}`);
    return { ok: true, ev, ...(deRed ? { firmas: reintento.firmas } : {}) };
  } catch (err) {
    return no(`error: ${motivoDe(err)}`);
  }
}

/* ── Repetir solo lo que falló por la red (3 dic, punto 5 del fundador; cambia AG) ─────────────────────────────────────────────────────────
   La corrida 47174095173 cayó en «al revés 3/8» por ECONNRESET al bajar el artefacto «web» (actions/download-artifact, dentro del entorno de pruebas);
   se volvió a correr, salió verde y se rechazó (solo valía el primer intento): otra corrida entera, ~25 min. Y la 47202192768 terminó «cancelled»:
   en «seguridad» pnpm/action-setup se quedó sin salida hasta el tope del trabajo (15 min, «The operation was canceled.»). Ahora: si en el intento 1
   TODOS los trabajos rojos cayeron por la infraestructura, demostrable en lo que GitHub guardó de cada uno, la herramienta pide UNA vez
   «rerun-failed-jobs» y el intento 2 vale como evidencia. Demostrable (fallaDeInfra) =
   (1) el trabajo terminó «failure», o «cancelled»/«timed_out» CON la anotación de GitHub de su tope de tiempo («The job has exceeded the maximum
       execution time of …»); cancelado sin ella (a mano, por la concurrencia o por el corte al primer rojo de ci.yml), no: no se sabe qué habría dicho;
   (2) cada paso rojo o sin terminar de la API es de preparación (PASO_INFRA: Set up job, Initialize containers, checkout, setup-node/python,
       pnpm/action-setup, cache, bajar o subir artefactos) o una acción compuesta (.github/actions/…) cuyas sub-acciones rojas o sin terminar del
       registro son TODAS de preparación;
   (3) cada «##[error]» del registro está dentro de uno de esos pasos y trae una FIRMA de la lista cerrada FIRMAS_INFRA (la red, el servicio de GitHub
       caído, el runner apagado o sin comunicación); con el tope de tiempo, «The operation was canceled.» (la preparación colgada); en el checkout,
       además, la línea de git que sigue a la firma; y hay al menos una firma (el runner sin comunicación puede traerla solo la anotación de GitHub,
       con el registro sin ningún «##[error]»);
   (4) el registro no trae ninguna prueba INESTABLE (al repetir el trabajo se perdería de la cuenta de AG).
   Nunca un paso de pruebas, guardianes o «al revés»: la API lo marca rojo y su «##[error]» no está en un paso de preparación (aunque su salida diga
   ECONNRESET). «la tubería» puede estar roja solo en «Cada parte terminó en verde» (la consecuencia de los otros). Cualquier duda = no. Una roja de
   pruebas en el intento 1 nunca se blanquea; el intento 3 o más nunca vale; producción (corrida.mjs, promover.sh) sigue con el primero.
   Límite: una corrida cancelada con un trabajo rojo (si vuelve el corte al primer rojo de ci.yml, hoy aparcado) termina «cancelled» con lo que corría
   cancelado sin el tope de tiempo: no se repite (cualquier duda = no). */
export const PASO_INFRA = /^(Set up job|Initialize containers|Run (actions\/(checkout|setup-node|setup-python|cache|download-artifact|upload-artifact)|pnpm\/action-setup)@v\d+)$/;
const PASO_COMPUESTO = /^Run \.\/\.github\/actions\/[A-Za-z0-9_-]+$/;
export const FIRMAS_INFRA = Object.freeze([
  ["red (ECONNRESET, ETIMEDOUT, ECONNREFUSED, EAI_AGAIN, ENOTFOUND…)", /\b(ECONNRESET|ETIMEDOUT|ESOCKETTIMEDOUT|ECONNREFUSED|EAI_AGAIN|ENOTFOUND|ENETUNREACH|EHOSTUNREACH)\b/],
  ["red (socket hang up, Unable to make request, conexión cortada o sin respuesta)", /socket hang up|Unable to make request|Connection reset by peer|Connection timed out|Could not resolve host|Failed to connect to|RPC failed|early EOF/i],
  ["servicio de GitHub caído (502, 503, 504)", /\b(Bad Gateway|Service Unavailable|Gateway Time-?out)\b/i],
  ["runner apagado o sin comunicación", /The runner has received a shutdown signal|lost communication with the server/i],
]);
export const FIRMA_TOPE = "preparación colgada hasta el tope de tiempo del trabajo";
// En el checkout, la línea con la que termina tras un error de red de git (sola no vale: tiene que haber una firma en el mismo paso).
const CONSECUENCIA_CHECKOUT = /^The process '\/usr\/bin\/git' failed with exit code \d+$/;
// La anotación que pone GitHub cuando un trabajo pasa su timeout-minutes (47202192768: «The job has exceeded the maximum execution time of 15m0s»).
const TOPE_DEL_TRABAJO = /^The job (running on runner .+ )?has exceeded the maximum execution time of \d/;
const CANCELADA = /^The operation was canceled\.?$/;
export const firmaDe = (texto) => FIRMAS_INFRA.find(([, re]) => re.test(String(texto ?? "")))?.[0] ?? null;
const terminoBien = (x) => x?.status === "completed" && ["success", "skipped"].includes(x?.conclusion);
/** Los trabajos de un intento que hay que demostrar (ni verdes, ni saltados, ni «la tubería»). */
export const rojosDelIntento = (trabajos) => (Array.isArray(trabajos) ? trabajos : []).filter((x) => !terminoBien(x) && !/^la tubería /.test(nombreJ(x)));

/** Los «##[error]» del registro de un trabajo con su contexto (la sub-acción de una acción compuesta, o el paso «Run …» de arriba; antes de
    ninguno, «Set up job»), las sub-acciones que terminaron en rojo o no terminaron (el registro se cortó dentro), y cuántas pruebas INESTABLES dice. */
export function erroresDelRegistro(texto) {
  let accion = null, paso = "Set up job", inestables = 0;
  const errores = [], fallidas = [];
  for (const l of lineasDe(texto)) {
    let m;
    if (/^\s*~ INESTABLE /.test(l)) inestables++;
    if ((m = /^##\[start-action display=(.*);id=([^;\]]*)\]\s*$/.exec(l))) { accion = { display: m[1].trim(), id: m[2] }; continue; }
    if ((m = /^##\[end-action id=([^;\]]*);outcome=([a-z_]+);conclusion=([a-z_]+)/.exec(l))) {
      if (m[2] !== "success" && m[2] !== "skipped" || (m[3] !== "success" && m[3] !== "skipped")) fallidas.push(accion?.id === m[1] ? accion.display : `(sub-acción ${m[1]} sin su inicio)`);
      accion = null; continue;
    }
    if (!accion && (m = /^##\[group\](Run .*)$/.exec(l))) { paso = m[1].trim(); continue; }
    if ((m = /^##\[error\](.*)$/.exec(l))) errores.push({ contexto: accion ? accion.display : paso, texto: m[1].trim() });
  }
  if (accion) fallidas.push(accion.display);
  return { errores, fallidas, inestables };
}

/** ¿Este trabajo rojo cayó por la infraestructura, demostrable en lo que GitHub guardó de él (pasos de la API, registro y anotaciones del
    check-run)? → { ok, paso, firma, texto } o { ok: false, motivo }. */
export function fallaDeInfra({ trabajo, registro, anotaciones = [] }) {
  const n = nombreJ(trabajo).slice(0, 80), c = trabajo?.conclusion;
  const avisos = (Array.isArray(anotaciones) ? anotaciones : []).filter((a) => a?.annotation_level === "failure").map((a) => String(a?.message ?? "").trim());
  const cancelado = c === "cancelled" || c === "timed_out", tope = cancelado && avisos.find((m) => TOPE_DEL_TRABAJO.test(m));
  if (trabajo?.status !== "completed" || !(c === "failure" || tope))
    return no(`«${n}» terminó ${trabajo?.status}/${c}${cancelado ? " sin la anotación del tope de tiempo del trabajo (lo canceló otra cosa: a mano, la concurrencia o el corte al primer rojo)" : ""}: solo vale «failure», o el tope de tiempo en un paso de preparación`);
  const pasos = Array.isArray(trabajo?.steps) ? trabajo.steps : [];
  const rojos = pasos.filter((p) => !terminoBien(p));
  if (!rojos.length) return no(`«${n}»: la API no dice qué paso falló`);
  if (typeof registro !== "string" || !registro.trim()) return no(`«${n}»: sin su registro no se puede demostrar`);
  const { errores, fallidas, inestables } = erroresDelRegistro(registro);
  for (const p of rojos) {
    const nom = String(p?.name ?? "");
    if (PASO_INFRA.test(nom)) continue;
    if (PASO_COMPUESTO.test(nom) && fallidas.length) continue;
    return no(`«${n}»: el paso rojo «${nom.slice(0, 80)}» no es de infraestructura`);
  }
  const malaSub = fallidas.find((d) => !PASO_INFRA.test(d));
  if (malaSub) return no(`«${n}»: la sub-acción roja «${malaSub.slice(0, 80)}» no es de infraestructura`);
  if (inestables) return no(`«${n}»: su registro trae ${inestables} prueba(s) INESTABLE(S): al repetir el trabajo se perderían de la cuenta (AG)`);
  let hallada = null;
  for (const e of errores) {
    if (!PASO_INFRA.test(e.contexto)) return no(`«${n}»: un error fuera de un paso de infraestructura (${e.contexto.slice(0, 60)}: ${e.texto.slice(0, 80)})`);
    const f = firmaDe(e.texto);
    if (f) { hallada ??= { paso: e.contexto, firma: f, texto: e.texto.slice(0, 200) }; continue; }
    if (tope && CANCELADA.test(e.texto)) { hallada ??= { paso: e.contexto, firma: FIRMA_TOPE, texto: `${e.texto} · ${tope}`.slice(0, 200) }; continue; }
    if (/^Run actions\/checkout@/.test(e.contexto) && CONSECUENCIA_CHECKOUT.test(e.texto) && errores.some((x) => x.contexto === e.contexto && firmaDe(x.texto))) continue;
    return no(`«${n}»: un error sin firma de infraestructura (${e.contexto.slice(0, 60)}: ${e.texto.slice(0, 120)})`);
  }
  // El runner sin comunicación: lo dice la anotación de GitHub y el registro se corta sin ningún «##[error]» (nada en él la contradice).
  if (!hallada && !errores.length && c === "failure") {
    const a = avisos.find((m) => firmaDe(m) === FIRMAS_INFRA[3][0]);
    if (a) hallada = { paso: String(rojos[0]?.name ?? "").slice(0, 80), firma: FIRMAS_INFRA[3][0], texto: a.slice(0, 200) };
  }
  if (!hallada && !errores.length) return no(`«${n}»: su registro no trae ningún «##[error]»`);
  return hallada ? { ok: true, ...hallada } : no(`«${n}»: ninguna firma de infraestructura`);
}

/** ¿El intento 1 de una corrida cayó SOLO por la infraestructura? trabajos: los del intento 1 (attempts/1/jobs); registros y anotaciones:
    { idTrabajo: … } de sus trabajos rojos (rojosDelIntento). Todo trabajo que no es verde ni saltado: de infraestructura (fallaDeInfra), o «la tubería»
    roja solo en «Cada parte terminó en verde». Al menos uno de infraestructura. → { ok, firmas: [{ trabajo, paso, firma, texto }] } o { ok: false, motivo }. */
export function reintentoDeRed({ trabajos, registros = {}, anotaciones = {} }) {
  if (!Array.isArray(trabajos) || !trabajos.length) return no("sin los trabajos del intento 1");
  const firmas = [];
  for (const j of trabajos) {
    if (terminoBien(j)) continue;
    if (/^la tubería /.test(nombreJ(j))) {
      const rojos = (j?.steps ?? []).filter((p) => !terminoBien(p));
      if (j?.conclusion === "failure" && rojos.length === 1 && /^Cada parte terminó en verde/.test(String(rojos[0]?.name ?? ""))) continue;
      return no(`«la tubería» roja por otra cosa que las partes rojas (${rojos.map((p) => p?.name).join(", ").slice(0, 120) || "sin paso rojo"})`);
    }
    const f = fallaDeInfra({ trabajo: j, registro: registros?.[j?.id], anotaciones: anotaciones?.[j?.id] });
    if (!f.ok) return f;
    firmas.push({ trabajo: nombreJ(j), paso: f.paso, firma: f.firma, texto: f.texto });
  }
  return firmas.length ? { ok: true, firmas } : no("ningún trabajo rojo de infraestructura");
}
/** La línea del resumen con las firmas halladas. */
export const lineaDeFirmas = (firmas = []) => firmas.map((f) => `«${f.trabajo}» en «${f.paso}»: ${f.firma} («${f.texto}»)`).join(" · ");

/** ¿Se pide el reintento de red de esta corrida? Solo de ci.yml de este repo, terminada en «failure» (o «cancelled»: un trabajo que pasó su tope de
    tiempo cancela la corrida; cada trabajo cancelado se demuestra igual), en su PRIMER intento (una vez: el intento 2 ya no se repite) y con
    reintentoDeRed en verde. → { pedir, motivo, firmas }. */
export function decidirReintento({ run, trabajos, registros, anotaciones = {}, repo = REPO }) {
  if (run?.path !== ".github/workflows/ci.yml" || run?.repository?.full_name !== repo) return { pedir: false, motivo: "no es ci.yml de este repositorio" };
  if (run?.status !== "completed" || !["failure", "cancelled"].includes(run?.conclusion)) return { pedir: false, motivo: `terminó ${run?.status}/${run?.conclusion}` };
  if (Number(run?.run_attempt) !== 1) return { pedir: false, motivo: `es el intento ${run?.run_attempt}: el reintento de red se pide una sola vez` };
  const r = reintentoDeRed({ trabajos, registros, anotaciones });
  if (!r.ok) return { pedir: false, motivo: r.motivo };
  // Cancelada: solo si la explica el tope de tiempo de un trabajo en su preparación; si no, la canceló otra cosa (a mano, el corte al primer rojo).
  if (run.conclusion === "cancelled" && !r.firmas.some((f) => f.firma === FIRMA_TOPE)) return { pedir: false, motivo: "la corrida terminó cancelled y ningún trabajo pasó su tope de tiempo en la preparación: la canceló otra cosa (a mano o el corte al primer rojo)" };
  return { pedir: true, motivo: "", firmas: r.firmas };
}

/* ── El repaso corto tras una roja (decisión AU, 24 nov) ─────────────────────────────────────────────────────────────────────────────────── */
/* Qué trabajos de ci.yml miran «solo» (comprobado en ci.yml el 24 nov): «punta a punta · todas las fases» (regresion) y «punta a punta · ancho»
   (anchos). «confirmación» y «dispositivo» corren pruebas/correr.mjs con la regresión entera o con disp9b, sin mirar «solo», y en una dirigida
   (alcance=regresion, sin confirmar ni anchos) quedan SALTADOS los tres; si en R1 corrió alguno, R1 no es una dirigida de esta herramienta y no
   hay repaso. Los demás (alcance, la verificación, tipos · build · guardianes, seguridad, web y «al revés», que corre --grupo alreves entero) no
   miran «solo».
   24 nov (revisión de bc9a893, lo más estricto) · R1 tiene que haber fallado SOLO por pruebas con nombre (la letra de AU): todo lo que no es «todas
   las fases» ni «la tubería» terminó en verde en R1 (y anchos, confirmación y dispositivos, saltados). Sin arreglo no hay repaso: entre A y HEAD
   tiene que cambiar algo más que documentos de trabajo (una roja dos veces es roja, AG), y nada de HERRAMIENTAS (.github/, scripts/ci, el corredor,
   pruebas/lib, guardianes, el reparto): con eso, dirigida entera. Cuenta toda corrida de la rama entre R1 y R2 que no terminó en verde (roja,
   cancelada o fuera de tiempo, de cualquier evento): sus rojas e inestables se suman; una que no terminó, o una parte suya que corrió sin su línea
   RESULTADOS, y no hay cadena. */
export const TRABAJO_REGRESION = "punta a punta · todas las fases";
const OTROS_DE_PRUEBAS = /^(punta a punta · ancho|confirmación|dispositivo) /;
const esDeRegresion = (j) => nombreJ(j) === TRABAJO_REGRESION || nombreJ(j).startsWith(`${TRABAJO_REGRESION} · `);
export const esTrabajoDePruebas = (j) => esDeRegresion(j) || OTROS_DE_PRUEBAS.test(nombreJ(j));
/* 5 dic (decisión BF, punto 3) · Una parte de «al revés» (pruebas/correr.mjs --grupo alreves, en partes) también imprime su línea RESULTADOS. El repaso de
   47489198925 se negó («no falló solo por pruebas con nombre: "punta a punta · al revés · 4/8" terminó completed/failure») con alreves9vc en las rojas de
   esa línea: tocó la dirigida entera. Una parte de «al revés» ROJA vale en R1 como una de «todas las fases»: su RESULTADOS completa y coherente, con sus
   rojas con nombre y todas suites al revés del commit de R1; sus rojas (e inestables) entran al repaso y corren aquí primero. Cancelada, sin RESULTADOS o
   con RESULTADOS que no se entiende, sigue sin repaso (dirigida entera); el build, los guardianes y todo lo demás, también. Guardián
   subidaConHerramienta (repasoTrasAlReves); al revés: alrevesSubir. */
export const TRABAJO_ALREVES = "punta a punta · al revés";
export const esParteAlReves = (j) => new RegExp(`^${TRABAJO_ALREVES} · \\d+/\\d+$`).test(nombreJ(j));
const parteAlRevesRoja = (j) => esParteAlReves(j) && j?.status === "completed" && j?.conclusion === "failure";
const saltado = (j) => j?.status === "completed" && j?.conclusion === "skipped";
const lineasDe = (texto) => String(texto ?? "").replace(/^\uFEFF/, "").split(/\r?\n/).map((l) => l.replace(/^\uFEFF?\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z /, ""));

/** La línea RESULTADOS que pruebas/correr.mjs imprime al final de cada corrida (con o sin la hora delante). Tiene que haber exactamente una. */
export function resultadosDelRegistro(texto) {
  const hs = lineasDe(texto).filter((l) => l.startsWith("RESULTADOS "));
  if (!hs.length) return no("sin la línea RESULTADOS de pruebas/correr.mjs");
  if (hs.length > 1) return no(`${hs.length} líneas RESULTADOS (tiene que haber una)`);
  let r;
  try { r = JSON.parse(hs[0].slice("RESULTADOS ".length)); } catch { return no("la línea RESULTADOS no es JSON"); }
  const lista = (x) => Array.isArray(x) && x.every((n) => typeof n === "string" && NOMBRE_PRUEBA.test(n));
  if (!r || typeof r !== "object" || !["pedidas", "verdes", "rojas", "inestables"].every((k) => lista(r[k])) || typeof r.completa !== "boolean")
    return no("la línea RESULTADOS no trae pedidas, verdes, rojas, inestables y completa");
  const P = new Set(r.pedidas), V = new Set(r.verdes);
  if (![...r.verdes, ...r.rojas].every((n) => P.has(n)) || r.rojas.some((n) => V.has(n)) || !r.inestables.every((n) => V.has(n)))
    return no("la línea RESULTADOS no es coherente (verdes o rojas fuera de las pedidas, una prueba en las dos, o una inestable que no es verde)");
  if (r.completa && (r.pedidas.some((n) => !V.has(n) && !r.rojas.includes(n)) || (Array.isArray(r.delCarril) && r.delCarril.length)))
    return no("la línea RESULTADOS dice completa y una pedida no tiene resultado (o falló el carril)");
  return { ok: true, r };
}

/** Las entradas de una corrida a mano, del nombre del paso «entradas: …» del trabajo «alcance» (como corridaDeProduccion en corrida.mjs).
    GitHub puede cortar un nombre largo: sin el final («» · aprobar=… · medir=…»), el último nombre de «solo» puede estar a medias y no se usa. */
export function entradasDe(trabajos) {
  const al = (trabajos ?? []).filter((j) => /^alcance \(/.test(nombreJ(j)));
  if (al.length !== 1) return no(`«alcance»: ${al.length} trabajo(s); tiene que haber uno`);
  const es = (al[0].steps ?? []).map((s) => String(s?.name ?? "")).filter((s) => s.startsWith("entradas: "));
  if (es.length !== 1) return no("sin el paso «entradas: …» del trabajo «alcance» (las entradas de la corrida)");
  const m = /^entradas: alcance=(\S+) · solo=«([^»]*)(» · aprobar=\S+ · medir=\S+$)?/.exec(es[0]);
  if (!m) return no(`el paso de las entradas no se entiende (${es[0].slice(0, 120)})`);
  const entera = !!m[3], solo = m[2].split(/\s+/).filter(Boolean);
  return { ok: true, alcance: m[1], solo: entera ? solo : solo.slice(0, -1), entera, vacio: !m[2].trim() };
}

/** Una dirigida ROJA (R1) leída de la API y de los registros de sus trabajos de pruebas (registros: { id del trabajo: texto }). Sale lo que pidió
    (solo = la unión de las pedidas de cada parte), sus verdes, sus rojas y sus inestables; o por qué no vale para un repaso (= dirigida entera).
    24 nov · alreves: las suites al revés del catálogo del COMMIT de R1 (git, no el registro). «todas las fases» corre solo las de punta a punta de
    «solo» (--sin-alreves): un nombre de «solo» que no pidió ninguna parte vale solo si es una suite al revés (la cubre su carril entero, que aquí
    tiene que estar en verde); sin el catálogo (null), no vale. Una suite al revés pedida por una parte de «todas las fases» tampoco. */
export function analizarDirigida({ run, trabajos, registros = {}, rama, repo = REPO, alreves = null }) {
  try {
    if (!run || typeof run !== "object") return no("corrida vacía");
    if (run.path !== ".github/workflows/ci.yml") return no(`flujo ${run.path}`);
    if (run.repository?.full_name !== repo || run.head_repository?.full_name !== repo) return no("de otro repositorio");
    if (!rama || run.head_branch !== rama) return no(`de la rama ${run.head_branch}, no de ${rama}`);
    if (run.event !== "workflow_dispatch") return no(`evento ${run.event} (el repaso es de una dirigida, a mano)`);
    if (run.status !== "completed" || run.conclusion !== "failure") return no(`terminó ${run.status}/${run.conclusion}: el repaso es de una dirigida ROJA`);
    if (run.run_attempt !== 1) return no(`intento ${run.run_attempt} (solo vale el primero)`);
    if (!SHA40.test(run.head_sha ?? "")) return no("sin el commit de la corrida");
    if (!Array.isArray(trabajos) || !trabajos.length) return no("sin trabajos");
    const en = entradasDe(trabajos);
    if (!en.ok) return en;
    // 4 dic (decisión BE) · Dos formas de dirigida: la de antes (alcance=regresion con «solo»; también un repaso rojo) y la COMPLETA de hoy
    // (alcance=todo, sin «solo», con el paso de las entradas entero: ordenCompleta). En la completa corren además los 9 dispositivos, que tienen que
    // estar todos y en verde (si no, no falló solo por pruebas con nombre); anchos y confirmación, saltados en las dos.
    const completa = en.alcance === "todo" && en.vacio && en.entera;
    if (!completa && (en.alcance !== "regresion" || en.vacio)) return no(`no es una dirigida (alcance=${en.alcance}${en.vacio ? ", sin «solo»" : ""}; una dirigida es la completa, alcance=todo sin «solo», o alcance=regresion con «solo»)`);
    const otro = trabajos.find((j) => OTROS_DE_PRUEBAS.test(nombreJ(j)) && !saltado(j) && !(completa && /^dispositivo /.test(nombreJ(j))));
    if (otro) return no(`corrió «${nombreJ(otro).slice(0, 60)}»: en una dirigida solo corren pruebas en «${TRABAJO_REGRESION}» (y, en la completa, los dispositivos; anchos y confirmación saltados)`);
    if (completa) {
      const malD = DISPOSITIVOS.find((d) => { const k = trabajos.filter((j) => nombreJ(j) === `dispositivo · ${d}`); return k.length !== 1 || !verde(k[0]); });
      if (malD) return no(`no falló solo por pruebas con nombre: «dispositivo · ${malD}» no está una vez y en verde (en la dirigida completa corren los 9)`);
    }
    const ajeno = trabajos.find((j) => !esDeRegresion(j) && !/^la tubería /.test(nombreJ(j)) && !OTROS_DE_PRUEBAS.test(nombreJ(j)) && !verde(j) && !parteAlRevesRoja(j));
    if (ajeno) return no(`no falló solo por pruebas con nombre: «${nombreJ(ajeno).slice(0, 60)}» terminó ${ajeno?.status}/${ajeno?.conclusion} (todo lo que no es «${TRABAJO_REGRESION}» ni «la tubería» tiene que estar en verde; AU)`);
    const fijo = faltaFijo(trabajos);
    if (fijo) return no(`no falló solo por pruebas con nombre: ${fijo}`);
    const reg = trabajos.filter(esDeRegresion);
    const forma = carrilCompleto(reg.map((j) => ({ ...j, status: "completed", conclusion: "success" })), TRABAJO_REGRESION);
    if (!forma.ok) return no(`los trabajos de pruebas: ${forma.motivo}`);
    const pedidas = new Set(), verdes = new Set(), rojas = new Set(), inestables = new Set();
    for (const j of reg) {
      const n = nombreJ(j).slice(0, 80);
      if (j?.status !== "completed" || !["success", "failure"].includes(j?.conclusion)) return no(`«${n}» terminó ${j?.status}/${j?.conclusion}: un trabajo de pruebas saltado, cancelado o sin terminar`);
      const x = resultadosDelRegistro(registros?.[j.id]);
      if (!x.ok) return no(`«${n}» (${j.conclusion === "failure" ? "rojo" : "verde"}): ${x.motivo}`);
      if (!x.r.completa) return no(`«${n}»: RESULTADOS dice completa:false (no todas sus pruebas corrieron hasta su resultado)`);
      if (j.conclusion === "success" && x.r.rojas.length) return no(`«${n}» en verde con rojas en RESULTADOS: no es coherente`);
      if (j.conclusion === "failure" && !x.r.rojas.length) return no(`«${n}» rojo sin ninguna prueba roja con nombre en RESULTADOS: no se sabe qué falló`);
      x.r.pedidas.forEach((t) => pedidas.add(t)); x.r.verdes.forEach((t) => verdes.add(t)); x.r.rojas.forEach((t) => rojas.add(t)); x.r.inestables.forEach((t) => inestables.add(t));
    }
    for (const t of rojas) { verdes.delete(t); inestables.delete(t); }
    if (!pedidas.size) return no("las partes no pidieron ninguna prueba");
    const alr = new Set(Array.isArray(alreves) ? alreves : []);
    // 5 dic (BF, punto 3) · Las partes ROJAS de «al revés»: como las de «todas las fases», con su RESULTADOS completa y sus rojas con nombre (suites al revés).
    const rojasAR = new Set(), inestAR = new Set();
    for (const j of trabajos.filter(parteAlRevesRoja)) {
      const n = nombreJ(j).slice(0, 80), x = resultadosDelRegistro(registros?.[j.id]);
      if (!x.ok) return no(`«${n}» (rojo): ${x.motivo}`);
      if (!x.r.completa) return no(`«${n}»: RESULTADOS dice completa:false (no todas sus suites corrieron hasta su resultado)`);
      if (!x.r.rojas.length) return no(`«${n}» rojo sin ninguna suite roja con nombre en RESULTADOS: no se sabe qué falló`);
      if (alreves === null) return no(`«${n}» rojo: sin el catálogo del commit de R1 no sé si sus rojas son suites al revés`);
      const ajenas = [...x.r.rojas, ...x.r.inestables].filter((t) => !alr.has(t));
      if (ajenas.length) return no(`«${n}»: ${ajenas.slice(0, 4).join(" ")} no es una suite al revés del commit de R1`);
      x.r.rojas.forEach((t) => rojasAR.add(t)); x.r.inestables.forEach((t) => inestAR.add(t));
    }
    for (const t of rojasAR) { rojas.add(t); inestAR.delete(t); }
    inestAR.forEach((t) => inestables.add(t));
    const repetidas = [...pedidas].filter((t) => alr.has(t));
    if (repetidas.length) return no(`«${TRABAJO_REGRESION}» corrió pruebas al revés (${repetidas.slice(0, 4).join(" ")}): las corre su carril entero (--sin-alreves)`);
    const fuera = en.solo.filter((t) => !pedidas.has(t) && !alr.has(t));
    if (fuera.length || (!completa && en.entera && [...pedidas].some((t) => !en.solo.includes(t)))) return no(`lo que pidieron las partes no es «solo» de la corrida (${fuera.slice(0, 4).join(" ") || "sobran pedidas"}${fuera.length && alreves === null ? "; sin el catálogo del commit de R1 no sé cuáles son al revés" : ""})`);
    return { ok: true, id: run.id, sha: run.head_sha, solo: [...pedidas], verdes: [...verdes], rojas: [...rojas], inestables: [...inestables] };
  } catch (err) {
    return no(`error: ${motivoDe(err)}`);
  }
}

/* Las rojas e inestables de los trabajos de pruebas de una corrida (o de su primer intento). Cada trabajo de pruebas que corrió (no saltado) tiene
   que traer RESULTADOS (de una parte cancelada también: el corredor la deja al detenerse); uno ROJO sin ninguna roja con nombre no dice qué falló.
   24 nov (revisión de bfa43c3; así, más estricto) · Una parte CANCELADA ANTES DE ARRANCAR (no llegó al corredor, no hay línea RESULTADOS) cuenta
   como «corrió sin RESULTADOS»: esa corrida deja a su R1 sin repaso ni cadena para siempre (toca la dirigida entera). */
function rojasDeTrabajos(trabajos, registros = {}, que = "", { sueltaCancelados = false } = {}) {
  try {
    if (!Array.isArray(trabajos) || !trabajos.length) return no(`sin trabajos${que}`);
    const rojas = new Set();
    for (const j of trabajos.filter(esTrabajoDePruebas)) {
      if (saltado(j)) continue;
      const x = resultadosDelRegistro(registros?.[j.id]);
      // 3 dic · Una parte CANCELADA sin RESULTADOS de una corrida cancelada que no es la de HEAD no corrió ninguna prueba: no dice qué falló, pero tampoco obliga a la dirigida entera.
      if (!x.ok && sueltaCancelados && j?.conclusion === "cancelled") continue;
      if (!x.ok) return no(`«${nombreJ(j).slice(0, 80)}»${que} terminó ${j?.status}/${j?.conclusion} y ${x.motivo}: no se sabe qué prueba falló`);
      if (j?.conclusion === "failure" && !x.r.rojas.length) return no(`«${nombreJ(j).slice(0, 80)}»${que} rojo sin ninguna prueba roja con nombre en RESULTADOS: no se sabe qué falló`);
      x.r.rojas.forEach((t) => rojas.add(t)); x.r.inestables.forEach((t) => rojas.add(t));
    }
    return { ok: true, rojas: [...rojas] };
  } catch (err) {
    return no(`error: ${motivoDe(err)}`);
  }
}

/** Una corrida de la rama entre R1 y R2 que no terminó en verde (un repaso que también salió rojo, otra dirigida, una cancelada, una que se volvió a
    correr…): sus rojas y sus inestables se suman a las que R2 tiene que repetir. Una que no terminó no vale (no se sabe qué va a decir). Una que se
    volvió a correr (intento > 1) suma TAMBIÉN las de su primer intento (intento1: { trabajos, registros }); sin poder leerlas, no hay cadena. */
export function rojasDeIntermedia({ run, trabajos, registros = {}, intento1 = null, difHead = null } = {}) {
  try {
    // 3 dic · Una corrida CANCELADA cuya cabeza no es la de HEAD (hay diferencia real entre su commit y HEAD; sin saberla, o con solo documentos, se queda estricta) no
    // obliga a la dirigida entera por una parte suya cancelada antes de arrancar: esa parte no trae RESULTADOS porque no corrió nada. Las partes que SÍ traen RESULTADOS
    // siguen sumando sus rojas e inestables, y las que terminaron sin ellas (verde o roja sin su línea) siguen rehusándose.
    const sueltaCancelados = run?.conclusion === "cancelled" && Array.isArray(difHead) && difHead.length > 0 && veredicto(difHead) !== "documentos";
    if (run?.status !== "completed") return no(`la corrida ${run?.id} todavía no terminó (${run?.status}): no se sabe qué va a decir`);
    const rojas = new Set();
    if (run?.run_attempt !== 1) {
      if (!intento1) return no(`la corrida ${run?.id} se volvió a correr (intento ${run?.run_attempt}) y no puedo leer su primer intento`);
      const q1 = rojasDeTrabajos(intento1.trabajos, intento1.registros, " (primer intento)", { sueltaCancelados });
      if (!q1.ok) return q1;
      q1.rojas.forEach((t) => rojas.add(t));
    }
    const q = rojasDeTrabajos(trabajos, registros, "", { sueltaCancelados });
    if (!q.ok) return q;
    q.rojas.forEach((t) => rojas.add(t));
    return { ok: true, id: run?.id, rojas: [...rojas] };
  } catch (err) {
    return no(`error: ${motivoDe(err)}`);
  }
}

/** Las corridas de la rama que cuentan como «entre R1 y R2»: ci.yml de este repo y de esta rama, de CUALQUIER evento, posteriores a R1 (y anteriores
    a R2 si la hay), que no terminaron en verde a la PRIMERA: rojas, canceladas, fuera de tiempo, las que se volvieron a correr (aunque acabaran en
    verde) y las que todavía no terminaron (quien las use las rehúsa). */
export function intermediasDe(corridas, { r1, r2 = null, rama, repo = REPO }) {
  return (corridas ?? []).filter((r) => r && r.path === ".github/workflows/ci.yml" && r.repository?.full_name === repo && r.head_branch === rama
    && !(r.status === "completed" && r.conclusion === "success" && r.run_attempt === 1) && Number(r.id) > Number(r1?.id) && (r2 === null || Number(r.id) < Number(r2?.id)));
}

/** ¿Una corrida no verde con rojas tenía ya el árbol de HEAD? (dif: lo que cambia entre su commit y HEAD). Vacío o solo documentos de trabajo = el
    mismo árbol: sin arreglo después de esa roja no hay repaso ni cadena (una roja dos veces es roja, AG). Sin saberlo, tampoco. */
export function sinArregloTras(dif) {
  if (!Array.isArray(dif)) return "no sé qué cambió entre ella y HEAD";
  if (!dif.length || veredicto(dif) === "documentos") return "ya salió roja con el mismo árbol que HEAD (o solo cambian documentos de trabajo): sin arreglo no hay repaso (una roja dos veces es roja, AG)";
  return "";
}

/** Lo que cambió entre A (el commit de R1) y HEAD: sin arreglo no hay repaso (vacío o solo documentos de trabajo: una roja dos veces es roja, AG) y
    con HERRAMIENTAS (.github/, scripts/ci, el corredor, pruebas/lib, guardianes, el reparto) tampoco: dirigida entera. */
export function difDeArreglo(dif) {
  if (!Array.isArray(dif)) return no("sin la lista de lo que cambió entre A y HEAD");
  const h = dif.filter((f) => casa(HERRAMIENTAS, f));
  if (h.length) return no(`entre A y HEAD cambiaron herramientas del CI (${h.slice(0, 4).join(", ")}${h.length > 4 ? "…" : ""}): no hay repaso ni cadena, toca la dirigida entera`);
  if (!dif.length || veredicto(dif) === "documentos") return no("sin arreglo no hay repaso: entre A y HEAD solo cambian documentos de trabajo, o nada (una roja dos veces es roja, AG)");
  return { ok: true };
}

/** La lista del repaso: rojas e inestables de R1 y de las rojas posteriores, la propuesta desde A (diff A..HEAD, con --mas) y, para que la cadena
    cubra la entrega, las de punta a punta de la propuesta de la entrega (origin/main..HEAD) que no salieron en verde en R1. Nunca resta. */
export function listaDelRepaso({ r1, extra = [], desdeA = [], total = [] }) {
  const sel = new Map(), pon = (n, por) => { if (!sel.has(n)) sel.set(n, []); if (!sel.get(n).includes(por)) sel.get(n).push(por); };
  for (const n of r1.rojas) pon(n, "roja en R1");
  for (const n of r1.inestables) pon(n, "inestable en R1");
  for (const n of extra) pon(n, "roja en una corrida posterior a R1");
  for (const t of desdeA) pon(t.nombre, `desde A: ${(t.por ?? []).join(", ") || "propuesta"}`);
  const verdesR1 = new Set(r1.verdes);
  for (const t of total) if (t.carril !== "alreves" && !verdesR1.has(t.nombre)) pon(t.nombre, "de la entrega y no salió en verde en R1");
  return [...sel].map(([nombre, por]) => ({ nombre, por }));
}

/** ¿La cadena R1 (dirigida roja) + R2 (repaso en verde) es evidencia para subir el árbol de HEAD? (decisión AU). Un solo eslabón: las verdes de R1
    y lo que corrió R2; nada de una corrida anterior a R1. R2 pasa TODO lo que evaluarCorrida le exige a una corrida (primer intento, árbol,
    EVIDENCIA, trabajos fijos, «al revés» entero, tubería y trabajos en verde) y además: R2 ⊇ rojas e inestables de R1 y de las corridas no verdes
    entre R1 y R2 ∪ propuesta(A..HEAD), y verdes(R1) ∪ R2 ⊇ propuesta(origin/main..HEAD) (las de «al revés» las cubre su carril entero en R2, como
    hoy). No vale con .github/ cambiado en la entrega (completa), ni sin arreglo o con herramientas cambiadas entre A y HEAD (difAHead). */
export function evaluarCadena({ r1, r2, intermedias = [], rama, repo = REPO, arbolHead, arbolDeRun, difRunHead, aEsAncestro = false, difAHead = null, propuestaTotal = [], propuestaDesdeA = [], completa = false }) {
  try {
    if (completa) return no("la entrega toca .github/: la cadena roja + repaso no vale, hace falta una corrida COMPLETA (decisión AM)");
    const a = analizarDirigida({ ...r1, rama, repo });
    if (!a.ok) return no(`R1: ${a.motivo}`);
    if (!a.rojas.length) return no("R1 no tiene ninguna prueba roja con nombre");
    if (aEsAncestro !== true) return no(`el commit de R1 (${String(a.sha).slice(0, 12)}) no es ancestro de HEAD`);
    const arr = difDeArreglo(difAHead);
    if (!arr.ok) return arr;
    const v = evaluarCorrida({ run: r2?.run, trabajos: r2?.trabajos, registro: r2?.registro, rama, repo, arbolHead, arbolDeRun, difRunHead, propuesta: [], completa: false, reintento: r2?.reintento ?? null });
    if (!v.ok) return no(`R2: ${v.motivo}`);
    if (!(Number(r2.run.id) > Number(a.id))) return no("R2 no es posterior a R1");
    const regOk = carrilCompleto(r2.trabajos, TRABAJO_REGRESION).ok || carrilCompleto(r2.trabajos, "confirmación · dos veces seguidas").ok;
    if (!regOk) return no("R2: la punta a punta no corrió entera");
    const s2 = v.ev.solo === "todas" ? null : new Set(v.ev.solo);
    const enR2 = (n) => s2 === null || s2.has(n);
    const extra = new Set();
    for (const x of intermediasDe(intermedias.map((i) => i?.run), { r1: { id: a.id }, r2: r2.run, rama, repo })) {
      const i = intermedias.find((y) => y?.run === x), q = rojasDeIntermedia(i);
      if (!q.ok) return no(`la corrida ${x.id}, no verde entre R1 y R2: ${q.motivo}`);
      const tras = q.rojas.length ? sinArregloTras(i?.difHead) : "";
      if (tras) return no(`la corrida ${x.id}, roja entre R1 y R2 (${q.rojas.slice(0, 4).join(" ")}): ${tras}`);
      q.rojas.forEach((t) => extra.add(t));
    }
    const rojas = [...new Set([...a.rojas, ...a.inestables, ...extra])];
    const sinRojas = rojas.filter((t) => !enR2(t));
    if (sinRojas.length) return no(`R2 no repite las rojas de R1 (y de las corridas no verdes posteriores): falta ${sinRojas.slice(0, 8).join(" ")}`);
    const sinA = propuestaDesdeA.filter((t) => !enR2(t.nombre));
    if (sinA.length) return no(`R2 no corre la propuesta desde el commit de R1 (A..HEAD): falta ${sinA.slice(0, 8).map((t) => t.nombre).join(" ")}`);
    const verdesR1 = new Set(a.verdes.filter((t) => !extra.has(t)));
    const sinCubrir = propuestaTotal.filter((t) => !(t.carril === "alreves" || enR2(t.nombre) || verdesR1.has(t.nombre)));
    if (sinCubrir.length) return no(`entre las verdes de R1 y R2 no se cubre la propuesta de la entrega (origin/main..HEAD): falta ${sinCubrir.slice(0, 8).map((t) => t.nombre).join(" ")}`);
    return { ok: true, ev: v.ev, r1: a, rojas, extra: [...extra] };
  } catch (err) {
    return no(`error: ${motivoDe(err)}`);
  }
}

/* ── El cableado de la cadena y del repaso, con lo de verdad inyectado ───────────────────────────────────────────────────────────────────── */
/* 24 nov (revisión de bc9a893) · Lo que cmdSubir y cmdRepaso armaban a mano (qué corridas, qué commit, qué propuesta, qué intermedias) vive aquí,
   con la API y git detrás de «io»: ioReal en lo de verdad y uno de mentira en los casos. Así los casos prueban el cableado entero y no solo las
   funciones puras: dejar sin la propuesta desde A o sin la de la entrega, dar por ancestro lo que no lo es, olvidar una corrida intermedia,
   maquillar R1 o saltarse lo de las herramientas entre A y HEAD tumba un caso (guardián subidaConHerramienta; al revés: alrevesSubir).
   io: corrida(id) · corridas() (todas las de ci.yml de la rama, de cualquier evento y estado, la más nueva primero) · trabajos(id) ·
       trabajosIntento(id, n) (los del intento n) · registro(idTrabajo) · anotaciones(idTrabajo) (las del check-run, para el reintento de red) · tenerCommit(sha) · arbol(sha) · difNombres(a, b) (git diff --name-only
       a b) · esAncestro(sha) (de HEAD) · planear(base, mas) (las clases y la dirigida propuesta desde «base» hasta HEAD) · alreves(sha) (las suites
       al revés del catálogo de ese commit). */
async function registrosDe(io, trabajos) {
  const registros = {};
  for (const j of trabajos.filter((x) => (esTrabajoDePruebas(x) && !saltado(x)) || parteAlRevesRoja(x))) { try { registros[j.id] = await io.registro(j.id); } catch { /* sin registro: RESULTADOS dirá que falta */ } }
  return registros;
}
export async function cargarCorrida(io, run) {
  const trabajos = await io.trabajos(run.id);
  return { run, trabajos, registros: await registrosDe(io, trabajos) };
}
/** Una corrida no verde entre R1 y R2: como cargarCorrida, más su PRIMER intento si se volvió a correr (intento1) y lo que cambia entre su commit y
    HEAD (difHead, para «sin arreglo no hay repaso»). Lo que no se pueda leer queda vacío y la evaluación lo rehúsa. */
export async function cargarIntermedia(io, run) {
  const c = await cargarCorrida(io, run);
  if (run?.status === "completed" && run?.run_attempt !== 1) {
    try { const t1 = await io.trabajosIntento(run.id, 1); c.intento1 = { trabajos: t1, registros: await registrosDe(io, t1) }; } catch { /* sin su primer intento: se rehúsa */ }
  }
  c.difHead = SHA40.test(run?.head_sha ?? "") && (await io.tenerCommit(run.head_sha)) === true ? await io.difNombres(run.head_sha, "HEAD") : null;
  return c;
}

/** Los argumentos de evaluarCadena para R1 (una corrida roja de la lista, tal cual) y R2 (una candidata ya leída: { run, trabajos, registro,
    arbolDeRun, difRunHead }), sacados de io y de nada más. */
export async function armarCadena({ r1, r2, corridas, p, rama, repo = REPO, arbolHead, io }) {
  const A = r1?.head_sha;
  const tengo = SHA40.test(A ?? "") && (await io.tenerCommit(A)) === true;
  const aEsAncestro = tengo && (await io.esAncestro(A)) === true;
  const difAHead = tengo ? await io.difNombres(A, "HEAD") : null;
  const propuestaDesdeA = aEsAncestro ? (await io.planear(A, [])).d.pruebas : [];
  const intermedias = [];
  for (const r of intermediasDe(corridas, { r1, r2: r2.run, rama, repo })) intermedias.push(await cargarIntermedia(io, r));
  return { r1: { ...(await cargarCorrida(io, r1)), alreves: tengo ? await io.alreves(A) : null }, r2, intermedias, rama, repo, arbolHead, arbolDeRun: r2.arbolDeRun, difRunHead: r2.difRunHead, aEsAncestro, difAHead,
    propuestaTotal: p.d.pruebas, propuestaDesdeA, completa: p.ex.corrida === "completa" };
}

/** 3 dic (punto 5) · De una corrida en su intento 2: lo que reintentoDeRed dice de su intento 1 (sus trabajos de la API, y el registro y las
    anotaciones de cada trabajo rojo). En otro intento, null. Sin poder leerlo, { ok: false } (y evaluarCorrida no acepta el intento 2). */
export async function intento1DeRed(io, run) {
  if (run?.run_attempt !== 2) return null;
  let t1;
  try { t1 = await io.trabajosIntento(run.id, 1); } catch (e) { return no(`no pude leer su intento 1 (${motivoDe(e)})`); }
  const registros = {}, anotaciones = {};
  for (const j of rojosDelIntento(t1)) {
    try { registros[j.id] = await io.registro(j.id); } catch { /* sin registro: no se puede demostrar y se rehúsa */ }
    try { anotaciones[j.id] = await io.anotaciones(j.id); } catch { /* sin anotaciones: el tope de tiempo o el runner sin comunicación no se demuestran */ }
  }
  return reintentoDeRed({ trabajos: t1, registros, anotaciones });
}

/** c. de --subir: la evidencia del CI para el árbol de HEAD. Una corrida verde que lo cubra (evaluarCorrida) o, si no, la cadena de un eslabón
    (evaluarCadena; solo en el camino de la dirigida: nunca con .github/ ni en la vía rápida). → { hallada, cadena, motivos, motivosCadena }. */
export async function buscarEvidencia({ p, rama, repo = REPO, arbolHead, io }) {
  const corridas = (await io.corridas()) ?? [];
  const motivos = [], motivosCadena = [], candidatas = [];
  for (const r of corridas.filter((x) => x?.status === "completed" && x?.conclusion === "success").slice(0, 30)) {
    if (!SHA40.test(r.head_sha ?? "")) continue;
    if ((await io.tenerCommit(r.head_sha)) !== true) { motivos.push(`${r.id}: no tengo su commit`); continue; }
    const arbolDeRun = await io.arbol(r.head_sha);
    const difRunHead = await io.difNombres(r.head_sha, "HEAD");
    if (arbolDeRun !== arbolHead && veredicto(difRunHead) !== "documentos") { motivos.push(`${r.id}: otro árbol`); continue; }
    const trabajos = await io.trabajos(r.id), tub = trabajos.filter((j) => /^la tubería /.test(nombreJ(j)));
    let registro = "";
    if (tub.length === 1) { try { registro = await io.registro(tub[0].id); } catch { motivos.push(`${r.id}: no pude leer el registro de «la tubería»`); continue; } }
    const reintento = await intento1DeRed(io, r);
    // 4 dic (decisión BE) · Siempre una corrida COMPLETA (alcance=todo, sin «solo», todos sus carriles y dispositivos): la dirigida con «solo» ya no
    // es evidencia sola; lo que sí sigue valiendo con «solo» es el repaso de la cadena (abajo, AU).
    const v = evaluarCorrida({ run: r, trabajos, registro, rama, repo, arbolHead, arbolDeRun, difRunHead, propuesta: p.d.pruebas, completa: true, reintento });
    if (v.ok) return { hallada: r, cadena: null, motivos, motivosCadena, firmas: v.firmas ?? null };
    motivos.push(`${r.id}: ${v.motivo}`);
    candidatas.push({ run: r, trabajos, registro, arbolDeRun, difRunHead, reintento });
  }
  if (p.ex.corrida !== "dirigida" || !candidatas.length) return { hallada: null, cadena: null, motivos, motivosCadena };
  const rojas = corridas.filter((r) => r?.event === "workflow_dispatch" && r?.status === "completed" && r?.conclusion === "failure");
  for (const r2 of candidatas) {
    for (const r1 of rojas.filter((r) => Number(r.id) < Number(r2.run.id)).slice(0, 5)) {
      const v = evaluarCadena(await armarCadena({ r1, r2, corridas, p, rama, repo, arbolHead, io }));
      if (v.ok) return { hallada: null, cadena: { r1, r2: r2.run, v }, motivos, motivosCadena };
      motivosCadena.push(`${r1.id}→${r2.run.id}: ${v.motivo}`);
    }
  }
  return { hallada: null, cadena: null, motivos, motivosCadena };
}

/** Lo que --repaso necesita antes de lanzar nada: R1 (por su número) con todas sus condiciones, el arreglo entre A y HEAD (sin herramientas), las
    corridas no verdes posteriores y la lista (listaDelRepaso). → { ok: false, motivo } o { ok: true, run, a, A, difAHead, extra, posteriores, pt,
    pa, lista }. */
export async function prepararRepaso({ id, rama, repo = REPO, mas = [], io }) {
  if (!/^\d+$/.test(String(id ?? ""))) return no("--repaso <id de la corrida roja> (el número de la corrida de la dirigida que salió roja)");
  const run = await io.corrida(id);
  const alreves = SHA40.test(run?.head_sha ?? "") && (await io.tenerCommit(run.head_sha)) === true ? await io.alreves(run.head_sha) : null;
  const a = analizarDirigida({ ...(await cargarCorrida(io, run)), rama, repo, alreves });
  if (!a.ok) return no(`la corrida ${id} no vale para un repaso: ${a.motivo}`);
  if (!a.rojas.length) return no(`la corrida ${id} no tiene ninguna prueba roja con nombre`);
  const A = a.sha;
  if ((await io.tenerCommit(A)) !== true) return no(`no tengo el commit ${A.slice(0, 12)} de la corrida ${id}`);
  if ((await io.esAncestro(A)) !== true) return no(`el commit de R1 (${A.slice(0, 12)}) no es ancestro de HEAD (¿rebase?)`);
  const difAHead = await io.difNombres(A, "HEAD");
  const arr = difDeArreglo(difAHead);
  if (!arr.ok) return arr;
  const corridas = (await io.corridas()) ?? [];
  if (!corridas.some((r) => r?.id === a.id)) return no(`la corrida ${id} no está entre las ${corridas.length} últimas corridas de ${rama}: no puedo ver todas las posteriores`);
  const extra = new Set(), posteriores = intermediasDe(corridas, { r1: { id: a.id }, rama, repo });
  for (const r of posteriores) {
    const i = await cargarIntermedia(io, r), q = rojasDeIntermedia(i);
    if (!q.ok) return no(`la corrida ${r.id}, posterior a R1 y no verde: ${q.motivo}`);
    const tras = q.rojas.length ? sinArregloTras(i.difHead) : "";
    if (tras) return no(`la corrida ${r.id}, posterior a R1 y roja (${q.rojas.slice(0, 4).join(" ")}): ${tras}`);
    q.rojas.forEach((t) => extra.add(t));
  }
  const pt = await io.planear("origin/main", []);
  if (pt.ex.corrida === "completa") return no("la entrega toca .github/: la cadena roja + repaso no vale, hace falta una corrida COMPLETA (decisión AM)");
  const pa = await io.planear(A, mas);
  const errores = [...(pa.d.errores ?? []), ...(pt.d.errores ?? [])];
  if (errores.length) return no(errores.join(" · "));
  return { ok: true, run, a, A, difAHead, extra: [...extra], posteriores, pt, pa, lista: listaDelRepaso({ r1: a, extra: [...extra], desdeA: pa.d.pruebas, total: pt.d.pruebas }) };
}

/** 3 dic · El árbol con cambios sin commit: la herramienta para (nunca restaura sola) y dice QUÉ archivos son. Un reinicio que corta una prueba al revés deja un
    archivo mutado en el árbol; sin esta lista, el «cambios sin commit» se tomaba por trabajo propio o se perdía tiempo buscándolo. porcelain = la salida de
    `git status --porcelain`; → null si está limpio, o el mensaje «FALTA: …» con los archivos (hasta 15) y qué hacer. */
export function mensajeArbolSucio(porcelain) {
  const l = String(porcelain ?? "").split("\n").map((x) => x.trimEnd()).filter(Boolean);
  if (!l.length) return null;
  const lista = l.slice(0, 15).map((x) => `    ${x}`).join("\n") + (l.length > 15 ? `\n    … y ${l.length - 15} más` : "");
  return `FALTA: el árbol tiene cambios sin commit (${l.length} archivo${l.length === 1 ? "" : "s"}):\n${lista}\n  Pueden ser restos de una prueba al revés cortada (un reinicio la dejó a medias con un archivo mutado). No restauro nada solo: mira \`git diff\`, restaura lo que sea un resto (git checkout -- <archivo>) o haz commit de lo tuyo, y repite la orden.`;
}
const estadoSucio = () => git("status", "--porcelain");

/** a. El árbol y la base. entre (revisión del punto 3): { main, pruebas, despliegue: [archivos de clase «despliegue» entre origin/pruebas y
    origin/main], headEsMain }: con dos subidas a la vez, una con despliegue espera «verificación · imágenes» entre su push a main y el de pruebas; si
    otra empujara main y pruebas juntos en ese rato, pruebas recibiría el despliegue sin sus imágenes verificadas: FALTA. Con HEAD = origin/main (la
    subida que se cortó en ese rato, repetida) no falta: el plan espera las imágenes antes de pruebas (clasesDelEmpuje).
    9 dic · Si HEAD desciende de origin/main, ese FALTA lleva pendienteDeImagenes: decidirSubida lo decide en c., con la evidencia del CI (una subida
    muerta en esperar-imagenes dejaba pruebas detrás para siempre y repetirla desde origin/main repetía su código viejo). */
export function comprobarBase({ limpio, mainEsAncestro, pruebasEsAncestro, sucios = null, sueltas = [], entre = null }) {
  const out = [];
  if (entre && entre.main !== entre.pruebas && entre.despliegue?.length) {
    const que = `origin/pruebas (${String(entre.pruebas).slice(0, 12)}) va detrás de origin/main (${String(entre.main).slice(0, 12)}) y lo que hay entre ambos toca el despliegue (${entre.despliegue.slice(0, 4).join(", ")}${entre.despliegue.length > 4 ? ` y ${entre.despliegue.length - 4} más` : ""})`;
    out.push(entre.headEsMain ? { ok: true, linea: `CORRIÓ: ${que}; HEAD es origin/main: esta subida empuja pruebas solo DESPUÉS de «verificación · imágenes» en verde` }
      : { ok: false, ...(mainEsAncestro ? { pendienteDeImagenes: true, que } : {}), linea: `FALTA: ${que}: otra subida espera «verificación · imágenes» antes de empujar pruebas; empujar ahora main y pruebas juntos llevaría el despliegue a pruebas sin sus imágenes verificadas. Espera a que termine (main y pruebas iguales), ponte al día y repite la orden; si se cortó, termínala repitiendo --subir desde origin/main (con HEAD = origin/main espera las imágenes antes de pruebas)` });
  }
  // 3 dic · Una instantánea de la rama remota de trabajo sin su vuelta en lo que se sube: quien la unió se trajo el árbol de otro encargo.
  if (sueltas?.length) out.push({ ok: false, linea: `FALTA: en origin/main..HEAD hay ${sueltas.length} instantánea(s) de subir.mjs sin su vuelta (${sueltas.map((x) => String(x).slice(0, 12)).join(", ")}): traen el árbol de otro encargo; deshaz esa unión (git revert -m 1 <la unión>) y une la rama remota cuando tenga la vuelta` });
  out.push(limpio ? { ok: true, linea: "CORRIÓ: git status limpio" } : { ok: false, linea: mensajeArbolSucio(sucios) ?? "FALTA: el árbol tiene cambios sin commit (git status no está limpio)" });
  out.push(mainEsAncestro ? { ok: true, linea: "CORRIÓ: HEAD desciende de origin/main" } : { ok: false, linea: "FALTA: ponerse al día: origin/main avanzó y HEAD no desciende de él (merge de origin/main, y la evidencia del CI otra vez)" });
  out.push(pruebasEsAncestro ? { ok: true, linea: "CORRIÓ: origin/pruebas es ancestro de HEAD (el empuje no necesita forzar)" } : { ok: false, linea: "FALTA: origin/pruebas no es ancestro de HEAD: el empuje necesitaría forzar y esta herramienta nunca fuerza" });
  return out;
}

/** Las clases con las que se arma el empuje: las de la entrega y, si HEAD es origin/main con un despliegue entre origin/pruebas y origin/main
    (comprobarBase), también «despliegue» (main primero, las imágenes en verde y después pruebas). */
export function clasesDelEmpuje(cl = [], entre = null) {
  return entre && entre.main !== entre.pruebas && entre.despliegue?.length && entre.headEsMain && !cl.includes("despliegue") ? [...cl, "despliegue"] : cl;
}

/** d. Qué se empuja y en qué orden. Nunca forzado; con despliegue, main primero y pruebas solo después de «verificación · imágenes» en verde. */
export function planDeEmpuje({ clases: cl, rama, remotaRama, head, propia = true, remotaEsAncestro = true }) {
  const pasos = [];
  // 3 dic · Desde un encargo (rama local que no es la remota) la rama remota de trabajo no se toca; y nunca si empujarla pediría forzar.
  if (remotaRama !== head) {
    if (propia && remotaEsAncestro) pasos.push({ tipo: "push", args: ["push", "origin", `HEAD:refs/heads/${rama}`] });
    else pasos.push({ tipo: "nota", linea: `NO SE TOCA: la rama remota de trabajo ${rama} (${!propia ? "la subida sale de un encargo: va directa a main y pruebas" : "su punta no es ancestro de HEAD: trae instantáneas y vueltas de los encargos; no hace falta unirla (las corridas van sobre una instantánea y la evidencia se busca por árbol)"})` });
  }
  if (cl.includes("despliegue")) {
    pasos.push({ tipo: "push", args: ["push", "origin", "HEAD:main"] });
    pasos.push({ tipo: "esperar-imagenes" });
    pasos.push({ tipo: "push", args: ["push", "origin", "HEAD:pruebas"] });
  } else pasos.push({ tipo: "push", args: ["push", "--atomic", "origin", "HEAD:main", "HEAD:pruebas"] });
  pasos.push({ tipo: "comprobar-ramas" });
  return pasos;
}

/** e. Lo que contesta /api/salud del sandbox (pública, fuera de Access): el commit que sirve, si la salud está bien y sus migraciones. 23 dic: antes se leía del
    registro de estado-sandbox.yml, que desde S-12 ya no imprime el commit, y la espera no terminaba nunca. Sin JSON, sin ok o con otro commit → no sirve. */
export function estadoDelSandbox(texto, head) {
  let s = null;
  try { s = JSON.parse(String(texto ?? "")); } catch { /* sin JSON no hay nada que leer */ }
  const servido = /^[0-9a-f]{7,40}$/.test(s?.commit ?? "") ? s.commit : "";
  return { servido, ok: s?.ok === true, sirve: s?.ok === true && !!servido && SHA40.test(head ?? "") && head.startsWith(servido), migraciones: s?.base?.migraciones ?? null };
}
export const SALUD_SANDBOX = "https://pruebas.tolatino.com/api/salud";
/** curl y no fetch: respeta el proxy del entorno. Lo que falle (red, 5xx sin cuerpo) es «todavía no», nunca una excepción. */
const saludDelSandbox = () => spawnSync("curl", ["-s", "-m", "20", "-H", "cache-control: no-cache", SALUD_SANDBOX], { encoding: "utf8" }).stdout ?? "";

/* ── Lo de verdad (git, gh) ──────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const git = (...a) => execFileSync("git", a, { cwd: RAIZ, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256 * 1024 * 1024 });
const gitOk = (...a) => { try { git(...a); return true; } catch { return false; } };
// Revisión del punto 3 · Lo que habla con origin mientras se tiene el cerrojo de la instantánea (ls-remote, fetch, push) lleva tope: una red colgada no
// deja al dueño vivo más de 10 min con él (los demás lo darían por muerto y entrarían a la vez).
const RED_MS = 30_000;
const gitRed = (...a) => execFileSync("git", a, { cwd: RAIZ, encoding: "utf8", timeout: RED_MS, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
const gh = (...a) => execFileSync("gh", a, { cwd: RAIZ, encoding: "utf8", timeout: 60_000, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
const api = (ruta) => JSON.parse(gh("api", "-H", "Accept: application/vnd.github+json", ruta));
const registroDe = (repo, id) => gh("api", `repos/${repo}/actions/jobs/${id}/logs`);
// 3 dic (punto 5) · Las anotaciones del check-run de un trabajo (el id del trabajo es el de su check-run): el tope de tiempo y el runner sin comunicación.
const anotacionesDe = (repo, id) => { const d = api(`repos/${repo}/check-runs/${id}/annotations?per_page=100`); if (!Array.isArray(d)) throw new Error("anotaciones sin lista"); return d; };
// ESPERA-FIJA: el sondeo de la API de GitHub va cada 25 s (no hay a qué engancharse para saber que una corrida terminó).
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
class SinGithub extends Error {}

function trabajosDe(repo, id) {
  const d = api(`repos/${repo}/actions/runs/${id}/jobs?filter=latest&per_page=100`);
  if (!Array.isArray(d?.jobs) || d.total_count !== d.jobs.length) throw new Error(`lista de trabajos incompleta (${d?.jobs?.length} de ${d?.total_count})`);
  return d.jobs;
}
/* Los trabajos de un intento concreto (el primero, de una corrida que se volvió a correr). Incompleta = error (quien la pide lo rehúsa). */
function trabajosDeIntento(repo, id, n) {
  const d = api(`repos/${repo}/actions/runs/${id}/attempts/${n}/jobs?per_page=100`);
  if (!Array.isArray(d?.jobs) || d.total_count !== d.jobs.length) throw new Error(`lista de trabajos del intento ${n} incompleta (${d?.jobs?.length} de ${d?.total_count})`);
  return d.jobs;
}

/** git diff --raw --no-renames -z → { archivos, estados: { f: "A"|"M"|"D"… }, modos: { f: [antes, después] } } (revisión de 31e2974: el estado
    dice si una prueba es nueva y el modo, si es un enlace simbólico o un submódulo). Puro (los casos lo prueban). */
export function parsearRaw(texto) {
  const p = String(texto ?? "").split("\0"), archivos = [], estados = {}, modos = {};
  for (let i = 0; i + 1 < p.length; i += 2) {
    const m = /^:(\d{6}) (\d{6}) [0-9a-f]+ [0-9a-f]+ ([A-Z])\d*$/.exec(p[i].replace(/^\n/, ""));
    if (!m || !p[i + 1]) continue;
    archivos.push(p[i + 1]); estados[p[i + 1]] = m[3]; modos[p[i + 1]] = [m[1], m[2]];
  }
  return { archivos, estados, modos };
}
/** git diff -U0 → { renglones: { f: añadidos y quitados }, quitados: { f: solo los quitados } }. Puro. */
export function parsearDiff(texto) {
  const renglones = {}, quitados = {};
  let f = null, hunk = false;
  for (const l of String(texto ?? "").split("\n")) {
    if (l.startsWith("diff --git ")) { f = null; hunk = false; continue; }
    if (!hunk && l.startsWith("+++ ")) { f = l === "+++ /dev/null" ? f : l.slice(6); if (f) { renglones[f] ??= []; quitados[f] ??= []; } continue; }
    if (!hunk && l.startsWith("--- ")) { if (l !== "--- /dev/null") { f = l.slice(6); renglones[f] ??= []; quitados[f] ??= []; } continue; }
    if (l.startsWith("@@")) { hunk = true; continue; }
    if (hunk && f && (l.startsWith("+") || l.startsWith("-"))) { renglones[f].push(l.slice(1)); if (l.startsWith("-")) quitados[f].push(l.slice(1)); }
  }
  return { renglones, quitados };
}
function diffDe(base, cabeza) {
  const { archivos, estados, modos } = parsearRaw(git("diff", "--no-renames", "--raw", "-z", `${base}...${cabeza}`));
  const { renglones, quitados } = parsearDiff(git("diff", "--no-renames", "--no-color", "-U0", `${base}...${cabeza}`));
  // El archivo entero de la cabeza de lo que se mira (no los documentos, las imágenes ni lo borrado): las señales de la vía rápida de código.
  const textos = {};
  for (const f of archivos) {
    if (DOC.has(f) || SIN_RENGLONES.test(f) || estados[f] === "D" || !/^(apps|packages)\//.test(f)) continue;
    try { textos[f] = git("show", `${cabeza}:${f}`); } catch { /* sin él: clases() dice que no se puede mirar */ }
  }
  return { archivos, renglones, info: { estados, modos, textos, quitados } };
}

function catalogoEn(cabeza) {
  return catalogoDe(git("ls-tree", "--name-only", "-z", cabeza, "pruebas/e2e/", "pruebas/alreves/").split("\0").filter(Boolean));
}
const buscarEn = (cabeza) => (aguja) => {
  try { return git("grep", "-l", "-F", "-e", aguja, cabeza, "--", "pruebas/e2e", "pruebas/alreves").split("\n").filter(Boolean).map((l) => l.slice(cabeza.length + 1)); }
  catch { return []; }
};
/** 29 nov · Lo que porMigracion lee de git: el texto de la migración en la cabeza y el archivo de la última definición de una función ANTES de ella
    (antes) y, desde el 30 nov, todas las anteriores (todas). */
const migrEn = (cabeza) => {
  const defs = (x, f) => {
    let l = [];
    try { l = git("grep", "-l", "-i", "-E", `create +(or +replace +)?function +("?[a-z_0-9]+"?\\.)?"?${x}"? *\\(`, cabeza, "--", "packages/db/migrations").split("\n").filter(Boolean).map((z) => z.slice(cabeza.length + 1)); } catch { l = []; }
    return l.filter((z) => RE_MIGRACION.test(z) && z < f).sort();
  };
  return { texto: (f) => git("show", `${cabeza}:${f}`), antes: (x, f) => defs(x, f).pop() ?? null, todas: (x, f) => defs(x, f) };
};
// Los nombres, con el MISMO código que usa el CI en «cambios»: pruebas/correr.mjs --comprobar (sale con 2 si uno no existe).
const validarConCorredor = (nombres) => {
  const p = spawnSync(process.execPath, [join(RAIZ, "pruebas/correr.mjs"), "--comprobar", ...nombres], { cwd: RAIZ, encoding: "utf8", timeout: 60_000 });
  return p.status === 0 ? { ok: true } : { ok: false, motivo: `${(p.stderr || p.stdout || "").trim().split("\n")[0] || `salió con ${p.status}`}` };
};

/** Las listas de origin/main (si allí existe esta herramienta): manda la unión con las de HEAD (lo más estricto). */
/** La herramienta de origin/main (si allí existe), cargada desde SU texto (nunca la de la cabeza): manda la unión con las listas de HEAD (lo más
    estricto). show(ruta) da el texto de origin/main (git show; inyectable para los casos); sin la herramienta, o si no carga, null, y porque(motivo) recibe
    la razón con el nombre del archivo (planear la pone en la salida). */
export async function deMain({ show = (f) => git("show", `origin/main:${f}`), porque = () => {} } = {}) {
  const no = (motivo) => { porque(motivo); return null; };
  let fuente = null;
  try { fuente = show("scripts/ci/subir.mjs"); } catch { return no("origin/main no tiene scripts/ci/subir.mjs"); }
  if (typeof fuente !== "string" || !fuente) return no("scripts/ci/subir.mjs de origin/main está vacío");
  const faltan = [];
  const d = mkdtempSync(join(tmpdir(), "subir-main-"));
  try {
    mkdirSync(join(d, "scripts", "ci"), { recursive: true });
    writeFileSync(join(d, "scripts", "ci", "subir.mjs"), fuente);
    // 12 dic · TODO lo local que el fuente de main declare, no una lista fija (BF añadió reuso.mjs y la lista fija dejaba deMain en null para siempre: la vía rápida de
    // diseño, que exige las dos listas, quedaba apagada). Se leen del propio fuente: import/export … from "./x.mjs" y require("./x.cjs") / createRequire(…)("../../x.cjs"),
    // y de cada archivo copiado los suyos, recursivo. Cada uno, con SU texto de origin/main y en su misma ruta.
    // 2 ene · La búsqueda es de texto y puede hallar uno que solo sale en una cadena o un comentario (pruebas/lib/l.cjs, del ejemplo de sus propios casos: al llegar a main
    // dejó deMain en null para siempre). Por eso el que no está en main no decide nada: se apunta y se carga. Quien decide es Node, al importar: si de verdad se carga y
    // falta, la importación falla y la respuesta es null, con el nombre del archivo.
    // En un .mjs: import/export … from y createRequire(import.meta.url)("…"); en un .cjs: require("./…"). El «require(» suelto NO se busca en los .mjs: subir.mjs trae
    // archivos de mentira en cadenas (sus casos) que lo nombran.
    const RE_MJS = [/(?:^|[\n;])\s*(?:import|export)\b[^"'`;]*?\bfrom\s*["'](\.{1,2}\/[^"']+\.[cm]?js)["']/g, /(?:^|[\n;])\s*import\s*["'](\.{1,2}\/[^"']+\.[cm]?js)["']/g, /\bcreateRequire\(import\.meta\.url\)\(\s*["'](\.{1,2}\/[^"']+\.[cm]?js)["']\s*\)/g];
    const RE_CJS = [/\brequire\(\s*["'](\.{1,2}\/[^"']+\.[cm]?js)["']\s*\)/g];
    const vistos = new Set(["scripts/ci/subir.mjs"]), cola = [["scripts/ci/subir.mjs", fuente]];
    while (cola.length) {
      const [ruta, txt] = cola.pop();
      for (const re of ruta.endsWith(".cjs") ? RE_CJS : RE_MJS) {
        for (const m of txt.matchAll(re)) {
          const f = posix.normalize(posix.join(posix.dirname(ruta), m[1]));
          if (vistos.has(f)) continue;
          if (f.startsWith("..") || posix.isAbsolute(f)) return no(`${ruta} de origin/main nombra ${m[1]}, fuera del repositorio`);
          vistos.add(f);
          let t = null;
          try { t = show(f); } catch { t = null; }
          if (typeof t !== "string" || !t) { faltan.push(f); continue; } // no está en main: si hace falta de verdad, la importación de abajo falla
          mkdirSync(join(d, dirname(f)), { recursive: true });
          writeFileSync(join(d, f), t);
          cola.push([f, t]);
        }
      }
    }
    return await import(pathToFileURL(join(d, "scripts", "ci", "subir.mjs")).href);
  } catch (e) {
    const t = String(e?.message ?? e).split(join(d, "/")).join(""), suyos = faltan.filter((f) => t.includes(posix.basename(f)));
    return no(`no pude cargar la herramienta de origin/main: ${suyos.length ? `falta ${suyos.join(", ")} en origin/main · ` : ""}${t.split("\n")[0].slice(0, 300)}`);
  } finally { rmSync(d, { recursive: true, force: true }); }
}

/** Lo que planear lee de git (inyectable: los casos lo prueban con uno de mentira). */
export function ioPlan() {
  return {
    head: (cabeza) => git("rev-parse", "--verify", `${cabeza}^{commit}`).trim(),
    diff: (base, head) => diffDe(base, head),
    catalogo: (head) => catalogoEn(head),
    buscar: (head) => buscarEn(head),
    migr: (head) => migrEn(head),
    esHead: (head) => head === git("rev-parse", "HEAD").trim(),
    validar: validarConCorredor,
    deMain: (porque) => deMain({ porque }),
    duraciones: (head) => duracionesEn(head),
  };
}

export async function planear({ base, cabeza, mas, sinViaRapida = false, main = null, io = ioPlan() }) {
  const head = io.head(cabeza);
  const { archivos, renglones, info } = io.diff(base, head);
  const c0 = clases(archivos, renglones, info);
  const cat = io.catalogo(head), buscar = io.buscar(head);
  const esHead = io.esHead(head);
  let d = dirigida({ archivos, catalogo: cat, buscar, mas, validar: esHead ? io.validar : null, migr: io.migr?.(head) ?? null });
  let m = null;
  let c2 = null, sinMain = "origin/main no tiene esta herramienta, o no pude cargar la suya";
  try { m = await io.deMain((motivo) => { sinMain = motivo; }); } catch (e) { m = null; sinMain = `no pude cargar la herramienta de origin/main (${motivoDe(e)})`; }
  if (m?.clases && m?.dirigida) {
    try {
      c2 = m.clases(archivos, renglones, info);
      const d2 = m.dirigida({ archivos, catalogo: cat, buscar, mas });
      for (const t of d2.pruebas) if (!d.pruebas.some((x) => x.nombre === t.nombre)) d.pruebas.push({ ...t, por: [...t.por, "lista de origin/main"] });
      d.alrevesEntero ||= d2.alrevesEntero;
    } catch (e) { c2 = null; sinMain = `la herramienta de origin/main falló (${motivoDe(e)})`; }
  }
  // Sin la de main manda la de HEAD en todo, salvo las vías rápidas de diseño y de código: esas necesitan que las dos la den (cualquier duda = no).
  const c = combinar(c0, c2, sinMain);
  // Las pruebas de lo tocado (AV) son la misma selección que la dirigida; su tope, con lo medido en el CI (pruebas/reparto.json de esta cabeza).
  const local = estimarLocal(d.pruebas, io.duraciones(head), TOPE_LOCAL, archivos);
  return { head, archivos, c, d, local, main, ex: exigencias(c, { sinViaRapida, main, local }), exSiMainVerde: exigencias(c, { sinViaRapida, main: { estado: "verde" }, local }), conMain: !!c2, sinMain: c2 ? "" : sinMain, esHead, sinViaRapida };
}

/** Sin las listas de origin/main la vía rápida de diseño está apagada para TODO: se dice siempre, no solo cuando la entrega era de diseño (estuvo apagada
    desde el 4 dic hasta el 2 ene sin que nadie lo viera). */
export const avisoSinMain = (motivo) => `AVISO: LA VÍA RÁPIDA DE DISEÑO ESTÁ APAGADA para cualquier entrega: ${motivo || "no pude juzgar con las listas de origin/main"}. Se arregla antes que nada (deMain, scripts/ci/subir.mjs)`;

function imprimirPlan({ base, rama, p }) {
  const { head, archivos, c, d, ex } = p;
  console.log(`plan · ${base}...${head.slice(0, 12)} · ${archivos.length} archivo(s) cambiado(s)${p.conMain ? " · juzgado también con las listas de origin/main" : ""}`);
  if (!archivos.length) { console.log("nada cambia respecto de la base: no hay nada que subir"); return; }
  console.log(`clases: ${c.clases.join(", ") || "(ninguna de las vigiladas: código de producto)"}${c.soloDocumentos ? " · SOLO documentos de trabajo" : ""}`);
  if (!p.conMain) console.log(avisoSinMain(p.sinMain));
  for (const mo of c.motivos) console.log(`  · ${mo}`);
  console.log("  («sensible» es mejor esfuerzo: solo sube lo exigido y nunca certifica; lo que no caza sube como normal)");
  if (c.soloDocumentos) console.log("vía rápida de diseño: no aplica (solo documentos de trabajo)");
  else if (c.diseno && ex.corrida === "despues") console.log("VÍA RÁPIDA DE DISEÑO (AL): SÍ · todos los archivos que no son documentos de trabajo están en la lista blanca de diseño, sin clases vigiladas ni señales en sus renglones, juzgado con las listas de esta cabeza y con las de origin/main");
  else if (c.diseno) console.log("vía rápida de diseño: NO · la entrega es de diseño, pero --sin-via-rapida fuerza el camino normal");
  else console.log(`vía rápida de diseño: NO · ${c.noDiseno}${c.disenoCabeza ? " (con las listas de esta cabeza sí lo sería)" : ""}`);
  // La vía rápida de código (AV): aquí no se mira la red, así que se dice si saldría con main en verde.
  const cod = ex.pruebasAqui ? ex : p.exSiMainVerde;
  if (!VIA_RAPIDA_CODIGO) { if (!c.soloDocumentos) console.log(`${APAGADA_CODIGO}${c.codigo ? " (con sus listas, esta entrega la habría ganado)" : ""}`); }
  else if (!c.soloDocumentos && !(c.diseno && ex.corrida === "despues")) {
    if (cod?.pruebasAqui) console.log(`VÍA RÁPIDA DE CÓDIGO (AV): SÍ${ex.pruebasAqui ? "" : " si al subir main está en verde (aquí no se mira la red)"} · las pruebas de lo tocado corren aquí antes de empujar: ${p.local.n}, ~${Math.ceil(p.local.seg / 60)} min (tope ${TOPE_LOCAL.pruebas} pruebas y ${TOPE_LOCAL.seg / 60} min)`);
    else console.log(`vía rápida de código: NO · ${cod?.noRapida || c.noCodigo || "sin motivo"}${c.codigoCabeza && !c.codigo ? " (con las listas de esta cabeza sí lo sería)" : ""}`);
  }
  if (c.soloDocumentos) console.log("dirigida: no hace falta (solo documentos de trabajo)");
  else {
    if (ex.corrida === "despues") console.log("  (la dirigida de abajo NO se exige antes de subir: es la lista de pruebas a mirar DESPUÉS, en la corrida del push a main)");
    console.log(`dirigida propuesta: ${d.pruebas.length} prueba(s)${d.alrevesEntero ? " · y «al revés» ENTERO (toca guardianes/run.mjs, pruebas/correr.mjs o pruebas/lib/)" : ""}`);
    for (const t of d.pruebas) console.log(`  · ${t.nombre} (${t.carril}: ${t.por.join(", ")})`);
    console.log("  («al revés» corre entero en toda dirigida: el trabajo «punta a punta · al revés · i/12» no mira «solo», y «todas las fases» corre solo las de punta a punta)");
    if (!p.esHead) console.log(`  (nombres comprobados contra el catálogo de ${head.slice(0, 12)}; con HEAD se comprueban con pruebas/correr.mjs --comprobar)`);
    for (const e of d.errores) console.log(`  ✗ ${e}`);
    // 4 dic (decisión BE) · --dirigida lanza siempre la corrida COMPLETA; la propuesta de arriba es lo que corre aquí antes y lo que se mira en ella.
    const o = ordenCompleta({ rama });
    console.log(o ? `orden (--dirigida, corrida COMPLETA, decisión BE${ex.corrida === "completa" ? "; toca .github/, AM" : ""}): ${comoTexto(o)}` : "orden: ninguna (sin rama de trabajo)");
  }
  console.log("qué falta para subir:");
  console.log(`  · local, sobre el árbol limpio: ${ex.locales.map((k) => (k === "build" ? `build de la web (${PASOS_LOCALES.build[0]} ${PASOS_LOCALES.build[1].join(" ")})` : k)).join(", ")}`);
  console.log(`  · CI: ${ex.corrida === "ninguna" ? "nada (solo documentos)" : ex.corrida === "despues" ? "nada ANTES de subir (vía rápida de diseño, AL): la punta a punta y «al revés» corren DESPUÉS, en la corrida del push a main; lo que cacen se arregla en el bloque siguiente" : ex.corrida === "completa" ? "una corrida COMPLETA en verde de este árbol en la rama de trabajo" : "la dirigida COMPLETA (node scripts/ci/subir.mjs --dirigida) en verde, de este árbol (o uno que difiera solo en documentos de trabajo; decisión BE), o una dirigida roja + su repaso en verde (AU)"}`);
  if (cod?.pruebasAqui) console.log(`  · por la vía rápida de código (AV): en vez de la dirigida, main en verde y las pruebas de lo tocado aquí, contra el servidor de desarrollo de este árbol (${urlLocal()}, con su base al día)`);
  if (c.clases.includes("sensible")) console.log("  · sensible: lo revisa un modelo distinto del que lo escribió (regla 14; esta herramienta no lo puede comprobar)");
  console.log(`  · empuje: ${ex.mainPrimero ? "main primero, esperar «verificación · imágenes» en verde, después pruebas" : "git push --atomic origin HEAD:main HEAD:pruebas"}`);
}

/* ── Las pruebas de lo tocado, aquí (decisión AV) ─────────────────────────────────────────────────────────────────────────────────────────── */
/** Lo medido en el CI para el tope (pruebas/reparto.json › seg y pruebas/reparto-alreves.json › seg, de la cabeza); sin ello, todas cuentan como sin
    medir (lo más estricto). 29 nov · antes solo leía reparto.json: las pruebas «al revés» contaban 60 s aunque su reparto las tuviera medidas. */
function duracionesEn(cabeza) {
  const de = (f) => { try { return JSON.parse(git("show", `${cabeza}:${f}`)).seg ?? {}; } catch { return {}; } };
  return { ...de("pruebas/reparto-alreves.json"), ...de("pruebas/reparto.json") };
}

/* 29 nov · La duración LOCAL medida de cada prueba (lo que tardó AQUÍ en la última corrida local), guardada FUERA del repo, en la carpeta de salida de
   las pruebas ($PRUEBAS_SALIDA/duraciones-locales.json, por nombre). Manda sobre lo medido en el CI al elegir qué cabe en el tope local: el CI tiene
   otras máquinas (alreves9bfusion: 168 s en el reparto, 786 s aquí cuando se cortó). Una prueba cortada por el tope anota lo que llevaba (una cota
   inferior: «al menos»). Nunca se escribe dentro del árbol (lo vigila el carril «al revés»). */
export const ARCHIVO_DURACIONES_LOCALES = "duraciones-locales.json";
export const rutaDuracionesLocales = (env = process.env) => join(resolve(env.PRUEBAS_SALIDA || join(tmpdir(), "tolatino-pruebas")), ARCHIVO_DURACIONES_LOCALES);
const FS_DURACIONES = Object.freeze({
  leer: (f) => readFileSync(f, "utf8"),
  escribir: (f, t) => { mkdirSync(dirname(f), { recursive: true }); const tmp = `${f}.${process.pid}.tmp`; writeFileSync(tmp, t); renameSync(tmp, f); },
});
/** 29 nov · Una medida local CADUCA: cada una guarda cuándo se tomó ({ s, en: ISO }) y se ignora a las 48 h; una «cortada» (cota inferior: el tope la paró)
    a las 12 h. Sin esto, una medida tomada con la máquina cargada dejaba la prueba fuera de lo local para siempre (ya no corre aquí, nunca se vuelve a medir).
    El formato viejo ({ nombre: número }) cuenta como caducado. */
export const CADUCA_MEDIDA_MS = 48 * 3_600_000, CADUCA_CORTADA_MS = 12 * 3_600_000;
function medidasVigentes({ ruta, fsio, ahora }) {
  try {
    const seg = JSON.parse(fsio.leer(ruta))?.seg ?? {}, out = {};
    for (const [n, v] of Object.entries(seg)) {
      const t = Date.parse(v?.en);
      if (!NOMBRE_PRUEBA.test(n) || !Number.isFinite(v?.s) || v.s < 0 || !Number.isFinite(t)) continue;
      if (ahora() - t > (v.cortada === true ? CADUCA_CORTADA_MS : CADUCA_MEDIDA_MS)) continue;
      out[n] = v;
    }
    return out;
  } catch { return {}; }
}
/** Lo guardado y vigente: { nombre: segundos }. Sin archivo, ilegible, en el formato viejo o caducado, no cuenta (nunca falla). */
export function leerDuracionesLocales({ ruta = rutaDuracionesLocales(), fsio = FS_DURACIONES, ahora = Date.now } = {}) {
  return Object.fromEntries(Object.entries(medidasVigentes({ ruta, fsio, ahora })).map(([n, v]) => [n, v.s]));
}
/** Anota lo medido con su hora (pisa lo anterior de esas pruebas; las vigentes de las demás quedan, las caducadas se van); cortada = la que el tope paró
    (su medida es una cota inferior y caduca antes). → true si lo guardó. Nunca lanza: sin poder escribir, lo dice quien llama. */
export function anotarDuracionesLocales(medidas, { ruta = rutaDuracionesLocales(), fsio = FS_DURACIONES, ahora = Date.now, cortada = null } = {}) {
  const en = new Date(ahora()).toISOString();
  const nuevas = Object.fromEntries(Object.entries(medidas ?? {}).filter(([n, v]) => NOMBRE_PRUEBA.test(n) && Number.isFinite(v) && v >= 0).map(([n, v]) => [n, { s: Math.round(v), en, ...(n === cortada ? { cortada: true } : {}) }]));
  if (!Object.keys(nuevas).length) return false;
  try {
    const seg = { ...medidasVigentes({ ruta, fsio, ahora }), ...nuevas };
    fsio.escribir(ruta, JSON.stringify({ nota: "Duraciones LOCALES medidas por scripts/ci/subir.mjs (s por prueba y cuándo; caducan a las 48 h, las cortadas a las 12 h); fuera del repo; las usa para decidir qué cabe en el tope local.", seg }, null, 1) + "\n");
    return true;
  } catch { return false; }
}
/** Las líneas «✓ <prueba>  <n> ✓  <s> s» (o «✗») que imprime pruebas/correr.mjs al terminar cada prueba, con o sin sangría u hora → { nombre: s }. */
export function medidasDelCorredor(texto, nombres = null) {
  const m = {};
  for (const l of String(texto ?? "").split("\n")) {
    const x = /^(?:\d{4}-\d\d-\d\dT[\d:.]+Z )?\s*[✓✗] (\S+)\s+\d+ ✓\s+(\d+) s(?:\s|$)/.exec(l);
    if (x && (!nombres || nombres.includes(x[1]))) m[x[1]] = Number(x[2]);
  }
  return m;
}
/** Las duraciones con que se elige lo que cabe aquí: lo del CI y, encima, lo medido en local. */
const duracionesParaLocal = (cabeza) => ({ ...duracionesEn(cabeza), ...leerDuracionesLocales() });

/* El servidor de las pruebas locales: el de DESARROLLO que levanta la sesión (la herramienta nunca lo levanta), en PRUEBAS_URL (la única variable
   que manda, la de pruebas/lib/puertos.cjs) o, sin ella, en :3199. Las pruebas llegan a la app por ENT.B, que sale de PRUEBAS_URL; sus secretos, de
   $PRUEBAS_SALIDA/secretos.env (los mismos con los que arrancó ese servidor). */
export const SERVIDOR_LOCAL = "http://127.0.0.1:3199";
export function urlLocal(env = process.env) {
  return String(env.PRUEBAS_URL ?? "").trim() || SERVIDOR_LOCAL;
}

/* Las direcciones (en el hexadecimal de /proc/net/tcp y tcp6) que sirven a cada nombre de esta máquina: la de escucha tiene que ser esa o la de
   todas (revisión de 31e2974: el puerto solo no basta; otro proceso puede escuchar ese puerto en otra dirección). */
const V4 = ["00000000", "0100007F", "00000000000000000000000000000000", "0000000000000000FFFF00000100007F"], V6 = ["00000000000000000000000000000000", "00000000000000000000000001000000"];
const DIRECCIONES = Object.freeze({ "127.0.0.1": V4, "[::1]": V6, localhost: [...new Set([...V4, ...V6])] });
const FS_REAL = Object.freeze({
  leer: (f) => readFileSync(f, "utf8"),
  enlace: (f) => readlinkSync(f),
  lista: (d) => readdirSync(d),
});
/** Quién escucha en la dirección y el puerto de «url» en ESTA máquina (Linux: /proc): su pid, su carpeta, su NODE_ENV y la orden de él y de quienes
    lo lanzaron (cadena, hasta 6). fsio inyectable (los casos le dan un /proc de mentira). Sin poder verlo, no (cualquier duda). */
export function servidorEn(url, fsio = FS_REAL) {
  let u;
  try { u = new URL(url); } catch { return no(`${url} no es una dirección`); }
  const dirs = DIRECCIONES[u.hostname];
  if (!dirs) return no(`${u.hostname} no es esta máquina: no puedo ver qué código sirve`);
  const puerto = Number(u.port), hex = puerto.toString(16).toUpperCase().padStart(4, "0"), inodos = new Set();
  if (!Number.isInteger(puerto) || puerto < 1) return no(`${url} no lleva puerto`);
  for (const f of ["/proc/net/tcp", "/proc/net/tcp6"]) {
    let t = "";
    try { t = fsio.leer(f); } catch { continue; }
    for (const l of String(t).split("\n").slice(1)) {
      const c = l.trim().split(/\s+/);
      if (c.length > 9 && c[3] === "0A" && dirs.some((x) => c[1].toUpperCase() === `${x}:${hex}`)) inodos.add(c[9]);
    }
  }
  if (!inodos.size) return no(`nadie escucha en ${u.hostname}:${puerto} (o esta máquina no deja verlo)`);
  const orden = (pid) => { try { return String(fsio.leer(`/proc/${pid}/cmdline`)).split("\0").filter(Boolean).join(" "); } catch { return ""; } };
  const padre = (pid) => { try { return /^PPid:\s*(\d+)/m.exec(String(fsio.leer(`/proc/${pid}/status`)))?.[1] ?? null; } catch { return null; } };
  for (const pid of fsio.lista("/proc").filter((x) => /^\d+$/.test(x))) {
    let fds = [];
    try { fds = fsio.lista(`/proc/${pid}/fd`); } catch { continue; }
    for (const fd of fds) {
      let l = "";
      try { l = fsio.enlace(`/proc/${pid}/fd/${fd}`); } catch { continue; }
      const m = /^socket:\[(\d+)\]$/.exec(l);
      if (!m || !inodos.has(m[1])) continue;
      let cwd = "", env = "";
      try { cwd = fsio.enlace(`/proc/${pid}/cwd`); } catch { /* sin permiso: cwd vacío y no vale */ }
      try { env = String(fsio.leer(`/proc/${pid}/environ`)); } catch { /* sin permiso */ }
      const cadena = [];
      for (let p = pid, i = 0; p && p !== "0" && i < 6; p = padre(p), i++) { cadena.push(orden(p)); if (p === "1") break; }
      return { ok: true, pid: Number(pid), cwd, nodeEnv: env.split("\0").find((x) => x.startsWith("NODE_ENV="))?.slice(9) ?? null, cadena };
    }
  }
  return no(`no encuentro el proceso que escucha en ${u.hostname}:${puerto}`);
}

async function saludDe(url) {
  try { const r = await fetch(`${url}/api/salud`, { signal: AbortSignal.timeout(90_000), headers: { "cache-control": "no-store" } }); return await r.json(); }
  catch (e) { return { ok: false, error: `no respondió (${motivoDe(e)})` }; }
}

/* Calentar: un GET a cada ruta (sin seguir redirecciones), de una en una; lo que no conteste en 2 min se dice y se sigue (no es un fallo: lo que
   cuenta es la prueba, que repite una vez con --reintentar). Tope de 8 min en total. */
async function calentar(url, rutas) {
  const t0 = Date.now(), lentas = [];
  let hechas = 0;
  for (const r of rutas) {
    if (Date.now() - t0 > 8 * 60_000) { lentas.push(`${r} (sin tiempo)`); continue; }
    try { const x = await fetch(`${url}${r}`, { redirect: "manual", signal: AbortSignal.timeout(120_000) }); await x.arrayBuffer(); hechas++; }
    catch { lentas.push(r); }
  }
  return { hechas, lentas, s: Math.round((Date.now() - t0) / 1000) };
}

/* pruebas/correr.mjs <nombres> --reintentar, con PRUEBAS_URL apuntando al servidor (manda una: si la sesión trae también la otra variable del puerto y no
   coincide, el corredor lo dice y sale, y esto queda en FALTA). Su salida se va viendo. */
/* Revisión de 31e2974 · El tope se hace cumplir: un reloj de TOPE_LOCAL.seg × 1,5 (lo calentado ya corrió antes); si salta, SIGINT (el corredor
   imprime su RESULTADOS con completa:false), pasado:true y FALTA (camino normal). lanzar inyectable (los casos le dan un hijo de mentira). */
export const topeCorredorMs = (tope = TOPE_LOCAL) => Math.round(tope.seg * tope.factor * 1000);
export function correrCorredor({ nombres, url, topeMs = topeCorredorMs(), lanzar = spawn, eco = (l) => console.log(`    ${l}`), ahora = Date.now }) {
  return new Promise((listo) => {
    const env = { ...process.env, PRUEBAS_URL: url };
    const ch = lanzar(process.execPath, [join(RAIZ, "pruebas/correr.mjs"), ...nombres, "--reintentar"], { cwd: RAIZ, env, stdio: ["ignore", "pipe", "pipe"] });
    let salida = "", resto = "", pasado = false, fin = false, desde = ahora();
    const ver = (d) => { salida = (salida + d).slice(-8 * 1024 * 1024); const ls = (resto + d).split("\n"); resto = ls.pop(); for (const l of ls) { eco(l); if (Object.keys(medidasDelCorredor(l)).length) desde = ahora(); } };
    ch.stdout?.on("data", ver); ch.stderr?.on("data", ver);
    const reloj = setTimeout(() => { pasado = true; ch.kill("SIGINT"); }, topeMs);
    // 29 nov · Lo medido de cada prueba (para la próxima elección). Si el tope corta, la que iba corriendo es la primera de la lista sin línea de
    // resultado (el corredor las lleva en el orden pedido, una a la vez): lo que llevaba desde que terminó la anterior es una COTA inferior, «cortada».
    const termina = (x) => {
      if (fin) return; fin = true; clearTimeout(reloj); if (resto) eco(resto);
      const medidas = medidasDelCorredor(salida, nombres);
      const cortada = pasado ? nombres.find((n) => !(n in medidas)) ?? null : null;
      if (cortada) medidas[cortada] = Math.max(1, Math.round((ahora() - desde) / 1000));
      listo({ ...x, pasado, medidas, cortada });
    };
    ch.on("error", (e) => termina({ codigo: null, salida: `${salida}\n${String(e?.message ?? e)}` }));
    ch.on("close", (codigo) => termina({ codigo, salida }));
  });
}

/** 3 dic · La DATABASE_URL de un secretos.env (base.sh la reescribe al crear la base) y dónde está ese archivo (como entorno.cjs: PRUEBAS_SECRETOS o <salida>/secretos.env). */
export const leerDatabaseUrl = (texto) => /^DATABASE_URL=(.+)$/m.exec(String(texto ?? ""))?.[1]?.trim() || null;
export const secretosDe = (env = process.env) => env.PRUEBAS_SECRETOS || join(resolve(env.PRUEBAS_SALIDA || join(tmpdir(), "tolatino-pruebas")), "secretos.env");

/* 5 dic (decisión BF, punto 1) · La base local al día ANTES de correr pruebas aquí. Una dirigida salió roja aquí con «relation "mandao_contacts" does not
   exist»: la 0277 no estaba aplicada en la base local (una suite al revés, sin servidor de por medio) y era roja por una razón equivocada. Tras contestar la
   base (asegurarBase) se aplican las migraciones pendientes de packages/db/migrations por el MISMO camino que pruebas/servir/base.sh: packages/db/migrar.sh
   con pruebas/fakecompose.sh (el contenedor de PRUEBAS_DB_CONT, con la regla de base-explicita.cjs). migrar.sh aplica cada migración una sola vez (por su
   huella) y, como en cada despliegue, las semillas de CONFIGURACIÓN de packages/db/seeds que cambiaron (configuración real, no datos de ejemplo). La semilla
   de PRUEBAS (la otra orden de base.sh) no: el guardián «semilla» (regla 13) solo deja llamarla al despliegue del sandbox y a las bases desechables del CI;
   abrirle una excepción para esta herramienta es una decisión del fundador (queda dicho en el informe de BF). Si algo falla, FALTA y no corre ninguna
   prueba. Guardián subidaConHerramienta (migracionesAntesDeProbar); al revés: alrevesSubir. */
export const ORDEN_MIGRAR = Object.freeze(["packages/db/migrar.sh", "pruebas/fakecompose.sh", "x"]);
export const TOPE_MIGRAR_MS = 15 * 60_000;
/** Lo que migrar.sh dice que aplicó: «[migrar] aplicando <archivo>» (migraciones) y «[migrar] semilla <archivo>» (semillas de configuración). */
export function aplicadasDeMigrar(salida) {
  const l = String(salida ?? "").split(/\r?\n/).map((x) => x.trim()), migraciones = [], semillas = [];
  let ultima = null; // migrar.sh dice «aplicando X» ANTES de aplicarlo: si falla, la última que nombró es la que falló
  for (const x of l) {
    const m = /^\[migrar\] aplicando (\S+)$/.exec(x), se = /^\[migrar\] semilla (?!de pruebas )(\S+)$/.exec(x);
    if (m) { migraciones.push(m[1]); ultima = m[1]; } else if (se) { semillas.push(se[1]); ultima = se[1]; }
  }
  return { migraciones, semillas, ultima };
}
/** El motivo de un migrar.sh que falló: su línea «[migrar] ✗ …» o la primera «ERROR», si no, todo el texto (motivoDe). */
export function motivoDeMigrar(texto) {
  const l = String(texto ?? "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  return l.find((x) => /^\[migrar\] ✗/.test(x)) ?? l.find((x) => /\bERROR\b/.test(x)) ?? motivoDe(texto);
}
/** → { ok, linea } con el resultado de io.migrar() ({ ok, migraciones, semillas, motivo }). Nunca CORRIÓ de algo que no corrió. */
export function lineaDeMigrar(r) {
  if (!r?.ok) return { ok: false, linea: `FALTA: no pude aplicar las migraciones pendientes a la base local de pruebas (packages/db/migrar.sh con pruebas/fakecompose.sh): ${r?.motivo ?? "sin motivo"}; no corrí ninguna prueba (saldrían rojas por una razón equivocada)` };
  const m = Array.isArray(r.migraciones) ? r.migraciones : null, se = Array.isArray(r.semillas) ? r.semillas : [];
  if (!m) return { ok: false, linea: "FALTA: no sé qué migraciones aplicó migrar.sh a la base local de pruebas; no corrí ninguna prueba" };
  const sem = se.length ? ` · y ${se.length} semilla(s) de configuración que cambiaron (${se.join(", ")})` : "";
  return { ok: true, linea: m.length ? `CORRIÓ: apliqué ${m.length} migración(es) pendiente(s) a la base local (${m.join(", ")})${sem}` : `CORRIÓ: la base local tiene todas las migraciones${sem}` };
}
/** Lo de verdad: migrar.sh con el entorno de este proceso (PRUEBAS_DB_CONT, que lee fakecompose.sh). correr inyectable (los casos). */
export function migrarBaseLocal({ correr = (args, env) => spawnSync("bash", args, { cwd: RAIZ, env, encoding: "utf8", timeout: TOPE_MIGRAR_MS, maxBuffer: 64 * 1024 * 1024 }), env = process.env } = {}) {
  const args = [...ORDEN_MIGRAR], p = correr(args, env), a = aplicadasDeMigrar(p?.stdout);
  if (p?.error || p?.status !== 0) {
    const hechas = [...a.migraciones, ...a.semillas].filter((x) => x !== a.ultima), ya = hechas.length ? ` (antes de fallar apliqué: ${hechas.join(", ")})` : "";
    return no(`${args.join(" ")} ${p?.error ? `no arrancó o pasó de ${TOPE_MIGRAR_MS / 60_000} min (${motivoDe(p.error)})` : `salió con ${p?.status}`}: ${motivoDeMigrar(`${p?.stderr ?? ""}\n${p?.stdout ?? ""}`)}${ya}`);
  }
  return { ok: true, migraciones: a.migraciones, semillas: a.semillas };
}

/* 15 dic (fallo real: la base de la copia principal era de antes de S-03, sin DB_ACCESO_LLAVE en su secretos.env ni la llave en los roles; alrevesRls y
   alrevesRolesBase cayeron aquí y se canceló la corrida del CI) · Tras migrar, la base local también al día en sus secretos y roles: si a secretos.env le
   falta alguno de los que base.sh genera, se corre «base.sh --roles» (esa parte de base.sh: agrega los que falten y corre roles.sh; sin migrar ni datos).
   Nunca se leen ni se dicen los valores, solo los nombres. Guardián subidaConHerramienta (secretosAntesDeProbar); al revés: alrevesSubir. */
export const SECRETOS_DE_BASE = Object.freeze(["DB_APP_PASSWORD", "DB_LECTURA_PASSWORD", "DB_ACCESO_LLAVE", "DATABASE_URL_APP"]);
export const ORDEN_ROLES = Object.freeze(["pruebas/servir/base.sh", "--roles"]);
export const faltanSecretos = (texto) => SECRETOS_DE_BASE.filter((n) => !new RegExp(`^${n}=\\S`, "m").test(String(texto ?? "")));
export function rolesBaseLocal({ env = process.env, leer = () => readFileSync(secretosDe(env), "utf8"), correr = (args, e) => spawnSync("bash", args, { cwd: RAIZ, env: e, encoding: "utf8", timeout: TOPE_MIGRAR_MS, maxBuffer: 64 * 1024 * 1024 }) } = {}) {
  const lee = () => { try { return leer(); } catch { return ""; } }, faltan = faltanSecretos(lee());
  if (!faltan.length) return { ok: true, faltaban: [] };
  const args = [...ORDEN_ROLES], p = correr(args, env);
  if (p?.error || p?.status !== 0) return no(`${args.join(" ")} ${p?.error ? `no arrancó o pasó de ${TOPE_MIGRAR_MS / 60_000} min (${motivoDe(p.error)})` : `salió con ${p?.status}`}: ${motivoDe(`${p?.stderr ?? ""}\n${p?.stdout ?? ""}`)}`);
  const siguen = faltanSecretos(lee());
  return siguen.length ? no(`después de ${args.join(" ")}, secretos.env sigue sin ${siguen.join(", ")}`) : { ok: true, faltaban: faltan };
}
/** → { ok, linea } con el resultado de io.roles() ({ ok, faltaban, motivo }). Nunca CORRIÓ de algo que no corrió. */
export function lineaDeRoles(r) {
  if (!r?.ok) return { ok: false, linea: `FALTA: no pude poner al día los secretos y roles de la base local de pruebas (pruebas/servir/base.sh --roles): ${r?.motivo ?? "sin motivo"}; no corrí ninguna prueba (saldrían rojas por una razón equivocada)` };
  if (!Array.isArray(r.faltaban)) return { ok: false, linea: "FALTA: no sé si la base local de pruebas tiene sus secretos y roles; no corrí ninguna prueba" };
  return { ok: true, linea: r.faltaban.length ? `CORRIÓ: a secretos.env de la base local le faltaba ${r.faltaban.join(", ")}: lo agregué y puse los roles (pruebas/servir/base.sh --roles)` : "CORRIÓ: la base local tiene sus secretos (secretos.env) y roles" };
}

/** Lo que pruebasAqui lee y lanza de verdad (inyectable: los casos le dan uno de mentira, como buscarEvidencia con ioReal). */
export function ioPruebas() {
  return {
    // 3 dic · Los teléfonos de prueba: la cuenta, la orden y la recreación salen de telefono-base.cjs (SIN cargar entorno.cjs: copiaría secretos.env a este proceso y los
    // hijos heredarían una clave que base.sh cambia al recrear). Se cuenta en el MISMO contenedor que la orden borra; tras recrear se relee la DATABASE_URL nueva.
    telefonos: {
      contar: () => { const TB = createRequire(import.meta.url)("../../pruebas/lib/telefono-base.cjs"); return { ocupados: TB.contarOcupados(process.env), total: TB.TOTAL, umbral: TB.UMBRAL }; },
      orden: () => createRequire(import.meta.url)("../../pruebas/lib/telefono-base.cjs").ordenRecrear(process.env),
      recrear: () => {
        try {
          execFileSync("bash", ["-c", createRequire(import.meta.url)("../../pruebas/lib/telefono-base.cjs").ordenRecrear(process.env)], { cwd: RAIZ, encoding: "utf8", timeout: 600_000, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
        } catch (e) { return { ok: false, motivo: motivoDe(e) }; }
        // base.sh dejó la clave nueva en secretos.env: los hijos (las pruebas) la heredan de este proceso, no la vieja.
        try { const u = leerDatabaseUrl(readFileSync(secretosDe(process.env), "utf8")); if (u) process.env.DATABASE_URL = u; else return { ok: false, motivo: "la base se recreó pero secretos.env no trae DATABASE_URL" }; }
        catch (e) { return { ok: false, motivo: `la base se recreó pero no pude releer secretos.env (${motivoDe(e)})` }; }
        return { ok: true };
      },
      base: async () => await asegurarBase(),
      servidorVivo: () => { try { return servidorEn(urlLocal())?.ok === true; } catch { return false; } },
    },
    url: () => urlLocal(),
    puertos: (url) => createRequire(import.meta.url)("../../pruebas/lib/puertos.cjs").resolver({ PRUEBAS_URL: url }),
    raiz: () => { try { return realpathSync(RAIZ); } catch { return RAIZ; } },
    servidor: (url) => servidorEn(url),
    migraciones: (cabeza) => contarMigraciones(git("ls-tree", "--name-only", "-z", cabeza, "packages/db/migrations/").split("\0").filter(Boolean)),
    salud: (url) => saludDe(url),
    paginas: (cabeza) => git("ls-tree", "-r", "--name-only", "-z", cabeza, "apps/web/app/").split("\0").filter(Boolean),
    texto: (archivo) => { try { return readFileSync(join(RAIZ, archivo), "utf8"); } catch { return ""; } },
    calentar: (url, rutas) => calentar(url, rutas),
    correr: (o) => correrCorredor(o),
    anotar: (medidas, cortada) => anotarDuracionesLocales(medidas, { cortada }),
    base: () => asegurarBase(),
    migrar: () => migrarBaseLocal(),
    roles: () => rolesBaseLocal(),
    historia: () => {
      try {
        if (git("rev-parse", "--is-shallow-repository").trim() !== "true") return { ok: true, bajada: false };
        execFileSync("git", ["fetch", "-q", "--unshallow", "origin"], { cwd: RAIZ, encoding: "utf8", timeout: 600_000, stdio: ["ignore", "pipe", "pipe"] });
        return git("rev-parse", "--is-shallow-repository").trim() === "true" ? { ok: false, motivo: "sigue superficial después del fetch" } : { ok: true, bajada: true };
      } catch (e) { return { ok: false, motivo: motivoDe(e) }; }
    },
    eco: (l) => console.log(l),
    ahora: () => Date.now(),
  };
}

/* ── La base local de las pruebas, siempre al día antes de correrlas (decisión AY, 28 nov) ────────────────────────────────────────────────── */
/* Al reiniciarse el contenedor, Docker y los de la base (tlprueba-db-1, tlprueba-medios-1) quedan caídos y las pruebas fallaban en rojo por una razón
   equivocada (alreves9usql: «ASSERT psql recorrió el guion entero» con la base apagada). Antes de correr nada aquí: ¿contesta la base (pg_isready dentro
   del contenedor)? Si no: ¿corre Docker? (si no, dockerd en segundo plano y se espera); ¿existe el contenedor? (si está parado, docker start de la base
   y de Garage y se espera a pg_isready); si no se logra, «la base local de pruebas no contesta: …» y NO corre ninguna prueba. Nunca para ni recrea
   un contenedor, y no crea uno que no existe (una base nueva está vacía: bash pruebas/servir/base.sh, una vez). io inyectable (los casos). */
export const ESPERA_BASE_MS = 90_000;
/** 3 dic · El error de `docker start` tras un reinicio: containerd dejó el directorio de ejecución del contenedor. Devuelve su id (64 hex) o null (cualquier otro texto). */
export const DIR_EJECUCION = "/var/run/docker/containerd/daemon/io.containerd.runtime.v2.task/moby";
export function idDeEstadoHuerfano(texto) {
  const m = /mkdir \/var\/run\/docker\/containerd\/daemon\/io\.containerd\.runtime\.v2\.task\/moby\/([0-9a-f]{64}): file exists/.exec(String(texto ?? ""));
  return m ? m[1] : null;
}
/* 5 dic · La pista para crear la base local la primera vez (p. ej. en un contenedor nuevo): base.sh a secas crea los contenedores, aplica las migraciones y
   la semilla de pruebas. Antes decía «--sin-datos», que solo crea los contenedores: la base quedaba sin tablas y la corrida siguiente caía en los guardianes
   («relation "users" does not exist»). Vive fuera de asegurarBase, que nunca crea ni recrea nada (AY): solo dice cómo. */
export const PISTA_BASE_NUEVA = "(se crea una vez, con sus migraciones y la semilla de pruebas: bash pruebas/servir/base.sh)";
export async function asegurarBase({ io } = {}) {
  // 2 dic · En un worktree sin PRUEBAS_DB_CONT, ioBase se niega (tlprueba-db-1 es la base de otro): se dice y no corre nada.
  if (!io) { try { io = ioBase(); } catch (e) { return no(String(e?.message ?? e)); } }
  const hizo = [], contesta = async () => { try { return (await io.listo()) === true; } catch { return false; } };
  if (await contesta()) return { ok: true, hizo };
  let vivo = false;
  try { vivo = (await io.dockerVivo()) === true; } catch { vivo = false; }
  if (!vivo) {
    const a = await io.arrancarDocker();
    if (!a?.ok) return no(`Docker no está corriendo y no pude arrancarlo (${a?.motivo ?? "sin motivo"})`);
    hizo.push("arranqué dockerd");
    if (!(await io.esperarHasta(async () => { try { return (await io.dockerVivo()) === true; } catch { return false; } }, ESPERA_BASE_MS))) return no(`arranqué dockerd y no contestó en ${ESPERA_BASE_MS / 1000} s (${io.registro ?? "su registro"})`);
    if (await contesta()) return { ok: true, hizo }; // con política de reinicio, los contenedores suben solos
  }
  let lista = [];
  try { lista = await io.contenedores(); } catch (e) { return no(`Docker corre pero no pude listar los contenedores (${motivoDe(e)})`); }
  const db = lista.find((c) => c.nombre === io.dbCont);
  if (!db) return no(`el contenedor ${io.dbCont} no existe ${PISTA_BASE_NUEVA}`);
  for (const c of [db, lista.find((x) => x.nombre === io.mediosCont)].filter(Boolean)) {
    if (c.corriendo) continue;
    let r = await io.iniciar(c.nombre);
    // 3 dic · Tras reiniciar el equipo, containerd puede dejar el estado de ejecución del contenedor a medias y `docker start` dice «mkdir …/moby/<id>: file
    // exists». Solo ese error exacto (con el id de 64 hex) se arregla: se borra ese directorio (es estado de ejecución, no datos) y se reintenta UNA vez.
    // Cualquier otro error se informa como siempre.
    const huerfano = idDeEstadoHuerfano(r?.salida ?? r?.motivo);
    if (!r?.ok && huerfano && io.limpiarEstado) {
      const l = await io.limpiarEstado(c.nombre, huerfano);
      if (!l?.ok) return no(`docker start ${c.nombre} falló (${r?.motivo ?? "sin motivo"}) y no pude borrar su estado de ejecución huérfano ${huerfano.slice(0, 12)} (${l?.motivo ?? "sin motivo"})`);
      hizo.push(`borré el estado de ejecución huérfano de ${c.nombre} (${huerfano.slice(0, 12)})`);
      r = await io.iniciar(c.nombre);
    }
    if (!r?.ok) return no(`docker start ${c.nombre} falló (${r?.motivo ?? "sin motivo"})`);
    hizo.push(`docker start ${c.nombre}`);
  }
  if (!(await io.esperarHasta(contesta, ESPERA_BASE_MS))) return no(`${io.dbCont} está arrancado pero pg_isready no contesta en ${ESPERA_BASE_MS / 1000} s`);
  return { ok: true, hizo };
}

/** Lo que asegurarBase lee y lanza de verdad (docker, pg_isready, dockerd). */
/** 2 dic · La base con la regla de pruebas/lib/base-explicita.cjs (la de ENT.DB, sin la excepción de solo textos): con PRUEBAS_DB_CONT, esa; en un
    worktree sin ella, error; en la copia principal y el CI, tlprueba-db-1. Guardián baseExplicitaEnWorktree. */
export function ioBase(env = process.env, raiz = RAIZ) {
  const B = BASE_EXPLICITA, dbCont = B.contenedorParaTocar(env, B.esWorktree(raiz)), mediosCont = env.PRUEBAS_MEDIOS_CONT || "tlprueba-medios-1";
  const salida = resolve(env.PRUEBAS_SALIDA || join(tmpdir(), "tolatino-pruebas")), registro = join(salida, "dockerd.log");
  const dk = (args, ms = 20_000) => execFileSync("docker", args, { encoding: "utf8", timeout: ms, stdio: ["ignore", "pipe", "pipe"] });
  return {
    dbCont, mediosCont, registro,
    listo: () => { try { dk(["exec", dbCont, "pg_isready", "-h", "127.0.0.1", "-U", "tolatino", "-d", "tolatino"], 15_000); return true; } catch { return false; } },
    dockerVivo: () => { try { dk(["info", "--format", "{{.ServerVersion}}"], 15_000); return true; } catch { return false; } },
    arrancarDocker: () => new Promise((listo) => {
      try {
        mkdirSync(salida, { recursive: true });
        const fd = openSync(registro, "a"), ch = spawn("dockerd", [], { detached: true, stdio: ["ignore", fd, fd] });
        ch.once("error", (e) => listo({ ok: false, motivo: motivoDe(e) }));
        ch.once("spawn", () => { ch.unref(); listo({ ok: true }); });
      } catch (e) { listo({ ok: false, motivo: motivoDe(e) }); }
    }),
    contenedores: () => dk(["ps", "-a", "--format", "{{.Names}}\t{{.State}}"]).split("\n").filter(Boolean).map((l) => { const [nombre, estado] = l.split("\t"); return { nombre, corriendo: estado === "running" }; }),
    iniciar: (n) => { try { dk(["start", n], 60_000); return { ok: true }; } catch (e) { const t = String(e?.stderr ?? e?.message ?? e); return { ok: false, motivo: t.split("\n")[0].slice(0, 160), salida: t.replace(/\s+/g, " ").slice(0, 2000) }; } },
    // Solo el directorio de ESTE contenedor: el id tiene que ser el que Docker da al nombre (nunca una ruta armada con un texto cualquiera).
    limpiarEstado: (n, id) => {
      try {
        if (!/^[0-9a-f]{64}$/.test(id)) return { ok: false, motivo: "id no válido" };
        const suyo = dk(["inspect", "--format", "{{.Id}}", n]).trim();
        if (suyo !== id) return { ok: false, motivo: `el id del error (${id.slice(0, 12)}) no es el de ${n} (${suyo.slice(0, 12)})` };
        rmSync(`${DIR_EJECUCION}/${id}`, { recursive: true, force: true });
        return { ok: true };
      } catch (e) { return { ok: false, motivo: motivoDe(e) }; }
    },
    esperarHasta: async (f, ms) => { const fin = Date.now() + ms; while (Date.now() < fin) { if (await f()) return true; await esperar(1000); } return false; },
  };
}

/** ¿Hay un servidor de desarrollo de ESTE árbol con su base al día? (lo que necesitan las de punta a punta; las al revés no lo usan). El puerto
    coherente (puertos.cjs), «next dev» de este árbol (evaluarServidor sobre /proc) y /api/salud con las migraciones de la cabeza. → { ok, motivo, url,
    migraciones }. */
export async function servidorListo({ cabeza = "HEAD", io = ioPruebas() }) {
  const url = io.url();
  try { io.puertos(url); } catch (e) { return no(String(e?.message ?? e)); }
  const sv = evaluarServidor({ url, proc: io.servidor(url), raiz: io.raiz() });
  if (!sv.ok) return sv;
  const migraciones = io.migraciones(cabeza);
  const sa = evaluarSalud(await io.salud(url), migraciones);
  if (!sa.ok) return no(`el servidor de ${url}: ${sa.motivo}`);
  return { ok: true, url, migraciones };
}

/** 3 dic · Antes de la parte local: ¿pasaron del 90 % los teléfonos de prueba 570-555 de la base local? → { ok, linea } (linea vacía si todo bien). io = { contar() → ocupados,
    total, umbral, orden() → la orden que recrea la base, recrear() → { ok, motivo }, base() → asegurarBase (la base nueva contesta) }; todo inyectable. */
export async function cuidarTelefonos({ io, necesitaServidor = false }) {
  let c;
  try { c = await io.contar(); } catch (e) { return { ok: true, linea: `SALTADO: no pude contar los teléfonos de prueba 570-555 de la base local (${motivoDe(e)}); sigo sin recrearla` }; }
  const ocupados = Number(c?.ocupados), total = Number(c?.total), umbral = Number(c?.umbral);
  if (!Number.isFinite(ocupados) || !(total > 0) || !(umbral > 0)) return { ok: true, linea: "SALTADO: la cuenta de teléfonos de prueba 570-555 no es un número; sigo sin recrear la base" };
  if (!(ocupados >= total * umbral)) return { ok: true, linea: "" };
  let orden;
  try { orden = io.orden(); } catch (e) { return { ok: false, linea: `FALTA: teléfonos de prueba 570-555: ${ocupados} de ${total} ocupados y no puedo armar la orden que recrea la base (${motivoDe(e)}); ninguna prueba corrió` }; }
  const pct = Math.round((ocupados / total) * 100);
  const r = await io.recrear();
  if (!r?.ok) return { ok: false, linea: `FALTA: teléfonos de prueba 570-555: ${ocupados} de ${total} ocupados (${pct} %, pasa del ${Math.round(umbral * 100)} %) y no pude recrear la base local (${r?.motivo ?? "sin motivo"}); ninguna prueba corrió. Hazlo a mano: ${orden}` };
  const b = await io.base();
  if (!b?.ok) return { ok: false, linea: `FALTA: recreé la base local (teléfonos 570-555: ${ocupados} de ${total}) y no contesta: ${b?.motivo ?? "sin motivo"}; ninguna prueba corrió` };
  // base.sh pone una clave NUEVA a la base: un servidor de desarrollo ya levantado sigue con la vieja y sus pruebas saldrían rojas por una razón equivocada.
  if (necesitaServidor && io.servidorVivo && (await io.servidorVivo()) === true) return { ok: false, linea: `FALTA: reinicia el servidor de desarrollo (la base cambió de clave): recreé la base local por los teléfonos de prueba 570-555 (${ocupados} de ${total} ocupados) y el servidor que contesta sigue con la clave vieja; arráncalo otra vez con «next dev» desde este árbol y repite la orden; ninguna prueba corrió` };
  return { ok: true, linea: `CORRIÓ: teléfonos de prueba 570-555: ${ocupados} de ${total} ocupados (${pct} %, pasa del ${Math.round(umbral * 100)} %): recreé la base local (${orden}) y sigo (DATABASE_URL nueva para las pruebas)` };
}

/** Las pruebas de lo tocado, aquí: si hay alguna de punta a punta, el servidor de desarrollo de ESTE árbol con su base al día y calentarlo (las al
    revés no usan el servidor: revisión de 6eb4c17); correr con --reintentar dentro del tope y exigir la línea RESULTADOS completa:true sin rojas.
    Nunca se salta en silencio: cada paso dice su «CORRIÓ: …» o su «FALTA: …» en el momento (decir; --subir le pasa la suya, que cuenta las FALTA).
    → true si todo salió bien. */
export async function pruebasAqui({ pruebas, cabeza = "HEAD", archivos = [], decir = (x) => console.log(x.linea), io = ioPruebas() }) {
  const url = io.url(), t0 = io.ahora(), di = (ok, linea) => { decir({ ok, linea }); return ok; };
  const e2e = (pruebas ?? []).filter((t) => t.carril === "e2e"), nombres = [...e2e, ...(pruebas ?? []).filter((t) => t.carril !== "e2e")].map((t) => t.nombre);
  if (!nombres.length || nombres.some((n) => !NOMBRE_PRUEBA.test(String(n ?? "")))) return di(false, "FALTA: pruebas de lo tocado: ninguna que correr (o un nombre vacío)");
  // AY · La base local contesta, o se levanta; si no, ninguna prueba corre (saldrían rojas por una razón equivocada).
  const base = await io.base();
  if (!base?.ok) return di(false, `FALTA: la base local de pruebas no contesta: ${base?.motivo ?? "sin motivo"}; no corrí ninguna prueba (saldrían rojas por una razón equivocada)`);
  di(true, base.hizo?.length ? `CORRIÓ: la base local de pruebas estaba caída y la levanté (${base.hizo.join(", ")}): contesta` : "CORRIÓ: la base local de pruebas contesta (pg_isready)");
  // 5 dic (BF, punto 1) · Las migraciones pendientes a la base local (migrar.sh, como base.sh), antes de correr nada; si falla, ninguna prueba corre.
  let mg;
  try { mg = await io.migrar(); } catch (e) { mg = no(motivoDe(e)); }
  const lm = lineaDeMigrar(mg);
  if (!di(lm.ok, lm.linea)) return false;
  // 15 dic · Los secretos y roles de la base local (base.sh --roles si a secretos.env le falta uno de los que base.sh genera); si falla, ninguna prueba corre.
  let ro;
  try { ro = await io.roles(); } catch (e) { ro = no(motivoDe(e)); }
  const lr = lineaDeRoles(ro);
  if (!di(lr.ok, lr.linea)) return false;
  // 5 dic · Las pruebas «al revés» que leen commits viejos (alreves8a-puente, alreves9vd) necesitan la historia entera, como el CI (fetch-depth 0). Con un
  // clon superficial salían rojas por una razón equivocada: se baja la historia sola (git fetch --unshallow); si no se puede, ninguna prueba corre.
  const hi = await io.historia();
  if (!di(hi.ok, hi.ok ? (hi.bajada ? "CORRIÓ: el repo era un clon superficial y bajé la historia entera (git fetch --unshallow), como el CI" : "CORRIÓ: el repo tiene la historia entera") : `FALTA: el repo es un clon superficial y no pude bajar la historia entera (git fetch --unshallow): ${hi.motivo ?? "sin motivo"}; no corrí ninguna prueba (las que leen commits viejos saldrían rojas por una razón equivocada)`)) return false;
  // 3 dic · Los teléfonos de prueba 570-555 (10 000): al pasar del 90 % ocupados, las pruebas que piden un número nuevo fallan por una razón equivocada. Se recrea la base
  // sola con la orden de telefono-libre.cjs (ordenRecrear) y se sigue; si no se puede contar, se dice y se sigue; si recrearla falla, ninguna prueba corre.
  if (io.telefonos) {
    const tf = await cuidarTelefonos({ io: io.telefonos, necesitaServidor: e2e.length > 0 });
    if (tf.linea) di(tf.ok, tf.linea);
    if (!tf.ok) return false;
  }
  if (e2e.length) {
    const sl = await servidorListo({ cabeza, io });
    if (!sl.ok) return di(false, `FALTA: pruebas de lo tocado: ${sl.motivo}`);
    di(true, `CORRIÓ: el servidor de ${url} es el de desarrollo de este árbol y su base tiene las ${sl.migraciones} migraciones de HEAD (por la cuenta: /api/salud no da el nombre de la última)`);
    const textos = e2e.map((t) => io.texto(t.archivo));
    const rutas = rutasACalentar({ textos, paginas: io.paginas(cabeza), cambiados: archivos });
    const c = await io.calentar(url, rutas);
    di(true, `CORRIÓ: calentado el servidor de desarrollo: ${c.hechas} de ${rutas.length} ruta(s) en ${c.s} s${c.lentas.length ? ` (sin respuesta en 2 min: ${c.lentas.join(" ")}; la prueba repite una vez si hace falta)` : ""}`);
  }
  const topeMs = topeCorredorMs();
  io.eco(`  pruebas de lo tocado aquí: pruebas/correr.mjs ${nombres.join(" ")} --reintentar (PRUEBAS_URL=${url}; tope ${Math.round(topeMs / 60_000)} min)`);
  const r = await io.correr({ nombres, url, topeMs });
  const s = Math.round((io.ahora() - t0) / 1000);
  // 29 nov · Lo que tardó cada prueba AQUÍ se guarda (fuera del repo) para elegir mejor la próxima vez; también si el tope la cortó.
  let anotadas = false;
  try { anotadas = io.anotar?.(r?.medidas, r?.cortada ?? null) === true; } catch { anotadas = false; }
  if (r?.pasado) return di(false, `FALTA: pruebas de lo tocado aquí: pasaron del tope (${Math.round(topeMs / 60_000)} min, ${s} s en total con lo calentado): se pararon; esto va por el camino normal (--sin-via-rapida)${r.cortada ? ` · la que iba corriendo, ${r.cortada}, llevaba al menos ${r.medidas?.[r.cortada] ?? "?"} s: ${anotadas ? "lo anoté" : "NO pude anotarlo"} para que la próxima vez quede solo para el CI` : ""}`);
  const v = evaluarLocal({ salida: r?.salida, codigo: r?.codigo, nombres });
  if (!v.ok) return di(false, `FALTA: pruebas de lo tocado aquí (${nombres.length}) en verde: ${v.motivo} (${s} s)`);
  const inest = Array.isArray(v.inestables) ? v.inestables : [];
  return di(true, `CORRIÓ: pruebas de lo tocado aquí (${nombres.length}): ${nombres.join(" ")} en ${s} s${inest.length ? ` · INESTABLES (fallaron una vez y pasaron al repetirlas; se arreglan igual): ${inest.join(" ")}` : ""}`);
}

/** El estado de main (AV; revisión de 31e2974: lo más estricto): las corridas de ci.yml en main SIN filtrar por estado ni evento (la API da las más
    nuevas primero; estadoDeMain se queda con las de push y la programada) y cubre(sha): origin/main, o un ancestro suyo que difiere solo en
    documentos de trabajo. Sin la API, duda. io inyectable (los casos). */
export function leerMain(repo, io = { api, git }) {
  try {
    const shaMain = io.git("rev-parse", "origin/main").trim();
    const cubre = (sha) => {
      if (sha === shaMain) return true;
      if (!SHA40.test(String(sha ?? ""))) return false;
      try { io.git("merge-base", "--is-ancestor", sha, shaMain); } catch { return false; }
      const dif = io.git("diff", "--no-renames", "--name-only", "-z", sha, shaMain).split("\0").filter(Boolean);
      return dif.length > 0 && dif.every((f) => DOC.has(f));
    };
    return estadoDeMain(io.api(`repos/${repo}/actions/workflows/ci.yml/runs?branch=main&per_page=20`).workflow_runs ?? [], { repo, shaMain, cubre });
  } catch (e) { return { estado: "duda", motivo: `no pude preguntar a la API (o a git) por main (${motivoDe(e)})` }; }
}

/** Lo que antesDeLanzar lee de verdad (inyectable: los casos le dan uno de mentira). */
export function ioLanzar() {
  return {
    catalogo: (head) => catalogoEn(head),
    buscar: (head) => buscarEn(head),
    migr: (head) => migrEn(head),
    guardianes: (base, head) => guardianesDeLineas(git("show", `${head}:${RUTA_GUARDIANES}`), lineasDelDiff(git("diff", "-U0", "--no-renames", base, head, "--", RUTA_GUARDIANES))),
    duraciones: (head) => duracionesParaLocal(head),
    pruebas: ioPruebas(),
    limpio: () => !git("status", "--porcelain").trim(),
    decir: (l) => console.log(l),
    disco: (o) => comprobarDisco(o),
  };
}

/** 29 nov · Lo que no cabe en el tope local NO se arranca aquí: queda solo para el CI y se dice, una línea por prueba. No cancela la corrida del CI
    (allí sigue corriendo); lo que sí cabe corre como siempre y, si sale roja, cancela como siempre. s = la estimación (con el ×1,5 del servidor de desarrollo). */
export const lineaSoloCI = (t) => `SOLO EN EL CI (no cabe en el tope local: ~${t.s} s): ${t.nombre}`;
export function decirSoloCI(decir, soloCI) { for (const t of soloCI ?? []) decir(lineaSoloCI(t)); }

/** Antes de lanzar una dirigida o un repaso (AU, AV): la parte DIRECTA de la selección corre aquí, dentro del tope (primero las rojas de R1, luego las
    cambiadas, luego las más cortas; las demás quedan para el CI y se dice). Revisión de 6eb4c17: las de punta a punta solo si hay un servidor de
    desarrollo de ESTE árbol con su base al día; si no, se dice («SALTADO: … (sin servidor de desarrollo de este árbol)») y no bloquea: se lanza y lo
    dice el CI. Las al revés corren igual (no usan el servidor). Con una roja aquí (o sin poder correr lo que sí se puede) no se lanza nada.
    --sin-local lo salta, y lo dice. → true si se puede lanzar. */
export async function antesDeLanzar({ archivos, base = null, head, primero = [], sinLocal = false, io = ioLanzar(), ci = null }) {
  if (sinLocal) { io.decir("SALTADO: pruebas locales (--sin-local)"); return true; }
  // 5 dic (BF, punto 2) · Con guardianes/run.mjs en lo tocado, qué guardianes cambiaron entre «base» y la cabeza (sus suites al revés entran a la parte local).
  let guardianes = [];
  if (base && (archivos ?? []).includes(RUTA_GUARDIANES) && io.guardianes) {
    try {
      const g = await io.guardianes(base, head);
      guardianes = g?.nombres ?? [];
      if (g?.fuera > 0) io.decir(`${RUTA_GUARDIANES} cambió también fuera de todo guardián (${g.fuera} línea(s): el corredor o sus ayudantes): las suites al revés que dependen de eso las cubre «al revés» entero en el CI`);
    } catch (e) { io.decir(`SALTADO: no pude leer qué guardianes cambiaron en ${RUTA_GUARDIANES} (${motivoDe(e)}): sus suites al revés quedan para el CI («al revés» entero)`); }
  }
  const sel = seleccionDirecta({ archivos, catalogo: io.catalogo(head), buscar: io.buscar(head), guardianes, primero, migr: io.migr?.(head) ?? null });
  const r = recortarLocal(sel, io.duraciones(head), { primero });
  decirSoloCI(io.decir, r.soloCI);
  if (!r.correr.length && r.soloCI.length) { io.decir(`NO HAY: pruebas locales · ninguna cabe en el tope local (${TOPE_LOCAL.pruebas} pruebas y ${TOPE_LOCAL.seg / 60} min): todo queda para el CI (la corrida del CI sale igual)`); return true; }
  if (!r.correr.length) { io.decir(`NO HAY: pruebas locales · ninguna directa (ni cambiada, ni que nombre un archivo cambiado de apps/ o packages/${primero.length ? ", ni roja en R1" : ""}): todo queda para el CI`); return true; }
  let correr = r.correr;
  if (correr.some((t) => t.carril === "e2e")) {
    const sl = await servidorListo({ cabeza: head, io: io.pruebas });
    if (!sl.ok) {
      const e2e = correr.filter((t) => t.carril === "e2e").map((t) => t.nombre);
      correr = correr.filter((t) => t.carril !== "e2e");
      io.decir(`SALTADO: pruebas locales (sin servidor de desarrollo de este árbol): ${e2e.join(" ")} · ${sl.motivo}; se lanza igual y las corre el CI`);
      if (!correr.length) return true;
    }
  }
  // 29 nov · El disco, ya con lo que de verdad corre aquí (las de punta a punta sin servidor ya quedaron fuera: si no queda nada, no hay disco que mirar) y ANTES de
  // lanzar la corrida del CI: si falta, no se lanza nada y se dice qué ocupa y cómo liberarlo.
  if (io.disco) {
    const dk = io.disco({ conCopia: correr.some((t) => t.carril === "alreves"), conSalida: true });
    io.decir(dk.linea);
    if (!dk.ok) { io.decir("no se lanzó nada: ni las pruebas locales ni la corrida del CI (sin disco no corren las pruebas locales; libera sitio y repite la misma orden)"); return false; }
  }
  io.decir(`pruebas locales antes de lanzar (AV): ${correr.length} de ${sel.length}, ~${Math.ceil(r.seg / 60)} min${r.soloCI.length ? ` · quedan solo para el CI (tope ${TOPE_LOCAL.pruebas} pruebas y ${TOPE_LOCAL.seg / 60} min): ${r.soloCI.map((t) => t.nombre).join(" ")}` : ""}`);
  // AY (28 nov) · La corrida del CI sale YA, a la vez que las pruebas locales (antes: primero ellas, ~5-10 min, y luego el CI). Una roja aquí, o sin
  // poder correrlas, CANCELA esa corrida; en verde se sigue esperando al CI como siempre. Sin «ci» (o sin nada que correr aquí) se lanza después, como antes.
  if (ci) ci.lanzar();
  let ok = false;
  try { ok = await pruebasAqui({ pruebas: correr, cabeza: head, archivos, decir: (x) => io.decir(x.linea), io: io.pruebas }); }
  catch (e) { if (ci) await ci.cancelar("las pruebas locales fallaron por un error"); throw e; }
  if (!ok) {
    const cancelada = ci ? await ci.cancelar("una prueba local en rojo, o sin poder correrlas") : null;
    io.decir(ci ? `no se lanzó nada: la corrida del CI ${cancelada === false ? "NO SE PUDO CANCELAR (mira el FALTA de arriba: sigue corriendo)" : "se canceló"} (con una roja aquí, o sin poder correrlas, no se sigue; arréglalo; --sin-local solo si de verdad hay que saltarlo, y se dice)`
      : "no se lanzó nada: con una roja aquí, o sin poder correrlas, no se lanza (arréglalo; --sin-local solo si de verdad hay que saltarlo, y se dice)");
    return false;
  }
  if (!io.limpio()) { if (ci) await ci.cancelar("las pruebas locales dejaron el árbol cambiado"); io.decir("FALTA: las pruebas locales dejaron el árbol cambiado; no se lanzó nada"); return false; }
  return true;
}

/** AY · La corrida del CI de una dirigida o un repaso, lanzada a la vez que las pruebas locales. lanzar() la lanza ya (una vez; devuelve la promesa de la
    corrida, ya encontrada); cancelar(motivo) espera a que aparezca, la cancela (gh run cancel) y DICE el resultado; si no puede cancelarla, lo dice a gritos
    («NO PUDE CANCELAR … cancélala a mano»); cancelarYa(motivo) es lo mismo sin esperar (SIGINT/SIGTERM: busca la corrida nueva de este commit si aún no
    sabe su id). io inyectable (los casos): { lanzar(estado), cancelar(id), nuevas(antes), decir, texto, repo }. */
export function ciParalelo({ io }) {
  const c = { promesa: null, run: null, estado: {}, cancelada: false };
  c.lanzar = () => {
    if (c.promesa) return c.promesa;
    io.decir(`lanzo: ${io.texto}`);
    io.decir("AY: la corrida del CI sale ya, a la vez que las pruebas locales; si una sale roja aquí, se cancela");
    c.promesa = Promise.resolve().then(() => io.lanzar(c.estado)).then((r) => { c.run = r; return r; });
    c.promesa.catch(() => {});
    return c.promesa;
  };
  const cancelaUna = (id, motivo) => {
    try { io.cancelar(id); c.cancelada = true; io.decir(`CANCELADA: la corrida ${id} del CI (${motivo}): no queda nada corriendo`); return true; }
    catch (e) { io.decir(`FALTA: NO PUDE CANCELAR la corrida ${id} del CI (${motivoDe(e)}): sigue corriendo en GitHub; cancélala a mano: gh run cancel ${id} --repo ${io.repo}`); return false; }
  };
  const sinId = (motivo, causa) => { io.decir(`FALTA: NO PUDE CANCELAR la corrida del CI (${causa}): puede estar corriendo en GitHub; mira ${`https://github.com/${io.repo}/actions`} y cancélala a mano (${motivo})`); return false; };
  c.cancelar = async (motivo) => {
    if (!c.promesa) return true; // nunca se lanzó: nada que cancelar
    try { await c.promesa; } catch (e) {
      // El lanzamiento falló o no vio su corrida: puede que haya salido igual; se busca por el estado de antes de lanzar.
      return c.cancelarYa(motivo, `el lanzamiento no terminó: ${motivoDe(e)}`);
    }
    return c.run?.id ? cancelaUna(c.run.id, motivo) : sinId(motivo, "no sé su id");
  };
  c.cancelarYa = (motivo, causa = "") => {
    if (!c.promesa) return true;
    if (c.run?.id) return cancelaUna(c.run.id, motivo);
    let nuevas = [];
    try { nuevas = c.estado.antes ? io.nuevas(c.estado.antes, c.estado) : []; } catch (e) { return sinId(motivo, `${causa ? `${causa}; ` : ""}tampoco pude buscarla (${motivoDe(e)})`); }
    if (!nuevas.length) return sinId(motivo, `${causa ? `${causa}; ` : ""}no la encuentro`);
    return nuevas.map((r) => cancelaUna(r.id, motivo)).every(Boolean);
  };
  return c;
}

/** Lo que ciParalelo lee y lanza de verdad: gh workflow run (la orden de ordenDirigida), gh run cancel y la API. */
export function ioCI({ repo, rama, head, o }) {
  const cola = () => api(`repos/${repo}/actions/workflows/ci.yml/runs?event=workflow_dispatch&branch=${encodeURIComponent(rama)}&per_page=30`).workflow_runs ?? [];
  return {
    repo, texto: comoTexto(o), decir: (l) => console.log(l),
    lanzar: (estado) => lanzarCorrida({ repo, rama, head, args: o, estado }),
    cancelar: (id) => { gh("run", "cancel", String(id), "--repo", repo); },
    // 3 dic · La corrida va sobre HEAD o sobre su instantánea (estado.sha): se busca la de ese commit.
    nuevas: (antes, estado = {}) => cola().filter((r) => !antes.has(r.id) && r.head_sha === (estado.sha ?? head)),
  };
}

/** SIGINT/SIGTERM mientras el CI y las pruebas locales corren a la vez: cancela la corrida del CI y sale (130). Devuelve quien lo quita. */
function cancelarSiAbortan(ci) {
  const f = (sig) => { console.log(`\n${sig}: abortado; cancelo la corrida del CI lanzada`); ci.cancelarYa(`abortado con ${sig}`); process.exit(130); };
  process.on("SIGINT", f); process.on("SIGTERM", f);
  return () => { process.off("SIGINT", f); process.off("SIGTERM", f); };
}

/* ── Varios encargos a la vez: la rama remota de trabajo y la instantánea (3 dic, punto 3 del fundador) ────────────────────────────────────
   Un encargo en un worktree (rama local «subir-9w0», «worktree-agent-…» o HEAD separada) no podía lanzar su dirigida ni subir: la rama de trabajo
   tenía que existir en origin con el mismo nombre, y desde aquí solo se puede empujar a UNA rama remota de trabajo (más main y pruebas; no se crean
   otras). La evidencia ya iba atada al ÁRBOL (evaluarCorrida compara el árbol de la corrida con el de HEAD); lo que faltaba era poner ese árbol en la
   rama remota sin perder nada de lo que hay en ella:
   · la rama remota de trabajo (elegirRamaRemota): SUBIR_RAMA_REMOTA si se da; si no, la rama local si existe en origin (la copia principal, como
     siempre); si no, la de la copia principal (git worktree list) si existe en origin. main, pruebas y producción, nunca.
   · la instantánea (conInstantanea): si la punta remota ya es HEAD, la corrida va sobre ella (como siempre); desde la copia principal con la punta
     ancestro de HEAD, HEAD se empuja en avance rápido y la corrida va sobre HEAD (sin instantánea, la historia llega a origin). Si no, un commit NUEVO con el árbol de
     HEAD encima de la punta remota (git commit-tree: nada se reescribe ni se fuerza; el empuje es de avance rápido y, si la rama se movió, se repite),
     se lanza la corrida sobre él (la que aparece con head_sha = ese commit, no otra) y enseguida la VUELTA: otro commit encima con el árbol de antes.
     La rama queda con el mismo árbol que tenía (quien la una no trae nada) y la historia lo guarda todo. Un cerrojo en el directorio común de git
     (todos los worktrees) hace que dos encargos de esta máquina no se pisen entre empujar y que GitHub vea la corrida; una instantánea que se quedó
     sin vuelta (una subida cortada) la devuelve la siguiente. La corrida de otro encargo sigue en el CI mientras tanto: no hay fila.
   · la evidencia: corridas de la rama remota cuyo commit tiene EL MISMO árbol que HEAD (todo lo demás que exige evaluarCorrida, igual). El repaso y la
     cadena miran la ascendencia y el diff desde el commit ORIGEN de la instantánea (anclaDe: su línea «Instantánea-de», con el mismo árbol).
   · --subir desde un encargo empuja HEAD a main y pruebas (como siempre, sin forzar) y no toca la rama remota de trabajo; y para si en
     origin/main..HEAD hay una instantánea sin su vuelta (quien unió la rama remota en el momento justo se trajo un árbol ajeno). */
// Revisión del punto 3 · Las ramas archivo/* (archivo/v1-*) son solo referencia: tampoco.
const RAMA_PROHIBIDA = (r) => !r || r === "main" || r === "pruebas" || /produc/.test(r) || /^archivo\//.test(r);
const NOMBRE_RAMA = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;
/** La rama remota de trabajo. local: git branch --show-current ("" con HEAD separada) · remotas: las ramas de origin · principal: la rama de la copia
    principal. → { ok, remota, local, propia (la local ES la remota), por } o { ok: false, motivo }. */
export function elegirRamaRemota({ local = "", env = {}, remotas = [], principal = "" } = {}) {
  if (local && RAMA_PROHIBIDA(local)) return no(`la rama de trabajo no puede ser «${local}»`);
  const hay = new Set(remotas);
  let remota = "", por = "";
  if (env.SUBIR_RAMA_REMOTA) {
    remota = String(env.SUBIR_RAMA_REMOTA); por = "SUBIR_RAMA_REMOTA";
    if (!hay.has(remota)) return no(`SUBIR_RAMA_REMOTA=${remota} no existe en origin (desde aquí no se crean ramas remotas)`);
  } else if (local && hay.has(local)) { remota = local; por = "la rama local"; }
  else if (principal && hay.has(principal)) { remota = principal; por = "la rama de la copia principal"; }
  else return no(`no hay rama remota de trabajo: «${local || "(sin rama)"}» no existe en origin, ni la de la copia principal («${principal || "?"}»); pon SUBIR_RAMA_REMOTA=<una rama de trabajo que ya exista en origin>`);
  if (RAMA_PROHIBIDA(remota) || !NOMBRE_RAMA.test(remota)) return no(`la rama remota de trabajo no puede ser «${remota}»`);
  return { ok: true, remota, local, propia: remota === local, por };
}
/** sinRed (--plan, que no usa la red): las ramas de origin del último fetch (refs/remotes/origin) en vez de git ls-remote. */
function ramaDeTrabajo({ sinRed = false } = {}) {
  const local = git("branch", "--show-current").trim();
  let remotas = [];
  if (sinRed) remotas = git("for-each-ref", "--format=%(refname)", "refs/remotes/origin/").split("\n").map((r) => r.trim().slice("refs/remotes/origin/".length)).filter((r) => r && r !== "HEAD");
  else {
    try { remotas = git("ls-remote", "--heads", "origin").split("\n").map((l) => l.split(/\s+/)[1] ?? "").filter((r) => r.startsWith("refs/heads/")).map((r) => r.slice("refs/heads/".length)); }
    catch (e) { throw new SinGithub(`git ls-remote falló: ${motivoDe(e)}`); }
  }
  let principal = "";
  try { principal = /^branch refs\/heads\/(.+)$/m.exec(git("worktree", "list", "--porcelain").split(/\n\n/)[0] ?? "")?.[1] ?? ""; } catch { /* sin la lista: sin principal */ }
  const r = elegirRamaRemota({ local, env: process.env, remotas, principal });
  if (!r.ok) throw new Error(r.motivo);
  return r;
}

/** Los mensajes de la instantánea y de su vuelta (las líneas «Instantánea-de», «Vuelta-de» y «Árbol» las lee anclaDe / conInstantanea). */
export function mensajeInstantanea({ origen, arbol, local = "" }) {
  return `subir.mjs · instantánea de ${String(origen).slice(0, 12)} para la revisión del CI (el árbol de ${local || "una HEAD separada"}; el commit siguiente la deshace)\n\nInstantánea-de: ${origen}\nÁrbol: ${arbol}\n`;
}
export function mensajeVuelta({ instantanea, arbol }) {
  return `subir.mjs · vuelta de la instantánea ${String(instantanea).slice(0, 12)}: la rama queda con el árbol de antes\n\nVuelta-de: ${instantanea}\nÁrbol: ${arbol}\n`;
}
/** → { origen, arbol } si el mensaje es el de una instantánea; si no, null. */
export function leerInstantanea(mensaje) {
  const t = String(mensaje ?? ""), o = /^Instantánea-de: ([0-9a-f]{40})$/m.exec(t), a = /^Árbol: ([0-9a-f]{40})$/m.exec(t);
  return o && a && !/^Vuelta-de: /m.test(t) ? { origen: o[1], arbol: a[1] } : null;
}
/** El commit con el que se mide la ascendencia y el diff de una corrida: si sha es una instantánea cuyo origen está aquí y tiene su MISMO árbol, el
    origen; si no, el propio sha (cualquier duda = el sha: sin ascendencia, sin repaso ni cadena). */
export function anclaDe({ sha, mensaje, arbolDe, tengo }) {
  try {
    const i = leerInstantanea(mensaje);
    if (!i || !SHA40.test(sha ?? "") || tengo(i.origen) !== true) return sha;
    const t = arbolDe(sha);
    return SHA40.test(t ?? "") && t === i.arbol && arbolDe(i.origen) === t ? i.origen : sha;
  } catch { return sha; }
}
/** Las instantáneas de una lista de commits (origin/main..HEAD: { sha, mensaje }) que no tienen su vuelta en la misma lista. */
export function instantaneasSueltas(commits = []) {
  const vueltas = new Set(commits.map((c) => /^Vuelta-de: ([0-9a-f]{40})$/m.exec(String(c?.mensaje ?? ""))?.[1]).filter(Boolean));
  return commits.filter((c) => leerInstantanea(c?.mensaje) && !vueltas.has(c.sha)).map((c) => c.sha);
}
/** El ÚNICO empuje fuera de planDeEmpuje: un commit (sha de 40) a la rama remota de trabajo, sin forzar (avance rápido o nada). main, pruebas y
    producción, nunca (null). Guardián subidaConHerramienta. */
export function empujeDeInstantanea({ sha, rama }) {
  if (!SHA40.test(sha ?? "") || RAMA_PROHIBIDA(rama) || !NOMBRE_RAMA.test(rama ?? "")) return null;
  return ["push", "origin", `${sha}:refs/heads/${rama}`];
}

/** La corrida sobre el árbol de HEAD en la rama remota de trabajo: directa si la punta ya es HEAD; desde la copia principal (propia: la rama local ES
    la remota) con la punta ancestro de HEAD, HEAD se empuja en avance rápido y la corrida va directa sobre HEAD (los commits llegan a origin con su
    historia, como antes); si no (un worktree, o el avance rápido no es posible), instantánea → lanzar(sha) → vuelta (siempre, también si lanzar
    falla). lanzar(sha) devuelve la corrida que apareció con head_sha = sha. estado.sha = el commit de la corrida. io (inyectable, los casos):
    { cerrojo() → suelta, punta(rama), esAncestro(a, b), mensaje(sha), padres(sha), arbol(sha), commit(arbol, padre, mensaje), empujar(sha, rama) →
    true o el motivo, decir }. */
export async function conInstantanea({ io, rama, head, arbolHead, local = "", propia = false, lanzar, estado = {} }) {
  if (!SHA40.test(head ?? "") || !SHA40.test(arbolHead ?? "")) throw new Error("sin el commit o el árbol de HEAD");
  const suelta = await io.cerrojo();
  try {
    let tip = await io.punta(rama);
    if (tip === head) { estado.sha = head; return await lanzar(head); }
    // Revisión del punto 3 · La copia principal con la punta remota detrás de HEAD: avance rápido de HEAD y la corrida sobre HEAD (sin instantánea).
    if (propia && SHA40.test(tip ?? "") && (await io.esAncestro(tip, head)) === true) {
      const e = await io.empujar(head, rama);
      if (e === true) { io.decir(`CORRIÓ: ${rama} en avance rápido de ${tip.slice(0, 12)} a HEAD (${head.slice(0, 12)}): la corrida va sobre HEAD, sin instantánea`); estado.sha = head; return await lanzar(head); }
      io.decir(`  ${rama} no entró en avance rápido a HEAD (${e}): la corrida irá sobre una instantánea`);
    }
    let c = null, base = null;
    for (let i = 0; i < 3 && !c; i++) {
      if (i) tip = await io.punta(rama);
      if (!SHA40.test(tip ?? "")) throw new Error(`la rama remota ${rama} no existe (desde aquí no se crean ramas remotas): no se lanzó nada`);
      // Una instantánea sin su vuelta en la punta (una subida cortada): primero se devuelve.
      if (leerInstantanea(await io.mensaje(tip))) {
        const ps = await io.padres(tip);
        if (ps.length !== 1) throw new Error(`la punta de ${rama} (${tip.slice(0, 12)}) parece una instantánea pero no tiene un solo padre: no la toco; no se lanzó nada`);
        const ab = await io.arbol(ps[0]), v = await io.commit(ab, tip, mensajeVuelta({ instantanea: tip, arbol: ab }));
        const e = await io.empujar(v, rama);
        if (e !== true) { io.decir(`  la rama remota ${rama} se movió (${e}): otra vez`); continue; }
        io.decir(`CORRIÓ: ${rama} estaba en una instantánea sin su vuelta (${tip.slice(0, 12)}, de una subida cortada): la devolví al árbol de antes (${v.slice(0, 12)})`);
        tip = v;
      }
      const x = await io.commit(arbolHead, tip, mensajeInstantanea({ origen: head, arbol: arbolHead, local }));
      const e = await io.empujar(x, rama);
      if (e !== true) { io.decir(`  la rama remota ${rama} se movió (${e}): otra vez`); continue; }
      c = x; base = tip;
    }
    if (!c) throw new Error(`no pude empujar la instantánea a ${rama} en 3 intentos (la rama se movía): no se lanzó nada`);
    estado.sha = c;
    io.decir(`CORRIÓ: instantánea ${c.slice(0, 12)} en ${rama} con el árbol de HEAD (${arbolHead.slice(0, 12)}) encima de ${base.slice(0, 12)}, sin forzar ni reescribir: la corrida va sobre ella`);
    try { return await lanzar(c); }
    finally {
      let e = "", ab = "", queda = "";
      const vuelta = async (sobre) => {
        const v = await io.commit(ab, sobre, mensajeVuelta({ instantanea: c, arbol: ab })), r = await io.empujar(v, rama);
        if (r === true) io.decir(`CORRIÓ: vuelta ${v.slice(0, 12)}: ${rama} vuelve al árbol que tenía (${ab.slice(0, 12)})`);
        return r;
      };
      try {
        ab = await io.arbol(base);
        e = await vuelta(c);
        // Revisión del punto 3 · No entró (la rama se movió): se relee la punta y se intenta UNA vez más, solo si sigue con el árbol de la instantánea
        // y no es la instantánea de otro (encima de otra cosa, devolver el árbol pisaría lo de otro).
        if (e !== true) {
          const t2 = await io.punta(rama);
          if (t2 === c || (SHA40.test(t2 ?? "") && (await io.arbol(t2)) === arbolHead && !leerInstantanea(await io.mensaje(t2)))) {
            io.decir(`  la vuelta no entró (${e}): releo la punta (${String(t2).slice(0, 12)}) y otra vez`);
            e = await vuelta(t2);
          }
          if (e !== true) {
            const t3 = await io.punta(rama), a3 = SHA40.test(t3 ?? "") ? await io.arbol(t3) : "";
            queda = !a3 ? `no pude leer su punta` : a3 === ab ? `su punta ${t3.slice(0, 12)} ya tiene el árbol de antes (${ab.slice(0, 12)})` : a3 === arbolHead ? `su punta ${t3.slice(0, 12)} sigue con el árbol de la instantánea (${arbolHead.slice(0, 12)})` : `su punta ${t3.slice(0, 12)} tiene otro árbol (${a3.slice(0, 12)}): ni el de antes (${ab.slice(0, 12)}) ni el de la instantánea`;
            if (a3 === ab) { io.decir(`CORRIÓ: la vuelta no hizo falta: ${rama} se movió y ${queda}`); e = true; }
          }
        }
      } catch (err) { e = motivoDe(err); }
      if (e !== true) io.decir(`FALTA: NO PUDE DEVOLVER ${rama} (${e}): ${queda ? `${queda}; ` : ""}si la instantánea ${c.slice(0, 12)} sigue en la punta, la próxima subida la devuelve sola; mientras tanto nadie la una (git merge origin/${rama})`);
    }
  } finally { suelta(); }
}

/** El cerrojo de la instantánea: un archivo en el directorio común de git (lo comparten todos los worktrees), creado en exclusiva con el pid, la hora y
    una huella propia. Se da por muerto el de un proceso muerto o de más de 10 min; el ilegible o vacío, solo si el archivo tiene más de 30 s (uno
    recién creado y aún sin escribir es de alguien vivo). Uno muerto se quita con quitarCerrojoMuerto (rename aparte y, si no era el que se vio muerto,
    se devuelve). suelta() borra solo si la huella del archivo es la suya. Espera hasta topeMs; si no, error (no se lanza nada). → suelta(). */
export async function tomarCerrojo({ ruta, topeMs = 5 * 60_000, pausaMs = 5_000, ahora = Date.now, vivo = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e?.code === "EPERM"; } }, dormir = esperar, decir = (l) => console.log(l) }) {
  const fin = ahora() + topeMs, huella = `${process.pid}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const suelta = () => { try { if (JSON.parse(readFileSync(ruta, "utf8"))?.huella === huella) rmSync(ruta, { force: true }); } catch { /* ya no está, o no es el mío */ } };
  let avisado = false;
  for (;;) {
    try { writeFileSync(ruta, JSON.stringify({ pid: process.pid, desde: ahora(), huella }) + "\n", { flag: "wx" }); return suelta; }
    catch (e) { if (e?.code !== "EEXIST") throw e; }
    let visto = null, d = null;
    try { const st = statSync(ruta); visto = { ino: st.ino, mtimeMs: st.mtimeMs, texto: readFileSync(ruta, "utf8") }; } catch { continue; /* se fue entre medias */ }
    try { d = JSON.parse(visto.texto); } catch { d = null; }
    if (!d || typeof d !== "object") d = null;
    const muerto = d ? !vivo(Number(d.pid)) || ahora() - Number(d.desde) > 10 * 60_000 : Date.now() - visto.mtimeMs > 30_000;
    if (muerto) { quitarCerrojoMuerto(ruta, visto); continue; }
    const desde = Number(d?.desde ?? visto.mtimeMs);
    if (ahora() >= fin) throw new Error(`otro encargo (proceso ${d?.pid ?? "?"}) tiene el cerrojo de la rama remota desde hace ${Math.max(0, Math.round((ahora() - desde) / 1000))} s: no se lanzó nada; repite la orden`);
    if (!avisado) { decir(`  espero el cerrojo de la rama remota (lo tiene el proceso ${d?.pid ?? "?"}: otro encargo poniendo su instantánea)`); avisado = true; }
    await dormir(pausaMs);
  }
}
/** Quita un cerrojo visto muerto (visto: { ino, mtimeMs, texto } del archivo cuando se juzgó) sin borrar el recién creado por otro: lo aparta con
    rename a un nombre único; si lo apartado no es el mismo archivo (otro que también lo vio muerto ya lo quitó y creó el suyo), lo devuelve con link
    (no pisa uno que exista); y borra lo apartado. */
export function quitarCerrojoMuerto(ruta, visto) {
  const aparte = `${ruta}.muerto-${process.pid}-${Math.random().toString(36).slice(2)}`;
  try { renameSync(ruta, aparte); } catch { return; /* otro lo quitó */ }
  let mismo = false;
  try { const st = statSync(aparte); mismo = st.ino === visto?.ino && st.mtimeMs === visto?.mtimeMs && readFileSync(aparte, "utf8") === visto?.texto; } catch { /* no sé: se devuelve */ }
  if (!mismo) { try { linkSync(aparte, ruta); } catch { /* ya hay otro cerrojo: ese manda */ } }
  try { rmSync(aparte, { force: true }); } catch { /* ya no está */ }
}
function ioInstantanea() {
  const comun = resolve(RAIZ, git("rev-parse", "--git-common-dir").trim());
  return {
    cerrojo: () => tomarCerrojo({ ruta: join(comun, "tolatino-subir-instantanea.lock") }),
    punta: (rama) => {
      const s = gitRed("ls-remote", "origin", `refs/heads/${rama}`).split(/\s/)[0];
      if (SHA40.test(s) && !gitOk("cat-file", "-e", `${s}^{commit}`)) { try { gitRed("fetch", "-q", "origin", s); } catch (e) { throw new Error(`no pude traer ${s.slice(0, 12)} (${motivoDe(e)})`); } }
      return s;
    },
    esAncestro: (a, b) => gitOk("merge-base", "--is-ancestor", a, b),
    mensaje: (sha) => git("log", "-1", "--format=%B", sha),
    padres: (sha) => git("rev-list", "--parents", "-n", "1", sha).trim().split(/\s+/).slice(1),
    arbol: (sha) => git("rev-parse", `${sha}^{tree}`).trim(),
    commit: (arbol, padre, mensaje) => execFileSync("git", ["commit-tree", arbol, "-p", padre], { cwd: RAIZ, encoding: "utf8", input: mensaje, stdio: ["pipe", "pipe", "pipe"] }).trim(),
    empujar: (sha, rama) => {
      const a = empujeDeInstantanea({ sha, rama });
      if (!a) return "empuje no permitido";
      const r = spawnSync("git", a, { cwd: RAIZ, encoding: "utf8", timeout: RED_MS });
      return r.status === 0 ? true : r.error ? `git push no terminó en ${RED_MS / 1000} s (${motivoDe(r.error)})` : motivoDe(r.stderr || `git salió con ${r.status}`);
    },
    decir: (l) => console.log(l),
  };
}
/** La corrida (gh workflow run con la orden de ordenDirigida, sin tocarla) sobre el árbol de HEAD en la rama remota de trabajo. */
function lanzarCorrida({ repo, rama, head, args, estado = {} }) {
  const local = git("branch", "--show-current").trim();
  return conInstantanea({ io: ioInstantanea(), rama, head, arbolHead: git("rev-parse", `${head}^{tree}`).trim(), local, propia: !!local && local === rama, estado,
    lanzar: (sha) => correrYBuscar({ repo, wf: "ci.yml", rama, args, coincide: (r) => r.head_sha === sha, estado }) });
}

async function correrYBuscar({ repo, wf, rama, args, coincide, estado = {} }) {
  const antes = new Set((api(`repos/${repo}/actions/workflows/${wf}/runs?event=workflow_dispatch&branch=${encodeURIComponent(rama)}&per_page=30`).workflow_runs ?? []).map((r) => r.id));
  estado.antes = antes; // AY: quien aborte sin saber el id de la corrida puede buscar la que apareció después
  gh(...args);
  for (let i = 0; i < 12; i++) {
    await esperar(10_000);
    const rs = (api(`repos/${repo}/actions/workflows/${wf}/runs?event=workflow_dispatch&branch=${encodeURIComponent(rama)}&per_page=30`).workflow_runs ?? []).filter((r) => !antes.has(r.id) && coincide(r));
    if (rs.length) return rs.sort((a, b) => a.id - b.id)[0];
  }
  throw new SinGithub(`lancé ${wf} pero su corrida no apareció en 2 min`);
}

async function esperarCorrida(repo, id, topeMin) {
  const fin = Date.now() + topeMin * 60_000;
  let fallos = 0;
  while (Date.now() < fin) {
    try { const r = api(`repos/${repo}/actions/runs/${id}`); fallos = 0; if (r.status === "completed") return r; }
    catch (e) { if (++fallos >= 4) throw new SinGithub(`la API no responde (${motivoDe(e)})`); }
    await esperar(SONDEO_MS);
  }
  throw new SinGithub(`la corrida ${id} no terminó en ${topeMin} min`);
}

const utiles = (registro, n) => String(registro ?? "").split(/\r?\n/).map((l) => l.replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z ?/, ""))
  .filter((l) => l.trim() && !/^##\[(group|endgroup)\]|^\[36;1m|^Post job cleanup|^Cleaning up orphan|^Temporarily overriding|^\/usr\/bin\/git /.test(l)).slice(-n);

async function cmdDirigida({ mas, sinLocal = false }) {
  const repo = REPO, t = ramaDeTrabajo(), rama = t.remota, head = git("rev-parse", "HEAD").trim();
  { const m = mensajeArbolSucio(estadoSucio()); if (m) { console.log(m); return 1; } }
  decirRamaRemota(t, head);
  try { git("fetch", "-q", "origin", "main"); } catch (e) { throw new SinGithub(`git fetch falló: ${motivoDe(e)}`); }
  const p = await planear({ base: "origin/main", cabeza: "HEAD", mas });
  if (p.d.errores.length) { for (const e of p.d.errores) console.log(`✗ ${e}`); console.log("no se lanzó nada"); return 1; }
  // 4 dic (decisión BE) · La corrida del CI es COMPLETA (ordenCompleta: alcance=todo, sin «solo»); la propuesta solo dice qué corre aquí antes (AV/AY)
  // y qué mirar en la corrida. El push a main del mismo árbol la reusa en vez de repetir los carriles largos.
  const o = ordenCompleta({ rama, repo });
  if (!o) { console.log("FALTA: sin rama de trabajo no hay corrida"); return 1; }
  console.log(`dirigida COMPLETA (decisión BE): toda la punta a punta en ${PARTES_DIRIGIDA} partes, «al revés» entero y los 9 dispositivos · lo tocado: ${p.d.pruebas.map((t) => t.nombre).join(" ") || "(nada del diff nombra una prueba)"}`);
  // AV · Antes de lanzar nada en GitHub, la parte directa de la selección corre aquí (salvo --sin-local, dicho).
  return conLocalYCI({ repo, rama, head, o, local: (ci) => antesDeLanzar({ archivos: p.archivos, base: "origin/main", head, sinLocal, ci }) });
}

/* AY · Las pruebas locales y el CI a la vez: local(ci) corre las locales (y lanza el CI con ci.lanzar() cuando de verdad va a correr algo); en rojo (false)
   ya canceló la corrida y no se espera nada más. En verde (o sin nada que correr aquí) se espera al CI como siempre, y solo ENTONCES se declara éxito. */
export async function conLocalYCI({ repo, rama, head, o, local }) {
  const ci = ciParalelo({ io: ioCI({ repo, rama, head, o }) }), quita = cancelarSiAbortan(ci);
  let ok = false;
  try { ok = await local(ci); } finally { quita(); }
  if (!ok) return 1;
  return lanzarYEsperar({ repo, rama, head, o, ci });
}

/* La dirigida y el repaso se lanzan y se esperan igual: la orden sale SIEMPRE de ordenDirigida (en partes) y aquí no se toca. */
async function lanzarYEsperar({ repo, rama, head, o, ci = null }) {
  // AY: con «ci», la corrida ya salió (a la vez que las pruebas locales, que ya terminaron en verde); si no, se lanza ahora como antes.
  if (!ci?.promesa) console.log(`lanzo: ${comoTexto(o)}`);
  const r0 = await (ci?.promesa ?? lanzarCorrida({ repo, rama, head, args: o }));
  console.log(`corrida ${r0.id}: ${r0.html_url} · espero sondeando cada ${SONDEO_MS / 1000} s`);
  let r = await esperarCorrida(repo, r0.id, 240);
  // 3 dic (punto 5) · Roja (o cancelada por el tope de un trabajo) en el intento 1 SOLO por la infraestructura (decidirReintento): UNA vez
  // rerun-failed-jobs y se espera el intento 2.
  if (r.conclusion === "failure" || r.conclusion === "cancelled") { const r2 = await reintentarRed({ repo, run: r }); if (r2) r = r2; }
  const js = trabajosDe(repo, r.id);
  let inestables = "";
  const tub = js.find((j) => /^la tubería /.test(nombreJ(j)));
  if (tub) { try { inestables = (/inestables de la corrida: (\d+)[^\n]*/.exec(utiles(registroDe(repo, tub.id), 400).join("\n"))?.[0]) ?? ""; } catch { /* sin registro */ } }
  for (const j of js) console.log(`  ${verde(j) ? "verde " : j.conclusion === "skipped" ? "saltado" : "ROJO  "} ${nombreJ(j)}${j.conclusion && !["success", "skipped"].includes(j.conclusion) ? ` (${j.conclusion})` : ""}`);
  if (inestables) console.log(`  ${/: 0 /.test(inestables) ? "" : "INESTABLE · "}${inestables}`);
  console.log(`corrida ${r.id}${Number(r.run_attempt) > 1 ? ` (intento ${r.run_attempt})` : ""}: ${r.conclusion}`);
  for (const j of js.filter((x) => x.conclusion && !["success", "skipped"].includes(x.conclusion)).slice(0, 3)) {
    console.log(`\n── ${nombreJ(j)} · las 30 últimas líneas útiles:`);
    try { for (const l of utiles(registroDe(repo, j.id), 30)) console.log(`  ${l.slice(0, 300)}`); } catch (e) { console.log(`  (no pude leer el registro: ${motivoDe(e)})`); }
  }
  return r.conclusion === "success" ? 0 : 1;
}

/** 3 dic · Dónde va la corrida: la rama remota de trabajo y, si su punta no es HEAD, que irá sobre una instantánea (conInstantanea). */
function decirRamaRemota(t, head) {
  let punta = "";
  try { punta = git("ls-remote", "origin", `refs/heads/${t.remota}`).split(/\s/)[0]; } catch (e) { throw new SinGithub(`git ls-remote falló: ${motivoDe(e)}`); }
  const avance = t.propia && SHA40.test(punta ?? "") && punta !== head && gitOk("merge-base", "--is-ancestor", punta, head);
  console.log(`rama remota de trabajo: ${t.remota} (${t.por})${t.propia ? "" : ` · desde ${t.local || "una HEAD separada"}`} · ${punta === head ? "su punta es HEAD: la corrida va sobre ella" : avance ? `su punta ${punta.slice(0, 12)} es ancestro de HEAD: avance rápido de HEAD y la corrida va sobre HEAD (sin instantánea)` : `su punta es ${punta.slice(0, 12) || "(no existe)"}: la corrida irá sobre una instantánea del árbol de HEAD (y su vuelta), sin forzar`}`);
}

/** 3 dic (punto 5, cambia AG) · El ÚNICO sitio que pide volver a correr: lee el intento 1 (trabajos y registros de los rojos), y solo si
    decidirReintento dice que todos sus rojos cayeron por la infraestructura (con su firma), pide UNA vez rerun-failed-jobs y espera a que el intento 2
    termine. → la corrida en su intento 2, o null (no se pidió: se dice por qué). Guardián subidaConHerramienta. */
async function reintentarRed({ repo, run }) {
  let trabajos1 = [];
  try { trabajos1 = trabajosDeIntento(repo, run.id, 1); } catch (e) { console.log(`  sin reintento de red: no pude leer el intento 1 (${motivoDe(e)})`); return null; }
  const registros = {}, anotaciones = {};
  for (const j of rojosDelIntento(trabajos1)) {
    try { registros[j.id] = registroDe(repo, j.id); } catch { /* sin registro: no se puede demostrar y decidirReintento lo rehúsa */ }
    try { anotaciones[j.id] = anotacionesDe(repo, j.id); } catch { /* sin anotaciones: el tope de tiempo o el runner sin comunicación no se demuestran */ }
  }
  const d = decidirReintento({ run, trabajos: trabajos1, registros, anotaciones, repo });
  if (!d.pedir) { console.log(`  sin reintento de red: ${d.motivo}`); return null; }
  console.log(`REINTENTO DE RED (punto 5): todos los rojos del intento 1 cayeron por la infraestructura · ${lineaDeFirmas(d.firmas)}`);
  console.log(`  pido UNA vez rerun-failed-jobs de la corrida ${run.id} y espero su intento 2 (si sale rojo, es rojo)`);
  try { gh("api", "-X", "POST", `repos/${repo}/actions/runs/${run.id}/rerun-failed-jobs`); } catch (e) { console.log(`FALTA: no pude pedir el reintento de red (${motivoDe(e)}): la corrida queda roja`); return null; }
  const fin = Date.now() + 240 * 60_000;
  let fallos = 0;
  while (Date.now() < fin) {
    await esperar(SONDEO_MS);
    try { const x = api(`repos/${repo}/actions/runs/${run.id}`); fallos = 0; if (Number(x.run_attempt) >= 2 && x.status === "completed") return x; }
    catch (e) { if (++fallos >= 4) throw new SinGithub(`la API no responde (${motivoDe(e)})`); }
  }
  throw new SinGithub(`el intento 2 de la corrida ${run.id} no terminó en 240 min`);
}

const tenerCommit = (sha) => SHA40.test(sha ?? "") && (gitOk("cat-file", "-e", `${sha}^{commit}`) || gitOk("fetch", "-q", "origin", sha));

/** 3 dic · anclaDe con git de verdad: una instantánea se mide desde su origen (mismo árbol); lo demás, desde sí mismo. */
const anclaReal = (sha) => (SHA40.test(sha ?? "") ? anclaDe({ sha, mensaje: (() => { try { return git("log", "-1", "--format=%B", sha); } catch { return ""; } })(), arbolDe: (x) => git("rev-parse", `${x}^{tree}`).trim(), tengo: tenerCommit }) : sha);

/** La API y git de verdad para buscarEvidencia y prepararRepaso (con memoria: la misma corrida, el mismo registro o la misma propuesta no se piden
    dos veces). Lo único que cmdSubir y cmdRepaso les pasan. */
export function ioReal(repo, rama) {
  const memo = new Map(), m = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
  return {
    corrida: (id) => m(`c${id}`, () => api(`repos/${repo}/actions/runs/${id}`)),
    corridas: () => m("todas", () => api(`repos/${repo}/actions/workflows/ci.yml/runs?branch=${encodeURIComponent(rama)}&per_page=100`).workflow_runs ?? []),
    trabajos: (id) => m(`t${id}`, () => trabajosDe(repo, id)),
    trabajosIntento: (id, n) => m(`t${id}/${n}`, () => trabajosDeIntento(repo, id, n)),
    registro: (id) => m(`r${id}`, () => registroDe(repo, id)),
    anotaciones: (id) => m(`n${id}`, () => anotacionesDe(repo, id)),
    tenerCommit: (sha) => tenerCommit(sha),
    arbol: (sha) => git("rev-parse", `${sha}^{tree}`).trim(),
    difNombres: (a, b) => git("diff", "--no-renames", "--name-only", "-z", a, b).split("\0").filter(Boolean),
    esAncestro: (sha) => gitOk("merge-base", "--is-ancestor", anclaReal(sha), "HEAD"),
    planear: (base, mas) => m(`p${base}\0${mas.join(" ")}`, () => planear({ base: anclaReal(base), cabeza: "HEAD", mas })),
    alreves: (sha) => m(`a${sha}`, () => catalogoEn(sha).filter((t) => t.carril === "alreves").map((t) => t.nombre)),
  };
}

async function cmdRepaso({ id, mas, ensayo, sinLocal = false }) {
  const repo = REPO, t = ramaDeTrabajo(), rama = t.remota, head = git("rev-parse", "HEAD").trim();
  const entera = "toca la dirigida entera: node scripts/ci/subir.mjs --dirigida";
  if (!/^\d+$/.test(String(id ?? ""))) { console.log("FALTA: --repaso <id de la corrida roja> (el número de la corrida de la dirigida que salió roja)"); return 1; }
  { const m = mensajeArbolSucio(estadoSucio()); if (m) { console.log(m); return 1; } }
  decirRamaRemota(t, head);
  try { git("fetch", "-q", "origin", "main"); } catch (e) { throw new SinGithub(`git fetch falló: ${motivoDe(e)}`); }
  // R1, el arreglo entre A y HEAD, las corridas no verdes posteriores y la lista: todo en prepararRepaso (probado con un io de mentira en los casos).
  const r = await prepararRepaso({ id, rama, repo, mas, io: ioReal(repo, rama) });
  if (!r.ok) { console.log(`FALTA: ${r.motivo} · ${entera}`); return 1; }
  const { run, a, A, extra, posteriores, pt, lista } = r, nombres = lista.map((t) => t.nombre);
  const v = validarConCorredor(nombres);
  if (!v.ok) { console.log(`FALTA: los nombres del repaso no pasan pruebas/correr.mjs --comprobar: ${v.motivo}`); return 1; }
  const o = ordenDirigida({ rama, nombres, repo });
  if (!o) { console.log("FALTA: el repaso está vacío"); return 1; }
  console.log(`repaso (decisión AU) · R1 = corrida ${a.id}${run.html_url ? ` (${run.html_url})` : ""} · A = ${A.slice(0, 12)} · HEAD = ${head.slice(0, 12)}`);
  console.log(`  rojas de R1: ${a.rojas.join(" ")}${a.inestables.length ? ` · inestables de R1: ${a.inestables.join(" ")}` : ""}${extra.length ? ` · rojas de corridas no verdes posteriores (${posteriores.map((x) => x.id).join(", ")}): ${extra.join(" ")}` : ""}`);
  console.log(`  ${nombres.length} prueba(s) en vez de ${pt.d.pruebas.length} (la dirigida entera de esta cabeza); «al revés» corre entero como siempre:`);
  for (const t of lista) console.log(`  · ${t.nombre} (${t.por.join("; ")})`);
  // AV · Antes de lanzar (también en el ensayo): las rojas de R1 y la parte directa de lo cambiado desde A corren aquí (salvo --sin-local, dicho).
  // Con --ensayo no se lanza nada: solo las pruebas locales (sin «ci»).
  if (ensayo) {
    if (!(await antesDeLanzar({ archivos: r.difAHead, base: A, head, primero: a.rojas, sinLocal }))) return 1;
    console.log(`ensayo: lanzaría ${comoTexto(o)}`); return 0;
  }
  return conLocalYCI({ repo, rama, head, o, local: (ci) => antesDeLanzar({ archivos: r.difAHead, base: A, head, primero: a.rojas, sinLocal, ci }) });
}

/** Lo que la vía rápida de diseño imprime al final de un --subir que empujó: dónde corren las pruebas que no se esperaron. No espera esa corrida. */
function avisoDespues({ repo, head, pruebas, codigo = false }) {
  let url = "";
  try { url = (api(`repos/${repo}/actions/workflows/ci.yml/runs?event=push&branch=main&head_sha=${head}&per_page=5`).workflow_runs ?? [])[0]?.html_url ?? ""; } catch { /* sin API: se dice cómo encontrarla */ }
  const donde = url || `la del commit ${head.slice(0, 12)} en https://github.com/${repo}/actions/workflows/ci.yml?query=branch%3Amain+event%3Apush (o: gh run list --repo ${repo} --workflow ci.yml --branch main --event push --commit ${head})`;
  if (codigo) console.log(`VÍA RÁPIDA DE CÓDIGO (AV): la punta a punta entera y «al revés» corren DESPUÉS, en la corrida de push de main: ${donde}`);
  else console.log(`VÍA RÁPIDA DE DISEÑO (AL): las pruebas de punta a punta y al revés corren DESPUÉS, en la corrida de push de main: ${donde}`);
  console.log(`  pruebas que la dirigida habría propuesto (${codigo ? "ya corrieron aquí; " : ""}mirarlas en esa corrida): ${pruebas.map((t) => t.nombre).join(" ") || "(ninguna: nada del diff nombra una prueba)"} · y «al revés» entero`);
  console.log(`  esta herramienta NO espera esa corrida: lo que cace se arregla en el bloque siguiente y se anota en REVISION (AD, ${codigo ? "AV" : "AL"})`);
}

// Las comprobaciones locales de --subir.
// 24 nov (fundador: «un cambio pequeño tarda 30 min»; decisión AR) · Corren A LA VEZ, no una detrás de otra. Medido: en serie 5,3 min (tipos 10 s +
// build 171 s + guardianes 100 s + textos 36 s); a la vez y sin el build (lo hace el servidor), 58 s. Los guardianes no repiten la comprobación de
// los textos cuando textos va en su propio paso (GUARDIANES_SIN_TEXTOS=1: el guardián alrevesConSuTexto corre textos.cjs entero, ~19 s).
export const PASOS_LOCALES = Object.freeze({
  tipos: ["pnpm", ["exec", "turbo", "run", "typecheck", "--force"]],
  guardianes: [process.execPath, ["guardianes/run.mjs"]],
  textos: [process.execPath, ["pruebas/alreves/textos.cjs"]],
});

/* 26 nov · Qué línea de la salida de un paso se enseña. De los guardianes, la del resumen («✓ guardianes: … — sin fallos (N archivos revisados)») o,
   si fallan, «✗ N fallo(s) de guardianes:» con sus primeros fallos: no la última línea de la salida (un aviso de Node o un ⚠ la tapan). El resto
   de los pasos, la última línea con texto (la salida normal, y si no hay, la de errores). */
export function lineaDeResumen(k, out, err, extra = "") {
  const lineas = (x) => String(x ?? "").split("\n").filter((l) => l.trim());
  const o = lineas(out), e = lineas(err);
  if (k === "guardianes") {
    const bien = [...o].reverse().find((l) => /sin fallos \(\d+ archivos revisados\)/.test(l));
    if (bien) return bien.trim();
    const i = [...o, ...e].findIndex((l) => /^✗ \d+ fallo\(s\) de guardianes:/.test(l.trim()));
    if (i >= 0) { const t = [...o, ...e].slice(i); return [t[0].trim(), ...t.slice(1, 3).map((l) => l.trim())].join(" · "); }
  }
  return [o, e].map((x) => x.slice(-1)[0] ?? "").find(Boolean) ?? extra;
}

/* Un paso local, sin bloquear (para correr varios a la vez). Devuelve la misma línea «CORRIÓ/FALTA» de siempre, con su tiempo. */
function correrPaso(k, env) {
  const [cmd, a] = PASOS_LOCALES[k], t0 = Date.now(), MAX = 256 * 1024;
  return new Promise((listo) => {
    let out = "", err = "", fin = false;
    const termina = (status, extra = "") => {
      if (fin) return; fin = true; clearTimeout(reloj);
      const ult = lineaDeResumen(k, out, err, extra);
      listo(status === 0 ? { ok: true, linea: `CORRIÓ: ${k} en verde (${Math.round((Date.now() - t0) / 1000)} s) · ${ult.slice(0, 200)}` }
        : { ok: false, linea: `FALTA: ${k} en verde (salió con ${status}) · ${ult}` });
    };
    const ch = spawn(cmd, a, { cwd: RAIZ, env, stdio: ["ignore", "pipe", "pipe"] });
    const reloj = setTimeout(() => { ch.kill("SIGTERM"); termina(null, "pasó de 30 min"); }, 30 * 60_000);
    ch.stdout.on("data", (d) => { out = (out + d).slice(-MAX); });
    ch.stderr.on("data", (d) => { err = (err + d).slice(-MAX); });
    ch.on("error", (e) => termina(null, String(e?.message ?? e)));
    ch.on("close", (status) => termina(status));
  });
}
/* Los pasos locales a la vez (ver PASOS_LOCALES). El orden de las líneas es el de la lista, como antes. */
export async function correrLocales(locales, correr = correrPaso) {
  const raros = locales.filter((k) => !PASOS_LOCALES[k]);
  if (raros.length) throw new Error(`pasos locales desconocidos: ${raros.join(", ")}`);
  const conTextos = locales.includes("textos");
  // Sin heredar la variable: los guardianes que corren solos comprueban los textos aunque quien llama la tenga puesta (el guardián subidaConHerramienta
  // corre --casos desde dentro de unos guardianes que sí la tienen).
  const env = (k) => { const e = { ...process.env }; delete e.GUARDIANES_SIN_TEXTOS; if (k === "guardianes" && conTextos) e.GUARDIANES_SIN_TEXTOS = "1"; return e; };
  return Promise.all(locales.map((k) => correr(k, env(k))));
}

/** a. (lo que ya miró quien llama), b. y c. de --subir y la decisión de empujar, con un io inyectable (revisión de 31e2974: el cableado se prueba
    con un io de mentira, como buscarEvidencia con ioReal). Cada paso dice su línea; toda FALTA (y una prueba de lo tocado que NO CORRIÓ) cuenta.
    → { falta, empujar, p, rapida, deCodigo, main }: empujar solo sin ninguna FALTA y fuera del ensayo. */
export async function decidirSubida({ io, ensayo = false, sinViaRapida = false, viaRapidaCodigo = VIA_RAPIDA_CODIGO }) {
  let falta = 0, verdesAqui = false;
  const linea = (x) => { io.decir(x.linea ?? x); if (x.ok === false) falta++; };
  const base = io.base();
  // 9 dic · El FALTA de «despliegue entre origin/pruebas y origin/main» con HEAD sobre origin/main se decide en c. (imagenesDeEvidencia): hasta
  // entonces no bloquea a. (para que tipos, guardianes y textos corran) y, si en c. no queda demostrado, cuenta como FALTA.
  const pend = base.filter((x) => x?.ok === false && x.pendienteDeImagenes === true);
  const baseOk = base.every((x) => x.ok || pend.includes(x));
  for (const x of base) { if (pend.includes(x)) io.decir(`PENDIENTE (se decide con la evidencia del CI, c.): ${String(x.linea).replace(/^FALTA: /, "")}`); else linea(x); }
  let halladaEv = null;
  // AV · El estado de main ANTES de decidir: con main en rojo (o sin saberlo) el código no sale por la vía rápida; diseño sí, avisando.
  const main = await io.main();
  const p = await io.planear({ sinViaRapida, main });
  const rapida = p.ex.corrida === "despues", deCodigo = p.ex.pruebasAqui === true;
  io.decir(`clases: ${p.c.clases.join(", ") || "(código de producto)"}${p.c.soloDocumentos ? " · SOLO documentos" : ""} · dirigida propuesta: ${p.d.pruebas.map((t) => t.nombre).join(" ") || "(vacía)"}${p.d.alrevesEntero ? " + al revés entero" : ""}`);
  if (p.sinMain) io.decir(avisoSinMain(p.sinMain));
  if (main?.estado !== "verde") io.decir(`AVISO: ${main?.estado === "rojo" ? main.motivo : `no sé si main está en verde (${main?.motivo ?? "sin mirar"})`}: lo de main va primero (AV)${rapida && !deCodigo ? "; la vía rápida de diseño sigue (AN)" : ""}`);
  if (!p.c.soloDocumentos) io.decir(deCodigo ? `VÍA RÁPIDA DE CÓDIGO (AV): tipos, guardianes y textos y las pruebas de lo tocado aquí (${p.local.n}, ~${Math.ceil(p.local.seg / 60)} min: ${p.local.lista.map((t) => t.nombre).join(" ")}); la punta a punta entera y «al revés» corren DESPUÉS, en la corrida del push a main`
    : rapida ? "VÍA RÁPIDA DE DISEÑO (AL): tipos, guardianes y textos aquí (sin build: la imagen la construye el servidor); la punta a punta y «al revés» corren DESPUÉS, en la corrida del push a main"
    : `camino normal${p.c.diseno && sinViaRapida ? " (--sin-via-rapida)" : ` (vía rápida de diseño: no · ${p.c.noDiseno}; de código: no · ${p.ex.noRapida || p.c.noCodigo || "sin motivo"})`}`);
  for (const e of p.d.errores) linea({ ok: false, linea: `FALTA: ${e}` });
  // Cinturón (AV apagada): una propuesta que pida la vía rápida de código con ella apagada no sube.
  if (deCodigo && viaRapidaCodigo !== true) linea({ ok: false, linea: `FALTA: ${APAGADA_CODIGO} (la propuesta pedía la vía rápida de código)` });
  // b. (29 nov: antes, el disco; sin él ni tipos ni guardianes ni textos arrancan)
  const disco = baseOk && io.disco ? io.disco({ conCopia: deCodigo && (p.d.pruebas ?? []).some((t) => t.carril === "alreves"), conSalida: deCodigo }) : null;
  if (disco) linea({ ok: disco.ok, linea: disco.linea });
  if (disco && !disco.ok) linea({ ok: false, linea: `NO CORRIÓ: ${p.ex.locales.join(", ")}${deCodigo ? " y las pruebas de lo tocado" : ""} (antes falta disco)` });
  else if (baseOk) {
    const t0 = Date.now();
    for (const x of await io.locales(p.ex.locales)) linea(x);
    io.decir(`  (comprobaciones locales a la vez: ${Math.round((Date.now() - t0) / 1000)} s en total)`);
    if (!io.limpio()) linea({ ok: false, linea: "FALTA: las comprobaciones dejaron el árbol cambiado" });
    // AV · Las pruebas de lo tocado, aquí, DESPUÉS de tipos, guardianes y textos (las al revés cambian archivos: nunca a la vez que los guardianes).
    if (deCodigo) {
      if (falta) linea({ ok: false, linea: "NO CORRIÓ: las pruebas de lo tocado (antes falta lo de arriba)" });
      else {
        const antes = falta;
        const bien = await pruebasAqui({ pruebas: p.d.pruebas, cabeza: p.head, archivos: p.archivos, decir: linea, io: io.pruebas });
        if (!bien && falta === antes) linea({ ok: false, linea: "FALTA: las pruebas de lo tocado no salieron bien" });
        if (!io.limpio()) linea({ ok: false, linea: "FALTA: las pruebas de lo tocado dejaron el árbol cambiado" });
        verdesAqui = bien === true && falta === antes;
      }
    }
  } else linea({ ok: false, linea: `NO CORRIÓ: ${p.ex.locales.join(", ")}${deCodigo ? " y las pruebas de lo tocado" : ""} (antes falta a.)` });
  // c.
  if (p.ex.corrida === "ninguna") io.decir("CORRIÓ: evidencia del CI no exigida (solo documentos de trabajo)");
  // Revisión de 6eb4c17 · «corrieron aquí» solo si corrieron EN VERDE (antes salía también tras su FALTA o su NO CORRIÓ).
  else if (rapida && deCodigo) io.decir(verdesAqui ? "NO SE EXIGE: evidencia del CI antes de subir (vía rápida de código, AV): las pruebas de lo tocado corrieron aquí en verde; la punta a punta entera y «al revés» corren después, en la corrida del push a main"
    : "NO SE EXIGE la evidencia del CI solo con las pruebas de lo tocado en verde aquí, y NO lo están (su FALTA o su NO CORRIÓ, arriba): no se sube");
  else if (rapida) io.decir("NO SE EXIGE: evidencia del CI antes de subir (vía rápida de diseño, AL): la punta a punta y «al revés» corren después, en la corrida del push a main");
  else {
    // La corrida verde que cubra la propuesta o, en el camino de la dirigida, la cadena R1 roja + R2 repaso (decisión AU): todo en buscarEvidencia
    // (io.evidencia, con la API y git de verdad de ioReal en --subir); los casos la prueban con un io de mentira.
    const { hallada, cadena, motivos, motivosCadena, firmas = null } = await io.evidencia(p);
    halladaEv = hallada ?? null;
    // 3 dic (punto 5) · Una corrida verde en su intento 2 tras un reintento de red: se dice, con la firma que lo demostró en el intento 1.
    linea(hallada ? { ok: true, linea: `CORRIÓ: evidencia del CI · corrida ${hallada.id} (${hallada.event}, ${hallada.head_sha.slice(0, 12)}) en verde${firmas?.length ? ` en su intento 2, tras el reintento de red (punto 5): el intento 1 cayó solo por la infraestructura · ${lineaDeFirmas(firmas)}` : ""}, de este árbol${hallada.head_sha === p.head ? "" : " salvo documentos de trabajo"}` }
      : cadena ? { ok: true, linea: `CORRIÓ: evidencia del CI encadenada (decisión AU) · R1 = dirigida ${cadena.r1.id} roja (${cadena.r1.head_sha.slice(0, 12)}; rojas: ${cadena.v.rojas.join(" ")}) + R2 = repaso ${cadena.r2.id} en verde, de este árbol${cadena.r2.head_sha === p.head ? "" : " salvo documentos de trabajo"}` }
      : { ok: false, linea: `FALTA: evidencia del CI para este árbol (${p.ex.corrida === "completa" ? "corrida COMPLETA" : "la dirigida COMPLETA (--dirigida, decisión BE), o una dirigida roja + su repaso en verde"} en ${io.rama}) · ${motivos.slice(0, 3).join(" · ") || "ninguna corrida en verde en la rama"}` });
    // Los motivos de la cadena, aparte: detrás de los de las corridas verdes no se veían.
    if (!hallada && !cadena) for (const m of motivosCadena.slice(0, 4)) io.decir(`  cadena ${m}`);
  }
  // 9 dic · El despliegue pendiente entre origin/pruebas y origin/main: vale solo si la evidencia es una corrida completa de ESTE MISMO árbol con
  // «verificación · imágenes» en verde en su intento 1 (o por un reuso de verdad, imagenesValen). Sin eso (vía rápida, cadena, otro error) = FALTA.
  for (const x of pend) {
    let v = { ok: false, motivo: "no hay una corrida completa de la evidencia del CI (c.) para este árbol" };
    if (halladaEv && typeof io.imagenesDeEvidencia === "function") { try { v = (await io.imagenesDeEvidencia(halladaEv)) ?? v; } catch (e) { v = { ok: false, motivo: `no pude leer sus imágenes (${String(e?.message ?? e).split("\n")[0].slice(0, 160)})` }; } }
    linea(v?.ok === true ? { ok: true, linea: `CORRIÓ: ${x.que}; HEAD desciende de origin/main y la evidencia del CI de este mismo árbol (corrida ${halladaEv.id}) trae ${v.detalle}: empujar main y pruebas juntos lleva un árbol con sus imágenes verificadas` }
      : { ok: false, linea: `${x.linea} · (tampoco vale la evidencia de este árbol: ${v?.motivo ?? "sin motivo"})` });
  }
  return { falta, empujar: !(falta || ensayo), p, rapida, deCodigo, main };
}

/** Lo que hay entre origin/pruebas y origin/main (tras el fetch) que es de clase «despliegue» (para comprobarBase y clasesDelEmpuje). */
function entreMainYPruebas(head) {
  const main = git("rev-parse", "origin/main").trim(), pruebas = git("rev-parse", "origin/pruebas").trim();
  const despliegue = main === pruebas ? [] : git("diff", "--name-only", pruebas, main).split("\n").map((f) => f.trim()).filter((f) => f && clases([f]).clases.includes("despliegue"));
  return { main, pruebas, despliegue, headEsMain: head === main };
}

async function cmdSubir({ ensayo, sinViaRapida = false }) {
  const repo = REPO, t = ramaDeTrabajo(), rama = t.remota;
  // a.
  try { git("fetch", "-q", "origin", "main", "pruebas"); } catch (e) { throw new SinGithub(`git fetch falló: ${motivoDe(e)}`); }
  const head = git("rev-parse", "HEAD").trim(), arbolHead = git("rev-parse", "HEAD^{tree}").trim(), entre = entreMainYPruebas(head);
  console.log(`subir ${head.slice(0, 12)} (árbol ${arbolHead.slice(0, 12)}) desde ${t.propia ? rama : `${t.local || "una HEAD separada"} (la evidencia, de la rama remota de trabajo ${rama})`}${ensayo ? " · ENSAYO: no se empuja nada" : ""}`);
  // a., b. y c. con lo de verdad: git, la API (main y la evidencia con ioReal), las comprobaciones locales y las pruebas de lo tocado.
  const d = await decidirSubida({ ensayo, sinViaRapida, io: {
    rama,
    decir: (l) => console.log(l),
    base: () => comprobarBase({ limpio: !git("status", "--porcelain").trim(), sucios: estadoSucio(), mainEsAncestro: gitOk("merge-base", "--is-ancestor", "origin/main", "HEAD"), pruebasEsAncestro: gitOk("merge-base", "--is-ancestor", "origin/pruebas", "HEAD"), entre,
      sueltas: instantaneasSueltas(git("log", "--format=%H%x00%B%x01", "origin/main..HEAD").split("\x01").map((x) => x.replace(/^\n/, "")).filter(Boolean).map((x) => { const [sha, mensaje = ""] = x.split("\0"); return { sha, mensaje }; })) }),
    main: () => leerMain(repo),
    planear: (o) => planear({ base: "origin/main", cabeza: "HEAD", mas: [], sinViaRapida: o.sinViaRapida, main: o.main }),
    locales: (ls) => correrLocales(ls),
    limpio: () => !git("status", "--porcelain").trim(),
    disco: (o) => comprobarDisco(o),
    pruebas: ioPruebas(),
    evidencia: (p) => buscarEvidencia({ p, rama, repo, arbolHead, io: ioReal(repo, rama) }),
    imagenesDeEvidencia: (r) => imagenesDeEvidencia({ run: r, trabajos1: trabajosDeIntento(repo, r.id, 1), arbolDeRun: arbolGit(r.head_sha), arbolHead, io: { trabajos1: (id) => trabajosDeIntento(repo, id, 1), corrida: (id) => api(`repos/${repo}/actions/runs/${id}`), arbolDe: (sha) => arbolGit(sha) } }),
  } });
  const { falta, p, rapida, deCodigo } = d;
  const remotaRama = (() => { try { return git("ls-remote", "origin", `refs/heads/${rama}`).split(/\s/)[0]; } catch { return ""; } })();
  const plan = planDeEmpuje({ clases: clasesDelEmpuje(p.c.clases, entre), rama, remotaRama, head, propia: t.propia, remotaEsAncestro: SHA40.test(remotaRama) && gitOk("merge-base", "--is-ancestor", remotaRama, "HEAD") });
  if (!d.empujar) {
    console.log(`${falta ? `no se sube: ${falta} cosa(s) FALTA` : "ensayo: todo está"} · empujaría, en este orden:`);
    for (const s of plan) console.log(`  · ${s.tipo === "push" ? "git " + s.args.join(" ") : s.tipo === "esperar-imagenes" ? "esperar «verificación · imágenes» en verde en la corrida de ese push a main" : s.tipo === "nota" ? s.linea : "git ls-remote: main y pruebas en " + head.slice(0, 12)}`);
    if (rapida) console.log(`  · y al final diría dónde corren DESPUÉS la punta a punta y «al revés» (vía rápida de ${deCodigo ? "código, AV" : "diseño, AL"}), sin esperarlas`);
    console.log(`  · y al final: ${ordenVigilar(head)}`);
    return falta ? 1 : 0;
  }
  // d.
  for (const s of plan) {
    if (s.tipo === "push") {
      const r = spawnSync("git", s.args, { cwd: RAIZ, encoding: "utf8" });
      if (r.status !== 0) { console.log(`FALTA: git ${s.args.join(" ")} falló: ${(r.stderr || "").trim().split("\n").slice(-2).join(" · ")}`); return 1; }
      console.log(`CORRIÓ: git ${s.args.join(" ")}`);
    } else if (s.tipo === "nota") console.log(s.linea);
    else if (s.tipo === "esperar-imagenes") {
      let run = null;
      for (let i = 0; i < 24 && !run; i++) { await esperar(SONDEO_MS); run = (api(`repos/${repo}/actions/workflows/ci.yml/runs?event=push&branch=main&head_sha=${head}&per_page=5`).workflow_runs ?? [])[0] ?? null; }
      if (!run) { console.log("FALTA: no apareció la corrida del push a main (main quedó empujado; pruebas NO)"); return 1; }
      let img = null;
      for (const fin = Date.now() + 40 * 60_000; Date.now() < fin;) {
        img = trabajosDe(repo, run.id).find((j) => /^verificación · imágenes /.test(nombreJ(j)));
        if (img?.status === "completed") break;
        await esperar(SONDEO_MS);
      }
      // 9 dic · Decisión BF · Saltada vale solo por un reuso de verdad del mismo árbol cuya corrida la pasó en verde (imagenesValen).
      let trabajosRun = [];
      try { trabajosRun = trabajosDe(repo, run.id); } catch { trabajosRun = []; }
      const iv = imagenesValen({ run, img, trabajos: trabajosRun, arbolHead, io: { trabajos1: (id) => trabajosDeIntento(repo, id, 1), corrida: (id) => api(`repos/${repo}/actions/runs/${id}`), arbolDe: (sha) => arbolGit(sha) } });
      console.log(iv.linea);
      if (!iv.ok) { console.log(ordenVigilar(head)); return 1; }
    } else {
      const ls = git("ls-remote", "origin", "refs/heads/main", "refs/heads/pruebas");
      const en = Object.fromEntries(ls.trim().split("\n").map((l) => l.split(/\s+/)).map(([s, ref]) => [ref, s]));
      const ok = en["refs/heads/main"] === head && en["refs/heads/pruebas"] === head;
      console.log(ok ? `CORRIÓ: git ls-remote: main y pruebas en ${head.slice(0, 12)}` : `FALTA: git ls-remote: main en ${String(en["refs/heads/main"]).slice(0, 12)}, pruebas en ${String(en["refs/heads/pruebas"]).slice(0, 12)}`);
      if (!ok) return 1;
    }
  }
  // e.
  const fin = Date.now() + 12 * 60_000;
  let ult = null;
  while (Date.now() < fin) {
    ult = estadoDelSandbox(saludDelSandbox(), head);
    if (ult.sirve) break;
    console.log(`  el sandbox sirve ${ult.servido || "(nada)"}${ult.servido && !ult.ok ? " con la salud mal" : ""} todavía · otra mirada en ${SONDEO_MS / 1000} s`);
    await esperar(SONDEO_MS);
  }
  if (!ult?.sirve) {
    console.log(`FALTA: en 12 min el sandbox no sirve ${head.slice(0, 12)} (sirve ${ult?.servido || "(nada)"}); no se deshace nada`);
    if (rapida) avisoDespues({ repo, head, pruebas: p.d.pruebas, codigo: deCodigo });
    console.log(ordenVigilar(head));
    return 1;
  }
  console.log(`CORRIÓ: el sandbox sirve ${head.slice(0, 12)} (salud bien, ${ult.migraciones ?? "?"} migraciones)`);
  if (rapida) avisoDespues({ repo, head, pruebas: p.d.pruebas, codigo: deCodigo });
  // 24 nov (main estuvo 4 h en rojo sin que nadie lo viera) · La orden exacta para vigilar la corrida de main de lo que se subió. No se espera aquí.
  console.log(ordenVigilar(head));
  return 0;
}

/* ── --local: las pruebas de lo tocado, aquí, sin subir ni lanzar nada (AV) ─────────────────────────────────────────────────────────────────── */
async function cmdLocal({ mas, base = "origin/main" }) {
  { const m = mensajeArbolSucio(estadoSucio()); if (m) { console.log(`${m}\n  (las pruebas de lo tocado corren sobre HEAD: haz commit primero)`); return 1; } }
  const p = await planear({ base, cabeza: "HEAD", mas });
  if (p.d.errores.length) { for (const e of p.d.errores) console.log(`✗ ${e}`); return 1; }
  console.log(`pruebas de lo tocado (la selección de la dirigida desde ${base}): ${p.local.n}, ~${Math.ceil(p.local.seg / 60)} min · ${p.local.lista.map((t) => `${t.nombre} (~${t.s} s)`).join(" ") || "(ninguna)"}`);
  if (!p.local.n) { console.log("NO HAY: ninguna prueba nombra lo tocado (la vía rápida de código pediría el camino normal)"); return 0; }
  // 29 nov · Lo que no cabe en el tope no se arranca aquí: queda solo para el CI y se dice (con la duración LOCAL medida, si la hay).
  const rec = recortarLocal(p.d.pruebas, duracionesParaLocal(p.head));
  decirSoloCI((l) => console.log(l), rec.soloCI);
  if (!rec.correr.length) { console.log("NO HAY: ninguna cabe en el tope local: todo queda para el CI"); return 0; }
  const lo = estimarLocal(rec.correr, duracionesParaLocal(p.head), TOPE_LOCAL, p.archivos);
  if (!lo.ok) { console.log(`FALTA: ${lo.motivo}`); return 1; }
  console.log(`  corren aquí ${rec.correr.length} de ${p.local.n}, ~${Math.ceil(rec.seg / 60)} min`);
  const dk = comprobarDisco({ conCopia: rec.correr.some((t) => t.carril === "alreves") });
  console.log(dk.linea);
  if (!dk.ok) { console.log("no corrí ninguna prueba (sin disco)"); return 1; }
  const ok = await pruebasAqui({ pruebas: rec.correr, cabeza: p.head, archivos: p.archivos });
  if (git("status", "--porcelain").trim()) { console.log("FALTA: las pruebas de lo tocado dejaron el árbol cambiado"); return 1; }
  return ok ? 0 : 1;
}

/* ── --vigilar [<sha>]: la corrida de main de lo que se subió (24 nov: main estuvo 4 h en rojo sin que nadie lo viera) ──────────────────────── */
/** La orden que --subir imprime al final (no la espera). */
export const ordenVigilar = (sha) => `vigila la corrida de main: node scripts/ci/subir.mjs --vigilar ${sha}`;
/** De las corridas que da la API, la de ci.yml de un push a main de este repo para ese commit (la más nueva, si hubiera varias). */
export function elegirCorridaDeMain(corridas, sha, repo = REPO) {
  return (Array.isArray(corridas) ? corridas : []).filter((r) => r && r.path === ".github/workflows/ci.yml" && r.event === "push" && r.head_branch === "main" && r.head_sha === sha && r.repository?.full_name === repo)
    .sort((a, b) => Number(b.id) - Number(a.id))[0] ?? null;
}
/** Lo que dice un trabajo rojo: sus líneas ✗ y FALLÓ (sin el guion que GitHub enseña); si no hay, sus últimas líneas útiles. */
export function fallosDelRegistro(texto, n = 30) {
  // El guion del paso que GitHub enseña en cian (\x1b[36;1m…) no cuenta: se quita antes; los demás colores se borran.
  const ls = lineasDe(texto).filter((l) => l.trim() && !/^\x1b?\[36;1m|^##\[(group|endgroup)\]/.test(l)).map((l) => l.replace(/\x1b?\[[0-9;]*m/g, ""));
  const f = [...new Set(ls.filter((l) => /✗|FALLÓ|##\[error\]/.test(l)).map((l) => l.trim()))];
  return (f.length ? f : ls.map((l) => l.trim())).slice(-n);
}
/** Verde o rojo de la corrida de main (sale 0 solo en verde). */
export function veredictoDeMain(run, trabajos = []) {
  if (!run || run.status !== "completed") return { ok: false, linea: `la corrida de main no terminó (${run?.status ?? "sin corrida"})` };
  const rojos = trabajos.filter((j) => j?.conclusion && !["success", "skipped"].includes(j.conclusion));
  const de = `la corrida ${run.id} de main (${String(run.head_sha).slice(0, 12)}, intento ${run.run_attempt ?? "?"})`;
  // Revisión de 31e2974 · Solo el primer intento cuenta (AG): un verde al volverla a correr no es verde.
  if (run.conclusion === "success" && Number(run.run_attempt) === 1) return { ok: true, linea: `VERDE: ${de} terminó en verde`, rojos };
  if (run.conclusion === "success") return { ok: false, linea: `NO VALE: ${de} terminó en verde, pero no en su primer intento: solo vale el primero (AG)`, rojos };
  return { ok: false, linea: `ROJO: ${de} terminó ${run.conclusion}${rojos.length ? `; trabajos rojos: ${rojos.map((j) => nombreJ(j)).join(" · ")}` : ""}`, rojos };
}
/** Un push de solo documentos de trabajo no corre los carriles largos (punta a punta, al revés, dispositivos): su verde no dice nada de ellos. */
export function avisoSoloDocumentos(trabajos = []) {
  const largos = (trabajos ?? []).filter((j) => /^(punta a punta|dispositivo) /.test(nombreJ(j)));
  if (largos.some((j) => j?.conclusion && j.conclusion !== "skipped")) return "";
  // 4 dic (decisión BE) · Un push que reusó una corrida completa del mismo árbol (el paso «reuso: corrida N · árbol T» de su trabajo «alcance»).
  const ru = reusoDe(trabajos);
  if (ru) return `AVISO: en esta corrida no corrieron los carriles largos: reusa la corrida ${ru.corrida} (mismo árbol ${ru.arbol.slice(0, 12)}), que los corrió enteros y en verde en su primer intento (decisión BE; scripts/ci/reuso.mjs)`;
  return "AVISO: en esta corrida no corrieron los carriles largos (punta a punta, al revés, dispositivos): ¿un push de solo documentos de trabajo? Su verde no dice nada de ellos; lo de main lo dice la corrida de main del último cambio de código";
}
/** 9 dic · Decisión BF · ¿«verificación · imágenes» de la corrida del push a main vale para empujar pruebas? En verde, sí. Saltada, SOLO si esa corrida
    reusó otra de verdad (el paso «reuso: corrida N · árbol T» de su trabajo «alcance», el mismo que lee «verificar») con T = el árbol de HEAD, y la
    reusada tuvo «verificación · imágenes» en verde en su primer intento y su commit tiene, según git, ese mismo árbol (la corrida 48238231575 de main
    reusó 48234728031 y --subir se paró con «FALTA … completed/skipped»). Lo demás (saltada sin reuso, otro árbol, la reusada sin imágenes en verde, un
    error leyendo) = FALTA. io: { trabajos1(id) → trabajos del intento 1 de la corrida reusada, corrida(id) → la corrida (la API), arbolDe(sha) → el
    árbol según git }. Puro salvo io (los casos lo prueban). */
export function imagenesValen({ run, img, trabajos, arbolHead, io }) {
  const IMG = /^verificación · imágenes /, de = `la corrida ${run?.id}`;
  const falta = (por) => ({ ok: false, linea: `FALTA: «verificación · imágenes» de ${de} terminó ${img?.status}/${img?.conclusion}${por ? ` (${por})` : ""} (main quedó empujado; pruebas NO)` });
  if (verde(img)) return { ok: true, linea: `CORRIÓ: «verificación · imágenes» en verde en ${de}` };
  if (img?.status !== "completed" || img?.conclusion !== "skipped") return falta("");
  try {
    if (!SHA40.test(arbolHead ?? "")) return falta("sin el árbol de HEAD");
    const ru = reusoDe(trabajos);
    if (!ru) return falta("saltada sin reuso");
    if (ru.arbol !== arbolHead) return falta(`reusa la corrida ${ru.corrida}, pero de otro árbol (${ru.arbol.slice(0, 12)}; HEAD ${arbolHead.slice(0, 12)})`);
    const r = io.corrida(ru.corrida);
    if (String(r?.id) !== ru.corrida || !SHA40.test(r?.head_sha ?? "")) return falta(`no pude leer la corrida reusada ${ru.corrida}`);
    const arbolR = io.arbolDe(r.head_sha);
    if (arbolR !== arbolHead) return falta(`la corrida reusada ${ru.corrida} es de otro árbol según git (${String(arbolR).slice(0, 12)})`);
    const imgR = (io.trabajos1(ru.corrida) ?? []).filter((j) => IMG.test(nombreJ(j)));
    if (imgR.length !== 1 || !verde(imgR[0])) return falta(`en la corrida reusada ${ru.corrida} «verificación · imágenes» no terminó en verde (${imgR.map((j) => `${j?.status}/${j?.conclusion}`).join(", ") || "no está"})`);
    return { ok: true, linea: `CORRIÓ: «verificación · imágenes» en verde por reuso de la corrida ${ru.corrida} (mismo árbol ${arbolHead})` };
  } catch (e) {
    return falta(`no pude leer el reuso: ${String(e?.message ?? e).split("\n")[0].slice(0, 160)}`);
  }
}
/** 9 dic · ¿La corrida de la evidencia (c.) demuestra «verificación · imágenes» de ESTE MISMO árbol? Su árbol según git = el de HEAD (sin la
    holgura de documentos de la evidencia), una sola «verificación · imágenes» en los trabajos de su intento 1, y imagenesValen la da por buena (en
    verde, o saltada por un reuso de verdad del mismo árbol). → { ok: true, detalle } o { ok: false, motivo }. Cualquier error = no. */
export function imagenesDeEvidencia({ run, trabajos1, arbolDeRun, arbolHead, io }) {
  try {
    if (!SHA40.test(arbolHead ?? "") || arbolDeRun !== arbolHead) return { ok: false, motivo: `la corrida ${run?.id} no es de este mismo árbol según git (${String(arbolDeRun).slice(0, 12)})` };
    const imgs = (Array.isArray(trabajos1) ? trabajos1 : []).filter((j) => /^verificación · imágenes /.test(nombreJ(j)));
    if (imgs.length !== 1) return { ok: false, motivo: `la corrida ${run?.id} tiene ${imgs.length} «verificación · imágenes» en su intento 1` };
    const iv = imagenesValen({ run, img: imgs[0], trabajos: trabajos1, arbolHead, io });
    return iv.ok ? { ok: true, detalle: iv.linea.replace(/^CORRIÓ: /, "") + " (intento 1)" } : { ok: false, motivo: iv.linea.replace(/^FALTA: /, "").replace(/ \(main quedó empujado; pruebas NO\)$/, "") };
  } catch (e) {
    return { ok: false, motivo: `no pude leer sus imágenes (${String(e?.message ?? e).split("\n")[0].slice(0, 160)})` };
  }
}
/** 3 dic · Por qué una corrida cancelada es roja: un trabajo en failure o timed_out, sin contar «la tubería» ni «cortar al primer rojo»; o la
    constancia que dejaría ese trabajo antes de cancelar (su paso «La constancia del corte…» en success: el que pasó su tope queda «cancelled»). El
    corte al primer rojo en ci.yml quedó aparcado (hoy no hay ese trabajo); la regla queda por si vuelve. Vacío = la canceló otra cosa (en main, un
    push más nuevo que reemplazó a la que esperaba): --vigilar busca la que la reemplazó. */
export function cortadaAlPrimerRojo(trabajos) {
  const js = Array.isArray(trabajos) ? trabajos : [];
  const rojos = js.filter((j) => !/^(la tubería|cortar al primer rojo)/.test(nombreJ(j)) && ["failure", "timed_out"].includes(j?.conclusion));
  if (rojos.length) return rojos.map((j) => `«${nombreJ(j)}» ${j.conclusion}`);
  const constancia = js.some((j) => /^cortar al primer rojo/.test(nombreJ(j)) && (Array.isArray(j?.steps) ? j.steps : []).some((p) => /^La constancia del corte/.test(String(p?.name ?? "")) && p?.conclusion === "success"));
  return constancia ? ["el vigía dejó su constancia del corte: un trabajo terminó cancelado por su tope de tiempo con la corrida viva; cuál, en «la tubería»"] : [];
}
/** La corrida que reemplazó a una cancelada (la concurrencia de ci.yml cancela la de main cuando llega otro push) y que cubre el commit: la siguiente
    corrida de ci.yml de un push a main, más nueva, cuyo commit desciende del vigilado. esAncestro(a, b): ¿a es ancestro de b? */
export function reemplazoDe(corridas, cancelada, sha, esAncestro, repo = REPO) {
  return (Array.isArray(corridas) ? corridas : []).filter((r) => r && r.path === ".github/workflows/ci.yml" && r.event === "push" && r.head_branch === "main" && r.repository?.full_name === repo && Number(r.id) > Number(cancelada.id))
    .sort((a, b) => Number(a.id) - Number(b.id)).find((r) => { try { return r.head_sha === sha || esAncestro(sha, r.head_sha) === true; } catch { return false; } }) ?? null;
}

/** --vigilar con un io inyectable (los casos le dan uno de mentira): la corrida del push a main de ESE commit; se espera a que TERMINE (sondeo propio);
    si se canceló con un trabajo rojo (cortadaAlPrimerRojo), se dice «CANCELADA con un trabajo rojo…» y es roja; si la canceló un push más nuevo, se dice
    «reemplazada por X» y se vigila la que cubre el commit; se dice el intento; se avisa si no corrieron los
    carriles largos. → { ok } (ok solo en verde, en el primer intento). io: { corridasDe(sha), corridasMain(), corrida(id), trabajos(id), registro(id),
    esAncestro(a, b), esperar(), decir(l) }. */
export async function vigilar({ sha, io, repo = REPO, vueltas = { aparecer: 48, terminar: 600, reemplazo: 24, reemplazos: 5 } }) {
  io.decir(`vigilo la corrida de ci.yml del push a main de ${sha.slice(0, 12)} · sondeo cada ${SONDEO_MS / 1000} s`);
  let run = null;
  for (let i = 0; i < vueltas.aparecer && !run; i++) {
    run = elegirCorridaDeMain(await io.corridasDe(sha), sha, repo);
    if (!run) await io.esperar();
  }
  if (!run) { io.decir(`FALTA: no apareció ninguna corrida de ci.yml del push a main de ${sha.slice(0, 12)} (¿se empujó a main?)`); return { ok: false }; }
  for (let n = 0; ; n++) {
    io.decir(`corrida ${run.id} (intento ${run.run_attempt ?? "?"}, commit ${String(run.head_sha).slice(0, 12)}): ${run.html_url ?? ""}`);
    let fin = null, fallos = 0;
    for (let i = 0; i < vueltas.terminar && !fin; i++) {
      let r = null;
      try { r = await io.corrida(run.id); fallos = 0; } catch (e) { if (++fallos >= 4) throw new SinGithub(`la API no responde (${motivoDe(e)})`); }
      if (r?.status === "completed") fin = r;
      else await io.esperar();
    }
    if (!fin) { io.decir(`FALTA: la corrida ${run.id} no terminó mientras la vigilaba: vuelve a vigilarla`); return { ok: false }; }
    run = fin;
    if (run.conclusion !== "cancelled" || n >= vueltas.reemplazos) break;
    // 3 dic · Cancelada con un trabajo rojo: es roja, no hay reemplazo que buscar (otra corrida en verde no borra este rojo, AG). Un fallo de la API
    // al leer sus trabajos se reintenta una vez; sin poder leerlos no sé si tenía un trabajo rojo: cualquier duda = roja.
    let jc;
    try { jc = await io.trabajos(run.id); } catch { await io.esperar(); try { jc = await io.trabajos(run.id); } catch (e) { io.decir(`la corrida ${run.id} se canceló y no pude leer sus trabajos (dos veces: ${motivoDe(e)}): no sé si tenía un trabajo rojo; cualquier duda = roja, no busco reemplazo`); break; } }
    const corte = cortadaAlPrimerRojo(jc);
    if (corte.length) { io.decir(`CANCELADA con un trabajo rojo: la corrida ${run.id} se canceló con un trabajo rojo (${corte.join(" · ")}): es roja, no busco reemplazo`); break; }
    let sig = null;
    for (let i = 0; i < vueltas.reemplazo && !sig; i++) {
      sig = reemplazoDe(await io.corridasMain(), run, sha, io.esAncestro, repo);
      if (!sig) await io.esperar();
    }
    if (!sig) { io.decir(`la corrida ${run.id} se canceló y no encuentro la que la reemplazó cubriendo ${sha.slice(0, 12)}`); break; }
    io.decir(`la corrida ${run.id} se canceló: reemplazada por ${sig.id} (commit ${String(sig.head_sha).slice(0, 12)}, que incluye ${sha.slice(0, 12)}); vigilo esa`);
    run = sig;
  }
  const js = await io.trabajos(run.id);
  for (const j of js) io.decir(`  ${verde(j) ? "verde " : j.conclusion === "skipped" ? "saltado" : "ROJO  "} ${nombreJ(j)}${j.conclusion && !["success", "skipped"].includes(j.conclusion) ? ` (${j.conclusion})` : ""}`);
  const v = veredictoDeMain(run, js);
  io.decir(v.linea);
  const aviso = avisoSoloDocumentos(js);
  if (aviso) io.decir(aviso);
  for (const j of v.rojos ?? []) {
    io.decir(`\n── ${nombreJ(j)} · lo que falló:`);
    try { for (const l of fallosDelRegistro(await io.registro(j.id))) io.decir(`  ${l.slice(0, 300)}`); } catch (e) { io.decir(`  (no pude leer el registro: ${motivoDe(e)})`); }
  }
  return { ok: v.ok };
}

async function cmdVigilar({ sha }) {
  const repo = REPO;
  let objetivo = sha;
  if (!objetivo) { try { git("fetch", "-q", "origin", "main"); } catch (e) { throw new SinGithub(`git fetch falló: ${motivoDe(e)}`); } objetivo = "origin/main"; }
  try { objetivo = git("rev-parse", "--verify", `${objetivo}^{commit}`).trim(); } catch { if (!SHA40.test(String(objetivo))) { console.log(`FALTA: «${sha}» no es un commit`); return 1; } }
  const v = await vigilar({ sha: objetivo, repo, io: {
    corridasDe: (x) => api(`repos/${repo}/actions/workflows/ci.yml/runs?event=push&branch=main&head_sha=${x}&per_page=10`).workflow_runs ?? [],
    corridasMain: () => api(`repos/${repo}/actions/workflows/ci.yml/runs?event=push&branch=main&per_page=20`).workflow_runs ?? [],
    corrida: (id) => api(`repos/${repo}/actions/runs/${id}`),
    trabajos: (id) => trabajosDe(repo, id),
    registro: (id) => registroDe(repo, id),
    esAncestro: (a, b) => tenerCommit(b) && gitOk("merge-base", "--is-ancestor", a, b),
    esperar: () => esperar(SONDEO_MS),
    decir: (l) => console.log(l),
  } });
  return v.ok ? 0 : 1;
}

/* ── Casos ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
async function casos() {
  let bien = 0, total = 0;
  const ok = (c, que) => { total++; if (c) bien++; console.log(`  ${c ? "✓" : "✗"} ${que}`); };
  const [D0, D1] = DOCUMENTOS;
  const s = (c) => "0123456789abcdef"[c % 16].repeat(40);
  const REP = REPO, rama = "claude/prueba";
  // Clases.
  let c = clases([D0]);
  ok(c.soloDocumentos && c.clases.join() === "documentos" && exigencias(c).corrida === "ninguna" && exigencias(c).locales.join() === "guardianes", `solo ${D0} → documentos, sin corrida, solo guardianes`);
  c = clases([D0, "apps/web/app/page.tsx"]);
  ok(!c.soloDocumentos && exigencias(c).corrida === "dirigida", "documentos + código → no es solo documentos: dirigida");
  c = clases(["infra/pruebas/deploy.sh"]);
  const pe = planDeEmpuje({ clases: c.clases, rama: rama, remotaRama: s(1), head: s(1) });
  ok(c.clases.includes("despliegue") && c.clases.includes("sensible") && exigencias(c).mainPrimero && pe[0].args.join(" ") === "push origin HEAD:main" && pe[1].tipo === "esperar-imagenes" && pe[2].args.join(" ") === "push origin HEAD:pruebas", "toca infra/pruebas/deploy.sh → despliegue + sensible; main primero, esperar imágenes, después pruebas");
  const pn = planDeEmpuje({ clases: ["herramientas"], rama: rama, remotaRama: s(2), head: s(1) });
  ok(pn[0].args.join(" ") === `push origin HEAD:refs/heads/${rama}` && pn[1].args.join(" ") === "push --atomic origin HEAD:main HEAD:pruebas", "sin despliegue: la rama si hace falta y después push --atomic de main y pruebas juntos");
  ok([...pe, ...pn].every((x) => !x.args || !x.args.some((a) => (a.startsWith("-") && a !== "--atomic") || a.startsWith("+") || /produc/.test(a))), "ningún empuje forzado ni a la rama de producción");
  for (const f of [".dockerignore", "infra/pruebas/Dockerfile", "infra/pruebas/docker-compose.yml", "infra/pruebas/nginx-pruebas.conf", "packages/db/migrar.sh", "packages/db/roles.sh", "services/video/Dockerfile", "scripts/semilla/demos/grupo-1.mjs", "pruebas/infra/correr.sh"])
    if (!esDespliegue(f)) ok(false, `${f} es despliegue`);
  ok(["apps/web/app/page.tsx", "packages/ui/src/boton.tsx", D0].every((f) => !esDespliegue(f)) && esDespliegue("infra/produccion/base/Dockerfile"), "la lista de despliegue: lo de la imagen y el despliegue sí, una pantalla no");
  c = clases(["apps/web/lib/visitas.ts"], { "apps/web/lib/visitas.ts": ["  const t = monto_centavos * 2;"] });
  ok(c.clases.includes("sensible") && /centavos/.test(c.motivos.join()), "una señal en los renglones (centavos) sube a sensible");
  c = clases(["apps/web/lib/orden.ts"], { "apps/web/lib/orden.ts": ['"use server";'] });
  ok(c.clases.includes("sensible"), "«use server» en los renglones sube a sensible");
  c = clases([D0], { [D0]: ["update x set y = 1; centavos; grant"] });
  ok(!c.clases.includes("sensible") && c.soloDocumentos, "las señales no cuentan en los documentos de trabajo");
  ok(!clases(["pruebas/e2e/x.cjs"], { "pruebas/e2e/x.cjs": ["sql(`update t set a = 1`)"] }).clases.includes("sensible"), "ni en las pruebas (escriben SQL a propósito)");
  ok(clases(["apps/web/app/admin/layout.tsx"]).clases.includes("sensible") && clases(["apps/web/lib/pagos/stripe.ts"]).clases.includes("sensible") && clases(["scripts/ci/subir.mjs"]).clases.includes("sensible"), "admin, pagos y la propia herramienta son sensibles por ruta");
  c = clases([".github/workflows/ci.yml"]);
  ok(c.clases.includes("herramientas") && exigencias(c).corrida === "completa", "toca .github/ → herramientas y corrida COMPLETA (AM)");
  // La vía rápida de diseño (AL).
  const FN = "apps/web/app/(app)/n/[id]/FichaNueva.tsx", PF = "packages/ui/src/core/PestanasFicha.tsx", LA = "docs/LAUNCH-CHECKLIST.md";
  const rl = { [FN]: ["  const [pegadaM, setPegadaM] = useState(false);", '<div className="sticky z-[21] h-0" style={{ top: CAB_MOVIL }}>'], [PF]: ['style={{ overflowY: "hidden", overscrollBehaviorX: "contain" }}'], [LA]: ["- [ ] la franja del nombre"] };
  const dis = (fs, r = rl, o) => { const x = clases(fs, r); return { x, e: exigencias(x, o) }; };
  const esRapida = (e) => e.corrida === "despues" && !e.mainPrimero && ["tipos", "guardianes", "textos"].every((k) => e.locales.includes(k)) && !e.locales.includes("build");
  let v = dis([FN, PF, LA]);
  ok(v.x.diseno && v.x.clases.join() === "diseno" && esRapida(v.e), "FichaNueva.tsx + PestanasFicha.tsx + LAUNCH → diseño: sin corrida previa, tipos, guardianes y textos (sin build local: lo construye el servidor)");
  v = dis([FN, PF, LA, D1]);
  ok(v.x.diseno && esRapida(v.e), "lo mismo + un documento de trabajo → sigue siendo diseño");
  v = dis([FN, PF, LA, "apps/web/lib/ficha.ts"], { ...rl, "apps/web/lib/ficha.ts": ["export const x = 1;"] });
  ok(!v.x.diseno && v.e.corrida === "dirigida" && /apps\/web\/lib\/ficha\.ts/.test(v.x.noDiseno), `lo mismo + un archivo de apps/web/lib/ → dirigida (${v.x.noDiseno})`);
  v = dis([FN, PF, LA], { ...rl, [FN]: [...rl[FN], '"use server";'] });
  ok(!v.x.diseno && v.e.corrida === "dirigida" && v.x.clases.includes("sensible") && /use server/.test(v.x.noDiseno), "lo mismo + «use server» en un renglón → sensible y dirigida");
  v = dis([FN, PF, LA], { ...rl, [FN]: [...rl[FN], 'import { borrar } from "./acciones";'] });
  ok(!v.x.diseno && v.e.corrida === "dirigida" && /import/.test(v.x.noDiseno), "lo mismo + un import de acciones en un renglón → dirigida");
  v = dis([FN, PF, LA], { ...rl, [FN]: [...rl[FN], "  const r = await fetch(url);"] });
  ok(!v.x.diseno && v.e.corrida === "dirigida", "lo mismo + await/fetch en un renglón → dirigida");
  v = dis([FN, PF, LA], { ...rl, [PF]: ["const total_centavos = a + b;"] });
  ok(!v.x.diseno && v.e.corrida === "dirigida" && v.x.clases.includes("sensible"), "una pieza de packages/ui con «centavos» en un renglón → sensible y dirigida");
  for (const f of ["apps/web/app/admin/Tabla.tsx", "apps/web/app/panel/[id]/Hoy.tsx", "apps/web/app/(app)/n/[id]/pagar/Pagar.tsx", "apps/web/app/(app)/n/[id]/Pagar.tsx", "packages/ui/src/ds/admin/AdminBar.js", "packages/ui/src/ds/booking/PaymentSummary.js"]) {
    v = dis([f], { [f]: ["<div />"] });
    if (v.x.diseno || v.e.corrida !== "dirigida") ok(false, `${f} (admin, panel o pagar en la ruta) → dirigida`);
  }
  v = dis(["apps/web/app/admin/Tabla.tsx"], { "apps/web/app/admin/Tabla.tsx": ["<div />"] });
  ok(!v.x.diseno && v.x.clases.includes("sensible") && v.e.corrida === "dirigida" && !esRapida(dis(["apps/web/app/(app)/n/[id]/Pagar.tsx"], { "apps/web/app/(app)/n/[id]/Pagar.tsx": ["<div />"] }).e), "un .tsx bajo admin/panel/pagar (sensible por nombre, o «Pagar» con mayúscula) → dirigida");
  for (const f of ["apps/web/app/(app)/n/[id]/route.ts", "apps/web/app/x/route.tsx", "apps/web/app/(app)/n/[id]/acciones.ts", "apps/web/app/x/acciones-fiesta.tsx", "apps/web/app/(app)/n/[id]/page.tsx", "apps/web/app/layout.tsx", "apps/web/app/x/loading.tsx", "apps/web/app/api/x/Boton.tsx", "apps/web/app/x/local.ts", "apps/web/middleware.ts", "apps/web/next.config.ts"]) {
    v = dis([FN, f], { ...rl, [f]: ["<div />"] });
    if (v.x.diseno || v.e.corrida !== "dirigida") ok(false, `${f} → dirigida`);
  }
  ok(!dis(["apps/web/app/(app)/n/[id]/route.ts"], { "apps/web/app/(app)/n/[id]/route.ts": ["x"] }).x.diseno && !dis(["apps/web/app/x/acciones.ts"], { "apps/web/app/x/acciones.ts": ["x"] }).x.diseno && !dis(["apps/web/app/(app)/n/[id]/page.tsx"], { "apps/web/app/(app)/n/[id]/page.tsx": ["x"] }).x.diseno, "route.ts, acciones.ts y page.tsx → dirigida (nunca diseño)");
  v = dis(["packages/db/migraciones/0300_x.sql", FN], { ...rl, "packages/db/migraciones/0300_x.sql": ["select 1;"] });
  ok(!v.x.diseno && v.e.corrida === "dirigida", "una migración → dirigida");
  v = dis([".github/workflows/ci.yml", FN], { ...rl, ".github/workflows/ci.yml": ["x"] });
  ok(!v.x.diseno && v.e.corrida === "completa", ".github/ con una pantalla → completa");
  v = dis([D0, D1], {});
  ok(!v.x.diseno && v.e.corrida === "ninguna" && v.e.locales.join() === "guardianes", "solo documentos → como hoy (sin corrida, solo guardianes)");
  v = dis([FN, PF, LA], { [PF]: rl[PF] });
  ok(!v.x.diseno && /sin los renglones/.test(v.x.noDiseno), "un archivo de código sin sus renglones → no es diseño (duda)");
  v = dis([FN, PF, LA], rl, { sinViaRapida: true });
  ok(v.x.diseno && v.e.corrida === "dirigida" && !v.e.locales.includes("build"), "--sin-via-rapida → dirigida aunque sea diseño");
  // Con las listas de origin/main: manda lo más estricto.
  const cH = clases([FN, PF, LA], rl);
  const cMainEstricta = { ...cH, clases: ["sensible"], diseno: false, noDiseno: `${FN} no está en la lista blanca de diseño`, motivos: ["sensible: x"] };
  let k = combinar(cH, cMainEstricta);
  ok(!k.diseno && exigencias(k).corrida === "dirigida" && k.clases.includes("sensible") && /origin\/main/.test(k.noDiseno), "la lista de main más estricta que la de la cabeza → manda main (dirigida)");
  k = combinar(cH, { clases: [], soloDocumentos: false, github: false, alrevesEntero: false, motivos: [] });
  ok(!k.diseno && exigencias(k).corrida === "dirigida" && /todavía no tiene la vía rápida/.test(k.noDiseno), "main sin la vía rápida → camino normal");
  k = combinar(cH, null);
  ok(!k.diseno && exigencias(k).corrida === "dirigida", "sin poder juzgar con main (error o sin herramienta) → no es diseño");
  k = combinar(cH, clases([FN, PF, LA], rl));
  ok(k.diseno && esRapida(exigencias(k)), "cabeza y main la dan por diseño → vía rápida");
  k = combinar(clases([FN, "apps/web/lib/x.ts"], { ...rl, "apps/web/lib/x.ts": ["x"] }), clases([FN, PF, LA], rl));
  ok(!k.diseno && exigencias(k).corrida === "dirigida", "main más laxa que la cabeza → manda la cabeza (dirigida)");
  ok(!exigencias({ ...cH, clases: ["diseno", "sensible"] }).locales.includes("build") && exigencias({ ...cH, clases: ["diseno", "sensible"] }).corrida === "dirigida" && exigencias({ ...cH, github: true }).corrida === "completa", "exigencias nunca da la vía rápida con una clase vigilada o .github/, aunque diga diseño");
  ok(["apps/web/lib/x.tsx", "apps/web/app/api/x.tsx", "scripts/x.tsx", "infra/x.css", ".github/x.css", "guardianes/x.ts", "pruebas/e2e/x.png", "pruebas/alreves/x.png", "packages/db/x.ts"].every((f) => !esDiseno(f)) && [FN, PF, LA, "apps/web/app/globals.css", "apps/web/public/paginas/x.1a2b.webp", "docs/ayuda/es/pedir.md", "pruebas/visual/ficha/x.png"].every(esDiseno), "la lista blanca: lo de cómo se ve sí; lib, api, scripts, infra, .github, guardianes, pruebas y la base no");
  // La dirigida.
  const cat = catalogoDe(["pruebas/e2e/evt6c.cjs", "pruebas/e2e/adm7i.cjs", "pruebas/e2e/_ayuda.cjs", "pruebas/e2e/sub/x.cjs", "pruebas/alreves/alreves9vd.cjs", "pruebas/alreves/alrevesSubir.cjs"]);
  ok(cat.map((t) => t.nombre).join() === "evt6c,adm7i,alreves9vd,alrevesSubir", "el catálogo con la regla del corredor (sin «_», sin subcarpetas)");
  const buscar = (a) => ({ "lib/eventos.ts": ["pruebas/e2e/evt6c.cjs"], "ci/alcance.mjs": ["pruebas/alreves/alreves9vd.cjs"], "e2e/adm7i.cjs": ["pruebas/e2e/adm7i.cjs"] })[a] ?? [];
  let d = dirigida({ archivos: ["apps/web/lib/eventos.ts", "pruebas/e2e/adm7i.cjs", "scripts/ci/alcance.mjs"], catalogo: cat, buscar });
  ok(d.pruebas.map((t) => t.nombre).join() === "adm7i,evt6c,alreves9vd" && !d.alrevesEntero && !d.errores.length, `la dirigida: la cambiada + las que nombran un archivo cambiado (${d.pruebas.map((t) => t.nombre).join(" ")})`);
  ok(agujaDe("apps/web/lib/eventos.ts") === "lib/eventos.ts" && agujaDe(".dockerignore") === ".dockerignore", "la aguja lleva la carpeta inmediata");
  // arreglo-t7 · Las que ENTRAN a la ruta de una pantalla cambiada (9w-7 cambió /repartidor y rep2l, neg9n y merc9n no se corrieron).
  ok(rutaDePantalla("apps/web/app/repartidor/turno-bloques.ts") === "/repartidor" && rutaDePantalla("apps/web/app/repartidor/sin-conexion/local.ts") === "/repartidor/sin-conexion"
    && rutaDePantalla("apps/web/app/(app)/cuenta/page.tsx") === "/cuenta" && [ "apps/web/app/api/repartidor/foto/route.ts", "apps/web/app/_cascara/HojaPermiso.tsx", "apps/web/app/layout.tsx",
      "apps/web/app/n/[id]/page.tsx", "apps/web/lib/repartidor.ts", "pruebas/e2e/rep2l.cjs", null].every((f) => rutaDePantalla(f) === null), "la ruta de una pantalla: fija, sin api, privadas, raíz ni dinámicas");
  { const ag = agujasDeRuta("/repartidor");
    ok(ag.includes("'/repartidor'") && ag.includes("`/repartidor?") && ag.includes("'/repartidor?") && !ag.some((a) => "'/admin/repartidores'".includes(a) || "lib/repartidor.ts".includes(a) || "'/repartidores'".includes(a)), "las agujas de la ruta no casan /admin/repartidores ni lib/repartidor.ts");
    const catR = catalogoDe(["pruebas/e2e/rep2l.cjs", "pruebas/e2e/merc9n.cjs", "pruebas/e2e/adm4y.cjs", "pruebas/e2e/evt6c.cjs"]);
    const textos = { "pruebas/e2e/rep2l.cjs": "await j.goto(B + '/repartidor');", "pruebas/e2e/merc9n.cjs": "await r.goto(B + `/repartidor?p=${NA}`);", "pruebas/e2e/adm4y.cjs": "a.goto(B + '/admin/repartidores')", "pruebas/e2e/evt6c.cjs": "lib/repartidor.ts" };
    const busR = (a) => Object.keys(textos).filter((f) => textos[f].includes(a));
    const dR = dirigida({ archivos: ["apps/web/app/repartidor/turno-bloques.ts"], catalogo: catR, buscar: busR }).pruebas, sR = seleccionDirecta({ archivos: ["apps/web/app/repartidor/turno-bloques.ts"], catalogo: catR, buscar: busR });
    ok(dR.map((t) => t.nombre).sort().join() === "merc9n,rep2l" && sR.map((t) => t.nombre).sort().join() === "merc9n,rep2l" && dR.every((t) => t.por.includes("entra a /repartidor")),
      `una pantalla cambiada trae las pruebas que entran a su ruta, en la dirigida y en lo tocado (${dR.map((t) => t.nombre).join(" ")} · ${sR.map((t) => t.nombre).join(" ")})`);
    ok(!dirigida({ archivos: ["apps/web/lib/repartidor-x.ts"], catalogo: catR, buscar: busR }).pruebas.length, "un archivo fuera de app/ no trae las que entran a una ruta");
    // Revisión de Fable · La ruta en plantilla tras «${B}», la subruta (el cierre «/»), el layout de una sección y la ruta paralela «@x».
    const catP = catalogoDe(["pruebas/e2e/pla1x.cjs", "pruebas/e2e/pla2x.cjs", "pruebas/e2e/sub1x.cjs", "pruebas/e2e/adm1x.cjs", "pruebas/e2e/rpt1x.cjs"]);
    const txP = { "pruebas/e2e/pla1x.cjs": "await p.goto(`${B}/repartidor`);", "pruebas/e2e/pla2x.cjs": "await p.goto(`${B}/repartidor?p=1`);", "pruebas/e2e/sub1x.cjs": "await p.goto(B + '/repartidor/sin-conexion');",
      "pruebas/e2e/adm1x.cjs": "await a.goto(B + '/admin/colas?cola=grupo');", "pruebas/e2e/rpt1x.cjs": "await a.goto(`${B}/admin/repartidores`); x('lib/repartidor.ts')" };
    const busP = (a) => Object.keys(txP).filter((f) => txP[f].includes(a)), nomP = (arch) => dirigida({ archivos: arch, catalogo: catP, buscar: busP }).pruebas.map((t) => t.nombre).sort().join();
    ok(nomP(["apps/web/app/repartidor/Repartidor.tsx"]) === "pla1x,pla2x,sub1x", `la ruta en plantilla «\`\${B}/repartidor\`» y la subruta /repartidor/sin-conexion entran; /admin/repartidores no (${nomP(["apps/web/app/repartidor/Repartidor.tsx"])})`);
    ok(rutaDePantalla("apps/web/app/admin/layout.tsx") === "/admin" && nomP(["apps/web/app/admin/layout.tsx"]) === "adm1x,rpt1x", `el layout de una sección trae sus subrutas (${nomP(["apps/web/app/admin/layout.tsx"])})`);
    ok(rutaDePantalla("apps/web/app/panel/@modal/editar/page.tsx") === "/panel/editar" && rutaDePantalla("apps/web/app/(cascara)/@x/app/page.tsx") === "/app", "la ruta paralela «@x» y el grupo «(x)» no son parte de la ruta");
    // Revisión de Fable · El recorte: las que SOLO entran a la ruta van después de las que nombran el archivo (en /admin la ruta trae ~140 cortas).
    const ruta30 = Array.from({ length: 30 }, (_, i) => ({ nombre: `ent${i}x`, carril: "e2e", por: ["entra a /admin"] })), nombran = ["nom1x", "nom2x", "nom3x"].map((n) => ({ nombre: n, carril: "e2e", por: ["nombra admin/x.tsx", "entra a /admin"] }));
    const segR = { ...Object.fromEntries(ruta30.map((t) => [t.nombre, 5])), nom1x: 120, nom2x: 120, nom3x: 120 };
    const RR = recortarLocal([...ruta30, ...nombran], segR);
    ok(["nom1x", "nom2x", "nom3x"].every((n) => RR.correr.some((t) => t.nombre === n)) && RR.soloCI.length > 0 && RR.soloCI.every((t) => /^ent/.test(t.nombre)),
      `recortar: las que nombran el archivo antes que las que solo entran a la ruta (${RR.correr.slice(0, 4).map((t) => t.nombre).join(" ")} … · solo CI ${RR.soloCI.length})`); }
  d = dirigida({ archivos: ["guardianes/run.mjs"], catalogo: cat, buscar: () => ["pruebas/alreves/alreves9vd.cjs", "pruebas/e2e/evt6c.cjs"] });
  ok(d.pruebas.map((t) => t.nombre).join() === "evt6c", "de guardianes/run.mjs solo se suman las de punta a punta que lo nombran (las al revés corren enteras)");
  ok(d.alrevesEntero && clases(["guardianes/run.mjs"]).alrevesEntero && clases(["pruebas/lib/arbol.cjs"]).alrevesEntero && clases(["pruebas/correr.mjs"]).alrevesEntero, "toca guardianes/run.mjs (o pruebas/correr.mjs, pruebas/lib/) → al revés entero");
  let lanzadas = 0;
  d = dirigida({ archivos: ["apps/web/lib/eventos.ts"], catalogo: cat, buscar, mas: ["zz9noexiste"] });
  const o1 = d.errores.length ? null : (lanzadas++, ordenDirigida({ rama, nombres: d.pruebas.map((t) => t.nombre) }));
  ok(d.errores.some((e) => /no existe la prueba «zz9noexiste»/.test(e)) && !o1 && lanzadas === 0, "un nombre inexistente en --mas → error antes de lanzar");
  d = dirigida({ archivos: ["apps/web/lib/eventos.ts"], catalogo: cat, buscar, mas: ["adm7i"], validar: () => ({ ok: false, motivo: "no existe: adm7i" }) });
  ok(d.errores.some((e) => /correr\.mjs --comprobar/.test(e)), "si pruebas/correr.mjs --comprobar no los acepta, también es error");
  ok(dirigida({ archivos: ["a.ts"], catalogo: cat, buscar, mas: ["--grupo"] }).errores.length === 1, "un --mas con forma de opción no pasa");
  ok(dirigida({ archivos: [], catalogo: cat, mas: ["adm7i"] }).pruebas.length === 1 && dirigida({ archivos: ["apps/web/lib/eventos.ts"], catalogo: cat, buscar, mas: ["adm7i"] }).pruebas.length === 2, "--mas suma, nunca resta");
  const o = ordenDirigida({ rama, nombres: ["evt6c", "adm7i"] });
  ok(o.join(" ") === `workflow run ci.yml --repo ${REP} --ref ${rama} -f alcance=regresion -f partes=${PARTES_DIRIGIDA_CHICA} -f solo=evt6c adm7i` && PARTES_DIRIGIDA_CHICA >= 4, "la orden de la dirigida: siempre alcance=regresion y en partes (2 de punta a punta: 4)");
  { const cinco = ["evt6c", "adm7i", "com5g", "rec1j", "pagos2d"], e = (n) => !/^alreves/.test(n);
    ok(ordenDirigida({ rama, nombres: cinco, esE2e: e }).includes(`partes=${PARTES_DIRIGIDA}`), "5 de punta a punta: PARTES_DIRIGIDA (12)");
    ok(ordenDirigida({ rama, nombres: ["evt6c", "alreves9a", "alreves9b", "alreves9c", "alreves9d", "alreves9e"], esE2e: e }).includes(`partes=${PARTES_DIRIGIDA_CHICA}`), "las al revés no cuentan para las partes (corren en su carril de 6)");
    ok(ordenDirigida({ rama, nombres: ["alreves9a"], esE2e: e }).includes(`partes=${PARTES_DIRIGIDA_CHICA}`), "sin ninguna de punta a punta: sigue en partes (4), nunca 1");
    ok([0, 1, 4, 5, 99].every((k) => [PARTES_DIRIGIDA_CHICA, PARTES_DIRIGIDA].includes(partesDirigida(k)) && partesDirigida(k) >= 4), "partesDirigida da siempre 4 o 12"); }
  ok(ordenDirigida({ rama, nombres: [] }) === null, "sin pruebas no hay orden (la dirigida vacía no lanza la regresión entera)");
  // La evidencia.
  const NO = (v, re) => !v.ok && re.test(v.motivo);
  const m = (v) => (v.ok ? "vale" : v.motivo);
  let jid = 500;
  const J = (name, conclusion = "success") => ({ id: jid++, name, status: "completed", conclusion });
  const trabajos = (x = {}) => {
    let js = [J("alcance (todo o solo documentos)"), J("verificación · señal rápida (tipos · guardianes · textos)"), J("verificación · contratos (Stripe)"), J("verificación · imágenes y producción como código"), J("verificación · base real (migraciones)"), J("tipos · build · guardianes"), J("seguridad · Semgrep"), J("web · build una vez para todos los grupos"),
      ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => J(`punta a punta · al revés · ${i}/8`)), ...[1, 2, 3, 4].map((i) => J(`punta a punta · todas las fases · ${i}/4`)),
      J("dispositivo · ${{ matrix.id }}", "skipped"), J("confirmación · ${{ matrix.nombre }}", "skipped"), J("punta a punta · ancho ${{ matrix.id }}", "skipped"), J("la tubería (verde si todo lo que esta corrida pide salió en verde; el resumen dice qué no corr...")];
    if (x.completa) js = [...js.filter((j) => !/^(dispositivo|punta a punta · todas)/.test(j.name)), ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => J(`punta a punta · todas las fases · ${i}/8`)), ...["iphone-se", "iphone-15", "iphone-15-pro-max", "pixel", "galaxy", "ipad", "escritorio-1024", "escritorio-1280", "escritorio-1440"].map((n) => J(`dispositivo · ${n}`))];
    if (x.rojo) js = js.map((j) => (x.rojo.test(j.name) ? { ...j, conclusion: "failure" } : j));
    if (x.saltado) js = js.map((j) => (x.saltado.test(j.name) ? { ...j, conclusion: "skipped" } : j));
    if (x.sin) js = js.filter((j) => !x.sin.test(j.name));
    return js;
  };
  const SHA_RUN = s(3), ARBOL = s(4);
  const run = (x = {}) => ({ id: 77, head_sha: SHA_RUN, event: "workflow_dispatch", head_branch: rama, path: ".github/workflows/ci.yml", repository: { full_name: REP }, head_repository: { full_name: REP }, status: "completed", conclusion: "success", run_attempt: 1, ...x });
  const ev = (x = {}) => ({ corrida: 77, intento: 1, sha: SHA_RUN, arbol: ARBOL, evento: "workflow_dispatch", rama: rama, entradas: { alcance: "regresion", partes: "4", solo: "evt6c alreves9vd" }, solo: ["evt6c", "alreves9vd"], ...x });
  const reg = (e = ev()) => `﻿2026-11-22T14:05:07.0021101Z Current runner version\n2026-11-22T14:05:14.8774810Z [36;1m    console.log(["EVID", "ENCIA"].join("") + " " + j);[0m\n2026-11-22T14:05:15.1Z EVIDENCIA ${JSON.stringify(e)}\n2026-11-22T14:05:15.2Z ##[group]Run actions/upload-artifact@v4`;
  const prop = [{ nombre: "evt6c", carril: "e2e" }, { nombre: "alreves9vd", carril: "alreves" }];
  const E = (x = {}) => evaluarCorrida({ run: run(), trabajos: trabajos(), registro: reg(), rama: rama, repo: REP, arbolHead: ARBOL, arbolDeRun: ARBOL, difRunHead: [], propuesta: prop, ...x });
  ok(E().ok, "corrida verde de este árbol con la dirigida propuesta → vale");
  ok(!E({ arbolHead: s(5), difRunHead: ["apps/web/lib/eventos.ts"] }).ok && /otro árbol/.test(E({ arbolHead: s(5), difRunHead: ["apps/web/lib/eventos.ts"] }).motivo), "evidencia de otro árbol → FALTA");
  ok(E({ arbolHead: s(5), difRunHead: [D0] }).ok && E({ arbolHead: s(5), difRunHead: [D0, D1] }).ok, `evidencia de un árbol que difiere solo en ${D0} → vale`);
  ok(!E({ arbolHead: s(5), difRunHead: [D0, "apps/web/x.ts"] }).ok && !E({ arbolHead: s(5), difRunHead: [] }).ok, "documentos + código, o árbol distinto sin lista de diferencias → FALTA");
  ok(!E({ propuesta: [...prop, { nombre: "adm7i", carril: "e2e" }] }).ok && /faltan adm7i/.test(E({ propuesta: [...prop, { nombre: "adm7i", carril: "e2e" }] }).motivo), "corrida verde pero sin la prueba propuesta → FALTA");
  ok(E({ registro: reg(ev({ solo: "todas", entradas: { alcance: "regresion", partes: "4", solo: "" } })), propuesta: [...prop, { nombre: "adm7i", carril: "e2e" }] }).ok, "una regresión entera (solo vacío) cubre cualquier prueba de punta a punta");
  ok(!E({ trabajos: trabajos({ sin: /^punta a punta · todas las fases · 2\/4/ }) }).ok, "falta una parte de la punta a punta → FALTA");
  ok(!E({ trabajos: trabajos({ sin: /^punta a punta · al revés · 6\/8/ }) }).ok, "«al revés» sin todas sus partes → FALTA");
  ok(!E({ trabajos: trabajos({ rojo: /^la tubería / }) }).ok && /«la tubería» terminó completed\/skipped/.test(E({ trabajos: trabajos({ saltado: /^la tubería / }) }).motivo), "registro con la línea EVIDENCIA pero «la tubería» no verde (roja o saltada) → FALTA");
  ok(!E({ run: run({ conclusion: "failure" }) }).ok, "la corrida no está en verde según la API → FALTA (aunque traiga la línea)");
  ok(!E({ trabajos: trabajos({ rojo: /^web / }) }).ok, "un trabajo rojo → FALTA");
  ok(!E({ run: run({ head_branch: "otra" }) }).ok && !E({ run: run({ repository: { full_name: "x/y" } }) }).ok && !E({ run: run({ path: ".github/workflows/otro.yml" }) }).ok, "otra rama, otro repo u otro flujo → FALTA");
  ok(!E({ registro: "2026-11-22T14:05:15.1Z sin nada" }).ok && !E({ registro: reg() + "\n" + reg() }).ok, "sin línea EVIDENCIA, o con dos → FALTA");
  ok(!E({ registro: reg(ev({ corrida: 78 })) }).ok && !E({ registro: reg(ev({ sha: s(6) })) }).ok && !E({ registro: reg(ev({ arbol: s(6) })) }).ok, "la línea EVIDENCIA de otra corrida, otro commit u otro árbol → FALTA");
  ok(!E({ completa: true }).ok, "toca .github/ y la corrida es una dirigida → FALTA (hace falta la completa)");
  ok(E({ completa: true, trabajos: trabajos({ completa: true }), registro: reg(ev({ solo: "todas", entradas: { alcance: "todo", partes: "8", solo: "" } })) }).ok, "toca .github/ y hay una corrida completa en verde de ese árbol → vale");
  ok(!E({ completa: true, trabajos: trabajos({ completa: true, sin: /^dispositivo · galaxy/ }), registro: reg(ev({ solo: "todas", entradas: { alcance: "todo", partes: "8", solo: "" } })) }).ok, "corrida «completa» a la que le falta un dispositivo → FALTA");
  // 3 dic (punto 5, cambia AG) · Repetir solo lo que falló por la red: la clasificación de cada trabajo rojo del intento 1 (firmas sí / no), la
  // decisión de pedir el reintento, el intento 2 como evidencia y su cableado en buscarEvidencia.
  {
    const T = (l) => `2026-12-03T18:32:14.3523211Z ${l}`;
    const reg47 = (error = "##[error]Unable to download artifact(s): Failed to GetSignedArtifactURL: Unable to make request: ECONNRESET", accion = "Run actions/download-artifact@v4") => [
      "Current runner version: '2.330.0'", "##[group]Run actions/checkout@v4", "Syncing repository: devpayxer/tolatino", "##[endgroup]",
      "##[group]Run pnpm install --frozen-lockfile", "Done in 989ms using pnpm v10.28.0", "##[group]Run ./.github/actions/entorno-pruebas", "##[endgroup]",
      "##[start-action display=La máquina (núcleos, memoria y carga al empezar);id=__self.__run]", "##[group]Run echo \"núcleos: $(nproc)\"; free -m; uptime", "núcleos: 4",
      "##[end-action id=__self.__run;outcome=success;conclusion=success;duration_ms=22]",
      `##[start-action display=${accion};id=__self.__actions_download-artifact]`, "##[group]Run actions/download-artifact@v4", "Downloading single artifact", error,
      "If you are using self-hosted runners, please make sure your runner has access to all GitHub endpoints",
      "##[end-action id=__self.__actions_download-artifact;outcome=failure;conclusion=failure;duration_ms=706]",
      "##[start-action display=La web construida en su sitio;id=__self.__run_2]", "##[end-action id=__self.__run_2;outcome=skipped;conclusion=skipped;duration_ms=0]",
      "##[group]Run grep -h \"[subida]\" \"$RUNNER_TEMP/salida/server.log\" 2>/dev/null | tail -n 20 || true", "##[group]Run actions/upload-artifact@v4", "Artifact name is valid!",
      "##[warning]Node.js 20 is deprecated. The following actions target Node.js 20",
    ].map(T).join("\n");
    const PASO = (name, conclusion = "success") => ({ name, status: "completed", conclusion });
    const AL3 = (x = {}) => ({ id: 144497731795, name: "punta a punta · al revés · 3/8", status: "completed", conclusion: "failure", steps: [PASO("Set up job"), PASO("Run actions/checkout@v4"), PASO("Run pnpm install --frozen-lockfile"), PASO("Run ./.github/actions/entorno-pruebas", "failure"), PASO("Post Run actions/checkout@v4")], ...x });
    const TUB = (paso = "Cada parte terminó en verde (una parte saltada cuenta como roja, salvo en una corrida parcial a mano o un push de solo documentos)") => ({ id: 144510238315, name: "la tubería (verde si todo lo que esta corrida pide salió en verde; el resumen dice qué no corr...", status: "completed", conclusion: "failure", steps: [PASO("Set up job"), PASO("Inestables de toda la corrida (más de 3 = roja)"), PASO(paso, "failure")] });
    let f = fallaDeInfra({ trabajo: AL3(), registro: reg47() });
    ok(f.ok && /ECONNRESET/.test(f.firma) && f.paso === "Run actions/download-artifact@v4" && /GetSignedArtifactURL/.test(f.texto), `infra: el caso de 47174095173 (ECONNRESET al bajar el artefacto «web» dentro del entorno de pruebas) → SÍ, con su firma (${f.ok ? f.firma : f.motivo})`);
    const PRUEBAS = "Run node pruebas/correr.mjs --grupo alreves --parte 3/8";
    const regPruebas = (lineas) => [`##[group]Run actions/checkout@v4`, "##[endgroup]", `##[group]${PRUEBAS}`, ...lineas].map(T).join("\n");
    const ALP = (x = {}) => AL3({ steps: [PASO("Set up job"), PASO("Run actions/checkout@v4"), PASO(PRUEBAS, "failure")], ...x });
    f = fallaDeInfra({ trabajo: ALP(), registro: regPruebas(["✗ alreves9vd: Error: read ECONNRESET", "    at TLSWrap.onStreamRead (node:internal/stream_base_commons:216:20)", "##[error]Process completed with exit code 1."]) });
    ok(!f.ok && /no es de infraestructura/.test(f.motivo), `infra: una prueba que falla con ECONNRESET en la salida de la app → NO (${f.motivo})`);
    f = fallaDeInfra({ trabajo: AL3({ steps: [PASO("Set up job"), PASO("Run actions/download-artifact@v4", "failure")] }), registro: regPruebas(["##[error]read ECONNRESET"]) });
    ok(!f.ok && /fuera de un paso de infraestructura/.test(f.motivo), `infra: el «##[error]» con ECONNRESET sale de un paso de pruebas (aunque la API culpe a un paso de infraestructura) → NO (${f.motivo})`);
    f = fallaDeInfra({ trabajo: ALP(), registro: reg47() });
    ok(!f.ok && /no es de infraestructura/.test(f.motivo), "infra: la API dice que el paso rojo es el de pruebas (aunque el registro traiga un ECONNRESET de artefacto) → NO");
    f = fallaDeInfra({ trabajo: AL3(), registro: reg47("##[error]Unable to download artifact(s): Artifact not found for name: web") });
    ok(!f.ok && /sin firma/.test(f.motivo), "infra: el artefacto no existe (no es la red: el trabajo que lo sube no lo subió) → NO");
    f = fallaDeInfra({ trabajo: AL3(), registro: reg47("##[error]connect ECONNREFUSED 127.0.0.1:5432", "Una base NUEVA (migraciones + semilla del sandbox + ayuda) y Garage") });
    ok(!f.ok && /no es de infraestructura/.test(f.motivo), "infra: un ECONNREFUSED dentro de «Una base NUEVA (migraciones…)» del entorno de pruebas (la base, no la red de GitHub) → NO");
    f = fallaDeInfra({ trabajo: AL3({ conclusion: "cancelled" }), registro: reg47() });
    ok(!f.ok, "infra: un trabajo cancelado (o fuera de tiempo) no se repite así → NO");
    f = fallaDeInfra({ trabajo: AL3(), registro: "" });
    ok(!f.ok && /sin su registro/.test(f.motivo), "infra: sin el registro no se puede demostrar → NO");
    f = fallaDeInfra({ trabajo: AL3({ steps: [PASO("Set up job"), PASO("Run actions/checkout@v4", "failure")] }), registro: ["##[group]Run actions/checkout@v4", "##[error]fatal: unable to access 'https://github.com/devpayxer/tolatino/': Could not resolve host: github.com", "##[error]The process '/usr/bin/git' failed with exit code 128"].map(T).join("\n") });
    ok(f.ok && /resolve host|conexión/.test(f.firma + f.texto), `infra: el checkout sin red (Could not resolve host) y la línea de git que lo sigue → SÍ (${f.ok ? f.firma : f.motivo})`);
    f = fallaDeInfra({ trabajo: AL3({ steps: [PASO("Set up job"), PASO("Run actions/checkout@v4", "failure")] }), registro: ["##[group]Run actions/checkout@v4", "##[error]The process '/usr/bin/git' failed with exit code 128"].map(T).join("\n") });
    ok(!f.ok, "infra: el checkout que falla sin firma de red (solo «git failed with exit code 128») → NO");
    f = fallaDeInfra({ trabajo: AL3({ steps: [PASO("Set up job"), PASO("Run actions/setup-node@v4", "failure")] }), registro: ["##[group]Run actions/setup-node@v4", "##[error]The runner has received a shutdown signal. This can happen when the runner service is stopped, or a manually started runner is canceled."].map(T).join("\n") });
    ok(f.ok && /runner/.test(f.firma), "infra: el runner apagado durante un paso de preparación → SÍ");
    f = fallaDeInfra({ trabajo: ALP(), registro: regPruebas(["##[error]The runner has received a shutdown signal. This can happen when the runner service is stopped, or a manually started runner is canceled."]) });
    ok(!f.ok, "infra: el runner apagado DURANTE las pruebas (puede ser la memoria de la app) → NO");
    let q = reintentoDeRed({ trabajos: [J("tipos · build · guardianes"), AL3(), TUB()], registros: { [AL3().id]: reg47() } });
    ok(q.ok && q.firmas.length === 1 && /al revés · 3\/8/.test(lineaDeFirmas(q.firmas)) && /ECONNRESET/.test(lineaDeFirmas(q.firmas)), `infra: intento 1 rojo solo por la red (+ «la tubería» roja en «Cada parte terminó en verde») → SÍ: ${q.ok ? lineaDeFirmas(q.firmas).slice(0, 120) : q.motivo}`);
    q = reintentoDeRed({ trabajos: [AL3(), { ...ALP(), id: 9 }, TUB()], registros: { [AL3().id]: reg47(), 9: regPruebas(["##[error]Process completed with exit code 1."]) } });
    ok(!q.ok, "infra: una roja de red y otra de pruebas en el intento 1 → NO (una roja de pruebas nunca se blanquea)");
    q = reintentoDeRed({ trabajos: [AL3(), TUB("Inestables de toda la corrida (más de 3 = roja)")], registros: { [AL3().id]: reg47() } });
    ok(!q.ok && /la tubería/.test(q.motivo), "infra: «la tubería» roja por las inestables (más de 3) → NO");
    q = reintentoDeRed({ trabajos: [J("web · x", "failure"), TUB()], registros: {} });
    ok(!q.ok, "infra: un trabajo rojo sin sus pasos ni su registro → NO");
    ok(!reintentoDeRed({ trabajos: [J("web · x"), TUB()] }).ok && !reintentoDeRed({ trabajos: [] }).ok, "infra: sin ningún rojo de infraestructura (solo la tubería) o sin trabajos → NO");
    const R47 = (x = {}) => ({ id: 47174095173, path: ".github/workflows/ci.yml", repository: { full_name: REP }, status: "completed", conclusion: "failure", run_attempt: 1, ...x });
    const tr1 = [J("tipos · build · guardianes"), AL3(), TUB()], rg1 = { [AL3().id]: reg47() };
    let dr = decidirReintento({ run: R47(), trabajos: tr1, registros: rg1, repo: REP });
    ok(dr.pedir && dr.firmas.length === 1, "reintento: intento 1 rojo solo por la red → se pide UNA vez");
    ok(!decidirReintento({ run: R47({ run_attempt: 2 }), trabajos: tr1, registros: rg1, repo: REP }).pedir && !decidirReintento({ run: R47({ conclusion: "success" }), trabajos: tr1, registros: rg1, repo: REP }).pedir
      && !decidirReintento({ run: R47({ conclusion: "cancelled" }), trabajos: tr1, registros: rg1, repo: REP }).pedir && !decidirReintento({ run: R47({ path: ".github/workflows/otro.yml" }), trabajos: tr1, registros: rg1, repo: REP }).pedir,
      "reintento: nunca en el intento 2 (una sola vez), ni verde, cancelada u otro flujo");
    // El intento 2 como evidencia.
    const red = reintentoDeRed({ trabajos: tr1, registros: rg1 });
    let v = E({ run: run({ run_attempt: 2 }), registro: reg(ev({ intento: 2 })), reintento: red });
    ok(v.ok && v.firmas?.length === 1, `evidencia: el intento 2, con el intento 1 caído solo por la red → vale y trae la firma (${v.ok ? "vale" : v.motivo})`);
    ok(!E({ run: run({ run_attempt: 2 }), registro: reg(ev({ intento: 2 })) }).ok && /intento 2/.test(E({ run: run({ run_attempt: 2 }), registro: reg(ev({ intento: 2 })) }).motivo)
      && !E({ run: run({ run_attempt: 2 }), registro: reg(ev({ intento: 2 })), reintento: reintentoDeRed({ trabajos: [AL3(), { ...ALP(), id: 9 }, TUB()], registros: { ...rg1, 9: regPruebas(["##[error]Process completed with exit code 1."]) } }) }).ok,
      "evidencia: el intento 2 sin mirar el intento 1, o con una roja de pruebas en el intento 1 → FALTA");
    ok(!E({ run: run({ run_attempt: 3 }), registro: reg(ev({ intento: 3 })), reintento: red }).ok && !E({ run: run({ run_attempt: 2 }), registro: reg(ev({ intento: 1 })), reintento: red }).ok && !E({ run: run({ run_attempt: 1 }), registro: reg(ev({ intento: 2 })) }).ok,
      "evidencia: el intento 3 nunca; y la línea EVIDENCIA tiene que ser del mismo intento que la corrida");
    // El cableado: buscarEvidencia lee el intento 1 de la API (trabajosIntento y el registro de cada rojo) y lo pasa a evaluarCorrida.
    const pruebasCab = { d: { pruebas: prop }, ex: { corrida: "dirigida" } };
    const ioB = ({ t1 = tr1, regs1 = rg1, r = run({ run_attempt: 2 }) } = {}) => {
      // 4 dic (decisión BE) · La evidencia de --subir es una corrida COMPLETA: el intento 2 de una completa.
      const tj = trabajos({ completa: true }), tub = tj.find((j) => /^la tubería /.test(j.name)), regs = { ...regs1, [tub.id]: reg(ev({ intento: r.run_attempt, solo: "todas", entradas: { alcance: "todo", partes: "12", solo: "" } })) };
      return { corridas: () => [r], tenerCommit: () => true, arbol: () => ARBOL, difNombres: () => [], trabajos: () => tj, registro: (id) => { if (!(id in regs)) throw new Error("sin registro"); return regs[id]; },
        trabajosIntento: (id, n) => { if (n !== 1 || !t1) throw new Error("sin ese intento"); return t1; } };
    };
    let bz = await buscarEvidencia({ p: pruebasCab, rama, repo: REP, arbolHead: ARBOL, io: ioB() });
    ok(bz.hallada?.id === 77 && bz.firmas?.length === 1, `cableado: --subir acepta el intento 2 leyendo de la API el intento 1 caído por la red (${bz.hallada ? "vale" : bz.motivos.join(" · ")})`);
    bz = await buscarEvidencia({ p: pruebasCab, rama, repo: REP, arbolHead: ARBOL, io: ioB({ regs1: {} }) });
    ok(!bz.hallada && /intento 2/.test(bz.motivos.join()), "cableado: sin el registro del trabajo rojo del intento 1, el intento 2 no vale");
    bz = await buscarEvidencia({ p: pruebasCab, rama, repo: REP, arbolHead: ARBOL, io: ioB({ t1: null }) });
    ok(!bz.hallada && /intento 1/.test(bz.motivos.join()), "cableado: sin poder leer el intento 1, el intento 2 no vale");
    // 3 dic (punto 5, revisión) · El tope de tiempo en la preparación (47202192768: pnpm/action-setup sin salida 15 min, la corrida «cancelled»), las
    // anotaciones de GitHub, lo cancelado por otra cosa (a mano, el corte al primer rojo), las inestables y el runner sin comunicación.
    const TOPE = [{ annotation_level: "failure", message: "The job has exceeded the maximum execution time of 15m0s" }, { annotation_level: "warning", message: "Node.js 20 is deprecated." }, { annotation_level: "failure", message: "The operation was canceled." }];
    const SEG = (x = {}) => ({ id: 144596577047, name: "seguridad · Semgrep (reglas propias) · dependencias", status: "completed", conclusion: "cancelled", steps: [PASO("Set up job"), PASO("Run actions/checkout@v4"), PASO("Run pnpm/action-setup@v4", "cancelled"), PASO("Run actions/setup-node@v4", "skipped"), PASO("Dependencias (nada alto ni crítico)", "skipped"), PASO("Post Run actions/checkout@v4"), PASO("Complete job")], ...x });
    const reg202 = (fin = ["2026-12-03T21:18:23.9719128Z ##[error]The operation was canceled."]) => ["2026-12-03T21:03:24.9763546Z 550c0d4400ae4d1bbc8cc6061f55656d16425355", "2026-12-03T21:03:25.0037171Z ##[group]Run pnpm/action-setup@v4", "2026-12-03T21:03:25.0037525Z with:", "2026-12-03T21:03:25.0039641Z ##[endgroup]",
      "2026-12-03T21:03:25.1541967Z ##[group]Running self-installer...", "2026-12-03T21:03:25.6001260Z (Use `node --trace-deprecation ...` to show where the warning was created)", ...fin, "2026-12-03T21:18:23.9824748Z Post job cleanup."].join("\n");
    f = fallaDeInfra({ trabajo: SEG(), registro: reg202(), anotaciones: TOPE });
    ok(f.ok && f.firma === FIRMA_TOPE && f.paso === "Run pnpm/action-setup@v4" && /exceeded the maximum execution time/.test(f.texto), `infra: el caso de 47202192768 (pnpm/action-setup colgado hasta el tope de 15 min, «The operation was canceled.») → SÍ (${f.ok ? f.firma : f.motivo})`);
    f = fallaDeInfra({ trabajo: SEG(), registro: reg202(), anotaciones: TOPE.slice(1) });
    ok(!f.ok && /sin la anotación del tope/.test(f.motivo), `infra: cancelado sin la anotación del tope de tiempo (a mano, la concurrencia o el corte al primer rojo) → NO (${f.motivo})`);
    f = fallaDeInfra({ trabajo: SEG({ steps: [PASO("Set up job"), PASO("Run pnpm/action-setup@v4"), PASO("Run node pruebas/correr.mjs --grupo alreves --parte 3/8", "cancelled")] }), registro: regPruebas(["##[error]The operation was canceled."]), anotaciones: TOPE });
    ok(!f.ok && /no es de infraestructura/.test(f.motivo), "infra: el tope de tiempo DENTRO de las pruebas (una prueba colgada) → NO");
    f = fallaDeInfra({ trabajo: SEG(), registro: reg202(["2026-12-03T21:18:23.9719128Z ##[error]Process completed with exit code 1."]), anotaciones: TOPE });
    ok(!f.ok && /sin firma/.test(f.motivo), "infra: el tope de tiempo con otro error en la preparación (ni «canceled» ni una firma) → NO");
    f = fallaDeInfra({ trabajo: SEG({ conclusion: "failure" }), registro: reg202(), anotaciones: TOPE });
    ok(!f.ok && /sin firma/.test(f.motivo), "infra: «The operation was canceled.» en un trabajo «failure» (sin el tope) no es firma → NO");
    f = fallaDeInfra({ trabajo: SEG(), registro: reg202([]), anotaciones: TOPE });
    ok(!f.ok && /ningún «##\[error\]»/.test(f.motivo), "infra: el tope de tiempo sin ningún «##[error]» en el registro → NO");
    // Una acción compuesta cortada por el tope dentro de una sub-acción (sin su «end-action»): vale si la sub-acción es de preparación.
    const regComp = (accion) => ["##[group]Run ./.github/actions/entorno-pruebas", "##[endgroup]", `##[start-action display=${accion};id=__self.__x]`, `##[group]${accion}`, "Downloading single artifact", "##[error]The operation was canceled."].map(T).join("\n");
    const ALC = AL3({ conclusion: "cancelled", steps: [PASO("Set up job"), PASO("Run actions/checkout@v4"), PASO("Run ./.github/actions/entorno-pruebas", "cancelled"), PASO("Run node pruebas/correr.mjs --grupo alreves --parte 3/8", "skipped")] });
    f = fallaDeInfra({ trabajo: ALC, registro: regComp("Run actions/download-artifact@v4"), anotaciones: TOPE });
    ok(f.ok && f.firma === FIRMA_TOPE, `infra: la acción compuesta cortada por el tope mientras bajaba un artefacto (sub-acción sin terminar) → SÍ (${f.ok ? f.paso : f.motivo})`);
    f = fallaDeInfra({ trabajo: ALC, registro: regComp("Una base NUEVA (migraciones + semilla del sandbox + ayuda) y Garage"), anotaciones: TOPE });
    ok(!f.ok && /no es de infraestructura/.test(f.motivo), "infra: la acción compuesta cortada por el tope dentro de «Una base NUEVA (migraciones…)» → NO");
    // Lo inestable no se pierde, y el runner sin comunicación.
    f = fallaDeInfra({ trabajo: AL3(), registro: reg47() + "\n" + T("  ~ INESTABLE adm7i: falló una vez (x) y pasó al repetirla") });
    ok(!f.ok && /INESTABLE/.test(f.motivo), "infra: un trabajo de red cuyo registro trae una prueba INESTABLE → NO (al repetirlo se perdería de la cuenta, AG)");
    const SIN_COM = [{ annotation_level: "failure", message: "The hosted runner: GitHub Actions 1000123 lost communication with the server. Anything in your workflow that terminates the runner process, starves it for CPU/Memory, or blocks its network access can cause this error." }];
    f = fallaDeInfra({ trabajo: AL3({ steps: [PASO("Set up job"), PASO("Run actions/checkout@v4", "failure")] }), registro: ["##[group]Run actions/checkout@v4", "Syncing repository: devpayxer/tolatino"].map(T).join("\n"), anotaciones: SIN_COM });
    ok(f.ok && /runner/.test(f.firma) && /lost communication/.test(f.texto), `infra: el runner sin comunicación (anotación de GitHub) durante la preparación, con el registro cortado sin errores → SÍ (${f.ok ? f.firma : f.motivo})`);
    f = fallaDeInfra({ trabajo: ALP(), registro: regPruebas(["✓ adm7i"]), anotaciones: SIN_COM });
    ok(!f.ok, "infra: el runner sin comunicación DURANTE las pruebas (puede ser la memoria de la app) → NO");
    f = fallaDeInfra({ trabajo: AL3({ steps: [PASO("Set up job"), PASO("Run actions/checkout@v4", "failure")] }), registro: ["##[group]Run actions/checkout@v4", "##[error]Process completed with exit code 1."].map(T).join("\n"), anotaciones: SIN_COM });
    ok(!f.ok && /sin firma/.test(f.motivo), "infra: la anotación del runner sin comunicación no tapa un «##[error]» sin firma en el registro → NO");
    f = fallaDeInfra({ trabajo: AL3(), registro: reg47("##[error]Unable to download artifact(s): write EPIPE") });
    ok(!f.ok, "infra: EPIPE no está en la lista cerrada (puede ser un tubo de esta máquina, no la red) → NO");
    // La corrida entera: cancelada por el tope de un trabajo en su preparación sí; cortada al primer rojo o cancelada a mano, no.
    const tr202 = [J("tipos · build · guardianes"), SEG(), TUB()], rg202 = { [SEG().id]: reg202() };
    dr = decidirReintento({ run: R47({ id: 47202192768, conclusion: "cancelled" }), trabajos: tr202, registros: rg202, anotaciones: { [SEG().id]: TOPE }, repo: REP });
    ok(dr.pedir && dr.firmas[0].firma === FIRMA_TOPE, `reintento: 47202192768 (cancelled por el tope de «seguridad» en pnpm/action-setup) → se pide, con la firma (${dr.pedir ? lineaDeFirmas(dr.firmas).slice(0, 120) : dr.motivo})`);
    dr = decidirReintento({ run: R47({ conclusion: "cancelled" }), trabajos: tr202, registros: rg202, anotaciones: {}, repo: REP });
    ok(!dr.pedir && /sin la anotación del tope/.test(dr.motivo), "reintento: la misma corrida sin poder leer las anotaciones → no se pide");
    const CORTE = (x = {}) => ({ id: 5, name: "punta a punta · todas las fases · 2/8", status: "completed", conclusion: "cancelled", steps: [PASO("Set up job"), PASO("Run node pruebas/correr.mjs --grupo regresion", "cancelled")], ...x });
    dr = decidirReintento({ run: R47({ conclusion: "cancelled" }), trabajos: [AL3(), CORTE(), { ...J("cortar al primer rojo de verdad (vigía de la corrida)"), conclusion: "cancelled" }, TUB()], registros: { [AL3().id]: reg47(), 5: regPruebas(["##[error]The operation was canceled."]) }, anotaciones: { 5: [{ annotation_level: "failure", message: "The run was canceled by @github-actions[bot]." }] }, repo: REP });
    ok(!dr.pedir && /sin la anotación del tope/.test(dr.motivo), `reintento: una corrida CORTADA al primer rojo (lo demás cancelado por el vigía) → no se pide aunque el primer rojo sea de red (${dr.motivo})`);
    ok(!decidirReintento({ run: R47({ conclusion: "cancelled" }), trabajos: tr1, registros: rg1, repo: REP }).pedir && /ningún trabajo pasó su tope/.test(decidirReintento({ run: R47({ conclusion: "cancelled" }), trabajos: tr1, registros: rg1, repo: REP }).motivo),
      "reintento: cancelada sin ningún trabajo cortado por su tope (la canceló otra cosa) → no se pide");
    // El cableado de las anotaciones: buscarEvidencia las lee del intento 1 (io.anotaciones) para el tope de tiempo.
    bz = await buscarEvidencia({ p: pruebasCab, rama, repo: REP, arbolHead: ARBOL, io: { ...ioB({ t1: tr202, regs1: rg202 }), anotaciones: (id) => (Number(id) === SEG().id ? TOPE : []) } });
    ok(bz.hallada?.id === 77 && bz.firmas?.[0]?.firma === FIRMA_TOPE, `cableado: --subir acepta el intento 2 de una corrida cancelada por el tope de la preparación leyendo las anotaciones del intento 1 (${bz.hallada ? "vale" : bz.motivos.join(" · ")})`);
    bz = await buscarEvidencia({ p: pruebasCab, rama, repo: REP, arbolHead: ARBOL, io: ioB({ t1: tr202, regs1: rg202 }) });
    ok(!bz.hallada && /anotación del tope/.test(bz.motivos.join()), "cableado: sin las anotaciones del intento 1, el tope de tiempo no se demuestra y el intento 2 no vale");
  }
  ok(evidenciaDelRegistro(reg()).ok && !evidenciaDelRegistro('EVIDENCIA {"sha":"x"}').ok && !evidenciaDelRegistro(reg(ev({ solo: ["--grupo"] }))).ok, "la línea EVIDENCIA se lee con la hora delante y se rechaza si le falta algo");
  // 24 nov (revisión de bc9a893) · Primer intento siempre, y los trabajos fijos presentes y en verde.
  ok(NO(E({ run: run({ run_attempt: 2 }) }), /intento 2/) && NO(E({ run: run({ run_attempt: undefined }) }), /intento/), "evidencia de un segundo intento de la corrida (volver a correr lo que falló) → FALTA (AG)");
  ok(NO(E({ registro: reg(ev({ intento: 2 })) }), /EVIDENCIA es del intento 2/) && NO(E({ registro: reg(ev({ intento: undefined })) }), /intento/), "una línea EVIDENCIA de otro intento → FALTA (AG)");
  for (const [que, re] of FIJOS_EVIDENCIA) {
    if (!NO(E({ trabajos: trabajos({ sin: re }) }), /tiene que haber uno, en verde/) || !NO(E({ trabajos: trabajos({ saltado: re }) }), /tiene que haber uno, en verde/)) ok(false, `evidencia sin «${que}», o con «${que}» saltado → FALTA`);
  }
  ok(FIJOS_EVIDENCIA.length >= 8 && NO(E({ trabajos: trabajos({ saltado: /^tipos · build · guardianes$/ }) }), /«tipos · build · guardianes»: 1 trabajo\(s\), terminó completed\/skipped/), "los trabajos fijos (tipos · build · guardianes, seguridad, la verificación, web) tienen que estar y en verde: ni saltados ni ausentes");
  // 24 nov (decisión AU) · El repaso corto tras una roja y la evidencia encadenada R1 (dirigida roja) + R2 (repaso en verde).
  {
    const SHA_A = s(7), ENT = (solo, fin = " · aprobar=no · medir=no") => `entradas: alcance=regresion · solo=«${solo}»${fin}`;
    const JJ = (name, conclusion = "success", extra = {}) => ({ id: jid++, name, status: "completed", conclusion, ...extra });
    const RES = (x) => `﻿2026-11-24T10:00:00.1Z 4/4 en verde\n2026-11-24T10:00:00.2Z RESULTADOS ${JSON.stringify({ inestables: [], completa: true, ...x })}`;
    const BASE1 = { 1: { pedidas: ["evt6c"], verdes: ["evt6c"], rojas: [] }, 2: { pedidas: ["adm7i"], verdes: [], rojas: ["adm7i"] }, 3: { pedidas: ["com5g"], verdes: ["com5g"], rojas: [] }, 4: { pedidas: ["rec1j"], verdes: ["rec1j"], rojas: [] } };
    // Una dirigida de 4 partes (alcance=regresion): los trabajos fijos y «al revés» en verde, dispositivos, confirmación y anchos saltados; por defecto
    // la parte 2 (adm7i) roja y la tubería roja.
    const dirig = ({ id = 70, sha = SHA_A, solo = "evt6c adm7i com5g rec1j", partes = BASE1, run: rx = {}, entradas, alrevesRojo = false, alrevesRes = null, cambiar = (js) => js, sinRegistro = [], registro = {}, difHead = ["apps/web/lib/eventos.ts"], intento1 } = {}) => {
      const regs = {};
      const js = [JJ("alcance (todo o solo documentos)", "success", { steps: [{ name: "Las pruebas de «solo» existen (antes de arrancar los carriles)" }, { name: entradas ?? ENT(solo) }] }),
        JJ("verificación · señal rápida (tipos · guardianes · textos)"), JJ("verificación · contratos (Stripe)"), JJ("verificación · imágenes y producción como código"), JJ("verificación · base real (migraciones)"),
        JJ("tipos · build · guardianes"), JJ("seguridad · Semgrep"), JJ("web · build una vez para todos los grupos"),
        ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => { const j = JJ(`punta a punta · al revés · ${i}/8`, alrevesRojo && i === 1 ? (typeof alrevesRojo === "string" ? alrevesRojo : "failure") : "success"); if (i === 1 && alrevesRes !== null) regs[j.id] = alrevesRes; return j; }),
        ...[1, 2, 3, 4].map((i) => { const p = partes[i] ?? { pedidas: [], verdes: [], rojas: [] }; const j = JJ(`punta a punta · todas las fases · ${i}/4`, p.conclusion ?? (p.rojas?.length ? "failure" : "success")); if (!sinRegistro.includes(i)) regs[j.id] = registro[i] ?? RES({ pedidas: p.pedidas, verdes: p.verdes, rojas: p.rojas, ...(p.r ?? {}) }); return j; }),
        JJ("dispositivo · ${{ matrix.id }}", "skipped"), JJ("confirmación · ${{ matrix.nombre }}", "skipped"), JJ("punta a punta · ancho ${{ matrix.id }}", "skipped"), JJ("la tubería (verde si todo lo que esta corrida pide salió en verde; el resumen dice qué no corr...", "failure")];
      return { run: { id, head_sha: sha, event: "workflow_dispatch", head_branch: rama, path: ".github/workflows/ci.yml", repository: { full_name: REP }, head_repository: { full_name: REP }, status: "completed", conclusion: "failure", run_attempt: 1, ...rx }, trabajos: cambiar(js), registros: regs, difHead, ...(intento1 ? { intento1 } : {}) };
    };
    const GUARDIANES_ROJO = (js) => js.map((j) => (j.name === "tipos · build · guardianes" ? { ...j, conclusion: "failure" } : j));
    const R2 = (solo = ["adm7i", "evt6c"], x = {}) => ({ run: run(x.run ?? {}), trabajos: x.trabajos ?? trabajos(), registro: reg(ev({ solo, entradas: { alcance: "regresion", partes: "4", solo: solo.join(" ") }, ...(x.ev ?? {}) })), arbolDeRun: ARBOL, difRunHead: [] });
    const TOT = [{ nombre: "evt6c", carril: "e2e" }, { nombre: "adm7i", carril: "e2e" }, { nombre: "com5g", carril: "e2e" }, { nombre: "rec1j", carril: "e2e" }, { nombre: "alreves9vd", carril: "alreves" }];
    const DA = [{ nombre: "evt6c", carril: "e2e", por: ["nombra lib/eventos.ts"] }];
    const ARREGLO = ["apps/web/lib/eventos.ts"];
    const C = (x = {}) => evaluarCadena({ r1: dirig(), r2: R2(), intermedias: [], rama, repo: REP, arbolHead: ARBOL, arbolDeRun: ARBOL, difRunHead: [], aEsAncestro: true, difAHead: ARREGLO, propuestaTotal: TOT, propuestaDesdeA: DA, completa: false, ...x });
    ok(C().ok, `cadena: dirigida roja R1 + repaso R2 en verde con las rojas de R1 y la propuesta desde A (las verdes de R1 cubren el resto) → vale (${m(C())})`);
    const a0 = analizarDirigida({ ...dirig(), rama, repo: REP });
    ok(a0.ok && a0.rojas.join() === "adm7i" && a0.verdes.sort().join() === "com5g,evt6c,rec1j" && a0.solo.length === 4, "R1: de los registros de sus partes salen lo pedido, las verdes y las rojas");
    // 24 nov · «todas las fases» corre solo las de punta a punta de «solo» (--sin-alreves): una suite al revés de «solo» la cubre su carril entero.
    const conAl = dirig({ solo: "evt6c adm7i com5g rec1j alreves9vd" });
    ok(analizarDirigida({ ...conAl, rama, repo: REP, alreves: ["alreves9vd"] }).ok && C({ r1: { ...conAl, alreves: ["alreves9vd"] } }).ok, "R1: una suite al revés de «solo» que ninguna parte pidió vale si el catálogo del commit de R1 dice que es al revés (la cubre su carril, en verde)");
    ok(NO(analizarDirigida({ ...conAl, rama, repo: REP }), /no es «solo».*alreves9vd.*sin el catálogo/) && NO(C({ r1: conAl }), /no es «solo».*alreves9vd/), "R1: sin el catálogo del commit de R1, un nombre de «solo» que no pidió ninguna parte → FALTA");
    ok(NO(analizarDirigida({ ...conAl, rama, repo: REP, alreves: ["otra9x"] }), /no es «solo».*alreves9vd/), "R1: un nombre de «solo» que no es al revés en el catálogo de R1 y no lo pidió ninguna parte → FALTA");
    ok(NO(analizarDirigida({ ...dirig({ solo: "evt6c adm7i com5g rec1j alreves9vd", partes: { ...BASE1, 1: { pedidas: ["evt6c", "alreves9vd"], verdes: ["evt6c", "alreves9vd"], rojas: [] } } }), rama, repo: REP, alreves: ["alreves9vd"] }), /corrió pruebas al revés.*alreves9vd/), "R1: una suite al revés corrida en «todas las fases» (sin --sin-alreves) → FALTA");
    ok(NO(C({ r1: { ...conAl, alreves: ["alreves9vd"], trabajos: conAl.trabajos.map((j) => (/al revés · 2\/8/.test(j.name) ? { ...j, conclusion: "failure" } : j)) } }), /«punta a punta · al revés · 2\/8» \(rojo\): sin la línea RESULTADOS/), "R1 con una al revés en «solo» y su carril rojo SIN su línea RESULTADOS → no hay repaso");
    ok(NO(C({ r1: dirig({ run: { conclusion: "success" } }) }), /ROJA/), "cadena: R1 en verde → no hay repaso (R1 es una dirigida ROJA)");
    ok(NO(C({ r1: dirig({ run: { head_branch: "otra" } }) }), /de la rama otra/) && NO(C({ r1: dirig({ run: { repository: { full_name: "x/y" } } }) }), /otro repositorio/) && NO(C({ r1: dirig({ run: { path: ".github/workflows/otro.yml" } }) }), /flujo/), "cadena: R1 de otra rama, otro repo u otro flujo → FALTA");
    ok(NO(C({ r1: dirig({ run: { event: "push" } }) }), /evento push/) && NO(C({ r1: dirig({ run: { run_attempt: 2 } }) }), /intento 2/), "cadena: R1 que no es a mano, o de otro intento → FALTA");
    ok(NO(C({ aEsAncestro: false }), /no es ancestro de HEAD/), "cadena: el commit A de R1 no es ancestro de HEAD → FALTA");
    ok(NO(C({ r1: dirig({ sinRegistro: [2] }) }), /rojo.*sin la línea RESULTADOS/), "cadena: un trabajo de pruebas rojo sin RESULTADOS → FALTA (no se sabe qué falló)");
    ok(NO(C({ r1: dirig({ sinRegistro: [3] }) }), /verde.*sin la línea RESULTADOS/), "cadena: un trabajo de pruebas verde sin RESULTADOS → FALTA (sus verdes no se pueden contar)");
    ok(NO(C({ r1: dirig({ partes: { ...BASE1, 2: { ...BASE1[2], r: { completa: false } } } }) }), /completa:false/), "cadena: RESULTADOS con completa:false → FALTA");
    ok(NO(C({ r1: dirig({ partes: { ...BASE1, 4: { ...BASE1[4], conclusion: "cancelled" } } }) }), /cancelled/) && NO(C({ r1: dirig({ partes: { ...BASE1, 4: { ...BASE1[4], conclusion: "skipped" } } }) }), /skipped/), "cadena: un trabajo de pruebas cancelado o saltado → FALTA");
    ok(NO(C({ r1: dirig({ cambiar: (js) => js.filter((j) => !/todas las fases · 3\/4/.test(j.name)) }) }), /parte/), "cadena: a R1 le falta una parte de la punta a punta → FALTA");
    ok(NO(C({ r1: dirig({ registro: { 2: RES({ pedidas: ["adm7i"], verdes: [], rojas: ["adm7i"] }) + "\n" + RES({ pedidas: ["adm7i"], verdes: ["adm7i"], rojas: [] }) } }) }), /2 líneas RESULTADOS/), "cadena: dos líneas RESULTADOS en un registro → FALTA");
    ok(NO(C({ r1: dirig({ partes: { ...BASE1, 2: { ...BASE1[2], rojas: [], verdes: ["adm7i"], conclusion: "failure" } } }) }), /sin ninguna prueba roja con nombre/), "cadena: un trabajo de pruebas rojo sin ninguna roja en RESULTADOS → FALTA");
    ok(NO(C({ r1: dirig({ partes: { ...BASE1, 1: { pedidas: ["evt6c"], verdes: [], rojas: ["evt6c"], conclusion: "success" } } }) }), /en verde con rojas en RESULTADOS/), "cadena: una parte VERDE de R1 cuyo RESULTADOS trae rojas → FALTA (no es coherente)");
    ok(NO(C({ r1: dirig({ entradas: "entradas: alcance=todo · solo=«evt6c adm7i com5g rec1j» · aprobar=no · medir=no" }) }), /no es una dirigida/) && NO(C({ r1: dirig({ entradas: ENT("") }) }), /no es una dirigida/), "cadena: R1 con alcance=todo o sin «solo» → no es una dirigida");
    ok(NO(C({ r1: dirig({ cambiar: (js) => js.map((j) => (/^dispositivo/.test(j.name) ? { ...j, name: "dispositivo · pixel", conclusion: "failure" } : j)) }) }), /corrió «dispositivo/), "cadena: en R1 corrió un dispositivo (no es una dirigida de esta herramienta) → FALTA");
    ok(C({ r1: dirig({ entradas: ENT("evt6c adm7i com5g re", "") }) }).ok && NO(C({ r1: dirig({ entradas: ENT("evt6c adm7i com5g zz9otra") }) }), /no es «solo»/), "cadena: «solo» de las entradas cortado vale (sin el último nombre); uno que no coincide con lo pedido → FALTA");
    // 24 nov (revisión de bc9a893) · R1 falló SOLO por pruebas con nombre: lo demás, en verde (la letra de AU).
    ok(NO(C({ r1: dirig({ alrevesRojo: true }) }), /«punta a punta · al revés · 1\/8» \(rojo\): sin la línea RESULTADOS/), "cadena: «al revés» rojo en R1 sin su línea RESULTADOS → no hay repaso (no se sabe qué falló)");
    ok(NO(C({ r1: dirig({ cambiar: (js) => js.map((j) => (/^verificación · contratos/.test(j.name) ? { ...j, conclusion: "failure" } : j)) }) }), /no falló solo por pruebas con nombre/)
      && NO(C({ r1: dirig({ cambiar: (js) => js.filter((j) => !/^seguridad /.test(j.name)) }) }), /no falló solo por pruebas con nombre: «seguridad»: 0 trabajo/), "cadena: en R1 un trabajo que no es de pruebas rojo, o un trabajo fijo que falta → FALTA");
    ok(NO(C({ r2: R2(["evt6c"]) }), /no repite las rojas de R1.*adm7i/), "cadena: R2 que no incluye una roja de R1 → FALTA");
    ok(NO(C({ r1: dirig({ partes: { ...BASE1, 3: { pedidas: ["com5g"], verdes: [], rojas: ["com5g"] } } }) }), /no repite las rojas.*com5g/), "cadena: una prueba roja en R1 que no está en R2 no cuenta como cubierta → FALTA");
    ok(NO(C({ r1: dirig({ partes: { ...BASE1, 1: { ...BASE1[1], r: { inestables: ["evt6c"] } } } }), r2: R2(["adm7i"]), propuestaDesdeA: [] }), /no repite las rojas.*evt6c/), "cadena: una inestable de R1 también tiene que repetirse en R2 (más estricto que «rojas»)");
    ok(NO(C({ r2: R2(["adm7i"]) }), /propuesta desde el commit de R1 \(A\.\.HEAD\).*evt6c/), "cadena: R2 que no incluye la propuesta A..HEAD → FALTA");
    ok(NO(C({ propuestaTotal: [...TOT, { nombre: "pag9x", carril: "e2e" }] }), /no se cubre la propuesta de la entrega.*pag9x/), "cadena: una prueba de la propuesta de la entrega que no salió en verde en R1 ni corrió en R2 → FALTA");
    ok(NO(C({ arbolHead: s(5), difRunHead: ["apps/web/lib/eventos.ts"] }), /R2: es de otro árbol/), "cadena: R2 de otro árbol → FALTA");
    ok(NO(C({ r2: R2(undefined, { trabajos: trabajos({ rojo: /^la tubería / }) }) }), /R2:/) && NO(C({ r2: R2(undefined, { run: { conclusion: "failure" } }) }), /R2:/) && NO(C({ r2: R2(undefined, { trabajos: trabajos({ sin: /^punta a punta · al revés · 2\/8/ }) }) }), /al revés/), "cadena: R2 que no pasa lo de siempre (corrida o tubería no verde, «al revés» no entero) → FALTA");
    ok(NO(C({ r2: R2(undefined, { trabajos: trabajos({ sin: /^punta a punta · todas las fases · 2\/4/ }) }) }), /R2: la punta a punta no corrió entera/), "cadena: a R2 le falta una parte de «todas las fases» → FALTA (sus pruebas no corrieron todas)");
    ok(NO(C({ r2: R2(undefined, { run: { run_attempt: 2 } }) }), /R2: es el intento 2/) && NO(C({ r2: R2(undefined, { ev: { intento: 2 } }) }), /R2: la línea EVIDENCIA es del intento 2/), "cadena: R2 de un segundo intento (la corrida o su EVIDENCIA) → FALTA (AG)");
    // 3 dic (punto 5) · R2 en su intento 2 vale solo con su intento 1 caído SOLO por la infraestructura (lo que buscarEvidencia lee y le pasa).
    {
      const deRed = { ok: true, firmas: [{ trabajo: "punta a punta · todas las fases · 1/4", paso: "Run actions/download-artifact@v4", firma: FIRMAS_INFRA[0][0], texto: "Unable to make request: ECONNRESET" }] };
      const r2b = (reintento) => ({ ...R2(undefined, { run: { run_attempt: 2 }, ev: { intento: 2 } }), reintento });
      ok(C({ r2: r2b(deRed) }).ok && NO(C({ r2: r2b(null) }), /R2: es el intento 2/) && NO(C({ r2: r2b({ ok: false, motivo: "una roja de pruebas" }) }), /R2: es el intento 2/),
        "cadena: R2 en su intento 2 vale con el intento 1 caído solo por la red (reintento); sin él, o con una roja de pruebas en el intento 1 → FALTA");
    }
    ok(NO(C({ r2: R2(undefined, { run: { id: 60 } , ev: { corrida: 60 } }) }), /no es posterior a R1/), "cadena: R2 anterior a R1 → FALTA");
    ok(NO(C({ completa: true }), /\.github/), "cadena: la entrega toca .github/ (completa) → la cadena no vale");
    // Lo que cambió entre A y HEAD: sin arreglo no hay repaso, y con herramientas del CI tampoco.
    ok(NO(C({ difAHead: [".github/workflows/ci.yml", "apps/web/lib/eventos.ts"] }), /herramientas del CI/) && NO(C({ difAHead: ["guardianes/run.mjs", "apps/web/lib/eventos.ts"] }), /herramientas del CI/)
      && NO(C({ difAHead: ["pruebas/lib/arbol.cjs"] }), /herramientas del CI/) && NO(C({ difAHead: ["scripts/ci/subir.mjs"] }), /herramientas del CI/), "cadena: .github/ (o cualquier herramienta del CI: guardianes, pruebas/lib, scripts/ci) cambiado entre A y HEAD → la cadena no vale");
    ok(NO(C({ difAHead: [] }), /sin arreglo no hay repaso/) && NO(C({ difAHead: [D0, D1] }), /sin arreglo no hay repaso/) && NO(C({ difAHead: null }), /sin la lista/), "cadena: sin arreglo (A y HEAD con el mismo árbol, o solo documentos de trabajo) → no vale: una roja dos veces es roja (AG)");
    // Un solo eslabón: R0 (dirigida grande, roja) → Rm (repaso rojo) → R2. Con R0 como R1 y Rm como intermedia, vale si R2 repite las rojas de Rm;
    // con Rm como R1 (repaso de repaso) las verdes de R0 no cuentan y la entrega no queda cubierta.
    const Rm = (rojas = ["adm7i"], x = {}) => dirig({ id: 72, solo: "adm7i com5g", partes: { 1: { pedidas: ["adm7i"], verdes: rojas.includes("adm7i") ? [] : ["adm7i"], rojas: rojas.filter((y) => y === "adm7i") }, 2: { pedidas: ["com5g"], verdes: rojas.includes("com5g") ? [] : ["com5g"], rojas: rojas.filter((y) => y === "com5g") } }, ...x });
    ok(C({ intermedias: [Rm()] }).ok, `cadena: R1 → repaso rojo → R2 que repite las rojas de los dos → vale (${m(C({ intermedias: [Rm()] }))})`);
    ok(NO(C({ intermedias: [Rm(["com5g"])] }), /no repite las rojas.*com5g/), "cadena: una roja del repaso rojo intermedio que no está en R2 → FALTA");
    ok(NO(C({ r1: Rm(), intermedias: [] }), /no se cubre la propuesta de la entrega/), "cadena de dos eslabones (repaso de repaso: R1 = el repaso rojo) → las verdes de la dirigida anterior no cuentan → FALTA");
    ok(NO(C({ intermedias: [dirig({ id: 73, solo: "adm7i", partes: { 1: { pedidas: ["adm7i"], verdes: [], rojas: ["adm7i"] } }, sinRegistro: [1] })] }), /no verde entre R1 y R2.*no se sabe/), "cadena: una corrida roja entre R1 y R2 sin RESULTADOS en un trabajo de pruebas → FALTA");
    ok(C({ intermedias: [dirig({ id: 73, run: { head_branch: "otra" }, solo: "adm7i com5g", partes: { 1: { pedidas: ["com5g"], verdes: [], rojas: ["com5g"] } } })] }).ok && C({ intermedias: [dirig({ id: 80, partes: { 1: { pedidas: ["com5g"], verdes: [], rojas: ["com5g"] } } })] }).ok, "cadena: una roja de otra rama, o posterior a R2, no se suma");
    // 24 nov (revisión de bc9a893) · Cuenta TODA corrida de la rama entre R1 y R2 que no terminó en verde, de cualquier evento.
    const una = (id, parte, x = {}) => dirig({ id, solo: parte.pedidas.join(" "), partes: { 1: parte }, ...x });
    ok(NO(C({ intermedias: [una(73, { pedidas: ["com5g", "rec1j"], verdes: [], rojas: ["com5g"], conclusion: "cancelled", r: { completa: false } }, { run: { conclusion: "cancelled" } })] }), /no repite las rojas.*com5g/), "cadena: una corrida CANCELADA entre R1 y R2 suma las rojas de sus partes con RESULTADOS → R2 sin ellas, FALTA");
    // 3 dic · Una CANCELADA cuya cabeza no es HEAD y cuya parte se canceló antes de arrancar (sin RESULTADOS) ya no obliga a la dirigida entera; con la misma cabeza que HEAD, sin saber la diferencia
    // o con solo documentos de diferencia sigue estricta; una parte que terminó sin RESULTADOS (verde o roja) o una corrida roja (no cancelada) también.
    const cancSin = (difHead, extra = {}) => una(73, { pedidas: ["com5g"], verdes: [], rojas: [], conclusion: "cancelled" }, { run: { conclusion: "cancelled" }, sinRegistro: [1], ...(difHead === undefined ? {} : { difHead }), ...extra });
    ok(C({ intermedias: [cancSin()] }).ok, "cadena: una CANCELADA de otra cabeza con su parte cancelada sin RESULTADOS (no corrió nada) → ya no obliga a la dirigida entera");
    ok(NO(C({ intermedias: [cancSin([])] }), /no verde entre R1 y R2.*no se sabe/) && NO(C({ intermedias: [cancSin(null)] }), /no verde entre R1 y R2.*no se sabe/) && NO(C({ intermedias: [cancSin([[...DOCUMENTOS][0]])] }), /no verde entre R1 y R2.*no se sabe/), "cadena: la misma CANCELADA con la cabeza de HEAD (sin diferencia, solo documentos o sin saberla) sigue estricta");
    // 3 dic · El motivo de una excepción nunca se corta en la línea del registro (antes: la primera línea y 100–200 caracteres).
    {
      const largo = "x".repeat(450), m1 = motivoDe(Object.assign(new Error("Command failed: docker rm -f c\nError response: " + largo + "\nel motivo de verdad al final"), {}));
      ok(m1.includes(largo) && m1.endsWith("el motivo de verdad al final") && !m1.includes("\n") && m1.startsWith("Command failed: docker rm -f c ⏎ Error response"), "motivoDe: el mensaje entero (más de 200 caracteres y varias líneas) en una sola línea, sin cortar nada");
      ok(motivoDe(Object.assign(new Error("Command failed"), { stderr: Buffer.from("fatal: sin espacio en disco\n") })) === "fatal: sin espacio en disco" && motivoDe("texto") === "texto" && motivoDe(null) === "sin texto", "motivoDe: con stderr gana el stderr (Buffer o texto); un texto suelto, o nada, también");
      const dir = mkdtempSync(join(tmpdir(), "motivo-")), enorme = "y".repeat(TOPE_MOTIVO + 500) + "FIN", m2 = motivoDe(enorme, { dir });
      const f = /en (\S+\.log)\)$/.exec(m2)?.[1];
      ok(m2.length < enorme.length && f && readFileSync(f, "utf8").trim() === enorme && /texto completo, \d+ caracteres/.test(m2), "motivoDe: solo un volcado enorme se corta, y el texto COMPLETO queda en un archivo cuya ruta va en la misma línea");
      rmSync(dir, { recursive: true, force: true });
    }
    ok(NO(C({ intermedias: [una(73, { pedidas: ["com5g"], verdes: ["com5g"], rojas: [], conclusion: "success" }, { run: { conclusion: "cancelled" }, sinRegistro: [1] })] }), /no verde entre R1 y R2.*no se sabe/), "cadena: una parte que terminó (no cancelada) sin RESULTADOS dentro de una cancelada → FALTA");
    ok(NO(C({ intermedias: [una(73, { pedidas: ["com5g", "rec1j"], verdes: [], rojas: ["com5g"], conclusion: "cancelled", r: { completa: false } }, { run: { conclusion: "cancelled" } })] }), /no repite las rojas.*com5g/), "cadena: una CANCELADA de otra cabeza con RESULTADOS sigue sumando sus rojas");
    ok(NO(C({ intermedias: [una(73, { pedidas: ["com5g"], verdes: [], rojas: ["com5g"] }, { run: { event: "pull_request" } })] }), /no repite las rojas.*com5g/) && NO(C({ intermedias: [una(73, { pedidas: ["com5g"], verdes: [], rojas: ["com5g"] }, { run: { conclusion: "timed_out" } })] }), /no repite las rojas.*com5g/), "cadena: una corrida roja de otro evento (pull_request) o fuera de tiempo entre R1 y R2 también suma sus rojas");
    ok(NO(C({ intermedias: [una(73, { pedidas: ["com5g"], verdes: ["com5g"], rojas: [] }, { run: { status: "in_progress", conclusion: null } })] }), /todavía no terminó/), "cadena: una corrida de la rama entre R1 y R2 que todavía no terminó → FALTA (no se sabe qué va a decir)");
    ok(NO(C({ intermedias: [una(73, { pedidas: ["com5g", "rec1j"], verdes: ["com5g", "rec1j"], rojas: [], r: { inestables: ["rec1j"] } }, { run: { conclusion: "cancelled" } })] }), /no repite las rojas.*rec1j/), "cadena: las inestables de una corrida intermedia también tienen que repetirse en R2");
    ok(NO(C({ intermedias: [una(73, { pedidas: ["com5g"], verdes: ["com5g"], rojas: [], conclusion: "failure" })] }), /rojo sin ninguna prueba roja con nombre/), "cadena: una parte ROJA de una intermedia sin ninguna roja en RESULTADOS → FALTA (no se sabe qué falló)");
    ok(intermediasDe([{ id: 71, path: ".github/workflows/ci.yml", repository: { full_name: REP }, head_branch: rama, event: "schedule", status: "completed", conclusion: "success", run_attempt: 1 }, { id: 72, path: ".github/workflows/ci.yml", repository: { full_name: REP }, head_branch: rama, event: "schedule", status: "completed", conclusion: "startup_failure" }], { r1: { id: 70 }, r2: { id: 77 }, rama, repo: REP }).map((r) => r.id).join() === "72", "las intermedias: toda corrida de la rama entre R1 y R2 que no terminó en verde (cualquier conclusión y evento); las verdes no");
    // 24 nov (revisión de bfa43c3) · Sin arreglo después de una roja intermedia tampoco hay cadena; una corrida que se volvió a correr hasta el verde
    // no se vuelve verde (cuentan las rojas de su primer intento); y una R1 roja solo por la tubería no tiene roja con nombre.
    ok(NO(C({ intermedias: [Rm(["adm7i"], { difHead: [] })] }), /ya salió roja con el mismo árbol que HEAD/) && NO(C({ intermedias: [Rm(["adm7i"], { difHead: [D0] })] }), /ya salió roja con el mismo árbol que HEAD/)
      && NO(C({ intermedias: [Rm(["adm7i"], { difHead: null })] }), /no sé qué cambió entre ella y HEAD/), "cadena: un repaso rojo entre R1 y R2 con el mismo árbol que HEAD (o solo documentos de diferencia) → FALTA: sin arreglo no hay cadena (AG)");
    ok(C({ intermedias: [una(73, { pedidas: ["com5g"], verdes: ["com5g"], rojas: [] }, { run: { conclusion: "cancelled" }, difHead: [] })] }).ok, "cadena: una intermedia sin rojas (cancelada) con el mismo árbol que HEAD no frena la cadena");
    const reint = (x = {}) => una(73, { pedidas: ["com5g"], verdes: ["com5g"], rojas: [] }, { run: { conclusion: "success", run_attempt: 2 }, ...x });
    const prim = (rojas) => { const d = una(73, { pedidas: ["com5g"], verdes: rojas.length ? [] : ["com5g"], rojas }); return { trabajos: d.trabajos, registros: d.registros }; };
    ok(intermediasDe([reint().run], { r1: { id: 70 }, r2: { id: 77 }, rama, repo: REP }).length === 1, "las intermedias: una corrida que se volvió a correr hasta el verde (intento 2) cuenta como no verde");
    ok(NO(C({ intermedias: [reint({ intento1: prim(["com5g"]) })] }), /no repite las rojas.*com5g/) && C({ r2: R2(["adm7i", "evt6c", "com5g"]), intermedias: [reint({ intento1: prim(["com5g"]) })] }).ok, "cadena: las rojas del PRIMER intento de una corrida que se volvió a correr hasta el verde tienen que repetirse en R2");
    ok(NO(C({ intermedias: [reint()] }), /no puedo leer su primer intento/), "cadena: una corrida que se volvió a correr, sin poder leer su primer intento → FALTA");
    const soloTuberia = () => dirig({ partes: { ...BASE1, 2: { pedidas: ["adm7i"], verdes: ["adm7i"], rojas: [], r: { inestables: ["adm7i"] } } } });
    ok(NO(C({ r1: soloTuberia() }), /R1 no tiene ninguna prueba roja con nombre/), "cadena: R1 roja solo por la tubería (inestables, sin una roja con nombre) → no hay cadena");
    const Li = listaDelRepaso({ r1: { rojas: ["adm7i"], inestables: ["rec1j"], verdes: ["rec1j", "com5g", "evt6c"] }, desdeA: [], total: [] });
    ok(Li.map((t) => t.nombre).join() === "adm7i,rec1j" && Li[1].por.includes("inestable en R1"), "la lista del repaso lleva también las inestables de R1");
    // La lista del repaso y la cadena casan: lo que lanza --repaso es lo que --subir acepta.
    const L = listaDelRepaso({ r1: a0, extra: ["zz1x"], desdeA: DA, total: [...TOT, { nombre: "pag9x", carril: "e2e" }] });
    ok(L.map((t) => t.nombre).join() === "adm7i,zz1x,evt6c,pag9x" && L.find((t) => t.nombre === "pag9x").por.join().includes("no salió en verde en R1"), `la lista del repaso: rojas, rojas posteriores, propuesta desde A y lo de la entrega que no salió en verde en R1 (${L.map((t) => t.nombre).join(" ")})`);
    ok(C({ r2: R2(L.map((t) => t.nombre)), propuestaTotal: [...TOT, { nombre: "pag9x", carril: "e2e" }] }).ok, "la lista del repaso en verde (R2) es evidencia encadenada para --subir");
    // La línea RESULTADOS.
    ok(resultadosDelRegistro(RES({ pedidas: ["a1x"], verdes: ["a1x"], rojas: [] })).ok && !resultadosDelRegistro("RESULTADOS {").ok && !resultadosDelRegistro(RES({ pedidas: ["a1x"], verdes: ["a1x"], rojas: ["a1x"] })).ok
      && !resultadosDelRegistro(RES({ pedidas: ["a1x"], verdes: [], rojas: [] })).ok && resultadosDelRegistro(RES({ pedidas: ["a1x"], verdes: [], rojas: [], completa: false })).ok && !resultadosDelRegistro(RES({ pedidas: ["--x"], verdes: [], rojas: [] })).ok,
    "la línea RESULTADOS se lee con la hora delante y se rechaza si no es coherente (una prueba verde y roja, completa sin resultado, un nombre raro)");
    ok(esTrabajoDePruebas({ name: "punta a punta · todas las fases · 2/4" }) && esTrabajoDePruebas({ name: "punta a punta · ancho iphone-se · 1/8" }) && !esTrabajoDePruebas({ name: "punta a punta · al revés · 1/8" }) && !esTrabajoDePruebas({ name: "tipos · build · guardianes" }), "trabajos de pruebas: los que miran «solo» (todas las fases, anchos) y los que en una dirigida quedan saltados; «al revés» y la verificación no");
    // 24 nov (revisión de bc9a893) · El cableado de cmdSubir y cmdRepaso (buscarEvidencia, armarCadena, prepararRepaso) con un io de mentira: lo que
    // la API y git dirían, y nada más. Cada caso cambia UNA respuesta del io y la cadena o el repaso tienen que darse cuenta.
    const mundo = ({ cargas, ancestro = true, difA = ARREGLO, desdeA = DA, total = TOT, sinCommit = [], difs = {}, intentos = {}, ocultar = [], completaEnMain = false }) => {
      const porId = new Map(cargas.map((c) => [Number(c.run.id), c])), regs = {};
      for (const c of cargas) {
        Object.assign(regs, c.registros ?? {});
        const tub = c.trabajos.find((j) => /^la tubería /.test(j.name));
        if (c.registro !== undefined && tub) regs[tub.id] = c.registro;
      }
      for (const c of Object.values(intentos)) Object.assign(regs, c.registros ?? {});
      const corridas = [...cargas].map((c) => c.run).filter((r) => !ocultar.includes(Number(r.id))).sort((a, b) => Number(b.id) - Number(a.id));
      return {
        llamadas: [],
        corrida(id) { return porId.get(Number(id))?.run; },
        corridas() { return corridas; },
        trabajos(id) { return porId.get(Number(id))?.trabajos ?? []; },
        trabajosIntento(id, n) { const c = intentos[Number(id)]; if (!c || n !== 1) throw new Error("sin ese intento"); return c.trabajos; },
        registro(id) { if (!(id in regs)) throw new Error("sin registro"); return regs[id]; },
        tenerCommit(sha) { return !sinCommit.includes(sha); },
        arbol(sha) { return sha === SHA_RUN ? ARBOL : s(9); },
        difNombres(a) { return a in difs ? difs[a] : a === SHA_A ? difA : []; },
        esAncestro() { return ancestro; },
        alreves(sha) { return sinCommit.includes(sha) ? null : ["alreves9vd"]; },
        planear(base, mas = []) { this.llamadas.push(base); return { d: { pruebas: base === "origin/main" ? total : base === SHA_A ? [...desdeA, ...mas.map((n) => ({ nombre: n, carril: "e2e", por: ["--mas"] }))] : [], errores: [] }, ex: { corrida: base === "origin/main" && completaEnMain ? "completa" : "dirigida" } }; },
      };
    };
    const plan = (x = {}) => ({ d: { pruebas: x.total ?? TOT }, ex: { corrida: x.corrida ?? "dirigida" } });
    const B = async (x = {}) => buscarEvidencia({ p: plan(x), rama, repo: REP, arbolHead: ARBOL, io: mundo({ cargas: [dirig(), R2()], ...x }) });
    let b = await B();
    ok(!b.hallada && b.cadena?.r1.id === 70 && b.cadena?.r2.id === 77, `cableado: --subir encuentra la cadena R1 (70) + R2 (77) con lo que dicen la API y git (${b.cadena ? "vale" : b.motivosCadena.join(" · ")})`);
    // 4 dic (decisión BE) · La evidencia directa es una corrida COMPLETA: una dirigida verde con «solo» que cubre toda la propuesta ya no vale sola;
    // la completa del mismo árbol sí; y R1 puede ser la dirigida completa (alcance=todo, sin «solo», con sus 9 dispositivos en verde).
    {
      const DSP9 = ["iphone-se", "iphone-15", "iphone-15-pro-max", "pixel", "galaxy", "ipad", "escritorio-1024", "escritorio-1280", "escritorio-1440"];
      const soloTodo = R2(TOT.filter((t) => t.carril === "e2e").map((t) => t.nombre));
      b = await buscarEvidencia({ p: plan(), rama, repo: REP, arbolHead: ARBOL, io: mundo({ cargas: [soloTodo] }) });
      ok(!b.hallada && /corrida COMPLETA/.test(b.motivos.join()), `BE: una dirigida verde con «solo» que cubre toda la propuesta ya no es evidencia sola (${b.hallada ? "la aceptó" : b.motivos.join(" · ").slice(0, 120)})`);
      const completaV = { run: run(), trabajos: trabajos({ completa: true }), registro: reg(ev({ solo: "todas", entradas: { alcance: "todo", partes: "12", solo: "" } })), arbolDeRun: ARBOL, difRunHead: [] };
      b = await buscarEvidencia({ p: plan(), rama, repo: REP, arbolHead: ARBOL, io: mundo({ cargas: [completaV] }) });
      ok(b.hallada?.id === 77, `BE: la corrida COMPLETA verde del mismo árbol, primer intento → es la evidencia (${b.hallada ? "vale" : b.motivos.join(" · ").slice(0, 160)})`);
      b = await buscarEvidencia({ p: plan(), rama, repo: REP, arbolHead: ARBOL, io: mundo({ cargas: [{ ...completaV, trabajos: trabajos({ completa: true, sin: /^dispositivo · pixel$/ }) }] }) });
      ok(!b.hallada && /dispositivo · pixel/.test(b.motivos.join()), "BE: una «completa» a la que le falta un dispositivo no es evidencia");
      b = await buscarEvidencia({ p: plan(), rama, repo: REP, arbolHead: ARBOL, io: mundo({ cargas: [{ ...completaV, run: run({ run_attempt: 2 }) }] }) });
      ok(!b.hallada && /intento 2/.test(b.motivos.join()), "BE: la completa en su intento 2 sin un intento 1 caído solo por la red → no es evidencia");
      const ENTC = "entradas: alcance=todo · solo=«» · aprobar=no · medir=no";
      const dComp = (x = {}) => dirig({ entradas: ENTC, cambiar: (js) => [...js.filter((j) => !/^dispositivo /.test(j.name)), ...DSP9.map((d) => JJ(`dispositivo · ${d}`, x.dispRojo === d ? "failure" : "success"))].filter((j) => !(x.sinDisp && j.name === `dispositivo · ${x.sinDisp}`)), ...x });
      const aC = analizarDirigida({ ...dComp(), rama, repo: REP });
      ok(aC.ok && aC.rojas.join() === "adm7i" && aC.verdes.sort().join() === "com5g,evt6c,rec1j", `BE: R1 puede ser la dirigida completa (alcance=todo, sin «solo», dispositivos en verde) → sus rojas y sus verdes (${aC.ok ? "vale" : aC.motivo})`);
      ok(NO(analizarDirigida({ ...dComp({ dispRojo: "galaxy" }), rama, repo: REP }), /no falló solo por pruebas con nombre: «dispositivo · galaxy»/) && NO(analizarDirigida({ ...dComp({ sinDisp: "ipad" }), rama, repo: REP }), /«dispositivo · ipad» no está/),
        "BE: R1 completa con un dispositivo rojo o ausente → no hay repaso");
      ok(NO(analizarDirigida({ ...dirig({ entradas: ENTC }), rama, repo: REP }), /dispositivo · iphone-se/) && NO(analizarDirigida({ ...dirig({ entradas: "entradas: alcance=todo · solo=«" }), rama, repo: REP }), /no es una dirigida/)
        && NO(analizarDirigida({ ...dirig({ entradas: "entradas: alcance=pantallas · solo=«» · aprobar=no · medir=no" }), rama, repo: REP }), /no es una dirigida/), "BE: alcance=todo sin sus dispositivos, con las entradas cortadas o alcance=pantallas → no es R1");
      b = await B({ cargas: [dComp(), R2()] });
      ok(!b.hallada && b.cadena?.r1.id === 70, `BE: la cadena acepta la dirigida completa roja como R1 + el repaso en verde (${b.cadena ? "vale" : b.motivosCadena.join(" · ").slice(0, 160)})`);
      const oc = ordenCompleta({ rama, repo: REP });
      ok(oc?.join(" ") === `workflow run ci.yml --repo ${REP} --ref ${rama} -f alcance=todo -f partes=${PARTES_DIRIGIDA}` && !oc.some((x) => /^solo=/.test(x)) && ordenCompleta({ rama: "" }) === null, "BE: --dirigida lanza la corrida COMPLETA (alcance=todo, sin «solo», en PARTES_DIRIGIDA partes)");
      const T40 = "c".repeat(40), conReuso = [{ name: "alcance (todo o solo documentos)", conclusion: "success", steps: [{ name: `reuso: corrida 4321 · árbol ${T40}` }] }, { name: "punta a punta · al revés · 1/8", conclusion: "skipped" }];
      ok(/reusa la corrida 4321 \(mismo árbol cccccccccccc\)/.test(avisoSoloDocumentos(conReuso)) && /solo documentos/.test(avisoSoloDocumentos([conReuso[1]])), "BE: --vigilar dice de dónde sale el verde de un push que reusó (no lo confunde con uno de solo documentos)");
      // 9 dic · Decisión BF · esperar-imagenes acepta «imágenes» saltada solo por un reuso de verdad del mismo árbol con imágenes en verde.
      {
        const TA = "a".repeat(40), TB = "b".repeat(40), SR = "e".repeat(40), runM = { id: 48238231575 };
        const salt = { name: "verificación · imágenes y producción como código", status: "completed", conclusion: "skipped" };
        const alc = (paso) => [{ name: "alcance (todo o solo documentos)", conclusion: "success", steps: [{ name: paso }] }, salt];
        const imgR = (c) => [{ name: "alcance (todo o solo documentos)", conclusion: "success" }, { name: "verificación · imágenes y producción como código", status: "completed", conclusion: c }];
        const io = (o = {}) => ({ corrida: (id) => o.corrida ? o.corrida(id) : { id: Number(id), head_sha: SR }, arbolDe: (sha) => o.arbolDe ? o.arbolDe(sha) : (sha === SR ? TA : "0".repeat(40)), trabajos1: (id) => o.trabajos1 ? o.trabajos1(id) : imgR("success") });
        const IV = (o) => imagenesValen({ run: runM, img: salt, trabajos: alc(`reuso: corrida 48234728031 · árbol ${TA}`), arbolHead: TA, io: io(), ...o });
        const v = IV();
        ok(v.ok && v.linea === `CORRIÓ: «verificación · imágenes» en verde por reuso de la corrida 48234728031 (mismo árbol ${TA})`, "BF: «imágenes» saltada por un reuso de verdad del mismo árbol, con imágenes en verde en la reusada → vale y lo dice");
        ok(imagenesValen({ run: runM, img: { ...salt, conclusion: "success" }, trabajos: [], arbolHead: TA, io: {} }).ok, "BF: «imágenes» en verde → vale sin mirar el reuso");
        ok(!IV({ trabajos: alc("reuso: no") }).ok && /saltada sin reuso/.test(IV({ trabajos: alc("reuso: no") }).linea) && !IV({ trabajos: [salt] }).ok, "BF: «imágenes» saltada sin reuso → FALTA");
        ok(!IV({ trabajos: alc(`reuso: corrida 48234728031 · árbol ${TB}`) }).ok, "BF: el reuso declara otro árbol que el de HEAD → FALTA");
        ok(!IV({ arbolHead: TB, trabajos: alc(`reuso: corrida 48234728031 · árbol ${TB}`) }).ok, "BF: la corrida reusada es de otro árbol según git → FALTA");
        ok(["failure", "skipped", "cancelled"].every((c) => !IV({ io: io({ trabajos1: () => imgR(c) }) }).ok) && !IV({ io: io({ trabajos1: () => imgR("success").slice(0, 1) }) }).ok, "BF: en la corrida reusada «imágenes» no terminó en verde (o no está) → FALTA");
        ok(!IV({ io: io({ trabajos1: () => { throw new Error("lista incompleta"); } }) }).ok && !IV({ io: io({ corrida: () => { throw new Error("404"); } }) }).ok && !IV({ io: io({ corrida: () => ({ id: 1, head_sha: SR }) }) }).ok && !IV({ io: io({ arbolDe: () => { throw new Error("git"); } }) }).ok, "BF: no se puede leer la reusada (API, git o corrida distinta) → FALTA");
        ok(!IV({ img: { ...salt, conclusion: "failure" } }).ok && !IV({ img: { ...salt, status: "in_progress", conclusion: null } }).ok && !IV({ img: undefined }).ok, "BF: «imágenes» roja, sin terminar o ausente → FALTA aunque haya reuso");
      }
    }
    b = await B({ desdeA: [...DA, { nombre: "zz1x", carril: "e2e", por: ["nombra lib/zz.ts"] }] });
    ok(!b.cadena && /propuesta desde el commit de R1 \(A\.\.HEAD\).*zz1x/.test(b.motivosCadena.join()), "cableado: la propuesta desde A sale de io.planear(A) (una prueba de A..HEAD que R2 no corrió → no hay cadena)");
    b = await B({ total: [...TOT, { nombre: "pag9x", carril: "e2e" }] });
    ok(!b.cadena && /no se cubre la propuesta de la entrega.*pag9x/.test(b.motivosCadena.join()), "cableado: la propuesta de la entrega es la del plan (una prueba que ni salió en verde en R1 ni corrió en R2 → no hay cadena)");
    b = await B({ ancestro: false });
    ok(!b.cadena && /no es ancestro de HEAD/.test(b.motivosCadena.join()), "cableado: «A es ancestro de HEAD» lo dice git (io.esAncestro), no se da por hecho");
    b = await B({ sinCommit: [SHA_A] });
    ok(!b.cadena && /no es ancestro de HEAD/.test(b.motivosCadena.join()), "cableado: sin el commit de R1 no hay cadena");
    b = await B({ cargas: [dirig({ solo: "evt6c adm7i com5g rec1j alreves9vd" }), R2()] });
    ok(!b.hallada && b.cadena?.r1.id === 70, `cableado: una suite al revés en «solo» de R1 (no la corre «todas las fases») la reconoce el catálogo del commit de R1 (io.alreves) (${b.cadena ? "vale" : b.motivosCadena.join(" · ")})`);
    b = await B({ cargas: [dirig(), R2(), Rm(["com5g"], { id: 73 })] });
    ok(!b.cadena && /no repite las rojas.*com5g/.test(b.motivosCadena.join()), "cableado: las corridas no verdes entre R1 y R2 salen de la lista de la rama (una roja intermedia con una prueba que R2 no repitió → no hay cadena)");
    b = await B({ cargas: [dirig(), R2(), una(73, { pedidas: ["com5g"], verdes: [], rojas: ["com5g"], conclusion: "cancelled" }, { run: { conclusion: "cancelled", event: "pull_request" } })] });
    ok(!b.cadena && /no repite las rojas.*com5g/.test(b.motivosCadena.join()), "cableado: una cancelada de otro evento entre R1 y R2 también cuenta");
    b = await B({ cargas: [dirig({ run: { run_attempt: 2 } }), R2()] });
    ok(!b.cadena && /intento 2/.test(b.motivosCadena.join()), "cableado: R1 llega tal cual de la API (un segundo intento no se maquilla)");
    b = await B({ cargas: [dirig({ cambiar: GUARDIANES_ROJO }), R2()] });
    ok(!b.cadena && /no falló solo por pruebas con nombre: «tipos · build · guardianes»/.test(b.motivosCadena.join()), "cableado: R1 llega con todos sus trabajos (uno rojo que no es de pruebas no se esconde)");
    b = await B({ cargas: [dirig({ alrevesRojo: true }), R2()] });
    ok(!b.cadena && /«punta a punta · al revés · 1\/8» \(rojo\): sin la línea RESULTADOS/.test(b.motivosCadena.join()), "cableado: R1 llega con todos sus trabajos («al revés» rojo sin su RESULTADOS no se esconde)");
    b = await B({ cargas: [dirig({ run: { conclusion: "cancelled" } }), R2()] });
    ok(!b.cadena && !b.motivosCadena.length, "cableado: una cancelada no es candidata a R1 (solo las dirigidas rojas)");
    b = await B({ difA: [".github/workflows/ci.yml", "apps/web/lib/eventos.ts"] });
    ok(!b.cadena && /herramientas del CI/.test(b.motivosCadena.join()), "cableado: lo que cambió entre A y HEAD sale de git (io.difNombres): con .github/ no hay cadena");
    b = await B({ corrida: "completa" });
    ok(!b.cadena && !b.motivosCadena.length, "cableado: si la entrega toca .github/ (corrida COMPLETA) ni se busca la cadena");
    b = await B({ cargas: [dirig(), R2(), Rm(["adm7i"], { id: 73, sha: s(8) })], difs: { [s(8)]: [] } });
    ok(!b.cadena && /ya salió roja con el mismo árbol que HEAD/.test(b.motivosCadena.join()), "cableado: lo que cambió entre una roja intermedia y HEAD sale de git (el mismo árbol → no hay cadena)");
    b = await B({ cargas: [dirig(), R2(), reint()], intentos: { 73: prim(["com5g"]) } });
    ok(!b.cadena && /no repite las rojas.*com5g/.test(b.motivosCadena.join()), "cableado: el primer intento de una intermedia que se volvió a correr sale de la API (io.trabajosIntento)");
    // --repaso: prepararRepaso con el mismo io.
    const PR = async (x = {}, id = 70, mas = []) => prepararRepaso({ id, rama, repo: REP, mas, io: mundo({ cargas: [dirig(), R2()], ...x }) });
    let q = await PR();
    { const q2 = await PR({ cargas: [dirig({ solo: "evt6c adm7i com5g rec1j alreves9vd" }), R2()] });
      ok(q2.ok && q2.lista.map((t) => t.nombre).join() === "adm7i,evt6c", `repaso: una suite al revés en «solo» de R1 la reconoce el catálogo de su commit (io.alreves) (${q2.ok ? "vale" : q2.motivo})`); }
    ok(q.ok && q.lista.map((t) => t.nombre).join() === "adm7i,evt6c" && q.A === SHA_A, `repaso: R1 70, A y la lista (rojas de R1 + desde A) salen del io (${q.ok ? q.lista.map((t) => t.nombre).join(" ") : q.motivo})`);
    q = await PR({ difA: [".github/workflows/ci.yml", "apps/web/lib/eventos.ts"] });
    ok(NO(q, /herramientas del CI/), "repaso: .github/ cambiado entre A y HEAD → no hay repaso (dirigida entera)");
    q = await PR({ difA: ["pruebas/correr.mjs", "apps/web/lib/eventos.ts"] });
    ok(NO(q, /herramientas del CI/), "repaso: una herramienta del CI (el corredor) cambiada entre A y HEAD → no hay repaso");
    q = await PR({ difA: [] });
    ok(NO(q, /sin arreglo no hay repaso/), "repaso: sin arreglo (el mismo árbol que R1) → no hay repaso (una roja dos veces es roja, AG)");
    q = await PR({ ancestro: false });
    ok(NO(q, /no es ancestro de HEAD/), "repaso: el commit de R1 no es ancestro de HEAD → no hay repaso");
    q = await PR({ cargas: [dirig(), una(73, { pedidas: ["com5g"], verdes: [], rojas: ["com5g"] })] });
    ok(q.ok && q.lista.map((t) => t.nombre).join() === "adm7i,com5g,evt6c" && q.extra.join() === "com5g", "repaso: las rojas de una corrida no verde posterior a R1 entran en la lista");
    q = await PR({ cargas: [dirig(), una(73, { pedidas: ["com5g"], verdes: ["com5g"], rojas: [] }, { run: { status: "in_progress", conclusion: null } })] });
    ok(NO(q, /todavía no terminó/), "repaso: una corrida de la rama posterior a R1 que no terminó → espera (no hay repaso)");
    q = await PR({ cargas: [dirig({ cambiar: GUARDIANES_ROJO })] });
    ok(NO(q, /no falló solo por pruebas con nombre: «tipos · build · guardianes»/), "repaso: R1 que no falló solo por pruebas con nombre → no hay repaso");
    {
      // 5 dic (decisión BF, punto 3) · Una parte de «al revés» roja con su línea RESULTADOS vale en R1: sus rojas entran al repaso. El caso de 47489198925
      // (la parte 4/8, alreves9vc roja, con el RESULTADOS tal como lo imprimió el registro del trabajo 145578711305).
      const RA = (x) => RES({ pedidas: ["alreves9vd", "alreves5x"], verdes: ["alreves5x"], rojas: ["alreves9vd"], ...x });
      const ARD = (x = {}, y = {}) => dirig({ alrevesRojo: true, alrevesRes: RA(x), ...y });
      let a = analizarDirigida({ ...ARD(), rama, repo: REP, alreves: ["alreves9vd", "alreves5x"] });
      ok(a.ok && a.rojas.sort().join() === "adm7i,alreves9vd" && a.verdes.sort().join() === "com5g,evt6c,rec1j", `BF 3: R1 con una parte de «al revés» roja y su RESULTADOS → vale; sus rojas se suman a las de «todas las fases» (${a.ok ? a.rojas.join(" ") : a.motivo})`);
      const REAL = '2026-12-05T06:49:21.1987143Z RESULTADOS {"pedidas":["alreves5g","alreves9vc","alrevesllaves","medios9tflujo"],"verdes":["alreves5g","alrevesllaves","medios9tflujo"],"rojas":["alreves9vc"],"inestables":[],"completa":true}';
      a = analizarDirigida({ ...dirig({ alrevesRojo: true, alrevesRes: `2026-12-05T06:49:21.1977105Z 28/29 defectos cazados · guardianes limpios después: sí\n${REAL}\n2026-12-05T06:49:21.2054268Z ##[error]Process completed with exit code 1.` }), rama, repo: REP, alreves: ["alreves5g", "alreves9vc", "alrevesllaves", "medios9tflujo"] });
      ok(a.ok && a.rojas.includes("alreves9vc"), `BF 3: el registro de verdad de «punta a punta · al revés · 4/8» (47489198925) da alreves9vc como roja (${a.ok ? a.rojas.join(" ") : a.motivo})`);
      q = await PR({ cargas: [ARD(), R2()] });
      ok(q.ok && q.a.rojas.includes("alreves9vd") && q.lista.some((t) => t.nombre === "alreves9vd" && t.por.includes("roja en R1")), `BF 3: --repaso tras una parte de «al revés» roja: corre sus rojas (y lo tocado desde A) (${q.ok ? q.lista.map((t) => t.nombre).join(" ") : q.motivo})`);
      ok(NO(analizarDirigida({ ...ARD({}, { alrevesRojo: "cancelled" }), rama, repo: REP, alreves: ["alreves9vd"] }), /no falló solo por pruebas con nombre: «punta a punta · al revés · 1\/8» terminó completed\/cancelled/), "BF 3: una parte de «al revés» CANCELADA (aunque traiga RESULTADOS) → no hay repaso");
      ok(NO(analizarDirigida({ ...dirig({ alrevesRojo: true, alrevesRes: "RESULTADOS {" }), rama, repo: REP, alreves: ["alreves9vd"] }), /al revés · 1\/8» \(rojo\): la línea RESULTADOS no es JSON/) && NO(analizarDirigida({ ...dirig({ alrevesRojo: true, alrevesRes: `${RA()}\n${RA()}` }), rama, repo: REP, alreves: ["alreves9vd"] }), /2 líneas RESULTADOS/),
        "BF 3: una parte de «al revés» roja con RESULTADOS que no se entiende (o dos) → no hay repaso");
      ok(NO(analizarDirigida({ ...ARD({ completa: false }), rama, repo: REP, alreves: ["alreves9vd"] }), /completa:false/) && NO(analizarDirigida({ ...ARD({ verdes: ["alreves5x", "alreves9vd"], rojas: [] }), rama, repo: REP, alreves: ["alreves9vd"] }), /rojo sin ninguna suite roja con nombre/)
        && NO(analizarDirigida({ ...ARD({ delCarril: ["guardianes limpios después: NO"] }), rama, repo: REP, alreves: ["alreves9vd"] }), /completa y una pedida no tiene resultado \(o falló el carril\)/), "BF 3: completa:false, roja sin nombre o el carril caído → no hay repaso");
      ok(NO(analizarDirigida({ ...ARD({ pedidas: ["evt6c", "alreves5x"], rojas: ["evt6c"] }), rama, repo: REP, alreves: ["alreves9vd"] }), /evt6c no es una suite al revés del commit de R1/) && NO(analizarDirigida({ ...ARD(), rama, repo: REP }), /sin el catálogo del commit de R1/), "BF 3: una roja de «al revés» que no es suite al revés del commit de R1 (o sin el catálogo) → no hay repaso");
      ok(NO(analizarDirigida({ ...ARD({}, { cambiar: GUARDIANES_ROJO }), rama, repo: REP, alreves: ["alreves9vd"] }), /no falló solo por pruebas con nombre: «tipos · build · guardianes»/) && NO(analizarDirigida({ ...ARD({}, { cambiar: (js) => js.map((j) => (/^web · /.test(j.name) ? { ...j, conclusion: "failure" } : j)) }), rama, repo: REP, alreves: ["alreves9vd"] }), /«web · build/),
        "BF 3: «al revés» rojo con RESULTADOS + el build o los guardianes en rojo → no hay repaso");
      ok(C({ r1: { ...ARD(), alreves: ["alreves9vd"] }, r2: R2(["adm7i", "evt6c", "alreves9vd"]) }).ok && NO(C({ r1: { ...ARD(), alreves: ["alreves9vd"] } }), /no repite las rojas de R1.*alreves9vd/), "BF 3: la cadena con una al revés roja en R1 exige que R2 la repita (en «solo»), como cualquier roja");
      ok(esParteAlReves({ name: "punta a punta · al revés · 4/8" }) && !esParteAlReves({ name: "punta a punta · al revés" }) && !esParteAlReves({ name: "punta a punta · todas las fases · 4/12" }) && !esTrabajoDePruebas({ name: "punta a punta · al revés · 4/8" }), "BF 3: una parte de «al revés» es «punta a punta · al revés · n/m» (y no cambia qué es un trabajo de pruebas)");
    }
    q = await PR({}, "x1");
    ok(NO(q, /--repaso <id/), "repaso: un id que no es un número → no hay repaso");
    q = await PR({}, 70, ["zz2x"]);
    ok(q.ok && q.lista.some((t) => t.nombre === "zz2x"), "repaso: --mas entra en la lista (propuesta desde A)");
    q = await PR({ cargas: [soloTuberia(), R2()] });
    ok(NO(q, /no tiene ninguna prueba roja con nombre/), "repaso: R1 roja solo por la tubería (sin una roja con nombre) → no hay repaso");
    q = await PR({ completaEnMain: true });
    ok(NO(q, /la entrega toca \.github\//), "repaso: la entrega toca .github/ (origin/main..HEAD) → no hay repaso, hace falta la corrida COMPLETA");
    q = await PR({ ocultar: [70] });
    ok(NO(q, /no está entre las \d+ últimas corridas/), "repaso: R1 fuera de las últimas corridas de la rama (no se ven todas las posteriores) → no hay repaso");
    q = await PR({ cargas: [dirig(), Rm(["com5g"], { id: 73, sha: s(8) })], difs: { [s(8)]: [] } });
    ok(NO(q, /ya salió roja con el mismo árbol que HEAD/), "repaso: un repaso rojo posterior con el mismo árbol que HEAD → no hay otro repaso sin arreglo nuevo (AG)");
    q = await PR({ cargas: [dirig(), reint()], intentos: { 73: prim(["com5g"]) } });
    ok(q.ok && q.extra.join() === "com5g", "repaso: las rojas del primer intento de una corrida posterior que se volvió a correr entran en la lista");
  }
  // 24 nov · La vía rápida de código (decisión AV), con la revisión de 31e2974 (lo más estricto), y --vigilar.
  {
    const APP = "apps/web/app/(app)/eventos/Lista.tsx", PAG = "apps/web/app/(app)/eventos/page.tsx", PRU = "pruebas/e2e/evt6c.cjs";
    const rc = { [APP]: ["export const x = 1;"], [PAG]: ["const r = await leer();"], [PRU]: ["ok(true, 'x');"] };
    // La información de mentira de git: las pruebas NUEVAS (A), lo demás cambiado (M), modos normales, el archivo entero = sus renglones, nada quitado.
    const inf = (fs, r = rc, y = {}) => {
      const b = { estados: Object.fromEntries(fs.map((f) => [f, /^pruebas\//.test(f) ? "A" : "M"])), modos: Object.fromEntries(fs.map((f) => [f, ["100644", "100644"]])),
        textos: Object.fromEntries(fs.map((f) => [f, (r[f] ?? []).join("\n")])), quitados: Object.fromEntries(fs.map((f) => [f, []])) };
      return Object.fromEntries(Object.entries(b).map(([k, v]) => [k, { ...v, ...(y[k] ?? {}) }]));
    };
    const cod = (fs, r = rc, y = {}) => clases(fs, r, inf(fs, r, y));
    let x = cod([APP, PAG, PRU, D0]);
    ok(x.codigo && !x.diseno && x.clases.join() === "codigo,documentos", `código (un componente, una página que lee con await y la prueba NUEVA que viaja con él) + un documento → «codigo» (${x.clases.join()} ${x.noCodigo})`);
    x = clases([FN, PF, LA], rl, inf([FN, PF, LA], rl));
    ok(x.diseno && x.clases.join() === "diseno" && x.codigo === true, "una entrega de diseño sigue siendo «diseno» (aunque también cabría en código)");
    // Las exclusiones, un archivo por cada una (revisión de 31e2974: lib/ fuera, acciones, route, .sql, migraciones, public que no es imagen ni fuente,
    // packages/ui/scripts y textos.cjs).
    const fuera = [
      ["packages/db/migrations/0300_x.sql", /nunca es de la vía rápida de código/], ["infra/pruebas/x.sh", /nunca/], ["services/video/x.mjs", /nunca/], ["scripts/x.mjs", /nunca/], ["semgrep/x.yml", /nunca/],
      [".github/workflows/x.yml", /nunca/], ["guardianes/run.mjs", /nunca/], ["package.json", /nunca/], ["apps/web/app/x/package.json", /nunca/], ["pnpm-lock.yaml", /nunca/], [".npmrc", /nunca/],
      ["apps/web/lib/.env", /nunca/], ["apps/web/.env.local", /nunca/], ["apps/web/public/sw-push.js", /nunca/], ["apps/web/public/puerta/lector.js", /nunca/], ["apps/web/public/.well-known/assetlinks.json", /nunca/],
      ["apps/web/public/icono.svg", /nunca/], ["apps/web/public/x.html", /nunca/], ["apps/web/public/datos.json", /nunca/],
      ["apps/web/tsconfig.json", /nunca/], ["apps/web/next.config.ts", /nunca/], ["apps/web/middleware.ts", /nunca/], ["packages/ui/package.json", /nunca/], ["packages/ui/tsconfig.json", /nunca/], ["packages/ui/scripts/generar.mjs", /nunca/],
      ["apps/web/lib/cupones.ts", /nunca/], ["apps/web/lib/csp.ts", /nunca/], ["apps/web/lib/eventos.ts", /nunca/], ["apps/web/lib/pagos/x.ts", /nunca/], ["apps/web/lib/sesion.ts", /nunca/],
      ["apps/web/app/(app)/buscar/acciones.ts", /nunca/], ["apps/web/app/x/acciones-fiesta.tsx", /nunca/], ["apps/web/app/api/x/route.ts", /nunca/], ["apps/web/app/x/route.tsx", /nunca/],
      ["packages/ui/src/migraciones/x.ts", /nunca/], ["apps/web/app/x/consulta.sql", /nunca/],
      ["pruebas/lib/arbol.cjs", /nunca/], ["pruebas/correr.mjs", /nunca/], ["pruebas/reparto.json", /nunca/], ["pruebas/e2e/sub/x.cjs", /nunca/], ["pruebas/alreves/x.mjs", /nunca/], ["pruebas/alreves/textos.cjs", /es «herramientas»/],
      ["apps/web/app/admin/Tabla.tsx", /es «sensible»/], ["apps/web/app/(app)/privacidad/Ajustes.tsx", /lleva «privacidad»/], ["apps/mobile/x.ts", /no está en la lista blanca/], ["packages/config/x.ts", /no está en la lista blanca/],
    ];
    for (const [f, re] of fuera) { const y = cod([APP, f], { ...rc, [f]: ["x"] }); if (y.codigo || esCodigo(f) || !re.test(porQueNoCodigo(f))) ok(false, `${f} → no es de la vía rápida de código (${porQueNoCodigo(f) || "lo es"})`); }
    const dentro = [APP, PAG, PRU, "pruebas/alreves/alrevesBuscarCumple.cjs", "packages/ui/src/ds/layout/SiteFooter.js", "apps/web/public/paginas/x.1a2b.webp", "apps/web/public/fuentes/x.woff2", "apps/web/public/logo.png", ...LIB_CODIGO];
    ok(fuera.length >= 45 && fuera.every(([f]) => !esCodigo(f)) && dentro.every(esCodigo) && LIB_CODIGO.length <= 3,
      `la lista blanca de código y cada exclusión, un archivo (${fuera.length} rutas fuera; dentro solo app, piezas, pruebas sueltas, imágenes y fuentes de public y LIB_CODIGO: ${LIB_CODIGO.join(" ")})`);
    // Las señales en el archivo ENTERO de la cabeza (aunque el renglón cambiado sea inocente), también partidas en varios renglones.
    const entero = (t) => cod([APP], { [APP]: ["const x = 1;"] }, { textos: { [APP]: `const x = 1;\n${t}` } });
    x = entero("await sql`\n  insert\n    into pedidos (a) values (1)`;");
    ok(!x.codigo && /archivo entero/.test(x.noCodigo) && /escritura/.test(x.noCodigo), `una escritura partida en varios renglones del archivo entero (no de lo cambiado) → no código (${x.noCodigo})`);
    const senales = ["await sql`update pedidos\n set estado = 'x'`", "await sql`delete\nfrom cupones`", "truncate table pedidos", "merge into saldos s using x", "await stripe.refunds.create({})", "\"use server\";", "const t = monto_centavos;"];
    ok([...senales, "await sql`\n  TRUNCATE pedidos`"].every((t) => !entero(t).codigo), "las señales del archivo entero: update/delete en varios renglones, truncate, merge into, stripe., refunds, «use server» y centavos → no código");
    ok(entero('<span className="min-w-0 truncate">x</span>').codigo && clases([PF], { [PF]: ['<span className="truncate">x</span>'] }).diseno, "la clase «truncate» de Tailwind no es el TRUNCATE de SQL (ni saca de diseño ni de código)");
    x = cod([LIB_CODIGO[0]], { [LIB_CODIGO[0]]: ["export const a = 1;"] }, { textos: { [LIB_CODIGO[0]]: "export const a = 1;\nexport const b = () => fetch(\"https://x.y\");" } });
    ok(!x.codigo && /llamada de red/.test(x.noCodigo) && cod([LIB_CODIGO[0]], { [LIB_CODIGO[0]]: ["export const a = 1;"] }).codigo, `un módulo de LIB_CODIGO con fetch (o import, cookies, crypto, Stripe, SMS…) en el archivo entero → no código; solo texto → código (${x.noCodigo})`);
    // El estado y el modo de git: solo pruebas NUEVAS; nunca un enlace simbólico ni un submódulo; sin esa información, no.
    x = cod([APP, PRU], rc, { estados: { [PRU]: "M" } });
    ok(!x.codigo && /cambia una prueba que ya existe/.test(x.noCodigo) && /borra una prueba/.test(cod([APP, PRU], rc, { estados: { [PRU]: "D" } }).noCodigo), "cambiar o borrar una prueba que ya existe → camino normal (solo las pruebas NUEVAS viajan con su código)");
    x = cod([APP], rc, { modos: { [APP]: ["000000", "120000"] } });
    ok(!x.codigo && /enlace simbólico/.test(x.noCodigo) && !cod([APP], rc, { modos: { [APP]: ["100644", "160000"] } }).codigo, "un enlace simbólico (modo 120000) o un submódulo (160000) → nunca código");
    ok(!clases([APP], rc).codigo && /sin el estado, el modo/.test(clases([APP], rc).noCodigo) && /sin el archivo entero/.test(clases([APP], rc, { ...inf([APP]), textos: {} }).noCodigo), "sin el estado, el modo o el archivo entero de git → no código (cualquier duda)");
    x = cod([PAG], rc, { quitados: { [PAG]: ['  if (!yo) redirect("/entrar");'] } });
    ok(!x.codigo && /quita una comprobación/.test(x.noCodigo), `quitar una comprobación (redirect, notFound, throw, permisos, CSP) → camino normal (${x.noCodigo})`);
    x = cod([APP], { [APP]: ["await sql`update eventos set x = 1`"] });
    ok(!x.codigo && x.clases.includes("sensible"), "una escritura en los renglones → sensible, no código");
    x = cod([APP], { [APP]: ['"use server";'] });
    ok(!x.codigo && x.clases.includes("sensible"), "«use server» en los renglones → sensible, no código");
    x = cod([APP, PAG], { [APP]: ["x"] });
    ok(!x.codigo && /sin los renglones cambiados de apps\/web\/app/.test(x.noCodigo), "un archivo de código sin sus renglones → no código (duda)");
    x = cod([PRU], { [PRU]: ["sql(`update t set a = 1`)"] });
    ok(x.codigo && x.clases.join() === "codigo", "una prueba nueva con SQL que escribe (a propósito) sigue siendo código");
    // git diff --raw y -U0, leídos (puros).
    const raw = parsearRaw(":100644 100644 abc1234 def5678 M\0apps/web/app/x.tsx\0:000000 120000 0000000 abc1234 A\0apps/web/app/e.tsx\0:100644 000000 abc1234 0000000 D\0pruebas/e2e/v.cjs\0");
    ok(raw.archivos.join() === "apps/web/app/x.tsx,apps/web/app/e.tsx,pruebas/e2e/v.cjs" && raw.estados["apps/web/app/e.tsx"] === "A" && raw.estados["pruebas/e2e/v.cjs"] === "D" && raw.modos["apps/web/app/e.tsx"].join() === "000000,120000", "git diff --raw: los archivos, su estado (A/M/D) y su modo (el del enlace simbólico también)");
    const dif = parsearDiff("diff --git a/apps/web/app/x.tsx b/apps/web/app/x.tsx\n--- a/apps/web/app/x.tsx\n+++ b/apps/web/app/x.tsx\n@@ -1,2 +1 @@\n-\"use server\";\n-if (!yo) redirect(\"/entrar\");\n+const x = 1;\n");
    ok(dif.renglones["apps/web/app/x.tsx"].join("|") === "\"use server\";|if (!yo) redirect(\"/entrar\");|const x = 1;" && dif.quitados["apps/web/app/x.tsx"].length === 2, "git diff -U0: los renglones añadidos Y los quitados (quitar «use server» o una comprobación también cuenta)");
    // Las dos listas (la cabeza y origin/main), con la regla de «diseno».
    const c1 = cod([APP, PAG, PRU]), cc = combinar(c1, c1);
    ok(cc.codigo && cc.clases.join() === "codigo", "cabeza y main la dan por código → «codigo»");
    let k = combinar(c1, { ...c1, codigo: undefined, noCodigo: undefined });
    ok(!k.codigo && /todavía no tiene la vía rápida de código/.test(k.noCodigo) && !k.clases.includes("codigo"), "la herramienta de origin/main sin «codigo» → no hay vía rápida de código");
    ok(!combinar(c1, null).codigo && !combinar(c1, { ...c1, codigo: false, noCodigo: "x", clases: ["sensible"] }).codigo && !combinar({ ...c1, codigo: false, noCodigo: "y" }, c1).codigo, "sin poder juzgarla con main, o una de las dos listas más estricta → no código");
    const cDis = clases([FN, PF, LA], rl, inf([FN, PF, LA], rl));
    k = combinar(cDis, { ...cDis, diseno: false, noDiseno: "x", clases: [] });
    ok(k.codigo && !k.diseno && k.clases.join() === "codigo", "diseño en la cabeza pero no en main, y código en las dos → código (con sus pruebas locales)");
    // Lo que exige: main en verde, el tope y las pruebas de lo tocado. 24 nov (revisión de 6eb4c17): la vía rápida de código está APAGADA; la lógica
    // se queda probada con viaRapidaCodigo: true (EXC), por si un día se enciende.
    const RM = (id, conclusion, y = {}) => ({ id, path: ".github/workflows/ci.yml", head_branch: "main", status: "completed", conclusion, run_attempt: 1, head_sha: s(id), repository: { full_name: REP }, ...y, event: y.event ?? "push" });
    const EM = (rs, y = {}) => estadoDeMain(rs, { repo: REP, ...y });
    const VERDE = EM([RM(9002, "success")], { shaMain: s(9002) }), ROJO = EM([RM(9001, "failure")]), DUDA = EM([]);
    const LOK = estimarLocal([{ nombre: "evt6c", carril: "e2e" }], { evt6c: 20 }, TOPE_LOCAL, [APP]);
    const EXC = (c, o = {}) => exigencias(c, { viaRapidaCodigo: true, ...o });
    let e = exigencias(cc, { main: VERDE, local: LOK });
    ok(VIA_RAPIDA_CODIGO === false && !e.pruebasAqui && e.corrida === "dirigida" && e.noRapida === APAGADA_CODIGO && !exigencias(cc, { main: VERDE, local: LOK, viaRapidaCodigo: "sí" }).pruebasAqui,
      "la vía rápida de código está APAGADA (AV, 24 nov): código con main en verde y sus pruebas dentro del tope va por el camino normal (dirigida), y lo dice");
    e = EXC(cc, { main: VERDE, local: LOK });
    ok(VERDE.estado === "verde" && e.pruebasAqui && e.corrida === "despues" && !e.mainPrimero && ["tipos", "guardianes", "textos"].every((y) => e.locales.includes(y)), "(encendida) código con main en verde y las pruebas dentro del tope → vía rápida de código: tipos, guardianes, textos y las pruebas de lo tocado aquí");
    e = EXC(cc, { main: ROJO, local: LOK });
    ok(!e.pruebasAqui && e.corrida === "dirigida" && /^main está en rojo \(corrida 9001\): primero se arregla; esto va por el camino normal/.test(e.noRapida), "(encendida) con main en rojo el código no sube por la vía rápida («main está en rojo (corrida X): primero se arregla»)");
    e = EXC(cc, { main: DUDA, local: LOK });
    ok(!e.pruebasAqui && /no sé si main está en verde/.test(e.noRapida) && !EXC(cc, { local: LOK }).pruebasAqui, "(encendida) sin saber si main está en verde (o sin mirarlo) → camino normal");
    e = exigencias(combinar(cDis, cDis), { main: ROJO });
    ok(e.corrida === "despues" && !e.pruebasAqui, "main en rojo no frena el diseño (AN): sigue por su vía rápida, avisando");
    ok(EXC(cc, { main: VERDE, local: LOK, sinViaRapida: true }).corrida === "dirigida" && EXC({ ...cc, clases: ["codigo", "sensible"] }, { main: VERDE, local: LOK }).corrida === "dirigida" && EXC({ ...cc, github: true }, { main: VERDE, local: LOK }).corrida === "completa", "(encendida) --sin-via-rapida, una clase vigilada o .github/ → nunca la vía rápida de código");
    const muchas = (n) => Array.from({ length: n }, (_, i) => ({ nombre: `t${i}x`, carril: "e2e" }));
    e = EXC(cc, { main: VERDE, local: estimarLocal(muchas(26), {}) });
    ok(!e.pruebasAqui && /^26 prueba\(s\), ~\d+ min: más que el tope/.test(e.noRapida), `(encendida) más pruebas que el tope → camino normal, diciendo por qué (${e.noRapida})`);
    e = EXC(cc, { main: VERDE, local: estimarLocal([], {}) });
    ok(!e.pruebasAqui && /ninguna prueba nombra lo tocado/.test(e.noRapida), "(encendida) código sin ninguna prueba de lo tocado → camino normal (cualquier duda)");
    let L = estimarLocal([{ nombre: "alrevesX", carril: "alreves" }], {}, TOPE_LOCAL, [APP, "pruebas/alreves/alrevesX.cjs"]);
    ok(!L.ok && /ninguna prueba de punta a punta lo nombra/.test(L.motivo) && estimarLocal([{ nombre: "alrevesX", carril: "alreves" }], {}, TOPE_LOCAL, ["pruebas/alreves/alrevesX.cjs"]).ok, "si toca apps/web o packages/ui, al menos una prueba de punta a punta (solo al revés → camino normal)");
    // El tope.
    L = estimarLocal(muchas(7), {});
    ok(!L.ok && L.seg === 630 && /7 prueba\(s\), ~11 min: más que el tope/.test(L.motivo), "7 pruebas sin medir: 7 × 60 s × 1,5 = 630 s, más de 10 min → fuera del tope");
    L = estimarLocal(muchas(6), {});
    ok(L.ok && L.seg === 540, "6 pruebas sin medir: 540 s → dentro del tope");
    L = estimarLocal([{ nombre: "push8c", carril: "e2e" }, { nombre: "din9n4", carril: "e2e" }], { push8c: 328, din9n4: 246 });
    ok(!L.ok && L.seg === 861, "lo medido en el CI (pruebas/reparto.json): (328 + 246) s × 1,5 = 861 s → fuera del tope");
    L = estimarLocal([{ nombre: "a1x", carril: "e2e" }, { nombre: "alrevesX", carril: "alreves" }], { a1x: 10 });
    ok(L.ok && L.seg === 15 + 90 + 150, "una al revés suma sus dos pasadas reales de guardianes (150 s)");
    ok(!estimarLocal(muchas(26), Object.fromEntries(muchas(26).map((t) => [t.nombre, 1]))).ok && TOPE_LOCAL.pruebas === 25 && TOPE_LOCAL.seg === 600 && TOPE_LOCAL.sinMedir === 60 && TOPE_LOCAL.factor === 1.5 && topeCorredorMs() === 900_000, "el tope: 25 pruebas y 10 min (60 s la que no está medida, ×1,5); 26 cortas no caben; el corredor se para a los 15 min");
    // El estado de main (revisión de 31e2974: lo más estricto).
    ok(EM([RM(9000, "success"), RM(9001, "failure")], { shaMain: s(9000) }).estado === "rojo" && EM([RM(9002, "success"), RM(9001, "failure")], { shaMain: s(9002) }).estado === "verde", "main: manda la corrida más nueva de main (la de id más alto), en cualquier orden");
    ok(EM([RM(9002, "success"), RM(9003, null, { status: "in_progress" })], { shaMain: s(9002) }).estado === "duda", "main: la más nueva sin terminar → duda (aunque la anterior esté en verde)");
    ok(EM([RM(9002, "success"), RM(9003, "failure", { event: "schedule" })], { shaMain: s(9002) }).estado === "rojo", "main: la programada más nueva en rojo → rojo");
    ok(/intento 2/.test(EM([RM(9002, "success", { run_attempt: 2 })], { shaMain: s(9002) }).motivo) && EM([RM(9002, "success", { run_attempt: 2 })], { shaMain: s(9002) }).estado === "duda", "main: verde en el intento 2 → no es verde (solo vale el primero, AG)");
    {
      const rojoPush = RM(9010, "failure", { head_sha: s(5) }), progVerde = RM(9011, "success", { event: "schedule", head_sha: s(5) });
      const m = EM([rojoPush, progVerde], { shaMain: s(5) });
      ok(m.estado === "duda" && /otra pasada en verde no lo borra \(AG\)/.test(m.motivo) && EM([RM(9010, "success", { head_sha: s(5) }), progVerde], { shaMain: s(5) }).estado === "verde",
        `main: el push rojo y después la programada verde del MISMO commit → duda, no verde (AG: otra pasada no cuenta) (${m.motivo})`);
    }
    ok(EM([RM(9002, "success")], { shaMain: s(1) }).estado === "duda" && EM([RM(9002, "success")], { cubre: (x) => x === s(9002) }).estado === "verde" && EM([RM(9002, "success")]).estado === "duda", "main: la verde de otro commit → duda; de un ancestro que difiere solo en documentos (cubre) → verde");
    ok(EM([RM(9004, "failure", { event: "workflow_dispatch" }), RM(9005, "failure", { head_branch: "x" }), RM(9006, "failure", { repository: { full_name: "x/y" } })]).estado === "duda", "main: solo corridas de otro evento, rama o repo → duda");
    // 3 dic · Una corrida cancelada (con un trabajo rojo o a mano) en main es roja: allí la concurrencia no cancela una que corre.
    {
      const c1 = EM([RM(9003, "cancelled")], { shaMain: s(9003) }), c2 = EM([RM(9002, "success"), RM(9003, "cancelled", { event: "schedule" })], { shaMain: s(9002) });
      ok(c1.estado === "rojo" && /corrida 9003 cancelada\)/.test(c1.motivo) && c2.estado === "rojo" && /la programada/.test(c2.motivo) && EM([RM(9002, "success"), RM(9001, "cancelled")], { shaMain: s(9002) }).estado === "verde",
        `main: la más nueva cancelada (push o programada) → rojo, nunca duda; una cancelada vieja no tapa la verde más nueva (${c1.motivo})`);
      ok(frenoDeCodigo({ main: c1, local: { ok: true } }).startsWith(c1.motivo), "main cancelada: la vía rápida de código no sube (primero se arregla)");
    }
    // leerMain, con la API y git de mentira.
    {
      const sM = s(7), urls = [];
      const gitF = (dif) => (...a) => (a[0] === "rev-parse" ? `${sM}\n` : a[0] === "merge-base" ? "" : a[0] === "diff" ? dif : "");
      const apiF = (rs) => (u) => { urls.push(u); return { workflow_runs: rs }; };
      let m = leerMain(REP, { api: apiF([RM(50, "success", { head_sha: sM })]), git: gitF("") });
      ok(m.estado === "verde" && /[?&]branch=main(&|$)/.test(urls[0]) && !/status=|event=/.test(urls[0]), `leerMain: pide las corridas de main sin filtrar estado ni evento (${urls[0]}) y la verde de origin/main vale`);
      m = leerMain(REP, { api: () => { throw new Error("sin red"); }, git: gitF("") });
      ok(m.estado === "duda" && /no pude preguntar/.test(m.motivo), "leerMain: la API sin responder → duda (nunca verde)");
      ok(leerMain(REP, { api: apiF([RM(50, "success", { head_sha: s(6) })]), git: gitF(`${D0}\0`) }).estado === "verde" && leerMain(REP, { api: apiF([RM(50, "success", { head_sha: s(6) })]), git: gitF("apps/web/app/x.tsx\0") }).estado === "duda", "leerMain: la verde de un ancestro de origin/main que difiere solo en documentos vale; si difiere en código, duda");
    }
    // La parte directa (antes de --dirigida y --repaso) contra el abanico de la dirigida.
    const catD = catalogoDe(["pruebas/e2e/evt6c.cjs", "pruebas/e2e/adm7i.cjs", "pruebas/e2e/rec1j.cjs", "pruebas/e2e/com5g.cjs", "pruebas/alreves/alreves9vd.cjs"]);
    const busD = (a) => ({ "lib/eventos.ts": ["pruebas/e2e/evt6c.cjs"], "lib/arbol.cjs": ["pruebas/e2e/com5g.cjs", "pruebas/alreves/alreves9vd.cjs"], "guardianes/run.mjs": ["pruebas/e2e/adm7i.cjs"] })[a] ?? [];
    const arch = ["apps/web/lib/eventos.ts", "pruebas/lib/arbol.cjs", "guardianes/run.mjs", "pruebas/e2e/rec1j.cjs"];
    const dirD = dirigida({ archivos: arch, catalogo: catD, buscar: busD }).pruebas.map((t) => t.nombre).sort(), dirL = seleccionDirecta({ archivos: arch, catalogo: catD, buscar: busD }).map((t) => t.nombre).sort();
    ok(dirL.join() === "evt6c,rec1j" && dirD.includes("adm7i") && dirD.includes("com5g"), `la parte directa: las cambiadas y las que nombran un archivo cambiado de apps/ o packages/, no el abanico de pruebas/lib y guardianes (directa ${dirL.join(" ")}; dirigida ${dirD.join(" ")})`);
    ok(seleccionDirecta({ archivos: arch, catalogo: catD, buscar: busD, primero: ["adm7i"] })[0]?.nombre === "adm7i", "en el repaso, la parte directa empieza por las rojas de R1");
    {
      // 5 dic (decisión BF, punto 2) · Las al revés que nombran lo tocado entran a la parte local: por la ruta ENTERA del archivo (fuera de apps/ y packages/)
      // y, de guardianes/run.mjs (que casi todas nombran), por el guardián que cambió.
      const TX = {
        "pruebas/alreves/alreves9vc.cjs": "const G = 'pruebasSinPuertoFijo';\nconst casos = [['pruebas/lib/puertos.cjs', 'a', 'b', 'msg']];\nexecSync('node guardianes/run.mjs --solo ' + G);",
        "pruebas/alreves/alrevesRepartoAdmin.cjs": "const G = 'repartoAdmin'; require('../lib/puertos.cjs'); execSync('node guardianes/run.mjs');",
        "pruebas/alreves/alrevesOtra.cjs": "// el guardián pruebasSinPuertoFijo, en un comentario sin comillas\nrequire('../lib/puertos.cjs'); execSync('node guardianes/run.mjs --solo idioma');",
        "pruebas/e2e/srv9x.cjs": "const PU = 'pruebas/lib/puertos.cjs'; // una de punta a punta: no entra por esta regla",
      };
      const catQ = catalogoDe(Object.keys(TX)), busQ = (a) => Object.keys(TX).filter((f) => TX[f].includes(a));
      const SQ = (archivos, guardianes = []) => seleccionDirecta({ archivos, catalogo: catQ, buscar: busQ, guardianes });
      let x = SQ(["pruebas/lib/puertos.cjs"]);
      ok(x.map((t) => t.nombre).join() === "alreves9vc" && x[0].por.join() === "nombra pruebas/lib/puertos.cjs", `BF 2: un archivo cambiado fuera de apps/ y packages/ trae las suites al revés que lo nombran por su ruta entera (alreves9vc muta pruebas/lib/puertos.cjs); no la que lo carga por una ruta relativa ni la de punta a punta (${x.map((t) => t.nombre).join(" ") || "ninguna"})`);
      ok(alRevesQueNombran({ archivos: [D0], catalogo: catQ, buscar: () => ["pruebas/alreves/alreves9vc.cjs"] }).length === 0, `BF 2: un documento de trabajo (${D0}) no trae suites al revés (cambia en casi cada commit; un push de solo documentos no corre «al revés» ni en el CI)`);
      ok(!SQ(["guardianes/run.mjs"]).length && !SQ(["guardianes/run.mjs", "pruebas/lib/otro.cjs"]).length, "BF 2: guardianes/run.mjs a secas (todas lo nombran) no trae ninguna suite: solo el guardián que cambió");
      x = SQ(["guardianes/run.mjs"], ["pruebasSinPuertoFijo"]);
      ok(x.map((t) => t.nombre).join() === "alreves9vc" && /ejercita el guardián pruebasSinPuertoFijo/.test(x[0].por.join()), `BF 2: un guardián cambiado trae las suites que lo nombran entre comillas o tras «--solo », no la que lo menciona en un comentario (${x.map((t) => t.nombre).join(" ") || "ninguna"})`);
      ok(SQ(["guardianes/run.mjs"], ["idioma"]).map((t) => t.nombre).join() === "alrevesOtra" && !SQ(["pruebas/lib/otro.cjs"], ["pruebasSinPuertoFijo"]).length, "BF 2: «--solo idioma» cuenta; y sin guardianes/run.mjs en lo tocado, los nombres de guardianes no traen nada");
      ok(alRevesQueNombran({ archivos: ["apps/web/lib/puertos.cjs"], catalogo: catQ, buscar: busQ }).length === 0 && alRevesQueNombran({ archivos: ["pruebas/alreves/alreves9vc.cjs"], catalogo: catQ, buscar: (a) => (a === "pruebas/alreves/alreves9vc.cjs" ? ["pruebas/alreves/alreves9vc.cjs"] : []) }).length === 0,
        "BF 2: apps/ y packages/ siguen por su aguja (sin duplicar) y una suite no se elige a sí misma por nombrarse");
      ok(JSON.stringify(lineasDelDiff("@@ -10,0 +11,2 @@\n+a\n+b\n@@ -20,3 +22 @@\n-x\n@@ -30,2 +29,0 @@\n-y")) === "[11,12,22,29,30]" && !lineasDelDiff("").length, "BF 2: las líneas de la cabeza de un diff -U0 (añadidas, cambiadas y, de un borrado, la anterior y la siguiente)");
      const RUN = ["// el corredor", "const guardianes = {", "  /* de uno */", "  uno() {", "    x();", "  },", "  /* de dos */", "  dos() {", "    y();", "  },", "};", "pasada();"].join("\n");
      const GL = (l) => { const r = guardianesDeLineas(RUN, l); return `${r.nombres.join(",")}|${r.fuera}`; };
      ok(GL([5]) === "uno|0" && GL([3]) === "uno|0" && GL([6]) === "uno|0" && GL([7]) === "dos|0" && GL([9, 5]) === "dos,uno|0" && GL([1, 12]) === "|2" && GL([11]) === "|1",
        `BF 2: cada línea cambiada de guardianes/run.mjs es del guardián en cuyo método (o en cuyo comentario previo) cae; fuera de «const guardianes = {», de ninguno (${[GL([5]), GL([3]), GL([7]), GL([1, 12])].join(" ")})`);
      ok(agujasDeGuardian("idioma").join() === "'idioma',\"idioma\",`idioma`,--solo idioma" && !agujasDeGuardian("a b").length, "BF 2: un guardián se busca entre comillas o tras «--solo » (nunca la palabra suelta: «idioma» está en medio repo)");
      const real = guardianesDeLineas(readFileSync(join(RAIZ, RUTA_GUARDIANES), "utf8"), [readFileSync(join(RAIZ, RUTA_GUARDIANES), "utf8").split("\n").findIndex((l) => l === "  subidaConHerramienta() {") + 2]);
      ok(real.nombres.join() === "subidaConHerramienta" && real.fuera === 0, `BF 2: con el guardianes/run.mjs de verdad, una línea dentro de subidaConHerramienta es de subidaConHerramienta (${real.nombres.join() || "ninguno"})`);
    }
    const sel = [{ nombre: "a1x", carril: "e2e", por: ["nombra x"] }, { nombre: "b1x", carril: "e2e", por: ["cambiada"] }, { nombre: "c1x", carril: "e2e", por: ["nombra y"] }, { nombre: "d1x", carril: "e2e", por: ["nombra z"] }];
    let R = recortarLocal(sel, { a1x: 200, b1x: 200, c1x: 50, d1x: 100 });
    ok(R.correr.map((t) => t.nombre).join() === "b1x,c1x,d1x" && R.soloCI.map((t) => t.nombre).join() === "a1x", `recortar: primero la cambiada, luego las más cortas; lo que no cabe queda solo para el CI (${R.correr.map((t) => t.nombre).join(" ")} | ${R.soloCI.map((t) => t.nombre).join(" ")})`);
    R = recortarLocal(sel, { a1x: 200, b1x: 200, c1x: 50, d1x: 100 }, { primero: ["a1x"] });
    ok(R.correr[0]?.nombre === "a1x" && R.seg <= TOPE_LOCAL.seg, "recortar: las rojas de R1 van antes que todo, sin pasarse del tope");
    R = recortarLocal(muchas(30), Object.fromEntries(muchas(30).map((t) => [t.nombre, 1])));
    ok(R.correr.length === 25 && R.soloCI.length === 5, "recortar: nunca más de 25 pruebas aquí");
    // El servidor de las pruebas locales y su base.
    const raiz = "/r/t", DEV = ["next-server (v15.5.29)", "node ./node_modules/.bin/../next/dist/bin/next dev -p 3199"];
    ok(evaluarServidor({ url: "u", proc: { ok: true, pid: 1, cwd: "/r/t/apps/web", nodeEnv: "development", cadena: DEV }, raiz }).ok, "el servidor de desarrollo de este árbol → vale");
    ok(NO(evaluarServidor({ url: "u", proc: { ok: true, pid: 1, cwd: "/otro/apps/web", nodeEnv: "development", cadena: DEV }, raiz }), /no este árbol/), "el servidor de desarrollo de OTRA copia → FALTA (sus pruebas no dirían nada de este árbol)");
    ok(NO(evaluarServidor({ url: "u", proc: { ok: true, pid: 1, cwd: "/r/t/apps/web", nodeEnv: "production", cadena: DEV }, raiz }), /no es el servidor de desarrollo/) && NO(evaluarServidor({ url: "u", proc: { ok: true, pid: 1, cwd: "/r/t/apps/web", nodeEnv: null, cadena: DEV }, raiz }), /no es el servidor de desarrollo/), "un build (servir.sh, next start) → FALTA");
    ok(NO(evaluarServidor({ url: "u", proc: { ok: true, pid: 1, cwd: "/r/t/apps/web", nodeEnv: "development", cadena: ["next-server (v15)", "node next start -p 3199"] }, raiz }), /un build/) && NO(evaluarServidor({ url: "u", proc: { ok: true, pid: 1, cwd: "/r/t/apps/web", nodeEnv: "development", cadena: ["node .next/standalone/server.js"] }, raiz }), /un build/)
      && NO(evaluarServidor({ url: "u", proc: { ok: true, pid: 1, cwd: "/r/t/apps/web", nodeEnv: "development", cadena: ["node otro.js"] }, raiz }), /ni el proceso 1 ni quien lo lanzó es «next dev»/), "su orden (o la de quien lo lanzó) tiene que ser «next dev»: «next start», standalone u otra cosa con NODE_ENV=development → FALTA");
    ok(NO(evaluarServidor({ url: "u", proc: { ok: false, motivo: "nadie escucha en 127.0.0.1:3199" }, raiz }), /nadie escucha/), "nadie en el puerto → FALTA");
    // servidorEn, con un /proc de mentira (como el de verdad: next-server escucha y lo lanzó «next dev»).
    {
      const tcp = (dir) => `  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode\n   0: ${dir}:0C7F 00000000:0000 0A 00000000:00000000 00:00000000 00000000     0        0 555 1 0000000000000000 100 0 0 10 0\n`;
      const proc = (y = {}) => {
        const a = { "/proc/net/tcp": tcp("0100007F"), "/proc/4892/cmdline": "next-server (v15.5.29)\0", "/proc/4892/status": "Name:\tnext-server\nPPid:\t28096\n", "/proc/4892/environ": "A=1\0NODE_ENV=development\0",
          "/proc/28096/cmdline": "node\0./node_modules/.bin/../next/dist/bin/next\0dev\0-p\u00003199\0", "/proc/28096/status": "PPid:\t1\n", "/proc/1/cmdline": "init\0", "/proc/1/status": "PPid:\t0\n", ...(y.a ?? {}) };
        const en = { "/proc/4892/fd/21": "socket:[555]", "/proc/4892/cwd": "/r/t/apps/web", ...(y.en ?? {}) }, di = { "/proc": ["1", "4892", "28096", "self"], "/proc/4892/fd": ["0", "21"], "/proc/28096/fd": [], "/proc/1/fd": [] };
        const de = (o) => (f) => { if (!(f in o)) throw new Error(`no existe ${f}`); return o[f]; };
        return { leer: de(a), enlace: de(en), lista: de(di) };
      };
      const v1 = servidorEn("http://127.0.0.1:3199", proc());
      ok(v1.ok && v1.pid === 4892 && v1.cwd === "/r/t/apps/web" && v1.nodeEnv === "development" && evaluarServidor({ url: "u", proc: v1, raiz }).ok, `servidorEn: quien escucha en 127.0.0.1:3199, su carpeta, su NODE_ENV y su orden con la de quien lo lanzó (${(v1.cadena ?? []).join(" ← ")})`);
      ok(!servidorEn("http://127.0.0.1:3299", proc()).ok && !servidorEn("http://127.0.0.1:3199", proc({ a: { "/proc/net/tcp": tcp("0A0B0C0D") } })).ok && !servidorEn("http://[::1]:3199", proc()).ok && !servidorEn("http://10.0.0.2:3199", proc()).ok, "servidorEn: nadie en ese puerto, o escucha en otra dirección (ni la de todas ni la de esta máquina) → no");
      ok(servidorEn("http://localhost:3199", proc({ a: { "/proc/net/tcp": tcp("00000000") } })).ok && !evaluarServidor({ url: "u", proc: servidorEn("http://127.0.0.1:3199", proc({ a: { "/proc/28096/cmdline": "node\0next\0start\0" } })), raiz }).ok, "servidorEn: la dirección de todas vale; con «next start» detrás, evaluarServidor dice que no");
    }
    const SAL = (y = {}) => ({ ok: true, base: { ok: true, migraciones: 217, ...y } });
    ok(evaluarSalud(SAL(), 217).ok && NO(evaluarSalud(SAL(), 218), /217 migraciones y HEAD trae 218/) && NO(evaluarSalud({ ok: false, base: { ok: false, error: "sin base" } }, 217), /no dice ok/) && NO(evaluarSalud(null, 217), /no respondió/) && NO(evaluarSalud(SAL(), 0), /no sé cuántas/), "la salud: ok y las migraciones de HEAD; si no, FALTA con el motivo");
    ok(contarMigraciones(["packages/db/migrations/0001_a.sql", "packages/db/migrations/x.txt", "packages/db/migrar.sh", "packages/db/migrations/sub/0002.sql"]) === 1, "las migraciones de HEAD: los .sql de packages/db/migrations");
    ok(urlLocal({}) === "http://127.0.0.1:3199" && urlLocal({ PRUEBAS_URL: "http://localhost:3120" }) === "http://localhost:3120" && urlLocal({ PRUEBAS_URL: " " }) === "http://127.0.0.1:3199", "el servidor de las pruebas locales: PRUEBAS_URL o, sin ella, :3199");
    const pags = ["apps/web/app/page.tsx", "apps/web/app/(app)/buscar/page.tsx", "apps/web/app/(app)/n/[id]/page.tsx", "apps/web/app/admin/page.tsx", "apps/web/app/admin/colas/page.tsx"];
    const ca = rutasACalentar({ textos: ["goto(B + '/buscar?q=x'); goto(`${B}/n/${N}`); fetch('/api/buscar'); goto(B + '/admin/colas?cola=1'); x('/tmp/foto.png'); goto(B + '/no-existe')"], paginas: pags, cambiados: ["apps/web/app/(app)/buscar/page.tsx", "apps/web/app/(app)/n/[id]/page.tsx"] });
    ok(ca.join() === "/,/buscar,/admin/colas", `calentar: la portada, las páginas cambiadas sin partes dinámicas y las rutas de la app que escriben las pruebas; nada de /api ni de archivos (${ca.join(" ")})`);
    const RL1 = (y) => `2026-11-24T10:00:00.1Z RESULTADOS ${JSON.stringify({ pedidas: ["a1x", "b1x"], verdes: ["a1x", "b1x"], rojas: [], inestables: [], completa: true, ...y })}`;
    ok(evaluarLocal({ salida: RL1(), codigo: 0, nombres: ["a1x", "b1x"] }).ok, "las pruebas de lo tocado en verde (RESULTADOS completa, sin rojas) → vale");
    ok(NO(evaluarLocal({ salida: RL1({ verdes: ["a1x"], rojas: ["b1x"] }), codigo: 1, nombres: ["a1x", "b1x"] }), /en rojo aquí: b1x/), "una roja aquí → FALTA");
    ok(NO(evaluarLocal({ salida: RL1({ verdes: ["a1x"], completa: false }), codigo: 130, nombres: ["a1x", "b1x"] }), /completa:false/), "completa:false (no corrieron todas) → FALTA");
    ok(NO(evaluarLocal({ salida: "nada", codigo: 0, nombres: ["a1x"] }), /no dejó su línea RESULTADOS/) && NO(evaluarLocal({ salida: RL1(), codigo: 0, nombres: ["a1x", "b1x", "c1x"] }), /no es de las pruebas pedidas/) && NO(evaluarLocal({ salida: RL1(), codigo: 1, nombres: ["a1x", "b1x"] }), /salió con 1/), "sin la línea RESULTADOS, de otras pruebas, o un código de salida que no es 0 → FALTA");
    ok(evaluarLocal({ salida: RL1({ inestables: ["b1x"] }), codigo: 0, nombres: ["a1x", "b1x"] }).inestables.join() === "b1x", "las inestables se dicen (en verde)");
    // El cableado, con un io de mentira (revisión de 31e2974): pruebasAqui, correrCorredor, deMain, planear, decidirSubida y vigilar.
    const RLV = (y) => `RESULTADOS ${JSON.stringify({ pedidas: ["evt6c"], verdes: ["evt6c"], rojas: [], inestables: [], completa: true, ...y })}`;
    const ioQ = (y = {}) => {
      const reg = { correr: [], migr: [], migrar: 0 };
      return { reg, io: { url: () => "http://127.0.0.1:3199", puertos: () => true, raiz: () => raiz, servidor: () => ({ ok: true, pid: 1, cwd: "/r/t/apps/web", nodeEnv: "development", cadena: DEV }),
        migraciones: (ref) => { reg.migr.push(ref); return ref === s(3) ? 217 : 216; }, salud: async () => SAL(), paginas: () => [], texto: () => "", calentar: async () => ({ hechas: 1, lentas: [], s: 1 }),
        correr: async (o) => { reg.correr.push(o); return { codigo: 0, salida: RLV(), pasado: false }; }, base: async () => ({ ok: true, hizo: [] }), migrar: async () => { reg.migrar++; return { ok: true, migraciones: [], semillas: [] }; }, roles: async () => { reg.roles = (reg.roles ?? 0) + 1; return { ok: true, faltaban: [] }; }, historia: async () => ({ ok: true, bajada: false }), eco: () => {}, ahora: () => 0, ...y } };
    };
    const PA = async (y = {}, pruebas = [{ nombre: "evt6c", carril: "e2e", archivo: PRU }]) => { const q = ioQ(y), dichas = []; const bien = await pruebasAqui({ pruebas, cabeza: s(3), archivos: [APP], decir: (z) => dichas.push(z), io: q.io }); return { bien, dichas, reg: q.reg }; };
    const falto = (q, re) => !q.bien && q.dichas.some((z) => z.ok === false && /^FALTA/.test(z.linea) && re.test(z.linea)) && !q.dichas.some((z) => z.ok && /pruebas de lo tocado aquí \(/.test(z.linea));
    let q = await PA();
    ok(q.bien && q.reg.correr.length === 1 && q.reg.correr[0].nombres.join() === "evt6c" && q.reg.correr[0].url === "http://127.0.0.1:3199" && q.reg.correr[0].topeMs === topeCorredorMs() && q.reg.migr.join() === s(3) && q.dichas.every((z) => z.ok), "pruebasAqui: el servidor de este árbol, las migraciones de LA CABEZA, calentar y correr con el tope → CORRIÓ");
    q = await PA({ servidor: () => ({ ok: true, pid: 9, cwd: "/otra/copia/apps/web", nodeEnv: "development", cadena: DEV }) });
    ok(falto(q, /no este árbol/) && !q.reg.correr.length, "pruebasAqui: el servidor de OTRA copia → FALTA y no corre nada");
    q = await PA({ salud: async () => SAL({ migraciones: 216 }) });
    ok(falto(q, /216 migraciones y HEAD trae 217/) && !q.reg.correr.length, "pruebasAqui: la base del servidor con otras migraciones → FALTA y no corre nada");
    q = await PA({ correr: async () => ({ codigo: 1, salida: RLV({ verdes: [], rojas: ["evt6c"] }), pasado: false }) });
    ok(falto(q, /en rojo aquí: evt6c/), "pruebasAqui: RESULTADOS en rojo → FALTA (nunca CORRIÓ)");
    q = await PA({ correr: async () => ({ codigo: 130, salida: RLV({ completa: false }), pasado: true }) });
    ok(falto(q, /pasaron del tope/), "pruebasAqui: el corredor pasó del tope → FALTA (camino normal)");
    q = await PA({}, []);
    ok(falto(q, /ninguna que correr/) && !q.reg.correr.length && falto(await PA({}, [{ nombre: "", carril: "e2e" }]), /ninguna que correr/), "pruebasAqui: sin nombres (o un nombre vacío) → FALTA, nunca CORRIÓ");
    {
      // Revisión de 6eb4c17 · Las al revés no usan el servidor: sin ninguna de punta a punta no se mira (ni se pide) el servidor ni su base.
      let vistos = 0;
      q = await PA({ servidor: () => { vistos++; return { ok: true, pid: 9, cwd: "/otra/copia/apps/web", nodeEnv: "development", cadena: DEV }; }, salud: async () => { vistos++; return SAL({ migraciones: 1 }); },
        correr: async (o) => ({ codigo: 0, salida: `RESULTADOS ${JSON.stringify({ pedidas: o.nombres, verdes: o.nombres, rojas: [], inestables: [], completa: true })}`, pasado: false }) }, [{ nombre: "alrevesX", carril: "alreves", archivo: "pruebas/alreves/alrevesX.cjs" }]);
      ok(q.bien && vistos === 0 && q.dichas.every((z) => z.ok), "pruebasAqui: solo al revés → ni servidor ni salud (no lo usan): corren y CORRIÓ");
      q = await PA({ servidor: () => ({ ok: true, pid: 9, cwd: "/otra/copia/apps/web", nodeEnv: "development", cadena: DEV }) }, [{ nombre: "evt6c", carril: "e2e", archivo: PRU }, { nombre: "alrevesX", carril: "alreves", archivo: "pruebas/alreves/alrevesX.cjs" }]);
      ok(falto(q, /no este árbol/), "pruebasAqui: con alguna de punta a punta, el servidor de este árbol y su base se miran (si no, FALTA)");
    }
    {
      // 5 dic (decisión BF, punto 1) · Las migraciones pendientes a la base local, tras contestar la base y antes de correr nada.
      const orden = [];
      q = await PA({ base: async () => { orden.push("base"); return { ok: true, hizo: [] }; }, migrar: async () => { orden.push("migrar"); return { ok: true, migraciones: [], semillas: [] }; }, servidor: () => { orden.push("servidor"); return { ok: true, pid: 1, cwd: "/r/t/apps/web", nodeEnv: "development", cadena: DEV }; },
        correr: async (o) => { orden.push("correr"); return { codigo: 0, salida: RLV(), pasado: false, o }; } });
      ok(q.bien && orden.join() === "base,migrar,servidor,correr" && q.dichas.some((z) => z.ok && z.linea === "CORRIÓ: la base local tiene todas las migraciones"), `BF 1: pruebasAqui aplica las migraciones pendientes tras contestar la base y ANTES del servidor y de correr; sin pendientes lo dice (${orden.join(" ")})`);
      q = await PA({ migrar: async () => ({ ok: true, migraciones: ["0277_mandao_cliente.sql"], semillas: [] }) }, [{ nombre: "alrevesMandaoCliente", carril: "alreves", archivo: "pruebas/alreves/alrevesMandaoCliente.cjs" }]);
      q.reg.correr.length || ok(false, "BF 1: con la migración aplicada, la prueba corre");
      ok(q.dichas.some((z) => z.ok && z.linea === "CORRIÓ: apliqué 1 migración(es) pendiente(s) a la base local (0277_mandao_cliente.sql)") && q.reg.correr.length === 1, "BF 1: la 0277 sin aplicar se aplica y se dice «CORRIÓ: apliqué 1 migración(es) pendiente(s) a la base local (0277_mandao_cliente.sql)»; después corre (el caso de alrevesMandaoCliente, relation \"mandao_contacts\" does not exist)");
      q = await PA({ migrar: async () => ({ ok: true, migraciones: ["0277_a.sql", "0278_b.sql"], semillas: ["zonas.sql"] }) });
      ok(q.dichas.some((z) => z.ok && /^CORRIÓ: apliqué 2 migración\(es\) pendiente\(s\) a la base local \(0277_a\.sql, 0278_b\.sql\) · y 1 semilla\(s\) de configuración que cambiaron \(zonas\.sql\)$/.test(z.linea)), "BF 1: varias migraciones y la semilla de configuración que migrar.sh volvió a aplicar se dicen por su nombre");
      q = await PA({ migrar: async () => ({ ok: false, motivo: "[migrar] ✗ 0277_mandao_cliente.sql: falló (ERROR: x)" }) });
      ok(falto(q, /^FALTA: no pude aplicar las migraciones pendientes a la base local de pruebas.*0277_mandao_cliente\.sql: falló.*no corrí ninguna prueba/) && !q.reg.correr.length, "BF 1: una migración que falla → FALTA con su motivo y ninguna prueba corre");
      q = await PA({ migrar: async () => { throw new Error("bash: no existe"); } });
      ok(falto(q, /^FALTA: no pude aplicar las migraciones pendientes.*bash: no existe/) && !q.reg.correr.length, "BF 1: migrar.sh que no arranca → FALTA y ninguna prueba corre");
      q = await PA({ migrar: async () => ({ ok: true }) });
      ok(falto(q, /^FALTA: no sé qué migraciones aplicó/) && !q.reg.correr.length, "BF 1: sin saber qué aplicó → FALTA (nunca CORRIÓ de algo que no se sabe)");
      q = await PA({ base: async () => ({ ok: false, motivo: "x" }) });
      ok(!q.bien && q.reg.migrar === 0, "BF 1: con la base sin contestar no se intenta migrar");
      // 15 dic · Los secretos y roles de la base local (una base de antes de S-03): tras migrar, base.sh --roles si falta alguno; si falla, ninguna prueba corre.
      q = await PA({ roles: async () => ({ ok: true, faltaban: ["DB_ACCESO_LLAVE"] }) });
      ok(q.bien && q.dichas.some((z) => z.ok && z.linea === "CORRIÓ: a secretos.env de la base local le faltaba DB_ACCESO_LLAVE: lo agregué y puse los roles (pruebas/servir/base.sh --roles)"), "secretos: el que faltaba se dice en su CORRIÓ");
      q = await PA({ roles: async () => ({ ok: false, motivo: "[roles] ✗ x" }) });
      ok(falto(q, /^FALTA: no pude poner al día los secretos y roles.*\[roles\] ✗ x.*no corrí ninguna prueba/) && !q.reg.correr.length, "secretos: base.sh --roles que falla → FALTA y ninguna prueba corre");
      q = await PA({ migrar: async () => ({ ok: false, motivo: "m" }) });
      ok(!q.bien && !q.reg.roles, "secretos: con las migraciones sin aplicar no se ponen los roles (roles.sh pide la 0390)");
      const TODOS = "DB_APP_PASSWORD=a\nDB_LECTURA_PASSWORD=b\nDB_ACCESO_LLAVE=c\nDATABASE_URL_APP=d\n", vistas = [];
      let rb = rolesBaseLocal({ env: {}, leer: () => TODOS, correr: (a) => { vistas.push(a); return { status: 0 }; } });
      ok(rb.ok && !rb.faltaban.length && !vistas.length, "secretos: con todos en secretos.env no se corre base.sh");
      const lecturas = ["DATABASE_URL=x\nDB_APP_PASSWORD=a\nDB_LECTURA_PASSWORD=b\nDB_ACCESO_LLAVE=\n", TODOS];
      rb = rolesBaseLocal({ env: { PRUEBAS_DB_CONT: "tl-x-db" }, leer: () => lecturas.shift(), correr: (a, e) => { vistas.push({ a, e }); return { status: 0 }; } });
      ok(rb.ok && rb.faltaban.join() === "DB_ACCESO_LLAVE,DATABASE_URL_APP" && vistas.length === 1 && vistas[0].a.join(" ") === "pruebas/servir/base.sh --roles" && vistas[0].e.PRUEBAS_DB_CONT === "tl-x-db", "secretos: falta uno (o vacío) → base.sh --roles una vez, con el entorno de este proceso");
      rb = rolesBaseLocal({ env: {}, leer: () => "DB_APP_PASSWORD=a\n", correr: () => ({ status: 0 }) });
      ok(!rb.ok && /sigue sin DB_LECTURA_PASSWORD, DB_ACCESO_LLAVE, DATABASE_URL_APP/.test(rb.motivo), "secretos: si base.sh --roles no los dejó, no (nunca CORRIÓ en falso)");
      rb = rolesBaseLocal({ env: {}, leer: () => "", correr: () => ({ status: 1, stderr: "[roles] ✗ faltan los roles" }) });
      ok(!rb.ok && /salió con 1: \[roles\] ✗ faltan los roles/.test(rb.motivo), "secretos: base.sh --roles que sale mal → no, con su motivo");
      // 5 dic · Un clon superficial: se baja la historia antes de correr; si no se puede, ninguna prueba corre.
      q = await PA({ historia: async () => ({ ok: true, bajada: true }) });
      ok(q.bien && q.dichas.some((z) => z.ok && /^CORRIÓ: el repo era un clon superficial y bajé la historia entera/.test(z.linea)) && q.reg.correr.length === 1, "historia: clon superficial → se baja la historia, se dice y las pruebas corren");
      q = await PA({ historia: async () => ({ ok: false, motivo: "sin red" }) });
      ok(falto(q, /^FALTA: el repo es un clon superficial y no pude bajar la historia entera.*sin red/) && !q.reg.correr.length, "historia: no se puede bajar → FALTA y ninguna prueba corre");
      q = await PA();
      ok(q.dichas.some((z) => z.ok && z.linea === "CORRIÓ: el repo tiene la historia entera"), "historia: con la historia entera, se dice que la tiene");
      // BF 2 · El cableado de antesDeLanzar: con guardianes/run.mjs en lo tocado y una base, pregunta qué guardianes cambiaron (io.guardianes(base, head)) y sus suites corren aquí.
      {
        const catG = catalogoDe(["pruebas/alreves/alreves9vc.cjs", "pruebas/alreves/alrevesOtra.cjs"]), busG = (x) => (x === "'pruebasSinPuertoFijo'" || x === "pruebas/lib/puertos.cjs" ? ["pruebas/alreves/alreves9vc.cjs"] : x === RUTA_GUARDIANES ? ["pruebas/alreves/alreves9vc.cjs", "pruebas/alreves/alrevesOtra.cjs"] : []);
        const AG = async (archivos, base, g) => {
          const dichas = [], vistas = [], q3 = ioQ({ correr: async (o) => { q3.reg.correr.push(o); return { codigo: 0, salida: `RESULTADOS ${JSON.stringify({ pedidas: o.nombres, verdes: o.nombres, rojas: [], inestables: [], completa: true })}`, pasado: false }; } });
          const io = { catalogo: () => catG, buscar: () => busG, duraciones: () => ({}), pruebas: q3.io, limpio: () => true, decir: (l) => dichas.push(String(l)), guardianes: async (b, h) => { vistas.push(`${b}..${h}`); if (g instanceof Error) throw g; return g; } };
          return { ok: await antesDeLanzar({ archivos, base, head: s(3), io }), dichas, vistas, corrio: q3.reg.correr.map((o) => o.nombres.join(" ")) };
        };
        let g = await AG([RUTA_GUARDIANES], s(1), { nombres: ["pruebasSinPuertoFijo"], fuera: 0 });
        ok(g.ok && g.vistas.join() === `${s(1)}..${s(3)}` && g.corrio.join() === "alreves9vc", `BF 2: antesDeLanzar pregunta qué guardianes cambiaron entre la base y HEAD y corre aquí sus suites (${g.corrio.join() || g.dichas.join(" | ").slice(0, 200)})`);
        g = await AG([RUTA_GUARDIANES], s(1), { nombres: [], fuera: 3 });
        ok(g.ok && !g.corrio.length && g.dichas.some((l) => /^guardianes\/run\.mjs cambió también fuera de todo guardián \(3 línea\(s\)/.test(l)) && g.dichas.some((l) => /^NO HAY: pruebas locales/.test(l)), "BF 2: un cambio de guardianes/run.mjs fuera de todo guardián se dice (lo cubre «al revés» entero en el CI) y no elige nada");
        g = await AG([RUTA_GUARDIANES], s(1), new Error("git diff falló"));
        ok(g.ok && g.dichas.some((l) => /^SALTADO: no pude leer qué guardianes cambiaron en guardianes\/run\.mjs \(git diff falló\)/.test(l)), "BF 2: sin poder leer qué guardianes cambiaron, se dice SALTADO (nunca en silencio)");
        g = await AG(["pruebas/lib/puertos.cjs"], s(1), { nombres: ["x"], fuera: 0 });
        ok(g.ok && !g.vistas.length && g.corrio.join() === "alreves9vc", "BF 2: sin guardianes/run.mjs en lo tocado no se pregunta por guardianes; la ruta entera de pruebas/lib/puertos.cjs trae alreves9vc");
        g = await AG([RUTA_GUARDIANES], null, { nombres: ["pruebasSinPuertoFijo"], fuera: 0 });
        ok(!g.vistas.length && !g.corrio.length, "BF 2: sin base no hay diff que leer (no se inventa)");
      }
      // El cableado de verdad (migrarBaseLocal) con bash de mentira: migrar.sh con pruebas/fakecompose.sh, por el entorno de este proceso; nunca la semilla de pruebas.
      const llamadas = [], BASH = (salidas) => (args, env) => { llamadas.push({ args, env }); return salidas.shift(); };
      let m = migrarBaseLocal({ env: { PRUEBAS_DB_CONT: "tl-x-db" }, correr: BASH([{ status: 0, stdout: "[migrar] aplicando 0277_mandao_cliente.sql\n[migrar] semilla amenidades.sql\n[migrar] al día: 277 migraciones (1 nuevas, 1 semillas) · 3 s", stderr: "NOTICE: x" }]) });
      ok(m.ok && m.migraciones.join() === "0277_mandao_cliente.sql" && m.semillas.join() === "amenidades.sql" && llamadas.length === 1 && llamadas[0].args.join(" ") === "packages/db/migrar.sh pruebas/fakecompose.sh x"
        && llamadas[0].env.PRUEBAS_DB_CONT === "tl-x-db" && !llamadas.some((l) => l.args.some((x) => /semilla/.test(x)) || Object.keys(l.env).some((k) => /SEMILLA/.test(k))),
        "BF 1: migrarBaseLocal corre packages/db/migrar.sh con pruebas/fakecompose.sh (el contenedor de PRUEBAS_DB_CONT), como base.sh, una vez, sin la semilla de pruebas, y lee lo que aplicó");
      llamadas.length = 0;
      m = migrarBaseLocal({ env: {}, correr: BASH([{ status: 1, stdout: "[migrar] aplicando 0277_mandao_cliente.sql", stderr: "NOTICE: y\npsql: ERROR:  relation \"x\" does not exist\n[migrar] ✗ 0277_mandao_cliente.sql: falló (ERROR: relation x). Se detiene aquí: la app sigue con lo de antes." }]) });
      ok(!m.ok && /salió con 1: \[migrar\] ✗ 0277_mandao_cliente\.sql: falló/.test(m.motivo) && !/antes de fallar/.test(m.motivo), `BF 1: si migrar.sh falla, su línea «[migrar] ✗ …» es el motivo (${m.motivo})`);
      m = migrarBaseLocal({ env: {}, correr: BASH([{ status: 1, stdout: "[migrar] aplicando 0276_a.sql\n[migrar] aplicando 0277_b.sql", stderr: "[migrar] ✗ 0277_b.sql: falló" }]) });
      ok(!m.ok && /✗ 0277_b\.sql: falló \(antes de fallar apliqué: 0276_a\.sql\)$/.test(m.motivo), `BF 1: lo que sí quedó aplicado antes de la que falló se dice; la que falló, no (${m.motivo})`);
      m = migrarBaseLocal({ env: {}, correr: BASH([{ status: null, error: new Error("spawnSync bash ETIMEDOUT"), stdout: "", stderr: "" }]) });
      ok(!m.ok && /migrar\.sh pruebas\/fakecompose\.sh x no arrancó o pasó de 15 min.*ETIMEDOUT/.test(m.motivo), "BF 1: migrar.sh que no termina a tiempo → no (con el motivo)");
      ok(JSON.stringify(aplicadasDeMigrar("[migrar] aplicando a.sql\n[migrar] semilla de pruebas al día: 0 aplicadas · 1 s\n[migrar] al día: 3 migraciones (1 nuevas, 0 semillas) · 1 s")) === '{"migraciones":["a.sql"],"semillas":[],"ultima":"a.sql"}', "BF 1: los resúmenes «al día» de migrar.sh no se cuentan como aplicadas");
    }
    {
      const hijo = () => { const h = new EventEmitter(); h.stdout = new EventEmitter(); h.stderr = new EventEmitter(); h.kill = (sig) => { h.matado = sig; setImmediate(() => h.emit("close", null)); }; return h; };
      let visto = null, h2 = null;
      const r1 = await correrCorredor({ nombres: ["evt6c"], url: "http://127.0.0.1:3299", topeMs: 5000, eco: () => {}, lanzar: (cmd, args, o) => { visto = { args, env: o.env }; const h = hijo(); setImmediate(() => { h.stdout.emit("data", `${RLV()}\n`); h.emit("close", 0); }); return h; } });
      ok(r1.codigo === 0 && !r1.pasado && /RESULTADOS/.test(r1.salida) && visto?.env?.PRUEBAS_URL === "http://127.0.0.1:3299" && visto.args.includes("--reintentar") && visto.args.includes("evt6c"), "correrCorredor: lanza pruebas/correr.mjs con --reintentar y PRUEBAS_URL del servidor");
      const r2 = await correrCorredor({ nombres: ["evt6c"], url: "u", topeMs: 20, eco: () => {}, lanzar: () => (h2 = hijo()) });
      ok(r2.pasado === true && h2?.matado === "SIGINT", "correrCorredor: al pasar del tope lo para (SIGINT) y lo dice (pasado)");
    }
    {
      // 12 dic · deMain copia TODO lo local que el fuente de main importa o requiere (recursivo), no una lista fija: con reuso.mjs (BF) la lista fija lo dejaba en null.
      const arch = { "scripts/ci/subir.mjs": 'import { createRequire } from "node:module";\nimport { a } from "./uno.mjs";\nimport { b } from "./dos.mjs";\nexport * from "./cinco.mjs";\nconst L = createRequire(import.meta.url)("../../pruebas/lib/l.cjs");\nexport const marca = a + b + L.k;', "scripts/ci/uno.mjs": 'import { c } from "./tres.mjs";\nexport const a = "x" + c;', "scripts/ci/dos.mjs": 'export const b = "y";', "scripts/ci/tres.mjs": 'export const c = "z";', "scripts/ci/cinco.mjs": 'export const e = 1;', "pruebas/lib/l.cjs": "const o = require('./m.cjs'); module.exports = { k: o.k };", "pruebas/lib/m.cjs": "module.exports = { k: 'w' };" };
      const de = (a) => ({ show: (f) => { if (!(f in a)) throw new Error("no está"); return a[f]; } });
      const m = await deMain(de(arch));
      ok(m?.marca === "xzyw", "deMain: carga también lo local que main importa o requiere (./x.mjs, createRequire(…)(../../x.cjs), recursivo: reuso.mjs, las libs de pruebas/lib y las suyas), no una lista fija");
      for (const falta of ["scripts/ci/tres.mjs", "pruebas/lib/m.cjs", "scripts/ci/cinco.mjs"]) { const { [falta]: _x, ...sin } = arch; let por = ""; if ((await deMain({ ...de(sin), porque: (x) => { por = x; } })) !== null || !por.includes(`falta ${falta} en origin/main`)) ok(false, `deMain: falta ${falta} en main → null y lo nombra (${por})`); }
      ok(true, "deMain: si falta en main algo que importa o requiere (aunque sea de segundo nivel), null como siempre, y dice cuál");
      const ej = { ...arch, "scripts/ci/subir.mjs": `${arch["scripts/ci/subir.mjs"]}\n// createRequire(import.meta.url)("./comentario.cjs")\nexport const ejemplo = 'createRequire(import.meta.url)("../../pruebas/lib/no-existe.cjs")';` };
      ok((await deMain(de(ej)))?.marca === "xzyw", "deMain: un archivo que solo sale en una cadena o un comentario de la herramienta de main no la deja sin cargar");
    }
    {
      // 2 ene · Con la herramienta DE VERDAD (los archivos de este árbol, que son los de main en cuanto suba), no con una de juguete: un cambio solo de diseño contesta
      // «sí»; con algo de lib/, dinero, permisos, pruebas o scripts, «no». Si deMain deja de cargarla por lo que sea, cae aquí y no en silencio.
      const arbol = (f) => readFileSync(join(RAIZ, f), "utf8"), DIS = "apps/web/app/(app)/n/[id]/limpio/FichaLimpia.tsx";
      const con = (mas = {}, show = arbol) => {
        const renglones = { [DIS]: ['<div className="tl-barra" style={{ top: alto }}>'], ...mas }, archivos = Object.keys(renglones);
        return planear({ base: "origin/main", cabeza: "HEAD", mas: [], main: VERDE, io: { head: () => s(3), diff: () => ({ archivos, renglones, info: inf(archivos) }), catalogo: () => catalogoDe([PRU]), buscar: () => () => [], esHead: () => false, validar: null,
          deMain: (porque) => deMain({ show, porque }), duraciones: () => ({}) } });
      };
      let p = await con();
      ok(p.conMain && p.sinMain === "" && p.c.diseno && p.ex.corrida === "despues", `vía rápida de diseño con la herramienta de verdad: un cambio solo de diseño → SÍ (${p.sinMain || p.c.noDiseno || "sí"})`);
      for (const [que, mas] of [["lib/", { "apps/web/lib/nombre.ts": ["export const a = 1;"] }], ["dinero", { "apps/web/app/(app)/pagar/page.tsx": ["const total = 1;"] }], ["permisos", { "packages/db/migrations/9999_x.sql": ["grant select on x to y;"] }],
        ["pruebas", { "pruebas/e2e/evt6c.cjs": ["a();"] }], ["scripts", { "scripts/ci/subir.mjs": ["const a = 1;"] }], ["una señal en el mismo archivo", { [DIS]: ["const r = await fetch('/api/x');"] }]]) {
        p = await con(mas);
        ok(p.conMain && !p.c.diseno && p.ex.corrida !== "despues", `vía rápida de diseño con la herramienta de verdad: diseño y ${que} → NO (${p.c.noDiseno})`);
      }
      p = await con({}, (f) => { if (f === "pruebas/lib/disco.cjs") throw new Error("no está"); return arbol(f); });
      ok(!p.c.diseno && p.ex.corrida === "dirigida" && /falta pruebas\/lib\/disco\.cjs en origin\/main/.test(p.c.noDiseno) && /APAGADA.*pruebas\/lib\/disco\.cjs/.test(avisoSinMain(p.sinMain)), `vía rápida de diseño: si falta en main un archivo que de verdad se carga → NO, y lo nombra (${p.c.noDiseno})`);
      const dichas = [];
      await decidirSubida({ ensayo: true, io: { rama, decir: (l) => dichas.push(String(l)), base: () => [{ ok: true, linea: "CORRIÓ: a." }], main: async () => VERDE, planear: async () => p, locales: async () => [], limpio: () => true, pruebas: {}, evidencia: async () => ({ hallada: null, cadena: null, motivos: [], motivosCadena: [] }) } });
      ok(dichas.some((l) => l.startsWith("AVISO: LA VÍA RÁPIDA DE DISEÑO ESTÁ APAGADA") && l.includes("pruebas/lib/disco.cjs")), "decidirSubida: sin la herramienta de origin/main lo dice en su propia línea, con el archivo");
    }
    {
      const m = await deMain({ show: (f) => (f === "scripts/ci/subir.mjs" ? 'export const marca = "de origin/main"; export const clases = () => ({});' : "") });
      ok(m?.marca === "de origin/main" && (await deMain({ show: () => { throw new Error("no está"); } })) === null, "deMain: carga la herramienta de origin/main (su texto, nunca la de la cabeza); sin ella, null");
    }
    {
      const ioP = (dm) => ({ head: () => s(3), diff: () => ({ archivos: [APP, PRU], renglones: rc, info: inf([APP, PRU]) }), catalogo: () => catalogoDe([PRU]), buscar: () => () => [PRU], esHead: () => false, validar: null, deMain: dm, duraciones: () => ({ evt6c: 20 }) });
      const pl = (dm) => planear({ base: "origin/main", cabeza: "HEAD", mas: [], main: VERDE, io: ioP(dm) });
      let p = await pl(async () => ({ clases, dirigida }));
      ok(p.c.codigo && !p.ex.pruebasAqui && p.ex.noRapida === APAGADA_CODIGO && exigencias(p.c, { main: VERDE, local: p.local, viaRapidaCodigo: true }).pruebasAqui && p.d.pruebas.map((t) => t.nombre).join() === "evt6c" && p.local.ok,
        `planear: con la herramienta de origin/main que también la da por código → «codigo», pero la vía rápida está APAGADA: camino normal (${p.c.noCodigo || p.ex.noRapida})`);
      p = await pl(async () => null);
      ok(!p.c.codigo && !p.ex.pruebasAqui, "planear: sin la herramienta de origin/main → no «codigo»");
      p = await pl(async () => ({ clases: () => { throw new Error("rota"); }, dirigida }));
      ok(!p.c.codigo && /falló \(rota\)/.test(p.c.noCodigo), "planear: la herramienta de origin/main falla → no «codigo» (nunca se juzga con la de la cabeza)");
      p = await pl(async () => { throw new Error("no carga"); });
      ok(!p.c.codigo && !p.ex.pruebasAqui, "planear: deMain lanza → no «codigo»");
    }
    {
      const pCod = { head: s(3), archivos: [APP, PRU], c: { clases: ["codigo"], soloDocumentos: false, noDiseno: "x", diseno: false }, d: { pruebas: [{ nombre: "evt6c", carril: "e2e", archivo: PRU }], errores: [], alrevesEntero: false },
        local: { n: 1, seg: 30, lista: [{ nombre: "evt6c" }] }, ex: { locales: ["tipos", "guardianes", "textos"], corrida: "despues", pruebasAqui: true } };
      const pDir = { ...pCod, c: { ...pCod.c, clases: [] }, ex: { locales: ["tipos", "guardianes", "textos"], corrida: "dirigida" } };
      const DS = async (y = {}, ensayo = false, viaRapidaCodigo = true) => {
        const dichas = [], q = ioQ(y.pruebas ?? {}), limpios = [...(y.limpios ?? [])], ev = { n: 0 }, discos = [];
        const io = { rama, decir: (l) => dichas.push(String(l)), base: () => y.base ?? [{ ok: true, linea: "CORRIÓ: a." }], main: async () => VERDE, planear: async () => y.p ?? pCod,
          locales: async (ls) => ls.map((k) => ({ ok: y.rojo !== k, linea: `${y.rojo === k ? "FALTA" : "CORRIÓ"}: ${k}` })), limpio: () => (limpios.length ? limpios.shift() : true), pruebas: q.io,
          ...(y.disco ? { disco: (o) => { discos.push(o); return y.disco; } } : {}),
          ...(y.imgEv ? { imagenesDeEvidencia: y.imgEv } : {}),
          evidencia: async () => { ev.n++; return y.ev ?? { hallada: null, cadena: null, motivos: [], motivosCadena: [] }; } };
        const r = await decidirSubida(viaRapidaCodigo === "omitir" ? { io, ensayo } : { io, ensayo, viaRapidaCodigo }); return { r, dichas, corrio: q.reg.correr.length, ev: ev.n, discos };
      };
      let d = await DS({}, false, "omitir");
      ok(!d.r.empujar && d.dichas.some((l) => l.startsWith(`FALTA: ${APAGADA_CODIGO}`)), "decidirSubida: con la vía rápida de código APAGADA, una propuesta que la pida no se empuja (FALTA, lo dice)");
      d = await DS();
      ok(d.r.empujar && d.r.falta === 0 && d.corrio === 1 && d.ev === 0 && d.dichas.some((l) => /las pruebas de lo tocado corrieron aquí en verde/.test(l)), "(encendida) decidirSubida: código con todo en verde → corre las pruebas de lo tocado aquí y empuja (sin pedir evidencia)");
      d = await DS({ pruebas: { correr: async () => ({ codigo: 1, salida: RLV({ verdes: [], rojas: ["evt6c"] }), pasado: false }) } });
      const d2 = await DS({ rojo: "tipos" });
      ok(![...d.dichas, ...d2.dichas].some((l) => /corrieron aquí/.test(l)) && d.dichas.some((l) => /NO lo están/.test(l)) && d2.dichas.some((l) => /NO lo están/.test(l)), "decidirSubida: «las pruebas de lo tocado corrieron aquí» solo si corrieron en verde (nunca tras su FALTA o su NO CORRIÓ)");
      d = await DS({}, true);
      ok(!d.r.empujar && d.r.falta === 0 && d.corrio === 1, "decidirSubida: el ensayo no empuja nunca");
      d = await DS({ rojo: "guardianes" });
      ok(!d.r.empujar && d.corrio === 0 && d.dichas.some((l) => /^NO CORRIÓ: las pruebas de lo tocado/.test(l)) && d.r.falta >= 2, "decidirSubida: una comprobación local roja → las pruebas de lo tocado NO CORRIERON (cuenta como FALTA) y no se empuja");
      d = await DS({ pruebas: { servidor: () => ({ ok: true, pid: 9, cwd: "/otra/copia/apps/web", nodeEnv: "development", cadena: DEV }) } });
      ok(!d.r.empujar && d.r.falta >= 1 && d.dichas.some((l) => /^FALTA: pruebas de lo tocado: .*no este árbol/.test(l)), "decidirSubida: el servidor de otro árbol → FALTA y no se empuja");
      d = await DS({ pruebas: { correr: async () => ({ codigo: 1, salida: RLV({ verdes: [], rojas: ["evt6c"] }), pasado: false }) } });
      ok(!d.r.empujar && d.r.falta >= 1, "decidirSubida: RESULTADOS en rojo → no se empuja");
      d = await DS({ limpios: [true, false] });
      ok(!d.r.empujar && d.dichas.some((l) => /las pruebas de lo tocado dejaron el árbol cambiado/.test(l)), "decidirSubida: las pruebas dejan el árbol cambiado → FALTA y no se empuja");
      d = await DS({ limpios: [false] });
      ok(!d.r.empujar && d.corrio === 0 && d.dichas.some((l) => /las comprobaciones dejaron el árbol cambiado/.test(l)), "decidirSubida: las comprobaciones dejan el árbol cambiado → FALTA y no se empuja");
      d = await DS({ base: [{ ok: false, linea: "FALTA: ponerse al día" }] });
      ok(!d.r.empujar && d.corrio === 0, "decidirSubida: a. en rojo → no corre nada y no se empuja");
      // 9 dic · El despliegue entre origin/pruebas y origin/main con HEAD sobre origin/main: se decide con la evidencia (c.), nunca sin ella.
      {
        const PEND = { ok: false, pendienteDeImagenes: true, que: "origin/pruebas (x) va detrás de origin/main (y) y lo que hay entre ambos toca el despliegue (infra/comun/secretos.json)", linea: "FALTA: origin/pruebas (x) va detrás … otra subida espera «verificación · imágenes»" };
        const EVH = { hallada: { id: 77, event: "workflow_dispatch", head_sha: s(3) }, cadena: null, motivos: [], motivosCadena: [] };
        const pedidas = [];
        d = await DS({ p: pDir, base: [PEND, { ok: true, linea: "CORRIÓ: HEAD desciende de origin/main" }], ev: EVH, imgEv: async (r) => { pedidas.push(r.id); return { ok: true, detalle: "«verificación · imágenes» en verde en la corrida 77 (intento 1)" }; } });
        ok(d.r.empujar && d.r.falta === 0 && pedidas.join() === "77" && d.dichas.some((l) => /^PENDIENTE \(se decide con la evidencia del CI, c\.\): origin\/pruebas/.test(l)) && d.dichas.some((l) => /^CORRIÓ: origin\/pruebas .*la evidencia del CI de este mismo árbol \(corrida 77\) trae «verificación · imágenes» en verde .*empujar main y pruebas juntos lleva un árbol con sus imágenes verificadas/.test(l)) && d.dichas.some((l) => /^CORRIÓ: (tipos|guardianes)/.test(l)),
          "base: despliegue pendiente entre pruebas y main + la evidencia de este árbol con imágenes en verde → CORRIÓ y se empuja (las locales corren antes)");
        d = await DS({ p: pDir, base: [PEND], ev: EVH, imgEv: async () => ({ ok: false, motivo: "saltada sin reuso" }) });
        ok(!d.r.empujar && d.r.falta === 1 && d.dichas.some((l) => /^FALTA: origin\/pruebas .*tampoco vale la evidencia de este árbol: saltada sin reuso/.test(l)), "base: la evidencia sin imágenes en verde → FALTA");
        d = await DS({ p: pDir, base: [PEND], ev: EVH, imgEv: async () => { throw new Error("api caída"); } });
        ok(!d.r.empujar && d.dichas.some((l) => /tampoco vale .*api caída/.test(l)), "base: no se pueden leer las imágenes de la evidencia → FALTA");
        d = await DS({ p: pDir, base: [PEND], ev: EVH });
        ok(!d.r.empujar && d.dichas.some((l) => /^FALTA: origin\/pruebas .*tampoco vale/.test(l)), "base: sin io.imagenesDeEvidencia → FALTA");
        d = await DS({ p: pDir, base: [PEND], imgEv: async () => ({ ok: true, detalle: "x" }) });
        ok(!d.r.empujar && d.dichas.some((l) => /^FALTA: origin\/pruebas .*no hay una corrida completa/.test(l)), "base: sin evidencia hallada → FALTA aunque las imágenes dijeran que sí");
        d = await DS({ p: pDir, base: [PEND], ev: { hallada: null, cadena: { r1: { id: 1, head_sha: s(3) }, r2: { id: 2, head_sha: s(3) }, v: { rojas: ["x"] } }, motivos: [], motivosCadena: [] }, imgEv: async () => ({ ok: true, detalle: "x" }) });
        ok(!d.r.empujar && d.dichas.some((l) => /^FALTA: origin\/pruebas .*no hay una corrida completa/.test(l)), "base: con evidencia encadenada (R1 + repaso) → FALTA (solo una corrida completa demuestra las imágenes)");
        d = await DS({ base: [PEND], imgEv: async () => ({ ok: true, detalle: "x" }) });
        ok(!d.r.empujar && d.dichas.some((l) => /^FALTA: origin\/pruebas .*no hay una corrida completa/.test(l)), "base: por la vía rápida (sin evidencia) → FALTA");
        d = await DS({ p: pDir, base: [{ ...PEND, pendienteDeImagenes: false }], ev: EVH, imgEv: async () => ({ ok: true, detalle: "x" }) });
        ok(!d.r.empujar && d.dichas.some((l) => /^NO CORRIÓ: tipos, guardianes, textos \(antes falta a\.\)/.test(l)) && !d.dichas.some((l) => /^(PENDIENTE|CORRIÓ: origin\/pruebas)/.test(l)), "base: el mismo FALTA sin pendienteDeImagenes sigue parando a. (no corre lo local ni se aplaza)");
      }
      // 29 nov · El disco, antes de tipos, guardianes y textos: si falta, nada corre y no se empuja; con sitio, se dice y sigue.
      d = await DS({ disco: { ok: false, linea: "FALTA: poco disco libre: no lancé nada" } });
      ok(!d.r.empujar && d.corrio === 0 && d.r.falta >= 2 && d.dichas.some((l) => /^FALTA: poco disco libre/.test(l)) && !d.dichas.some((l) => /^CORRIÓ: (tipos|guardianes|textos)/.test(l)) && d.dichas.some((l) => /^NO CORRIÓ: tipos, guardianes, textos y las pruebas de lo tocado \(antes falta disco\)/.test(l)), "decidirSubida: sin disco → ni tipos, ni guardianes, ni textos, ni pruebas: FALTA y no se empuja");
      d = await DS({ disco: { ok: true, linea: "CORRIÓ: disco: 9000 MB libres" } });
      ok(d.r.empujar && d.corrio === 1 && d.discos.length === 1 && d.discos[0].conCopia === false && d.dichas.some((l) => /^CORRIÓ: disco: 9000 MB libres/.test(l)), "decidirSubida: con disco → lo dice y sigue (sin copia de referencia si ninguna prueba es al revés)");
      d = await DS({ p: { ...pCod, d: { ...pCod.d, pruebas: [{ nombre: "alrevesX", carril: "alreves", archivo: "pruebas/alreves/alrevesX.cjs" }] } }, disco: { ok: true, linea: "CORRIÓ: disco" } });
      ok(d.discos.length === 1 && d.discos[0].conCopia === true, "decidirSubida: con una prueba al revés entre las de lo tocado → el disco se mide con la copia del árbol");
      d = await DS({ p: pDir, disco: { ok: true, linea: "CORRIÓ: disco" } });
      ok(d.discos.length === 1 && d.discos[0].conSalida === false && d.discos[0].conCopia === false, "decidirSubida: solo tipos, guardianes y textos (camino normal) → no se le pide sitio a la salida de las pruebas");
      ok((await DS({ disco: { ok: true, linea: "CORRIÓ: disco" } })).discos[0].conSalida === true, "decidirSubida: con las pruebas de lo tocado aquí (vía rápida de código) → sí se le pide a la salida");
      d = await DS({ base: [{ ok: false, linea: "FALTA: ponerse al día" }], disco: { ok: true, linea: "CORRIÓ: disco" } });
      ok(d.discos.length === 0, "decidirSubida: a. en rojo → el disco ni se mira");
      d = await DS({ p: pDir });
      ok(!d.r.empujar && d.ev === 1 && d.corrio === 0 && d.dichas.some((l) => /^FALTA: evidencia del CI/.test(l)), "decidirSubida: camino normal sin evidencia del CI → no se empuja");
      d = await DS({ p: pDir, ev: { hallada: { id: 77, event: "workflow_dispatch", head_sha: s(3) }, cadena: null, motivos: [], motivosCadena: [] } });
      ok(d.r.empujar && d.ev === 1, "decidirSubida: camino normal con la corrida verde de este árbol → se empuja");
    }
    {
      // Antes de --dirigida y --repaso (revisión de 6eb4c17): las de punta a punta solo con el servidor de ESTE árbol; sin él, SALTADO y se lanza; con
      // él y una roja, no se lanza; las al revés corren igual (no lo usan).
      const ALR = "pruebas/alreves/alrevesX.cjs", catA = catalogoDe([PRU, ALR]);
      const OTRO = () => ({ ok: true, pid: 9, cwd: "/otra/copia/apps/web", nodeEnv: "development", cadena: DEV });
      const AL = async ({ archivos = [PRU], pr = {}, sinLocal = false } = {}) => {
        const dichas = [], q = ioQ(pr), corridas = [], correr = q.io.correr;
        q.io.correr = (o) => { corridas.push(o.nombres.join(" ")); return correr(o); };
        const io = { catalogo: () => catA, buscar: () => () => [], duraciones: () => ({}), pruebas: q.io, limpio: () => true, decir: (l) => dichas.push(String(l)) };
        const ok2 = await antesDeLanzar({ archivos, head: s(3), sinLocal, io });
        return { ok: ok2, dichas, corridas };
      };
      const verdeDe = async (o) => ({ codigo: 0, salida: `RESULTADOS ${JSON.stringify({ pedidas: o.nombres, verdes: o.nombres, rojas: [], inestables: [], completa: true })}`, pasado: false });
      let a = await AL({ pr: { servidor: OTRO } });
      ok(a.ok && !a.corridas.length && a.dichas.some((l) => /^SALTADO: pruebas locales \(sin servidor de desarrollo de este árbol\): evt6c/.test(l)), "antes de lanzar: una e2e directa sin el servidor de este árbol → «SALTADO: pruebas locales (sin servidor de desarrollo de este árbol)» y se lanza igual");
      a = await AL({ pr: { correr: async () => ({ codigo: 1, salida: RLV({ verdes: [], rojas: ["evt6c"] }), pasado: false }) } });
      ok(!a.ok && a.corridas.join() === "evt6c" && a.dichas.some((l) => /^no se lanzó nada/.test(l)), "antes de lanzar: con el servidor de este árbol y la e2e en rojo → no se lanza nada");
      a = await AL();
      ok(a.ok && a.corridas.join() === "evt6c", "antes de lanzar: con el servidor de este árbol y la e2e en verde → se lanza");
      a = await AL({ archivos: [PRU, ALR], pr: { servidor: OTRO, correr: verdeDe } });
      ok(a.ok && a.corridas.join() === "alrevesX" && a.dichas.some((l) => /^SALTADO: .*evt6c/.test(l)), "antes de lanzar: sin servidor, la e2e se salta (dicho) y la al revés corre igual");
      let vistos = 0;
      a = await AL({ archivos: [ALR], pr: { servidor: () => { vistos++; return OTRO(); }, correr: verdeDe } });
      ok(a.ok && vistos === 0 && a.corridas.join() === "alrevesX", "antes de lanzar: solo al revés → ni se mira el servidor (no lo usan)");
      ok((await AL({ sinLocal: true })).dichas.join() === "SALTADO: pruebas locales (--sin-local)" && (await AL({ archivos: ["apps/web/app/x.tsx"] })).dichas.some((l) => /^NO HAY: pruebas locales/.test(l)), "antes de lanzar: --sin-local se dice; sin ninguna directa, «NO HAY»");
    }
    {
      // AY (28 nov) · La base local de las pruebas: contesta, o se levanta (dockerd, docker start), o ninguna prueba corre.
      const BD = (y = {}) => {
        const reg = { arranques: 0, inicios: [], esperas: 0 }; let docker = y.docker ?? true, estados = y.estados ?? { "tlprueba-db-1": true, "tlprueba-medios-1": true }, base = y.base ?? true;
        const io = { dbCont: "tlprueba-db-1", mediosCont: "tlprueba-medios-1", registro: "/x/dockerd.log",
          listo: () => base && docker && estados["tlprueba-db-1"] === true,
          dockerVivo: () => docker,
          arrancarDocker: async () => { reg.arranques++; if (y.sinDockerd) return { ok: false, motivo: "spawn dockerd ENOENT" }; if (!y.dockerdMuerto) docker = true; return { ok: true }; },
          contenedores: async () => Object.entries(estados).map(([nombre, corriendo]) => ({ nombre, corriendo })),
          iniciar: async (n) => { reg.inicios.push(n); if (y.noInicia) return { ok: false, motivo: "no space left" }; estados = { ...estados, [n]: true }; return { ok: true }; },
          esperarHasta: async (f) => { reg.esperas++; return !!(await f()); } };
        return { reg, run: () => asegurarBase({ io }) };
      };
      let b = BD(); let r = await b.run();
      ok(r.ok && !r.hizo.length && !b.reg.arranques && !b.reg.inicios.length, "asegurarBase: si la base ya contesta, no toca nada");
      b = BD({ docker: false, estados: { "tlprueba-db-1": false, "tlprueba-medios-1": false } }); r = await b.run();
      ok(r.ok && b.reg.arranques === 1 && b.reg.inicios.join() === "tlprueba-db-1,tlprueba-medios-1" && r.hizo[0] === "arranqué dockerd", "asegurarBase: Docker caído → arranca dockerd y los contenedores parados (base y Garage), y espera a que conteste");
      b = BD({ estados: { "tlprueba-db-1": false, "tlprueba-medios-1": true } }); r = await b.run();
      ok(r.ok && !b.reg.arranques && b.reg.inicios.join() === "tlprueba-db-1", "asegurarBase: Docker vivo y la base parada → solo docker start de la base");
      b = BD({ docker: false, sinDockerd: true }); r = await b.run();
      ok(!r.ok && /Docker no está corriendo y no pude arrancarlo.*ENOENT/.test(r.motivo), "asegurarBase: dockerd no arranca → motivo claro");
      b = BD({ docker: false, dockerdMuerto: true }); r = await b.run();
      ok(!r.ok && /no contestó/.test(r.motivo) && !b.reg.inicios.length, "asegurarBase: dockerd arrancó y no contesta → motivo, sin tocar contenedores");
      b = BD({ estados: { "tlprueba-medios-1": true } }); r = await b.run();
      ok(!r.ok && /no existe.*base\.sh/.test(r.motivo) && !b.reg.inicios.length, "asegurarBase: el contenedor de la base no existe → motivo (no se crea una base vacía)");
      b = BD({ estados: { "tlprueba-db-1": false }, noInicia: true }); r = await b.run();
      ok(!r.ok && /docker start tlprueba-db-1 falló.*no space left/.test(r.motivo), "asegurarBase: docker start falla → motivo con su salida");
      b = BD({ base: false }); r = await b.run();
      ok(!r.ok && /pg_isready no contesta/.test(r.motivo), "asegurarBase: arrancado pero sin contestar → motivo (nunca ok)");
      // 2 dic · En un worktree (un ARCHIVO .git) sin PRUEBAS_DB_CONT, ioBase se niega: tlprueba-db-1 es la base de otro. En la copia principal, la de siempre.
      const wt = mkdtempSync(join(tmpdir(), "subir-wt-")), cp = mkdtempSync(join(tmpdir(), "subir-cp-"));
      writeFileSync(join(wt, ".git"), "gitdir: /x\n"); mkdirSync(join(cp, ".git"));
      const ib = (env, raiz) => { try { return ioBase(env, raiz).dbCont; } catch (e) { return `ERROR ${e.message}`; } };
      ok(/^ERROR .*worktree y falta PRUEBAS_DB_CONT/.test(ib({}, wt)) && /^ERROR /.test(ib({ ALREVES_SOLO_TEXTOS: "1" }, wt)) && ib({ PRUEBAS_DB_CONT: "mia-db" }, wt) === "mia-db" && ib({}, cp) === "tlprueba-db-1",
        "ioBase: en un worktree sin PRUEBAS_DB_CONT se niega (también con ALREVES_SOLO_TEXTOS); con ella, esa; en la copia principal, tlprueba-db-1");
      rmSync(wt, { recursive: true, force: true }); rmSync(cp, { recursive: true, force: true });
      let q = await PA({ base: async () => ({ ok: false, motivo: "Docker no está corriendo y no pude arrancarlo (x)" }) });
      ok(falto(q, /^FALTA: la base local de pruebas no contesta: Docker no está corriendo/) && !q.reg.correr.length && !q.reg.migr.length, "pruebasAqui: la base local no contesta → FALTA «la base local de pruebas no contesta: …» y no corre ninguna prueba");
      q = await PA({ base: async () => ({ ok: true, hizo: ["arranqué dockerd", "docker start tlprueba-db-1"] }) });
      ok(q.bien && q.dichas.some((z) => z.ok && /la base local de pruebas estaba caída y la levanté \(arranqué dockerd, docker start tlprueba-db-1\)/.test(z.linea)) && q.reg.correr.length === 1, "pruebasAqui: base levantada por la herramienta → lo dice y corre");
    }
    {
      // 3 dic · `docker start` tras reiniciar el equipo: containerd deja el directorio de ejecución y dice «mkdir …/moby/<id>: file exists». Solo ESE error: se borra ese
      // directorio (estado de ejecución, no datos) y se reintenta UNA vez; cualquier otro error, como siempre.
      const ID = "a".repeat(64), DIR = "/var/run/docker/containerd/daemon/io.containerd.runtime.v2.task/moby";
      const MSG = (dir = DIR, id = ID) => `Error response from daemon: failed to create task for container: failed to create shim task: OCI runtime create failed: mkdir ${dir}/${id}: file exists: unknown`;
      ok(idDeEstadoHuerfano(MSG()) === ID && idDeEstadoHuerfano(MSG("/var/lib/otro")) === null && idDeEstadoHuerfano(MSG(DIR, "a".repeat(63))) === null && idDeEstadoHuerfano(MSG(DIR, "A".repeat(64))) === null
        && idDeEstadoHuerfano(`mkdir ${DIR}/${ID}: permission denied`) === null && idDeEstadoHuerfano("no space left") === null && idDeEstadoHuerfano(undefined) === null, "idDeEstadoHuerfano: solo el error exacto «mkdir …/moby/<64 hex>: file exists» da el id");
      const HU = (y = {}) => {
        const reg = { inicios: 0, limpiados: [] }; let corre = false;
        const io = { dbCont: "tlprueba-db-1", mediosCont: "tlprueba-medios-1", registro: "/x/dockerd.log", listo: () => corre, dockerVivo: () => true, arrancarDocker: async () => ({ ok: true }),
          contenedores: async () => [{ nombre: "tlprueba-db-1", corriendo: corre }],
          iniciar: async () => { reg.inicios++; if (y.siempre || (reg.inicios === 1 && !y.sinPrimero)) { const t = y.salida ?? MSG(); return { ok: false, motivo: t.split("\n")[0].slice(0, 160), salida: t }; } corre = true; return { ok: true }; },
          esperarHasta: async (f) => !!(await f()) };
        if (!y.sinLimpiar) io.limpiarEstado = async (n, id) => { reg.limpiados.push(`${n}:${id}`); return y.limpiaMal ? { ok: false, motivo: "permission denied" } : { ok: true }; };
        return { reg, run: () => asegurarBase({ io }) };
      };
      let h = HU(), r = await h.run();
      ok(r.ok && h.reg.inicios === 2 && h.reg.limpiados.join() === `tlprueba-db-1:${ID}` && r.hizo.join(" | ") === `borré el estado de ejecución huérfano de tlprueba-db-1 (${ID.slice(0, 12)}) | docker start tlprueba-db-1`, "asegurarBase: docker start dice «mkdir …/moby/<id>: file exists» → borra ese estado y reintenta; arranca");
      h = HU({ siempre: true }); r = await h.run();
      ok(!r.ok && h.reg.inicios === 2 && h.reg.limpiados.length === 1 && /docker start tlprueba-db-1 falló/.test(r.motivo), "asegurarBase: si el reintento también falla, no insiste (un solo borrado, dos intentos) y lo informa");
      h = HU({ salida: "Error response from daemon: no space left on device" }); r = await h.run();
      ok(!r.ok && h.reg.inicios === 1 && !h.reg.limpiados.length && /docker start tlprueba-db-1 falló.*no space left/.test(r.motivo), "asegurarBase: cualquier otro error de docker start se informa como siempre, sin borrar nada");
      h = HU({ salida: MSG("/var/lib/docker/otro") }); r = await h.run();
      ok(!r.ok && h.reg.inicios === 1 && !h.reg.limpiados.length, "asegurarBase: «file exists» en otra ruta no se toca");
      h = HU({ limpiaMal: true }); r = await h.run();
      ok(!r.ok && h.reg.inicios === 1 && /no pude borrar su estado de ejecución huérfano aaaaaaaaaaaa.*permission denied/.test(r.motivo), "asegurarBase: si no puede borrar el estado, lo dice y no reintenta");
      h = HU({ sinLimpiar: true }); r = await h.run();
      ok(!r.ok && h.reg.inicios === 1, "asegurarBase: sin forma de limpiar (io sin limpiarEstado) → error como siempre");
    }
    {
      // 3 dic · Los teléfonos de prueba 570-555 (10 000): al pasar del 90 % ocupados, antes de la parte local, la base local se recrea sola y se sigue (una línea en el registro).
      const TF = (y = {}) => {
        const reg = { recrear: 0, base: 0 };
        return { reg, io: { contar: async () => { if (y.sinCuenta) throw new Error("psql: no connection"); return { ocupados: y.ocupados ?? 100, total: 10000, umbral: 0.9 }; }, orden: () => "docker rm -f X && bash pruebas/servir/base.sh",
          recrear: async () => { reg.recrear++; return y.recreaMal ? { ok: false, motivo: "docker: sin espacio" } : { ok: true }; }, base: async () => { reg.base++; return y.baseMuda ? { ok: false, motivo: "pg_isready no contesta" } : { ok: true, hizo: [] }; } } };
      };
      let t = TF(), r = await cuidarTelefonos({ io: t.io });
      ok(r.ok && r.linea === "" && !t.reg.recrear, "teléfonos de prueba: poco ocupados → no hace nada (sin línea)");
      t = TF({ ocupados: 8999 }); r = await cuidarTelefonos({ io: t.io });
      ok(r.ok && !t.reg.recrear, "teléfonos de prueba: 8 999 de 10 000 (bajo el 90 %) → no recrea");
      t = TF({ ocupados: 9000 }); r = await cuidarTelefonos({ io: t.io });
      ok(r.ok && t.reg.recrear === 1 && t.reg.base === 1 && /^CORRIÓ: teléfonos de prueba 570-555: 9000 de 10000 ocupados \(90 %.*recreé la base local \(docker rm -f X && bash pruebas\/servir\/base\.sh\) y sigo/.test(r.linea), "teléfonos de prueba: 9 000 de 10 000 (el 90 %) → recrea la base con la orden de telefono-libre y deja su línea");
      t = TF({ ocupados: 9500, recreaMal: true }); r = await cuidarTelefonos({ io: t.io });
      ok(!r.ok && /^FALTA: .*9500 de 10000.*no pude recrear la base local \(docker: sin espacio\).*ninguna prueba corrió.*bash pruebas\/servir\/base\.sh/.test(r.linea) && !t.reg.base, "teléfonos de prueba: si no puede recrear la base → FALTA con la orden a mano");
      t = TF({ ocupados: 9500, baseMuda: true }); r = await cuidarTelefonos({ io: t.io });
      ok(!r.ok && /recreé la base local .* y no contesta: pg_isready no contesta/.test(r.linea), "teléfonos de prueba: recreada y sin contestar → FALTA");
      t = TF({ sinCuenta: true }); r = await cuidarTelefonos({ io: t.io });
      ok(r.ok && !t.reg.recrear && /^SALTADO: no pude contar los teléfonos.*psql: no connection/.test(r.linea), "teléfonos de prueba: sin poder contar → SALTADO dicho (no se recrea a ciegas)");
      let q = await PA({ telefonos: TF({ ocupados: 9400 }).io });
      ok(q.bien && q.dichas.some((z) => z.ok && /^CORRIÓ: teléfonos de prueba 570-555: 9400 de 10000/.test(z.linea)) && q.reg.correr.length === 1, "pruebasAqui: teléfonos pasados del 90 % → recrea la base, lo dice y corre");
      q = await PA({ telefonos: TF({ ocupados: 9400, recreaMal: true }).io });
      ok(falto(q, /^FALTA: teléfonos de prueba 570-555/) && !q.reg.correr.length, "pruebasAqui: no se pudo recrear la base de teléfonos → FALTA y no corre ninguna prueba");
      q = await PA({ telefonos: TF({ ocupados: 100 }).io });
      ok(q.bien && !q.dichas.some((z) => /teléfonos de prueba/.test(z.linea)), "pruebasAqui: teléfonos bien → ni una línea de más");
      // La base recreada trae clave NUEVA: un servidor de desarrollo ya levantado sigue con la vieja → FALTA (solo si hay pruebas de punta a punta); la orden se arma sin shell injection.
      const SV = (vivo) => ({ ...TF({ ocupados: 9400 }).io, servidorVivo: async () => vivo });
      r = await cuidarTelefonos({ io: SV(true), necesitaServidor: true });
      ok(!r.ok && /^FALTA: reinicia el servidor de desarrollo \(la base cambió de clave\)/.test(r.linea), "teléfonos de prueba: recreada y con un servidor levantado con la clave vieja → FALTA «reinicia el servidor (la base cambió de clave)»");
      r = await cuidarTelefonos({ io: SV(true), necesitaServidor: false }); const r2 = await cuidarTelefonos({ io: SV(false), necesitaServidor: true });
      ok(r.ok && r2.ok && /DATABASE_URL nueva/.test(r.linea), "teléfonos de prueba: sin pruebas de punta a punta, o sin servidor levantado → sigue");
      q = await PA({ telefonos: SV(true) }); // la prueba por defecto de PA es de punta a punta
      ok(falto(q, /^FALTA: reinicia el servidor de desarrollo \(la base cambió de clave\)/) && !q.reg.correr.length, "pruebasAqui: base recreada con servidor de la clave vieja → FALTA y no corre");
      r = await cuidarTelefonos({ io: { ...TF({ ocupados: 9400 }).io, orden: () => { throw new Error("nombre no válido"); } } });
      ok(!r.ok && /no puedo armar la orden.*nombre no válido/.test(r.linea), "teléfonos de prueba: sin poder armar la orden → FALTA (no recrea a ciegas)");
      {
        const TB = createRequire(import.meta.url)("../../pruebas/lib/telefono-base.cjs");
        // 3 dic · En un worktree, sin PRUEBAS_DB_CONT el nombre por defecto se niega (base-explicita): el caso espera lo que toca en cada copia.
        const enWT = createRequire(import.meta.url)("../../pruebas/lib/base-explicita.cjs").esWorktree(fileURLToPath(new URL("../..", import.meta.url)));
        const niega = (f) => { try { f(); return false; } catch { return true; } };
        const o = TB.ordenRecrear({ PRUEBAS_DB_CONT: "mi-db_1.x", PRUEBAS_SALIDA: "/a b/it's" });
        ok(o === "docker rm -f 'mi-db_1.x' && docker volume rm 'mi-db_1.x-data' && PRUEBAS_SALIDA='/a b/it'\\''s' PRUEBAS_DB_CONT='mi-db_1.x' bash pruebas/servir/base.sh" && (enWT ? niega(() => TB.ordenRecrear({})) : TB.ordenRecrear({}).startsWith("docker rm -f 'tlprueba-db-1' && ")), "ordenRecrear: contenedor y valores PRUEBAS_* entre comillas");
        let malos = 0; for (const n of ["x; rm -rf /", "a b", "$(id)", "-x", "A", "", "a`b"]) { try { if (n === "") { TB.ordenRecrear({ PRUEBAS_DB_CONT: n }); malos++; } else { TB.ordenRecrear({ PRUEBAS_DB_CONT: n }); malos++; } } catch { /* bien */ } }
        ok(malos === (enWT ? 0 : 1) && niega(() => TB.dbDe({})) === enWT, "ordenRecrear: un nombre de contenedor con algo fuera de [a-z0-9_.-] da error (solo el vacío cae en el de por defecto)");
        ok(leerDatabaseUrl("A=1\nDATABASE_URL=postgres://u:p@127.0.0.1:5432/tolatino\nB=2") === "postgres://u:p@127.0.0.1:5432/tolatino" && leerDatabaseUrl("X=1") === null && leerDatabaseUrl("DATABASE_URL=") === null
          && secretosDe({ PRUEBAS_SECRETOS: "/z/s.env" }) === "/z/s.env" && secretosDe({ PRUEBAS_SALIDA: "/o" }) === "/o/secretos.env", "secretos.env: la DATABASE_URL nueva se relee de donde base.sh la escribe");
      }
    }
    {
      // AY (28 nov) · El CI sale a la vez que las pruebas locales; una roja aquí (o sin poder correrlas) lo cancela; en verde se sigue.
      const catA = catalogoDe([PRU]), tiempo = [];
      const FCI = (y = {}) => {
        const dichas = [], llamadas = { lanzar: 0, cancelar: [], nuevas: 0 };
        const io = { repo: "o/r", texto: "gh workflow run ci.yml", decir: (l) => dichas.push(String(l)),
          lanzar: async (est) => { llamadas.lanzar++; tiempo.push("lanzar"); est.antes = new Set([1]); if (y.lanzaFalla) throw new SinGithub("su corrida no apareció en 2 min"); await new Promise((r) => setTimeout(r, y.demora ?? 5)); return { id: 9001 }; },
          cancelar: (id) => { llamadas.cancelar.push(id); if (y.cancelaFalla) throw new Error("HTTP 409: Cannot cancel a workflow run that is completed"); },
          nuevas: () => { llamadas.nuevas++; return y.nuevas ?? []; } };
        return { ci: ciParalelo({ io }), dichas, llamadas };
      };
      const AC = async ({ ci, pr = {}, archivos = [PRU], sinLocal = false, disco = null, cat = catA } = {}) => {
        const dichas = [], discos = [], q2 = ioQ(pr), correr = q2.io.correr;
        q2.io.correr = async (o) => { tiempo.push("correr"); return correr(o); };
        const io = { catalogo: () => cat, buscar: () => () => [], duraciones: () => ({}), pruebas: q2.io, limpio: () => true, decir: (l) => dichas.push(String(l)), ...(disco ? { disco: (o) => { discos.push(o); return disco; } } : {}) };
        return { ok: await antesDeLanzar({ archivos, head: s(3), sinLocal, io, ci: ci.ci }), dichas, reg: q2.reg, discos };
      };
      const rojo = { correr: async () => ({ codigo: 1, salida: RLV({ verdes: [], rojas: ["evt6c"] }), pasado: false }) };
      tiempo.length = 0;
      let f = FCI(), a = await AC({ ci: f, pr: rojo });
      ok(!a.ok && tiempo.join() === "lanzar,correr" && f.llamadas.cancelar.join() === "9001" && a.dichas.some((l) => /^FALTA: pruebas de lo tocado aquí.*en rojo aquí: evt6c/.test(l)) && [...a.dichas, ...f.dichas].some((l) => /^CANCELADA: la corrida 9001 del CI/.test(l)) && a.dichas.some((l) => /^no se lanzó nada: la corrida del CI se canceló/.test(l)),
        "AY: una prueba local en rojo → el CI ya había salido (a la vez), se CANCELA esa corrida, sale el FALTA «en rojo aquí» y no se sigue");
      tiempo.length = 0; f = FCI(); a = await AC({ ci: f });
      ok(a.ok && tiempo.join() === "lanzar,correr" && !f.llamadas.cancelar.length && f.ci.promesa && (await f.ci.promesa).id === 9001, "AY: locales en verde → el CI sale a la vez, no se cancela nada y se sigue esperando a esa corrida");
      f = FCI(); a = await AC({ ci: f, pr: { base: async () => ({ ok: false, motivo: "Docker no está corriendo y no pude arrancarlo (x)" }) } });
      ok(!a.ok && f.llamadas.cancelar.join() === "9001" && !a.reg.correr.length, "AY: la base local no contesta (las pruebas no pueden correr) → también se cancela el CI y no corre ninguna prueba");
      f = FCI({ cancelaFalla: true }); a = await AC({ ci: f, pr: rojo });
      ok(!a.ok && f.dichas.some((l) => /^FALTA: NO PUDE CANCELAR la corrida 9001 del CI.*HTTP 409.*gh run cancel 9001 --repo o\/r/.test(l)) && a.dichas.some((l) => /^no se lanzó nada: la corrida del CI NO SE PUDO CANCELAR/.test(l)), "AY: si la cancelación falla, lo dice a gritos con la orden para cancelar a mano");
      f = FCI({ lanzaFalla: true, nuevas: [{ id: 77 }] }); a = await AC({ ci: f, pr: rojo });
      ok(!a.ok && f.llamadas.cancelar.join() === "77" && f.llamadas.nuevas === 1, "AY: el lanzamiento no vio su corrida y las locales salen rojas → se busca la corrida nueva de este commit y se cancela");
      f = FCI({ lanzaFalla: true }); a = await AC({ ci: f, pr: rojo });
      ok(!a.ok && !f.llamadas.cancelar.length && f.dichas.some((l) => /^FALTA: NO PUDE CANCELAR la corrida del CI.*no la encuentro.*actions/.test(l)), "AY: sin encontrar ninguna corrida que cancelar, lo dice a gritos (mira GitHub)");
      f = FCI(); await f.ci.lanzar(); ok(f.ci.cancelarYa("abortado") === true && f.llamadas.cancelar.join() === "9001", "AY: abortar (Ctrl-C) con la corrida ya encontrada → la cancela al momento");
      f = FCI(); f.ci.lanzar(); await new Promise((r) => setImmediate(r)); ok(f.ci.cancelarYa("abortado") === false && f.llamadas.nuevas === 1 && f.llamadas.cancelar.length === 0 && f.dichas.some((l) => /^FALTA: NO PUDE CANCELAR la corrida del CI.*no la encuentro/.test(l)), "AY: abortar antes de saber su id → busca la corrida nueva de este commit y, si no la encuentra, lo dice a gritos");
      await f.ci.promesa;
      f = FCI(); a = await AC({ ci: f, sinLocal: true });
      ok(a.ok && f.llamadas.lanzar === 0 && !f.llamadas.cancelar.length, "AY: --sin-local → no se lanza nada aquí (se lanza después, como siempre)");
      f = FCI(); a = await AC({ ci: f, archivos: ["apps/web/app/x.tsx"] });
      ok(a.ok && f.llamadas.lanzar === 0, "AY: sin ninguna prueba local que correr → el CI se lanza después, como siempre");
      f = FCI({ demora: 1 }); a = await AC({ ci: f, pr: { correr: async () => { await new Promise((r) => setTimeout(r, 40)); return { codigo: 0, salida: RLV(), pasado: false }; } } });
      ok(a.ok && f.ci.run?.id === 9001 && a.dichas.some((l) => /CORRIÓ: pruebas de lo tocado aquí/.test(l)), "AY: el CI termina de lanzarse antes que las locales → igual se espera a las locales antes de seguir");
      // 29 nov · El disco, ANTES de lanzar la corrida del CI y de correr nada (ENOSPC al copiar el árbol, tras 130 s de guardianes y con el CI ya lanzado).
      tiempo.length = 0; f = FCI(); a = await AC({ ci: f, disco: { ok: false, linea: "FALTA: poco disco libre: no lancé nada (ni guardianes ni la corrida del CI)" } });
      ok(!a.ok && !tiempo.length && f.llamadas.lanzar === 0 && !f.llamadas.cancelar.length && !a.reg.correr.length && a.dichas.some((l) => /^FALTA: poco disco libre/.test(l)) && a.dichas.some((l) => /^no se lanzó nada: ni las pruebas locales ni la corrida del CI/.test(l)),
        "disco: sin sitio → no se lanza la corrida del CI, no corre ninguna prueba y no hay nada que cancelar");
      tiempo.length = 0; f = FCI(); a = await AC({ ci: f, disco: { ok: true, linea: "CORRIÓ: disco: 9000 MB libres" } });
      ok(a.ok && tiempo.join() === "lanzar,correr" && a.discos.length === 1 && a.discos[0].conCopia === false && a.dichas.some((l) => /^CORRIÓ: disco/.test(l)), "disco: con sitio → se dice y el CI y las pruebas siguen a la vez, como siempre (sin copia de árbol si no hay una al revés)");
      const ALRX = "pruebas/alreves/alrevesX.cjs"; f = FCI(); a = await AC({ ci: f, archivos: [ALRX], cat: catalogoDe([PRU, ALRX]), disco: { ok: true, linea: "CORRIÓ: disco" }, pr: { correr: async (o) => ({ codigo: 0, salida: RLV({ pedidas: o.nombres, verdes: o.nombres }), pasado: false }) } });
      ok(a.ok && a.discos.length === 1 && a.discos[0].conCopia === true, "disco: con una prueba al revés entre las locales → se mide también la copia de referencia del árbol");
      // Si todo lo local era de punta a punta y no hay servidor de este árbol, aquí no corre nada: el disco ni se mira y el CI se lanza después, como antes.
      f = FCI(); a = await AC({ ci: f, disco: { ok: false, linea: "FALTA: poco disco libre" }, pr: { servidor: () => ({ ok: true, pid: 9, cwd: "/otra/copia/apps/web", nodeEnv: "development", cadena: DEV }) } });
      ok(a.ok && !a.discos.length && f.llamadas.lanzar === 0 && a.dichas.some((l) => /^SALTADO: pruebas locales \(sin servidor/.test(l)), "disco: lo local era solo punta a punta sin servidor → SALTADO como antes (el disco no se mira y el CI se lanza después)");
      f = FCI(); a = await AC({ ci: f, sinLocal: true, disco: { ok: false, linea: "FALTA: poco disco libre" } });
      ok(a.ok && !a.discos.length, "disco: --sin-local no corre nada aquí → no hay disco que mirar");
      {
        // 3 dic · Los contenedores parados se INYECTAN (antes se le preguntaba a Docker y el caso salía rojo o verde según lo que hubiera parado en la
        // máquina: «docker ps -a» solo sale sin ninguno parado). Los dos textos, cada uno con su lista.
        const SIM = { ...process.env, PRUEBAS_DISCO_LIBRE_SIMULADO_MB: "10" }, conParados = (parados) => (o) => DISCO.comprobar({ ...o, parados });
        const poco = comprobarDisco({ conCopia: true, env: SIM, comprobar: conParados([]) }), mucho = comprobarDisco({ conCopia: true, env: { ...process.env, PRUEBAS_DISCO_LIBRE_SIMULADO_MB: "1000000" }, comprobar: conParados([]) });
        const uno = comprobarDisco({ conCopia: true, env: SIM, comprobar: conParados(["tlprueba-zz-1"]) }), sinDocker = comprobarDisco({ conCopia: true, env: SIM, comprobar: conParados(null) });
        const comun = (x) => !x.ok && /^FALTA: poco disco libre: no lancé nada/.test(x.linea) && /node pruebas\/correr\.mjs --limpiar/.test(x.linea) && /git worktree/.test(x.linea);
        ok(comun(poco) && /\(ninguno parado ahora\) mira: docker ps -a --filter "name=tlprueba-"/.test(poco.linea) && !/docker rm -v tlprueba-/.test(poco.linea) && mucho.ok && /^CORRIÓ: disco:/.test(mucho.linea),
          "disco: comprobarDisco con poco espacio SIMULADO (PRUEBAS_DISCO_LIBRE_SIMULADO_MB) y ningún contenedor parado → FALTA con las órdenes para liberar y «docker ps -a» para mirar; con mucho → CORRIÓ");
        ok(comun(uno) && /docker rm -v tlprueba-zz-1 && docker volume rm tlprueba-zz-1-data/.test(uno.linea) && !/ninguno parado ahora/.test(uno.linea),
          "disco: con un contenedor de pruebas parado, la orden exacta para quitarlo y su volumen (inyectado: no depende de lo que haya parado en la máquina)");
        ok(comun(sinDocker) && /\(no pude preguntar a Docker\) mira: docker ps -a/.test(sinDocker.linea), "disco: sin poder preguntar a Docker, lo dice y da la orden para mirar");
      }
    }
    {
      // 29 nov · Lo que no cabe en el tope local NO se arranca aquí: queda solo para el CI, se dice, y NO cancela la corrida del CI. La duración LOCAL
      // medida se guarda (fuera del repo) y manda sobre la del CI; si el tope corta a una prueba, se anota lo que llevaba.
      const LARGA = "pruebas/e2e/larga9x.cjs", catL = catalogoDe([PRU, LARGA]);
      let R2 = recortarLocal([{ nombre: "larga9x", carril: "e2e", por: ["cambiada"] }], { larga9x: 700 });
      ok(!R2.correr.length && R2.soloCI.length === 1 && R2.soloCI[0].s === 1050 && lineaSoloCI(R2.soloCI[0]) === "SOLO EN EL CI (no cabe en el tope local: ~1050 s): larga9x", "solo en el CI: una prueba que ella sola no cabe (700 s × 1,5 > 10 min) no se arranca, ni siendo la única ni la cambiada, y la línea dice «SOLO EN EL CI (no cabe en el tope local: ~N s): <prueba>»");
      const AL2 = async ({ dur = { larga9x: 700, evt6c: 20 }, archivos = [PRU, LARGA], pr = {} } = {}) => {
        const dichas = [], ev = { lanzar: 0, cancelar: [] }, q2 = ioQ(pr), corridas = [], correr = q2.io.correr;
        q2.io.correr = (o) => { corridas.push(o.nombres.join(" ")); return correr(o); };
        const ci = { lanzar: () => { ev.lanzar++; }, cancelar: async (m) => { ev.cancelar.push(m); return true; } };
        const io = { catalogo: () => catL, buscar: () => () => [], duraciones: () => dur, pruebas: q2.io, limpio: () => true, decir: (l) => dichas.push(String(l)) };
        return { ok: await antesDeLanzar({ archivos, head: s(3), io, ci }), dichas, ev, corridas };
      };
      let a2 = await AL2();
      ok(a2.ok && a2.corridas.join() === "evt6c" && a2.dichas.includes("SOLO EN EL CI (no cabe en el tope local: ~1050 s): larga9x") && a2.ev.lanzar === 1 && !a2.ev.cancelar.length, "solo en el CI: la que no cabe no corre aquí y la que sí cabe corre; el CI sale y NO se cancela");
      a2 = await AL2({ archivos: [LARGA] });
      ok(a2.ok && !a2.corridas.length && a2.dichas.includes("SOLO EN EL CI (no cabe en el tope local: ~1050 s): larga9x") && a2.dichas.some((l) => /^NO HAY: pruebas locales · ninguna cabe en el tope local/.test(l)) && !a2.ev.cancelar.length, "solo en el CI: si ninguna cabe, no corre nada aquí, se dice y no se cancela nada (el CI se lanza después, como siempre)");
      a2 = await AL2({ dur: { larga9x: 100, evt6c: 20 }, pr: { correr: async (o) => ({ codigo: 0, salida: `RESULTADOS ${JSON.stringify({ pedidas: o.nombres, verdes: o.nombres, rojas: [], inestables: [], completa: true })}`, pasado: false }) } });
      ok(a2.ok && a2.corridas.join().split(" ").sort().join(" ") === "evt6c larga9x" && !a2.dichas.some((l) => /^SOLO EN EL CI/.test(l)), "cabe → corre: las dos caben (100 s × 1,5 + 20 s × 1,5) y corren aquí");
      a2 = await AL2({ pr: { correr: async () => ({ codigo: 1, salida: RLV({ verdes: [], rojas: ["evt6c"] }), pasado: false }) } });
      ok(!a2.ok && a2.ev.cancelar.length === 1 && a2.dichas.includes("SOLO EN EL CI (no cabe en el tope local: ~1050 s): larga9x"), "solo en el CI: lo que sí cabe y sale en rojo aquí cancela la corrida del CI como siempre");
      // Las duraciones locales: archivo fuera del repo, por nombre, lo último gana; nunca falla.
      const mem = {}, fsM = { leer: (f) => { if (!(f in mem)) throw new Error("ENOENT"); return mem[f]; }, escribir: (f, t) => { mem[f] = t; } };
      const RUTA = rutaDuracionesLocales({ PRUEBAS_SALIDA: "/tmp/sal-x" });
      ok(RUTA === "/tmp/sal-x/duraciones-locales.json" && !RUTA.startsWith(RAIZ) && JSON.stringify(leerDuracionesLocales({ ruta: RUTA, fsio: fsM })) === "{}", "duraciones locales: viven en $PRUEBAS_SALIDA (fuera del repo); sin archivo, nada");
      ok(anotarDuracionesLocales({ a1x: 12.4, b1x: 700, "mala nombre": 3, c1x: -1, d1x: NaN }, { ruta: RUTA, fsio: fsM }) && JSON.stringify(leerDuracionesLocales({ ruta: RUTA, fsio: fsM })) === JSON.stringify({ a1x: 12, b1x: 700 }), "duraciones locales: se anotan por nombre y redondeadas (lo raro no)");
      anotarDuracionesLocales({ b1x: 90, e1x: 5 }, { ruta: RUTA, fsio: fsM });
      ok(JSON.stringify(leerDuracionesLocales({ ruta: RUTA, fsio: fsM })) === JSON.stringify({ a1x: 12, b1x: 90, e1x: 5 }) && !anotarDuracionesLocales({}, { ruta: RUTA, fsio: fsM }) && !anotarDuracionesLocales({ a1x: 1 }, { ruta: RUTA, fsio: { leer: fsM.leer, escribir: () => { throw new Error("disco lleno"); } } }), "duraciones locales: lo último medido gana y las demás quedan; sin nada que anotar o sin poder escribir, false (nunca lanza)");
      mem[RUTA] = "{ no es json"; ok(JSON.stringify(leerDuracionesLocales({ ruta: RUTA, fsio: fsM })) === "{}", "duraciones locales: un archivo ilegible se ignora");
      {
        // Caducidad: 48 h (12 h la cortada); el formato viejo cuenta como caducado.
        let t = Date.parse("2026-11-29T10:00:00Z"); const hora = () => t, h = (n) => n * 3_600_000, L = () => leerDuracionesLocales({ ruta: RUTA, fsio: fsM, ahora: hora });
        mem[RUTA] = "";
        anotarDuracionesLocales({ a1x: 30, b1x: 770 }, { ruta: RUTA, fsio: fsM, ahora: hora, cortada: "b1x" });
        ok(L().a1x === 30 && L().b1x === 770, "caducidad: una medida reciente manda");
        t += h(13); ok(L().a1x === 30 && !("b1x" in L()), "caducidad: la cortada (cota inferior) caduca a las 12 h; la normal sigue");
        t += h(35); ok(L().a1x === 30, "caducidad: a las 48 h justas todavía vale");
        t += h(1) + 1; ok(!("a1x" in L()) && JSON.stringify(L()) === "{}", "caducidad: pasadas 48 h la medida se ignora (manda la del CI)");
        anotarDuracionesLocales({ c1x: 5 }, { ruta: RUTA, fsio: fsM, ahora: hora });
        ok(JSON.stringify(Object.keys(JSON.parse(mem[RUTA]).seg)) === '["c1x"]', "caducidad: al anotar, las caducadas se van del archivo");
        mem[RUTA] = JSON.stringify({ seg: { a1x: 12, b1x: 700 } });
        ok(JSON.stringify(L()) === "{}" && anotarDuracionesLocales({ a1x: 9 }, { ruta: RUTA, fsio: fsM, ahora: hora }) && JSON.stringify(L()) === '{"a1x":9}', "caducidad: el formato viejo ({ nombre: número }) se ignora sin lanzar y el archivo se renueva al anotar");
      }
      const cola = "  ✓ a1x     12 ✓    30 s\n2026-11-29T10:00:00.1Z ✗ b1x      3 ✓   700 s  · se cayó\n✓ guardianes-inicio  9 ✓  99 s\nnada\n";
      ok(JSON.stringify(medidasDelCorredor(cola)) === JSON.stringify({ a1x: 30, b1x: 700, "guardianes-inicio": 99 }) && JSON.stringify(medidasDelCorredor(cola, ["a1x", "b1x"])) === JSON.stringify({ a1x: 30, b1x: 700 }), "medidas del corredor: lee «✓/✗ <prueba> <n> ✓ <s> s» (con sangría u hora) y solo las pedidas");
      // Estimación mala: el tope corta a mitad → se corta como hoy y se anota lo que llevaba la que iba corriendo.
      const hijo2 = () => { const h = new EventEmitter(); h.stdout = new EventEmitter(); h.stderr = new EventEmitter(); h.kill = (sig) => { h.matado = sig; setImmediate(() => h.emit("close", null)); }; return h; };
      let reloj2 = 0, h3 = null;
      const rc = await correrCorredor({ nombres: ["a1x", "b1x", "c1x"], url: "u", topeMs: 30, eco: () => {}, ahora: () => reloj2, lanzar: () => { h3 = hijo2(); setTimeout(() => { reloj2 = 30_000; h3.stdout.emit("data", "✓ a1x     12 ✓    30 s\n"); reloj2 = 800_000; }, 5); return h3; } });
      ok(rc.pasado && h3.matado === "SIGINT" && rc.cortada === "b1x" && rc.medidas.a1x === 30 && rc.medidas.b1x === 770 && !("c1x" in rc.medidas), "estimación mala: el tope corta (SIGINT) como hoy; la que iba corriendo (b1x) llevaba 770 s desde que terminó a1x: se anota lo medido y la cortada");
      const anot = []; q = await PA({ correr: async () => ({ codigo: 130, salida: RLV({ completa: false }), pasado: true, cortada: "b1x", medidas: { a1x: 30, b1x: 770 } }), anotar: (m) => { anot.push(m); return true; } });
      ok(falto(q, /pasaron del tope.*b1x, llevaba al menos 770 s: lo anoté/) && anot.length === 1 && anot[0].b1x === 770, "estimación mala: sigue siendo el FALTA honesto de hoy (camino normal), con la duración real anotada para la próxima");
      anot.length = 0; q = await PA({ correr: async (o) => ({ codigo: 0, salida: RLV(), pasado: false, medidas: { evt6c: 41 } }), anotar: (m) => { anot.push(m); return true; } });
      ok(q.bien && anot.length === 1 && anot[0].evt6c === 41, "tras cada corrida local en verde también se anota lo que tardó cada prueba");
    }
    {
      // 29 nov · Una migración que redefine una función elige las pruebas al revés que nombran la función y las que nombran el archivo de su última
      // definición anterior (la 0246 redefinió com_votes_antes y alreves5b, que inyectaba su defecto en la 0244, no salió elegida).
      const M46 = "packages/db/migrations/0246_x.sql", M44 = "packages/db/migrations/0244_votos.sql";
      const catM = catalogoDe(["pruebas/alreves/alreves5b.cjs", "pruebas/alreves/alreves9z.cjs", "pruebas/e2e/com5g.cjs", "pruebas/alreves/alreves1a.cjs"]);
      const busM = (a) => ({ com_votes_antes: ["pruebas/alreves/alreves5b.cjs", "pruebas/e2e/com5g.cjs"], [M44]: ["pruebas/alreves/alreves9z.cjs"] })[a] ?? [];
      const migrM = { texto: (f) => (f === M46 ? "-- x\nCREATE OR REPLACE FUNCTION public.com_votes_antes(a uuid)\nreturns int as $$ select 1 $$;\ncreate function otra_cosa ()" : ""), antes: (x, f) => (x === "com_votes_antes" && f === M46 ? M44 : null) };
      ok(funcionesDe("create or replace function public.a_b(x int)\ncreate function \"c_d\" (\nCREATE OR REPLACE FUNCTION e_f(").join() === "a_b,c_d,e_f" && funcionesDe("create or replace function sin_parentesis").length === 0 && !funcionesDe("select 1").length, "migración: funcionesDe lee «create [or replace] function X(» (con esquema, comillas o espacio)");
      const dM = dirigida({ archivos: [M46], catalogo: catM, buscar: busM, migr: migrM }), sM = seleccionDirecta({ archivos: [M46], catalogo: catM, buscar: busM, migr: migrM });
      ok(dM.pruebas.map((t) => t.nombre).sort().join() === "alreves5b,alreves9z" && dM.pruebas.find((t) => t.nombre === "alreves5b").por.some((x) => /nombra la función com_votes_antes, que redefine 0246_x\.sql/.test(x)) && dM.pruebas.find((t) => t.nombre === "alreves9z").por.some((x) => /nombra 0244_votos\.sql, la última definición de com_votes_antes antes de 0246_x\.sql/.test(x)), "migración: una nueva que redefine com_votes_antes elige alreves5b (nombra la función) y la que nombra su última definición anterior, cada una con su motivo; no la de punta a punta");
      ok(sM.map((t) => t.nombre).sort().join() === "alreves5b,alreves9z" && !dirigida({ archivos: [M46], catalogo: catM, buscar: busM }).pruebas.length && !dirigida({ archivos: ["apps/web/lib/x.ts"], catalogo: catM, buscar: busM, migr: migrM }).pruebas.length, "migración: la parte directa (antes de lanzar) también las elige; sin migración (o sin migr) no elige nada");
    }
      // 30 nov · y las definiciones anteriores que NO son la inmediata (featured_reglas: 0138, 0183 y la 0260 que la redefine; una prueba que nombra la 0138).
      { const M60 = "packages/db/migrations/0260_y.sql", M38 = "packages/db/migrations/0138_a.sql", M83 = "packages/db/migrations/0183_b.sql";
        const catT = catalogoDe(["pruebas/alreves/alreves9a.cjs", "pruebas/alreves/alreves9b.cjs", "pruebas/alreves/alreves9c.cjs"]);
        const busT = (a) => ({ [M38]: ["pruebas/alreves/alreves9a.cjs"], [M83]: ["pruebas/alreves/alreves9b.cjs"] })[a] ?? [];
        const mT = (todas) => ({ texto: (f) => (f === M60 ? "create or replace function featured_reglas() returns trigger as $$ $$;" : ""), antes: (x, f) => (x === "featured_reglas" && f === M60 ? M83 : null), ...(todas ? { todas: (x, f) => (x === "featured_reglas" && f === M60 ? [M38, M83] : []) } : {}) });
        const nT = (m) => dirigida({ archivos: [M60], catalogo: catT, buscar: busT, migr: m }).pruebas.map((t) => t.nombre).join();
        ok(nT(mT(true)) === "alreves9a,alreves9b" && nT(mT(false)) === "alreves9b" && !dirigida({ archivos: ["packages/db/migrations/0260_z.sql"], catalogo: catT, buscar: busT, migr: mT(true) }).pruebas.length, "migración: también elige las pruebas que nombran una definición anterior que NO es la inmediata (0138 además de la 0183); sin «todas» solo la inmediata; una migración que no redefine nada no elige ninguna"); }
    // 3 dic · Una migración que añade una columna de nota o motivo arrastra nota9u2 y alreves9u2 (clasifican esas columnas contra el mapa de datos).
    {
      const cn = (t) => columnasDeNota(t).map((c) => `${c.tabla}.${c.columna}`).sort().join();
      ok(cn("alter table public.claims add column if not exists admin_note text, add column otro int;\nalter table x add column reason text;") === "claims.admin_note,x.reason"
        && cn("create table if not exists t_nueva (\n id uuid primary key,\n status_reason text not null default 'a, b',\n note text,\n reason_key text,\n constraint c check (note <> ''),\n motivo text\n);") === "t_nueva.motivo,t_nueva.note,t_nueva.status_reason"
        && cn("-- alter table x add column reason text;\n/* alter table y add column nota text; */ select 'add column note';") === "" && cn("alter table x add column notes_count int, add column denote text;") === ""
        && cn("alter table x alter column reason set not null; alter table x rename column a to b;") === "", "columnasDeNota: lee add column y las de create table con nombre de nota; ni comentarios, ni textos, ni reason_key/notes_count/denote, ni alter column");
      // 3 dic · Formas que daban verdes falsos: add sin COLUMN, rename column … to, un «--» dentro de un texto, esquema.tabla.
      ok(cn("alter table x add reason text") === "x.reason" && cn("alter table x add if not exists note text, add constraint c check (a > 1), add primary key (note), add unique (reason), add foreign key (a) references b(c), add check (note is not null)") === "x.note", "columnasDeNota: «add C» sin COLUMN, sin confundirse con constraint, primary, unique, foreign ni check");
      ok(cn("alter table x rename column a to reason;\nalter table y rename b to motivo;\nalter table z rename to nota;\nalter table w rename constraint a to note") === "x.reason,y.motivo", "columnasDeNota: rename [column] A to C da la columna C (y rename to / rename constraint no)");
      ok(cn("comment on table x is 'a -- b';\nalter table y add column nota text;") === "y.nota" && cn("select 'it''s -- /*'; alter table y add column note text; /* ' */ alter table z add column reason text;") === "y.note,z.reason" && cn("-- it's\nalter table y add column notes text;") === "y.notes" && cn("alter table y add column note text; -- add column reason") === "y.note", "columnasDeNota: un «--» o «/*» dentro de un texto no es un comentario, ni un «'» dentro de un comentario abre un texto");
      ok(cn("select $q$it's$q$ $$; alter table x add column reason text;") === "x.reason" && cn("do $$ begin alter table y add column note text; end $$; select $a$ it's $a$; alter table z add column motivo text;") === "y.note,z.motivo" && cn("select $1, $x; alter table w add column nota text;") === "w.nota", "columnasDeNota: un apóstrofo dentro de $tag$…$tag$ o $$…$$ no abre un texto falso; el contenido sigue contando (do $$ … add column … $$)");
      ok(cn("alter table app.foo add column reason text; alter table public.bar add column note text; alter table \"s\".\"baz\" add column motivo text; create table app.t (id int, nota text);") === "bar.note,baz.motivo,foo.reason,t.nota", "columnasDeNota: esquema.tabla da la tabla (no el esquema)");
      const MN = "packages/db/migrations/0300_n.sql", MS = "packages/db/migrations/0301_s.sql";
      const catN = catalogoDe(["pruebas/e2e/nota9u2.cjs", "pruebas/alreves/alreves9u2.cjs", "pruebas/alreves/alreves1a.cjs"]);
      const migrN = { texto: (f) => (f === MN ? "alter table soporte add column if not exists staff_note text;" : f === MS ? "alter table soporte add column kind text;" : ""), antes: () => null };
      const dN = dirigida({ archivos: [MN], catalogo: catN, buscar: () => [], migr: migrN }), sN = seleccionDirecta({ archivos: [MN], catalogo: catN, buscar: () => [], migr: migrN });
      ok(dN.pruebas.map((t) => t.nombre).sort().join() === "alreves9u2,nota9u2" && sN.map((t) => t.nombre).sort().join() === "alreves9u2,nota9u2" && sN.every((t) => t.por.some((x) => /0300_n\.sql añade la columna de nota soporte\.staff_note/.test(x))),
        "migración: una columna de nota nueva arrastra nota9u2 y alreves9u2 (dirigida y parte local), diciendo cuál");
      ok(!dirigida({ archivos: [MS], catalogo: catN, buscar: () => [], migr: migrN }).pruebas.length && !seleccionDirecta({ archivos: [MS], catalogo: catN, buscar: () => [], migr: migrN }).length && !seleccionDirecta({ archivos: [MN], catalogo: catN, buscar: () => [] }).length, "migración: una columna que no es de nota (o sin leer la migración) no arrastra nada");
    }
    // --vigilar.
    const sh = s(10), RV = (id, y = {}) => ({ id, path: ".github/workflows/ci.yml", head_branch: "main", head_sha: sh, status: "completed", conclusion: "success", run_attempt: 1, repository: { full_name: REP }, ...y, event: y.event ?? "push" });
    ok(elegirCorridaDeMain([RV(9, { head_sha: s(11) }), RV(10, { event: "workflow_dispatch" }), RV(7), RV(8)], sh, REP)?.id === 8 && elegirCorridaDeMain([RV(5, { head_branch: "pruebas" }), RV(6, { path: ".github/workflows/otro.yml" })], sh, REP) === null, "--vigilar: la corrida de ci.yml del push a main de ESE commit (la más nueva); otra rama, otro evento u otro flujo no");
    const rojo = veredictoDeMain(RV(8, { conclusion: "failure" }), [{ name: "tipos · build · guardianes", conclusion: "failure" }, { name: "web · x", conclusion: "success" }, { name: "dispositivo · x", conclusion: "skipped" }]);
    ok(veredictoDeMain(RV(8), [{ name: "a", conclusion: "success" }]).ok && !rojo.ok && /^ROJO: .*tipos · build · guardianes$/.test(rojo.linea) && rojo.rojos.length === 1 && !veredictoDeMain(RV(8, { conclusion: "cancelled" })).ok && !veredictoDeMain(RV(8, { status: "in_progress", conclusion: null })).ok && !veredictoDeMain(RV(8, { status: "in_progress", conclusion: "success" })).ok, "--vigilar: verde solo con success (sale 0); roja, cancelada o sin terminar → 1, con los trabajos rojos");
    ok(!veredictoDeMain(RV(8, { run_attempt: 2 })).ok && /NO VALE: .*intento 2/.test(veredictoDeMain(RV(8, { run_attempt: 2 })).linea) && /intento 1/.test(veredictoDeMain(RV(8)).linea), "--vigilar: dice el intento; verde en el intento 2 no es verde (AG)");
    const fa = fallosDelRegistro("2026-11-24T10:00:00.1Z ##[group]Run node pruebas/correr.mjs\n2026-11-24T10:00:00.2Z [36;1m  echo ✗ no[0m\n2026-11-24T10:00:01Z ✗ adm7i            12 ✓    30 s  · ASSERT x\n2026-11-24T10:00:02Z [guardianes] FALLÓ: algo\n2026-11-24T10:00:03Z ##[error]Process completed with exit code 1.");
    ok(fa.length === 3 && /^✗ adm7i/.test(fa[0]) && /FALLÓ/.test(fa[1]) && /^##\[error\]/.test(fa[2]) && fallosDelRegistro("2026-11-24T10:00:01Z a\n2026-11-24T10:00:02Z b").join() === "a,b", `--vigilar: de cada trabajo rojo, sus líneas ✗ y FALLÓ sin el guion que enseña GitHub (o, si no hay, sus últimas líneas útiles)`);
    ok(ordenVigilar(sh) === `vigila la corrida de main: node scripts/ci/subir.mjs --vigilar ${sh}`, "--subir termina con la orden exacta para vigilar la corrida de main (no la espera)");
    {
      const LARGO = [{ name: "punta a punta · todas las fases · 1/8", status: "completed", conclusion: "success" }];
      const VG = async ({ lista = [RV(10)], estados = {}, main = [], trabajos = LARGO, anc = () => false } = {}) => {
        const dichas = [], cola = Object.fromEntries(Object.entries(estados).map(([k, v]) => [k, [...v]]));
        const io = { corridasDe: async () => lista, corridasMain: async () => main, corrida: async (id) => { const c = cola[id] ?? [lista.find((r) => r.id === Number(id)) ?? null]; return c.length > 1 ? c.shift() : c[0]; },
          trabajos: async (id) => (typeof trabajos === "function" ? trabajos(id) : trabajos), registro: async () => "", esAncestro: anc, esperar: async () => {}, decir: (l) => dichas.push(String(l)) };
        const v = await vigilar({ sha: sh, io, repo: REP, vueltas: { aparecer: 3, terminar: 10, reemplazo: 3, reemplazos: 3 } });
        return { v, dichas };
      };
      let g = await VG({ lista: [RV(10, { status: "in_progress", conclusion: null })], estados: { 10: [RV(10, { status: "in_progress", conclusion: null }), RV(10)] } });
      ok(g.v.ok && g.dichas.some((l) => /^VERDE: la corrida 10 .*intento 1/.test(l)), "--vigilar: espera a que la corrida TERMINE (sin terminar no hay veredicto) y dice el intento");
      g = await VG({ lista: [RV(20, { head_sha: s(11), conclusion: "failure" }), RV(10)] });
      ok(g.v.ok && g.dichas.some((l) => /^corrida 10 /.test(l)) && !g.dichas.some((l) => /^corrida 20 /.test(l)), "--vigilar: la corrida de ESE commit, no la última de main");
      g = await VG({ lista: [RV(10, { run_attempt: 2 })] });
      ok(!g.v.ok, "--vigilar: verde en el intento 2 → sale 1");
      g = await VG({ lista: [RV(10, { conclusion: "cancelled" })], main: [RV(9, { head_sha: s(12) }), RV(11, { head_sha: s(12) })], estados: { 11: [RV(11, { head_sha: s(12) })] }, anc: (a, b) => a === sh && b === s(12) });
      ok(g.v.ok && g.dichas.some((l) => /se canceló: reemplazada por 11 \(commit /.test(l)), "--vigilar: una corrida cancelada porque llegó otro push dice «reemplazada por X» y vigila la que cubre el commit");
      g = await VG({ lista: [RV(10, { conclusion: "cancelled" })], main: [RV(11, { head_sha: s(12) })] });
      ok(!g.v.ok && g.dichas.some((l) => /no encuentro la que la reemplazó/.test(l)), "--vigilar: cancelada sin otra que cubra el commit → sale 1");
      // 3 dic · Cancelada con un trabajo rojo: lo dice, sale 1 y no busca reemplazo (aunque haya una corrida más nueva en verde que cubra el commit).
      const VIGIA = "cortar al primer rojo de verdad (vigía de la corrida)", CONSTANCIA = "La constancia del corte (qué trabajo y qué paso; la lee «la tubería»)", TUB = "la tubería (verde si todo lo que esta corrida pide salió en verde)";
      const CORTADA = [{ name: "punta a punta · todas las fases · 3/8", status: "completed", conclusion: "failure" }, { name: "punta a punta · todas las fases · 1/8", status: "completed", conclusion: "cancelled" },
        { name: VIGIA, status: "completed", conclusion: "success" }, { name: TUB, status: "completed", conclusion: "failure" }];
      const CON_REEMPLAZO = { lista: [RV(10, { conclusion: "cancelled" })], main: [RV(11, { head_sha: s(12) })], estados: { 11: [RV(11, { head_sha: s(12) })] }, anc: () => true };
      const sinReemplazo = (d) => !d.some((l) => /reemplazada por|no encuentro la que la reemplazó/.test(l));
      g = await VG({ ...CON_REEMPLAZO, trabajos: CORTADA });
      ok(!g.v.ok && g.dichas.some((l) => /^CANCELADA con un trabajo rojo: la corrida 10 .*«punta a punta · todas las fases · 3\/8» failure/.test(l)) && sinReemplazo(g.dichas) && g.dichas.some((l) => /^ROJO: /.test(l)),
        "--vigilar: cancelada con un trabajo rojo (en failure) → «CANCELADA con un trabajo rojo: …», sale 1 y no busca reemplazo (aunque haya una verde más nueva)");
      g = await VG({ lista: [RV(10, { conclusion: "cancelled" })], main: [RV(11, { head_sha: s(12) })], trabajos: [{ name: "seguridad · x", status: "completed", conclusion: "timed_out" }, ...CORTADA.slice(1)] });
      ok(!g.v.ok && g.dichas.some((l) => /^CANCELADA con un trabajo rojo: .*«seguridad · x» timed_out/.test(l)), "--vigilar: cancelada con un trabajo timed_out → también CANCELADA con un trabajo rojo");
      ok(!cortadaAlPrimerRojo([...CORTADA.slice(1), { name: "la tubería (x)", status: "completed", conclusion: "failure" }, { name: VIGIA, status: "completed", conclusion: "failure" }]).length && cortadaAlPrimerRojo(CORTADA).length === 1 && !cortadaAlPrimerRojo(null).length,
        "--vigilar: «la tubería» y el propio vigía en rojo no cuentan como el corte (solo un trabajo de verdad en failure o timed_out)");
      // El que cortó la corrida por su tope de tiempo queda «cancelled», igual que los que canceló el vigía: lo dice la constancia del corte del vigía.
      const pasos = (c) => [{ name: "Vigilar los trabajos de la corrida (cada 20 s; corta en el primer rojo de verdad)", conclusion: "success" }, { name: CONSTANCIA, conclusion: c }, { name: "Cancelar la corrida (lo que corre se detiene; lo que espera no arranca)", conclusion: c }];
      const TOPE = (c) => [{ name: "seguridad · dependencias", status: "completed", conclusion: "cancelled" }, { name: "punta a punta · todas las fases · 1/8", status: "completed", conclusion: "cancelled" }, { name: VIGIA, status: "completed", conclusion: "success", steps: pasos(c) }, { name: TUB, status: "completed", conclusion: "failure" }];
      g = await VG({ ...CON_REEMPLAZO, trabajos: TOPE("success") });
      ok(!g.v.ok && g.dichas.some((l) => /^CANCELADA con un trabajo rojo: la corrida 10 .*constancia del corte/.test(l)) && sinReemplazo(g.dichas),
        "--vigilar: cortada por un trabajo que pasó su tope (todo «cancelled») → la constancia del corte lo dice: CANCELADA con un trabajo rojo, sale 1, sin reemplazo");
      g = await VG({ ...CON_REEMPLAZO, trabajos: TOPE("skipped") });
      ok(g.v.ok && g.dichas.some((l) => /se canceló: reemplazada por 11/.test(l)) && !g.dichas.some((l) => /^CANCELADA/.test(l)),
        "--vigilar: cancelada sin corte (el vigía sin constancia, ningún trabajo en failure) → busca la que la reemplazó, como antes");
      let leidas = 0;
      g = await VG({ ...CON_REEMPLAZO, trabajos: () => { if (leidas++ < 2) throw new Error("la API no contesta"); return LARGO; } });
      ok(!g.v.ok && leidas === 3 && g.dichas.some((l) => /no pude leer sus trabajos \(dos veces: .*cualquier duda = roja/.test(l)) && sinReemplazo(g.dichas),
        "--vigilar: cancelada y sin poder leer sus trabajos dos veces seguidas → no sabe si tenía un trabajo rojo: roja, sin buscar reemplazo");
      // Revisión de baaabc7 · Un fallo suelto de la API al leer los trabajos se reintenta una vez antes de dar rojo.
      leidas = 0;
      g = await VG({ ...CON_REEMPLAZO, trabajos: () => { if (leidas++ === 0) throw new Error("la API no contesta"); return CORTADA; } });
      ok(!g.v.ok && g.dichas.some((l) => /^CANCELADA con un trabajo rojo: la corrida 10 /.test(l)) && !g.dichas.some((l) => /no pude leer sus trabajos/.test(l)) && sinReemplazo(g.dichas),
        "--vigilar: un fallo suelto de la API al leer los trabajos de una cancelada se reintenta una vez (y se lee el trabajo rojo)");
      leidas = 0;
      g = await VG({ ...CON_REEMPLAZO, trabajos: (id) => { if (Number(id) === 10 && leidas++ === 0) throw new Error("la API no contesta"); return LARGO; } });
      ok(g.v.ok && g.dichas.some((l) => /se canceló: reemplazada por 11/.test(l)) && !g.dichas.some((l) => /no pude leer sus trabajos/.test(l)),
        "--vigilar: tras el reintento, una cancelada sin trabajo rojo busca la que la reemplazó, como antes");
      g = await VG({ trabajos: [{ name: "punta a punta · todas las fases · 1/8", status: "completed", conclusion: "skipped" }, { name: "web · x", status: "completed", conclusion: "success" }] });
      ok(g.v.ok && g.dichas.some((l) => /^AVISO: en esta corrida no corrieron los carriles largos/.test(l)) && !(await VG()).dichas.some((l) => /^AVISO/.test(l)), "--vigilar: avisa si no corrieron los carriles largos (un push de solo documentos)");
    }
  }
  // La base.
  const b = (x) => comprobarBase({ limpio: true, mainEsAncestro: true, pruebasEsAncestro: true, ...x });
  ok(b({}).every((y) => y.ok), "árbol limpio y al día → a. en verde");
  ok(b({ mainEsAncestro: false }).some((y) => !y.ok && /FALTA: ponerse al día/.test(y.linea)), "main avanzó → FALTA");
  ok(b({ limpio: false }).some((y) => !y.ok) && b({ pruebasEsAncestro: false }).some((y) => !y.ok && /forzar/.test(y.linea)), "árbol sucio, o pruebas que no es ancestro (habría que forzar) → FALTA");
  // 3 dic · Un reinicio que corta una prueba al revés deja un archivo mutado: la herramienta para, lista los archivos y avisa que pueden ser restos (no restaura sola).
  ok(mensajeArbolSucio("") === null && mensajeArbolSucio("\n") === null && mensajeArbolSucio(undefined) === null, "árbol sucio: limpio → sin mensaje");
  { const m = mensajeArbolSucio(" M scripts/ci/subir.mjs\n?? pruebas/x.cjs\n"), b2 = b({ limpio: false, sucios: " M apps/web/lib/a.ts\n" }).find((y) => !y.ok);
    ok(/^FALTA: el árbol tiene cambios sin commit \(2 archivos\):/.test(m) && m.includes("\n     M scripts/ci/subir.mjs") && m.includes("?? pruebas/x.cjs") && /restos de una prueba al revés cortada/.test(m) && /No restauro nada solo/.test(m), "árbol sucio: dice cuántos y CUÁLES archivos y que pueden ser restos de un al revés cortado");
    ok(b2 && b2.linea.includes("apps/web/lib/a.ts") && /al revés cortada/.test(b2.linea), "árbol sucio: --subir (comprobarBase) también lista los archivos");
    const largo = mensajeArbolSucio(Array.from({ length: 20 }, (_, i) => ` M f${i}.ts`).join("\n"));
    ok(/\(20 archivos\)/.test(largo) && largo.includes("f14.ts") && !largo.includes("f15.ts") && /… y 5 más/.test(largo), "árbol sucio: con muchos, lista 15 y dice cuántos más"); }
  // El sandbox.
  const H = "c0daa9c" + "1".repeat(33);
  const sal = (o) => estadoDelSandbox(JSON.stringify({ ok: true, commit: "c0daa9c1", base: { ok: true, migraciones: 494 }, ...o }), H), es = sal({});
  ok(es.sirve && es.servido === "c0daa9c1" && es.migraciones === 494, "el sandbox sirve el commit: lo dice /api/salud, con sus migraciones");
  ok(!sal({ ok: false }).sirve && sal({ ok: false }).servido === "c0daa9c1", "el sandbox tiene el commit pero la salud está mal → no");
  ok(!sal({ commit: "ee136051" }).sirve && !sal({ commit: "desconocido" }).sirve && !sal({ commit: "" }).sirve && !sal({ commit: "c0d" }).sirve, "el sandbox sirve otro commit, ninguno o uno demasiado corto → no");
  ok(["", null, "<html>502</html>", "null", "[]"].every((x) => !estadoDelSandbox(x, H).sirve) && !estadoDelSandbox('{"ok":true,"commit":"c0daa9c1"}', "").sirve, "el sandbox no contesta, contesta otra cosa o no hay cabeza → no");
  ok(new URL(SALUD_SANDBOX).pathname === "/api/salud", "la salud del sandbox se lee de su ruta pública");
  // 24 nov · Los pasos locales a la vez: tipos, guardianes y textos arrancan juntos (ninguno espera a otro); las líneas salen en el orden de la lista;
  // los guardianes no repiten textos cuando textos va en su propio paso (y sí cuando van solos, como en una entrega de solo documentos).
  {
    const arr = []; const sueltos = [];
    const falso = (k, env) => new Promise((r) => { arr.push([k, env?.GUARDIANES_SIN_TEXTOS ?? ""]); sueltos.push(() => r({ ok: true, linea: k })); });
    const prom = correrLocales(["tipos", "guardianes", "textos"], falso);
    ok(arr.map((x) => x[0]).join() === "tipos,guardianes,textos", `pasos locales: tipos, guardianes y textos arrancan a la vez (${arr.map((x) => x[0]).join()})`);
    for (const f of sueltos.reverse()) f();
    const res = await prom;
    ok(res.map((x) => x.linea).join() === "tipos,guardianes,textos", "pasos locales: las líneas salen en el orden de la lista aunque terminen en otro orden");
    ok(arr.find((x) => x[0] === "guardianes")?.[1] === "1", "pasos locales: con textos en su propio paso, los guardianes no lo repiten (GUARDIANES_SIN_TEXTOS=1)");
    let raro = ""; try { await correrLocales(["build"], falso); } catch (e) { raro = String(e?.message ?? e); }
    ok(/desconocidos: build/.test(raro), "pasos locales: el build ya no es un paso local (decisión AR): pedirlo es un error, no un paso que no corre");
    // 26 nov · La línea que se enseña de los guardianes es la del resumen (o sus fallos), no la última de la salida.
    const bienG = "⚠ algo: aviso\n✓ guardianes: secretos, tokens — sin fallos (812 archivos revisados)\n";
    ok(/^✓ guardianes: .* — sin fallos \(812 archivos revisados\)$/.test(lineaDeResumen("guardianes", bienG, "(node:1) Warning: x\n(Use `node --trace-warnings ...`)\n")), "línea de guardianes en verde: el resumen «sin fallos (N archivos revisados)», no el aviso de Node");
    const malG = lineaDeResumen("guardianes", "⚠ aviso\n", "\n✗ 2 fallo(s) de guardianes:\n  [uno] a.ts — primero\n  [dos] b.ts — segundo\n  [tres] c.ts — tercero\n\n");
    ok(/^✗ 2 fallo\(s\) de guardianes: · \[uno\] a\.ts — primero · \[dos\] b\.ts — segundo$/.test(malG), `línea de guardianes en rojo: los fallos, no un aviso (${malG.slice(0, 90)})`);
    ok(lineaDeResumen("tipos", "uno\ndos\n", "err\n") === "dos" && lineaDeResumen("tipos", "", "solo err\n") === "solo err" && lineaDeResumen("textos", "", "", "pasó de 30 min") === "pasó de 30 min", "otros pasos: la última línea de la salida (o la de errores, o el motivo)");
    const solos = []; await correrLocales(["guardianes"], (k, env) => { solos.push(env?.GUARDIANES_SIN_TEXTOS ?? ""); return Promise.resolve({ ok: true, linea: k }); });
    ok(solos.join() === "", "pasos locales: guardianes solos (entrega de documentos) siguen comprobando los textos");
  }
  // 3 dic (punto 3) · Varios encargos a la vez: la rama remota de trabajo, la instantánea y su vuelta, el ancla, el cerrojo y lo que --subir hace desde un encargo.
  {
    const RT = "claude/trabajo", RM = [RT, "main", "pruebas", "archivo/v1-produccion"];
    let e = elegirRamaRemota({ local: RT, remotas: RM, principal: RT });
    ok(e.ok && e.remota === RT && e.propia, "rama remota: la copia principal (su rama existe en origin) usa la suya, como siempre");
    e = elegirRamaRemota({ local: "worktree-agent-x", remotas: RM, principal: RT });
    ok(e.ok && e.remota === RT && !e.propia && e.local === "worktree-agent-x", "rama remota: un encargo con rama local que no existe en origin usa la de la copia principal");
    e = elegirRamaRemota({ local: "", remotas: RM, principal: RT });
    ok(e.ok && e.remota === RT && !e.propia, "rama remota: con HEAD separada, también («(sin rama)» ya no lo para)");
    ok(!elegirRamaRemota({ local: "x", remotas: RM, principal: "main" }).ok && !elegirRamaRemota({ local: "main", remotas: RM, principal: RT }).ok && !elegirRamaRemota({ local: "x", remotas: ["pruebas"], principal: "pruebas" }).ok,
      "rama remota: nunca main ni pruebas (ni como local ni como la de la copia principal)");
    ok(!elegirRamaRemota({ local: "x", remotas: RM, principal: "y" }).ok && /SUBIR_RAMA_REMOTA/.test(elegirRamaRemota({ local: "x", remotas: RM, principal: "y" }).motivo), "rama remota: sin ninguna en origin, para y dice cómo elegirla (no la crea)");
    ok(elegirRamaRemota({ local: "x", env: { SUBIR_RAMA_REMOTA: RT }, remotas: RM }).remota === RT && !elegirRamaRemota({ local: "x", env: { SUBIR_RAMA_REMOTA: "nueva" }, remotas: RM }).ok
      && !elegirRamaRemota({ local: "x", env: { SUBIR_RAMA_REMOTA: "archivo/v1-produccion" }, remotas: RM }).ok, "rama remota: SUBIR_RAMA_REMOTA manda, pero tiene que existir en origin y nunca la de producción");
    const H = s(1), AH = s(2), T0 = s(3), AT = s(4);
    ok(empujeDeInstantanea({ sha: H, rama: RT }).join(" ") === `push origin ${H}:refs/heads/${RT}` && empujeDeInstantanea({ sha: H, rama: "main" }) === null && empujeDeInstantanea({ sha: H, rama: "pruebas" }) === null
      && empujeDeInstantanea({ sha: H, rama: "archivo/v1-produccion" }) === null && empujeDeInstantanea({ sha: "HEAD", rama: RT }) === null && empujeDeInstantanea({ sha: `+${H}`, rama: RT }) === null, "la instantánea solo se empuja a la rama remota de trabajo, por sha y sin forzar");
    const mi = mensajeInstantanea({ origen: H, arbol: AH, local: "w" });
    ok(leerInstantanea(mi)?.origen === H && leerInstantanea(mi)?.arbol === AH && leerInstantanea(mensajeVuelta({ instantanea: s(5), arbol: AT })) === null && leerInstantanea("commit normal\n\nÁrbol: " + AH) === null, "el mensaje de la instantánea dice su origen y su árbol (la vuelta y un commit normal, no)");
    ok(JSON.stringify(instantaneasSueltas([{ sha: s(5), mensaje: mi }, { sha: s(6), mensaje: mensajeVuelta({ instantanea: s(5), arbol: AT }) }, { sha: s(7), mensaje: mi }])) === JSON.stringify([s(7)]), "una instantánea sin su vuelta en origin/main..HEAD se ve (con su vuelta, no)");
    ok(comprobarBase({ limpio: true, mainEsAncestro: true, pruebasEsAncestro: true, sueltas: [s(7)] }).some((x) => !x.ok && /sin su vuelta/.test(x.linea)) && comprobarBase({ limpio: true, mainEsAncestro: true, pruebasEsAncestro: true }).every((x) => x.ok), "--subir para con una instantánea suelta en lo que se sube");
    const arb = { [s(5)]: AH, [H]: AH, [s(8)]: s(9) };
    ok(anclaDe({ sha: s(5), mensaje: mi, arbolDe: (x) => arb[x], tengo: () => true }) === H, "ancla: una instantánea se mide desde su origen (mismo árbol)");
    ok(anclaDe({ sha: s(5), mensaje: mi, arbolDe: (x) => arb[x], tengo: () => false }) === s(5) && anclaDe({ sha: s(8), mensaje: mensajeInstantanea({ origen: H, arbol: s(9) }), arbolDe: (x) => arb[x], tengo: () => true }) === s(8)
      && anclaDe({ sha: s(5), mensaje: "otro", arbolDe: (x) => arb[x], tengo: () => true }) === s(5) && anclaDe({ sha: s(5), mensaje: mi, arbolDe: () => { throw new Error("x"); }, tengo: () => true }) === s(5),
      "ancla: sin el origen, con otro árbol, sin la línea o con un error, el propio commit (sin ascendencia: sin repaso ni cadena)");
    ok(planDeEmpuje({ clases: [], rama: RT, remotaRama: s(2), head: H, propia: false }).every((x) => !x.args?.some((a) => a.includes(RT))) && planDeEmpuje({ clases: [], rama: RT, remotaRama: s(2), head: H, propia: false })[0].tipo === "nota"
      && planDeEmpuje({ clases: [], rama: RT, remotaRama: s(2), head: H, remotaEsAncestro: false })[0].tipo === "nota" && planDeEmpuje({ clases: [], rama: RT, remotaRama: s(2), head: H, propia: false }).some((x) => x.args?.join(" ") === "push --atomic origin HEAD:main HEAD:pruebas"),
      "--subir desde un encargo (o con la rama remota adelantada) no toca la rama remota de trabajo y sube a main y pruebas como siempre");
    // conInstantanea con un git y un GitHub de mentira: la rama remota es una lista de commits.
    const IN = ({ punta = T0, falla = 0, pendiente = false, lanzarFalla = false, anc = false, mover = null } = {}) => {
      const commits = { [T0]: { arbol: AT, padres: [s(0)], mensaje: "base" }, [s(0)]: { arbol: s(10), padres: [], mensaje: "abuelo" } };
      if (pendiente) commits[T0] = { arbol: s(11), padres: [s(0)], mensaje: mensajeInstantanea({ origen: s(12), arbol: s(11) }) };
      // anc: HEAD desciende de la punta remota (la copia principal un commit por delante). mover(commits, punta) → la punta nueva, mientras corre lanzar.
      if (anc) commits[H] = { arbol: AH, padres: [T0], mensaje: "el commit de HEAD" };
      let n = 0, rem = punta, fallos = falla, suelto = 0;
      const io = {
        cerrojo: async () => () => { suelto++; },
        punta: () => rem, esAncestro: (a, b) => anc && a === T0 && b === H, mensaje: (x) => commits[x]?.mensaje ?? "", padres: (x) => commits[x]?.padres ?? [], arbol: (x) => commits[x]?.arbol,
        commit: (arbol, padre, mensaje) => { const x = (++n).toString(16).padStart(40, "e"); commits[x] = { arbol, padres: [padre], mensaje }; return x; },
        empujar: (x, rama) => { if (rama !== RT || !empujeDeInstantanea({ sha: x, rama })) return "no"; if (fallos > 0) { fallos--; return "rechazado (non-fast-forward)"; } if (commits[x].padres[0] !== rem) return "rechazado (non-fast-forward)"; rem = x; return true; },
        decir: (l) => dichas.push(l),
      };
      const dichas = [], lanzadas = [];
      return { io, dichas, lanzadas, commits, rem: () => rem, suelto: () => suelto, lanzar: async (sha) => { lanzadas.push({ sha, arbolRemoto: commits[rem]?.arbol }); if (mover) rem = mover(commits, rem); if (lanzarFalla) throw new Error("no apareció"); return { id: 1, head_sha: sha }; } };
    };
    let f = IN({ punta: H });
    let est = {}, r = await conInstantanea({ io: f.io, rama: RT, head: H, arbolHead: AH, lanzar: f.lanzar, estado: est });
    ok(r.head_sha === H && est.sha === H && f.lanzadas.length === 1 && f.rem() === H && f.suelto() === 1, "instantánea: con la punta remota ya en HEAD, la corrida va directa sobre ella (como siempre)");
    f = IN(); est = {};
    r = await conInstantanea({ io: f.io, rama: RT, head: H, arbolHead: AH, local: "w", lanzar: f.lanzar, estado: est });
    const c1 = f.lanzadas[0]?.sha, v1 = f.rem();
    ok(c1 && est.sha === c1 && r.head_sha === c1 && f.lanzadas[0].arbolRemoto === AH && f.commits[c1].padres[0] === T0 && leerInstantanea(f.commits[c1].mensaje)?.origen === H,
      "instantánea: un commit nuevo con el árbol de HEAD encima de la punta remota; la corrida va sobre él");
    ok(v1 !== c1 && f.commits[v1].padres[0] === c1 && f.commits[v1].arbol === AT && f.suelto() === 1 && f.dichas.some((l) => /^CORRIÓ: vuelta/.test(l)), "instantánea: enseguida la vuelta, encima, con el árbol de antes (nada se pierde ni se reescribe) y se suelta el cerrojo");
    f = IN({ lanzarFalla: true }); let err = "";
    try { await conInstantanea({ io: f.io, rama: RT, head: H, arbolHead: AH, lanzar: f.lanzar }); } catch (x) { err = String(x?.message ?? x); }
    ok(/no apareció/.test(err) && f.commits[f.rem()].arbol === AT && f.suelto() === 1, "instantánea: si lanzar falla, la vuelta se empuja igual y se suelta el cerrojo");
    f = IN({ falla: 1 });
    await conInstantanea({ io: f.io, rama: RT, head: H, arbolHead: AH, lanzar: f.lanzar });
    ok(f.lanzadas.length === 1 && f.commits[f.rem()].arbol === AT && f.dichas.some((l) => /se movió/.test(l)), "instantánea: si la rama remota se movió, se repite sobre la punta nueva (nunca se fuerza)");
    f = IN({ falla: 9 }); err = "";
    try { await conInstantanea({ io: f.io, rama: RT, head: H, arbolHead: AH, lanzar: f.lanzar }); } catch (x) { err = String(x?.message ?? x); }
    ok(/3 intentos/.test(err) && !f.lanzadas.length && f.rem() === T0, "instantánea: tras 3 rechazos no se lanza nada y la rama queda como estaba");
    f = IN({ pendiente: true });
    await conInstantanea({ io: f.io, rama: RT, head: H, arbolHead: AH, lanzar: f.lanzar });
    const c2 = f.lanzadas[0]?.sha, d2 = f.commits[c2]?.padres[0];
    ok(d2 && d2 !== T0 && f.commits[d2].padres[0] === T0 && f.commits[d2].arbol === s(10) && f.commits[f.rem()].arbol === s(10) && f.dichas.some((l) => /sin su vuelta/.test(l)),
      "instantánea: una que quedó sin su vuelta (subida cortada) se devuelve primero; al final la rama tiene el árbol de antes de ella");
    f = IN({ punta: "" }); err = "";
    try { await conInstantanea({ io: f.io, rama: RT, head: H, arbolHead: AH, lanzar: f.lanzar }); } catch (x) { err = String(x?.message ?? x); }
    ok(/no existe/.test(err) && !f.lanzadas.length, "instantánea: sin la rama remota no se crea ninguna ni se lanza nada");
    // El cerrojo, en una carpeta temporal.
    const dc = mkdtempSync(join(tmpdir(), "subir-cerrojo-")), rc = join(dc, "c.lock");
    try {
      const s1 = await tomarCerrojo({ ruta: rc, decir: () => {} });
      let t = 0, ocupado = "";
      try { await tomarCerrojo({ ruta: rc, topeMs: 10, pausaMs: 1, ahora: () => (t += 20), dormir: async () => {}, decir: () => {} }); } catch (x) { ocupado = String(x?.message ?? x); }
      s1();
      const s2 = await tomarCerrojo({ ruta: rc, decir: () => {} }); s2();
      writeFileSync(rc, JSON.stringify({ pid: 999999999, desde: Date.now() }));
      const s3 = await tomarCerrojo({ ruta: rc, vivo: () => false, decir: () => {} }); s3();
      ok(/otro encargo/.test(ocupado) && !existsSync(rc), "cerrojo: uno a la vez entre los worktrees (el segundo espera y, pasado el tope, no lanza nada); el de un proceso muerto se quita");
      // Revisión del punto 3 (H1) · (a) uno vacío o ilegible recién creado (su dueño aún no lo escribió) no se da por muerto; con más de 30 s, sí.
      writeFileSync(rc, "");
      let vacio = "";
      try { await tomarCerrojo({ ruta: rc, topeMs: 0, dormir: async () => {}, decir: () => {} }); } catch (x) { vacio = String(x?.message ?? x); }
      const vacioSigue = existsSync(rc) && readFileSync(rc, "utf8") === "";
      const viejo = (Date.now() - 60_000) / 1000; utimesSync(rc, viejo, viejo);
      const s4 = await tomarCerrojo({ ruta: rc, topeMs: 0, dormir: async () => {}, decir: () => {} });
      const tomado = JSON.parse(readFileSync(rc, "utf8"));
      ok(/otro encargo \(proceso \?\)/.test(vacio) && vacioSigue && tomado.pid === process.pid && typeof tomado.huella === "string", "cerrojo: uno vacío recién creado no se borra (dos entrarían a la vez); vacío de más de 30 s, sí");
      // (c) suelta() borra solo el suyo: si el archivo ya es de otro (otro lo dio por muerto y creó el suyo), no lo toca.
      writeFileSync(rc, JSON.stringify({ pid: 999999999, desde: Date.now(), huella: "de-otro" }));
      s4();
      ok(existsSync(rc) && JSON.parse(readFileSync(rc, "utf8")).huella === "de-otro", "cerrojo: suelta() no borra el cerrojo de otro (solo el de su huella)");
      rmSync(rc, { force: true });
      const s5 = await tomarCerrojo({ ruta: rc, decir: () => {} }); s5();
      ok(!existsSync(rc), "cerrojo: suelta() borra el suyo");
      // (b) quitar uno muerto: si lo apartado no es el que se vio muerto (otro ya lo quitó y creó el suyo), se devuelve; si es el mismo, se borra.
      writeFileSync(rc, JSON.stringify({ pid: 999999999, desde: 1 }));
      const st0 = statSync(rc), visto0 = { ino: st0.ino, mtimeMs: st0.mtimeMs, texto: readFileSync(rc, "utf8") };
      rmSync(rc); writeFileSync(rc, JSON.stringify({ pid: process.pid, desde: Date.now(), huella: "nuevo" }));
      quitarCerrojoMuerto(rc, visto0);
      const devuelto = existsSync(rc) && JSON.parse(readFileSync(rc, "utf8")).huella === "nuevo";
      const st1 = statSync(rc); quitarCerrojoMuerto(rc, { ino: st1.ino, mtimeMs: st1.mtimeMs, texto: readFileSync(rc, "utf8") });
      ok(devuelto && !existsSync(rc) && !readdirSync(dc).some((x) => /muerto/.test(x)), "cerrojo: quitar uno muerto no borra el recién creado por otro (se aparta y se devuelve); el que sí estaba muerto se borra sin dejar restos");
    } finally { rmSync(dc, { recursive: true, force: true }); }
    // Revisión del punto 3 (H4) · Desde la copia principal con la punta remota detrás de HEAD: avance rápido de HEAD y la corrida sobre HEAD (sin instantánea).
    f = IN({ anc: true }); est = {};
    r = await conInstantanea({ io: f.io, rama: RT, head: H, arbolHead: AH, propia: true, lanzar: f.lanzar, estado: est });
    ok(r.head_sha === H && est.sha === H && f.rem() === H && f.lanzadas.length === 1 && !Object.values(f.commits).some((c) => leerInstantanea(c.mensaje) || /^subir\.mjs · vuelta/.test(c.mensaje)) && f.suelto() === 1 && f.dichas.some((l) => /avance rápido/.test(l)),
      "instantánea: desde la copia principal con la punta remota ancestro de HEAD, HEAD se empuja en avance rápido y la corrida va sobre HEAD (sin instantánea ni vuelta)");
    f = IN({ anc: true });
    await conInstantanea({ io: f.io, rama: RT, head: H, arbolHead: AH, propia: false, lanzar: f.lanzar });
    ok(f.lanzadas[0]?.sha !== H && leerInstantanea(f.commits[f.lanzadas[0]?.sha]?.mensaje) && f.commits[f.rem()].arbol === AT, "instantánea: desde un worktree, aunque la punta sea ancestro de HEAD, va sobre una instantánea (y su vuelta)");
    f = IN({ anc: true, falla: 1 });
    await conInstantanea({ io: f.io, rama: RT, head: H, arbolHead: AH, propia: true, lanzar: f.lanzar });
    ok(f.lanzadas.length === 1 && leerInstantanea(f.commits[f.lanzadas[0].sha]?.mensaje) && f.commits[f.rem()].arbol === AT && f.dichas.some((l) => /no entró en avance rápido/.test(l)), "instantánea: si el avance rápido no entra, va sobre una instantánea");
    f = IN();
    await conInstantanea({ io: f.io, rama: RT, head: H, arbolHead: AH, propia: true, lanzar: f.lanzar });
    ok(f.lanzadas.length === 1 && leerInstantanea(f.commits[f.lanzadas[0].sha]?.mensaje), "instantánea: desde la copia principal con la punta remota que no es ancestro de HEAD, instantánea como siempre");
    // Revisión del punto 3 (H5) · La vuelta no entra porque la rama se movió: se relee la punta y se reintenta una vez si sigue con el árbol de la
    // instantánea (y no es la de otro); si no, el mensaje dice en qué árbol quedó.
    const encima = (arbol, mensaje) => (cs, p) => { const x = "f".repeat(39) + "1"; cs[x] = { arbol, padres: [p], mensaje }; return x; };
    f = IN({ mover: encima(AH, "un commit que no cambia el árbol") });
    await conInstantanea({ io: f.io, rama: RT, head: H, arbolHead: AH, lanzar: f.lanzar });
    ok(f.commits[f.rem()].arbol === AT && f.commits[f.rem()].padres[0] === "f".repeat(39) + "1" && f.dichas.some((l) => /releo la punta/.test(l)) && !f.dichas.some((l) => /^FALTA/.test(l)),
      "vuelta: si la rama se movió y sigue con el árbol de la instantánea, se relee la punta y la vuelta entra a la segunda");
    f = IN({ mover: encima(AH, mensajeInstantanea({ origen: s(13), arbol: AH })) });
    await conInstantanea({ io: f.io, rama: RT, head: H, arbolHead: AH, lanzar: f.lanzar });
    ok(f.rem() === "f".repeat(39) + "1" && f.dichas.some((l) => /^FALTA: NO PUDE DEVOLVER .*sigue con el árbol de la instantánea/.test(l)) && !f.dichas.some((l) => /releo la punta/.test(l)),
      "vuelta: encima está la instantánea de otro → no se toca y el FALTA dice que la rama sigue con el árbol de la instantánea");
    f = IN({ mover: encima(AT, "otro la devolvió") });
    await conInstantanea({ io: f.io, rama: RT, head: H, arbolHead: AH, lanzar: f.lanzar });
    ok(f.rem() === "f".repeat(39) + "1" && f.dichas.some((l) => /^CORRIÓ: la vuelta no hizo falta: .*ya tiene el árbol de antes/.test(l)) && !f.dichas.some((l) => /^FALTA/.test(l)),
      "vuelta: si otro ya la devolvió (la punta tiene el árbol de antes), lo dice y no es FALTA");
    f = IN({ mover: encima(s(13), "otro trabajo") });
    await conInstantanea({ io: f.io, rama: RT, head: H, arbolHead: AH, lanzar: f.lanzar });
    ok(f.rem() === "f".repeat(39) + "1" && f.dichas.some((l) => /^FALTA: NO PUDE DEVOLVER .*tiene otro árbol \(dddddddddddd\): ni el de antes/.test(l)),
      "vuelta: encima hay otro árbol → no se toca y el FALTA dice en qué árbol quedó la rama");
    // Revisión del punto 3 (H3) · Las ramas archivo/* (solo referencia) nunca son la rama remota de trabajo ni destino de una instantánea.
    ok(!elegirRamaRemota({ local: "x", env: { SUBIR_RAMA_REMOTA: "archivo/v1-web" }, remotas: [...RM, "archivo/v1-web"] }).ok && !elegirRamaRemota({ local: "archivo/v1-web", remotas: [...RM, "archivo/v1-web"], principal: RT }).ok
      && !elegirRamaRemota({ local: "x", remotas: [...RM, "archivo/v1-web"], principal: "archivo/v1-web" }).ok && empujeDeInstantanea({ sha: H, rama: "archivo/v1-web" }) === null && empujeDeInstantanea({ sha: H, rama: "archivo-no/x" })?.length === 3,
      "rama remota: ninguna archivo/* (solo referencia), ni como local, ni por SUBIR_RAMA_REMOTA, ni como la de la copia principal");
    // Revisión del punto 3 (H2) · Un despliegue entre origin/pruebas y origin/main (otra subida espera sus imágenes): --subir no empuja main y pruebas juntos.
    const EN = (x) => ({ main: s(1), pruebas: s(2), despliegue: ["infra/pruebas/deploy.sh"], headEsMain: false, ...x });
    ok(comprobarBase({ limpio: true, mainEsAncestro: true, pruebasEsAncestro: true, entre: EN() }).some((x) => !x.ok && /^FALTA: origin\/pruebas .* toca el despliegue \(infra\/pruebas\/deploy\.sh\): otra subida espera «verificación · imágenes»/.test(x.linea)),
      "base: con un despliegue entre origin/pruebas y origin/main (otra subida espera sus imágenes) → FALTA, no se empujan main y pruebas juntos");
    ok(comprobarBase({ limpio: true, mainEsAncestro: true, pruebasEsAncestro: true, entre: EN({ pruebas: s(1) }) }).every((x) => x.ok) && comprobarBase({ limpio: true, mainEsAncestro: true, pruebasEsAncestro: true, entre: EN({ despliegue: [] }) }).every((x) => x.ok)
      && JSON.stringify(clasesDelEmpuje(["sensible"], EN())) === JSON.stringify(["sensible"]) && JSON.stringify(clasesDelEmpuje([], EN({ pruebas: s(1), headEsMain: true }))) === "[]",
      "base: main y pruebas iguales, o lo de entre medias sin despliegue → nada que decir y el empuje como siempre");
    { const b3 = comprobarBase({ limpio: true, mainEsAncestro: true, pruebasEsAncestro: true, entre: EN({ headEsMain: true }) }), pe3 = planDeEmpuje({ clases: clasesDelEmpuje([], EN({ headEsMain: true })), rama: RT, remotaRama: H, head: H });
      ok(b3.every((x) => x.ok) && b3.some((x) => /HEAD es origin\/main: esta subida empuja pruebas solo DESPUÉS de «verificación · imágenes»/.test(x.linea)) && pe3.map((x) => x.tipo).join() === "push,esperar-imagenes,push,comprobar-ramas" && pe3[2].args.join(" ") === "push origin HEAD:pruebas",
        "base: la subida cortada en ese rato, repetida desde origin/main → no falta y espera las imágenes antes de pruebas"); }
    ok(clases(["infra/pruebas/deploy.sh"]).clases.includes("despliegue") && !clases(["apps/web/app/page.tsx"]).clases.includes("despliegue"), "base: lo de entre medias se mide con la misma clase «despliegue» de la herramienta");
    // 9 dic · El FALTA del despliegue pendiente solo se aplaza a c. con HEAD sobre origin/main.
    { const fa = (m) => comprobarBase({ limpio: true, mainEsAncestro: m, pruebasEsAncestro: true, entre: EN() }).find((x) => /toca el despliegue/.test(x.linea));
      ok(fa(true)?.ok === false && fa(true).pendienteDeImagenes === true && /^origin\/pruebas .*toca el despliegue/.test(fa(true).que) && fa(false)?.ok === false && !fa(false).pendienteDeImagenes,
        "base: el FALTA del despliegue pendiente se decide en c. solo si HEAD desciende de origin/main; si no, sigue siendo FALTA a secas"); }
    { const T = "a".repeat(40), SR = "e".repeat(40), img = (c) => ({ name: "verificación · imágenes y producción como código", status: "completed", conclusion: c }), io = { trabajos1: () => [img("success")], corrida: (id) => ({ id: Number(id), head_sha: SR }), arbolDe: () => T };
      const IE = (o) => imagenesDeEvidencia({ run: { id: 77 }, trabajos1: [img("success")], arbolDeRun: T, arbolHead: T, io, ...o });
      ok(IE().ok && /en verde en la corrida 77 \(intento 1\)/.test(IE().detalle), "imagenesDeEvidencia: la corrida de este mismo árbol con imágenes en verde en su intento 1 → vale");
      ok(!IE({ arbolDeRun: "b".repeat(40) }).ok && !IE({ trabajos1: [img("failure")] }).ok && !IE({ trabajos1: [img("skipped")] }).ok && !IE({ trabajos1: [] }).ok && !IE({ trabajos1: [img("success"), img("success")] }).ok && !IE({ arbolHead: "" }).ok,
        "imagenesDeEvidencia: otro árbol (aunque solo difieran documentos), imágenes roja, saltada sin reuso, ausente o repetida → no vale");
      ok(IE({ trabajos1: [{ name: "alcance (todo o solo documentos)", steps: [{ name: `reuso: corrida 5 · árbol ${T}` }] }, img("skipped")] }).ok, "imagenesDeEvidencia: saltada por un reuso de verdad del mismo árbol (imagenesValen) → vale"); }
  }
  console.log(`\n${bien}/${total} casos de subir`);
  return bien === total;
}

/* ── Entrada ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; }, flag = (k) => args.includes(k);
  const mas = (opt("--mas") ?? "").split(/\s+/).filter(Boolean);
  let codigo = 2;
  try {
    if (flag("--casos")) codigo = (await casos()) ? 0 : 1;
    else if (flag("--plan")) {
      const base = opt("--base") ?? "origin/main", cabeza = opt("--cabeza") ?? "HEAD";
      let rama = "<rama>"; try { rama = ramaDeTrabajo({ sinRed: true }).remota; } catch { /* en main o sin rama remota: la orden lleva <rama> */ }
      const p = await planear({ base, cabeza, mas, sinViaRapida: flag("--sin-via-rapida") });
      imprimirPlan({ base, rama, p });
      codigo = p.d.errores.length ? 1 : 0;
    } else if (flag("--dirigida")) codigo = await cmdDirigida({ mas, sinLocal: flag("--sin-local") });
    else if (flag("--repaso")) codigo = await cmdRepaso({ id: opt("--repaso"), mas, ensayo: flag("--ensayo"), sinLocal: flag("--sin-local") });
    else if (flag("--subir")) codigo = await cmdSubir({ ensayo: flag("--ensayo"), sinViaRapida: flag("--sin-via-rapida") });
    else if (flag("--local")) codigo = await cmdLocal({ mas, base: opt("--base") ?? "origin/main" });
    else if (flag("--vigilar")) { const v = opt("--vigilar"); codigo = await cmdVigilar({ sha: v && !v.startsWith("--") ? v : null }); }
    else console.log("Uso: node scripts/ci/subir.mjs --plan [--base origin/main] [--cabeza <commit>] [--mas \"a b\"] [--sin-via-rapida] | --dirigida [--mas \"a b\"] [--sin-local] | --repaso <id-corrida-roja> [--mas \"a b\"] [--ensayo] [--sin-local] | --subir [--ensayo] [--sin-via-rapida] | --local [--base origin/main] [--mas \"a b\"] | --vigilar [<sha>] | --casos");
  } catch (e) {
    // Revisión de 31e2974 · Lo que no se hizo depende de la orden: --vigilar no sube nada (lo que se subió, subido está; la corrida no se sabe).
    const queda = flag("--vigilar") ? "no sé cómo terminó la corrida de main: vuelve a vigilarla" : flag("--subir") ? "no se subió nada" : flag("--dirigida") || flag("--repaso") ? "mira en GitHub si se lanzó algo" : "no se hizo nada";
    console.log(`${e instanceof SinGithub ? "FALTA: GitHub no responde" : "FALTA: error"} · ${motivoDe(e)} · ${queda}`);
    codigo = 3;
  }
  process.exit(codigo);
}
