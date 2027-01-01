# To'Latino v2 — Dónde estamos / cómo retomar

_Actualizado: 31 dic 2026 (ver «Ahora»). Antes: 23 dic 2026. Antes: 11 dic 2026 (noche). Antes: 6 dic 2026. Antes: 4 dic 2026. Antes: 30 nov 2026 (tarde). Antes: 28 nov 2026 (noche). Antes: 28 nov 2026 (tarde). Antes: 27 nov 2026 (05:00 UTC). Antes: 26 nov 2026 (09:40 UTC). Antes: 24 nov 2026 (tarde). Antes: 21 nov 2026 (media mañana). Antes: 20 nov 2026 (tarde). Antes: 14 nov 2026 (9o hecho en su rama: producción como código y ensayada —el ensayo en máquinas no corrió—; ver «Fase 9 · 9o» al final. Antes: 9g). Plan de la Fase 9: `docs/diseno/plan/fase9-apertura.md`._

## Ahora (léelo primero: ≤60 líneas; lo de abajo de «Ramas» es historia y no hace falta leerla)
- **31 dic · lo vigente está en `docs/diseno/plan/relevo-organizar.md`** (quién lleva qué, paquetes 20 a 22 y lo que espera al fundador). Panel nuevo encendido en el sandbox (paquete 1 de 4); pantallas del cliente nuevas por cerrar en la 21. Lo de abajo es anterior.
- **25 dic · Autos (decisión KT, lista cerrada):** A1 (22915a42b, 753 migraciones) y **A2 (390e25d42, 761 migraciones) SERVIDAS**; los 54 puntos de `docs/diseno/plan/autos-cierre.md` están en el sandbox. **Falta el OK del fundador** con las cinco capturas (REVISION «25 dic · Autos A2»). Lo menor, en LAUNCH («Autos», 24 y 25 dic). No entra nada más en Autos salvo que cobre mal, sea de seguridad o impida completar una cita, un pedido o una solicitud. Con Stripe de verdad se repite el recorrido antes de abrir.
- **25 dic · La lista de negocios con licencia, de 2.1 s a 0.2 s (migración 1379): ENTREGADA a Integración, sin servir.** Va detrás del paquete 7 (sin él se para sola). Commits 61da3cdff, 93327f0b9 y c9c8b4b18, sobre fdbdf02af. Falta en la unión, con la app construida: adm4ig, adm9n3 y pais-estado. Con esto Autos queda cerrada; después, esta sesión junta la pieza «fallos» de Hogar sobre el 7 ya servido.
- **24 dic · Paquete 5b armado (rama `claude/integracion`):** S-36 y «Cerrar sesión», Cursos, Fiestas FI-1a (P1 a P3), Niños Ni-1, Alta (IV, IV-2, VI y VII), Profesionales PR-1, Planes (cupones y S-46), Servicios, Hogar H-3 y Productos P-3. Niños: Ni-2 a Ni-7 y De-1 a De-7 en pausa por JV; falta `licencia_vale` (1234) en `lib/ninos.ts` cuando entre Confianza.
- **23 dic · carril Doctores (rama `claude/carril-doctores`; migración 1070):** DO-1 entregado, **sin servir**; DO-2 en marcha (migraciones 1071 a 1073).
- **23 dic · carril Niños y Deporte (rama `claude/carril-ninos-deporte`; migración 1200):** pieza 1 terminada, **sin servir**: una sola regla para inscribirse en la ficha, la página y el servidor.
- **23 dic · carril Productos (decisión EF):** A-2 servida el 23 dic (73d51a160, dirigida 51439051753 en verde, 0 inestables, 494 migraciones): el panel se entera solo de lo que entra (interruptor panel.en_vivo) y Comida y Bebidas se enciende en el sandbox. Pendiente de mirar: 82 sugerencias por ciudad sin clase de impuesto no se venden hasta que el dueño la elija; ninguno de los 261 platos existentes cambia; el sonido solo se probó en Chromium.
- **23 dic · carril PAÍS (rama `claude/carril-pais`; plan `docs/diseno/plan/todo-el-pais.md`; migraciones 0780-0799; decisión DG):** la hora y el estado de cada cosa salen de su ciudad. Subida **A** construida (función común
  `lib/zona.ts` y 0780, cuenta, avisos, legales, Comunidad, Eventos, El Compa; guardián `todoElPais` con lo que falta en `guardianes/todo-el-pais.json`, que solo baja), **sin servir**: espera turno. Siguen B (Super Admin e informes),
  C (reparto y panel), D (estado) y E (interruptores de DI). Código nuevo de cualquier carril: `fechaEn(…, tz)` y `hoyEn(tz)`; en la base `zona_ciudad()`, `zona_negocio()`, `zona_persona()`.
