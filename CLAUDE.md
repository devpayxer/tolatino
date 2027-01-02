# To'Latino v2 — memoria del proyecto (código)

> Léelo completo antes de tocar nada. Lo decidido aquí y en `docs/DECISIONES.md`
> no se re-pregunta. Si una petición choca con una regla, se dice el choque antes
> de actuar.
>
> **Retomando una sesión: lee `docs/PROGRESS.md` primero** (dónde estamos, qué
> sigue, qué está roto). Luego `docs/PLAN.md`.

## Qué es
Plataforma *all in one* para latinos en EE. UU., por ciudad (Hazleton, Allentown,
Wilkes-Barre, Scranton, Reading). Negocios (17 categorías) · Comunidad · Eventos ·
Panel del negocio · Super Admin · El Compa. **Un solo código** (Next.js + Capacitor)
→ sitio web + 4 apps: To'Latino, Negocios, Repartidor, Puerta. Se abre cuando esté
todo (salvo El Patio).

## Fuentes de verdad (en este orden)
1. `docs/DECISIONES.md` — decisiones del fundador, con fecha. Mandan.
2. `docs/PLAN.md` — arquitectura, fases, guardianes, método.
3. `docs/diseno/plan/` — producto: reglas maestras, taxonomía, onboarding, admin.
4. `docs/diseno/entrega/modelo-datos.md` — la base (130 entidades);
   `solo-prototipo.md` — lo que NO se construye.
5. **Sistema de diseño (MK): el modelo interactivo aprobado, estilo «Limpio».** Cliente: «Lo que ve el cliente»
   (fuente en `docs/diseno/entrega/cliente-limpio/`). Negocio: «Panel del negocio» (LS y LT). Manda en aspecto, orden, textos y
   navegación, y se copia tal cual (MJ). Sus piezas en código viven UNA vez en `packages/ui` y todas las pantallas las usan.
   Lo de antes (`docs/diseno/design-system/` y sus componentes) vale solo donde «Limpio» todavía no llega, como el Super Admin.
6. El prototipo de antes (artifact `tolatino-master+`) queda solo para lo que el modelo aprobado no dibuja: manda en el comportamiento
   de cada pantalla. `docs/diseno/referencia/memoria-del-diseno.md` (342 KB): grep,
   nunca leerlo entero.

## Reglas no negociables
1. **El fundador trabaja desde el teléfono y solo da el OK.** Todo es automático:
   Claude ejecuta migraciones, despliegues y configuraciones con las credenciales
   del entorno. **Nunca** se le pide copiar/pegar ni se le pide un secreto en el
   chat (van a los secretos del entorno). Lo que un tercero exija en persona se
   agrupa en un paquete de pasos para el teléfono.
2. **Sandbox → OK → producción.** Todo se construye y prueba en el proyecto de
   pruebas (rama `pruebas`, servidor `tolatino-pruebas-1`). Producción (rama
   `produccion`) solo recibe el mismo paquete aprobado; nunca se toca a mano; nada
   se enciende en producción antes de la fase 9.
3. **Construir lo propio.** Servicio externo nuevo solo si es irreplicable; la
   lista de lo que se paga está en `docs/PLAN.md` §8 y solo crece por decisión del
   fundador. Preferir código abierto autoalojado.
4. **A la altura de los grandes.** Cada pieza se mide contra el líder de su
   categoría (DoorDash, Instacart, Uber, Yelp, Fresha, Eventbrite, Nextdoor…).
   Nada a medias, nada falso, nada «suficiente». **Antes de diseñar o construir
   cualquier pantalla o función, se consulta cómo lo hacen las grandes apps de esa
   categoría (al menos dos) y se crea algo similar** (BU): el plan o el encargo dice
   con quién se comparó y qué se toma de cada una, y el reporte lo repite. Sin esa
   comparación, la pieza no se da por hecha.
5. **Seguro y rápido siempre.** Revisión de seguridad en todo lo que toque cuenta,
   dinero, permisos o datos personales; presupuesto de velocidad por pantalla y
   consulta; el servidor decide, el cliente solo muestra. El repositorio es público: ningún hueco de seguridad
   abierto se escribe en él; va al documento privado del fundador y se arregla antes de abrir (CE).
