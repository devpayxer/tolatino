# Velocidad y tokens — lo que ya se hizo, lo descartado y lo abierto

> **Se lee ANTES de proponer cualquier mejora de tiempo o de tokens** (CLAUDE.md). Lo que está en «Hecho» o en «Descartado»
> no se vuelve a proponer como nuevo: si algo de ahí no está funcionando, se dice así («X ya existe desde BB y no se está
> cumpliendo porque…») y se arregla eso. Cada medida nueva se anota aquí el mismo día, con su letra de DECISIONES.
> El porqué completo de cada una está en `docs/DECISIONES.md`; aquí va una línea.

**Los 25 pasos de una orden nueva, con su veredicto (normal / más de lo normal / no es normal), para que otra IA los revise:** doc
«Cómo construimos una orden nueva» (claude.ai/artifact/46T3RckJR1w4998YZMEEFa, privado del fundador). 11 normales, que no se tocan; 5 de más; 9
no normales, que son los que se corrigen.

## Diagnóstico del 14 dic (medido con `python3 -I scripts/medir/proceso.py --desde 2026-12-05`)

Pregunta del fundador: «algo pequeño dura semanas y los tokens del plan no alcanzan la semana; ¿qué hacemos mal?». Datos del 5 al 14 dic:

1. **La meta se mueve (lo que más pesa).** El 7 dic el triaje dejó **11 BLOQUEA** (6 sin 9w) para abrir Hazleton. Desde entonces el tiempo
   se fue a cosas nuevas: 9w reactivado (BI), la Puerta completa (BK), DoorDash Drive 9dd-0 a 9dd-10 (BN), cargo de servicio (BO), alcohol en
   13 partes (BQ), Uber Direct (BR), cancelar con motivo (BX), tasa de cancelaciones (BZ). LAUNCH abiertos: **252 (19 nov) → 516 (14 dic)**:
   cada bloque deja más pendientes de los que cierra.
2. **La fábrica crece más rápido que el producto.** Cada función se construye con sus pruebas, su guardián, su «al revés», su espejo en panel y
   admin, su ayuda ES/EN, sus notas y su revisión. En un mes `guardianes/run.mjs` pasó de 0,7 MB a 4,8 MB (×6,7), las suites «al revés» de 40 a
   325 (×8) y las e2e de 159 a 399; todo eso corre en cada cambio siguiente: cada cambio es más lento que el anterior.
3. **Los encargos pasan el 84 % de su tiempo en herramientas probando o esperando pruebas** (152 h): e2e 28 %, esperando corridas en segundo
   plano 28 %, guardianes 15 %, «al revés» 13 %; buscar y leer código 12 %, tipos 3 %. En 9 días los encargos corrieron los guardianes 959
   veces, e2e 1.642 y «al revés» 1.024 (corregido la tarde del 14: la primera cuenta, ~2.700 / ~4.800 / ~2.100, sumaba como corridas las
   lecturas y búsquedas dentro de los archivos de prueba).
4. **Cada paso de un encargo es caro.** Arranca con **74k tokens** cargados antes de hacer nada (instrucciones, herramientas, el encargo y 87
   skills de 7 plugins de negocio, marketing, legal… que este proyecto no usa) y cada paso relee **211k** de media. 292 encargos, 29.188 pasos,
   ~6.150 M tokens releídos y 23 M escritos (Opus 66 %, Sonnet 30 %, Fable 4 %). ~117 de los 292 fueron revisiones.
   El bloque del alcohol: 21 encargos, 3.205 pasos, ~705 M tokens releídos, construido en ~11 h (13 dic 15:46 → 14 dic 02:30).
5. **El orquestador pierde el hilo.** Una sola sesión desde el 10 dic, **14 compactaciones en 4 días**, 246k de contexto por paso; la memoria vive
   en archivos que ya nadie puede leer: REVISION 962 KB (1.569 entradas), LAUNCH 1,2 MB, PROGRESS 538 KB. Por eso se re-proponían arreglos.
6. **Se cambió el proceso 18 veces en 5 semanas** (AA, AD, AF, AG, AL, AM, AN, AR, AU, AV, AY, BB, BC, BD, BE, BF, BH, CC) y cada cambio fue más
   herramienta que también hay que probar (`scripts/ci/subir.mjs` ya pesa 535 KB). En la semana del 16-22 nov el 70 % de las líneas nuevas
   fueron pruebas, guardianes y CI.
7. **El CI no es el cuello de botella.** 167 dirigidas del 3 al 14 dic (64 % verdes, mediana 23 min); 15-24 subidas a `main` por día. La
   nocturna salió roja 17 de 21 veces (ya nadie la mira: es ruido). GitHub Pro solo sube el tope de trabajos a la vez (20 → 40) y una corrida
   ya usa 42: no hace las máquinas más rápidas, y el CI es ~25 min de una función que tarda días. Ver «Descartado».