- **23 dic (léelo primero; Auto y Hogar):** se sigue sin pausa. Las ramas son locales, con respaldo en `claude/keen-mccarthy-tnz3yq` (cada una es un padre del último commit). La porción C está **SERVIDA** (28a9a15d).
  (1) **C-b, impuesto por clase al cobro**: **SERVIDA** (e8032582, 473 migraciones; corrida de `main` 51266268977 en verde). El contador confirma las tasas antes de cobrar de verdad.
  (2) **B, «salidas»** (0583, 0584, 0586): **SERVIDA** (70e320c2, 476 migraciones; dirigida 51279074300 con su repaso 51288890497; corrida de `main` 51296653549 en verde). Recorrida en un taller: faltaba la entrada a «No me atendieron» en El Compa; va en H-1a.
  (3) **H-1a de Hogar** (0587-0589): **SERVIDA** (b7abeb3b, 479 migraciones; dirigida 51314677134) y aprobada en el sandbox (EE). El taller se recorrió entero; Autos **no** se cierra hasta (5).
  (4) **H-1b de Hogar** (rama local `hogar-1b`; plan `docs/diseno/plan/hogar-1b.md`; 0590-0594): urgencias con a quién llamar, negocio que deja de atender, «Pedirlo otra vez», planes con su frecuencia, textos sin estado, y 24 h para que el cliente
  conteste otra hora. Revisada de dos miradas; sube con este turno, detrás de A-1 de Productos (e21112fb).
  (5) **Le sigue el plazo del negocio según su horario** (función `plazo_negocio`, 0596-0599; la segunda parte usa 0720-0749): 22 plazos se cuentan por reloj y vencen con el local cerrado. Primero citas, Ayuda y «Pagaste en total» en una cita cerrada: con eso se cierra
  Autos: **SERVIDOS** (8374bb4de, 512 migraciones). Siguen los fallos de Hogar y Auto en dos subidas (la primera, lo que devuelve dinero y las urgencias que se caen), H-2a, y la segunda subida del plazo: mesas, noche, fiestas, inscripciones, apartados, encargos, viajes y presupuestos. Comida programada y Mercado los lleva Productos con la misma función. Luego H-2.
- **22 dic, tarde (léelo primero al abrir sesión):** **una categoría entera cada vez, de dos en dos (DQ): Comida (carril Productos) y Hogar (esta rama).** Hogar: primero su plan completo, `docs/diseno/plan/hogar-completa.md`;
  **aprobado (DR)**, diez mandatos en serie sin pedir otro OK. Orden de subidas de esta rama: 0570 + 0573 **SERVIDA** (42603485) → «dinero de las citas» A (`docs/diseno/plan/citas-dinero-salidas.md`; 0579, 0581, 0582 y S-26; dirigida 51142181601 con
  su repaso 51150143205) → porción C **SERVIDA** (28a9a15d; dirigida 51170642020 con su repaso 51182192746; Comida, Mercados y Tiendas cargadas y APAGADAS hasta C-b; los alérgenos se le sugieren al dueño y no salen hasta que él los marca) → «salidas» B (0583; en construcción
  en la rama local `salidas`, con «Cambiar hora» ya junta; espera a que «datos» de Productos esté en `main`: usa `VE_LA_CASA` de `lib/lugar-pedido.ts`) → C-b (impuesto por clase, y el 6 % escrito a mano en `Menu.tsx` y `Oficios.tsx`) →
  H-1a … H-8 (con la semana nueva, desde el 23 dic ~20:00 UTC). H-5: el momento del cobro de un plan es un dato. H-6 hereda el refresco y el sonido de Productos. El depósito cuando el cliente no aprueba nada ya está decidido (DS: vuelve lo que sobre) y se construye en H-1a. La subida A está servida (53dcbb3c) y su corrida de `main`, 51158736825, en verde.