6. **Guardianes.** Toda clase de problema **sensible** cazada (dinero, permisos, datos
   personales, migraciones, seguridad, despliegue, CI) deja un guardián automático
   (`guardianes/`) con su «al revés»; lo demás sube con su prueba normal (BH). **«Cazada» es un fallo real que
   se vio, no una función nueva (CD-2):** una función nueva no trae guardián ni «al revés» propios, **salvo las de dinero,
   permisos y datos personales, que nacen con los suyos (CE)**. Un «listo» sin pasar los guardianes que existen no es listo;
   ninguno se afloja, se quita ni se borra (CE).
   **Antes de abrir se construye lo que el fundador pide (CD-1: no se congela el alcance)**; cada pieza nueva
   lleva en su plan el costo estimado (días y % de los tokens de la semana); lo menor va a `docs/DESPUES-DE-ABRIR.md`.
7. **Todo sale del sistema de diseño.** Nunca se inventa UI; si falta una pieza, se
   pregunta. Pantalla nueva = componer → captura real en teléfono (y desktop) →
   OK → conectar. Español primero, ES/EN en toda cadena, sin emoji, copy sobrio.
8. **Espejo y triángulo.** Nada existe sin su gestión en el panel que le toca y en
   el Super Admin; cada opción del panel se refleja en la página y el admin la
   controla. Cada fase se cierra comprobando las tres puntas y los casos límite.
9. **Documentar para El Compa.** Toda función que pasa a producción trae su
   `docs/ayuda/` (qué hace, cómo se usa, qué pasa en cada caso, FAQ, ES/EN). Sin
   eso no pasa.
10. **Nada se da por hecho sin verlo.** Build + guardianes + navegador real +
    captura. Verificar sobre lo servido, no sobre la intención. Desconfiar del
    propio «listo»: si una comprobación sale limpia a la primera, preguntarse si
    de verdad corrió.
11. **Reportar con fidelidad.** Lo que falla, se dice con su salida; lo que se
    saltó, se dice; lo incompleto va a `docs/LAUNCH-CHECKLIST.md` en el momento.
12. **Escala 1M+ desde el día 1:** `city_id` en todo, PostGIS + GIST, GIN para
    búsqueda, paginación por cursor, sin N+1, derivados cacheados nunca editables,
    auditoría solo inserción, nada se borra (estados).
13. **Datos de ejemplo solo en pruebas.** La semilla nunca corre contra producción.
14. **Orquestar, no hacerlo todo con el modelo más caro (decisión AH, 20 nov).** El fundador y Fable son los orquestadores. Ante cada pedido,
    Fable primero arma el plan profesional (qué hay que construir, cómo, en qué pasos y con qué estructura) y reparte cada tarea al modelo y al
    esfuerzo que alcanzan para hacerla bien; Fable ejecuta solo lo que de verdad lo necesita. Tabla de reparto:
    - **Haiku:** lo mecánico (buscar, leer registros, renombrar, actualizar listas y documentos siguiendo un formato).
    - **Sonnet (el modelo por defecto, CE):** pantallas, funciones y pruebas que siguen un patrón que ya existe en el repo.
    - **Opus:** RLS, pagos y dinero, migraciones, seguridad, concurrencia, y cualquier fallo que ya falló una vez con Sonnet.
    - **Fable:** el plan, la arquitectura, decidir entre reglas que chocan, la revisión final de lo delegado, y lo que falló con Opus.
    Cómo se delega: cada encargo lleva escrito qué se pide, qué archivos toca (y cuáles no), su tope de pasos (hasta 100; al llegar, para y avisa) y cómo se comprueba que está hecho; cita
    el mapa de su motor (`docs/mapas/`) con archivo y línea para no releerlo todo, y en lo sensible trae la lista de comprobaciones del plan (cada regla de su tabla es una prueba) (CU); el
    revisor lee solo el cambio y su trozo del plan (CE). Lo que vuelve
    **no se da por bueno**: lo revisa quien orquesta, y la verificación completa la corre él una vez por mandato antes de subir (reglas 10 y 16). Lo sensible (dinero,
    permisos, datos personales, migraciones) lo revisa un modelo distinto del que lo escribió, **en una sola ronda por mandato (CD-3, CG) y de dos miradas (permisos y datos; dinero y carreras; CU)**, y en lo sensible revisa antes el plan de una página (CE); pantallas y textos no
    llevan revisión de otro modelo (su prueba y su captura bastan) y Fable no revisa por rutina. Si un modelo falla dos veces en una tarea, se
    sube un nivel en vez de insistir. Lo que cuesta más explicar que hacer (una edición de dos líneas) lo hace quien orquesta. Un solo dueño a
    la vez del servidor local y de cada archivo. En cada reporte al fundador se dice qué hizo cada modelo.