**Línea base para comparar** (repetir la medición una semana después de aplicar el proceso nuevo): 74k al arrancar · 211k por paso · 84 % del
tiempo de herramientas en pruebas · ~40 % de los encargos son revisiones (19 % del consumo) · 14 compactaciones en 4 días · LAUNCH 516
abiertos · **semana 7-13 dic: 4.645 M tokens, consumo equivalente a $1.778 a precio de API** (agentes 91 %, orquestador 9 %).

### Medida del 14 dic, tarde: en qué se va el consumo (cada paso pesado por el precio de su modelo)

Pregunta del fundador: «¿qué ganamos, cuánto tiempo y cuántos tokens por semana?». Medido sobre los mismos 9 días. La escritura en la caché
de un paso se le cobra a la herramienta del paso anterior, que la causó.
- **Leer y buscar código: 40 %** del consumo de los agentes (leer 24 %, buscar 16 %). Solo leer `guardianes/run.mjs` (4,8 MB) es el **7,3 %**.
- **Esperar pruebas: 15 %** (bucles 12 %, mirar resultados 3 %). La caché de un encargo dura **5 min** y la del orquestador 1 h. Si un encargo
  espera más de 5 min, el paso siguiente vuelve a escribir todo su contexto en la caché. Esas reescrituras son el **21 %** de todo el consumo,
  y 15 puntos de ese 21 % vienen justo después de esperar o correr pruebas.
- **Correr pruebas: 17 %**. «Al revés» 7,2 %, e2e 5,9 %, guardianes 2,8 %, tipos 1,2 %. Del 61 % al 81 % de esas corridas fueron la tercera
  vez o más dentro del mismo encargo.
- **Escribir guardianes y «al revés»: 0,4 %.** Lo caro no es tenerlos: es el archivo gigante donde viven y correrlos una y otra vez.
- **Revisiones: 19 %** del consumo. Antes conté 40 %, pero ese número era de encargos, no de consumo. 95 de las 117 revisiones eran de cosas
  sensibles, y esas siguen. Fable fue el 12 % del consumo de los agentes.
- **Encargos grandes:** 78 de 292 tienen más de 150 pasos y gastan el **67 %**. El 66 % del consumo pasa con más de 200k de contexto.
- Por tipo de token: relectura de caché 43 %, escritura de caché 40 %, lo que escriben los modelos 18 %.
- **El CI no se acorta** al sacar «al revés» de la dirigida: tarda 25,7 min con esos 12 trabajos y sin ellos (15 dirigidas verdes). Lo que se
  gana está en los encargos.
- Bloque del alcohol: 21 encargos, 3.205 pasos, $319 equivalentes.

**Ahorro estimado de la lista final** (se comprueba con la medición semanal):
- Agentes: entre −32 % y −47 %.
  - Esperas: −9 a −12.
  - Corridas repetidas: −4 a −6.
  - «Al revés» de cada subida a la noche: −4 a −5.
  - Guardianes en fragmentos, sin leer `run.mjs`: −5 a −6.
  - Encargos chicos: −5 a −10.
  - Revisión única y solo de lo sensible: −3 a −6.
  - Plugins: hasta −2.
- Orquestador: entre −30 % y −50 %.
- En total, **del 30 % al 45 % menos consumo por el mismo trabajo**: el mismo plan rinde entre 1,4 y 1,8 veces.
- Cada encargo, en alrededor de la mitad del tiempo, porque hoy el 84 % de su tiempo es probar o esperar.

Herramienta de esta medida: `estimar.py`, `causal.py`, `detalle.py` y `ci.py`, en el scratchpad de la sesión. Si la medición semanal la
necesita, pasa a `scripts/medir/`.

## Diagnóstico del 20 dic: los dos días de Servicios de Auto (medido con `proceso.py --desde 2026-12-18` y las corridas del CI)

Pregunta del fundador (decisión CT): «lo que busco es hacerlo todo, pero mirar si podemos mejorar el proceso: qué estamos haciendo mal o repetitivo».
Del 18 dic 23:00 al 20 dic 03:00 se hicieron los mandatos A, B, C-1 y C-2a de Auto, tres piezas de seguridad y el arreglo de la nocturna.

1. **Quien orquesta trabajó en UNA sesión de dos días: 28 compactaciones y 538k de contexto medio por paso** (la regla dice una sesión por bloque).
   Cada paso sale lento y caro, y la memoria se pierde: dos veces se saltó un paso que ya se sabía (correr las pruebas nuevas en una base limpia).