- **22 dic · carril Servicios (rama `claude/carril-servicios`; plan `docs/diseno/plan/carril-servicios.md`; migraciones 0600-0629, letras DK a DP):** **S-1** (Belleza cargada
  y APAGADA, con su motor de citas; 0600-0601) **SERVIDA** (36e57fcb; dirigida 51031061820). No pregunta por la salud de nadie: aviso fijo ES/EN. Lo que falta para encenderla, en LAUNCH.
  **S-1b** (íconos por familia, una sola fila, ejemplo de la nota, precio con opciones) **SERVIDA** (2a98e73d; dirigida 51054471452).
  **S-2** (Profesionales, 509 sugeridos y 11 subcategorías con control, 0602; edad por servicio y marcas de Belleza, 0603; decisión DN) **SERVIDA y APAGADA** (6b7c1900, 459 migraciones; dirigida 51123331576, verde a la
  primera). Con ella fue `infra/pruebas/contenido.sql` por partes: Hogar quedó encendida en el sandbox. La próxima hora de la tarjeta sale de la agenda y solo donde alguien del equipo recibe citas (en los datos de ejemplo, 2 oficinas).
  **Cerrada con el OK del fundador** (22 dic: «OK a Profesionales», transmitido por la sesión coordinadora; queda apagada). **Condición para encenderla:** el alta y la reserva completa de cada forma de cobro probadas en pantalla con la categoría encendida, y el enlace de las citas por video. Productos unirá `./partes-vivas` en `citas.ts`, `citas-pro.ts`, `citas-flujo.ts` y `planes.ts`.
  **23 dic · «Belleza completa»** (encargo de la sesión coordinadora; plan `docs/diseno/plan/belleza-completa.md`: 11 mandatos, 9 decisiones que ella lleva al fundador). El fundador aprobó el plan y las 9 (decisión FF). **B-0** terminado en la rama, entregado a Integración, sin servir: alta «A comisión», textos para cualquier oficio, «Mis citas», buscador (0604), negocios de ejemplo con servicios, y el Super Admin ve cómo trabaja el negocio y la edad mínima. **Sigue:** B-2: la regla de quién ve qué cita sale una sola para todas las categorías y la escribe Auto en `lib/citas-panel.ts`; con ella, la pantalla «Mi silla» aquí. B-1, B-4 y B-6 esperan a que Auto suelte `lib/citas*` y `lib/cobro/`; B-3, el refresco del panel (Productos). Belleza sigue APAGADA. Relevo de Profesionales: tabla «Relevo» del plan del carril.
  **S-3** (Doctores): «abogado» en SALUD-38, 40 y 57; la 53 no trae sugeridos; ahí se decide la nota libre y los datos de salud, y `CATS_PROXIMA` suma Salud (23 tarjetas de la semilla con hora fija).
- **22 dic, mañana (léelo primero al abrir sesión):** **contrato de formas de cobro** (0525-0527; `apps/web/lib/cobro/`, receta en `docs/mapas/catalogo-por-subcategoria.md` §8, guardián `formaConMotor`) y **Hogar cargada y APAGADA**, servidas en 1b7128fa con 436 migraciones (0528-0531;
  porción H de `docs/diseno/plan/ca7a.md`; REVISION «22 dic · Hogar cargada»). **Sigue:** OK del fundador para encender Hogar (se enciende en el Super Admin, no con migración); porción P (permisos por estado, Gratis en lo demás, Fiestas e Iglesias) y porción C
  (Comida, Mercados, Tiendas: edad, alérgenos, impuesto por clase en 0570-0579). Los carriles Servicios, Horarios e Inventario siguen la receta §8.
  **Porción P, SERVIDA (5d9dc220, 452 migraciones; 0532-0539):** permisos por estado y control por sugerido o subcategoría (`CONTROL_OK`, guardián `controlEnTodoLector`), «Gratis» en todos los motores con un solo cálculo del total (`lib/total-servicio.ts`), tope del depósito como
  dato por estado (`deposit_rules`), licencias en el panel y el Super Admin, y Fiestas (540) e Iglesias (360) cargadas y APAGADAS. **Sigue:** el control «abogado» para subcategorías enteras (30; antes de cargar otra lista o encender Belleza) y la porción C. Rangos: esta rama 0532-0539 y 0570-0599; Servicios 0600-0629; Horarios 0630-0659 (se abre con la 0535 en main); Inventario 0660-0689.
- **22 dic:** mandato **«Catálogo abierto»** (base para que toda categoría trabaje por subcategoría; migraciones 0519-0524; plan
  `docs/diseno/plan/catalogo-abierto.md`) **servido** (sandbox c842e045, 426 migraciones); solo Auto encendida. Mandato E de Auto servido y cerrado (OK del fundador). Las 16 listas, aprobadas y convertidas por la
  sesión de Catálogo (rama `claude/sweet-hamilton-691dvp`, `docs/diseno/plan/carga/`). **Sigue:** (1) contrato de formas de cobro (tabla por categoría) y nocturna en verde (`qa5-repartidor`); (2) CA-7a y CA-7b; (3) cargar y encender por
  categoría; (4) mandato propio **«Reglas por estado»** (DG): barrido de lo que nombra PA en código y textos, y un guardián que impida añadir más. Incluye los cinco interruptores de DI (bloquean abrir). Carriles: esta
  rama 0519-0539; Productos 0540-0569. Subidas de una en una, avisando a las demás sesiones.