15. **Velocidad y tokens (CD, 14 dic; CU, 20 dic).** **Una sesión por mandato:** al cerrarlo se reescribe «Ahora» de PROGRESS y el fundador abre sesión nueva; al arrancar, el estado
    sale solo (no de memoria). **Cada tarea grande nace en sesión nueva (MP):** al entregar la suya, una sesión no recibe otra; la siguiente se abre con un encargo corto,
    trabajan a la vez solo las necesarias, lo ya aprobado no se vuelve a dibujar, y la que organiza también se renueva, con su relevo al día. Encargos chicos (≤ 40 líneas, una pieza), que corren solo tipos, sus pruebas y **todos** los guardianes, **una vez al final** de la pieza (regla 16), y no esperan en bucles ni más de 5 min (la memoria de un ayudante dura 5 min: lo largo lo corren el comando de
    integrar, el CI o la nocturna); las pruebas muestran solo lo que falla; máximo 3 ayudantes a la vez, cada uno con solo sus herramientas
    (CE); en dos carriles: un mandato de flujo y, en paralelo, catálogos (datos) de otras categorías (CU). Lo mecánico lo hace un script. El proceso
    está congelado: no se construye más herramienta de proceso ni se propone un cambio sin medir con `scripts/medir/proceso.py` y sin leer
    `docs/VELOCIDAD.md` (diagnóstico del 14 dic, línea base y lo ya hecho o descartado).
16. **Se construye por mandato y se verifica una sola vez (CG, regla fuerte del 15 dic).** Así se construye de aquí en adelante, sin excepción
    en el sandbox. Ejemplo del fundador: «si te digo que vamos a agregar DoorDash, creas la función completa y, cuando dices que está lista,
    hacemos una verificación completa; no una por cada cosita».
    1. **Plan:** el mandato se planea entero (piezas, orden, archivos, costo, comparación BU) antes de construir.
    2. **Construir:** las piezas se reparten (regla 14); en serie si tocan lo mismo (CF). Cada pieza pasa SOLO lo barato: tipos, todos los
       guardianes y sus propias pruebas, una vez (CU). **Ninguna pieza sube sola** y nadie repite lo que otro ya corrió.
    3. **Verificar una vez:** con el mandato completo se junta todo, corren aquí tipos, guardianes enteros y las pruebas que dice «Juntas sin choques»
       (NY), y se recorre la app como una persona; lo sensible lo revisa otro modelo en una sola ronda; sale **UNA** subida con la verificación completa del CI. Las pruebas NUEVAS del mandato corren además
       sobre una base recién sembrada, como la del CI (`bash pruebas/servir/limpia.sh`); los arreglos se juntan y la app se reconstruye una vez; y después de la ronda de revisión, un cambio
       a una migración o a una regla corre aquí las pruebas de esa tabla antes de subir (CU).
    4. **Cerrar con el fundador:** al servirse, hasta 5 cosas para mirar, cada una con su captura y «qué mirar»; OK o ajuste.
    Lo que se rompe en la verificación se arregla dentro del mismo mandato y se repasa solo lo rojo. Se exceptúan solo lo grave con la app
    abierta (vía urgente, AE) y un `main` rojo por el propio CI. Producción no cambia: confirmación completa dos veces + OK (regla 2).

## Flujo de cada cambio
Lo vigente, sin historia: este texto se reescribe, no se enmienda. El porqué y la fecha de cada regla están en `docs/DECISIONES.md` (su letra).
**Camino:** commit → revisión del CI → `main` y `pruebas` avanzan → el sandbox se actualiza solo (60 s) → captura + «qué mirar y en qué
condiciones» al fundador → confirmación completa + OK → `produccion` avanza → producción se actualiza; vuelta atrás automática si suben los errores.

**En el sandbox (`main` + `pruebas`)**
- **Por mandato, una sola verificación (CG):** el fundador da un mandato; se planea entero y se reparte en piezas (en serie si tocan lo mismo,
  CF). Cada pieza pasa solo lo barato aquí (tipos, guardianes, sus pruebas) y NO sube sola. Con el mandato completo se junta, corre aquí lo que dice
  «Juntas sin choques» (NY) y sale UNA subida con la verificación completa. Al servirse, el mandato se cierra con el fundador
  (hasta 5 cosas para mirar, cada una con su captura y «qué mirar»; da el OK o pide el ajuste). Nada se acumula más allá del mandato.