2. **La mitad de las corridas dirigidas salió roja: 6 de 13, más 1 cancelada (180 min de CI) y unas 3 h de reloj** entre esperar, leer y repasar.
   Ninguna por un fallo del producto: 3 por pruebas nuevas que dependían de datos de la base local de trabajo (que tiene el contenido de muestra
   que el CI no carga), 1 por un cambio de quien orquesta hecho después de la ronda de revisión, y 2 por pruebas antiguas que fijaban un dato.
3. **Los ayudantes pasan el 40 % de su tiempo leyendo y buscando** (leer 30 %, buscar 10 %; pruebas 35 %): 129 encargos y 4.808 pasos, y cada
   pieza vuelve a descubrir el mismo motor (`lib/solicitudes.ts`, `guardianes/run.mjs`). Opus hizo el 55 % de los pasos.
4. **En el C-2a, solo el 22 % del tiempo fue construir** (1 h 12 de 5 h 20). La revisión y sus arreglos fueron el 35 %; juntar, guardianes y
   documentos el 19 %; y los tres intentos de subida, unas 2 h. La revisión (cinco miradas, cada hallazgo verificado: 10 ayudantes) encontró
   29 fallos reales, 3 altos, pero los altos estaban escritos en la tabla del plan y quien construyó no los cumplió.
5. **Al juntar salieron 11 avisos de guardianes** que cada ayudante habría visto si hubiera corrido todos los guardianes (unos 3 min) en vez de
   una lista elegida a mano; y quien orquesta reconstruyó la app 6 veces por arreglos de uno en uno.
6. **Lo que NO está mal:** el CI (25 min) no es el cuello; los guardianes y su «al revés» cazaron lo que debían (dos guardianes que habían
   perdido fuerza, una migración que apagaba un disparador, un check de más); y el catálogo de una categoría (40 subcategorías, 428 servicios)
   sale en hora y media.

**Cambios aprobados por el fundador el 20 dic (decisión CU: «Si, aplica los cambios»); rigen desde el mandato siguiente al cierre corto de Auto:**
1. **Sesión nueva por mandato.** Al cerrar cada mandato se reescribe «Ahora» de PROGRESS y el fundador abre sesión nueva.
2. **Las pruebas nuevas de un mandato corren sobre una base recién sembrada antes de subir** (`pruebas/servir/base.sh` con sus variables;
   un guion corto lo deja en una orden). Los encargos dicen ya que la semilla no trae servicios con subcategoría.
3. **Cada ayudante corre TODOS los guardianes una vez al final**, no una lista.
4. **Lo sensible llega al que construye como lista de comprobaciones** (la tabla del plan, celda por celda, es la lista de pruebas) y la revisión
   por otro modelo vuelve a ser de una ronda y dos miradas (permisos y datos; dinero y carreras), no cinco.
5. **Después de la ronda de revisión, ningún cambio a una migración o a una regla sin correr aquí las pruebas de esa tabla.**
6. **Un mapa de una página por motor** (solicitudes, citas, pedidos, apartados, lugar) en `docs/mapas/`, que el encargo cita con archivo y
   línea; encargos de hasta 100 pasos; Sonnet por defecto y Opus solo en dinero, permisos, datos personales y migraciones.
7. **Dos carriles a la vez en la misma sesión:** un mandato de flujo y, en paralelo, catálogos (datos) de otras categorías; máximo 3 ayudantes.
8. **Los arreglos de una verificación se juntan y se reconstruye una vez.**
9. **Construir una vez lo común** (decisión CT): la base del catálogo para cualquier categoría y los flujos compartidos, antes de los propios.

**Qué se espera y cómo se mide** (al cerrar cada mandato y con `proceso.py` a la semana): dirigidas rojas del 46 % a menos del 15 %; un mandato
como el C-2a de 5 h 20 a unas 3 h 30; contexto de quien orquesta de 538k a menos de 200k por paso; lectura y búsqueda de los ayudantes del
40 % a menos del 25 %.

## Proceso nuevo (CD, 14 dic)

Rige desde hoy (CLAUDE.md reglas 6, 14 y 15 y «Flujo»; DECISIONES CD). Las cuatro decisiones del fundador están más abajo.

**Rige desde hoy**
- **Una sesión por bloque.** Al cerrar un bloque se reescribe «Ahora» de PROGRESS (≤ 40 líneas) y se abre sesión nueva; nunca una sesión de
  días que se compacta. Al arrancar, el estado (qué está servido, qué falta subir, qué corre) sale solo, sin depender de la memoria.
