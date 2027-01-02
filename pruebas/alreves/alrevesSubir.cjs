// Prueba al revés de subidaConHerramienta (22 nov, revisión del CI, tanda 6a): la herramienta de subida (scripts/ci/subir.mjs) y lo que ci.yml
// publica para ella. Dos mitades:
//  (1) Sus casos puros en verde (node scripts/ci/subir.mjs --casos: clases, dirigida, evidencia, base, empuje y sandbox, sin red).
//  (2) Al revés: cada caso rompe una regla a propósito (en la herramienta, en ci.yml o en deploy.sh) y el guardián tiene que fallar con SU
//      mensaje; después se restaura y los guardianes quedan limpios. Las reglas de lógica (árbol, documentos, propuesta, main, conclusión de la
//      API, nombres) las caza el guardián corriendo los casos: cada defecto tiene que tumbar el caso que lo vigila.
// 24 nov (decisión AU) · Y el repaso corto tras una roja: la línea RESULTADOS de pruebas/correr.mjs, lo que exige la cadena R1 roja + R2 repaso,
//      el repaso siempre en partes y la puerta de producción (corrida.mjs, promover.sh) que no acepta cadenas. Tras la revisión de bc9a893: la
//      cuenta de RESULTADOS en pruebas/lib/resultados.cjs (sus casos), el cableado de --subir y --repaso (buscarEvidencia, armarCadena,
//      prepararRepaso, ioReal), el primer intento, los trabajos fijos, el arreglo sin herramientas y toda corrida no verde entre R1 y R2.
// 24 nov (decisión AV) · Y la vía rápida de código: su lista blanca y sus exclusiones, main en rojo, el tope, las pruebas de lo tocado aquí (el
//      servidor de este árbol, su base, --reintentar, RESULTADOS completa), las dos listas, lo local antes de --dirigida/--repaso y --vigilar.
// 24 nov (revisión de 31e2974: código sensible ganaba «codigo») · lib/ fuera salvo LIB_CODIGO, acciones, route, .sql, migraciones, public salvo
//      imágenes y fuentes, enlaces, solo pruebas nuevas, las señales en el archivo entero, main en verde estricto, el tope con reloj, y el
//      cableado con un io de mentira (pruebasAqui, correrCorredor, deMain, planear, decidirSubida, vigilar): cada mutación de la revisión, cazada.
// 29 nov · Y el tope local: lo que no cabe queda solo para el CI (dicho, sin cancelar su corrida) y la duración local medida se guarda fuera del repo.
// 24 nov (revisión de 6eb4c17) · La vía rápida de código APAGADA (encenderla, cazado), el servidor solo con alguna de punta a punta, sin servidor
//      de este árbol SALTADO y se lanza, «corrieron aquí» solo en verde, y el push rojo + la programada verde del mismo commit no es verde.
// 3 dic · Cuatro arreglos de herramientas (cada uno con su guardián y su caso al revés aquí): (1) `docker start` tras un reinicio dice «mkdir …/moby/<id>: file exists»:
//      se borra ESE estado (el del contenedor, nunca otra ruta) y se reintenta una vez; (2) un árbol con cambios sin commit (restos de un al revés cortado) para
//      --dirigida/--repaso/--subir/--local LISTANDO los archivos y sin restaurar solo; (3) los teléfonos de prueba 570-555 pasados del 90 %: la base local se recrea
//      sola antes de la parte local; y el motivo de una excepción del al revés (alreves9bfusionbase, alreves9u2) sale entero (guardián alrevesDiceLaExcepcion); (4) una
//      migración que añade una columna de nota arrastra nota9u2 y alreves9u2, y toda columna de nota de una tabla que sale en «Descargar mis datos» está en «notas»
//      del mapa de datos (guardián columnaDeNotaClasificada). Los casos con un 5.º elemento corren ESE guardián en vez de subidaConHerramienta.
// 5 dic (decisión BF, «revisión del proceso 2») · Tres clases de tiempo perdido, cada una con su parte de subidaConHerramienta (5c): las migraciones pendientes a la base
//      local antes de correr pruebas aquí, las suites al revés que nombran lo tocado en la parte local, y --repaso tras una parte de «al revés» roja con su RESULTADOS.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync, spawnSync } = require('child_process');
const R = ENT.RAIZ, G = 'subidaConHerramienta', S = 'scripts/ci/subir.mjs', Y = '.github/workflows/ci.yml', D = 'infra/pruebas/deploy.sh';
// 24 nov (decisión AU) · El repaso: la línea RESULTADOS del corredor y la puerta de producción, que no acepta cadenas.
const CO = 'pruebas/correr.mjs', RL = 'pruebas/lib/resultados.cjs', CR = 'scripts/ci/corrida.mjs', PR = 'scripts/produccion/promover.sh';
// 5 dic (decisión BF) · La base local de las pruebas (la referencia de las migraciones) y el archivo de los guardianes (la forma que lee subir.mjs).
const BS = 'pruebas/servir/base.sh', GR = 'guardianes/run.mjs';
const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;
// Los nombres de la lista de documentos de trabajo, sacados de alcance.mjs (escritos aquí, ciSoloDocumentos diría que esta prueba los lee).
const DOCS = [...(/export const DOCUMENTOS = Object\.freeze\(\[([\s\S]*?)\]\);/.exec(fs.readFileSync(path.join(R, 'scripts/ci/alcance.mjs'), 'utf8'))?.[1] ?? '').matchAll(/"([^"]+)"/g)].map((m) => m[1]);
const ULT = DOCS[DOCS.length - 1] ?? '(sin lista)';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };

// (1) Los casos puros.
if (!soloTextos) {
  const p = spawnSync(process.execPath, [path.join(R, S), '--casos'], { cwd: R, encoding: 'utf8', timeout: 60000 });
  const fin = /(\d+)\/(\d+) casos de subir/.exec(p.stdout ?? '');
  caso(p.status === 0 && fin && fin[1] === fin[2] && Number(fin[2]) >= 40, 'los casos puros de subir.mjs pasan', fin ? `${fin[1]}/${fin[2]}` : String(p.stderr).slice(0, 200));
}