- **22 dic · carril Productos (rama `claude/carril-comercio`, en paralelo con Auto):** flujos propios de Comida, Mercados y Tiendas, P-1 a P-5, sin parar entre mandatos (CX).
  **P-1** (pagar en línea para recoger; corte, punto y nota por línea) servido (81b34062; REVISION «22 dic · Productos P-1»; migraciones 0540-0542). **P-2** (encargos con
  fecha en Comida y Tiendas, para recoger; DB; REVISION «22 dic · Productos P-2»; migraciones 0543-0545, 0549-0551) servido (3126aa97) y cerrado en el sandbox («OK a los encargos»). **P-2b** (entrega de encargos de Comida con el
  equipo propio; DD; REVISION «22 dic · Productos P-2b»; 0552-0554) sube. **En curso P-3** (mayoreo y mercado de agricultores; plan `docs/diseno/plan/productos-p3.md`, 0557-0558), terminada y a la espera de turno. **Comida completa APROBADA (EA):** plan `docs/diseno/plan/comida-completa.md`; P-4 va dentro (C-9 y C-10). Orden: «lo vivo» 1 → error 418 → datos de pedidos → A-1 → A-2 → C-1 (C-2 espera a la porción C).
- **21 dic, noche (léelo primero al abrir sesión):** **mandato E de Auto (cierre de las tres puntas: alta del taller por subcategoría, Super Admin
  por subcategoría, panel y ficha, una prueba por familia, ayuda)** servido (sandbox 5f1736ff, 420 migraciones; REVISION «21 dic · Mandato E de Auto»; migraciones
  0509, 0512-0518; plan `docs/diseno/plan/auto-e.md`; lo que queda en LAUNCH «mandato E»). Con eso Auto queda completo. **En curso (CX):** (3) abrir la base del catálogo a cualquier categoría (`docs/mapas/catalogo-por-subcategoria.md`); (4) catálogo de las 16 categorías (tres a la
  vez, el fundador aprueba cada lista); (5) los cuatro flujos compartidos; (6) los flujos propios de cada categoría.
- **21 dic, tarde (léelo primero al abrir sesión):** **mandato D de Auto (Mis vehículos, historial, progreso del taller, recordatorios) servido**
  (sandbox 375671dc, 412 migraciones), cerrado con el OK del fundador (REVISION «21 dic · Mandato D de Auto»; migraciones 0503-0508; plan `docs/diseno/plan/auto-d.md`). **Sigue sin parar (CX):** mandato E (cierre de las tres puntas de Auto).
- **21 dic (léelo primero al abrir sesión):** **C-2b, segunda parte (llantas por medida, traslado y flotas), servida y cerrada con el OK del fundador** (sandbox 69b78e27, migraciones
  406: 0498-0502; REVISION «21 dic · C-2b, segunda parte»). Lo menor que queda, en LAUNCH «C-2b segunda parte».
  **Sigue (decisión CW):** mandato D de Auto (Mis vehículos, progreso del taller, historial por vehículo, recordatorios) y luego E, en sesión nueva.
- **20 dic (léelo primero al abrir sesión):** servido el mandato **C-2a** de Auto (cotizar a hasta 3 talleres y preguntar por una pieza; sandbox
  02df558c, migraciones 399; OK del fundador). **Decisión CT: se hace TODO y se adelanta mejorando el procedimiento; decisión CU: nueve cambios**
  (CLAUDE.md reglas 14-16 y `docs/VELOCIDAD.md` «Diagnóstico del 20 dic»): una sesión por mandato, pruebas nuevas en la base limpia
  (`bash pruebas/servir/limpia.sh`), todos los guardianes al final de cada pieza, lista de comprobaciones de lo sensible y revisión de dos
  miradas, mapas por motor en `docs/mapas/`, dos carriles, arreglos juntos, lo común una vez.
  **C-2b, primera parte, servida y cerrada el 20 dic con el OK del fundador** (REVISION «C-2b, primera parte»; migraciones 0496 y 0497;
  sandbox con 401 migraciones): cantidad en servicios por llanta, plantillas sin dirección, «Respondidas» de 5 en 5 y «Mis cotizaciones».
  **Mandato «Tarjeta: que funcione y se entienda» (decisión CV), subido el 20 dic** con el pago de «Revisa y envía» rediseñado (REVISION «Tarjeta»);
  queda que el fundador lo pruebe en el sandbox con la 4242 de Stripe (LAUNCH «Tarjeta»). Si el arranque no lo muestra servido, lo primero es
  terminar esa subida. **También del 20 dic:** la zona del negocio se avisa al elegir la dirección (cita a domicilio y pre-estimado; REVISION «La
  zona se avisa al elegir») y la nocturna de anchos corregida. **Después, esta sesión arranca con el mandato (1) de abajo.**
  **Sigue, en este orden:** (1) **C-2b, segunda parte, completa** (llantas por medida con «Preguntar precio», traslado con dos lugares, flotas con
  formulario: el plan revisado y sus 14 cambios están en `auto-c2b.md`; migraciones desde la 0498; antes de construir, comprobar que la base resuelve direcciones fuera de
  PA); (2) **mandato D de Auto, cuenta del usuario** (decisión CW: antes del E; Mis vehículos, progreso del taller, historial por vehículo, recordatorios); (2b) cierre de las tres puntas de Auto (mandato E); (3) abrir la base del catálogo a cualquier categoría (mapa en
  `docs/mapas/catalogo-por-subcategoria.md`); (4) catálogo de las 16 categorías (datos, tres a la vez, el fundador aprueba cada lista); (5) los
  cuatro flujos compartidos; (6) los flujos propios de cada categoría (`docs/diseno/plan/categorias-por-subcategoria.md`). **Pendiente del
  fundador:** confirmar el alcance de CS (solo los Mandaos) y las cuatro
  decisiones de Seguridad · S-24.