- **Encargos chicos.** Encargo ≤ 40 líneas, una pieza, ≤ ~100 pasos. Tipos + sus pruebas + guardianes **una vez, al final** (no en cada
  paso). Las pruebas largas en primer plano con su tope, o en segundo plano esperando el aviso: nunca bucles de espera que relean contexto.
- **Lo mecánico lo hace un script, no un modelo:** integrar un encargo, asignar el reparto y enganchar un guardián nuevo.
- **Plugins que no son de este proyecto, apagados** en `.claude/settings.json` (negocio, marketing, legal, diseño, ingeniería, soporte,
  productividad: 87 skills cargadas en cada paso).
- **El proceso se congela.** Fuera de las tareas de abajo no se construyen más herramientas de proceso; un cambio de proceso solo sale de
  una medición con `scripts/medir/proceso.py`, comparada con la línea base.

**Decidido por el fundador el 14 dic (CD)**
1. **CD-1 · No se congela el alcance** de la apertura: se sigue construyendo lo que el fundador pide antes de abrir. Cada pieza nueva lleva en
   su plan el costo estimado (días y % de los tokens de la semana), para que decida con el dato.
2. **CD-2 · Pruebas proporcionales (sí):** guardián + «al revés» solo tras un fallo real en dinero, permisos, secretos o despliegue (una
   función nueva no trae los suyos); en cada subida, tipos, guardianes y las pruebas de lo tocado; «al revés» y la batería completa, de noche y
   cuando cambia un guardián. Nada de lo que existe se quita.
3. **CD-3 · Una sola revisión (sí):** solo dinero, permisos y migraciones, por el otro modelo (Sonnet ↔ Opus), una ronda; pantallas y textos
   con su prueba y su captura; Fable no revisa por rutina.
4. **CD-4 · El fundador revisa cada bloque al terminar** (≤ 5 cosas con captura). El fundador preguntó «¿cómo es mejor, cómo ganamos más
   tiempo y menos tokens?»: por bloque, porque el fallo se arregla mientras el encargo aún tiene el contexto (arreglarlo semanas después es
   otro encargo que relee todo) y porque la lista del final ya tenía 1.569 entradas que nadie puede recorrer. Se puede volver a la lista al
   final cuando el fundador lo diga.

**Decidido por el fundador el 14 dic, noche (CE): la lista final, con la revisión de Fable**

Fable revisó el documento de los 25 pasos, sin leer el repositorio; lo comprobé contra la medida de la tarde. Respuestas del fundador, de a una:
1. **Alcance: «Seguir igual».** Se abre cuando esté todo; CD-1 sigue. No se adoptan ni la puerta de alcance ni la apertura mínima de Fable.
2. **Guardianes: «No borrar ninguno».**
   - En cada subida corren los guardianes de lo tocado, cuando vivan en fragmentos con sus archivos; hasta entonces, todos (~1 min).
   - De noche y antes de producción corren todos.
   - Las funciones de dinero, permisos y datos personales nacen con su guardián y su «al revés»; lo demás lo recibe tras un fallo real.
     Esto ajusta CD-2.
3. **Pruebas: «Sí» a los caminos clave.**
   - En cada subida: tipos, guardianes, las pruebas de lo tocado y las 30–40 de los caminos clave (registro, búsqueda, pedido, pago,
     reembolso, el negocio recibe, el repartidor entrega, escaneo de entrada, el admin aprueba).
   - Una vez cada noche: la batería completa, «al revés» y los 9 dispositivos.
   - Antes de producción, todo dos veces, como siempre.
4. **Primero, la nocturna en verde.** Lo vio Fable: mientras salga roja, mandar algo a la noche es borrarlo.
5. **Los pendientes de seguridad salen del repositorio público.** También lo vio Fable: unos 25 pendientes abiertos de LAUNCH hablan de
   seguridad o permisos.
   - Pasan a un documento privado del fundador, y todos se arreglan antes de abrir.
   - Desde ahora, ningún hueco abierto se escribe en un archivo público.
6. **Lo que se toma de Fable sin chocar con ninguna regla:**
   - Sonnet por defecto. Opus fue el 72 % del consumo de los encargos y, según el título, cerca de la mitad no era trabajo sensible.
   - Arranque liviano: cada ayudante carga solo sus herramientas y un CLAUDE.md corto. La meta se fija después de medir.
   - Cada encargo tiene un tope de pasos: al llegar, para y avisa.
   - Cada encargo trae su lista de archivos.
   - El revisor lee solo el cambio y su trozo del plan.
   - En lo sensible, otro modelo revisa el plan de una página antes de construir.
   - Las pruebas muestran solo lo que falla (≤ 30 líneas).
   - Una espera que termina sola, nunca un bucle.
   - Ningún ayudante espera más de 5 min, porque su memoria dura 5 min.
   - Máximo 3 ayudantes a la vez.
   - ESTADO.md de ≤ 100 líneas.
   - Medición automática al cerrar cada bloque.