// (2) Al revés.
const MJ = 'packages/db/mapa-de-datos.json', M211 = 'packages/db/migrations/0211_toque_unico_y_soporte_sin_persona.sql', A9U = 'pruebas/alreves/alreves9u2.cjs', A9F = 'pruebas/alreves/alreves9bfusionbase.cjs';
const L211 = fs.readFileSync(path.join(R, M211), 'utf8').split('\n')[0]; // su primera línea: se le añade debajo una columna de nota sin clasificar
const casos = [
  // La programada en su propio grupo.
  [Y, "(github.event_name == 'workflow_dispatch' || github.event_name == 'schedule') && format('-{0}', github.run_id)", "github.event_name == 'workflow_dispatch' && format('-{0}', github.run_id)", 'la corrida programada y las de a mano van en su propio grupo'],
  // La lista de documentos se importa, no se copia.
  [S, 'import { DOCUMENTOS, veredicto } from "./alcance.mjs";', `import { veredicto } from "./alcance.mjs";\nconst DOCUMENTOS = Object.freeze(${JSON.stringify(DOCS.slice(0, 2))});`, 'importa DOCUMENTOS de scripts/ci/alcance.mjs'],
  // 23 dic · Lo servido sale de /api/salud: con la salud mal, o con otro commit, la subida no se da por servida.
  [S, 'sirve: s?.ok === true && !!servido', 'sirve: !!servido', 'el sandbox tiene el commit pero la salud está mal'],
  [S, '&& head.startsWith(servido), migraciones', '&& true, migraciones', 'el sandbox sirve otro commit'],
  [S, 'const DOC = new Set(DOCUMENTOS);', `const DOC = new Set([...DOCUMENTOS, "docs/LAUNCH-CHECKLIST.md", ${JSON.stringify(ULT)}]);`, `copia DOCUMENTOS («${ULT}» escrito a mano)`],
  // Nunca forzado, nunca a otra rama, nunca fuera de planDeEmpuje.
  [S, 'args: ["push", "--atomic", "origin", "HEAD:main", "HEAD:pruebas"]', 'args: ["push", "--atomic", "--force", "origin", "HEAD:main", "HEAD:pruebas"]', 'nunca fuerza ni borra ramas'],
  [S, 'args: ["push", "origin", "HEAD:main"]', 'args: ["push", "-f", "origin", "HEAD:main"]', 'nunca fuerza ni borra ramas'],
  [S, 'args: ["push", "origin", "HEAD:pruebas"]', 'args: ["push", "origin", "+HEAD:pruebas"]', 'nunca fuerza ni borra ramas'],
  [S, 'args: ["push", "origin", "HEAD:pruebas"]', 'args: ["push", "origin", "HEAD:produccion"]', 'empuja a «HEAD:produccion»'],
  [S, '  // d.\n', '  // d.\n  spawnSync("git", ["push", "origin", "HEAD:main"], { cwd: RAIZ });\n', 'un push fuera de planDeEmpuje'],
  // La dirigida, siempre en partes y desde una sola orden.
  [S, 'export const PARTES_DIRIGIDA = 12;', 'export const PARTES_DIRIGIDA = 1;', 'la dirigida va siempre en partes'],
  [S, '"-f", `partes=${partes}`, ', '', 'la dirigida va siempre en partes'],
  // 24 nov · La dirigida chica (hasta 4 de punta a punta) en 4: nunca en 1, nunca contando las al revés, y con más de 4 en PARTES_DIRIGIDA
  [S, 'export const PARTES_DIRIGIDA_CHICA = 4;', 'export const PARTES_DIRIGIDA_CHICA = 1;', 'la dirigida va siempre en partes'],
  [S, '(e2e <= PARTES_DIRIGIDA_CHICA ? PARTES_DIRIGIDA_CHICA : PARTES_DIRIGIDA)', '(e2e <= PARTES_DIRIGIDA_CHICA ? PARTES_DIRIGIDA_CHICA : PARTES_DIRIGIDA_CHICA)', 'la dirigida va siempre en partes'],
  [S, 'const partes = partesDirigida(nombres.filter((n) => esE2e(n)).length);', 'const partes = partesDirigida(nombres.length);', 'la dirigida va siempre en partes'],
  [S, '  gh(...args);\n', '  gh(...args);\n  gh("workflow", "run", "ci.yml", "--repo", repo, "--ref", rama);\n', 'ci.yml se lanza desde dos sitios y nada más'],
  // 4 dic · Decisión BE: --dirigida lanza la corrida COMPLETA (sin «solo») y --subir solo acepta una completa como evidencia (o la cadena del repaso).
  [S, '"-f", "alcance=todo", "-f", `partes=${PARTES_DIRIGIDA}`];', '"-f", "alcance=todo", "-f", `partes=${PARTES_DIRIGIDA}`, "-f", "solo=evt6c"];', 'BE: --dirigida lanza una corrida COMPLETA'],
  [S, '"-f", "alcance=todo", "-f", `partes=${PARTES_DIRIGIDA}`];', '"-f", "alcance=regresion", "-f", `partes=${PARTES_DIRIGIDA}`];', 'BE: --dirigida lanza una corrida COMPLETA'],
  [S, '  const o = ordenCompleta({ rama, repo });\n', '  const o = ordenDirigida({ rama, repo, nombres: p.d.pruebas.map((t) => t.nombre) });\n', 'BE: --dirigida lanza la corrida COMPLETA (ordenCompleta)'],
  [S, 'propuesta: p.d.pruebas, completa: true, reintento });', 'propuesta: p.d.pruebas, completa: false, reintento });', 'BE: --subir exige como evidencia una corrida COMPLETA'],
  // La clase «despliegue» cubre lo que leen deploy.sh, compose y el trabajo «imagenes».
  [S, '/^\\.dockerignore$/, ', '', 'la clase despliegue no cubre .dockerignore'],
  [S, '/^scripts\\/semilla\\/demos\\//, ', '', 'la clase despliegue no cubre scripts/semilla/demos'],
  [S, '/^services\\/[^/]+\\//, ', '', 'la clase despliegue no cubre services/moderacion-img'],
  [S, '/^pruebas\\/infra\\//,', '', 'la clase despliegue no cubre pruebas/infra/correr.sh'],
  [D, 'bash "$REPO/packages/db/migrar.sh" "${COMPOSE[@]}"', 'bash "$REPO/packages/db/migrar.sh" "${COMPOSE[@]}"\nbash "$REPO/scripts/zz-nuevo/paso.sh"', 'la clase despliegue no cubre scripts/zz-nuevo/paso.sh'],
  // La lógica, por sus casos: cada defecto tumba el caso que lo vigila.
  [S, 'if (ev.arbol !== arbolHead && !(', 'if (false && !(', 'evidencia de otro árbol → FALTA'],
  [S, 'difRunHead.length && veredicto(difRunHead) === "documentos"))', 'difRunHead.length))', 'documentos + código, o árbol distinto sin lista de diferencias → FALTA'],
  [S, 'const faltan = propuesta.filter((p) => !cubre(p));', 'const faltan = [];', 'corrida verde pero sin la prueba propuesta → FALTA'],
  [S, 'if (!verde(tub[0])) return no(', 'if (false) return no(', '«la tubería» no verde (roja o saltada) → FALTA'],
  [S, 'if (run.status !== "completed" || run.conclusion !== "success") return no(`la corrida terminó', 'if (run.status !== "completed") return no(`la corrida terminó', 'la corrida no está en verde según la API → FALTA'],
  [S, 'out.push(mainEsAncestro ? ', 'out.push(true ? ', 'main avanzó → FALTA'],
  [S, 'const alrevesEntero = archivos.some((f) => casa(AL_REVES_ENTERO, f));\n  return { pruebas', 'const alrevesEntero = false;\n  return { pruebas', 'toca guardianes/run.mjs (o pruebas/correr.mjs, pruebas/lib/) → al revés entero'],
  [S, 'if (!t) { errores.push(`no existe la prueba «${n}»`); continue; }', 'if (!t) continue;', 'un nombre inexistente en --mas → error antes de lanzar'],
  [S, 'const soloDocumentos = veredicto(lista) === "documentos";', 'const soloDocumentos = lista.some((f) => DOC.has(f));', 'documentos + código → no es solo documentos'],
  [S, '  if (cl.includes("despliegue")) {\n', '  if (false) {\n', 'main primero, esperar imágenes, después pruebas'],
  [S, 'if (completa) {', 'if (false) {', 'toca .github/ y la corrida es una dirigida → FALTA'],
  // 23 nov · La vía rápida de diseño (decisión AL).
  [S, '  /^apps\\/web\\/public\\/paginas\\/[^/]+\\.webp$/,\n', '  /^apps\\/web\\/public\\/paginas\\/[^/]+\\.webp$/,\n  /^apps\\/web\\/lib\\/.*\\.(tsx|ts)$/,\n', 'la lista blanca de diseño cubre apps/web/lib/ficha.tsx'],
  [S, '/(^|\\/)(page|layout|template|', '/(^|\\/)(zzpage|zzlayout|template|', 'la vía rápida de diseño deja pasar apps/web/app/x/page.tsx'],
  [S, '/(^|\\/)(acciones[^/]*|route)\\.[jt]sx?$/,', '/(^|\\/)(zzacciones|zzroute)\\.[jt]sx?$/,', 'la vía rápida de diseño deja pasar apps/web/app/x/route.tsx'],
  [S, '    return { locales: ["tipos", "guardianes", "textos"], corrida: "despues", mainPrimero: false };', '    return { locales: ["tipos"], corrida: "despues", mainPrimero: false };', 'solo diseño: tipos, guardianes y textos aquí, siempre'],
  // 24 nov (decisión AR) · Sin build local: si la imagen no se construye, deploy.sh tiene que salir antes de recrear la app.
  [D, '    log "la imagen no se pudo construir: la app sigue con lo de antes"\n    exit 1\n', '    log "la imagen no se pudo construir: la app sigue con lo de antes"\n', 'el servidor es la compuerta'],
  [S, '  if (!noDiseno) { const v = VIGILADAS.find((k) => cl.has(k)); if (v) noDiseno', '  if (!noDiseno) { const v = VIGILADAS.find((k) => cl.has(k) && false); if (v) noDiseno', 'una entrega con una clase vigilada sale por la vía rápida de diseño (sensible por centavos)'],
  [S, '  if (c.diseno === true && !sinViaRapida && !c.github && !c.clases.some((k) => VIGILADAS.includes(k)) && c.clases.includes("diseno"))', '  if (c.diseno === true && !sinViaRapida && !c.github)', 'una entrega con una clase vigilada sale por la vía rápida de diseño (exigencias con «sensible»)'],
  [S, '  else if (!c2) noDiseno = `${sinMain}', '  else if (true) noDiseno = "";\n  else if (!c2) noDiseno = `${sinMain}', 'la vía rápida de diseño necesita que la cabeza y origin/main la den'],
  [S, 'console.log(`VÍA RÁPIDA DE DISEÑO (AL): las pruebas de punta a punta y al revés corren DESPUÉS, en la corrida de push de main: ${donde}`);', 'console.log(`subido: ${donde}`);', '--subir por la vía rápida dice al final que la punta a punta y «al revés» corren DESPUÉS'],
  [S, '  if (rapida) avisoDespues({ repo, head, pruebas: p.d.pruebas, codigo: deCodigo });\n  // 24 nov (main', '  // 24 nov (main', '--subir por la vía rápida dice al final que la punta a punta y «al revés» corren DESPUÉS'],
  // ci.yml: cada corrida dice de qué es y la evidencia solo sale con todo en verde.
  [Y, "run-name: \"CI · ${{ github.event_name }} · ${{ github.ref_name }}${{ github.event_name == 'workflow_dispatch' && format(' · alcance={0} · partes={1} · solo=«{2}»', inputs.alcance, inputs.partes, inputs.solo) || '' }}\"\n", '', 'run-name: cada corrida dice evento, alcance, partes y «solo»'],
  [Y, '      - name: Evidencia de la corrida (solo con todo en verde; scripts/ci/subir.mjs la lee del registro de este trabajo)\n', '      - name: Evidencia de la corrida (solo con todo en verde; scripts/ci/subir.mjs la lee del registro de este trabajo)\n        if: always()\n', 'la evidencia solo sale con todo en verde'],
  [Y, 'console.log(["EVID", "ENCIA"].join("") + " " + j);', 'console.log("EVIDENCIA " + j);', 'no lleva la palabra EVIDENCIA entera'],
  [Y, '          test "$(git rev-parse HEAD)" = "$SHA"\n', '', 'la evidencia lleva el commit comprobado'],
  [Y, '          ENTRADAS: ${{ toJSON(inputs) }}\n', '          ENTRADAS: "{}"\n', 'la evidencia lleva todas las entradas'],
  // 24 nov · El repaso corto tras una roja (decisión AU). La línea RESULTADOS: el corredor solo la llama…
  [CO, 'console.log(RESULTADOS.linea({ pedidas: sel.map((t) => t.nombre), hechas,', 'console.log(RESULTADOS.linea({ pedidas: sel.map((t) => t.nombre).slice(0, 1), hechas,', 'imprime la línea RESULTADOS con pruebas/lib/resultados.cjs'],
  [CO, 'delCarril, detenida: detenida || parando }));', 'delCarril, detenida }));', 'completa:false si se está parando'],
  [CO, '  lineaResultados({ detenida: true });\n  vigia.alParar();\n', '  vigia.alParar();\n', 'también cuando se detiene por una señal'],
  [CO, '{ const pedidas = new Set(sel.map((t) => t.nombre)); lineaResultados(', '{ const pedidas = new Set(sel.map((t) => t.nombre)); void (', 'la línea RESULTADOS es la última de la corrida'],
  [CO, '    RESULTADOS.anotar(hechas, t.nombre, r.ok);\n', '    hechas.set(t.nombre, true);\n', 'anota cada prueba que corrió con RESULTADOS.anotar'],
  [CO, '    RESULTADOS.anotar(hechas, t.nombre, r.ok);\n', '    RESULTADOS.anotar(hechas, t.nombre, true);\n', 'anota cada prueba que corrió con RESULTADOS.anotar'],
  [CO, '      const r2 = await correrUna(t);\n      if (parando) await new Promise(() => {});\n', '      const r2 = await correrUna(t);\n', 'tras el reintento de una prueba, si la corrida se está parando'],
  // …y la cuenta vive en pruebas/lib/resultados.cjs, con sus casos ejecutables (el guardián los corre).
  [RL, 'const verdes = ps.filter((n) => hechas.get(n) === true);', 'const verdes = ps.filter((n) => hechas.get(n) !== false);', 'una pedida que no corrió: ni verde ni roja'],
  [RL, 'const rojas = ps.filter((n) => hechas.get(n) === false);', 'const rojas = ps.filter((n) => hechas.get(n) === false).slice(0, 1);', 'varias rojas: se dicen todas'],
  [RL, '  if (hechas.get(nombre) !== false) hechas.set(nombre, !!ok);', '  hechas.set(nombre, !!ok);', 'la roja gana'],
  [RL, 'const completa = !detenida && !carril.length && ps.every((n) => hechas.has(n));', 'const completa = !carril.length && ps.every((n) => hechas.has(n));', 'detenida por una señal: completa:false'],
  [RL, 'const completa = !detenida && !carril.length && ps.every((n) => hechas.has(n));', 'const completa = !detenida && !carril.length;', 'una pedida que no corrió: ni verde ni roja, y completa:false'],
  // La cadena R1 roja + R2 repaso: lo que exige.
  [S, 'const sinRojas = rojas.filter((t) => !enR2(t));', 'const sinRojas = [];', 'la cadena exige que R2 repita las rojas de R1'],
  [S, 'const sinA = propuestaDesdeA.filter((t) => !enR2(t.nombre));', 'const sinA = [];', 'R2 ⊇ propuesta(A..HEAD)'],
  [S, 'const sinCubrir = propuestaTotal.filter(', 'const sinCubrir = [].filter(', 'cubran la propuesta de la entrega'],
  [S, 'if (completa) return no("la entrega toca .github/: la cadena', 'if (false) return no("la entrega toca .github/: la cadena', 'la cadena no vale si la entrega toca .github/'],
  [S, 'if (aEsAncestro !== true) return no(', 'if (false) return no(', 'la cadena exige que el commit de R1 sea ancestro de HEAD'],
  [S, 'if (!x.ok) return no(`«${n}» (${j.conclusion', 'if (!x.ok) continue;\n      if (false) return no(`«${n}» (${j.conclusion', 'la cadena exige la línea RESULTADOS de cada trabajo de pruebas de R1'],
  [S, 'if (!x.r.completa) return no(', 'if (false) return no(', 'RESULTADOS con completa:false'],
  [S, 'if (j.conclusion === "success" && x.r.rojas.length) return no(', 'if (false) return no(', 'una parte VERDE de R1 cuyo RESULTADOS trae rojas'],
  [S, 'if (run.status !== "completed" || run.conclusion !== "failure") return no(`terminó', 'if (run.status !== "completed") return no(`terminó', 'R1 en verde'],
  [S, '    if (!rama || run.head_branch !== rama) return no(`de la rama ${run.head_branch}, no de ${rama}`);\n    if (run.event !== "workflow_dispatch")', '    if (run.event !== "workflow_dispatch")', 'R1 de otra rama'],
  [S, '    if (ajeno) return no(', '    if (false) return no(', 'una parte de «al revés» CANCELADA (aunque traiga RESULTADOS) → no hay repaso'],
  [S, 'const v = evaluarCorrida({ run: r2?.run, trabajos: r2?.trabajos, registro: r2?.registro, rama, repo, arbolHead, arbolDeRun,', 'const v = evaluarCorrida({ run: r2?.run, trabajos: r2?.trabajos, registro: r2?.registro, rama, repo, arbolHead: arbolDeRun, arbolDeRun,', 'R2 de otro árbol'],
  [S, '    if (!regOk) return no("R2: la punta a punta no corrió entera");', '    if (false) return no("R2: la punta a punta no corrió entera");', 'a R2 le falta una parte de «todas las fases»'],
  [S, '      q.rojas.forEach((t) => extra.add(t));\n    }\n    const rojas', '    }\n    const rojas', 'una roja del repaso rojo intermedio'],
  // 24 nov (revisión de bc9a893) · Primer intento, trabajos fijos, arreglo sin herramientas entre A y HEAD, y toda corrida no verde entre R1 y R2.
  [S, '    if (run.run_attempt !== 1 && !deRed) return no(`es el intento', '    if (false) return no(`es el intento', 'la evidencia (y R2) solo valen del primer intento'],
  [S, '    if (Number(ev.intento) !== run.run_attempt) return no(', '    if (false) return no(', 'una línea EVIDENCIA de otro intento'],
  // 3 dic (punto 5, cambia AG) · Repetir solo lo que falló por la red: cada regla de la clasificación, la decisión y el único «rerun», cazados.
  // 9 dic · Decisión BF · esperar-imagenes: «imágenes» saltada solo vale por un reuso de verdad del mismo árbol con imágenes en verde en la reusada.
  [S, '    if (!ru) return falta("saltada sin reuso");', '    if (!ru) return { ok: true, linea: "" };', 'los casos de subir.mjs no pasan'],
  [S, '    if (ru.arbol !== arbolHead) return falta(', '    if (false) return falta(', 'los casos de subir.mjs no pasan'],
  [S, '    if (arbolR !== arbolHead) return falta(', '    if (false) return falta(', 'los casos de subir.mjs no pasan'],
  [S, '    if (imgR.length !== 1 || !verde(imgR[0])) return falta(', '    if (false) return falta(', 'los casos de subir.mjs no pasan'],
  [S, '  if (img?.status !== "completed" || img?.conclusion !== "skipped") return falta("");', '', 'los casos de subir.mjs no pasan'],
  [S, '  } catch (e) {\n    return falta(`no pude leer el reuso:', '  } catch (e) {\n    return { ok: true, linea: "" }; falta(`no pude leer el reuso:', 'los casos de subir.mjs no pasan'],
  [S, '      if (!iv.ok) { console.log(ordenVigilar(head)); return 1; }', '      if (!iv.ok) { console.log(ordenVigilar(head)); }', 'esperar-imagenes decide con imagenesValen'],
  [S, 'trabajos: trabajosRun, arbolHead, io: { trabajos1: (id) => trabajosDeIntento(repo, id, 1)', 'trabajos: trabajosRun, arbolHead, io: { trabajos1: (id) => trabajosDe(repo, id)', 'esperar-imagenes decide con imagenesValen'],
  [S, '      console.log(iv.linea);\n', '      console.log(iv.linea);\n      if (img?.conclusion === "skipped") { console.log(`CORRIÓ: «verificación · imágenes» en verde en la corrida ${run.id}`); continue; }\n', 'esperar-imagenes decide con imagenesValen'],
  // 9 dic · El despliegue pendiente entre origin/pruebas y origin/main: se aplaza a c. solo con HEAD sobre origin/main y solo vale con imágenes del mismo árbol.
  [S, '...(mainEsAncestro ? { pendienteDeImagenes: true, que } : {})', '...(true ? { pendienteDeImagenes: true, que } : {})', 'los casos de subir.mjs no pasan'],
  [S, '    linea(v?.ok === true ? { ok: true, linea: `CORRIÓ: ${x.que}', '    linea(true ? { ok: true, linea: `CORRIÓ: ${x.que}', 'los casos de subir.mjs no pasan'],
  [S, 'catch (e) { v = { ok: false, motivo: `no pude leer sus imágenes', 'catch (e) { v = { ok: true, detalle: "", motivo: `no pude leer sus imágenes', 'los casos de subir.mjs no pasan'],
  [S, '    halladaEv = hallada ?? null;', '    halladaEv = hallada ?? cadena?.r2 ?? null;', 'los casos de subir.mjs no pasan'],
  [S, '  const baseOk = base.every((x) => x.ok || pend.includes(x));', '  const baseOk = base.every((x) => x.ok || x.pendienteDeImagenes !== undefined);', 'los casos de subir.mjs no pasan'],
  [S, '|| arbolDeRun !== arbolHead) return { ok: false, motivo: `la corrida ${run?.id} no es de este mismo árbol', ') return { ok: false, motivo: `la corrida ${run?.id} no es de este mismo árbol', 'los casos de subir.mjs no pasan'],
  [S, '    if (imgs.length !== 1) return { ok: false,', '    if (!imgs.length) return { ok: false,', 'los casos de subir.mjs no pasan'],
  [S, 'trabajos1: trabajosDeIntento(repo, r.id, 1), arbolDeRun: arbolGit(r.head_sha), arbolHead,', 'trabajos1: trabajosDe(repo, r.id), arbolDeRun: arbolHead, arbolHead,', 'el despliegue pendiente entre origin/pruebas y origin/main se decide con imagenesDeEvidencia'],
  [S, 'const deRed = run.run_attempt === 2 && reintento?.ok === true', 'const deRed = run.run_attempt >= 2 && reintento?.ok === true', 'los casos de subir.mjs no pasan'],
  [S, '    if (!PASO_INFRA.test(e.contexto)) return no(`«${n}»: un error fuera', '    if (false) return no(`«${n}»: un error fuera', 'los casos de subir.mjs no pasan'],
  [S, '    if (PASO_COMPUESTO.test(nom) && fallidas.length) continue;\n    return no(', '    continue;\n    return no(', 'los casos de subir.mjs no pasan'],
  [S, '  const malaSub = fallidas.find((d) => !PASO_INFRA.test(d));', '  const malaSub = null;', 'los casos de subir.mjs no pasan'],
  [S, '  if (trabajo?.status !== "completed" || !(c === "failure" || tope))\n', '  if (false)\n', 'los casos de subir.mjs no pasan'],
  [S, '/^Cada parte terminó en verde/.test(String(rojos[0]?.name ?? ""))', 'true', 'los casos de subir.mjs no pasan'],
  [S, '  if (Number(run?.run_attempt) !== 1) return { pedir: false', '  if (false) return { pedir: false', 'los casos de subir.mjs no pasan'],
  [S, '    return no(`«${n}»: un error sin firma de infraestructura', '    continue;\n    return no(`«${n}»: un error sin firma de infraestructura', 'los casos de subir.mjs no pasan'],
  [S, '  try { t1 = await io.trabajosIntento(run.id, 1); }', '  try { t1 = await io.trabajos(run.id); }', 'los casos de subir.mjs no pasan'],
  [S, '  if (!d.pedir) { console.log(`  sin reintento de red: ${d.motivo}`); return null; }\n', '', 'volver a correr solo en reintentarRed'],
  [S, '  // d.\n', '  // d.\n  gh("api", "-X", "POST", `repos/${repo}/actions/runs/1/rerun`);\n', 'volver a correr solo en reintentarRed'],
  [S, '  if (r.conclusion === "failure" || r.conclusion === "cancelled") { const r2 = await reintentarRed({ repo, run: r }); if (r2) r = r2; }', '  { const r2 = await reintentarRed({ repo, run: r }); if (r2) r = r2; }', 'volver a correr solo en reintentarRed'],
  // 3 dic · La corrida cancelada con un trabajo rojo: main en rojo, y --vigilar dice «CANCELADA con un trabajo rojo» sin buscar reemplazo.
  [S, '  if (r.conclusion === "cancelled") return { estado: "rojo"', '  if (false) return { estado: "rojo"', 'los casos de subir.mjs no pasan'],
  [S, '    if (corte.length) { io.decir(`CANCELADA con un trabajo rojo:', '    if (false) { io.decir(`CANCELADA con un trabajo rojo:', 'los casos de subir.mjs no pasan'],
  // Revisión de baaabc7 · Un fallo suelto de la API al leer los trabajos de una cancelada se reintenta una vez antes de dar rojo.
  [S, 'catch { await io.esperar(); try { jc = await io.trabajos(run.id); } catch (e) {', 'catch (e) { {', 'los casos de subir.mjs no pasan'],
  [S, '!/^(la tubería|cortar al primer rojo)/.test(nombreJ(j)) && ["failure", "timed_out"].includes(j?.conclusion));', '["failure", "timed_out"].includes(j?.conclusion));', 'los casos de subir.mjs no pasan'],
  [S, '/^La constancia del corte/.test(String(p?.name ?? "")) && p?.conclusion === "success"));', '/^La constancia del corte/.test(String(p?.name ?? ""))));', 'los casos de subir.mjs no pasan'],
  [S, '  return constancia ? [', '  return false ? [', 'los casos de subir.mjs no pasan'],
  [S, 'cualquier duda = roja, no busco reemplazo`); break; } }', 'cualquier duda = roja, no busco reemplazo`); jc = []; } }', 'los casos de subir.mjs no pasan'],
  // 3 dic (punto 5, revisión) · El tope de tiempo en la preparación (47202192768), las anotaciones, lo cancelado por otra cosa, las inestables, la lista cerrada.
  [S, 'tope = cancelado && avisos.find((m) => TOPE_DEL_TRABAJO.test(m));', 'tope = cancelado;', 'los casos de subir.mjs no pasan'],
  [S, '    if (tope && CANCELADA.test(e.texto)) {', '    if (CANCELADA.test(e.texto)) {', 'los casos de subir.mjs no pasan'],
  [S, '  if (inestables) return no(', '  if (false) return no(', 'los casos de subir.mjs no pasan'],
  [S, '  if (run.conclusion === "cancelled" && !r.firmas.some((f) => f.firma === FIRMA_TOPE)) return', '  if (false) return', 'los casos de subir.mjs no pasan'],
  [S, '  if (accion) fallidas.push(accion.display);\n', '', 'los casos de subir.mjs no pasan'],
  [S, '|ENETUNREACH|EHOSTUNREACH)\\b/],', '|ENETUNREACH|EHOSTUNREACH|EPIPE)\\b/],', 'los casos de subir.mjs no pasan'],
  [S, '    try { anotaciones[j.id] = await io.anotaciones(j.id); }', '    try { void 0; }', 'los casos de subir.mjs no pasan'],
  [S, '    try { anotaciones[j.id] = anotacionesDe(repo, j.id); }', '    try { void 0; }', 'reintentarRed lee de la API'],
  [S, 'const reintento = await intento1DeRed(io, r);', 'const reintento = { ok: true, firmas: [{ firma: "x" }] };', 'el intento 2 solo se abre con lo que intento1DeRed'],
  [S, 'completa: false, reintento: r2?.reintento ?? null });', 'completa: false, reintento: null });', 'el intento 2 solo se abre con lo que intento1DeRed'],
  [S, 'const anotacionesDe = (repo, id) => { const d = api(`repos/${repo}/check-runs/${id}/annotations?per_page=100`);', 'const anotacionesDe = (repo, id) => { const d = api(`repos/${repo}/check-runs/${id}/annotations?per_page=1`);', 'ioReal pregunta de verdad'],
  [S, '    const fijo = faltaFijo(trabajos);\n    if (fijo) return no(fijo);\n', '', 'evidencia sin «alcance», o con «alcance» saltado'],
  [S, '    if (!arr.ok) return arr;\n    const v = evaluarCorrida(', '    if (false) return arr;\n    const v = evaluarCorrida(', 'la cadena no vale con herramientas del CI'],
  [S, '  if (!dif.length || veredicto(dif) === "documentos") return no("sin arreglo', '  if (false) return no("sin arreglo', 'la cadena no vale sin arreglo entre A y HEAD'],
  [S, '    && !(r.status === "completed" && r.conclusion === "success" && r.run_attempt === 1) && Number(r.id) > Number(r1?.id)', '    && r.status === "completed" && r.conclusion === "failure" && Number(r.id) > Number(r1?.id)', 'una corrida CANCELADA entre R1 y R2 suma las rojas'],
  [S, '  return (corridas ?? []).filter((r) => r && r.path === ".github/workflows/ci.yml" && r.repository?.full_name === repo && r.head_branch === rama\n', '  return (corridas ?? []).filter((r) => r && r.path === ".github/workflows/ci.yml" && r.repository?.full_name === repo && r.head_branch === rama && r.event === "workflow_dispatch"\n', 'una corrida roja de otro evento (pull_request)'],
  [S, '    if (run?.status !== "completed") return no(`la corrida ${run?.id} todavía no terminó', '    if (false) return no(`la corrida ${run?.id} todavía no terminó', 'que todavía no terminó → FALTA'],
  [S, 'x.r.rojas.forEach((t) => rojas.add(t)); x.r.inestables.forEach((t) => rojas.add(t));', 'x.r.rojas.forEach((t) => rojas.add(t));', 'las inestables de una corrida intermedia también tienen que repetirse en R2'],
  [S, '      if (j?.conclusion === "failure" && !x.r.rojas.length) return no(', '      if (false) return no(', 'una parte ROJA de una intermedia sin ninguna roja'],
  // El cableado (lo que antes armaban cmdSubir y cmdRepaso a mano): cada mutación tumba su caso.
  [S, 'const propuestaDesdeA = aEsAncestro ? (await io.planear(A, [])).d.pruebas : [];', 'const propuestaDesdeA = [];', 'la propuesta desde A sale de io.planear(A)'],
  [S, '    propuestaTotal: p.d.pruebas, propuestaDesdeA, completa: p.ex.corrida === "completa" };', '    propuestaTotal: [], propuestaDesdeA, completa: p.ex.corrida === "completa" };', 'la propuesta de la entrega es la del plan'],
  [S, 'const aEsAncestro = tengo && (await io.esAncestro(A)) === true;', 'const aEsAncestro = true;', '«A es ancestro de HEAD» lo dice git'],
  [S, '  for (const r of intermediasDe(corridas, { r1, r2: r2.run, rama, repo })) intermedias.push(await cargarIntermedia(io, r));\n', '', 'las corridas no verdes entre R1 y R2 salen de la lista de la rama'],
  [S, '  return { r1: { ...(await cargarCorrida(io, r1)), alreves:', '  return { r1: { ...(await cargarCorrida(io, r1)), run: { ...r1, run_attempt: 1 }, alreves:', 'R1 llega tal cual de la API'],
  [S, '  return { r1: { ...(await cargarCorrida(io, r1)), alreves:', '  return { r1: { ...(await (async () => { const c = await cargarCorrida(io, r1); return { ...c, trabajos: c.trabajos.filter((j) => !/al revés/.test(j.name)) }; })()), alreves:', 'R1 llega con todos sus trabajos'],
  // 24 nov · «todas las fases» corre solo las de punta a punta de «solo» (--sin-alreves): una suite al revés de «solo» de R1 la cubre su carril si el
  // catálogo del COMMIT de R1 dice que es al revés; sin él, o si alguna parte la corrió, no hay cadena ni repaso.
  [S, '    const fuera = en.solo.filter((t) => !pedidas.has(t) && !alr.has(t));', '    const fuera = en.solo.filter((t) => !pedidas.has(t));', 'R1: una suite al revés de «solo» que ninguna parte pidió vale si el catálogo del commit de R1 dice que es al revés'],
  [S, '    const fuera = en.solo.filter((t) => !pedidas.has(t) && !alr.has(t));', '    const fuera = [];', 'R1: un nombre de «solo» que no es al revés en el catálogo de R1 y no lo pidió ninguna parte → FALTA'],
  [S, '    if (repetidas.length) return no(', '    if (false) return no(', 'R1: una suite al revés corrida en «todas las fases» (sin --sin-alreves) → FALTA'],
  [S, '    const alr = new Set(Array.isArray(alreves) ? alreves : []);', '    const alr = new Set(Array.isArray(alreves) ? alreves : ["alreves9vd"]);', 'R1: sin el catálogo del commit de R1, un nombre de «solo» que no pidió ninguna parte → FALTA'],
  [S, 'alreves: tengo ? await io.alreves(A) : null }, r2, intermedias,', 'alreves: null }, r2, intermedias,', 'cableado: una suite al revés en «solo» de R1 (no la corre «todas las fases») la reconoce el catálogo del commit de R1'],
  [S, '  const a = analizarDirigida({ ...(await cargarCorrida(io, run)), rama, repo, alreves });', '  const a = analizarDirigida({ ...(await cargarCorrida(io, run)), rama, repo });', 'repaso: una suite al revés en «solo» de R1 la reconoce el catálogo de su commit'],
  [S, '    alreves: (sha) => m(`a${sha}`, () => catalogoEn(sha).filter((t) => t.carril === "alreves").map((t) => t.nombre)),', '    alreves: (sha) => m(`a${sha}`, () => catalogoEn("HEAD").filter((t) => t.carril === "alreves").map((t) => t.nombre)),', 'ioReal pregunta de verdad, entera y sin retoques'],
  [S, '/^pruebas\\/reparto-alreves\\.json$/, ', '', 'reparto-alreves.json es una herramienta'],
  [S, '  const arr = difDeArreglo(difAHead);\n  if (!arr.ok) return arr;\n  const corridas', '  const arr = difDeArreglo(difAHead);\n  if (false) return arr;\n  const corridas', 'repaso: .github/ cambiado entre A y HEAD → no hay repaso'],
  [S, 'if (p.ex.corrida !== "dirigida" || !candidatas.length) return', 'if (!candidatas.length) return', 'la evidencia encadenada solo en el camino de la dirigida'],
  [S, '    evidencia: (p) => buscarEvidencia({ p, rama, repo, arbolHead, io: ioReal(repo, rama) }),', '    evidencia: (p) => buscarEvidencia({ p, rama, repo, arbolHead, io: { ...ioReal(repo, rama), esAncestro: () => true } }),', 'la evidencia encadenada solo en el camino de la dirigida (nunca con .github/ ni en la vía rápida), desde buscarEvidencia con ioReal'],
  [S, '    esAncestro: (sha) => gitOk("merge-base", "--is-ancestor", anclaReal(sha), "HEAD"),', '    esAncestro: (sha) => true,', 'ioReal pregunta de verdad'],
  // 3 dic · El caso del disco no depende de los contenedores parados de la máquina: se inyectan; si disco.cjs deja de usar la lista inyectada, cazado.
  ['pruebas/lib/disco.cjs', '  const par = parados !== undefined ? parados : contenedoresParados(raiz);', '  const par = contenedoresParados(raiz);', 'los casos de subir.mjs no pasan'],
  // 3 dic (punto 3) · Varios encargos a la vez: la instantánea en la rama remota de trabajo, su vuelta, el ancla y el único empuje fuera de planDeEmpuje.
  [S, '    esAncestro: (sha) => gitOk("merge-base", "--is-ancestor", anclaReal(sha), "HEAD"),', '    esAncestro: (sha) => gitOk("merge-base", "--is-ancestor", sha, "HEAD"),', 'ioReal pregunta de verdad'],
  [S, '  if (!SHA40.test(sha ?? "") || RAMA_PROHIBIDA(rama) || !NOMBRE_RAMA.test(rama ?? "")) return null;\n  return ["push", "origin", `${sha}:refs/heads/${rama}`];', '  return ["push", "origin", `${sha}:refs/heads/${rama}`];', 'empujeDeInstantanea: solo un commit'],
  [S, '  return ["push", "origin", `${sha}:refs/heads/${rama}`];', '  return ["push", "--force", "origin", `${sha}:refs/heads/${rama}`];', 'nunca fuerza ni borra ramas'],
  [S, '    try { return await lanzar(c); }\n    finally {', '    try { return await lanzar(c); }\n    finally { if (base) return;', 'los casos de subir.mjs no pasan'],
  [S, '      if (leerInstantanea(await io.mensaje(tip))) {', '      if (false) {', 'los casos de subir.mjs no pasan'],
  [S, '    return SHA40.test(t ?? "") && t === i.arbol && arbolDe(i.origen) === t ? i.origen : sha;', '    return i.origen;', 'los casos de subir.mjs no pasan'],
  [S, '  if (sueltas?.length) out.push(', '  if (false) out.push(', 'los casos de subir.mjs no pasan'],
  // Revisión del punto 3 · H1 el cerrojo (vacío recién creado, apartar antes de borrar, soltar solo el suyo, tope de red), H2 despliegue entre main y
  // pruebas, H3 ramas archivo/*, H4 avance rápido desde la copia principal, H5 la vuelta que no entra.
  [S, ': Date.now() - visto.mtimeMs > 30_000;', ': true;', 'los casos de subir.mjs no pasan'],
  [S, '  if (!mismo) { try { linkSync(aparte, ruta); }', '  if (false) { try { linkSync(aparte, ruta); }', 'los casos de subir.mjs no pasan'],
  [S, '  try { renameSync(ruta, aparte); } catch { return; /* otro lo quitó */ }\n  let mismo = false;', '  try { rmSync(ruta); } catch { return; /* otro lo quitó */ }\n  let mismo = true;', 'los casos de subir.mjs no pasan'],
  [S, 'if (JSON.parse(readFileSync(ruta, "utf8"))?.huella === huella) rmSync(ruta, { force: true });', 'rmSync(ruta, { force: true });', 'los casos de subir.mjs no pasan'],
  [S, 'spawnSync("git", a, { cwd: RAIZ, encoding: "utf8", timeout: RED_MS })', 'spawnSync("git", a, { cwd: RAIZ, encoding: "utf8" })', 'la instantánea habla con origin con tope'],
  [S, 'const s = gitRed("ls-remote", "origin", `refs/heads/${rama}`)', 'const s = git("ls-remote", "origin", `refs/heads/${rama}`)', 'la instantánea habla con origin con tope'],
  [S, 'try { gitRed("fetch", "-q", "origin", s); }', 'try { git("fetch", "-q", "origin", s); }', 'la instantánea habla con origin con tope'],
  [S, 'const RED_MS = 30_000;', 'const RED_MS = 900_000;', 'la instantánea habla con origin con tope'],
  [S, '  if (entre && entre.main !== entre.pruebas && entre.despliegue?.length) {', '  if (false) {', 'los casos de subir.mjs no pasan'],
  [S, '  return entre && entre.main !== entre.pruebas && entre.despliegue?.length && entre.headEsMain && !cl.includes("despliegue") ? [...cl, "despliegue"] : cl;', '  return cl;', 'los casos de subir.mjs no pasan'],
  [S, '"origin/pruebas", "HEAD"), entre,', '"origin/pruebas", "HEAD"),', 'un despliegue a medias no deja empujar main y pruebas juntos'],
  [S, 'planDeEmpuje({ clases: clasesDelEmpuje(p.c.clases, entre), ', 'planDeEmpuje({ clases: p.c.clases, ', 'un despliegue a medias no deja empujar main y pruebas juntos'],
  [S, ' || /^archivo\\//.test(r);', ';', 'empujeDeInstantanea: solo un commit'],
  [S, '    if (propia && SHA40.test(tip ?? "") && (await io.esAncestro(tip, head)) === true) {', '    if (false) {', 'los casos de subir.mjs no pasan'],
  [S, ', propia: !!local && local === rama, ', ', propia: false, ', 'lanzarCorrida dice a conInstantanea si la rama remota es la de la copia principal'],
  [S, '            e = await vuelta(t2);', '            e = e;', 'los casos de subir.mjs no pasan'],
  [S, '!leerInstantanea(await io.mensaje(t2))))', 'true))', 'los casos de subir.mjs no pasan'],
  [S, '            if (a3 === ab) { io.decir(', '            if (false) { io.decir(', 'los casos de subir.mjs no pasan'],
  [S, '    if (propia && remotaEsAncestro) pasos.push(', '    if (true) pasos.push(', 'los casos de subir.mjs no pasan'],
  // 3 dic (revisión del punto 3) · --plan sin red: ni git ls-remote en su camino.
  [S, 'rama = ramaDeTrabajo({ sinRed: true }).remota;', 'rama = ramaDeTrabajo().remota;', '--plan no usa la red'],
  [S, '  if (sinRed) remotas = git("for-each-ref"', '  if (false) remotas = git("for-each-ref"', '--plan no usa la red'],
  // 24 nov (revisión de bfa43c3) · Lo que el guardián no veía: cada defecto, cazado con su mensaje.
  [S, '    if (!hallada && !cadena) for (const m of motivosCadena.slice(0, 4)) io.decir(`  cadena ${m}`);\n', '', '--subir enseña aparte los motivos de la cadena'],
  [S, '    if (!a.rojas.length) return no("R1 no tiene ninguna prueba roja con nombre");', '', 'cadena: R1 roja solo por la tubería'],
  [S, '  if (!a.rojas.length) return no(`la corrida ${id} no tiene ninguna prueba roja con nombre`);', '', 'repaso: R1 roja solo por la tubería'],
  [S, '  if (pt.ex.corrida === "completa") return no("la entrega toca .github/: la cadena roja + repaso no vale', '  if (false) return no("la entrega toca .github/: la cadena roja + repaso no vale', 'repaso: la entrega toca .github/ (origin/main..HEAD)'],
  [S, '  if (!corridas.some((r) => r?.id === a.id)) return no(', '  if (false) return no(', 'repaso: R1 fuera de las últimas corridas de la rama'],
  [S, '  for (const n of r1.inestables) pon(n, "inestable en R1");\n', '', 'la lista del repaso lleva también las inestables de R1'],
  [S, '    difNombres: (a, b) => git("diff", "--no-renames", "--name-only", "-z", a, b).split("\\0").filter(Boolean),', '    difNombres: (a, b) => git("diff", "--no-renames", "--name-only", "-z", a, b).split("\\0").filter(Boolean).filter((f) => !f.startsWith(".github/")),', 'ioReal pregunta de verdad, entera y sin retoques'],
  [S, ' && r.conclusion === "success" && r.run_attempt === 1) && Number(r.id)', ' && r.conclusion === "success") && Number(r.id)', 'las intermedias: una corrida que se volvió a correr hasta el verde'],
  [S, '    if (run?.run_attempt !== 1) {\n      if (!intento1) return no(', '    if (false) {\n      if (!intento1) return no(', 'cadena: las rojas del PRIMER intento'],
  [S, '      const tras = q.rojas.length ? sinArregloTras(i?.difHead) : "";', '      const tras = "";', 'cadena: un repaso rojo entre R1 y R2 con el mismo árbol que HEAD'],
  [S, '    const tras = q.rojas.length ? sinArregloTras(i.difHead) : "";', '    const tras = "";', 'repaso: un repaso rojo posterior con el mismo árbol que HEAD'],
  [S, '  if (!dif.length || veredicto(dif) === "documentos") return "ya salió roja', '  if (!dif.length) return "ya salió roja', 'cadena: un repaso rojo entre R1 y R2 con el mismo árbol que HEAD (o solo documentos de diferencia)'],
  [S, '  c.difHead = SHA40.test(run?.head_sha ?? "") && (await io.tenerCommit(run.head_sha)) === true ? await io.difNombres(run.head_sha, "HEAD") : null;', '  c.difHead = ["apps/web/x.ts"];', 'cableado: lo que cambió entre una roja intermedia y HEAD sale de git'],
  [S, '    try { const t1 = await io.trabajosIntento(run.id, 1);', '    try { const t1 = await io.trabajos(run.id);', 'cableado: el primer intento de una intermedia que se volvió a correr sale de la API'],
  // 24 nov · La vía rápida de código (decisión AV) y --vigilar: cada defecto, cazado con su mensaje.
  [S, 'export const CODIGO = Object.freeze([/^apps\\/web\\//, ', 'export const CODIGO = Object.freeze([/^scripts\\//, /^apps\\/web\\//, ', 'la lista blanca de código cubre scripts/ci/x.mjs'],
  [S, '  /(^|\\/)(package\\.json|pnpm-lock\\.yaml|pnpm-workspace\\.yaml|\\.npmrc)$/, /(^|\\/)\\.env[^/]*$/,\n', '  /(^|\\/)\\.env[^/]*$/,\n', 'la vía rápida de código deja pasar apps/web/app/x/package.json'],
  [S, '  /(^|\\/)(package\\.json|pnpm-lock\\.yaml|pnpm-workspace\\.yaml|\\.npmrc)$/, /(^|\\/)\\.env[^/]*$/,\n', '  /(^|\\/)(package\\.json|pnpm-lock\\.yaml|pnpm-workspace\\.yaml|\\.npmrc)$/,\n', 'la vía rápida de código deja pasar apps/web/app/x/.env'],
  [S, '  /^apps\\/web\\/public\\/(?!.*\\.(png|jpe?g|webp|avif|woff2)$)/,\n', '', 'la vía rápida de código deja pasar apps/web/public/sw-push.js'],
  [S, '(png|jpe?g|webp|avif|woff2)$)/,\n', '(png|jpe?g|webp|avif|woff2|svg)$)/,\n', 'la vía rápida de código deja pasar apps/web/public/icono.svg'],
  [S, '  /^(apps\\/web|packages\\/ui)\\/[^/]+$/,\n', '', 'la vía rápida de código deja pasar apps/web/tsconfig.json'],
  [S, '  if (p) return `${f} lleva «${p}» en la ruta (dinero, cuenta, permisos o datos personales)`;\n  return "";\n}\nexport const esCodigo', '  return "";\n}\nexport const esCodigo', 'la vía rápida de código deja pasar apps/web/app/(app)/privacidad/Ajustes.tsx'],
  // Revisión de 31e2974 · lib/ fuera salvo LIB_CODIGO, acciones, route, .sql, migraciones, packages/ui/scripts, textos.cjs, enlaces, pruebas nuevas, el archivo entero.
  [S, '\n  new RegExp(`^apps', '\n  /^$/ || new RegExp(`^apps', 'la vía rápida de código deja pasar apps/web/lib/cupones.ts'],
  [S, 'export const LIB_CODIGO = Object.freeze(["apps/web/lib/nombre.ts"]);', 'export const LIB_CODIGO = Object.freeze(["apps/web/lib/nombre.ts", "apps/web/lib/cupones.ts"]);', 'LIB_CODIGO: apps/web/lib/cupones.ts ya no es inofensivo'],
  [S, 'export const LIB_CODIGO = Object.freeze(["apps/web/lib/nombre.ts"]);', 'export const LIB_CODIGO = Object.freeze(["apps/web/lib/nombre.ts", "apps/web/lib/cupones.ts", "apps/web/lib/fecha-local.ts", "apps/web/lib/no-hago.ts"]);', 'LIB_CODIGO es una lista cerrada y corta'],
  [S, '  /(^|\\/)(acciones[^/]*|route)\\.[jt]sx?$/, /\\.sql$/, /(^|\\/)migraciones?\\//,\n', '  /\\.sql$/, /(^|\\/)migraciones?\\//,\n', 'la vía rápida de código deja pasar apps/web/app/x/acciones.ts'],
  [S, '  /(^|\\/)(acciones[^/]*|route)\\.[jt]sx?$/, /\\.sql$/, /(^|\\/)migraciones?\\//,\n', '  /(^|\\/)(acciones[^/]*|route)\\.[jt]sx?$/, /(^|\\/)migraciones?\\//,\n', 'la vía rápida de código deja pasar apps/web/app/x/y.sql'],
  [S, '  /(^|\\/)(acciones[^/]*|route)\\.[jt]sx?$/, /\\.sql$/, /(^|\\/)migraciones?\\//,\n', '  /(^|\\/)(acciones[^/]*|route)\\.[jt]sx?$/, /\\.sql$/,\n', 'la vía rápida de código deja pasar packages/ui/src/migraciones/x.ts'],
  [S, '  /^packages\\/ui\\/scripts\\//,\n', '', 'la vía rápida de código deja pasar packages/ui/scripts/x.mjs'],
  [S, ', /^pruebas\\/alreves\\/textos\\.cjs$/]);', ']);', 'pruebas/alreves/textos.cjs es una herramienta'],
  [S, '  if (!info || typeof info !== "object") return "sin el estado', '  if (!info || typeof info !== "object") return ""; if (0) return "sin el estado', 'la gana una entrega con sin la información de git'],
  [S, '    if (md.some((x) => !MODOS_BIEN.has(String(x)))) return', '    if (false) return', 'la gana una entrega con un enlace simbólico'],
  [S, '    if (/^pruebas\\/(e2e|alreves)\\//.test(f) && est !== "A") return', '    if (false) return', 'la gana una entrega con cambiar una prueba que ya existe'],
  [S, '      for (const [donde, t] of [["el archivo entero", entero], ["los renglones cambiados", juntos]]) {', '      for (const [donde, t] of [["los renglones cambiados", juntos]]) {', 'la gana una entrega con una escritura partida en varios renglones del archivo entero'],
  [S, '    const senales = LIB_CODIGO.includes(f) ? [...SENALES, ...SENALES_LIB] : SENALES;', '    const senales = SENALES;', 'la gana una entrega con fetch en un módulo de LIB_CODIGO'],
  [S, '  [/\\bTRUNCATE\\b|\\btruncate\\s+table\\b|\\bsql\\s*`[^`]*\\btruncate\\b|\\b(merge|MERGE)\\s+(into|INTO)\\b|\\bstripe\\.|\\brefunds\\b/, "truncate, merge into o Stripe (stripe., refunds)"],\n', '', 'la gana una entrega con Stripe en el archivo entero'],
  [S, 'const l = q.find((x) => re.test(x)); if (l !== undefined) return', 'const l = q.find((x) => re.test(x)); if (false) return', 'la gana una entrega con quitar una comprobación'],
  [S, '    if (hunk && f && (l.startsWith("+") || l.startsWith("-"))) {', '    if (hunk && f && l.startsWith("+")) {', 'git diff -U0: los renglones añadidos Y los quitados'],
  [S, '  else if (app && !lista.some((t) => t.carril === "e2e")) motivo =', '  else if (false) motivo =', 'sin ninguna prueba de punta a punta'],
  [S, '  for (const f of codigo) { if (noCodigo) break; if (!SIN_RENGLONES.test(f) && !Array.isArray(renglones?.[f])) noCodigo', '  for (const f of codigo) { if (noCodigo || true) break; if (!SIN_RENGLONES.test(f) && !Array.isArray(renglones?.[f])) noCodigo', 'un archivo de código sin sus renglones → no código'],
  // main en verde, lo más estricto.
  [S, '  if (main?.estado !== "verde") return main?.estado === "rojo"', '  if (false) return main?.estado === "rojo"', 'con main en rojo (o sin saberlo), el código no sube por la vía rápida'],
  [S, '  if (r.conclusion === "failure") return { estado: "rojo"', '  if (r.conclusion === "failure") return { estado: "verde"', 'con main en rojo (o sin saberlo), el código no sube por la vía rápida'],
  [S, '(x.event === "push" || x.event === "schedule") && x.head_branch === "main"', '(x.event === "push" || x.event === "schedule") && x.status === "completed" && x.head_branch === "main"', 'main en verde solo con la corrida más nueva de main'],
  [S, '(x.event === "push" || x.event === "schedule") && x.head_branch === "main"', 'x.event === "push" && x.head_branch === "main"', 'main en verde solo con la corrida más nueva de main'],
  [S, '  if (Number(r.run_attempt) !== 1) return { estado: "duda"', '  if (false) return { estado: "duda"', 'main en verde solo con la corrida más nueva de main'],
  [S, '  if (!vale) return { estado: "duda"', '  if (false) return { estado: "duda"', 'main en verde solo con la corrida más nueva de main'],
  [S, '  } catch (e) { return { estado: "duda", motivo: `no pude preguntar a la API (o a git)', '  } catch (e) { return { estado: "verde", motivo: `no pude preguntar a la API (o a git)', 'leerMain: la API sin responder → duda'],
  [S, 'ci.yml/runs?branch=main&per_page=20`', 'ci.yml/runs?per_page=20`', 'leerMain: pide las corridas de main sin filtrar'],
  [S, 'ci.yml/runs?branch=main&per_page=20`', 'ci.yml/runs?branch=main&status=completed&event=push&per_page=20`', 'leerMain: pide las corridas de main sin filtrar'],
  // El tope.
  [S, '  if (!local.ok) return `${local.motivo}: camino normal`;\n', '', 'código con más pruebas que el tope sale por la vía rápida'],
  [S, 'export const TOPE_LOCAL = Object.freeze({ pruebas: 25, seg: 600,', 'export const TOPE_LOCAL = Object.freeze({ pruebas: 50, seg: 600,', 'el tope de las pruebas de lo tocado: ≤ 25 pruebas y ≤ 10 min'],
  [S, 'Math.round(tope.seg * tope.factor * 1000)', 'Math.round(tope.seg * tope.factor * 4000)', 'el tope: 25 pruebas y 10 min'],
  [S, 'const reloj = setTimeout(() => { pasado = true; ch.kill("SIGINT"); }, topeMs);', 'const reloj = setTimeout(() => { ch.kill("SIGINT"); }, topeMs);', 'correrCorredor: al pasar del tope lo para (SIGINT) y lo dice'],
  [S, '  if (r?.pasado) return di(false,', '  if (false) return di(false,', 'pruebasAqui: el corredor pasó del tope'],
  [S, '  if (c.diseno === true && !sinViaRapida && !c.github', '  if (c.diseno === true && !sinViaRapida && main?.estado !== "rojo" && !c.github', 'main en rojo no frena la vía rápida de diseño'],
  [S, '    if (correr.length < tope.pruebas && total + mas <= tope.seg)', '    if (total + mas <= tope.seg)', 'recortar: nunca más de 25 pruebas aquí'],
  // Las pruebas de lo tocado y su servidor.
  [S, '  if (r.rojas.length) return no(`en rojo aquí:', '  if (false) return no(`en rojo aquí:', 'las pruebas de lo tocado exigen la línea RESULTADOS completa:true y sin rojas'],
  [S, '  if (!r.completa) return no(`no todas corrieron hasta su resultado (completa:false)', '  if (false) return no(`no todas corrieron hasta su resultado (completa:false)', 'las pruebas de lo tocado exigen la línea RESULTADOS completa:true y sin rojas'],
  [S, '  if (proc.cwd !== app) return no(', '  if (false) return no(', 'las pruebas locales corren contra el servidor de DESARROLLO de este árbol'],
  [S, '  if (proc.nodeEnv !== "development") return no(', '  if (false) return no(', 'las pruebas locales corren contra el servidor de DESARROLLO de este árbol'],
  [S, '  if (mala !== undefined) return no(', '  if (false) return no(', 'las pruebas locales corren contra el servidor de DESARROLLO de este árbol'],
  [S, '  if (!cad.some((c) => NEXT_DEV.test(c))) return no(', '  if (false) return no(', 'las pruebas locales corren contra el servidor de DESARROLLO de este árbol'],
  [S, '  if (s.base?.migraciones !== migraciones) return no(', '  if (false) return no(', 'antes de las pruebas locales, /api/salud ok y tantas migraciones como trae HEAD'],
  [S, 'export function servidorEn(url, fsio = FS_REAL) {\n', 'export function servidorEn(url, fsio = FS_REAL) {\n  if (url) return { ok: true, pid: 1, cwd: "/r/t/apps/web", nodeEnv: "development", cadena: ["next dev"] };\n', 'servidorEn: nadie en ese puerto'],
  [S, 'dirs.some((x) => c[1].toUpperCase() === `${x}:${hex}`)', 'c[1].toUpperCase().endsWith(`:${hex}`)', 'servidorEn: nadie en ese puerto, o escucha en otra dirección'],
  [S, '  if (!sv.ok) return sv;\n', '', 'pruebasAqui: el servidor de OTRA copia → FALTA y no corre nada'],
  [S, '  if (!sa.ok) return no(`el servidor de', '  if (false) return no(`el servidor de', 'pruebasAqui: la base del servidor con otras migraciones → FALTA'],
  [S, '  const migraciones = io.migraciones(cabeza);', '  const migraciones = io.migraciones("HEAD");', 'pruebasAqui: el servidor de este árbol, las migraciones de LA CABEZA'],
  [S, '  if (!v.ok) return di(false, `FALTA: pruebas de lo tocado aquí (${nombres.length}) en verde', '  if (false) return di(false, `FALTA: pruebas de lo tocado aquí (${nombres.length}) en verde', 'pruebasAqui: RESULTADOS en rojo → FALTA'],
  [S, 'di = (ok, linea) => { decir({ ok, linea }); return ok; };', 'di = (ok, linea) => { decir({ ok: true, linea }); return ok; };', 'pruebasAqui: el servidor de OTRA copia → FALTA y no corre nada'],
  [S, '  if (!nombres.length || nombres.some((n) => !NOMBRE_PRUEBA.test(String(n ?? "")))) return di(false,', '  if (false) return di(false,', 'pruebasAqui: sin nombres (o un nombre vacío)'],
  // Revisión de 6eb4c17 · El servidor solo con alguna de punta a punta (las al revés no lo usan), en los dos sentidos.
  [S, '  if (e2e.length) {\n    const sl = await servidorListo({ cabeza, io });', '  if (true) {\n    const sl = await servidorListo({ cabeza, io });', 'pruebasAqui: solo al revés → ni servidor ni salud'],
  [S, '  if (e2e.length) {\n    const sl = await servidorListo({ cabeza, io });', '  if (false) {\n    const sl = await servidorListo({ cabeza, io });', 'pruebasAqui: con alguna de punta a punta, el servidor de este árbol y su base se miran'],
  [S, 'const env = { ...process.env, PRUEBAS_URL: url };', 'const env = { ...process.env };', 'correrCorredor: lanza pruebas/correr.mjs con --reintentar y PRUEBAS_URL'],
  [S, '...nombres, "--reintentar"]', '...nombres]', 'correr con --reintentar'],
  // deMain y planear: nunca se juzga con la herramienta de la cabeza.
  [S, '  try { fuente = show("scripts/ci/subir.mjs"); } catch { return no("origin/main no tiene scripts/ci/subir.mjs"); }', '  try { fuente = readFileSync(join(RAIZ, "scripts", "ci", "subir.mjs"), "utf8"); } catch { return null; }', 'deMain: carga la herramienta de origin/main'],
  // 12 dic · deMain copia TODOS los módulos locales que main importa (no una lista fija: reuso.mjs de BF la dejó en null y apagó la vía rápida de diseño).
  [S, '      for (const re of ruta.endsWith(".cjs") ? RE_CJS : RE_MJS) {', '      for (const re of ruta !== "scripts/ci/subir.mjs" ? [] : RE_MJS) {', 'los casos de subir.mjs no pasan'],
  [S, '          cola.push([f, t]);\n', '', 'los casos de subir.mjs no pasan'],
  [S, '/\\bcreateRequire\\(import\\.meta\\.url\\)\\(\\s*', '/(?!)\\s*', 'los casos de subir.mjs no pasan'],
  // 2 ene · El ejemplo de los propios casos (pruebas/lib/l.cjs, en una cadena) contaba como archivo que falta y la vía rápida de diseño quedó apagada en silencio.
  [S, '{ faltan.push(f); continue; }', 'return null;', 'vía rápida de diseño con la herramienta de verdad: un cambio solo de diseño → SÍ'],
  [S, '    return no(`no pude cargar la herramienta de origin/main: ', '    return { clases, dirigida }; no(`no pude cargar la herramienta de origin/main: ', 'deMain: falta scripts/ci/tres.mjs en main → null y lo nombra'],
  [S, '({ show = (f) => git("show", `origin/main:${f}`), porque', '({ show = (f) => readFileSync(join(RAIZ, f), "utf8"), porque', 'deMain lee de origin/main (git show), nunca del árbol de la cabeza'],
  [S, '    deMain: (porque) => deMain({ porque }),', '    deMain: () => null,', 'ioPlan carga la herramienta de origin/main con deMain'],
  [S, '  if (p.sinMain) io.decir(avisoSinMain(p.sinMain));\n', '', 'decidirSubida: sin la herramienta de origin/main lo dice en su propia línea'],
  [S, '} catch (e) { c2 = null; sinMain = `la herramienta de origin/main falló', '} catch (e) { c2 = c0; sinMain = `la herramienta de origin/main falló', 'planear: la herramienta de origin/main falla → no «codigo»'],
  [S, '  const c = combinar(c0, c2, sinMain);', '  const c = combinar(c0, c2 ?? c0, sinMain);', 'planear: sin la herramienta de origin/main → no «codigo»'],
  [S, '} catch (e) { m = null; sinMain = `no pude cargar', '} catch (e) { m = { clases, dirigida }; sinMain = `no pude cargar', 'planear: deMain lanza → no «codigo»'],
  [S, '  else if (c2.codigo === undefined) noCodigo =', '  else if (false) noCodigo =', 'la herramienta de origin/main sin «codigo» → no hay vía rápida de código'],
  // decidirSubida: lo que no corre es FALTA, y nada se empuja con una FALTA.
  [S, '      if (falta) linea({ ok: false, linea: "NO CORRIÓ: las pruebas', '      if (true) linea({ ok: false, linea: "NO CORRIÓ: las pruebas', 'decidirSubida: código con todo en verde'],
  [S, 'linea({ ok: false, linea: "NO CORRIÓ: las pruebas de lo tocado (antes falta lo de arriba)" });', 'io.decir("NO CORRIÓ: las pruebas de lo tocado (antes falta lo de arriba)");', 'decidirSubida: una comprobación local roja'],
  [S, '  return { falta, empujar: !(falta || ensayo),', '  return { falta, empujar: !ensayo,', 'decidirSubida: una comprobación local roja'],
  [S, '  if (!d.empujar) {', '  if (ensayo) {', 'mira main antes de decidir y corre las pruebas de lo tocado aquí'],
  [S, '        if (!io.limpio()) linea({ ok: false, linea: "FALTA: las pruebas de lo tocado dejaron el árbol cambiado" });\n', '', 'decidirSubida: las pruebas dejan el árbol cambiado'],
  [S, '    if (!io.limpio()) linea({ ok: false, linea: "FALTA: las comprobaciones dejaron el árbol cambiado" });\n', '', 'decidirSubida: las comprobaciones dejan el árbol cambiado'],
  [S, '        const bien = await pruebasAqui({ pruebas: p.d.pruebas, cabeza: p.head, archivos: p.archivos, decir: linea, io: io.pruebas });', '        const bien = true;', 'mira main antes de decidir y corre las pruebas de lo tocado aquí'],
  [S, '    planear: (o) => planear({ base: "origin/main", cabeza: "HEAD", mas: [], sinViaRapida: o.sinViaRapida, main: o.main }),', '    planear: (o) => planear({ base: "origin/main", cabeza: "HEAD", mas: [], sinViaRapida: o.sinViaRapida, main: { estado: "verde" } }),', 'mira main antes de decidir y corre las pruebas de lo tocado aquí'],
  [S, '    locales: (ls) => correrLocales(ls),\n    limpio: () => !git("status", "--porcelain").trim(),', '    locales: (ls) => correrLocales(ls),\n    limpio: () => true,', 'mira main antes de decidir y corre las pruebas de lo tocado aquí'],
  [S, '    pruebas: ioPruebas(),\n    limpio: () => !git("status", "--porcelain").trim(),', '    pruebas: ioPruebas(),\n    limpio: () => true,', 'antes de lanzar, las de punta a punta solo con el servidor de desarrollo de este árbol'],
  [S, '    salud: (url) => saludDe(url),', '    salud: async () => ({ ok: true, base: { ok: true, migraciones: 1 } }),', 'las pruebas de lo tocado: el servidor de este árbol y su base al día'],
  // --dirigida y --repaso.
  [S, 'return conLocalYCI({ repo, rama, head, o, local: (ci) => antesDeLanzar({ archivos: p.archivos, base: "origin/main", head, sinLocal, ci }) });', 'return lanzarYEsperar({ repo, rama, head, o });', '--dirigida corre aquí las pruebas de lo tocado a la vez que el CI'],
  [S, 'return conLocalYCI({ repo, rama, head, o, local: (ci) => antesDeLanzar({ archivos: r.difAHead, base: A, head, primero: a.rojas, sinLocal, ci }) });', 'return lanzarYEsperar({ repo, rama, head, o });', '--repaso corre aquí las pruebas de lo tocado a la vez que el CI'],
  [S, '    if (!(await antesDeLanzar({ archivos: r.difAHead, base: A, head, primero: a.rojas, sinLocal }))) return 1;\n    console.log(`ensayo', '    console.log(`ensayo', '--repaso --ensayo corre las locales sin lanzar nada'],
  [S, 'if (sinLocal) { io.decir("SALTADO: pruebas locales (--sin-local)"); return true; }', 'if (sinLocal) return true;', '--sin-local se dice'],
  [S, '  if (!ok) {\n    const cancelada = ci ?', '  if (false) {\n    const cancelada = ci ?', 'AY: el CI sale a la vez que las pruebas locales'],
  [S, '  if (!ok) {\n    const cancelada = ci ?', '  if (!ok && false) {\n    const cancelada = ci ?', 'antes de lanzar: con el servidor de este árbol y la e2e en rojo → no se lanza nada'],
  [S, 'if (!r.correr.length) { io.decir(`NO HAY: pruebas locales', 'if (!r.correr.length) { io.decir(`CORRIÓ: pruebas locales', 'si no hay ninguna prueba directa se dice «NO HAY»'],
  // Revisión de 6eb4c17 · Sin servidor de este árbol: las de punta a punta se saltan (dicho) y se lanza; las al revés corren igual.
  [S, '      if (!correr.length) return true;', '      if (!correr.length) return false;', 'antes de lanzar: una e2e directa sin el servidor de este árbol'],
  [S, '  if (correr.some((t) => t.carril === "e2e")) {', '  if (false) {', 'antes de lanzar: una e2e directa sin el servidor de este árbol'],
  [S, '      correr = correr.filter((t) => t.carril !== "e2e");', '      correr = [];', 'antes de lanzar: sin servidor, la e2e se salta (dicho) y la al revés corre igual'],
  [S, '    const sl = await servidorListo({ cabeza: head, io: io.pruebas });\n    if (!sl.ok) {', '    const sl = await servidorListo({ cabeza: head, io: io.pruebas });\n    if (false) {', 'antes de lanzar: una e2e directa sin el servidor de este árbol'],
  // 28 nov (decisión AY) · El CI sale a la vez que las pruebas locales y una roja aquí lo cancela; la base local contesta o se levanta antes de correr.
  [S, '  if (ci) ci.lanzar();\n', '', 'AY: el CI sale a la vez que las pruebas locales'],
  [S, '    const cancelada = ci ? await ci.cancelar("una prueba local en rojo, o sin poder correrlas") : null;\n', '    const cancelada = null;\n', 'AY: el CI sale a la vez que las pruebas locales'],
  [S, '    const cancelada = ci ? await ci.cancelar("una prueba local en rojo, o sin poder correrlas") : null;\n', '    const cancelada = null;\n', 'una prueba local en rojo → el CI ya había salido'],
  [S, 'catch (e) { if (ci) await ci.cancelar("las pruebas locales fallaron por un error"); throw e; }', 'catch (e) { throw e; }', 'AY: el CI sale a la vez que las pruebas locales'],
  [S, 'if (!io.limpio()) { if (ci) await ci.cancelar("las pruebas locales dejaron el árbol cambiado"); io.decir(', 'if (!io.limpio()) { io.decir(', 'AY: el CI sale a la vez que las pruebas locales'],
  [S, 'try { ok = await local(ci); } finally { quita(); }', 'try { ok = true; } finally { quita(); }', 'AY: conLocalYCI espera a las pruebas locales'],
  [S, '  if (!ok) return 1;\n  return lanzarYEsperar({ repo, rama, head, o, ci });', '  return lanzarYEsperar({ repo, rama, head, o, ci });', 'AY: conLocalYCI espera a las pruebas locales'],
  [S, 'quita = cancelarSiAbortan(ci);', 'quita = () => {};', 'AY: conLocalYCI espera a las pruebas locales'],
  [S, 'cancelar: (id) => { gh("run", "cancel", String(id), "--repo", repo); },', 'cancelar: (id) => { gh("run", "view", String(id), "--repo", repo); },', 'AY: cancelar la corrida del CI con «gh run cancel'],
  [S, 'FALTA: NO PUDE CANCELAR la corrida ${id} del CI', 'cancelación fallida de ${id}', 'AY: cancelar la corrida del CI con «gh run cancel'],
  [S, 'try { io.cancelar(id); c.cancelada = true;', 'try { c.cancelada = true;', 'AY: una prueba local en rojo → el CI ya había salido'],
  [S, '    try { await c.promesa; } catch (e) {', '    try { await c.promesa; } catch (e) { if (true) return false;', 'AY: el lanzamiento no vio su corrida'],
  [S, '  if (!base?.ok) return di(false, `FALTA: la base local de pruebas no contesta:', '  if (false) return di(false, `FALTA: la base local de pruebas no contesta:', 'AY: antes de correr pruebas aquí la base local contesta'],
  [S, '  const base = await io.base();\n', '  const base = { ok: true };\n', 'AY: antes de correr pruebas aquí la base local contesta'],
  [S, '    base: () => asegurarBase(),\n', '    base: async () => ({ ok: true }),\n', 'AY: antes de correr pruebas aquí la base local contesta'],
  [S, '    const a = await io.arrancarDocker();', '    const a = { ok: true };', 'AY: antes de correr pruebas aquí la base local contesta'],
  [S, '    let r = await io.iniciar(c.nombre);', '    let r = { ok: true };', 'AY: antes de correr pruebas aquí la base local contesta'],
  [S, '    if (c.corriendo) continue;\n', '    if (!c.corriendo) continue;\n', 'asegurarBase: Docker vivo y la base parada'],
  [S, '  if (!db) return no(`el contenedor ${io.dbCont} no existe', '  if (false) return no(`el contenedor ${io.dbCont} no existe', 'asegurarBase: el contenedor de la base no existe'],
  // 5 dic · La pista vuelve a «--sin-datos» (la base quedaba sin tablas en un contenedor nuevo).
  [S, 'la semilla de pruebas: bash pruebas/servir/base.sh)";', 'la semilla de pruebas: bash pruebas/servir/base.sh --sin-datos)";', 'la pista para crear la base local la primera vez es base.sh sin --sin-datos'],
  [S, '  if (!(await io.esperarHasta(contesta, ESPERA_BASE_MS))) return no(', '  if (false) return no(', 'asegurarBase: arrancado pero sin contestar'],
  [S, '  if (await contesta()) return { ok: true, hizo };\n  let vivo', '  let vivo', 'AY: antes de correr pruebas aquí la base local contesta'],
  // La vía rápida de código, APAGADA (AV, 24 nov): encenderla necesita una decisión nueva del fundador.
  [S, 'export const VIA_RAPIDA_CODIGO = false;', 'export const VIA_RAPIDA_CODIGO = true;', 'la vía rápida de código está APAGADA'],
  [S, 'noRapida = viaRapidaCodigo !== true ? APAGADA_CODIGO : sinViaRapida', 'noRapida = sinViaRapida', 'la vía rápida de código está APAGADA'],
  [S, 'local = null, viaRapidaCodigo = VIA_RAPIDA_CODIGO } = {}) {', 'local = null, viaRapidaCodigo = true } = {}) {', 'la vía rápida de código está APAGADA'],
  [S, '  if (deCodigo && viaRapidaCodigo !== true) linea(', '  if (false) linea(', 'decidirSubida: con la vía rápida de código APAGADA'],
  [S, 'sinViaRapida = false, viaRapidaCodigo = VIA_RAPIDA_CODIGO }) {', 'sinViaRapida = false, viaRapidaCodigo = true }) {', 'decidirSubida: con la vía rápida de código APAGADA'],
  [S, '  if (!VIA_RAPIDA_CODIGO) { if (!c.soloDocumentos) console.log(`${APAGADA_CODIGO}', '  if (false) { if (!c.soloDocumentos) console.log(`${APAGADA_CODIGO}', 'la vía rápida de código está APAGADA'],
  // «corrieron aquí» solo en verde; un push rojo + una programada verde del mismo commit no es verde.
  [S, '        verdesAqui = bien === true && falta === antes;', '        verdesAqui = true;', '«las pruebas de lo tocado corrieron aquí» solo si corrieron en verde'],
  [S, '  else if (rapida && deCodigo) io.decir(verdesAqui ? ', '  else if (rapida && deCodigo) io.decir(true ? ', '«las pruebas de lo tocado corrieron aquí» solo si corrieron en verde'],
  [S, '  if (roja) return { estado: "duda"', '  if (false) return { estado: "duda"', 'un push rojo con una programada verde más nueva del MISMO commit'],
  [S, '  for (const f of archivos.filter((x) => /^(apps|packages)\\//.test(x))) {', '  for (const f of archivos) {', 'la parte directa antes de lanzar'],
  // 29 nov · Lo que no cabe en el tope local queda SOLO PARA EL CI, se dice, y no cancela la corrida del CI; la duración local medida se guarda fuera del repo.
  [S, '  decirSoloCI(io.decir, r.soloCI);\n', '', 'lo que no cabe en el tope local queda solo para el CI'],
  [S, 'total + mas <= tope.seg', 'total <= tope.seg', 'lo que no cabe en el tope local queda solo para el CI'],
  [S, '    else soloCI.push(t);', '    else correr.push(t);', 'lo que no cabe en el tope local queda solo para el CI'],
  [S, '`SOLO EN EL CI (no cabe en el tope local: ~${t.s} s): ${t.nombre}`', '`solo CI: ${t.nombre}`', 'lo que no cabe en el tope local queda solo para el CI'],
  [S, '  const rec = recortarLocal(p.d.pruebas, duracionesParaLocal(p.head));', '  const rec = { correr: p.d.pruebas, soloCI: [], seg: 0 };', 'lo que no cabe en el tope local queda solo para el CI'],
  [S, '  const r = recortarLocal(sel, io.duraciones(head), { primero });', '  const r = { correr: sel, soloCI: [], seg: 0 };', 'lo que no cabe en el tope local queda solo para el CI'],
  // arreglo-t7 (CI 47431801342: 9w-7 cambió /repartidor y rep2l, neg9n y merc9n no se corrieron) · Las que ENTRAN a la ruta de una pantalla cambiada
  // son de lo tocado (dirigida y seleccionDirecta), también escrita en plantilla «`${B}/ruta`», y en el recorte van después de las que nombran el archivo.
  [S, '  for (const { ruta, rutas } of quienesEntran(archivos, buscar)) for (const r of rutas) { const t = porArchivo.get(r); if (t && !archivos.includes(t.archivo)) pon(t, `entra a ${ruta}`); }', '', 'los casos de subir.mjs no pasan'],
  [S, '  for (const { ruta, rutas } of quienesEntran(archivos, buscar)) for (const r of rutas) { const t = porArchivo.get(r); if (t) pon(t, `entra a ${ruta}`); }', '', 'los casos de subir.mjs no pasan'],
  [S, `["'", "\`", '"', "}"].flatMap((q) =>`, `["'", "\`", '"'].flatMap((q) =>`, 'los casos de subir.mjs no pasan'],
  [S, ': soloRuta(t) ? 3 : 2);', ': 2);', 'los casos de subir.mjs no pasan'],
  [S, 'const duracionesParaLocal = (cabeza) => ({ ...duracionesEn(cabeza), ...leerDuracionesLocales() });', 'const duracionesParaLocal = (cabeza) => ({ ...duracionesEn(cabeza) });', 'la duración LOCAL medida de cada prueba se guarda'],
  [S, '    anotar: (medidas, cortada) => anotarDuracionesLocales(medidas, { cortada }),\n', '    anotar: () => true,\n', 'la duración LOCAL medida de cada prueba se guarda'],
  [S, 'try { anotadas = io.anotar?.(r?.medidas, r?.cortada ?? null) === true; }', 'try { anotadas = false; }', 'la duración LOCAL medida de cada prueba se guarda'],
  [S, 'const cortada = pasado ? nombres.find((n) => !(n in medidas)) ?? null : null;', 'const cortada = null;', 'la duración LOCAL medida de cada prueba se guarda'],
  [S, 'join(resolve(env.PRUEBAS_SALIDA || join(tmpdir(), "tolatino-pruebas")), ARCHIVO_DURACIONES_LOCALES);', 'join(RAIZ, ARCHIVO_DURACIONES_LOCALES);', 'la duración LOCAL medida de cada prueba se guarda'],
  [S, '  return { ...de("pruebas/reparto-alreves.json"), ...de("pruebas/reparto.json") };', '  return { ...de("pruebas/reparto.json") };', 'la duración LOCAL medida de cada prueba se guarda'],
  // 29 nov · Una migración que redefine una función elige las pruebas que nombran la función y su última definición anterior.
  [S, '      for (const r of hallar(x)) {', '      for (const r of []) {', 'una migración que redefine una función elige las pruebas al revés'],
  [S, '      if (antes) for (const r of hallar(antes))', '      if (false) for (const r of hallar(antes))', 'una migración que redefine una función elige las pruebas al revés'],
  [S, '      for (const a of todas) if (a !== antes) for (const r of hallar(a))', '      for (const a of []) if (a !== antes) for (const r of hallar(a))', 'una migración que redefine una función elige las pruebas al revés'],
  [S, 'todas: (x, f) => defs(x, f) };', 'todas: () => [] };', 'una migración que redefine una función elige las pruebas al revés'],
  [S, '  for (const { prueba, por } of porMigracion({ archivos, catalogo, buscar, migr })) pon(prueba, por);\n  return [...sel.values()];', '  return [...sel.values()];', 'una migración que redefine una función elige las pruebas al revés'],
  [S, '  for (const { prueba, por } of porMigracion({ archivos, catalogo, buscar, migr })) pon(prueba, por);\n  for (const n of mas) {', '  for (const n of mas) {', 'una migración que redefine una función elige las pruebas al revés'],
  [S, 'primero, migr: io.migr?.(head) ?? null });', 'primero });', 'una migración que redefine una función elige las pruebas al revés'],
  // 29 nov · Una medida local caduca (48 h; la cortada, 12 h; el formato viejo, caducado).
  [S, '      if (ahora() - t > (v.cortada === true ? CADUCA_CORTADA_MS : CADUCA_MEDIDA_MS)) continue;', '', 'una medida local caduca'],
  [S, '(v.cortada === true ? CADUCA_CORTADA_MS : CADUCA_MEDIDA_MS)', '(v.cortada === true ? CADUCA_MEDIDA_MS : CADUCA_MEDIDA_MS)', 'una medida local caduca'],
  [S, 'CADUCA_MEDIDA_MS = 48 * 3_600_000', 'CADUCA_MEDIDA_MS = 48 * 3_600_000_000', 'una medida local caduca'],
  [S, ' || !Number.isFinite(t)) continue;', ') continue;', 'una medida local caduca'],
  [S, '{ s: Math.round(v), en, ...(n === cortada ? { cortada: true } : {}) }', '{ s: Math.round(v), en: "2999-01-01T00:00:00Z" }', 'una medida local caduca'],
  // --vigilar.
  [S, '  console.log(ordenVigilar(head));\n  return 0;\n}', '  return 0;\n}', '--subir termina imprimiendo la orden para vigilar la corrida de main'],
  [S, '    else if (flag("--vigilar")) {', '    else if (flag("--vigilar-no")) {', '--vigilar existe'],
  [S, '  if (run.conclusion === "success" && Number(run.run_attempt) === 1) return { ok: true, linea:', '  if (run.conclusion !== "failure") return { ok: true, linea:', '--vigilar: verde solo con success'],
  [S, '  if (run.conclusion === "success" && Number(run.run_attempt) === 1) return { ok: true, linea:', '  if (run.conclusion === "success") return { ok: true, linea:', '--vigilar: dice el intento; verde en el intento 2 no es verde'],
  [S, '  if (!run || run.status !== "completed") return { ok: false, linea: `la corrida de main no terminó', '  if (!run) return { ok: false, linea: `la corrida de main no terminó', '--vigilar: verde solo con success (sale 0); roja, cancelada o sin terminar'],
  [S, ' && r.head_sha === sha && r.repository?.full_name === repo)', ' && r.repository?.full_name === repo)', '--vigilar: la corrida de ci.yml del push a main de ESE commit'],
  [S, '    run = elegirCorridaDeMain(await io.corridasDe(sha), sha, repo);', '    run = [...(await io.corridasDe(sha))].sort((a, b) => b.id - a.id)[0] ?? null;', '--vigilar: la corrida de ESE commit, no la última de main'],
  [S, '      if (r?.status === "completed") fin = r;', '      if (r) fin = r;', '--vigilar: espera a que la corrida TERMINE'],
  [S, '    if (run.conclusion !== "cancelled" || n >= vueltas.reemplazos) break;', '    break;', '--vigilar: una corrida cancelada porque llegó otro push dice «reemplazada por X»'],
  [S, '  if (aviso) io.decir(aviso);\n', '', '--vigilar: avisa si no corrieron los carriles largos'],
  [S, '  const v = await vigilar({ sha: objetivo, repo, io: {', '  const v = await vigilar({ sha: "0".repeat(40), repo, io: {', '--vigilar existe: espera la corrida de main de ese commit'],
  [S, 'const queda = flag("--vigilar") ? "no sé cómo terminó', 'const queda = flag("--vigilar-x") ? "no sé cómo terminó', '--vigilar que falla no dice «no se subió nada»'],
  // El repaso, siempre en partes.
  [S, 'return conLocalYCI({ repo, rama, head, o, local: (ci) => antesDeLanzar({ archivos: r.difAHead,', 'return conLocalYCI({ repo, rama, head, o: o.map((x) => (x.startsWith("partes=") ? "partes=1" : x)), local: (ci) => antesDeLanzar({ archivos: r.difAHead,', 'el repaso va siempre en partes'],
  // Producción no acepta cadenas.
  [CR, 'export const ENTRADAS_ENTERAS = /^entradas: alcance=todo · solo=«» · aprobar=no · medir=no$/;', 'export const ENTRADAS_ENTERAS = /^entradas: alcance=todo · solo=«[^»]*» · aprobar=no · medir=no$/;', 'corridaDeProduccion acepta una corrida con «solo»'],
  [CR, 'const CARRILES = Object.freeze(', 'export const DE_REPASO = "RESULTADOS";\nconst CARRILES = Object.freeze(', 'scripts/ci/corrida.mjs no lee la herramienta de subida'],
  [PR, 'node "$(dirname "$0")/../ci/corrida.mjs" --produccion "$C" ||', 'node "$(dirname "$0")/../ci/subir.mjs" --casos >/dev/null && node "$(dirname "$0")/../ci/corrida.mjs" --produccion "$C" ||', 'promover.sh solo pregunta a corrida.mjs --produccion'],
  // 3 dic · (1) docker start: «mkdir …/moby/<id>: file exists» → se borra ese estado (solo el de ese contenedor) y se reintenta UNA vez; cualquier otro error, como siempre.
  [S, '    if (!r?.ok && huerfano && io.limpiarEstado) {', '    if (false) {', 'borra ese estado y reintenta'],
  [S, '      r = await io.iniciar(c.nombre);\n    }\n    if (!r?.ok) return no(`docker start', '      r = await io.iniciar(c.nombre);\n      if (!r?.ok) r = await io.iniciar(c.nombre);\n    }\n    if (!r?.ok) return no(`docker start', 'no insiste'],
  [S, '): file exists/.exec(String(texto ?? ""));', ')/.exec(String(texto ?? ""));', 'idDeEstadoHuerfano: solo el error exacto'],
  [S, '        if (suyo !== id) return { ok: false,', '        if (false) return { ok: false,', 'solo borra el estado del contenedor cuyo id'],
  [S, 'rmSync(`${DIR_EJECUCION}/${id}`, { recursive: true, force: true });', 'rmSync(DIR_EJECUCION, { recursive: true, force: true });', 'borra solo <directorio de ejecución'],
  [S, '        if (!/^[0-9a-f]{64}$/.test(id)) return { ok: false, motivo: "id no válido" };\n', '', 'el id que borra es de 64 hex'],
  [S, 'salida: t.replace(', 'salida_: t.replace(', 'ioBase.iniciar devuelve la salida completa de docker start'],
  // 3 dic · (2) árbol sucio: para, lista los archivos, avisa de los restos de un al revés cortado y no restaura solo.
  [S, '  { const m = mensajeArbolSucio(estadoSucio()); if (m) { console.log(m); return 1; } }', '  { const m = mensajeArbolSucio(estadoSucio()); if (m) { console.log(m); } }', '--dirigida, --repaso y --local paran con el árbol sucio'],
  [S, 'sucios: estadoSucio(), ', '', '--subir pasa a comprobarBase los archivos sucios'],
  [S, 'Pueden ser restos de una prueba al revés cortada', 'Es trabajo sin guardar', 'dice cuántos y CUÁLES archivos'],
  [S, '  if (!l.length) return null;\n  const lista', '  const lista', 'árbol sucio: limpio → sin mensaje'],
  [S, 'l.slice(0, 15).map((x) =>', 'l.slice(0, 16).map((x) =>', 'lista 15 y dice cuántos más'],
  [S, '(git checkout -- <archivo>)', '(git checkout -- <archivo>; git clean -fd)', 'mensajeArbolSucio no restaura nada'],
  // 3 dic · (3) teléfonos de prueba pasados del 90 %: la base se recrea sola antes de la parte local; y si no puede, nada corre.
  [S, '    const tf = await cuidarTelefonos({ io: io.telefonos, necesitaServidor: e2e.length > 0 });\n    if (tf.linea) di(tf.ok, tf.linea);\n    if (!tf.ok) return false;\n', '', 'pruebasAqui mira los teléfonos de prueba'],
  [S, '    if (!tf.ok) return false;\n', '    if (!tf.ok) { /* sigue */ }\n', 'si no puede, no corre nada'],
  [S, '  if (!(ocupados >= total * umbral)) return { ok: true, linea: "" };', '  if (!(ocupados > total * umbral)) return { ok: true, linea: "" };', 'cuidarTelefonos recrea la base solo al pasar del umbral'],
  [S, 'total: TB.TOTAL, umbral: TB.UMBRAL }', 'total: TB.TOTAL, umbral: 0.99 }', 'ioPruebas.telefonos cuenta con contarOcupados'],
  // 3 dic · (4) una columna de nota nueva arrastra nota9u2 y alreves9u2; y toda nota de una tabla que sale en el archivo está en «notas» del mapa de datos.
  [S, '    if (nuevas.length) for (const a of PRUEBAS_DE_NOTA)', '    if (false) for (const a of PRUEBAS_DE_NOTA)', 'una columna de nota nueva arrastra nota9u2 y alreves9u2'],
  [S, 'Object.freeze(["pruebas/e2e/nota9u2.cjs", "pruebas/alreves/alreves9u2.cjs"])', 'Object.freeze(["pruebas/e2e/nota9u2.cjs"])', 'arrastra nota9u2 y alreves9u2'],
  [S, '|nota|notas)$/;\n/** Quita', '|nota)$/;\n/** Quita', 'RE_COLUMNA_NOTA es la misma regla'],
  [S, 'add\\s+(column\\s+)?(?:if', 'add\\s+(colum\\s+)?(?:if', 'columnasDeNota: lee add column'],
  [S, 'add\\s+(column\\s+)?(?:if', 'add\\s+(colum\\s+)?(?:if', 'ya no lee lo que debe', 'columnaDeNotaClasificada'],
  [S, '\\\\s*\\\\(`, "gi"))) {\n    let d = 1', '\\\\s*\\\\(x`, "gi"))) {\n    let d = 1', 'ya no lee lo que debe', 'columnaDeNotaClasificada'],
  [MJ, '"claims.note": {', '"claims.noteX": {', 'claims.note es una nota o un motivo de una tabla que sale', 'columnaDeNotaClasificada'],
  [MJ, '"claims.note": {', '"claims.noteX": {', 'claims.noteX no es una columna de nota que cree ninguna migración', 'columnaDeNotaClasificada'],
  [M211, L211, L211 + '\nalter table claims add column if not exists zz_note text;', 'claims.zz_note es una nota o un motivo de una tabla que sale', 'columnaDeNotaClasificada'],
  [M211, L211, L211 + '\ncreate table if not exists items (id int, zz_motivo text);', 'items.zz_motivo es una nota o un motivo de una tabla que sale', 'columnaDeNotaClasificada'],
  [M211, L211, L211 + '\nalter table job_applications add column zz_reason text, add column zz_other int;', 'job_applications.zz_reason es una nota o un motivo de una tabla que sale', 'columnaDeNotaClasificada'],
  // 3 dic (revisión) · Teléfonos: la cuenta y la orden salen del MISMO contenedor (telefono-base.cjs, sin cargar entorno.cjs); la clave nueva llega a los hijos; con un servidor
  //      de la clave vieja se para; y la única recreación de la base pasa por ordenRecrear dentro de ioPruebas.telefonos (AY).
  [S, 'ocupados: TB.contarOcupados(process.env)', 'ocupados: createRequire(import.meta.url)("../../pruebas/lib/telefono-libre.cjs").contarOcupados()', 'subir.mjs no carga entorno.cjs ni telefono-libre.cjs'],
  [S, 'if (u) process.env.DATABASE_URL = u;', 'if (u) void u;', 'tras recrear la base se relee la DATABASE_URL nueva'],
  [S, '  if (necesitaServidor && io.servidorVivo', '  if (false && necesitaServidor && io.servidorVivo', 'reinicia el servidor (la base cambió de clave)'],
  [S, 'necesitaServidor: e2e.length > 0 })', 'necesitaServidor: false })', 'con pruebas de punta a punta y un servidor levantado'],
  [S, '    const huerfano = idDeEstadoHuerfano(', '    const huerfano0 = createRequire(import.meta.url)("../../pruebas/lib/telefono-base.cjs").ordenRecrear(process.env), huerfano = idDeEstadoHuerfano(', 'la única recreación de la base pasa por ordenRecrear'],
  [S, 'no(`el contenedor ${io.dbCont} no existe', 'no(`docker rm -f y el contenedor ${io.dbCont} no existe', 'la única recreación de la base pasa por ordenRecrear'],
  // 3 dic (revisión) · columnasDeNota: add sin COLUMN, rename … to, un «--» dentro de un texto, esquema.tabla.
  [S, 'add\\s+(column\\s+)?(?:if', 'add\\s+(column\\s+)(?:if', '«add C» sin COLUMN'],
  [S, '/\\brename\\s+(?:column\\s+)?', '/\\brenamed\\s+(?:column\\s+)?', 'rename [column] A to C'],
  [S, '    } else if (c === "\'") {', '    } else if (false) {', 'un «--» o «/*» dentro de un texto no es un comentario'],
  [S, '    } else if (c === "$" && DOLAR.test(', '    } else if (false && c === "$" && DOLAR.test(', 'un apóstrofo dentro de $tag$'],
  [S, '${TABLA_SQL}([^;]*)', '${TABLA_SQL.replace("(?:", "(?:zz")}([^;]*)', 'esquema.tabla da la tabla'],
  // 3 dic · el motivo de una excepción del al revés no se corta (el 3 dic «no queda un teléfono…» salió como «no qu…»).
  [A9U, 'return /^✗ excepción/.test(l) ? l : l.slice(0, 200);', 'return l.slice(0, 200);', 'corta a 200 caracteres salvo una línea', 'alrevesDiceLaExcepcion'],
  [A9F, 'motivoDeOtraCosa(r.txt)', '(r.txt.match(/✗ .*/) || [r.txt.slice(-200)])[0].slice(0, 200)', 'corta a mano la línea ✗', 'alrevesDiceLaExcepcion'],
  // 5 dic (decisión BF, «revisión del proceso 2») · (1) las migraciones pendientes a la base local antes de correr pruebas aquí (relation "mandao_contacts" does not
  //      exist: la 0277 sin aplicar); (2) las suites al revés que nombran lo tocado (su ruta entera, o el guardián cambiado de guardianes/run.mjs) entran a la parte
  //      local (alreves9vc, que muta pruebas/lib/puertos.cjs, salió roja en el CI 20 min después); (3) --repaso acepta una parte de «al revés» roja con su RESULTADOS.
  [S, '  try { mg = await io.migrar(); } catch (e) { mg = no(motivoDe(e)); }\n', '  mg = { ok: true, migraciones: [] };\n', 'migracionesAntesDeProbar: pruebasAqui aplica las migraciones pendientes'],
  [S, '    migrar: () => migrarBaseLocal(),\n', '    migrar: async () => ({ ok: true, migraciones: [], semillas: [] }),\n', 'migracionesAntesDeProbar: pruebasAqui aplica las migraciones pendientes'],
  [S, '  if (!di(lm.ok, lm.linea)) return false;', '  di(lm.ok, lm.linea);', 'migracionesAntesDeProbar: pruebasAqui aplica las migraciones pendientes'],
  // 15 dic · secretosAntesDeProbar: la base de la copia principal sin DB_ACCESO_LLAVE (de antes de S-03): alrevesRls y alrevesRolesBase cayeron aquí.
  [S, '  try { ro = await io.roles(); } catch (e) { ro = no(motivoDe(e)); }\n', '  ro = { ok: true, faltaban: [] };\n', 'secretosAntesDeProbar: tras migrar y ANTES de las pruebas'],
  [S, '    roles: () => rolesBaseLocal(),\n', '    roles: async () => ({ ok: true, faltaban: [] }),\n', 'secretosAntesDeProbar: tras migrar y ANTES de las pruebas'],
  [S, '  if (!di(lr.ok, lr.linea)) return false;', '  di(lr.ok, lr.linea);', 'secretosAntesDeProbar: tras migrar y ANTES de las pruebas'],
  [S, '"DB_LECTURA_PASSWORD", "DB_ACCESO_LLAVE", "DATABASE_URL_APP"]);', '"DB_LECTURA_PASSWORD", "DATABASE_URL_APP"]);', 'secretosAntesDeProbar: tras migrar y ANTES de las pruebas'],
  [BS, 'grep -q "^DB_ACCESO_LLAVE=" "$SEC" || echo', 'grep -q "^DB_ACCESO_LLAVE=" "$SEC" || echo; grep -q "^DB_OTRA=" "$SEC" || echo', 'secretosAntesDeProbar: tras migrar y ANTES de las pruebas'],
  [BS, '\n[ "${1:-}" = "--roles" ] && exit 0\n', '\n', 'secretosAntesDeProbar: tras migrar y ANTES de las pruebas'],
  [BS, 'if [ "${1:-}" != "--roles" ]; then\n', 'if true; then\n', 'secretosAntesDeProbar: tras migrar y ANTES de las pruebas'],
  [S, '  const args = [...ORDEN_ROLES], p = correr(args, env);', '  const args = ["pruebas/servir/base.sh"], p = correr(args, env);', 'secretosAntesDeProbar: tras migrar y ANTES de las pruebas'],
  [S, ': "CORRIÓ: la base local tiene sus secretos (secretos.env) y roles" };', ': "CORRIÓ: base lista" };', 'secretosAntesDeProbar: dice «CORRIÓ: a secretos.env'],
  [S, '  return siguen.length ? no(', '  return false ? no(', 'los casos de subir.mjs no pasan'],
  // 5 dic · historiaAntesDeProbar: alreves8a-puente y alreves9vd salieron rojas aquí con un clon superficial.
  [S, '  const hi = await io.historia();\n', '  const hi = { ok: true };\n', 'historiaAntesDeProbar: pruebasAqui baja la historia entera'],
  [S, '        execFileSync("git", ["fetch", "-q", "--unshallow", "origin"]', '        execFileSync("git", ["fetch", "-q", "origin"]', 'historiaAntesDeProbar: pruebasAqui baja la historia entera'],
  [S, 'no corrí ninguna prueba (las que leen commits viejos saldrían rojas por una razón equivocada)`)) return false;', 'no corrí ninguna prueba (las que leen commits viejos saldrían rojas por una razón equivocada)`));', 'los casos de subir.mjs no pasan: ✗ historia: no se puede bajar → FALTA y ninguna prueba corre'],
  [S, 'export const ORDEN_MIGRAR = Object.freeze(["packages/db/migrar.sh", "pruebas/fakecompose.sh", "x"]);', 'export const ORDEN_MIGRAR = Object.freeze(["packages/db/migrar.sh", "infra/produccion/compose.sh", "x"]);', 'el MISMO camino que pruebas/servir/base.sh'],
  [S, 'export const ORDEN_MIGRAR = Object.freeze(["packages/db/migrar.sh", "pruebas/fakecompose.sh", "x"]);', 'export const ORDEN_MIGRAR = Object.freeze(["packages/db/migrar.sh", "--semilla-pruebas", "pruebas/fakecompose.sh", "x"]);', 'la semilla de pruebas se llama desde fuera del sandbox', 'semilla'],
  [S, '  const args = [...ORDEN_MIGRAR], p = correr(args, env)', '  const args = ["packages/db/migrar.sh", "--verificar", "pruebas/fakecompose.sh", "x"], p = correr(args, env)', 'migrarBaseLocal lanza migrar.sh con bash desde la raíz y el entorno de este proceso'],
  [BS, 'bash "$RAIZ/packages/db/migrar.sh" "$RAIZ/pruebas/fakecompose.sh" x\n', 'bash "$RAIZ/packages/db/migrar.sh" "$RAIZ/pruebas/otra.sh" x\n', 'el MISMO camino que pruebas/servir/base.sh'],
  [S, 'spawnSync("bash", args, { cwd: RAIZ, env, encoding', 'spawnSync("bash", args, { cwd: RAIZ, env: { ...env, PRUEBAS_DB_CONT: "tlprueba-db-1" }, encoding', 'migrarBaseLocal lanza migrar.sh con bash desde la raíz y el entorno de este proceso'],
  [S, '`CORRIÓ: la base local tiene todas las migraciones${sem}`', '`CORRIÓ: base local lista${sem}`', 'migracionesAntesDeProbar: dice «CORRIÓ: apliqué N migración(es)'],
  [S, 'const m = Array.isArray(r.migraciones) ? r.migraciones : null,', 'const m = Array.isArray(r.migraciones) ? r.migraciones : [],', 'migracionesAntesDeProbar: dice «CORRIÓ: apliqué N migración(es)'],
  [S, '  for (const { prueba, por } of alRevesQueNombran({ archivos, catalogo, buscar, guardianes })) pon(prueba, por);\n', '', 'alRevesQueNombranLoTocado: la parte local (seleccionDirecta) suma'],
  [S, 'x !== RUTA_GUARDIANES && !DOC.has(x))', '!DOC.has(x))', 'alRevesQueNombranLoTocado: entra la suite al revés que trae la ruta ENTERA'],
  [S, '    for (const r of hallar(f)) { const t = porArchivo.get(r); if (t && t.archivo !== f) out.push({ prueba: t, por: `nombra ${f}` }); }', '    for (const r of hallar(f.split("/").pop())) { const t = porArchivo.get(r); if (t && t.archivo !== f) out.push({ prueba: t, por: `nombra ${f}` }); }', 'alRevesQueNombranLoTocado: entra la suite al revés que trae la ruta ENTERA'],
  [S, 'export const agujasDeGuardian = (g) => (', 'export const agujasDeGuardian = (g) => [g] || (', 'alRevesQueNombranLoTocado: entra la suite al revés que trae la ruta ENTERA'],
  [S, '      const g = await io.guardianes(base, head);\n', '      const g = { nombres: [], fuera: 0 };\n', 'alRevesQueNombranLoTocado: la parte local (seleccionDirecta) suma'],
  [S, 'lineasDelDiff(git("diff", "-U0", "--no-renames", base, head, "--", RUTA_GUARDIANES))', 'lineasDelDiff(git("diff", "-U0", "--no-renames", "origin/main", head, "--", RUTA_GUARDIANES))', 'alRevesQueNombranLoTocado: la parte local (seleccionDirecta) suma'],
  [S, 'local: (ci) => antesDeLanzar({ archivos: r.difAHead, base: A, head,', 'local: (ci) => antesDeLanzar({ archivos: r.difAHead, base: "origin/main", head,', 'alRevesQueNombranLoTocado: la parte local (seleccionDirecta) suma'],
  [S, '      if (actual) { dueno[i] = actual; if (L[i] === "  },") actual = null; continue; }', '      if (actual) { dueno[i] = actual; continue; }', 'BF 2: cada línea cambiada de guardianes/run.mjs'],
  [GR, '  sinNodeModulesEnGit() {', '  async sinNodeModulesEnGit() {', 'cada guardián es «  nombre() {» … «  },»'],
  [S, ' && !verde(j) && !parteAlRevesRoja(j));', ' && !verde(j) && !esParteAlReves(j));', 'repasoTrasAlReves: el repaso acepta una parte de «al revés» ROJA solo con'],
  [S, '      if (!x.r.completa) return no(`«${n}»: RESULTADOS dice completa:false (no todas sus suites', '      if (false) return no(`«${n}»: RESULTADOS dice completa:false (no todas sus suites', 'repasoTrasAlReves: el repaso acepta una parte de «al revés» ROJA solo con'],
  [S, '      if (alreves === null) return no(`«${n}» rojo: sin el catálogo', '      if (false) return no(`«${n}» rojo: sin el catálogo', 'repasoTrasAlReves: el repaso acepta una parte de «al revés» ROJA solo con'],
  [S, ' || parteAlRevesRoja(x))', ')', 'repasoTrasAlReves: el repaso acepta una parte de «al revés» ROJA solo con'],
  [S, '      if (ajenas.length) return no(', '      if (false) return no(', 'BF 3: una roja de «al revés» que no es suite al revés'],
  [S, 'export const TRABAJO_ALREVES = "punta a punta · al revés";', 'export const TRABAJO_ALREVES = "punta a punta · alreves";', 'repasoTrasAlReves: TRABAJO_ALREVES es el nombre de las partes'],
];
const correr = (g = G) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${g}]`)); }
};
for (const [f, a, b, msg, g = G] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const l = soloTextos ? lineas[0] : lineas.find((x) => x.includes(msg));
  caso(!!l, `${g} al revés (${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