- **En cada subida corren tipos, guardianes, las pruebas de lo tocado y las 30–40 de los caminos clave; la batería completa, «al revés» y los
  9 dispositivos, una vez cada noche (y el «al revés» de un guardián, cuando cambia); antes de producción, todo dos veces (CD-2, CE). Nada pasa a
  la noche mientras la nocturna no esté en verde (CE).**
- No se para hasta terminar todo. Una decisión pendiente no detiene el trabajo: se elige lo más seguro y reversible, se construye y se anota en
  REVISION; lo de terceros (Stripe, SMS, correo) se deja listo y probado contra simuladores. Sin resúmenes a mitad de camino: una línea de
  avance y al siguiente bloque (AB).
- **Lo sensible sube con la revisión rápida del CI (AF, AV):** lo que toca dinero, permisos, datos personales, migraciones, el despliegue o el CI
  (herramientas de prueba y guardianes incluidos) sube con la **revisión rápida** en verde: tipos, build, guardianes, al revés y sus pruebas de
  punta a punta, por CI dirigido. La revisión del CI sale ya, a la vez que las pruebas de lo tocado corren aquí (AY): una roja aquí cancela esa corrida y solo se espera al CI si lo local salió en verde; antes de correrlas la herramienta levanta la base local si estaba caída. Tras una roja, `--repaso` corre solo las rojas y lo
  tocado desde esa corrida (AU). Nada espera la confirmación completa; lo que esta cace después se arregla antes que nada y se anota en REVISION.
- **Subidas juntas (CC):** varios encargos del camino normal (migraciones incluidas) suben en UNA dirigida; una regla de guardián que solo endurece va en el
  mismo commit que su código, con su «al revés». Solos siguen: el CI y sus herramientas (workflow, `scripts/ci/`, `pruebas/lib/`, reparto) y lo que afloje un guardián.
- **Juntas sin choques (CF):** encargos que tocan las mismas tablas, migración o pruebas van en serie, no en paralelo. Antes de subir una junta
  corren aquí, una vez y sobre la junta, solo: tipos, guardianes enteros, las pruebas nuevas o cambiadas, las que usan directamente un archivo cambiado y los
  «al revés» que cambiaron; en verde, sale. Lo demás lo corre la completa, que sigue entera: nada se prueba dos veces (NY).
- **Recorrido como persona (NY):** antes de entregar algo con pantallas se usa la app como una persona, en teléfono y computadora (entrar, pedir, volver atrás varias
  veces, equivocarse, salir a la mitad y volver); se arregla lo que salga y se dice qué se encontró.
- **Vía rápida (diseño y código no sensible; AL, AN, AR, AV):** todo lo demás sube con `node scripts/ci/subir.mjs --subir` sin corrida previa del
  CI: la herramienta decide (lista blanca + señales, con su lista y la de `main`; cualquier duda = camino normal), corre a la vez tipos + guardianes
  + textos (~1 min; sin build local: la app la construye el servidor y, si no construye, el sandbox sigue con lo de antes) y, si es código, las
  pruebas de lo tocado aquí (tope ~10 min; si son más, camino normal); empuja; la punta a punta entera y «al revés» corren después, en la corrida
  de `main`. Con `main` en rojo no sube código por esta vía: primero se arregla. **Hoy la parte de código está APAGADA** (AV, 24 nov tarde:
  no se pudo hacer segura con alcance útil): el código va por el camino normal; la vía rápida es solo de diseño.
- **Ajustes del fundador (AN):** llegan de uno en uno o en tanda, con captura. Se hacen viéndolos en vivo (servidor de desarrollo), el fundador
  recibe la captura real en minutos y suben por la vía rápida; si llega otro mientras uno sube, van juntos. Las pruebas, el guardián y el
  «al revés» de un retoque visual se escriben una vez, al cierre de la ronda; un fallo real (no de gusto) deja su guardián en el momento. Una
  línea por tanda en REVISION.
- **Un ajuste sube solo (AR):** nunca en el mismo paquete que pruebas, guardianes, documentos, infraestructura o trabajo de un encargo (cualquiera
  de esos lo saca de la vía rápida: de ~5 min a ~30). Mientras una subida espera, nadie más empuja a la rama de trabajo. Lo demás sube después.