7. **Lo que no se hace ahora, con su dato:**
   - Cambiar `subir.mjs` por lo estándar de GitHub. Subir es menos del 1 % del consumo; la herramienta queda congelada y se revisa después de
     partir las pruebas.
   - Una base inicial en lugar de las 356 migraciones. Antes hay que medir cuánto tarda crear una base de prueba.
   - Borrar pruebas inestables. Sigue la regla: se arreglan, y quitar una es decisión del fundador.
   - Se descarta la selección de pruebas por pantalla (7b59dce5): en el caso medido no sumó ninguna prueba.
- Ahorro estimado: 40–60 % menos consumo por el mismo trabajo, sumando la medida de la tarde, Sonnet por defecto y el arranque liviano. Se
  comprueba con la medición de cada bloque.

**Tareas en orden (CE; el estado se marca aquí)**
- [x] Plugins ajenos apagados en `.claude/settings.json` (14 dic). Falta comprobar en la sesión siguiente que ya no salen y medir el arranque,
  que hoy es de 74k.
- [x] 1. **Nocturna en verde.** Integrar las pruebas firmes (9ce3dbfc: 24 e2e y su guardián) y arreglar las rojas que queden. Lo hace Sonnet;
  si falla dos veces, Opus. _Hecho (14 dic): las pruebas firmes subieron con la tanda de las 06:44 (c9531577) y la nocturna de las 09:10 salió
  entera en verde sobre ese commit (corrida 49251360855: 66 trabajos, al revés en 12 partes, los 9 dispositivos; solo se saltó la confirmación,
  que es a mano)._
- [x] 1b. **Seguridad fuera de lo público.** Los pendientes de seguridad abiertos pasan al documento privado; antes se mira qué guardianes leen
  LAUNCH. Lo hace Opus. _Hecho (14 dic, noche, Opus): de las 516 tareas abiertas de LAUNCH, 161 nombraban algo de seguridad y 20 explicaban un
  hueco abierto; su detalle está en el documento privado del fundador («Seguridad: pendientes privados») y en LAUNCH quedan como «Seguridad · S-01»
  a «S-20» con su bloque (la puerta de apertura y el paso «Comprobar» de las ciudades los siguen viendo pendientes; ninguna nombraba una ciudad).
  Los guardianes que leen LAUNCH (launchConDestino, tuberiaAccesibilidad, el presupuesto de velocidad) no dependían de esas líneas. Guardián nuevo
  huecosEnPrivado (al revés 10/10): ninguna tarea abierta de LAUNCH ni de DESPUES usa el vocabulario de un ataque. El texto de antes sigue en el
  historial de git (no se reescribe). Por CE se arreglan antes de abrir, también los ocho que el triaje del 7 dic había dejado para después
  (S-10 y S-12 a S-18)._
- [ ] 2. **Arranque y memoria.** _14 dic, mañana (Opus; Sonnet escribió estado.mjs): medido hoy, arranque de un encargo 74k (igual: los plugins
  apagados no se notan en una sesión reanudada) y paso del orquestador 255k de media con 17 compactaciones en el día; lo que más pesa es la
  sesión larga, no el arranque. Hecho: el ESTADO sale solo (scripts/estado.mjs, 3 s), lo cerrado de LAUNCH (920 tareas) y la historia de
  PROGRESS van a docs/archivo/ (LAUNCH 6462 → 2362 líneas, PROGRESS 3609 → 116), y .claude/agents trae obrero (Sonnet) y buscador (Haiku)
  con solo archivos y terminal. Falta: medir el arranque en una sesión nueva (plugins y agentes) y la medición sola al cerrar cada bloque,
  que va con el comando de integrar (paso 3). REVISION se ordena en el paso 5._
  - Medir el arranque y bajarlo.
  - ESTADO.md (≤ 100 líneas) sale solo al arrancar: qué está servido, qué falta subir, qué corre en el CI y qué worktrees siguen vivos.
  - Lo cerrado de REVISION, LAUNCH y PROGRESS pasa a `docs/archivo/`. Nada se borra.
  - La medición se hace sola al cerrar cada bloque.