- **19 dic:** decisión CR, «cada categoría de negocios por subcategoría», empezando por Autos y Servicios. Plan en
  `docs/diseno/plan/auto-por-subcategoria.md` (5 mandatos: A base y catálogo · B página pública · C flujos que faltan · D cuenta del usuario ·
  E cierre de las tres puntas). Servidos y con OK del fundador: A y B. **C-1 (lo que va con la ubicación del cliente: a domicilio y auxilio en
  carretera con despacho, migraciones 0488 y 0489, guardianes `lugarDelCarro` y `purgaDentroDeJson`)** subido el 19 dic; su cierre con el
  fundador y lo que queda, en REVISION y LAUNCH «mandato C-1». Sigue: Seguridad · S-22 y S-23 (pieza corta), C-2 (cotizar a hasta 3 talleres,
  preguntar por una pieza, llantas por medida, flotas), D y E. La ficha del negocio no cambia de diseño sin «LISTO PARA CÓDIGO» en el lienzo.
- **16 dic, madrugada:** mandato «Negocios › Inicio» (decisión CI) cerrado por el fundador y subido en UNA subida (regla 16): pestañas con
  iconos, mapa A, Hoy siempre arriba, pie, C-015 y C-016 (0475 `events.specials`). Lo diferido, en LAUNCH «16 dic · Negocios › Inicio». Sigue: cerrar
  con el fundador (capturas del sandbox) y la siguiente sección que pida.
- **15 dic, madrugada:** servido 354aac7c (mandato «seguridad, lo que queda» + decisión CH), OK del fundador. Rige la regla 16: por mandato,
  piezas sin subir y UNA verificación. Sigue: mandato de la herramienta de subida (secretos de la base local; `origin/pruebas` en la señal
  rápida), que sube solo (CC); después, lo que pida el fundador y los pasos de docs/VELOCIDAD.md.
- **14 dic, mañana:** servidas las tres subidas de CE (9al-9, el CI, seguridad fuera de lo público: S-01…S-20 en el documento privado). La
  nocturna en verde (paso 1 de VELOCIDAD). Paso 2 en marcha: ESTADO al arrancar, LAUNCH y PROGRESS con lo cerrado en docs/archivo/. Sigue:
  pasos 3 a 6 de docs/VELOCIDAD.md.
_5 dic 2026 (noche). La sesión que orquesta sigue viva y se compacta (BD); esto es por si hay que retomar._

**14 dic · PAUSA pedida por el fundador (manda sobre todo lo de abajo):**
- Servido: `main` = `pruebas` = 78f7170a (alcohol 9al-5 a 9al-8 y el guardián de maquetas de /diseno-alcohol).
- 9al-9 (e077a62d, guardián alcoholFinal): pruebas locales 5/5 en verde; su corrida del CI 49198295411 se CANCELÓ por la pausa. Al retomar:
  `node scripts/ci/subir.mjs --dirigida` desde e077a62d (sin nada más encima) y `--subir`.
- La rama `claude/vibrant-franklin-krutwa` lleva, encima de e077a62d, en este orden: 4ea9297d (reparto al revés con tiempos del CI) y
  4544de8b (CC) y 829d61be (docs/VELOCIDAD.md) = paquete del CI, que sube SOLO; después efd34cdd = 9al-13 + ayuda 9al-11 (WIP: tsc y
  guardianes en verde, alrevesAlcoholRamp 49/49; faltan alrevesAlcoholLleva, alrevesAlcoholPantallas y las e2e alc9al13 y alc9al13servidor).
- Encargos parados con su trabajo SOLO en este contenedor (worktrees en .claude/worktrees/): guardián de pruebas frágiles (9ce3dbfc,
  parche en scratchpad/tlfir/run-mjs.patch, falta registrar alrevesPruebasFirmes ~166 s en reparto-alreves y correr las e2e tocadas);
  selección de pruebas por pantalla tocada; rojas de la corrida nocturna. Si el contenedor se pierde, se rehacen.