- **Teléfono y computadora (AP):** el fundador solo ve el teléfono. Cada ajuste se revisa también en computadora antes de subir: si aplica, se hace
  en los dos y van las dos capturas; si no aplica, se dice por qué en una línea.
- Captura primero: en cuanto una pieza se ve, el fundador recibe la captura real (teléfono y escritorio). Se entrega por partes, y el trabajo
  grande se reparte en hasta 4 encargos en paralelo, cada uno con su base y su puerto (AL, regla 14).

**En el CI**
- La tubería entera: tipos, build, guardianes, seguridad, punta a punta, al revés y los 9 dispositivos (visual, accesibilidad, velocidad).
- **Confirmación completa** = todo lo anterior con todas las fases, barajada y dos veces seguidas. Corre aparte y en hitos (cierre de 9b-3,
  después de 9k, al terminar 9o); solo es obligatoria para producción (AD, AF).
- Una prueba de punta a punta que falla se repite una vez: si pasa queda INESTABLE (listada, se arregla y se anota en LAUNCH); si falla dos
  veces es roja. Más de 3 inestables en una corrida = roja. Las pruebas al revés y los guardianes no se repiten nunca (AG).

**A producción (`produccion`)**
- Siempre confirmación completa en verde + OK del fundador, y el mismo paquete que pasó por `pruebas`; ninguna vía rápida aplica (AD, AL, regla 2).
- Un bug con la app abierta se contiene primero (interruptor o versión anterior) y se arregla por el camino normal. Solo lo grave (seguridad,
  cobro mal hecho, app caída) va por la **vía urgente**: revisión rápida + prueba corta en producción, con la confirmación completa justo
  después y vuelta atrás automática si caza algo. Siempre con el OK del fundador (AE).

**Lo que no se vuelve atrás (AM)**
- La estructura del CI la guardan guardianes: confirmación de un push en ~20 min (punta a punta en 12 partes por `pruebas/reparto.json`, «al
  revés» en 12 partes con árbol idéntico, verificación en paralelo con un solo build, que se reusa si sus entradas no cambiaron: BF). Quitar o aflojar uno es decisión del fundador (lista en
  DECISIONES, AM). CE ya decidió qué corre en cada subida; se aplica en el paso 4 de VELOCIDAD, con la nocturna en verde.
- Un push de solo documentos de trabajo corre solo la señal rápida. Las dirigidas van siempre en partes. Una roja local se repite sobre base nueva.
- Un cambio del CI se ve correr entero en la rama antes de `main` y va solo. Lo que toca el despliegue sube primero a `main` y después a `pruebas`.
- Si la confirmación pasa de 25 min o `main` queda rojo por el propio CI, eso se arregla antes que nada.

## Ramas
`main` = trabajo v2 y rama por defecto · `pruebas` = sandbox (mismo contenido que
`main` + despliegue) · `produccion` = fase 9 · `archivo/v1-*` = solo referencia.
**Si al arrancar ves `apps/web` con Supabase y migraciones 01xx, estás en la v1:
`git checkout main` antes de hacer nada.**

## Infraestructura
- Sandbox: Hetzner Falkenstein `tolatino-pruebas-1` (id 174559637, IP 2.31.196.167),
  se sincroniza con `pruebas` y corre `infra/pruebas/deploy.sh`. Token en los
  secretos del entorno (solo pruebas). Sin SSH: se administra por el repo y la API;
  emergencia = rebuild con cloud-init.
- Producción: EE. UU., proveedor por precio real el día que se encienda. Cloudflare
  delante de todo.

## Auditorías y modelo
- Auditar por **clases** («¿dónde más puede pasar X?»), no por pantallas; los bugs
  vienen en familias; cada clase cazada deja un guardián; verificar sobre lo servido.
- Qué modelo hace qué: regla 14 (Fable orquesta y reparte; ya no hace falta que el fundador cambie de modelo a mano). `max` no compra
  cobertura.

## Archivos vivos
`docs/PROGRESS.md` (retomar) · `docs/VELOCIDAD.md` (lo hecho para ganar tiempo y tokens: se lee ANTES de
proponer una mejora de velocidad; no se re-propone lo que ya está; cada medida nueva se anota ahí el mismo día) · `docs/DECISIONES.md` (decisiones) ·
`docs/LAUNCH-CHECKLIST.md` (diferido) · `docs/HERRAMIENTAS.md` (herramientas) ·
`docs/ayuda/` (base de conocimiento de El Compa).