- [x] 3. **Integrar con un comando.** _Servido en main el 14 dic a las 12:45 UTC (ab68b53a): `scripts/ci/integrar.mjs`, fragmentos que se enganchan solos (`cargarFragmentos`), `repartir.mjs --nuevas` y `correr.mjs --solo-fallos`. El CI cazó un comentario que escondía código a los guardianes: quedó el guardián `comentarioSinBloque`._
  - Un solo comando hace todo: worktree, merge, guardián nuevo, reparto, tipos, y guardianes y pruebas de lo tocado.
  - `run.mjs` engancha solo los `guardianes/fragmentos/*.mjs`, y el reparto asigna solo cada prueba nueva.
  - Las pruebas muestran solo lo que falla, y la espera termina sola.
- [ ] 4. **CI.** Va solo y después del paso 1.
  - En cada subida: lo tocado y los caminos clave.
  - Una vez cada noche: la batería completa, «al revés» y los dispositivos.
  - Se ajustan los guardianes del CI que exigían todo en cada corrida; lo autorizan CD-2 y CE.
  - Lo escribe Opus y lo revisa Sonnet.
- [ ] 5. **Tres listas de pendientes:** «bloquea abrir», «antes de encender X» y «después de abrir», con su cuenta cada semana. De REVISION
  quedan como máximo 20 que de verdad esperan al fundador; el resto va al archivo. Lo hace Haiku con un script.
- [x] 6. **Retomar lo pausado** (PROGRESS, «14 dic · PAUSA»). _14 dic: todo lo pausado ya estaba en main._

## Hecho (vigente)