- Antes de proponer cualquier mejora de velocidad: `docs/VELOCIDAD.md`.
- **Revisión del proceso (14 dic, CD):** diagnóstico medido en `docs/VELOCIDAD.md`; lo que no afloja nada rige ya (CLAUDE.md regla 15);
  el fundador decidió CD-1 a CD-4 (DECISIONES CD: no congelar; pruebas proporcionales; una sola revisión; su revisión por bloque). Al
  retomar, PRIMERO las «Tareas del proceso nuevo» y las de CD en VELOCIDAD, luego las subidas pendientes de arriba.

**13 dic (noche) · estado real (manda sobre lo de abajo):**
- `main` = `pruebas` = 48983f21, servido. DoorDash de respaldo: 9dd-0 a 9dd-9 hechos; 9dd-9 conciliación diaria (0425, 4 rondas de Fable).
  De 9dd-10: cargo de servicio (precio visto, clave 3DS con su monto, totales fijos, aviso de comisión: 0434 + 0435 índice), cola «Por firmar»
  de la liberación a dos firmas (0436), herencia de listas probada, «una cabecera por vista» (~50 hojas del admin nombran su objeto), pruebas
  que dependían de la hora arregladas (guardián liquidacionDelMartesSinReloj ampliado), msg9t, apps 1.0.3 + Android cerrados.
- 9dd-11 no BLOQUEA (va tras abrir); el `validate` de 0424 no necesita migración aparte (producción corre con `items` vacía).
- Falta de 9dd-10: demo de la propina contra el sandbox real de DoorDash (necesita la cuenta de desarrollador del fundador: llaves en Super
  Admin › Sistema › Integraciones › DoorDash Drive), columnas reales del CSV (archivo real), repaso del triángulo y la ayuda, y la
  confirmación completa del hito. Luego alcohol (BQ), Uber Direct (BR) y carteras.
- LAUNCH 9dd-10 abierto: menores de las revisiones (conciliación, cargo de servicio, cola), la clase de esperas sin comprobar, reparto por medir.

**13 dic · estado anterior:**
- `main` = `pruebas` = 84fe1835, servido. DoorDash de respaldo: 9dd-0 a 9dd-8 hechos (9dd-4 prohibidos, migración 0424, el 13 dic).
  Además: BX (el negocio cancela un pedido aceptado con motivo, 0433), BY (stripe-mock con respaldo de Docker Hub), BZ (tasa de
  cancelaciones: rojo desde 3 %, solo aviso), tope de 15 min al paso «entorno-pruebas» del CI (guardián ciEntornoSinTope), deMain de
  subir.mjs carga todos sus imports (la vía rápida de diseño vuelve a poder usarse) e inestables arregladas (pan9dd6, adm4m, com5g, qa3-eventos, vid001).
- En curso: 9dd-9 conciliación diaria con DoorDash (Opus, migración 0425).
- Sigue, en orden: 9dd-11 índices (0426, con el `validate` aparte de 0424), 9dd-10 cierre (triángulo, ayuda, demo de la propina);
  luego alcohol (BQ), Uber Direct (BR) y el plan de carteras (docs/diseno/plan/carteras.md).
- Una migración sube sola; un cambio del CI sube solo. Lo del fundador: `docs/REVISION.md` (bloques DoorDash y BX).

**11 dic (noche) · estado real (manda sobre lo de abajo, que es historia del 5 al 9 dic):**
- Subido a `main` (d44970a6), lotes 1 a 4: QA1 a QA6, PERM (permisos por parte del panel), REP (barridos), COD (código bloqueado), DISP, OP1,
  9dd-1 (conexión DoorDash y simulador), 9dd-5 (etapa: independiente y Mandao en 2ª etapa), BO cargo de servicio 8 % y 9dd-2 (dinero de DoorDash:
  reverso al cierre, `keep_transfer`). Migraciones de DD5 (0410), cargos (0415) y DoorDash (0420-0423); 9dd-3 trae 0427 y 0429.
- En curso: 9dd-3 despacho (Opus; revisión de Sonnet sin BLOQUEA; cotizar, aceptar, cancelar, webhooks, barrido, circuito).
- Siguen, en orden: 9dd-4 prohibidos; 9dd-6/7/8 pantallas (piden el OK del fundador de §1.6 del plan); 9dd-9 conciliación; 9dd-10 cierre
  (triángulo, ayuda ES/EN, demo de la propina); 9dd-11 índices. Luego el bloque de alcohol (BQ) y Uber Direct (BR).
- Decisiones del día: BN, BO, BP, BQ y BR (están en `docs/DECISIONES.md`). Plan: `docs/diseno/plan/doordash-drive.md`.
- Del fundador: `docs/REVISION.md`, sección «DoorDash Drive de respaldo y cargo de servicio»; lo que falta de terceros está en LAUNCH con destino 9dd.
- Se sigue trabajando con Fable que orquesta (regla 14): Haiku lo mecánico, Sonnet lo de patrón, Opus dinero, permisos y migraciones.

**Dónde está cada cosa**
- `main` = `pruebas` = 1879c558, en verde y servido: 9w-4 a 9w-11 (el Mandao) y del cierre 9w-12 las partes a–h. Migraciones hasta 0289.
- `main` también tiene 9w-12i (migraciones 0290–0292, ee6120a8). Subiendo (una tanda): 9w-12j, migraciones 0293–0296: j1 dinero del Mandao
  (Opus; revisó Fable), j2 el dinero del repartidor contra Stripe (Opus; Fable), j3 tope por conexión en los links y ajustes que vencen (Opus; Fable),
  j4 Ganancias con cursor, candados y avisos (Sonnet; revisó Opus). REVISION: «Cierre del reparto», partes cuarta a séptima.
- Medido con BF: corrida de la rama ~17 min, `main` ~3 min (reusa la de la rama si el árbol es el mismo).
- Antes de borrar un worktree, comprobar que nada de la copia principal enlaza dentro (el 4 dic se rompieron `tsc`/`turbo`).
- Al juntar encargos, `guardianes/run.mjs` se une con `git merge-file --union` y se comprueba: cada función cierra (`node --check`), ninguna línea
  nueva se pierde y ninguna línea vieja queda al lado de la nueva (el 5 dic quedó una llave repetida en el mapa de permisos y la vieja pisaba a la nueva). Tras juntar
  encargos con migraciones, correr la familia entera de lo tocado (p. ej. todo el reparto), no solo las pruebas de cada encargo: cada encargo no conoce
  las reglas del vecino (el 5 dic, la gracia de cancelar de i2 y la geocerca de i1 rompieron tres pruebas que nadie había corrido).

- 9w-12k hecho en la rama integra-9w12k (k1 candado de tramo, tope diario del link, IP solo X-Real-IP; k2 textos del Mandao; k3 «No puedo recogerlo»; migraciones 0297–0298), pendiente de subir.
- 5 dic · fundador: hasta el reinicio del miércoles, sin Fable (límite semanal); revisiones con Sonnet/Opus cruzados, máx. 2 encargos a la vez, Haiku lo mecánico.
- 9w-12l hecho (6 dic, rama integra-9w12l, migración 0299, pendiente de subir): auditoría de 9w cerrada en B-1, B-3, C-2/3/6/7/9, IP de aceptación, A-1/A-2/A-3 y C-1 (A-2 sin el lado del repartidor). Lo que quedó abierto está en LAUNCH con destino 9w-12.
- 9w-12m hecho (6 dic, rama integra-9w12m, migraciones 0300–0301, pendiente de subir): m1 cierre del dinero del repartidor y del Mandao (Opus), m2 geocerca, calificación del repartidor, avisos de «Cada semana» y «Soltar» en la recogida (Sonnet); juntado y comprobado.
- 9w-12o hecho (6 dic, rama integra-9w12o, migraciones 0304–0305, pendiente de subir): o1 llamada con PIN sin STIR/SHAKEN «A» e ida retenida que corre su ventana (Opus), o2 fecha de Stripe en el pago y reversión fallida definitiva (Opus); juntado y comprobado.
- 9w-12n hecho (6 dic, rama integra-9w12n, migraciones 0302–0303, pendiente de subir): n1 pagos con «varios» y vuelta verificada del Mandao (Opus), n2 alertas del repartidor por ciudad y la corrida (Sonnet); juntado y comprobado.
- 9w-12p hecho (6 dic, rama integra-9w12p, migraciones 0306–0307, pendiente de subir): p1 llamar en pedidos de comida y mercado, p2 «Cancelar y devolver» y «resuelta» que no suelta lo retenido; ES/EN de notaAlerta y antesDeAMano.
- 9w-12q hecho (7 dic, rama encargo-9w-12q, migraciones 0308–0309, pendiente de subir): q1 abrir el código del tramo bloqueado (Opus), q2 filtros y conteos de Envíos y papeles por vencer en el Super Admin (Sonnet); juntado y comprobado.
- 9w-12r hecho (7 dic, rama encargo-9w-12r, migración 0310, pendiente de subir): r1 segunda firma de devoluciones grandes y «Elegir cuál vale» (Opus), r2 hoja Confirmar en ES/EN y filtro por repartidor en Envíos (Sonnet); juntado y comprobado.
- Siguiente: el resto de 9w-12 (lo pendiente de LAUNCH con destino 9w-12: límite por IP, cola global de ajustes, lo bajo de cada parte), el triángulo de las tres puntas, la revisión de seguridad de todo 9w, las preguntas legales y las declaraciones de las tiendas; luego la confirmación completa. 9w-10 espera diseño; después 9p.
**7 dic · decisiones BG y BH (mandan sobre lo de abajo):** se abre Hazleton **sin 9w** (repartidor independiente, Envíos con repartidor de To'Latino y
Mandao apagados) y con proceso ligero fuera de lo sensible. Triaje de los 439 pendientes: `docs/apertura/triaje-7dic.tsv` y su resumen (11 BLOQUEA,
6 sin 9w; 152 esperan a terceros; 262 después; 14 sobran). `main` = 9w-12r integrado (d4f28334, subiendo). **Siguiente:** los 6 BLOQUEA sin 9w
(código de arranque del primer Admin en producción, foto borrada en el borde de Cloudflare ×2, lista blanca de formatos en subidas, ensayo en máquinas
desechables, reconstruir base/réplica) y la lista corta de trámites con terceros para el fundador. 9w-12 y 9w-10 quedan parados.