| Letra | Fecha | Qué | Dónde vive |
|---|---|---|---|
| Z | 5 nov | Modelo por costo de equivocarse; documentos grandes por búsqueda; CLAUDE.md estable (caché); nunca `max` | CLAUDE.md regla 14 |
| AD | 14 nov | La confirmación completa (~3 h) solo en hitos; por bloque, revisión rápida | CLAUDE.md «En el CI» |
| AF | 20 nov | El sandbox no espera la confirmación completa | CLAUDE.md |
| AG | — | Una punta a punta que falla se repite una vez (INESTABLE); al revés y guardianes nunca | CLAUDE.md «En el CI» |
| AL | 22 nov | Vía rápida de diseño, captura primero, entregar por partes, hasta 4 encargos en paralelo | `scripts/ci/subir.mjs --subir` |
| AM | 22 nov | Estructura del CI guardada por guardianes; push de solo documentos = señal rápida | `guardianes/run.mjs` |
| AN | 23 nov | Ajustes de diseño en tandas; pruebas del retoque una vez al cierre de la ronda | CLAUDE.md |
| AR | 24 nov | Comprobaciones a la vez y sin build local en la vía rápida; la imagen no repite tipos; un ajuste sube solo | `subir.mjs`, `tiposAntesDeLaImagen` |
| AU | 24 nov | Tras una roja, `--repaso <corrida>` corre solo rojas + lo tocado (no si cambió `.github/` o `pruebas/lib/`) | `subir.mjs --repaso` |
| AV | 24 nov | Código no sensible por vía rápida — **la parte de código está APAGADA** (no se pudo hacer segura) | CLAUDE.md |
| AY | 28 nov | El CI sale a la vez que las pruebas locales; roja local cancela la corrida; levanta la base si está caída | `subir.mjs` |
| BB-2 | 3 dic | La sesión arranca lista (Docker, base, dependencias, aviso de disco) | `.claude/hooks/session-start.sh` |
| BB-3 | 3 dic | **Varios paquetes revisados y subidos a la vez** (tanda) | `subir.mjs` |
| BB-5 | 3 dic | Se repiten solos los trabajos caídos por red o máquina | CI |
| BB-Pro | 3 dic | GitHub Pro activado: tope ~40 trabajos a la vez (una corrida usa 42) | cuenta |
| BC | 4 dic | Ahorro de tokens: una sola ronda de revisión (lo menor a LAUNCH); sesiones cortas; dejar terminar lo que corre | CLAUDE.md regla 14 |
| BE | 4 dic | Una sola corrida completa por tanda; el push a `main` reusa el verde del mismo árbol (~3 min) | `ci.yml`, guardián del reuso |
| BF | 5 dic | Migraciones locales antes de lo tocado; lo tocado suma al revés que nombran el archivo; repaso de partes; al revés en N partes medidas; build reusado; `main` reusa imágenes | `subir.mjs`, `repartir.mjs`, `ci.yml` |
| CC | 14 dic | Reafirma BB-3/BC para el camino normal (migraciones incluidas); guardián que solo endurece va con su código | CLAUDE.md «Subidas juntas» |
| — | 14 dic | Al revés reequilibrado con tiempos REALES del CI (`repartir.mjs --alreves --duraciones <logs>`), no los locales (salían 10701 s contra 6028 s reales) | `pruebas/reparto-alreves.json` |
| — | 14 dic | Volúmenes viejos de Docker borrados (43 GB); el disco lleno frenaba todo | — |
| CF | 14 dic | Juntas sin choques: piezas que tocan lo mismo van en serie; antes de subir una junta, sus al revés y punta a punta juntos aquí. Línea base del 14 dic: 26 corridas, 12 rojas o canceladas (280 de 628 min de CI, 45 %); de las rojas de la tarde, 4 de 4 fueron choques de la junta. Se mide el 15 dic con `proceso.py --desde 2026-12-15` y las corridas del día | CLAUDE.md «Flujo de cada cambio» |
| CG | 14 dic | Una sola subida con verificación completa por mandato (no por pieza ni por arreglo). Línea base: el 14 dic, 26 corridas completas (~10,5 h de CI) para ~10 piezas; con CG serían 3–4. Se mide por mandato: corridas, minutos de CI y rojas | CLAUDE.md «En el sandbox» |
| CG (medida) | 15 dic | Primer mandato con la regla 16 («seguridad, lo que queda»: 3 piezas + decisión CH): 3 corridas del CI (1 cancelada por la base local sin la llave de S-03, 1 dirigida completa en verde a la primera, 1 de `main` en verde) contra 26 corridas y 12 rojas el 14 dic; una sola revisión de otro modelo. Falta: la herramienta de subida ponga al día los secretos de la base local (mandato siguiente) | CLAUDE.md regla 16 |
| CU | 20 dic | Nueve cambios tras medir los dos días de Auto (línea base: 6 de 13 dirigidas rojas, 28 compactaciones y 538k de contexto de quien orquesta, 40 % del tiempo de los ayudantes en leer y buscar, C-2a en 5 h 20): sesión por mandato, pruebas nuevas en base limpia, todos los guardianes al final de cada pieza, lista de comprobaciones de lo sensible y revisión de dos miradas, nada después de la revisión sin las pruebas de su tabla, mapas por motor, dos carriles, arreglos juntos, lo común una vez | CLAUDE.md reglas 14-16, `pruebas/servir/limpia.sh`, `docs/mapas/` |
| MP | 31 dic | Cada tarea grande nace en sesión nueva, y la que organiza también se renueva. Medido en la que organiza (31 dic): 245,000 tokens de contexto medio por paso, 284,000 al final; recién empezada, 106,000 a 117,000; releer es el 63 % de su gasto. Ahorro estimado, sin medir después: 15 a 25 % de esa sesión |
| BF y CF (no se cumplió) | 31 dic | Correr aquí, antes de lanzar, los «al revés» que leen un archivo tocado ya era regla; en el paquete 21 se corrieron solo los de lo que cambiaba cada pieza y la completa 52964315705 salió con rojas que se habrían visto aquí: la pantalla nueva y la de siempre repiten la línea que el «al revés» rompe. Costo real de cumplirla en un paquete así: 315 de los 624 «al revés» leen alguno de sus 647 archivos (más de hora y media, tres a la vez, estimado). Desde el paquete 22 se corren antes de lanzar. Y si una pantalla nueva convive con la vieja, su guardián exige las dos |
| NY | 2 ene | Aquí, antes de la completa, solo tipos, guardianes, pruebas nuevas o cambiadas, las que usan directamente un archivo cambiado y los «al revés» que cambiaron; cambia la fila de BF y CF. Base, paquete 24: 3 h 40 de juntar a lanzar, 3 h en 152 «al revés» que la completa repite (0 rojas); lo necesario, ~35 min. Se mide en el paquete 25: de juntar a lanzar, y rojas de la completa |

## Descartado o aparcado (no volver a proponer sin dato nuevo)

- **GitHub Pro para acelerar el CI:** no acelera nada en un repo público (los minutos ya son gratis); solo sube el tope de trabajos a la vez. Servidores más grandes piden el plan Team y se pagan por minuto (BF).
- **Servidor de CI propio en Hetzner:** no (BB-4).
- **Vista previa en servidor aparte (~€10/mes) o servidor más rápido (+€8,50/mes):** no aprobados (AR).
- **Cortar la corrida en el primer rojo:** aparcado, choca con el repaso de AU (BB-1).
- **Vía rápida para código:** apagada; no se pudo hacer segura con alcance útil (AV).
- **Partir `guardianes/run.mjs`:** no; se aceleran los guardianes lentos (BB).

## Reglas de operación que ahorran (las rompo si no las miro)

- No lanzar una subida mientras `main` corre una corrida completa: se encolan (42 trabajos > tope 40) y se pierden 7–11 min.
- Pocos mensajes de estado: solo cambios reales.
- Antes de lanzar una dirigida, correr aquí las pruebas que más probablemente caen (AU): dos rojas de hoy (9al-6, 9al-7) se cazaron solo en el CI, ~1 h perdida.
- Si la confirmación pasa de 25 min o `main` queda rojo por el propio CI, se arregla antes que nada (CLAUDE.md).