**9 dic · BLOQUEA de código cerrados (s1 purga del borde, s2 formatos):** s1 (Opus) deja la cola `edge_purges` (migración 0311) que purga en Cloudflare la maestra y las variantes de lo borrado, oculto o pasado a privado, con reintento, aviso y «Probar» en el llavero; s2 (Sonnet) la lista blanca de formatos en todas las subidas (`lib/formato-imagen.ts`). Integrados en la rama de trabajo con el reparto regenerado (`fot-purga`, `sub-formatos`, `alrevesPurgaBorde`, `alrevesFormatosSubida`). Quedan de los 6 BLOQUEA sin 9w solo pasos de apertura, no de código: código de arranque del primer Admin, ensayo en máquinas desechables y reconstruir base/réplica (dependen del proveedor de producción). Sin subir.

**Lo que sigue, en orden**
1. Cuando 9w-12j esté en `main`: limpiar sus worktrees, bases y ramas. Luego lo que dejó parcial (los llamadores de soltarTramoConCandado, el
   tope por link y día, la prioridad en cola) y el rebalanceo del reparto de la punta a punta (la parte más larga 10 % sobre la media).
2. Resto de 9w-12: lo pendiente de LAUNCH con destino «9w-12 resto» (límite por IP, la cola global de ajustes, lo bajo de cada parte), el
   triángulo, la revisión de seguridad de todo, preguntas legales a docs/legal, declaraciones de las tiendas; luego la confirmación completa.
   Plan: `docs/diseno/plan/repartidor-envios-mandao.md`.
3. 9w-10 espera diseño. Después: 9p y lo que bloquea la apertura en LAUNCH.

**Del fundador (no frena)**: `docs/REVISION.md` empieza con «Para revisar — lista corta» (propina en un viaje devuelto, la llamada oculta,
la pieza `tgBusy`). Lo que más acorta la apertura: (a) qué trámites de terceros empezaron, (b) qué bloquea la apertura, (c) si se abre sin todo 9w.

**Cómo se trabaja (BB, BD, BE)**: encargos en paralelo, uno por pieza independiente, cada uno con su worktree, base y puertos; informes ≤15
líneas con el detalle en archivo; lo sensible lo revisa otro modelo; los documentos suben dentro del commit de la tanda, no sueltos;
herramientas congeladas salvo rojas y lo aprobado.

## Ramas (léelo antes de nada)
- **`main`** = la rama de trabajo de la v2 y la que debe ser **rama por defecto** del
  repo (toda sesión nueva arranca de ahí). Si una sesión arranca y ve código de
  Next.js + Supabase de la v1 (`apps/web`, `supabase/migrations/0157…`), está en
  la rama equivocada: hacer `git checkout main` y seguir.
- **`pruebas`** = lo que corre en el sandbox; debe apuntar al mismo contenido que
  `main` (más `infra/pruebas/deploy.sh` cuando exista).
- **`produccion`** = no existe todavía (fase 9).
- `archivo/v1-*` = el código viejo, solo referencia. `archivo/v1-pruebas-sesion-5nov`
  = lo que una sesión hizo por error sobre la v1 el 5 nov (descartado).
- **Incidente 5 nov:** una sesión nueva arrancó desde la rama por defecto vieja
  (`claude/tolatino-repo-setup-1efdil` = v1), leyó el `CLAUDE.md` de la v1 e hizo
  una «Fase 0» de la v1 sobre `pruebas`. Causa: no se había cambiado la rama por
  defecto a la v2. Corregido el 5 nov: `main` creada y puesta como rama por defecto por el
  fundador; `pruebas` borrada y recreada desde `main` (5a47a56). Las ramas
  `claude/*` viejas siguen existiendo pero no se usan.

## Historia
Lo anterior (del 5 nov en adelante: fases 0 a 9, sandbox, incidentes) está en `docs/archivo/PROGRESS-historia.md`, sin cambios.