## Medido el 24 dic (paquete 4)

- **Reparto de «al revés» con los tiempos del 23 dic: no bajó.** Corrida 51481993118: partes de 17 a 31 min, media 24. Antes, corridas completas de
  main y de las ramas: la más larga, 29–31. Con el mismo reparto, lo que suman las suites va de 13 a 26 min según la parte (en 12 partes iguales
  serían ~19): los tiempos guardados no predicen los de esa corrida. Causa sin confirmar; sospecha: máquinas del CI de velocidad distinta. No
  volver a repartir por tiempos esperando ganar minutos sin mirar eso antes.
- **Una caída de Docker Hub costó una dirigida entera** (51472897643): `contexto-imagen.test.sh` baja `node:22-alpine`, el límite de bajadas (429) lo puso
  rojo, y una roja sin nombre de prueba no admite repaso (AU). Pieza del CI por hacer, que sube sola: reintentar la bajada con espera, o usar una
  copia de la imagen que no dependa de ese límite, sin dejar de fallar si de verdad no pudo mirar.
- **Dos dirigidas rojas por la hora**: `cita-plazo-cliente` (19:30–20:00 de Pensilvania) y `ficha-elegir-escritorio` (desde las 20:45). Una prueba
  que pide, reserva o abre platos pone su negocio abierto todo el día (`abiertoTodoElDia`).

## Abierto (pausado el 14 dic)

- Elegir las pruebas locales por pantalla tocada (`scripts/ci/alcance.mjs`) — encargo en curso.
- Guardián de pruebas frágiles (campos por posición, texto ambiguo) — encargo en curso.
- Rojas de la corrida nocturna (roja 7 de 8 noches, 57 min dos veces al día compitiendo por el tope) — encargo en curso.
- **27 dic · El build de la app ya no usa la caché de webpack** (`apps/web/next.config.ts`). La imagen del paquete 14 no salió en el repaso 52123032818: sin caché previa, el proceso
  que compila el servidor llegaba a su tope de 3072 MB. Medido con el código del 14: de ~3090 a 2296–2324 MB de montón (76 % del tope) y de 5,9 a 3,6 GB en total; lo construido es
  igual byte a byte y una construcción limpia tarda lo mismo o menos. **Lo que cuesta:** un cambio de pantalla en el servidor compila todo (~110 s en vez de ~50; ver el Dockerfile).
  Descartado, medido: dejarla solo en disco (2793 MB), quitar el catálogo de textos (−50 MB), quitar las páginas de dibujo (−30 MB), no minificar el servidor (2722 MB).
- **30 dic · Diseño nuevo del cliente, tres secciones a la vez (MG).** La sección 1 hace la base (marco, piezas, interruptor `cliente.limpio` apagado) y los carriles A, B y C
  construyen encima, cada uno con sus páginas; las piezas comunes se avisan entre carriles para no repetirlas. Varias secciones apagadas comparten **una** verificación completa,
  con las pruebas de lo tocado corridas antes aquí. Punto de partida para comparar: el paquete 1 del panel, solo, costó ~8 h de sesión; una completa tarda ~75 min y 9 de las
  últimas 20 dirigidas (26–28 dic) salieron rojas. Falta medir el resultado al cerrar las secciones 1 a 4.
- **31 dic · Pedir el repaso:** es `subir.mjs --repaso <corrida>` sin `--dirigida` (con las dos gana `--dirigida` y sale una completa), y cancelar una completa posterior a la roja cierra la puerta al repaso: toca la completa entera.

## App del cliente: lo medido el 1 ene (paquete 23, cambio de sección y servidor)

Teléfono emulado, 4G de 150 ms por viaje, procesador 4×, build de producción, mediana de 3. **Primera vez** que se toca una sección: 0,74–0,83 s → **0,28–0,37 s**
(con la pantalla quieta se adelantan el código y las hojas de las secciones de la barra, ~140 KB más; ningún dato; nada con ahorro de datos o red lenta). Inicio, sin
cambio (335 KB de código al abrir). **Servidor** (copia local con los negocios de demostración): fiestas 0,29 → 0,11 s, buscar «pizza» 0,43 → 0,19 s, «plomero»
0,30 → 0,09 s, doctores 0,21 → 0,09 s. Dos trampas: una función de base en la lista de columnas se llama una vez **por cada** contador que la usa (se calcula una vez con
un `lateral … offset 0`), y en Buscar el tiempo se iba en código de la app, no en la base (se vio perfilando el servidor).
