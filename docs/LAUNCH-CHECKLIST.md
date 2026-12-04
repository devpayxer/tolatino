# To'Latino v2 — Checklist de lanzamiento (lo diferido)

Todo lo que se decide «después / al lanzar / cuando esté listo» se anota aquí
en el momento. Se marca solo cuando está hecho de verdad.

## Infraestructura
- [ ] **→ 9t** · **Vercel (5 nov 2026):** el fundador desconectó el repo del proyecto de
      Vercel para parar los correos de «Preview deployment failed». El proyecto
      sigue sirviendo la v1 (tolatino.com y el sitio de pruebas viejo).
      **Al apuntar tolatino.com a Hetzner + Cloudflare, borrar el proyecto de
      Vercel completo** (decisión D: sin Vercel).
- [ ] **→ 9t** · **Supabase viejo:** borrar los dos proyectos de la v1 (pruebas
      `zpkaxojonufdwgahiqjh` y producción) cuando la v2 esté en producción.
- [ ] **→ 9t** · **Servidor de producción en Hetzner:** no se enciende hasta aprobarlo;
      al principio solo existe el de pruebas (decisión C).

## Infraestructura del sandbox
- [ ] **→ 9o** · **El sandbox no se actualiza (26 nov):** correr **Rescate del sandbox** (`sandbox-rescate.yml`, `RESCATAR`, `modo` = `llave`: el entorno «ensayo» no tiene `HCLOUD_TOKEN`; el runner hace el SSH con una llave de un solo uso y Claude la API, pasos en el manual; el reinicio por la API ya se probó y no bastó) con este commit ya en `main`, leer su diagnóstico (¿había `shallow.lock`? ¿reinicio a las 04:30 EST?) y verlo servido: `/api/salud` con el commit de `pruebas` y, en `/estado/`, «tolatino-sync: el del commit …» (el nuevo, que se arregla solo). Manual: `docs/incidentes/sandbox-no-se-actualiza.md`. ~~Queda también: el `tolatino-sync` de PRODUCCIÓN (`infra/produccion/tolatino-sync`) tiene la misma clase de fallo (fetch sin tope, sale sin decirlo si queda un candado); no se tocó (regla: producción no) y va antes de la fase 9.~~ — **✓ 26 nov (la parte de producción, en el repo; ninguna máquina de producción existe todavía):** el de producción borra los candados bajo su flock, baja con tope, escribe `/estado/` en cada vuelta («No se puede bajar la rama produccion desde … · N vueltas · motivo»), vuelve a clonar a las 15 con `pruebas` y las etiquetas `ok-produccion/*` sin saltarse «solo avanza» (se mide contra `last-deploy`, no contra el HEAD del clon), comprueba con `bash -n` lo que carga `deploy.sh` y lo corre con tope. Guardián `produccionSeArreglaSola` (al revés en `alrevesDespliegue`), prueba `pruebas/infra/sync.test.sh` 46/46; fase9-apertura.md §3.2. Lo que sigue abierto de este punto es el rescate del sandbox.
- [x] **→ 9o** · **Almacenamiento de archivos (5 nov 2026):** MinIO fuera (imágenes públicas retiradas).
      Entra **Garage** (`dxflrs/garage:v2.1.0`, S3 propio) en el bloque de subida de fotos,
      con bucket, llaves y respaldo del volumen. Hasta entonces la app no sube archivos. — _9a (11 nov): Garage hecho (infra/pruebas/medios.sh, servicio «medios» del compose; las fotos suben: com5a, com5d, publica). Falta el respaldo del volumen._ — **✓ 9o (14 nov):** producción respalda las fotos cada día (Garage → almacén de otra región con rclone; lo borrado o cambiado se aparta 35 días; `infra/comun/respaldos/respaldar.sh fotos`, anotado en backup_runs). El volumen del sandbox no se respalda: sus fotos son de prueba y se rehacen con la semilla (REVISION 9o).

## Cuenta (bloque 3b, 5 nov 2026)
- [ ] **→ 9q** · **Proveedor de SMS (decisión E/E2):** cuenta en Telnyx (o Twilio), registro 10DLC, clave en los secretos
      del entorno, y `lib/cuenta.ts` → envío real (hoy lanza `sin_proveedor` fuera del modo pruebas).
      WhatsApp como canal del código después de SMS.
- [ ] **→ 9p** · **Passkeys (Face ID / huella):** necesitan HTTPS y un dominio (WebAuthn no funciona sobre una IP con
      http). Construidas y probadas en 8d (11 nov); se usan cuando `pruebas.tolatino.com` esté detrás de Cloudflare (ver «Fase 8 · 8d»).
- [x] **→ 9m** · **Onboarding del vecino pasos 3–5** (Tu zona, Lo que te gusta, El barrio) y la bienvenida de Fundadores:
      hoy después de «Tú» se va a Mi cuenta mínima. — **✓ 9m (14 nov):** Entra (sin destino) sigue después de «Tú» a Tu zona, Lo que te gusta, El barrio y la bienvenida con el número de Fundadores (5c, `trasNombre`); quien venía de un pedido sigue a donde iba. Prueba: `vec9m` (Entra → paso 3 de 5 → bienvenida).
- [x] **→ 9c** · **Accesibilidad de `Button` del sistema:** es un `div` con onClick (no se enfoca con teclado ni lo anuncia
      un lector de pantalla). Pasa a `<button>` real cuando se tipe el componente; el guardián WCAG lo exigirá. — **✓ (comprobado 15 nov):** ya resuelto en 9c: `scripts/portar-sistema.mjs` (`accesibilizar`, tabla A11Y) da a cada `<div>`/`<span>` con clic del sistema rol, foco y teclado con `__ds_scope.__btn` (packages/ui/src/ds/scope.js); Button e IconButton con su parche; lo vigilan los guardianes `botonAccesible` y `clicConTeclado` y axe en el CI.
- [x] **Super Admin:** sesiones por dispositivo (cerrar / bloquear), cuentas, cambios de cuenta — en el bloque 3c. — **✓ 9a (11 nov):** Usuarios 360°: cerrar todas las sesiones y cerrar o bloquear un dispositivo (app/admin/U360.tsx: cerrarSesiones, dispositivoAccion); prueba usr1l.

## Super Admin (bloque 3c, 5 nov 2026)
- [x] **Segundo factor obligatorio para el equipo (T#30)** antes de encender producción: TOTP (app de
      autenticación) o passkey; sin él, una cuenta del equipo depende solo del SMS. Bloquea la fase 9. — **✓ 9j (14 nov):** staff() y requerir()
      (lib/admin.ts) exigen el segundo factor de ESA sesión (llave de acceso o TOTP propio, lib/equipo/), en los dos entornos; guardianes `equipoConDosPasos` y
      `totpPropio` (alreves9j 32/32); `sis9j` 78 ✓ dos veces seguidas en una base local.
- [ ] **→ 9t** · **Código de arranque del primer Admin:** su huella vive en `lib/admin.ts` y solo sirve mientras no exista
      ningún Admin. En producción se genera uno nuevo (otra huella) y se usa el día de la apertura.
- [x] **→ 9n** · **Buscador global ⌘K y campana con colas:** hoy llevan a Usuarios y a «Colas · Fase 1». — _9a (11 nov): la campana abre Colas reales con su cuenta y la de atrasados (app/admin/ui.tsx onBell, casos.n). Falta el buscador global ⌘K (hoy solo busca usuarios)._ — **✓ 9n-3 (14 nov):** `/admin/buscar` (⌘K / Ctrl K y la lupa del teléfono): negocio, persona, # de operación y sección, cada grupo con su `ver` y acotado a las ciudades de la vista. Prueba `adm9n3` paso 1; ayuda `admin-buscador-y-ciudad`.
- [x] **→ 9n** · **Selector de ciudad del admin:** hoy solo «Todas»; filtra por ciudad cuando haya datos por ciudad (Fase 1). — _9a (11 nov): el selector del encabezado sigue en «Todas» (app/admin/ui.tsx); filtra por ciudad con Ciudades._ — _9i (14 nov): Ciudades ya está completo (y cada sección filtra por las ciudades del rol: un Ciudad manager solo ve las suyas). El selector del encabezado filtra TODAS las secciones a la vez: es tocar las consultas de cada sección del Super Admin, la operación del admin de 9n; con cinco ciudades, en el teléfono no caben como segmentos (el diseño muestra «Hazleton · Todas»)._ — **✓ 9n-3 (14 nov):** el selector filtra TODAS las secciones a la vez: `Staff.cities` (lib/admin.ts) es la ciudad elegida (cookie httpOnly) o las del rol, nunca más que el rol (guardián `ciudadDelSelector`); en el teléfono, «Todas» y una ciudad que se cambia al tocarla. Prueba `adm9n3` paso 2.
- [x] **Abrir/cerrar ciudad** (asistente de 6 pasos) en Fase 9; **editar catálogo** con «afecta a N negocios» en Fase 1. — **✓ 9i (14 nov):** Super Admin › Ciudades con el asistente de 7 pasos (los 6 del prototipo + «Comprobar»: la regla, las líneas de LAUNCH de la ciudad y el commit), cada paso con su evidencia, solo avanza (la base: `city_launch_steps_reglas`); abrir solo por el asistente (`cities_estado` con `tl.apertura`) y cerrar con motivo y otra persona (`city_close_requests`, `tl.cierre`); guardián `ciudadConAsistente`; `ciu9i` lo prueba de punta a punta (lib/ciudades/apertura.ts, app/admin/Ciudades.tsx). «Afecta a N negocios» del catálogo ya estaba (Fase 1, Catálogo).
- [x] **→ 9m** · **Inicio — secciones ocultas hasta tener datos reales (bloque 1c):** Hoy en el barrio, Esta semana
  (eventos, Fase 6), Comunidad (Fase 5) y el mini mapa de la columna derecha (mapa propio). Cada una se
  enciende en el Inicio cuando su módulo exista; el prototipo manda en su forma. — **✓ 9m (14 nov):** Hoy en el barrio y Comunidad (5e), Esta semana (6b) y el mini mapa propio en la columna derecha del escritorio (9m: `MiniMapa`, puntos del Inicio, toca → Mapa). Prueba: `vec9m`.
- [x] **→ 9m** · **Pantallas `Pronto` (sandbox):** toda ruta que aún muestra «En construcción» debe llegar a 0 antes de la
  fase 9 (hoy: comunidad, eventos). — **✓ 9m (14 nov):** `Pronto.tsx` no existe (se borró en 9a) y ninguna pantalla dice «En construcción»: guardián `sinEnConstruccion` y `rutasVivas` en verde.
- [ ] **→ 9q** · **Publica tu negocio — lo que falta (bloque 1g-2):** (1) **ubicar la dirección en el mapa** (geocodificar con un
  servicio propio sobre OpenStreetMap: Photon o Nominatim autoalojado); hoy el negocio publicado no tiene punto, así que no
  sale como pin y cuenta como «dentro» del radio; (2) **la prueba Pro de 30 días** queda en category_attrs.onb.trial: la
  baja a Free al terminar llega con Suscripciones (Dinero); (3) **códigos de promotor** (HZL30 = 60 días, del diseño)
  como tabla del Super Admin; (4) «Tómale foto a tu lista: El Compa la lee» (el prototipo lo simulaba e inventaba
  precios) con El Compa; (5) «Es mío · recuperarlo» abre «Recuperar negocio» (pantalla propia); (6) H1 «Ir a mi panel» y
  las tareas de «Lo que sigue» abren el panel (bloque 1h); hoy «Ver mi página»; (7) lo que vende queda en
  category_attrs.items hasta la tabla de ítems del panel; (8) precios típicos de la lista sugerida = los del diseño
  («precios típicos de ejemplo, Hazleton 2026»): revisarlos con negocios reales; (9) la cola del Super Admin para ver los
  negocios nuevos (bloque 1i); (10) prueba de punta a punta de este flujo en CI (hoy corre a mano con Playwright); (11) «Publicar otro» (un segundo
  negocio con la misma cuenta): hoy el borrador es uno por persona; llega con el panel (varios negocios por cuenta). — _9a (11 nov): hecho: (2) prueba Pro → Free y primer cobro (lib/suscripcion.ts procesar/pasarAFree, 2m), (5) Recuperar negocio (app/(app)/recuperar), (6) «Ir a mi panel» (publica/Publica.tsx), (7) ítems del panel (Menú 2a y los módulos de la Fase 4), (9) la cola de negocios nuevos (1i). Falta: (1) ubicar la dirección en el mapa al publicar (lib/direcciones.ts existe; publica/acciones.ts no pone geo), (3) la tabla de códigos de promotor (hoy PROMO = { HZL30 } en publica/acciones.ts; → 9h con Promotores), (4) «Tómale foto a tu lista» con El Compa, (8) revisar los precios típicos con negocios reales (→ 9h, reclutamiento), (10) esta prueba en el CI (→ 9b), (11) «Publicar otro»._ — _9h (14 nov): (3) **hecho**: los códigos viven en `promo_codes` (0138; HZL30 y el de cada promotor, con sus días), Publica los lee de ahí (el código propio no vale: guardián `promotorAntiabuso`) y se administran en Super Admin › Crecimiento › Promotores (cre9h: un negocio publicado con el código de un promotor queda con 60 días y «traído»). (8) sigue: los precios típicos se revisan con los negocios reales del acceso anticipado (→ 9t, línea «Fase 9 · 9h»)._ — _9m (14 nov): (1) hecho: la dirección con sugerencias propias y su punto al publicar (`puntoFinal` o la primera sugerencia del estado); lo demás sigue en 9n._ — _(9n-7, 15 nov): (11) hecho: «Publicar otro negocio» en A1 (del diseño): el publicado se guarda en `onboarding_drafts_done` (0154, solo inserción; mapa de datos) y el borrador empieza en blanco; tope 5 negocios activos por cuenta; Analítica cuenta los dos; publica.cjs lo prueba. (10) ya corre en el CI (`publica.cjs`). Sigue abierto: (4) «Tómale foto a tu lista» con El Compa y (8) los precios típicos con negocios reales (→ 9t)._ — _(9n-12, 15 nov): solo queda (4) «Tómale foto a tu lista»: leer la foto de verdad pide El Compa real con visión; con el simulador del sandbox se inventarían precios (lo que hacía el prototipo; regla «nada falso»). Pasa a **9q** (Anthropic real en pruebas): la foto va al modelo con la lista sugerida (claves) y vuelve con precios y «REVISA»; el dueño confirma._
- [x] **Recomendar — lo que falta:** el SMS al negocio («X te recomendó…», una vez) y el aviso «ya publicó» al vecino
  (Fase 2, notificaciones); la cola «Recomendaciones» del Super Admin para revisarlas, marcarlas y unirlas al negocio
  cuando publique (bloque 1i). — _9a (11 nov): la cola «Recomendaciones» del Super Admin está (app/admin/Colas.tsx, «Crear semilla»). Falta el SMS al negocio («X te recomendó…») y el aviso «ya publicó» al vecino (no hay plantilla en notif_templates)._ — **✓ 9l (14 nov):** el SMS «X te recomendó…» al teléfono del negocio, UNA vez por teléfono en toda la vida (`rec_negocio`, con STOP; app/(app)/recomendar/acciones.ts) y «{negocio} ya está en To'Latino» al vecino cuando el negocio publica (`rec_publico`, barrido lib/canales/barrido.ts recomendados()). avi9l: las dos plantillas en ES y EN.
- [x] **→ 9m** · **Mapa — tope de 400 negocios:** el mapa trae los 400 más cercanos al punto (pines y lista). Cuando una ciudad pase
  de eso dentro de 2,6× el radio, pedir los pines por el recuadro visible al arrastrar. Mini mapas del Inicio y de la
  ficha («Cómo llegar» con el mapa propio) siguen pendientes; «Cómo llegar» abre el mapa del teléfono. — **✓ 9m (14 nov):** Al soltar el mapa con 400 o más negocios, pide los pines del recuadro visible (`?caja=s,o,n,e`, `leerCaja`: un recuadro de más de 1,5° se ignora); mini mapas propios en el Inicio y en la ficha; «Cómo llegar» abre la app de mapas del teléfono (`lib/como-llegar.ts`). Pruebas: `vec9m`, `dir9m`.
- [x] **Ciudad — lo que falta (bloque 1f-2):** barrios y pueblos cercanos de Allentown, Wilkes-Barre, Scranton y
  Reading (el prototipo solo trae los de Hazleton; se cargan desde Super Admin › Ciudades antes de abrir); filas de
  «Casa / Trabajo» para medir desde tus direcciones (llegan con Mi cuenta › Direcciones; hasta entonces no se ofrece
  «Entra para medir desde tu casa»); «Qué es Mi ciudad» para quien no entró (cuando exista el Centro de ayuda);
  la cifra de eventos en el radio (Fase 6); «Lo que más buscan los vecinos de X» en Próximamente (sale oculto hasta
  tener datos reales de `city_waitlist.wants`); el SMS «tu ciudad abrió» (Fase 2 + asistente de abrir ciudad, Fase 9);
  el teléfono de quien pide sin cuenta no se verifica con código (tope por IP): decidir antes de enviar SMS. — **✓ 9i (14 nov):** los barrios (6 por
  ciudad) y los pueblos cercanos de las cuatro en `packages/db/seeds/zonas.sql` (generado de `scripts/catalogo/barrios-ciudades.json`; corre en todos los
  entornos), y el equipo los corrige, agrega o retira en Super Admin › Ciudades › Barrios (lo que cambia el equipo, la semilla ya no lo pisa; `ciu9i`: los
  barrios de las cinco en el selector); el aviso «tu ciudad abrió» (en la app, push, SMS si no tiene la app, correo verificado; una vez, de día;
  `lib/ciudades/aviso.ts`, guardián `listaAvisadaUnaVez`); el teléfono sin cuenta: **decidido no escribirle** (REVISION 9i) — se le avisa si ese
  teléfono ya tiene cuenta; la cifra de eventos en el radio ya estaba (6b). Lo que queda pasó a la línea de abajo (→ 9m).
- [x] **→ 9t** · **Mi ciudad — lo que queda de 1f-2 (9i, 14 nov):** filas de «Casa / Trabajo» para medir desde tus direcciones (con Mi cuenta ›
  Direcciones; hasta entonces no se ofrece «Entra para medir desde tu casa»); «Qué es Mi ciudad» para quien no entró (un enlace a la ayuda
  `ciudades-que-abren`, que ya existe); «Lo que más buscan los vecinos» en Próximamente (sigue oculto: nada llena `city_waitlist.wants` salvo «negocio»
  de la landing). — _9m (14 nov): pasa a 9t (lo del vecino que queda antes de encender): no cupo en 9m (las direcciones de la decisión AC se llevaron el bloque): las filas «Casa / Trabajo» ya pueden salir de Mis direcciones (con su punto), falta componerlas en Mi ciudad con «Qué es Mi ciudad»._ — **✓ 9t (19 nov):** «Desde dónde medimos» con **Casa / Trabajo** (las direcciones de Mi cuenta › Direcciones con punto; el selector recibe «dir:<id>», la etiqueta y la calle; el servidor pone el punto con las direcciones de QUIEN mira, la cookie y la cuenta guardan solo «dir:<id>»; sin sesión, ajena o quitada → el centro) y, sin sesión, «Entra para medir desde tu casa o tu trabajo» (diseño loginAddr) y **«Qué es Mi ciudad»** → `/ayuda/ciudades-que-abren`. Encabezado «· casa / trabajo». «Lo que más buscan los vecinos» sigue oculto (sin datos). Guardián `medirDesdeTuDireccion` (alreves9t2); e2e `ciu9t` 29 ✓ en local. Ayuda `ciudad`.
- [x] **Ciudades en memoria 60 s:** abrir o cerrar una ciudad desde el Super Admin se nota en hasta un minuto. — **✓ 9i (14 nov):** `NOTIFY 'ciudades'` (0139) en cada cambio de `cities`, `zones` y `city_beta_invites`; cada proceso lo escucha (lib/cambios-config.ts) y olvida su copia al momento (los 60 s quedan de respaldo si la escucha se corta); quién entra a una beta no se guarda en memoria. Guardián `ciudadAlInstante`; `ciu9i`: al abrir Reading, la otra persona la ve abierta al recargar.
- [x] **Banda de emergencia de Hogar:** oculta hasta que exista el flujo «Pedir ayuda ahora»
  (APP-NEG-HOGAR-EMERGENCIA). Las de Doctores y Profesionales sí están (filtran la lista). — **✓ 9a (11 nov):** Emergencia 24/7 de Hogar construida en 4e (app/(app)/emergencia, lib/solicitudes.ts vencerEmergencias; plantillas em_ok, em_nadie, em_tomada); prueba em4e.
- [x] **Negocios — secciones ocultas hasta tener datos reales:** «Hoy en el barrio» (módulo Novedades) y
  «Recomendados por vecinos» (el prototipo lo calculaba como reseñas ÷ 4; necesita el dato real de las reseñas). — **✓ 9a (11 nov):** «Hoy en el barrio» (5e, lib/hoy.ts; com5e) y «Recomendados por vecinos» con el dato real (app/(app)/negocios/Negocios.tsx).
- [x] **→ 9b** · **Paginación numerada (excepción a «paginación por cursor»):** el diseño pide «Página 2 de 5» y números; la — **✓ 9b-3 (13 nov):** con 20 mil negocios en Hazleton en las 17 categorías (~1 200 en Comida, el umbral de esta línea): página 1 p95 33 / 31 ms y página 50 p95 35 / 33 ms (presupuesto 50; cargas 43457199398 / 43460154153). Se queda con páginas numeradas; si una categoría de una ciudad pasa de ~1 200 negocios, se vuelve a medir.
  lista de una categoría en una ciudad es acotada, así que va con OFFSET y tope de 100 páginas. Revisar con datos
  reales antes de la fase 9 (si una categoría pasa de ~1 000 negocios en una ciudad, pasar a cursor).
- [x] **→ 9m** · **Chips largos en BusinessCard:** textos largos (p. ej. «Coordinación del día $900 · boda completa…») se
  cortan en el borde de la tarjeta. Pedir al diseño cómo debe partirse. — **✓ 9m (14 nov):** Los chips largos van en dos líneas con «…» (parche de `scripts/portar-sistema.mjs` sobre BusinessCard; a confirmar con el diseño en REVISION 9m).
- [x] **→ 9m** · **«Cómo llegar»** abre Google Maps del teléfono hasta tener el mapa propio. — **✓ 9m (14 nov):** Un enlace (no una llamada): iPhone → Mapas de Apple (`maps://?daddr=`), Android → la app de mapas que elija (`geo:`), computadora → las indicaciones en la web. Los 25 lugares que abrían google.com/maps pasan por `lib/como-llegar.ts`; guardián `direccionSinTerceros`. Prueba: `dir9m` §5.
- [x] **«Avísame cuando haya»** guarda la búsqueda; el envío del aviso se construye en la Fase 2 (notificaciones push/SMS/correo). — _9a (11 nov): «Avísame cuando haya» guarda la búsqueda (app/(app)/acciones.ts); el envío del aviso no existe (ninguna plantilla de búsqueda en notif_templates)._ — **✓ 9l (14 nov):** el barrido manda «Ya hay {lo que buscaste}» cuando un negocio nuevo de la ciudad coincide (nombre o categoría), una vez por alerta (`busqueda_hay`, lib/canales/barrido.ts busquedas(); notified_at).
- [x] **Toques de contacto sin límite:** resuelto en 1h (0015: uno cada 10 min por persona o red, 60/h por red, sin
  contar a la gente del negocio).
- [x] **Ficha — lo que se ve cuando exista su dato o módulo:** («Quién está detrás» y «En el local» ✓ en 1h) reseñas y «N vecinos lo recomiendan» (Fase 2), menú/servicios/tienda/reservaciones/staff/eventos/jobs (sus
  fases), mini mapa con la zona (mapa propio), botón principal por módulo (hoy:
  «Llamar»). En el prototipo la tarjeta «Hoy» y la del dueño inventaban cifras (35–45 min por defecto, pedidos =
  reseñas × 0,7, rango por reseñas): no se copian. — **✓ 9a (11 nov):** reseñas y recomendaciones (2g), módulos por categoría en la ficha (Fases 2–4), mapa propio y botón por módulo (lib/ficha.ts, app/(app)/n/[id]/Ficha.tsx); no se copiaron cifras inventadas (guardián filaNoFalsa).
- [x] **Reporte de foto — el aviso por SMS:** la hoja dice «Te avisamos el resultado por SMS» (texto del diseño). El
  aviso se construye con las notificaciones (Fase 2) y la cola «Medios marcados» del Super Admin (bloque 1i). Sin eso
  no pasa a producción. — **✓ 9a (11 nov):** el resultado de un reporte de foto avisa con mod_foto / mod_hide (lib/apelaciones.ts) y la cola «Medios marcados» está en Colas (5d); prueba com5d.
- [x] **→ 9t** · **Buscar — pendientes con su módulo:** pestañas «Platos y servicios» (Fase 2), «Eventos» (Fase 6), «Vecinos» y
  «Pregúntale al barrio» (Fase 5); desplegable de búsqueda en el encabezado de escritorio (hoy el encabezado lleva a
  /buscar); vista previa al pasar el cursor (escritorio). — _9a (11 nov): hechas: Eventos y Vecinos en Buscar, «Pregúntale al barrio» (app/(app)/buscar/Buscar.tsx; com5e, evt6b-6c). Falta la pestaña «Platos y servicios», el desplegable del encabezado de escritorio y la vista previa al pasar el cursor._ — _9m (14 nov): Sigue: la pestaña «Platos y servicios», el desplegable del encabezado de escritorio y la vista previa al pasar el cursor; no cupo en 9m._ — **✓ 9t (19 nov):** «Platos y servicios» en Todo, en su pestaña (chips por categoría y «Precio más bajo») y en las sugerencias; solo lo que la ficha muestra (`lib/visible-publico.ts`, la misma regla que leen las fichas; `lib/buscar-platos.ts`, índice GIN `items_search_gin` y vocabulario `search_vocab_platos`, 0180); el desplegable del encabezado en escritorio (SearchPanel 2w) con la vista previa al pasar el cursor (negocio, plato, categoría, evento, conteos). Guardián `buscarPlatosComoLaFicha` (alreves9t); e2e `bus9t`. Lo que sigue va en las líneas de abajo.
- [x] **→ 9t** · **Buscar · servicios de las demás categorías y lo que falta del desplegable:** los servicios de Fiestas, Transporte, Noche, Educación/Niños/Deporte (cursos), Iglesias, y (si el fundador lo quiere) propiedades, carros y productos de Mercados y Tiendas, cada uno con la regla de su ficha en `lib/visible-publico.ts`; «Tiene Mofongo de chicharrón · $12» como razón en la fila de un negocio; abrir el plato directo en su hoja desde Buscar (hoy abre la ficha en su Menú); el micrófono y el chip de la ciudad dentro del desplegable de escritorio (REVISION «9t»). (9t, 19 nov) — _9t (19 nov): hecho: Fiestas, Transporte, Noche (sus tipos; la Lista solo encendida; la noche especial solo con su evento en vivo), Educación/Niños/Deporte (solo cursos, programas o membresías) e Iglesias en «Platos y servicios», cada una con la puerta de su ficha (pausa de Servicios) y su regla en `lib/visible-publico.ts` (`CURSO_INSC`, `SERVICIO_NOCHE`), que ahora leen también sus fichas; un negocio encaja por lo que vende (`NEGOCIOS_POR_PLATO` en `negocios()`, el mismo índice `items_search_gin` y la misma regla) y su fila, su tarjeta y su sugerencia dicen «Tiene Mofongo de chicharrón · $12» (`porQue()`, una consulta por página; el nombre gana; un servicio sin número); tocar un plato abre su hoja en la ficha (`?plato=<id>`, la ficha de siempre y la nueva, una vez al hidratar; si no se puede pedir, queda el Menú); el micrófono (la misma lógica de la página, `buscar/voz.ts`, con el aviso dentro del panel) y el chip de la ciudad dentro del desplegable. Sin migración (0180 ya trae el índice). Guardianes `buscarPlatosComoLaFicha` (ampliado), `negocioPorLoQueVende`, `platoAbreSuHoja`, `vozDelDesplegable` (alreves9tbus 44/44; alreves9t 32/32); e2e `bus9t` § 6. Propiedades, carros y productos: no entran (línea de abajo, decisión del fundador)._
- [x] **→ 9t** · **Buscar · propiedades, carros y productos de Mercados y Tiendas en «Platos y servicios»:** no entraron en 9t-2 porque no son «trivialmente iguales» a su ficha: las propiedades nunca llevan la dirección ni el punto (cuarto en casa de quien renta), los carros llevan el total en la puerta calculado por `enLaPuerta`, y los productos de Mercados (por libra, corte o punto) y de Tiendas (tallas, existencias, apartado) tienen su propio módulo; las casas y los carros ya tienen **Buscar casa / Buscar carro** (`/buscar/inventario`). Espera la decisión del fundador (REVISION «9t-2»): si los quiere aquí, cada uno con la regla de su ficha en `lib/visible-publico.ts`. (9t-2, 19 nov) — **✓ decidido (DECISIONES 9t-2, 20 nov): no entran.** El fundador no los quiere en Buscar; quedan en Buscar casa / Buscar carro y en la ficha de su negocio. Nada que construir.
- [x] **→ 9m** · **Buscar con la voz** usa el reconocimiento del propio navegador (Safari/Chrome lo procesan en servidores de
  Apple/Google). Revisar con el fundador si se acepta o se construye uno propio antes de producción. — **✓ 9m (14 nov):** La primera vez sale el aviso (lo procesan Apple o Google, no To'Latino) con «Ahora no»; interruptor «Buscar con la voz» en Mi cuenta › Ajustes › Privacidad (`users.voice_search`); apagado, Buscar no muestra el micrófono. Decisión en REVISION 9m (reconocimiento propio: después de abrir si el fundador lo pide). Prueba: `vec9m`.
- [x] **→ 9b** · **Vocabulario de búsqueda (`search_vocab`)** se refresca en cada despliegue; con negocios nuevos todos los días — **✓ 9b-3 (13 nov):** el barrido lo refresca cada hora sin bloquear a quien busca (`buscar_al_dia`, CONCURRENTLY) y anota `search_vocab_refreshed_at` en platform_config (0133).
  hace falta refrescarlo cada hora (trabajo programado, con el resto de procesos). — _9a (11 nov): refrescar_busqueda() corre en cada despliegue y semilla (packages/db/migrar.sh); no está en el barrido: falta el refresco cada hora (derivados cacheados de 9b)._

## Panel del negocio · base (bloque 1h, 5 nov 2026)
- [x] **→ 9n** · **Aceptar una invitación al equipo (`/e/{código}`):** el SMS dice «Acepta y pon tu foto aquí», pero el diseño no
  tiene esa pantalla (quien acepta entra con su teléfono, pone foto, palabras e idiomas). **Pedir el diseño al
  fundador.** Hasta entonces las invitaciones se guardan y vencen a los 7 días; nadie puede aceptar. — **✓ 9n-2 (14 nov):** `/e/{código}` (apps/web/app/e, lib/equipo-invitacion.ts): composada con head/photos/field/chips/acts, un solo uso, vence a 7 días, solo con el teléfono invitado, tope de 8 intentos por hora, el SMS lleva el enlace; foto-palabras-idiomas. Decisión en REVISION 9n-2 (el diseño no tiene la pantalla). Guardián invitacionDeEquipoSegura; pan9n2 §1; ayuda panel-equipo-invitacion.
- [x] **SMS de invitación y de «Reenviar»:** sale con el proveedor de SMS (decisión E2, Fase 2). La pantalla dice con la
  verdad que el SMS no salió. Igual «Le avisamos por SMS» al quitar a alguien y el aviso a quien pidió unirse (quitados
  del texto hasta que existan). — **✓ 9l (14 nov):** la invitación y «Reenviar SMS» salen por SMS con el código (`equipo_invitado`, avisarTelefono como los porteros; app/panel/acciones-equipo.ts); la pantalla dice la verdad si el número pidió STOP. Los avisos al quitar a alguien y a quien pidió unirse van con el flujo de aceptar de 9n (línea nueva en «Fase 9 · 9l»).
- [x] **Secciones del panel que llegan en su fase (ocultas, no a medias):** Clientes, Mensajes, Lo que vendes (módulos,
  ítems, «Marcar agotado»), Entrega, Eventos, El Compa, Moderadores, Cobros y plan (los botones «Tu plan / Decidir /
  Pro» de las notas de la prueba), Ajustes, «Más»; apartados Información y contacto, Ubicación y zona, Reseñas,
  Novedades («Publicar novedad»), Preguntas frecuentes, Relacionados, Vacantes, Verificación y sello, Insights. Las
  tareas de la fuerza que llevan ahí (ítems, sello, correo, FAQ, reseñas) se muestran sin enlace. — **✓ 9a (11 nov):** el panel tiene sus secciones con sus fases (Clientes, Mensajes, Lo que vendes, Entrega, Eventos, El Compa, Cobros y plan, Ajustes; app/panel/); prueba adm7i, compa7e, beta8f. Lo que todavía no existe no se enlaza (guardián panelClicMudo).
- [x] **Hoy con datos reales:** pedidos, citas, reservaciones, cotizaciones, mensajes y reseñas (Fase 2–3). Hoy las cifras
  son cero porque esos módulos no existen; «Free: 0 de 10» cuenta de verdad cuando existan las operaciones en línea. — **✓ 9a (11 nov):** Hoy del panel con pedidos, citas, reservaciones, cotizaciones, mensajes y reseñas reales (lib/panel.ts, app/panel/Panel.tsx; pedidos2c, cit3b, rsv2e).
- [x] **→ 9n** · **Horario — feriados, vacaciones, días especiales propios y «Abro por temporada»** (y que el estado abierto/
  cerrado los mire): catálogo de feriados por año en el servidor + días propios. Ocultos hasta construirlos (el
  subtítulo del apartado los menciona: texto del diseño). — **✓ 9n (14 nov):** Panel › Horario: el catálogo de feriados del servidor (holiday_catalog) con un toque, vacaciones y días propios con fechas y horas, «Abro por temporada»; special_hours con status (nada se borra) y negocio_abierto los mira (también Citas, la ficha, Jobs y El Compa leen solo los activos). Guardián diaEspecialActivo; prueba neg9n paso 6; ayuda panel-horario.
- [x] **→ 9n** · **Horario distinto por módulo** (último pedido en línea, citas que dejan de entrar antes de cerrar): con Pedidos y
  Citas. — _(9n-2, 14 nov): «último pedido» ya existe (menu_settings.last_min); falta el corte de citas antes de cerrar. No entró._ — _(9n-7, 15 nov): hecho. Panel › Citas › «LA ÚLTIMA CITA TERMINA» (al cerrar / 15 / 30 min / 1 h antes; booking_policies.close_cut_min, 0155); el motor de horas lo aplica (guardián corteDeCitas); svc3a lo guarda y cit3b comprueba que la última hora sale 60 min antes._
- [x] **El Compa traduce** (Quiénes somos, rol, especialidades, palabras): Fase 7; hoy se escribe a mano. — **✓ 9a (11 nov):** decisión del plan (§6 #9 de la Fase 7, L1140): los textos del panel se traducen con el traductor propio (5h), no con El Compa.
- [ ] **→ 9n** · **Pestaña Staff de la ficha** y «Ver equipo» de «Quién está detrás» (sin botón por ahora): con las pestañas Pro.
  «Sus platos» de cada persona: con el Menú (Fase 2). — _9a (11 nov): la pestaña Staff de la ficha y «Ver equipo» no están (solo «Sus platos» en app/panel/Menu.tsx)._ — _(9n-2, 14 nov): no hay pieza de diseño para la pestaña (solo StaffPicker de reservas); no se inventó. Pedir el diseño._
- [x] **Prueba Pro al terminar** (pasar a Free, primer cobro, «decidiste seguir/no seguir»): con Cobros y plan (Fase 2);
  hoy `business_stats_cache.plan` no cambia solo el día 30. — **✓ 9a (11 nov):** prueba Pro al terminar: pasar a Free, primer cobro y «decidiste seguir / no seguir» (lib/suscripcion.ts procesar, pasarAFree, seguirConPro; plantillas pro_free, pro_charged, pro_failed); el día 30 sin que nadie entre → L377 (9k).
- [x] **Avisos de la prueba fuera del panel** (día 20, 25, último, fin: push/SMS/correo a las 10 AM): Fase 2. — _9a (11 nov): solo existe el aviso del día 25 (pro_d25 en lib/suscripcion.ts); faltan el día 20, el último día y el de fin a las 10 AM._ — **✓ 9l (14 nov):** día 20 («Te quedan 10 días», `pro_d20`) y último día (`pro_ultimo`) a las 10 AM de la ciudad, solo sin tarjeta, una vez (lib/canales/barrido.ts pruebaPro()); el día 25 ya estaba (`pro_d25`) y el fin es «pasó a Free» (`pro_free`) al terminar. Push y SMS de respaldo; por correo no (decisión en REVISION 9l).
- [x] **Super Admin del panel (triángulo):** hecho en 1i (fotos, Quiénes somos, nombre, teléfono, dirección, staff,
  cierre temporal, ocultar/suspender/cerrar, sello). El horario queda en lectura en el admin (como el prototipo).
- [x] **9g** · **Vistas:** se cuentan al servir la ficha (sin robots ni gente del negocio). Revisar con tráfico real si hace falta
  dedupe por persona/día como los contactos. — **✓ 9g (14 nov):** una vez por persona (o teléfono) y día: `business_views_daily.unicos` + `business_view_marks` (huella con la sal del día, se suelta a los 2 días); Analítica › Resumen muestra vistas y sin repetidos. El panel sigue con todas las vistas (LAUNCH «Fase 9 · 9g» → 9n). Evidencia: `ana9g` (dos vistas = +2 y +1 sin repetidos; sin correr aquí).
- [x] **→ 9c** · **Botones del sistema de diseño (`Button`) son `<div>` sin `role="button"`:** accesibilidad por teclado/lector de
  pantalla en todo el sitio. Corregir en `portar-sistema.mjs` (guardián de accesibilidad) antes de la fase 9.

## Super Admin · Negocios y Colas (bloque 1i, 5 nov 2026) — **✓ (comprobado 15 nov):** ya resuelto en 9c: `scripts/portar-sistema.mjs` (`accesibilizar`, tabla A11Y) da a cada `<div>`/`<span>` con clic del sistema rol, foco y teclado con `__ds_scope.__btn` (packages/ui/src/ds/scope.js); Button e IconButton con su parche; lo vigilan los guardianes `botonAccesible` y `clicConTeclado` y axe en el CI.
- [x] **Colas que llegan con su pantalla:** Licencias (con la ficha «Licencia»: número de licencia en Publica/panel,
  filas `licenses` en revisión, estado «No aparece»); «Crear semilla» en Recomendaciones (con Reclamar negocio y la fila
  «SIN RECLAMAR» de la categoría); Reportes de contenido/negocio/usuario, Cambios sensibles, Ciudad nueva (sus fases). — **✓ 9a (11 nov):** Colas: Licencias, «Crear semilla» en Recomendaciones con «SIN RECLAMAR», Reportes, Cambios sensibles (app/admin/Colas.tsx, lib/colas.ts; 1k, 2k, 5d); Ciudad nueva → 9i con el asistente.
- [x] **→ 9n** · **Acciones del 360° que dependen de otras piezas:** Mensaje al dueño (bandeja en el panel + SMS), Destacar 7 días
  (Destacados), Cambiar categoría / Transferir / Fusionar / Reclamos (cola Cambios sensibles), Invitar a reclamar
  (SMS), Pro de cortesía / prueba / pagos (Fase 2), quitar acceso al panel (Moderadores), pausar módulos, «Panel del
  dueño» y «Ver como cliente» de un negocio no activo (vista del equipo). Pestañas Lo que vende, Operación, Dinero,
  Contenido: con sus módulos. — _(9n-7, 15 nov): «Mensaje al dueño» hecho (app o SMS, campana y push que abren su panel; 0156; adm9n3) y «Destacar» (= Crecimiento › Destacados › Fijar, mkt:editar; adm9n3) e «Invitar a reclamar» (SMS reclamar_invita al teléfono de un negocio sin dueño, una vez cada 30 días; 0157; adm9n3). Siguen abiertas las demás acciones de esta línea._ — _(9n-8, 15 nov): «Cambiar categoría», «Transferir dueño» y «Fusionar» hechos: se piden en el 360° (o en Posibles duplicados), entran a Colas › Cambios sensibles y los aplica OTRA persona (transferir un negocio con dueño, solo un Admin); al fusionar, reseñas/seguidores/guardados pasan al que queda y la página del duplicado lleva al que quedó (0158; lib/negocio-cambios.ts; guardián cambioNegocioOtraPersona; neg9n8). Siguen abiertos: quitar acceso al panel, «Panel del dueño» y «Ver como cliente» de un negocio no activo, y las pestañas Operación/Dinero con sus módulos._ — _(9n-13, 15 nov): «Quitar acceso» / «Devolver acceso» al panel en Equipo hecho (`business_members.panel_off_*`, **0163**; accesoPanel y misNegocios lo respetan; aviso al dueño; guardián `panelSinAccesoBloqueado`; neg9n8 §4b). Siguen: «Panel del dueño» (el equipo entrando al panel de un negocio) y «Ver como cliente» de uno oculto: piden un modo solo lectura del equipo con su auditoría; queda en REVISION como decisión._ — _(9n-20, 15 nov): «Ver como cliente» de un negocio no activo hecho (solo el equipo con neg:ver, `/n/{id}?equipo=1` desde el 360°, aviso VISTA DEL EQUIPO, auditoría `negocio.ver_como_cliente`, no cuenta como vista; guardián fichaOcultaSoloEquipo, alreves9n20 5/5; e2e neg9n20). Sigue: «Panel del dueño» (solo lectura del equipo), en REVISION._ — _(9n-18, 15 nov): pestaña **Operación** hecha (Super Admin.dc.html 'oper': cifras de 90 y 30 días, vistas de 7 días, lo que tocan en la ficha, lo que le queda si es Free y las operaciones por tipo con cursor → Transacciones; lib/admin-negocio-oper.ts, N360Oper.tsx; tx:ver; neg9n8 §6). «Pro de cortesía» y «pausar módulos» ya estaban (Dinero y Lo que vende). Sigue solo «Panel del dueño» / «Ver como cliente» de uno oculto: decisión en REVISION._ — **✓ (18 nov, 9n-23):** «Panel del dueño» hecho como **solo lectura del equipo** (decisión por defecto AB, en REVISION): el 360° abre `/panel/{id}?equipo=1` en otra pestaña; solo quien es del equipo con neg:ver (dos pasos, ciudades de su rol) entra, con el aviso fijo «VISTA DEL EQUIPO · SOLO LECTURA», «Guardar» apagado y cada sección en la auditoría (`negocio.ver_panel`, visible en el historial del 360°). Las acciones siguen con `accesoPanel` (miembro del negocio): todo cambio lo rechaza el servidor. Mirar no marca leído/visto, no cobra y no abre lo cifrado (lib/vista-equipo.ts). Ayuda `admin-negocios` (ES/EN); guardián `panelEquipoSoloLectura` (alreves9n23 27/27); e2e `neg9n23` (corre en CI). Con «Ver como cliente» (9n-20), la línea queda completa.
- [x] **Avisos por SMS** al dueño (sello, ocultar, foto quitada) y al vecino que reportó o recomendó: Fase 2. Los
  textos del admin dicen «lo ve en su panel» (verdad hoy). — _9a (11 nov): el dueño recibe aviso de foto quitada y de ocultar (mod_foto, mod_hide) y el vecino el resultado de su reporte (com_rep_ok / com_rep_no). Falta el aviso del sello (verificación del negocio) y el del vecino que recomendó cuando el negocio publica._ — **✓ 9l (14 nov):** el sello decidido llega al dueño con su motivo (`sello_ok` / `sello_info` / `sello_no`, push y SMS de respaldo; app/admin/acciones-colas.ts decidirSello); quien reportó una foto recibe el resultado (`foto_rep_quitada` / `foto_rep_queda`); quien recomendó, «ya publicó» (`rec_publico`). Ocultar y foto quitada siguen en la campana y el push (moderación: sin SMS, REVISION 9l).
- [x] **Avisos del panel sin diseño propio:** «To’Latino ocultó / suspendió / cerró tu página: {motivo}» usan el patrón
  del aviso «To’Latino cerró tu página por unos días» (el diseño del panel no trae esos tres). Confirmar con el fundador. — **✓ 9a (11 nov):** los tres avisos usan el patrón de «cerró tu página por unos días» (REVISION 9a).
- [x] **→ 9n** · **Colas:** atajos de teclado J/K/A/R y acciones en lote (plan §6), vencimiento del «tomado», tope de 200 casos por
  vista (paginar cuando haga falta), SLA editables por el Super Admin (hoy en `lib/colas.ts`). — **✓ 9n (14 nov):** atajos J/K/A/R y lote en escritorio (Tomar, Asignar a…, Soltar con la barra de selección del sistema), el «tomado» vence a cola_tomado_min (barrido colasTomado, auditado), el plazo de cada cola en Configuración › Colas (cola_sla_*; SLA_SQL y slasColas los leen). Lo que queda (tope de 200 por vista y paginar) va en «Fase 9 · 9n». Prueba neg9n paso 5; ayuda admin-colas.
- [x] **→ 9n** · **Permisos:** la matriz de 0007 manda (el prototipo daba Colas a soporte, finanzas y lectura). La visibilidad por
  cola vive en código; pasarla a la base si el Super Admin la quiere editar. — **✓ 9n (14 nov):** la visibilidad de cada cola por rol vive en la base (queue_roles, sembrada con lo que decía lib/colas.ts) y la edita un Admin en Colas › Ajustes con motivo y auditoría; staff() la trae en Staff.colas.
- [x] **→ 9n** · **Lista de Negocios con OFFSET** (14 por página, tope 100 páginas) y filtros de transacciones, Stripe, licencias,
  «sin actividad 30 d», «Exportar CSV» (servidor + auditoría): con sus datos. — **✓ 9n-3 (14 nov):** paginado por cursor (llave de orden + pila `ant`), filtros Con pedidos 30 d, Sin actividad 30 d, Con cobros (Stripe), Pro sin cobros y Con licencia verificada, y «Exportar CSV» (neg:exportar, motivo, auditoría, 5 por hora). Prueba `adm9n3` paso 4; guardián `negociosPorCursor`.
- [ ] **→ 9q** · **«Teléfono verificado» del negocio** = el teléfono del negocio es el del dueño que entró con código. Verificar
  un teléfono distinto (llamada o SMS) llega con el proveedor de SMS.

## Licencia (bloque 1k, 5 nov 2026)
- [x] **Revisión cada 3 meses:** abrir el caso solo al llegar `next_review` necesita los trabajos programados (no hay
  todavía). Hasta entonces una licencia verificada sigue verificada. — **✓ 9a (11 nov):** el barrido devuelve a la cola las licencias que llegan a next_review (lib/licencias.ts barrerLicencias en lib/barrido.ts); prueba adm4ig.
- [x] **Otras categorías con licencia** (Niños/DHS, Bienes Raíces, Salud, Hogar, Auto…): el catálogo es de NEG-PRO. — **✓ 9a (11 nov):** licencias de Niños (DHS), Salud, Bienes Raíces, Autos, Iglesias y demás (lib/licencias.ts CATS_LIC_4I; 4h–4ig); qué categorías vuelven solas a revisión: L561.
- [ ] **→ 9n** · **«Quién tiene licencia aquí»** (licencia de cada persona del equipo): sin gestión diseñada en el panel ni el admin. — _(9n-2, 14 nov): sin diseño para el panel ni el admin; no se inventó UI (regla 7). Pedir el diseño al fundador._
- [x] **Pestaña Servicios de la ficha:** la tarjeta «¿Puede hacerlo por ley?» vive en el Resumen hasta que exista. — **✓ 9a (11 nov):** la ficha de Profesionales tiene su pestaña Servicios con «¿Puede hacerlo por ley?» (app/(app)/n/[id]/licencia, lib/ficha.ts; pro4k).
- [x] **Decisiones tomadas sin el diseño:** el número de licencia se escribe en el panel (campo del sistema de diseño;
  el diseño no lo tenía); plazo único 72 h (el panel del diseño decía 48 h); «revocada» se muestra como «No aparece»;
  el paso 2 de «Cómo la verificamos» dice «la quitamos de su ficha» (el diseño decía «el sello», que es otra cosa). — **✓ 9a (11 nov):** número en el panel, plazo único de 72 h, «No aparece» y «la quitamos de su ficha» (REVISION 9a).
- [x] **Chip de la tarjeta** usa el título de la semilla (`licL`); un negocio nuevo verificado aún no muestra chip. — **✓ 9a (11 nov):** el chip sale de la licencia verificada del negocio (lib/tarjeta.ts), no solo de la semilla; prueba svc4h3.

## Recuperar negocio y semillas (bloque 1j, 5 nov 2026)
- [ ] **→ 9q** · **Proveedor de SMS en producción** para el código del reclamo (R1). En el sandbox el código sale en pantalla;
  sin proveedor, producción responde «Los mensajes de texto todavía no están disponibles. Usa un documento».
- [x] **Borrar la foto del documento a los 90 días** de decidido el reclamo: necesita los trabajos programados. — **✓ 9d (14 nov):** `retener_doc_reclamo_dias` (90, Configuración › Retención), `lib/datos/retener.ts` retenerDocReclamo en el barrido; prueba datos9d (local, 61 ✓).
- [x] **→ después de abrir (DA-01)** · **Botones de Soporte** del diseño (chat / llamar) ocultos hasta que exista Soporte. — 7b (10 nov): «chat» = Soporte (`/soporte`, casos con una
  persona) ya existe y los avisos del panel traen «Escribir a Soporte»; **llamar** sigue sin construirse (no hay línea telefónica, R1). — _9a (11 nov): «chat» = Soporte (7b); «llamar» no se construye: no hay servicio de voz (R1). En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ 9n** · **Admin Negocios › pestañas «Reclamos» y «Duplicados»** e **«Invitar a reclamar»** (SMS): con sus módulos. — **✓ 9n-8 (15 nov):** Negocios › Lista · **Posibles duplicados** (pares que escribe la base al crear o renombrar: trigramas ≥ 0.75 o ≥ 0.6 con la misma primera palabra; estados POR REVISAR / VINCULADOS · SUCURSAL / NO ES DUPLICADO / FUSIÓN EN LA COLA / FUSIONADOS; «Fusionar» → Cambios sensibles; «No es duplicado» solo inserción) · **Reclamos** (por decidir + «Sin reclamar» con «Invitar a reclamar», una vez cada 30 días). Migración 0158; prueba neg9n8; ayuda admin-negocios.
- [x] **→ 9m** · **Entrada «¿Es tuyo?» desde la ficha** de un negocio: el diseño no la trae; hoy se llega desde Publica y semillas. — **✓ 9m (14 nov):** «¿Es tu negocio?» en la ficha de un negocio sin dueño → /recuperar/{id}; no sale en uno con dueño. Prueba: `vec9m`.
- [x] **Decisiones tomadas sin el diseño (confirmar con el fundador):** texto del aviso al dueño actual en su panel
  (R2), las 3 plantillas de «Rechazar», el detalle del caso en «Cambios sensibles» (compuesto con piezas del admin). — **✓ 9a (11 nov):** textos del aviso al dueño (R2), las 3 plantillas de Rechazar y el detalle de Cambios sensibles (REVISION 9a).
- [x] **9g** · **«Llamar» desde una semilla** abre el teléfono pero aún no se cuenta (la tabla `contact_taps` ya admite `seed_id`). — **✓ 9g (14 nov):** `registrarToqueSemilla` (mismas reglas que un negocio) desde la tarjeta de la semilla; Analítica › Resumen: toques, semillas y «las que más llaman». Evidencia: `ana9g` (sin correr aquí).
- [x] **→ 9b** · **Guardián de tipos de parámetros SQL:** el error «inconsistent types deduced for parameter» salió dos veces — **✓ 9b-3 (13 nov):** `parametroSinTipo` deduce el tipo de cada `$n` sin «::» desde las migraciones (lista de un insert, `set col = $n`, `col = $n`) y falla si recibe dos tipos; al revés en `alreves9b3`.
  (mismo `$n` usado como texto y uuid). Hoy lo caza la prueba punta a punta; falta un guardián estático.

## Usuarios 360° (bloque 1l, 5 nov 2026)
- [x] **→ 9n** · **Pestañas Actividad, Dinero y Comunidad** y los KPI del encabezado (pedidos, citas, Wallet, rango): con sus
  módulos. Igual la columna RANGO/ACTIVIDAD de la lista y los filtros «Con reportes», «Con saldo en Wallet», rango y
  «Promotores». — **✓ 9n-9 (15 nov):** Actividad (6j) y Comunidad (5i) ya estaban; ahora **Dinero** (solo tx:ver: cobrado 90 d, retenido, devuelto,
  tarjetas con últimos 4, últimos cobros), las cifras de arriba PEDIDOS · CITAS · RANGO, las columnas RANGO y ACTIVIDAD, «Promotores» y ORDENAR
  › Más compras / Más reportes / Rango, sobre el derivado `user_stats_cache` (**0159**, lo recalcula la base). Guardián `cifrasUsuarioDerivadas`;
  prueba usr9n9; ayuda admin-usuarios. **Wallet** (KPI, «Con saldo en Wallet», movimientos y «Ajustar») no existe en el código (solo tarjeta,
  plan fase 6 §6 #8): queda con su módulo, ver REVISION 9n-9.
- [x] **→ 9n** · **Enviar mensaje** (SMS/push, AdminMessage) y **avisos por SMS** de sanciones: con las notificaciones (Fase 2). — _9a (11 nov): los avisos de sanciones salen (mod_sancion en lib/apelaciones.ts) y existe la plantilla msg_user (lib/mensajes.ts). Falta el botón «Enviar mensaje» en Usuarios 360°._ — **✓ 9n-3 (14 nov):** Usuarios 360° › «Enviar mensaje» (app o SMS; sin enlaces; 30 por hora por persona del equipo y 3 al día por destinatario; `admin_messages` solo inserción y vaciable al borrar la cuenta) y las sanciones que quitan algo (silencio, bloqueo, suspensión, baneo) avisan también por SMS de respaldo (`mod_sancion` sin_push; la advertencia solo por la campana). Prueba `adm9n3` paso 5. El «Mensaje al dueño» de un negocio sigue abierto (necesita la bandeja del panel).
- [x] **Apelaciones** (cola de 72 h y botón en Mi cuenta): con Soporte / Confianza y seguridad. Hoy la persona ve el
  motivo y «Escríbele a Soporte». — **✓ 9a (11 nov):** apelaciones con su cola de 72 h y el botón en Mi cuenta (lib/apelaciones.ts, app/admin/Confianza.tsx; 5d); prueba com5d.
- [x] **Fusionar cuentas**: el pedido y su aplicación mueven todo lo de una cuenta a otra; se construye con un guardián
  que obligue a cada tabla nueva con `users` a declarar cómo se fusiona. No está en este bloque. — **✓ 9d (14 nov):** Usuarios 360° › Privacidad › «Fusionar con otra cuenta» → Cambios sensibles (mergeUser) → la aplica OTRA persona (`lib/datos/fusionar.ts`; `account_merges` solo inserción con `approved_by <> requested_by`); cada tabla declara `fusion` en el mapa (guardián mapaDeDatos); prueba datos9d (local, 61 ✓).
- [x] **Borrado definitivo a los 30 días** (y qué pasa con sus negocios: quedan sin reclamar): trabajos programados. — **✓ 9d (14 nov):** `lib/datos/purgar.ts` en el barrido, por el mapa; negocios sin otro dueño quedan sin dueño y su Pro termina; prueba datos9d (local, 61 ✓).
- [x] **«Ver como (solo lectura)»**, términos aceptados y avisos que recibe (Privacidad): con Mi cuenta completa. — **✓ 9d (14 nov):** Usuarios 360° › Privacidad (Ver como con motivo auditado antes de ver, Términos que aceptó, Avisos que recibe) y Mi cuenta › Privacidad › Términos que aceptaste (los Términos de uso con versión se suman en 9e).
- [x] **Decisiones tomadas sin el diseño (confirmar con el fundador):** textos de Mi cuenta y de Recomendar para la
  persona silenciada o advertida; textos al entrar (suspendida, borrándose, dispositivo bloqueado); «Silencio» y
  «Bloquear publicación» frenan Recomendar (no hay Comunidad todavía); no se sanciona ni borra a alguien del equipo. — **✓ 9a (11 nov):** textos de silencio, advertencia, suspensión y dispositivo bloqueado; desde 5c «Silencio» y «Bloquear publicación» también frenan la Comunidad; nadie del equipo se sanciona ni se borra (REVISION 9a).
- [x] **→ 9b** · **Lista de Usuarios con OFFSET** (14 por página, tope 100 páginas) y conteos con `count(*)`: cambiar a cursor — **✓ 9b-3 (13 nov):** con 1 M de cuentas: página 1 p95 50 / 48 ms y página 100 p95 49 / 56 ms (presupuesto 80 del Super Admin; cargas 43457199398 / 43460154153). Antes 900 ms: los dueños y los sancionados se cuentan sin mirar a cada persona (índice parcial de sancionados) y, sin filtros, el total es el de arriba. Se queda con páginas (tope 100).
  cuando haga falta.

## Catálogo (bloque 1m, 6 nov 2026)
- [x] **→ 9n** · **Subcategoría nueva en «Publica tu negocio»:** Publica usa la lista del diseño (lib/onb); hoy la nueva sale en la
  categoría, Buscar y el admin, no en el paso de subcategorías de Publica. — **✓ (9n-15, 15 nov):** la página de Publica lee las subcategorías vivas del Catálogo (`subcategorias_vivas`) y `catalogoVivo` (publica/logica.ts) rehace la lista del diseño con ellas: salen las nuevas, no las apagadas ni los nombres viejos de las renombradas («Yonke» → «deshuesadero», «corner store» → «Bodega de la esquina», que hasta hoy no se guardaban) (búsqueda «¿Qué haces?», «Ver más» y chips); el servidor ya las guardaba por nombre (`subcategorias_vivas`). cat1m §4b.
- [x] **→ 9n** · **Del diseño, pendiente:** mover / fusionar subcategorías, editar el nombre, plantillas de horario y placeholders
  del onboarding por categoría, activo por ciudad, límites Free/Pro editables por módulo (la matriz es de solo lectura). — **✓ 9n (18 nov):** migración 0179. Subcategorías: Editar (ES/EN), Mover (el código no cambia; «Agregar» no lo repite), Fusionar (los negocios pasan a la otra, sus sinónimos también y el nombre viejo queda como sinónimo; queda «fusionada» con su puntero y «Separar» lo deshace todo). Categoría activa por ciudad (Negocios, su página, Buscar, el mapa y Publica no la ofrecen; el servidor la rechaza al publicar) y módulo activo por ciudad (la pausa de Negocios 360° para todos los negocios de la ciudad y los nuevos; encender no quita la pausa propia). Plantilla de horario y ejemplos (nombre e ítem) de Publica por categoría, sembrados con lo que ya se veía. Límites Free/Pro (ítems, fotos Free y Pro, equipo y el techo de pedidos) en Configuración, editables por un Admin desde Módulos y Free/Pro; la ficha, el menú, el panel y Publica los leen (ninguno escrito en el código). Cada edición dice a cuántos negocios afecta, pide motivo y se audita en la misma transacción. Guardianes catalogoCompleto, categoriaPorCiudad, moduloPorCiudad, plantillasDePublica, limitesDelPlan (alrevesCat9n 29/29); e2e cat9n 51 ✓. Decisiones en REVISION «Catálogo completo».
- [ ] **→ 9n** · **Free en Servicios y Tienda:** la página de un negocio Free muestra TODOS sus servicios o productos; solo el Menú corta en el límite
  de ítems (free_items). Cortar también Servicios y Tienda (y que el panel lo diga igual) — cambia lo que hoy ven los vecinos: con el OK del fundador.
- [x] **→ 9n** · **Cotizaciones y Staff por ciudad:** su página no tiene la pausa de To'Latino (modules_off), así que el Catálogo no los apaga por
  ciudad. Darles la pausa y sumarlos a MODULOS_POR_CIUDAD. — **✓ 9n (18 nov):** ambos leen `modules_off` (clave `cot` y `staff`, las de module_types) y están en MODULOS_POR_CIUDAD (los 12). **Cotizaciones:** pre-estimado y «Pedir a hasta 3» (Auto y Hogar), «Pedir precio» de la mudanza (Transporte) y el total por escrito (Fiestas): la página no los ofrece (páginas, hoja del servicio, CTA «Llama al negocio») y el servidor rechaza el pedido con «Este negocio no recibe solicitudes de precio en línea por ahora: llama al negocio.» (`lib/modulo-pausa.ts`); los candidatos de «hasta 3» quitan al negocio pausado. **Staff:** la ficha no presenta al equipo (pestaña, riel, «Ver equipo», tarjetas, «Quién está detrás») y reservar NO cambia (elegir con quién es de Citas). Negocios 360° pausa ambos para un solo negocio (moduloPausar) y el dueño ve el motivo en su panel. Guardián moduloPorCiudad: cada clave de MODULOS_POR_CIUDAD tiene su lector (LECTORES) y una clave sin lector falla; al revés en alrevesCat9n (42/42); e2e `cat9n2` 48 ✓. Decisiones en REVISION «Cotizaciones y Staff por ciudad».
- [ ] **→ 9n** · **Categoría apagada en la ciudad · sin diseño:** su página responde 404; falta el estado «todavía no está en tu ciudad» (diseño).
- [x] **Decisiones tomadas sin el diseño (confirmar):** el nombre nuevo se escribe «español / inglés» en un solo campo;
  los módulos se listan sin la etiqueta «ACTIVO» del prototipo porque todavía no existen (llegan con sus fases). — **✓ 9a (11 nov):** nombre «español / inglés» en un campo y los módulos sin la etiqueta «ACTIVO» (REVISION 9a).
- [x] **9g** · **Búsquedas sin oferta** cuenta solo «Avísame cuando haya»; las búsquedas sin resultado (search_logs) entran con la
  analítica. — **✓ 9g (14 nov):** Búsquedas sin oferta suma «Buscaron y no hubo resultados» de `search_logs` (solo lo que buscaron 2 o más personas; las anónimas cuentan como una). Evidencia: `alreves9g` (el «2 o más») y `ana9g`.

## Analítica propia (bloque 1n, 6 nov 2026)
- [x] **→ 9b** · **Escala:** `app_events` sin particiones (BRIN por fecha); particionar por mes y resúmenes diarios cuando crezca — **✓ 9b-3 (13 nov):** 0133: `app_events` particionada por mes (BRIN en cada partición, partición por omisión que `app_events_mes` reparte), `app_events_dia` (resumen por día, ciudad, nombre, app y plataforma) y la retención `eventos_retener_meses` (13, lo que dicen las tiendas): el barrido resume el mes y suelta su partición. Medido con 5 M de eventos (PROGRESS 9b-3).
  (necesita trabajos programados). Política de cuánto tiempo se guardan los eventos (privacidad): decidir y programar.
- [x] **9g** · **Pestañas del diseño pendientes:** Dinero (MRR, conversión a Pro, devoluciones, ticket promedio), Comunidad y
  eventos, vecinos por rango, reportes por mil operaciones y tickets: con sus módulos. Envío semanal de reportes por
  correo (interruptor del diseño): con las notificaciones. — **✓ 9g (14 nov):** pestaña Dinero (MRR, conversión a Pro, devoluciones, ticket promedio, no llegaron, 8 semanas, por tipo, dinero por estado) de `metricas_dinero_dia` y `metricas_pro_dia`; Soporte y confianza con reportes por cada 1,000 operaciones y casos de Soporte; Comunidad y Eventos ya eran pestañas; reportes programados por correo (Analítica › Reportes, interruptor como el prototipo). Evidencia: funciones contra la base local con la semilla 0055; `ana9g` (sin correr aquí).
- [x] **9g** · **Embudo:** el diseño termina en «El negocio aceptó»; en la Fase 1 termina en «Contactaron» (Llamar, WhatsApp,
  Cómo llegar). Confirmar el texto con el fundador. Etiquetas cortas porque el componente de barras corta las largas. — **✓ 9g (14 nov):** Resumen suma el embudo de buscar a «El negocio aceptó» (enviaron un pedido o una cita → el negocio aceptó); el de «Contactaron» sigue. El texto queda para tu OK (REVISION 9g).
- [ ] **→ 9s** · **Grabación de sesiones (rrweb, con consentimiento)** y Web Vitals propios (HERRAMIENTAS §2 y §4): bloque aparte. — _9b-3 (13 nov): no es de la escala; va con la Analítica completa (9g)._ — _9g (14 nov): no se construyó; rrweb → 9s y Web Vitals → 9j, con su porqué en «Fase 9 · 9g»._
- [x] **9e** · **Aviso de privacidad** que diga qué mide To'Latino (sin terceros): /privacidad «Lo que no hacemos» (analítica propia, sin rastreo ni
      publicidad de terceros) y «Con quién se comparten» (docs/legal/us/privacidad.{es,en}.md). Evidencia: leg9e 72 ✓ dos veces seguidas. (9e, 14 nov)

## Menú (bloque 2a, 6 nov 2026)
- [x] **Pestaña Menú en la ficha, carrito y pedido:** hecho en el bloque 2b.
- [x] **«Lo que vendes» con los demás módulos** (Servicios, Tienda, Renta, Citas, Reservaciones, Pedidos en línea,
  Staff, Eventos, Novedades, Jobs) y «Tu herramienta» de la categoría: con sus fases. Hoy solo Menú (Comida). — **✓ 9a (11 nov):** «Lo que vendes» con todos los módulos y «Tu herramienta» de cada categoría (app/panel/; Fases 2–4).
- [x] **Traducir con El Compa** (plato, categoría, grupo): Fase 7. — **✓ 9a (11 nov):** decisión del plan (§6 #9 de la Fase 7, L1140): «Traducir» usa el traductor propio.
- [x] **→ 9n** · **«Últimos 30 días» del plato** (pedidos, vendido, puesto) y Populares por lo más pedido: con los pedidos (2b/2c). — _9a (11 nov): «Últimos 30 días» del plato (pedidos, vendido, puesto) no está en el editor del Menú._ — **✓ 9n-2 (14 nov):** «Últimos 30 días» en el editor del plato (pedidos, vendido, unidades, puesto) y Populares = fijados + lo más pedido (≥3 pedidos entregados en 30 días, máx. 6), una sola definición en lib/menu-ventas.ts. Guardián popularesPorLoMasPedido; pan9n2 §7.
- [x] **Aviso por SMS de «quedan pocos»:** la preferencia se guarda; el SMS llega con las notificaciones. — **✓ 9l (14 nov):** el pedido que cruza el umbral de Menú › Inventario (2, 3 o 5) avisa al dueño una vez (`biz_quedan_pocos`; lib/pedir.ts quedanPocos()).
- [x] **«Listo en N min»:** desde 2b sale de `delivery_settings.prep_min` (20 por defecto) + tiempo extra + el plato que más tarda.
- [x] **Fotos de ejemplo del sandbox** vienen de Pexels (como el prototipo); las de los negocios reales son propias. — **✓ 9a (11 nov):** las fotos de Pexels son solo de la semilla del sandbox; producción nace vacía (decisión I) y cada negocio sube las suyas.


## Pedir comida (bloque 2b, 6 nov 2026)
- [x] **Aceptar / rechazar, etapas (cocina, listo, entregado), SIN RESPUESTA a los 10 min, Cancelar del cliente, Clientes y
  Pedidos en línea en el panel:** hecho en el 2c.
- [x] **Proponer un cambio** (falta un plato: ChangeProposal 2k) y **Ayuda con el pedido** (APP-NEG-PEDIDO-AYUDA con
  HelpRequest y su cola): con Soporte (2i). — **✓ 9a (11 nov):** Proponer un cambio (change_proposals, 2k) y Ayuda con el pedido con su cola (lib/ayuda.ts, 2i); pruebas cambio2k, ayuda2i.
- [x] **Avisos** al cliente y al negocio (SMS / push: pedido nuevo, aceptado, listo): con las notificaciones. Hoy la
  página del pedido se actualiza sola cada 20 s y el panel al abrirlo. — **✓ 9a (11 nov):** avisos del pedido al cliente y al negocio (ord_ok, ord_ready, ord_way, ord_here, ord_no; lib/avisos.ts, app/panel/acciones-pedidos.ts; push 8c).
- [x] **Nota de cómo se recoge** (pickup_note): se edita en Entrega (DASH-ENTREGA): hecho en el 2f.
- [x] **→ 9n** · **Devolver dinero y Pedir reseña** (SMS «¿Cómo estuvo?») en un pedido entregado: con tarjeta (2d) y las notificaciones. El cliente ya escribe la reseña desde su pedido (2g). — _9a (11 nov): devolver dinero de un pedido con tarjeta existe (2d, lib/cobros.ts); falta «Pedir reseña» (SMS «¿Cómo estuvo?») en un pedido entregado._ — _(9n-2, 14 nov): «Pedir reseña» hecho (botón en el pedido entregado, una vez por pedido, ≤14 días, una por cliente por semana; SMS plantilla resena_pedir; guardián resenaPedidaUnaVez; pan9n2 §3). Devolver dinero sigue con lo de dinero (9n-3)._ — **✓ (comprobado 15 nov, 9n-13):** «Devolver dinero» sale en todo pedido cobrado con tarjeta, también el entregado (app/panel/Pedidos.tsx `puedeDev`: cobrado o devuelto en parte; solo quien tiene Cobros), total o parcial con motivo (acciones-pedidos.ts); pagos2d lo prueba. Nada más que construir.
- [x] **Pago con tarjeta** (retener al enviar, cobrar al aceptar), Wallet y cupones: 2d / Fase de Planes. Hoy solo pago en
  el local y no hay cupones. — **✓ 9a (11 nov):** pago con tarjeta: retener al enviar, cobrar al aceptar (lib/pagos, lib/cobros.ts; pagos2d); cupones de negocios (5g, lib/cupones.ts). Apple / Google Pay nativo → después de abrir (L1149).
- [x] **Delivery** (zona, envío, mínimo, propina, cómo te lo entregamos): hecho en el 2f, con efectivo al entregar.
- [x] **→ 9m** · **Hoja «Entra para pedir» (AuthSheet 2m):** el componente del sistema solo trae textos en español y no muestra
  errores; mientras, «Ir a pagar» sin cuenta usa la pantalla Entra (bilingüe) y vuelve al pago con el pedido igual. — **✓ 9m (14 nov):** `HojaEntrar` sobre la ficha (el pedido se queda igual) con el AuthSheet del sistema en ES/EN (props nuevas por `portar-sistema.mjs`) y el error del servidor (`role="alert"`). Pruebas: `vec9m` (en inglés, código malo), `menu2b`.
- [x] **→ 9c** · **Accesibilidad del sistema de diseño:** `Button` es un `div` sin `role="button"` ni teclado (lo cazó la prueba del
  2b). Corregir en `packages/ui` y sumar la regla a la revisión de accesibilidad. — **✓ (comprobado 15 nov):** ya resuelto en 9c: `scripts/portar-sistema.mjs` (`accesibilizar`, tabla A11Y) da a cada `<div>`/`<span>` con clic del sistema rol, foco y teclado con `__ds_scope.__btn` (packages/ui/src/ds/scope.js); Button e IconButton con su parche; lo vigilan los guardianes `botonAccesible` y `clicConTeclado` y axe en el CI.
- [x] **Mi cuenta › Pedidos** (la lista de los pedidos de la persona): 2h. Hoy se llega por el enlace del pedido. — **✓ 9a (11 nov):** Mi cuenta › Pedidos (app/(app)/cuenta/pedidos); prueba cuenta2h.
- [x] **Super Admin › Transacciones** (línea de tiempo por pedido): 2i. Hoy el 360° muestra cuántos pedidos van este mes. — **✓ 9a (11 nov):** Super Admin › Transacciones con la línea de tiempo (app/admin/Transacciones.tsx, 2i/4g).
- [x] **→ 9m** · **Alergias en el menú del cliente:** el panel las guarda; el prototipo del cliente no las muestra. Preguntar al
  fundador dónde salen. — **✓ 9m (14 nov):** La hoja del plato trae «LLEVA O ES · LO MARCÓ EL NEGOCIO» con las etiquetas del panel (picante, vegetariano, sin gluten, pescado o mariscos, lácteos, huevo, maní o nueces). Decisión en REVISION 9m. Prueba: `vec9m`.
- [x] **→ 9n** · **Hora del pedido programado** con el reloj del negocio: los horarios que cruzan la medianoche se programan solo hasta las 11:30 PM. — **✓ 9n-2 (14 nov):** los horarios que cruzan la medianoche se programan hasta una hora antes de cerrar, con el reloj del negocio («12:30 AM · de madrugada»). Guardián programadoCruzaMedianoche; pan9n2 §7b.

## Reservaciones de mesa (bloque 2e, 6 nov 2026)
- [x] **Cambiar una reservación ya confirmada** (el cambio queda pendiente y la actual sigue en pie): hecho en el 2k
  (6 nov); el lado del panel compuesto, pendiente del OK del fundador (REVISION 4).
- [x] **→ 9t** · **«Avísame si se libera» (lista de espera) y «Otros restaurantes con mesa»** en la pantalla de «no pudo»: con las
  notificaciones (SMS). — _9a (11 nov): «Avísame si se libera» existe para citas (lib/citas.ts) y la lista de espera de boletos (lib/espera.ts); falta en la pantalla «no pudo» de una reservación de mesa, con «Otros restaurantes con mesa»._ — _9m (14 nov): pasa a 9t (lo del vecino que queda antes de encender): no cupo en 9m: la lista de espera de una mesa y «Otros restaurantes con mesa» en la pantalla «no pudo»._ — **✓ 9t (19 nov · 0180):** «Avísame si se libera a esa hora» (`reservation_waitlist`, estados, una viva por persona/hora/personas; lib/mesa-espera.ts): solo si esa hora sigue llena con el mismo motor; el barrido de cada minuto, con el candado del restaurante, le GUARDA la mesa a la primera de la fila (retención a su nombre, `rsv_espera_min` de Configuración › Avisos, 10 de fábrica) y le avisa UNA vez (`rsv_libre`, push primero, SMS de respaldo, enlace a la mesa; en sus horas de silencio no se le ofrece); «Tomar la mesa» / «No, gracias»; Mi cuenta › Avisos › Tus alertas con «Quitar»; Super Admin › Transacciones muestra el estado de la lista. «Otros restaurantes con mesa» (`otrosConMesa`): misma ciudad, activos, Pro, Reservaciones encendido y sin pausa, la hora libre más cercana con `areaLibre`, ≤ 24 candidatos en 6 lecturas, ≤ 5. Panel: nada nuevo (sin diseño; REVISION). Guardianes `esperaMesaUnaVez`, `otrosConMesaDeLaCiudad` (alreves9t2 31/31); e2e `rsv9t` 37 ✓ en local. Ayuda `reservar-mesa`.
- [x] **Avisos por SMS** (al confirmar, el día de la reservación, al proponer otra hora) y al restaurante (solicitud
  nueva): con las notificaciones. Hoy la pantalla se actualiza sola cada 20 s y el panel al abrirlo. — **✓ 9a (11 nov):** avisos de reservaciones (rsv_ok, rsv_alt, rsv_no, rsv_chg_*) y al restaurante (biz_req); app/panel/acciones-reservas.ts; prueba rsv2e.
- [x] **Evento privado** (grupos grandes, APP-NEG-EVENTO-PRIVADO): hoy se ofrece Llamar; la solicitud de evento llega con
  Cotizaciones. — **✓ 9a (11 nov):** evento privado con su solicitud, propuesta y depósito (6i, lib/evento-privado.ts); prueba evt6i.
- [x] **→ 9n** · **Historial de no-show del cliente** visible para el restaurante (cuántas veces no llegó): con Mi cuenta / Usuarios 360°. — **✓ 9n-2 (14 nov):** la reservación dice cuántas veces no llegó a ESE negocio en el último año (solo lo del negocio; el panorama completo es del Super Admin). Guardián noShowSoloDelNegocio; pan9n2 §4.
- [x] **Plan Pro:** Reservaciones es de Pro; el botón «Ver Pro» del candado espera la Fase de Planes. — **✓ 9a (11 nov):** el candado lleva a Pro con «Ver Pro» (app/panel/pro-cta.ts, 2m).
- [x] **Fotos de Pexels** (semilla) no cargan en el entorno de pruebas sin salida a internet: la tarjeta de la solicitud
  muestra el fondo gris. En el sandbox real sí cargan. — **✓ 9a (11 nov):** solo pasa en local sin salida a internet; en el sandbox cargan (nota, sin cambio).

## Entrega y delivery (bloque 2f, 6 nov 2026)
- [x] **App To'Latino Repartidor** (`/repartidor`): sin pantallas en el diseño (pregunta 6 en `docs/REVISION.md`). Con
  ella llegan: foto al dejarlo en la puerta (prueba de entrega), espera de 5 min si no abren, mapa en vivo del
  repartidor, «Tus repartidores» (invitar con código), Despacho y Cuadre de efectivo en el panel. Mientras, el negocio
  marca «Salió en camino» y «Entregado» en su panel, y el pago no promete la foto. — **✓ 9a (11 nov):** App To'Latino Repartidor (/repartidor, 2l y 8e): foto al dejarlo, espera, mapa en vivo, Tus repartidores, Despacho (app/repartidor, lib/repartidor.ts, lib/ruta-vivo.ts); pruebas rep2l, app8e.
- [x] **Enlace de seguimiento por SMS** al cliente (app externa) y avisos «en camino» / «entregado»: con las notificaciones. — **✓ 9l (14 nov):** el SMS de «va en camino» lleva el enlace del pedido (notif_templates.sms_enlace: ord_way, merc_camino, cita_camino, caja_salio, chofer_salida, ord_tarde), donde está el seguimiento (también el de la app externa), y «Tu pedido llegó» al entregar (`ord_entregado`, una vez).
- [x] **→ después de abrir (DA-02)** · **App externa conectada de verdad** (DoorDash Drive / Uber Direct por API): hoy el negocio pide el repartidor en la
  app externa y pega el enlace. Conectarla sería un servicio externo nuevo: decisión del fundador. — _9a (11 nov): conectar DoorDash Drive / Uber Direct es un servicio externo nuevo (regla 3): decisión del fundador. En `docs/DESPUES-DE-ABRIR.md`._
- [x] **Delivery con tarjeta** (envío y propina cobrados en la app): con el 2d. Hoy solo efectivo al recibir. — **✓ 9a (11 nov):** delivery con tarjeta: envío y propina (2f/2d; app/repartidor, lib/cobros.ts); prueba dlv2f4.
- [x] **→ 9t** · **Calles del Censo (TIGER) en el sandbox:** se cargan con `.github/workflows/direcciones.yml`; en el entorno local
  de pruebas se usan calles sintéticas. Producción las carga en la fase 9.

## Reseñas (bloque 2g-1, 6 nov 2026) — **✓ 19 nov:** el despliegue del sandbox las carga solo (`infra/pruebas/deploy.sh` 3e, unidad `tolatino-direcciones`); estado-sandbox 44603798811: `/api/direcciones?q=40 N Church St Hazleton` y `435 Hamilton St Allentown` responden con calidad «numero» (el número exacto del tramo del Censo).
- [x] **Rango y puntos** del vecino en la tarjeta («SARGENTO · 23 RESEÑAS», «+15 PUNTOS»): hecho en 5f (desde Sargento; +15 si la reseña
  verificada sumó). Falta solo la nota de rango en «Tu reseña» del formulario de escribir (texto del diseño, sin dato nuevo).
- [x] **«Ver traducción» (D3)** en reseñas y respuestas: con el servicio de traducción. — **✓ 9a (11 nov):** «Ver traducción» propia en reseñas y respuestas (5h, lib/traduccion.ts); prueba com5h.
- [x] **→ 9m** · **«Lo que más mencionan»** (temas): se calcula del texto; hoy no sale. — **✓ 9m (14 nov):** `review_topics` (0143) lo calcula el barrido (`temasResenas`, incremental, diccionario ES/EN en `lib/temas.ts`); Reseñas trae «LO QUE MÁS MENCIONAN» con 2+ menciones. Prueba: `vec9m`.
- [x] **Preguntas de cada categoría** en «Lo que importa» (belleza, autos, hogar, salud…): con la fase de cada categoría. Hoy:
  Comida; las demás escriben estrellas, texto y fotos. — **✓ 9a (11 nov):** preguntas de reseña por categoría (Fase 4: res4g, res4m, res4s, res4z, noc4d).
- [x] **Reseña de una cita** (VERIFICADA · CITA) y **de una reservación** desde su pantalla: la mesa ya cuenta como verificada;
  el botón en la pantalla de la reservación terminada llega con Mi cuenta (2h). — **✓ 9a (11 nov):** reseña verificada de una cita y de una reservación desde su pantalla (3c/2h; res4g, res4m).
- [x] **Ayuda con el pedido** desde una reseña de 2★ o menos: con Soporte (2i). — **✓ 9a (11 nov):** una reseña de 2★ o menos ofrece «Ayuda con…» (Fase 4: noc4d, res4s).
- [x] **Avisos** (al negocio: reseña nueva; al autor: respuesta, resultado de un reporte): con las notificaciones. — _9a (11 nov): el aviso de una respuesta del negocio y el resultado de un reporte existen en la bandeja; no hay plantilla de «reseña nueva» al negocio en notif_templates._ — **✓ 9l (14 nov):** «Reseña nueva» al dueño, una vez por reseña (`biz_resena`, lib/resenas.ts).
- [x] **→ 9n** · **El negocio «quiere arreglarlo»** (propuesta en la respuesta) y **editar la respuesta**: el panel del diseño no los tiene. — **✓ 9n-2 (14 nov):** «Quiero arreglarlo» al responder (≤3 estrellas) y editar la respuesta (3 veces, 7 días, historial en review_reply_history solo inserción); el cliente y la página lo ven («quiere arreglarlo», «editada»). Guardián respuestaDeResenaConHistorial; pan9n2 §5.
- [x] **Auto-moderación** («5 reseñas sin transacción en 10 min» → cola) y filtros de reseñas sospechosas en Contenido: con
  Contenido (2i). — **✓ 9a (11 nov):** auto-moderación de reseñas en ráfaga a la cola (lib/colas.ts, lib/barrido.ts; Confianza) — 5d.
- [x] **Mi cuenta › Reseñas** (escritas / por escribir): con Mi cuenta completa (2h). — **✓ 9a (11 nov):** Mi cuenta › Reseñas (app/(app)/cuenta, 2h); prueba cuenta2h.
- [x] **Semilla:** solo Sabor Dominicano trae reseñas de ejemplo (pregunta 8). — **✓ 9a (11 nov):** la semilla del sandbox trae reseñas de un solo negocio a propósito (pregunta 8); producción nace vacía.

## Novedades (bloque 2g-2, 6 nov 2026)
- [x] **«Hoy en el barrio»** en la portada (lo de las últimas 24 h de la ciudad, StoryCard) y su chip en la publicación. — **✓ 9a (11 nov):** «Hoy en el barrio» en la portada y su chip (5e, lib/hoy.ts); prueba com5e.
- [x] **→ 9n** · **Cupón para seguidores** (código, compra mínima, usos): con los cupones en el pago (2d / Planes). — _9a (11 nov): los cupones de negocios existen (5g); falta «Cupón para seguidores» como tipo de novedad._ — _(9n-2, 14 nov): no entró: cambia lo que se cobra (cupones en el pago) y queda con el bloque de dinero._ — **✓ 9n-21 (15 nov):** novedad «Cupón para seguidores» (código, descuento, mínimo, usos, vence siempre; 0169), el código solo para quien sigue, «Código de cupón / Aplicar / Quitar» y la línea del cupón en el pago (diseño del prototipo), lo decide el servidor al crear el pedido (lib/cupon-seguidores.ts: en vivo, sigue, una vez, quedan usos, mínimo), impuesto sobre lo que queda y comisión sobre lo que paga el cliente, uso en follower_coupon_uses (vuelve si el pedido no sigue: trigger); pedido, panel y Transacciones lo dicen. Guardián cuponDelServidor (alreves9n21 9/9); e2e cup9n21; ayuda.
- [x] **→ 9n** · **Evento y vacante** como tipo y como botón: con Eventos (y Jobs, ya hecho: falta el botón «Ver vacante» en una novedad). **«Escribir»**: con Mensajes. — _9a (11 nov): falta el botón «Ver vacante» en una novedad y «Escribir» con Mensajes._ — _(9n-2, 14 nov): «Ver vacante» hecho (link_kind job, sale solo con la vacante abierta; pan9n2 §9). «Escribir» con Mensajes sigue abierto._ — **✓ 9n-12 (15 nov):** «Escribir» como botón de una novedad (diseño lk 'msg': «Escríbele a {negocio}» · Escribir → Mensajes con el negocio; solo si recibe mensajes). **0162**; nov2g.
- [x] **→ 9n** · **«Repetir»** (todos los días, lun · mié · vie…) y **«Avisar a tus seguidores»**: con las notificaciones. — _(9n-2, 14 nov): «Avisar a tus seguidores» hecho (una vez por novedad, 2 al día, respeta Lo que traen hoy / Ofertas; guardián novedadAvisaUnaVez). «Repetir» (días de la semana) sigue abierto: pide un trabajo del barrido que republique la novedad._ — **✓ 9n-11 (15 nov):** «Repetir» en el editor (diseño schedBlocks: QUÉ DÍAS, Sale a las, CADA VEZ SE VE, HASTA CUÁNDO); la base calcula la primera vez y el barrido la vuelve a sacar (`novedad_siguiente` / `novedad_fin`, **0161**), se salta los días que el negocio cierra y avisa a los seguidores solo la primera vez. Guardián `novedadRepetida`; nov2g; ayuda panel-novedades.
- [x] **→ 9n** · **PEDIDOS** que salen de una novedad (hoy el detalle muestra comentarios en su lugar). — **✓ 9n-2 (14 nov):** el detalle de una oferta muestra los pedidos al precio de la oferta mientras estuvo en vivo (pedidos, unidades, vendido); se calcula al leer. pan9n2 §9. Una novedad que no es oferta no cuenta pedidos (no hay forma de atribuirlos).
- [x] **→ 9m** · **Reportar una novedad o un comentario** desde la página (la cola «Reportes de contenido» ya acepta novedades y
  comentarios; falta el botón en la tarjeta, que el diseño no trae). — **✓ 9m (14 nov):** «Reportar esta publicación» en cada novedad → Super Admin › Contenido (una vez por persona; ocultarla cierra los reportes abiertos). Prueba: `vec9m`.
- [x] **→ 9n** · **Elegir fotos de tu galería** en el editor (hoy se suben nuevas). — **✓ 9n-2 (14 nov):** el editor ofrece «O elige de tu galería»: se copian a la novedad, la galería no cambia. pan9n2 §9.

## Jobs (bloque 2g-3, 6 nov 2026)
- [x] **Avisos por SMS** de cada respuesta a la persona y de cada solicitud nueva al negocio: con el proveedor de SMS y las
  notificaciones. Hoy se ven en la solicitud y en Hoy. — **✓ 9l (14 nov):** `job_reply` ya llevaba SMS; `biz_job` (solicitud nueva al negocio) pasa a SMS de respaldo del push (0142).
- [x] **→ 9m** · **«Avísame de nuevas vacantes»** (vecinos) y el aviso al publicar: con las notificaciones. — _9l (14 nov): pasa a 9m: la suscripción va en la pantalla de vacantes de Buscar (L311, 9m); la plantilla y el barrido siguen el patrón de «Avísame cuando haya» de 9l._ — **✓ 9m (14 nov):** En Buscar «empleo»: «Avísame de nuevas vacantes» (search_alerts kind «vacantes», una por ciudad); el barrido avisa una vez por vacante (`vacante_nueva`, de 9 a 20 h, hasta 3 al día). Prueba: `vec9m`.
- [x] **→ 9n** · **«Traducir con El Compa»** en el editor: con El Compa. — _9a (11 nov): falta «Traducir con El Compa» en el editor de vacantes (solo existe en el Menú: app/panel/Menu.tsx)._ — **✓ 9n-2 (14 nov):** en el editor de vacantes y en el del plato (app/panel/acciones-traducir.ts, traductor propio; sin traductor lo dice). pan9n2 §9.
- [x] **→ 9m** · **Mis solicitudes** en Mi cuenta (lista de las J-… de la persona y las vacantes guardadas): con 2h Mi cuenta. — _9a (11 nov): falta «Mis solicitudes» en Mi cuenta (lista de las J-… y las vacantes guardadas)._ — **✓ 9m (14 nov):** Ya estaba servido: Mi cuenta › Empleos (las J-… con su estado, 2h) y Guardados › Vacantes. Revisado contra lo servido en 9m.
- [x] **→ 9m** · **Reportar una vacante** desde la página (la cola «Reportes de contenido» aún no acepta vacantes; el diseño no trae
  el botón). — **✓ 9m (14 nov):** «Reportar esta vacante» en la página de la vacante (teléfono y escritorio) → la cola de Contenido acepta «job» (0143). Prueba: `vec9m`.
- [x] **→ 9m** · **Vacantes en Buscar y en la portada de la ciudad** («Empleos en Hazleton»): el diseño las ubica en la pestaña del
  negocio; decidir si van en Buscar. — **✓ 9m (14 nov):** Van en Buscar (hasta 3 que encajan, «empleo» las trae todas) con «Avísame de nuevas vacantes». La portada de la ciudad no las lleva (el diseño las ubica en el negocio). Prueba: `vec9m`.

## Mi cuenta (bloque 2h, 6 nov 2026)
- [x] **Borrado definitivo a los 30 días** de lo que pidió la persona (`users.delete_at`, `delete_reason`): un trabajo
  programado borra perfil, direcciones, guardados, reseñas y comentarios, cierra solicitudes y quita los pedidos de la
  cuenta (lo que la pantalla promete). Hoy solo queda programado y se cancela al entrar. — **✓ 9d (14 nov):** purga por el mapa (`data_map`, `purge_runs`/`purge_items`, `datos_purga_pendiente`); entrar solo cancela ANTES de la fecha; el mismo teléfono = cuenta nueva; prueba datos9d (local, 61 ✓).
- [x] **Verificar el correo** (enlace) y **recibos por correo**: con el proveedor de correo. — **✓ 9l (14 nov):** el enlace es de un uso y solo vale el último que se pidió (email_verifications.revoked_at); recibos de pedido, mesa, Pro y boletos (con los botones de Wallet). avi9l sección 5 y 6.
- [x] **Avisos al teléfono** que respeten `users.notif_prefs` (pedidos, reservas, empleos, negocios guardados, correo,
  horas de silencio) y el aviso «cambiaste tu número» al número viejo. — _9a (11 nov): las preferencias y horas de silencio se respetan (Mi cuenta › Avisos, lib/avisos.ts; 2h/8c). Falta el aviso «cambiaste tu número» al número viejo._ — **✓ 9l (14 nov):** «Tu número de To'Latino cambió» al número viejo (`cuenta_tel_cambio`, crítico; lib/perfil.ts cambiarTelefono).
- [x] **→ 9t** · **Boletos, Mensajes, Pagos y Wallet, Apartados, platos y eventos guardados, Ayuda y soporte, Descargar mis datos,
  letra más grande, ajustes de la comunidad**: con sus fases (REVISION 11). — _9d (14 nov): «Descargar mis datos» hecho (Mi cuenta › Ajustes › Privacidad; prueba datos9d). Lo demás de la lista se revisa contra lo servido en 9m._ — _9m (14 nov): Revisado en 9m contra lo servido: Boletos, Mensajes (en vivo), Pagos y movimientos, Descargar mis datos, Ayuda y Soporte, ajustes de la Comunidad ya están. Quedan: los Apartados en una lista de Mi cuenta, los platos guardados (el plato no se guarda todavía) y la letra más grande._ — **✓ 9t (19 nov):** los Apartados vivos en Mi cuenta › Pedidos › Todos (diseño ordersV: LISTO/ESPERANDO/FALTA ALGO/EN PLAN, VENCE, AL RECOGER, «Cómo llegar» con el punto público, «Ver el negocio»; `apartadosActivos`, guardián `apartadosEnMiCuenta`) y «Letra más grande» en Ajustes › Idioma y pantalla (users.big_text, 0180; el marco de la app la aplica desde el servidor en la primera pintura; guardián `letraGrandeDelServidor`); e2e `bus9t` (sin scroll de lado a 390 en 6 pantallas). Los platos guardados pasan a la línea de abajo (sin diseño del control).
- [x] **→ 9t** · **Platos guardados:** la hoja del plato no tiene control de guardar en el diseño (el prototipo tampoco); la lista «Platos y productos» de Guardados sí (favV). Propuesta en REVISION «9t» (el cuadro del corazón de la barra de la vacante junto al contador); con el OK se construyen el control, la tabla (solo inserción, `removed_at`), la acción y la lista (un plato quitado u oculto sale «No disponible», nunca rompe). (9t, 19 nov) — **Hecho (19 nov, OK del fundador):** migración 0193 `item_saves` (nada se borra: `removed_at`; una viva por persona y plato; disparador), `lib/platos-guardados.ts` (la regla de la ficha), `platoGuardar`, el corazón (50 px, `aria-pressed`) a la izquierda del contador, Guardados › «Platos y productos» con «Pedir» y «No disponible», mapa de datos (archivo `platos_guardados`, purga, fusión), guardián `platosGuardadosSinBorrar` (alreves9tplatos 27/27), e2e plat9t, ayuda mi-cuenta.
- [x] **Invita vecinos con código** (quién invitó a quién) cuando exista la gamificación. — **✓ 9a (11 nov):** invita vecinos con código (lib/invitar.ts, 5f/5g); prueba com5f.
- [x] **→ 9m** · **Alertas de búsqueda** («Avísame cuando haya») listadas en Avisos con «Quitar». — **✓ 9m (14 nov):** Mi cuenta › Avisos › «Tus alertas» lista las de búsqueda y las de vacantes, cada una con «Quitar» (queda `removed_at`, no se borra). Prueba: `vec9m`.

## Ayuda con el pedido y Soporte (bloque 2i, 6 nov 2026)
- [x] **→ 9n** · **Devolución a la tarjeta y reponer con un pedido nuevo sin costo**: con Stripe (2d) y el Repartidor. — _9k (14 nov): la devolución a la tarjeta desde la ayuda ya existe (7b «Resolver y devolver»; ahora repartida entre cobros). Reponer es crear un pedido de $0 que sigue el flujo del negocio y del Repartidor: va con lo diferido del negocio y el Repartidor (9n)._ — **✓ 9n-4 (14 nov):** «Reponer sin costo» en el panel (al responder la ayuda) y «Resolver y reponer» en Colas: un pedido NUEVO de $0 (pay_mode 'none', $0 por plato, fuera del tope de Free) con los platos de la solicitud, aceptado y con su código de entrega (sigue el flujo del negocio y del Repartidor); uno por solicitud (help_requests.replacement_op_id único, 0148). «Resolver y devolver» también en la ayuda de un pedido. lib/ayuda.ts reponerEn; guardián reponerSinCosto; din9n4 F1.
- [x] **Soporte completo**: tickets por WhatsApp y correo, macros ES/EN, primera respuesta y CSAT; ayuda con citas y reservaciones. — 7b (10 nov):
  casos en la app, macros ES/EN, plazo de primera respuesta en horas hábiles y «¿Se resolvió?» hechos. Falta: **WhatsApp** (7h) y **correo
  entrante** (§6 #16, sin fecha). — **✓ 9l (14 nov):** correo entrante por SES (solo lo firmado; lib/correo/entrante.ts) y la respuesta del equipo por correo y por WhatsApp dentro de las 24 h (lib/soporte-canales.ts).
- [x] **Avisos** al negocio de una solicitud nueva y al cliente de la respuesta (SMS/push). — **✓ 9a (11 nov):** avisos de Ayuda: al negocio biz_help y al cliente help_reply (lib/ayuda.ts); prueba ayuda2i.
- [x] **El Compa** antes de abrir la solicitud (el prototipo lo pone primero). — 7d (10 nov): la hoja 2as sale antes del formulario en las 11
  páginas de «Ayuda con …»; apagada, al tope o con solicitud abierta, el formulario de siempre.

## Notificaciones (bloque 2j, 6 nov 2026)
- [ ] **→ 9q** · **SMS de verdad:** con la clave de Telnyx (`TELNYX_API_KEY`, `TELNYX_FROM`) en los secretos del entorno de producción
      y el registro 10DLC, los avisos salen solos (`lib/avisos.ts`). Hoy en el sandbox quedan «en modo pruebas». El
      reintento con espera ya existe (`lib/avisos.ts`, guardián `smsConReintento`): la línea sigue abierta solo por la clave real y el 10DLC.
- [x] **Push en las apps** (Fase 8): el mismo aviso como push; la plantilla ya dice qué grupo es. **Hecho en 8c (11 nov):** Web Push de verdad; APNs y
      FCM contra simuladores hasta que estén las llaves (ver «Fase 8 · 8c»).
- [x] **Anuncios in-app** (secNotif «Anuncios»): banner de un día en el home de la ciudad. Falta el banner en el inicio. _Hecho en 9f (14 nov): `announcements` (0136) con desde/hasta (31 días como máximo), para todos o solo vecinos con cuenta; el banner sale arriba del Inicio de la ciudad (InfoCard) y se crea y se retira en Super Admin › Textos y páginas › Home por ciudad (nada se borra; auditoría). Evidencia: cms9f (vivo, próximo, vencido, retirado y solo vecinos, en ES, EN y 390)._ La pestaña «Anuncios» de Notificaciones del diseño no se construyó: el banner se maneja desde Home por ciudad.
- [x] **Plantillas que faltan** porque su función aún no existe: código de entrada como plantilla editable, pedido tarde,
      recibo por correo, propuesta de evento privado, citas (confirmada / otra hora), devolución, evento cancelado, sello
      decidido, ciudad abierta, resumen semanal. Se agregan con su función. — **✓ 9l (14 nov):** código de entrada editable (`cuenta_codigo`), pedido tarde (`ord_tarde`), sello decidido, ciudad abierta (`ciudad_abierta`, el barrido avisa a la lista de espera de una ciudad abierta), resumen semanal (negocio `biz_resumen_semana` y el correo «Resumen semanal del barrio»); el recibo por correo, la propuesta de evento privado (`evp_propuesta`), las citas (`cita_ok`, `cita_alt`), la devolución (`pay_refund`) y el evento cancelado (`evt_cancelado`) ya existían. avi9l: las 21 nuevas en ES y EN.
- [x] **Cifras de entrega y apertura** (secNotif: entregados, abiertos, costo SMS): necesitan el webhook de Telnyx y push. **Push hecho en 8c**
      (Notificaciones › Push: entregados al proveedor, abiertos desde el push, SMS ahorrados); falta la entrega del SMS (webhook de Telnyx). — **✓ 9l (14 nov):** Super Admin › Notificaciones › SMS y WhatsApp: entregados, en reintento, fallidos y sin proveedor por el webhook firmado de Telnyx (y WhatsApp por los statuses de Meta). El costo por SMS va con la cuenta de Telnyx (línea nueva → 9q).
- [x] **Avisos que la pantalla ya promete y ahora pueden salir:** reporte de foto («te avisamos el resultado»), invitación al
      equipo, «Avísame cuando haya», recomendar. Engancharlos a `avisar()` con su plantilla. — **✓ 9l (14 nov):** reporte de foto, invitación al equipo, «Avísame cuando haya» y recomendar salen; guardián promesaSms SIN excepciones (cada promesa dice qué plantilla la cumple y que alguien la manda).

## Pagos con tarjeta (bloque 2d, 6 nov 2026)
- [ ] **→ 9q** · **Cuenta de Stripe (modo prueba y luego real) + Connect Express.** Claves en los secretos del entorno, por el formulario
      seguro: `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY` y `STRIPE_WEBHOOK_SECRET` (endpoint `/api/stripe/webhook`, eventos
      `account.updated`, `payment_intent.succeeded`, `payment_intent.canceled`, `charge.refunded`, `charge.dispute.created`).
      Sin clave: el sandbox usa el simulador; producción deja la tarjeta apagada (candado + guardián `simuladorAislado`).
- [x] **→ 9k** · **3D Secure:** hoy, si el banco pide verificación extra, se pide otra tarjeta. Falta completar la acción con Stripe.js (también aplica al envío de la tienda, 4q-2, y al pedido del mercado).
      (`handleNextAction`) y confirmar el pedido después. — **✓ 9k (14 nov):** la hoja «Tu banco pide confirmar» (app/(app)/pago/Verificacion.tsx: Stripe.js handleNextAction; en el sandbox, el banco simulado con la tarjeta 4000 0027 6000 3184) y la verificación a nombre de quien paga (payment_actions, 0141); la pantalla vuelve a enviar con la misma llave y la pasarela reusa la retención verificada (nunca cobra dos veces; lib/pagos/pasarela.ts verificacionPrevia). En pedidos, el mercado, el envío y el abono de la tienda (4q-2), el pago del plan de apartado y los boletos; lo que nadie verifica vence en el barrido. Guardián tresDSecure; prueba din9k paso 1; los demás flujos, en la línea nueva de «Fase 9 · 9k».
- [x] **→ 9k** · **Disputas:** el webhook las marca y deja auditoría; falta la cola «Disputas» (120 h) con evidencia (Super Admin). — **✓ 9k (14 nov):** Super Admin › Transacciones › Disputas (`/admin/transacciones/disputas`, la cola de 120 h con plazo y estado de la evidencia) y en el caso de Colas los archivos para el banco (recibo en PDF, conversación sin teléfonos, constancia de entrega), subidos por la API de archivos y enviados en un solo envío (lib/disputas.ts responderDisputa; dispute_evidence). Guardián disputaConEvidencia; prueba din9k paso 4.
- [x] **→ 9k** · **Pagos al banco (Payout) y conciliación diaria** Stripe ↔ libro propio (guardián del dinero, HERRAMIENTAS 20):
      hoy Stripe paga según su calendario; falta fijarlo a martes y el reporte diario de diferencias. — **✓ 9k (14 nov):** los pagos al banco, fijos los martes (cuentaCrear con el calendario semanal del martes; reanudar vuelve al martes; Configuración › Dinero `pagos_banco_dia` = 2, no editable), el libro `payouts` (webhook payout.*; en el sandbox, lib/pagos-banco.ts el martes) y la conciliación diaria Stripe ↔ libro en el barrido (lib/conciliacion.ts; recon_runs / recon_diffs de solo inserción; Planes › Ingresos › Conciliación; «EL DINERO NO CUADRA» en Inicio; la alerta al equipo). Guardianes conciliacionDiaria y pagoAlBancoMartes; prueba din9k paso 3.
- [x] **→ 9k** · **Quitar una tarjeta guardada** desde Mi cuenta (Pagos) y el Wallet de To'Latino. — **✓ 9k (14 nov):** Mi cuenta › Ajustes › Pagos (`/cuenta/pagos`, USR-PAGOS: tus tarjetas con «Quitar»; queda «removed», con Stripe se desliga del cliente; la que paga Pro de un negocio no se quita sin cambiarla antes). El Wallet de To'Latino todavía no existe: va con «Pagos y Wallet» de Mi cuenta (→ 9m, arriba). Prueba din9k paso 6.
- [x] **Depósitos de citas, boletos y apartados** (comisiones 8 %, 5 % + $1, 6 % ya están en `fee_rules`): llegan con sus
      bloques. Super Admin › Planes › Comisiones (programar cambios con 30 días) también. — **✓ 9a (11 nov):** depósitos de citas, boletos y apartados con sus comisiones (Fases 3, 4 y 6) y Super Admin › Planes › Comisiones con cambios programados (app/admin/Planes.tsx, lib/admin-planes.ts); prueba adm5i.
- [x] **Recibo por correo** del pedido pagado (Fase 2, con el correo). — **✓ 9l (14 nov):** reciboPedido al terminar (lib/pedidos.ts y lib/repartidor.ts), a un correo confirmado con «Recibos» encendido.

## Repartidor (bloque 2l, 6 nov 2026)
- [ ] **→ 9r** · **App de tienda (Capacitor)** «To'Latino Repartidor» apuntando a `/repartidor` (decisión B) con su ícono; ubicación
      en vivo con permiso del sistema (mapa en vivo para el cliente y el negocio, plan §1.4) y push. _Ubicación en vivo y mapa del cliente y del negocio: hechos en 8e (11 nov; ver «Fase 8 · 8e»); la cáscara existe desde 8a y el push desde 8c. Faltan la firma y las tiendas (8h)._ — _9a (11 nov): cáscara (8a), ubicación en vivo y mapa del cliente y del negocio (8e), push (8c) hechos. Faltan la firma y las tiendas._
- [ ] **→ 9w-6** · **Llamada y mensaje enmascarados** (hoy el botón llama al número real del cliente, solo mientras la entrega está activa). — _Vuelve a pendiente por la decisión AZ (3 dic): llamar con número oculto (Telnyx Voice) entra antes de abrir, solo con el tramo activo, entre el repartidor y quien recibe o entrega; lo construye 9w-6 (plan `docs/diseno/plan/repartidor-envios-mandao.md` §5.1, Paquete AZ #1). El mensaje dentro de la app ya está hecho (9n, abajo) y se queda._ — **✓ 9n (14 nov), la parte del mensaje:** decisión del plan (§6 #20, R1: sin servicio de voz): «Llamar» es al negocio y al cliente se le escribe dentro de la app (frases fijas o un texto corto sin teléfonos ni enlaces; delivery_messages solo inserción; aviso ord_rep_msg). El repartidor nunca recibe el teléfono del cliente (guardián sinTelefonoAlRepartidor). Prueba neg9n paso 3.
- [x] **→ 9n** · **Prueba de entrega** (foto, código del cliente) y **código de recogida** del negocio. — **✓ 9n (14 nov):** foto privada (privado/e/, /api/entrega/foto con permiso y auditoría) o el código del cliente con tope de intentos; código de recogida del negocio; la base exige la prueba si el negocio la pide (operations_prueba). Guardián entregaConPrueba; prueba neg9n paso 3; ayuda repartidor-prueba-de-entrega.
- [x] **→ 9n** · **Ofertas con cuenta regresiva y asignación automática**; entregas múltiples (batch); programados con recordatorio. — **✓ 9n (14 nov):** la oferta con cuenta regresiva a uno o a todos los repartidores en línea; «Aceptar» inicia la ruta (L1267); vence a oferta_seg y el negocio lo sabe. La asignación automática, los lotes (batch) y los programados con recordatorio van en «Fase 9 · 9n» (§6 #21: lotes después de abrir). Prueba neg9n pasos 1–2.
- [x] **→ 9n** · **Super Admin › Repartidores (ADM-DLV)**: lista, 360°, incidencias (cola) y sanciones. — **✓ 9n (14 nov):** lista con filtros y cursor, 360°, incidencias (cola «entrega», resolver con motivo) y sanciones (aviso, suspensión, baneo; levantar). Sección «dlv» en la matriz. Prueba neg9n paso 4; ayuda admin-repartidores.
- [ ] **→ 9w-1** · **Repartidores de To'Latino** (registro, verificación, payout por Stripe Connect). — _9a (11 nov): «más adelante», por ciudad (§3.9), pasó a `docs/DESPUES-DE-ABRIR.md` como DA-03. **Vuelve por la decisión AZ (3 dic): entra antes de abrir**; sale de DESPUES y su plan es `docs/diseno/plan/repartidor-envios-mandao.md`. Las piezas, cada una con su línea y su destino, están en «Repartidor independiente, Envíos y Mandao (decisión AZ, 3 dic)» al final de esta lista; esta línea se cierra cuando se cierren todas._
- [x] **→ 9c** · **Accesibilidad:** el botón base ya es accesible (guardián `botonAccesible`); revisar el resto de piezas del sistema
      que usan `div` con onClick (auditoría por clase, decisión T).

## Plan Pro (bloque 2m, 6 nov 2026) — **✓ 9c (14 nov):** los 190 clics mudos del sistema pasan por el motor de `scripts/portar-sistema.mjs` (tabla A11Y; `__ds_scope.__btn`); el guardián `sistemaClicMudo` quedó en cero (antes tope 190) y `panelClicMudo` también (antes 18); prueba a11y9c.
- [x] **→ 9k** · **Reloj del servidor** (systemd timer o similar) que llame al proceso del plan cada hora, además del proceso «al usar
      la app» de hoy: que el día 30 llegue aunque nadie entre. — _9a (11 nov): el proceso del plan corre al abrir el panel (lib/panel.ts → suscripcion.procesar); no está en el barrido central: el día 30 no llega si nadie entra._ — **✓ 9k (14 nov):** el proceso del plan corre en el barrido central (lib/barrido.ts «planPro», cada minuto con su tope de 5 min por proceso): el día 30 llega aunque nadie abra el panel. Guardián barridoCompleto.
- [x] **Super Admin › Planes** (secPlan): suscripciones, MRR, extender prueba, cortesía, precio y comisiones programadas
      con 30 días (fee_rules ya lo soporta en datos). — **✓ 9a (11 nov):** Super Admin › Planes: suscripciones, MRR, extender prueba, cortesía, comisiones programadas (app/admin/Planes.tsx, lib/suscripcion.ts extenderPrueba/darCortesia); prueba adm5i.
- [ ] **→ 9s** · **Recibo por correo** de cada cobro de Pro e **impuesto** si aplica (consultar con el contador antes de la fase 9).
- [x] **→ 9k** · **3D Secure fuera de sesión** en renovaciones: si el banco pide verificación, avisar al dueño con un enlace para
      confirmar (hoy cuenta como intento fallido). — **✓ 9k (14 nov):** la renovación que pide 3-D Secure deja la verificación a nombre del dueño (hasta el próximo intento) y le avisa «Tu banco pide confirmar el cobro de Pro» con el enlace `/pago/verificar?pi=<pi>` (la misma hoja; Stripe.js confirmCardPayment con su tarjeta); al confirmar, el período se completa una sola vez (lib/suscripcion.ts completarRenovacion; también por el webhook payment_intent.succeeded). Antes de otro intento o de pasar a Free, la verificación vieja se mira (si ya cobró, no se cobra otra vez) y se suelta. Sigue contando para el calendario de 3 intentos, sin el aviso de «cobro fallido». Prueba din9k paso 2.

- [x] **→ 9t** · **Mensajes (2p):** tiempo real con WebSocket/SSE en vez de preguntar cada 4–5 s; fotos en el chat; «El Compa contesta
  por ti» y «Sugerir respuesta» (Fase 4); mensajes vecino ↔ vecino (Comunidad); traducción ES↔EN sugerida; aviso push. — _9m (14 nov): Hecho en 9m: en vivo con SSE propio (`/api/vivo`, LISTEN/NOTIFY; sin preguntar cada 4–5 s, guardián `mensajesEnVivo`); El Compa y vecino ↔ vecino ya estaban. Quedan: fotos en el chat y la traducción ES↔EN sugerida._ — _9t (19 nov): fotos en el chat (vecino en Mi cuenta y negocio en el panel; PRIVADAS bajo «privado/m/», sin metadatos, topes en el servidor, revisadas por el modelo propio al subirlas: bien → se ven; marcadas o sin servicio → «Foto en revisión» y caso en Colas › Medios; las ven solo las dos partes y el equipo con caso abierto, auditado; Mensajes reportados las muestra) y «Ver traducción» ES↔EN en la conversación (el traductor propio de 5h, misma caché y tope, solo para las partes; el Super Admin ve el original). Migración 0185, guardián `fotoMensajePrivada` (+ `traductorFueraDeTx`, `mensajesTapados`), alreves9tmsg 27/27, e2e msg9t escrita (sin correr aquí: sin Docker). El aviso push ya sale por 8c (avisar → push). Lo que queda va abajo («Mensajes · lo que quedó de 9t»)._
- [ ] **→ 9u** · **Mensajes · lo que quedó de 9t:** (1) correr **msg9t** en el CI (no corrió en la sesión que la escribió: sin Docker ni base); (2) ~~fotos y
  «Ver traducción» en los mensajes **entre vecinos** (Comunidad › Mensajes, `dm_messages`): mismo camino (privado/m/, `fotoMensajePrivada`), no se hizo~~
  **✓ 19 nov:** migración **0187** (media `'dm'` privada bajo privado/m/ — `media_dm_privada` —, `dm_messages.media_id`/`lang`, un mensaje no cambia su
  foto ni su idioma, la foto es de quien escribe, «Foto · Photo» como último texto, aviso en vivo al decidir la foto, `ugc_translations` `'dm_message'`;
  de paso arregla `dm_messages_body_check`, que hacía fallar la purga de una cuenta con mensajes entre vecinos); la misma ruta de subida con `para=dm`
  (solo con la Comunidad completa; el tope por hora cuenta las dos), `lib/mensajes-vecinos.ts` (tomarFoto/ponerFoto en la transacción del envío, después
  de los bloqueos; idioma antes de la transacción; `fotoDmVecino`; `FUENTE_TR_DM`), ver la foto: las dos personas sin bloqueo y el equipo solo con caso
  abierto (medios o reporte: `admin-dm.ts dmFotoConReporte`), auditado; Colas › Medios «Foto de Mensajes entre vecinos» y Mensajes reportados con la foto;
  la purga de 24 h (`lib/mensajes-purga.ts`) y la de la cuenta (traducciones) también las cubren. Pantalla `comunidad/mensajes/[id]/Chat.tsx` (foto,
  «Quitar foto», «Foto en revisión», «Foto quitada», «Ver traducción»). Guardián **fotoDmPrivada** (+ fotosSinEnviarSePurgan y traductorFueraDeTx
  ampliados), alreves9tdm 29/29, e2e **dm9t** (local: §1, §2 y F1 verdes; **F2 —subida real, metadatos, 413/415/403, purga de 24 h— solo corre con el
  almacén de fotos: falta correrla en el CI**). Ayuda: `docs/ayuda/comunidad-vecinos-seguir-bloquear-y-mensajes.md`;
  (3) ~~el barrido que purga las fotos subidas y **nunca enviadas** (`media.owner_kind = 'chat'`, `owner_id = 'pendiente'`, más de 24 h: hoy quedan
  privadas y sin dueño visible, solo para quien las subió)~~ **✓ 19 nov:** `lib/mensajes-purga.ts` en el barrido (fotosSinEnviar), mismas 24 h que tomarFoto, fila con purged_at; msg9t §5b, guardián fotosSinEnviarSePurgan, alreves9tpurga 6/6; ~~(4) la foto que el equipo **aprueba** llega en vivo al panel (RefrescoVivo) y a Mi cuenta
  (vuelve a traer desde la foto en revisión), pero la notificación al otro lado no se repite: si no tiene la conversación abierta, la ve al abrirla.~~ **✓ 19 nov:** al aprobarla (`decidirFotoCom`, solo lo que estaba en revisión) la otra parte recibe el aviso de siempre con «Foto · Photo» una vez: `avisarFotoAprobada` (biz_msg al equipo que lleva Mensajes / msg_user al cliente; nada con la conversación bloqueada) y `avisarFotoDmAprobada` (dm_message; nada con la conversación cerrada, bloqueo o silencio). Guardián **fotoAprobadaAvisa**, alreves9tfotoaviso 9/9, msg9t y dm9t («recibe el aviso de la foto (una vez)»; dm9t verde en local).
  **21 nov:** (1) hecho: `msg9t` (56 ✓) corre en verde en el CI (confirmación completa 44856657972, 21 nov, todo dos veces sobre la misma base).

- [ ] **→ 9q** · **Correo (2q) · para encender en producción:** cuenta de Amazon SES fuera del «sandbox» de SES, dominio verificado con
  DKIM y SPF (+ DMARC) en Cloudflare, y en los secretos del entorno `SES_ACCESS_KEY_ID`, `SES_SECRET_ACCESS_KEY`,
  `SES_REGION`, `CORREO_DE` (p. ej. recibos@tolatino.com) y `TOLATINO_URL`. Rebotes y quejas (SNS → webhook) para dejar de
  mandar a correos que rebotan. Reloj propio para reintentos (hoy: perezoso, al usar la app). Resumen semanal (Comunidad).

- [x] **→ 9k** · **Disputas (2r):** suscribir el webhook de Stripe a `charge.dispute.created/updated/closed`; adjuntar archivos de
  evidencia (foto de entrega, recibo en PDF) por la API de archivos de Stripe; alerta al equipo 3 días antes del plazo. — **✓ 9k (14 nov):** el webhook ya aplica charge.dispute.created/updated/closed (2r); los archivos de evidencia por la API de archivos (lib/pagos/stripe.ts stripeArchivo; pasarela.subirEvidencia, en el contrato con stripe-mock) y la alerta al equipo 3 días antes del plazo (lib/dinero-alertas.ts «dispute_due», `disputa_alerta_dias`). Suscribir el endpoint a esos eventos en la cuenta real va con 9q (línea nueva de «Fase 9 · 9k»).
- [x] **→ 9c** · **Accesibilidad del sistema de diseño (bloque propio, antes de la fase 9):** quedan 193 `onClick` en `<div>/<span>` sin
      rol ni teclado en `packages/ui/src/ds` (AdminBar 23, Thread 18, SiteHeader 17, Patio 11, DeliveryPrefs 10, OnbTopBar 10,
      CompaFrame 10, MenuItemRow 9…). Se corrigen con nombre y estado en `scripts/portar-sistema.mjs` (como Button, IconButton,
      PostCard, Chip y el Booking); el guardián `sistemaClicMudo` no deja que suban y pide bajar el tope. — **✓ 9c (14 nov):** los 193 (190 contados por el guardián) son botones con rol, foco, Enter/Espacio y nombre; los contenedores con controles dentro (tarjetas, buscador con ciudad, fila del plato) entran por su nombre; los fondos de hojas y zonas repetidas son `role=presentation`. Nombres EN y 147 clics de las pantallas: ver «9c-2» abajo.
- [x] **Fotos privadas de ayuda y de citas:** las fotos de «Ayuda con la cita» (recibos, cómo quedó) y las de referencia de
      una cita se guardan con dirección imposible de adivinar pero pública (`/medios/n/…`). Antes de abrir: moverlas a
      `privado/` y servirlas con permiso (la persona, el negocio de esa cita y To'Latino). — **✓ 9a (11 nov):** fotos de ayuda y de citas en privado/ servidas con permiso (app/api/ayuda/foto/[id], guardián fotoAyudaPrivada); pruebas ayu4if, sop7b.
- [ ] **→ 9s** · **Impuesto de Auto y Hogar (validar con contador):** el diseño dice «6 % de PA solo en piezas o materiales». En PA la
      mano de obra de reparación de vehículos suele ser gravable y en mejoras a inmuebles el contratista paga el impuesto
      de los materiales. Antes de producción: confirmar la regla y dejarla en datos por ciudad y categoría (bloque 4d).
- [ ] **→ 9s** · **Ley HIC de PA (contratistas del hogar):** el fundador decidió no mostrarla; el servidor topará el depósito de
      trabajos de Hogar de más de $1,000 a un tercio (bloque 4b/4d). Confirmar con abogado antes de abrir.


## Fase 4 · 4d (estimado y dinero de Auto y Hogar)
- [ ] **→ Paquete 9-4** · Plantillas del estimado para producción: hoy son las líneas de ejemplo del prototipo (solo en pruebas). El fundador
      aprueba la lista por categoría (o se arranca sin plantillas).
- [x] Renovar retenciones de más de 7 días corre al abrir el panel (Hoy). En producción: tarea programada cada hora
      (mismo `repararEstimados`), para que no dependa de que el negocio abra el panel. — **✓ 9a (11 nov):** renovar retenciones de más de 7 días corre en el barrido central cada minuto (lib/barrido.ts: renovarRetenciones, repararEstimados; servicio «barrido» del compose); prueba renov4d, barr.
- [x] **→ 9n** · Rechazo de tarjeta al aprobar el estimado: sigue el mismo camino del Booking (error, elegir otra), sin prueba
      punta a punta propia todavía. Agregarla con la tarjeta 0002. — _9k (14 nov): el camino del rechazo es el de siempre (pagos2d lo prueba en pedidos con la 0002); la prueba propia del estimado necesita armar la cita de Auto/Hogar con su estimado (como est4d): va con las pruebas del negocio (9n)._ — **✓ 9n-4 (14 nov):** prueba propia: din9n4 B (plomería, hogar) aprueba con la 0002 → «Tu banco la rechazó. Prueba con otra tarjeta.», nada retenido y el estimado sigue; elige otra (la 3184) → la hoja del banco → retenido con ESE cobro; «algo más» con «No fui yo» y luego la 4242.
- [x] **→ 9k** · Si la base falla justo después de retener (entre la pasarela y el commit), la retención queda suelta hasta que
      Stripe la suelte (7 días). Conciliación diaria contra Stripe (PaymentIntents `requires_capture` sin fila). — **✓ 9k (14 nov):** la conciliación diaria marca la retención suelta (`requires_capture` en Stripe sin fila en el libro ni verificación viva) como diferencia «Retención suelta» con su alerta (lib/conciliacion.ts kind hold_orphan). Probado contra la base local (la corrida y sus dos filas) y en din9k paso 3.
- [ ] **→ 9s** · Validar con el contador: impuesto de PA solo sobre piezas/materiales en reparaciones de carro y de casa (tax_rules).

## Fase 4 · 4f (planes)
- [x] El barrido de planes (cobro del período, próxima visita, fin de la pausa) corre al abrir el plan o el panel de Hoy.
      En producción: tarea programada cada hora (`barrerPlanes()` sin filtro) para que los cobros no dependan de que alguien
      mire. — **✓ 9a (11 nov):** el barrido de planes corre en el barrido central (lib/barrido.ts: planes.barrerPlanes({})); prueba plan4f, barr.
- [x] **→ después de abrir (DA-04)** · Planes semanales, quincenales, por temporada y por nevada: hoy se piden llamando; decidir si entran en la app. — _9a (11 nov): planes semanales, quincenales, por temporada y por nevada: se piden llamando; entran si el fundador los pide con datos reales. En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ 9n** · Recordatorio 24 h antes de cada visita del plan: usa el de las citas (3c); confirmar que sale para citas de $0. — _9a (11 nov): plan_visita existe (0053_planes.sql); falta confirmar con una prueba que el recordatorio de 24 h sale para una visita de $0._ — **✓ 9n-4 (14 nov):** confirmado y mejorado: el recordatorio no mira el dinero y la visita del plan recibe «Mañana es tu visita» con su franja (plan_visita, la plantilla de 0053 que nadie usaba) en vez del de la cita. Guardián recordatorioVisitaPlan; din9n4 G1 (visita de $0 → un aviso con la franja, una sola vez).

## Fase 4 · 4f-2 (renta de herramienta)
- [x] El barrido de rentas (vencer apartados de 48 h, aviso de tarde, renovar depósitos de más de 6 d 20 h, daños sin
      respuesta en 72 h) corre al abrir la renta o el panel de Hoy. En producción: tarea programada cada hora
      (`barrerRentas({})`). — **✓ 9a (11 nov):** el barrido de rentas corre en el barrido central (lib/barrido.ts: rentas.barrerRentas({})); prueba renta4f.
- [x] **→ 9n** · Editor de artículos de Tienda/Renta en el panel (nombre, precio por día, depósito, unidades, foto): llega con
      Tiendas; mientras, los artículos salen de datos. — _9a (11 nov): falta el editor de artículos de Renta en el panel (nombre, precio por día, depósito, unidades, foto)._ — _(9n-2, 14 nov): no entró (editor completo con fotos, depósito y unidades; queda para después de este bloque)._ — **✓ (9n-16, 15 nov):** Tu herramienta › «Lo que rentas» (Hogar y Transporte): agregar, editar (fotos, nombre ES/EN, qué incluye, precio por día, depósito, unidades; millas en Transporte), encender/apagar y quitar (removed_at, sin rentas vivas). Las unidades nunca bajan de las apartadas o fuera (stock_left = unidades − vivas). app/panel/RentaArticulo.tsx + acciones-rentas.ts (auditoría renta.articulo.*); renta4f §10–11. Pantalla compuesta con bloques (el diseño no la trae): en REVISION.
- [x] Si el depósito no se pudo renovar (el banco ya no deja), hoy solo se avisa al negocio: decidir si se le pide al
      cliente devolverla antes. — **✓ 9a (11 nov):** si el banco no deja renovar el depósito se avisa al negocio y no se le pide nada al cliente (REVISION 9a).
- [x] Rentas en Super Admin › Transacciones (pestaña propia junto a citas y pedidos): bloque 4g. — **✓ 9a (11 nov):** rentas en Super Admin › Transacciones (4g); prueba tx4g.

## Fase 4 · 4f-3 (apartar productos)
- [x] El barrido de apartados (sin respuesta a tiempo, no pasó en 48 h) corre al abrir el apartado, la ficha o el panel de
      Hoy. En producción: tarea programada cada 15 min (`barrerApartados({})`). — **✓ 9a (11 nov):** el barrido de apartados corre en el barrido central cada minuto (lib/barrido.ts: apartados.barrerApartados({})); prueba apt4f.
- [ ] **→ 9q** · «Avisos por SMS» del apartado: salen cuando estén las llaves de Telnyx (lista del fundador); hoy quedan en la
      bandeja de avisos y el SMS en modo pruebas.
- [x] Editor de artículos de Tienda en el panel (precio, existencia, foto, nueva/usada, medida): con Tiendas. — **✓ 9a (11 nov):** editor de artículos de Tienda con existencia y talla (4n/4q, app/panel/acciones-retail.ts); prueba prod4n, apt4q.
- [x] Apartados en Super Admin › Transacciones y en Mi cuenta: bloque 4g. — **✓ 9a (11 nov):** apartados en Super Admin › Transacciones (4g) y en Mi cuenta; prueba tx4g.

## Fase 4 · 4g-2 (ayuda con la visita)
- [x] **→ 9n** · Reserva de garantía a $0 desde la ayuda aceptada («que vuelva sin cargo»): Booking con `warr` (sin depósito ni
      retención) en vez de coordinar por Mensajes. — **✓ 9n-4 (14 nov):** «Reservar la visita sin cargo» en la ayuda (Auto y Hogar, «que vuelva sin cargo» aceptado por el negocio) → el Booking del mismo servicio con ?warr=H-…: $0, sin depósito ni tarjeta, fuera del tope de citas; el servidor vuelve a mirar que es suya, del mismo negocio y servicio, aceptada y sin usar; una por solicitud (warranty_op_id único). Guardián garantiaSinCargo; din9n4 F2.
- [x] **→ 9k** · Si se devuelve más que un cobro (estimado + «algo más»), hoy sale del de más saldo: repartir entre cobros. — **✓ 9k (14 nov):** lib/cobros.ts devolverOperacion reparte la devolución entre los cobros con saldo (del de más al de menos), cada parte con su llave `<idem>-p<cobro>` (reintentar no devuelve dos veces); la ayuda con la cita y Transacciones devuelven por ahí. Guardián devolverRepartido; probado contra la base local ($14 de $10 + $6 → 10 + 4; el reintento no repite).

## Fase 4 · 4g-3
- [x] **9g** · Analítica de Hogar y Auto: aprobado vs. cobrado, llegó en la franja, tiempo de respuesta a emergencias, % de
      pre-estimados que terminan en cita. — **✓ 9g (14 nov):** pestaña Hogar y Auto (pre-estimado y presupuesto → cita, emergencias y su respuesta, llegó en la franja, no llegó, aprobado contra cobrado y extras). Evidencia: funciones contra la base local con la semilla (10 visitas, 7 «Llegué», 4 en la franja); `ana9g`.
- [x] **→ 9n** · Configuración en el Super Admin: plazos (pre-estimado 24 h, presupuesto 48 h, emergencia 15 min, apartado 48 h) y la
      regla de impuesto (tax_rules) editables con motivo; hoy viven en el código y en datos. — **✓ 9n-6 (15 nov):** los cuatro plazos entran a Sistema › Configuración › Hogar y Auto (0150: `sol_pre_h` 24 h, `sol_pq_h` 48 h, `sol_em_min` 15 min, `apartado_h` 48 h; editables con motivo y auditoría). El motor los lee al enviar (lib/solicitudes.ts `respond_by` con cfgSql; lib/apartados.ts horasApartado) y cada solicitud o apartado guarda el suyo; el estado `/pre/…`, Presupuestos, la Tienda de la ficha y los avisos `biz_pq` ({horas}/{hours}) y `em_nadie` ({min}) dicen el valor (guardián plazoAbiertoSeLee). La regla de impuesto sigue abajo.
- [x] **→ 9n** · **4g-3 · tax_rules editables con motivo:** la tabla (por ciudad y categoría: `parts_bp`, `labor_bp`, `effective_from`; 20 filas en la semilla) solo se escribe en migraciones/semilla; no hay pantalla en el Super Admin para cambiarla. Hace falta una pieza nueva (lista por ciudad + «nueva regla desde» con motivo, como Comisiones de Planes): se pregunta al fundador antes de componerla (regla 7). (9n-6, 15 nov) — **✓ 9n-19 (15 nov):** Super Admin › Planes › **Impuestos** (compuesto como Comisiones; decisión por defecto AB en REVISION): la vigente y las programadas por ciudad y categoría, «Programar cambio» con motivo → una regla NUEVA (partes/precio o mano de obra; ahora, el 1.º del mes que viene o el 1.º de enero, hora del este). **0166**: quién y por qué, solo inserción (trigger). La firma del recálculo de Autos usa la regla VIGENTE de cada ciudad (antes `max(id)`: una regla futura no recalculaba el día que entraba). Guardián `impuestoSoloNuevo` (alreves9c); adm9n3 §12; ayuda admin-planes.
- [x] **→ 9k** · «Devolver» desde Transacciones para cobros de planes y rentas. — **✓ 9k (14 nov):** Transacciones › «Devolver» también en planes (PL-) y rentas (T-), de lo cobrado neto, repartido entre los cobros de cada período (devolverTx + devolverOperacion); la lista de la pantalla y la del servidor coinciden (devolverCoincide).


- [x] **→ 9o** · **DATOS_SECRET (4j):** respaldar la llave del cifrado de columna de producción (op_private) en un lugar seguro fuera del servidor; sin ella, las notas vivas (máx. 30 días) quedan ilegibles. — **✓ 9o (14 nov):** DATOS_SECRET (y QR, VAPID, AUTH, LLAVERO, RESPALDO_LLAVE y la llave age de cada máquina) va cada día en el **sobre de recuperación** de su máquina, cifrado para la llave de recuperación y subido al almacén (`respaldar.sh sobre`, backup_runs «sobre»); una máquina reconstruida lo recibe (`recuperacion.sh`, `scripts/produccion/reconstruir.sh`). Guardián secretoConDueno (no puede salir del sobre); probado con age de verdad en `pruebas/infra/sellado.test.sh` (17/17). La corrida en máquinas, en el ensayo (línea de abajo, «Fase 9 · 9o»).

- [ ] **→ 9s** · **Pro · cobrar en la app (4l):** hoy nada de Profesionales se cobra en la app (Preguntas #1 del plan Salud/Pro: honorarios de abogados, IOLTA, CROA). Verificar con abogado antes de encender cobros para los no legales.
- [ ] **→ 9s** · **Salud · HIPAA (4j):** consulta legal sobre si To’Latino es «business associate» de los consultorios antes de producción (Preguntas #2).

## Fase 4 · 4m (Doctores y Profesionales: reseñas y ayuda)
- [x] Acceso «vidrio roto» del Super Admin a una foto o nota de Salud: hoy queda en la auditoría al abrirla; falta pedir un
      motivo escrito antes de mostrarla (plan §3). — **✓ 9j (14 nov):** la foto de una ayuda de Salud pide el motivo antes (Colas › «Ver con motivo»,
      `break_glass` solo inserción, 10 minutos, auditoría `ayuda.foto.vidrio`); sin él la ruta contesta 404 al equipo. Las notas de Salud (op_private) el
      Super Admin no las ve nunca (guardián privacidadSalud). Guardián `vidrioRoto`; `ayu4m` al día (no corrió aquí: necesita Garage).
- [ ] **→ 9s** · La lista de términos de PRIVADO (`lib/resenas-filtro.ts`) es corta (diagnósticos y medicinas comunes): ampliarla con
      un listado revisado por alguien de salud antes de abrir, y medir falsos positivos en reseñas reales.
- [ ] **→ 9o** · Fotos privadas de ayuda: confirmar en el servidor real que Garage borra el objeto (el sandbox lo prueba contra el Garage local). — _9o (14 nov): el ensayo lo mide en la máquina de la base (sube 1 MB a medios/privado/, lo borra por la API S3 y comprueba que ya no está; GARAGE_BORRA en las cifras). No corrió aquí: va con el ensayo (línea «Fase 9 · 9o»)._
- [x] **→ 9n** · Configuración (Fase 5): hacer editables los plazos de Doctores y Profesionales **5i:** ya se leen de Sistema › Configuración (un solo lugar, con límites) pero en SOLO LECTURA hasta que sus textos lean el valor (ver «5i · Plazos de la Fase 4» abajo). (2 h «no aceptamos su seguro», 24 h — _(9n-5, 15 nov): hecho. Los textos y avisos dicen el valor de Configuración (guardián plazoAbiertoSeLee) y 0149 abre las claves; la purga de lo privado va por razón (guardián purgaPorRazon)._
      cancelar, 30 d total por escrito, 24/48 h ayuda, 30 d notas, 90 d fotos de ayuda).

## Fase 4 · 4p (pedido del mercado)
- [x] **→ 9n** · «Pedir OK por $X más» cuando el peso real pasa lo retenido (hoy el mercado tiene que cortar menos). — **✓ 9n-4 (14 nov):** «Pedir OK por $X más» (la base calcula lo que falta); «Está bien, cobrar» es el OK: retiene esos $X como cobro 'extra' en la MISMA tarjeta (con la hoja de 3-D Secure) y liquida entre las dos retenciones sin pasar de lo de cada una; «No, que corten»; sin el OK no se marca listo; la base no deja cobrar de un cobro más de lo retenido (payments_cobro_hasta_lo_retenido). Guardianes okPorMas y capturaMercado; din9n4 D.
- [x] **→ 9n** · Sustituto que se vende por libra (hoy solo por unidad). — **✓ 9n-4 (14 nov):** el sustituto puede ser por libra: se proponen las libras de la línea que no había (o 1 lb), el cliente ve el precio por libra y, aceptado, entra como línea por peso (se pesa con su foto). Guardián sustitutoPorLibra; din9n4 D.
- [x] **→ 9n** · Envío del mercado con repartidor propio en /repartidor (hoy «Va en camino» / «Entregado» los marca el mercado). — **✓ (17 nov):** migración **0177**: el envío del mercado (`market_order`, delivery) recibe sus códigos al aceptarse, la ruta en vivo vale para él (`ruta_activa`, `operations_ruta`) y la base no lo cierra con repartidor sin la prueba DE ESE repartidor (`operations_prueba`). `lib/reparto-comun.ts` (número y tipo de lo que lleva el Repartidor) en lib/repartidor*.ts, lib/ruta.ts, /repartidor y /api/ruta|repartidor; «Está listo · para el repartidor» cuando el mercado tiene repartidores en la app (si no, el camino de antes), ofrecer/asignar/«Ofrecer solo» solo cuando está listo, «Recogí» con el código de recogida, prueba siempre obligatoria, y lo real se cobra al «Entregado» del repartidor (`liquidarMercado`, idempotente; si el cliente ya aprobó, no cobra otra vez). Panel › Entrega para el mercado; el detalle muestra el estado del repartidor, el código, el mapa y la prueba en vez de sus botones («Va en camino · lo llevo yo» y «Quitar» quedan); el cliente ve quién lo lleva, el mapa y su código; Super Admin › Transacciones (repartidor y «Ver recorrido») y Repartidores › 360°. Guardián `mercadoConRepartidor` (alrevesMercRep 21/21; alreves8e/9n al día); e2e `merc9n` 57 ✓; ayuda ES/EN (pedido-del-mercado, repartidor, panel-entrega, repartidor-prueba-de-entrega, admin-repartidores); decisiones en REVISION («Envío del mercado con el repartidor»).
- [x] **→ 9n** · Recordatorio a los 10 min si el cliente no toca «Está bien, cobrar» (hoy se cobra lo real al recoger o entregar). — **✓ 9n-4 (14 nov):** a los 10 min de mandar el peso sin «Está bien, cobrar», un recordatorio (merc_rec10, una vez por peso mandado); después, como antes, lo real al recoger o entregar. Guardián okPorMas; din9n4 D.
- [x] Pruebas viejas que borran datos compartidos del sandbox (pagos2d borra todas las cuentas de cobro y tarjetas): aislarlas. — **✓ 9a (11 nov):** pagos2d ya no borra datos compartidos: solo deja a Sabor Dominicano sin cuenta de cobro (la prueba la vuelve a conectar) y quita (no borra) las tarjetas de Marisol; ayuda2i y cit3e tampoco borran ya todas las solicitudes de ayuda ni la cola (pruebas/e2e/pagos2d.cjs 22 ✓).
- [ ] **→ 9s** · **Layaway (4r) — leyes por estado sin verificar:** PA/NJ/NY tienen reglas de layaway (aviso por escrito, devolución,
  cargos máximos). Hoy la red es el acuerdo por escrito aceptado (texto, hora, IP, versión, inmutable). Revisar con abogado antes
  de la fase 9 y ajustar `lay_cancel_pct` máximo por estado. También: Super Admin › Transacciones con el detalle del plan
  (pagado / falta / atrasado) y la cola de cancelaciones disputadas van en 4s.

- [x] **→ 9c** · **QtyStepper (sistema de diseño) sin teclado ni nombre accesible** (7 nov, 4y-1): los botones − / + son `div` con onClick, sin role ni aria-label. Lo usan el Booking de viajes, el carrito y los productos. Arreglarlo en `packages/ui` (role=button, tabIndex, aria-label «Uno menos / Uno más») y ampliar el guardián botonAccesible a `packages/ui/src/ds`. — **✓ 9c (14 nov):** «Uno menos» / «Uno más» (ES/EN con las props `decLabel`/`incLabel`; los cinco usos de las pantallas las pasan), role=button, foco y Enter/Espacio; el «+» del plato dice «Agregar», «Quitar» o «Cantidad: N» en el idioma de la pantalla.
- [x] **Barrido central (sin él no se vence nada si nadie mira)** — HECHO en el sandbox (0078, servicio «barrido», guardián barridoCompleto). Falta repetirlo en el docker-compose de PRODUCCIÓN cuando se encienda (fase 9) (7 nov, 4y-3b): vencer solicitudes y liberar retenciones (citas, fiestas, viajes, mercado, apartados), precios y totales vencidos, recordatorios y el aviso «tu salida todavía no sale» solo corren cuando alguien abre una página. Hace falta un proceso que los corra cada minuto (endpoint interno con token del entorno + servicio del docker-compose que lo llama). Bloque siguiente a 4y-3b.
- [ ] **→ 9s** · **Noche · licencia de licor (PLCB):** hoy es un sello que no bloquea nada y la lista legal no está revisada. Antes de abrir,
  revisar con abogado si hace falta algo más (hookah, after-hours después de las 2 AM, promotores). (4na, 7 nov)
- [x] **→ 9n** · **Noche · noches especiales con boleto:** se guardan pero no salen en la ficha hasta la Fase 6 (Eventos). (4na, 7 nov) — _9a (11 nov): las noches especiales con boleto se guardan; falta mostrarlas en la ficha de Noche junto a Eventos._ — **✓ 9n-4 (14 nov):** la noche especial sale en la ficha con su evento publicado y ahora dice el precio REAL del boleto más barato a la venta y la fecha de la próxima noche («Desde $15 · BOLETO · MAR 17 NOV») y «Comprar boletos». din9n4 G4.
- [x] **→ 9n** · **Noche · plazos en Configuración (Fase 5):** **5i:** ya se leen de Sistema › Configuración (un solo lugar, con límites) pero en SOLO LECTURA hasta que sus textos lean el valor (ver «5i · Plazos de la Fase 4» abajo). 60 min para responder una mesa, corte de las 6 PM, 30 min de mesa guardada y 60 min
      de «la fila ahora» son constantes del código (`lib/noche-reservas.ts`, `lib/noche-comun.ts`). (4ne, 7 nov) — **✓ 9n-3 (14 nov):** `noche_responder_min`, `noche_mesa_guardada_min` y `noche_fila_viva_min` editables y `noche_corte_min` (nuevo, 360 = 6 PM; se copia en cada reserva); los textos leen la reserva (ya no dicen «1 hora» ni «30» fijos). Prueba `adm9n3` paso 7; guardián `nocheEditable`.
- [x] **→ 9n** · **Noche · demo del sandbox:** la semilla 0023 no trae listas, mesas, reseñas ni ayudas de ejemplo; para revisar Transacciones ›
      Noche, las colas y la Analítica en el sandbox hay que crearlas usando la app (o agregar una semilla de operaciones `is_test`). (4ne, 7 nov) — _9a (11 nov): una semilla de operaciones de Noche is_test (listas, mesas, reseñas, ayudas) para el demo del sandbox; no se hizo en 9a._ — **✓ 9n-3 (14 nov):** semilla `0065_noche_demo.sql` (7 operaciones is_test de La Terraza: lista, mesas, una reseña, una ayuda abierta, una «sin identificación»); idempotente; guardián `semillaNocheDemo`. La mesa pendiente vence a los 50 min como cualquier otra.
- [ ] **→ 9s** · **Niños · ChildLine y obligaciones de reporte:** verificar el número de ChildLine de PA (1-800-932-0313) y revisar con abogado qué
      debe hacer To'Latino si recibe un reporte de maltrato; textos y registros de licencias DHS, escuelas, CDL y PennDOT sin verificar. (plan 4e, 7 nov)
- [x] **4ee → 4eg:** Super Admin › Transacciones › **Inscripciones** (matrícula retenida/cobrada/devuelta/se quedó, plan por escrito) y las colas «Grupos que no abrieron», «No me dejan cancelar» y «Retenciones que fallaron» quedan para 4eg (Super Admin del grupo). Hoy se ven en el panel del negocio y en la base. — **✓ 9a (11 nov):** Transacciones › Inscripciones y las colas «Grupos que no abrieron», «No me dejan cancelar», «Retenciones que fallaron» (4eg; app/admin/Colas.tsx); prueba adm4eg.
- [x] **→ después de abrir (DA-05)** · **4ee:** el plan de pagos de una escuela no manda recordatorios de cuota (se pagan en la escuela); decidir si se avisa a la persona unos días antes de cada cuota. — _9a (11 nov): recordatorio de cuota del plan de pagos de una escuela (las cuotas se pagan en la escuela). En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ 9n** · **Educación + Niños + Deporte · Configuración (Fase 5):** **5i:** ya se leen de Sistema › Configuración (un solo lugar, con límites) pero en SOLO LECTURA hasta que sus textos lean el valor (ver «5i · Plazos de la Fase 4» abajo). los plazos (24 h para responder, 48 h de la oferta de la lista de espera, 72 h de — _(9n-5, 15 nov): hecho. Los textos y avisos dicen el valor de Configuración (guardián plazoAbiertoSeLee) y 0149 abre las claves; la purga de lo privado va por razón (guardián purgaPorRazon)._
      la baja de una membresía, 30 días de la purga de los datos del niño, 3 grupos en 90 días) son constantes del código (`lib/inscripciones.ts`). (4eg, 7 nov)
- [ ] **→ 9s** · **Cuidado de niños · protocolo:** el SLA de 4 h de la cola y qué hace Soporte con un caso (llamar al lugar, ChildLine) necesitan un
      protocolo escrito con abogado antes de abrir. (4eg, 7 nov)

- [ ] **→ 9s** · **4ia · Iglesias · sellos y ley:** verificar con abogado los textos y registros de `pa_funeraria` (State Board of Funeral Directors de PA), `fe_doj` (EOIR)
      e `irs_501c3` (IRS EO Search); la FTC Funeral Rule (lista general de precios por escrito) y si «plan de pagos · hasta 12 pagos» necesita aviso.
      Diezmo y donativo en línea no se construyen (§6 #1); si se piden, van con su plan (recibos, 501(c)(3)). (4ia, 7 nov)
- [ ] **→ 9s** · **4ib · Vivienda justa:** revisar con un abogado la lista de frases (ES/EN, `lib/vivienda-justa.ts` y Catálogo › Vivienda justa), el pie
  «Igualdad de oportunidad en la vivienda», la nota de animales de servicio y de apoyo, la excepción de vivienda para mayores de 62 (HOPA) y la de
  compañeros de cuarto, y la Pennsylvania Human Relations Act (más ordenanzas locales sobre fuente de ingreso / Section 8).
- [ ] **→ 9s** · **4ib · Depósitos en PA:** confirmar el tope de 2 meses de renta el primer año (1 mes desde el segundo; Landlord and Tenant Act) y si la
  cuota de solicitud tiene tope; hoy el servidor deja depósito ≤ 2 meses y solicitud ≤ $100.
- [ ] **→ 9s** · **4ib · Cuota estimada:** revisar las constantes de referencia de `lib/inmuebles.ts` (`EST_TASA_ANUAL` 6.75 %, `EST_MESES` 360,
  `EST_IMP_SEG_ANUAL` 2.5 %) y el texto «estimada» con un abogado (Regulation Z / publicidad de crédito); decidir quién la actualiza.
- [ ] **→ 9s** · **4ib · Licencias de Bienes Raíces:** verificar emisores y URL de registro de `pa_corredor` (PALS, State Real Estate Commission),
  `nmls_inm` (NMLS Consumer Access + PA Department of Banking and Securities), `pa_avaluador` (PALS, State Board of Certified Real Estate
  Appraisers) e `inspector_vivienda` (ley de inspectores de PA: membresía en asociación nacional); textos «puede / no puede».
- [ ] **→ 9s** · **4ic · Tope del cargo del dealer de PA:** verificar el valor del año (documentary fee del Board of Vehicles, con trámite electrónico y sin
  él) y ponerlo en Catálogo › Cargo del dealer (`platform_config.dealer_doc_fee_cap_cents`, hoy $477 «a verificar»); decidir quién lo actualiza
  cada año. Confirmar si el cargo del dealer y las placas pagan impuesto y si el carro a cambio baja el impuesto (hoy: 6 % solo sobre el precio,
  `tax_rules` NEG-DEALER).
- [ ] **→ 9s** · **4ic · Buyers Guide (FTC Used Car Rule):** revisar con un abogado que «Se vende como está» y la garantía del dealer de la app coincidan con
  la Buyers Guide de la ventana (ES/EN), y si la ficha (4id) debe enlazar la Buyers Guide de cada carro.
- [ ] **→ 9s** · **4ic · Regulation Z (publicidad de crédito):** revisar el pago de ejemplo (enganche, meses, APR, «estimado, sujeto a aprobación», total de
  pagos), el de compre aquí pague aquí (total pagado y la tasa que resulta) y la decisión de no poner enganche ni pago en la tarjeta del buscador;
  confirmar los topes de tasa de la Motor Vehicle Sales Finance Act de PA (hoy el servidor deja 0–30 %).
- [x] **→ 9m** · **4ic · Retiros del fabricante (recalls):** consultar los retiros abiertos de cada VIN con los datos públicos de NHTSA (sin pagar) y
  decidir cómo se muestran (§6 #11). — **✓ 9m (14 nov):** Los datos públicos de NHTSA (archivo FLAT_RCL, carga mensual `infra/retiros/generar.sh` → `vehicle_recalls`) por marca, modelo y año en la hoja del carro, con cómo confirmarlo con el VIN en nhtsa.gov/recalls (el archivo público no trae VIN). La carga real corre en el servidor (aquí la red no llega a NHTSA). Prueba: `vec9m`.
- [ ] **→ 9s** · **4ic · Licencias de Venta de Autos:** verificar emisores y URL de registro de `pa_dealer` y `pa_vendedor_autos` (PALS, State Board of
  Vehicle Manufacturers, Dealers and Salespersons), `pa_venta_plazos` (licencia de venta a plazos del Department of Banking and Securities: si
  vive en NMLS) y `nmls_dealer`; textos «puede / no puede».
- [x] **4id · Punto del negocio en la tarjeta de categoría** (resuelto el 7 nov: lista, ficha, relacionados, mapa y Ciudad sacan el punto de
  `PUNTO_PUBLICO`, que redondea a ~500 m a quien trabaja desde casa; quien renta en su propia dirección pasa solo a «desde casa»; guardián
  `puntoPublico`). Antes: la tarjeta del buscador manda la ubicación del negocio aunque trabaje desde casa
  (p. ej. quien renta cuartos en su casa). La ficha ya no la muestra para cuartos; revisar la tarjeta y el mapa (zona aproximada) antes de abrir.
- [ ] **→ 9s** · **4id · Pie de vivienda justa y nota de animales de servicio en la ficha:** confirmar con abogado el texto ES/EN y si va el logo de Equal
  Housing Opportunity (HUD) junto al texto.
- [x] **4ie · Ayuda con la visita / la prueba / la iglesia:** hoy `/vis/…` solo ofrece Mensaje; la ayuda con revisión de To'Latino (motivos,
  fotos, «Posible estafa») llega con 4if (`NUM` acepta `D-`). — **✓ 9a (11 nov):** Ayuda con la visita, la prueba y la iglesia con «Posible estafa» (4if; app/admin/Colas.tsx); prueba ayu4if.
- [ ] **→ 9q** · **4ie · SMS de visitas** (`vis_ok`, `vis_alt`, `vis_recordatorio`, `biz_vis`…): en el sandbox quedan «en modo pruebas»; salen con el proveedor
  de SMS de producción. Revisar el texto ES/EN en el teléfono bloqueado (sobre todo los neutros `insc_fen_*`).
- [x] **→ 9n** · **4ie · Plazo de 4 h hábiles y 24 h de «Pasó»:** **5i:** ya se leen de Sistema › Configuración (un solo lugar, con límites) pero en SOLO LECTURA hasta que sus textos lean el valor (ver «5i · Plazos de la Fase 4» abajo). constantes en el código hasta que llegue Configuración (Fase 5); a confirmar con el fundador. — _(9n-5, 15 nov): hecho. Los textos y avisos dicen el valor de Configuración (guardián plazoAbiertoSeLee) y 0149 abre las claves; la purga de lo privado va por razón (guardián purgaPorRazon)._
- [ ] **→ 9s** · **4ie · Prueba de manejo en casa:** no se comprueba que la dirección esté dentro del área del dealer; seguro y responsabilidad de la prueba
  (quién maneja, seguro del dealer) a revisar con abogado antes de abrir.
- [x] **→ después de abrir (DA-06)** · **4ie · Horas de prueba por carro:** el motor las admite; falta la pantalla si el fundador las pide. — _9a (11 nov): la pantalla de horas de prueba por carro (el motor ya las admite). En `docs/DESPUES-DE-ABRIR.md`._
- [ ] **→ 9v** · **4ie · Plantones:** revisar el umbral (3 en 30 días) con datos reales; hoy solo mira al negocio, no al cliente.
- [x] **4ie · Prefijo de las visitas (§6 #2), resuelto el 7 nov: las visitas usan «D-8101…»; «P-» queda para los pre-estimados.** Antes: los pre-estimados de Auto y Hogar también usan «P-» (otra tabla, `service_requests`, secuencia
  en ~2,130). No chocan en la base, pero si esa secuencia llegara a 8,101 dos números se verían iguales. Decidir otro prefijo o separar rangos.
- [x] **→ después de abrir (DA-07)** · **4if · «Posible estafa»:** la pausa es automática y no cancela visitas ya confirmadas de otras personas; revisar con el fundador. Texto de
  la advertencia al negocio y escalera de sanciones (hoy solo «advertencia»; suspender va por Negocios 360°) a definir con datos reales. — _9a (11 nov): la pausa automática por «Posible estafa» queda como está (REVISION 9a); el texto de la advertencia y la escalera de sanciones se definen con datos reales. En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ 9n** · **4if · «Me lo devolvieron»:** si la persona nunca confirma ni dice que no, la solicitud queda «respondida» sin cierre automático; definir
  plazo (p. ej. 14 días) cuando llegue Configuración (Fase 5). — **✓ 9n-4 (14 nov):** se cierra sola a los ayuda_devuelto_dias (14, Configuración › Iglesias, Bienes Raíces y Autos) con un recordatorio a la mitad (una vez); closed_by 'system', outside_refund 'expired' (nada se borra); avisos neutros; outside_pending_at lo pone la base. Guardián devueltoSeCierra; din9n4 G2.
- [x] **4if · Reseñas de Iglesias sin fotos:** decisión por defecto (nadie sale en una foto sin saberlo); si el fundador quiere fotos del lugar,
  hace falta moderación previa en la cola Medios. — **✓ 9a (11 nov):** las reseñas de Iglesias no llevan fotos (nadie sale en una foto sin saberlo) (REVISION 9a).
- [x] **4if · Rótulos de «Lo que importa» del prototipo sin pregunta** («El precio no cambió», «Te explican cada paso», «Arreglan a tiempo»,
  «Explican el financiamiento»): agregar la pregunta si el fundador los quiere. — **✓ 9a (11 nov):** los rótulos del prototipo sin pregunta no se agregan (REVISION 9a).

- [x] **→ 9n** · **Iglesias + Bienes Raíces + Venta de Autos · Configuración (Fase 5):** **5i:** ya se leen de Sistema › Configuración (un solo lugar, con límites) pero en SOLO LECTURA hasta que sus textos lean el valor (ver «5i · Plazos de la Fase 4» abajo). el tope del cargo del dealer (hoy en Catálogo › Cargo del dealer),
      las 4 h hábiles para responder una visita, las 24 h del «Pasó», las 48 h de Iglesias, los 14 días de aviso de una licencia y los 30 días de la
      purga son constantes del código (`lib/visitas-inm.ts`, `lib/licencias.ts`); la lista de frases de vivienda justa ya vive en Catálogo. Pasan a
      Configuración cuando llegue. (4ig, 7 nov) — **✓ 9n-6 (15 nov):** todas se cambian ya en Configuración: las de visitas, «Pasó», Iglesias y la purga se abrieron en 9n-5 (0149); el aviso de las licencias (`lic_aviso_dias`, 14 días) ya era editable y lo leía el barrido, y ahora también Analítica dice el valor («POR VENCER EN 14 DÍAS» sale de la clave; guardián plazoAbiertoSeLee) y la ayuda lleva la nota de que el plazo lo fija To'Latino. El tope del dealer sigue en Catálogo › Cargo del dealer.
- [x] **→ 9m** · **4ig · Búsqueda por propiedad o por carro (§6 #10):** recámaras, precio, año y millaje tienen datos e índices; falta componer la pantalla
      con el sistema de diseño y el OK del fundador. Hoy la categoría y Buscar filtran negocios con `filter_values`. (4ig, 7 nov) — **✓ 9m (14 nov):** `/buscar/inventario` (casa: renta o venta, recámaras, precio; carro: año desde, millas, precio, marca), desde la categoría con «Buscar casa / Buscar carro». Prueba: `vec9m`.
- [x] **→ 9n** · **4ig · Licencias de las demás categorías:** el barrido devuelve a la cola «Licencias» las de Iglesias, Bienes Raíces y Autos 14 días antes
      de su revisión (y con prioridad si pasó); las de Profesionales, Salud, Niños, Educación, Transporte, Fiestas y Noche todavía no vuelven
      solas. Decidir si se extiende a todas (es una línea en `CATS_LIC_4I`). (4ig, 7 nov) — _9a (11 nov): decisión pendiente: extender la vuelta automática a revisión a todas las categorías con licencia (una línea en CATS_LIC_4I, lib/licencias.ts)._ — _(9n-7, 15 nov): hecho. El barrido devuelve a revisión las licencias de todas las categorías (sin lista; guardián licenciasVuelvenTodas, índice parcial 0151, adm4ig §3 con la CDL de un chofer). Anotado en REVISION._
- [ ] **→ 9s** · **4ig · Colas › Vivienda justa:** protocolo escrito con abogado (cuándo un texto frenado es error de buena fe y cuándo advertencia; qué se
      revisa en una declaración de vivienda para mayores bajo HOPA) y la escalera después de la advertencia (hoy suspender va por Negocios 360°). (4ig, 7 nov)
- [x] **→ 9c** · **4ig · Punta a punta en 9 dispositivos y en CI:** la CI de GitHub corre tipos, build, guardianes, contrato con Stripe, firma SES, imagen
      del sandbox, migraciones dos veces y la semilla dos veces; **no** corre las pruebas de punta a punta con Playwright ni en 9 dispositivos. Las
      pruebas del grupo (`fe4ia`, `inm4ib`, `autos4ic`, `fic4id`, `vis4ie`, `ayu4if`, `adm4ig`) corren en local en teléfono 390 y escritorio
      1360. Falta la matriz de 9 dispositivos en la CI. (4ig, 7 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.

- [ ] **→ 9s** · **5a · Comunidad, abogado (§3):** Sección 230 y Términos de la Comunidad versionados con las reglas del barrio; protocolo de material de
      abuso infantil (NCMEC, preservación); acoso (18 Pa.C.S. § 2709); difamación en recomendaciones; avisos de operativos de inmigración. (5a, 7 nov)
- [x] **5a · Dirección de una persona → cola `rep`** (hoy se rechaza al escribir); placas de carro; listas `spam`, `hate`, `migra`, `estafa`,
      `autolesion` y la moderación de imágenes (modelo propio) llegan en 5d. Hoy las fotos de la Comunidad pasan por el mismo `/api/medios` (sin EXIF
      ni GPS) sin revisión automática. (5a, 7 nov) — **✓ 9a (11 nov):** listas spam, hate, migra, estafa, autolesión y la moderación de imágenes propia (5d: lib/moderacion.ts, lib/moderacion-img.ts, services/moderacion-img); prueba com5d.
- [x] **5a · Límites de la Comunidad en Configuración:** — **Hecho en 5i:** `config_keys` (0105) con límites y auditoría; día local desde 5d. 10 publicaciones en 24 h (5 la primera día) son constantes de `lib/comunidad.ts`;
      pasan a `config_keys` con «día local» en 5i. (5a, 7 nov)
- [x] **→ 9b** · **5a · Velocidad con 1 M publicaciones** (`scripts/carga/comunidad-1m.mjs`, p95 ≤ 50 ms del muro): no se corrió; en la base del sandbox el
      plan usa `com_posts_hot_idx` sin ordenar aparte (comprobado con `EXPLAIN`). (5a, 7 nov) — **✓ 9b-3 (13 nov):** muro de Hazleton p95 Lo mejor 6,0 / 8,1 ms, Lo nuevo 6,3 / 5,6, sexta página por cursor 3,9 / 3,6, a 5 millas 6,7 / 6,6 (presupuesto 50; cargas 43457199398 / 43460154153; antes 840 ms: las 21 primero con «= any(array(…))» y el radio por ventanas).
- [ ] **→ Paquete 9-4** · **5a · Foto de portada del muro de registro:** el prototipo usa una foto de Pexels; va sin foto hasta que el fundador elija una propia. (5a, 7 nov)
- [x] **5a · Admin › Contenido pagina con `offset`** — **Hecho en 5i:** cursor (← →), sin offset. (venía de 2i); pasa a cursor con el resto de Contenido en 5i. (5a, 7 nov)
- [x] **5b · Avisos de la Comunidad sin grupo ni interruptor propio:** — **Hecho en 5i:** grupo `community`, «Respuestas y votos», «Mensajes de vecinos» y resumen diario en Mi cuenta › Avisos. las plantillas `com_*` van en el grupo `tx` sin preferencia que las apague
      (la campana, nunca SMS). El grupo «Comunidad» y su interruptor en Mi cuenta › Avisos llegan con Notificaciones en 5i. (5b, 7 nov)
- [x] **5b · Puntos del hilo:** votos que cuentan, «Me sirvió» (+10 y su reverso al cambiarla) y respuestas no dan puntos todavía; el lugar está
      marcado «HOOK 5f» en `votar` y `meSirvio` de `lib/comunidad-hilo.ts`. Los mensajes no prometen puntos. (5b, 7 nov) — **✓ 9a (11 nov):** votos, «Me sirvió» y respuestas dan puntos (5f; ya no queda «HOOK 5f» en lib/comunidad-hilo.ts); prueba com5f.
- [x] **5b · Comentario: reportar, bloquear y editar:** el menú del comentario hoy trae Borrar (lo propio) y «Esta me sirvió más» (quien
      preguntó). Reportar llega en 5d, bloquear y silenciar en 5c; editar un comentario (30 min, `com_edits`) no está en el prototipo: decidir. (5b, 7 nov) — **✓ 9a (11 nov):** reportar (5d) y bloquear (5c) en el menú del comentario; editar un comentario (com_edits) existe en la base y lib/comunidad.ts.
- [ ] **→ 9t** · **5b · Velocidad del hilo con 1 M publicaciones y 5 M comentarios** (hilo de 500 comentarios en 20 raíces ≤ 60 ms; votar ≤ 30 ms): no se
      corrió; en el sandbox las raíces salen de `com_comments_hilo_idx` sin ordenar aparte (`EXPLAIN` en `com5b`). (5b, 7 nov) — _9b-3 (13 nov): el hilo de 500 comentarios p95 4,3 / 3,8 ms (≤ 60) pasa en las dos corridas. Votar: p50 6,7 / 5,8 ms y p95 60 / 14 ms (≤ 30; cargas 43457199398 / 43460154153): una de dos corridas con cola. El runner de GitHub comparte disco y CPU con la base; se vuelve a medir votar en la máquina de producción antes de encenderla (9t)_
- [x] **→ 9b** · **5b · Resultado de encuestas muy grandes:** `avisarMuchos` escribe de 1,000 en 1,000 en una consulta; medir con una encuesta de 100 mil
      votos antes de abrir. (5b, 7 nov) — **✓ 9b-3 (13 nov):** cerrar una encuesta de 100 mil votos y avisar a todos (avisarMuchos): 6,9 s / 4,1 s en una vuelta del barrido (sin presupuesto escrito; cargas 43457199398 / 43460154153).
- [x] **→ 9c** · **5b · Punta a punta en 9 dispositivos:** `com5b` corre en teléfono 390 y escritorio 1360 en el sandbox local; falta sumarlo a la matriz de CI. (5b, 7 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [x] **5c · Reportar a una persona** desde su perfil (hueco #4; hecho en 5d) y **«Abrir caso de red de cuentas»** (hecho en 5i) desde Usuarios 360° › Comunidad: van
      con la cola `repUsr` de 5d. (5c, 7 nov)
- [x] **5c · Monedas de bienvenida (+100):** el gancho está marcado «HOOK 5g» en `bienvenida()`; las acredita 5g a quien tiene
      `welcome_at` y `adult`. (5c, 7 nov) — **✓ 9a (11 nov):** monedas de bienvenida (+100) acreditadas por 5g (ya no queda «HOOK 5g»); prueba com5g.
- [x] **5c · Avisos viejos sin autor:** los avisos de la Comunidad anteriores a 0099 no tienen `actor_user_id` y un bloqueo no los esconde;
      en el sandbox son de prueba. En producción no existen (la Comunidad abre con 5c en adelante). (5c, 7 nov) — **✓ 9a (11 nov):** solo existen en el sandbox (datos de prueba); en producción la Comunidad nace con 0099.
- [x] **→ 9m** · **5c · Mensajes en tiempo real:** la conversación abierta pregunta cada 5 s; con mucho uso, medir y pasar a un canal propio
      (SSE) antes de abrir. (5c, 7 nov) — **✓ 9m (14 nov):** Canal propio: SSE `/api/vivo` con LISTEN/NOTIFY (0143: disparadores en chat_messages y dm_messages, el aviso sin el texto). Un mensaje llega al otro teléfono en ~10–40 ms; quieta, la conversación no pregunta nada. Prueba: `vec9m`.
- [x] **5c · «10 conversaciones nuevas al día»** ~~cuenta 24 h corridas~~ — hecho en 5d: todos los límites de la Comunidad cuentan el día
      local de la ciudad, con la mitad el primer día de la cuenta (`lib/moderacion.ts` limiteDia; valores en Contenido › Auto-moderación).
- [x] **→ 9b** · **5c · Velocidad** de Mensajes y listas de seguidores con 1 M de vecinos (índices `dm_threads_a/b_idx`, `follows_seguidos_idx`): no
      se corrió la base de carga. (5c, 7 nov) — **✓ 9b-3 (13 nov):** Siguiendo en el muro p95 37 / 5,0 ms, Mensajes 2,7 / 6,4, seguidores 3,1 / 2,8, siguiendo 2,9 / 2,7 (presupuesto de lista 50; cargas 43457199398 / 43460154153).
- [x] **→ 9c** · **5c · Punta a punta en 9 dispositivos:** `com5c` corre en teléfono 390 y escritorio 1360 en el sandbox local; falta sumarlo a la
      matriz de CI. (5c, 7 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [ ] **→ 9s** · **5c · Revisión de seguridad con abogado:** 18+ por declaración (COPPA si algún día se abre a 13–17), retención de mensajes
      privados y lectura solo con reporte (Términos y Privacidad lo deben decir). (5c, 7 nov)
- [ ] **→ 9s** · **5d · Abogado: Sección 230 y DMCA §512.** Términos de la Comunidad con las reglas, la moderación de buena fe y la apelación; **agente
      DMCA designado en la Copyright Office** (tiene un costo y no está en PLAN §8 → **decisión del fundador**), formulario de retiro y
      política de reincidentes. Sin eso no se abre la Comunidad. (5d, 7 nov)
- [ ] **→ 9s** · **5d · Licencia del modelo de fotos:** NudeNet 3.4.2 es MIT según su paquete; sus pesos se entrenaron con YOLOv8 (Ultralytics reclama
      AGPL-3.0 sobre pesos entrenados con su código). Confirmar con abogado o cambiar de modelo antes de producción. (5d, 7 nov)
- [ ] **→ Paquete 9-4** · **5d · Revisar las listas de términos** (odio · estafa · inmigración · autolesión, ES/EN; semilla corta en 0100) con el fundador y con
      vecinos de cada ciudad: palabras locales, falsos positivos («ice», «migra»). (5d, 7 nov)
- [ ] **→ 9o** · **5d · Imagen del servicio de fotos sin construir aquí:** Docker Hub respondió 429 desde este entorno; se probó el servicio con el
      mismo código y las mismas versiones fijadas (ruedas de PyPI para Python 3.12 verificadas) fuera de Docker. Confirmar que `deploy.sh`
      lo levanta en el sandbox y medir memoria junto con el traductor de 5h (§6 #24). (5d, 7 nov) — _9a (11 nov): el servicio de moderación tiene su perfil en el compose y deploy.sh lo levanta (systemd-run tolatino-moderacion); falta medir su memoria junto con el traductor en el sandbox._ — _9b-3 (13 nov): el CI la corre con su venv de Python (9b-2); la imagen del contenedor se arma y se prueba con la producción como código (9o)._ — _9o (14 nov): el compose de producción la construye en la máquina de la app (compose-app-fijos.yml, la misma receta del sandbox); se construye y se mide la memoria en el ensayo (línea «Fase 9 · 9o»)._
- [x] **→ después de abrir (DA-08)** · **5d · Fotos: violencia y texto promocional** no tienen modelo (NudeNet solo mide desnudez); hoy los decide una persona en Medios
      marcados. Solo las fotos de la Comunidad pasan por el modelo; reseñas y negocios siguen con el reporte de vecinos. (5d, 7 nov) — _9a (11 nov): un modelo de violencia y texto promocional en fotos; hoy decide una persona en Medios marcados. En `docs/DESPUES-DE-ABRIR.md`._
- [ ] **→ 9q** · **5d · No se probó el modelo con una foto de desnudez real** (solo fotos limpias y el servicio caído); probar el umbral 0.6 con un
      juego de fotos de prueba aprobado antes de abrir. (5d, 7 nov) — _9b-3 (13 nov): con los proveedores y los datos reales del sandbox (9q)._
- [x] **→ 9n** · **5d · Apelar una suspensión o un baneo:** la persona no puede entrar, así que hoy lo pide por Soporte; falta la pantalla de apelar
      desde «Entrar» (con el código por SMS, sin sesión). (5d, 7 nov) — _(9n-7, 15 nov): hecho. Tras el código por SMS, «Entrar» muestra «APELAR» (ficha firmada de 30 min, sin sesión; /api/cuenta/apelar); la respuesta sale por SMS (0152). Guardián apelarSinSesionConFicha, e2e apl9n7. Compuesto con las piezas de «Entrar»: captura en REVISION._
- [ ] **→ 9s** · **5d · NCMEC (abuso infantil):** protocolo de preservación y reporte al CyberTipline (18 U.S.C. § 2258A) con abogado; hoy un Admin
      oculta y preserva a mano. (5d, 7 nov)
- [x] **→ 9b** · **5d · Velocidad de moderación con 1 M:** `autoOcultar` (reportes de un contenido), `revisarAlEscribir` (parecidos con pg_trgm sobre lo
      de la persona en 24 h) y `redDeCuentas` (votos de 7 días) no se midieron en la base de carga. (5d, 7 nov) — **✓ 9b-3 (13 nov):** autoOcultar p95 1,0 / 2,5 ms (≤ 30), revisarAlEscribir 0,7 / 0,8 (≤ 50), redDeCuentas 1,5 / 1,8 (cargas 43457199398 / 43460154153).
- [x] **→ 9c** · **5d · Punta a punta en 9 dispositivos:** `com5d` corre en teléfono 390 y escritorio 1360 en el sandbox local; falta sumarlo a la matriz
      de CI. (5d, 7 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [x] **→ 9b** · **5e · Velocidad de Hoy y de Recomendados con 1 M:** `hoyEnElBarrio` (índice `business_posts_hoy_idx`, presupuesto ≤ 40 ms) y
      `recomendadosPorVecinos` (agrega 180 días por ciudad en cada vista de Negocios) no se midieron en la base de carga; si no cumple,
      Recomendados pasa a derivado cacheado (con 5f). (5e, 7 nov) — **✓ 9b-3 (13 nov):** Hoy p95 15,6 / 16,8 ms (≤ 40; antes 72: solo las novedades de negocios Pro con Novedades antes de la regla) y Recomendados 14,3 / 13,5 ms (≤ 50; antes 580: candidatos de com_recomendados_cache que el barrido rehace cada 10 min; cargas 43457199398 / 43460154153). El tiempo de ese barrido va aparte (Fase 9 · 9b-3, abajo).
- [ ] **→ 9q** · **5e · Aviso «Hoy en un negocio que sigues» a muchos seguidores:** el barrido escribe a todos los seguidores de un golpe (lotes de
      1,000); con negocios de decenas de miles de seguidores hace falta repartirlo en varias pasadas y medirlo. Push real llega con la app. (5e, 7 nov) — _9b-3 (13 nov): no se midió en la carga (la carga no arma negocios con decenas de miles de seguidores); va con los avisos listos (9l)._ — _9l (14 nov): pasa a 9q: medirlo con push real (APNs/FCM) y la base de carga; 9l no cambió ese envío._
- [x] **→ 9c** · **5e · Hoy y la cuenta oficial en los 9 dispositivos:** `com5e` corre en teléfono 390 y escritorio 1360 en el sandbox local; falta en la
      matriz de CI. (5e, 7 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [x] **5e · Puntos y Tabla sin la cuenta oficial:** hecho en 5f: el libro y la Tabla piden una persona (`user_id not null references
      users`), `pts_sumar` rechaza sin persona, lo oficial no da puntos y toda lectura va unida a `users` (guardián `oficialNoEsPersona`
      ampliado, probado al revés; e2e `com5f`). (5f, 7 nov)
- [ ] **→ Paquete 9-4** · **5e · Foto propia de la cuenta oficial por ciudad** (`city_official_accounts.photo_media_id`): hoy sale el logo de To'Latino; falta
      dónde subirla en Contenido › Cuenta oficial si el fundador quiere una por ciudad. (5e, 7 nov)
- [x] **5f · Monedas del premio del mes:** `tabla_cerrar` deja 200 monedas anotadas a cada uno de los 3 primeros (`monthly_boards.prize_coins`);
      las acredita el libro de monedas de 5g (también las de los cierres anteriores a 5g). (5f, 7 nov) — **Hecho en 5g:** trigger del cierre
      `board_closures_premios` → `mon_premios_mes` (una vez por persona y mes); la migración 0103 acreditó los meses ya cerrados. Probado en `com5g`.
- [x] **5f · Reporte de canjes en «Cerrar el mes»** (paso 4): hoy dice 0 canjes porque los cupones llegan en 5g; conectar al libro de cupones. (5f, 7 nov)
      — **Hecho en 5g:** `board_closures_reporte` cuenta los canjes del mes de la ciudad (`canjes`, `canjes_usados`) al cerrar.
- [x] **→ 9t** · **5f · Velocidad de la Tabla y del rango con 1 M de publicaciones** (`scripts/carga/comunidad-1m.mjs`, presupuesto Tabla ≤ 40 ms): la
      Tabla usa índices `(city_id, month, puntos desc, user_id)` y cursor; «mi lugar» cuenta los de delante (índice), y `pts_rango` mira la
      escalera con `limit n`. Medir en la base de carga aparte y anotar las cifras. (5f, 7 nov) — _9b-3 (13 nov): con 580 mil vecinos con puntos en UNA ciudad, la Tabla p95 89 / 85 ms y «mi lugar» 86 / 86 (presupuesto 40; cargas 43457199398 / 43460154153). La lista sale del índice (~5 ms); lo que tarda es contar a los de delante de quien mira (580 mil entradas del índice). Antes 250 ms (sin unir con users, dos cuentas por rango). Para bajarlo del todo: un histograma de puntos por ciudad y mes que mantenga la base, o el lugar calculado por el barrido con el aviso de que se pone al día; se decide con lo diferido del vecino (9m)_ — _9m (14 nov): pasa a 9t (lo del vecino que queda antes de encender): no cupo en 9m: el histograma de puntos por ciudad y mes (o el lugar calculado por el barrido)._ — **✓ 19 nov (9t):** migración **0188** (`monthly_board_hist`: cuántos vecinos no excluidos tienen cada valor por ciudad, mes y pestaña, derivado que escribe solo el trigger de la Tabla) + **0189** (índice del ganador); «mi lugar» suma los valores mayores del histograma y cuenta el empate en el índice. Carga 44571463348 (7 M filas, 580 mil vecinos con puntos en una ciudad): **Tabla p95 3.5 ms, tabla corta 1.7 ms** (presupuesto 40; antes 86). Guardián tablaConHistograma, alreves9thist.
- [x] **5f · Notificación «Subiste de rango» en la app (push):** (hecho en 8c: va por push con la misma regla) hoy queda en la campana (sin SMS, `gam_*`); el push llega con la app. (5f, 7 nov)
- [x] **→ 9c** · **5f · Puntos y Tabla en los 9 dispositivos:** `com5f` corre en teléfono 390 y escritorio 1360 en el sandbox local; falta en la matriz de CI. (5f, 7 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [x] **→ 9n** · **5f · Condiciones de los rangos editables** (además del nombre): hoy el admin cambia nombres, valores de las reglas y el tope; los
      puntos mínimos y las condiciones viven en `ranks.min_points` / `ranks.cond` y se cambian con migración. Si el fundador los quiere en
      Gamification, se agregan con vista previa y auditoría. (5f, 7 nov) — _(9n-7, 15 nov): hecho. Gamification › Rangos › «Cambiar lo que pide» (Vecino a Comandante: puntos mínimos entre los vecinos, el número de la condición y los días de Comandante) con vista previa Antes/Ahora ES/EN, motivo y auditoría; el texto «Para subir» se reescribe (reqDeCond; guardián rangoDiceLoQuePide; com5f §12b)._
- [x] **5f · Invitados que «participan» por pedidos:** cuenta cualquier operación no cancelada; revisar con el fundador si un pedido de $1
      basta para Capitán (anillos de invitaciones). (5f, 7 nov) — **✓ 9a (11 nov):** cualquier operación no cancelada cuenta para «participa» (REVISION 9a); si aparecen anillos, Confianza los ve.
- [x] **5g · Escanear el código del cupón** en el panel (cámara, QR): hoy se escribe (no hay escáner en ningún lado del panel). Llega con la
      app Negocios (Capacitor) o con un lector propio; el servidor ya valida igual. (5g, 7 nov) _Hecho en 8e (11 nov): «Escanear cupón» en el panel (app Negocios y web) con el lector de la Puerta; el código del vecino trae su QR._
- [x] **→ 9n** · **5g · Validar un código desde «Hoy»** para quien solo tiene acceso a «Hoy y pedidos»: la acción ya lo permite (`cupValidar` acepta
      «Tu página» u «Hoy y pedidos»), pero el campo vive en Tu página › Cupones por monedas. Componer el bloque en Hoy. (5g, 7 nov) — **✓ 9n-2 (14 nov):** Hoy muestra «Validar un código» (con Escanear cupón) si hay cupones vivos; lo usa quien solo tiene «Hoy y pedidos». pan9n2 §6 (el camino de éxito sigue en com5g).
- [ ] **→ 9s** · **5g · Abogado:** monedas sin valor en dinero y cupones (leyes de tarjetas de regalo y de bienes no reclamados; premios del mes sin
      compra = no es sorteo); Términos de la Comunidad con «Sin valor en dinero · no se compran, no se venden, no se transfieren, no vencen».
      (5g, 7 nov)
- [x] **→ 9b** · **5g · Velocidad con 1 M:** cupones de una ciudad (`coupons_ciudad_idx` + un conteo del mes por cupón, 20 por página), mis cupones y
      movimientos (cursor por id), EN CIRCULACIÓN del Super Admin (suma de `community_profiles.coins` por ciudad: si pasa del presupuesto,
      cachearla por ciudad). Medir en la base de carga. (5g, 7 nov) — **✓ 9b-3 (13 nov):** cupones de la ciudad p95 9,6 / 10 ms, mis cupones 0,5 / 0,6; EN CIRCULACIÓN y vecinos por rango, de com_rangos_ciudad (cada 10 min): Gamificación p95 224 / 203 ms (≤ 300; antes 1,8 s; cargas 43457199398 / 43460154153).
- [x] **→ 9c** · **5g · Monedas y cupones en los 9 dispositivos:** `com5g` corre en teléfono 390 y escritorio 1360 en el sandbox local; falta la matriz
      de CI. (5g, 7 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [x] **5g · Push de los avisos de monedas y cupones** (hecho en 8c) (`gam_monedas*`, `gam_cupon_usado`, `biz_cupon_*`): hoy en la campana, sin SMS. (5g, 7 nov)
- [x] **5g · Analítica › Comunidad:** — **Hecho en 5i** (vistas por ciudad y día, sin personas). monedas emitidas y canjeadas, canjes por negocio (por ciudad, sin personas) — bloque 5i. (5g, 7 nov)
- [ ] **→ 9q** · **5h · LibreTranslate real en el sandbox:** aquí solo se probó con un traductor de mentira (los modelos de argos-net.com están
      bloqueados en la red de la sesión de trabajo). En el sandbox: que `tolatino-traductor` baje los modelos y quede arriba, Auto-moderación
      «RESPONDE», tiempos reales de `/translate` y `/detect` (presupuesto: traducir ≤ 3 s; detectar ≤ 1.5 s) y la memoria con moderacion-img
      en el cx33 (§6 #24). (5h, 7 nov) — _9a (11 nov): el traductor tiene su perfil y sus modelos en el compose (traductor-modelos) y deploy.sh lo levanta; falta comprobar en el sandbox los tiempos reales (≤ 3 s, ≤ 1,5 s) y la memoria con moderacion-img._ — _9b-3 (13 nov): con los proveedores reales del sandbox (9q)._
- [ ] **→ 9q** · **5h · Calidad del traductor:** comparar 200 textos reales ES↔EN (Comunidad y reseñas) contra una referencia antes de abrir; si no
      alcanza, el fundador decide un traductor pago (§6 #15). (5h, 7 nov) — _9b-3 (13 nov): con los proveedores reales del sandbox (9q)._
- [ ] **→ 9s** · **5h · Abogado:** LibreTranslate es **AGPL-3.0** (lo corremos sin modificar como servicio aparte; revisar §13 si algún día se
      modifica o se expone) y las licencias de cada modelo Argos (es→en, en→es) y de MiniSBD. Aviso en los Términos: «traducción
      automática; vale el original». (5h, 7 nov)
- [x] **5h · Borrado de cuenta (D5):** cuando se construya la purga de textos a los 30 días, debe borrar también sus filas de
      `ugc_translations` (derivadas) para que no quede el texto traducido. (5h, 7 nov) — **✓ 9d (14 nov):** la purga borra las traducciones de sus publicaciones, comentarios y reseñas (`fn: traducciones` en el mapa; `datos_purga_pendiente` lo comprueba).
- [ ] **→ 9p** · **5h · Límite sin cuenta:** es por cookie del dispositivo (se puede borrar); el costo lo acota la caché (cada texto se traduce una
      vez por idioma). En producción, límite por IP en Cloudflare para la acción. (5h, 7 nov) — _9o (14 nov): hecho como código: `infra/produccion/cloudflare/reglas.json` (una regla por IP para las acciones del servidor —«Ver traducción», «Avísame», el código— y /api/errores, el plan gratis trae una) y `scripts/produccion/cloudflare.sh reglas`. Se aplica por la API cuando exista la zona (Paquete 8-0 → 9p)._ — _3 dic: **aplicada y viva** en la zona (por el conector de Cloudflare; `GET …/rulesets/phases/http_ratelimit/entrypoint` la devuelve). El plan gratis no deja mirar cabeceras en el límite (Cloudflare contestó «not entitled … Advanced Rate Limiting» con `next-action`): la regla es ahora «POST a una ruta que no es /api/» (eso son las acciones del servidor) o /api/errores, 40 cada 10 s por IP. Queda abierta hasta producción (9p): hoy solo cubre el sandbox._
- [x] **→ 9b** · **5h · Corta-circuito compartido:** hoy vive en la memoria de cada proceso de la app; con varias réplicas en producción, cada una
      corta por su cuenta (aceptable; anotar si se quiere uno común). (5h, 7 nov) — **✓ 9b-3 (13 nov):** `lib/topes.ts` (`estadoCorte` / `resultadoCorte` sobre `rate_counters`): uno para todos los procesos, sobrevive a un reinicio y, pasado el minuto, una sola prueba lo vuelve a abrir (com5h lo comprueba). También el de la moderación de fotos. Guardián `topeCompartido`.
- [x] **→ 9c** · **5h · «Ver traducción» en los 9 dispositivos:** `com5h` corre en teléfono 390 y escritorio 1360 en el sandbox local; falta la matriz
      de CI (y un traductor de prueba en CI). (5h, 7 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [x] **→ 9t** · **5h · El Compa con «Ver traducción»** cuando llegue su fase (ayuda `ver-traduccion.md` lista). (5h, 7 nov) — _9a (11 nov): El Compa ya existe (7c–7f); falta que responda sobre «Ver traducción» (el artículo de ayuda ver-traduccion no está en docs/ayuda)._ — _9m (14 nov): pasa a 9t (lo del vecino que queda antes de encender): no cupo en 9m._ — **✓ 19 nov:** `docs/ayuda/ver-traduccion.md` al día (también los mensajes con negocios y entre vecinos; los de antes del 19 nov sin botón; solo las dos personas traducen) y su «Para El Compa»; la búsqueda de El Compa lo encuentra («traducir mensajes», «puedo traducir un mensaje de un negocio», «translate messages»: ver-traduccion y mensajes en los 3 primeros, local).

- [x] **→ 9n** · **5i · Plazos de la Fase 4 en SOLO LECTURA:** `sp_seguro_guardar_h`, `sp_total_escrito_dias`, `sp_notas_purga_dias`, `ayuda_negocio_h`, — _(9n-5, 15 nov): hecho. Los textos y avisos dicen el valor de Configuración (guardián plazoAbiertoSeLee) y 0149 abre las claves; la purga de lo privado va por razón (guardián purgaPorRazon)._
      `noche_responder_min`, `noche_mesa_guardada_min`, `noche_fila_viva_min`, `insc_responder_h`, `insc_oferta_h`, `insc_baja_h`,
      `ninos_purga_dias`, `insc_grupos_n`, `insc_grupos_dias`, `fe_responder_h`, `vis_responder_h`, `vis_paso_h`, `vis_purga_dias` ya se leen
      de Configuración, pero los textos que ve la persona dicen el número («2 h», «24 h», «72 horas», «4 h hábiles»…). Pasar esos textos a
      leer el valor (como «Editar» en 5i) y abrir cada uno (`editable = true` en una migración). (5i, 8 nov)
- [x] **→ 9n** · **5i · Fuera de Configuración todavía:** el corte de las 6 PM de Noche (Preguntas #3, se copia en cada reserva), los plazos de 4g-3
      (pre-estimado 24 h, presupuesto 48 h, emergencia 15 min, apartado 48 h), `free_ops_cap` (Planes) y «Me lo devolvieron» (4if, no
      existe). Decidir si entran al catálogo. (5i, 8 nov) — _(9n-3, 14 nov): el corte de las 6 PM entró (`noche_corte_min`); siguen fuera los plazos de 4g-3, `free_ops_cap` y «Me lo devolvieron»._ — **✓ 9n-6 (15 nov):** entraron todos: «Me lo devolvieron» en 9n-4 (`ayuda_devuelto_dias`), los plazos de 4g-3 en la sección nueva Hogar y Auto (0150) y `free_ops_cap` en Configuración › Dinero (0150; 10, de 0 a 1000). El techo de Free se lee con `cfg_int('free_ops_cap')` en las 12 consultas que lo leían de platform_config (pedir, citas, citas de Salud y Pro, visitas, visitas de inmuebles y autos, inscripciones, oficios, noche, fiestas, evento privado, Negocios 360°) y `TOPE_FREE` ya no existe; Plan, Menú y Servicios del panel y Planes y Catálogo del Super Admin dicen el valor (guardián plazoAbiertoSeLee).
- [x] **→ 9b** · **5i · Configuración en varios servidores:** la app guarda el valor 15 s por proceso (`lib/config.ts`); lo que decide la base
      (`cfg_int`) es al instante. Con réplicas en producción, un cambio tarda hasta 15 s en llegar a todas. (5i, 8 nov) — **✓ 9b-3 (13 nov):** la base avisa cada cambio de platform_config, config_keys, feature_flags, cities, mod_rules, mod_terms y synonyms por NOTIFY (`tl_config`, 0133) y cada proceso olvida su copia al momento (`lib/cambios-config.ts`); los 15 s quedan de respaldo. Guardián `copiaQueSeOlvida`.
- [x] **→ 9b** · **5i · Velocidad con 1 M:** Contenido (una consulta UNION de 6 tipos con cursor), Analítica › Comunidad (vistas que agregan desde las
      tablas; si pasa del presupuesto, pasar a un derivado por ciudad y día que rehace el barrido) y el resumen diario (500 personas por
      vuelta del barrido) no se midieron en la base de carga. (5i, 8 nov) — **✓ 9b-3 (13 nov):** Contenido p95 75 / 77 ms, segunda página 76 / 71, «Con reporte» 60 / 76 (≤ 80; antes 24,7 s); totales del barrido 1,3 s; Analítica › Comunidad 2,4 / 1,8 ms (de com_analitica_dia_cache; rehacerlo 1,0 / 2,3 s); resumen diario 2,2 / 1,4 ms (cargas 43457199398 / 43460154153).
- [x] **→ después de abrir (DA-09)** · **5i · Rango del negocio** (§6 #23): no se construye hasta que se diseñe la ficha. (5i, 8 nov) — _9a (11 nov): el rango del negocio (§6 #23 de la Fase 5) espera el diseño de la ficha. En `docs/DESPUES-DE-ABRIR.md`._
- [x] **5i · Resumen diario por push o correo:** (push hecho en 8c; el correo sigue pendiente) hoy llega a la campana (la app con push llega con Capacitor). (5i, 8 nov)
- [x] **→ 9c** · **5i · Super Admin de la Fase 5 en los 9 dispositivos:** `adm5i` corre en escritorio 1360 y teléfono 390 en local; falta la matriz de
      CI. (5i, 8 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [x] **→ 9f** · **5i · Textos del Super Admin en inglés:** el Super Admin está en español (como el resto del admin); las etiquetas de Configuración
      ya traen ES/EN en `config_keys`. (5i, 8 nov)

## Fase 6 · 6a (base de eventos, panel, Publica tu evento, revisión)
      _9f-1/2 (14 nov): el mecanismo está (cookie `tl_lang`, selector Español / English, `par(l)` en `app/admin/TextosComun.tsx`) y Textos y páginas ya sale completo en los dos idiomas; este módulo sigue en español → resto del Super Admin en inglés (9f-4)._ — **✓ 9f-4 (15 nov):** el Super Admin entero sale en el idioma de la persona del equipo (`useE()` / `idioma()`; adm9n3 §11). Lo que arma el servidor (mensajes de las acciones, títulos de colas) sigue en español: va con 9f-3.
- [x] **6a → 6c · Boletos, mesas y extras guardados como configuración:** _hecho en 6c (10 nov): la base los pasa a ticket_types /
      event_tables / event_addons con su existencia por fecha (evt_sincronizar_venta) y se venden desde ahí; el editor sigue guardando la
      configuración que revisa To'Latino._ hoy viven en `events.tickets_cfg / tables_cfg / addons_cfg`
      (validados por el servidor y la base: sin alcohol, botellas ni hookah). 6c los pasa a `ticket_types`, `event_tables`, `event_addons`
      con existencias por fecha, y **antes de vender exige Cobros con tarjeta encendido** (`stripe_accounts.charges_enabled`) del
      organizador. Hasta entonces el editor y Publica tu evento dicen «La venta en la app abre pronto». (6a, 9 nov)
- [x] **6a → 6b · «Otro lugar» sin ubicar en el mapa:** _hecho en 6b (10 nov): pide el código postal y se ubica con `dir_ubicar` (calles
      del Censo); sin coincidencia sale con la dirección escrita y sin mapa._ un evento en otro lugar guarda nombre y dirección pero `geom` queda vacío (no hay
      geocodificador propio todavía); su ciudad es la del negocio. 6b lo ubica con el Nominatim propio para el radio y el mapa. (6a, 9 nov)
- [x] **6a → 6f · Series y varios días:** _hecho en 6f (10 nov): «Se repite» (cada semana, cada 2 semanas, cada mes / «el último») y «Varios días seguidos» en el editor; la base genera las fechas (0111) y la semilla 0037 pasa el sancocho, la vigilia y el festival a su forma._ el editor publica un solo día (con «Repetir otro día»); «Se repite» y «Varios días seguidos» del
      calendario llegan en 6f. La semilla mete el sancocho de cada domingo, la vigilia de cada mes y el festival de 3 días como un solo día. (6a, 9 nov)
- [x] **6a → 6c/6g · Super Admin › Eventos y boletos: «Buscar boleto» y «Modo puerta»:** _hecho: Buscar boleto en 6c; Modo puerta (solo lectura) y ESCANEOS del boleto en 6g (10 nov)._ las dos pestañas llegan con la venta (6c) y la
      puerta (6g); hoy salen Eventos y Organizadores. KPI BOLETOS EMITIDOS · BRUTO BOLETOS, con 6c. (6a, 9 nov)
- [x] **6a → 6b · Encender / apagar el módulo Eventos en «Lo que vendes»:** _hecho en 6b (10 nov): interruptor en Panel › Eventos y fila
      en Lo que vendes; pausa en N360; la base lo exige en `listable`; Eventos sale en el panel solo donde la categoría lo admite._ el panel muestra Eventos a todo negocio con la parte «evt»
      (todas las categorías publican algún formato). El interruptor del módulo (`modules_on` «eventos») y la pausa del admin por módulo
      se conectan cuando haya página pública (6b). (6a, 9 nov)
- [x] **6a · Fotos locales:** en local `/medios/…` no se sirve (lo sirve Caddy en el sandbox): carteles y fotos salen grises en las capturas
      locales. Verlos en el sandbox. (6a, 9 nov) — **✓ 9a (11 nov):** solo en local (/medios lo sirve el sandbox); nota, sin cambio.
- [x] **→ 9c** · **6a · Eventos en los 9 dispositivos:** `evt6a` corre en teléfono 390 y escritorio 1360 en local; falta la matriz de CI. (6a, 9 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [x] **→ 9f** · **6a · Textos del Super Admin de Eventos en inglés:** como el resto del admin, en español (los avisos y el panel sí ES/EN). (6a, 9 nov)
      _9f-1/2 (14 nov): el mecanismo está (cookie `tl_lang`, selector Español / English, `par(l)` en `app/admin/TextosComun.tsx`) y Textos y páginas ya sale completo en los dos idiomas; este módulo sigue en español → resto del Super Admin en inglés (9f-4)._ — **✓ 9f-4 (15 nov):** el Super Admin entero sale en el idioma de la persona del equipo (`useE()` / `idioma()`; adm9n3 §11). Lo que arma el servidor (mensajes de las acciones, títulos de colas) sigue en español: va con 9f-3.
- [x] **6a · Catálogo de formatos y géneros editable desde el Super Admin (hueco #8):** _hecho en 6j (10 nov): Super Admin › Eventos y boletos › Catálogo (formatos, categorías y géneros con vista previa, auditoría; apagar no borra)._ hoy vive en la base (0106) y se lee de ahí; el editor
      del catálogo llega en 6j. (6a, 9 nov)

## Fase 6 · 6b (el módulo Eventos del cliente)
- [x] **6b → 6c · Comprar boletos:** _hecho en 6c (10 nov): «Boletos» abre la compra; QR real; Mis boletos en Mi cuenta._ la ficha muestra tipos, precios (cargos incluidos) y mesas con «Venta pronto»; «Mis boletos y RSVP»
      lleva a Mi cuenta › Guardados › Eventos hasta que exista Mi cuenta › Boletos. El **QR del enlace al compartir** (tarjeta con QR)
      llega con el generador de QR de código abierto de 6c. (6b, 10 nov)
- [x] **6b · «Otro lugar» fuera de las 5 ciudades:** no se bloquea; la ciudad del evento es la del negocio. Decidir si un evento fuera del
      radio de su ciudad no se publica (plan §2 0106). (6b, 10 nov) — **✓ 9a (11 nov):** un evento «otro lugar» no se bloquea; su ciudad es la del negocio (REVISION 9a).
- [x] **6b · Recordatorio del día antes (`rsvp_recordatorio`):** construido en el barrido (desde las 10 AM, a quien hizo el RSVP hace más
      de 1 h); el e2e prueba el de «evento guardado» y el aviso al abrir puertas, no este (la hora de creación del RSVP no se puede mover en
      la base). Mirarlo en el sandbox con un RSVP de un evento de mañana. (6b, 10 nov) — **✓ 9a (11 nov):** prueba nueva pruebas/e2e/rsvp9a.cjs (13 ✓): antes de la hora no sale; desde la hora sale una vez a quien va (no a quien canceló, ni a un RSVP de menos de 1 h, ni para pasado mañana) y se ve en Avisos a 390 y 1360.
- [x] **6b · Mi cuenta › Avisos › Eventos (grupo `events` en notif_prefs):** _hecho en 6j (10 nov): grupo `events` con Boletos y cambios · Recordatorios · Eventos que guardas; lo crítico no se apaga._ llega con 6j; hoy los avisos de RSVP y de evento guardado no
      se pueden apagar por grupo. (6b, 10 nov)
- [x] **→ 9b** · **6b · Presupuesto de velocidad con la base de carga (1 M de fechas):** la lista usa el índice (city_id, starts_at, id) where listable
      con cursor; falta medir p95 con `scripts/carga/eventos-1m.mjs` (plan §7). (6b, 10 nov) — **✓ 9b-3 (13 nov):** lista de Hazleton p95 11,4 / 13,4 ms, sexta página 5,3 / 5,3, ficha 2,2 / 2,3 (≤ 50 / 40; antes 1,3 s: las fechas por ventanas en orden y sin JIT; cargas 43457199398 / 43460154153).
- [x] **→ 9h** · **6b · Eventos en el sitemap:** las fichas se indexan (metadatos, canónico y schema.org/Event), pero no hay sitemap de eventos. (6b, 10 nov) — **✓ 9h (14 nov):** `/sitemap.xml` (índice) y `/mapa-del-sitio/{n}.xml` (lib/seo/mapa.ts): la parte 0 lleva cada evento con fechas por venir que sale al público (`event_dates.listable`) de las ciudades abiertas, con su `lastmod`; solo en producción y calculado al pedirlo (en el sandbox, 404: guardián `sandboxNoSeIndexa`). Visto en local con el servidor en modo producción (REVISION 9h).
- [x] **→ 9c** · **6b · Eventos en los 9 dispositivos:** `evt6b` corre en teléfono 390 y escritorio 1360 en local; falta la matriz de CI. (6b, 10 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [x] **→ 9f** · **6b · Textos del Super Admin de Eventos en inglés:** como el resto del admin, en español (ficha › últimos RSVP, Pausar Eventos). (6b, 10 nov)

## Fase 6 · 6c (boletos, mesas, extras y códigos)
      _9f-1/2 (14 nov): el mecanismo está (cookie `tl_lang`, selector Español / English, `par(l)` en `app/admin/TextosComun.tsx`) y Textos y páginas ya sale completo en los dos idiomas; este módulo sigue en español → resto del Super Admin en inglés (9f-4)._ — **✓ 9f-4 (15 nov):** el Super Admin entero sale en el idioma de la persona del equipo (`useE()` / `idioma()`; adm9n3 §11). Lo que arma el servidor (mensajes de las acciones, títulos de colas) sigue en español: va con 9f-3.
- [x] **6c · Transferir al organizador:** _hecho en 6e (10 nov): la liquidación del martes por fecha (lib/evt-liquidacion.ts)._ el cobro de boletos queda en la plataforma (`transfer_group` del evento); la transferencia del martes
      después de la fecha, las retenciones y el ajuste por devoluciones llegan con 6e. Hasta entonces el dinero no sale solo. (6c, 10 nov)
- [x] **6c · Devoluciones de boletos:** _6e (10 nov): la devolución total al cancelar el evento o una fecha, en lote e idempotente, hecha._ _6d (10 nov): cancelar el comprador (menos el cargo, hasta 24 h antes) y devolver desde el panel
      (100 %) hechos, idempotentes y con el reintento del barrido._ Falta la devolución total al cancelar el evento (6e); «Anular» del admin
      no devuelve dinero. (6c, 10 nov)
- [x] **→ 9k** · **6c · 3D Secure:** si el banco pide verificación extra, se pide otra tarjeta (como el resto de la app). (6c, 10 nov) — **✓ 9k (14 nov):** los boletos completan la verificación en la hoja y «Pagar» vuelve a enviar el mismo apartado con el mismo intento (lib/boletos.ts pagarBoletos con `usuario`; no se suelta lo retenido ni cuenta como otro intento).
- [x] **→ 9k** · **6c · Máximo por persona con la huella de la tarjeta:** hoy cuenta cuenta + dispositivo + la misma tarjeta guardada (`pm_…`); con
      Stripe real conviene la huella (`card.fingerprint`) para cazar la misma tarjeta en otra cuenta. (6c, 10 nov) — **✓ 9k (14 nov):** la huella (card.fingerprint; en el sandbox, la simulada de la marca y los 4) se guarda al guardar una tarjeta y en cada cobro (payment_methods/payments.card_fingerprint, 0141) y el máximo por persona y fecha cuenta la misma tarjeta en otra cuenta (lib/boletos.ts entradasDe). Guardián huellaDeTarjeta.
- [ ] **→ 9r** · **6c · QR sin señal en el teléfono del cliente:** el QR verifica sin conexión en la puerta, pero la página del boleto necesita señal
      para abrirse; la app instalable (service worker) llega con 6h. Apple / Google Wallet: Fase 8 (§6 #17). (6c, 10 nov) _6h (10 nov): hecho —
      el boleto abierto una vez con señal se guarda cifrado en el teléfono y se ve sin señal (service worker de Mis boletos); falta probarlo en un
      iPhone (Safari puede borrar lo guardado de una web que no se abre en 7 días) y que Mis boletos guarde todos los próximos sin abrirlos uno por uno._ — _9a (11 nov): hecho en 6h (service worker de Mis boletos, boleto cifrado) y Wallet en 8g. Falta probarlo en un iPhone y que Mis boletos guarde todos los próximos sin abrirlos uno por uno._ — _9m (14 nov): Mis boletos ya guarda TODOS los próximos al abrirse (9m, `boletosParaGuardar`); queda probarlo en un iPhone real (Safari y los 7 días), con las tiendas._
- [x] **→ después de abrir (DA-10)** · **6c · QR rotativo y reventa:** _6j (10 nov): las señales de reventa ya están en Confianza; queda el QR rotativo._ QR fijo, firmado y con versión (§6 #10); el rotativo anti-captura y las señales de reventa (Confianza,
      6j) quedan para después. (6c, 10 nov) — _9a (11 nov): el QR rotativo anti-captura (§3.9); las señales de reventa ya están en Confianza (6j). En `docs/DESPUES-DE-ABRIR.md`._
- [x] **6c · Contrato con Stripe de las llamadas nuevas** (`retenerPlataforma` con `transfer_group`, `capturarPlataforma` y la lectura del
      PaymentIntent): agregado a `scripts/contrato-stripe/prueba.cjs`; en local no corrió (Docker Hub 429 al bajar stripe-mock). Mirar el
      paso del CI. (6c, 10 nov) — **✓ 9a (11 nov):** el contrato de Stripe corre en el CI (.github/workflows/ci.yml: scripts/contrato-stripe/correr.sh) y pasó en las corridas de 8i (PROGRESS «Fase 8 · 8i»).
- [x] **6c · Recordatorio del boleto («Mañana» / «¡Es hoy!», `bol_recordatorio`) y aviso de aforo 90 % (`evt_aforo90`):** _hecho en 6j (10 nov): `bol_recordatorio` y `bol_es_hoy` desde `evt_recordatorio_hora` y `evt_aforo90` al 90 % de lo vendido, una vez cada uno (adm6j)._ no se
      construyeron en 6c; llegan con 6j (avisos de Eventos). (6c, 10 nov)
- [x] **→ 9m** · **6c · Mi cuenta › Inicio «Tu semana» con el boleto y Pagos › movimientos:** _6j (10 nov): «Tu semana» hecho (boletos, RSVP y evento privado); Pagos › movimientos sigue pendiente: ver «Fase 6 · 6j»._ los boletos están en Mi cuenta › Boletos y en
      Accesos; «Tu semana» llega con 6j. (6c, 10 nov) — **✓ 9m (14 nov):** Mi cuenta › Pagos › Movimientos (cobrado, retenido, liberado, devuelto, con su orden; cursor). Prueba: `vec9m`.
- [x] **→ 9o** · **6c · Llave del QR de producción:** `deploy.sh` del sandbox la genera; el despliegue de producción (fase 9) debe generarla igual
      (una por entorno) y nunca copiar la del sandbox. Rotar = nueva llave + `qr_keys.retired_at` de la vieja. (6c, 10 nov) — **✓ 9o (14 nov):** el despliegue de producción la hace nacer en la máquina de la app (`secreto_nace QR_LLAVE_PRIVADA`, la misma receta del sandbox en `infra/comun/lib.sh`), una por entorno, nunca copiada; solo viaja en el sobre de recuperación (guardián secretoConDueno). Rotar sigue igual (qr_keys.retired_at).
- [ ] **→ 9s** · **6c · Abogado:** ley de reventa de boletos de PA, impuesto de diversiones (amusement tax) por ciudad, To'Latino como comerciante del
      cobro (1099-K del organizador), política de devoluciones en los Términos. (6c, 10 nov)
- [x] **6c · `scripts/portar-sistema.mjs` no es idéntico a lo que hay en el repo:** al correrlo para el parche de TicketQR también
      deshacía arreglos de accesibilidad hechos a mano en `community/PostCard.js` y `community/Thread.js` (se restauraron a mano). Pasar
      esos arreglos al script. (6c, 10 nov) — _Hecho (10 nov): el «⋯» de PostCard y los dos de Thread son parches en el script; el script
      ahora produce exactamente lo que hay en el repo (comprobado en una copia aparte, dos veces). Guardián nuevo `sistemaSincronizado`:
      corre el script en una carpeta temporal y falla si un archivo portado o los tokens no son idénticos (probado al revés: un arreglo a
      mano y un parche quitado fallan)._
- [x] **→ 9c** · **6c · `QtyStepper` del sistema sin rol ni teclado** (los «+» y «−» son `div`): lo usan el menú y la pantalla de boletos; parche
      de accesibilidad como el de Button. (6c, 10 nov) — **✓ (comprobado 15 nov):** ya resuelto en 9c: `scripts/portar-sistema.mjs` (`accesibilizar`, tabla A11Y) da a cada `<div>`/`<span>` con clic del sistema rol, foco y teclado con `__ds_scope.__btn` (packages/ui/src/ds/scope.js); Button e IconButton con su parche; lo vigilan los guardianes `botonAccesible` y `clicConTeclado` y axe en el CI.
- [x] **→ 9c** · **6c · Eventos en los 9 dispositivos:** `evt6c` corre en teléfono 390 y escritorio 1360 en local; falta la matriz de CI. (6c, 10 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [x] **→ 9f** · **6c · Textos del Super Admin de boletos en inglés:** como el resto del admin, en español. (6c, 10 nov)

## Fase 6 · 6d (después de comprar: transferir, cancelar, cortesías, lista de espera, ayuda B-)
      _9f-1/2 (14 nov): el mecanismo está (cookie `tl_lang`, selector Español / English, `par(l)` en `app/admin/TextosComun.tsx`) y Textos y páginas ya sale completo en los dos idiomas; este módulo sigue en español → resto del Super Admin en inglés (9f-4)._ — **✓ 9f-4 (15 nov):** el Super Admin entero sale en el idioma de la persona del equipo (`useE()` / `idioma()`; adm9n3 §11). Lo que arma el servidor (mensajes de las acciones, títulos de colas) sigue en español: va con 9f-3.
- [ ] **→ 9q** · **6d · SMS de verdad para «Te mandaron un boleto», «Tienes una cortesía» y «Se liberó un lugar»:** salen con la clave del proveedor
      (Telnyx, decisión E2). Hoy: con cuenta llegan en Avisos; a un número sin cuenta solo queda el SMS (`phone_messages`, en el sandbox
      en modo pruebas). Hasta conectarlo, quien recibe sin cuenta no se entera: los textos ya dicen «le avisamos a ese teléfono». (6d, 10 nov)
- [x] **→ después de abrir (DA-11)** · **6d · Compartir el enlace de una transferencia** (WhatsApp, copiar): sin diseño; el enlace solo lo recibe ese teléfono, así que
      compartirlo es seguro. Útil mientras no haya SMS. (6d, 10 nov) — _9a (11 nov): compartir el enlace de una transferencia (WhatsApp, copiar): sin diseño. En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ después de abrir (DA-12)** · **6d · Lista de espera de eventos gratis con cupo («cupo lleno»):** no se construyó (el RSVP no aparta; libera a las puertas + 30 min).
      Si se quiere, oferta de 30 min que guarda el RSVP. (6d, 10 nov) — _9a (11 nov): lista de espera de eventos gratis con cupo lleno. En `docs/DESPUES-DE-ABRIR.md`._
- [x] **6d · Oferta de la lista de espera de noche:** respeta las horas de silencio (el SMS espera; el aviso llega en Avisos); 30 min pueden
      vencer sin verse. Decidir si es crítica o si no se ofrece de noche (REVISION 6d). (6d, 10 nov) — **✓ 9a (11 nov):** la oferta de la lista de espera respeta las horas de silencio (REVISION 6d y 9a).
- [x] **→ 9k** · **6d · Devolución que Stripe nunca hace** (tarjeta cerrada, cuenta con disputa): queda «pendiente» y el barrido la reintenta para
      siempre con su llave (`refunds.attempts`, `last_error`). Falta la alerta en Dinero / Confianza pasado N intentos y el camino manual. (6d, 10 nov) — **✓ 9k (14 nov):** la alerta «devolución atascada» al equipo de dinero pasado `dinero_alerta_intentos` (Configuración › Dinero, 5), una vez por devolución, y el camino manual en Planes › Ingresos › Alertas: «Resolver a mano» con su nota (refunds.manual_*, la base lo impone una vez); desde ahí el barrido nunca la vuelve a pedir a Stripe y sigue contando como devuelta. Guardián alertasDelDinero.
- [x] **6d · Señales de reventa** (transferencias en cadena, muchas al día a distintos teléfonos): el tope diario existe; las señales para
      Confianza llegan con 6j (`evt_senales`). (6d, 10 nov)
- [x] **6d · La puerta (6g/6h) usa `bol_vigente`** (válido y sin transferencia pendiente) y el paquete sin conexión excluye boletos en
      transferencia y cortesías quitadas; `door_delta` lleva transferidos y devueltos. (6d, 10 nov) _6g (10 nov): en línea hecho (`puerta_entrada`: SE ESTÁ TRANSFIRIENDO; e2e). Falta el paquete (6h)._
      _6h (10 nov): hecho — el paquete marca «en transferencia» y trae los devueltos y anulados con su estado (para decir DEVUELTO / ANULADO sin señal);
      los cambios bajan cada 15 s._
- [x] **6d · Cortesías sin cuenta en la puerta:** _hecho en 6j (10 nov): Confianza › Fraude › EVENTOS Y BOLETOS (ráfaga, transferencias en cadena, duplicados, contracargos) con «Abrir caso»._ se buscan por nombre en `/puerta` (6g). (6d, 10 nov) _6g (10 nov): Buscar «rosa» → la cortesía por su nombre → entrada a mano con motivo (e2e evt6g)._
- [x] **6d · Contrato con Stripe de `POST /v1/refunds` sin `reverse_transfer`** (cobro de la plataforma): corre en el CI con stripe-mock. (6d, 10 nov) _6e (10 nov): corrido en local contra stripe-mock con todo el contrato (también transfers y reversals)._
- [x] **6d · Liquidación (6e):** _hecho en 6e (10 nov): evt_liq_calc usa refunds y fee_waived_cents; lo devuelto después de pagar resta de la siguiente o revierte._ `ticket_refund_lines` (`fee_kept_cents`, `fee_waived_cents`) es la fuente de lo devuelto por fecha; una
      devolución después de pagado al organizador resta de la siguiente. (6d, 10 nov)
- [ ] **→ 9s** · **6d · Abogado:** política de cancelación del comprador (24 h, menos el cargo) y de transferencia (sin precio) en los Términos; ley de
      reventa de PA. (6d, 10 nov)


## Fase 6 · 6e (cambios del evento y dinero del organizador)
- [x] **→ 9k** · **6e · Contrato de `pasarela.cliente` (POST /v1/customers):** lee la base antes de llamar a Stripe y el contrato corre sin base; es la
      única llamada a Stripe fuera de `scripts/contrato-stripe/prueba.cjs` (guardián `contratoCubreLaPasarela` la deja anotada). Darle un
      doble de la base al contrato y probarla. (6e, 10 nov) — **✓ 9k (14 nov):** scripts/contrato-stripe/correr.sh le da a la pasarela un doble de la base (users.stripe_customer_id en memoria; cualquier otra consulta falla) y prueba.cjs prueba `pasarela.cliente` (la primera vez crea y guarda, la segunda lee); el guardián contratoCubreLaPasarela ya no tiene excepciones. Compilado y probado aquí contra una API falsa; con stripe-mock corre en el CI.
- [x] **6e · Cargo de Stripe por disputa ($15):** lo absorbe To'Latino; decidir si se le cobra al organizador. (6e, 10 nov) — **✓ 9a (11 nov):** el cargo de Stripe por disputa lo absorbe To'Latino (REVISION 9a).
- [x] **→ 9k** · **6e · Revertir una transferencia sin saldo del organizador:** Stripe la rechaza; queda pendiente y se reintenta con su llave. Falta la
      alerta en Dinero y el camino manual (cobrarle al organizador). (6e, 10 nov) — **✓ 9k (14 nov):** la alerta «transferencia sin saldo para revertir» y el camino manual (cobrarle al organizador fuera de Stripe: «Resolver a mano» con su nota; event_settlement_reversals.manual_*; la deuda la sigue contando como revertida y el barrido no la vuelve a pedir). Guardián alertasDelDinero.
- [x] **→ después de abrir (DA-13)** · **6e · Cambiar el lugar de un evento con ventas:** no se construyó (cancelar y publicar otro, o un cambio que revisa To'Latino). Las
      transferencias de boletos pendientes no se ajustan al mover la fecha (vencen a la hora de antes). (6e, 10 nov) — _9a (11 nov): cambiar el lugar de un evento con ventas. En `docs/DESPUES-DE-ABRIR.md`._
- [x] **6e · Super Admin «Extender ventas» y «Ajustar cupo»** (admin-dashboard L183–185): con 6j. «Congelar» y «Cancelar y devolver todo» sí. (6e, 10 nov)
- [x] **6e · Alerta «evento con sobreventa»** (admin-dashboard L74): con las existencias y sus checks no debería pasar; la alerta viva llega con 6j. (6e, 10 nov)
- [ ] **→ 9q** · **6e · Costo de la tarjeta absorbido (§6 #24):** _hecho en 6j (10 nov): vista `evt_sobreventa`, alerta en Eventos y boletos y en el Inicio del Super Admin (adm6j la fuerza con un boleto fuera de la regla)._ _hecho en 6j (10 nov): en la ficha del evento, por fecha, con motivo, aviso, event_changes y auditoría; nunca bajo lo vendido ni después del inicio._ se guarda un estimado (2.9 % + 30 ¢ por orden devuelta) para Confianza; con Stripe real,
      leer el `balance_transaction.fee` de cada cobro. (6e, 10 nov) — _9a (11 nov): el estimado del costo de la tarjeta está (6e/6j); falta leer balance_transaction.fee de cada cobro con Stripe real._
- [ ] **→ 9q** · **6e · Payouts de Stripe al banco del organizador:** la transferencia llega a su saldo de Stripe el martes; de ahí al banco con su
      calendario (semanal, martes). Con dinero real, confirmar que el calendario y la transferencia del mismo martes no atrasan una semana. (6e, 10 nov)
- [x] **→ 9n** · **6e · Avisos del organizador sin moderación:** van tal cual a los que van (sin SMS); pasarlos por la auto-moderación (5d) antes de abrir. (6e, 10 nov) — **✓ 9n-2 (14 nov):** el aviso pasa por revisarTextoSuelto (odio, estafa, inmigración, datos personales) antes de salir; si lo marca, no sale y queda en Colas. Guardián avisoDelOrganizadorModerado.
- [ ] **→ 9s** · **6e · Abogado:** To'Latino como comerciante del cobro y la transferencia al organizador (1099-K), la política de cancelación del
      organizador y del cambio de fecha en los Términos. (6e, 10 nov)


## Fase 6 · 6f (series y eventos de varios días)
- [x] **6f → 6g/6h · La puerta de varios días:** cada boleto guarda sus días (`tickets.valid_days`, lo pone la base) y `bol_fechas_validas(boleto)` /
      `bol_vale_en(boleto, fecha)` dicen en qué fechas entra; el pase entra **una vez cada día** (las entradas por día van en `ticket_entries`
      de 6g). El paquete sin conexión (6h) debe llevar los días de cada boleto. (6f, 10 nov) _6g (10 nov): en línea hecho (ES DE OTRO DÍA con el día que vale;
      el pase una vez cada día en `ticket_entries`; e2e). Falta el paquete (6h)._
      _6h (10 nov): hecho — el paquete trae los días de cada boleto (todos los del evento de varios días: ES DE OTRO DÍA sin señal; e2e)._
- [x] **→ después de abrir (DA-14)** · **6f · Una serie sin fin** («cada jueves, siempre»): no existe; «cuántas fechas» cuenta desde la primera y el tope es Configuración (52).
      Si se quiere, n = sin límite con el barrido creando hasta el horizonte. (6f, 10 nov) — _9a (11 nov): una serie sin fin («cada jueves, siempre»). En `docs/DESPUES-DE-ABRIR.md`._
- [x] **6f · Panel de una serie: CORTESÍAS, DEVOLUCIONES y AYUDA CON ÓRDENES** muestran todas las fechas juntas (cada fila dice su orden);
      lo vendido, compradores, lista de espera, cambiar y cancelar sí son de la FECHA QUE ESTÁS VIENDO. (6f, 10 nov) — **✓ 9a (11 nov):** así se decidió (REVISION 6f): cortesías, devoluciones y ayuda de una serie se ven juntas; lo demás por fecha.
- [x] **→ después de abrir (DA-15)** · **6f · Mesas en un evento de varios días:** no se venden (una mesa es de una noche; REVISION 6f). Si el fundador las quiere, mesa por día
      con su existencia en cada día. (6f, 10 nov) — _9a (11 nov): mesas en un evento de varios días (mesa por día). En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ después de abrir (DA-16)** · **6f · Cancelar o mover UN día de un evento de varios días:** no se puede (se cancela entero); con pases, devolver la parte de un día
      necesita una regla de devolución parcial. (6f, 10 nov) — _9a (11 nov): cancelar o mover un solo día de un evento de varios días (necesita devolución parcial). En `docs/DESPUES-DE-ABRIR.md`._
- [x] **6f · Cambio de artista de una fecha con SMS:** hoy va en la app (sin SMS, §6 #7); el prototipo decía SMS. (6f, 10 nov) — **✓ 9a (11 nov):** el cambio de artista va en la app, sin SMS (§6 #7 de la Fase 6) (REVISION 9a).
- [x] **→ 9b** · **6f · Velocidad con la base de carga:** la lista deduplica la serie con un anti-join por fila sobre (event_id, starts_at); medir p95 con
      `scripts/carga/eventos-1m.mjs` (series de 52 fechas incluidas) junto con 6b. (6f, 10 nov) — **✓ 9b-3 (13 nov):** este fin de semana (series de 52 fechas, sin repetir la serie) p95 13,7 / 14,9 ms (≤ 50; cargas 43457199398 / 43460154153).
- [x] **→ 9c** · **6f · Eventos en los 9 dispositivos:** `evt6f` corre en teléfono 390 y escritorio 1360 en local; falta la matriz de CI. (6f, 10 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [x] **6f · Texto viejo del editor:** «La venta en la app abre pronto» (6a) sigue en el editor de boletos aunque la venta ya existe (6c); lo
      prueba `evt6a`: cambiar el texto y la prueba juntos. (6f, 10 nov) — **✓ 9a (11 nov):** el texto viejo ya no está en el código y evt6a lo prueba («se venden en la app cuando el evento sale publicado»; 66 ✓).


## Fase 6 · 6g (la Puerta en línea)
- [x] **6g → 6h · Sin conexión:** paquete firmado y cifrado, cola local, choques entre porteros. Gancho listo: cada escaneo trae el id del teléfono
      (`ticket_scans.id`), la hora del teléfono (`at_device`) y `puerta_entrada(..., p_offline)`; `door_sessions.clock_offset_ms` y `package_id`
      existen. Hoy, sin señal: «SIN SEÑAL · no se marcó» + **Reintentar** con el mismo id. (6g, 10 nov) _6h (10 nov): hecho (ver «Fase 6 · 6h»)._
- [x] **6g · REPETIDOS en Confianza › Fraude** («boletos duplicados»: el mismo QR que intenta entrar otra vez, `door_counts.dup_n` y
      `ticket_scans.result = 'already_used'`): la señal viva llega con 6h/6j (`evt_senales`). (6g, 10 nov)
- [x] **6g · La app Puerta instalable** (manifiesto y service worker propios, 6h — _hecho en 6h con el logo SVG_) y la cáscara de Capacitor «To'Latino Puerta» (Fase 8); bloqueo del
      teléfono a la app (kiosco) si el negocio lo quiere: no se construyó. (6g, 10 nov) _Kiosco hecho en 8e (11 nov): «Fijar la Puerta en esta pantalla» (Android) y la ayuda de Acceso guiado (iPhone)._
- [ ] **→ Paquete 9-5** · **6g · Cámara en teléfonos reales:** _hecho en 6j (10 nov): señal «Entró dos veces» por persona en Confianza › Fraude._ probada con la cámara falsa de Chromium (jsQR en el Worker). Falta el iPhone del fundador (Safari: sin
      BarcodeDetector → jsQR) y un Android (BarcodeDetector), con poca luz y la linterna. (6g, 10 nov)
- [x] **→ 9c** · **6g · La Puerta en los 9 dispositivos:** `evt6g` corre en teléfono 390 y escritorio 1360 en local; falta la matriz del CI. (6g, 10 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [x] **→ 9n** · **6g · Velocidad con la base de carga:** escaneo en línea local p50 21 ms / p95 26 ms (40 boletos, sin carga); medir ≤ 150 ms ida y vuelta con
      50 k boletos en una fecha (`scripts/carga/eventos-1m.mjs`) y la búsqueda por nombre (hoy `like` dentro de la fecha, sin índice de trigramas). (6g, 10 nov) — _9b-3 (13 nov): escaneo en línea p95 5,6 / 8,0 ms (≤ 150) con 50 mil boletos en la fecha; la búsqueda por nombre p95 131 / 160 ms (presupuesto 150; cargas 43457199398 / 43460154153): recorre los 50 mil con sus nombres. Se dejó de unir la orden; falta un índice de trigramas sobre el nombre (del boleto y de la cuenta, hoy en dos tablas), con la Puerta en lo diferido del negocio (9n)_ — _(9n-17, 15 nov): **0165** `tickets.door_name` (cortesía + titular + cuenta, sin acentos; lo mantiene la base, también al cambiar o borrar la cuenta; nunca a mano) con índice de trigramas `tickets_door_name_trgm`; la Puerta busca `t.door_name like tl_unaccent(…)`. Se cierra cuando la carga `eventos` mida la búsqueda ≤ 150 ms (corrida pedida al CI)._ — **✓ (carga 43719131317, 15 nov):** con 50 mil boletos en la fecha, escanear p95 7,9 ms y buscar por nombre p95 **2 ms** (antes 131–160 ms); presupuesto 150 ms.
- [x] **→ después de abrir (DA-17)** · **6g · Foto en una incidencia:** no se construyó (riesgo de fotos de identificaciones); si el fundador la quiere, foto privada como Ayuda con
      un filtro de documentos. (6g, 10 nov) — _9a (11 nov): foto en una incidencia de la Puerta (riesgo de fotos de identificaciones). En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ después de abrir (DA-18)** · **6g · Chat rápido entre porteros** («cerramos VIP», apps-delivery-checkin CHK-EQUIPO): no se construyó; Equipo muestra quién está en cada
      puerta y el panel puede cerrar una. (6g, 10 nov) — _9a (11 nov): chat rápido entre porteros. En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ después de abrir (DA-19)** · **6g · Noche sin evento en `/puerta`:** la lista de la noche entra a la Puerta solo con una puerta abierta de un evento del local esa noche; una
      noche sin evento se marca desde Panel › Hoy. Si se quiere, una «puerta de la noche» sin evento. (6g, 10 nov) — _9a (11 nov): una «puerta de la noche» sin evento. En `docs/DESPUES-DE-ABRIR.md`._
- [x] **6g · «Adentro» por puerta con reentrada:** si alguien entra por una puerta y sale por otra, el adentro de cada puerta es aproximado (nunca
      negativo); el total de la fecha es exacto. (6g, 10 nov) — **✓ 9a (11 nov):** el «adentro» por puerta es aproximado y el total de la fecha es exacto (nota, sin cambio).
- [x] **6g · Retención de escaneos** (§6 #25: 13 meses y luego solo totales): hoy se guardan sin vencer (solo inserción). Falta la tarea que los
      resume. (6g, 10 nov) — **✓ 9d (14 nov):** `retener_escaneos_meses` (13): `escaneos_retener()` deja cada escaneo en cifras (sin boleto, código ni dispositivo; `tl.retencion`), en el barrido; prueba datos9d (local, 61 ✓).
- [ ] **→ 9q** · **6g · SMS de verdad para «Te invitaron a la puerta»** (`puerta_invitado`): sale con la clave del proveedor (Telnyx). Hoy en modo pruebas; el
      código también se ve en el panel para dictarlo. (6g, 10 nov)
- [x] **6g · Push de verdad** (hecho en 8c: van por push a To'Latino Puerta) para «Hoy escaneas en la puerta» (`puerta_abre`, una hora antes de las puertas) y «Tienes una puerta»: hoy en Avisos
      de la app (push con la app instalable). (6g, 10 nov)
- [x] **6g · Prueba noc4c dependiente del día:** su reloj movido (−2000 min) no alcanza cuando la próxima noche abierta está a 2 días (martes →
      jueves); con −9000 pasa. Cambiar la prueba para que mueva el reloj desde la noche de la reserva. (6g, 10 nov) — **✓ 9a (11 nov):** noc4c mueve el corte desde la noche de la reserva (1 h antes de ahora, sea la noche que sea; 26 ✓).


## Fase 6 · 6h (la Puerta sin conexión)
- [ ] **→ Paquete 9-5** · **6h · Teléfonos de verdad sin señal:** probado con Chromium (Playwright `setOffline`, service worker, IndexedDB, WebCrypto Ed25519). Falta el
      iPhone del fundador (Safari: Ed25519 en WebCrypto desde 17; antes, @noble/ed25519 dentro del repo) y un Android, en modo avión, con la app en la
      pantalla de inicio y abriéndola en frío sin señal. (6h, 10 nov)
- [ ] **→ 9r** · **6h · Safari borra lo guardado de una web que no se abre en 7 días** (ITP): la lista de la puerta dura una noche (no importa), pero el boleto
      del cliente guardado hace más de 7 días puede no estar sin señal. Con la app de las tiendas (Fase 8) no pasa; hasta entonces, «abre tu boleto
      antes de llegar». (6h, 10 nov)
- [x] **→ 9m** · **6h · Mis boletos guarda solo los boletos abiertos** una vez con señal; guardar todos los próximos al abrir Mis boletos (con su QR) queda
      pendiente (pide firmar todos los QR al listar). (6h, 10 nov) — **✓ 9m (14 nov):** Al abrir Mis boletos se guardan cifrados todos los próximos (hasta 20) sin abrirlos uno por uno. Prueba: `vec9m`.
- [ ] **→ 9r** · **6h · Velocidad con la base de carga:** paquete de 10 k boletos ≤ 1 s y ≤ 1 MB comprimido, subir 500 escaneos ≤ 2 s, validar sin conexión
      ≤ 50 ms en un Pixel emulado (`scripts/carga/eventos-1m.mjs`). Hoy medido solo con los datos del e2e (11 boletos). (6h, 10 nov) — _9b-3 (13 nov): paquete de 10 mil boletos p95 252 / 239 ms y 165 KB (≤ 1 s y 1 MB); el de 50 mil, 1,2 s y 812 KB; subir 500 escaneos 1,35 s / 2,2 s (≤ 2 s; una sola vuelta, la segunda corrida pasó del tope; cargas 43457199398 / 43460154153). Falta volver a medir la subida y validar sin conexión ≤ 50 ms en un Pixel emulado, con las tiendas de verdad (9r)_
- [x] **→ después de abrir (DA-20)** · **6h · Red entre teléfonos de la puerta sin internet** (LAN / Bluetooth) y **QR que cambia cada pocos segundos** (anti-captura): no se
      construyen (§6 #10). Sin señal, dos porteros no se ven: el duplicado se resuelve al subir. (6h, 10 nov) — _9a (11 nov): red entre teléfonos de la puerta y QR rotativo (§3.9). En `docs/DESPUES-DE-ABRIR.md`._
- [x] **6h · Señales de duplicados en Confianza › Fraude** («boletos duplicados»): las incidencias automáticas «Entró dos veces (sin conexión)»
      ya existen (y `door_counts.dup_n`); la señal por comprador llega con 6j (`evt_senales`). (6h, 10 nov)
- [x] **6h · RSVP y «Contar en la puerta» sin señal** se suben con la puerta abierta; si la puerta se cerró (el panel o el barrido) antes de subir,
      esas marcas no cuentan (los boletos sí suben). La lista de la noche (Noche) es solo con señal. (6h, 10 nov) — **✓ 9a (11 nov):** RSVP y «Contar en la puerta» sin señal solo cuentan con la puerta abierta (nota, sin cambio).
- [x] **6h · Un teléfono revocado sin señal** sigue validando con su lista hasta recuperar la señal o hasta que venza (fin + 6 h); nada de lo que
      escanee después cuenta. Si se quiere menos ventana: vencer la lista antes (Configuración) o pedir un PIN al abrir la app sin señal. (6h, 10 nov) — **✓ 9a (11 nov):** un teléfono revocado sin señal valida hasta recuperar la señal o hasta fin + 6 h (REVISION 9a); la ventana se puede acortar en Configuración.
- [x] **6h · Íconos PNG de To'Latino Puerta** (192 / 512, maskable) para instalar en todos los Android; hoy el logo SVG. (6h, 10 nov) — **✓ 9a (11 nov):** superado: To'Latino Puerta es app nativa con íconos PNG y adaptativos (apps/mobile/android/app/src/puerta/res/mipmap-*, ios/Targets/ToLatinoPuerta/Assets.xcassets; 8a).
- [x] **6h · Cifrado en reposo en el navegador:** _hecho en 6j (10 nov): `evt_senales` (duplicado) con «Abrir caso»._ la llave no exportable vive en el perfil del navegador; con el teléfono desbloqueado alguien
      podría usarla en ese navegador. Con la app de las tiendas (Fase 8): llave en el Keychain / Keystore del teléfono. (6h, 10 nov) — **✓ 9a (11 nov):** en la app, la llave vive en el Keychain / Keystore (TLLocal, lib/nativo/almacen.ts; 8a/8e); pruebas app8a, app8e.

## Fase 6 · 6i (evento privado)
- [x] **6i · Contrato con stripe-mock:** el evento privado usa las llamadas que ya cubre `scripts/contrato-stripe/prueba.cjs` (retener con destino
      y comisión, cobrar, liberar, devolver); no hay llamada nueva. Probado contra el simulador; falta correr el contrato en el CI. (6i, 10 nov) — **✓ 9a (11 nov):** el contrato de Stripe corre en el CI (.github/workflows/ci.yml: scripts/contrato-stripe/correr.sh).
- [ ] **→ 9s** · **6i · Impuesto de la comida preparada (6 % PA, `tax_rules` NEG-FOOD):** sembrado igual en las 5 ciudades; validar con el contador si aplica
      impuesto local y si el «Todo el local» o la decoración pagan impuesto (hoy todo el subtotal lo paga). (6i, 10 nov)
- [x] **6i · Comisión `evp` 8 % del depósito** (igual que Fiestas, Super Admin › Planes): decisión del fundador (REVISION «### 6i»). (6i, 10 nov) — **✓ 9a (11 nov):** comisión evp 8 % del depósito, como Fiestas (REVISION 6i y 9a).
- [ ] **→ 9q** · **6i · El depósito llega directo al restaurante** (cobro con destino, como toda la app): si el restaurante cancela y su saldo en Stripe no
      alcanza, la devolución depende de Stripe (la plataforma la cubre y la cobra al negocio). Revisar con Stripe el saldo negativo de cuentas
      conectadas antes de abrir. (6i, 10 nov) — _9k (14 nov): el saldo negativo de una cuenta conectada (la plataforma cubre y se lo cobra al negocio) solo se revisa con Stripe de verdad (Connect, modo prueba): 9q. Mientras, una devolución que Stripe no puede hacer cae en la alerta «devolución atascada» con su camino manual._
- [ ] **→ 9q** · **6i · SMS del evento privado:** `evp_nueva` (al restaurante), `evp_propuesta`, `evp_ok` y `evp_cancelado_negocio` llevan SMS; salen de verdad
      cuando haya proveedor (Telnyx, decisión E). Hoy quedan «en modo pruebas». (6i, 10 nov)
- [ ] **→ 9s** · **6i · Términos y políticas:** la política de cancelar de un evento privado (gratis hasta 72 h; después el depósito se queda con el
      restaurante; si cancela el restaurante, devolución completa) va en los Términos versionados (`LegalPage`), con el abogado. 9e dejó el mecanismo
      (`legal_pages` con versión) y los Términos dicen que la política que cada operación muestra antes de enviarla es parte de ellos; el texto de cada
      política dentro de los Términos lo escribe el abogado. (6i, 10 nov · 9e, 14 nov)
- [x] **6i · El Fogón y Mariscos La Bahía** tienen Evento privado encendido en la semilla pero no tienen dueño ni Cobros: una solicitud a ellos solo
      puede vencer (sirven para «Otros que hacen eventos privados»). Al tener dueño, conectar Cobros. (6i, 10 nov) — **✓ 9a (11 nov):** son negocios de la semilla del sandbox sin dueño a propósito; en producción no existen.
- [x] **6i · Mi cuenta › Avisos › Eventos** (grupo `events`, apagar lo no crítico del evento privado) y la sección Eventos de Configuración con
      etiquetas finales: con 6j. Hoy las plantillas `evp_*` van en el grupo de citas (`cit`). (6i, 10 nov)
- [x] **6i · Analítica › Eventos privados** (pedidas → propuestas → aceptadas, depósito, canceladas a tiempo / tarde, por ciudad): con 6j. (6i, 10 nov)
- [ ] **→ 9n** · **6i · Un cambio de un evento confirmado nunca cobra más en la app:** _hecho en 6j (10 nov): Analítica › Eventos › EVENTO PRIVADO (`evp_analitica_dia`)._ _hecho en 6j (10 nov): las evp_* del cliente pasaron al grupo `events` (lo no crítico en Boletos y cambios / Recordatorios; propuesta, confirmación y cancelación siempre); Configuración › Eventos › Evento privado._ si el nuevo total sube, la diferencia se paga en el local; si baja, nunca
      por debajo del depósito pagado (la base lo rechaza). Cobrar un depósito adicional por un cambio: si el fundador lo quiere. (6i, 10 nov) — _9a (11 nov): decisión pendiente: cobrar un depósito adicional por un cambio que sube el total (hoy la diferencia se paga en el local y la base no deja bajar del depósito)._

## Fase 6 · 6j (Super Admin completo, Configuración, avisos, analítica, Mi cuenta) · FASE 6 CERRADA
- [x] **→ 9n** · **6j · Panel › Ajustes › Avisos del negocio** (venta, aforo 90 %, cancelaciones, pago; plan §4 6j): Panel › Ajustes (DASH-AJUSTES, «LO QUE TE
      AVISAMOS») no existe todavía. Hoy al negocio le llega todo en la campana (evt_venta, evt_aforo90, evt_ajuste_admin, evt_pago…). Con Ajustes. (6j, 10 nov) — **✓ 9n (14 nov):** Panel › Más › «Lo que te avisamos»: el dueño apaga grupos (pedidos, citas, reservas, eventos, reseñas, mensajes, quedan pocos); dinero, disputas, ayuda y decisiones de To'Latino no se apagan (notif_templates.biz_pref; avisarNegocio lo mira). Prueba neg9n paso 6; ayuda panel-avisos.
- [x] **→ 9m** · **6j · Mi cuenta › Pagos y movimientos de boletos:** la pantalla Pagos y Wallet (USR-PAGOS) no existe; el recibo de cada orden B- está en la
      orden. Con su fase (Pagos y Wallet). (6j, 10 nov) — **✓ 9m (14 nov):** Pagos y Wallet (9k) + Movimientos (9m) con las órdenes B- de boletos. Prueba: `vec9m`; ayuda `pagos-y-movimientos`.
- [x] **→ 9k** · **6j · Señal «la misma tarjeta en varias cuentas»:** necesita `card.fingerprint` de Stripe (un pm_… es de una sola cuenta); con Stripe real. (6j, 10 nov) — **✓ 9k (14 nov):** Confianza › Fraude › «LA MISMA TARJETA EN VARIAS CUENTAS · 90 DÍAS» desde la base (`tarjetas_en_varias_cuentas`, desde `tarjeta_cuentas_senal` cuentas, 3); con Stripe de verdad, la huella real. Prueba din9k paso 5.
- [x] **→ 9n** · **6j · «Día de pago de eventos» (evt_pago_dia) en SOLO LECTURA:** el panel (Eventos, Cobros), Publica tu evento y la ayuda dicen «el martes».
      Se abre cuando esos textos lean el valor. (6j, 10 nov) — **✓ 9n-6 (15 nov):** el panel (Eventos: «Te llega · a tu banco el martes después del evento» y la nota de Cobros; el dinero por fecha y Cobros › Pagos de eventos), el Super Admin (Liquidaciones y la ficha del evento) dicen el día de la clave (`diaSemanaTxt` de lib/plazo-txt.ts; el día llega del servidor con la liquidación); Publica tu evento no lo dice. 0150 abre la clave y la ayuda lleva la nota del plazo. `pagos_banco_dia` sigue fijo (martes, decisión del fundador). Pruebas: adm6j (la clave ya se edita) y evt6c/evt6e/evt6f.
- [x] **→ 9n** · **6j · Ajustar el cupo de un RSVP desde el Super Admin:** hoy solo boletos, mesas y aforo del día (el cupo del RSVP lo cambia el organizador). (6j, 10 nov) — **✓ 9n-3 (14 nov):** la ficha del evento con RSVP trae «Cupo del RSVP (lugares)» con «Ajustar cupo» (no baja de lo guardado; el último ajuste manda sobre el organizador por el trigger `events_cupo_admin`). Prueba `adm9n3` paso 6; guardián `rsvpCupoAdmin`.
- [x] **9g** · **6j · Analítica › Eventos con la base de carga:** las vistas `evt_analitica_dia` / `evt_asistencia_dia` agregan en cada consulta; con 1 M de
      fechas y 5 M de boletos medirlas y, si pasan del presupuesto, materializarlas por día (refresco en el barrido). (6j, 10 nov) — **✓ 9g (14 nov):** 0137: las cuatro vistas pasan a tablas `*_cache` que rehace el barrido (40 días cada 10 min y la historia una vez al día; las vistas leen desde `analitica_desde()`, sin recorrer años); Analítica lee las tablas (guardián `derivadoNoEditable`). La medida con la base de carga de 1 M no se corrió aquí (va con la carga del CI).
- [x] **→ 9c** · **6j · Super Admin de Eventos en los 9 dispositivos:** `adm6j` corre en escritorio 1360 y teléfono 390 en local; falta la matriz de CI. (6j, 10 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [x] **→ 9f** · **6j · Textos del Super Admin de Eventos en inglés:** como el resto del admin, en español (las etiquetas de Configuración y las plantillas sí ES/EN). (6j, 10 nov)
      _9f-1/2 (14 nov): el mecanismo está (cookie `tl_lang`, selector Español / English, `par(l)` en `app/admin/TextosComun.tsx`) y Textos y páginas ya sale completo en los dos idiomas; este módulo sigue en español → resto del Super Admin en inglés (9f-4)._ — **✓ 9f-4 (15 nov):** el Super Admin entero sale en el idioma de la persona del equipo (`useE()` / `idioma()`; adm9n3 §11). Lo que arma el servidor (mensajes de las acciones, títulos de colas) sigue en español: va con 9f-3.
- [x] **6j · Avisos viejos con «{evento}» en el título:** se arregló al mandar (guardián avisoTituloLleno); lo que ya estaba en las bandejas del
      sandbox queda como estaba (no se reescribe). En producción no hay avisos viejos. (6j, 10 nov) — **✓ 9a (11 nov):** solo en las bandejas del sandbox; en producción no hay avisos viejos.

- [x] **→ después de abrir (DA-21)** · **6j · Promotores de eventos** (§6 #18: vender cortesías o cobrar por promotor, MEM 208): no se construye; los promotores usan códigos de
      descuento del organizador. Si el fundador lo quiere: un rol «promotor» con su código y su reporte. (6j, 10 nov) — _9a (11 nov): promotores de eventos (§3.9). En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ después de abrir (DA-22)** · **6j · Wallet como forma de pago** (§6 #8): solo tarjeta; el Wallet de To'Latino y Apple/Google Pay llegan con su fase. (6j, 10 nov) — _9a (11 nov): Wallet de To'Latino como forma de pago y Apple / Google Pay (§3.9). En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ 9n** · **6j · Panel › Eventos con cursor:** la lista del panel trae hasta 200 eventos (ahora lo vivo y próximo primero); un organizador con cientos de
      eventos necesita «Ver más» con cursor en Pasados y cancelados. (6j, 10 nov) — **✓ 9n-2 (14 nov):** lo vivo completo y lo pasado de a 20 con cursor (fecha+id) y «Ver más». Guardián eventosPanelConCursor; pan9n2 §6.
- [x] **→ 9b** · **6j · Pruebas que fallaron una vez en la corrida seguida de la fase y pasaron solas:** `evt6b-6c` (un aviso de React #418, texto distinto entre
      servidor y navegador, en una de sus ~40 pantallas; dos corridas más, una con la URL de cada error, salieron limpias) y `evt6i` (el paso de la
      propuesta que vence espera 52 s con el reloj real). Hacerlas deterministas: registrar la URL del error de hidratación y mover el reloj en la
      base en vez de esperar. (6j, 10 nov) — **✓ (15 nov):** evt6i ya no espera con el reloj real (adelanta el vencimiento en la base y espera 8 s); evt6b-6c (78 ✓), evt6c (70 ✓) y evt6i (75 ✓) en verde en la confirmación completa 43759335047, sin el aviso de hidratación.
- [x] **6j · Pruebas al revés viejas:** 4 casos ya no cazan porque cambian textos que un bloque posterior reemplazó (alreves6b `rsvpConCupo` sobre
      0107 y alreves6g `escaneoIdempotente` / `libroSoloInsercion` sobre 0112: la función viva es la redefinida en 0111 / 0113; alreves6d
      `devolverCoincide` sobre Transacciones.tsx de antes de 6i). Fallan igual con los guardianes de HEAD; apuntarlas a la última definición. (6j, 10 nov) — **✓ 9a (11 nov):** alreves6b apunta a la última definición (0110 / 0112) y alreves6d / 6g pasan: 31/31, 42/42, 32/32.

## Fase 7 · 7a (la ayuda como base de conocimiento y el Centro de ayuda)
- [x] **7a · Soporte detrás de la ayuda:** el pie «¿No es lo que buscabas?» y los «escríbenos / escribe a Soporte» de varias ayudas llevan a Mi cuenta
      hasta que exista Soporte (7b); 7b los cambia a `/soporte` y pone «Pregúntale al Compa» cuando llegue 7d. (7a, 10 nov) — 7b (10 nov): el pie
      del Centro de ayuda y de cada artículo dice **Escríbenos** y abre `/soporte`; los avisos del panel (foto quitada, reclamo, tipo ajustado)
      traen «Escribir a Soporte»; los textos de error dicen «Mi cuenta › Ayuda y soporte» o «Más › Ayuda y Soporte». Falta «Pregúntale al Compa» (7d). — **✓ 9a (11 nov):** «Pregúntale al Compa» en Soporte y en el Centro de ayuda (app/(app)/soporte/compa, 7d); prueba compa7d.
- [x] **→ 9f** · **7a · Inglés de la ayuda:** el inglés es un resumen fiel; ~25 archivos tienen menos de una quinta parte del largo del español (p. ej.
      propiedades-y-visitas, inscribirse, cita-con-doctores, emergencia-24-7). Ampliarlos antes de abrir; El Compa en inglés depende de eso. (7a, 10 nov) — **✓ 9f-5 (15 nov):** los 165 artículos con inglés por debajo de tres cuartos del español se rehicieron completos (cinco grupos; el español intacto, comprobado byte a byte); hoy los 210 están entre el 78 % y el 105 % del español. ayudaConForma y ayudaSinFaseInterna limpios.
- [x] **7a · SMS de invitación al equipo del panel:** `app/panel/acciones-equipo.ts` `enviarInvitacion` no manda nada (la pantalla y la ayuda lo dicen).
      Conectarlo a `avisarTelefono` como la invitación de porteros. (7a, 10 nov) — **✓ 9l (14 nov):** avisarTelefono(«equipo_invitado») con el código, por el único camino de los SMS.
- [x] **→ 9h** · **7a · Centro de ayuda público para buscadores:** los artículos de vecinos no entran a un sitemap todavía (las páginas de equipo y negocio ya
      dicen noindex). Con la web pública (Fase 9). (7a, 10 nov) — **✓ 9h (14 nov):** la parte 0 del mapa del sitio lleva `/ayuda` y cada artículo que ve quien entra SIN sesión (`audienciasDe(null)` = vecino; los de negocio y equipo nunca), más las páginas legales y la landing. Solo en producción.
- [x] **→ 9f** · **7a · Editar la ayuda desde el Super Admin:** hoy el repo es la fuente y el Super Admin solo pausa (§6 #12); el editor llega con el CMS. (7a, 10 nov) — **✓ 9f-5 (15 nov):** Textos y páginas › Ayuda › Editar (por sección, con motivo, sale al instante; Deshacer); 0168 (help_edits solo inserción, repo_sha256: el despliegue no pisa lo editado mientras el archivo no cambie; si cambia, manda el repo y la edición se cierra «en_repo» o «reemplazada»); /api/ayuda/ediciones + workflow «Ayuda editada» para pasarlo al repo (lo del equipo nunca sale); guardián ayudaEditadaRepoManda (alreves9f5 10/10); e2e ayu9f5.
- [x] **→ 9c** · **7a · Centro de ayuda en los 9 dispositivos:** `ayu7a` corre en 390 y 1360 en local; falta la matriz de CI. (7a, 10 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.

## Fase 7 · 7b (Soporte: casos con To'Latino)
- [x] **7b · Correo entrante de Soporte** (§6 #16): no se construye en esta fase; los casos entran por la app (y por WhatsApp en 7h). Una cuenta
      que no puede entrar (suspendida, baneada, dispositivo bloqueado) lee «Escríbele a Soporte» y hoy no tiene por dónde: definir el canal
      (correo de soporte o una página pública de contacto con verificación) antes de abrir. (7b, 10 nov) — **✓ 9l (14 nov):** Amazon SES → SNS firmado → /api/correo/entrada: solo lo que Amazon firma (tema propio, certificado de sns.*.amazonaws.com) y aprueba (SPF o DKIM, sin spam ni virus); el correo CONFIRMADO de una cuenta (aunque esté suspendida) abre un caso TK- tapado; contestar con el número en el asunto vuelve al caso. Guardián correoEntranteFirmado; avi9l sección 4.
- [x] **7b · Aviso de respuesta por correo** (plan: «push + correo»): hoy sop_recibido, sop_respuesta y sop_resuelto llegan a la campana de la
      app; el correo con plantilla propia (email_outbox) y el push llegan con el canal de push de las apps. (7b, 10 nov) — **✓ 9l (14 nov):** support_reply al correo confirmado (con el texto si el caso entró por correo); queda en support_replies_out.
- [x] **→ 9n** · **7b · Feriados del equipo** (§6 #17): el plazo cuenta lunes a viernes 9–6 sin feriados; sumar un calendario de feriados cuando haya
      equipo. (7b, 10 nov) — **✓ 9n (14 nov):** staff_holidays (Colas › Ajustes, solo un Admin; nada se borra) y soporte_sla no cuenta esos días.
- [x] **7b · Copiloto en la ficha del caso** («Sugerir respuesta con El Compa», §4 7g) y «Pregúntale al Compa» en Soporte (7d): la ficha y la
      pantalla ya tienen su lugar; se encienden con El Compa. (7b, 10 nov) — 7d: «Pregúntale al Compa». 7g (11 nov): el copiloto en la ficha del
      caso y en Colas › Ayuda con pedidos y citas (`compa7g`).
- [x] **7b · Analítica de Soporte** (`soporte_analitica_dia`: casos por tema, primera respuesta, SLA cumplido, «¿Se resolvió?») y Mi cuenta ›
      Avisos › Soporte: en 7i. Hoy las cifras salen en Super Admin › Soporte. (7b, 10 nov) — **✓ 9a (11 nov):** Analítica de Soporte (soporte_analitica_dia, 7i) y Mi cuenta › Avisos › Soporte; prueba adm7i.
- [x] **→ 9c** · **7b · Soporte en los 9 dispositivos:** `sop7b` corre en 390 y 1360 en local; falta la matriz de CI. (7b, 10 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [x] **→ 9n** · **7b · Asignar un caso a una persona concreta** (hoy: tomarlo uno mismo, «Tomar el siguiente caso» o «Pasar a Finanzas / un Admin», que lo
      deja sin asignar para ese rol). Elegir a quién desde la ficha, con la lista del equipo activo. (7b, 10 nov) — **✓ 9n (14 nov):** «Asignar a…» en el caso y en lote: a alguien activo cuyo rol ve la cola, con colas:aprobar, en la ciudad del caso; auditado.

## Fase 7 · 7c (el motor de El Compa)
- [ ] **→ 9q** · **Cuenta de Anthropic** (el fundador, en persona: términos y facturación) y la llave `ANTHROPIC_API_KEY` con el formulario seguro del entorno
      (nunca en el chat). Falta además el camino de la llave al servidor de pruebas (`/etc/tolatino/pruebas.env` → compose ya la pasa): el mismo
      que tendrán `STRIPE_SECRET_KEY` y Telnyx (hoy ninguna llave de terceros llega sola al servidor).
- [ ] **→ 9q** · **Retención cero (ZDR)** pedida a Anthropic para la cuenta de producción; si no la dan, decirlo en Privacidad (`privacidad-de-el-compa`).
- [ ] **→ 9q** · **Primera llamada real** con la llave en el sandbox: revisar el formato exacto de la respuesta (esquema, `stop_reason`, `usage`) contra
      `lib/compa/modelo-claude.ts` y que `inference_geo` y el esfuerzo bajo se acepten para Haiku 5.5; medir p95 (meta ≤ 4 s) y el costo real por turno.
- [ ] **→ 9q** · **Batería del modelo real** (`scripts/compa/bateria/`, ≥ 150 preguntas ES/EN con revisión determinista, meta ≥ 95 %) — gasta dinero, dentro del
      tope; con la llave.
      **23 nov: la batería ya existe** (175 casos, 350 preguntas ES/EN: vecino 89, panel 35, cliente a negocio 34, copiloto 17; guardián
      `bateriaCompaFija`, al revés `alrevesBateriaCompa`). Con las reglas da 69,7 % y con el simulador 66,9 % (lo esperado sin modelo). Falta correrla
      con la llave (`TOLATINO_BATERIA_MOTOR=claude`, unas 350 llamadas, tope 400) y llegar a 95 %. Las líneas 7e, 7f y 7g ya tienen sus casos dentro.
- [ ] **→ 9v** · **Encender en producción** (fase 9): poner `TOLATINO_COMPA=encendido` en el entorno de producción (candado de `lib/compa/interruptores.ts`).
      Sin eso, El Compa queda apagado aunque los interruptores digan otra cosa. El simulador no existe allí.
- [x] **Purga por retención** (12 meses → solo cifras) y por cuenta borrada (D5, 30 días): la ayuda `privacidad-de-el-compa` ya lo promete; se
      construye con el Super Admin completo de El Compa. `compa_retener_meses` queda bloqueada en Configuración hasta entonces. — **✓ 9d (14 nov):** la retención corre desde 7i (adm7i); la de cuenta borrada la hace la purga de 9d, que reusa `soporte_purgar_casos` y `compa_purgar_conversaciones` (adm7i 117 ✓ y datos9d en local).
- [ ] **→ 9s** · **Abogado:** aviso de IA en Términos y Privacidad; el texto (tapado y mínimo) se procesa con Anthropic en EE. UU.; quién del equipo lee las
      conversaciones y cuánto se guardan.
- [x] El copiloto, el panel y las respuestas automáticas usan el mismo motor (`turno` hoy solo acepta el uso «vecino»). — 7e (11 nov): el panel
      ya usa el motor (`turnoPanel` sobre `consultar()`, la llamada al modelo común); faltan las respuestas automáticas (7f) y el copiloto (7g).
      — 7f: respuestas automáticas por `consultar()`. 7g (11 nov): el copiloto también (`borradorCopiloto`, con su esquema y `verificarCopiloto`).
- [x] `go_to_panel` usa una lista cerrada mínima (hoy, mensajes, cobros, eventos, más) hasta que exista `compa_panel_guide`. — 7e (11 nov):
      `go_to_panel` va contra `compa_panel_guide` (0120) filtrada por las partes de la persona; confirmar relee la guía y pide `accesoPanel`.

## Fase 7 · 7d (El Compa para vecinos)
- [x] **→ después de abrir (DA-23)** · **7d · Botón «Ayuda» en operaciones vivas:** la hoja sale donde ya había «Ayuda con …» (casi siempre en operaciones terminadas). Para una
      cita o mesa pendiente, El Compa la cancela desde Soporte › Pregúntale al Compa; el diseño pone «Ayuda» también en la cita por venir. Decidir
      si se suma ese botón en cada pantalla de operación viva. (7d, 10 nov) — _9a (11 nov): el botón «Ayuda» en cada operación viva (hoy El Compa cancela desde Soporte). En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ después de abrir (DA-24)** · **7d · Ampliar lo que El Compa puede cancelar** (§6 #6): hoy solo citas y mesas pendientes y sin cobro (`CANCELABLES`); visitas, fiestas,
      viajes o noches pendientes abren su pantalla. Decisión del fundador. (7d, 10 nov) — _9a (11 nov): ampliar lo que El Compa puede cancelar (visitas, fiestas, viajes, noches). En `docs/DESPUES-DE-ABRIR.md`._
- [x] **7d · Pruebas viejas de Ayuda con El Compa encendido:** `ayuda2i`, `cit3e`, `ayu4if`, `ayu4z` pasan con El Compa apagado y al tope; encendido
      la hoja sale antes del formulario (es el cambio) y esas pruebas deben entrar por «Algo no salió bien» o con `?de=compa`. Ajustarlas cuando
      pasen a la matriz de CI. (7d, 10 nov) — **✓ 9a (11 nov):** ayuda2i, cit3e, ayu4if y ayu4z pasan con El Compa encendido: entran por la hoja («Algo no está bien / no salió bien») o con ?de=compa.
- [x] **7d · Super Admin › Usuarios 360° › El Compa** (cifras por persona) y «Marcar respuesta incorrecta», Resumen y Negocios de `ADM-COMPA`:
      con el Super Admin completo de El Compa (7i). La ficha con el hilo y las lecturas anotadas ya están (7d). (7d, 10 nov) — **✓ 9a (11 nov):** Usuarios 360° › El Compa y «Marcar respuesta incorrecta» (app/admin/ElCompaAdmin.tsx, 7i); prueba adm7i.
- [x] **→ 9c** · **7d · El Compa en los 9 dispositivos:** `compa7d` corre en 390 y 1360 en local; falta la matriz de CI. (7d, 10 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [x] **7d · Pantalla de un pedido sin hora de «listo» o de respuesta** (`lib/pedir.ts` `pedidoDe` falla con `ready_at` o `respond_by` nulos): la
      semilla 0041 repara el pedido de la 0040; pedidos de prueba hechos a mano siguen fallando. Hacer la pantalla tolerante. (7d, 10 nov) — **✓ 9a (11 nov):** pednull crea su propio pedido sin horas y pasa (15 ✓); cazó que el detalle del panel decía «antes de las null» → arreglado (app/panel/Pedidos.tsx) y el guardián pedidoHorasOpcionales lo vigila.

## Fase 7 · 7e (El Compa en el panel)
- [x] **7e · Un miembro con partes en la semilla del sandbox:** el panel no tiene todavía la pantalla para dar partes a alguien del equipo
      (Moderadores, más arriba), así que en el sandbox no hay un miembro con una sola parte para mirar «Eso lo ve el dueño». La prueba `compa7e`
      lo crea en la base local. Propuesta: la semilla 0042 (7f) suma una moderadora de prueba en Sabor Dominicano con «Hoy y pedidos». (7e, 11 nov)
      — 7f (11 nov): la semilla 0042 suma a Rosa Prueba (5705550691), moderadora de Sabor Dominicano con solo «Hoy y pedidos».
- [x] **7e · Respuestas automáticas en Panel › El Compa** (Pro, `lockB` para Free, «Pruébalo como cliente», «Lo que contestó El Compa»): 7f. Hoy
      la sección es solo el asistente y su cabecera no las menciona. (7e, 11 nov) — 7f (11 nov): hechas, y la cabecera dice «…y, con Pro, contesta a
      tus clientes cuando tú no puedes.».
- [x] **→ 9c** · **7e · El Compa del panel en los 9 dispositivos:** `compa7e` corre en 390 y 1360 en local; falta la matriz de CI. (7e, 11 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [ ] **→ 9q** · **7e · Calidad con el modelo real:** la batería (`scripts/compa/bateria/`) debe sumar preguntas del panel (dueño y miembro con partes,
      ES/EN, «llévame a…», dinero, transferir el negocio) cuando haya llave. Con el simulador la respuesta es la guía o el primer trozo de ayuda;
      con Haiku debería elegir el trozo útil. (7e, 11 nov)
- [x] **7e · Visto de paso: el pedido pagado de la semilla 0040 (El Fogón, #1360 en local) no tiene líneas** (`operation_lines`): su «Ayuda
      con el pedido › Falta algo» muestra «¿QUÉ PLATOS?» vacío y no deja seguir. `compa7d` §8 ya elige un pedido con líneas; corregir la semilla
      (una semilla nueva que le sume sus líneas, sin tocar la 0040) o que el formulario lo diga. (7e, 11 nov) — **✓ 9a (11 nov):** la semilla nueva infra/pruebas/semilla/0049_base_nueva.sql le pone sus dos líneas ($80) sin tocar la 0040.
- [x] **7e · «Cambiar mi teléfono / ciudad / borrar la cuenta» escrito en el panel** abre un caso de cuenta del negocio (el plan lo pide así);
      si el dueño quería su cuenta personal, ¿mejor abrirle Mi cuenta como al vecino? Decisión del fundador. (7e, 11 nov) — **✓ 9a (11 nov):** «cambiar mi teléfono / ciudad / borrar la cuenta» escrito en el panel abre un caso de cuenta del negocio (REVISION 9a).

## Fase 7 · 7f (respuestas automáticas de El Compa y «Sugerir respuesta»)
- [x] **→ 9n** · **7f · «Si no contestas en 10 min» y «Siempre, al instante»** (CUÁNDO del diseño): hoy solo «Fuera de tu horario» (§6 #8). Se construyen con
      `chat_threads.compa_pending_until` (ya existe) y el barrido; `compa_auto_espera_min` queda bloqueada en Configuración hasta entonces. (7f, 11 nov) — _(9n-2, 14 nov): no entró: pide el trabajo del barrido de compa_pending_until y su prueba; sigue abierto._ — _(9n-7, 15 nov): hecho. Los tres CUÁNDO en Panel › El Compa; «Si no contestas» marca `chat_threads.compa_wait_until` (0153) y el barrido lo pasa al turno al vencer (si el negocio contestó, nada); `compa_auto_espera_min` abierta en Configuración. Por WhatsApp/SMS «si no contestas» cuenta como fuera de horario. Guardián compaRespuestaAuto al día; compa7f §12._
- [x] **7f · WhatsApp y SMS en las respuestas automáticas** (POR DÓNDE): 7h. Hoy solo el chat de To'Latino (`channels` = {app}). (7f, 11 nov)
      — 7h (11 nov): POR DÓNDE con WhatsApp y SMS, solo con el número del negocio conectado en Super Admin › El Compa › Canales (`compa7h`).
- [x] **→ 9b** · **7f · «order by» sobre `id::text`** (clase): en Postgres `select id::text … order by id` ordena el texto (100 antes que 98). Cazado en 7f
      (arreglado en lib/compa y lib/mensajes, guardián `ordenSinTexto` solo ahí); quedan ~45 consultas en otros módulos (p. ej. `change_proposals
      … order by id desc limit 1` en citas, fiestas, noche, inscripciones, visitas y viajes; listas de secciones e ítems; `payments` en ayuda-cita
      y layaway). Arreglarlas y ampliar el guardián a todo el código (tarea sugerida en la sesión). (7f, 11 nov) — **✓ 9b-3 (13 nov):** `ordenSinTexto` revisa todo `apps/web/lib` y `apps/web/app`; las 50 consultas que ordenaban el texto del id, arregladas (califican la columna); al revés en `alreves9b3`.
- [ ] **→ 9q** · **7f · Calidad con el modelo real:** la batería (`scripts/compa/bateria/`) debe sumar preguntas de clientes a un negocio cerrado (horario,
      menú, cómo pedir, descuentos, «¿hay mesa?», inyecciones en la nota del dueño y en una FAQ, inglés y spanglish) y borradores de «Sugerir
      respuesta». Con el simulador, una pregunta de precio contesta los tres primeros del menú (no el que preguntaron): con Haiku debería elegir.
      El idioma del cliente se adivina por sus palabras (y si no, el de su cuenta). (7f, 11 nov)
- [ ] **→ 9c** · **7f · En los 9 dispositivos:** `compa7f` corre en 390 y 1360 en local; falta la matriz de CI. La prueba vieja de Mensajes (`msg2p`) pasa con
      El Compa apagado y al tope; con las respuestas automáticas encendidas en Sabor Dominicano su paso «cerrado → la fija» no pasa tal cual
      (contesta El Compa, que es el cambio): en CI debe correr con El Compa apagado o apagarlas antes. (7f, 11 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._
- [x] **→ 9m** · **7f · Mensajes no tapa lo que escribe el cliente al negocio** (2p): un número de seguro social (9 dígitos) llega tal cual al negocio; El
      Compa sí lo tapa en lo suyo. ¿Tapar en Mensajes también (como Soporte)? Decisión del fundador. (7f, 11 nov) — **✓ 9m (14 nov):** Mensajes tapa tarjetas y seguro social como Soporte (`tapar` en `lib/mensajes.ts`: «[tapado]» y el aviso «No compartas eso aquí»); la base rechaza el que se salte la app (`mensajes_sin_secretos`, 0143). Guardián `mensajesTapados`. Prueba: `vec9m`.
- [x] **7f · «Marcar respuesta incorrecta»** en una respuesta automática (Super Admin › El Compa › ficha) y analítica de respuestas automáticas: 7i.
      Hoy el reporte del cliente abre el caso en «Mensajes reportados» y ahí se apaga en la conversación. (7f, 11 nov) — **✓ 9a (11 nov):** «Marcar respuesta incorrecta» en una respuesta automática y su analítica (7i, app/admin/ElCompaAdmin.tsx); prueba adm7i.
- [ ] **→ 9s** · **7f · Para el abogado:** respuestas automáticas en nombre de un negocio (que es una IA, que no confirma ni promete) y responsabilidad del
      negocio por lo que escribe en «Lo que El Compa debe saber». (7f, 11 nov)

## Fase 7 · 7g (el copiloto del equipo)
- [ ] **→ 9q** · **7g · Calidad del copiloto con el modelo real (Sonnet):** la batería (`scripts/compa/bateria/`) debe sumar casos de Soporte y ayudas escaladas
      (cobro doble, devolución que no llega, cuenta, técnico; ES/EN; inyección en el mensaje de la persona y en una nota interna; notas internas que
      no deben salir; montos que pide la persona) cuando haya llave. Con el simulador el borrador es fijo («Ya estoy revisando…») y el resumen dice
      el tema; con Sonnet debería resumir de verdad y elegir la macro. Revisar también si el esfuerzo bajo alcanza para Sonnet. (7g, 11 nov)
- [x] **→ 9n** · **7g · «Resolver» y «Resolver y devolver» de un caso TK- con el texto del borrador:** solo «Enviar» marca `from_draft` (y tal cual / editado);
      si alguien usa el borrador para resolver, el borrador queda «descartado» al día. ¿Llevar el borrador también a esos dos? (7g, 11 nov) — _(9n-7, 15 nov): hecho (decisión AB: sí). Los dos toman el borrador como «Enviar» (borradorDe: de ese caso, de esa persona, sin usar y de hoy) → from_draft y el borrador «tal cual»/«editado»; la auditoría lo dice. Guardián copilotoSoloBorrador cubre los tres; compa7g §3b._
- [x] **7g · El copiloto en Cuidado de niños, No me dejan cancelar y Posible estafa:** no sale (datos de niños, constancias y sanciones: decide
      una persona sin IA). Y no lee operaciones de Salud, Profesionales, inscripciones ni con datos privados. Si se quiere, es decisión del
      fundador. (7g, 11 nov) — **✓ 9a (11 nov):** el copiloto no sale en Cuidado de niños, No me dejan cancelar ni Posible estafa, ni lee Salud, Profesionales ni inscripciones (REVISION 9a).
- [x] **→ 9f** · **7g · Lo del equipo (resumen y siguiente paso) en español** (el Super Admin es en español); el borrador sale en el idioma de la persona.
      Cuando el Super Admin tenga inglés, pedirlos en el idioma de quien lo usa. (7g, 11 nov)
      _9f-1/2 (14 nov): el mecanismo está (cookie `tl_lang`, selector Español / English, `par(l)` en `app/admin/TextosComun.tsx`) y Textos y páginas ya sale completo en los dos idiomas; este módulo sigue en español → resto del Super Admin en inglés (9f-4)._
      **✓ 9f (15 nov):** el resumen, el siguiente paso y los avisos del copiloto salen en el idioma de quien usa el Super Admin (cookie `tl_lang`):
      `copilotoSugerir` lo pasa a `borradorCopiloto`; el modelo lo recibe en los datos (`equipo.idioma`, regla 2 de SISTEMA_COPILOTO) y el borrador de
      reglas tiene su versión en inglés. El borrador sigue en el idioma de la persona. compa7g lo comprueba con un equipo en inglés.
- [ ] **→ 9s** · **7g · Para el abogado y Privacidad:** el texto de un caso de Soporte (tapado, sin teléfono ni correo) y las notas internas del equipo se
      procesan con Anthropic en EE. UU. cuando el equipo pide un borrador (la ayuda `privacidad-de-el-compa` ya lo dice). Va con la retención cero
      y el aviso de IA de 7c. (7g, 11 nov)
- [x] **→ 9c** · **7g · En los 9 dispositivos:** `compa7g` corre en 390 y 1360 en local; falta la matriz de CI. (7g, 11 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.

## Pedidos sin hora de listo o de respuesta (10 nov)
- [x] **Un pedido con `ready_at` o `respond_by` vacíos tumbaba con un 500 la página del pedido del cliente y TODA la pantalla Hoy del panel**
      (`hm2m(null)` en `lib/pedir.ts` y `lib/pedidos.ts`). Ahora esas horas son `string | null`: el cliente ve el pedido sin la hora («La
      cocina ya lo tiene», «Te avisamos cuando esté listo») y el panel lo lista sin hora. Reproducido antes del arreglo (500 en las tres
      pantallas) y probado después en el navegador (`pednull.cjs`, 15/15). Guardián `pedidoHorasOpcionales` (4/4 al revés). (10 nov)
- [x] **`pedidos2c.cjs` (prueba vieja de pedidos) espera «Nada pendiente» en Hoy**, pero desde 6i Hoy también cuenta las solicitudes de evento
      privado abiertas (la semilla deja EP-4125 pendiente en Sabor Dominicano). El pedido vence bien (1378 · expired); hay que actualizar la
      prueba para que limpie o ignore esas solicitudes. (10 nov) — **✓ 9a (11 nov):** pedidos2c ya no espera «Nada pendiente»: comprueba que el pedido vencido sale de «Esperan tu respuesta» (pruebas/e2e/pedidos2c.cjs).

## Fase 7 · 7h (El Compa por WhatsApp y SMS con enlace)
- [ ] **→ 9q** · **7h · Cuentas de los proveedores (el fundador, en persona):** Telnyx (número de To'Latino + registro **10DLC** de la marca y la campaña de
      respuestas, con STOP/HELP) y Meta (WhatsApp Business Account verificado, la app y el número). Las llaves (`TELNYX_API_KEY`, la llave
      pública `TELNYX_PUBLIC_KEY`, `WHATSAPP_APP_SECRET`, `WHATSAPP_TOKEN`, `WHATSAPP_VERIFY_TOKEN`) van al formulario seguro del entorno; el
      compose ya las pasa (vacías). Falta el camino de las llaves a `/etc/tolatino/pruebas.env` (el mismo que Stripe y Anthropic). (7h, 11 nov)
- [ ] **→ 9q** · **7h · Hosts de salida para el sandbox:** `api.telnyx.com` y `graph.facebook.com` cuando haya llaves (no se tocó la red). (7h, 11 nov)
- [ ] **→ 9v** · **7h · Fase 9:** WhatsApp encendido y **SMS apagado** (§6 #14): poner `compa.channel.sms` en pausa en producción, además del candado
      `TOLATINO_COMPA=encendido`. Conectar el número de To'Latino en Super Admin › El Compa › Canales. (7h, 11 nov)
- [ ] **→ 9q** · **7h · Respuesta de STOP de los proveedores:** Telnyx y Meta pueden mandar su propia confirmación de STOP; El Compa ya manda una. Dejar una
      sola (apagar la del perfil de Telnyx o la nuestra) al conectar. Con el canal en pausa, solo sale la del proveedor. (7h, 11 nov)
- [x] **7h · Plantillas de WhatsApp (escribir primero):** fuera de la ventana de 24 h no sale nada; los avisos por WhatsApp (código de entrada,
      boletos, citas) necesitan plantillas aprobadas por Meta. No se construyó. (7h, 11 nov) — **✓ 9l (14 nov):** wa_templates (código, boletos, cita, soporte; ES y EN) con su estado en Meta, «Mandar a Meta» y el webhook firmado de su estado; Soporte la usa fuera de la ventana si está aprobada. Mandarlas con la cuenta real → 9q (línea nueva).
- [ ] **→ 9n** · **7h · Bandeja de los negocios por SMS:** las respuestas automáticas por SMS a un número del negocio funcionan, pero el dueño no tiene
      dónde leer ni contestar esos SMS en To'Latino (el de WhatsApp lo lee en su app de WhatsApp Business). Antes de encender SMS a negocios,
      una bandeja en Mensajes o dejarlo solo en WhatsApp. (7h, 11 nov) — _(9n-2, 14 nov): no entró: necesita su diseño de bandeja en Mensajes; antes de encender SMS a negocios sigue valiendo dejarlo solo en WhatsApp._
- [x] **7h · Estado de entrega** (los avisos `message.finalized` de Telnyx y los `statuses` de Meta): hoy se ignoran; anotarlos en
      `compa_outbound` y en las cifras de Notificaciones (también los SMS de avisos). Sin reintentos de un envío que falló. (7h, 11 nov) — **✓ 9l (14 nov):** message.finalized de Telnyx → sms_attempts / sms_outbox (y la salida de El Compa); statuses de Meta → compa_outbound; reintentos con espera creciente. Guardián smsConReintento.
- [x] **7h · Especificaciones del contrato fijas:** `scripts/contrato-canales/correr.sh` baja la especificación de Telnyx (`master`) y la de Meta
      (`main`, v23.0) en cada corrida; fijarlas a un commit para que un cambio del proveedor no rompa la CI sin aviso. (7h, 11 nov) — **✓ 9l (14 nov):** correr.sh las baja de un commit fijo (Telnyx bf2eb8e…, Meta e96a1c9…) y revisa su sha256; el contrato prueba también mandarPlantilla, crearPlantillaMeta, los avisos de entrega y el estado de las plantillas (31 ✓ con las especificaciones fijas).
- [x] **7h · El simulador y los SMS de avisos:** los avisos por SMS (`lib/avisos.ts`, 6d transferencias/cortesías/lista de espera, 6g puerta,
      7a invitación al equipo) siguen saliendo por su propio camino (Telnyx con `TELNYX_FROM`, modo pruebas en el sandbox); ahora respetan STOP
      («baja»). Unificar su salida con `lib/compa/canales-proveedor.ts` cuando se conecte Telnyx. (7h, 11 nov) — **✓ 9l (14 nov):** UN solo camino (lib/sms): avisos, SMS a números sin cuenta, el código para entrar y El Compa por SMS; solo canales-proveedor.ts habla con Telnyx.
- [x] **7h · Soporte por WhatsApp** (admin-dashboard L271): hoy WhatsApp habla con El Compa y «Con una persona» abre un caso TK-; el equipo
      contesta en la app (la persona lo ve ahí), no por WhatsApp. Contestar el caso por WhatsApp = decisión del fundador (costo por mensaje). (7h, 11 nov) — **✓ 9l (14 nov):** la respuesta del equipo le llega por WhatsApp dentro de las 24 h (gratis en la ventana de servicio); encendido de fábrica y reversible en Configuración › Avisos y canales (REVISION 9l).
- [x] **7h · Inundación de remitentes falsos:** el límite es por teléfono (30 al día); un ataque con muchos números falsos por SMS gastaría
      mensajes. Agregar un tope global por minuto con alerta antes de encender SMS. (7h, 11 nov) — **✓ 9l (14 nov):** tope global de números distintos por minuto (60, Configuración) con alerta a los Admins una vez cada 10 minutos (canal_alertas); STOP siempre se respeta. avi9l sección 3.
- [ ] **→ 9s** · **7h · Para el abogado:** TCPA / 10DLC (consentimiento: el canal se enciende en Mi cuenta; STOP/HELP), política de WhatsApp Business
      (ventana de 24 h, opt-in, IA que se presenta) y el aviso de que el texto pasa por Telnyx/Meta y por el proveedor de IA. (7h, 11 nov)
- [x] **→ 9c** · **7h · En los 9 dispositivos:** `compa7h` corre en 390 y 1360 en local; falta la matriz de CI. (7h, 11 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.

## Fase 7 · 7i (Super Admin completo de El Compa y Soporte; cierre de la Fase 7)
- [x] **7i · Borrado definitivo de una cuenta (D5) completo:** la purga de 7i vacía a los 30 días las conversaciones con El Compa, los casos de
      Soporte y sus fotos de una cuenta borrada (`compa_purgar`, `barrerRetencion`). El resto de lo que promete «Borrar mi cuenta» (perfil,
      direcciones, guardados, reseñas, comentarios, Mensajes con negocios, pasar la cuenta a `deleted`) sigue en el trabajo de Mi cuenta (2h, arriba). — **✓ 9d (14 nov):** todo eso por el mapa (`lib/datos/purgar.ts`); prueba datos9d (local, 61 ✓).
      (7i, 11 nov)
- [x] **7i · Soporte por correo entrante** (admin-dashboard L271, §6 #16): no en esta fase; El Compa y Soporte viven en la app, la web, WhatsApp y
      SMS. (7i, 11 nov) — **✓ 9l (14 nov):** ver 7b · Correo entrante de Soporte (Super Admin › Soporte › Por correo).
- [ ] **→ 9q** · **7i · Batería del modelo real** (§7: ≥ 150 preguntas ES/EN, ≥ 95 %) y el **presupuesto de velocidad** con la base de carga (`compa-1m`):
      sin llave de Anthropic no se corren; todo lo de 7a–7i se probó con el simulador. (7i, 11 nov)
- [x] **9g** · **7i · Analítica a escala:** `compa_analitica_dia` y `soporte_analitica_dia` agrupan al leer (como las vistas de Eventos); con millones
      de conversaciones, pasarlas a una tabla de cifras diarias que llene el barrido. (7i, 11 nov) — **✓ 9g (14 nov):** 0137: `compa_analitica_dia_cache` y `soporte_analitica_dia_cache` (lo mismo que Eventos); Soporte también lee la tabla. Evidencia: tablas = vistas en la base local y en `ana9g`.
- [x] **7i · «Plazo cumplido» de un caso reabierto:** la vista compara la primera respuesta con el plazo vigente del caso (un caso reabierto
      tiene plazo nuevo). Si hace falta el plazo original, guardarlo aparte al abrir. (7i, 11 nov) — **✓ 9a (11 nov):** «Plazo cumplido» compara con el plazo vigente del caso (REVISION 9a).
- [x] **→ 9c** · **7i · En los 9 dispositivos:** `adm7i` corre en 390 y 1360 en local; falta la matriz de CI y la corrida de CI de 0124 / 0043. (7i, 11 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [x] **7i · «Traducir con El Compa» y «Tómale foto a tu lista»** siguen como decidió el plan (§6 #9, #10): «Traducir» con el traductor propio y la
      foto de la lista sin construir; cambiarlo es decisión del fundador. (7i, 11 nov) — **✓ 9a (11 nov):** como decidió el plan (§6 #9, #10 de la Fase 7) (REVISION 9a).


## Fase 8 → Fase 9 (del plan de las apps, 11 nov)
- [ ] **→ 9u** · Build de producción apuntando a `tolatino.com` con su `apple-app-site-association` y `assetlinks.json`; llave de APNs y proyecto de Firebase de producción, aparte de los del sandbox.
- [ ] **→ 9u** · Cuentas de revisión en producción (decisión I, choque anotado en REVISION) y textos finales de `/privacidad` y `/terminos` revisados por el abogado.
- [x] **→ 9u** · Ninguna pantalla «Pronto» alcanzable en los builds de tienda (Apple 2.1); la purga final de la cuenta a los 30 días corriendo (L314). — **✓ (3 dic):** inventario de apps/web (todo lo que no es del Super Admin, que es solo web): la única función a medias alcanzable era la fila «Tus historias de Instagram · Pronto» de Mi negocio › Video (`panel/Panel.tsx`); dentro de las apps ya no sale (`c.compraPro`, decide el servidor), en la web sigue. Lo demás es legítimo: la ciudad que aún no abre con su lista de espera (`CiudadPronto`, `CiudadSelector`), «pronto» como tiempo y el estado «elegido» de un grupo. `sinEnConstruccion` ahora también caza la promesa «Pronto / Próximamente / Coming soon» y el botón muerto (`onClick` vacío, `href="#"`); al revés: `alrevesPantallasAMedias` (21 casos). La purga a los 30 días corre en el barrido central (`datosPurga` → `purgarVencidas`, guardián `purgaCompleta`; e2e `datos9d` §8 con el reloj movido y `barr9t9b` §21). Quedan en sus líneas, no aquí: el texto de respaldo de `/privacidad` y `/terminos` si no hubiera versión publicada («se publica pronto», `_legal/PaginaLegal.tsx`; lo cubre la línea de los textos finales del abogado) y la landing `/acceso` (9h, lista de espera).
- [ ] **→ 9u** · Enviar a revisión y lanzamiento por fases; beta real en Hazleton.
- [ ] **→ 9r** · Apple Pay / Google Pay nativos; Smart App Banner; passkeys obligatorias para el equipo. — _9j (14 nov): lo del equipo está (segundo factor
      obligatorio: llave o TOTP). Apple Pay / Google Pay nativos y el Smart App Banner necesitan las apps en las tiendas y Stripe de verdad (Paquetes 8-1/8-2 y 9-1)._
- [ ] **→ 9u** · El día del envío: revisar de nuevo las reglas de compras externas en EE. UU. y el SDK mínimo que pide cada tienda.

## Fase 8 · 8a (las cuatro cáscaras, el puente, las islas y el llavero; 11 nov)
- [x] **→ 9p** · **Paquete 8-0 (dominio) — bloqueado en el fundador:** `pruebas.tolatino.com` detrás de Cloudflare con HTTPS completo, Let's Encrypt en
      `deploy.sh`, nginx en 443, `TOLATINO_URL` y cookies `secure`. Hasta entonces las cuatro apps (que apuntan a `https://pruebas.tolatino.com`)
      abren su página local «Sin señal». Para probar Android contra la IP: `TOLATINO_URL=http://2.31.196.167 node apps/mobile/scripts/generar.mjs
      --preparar` (la app permite HTTP solo si la URL es HTTP; iOS nunca). (8a, 11 nov) — _3 dic: **hecho y servido** lo de Cloudflare: la zona tolatino.com activa, `pruebas.tolatino.com` detrás de Cloudflare y https://pruebas.tolatino.com contesta 200 (navegador real; `/api/salud` 200), SSL de la zona «Full (strict)», HTTPS siempre, TLS ≥ 1.2, WAF y caché (`/_next/static/` sale `cf-cache-status: HIT`). En el repo: `TOLATINO_URL` en el compose; cookies Secure (ya salen con X-Forwarded-Proto https, que nginx manda en el 443); el origen cifrado: la llave nace en el servidor, su solicitud en `/estado/csr.txt`, el certificado de **Cloudflare Origin CA** (no Let's Encrypt: Cloudflare delante, 15 años, sin renovar) llega sellado (ORIGEN_CERT) y nginx enciende el 443 solo si es de esa llave (guardián `origenHttps`, prueba `origen-https.test.sh` 20/20). **Hecho del todo (3 dic, noche):** la solicitud se firmó con Cloudflare Origin CA (vence en 2041), el certificado subió sellado, el servidor sirve el 443 (`/estado/https.txt`) y se quitó la excepción «flexible» en vivo y en el repo (`config_temporal: []`, guardián `origenHttps` ya no deja ninguna). Medido servido: `/api/salud` 200 por «Full (strict)», cookie `Secure; HttpOnly; SameSite=lax`, `strict-transport-security: max-age=86400`. Lo que queda (cerrar el 80 y la IP, Access) va en sus líneas de abajo._
- [x] **Primera corrida de `cascara-android` y `cascara-ios` en CI** (11 nov): compilan los 8; el humo cazó cuatro defectos, ya corregidos con
      su guardián: (1) **seguridad**: en Negocios, Repartidor y Puerta un iframe de otro origen alcanzaba el puente (`server.url` con ruta →
      Capacitor caía a `addJavascriptInterface`), y en las cuatro `CapacitorCookiesAndroidInterface.setCookie` estaba abierto a todo marco
      (`puenteSoloNuestroOrigen`); (2) las cuatro de iOS se cerraban al abrir (SplashScreen pide `LaunchScreen.storyboard`; `cascaraArrancaIos`);
      (3) en Android la página local no se hidrataba y la isla no abría ni tenía TLLocal (con `server.url`, Capacitor no sirve el origen local:
      lo sirve `MainActivity`; `islaCoherente`); (4) el humo daba por buena la isla en cualquier página. (8a, 11 nov)
- [ ] **→ 9r** · **El JS de Capacitor en el origen local de Android** se toma por reflexión de `Bridge.getJSInjector()` (privado; Capacitor 8.6.0 fijo).
      Al subir Capacitor, revisar que siga: si falta, las islas caen a su respaldo web y el humo lo dice («tllocal»: false). (8a, 11 nov) — _9b-3 (13 nov): con las tiendas de verdad (9r)._
- [ ] **→ 9p** · **La red en la WebView** (11 nov, `senalHonesta`): en Android `RedWebView` le cuenta la red a la WebView (`ACCESS_NETWORK_STATE`, normal) y
      el humo lo prueba en modo avión; las islas dicen «hay señal» solo si nuestro servidor responde (`lib/nativo/senal.ts`). Pendiente: (1) iOS
      no se tocó — WKWebView sigue la red del sistema solo, pero el simulador no tiene modo avión: probarlo en un iPhone real con `nat8a`;
      (2) con el dominio (Paquete 8-0), comprobar en el emulador que con red la isla del Repartidor sí dice «Hay señal» (hoy el servidor no
      responde por HTTPS y la isla dice, con razón, «Sin señal»); (3) `setNetworkAvailable` apaga la Network Information API de la WebView
      (`navigator.connection`): nadie la usa hoy; si alguien la necesita, que la lea del lado nativo. (8a, 11 nov) — _9a (11 nov): (2) con el dominio, la isla del Repartidor con red dice «Hay señal»; (1) iOS en un iPhone real va con 9r; (3) es una nota._
- [ ] **→ 9r** · **Humo de iOS más hondo:** hoy solo «abre y sigue viva» (y lo que escribe Capacitor). Falta en el simulador: la isla, TLLocal y el marco
      ajeno sin puente (el portero `TLBridgeViewController` solo lo vigila el guardián). Va con el XCUITest de `nat8a`. (8a, 11 nov) — _9b-3 (13 nov): XCUITest más hondo con las tiendas de verdad (9r); el CI de 9b es web._
- [ ] **→ 9p** · **`nat8a` completo en emulador y simulador** cuando haya dominio: modo avión al abrir → isla de la Puerta con la lista firmada guardada en
      TLLocal; otra cuenta en el mismo teléfono no ve nada; un iframe de otro origen (Stripe Elements) no alcanza el puente (en iOS, el portero
      `TLBridgeViewController`). XCUITest mínimo en el job de iOS. (8a, 11 nov)
- [ ] **→ 9p** · **App-Bound Domains en iOS** (`limitsNavigationsToAppBoundDomains`): declarado y apagado; encenderlo solo después de probar la hoja de Stripe
      y su 3-D Secure en el simulador. (8a, 11 nov)
- [ ] **→ 9r** · **Islas más livianas:** hoy se copia todo `/_next/static` (≈6 MB por app); copiar solo los trozos que usan las islas. (8a, 11 nov) — _9b-3 (13 nov): con las tiendas de verdad (9r)._
- [x] **→ después de abrir (DA-25)** · **La isla de la Puerta en la app sube la cola sola** (hoy la sube la puerta en línea, con la misma cola del llavero): necesitaría un token de
      la sesión de puerta y CORS desde el origen local. (8a, 11 nov) — _9a (11 nov): la isla de la Puerta sube su cola sola (token de la sesión de puerta y CORS desde el origen local). En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ 9m** · **Mi cuenta › Ajustes › Privacidad** con «Este iPhone · To'Latino 1.0 (12)» en cada sesión (hoy lo dice Usuarios 360°). (8a, 11 nov) — **✓ 9m (14 nov):** Cada sesión dice «Este iPhone · To'Latino 1.0 (12)» (app, versión y build del rótulo de la app). Prueba: `vec9m`.
- [ ] **→ 9p** · **«Abrir en la web» desde una app en pausa** cuando existan los enlaces universales: que no vuelva a abrir la misma app (excluir
      `?web=1` en el AASA o abrir con la vista del navegador). (8a, 11 nov)
- [x] **El llavero:** lectura por el CI con OIDC y aviso de llaves que vencen (barrido) — tubería de las tiendas. (8a, 11 nov) — **✓ 9j (14 nov):** la
      lectura por OIDC es de 8h (`lib/tiendas/oidc.ts`); el aviso: `avisarLlavesQueVencen` en el barrido (toda llave viva con fecha, 30 días, 7 días y vencida,
      una vez por etapa, plantilla `llave_vence`) y cada reemplazo en `key_rotations`. Guardián `llaveConVencimiento`.
- [x] **Imagen del sandbox en local:** `docker build` no corrió aquí (corepack no sale a npm desde dentro de Docker en esta máquina); la
      instalación congelada sin `apps/mobile` se probó aparte con pnpm. El CI la construye en cada push. (8a, 11 nov) — **✓ 9a (11 nov):** el CI construye la imagen en cada push (.github/workflows/ci.yml); en local no hace falta.
- [ ] **→ 9r** · **Presupuesto de velocidad de las apps** (tocar el ícono → primer pintado ≤ 1.5 s; isla ≤ 400 ms): medir en emulador y simulador. (8a, 11 nov) — _9b-3 (13 nov): se mide en emulador y simulador con las tiendas de verdad (9r); la carga de 9b-3 mide la base._
- [x] **→ 9c** · **En los 9 dispositivos:** `app8a` corre en 390 y 1360 en local; falta la matriz de CI. (8a, 11 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.

## Fase 8 · 8c (avisos push propios: Web Push, APNs y FCM; push primero, SMS de respaldo; 11 nov)
- [ ] **→ 9p** · **Web Push en el iPhone del fundador (W, paso 1):** necesita el dominio con HTTPS (Paquete 8-0). En el sandbox por HTTP en la IP los
      navegadores no permiten Web Push: Mi cuenta dice «no disponible» y todo sigue por la campana y el SMS (probado). (8c, 11 nov)
- [ ] **→ 9r** · **APNs y FCM de verdad:** hoy contra los simuladores (`scripts/push-sim`) y el contrato (`scripts/contrato-push`, en el CI). Faltan la llave
      .p8 de APNs con su Team ID y la cuenta de servicio de Firebase en el llavero (Paquete 8-2), y la primera prueba en un iPhone (TestFlight) y
      un Android. El sandbox usa el APNs de producción (TestFlight); un build de Xcode necesita `APNS_ENTORNO=desarrollo`. (8c, 11 nov)
- [ ] **→ 9r** · **Firebase en la cáscara de Android:** el CI de las tiendas (8h) escribe `res/values/firebase.xml` de cada sabor desde el llavero (el
      plugin de avisos lo necesita para pedir el token). Hasta entonces Android dice «no disponible» y no pide el token (pedirlo sin
      Firebase cerraría la app). Quitar esa compuerta cuando todo build la lleve. (8c, 11 nov)
- [ ] **→ 9r** · **iOS: `aps-environment`** va en `project.yml` como «development»; la exportación a TestFlight lo cambia a producción (a verificar en el
      primer build firmado de 8h). No se compiló aquí (sin Xcode). (8c, 11 nov)
- [ ] **→ 9q** · **El SMS de respaldo sale de verdad cuando haya Telnyx** (`TELNYX_API_KEY`, `TELNYX_FROM`, 10DLC): hoy «en modo pruebas» en el sandbox; los
      textos de Mi cuenta › Avisos y del Super Admin que lo nombran están anotados en el guardián promesaSms. (8c, 11 nov)
- [x] **«pushsubscriptionchange»:** si el navegador cambia la suscripción sola, hoy se vuelve a registrar al abrir To'Latino (una vez al día);
      atenderlo en el service worker necesita una ruta propia (las acciones del servidor no se llaman desde ahí). (8c, 11 nov) — **✓ 9l (14 nov):** el service worker se vuelve a suscribir con la misma llave y avisa a /api/push/renovar (mismo origen y la sesión); la vieja queda «reemplazado». avi9l prueba la ruta (el evento del navegador no se puede disparar en Chromium sin pantalla).
- [x] **Silencio de noche:** lo que no es crítico no sale por push entre 10 PM y 7 AM (como el SMS), ni se manda a las 7. Alternativa a decidir:
      mandarlo «sin sonido» (iOS `passive`). (8c, 11 nov) — **✓ 9a (11 nov):** lo no crítico no sale por push de 10 PM a 7 AM, como el SMS (REVISION 9a); «sin sonido» queda como alternativa.
- [ ] **→ 9q** · **Web Push en Chromium de verdad:** la prueba `push8c` reemplaza `PushManager.subscribe` en la página (el Chromium de Playwright no tiene
      credenciales del servicio de push de Google); el resto es real (service worker, permiso, cifrado, VAPID, descifrar, mostrar, tocar). Probar
      una vez en un Chrome y un Safari reales con el dominio. (8c, 11 nov) — _9b-3 (13 nov): con los avisos listos (9l)._ — _9l (14 nov): pasa a 9q: necesita el dominio con HTTPS y un Chrome y un Safari reales._
- [x] **→ 9b** · **Presupuesto de velocidad en la base de carga** (`scripts/carga/apps-1m.mjs`, máquina aparte): aquí, 10 000 avisos por la tubería real en
      la base local: avisar() con el push encolado, media 4,98 ms (p95 6,3 ms); el trabajador entregó 10 000 en 49,8 s al simulador (tope
      `push_por_minuto` 10 000; los 50 de más salieron el minuto siguiente); 0 duplicados. Falta APNs p95 ≤ 2 s contra Apple. (8c, 11 nov) — **✓ 9b-3 (13 nov):** con 5 M de avisos en la base: avisar() con el push encolado p95 1,5 / 1,8 ms y la bandeja 0,5 / 0,6 ms (cargas 43457199398 / 43460154153). APNs p95 ≤ 2 s contra Apple, con las tiendas de verdad (9r).
- [x] **Íconos de la web instalada:** `public/assets/app/icono-*.png` salen del logo del sistema sobre `--tl-action` (el mismo dibujo que el
      ícono de la app To'Latino); se generaron una vez con sharp. Si el ícono de la app cambia, regenerarlos. (8c, 11 nov) — **✓ 9a (11 nov):** nota para el día que cambie el ícono (regenerarlos con sharp); sin cambio.
- [x] **→ 9c** · **En los 9 dispositivos:** `push8c` corre en 390 y 1360 en local; falta la matriz de CI. (8c, 11 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.

## Fase 8 · 8f (programa beta, «Reportar un problema», errores y cierres propios, Sistema › Apps completo; 11 nov)
- [ ] **→ 9r** · **TestFlight interno de verdad:** hoy contra el simulador de App Store Connect (`scripts/tiendas-sim`) y el contrato (`scripts/contrato-tiendas`,
      especificación OpenAPI 4.6 fijada por su sha256). Faltan la cuenta de Apple y la llave de la API en el llavero (Paquete 8-2), y verificar con
      Apple que el rol DEVELOPER sin aprovisionamiento alcanza para ser tester interno (si no, MARKETING). (8f, 11 nov)
- [ ] **→ 9r** · **Retroalimentación de TestFlight a Soporte:** la API la tiene (`betaFeedbackScreenshotSubmissions` y `betaFeedbackCrashSubmissions`, en la
      especificación); traerla como casos `reporte_app` cuando haya cuenta (8h). (8f, 11 nov)
- [ ] **→ 9r** · **Play interno:** la API no acepta correos (solo Grupos de Google). Decidir con el fundador si se usa un Grupo de Google para la lista (y
      agregar por la API) o se sigue agregando en Play Console (paso del Paquete 8-2). (8f, 11 nov)
- [ ] **→ 9r** · **APK propio de verdad:** hoy el build «disponible» del sandbox es un APK de PRUEBA que arma el servidor y no se instala. 8h sube los APK
      firmados por el CI (con su sha256) a `privado/apk/` y los registra en `app_builds`; nginx corta en 14 MB los cuerpos de subida: la subida del
      CI va directa al almacenamiento. Probar la instalación en un Android real (fuentes desconocidas). (8f, 11 nov)
- [ ] **→ 9r** · **Símbolos nativos:** los cierres de iOS y Android llegan con binario y desplazamiento (iOS) o la pila de Java ofuscada por R8; simbolizar con
      el dSYM y el `mapping.txt` que 8h guarda en `app_builds.symbols_media_id`. (8f, 11 nov) — _9j (14 nov): sin builds reales firmados no hay dSYM que probar
      (ni llvm-symbolizer / retrace en la imagen): con las tiendas de verdad (9r)._
- [ ] **→ 9r** · **Compilar lo nativo de 8f:** `TLReporteBeta.swift` / `.java` y los tres métodos nuevos de TLReporte (`ultimaCaptura`, `agitar`, `cierres`) los
      compila el CI de las cáscaras; probar en un iPhone y un Android reales agitar (captura de la pantalla) y un cierre que aparezca al abrir otra
      vez. MetricKit entrega los cierres al abrir de nuevo (iOS 15+). (8f, 11 nov)
- [ ] **→ 9r** · **Privacidad en las tiendas:** declarar «Datos de diagnóstico / Crash data» (sin vincular a la persona, sin rastreo) en `PrivacyInfo.xcprivacy`
      (`NSPrivacyCollectedDataTypes`, desde `generar.mjs`) y en las etiquetas de App Store y la sección de seguridad de datos de Play (8i). (8f, 11 nov)
- [x] **→ 9b** · **Tope de errores con varios procesos:** el tope por minuto vive en la memoria de cada proceso; en producción con varios procesos (o
      máquinas) se multiplica. Pasar a un contador compartido o a Cloudflare (límite por IP en `/api/errores`) en la Fase 9. (8f, 11 nov) — **✓ 9b-3 (13 nov):** el tope global, por teléfono y por conexión van a `rate_counters` (`dentroDelTope`), compartidos; lo descartado se cuenta en las últimas 24 h (Sistema › Apps). Cloudflare delante queda para 9o.
- [ ] **→ 9u** · **Vuelta atrás por «Errores en vivo»:** en producción, un pico en la web servida debe volver al despliegue anterior y, en las apps, pausar el
      lanzamiento por fases por la API de las tiendas (Fase 9). Hoy avisa a los Admins. (8f, 11 nov) — _9o (14 nov): la web ya vuelve atrás sola si aparecen grupos de errores nuevos (vuelta_errores_nuevos, Configuración › Despliegues; `infra/comun/azulverde.sh`). Pausar el lanzamiento por fases de las apps por la API de las tiendas va con las apps públicas (9u)._
- [x] **La semilla 0045 en una base nueva** no crea testers ni el caso de ejemplo si todavía no existen esas cuentas (las crean otras semillas o las
      pruebas); los builds y los grupos de errores sí. (8f, 11 nov) — **✓ 9a (11 nov):** la semilla 0049 crea a Ana, Juan y Lucía si faltan y repite los bloques idempotentes de 0044, 0045 y 0046; probada en una base nueva (6 teléfonos de push, 3 testers, el caso de Lucía, 60 posiciones) y dos veces.
- [x] **→ 9c** · **En los 9 dispositivos:** `beta8f` corre en 390 y 1360 en local; falta la matriz de CI. (8f, 11 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.
- [x] **El registro de la web vive en la memoria de la pestaña:** una navegación con recarga completa (Panel › Más usa una recarga) lo empieza de
      nuevo, así que un reporte desde el panel en el navegador trae pocas pantallas. En las apps vive en el nativo y sobrevive. Pasarlo a
      `sessionStorage` (solo familias de pantalla) si el equipo lo echa de menos. (8f, 11 nov) — **✓ 9a (11 nov):** el registro de la web vive en la memoria de la pestaña (REVISION 9a); sessionStorage si el equipo lo echa de menos.
- [ ] **→ 9t** · **Mapas de fuente y CPU:** cada proceso guarda hasta 12 mapas abiertos; un atacante dentro del tope por minuto puede obligar a abrir mapas
      distintos (cada uno cuesta leer y decodificar ~1 MB). Medir en la base de carga y, si hace falta, simbolizar en un trabajador aparte. (8f, 11 nov) — _9b-3 (13 nov): el tope por minuto ya es compartido (rate_counters); medir la CPU de simbolizar y, si hace falta, un trabajador aparte, con Sistema › Salud (9j)._ — _9j (14 nov): Salud ya cuenta los errores por tipo; la
      medida de CPU va en el ensayo de producción (9o), con la base de carga._ — _9o (14 nov): el ensayo no lleva la base de carga; se mide con la carga sobre producción en acceso anticipado (9t), con Prometheus en Sistema › Salud._

## Fase 8 · 8e (lo nativo de cada app: la ruta del Repartidor, la Puerta, el boleto, compartir, «Escanear cupón»; 11 nov)
- [ ] **→ 9r** · **La ruta en un teléfono real:** Android (servicio en primer plano con la pantalla apagada horas, batería, Doze) e iPhone (modo de fondo,
      indicador azul, que la app no se suspenda en una entrega de 40 min). El humo del emulador cubre Android; en iOS el simulador solo compila y
      abre (sin prueba de la ruta: el XCUITest con `simctl location` queda para cuando haya dominio). (8e, 11 nov)
- [ ] **→ 9p** · **Web sin HTTPS:** el sandbox se sirve por HTTP en la IP y el navegador no da la ubicación ahí: el Repartidor en la web dice «este navegador
      no da tu ubicación». Con el dominio (Paquete 8-0) funciona; la app nativa no depende de esto. (8e, 11 nov) — _3 dic: el sandbox ya se sirve por https://pruebas.tolatino.com (Cloudflare). Se cierra cuando el fundador vea en el teléfono que el Repartidor pide la ubicación ahí (REVISION, «El sandbox por https»)._
- [ ] **→ 9r** · **El aviso fijo en Android 13+ sin permiso de avisos:** si el repartidor dice que no a los avisos, el servicio sigue y Android lo lista en
      el administrador de tareas, pero el aviso no sale en la barra. Revisar en un Android real si conviene insistir. (8e, 11 nov)
- [ ] **→ 9r** · **Linterna en iPhone:** `AVCaptureDevice.torchMode` con la cámara del WebView abierta: *a verificar* en un iPhone real (el simulador no
      tiene luz). Si choca, la Puerta en iPhone se queda sin linterna (como hoy en Safari). (8e, 11 nov)
- [ ] **→ 9r** · **Fijar la pantalla en Android real:** si «Fijar apps» está apagado en Ajustes, `startLockTask` puede no hacer nada en algunos teléfonos;
      la Puerta lo dice. Probar en 2–3 marcas. (8e, 11 nov)
- [ ] **→ 9t** · **Ritmo y carga:** guardar una posición ≤ 30 ms y 200 por segundo sostenidas (2 000 repartidores cada 10 s) en la base de carga
      (`scripts/carga/apps-1m.mjs`, máquina aparte); SSE de la ruta ≤ 1 s. Aquí: 64 comprobaciones funcionales, sin medida de carga. El tope de una
      llamada por segundo por token vive en la memoria de cada proceso (como el de errores): con varios procesos, contador compartido. (8e, 11 nov) — _9b-3 (13 nov): una posición p95 3,9 / 3,6 ms (≤ 30) y el ritmo sostenido 189 / 200 por segundo (2 000 repartidores cada 10 s, 11 / 0 de menos). El p95 DURANTE el ritmo fue 2 860 / 673 ms (tope 30; cargas 43457199398 / 43460154153): un solo proceso de Node con 10 conexiones y la base en la misma máquina de 4 núcleos del runner. Se mide de nuevo con la app y la base en su sitio (varios procesos, la base aparte) antes de encender producción (9t)_
- [ ] **→ 9p** · **Teselas en las capturas:** en local no corre el servidor de teselas; las capturas de los mapas se ven sin calles. Rehacerlas en el sandbox
      con el dominio. (8e, 11 nov)
- [x] **La semilla 0046 en una base nueva** no crea las entregas de ejemplo si todavía no existen Juan (+1 570 555 0144) y Héctor (+1 570 555 0210)
      (las crean las pruebas), igual que 0044 y 0045. (8e, 11 nov) — **✓ 9a (11 nov):** igual que L1239: 0049 crea a Juan y repite 0046 (las dos entregas de Héctor) en una base nueva.
- [x] **→ 9n** · **Ofertas al repartidor («Aceptar» con cuenta regresiva), lotes y prueba de entrega con foto** siguen en «Repartidor (bloque 2l)»; cuando
      exista la oferta, «Aceptar» pasa a ser el paso que inicia la ruta (hoy «Voy por el pedido»). (8e, 11 nov) — **✓ 9n (14 nov):** ofertas con cuenta regresiva y prueba de entrega con foto hechas (ver «Repartidor (bloque 2l)»); los lotes, después de abrir (§6 #21).
- [ ] **→ 9r** · **Privacidad en las tiendas:** declarar «Ubicación precisa · funcionalidad de la app · vinculada a la persona · sin rastreo» para To'Latino
      Repartidor (y To'Latino «al usar») en `PrivacyInfo.xcprivacy` y en la sección de seguridad de datos de Play; en Play, la **declaración de
      ubicación en segundo plano** no aplica (no se pide ACCESS_BACKGROUND_LOCATION) pero sí la de **servicio en primer plano de tipo ubicación**
      (video corto del flujo). (8i, 11 nov)
- [x] **→ 9c** · **En los 9 dispositivos:** `app8e` corre en 390 y 1360 en local; falta la matriz de CI. (8e, 11 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.

## Fase 8 · 8g (el boleto en Apple Wallet y Google Wallet; 11 nov)
- [ ] **→ 9p** · **Solo después del Paquete 8-0 (dominio con HTTPS):** el iPhone del fundador NO puede agregar un pase desde el sandbox por HTTP en la IP:
      Apple Wallet exige `webServiceURL` con **HTTPS** (y el .pkpass se baja por Safari). Hoy el pase dice `https://pruebas.tolatino.com/api/pases`
      (BASE_URL); hasta que ese dominio responda, el pase se agrega pero no se actualiza. Con el dominio: agregar un boleto de prueba a Wallet,
      transferirlo y ver que el pase se anula solo. (8g, 11 nov)
- [ ] **→ 9r** · **Certificado del Pass Type ID (Paquete 8-2, opcional):** crear el Pass Type ID `pass.com.tolatino.boletos` en developer.apple.com, generar
      la solicitud en Super Admin › Sistema › Integraciones › Wallet, subirla a Apple, bajar el .cer y subirlo ahí. Todo lo demás (firma, servicio
      web, avisos) quedó probado contra una cadena de prueba hecha en el momento y simuladores. (8g, 11 nov)
- [ ] **→ 9r** · **A verificar con el certificado de verdad:** (1) que el intermedio que trae el AIA del .cer sea **Apple WWDR G4** (aquí no se pudo bajar
      `www.apple.com/certificateauthority`: el proxy lo negó; el servidor baja el intermedio de la dirección que dice el propio certificado, solo
      de `certs.apple.com` / `www.apple.com`, y comprueba que lo firmó); (2) que el aviso de cambio a APNs (TLS con el certificado del pase, cuerpo
      «{}», tema = Pass Type ID) entra **sin `apns-push-type`** — Apple no documenta cuál lleva un aviso de Wallet; (3) que `pass.strings` en
      UTF-16 con BOM se lee bien en un iPhone en inglés; (4) que el 304 de «If-Modified-Since» (no está en la lista actual de Apple, sí en la
      vieja) no molesta a Wallet. (8g, 11 nov)
- [ ] **→ 9r** · **Cuenta de emisor de Google Wallet (Paquete 8-2, opcional):** crear la cuenta en Google Pay & Wallet Console, la cuenta de servicio con
      acceso a la API de Wallet y subirla con el **ID del emisor** en Integraciones › Llaves. Las clases quedan en «UNDER_REVIEW»: Google las aprueba
      (a verificar el tiempo). Sin ella, solo sale Apple. (8g, 11 nov)
- [ ] **→ 9r** · **Arte oficial de los botones (hueco #9):** las insignias de hoy son **provisionales** (negro, borde gris, texto ES/EN, sin logos), marcadas
      `data-arte="provisional"`. Apple da el arte (SVG por idioma) solo después de **aceptar la «Apple Wallet Marketing Artwork License
      Agreement»** en developer.apple.com/wallet/add-to-apple-wallet-guidelines; Google, en su página de marca de Google Wallet (no abrió desde
      este entorno). Es un acuerdo legal del dueño de la cuenta: el fundador lo acepta (o da el OK para que Claude lo acepte en su nombre) y se
      reemplazan los dos botones ES/EN por el SVG oficial en `Wallet.tsx` (y se revisa que la licencia deje tenerlos en un repo público). (8g, 11 nov)
- [x] **El correo de la compra** todavía no trae los botones de Wallet (lleva a Mis boletos, donde están). Con el arte oficial: sumar las dos
      insignias al recibo (`lib/correo/recibos.ts`), enlazadas a la página del boleto. (8g, 11 nov) — **✓ 9l (14 nov):** el recibo trae «Agregar a Apple Wallet» y «Agregar a Google Wallet» (las insignias provisionales de 8g en HTML) a la página del boleto, solo si Wallet está disponible para ese boleto; el arte oficial sigue en REVISION 8g.
- [ ] **→ 9r** · **Dentro de la app iOS (Capacitor):** el botón abre el .pkpass con un enlace firmado de 10 minutos en la vista del sistema (Safari), porque
      el WebView no muestra «Agregar a Wallet». Probar en TestFlight; si no basta, un plugin nativo pequeño con `PKAddPassesViewController`
      (versión nueva de la app, revisada). (8g, 11 nov)
- [x] **→ 9b** · **Los límites del servicio web** (pase_ws_por_minuto por dirección) viven en la memoria de cada proceso; con varios procesos, contador
      compartido. El de registros por teléfono por hora está en la base. Detrás de Cloudflare, la dirección es `CF-Connecting-IP` (hoy
      `x-real-ip` de nginx). (8g, 11 nov) — **✓ 9b-3 (13 nov):** `permitido()` cuenta en `rate_counters` (compartido); la dirección detrás de Cloudflare (`CF-Connecting-IP`) queda para 9o con el resto de Cloudflare.
- [ ] **→ 9q** · **Ritmo:** un escaneo en la puerta marca el boleto «usado» y eso actualiza su pase (un aviso a cada teléfono que lo sigue). En una noche de
      2 000 personas con Wallet son 2 000 avisos a APNs en una hora: medir en la base de carga junto con el push (8c). (8g, 11 nov) — _9b-3 (13 nov): no se midió (los avisos a Apple necesitan APNs de verdad); con los avisos listos (9l)_ — _9l (14 nov): pasa a 9q: necesita APNs de verdad._
- [x] **→ 9c** · **En los 9 dispositivos:** `wal8g` corre en 390 y 1360 en local; falta la matriz de CI. (8g, 11 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._ — **✓ 19 nov (9c-6):** la punta a punta entera corre en los tres anchos extremos (iPhone SE 375, iPad 820, escritorio 1024) con el trabajo `anchos`, además de 390 y 1360 y del recorrido `disp9b` con capturas y axe en los 9; la primera confirmación con todo en verde: 44856657972.

## Fase 8 · 8d (entrar con Face ID o huella: llaves de acceso; 11 nov)
- [ ] **→ 9p** · **Solo después del Paquete 8-0 (dominio con HTTPS):** las llaves no se pueden usar en el sandbox por HTTP en la IP (el navegador no da WebAuthn
      sin contexto seguro; la app no ofrece nada). Con `https://pruebas.tolatino.com`: probar en el iPhone del fundador (Safari) registrar, salir y entrar
      con Face ID, y quitarla. `PASSKEY_RP_ID` / `PASSKEY_ORIGENES` ya están en el compose. (8d, 11 nov)
- [ ] **→ 9p** · **TLLlave en las apps (8b + 8h):** el plugin compila en las 4 apps (CI) pero está apagado (`apps.json` → `llaves.activas: false`). Para
      encenderlo: (1) 8b sirve `/.well-known/apple-app-site-association` con `webcredentials` de los cuatro IDs y `assetlinks.json` con
      `delegate_permission/common.get_login_creds`; (2) cada target de iOS lleva `com.apple.developer.associated-domains` = `webcredentials:pruebas.tolatino.com`
      (capacidad en el App ID, 8h); (3) 8h suma a `PASSKEY_ORIGENES` el origen `android:apk-key-hash:<sha256 de la llave de firma>` (la de subida y la de
      Play App Signing); (4) `activas: true` y probar en el simulador de iOS (a verificar que ofrece passkeys con dominio asociado) y en el emulador con
      un perfil de Google. (8d, 11 nov)
- [x] **Passkeys obligatorias para el equipo (T#30):** hoy se ofrecen y Sistema › Equipo dice quién la tiene; exigirla para entrar al Super Admin es
      la Fase 9 (ver «Super Admin (bloque 3c)» L36). (8d, 11 nov) — **✓ 9j (14 nov):** obligatoria la llave O la app de códigos (sin dominio no hay llaves en
      el sandbox); una sesión abierta con la llave ya trae los dos pasos; Sistema › Equipo dice el segundo factor de cada uno.
- [x] **El borrado definitivo a los 30 días (L314)** no corre todavía; cuando corra, sus llaves quedan quitadas con la cuenta (hoy una cuenta borrada
      ya no entra con llave: lo revisa `abrirSesionEn`). (8d, 11 nov) — **✓ 9d (14 nov):** la purga deja sus llaves revocadas («Cuenta borrada») y `abrirSesionEn` no deja entrar pasada la fecha.
- [ ] **→ 9v** · **Nombres de los administradores de llaves (AAGUID):** la lista corta de `lib/llaves/llaves.ts` (iCloud Keychain, Google Password Manager, Windows
      Hello, Samsung Pass, 1Password, Bitwarden) es solo para el nombre que se muestra; revisarla contra la lista pública el día del lanzamiento. (8d, 11 nov) — _9a (11 nov): revisar la lista corta de AAGUID contra la lista pública el día de la apertura._

## Fase 8 · 8h (la tubería de las tiendas; 11 nov)
- [ ] **→ 9p** · **Paquete 8-0 (dominio con HTTPS):** sin él la tubería no entrega ninguna llave (el CI ve que no hay https y no manda su token). Con
      `https://pruebas.tolatino.com` detrás de Cloudflare en modo **Full (strict)**: lanzar «Tiendas» y ver en Integraciones › Lecturas del CI que
      entró. (8h, 11 nov)
- [ ] **→ 9r** · **Paquete 8-2 (llaves):** subir en Integraciones la llave de la API de App Store Connect (rol Admin, con el Issuer ID), la cuenta de servicio de
      Google Play (invitada en Play Console con permiso de publicar en las cuatro apps) y el **token de GitHub** para «Pedir un build» (de grano fino,
      solo este repositorio, permiso «Actions: write», vence como máximo en un año: anotar el vencimiento al subirlo). Crear las cuatro apps en App
      Store Connect y en Play Console (no hay API). (8h, 11 nov)
- [ ] **→ 9p** · **La llave de subida de Android la crea el primer job** (plan §3.5): falta el pedido OIDC que guarda en el llavero una llave generada en el CI
      **solo si no existe**, con la contraseña derivada (`claveAlmacen`, ya escrita). Hasta entonces el CI firma con una llave desechable y no sube
      nada. Igual para el certificado de distribución de iOS si la firma administrada por Apple no alcanza (a verificar con la cuenta real). (8h, 11 nov)
- [ ] **→ 9r** · **Primer TestFlight real** en el iPhone del fundador y primer build en Play interno: verificar `xcodebuild -exportArchive` con destino upload
      y la llave de la API (sin fastlane), que App Store Connect procese y que el grupo interno lo reciba; y que la primera subida por API a una app
      recién creada en Play funcione. (8h, 11 nov)
- [ ] **→ 9r** · **Símbolos nativos:** el CI sube el dSYM (y el mapping.txt si un día se activa R8) al almacén privado (`app_builds.symbols_key`), pero los
      cierres nativos todavía no se simbolizan con ellos (llvm-symbolizer / retrace en la imagen). (8h, 11 nov) — _9j (14 nov): con builds reales (9r)._
- [ ] **→ 9p** · **La huella de la firma de Google** (`lib/tiendas/play.ts` `huellaFirmaGoogle`, generatedapks.list) está escrita y probada contra el simulador,
      pero no se usa todavía: 8b la lleva a assetlinks.json y 8d a `PASSKEY_ORIGENES` (`android:apk-key-hash:`). (8h, 11 nov)
- [ ] **→ 9r** · **La configuración de Firebase de la app** (google-services / firebase.xml para el push de Android) no la escribe todavía el CI desde el
      llavero. (8h, 11 nov)
- [ ] **→ 9r** · **El entorno «tiendas» de GitHub:** hoy lo creó GitHub al primer uso, sin reglas. Ponerle «solo la rama pruebas» (y produccion en la Fase 9)
      por la API cuando haya un token con permiso de administración. (8h, 11 nov)
- [ ] **→ 9r** · **Cloudflare (plan gratis) corta los cuerpos en 100 MB:** un .aab o un dSYM más grande no pasaría; medir el tamaño real de los builds. (8h, 11 nov)
- [x] **`app_min_build_*` nunca por encima del último build disponible** (plan §3.5): no lo revisa 8h; revisarlo al cambiar el mínimo en Sistema ›
      Apps. (8h, 11 nov) — **✓ 9j (14 nov):** `cambiarBuild` lo rechaza en producción (mínimo y aviso, contra `app_builds` disponible); en el sandbox los builds
      son de prueba y se guarda diciéndolo (así `app8a` sigue). Guardián `minimoDisponible`.
- [ ] **→ 9u** · **Fase 9:** encender `app.tiendas.publico` con el OK del fundador, aceptar la rama produccion en el servidor de producción, el sabor de
      producción y los envíos a revisión pública (hoy la base los rechaza). (8h, 11 nov)

## Fase 8 · 8i (fichas, capturas, privacidad, reglas de las tiendas, cuentas de revisión, «Lo que te toca»; 11 nov)
- [ ] **→ 9r** · **Subir las fichas de verdad** (Sistema › Apps › Fichas y revisión › Subir como borrador) cuando estén la llave de la API de App Store Connect,
      la cuenta de servicio de Play y las cuatro apps creadas con una versión en preparación (Paquetes 8-1/8-2). Hoy solo contra los simuladores. (8i, 11 nov)
- [ ] **→ 9p** · **Capturas definitivas:** el job «capturas» de tiendas.yml (workflow_dispatch con capturas=si) las hace con la semilla en una base desechable del
      CI; las fotos de la semilla viven en el almacén del sandbox, así que en el CI salen sin foto. Con el dominio con HTTPS, rehacerlas contra el sandbox
      (o subir las fotos de la semilla al almacén del job) y revisarlas a ojo antes de la Fase 9; en la Fase 9, con negocios reales que den permiso (§6 #23). (8i, 11 nov)
- [ ] **→ 9r** · **Capturas de iPhone en el simulador real** (`xcrun simctl io booted screenshot` navegando con XCUITest): hoy las de Apple salen de WebKit con
      el rótulo de la app en 1320×2868; la cáscara de iOS solo se captura en su humo (Cáscaras). Hace falta XCUITest para navegar dentro de la app. (8i, 11 nov) — _9b-3 (13 nov): con las tiendas de verdad (9r)._
- [ ] **→ 9u** · **Tamaños de captura del día del envío:** Apple pide hoy 6.9" (APP_IPHONE_67, 1320×2868) y Google teléfono (1080×2400 aquí); volver a leerlo. (8i, 11 nov)
- [ ] **→ 9r** · **Data safety por la API:** Google tiene `applications.dataSafety` (el mismo CSV; probado contra el simulador del descubrimiento oficial). Es una
      declaración legal del dueño: el servidor no la manda sola. Decidir con el fundador si la sube Claude (con su OK) o la importa él. Los ids
      `PSL_…` del CSV, a verificar con la plantilla de Play Console del día. (8i, 11 nov)
- [ ] **→ 9r** · **Apple App Privacy** no está en la API: el fundador la toca con la pantalla Declaraciones (Paquete 8-3). (8i, 11 nov)
- [ ] **→ 9u** · **Clasificación por edad de Apple:** respuestas en `apps/mobile/tiendas/declaraciones.json` (con la escala de 2025: 13+/16+/18+); revisar el
      resultado que calcule Apple y «advertising» (Destacados de Pro: ¿cuenta como publicidad?) el día del envío. (8i, 11 nov)
- [ ] **→ 9u** · **Cuentas de revisión de producción (Fase 9):** crearlas a mano con el OK del fundador (número reservado, negocio de revisión oculto, portero
      invitado desde ese negocio, un evento de revisión), los cuatro `REVISION_CODIGO_*` en los secretos de producción y encender `app.revision.cuentas`
      (en producción además pide `app.tiendas.publico`). En el sandbox, deploy.sh crea los códigos al azar. (8i, 11 nov)
- [ ] **→ 9u** · **Puerta de revisión:** la semilla no la hace portera (el teléfono del portero va cifrado con la llave del entorno): invitarla desde el panel
      del negocio de revisión y darle un evento de revisión antes de mandar Puerta a revisión. (8i, 11 nov)
- [ ] **→ 9p** · **Face ID en las fichas:** las fichas no lo mencionan porque las llaves de acceso en las apps esperan el dominio (8b). Agregarlo cuando funcione. (8i, 11 nov)
- [x] **→ 9m** · **«Pronto»** (`sinProntoEnTienda`): 7 pantallas usan Pronto (Buscar, la categoría, Eventos, Esta noche…). Antes de la revisión pública,
      ninguna alcanzable dentro de las apps; con `TOLATINO_FASE=9` el guardián falla. (8i, 11 nov) — **✓ 9m (14 nov):** Pronto.tsx borrado (9a); `sinEnConstruccion` en verde.
- [ ] **→ 9u** · **Reglas de EE. UU. sobre enlaces a compras externas** (caso Epic, 2025): hoy Pro no se ofrece ni se enlaza en las apps (3.1.3(f)); volver a
      leerlas el día del envío y decidir con el fundador. (8i, 11 nov)
- [ ] **→ 9r** · **Novedades de Google:** van con cada lanzamiento (notas de la versión de la pista), no con la ficha; la tubería todavía no las manda en
      `tracks.update`. (8i, 11 nov) — _9j (14 nov): no se hizo; las notas de la versión se prueban con la primera subida real a Play (9r): el simulador no
      comprueba su forma._
- [x] **9e** · **/privacidad:** el texto sale de docs/legal/ con versión y sha256 (legal_pages), los datos del inventario y del mapa; /terminos y las otras
      nueve páginas existen sin sesión, en ES y EN. Evidencia: leg9e (cada página ES/EN, 22 ✓) y el paso 1 de fich8i al día. La revisión del abogado
      sigue en «Fase 9 · 9e» → 9s. (8i, 11 nov · 9e, 14 nov)
- [ ] **→ 9p** · **Analítica › Apps · enlaces que abren la app o la web:** espera los enlaces universales (8b). (8i, 11 nov)

## Fase 9 · 9a (las pruebas al repo y la LAUNCH con destino; 11 nov)
- [x] **→ 9b** · **CI «capturas de las fichas» (Tiendas, corrida 43106676848, `pruebas` b7e65b3, `capturas=si`):** el paso «adb exec-out
      screencap de cada app» falla igual en los dos intentos: cliente ES 6/6 capturas, y la primera llamada CDP de EN (`cdp.mjs 9222 eval
      document.cookie=…`) recibe ECONNREFUSED 127.0.0.1:9222; en el intento 1 el emulador ya no estaba («could not connect to TCP port 5554»).
      Probable: el emulador o la WebView mueren después de la vuelta en español (memoria de swiftshader) o se pierde el reenvío del puerto; además
      `capturas-android.sh` aborta por `set -e` en vez de decir qué falló. Las capturas de la tienda hechas con la web (`capturas.mjs`) nunca
      llegaron a correr en el CI con los últimos arreglos. (9a, 11 nov)
      **9b-1 (12 nov), sigue en rojo:** `capturas-android.sh` ya no aborta: toma por toma (✓/✗ con el motivo), reenvío de DevTools por llamada
      con el pid de ese momento, la app abierta de nuevo y con su sesión en cada idioma, el emulador vuelto a levantar si se va (máx. 2) y un
      diagnóstico en `capturas-android/diagnostico` (adb, memoria, disco, kernel, el logcat entero, los volcados). Tres corridas en el CI:
      43149359125 (4 GB, 3 núcleos) el emulador se fue al abrir la primera app; 43152342224 (4 GB, sin Vulkan) al navegar la primera;
      43154886642 (memoria por defecto, sin Vulkan) **4 de 6 capturas en español** y después la app y el emulador se fueron. En las tres: 10–11 GB
      libres, 75 GB de disco libres, sin OOM en el kernel, sin volcado de fallo y el logcat corta solo: el proceso del emulador (qemu) desaparece
      mientras la WebView carga páginas reales (el humo, con páginas locales, pasa). Falta: probar otra imagen (API 33 o 35), fijar una versión
      del emulador (`emulator-build`) o `-gpu guest`, y bajar el peso de las páginas en la cáscara de pruebas.
      **Hecho (9b-1, 12 nov):** con `-gpu guest` (la WebView dibuja dentro del emulador, sin el traductor de OpenGL del runner) y la toma
      que antes comprueba emulador vivo y app con proceso: Tiendas **43162239412 en verde** (a2c2c73, `capturas=si`), «capturas de Android:
      12 bien, 0 mal, emulador levantado de nuevo 0 vez/veces» (cliente ES 6/6 incluida «5-boletos», donde antes se caía, y EN 6/6); los
      demás trabajos (Android ×4, iOS ×4, JWKS, islas) también en verde.
- [x] **→ 9b** · **Humo de Android inestable (Cáscaras, corrida 43106680850, intento 1):** solo la app «cliente»: `navigator.onLine` = true en
      modo avión, logcat «red para la WebView: sí» al abrir y ningún evento online/offline; el intento 2 pasó. Probable: el modo avión todavía no
      quedó puesto cuando abre la primera app. Una prueba inestable se arregla, no se reintenta. (9a, 11 nov)
      **Hecho (9b-1, 12 nov):** `humo-android.sh` ya no espera 3 s: antes de abrir cada app pone el modo avión y espera a que el sistema diga
      que no hay red (`cmd connectivity airplane-mode` = enabled y `dumpsys connectivity` «Active default network: none», hasta 60 s; si no,
      falla diciéndolo) y comprueba que lo PRIMERO que la cáscara le dice a la WebView es «red para la WebView: no». Si una app no está, dice
      por qué (registro de fallos, lo que dijo el sistema, la memoria). Emulador con 4 GB, 3 núcleos y sin Vulkan. Cáscaras **43152344555 en
      verde** en `claude/vibrant-franklin-krutwa` (3613f94): las cuatro apps «modo avión: enabled · Active default network: none (1–4 s)» y
      «red para la WebView: no»; la 43149361486 (antes de subir la memoria) había visto a la del Repartidor cerrarse sola a los 10 s.
- [x] **→ 9b** · **La regresión entera en verde (`orden9a`):** la corrida completa del 12 nov (`node pruebas/correr.mjs --todas`, una a la vez) dio
      **169/198 en verde (6 397 ✓)**; volviendo a correr solo las rojas pasaron 2 más (em4e, renta4f: dependen del orden). Quedan **27 rojas**, por
      tres causas: (1) pruebas de las fases 1–2 que nunca volvieron a correr y cuya pantalla cambió (admin1i, cat1m, rec1j, lic, rec, rec2,
      menu2a-f, free2b, cit3b); (2) datos acumulados de la base local o cuentas compartidas entre pruebas (adm2i, plan4f, adm4ne, adm4y, wal8g,
      sop7b, adm7i, compa7d, fich8i, evt6i, disp2r) y la hora del día (adm6j); (3) dependen del orden (pasaron solas en esta sesión: cit3e, ayu4g,
      noc4b, tra4y, vis4ie) y msg2p (ya era de 9b). 9b: cada prueba con sus propios datos (como pednull, ayuda2i, rsvp9a), una base nueva por
      corrida en el CI con la semilla 0049, y la regresión en la tubería. Salida de cada una en PROGRESS «Fase 9 · 9a». (9a, 12 nov)
      **9b-1 (12 nov), sigue abierta:** en bases nuevas, B3 **199/199 (7 120 ✓)**; A 196, B1 198, B2 197, C 198 y D 198 de 199; F parada en
      171/199 por costo. Cada roja arreglada en su raíz y comprobada sola en verde (tabla en PROGRESS «Fase 9 · 9b-1»). Falta lo que pide esta
      línea para cerrarla: dos corridas enteras seguidas en verde y una `--barajar` → la corrida de confirmación va al CI de 9b-2.
      **21 nov:** en la confirmación 44856657972 (21 nov; registros leídos por Haiku, decidido por Fable) las 213 pruebas pasaron las dos vueltas seguidas y la barajada (4 partes cada una), pero con
      4 inestables (push8c, rev9u, cre9h, dlv2f4): por la decisión AG esa corrida es roja. Se cierra con una confirmación de 3 inestables o menos.
      **✓ 22 nov:** confirmación completa 45033884173 (22 nov, 8 partes: dos veces seguidas y barajada, 16 trabajos en verde; 1 inestable, `compa7g`, dentro del tope de 3).

## Fase 9 · 9b-1 (la regresión entera en una base nueva; 12 nov)
- [x] **→ 9t** · **El tope de «Ayuda con …» (5 por persona en 24 h, `lib/ayuda.ts` y `lib/ayuda-cita.ts`) no tiene su prueba:** la regresión
      ahora corre un día hacia atrás la hora de las ayudas de esa persona antes de abrir otra (`sinTopeDeAyuda`), así que nada comprueba que la
      sexta del día se rechace con «Abriste muchas solicitudes hoy». Además es un número fijo en el código (no sale de Configuración). (9b-1, 12 nov) — _9b-3 (13 nov): la prueba del sexto pedido del día y el número en Configuración, con lo diferido del vecino (9m)._ — _9m (14 nov): pasa a 9t (lo del vecino que queda antes de encender): no cupo en 9m: la prueba del sexto pedido del día y el número en Configuración._ — _9t (19 nov): hecho. El número sale de Configuración › Soporte (`ayuda_tope_dia`, 0182, 1–50, de fábrica 5) y se lee con `cfgSql` en la misma consulta que cuenta (lib/ayuda.ts y lib/ayuda-cita.ts; un reporte de seguridad nunca se frena). Prueba de punta a punta `ayu9t` (persona nueva: con el tope en 2 la tercera se rechaza con «Abriste muchas solicitudes hoy», la de ayer no cuenta, con 3 pasa), guardián `topeAyudaDeConfig` y su al revés `alreves9t3` (8/8)._
- [x] **→ 9b** · **La regresión de punta a punta tarda ~1 h 40 min una a la vez** (y más con las que piden a otra con `requiere`): para el CI
      (9b-2) va por grupos en paralelo, cada grupo con su base nueva. (9b-1, 12 nov)
      **Hecho:** el CI la corre en 4 partes en paralelo; en la confirmación 44856657972 (21 nov; registros leídos por Haiku, decidido por Fable) cada parte de «dos veces seguidas» tardó 47–66 min y
      la barajada 26–38 min.
- [x] **Pruebas con el negocio abierto «00:00–23:59»** (push8c, app8e, pagos2d, pedidos2c, avisos2j, menu2b, compa7h, compa7f,
      free2b, rep2l): el último pedido es 15 min antes de cerrar, así que de 11:44 PM a medianoche (hora de Hazleton) «Enviar pedido» se apaga y
      fallarían. dlvsrv tenía lo mismo con 06:00–05:00 (falló a las 4:45 AM en la corrida del 12 nov) y ya abre 3 h antes de la hora de la
      corrida, como nov2g y dlv2f4. Falta pasar las otras a esa forma (un ayudante en `pruebas/lib`). (9b-1, 12 nov) — _9b-3 (13 nov): no se pasaron a la forma de dlvsrv; el CI corre a las 8:17 y 20:43 UTC (3:17 AM y 3:43 PM de Hazleton), lejos de las 11:44 PM. Con Sistema (9j)_ — **✓ 9j (14 nov):** ya lo cerró la quinta confirmación
      de 9b-3: `lib/pedir.ts` cuenta el último pedido de un negocio de 24 h sin la medianoche y las pruebas escriben 00:00–00:00; ninguna prueba de `pruebas/e2e`
      tiene «00:00–23:59» y el guardián `veinticuatroHoras` lo vigila (alreves9b3).
- [x] **→ 9n** · **Negocios sin negocio:** quien entra a la app To'Latino Negocios sin tener un negocio va de `/panel` a `/publica`, que está
      fuera del alcance de esa app (`apps/mobile/apps.json`: solo `/panel` y lo común). Comprobar en la cáscara qué ve (¿se abre fuera?) y que
      llegue a Mi cuenta › Ajustes › Borrar mi cuenta, como ya llega el Repartidor sin equipo (9b-1). Hoy `borrarCuentaEnCadaApp` solo mira el
      panel con negocio. (9b-1, 12 nov) — _9b-3 (13 nov): con lo diferido del negocio (9n)._ — **✓ 9n-2 (14 nov):** /panel sin negocio en la app Negocios muestra SinNegocio (publicar, entrar a un equipo, Mi cuenta › Ajustes › Borrar mi cuenta). Guardián negociosSinNegocio; pan9n2 §8. Falta probarlo en la cáscara nativa real (CI 9b).
- [x] **→ 9b** · **(9b-2) Pruebas que no aguantan repetirse en la misma base:** corriendo `--todas` 2 y 3 veces seguidas sobre una base (12 nov,
      corridas B4 197/199 y B5 194/199 en `tl9b1acc5`), salieron en rojo por lo que dejaba la corrida anterior: menu2a-f («Res guisada» quedaba
      agotada), adm2i (contaba las cortesías de evt6*), tra4y y adm4y (cada corrida gastaba dos días de salidas y a la tercera no quedaban en la
      semana generada), y además pq4e (pedía la SEGUNDA franja libre: a media tarde no hay) y ayu7a (contaba la navegación de escritorio antes
      de que Mi cuenta pasara de 390 a su ancho; la navegación sí está, la app está bien). Las seis están arregladas y pasan solas en esa base
      después de tres corridas (5/5), pero **no se repitió otra corrida entera** sobre la misma base con los arreglos. beta8f salió en rojo
      una vez en B5 («Recibimos tu reporte · TK-…» no apareció tras «Enviar»; sola, en la misma base, pasa): causa sin encontrar. Para 9b-2:
      una base nueva por corrida en el CI, y una corrida repetida a propósito para cazar lo que no se limpia. (9b-1, 12 nov)
      **Hecho:** en la confirmación 44856657972 (21 nov; registros leídos por Haiku, decidido por Fable) menu2a-f, adm2i, tra4y, adm4y, pq4e, ayu7a y beta8f pasaron las dos vueltas sobre la misma
      base (0 ✗).
- [x] **→ 9b** · **(9b-2) La corrida de confirmación de 9b-1 en el CI:** `--todas` dos veces seguidas en verde sobre una base nueva y una
      `--barajar` (con su semilla). En la máquina quedó: 199/199 una vez (B3) y 198/199 en C y D, con las rojas arregladas y comprobadas solas
      (noc4c, noc4d, compa7h 3/3 al final); no se hizo ninguna corrida `--barajar` entera. Por costo no se siguió repitiendo aquí. Las
      pruebas atadas a la hora salieron una por cada franja del día en que se corrió (4:45 AM dlvsrv, 6 AM evt6g, media tarde pq4e, 6 PM
      noc4c, 7 AM de Tokio compa7h): el CI debería correr a dos horas distintas del día. (9b-1, 12 nov)
      **9b-2 (13 nov):** el CI ya corre la regresión entera en verde una vez sobre base nueva (43392515329, 160/160) y está programado a dos
      horas del día. La **confirmación** (`confirmar=si`, corrida 43406644136) salió **roja en sus dos carriles**: «dos veces seguidas» con 1 roja en la
      segunda vuelta (compa7e: «Hazleton en pausa: /panel/sabor-dominicano/hoy idéntica a la de antes», datos que dejó la primera vuelta) y «barajada»
      con ~15 rojas por orden (pruebas que dan por hecho lo que dejó otra: código de entrada pedido hace <30 s, umbral de Configuración, filas de
      anoche). Es de las pruebas, no de la app, pero no se da por cerrado: queda para 9b-3 (independizar esas pruebas del orden y de lo que dejó la
      vuelta anterior) con su guardián.
      **✓ 22 nov:** confirmación completa 45033884173 (22 nov, 8 partes: dos veces seguidas y barajada, 16 trabajos en verde; 1 inestable, `compa7g`, dentro del tope de 3). El CI ya corre programado a dos horas del día.

## Fase 9 · 9b-2 (la tubería en el CI; 13 nov)
- [x] **→ 9c** · **axe `color-contrast` (serio) en las seis pantallas clave** (inicio 13 nodos, ficha 24, mi cuenta 23, panel hoy 8, admin hoy 13; en buscar solo en tres dispositivos):
      textos chicos (9,5–10 px, en mayúsculas y con espacio entre letras) en gris sobre fondo claro que no llegan a 4,5:1. Es del sistema de diseño
      (tokens), no de una pantalla. Entra en `pruebas/visual/axe-conocidas.json` con destino 9c; cuando 9c lo arregle se borra de esa lista y el CI
      lo vigila. (9b-2, 13 nov) — **✓ (15 nov):** la confirmación completa del CI 43759335047 (3f99c21: todas las fases, al revés, 9 dispositivos con axe y velocidad, seguridad, build) salió en verde; está en main y en pruebas.
- [x] **→ 9c** · **axe `scrollable-region-focusable` (serio) en inicio y ficha:** la fila de categorías/pestañas con `overflow-x-auto` (`div[role="tablist"]`
      en la ficha) no se alcanza con el teclado. Mismo trato que el anterior. (9b-2, 13 nov) — **✓ 9c (15 nov):** ya no sale en ningún dispositivo (CI 43749374007: axe en los 9 con `axe-conocidas.json` vacío): las pestañas tienen foco (`__key`) y ahora flechas; la fila de PanelBloques es `role="tablist"`.
- [x] **→ 9c** · **presupuesto-velocidad:mi-cuenta y presupuesto-velocidad:admin-hoy (escritorio 1280):** el CLS medido en el CI es 0,261 (mi cuenta) y 0,889
      (admin hoy), contra 0,1 que es lo bueno; el presupuesto de esas dos pantallas es lo medido con margen (0,4 y 1,2) para que el CI no mienta. 9b-3
      busca qué se mueve (contenido que llega después y empuja) y baja el presupuesto a 0,1 en `pruebas/velocidad/presupuesto.json`. El LCP (80–350 ms)
      y el TBT (0) son de laboratorio sin red ni CPU limitadas y con las fotos de fuera cortadas: lo de campo (RUM) llega con 9g. (9b-2, 13 nov) — _9b-3 (13 nov): no se buscó qué se mueve en 9b-3 (la escala de la base primero); va con el sistema de diseño en 9c, que toca esas pantallas._ — **9c-8 (15 nov):** la causa: las pantallas pintaban primero el teléfono (useState(390) / useState(false) + matchMedia) y saltaban al escritorio. Con el ancho que estima el servidor (`lib/ancho.ts`, `<AnchoInicial>`), Mi cuenta bajó de 0,261 a 0,022 y el panel de 0,046 a 0,002 (CI 43749374007); el Inicio del Super Admin seguía en 0,909 por `SeccionesMovil` (otro hook igual, corregido con otros cinco en 1d06358). Presupuesto de las seis pantallas: 0,1. Se cierra con la próxima corrida en verde. — **✓ (15 nov):** la confirmación completa del CI 43759335047 (3f99c21: todas las fases, al revés, 9 dispositivos con axe y velocidad, seguridad, build) salió en verde; está en main y en pruebas.
- [x] **→ 9t** · **Semgrep `tolatino-sql-con-texto-interpolado` solo ve nombres de afuera** (`texto`, `q`, `body.x`, `searchParams.get(...)`…): el código tiene
      282 consultas con `${...}` dentro del SQL, ~210 con fragmentos fijos por convención (`PCT`, `ISO(…)`, `scope(…)`, `cfgSql(…)`) y 73 armadas con
      variables locales (`where`, `orden`, `col`, `fm`, `w.join(" and ")`…). Revisadas por encima, todas salen de constantes o de listas fijas del
      código, pero no hay una prueba de flujo de datos: en 9b-3, auditar las 73 una por una (modo taint de Semgrep desde los parámetros de las
      acciones: 50 hallazgos de partida) y pasar la regla a taint con `nosemgrep` y su porqué en cada una que lo merezca. (9b-2, 13 nov) — _9b-3 (13 nov): no se auditó en 9b-3; va con la revisión de seguridad de la producción (9o)._ — _9o (14 nov): no se auditó en 9o (el bloque fue la infraestructura); va con la revisión de seguridad antes de encender producción (9t)._ — _9t (19 nov): auditado y la regla pasa a flujo de datos. **Ninguna inyección real**: de las 5 721 `.query(…)` de apps/web, 802 llevan `${…}` en el texto; el modo taint (fuente = todo parámetro de función + cookies()/headers()/req.json()/formData; sumidero = el texto de `.query`; limpiadores = Number/Math/aritmética/comparaciones, el `.length` del arreglo de parámetros armado ahí, `centroSQL`/`radioSQL`/`CTE`/`ident`) dio 72 en 46 archivos, cada una seguida a mano hasta su origen: constantes, mapas fijos, columnas fijas de un ayudante privado (`set`/`add`/`put`/`leer(where)` con todas sus llamadas literales), filtros ya pasados por `leerFiltros*`, el uuid de DE_MIEMBRO (regex sin comillas posibles) y los fragmentos de `data_map` (solo la semilla). Las 72 llevan `// nosemgrep: … — <porqué>`; además se repasaron a mano las 337 plantillas de apps con algo que no es constante (lo que taint no ve: valores de la base, código de módulo). **Lo que sí estaba roto era la regla:** (1) por nombres; (2) **no veía ninguna `await x.query<Tipo>(…)`** (Semgrep la lee distinto: 2 544 de las 5 721 consultas, el 44 %, fuera de la regla vieja); (3) Semgrep no podía leer pedazos de 4 archivos (`import("…").T[]` y `/<!--/`, entre ellos la acción decidirCambio) y el CI no lo contaba. Arreglado: sumidero con las dos formas, `Array<import("…").T>` y `/<!-{2}/`, el CI corre `semgrep --test semgrep/` (prueba `semgrep/tolatino.ts`: 13 casos que tiene que cazar —incluidos `await c.query<T>`, FormData, req.json(), cookies(), `.map`, el `.length` de un objeto de afuera— y 7 que no) y falla si Semgrep no pudo leer algo. Endurecido: `buscar.ts` limit/offset siempre enteros acotados. Guardián `semgrepSqlPorFlujo` (alreves9t4 14/14)._
- [ ] **→ 9c** · **Las pruebas de punta a punta por dispositivo son `disp9b` (recorrido de 4 personas, ancho real, sin desborde, sin errores) en los 9
      dispositivos; el resto de la regresión corre con el dispositivo por defecto (teléfono 390 y escritorio 1360).** `correr.mjs --dispositivo <id>`
      ya cambia cualquier prueba (`pruebas/lib/dispositivo-precarga.cjs`), pero correr las 199 en cada uno de los 9 (≈ 15 h de máquina) no se hizo: se
      vuelve a decidir con la lista de pruebas que de verdad dependen del ancho (las de «teléfono» y «escritorio» a la vez). (9b-2, 13 nov) — _9b-3 (13 nov): se decide en 9c con la lista de pruebas que dependen del ancho._ — **9c-6 (15 nov), decidido:** las que abren teléfono y escritorio son 141 de ~200 (casi todas), así que no se elige: el trabajo **`anchos`** del CI corre **toda** la punta a punta de noche (programado, y a mano con `anchos=si`) en los tres anchos extremos — iPhone SE (375), iPad (820) y escritorio 1024 —; los de en medio los cubren la regresión de siempre (390 y 1360) y `disp9b` + capturas + axe en los 9. Cuenta en «tuberia» y `tuberiaNoSeSalta` lo vigila. Se cierra (con las ~25 líneas «en los 9 dispositivos» de las fases 4 a 8) cuando la primera corrida de `anchos` salga en verde.
- [ ] **→ 9c** · **Cuando el fundador cierre su diseño, las 54 capturas aprobadas se vuelven a aprobar** (corrida a mano `aprobar=si`, se mira cada una y
      entran por commit); y las pantallas nuevas entran en `pruebas/visual/pantallas.json` con su presupuesto de velocidad y sus capturas. El CI frena
      un cambio visual sin aprobar, así que el primer cambio de diseño lo va a frenar a propósito. (9b-2, 13 nov)
- [ ] **→ 9r** · **XCUITest de iOS más hondo en el job macOS (L1171, L1360) y `EXPLAIN` de las consultas calientes contra la base de carga:** no son de 9b-2
      (CI web); quedan para 9b-3 junto con la escala. (9b-2, 13 nov) — _9b-3 (13 nov): los `EXPLAIN` de las consultas calientes contra la base de carga ya están (`scripts/carga`, flujo «Carga 1M»: el plan de la más lenta de cada medida que pasa del presupuesto); el XCUITest, con las tiendas de verdad (9r)._

## Fase 9 · 9b-3 (la escala 1M y los topes compartidos; 13 nov)
- [x] **→ 9t** · **El barrido de la Comunidad con 1 M de vecinos** (`com_cifras_resumir`: rangos por ciudad, activos por rango en 7/30/90 días y candidatos de
      Recomendados, cada 10 min) tardó 8,6 s y 10,8 s en una sola vuelta (cargas 43457199398 / 43460154153; tope propio 10 s; antes 19 s solo los activos).
      No bloquea a nadie (corre aparte y la pantalla lee el resultado), pero con más ciudades crece: hacerlo por partes (solo lo que cambió desde la vuelta
      anterior) con lo diferido del vecino. (9b-3, 13 nov) — _9m (14 nov): pasa a 9t (lo del vecino que queda antes de encender): no cupo en 9m: el barrido por partes._ — _19 nov (9t): por partes: 0190 (activos de una pasada en vez de tres), 0191 (tres partes medibles) y 0192 (rangos y Recomendados cada 10 min; activos cada hora con tope propio de 15 s). Carga 44577890861: rangos 0,7 s, activos 7,5 s, Recomendados 0,5 s (en un runner ~1,5× más lento que el de 44571463348). Se cierra con la carga siguiente dentro de los dos topes._ — **✓ 19 nov:** carga 44581283913: la vuelta de 10 min (rangos + Recomendados) **2,1 s** de 10; los activos (cada hora) **9,7 s** de 15 — en el runner lento (imagen 20261111.196.1: generar la carga misma tarda 1,4–1,7× más que en la 20261111.82.6 de 44571463348).
- [ ] **→ 9t** · **Lo de una sola vuelta varía en el runner de GitHub** (la base y la carga en la misma máquina de 4 núcleos, disco compartido): entre dos corridas
      iguales, la subida de 500 escaneos 1,35 → 2,2 s, el barrido 8,6 → 10,8 s, el ritmo de posiciones 2 860 → 673 ms. Antes de encender producción, correr
      `scripts/carga` contra una base del tamaño de la de producción (la misma máquina que se contrate) y dejar ahí los presupuestos de las líneas movidas
      a 9t. (9b-3, 13 nov)

## Fase 9 · 9c — accesibilidad del sistema de diseño (14 nov) — _19 nov (9t): con la imagen nueva del runner (20261111.196.1) todo sale ~1,5× más lento que con la 20261111.82.6 (generar los datos de la carga: vecinos 0,9 → 1,5 s; Tabla del Barrio 14,8 → 21 s); «contenido» (Super Admin › Contenido, p95 ~100 ms de 80) y «categoría» (p95 ~66 ms de 50) quedan por encima en las tres cargas 44575391134 / 44577890861 / 44581283913 y por debajo en 44571463348 (64 / 39 ms), sin cambios en su código. Se vuelve a medir en la máquina de producción antes de encender._
- [x] **→ 9t** · **Contraste de texto AA (4,5 : 1):** los grises de texto del sistema (`--tl-text-muted` = tinta al 50 %, `--tl-text-faint` al 42 % y los
      `rgba(11,14,18,.42–.5)` en línea de muchos componentes) dan 2,9–3,7 : 1 sobre blanco y papel: no llegan a AA para texto pequeño. Subirlos a
      ≥ 60 % cambia pixeles en las capturas aprobadas de los 9 dispositivos, así que **no se hizo en 9c** (regla: lo visual no cambia sin OK).
      Se hace en un bloque con captura nueva aprobada en `docs/REVISION.md` (subir `muted` a .62 y `faint` a .55, `pruebas/visual/` por `aprobar`). (9c, 14 nov) — _9m (14 nov): pasa a 9t (lo del vecino que queda antes de encender): no cupo en 9m (sistema de diseño entero; pide el OK del diseño)._ — **9c-2 (15 nov):** hecho en el código (ink al 60 % en el sistema portado, las pantallas y los tokens; guardián `contrasteTexto`); queda que axe lo confirme en las seis pantallas, aprobar las capturas nuevas y sacar `color-contrast` de `axe-conocidas.json`. — **✓ 19 nov:** lo que quedaba ya está: `pruebas/visual/axe-conocidas.json` sin excepciones (color-contrast fuera) y axe «sin violaciones serias ni críticas» en las seis pantallas de los 9 dispositivos, con las capturas aprobadas (confirmación 44573806469: los 9 carriles «dispositivo» en verde).
- [x] **→ 9t** · **Objetivos táctiles de 44 px:** a11y9c informa cuántos controles del sistema miden menos de 44 px (íconos de 30–36 px, chips, filas
      compactas). Agrandarlos cambia el diseño aprobado: o se agranda el área de toque sin tocar lo que se ve (relleno invisible con `::after`) o se aprueba
      el cambio. Va con el contraste, en el mismo bloque y la misma aprobación visual. (9c, 14 nov) — _9m (14 nov): pasa a 9t (lo del vecino que queda antes de encender): no cupo en 9m._ — **✓ 9t (19 nov), decisión del fundador «agrandar de verdad»:** la CAJA de cada control mide ≥ 44 × 44 (nada de áreas invisibles: los dos intentos con `::after` y con el área «decidida al tocar» se revirtieron). Sistema (`scripts/portar-sistema.mjs`, tabla `TACTIL`): Button md/sm 44 de alto, IconButton ≥ 44, Chip con clic ≥ 44 × 44, pestañas (Tabs) 44, «Ver todo» de SectionHeader 44, campana/avatar/idioma/logo y buscador del encabezado 44 (el nombre «To’Latino» se ajusta y a 320 sin sesión o con letra grande queda solo el logo), el + del plato (AddPill: cuadrito igual en una caja de 44; abierto «− n +» de 44), QtyStepper 44, «Editar» del pedido 44, Comunidad (votar 44 × 44 con el número en medio, guardar/compartir/comentar/⋯ 44; la fila se envuelve), Super Admin en el teléfono (botones 44, la ciudad en su fila), filas de Completa tu cuenta y AdminRow 44; los NOMBRES que son botón (plato, negocio, autor) crecen a 44 con relleno y margen negativo dentro de su fila (el menú no se mueve; antes 18 px). Pantallas: Buscar (Volver, Borrar, voz, Relevancia, «Ver los N»), la ficha («3 FOTOS», Pickup/Delivery, «Ver el menú», «Más horarios» y los enlaces de acción de las reservas), Comunidad (Mensajes, rango, Filtros), Eventos (filtros), las X de cerrar de 36 → 44. a11y9c lo EXIGE (`pruebas/lib/tactil.cjs`: chicos, pisan, desbordan + botonesQueNoCaben, sin scroll de lado) en Inicio, Negocios, Buscar, dos fichas, Comunidad, Eventos, Mi cuenta a 390 y a 320 con letra grande, el Super Admin a 390 y 320, «Tu pedido», y el mínimo AA de 24 px en la ficha; permitidos solo «enlace dentro de un texto» y «oculto». Guardián `objetivosTactiles`, alreves9ttactil 17/17. **Queda (escritorio, con ratón; no se exige 44):** el encabezado de escritorio (logo 30, texto del buscador 19, ciudad 33), «Reportar» de las reseñas (17), el filtro de estrellas (24), pestañas de reseñas (25), menú lateral de Mi cuenta/Comunidad/Super Admin (34–38) y el texto de una publicación como botón (23) — y las pantallas fuera de las clave (panel del negocio, flujos de reserva/cita) no se midieron una por una: lo del sistema ya les llega.
- [x] **→ 9t** · **Objetivos de 24 px en el escritorio (WCAG 2.2 AA 2.5.8) y 44 en el resto de pantallas:** a 1440 quedan controles de menos de 24 px: el texto del buscador del encabezado de escritorio (19; su relleno lo usa AppShell para ubicar el desplegable), «Reportar» de las reseñas (17), «Escribir reseña» (22), «Ver 6» de la columna de reserva (20) y el texto de una publicación de Comunidad como botón (23); y los menús laterales (34–38) a menos de 44. El panel del negocio y los flujos de reserva/cita/pago no están en las pantallas clave de a11y9c. Medir con `pruebas/lib/tactil.cjs` (chicos con mínimo 24 en el escritorio) y agrandar igual. (9t, 19 nov) — **✓ 20 nov:** a 1440 ya no queda ninguno de menos de 24 en las pantallas clave ni en el Super Admin, y a11y9c lo EXIGE (antes era informe): el texto del buscador del escritorio toma 24 de alto (TACTIL, `T24`; el relleno de 12 queda para AppShell); «Útil», «Editar» y «Reportar» de las reseñas a 44 (ReviewCard por TACTIL); los 82 controles con forma de enlace de la app (`<button>` y `role="link"/"button"` con `text-action`/subrayado: «Ver 6», «Escribir reseña», «Más fechas», «Cambiar», «Mis boletos y RSVP»…) llevan su caja de 44 (`min-h-11`; los que van dentro de una oración quedan exentos, como pide WCAG); guardián **botonTextoConAlto** (alreves9tbotones) y objetivosTactiles amplía (24/24). Queda fuera: los menús laterales del panel del negocio a 34–38 (escritorio con ratón: pasan los 24 de AA).
- [x] **→ 9t** · **Nombres en inglés de los íconos sin texto del sistema (9c-2):** los controles que solo tienen un ícono (votar en Comunidad, «Foto» de una reseña,
      «Ver el equipo», ficha del dominó, cerrar/atrás/enviar de El Compa y del onboarding, los de la barra del Super Admin…) tienen nombre con un prop
      (`upLabel`, `closeLabel`, `backLabel`, `searchLabel`…) cuyo valor por defecto es ES, o ES/EN si el componente recibe `lang`. Falta que cada pantalla que los
      usa pase el EN: hoy lo pasan el menú, el QtyStepper y el encabezado (`SiteHeader`). Lo demás sale en español a un lector de pantalla en inglés. (9c, 14 nov) — _9m (14 nov): pasa a 9t (lo del vecino que queda antes de encender): no cupo en 9m._ — **9c-5 (15 nov), en parte:** los componentes no tenían el parámetro `lang` (el EN nunca salía aunque se pasara): el script de portar lo agrega donde hay nombres; ya lo pasan la barra del Super Admin, Entrar y Publica (OnbTopBar), Hoy (StoryCard), El Compa (CompaFrame), «También recomendado» y las tarjetas de reseña. Los votos de `PostCard` ya llevaban `labels` ES/EN (Comunidad, Novedades; ahora también el Hilo del Super Admin); los de comentarios y respuestas reciben `lang` (`actions.lang` y `ReplyThread` → `ReplyBody`, por el script de portar). Cerrado.
- [x] **→ 9m** · **Hoja «Entra para pedir» (AuthSheet):** ya anuncia errores (`error` → `role="alert"`, campos con nombre y `aria-invalid`), pero ninguna pantalla la
      usa todavía (el pedido sin cuenta usa la pantalla Entra, que ya es accesible); al conectarla con su texto ES/EN, pasar `error` y las etiquetas. (9c, 14 nov) — **✓ 9m (14 nov):** Conectada: `HojaEntrar` pasa `error` y las etiquetas ES/EN; Escape la cierra. Prueba: `vec9m` (en inglés, código malo → el error con role=alert).
- [x] **→ 9t** · **Hojas (diálogos) sin trampa de foco ni Escape:** los fondos de las hojas son `role=presentation` y el teclado las cierra con su botón «Cerrar», pero
      una hoja abierta no atrapa el foco ni se cierra con Escape, ni devuelve el foco a quien la abrió (WCAG 2.1.2 y 2.4.3, nivel A/AA). Es el mismo cambio en
      todas (≈ 40 hojas en `apps/web`): un componente `Hoja` con `role="dialog"`, `aria-modal`, foco inicial, Tab cíclico, Escape y retorno del foco. (9c, 14 nov) — _9m (14 nov): pasa a 9t (lo del vecino que queda antes de encender): no cupo en 9m (la hoja «Entra para pedir» ya cierra con Escape)._ — **✓ 9c-4 (15 nov):** un solo gestor `app/FocoHojas.tsx` (montado en el layout raíz) para toda hoja `role="dialog" aria-modal="true"`: foco al abrir, Tab que da la vuelta, Escape (su «Cerrar» o su fondo; las que ya lo hacían llevan `data-escape="propio"`) y el foco de vuelta a quien la abrió. 8 hojas sin nombre lo tienen y 7 capas que no eran diálogo lo son. Guardián `hojaAccesible` (alreves9c); a11y9c lo prueba en «Tu pedido».
- [x] **→ 9t** · **Tabs con flechas y lista de opciones:** las pestañas (`Tabs`, `DesktopTabs`) son botones en el orden de Tab; el patrón de WAI-ARIA pide una sola
      parada con las flechas ← → entre ellas, y lo mismo las listas de radios (día, hora). Hoy se llega a cada una con Tab y se elige con Enter o Espacio:
      cumple AA, es mejorable. (9c, 14 nov) — _9m (14 nov): pasa a 9t (lo del vecino que queda antes de encender): no cupo en 9m._ — **✓ 9c-3 (15 nov):** ← → (en círculo), Inicio y Fin entre pestañas en `Tabs` (por el script de portar), PanelBloques y las tres pestañas propias; Enter elige (activación manual). Cada pestaña sigue en el orden de Tab (a11y9c lo exige). a11y9c prueba las flechas en la ficha. Los radios de día y hora quedan como están (Tab + Enter: AA).
- [x] **→ 9t** · **Foco visible sobre fondos oscuros:** el contorno global es el morado de marca (más de 3 : 1 sobre blanco, papel y tinta); mirarlo en las pantallas
      oscuras (Puerta, Patio, el menú del Compa) con teclado físico y, si hace falta, un tono más claro con `:focus-visible` dentro de `[data-oscuro]`. (9c, 14 nov) — _9m (14 nov): pasa a 9t (lo del vecino que queda antes de encender): no cupo en 9m._ — **✓ 9c (15 nov), medido:** el contorno Brand #7B61FF da 4,6 : 1 sobre la tinta #0B0E12, 4,2 : 1 sobre `dark-2` y 3,8 : 1 sobre `dark-3` (el mínimo de WCAG 2.4.11 para el foco es 3 : 1): no hace falta otro tono.
- [x] **→ 9b** · **a11y9c no se corrió en local** (sin Docker en la sesión que la escribió): `a11y9c` entra a la regresión de la fase 9; si alguna de sus
      pantallas tiene un selector distinto, la prueba lo dice con el texto de la página. Los avisos «clics con mano sin teclado» de a11y9c son una heurística de la página
      servida: lo que falla es lo estático (`sistemaClicMudo`, `clicConTeclado`) y los roles fuera del orden de tabulación. (9c, 14 nov) — **✓ (15 nov):** la confirmación completa del CI 43759335047 (3f99c21: todas las fases, al revés, 9 dispositivos con axe y velocidad, seguridad, build) salió en verde; está en main y en pruebas.

## Fase 9 · 9d — tus datos: exportar, borrar a los 30 días, retener y fusionar (14 nov)
- [x] **→ 9b** · **datos9d y alreves9d entran a la regresión del CI:** en local (Postgres 16 + PostGIS, un S3 de mentira en vez de Garage, Chrome del sistema)
      datos9d pasó 61 ✓ dos veces seguidas, alreves9d 23/23, y usr1l, cuenta2h, adm7i, alreves7i y alreves8i siguen en verde. La corrida de verdad (con Garage y los
      9 dispositivos) es la del CI. (9d, 14 nov) — **✓ (15 nov):** la confirmación completa del CI 43759335047 (3f99c21: todas las fases, al revés, 9 dispositivos con axe y velocidad, seguridad, build) salió en verde; está en main y en pruebas.
- [x] **Aviso «Tu cuenta se borró» (`cuenta_borrada`):** la plantilla existe (crítica, SMS) pero la purga no la manda: al purgar, el teléfono queda vacío y
      un SMS a un número sin cuenta se guarda (cifrado) en `phone_messages`, que hoy no tiene retención. Mandarla antes de vaciar el teléfono y darle su retención
      a `phone_messages` van juntos con los canales. (9d, 14 nov) — **✓ 9l (14 nov):** purgarVencidas() lo manda al número de antes cuando la purga termina (una vez); phone_messages se vacía a retener_sms_dias. avi9l lo prueba.
- [x] **Retención de `phone_messages`** (el registro cifrado de los SMS a números sin cuenta): el mapa la guarda «por las reglas de los SMS» sin un plazo;
      falta su clave `retener_*` y su barrido. (9d, 14 nov) — **✓ 9l (14 nov):** `retener_sms_dias` (90) en Configuración › Retención: el teléfono y el texto se vacían (sms_outbox y phone_messages), prueba con el reloj movido en avi9l.
- [x] **9e** · **Términos de uso y Privacidad con versión en «Términos que aceptaste»:** `lib/datos/terminos.ts` suma `legal_acceptances` (la adenda del
      estado y «por {negocio}»); `/privacidad` trae «Qué pasa con cada dato al borrar tu cuenta» del mapa (`privacidadDelMapa`). Evidencia: leg9e
      («VERSIÓN N · ACEPTADO …») y datos9d 61 ✓ sigue en verde. (9d, 14 nov · 9e, 14 nov)
- [x] **«Cuenta borrada» en inglés:** el nombre que queda en una cuenta purgada es un texto en la base («Cuenta borrada»); un panel en inglés también lo
      lee así. _Hecho en 9f (14 nov) para el panel de Pedidos: `nombreVisible()` (lib/textos-cuenta.ts, cadena `USR-CUENTA.borrada` con candado) → «Deleted account»; guardián
      `cuentaBorradaBilingue`; cms9f paso 10. Los demás paneles → 9n (abajo)._ (9d, 14 nov)
- [x] **→ 9t** · **Pedir el archivo con la llave de acceso** (el plan dice «con el código de entrada otra vez (o la llave)»): hoy solo con el código por SMS, como
      Borrar mi cuenta. (9d, 14 nov) — _9m (14 nov): pasa a 9t (lo del vecino que queda antes de encender): no cupo en 9m._ — _9t (19 nov): hecho para
      **Descargar mis datos**, **Exportar los datos del negocio** (el dueño) y **Borrar mi cuenta** (el mismo mecanismo aplica limpio): «Pedir con Face ID» /
      «Borrar con Face ID» y «Mejor con un código» (el SMS sigue igual; sin llave, o donde no se ofrecen, o en un dispositivo que no puede, solo el código).
      Migración **0184** (`webauthn_challenges.purpose` + `data_export` / `account_delete`, siempre con cuenta; `passkey_log` + `confirmo` / `confirmar_fallo`
      con sus índices). `lib/llaves/llaves.ts`: `retoConfirmar` (reto de ESE propósito, de esta cuenta y este dispositivo, 120 s, verificación requerida,
      solo sus llaves vivas), `confirmarConLlave` (tope de fallos por cuenta y dirección; el reto se gasta antes de la firma; llave viva de ESTA cuenta;
      la firma la verifica `firmaDeLlave`, la MISMA de entrar —se sacó de `entrar`, un solo `verifyAuthenticationResponse`—) y `usarConfirmacionEn`
      (dentro de la transacción del pedido o del borrado: la prueba opaca de un uso y de ese propósito, contador quieto con la llave bloqueada, dispositivo
      y origen sin bloqueo, cuenta activa, teléfono verificado; «confirmo» en el libro). Super Admin › Usuarios 360° › Seguridad cuenta las
      confirmaciones de cada llave. Guardián `confirmarConLlave` (y `retoUnUso`, `llaveDeSuCuenta`, `passkeyNoSaltaBloqueo`, `clonSoloConFirma` miran la firma
      compartida); alreves9tllave 30/30, alreves8d 41/41. e2e `llave9t` (ver PROGRESS 19 nov). Ayuda: descargar-mis-datos, borrar-mi-cuenta,
      panel-exportar-los-datos, entrar-con-face-id, admin-usuarios._
- [x] **→ 9t** · **Un archivo con más de 20 000 filas en una parte** se corta en 20 000 (el LEEME dice cuántas trae cada parte); con la carga de 1M, medir el
      tiempo de armarlo para la cuenta más grande y, si hace falta, partirlo. (9d, 14 nov) — _9m (14 nov): pasa a 9t (lo del vecino que queda antes de encender): no cupo en 9m._ — **✓ 9t (19 nov):** ya no se corta: cada archivo sale entero en partes de 20 000 (`avisos-1.csv`, `-2`…; lo que cabe en una se llama igual), leído con un cursor de la base dentro de una transacción de solo lectura y comprimido parte por parte (`zipPorPartes`): en memoria, una parte cruda a la vez. Medido en local: 45 004 avisos → 3 partes en 1,9 s y 191 MB (todo el proceso). Freno: 100 partes (2 000 000 filas) por archivo; si se pasa, el LEEME dice cuántas quedaron fuera. `data_exports.sections` guarda las partes y `_ms`. Prueba `exp9t` (presupuesto 30 s), guardián `exportarSinCorte`, al revés `alreves9texp` (9/9).

## Fase 9 · 9e — legales por estado, aceptar términos y la web legal (14 nov)
- [ ] **→ 9s** · **El texto final de las 14 páginas de docs/legal/** (11 generales + 3 adendas de PA) lo revisa el abogado (Paquete 9-2): hoy son BORRADOR de
      Claude, sobrios y sacados de lo que el producto hace, con cada hueco marcado «[pendiente: …]» (nombre legal y dirección de la empresa, edad mínima de
      la cuenta y COPPA, límite de responsabilidad, ley aplicable y arbitraje, consentimiento de mensajes TCPA/10DLC, Sección 230 y difamación, respuesta
      a órdenes legales, proveedor de servidores de producción, leyes de privacidad de PA, avisos de IA, plazos DMCA, quejas ante HUD y la PHRC). Con
      TOLATINO_FASE=9, `legalRevisado` no deja abrir con un BORRADOR. (9e, 14 nov)
- [ ] **→ 9s** · **Agente designado DMCA** registrado en la Copyright Office (tiene costo): /dmca dice que está pendiente y manda a Soporte mientras tanto; no
      hay una cola propia de avisos DMCA (el equipo oculta con las herramientas de moderación de siempre). (9e, 14 nov)
- [ ] **→ 9s** · **Dónde más se anota la aceptación:** hoy en Publica tu negocio, el primer pedido de comida (Pagar) y la hoja. El registro («Al seguir aceptas
      los Términos y la Privacidad» en /entrar), la primera cita, reserva, boleto o compra del mercado todavía no anotan nada: el abogado dice cuál acto
      obliga (decisión en REVISION 9e). (9e, 14 nov)
- [x] **El pie de la web en todas las páginas** y **Super Admin › Textos y páginas › Páginas en inglés:** _hecho en 9f (14 nov): `<PieWeb>` bajo el Inicio, la ficha y Buscar detrás del
      interruptor `web.pie_todas` (apagado de fábrica: las capturas aprobadas no cambian; se enciende en Páginas con motivo, `cms:aprobar`); Páginas, Ayuda, Cadenas, Rótulos y Home
      salen en los dos idiomas (cms9f). Evidencia: cms9f 91 ✓ dos veces seguidas._ Lo que falta, abajo («Fase 9 · 9f»).
- [x] **→ 9b** · **leg9e y alreves9e entran a la regresión del CI:** en local (Postgres 16 + PostGIS, un S3 de mentira, Chrome del sistema, perfil basico)
      leg9e pasó 72 ✓ dos veces seguidas, alreves9e 18/18, datos9d 61 ✓, alreves8i y alreves9d siguen en verde. fich8i no se corrió entera en local (pide los
      simuladores de las tiendas y los documentos de Google): su paso 1 (/privacidad) se comprobó aparte con las mismas aserciones. La corrida de verdad es
      la del CI. (9e, 14 nov) — **✓ (15 nov):** la confirmación completa del CI 43759335047 (3f99c21: todas las fases, al revés, 9 dispositivos con axe y velocidad, seguridad, build) salió en verde; está en main y en pruebas.
- [ ] **→ 9t** · **El índice legal en producción:** el despliegue del sandbox indexa docs/legal/ (deploy.sh 3c-ter); el de producción (todavía no existe)
      hace lo mismo, sin la semilla 0053: allí la base es producción y nada se publica sin el abogado. (9e, 14 nov)

## Fase 9 · 9f — Textos y páginas completo: cadenas, rótulos, Home por ciudad, anuncios (14 nov)
- [x] **→ 9f** · **9f-3 · Más cadenas por el CMS:** hoy salen por el CMS el diccionario general `T` (Inicio, ficha, galería, categorías, Negocios y el menú), el texto del Inicio
      (`lib/textos-home.ts`), las líneas fijas y el nombre de la cuenta borrada: 214 cadenas. Quedan ~16 000 `E2("…","…")` escritos a mano en `apps/web` (el trinquete
      `cadenaConLlave` los cuenta: tope 16129, solo aviso hasta TOLATINO_FASE=9; cada pantalla migrada se anota en su lista `MIGRADAS` y ahí no puede quedar ninguno) y los
      componentes de cliente `Buscar.tsx` y `Hoy.tsx` leen `T` directo. Migrarlas pantalla por pantalla (cada una con su captura). (9f, 14 nov) — **✓ 9f-3 (18 nov):** todas las pantallas leen el CMS sin reescribir sus textos. Cada E2 local pasa por
      `dosIdiomas` (lib/dos-idiomas.ts; el codemod scripts/cms/e2-al-cms.mjs convirtió las 262 definiciones de 198 archivos, 0 sin convertir; 9 pasan el de otro) y
      cada par fijo E2("…", "…") es una cadena del catálogo `apps/web/lib/cms-cadenas-e2.json` (9 948 pares de 15 147 llamadas, llave `<PANTALLA>.e2-<huella>`, 44
      con candado) que el despliegue indexa con las demás (10 294 filas). El servidor carga solo lo editado (edicionesE2) y el layout raíz lo pasa al navegador
      (EdicionesE2): sin parpadeo ni diferencias al hidratar. Buscar.tsx y Hoy.tsx ya no leen `T` (textosT en su página). El trinquete de `cadenaConLlave` ahora
      cuenta definiciones de E2 sin `dosIdiomas`: tope 0, rompe el build; guardián nuevo `e2PorElCms`. alreves9f3 37/37, cms9f3 48 ✓, cms9f 94 ✓. Lo que no se
      edita: los E2 con `${…}` (siguen saliendo del código) y las islas estáticas sin señal (salen con el texto del código hasta el siguiente build).
- [x] **→ 9f** · **9f-4 · El resto del Super Admin en inglés:** el mecanismo está y Textos y páginas ya sale completo; faltan los demás módulos (Colas, Usuarios, Negocios,
      Transacciones, Soporte, El Compa, Contenido, Eventos y boletos, Planes, Notificaciones, Confianza, Analítica, Sistema…) y las piezas compartidas
      (`ConfirmarMotivo`/`ReasonConfirm`, `Toast`, `Shell`: su «Confirmar», «Volver», «Guardando…» y el menú siguen en español). Las líneas de 5i, 6a, 6b, 6c, 6j y 7g de arriba se cierran
      con esto. (9f, 14 nov) — _(9f-4a, 15 nov): la base está: `app/admin/idioma-admin.tsx` (el marco da el idioma de la persona; `useE()` en cada pantalla cliente); el marco (buscador, ciudades, barra del teléfono), el menú (admin_sections es/en, grupos) y la confirmación con motivo («Confirmar», «Guardando…», el texto del motivo) ya salen en inglés (adm9n3 §11). Faltan las pantallas, módulo por módulo, con `useE()`._ — **✓ (9f-4b…m, 15 nov):** todas las pantallas del Super Admin salen en el idioma de la persona del equipo (`useE()`; en las de servidor, `idioma()`): Colas, Negocios y su 360°, Usuarios y su 360°, Transacciones, Disputas, Liquidaciones, Soporte, El Compa, Contenido, Hoy, cuenta oficial, Auto-moderación, Confianza, Eventos y boletos, Planes, Catálogo, Gamification, Notificaciones, Analítica, Sistema (Configuración, Apps, Integraciones, Equipo). Sigue en español lo que el SERVIDOR arma solo en español (mensajes de las acciones `r.mensaje`, títulos de casos de lib/admin-colas, nombres de rol, de categoría y de filtros, canales push de lib/push/admin): va con 9f-3 (cadenas por el CMS).
- [x] **→ 9f** · **9f-5 · La ayuda: inglés ampliado y editor:** ~25 artículos de `docs/ayuda/` tienen un inglés de menos de una quinta parte del español (L969) y el Super Admin solo
      pausa (L975): falta ampliar el inglés y el editor que guarda «cambio propuesto» para el siguiente commit (la tabla de cambios propuestos no se creó). (9f, 14 nov) — **✓ 9f-5 (15 nov):** las dos partes (ver las líneas 7a de arriba). De paso: «calendario-y-deposito-fiestas» recupera las opciones de cobro que faltaban en español, «booking-taller-hogar» decía que el depósito se cobra al enviar (se retiene; el guardián depositoRetenido ahora lo caza aunque la frase esté partida en dos líneas) y «mis-boletos-y-el-qr» decía que Wallet «todavía no» (ya existe, 8g).
- [x] **→ 9n** · **«Cuenta borrada» en los demás paneles** (Apartados, Citas, Reservas, Rentas, Inscripciones, Fiestas, Noche…): solo el de Pedidos pasa el nombre por `nombreVisible()`;
      los otros leen `users.first_name` tal cual y en un panel en inglés dicen «Cuenta borrada». (9f, 14 nov) — **✓ 9n-2 (14 nov):** Panel envuelve a PanelBase con traducirBorradas: todos los paneles en inglés dicen «Deleted account». Guardián cuentaBorradaEnTodosLosPaneles; pan9n2 §2.
- [x] **→ 9n** · **Anuncios para negocios en el panel** (`announcements.audience = 'negocios'`): el banner sale en el Inicio de la ciudad (todos o solo vecinos); la audiencia de negocios
      (un aviso en Hoy del panel) no se construyó. (9f, 14 nov) — _(9n-2, 14 nov): el panel de Hoy ya muestra los anuncios con audience «negocios» (el CHECK se amplió; pan9n2 §6; guardián anuncioDeNegociosEnElPanel). Falta el selector «Negocios» en Super Admin › Textos (lib/cms-admin.ts crearAnuncio y TextosHome.tsx): es pantalla del Super Admin y no se tocó en 9n-2._ — _(9n-7, 15 nov): hecho. «¿A QUIÉN?» › Negocios en Super Admin › Textos › Inicio (crearAnuncio lo acepta; la lista dice «negocios (Hoy del panel)»; cms9f lo crea por la pantalla y comprueba que no sale en el Inicio)._
- [ ] **→ 9v** · **Encender el pie de la web en todas las páginas** (interruptor `web.pie_todas`, Super Admin › Textos y páginas › Páginas): nace apagado porque cambia las capturas
      aprobadas del Inicio, la ficha y Buscar. Con tu OK sobre las capturas nuevas (`pruebas/visual`, REVISION 9f) se enciende; el día de la apertura solo se encienden interruptores. (9f, 14 nov)
- [x] **→ 9h** · **Las líneas fijas de §1c que esperan su pantalla:** la landing y su teléfono (9h), la página de mantenimiento (9o) y «el equipo entra con dos pasos» (9j) ya están en
      `lib/textos-fijas.ts` con candado y comparadas con el plan palabra por palabra (`lineaFijaBloqueada`); cada pantalla las usa cuando exista (hoy solo «Exportar mis datos»). (9f, 14 nov) — **✓ 9h (14 nov):** la landing usa `FIJAS.landing` y `FIJAS.landingTel` tal cual (guardián `listaConPermiso`; cre9h las lee palabra por palabra en ES y EN). Las otras dos siguen abajo, cada una con su bloque.
- [x] **→ 9o** · **La línea fija de mantenimiento espera su pantalla** («Estamos haciendo un cambio. Volvemos en unos minutos.», `FIJAS.mantenimiento`): la página que sirve nginx con la app caída. (9h, 14 nov; de la línea de 9f) — **✓ 9o (14 nov):** `infra/comun/mantenimiento/index.html` sale del sistema de diseño con `FIJAS.mantenimiento` tal cual (ES y EN; `scripts/produccion/mantenimiento.mjs`) y nginx de producción la sirve con la app caída (502/503/504) y durante la ventana; guardián mantenimientoFijo (alreves9o).
- [x] **→ 9j** · **La línea fija «el equipo entra con dos pasos» espera su pantalla** (`FIJAS.equipoDosPasos`): el alta del segundo factor del equipo. (9h, 14 nov; de la línea de 9f) — **✓ (15 nov):** sale en `/admin/dos-pasos` (debajo de cada título) y ahora la pantalla la lee de `FIJAS` (antes era una copia).
- [x] **→ 9b** · **cms9f y alreves9f entran a la regresión del CI** (y a los 9 dispositivos): en local (Postgres 16 + PostGIS, un S3 de mentira, Chrome del sistema, perfil basico, :3110)
      cms9f pasó 91 ✓ dos veces seguidas y alreves9f 30/30; la corrida de verdad es la del CI. El paso nuevo del CI indexa las cadenas dos veces y comprueba que una línea fija y una edición
      sin autor se rechazan. (9f, 14 nov) — **✓ (15 nov):** la confirmación completa del CI 43759335047 (3f99c21: todas las fases, al revés, 9 dispositivos con axe y velocidad, seguridad, build) salió en verde; está en main y en pruebas.
- [ ] **→ 9t** · **El indexador de cadenas en producción:** el despliegue del sandbox corre `scripts/cms/indexar.mjs` (deploy.sh 3c-quater); el de producción (todavía no existe) hace
      lo mismo, sin la semilla 0054 (los anuncios de ejemplo son solo del sandbox). (9f, 14 nov)

## Fase 9 · 9g — Analítica completa, base de análisis y el reporte diario (14 nov)
- [ ] **→ 9s** · **Grabación de sesiones (rrweb, con consentimiento):** no se construyó en 9g. Graba pantallas donde hay nombres, direcciones, mensajes y datos de salud o de niños; pide
      una pantalla de consentimiento que el diseño no trae, cambiar el aviso de privacidad (hoy dice que no hay rastreo ni grabación) y la revisión del abogado. Se decide con el
      paquete legal (9s); si se hace, enmascarando todo campo y solo en la web. (9g, 14 nov)
- [x] **→ 9j** · **Web Vitals propios (RUM: LCP, INP, CLS de teléfonos reales):** no se construyó en 9g. Se mide sin personas, pero es un script en todas las pantallas de la app y su
      tablero y alertas van con Sistema › Salud (9j), donde ya viven los errores en vivo; el presupuesto de laboratorio sigue en el CI. (9g, 14 nov) — **✓ 9j-2 (15 nov):** propio y sin terceros: `app/_vitales/Vitales.tsx` (en el layout raíz) mide LCP, INP y CLS y los manda una vez por página a `/api/vitales` (2 KB, solo páginas nuestras, tope compartido por conexión y del sistema); **0167** `web_vitals_dia` suma por día, familia de ruta (nombres y números → «:x»), perfil y métrica en tres cubetas (umbrales de Google), sin personas; Sistema › Salud «VELOCIDAD EN TELÉFONOS REALES · 7 DÍAS». Flag `app.vitals`. Guardián `vitalesSinPersonas` (alreves9c); sis9j §9; ayuda admin-sistema.
- [ ] **→ 9n** · **El panel del negocio con vistas sin repetidos:** Analítica ya muestra las dos cifras (`business_views_daily.unicos`); el panel sigue con todas las vistas porque cambiarlo
      cambia las capturas aprobadas del panel (necesita el OK del fundador con las capturas nuevas). (9g, 14 nov) — _(9n-2, 14 nov): hecho detrás de feature_flags «panel.vistas_unicas» (nace APAGADO, no cambia las capturas aprobadas); el fundador lo enciende con las capturas nuevas._
- [x] **→ 9j** · **Los guardianes del build en el reporte diario:** el reporte lleva los guardianes en vivo (sobreventa, errores sin revisar, el tope de El Compa) y las tareas del barrido
      con error; lo que cazan los guardianes del build corre en el CI y no queda en la base: con Sistema › Salud (9j), cada despliegue anota su resultado y el reporte lo lee. (9g, 14 nov) — **✓ 9j (15 nov):** el reporte lleva el renglón «Último despliegue»
      (su commit, si sirvió, volvió atrás o no salió, y en qué entorno) de deploy_releases (0145): solo se despliega lo que pasó el CI (tipos, guardianes,
      pruebas), así que ese renglón es el resultado de los guardianes del build. ana9g lo comprueba en el correo del simulador.
- [x] **→ 9k** · **La conciliación con Stripe en el reporte diario y en Analítica › Dinero:** el renglón existe y dice que todavía no sale (`conciliacion: null`); lo llena la conciliación
      diaria de 9k. (9g, 14 nov) — **✓ 9k (15 nov):** el reporte dice «cuadra», «no cuadra · $diferencia» o «no corrió ayer»
      (conciliacion_del_dia de ayer); Analítica › Dinero suma el grupo «CONCILIACIÓN CON STRIPE» del período (días que cuadraron, con diferencias y
      cuántas sin dueño con su monto → Planes, no corrió o falló). Es de toda la plataforma: solo lo ve quien ve todas las ciudades. ana9g contra la base.
- [x] **→ 9o** · **Las vueltas atrás en el reporte diario:** el renglón existe (`vueltas: null`); lo llena la vuelta atrás automática de 9o. La alerta «el reporte no salió» la da el barrido:
      si el barrido entero se cae, nadie alerta; el monitoreo externo de 9o mira `system_jobs` (barrido.reporteDiario). (9g, 14 nov) — **✓ 9o (14 nov):** el renglón cuenta las de ayer (`vueltas_atras_del_dia`, 0145). Si el barrido entero se cae: Prometheus (BarridoCallado, ReporteDiarioNoCorre, por postgres_exporter) y el segundo testigo de GitHub Actions (`barrido_s` en /api/salud) avisan desde fuera.
- [x] **→ 9g** · **Corridas del CI de 9g:** `ana9g` pasó dos veces seguidas en una base local (85 ✓) con un docker de mentira; falta la regresión entera, la barajada y los 9
      dispositivos en el CI, y `pruebas/visual` del Inicio del Super Admin (Ciudad viva va al final de la pantalla). (9g, 14 nov) — **✓ (15 nov):** la confirmación completa del CI 43759335047 (3f99c21: todas las fases, al revés, 9 dispositivos con axe y velocidad, seguridad, build) salió en verde; está en main y en pruebas.

## Fase 9 · 9j — Super Admin › Sistema completo y la seguridad del equipo (14 nov)
- [x] **→ 9o** · **Respaldos reales y la restauración de prueba semanal:** Sistema › Respaldos lee `backup_runs` y `restore_drills`; en el sandbox solo hay la semilla
      (0057). pgBackRest, la sincronización de las fotos, el sobre de recuperación y la máquina desechable que restaura cada semana (y la alerta si no corre en 8 días)
      nacen con producción como código. (9j, 14 nov) — **✓ 9o (14 nov), como código:** pgBackRest (completo diario, diferencial cada 6 h, WAL continuo, cifrado) al almacén de otra región, fotos y sobres de recuperación, cada corrida en backup_runs; la restauración de prueba cada domingo en un contenedor desechable de la réplica (PITR a hace 1 h, `migrar.sh --verificar`, consultas de control, restore_drills con su RTO) y la alerta crítica si falla o no corre en 8 días (Prometheus y el barrido; guardián respaldoRestaurado). PITR de verdad con la plantilla de producción en local: `pruebas/infra/pitr-local.sh` 8/8. En máquinas: el ensayo (línea «Fase 9 · 9o»).
- [x] **→ 9o** · **Despliegues y vueltas atrás en Salud:** la fila dice que llegan con producción; `deploy_releases` es de 0145. Prometheus, node_exporter,
      postgres_exporter y Uptime Kuma (HERRAMIENTAS #4, #14) también: Salud es su tablero. (9j, 14 nov) — **✓ 9o (14 nov):** Salud lee deploy_releases (y Sistema › Despliegues, nueva) y, en producción, las máquinas de Prometheus (PROMETHEUS_URL, red privada); node_exporter y postgres_exporter en cada máquina. Uptime Kuma se cambió por blackbox_exporter de Prometheus (configurado como código; REVISION 9o).
- [x] **→ 9o** · **La página de mantenimiento la sirve nginx** durante la ventana (§1b #8) y **el aviso a los vecinos 24 h antes** (prototipo): hoy el mantenimiento
      se programa, se cancela y queda en la auditoría, pero nadie lo ve fuera del Super Admin. (9j, 14 nov) — **✓ 9o (14 nov):** nginx de producción la sirve durante la ventana (un temporizador por minuto lee maintenance_windows y deja el aviso; la API, el Super Admin y la entrada siguen) y el barrido pone un anuncio en el Inicio de cada ciudad desde `mantenimiento_aviso_h` (24 h) antes, y lo retira si se cancela (`avisarMantenimiento`, con autor y auditoría por lib/cms-admin.ts).
- [x] **→ 9o** · **Llaves que vencen fuera del llavero** (`RESPALDO_LLAVE`, certificados de origen de Cloudflare, el token de la API del proveedor): nacen en el
      servidor de producción; su fecha se anota allí y el aviso es el mismo `llave_vence`. (9j, 14 nov) — **✓ 9o (14 nov):** server_keys (0145: solo la huella y el vencimiento; una nueva retira la anterior y deja key_rotations). El despliegue anota la llave age de cada máquina, RESPALDO_LLAVE y el certificado de origen (con su fecha); `llave_vence` avisa a los Admins igual que con el llavero y Salud las lista.
- [ ] **→ 9p** · **Dar el segundo paso con la llave dentro de una sesión de SMS** (sin salir y volver a entrar): necesita HTTPS en el dominio (las llaves no corren en
      el sandbox por IP). Hoy: «Salir y entrar con mi llave». (9j, 14 nov)
- [x] **→ 9n** · **La persona del equipo cambia su app de códigos o pide códigos de recuperación nuevos por su cuenta** (con su segundo factor): hoy lo hace un Admin
      con «Restablecer sus dos pasos». (9j, 14 nov) — **✓ 9n-3 (14 nov):** `/admin/seguridad` (Mis dos pasos): códigos de recuperación nuevos y cambio de app con un código fresco de la app de siempre; las otras sesiones vuelven a pedir el segundo factor. Prueba `adm9n3` paso 9; guardián `dosPasosPropios`.
- [x] **→ 9n** · **Más interruptores por ciudad o porcentaje:** hoy solo `app.reportar` es «scopable» (sus tres lectores usan `flag_para`). Cada interruptor nuevo que
      se quiera acotar pasa sus lectores a `flagPara` y se marca en una migración (guardián `flagPorPersona`). (9j, 14 nov) — _(9n-3, 14 nov): `app.ubicacion_vivo` pasó a «scopable» (se decide por el repartidor que comparte); el procedimiento para el siguiente sigue igual. Prueba `adm9n3` paso 8._ — **✓ (15 nov):** queda como procedimiento, no como tarea: `app.reportar` y `app.ubicacion_vivo` son «scopables»; cualquier interruptor nuevo que se quiera acotar pasa sus lectores a `flagPara` y se marca en su migración (lo exige el guardián `flagPorPersona`). Ninguno más está pedido.
- [x] **→ 9f** · **Equipo y permisos, Configuración, Apps e Integraciones en inglés:** las pestañas de 9j (Flags, Salud, Respaldos, Estados, los dos pasos) ya salen
      en los dos idiomas; esas cuatro siguen en español (como el resto del Super Admin). (9j, 14 nov) — **✓ 9f-4 (15 nov):** el Super Admin entero sale en el idioma de la persona del equipo (`useE()` / `idioma()`; adm9n3 §11). Lo que arma el servidor (mensajes de las acciones, títulos de colas) sigue en español: va con 9f-3.
- [x] **→ 9k** · **`sis9j`, `ayu4m` y la regresión en el CI:** `sis9j` pasó dos veces seguidas en una base local (78 ✓); `ayu4m` (vidrio roto) no corrió aquí (necesita
      Garage) y la regresión entera de las pruebas que entran como equipo corre en el CI (decisión AD: en el hito después de 9k). (9j, 14 nov) — **✓ (15 nov):** la confirmación completa del CI 43759335047 (3f99c21: todas las fases, al revés, 9 dispositivos con axe y velocidad, seguridad, build) salió en verde; está en main y en pruebas.

## Fase 9 · 9h — Crecimiento, la landing de acceso anticipado, los QR de calle y el SEO (14 nov)
- [x] **→ 9b** · **cre9h y alreves9h entran a la regresión del CI** (y a los 9 dispositivos): en local (Postgres 16 + PostGIS de la máquina, un S3 de mentira, Chrome del sistema, sin Docker,
      en :3119) cre9h pasó 95 ✓ dos veces seguidas y alreves9h cazó 53/53; la corrida de verdad es la del CI. (9h, 14 nov) — **✓ (15 nov):** la confirmación completa del CI 43759335047 (3f99c21: todas las fases, al revés, 9 dispositivos con axe y velocidad, seguridad, build) salió en verde; está en main y en pruebas.
- [ ] **→ 9b** · **`pruebas/visual` · admin-hoy:** «Crecimiento» dejó de verse «en construcción» en el menú del Super Admin (antes atenuado y con candado; en el teléfono, la lista de secciones
      decía «Se construye en la Fase 9»). Si la captura aprobada del Inicio del admin cambia más de lo tolerado, se aprueba la nueva (REVISION 9h). No se corrió aquí. (9h, 14 nov)
- [ ] **→ 9q** · **El mensaje de texto que promete la landing** («Te avisamos por mensaje de texto cuando abra tu zona. Nada más.»): sale con Telnyx (9q); el guardián `promesaSms` la tiene
      anotada (`lib/textos-acceso.ts`). La landing sale al público en 9t, después de 9q. (9h, 14 nov)
- [x] **Avisar a la lista el día que abre la ciudad:** quien se anota queda en `city_waitlist` (source `coming_soon`, la misma «Avísame» de siempre) y en `early_access`
      (`notified_at` sin usar todavía). El asistente de apertura (9i) manda ese único mensaje y marca `notified_at`. (9h, 14 nov) — **✓ 9i (14 nov):** el paso 7 abre y el barrido avisa
      por partes (`ciudad_aviso_lote`), de 9 AM a 9 PM de la ciudad, una vez por persona y ciudad (`city_notices`); marca `city_waitlist.notified_at` + `notice_result` y
      `early_access.notified_at`. `ciu9i`: de noche no sale, de día sí, otro barrido no repite, sin cuenta no se escribe.
- [x] **El Inicio del Super Admin con la lista de espera** (§4 9h): la lista está en Crecimiento › Lista de espera y en Ciudades; no se puso en el Inicio del admin porque cambia su
      captura aprobada (`pruebas/visual/admin-hoy`). Va con el asistente de Ciudades (9i), con tu OK sobre la captura nueva. (9h, 14 nov) — **✓ 9i (14 nov):** «LISTA DE ESPERA» en las cifras del
      Inicio (por ciudad que viene) y el aviso «CIERRE DE CIUDAD POR APROBAR». La captura nueva de `admin-hoy` espera tu OK (REVISION 9i; LAUNCH «Fase 9 · 9i» → 9b).
- [ ] **→ 9k** · **Pagar la recompensa del promotor a la Wallet:** el negocio traído califica solo (`promotor_operaciones` pedidos o citas hechos) y la recompensa queda anotada
      (`business_referrals.reward_cents`, «pendiente de pago»); pasar a «pagado» con el movimiento de Wallet llega con el dinero real (9k). (9h, 14 nov)
- [x] **→ 9t** · **Destacar eventos:** `featured` lleva solo negocios (Negocios › Destacados). Fijar un evento en Eventos de la ciudad (el modelo Featured también lo pide) va con lo de
      Eventos del vecino. (9h, 14 nov) — _9m (14 nov): pasa a 9t (lo del vecino que queda antes de encender): no cupo en 9m._ — _9t (19 nov): 0183 — `featured`
      lleva eventos (placement 'eventos', solo «fijar», desde/hasta del equipo, máx. 30 días; tope `destacados_evt_por_ciudad` 4 en Configuración › Crecimiento,
      el peor momento del rango, con candado; lo cancelado/oculto/pasado no ocupa puesto ni sale). Super Admin › Crecimiento › Destacados › EVENTOS (lo de hoy,
      fijados VIVO · PROGRAMADO · NO SALE · TERMINÓ · RETIRADO, «Retirar», «Fijar un evento») y la ficha del evento («Destacar en Eventos» / DESTACADO EN
      EVENTOS), con motivo y auditoría `mkt.destacado_evt.*`. /eventos: «Destacados en {ciudad}» (SectionHeader + Cartel, la pieza de Negocios › Destacados) y
      primero en la lista de su día; no repite lo que ya sale en Patrocinados (C-003). Panel › Eventos: DESTACADO POR TO'LATINO (lista y ficha). Guardián
      `destacarEventosDelServidor`, alreves9tevt 27/27, e2e evt9t (escrita; sin Docker ni Playwright aquí no corrió: probado en local con `next dev` + copia
      de la base, ver PROGRESS)._
- [ ] **→ 9b** · **Destacar eventos (9t) en la corrida completa:** la e2e `evt9t` (Crecimiento › Destacados › EVENTOS, /eventos 390/1360, el panel del
      organizador, el tope, ocultar, retirar y la ficha del Super Admin) está escrita y no corrió (sin Docker ni Playwright en esa máquina), y `next build` no
      llegó a correr (disco lleno); tsc, guardianes, alreves9tevt y CMS sí. Correrlas en el CI dirigido y mirar las capturas `evt9t-*`. (9t, 19 nov)
      **21 nov:** `evt9t` pasó 7 de 7 (dos vueltas, barajada y anchos de iPad, iPhone SE y escritorio) y `alreves9tevt` también, en la
      confirmación 44856657972 (21 nov; registros leídos por Haiku, decidido por Fable). Quedan por mirar sus capturas (no salen en el registro).
- [ ] **→ 9n** · **Segmento «Free con N ítems» y la insignia Fundadores en la página del negocio:** las campañas segmentan por rol, ciudad, inactivos, categoría y plan; contar ítems no se
      construyó. El número de negocio fundador queda en `early_access.founder_negocio_n` y la landing lo dice; la insignia en la ficha del negocio no se pintó. (9h, 14 nov) — _(9n-7, 15 nov): el segmento «ÍTEMS EN SU CATÁLOGO» (5/10/20/50+, solo dueños; cre9h lo cuenta contra la base) está hecho. Sigue abierto: la insignia Fundadores en la ficha del negocio (sin diseño de esa pieza: va a REVISION para el fundador, regla 7)._
- [x] **Campañas por correo de verdad:** salen por la bandeja de correo (`email_outbox`, plantilla `campaign`, solo correos verificados, con el pie «para no recibir más: Mi cuenta ›
      Avisos»); en el sandbox quedan «en modo pruebas». Con SES (9q) falta la cabecera `List-Unsubscribe` de un toque. (9h, 14 nov) — **✓ 9l (14 nov):** List-Unsubscribe + List-Unsubscribe-Post (un toque, RFC 8058) en las cabeceras de SES y «Darme de baja» al pie; el POST firmado apaga «Novedades» y queda en email_unsubscribes; abrirlo (GET) no da de baja. avi9l lo prueba; el envío real con SES es de 9q.
- [ ] **→ 9t** · **Encender la landing en producción** (interruptor `growth.landing`, nace apagado) con el OK-1, revisar en vivo `robots.txt`, `/sitemap.xml` y Open Graph con el dominio, y revisar
      los precios típicos de Publica con los negocios reales que lleguen (parte 8 de «Publica tu negocio»). (9h, 14 nov)
- [ ] **→ 9u** · **Smart App Banner de iOS en la web** (L1149): cuando la app To'Latino sea pública (su id de App Store); hoy no hay app pública que anunciar. (9h, 14 nov)

## Fase 9 · 9k — dinero real listo: conciliación, pagos al banco, disputas con evidencia, 3-D Secure y la huella (14 nov)
- [x] **→ 9n** · **3-D Secure en los demás flujos:** citas (depósito), fiestas, noche, viajes, inscripciones, visitas, evento privado, estimados y rentas todavía sueltan el cobro y piden
      otra tarjeta cuando el banco pide verificar. El mecanismo está (la pasarela con `usuario`, `pideVerificar` en el servidor y `useVerificacion` + `{V.hoja}` en la pantalla; el guardián
      tresDSecure revisa los flujos que ya lo tienen): falta pasarlo en cada uno, con su prueba. (9k, 14 nov) — **✓ 9n-4 (14 nov):** citas (depósito), visitas, inscripciones, noche, fiestas, viajes, evento privado, mudanza (precio cerrado), estimado y «algo más» pasan quien paga y devuelven la hoja (bancoPide); cada pantalla vuelve a enviar con la MISMA llave. Solo requires_action abre la hoja (requires_payment_method queda en «fallo»). Guardián tresDSecureEnTodos (la clase: todo cobro en sesión con usuario y todo «accion» por la hoja). Probado en el navegador: cita, estimado y «algo más», fiesta, mesa VIP, inscripción, mercado y Pro (din9n4 A–E); visitas, viajes, evento privado y mudanza por el guardián y tsc (sin su prueba de navegador propia). Las rentas cobran al recogerlas, sin la persona en la app: ver la línea nueva → 9q.
- [x] **→ 9q** · **Rentas: 3-D Secure al recogerlas.** El depósito y la renta se cobran al recoger, sin la persona en la app (`fuera`); si el banco pide verificar, hoy se le pide cambiar la tarjeta. Con Stripe de verdad: el aviso con el enlace a la hoja (como la renovación de Pro) o verificar al apartar. (9n-4, 14 nov) — **✓ (27 nov):** si el banco pide verificar el depósito al recoger, ya no se suelta: la verificación queda a nombre del cliente (payment_actions kind 'renta' con su operación, 0228) y le llega el aviso `renta_verify` (ES/EN) con el enlace a `/pago/verificar?pi=` (una vez por intento: evento `verify_requested` con candado). La renta sigue apartada y la intención en camino sin mandarse; otro toque, otra pestaña, el barrido y el webhook leen esa verificación (nunca otro depósito ni otro aviso). Al confirmar (la hoja o `amount_capturable_updated`) la renta sigue sola con ESE intento retenido; rechazada o vencida en `verificacion_min` (Configuración › Dinero; no hay plazo propio de rentas) se suelta y falloRecoger. Panel: «Espera su banco» con los minutos y «La recogió» apagado; Mi renta: «Confirmar con mi banco»; Super Admin › Transacciones › Rentas dice el estado. Fuera de sesión con Stripe de verdad, `retener` toma el `authentication_required` con su intento y la hoja lo vuelve a confirmar con la tarjeta guardada. renta4f 8b (sandbox), guardián tresDSecureEnTodos ampliado, alreves9n4 50/50.
- [x] **→ 9q** · **Rentas: 3-D Secure en el cobro de la RENTA al recoger (no del depósito).** Tras confirmar el depósito, la renta se cobra fuera de sesión (`cobrarFuera`); con Stripe de verdad el banco puede volver a pedir autenticar ese cobro y hoy cuenta como un «no» (falloRecoger, y el depósito verificado se suelta). El simulador no lo ensaya (`cobrarFuera` no pide 3-D Secure con ···· 3184). Con la llave de prueba: ver si pasa con la exención tras la verificación del depósito; si no, el mismo camino (verificación de la renta con su aviso) o cobrar la renta con captura manual junto al depósito. (27 nov) — _hecho (28 nov, Opus):_ el mismo camino que el depósito. `cobrarFuera` devuelve el `authentication_required` con su intento (Stripe: el error con el PaymentIntent o `requires_action`; el sandbox: ···· 3184 lo pide también aquí, como Stripe en todo cobro) y, con quien paga, su verificación a nombre del cliente (payment_actions kind 'renta' con la operación, base `<llave>-cobro`); la intención sigue en camino (ya mandada) y el depósito retenido. El cliente recibe `renta_verify_cobro` (ES/EN, 0229) con el enlace a la hoja, una vez por intento; si estaba confirmando el depósito, la hoja sigue sola con el cobro (`siguiente`; el enlace viejo del depósito también lleva ahí). Confirmada (la hoja o `payment_intent.succeeded`) → cobrada con ESE intento por el mismo cierre, una vez. Rechazada o vencida → lo que pasó se mira en Stripe (cobrado a última hora = sí), el intento se cancela ANTES de decir «no», la intención se cierra una vez (`rechazarSinCobro`) y solo quien la cierra suelta el depósito y aplica falloRecoger. Otro toque, otra pestaña, el barrido y el webhook leen esa verificación (nunca otro cobro ni otro aviso). Panel: «Espera su banco» con el cobro de la renta y el depósito retenido; Mi renta: «Tu banco pide confirmar el cobro de la renta»; Super Admin › Transacciones › Rentas: «renta: espera que el cliente confirme el cobro con su banco» (y sus otros estados). renta4f 8b/8c (124 comprobaciones, dos veces en verde: confirmar en la hoja, el webhook fuera de la hoja y repetido, «No fui yo», vence con el barrido y otro toque a la vez), guardián tresDSecureEnTodos ampliado (alreves9n4 61/61, 11 casos nuevos; alreves8i al día con la firma nueva de cobrarFuera), ayuda de rentas y de pago con tarjeta. Con Stripe de verdad falta verlo con la llave de prueba (la línea de abajo y la de «La conciliación y 3-D Secure con Stripe de verdad»).
- [x] **→ 9q** · **Rentas 3-D Secure: dos detalles de la revisión de otro modelo (28 nov, Sonnet; no bloquean).** (B) `noConfirmoCobro` marca el cobro
      fallido y después suelta el depósito: si el proceso cae entre los dos pasos, la retención del depósito queda sin alerta (vence sola en ~7 días; el
      orden es el de siempre de los rechazos, no es nuevo). Hacerlo recuperable (el barrido suelta depósitos de rentas con el cobro fallido). (C) Los
      cobros fuera de sesión que no ofrecen verificar («Un día más», días de atraso, el plan del hogar) dejan abierto el intento que el banco frenó
      (inofensivo: el cliente no tiene con qué confirmarlo); soltarlo con `soltarSuelta` como hace patrocinio. _Hecho al integrar (Fable):_ al volver a
      entrar, el aviso del banco sale si el primero cayó antes de mandarlo (rentas: depósito y cobro; uno solo por intento).
      _hecho (28 nov, Opus):_ **(B)** cada depósito de una intención dice qué pasó con él (migración 0231: `closed_at` lo pone la base al cerrarla;
      `hold_claim_at`, quién lo tomó; `hold_end` released / booked / alert). Todo depósito de una intención se suelta por `cobro-fuera › soltarDepositoDe`,
      que lo toma una vez (quien llega segundo no lo suelta otra vez): `noConfirmoCobro`, `trasRecoger` y los «ya no estaba apartada». El barrido
      (`barrerCobrosFuera › depositoSinSoltar`) suelta el que nadie soltó pasados 10 min desde que se cerró la intención (o desde que lo tomó quien se
      cortó), con «deja» (la alerta suelta:<pi> si no se suelta en 30 min más), su renglón en la línea de tiempo y, si el cobro se hizo cuando ya no
      aplicaba, su offsession_unapplied (una); nunca uno que está en el libro de la renta (lo anota «booked» y sigue retenido). Cubre la misma clase en
      «la renta se cobró cuando ya no estaba apartada». **(C)** `terminarCobro` suelta con `soltarSuelta` el intento que el banco frenó al marcar la
      intención rechazada, una vez (solo quien la marcó): el plan del Hogar, «Un día más», los días tarde y la renovación sola de un patrocinio (que ya
      no lo suelta aparte: serían dos). Ninguna punta a punta usa ···· 3184 en esos caminos (renta4f la usa solo al recoger, con verificación; din9u y
      din9k en Pro; pat002, pat003, din9v y din9n4 en sesión): lo que miran no cambia. Guardián tresDSecureEnTodos ampliado (alreves9n4 73/73, 12
      nuevos); din9t4 sección 4 (64/64 en total) y, con cada defecto de antes inyectado (8), din9t4 cae donde debe. Lo que el barrido no rehace, abajo.
      _Revisión de otro modelo (28 nov, Opus):_ ninguna vía suelta un depósito que está en el libro de la renta: `soltarDepositoDe` no lo toma si está en
      `payments` (la misma sentencia lo mira), lo anota «booked» y vuelve null (pasaba con otro `terminarCobroRenta` que llegaba con la intención vieja, leía
      la renta ya fuera y seguía por `noAplica`); `cierreRecoger` lo anota «booked» en la transacción que lo pone en el libro. Probado también lo que Stripe
      no suelta (el flujo: su alerta al momento y «alert»; el barrido: sin alerta antes de los 40 min, la alerta con «deja» después, y «alert» no se
      reintenta) y lo que Stripe ya había cobrado (su alerta, nunca «released»). din9t4 79/79 dos veces; con cada defecto inyectado (13), cae donde debe;
      alreves9n4 76/76.
- [x] **→ 9q** · **Rentas: el «cambia la tarjeta» de un cobro de renta no confirmado cuando el proceso se cortó (28 nov, Opus).** Si el proceso se
      corta justo después de rechazar el cobro de la renta (`noConfirmoCobro`), el barrido suelta el depósito (0231) pero no aplica `falloRecoger`
      (card_failed, el aviso «cambia la tarjeta» y el «no pasó» en la línea de tiempo): la renta sigue apartada sin decirle nada al cliente, y el negocio
      puede volver a tocar «La recogió» (otra intención; el banco vuelve a pedir). Aplicarlo una vez desde el barrido (con su marca) o en la misma
      transacción que rechaza la intención. (28 nov)
      _hecho (28 nov, Opus):_ las dos cosas a la vez, porque ninguna sola alcanza (el aviso no puede ir dentro de una transacción: sale por `avisos`). Por
      clase: la misma pérdida pasaba en `noVerifico`, el depósito rechazado y `trasRecoger` (el «no» del banco al cobrar), y dos que llegaban con el mismo
      «no» lo aplicaban dos veces. Migración 0232: `card_ask` (owed → marked | skipped → done; la base solo deja entrar «owed» con el rechazo de una renta y
      solo lo deja avanzar, una vez) y su índice. Lo que se debe entra en la MISMA sentencia que rechaza la intención (`rechazarSinCobro` y `soltarSinMandar`
      con `tarjeta`; `terminarCobro` y `terminarVieja` «consulta_fallido» para el cobro de una renta al recogerla). `rentas › pedirTarjeta` lo aplica una
      vez: la intención tomada (for update) y luego la renta; si la renta ya no está apartada o hubo otro cobro de ella después, «skipped» sin tocarla;
      card_failed, el «no pasó» y «marked» en una transacción; los avisos (cliente y, si no tocó él, negocio) con su llave `unaVez`; «done» solo si
      quedaron. `falloRecoger` va siempre por ahí; `barrerCobrosFuera` retoma lo debido pasada la gracia (la del depósito) y avisa también al negocio
      (nadie se lo dijo); si un aviso no queda, la tarea sale fallida diciendo cuál. Lo que ven cliente y negocio en el flujo normal no cambia (mismos
      textos); ayuda de rentas (ES/EN) con el caso. din9t4 sección 5 (102/102, dos veces); con 7 defectos inyectados (sin barrido, sin «owed» al
      rechazar, sin mirar la renta, sin mirar otro cobro, falloRecoger directo, sin candado, «done» antes de los avisos) cae donde debe. Guardián
      tresDSecureEnTodos ampliado (alreves9n4 89/89, 13 casos nuevos); alreves9tdinero 161/161 (un caso al día con la firma de `soltarSinMandar`);
      renta4f 124 ✓ dos veces contra el build servido (avisos de verdad con su llave en notif_once).
- [x] **→ 9q** · **Rentas: dos detalles del «cambia la tarjeta» que no son del corte (28 nov, Opus).** (a) Si el cliente cambia la tarjeta de la renta
      mientras su banco espera confirmar (el depósito o el cobro) y después vence o lo rechaza, igual se le pide cambiarla (card_failed otra vez y el aviso,
      aunque la tarjeta de la renta ya no es la que el banco rechazó) y el negocio lee «ya le pedimos cambiarla». Ya pasaba en el flujo; desde 0232 también
      cuando lo aplica el barrido. Decidir: no pedirla si `rentals.payment_method` ya no es la de la intención, y qué lee el negocio. (b) El depósito que el
      banco rechaza cuando lo reintenta el barrido (el primero quedó «en camino»: el negocio leyó «te avisamos cuando se cobre») aplica `falloRecoger` sin
      aviso al negocio (`noVerifico` y `trasRecoger` sí lo mandan); con 0232, si el proceso se corta ahí, el barrido sí se lo manda. Pasarle su `neg`
      cuando no tocó el negocio, con su prueba (la pasarela de mentira de din9t4 no sabe rechazar una retención todavía). (28 nov)
      _hecho (29 nov, Opus):_ (a) `rentas › pedirTarjeta` compara la tarjeta de la renta (tomada for update: el cambio del cliente toma la misma fila) con la
      de la intención. Si ya es otra: ni card_failed ni «cambia la tarjeta» al cliente; el «no pasó» de la línea de tiempo dice «con la tarjeta anterior (…);
      ya la había cambiado por otra»; el negocio que tocó lee «La tarjeta anterior de X no pasó: no se cobró nada. Ya la había cambiado por otra: vuelve a
      tocar «La recogió» para cobrar con la nueva.» · «X's previous card did not go through: nothing was charged. They had already changed it: tap «Picked
      up» again to charge the new one.», y el que no tocó recibe «…; ya había cambiado la tarjeta: vuelve a tocar «La recogió» para cobrar con la nueva» ·
      «…; they had already changed the card: tap «Picked up» again to charge the new one». Se anota en la misma sentencia que «marked» (migración 0241:
      `card_ask_changed`) y el reintento del barrido y su alerta (si el del negocio nunca llega) dicen lo mismo. El cliente no ve nada nuevo que hacer: la
      renta sigue apartada con su tarjeta nueva. Si la renta ya no lo esperaba, la respuesta ya no dice «ya le pedimos cambiarla» (solo «no se cobró nada»).
      Misma clase, a la vez: `rentaCliente › tarjeta` leía card_failed antes y sin candado; si pedirTarjeta la marcaba en ese instante, el «cambió la tarjeta»
      prometido al negocio no salía. Ahora se lee con la renta tomada, en la transacción que la cambia. (b) Desde el barrido el depósito rechazado le avisa
      al negocio («el depósito que quedó en camino no quedó retenido · no se cobró nada; ya le pedimos cambiar la tarjeta» · «the deposit that was in progress
      was not held · nothing was charged; we asked them to change the card»), y el barrido de «cambia la tarjeta» tiene su motivo propio para el depósito
      rechazado (antes caía en «la tarjeta no pasó»). Lo que se le dice al negocio va ahora en dos partes (lo que pasó + lo que se hizo: «ya le pedimos
      cambiar la tarjeta» o «ya había cambiado la tarjeta…»), así `trasRecoger` también lo dice. La pasarela de mentira de din9t4 sabe dejar sin respuesta y
      rechazar una retención (`planRet`) y anota con qué tarjeta se pidió cada cosa. Guardián tresDSecureEnTodos con tres clases nuevas (alreves9n4 124/124,
      15 casos nuevos). din9t4 sección 6 y la de 0236 rehecha (171/171, dos veces), con dos transacciones (pg_stat_activity): el cliente cambia la tarjeta
      mientras se aplica el «no» (pedirTarjeta espera la fila y ve la nueva) y pedirTarjeta marca mientras el cliente la cambia (rentaCliente espera y avisa);
      con 12 defectos inyectados, din9t4 cae donde debe. Queda (inofensivo): si el cliente cambia la tarjeta en el mismo instante en que se aplica el «no» (después
      de que pedirTarjeta suelta la fila), el aviso «cambia la tarjeta» puede llegarle un momento después de cambiarla; su renta ya no muestra nada que hacer.
      _Revisión de Fable de 21392bd (29 nov, Opus):_ (1) «el negocio ya lo sabe» va en la sentencia que cuenta el intento (ver la línea del reintento, abajo).
      (2) Ya aplicado («marked») y la renta ya no lo espera: `pedirTarjeta` dice «nada» (antes «pedida»: el negocio que tocó leía «ya le pedimos cambiarla» de
      una renta que ya no estaba apartada), también cuando otro ya lo cerró. (3) El guardián falla si una migración posterior quita o apaga el disparador de
      0241 (drop del disparador o su función, disable sin enable en ella misma, también «all»/«user»), si el lado del barrido del aviso al negocio es null y
      si el cambio de tarjeta sale de la transacción que lee si no había pasado. (4) Decisión de dinero (cobrar con la tarjeta anterior después de que el
      cliente la cambió: la confirmación del banco, el reintento y `reanotar` van con la tarjeta de la intención): el servidor ya no deja cambiar la tarjeta
      mientras un cobro o depósito de la renta va en camino o espera al banco (también una renovación del depósito en camino). Esperando al banco: «Tu banco
      está esperando que confirmes un cobro de esta renta. Confírmalo con «Confirmar con mi banco»; si no lo confirmas, no se cobra nada y después puedes
      cambiar la tarjeta.» · «Your bank is waiting for you to confirm a charge for this rental. Confirm it with «Confirm with my bank»; if you do not, nothing
      is charged and you can change the card afterwards.»; en camino, la de siempre («Hay otro cobro de esta renta en camino: se termina solo en unos minutos.
      Vuelve a intentarlo después.»). Es lo que ya hacía la pantalla (esconde «Cambiar la tarjeta» mientras espera al banco) y no rompe ningún flujo: si el
      cliente no puede confirmar, rechaza en la hoja o deja vencer y entonces la cambia. El cambio toma la renta y el candado de los cobros de la renta, y
      `cobro-fuera › anotarCobro` anota una intención de renta con la tarjeta que la renta tiene bajo ese candado (antes, la que «La recogió» leyó antes y
      sin candado; `reanotar` copiaba la de la intención vieja). Así una renta ya no sale pagada con la tarjeta anterior y la nueva anotada; el «cambiada» de
      (a) queda para lo que viene de antes y para el instante entre el rechazo y `pedirTarjeta`. din9t4 185/185 dos veces (la sentencia del conteo que
      falla, «marked» con la renta cancelada, el cambio rechazado esperando al banco y en camino, y con dos transacciones: el cambio mientras «La recogió»
      anota su intención y al revés); con 8 defectos más inyectados, cae donde debe (el de «ya lo sabe» en su propia sentencia ahora lo rechaza la base).
      alreves9n4 139/139 (15 casos nuevos), alreves9k 52/52, alrevesDineroDiceLoQuePaso 261/261, alreves9tdinero 161/161: el guardián cobroFueraAnotadoAntes
      contaba en todo el archivo las cuatro condiciones «sin un cobro en camino» (cancelar y vencer) y, con la del cambio de tarjeta, quitar una seguía
      sumando cuatro; ahora cuenta por función. din9x 125 y renta4f 124 contra el build servido.
- [x] **→ 9q** · **Rentas: «no se cobró nada» al negocio que tocó aunque el depósito no se haya podido soltar (29 nov, revisión de Fable de 21392bd).** En el
      flujo (`trasRecoger` y `noConfirmoCobro`, el negocio que tocó «La recogió»), la respuesta dice «La tarjeta de X no pasó: no se cobró nada…» sin mirar
      lo que pasó con el depósito de esa intención (`soltarDepositoDe`: soltado, todavía retenido con su alerta, o ya cobrado por Stripe); desde el barrido
      sí lo distingue (`noConfirmoCobro` «se soltó el depósito»). Que la respuesta diga lo que pasó con el depósito (como `depDicho` en la alerta), ES/EN.
      _hecho (29 nov, Opus):_ por clase («"no se cobró nada" sin mirar el depósito de la intención»): `falloRecoger` recibe el depósito (lo que contestó
      Stripe al soltarlo) y dice `nadaDe`: «no se cobró nada y se soltó el depósito de $X» · «no se cobró la renta; el depósito de $X todavía no se soltó de su
      tarjeta: el equipo de To'Latino ya tiene el aviso» (o «se vuelve a intentar solo» si la alerta no quedó) · «no se cobró la renta, pero al soltar el
      depósito Stripe ya lo había cobrado ($X): el equipo de To'Latino ya tiene el aviso y lo revisa» · «… se está soltando aparte» (lo tomó otro); sin
      depósito, «no se cobró nada». En la respuesta de `trasRecoger` y `noConfirmoCobro` y en sus avisos del barrido; y el aviso del barrido de
      `pedirTarjeta` (`negocioTarjeta`) dice lo anotado del depósito (`hold_end`) en vez de «no se cobró nada». Guardián `tresDSecureEnTodos` y su al revés
      (alreves9n4); din9t4 (7) con el depósito soltado, sin soltar y ya cobrado, y desde el barrido.
- [x] **→ 9q** · **«plan_fallo» dice «lo intentamos otra vez en 2 días» también al tercer rechazo, cuando el plan queda en pausa (29 nov, Opus, al hacer el
      3-D Secure del plan del Hogar).** `planes › rechazoPlan` manda la misma plantilla en el intento 3 (pausa, sin reintento): el texto no es lo que pasó.
      El «no se confirmó con tu banco» ya va por `plan_sin_verificar` con lo que sigue ({sigue}: el día o la pausa); hacer lo mismo con el «no» del banco
      (otra plantilla o un {sigue} en plan_fallo, migración nueva) y su guardián en `alrevesDineroDiceLoQuePaso`. Tampoco dice «tu banco rechazó» bien cuando
      el negocio no tiene cuenta de cobro (cuenta como intento fallido sin banco de por medio).
      _hecho (29 nov, Opus):_ plantilla nueva `plan_rechazo` (migración **0245**; `plan_fallo` queda como estaba para la app anterior) con {sigue}, el
      mismo de `plan_sin_verificar` (una sola fuente en `planes › rechazoPlan`): «Tu banco rechazó el cobro de {plan}: no se cobró nada. Lo intentamos otra
      vez el 30/11; si quieres, cambia la tarjeta en tu plan.» y, al tercero, «… Tu plan quedó en pausa: no hay visitas ni cobros hasta que cambies la
      tarjeta en tu plan.» (EN: «Your bank declined the {plan} charge: nothing was charged. We try again on 11/30; …» / «… Your plan is paused: no visits
      or charges until you change the card in your plan.»). La pantalla del plan ya lo decía como pasó («En pausa · Tu banco rechazó el cobro · Cambia la
      tarjeta y el plan sigue»; activo: «Tu banco rechazó el último cobro: lo intentamos otra vez el …»). Guardián `tresDSecureEnTodos` (bloque de 0245);
      al revés en `alrevesDineroDiceLoQuePaso`; din9t4 (9.4) y plan4f (el cuerpo del primero y del tercero). Lo del negocio sin cuenta de cobro, aparte:
- [x] **→ 9q** · **El plan del Hogar cuenta «el negocio no tiene cuenta de cobro» como un «no» del banco (29 nov, Opus, de la línea de `plan_fallo`).**
      `planes › cobrarPeriodo` sin cuenta de cobro del negocio llama a `rechazoPlan`: el cliente lee «Tu banco rechazó el cobro» (`plan_rechazo`) y, al
      tercero, que cambie la tarjeta (no le sirve: es del negocio); la pantalla del plan dice lo mismo. Decidir: no contarlo como fallo del cliente (el plan
      espera sin visitas, con aviso al negocio y al equipo) o contarlo con su propio texto (otra plantilla y el motivo guardado para la pantalla).
      _hecho (29 nov, Opus):_ DECISIÓN TOMADA en REVISION (la primera): no cuenta como fallo del cliente. Migración **0249**. `planes › esperaCuenta`: el
      plan queda en pausa SIN contar un fallo (`status 'paused'`, `paused_until` nulo y `plan_subscriptions.account_wait_at`), las visitas que vienen se
      quitan (`cancel_reason 'plan_sin_cuenta'`) y no se cobra; al cliente `plan_espera_negocio` («Tu plan está en espera: {negocio} todavía no puede cobrar
      {plan} en la app porque no ha conectado su cuenta de cobro: no se cobró nada y no hay visitas hasta que la conecte. No tienes que hacer nada; te
      avisamos cuando siga.»), al negocio `biz_plan_sin_cuenta` («Conecta tu cuenta de cobro», con el enlace a Cobros y plan) y al equipo UNA alerta del
      dinero `account_missing` («Un negocio con planes y sin su cuenta de cobro») por negocio mientras tenga planes esperando (se cierra sola cuando ninguno
      espera). La espera, su renglón (`plan_on_hold`), las visitas y los avisos debidos (`notice_owed`, 0251), en una transacción, una vez; los avisos salen
      después (`avisosPlan`, su llave: el plan y el mes) y, si se corta en medio, los manda el barrido del plan. Con la tarjeta de la plataforma apagada (`pasarela.modo()` «apagado») no hace nada (no es del negocio). Cuando el negocio conecta su cuenta,
      `siguePorCuenta` (desde `unPlan`; `TOCA_PLAN` lo toma por `plan_subs_espera_cuenta_idx`) lo sigue como «Reanudar»: la próxima visita después de hoy y
      su cobro ese día, sin fallos; al cliente `plan_sigue`, una vez. El cliente no lo reanuda a mano («Tu plan espera a que el negocio conecte su cuenta de
      cobro: sigue solo cuando la conecte y te avisamos.») ni lo saca cambiar la tarjeta. Espejo: su plan dice «EN ESPERA · El negocio todavía no puede cobrar
      tu plan» (sin «Reanudar» ni «Cambiar la tarjeta», sin próximas visitas ni «el próximo cobro»); la fila del panel «SIN CUENTA DE COBRO» con
      «Conecta tu cuenta de cobro en Cobros y plan…»; Super Admin › Transacciones «en espera: el negocio no tiene su cuenta de cobro conectada (sin visitas ni
      cobros)» y Planes › alertas. Guardián `planSinCuentaNoEsDelBanco`; al revés `alrevesFalloUnaVez` (14 casos de esta clase); din9t4 (11.9). Ayuda
      `planes-del-hogar` y `admin-planes` (ES/EN).
- [x] **→ 9q** · **El panel del negocio no dice que el cobro del mes de un plan del Hogar espera al banco del cliente (29 nov, Opus).** El cliente lo ve en su
      plan («Tu banco pide confirmar el cobro de tu plan») y el Super Admin en Transacciones («cobro del mes: …»), pero Panel › Hoy › «Tus planes» no lo
      dice (sí los fallos). Espejo y triángulo: sumar la nota en la fila o el detalle del plan del panel. Las rentas sí lo dicen en el panel (días tarde).
      _hecho (29 nov, Opus):_ `planesNegocio` dice `banco` (la verificación del mes pendiente y viva: la misma que ve el cliente en su plan) y la fila de
      «Tus planes» lo dice con la etiqueta que la fila ya tiene: «COBRO · ESPERA SU BANCO» / «CHARGE · AWAITING THEIR BANK» (tono action, como la renta
      «ESPERA SU BANCO»); al confirmarse vuelve a «ACTIVO»; vencida, «COBRO PENDIENTE» con su reintento. Sin UI nueva. Guardián `tresDSecureEnTodos`;
      din9t4 (9.1); capturas a 390 y 1360; ayuda `planes-del-hogar` (Para el negocio).
- [x] **→ 9q** · **Los barridos miran en Stripe cada minuto las verificaciones de quien no está (29 nov, Opus, al hacer el 3-D Secure de los días tarde y el
      plan del Hogar).** Mientras una verificación de 12 h espera, `barrerCobrosFuera` (y el barrido central de los planes, que también recorre los que tienen
      un cobro en camino) terminan la intención en cada vuelta: `cobroDelBanco` hace un `pasarela.intento` (un GET a Stripe) por intención y por minuto, hasta
      ~720 por verificación (la renta al recoger vive minutos). Correcto pero caro a escala: saltarse en el barrido la intención con su verificación viva y su
      aviso ya mandado (`verify_requested`) y mirar a Stripe solo al vencer, con la hoja o con el webhook; o espaciarlo como `consulta-pasarela › CADA_MIN`.
      _hecho (29 nov, Opus):_ en «Cobros fuera de sesión 0243: lo que dejó la revisión de Fable» (1): una mirada cada `MIRAR_BANCO_MIN` (15 min), con la
      marca en la verificación, después de los cobros de verdad y con tope por vuelta; medido antes y después.
- [x] **→ 9q** · **La renovación sola de un patrocinio sigue contando el banco que pide autenticar como un «no» (29 nov, Opus).** Es el único `cobrarFuera`
      sin verificar: termina el patrocinio con su motivo y suelta su intento. El dueño no está en la app cuando se renueva; podría ir como la renovación
      de Pro (el aviso `pro_verify` con el enlace y su ventana) si el fundador quiere que una renovación con 3-D Secure no termine el patrocinio.
      _hecho (29 nov, Opus):_ como el plan del Hogar (0243/0245), con la migración **0247**: la renovación sola de un patrocinio (de negocio o de evento) va con
      quien la pagó (`terminarCobro` con `verif` kind 'patrocinio' → `pasarela.cobrarDirecto` deja la verificación a su nombre, `VERIFICAR_FUERA_MIN`); cada
      llegada lee ESA verificación antes de volver a la pasarela (`cobroDelBanco`, espaciada cada `MIRAR_BANCO_MIN`); el aviso `biz_patrocinio_verify` /
      `biz_patevt_verify` (ES/EN, a quien la pagó, con el enlace a la hoja) sale una vez por verificación (`verificacionNueva` con su marca en notif_once y su
      renglón en la auditoría del negocio). Mientras espera: el patrocinio no termina ni avisa «no se renovó», no sale en la vitrina, guarda su puesto
      (`patrocinio_a_la_vez` / `patrocinio_evt_a_la_vez` cuentan la intención en camino con su período, `detail.desde/hasta`) y el propio negocio no compra
      esas fechas dos veces; `barrerPatrocinios` no la toma (la mira `barrerCobrosFuera`). Confirmada (hoja, webhook `payment_intent.succeeded`, barrido) se
      renueva con ESE cobro, una vez (el renglón del libro con ese intento); vencida o rechazada, «no se renovó» con «no se confirmó con tu banco a tiempo y no
      se cobró nada» / «tu banco no confirmó el cobro y no se cobró nada», su intento cancelado una vez. «No renovar» (apagar «Renovar»), «Terminar antes», el
      Super Admin y los caminos por tandas (negocio sin publicar, evento cancelado o pasado) la cierran en el acto. Panel del negocio y del evento («La
      renovación espera al banco», «Confirmar con mi banco», «No renovar»; en «Antes», el porqué) y Super Admin › Crecimiento › Patrocinios («ESPERA AL BANCO»,
      «renovación del patrocinio: …»; Transacciones no lista patrocinios). Guardián `tresDSecureEnTodos` (bloque 0247), alreves9n4, din9t4 (10),
      sqldin9b-patrocinio (3) y pat9q3ds (navegador, 390/1360); pat002 al día (su caso viejo esperaba «termina»). Y un fallo que había en la renovación sola
      (cazado al probar): con otro patrocinio del mismo negocio (o evento) en las fechas que renueva —su «Renovar otra semana» u otro que compró— se cobraba y
      después la base no la dejaba aplicar (con «Renovar otra semana», el índice de una renovación por patrocinio hacía fallar el cierre en cada vuelta con el
      cobro hecho). Ahora no se cobra: si es su propia renovación termina sin aviso; si es otro, «no se renovó: ya tenías otro patrocinio en esas fechas y no se
      cobró nada»; y lo que la base no deja aplicar de una ya mandada va a la alerta del equipo, nunca un error en cada vuelta (`noCabe`). din9t4 (10, (11)).
- [ ] **→ 9q** · **«Cambia la tarjeta»: la ventana del despliegue de 0241 (29 nov, revisión de Fable de 21392bd).** Mientras se despliega (o tras una vuelta
      atrás), la app anterior puede reintentar desde el barrido una intención que la nueva dejó «marked» con `card_ask_changed = true`: para ella es «se le
      pidió» con card_failed en false, así que no manda nada y la cierra «done», y el negocio que no tocó se queda sin su «vuelve a tocar «La recogió»» (y una
      «owed» la aplica como antes de 0241: le pide cambiar la tarjeta aunque ya la cambió). Dura
      lo que dura el despliegue y solo con un aviso al negocio que no quedó en ese rato. Se encuentra después: «done» con `card_ask_changed = true` y sin la
      marca `renta_tarjeta_neg:<intención>` en notif_once. Decidir en el despliegue de 9q si se mira y se manda (o se acepta).
- [x] **→ 9q** · **3-D Secure en los demás cobros fuera de sesión con `cobrarFuera` (un día más, los días tarde de una renta, el plan del Hogar).** Siguen contando el banco que pide autenticar como un «no» (ahora lo dicen: «Tu banco pide una verificación extra. Prueba con otra tarjeta»), y desde el 28 nov el sandbox lo ensaya con ···· 3184. «Un día más» lo toca el cliente en la app: podría abrir la hoja en sesión (useVerificacion) en vez de pedir otra tarjeta; los días tarde y el plan del Hogar, el aviso con el enlace como la renta al recoger. (28 nov)
      _hecho (29 nov, Opus):_ el patrón de la renta al recoger, reusado: lo que vivía en rentas (`verifCobro`, `cobroDelBanco`, `cerrarVerif`) pasa a
      `cobro-fuera` para todos, más `verificacionNueva` (el aviso una vez por verificación: su evento y el candado por intento) y `verificacionHuerfana`.
      Todo `CF.terminarCobro` de rentas y planes va con quien paga y la base «-cobro» (guardián). «Un día más»: la hoja se abre en la renta (en sesión,
      `useVerificacion`); al confirmarla el servidor ya aplicó el día y la pantalla solo vuelve a leer la renta (nunca pide otro día: con otra clave sería
      otro cobro); si la cierra, «Confirmar con mi banco» lleva a la hoja de ESA verificación; si vence, «Tu banco no confirmó el día de más: no se cobró
      nada y la fecha de devolver no cambia.» (también al mismo toque). Los días tarde: `renta_verify_tarde` con el enlace (sin «devuelta» a la vez), la
      verificación vive `VERIFICAR_FUERA_MIN` (12 h, menos que HORAS_LLAVE: nunca cae en «Stripe no contesta»); confirmada, cobrada y avisados cliente y
      negocio; vencida, «se arregla en el local» una vez, a los dos. El plan del Hogar: `payment_actions` kind 'plan' (migración **0243**, con su
      operación) y `plan_verify`; mientras espera, el plan no cuenta un fallo; confirmado, el mes por el mismo cierre; vencido, un cobro que no pasó, una vez,
      con `plan_sin_verificar` (dice el reintento o la pausa, no «tu banco rechazó»); la página del plan lo dice («Confirmar con mi banco»; «el último cobro
      no se confirmó con tu banco»), y Super Admin › Transacciones también («un día más: …», «días tarde: …», «cobro del mes: …»). Hoja, webhook
      (`payment_intent.succeeded`) y vencimiento siguen cada flujo. Guardián `tresDSecureEnTodos` (bloque 29
      nov) y alreves9n4 (30 casos nuevos, 169/169); din9t4 (7) y renta4f 8d (navegador: escritorio y teléfono).
- [x] **→ 9b** · **`alreves7b` con 2 casos que ya no cazan:** «soporteCasoConSla» (0117_soporte.sql) y «compaTapaSecretos» (0122_compa_copiloto.sql) cambian la definición VIEJA de una función que 0144 (9n) volvió a definir; el guardián mira la última. Apuntar esos dos casos a 0144 (como 7g hizo con los suyos). No es de 9n-4: salió al correr las suites al revés vecinas. (9n-4, 14 nov) — **✓ (comprobado 15 nov):** `alreves7b` 45/45 (los casos ya apuntan a 0144).
- [x] **→ 9n** · **«Volver a Pro» en el panel con 3-D Secure:** si el banco pide confirmar al volver a Pro desde Free (en sesión), hoy el dueño recibe el aviso con el enlace a la hoja; abrir la
      hoja directo en Tu plan (como en el checkout). (9k, 14 nov) — **✓ 9n-4 (14 nov):** la hoja se abre en Tu plan y al confirmar solo se vuelve a leer el plan (nunca otro cobro); en sesión no sale el aviso con el enlace. Y un bug: la verificación de «Volver a Pro» desde Free no activaba Pro (completarRenovacion no aceptaba 'ended': el banco cobraba y el plan seguía en Free); ahora el período empieza ese minuto. din9n4 E.
- [x] **→ 9n** · **La foto de la entrega en la evidencia de una disputa:** el Repartidor no toma foto al entregar; la evidencia lleva la constancia con la línea de tiempo y la dirección.
      Cuando exista la foto, se suma como `foto_entrega` (dispute_evidence ya la admite). (9k, 14 nov) — **✓ 9n (14 nov):** la foto (si sigue en el almacén) va como archivo «foto_entrega» (uncategorized_file en Stripe) y la constancia dice la prueba con su hora. Guardián disputaConEvidencia ampliado.
- [ ] **→ 9q** · **El webhook de Stripe de verdad:** al crear el endpoint (Paquete 9-1), suscribirlo a payment_intent.succeeded / canceled / amount_capturable_updated, charge.refunded,
      charge.dispute.created / updated / closed, account.updated y, en los eventos de las cuentas conectadas, payout.created / updated / paid / failed / canceled; y fijar el calendario
      de los pagos al banco (martes) en las cuentas que ya existan. (9k, 14 nov)
- [ ] **→ 9q** · **La conciliación y 3-D Secure con Stripe de verdad (modo prueba):** aquí corren contra el simulador y el contrato (stripe-mock no guarda estado: no hay banco que pida
      verificar ni listas con objetos). Con la llave de prueba: la tarjeta 4000 0027 6000 3184 en la hoja (handleNextAction), una renovación con `authentication_required`, una conciliación de
      un día con objetos reales (paginación, payouts por cuenta conectada) y un archivo de evidencia real. (9k, 14 nov)
- [x] **→ 9b** · **din9k y alreves9k entran a la corrida dirigida del CI** (y a la confirmación completa después de 9k, decisión AD): aquí no hay Docker; alreves9k 38/38, la lógica del
      dinero contra Postgres 16 local (41 ✓) y din9k 39 ✓ dos veces seguidas con el build servido en local (perfil basico, S3 de mentira, Chrome del sistema); la corrida
      de verdad es la del CI. El contrato con stripe-mock (cliente con el doble de la base, intento, huella, delDia, archivos) también corre allí. (9k, 14 nov) — **✓ (15 nov):** la confirmación completa del CI 43759335047 (3f99c21: todas las fases, al revés, 9 dispositivos con axe y velocidad, seguridad, build) salió en verde; está en main y en pruebas.

## Fase 9 · 9i — Ciudades: el asistente de apertura, la regla, la lista de espera, el estado «beta» y los barrios de las cinco (14 nov)
- [x] **→ 9b** · **ciu9i y alreves9i entran a la regresión del CI** (y a los 9 dispositivos): en local (Postgres 16 + PostGIS de la máquina, sin Docker, Chrome del sistema, el build
      standalone en :3149) `ciu9i` pasó dos veces seguidas (61 ✓) y `alreves9i` cazó 46/46; la corrida de verdad es la del CI. (9i, 14 nov) — **✓ (15 nov):** la confirmación completa del CI 43759335047 (3f99c21: todas las fases, al revés, 9 dispositivos con axe y velocidad, seguridad, build) salió en verde; está en main y en pruebas.
- [ ] **→ 9b** · **`pruebas/visual` · admin-hoy:** el Inicio del Super Admin suma la cifra «LISTA DE ESPERA» (y «Ciudades» cuenta beta con próximamente): si la captura aprobada cambia más de
      lo tolerado, se aprueba la nueva con tu OK (REVISION 9i). No se corrió aquí. (9i, 14 nov)
- [ ] **→ Paquete 9-4** · **El equipo local de cada ciudad** (paso 4 del asistente): un Ciudad manager por ciudad, con su nombre y su teléfono, lo da el fundador. En el sandbox, Reading tiene a Raúl
      (de ficción, semilla 0059); las otras tres que vienen no tienen a nadie y su asistente se queda en el paso 4 hasta entonces. (9i, 14 nov)
- [ ] **→ 9t** · **Los barrios y los pueblos de Allentown, Wilkes-Barre, Scranton y Reading revisados en el lugar:** sus puntos son aproximados (a menos de media milla); el equipo
      local los confirma o corrige en Super Admin › Ciudades › Barrios antes de abrir (lo que corrige ya no lo pisa la semilla). (9i, 14 nov)
- [ ] **→ 9s** · **El impuesto de cada ciudad lo confirma el contador:** las cinco nacen en 6 % (PA, 0005); Ciudades deja cambiarlo (Admin, con motivo) y vale para lo que se cobre desde ese
      momento. (9i, 14 nov)
- [ ] **→ 9u** · **Hazleton en «beta» para la beta cerrada (OK-2):** en producción se pasa con Super Admin › Ciudades › «Pasar a beta» y se invita por teléfono a los vecinos y negocios de
      confianza; las cuentas de revisión de Apple y Google entran solas (`review_accounts` activas). Hoy no se le avisa a la persona invitada (la beta la arma el fundador en persona):
      si se quiere un aviso «te invitamos a la beta», va con su plantilla. (9i, 14 nov)
- [ ] **→ 9v** · **Abrir las cinco con el asistente (OK-3):** cada ciudad pasa sus 7 pasos; la que no llegue a la regla (30 negocios listos o 300 en la lista, y al menos uno en comida,
      belleza, hogar, fiestas e iglesias) se abre con «Abrir igual» y su motivo solo si el fundador lo decide (§6 #17); la LAUNCH de esa ciudad tiene que estar en cero. (9i, 14 nov)


## Fase 9 · 9o — Producción como código y ensayada (14 nov)
- [ ] **→ 9o** · **El ensayo completo en máquinas desechables NO corrió** (el sandbox no tiene el token del proveedor y crea máquinas que se cobran): `.github/workflows/ensayo.yml` (a mano) o `scripts/produccion/ensayo.sh`. Necesita el secreto HCLOUD_TOKEN del entorno de GitHub «ensayo» (lo pone Claude con `gh secret set HCLOUD_TOKEN --env ensayo` desde los secretos de su entorno) y que el flujo pueda empujar las ramas desechables «ensayo» y «recuperacion-ensayo». Mide: primer despliegue, sobre ajeno que no abre, vuelta atrás sola, expandir → contraer, RPO, PITR del dato borrado, restauración de prueba (RTO), Garage borra, reconstruir la app. Cifras a `docs/incidentes/simulacros.md` y PROGRESS. (9o, 14 nov)
- [x] **→ 9o** · **`pruebas/infra/correr.sh` en el CI** — **✓ 18 nov:** corre en `verificar` con `docker compose config` de verdad (5 compose), azul/verde 21/21, sobre sellado 17/17, traza, sync 12/12 y el **PITR de verdad 8/8** (Postgres 16 del repositorio oficial PGDG + pgBackRest; en el CI ya no se salta en silencio). CI 44243264819. (paso nuevo de `verificar`, con `docker compose config` de verdad y la imagen de la base con pgBackRest): aquí corrió sin Docker (bash -n, shellcheck, la revisión de los compose en Python, azul/verde 21/21, sobre sellado 17/17, traza del sandbox, PITR 8/8); la corrida de verdad es la del CI (confirmación al terminar 9o, decisión AD). (9o, 14 nov)
- [ ] **→ Paquete 9-3** · **Lo que producción necesita del fundador para nacer:** proveedor, región y tamaños con el precio del día (§6 #2–#3; los scripts aceptan TIPO_*, UBICACION y ZONA), el token del proveedor de producción (HCLOUD_TOKEN_PRODUCCION, entorno de GitHub «produccion» con aprobación), el **almacén de objetos de los respaldos** (Hetzner no tiene almacén en EE. UU.: otra región del mismo proveedor en la UE u otro proveedor S3 — decisión, REVISION 9o), y la variable TOLATINO_DOMINIO_PRODUCCION del repo para que el segundo testigo empiece a mirar. Claude crea la llave de recuperación (`sellar.sh recuperacion produccion`) y sella las llaves. (9o, 14 nov)
- [ ] **→ 9p** · **Cloudflare por la API** (`scripts/produccion/cloudflare.sh dns | ajustes | reglas | origen`): con la zona y el token (Paquete 8-0); también `pruebas.tolatino.com` para el sandbox. El certificado de origen se firma con la solicitud que publica la app y se sella (ORIGEN_CERT). (9o, 14 nov) — _3 dic: no hay `CLOUDFLARE_API_TOKEN` en el entorno; lo aplicó Claude por el **conector de Cloudflare** con los datos de `infra/produccion/cloudflare/reglas.json` (ahora con la zona, el DNS de hoy y `config_temporal`; `cloudflare.sh` gana `config`, `dns -` y los hosts del certificado del sandbox). Vivo: ssl strict, HTTPS siempre, TLS 1.2, WAF sin desafío, límite por IP, caché; desde el 3 dic (noche) sin ninguna excepción: el sandbox tiene su certificado de origen y la regla «flexible» se quitó. Falta: en 9p, producción con su token._
- [ ] **→ 9p** · **El sandbox cerrado a quien no está en la lista (30 nov, pregunta del fundador: «pruebas.tolatino.com cualquiera puede acceder, es fácil encontrarlo»):**
      el nombre se encuentra fácil (registros de certificados, escáneres) y hoy el sandbox ya responde a cualquiera por su IP; lo protege que no hay datos
      reales, que todo va contra simuladores y que no se indexa (`sandboxNoSeIndexa`), pero cualquiera puede verlo, crear cuentas y subir fotos, y puede
      confundirse con la app real. Con el Paquete 8-0: (1) **Cloudflare Access** delante de todo `pruebas.tolatino.com` (plan gratis hasta 50 personas; no es
      un servicio nuevo: Cloudflare ya está en la lista): pide el correo y manda un código; solo entran los correos de la lista (el fundador y quien él diga),
      sin secretos por el chat; (2) el firewall del sandbox acepta solo los rangos de Cloudflare (como producción): la IP deja de responder; (3) sin candado
      solo las rutas exactas que verifican su propia firma (`/api/stripe/webhook`, los webhooks de SMS/WhatsApp/SES) y `/.well-known/*` si las apps de prueba lo
      piden, y la comprobación de `subir.mjs` y la vigilancia con un token de servicio de Access en los secretos del entorno; (4) su guardián (que el candado
      no se quite sin decisión) y su prueba al revés. Hasta entonces sigue como hoy (riesgo bajo: sin datos reales ni dinero). En REVISION como DECISIÓN TOMADA.
- [ ] **→ 9p** · **El origen del sandbox sigue contestando por la IP y por el 80 (3 dic, Paquete 8-0):** con el certificado de origen, Cloudflare llega por el 443, pero el 80 del servidor sigue sirviendo (sin HSTS, sin cookies Secure) a quien entre por `http://2.31.196.167`. No se redirige al dominio a propósito: mientras exista la excepción «flexible», Cloudflare llega por el 80 y una redirección daría un bucle. Se cierra con el punto de arriba (firewall solo rangos de Cloudflare) o con un 301 en el 80 cuando la excepción ya no exista. El rescate (`sandbox-rescate.yml`) entra por la IP a propósito.
- [ ] **→ 9p** · **HSTS del sandbox en un día (3 dic):** `max-age=86400`, sin subdominios ni preload. Subirlo (p. ej. 6 meses) cuando el origen cifrado lleve semanas sin fallar; preload nunca para el sandbox. Producción decide el suyo en 9p (`nginx-produccion.conf` no manda HSTS hoy).
- [ ] **→ 9p** · **Medir el límite por IP de Cloudflare (3 dic, revisión):** 40 acciones del servidor cada 10 s por IP (`reglas.json` limites). Medir con IP compartidas (CGNAT de los móviles, una oficina o una iglesia con un solo Wi-Fi) y contar las acciones que disparan solas los `setInterval` de la app (paneles y pantallas que refrescan con acciones del servidor): que una casa con varios teléfonos abiertos no se bloquee.
- [ ] **→ 9p** · **Subidas de más de 100 MB detrás de Cloudflare gratis (3 dic, revisión):** el plan gratis corta cuerpos de 100 MB, y nginx acepta 200 MB en `/api/tiendas/archivo` (`tiendas_archivo_mb`) y 120 MB en `/api/negocio/video`. Decidir: bajar los topes a < 100 MB, subir por partes, o una ruta sin proxy solo para el CI de las tiendas.
- [ ] **→ 9p** · **Manual de rescate del sandbox: la llave del origen (3 dic, revisión):** tras reconstruir el servidor (`sandbox-rescate.yml`, cloud-init) nace otra llave del origen y el ORIGEN_CERT sellado ya no casa: deploy.sh no lo instala y, con la zona en strict y sin excepción, Cloudflare da 521/526 hasta volver a firmar la solicitud nueva (`/estado/csr.txt`) o reponer la excepción «flexible» (`config_temporal` + `cloudflare.sh config`). Escribirlo en `docs/incidentes/sandbox-no-se-actualiza.md`.
- [ ] **→ 9t** · **El SMS crítico cuando la app está caída:** Alertmanager manda el correo directo (sale aunque la app esté caída) y avisa por la app (push y SMS al equipo) cuando la app contesta; un SMS que no dependa de la app (Telnyx desde la réplica) no se construyó. (9o, 14 nov)
- [ ] **→ 9t** · **Reconstruir la base o la réplica en máquinas:** el ensayo pierde y reconstruye la app; base y réplica tienen el mismo camino (`maquinas.sh reconstruir`, su disco aparte se vuelve a montar o PITR desde el almacén, estado provisional por la red privada) pero no se ensayaron. Se ensayan sobre producción en acceso anticipado antes de OK-3. (9o, 14 nov)

- [ ] **→ 9o** · **Vía urgente (DECISIONES AE, 20 nov):** un arreglo marcado «urgente» (seguridad, cobro mal hecho, app caída; con su motivo en la
      auditoría) sale a producción con la revisión rápida + una prueba corta contra producción ya desplegada (entrar, buscar, pedir, pagar en el
      simulador, Super Admin); la confirmación completa corre justo después sobre ese mismo paquete y, si cae, producción vuelve sola a la versión
      anterior. Guardián: un despliegue urgente sin motivo, sin la prueba corta o sin la confirmación de después. (20 nov)


## Fase 9 · 9l — avisos, correo y canales listos (14 nov)
- [x] **Cerradas con su evidencia** (marcadas «✓ 9l» arriba): recomendar, «Avísame cuando haya», invitación al equipo y «Reenviar», prueba de Pro, sello y foto
      reportada, quedan pocos, seguimiento y «llegó», reseña nueva, SMS de empleos, verificar el correo y recibos, «cambiaste tu número», Soporte por WhatsApp y
      correo, plantillas que faltaban, cifras de entrega, promesas de la pantalla, recibo del pedido, 7a/7b/7h/7i (estado de entrega, especificaciones fijas, un solo
      camino, tope de remitentes, plantillas de WhatsApp), pushsubscriptionchange, Wallet en el recibo, «Tu cuenta se borró», retención de phone_messages,
      baja de un toque. Prueba: `avi9l` 123 ✓ dos veces seguidas en local; `alreves9l` 41/41; contrato de los canales 31 ✓. (9l, 14 nov)
- [ ] **→ 9q** · **Telnyx, Meta y SES de verdad:** `TELNYX_FROM`, `WHATSAPP_WABA_ID` y `CORREO_SNS_TEMA` (no son secretos) más las llaves; el tema de SNS
      suscrito a `/api/correo/entrada` (la suscripción se confirma sola) y la regla de recepción de SES con la dirección de Soporte; probar una vez cada
      camino con un teléfono y un correo reales. (9l, 14 nov)
- [ ] **→ 9q** · **Mandar las 8 plantillas de WhatsApp a Meta** con la cuenta real (Notificaciones › Plantillas de WhatsApp) y corregir las que rechace. (9l, 14 nov)
- [ ] **→ 9q** · **Los códigos de error permanentes de Telnyx** (hoy: 40300, 40310, 40311) y **el costo por SMS** en Notificaciones (el campo `cost` del aviso de
      entrega): confirmarlos con la cuenta. (9l, 14 nov)
- [ ] **→ 9q** · **Una sola respuesta de STOP:** al conectar Telnyx y Meta, apagar la de su perfil (o la nuestra en Configuración › Avisos y canales). (9l, 14 nov)
- [x] **→ 9n** · **Avisos al quitar a alguien del equipo y a quien pidió unirse:** van con aceptar la invitación con el código (L101). (9l, 14 nov) — **✓ 9n-2 (14 nov):** al quitar (equipo_quitado), al aceptar o no a quien pidió unirse (equipo_unirse_ok/no), al dueño cuando alguien acepta (biz_equipo_acepto) o pide unirse (biz_equipo_pide). pan9n2 §1.
- [x] **→ 9b** · **avi9l y alreves9l en la corrida dirigida del CI** (perfil completo de servir.sh: el certificado de «SNS» lo sirve la prueba en :4409); la
      regresión entera, la matriz de 9 dispositivos y `pruebas/visual` (Notificaciones y Soporte suman pestañas) no corrieron aquí. (9l, 14 nov) — **✓ (15 nov):** la confirmación completa del CI 43759335047 (3f99c21: todas las fases, al revés, 9 dispositivos con axe y velocidad, seguridad, build) salió en verde; está en main y en pruebas.
- [x] **→ 9b** · **alreves8c, caso `permisosMinimos`:** no encuentra su texto en apps/mobile/apps.json (también en la rama base; no es de 9l). (9l, 14 nov)

## Fase 9 · 9m — lo diferido del vecino que entra antes de abrir (14 nov) — **✓ (comprobado 15 nov):** `alreves8c` 37/37.
- [x] **Cerradas con su evidencia** (marcadas «✓ 9m» arriba): onboarding pasos 3–5 y Fundadores, Inicio completo con el mini mapa, Pronto y «En construcción»,
      mapa por recuadro y mini mapas propios, chips en dos líneas, «Cómo llegar» a la app de mapas, voz con su aviso e interruptor, «¿Es tu negocio?», AuthSheet
      bilingüe con errores, alergias en la hoja del plato, «Lo que más mencionan», reportar novedad y vacante, «Avísame de nuevas vacantes» y vacantes en Buscar,
      Mis solicitudes (ya estaba), alertas con «Quitar», retiros de NHTSA, buscar casa o carro, Mensajes en vivo (SSE propio) y tapados, Pagos y movimientos,
      Mis boletos guarda todos los próximos, sesiones con «Este iPhone · To'Latino 1.0 (12)». Direcciones como DoorDash/Uber (decisión AC): autocompletar propio
      ≤ 100 ms, «Usar mi ubicación», pin ajustable, Mis direcciones, checkout, Publica, panel y Super Admin. Pruebas: `dir9m` y `vec9m` dos veces seguidas en
      local; `alreves9m`; `pruebas/infra/direcciones.test.sh`; la medida nacional `scripts/carga/direcciones-1m.mjs`. (9m, 14 nov)
- [ ] **→ 9t** · **Direcciones de todo EE. UU. en producción:** `infra/produccion/deploy.sh` corre `generar.sh` con `ESTADOS=todos PARALELO=4` en su volumen
      (≈ 80 GB: ADDRFEAT ≈ 11 GB y OpenAddresses ≈ 15–20 GB de descarga; 8–12 h la primera vez; refresco cada 90 días). Antes: un servidor con ese disco y
      **las URLs de OpenAddresses en `infra/direcciones/fuentes-oa.txt`** (hoy vacío: aquí la red no llega a openaddresses.io para verificarlas; sin ellas
      la precisión es la del rango de TIGER, interpolada). (9m, 14 nov)
- [ ] **→ 9t** · **Mapa base de todo EE. UU.:** `MAPA_REGION=us bash infra/mapa/generar.sh` genera `us.mbtiles` (≈ 20 GB, ≥ 32 GB de RAM, 1–2 h); el
      servidor de teselas de producción sigue leyendo `pennsylvania.mbtiles` hasta que su compose apunte a `us.mbtiles` (fuera de Pensilvania el mapa sale
      sin calles; la dirección y su punto sí funcionan). (9m, 14 nov)
- [ ] **→ 9b** · **Cargas reales en el sandbox y en CI:** TIGER de Pensilvania con la muestra de CA/TX/NY (workflow «Direcciones», ampliado con
      `dir_sugerir`, `dir_inversa` y ≤ 100 ms) y la primera carga de NHTSA en `tolatino-pruebas-1` (paso de 3 h de `deploy.sh`); aquí la red no llega a
      census.gov ni a nhtsa.gov: se probó con archivos del mismo formato (`pruebas/infra/direcciones-espejo.py`, 19/19). (9m, 14 nov)
- [x] **→ 9b** · **`dir9m`, `vec9m` y `alreves9m` en la corrida dirigida del CI;** la regresión entera, la matriz de 9 dispositivos y `pruebas/visual` no
      corrieron aquí. Cambian capturas: el Inicio de escritorio (mini mapa a la derecha), la ficha (mini mapa en «Cómo llegar», «¿Es tu negocio?»), las
      tarjetas con chips largos (dos líneas), la vacante (reportar), Mensajes (sin cambios visibles). (9m, 14 nov) — **✓ (15 nov):** la confirmación completa del CI 43759335047 (3f99c21: todas las fases, al revés, 9 dispositivos con axe y velocidad, seguridad, build) salió en verde; está en main y en pruebas.


## Fase 9 · 9n — lo diferido del negocio, el Repartidor y la operación del Super Admin (14 nov)
_Hecho en esta pasada (cada línea de arriba marcada «✓ 9n»): prueba de entrega, código de recogida, oferta con cuenta regresiva, «Llamar al cliente» → escribirle en
la app, ADM-DLV, colas (atajos, lote, asignar, «tomado» que vence, plazos en Configuración, visibilidad en la base, feriados del equipo), la foto en la evidencia de
la disputa, feriados / vacaciones / días propios / temporada, Lo que te avisamos y los grupos cancelados de Educación editables. Las líneas «→ 9n» que siguen abiertas
arriba NO entraron en esta pasada (era el bloque más grande de la fase): siguen con su destino 9n y su texto original; lo nuevo, aquí._
- [x] **→ 9n** · **Lo que no entró en esta pasada de 9n (sigue abierto con su línea de arriba):** aceptar una invitación al equipo `/e/{código}` y sus avisos (L101,
      L1741), horario por módulo (L117), repetir una novedad y avisar a los seguidores, pedidos desde una novedad, fotos de la galería (L297–L301), «quiere
      arreglarlo» y editar la respuesta (L287), pedido programado que cruza la medianoche (L248), historial de no-show (L259), «Si no contestas en 10 min» y «Siempre,
      al instante» (L1048), bandeja de SMS del negocio (L1108), validar un cupón desde Hoy (L660), avisos del organizador por la auto-moderación (L831), el mercado
      (L473–476), garantía a $0 (L446), reponer con un pedido de $0 (L327), Reclamos y Duplicados (L171), filtros y CSV (L149), Usuarios 360° Actividad/Dinero/Comunidad
      (L180), apelar desde «Entrar» (L623), Catálogo (L197, L199), el resto de Configuración en solo lectura (L453…L939, L548), condiciones de los rangos (L653), cupo
      del RSVP (L941), Panel › Eventos con cursor (L952), acciones del 360° (L136), «Resolver» con el borrador del copiloto (L1075), selector de ciudad del encabezado
      (L42), interruptores por ciudad y reinicio del autenticador (9j), 3-D Secure en los demás flujos, «Volver a Pro» en el panel y la tarjeta 0002 del estimado
      (9k), «Free con N ítems» e insignia Fundadores (9h), vistas sin repetidos en el panel (9g). Motivo: no cabían con el cuidado que piden (dinero, permisos) en la
      misma pasada que el Repartidor y las colas; ninguna pantalla quedó a medias. (9n, 14 nov) — **✓ (17 nov, auditada):** cada partida de esta lista tiene su propia línea y está cerrada allí (comprobado una por una). Lo de 9n que sigue abierto va en sus líneas: Staff de la ficha, «Quién tiene licencia aquí», Catálogo (mover/fusionar, plantillas), insignia Fundadores y bandeja de SMS del negocio (esperan diseño); modo solo lectura del equipo y depósito extra del evento privado (esperan decisión); vistas sin repetidos (flag apagado, espera OK con capturas); envío del mercado con el Repartidor (en curso).
- [x] **→ 9n** · **Configuración: lo que sigue en solo lectura** (sp_seguro_guardar_h, sp_total_escrito_dias, sp_notas_purga_dias, ayuda_negocio_h, noche_*, insc_responder_h,
      insc_oferta_h, insc_baja_h, ninos_purga_dias, fe_responder_h, vis_*, evt_pago_dia, compa_auto_espera_min): cada uno pasa a editable cuando TODOS sus textos lean
      el valor (como hizo 9n con insc_grupos_n / insc_grupos_dias en Colas, `textoCola`). pagos_banco_dia queda fijo por decisión. (9n, 14 nov) — _(9n-3, 14 nov): Noche salió; el resto sigue en solo lectura porque sus textos dicen el número escrito en muchos sitios: sp_* y ayuda_negocio_h (Estado de la cita, Consulta, Trámite y Panel › Citas), insc_*/ninos_purga_dias/fe_responder_h/vis_* (Inscribirme, InscEstado, paneles de Inscripciones y Visitas, y `interval '48 hours'` escrito en lib/inscripciones.ts), evt_pago_dia (panel de Eventos y Cobros, Publica tu evento y la ayuda: «el martes»), compa_auto_espera_min (aún no existe «Si no contestas en 10 min»). Cada uno se abre cuando TODOS sus textos leen el valor; los de panel chocan con el bloque del panel (0146), por eso no se tocaron._ — **✓ (comprobado 15 nov):** en la base solo `pagos_banco_dia` queda `editable = false` (fijo por decisión); los demás se abrieron en 9n-5 (0149) y 9n-6 (0150) con sus textos leyendo el valor.
- [x] **→ 9n** · **Repartidor: asignación automática y pedidos programados con recordatorio** (la oferta con cuenta regresiva ya está; los lotes son «después de abrir»,
      §6 #21). (9n, 14 nov) — **✓ 9n-4 (14 nov):** «Ofrecer solo a los repartidores» (Panel › Entrega, apagado de fábrica): la oferta de 9n sin que nadie la mande, hasta rep_auto_intentos (3) y un aviso «Nadie tomó el pedido» una vez; los programados se ofrecen y se recuerdan (al negocio y al repartidor) rep_programado_min (30) antes de estar listos. lib/repartidor-auto.ts; guardián repartoSolo; din9n4 G3.
- [x] **→ 9n** · **La temporada en las citas** (hoy la ficha y el estado abierto/cerrado la miran;
      el calendario de citas todavía ofrece días fuera de temporada si el horario de la semana los tiene abiertos). (9n, 14 nov) — _(9n-3, 14 nov): el tope de 200 de Colas ya no existe: de a 50 por página, conteos y «Vencidos» desde la base (prueba `adm9n3` paso 3; guardián `colasSinTope`). Queda la temporada en el calendario de citas._ — **✓ 9n-10 (15 nov):** y su clase: TODOS los calendarios a futuro (citas, reservaciones, pedidos programados de hoy, Noche, apartados, rentas, mercado, planes, entrevistas y visitas) leen feriados, vacaciones, días con otras horas, cierre temporal y temporada con `lib/dias-especiales.ts` (o `negocio_dia_cerrado`, **0160**, en SQL). Guardián `calendarioConDiasEspeciales`; cit3b §6a (temporada). Las visitas armadas en SQL respetan los días cerrados; un día especial con otras horas usa todavía el horario de la semana ahí (LAUNCH abajo).
- [x] **→ 9n** · **Colas: tope de 200 casos por vista:** — **✓ 9n-3 (14 nov):** paginado de a 50, conteos y filtros en la base; `adm9n3` con 279 casos abiertos.
- [x] **→ 9b** · **neg9n y alreves9n en la corrida dirigida del CI** (perfil completo de servir.sh: el almacén de fotos es Garage); la regresión entera, la matriz de 9
      dispositivos y `pruebas/visual` (Panel › Entrega y Horario, el detalle del pedido y el Repartidor suman bloques: cambian sus capturas aprobadas) no corrieron aquí.
      rep2l/app8e/ruta8e no cambian de flujo (prueba y código apagados de fábrica) pero el detalle del Repartidor ya no tiene «Llamar» al cliente. (9n, 14 nov) — **✓ (15 nov):** la confirmación completa del CI 43759335047 (3f99c21: todas las fases, al revés, 9 dispositivos con axe y velocidad, seguridad, build) salió en verde; está en main y en pruebas.
- [x] **→ 9b** · **Íconos que no existen en el sistema:** `"camera"` en app/(app)/n/[id]/Resenas.tsx (de antes de 9n; 9n usaba el mismo y lo cambió a `image`) sale como
      un cuadro vacío. Un guardián que compare cada `icon: "…"` con el mapa de packages/ui/src/ds/core/Icon.js. (9n, 14 nov) — **✓ 9c (15 nov):** «camera» → «image»; con el guardián nuevo **`iconoExiste`** salieron otros cuatro («undo» en Hoy del Super Admin, «download» en Integraciones, «chevronUp» en el panel, «receipt» en el buscador): corregidos; alreves9c.
- [x] **→ 9b** · **alreves8e, caso `permisosMinimos`:** no encuentra su texto en apps/mobile/apps.json (igual que alreves8c; de antes de 9n). (9n, 14 nov) — **✓ (15 nov):** alreves8e y alreves8c pasan enteros (rc 0) con el apps.json de hoy; el ancla ya coincide.

- [x] **→ 9n** · **Visitas (Bienes Raíces y dealer) con las horas de un día especial:** hoy respetan los días cerrados y la temporada (negocio_dia_cerrado, 0160), pero un día especial con OTRAS horas ofrece las de la semana (las horas se arman en SQL). (9n-10, 15 nov) — **✓ (9n-14, 15 nov):** `negocio_rangos_dia` (**0164**) da las horas de cada fecha (cerrado, temporada, día especial con horas propias o la semana) y las visitas (horas y plazo de respuesta) la usan; guardián `calendarioConDiasEspeciales` ampliado (al revés 48/48); vis4ie §10b.
- [x] **→ 9n** · **Lo que no entró en 9n-3 (sigue abierto con su línea de arriba):** Negocios › pestañas Reclamos y Duplicados e «Invitar a reclamar»; Mensaje al dueño, Destacar 7 días y demás acciones del 360° que dependen del panel; pestañas Actividad, Dinero y Comunidad de Usuarios y sus KPI; Catálogo (subcategoría nueva en Publica, mover/fusionar, renombrar, plantillas de horario, placeholders); condiciones de los rangos editables (5f); apelar una suspensión desde «Entrar» (5d); Licencias de las demás categorías en la cola (4ig); «Resolver» / «Resolver y devolver» con el texto del borrador (7g); segmento «Free con N ítems» e insignia Fundadores en la página (9h). No entraron por tiempo de esta pasada, no por una cuenta externa. (9n-3, 14 nov) — **✓ (17 nov, auditada):** cada partida de esta lista tiene su propia línea y está cerrada allí (comprobado una por una). Lo de 9n que sigue abierto va en sus líneas: Staff de la ficha, «Quién tiene licencia aquí», Catálogo (mover/fusionar, plantillas), insignia Fundadores y bandeja de SMS del negocio (esperan diseño); modo solo lectura del equipo y depósito extra del evento privado (esperan decisión); vistas sin repetidos (flag apagado, espera OK con capturas); envío del mercado con el Repartidor (en curso).
## C-005 → C-008 — Ficha nueva del negocio (16 nov)
- [x] **→ 9n** · **Precio anterior tachado en el menú «C» (C-008, «Datos nuevos»):** hecho el 16 nov para **Comida**, sin campo nuevo: el tachado es
      el precio de siempre del plato (`items.price_cents`) cuando una oferta en vivo de Novedades lo baja (`lib/pedir.ts` → `was`; MenuTile y
      MenuItemRow; «Antes» para el lector de pantalla). El negocio no escribe ningún «precio anterior» (descuento falso imposible: guardián
      `precioAntesReal`, alrevesC005 17/17; e2e fic008 1b). Panel y Super Admin: se gestiona desde la oferta en Novedades, como siempre.
- [x] **→ 9n** · **Tachado en Mercado y Tienda:** sus productos no tienen ofertas (Novedades solo enlaza platos de Comida y el cobro de mercado y
      apartado lee `price_cents` sin oferta). Cuando haya ofertas de productos, el tachado sale igual que en Comida. Hoy no se muestra (no se inventa).
      — **✓ (18 nov):** Panel › Novedades › Oferta elige un producto del catálogo (por libra, la oferta es por libra; lo de 21+ no entra: editor,
      servidor y base, **0178**); la ficha del mercado y la Tienda muestran el tachado como Comida y el pedido del mercado (y su sustituto) y el
      apartado cobran `oferta_precio()`. Guardián `ofertaProductoDelServidor` (alrevesOfe9n 15/15); e2e `ofe9n`.
- [ ] **→ 9n** · **Ficha Free nueva (C-007):** el canvas dice que la versión Free no está decidida; los Free siguen con la ficha de siempre.
## C-002 — Página de categoría + Patrocinados (17 nov)
- [x] **→ 9n** · **Patrocinio: devolver lo que no se usó.** Hoy «Terminar antes» y «Cancelar reserva» no devuelven nada (lo dice la pantalla) y el Super
      Admin termina sin devolver (Soporte lo hace a mano). Si Henry prefiere devolver la parte no usada (o toda la reserva que no empezó), va por
      `pasarela.devolver` con su fila en el libro (sponsorship_payments solo inserción: una fila de devolución) y la conciliación la lee. — **✓ (17 nov):**
      **0175**: la base decide cuánto al terminar (`patrocinio_devolucion`: reserva que no empezó = todo; terminar antes de tiempo = días enteros sin
      usar en proporción) y lo escribe una vez en el patrocinio; `devolverPatrocinio` va por `pasarela.devolver` (llave `pat-dev-…`, una por patrocinio)
      y deja UNA fila 'devolucion' en el libro (índice único, nunca más que lo cobrado, solo inserción), la auditoría y el aviso ES/EN; el barrido la
      reintenta (`devolverPendientes`); la conciliación lee las devoluciones. «Cancelar reserva» devuelve todo; Super Admin › Terminar con «Devolver lo
      que no se usó · $X» (marcado de entrada) o «No devolver»; «Terminar antes» de uno activo sigue sin devolver (REVISION). Guardián
      `patrocinioDelServidor` ampliado (alrevesC002 41/41); pat002 86 ✓.
- [x] **→ 9n** · **Patrocinio con 3-D Secure:** si el banco pide confirmar al comprar, hoy se suelta el intento y se pide otra tarjeta. Falta la hoja del
      banco (useVerificacion, como «Volver a Pro») y, en la renovación sola, el enlace para confirmar (hoy termina y avisa). — **✓ (17 nov):** la compra
      en sesión se retiene con la verificación a nombre de quien paga; el panel abre la hoja del banco (`c.ver` = useVerificacion) y vuelve a mandar lo
      mismo con la misma clave; se captura al guardar el patrocinio (si algo falla, se suelta). La renovación sola termina y su aviso lleva al panel
      para comprar otro y confirmarlo ahí (no hay página «confirmar para renovar»: al confirmar habría que volver a revisar el puesto; REVISION).
      pat002 §6 (3184: «No fui yo» no cobra; confirmar = un cobro).
- [x] **→ 9n** · **Patrocinio de eventos (C-003):** — **✓ C-003 (17 nov):** 0174 (`event_sponsorships`), Panel › Eventos › Patrocinar, la vitrina de Eventos y el grupo Eventos del Super Admin. Antes: la tabla del libro (`sponsorship_payments.kind`), las cifras y `entroPatrocinado` ya aceptan «evento»;
      falta 0174 (`event_sponsorships`) y sus pantallas.
- [ ] **→ 9n** · **Comida sin «Tipo de lugar»:** el diseño D dibuja la pestaña «TIPO DE LUGAR»; las pestañas salen de las filas del Catálogo y Comida solo
      tiene «Por país» y los antojos. Agregar la fila en Super Admin › Catálogo (contenido; no es código) si Henry la quiere.
- [ ] **→ 9b** · **C-002 en la corrida completa:** en local (Chromium) pasaron pat002 (55 ✓), cat1m, fie4u, mapa y an1n. No llegan a la página de
      categoría en local, por cosas de antes de C-002: noc4a (la fila «anoche» depende de la hora del día: falla en su paso 1), adm4ig (la base local no
      deriva «sinssn» de rentas-hazleton-latino en su punto de partida), rec1j y vid001 (subir fotos o video: sin almacén de medios local, 503), fic4id
      (ver la línea de abajo) y com5c (Comunidad › «CONVERSACIÓN», paso 5; su parte de /c/comida pasó). Lo de la categoría que esas pruebas miran
      se comprobó a mano: «Se acabó por hoy» y el cover de esta noche salen en la caja HOY. Safari/iPad, la matriz de 9 dispositivos y estas
      pruebas van en la corrida completa al terminar C-003. Las capturas aprobadas de `pruebas/visual` de la página de categoría cambian (diseño D).
      **21 nov:** sus pruebas de punta a punta pasaron todas (0 ✗) en la confirmación 44856657972 (21 nov; registros leídos por Haiku, decidido por Fable), también en el ancho de iPad. Lo que no
      cubre el CI: la comparación visual de esas pantallas (no están entre las 6 capturas aprobadas) y, en 0175, el contrato contra Stripe real.
- [x] **Privacidad (falsa alarma, revisado 17 nov):** en local, fic4id vio «857 N Laurel St» en el HTML de cuartos-dona-mary. Viene de la
      información de depuración que React solo manda con `next dev` (`env`, `stack`, `owner` con los datos internos del componente); el build
      de producción no la manda y fic4id pasa en CI (regresión completa). La ficha ya devuelve `direccion: null` cuando el negocio trabaja desde casa.
- [x] **→ 9n** · **Vistas del patrocinio sin el equipo del negocio:** «entraron» ya no cuenta al dueño ni a su equipo; las vistas sí (la fila se cuenta
      al mostrarse, sin mirar quién es miembro, para no sumar una consulta por página). Si molesta, se excluye en `patrocinio_vistas`. — **✓ (17 nov):**
      `patrocinio_vistas` (0175) descuenta al dueño y su equipo con un solo `not exists` sobre business_members en la misma consulta de la tanda (sin
      N+1; el guardián lo vigila). pat002 y pat003: el dueño mira su vitrina y no suma.
## C-003 — Página de Eventos por días + Patrocinados de eventos (17 nov)
- [ ] **→ 9n** · **Caritas de quién va en la tarjeta del evento:** el diseño las dibuja; hoy la tarjeta dice «N VAN». Mostrar caras de quien hizo
      RSVP o compró es un dato personal: falta decidir el permiso (por ejemplo, solo amigos o quien activó «mostrar que voy»).
- [x] **→ 9n** · **Patrocinio de evento: devolver lo que no se usó** si el evento se cancela (hoy termina solo, avisa y no devuelve; Soporte a mano).
      Igual que C-002: `pasarela.devolver` con su fila en `sponsorship_payments`. — **✓ (17 nov):** el barrido termina el de un evento cancelado con
      'sin_usar' (la pausa no cuenta como usada) y devuelve por la misma caja que C-002; el aviso de evento cancelado ya no manda a Soporte.
      Reserva cancelada y Super Admin › Terminar, como en C-002. pat003 §6–8.
- [x] **→ 9n** · **Patrocinio de evento con 3-D Secure:** misma pieza pendiente que C-002 (hoy pide otra tarjeta). — **✓ (17 nov):** la misma hoja del
      banco en Eventos › Patrocinar. pat003 §9.
- [x] **→ 9n** · **Evento oculto / módulo apagado con patrocinio vivo:** no sale en la vitrina pero el patrocinio sigue corriendo; decidir si se pausa
      y se alarga, o se termina solo. — **✓ (17 nov):** se pausa (decisión AB: lo reversible; REVISION). 0175: `paused_at`/`paused_secs`/
      `extended_secs`; el barrido pausa lo de un evento sin fecha visible que sigue por venir, no lo vence, y al volver lo sigue alargado lo que duró
      la pausa si cabe (puestos con candado, siguiente patrocinio del evento, fin del evento; la base lo revisa al mover el fin); lo que no cupo se
      devuelve al terminar. La vitrina, las vistas y «entraron» no cuentan lo pausado; EN PAUSA en el panel y en el Super Admin; avisos ES/EN.
      Guardián `patrocinioEventoDelServidor` ampliado (alrevesC003 41/41); pat003 §8 (pat003 entera 101 ✓ en local).
- [ ] **→ 9b** · **0175 (devoluciones, 3-D Secure, pausa) en la corrida completa:** en local (Chromium, `next dev`) pasaron pat002 (86 ✓), pat003
      (101 ✓), alrevesC002 (41/41), alrevesC003 (41/41), tipos y guardianes. Falta la confirmación completa del CI (Safari/iPad, 9 dispositivos,
      `pruebas/visual`: la hoja del banco del patrocinio y EN PAUSA son pantallas nuevas sin captura aprobada) y la prueba de contrato contra
      Stripe de verdad (`/v1/refunds` con `payment_intent` de un cobro de la plataforma, y la retención con 3-D Secure + captura) en el sandbox con llave.
      (17 nov)
      **21 nov:** sus pruebas de punta a punta pasaron todas (0 ✗) en la confirmación 44856657972 (21 nov; registros leídos por Haiku, decidido por Fable), también en el ancho de iPad. Lo que no
      cubre el CI: la comparación visual de esas pantallas (no están entre las 6 capturas aprobadas) y, en 0175, el contrato contra Stripe real.
- [ ] **→ 9b** · **C-003 en la corrida completa:** en local (Chromium, `next dev`) pasaron pat003 (66 ✓), pat002 (55 ✓), alrevesC003 (28/28) y
      alrevesC002 (20/20). evt6b-6c y evt6f se pasaron al calendario: sus partes de /eventos pasaron (evt6b-6c 68 ✓, evt6f 43 ✓), pero ninguna de las
      dos llegó al final en local por cosas de fuera de C-003: publicar desde el editor pide subir el cartel (sin almacén de medios local, 503),
      y el servidor de desarrollo se reinició por memoria o tardó más de 30 s en compilar /admin/eventos/{id}. Van enteras en la corrida completa
      con Safari/iPad y los 9 dispositivos; `pruebas/visual` no tiene capturas aprobadas de Eventos.
      **21 nov:** sus pruebas de punta a punta pasaron todas (0 ✗) en la confirmación 44856657972 (21 nov; registros leídos por Haiku, decidido por Fable), también en el ancho de iPad. Lo que no
      cubre el CI: la comparación visual de esas pantallas (no están entre las 6 capturas aprobadas) y, en 0175, el contrato contra Stripe real.
- [x] **→ 9b** · **Anchos (4), después de C-001 → C-003 (CI 43996571745):** — **✓ (17 nov):** arreglados en las pruebas (esperas de Safari, copias escondidas del iPad, UA de iOS) y en vivo (vec9m: el panel se pone al día al conectarse); CI 44028911097 + 44045893242 + 44051353861 en verde en los tres anchos. Solo queda dir9m en el iPad (línea de abajo). escritorio 1024 sin rojos propios; Safari falla en iPhone SE
      (silla3d, app8a, inm4ib, noc4d, pan9n2) y en iPad (silla3d, app8a, app8e, ayu4z, tra4y, dir9m). silla3d, app8a y dir9m ya venían de antes;
      los demás son nuevos en esta corrida y hay que ver uno por uno si son de la prueba (esperas de Safari) o de la pantalla.
- [ ] **→ 9b** · **dir9m en el iPad (WebKit), Anchos (4):** el ratón de las pruebas no arrastra el mapa del pin en el iPad (sí en el SE y en
      Chromium a tamaño iPad: ahí pasa todo, «muy lejos» incluido) y, moviéndolo con las flechas, el pin se ve movido pero al guardar llega sin
      pin (el servidor guarda el punto de la dirección). Mirarlo en un iPad real (REVISION · «Pin en el iPad»): si pasa con el dedo, es la
      prueba; si no, es la pantalla. La prueba ya usa el mapa VISIBLE (había dos copias) y dice dónde quedó.
      **21 nov:** `dir9m` pasó 7 de 7 en la confirmación 44856657972 (21 nov; registros leídos por Haiku, decidido por Fable), incluido el ancho de iPad. Queda probarlo en un iPad de verdad.
- [x] **→ 9b** · **merc9n en Safari (SE e iPad), Anchos (6):** — **✓ 18 nov:** en la web, si el GPS se calla dos intervalos, el repartidor pide una lectura fresca (`lib/nativo/ruta.ts`); merc9n en verde en el SE y el iPad (CI 44229046199). Queda mirarlo en un iPhone real (REVISION). la ubicación del repartidor en el envío del mercado. En el WebKit de las pruebas la página
      manda UNA lectura (de hace 31 s, después de empezar la ruta) que la base rechaza (`rejected_n = 1`) y después el emulador no da más lecturas
      aunque la prueba mueve el GPS cada 2 s; en Chromium pasa y en app8e (repartidor de comida) Safari sí sube posiciones. Diagnóstico en la salida
      de merc9n («· la página … · envíos … · pista»). Se mira a mano en un iPhone de verdad (REVISION «Ubicación del repartidor en el iPhone»).
- [x] **→ 9n** · **Auditoría en la misma transacción que el cambio (acciones del panel):** `app/panel/acciones-puerta.ts` (y otras acciones del panel)
      guardan el cambio y DESPUÉS escriben la auditoría en otra consulta: si la segunda falla, el cambio queda sin su renglón. evt6g lo cazó como
      carrera (17 nov). Revisar la clase (acciones del panel que tocan permisos, dinero o reglas) y pasar la auditoría a la misma transacción, con
      su guardián. **Hecho (18 nov):** los 19 acciones-*.ts del panel con auditoría suelta (104 acciones) dejan su renglón con el cliente de la
      transacción del cambio: tx() en la acción, `enTx`/cliente para lib simple (puerta) y `alGuardar`/`txAuditada` (lib/db.ts) cuando lib cobra,
      devuelve o avisa fuera de la base; también lib (pedir reseña, patrocinios con `null`, barrido de colas) y el simulador de Cobros. Guardián
      `auditoriaEnLaTransaccion` (alreves9n22 10/10). Payloads iguales salvo `eventos.cancelar`/`eventos.fecha.cancelar`: `por_devolver` en vez de
      `devueltas`/`pendientes` (las devoluciones corren después en lotes; su avance está en `event_cancellations`).
- [x] **→ 9t** · **Botones que no caben a 320 px o con letra grande (fuera de la ficha):** la revisión local del 19 nov (pruebas/lib/caben.cjs contra
      Inicio, Negocios, Buscar, Eventos, Comunidad, Ciudad, Entrar) vio, solo a 320 o con letra grande en 320: el campo «Buscar en Hazleton» del
      encabezado (142 px en 130), tarjetas del riel de Inicio que pasan su caja por 7–40 px, «Entrar con mi teléfono» (251 en 244) y una fila de
      Buscar. A 375 y 390 con letra normal, nada. Pasar `botonesQueNoCaben` a esas pantallas a 320 en la corrida de anchos y acomodarlas. (19 nov) — _19 nov (después): con las filas de Buscar que se encogen (grid minmax(0,1fr)) y el área de toque, la misma revisión (botón contra su caja, sin contar los rieles que se desplazan) en Inicio, Negocios, Buscar, Eventos, Comunidad, Ciudad, Entrar, dos fichas y Mi cuenta, a 320/375/390 con letra normal y grande: ninguno se sale y ninguna página se mueve de lado. Lo de antes eran falsos (el logo y enlaces medidos por scrollWidth) y la fila de Buscar (arreglada). bus9t y fic005 lo siguen mirando._


## Confirmación del 20 nov (44734711575) — lo que quedó anotado
- [ ] **→ 9t** · **La foto que llega vacía desde WebKit (causa de fondo):** el iPhone SE del CI mandó una foto normal y el servidor contestó «No
      llegó la foto» (400). Mitigado (la app reintenta una vez con la original, `subidaReintenta`) y el servidor registra qué recibió
      (`[subida] sin archivo: …`). Falta la causa: leer ese registro en la próxima corrida que lo repita y la prueba del fundador desde un
      iPhone de verdad en el sandbox (REVISION). Si es solo del WebKit de pruebas, se anota y se cierra. (20 nov)
- [x] **→ 9t** · **Auditoría en otra transacción (misma clase que `evtCancelarAdmin`, ya arreglada):** `devolverTx`, `conciliarOtraVez` y
      `app/admin/acciones-planes.ts` escriben su renglón de auditoría aparte, después del cambio. Pasarlos a la transacción del cambio y
      extender `auditoriaDelAdminConElCambio`. (20 nov)
      **Hecho (20 nov):** cada acción le pasa su auditoría (`alGuardar`) a la función de lib, que la escribe en la transacción que anota el
      cambio en la base; la pasarela va antes y fuera. `devolverTx` → `devolverOperacion` → `devolverPago`: un renglón por cada cobro devuelto,
      con el insert de `refunds` (un reintento no re-audita lo ya devuelto). `conciliarOtraVez` → `conciliarDia`: con la corrida
      (`after.corrida`). Planes: `extenderPrueba`, `darCortesia`, `quitarCortesia`, `anularSuscripcion` (con `canceled_admin`) y
      `reintentarCobro` (la decisión y su auditoría en UNA transacción antes de cobrar: ahora queda auditado aunque el banco rechace). Por clase,
      también Colas › Ayuda con monto (`decidirSop`: el dinero que sale queda como `transacciones.devolver` con la devolución) y Colas ›
      Disputas (`responderDisputa`/`aceptarDisputa`: sus dos escrituras sueltas pasan a una transacción con la auditoría; antes se saltaba en
      silencio si el caso ya no estaba abierto). Guardián `auditoriaDelAdminConElCambio` extendido; 18 casos nuevos en `alreves9tcarrera`;
      `din9k` exige un renglón «conciliacion.correr» de la corrida sin esperar.
- [x] **→ 9t** · **Devolución: la pasarela antes que cualquier renglón en la base** (`lib/cobros.ts › devolverPago`): si el proceso muere entre
      el «sí» de Stripe y la transacción, el dinero salió sin `refunds` ni auditoría hasta que alguien repita con la MISMA llave (la pantalla
      puede generar otra) o la conciliación lo marque (devolución que falta en el libro). Arreglo de verdad: dos pasos como los boletos (6d),
      `refunds` «pending» con la auditoría en la base ANTES de llamar a Stripe y cerrar en otra transacción; toca a todos los que llaman a
      `devolverPago`. (20 nov)
      **Hecho (21 nov):** `devolverPago` = `anotarDevolucionPago` (con el cobro bloqueado: la fila 'pending' con su llave, el tope de la base y la
      auditoría de quien decide, en una transacción) + `ejecutarDevolucionPago` (la pasarela con la MISMA llave; el «sí» se cierra en otra
      transacción, una vez: `where status = 'pending'`; un «no» la deja 'failed' con su saldo y su llave libres —la fila guarda la original con
      «~fallida-<id>»—; sin respuesta sigue 'pending' y la acción dice «en camino»). `barrerDevolucionesPago` (barrido central) termina las
      pendientes con su llave mientras Stripe la recuerda (23 h) y después alerta (`refund_stuck`) para resolverla a mano; un «no» en el barrido
      también alerta. Otra devolución del mismo cobro con otra llave espera a que termine la que va en camino. El cierre toma lo devuelto del
      libro (`greatest` con la suma de lo hecho): si el webhook `charge.refunded` llegó antes, no se cuenta dos veces. Hacia fuera, los que llaman
      siguen igual (`{ ok }`/`{ ok: false, msg }`, más `enCamino`); Soporte no da por fallida una devolución en camino y la ayuda de la cita no
      reabre la solicitud. Sin migración. Guardián `devolucionEnDosPasos` (al revés `alreves9tdinero`); prueba `din9t` (base + pasarela de mentira).
- [x] **→ 9t** · **Colas › Ayuda con monto (`decidirSop`): devolución y cierre del caso en dos transacciones.** Si el caso ya se decidió en
      otra pestaña, el dinero sale (ya auditado) pero `help_requests.refunded_cents` no lo suma y la acción dice «Este caso ya se decidió».
      Pasarlo al patrón de `support_refunds` (intención con su llave antes de Stripe, cierre después). (20 nov)
      **Hecho (21 nov):** tres pasos. (1) Con el caso bloqueado y abierto: la devolución 'pending' con la llave DEL CASO (`sop-q<caso>`, no la del
      toque) y «transacciones.devolver», en una transacción; (2) la pasarela; (3) con el caso bloqueado otra vez, el cierre suma lo que de verdad
      salió (la devolución del caso, hecha), una vez. Dos pestañas a la vez: una devolución; la otra «Este caso ya se decidió». Si el proceso muere
      entre (1) y (3), el barrido termina el dinero y decidir otra vez usa ESA devolución (otro monto se rechaza y dice cuál salió). `din9t` § 2.
- [x] **→ 9t** · **Planes › Anular con cobro fallido:** la auditoría entra con `canceled_admin`, pero el paso a Free (`aFree`) va aparte y
      puede no ocurrir (una verificación del banco que ya pasó completa el período: sigue Pro con «anuló» en la auditoría). Y las ramas
      activa/prueba no miran `rowCount` (en una carrera queda `canceled_admin` sin cambio). Decidir y avisar en la misma acción. (20 nov)
      **Hecho (21 nov):** Anular va con el candado del plan (el del barrido que cobra; si lo tiene otro: «El plan se está procesando…», nada
      cambia), relee la fila y cada rama cambia con su estado en el `where` y mira `rowCount` (si cambió: «El plan cambió mientras tanto», sin
      auditoría). Con cobro fallido, primero la pasarela: si la verificación del banco ya pasó, el período queda pagado y la acción lo dice sin
      anular; si no, Free + `canceled_admin` + `ended` + la auditoría en UNA transacción. Por clase: el candado del plan se tomaba y se soltaba por
      el pool (`db().query`: el desbloqueo podía ir por otra conexión y dejarlo tomado para siempre) → `conCandado` en una conexión, y `procesar`
      relee la fila con el candado; los cambios del dueño (Pasar a Free, Deshacer, Seguir con Pro) con su estado en el `where`. Guardianes
      `estadoEnElWhere` y `candadoEnSuConexion`; `din9t` § 3.
- [x] **→ 9t** · **Disputas: `responderDisputa`/`aceptarDisputa` actualizan `disputes` sin mirar su estado** (`where id = $1`): un webhook que
      cerró la disputa entre la lectura y la escritura queda pisado. Añadir el estado esperado al `where` y decir «ya cambió». (20 nov)
      **Hecho (21 nov):** las dos con el estado esperado en el `where`. Si cambió: no se escribe nada de la disputa, la acción dice «La disputa
      cambió mientras tanto (ahora: …)» y la auditoría entra igual con lo que se mandó a Stripe y el estado que encontró. El webhook de la propia
      acción vale sin pisarlo (responder: ya «en revisión» sin respuesta anotada → se anota la respuesta; aceptar: ya «perdida»). `din9t` § 4.
      **Por clase (21 nov):** lo que no se arregló aquí va en las líneas de abajo («Dinero por clase, 21 nov»).
- [x] **→ 9t** · **Dinero por clase, 21 nov (auditoría de la pasarela antes que la base y de estados sin el anterior en el `where`):**
      (1) `lib/boletos-despues.ts › ejecutarDevolucion` cierra con `refunded_cents = refunded_cents + $2`: si el webhook `charge.refunded` llegó antes
      (lo que pasa cuando el barrido cierra minutos después), el cobro cuenta dos veces lo devuelto (y puede chocar con el `check`). Pasarlo al cierre
      de `cerrarDevolucionPago` (lo devuelto sale del libro). (2) Boletos (`barrerDevolucionesBoletos`, sin tope de tiempo) y patrocinios
      (`devolverPendientes`, 30 días) reintentan con la misma llave más allá de las 24 h en que Stripe la recuerda: si el «sí» se perdió y el
      barrido no corrió en un día, podría devolver dos veces. Tope de 23 h y alerta, como `barrerDevolucionesPago`. (3) Ayuda de la cita
      (`responderAyudaCita`, el negocio devuelve): la devolución va sin la auditoría en su transacción (la del negocio entra después) y, si queda
      en camino, `help_requests.refunded_cents` no la suma cuando el barrido la termina; la llave es la del toque (`ayb-<clave>`). Pasarla a la del
      caso y al patrón de `decidirSop`. (4) Soporte (`resolverYDevolver`): con la devolución en camino, la fila de `support_refunds` queda pendiente
      y el caso abierto hasta que alguien vuelva a tocar (el barrido termina el dinero, no el caso). (5) `pagosPausar` (Negocio 360° › Dinero) llama
      a Stripe antes de anotar: si el proceso muere en medio, Stripe queda en pausa y la base no (repetir lo arregla). (6) `registrarPeriodo`
      (cobro de Pro) pone `status = 'active'` sin mirar el anterior: fuera del candado (Volver a Pro desde Free) podría pisar una cortesía puesta en
      ese segundo. (7) La alerta `refund_stuck` de una devolución que quedó fallida en el barrido ofrece «Resolver a mano», que contesta «Ya no está
      pendiente» (correcto, pero la pantalla debería no ofrecerlo). (8) El webhook no escucha `charge.refund.updated` (una devolución que Stripe da
      por fallida días después). (9) Una disputa que el banco cerró (webhook) deja su caso abierto en Colas. (21 nov)
      **Hecho (21 nov, rama dinero-9t2; migración 0198):** (1) el cierre de boletos toma lo devuelto del libro con `devueltoDelLibro` (la misma
      consulta que `cerrarDevolucionPago`, en lib/cobros): el webhook antes del cierre ya no cuenta dos veces ni choca con el check. (2) `HORAS_LLAVE`
      (23 h) es una sola para todas las devoluciones: `ejecutarDevolucionPago`, `ejecutarDevolucion` (boletos) y `devolverPatrocinio` no llaman a la
      pasarela con una llave más vieja (tampoco un segundo toque de Colas o Soporte); los barridos de boletos y patrocinios reintentan solo dentro de
      ese tiempo y después alertan (`refund_stuck`, una vez). (3) `responderAyudaCita`: la respuesta, la devolución con la llave DEL CASO
      (`ayb-h<solicitud>-p<cobro>`, `anotarDevolucionOperacion`) y la auditoría del negocio en UNA transacción; la pasarela después;
      `help_requests.refunded_cents` lo suma el cierre de cada devolución (`cerrarDelCaso`, en la transacción del 'done'), una vez, la cierre la
      acción o el barrido (también lo aceptado por la persona, `ayc-`). (4) Soporte: la fila de `support_refunds` y la devolución se anotan juntas
      con la auditoría; el cierre de la devolución cierra la fila y el caso (`cerrarCasoDevuelto`: «Te devolvimos», lo devuelto, resuelto, auditoría
      del sistema) una vez; con la devolución en camino, la respuesta queda como nota interna y sale al cerrarse; un «no» deja la fila fallida en la
      misma transacción. (5) `pagosPausar`: la decisión, `payouts_sync_at` y la auditoría antes de Stripe; `aplicarPausaEnStripe` y el barrido
      `sincronizarPausas` piden a Stripe lo que dice la base hasta que coincidan (limpian la marca solo si la decisión no cambió). (6)
      `registrarPeriodo` con el estado leído en el `where` y `rowCount`; si cambió (una cortesía en ese segundo), el cobro queda en el historial sin
      aplicar y alerta `charge_unapplied`; por clase, `aFree` y `fallo` del barrido también con su estado en el `where`. (7) «Resolver a mano» solo
      si la devolución (o reversión) sigue pendiente y Stripe ya la intentó (lo calcula `alertasDinero` del estado de hoy; sin tocar la pantalla).
      (8) El webhook (con su firma) escucha `charge.refund.updated`: la devolución hecha que Stripe da por fallida queda 'failed' una vez, el saldo
      vuelve al cobro desde el libro, la solicitud o el caso restan lo que habían sumado y alerta `refund_failed`. (9) `cerrarDisputa`: con la
      disputa cerrada por el banco, su caso abierto en Colas se cierra en la misma transacción, una vez, con auditoría `disputa.cerrada_banco`
      (quién: «sistema»). Guardianes `llaveSoloUnDia`, `casoSeCierraConSuDevolucion`, `intencionAntesDeStripe`, `alertaSoloConCaminoReal`,
      `webhookDevolucionFallida`, `disputaCierraSuCaso` (y `devolucionEnDosPasos`, `estadoEnElWhere`, `devolucionUnaVez`, `soporteDevolverConTope`
      al día); al revés `alreves9tdinero`; prueba `din9t2` (base + pasarela de mentira + webhook firmado).
- [x] **→ 9t** · **Dinero por clase, 21 nov · lo que quedó (encontrado al cerrar la línea de arriba):** (a) `lib/evt-liquidacion.ts ›
      repararLiquidaciones` → `pagarUna` (transferencia al organizador) y `ejecutarReversion` reintentan con la MISMA llave sin tope de tiempo: pasadas
      24 h, Stripe podría transferir o revertir dos veces. Tope de 23 h y alerta, como las devoluciones (falta un tipo de alerta para transferencias en
      camino). (b) `lib/suscripcion.ts › cobrarPeriodo` cobra antes de anotar (se apoya en la llave del cobro: si el barrido no vuelve a pasar en 24 h,
      otro intento podría cobrar otra vez); la conciliación lo vería. (c) `refunds_a_mano` (0141) exige `attempts >= 1`: una devolución que murió
      antes de su primer intento y pasó 23 h alerta, pero no se puede «Resolver a mano» (la alerta queda informativa); decidir si la base lo permite.
      (d) Una devolución de boletos que Stripe da por fallida después (charge.refund.updated) deja los boletos 'refunded' y
      `event_cancellations.refunded_cents` sin restar; la alerta lo dice, falta el camino (¿reponer el boleto o devolver otra vez?). (e) Al conectar
      Stripe de verdad, el endpoint del webhook debe suscribirse también a `charge.refund.updated` (hoy no hay lista escrita de eventos en el repo).
      (f) `responderAyudaCita` con un «no» de Stripe vuelve a abrir la solicitud aunque otra parte de esa devolución ya haya salido (lo que salió
      cuenta y no sale dos veces, pero la persona ve la solicitud abierta otra vez). (21 nov)
      **Hecho (21 nov, rama dinero-9t3; migración 0199) — a, b, c, d, f; e a medias (la lista está escrita; suscribir el endpoint es al conectar):**
      (a) La intención de la transferencia es el paso a 'paying' (paying_at); `pagarUna` y `ejecutarReversion` no llaman a Stripe con una llave de más de
      `HORAS_LLAVE` (23 h, la de lib/cobros) y `repararLiquidaciones` reintenta solo dentro de ese tiempo; pasado, alerta `transfer_stuck` (nueva) o
      `transfer_reversal_stuck`, una vez. (b) `subscription_charges` (0199): la intención del cobro de Pro (llave, monto, tarjeta y período fijos) y la
      auditoría del dueño en UNA transacción ANTES de la pasarela (`anotarCobro`); la pasarela con esa llave (`terminarCobro`); el cierre ('done' + el
      período + «cobrado», y «volvió a Pro» si venía de Free) en otra, una vez (`registrarPeriodo`). Sin respuesta de Stripe ya no es «cobro fallido»
      (antes subía el intento: el siguiente iba con OTRA llave y podía cobrar dos veces): queda en camino y lo terminan `procesar` o el barrido nuevo
      `barrerCobrosPro` (también los de «Volver a Pro») con la misma llave; pasadas 23 h, alerta `charge_stuck` (nueva) y nunca otro cobro. La base: una
      intención en camino por negocio y un solo cobro hecho por período. (c) `dinero_a_mano` (0199, reemplaza la de 0141): también lo que lleva 23 h
      anotado sin intentos, nunca antes; `alertasDinero` ofrece «Resolver a mano» con la misma regla. (d) `devolucionFallidaEnStripe` con boletos: en la
      misma transacción la cancelación del evento resta lo devuelto (`evtcx-…`) y `evt_liq_calc` (0199) deja de contar la comisión cedida de una devolución
      fallida; los boletos siguen devueltos (nada se repone ni se devuelve solo) y la alerta dice orden, quién pagó, códigos y titulares. (e) La lista de
      eventos del webhook al principio de `route.ts` y en `docs/ayuda/admin-conciliacion.md` («Los eventos del webhook», ES/EN). (f) `responderAyudaCita`
      manda todas las partes y mira el libro: reabre solo si nada salió ni va en camino; si algo salió, la respuesta se queda, `offer_cents` = lo que salió
      + lo que va en camino y el negocio lee cuánto salió y cuánto no. Guardianes `cobroProAnotadoAntes`, `manoTrasLaLlave`, `boletoFallidoCoherente`,
      `ayudaNoReabreConDinero`, `webhookEventosEscritos` (y `llaveSoloUnDia`, `alertaSoloConCaminoReal`, `devolucionEnDosPasos`, `estadoEnElWhere`,
      `alertasDelDinero` al día); al revés `alreves9tdinero` (72/72); prueba `din9t3` (base + pasarela de mentira; 12 defectos inyectados la ponen roja).
      `din9t3` cazó además que una intención pendiente de un período ya cobrado llegaba a Stripe (la base solo la frenaba al cerrar, con el dinero ya
      cobrado): `anotarCobro` y `terminarCobro` lo impiden antes de la pasarela. Lo que quedó, en la línea de abajo.
- [x] **→ 9t** · **Dinero por clase, 21 nov · lo que quedó de 9t3 (21 nov):** (1) **(e) al conectar Stripe de verdad:** suscribir el endpoint del
      webhook a los 14 eventos de la lista (`docs/ayuda/admin-conciliacion.md › Los eventos del webhook`), también «eventos de cuentas conectadas» (los
      `payout.*`). (2) **Sin camino para cerrar `transfer_stuck` y `charge_stuck`:** la alerta es informativa. Una transferencia que Stripe sí hizo queda
      'paying' (falta anotar el `transfer_id` hallado en Stripe y pasarla a 'paid', con nota y auditoría); un cobro de Pro en camino de más de 23 h deja al
      negocio con el plan como estaba (sigue con Pro si lo tenía) y bloquea otro cobro hasta que alguien decida «se cobró» (cerrar con el `pi`) o «no se
      cobró» (dejarla fallida). Camino: «Resolver a mano» de `notaAlerta` con esas dos salidas, en `lib/dinero-alertas.ts` y `app/admin/Planes.tsx`. (3)
      **Devolver otra vez unos boletos** (alerta `refund_failed` de boletos): no hay acción. `ticket_refund_lines` es única por boleto (0109) y
      Transacciones › Devolver no acepta órdenes `tickets` (`app/admin/acciones-tx.ts › devolverTx`). Camino: permitir `tickets` en `devolverTx` (cobro
      `full`, `devolverPago`, sin líneas de boletos) o una acción «Devolver otra vez» en la alerta; reponer el boleto, desde Eventos › boletos. Mientras
      tanto, si la fecha todavía no se liquidó, ese dinero cuenta para el organizador el martes (lo que se devuelva después se descuenta como ajuste). (4)
      **Por clase, la pasarela antes de anotar o con una llave por intento** (no arreglado aquí): `lib/planes.ts › cobrarPeriodo` (`cobrarFuera`, llave
      `plan-<sub>-a<intentos>`: un «sin respuesta» cuenta como rechazo, sube el contador de intentos y el siguiente cobro va con OTRA llave — podría cobrar
      dos veces el mismo período); `lib/rentas.ts` (un día más: `renta-<id>-dia<n>-a<intentos>`; al recoger: `renta-<id>-renta-a<n>`; tarde:
      `renta-<id>-tarde`, sin tope de 23 h); `lib/patrocinio.ts › cobrar` fuera de sesión (`cobrarDirecto` antes de guardar el período). Mismo patrón que
      `subscription_charges`. (5) `din9t3` corrió aquí contra una base aislada; en el CI, la primera vez con la confirmación. (21 nov)
      **Hecho (4) (21 nov, rama dinero-9t4; migración 0202):** una tabla para los tres (`offsession_charges`) y un módulo (`lib/cobro-fuera.ts`:
      `anotarCobro` / `terminarCobro` / `marcarHecho` / `noAplica` / `barrerCobrosFuera`): la intención (llave, monto, comisión, tarjeta y a qué corresponde)
      en una transacción ANTES de la pasarela; «mandada» (`sent_at`) antes de la llamada; la pasarela con ESA llave; el cierre una vez en otra transacción.
      Sin respuesta = en camino (no rechazo); el barrido central (`cobrosFuera`) la termina con la misma llave dentro de 23 h y después alerta
      `offsession_stuck` (nueva) una vez; lo que salió cuando ya no aplicaba queda en el libro y alerta `offsession_unapplied` (nueva). La base: una en
      camino por objeto, un cobro hecho por propósito (período del plan, «recoger», «dia-N», «tarde», «renovacion»), nada se borra. Planes: la llave es
      `plan-<sub>-<período>-i<k>` (k sube solo tras un «no» del banco). Rentas: recoger (con el depósito retenido con la llave de la intención y la auditoría
      del negocio en su transacción), un día más y los días tarde (anotados en la transacción de la devolución); un cobro en camino no deja cancelar ni
      vencer el apartado. Patrocinio: `cobrar` fuera de sesión (negocios y eventos: `vencerUno` y `vencerUnoEvt`): en camino no termina ni avisa; la
      renovación ya mandada se termina con su monto sin volver a mirar puesto ni tarjeta. Guardián `cobroFueraAnotadoAntes` (por clase: ningún
      `cobrarFuera`/`cobrarDirecto` fuera de los dos `terminarCobro`); al revés `alreves9tdinero` (98/98); prueba `din9t4` (base + pasarela de mentira, 41
      comprobaciones; 13 defectos inyectados la ponen roja). Pro sigue con su tabla (0199): mismo patrón, dos tablas; unificarlas no se hizo.
      **Cerrada (21 nov, 9t8, contrastada con el código):** (2) hecho en 9t5 (`consulta-pasarela.ts`: `charge_stuck`/`transfer_stuck` se le preguntan a Stripe y se cierran por su flujo); (4) hecho en 9t4 (`cobro-fuera.ts`); (5) hecho (CI y la revisión de Fable de 9t6). Siguen abiertos y pasan a «Dinero por clase: lo que queda después de 9t8»: (1) espera a Stripe de verdad; (3) devolver otra vez unos boletos (se puede construir).
- [x] **→ 9t** · **Cobros fuera de sesión, lo que quedó de 9t4 (21 nov):** (1) **Sin camino para cerrar `offsession_stuck`** (igual que `charge_stuck`,
      punto (2) de arriba): una intención de más de 23 h queda en camino para siempre y **bloquea los cobros siguientes de ese objeto** (un plan del Hogar
      con una así sigue con sus visitas sin cobrar los meses siguientes; una renta apartada no se puede cancelar ni vence). Falta la acción del equipo
      «se cobró» (cerrar con el `pi` de Stripe) / «no se cobró» (dejarla fallida), con nota y auditoría, en `lib/dinero-alertas.ts` y `app/admin/Planes.tsx`.
      (2) **Pro: «nunca mandada» = `attempts = 0`** (`lib/suscripcion.ts › terminarCobro`, `periodo_ya_cobrado`): los intentos suben DESPUÉS de la
      respuesta; si el proceso muere entre el cobro y esa escritura, una intención de un período ya cobrado se da por fallida aunque Stripe la cobrara.
      `offsession_charges` lo resuelve con `sent_at` antes de la llamada; Pro debería hacer lo mismo (o pasar a `offsession_charges`). (3) **Por clase,
      retenciones (no cobros) con el «sin respuesta» como «no»:** `lib/rentas.ts › barrerRentas` (renovar el depósito, `renta-renov-<pago>`) y
      `lib/estimados.ts` (renovar lo retenido, `renov-<pago>`): si Stripe no contesta, se da por «el banco ya no deja», se suelta la vieja y se le avisa al
      negocio, aunque Stripe pudo crear la retención nueva (queda suelta hasta 7 días; la conciliación la ve como «retención suelta»). No cobra dos veces,
      pero el aviso es falso. (4) **«Un día más» sin llave por toque:** dos toques seguidos (el segundo después de que el primero terminó) son dos días,
      como antes; a la vez, uno. `rentaAccion` no manda una clave del toque. (5) `din9t4` no recorre la renovación de un patrocinio de evento (`vencerUnoEvt`
      es la misma forma que `vencerUno`: la cubren el guardián, el al revés y `pat003` en el CI). (6) `din9t4` corrió aquí contra una base aislada; las
      pruebas de punta a punta que tocan estos flujos (`plan4f`, `renta4f`, `pat002`, `pat003`) no se corrieron aquí: las corre el CI. (21 nov)
      **Hecho (1) y (2) (21 nov, rama dinero-9t5; migración 0203) — y el punto (2) de la línea de arriba (`transfer_stuck`, `charge_stuck`):** el servidor
      le PREGUNTA a la pasarela en vez de que una persona afirme «se cobró / no se cobró». Cada intención (Pro, `offsession_charges`, la transferencia de
      la liquidación) anota su dato buscable (`gateway_ref` = `<tabla>:<id>`) en la MISMA sentencia que «se mandó» (`sent_at`), antes de la llamada y solo la
      primera vez, y lo manda en la metadata (`tl_intencion`). `lib/consulta-pasarela.ts`: `consultar` (la pasarela fuera de transacción; lo que dijo,
      anotado en `gateway_checks`, solo inserción, con la auditoría de quien la pidió) y `veredicto`. La pasarela (`pagos/pasarela.ts`): `buscarCobro`
      (Search API de PaymentIntents por metadata, en la cuenta de la PLATAFORMA, sin `Stripe-Account`: Pro es un cobro directo y los demás son «destination
      charges», el PaymentIntent vive en la plataforma) y `buscarTransferencia` (`/v1/transfers?transfer_group=evt-<evento>` filtrado por metadata, también
      la `settlement` que ya llevaban desde 6e); tres respuestas, nunca un booleano; el simulador igual (metadata en `sim_intents`/`sim_transfers`, tarjetas
      ···· 0404 «no contesta, nada sale» y ···· 0408 «sale y la respuesta se pierde», `TOLATINO_SIM_CONSULTA=caida`). Los barridos (`barrerCobrosPro`,
      `barrerCobrosFuera`, `repararLiquidaciones`) preguntan por lo de más de 23 h (cada 15 min por intención, lo nunca consultado primero) y cierran por el
      MISMO cierre del flujo (`registrarPeriodo`, `cerrarHecho`/`marcarHecho` + el flujo, `cerrarPagada`), una vez: salió → hecha; el banco dijo que no →
      rechazada (lo de un «no»); no está y se mandó con el dato hace 24 h (23 h de la llave + 1 h de margen de la búsqueda) → «nunca llegó»: rechazada sin
      contar como rechazo y el siguiente cobro del objeto sale con otra llave (Pro `-r<n>`; días tarde de una renta, `reanotar`; la transferencia: su llave
      vuelve a valer, `key_from`, mismo monto); en curso / sin respuesta → sigue con su alerta; varios u otro monto → alerta nueva `gateway_review`. La
      alerta se cierra sola (`resuelta_sola`, sin persona) y muestra la última consulta; Super Admin «Preguntar a Stripe ahora» (tx:aprobar, la misma
      función, con auditoría). Pro: `sent_at` (0203, con lo de antes dado por mandado) y `periodo_ya_cobrado` decide con `sent_at is null`. Una renta vieja
      no vuelve a retener el depósito con su llave. Guardián `preguntarALaPasarela` (y lo nuevo de `llaveSoloUnDia`, `cobroProAnotadoAntes`,
      `cobroFueraAnotadoAntes`, `pagoDespuesDelEvento`, `contratoCubreLaPasarela`); al revés `alreves9tdinero` (126/126); prueba `din9t5` (base + pasarela de
      mentira, 51 comprobaciones; un margen saboteado la pone roja).
      **Y del CI de 9t4 (`plan4f` roja):** un cobro fuera de sesión ya HECHO mientras el objeto todavía lo espera era mudo (el plan quedaba atascado: cada
      barrido encontraba «ya» y nunca avanzaba). Ahora: el plan se pone al día (`planes.ts › periodoYaPagado`: el período está pagado, avanza sin otro
      pago, con evento `period_caught_up` y auditoría `plan.periodo_al_dia`, una vez; si ese cobro salió «sin aplicar», no: lo decide el equipo con su
      `offsession_unapplied`); la renta («La recogió» o «un día más» con la renta todavía esperándolo) avisa al equipo (`offsession_unapplied`, una vez) y
      lo dice a quien tocó, sin cambiarse sola; el patrocinio vivo con su renovación ya cobrada termina con su motivo y avisa al equipo. Nunca otro cobro.
      Guardián `yaCobradoNoSeQuedaMudo` + 5 casos al revés + sección 6 de `din9t5`. `plan4f.cjs` no se tocó (lo arregla quien orquesta).
      **Cerrada (21 nov, 9t8, contrastada con el código):** (1) hecho en 9t5; (2) hecho en 9t5 y verificado: `suscripcion.ts › terminarCobro` decide «nunca mandada» con `sent_at is null` (no con `attempts`), `sent_at` se anota en la misma sentencia que el dato antes de la llamada y 0203 dio por mandado lo de antes; no queda ningún camino de Pro ni de `offsession_charges` que decida por `attempts = 0` (grep en `lib/` y en las migraciones 0199–0207); (3) hecho en 9t6 (`renovar-retencion.ts`); (4) **hecho en 9t8:** «Un día más» lleva la clave del toque (`rentas.ts › rentaCliente`: exige un UUID, busca antes el cobro de ESA clave y lo termina por su mismo cierre, la guarda en `detail.toque`; `RentaEstado.tsx` la cambia solo cuando el servidor contestó; índice único `offsession_charges_toque` en 0207; guardián `diaMasConToque`); (5) **hecho en 9t8:** `din9t8 §7` recorre la renovación sola de un patrocinio de evento (`vencerUnoEvt`) con Stripe sin contestar; (6) hecho (Fable corrió `plan4f`, `renta4f`, `pat002`, `pat003` en la revisión de 9t6).
- [x] **→ 9t** · **Preguntarle a la pasarela, lo que quedó de 9t5 (21 nov):** (1) **Retenciones con «sin respuesta» como «no»** (el punto (3) de arriba,
      no hecho): `lib/rentas.ts › barrerRentas` (paso 4, `renta-renov-<pago>`) y `lib/estimados.ts › renovarRetenciones` (`renov-<pago>`) sueltan la
      retención vieja y avisan «el banco ya no deja» aunque Stripe no contestó. Hacerlo bien pide la misma clase que 9t5: no soltar ni avisar con un código
      de `SIN_RESPUESTA`, reintentar con la misma llave solo mientras `held_at + 164 h + 23 h`, mandar `tl_intencion` en la retención nueva y, pasado eso,
      preguntar a la pasarela (`buscarCobro` ya sirve: los PaymentIntents son de la plataforma) antes de soltar o anotar la nueva; su prueba con la base.
      No se hizo a medias. (2) **Pro cobrado dos veces el mismo período** (la consulta encuentra hecho un cobro de un período que ya quedó pagado con otro):
      queda 'pending' con `gateway_review` («devuelve uno»), y mientras siga así a ese negocio no se le cobra Pro (una en camino por negocio). Falta el
      camino para cerrarla (devolver uno y dejar la intención hecha o fallida con su nota). (3) **Varios hallados / otro monto** (`gateway_review`): la
      intención sigue en camino y bloquea al objeto hasta que una persona lo resuelva en Stripe; no hay acción en la alerta para cerrarla con el que vale.
      (4) Las devoluciones y reversiones atascadas (`refund_stuck`, `transfer_reversal_stuck`) no se consultan: siguen con «Resolver a mano». (5) La prueba
      de contrato con stripe-mock (`scripts/contrato-stripe/prueba.cjs`) ya llama a `buscarCobro` y `buscarTransferencia`, pero no se corrió aquí (no hay
      stripe-mock en este entorno): la corre el CI; si su versión no trae `/v1/payment_intents/search`, falla ahí. (6) `din9t5` corrió aquí contra una base
      aislada; `plan4f`, `renta4f`, `pat002` y `pat003` no (las corre el CI). (21 nov)
      **Hecho (1), (2) y (3) (21 nov, rama 9t6; migración 0204):** (1) renovar una retención es una intención (`hold_renewals`, una por retención vieja;
      `lib/renovar-retencion.ts`, la única forma: `rentas.ts › barrerRentas` paso 4 y `estimados.ts › renovarRetenciones` la llaman). Se anota que se manda y
      el dato buscable (`hold_renewals:<id>` → `tl_intencion`) en una sentencia antes de la pasarela. Sin respuesta: no se suelta la vieja ni se avisa; la
      misma llave solo mientras Stripe la recuerda (23 h desde que se mandó) **y** la vieja vive (`old_held_at` + 168 h). Verificado contra el código: se
      renueva a las 164 h, así que la ventana real es de **~4 h**, no `held_at + 164 + 23` (la vieja muere antes de que Stripe olvide la llave). Pasado
      eso, `consultar` (`buscarCobro(ref, { retencion: true })`: `requires_capture` es «hecho») y el cierre con su veredicto, una vez: retenida → la nueva
      anotada y DESPUÉS se suelta la vieja; el banco dijo que no → se suelta y «el banco ya no deja»; nunca llegó (24 h) → se suelta y «no se pudo renovar»
      (plantilla nueva `hold_no_renovada`, sin «tu banco»); en curso / sin respuesta / no hallado antes del margen → sigue y alerta `hold_stuck` (una vez,
      con «Preguntar a Stripe ahora»). Si la vieja dejó de estar retenida (la renta volvió), la nueva que haya salido se suelta (`dropped`;
      `barrerRenovaciones` en el barrido central). (2)(3) «Elegir cuál vale» en `gateway_review` (`lib/revision-pasarela.ts › decidirRevision`, tx:aprobar,
      con nota): el servidor vuelve a preguntar a la pasarela y decide con ESA respuesta (el elegido entre lo hallado, hecho y con el monto; nada en curso);
      una vez por intención (`gateway_reviews`, solo inserción) con la auditoría, la nota de la alerta y la devolución de lo que sobra anotadas en la misma
      transacción; la intención se cierra por el cierre de su flujo, que lee la decisión en `veredicto()` («ninguno» → `devuelto`, sin contar como un «no»
      del banco; Pro cuenta `devuelto` para la llave siguiente `-r<n>`). Lo que sobra: `gateway_refunds` (refund o reversal; una viva por objeto de Stripe),
      con su llave y su `tl_intencion`; sin respuesta sigue en camino (barrido `devolucionesSobra`), pasada la llave se pregunta (`buscarDevolucion`: refunds
      de ese PaymentIntent o reversals de esa transferencia, por su metadata); un «no» alerta `extra_refund_stuck`. Una retención que sobra se suelta. Pro
      cobrado dos veces: solo «ninguno» (se devuelve; el período sigue pagado con el otro; el siguiente se cobra normal). La conciliación cuenta lo devuelto
      de más (`gateway_refunds`) en el libro. Guardianes `retencionRenovadaComoIntencion` y `revisionPreguntaOtraVez` (y lo nuevo de `preguntarALaPasarela`,
      `devolucionEnDosPasos`, `pagoDespuesDelEvento`, `contratoCubreLaPasarela`); al revés `alreves9tdinero` 155/155; prueba `din9t6` (base aislada + pasarela
      de mentira, 44 comprobaciones; 4 defectos inyectados la ponen roja). (4) y (5) siguen abajo; (6) `din9t5`, `din9t4`, `din9t3`, `din9t2`, `din9t`
      corrieron aquí contra una base aislada.
      **Cerrada (21 nov, 9t8, contrastada con el código):** (1)(2)(3) hechos en 9t6; (4) hecho en 9t7 y, la del patrocinio, en 9t8; (5) y (6) hechos (Fable corrió el contrato con stripe-mock y las de punta a punta en la revisión de 9t6).
- [x] **→ 9t** · **Preguntarle a la pasarela, lo que quedó de 9t6 (21 nov):** (1) **`refund_stuck` y `transfer_reversal_stuck` todavía no se le preguntan
      a Stripe** (punto (4) de arriba): siguen con «Resolver a mano». Lo que falta, con la pieza que ya existe: (a) `refunds` y `event_settlement_reversals`
      con `sent_at` y `gateway_ref` (`refunds:<id>`, `event_settlement_reversals:<id>`) anotados en una sentencia antes de `pasarela.devolver` /
      `revertirTransferencia` en `cobros.ts › ejecutarDevolucionPago`, `boletos-despues.ts › ejecutarDevolucion`, `patrocinio.ts › devolverPatrocinio` (su
      tabla) y `evt-liquidacion.ts › ejecutarReversion`, mandando `meta: { tl_intencion }` (la pasarela ya lo acepta desde 9t6); (b) `gateway_checks.subject_kind`
      y `REF` de `buscarDevolucion` con esas tablas, y `veredicto` con ellas en su lista cerrada; (c) el barrido de cada una, pasadas 23 h: `consultar` y el
      cierre por su cierre de siempre (`cerrarDevolucionPago`, el de boletos, el de la reversión) — hecho → hecha una vez; fallido → fallida (lo de un «no»);
      nunca llegó (24 h, con el dato) → fallida «nunca llegó» y otra con otra llave **solo** si lo debido sigue igual (en boletos y patrocinios la base fija
      el monto); varios u otro monto → `gateway_review` (y entonces «Elegir cuál vale» también para devoluciones); (d) «Resolver a mano» sigue, pero antes
      también pregunta a la pasarela (si Stripe dice que salió, no deja). Una devolución anotada antes de 9t6 (sin el dato) nunca se da por «no llegó».
      (2) **`extra_refund_stuck` con un «no» de Stripe:** solo se marca «Resuelta» con la nota (no hay `manual_at` ni «Resolver a mano» para
      `gateway_refunds`). (3) **Transferencias en `gateway_review`:** con otro monto no hay acción (la liquidación sigue en 'paying'); «ninguno» no se ofrece
      (REVISION 9t6 (3)). Tampoco hay decisión para una `gateway_review` de una devolución de lo que sobró (varios para una sola llave). (4) ~~La pantalla de
      «Elegir cuál vale» muestra los ids de la última consulta que contestó; con «varios» no sabe los montos de cada uno (los comprueba el servidor al
      guardar).~~ **Hecho (21 nov, 0205):** `gateway_checks.found` guarda lo hallado con su estado, monto y fecha de creación (`Hallado.creado`), en orden
      de creación y con tope de 20; la hoja muestra «$monto · fecha y hora en la zona de la ciudad · id», el primero arriba, y lo que no se puede elegir
      (otro monto, no salió, en curso, período ya cobrado) como información con su porqué. La decisión sigue volviendo a preguntar (guardián
      `revisionPreguntaOtraVez` ampliado; din9t6 §6, din9t6b §6). Una consulta anterior a 0205 sigue ofreciendo los ids pelados. Más de 20 hallados: la
      hoja muestra los 20 primeros y «Y N más en Stripe». (5) **No corrieron aquí:** la prueba de contrato con stripe-mock (`buscarCobro(…, { retencion })`, `buscarDevolucion` refund y reversal: la
      corre el CI; si su stripe-mock no trae `GET /v1/refunds?payment_intent=` con metadata o `/v1/transfers/{id}/reversals`, falla ahí); las de punta a punta
      con el servidor (`renov4d` —la renovación de estimados por el panel, ahora por `renovarRetencion`—, `renta4f`, `plan4f`, `pat002`, `pat003`) y la
      captura de «Elegir cuál vale» (el servidor de `:3100` es de quien orquesta); Semgrep (no está instalado aquí). El simulador ya ensaya «sin respuesta» en
      la renovación (`···· 0404`/`0408` con `fuera`) y en la devolución de lo que sobró (`TOLATINO_SIM_DEVOLVER=caida`), pero ninguna prueba lo recorre
      todavía (din9t6 usa una pasarela de mentira). (21 nov)
      **Revisión de quien orquesta (Fable, 21 nov) sobre lo fusionado (66a2be0):** corrió lo de (5): contrato con stripe-mock en local (la misma
      imagen del CI): OK, con `buscarCobro` de retención, refunds por `payment_intent` y reversals; Semgrep 0 hallazgos; tipos; guardianes;
      `alreves9tdinero` 155/155; y contra el servidor local con la 0204 aplicada: `din9t6 din9t5 din9t4 din9t3 din9t2 din9t din9k din9n4 renov4d
      renta4f plan4f pat002 pat003 pro4l avi9l est4d`, 16/16 (844 ✓). Leídos la migración, `renovar-retencion.ts`, `revision-pasarela.ts`, `veredicto`,
      `elegibles`, la acción del admin y los cambios de `rentas`/`estimados`/`pasarela`. **Anotado para arreglar (no bloquea el sandbox):**
      (6) ~~una renovación que se cierra por la consulta guarda el pago nuevo sin marca ni últimos 4 de la tarjeta~~ **hecho (21 nov):** toma los de
      la retención vieja (misma tarjeta); `din9t6` lo comprueba (45 ✓; con el código anterior, ✗); (7) entre que la tarjeta suelta la retención vieja (168 h) y el «nunca llegó» (24 h después de mandar), si Stripe dice «no hallado»
      el libro sigue diciendo «retenido» y a nadie se le avisa hasta 20 h después: como ya no se reintenta con esa llave, el «nunca llegó» de una
      renovación podría darse mucho antes (decisión de plazo: REVISION 9t6); (8) «Elegir cuál vale» y «Preguntar a Stripe ahora» no tenían prueba
      de navegador: encargada (`din9t6b`).
      **Hecho (1) y (2) (21 nov, rama 9t7, migración 0206), salvo el patrocinio:** (a) `refunds` y `event_settlement_reversals` con `sent_at`, `gateway_ref`,
      `key_from` y `key_n`; anotados en una sentencia antes de la pasarela, con `tl_intencion`, en `cobros.ts › ejecutarDevolucionPago`,
      `boletos-despues.ts › ejecutarDevolucion` y `evt-liquidacion.ts › ejecutarReversion` (grep de `pasarela.devolver` / `revertirTransferencia` en
      `apps/web`: esos tres, `revision-pasarela.ts › ejecutarDevolucionSobra` (ya de 9t6) y `patrocinio.ts › devolverPatrocinio`, que queda abajo). Lo de
      antes de 0206 se dio por mandado sin el dato (nunca «no llegó»). (b) `gateway_checks`/`buscarDevolucion`/`veredicto` con esas tablas. (c) El barrido
      (`lib/devolucion-consulta.ts › preguntarViejas`, `evt-liquidacion.ts › resolverReversion`) pregunta pasadas 23 h, cada 15 min: hecha → su cierre
      (`cerrarDevolucionPago`, `cerrarDevolucionBoletos`, `cerrarReversion`); fallida → `fallarDevolucionPago` / `fallarDevolucionBoletos` y alerta
      `refund_failed`; nunca llegó → **la misma** fila vuelve a valer con otra llave (`llaveDe`: `<idem>-r<n>`) si lo debido sigue igual (cobro cobrado, sin
      disputa, con saldo), si no, fallida «nunca llegó»; varias → `gateway_review` con «Elegir cuál vale» solo «vale» (también para `gateway_refunds`; la base
      lo impone); otro monto → sin «Elegir», la alerta dice resolverla a mano. (d) «Resolver a mano» pregunta antes (`antesDeAMano`). (2) `extra_refund_stuck`
      tiene «Resolver a mano» (`gateway_refunds.manual_*`, también sobre una fallida). Guardián `devolucionPreguntaALaPasarela` (al revés `alreves9t7`
      19/19); `din9t7` 39/39 contra base aislada. (3) Transferencias en `gateway_review` con otro monto o «ninguno»: **sigue igual** (no se tocó).
      **Cerrada (21 nov, 9t8, contrastada con el código):** (1) hecho en 9t7 y, el patrocinio, en 9t8; (2) hecho en 9t7; (4) hecho (0205); (5) hecho (revisión de Fable); (6) y (8) hechos. Pasan a «Dinero por clase: lo que queda después de 9t8»: (3) transferencias en `gateway_review` con otro monto o «ninguno» (espera la decisión del fundador, REVISION 9t6 (3)); (7) el plazo del «nunca llegó» de una renovación de retención (decisión del fundador, REVISION 9t6).
- [x] **→ 9t** · **Preguntarle a la pasarela, lo que quedó de 9t7 (21 nov):** (1) **La devolución de lo no usado de un patrocinio**
      (`patrocinio.ts › devolverPatrocinio`) sigue como antes: no hay fila de intención antes de la pasarela (el patrocinio guarda `refund_cents` y el libro
      `sponsorship_payments` se escribe DESPUÉS del «sí»), así que no se manda con `tl_intencion`, no se pregunta pasadas 23 h (alerta `refund_stuck`
      `pat-dev-<tipo>-<id>`, solo «Resuelta», sin «Resolver a mano»). El guardián `devolucionPreguntaALaPasarela` la nombra como la única pendiente. Plan:
      tabla `sponsorship_refunds` (una viva por `(kind, ref_id)`, estados pending/done/failed, `sent_at`/`gateway_ref`/`key_from`/`key_n`/`manual_*`),
      anotada en la transacción que termina el patrocinio; `devolverPatrocinio` marca y manda con `tl_intencion`; el cierre inserta la fila `devolucion` del
      libro y marca la intención en UNA transacción; `buscarDevolucion` con `sponsorship_refunds:<id>`; el barrido pregunta como `preguntarViejas`; la
      alerta con subject numérico y «Resolver a mano» por `antesDeAMano`. Ojo: un «no» hoy no deja fallida (reintenta hasta 23 h): definir qué es fallida.
      (2) **No corrieron aquí:** las pruebas de navegador (`din9t6b` y la hoja nueva de «Resolver a mano»), Semgrep (no está instalado; las dos
      interpolaciones nuevas en `notaAlerta` salen de listas cerradas: `${t}` y `${est}`), y las de punta a punta con servidor que tocan devoluciones
      (`sop7b`, boletos, `pat002/003`). (3) **Carrera conocida, de antes:** si una persona resuelve a mano justo mientras el barrido la está mandando (en la
      ventana), la marca puede llegar después de `sent_at` y antes de la respuesta de Stripe; `antesDeAMano` pregunta a Stripe pero un objeto recién creado
      puede no verse aún. Mitigación posible: que el trigger `dinero_a_mano` no deje marcar con `sent_at` en los últimos minutos. (21 nov)
      **Revisión de quien orquesta (Fable, 21 nov) sobre lo fusionado (5257f25):** leídos la migración 0206 y `lib/devolucion-consulta.ts`; tipos;
      guardianes; Semgrep 0 hallazgos (también las dos interpolaciones de `notaAlerta`); `alreves9t7` 19/19, `alreves9tdinero` 161/161, `alreves6d`
      42/42; contrato con stripe-mock (la imagen del CI): OK; y contra el servidor local con la 0206 aplicada: `din9t7 din9t6 din9t6b din9t5 din9t4
      din9t3 din9t2 din9t din9k sop7b pat002 pat003 evt6d evt6e evt6f evt6i lay4r res4s ana9g renta4f plan4f`, 21/21 (1297 ✓). La hoja nueva de
      «Resolver a mano» y «Preguntar a Stripe ahora» en devoluciones no tenían prueba de navegador: encargada (`din9t7b`). Un encargo corrió una
      vez `din9t` contra la base local de quien orquesta por error (se cayó en la primera consulta; pudo dejar un usuario, un negocio y una
      operación de prueba): sin efecto fuera de esa base de pruebas.
      **Cerrada (21 nov, 9t8; migración 0207):** (1) **hecho:** la devolución de lo no usado de un patrocinio (negocios y eventos) es una intención (`sponsorship_refunds`, una por patrocinio) que la BASE anota en la transacción que decide `refund_cents` (trigger `sponsorship_refunds_anotar`); `patrocinio.ts › ejecutarDevolucionPat` anota `sent_at` y `gateway_ref` en una sentencia antes de la pasarela y manda `tl_intencion`; el «sí» cierra una vez (intención hecha, fila 'devolucion' del libro y auditoría en una transacción); sin respuesta, la misma llave dentro de 23 h; pasada la llave, `resolverDevolucionPat` (barrido, «Preguntar a Stripe ahora», «Elegir cuál vale» solo «vale») y «Resolver a mano» por `antesDeAMano`; «nunca llegó» vuelve a valer con otra llave (`llaveDe`). **«Fallida»** = un «no» de Stripe (al mandarla o en la consulta): queda fallida, no se reintenta sola y alerta `refund_stuck` con sujeto `sponsorship_refunds:<id>` (con «Resolver a mano», también sobre una fallida); decisión anotada en REVISION «Dinero, octava tanda» (1). Lo de antes: las devueltas pasaron como 'done'; las pendientes, mandadas sin el dato y con su fecha de fin (nunca «no llegó»); sus alertas `pat-dev-…` se cerraron solas. El guardián `devolucionPreguntaALaPasarela` ya no tiene excepciones; guardián nuevo `patrocinioDevolucionPregunta` (al revés `alreves9t8`); `din9t8`. (2) hecho (Fable corrió `din9t6b`, `din9t7b`, Semgrep, `sop7b`, `pat002`, `pat003`). Pasa a la línea de abajo: (3) la carrera de «Resolver a mano» mientras el barrido la manda (se puede construir).
- [ ] **→ 9t** · **Barridos por clase: lo que quedó de 9t9 (21 nov).** 9t9 (Opus lo escribió, Fable lo revisó; migración 0208) dejó los 31 barridos de
      DINERO con cada elemento por su cuenta (`lib/barrido-uno.ts`: el que falla queda en el registro y en `system_jobs` como «N de M fallaron
      (ids)», los demás corren) y sin topes que dejen gente fuera (orden justo, por tandas, y `barrerPlanes` elige solo lo que toca hoy en la
      ciudad de cada plan); guardián `barridoUnoPorUno`, `alreves9t9` 17/17, `din9t9` 20 ✓. **Queda:** (1) **los barridos que NO son de dinero**
      con la misma clase. Con tope sin orden: puertaAbre, eventoPrivado (devuelve dinero), bolRecordatorios, evtAforo, compaRetencion, llaves,
      datosArchivosVencer, llavesVencen, respaldosVigilar, temasResenas, esperaMesas, fotosAyudaPurga. Con bucle por elemento sin el ayudante:
      soporte, compaRespuestasAuto, compaCanales, push, errores, beta, tiendas, reportes, datosPurga, salud, despliegues, mantenimientoAviso,
      campanas, verificaciones (3-D Secure: dinero), avisoApertura, vacantes, ofertas, fotosEntrega, colasTomado, fotosSinEnviar, fotosVariantes,
      fotosRevision, fotosPrivadas, ayudaDevuelto, repartoSolo. (2) `layaway.repararPlanes` libera el abono de un apartado en `change_proposed`
      (el código solo excluye `pending`; choca con la regla `reparaVivas`): decidir y arreglar. (3) `boletos.vencerApartados`: una autorización
      que Stripe no suelta nunca sube `pay_attempts` y queda primera para siempre; con más de 50 así tapa a las demás. (4) `EXPLAIN` de
      `TOCA_PLAN` con 1M de planes (no se midió). (5) **Cambio de comportamiento a decidir (REVISION 9t9):** antes el barrido volvía a crear cada
      minuto la cita de la próxima visita de un plan aunque el negocio la hubiera cancelado; ahora solo si el plan cambió en el último día o al
      abrir su página. Y «Saltar la próxima» no crea la visita siguiente: depende del barrido. (6) `evt-liquidacion.revertirDeudas`: dentro de un
      organizador las reversiones recién anotadas van en bucle sin aislar (si una lanza, la termina `repararLiquidaciones`). (7) `din9t9` no se
      corrió contra el código de antes (que caza el fallo se sabe por el guardián y por `alreves9t9`). (8) `create index` de la 0208 sin
      `concurrently`: bien con la base vacía de hoy; con datos, las migraciones de índices en tablas grandes van aparte (→ 9o). (21 nov)
      _hecho (27 nov, Opus):_ **(1), primera tanda** (los de «tope sin orden»): puertaAbre, eventoPrivado, bolRecordatorios, evtAforo, llaves,
      datosArchivosVencer, llavesVencen, respaldosVigilar, temasResenas, esperaMesas y fotosAyudaPurga toman en orden estable (lo más viejo o lo más
      cercano primero) y recorren con `lib/barrido-uno.ts` (porTandas sin repetir lo visto donde un elemento puede seguir tocando: puerta, devoluciones del
      evento privado, archivos de datos, mesas, fotos de la ayuda); `llaves.purgarRetos` es una sola sentencia (solo ganó su orden); «¿ya se avisó?» de
      llaves y respaldos pasó de `limit 1` a `exists`. **Se cazó de paso:** los avisos de Eventos llenaban la tajada (500 / 200) también con lo ya mandado
      (el `on conflict` descarta DESPUÉS del tope): con más de 500 ya mandados, los nuevos no salían nunca; ahora eligen solo lo que falta.
      **Cambia de conducta:** las tareas que antes tragaban el error (fotosAyudaPurga `catch → continue`, esperaMesas `.catch(() => 0)`, las devoluciones
      del evento privado `.catch(() => undefined)`) ahora salen fallidas en Sistema › Tareas diciendo cuál; al abrir la pantalla de un evento privado, un
      elemento que falla ya no rompe la pantalla (antes sí, si fallaba el renglón): queda en el registro y lo reporta el barrido de cada minuto.
      **(6)** `revertirDeudas`: cada reversión recién anotada de un organizador por su cuenta (`B.cada`), la excepción del guardián se quitó.
      **(4)** medido con 1 M de planes (`scripts/carga/planes-1m.mjs`, nueva parte «planes» de la carga): con el tope de UTC + 1 entraban ~100 mil
      candidatos y el plan recorría TODAS las citas (`operations`) en secuencial, ~0,76 s por tanda. No faltaba un índice (todos se usaban): el tope
      pasó a ser el día más adelantado de las ciudades y los candidatos van como lista (`= any(array(…))`): ~12 ms sin JIT, p95 72 ms con el JIT de
      fábrica (~25 ms de compilar), ningún recorrido secuencial; al empezar el día (1 de cada 30 activos cobra hoy, ~33 mil candidatos) p95 0,35–0,39 s por
      tanda (presupuesto 500 ms). Sin migración (la 0229 no hizo falta). Guardián `barridoUnoPorUno` con la lista ND y TOCA_PLAN nuevo;
      `alreves9t9` 33/33; `pruebas/e2e/barr9t9b.cjs` (27 ✓: en cada barrido convertido un elemento falla y los demás siguen; contra el código de antes
      falla 20). **Queda:** (1) los de «bucle por elemento sin el ayudante» (la lista de arriba, sin tocar) y **compaRetencion** (`lib/compa/purga.ts`:
      se dejó para no pisar el trabajo de El Compa); (2) y (5) esperan al fundador; (3), (7), (8) como estaban; lo de TOCA_PLAN al empezar el día con
      1 M de planes (0,35–0,39 s × hasta 20 tandas por minuto) se puede bajar llevando el día de la ciudad a cada rama de los candidatos si hace falta. La
      parte «planes» de la carga no corrió en el CI todavía (aquí, en una base desechable aparte).
      _hecho (27 nov, Opus, 2ª tanda):_ **(1), los de «bucle por elemento sin el ayudante» y compaRetencion**, los 26: soporte, compaRespuestasAuto,
      compaCanales, compaRetencion, push, errores, beta, tiendas, reportes, datosPurga, despliegues, mantenimientoAviso, campanas, **verificaciones**
      (3-D Secure: suelta dinero; por tandas de 200, cada pi una vez por corrida), avisoApertura, vacantes, ofertas, fotosEntrega, fotosSinEnviar,
      fotosVariantes, fotosRevision, fotosPrivadas, ayudaDevuelto y repartoSolo recorren cada elemento con `lib/barrido-uno.ts` (orden estable con su tope;
      `porTandas` sin repetir lo visto donde uno que falla sigue tocando: compaRetencion, reportes, datosPurga, campanas, verificaciones, las cinco de fotos;
      en reportes, datosPurga y campanas con el mismo tope de mandados por corrida que antes; en las de fotos, dentro del mismo tope de tiempo). salud
      (medirSalud) y colasTomado (soltarTomados) escriben en UNA sentencia (sin bucle). Los pasos de después del bucle (purgas, tokens, pedidos, jti, retirar
      anuncios) corren aunque un elemento falle. Guardián `barridoUnoPorUno` (lista ND +26; el tope «limit ${CONSTANTE}» ahora también pide orden: así salió
      la tajada sin orden de los reportes de fotos); `alreves9t9` 61/61; `pruebas/e2e/barr9t9b.cjs` 82 ✓ (antes 27; 24 casos nuevos). Sin migración (ningún orden nuevo
      pide índice). **Cambia de conducta (salen fallidas en Sistema › Tareas diciendo cuál, donde antes se tragaba o se contaba en silencio):**
      fotosEntrega y fotosSinEnviar (`try/catch → continue`), fotosVariantes y fotosPrivadas (contaban «fallos» y la tarea salía bien), fotosRevision
      (`.catch(() => "nada")`), compaRespuestasAuto (el barrido llama al turno directo: contestarAuto se lo tragaba; la acción del cliente sigue igual),
      y los avisos que ya no llevan `.catch` porque el elemento ya quedó anotado (ofertas vencidas al negocio, «Me lo devolvieron» recordatorio y cierre,
      recordatorio de los programados del reparto). Un reporte programado con una pestaña que ya no existe sale fallido cada vuelta (antes se saltaba
      en silencio para siempre y ocupaba la tajada). Una foto privada ilegible queda sin variantes ('{}', como las públicas) en vez de reintentarse cada
      minuto. Las campañas de una ciudad de noche ya no ocupan la tajada de 5 (las de otras ciudades salen). **Queda:** los bucles de la misma clase
      DENTRO de ayudantes que no son la función del barrido: `push/cola.resolver` (SMS de respaldo de lo resuelto), `crecimiento/campanas.enviarLote` (SMS
      por persona), `tiendas/tuberia.revisarTestflight` (por build; ya traga lo de Apple y aplaza) y `fotos-privadas.moverAPrivada` (variantes tras mover);
      `ciudades/aviso.lote` sí se convirtió (las personas ya reclamadas). (2) y (5) esperan al fundador; (3), (7), (8) como estaban.
- [x] **→ 9t** · **Dinero por clase: lo que queda después de 9t8 (21 nov):** lo que de verdad sigue abierto de las líneas de 9t3–9t7 (cerradas arriba).
      **Se puede construir:** (a) **devolver otra vez unos boletos** desde su alerta `refund_failed` (9t3 (3)): `ticket_refund_lines` es única por boleto
      y Transacciones › Devolver no acepta órdenes `tickets`; camino: permitir `tickets` en `app/admin/acciones-tx.ts › devolverTx` (cobro `full`,
      `devolverPago`, sin líneas de boletos) o una acción en la alerta. (b) **La carrera de «Resolver a mano»** mientras el barrido la manda (9t7 (3)):
      `antesDeAMano` pregunta, pero un objeto recién creado puede no verse aún; mitigación: que la base no deje marcar a mano en los minutos siguientes a
      un envío (hoy `sent_at` es solo el primero: haría falta anotar el último envío). (c) **No se corrieron aquí** (sin el servidor de `:3100`): las de
      punta a punta con servidor que tocan lo de 9t8 (`renta4f` —la pantalla de la renta ahora manda la clave del toque—, `pat002`, `pat003`), una prueba de
      navegador de la alerta de una devolución de patrocinio (como `din9t7b`) y Semgrep (las consultas nuevas no interpolan texto; la tabla de `notaAlerta`
      sale de la lista cerrada). (d) La alerta de una devolución de patrocinio que primero quedó «sin respuesta» y después Stripe dio por fallida conserva
      su texto de «sin respuesta» (`money_alerts` es de una vez); la fila muestra lo último que dijo Stripe y ofrece «Resolver a mano».
      **Espera a Stripe de verdad:** (e) suscribir el endpoint del webhook a los 14 eventos (también de cuentas conectadas) (9t3 (1)); (f) confirmar con la
      cuenta real que `GET /v1/refunds?payment_intent=` devuelve la metadata de una devolución de la plataforma (la del patrocinio): stripe-mock lo valida
      contra la especificación, no contra datos reales.
      **Espera una decisión del fundador:** (g) transferencias al organizador en `gateway_review` con otro monto, y «ninguno vale» para una transferencia
      (9t6 (3), REVISION 9t6 (3)); (h) el plazo del «nunca llegó» de una renovación de retención (9t6 (7)); (i) lo decidido en 9t8 sin preguntar (REVISION
      «Dinero, octava tanda»: una devolución de patrocinio fallida no se reintenta sola; no se le avisa al negocio cuando falla). (21 nov)
      **22 nov, hechos (a), (b), (c) y (d) (migración 0209); sigue abierta por (e)–(i):** (a) «Devolver otra vez» desde la alerta `refund_failed`: una sola por fallida (índice único, trigger `refunds_otra_vez` con candado sobre la fallida), mismo cobro y monto, nunca más de lo cobrado (`refunds_tope`), auditoría antes de Stripe; (b) `last_sent_at` y `dinero_envio_reciente`: no se marca a mano en los 10 minutos siguientes a un envío; (c) corridas en local sobre base nueva `din9t10` (44), `din9t10b` (18, nueva, de navegador), `din9t6b`, `din9t7b`, `din9t9`, `renta4f`, `pat002`, `pat003`; Semgrep sin hallazgos; (d) `sponsorship_refunds.failed_at` y la fila dice lo último de Stripe. Guardianes `manoTrasEnvioReciente` y `devolverOtraVezUnaVez` (`alreves9tdin0209`, 33). **Sin probar con datos:** «Devolver otra vez» con el pago del martes ya hecho al organizador (sale como deuda por `evt_liq_deuda`) y con un boleto transferido. **Decisiones tomadas sin preguntar (REVISION):** 10 minutos de espera; si la de otra vez falla, la de antes se reabre a nombre de quien la pidió; si el cobro ya no alcanza no se devuelve un monto parcial.
      **2 dic, cerrada (migración 0266; revisión de Fable de d20d5a8; corrida contra una base nueva):** (a)–(d) siguen hechos (0209). Lo que había quedado
      «sin probar con datos» destapó un hueco y se cerró con la opción segura (REVISION «El martes espera una devolución de boletos fallida»): (j) **el martes
      del organizador espera** mientras una fecha tenga una devolución de boletos que Stripe dio por fallida y nadie resolvió (`evt_liq_fallidas`; trigger
      `event_settlements_fallidas`: la base no deja pasar a 'paying'; `liquidar` la retiene con `hold_kind` 'devolucion', motivo ES/EN en el panel del
      organizador —sin culpa— y en Super Admin › Liquidaciones, y la suelta sola). Caso: fecha cancelada, devolución total fallida antes del martes → antes se
      pagaba el neto entero de un evento que no ocurrió. **«Devuelta por fuera»** en la alerta `refund_failed` (`refunds.outside_*`, trigger
      `refunds_por_fuera`: una vez, solo la última de la cadena, nunca con «otra vez» en ningún sentido, con quién, nota y auditoría; nada se borra):
      `evt_liq_calc` la cuenta como devuelta con su comisión cedida, así que el organizador la debe igual (deuda → `revertirDeudas`); la persona ya no la ve
      «fallida» (`devolucionesDe`). `din9t10` 68/68 con la liquidación REAL: parte 6 (con la fallida sin resolver `liquidar` NO paga y la base tampoco;
      devuelta otra vez, paga sin ese dinero; fallida después del martes: sin deuda ni reversión), parte 7 (boleto transferido con devolución PARCIAL: la
      comisión cedida vuelve a contar una vez, 1800), parte 8 («Devuelta por fuera»: cuenta en el libro, una sola marca con dos personas a la vez, cierra la
      alerta, suelta el martes; con el martes ya pagado entero, deuda 1700 y una sola reversión —`revs().length`—; en una cadena, solo la última).
      Guardián nuevo `martesMiraFallidas` (la clase: un pago al organizador que no mira las devoluciones fallidas; nada más pasa a 'paying' ni transfiere
      fuera de `liquidar`/`pagarUna`) con `alreves9tdin0266` (21 casos); `devolverOtraVezUnaVez` lee la `evt_liq_calc` de la 0266; `alreves9tdinero` apunta
      su caso de `evt_liq_calc` a la definición vigente (`archivoUltimaFn`). Ayuda: `panel-eventos-cobros`, `admin-eventos-y-boletos`, `admin-conciliacion`.
      **Revisión de Fable de 4481db6 (misma 0266, aún sin aplicar en `main`):** LA regla de «sin resolver» es una (`evt_liq_fallida_abierta`: el martes, la
      alerta y la pantalla); «Resuelta» a secas ya no cierra una de boletos sin resolver (`notaAlerta` lo rechaza y Planes no lo ofrece; una marcada antes
      conserva sus dos caminos); «Soltar» no suelta una retención 'devolucion' (sale sola); la carrera de `liquidar` (la base frena 'paying') se retiene y no
      tumba la tarea `evtLiquidar`; una disputa perdida o aceptada por al menos lo que falló la resuelve el banco (`refunds.chargeback_*`, trigger
      `disputes_devuelve_fallidas`, AuditEntry de sistema, nunca cambia; sin marca falsa de «por fuera»; la alerta se cierra sola diciéndolo); una retención
      'devolucion' de más de `evt_devolucion_alerta_dias` (Configuración › Eventos, 14) sale en el Inicio del Super Admin y en rojo en su alerta.
      `din9t10` 83/83 sobre base nueva (parte 9; con cada arreglo quitado, su comprobación cae); guardián `martesMiraFallidas` ampliado; al revés: alreves9tdin0266 36/36, alreves9tdin0209 33/33, alreves9tdinero 161/161, alreves9t9 61/61, alrevesEquipoNegocio 355/355.
      Lo que no se decide aquí (a quién pagar si la persona no aparece; retener solo lo de la fallida) va a las decisiones de abajo, (k) y (l).
      **Revisión de Fable de 35dc2bf (misma 0266):** lo del banco va por SUMA (`refunds_al_banco`: de la más vieja a la más nueva mientras lo ya resuelto
      por el banco en ese cobro + la fila no pase de sus disputas perdidas o aceptadas; con el candado del cobro) y en los dos órdenes (también al pasar la
      devolución a 'failed': trigger `refunds_fallida_al_banco`); una disputa cerrada no cambia de estado en la base (`disputes_terminal`); el Inicio cuenta
      solo las ciudades de quien mira. `din9t10` 88/88 sobre base nueva (parte 9 (f) disputa → fallida, (g) 5000 con dos de 2000 y una disputa de 2000 → una);
      al revés: alreves9tdin0266 43/43, alreves9tdin0209 33/33, alreves9tdinero 161/161, alreves9t9 61/61, alrevesEquipoNegocio 355/355.
      **No hecho aquí:** la captura en teléfono y computadora y la prueba de navegador (línea de abajo). Lo de Stripe real y las decisiones, en las otras. (2 dic)
- [x] **→ 9t** · **«Devuelta por fuera» y el martes retenido por una devolución fallida: la captura y la prueba de navegador (2 dic, 0266):** captura a 390
      y en computadora de Super Admin › Planes › Ingresos › Alertas con «Devuelta por fuera · $X» (y su hoja) y sin «Resuelta», con «retiene el pago del
      organizador desde hace N días» (y en rojo pasado el plazo), de Liquidaciones con «Una devolución de boletos falló y no se ha resuelto», del Inicio con
      «PAGO RETENIDO POR UNA DEVOLUCIÓN» y del panel del organizador con la fecha RETENIDA y su motivo; ampliar `din9t10b` (navegador) con el botón y con la
      falta de «Resuelta». No se hizo en la revisión de 4481db6: no había disco para construir la app junto a las pruebas al revés. (2 dic)
      **✓ (3 dic):** `din9t10b` parte 5 (58 comprobaciones, en verde dos veces seguidas contra la app construida): con el barrido REAL queda RETENIDA por
      «devolucion» una fecha cancelada con su devolución de boletos fallida; el panel del organizador (Cobros › PAGOS DE EVENTOS), Super Admin › Liquidaciones
      («Una devolución de boletos falló y no se ha resuelto») y la alerta (Planes › Ingresos › Alertas: «retiene el pago del organizador desde hace N días»,
      «LLEVA MUCHO» pasados los 14, «Devuelta por fuera» y sin «Resuelta»; el Inicio con «PAGO RETENIDO POR UNA DEVOLUCIÓN») dicen lo que toca; la hoja no guarda
      sin nota; al guardar queda marcada por fuera (con quién y la nota, sigue «fallida», UNA auditoría), la alerta se cierra y el barrido siguiente suelta y
      paga el martes (Liquidaciones y Cobros ya sin RETENIDA). Capturas a 390 y 1360 `d9t10b-ret-*` (alerta, hoja, Liquidaciones, panel, Inicio, sueltas).
      Nota: el botón dice «Devuelta por fuera» a secas (el monto va en el título de la fila y de la hoja: «Devuelta por fuera · $X»); la fila de Liquidaciones
      retenida por «devolucion» sigue ofreciendo «Retener» (no «Soltar», correcto), sin desborde en ninguna pantalla.
- [x] **→ 9t** · **Dinero (después de abrir): una disputa que nace en el mismo instante en que alguien marca «Devuelta por fuera» (2 dic, 0266, revisiones
      de Fable de 35dc2bf, d46aac2 y c6b39c6) — cerrado el 3 dic:** quien cambia una devolución toma el cobro antes que la devolución, el orden de
      `refunds_al_banco`: `fallarDevolucionPago`, `cerrarDevolucionPago` y `devolucionFallidaEnStripe` (estos dos, después del
      candado de su caso: el de Soporte `tk-` y la solicitud de Ayuda con la cita `ayb-h`, que quien la anota toma antes del cobro; `ayc-` y `sop-q` anotan
      sin tomar la solicitud, y se toma igual), `cerrarDevolucionBoletos`, `fallarDevolucionBoletos`, «Devolver otra vez» (`anotarDevolucionPago`) y
      «Devuelta por fuera» (`devueltaPorFuera`). El de «por fuera» choca con el alta de una disputa (la FK `disputes.payment_id` → `payments` toma FOR KEY
      SHARE): la disputa que entra a la vez espera, o la marca la ve y se rechaza. Si el banco llega mientras una marca espera su fila, la salta sin error.
      Guardián martesMiraFallidas; `din9t10` parte 10. Lo que no cambia: si la persona abre la disputa DESPUÉS de que se le pagó por fuera, el banco le
      devuelve otra vez y el equipo lo pelea en la respuesta a la disputa con la nota de por fuera.
- [ ] **→ 9t** · **Dinero (después de abrir): una disputa sin cobro no frena «Devuelta por fuera» (3 dic, revisión de Fable de c6b39c6; anterior a 0266):**
      `registrarDisputa` anota `payment_id` nulo cuando no encuentra el cobro por su `payment_intent` (llegó antes, o es de otra cuenta). Esa disputa no la
      ve `refunds_por_fuera` (0266, que mira `d.payment_id = old.payment_id`) ni `refunds_al_banco`: con una abierta así, «Devuelta por fuera» se deja y,
      si se pierde, a la persona le llega dos veces. Arreglo: unir la disputa a su cobro cuando aparece (por `stripe_payment_intent`) y que la alerta de
      disputas sin cobro salga al equipo de dinero. (3 dic)
- [x] **→ 9t** · **Dinero (después de abrir): el webhook de Stripe que falla no se vuelve a procesar (3 dic, revisión de Fable de ce1ad99; anterior a 0266)
      — cerrado el 3 dic (0267, revisión de Fable de 546e024):** `app/api/stripe/webhook/route.ts` anotaba el evento con `on conflict (id) do nothing` y,
      si ya existía, respondía 200 «repetido» sin mirar `processed_at`: si aplicarlo fallaba (o el proceso moría entre anotarlo y aplicarlo), el
      reintento de Stripe recibía 200 y el evento no se aplicaba NUNCA (una devolución que Stripe dio por fallida, una disputa, un cobro confirmado por
      el banco). Ahora la ruta solo verifica la firma y llama a `lib/stripe-eventos.ts › procesarEvento`, que lo anota y lo **reclama** con un update
      atómico (`stripe_events.claimed_at`, `attempts`; sin procesar y sin reclamo, o con uno de más de 5 minutos: un proceso que murió). Sin reclamo,
      200 solo si ya está procesado; si otra entrega lo está aplicando, 409; si aplicar falla, suelta el reclamo, guarda el error y 500 (Stripe lo
      reintenta y esta vez se aplica). El barrido central (tarea `stripeEventos`) aplica los que llevan más de 10 minutos sin aplicarse con el mismo
      reclamo (los de menos intentos primero, por tandas, cada uno por su cuenta; también pasados los 3 días en que Stripe deja de reintentar); a los 8
      intentos, la alerta **Evento de Stripe sin aplicar** (`webhook_stuck`) al equipo de dinero, una, que se cierra sola al aplicarse (y, si ese cierre
      se corta, `cerrarAlertasResueltas`). `aplicar` es idempotente: `payment_intent.succeeded` y `amount_capturable_updated` siguen la verificación
      que una entrega anterior ya dejó 'verificada' (las continuaciones leen su estado: la renovación por la llave de su evento; renta, plan y
      patrocinio por su intención); `devolucionFallidaEnStripe` sobre una ya fallida («ya») vuelve a pedir su alerta (una por devolución), y la alerta
      ya no se traga su error: si no se anota, la entrega falla y el reintento la abre. Guardián `webhookSeReprocesa`; al revés:
      `alrevesWebhookReproceso`; con la base: `pruebas/e2e/webhook9t.cjs` (falla una vez y la segunda entrega lo aplica; dos a la vez, una; el
      barrido, el reclamo de un proceso que murió y el tope con su alerta; la alerta de la fallida que no se anotó). Ayuda: `admin-conciliacion.md`
      («Un evento que no se pudo aplicar», ES/EN). **Lo que no cambia:** si `reabrirOtraVez` (la alerta de la fallida de antes, en «Devolver otra vez»)
      falla, solo va al registro, como antes; un evento que falla siempre queda con su alerta abierta y el barrido lo sigue intentando. (3 dic)
      **Revisión de Fable de e59d2ad (M1–M7, 3 dic):** (M1) un evento que dice el estado de un objeto (`account.updated`, `charge.dispute.*`,
      `payout.*`: lista `ESTADO_POR_OBJETO`) no se aplica si ya se procesó otro del mismo objeto creado después (`stripe_events.object_id`,
      `stripe_created`; queda procesado con la nota «superado»), con el objeto tomado (candado por objeto) mientras se mira y se aplica; los demás
      (`SIN_ORDEN`) miran su estado en el libro; todo `case` en una de las dos listas (guardián `eventoViejoNoPisa`). (M2) Los pendientes de antes de
      la 0267 quedaron apartados (`parked_at`) con su alerta `webhook_stuck` para revisarlos a mano; el barrido no los toma. (M3) Soltar y marcar, solo
      con el reclamo propio (`claimed_at` devuelto). (M4) El aviso de la disputa al negocio y el del cobro de Pro van con su llave (`unaVez`) y dicen
      si quedaron: si no, el evento falla y el reintento lo manda (el recibo de Pro, por su llave `rcpt-`). (M5) Espera creciente entre intentos
      (10 min, el doble cada vez, hasta 6 h) y el evento ya alertado no deja roja la tarea `stripeEventos`. (M6) `din9t4` (7): los eventos con la
      verificación ya 'verificada', dos veces y a la vez con la hoja, contra la base. (M7) El barrido de `webhook9t` acotado a sus eventos
      (`barrerEventos({ solo })`); `webhook9t` asignada en `pruebas/reparto.json`.
      **Tercera revisión de Fable (77a3e27, 3 dic):** (B1) el candado de sesión por objeto en una conexión aparte vaciaba el pool (max 10) con 10 o más
      eventos de estado a la vez (los `payout.*` del martes): ahora mirar, aplicar y marcar van en UNA transacción y UNA conexión con
      `pg_advisory_xact_lock` (los handlers de estado reciben la conexión: `aplicarEstado`, `registrarDisputaEn`, `cerrarDisputaEn`, `registrarPayout(…, c)`);
      el orden se mira con `stripe_events.applied_at` (escrito con el estado), no con `processed_at`, que espera al aviso de la disputa. (m1) El cierre de
      una disputa que todavía no está en el libro lanza y se reintenta. (m2) El exponente de la espera, acotado (`least(…, 10)`). (m3) El mismo `created`:
      los dos se aplican, en orden (probado). (m5) Un aviso que no quedó porque falta su plantilla alerta (`notice_stuck webhook:<evento>`) y el evento
      queda aplicado; lo pasajero lanza. (m6) La alerta de un evento apartado se cierra al aplicarse. reciboPro con la misma llave: un correo (probado).
- [x] **→ 9t** · **Webhook de Stripe (0267): menores de la tercera revisión de Fable (3 dic; sube sin esto, ninguno mueve dinero):** (n1) un evento de
      estado que no escribe nada igual marca `applied_at` y «supera» a los más viejos: `charge.dispute.closed` con un estado desconocido (`disputas.ts`
      devuelve null antes de mirar si la disputa existe) y `account.updated` de una cuenta sin fila todavía (`acciones-cobros.ts` crea la cuenta en Stripe
      antes de la fila) → marcar `applied_at` solo si el handler escribió filas, y en `cerrarDisputaEn` mirar si existe antes del null por estado; (n2) el
      aviso de cierre de la disputa (ganada/perdida) no se reintenta si el proceso muere entre el commit y el aviso → llave `unaVez` y re-pedirlo como el de
      la disputa nueva; (n3) `aplicar()` exportado corre los de estado sin candado ni «superado»: comentario o guardián para que nadie lo llame con esos
      tipos; (n4) la prueba de 12 a la vez usa cuentas que no existen: añadir muchos eventos del MISMO objeto a la vez. (3 dic)
      **Hecho (3 dic, Opus):** applied_at solo si aplicarEstado escribió su estado (`{ aplicado, motivo, despues }`; si no, procesado «sin aplicar: …»);
      `cerrarDisputaEn` mira la existencia antes que el estado y, ya cerrada, devuelve su estado real; `account.updated` sin fila queda procesado sin
      reintentar (la fila nace con el estado de una cuenta recién creada y el alta se pide después de insertarla); `registrarPayout` dice si escribió. El
      aviso del resultado con llave `disputa-fin-<id>`, diciendo si quedó (si no, el evento falla) y re-pedido en el reintento y en el cierre «superado».
      `aplicar()` lanza con un tipo de ESTADO_POR_OBJETO. Guardián eventoViejoNoPisa ampliado (n1-n3), al revés +14 casos, webhook9t sección 11 (n1-n4).
      **Revisión de Fable de c4a281c (m1-m5, 3 dic):** los efectos del cierre (closed_at, failure_code, el caso de Colas y su auditoría) en
      `efectosCierreEn`, idempotentes, también cuando un `updated` deja la disputa final o el `closed` queda «superado» / «ya en ese estado»; la alerta
      notice_stuck de un aviso de la disputa, una por disputa; el procesado «sin aplicar» o «superado» ya no cierra su webhook_stuck como aplicado ni
      cuenta en el barrido; applied_at con clock_timestamp(); cada «aplicado» de aplicarEstado sale de su escritura. webhook9t sección 12.
- [x] **→ 9t** · **Webhook de Stripe (0267): menores de la quinta revisión de Fable (3 dic, sobre f573612; ninguno mueve dinero):** (m1) carrera de atribución: si un evento de la disputa llega entre `aceptarDisputa` (disputas.ts) y el cierre del caso en Colas (acciones-colas.ts:914-920), `efectosCierreEn('accepted')` cierra el caso como «sistema» y la decisión y el motivo del admin no quedan en él → cerrar el caso en la misma transacción de aceptarDisputa; (m2) el barrido de alertas (dinero-alertas.ts:456) usa `error is null` y el cierre en el acto usa `applied_at`: unificar (`applied_at is not null or error is null`); (m3) la lectura de `applied_at` (stripe-eventos.ts:94) va dentro del try tras marcar procesado: devolverla desde la transacción; (m4) el guardián eventoViejoNoPisa acepta `!!d.id`, siempre verdadero: exigir una señal real de escritura. Nota: las alertas notice_stuck `disputa:`/`disputa-fin:` no se cierran solas (como antes con `webhook:`).
      **Hecho (3 dic, Opus, sobre f573612):** (m1) Colas › Disputas cierra el caso con la decisión y el motivo del equipo en la transacción de la disputa
      (en `audita`, su alGuardar), no después; probado con la acción real y el closed de Stripe en medio (webhook9t 13). (m2) El barrido de las alertas
      usa `applied_at is not null or error is null`, como el acto. (m3) applied_at se lee dentro de la transacción del objeto. (m4) El «aplicado» de la
      disputa sale del rowCount: `registrarDisputaEn › escrito` (rowCount del upsert) y `cerrarDisputaEn › cambio` (rowCount del update) o `yaEstaba`
      (leído de la fila bloqueada); el guardián rechaza `!!d.id`. Las alertas notice_stuck `disputa:`/`disputa-fin:` siguen sin cerrarse solas (se
      cierran a mano, como antes las `webhook:`).
- [ ] **→ 9t** · **Al elegir la base de producción: los candados de sesión de Postgres no funcionan detrás de un pooler en modo transacción (3 dic,
      tercera revisión de Fable de 77a3e27, m4):** `pg_advisory_lock` (de sesión) queda en la conexión del servidor que el pooler (PgBouncer en modo
      transaction, el pooler de un proveedor gestionado) le da a otra petición: no protege nada y puede quedar puesto. Hoy el código no usa ninguno (el
      webhook pasó a `pg_advisory_xact_lock`); los de transacción (`pg_advisory_xact_lock`, en todo el dinero) sí funcionan. Si producción va detrás de un
      pooler en modo transacción, un guardián que prohíba `pg_advisory_lock(` fuera de las pruebas. (3 dic)
- [ ] **→ 9t** · **Dinero (después de abrir): la devolución de la cola de Soporte (`sop-q`) que Stripe da por fallida resta lo que quizá nunca se sumó
      (3 dic, revisión de Fable de 546e024, m4):** en `sop-q<cola>` lo devuelto de la solicitud (`help_requests.refunded_cents`) lo suma el paso 3 de
      Colas, después de que la devolución sale, no quien la cierra. `devolucionFallidaEnStripe` resta su monto de la solicitud (con `greatest(0, …)`): si
      Stripe la da por fallida antes de que el paso 3 la sumara (o el paso 3 nunca corrió), resta lo de otra devolución de la misma solicitud. Arreglo:
      que quien la cierra la sume en su transacción (como `ayb-h`) o que el webhook reste solo lo que el paso 3 anotó. (3 dic)
- [ ] **→ 9q** · **Dinero por clase: lo que solo se comprueba con Stripe de verdad (de «lo que queda después de 9t8», 2 dic):** (e) suscribir el endpoint del
      webhook a los 14 eventos, también de cuentas conectadas (es la línea «El webhook de Stripe de verdad», Paquete 9-1); (f) confirmar con la cuenta real
      que `GET /v1/refunds?payment_intent=` devuelve la metadata de una devolución de la plataforma (la del patrocinio): stripe-mock lo valida contra la
      especificación, no contra datos reales. Con la cuenta real: una devolución de boletos que Stripe da por fallida y su «Devolver otra vez» de punta a
      punta (`din9t10` lo hace contra el simulador). (2 dic)
- [ ] **→ 9t** · **Dinero por clase: lo que espera una decisión del fundador (de «lo que queda después de 9t8», 2 dic; detalle en REVISION):** (g)
      transferencias al organizador en `gateway_review` con otro monto, y «ninguno vale» para una transferencia (REVISION «Dinero, sexta tanda» 3); (h) el
      plazo del «nunca llegó» de una renovación de retención (sexta tanda 2 y 6); (i) lo decidido en 9t8 sin preguntar (octava tanda 1 y 3: una devolución
      de patrocinio fallida no se reintenta sola; al negocio no se le avisa cuando falla); (j) decidido con la opción segura (2 dic, 0266): el martes de una
      fecha espera mientras haya una devolución de boletos fallida sin resolver (REVISION; si se prefiere pagarlo y recuperarlo después, se cambia); (k) nueva
      (revisión de Fable de 4481db6): qué pasa cuando no hay a quién devolverle (persona que no aparece, tarjeta muerta): hoy se retiene todo, sin salida
      automática (solo la alerta de antigüedad); (l) nueva: retener solo el monto de la fallida en vez del neto entero de la fecha (REVISION «El martes del
      organizador espera…», decisiones 4 y 5). (2 dic)
- [x] **→ 9u** · **Super Admin: el título sale dos veces en la hoja de confirmar** (visto en la captura de teléfono de «Elegir cuál vale»: «Qué vale
      de lo que tiene Stripe» arriba y otra vez debajo de «CONFIRMAR»). Pasa en las pantallas que ponen `conf.titulo` en la cabecera Y dejan el
      mismo título en la hoja: `Planes.tsx`, `Ciudades.tsx`, `Colas.tsx` (línea ~651), `Crecimiento.tsx`, `Negocios.tsx`, `Liquidaciones.tsx`. Ya
      hay dos formas buenas en el repo: la cabecera dice dónde estás y la hoja dice la acción (`N360`, `Configuracion`, `Contenido`), o la
      cabecera dice la acción y la hoja pregunta «¿Por qué?» (`AutoModeracion`, `Gamificacion`, `HoyAdmin`). Unificar con una de las dos (no
      inventar una tercera), con captura a 390 de cada pantalla. Es de siempre, no de 9t6. (21 nov)
      **Y el texto de ayuda del campo de la nota** dice «Escríbelo como se lo dirías a la persona.» también donde la nota es interna y solo va a
      la auditoría (visto en «Resolver a mano» de una devolución, captura `d9t7b-hoja-m.png`): que cada hoja diga a quién le llega lo que se
      escribe («queda en la auditoría» o «se le manda a la persona»). Mismo arreglo, mismas pantallas. (21 nov)
      **Hecho (21 nov, Fable ordenó; Sonnet lo escribió):** (1) un solo título en 19 pantallas que ponían `conf.titulo` en la cabecera Y en la hoja:
      `Planes`, `Ciudades`, `Colas` (ajustes), `Crecimiento`, `Negocios`, `Liquidaciones`, `ElCompaAdmin`, `SistemaDespliegues`, `SistemaEstados`,
      `SistemaFlags`, `SistemaSalud`, `SoporteAdmin`, `TextosAyuda`, `TextosAyudaEditar`, `TextosCadenas`, `TextosHome`, `TextosPaginas`, `TextosRotulos`,
      `Transacciones` (esta además decía «Devolver dinero» en la cabecera de «Simular disputa»). Todas con la PRIMERA forma (la cabecera dice dónde estás,
      la hoja la acción), porque casi todas traen opciones o campos en la hoja; `AutoModeracion`, `Gamificacion` y `HoyAdmin` se dejaron como estaban
      (segunda forma). (2) `Confirmar.nota` (obligatorio en el tipo): `persona` | `interna` | `banco`, puesto en cada confirmación (347) según lo que hace
      el SERVIDOR con la nota (aviso con `{motivo}` en la plantilla, columna que ve el dueño/el vecino, o solo auditoría), no por el nombre de la acción;
      `ConfirmarMotivo` lo dice en el texto de ayuda de la nota y en el texto secundario por omisión (el sistema de diseño no se tocó: `ReasonConfirm`
      ya recibía `placeholder`). (3) Guardián `notaDiceAQuien` + `pruebas/alreves/alreves9u.cjs` (8/8). Tres textos que decían lo contrario del servidor se
      corrigieron: «El dueño ve el motivo» al retirar una licencia y «El dueño ve el cambio y el motivo» al editar en nombre del negocio (solo ve que el
      equipo editó), y «El motivo lo ve el cliente» al devolver dinero desde Transacciones (el aviso lleva monto y número, no el motivo).
      **Queda (mismo tema, no se tocó porque cambiaría qué hace la acción):** (a) cuatro confirmaciones piden una nota que nadie guarda: «Asignar el caso a…»
      (Colas) y las tres «Simular disputa / resultado» de Transacciones (el servidor ignora la nota: ni auditoría); hoy dicen «Queda en la auditoría con tu
      nombre», que ahí es falso: o se guarda o se deja de pedir. (b) En la hoja siguen las DOS flechas de volver (la de la cabecera y la de la hoja) igual que
      en las pantallas que ya estaban bien (`N360`, `Contenido`, `Configuracion`); quitar la de la cabecera es una línea por pantalla si se decide. (c)
      Extender prueba / Pro de cortesía (Planes y N360): el motivo solo va a `subscription_events`/auditoría; el texto «El dueño lo ve en Tu plan» habla de
      la extensión, no del motivo (verificado: nada lo lee en el panel).
      **Revisión aparte (21 nov, Opus, solo lectura, sobre 7814338; Fable comprobó las cuatro en el código y las corrigió):** de las 265 marcadas
      «interna», **cuatro sí las lee alguien de fuera** y pasaron a «persona»: quitar la foto de perfil (`users.photo_removed_reason` → Mi cuenta › Perfil
      «To'Latino quitó tu foto: …»), aprobar un evento (`event_review_log.note` → Panel › Eventos «REVISIÓN»), pausar El Compa en un negocio
      (`compa_pauses.reason` → Panel › El Compa; su texto secundario decía «Queda en el historial») y apagar un módulo en una ciudad
      (`modules_off.reason` → el panel de cada negocio; apagar una categoría sigue «interna»). Las cuatro quedaron en el guardián `notaDiceAQuien` y en
      `alreves9u` (12 casos). Lo demás que encontró la revisión es la línea siguiente.
- [x] **→ 9b** · **153 pruebas de `pruebas/e2e/` llevan `http://localhost:3100` fijo** en vez de la dirección del entorno (`ENT.B` / `PRUEBAS_URL`): un
      agente con su servidor en otro puerto las manda sin querer al servidor de `:3100` (pasó con `rec1j`, `rec2` y `sop7b` en 9u-2; fallaron por
      tiempo antes de escribir nada). Pasarlas todas a la dirección del entorno, con guardián. (22 nov) _Hecho (comprobado el 24 nov): ninguna
      prueba de `pruebas/e2e/` lleva `localhost:3100`; las vigila el guardián `pruebasSinPuertoFijo`._
- [x] **→ 9u** · **Notas con otro nombre y datos que viajan sin pintarse, lo que quedó de 9u-2 (22 nov):** (1) la clasificación de 9u-2 va por NOMBRE de
      columna (`reason`, `note`, `motivo`, `nota`…): una nota del equipo guardada en una columna con otro nombre (`detail`, `comment`, un `jsonb`)
      no la ve; repasar las tablas exportadas por quién escribe cada columna de texto. (2) `lib/panel.ts` (hacia la línea 208) manda `adm.reason`
      (`status_reason`) y `tempReason` al Panel: comprobar que siempre se pintan. (3) `appeals.hidden_reason` quedó fuera del archivo ENTERA (con una
      foto de la revisión copia la nota interna y no hay una regla por fila segura); lo que la persona vio sale por la columna original. (4) Las
      notas de la prueba `nota9u2` se escriben directo en la base, no desde las hojas del equipo (son unas veinte): que al menos una por familia
      recorra la hoja. (5) Sale `business_members.hidden_reason` (la ve el dueño, no siempre el miembro): decisión en REVISION.
      **22 nov, hechos (1), (2) y (4); sigue abierta por (5), decisión en REVISION:** (1) auditadas las 480 columnas de texto, jsonb o arreglo de las 76 tablas del archivo por quién las escribe: salía `items.hidden_by` (quién del equipo ocultó un plato) y ya no sale; (2) el motivo de To'Latino sale de la base solo con la página oculta, suspendida o cerrada (y el del cierre temporal solo vigente), y llega solo a Hoy y Tu página; las notas de fotos, solo a Fotos y portada; (4) `nota9u2` escribe una nota por familia desde la hoja de Negocio 360. Guardián `notaInternaFueraDelArchivo` extendido (`alreves9u2`, 27).
      **2 dic, cerrada por clase:** (1) la puerta del archivo ya no es el nombre de la columna: «archivo» de `packages/db/mapa-de-datos.json` clasifica
      TODA columna de las 77 tablas que salen (las 76 de «Descargar mis datos» —también el archivo que arma el equipo en Usuarios 360°, su «Ver como» y
      lo de cada cuenta fusionada— y `items`, el catálogo del archivo del negocio): 1 291 columnas, 1 184 salen y 107 no, cada una con su porqué
      (otra persona, NUNCA_SE_EXPORTA, nota interna, «internas», quién del equipo). `limpiar()` de `lib/datos/exportar.ts` deja pasar una columna SOLO
      si está en «sale» de su tabla (`columnaSale` de `lib/datos/mapa.ts`): una columna nueva, una nota del equipo con cualquier nombre o un jsonb sin
      clasificar no sale (falla cerrada); ES_NOTA, «notas», «internas» y NUNCA_SE_EXPORTA quedan como segunda capa (las condiciones por fila). Lo que
      sale hoy es lo mismo que salía (la auditoría de las 480 columnas del 22 nov). Las demás exportaciones: las del Super Admin (transacciones,
      planes, analítica, eventos) y las demás partes del archivo del negocio y las sanciones van por columnas escritas una a una, sin «select *» ni
      regla por nombre. Toda consulta del archivo que trae «todas las columnas» en cualquier lugar de la lista (`select *`, `o.*`, `select o.number, o.*`)
      lleva su tabla: lo exige el guardián y, además, el código se niega a armarla sin ella (`conSuTabla`, en el archivo y en la vista previa; revisión
      de Fable de 2ff71eb: el guardián de la primera versión solo veía `select *` justo detrás de `select`). Guardián nuevo `archivoPorColumna`: toda columna de toda
      tabla que sale (leída de las migraciones) está clasificada una vez y es coherente con «notas», «internas» y NUNCA_SE_EXPORTA; una migración que
      agrega una columna sin clasificarla queda en rojo el mismo día. Al revés: `alreves9u2` 59/59 (19 casos nuevos: la lista, el código, dos migraciones
      nueva, y la base con una columna agregada). `nota9u2` (220 ✓) compara «archivo» con `information_schema` y agrega una columna nueva con un
      nombre que no parece nota y un texto del equipo a una recomendación de la persona: no sale del ZIP (comprobado que con la puerta quitada sale y
      la prueba cae). **Revisión de Fable (2 dic), arreglado encima:** el lector de las migraciones (`columnasMigraciones`, también lo usa mapaDeDatos)
      sigue «drop column» y «rename column» en orden, y ve «add» sin «column», `public.x` y `"x"`, un comentario delante, la orden dentro de un
      `do $$ … $$`, «create table» en una línea, `references public.users`, «foreign key (…) references users» aparte y `user_id`/`*_user_id` uuid sin
      llave; un `execute` que cambia columnas de una tabla que sale pone archivoPorColumna en rojo salvo nota «archivoPorColumna: no cambia columnas».
      La huella de la tarjeta (`payments.card_fingerprint`, `payment_methods.card_fingerprint`) ya no sale (NUNCA_SE_EXPORTA toma «fingerprint»). Y una
      prueba desde un worktree sin `PRUEBAS_DB_CONT` ya no toca `tlprueba-db-1` (`pruebas/lib/base-explicita.cjs`; guardián `baseExplicitaEnWorktree`).
      **Segunda revisión de Fable (2 dic), arreglado encima:** el lector quita los comentarios solo fuera de los textos (`'…'` con `''`, `E'…'` con
      `\'`, `$tag$…$tag$`; el cuerpo de un `do $$`/función se lee como SQL), así un `'a -- b'`, un apóstrofo dentro de `$m$…$m$` o un `E'it\'s'` ya
      no esconden lo que sigue; un archivo que termina con un texto, un `$tag$` o un comentario sin cerrar pone en rojo mapaDeDatos y
      archivoPorColumna (falla cerrada). «Todas las columnas» cuenta solo un `*`/`x.*` que es elemento de la lista (detrás de `select`, `distinct`
      o coma; delante de coma, `from` o el final): `a * b` y `count( * )` no. La misma regla de la base explícita vale para lo que toca la base
      fuera de una prueba (`subir.mjs` al levantarla, `servir.sh`, `base.sh`, `q.sh`, `fakecompose.sh`; `contenedorParaTocar`), y con
      `ALREVES_SOLO_TEXTOS` en un worktree `cerrarVentanas` no borra nada; el guardián mira también `scripts/ci` y los `.sh` de `pruebas`. Lo que el
      lector aún no ve va en DA-27, abajo.
      (3) `appeals.hidden_reason` sigue fuera entera, decisión anotada en REVISION (22 nov, «Decide tú» 1): lo que la persona vio sale
      por la columna original. (5) sigue en su propia línea, abajo (es decisión del fundador, no código).
- [ ] **→ 9u** · **Decisión del fundador: `business_members.hidden_reason` en «Descargar mis datos» (de la línea de arriba, 2 dic):** hoy SALE en el
      archivo del miembro (el motivo por el que To'Latino lo quitó de la página del negocio; lo pinta el Panel del dueño). Está en REVISION (22 nov,
      «Decide tú» 1). Si decide que no salga: en `packages/db/mapa-de-datos.json`, «notas» `sale: false` y en «archivo» de `business_members` pasarla a
      «no» como «nota» (el guardián `archivoPorColumna` exige las dos).
- [x] **→ después de abrir (DA-26)** · **El contenido de un jsonb del archivo no se filtra por dentro (2 dic, revisión de Fable de 2ff71eb):** «archivo» decide
      columna por columna; una columna jsonb que sale (`operations.details`, `chat_threads.context`, `support_messages.vars` y las demás de «sale» de
      tipo jsonb) sale ENTERA. Hoy lo que guardan es de la persona o lo que su pantalla ya muestra (auditoría del 22 nov), pero una llave nueva que
      escriba el equipo o el sistema dentro de uno de esos jsonb saldría sin que nada lo clasifique. Camino: una lista de llaves permitidas por
      columna jsonb (como «archivo», un nivel más adentro) y su guardián sobre lo que escribe cada `jsonb_build_object` / `||` en esas columnas.
- [x] **→ después de abrir (DA-27)** · **Dos formas de migración que el lector de columnas todavía no ve (2 dic, revisión de Fable de 53f0702):**
      `columnasMigraciones` (guardianes `mapaDeDatos` y `archivoPorColumna`) lee las migraciones sin correrlas. (1) Un `execute format('alter table
      %I add column …', t)` con la tabla en una variable: el guardián falla con un `execute` que NOMBRA una tabla que sale en el archivo, pero con la
      tabla en una variable no sabe cuál es. (2) `create table x (like y including all)`: la tabla nueva no recibe las columnas de `y` (el «like»
      se salta como si fuera una restricción). Revisado el 2 dic: las dos formas existen, pero solo sobre tablas que no salen en ningún archivo
      (0133: las particiones de `app_events` con «like app_events»; 0137: las `*_analitica_dia_cache` con «create table %I as select» y su
      `refreshed_at`); los demás `execute format` con la tabla en variable cambian restricciones o solo cuentan filas. Y la prueba `nota9u2`
      compara «archivo» con `information_schema` de la base real, así que una columna que el lector no vea igual la caza la prueba. Camino:
      que el guardián falle con cualquier `execute` de texto armado (format, ||) sin la nota «archivoPorColumna: no cambia columnas», y que un
      «like y» copie las columnas de y.
- [x] **→ 9u** · **La nota «interna» no sale del equipo: lo que encontró la revisión aparte (21 nov) y no es un cambio de etiqueta.**
      (1) **«Descargar mis datos» exporta columnas donde cae una nota interna** (`lib/datos/exportar.ts` hace `select *` de las tablas del mapa y solo
      quita las columnas de otra persona, las de `equipo` y `NUNCA_SE_EXPORTA`): `claims.reason` (aplicar un reclamo, `Colas.tsx`),
      `recommendations.decision_reason` (descartar una recomendación), `business_members.panel_off_reason` (quitar acceso al panel a alguien del
      equipo de un negocio), `chat_threads.compa_off_reason` (apagar El Compa en una conversación), `support_messages.hidden_reason` (ocultar un
      mensaje de Soporte), `passkeys.revoked_reason` (revocar una llave), `promo_codes.retired_reason` (retirar un código de promotor),
      `city_beta_invites.reason` (invitar a la beta), y `users.photo_removed_reason` (esta ya es «persona»). Camino: clasificar en el mapa cada columna
      de motivo/nota que escribe el equipo (sale o no sale) y un guardián que no deje una sin clasificar; decisión para el fundador en REVISION.
      (2) **Llega al navegador sin mostrarse** (el servidor decide, el cliente solo muestra): `verification_requests.note` va en los datos del Panel
      del dueño aunque solo se pinta en «falta un dato» / «no aprobado» (`lib/panel.ts` `ver.selloNote`), y `claims.reason` va a `Recuperar.tsx` aunque
      solo se pinta si fue rechazado (`lib/reclamos.ts`). Que el servidor lo mande solo cuando se muestra.
      (3) **Hecho (21 nov, Fable; ed30bd6):** las notas que nadie guardaba («Asignar el caso a…», «Ya existe» de una recomendación y las tres de
      «Simular disputa / resultado») quedan en `audit_entries.reason`; `notaDiceAQuien` no deja un `hacer` que descarte la nota; `alreves9u` 14/14;
      `disp2r` lo comprueba en las dos simulaciones; la prueba de navegador de asignar y de «Ya existe» (`nota9u`) está encargada a Sonnet.
      (4) **Sin determinar:** varios lectores públicos traen `modules_off` entero con su `reason` (`lib/fe-publico.ts`, `autos-publico.ts`,
      `salud-publico.ts` y otros): comprobar que ninguno lo pasa crudo a un componente de cliente. (5) La revisión miró solo por encima Textos,
      Notificaciones, Integraciones, Configuración y Sistema (39 confirmaciones: auditoría o registro que solo lee el admin), y no recorrió una por
      una las 85 «persona». (21 nov)
      **Hecho (22 nov, 9u-2; Opus lo escribió, Fable lo revisó; sin migración):** (1) cada columna de motivo o nota de las 76 tablas que se exportan
      (52 columnas) está clasificada en UN sitio, `"notas"` de `packages/db/mapa-de-datos.json`: sale (la persona la escribió o la ve: 29), interna
      (20) o sale solo en ciertas filas (3: `claims.reason` si fue rechazado, `media.removed_note` si la quitó el equipo, `items.hidden_reason`
      mientras está oculto). La exportación lo respeta y **falla cerrada**: una columna con nombre de nota sin clasificar no sale, y `nota9u2`
      (contra la base) se pone roja hasta que alguien la clasifique. (2) El sello, el reclamo y dos datos de Moderación que la revisión no había
      nombrado ya solo viajan al navegador cuando la pantalla los pinta. (4) Los lectores públicos de `modules_off`, uno por uno: ninguno pasa el
      motivo; comprobado sobre lo servido en `/n/` de las 17 categorías. Guardianes `notaInternaFueraDelArchivo` y `guardianNombreUnico` (un nombre
      de guardián repetido reemplazaba en silencio al anterior: le pasó a este mismo encargo y lo cazó `alreves7b`). `nota9u2` 130 ✓ dos veces;
      `alreves9u2` 20/20, `alreves7b` 46/46, `alreves9d` 23/23, `alreves9u` 15/15, `alreves9usql` 6/6, `alreves9texp` 9/9.
- [x] **→ 9u** · **«Asignar a…» en Colas reventaba el servidor desde el 14 nov** (`equipoDeCola`: `… || ' · ' || r.name->>'es'`; Postgres lo lee
      `(… || r.name) ->> 'es'` → «operator does not exist: text ->> unknown»; la hoja se caía con «Application error»). Lo cazó la prueba nueva `nota9u`
      (Sonnet) al abrir la hoja por primera vez. **Hecho (21 nov, 4ee2ae2):** paréntesis, guardián `jsonTrasConcatenar` (apps, services, scripts y
      migraciones: era el único caso), caso en `alreves9u` (15/15), `nota9u` 36 ✓ dos veces en local y en la dirigida 44952826764.
- [ ] **→ 9b** · **Consultas que ninguna prueba ejecuta (la clase de «Asignar a…»).** Un error de SQL en una consulta que ninguna prueba corre llega
      vivo al sandbox (este estuvo siete días). Camino: en el servidor de pruebas, anotar cada sitio de consulta que se ejecuta durante la regresión
      completa (archivo:línea de quien llama a `db().query` / `c.query`) y compararlo con la lista estática de sitios del código; lo que nunca se
      ejecutó sale en una lista (y, donde se pueda, se le pasa un `EXPLAIN` contra la base de pruebas). Lo mismo, del lado de pantallas: las hojas
      de confirmar del Super Admin que ninguna prueba abre. (21 nov)
      **Hecho en parte (21 nov, Fable, bf3937c):** `pruebas/e2e/sql9u.cjs` pasa por `PREPARE` (analiza y pone tipos, sin ejecutar) las **4857
      consultas fijas** que se dan a `.query(` contra la base de pruebas; `alreves9usql` 4/4. En su primera pasada cazó otra viva: **«Mi casa»
      reventaba al guardar otra vez una casa en la misma dirección** (`guardarCasa`: un update con 15 valores que no usaba `$1` ni `$2`),
      arreglada. **Ampliada (22 nov):** también entran las que se arman SOLO con constantes de texto o números fijos (del mismo archivo, importadas o
      con otro nombre) y las que se pasan enteras por su nombre: **5094 consultas** (237 de esas), todas preparan; `alreves9usql` 6/6.
      **Queda:** (a) **613 consultas armadas con algo que se decide al correr** no entran (hay que anotar en el
      servidor de pruebas las que de verdad se ejecutan y listar las que nunca); (b) **hecho (21 nov, Sonnet; Fable lo corrió):** `fi4b` guarda
      otra vez «Mi casa» en la misma dirección por la interfaz («Cambiar» → «Agregar otra casa» con una dirección que ya tiene casa: la interfaz
      no edita en sitio) y comprueba una sola fila, la misma `id`, los datos nuevos y `is_default`; 18 ✓ dos veces. «Mi vehículo» no tiene camino
      de actualizar (solo inserta). (c) las hojas del Super Admin que ninguna prueba abre.
      **22 nov, avance (sigue abierta):** `pruebas/lib/consultas-sitios.cjs` clasifica los 6.111 sitios `.query` y `sql9u` prepara contra la base **5.720 textos** (antes 5.101): funciones de trozos con argumentos fijos, ternarios, objetos y listas cerradas, constantes importadas. **Cero rotas** (11 casos sembrados lo demuestran). Quedan **220 en 88 archivos** que el código arma en ejecución (123 condiciones con push/join, 59 trozos de datos del momento, 30 tabla o columna elegida, 8 otras): su número por archivo está en `pruebas/consultas-fuera.json` y el guardián `consultasSinComprobar` no lo deja crecer. **Pendiente:** (1) armadores de condiciones como funciones puras y `PREPARE` de sus combinaciones; (2) correr la regresión con `PRUEBAS_ANOTAR_SQL` y `consultas-medir.cjs` para la lista de no ejecutadas del Super Admin; (3) las hojas de confirmar del admin que ninguna prueba abre; (4) `db-analisis.ts` no anota.
      **(2) hecho (25 nov, Opus):** la regresión entera de punta a punta corrida aquí con `PRUEBAS_ANOTAR_SQL` (235/240 en verde; las 5 rojas, solo
      en local y verdes en el CI: `ayu4m` y `cfgcal9b` no hallan su acción en el manifiesto del build local, `sop7b`, `neg9n8` y `prov9v` dependen del
      entorno o del orden en una sola base). De los **5.663 sitios con texto conocido se ejecutaron 4.966 (88 %); 697 no**, 296 del Super Admin. La
      lista, por archivo y pantalla: `pruebas/consultas-no-ejecutadas.txt`. Las del dinero primero: `boletos.ts` 24, `revision-pasarela.ts` 19,
      `suscripcion.ts` 17, `cobros.ts` 12, `boletos-despues.ts` 9, `evt-liquidacion.ts` 8, `patrocinio.ts` 7. Todas preparan (`sql9u`): no hay SQL
      roto; lo que falta es una prueba que recorra su lógica.
      _hecho (27 nov, Opus):_ los cuatro primeros del dinero (`boletos.ts` 24, `revision-pasarela.ts` 19, `suscripcion.ts` 17, `cobros.ts` 12 → **0**).
      (a) **La medida no contaba las pruebas de Node:** `lib/db.ts` anota solo con `TOLATINO_ENTORNO=pruebas`, que las din9t… (cargan la db.ts real con
      `pruebas/lib/ts-servidor.cjs`) no llevan; 25 de las 72 ya las ejecutaban (cobros 8, revision-pasarela 11, suscripcion 6). Ahora `ts-servidor.cjs`
      le da el entorno de pruebas a ESA db.ts mientras se carga si `PRUEBAS_ANOTAR_SQL` está puesta (nada más cambia); guardián `consultasSinComprobar`
      ampliado, `alreves9usql` 15/15. (b) Medido de nuevo sobre el código de hoy (servidor :3121 con anotación + din9t…): din9u, din9v, din9v2 (del 25
      nov), din9x, din9z, din9v3, din9v4, din9y y evt6c cubren el resto, salvo lo que no ejecutaba ninguna: (c) e2e nuevas `sqldin9b-suscripcion`
      (10 ✓: la intención de Pro que otro cierra fallida o hecha entre anotarla y mandarla no va a la pasarela; era la única consulta de suscripcion
      sin ejecutar, en tres sitios) y `sqldin9b-cobros` (20 ✓: `actualizarCuenta`, que en el sandbox nunca corría porque la cuenta simulada no se le
      pregunta a Stripe y quien la llama se traga el error; `liberarOperacion` cuando otro cambió el cobro mientras Stripe contestaba; `devolverAlCancelar`
      cuando la devolución ni se pudo anotar); las dos, dos veces seguidas en verde, sin servidor y sin tocar la semilla. **SQL roto: ninguno** (todo lo
      nuevo corrió bien a la primera). (d) `pruebas/consultas-no-ejecutadas.txt` regenerada con `consultas-medir.cjs` sumando cinco corridas (la
      regresión del 25 nov, lo que el servidor de pruebas anotó desde entonces, las din9t…, lo de hoy en :3121 y las dos nuevas): **5.164 de 5.729
      (90 %); 565 sin ejecutar** (243 del Super Admin). Del dinero quedan `evento-privado.ts` 7, `pagos/pasarela.ts` 5 (450/453: `cliente()`, solo con
      Stripe real), `mercado.ts` 3, `apartados.ts`, `dinero-alertas.ts`, `patrocinio-evento.ts`, `rentas.ts`, `viajes.ts` 2, `patrocinio.ts` y
      `planes.ts` 1; `boletos-despues.ts` y `evt-liquidacion.ts` ya en 0. **Sigue:** esos, y la regresión entera con `PRUEBAS_ANOTAR_SQL` (ahora también
      cuenta las de Node) para una lista de una sola corrida. Ojo: la anotación es antes de ejecutar (una consulta que revienta también sale «ejecutada»).
      _hecho (28 nov, Opus, 2ª parte):_ el resto del dinero, **23 → 0** (19 con prueba nueva y 4 que eran código muerto); solo quedan las 2 de
      `pagos/pasarela.ts › cliente()` (corre con Stripe de verdad; en el sandbox devuelve null antes de su consulta) y las 2 de `rentas.ts` (las cierra el
      encargo que la está cambiando). (a) Cinco e2e nuevas de Node con los archivos reales (`ts-servidor.cjs`) y la base, sin servidor ni semilla, verdes
      tres veces seguidas: `sqldin9b-evento-privado` (32 ✓: los ajustes de fábrica con el grupo mínimo de Reservaciones; «No, gracias»; cancelar sin
      confirmar; «No puedo» un cambio; rechazar un cambio; cancelar tarde con la captura que no sale: se suelta, nunca «se queda con el restaurante»),
      `sqldin9b-mercado` (25 ✓: existencias contadas que bajan y «solo quedan N»; liquidar con la pasarela diciendo que no, con OTRO proceso que ya anotó la
      primera captura y con Stripe capturando otro monto, que alerta una vez; el apartado con envío que no se cobra), `sqldin9b-patrocinio` (19 ✓: «renovar
      solo» con su auditoría; la renovación que salió sin respuesta y al terminarla ya no cabe: un cobro, su nota, la alerta offsession_unapplied y el
      aviso), `sqldin9b-viajes-planes` (13 ✓: la otra salida sin respuesta; la visita del plan que ya pasó, con su cita) y `sqldin9b-pasarela` (19 ✓: el
      simulador con la misma llave otra vez, con otro monto y sin saldo, al devolver y al revertir; aceptar una disputa). (b) **Bug real (el simulador):** la
      misma llave con OTRO monto en `devolver` y `revertirTransferencia` contestaba `amount_too_large` (un «no» definitivo: la devolución queda fallida) donde
      Stripe contesta `idempotency_error` (sin respuesta: sigue en camino y la consulta lo resuelve); ahora contesta como Stripe (`transferir` ya lo hacía) y
      `sqldin9b-pasarela` lo prueba (2 ✗ antes del arreglo). (c) **Código muerto quitado** (nadie lo llamaba): `evpEncendido` (la tarjeta de grupo grande
      la decide `reservas.ts`), `misApartados` (la reemplazó `apartadosActivos`), `contarEntrada` (la reemplazó `patrocinio-entrada.ts`) y
      `cuantasAlertasAbiertas`. (d) `pruebas/consultas-no-ejecutadas.txt` regenerada con `consultas-medir.cjs` sumando las cinco corridas del 27 nov y la de
      hoy: **5.201 de 5.724 (91 %); 523 sin ejecutar** (232 del Super Admin; antes 565 y 243). (e) Guardián `consultasSinComprobar` ampliado: ningún archivo
      del dinero en la lista (salvo `cliente()`; `rentas.ts` entra con su encargo), el total exactamente en su tope (523: se baja, nunca se sube) y las siete
      `sqldin9b-…` cargando el archivo real que cubren; `alreves9usql` 20/20 (5 casos nuevos). `pruebas/reparto.json` regenerado sin rebalancear (asigna las
      siete; ninguna otra cambió de parte). **La parte del dinero queda hecha.** Sigue abierta: la del Super Admin (232) y la regresión de una sola corrida.
      _hecho en parte (30 nov, Sonnet):_ el panel del negocio, **54 → 0**: `acciones-menu.ts` 26, `acciones.ts` 16, `acciones-servicios.ts` 6 y `acciones-equipo.ts` 6 (más 2 del Super Admin con el mismo texto: `acciones-colas.ts` y `acciones-negocios.ts`, el recuento de `photo_count`; la medida cuenta por texto).
      Dos e2e nuevas de Node, `sqlpanel9b-menu` (133 ✓) y `sqlpanel9b-panel` (140 ✓), verdes dos veces seguidas, sin servidor: cargan las acciones REALES por
      `pruebas/lib/panel-acciones.cjs` (`cargarApp`), con la sesión y los permisos de verdad (`entrar()` → `mismoOrigen()` → `accesoPanel()` → `yo()` sobre una fila
      de `sessions`; solo `next/headers` y los avisos son de mentira) y comprueban el efecto en la base, más el rechazo sin sesión, desde otro sitio, con otra parte
      del panel o con el id de otro negocio (fila ajena que no cambia), con solo «Tu página», con la sesión cerrada, con `panel_off_at` o con la cuenta suspendida. **SQL roto: ninguno** (todo corrió bien a la primera; con una columna rota a propósito en `categoriaQuitar` y en
      `equipoMostrar`, las dos pruebas fallan). Código muerto: ninguno (las 54 se alcanzan). Medido con `PRUEBAS_ANOTAR_SQL` (solo estas dos corridas): las 54 salen
      ejecutadas. `pruebas/consultas-no-ejecutadas.txt`: se quitaron esas 54 líneas y 2 del Super Admin con el mismo texto (colas 272, negocios 200) y se ajustó el encabezado **a mano** (5.257 de 5.724, 92 %; **467 sin ejecutar**; 230 del
      Super Admin); los denominadores son de la medida del 28 nov (el código tiene hoy ~5.919 sitios con texto conocido: la próxima regeneración real puede subir por sitios nuevos ajenos a esto), sin la regresión entera, que no se corrió aquí; la próxima regeneración con la regresión entera (`consultas-medir.cjs` sumando corridas) lo
      confirma. `TOPE_NO_EJECUTADAS` 523 → **467**. Guardián `consultasSinComprobar` ampliado: los cuatro archivos del panel no vuelven a la lista, el cargador
      carga las cuatro acciones reales sin doble de `panel.ts` ni de `cuenta.ts`, y las dos `sqlpanel9b-…` lo usan; `alreves9usql` +4 casos. `pruebas/reparto.json`
      regenerado sin rebalancear (asigna las dos). Sigue abierta: el Super Admin (230), el resto (237) y la regresión de una sola corrida.
      _hecho en parte (30 nov, Sonnet):_ **inscripciones.ts 15, novedades.ts 10, puerta-equipo.ts 9, autos.ts 8 y repartidor.ts 8 → 0** (50) **más `ninos-privado.ts:71`**
      (la lectura de la nota de consejería, que la prueba de inscripciones ejecuta de paso): 467 → **416 sin ejecutar**; `TOPE_NO_EJECUTADAS` 467 → **416**. Cinco e2e
      de Node nuevas, `sqlsq2-insc` (123 ✓), `-novedades` (70), `-puerta` (83), `-autos` (54) y `-repartidor` (95), verdes dos veces seguidas sobre la misma base,
      sin servidor: cargan las acciones y la lib REALES por `P.accion(…)` de `pruebas/lib/panel-acciones.cjs` (mismos dobles, sesión y permisos de verdad) y comprueban
      el efecto en la base más los rechazos (sin sesión, otro sitio, sin la parte del panel, negocio o persona ajenos). Rompiendo a propósito una columna de una consulta
      de cada archivo (y una condición en tres) las pruebas fallan. **SQL roto: ninguno.** Código muerto: ninguno. Hallado en la herramienta: `ts-servidor.cjs › cargarApp`
      leía todo `.ts` como `.tsx` y no podía cargar `lib/ninos-privado.ts` (un genérico se volvía JSX): ahora pasa el `fileName`. La lista traía cinco números viejos de
      `inscripciones.ts` (725, 733, 741, 753, 859 = hoy 730, 738, 746, 758, 864) y uno de `novedades.ts` (441 = hoy 446); `inscripciones.ts` 727 y 742 ya son consultas armadas
      en ejecución (no cuentan por texto) pero se ejercen igual. Ninguna otra línea de la lista tiene el mismo texto que lo que ejecutan estas pruebas. Encabezado ajustado **a
      mano** (denominadores de la medida del 28 nov; 5.308 de 5.724, 93 %; por textos 5.357). Revisión de Opus: cada rechazo de permiso va sobre un objeto que con acceso sí cambiaría y compara el texto exacto de «sin acceso»; el dueño de otro negocio entra también por SU negocio con ids de este (lo frena el filtro `business_id`: ningún fallo de seguridad); `panel-acciones.cjs` carga `cifrado.ts` REAL; las `sqlsq2-`/`sqlpanel9b-` no usan `cargarApp(` propio. Guardián `consultasSinComprobar`: los cinco archivos no vuelven a la lista, `P.accion` sin dobles
      de más, las cinco pruebas usan `sq2-comun.cjs`; `alreves9usql` +4 casos (30/30). `pruebas/reparto.json` regenerado sin rebalancear (asigna las cinco, 5-6 s).
- [x] **→ 9t** · **Cuando el cliente no contesta a «otra salida / otra hora», nadie se entera (visto por Opus el 28 nov al probar las consultas).** Viajes,
      Noche, Fiestas, clases y visitas de propiedades cancelan en silencio al vencer la propuesta; solo las citas avisan (`cita_alt_fin`). Revisar si cada
      uno debe avisar al cliente y al negocio (con su plantilla ES/EN) como las citas, o dejarlo escrito como regla.
      _hecho (28 nov, Sonnet):_ cada uno avisa, y a los DOS (las citas avisan solo al cliente: ahí no se tocó). Migración 0230: `viaje_alt_fin`, `noche_alt_fin`,
      `fiesta_alt_fin`, `insc_alt_fin` (+ `insc_fe_alt_fin` de Iglesias y `insc_fen_alt_fin` NEUTRA de consejería/oración: `FE_TPL` la suma) y `vis_alt_fin`
      al cliente; `biz_viaje_alt_fin`, `biz_noche_alt_fin`, `biz_fiesta_alt_fin`, `biz_insc_alt_fin` y `biz_vis_alt_fin` al negocio (ES/EN; sin SMS al negocio). El
      aviso sale en el barrido, justo después de cancelar y de soltar lo retenido, SOLO por la pasada que cancela la reserva (la siguiente ya no la ve: una vez por
      parte); lleva lo que pasó con la retención (`{dev}` / `{dinero}` de `soltadaO`, también si no se soltó: antes Noche y Fiestas se callaban en ese caso). El
      dinero no cambió (mismo `soltarRetencion`, mismo motivo). Panel y Super Admin ya muestran el motivo (línea de tiempo con la nota «No respondió a la otra
      hora» y `cancel_reason = alt_vencida` en Transacciones): sin cambio. Pruebas `altfin-viajes` (13), `altfin-noche` (15), `altfin-fiestas` (14),
      `altfin-insc` (20, con los al revés de la clase: pendiente vencida solo `insc_exp`, Iglesias y consejería neutra) y `altfin-visitas` (13), y
      `alrevesAltFin` (12/12 avisos rotos a propósito, todos cazados). Ayuda: reservar-un-viaje, lista-y-mesa-de-noche, pedir-la-fecha-de-tu-fiesta, inscribirse,
      iglesias-horarios-y-ayuda, pedir-visita-y-prueba-de-manejo y los cuatro del panel. **Quedaba sin aviso (otra familia, no «otra hora» del negocio):** la mesa de
      restaurante que vence (`reservas.ts › vencerMesas`) y la propuesta del evento privado.
      _hecho (28 nov, Sonnet):_ **la mesa** (migración 0234): al vencer, `vencerMesas` manda UN aviso al cliente y UNO al restaurante, solo por la pasada que
      cierra la solicitud (`with v … for update`: tres pasadas a la vez, un aviso a cada parte). Dos casos: el restaurante no contestó (`rsv_exp` y `biz_rsv_exp`) o
      el cliente no contestó la otra hora (`rsv_alt_fin` y `biz_rsv_alt_fin`); el restaurante sin SMS, en su grupo «reservas»; el cliente respeta «Avísame por SMS».
      Una mesa no cobra ni retiene nada en la app (`pay_mode` «none», sin depósito): no hay `soltadaO` ni dinero que contar, y el texto lo dice («no se te cobró nada»).
      El cambio que pidió el cliente y nadie contestó (`rsv_chg_no`) no cambió. Pruebas `altfin-mesas` (45) y `alrevesAltMesas` (7/7 defectos cazados); ayuda
      `reservar-mesa` y `panel-reservaciones` (ES/EN). **La propuesta del evento privado ya avisaba a los dos** (`evento-privado.ts › vencerEvp`: `evp_vence` al cliente
      y `evp_biz_vence` al negocio, una vez porque solo la pasada que la cierra avisa; sin depósito que soltar porque este se cobra al aceptar): sin cambio.
- [x] **→ 9t** · **Los avisos de «venció sin respuesta» de los demás barridos no tienen una prueba que cuente «una sola vez» (28 nov, Sonnet, de pasada):** `evt6i` solo
      comprueba que la propuesta vence sin cobro y que el barrido la cierra, no cuántos avisos salen; `altfin-mesas` ya cuenta los de la mesa. Falta la misma cuenta
      (un aviso a cada parte aunque corran tres pasadas) para `vencerEvp` (`evp_vence` y `evp_biz_vence`, en sus dos casos: sin respuesta y propuesta vencida).
      _hecho (28 nov, Sonnet):_ prueba `altfin-evp` (31 comprobaciones, el código real de `vencerEvp`, avisos en memoria): en los dos casos, un `evp_vence` al cliente y un
      `evp_biz_vence` al restaurante con una pasada, con tres a la vez y con otras dos después; la que todavía está a tiempo no se toca ni avisa (tampoco con tres pasadas a la vez);
      sin cobro; las dos plantillas llenas en ES/EN y sin emoji. **`vencerEvp` no avisa dos veces:** cada caso cierra con un `update … returning` y solo la pasada que lo cierra
      avisa. Asignada en el reparto (`pruebas/reparto.json`).
- [x] **→ 9b** · **`evt6i` inestable en la revisión completa 44947348390** («aviso evp_cancelado_negocio con SMS»): la prueba leía el aviso en cuanto
      veía la devolución en la base, y la acción lo manda después. **Hecho (21 nov, 805468e):** los tres avisos con SMS de `evt6i` y los de `evt6a` y
      `evt6d` se esperan; en la dirigida 44952826764 pasaron a la primera (75, 66 y 126 ✓).
- [x] **→ 9b** · **El CI dijo «inestables de la corrida: 0» con una** (44947348390): la lectura del registro de un trabajo falló callada
      (`gh api … 2>/dev/null | grep … || true`). **Hecho (21 nov, 3bfec03):** se reintenta hasta 6 veces y, si no se puede leer, la tubería sale roja
      diciéndolo; `tuberiaNoSeSalta` lo exige; caso nuevo en `alreves9b2` (49/49 en local). Falta verlo correr en una corrida completa.
      **Visto correr (22 nov, 44961847914) y lo que enseñó:** con el arreglo, la tubería salió roja diciendo «no se pudo leer el registro de 22
      trabajo(s)»: el registro de un trabajo NO se deja leer desde dentro de la corrida, así que el conteo nunca había funcionado (siempre «0»).
      **Hecho de verdad (22 nov):** las inestables se cuentan desde lo que cada carril sube (`res/inestables.json`, que `pruebas/correr.mjs` ahora
      escribe SIEMPRE, vacía si no hubo; en la confirmación, que corre dos veces, se suman); un carril en verde sin su lista pone la tubería en rojo.
      `tuberiaNoSeSalta` al día; `alreves9b2` 51/51, `alreves9b1` 14/14, `alreves9b3` 59/59, `alreves9m` 41/41. Las de 44961847914 las conté a mano
      leyendo cada carril: 0. Falta verlo en una corrida del CI.
- [x] **→ 9b** · **`compa7g` inestable en local (21 nov):** falló una vez («el borrador quedó "editado"») y pasó a la segunda con 98 ✓, en la corrida del
      encargo de las hojas (99 pruebas de pantallas del Super Admin). Buscar la espera que falta antes de leer el estado del borrador.
      **Buscada, sin causa probada (21 nov, Sonnet):** no se reprodujo en 16 corridas (10 con el código de antes, 6 con el de ahora). No es «leer
      antes de tiempo» por el lado del servidor: el mensaje (`from_draft`) y el estado del borrador se escriben en la misma transacción
      (`lib/soporte-equipo.ts › responder`). Se dejó una espera por condición y, sobre todo, el mensaje de la comprobación ahora trae el estado
      de antes, el de ahora y el último mensaje: si vuelve a fallar dirá cuál de las tres ramas fue. Sigue abierta hasta verla fallar otra vez.
      _hecho (28 nov, Sonnet):_ la inestabilidad que se vio otra vez (iPad, primera corrida tras levantar el servidor) fue de la sección 9: «el barrido: un borrador de hace un día sin enviar → descartado». El barrido central toma `pg_try_advisory_lock` (`lib/barrido.ts`): si ya corre uno (el del arranque del servidor o el de otra prueba), el que pide la prueba vuelve sin hacer nada y el que corre ya pasó por «compaBorradores» antes de que la prueba envejeciera el borrador; esperar 16 s no lo arregla. La prueba ahora pide el barrido otra vez dentro de la espera hasta que se descarte (idempotente, hasta 30 s). La rama «quedó editado» no se volvió a ver (8 corridas más) y sigue con su mensaje que dice las tres ramas. En verde: iPad WebKit 5 veces seguidas (98 ✓), Chromium 3.
- [x] **→ 9u** · **`rev9u2` inestable en la revisión completa 44908076139 («con miniaturas de fotos ya publicadas»): era del producto.** «Para
      mirar» (Super Admin › Contenido › Auto-moderación y el reporte diario) sacaba cinco al azar de TODAS las «publicar» (también las de destino
      privado y las ocultadas después) y la pantalla descartaba las que no tenían dirección pública: salían menos de cinco, o ninguna. **Hecho
      (21 nov, Fable):** `lib/fotos-revision.ts` elige entre las que siguen publicadas; guardián `muestraDeLasQueSePuedenVer`, al revés
      `alreves9umuestra` 5/5; `rev9u2` compara el número exacto (pantalla y correo). **Cerrada (21 nov):** `rev9u2` (46 ✓) y `rev9u` (66 ✓) contra
      el servidor local, y en la revisión completa 44915220253 (verde, 0 rojas, 0 inestables). (21 nov)
- [ ] **→ 9o** · **Al desplegar, la app nueva corre unos segundos contra la base vieja** (sandbox, 21 nov 07:50 EST, al subir la 0203: `relation
      "gateway_checks" does not exist` y `column "key_from" does not exist` en el registro de la base, tres veces en 3 s, hasta que entró la
      migración). En el sandbox no pasó de ahí; en producción con gente adentro es un barrido o una pantalla que falla ese rato. Para producción:
      migrar ANTES de cambiar la app (y que cada migración sea compatible con la versión anterior), y comprobarlo en el ensayo de 9o. (21 nov)
      Visto otra vez al subir la 0205 (estado-sandbox 44919262137): la salud ya decía el commit nuevo con 203 migraciones; unos minutos después, 204.
      **26 nov, hecho por Opus (sigue abierta solo por verlo servido):** el sandbox ya migraba antes de cambiar desde el 22 nov (9b45ba9: construir →
      migrar → nginx → cambiar; las dos vistas de arriba son de antes); producción también migraba antes del color nuevo, pero indexaba la ayuda, lo
      legal y las cadenas DESPUÉS de los 10 min de vigilancia y aunque las migraciones hubieran fallado: ahora va dentro del paso de la base
      (`av_migrar`: solo si migrar entró, antes de arrancar el color nuevo). Si una migración falla no se arranca, indexa ni recrea nada, y el registro
      y el incidente dicen cuál y por qué (`MIGRAR_MOTIVO`). La regla «cada migración es compatible con la versión anterior» (expandir antes, contraer
      después; la vuelta atrás no deshace la migración) está en fase9-apertura.md §3.5; guardianes `migracionContraeConMotivo` (desde la 0227, contraer
      lleva `-- contraer: <motivo>`, y las ramas desplegadas no pueden leer lo que se contrae) y `produccionMigraAntes`; pruebas `azulverde.test.sh`
      26/26, `orden-despliegue.test.sh` 32/32, al revés `alrevesDespliegue` 164/164. **Queda:** verlo servido (la próxima migración que suba al sandbox
      sin `does not exist` en el registro de la base; el sandbox está trabado desde el 26 nov) y en el ensayo de 9o.
      _Visto servido (29 nov, Opus):_ el despliegue de a5d17565 (0237–0239, 28 nov 19:09 EST) dice en sus tramos «migraciones 3 s · semilla 2 s · aparte 3 s · nginx 0 s · recrear 35 s»: la base se migró antes de recrear la app. Falta leer el registro de la base (sin `does not exist`): desde aquí no se llega al sandbox y `/estado/` solo publica el registro del despliegue; queda para el ensayo de 9o o para un paso de `estado-sandbox.yml` que lo busque.
- [x] **→ 9t** · **`app8a` inestable en la revisión completa 44902103048 (única inestable de la corrida; «la isla del Repartidor abre»):** la
      prueba leía la pantalla al instante de navegar, antes de que la isla pintara el turno guardado. Ahora espera a que lo pinte (hasta 15 s) y
      comprueba lo mismo. En local: 111 ✓. Si vuelve a salir, ya no es la prueba: mirar el montaje de `/repartidor/sin-conexion`. (21 nov)
- [x] **→ 9t** · **Un texto largo ensanchaba la pantalla del teléfono en Super Admin › Planes › Ingresos (`din9t6b` roja en el CI 44908921751: pasaba en escritorio y fallaba dos veces en el teléfono con «<div> intercepts pointer events»):**
      el detalle de una alerta del dinero traía una cadena sin espacios (una llave o un id de 60 caracteres) y la página pasaba de 390 a 459 px (en un
      teléfono se arrastra a los lados y la barra de abajo queda corrida y tapa clics); y la ficha de plantilla de la hoja de confirmar («El monto no es el de
      la intención: devolver y cobrar otra vez.») no se partía (397 px). **La causa:** las filas de esa pantalla no las pinta `AdminRow` sino las filas de
      `PanelBloques` (`packages/ui/src/panel/Bloques.tsx`, a mano), que no partían cadenas largas; la hoja sí es `ReasonConfirm`.
      **Hecho (21 nov):** `overflowWrap: 'anywhere'` en título, texto secundario y meta de las filas del panel (`rows`) y de `AdminRow`, y en la nota (`note`
      del panel y `AdminNote`); en `AuditRow` (quién y qué, antes → después, motivo); y las fichas de `ChipGroup` (plantillas y opciones de `ReasonConfirm`) ocupan
      más de una línea y pueden encogerse (mismo táctil de 44 px, misma tipografía cuando cabe). `AdminBar.js` no se edita: los cambios son parches en
      `scripts/portar-sistema.mjs` (se detienen si el origen cambia) y el archivo se volvió a generar. Guardián `textosLargos` (por clase: las dos piezas de
      filas, las fichas, las notas, `AuditRow`, que el parche siga en el script y que `din9t6b` mida el ancho); al revés `alreves9t6c`.
      **Comprobado:** a 390 px, `innerWidth`/`scrollWidth` 482/482 (antes del arreglo, con la alerta de cadena larga) → 390/390 en la lista, con la hoja abierta y con el
      resultado; `din9t6b` ahora arma esa alerta y hace el recorrido de teléfono (elegir, plantilla, «Decidir») con clics de verdad, sin `force` ni
      `dispatchEvent`, y ya no hay clic tapado. **Queda:** otras piezas del panel con texto fijo (etiquetas, no datos; p. ej. filas `kv`, la línea de tiempo de
      Confianza) no cortan una cadena larga: no reciben datos libres hoy; si alguna los recibe, mismo parche. (21 nov)
- [x] **→ 9t** · **Una foto privada que no está en el almacén dejaba el pedido colgado (CI 44892361124: `dm9t` 25 min y `rev9u2` rojas dos veces):**
      desde «medios en flujo» `abrirObjeto` soltaba el cuerpo de la respuesta del almacén con `await r.body.cancel()`. En el servidor, Next envuelve
      cada `fetch` GET que no lleva `signal` (su «dedupe»): parte el cuerpo en dos ramas y se queda con una; el cancel de una rama solo termina cuando
      se sueltan las dos, así que la espera no acababa nunca (y la rama de Next juntaba el objeto entero en memoria, lo contrario de «en flujo»). No
      lo vio la prueba con dobles porque no pasa por el fetch de Next, y quien lo escribió no corrió las pruebas contra el servidor de verdad.
      **Hecho (21 nov, lo escribió Fable):** `abrirObjeto` pide con `signal` (corta solo la espera de las cabeceras, 30 s) y suelta sin esperar;
      el GET general del almacén (`leerObjeto`) también lleva señal (sin copia). Guardián `mediosEnFlujo` (4b), por clase: nadie en el servidor
      espera el cancel de un cuerpo, y quien usa `x.body` de un fetch pide con señal. Al revés `alreves9tflujo` 18/18; `medios9tflujo` ahora
      envuelve el fetch como Next (con el código anterior: «colgada»). En local contra el servidor: `dm9t`, `rev9u2` y las otras nueve que piden
      fotos privadas (`ayu4m beta8f fot9uadmin fot9uprivadas msg9t neg9n rev9u sop7b sub9t`), en verde. **Queda:** una foto privada cuya fila
      existe pero cuyo archivo no está en el almacén responde 500 (como antes de «medios en flujo»), no 404. (21 nov)
- [x] **→ 9t** · **Panel: llaves por posición (`step#n`) y doble toque en un «+»:** `packages/ui/src/panel/Bloques.tsx` da a cada bloque una
      llave por su posición: al quitar un paso, el nodo que era «Mensualidad +» pasa a ser «Cuota de inscripción +» (dep4c lo vio; la prueba
      ahora espera la pantalla). Y un doble toque rápido en el mismo «+» pierde un incremento. Llaves estables por bloque y contador que no
      pierda toques; revisar las demás pruebas que tocan «+» seguido. (20 nov)
      **20 nov · hecha la mitad:** la llave de un paso ya es su rótulo (`llavesDeBloques`, guardián `bloquesConLlave` + al revés): al quitarse
      un paso de arriba, el «+» de otro ya no queda bajo el dedo. **Falta:** el doble toque rápido en el mismo «+» cuando ese paso guarda en
      el servidor en cada toque (el segundo toque sale del valor viejo): revisar los ~120 pasos del panel, cuáles guardan en cada toque, y que
      sumen sobre el último valor.
      **Hecho (21 nov):** de los 124 pasos de `apps/web/app`, 67 viven en el estado local de la pantalla (formularios `c.form`/`c.setUi`: React
      pinta entre dos clics, sin fallo) y 57 guardan en el servidor en cada toque. Esos 57 se armaban con `onM/onP` calculados desde el valor
      pintado. Una sola solución: `pasoSrv` (`@tolatino/ui`) + el paso con `srv` en `Bloques.tsx` (`Paso`): se ve y se calcula desde el ÚLTIMO
      valor pedido, el guardado va de uno en uno y, al terminar, lo último pedido; si el servidor dice que no, vuelve al valor del servidor y la
      pantalla muestra el error como ya lo hacía. `c.run` ahora devuelve si se guardó. 55 pasos pasan por `pasoSrv` (Autos, Deporte, Edu, Fe,
      Fiestas, Inmuebles, Ninos, Noche, NocheReservas, Oficios, Retail, SaludPro, Transporte); 2 quedan como estaban (`transFuera`,
      `tallaExistencia`): cada toque es UN ±1 que el servidor suma de forma atómica, N toques suman N. Guardián `pasoQueSuma` (al revés
      `alreves9tpaso`, 9/9); prueba `toque9t` (5 toques seguidos en Deporte › Pase de un día y Mercados › precio por libra, y mira la base).
      Un toque en un tope sin cambio (p. ej. «−» en el mínimo) ya no guarda lo mismo otra vez. El catálogo `cms-cadenas-e2.json` se regeneró
      (solo cuentas de llamadas).
- [x] **→ 9t** · **Panel: `toque9t` sin correr (la pareja Desde/Hasta de Ninos, HECHA 21 nov) — ✓ corrió en el CI completo 44872463837 (19 ✓, 21 nov):** `toque9t` (5 toques seguidos, y ahora también la
      pareja) se escribió el 21 nov sin servidor local (el puerto era de otro dueño): la corre el CI y, si falla, se mira antes de subir.
      La pareja «Desde» y «Hasta» (Ninos › Edades, el par `edad` entero) quedó resuelta (21 nov): `pasoSrv` acepta `grupo: { id, campo }`; los
      pasos de un grupo comparten una sola cola de guardado y cada `save`/`sig` recibe `pedido` (el último valor pedido de cada paso del grupo).
      De los 55 pasos, solo esa pareja comparte registro; el guardián `pasoQueSuma` falla si dos pasos de una pantalla guardan la misma clave (o
      un `save` con `...`) sin grupo. Falta solo ver correr `toque9t` en el CI (caso Ninos › Edades, 5|8 y vuelta a 2|5). (21 nov)
      **21 nov:** los 5 toques seguidos de `toque9t` (13 ✓) ya corrieron en verde en el CI (44856657972); el caso nuevo de la pareja corre en la próxima.
- [x] **→ 9t** · **`dlv2f4` en el iPad horizontal (WebKit): no pudo tocar «Aceptar» en el detalle del pedido, dos veces seguidas** (corrida
      programada 44778631725, ancho iPad 4/4; ya había pasado el 19 nov). El botón queda abajo, dentro de la hoja que se desplaza (y=967 de
      834); en Chromium con las mismas medidas, agente y toque del iPad el clic llega (probado el 20 nov), así que es de WebKit o de un momento.
      La prueba ahora dice por qué no pudo (tapado, moviéndose, fuera de pantalla) y cuánto se desplazó la hoja: leerlo en la próxima corrida
      de anchos y, si es de la app (la hoja no se desplaza en Safari), arreglar la hoja del detalle del panel. (20 nov)
      **21 nov · ya dice por qué (confirmación 44856657972, INESTABLE: pasó al repetir):** «Aceptar» está en y=967 de una pantalla de 834 de
      alto, la hoja del detalle sin desplazar (0 de 371) y un `div` encima recibe el toque. O sea: el botón queda bajo el borde y WebKit no
      desplaza la hoja sola antes de tocar. Falta saber si a una persona en un iPad le pasa (¿la hoja se desplaza con el dedo y el botón queda
      a la vista?) o es solo del toque automático: verlo en WebKit con captura antes de tocar la prueba.
      **21 nov · sonda puesta en la prueba:** entre 1024 y 1199 `dlv2f4` abre el detalle 12 veces y hace todo lo de un toque menos tocar; si una
      falla anota en ese instante el alto y el desplazamiento de la ventana, si es otra ventana (se desmontó), las animaciones, quién está en el
      punto, las ventanas montadas, los cambios de ancho y si un desplazamiento a mano se queda. Una corrida sola (44884725925): 24 de 24 bien
      (ventana 70..742, alto 672 de 1043, el toque la desplaza a 269 y entra; el toque llega con `d2Up` todavía corriendo y espera). Falta que
      falle bajo carga (corridas con anchos) para leer la causa.
      _hecho (28 nov, Sonnet):_ era de la prueba, la misma familia que `ayu4if`: entre 1024 y 1199 el detalle del pedido es una ventana encima de Hoy y Hoy tiene su propio «Aceptar» debajo; `d.getByText('Aceptar').last()` agarraba el de Hoy (el que estaba en y=967 de 834, con un `div` encima) cuando la ventana aún no se había montado. Ahora «Aceptar», «Salió en camino» y «Entregado» se buscan dentro de `[data-screen-label="Panel v2 · detalle"]` (con el detalle por locator la prueba espera a que la ventana exista). No se reprodujo con la versión vieja aquí (WebKit iPad, local); la causa sale de la lectura del CI del 21 nov. En verde aquí: iPad WebKit 3 veces seguidas (23 ✓), Chromium 1360 5 de 6 (22 ✓); la que falló en Chromium fue en «fuera de la zona: No llega a tu dirección» (paso del teléfono del cliente, 30 s, sin relación con el detalle; no se volvió a ver en 5 corridas más): vigilar en la nocturna.
- [x] **→ 9t** · **`pro4l2` como requisito no puede tocar «Pasó la consulta» (30 s), dos corridas seguidas:** en la confirmación 44847327303
      dejó a `res4m` INESTABLE (pasó al repetir) y en la programada 44851886841 sobre `main` (ancho iPad 2/4) dejó ROJA a `ayu4m` dos veces.
      Corrida sola en ese mismo carril, `pro4l2` pasa (13 ✓). El botón se ve pero el toque no entra: misma familia que `dlv2f4` («Aceptar» en el
      detalle del panel). Sospecha sin comprobar: los botones del detalle llevan `off: c.pending` y la transición del panel queda pendiente.
      `pruebas/lib/requiere.cjs` ahora dice el motivo que da Playwright (deshabilitado, tapado, moviéndose, fuera de pantalla): leerlo en la
      próxima corrida y arreglar la causa, no la prueba. (21 nov)
      _hecho (28 nov, Sonnet):_ misma familia que `dlv2f4`: `vis(d.getByRole('button', {name:'Pasó la consulta'}))` devolvía el primer botón visible, el de la fila de Hoy bajo la ventana del detalle a 1194 (el toque no entra). Ahora «Pasó la consulta», los campos del total, «Mandar el total por escrito» y «Terminó el trámite» se buscan dentro de `[data-screen-label="Panel v2 · detalle"]`. En verde: iPad WebKit 3 veces (13 ✓) y Chromium 2. Queda la clase en otras pruebas: unas 50 abren `hoy?det=` y tocan botones sin acotar al detalle; revisarlas por familia (la clase la cierra la línea de abajo).
      _hecho (28 nov, Sonnet):_ la clase entera. Ayudante `pruebas/lib/detalle.cjs`: `detalle(página)` (el detalle del panel, `[data-screen-label="Panel v2 · detalle"]`) y `detalleOPagina(página)` (el detalle si hay, o la página entera: en el teléfono el detalle ocupa la página y no lleva marca; sirve en cualquier ancho, y es la que usan las pruebas de contextos de 390 px que `--dispositivo` cambia de ancho). Guardián `detalleDelPanelAcotado`: una prueba de `pruebas/e2e` que abre `<página>.goto(…/hoy?det=…)` y después toca (`clic(`, `ultimaVisible(`, `.click()`), mira con `vis()` o guarda en un `const` un botón de esa página sin pasar por el ayudante (ni por `Panel v2 · detalle` / `DET`) no pasa; lo que de verdad toca Hoy lleva `GUARDIAN-OK: <motivo>` en su línea (sin motivo también falla). Lista «todavía no» (`PENDIENTES`, por archivo y número de líneas; solo puede achicarse: una línea menos de las que dice también falla): hoy vacía. Al revés: `alrevesDetalleAcotado` (16/16). Migradas las 22 pruebas que el guardián marcó (adm4ig, apt4q, ayu4f, ayuda2i, cambio2k, cho4y, env4q, evt6i, fie4v, ins4e, lay4r, noc4c, pagos2d, pro4l, renta4f, res4s, rsvpanel, sal4j2, tra4y, tra4y2, veh4y, vis4ie; 124 líneas) y dlv2f4, pro4l2 y ayu4if pasan a usar el ayudante. Cada una, en verde en Chromium y en iPad WebKit (`--dispositivo ipad`), una corrida. Con el cambio de ancho se vio otra cosa: adm4ig, ins4e, noc4c y vis4ie usan contextos de teléfono, donde el detalle no tiene marca, y por eso usan `detalleOPagina`. Límite del guardián: sigue por nombre de página (`d`, `h`…) desde su `goto` a `hoy?det=` hasta el siguiente `goto`; un detalle que se abre tocando una fila de Hoy (sin `goto` a `?det=`) no lo ve, y los campos (`llenar(página.getByLabel(…))`) no se cuentan: sus rótulos no se repiten en Hoy. Las páginas que no son Hoy (`/clientes?det=`, `/pagina/…?det=`, `/vendes/…?det=`) tampoco entran: la misma ventana tapa su lista, pero no se midió si repiten botones; queda por mirar.
- [ ] **→ 9t** · **La confirmación completa 44856657972 tuvo 4 inestables: por la decisión AG es ROJA para producción** (el CI la dio verde
      porque el tope de 3 era por proceso y la corrida va en partes). Corregido el 21 nov: «tuberia» cuenta las inestables de toda la corrida
      y sale roja con más de 3 (guardián `tuberiaNoSeSalta` + al revés). Falta: una confirmación completa (dos veces + barajada + anchos) con 3
      inestables o menos, después de arreglar `push8c`, `cre9h`, `dlv2f4` y de confirmar el arreglo de `rev9u`. (21 nov)
      **22 nov:** la confirmación completa 45033884173 (22 nov, 8 partes: dos veces seguidas y barajada, 16 trabajos en verde; 1 inestable, `compa7g`, dentro del tope de 3) cumple «dos veces + barajada» con 3 o menos. Sigue abierta por lo demás: falta el trabajo `anchos` en verde y el arreglo de raíz de `push8c`, `cre9h` y `dlv2f4` (no salieron inestables en esa corrida, pero no se arreglaron).
- [ ] **→ 9t** · **Inestables de la confirmación 44856657972 (21 nov; pasaron al repetir, se arreglan igual):** `push8c` («el service worker
      mostró la notificación»), `rev9u` («del equipo de un negocio verificado con 10 fotos: su dudosa entra por la capa 4»: mirar si la cuenta de
      fotos visibles o la memoria por contenido dependen de lo que dejó otra prueba) y `cre9h` («un negocio publicado con PROMO52: 60 días de
      prueba y traído por el promotor»). Ninguna se repitió dos veces. (21 nov)
      **21 nov · `cre9h` resuelta (era la app):** la prueba tocaba «Publicar» antes de que «Aplicar» contestara y el negocio salía sin código;
      a una persona le pasaba igual. Guardián `codigoEscritoManda` (Publica, pago del pedido y boletos). **`push8c`:** ahora entrega el aviso con
      el service worker activo y, si no se ve, dice el estado de cada versión; falta verla pasar varias corridas. `rev9u` sigue sin confirmar.
- [ ] **→ 9b** · **`evt9t`: /eventos tardó más de 30 s en cargar una vez** (CI repartido 44743122204, parte 3/4, Chromium). Sin causa todavía;
      el CI ahora imprime lo último del servidor cuando algo cae. Mirarlo si se repite. (20 nov)


## Fotos a la medida (decisión AI, 20 nov) — lo que quedó fuera y lo que vio el inventario
- [x] **→ 9t** · _Hecho el 20 nov (decisión AJ: cuatro capas, en el sandbox desde be601ea; plan `docs/diseno/plan/fotos-revision-automatica.md`)._ **Las fotos públicas no pasan por revisión de contenido al subir:** `/api/medios` (portada y galería del negocio, menú, reseñas,
      eventos, novedades, foto de perfil) guarda la foto ya visible; solo las de Mensajes y las de Comunidad pasan por el modelo propio
      (`revisarImagen`). Decidir con el fundador si las públicas también pasan (y qué se hace mientras se revisan) y construirlo. (20 nov)
- [x] **→ 9t** · **La limpieza de las fotos de ayuda a los 90 días no corre:** `purgarFotosAyuda()` (`lib/ayuda-cita.ts`) existe pero nadie la
      llama (el barrido no la tiene) y la ruta promete borrarlas 90 días después de cerrar. Registrarla en el barrido, con su guardián. (20 nov) — **✓ (21 nov, F3):** el barrido la corre (`fotosAyudaPurga`). Borra SOLO la foto privada
      de la ayuda (`privado/a/`: Salud, Pro, Niños, Iglesias, Bienes Raíces y Autos) de una ayuda `resolved` hace más de `sp_fotos_ayuda_dias`;
      sin almacén no hace nada (antes marcaba borrado lo que seguía ahí); el archivo primero y, en la misma transacción, la fila «borrada»
      (status, purged_at, `privado/borrada`) y su renglón en la auditoría (`ayuda.fotos.purga`, system). Guardián `fotosPrivadasConPermiso`;
      prueba de la base `fot9uprivadas` (sin almacén, vieja, reciente, abierta, F3).
- [x] **→ 9t** · **Fotos a la medida · privadas (F3):** variantes de las fotos de Mensajes, ayuda, entrega y reclamo bajo `privado/…`,
      entregadas por su misma ruta con permiso (`?w=`). Hoy una miniatura del chat baja la foto entera. (20 nov) — _(21 nov, F3): hecho para las
      fotos de destino privado de `/api/medios` (las 10 pantallas: variantes en `privado/o/`, `/api/medios/privada/<id>?w=`). Siguen sin variantes
      las de Mensajes, ayuda de Salud y Pro, entrega y reclamo (sus rutas son otras)._
      **✓ 22 nov (F3b):** hechas también Mensajes (`privado/m/`), ayuda y Soporte (`privado/a/`), entrega (`privado/e/`) y reclamo (`privado/r/`): variantes al subir, `?w=` por su misma ruta DESPUÉS de su permiso, cabeceras privadas con `Vary`, y las purgas se llevan las variantes. Guardián `fotosPrivadasConPermiso` (12) con 18 casos al revés nuevos. Visto en local sobre base nueva (`msg9t`, `ayu4m`, `neg9n`, `rec1j`, `fot9uprivadas`): la miniatura de una ayuda baja 898 B en vez de 15.387; el documento de un reclamo, 3.678 B en vez de 130.474; otra persona y sin sesión reciben 404 igual que con la entera.
- [ ] **→ 9t** · **Fotos a la medida · después:** AVIF para los anchos grandes; el color dominante mientras carga (hoy, el fondo neutro del
      sistema); variantes del póster del video del negocio (`/medios/v/…jpg`, que además no está en la regla de caché de Cloudflare). (20 nov)
- [x] **→ 9t** · **Fotos guardadas como texto fuera de `media`:** `menu_items.photos text[]`, `users.photo_url`, `subcategories.photo_url`,
      `business_members.photo_url`, y `businesses.logo_url` (sin lector: el logo vive en `media`). Unificar o retirar lo que no se usa. Dos
      índices que se pisan en `media` (`media_chat_subidas_idx` y `media_msj_subidas_idx`). (20 nov) — _(21 nov, F3): al GUARDAR, los cinco
      catálogos (Oficios, Servicios, Autos, Bienes Raíces, Renta de artículos) y el Menú ya validan cada foto nueva de `items.photos` contra
      `media` (`lib/fotos-catalogo.ts`). Sigue: que los LECTORES miren `media` (la línea de «Quitar una foto no llega a las copias por TEXTO»)
      y unificar o retirar las columnas de texto._ — _(21 nov, 0200): hecho. Las cuatro columnas que se usan (`items.photos`, `users.photo_url`,
      `business_members.photo_url`, `businesses.logo_url`: el logo SÍ tiene ~25 lectores) quedan como texto, mantenidas por la base: el trigger
      `media_fotos_texto` retira y restaura su dirección (ver la línea de «Quitar una foto no llega a las copias por TEXTO»). `subcategories.photo_url`
      no tiene escritor ni lector (0 filas): queda documentada como sin uso (comment) y el guardián `fotosTextoComun` falla si alguien la usa sin cubrirla;
      no se quita la columna (nada se borra). Índices: `media_chat_subidas_idx` sobraba (mismas columnas y su condición contenida en la de
      `media_msj_subidas_idx`; el único lector pide chat + dm): 0200 la quita._
- [x] **→ 9t** · **Las rutas de fotos y video cargan el archivo entero en memoria** (12 MB por foto, 120 MB por video) y las privadas se
      entregan sin `Range` ni `ETag`. Medir con carga y, si pesa, pasar a flujo. (20 nov) — _(21 nov): medido con
      `scripts/carga/memoria-medios.mjs` (el código real con dobles del almacén y del servicio; pico de RSS del núcleo por caso). **Video de
      120 MB: ~612 MB de memoria de la app → ~24 MB** (al disco por partes con el tope mientras llega, `lib/subida.ts recibirArchivo`; al servicio
      y al almacén desde el disco con node:http, `enviarArchivo`/`guardarArchivo`: el fetch de Node no frena la lectura; el servicio contesta en
      binario, sin base64; carpeta temporal borrada en un finally) y **cupo de videos a la vez** (2 por proceso, 3 entre procesos en
      `rate_counters`, `tomarCupo`; lleno → 503 + Retry-After 30). **Fotos privadas entregadas** (50 a la vez de 1,5 MB): ~88 MB → ~35 MB, en
      flujo, con ETag del almacén y 304 a If-None-Match después del permiso (`lib/entrega-privada.ts`); caché igual que antes. Sin `Range`: la app
      solo entrega fotos; el video lo sirve nginx desde el almacén. **Fotos que se suben: sin cambio** (~91 MB por foto de 12 MB, 4 a la vez ~330 MB;
      sharp necesita la imagen entera y solo él pone ~34 MB): ver la línea de abajo. Guardián `mediosEnFlujo` (al revés `alreves9tflujo`),
      prueba con dobles `medios9tflujo`._
- [x] **→ 9t** · **Fotos que se suben: tope de subidas a la vez por proceso** (de `memoria-medios.mjs`, 21 nov): cada foto de 12 MB cuesta
      ~91 MB a la app (~57 MB son copias del formulario: `leerFormulario` junta las partes, las une, `formData()` y `arrayBuffer()`; ~34 MB es
      sharp). Con 4 a la vez ~330 MB; con 10, ~0,9 GB en un proceso. Decidir con la carga de 9b si hace falta un turno por proceso (esperar unos
      segundos o 503 «prueba en un momento») o quitar las copias de `leerFormulario` (pasarle a sharp la parte del archivo sin `formData`).
      **✓ 22 nov:** las cinco rutas de fotos pasan por `lib/subida.ts conFotoSubida`: lugar para 16 por proceso antes de leer el cuerpo, la foto llega al disco por partes, turno de 2 para abrirla y hacer variantes, y sin lugar 503 con `Retry-After` y el aviso «Estamos preparando otras fotos en este momento. Prueba en un momento.». Con 50 a la vez el pico pasa de ~2,3 GB a ~0,8 GB y ya no crece con la ráfaga; lo guardado es idéntico (sha de maestra y variantes). Guardián `subidaConTope` (`alreves9tsubida`, 45); prueba `sub9t2` (30 a la vez, ninguna 500, `/api/salud` responde durante la ráfaga).
- [ ] **→ 9t** · **Fotos privadas: el navegador no las vuelve a pedir con If-None-Match** porque salen con `private, no-store` (no se guardan
      en el disco del teléfono o de una computadora compartida). El ETag y el 304 ya están (sirven a quien manda If-None-Match); pasar a
      `private, no-cache` ahorraría bajarlas otra vez pero las deja en el disco del aparato: decisión de privacidad del fundador, no se aflojó.
- [x] **→ 9t** · **El archivo de «Descargar mis datos» se entrega entero en memoria** (`lib/datos/exportar.ts bajarExportacion` lee el ZIP con
      `leerObjeto` y la ruta lo devuelve de una vez; además se arma entero en memoria). Misma clase que los medios en flujo: entregarlo con
      `abrirObjeto` (en flujo) y medir cuánto pesa el ZIP de una cuenta grande. No se tocó el 21 nov (fuera del encargo).
      **✓ 22 nov:** se arma a disco y se entrega en flujo con `abrirObjeto` (mismos permisos, un uso, mismas cabeceras; si el archivo ya no está en el almacén, 410 sin gastar el uso). Guardián `exportacionEnFlujo` (`alreves9texpflujo`, 14 defectos). Medido con una cuenta de 400.000 avisos (ZIP de 51,6 MB): bajar pasó de +236 MB de memoria a +0. `datos9d` y `exp9t` comparan lo bajado byte a byte con lo guardado.


## Fotos a la medida — F1 (decisión AI, 20 nov) — lo que quedó anotado
- [ ] **→ 9p** · **Una foto borrada sigue en el borde de Cloudflare:** al borrar una cuenta (o al purgar una foto) se saca del almacén la maestra y
      sus variantes, pero Cloudflare las guarda hasta un año (caché inmutable de `/medios/n/`) y nadie le pide que las suelte. Con la zona y el
      token (Paquete 8-0): pedir a Cloudflare que purgue esas direcciones (maestra + variantes) en el mismo paso, con reintento desde el barrido,
      y su guardián. Hasta entonces, lo borrado puede seguir saliendo a quien tenga la dirección. (revisión de F1, 20 nov)
- [x] **→ 9u** · **fot9u (punta a punta con Garage) no corrió fuera del CI:** la sesión de F1 no tenía almacén ni docker; corrieron tipos, guardianes,
      alreves9ufotos, fotos9uvariantes (variantesDe y el barrido con dobles) y medios-nginx.test.sh con nginx 1.24 de verdad. Correrla en el CI
      dirigido y en el sandbox con una foto de cámara real (peso de cada variante, antes/después de una tarjeta, una ficha y una galería). (20 nov)
      **21 nov:** `fot9u` (27 ✓) ya corre en verde en el CI. Queda la medida en el sandbox con fotos de cámara reales (las sube el fundador: REVISION).
      **Hecho (21 nov) · medida con una foto de cámara del fundador en el sandbox** (Comunidad, vertical 1200×1600; `scripts/sandbox/pesar-fotos.cjs`
      con navegador real, iPhone 13): original JPEG 223.7 KB · 320 → 25.1 KB · 640 → 70.2 KB · 1080 → 134.9 KB · sin tamaño 1600 (la original mide
      1200 de ancho: pedirlo entrega la original, como está previsto) · sin WebP entrega el JPEG. El muro en un teléfono de 390 px pide la de 1080
      (134.9 KB, 40 % menos que la original). Queda por medir una tarjeta de lista y una galería del negocio con fotos del panel.
- [ ] **→ 9u** · **WebP y el caché de Cloudflare:** Cloudflare (plan gratis) no separa la caché por Accept. Una variante real guardada en el borde se
      le da también a un navegador sin WebP (Safari 13 o anterior, < 1 %); la maestra que se le da a un navegador sin WebP va «private» y nunca queda
      en el borde. Safari 14–15 no dice image/webp en Accept aunque lo lee: recibe la maestra (se ve bien, pesa más). Si pesa en las cifras: que F2
      pinte con `<picture type="image/webp">` o mirar «Vary for images» de Cloudflare. (20 nov)
- [x] **→ 9u** · **F2–F4:** pintar con `fotoSrc`/`fotoFondo`/`Foto` (F2), las fotos privadas con `?w=` (F3), el bloque del Super Admin con
      `cifrasFotos()` de lib/fotos-variantes.ts y su ayuda de equipo (F4). Hasta F2 las variantes existen pero ninguna pantalla las pide. (20 nov)
      _(21 nov): F2 y F3 hechas (las pantallas piden el tamaño: `fotoSrc`/`fotoFondo` de `packages/ui/src/foto.ts`, también para
      `/api/medios/privada/<uuid>`). **F4 hecha:** Super Admin › Contenido › Auto-moderación › «Fotos a la medida» (solo lectura; mismo permiso de
      Contenido) con las cifras de `cifrasFotos()` y las de las privadas (`cifrasFotosPrivadas()` en lib/fotos-privadas.ts); ayuda
      `docs/ayuda/admin-fotos-a-la-medida.md`; guardián `fotosCifrasEnElAdmin` (al revés: `alreves9ufotosadmin`); punta a punta `fot9uadmin`
      (escrita; la corre el CI: no hubo base ni servidor en la sesión de F4). Queda la medida en el sandbox con fotos de cámara (línea de arriba)._
- [x] **→ 9u** · **Las cifras de fotos del Super Admin recorren `media` entera cada vez que se abre Auto-moderación** (`cifrasFotos` y
      `cifrasFotosPrivadas`: una pasada de agregación sin índice que la cubra). Con cientos de miles de fotos pesará: guardarlas por día en una
      tabla de resumen (como la analítica) o cachearlas unos minutos, y medirlo en la base de carga. (F4, 21 nov)
      **✓ 22 nov:** derivado `media_cifras_cache` (dos filas; solo lo escribe `fotos_cifras_contar`; el barrido lo rehace cada 10 minutos). Con 2 M de filas la pantalla pasa de 430–575 ms + 90–126 ms por carga a menos de 1 ms; el recuento del barrido tarda 1,8–1,9 s. Cifras iguales a las de antes, comparadas fila a fila. Guardián `fotosCifrasEnElAdmin` §7.

## Revisión automática de las fotos públicas — R1 + R2 (decisión AJ, 20 nov) — lo que quedó anotado
- [ ] **→ 9u** · **Plazo de retención de las fotos rechazadas o retenidas** (`privado/rev/<uuid>.jpg` + su fila en `media`): hoy no se borran
      nunca (estados; nada se borra). Decidir con el fundador cuánto se guardan (y si la apelación cerrada cambia el plazo) y construir la purga
      con su guardián. No se inventó un plazo. (R1, 20 nov)
- [x] **→ 9u** · **Quitar una foto no llega a las copias por TEXTO de su dirección:** la capa 3 (y el «Quitar» de siempre en «Medios marcados»)
      cambian el estado en `media` (la galería, la ficha y las filas que comparten el archivo: novedades y eventos copiados), pero `items.photos`
      (menú y catálogos: ~15 lectores), `users.photo_url`, `business_members.photo_url` y `businesses.logo_url` guardan la DIRECCIÓN y no miran
      `media`. Antes de AJ la foto quitada seguía viéndose ahí; ahora, con el archivo fuera de `n/`, ahí se ve rota hasta que vuelva. Arreglo de
      fondo: que esos lectores filtren por `media.status = 'visible'` (o que la quita limpie y restaure esas referencias), con su guardián. (R2, 20 nov)
      _(21 nov, 0200): hecho por la segunda forma, en la base. El trigger `media_fotos_texto` (after update of status, purged_at on media), en la MISMA
      transacción que cambia el estado: capa 3 (review + c3), «Quitar» del equipo (admin), rechazo de la revisión (revision) y purga → la dirección
      sale de las cuatro columnas y cada salida queda en `photo_text_refs` (tabla, fila, lugar en el arreglo, ciudad; libro de estados: retirada →
      restaurada | descartada, nunca se borra); al volver a verse y ser PÚBLICA (ni private ni rev_sin_c2) vuelve a su lugar si cabe. Solo
      direcciones nuestras (`/medios/n/…`); Pexels y lo que el dueño quita él mismo no se tocan. Índices: GIN `items.photos`, hash en las otras
      tres. Los ~50 lectores no cambian. Guardián `fotosTextoComun` (al revés `alreves9utexto`, 21/21); prueba de la base `fot9utexto` (27).
      Lo que queda: correr `fot9utexto` en el carril de punta a punta del CI (aquí corrió contra una base aislada con la semilla, sin servidor ni
      almacén); el aviso a la persona no cambia (ya recibe «foto_oculta» / «foto_vuelve»).
- [ ] **→ 9u** · **Restaurar una copia por texto en un caso raro:** si mientras la foto está oculta la persona pone otra foto de perfil (o logo, o
      foto del equipo) y después la quita, al aprobarse la de antes vuelve sola al lugar vacío; en un plato, vuelve si tiene menos de 5 fotos aunque
      el dueño haya cambiado las demás. Es lo que pide quien apela, pero no lo eligió de nuevo. Si molesta: que escribir esas columnas cierre como
      «descartada» lo retirado de esa fila (trigger en las cuatro tablas). (0200, 21 nov)
- [x] **→ 9u** · **rev9u inestable (CI 44856657972, segunda vuelta, §6 «su dudosa entra por la capa 4»):** causa encontrada leyendo el código, no
      reproducida (aquí no hay servidor ni almacén). El barrido reintenta las retenidas de la PRIMERA vuelta (r4b y r9f, ancho 404 = el modelo propio
      de mentira contesta 500) y un solo fallo abre el corta-circuito de `moderacion-img` 30 s; la dudosa de §6, subida segundos después del barrido
      de §5, salía sin puntaje (sin_servicio) → capa 2 «no segura» → 202. Arreglo en la prueba (el producto hace lo correcto: fallo cerrado): cada
      `barrer()` de rev9u cierra el corte al volver. Confirmar en la próxima confirmación completa (dos vueltas) que rev9u pasa sin repetir. (21 nov)
      **✓ 22 nov:** en la confirmación completa 45033884173 (22 nov, 8 partes: dos veces seguidas y barajada, 16 trabajos en verde; 1 inestable, `compa7g`, dentro del tope de 3) rev9u pasó las dos vueltas y la barajada sin repetirse.
- [ ] **→ 9p** · **La foto oculta por reportes sigue en el borde de Cloudflare:** la capa 3 saca el archivo y sus variantes de `n/`, pero
      Cloudflare guarda `/medios/n/` hasta un año (caché inmutable). Va con la purga del borde ya anotada (F1): pedirle a Cloudflare que suelte la
      maestra y las variantes al ocultar (y al rechazar algo que estuvo publicado), con reintento desde el barrido. (R2, 20 nov)
- [ ] **→ 9u** · **La capa 3 solo existe para la galería del negocio:** el reporte de fotos (`photo_reports`, «Reportar foto» de la galería) solo
      acepta fotos de `owner_kind = 'business'`. Las fotos de reseñas, eventos, novedades, menú y perfil no se pueden reportar como foto. Decidir
      si se agregan (y su pantalla) en R3. (R2, 20 nov)
- [ ] **→ 9u** · **R3 (pantallas, Sonnet):** el estado de la foto y «Pedir revisión» donde se ven las fotos propias (hoy cada pantalla que sube
      muestra el mensaje del servidor como un aviso; la apelación ya se pide en Mi cuenta › Avisos de moderación, que la lista como «Quitamos tu
      foto» aunque esté retenida: decir «En revisión»), Contenido › Auto-moderación (las cuatro capas ya salen con el patrón de siempre; falta el
      gasto de la capa 2), el bloque del reporte diario con `cifrasRevisionFotos()` y la ayuda en `docs/ayuda/` (quien sube y el equipo). La
      acción `pedirRevisionFoto` está hecha y sin botón. (R1, 20 nov)
- [x] **→ 9u** · **/api/medios también recibe fotos que van solo a un negocio** (las de una solicitud, una cita, un viaje, un estimado, la
      balanza o el daño de una renta: se guardan en `n/` y se adjuntan con `owner_kind` request, appointment, trip, estimate_line…). Desde la
      revisión de R2 las pantallas que suben esas fotos mandan `destino=privado` (lista en el guardián fotosRevisionPrivacidad): nunca van a la
      segunda opinión y su dudosa queda retenida («privada») hasta que una persona la revise. Queda: su archivo sigue en `n/` (dirección pública
      que nadie lista); decidir si deberían subirse por una ruta privada, como las de ayuda. (R2, 20 nov) — **✓ (21 nov, F3):** van por una
      llave privada servida con permiso: `privado/o/<uuid>.jpg`, `media.private`, `/api/medios/privada/<uuid>` (quien la subió, el cliente y el
      negocio de su operación, el equipo con un caso abierto, auditado). Ver «Fotos a la medida — F3».
- [x] **→ 9u** · **El atajo de la foto «privada» en los catálogos:** desde el 20 nov una foto subida con destino «privado» entra aunque el modelo
      propio esté caído (decisión de después del CI). Las acciones que adjuntan una foto de `media` a algo público ya la rechazan
      (`not rev_sin_c2`: Publica tu negocio, galería, logo, foto del equipo, menú, perfil, Comunidad, novedades, eventos, reseñas; guardián
      fotosRevisionPrivacidad). Los catálogos que guardan la DIRECCIÓN como texto sin mirar `media` (oficios, servicios, autos, inmuebles y renta de
      artículos: `items.photos` por expresión regular) no la validan: quien mienta «privado» con el modelo caído puede pegar esa dirección ahí.
      Arreglo de fondo (F3 de Fotos a la medida): las fotos privadas a una llave privada servida con permiso; mientras, o validar esas direcciones contra `media`. (20 nov) — **✓ (21 nov, F3):** cerrado de fondo
      (una foto de destino privado no tiene dirección pública que pegar) y en cada catálogo: `fotosDeCatalogoOk` (visible, sin purgar, no
      privada, sin `rev_sin_c2`, del negocio o de quien guarda; por el id de la dirección). Guardián `fotosPrivadasConPermiso` (+ al revés).
- [x] **→ 9u** · **rev9u (punta a punta con Garage) no corrió fuera del CI:** esta sesión no tenía almacén (/api/medios da 503) ni el servidor
      de pruebas. Corrieron tipos, todos los guardianes, alreves9urevision 31/31, la prueba pura fotos9urevision y la migración 0196 dos veces
      sobre todas las anteriores (con el SQL de cada camino probado contra la base). Correr rev9u y com5d (su paso 13 cambió) en el CI dirigido.
      (R1+R2, 20 nov)
      **Hecho:** `rev9u` (66 ✓), `rev9u2` (46 ✓) y `com5d` corrieron en verde en el CI (confirmación completa 44856657972, 21 nov, todo dos veces sobre la misma base). `rev9u` salió INESTABLE una vez en la segunda
      vuelta (capa 4): anotado aparte.
- [ ] **→ 9u** · **El modelo de la segunda opinión es el «cotidiano» de El Compa** (Configuración › El Compa › modelo de cada papel; hoy Claude
      Haiku 5.5): cambiar ese modelo cambia también el de las fotos. Si hace falta separarlos, un papel nuevo en `compa_models`. (R2, 20 nov)
- [ ] **→ 9u** · **La segunda opinión en la subida contra el guardián compaSinRutaCritica:** El Compa nunca está en la ruta crítica, y la segunda
      opinión usa su modelo dentro de la subida (decisión AJ: en el mismo pedido, ≈ 8 s). Se permitió solo `lib/fotos-segunda-opinion.ts`, con
      tiempo límite y fallo cerrado (si no contesta, la foto queda retenida y la subida sigue). Confirmarlo con el fundador. (R2, 20 nov)

## Fotos a la medida — F3 · las fotos de destino privado (21 nov) — lo que quedó anotado
- [x] **→ 9u** · **Las pantallas todavía no piden `?w=` de una foto privada:** la ruta `/api/medios/privada/<id>?w=320|640|1080|1600` ya entrega
      la variante WebP con el mismo permiso, pero `fotoSrc`/`fotoFondo` (`packages/ui/src/foto.ts`) solo reconocen `/medios/n/…` y dejan pasar la
      dirección privada sin tocar: las miniaturas de una cita, solicitud o viaje bajan la maestra (≤ 1600 px). Arreglo: que reconozcan
      `/api/medios/privada/<uuid>` y agreguen `?w=<ancho>` (cambio del sistema de diseño; esta entrega no tocó `packages/ui`). (21 nov)
      **Hecho (21 nov):** `fotoSrc`, `fotoFondo`, `fotoCss` y `fotoSrcSet` reconocen `/api/medios/privada/<uuid>` y piden `?w=<ancho>`
      (prueba pura en `pruebas/alreves/alreves9ufoto.cjs`). Falta verlo servido con una foto real: lo corre el CI (aquí no hay almacén).
- [x] **→ 9u** · **fot9uprivadas y rev9u (F3) corren en el CI:** aquí corrió `fot9uprivadas` contra una base propia con todas las migraciones y la
      semilla (41/41) y nginx de verdad (`medios-nginx.test.sh`); NO corrieron la subida real ni la ruta servida (sin almacén: `/api/medios` da
      503). Correr en el CI dirigido `rev9u` (sus pasos F3: la fila privada, nada bajo n/, la ruta 200 para quien subió y 404 sin sesión u otra
      persona), `fot9uprivadas` y las 10 pruebas de esos flujos (`est4d`, `pq4e`, `pre4e`, `merc4p`, `merc9n`, `cit3e`, `renta4f`, `tra4y2`,
      `ayu4f`, `ayu4z`). (21 nov)
      **Hecho:** `fot9uprivadas` (47 ✓), `rev9u` y la regresión entera (con los 10 flujos) en verde en el CI (confirmación completa 44856657972, 21 nov, todo dos veces sobre la misma base).
- [ ] **→ 9u** · **Las fotos de antes bajo n/ que el barrido mueve:** 0197 marca como de destino privado las de una solicitud, cita, viaje,
      balanza, estimado, ayuda no privada y daño de renta, y `barrerPrivadas` las pasa a `privado/o/` de a 20 por minuto. Cómo saber que terminó:
      `select count(*) from media where rev_sin_c2 and not private and purged_at is null` → 0. Mientras tanto, la que falta se sigue viendo por su
      dirección vieja. Lo ya movido puede seguir en el borde de Cloudflare (`/medios/n/` se cacheaba un año): va con la purga del borde (9p). (21 nov)
- [ ] **→ 9u** · **El equipo en «Panel del dueño (solo lectura)» no ve las fotos privadas:** la ruta solo deja pasar al equipo con un caso
      ABIERTO de esa operación en su cola («Ayuda con…» o el daño de una renta). En la vista de solo lectura del panel, en una disputa o en el
      360° de una cita sin caso, la foto sale vacía (404). Decidir con el fundador si se abre (con motivo escrito y auditoría, como el vidrio
      roto) o se deja así. (21 nov)
- [ ] **→ 9u** · **Plazo de las fotos de destino privado:** no tienen purga propia (como antes de F3: vivían en n/ sin plazo). Las de una ayuda
      de Salud y Pro sí (90 días); decidir con el fundador si las de una cita, solicitud, viaje, balanza, estimado, daño y «Ayuda con…» de los
      demás rubros se borran a los N días de cerrar su operación, y construirlo con su guardián. No se inventó un plazo. (21 nov)
- [x] **→ 9u** · **Una privada de otra ruta (`privado/a/`, ayuda de Salud y Pro) en un destino público:** las consultas del atajo exigen
      `not rev_sin_c2` (que esas filas no tienen) y no `not private`; el Menú y los cinco catálogos ya exigen las dos. Si alguien pega el id de
      una foto de ayuda en la galería o el perfil, la dirección guardada sería `privado/a/…`, que no se sirve (se ve rota, no se filtra).
      Agregar `not private` a las 11 consultas del atajo (guardián `fotosRevisionPrivacidad`). (21 nov)
      **✓ 22 nov:** las 14 consultas de la clase exigen `not private` y `not rev_sin_c2` (dos no estaban en las 11: Publica al pasar la foto al negocio y la copia de la galería en novedades); `fotosRevisionPrivacidad` lo exige por lista y por clase (un destino público nuevo también); `ayu4m` manda la foto de una ayuda a mano a 8 destinos y ninguno la adjunta.
- [ ] **→ 9u** · **Vitrina, segunda ronda (22 nov, subió por la vía rápida de diseño, decisión AL):** (1) correr contra el servidor las pruebas de listas
      que no corrieron tras el cambio: `pat002`, `pat003`, `fi4b`, `cat9n2`, `a11y9c` (44 px de toque y 24 px a 1440 con la tarjeta nueva),
      `vec9m`, `nav9t`, `bus9t`, `cat9n` y toda la que nombre `/negocios`, `/c/`, `/buscar` o `/comunidad/hoy`; (2) al revés sin resultado
      confirmado: 8a, 8c, 7e, 8i, 9f3, 9n22, 9t8, 9tdinero, 9tpatrocinio, 9f, 9u, 9usql (releer con su código de salida); (3) horarios libres
      sin conectar: falta una consulta que dé el próximo hueco de varios negocios de una pasada (hoy `lib/citas.ts` sería un N+1 por tarjeta) y
      un parámetro para que el horario elegido viaje a la reserva; (4) capturas contra las de la entrega solo a ojo; (5) la nota nueva de
      Panel › Tu página › Fotos no se vio en pantalla; (6) la barra «Anterior / Siguiente» del teléfono tapa la tarjeta que queda debajo (ya era
      así) y `/sistema` imprime un TypeError de ChangeProposal sin datos; (7) el botón «Ordenar» en negocios de Comida que cotizan (REVISION).
- [ ] **→ 9b** · **Tanda 1 de la revisión del CI (22 nov), lo que queda por ver o hacer:** (1) ver servido el alcance con la API (`gh` dentro del
      trabajo «alcance»), el paso `entradas:` en la API de trabajos y `promover.sh` en seco contra una corrida real; (2) `gitListaConZ` deja como
      aviso tres archivos que aún listan sin `-z` (`apps/mobile/scripts/version.mjs`, `pruebas/e2e/sql9u.cjs`, `pruebas/infra/traza-sandbox.sh`);
      (3) `tub9b`, `alreves9u2` y `alreves9usql` no corrieron en local en esta tanda (faltaban `pngjs` y la base): los cubre la confirmación del
      CI; (4) `scripts/ci/corrida.mjs` lleva escritos los nombres de los trabajos del CI: al repartir en más partes o partir la verificación hay
      que cambiarlo en el mismo commit; (5) el resto del plan verificado (tandas 2 a 6: «al revés» con árbol idéntico, dirigidas en partes,
      esperas de 16 s, verificación en paralelo, reparto por duración, despliegue, herramienta de subida).
- [ ] **→ 9b** · **Tandas 2 y 3a de la revisión del CI (22 nov), lo que queda:** (1) tras SIGINT/SIGTERM el corredor de «al revés» no borra su copia
      de referencia (`/tmp/tolatino-alreves-ref-*`): `alParar()` debe quitarla si no hay apartados _(1 hecho el 26 nov, Sonnet: `alParar()` quita la copia salvo que tenga apartados o el árbol no haya vuelto; casos reales en `alrevesSeguro`)_; (2) `tub9b` necesita `pruebas/herramientas`
      instalado en local (`pngjs`); (3) segunda pasada local completa de las 21 pruebas sin las esperas de 16 s (corrió una entera y otra de 16; en
      el CI pasaron las 22 en la dirigida 45006294341); (4) `compa7g` («sin ids crudos ni el teléfono de la cuenta») falló una vez en base nueva
      según el orden y pasa sola: inestable por mirar; (5) `scripts/ci/corrida.mjs --produccion` necesita `REPO` cuando `gh repo view` no responde:
      que lo saque del remoto de git _(5 hecho el 26 nov, Sonnet: `repoDeRemoto` en `scripts/ci/corrida.mjs` lee `git remote get-url origin` —https, ssh y la URL del proxy local— cuando `gh repo view` falla; casos en `alreves9o`)_.
- [x] **→ 9t** · **Caché de Configuración, del producto (lo vio la tanda 3a, no se tocó):** (1) `lib/config.ts:123-126` guarda la caché al volver de la
      consulta sin mirar si llegó un aviso entre medias: una lectura que salió antes del cambio puede dejar el valor viejo hasta 15 s; el mismo
      patrón en otras nueve cachés (arreglo: contador de generación); (2) hay tres conexiones `LISTEN` por proceso (una por capa de Next) y
      `escuchandoConfig()` no la llama nadie: mostrarla en Sistema › Salud y dejar una sola escucha por proceso; (3) una espera fija puede tapar
      otro límite de reloj sin decirlo (`llave9t` cubría los 30 s entre dos códigos al mismo teléfono): el guardián `sinEsperaFijaLarga` ya obliga
      a escribir el motivo. (22 nov)
      **✓ 22 nov:** (1) eran 15 cachés con aviso, no 9; todas pasan a `lib/cache-aviso.ts` (`cacheConAviso`, contador de generación): `cachegen9t` reproduce la carrera en las 15 (16 fallas contra el código anterior, 76/76 con el arreglo) y `cfgcarrera9t` la fuerza contra el servidor con candados de la base; mismos vencimientos y ninguna consulta de más por petición; guardián `cacheConGeneracion` (`alrevesCacheGen`, 13). (2) Una sola escucha `LISTEN` por proceso (antes 2–3) y su estado en Sistema › Salud («Cambios al instante»), con su ayuda ES/EN.
- [ ] **→ 9b** · **Tanda 4 de la revisión del CI (22 nov), lo que queda:** (1) regenerar `pruebas/reparto.json` (sin `--rebalancear`) con tres corridas
      verdes de 8 partes posteriores a la tanda 3a: la parte 8/8 tardó 19,1 min y la 5/8, 12 (se repartió con duraciones de antes y con 60 s
      supuestos para `cfgcal9b`, `nota9u2` y `tarAK`); rebalancear solo en un commit propio con su confirmación; (2) las dirigidas con `solo` y el
      valor por omisión abren 8 carriles y los que quedan sin pruebas salen verdes: hasta tener la matriz calculada (min(4, nº de pruebas)), lanzarlas
      con `partes=4`; (3) `cms9f3` salió INESTABLE en la corrida 45015746411 (error de hidratación 418 de React en `/privacidad`, teléfono EN): es de
      la clase «la página pinta distinto en servidor y cliente»: mirar la causa; (4) `com5d` deja encendido el puerto 8790 _(hecho el 26 nov, Sonnet: lo cierra al terminar, al fallar y al salir si lo levantó ella)_; (5) `compa7d` elige sus
      requisitos con un nombre que no está escrito en el código (anotado en `dinamicos` del reparto); (6) ver servida una corrida con
      `confirmar=si` (12 trabajos de confirmación a la vez) y los anchos en 8 partes, 4 a la vez. _(1) hecho el 24 nov (c68a92a, rebalanceado: la más
      larga iba 12 % sobre la media; confirmación 45482417517 en verde, dos seguidas 24–31 min y barajada 12–21 min por parte). (3) `cms9f3` no se
      repitió en las 24 partes de tres corridas del 24 nov (sin inestables ni error 418). (6) la confirmación del 24 nov corrió con `confirmar=si`._
- [ ] **→ 9o** · **Tanda 5 de la revisión del CI (despliegue del sandbox, 22 nov), lo que queda:** (1) ver servido en `/estado/` tras el push a
      `pruebas`: «deploy.sh OK», la línea de tramos, el tramo de migraciones en pocos segundos, y en una segunda subida sin cambios de la app «imagen:
      no cambió… se reutiliza»; la página de mantenimiento (503) durante el cambio; el primer despliegue lo hace todavía el `tolatino-sync` viejo;
      (2) la app se recrea en cada subida aunque la imagen no cambie, porque `/api/salud` lee el commit del entorno: arreglo de fondo en `apps/`;
      (3) `traza-sandbox.sh` compara contra HEAD por omisión (en el CI, consigo mismo): es una comprobación manual contra una revisión fija;
      (4) _hecho (27 nov, Sonnet):_ `migracionReversible` caza, desde la 0228, un `add constraint` check/unique/primary key/foreign key/exclude (y un
      `create unique index`) sobre una tabla que ya existía, y un `create or replace function` con la misma firma de una función que ya existía, si la
      migración no trae `-- compatible: <por qué la app anterior no lo rompe>` (un check o foreign key `not valid` no la necesita; al revés en
      `alreves9o`); (5) 16 migraciones viejas no traen `begin/commit` (no se tocan; las nuevas las vigila `migracionConTransaccion`); (6) `infra/produccion`
      no tiene nada de esto (copia buena de nginx, avisos que no cortan, comprobar el commit servido, `bash -n` del sync): va con la fase 9;
      (7) `com5g` salió INESTABLE otra vez (corridas 44972632142 y 45029130411): mirar la causa; (8) sin azul/verde: si la app nueva arranca y no
      contesta, queda la página de mantenimiento hasta el siguiente push.
- [ ] **→ 9o** · **Tanda 6 de la revisión del CI (herramienta de subida, 22 nov), lo que queda:** (1) `subir.mjs --dirigida` no se ha visto correr de
      punta a punta (`--subir` sí: 3d2aa87 y un push de documentos); verlo en la primera dirigida real; (2) del veredicto quedó fuera: un trabajo del CI
      que en cada push a `main` compruebe que hubo evidencia, la auditoría de pushes sobre el registro de GitHub, que `deploy.sh` no despliegue una cabeza
      de `pruebas` que no venga de `main`, una cola si GitHub no responde, y partir `guardianes/run.mjs` por temas; (3) reglas de rama de GitHub (bloquear
      empujes forzados y borrado en `main` y `pruebas`): solo las puede poner el fundador; (4) la clase «sensible» hoy solo avisa, no exige más;
      (5) la herramienta enseña de guardianes la primera línea de la salida en vez de «sin fallos» _(hecho el 26 nov, Sonnet: `lineaDeResumen` en `subir.mjs` muestra el resumen o los fallos; 3 casos en `--casos`)_; (6) `alreves9u2` y `alreves9usql` necesitan la
      base local y no corren en una copia de trabajo sin ella; (7) la corrida programada sigue en el grupo de `main`; (8) el puerto único de las
      pruebas (commit 04b14e2 sin integrar; 159 pruebas con `localhost:3100` fijo).
- [x] **→ 9u** · **Fotos que no se pueden adjuntar se ignoran en silencio (22 nov):** galería, portada, equipo y eventos contestan `ok` y no la adjuntan, en vez
      de rechazarla con un mensaje; `equipoGuardar` con un id que no adjunta deja vacía la foto del perfil del equipo (ya pasaba antes). Que rechacen con
      mensaje. En `ayu4m` no se mandan a mano Publica tu negocio, la invitación del equipo ni eventos (los cubre solo el guardián).
      **✓ 22 nov:** galería, portada, equipo y eventos rechazan con el mensaje que ya usaban perfil/logo y Comunidad/reseñas/novedades, y todo o nada (se deshace el pedido entero; la foto del equipo ya no se vacía). Guardián `fotosAdjuntarTodoONada` (`alreves9ufotostodo`, 15); `ayu4m` lo manda a mano, también a un evento. Queda `logoPoner` (línea aparte).
- [ ] **→ 9t** · **Armar el archivo de «Descargar mis datos» de una cuenta grande pide ~1,3 GB de pico (22 nov):** ya no es el ZIP (va a disco) sino lo que
      deja cada parte de 20.000 filas (JSON con sangría, CSV y compresión): partes más chicas o escribir el JSON por partes. «Exportar sus datos» del
      equipo (`acciones-usuarios.ts`) sigue armando el ZIP en memoria y lo devuelve en base64. La ruta pone `content-length` y el navegador lo recibe vacío: mirar por qué.
      **22 nov, a medias (sigue abierta):** cursor de a 2.000 filas y cada parte sale fila por fila al flujo de compresión; el archivo es idéntico byte a byte (`zip9tpartes`). En el servidor el armado pasa de +809 a +564 MB (texto normal) y de +804 a +705 MB (texto al azar). Queda: no tener en memoria las filas de la parte (cambia los archivos de dentro: decisión del fundador), «Exportar sus datos» del equipo (arma en memoria y devuelve base64) y el `content-length` vacío en el navegador.
      **26 nov, hechos el equipo y el `content-length` (sigue abierta solo por las filas de la parte, decisión del fundador):** «Exportar sus datos» va por el camino de la persona: la acción aparta una fila de `data_exports` (`requested_by` = quien la arma; migración 0227: «uno vivo a la vez» y la pantalla, los topes, bajar y el barrido de la persona miran solo `requested_by is null`), arma a disco, sube al almacén privado y deja la auditoría de siempre al quedar lista; vuelve solo el id y la pantalla lo baja con un POST a `/api/admin/usuarios/archivo/<id>` (un uso, 10 minutos, solo quien lo armó, `usr:exportar` y la ciudad revisados en cada descarga; GET no lo gasta); el barrido lo saca del almacén bajado, vencido o cortado. Mismo archivo byte a byte que el de la persona (`expeq9t`). **El `content-length`:** no era el archivo (llega entero) sino la cabecera: Next 15 (`send-response.ts`, `FORBIDDEN_HEADERS`) quita `content-length`, `content-encoding` y `transfer-encoding` de toda respuesta de una ruta, así que sale «chunked» y el navegador no sabe el total (sin barra de progreso). Medido en local: 200, sin `content-length`, `transfer-encoding: chunked`, cuerpo = `data_exports.bytes`; nginx no la comprime (`nginx-pruebas.conf` y `nginx-produccion.conf` no tocan `gzip`; el de fábrica de Debian solo comprime text/html). Se quitó el `content-length` que ponían la ruta, `entregarPrivado` y el APK de prueba (nunca llegaba); guardián `exportacionEnFlujo` (alreves9texpflujo). Para un tamaño real en el navegador habría que servirlo desde nginx (`X-Accel-Redirect` al almacén): infraestructura, sin hacer.
- [x] **→ 9u** · **Lo que la auditoría del archivo dejó anotado (22 nov):** (1) migración propuesta, sin escribir: `support_messages` con `check (sender = 'user'
      or user_id is null)`, para que un mensaje del equipo no pueda entrar nunca al archivo de una persona (hoy no hay fuga; `nota9u2` lo comprueba en toda
      la base); (2) salen en el archivo de la persona `tickets.door_name` (el nombre del portero, otra persona) y `media.rev_llave` (la ruta interna de la copia
      de revisión): quitarlos; (3) `pausas.cot`, `pausas.staff`, `equipo[].hidden` y `ver.selloNote` llegan a secciones del Panel que no los pintan.
      **22 nov, hechos (2) y (3); sigue abierta por (1), la migración de `support_messages`:** (2) lista `internas` en `mapa-de-datos.json`: `tickets.door_name` y `media.rev_llave` ya no salen en el archivo. Corrección: `door_name` no es el nombre del portero sino el texto de búsqueda de la puerta (nombre del invitado que escribió el negocio, del titular y de su cuenta, en minúsculas y sin acentos); se quita igual por traer un nombre que escribió otra persona. (3) `pausas.cot`, `pausas.staff`, `equipo[].hidden` y `ver.selloNote` viajan solo a la sección que los pinta (`nota9u2` 3c: 52 comprobaciones).
      **✓ 22 nov (0211):** (1) check `support_messages_equipo_sin_persona` validado; `nota9u2` comprueba que la base rechaza una respuesta del equipo, una nota interna y un mensaje del sistema con `user_id`.
- [ ] **→ 9t** · **El toque de «Llamar» que se perdía en Safari, lo que queda (22 nov):** el toque (llamar, cómo llegar, compartir, escribir) ya sale por
      `lib/contar-toque.ts` (sendBeacon / keepalive → `/api/toque`, mismas reglas; guardián `toqueSobreviveSalida`). (1) `entroPatrocinado`
      (`acciones-patrocinio.ts`, `Patrocinados.tsx`) es de la misma clase: una acción del servidor seguida de `tel:` o del mapa; pasarlo a la misma vía y
      ampliar el guardián. (2) `beta8f` (iPad) lanza el error 10 ms después de `load`, antes de que el colector se monte: de la prueba, y un límite real
      menor (se pierden errores de los primeros instantes). (3) `evt6h` en escritorio no espera al service worker ni a que el boleto quede guardado antes de
      cortar la señal: de la prueba. (4) Verlo en un iPhone real: Llamar en una tarjeta y en la ficha, y en el panel del negocio Estadísticas › contactos sube 1.
      **22 nov (segunda parte):** en WebKit el beacon llegaba casi siempre, no siempre (CI 45060882235). Ahora hay una **bandeja de salida** (`lib/contar-toque.ts`): el toque se anota en el teléfono antes de mandarlo, se reintenta a los 1,5 s, al volver a la página y al montar la app, y solo un 204 lo saca; tope de 9 minutos. `lib/toques.ts` lleva un candado por persona y negocio (dos copias a la vez se contaban las dos). (1) hecho: `entroPatrocinado` va por la misma vía con sus reglas intactas (no es dinero: el patrocinio es a precio fijo). **Queda:** verlo en un iPhone real (que el reintento corra con el diálogo de `tel:` abierto); una persona sin sesión cuyo beacon llegó, cuyo reintento falló y que vuelve desde otra red puede contarse dos veces: lo cierra una columna única `contact_taps.tap_key` (migración propuesta, sin escribir); `entroPatrocinado` traga los errores de la base (204): si la base falla en ese instante la entrada se pierde.
      **22 nov (tercera parte):** visto en WebKit (CI 45078878395): en iPhone SE e iPad pasan todos los casos del toque, incluidos «abortado en el camino» y «se queda colgado» («en camino» caduca a los 4 s; los reintentos van sin `keepalive` y no esperan al envío anterior). Migración 0211: `contact_taps.tap_key` y `sponsorship_entries.tap_key` únicos, el id del toque viaja (`toque`) y `entroPatrocinado` da 500 si la base falla, para que la bandeja reintente. **Queda solo:** verlo en un iPhone real (que el reintento corra con el diálogo de `tel:` abierto).
- [x] **→ 9t** · **Lecturas en paralelo de las cadenas tras un aviso (22 nov):** la primera petición después de un cambio hace de 1 a 3 lecturas de `cms.ts
      editadas` dentro del mismo render (ya pasaba); `juntar: true` en esa copia.
      _hecho (27 nov, Sonnet):_ `EDITADAS` (`lib/cms.ts`) lleva `juntar: true` (las otras dos que lo necesitaban ya lo tenían: `EDICIONES`, `CRED`). Prueba: `cachegen9t` parte C, tres `cadena()` a la vez (ES, EN, ES) dan UNA consulta a `cms_strings`, en frío y tras un aviso, y las tres ven el valor nuevo; sin el arreglo (`CACHEGEN_REF=HEAD`) da 3 y 3 (rojo), con él 79/79. El vencimiento y la carrera de generación no cambian (`cachegen9t` A y B enteras y `alrevesCacheGen` 13/13 verdes: `juntar` ya guardaba la generación).
- [x] **→ 9u** · **Fotos privadas a la medida, lo que queda (22 nov):** (1) las privadas de Mensajes, ayuda, entrega y reclamo subidas antes del 22 nov no tienen
      variantes (se sirven enteras, nunca rotas): falta una migración con el índice parcial `media_privadas_ruta_sin_variantes_idx` y registrar en el barrido
      `barrerVariantesDeRuta` (escrito y apartado: sin el índice recorrería `media` entera cada minuto); (2) `cifrasFotosPrivadas` (Super Admin) no cuenta esas
      cuatro familias; (3) el documento de un reclamo ya purgado da 500 en `/api/admin/reclamo/<CL>` (no mira `purged_at`): que dé 404; (4) falta la medida de
      una conversación con 10 fotos (guion listo, no corrió).
      **22 nov, hechos (1), (2) y (3) (migración 0210); sigue abierta por (4), la medida de 10 fotos:** (1) índice parcial `media_privadas_ruta_sin_variantes_idx` y `barrerVariantesDeRuta` en el barrido (20 por tanda, hasta 5 tandas; una que falla no para a las demás; nunca una purgada u oculta): con 2 M de filas la vuelta lee 6 páginas en vez de 53.435; (2) las cifras privadas cuentan Mensajes, ayuda, entrega y reclamo; (3) el documento de un reclamo purgado da 404, y toda ruta de fotos privadas mira `purged_at` (guardián `fotosPrivadasConPermiso` §13 y §14).
      _hecho (27 nov, Sonnet) (4):_ el guion no estaba en el repo; se escribió `scripts/sandbox/medir-conversacion-fotos.cjs` (solo contra un servidor local; deja la base como la encontró) y corrió contra un servidor propio (`servir.sh basico`, :3122, base local). Conversación de un vecino de ejemplo (5705550433; la de Marisol de la semilla no se toca) con Sabor Dominicano, 10 mensajes con una foto de 4032×3024 (~5,4 MB, ruido: peor caso) cada uno, por la pantalla de verdad. **Subir:** el servidor contesta en 912–1093 ms por foto (mediana 971 ms; enderezar, JPEG sin metadatos a 1600×1200, variantes 320/640/1080/1600 y almacén), 54,2 MB en total hacia arriba. **Abrir la conversación (iPhone 13, sin caché):** la pantalla pide las 10 con `?w=640` (WebP, 146,6 KB cada una = 1,43 MB en total, 61–147 ms cada una) y queda quieta a los 2,8 s; abierta otra vez baja lo mismo (`private, no-store`: no hay caché del navegador). Las mismas 10 enteras (sin `?w=`) serían 8,00 MB: se baja el 17,9 %. **Panel del negocio (escritorio 1440):** las mismas 10 de 640 (1,43 MB), quieto a los 3,2 s. **Presupuesto:** el guion no compara con ninguno (no hay uno escrito para esto); deja los números para fijarlo. Salvedades: las fotos de prueba son ruido (no comprime: una foto real pesa menos), local sin red real ni Cloudflare, y sin el servicio de imágenes las fotos entran «en revisión» (el guion las pasa a visibles por SQL solo las suyas). Quedan 30 archivos sueltos en el almacén local por corrida (las filas se borran; los casos de `medios` y sus marcas son de solo inserción y quedan cerrados). No hubo que tocar el producto.
- [ ] **→ 9o** · **Índices sobre tablas grandes en producción (22 nov):** las migraciones crean los índices dentro de la transacción (el guardián
      `migracionConTransaccion` prohíbe `create index concurrently`): con 2 M de filas en `media` son ~0,3 s de escrituras esperando. Decidir antes de
      abrir: `set local lock_timeout` en las migraciones que tocan tablas grandes, o una vía fuera de transacción para producción (aflojar ese guardián es
      decisión del fundador).
      **22 nov, avance (sigue abierta):** la 0211 lleva `set local lock_timeout = '3s'`: con 2 M de filas de `contact_taps` la tabla queda tomada 125–150 ms (en caché); con otra sesión leyendo falla a los 3 s sin aplicar nada. Falta la medida en frío, qué hace `deploy.sh` cuando una migración falla por ese tope, y la decisión sobre la vía fuera de transacción.
      **26 nov, hecho por Opus (sigue abierta por la decisión del fundador y la medida en frío):** guardián `migracionConTope`: desde la 0227, toda migración que toca una tabla grande (21, con la carga de 1M, las dos medidas con 2 M y los libros de pedidos, cobros y auditoría; la lista en fase9-apertura.md §3.5) lleva después de `begin;` `set local lock_timeout` (≤ 10 s) y `set local statement_timeout` (≤ 5 min). Qué hace el despliegue cuando choca: `migrar.sh` reintenta 3 veces cada 20 s (solo `lock_timeout` y solo un archivo con su transacción; nada queda aplicado), y si sigue ocupada se detiene diciendo el archivo y «lock_timeout»: en el sandbox la app no se cambia y `tolatino-sync` lo reintenta a los 15 min; en producción el azul/verde anota «fallo» con ese motivo, abre `migracion-mala` y sigue la versión anterior. Probado contra Postgres 16 (`migrar.test.sh` 24/24: tabla ocupada 30 s → falla en segundos en 2 intentos sin aplicar nada; ocupada 1,5 s → entra al reintento; `statement_timeout` → no se reintenta). `migracionConTransaccion` sin tocar. **Queda:** la decisión del fundador sobre `create index concurrently` fuera de transacción (REVISION, con recomendación) y la medida en frío.
      **29 nov (0252 y 0257):** con la tabla llena, en producción van con `create index concurrently` (fuera de la transacción), no como las
      migraciones los crean aquí: `notifications_ref_idx` (0257: 2,8 s con 2 M de avisos, que es lo que esperan las escrituras de avisos) y
      `audit_entries_at_idx` (0252: ~1 s con 1,5 M de auditorías). En la fase 9 las dos tablas nacen vacías.
- [x] **→ 9u** · **(Hecho el 23 nov: la carrera de la purga cerrada —`fotosFuera` lee el ancho de la maestra con `anchoDeMaestra` antes de borrarla, así la variante de ese ancho que el barrido guarda en ese momento también sale; `fot9uprivadas` la ve roja sin el arreglo («quedan: 900»)—; el 404 único de las seis rutas del almacén privado (Mensajes, ayuda, entrega, reclamo, destino privado, revisión) va con «private, no-store» y el reclamo ya no arma 404 a mano; guardián `almacenPrivadoSinQuinientos` (cada ruta que lee del almacén privado anotada con su respuesta sin archivo, ninguna lo lee por su cuenta, cada `abrirObjeto` mira su null), al revés `alrevesAlmacenPrivado` 17/17; punta a punta `msg9t`, `ayu4m`, `neg9n`, `rec1j` y ahora `rev9u` (destino privado): 404 privado al dueño y lo mismo de siempre al ajeno.)** **Un archivo que falta en el almacén con la fila viva da 500** en las rutas de fotos privadas (Mensajes, ayuda, entrega, reclamo): que dé
      404. Y una carrera estrecha: si una cuenta se purga mientras el barrido genera una variante de ancho nulo, puede quedar un archivo privado huérfano
      que nadie sirve (cerrarla pide tocar `datos/purgar.ts`).
      **22 nov, hecha la primera frase (sigue abierta por la carrera de la purga):** las cinco rutas dan 404 (el mismo de «no tienes permiso») y el renglón de «vio la foto» del equipo se deja solo cuando el objeto existe y va a salir (`entregarPrivado`, `alEntregar`): un archivo ausente no deja renglón, y la foto no sale sin el suyo. `fotosPrivadasConPermiso` (15), `alreves9uprivadas` 92.
- [x] **→ 9u** · **`logoPoner` quita el logo anterior antes de validar la foto nueva (22 nov):** si la foto no pasa el filtro devuelve el error sin deshacer
      (`tx` solo deshace si se lanza): el negocio se queda sin logo. Lanzar dentro de la transacción, como las demás acciones de fotos, y sumarlo al
      guardián `fotosAdjuntarTodoONada`.
      **✓ 22 nov:** lanza dentro de la transacción y devuelve «Esa foto no existe.»; el logo anterior queda puesto (`ayu4m` lo comprueba). `fotosAdjuntarTodoONada` incluye el logo (`alreves9ufotostodo`, 21).
- [x] **→ 9t** · **`tarAK` en iPad: el nombre larguísimo no se corta con elipsis dentro de la tarjeta (22 nov):** «el nombre larguísimo se corta con
      elipsis, en una línea y dentro de la tarjeta» falla las dos veces en el ancho de iPad (WebKit; CI 45078878395) y pasa en iPhone SE y escritorio. Estaba
      tapada: la prueba fallaba antes, en el toque. Es de la tarjeta Vitrina (su segunda ronda está parada): ver con captura si es de la pieza o de la prueba.
      Mientras tanto la corrida nocturna de `anchos` sale roja por esto.
      _hecho (28 nov, Sonnet):_ no era de la pieza: la prueba medía las tarjetas del teléfono a 834 de ancho (con 834 el nombre cabe), y ya se corrigió con `ENT.anchoPropio` (390). Comprobado en WebKit de verdad (iPad Pro 11, `--dispositivo ipad`): 115 ✓ tres veces seguidas, incluido «el nombre larguísimo se corta con elipsis, en una línea y dentro de la tarjeta»; Chromium 2 veces (115 ✓). Sin cambio de CSS, no hay captura antes/después.
- [x] **→ 9u** · **Aceptar un código de equipo y «Publica tu negocio» ya no ignoran una foto que no se adjunta (23 nov):** la invitación rechaza con
      «Esa foto no existe.» y no gasta el código; Publica rechaza con «Una de las fotos ya no está. Súbela otra vez.» en F1 y no crea nada a medias. Todo
      o nada dentro de la transacción; guardián `fotosAdjuntarTodoONada` (alreves9ufotostodo 40/40); punta a punta `pan9n2` y `publica`.
- [ ] **→ 9u** · **Publica tu negocio: el aviso no dice cuál foto falla (23 nov):** el texto es el de varias fotos; decirlo por foto pide copy nuevo
      (decisión del fundador, en REVISION).
- [ ] **→ 9t** · **Tope de subidas de fotos, lo que queda (22 nov):** (1) pasar `FOTOS_A_LA_VEZ`, `FOTOS_DENTRO` y `FOTOS_ESPERA_MS` a Configuración (migración);
      (2) con 2 turnos en 4 núcleos, 5 fotos a la vez tardan ~0,5 s más que antes: decidir el número con la carga; (3) una fila de «subidas rechazadas» en
      Sistema › Salud (hoy se ven como errores del servidor, grupo «Subida de fotos llena»); (4) el 503 temprano en Safari mientras el teléfono todavía manda
      la foto, sin probar en un teléfono; (5) `carpetaVideo` se usa también para fotos: renombrarla; (6) OK del fundador al texto del aviso (REVISION);
      (7) `rev9u`, `beta8f` y `sop7b` con este cambio solo corrieron en el CI; `/api/repartidor/foto` la cubre solo el guardián.
      **23 nov:** (1) hecho, migración 0212, Configuración › Apps (`fotos_a_la_vez` 2 [1–4], `fotos_dentro` 16 [6–32], `fotos_espera_s` 30 [5–60]); sin
      consulta de más por subida (medido: 8 sentencias por subida, ninguna a `config_keys`); si Configuración no responde, los de fábrica. (3) hecho, fila
      en Sistema › Salud. (5) hecho, `carpetaSubida`. (2) medido: 5 a la vez tardan 2,85 / 2,07 / 2,26 s con turno 2 / 3 / 4 y el pico con 20 es 738 / 734 /
      756 MB; se recomienda 3, decisión del fundador en REVISION. Siguen abiertos (2) la decisión, (4), (6) y (7).

## Abogado y contador: las dos listas (23 nov)
- [x] **→ 9s** · **`docs/legal/para-el-abogado.md` (50 preguntas, 34 bloquean abrir) y `para-el-contador.md` (12, 9 bloquean), ES y EN:** cada línea
      abierta del abogado y del contador tiene su pregunta; la tabla «pregunta → línea» está al final de cada documento.
- [ ] **→ 9s** · **Cerrar las líneas del abogado y del contador** con esa tabla cuando lleguen las respuestas.
- [x] **→ 9s** · **(Hecho el 23 nov: Privacidad, IA y Cookies corregidos, lista cerrada `docs/legal/terceros.json`, guardián `tercerosDeclarados`,
      al revés `alrevesTercerosLegales` 17/17; las versiones nuevas quedan en borrador hasta que el fundador las publique.)** Privacidad e Inteligencia artificial decían que la revisión de fotos no sale de nuestros servidores: desde la decisión AJ la segunda
      opinión manda la imagen reducida de la foto dudosa a Anthropic (`lib/fotos-segunda-opinion.ts`). Corregir los dos textos antes de mandarlos al abogado.
- [ ] **→ 9s** · **Mandar al abogado los 14 borradores de `docs/legal/us` y `us-pa` junto con la lista** (la lista lo promete; el paso 9-2.1 del tablero
      solo nombra la lista).
- [ ] **→ 9s** · **Licencias de Transporte y Fiestas con abogado** (PUC de PA, USDOT/MC, CDL, limosina y party bus): lista por tipo sin verificar; hoy el
      servidor bloquea reservar sin la autorización válida (`lib/viajes.ts`). Pregunta A-42.
- [ ] **→ 9s** · **Mercados y tiendas: qué productos son exentos y cuáles pagan 6 %** (hoy el negocio marca 6 % o exento por producto, sin regla por
      sección). Pregunta C-05.
- [x] **→ 9o** · **(Hecho el 23 nov, migración 0213: Super Admin › Sistema › Integraciones › Proveedores; lector único `lib/llaves-proveedores.ts` —el
      entorno manda, si no el llavero—; «Probar»; Salud; guardianes `llaveProveedorUnSoloLector` y `llaveProveedorSinFuga`, `alrevesllaves` 32/32, punta a
      punta `prov9v`.)** Las llaves de terceros que necesita el servidor no tenían camino por el formulario seguro: lo que guarda el formulario es un
      secreto de red que Claude no lee, y `scripts/produccion/sellar.sh` necesita el valor. Construir el camino por el llavero del Super Admin
      (Integraciones › Llaves) para Stripe, Telnyx, WhatsApp, SES y Anthropic; la variable de entorno queda de respaldo. Decisión en REVISION.
- [x] **→ 9b** · **(Hecho el 23 nov: fronteras de letra con tildes; la tabla de frases pasa de cazar 13 de 59 a 59 de 59 y de rechazar de más 3 de 49
      a 0; guardián `compaFronteraConTilde`, al revés `alrevesFronteraTilde` 16/16; de paso `idiomaDe` ya cuenta «qué».)** El verificador de El Compa no cazaba «Ya cancelé», «Te devolví», «Cambié tu teléfono» (lo encontró la batería):
      `lib/compa/verificar.ts` (`HECHO`): `\b` después de una vocal con tilde no es frontera, así que esas frases pasan como si no afirmaran una acción
      hecha. Solo caza «Listo, …» y las formas en inglés. Arreglar con fronteras que entiendan tildes, guardián y al revés.
- [x] **→ 9b** · **(Hecho el 23 nov: `elegirOperacion` —referencia, negocio, tipo, fecha; varias → pregunta cuál; de otra persona → nada—, guardián
      `compaEligeLaOperacion`, al revés `alrevesEligeOperacion` 24; batería con reglas 70,1 → 72,5 %.)** Reglas y simulador de El Compa: con «cancela» preparaban la primera operación cancelable sin mirar de cuál habla la persona
      (`modelo-reglas.ts`, `modelo-simulador.ts`; casos `vec-036` y `vec-042` de la batería). La acción pide confirmación, pero propone la equivocada.
- [x] **→ 9q** · **La batería reproduce el camino de `conversacion.ts`, no lo llama** (`scripts/compa/bateria/motor.mjs`): un cambio en el orden de pasos
      del servidor no se vería solo. Y la búsqueda de ayuda de Postgres no corre en la batería (mide al modelo, no a la búsqueda).
      _hecho (28 nov, Sonnet):_ la batería LLAMA a `conversacion.ts` (`turno`, `turnoPanel`, `respuestaAuto`, `borradorCopiloto`; `respuestaAuto` se exporta
      para eso), cargado con `ts-servidor.cjs` en `scripts/compa/bateria/servidor.mjs` + `camino.mjs`, contra la base de pruebas (`DATABASE_URL`; sin ella el
      corredor sale con 8) y con la búsqueda de ayuda REAL de Postgres (`trozosCompa` con sus sinónimos). Lo único cambiado por un doble está en una lista
      cerrada que el guardián `bateriaCompaFija` vigila (los lectores de contexto del escenario, la persona, las acciones guardadas, los avisos y el modelo
      envuelto para contar y poner tope); `tapar`, `reglas`, `verificar`, `tope` son los reales, solo envueltos para anotar el ORDEN, y `revisarOrden`
      falla la pregunta si el servidor lee sin tapar, busca ayuda o llama al modelo antes de decidir, llama sin reservar en el tope, no verifica o no anota el uso.
      Sigue el simulador de modelo por defecto (sin llamadas ni dinero). Al revés: `alrevesBateriaCompa` 39/39 (cambia `conversacion.ts` y la batería cae con
      «orden_de_pasos»). **Cambia lo que mide:** con la búsqueda real el simulador pasa de 69 % a 59 % (más fuentes «sin ficha» citadas por la búsqueda real
      en preguntas que el caso no esperaba): es lo que vería el vecino, y afinar la búsqueda o los casos queda para quien mida con el modelo real. La batería
      deja filas en la base de pruebas (personas +1570555 7000-9999, conversaciones y borradores del copiloto): `compa7c` ya no cuenta las del copiloto.
- [ ] **→ 9s** · **Lo que sigue [pendiente] en Privacidad, IA y Cookies (23 nov):** cuánto conserva Anthropic lo que recibe y si se contrata retención cero
      (el guardián prohíbe afirmarla mientras `terceros.json` diga «pendiente»), las cookies de Stripe en la pantalla de pagar, Cloudflare y el proveedor
      de servidores. Preguntas A-04 y A-11.
- [x] **→ 9u** · **(Hecho el 23 nov: no eran 17 sino 647 fotos de `packages/taxonomy/paginas.json`; ahora son WebP propios en `apps/web/public/paginas`
      —5,8 MB—, la CSP de producción no lista hosts de fotos, el sandbox suma Pexels solo con `TOLATINO_ENTORNO=pruebas` por su semilla; guardián
      `sinFotosAjenasEnProduccion`, al revés `alrevesSinFotosAjenas` 24/24.)** Las portadas de las categorías venían de Pexels también en producción: `packages/db/seeds/paginas.sql` (17
      direcciones de images.pexels.com) lo aplica `migrar.sh` en todo entorno; el navegador de cada visitante se las pide a Pexels. La línea «Fotos de
      ejemplo del sandbox» (11 nov) decía que eran solo de la semilla de pruebas: no era cierto para estas 17. Pasarlas a fotos servidas por nosotros.
- [ ] **→ 9s** · **Google Play, «no se comparte con terceros»** (`SistemaAppsTiendas.tsx`): confirmar con el abogado si vale con Anthropic y Stripe como
      proveedores (añadido a A-11).
- [ ] **→ 9u** · **Con el revisor propio de fotos apagado o caído, toda foto pública nueva va a la segunda opinión** (`fotos-decision.ts`), no solo las
      dudosas. Falla cerrado y tiene tope de gasto; decisión del fundador en REVISION (dejarlo o retener sin consultar).
- [ ] **→ 9q** · **El Compa, con el modelo real: medir cuántas respuestas descarta `dice_que_hizo`** desde el arreglo del 23 nov. _Hecho (27 nov,
      Sonnet), lo construible sin el modelo:_ el verificador (y el del copiloto) recibe los números de las operaciones canceladas y de las no canceladas
      (`canceladasNum`, `activasNum`, de `contexto-vecino` y `contexto-copiloto`) y acepta «Ya quedó cancelada» / «is now cancelled» SOLO si la respuesta
      nombra el número de una cancelada y de ninguna activa (o si la única operación del contexto está cancelada); lo demás de `HECHO`
      («cancelé», «ya está hecho»…) no se relaja (tabla `CASOS_CANCELADA`, guardián `compaFronteraConTilde`, al revés en `alreves7c`; sin caso nuevo en
      `compa7c`, que usa respuestas simuladas). **Abierto:** medir con el modelo real cuántas respuestas siguen cayendo por `dice_que_hizo`.
- [x] **→ 9u** · **(Hecho el 23 nov: `nombraA` con fronteras de letra y bandera u —el guion ya no se escapa, una lista vacía no casa con todo—; la misma clase en el filtro de Comunidad: «123 Añasco St», «45 Elías Dr» pasaban sin rechazo; guardián `fronteraConTildeEnDatos` en todo `apps/web/lib` y `app` con los datos que no se leen en el archivo y las tablas `CASOS_CIUDAD` y `CASOS_DIRECCION` contra el código real, al revés `alrevesFronteraDatos` 16/16.)** `lib/ciudades/launch.ts`: la expresión con `\b` fallaría con un nombre de ciudad que acabe en tilde (hoy todos son ASCII).
- [ ] **→ Paquete 9-1** · **`TELNYX_API_KEY` de producción: el círculo SMS y llavero (23 nov).** A producción solo se entra por SMS, y poner una llave
      en el llavero también pide un código por SMS: sin Telnyx no se entra, y sin entrar no se pone Telnyx. La del primer día tiene que llegar por el
      sobre sellado (variable de entorno, que manda sobre el llavero); `TELNYX_FROM` y `TELNYX_PUBLIC_KEY` no son secretas. Decisión del fundador en
      REVISION. Después se pasa al llavero y se quita el sobre.
- [x] **→ 9q** · **(Hecho el 23 nov para Stripe, Telnyx y WhatsApp: `scripts/proveedores-sim/sim.cjs`, `servir.sh` pasa sus tres direcciones, guardián
      `proveedoresSimuladorAislado`, `alrevesllaves` 44/44, `prov9v` ve «sirve» y «rechazada» con la huella del lado del simulador.)** «Probar» de una llave contra su simulador: el servidor local de pruebas no tiene `STRIPE_API_BASE` ni `TELNYX_API_BASE` de
      simuladores; en `prov9v` «Probar» sale `sin_conexion`. Ponerlas en `pruebas/servir/servir.sh`. Tampoco se comprobó en un servidor real que «Lo que
      te toca» 9-1.x se marque solo, la regla de HTTPS en producción ni la precedencia del entorno sobre el llavero.
- [ ] **→ 9u** · **Campo oculto en el sistema de diseño (23 nov):** el `field` de `PanelBloques` aprendió `oculto` (mismo aspecto, tipo contraseña) para
      pegar llaves. Falta el OK del fundador a la pieza (REVISION).
- [x] **→ 9u** · **(Hecho el 23 nov, migración 0214: Catálogo › categoría › «Portada de la página», todo o nada, auditado; guardián
      `portadaCategoriaDelEquipo`, al revés `alrevesPortadaCategoria` 24/24, punta a punta `cat9n3`.)** Cambiar una portada de categoría desde el Super Admin (regla 8): `categories.page_admin` se lee pero nada lo escribe; falta la pantalla
      en Catálogo (subir al almacén y guardar en `page_admin`).
- [ ] **→ 9u** · **7 mosaicos de categoría sin foto:** las fotos 1388944, 48246, 3284980, 35562107, 16537217, 31512997 y 52495 ya no existen en su origen;
      salen en gris (como ya salían) hasta elegir otra propia.
- [ ] **→ 9s** · **Licencia de las 640 fotos de las páginas de categoría:** vienen de Pexels (uso y redistribución sin atribución, según su licencia); la
      página de la licencia no se pudo abrir desde la máquina de trabajo. `packages/taxonomy/fotos-paginas.json` guarda el id de origen de cada una.
      Confirmar con el abogado (A-49/A-50) o cambiarlas por fotos propias.
- [ ] **→ 9q** · **Portadas propias sin ver en un despliegue real** (imagen construida por `deploy.sh`, semilla reaplicada por `migrar.sh`): mirarlo en el
      sandbox tras subir; y `/` y `/negocios` del sandbox siguen pidiendo a Pexels las fotos de ejemplo de su semilla (producción nace vacía).
- [ ] **→ 9q** · **El Compa elige la operación: sin ver servido** (`compa7c`/`compa7d` corren en el CI, pero la pantalla con dos operaciones y las
      respuestas nuevas no se miró en teléfono). «La de mañana/hoy» no está conectado (nadie pasa `hoy`). «Cancel…» sigue disparándose por prefijo. Los
      textos nuevos esperan el OK del fundador (REVISION).
- [ ] **→ 9u** · **Mosaicos de las páginas de categoría desde el Super Admin:** hoy solo la portada. Para los mosaicos (incluidos los 7 en gris) hace falta
      ampliar el check de `page_admin` (0214 solo admite `hero`), una pantalla por mosaico, la mezcla por mosaico en `categoriaPorSlug` y su guardián.
- [ ] **→ 9u** · **0214: `media_owner_kind_check` queda NOT VALID a propósito** (validarlo recorre `media` con candado); si se quiere validar, en su propia
      migración fuera de hora pico. Sin probar: aplicada → revertida → aplicada, y dos Admin a la vez (hay `for update`, no prueba de carrera).
- [ ] **→ 9u** · **Portada de categoría en el teléfono: la sección queda al final de la ficha**, después de toda la lista de subcategorías (decisión del
      fundador en REVISION si se sube). El inglés del Catálogo no se vio servido; los mensajes del servidor de Catálogo son solo en español, como los demás.
- [x] **→ 9q** · **El Compa por SMS/WhatsApp con varias candidatas:** pregunta cuál y, si se describen igual, dice el número de cada una; quien contesta
      solo con el número («R-1042») sin «cancela» no se probó.
      _hecho (28 nov, Sonnet):_ no funcionaba: el número solo caía en la ayuda o en «no estoy seguro de entenderte». Ahora `conversacion.ts` (`turno`), antes del
      modelo, ve que el mensaje es SOLO una referencia (`soloReferencia`), mira el último mensaje de El Compa en la conversación (`verboPreguntado`: «¿Cuál quieres
      cancelar/abrir?», con o sin el «No encontré esa operación…» delante) y sigue ese verbo con esa candidata por las reglas fijas; la acción pasa por la misma
      validación contra la sesión y se confirma con el enlace de un solo uso (nada cambia por mensaje). Un número que no es suyo no prepara nada y vuelve a
      preguntar; el número solo sin pregunta previa no hace nada. `compa7h` 257 (11b: WhatsApp y SMS, cancelar y abrir); guardián `compaEligeLaOperacion` (4)
      y sus 5 casos al revés. De paso: la prueba de «dos iguales» (23 nov) dependía del minuto (cada reservación nace con `now() + 1 día` y la hora entra en la
      descripción): ahora fija la misma hora. Con el modelo REAL (no simulado) la pregunta la formula el modelo con sus palabras; solo se sigue por servidor si
      la hizo El Compa con la frase fija, y si no, el modelo ve el historial como siempre (sin medir con el modelo real).
- [x] **→ 9q** · **(Hecho el 23 nov: `SES_API_BASE` y `ANTHROPIC_API_BASE`, solo con `TOLATINO_ENTORNO=pruebas` y solo a 127.0.0.1/localhost; el simulador
      de SES recalcula la firma SigV4; `prov9v` 123 ✓, `alrevesllaves` 64.)** «Probar» de SES y Anthropic sin contraparte en pruebas: `ses.ts` y `modelo-claude.ts` tienen la dirección fija; hace falta una variable
      de dirección solo fuera de producción (en la lista «prohibida», con guardián) y sus rutas en `scripts/proveedores-sim`.
- [ ] **→ 9q** · **Meta: confirmar con la cuenta real qué contesta un token inválido.** La especificación fijada dice 401 con código 190; si la API real
      da 400 con 190, «Probar» diría «contestó con un error» y no «rechazó la llave» (`canales-proveedor.ts`, `leerCon`).
- [ ] **→ 9q** · **«Lo que te toca» 9-1.x no se marca solo en el sandbox** (regla correcta: «este entorno usa el simulador»). Falta verlo en un servidor
      real. Una prueba conjunta (token e ID de WhatsApp; el par de SES) ya anota las dos llaves (23 nov; el de SES sin ver servido).
- [x] **→ 9b** · **`plan4f` fallaba sola según el día del mes (23 nov):** pedía que el próximo cobro cayera «más de 27 días después de hoy», y con el día de
      cobro al principio del mes y hoy al final (un 23 con cobro el 7) cae a 14 días. Ahora comprueba la regla de verdad: el día de cobro del plan, en
      el mes siguiente. Era de la prueba, no de la app. Otras pruebas con fechas relativas al día de hoy pueden tener el mismo defecto: sin barrer.
- [x] **→ 9t** · **(Hecho el 23 nov: `lib/periodo-pro.ts` `finDePeriodo` —mismo día del mes siguiente o su último día, con el día del ANCLA de la racha y la
      hora en la zona de la ciudad—; guardián `periodoProSinDesborde` con 30 casos y 12 renovaciones desde un 31, al revés `alrevesPeriodoPro` 13/13, `plan2m` con
      un período que empieza un 31 ene.)** Pro: el período mensual se sumaba con `setMonth` (`lib/suscripcion.ts`, dos sitios): un 29, 30 o 31
      desborda (31 ene → 3 mar, 31 mar → 1 may) y el cobro queda corrido para siempre; el cambio de horario mueve la hora. Arreglándose (Opus): una sola
      regla (mismo día del mes siguiente o su último día, sin derivar), función pura con tabla, guardián y punta a punta con un período que empieza un 31.
- [x] **→ 9b** · **`evt6e` fallaba sola de 0:00 a 0:59 de cada martes (23 nov):** terminaba la fecha «hace 1 h» y la liquidación ya era de hoy; ahora la
      fecha no pasa de la medianoche local. `din9t3`–`din9t6` usaban el día de Greenwich como «hoy» (latente): usan `pruebas/lib/hoy-ciudad.cjs`.
      Guardianes `hoyDeLaPruebaEnLaCiudad` y `liquidacionDelMartesSinReloj`, al revés `alrevescalendario23` 7/7.
- [x] **→ 9b** · **Pruebas de calendario sin poder decidir (23 nov):** `compa7f`, `compa7h`, `msg2p` (el día de la semana de «hoy» se recalcula en cada
      sentencia: si pasa la medianoche a mitad de la prueba, cambia), `din9t6`/`din9t8` (fechas «creado» fijas del 20 nov: mirar si alguna ventana relativa
      a `now()` las deja fuera con el tiempo) y `adm7i` (`priced_at` fijo). El resto de las e2e se barrió por patrones y muestreo, no entero.
      _Hecho en parte (24 nov): `compa7f`, `compa7h` y `msg2p` preguntan el día una vez (cerrar y reabrir tocan el mismo día); guardián
      `hoyDeLaPruebaEnLaCiudad` (el día recalculado en cada orden) y su al revés en `alrevescalendario23`. `din9t6`/`din9t8` y `adm7i`,
      mirados el 24 nov: sus fechas fijas («creado» de la pasarela de mentira, `priced_at`) solo ordenan (`lib/consulta-pasarela.ts`,
      `lib/dinero-alertas.ts`, `lib/compa/admin-compa.ts`); ninguna ventana relativa a `now()` las mira, así que no caducan._
- [x] **→ 9o** · **(Hecho el 26 nov, hecho por Sonnet)** **`current_date` y `now()::date` valían la zona de la sesión de la base** (America/New_York en los compose): una base en otra zona
      los rompía de noche. Pasados a `(now() at time zone 'America/New_York')::date` (tareas globales, la zona de Hazleton) los 30 sitios de `apps/web/lib` y `apps/web/app`: plazos de
      licencias y avisos, vencimiento de llaves y del certificado de Wallet, días especiales, feriados, vistas de 30 días, vigilancia de la noche, cifras de push, analítica de
      licencias y reseñas/empleos («hace N días», con los dos lados en la zona). Ninguno dependía de un índice (`current_date` no cabe en uno). Pendientes: ninguno. Guardián
      `hoyEnLaBaseConZona` (lista de pendientes vacía; solo baja), al revés en `alrevescalendario23` (14/14).
- [ ] **→ 9q** · **SES: el envío firmado (`POST /v2/email/outbound-emails`) no se ha visto contra algo que compruebe la firma** (el simulador solo simula
      la lectura de «Probar»); la forma de la respuesta de `GetAccount` del simulador es de memoria (la documentación no se pudo abrir): cotejarla.
- [x] **→ 9o** · **(Hecho el 23 nov: las seis pasan por `lib/origen-pruebas.ts`; `proveedoresSimuladorAislado`, `alrevesllaves` 76/76, `prueba-firma-ses` en ejecución.)** **Las direcciones de simulador viejas (`STRIPE_API_BASE`, `STRIPE_FILES_BASE`, `TELNYX_API_BASE`, `WHATSAPP_API_BASE`) solo las frena la
      lista «prohibida» de producción, no la ejecución** (las dos nuevas sí se ignoran fuera de pruebas y si no son locales). Darles la misma regla.
- [ ] **→ 9q** · **Batería de El Compa con el modelo real:** si se corre con `TOLATINO_ENTORNO=pruebas` y `ANTHROPIC_API_BASE` puestos iría al simulador
      (404). Correrla sin esa variable. Y `prov9v` dura ~135 s: su estimación en `pruebas/reparto.json` dice 60.
- [x] **→ 9t** · **Patrocinio mensual renovado: el día se corre hacia atrás** (`lib/patrocinio.ts` encadena `interval '1 month'` desde el fin anterior:
      31 ene → 28 feb → 28 mar). No desborda, pero pierde el día. Decidir si usa el ancla como Pro (`lib/periodo-pro.ts`).
      _Hecho (26 nov, hecho por Opus; la regla misma entró el 23 nov en d30ef85 y esta línea quedó abierta):_ decidido el ancla como Pro (lo más seguro y
      reversible; en REVISION para que el fundador lo confirme). `fechasPeriodo` (negocios y eventos) calcula el mes con `finDePeriodo` de
      `lib/periodo-pro.ts` y el ancla de la cadena, que se deriva de los patrocinios mensuales de la racha (sin columna ni migración): 31 ene → 28 feb →
      31 mar → 30 abr → 31 may; el 15 sigue en 15; la semana no cambia; lo ya comprado no se recalcula. La renovación sola, «Renovar otro mes», sus
      fechas en «Revisar y pagar», la auditoría y el aviso salen de esa misma función. Guardián `patrocinioMesSinDeriva` ahora mira también
      `apps/web/app` y exige el ancla en cada llamada a `finDePeriodo` (al revés `alrevesPatrocinioMes` 22/22); e2e nuevo `pat9tmes` (fechas fijas,
      tres renovaciones por cadena y la pantalla de «Renovar otro mes», sin depender de hoy y fuera de la parte de `pat002` que cae en local).
      Queda como estimación: el «se libera uno el …» de `puestosLibres` suma `interval '1 month'` a cada fin candidato (excepción con su porqué; al
      pagar todo se recalcula con la regla y con candado).
- [ ] **→ 9t** · **Pro: el ancla del período sale de `subscription_charges`** (el primer cobro hecho de la racha, una consulta por cobro). Si se quiere
      guardar, columna `subscriptions.period_anchor` (migración 0215, no aplicada). Sin ver: el anual servido, y si el sandbox tiene alguna suscripción
      con la fecha ya corrida (sigue con su día de hoy: nada se recalcula hacia atrás).

## Cabecera y pestañas nuevas de la ficha Pro (23 nov, pedido y aprobado por el fundador)
- [x] **→ 9u** · **Cabecera según sus capturas:** nombre + palomita del sello, fila de datos, estado en su color; pestañas con icono (pieza tipada
      `packages/ui/src/core/PestanasFicha.tsx`), la activa en el color de acción; en el teléfono «Contactar ˅» abre una hoja con Llamar, Escribir y Cómo
      llegar; en escritorio Guardar, Compartir y Llamar con texto. Guardián `botonesQueCaben` reescrito (alreves19caben 16/16), punta a punta `fic9cab` (91).
- [ ] **→ 9q** · **Ficha Pro en Safari y en un iPhone SE real:** «Contactar» con letra grande, la hoja y las pestañas que se deslizan (todo se vio en
      Chromium emulado). Sin barrer: el resto de las ~120 pruebas que visitan `/n/`, un nombre de una sola palabra enorme, la hoja con lector de pantalla.
- [ ] **→ 9u** · **La ficha Free (`Ficha.tsx`) no sigue la cabecera nueva** (tira de tres celdas y botón grande «Llamar»): igualarla es decisión del
      fundador (REVISION).
- [x] **→ 9u** · **Estado «Cerrado hoy · hoy · abre mañana 9 AM»: «hoy» repetido** (`lib/ficha` `estadoCorto` + `estadoResto`). (Hecho el 23 nov: la causa era que la ficha quitaba solo «Abierto|Cerrado|Open|Closed» del texto de `estado()`; también leía «Cerrado temporalmente · temporalmente». Ahora lo parte `restoDelEstado` en `lib/tarjeta.ts` (ES y EN); guardián `estadoSinRepetir` con tabla y rejilla, su al revés `alrevesEstadoSinRepetir`, y `fic9cab` mira la cabecera servida.)
- [x] **→ 9u** · **`Button` portado no pasa `aria-haspopup`/`aria-expanded`** (en «Contactar» se ponen con un `ref`): arreglarlo en `scripts/portar-sistema.mjs`. (Hecho el 23 nov: el parche del Button deja pasar los atributos `aria-*` y `data-*`; regenerado, solo cambia `core/Button.js`; «Contactar» los pone como props y `fic9cab` sigue mirando aria-haspopup y aria-expanded.)

## El mes del patrocinio no pierde su día (23 nov)
- [x] **→ 9o** · **(Hecho el 23 nov)** El mes de un patrocinio renovado no pierde su día: `fechasPeriodo` usa `finDePeriodo` con el ancla de la cadena
      (31 ene → 28 feb → 31 mar). Sin migración. Guardián `patrocinioMesSinDeriva`, al revés `alrevesPatrocinioMes` 16/16, `pat002` §7.
- [x] **→ 9o** · **Una punta a punta de la cadena mensual de un patrocinio de evento** (hoy la cubren el guardián y las al revés). (Hecho el 23 nov: `pat003` sección 10, con fechas fijas: 31 ene → 28 feb → 31 mar → 30 abr, dos cobros, la tercera sin puesto, y una cadena ya corrida que sigue en el 28. Sin cambios en `lib/patrocinio*.ts`.)
- [x] **→ 9o** · **(Hecho el 26 nov, hecho por Sonnet)** **«Renovar otro mes» con un fin a más de 60 días enseña sus fechas.** El código ya estaba desde `e3c7371` (la pantalla pide
      `consultarRenovacion` / `consultarRenovacionEvento`, que calculan el período como el cobro y no aplican el tope de reserva nueva); faltaba la prueba: `pat9tmes` parte 3
      (un mes reservado que termina a más de `patrocinio_dias_adelante` días: enseña «15 x – 15 y · 1 mes» y cobra esas mismas fechas, un solo cobro).

## Ficha Pro en el teléfono: nombre pegado, pestañas solo de lado, categorías debajo (23 nov, pedido del fundador)
- [x] **→ 9u** · **(Hecho el 23 nov, vía rápida de diseño)** Al pegarse las pestañas sale encima el nombre del negocio (con su sello); la tira de pestañas
      solo se mueve de lado; las categorías del menú se pegan debajo de las pestañas (antes quedaban detrás) y tocar una deja su sección justo debajo.
      Visto servido en local a 390 px (medidas: nombre 57–97, pestañas 97–147, categorías 147–214).
- [x] **Pruebas de la ronda de la ficha** — hechas el 24 nov (Sonnet, revisado por Fable): `fic9cab` partes 8, 9 y 10, guardián `fichaFijaSinTapar`, `alrevesFichaFija` 34/34.
      De paso cazó y quedó arreglado: con una oferta en vivo, la tira de Populares ensanchaba la página 18 px en el teléfono.
- [x] **(texto anterior)** · Sus pruebas de punta a punta y al revés (vía rápida AL: corren después): en `fic9cab`, el nombre pegado visible solo al bajar, la tira
      sin desplazamiento vertical, y la barra de categorías debajo de las pestañas en Menú; guardián para que ninguna barra pegada dentro de una pestaña
      de la ficha nueva use `top` menor que el de las pestañas.
- [ ] **→ 9u** · **En escritorio, al pegarse las pestañas no sale el nombre** (sale el estado a la derecha): decisión del fundador si también lo quiere.
- [ ] **→ 9q** · **Verlo en un iPhone real con Safari** (el arrastre de la tira con el dedo solo se midió en Chromium emulado).

## Vista previa y despliegue más corto (23 nov, aprobado por el fundador; hecho por Opus, revisado por Fable)
- [x] **→ 9u** · **(Hecho el 23 nov)** Imagen del sandbox con caché (269 → 181 s con un `.tsx` cambiado, medido en local) y sincronía cada 20 s; sitio de
      vista previa en el puerto 8081 que sigue la rama de trabajo con `next dev`, usuario de base solo de filas, pausa sola por migraciones, límites de
      memoria. Guardianes `despliegueCorto` y `vistaPreviaAcotada`, `alrevesDespliegue` 113/113, `pruebas/infra` en verde.
- [ ] **→ 9u** · **Vista previa: salud en Super Admin › Sistema › Salud** (hoy solo `/estado/vista.txt`).
- [x] **Tipos dentro de `next build`:** resuelto el 24 nov (decisión AR): la imagen ya no los repite (`TOLATINO_TIPOS_YA_REVISADOS=1`, guardián `tiposAntesDeLaImagen`).
- [x] **→ 9o** · **Segunda revisión por otro modelo** de la llave estable de las acciones del servidor (Dockerfile) y del usuario `tolatino_vista` (`encender.sh`).
      _Hecho (26 nov, revisión del orquestador; lo escribió otro modelo):_ (1) La llave (`infra/pruebas/Dockerfile`): 32 bytes de `/dev/urandom` en base64
      (lo que pide Next para AES-256), vive solo en la caché de BuildKit del servidor (`sharing=locked`: dos construcciones no la pisan), entra al build
      por el entorno de ese único `RUN` (no queda en una capa ni en el repo; Next ya la escribe en el manifiesto de la imagen, como sin ella) y se renueva
      a los 14 días (`-mtime +13`). Renovarla o perder la caché equivale a lo que Next hace sin llave fija (cada build, llave nueva): una página abierta
      con una versión anterior ya pedía recargar. Sin hallazgos. (2) `tolatino_vista`: `encender.sh` ya no existe (la vista previa se retiró el 24 nov,
      decisión AQ); lo que queda es `retirar_vista_previa` en `infra/pruebas/deploy.sh` 3i. Corre como `tolatino`, que es el superusuario del contenedor
      (POSTGRES_USER), así que `alter default privileges`, `drop owned by` (revoca también lo concedido sobre la base, que es objeto compartido) y
      `drop role` tienen permiso; es idempotente y no corta el despliegue. Nota: si el rol tuviera permisos en OTRA base, `drop role` fallaría y se
      reintentaría en cada despliegue con su línea en el registro (no pasa: solo existió `tolatino`). Sin hallazgos.
- [ ] **→ 9q** · **Nunca visto en el servidor real antes de este despliegue:** la imagen de la vista previa (Alpine + pnpm), BuildKit en el servidor y el puerto 8081 abierto.

## Anfitriones del barrio (decisión AO, 23 nov; hecho por Opus, revisado por Fable)
- [x] **→ 9u** · **(Hecho el 23 nov)** Primera parte: migración 0215 (tipo de cuenta `host`, lo que la base le niega, catálogo de las 8 voces, tipos,
      pregunta del día, control por ciudad, registro y tope de costo), motor en el barrido, marca «Anfitrión/Anfitriona» en todo sitio de autor, Super Admin
      › Contenido › Anfitriones, ayuda ES/EN, línea en la política de IA. Seis guardianes, `alrevesAnfitriones` 22/22, punta a punta `anfAO`.
- [x] **5b · Noticias por RSS** (RD y países latinos) — hecho el 23 nov (Opus; revisión de seguridad de Fable): migración 0216, lector con guarda de red
      (`lib/noticias-lector.ts`), motor en el barrido, caja «Fuente» en la publicación, Super Admin › Contenido › Anfitriones › Fuentes de noticias con «Probar».
      Guardianes `noticiasLectorSoloBarrido`, `noticiasLectorSeguro`, `noticiasXmlSinEntidades`, `noticiasApagadasDeFabrica`; `alrevesNoticias` 24/24; punta a punta `anfNot`.
- [ ] **→ 9u** · 5b · Cargar en el sandbox las fuentes reales, apagadas, después de verificarlas con red (candidatas sin verificar en REVISION). Producción
      sin fuentes hasta la respuesta del abogado (pregunta A-51 de `docs/legal/para-el-abogado.md`: citar titular + resumen corto con enlace).
- [ ] **→ 9u** · 5b · Probar `pedirReal` contra un medio de verdad en el sandbox (TLS, gzip, IPv6) antes de encender una fuente: aquí solo corrió contra el simulador.
- [x] 5b · `Retry-After` respetado (acotado a un día), servidor exacto en alojamientos compartidos y «Probar» con desglose — hecho el 24 nov (Opus, revisado por Fable).
- [ ] **→ 9u** · 5b · Revisar los términos de uso de cada RSS antes de encenderlo; `Retry-After` solo probado contra el simulador; la lista de alojadores
      compartidos es cerrada (revisarla cada trimestre) y `medium.com` admite cualquier artículo de medium.com.
- [ ] **→ 9u** · 5b · `anfNot` y `anfAO` sin parte asignada en `pruebas/reparto.json` (se asignan en la próxima medición del reparto).
- [ ] **→ 9u** · **Avatares ilustrados de las 8 voces** (hoy iniciales): el fundador elige entre opciones de Creattie.
- [ ] **→ 9q** · **Las respuestas con el modelo real nunca se han visto:** en pruebas siempre responde el simulador o una plantilla. Verlas con una llave real antes de encender en producción.
- [ ] **→ 9u** · **Las voces cuentan contra el límite diario de una persona** (`com_lim_publicaciones`): con 5 ciudades encendidas una voz puede chocar; decidir si llevan límite propio.
- [ ] **→ 9u** · **Al encender en el sandbox responden a publicaciones de la semilla de hasta 3 días:** decidir si se encienden en Hazleton desde la semilla.
- [x] **→ 9b** · **`anfAO` sin asignar en `pruebas/reparto.json`** (va a la parte más vacía hasta regenerar con duraciones medidas); los tipos «empleos» y «eventos» solo por plantilla y guardián, sin punta a punta. _Hecho la asignación (24 nov, c68a92a: reparto rebalanceado con
      lo medido; `anfAO` y `anfNot` en su parte). Los tipos «empleos» y «eventos» sin punta a punta siguen igual: se anotan en 9u si hacen falta._
- [ ] **→ 9u** · **Vista previa: next dev se queda sin memoria** (tope de 1,8 GB de montón, 2,5 GB del contenedor) al compilar unas seis pantallas seguidas: el 24 nov
      entró en bucle de reinicios por precalentar diez. Ahora precalienta tres y el reinicio queda escrito en `/estado/vista.txt`. Si navegar siete u ocho
      pantallas lo vuelve a tumbar: probar Turbopack o subir el tope (hoy lo fija el guardián `vistaPreviaAcotada`; decisión del fundador).
- [ ] **→ 9q** · **Flechas de la tira en ventana estrecha:** vistas en Chromium con ratón; falta verlas en Safari y en una tableta con ratón.
- [x] **Vista previa retirada del repo (AQ, 24 nov; Opus, revisado por Fable):** fuera su código, su servicio y el puerto 8081; `vistaPreviaAcotada` se
      sustituye por `vistaPreviaRetirada`. Quedan obsoletas las líneas de arriba sobre la vista previa (salud en Super Admin, memoria de next dev, el
      usuario `tolatino_vista`, su imagen y el 8081); se quedan las de BuildKit y la llave estable del Dockerfile.
- [ ] **→ 9u** · **Paso de limpieza de la vista previa (`deploy.sh` 3i):** su SQL (`drop owned by` / `drop role tolatino_vista`) no corrió contra un Postgres de
      verdad antes del despliegue. Ver una vez en el registro del sandbox «retirados los restos…» y después nada; retirar el paso cuando esté limpio.
- [x] **Turbopack (decisión AR, 24 nov) — medido:** `next build --turbopack` (Next 15.5.29) se quedó sin memoria las 3 veces (pico ~11,5 GB, 337 s, en
      una máquina de 16 GB); el build de hoy (webpack, sin repetir los tipos) tarda 117 s con ~3,6 GB. En el servidor del sandbox (8 GB) no cabe: se queda webpack.
- [ ] **→ 9q** · **Buscar al momento en un iPhone de verdad (24 nov):** al tocar «Buscar en…» el teclado se abre en el mismo toque (campo puente) y lo
      escrito pasa a la caja de Buscar. Comprobado en Chromium y en el sandbox servido (foco y texto); el teclado de iOS solo se ve en un iPhone: verlo en
      Safari y en la app To'Latino (Capacitor). Guardián `buscarEscribeAlMomento`, al revés `alrevesBuscarAlMomento`, punta a punta `bus9t` (7).
- [ ] **→ 9b** · **Corrida de anchos en WebKit de verdad:** `fic9cab`, `din9t10b` y `tarAK` con `anchoPropio`/`escritorioPropio` se comprobaron emulando
      ipad e iphone-se en Chromium (aquí no hay WebKit); verlos en verde en la próxima corrida nocturna de anchos (4 noches en rojo hasta el 24 nov).
      _28 nov (Opus):_ `expeq9t`/`usr1l` (CI 45933165937) eran del producto: el `router.refresh()` detrás del formulario de descarga hacía que Safari cortara el archivo (enlace de un uso gastado); arreglado con `lib/bajar-post.ts` (también Mi cuenta y el panel), guardián `bajarSinCarrera`. `pat002` y `ayu4if` eran de la prueba (el «request» de la acción llega tarde en WebKit; en el iPad tocaba el «Confirmar» de Hoy tapado por la ventana del detalle). En verde aquí en WebKit (SE e iPad, 2+ veces) y Chromium; falta verlo en la nocturna.
      _28 nov (Sonnet):_ `tarAK` verificada en WebKit iPad (115 ✓ ×3); `fic9cab` y `din9t10b` siguen sin verse en WebKit.
- [ ] **→ 9t** · **Bajar un archivo sin conexión (28 nov, revisión de otro modelo):** si el teléfono pierde la señal justo al bajar, `bajarPorPost` no
      refresca la lista (deja de mirar a los 120 s) y la fila del archivo queda como estaba hasta volver a abrir la pantalla. Inofensivo (el archivo no se
      pierde: el enlace de un uso sigue vivo hasta que vence); mostrar «revisa tu conexión» y refrescar al volver la señal. Nota: el guardián
      bajarSinCarrera no mira `requestSubmit()` porque el Super Admin lo usa en un formulario de la pantalla (ui.tsx), no para bajar archivos.
- [x] **→ 9t** · **El archivo de datos (de la persona, del equipo) sale con las filas en el orden que elige Postgres (28 nov):** `datosDeCuenta` hace `select *`
      sin `order by`; el mismo contenido sale por el índice (avisos de mayor a menor) o leyendo la tabla (de menor a mayor) según cuándo se analizó la tabla, así
      que dos archivos de los mismos datos no son idénticos byte a byte (cazado por `expeq9t`, que ahora compara partes y filas sin el orden). Ordenar cada parte
      por su llave (y medir el armado con 400 000 avisos: `exportacionEnFlujo`) para que el archivo salga en orden y siempre igual.
      _Hecho (28 nov, Sonnet):_ cada parte de `datosDeCuenta` lleva `order by` por la llave primaria de su tabla (`ordenDe`, leída de `pg_index`; la fila entera
      como texto si una tabla no la tuviera) y las del negocio y las sanciones con su desempate; `expeq9t` vuelve a comparar el archivo del equipo y el de la persona
      byte a byte (sha256 por parte). Guardián `exportacionEnFlujo` ampliado: una parte sin `order by` falla (cinco defectos nuevos en `alreves9texpflujo`).
      Sin medir de nuevo con 400 000 avisos (el orden por llave usa el índice de la llave; el cursor sigue de a 2 000).
- [x] **→ 9t** · **Panel › Patrocinio no ve el patrocinio activo si hay 20 o más a futuro (28 nov):** `patPanel` (lib/patrocinio.ts) busca el `vivo` entre las
      20 filas más recientes por fecha de inicio; con 20 reservados o cancelados a futuro, el activo queda fuera y el panel ofrece comprar. Visto en una base
      local tras ~10 corridas de `pat002` (cada una deja cancelados a futuro: «FALLO el panel muestra las cifras», en Chromium y WebKit); en el CI no pasa
      (base nueva). Buscar el vivo y el siguiente con su propia consulta, no dentro de la lista con tope.
      _Hecho (28 nov, Sonnet):_ `patPanel` pide el activo, el siguiente reservado y los 10 últimos terminados o cancelados, cada uno filtrado por estado en SQL
      (`union all` de tres consultas con tope propio). `pat002` siembra 25 cancelados a futuro y comprueba que el panel sigue mostrando el activo.
- [ ] **→ 9b** · **Una prueba nueva que mide a un ancho concreto** usa `ENT.anchoPropio` (o `ENT.escritorioPropio` si necesita cursor); si vale a cualquier
      ancho, mide contra `innerWidth`/`viewportSize()`. El guardián `anchoPropioRespetado` cubre din9t6b, din9t7b y din9t10b, no una prueba nueva con un ancho escrito.
- [x] **→ 9b** · **Pruebas que dan por hecho un dato de la semilla que otra prueba cambia (24 nov):** `fic9cab` exigía la oferta en vivo de
      sabor-dominicano y `a11y9c` la apaga sin devolverla; en una dirigida con otro reparto cayó dos veces. Ahora fic9cab pone la suya y la deja como
      estaba. Falta barrer la clase: precondiciones `ok(... sql(select count ...))` sobre datos compartidos que otra prueba modifica.
      _Hecho (26 nov, hecho por Sonnet):_ barrida la clase en `pruebas/e2e` (los `update`/`delete` sobre horarios, entrega, reservas, plan, Configuración,
      banderas, ciudades, reglas y ofertas, cruzados con quién lee esos datos). La pareja real era la oferta en vivo de `sabor-dominicano`: `a11y9c` y `menu2b` la
      paraban y no la devolvían igual (`menu2b` solo ponía en vivo «las paradas sin autor»; `a11y9c` nunca); ahora guardan estado y fin tal cual y los devuelven
      (`a11y9c` en su `finally`, `menu2b` también si cae). `fic008` devuelve el fin de la oferta de la semilla en su `finally` (antes lo dejaba en «sin fin» y, si
      caía entre medias, vencida). Lo demás ya se pone su dato o devuelve el valor de la semilla al final. Guardián nuevo `pruebasDevuelvenLaSemilla`: una prueba que
      escribe en esas tablas sin `finally` ni `process.on('exit')`, o que para las ofertas sin devolverlas tal cual, es roja; las 34 que ya devolvían solo al final o
      en el `catch` están en `PENDIENTES_SEMILLA` (un trinquete, solo baja; las pasa a `finally` quien las toque). Al revés: casos en `alreves9tsubida` (76/76).
      Correrlas en los dos órdenes (`a11y9c fic9cab fic008 menu2b` y al revés) deja la oferta como estaba.
- [ ] **→ 9b** · **Mientras una dirigida ocupa la rama, un ajuste del fundador espera (24 nov):** se resolvió apartando el paquete con un commit de
      reversión. Mejor: lanzar las dirigidas largas solo cuando no hay ronda de ajustes, o que la herramienta suba un ajuste sobre `main` sin pasar por la rama.
- [x] **→ 9b** · **«Renovar otro mes»: el rechazo del servidor sin cobro** (página oculta) no lo ejercita `pat002` §8 (el botón apagado nunca llama a
      `patComprar`); y «Renovar» no limpia `patLib` (`Patrocinio.tsx:108`, `PatrocinioEvento.tsx:81`): unos milisegundos «Pagar» usa las fechas de la consulta
      anterior (el servidor recalcula; sin cobro indebido). Revisión de Fable, 24 nov.
      _Hecho (26 nov, hecho por Sonnet):_ `pat002` §8 guarda la petición real de «Pagar» (la acción del servidor), y tras la compra la repite con otra clave de intento y
      la página oculta: el servidor contesta «Tu página tiene que estar publicada para patrocinar» y no hay cobro ni patrocinio nuevo. «Renovar otra semana / otro mes»
      limpia `patLib` (`Patrocinio.tsx`) y `peLib` (`PatrocinioEvento.tsx`) al abrir: «Pagar» nunca usa las fechas de la consulta anterior. Sin tocar textos ni el dinero del servidor.
- [x] **→ 9b** · **`cat9n3` sube 4 fotos por corrida:** la tercera corrida en una hora sobre la misma base choca con el tope de 10 fotos por hora (en CI la base es nueva).
      _Hecho (26 nov, hecho por Sonnet):_ `cat9n3` fecha 2 horas antes las fotos de la hora que son suyas (las de sus categorías de prueba y las suyas ya reemplazadas),
      al empezar y en su `finally`, y comprueba que el Admin llega con cupo; el tope (10 por hora) no se toca y las fotos que ese Admin suba en otra prueba siguen contando.
      Tres corridas seguidas en una hora sobre la misma base, en verde.
- [x] **→ 9u** · **CI: la señal rápida corre textos dos veces** (el guardián `alrevesConSuTexto` y el paso propio); en la subida ya no (decisión AR). Arreglarlo en
      `ci.yml` cuando toque una corrida completa por otra razón (un cambio de `.github/` obliga a la corrida completa). _Ya estaba (comprobado el 24 nov):
      la señal rápida solo corre `pnpm guardianes`, que lleva los textos dentro (`alrevesConSuTexto`); no hay paso propio de textos._

- [x] **→ 9b** · **Cancelación por el negocio (viaje, noche, inscripción, fiesta): la devolución no se mira (25 nov, revisión del paquete 01888de).**
      Cuando el negocio cancela, el código ignora lo que devuelve `devolverPago`: si Stripe dice que no, la devolución queda fallida y nadie avisa
      al equipo de dinero; los avisos `viaje_cancelada`, `noche_biz_cx`, `insc_*_cx` y `fiesta_biz_cx` siguen diciendo «Te devolvemos todo». Las
      cuatro pantallas de estado ya leen la base (01888de) pero no tienen prueba de punta a punta. Mismo arreglo que patrocinio y boletos.
      _Hecho (25 nov, ecbdfd4, Opus; revisado por Fable): cobros.devolverAlCancelar mira la devolución y una fallida avisa al equipo; migración 0220
      (avisos con {dinero} y títulos neutros); din9v3 (viaje y noche, hecha y fallida). Inscripción y grupo sin punta a punta; fiesta solo «hecha»._
- [x] **→ 9b** · **Misma clase, cuando cancela el cliente o el restaurante (25 nov, revisión de ecbdfd4):** los avisos `viaje_cx`, `noche_cx`,
      `fiesta_cx` e `insc_cx` dicen la devolución decidida (`{dev}`, 0073/0075/0082/0088); evento privado: `evp_cancelado` y el panel
      («recibe su depósito completo», EventoPrivado.tsx ~215/218, FiestasReservas.tsx ~76). Con 1 hecha + 1 solo retenida el panel de
      cancelar dice «Le devolvimos todo». `liberarOperacion` en devolverAlCancelar no se mira. Mismo arreglo que 0219/0220.
      _Hecho (25 nov, ae089df, Opus; en revisión por Fable): migración 0221, din9v4; además el barrido ya no reenvía cada minuto una devolución
      rechazada y una retención que no se suelta da una sola alerta._
- [x] **→ 9b** · **Lo que queda de la clase «el dinero dice lo decidido» (25 nov):** los avisos AL NEGOCIO `biz_noche_cx`, `biz_fiesta_cx` y
      `biz_insc_cx` dicen «Se le devuelve…» sin mirar; otras llamadas a `liberarOperacion` (vencidas, «No me sirve») no miran si soltó.
      _Hecho (25 nov, e2eebbe, Opus; revisado por Fable): migración 0222, cobros.soltarRetencion en todas las llamadas, din9v5._
- [x] **→ 9b** · **Lo último de la clase (25 nov, revisión de e2eebbe):** `citas-flujo.ts` ~341 llama a `devolverPago` al cancelar a tiempo sin
      mirar el resultado, ~342 dice el depósito entero y `cita/[num]/Estado.tsx` ~52 «Te devolvemos»; `MercadoEstado.tsx` ~61-63 «No se cobró nada»
      fijo; `ApartadoEstado.tsx` ~56-58 y ~79 «Se liberó lo retenido» sin mirar; citas, apartados y pedidos devuelven `retenida` y ninguna
      pantalla lo usa. din9v5 cubre solo Noche (sin inglés ni cierre de la alerta).
      _Hecho (25 nov, 1f259a4, Opus; revisado por Fable): cita, mercado, apartados y pedidos; migración 0223; din9v5 a 37 ✓._
- [x] **→ 9b** · **Restos menores de la clase (25 nov, revisión de 1f259a4):** las hojas de confirmar de la cita prometen «Te devolvemos los $X»
      antes de actuar (`cita/[num]/Estado.tsx` ~232-233) y el estado «Te propone otra hora» (~66); el panel de citas dice «la solicitud venció y se
      devolvió el depósito» sin mirar (`citas-flujo.ts` ~196); `avisos.ts` ~166 cae en «No se te cobró nada» si la consulta falla; un cobro
      `failed` en la cita sale como «sigue cobrado»; los «Se liberó…» del apartado salieron del CMS (`cms-cadenas-e2.json`) y «CANCELADO» quedó
      bloqueado; `ord_no` y «Rechazar» de Pedidos sin e2e propio.
      _Hecho (25 nov, Opus; en revisión): hojas y «otra hora» dicen lo que se pedirá (pideCx / pideAlt), failed con su texto y fila, vencidaPanel,
      ord_no neutro si la consulta falla, soltado(E2(…)) y «CANCELADO» sin candado; guardián devueltoSoloSiSalio (13) y cadenaConLlave (ayudante que
      saca textos del CMS), al revés 98/98 y alreves9f3 39/39; din9w (30 ✓) asignada; sin migración (ord_no ya tenía {dinero}). Tras la revisión: «otra hora» solo con la retención, confirmada y retenida, ficha de servicios, seguridad de «Rechazar»._
- [x] **→ 9b** · **La misma clase «promete antes de actuar» en otras pantallas (25 nov, visto al cerrar los restos):** las hojas de cancelar dicen
      «te devolvemos $X» antes de intentar nada en Noche (`NocheEstado.tsx` ~74 y los estados ~43/~47 «Si no confirman / no te sirve, te devolvemos
      el depósito»), Viaje (`ViajeEstado.tsx` ~107), Fiesta (`FiestaEstado.tsx` ~62), Evento privado (`EstadoEvp.tsx` ~155/~219) y Patrocinio
      (`panel/Patrocinio.tsx` ~100, `PatrocinioEvento.tsx` ~73); el panel de citas dice «si no respondes … vence y se devuelve el depósito»
      (`panel/Citas.tsx` ~151, es una retención que se suelta). El guardián devueltoSoloSiSalio (13) solo cubre la cita: al arreglarlas, ampliar su
      lista. (La familia de textos fijos en listas que pasan a `E2(a, b)` sigue abierta: línea de abajo.)
      _Hecho (25 nov, Opus; en revisión): las hojas de cancelar de noche, viaje, fiesta, inscripción y evento privado dicen lo que se pedirá según el
      cobro en la base (`lib/devolucion-cancelar.ts` › pideAlCancelar: retenido → que se suelte; cobrado → la devolución de lo que queda; tarde, lo que
      queda de lo cobrado; el viaje tarde, la mitad y el resto); «Si no confirman / no te sirve» solo con lo retenido (pideSoltarSi); «No me sirve» dice
      «se liberó» solo si había retención; noche «no llegaste / sin identificación / buena noche» y evento privado «Depósito cobrado» miran el cobro;
      patrocinio y patrocinio de evento «pedimos la devolución»; paneles de citas, mesas, fiestas y viajes «pedimos que se suelte» solo con retención;
      el panel del evento privado dice lo que pasó (depCx, con devolucionesDe). Migración 0224 (noche_alt, fiesta_alt y viaje_alt con {dinero}).
      Guardián devueltoSoloSiSalio (13 ampliada), al revés 126/126; alreves9f3 39/39; alreves9n3 40/40; e2e ajustados: ins4e, fie4v, pat002.
      Tras la revisión (otro modelo, «no sube»): e2e noc4c, tra4y y evt6i al día; cancelarEvp marca perdio solo con cobro o retención, los avisos
      dicen lo que quedaba y la nota del historial es neutra (sin migración: van por {dinero}/{dep}); evento privado «Depósito cobrado» solo cobrado; el
      panel lee «tarde» de cancel_reason y dice «No se había cobrado nada»; noche sin llegar dice lo devuelto o soltado; viaje tarde nunca cobra más de
      lo que queda (pantalla y servidor); {dinero} vacío por defecto; el guardián quita solo los tramos eximidos, caza más frases y los mensajes no(…);
      ayuda sin jerga. Al revés 147/147.
      Segunda revisión (menores): cancelarEvp con lo retenido tarde dice «se queda» solo con el cobro hecho en la base (captured / partially_refunded),
      desmarca perdio en cualquier otro caso y cobrarOperacion va en try/catch (si lanza, se suelta la retención); tarde con el cobro ya devuelto o
      soltado el aviso dice lo que ya había pasado (te devolvimos / se soltó), nunca «No se cobró nada»; Transacciones del Super Admin lee perdio solo
      con algo cobrado (QUEDO en admin-tx); la nota del historial del viaje es neutra y cobrarOperacion del viaje va en try/catch; el viaje y el Super
      Admin dicen «Se cobró lo que quedaba» cuando cobroMitad < la mitad; el guardián mira los dos literales del no(…) (también en varias líneas), quita
      la exención ph: y cubre todo lo anterior; ayuda (noche, viaje, fiesta, inscripción) en «pedimos que se suelte / pedimos la devolución». Al revés
      160/160. e2e nuevos en tra4y (5b lo que quedaba, 5c todo devuelto) y evt6i (8b devuelto y soltado), escritos sin correr._
- [x] **→ 9b** · **La familia de textos fijos que no llegan al CMS por ir en listas que después pasan a `E2(a, b)` (25 nov):** _hecho (25 nov, Sonnet):_
      `Recuperar.tsx` DOCS, `MenuCliente.tsx` LLEVA, `panel/Cobros.tsx` pasos, `EventosCambios.tsx` IDEAS y MOTIVOS y `EventosSeries.tsx` DS (días)
      llevan cada texto como `E2("…", "…")` dentro de la lista (la lista es una función que recibe el E2 de la pantalla: `DOCS(E2)`); 32 cadenas nuevas en
      el catálogo (10 077 → 10 109), mismos ES y EN. Guardián cadenaConLlave ampliado (lista u objeto tipado de pares que pasa a `E2(a, b)` por variable o
      por índice) y su caso al revés en alreves9f3. Queda fuera del guardián, y sin catálogo, lo que elige idioma con `es ? x[0] : x[1]` sin pasar por E2
      (`Citas.tsx` MDAY/MES, `NocheReservas.tsx` OCC, `admin/*` con `E(…)` en vez de `E2(…)`, la config de `publica/` con `c.cta[0], c.cta[1]`): otra
      familia, sin guardián todavía.
- [x] **→ 9b** · **La familia de textos fijos que eligen idioma por índice sin pasar por E2 (26 nov), la parte hecha:** _hecho (26 nov, Opus):_ 53 tablas de
      pares ES/EN (`MES`, `MDAY`, `DOW`, `OCC`, `NEED`, `LB`, `LANG`, `UNIT`, `DIA_L`… en `Citas.tsx` (panel), `NocheReservas.tsx`, `NocheEstado.tsx`, `Reservas.tsx`,
      `Cobros.tsx`, `Panel.tsx`, `Menu.tsx`, `Patrocinio.tsx`, `Pedidos.tsx`, `Solicitudes.tsx`, `Entrega.tsx`, `Repartidor.tsx`, `SinSenalRep.tsx`, `Pro.tsx`, `Salud.tsx`,
      `Viaje.tsx`, `Inmueble.tsx`, `AvisoEquipo.tsx`, `Pagar.tsx`, `Solicitud.tsx`, `AyudaEstado.tsx`, `Eventos.tsx`, `eventos/page.tsx`, `Publicar.tsx`, `publica/vista.ts` y
      las `lib/*-comun.ts` que las comparten) pasan a función que recibe el idioma y lleva `E2("…", "…")` en su sitio (`MES(es)[i]`, por `dosIdiomas`): mismos textos ES y
      EN, 142 cadenas nuevas en el catálogo (10 109 → 10 251, regenerado con `scripts/cms/extraer.mjs`). Guardián `cadenaConLlave` ampliado: tabla de pares fijos elegida con
      `T[i][es ? 0 : 1]`, `es ? m[0] : m[1]` (m = T[i]) o `es ? T[i][0] : T[i][1]`; `E2(X[0], X[1])` con el par sacado de un dato por índice; y el Super Admin con un `E("…", "…")`
      propio en vez de `E2`. Lo que ya estaba así va en tres listas de `guardianes/run.mjs` (`PENDIENTES_IDIOMA_IDX`, `PENDIENTES_IDIOMA_E2IDX`, `PENDIENTES_IDIOMA_ADMIN_E`):
      trinquetes que solo bajan (una entrada que ya se cumple obliga a sacarla). Cinco casos al revés en `alreves9f3` (46/46).
- [ ] **→ 9b** · **Lo que queda de la familia de elegir idioma por índice (26 nov, hecho por Sonnet; antes, el cierre del Super Admin, hecho por Opus):** _hecho:_ el Super Admin (67 archivos de `app/admin/`) pasó de su `E(…)` propio a `E2(…)` por `dosIdiomas`; `OCASIONES`, `PRESUPUESTOS`, `TEMAS`, `HELP`, `RQ`/`BN` pasaron a función que recibe el idioma; `PENDIENTES_IDIOMA_ADMIN_E`, `_IDX` y ahora **`_CRUCE` quedan vacías**. Esta ronda: (1) unas 65 tablas y unos 45 `en ? {…} : {…}` del Super Admin y de Crecimiento (`TIPO`, `CADA`, `ESTADO`, `PN` de Analitica; `ST`/`DISP`/`FIN` de Transacciones; `ST`/`EST`/`SK`/`VEH`/`PR`/`SANC`; `VERBO`, `KIND_L`, `KL`, `DIAS` del 360° del negocio; `PLANT`/`PLANT_COM`, `REGLAS`/`PARAMS`, `TIPOS`, `CAMPO`/`ENTRADA`/`LOG`/`ST_EVT`, `PUSH_*` y `LLAVE_POR` del 360° de la persona, `SECCION_EN`, `MODO`/`CANAL`/`TIPO_ENLACE`/`TIPO_CAMPANA` de `lib/crecimiento/comun`…) pasaron a función que recibe `E2` (o, si son locales de una pantalla, a objetos con `E2("…", "…")`): 535 cadenas nuevas en el catálogo (15 901 → 16 436), ninguna perdida, ninguna llave cambiada; (2) `cadenaConLlave` ve ahora `N[k]?.[li]`, `en ? N[k][1] : N[k][0]`, `en ? N_EN : N`, `en ? N[k].en : N[k].es`, un `en ? { … } : { … }`, `en ? lEn : l` y `E2(X[k]![0], X[k]![1])`, en `app/admin/`, `lib/admin-*` y `lib/crecimiento/` (seis casos nuevos en `alreves9f3`, 57/57); (3) las cuatro tablas de `PENDIENTES_IDIOMA_CRUCE` (`TITULO`, `ESTADO_CARRO`, `ESTADO`, `NO_HAGO`) pasaron a función: `NO_HAGO(E2)` devuelve `[español, inglés, rótulo]` (lo que se guarda en la base y lo que se compara sigue siendo el par del código; el rótulo sale por E2); (4) `motivoAyuda(E2, k, rubro)` y `quiereAyuda(E2, k)` devuelven el texto por E2 (lo que se guarda es la clave); el servidor (`contexto-copiloto`, `admin-negocios`) las llama con un E2 que devuelve el español. _Queda:_
      (a) _hecho (26 nov, Sonnet):_ `DIA_SEM` pasó a función que recibe E2 y `plazo-txt.ts` salió de `LIB_CODIGO` (queda `nombre.ts`; `PENDIENTES_IDIOMA_ESEN` vacía; las mutaciones de `alrevesSubir` se ajustaron). Antes: `lib/plazo-txt.ts` `DIA_SEM`: está en `LIB_CODIGO` de `scripts/ci/subir.mjs` y el guardián de la vía rápida exige que sea inofensivo en el archivo ENTERO (sin `import`); con el import de `dosIdiomas` falla. Se pasa a la vez que se saca de esa lista (hay que tocar `subir.mjs`). (b) Los textos fijos de **otros archivos de `lib/`** que el Super Admin lee con `.en`/`.es` (`COLAS`, `SANCIONES`, `APELABLE`, `REP`/`MOTIVO_REP`, `EVT_NO`, `LIMITES`, `MARCA_ANF`, `TIPO_ANF_L`, `TEMA_L`…) siguen siendo `{ es, en }` compartidos con el servidor (los usa también en español para títulos y auditoría): el guardián no los mira porque no son tablas del archivo que los elige; y tres tablas de `lib/colas.ts` / `lib/moderacion-comun.ts` (`AYUDA_DE`, `MOTIVO_RESENA`, `REGLA_L`) duplican su español en `Colas.tsx` / `ColasComunidad.tsx` para llevar el inglés por E2 (si cambia el español de una, hay que cambiar el de la otra). (c) _hecho (26 nov, Sonnet):_ las ocho tienen su inglés («Photos · own model»…, «uploaded the intro video of»…) y el catálogo se regeneró sin perder ni cambiar llaves. Antes: ocho cadenas en inglés eran la clave cruda y se conservaron así (visible, idéntico a antes): las claves `foto1`–`foto4` de `REGLA_T` y las 4 acciones `negocio.video.subir/quitar/aprobar/rechazar` del historial del 360° del negocio, que `VERBO_EN` no traía: en inglés se ve la clave (`negocio.video.subir`); poner su inglés en Super Admin › Cadenas. (d) Los ternarios de texto suelto `en ? "…" : "…"` y las plantillas largas por idioma (`E_M` de Transacciones, la fila de `DisputasTx`, `subS` de `U360`, `ColasComunidad.sanciones`) no son tablas y siguen fuera del catálogo. (e) `RQ`/`BN` y `NO_HAGO` guardan la identidad en español/inglés del código: editar ese texto en el CMS cambia solo lo que se ve.
- [x] **→ 9b** · **La familia de elegir idioma por índice, segunda parte (26 nov, hecho por Sonnet):** _hecho:_ (1) las 14 tablas de `PENDIENTES_IDIOMA_IDX` salvo `LIQ_N` (Super Admin) y
      las 20 de `PENDIENTES_IDIOMA_E2IDX` (la lista queda vacía y no puede volver a crecer). (2) Unas 50 tablas `{ es: [...], en: [...] }` (`DOW`, `DL`, `DS`, `MO`, `MES`, `ORD`… de ~25
      pantallas de reserva y estado, del panel y de `fiestas-comun`, `ficha`, `tarjeta`, `contexto-negocio`) y 20 tablas de tuplas `[clave, es, en]` (`TIPO`, `OWN`, `YR`, `PETS`, `HEAT`,
      `WH`, `AGE` de Oficios, `AREAS`, `LIGHTS`, `OCC`, `MOT`, `VEH`, `FRASE`, `CATS`, `COMS`, `MTAGS`, `MUSICA`…) pasan a función que recibe el idioma y lleva `E2("…", "…")`
      (`DOW(es)[i]`, `AREAS(es).map(([k, l]) => …)`, `lab(TIPO(es), k)`): mismos textos ES y EN. El guardián `cadenaConLlave` caza las dos formas (`PENDIENTES_IDIOMA_ESEN` y
      `PENDIENTES_IDIOMA_TUPLA`, trinquetes que solo bajan) con dos casos al revés en `alreves9f3` (49/49). (3) La config de «Publica tu negocio»: `portar-onboarding.mjs` evalúa la
      config (son funciones puras) y emite además `lib/onb/cadenas.ts` con cada par ES/EN como `E2("…", "…")` (733 pares) para que `scripts/cms/extraer.mjs` los meta al catálogo;
      la pantalla sigue leyéndolos con `E2(c.cta[0], c.cta[1])` y `dosIdiomas` busca el par exacto, así que lo que se edite en Super Admin › Cadenas sale ahí sin cambiar `datos.ts`.
      El guardián deja `E2(x[0], x[1])` en `app/(app)/publica/` solo mientras `cadenas.ts` guarda el sha256 de `datos.ts` (si el prototipo cambia sin regenerar, falla). Catálogo
      regenerado con `extraer.mjs`: 10 249 → 11 054 cadenas.
- [ ] **→ 9b** · **Lo que queda de «promete antes de actuar» (25 nov, visto al cerrar la línea de arriba):** (a) las tablas de política al reservar
      («Te devolvemos $X» en `n/[id]/noche/Reservar.tsx` ~148, `viaje/ViajeBooking.tsx` ~207, `fiesta/Booking.tsx` ~197; la FAQ de `n/[id]/page.tsx`
      ~192; `eventos/[slug]/page.tsx` ~72 «Si compraste, te devolvemos todo»; `panel/Inscripciones.tsx` ~58 y `EventosPanel.tsx` ~494) se dejaron: dicen
      la regla antes de que exista un cobro, no lo que pasó; decidir si pasan a «pedimos la devolución» (REVISION). (b) _hecho en la revisión: cancelarEvp._ (c) La duración de alrevesDevueltoSoloSiSalio en `pruebas/reparto-alreves.json` (28 s con 98 casos; ahora
      160): se regenera con `scripts/ci/repartir.mjs --alreves` en la próxima corrida medida. (d) _Hecho (25 nov, din9y):_ `pruebas/e2e/din9y.cjs` (98 ✓, ~25 s)
      lee las hojas de cancelar de la noche (mesa y lista), la fiesta, la inscripción, el viaje y el evento privado con el cobro retenido, cobrado y con
      devolución parcial, en ES y en EN, con el texto exacto de `pideAlCancelar` y el monto como lo formatea cada pantalla; y el aviso de otra hora
      (noche_alt, fiesta_alt, viaje_alt) con la retención y sin depósito, por las acciones del panel. Queda lo que ya estaba: el viaje tarde con devolución
      previa y el evento privado tarde con el cobro devuelto o soltado tienen el suyo en tra4y 5b/5c y evt6i 8b (escritos el 25 nov; falta verlos correr en
      el CI). Visto al escribirla, sin tocar código: el {dia} de fiesta_alt sale en español también en el aviso en inglés (`fiestas-reservas.ts:223`,
      `diaFiesta(…, true)`: la clase de los avisarCliente en un idioma, en (e)); el monto de viaje_alt sale «$45.00» (`viajes.ts:36`, usdTxt) y la hoja «$45»
      (`ViajeEstado.tsx:25`); y el de la fiesta no pone centavos fijos (`FiestaEstado.tsx:18`, `fiestas-reservas.ts:26`): $52.50 sale «$52.5». (e) _Hecho (25 nov, din9x):_ avisarNeg
      de viajes.ts arma el aviso al negocio en los dos idiomas (servicio, personas, día y {dep} como Bi; avisos › avisar pone el del dueño), y el día y
      {alt} de los avisos al cliente del viaje también. La misma clase en los avisarNeg de la noche (servicio, personas, la noche, el depósito), la
      fiesta (día, servicio, invitados), la inscripción (servicio, grupo, matrícula, «vence») y la visita (qué, cuándo, el artículo, «vence», lo de en su
      casa / da a cambio). Guardián avisoNegUnIdioma (lo que se ve sin correr: .es suelto o texto con palabras sin su en:, y extra sin Bi). _Hecho (25 nov, 9y2):_ el servicio
      y el día de la cita al negocio (citas-flujo › datos: `{svc,es}`/`{svc,en}`, `DD/MM` y `MM/DD`) y los avisarCliente de la noche (nocheL, la puerta y el depósito), la fiesta
      (`diaFiesta`, el depósito), la inscripción (`cuandoInsc`, la matrícula, el certificado, la fecha de la baja, el «vence» de la oferta de la lista de espera), la visita
      (itemL, cuandoL, la dirección) y la cita (el día, «otra hora», la franja del plan, el recordatorio) salen en los dos idiomas (Bi): avisos › avisar pone el de quien
      lo recibe. svcAviso (sin uso) se quitó. El guardián avisoNegUnIdioma ahora mira también avisarCliente (definición y llamadas), el ayudante con el idioma fijo en
      `true` y la consulta que lee `{svc,es}` sin `{svc,en}` o `DD/MM` sin `MM/DD`; al revés en alrevesDineroDiceLoQuePaso (+11 casos). Sin migración: las plantillas
      guardadas no cambiaron (solo lo que se manda en las variables). Queda, porque no se ve sin correr: los avisos fuera de estas seis (solicitudes › `svc`,
      planes › `plan`, chofer, anfitriones, canales) que arman un nombre o un día en un idioma; mirarlos con el mismo guardián cuando tengan su avisarCliente. _Hecho (27 nov, Sonnet):_ solicitudes (`svc`), planes (`plan`, `dia`, `que`), rentas, chofer, anfitriones y canales ya pasaban Bi (se miraron una por una); lo que quedaba eran variables de texto de un solo idioma: el plan a plazos cancelado (layaway › `devuelto` salía en español; el inglés es el de la pantalla ApartadoEstado), la apelación (`que` se armaba con el idioma leído aquí), las alertas en vivo (errores/vivo › QUE solo en español al equipo), la cancelación del evento a los asistentes (evt-cambios › `motivo` con MOTIVOS_CX.es) y el «cuando» de soporte (se armaba con `k.lang`): todos pasan { es, en } y avisos › avisar pone el de quien lo recibe; el motivo fijo «Aprobado»/«La foto está bien» ya no se manda donde la plantilla no lo lee (acciones-colas › sello y video, acciones-confianza). Guardián avisoNegUnIdioma: ahora también falla una variable (`motivo: m`, `que: QUE[kind]`) cuya declaración más cercana antes de la llamada es un texto, una tabla de textos o un ternario de textos sin su en:, y un valor armado con `lang` / `.lang`; al revés en alrevesDineroDiceLoQuePaso (+5 casos). _Hecho al integrar (27 nov, orquestador):_ `tarjeta` del aviso pay_refund (lib/cobros.ts) pasa `{ es: "tarjeta", en: "card" }` de respaldo y «Visa ·· 4242» igual en los dos (avisar › porIdioma elige). (e2) _Hecho (25 nov, 9y2) · el dinero con UNA regla:_ `lib/dinero-comun.ts › usd` (sin centavos si son .00, dos decimales si no: «$45», «$52.50») la usan devolucion-cancelar (usdTxt: los avisos y el panel de lo que
      pasó con el dinero), evento-privado-comun (dinero), viajes (money), ViajeEstado, ViajeBooking, FiestaEstado, fiestas-reservas, citas-flujo (money), y los que dejaban «$52.5»
      (`maximumFractionDigits` sin `minimumFractionDigits`: n/[id]/Viaje y Salud, panel/FiestasReservas, envios, salud-compat, pro-comun). Guardián dineroUnDecimal (con su
      al revés). Puesta al día en las e2e que leían «$45.00» de esos avisos (din9v3, din9v4, din9v5, din9w, din9x, din9y, fie4v, tra4y). Queda, sin ser el mismo error (siempre
      dos decimales, nunca «$X.5»): los `toFixed(2)` de mercado, cobros (alertas del equipo), apartados y otras pantallas del cliente («$45.00» donde otras dicen «$45»);
      pasarlos a `usd` cuando se toque cada pantalla (_hecho el 26 nov, abajo_). _Hecho (25 nov, revisión de 8d7d0c1):_ el primer aviso de la cita (citas › avisarCitaNueva: servicio con `{svc,en}`, día MM/DD, « con Ana» / « with Ana» y el
      depósito con `usd`) y sus hermanos (citas-salud, citas-pro, avisos › avisarMesa, chofer › asignarChofer, solicitudes › `svc` de la pregunta) salen como Bi; avisoNegUnIdioma mira ahora
      TODO archivo de lib/ que llame a avisar o avisarNegocio (consulta con `{svc,es}` sin `{svc,en}`, `DD/MM` sin `MM/DD`, « con ${…}» sin su « with ${…}») y cada fallo sale una sola vez.
      La muestra de «Probar en mi teléfono» (admin-notif) dice `usd(4500)`; MercadoEstado usa `usd` («$15», no «$15.00»; la pantalla Pedido de comida toma sus montos de `lib/pedir.ts` ~501 con toFixed(2) y sigue con «$15.00»: queda en la lista de toFixed(2) pendientes, revisión de 0513611); usdN, usdI, evt-comun › dinero y oficios-texto › money
      llaman a `usd` (evt-comun › dinero ahora pone el separador de miles: «$1,000»). `usd`: el signo delante del «$» («-$45»), «-0», undefined y NaN dan «$0»; dineroUnDecimal corre `usd` de verdad y mira
      también Intl.NumberFormat con «$» y toFixed(1). Al revés: alrevesDineroDiceLoQuePaso (137/137). (_Hecho el 26 nov, abajo:_) quedaban los `toFixed(2)` de otras pantallas y avisos (planes, apartados, rentas, layaway, cobros…): 
      _Hecho (26 nov, lo que quedaba del dinero con una sola regla; hecho por Opus):_ todo el dinero que ven el cliente y el negocio, en pantallas, avisos, correos y textos del servidor, sale de `lib/dinero-comun › usd` («$45», «$52.50»; nunca «$45.00»): ~100 sitios en 92 archivos, con la pantalla Pedido de comida (`lib/pedir.ts`), mercado, cobros (los textos de las alertas del equipo de dinero y de la historia del pedido: no había decisión de dejarlas con dos decimales), apartados, rentas, layaway, planes, estimados, citas, cuenta (pagos, pedidos, guardados), ficha del negocio (menú, «Desde $…», tienda, novedades), panel (Pedidos, Cobros, Menú, Servicios, Retail, Salud, Patrocinio…), correos de recibos, El Compa (contextos), soporte y disputas. Los que traían dólares (`PRECIO_PRO` en `plan.ts` y `acceso/datos.ts`, lo que se teclea en Publica) multiplican por 100 de forma explícita, con su comentario. Quedan con dos decimales fijos, a propósito y con la marca `/* dinero fijo: … */` al final del archivo: las cifras de contabilidad del Super Admin (`app/admin/**`, `lib/admin-*.ts`, `evt-admin`, `reportes`, `reporte-diario`, `config › conUnidad`, `compa/admin-compa`: 28 archivos), y sin «$» delante (no entran en la regla): el CSV de liquidaciones (`evt-liquidacion`), los valores de input y de «Devolver» (`toFixed(2)` sin «$»), el monto de la auditoría de eventos y lo que se manda a Stripe (centavos). Los precios que se redondean a dólares a propósito (inmuebles, autos, `Math.round(c / 100)`) no cambian. Guardián nuevo `dineroConUsd` (un «$» seguido de `toFixed(2)`, `minimumFractionDigits: 2` o un «$» suelto en JSX con `toFixed(2)` falla en todo apps/web salvo la marca `dinero fijo`); al revés: 9 casos en `alrevesDineroDiceLoQuePaso` (184/184). Pruebas puestas al día con la regla real (`pruebas/lib/usd.cjs`): cup9n21, din9t10b, din9t7b, merc9n, ofe9n, plat9t, toque9t, menu2b, fic008, pat002, pat003, dlv2f4, din9x, sop7b, compa7g, pagos2d. Decisión pendiente del fundador (anotada en REVISION): si el Super Admin también pasa a «$45».
      (f) La nota del historial del viaje al cancelar tarde ya no dice el monto: el panel y la pantalla lo leen de cobroMitad.
      (g) _Hecho (25 nov, din9x):_ `pasarela.liberar` ya no da ok ante `payment_intent_unexpected_state`: mira el intento (cancelado = soltada; cobrado =
      `{ ok: false, cobrado }`; sin respuesta = no), y el simulador igual con sim_intents. liberarOperacion anota «captured» con lo que Stripe capturó y
      dice «cobrada»; soltarRetencion abre hold_stuck `cobrada:<cobro>`, que no se cierra sola; los avisos y el panel lo dicen (devolucion-cancelar:
      «cobrada»); al cancelar tarde, si la captura sí había salido, el viaje sigue la regla con lo cobrado (la mitad y la devolución del resto) y el evento
      privado se queda con el depósito. `pasarela.cobrar` ante el mismo código también mira (antes daba «cobrado» un intento cancelado o vencido). El
      barrido (repararPagos) va por soltarRetencion: mismo arreglo; rentas › liquidarDeposito ya no marca «released» sin mirar lo que contestó liberar.
      La captura tarde a la que Stripe no contesta (ok:false de red o error de Stripe: capturaSinRespuesta) alerta `captura:<cobro>` como la que lanza,
      diciendo que no se sabe si salió (cobrarOperacion devuelve su resultado; sandbox: ···· 0404 no captura y calla, ···· 0408 captura y calla). e2e
      din9x (el viaje tarde con 0404 y 0408 por el servidor; alertarCapturaTarde una vez por cobro, sin duplicar ni cerrarse; el barrido ante lo ya
      cobrado; la pasarela ante unexpected_state), escrita sin correr. Guardianes liberarMira y capturaTardeAlerta; al revés alrevesDineroDiceLoQuePaso.
      Revisión de 00ac9b7 (hecho): la cobrada de una cancelación tarde sigue su regla la suelte quien la suelte (cobros › reglaTardeConLoCobrado: viaje, la
      mitad y la devolución del resto con vcx-<número>; evento privado, perdio) y es UNA alerta (cobrada:, que dice la regla aplicada; sin captura:);
      cobrar y capturarPlataforma ante un intento ya capturado vuelven con lo que Stripe capturó y quien llama lo anota (cobros, mercado, estimados,
      apartados, layaway, rentas); el simulador no reescribe lo ya capturado; lo aceptado que Stripe ya no deja cobrar alerta cobrar:<cobro> y el barrido
      no lo reintenta (antes, sin fin, tapando a los nuevos con el límite de 20); «cobrada» solo con la fila tocada o releída y devolverAlCancelar relee el
      cobro antes de decir «liberada» (nunca «$0»); el monto de los avisos del viaje con dos decimales (usdTxt: antes «$22.5» y «$22.50» en el mismo aviso).
      din9u (2) ya no «revive» un intento cancelado (en Stripe no vuelve): usa la captura sin respuesta del sandbox (0404); din9t2 (2) cuenta las llamadas de
      SU llave (el barrido manda también las devoluciones de boletos pendientes de otras corridas).
      Revisión de 483a3af (hecho): la alerta cobrar:<cobro> es la llave para que el barrido deje de reintentar (sin ella, si alertar fallaba, quedaba
      retenido para siempre sin alerta; ahora el error va al registro y el barrido reintenta hasta anotarla), sale solo de lo aceptado (la captura tarde de
      una cancelada ya no dice «resuélvelo» de una retención que se suelta acto seguido) y se cierra sola cuando el cobro deja de estar retenido, como
      liberar:; cuando el BARRIDO aplica la regla de la cancelación tarde, quien pagó y el negocio reciben su aviso de la cancelación con lo aplicado
      (viaje_cx / biz_viaje_cx, evp_cancelado / evp_biz_cx, «La retención sí se había cobrado…», ES/EN), una vez por operación (details.avisoCobro: lo
      reclama quien lo manda, también la cancelación misma); la «cobrada» por relectura (el barrido ganó la carrera) lleva la regla que aplicó
      (reglaTardeLeida: la mitad y la devolución vcx-; cobroMitad vuelve a decir la mitad, que la cancelación había dejado en 0); liquidarMercado resta lo
      anotado (no lo pedido) y boletos y patrocinios anotan lo que Stripe capturó de verdad (capturarPlataforma › cobrado). din9t2 (2) ve también la llave
      renovada (-r1); din9x dice por qué basta cerrarAlertasResueltas (el guardián liberarMira vigila que barrerAlertasDinero no cierre por su cuenta).
      Sin migración (las plantillas ya tenían {dinero} y {dep}).
      Revisión de 621f214 (hecho): el aviso que manda el barrido ya no se pierde si el envío falla: avisos › avisar dice si quedó (true · undefined si la
      persona lo apagó · false), lo que no quedó devuelve el reclamo (details.avisoCobro false, avisoCobroFalta con lo que falta: quien pagó, el negocio,
      avisoCobroIntentos) y cobros › barrerCobradasTarde (cada minuto) lo reintenta, solo lo que falta, hasta 5 veces; un reclamo de hace más de 10 minutos
      que sigue con algo pendiente (el proceso murió entre el reclamo y el envío) también se retoma; la cancelación que manda los dos avisos ella misma quita
      lo pendiente. El aviso va antes de la alerta cobrada:, que dice si le llegó a quien pagó. La segunda «cobrada» (la cancelación y el barrido la
      encuentran cobrada los dos) cuenta la mitad sin la devolución vcx- ya hecha y, sin nada más que devolver, dice lo que pasó con la de su llave
      (devolverAlCancelar › devDeLaLlave), nunca «nada». Lo capturado distinto de lo pedido (el intento ya estaba capturado con otro monto) alerta al
      equipo de dinero en cada captura (cobros, mercado, estimados, apartados, layaway, rentas, boletos, patrocinios: gateway_review
      capturado:<tabla>:<id>, sin migración; no se cierra sola ni tiene «Elegir cuál vale»: se marca resuelta). Y la cancelación tarde cobrada SIN su regla
      (el proceso murió entre «cobrada» y la regla, o entre la captura y la devolución de la mitad) la encuentra barrerCobradasTarde (cobro y cancelación
      de más de 5 minutos, sin alerta cobrada:, viaje sin devolución vcx- y con más de la mitad cobrada, evento privado con perdio en false) y aplica la
      regla, la alerta y el aviso. din9x (sin correr): carrera con el barrido del servidor comprobada por la base; los avisos reales (ES, EN, el negocio)
      por el panel de Hoy; la cancelación con el aviso ya reclamado no manda nada (viaje y evento privado); la devolución en camino de la prueba se
      termina en la prueba; el reparo y el reintento (sección 5).
      Revisión de efe56b9 (hecho): (H1) avisos › avisar dice «quedó» en cuanto la fila está en la campana: el push y el SMS que fallan después van cada
      uno en su try/catch con registro (el SMS queda «fallo»), y el barrido ya no repite el aviso por eso; avisarNegocio con unaVez anota en notif_once a
      cada dueño que ya lo tiene (<unaVez>:<dueño>) y el reintento de «neg» solo va a los que faltan; cada parte del aviso de lo aplicado (quien pagó, el
      negocio) va por su cuenta (avisoParte en viajes y evento-privado). (H2) barrerCobradasTarde parte de operations por o.cancelled_at (7 días; índice
      parcial operations_cancelada_tarde_idx, migración 0225) y no por captured_at: el viaje cobrado al aceptarse días antes de cancelarse tarde ya se
      repara; lo que sale de la ventana sin repararse (7 a 30 días) abre UNA alerta hold_stuck reparar:<cobro>, sin mover dinero solo. (H3) La mitad es
      min(floor(tot/2), amt − ref) en la regla y en su relectura. (H4) Los reintentos del aviso esperan 1, 5, 15, 60 y 240 minutos
      (AVISO_TARDE_ESPERA_MIN); agotados, o sin la regla para armar el aviso (reglaTardeLeida null), la alerta propia hold_stuck aviso:<cobro> (dice a
      quién no le llegó y remite a cobrada:; sin migración), y la alerta cobrada: ya no pide «díselo tú»: remite a aviso:. (H5) El resultado del aviso se
      escribe solo si avisoCobroAt sigue siendo el del reclamo; reclamarAvisoCobro (la cancelación) ya no reclama lo que el barrido reclamó (aunque lo
      haya devuelto): a quien pagó no se le repite el que ya le llegó. (H6) El reintento se busca por la operación (avisoCobroFalta), sin depender de que
      exista la alerta cobrada:. din9x (sin correr aquí): DV acepta los dos textos válidos de la devolución y espera al libro; las alertas que abre la
      prueba se marcan resueltas al final (notaAlerta); H1 con los avisos reales (lib/avisos.ts con el SMS que falla y un dueño que no queda), H2 (cobrado
      hace 3 días, cancelado ahora; y fuera de la ventana) y H4 (agotado → aviso:).
      Revisión de ae940a7 (hecho): din9x caía en la sección 6 por la PRUEBA, no por el código: el stub de push/cola › destino no usaba su parámetro de
      canales ($3) y Postgres rechazaba la consulta de avisar («bind message supplies 3 parameters, but prepared statement requires 2»), que avisar se
      tragaba en silencio (false sin fila). Ahora avisar deja el «no quedó» en el registro; el stub usa su parámetro. unaVez vive en avisar: la marca
      <unaVez>:<persona> (notif_once) y la fila del aviso en la MISMA sentencia (si la marca estaba, ya lo tenía: true sin otra fila); la usan el aviso a
      quien pagó (cobrada:viaje_cx / cobrada:evp_cancelado:<número>) y el de cada dueño. El SMS cuyo estado no se pudo anotar en su aviso ya no queda
      «fallo» (lib/sms › enviarSms no lanza: lo que lanza es la base después, cuando el SMS pudo haber salido; queda en el registro y en sms_outbox).
      La regla por lo cobrado deja su marca (details.reglaCobradaAt) antes de mover dinero y barrerCobradasTarde completa la que quedó a medias después de
      empezarla (sin alerta cobrada:, o sin que nadie reclamara su aviso), con su texto («quedó a medias»). avisoParte en un solo sitio (avisos.ts). din9x
      sin escapes «lo hizo el servidor» (lo que el barrido del servidor podría tomar se siembra reciente y se envejece justo antes de la pasada) y el
      cierre de las alertas también en el finally; dos veces seguidas en verde contra un servidor del worktree en :3120 (50 s y 49 s; reparto.json: 50).
      Revisión de 90170a1 (hecho): la regla del viaje ya no vuelve a pedir la devolución de su llave si ya se pidió: la que falló se renombra
      «vcx-<número>~fallida-<id>» y devolverPago mandaba otra (con la devolución a mano del equipo, el cliente la cobraba dos veces); la que no se pudo ni
      anotar (refund_stuck cancelacion:vcx-) tampoco. «completar» con la llave ya pedida lee lo aplicado (reglaTardeLeida, que dice «fallida» también sin
      fila). «completar» sin regla: «Se completó» solo con regla; si no, «No se pudo completar: aplícala a mano», con su tope (COMPLETAR_INTENTOS, 3 pasadas)
      en vez de volver cada minuto. Anotar el SMS en su aviso se intenta dos veces. din9x: a medias sin ninguna devolución (la regla se aplica, UNA
      devolución) y con la devolución fallida (ninguna fila nueva en refunds); dos veces en verde en :3120 (52 s y 48 s). avisos2j y push8c en :3120:
      push8c cayó UNA vez en «dos teléfonos → dos push» (APNs «red» contra el simulador) y pasó al repetirla, sola y junto a avisos2j: INESTABLE (no toca
      lo cambiado: el envío de push no cambió); mirar por qué el simulador de APNs contesta «red» a veces.
      Queda (revisión de 90170a1): si las DOS veces falla anotar el SMS en su aviso, el aviso queda «pendiente» sin su sms_id para siempre (lib/sms ›
      reflejar solo lo encuentra por sms_id): que reflejar también lo enlace por su origen (aviso:<id>).
      Revisión de 51a794d (hecho): «completar» que agota su tope sin regla con su alerta cobrada: ya abierta (la eligió el aviso sin reclamar) ya no se
      pierde en silencio (alertar no reescribe la cobrada: y el barrido ya no la elegía): su alerta propia hold_stuck completar:<cobro>, que dice que no se
      pudo completar y que ni quien pagó ni el negocio tienen el aviso; si esa (o la cobrada:) no se anota, el tope vuelve un paso atrás y la próxima pasada
      la intenta. La devolución de la llave que «no salió» (su fila fallida, o sin fila con su refund_stuck) se dice según lo que de verdad falta devolver
      (segunLoDevuelto): si el equipo ya la devolvió a mano, «hecha» con lo devuelto, nunca «no salió» ni «$0.00»; si falta algo, «no salió» con lo que
      falta. El comentario de reglaTardeConLoCobrado ya no dice que la resuelta a mano pierde su llave (la conserva: manual_at en su fila). din9x: la
      devolución que no se pudo anotar en la regla (soltar) y en su relectura («completar»), la ya devuelta a mano (sin fila y con la fila fallida), el tope
      con «No se pudo completar», completar: con la cobrada: ya abierta y el tope que vuelve atrás; dos veces en verde en :3120 (101 ✓, 58 s y 59 s;
      reparto.json: din9x 59, ninguna prueba cambió de parte). Guardián liberarMira (35–36); alrevesDineroDiceLoQuePaso 109/109.
      Queda (revisión de 51a794d): (a) la alerta completar: no se cierra sola (no hay estado que mirar): se marca resuelta a mano, como aviso: y reparar:.
      _Hecho (a) (26 nov, hecho por Opus): sí hay estado que mirar cuando lo completa la app: completar: (y reparar:) se cierra sola (dinero-alertas ›
      cerrarAlertasResueltas, nota «resuelta_sola» ES/EN) con la regla aplicada (reglaCobradaAt; viaje: lo que queda cobrado no pasa de la mitad; evento
      privado: perdio), su alerta cobrada: y el aviso sin nada pendiente. Lo hecho a mano (devolver por fuera, decírselo a la persona) no deja estado: la
      regla de marcarla a mano está en el comentario de cobros › barrerCobradasTarde y en docs/ayuda/admin-conciliacion.md (ES/EN)._
      (b) «hecha» con lo devuelto toma refunded_cents del cobro entero: si al cobro se le había devuelto algo antes y por otro motivo, la cifra lo incluye.
      Queda (revisión de 5255ce2, Fable; sin dinero mal movido): (M1) acotar el monto de «hecha» a lo que tocaba por la cancelación
      (min(ref, lo pedido)) o decir «ya no falta nada por devolver: revisa que cuadre»; (M2) el texto de completar: y cobrada: debe decir «mira antes
      en Stripe si la devolución vcx-<número> ya salió o va en camino» (ES/EN) para no devolver dos veces a mano; (M3) completar: afirma que cobrada:
      «no lo dice» solo por nueva === false (si dos pasadas del barrido se pisan es redundante: confirmar el candado de una sola instancia);
      (M4) si también falla el update que vuelve el tope atrás, queda en silencio salvo el registro (dos escrituras seguidas); (M5) din9x sin casos de
      cobrada: que lanza al tope, de «hecha» por las dos ramas de reglaTardeConLoCobrado y del devuelto a mano parcial.
      _Hecho M1–M5 (26 nov, Opus):_ (M1) «hecha» dice min(lo devuelto, lo pedido): lo pedido es la fila fallida de la llave o el monto de su refund_stuck
      (en la regla y en su relectura); sin saberlo, ninguna cifra y la alerta dice «ya no falta nada por devolver: revisa que cuadre» (ES/EN). Cierra también
      la (b) de la revisión de 51a794d. (M2) Todo texto de cobros.ts que pide devolver o aplicar a mano lo de un viaje cancelado tarde por quien pagó (cobrada:, completar: y también
      reparar:) termina con «Antes de devolver nada a mano, mira en Stripe si la devolución con la llave vcx-<número> ya salió o va en camino» (ojoLlave, ES/EN).
      (M3) Hay candado: barrerCobradasTarde solo se llama desde el barrido central (lib/barrido.ts, pg_try_advisory_lock 913_337_001); comentario junto a
      nueva === false y el guardián lo exige. (M4) Si tampoco vuelve el tope atrás, su alerta completar:<cobro> (texto según la cobrada: estuviera abierta o
      no se pudiera anotar), y si esa falla, el registro. (M5) din9x: «hecha» por las dos ramas con $5 devueltos antes por otro motivo ($15, nunca $20), sin
      saber lo pedido, devuelto a mano en parte por la regla y por su relectura, la cobrada: que lanza al tope y el tope que no vuelve atrás (con y sin la
      cobrada: abierta); cada caso sembrado en su estado final en una sola transacción (sembrarFinal). Guardián liberarMira (37–40); al revés con sus casos.
      Revisado por Fable (el monto de refund_stuck es «falta», lo pedido; el candado del barrido existe). Queda: (a) en devolverAlCancelar, cuando el
      negocio cancela y no queda nada por devolver, «hecha» dice todo lo devuelto del cobro (incluye lo devuelto antes por otro motivo): acotarlo como M1;
      (b) din9x dura ~72 s y pruebas/reparto.json dice 59: se regenera con la próxima corrida medida (scripts/ci/repartir.mjs).
      _Hecho (a) (26 nov, Opus):_ sin seQueda y sin nada que devolver, «hecha» dice la devolución de la llave de ESTA cancelación (devDeLaLlave); sin ella, sin
      cifra (monto 0): el aviso dice «Ya se te había devuelto todo lo cobrado» / «Ya se le había devuelto todo lo cobrado» (ES/EN, devolucion-cancelar y el
      aviso del evento privado al restaurante), nunca refunded_cents del cobro entero. Guardián liberarMira; al revés con su caso.
      _Hecho (26 nov):_ din9x ya no es INESTABLE: el caso de «cobrada» por relectura (sección 4) sembraba el cobro retenido y lo cambiaba después en sentencias aparte, y el barrido de pagos del servidor (cada minuto) podía aplicar la regla entre las dos; ahora la operación, el cobro y la devolución de su llave se siembran ya en su estado final en una sola transacción. 5 corridas seguidas en verde con el barrido corriendo (102 ✓ cada una). El código de la app no se tocó.
      Queda (revisión de efe56b9): (a) el push que no se encola después de anotar el aviso queda «pendiente» y solo en el registro: comprobar que
      barrerPush lo recoge (si no, que lo encole el barrido). _Hecho (26 nov, hecho por Opus): no lo recogía (barrerPush solo miraba la cola, y el SMS de respaldo esperaba push_ttl_h; sin respaldo quedaba «pendiente» para siempre). Ahora barrerPush encola, con la misma encolar (idempotente por aviso y teléfono; sin teléfono vivo, «sin_app» y su respaldo), los avisos con push «pendiente» de más de 2 minutos y menos de push_ttl_h sin ninguna fila en push_outbox, antes de mandar lo pendiente; índice parcial notifications_push_pendiente (0226). Guardián pushQueNoSeEncolo; al revés en alrevesDineroDiceLoQuePaso; din9z §6 lo demuestra con el servidor (pendiente sin cola → encolado y «pruebas», otra pasada no lo repite)._ (b) _Hecho en la revisión de ae940a7: la marca y la fila van en la misma sentencia._ (c) La alerta reparar: solo mira 30 días hacia atrás: si el barrido no corre en más de 23 días, lo que sale de la
      ventana en ese tiempo no alerta. (d) Las alertas aviso: y reparar: no se cierran solas (no hay estado que mirar): se marcan resueltas a mano.
      (e) El reclamo atascado (el proceso murió con el reclamo tomado) se retoma a los 10 minutos y cuenta como intento, sin la espera creciente.
      _Hecho (c), (d) y (e) (26 nov, hecho por Opus):_ (c) la ventana de barrerCobradasTarde (y la del reintento del aviso) se mide desde la última pasada
      completa del barrido (system_jobs barrido.cobradasTarde, last_ok_at; DESDE_TARDE), no desde ahora; lo de fuera de la ventana de reparo se recorre
      entero por tandas (porTandas, 100) y, si aun así quedan, la tarea sale fallida para que la ventana no avance. Sin migración (operations_cancelada_tarde_idx
      de 0225). (d) reparar:/completar: se cierran solas con la regla aplicada, su cobrada: y el aviso; aviso: cuando un reintento lo mandó; lo agotado y lo
      hecho a mano se marcan a mano (regla en el comentario y en docs/ayuda/admin-conciliacion.md ES/EN). (e) el reclamo atascado espera
      AVISO_TARDE_ESPERA_MIN[intentos + 1] (nunca menos de 10 minutos) y cuenta una vez; el del último intento no se manda otra vez: agotado y su alerta
      aviso: (atascadoAgotado). Guardián liberarMira (41–43); al revés con 15 casos (253/253); din9x 5c/5d/5e._
      Queda: (1) los que llaman a `pasarela.liberar` directo y miran `ok` (mercado › liquidarMercado, estimados, boletos › autorizaciones vencidas,
      verificacion › vencidas, suscripcion, rentas) ya no dan por soltado lo cobrado, pero tampoco lo anotan cobrado ni alertan: lo reintentan sin fin
      en silencio; pasarlos por la misma regla que liberarOperacion (anotar y alertar). _Hecho (26 nov, Opus):_ una sola función, cobros › soltarSuelta(pi,
      contexto), para toda retención que no es la de una operación con su regla: «liberada» · «cobrada» (con fila de pago, 'captured' con lo que Stripe
      capturó; nunca 'released') · «retenida» (su failure_code); alerta hold_stuck suelta:<pi> (ES/EN: qué retención, de quién, con qué negocio, cuánto y qué
      hacer en Stripe), idempotente, siempre que es cobrada y en la última vuelta de la que no se soltó; a la persona no le dice nada. Pasan por ella los ~50
      sitios: los rollback de una retención recién creada (pedido, cita, visita, inscripción, noche, fiesta, viaje, mudanza, evento privado, mercado y su
      extra, apartado, plan, boletos, patrocinios, bancoPide, cobro-fuera, rentas, renovar-retencion, la revisión de la pasarela: alerta en el acto); los
      barridos que la siguen soltando con su fila (rentas › liquidarDeposito, mercado › liquidarMercado, estimados › cobrarLiquidacion, boletos ›
      anularPorCobro: tope SUELTA_INTENTOS contado en la operación, alerta al tope, se cierra sola al soltarse); los que la dejan con su alerta (verificaciones
      vencidas, soltarVerificaciones de Pro, autorizaciones de boletos sin orden: gracia SUELTA_ESPERA_MIN, alerta y no la vuelven a elegir). También: boletos ›
      anularPorCobro y pagarBoletos marcaban 'released' / pi_released_at antes o sin mirar a la pasarela; la renta que no se aplicó decía «el depósito se
      soltó» al equipo sin mirarlo; la revisión de la pasarela decía «Se soltó la retención que sobra» sin mirarlo; a la persona, «No se cobró nada» cuando
      Stripe ya la había cobrado (patrocinios, boletos, evento privado): ahora dicen lo que pasó. Guardián liberarSoloPorLaRegla (también: ninguna llamada
      que mueve dinero se tira como sentencia suelta; no se halló ninguna); al revés en alrevesDineroDiceLoQuePaso; e2e din9z. Queda: (i) renovar-retencion ›
      cerrarNueva / cerrarSin marcan la vieja 'released' en el libro ANTES de soltarla en Stripe (si no se suelta, hay alerta, pero el libro ya la dice
      soltada; la vieja vence sola en horas) y el aviso biz_renta dice «ya no hay depósito retenido»; _Hecho (26 nov, hecho por Opus): la transacción ya no
      escribe 'released'; la vieja se suelta después por renovar-retencion › soltarVieja (soltarSuelta con su fila, «sigue»): «liberada» → 'released';
      «cobrada» → 'captured' con lo que Stripe capturó; «retenida» → sigue 'held' con su failure_code y su alerta suelta:<pi> desde la primera vuelta, y el
      barrido la sigue soltando (barrerRenovaciones › reintentarViejas; la alerta se cierra sola). Mientras no se suelta, la vieja ya no cuenta (renovación
      done/failed): rentas › liquidarDeposito y los pasos 4 y 5 de barrerRentas, estimados › planLiquidar, vivoRetenido y renovarRetenciones la dejan fuera
      (antes se habría cobrado o renovado dos veces). El aviso: biz_renta dice «ya no hay depósito retenido» solo con «liberada»; si no, «todavía no se soltó
      de su tarjeta…» o «Stripe ya la había cobrado ($X)…» (ES/EN, rentas › renovQue); el estimado, hold_fallo_suelta y biz_hold_fallo_suelta (0226, con
      {dinero} de soltadaO; al negocio «no lo cobres en el local» si ya se cobró), nunca «Pagas eso en el negocio». Guardianes liberarSoloPorLaRegla (6: un
      'released' en payments solo después de mirar «liberada») y retencionRenovadaComoIntencion; al revés y din9z §4._ Queda de esto: la vieja que Stripe ya
      había cobrado al RENOVAR (cerrarNueva: hay nueva retenida y la vieja cobrada) solo alerta al equipo (no se avisa al negocio ni a la persona); decidir si
      se le avisa o si se suelta la nueva; (ii) din9z no está en pruebas/reparto.json (aviso:
      se asigna con la próxima corrida medida, scripts/ci/repartir.mjs). _Hecho en la revisión de 483a3af: quien llama a capturarPlataforma
      (boletos, patrocinios) anota lo que Stripe capturó._ Si ese monto difiere de lo pedido (alguien capturó otro desde Stripe), los boletos o el
      patrocinio quedan emitidos por el precio y cobrados por menos: _hecho en la revisión de 621f214: alerta al equipo de dinero (capturado:)_; queda
      decidir si además se ajusta el boleto o el patrocinio (hoy lo decide el equipo desde la alerta). (2) La pantalla de quien suelta (el «Listo» de «No me sirve»,
      «No hay cupo» del panel, las de pedidos, citas, noche, fiesta, inscripción, viaje y apartado) solo distingue «retenida»; ante «cobrada» dice lo de
      siempre: el aviso sí lo dice bien (soltadaO). _Hecho (26 nov, hecho por Opus): las acciones devuelven soltada (devolucion-cancelar › vistaSoltada:
      «retenida» o «cobrada», con su monto) en vez de retenida, y las pantallas la dicen con notaAlSoltar, el MISMO texto del aviso (soltadaO): «No me
      sirve» y cancelar de cita, noche, fiesta, inscripción y apartado; «No me sirve» del viaje; «No hay mesa / cupo / fecha», «No puedo» y «Rechazar» del
      panel (noche, fiesta, inscripciones, viajes, mercado, pedidos); también cancelar (a tiempo) de noche, fiesta e inscripción. Guardián
      liberarSoloPorLaRegla (7) y devueltoSoloSiSalio; al revés; din9z §5 (noche «No me sirve» ES/EN, panel «No hay mesa» ES/EN, apartado «Cancelar» con la
      retención ya cobrada en el simulador)._ Queda: cancelar el viaje (cliente) no lleva soltada (su regla tarde con lo cobrado la dicen el aviso y la vista
      del viaje); cancelar el pedido del mercado ya lo decía con su mensaje. (3) _Hecho en la revisión: el aceptado que Stripe ya no deja cobrar alerta y sale del barrido._
      Queda decidir qué se hace con él (¿se cancela el pedido? ¿se le pide otra tarjeta?): hoy lo resuelve el equipo a mano desde su alerta. (4) La
      cobrada de una cancelación A TIEMPO (Stripe ya lo había cobrado) no se devuelve sola: la alerta pide revisarlo; decidir si la regla «devolver todo»
      se aplica sola como la tarde. (5) El aviso que manda el barrido al aplicar la regla repite la plantilla de la cancelación («Cancelaste tu viaje…» con
      «La retención sí se había cobrado…»): sirve, pero una plantilla propia («Lo que pasó con tu viaje cancelado») se leería mejor; si se hace, migración
      nueva. _Hecho en la revisión de 621f214: si el aviso falla después de reclamarlo, el reclamo vuelve y el barrido lo reintenta (hasta 5 veces;
      después solo queda en el registro y en la alerta)._ (6) La carrera entre la cancelación y el
      barrido sigue posible en lo que no es aviso: la cancelación que leyó el cobro retenido escribe cobroMitad 0 antes de que devolverAlCancelar lo
      corrija (un instante); y si la relectura llega antes de que el barrido anote la devolución vcx-, la regla sale sin devolución (dev null) y el aviso
      solo dice lo cobrado (la devolución avisa sola al cerrarse, pay_refund).
      (7) Revisión de 621f214, lo que queda: _hecho en la revisión de efe56b9: barrerCobradasTarde parte de operations por cancelled_at con su índice
      parcial (0225) y encuentra el viaje cobrado días antes de cancelarse tarde; lo que sale de la ventana alerta (reparar:)._ El aviso va antes de la alerta cobrada:: si el proceso muere entre los dos, la
      regla y el aviso quedan y la alerta no (el reparo no la vuelve a abrir porque la regla ya está aplicada). Si dos barridos la encuentran cobrada a la vez, la
      alerta la anota el primero que llega: si es el que perdió el reclamo del aviso, no dice si el aviso llegó (details.avisoCobro sí lo dice). La alerta capturado: no se cierra sola (no hay
      «estado» que mirar): se marca resuelta a mano. alrevesDineroDiceLoQuePaso sin medir en el CI: su duración en pruebas/reparto-alreves.json es la del
      corredor local (ver la línea de la medida).

## Repaso corto tras una roja (decisión AU, 24 nov) — lo que queda por ver en real
- [x] **→ 9b** · La línea `RESULTADOS` de `pruebas/correr.mjs` en el registro real de cada parte (la primera dirigida que la traiga: una por parte, `completa:true`). _Visto el 24 nov: las 24 partes de las corridas 45453498666,
      45472900060 y 45475257746 dejan su línea, `completa:true` y sin inestables._
- [x] **→ 9b** · Una parte CANCELADA a propósito: si GitHub le hace llegar la señal al corredor, deja `RESULTADOS` con `completa:false`; si no llega, esa R1 se queda
  sin repaso (fallo seguro: toca la dirigida entera) y «sumar las rojas de una cancelada» no ocurre nunca. Decidir si hace falta reenviar la señal en ci.yml.
  — **✓ (3 dic):** sin tocar ci.yml: una corrida CANCELADA con otra cabeza que HEAD ya no obliga a la dirigida entera por una parte cancelada antes de arrancar (sin `RESULTADOS`);
  las partes con `RESULTADOS` siguen sumando sus rojas. `rojasDeIntermedia` (subir.mjs), casos de `--casos`; ver HERRAMIENTAS.

- [x] **→ 9b** · **Avisos en un solo idioma que el guardián todavía no ve (25 nov, revisión de 0513611):** `avisoNegUnIdioma` ahora entra en los subdirectorios de `apps/web/lib/`
      y en `apps/web/app/**/acciones*.ts`, y corre `revisar()` sobre el OBJETO de cada llamada directa a `avisar`, `avisarNegocio` y `avisarTelefono` (también `av.avisar(…)`) y sobre
      el `vars: { … }` / `v: { … }` de un aviso guardado para después: un `.es` suelto, un texto sin su par en inglés, `(…, true)`, el `[0]` de un par y el dinero armado a
      mano («$» + toFixed). La regla de « con ${…}» mira CADA aparición, la consulta `{svc,es}` acepta cualquier alias (`as plan`) y la excepción `as ymd` es ahora una marca
      explícita en la consulta (`/* pantalla */`; el guardián la mira antes de que `sinComent` la quite); un par `{x}` + `{x_en}` (msg_equipo, ord_rep_msg, drv_sancion) lleva cada idioma en su variable y está bien. La lista de pendientes
      (`PENDIENTES_UN_IDIOMA`, por archivo) hoy está vacía y el guardián exige que SIGA vacía (antes «solo baja»: una entrada nueva con su llamada mala pasaba): se arreglaron las ~100 llamadas que halló (rentas, apartados, layaway, boletos, boletos-despues,
      evt-cambios, evt-liquidacion, evt-avisos, evt-admin, espera, cupones, mercado, puerta, puerta-sync, puerta-equipo, beta, disputas, planes, patrocinio, patrocinio-evento,
      acciones-gam…). `citas.ts › miaCita` manda el servicio como { es, en } y la pantalla (Servicios.tsx) lo muestra en su idioma. avisos › porIdioma cae al español si el
      inglés viene vacío. Sin migración: nada de lo guardado cambió.
      **Revisión de b5edd4c (25 nov, hecho):** (1) el guardián mira ahora todo ayudante `avis…(` cuyo cuerpo llame a `avisar…(` (avisarEvp, avisarDueño, avisarC, avisarEquipo…) en cada
      llamada del archivo y en cualquier argumento, y las variables `const vars = { … }` / `aviso = { … }`; sale en Bi lo que se escapaba por ahí (evento-privado: el día, «No respondieron
      a tiempo», «No se había cobrado nada»; suscripción: el día con «es-US» fijo y el respaldo «tarjeta»; mercado: el artículo y el sustituto; estimados: «liberado»; mensajes y planes:
      «Un cliente» / «El cliente» ya no salen del SQL; también envios, apartados, rentas y solicitudes, que tenían el mismo nombre de respaldo en español). (2) `PENDIENTES_UN_IDIOMA` tiene que seguir vacía. (3) `revisar()` corre sobre
      cada `{…}` de primer nivel del argumento: un objeto dentro de un ternario ya se mira (rentas › devolver, acciones-colas). (4) Un par `{x}` + `{x_en}` vale solo si la plantilla
      en inglés de `packages/db/migrations` lee `{x_en}` (la de la llamada; sin plantilla a la vista, la de cualquiera). (5) Una ruta es solo un texto que empieza por «/» y lleva letras, cifras
      y `-/?=&.:`; el nombre propio fijo `"To'Latino"` no se duplica en { es, en }; las propiedades `href` y `tpl` no son texto. (6) La marca de pantalla es `/* pantalla */`. (7) `porIdioma`
      respalda en los dos sentidos (`es ? x.es || x.en : x.en || x.es`) y `avisarMuchos` resuelve los { es, en } de `v.es` y `v.en` por idioma (la vía con SMS ya iba una por una; lo nuevo es que cada
      persona recibe las variables de SU idioma). Al revés: 17 casos nuevos en alrevesDineroDiceLoQuePaso (el harness acepta ahora varias ediciones por caso: «entrada nueva en pendientes + llamada mala»).
      _Lo que el guardián sigue sin ver:_ un valor armado por un ayudante de OTRO archivo que devuelve un solo idioma (p. ej. `prometido(…, es)`, `horasTxt(…, true)` dentro de un par
      `horas`/`hours`); un ayudante declarado como `const avisarX = async (…) =>` (solo se leen las `function`); un ternario que mezcla un Bi con un texto suelto DENTRO de una propiedad
      (basta un `en:` en el valor para que `revisar` lo dé por bueno); lo que se arma en una variable con otro nombre que `vars`/`aviso`; los valores de `avisarMuchos` ({ es: {…}, en: {…} }:
      no se revisa su contenido); y un nombre de respaldo en español que no es un texto en la llamada (un `?? "Un cliente"` en una variable que luego se pasa, sin `en:`). Se vigilan con el al revés y la revisión.
      **Revisión de e2c1e55 (25 nov, hecho):** (1) el guardián exige que la vía con SMS de `avisarMuchos` elija el idioma de cada persona (`avisar(id, tpl, en.has(id) ? ven : ves, o)`). (2) Un archivo
      que declara su PROPIO `function avisar(` (envios: `avisar(numero, quien, tpl, extra)`; mercado) se mira en los objetos de TODOS sus argumentos, no solo del tercero. (3) `href`, `tpl`, `ref`,
      `sinSms`, `actor` y `unaVez` solo se saltan en los objetos que NO son el de variables (las opciones, el aviso guardado `aviso = { … }`); en el de variables (`vars = { … }`, el segundo
      argumento de una llamada directa) una variable con ese nombre lleva su texto y se mira. (4) En un archivo que avisa, `coalesce(nullif(…first_name…), 'Palabra') as …` falla salvo
      que la consulta lleve `/* pantalla */`: el nombre de respaldo en español no sale del SQL a un aviso. Arreglado donde llegaba a un aviso: el cliente de viajes, noche, fiestas, inscripciones,
      visitas, layaway, evento privado, envíos, rentas (el depósito, el barrido y la devolución tarde), apartados, el «Vecino» del boleto que te mandan (boletos-despues › transferir) y el «Un cliente»
      con que El Compa pasa un mensaje (compa/conversacion, también «un cliente en WhatsApp/SMS»): el SQL deja el nombre vacío (`nullif(…)`) y el JS pone `?? { es: "Cliente", en: "Customer" }`. Las
      ~40 consultas de pantallas (listas del panel, colas y admin, constancia de una disputa) llevan `/* pantalla */`. (5) `avisarMuchos`: el idioma se lee de mil en mil y, si la consulta falla,
      cae al español (como la otra vía); `porIdioma(v.es, true)` quedó dentro del `try`. Al revés: 5 casos nuevos en alrevesDineroDiceLoQuePaso. Sin migración.
      **Revisión de 4691118 (25 nov, hecho):** la marca `/* pantalla */` ya no se acepta a ciegas. (1) `apartados › leer` (lector compartido que arma `x` para la pantalla Y para los avisos) seguía
      dando `coalesce(…, 'Cliente') as cliente` bajo la marca: el respaldo en español llegaba al aviso (`x.cliente ?? {…}` nunca usaba el respaldo bilingüe). Ahora `leer` deja el nombre vacío
      (`nullif(u.first_name, '') || …`), la fila interna es `cliente: string | null`, el aviso pone `?? { es: "Cliente", en: "Customer" }` y la pantalla (apartadoVista / apartadoPanel) `?? "Cliente"`.
      (2) El guardián: una consulta marcada que vive en un lector compartido (función o constante que NO se exporta: leer, SEL, FILA, opDe) falla si el mismo archivo pasa `<fila>.<alias>` (la fila
      que sale de ese lector) dentro del objeto de un `avisar*`; y la marca dentro de un ayudante que arma un trozo de SQL (`QUIEN` en boletos-despues) falla: la marca va en cada consulta de pantalla
      que lo usa (boletos-despues › verTransferencia, devoluciones, ayudas, boletosOrdenPanel), y una consulta que usa un ayudante con respaldo sin su marca también falla. Al revés: 4 casos nuevos
      (175/175). (3) Se probó quitar la marca de acciones-colas (3) y acciones-negocios (1): el guardián las sigue pidiendo (el SQL da el respaldo y el archivo avisa), así que se quedan. (4) El respaldo
      de El Compa («Un cliente») va en minúscula, como en la línea del canal: «un cliente» / «a customer». _Sigue sin verse:_ un lector que entrega la fila por otra función (sin `const x = … lector`)
      o un alias renombrado en la consulta de pantalla. Sin migración.
- [x] **→ 9b** · **La captura de la ficha dependía de la hora real (26 nov, CI 45825579131, hecho por Sonnet):** _causa:_ «Abierto · hasta 9 PM» de la ficha lleva dentro el punto verde, y la lista de zonas tapadas de `correr.mjs` solo miraba hojas del DOM: esa línea nunca se tapaba. La aprobada decía «hasta 9 AM» (tomada antes de las 8 de Hazleton); entre las 8 y las 11 el corredor deja el negocio «hasta 1 PM» y desde las 11 «hasta 2 AM». Además la aprobada llevaba Novedades después de Reseñas y desde el 24 nov (0c23669) va tras Resumen: ~0,43 % fijo de diferencia que nunca se re-aprobó; con el ~0,07 % de la hora el CI llegó a 0,50 % justo (1296 px, reproducido aquí en WebKit: 1018/141/77/60 contra 1018/140/77/60 del CI). _Arreglo:_ `correr.mjs` tapa también el elemento con hijos cuyo propio texto es de hora (`propio`); capturas de ficha de iphone-se, iphone-15 e iphone-15-pro-max aprobadas de nuevo; guardián `capturaSinHora` ampliado + caso al revés en `alreves9b3`. No se subió MAXIMO ni UMBRAL ni se tapó la tira de pestañas. _Pendiente:_ la ficha de pixel, galaxy y los tres escritorios tiene la misma tira vieja (en el CI pasan; aquí Chromium renderiza otras fuentes y no se pudo re-aprobar con fiabilidad): re-aprobar con `aprobar=si` en el CI la próxima vez que una caiga.
- [ ] **→ 9b** · **Rebalancear `pruebas/reparto.json` (27 nov):** regenerado sin rebalancear con la corrida 45923655073 (asigna `barr9t9b`, `din9z`, `expeq9t` y `pat9tmes`); la parte más larga queda 13 % sobre la media (949 s contra 842 s). Rebalancear (`--rebalancear`) en un commit propio con su confirmación completa (dos seguidas + barajada).
- [x] **→ 9b** · **`repartir.mjs --alreves` escribe un reparto vacío sin quejarse (28 nov, Fable):** con un registro cuyas líneas «✓ <suite> … s» vienen
      con sangría (el de una dirigida local), leyó 0 suites y reescribió `pruebas/reparto-alreves.json` con «0 suites · la más larga -Infinity s» en vez de
      detenerse (se deshizo a mano; las dos duraciones nuevas, `alrevesAltFin` 28 s y `alrevesBateriaCompa` 283 s, se anotaron con su fuente). Arreglo: con
      0 suites leídas no escribe y sale con 1, y acepta la sangría; su caso en `--casos`. _hecho (28 nov, Sonnet):_ acepta sangría y la hora de GitHub; 0 suites leídas = sin escribir y salida 1; un registro parcial solo actualiza las suites que trae y conserva las demás (lo dice al terminar); 4 casos nuevos en `--casos`. Va solo, como todo cambio del CI (AM). También: un encargo que suma
      pruebas de punta a punta las asigna con `repartir.mjs --regenerar` en su mismo commit (el 28 nov cinco sin asignar pusieron roja `alrevesReparto`).
- [x] **→ 9b** · **`recursos.sh` cayó por no resolver raw.githubusercontent.com (28 nov, CI 46170781879, parte 6/8; hecho por Sonnet):** `curl -fsSL` sin reintentos tumbó la parte
      sin correr ninguna prueba. Ahora los dos documentos de Google se bajan con `--retry 5 --retry-all-errors --retry-delay 5` (a un `.parcial`, y si no se puede bajar falla
      diciendo cuál archivo) y `entorno-pruebas/action.yml` los guarda entre corridas con `actions/cache` (llave por el hash de `recursos.sh`, que lleva su commit fijo; la huella
      sha256 se sigue comprobando). Lo vigila el guardián del entorno de pruebas en `guardianes/run.mjs`. Va solo, como todo cambio del CI (AM).
- [x] **→ 9b** · **El archivo de datos lee tablas sin índice por la columna de la persona (28 nov, Fable, al revisar el orden de las exportaciones):**
      `compa_messages` solo tiene `(user_id, at)` PARCIAL (`sender = 'user'`), así que `where user_id = $1` del archivo recorre la tabla entera (medido con
      EXPLAIN en la base de pruebas). Con el «order by» nuevo y el cursor optimizando para el 10 %, el plan era aún peor (la llave primaria entera, filtrando);
      se arregló con `set local cursor_tuple_fraction = 1` en `porPartes` (el archivo lee todo). Falta: un índice por la columna de la persona en cada tabla
      del mapa de datos que no lo tenga (migración con `create index concurrently` fuera de transacción) y un guardián que lo exija para toda tabla que
      exporta; medirlo con `scripts/carga` (400 000 avisos, 1 M mensajes de El Compa).
      _hecho (28 nov, Opus):_ **la lista**, medida en la base de pruebas con `pg_index` (índice btree cuya PRIMERA columna es la de la persona, sin `where`
      o con `where <columna> is not null`, que la consulta cumple) y con EXPLAIN de las 77 consultas reales de `datosDeCuenta` (con `enable_seqscan = off`):
      faltaban **30 de las 76** tablas que exportan. Sin ningún índice que empiece por la persona: `city_notices`, `follower_coupon_uses`, `job_saves`,
      `photo_reports.reporter_user_id`, `post_comments`, `post_saves`, `private_event_acceptances`, `private_event_asks`, `search_logs`, `support_email_in`,
      `support_messages`; solo con uno parcial que la consulta no cumple: `appointment_alerts`, `campaign_sends`, `city_beta_invites`, `city_waitlist`,
      `compa_messages`, `delivery_drivers`, `door_staff`, `item_saves`, `payment_methods`, `promo_codes.promoter_user_id`, `push_tokens`,
      `reservation_waitlist`, `search_alerts`, `user_addresses`, `user_blocks`, `user_homes`, `user_insurances`, `user_vehicles`, `waitlist_entries`. En
      cinco (`job_saves`, `post_saves`, `city_notices`, `campaign_sends`, `photo_reports`) la persona iba en SEGUNDO lugar de otro índice y el plan recorría
      ese índice entero (EXPLAIN lo daba por «con índice»: por eso la lista sale de `pg_index` y no solo del plan). Las
      sanciones (`target_kind, target_id`) y `compa_conversations` (parcial `user_id is not null`) ya servían. **Migración 0233**
      (`0233_archivo_indice_por_persona.sql`): un índice por (columna de la persona, llave) en las 30 —lee solo lo de la persona y ya en el orden del
      archivo—, `where <columna> is not null` en las 8 donde puede ser nula; **sin `concurrently`**: `migracionConTransaccion` no lo deja y no se aflojó (la
      vía fuera de transacción sigue en 9o «Índices sobre tablas grandes en producción», decisión del fundador), con el tope de `migracionConTope`
      (`lock_timeout` 5 s, `statement_timeout` 1 min). Después: 77/77 consultas del archivo con su índice en la base de pruebas. **Guardián
      `archivoPorPersonaConIndice`**: lee los índices de las migraciones sin base (`indicesMigraciones`: create index, llaves y unique de create/alter table,
      drop index/constraint/column/table, renombres; 10 casos dentro del guardián) para cada fila del mapa con `exporta` y rol «persona» (el filtro de
      `datosDeCuenta`, que el guardián también exige tal cual) y las sanciones; sin la 0233 da exactamente las mismas 30 que la base. Al revés
      **`alreves9bindice`** 13/13. **Medido** con `scripts/carga` a escala 0,2 en una base propia y desechable (200 000 vecinos, **1 M de mensajes de El
      Compa, 1 M de avisos**), con las medidas nuevas `archivo-compa`, `archivo-avisos` y `archivo-persona` (el código real: `datosDeCuenta` + `armarZip`,
      con su cursor): la parte de El Compa de un vecino, sin índice **p50 83 ms / p95 104 ms** (recorre el millón; la primera corrida, con la máquina
      ocupada, 141 / 373 ms) → con la 0233 **p50 3,3 ms / p95 6,8 ms**; su EXPLAIN ANALYZE, 225 ms (Parallel Seq Scan de 1 M) → 0,07 ms (Index Scan). Los
      avisos (`notifications_user_idx` ya existía): **p50 3,5 ms / p95 8,1 ms**. El archivo entero de un vecino (77 consultas y el ZIP): p50 172 / p95 261 ms
      → **p50 115 / p95 141 ms** (presupuesto nuevo en la carga: 250 ms). La sentencia que crea el índice de `compa_messages` con 1 M de filas (500 000 con
      persona) tarda **0,36 s** (índice de 19 MB) y la 0233 entera, **0,39 s**; lo que esperan las escrituras es más: cada `create index` guarda su SHARE hasta
      el commit de la transacción, así que cada tabla queda tomada desde su índice hasta el final (la primera, la suma de las 30 construcciones; el tope
      teórico es 30 × su `statement_timeout`, que es por sentencia). No medido: una cuenta de 400 000 avisos (su índice ya existía; lo de la memoria se midió
      en 9t) ni la escala 1 (la corre `carga.yml` a mano).
- [x] **→ 9b** · **La purga y la fusión leen columnas de la persona sin índice (28 nov, Opus, al cerrar el índice del archivo):** `lib/datos/purgar.ts`
      borra o vacía por lotes con `where <columna> = $1 and (…) limit n` por CADA fila del mapa (no solo las que exportan), y la fusión mueve por la misma
      columna. 16 columnas de persona que la purga o la fusión tocan no tienen un índice que empiece por ellas (base de pruebas, `pg_index`):
      `contact_taps.user_id` (tabla grande), `notifications.actor_user_id` (5 M de avisos en la carga), `dm_threads.last_from`, `post_votes`,
      `post_poll_votes`, `post_comment_votes`, `review_helpful`, `reservation_holds`, `sponsorship_entries`, `sponsorship_waits`, `ugc_translations.target_id`
      y `payer_user_id` de `event_sponsorships`, `sponsorships`, `sponsorship_payments`, `subscriptions` y `subscription_charges`. Falta: medir con la carga la
      purga de una cuenta, decidir cuáles (parciales por `is not null` donde quepa: casi todos los `actor_user_id` son nulos) y ampliar
      `archivoPorPersonaConIndice` a toda fila del mapa que la purga o la fusión leen. Para 9o: los índices de la 0233 van sin `concurrently` y en UNA
      transacción: cada `create index` guarda su SHARE hasta el commit, así que las escrituras de cada tabla esperan desde su índice hasta el final (con 1 M
      de mensajes de El Compa, 0,39 s la transacción entera, 0,36 s de ellos ese índice; con 5 M, unos 2 s, sin medir; el tope teórico, 30 ×
      `statement_timeout`). A escala, la vía es un índice por migración (cada uno con su candado y su tope); de las 30, las que crecen de verdad son
      `search_logs`, `compa_messages`, `campaign_sends`, `city_notices`, `push_tokens`, `post_comments`, `item_saves` y `support_messages` (`search_logs` con
      50–100 M de filas roza el minuto de `statement_timeout`, estimado). La forma mínima propuesta para la vía fuera de
      transacción (no hecha: aflojar `migracionConTransaccion` es del fundador): una migración «solo índices», sin begin/commit, con `set lock_timeout` y
      `set statement_timeout` de sesión y únicamente `create index concurrently if not exists` / `drop index concurrently if exists` (el guardián la acepta
      solo con esa forma exacta, y `migracionConTope` cuenta esos `set` de sesión); `migrar.sh`, antes de aplicarla y de cada reintento, borra con
      `drop index concurrently` el índice INVÁLIDO del mismo nombre que deje un intento cortado (si no, `if not exists` lo salta y queda inválido) y la
      reintenta como a las de transacción; su prueba en `migrar.test.sh` contra Postgres 16.
      _hecho (28 nov, Opus):_ **la lista**, medida en la base de pruebas con `pg_index` y con EXPLAIN (plan genérico, `plan_cache_mode =
      force_generic_plan` y `enable_seqscan = off`) de las 221 consultas reales, armadas como en el código: cada paso de `purgar.ts`, lo seudonimizado que
      solo se cuenta, `datos_purga_pendiente`, `datos_vaciar_derivados`, cada fila «mover» de `fusionar.ts` y lo fijo de la purga. **15 columnas del mapa**
      sin un índice btree que empiece por ellas: sin ninguno, `notifications.actor_user_id`, `dm_threads.last_from`, `reservation_holds`,
      `sponsorship_waits` (también la fusión) y el `payer_user_id` de `subscriptions`, `subscription_charges`, `sponsorships`, `sponsorship_payments` y
      `event_sponsorships`; con la persona detrás de otra columna (recorre el índice entero), `post_votes`, `post_poll_votes`, `post_comment_votes` y
      `review_helpful` (llave (cosa, persona)), `contact_taps` ((negocio, persona)) y `sponsorship_entries` ((tipo, ref, persona)). La 16.ª de arriba,
      `ugc_translations.target_id`, NO era un índice que faltara: la llave (target_kind, target_id, …) existe, pero `target_id in (select …)` dentro de un
      `or` es un subplan con hash y el plan solo llevaba `target_kind` al índice (todas las traducciones de cada tipo, por cuenta); lo mismo las fotos de
      sus publicaciones (`owner_kind = 'com_post'` y nada más). Y dos lecturas de la purga fuera del mapa: `purge_runs` por persona (`purgaDe`, Usuarios
      360°, recorría por la fecha; el barrido, con el parcial `where ok` y la fecha) y `compa_drafts.conversation_id` (`compa_purgar_conversaciones`, Seq
      Scan). **Migración 0235** (`0235_purga_y_fusion_por_persona.sql`): 17 índices —uno por la columna de la persona, sola (la purga no ordena), con
      `where … is not null` en las 5 que pueden ser nulas (actor_user_id de avisos, contact_taps.user_id, dm_threads.last_from, sponsorship_entries.user_id, subscriptions.payer_user_id; revisión de Fable); `purge_runs (user_id, finished_at desc)`; `compa_drafts (conversation_id)`— y
      `datos_purga_pendiente` con `= any (array(select …))` (misma firma y mismo resultado); `purgar.ts` igual en sus tres consultas (traducciones, fotos
      de sus publicaciones al vaciar y al sacarlas del almacén). Sin `concurrently` (como la 0233), con el tope de `migracionConTope`, el índice más largo
      primero. Después: ninguna de las 221 sin su índice (los únicos «✗» del script son lecturas por otra columna que sí van por su índice: el negocio de
      `business_members`, las ramas de `media` por (owner_kind, owner_id)). Aplicada y anotada en la base de pruebas con `migrar.sh`. **Guardián
      `purgaYFusionConIndice`** (hermano de `archivoPorPersonaConIndice`, con el mismo lector `indicesMigraciones`): cada fila del mapa que la purga o la
      fusión leen (exige tal cual los filtros y las consultas de `purgar.ts`, `fusionar.ts`, `datos_purga_pendiente` y `datos_vaciar_derivados`),
      `purge_runs`, `compa_drafts`, traducciones y fotos por su índice, y ningún `in (select …)` en una consulta de la purga con `or` ni en
      `datos_purga_pendiente`; sin la 0235 da exactamente las 15 + las dos. Al revés **`alreves9bpurga`** 20/20. `alreves9bindice` tenía el caso «post_votes
      empieza a exportar sin índice», que con la 0235 ya tiene el suyo: pasa a `sponsorships.ended_by` (13/13); `alreves9tdm` 32/32 con la consulta nueva.
      **Hallado al medir y arreglado:** la purga de quien escribió el ÚLTIMO mensaje de una conversación entre vecinos nunca quedaba completa: la purga
      vaciaba `dm_threads.last_text` (lo derivado, en el orden del mapa) ANTES de vaciar sus mensajes, y al vaciarlos `dm_messages_despues` volvía a escribir
      '' (no nulo): `datos_purga_pendiente` contaba esa conversación, `purge_runs.ok = false` y el barrido la repetía cada hora sin terminar nunca (en la
      carga, las 4 primeras cuentas: «quedó dm_threads.last_from 100»). Ahora lo derivado va después de los demás pasos (y la cuenta al final); guardián
      `purgaCompleta` (al revés `alreves9d`, 2 casos nuevos: 25/25) y `datos9d` con una conversación donde el último mensaje es de A, una traducción y una
      foto de su publicación (que no subió ella): `datos9d` 68/68 y `barr9t9b` 82/82 en un servidor propio con la 0235.
      **Medido** con `scripts/carga` a escala 0,2 en una base desechable propia (Postgres 16 en /dev/shm, borrada al terminar: 200 000 vecinos, 1 M de
      avisos —1 de cada 10 con `actor_user_id`, como los de la Comunidad, que ahora genera `apps-1m`; más 20 000 de la encuesta de 100 mil—, 100 000
      conversaciones entre vecinos), con las medidas nuevas `purga-cuenta` (el `purgarCuenta` real, 20 cuentas distintas) y `fusion-cuenta` (`fusionar`
      en una transacción que se deshace): la purga de una cuenta, sin la 0235 **p50 477 / p95 637 ms** (otra corrida con la máquina ocupada: 681 / 1 157)
      → con ella **p50 147 / p95 211 ms** (otra corrida: 131 / 180; presupuesto nuevo: 500 ms, fijado a escala 0,2). EXPLAIN ANALYZE: contar los avisos de un actor (20 000 suyos
      entre 1 M) Parallel Seq Scan 119 ms → Index Scan 7 ms; `dm_threads` por `last_from`, Seq Scan de 100 000 filas 12,9 ms → 0,6 ms. La fusión de dos
      cuentas nuevas: p50 26 / p95 43 → p50 22 / p95 43 ms (otra corrida: 20 / 27; presupuesto 100 ms; su única tabla sin índice, `sponsorship_waits`, es chica en la carga). La
      0235 en esa base: **0,35 s** la transacción entera (el índice de avisos 0,25 s, el de `dm_threads` 0,08 s, los otros 15 menos de 2 ms cada uno): las
      escrituras de avisos esperan unos 0,35 s, las de `dm_threads` unos 0,1 s y las demás unos 20 ms; con 5 M de avisos, ~1,3 s (estimado, lineal; sin
      medir). La nota «Para 9o» de arriba sigue en 9o «Índices sobre tablas grandes en producción» (abierta). No medido: la escala 1 (`carga.yml` a mano)
      ni `contact_taps` con millones de toques (la carga no lo llena; su índice es parcial y chico).
- [x] **→ 9b** · **La fusión de cuentas falla entera si la cuenta comentó en la Comunidad (28 nov, Opus, al medir la 0235):** el mapa dice
      `com_comments.author_user_id` → `"fusion": "mover"`, pero `com_comments_forma` no deja cambiar el autor de un comentario («un comentario no cambia
      de publicación, de hilo ni de autor»): `fusionar` lanza y se deshace la fusión entera. Medido en la carga (todos los vecinos comentaron: ninguna
      fusión pasa) y probado fila por fila en una transacción que se deshace: es la única de las 29 filas «mover» que la base rechaza (`com_posts` y
      `early_access` tienen disparadores que miran a la persona y la dejaron mover). `datos9d` no lo ve: sus cuentas no comentan. Decidir: que la fusión
      mueva los comentarios (el disparador lo deja solo dentro de la fusión, como `tl.purga` en la purga) o `"fusion": "no"` para `com_comments` (quedan en la
      cuenta fusionada, como los mensajes). Mientras, `fusion-cuenta` de la carga mide con dos cuentas nuevas, sin comentarios.
      _hecho (28 nov, Opus):_ la fusión SÍ mueve los comentarios (decisión: la más fiel al mapa y reversible; en REVISION para el fundador). **No era la
      única:** la prueba fila por fila de las 29 filas «mover» contra la base de pruebas (el mismo `update` de `fusionar`, con el «not exists» de sus
      índices únicos, de una cuenta con filas ahí a una nueva; en una transacción que se deshace; las 4 tablas vacías en la base, con una fila puesta
      dentro) encontró otra que la base rechazaba: `early_access.user_id` («la lista no cambia de persona ni de fecha»; el encargo anterior la probó con
      una cuenta sin lista). Migración **0237**: `fusion_en_curso(de, a)` (tl.fusion = '<de>><a>', nunca nula) y `com_comments_forma` y
      `early_access_reglas` con la misma firma, que dejan cambiar a la persona SOLO dentro de la fusión de ESA cuenta en ESA otra (sin la variable o con
      la de otro par, el mismo rechazo y el mismo mensaje; la publicación, el hilo, la fecha y el número de fundador siguen sin cambiar nunca); la
      insignia Fundadores (`early_access_insignia`) corre también al cambiar `user_id`, así que la cuenta que queda la recibe con la lista.
      `lib/datos/fusionar.ts` pone `tl.fusion` con `set_config(…, true)` antes de mover y la vacía al terminar de mover. Fila por fila, después: 29/29
      con la variable (y con hasta 40 cuentas por tabla: 480 cuentas, 1 592 filas, 0 errores); sin la variable o con la de otro par, solo
      `com_comments` y `early_access` rechazan (las otras 27 no miran a la persona). Guardián **`fusionMueveLoQueDice`** (ningún disparador de una tabla
      «mover» rechaza el cambio de su columna sin `fusion_en_curso(old, new)` ni rechaza todo update; solo `fusionar.ts` pone `tl.fusion`, local, con
      el par, y la apaga); `datos9d` fusiona una cuenta con un comentario y su lugar en la lista y mira el al revés en la base (sin la variable, con
      la de otro par, cambiando la publicación; la insignia pasa). Al revés `alreves9bfusion`. Ayuda de Privacidad (ES/EN) con lo que pasa. Carga:
      `fusion-cuenta` mide ahora con dos vecinos que comentaron (antes, con la 0236, fallaba en el primer intento: «un comentario no cambia de
      publicación, de hilo ni de autor»); con la 0237, **p50 38 / p95 49 ms** (otra corrida: 30 / 43; presupuesto 100) y comprueba que movió los comentarios.
- [x] **→ 9b** · **El barrido de la purga lee cada minuto TODAS las cuentas borradas de la historia (28 nov, Opus, al medir la 0235):**
      `purgarVencidas` busca `delete_at <= now() and status <> 'merged'` sin purga completa, en orden de `delete_at`; una cuenta purgada conserva su
      `delete_at`, así que `users_borrar_fecha` trae todas las borradas y cada una se descarta contra `purge_runs` (ahora por su índice, 0235). Medido en la
      base desechable de la carga con 100 000 cuentas ya purgadas y ninguna pendiente: **277–386 ms por vuelta** (Index Scan de las 100 000 + 100 000
      búsquedas en `purge_runs`), cada minuto, y crece sin tope con los años. Arreglo propuesto: que la purga completa deje la marca en `users` (p. ej.
      `purged_at`) y un índice parcial de las vencidas sin esa marca.
      _hecho (28 nov, Opus):_ migración **0238**: `users.purged_at` (nula; la pone `purgarCuenta` en la MISMA transacción que su corrida, después de
      anotarla y solo si no quedó nada pendiente) y el índice parcial `users_purga_pendiente_idx (delete_at, id) where delete_at is not null and
      purged_at is null and status <> 'merged'`, el «where» y el orden de `purgarVencidas`, que ahora lee solo las vencidas sin marca. Las purgadas sin
      marca (las de antes de la 0238, y las que purgue la versión anterior de la app si vuelve a servir: no conoce la marca) las marca
      `marcarPurgadas` por tandas de 1 000 al empezar cada vuelta del barrido, con la fecha de su corrida completa: el relleno va ahí y no en la
      migración (un update de todas sería una sentencia larga sobre users detrás del candado del «add column»; hoy el sandbox tiene 14 purgadas y
      producción ninguna). Columna e índice en la MISMA migración (la 0239 ya era de otro encargo): users es chica donde corre (sandbox ~7 000,
      producción vacía); el candado ACCESS EXCLUSIVE dura toda la transacción, medido abajo; con users grande irían aparte (o por la vía concurrently
      de 9o). **Medido** con `scripts/carga` a escala 0,2 en una base desechable propia (Postgres 16 en /dev/shm, borrada al terminar: 300 388 cuentas,
      100 000 de ellas ya purgadas —medida nueva en `apps-1m`, generada con su corrida completa y sin marca—, 1 M de avisos, 1 M de comentarios),
      medidas nuevas `purga-marca` y `barrido-purga` (el `purgarVencidas` real, sin ninguna pendiente): **antes p50 205 / p95 327 ms por vuelta**
      (EXPLAIN: Index Scan de las 100 024 por `users_borrar_fecha` + 100 024 búsquedas en `purge_runs`, 233 ms, 500 552 páginas) → con la 0238,
      mientras quedan sin marcar, cada tanda de 1 000 **p50 101 / p95 120 ms** (otra corrida: 67 / 84; 100 vueltas para las 100 000; el update de users con sus 17 índices
      es lo que pesa) y, ya marcadas, **p50 4 / p95 5,6 ms** (otra: 3,3 / 4,5; antes del vacuum: el índice guardaba las 100 000 entradas muertas) y **p50 2,3 / p95 3 ms**
      después (EXPLAIN de la consulta: Index Only Scan de `users_purga_pendiente_idx`, 0,02 ms, 1 página; presupuesto nuevo: 20 ms). La 0238 en esa
      base: el «add column» 2 ms, el índice 60 ms; la transacción entera **62 ms** (todo ese tiempo nada lee ni escribe users); con 1 M de cuentas,
      ~200 ms (estimado, lineal; sin medir). `purga-cuenta` sigue igual (p50 159 / p95 225 ms; otra, 142 / 166). Guardián **`purgaConMarca`** (la consulta del barrido,
      la tanda, la marca solo con la purga completa y solo desde `purgar.ts`, el índice con ese «where»); `datos9d` mira la marca y que una purgada sin
      marca la recibe de la tanda con la fecha de su corrida sin purgarse otra vez. Al revés `alreves9bfusion`.
- [x] **→ 9b** · **La fusión de dos cuentas que se relacionaban entre sí deja filas que la app no permite (28 nov, Opus, al hacer la 0237):** la fusión
      mueve cada fila «mover» tal cual, sin mirar a quién apunta. Si la cuenta que se va seguía a la que queda, `follows` termina con la que queda
      siguiéndose a sí misma (`follows_antes` lo rechaza solo al insertar: «nadie se sigue a sí mismo»), y los contadores de seguidores no cambian
      (`follows_comunidad` corre al insertar y al borrar); si reseñó un negocio de la otra, queda una reseña del dueño a su propio negocio; lo mismo
      con lo que cuenta «de otra persona» (la mejor respuesta de una publicación propia, una recomendación). No falla (no se ve en la carga ni en
      `datos9d`): queda mal en silencio. Arreglo propuesto: una fila por clase en el mapa con lo que pasa al fusionar cuando apunta a la otra cuenta
      (no se mueve y queda en la fusionada, o se quita con su estado), y la prueba fila por fila de la 0237 con dos cuentas que se siguen y se reseñan.
      _hecho (29 nov, Opus):_ buscado por clase, no por pantalla: de cada una de las 29 filas «mover» del mapa, cada columna que apunta a otra persona,
      a un negocio o a lo que alguien publicó (llaves foráneas que no son la ciudad, target_id y las del mapa: 69 columnas en 26 tablas) y lo que otra
      tabla le pone encima a la fila (votos, «útil», reportes, ocultos: 13). **Decisión** (la más segura y reversible; en REVISION): lo que apunta a la
      cuenta que queda de una forma que la app no permite NO se mueve y se queda en la fusionada tal cual (nada se borra ni cambia de estado). Son 16
      reglas: seguirla o seguir a alguien con quien ella tiene un bloqueo, de cualquiera de las dos (`follows`, «nadie se sigue a sí mismo», «hay un
      bloqueo»); ocultar algo suyo
      (`com_hidden_for`); la reseña de un negocio suyo —dueña o equipo activo— o que ella marcó «útil» o reportó (`reviews`); la publicación cuya mejor
      respuesta es suya, que recomienda un negocio suyo o que ella votó, reportó u ocultó (`com_posts`); el comentario que es la mejor respuesta de una
      publicación suya, que recomienda un negocio suyo o que ella votó, reportó u ocultó (`com_comments`); la recomendación de un negocio suyo
      (`recommendations`). Lo que la app sí deja hacer con lo propio (pedir, reservar, guardar o postularse en su negocio, comentar su publicación,
      responderse en un hilo, votar su encuesta) pasa, y cada columna lo dice. `CON_LA_OTRA` en `lib/datos/fusionar.ts`: por fila del mapa y columna,
      «queda» con su SQL sobre la fila y la regla de la app que lo pide, o «pasa» con su porqué; el update de cada fila lleva «and not (…)»; lo que se
      quedó se cuenta y va a `account_merges.stayed` (Usuarios 360° › Privacidad: «N filas se quedaron en la fusionada: apuntaban a la cuenta que quedó»).
      **No eran solo las filas:** las cifras de la Comunidad se quedaban atrás en TODA fusión (sus disparadores corrían solo al insertar): `following_n`
      del que sigue, `posts_n` y `answers_best_n`. Migración **0240**: `follows_antes` corre también al cambiar la persona o a quién sigue (un
      autoseguimiento o un seguimiento a través de un bloqueo no puede quedar, ni por la fusión); `follows_comunidad` resta en la fila de antes y suma
      en la de ahora; `com_autor_cifras` pasa `posts_n` (si era visible) y `answers_best_n` (si es la mejor respuesta) con el autor; `com_autor_antes`
      repite «la mejor respuesta es de otra persona» y «lo propio no se vota» con el autor nuevo; `account_merges.stayed`. `fusionar` recalcula
      `user_stats_cache` (pedidos, citas, reportes de lo suyo) de las dos con `user_stats_refresh`. Guardián **`fusionSinFilasImposibles`**; al revés
      `alreves9bfusion`; la prueba `fusion9b` (línea «sin una prueba permanente fila por fila»); `datos9d` fusiona una cuenta que sigue a la otra y mira
      que el seguimiento se queda y que Privacidad lo dice (teléfono y computadora). Ayuda admin-privacidad (ES/EN). Lo que sigue abierto, en sus líneas
      de abajo (lo que otras personas tienen con la fusionada; un dueño que reseña su propio negocio sin fusión; la medida a escala).
      **Tras la revisión de Fable (29 nov, Opus; la 0240 aún no salía de bases locales, se corrigió en su lugar):** (A1) los contadores por fila hacían
      la fusión cuadrática: cada fila llamaba a `com_perfil_suma` sobre el MISMO perfil de las dos cuentas (y `follows_comunidad` restaba y sumaba
      `followers_n` de cada seguido aunque a quién se sigue no cambiaba: un candado sobre el perfil de cada seguido hasta el commit, con riesgo de
      interbloqueo). Ahora, dentro de la fusión (`fusion_en_curso(old, new)`) `follows_comunidad` y `com_autor_cifras` no suman por fila, `followers_n`
      no se toca nunca si a quién se sigue no cambió, y `fusionar` recalcula al final las cuatro cifras de las dos cuentas por conjuntos
      (`com_perfil_recalcular`, nueva). Medido con el script de Fable (el mismo update de la fusión, en transacción deshecha): ver la línea «sin medir a
      escala». (A2) El «compatible» de la 0240 dice ahora la verdad: la fusión de la app anterior entre cuentas relacionadas falla entera, limpia, en
      vez de dejar la fila; se reintenta con la app nueva. (Seguridad) Antes de mover, `fusionar` copia a la que queda los bloqueos y silencios vivos de
      la que se va en los dos sentidos, salvo el que haya entre las dos (`on conflict do nothing`); el disparador del bloqueo (0099) quita los
      seguimientos entre la que queda y esa persona y cierra su conversación, y la condición «queda» de follows ve el bloqueo nuevo. (M1) No se fusiona
      la dueña ni el equipo activo de un negocio: «…transfiere el negocio (o quítale el acceso en Equipo) antes de fusionar» (la medida de la carga
      elige dos vecinos sin negocio). (M3) La auditoría de la fusión lleva lo que se quedó y los bloqueos copiados. (M4) `stayed` cuenta también lo que
      se queda por chocar (Privacidad: «…o esa cuenta ya la tenía»). (M5) La ayuda dice «un bloqueo, de cualquiera de las dos». (La carrera de
      `com_votes_antes`) lee al autor de lo votado con candado (`for no key update`, el mismo que toma después al sumar el voto: dos votos a lo mismo
      siguen en fila sin interbloquearse); comprobado a mano con dos sesiones: el voto espera al cambio de autor. `fusion9b` 87/87 (bloqueos, la dueña
      que no se fusiona, dentro de la fusión no se suma por fila ni se toca el perfil del seguido, fuera sí, `com_perfil_recalcular`); `alreves9bfusion`
      cae si vuelven a sumar por fila dentro de la fusión (en el código de la migración y en la base). Lo que queda abierto, en sus líneas: lo que se
      queda es contenido vivo en una cuenta que ya no entra; la reseña verificada partida; lo que queda de bloqueos y sanciones (seguridad).
- [x] **→ 9b** · **Pruebas que cambian la Configuración global en la base compartida (28 nov):** `compa7g` pone `compa_tope_mes_cents = 0` y cambia los límites
      de El Compa mientras corre; si a la vez corre la batería de El Compa (el guardián `bateriaCompaFija` con base, o `alrevesBateriaCompa`) en otro encargo,
      las preguntas se cortan antes de `detectar` y el caso «SIN tapar» sale «no lo notó» (pasó el 28 nov en un repaso local; la repetición pasó 39/39). En el
      CI cada parte tiene su base, así que es solo local. Arreglo: que la batería diga «no corrió» (ninguna pregunta llegó a `detectar` con algo que tapar) en
      vez de «no lo notó», y que dos encargos en paralelo no compartan base (cada uno con la suya, como en el CI).
      _hecho (28 nov, Sonnet):_ la primera mitad del arreglo. La batería marca cada pregunta con `llego_detectar_con_tapado` (tenía algo que tapar y llegó a `detectar`; solo
      informa, no decide) y la parte 1b de `alrevesBateriaCompa` cuenta cuántas lo hicieron: con 0 en la corrida base o en la alterada falla con «NO CORRIÓ: ninguna de las N
      preguntas llegó a detectar con algo que tapar…» en vez de «la batería no lo notó». **Sigue abierto (no es de este encargo):** que dos encargos en paralelo no compartan base.
- [x] **→ 9b** · **Pruebas que escriben sin disparadores en tablas que el servidor guarda en caché (28 nov, Fable; main rojo en 46185149227):** `prov9v`
      borraba las llaves con `session_replication_role = replica`, que apaga también el aviso NOTIFY tl_config (config_avisar): el lector del servidor
      seguía con las llaves de una corrida cortada y la repetición fallaba en su primera comprobación; además leía «probada» antes de que la fila se
      refrescara. _Hecho:_ prov9v avisa a mano y espera la fila (hasta 10 s); el guardián `pruebaAvisaAlCache` (tablas con config_avisar leídas de las
      migraciones) encontró la misma falta en `app8a`, `beta8f` y `tien8h`, arregladas; al revés `alrevesAvisaAlCache` 3/3.
- [x] **→ 9q** · **«Cambia la tarjeta» (0232): un aviso que falla siempre deja la tarea en rojo sin tope (28 nov, revisión de Fable):** si `avisos` devuelve
      `false` para siempre (plantilla o usuario que ya no existe), la intención queda en `marked` y `cobrosFuera` sale roja en cada vuelta del barrido. Es
      visible y no tapa a las demás, pero falta un tope (o cerrar como `done` cuando el destinatario ya no existe). Y din9t4 usa un doble de `avisos` que
      siempre devuelve `true`: falta el caso «el aviso no quedó una vez» (sigue `marked`, el barrido reintenta y lo manda una sola vez, con la marca real).
      _hecho (28 nov, Opus):_ tope por intentos, espaciados como el aviso de la cancelación tarde. Migración 0236: `card_ask_tries` (cuántos intentos de los
      avisos no quedaron; solo sube de uno en uno mientras está `marked`), `card_ask_try_at` (cuándo el último; lo pone la base) y el estado final `unsent`
      (solo desde `marked` y en la MISMA sentencia que cuenta el intento que lo cierra; `card_ask_at` dice cuándo). `rentas › pedirTarjeta` cuenta cada
      intento que no queda una vez (solo si nadie lo contó desde que lo leyó: dos a la vez no gastan dos) y el barrido lo reintenta pasada su espera
      (`cobro-fuera › TARJETA_ESPERA_MIN` = 1, 5, 15 y 30 min desde el anterior; nunca antes de la gracia de 10 min), no en cada vuelta: la tarea sale roja
      solo en los reintentos que no quedan, no cada minuto. El quinto que no queda abre UNA alerta `hold_stuck` `tarjeta:<intención>` (el canal y la forma de
      `aviso:<cobro>`: número de la renta, a quién no le llegó, «díselo tú»; ANTES de cerrar, así un corte en medio no deja `unsent` sin alerta ni abre otra)
      y deja `unsent`: el barrido ya no la toma (sale del índice) y la tarea no sale roja por ella. Lo que ya quedó de un aviso (su marca `unaVez`) no se
      repite en ningún reintento. No se distingue «el destinatario ya no existe» de otro fallo: los dos llegan al tope (≈1 h desde el «no» del banco); nada
      se borra (estados), así que es raro. din9t4 (114/114, dos veces): con `lib/avisos.ts` REAL (la marca en `notif_once` y la fila en la misma sentencia), el
      aviso que no quedó una vez sigue `marked` con su intento, el barrido no lo reintenta antes de su espera, el reintento le llega al cliente y el del negocio
      que falla deja la tarea roja diciendo cuál, la vuelta siguiente no, y el siguiente manda solo lo que faltaba (el cliente, una fila); el que no queda
      nunca: 5 intentos espaciados, roja en 3, `unsent` con una alerta, y después ni otro intento ni otra alerta; la base no deja `unsent` sin contar, ni saltos,
      ni la hora a mano, y `unsent` es final. Guardián tresDSecureEnTodos ampliado (el disparador se mira en la ÚLTIMA migración que lo define); alreves9n4
      99/99 (10 casos nuevos); ayuda del equipo (admin-conciliacion, ES/EN).
      _Revisión de 6efa1e5 (28 nov, Opus):_ si el proceso se corta entre la alerta y `unsent` y el reintento siguiente sí queda, la intención acaba `done` y la
      alerta (`tarjeta:<intención>`, solo esa y solo si sigue abierta: lo que el equipo ya resolvió no se pisa) se cierra sola con `cerrarAlertaSola`
      (`rentas › cerrarTarjeta`). din9t4 124/124 con tres casos más que antes solo sostenía el guardián por texto: dos `pedirTarjeta` a la vez con el aviso
      fallando (un intento contado, no dos), y el corte entre la alerta y `unsent` (sigue `marked` con su alerta; el siguiente que no queda no abre otra ni
      avisa otra vez al equipo y cierra `unsent`; el que sí queda deja `done` y la alerta cerrada sola, una nota). alreves9n4 101/101. El comentario de la
      0236 dice ahora que el `not valid` + `validate` en la misma transacción no ahorra el candado (inofensivo con la tabla casi vacía; a escala, en dos
      migraciones); solo cambió el comentario (en la base local, su sha256 al día sin reaplicarla).
- [x] **→ 9q** · **Las alertas de un aviso que no llegó salen como «una retención atascada» (28 nov, Opus, al cerrar la de arriba):** `aviso:<cobro>` (cobros ›
      alertarAvisoTarde) y ahora `tarjeta:<intención>` (rentas › alertarTarjeta) usan `hold_stuck` porque es la alerta de «algo del dinero que el barrido ya
      no arregla solo» y no hay otra; el rótulo («Retención renovada sin respuesta» en Planes, «una retención atascada» en el aviso al equipo) no dice lo que
      pasó (el detalle sí). Arreglo: un tipo propio (p. ej. `notice_stuck`, «un aviso que no llegó») con su migración del check de `money_alerts`, su rótulo
      ES/EN en Planes y en dinero-alertas, y mover los dos sujetos (las abiertas, por su sujeto); el guardián que nombra las alertas, al día.
      _hecho (28 nov, Opus):_ tipo `notice_stuck` («Un aviso que no llegó» · «A notice that didn’t arrive» en Planes; «Dinero: un aviso que no llegó» ·
      «Money: a notice that did not arrive» en el aviso al equipo). `cobros › alertarAvisoTarde` y `rentas › alertarTarjeta` lo usan; Planes tipa sus rótulos
      con `Record<TipoAlerta>` (un tipo nuevo sin rótulo no compila) y `hold_stuck` dice «Retención atascada» · «Stuck hold» (no solo «renovada»: también es
      la que no se soltó). Migración 0239: el check suma `notice_stuck` (la app anterior sigue escribiendo `hold_stuck` y vale); las ABIERTAS `hold_stuck`
      `aviso:`/`tarjeta:` pasan a `notice_stuck` con sus notas (las resueltas se quedan; la que ya tiene su `notice_stuck` no se mueve: (kind, subject_id)
      intacto; idempotente), con el disparador de solo inserción apagado solo para eso y encendido otra vez; y el disparador `money_alerts_un_aviso`: un
      aviso tiene UNA alerta con cualquiera de los dos tipos (candado de la transacción por sujeto: dos a la vez, una), así una resuelta de antes de 0239
      sigue siendo la suya y la app anterior, mientras se migra o tras una vuelta atrás, no abre otra ni avisa otra vez al equipo por las que se movieron. El
      barrido de la cancelación tarde y el cierre solo (`cerrarAlertasResueltas`) miran los dos tipos para `aviso:`. Ayuda del equipo (admin-conciliacion,
      ES/EN). Guardianes: alertasDelDinero (los tipos de la base = TipoAlerta, el rótulo de cada uno, nada de `alertar("hold_stuck", `aviso:|tarjeta:`)` en
      lib/, el disparador y la migración), tresDSecureEnTodos y liberarMira al día. din9t4 y din9x: el tipo nuevo al abrir (y en el aviso al equipo), al
      mover (la sentencia de la 0239 tal cual, en una transacción que se deshace) y la base con la app anterior y dos a la vez. La base local tiene la 0239
      (anotada como migrar.sh). din9t4 138/138 dos veces, din9x 125, alreves9k 52/52, alreves9n4 109/109, alrevesDineroDiceLoQuePaso 261/261,
      alreves9tdinero 161/161; capturas de Planes › Ingresos en 390 y 1360.
- [x] **→ 9q** · **«Cambia la tarjeta»: el reintento desde el barrido le avisa al negocio aunque él tocó «La recogió» (28 nov, Opus):** `pedirTarjeta` desde el
      barrido siempre manda `biz_renta` («nadie más se lo dijo», 0232). Si quien tocó fue el negocio y solo el aviso al cliente no quedó, el reintento le
      manda además el suyo, cuando ya lo leyó en la respuesta («Ya le pedimos cambiarla»). No es dinero ni sobra nada grave, pero es un aviso de más: anotar
      en la intención si el negocio ya lo sabe (quién tocó) y no mandarlo en el reintento.
      _hecho (29 nov, Opus; corregido tras la revisión de Fable de 21392bd):_ no basta «quién tocó»: si el proceso se corta antes de contestarle, el negocio
      no leyó nada. Cuando un aviso no quedó y quien tocó fue el negocio, que ya lo sabe (migración 0241: `card_ask_biz_told`) se anota en la MISMA sentencia
      que cuenta ese intento (en 21392bd iba en su propia sentencia ANTES del conteo: si el conteo lanzaba o el proceso moría ahí, quedaba «ya lo sabe» sin
      que el negocio leyera nada y el barrido no le avisaba). La base solo lo deja de false a true, mientras espera sus avisos y con el intento contado en
      esa sentencia; una intención nueva nace false. El reintento del barrido lo lee con la intención tomada y no le manda el suyo. Si esa sentencia no
      queda, el proceso se corta antes u otro contó primero ese intento, no queda anotado y el barrido sí le avisa (de más, nunca de menos); la ventana que
      queda es solo entre esa sentencia y la respuesta que recibe el negocio. din9t4: la prueba de 0236 rehecha en dos (el negocio que tocó: el reintento
      solo al cliente, con el del negocio fallando para ver que ni lo intenta; nadie se lo dijo: los dos, y el que falta se reintenta), el toque por «La
      recogió» con el aviso al cliente que no queda, la sentencia del conteo que falla (no queda anotado y el barrido le avisa), el barrido que espera la
      fila mientras el flujo cuenta y anota (pg_stat_activity: lo lee y no le avisa) y la base que no deja anotarlo sin el intento; la app anterior sigue
      pasando a «marked» con la base nueva. Guardián tresDSecureEnTodos (clase (c)), alreves9n4.
- [x] **→ 9q** · **«Cambia la tarjeta» (0236): si cerrar la alerta falla, solo queda en el registro del servidor (28 nov, revisión de Fable de 80b2682):**
      `rentas.ts › pedirTarjeta` cierra la alerta `hold_stuck tarjeta:<id>` al pasar a `done`; si ese cierre falla va a `console.error` y nadie lo reintenta
      (la intención ya quedó `done`): la alerta sigue abierta diciendo «no le llegó» cuando sí llegó. Arreglo: que el barrido `cerrarAlertasResueltas`
      (dinero-alertas.ts) cierre también las `tarjeta:<id>` cuya intención está en `done`. Y menor: `cerrarAlertaSola` mira «resuelta» antes de su candado
      (ventana de milisegundos: una nota `resuelta_sola` detrás de la del equipo, sin borrar nada).
      _hecho (28 nov, Opus):_ `cerrarAlertasResueltas` cierra la `tarjeta:<intención>` (notice_stuck, o una de antes de 0239 reabierta) de una renta cuya
      intención está `done`, nunca la `unsent` (el aviso no salió), con la MISMA nota que pone `cerrarTarjeta` (`dinero-alertas › CERRADA_TARJETA`) y una vez.
      `cerrarAlertaSola` mira `resuelta_sola`, `resuelta` y `resuelta_a_mano` BAJO el candado de la alerta, antes de anotar (para todas las alertas que se
      cierran solas: lo que el equipo resolvió no lleva una «resuelta_sola» detrás). din9t4: cerrar en el acto falla → sigue abierta y lo dice el registro →
      el barrido de las alertas la cierra con esa nota, una vez, y otra pasada no anota más; la `unsent` no se cierra; y el equipo la resuelve mientras
      `cerrarAlertaSola` espera el candado (otra transacción lo tiene, comprobado en pg_stat_activity): no anota detrás. Guardianes tresDSecureEnTodos y
      alertasDelDinero, con su al revés (alreves9n4, alreves9k).
- [x] **→ 9b** · **La fusión de cuentas sin una prueba permanente fila por fila (28 nov, revisión de Fable de d366622):** lo que encontró `early_access` fue
      mover, fila por fila y en una transacción que se deshace, cada una de las 29 tablas que la fusión dice mover; esa prueba no quedó en el repo. `datos9d`
      cubre solo el comentario y la lista, y el guardián `fusionMueveLoQueDice` reconoce una sola forma de rechazo (`if … new.col … old.col … then raise`):
      un disparador futuro que rechace de otra forma (case, variable intermedia, check, regla en la función de otra tabla) pasa en verde y la fusión vuelve
      a fallar entera. Arreglo: dejar esa prueba fila por fila corriendo (de nodo, contra la base de pruebas, una cuenta con una fila en cada tabla del mapa
      que se mueve). Y menor: `datos/fusionar.ts` no comprueba que la llamen dentro de una transacción (fuera de una, la variable local se pierde y la
      fusión fallaría a medias con lo movido ya confirmado); hoy su único llamador cumple: que lo compruebe y lance.
- [x] **→ 9b** · **El dueño y su equipo no reseñan su propio negocio (29 nov):** `guardarResena` rechaza con «No puedes reseñar tu propio negocio.» al dueño o miembro activo del equipo, un disparador before insert en `reviews` (0242) lo respalda en la base, y la ficha esconde «Escribir reseña». _hecho (29 nov, Sonnet):_ guardián `resenaNoDelPropio` con su al revés `alrevesResenaNoDelPropio`, casos nuevos en `rev2g` (dueño y equipo en el servidor y la base, vecino sí) y ayuda ES/EN en `resenas.md` y `panel-resenas.md`.
- [x] **→ 9q** · **«Se termina solo en unos minutos» cuando el cobro de la renta está atascado (29 nov, segunda revisión de Fable de 10bd5c9):** desde la 0241 el cliente no puede cambiar la tarjeta mientras un cobro o una renovación del depósito de su renta sigue `pending` y lee la cadena de siempre «Hay otro cobro de esta renta en camino: se termina solo en unos minutos» (`rentas.ts` ~796/805). Si Stripe no contesta, la intención queda `pending` con su alerta al equipo hasta que alguien decide, y el texto deja de ser cierto. No es un callejón sin salida (alerta al equipo; un «no» del banco libera el cambio; la verificación del banco tiene tope por `expires_at`). Afinar: pasada la gracia, otro texto («lo revisa To'Latino»), como ya hace `VIEJO` en `cobro-fuera.ts`. La misma cadena se usa igual al cancelar.
      _hecho (29 nov, Opus):_ `rentas › caminoOtro` en todo «otro cobro de esta renta en camino» (cambiar la tarjeta, cancelar el cliente y el negocio, «un
      día más», «La recogió»): dentro de `CAMINO_GRACIA_MIN` (10 min) la cadena de siempre; pasada, «Hay otro cobro de esta renta que Stripe todavía no
      contesta. Se sigue intentando solo, sin cobrar dos veces, y si no se resuelve lo revisa To'Latino. Vuelve a intentarlo más tarde.»; y con la alerta
      al equipo (offsession_stuck por la llave, hold_stuck por la renovación) o pasado HORAS_LLAVE, «Hay otro cobro de esta renta sin respuesta de Stripe:
      lo revisa To'Latino. No se cobra dos veces; vuelve a intentarlo cuando se resuelva.» (EN en el código). Mira el cobro y la renovación del depósito.
      Guardián y al revés (alreves9n4); din9t4 (7) con la renovación y con el cobro de la renta, al cambiar la tarjeta y al cancelar.
- [x] **→ 9q** · **La renovación del depósito de una renta no toma el candado de los cobros (29 nov, Opus y Fable, al hacer 10bd5c9):** `renovar-retencion.ts` (~46-70) lee la tarjeta de la renta (`rentas.ts` ~1045) sin el candado `cobro-fuera:renta:<id>` que ahora comparten `anotarCobro` y el cambio de tarjeta: una renovación que arranque en el mismo instante que el cambio puede salir con la tarjeta anterior (una retención sobre una tarjeta que era válida, que se liquida por su propio intento). Y el bloqueo del cambio por una renovación pendiente no tiene caso propio en `din9t4` (lo sostienen el guardián `tresDSecureEnTodos` y `alreves9n4`): sumar el caso y que la renovación tome el mismo candado.
      _hecho (29 nov, Opus):_ `renovar-retencion › anotar` en una transacción: la renta tomada (`for update`), el candado `cobro-fuera:renta:<id>` (el orden
      del cambio de tarjeta y «La devolvió»), la renovación anotada y la tarjeta leída bajo ellos; `renovarRetencion` manda con esa (`f.pm`, nunca `x.pm`)
      y el pago nuevo la anota. din9t4 (7): la renovación pendiente bloquea el cambio de tarjeta (y lo que lee el cliente según el tiempo y la alerta), y
      con dos transacciones en los dos sentidos: el cambio en curso → la renovación espera la renta y sale con la nueva; la renovación anotándose → el
      cambio espera, ve la renovación y no cambia nada. Guardián y al revés (sin candado, sin la renta tomada, con la tarjeta de antes).
      _hecho (29 nov, Opus):_ `pruebas/e2e/fusion9b.cjs`, de nodo, contra la base de pruebas, con el `fusionar.ts` real (`pruebas/lib/ts-servidor.cjs`) y
      todo dentro de una transacción que se deshace (no necesita el servidor; ~1 s). La lista sale de `data_map` (fusion = 'mover'), no de la prueba:
      cada fila del mapa tiene su caso (falta uno o sobra uno → rojo), y cada columna de relación de cada tabla «mover», leída de la base, tiene su
      decisión en `CON_LA_OTRA` (una sin decidir o una que no existe → rojo). Dos cuentas con una fila en cada una de las 29 tablas que se mueven, una
      fila por cada «queda» (seguirse, seguir a un bloqueado, reseñar el negocio propio, la mejor respuesta, votos, «útil», reportes, ocultos,
      recomendaciones) y un choque; fusiona y mira tabla por tabla, `account_merges` (tables y stayed), las cifras de la Comunidad de cada persona contra
      sus filas y `user_stats_cache` contra `user_stats_refresh`; la base rechaza un autoseguimiento, la mejor respuesta propia y lo propio votado al
      cambiar la persona; y `fusionar` fuera de una transacción lanza antes de nada. **76/76, dos veces seguidas** con el código final. En
      `pruebas/reparto.json` (sin rebalancear, junto a las sqldin9b). **Falla** (al revés `alreves9bfusion`, contra la base) si a una fila del mapa le
      falta su caso, si una relación queda sin decidir, si vuelve el autoseguimiento (con la 0240 la fusión falla entera; con la base de antes la fila
      se mueve en silencio y la prueba lo ve), si la reseña del propio negocio pasa, si `fusionar` no mira la transacción, si no recalcula
      `user_stats_cache` o si las cifras no pasan con la fila. Esto cubre también lo que el guardián `fusionMueveLoQueDice` no ve (un rechazo escrito de
      otra forma): la cuenta de prueba tiene una fila en cada tabla y la fusión entera tendría que pasar. **Lo menor:** `fusionar` mira, antes de nada,
      que la misma `pg_current_xact_id()` salga en dos sentencias seguidas; si no, lanza «fusionar: va dentro de una transacción (tx)… No se movió
      nada.» (guardián `fusionSinFilasImposibles`).
- [x] **→ 9b** · **Lo que otras personas tienen con la cuenta fusionada sigue apuntando a ella (29 nov, Opus, al cerrar la fusión de dos cuentas que se
      relacionaban):** la fusión mueve solo las filas «mover» DE la cuenta que se va; lo que otras tablas guardan de ella se queda. (a) Los bloqueos:
      _hecho (29 nov, Opus, tras la revisión de Fable):_ se copian a la cuenta que queda en los dos sentidos (línea «La fusión de dos cuentas que se
      relacionaban»); lo que queda de bloqueos y sanciones va en su línea de seguridad, abajo. (b) Quienes la seguían (`follows` con target_id = la
      fusionada) siguen a una cuenta que ya no entra y no ven a la que queda. (c) Lo que la que se va le dio a la que queda (sus votos, su «útil», un
      seguimiento que se quedó) sigue contando: un voto a lo propio que nadie quita. Decidir: pasar los seguidores y dejar de contar lo que la
      fusionada le dio (un estado, nunca un borrado). Y el límite de la prueba: `fusion9b` exige una decisión para cada columna de las tablas «mover» (de la base, sola),
      pero lo que OTRA tabla le pone encima a una fila (`encima`: votos, «útil», reportes, ocultos) está escrito a mano: una tabla nueva de ese tipo no
      la pone en rojo por sí sola.
      _hecho (29 nov, Opus):_ (b) quienes seguían a la que se va pasan a seguir a la que queda (la misma fila cambia a quién sigue, dentro de la
      ventana de la fusión: follows_comunidad no suma por fila, 0244, y fusionar recalcula las dos al final), salvo la que queda misma, quien ya la
      seguía, quien tiene un bloqueo con ella y otra cuenta fusionada: esos siguen a la fusionada tal cual y account_merges lo anota
      («follows.target_id» en tables y stayed). (c) Los votos de la que se va a publicaciones y comentarios de la que queda quedan con counted = false
      (un estado: com_votos_fusion, 0244; com_votes_antes lo deja SOLO dentro de esa fusión) y los puntos que dieron se revierten con su asiento
      inverso (el rango se recalcula después de guardar); su «útil» a reseñas de la que queda deja de contar (reviews_utiles, que usa también
      marcarUtil). El seguimiento entre las dos cuentas sigue contando: decisión y lo que queda, en la línea nueva de abajo. fusion9b (116/116,
      dos veces) lo prueba fila por fila contra la base; guardián fusionSigueALaPersona; al revés alreves9bfusion.
- [x] **→ 9b** · **Un dueño puede reseñar su propio negocio sin fusionar nada (29 nov, Opus, al cerrar la fusión):** `guardarResena` (lib/resenas.ts) no
      mira si quien escribe es dueño o del equipo activo del negocio (la Comunidad sí lo impide al recomendar: esSuNegocio, «No puedes recomendar tu
      propio negocio»). La fusión ya no le pasa una reseña así a la cuenta del dueño (se queda en la fusionada), pero la app la deja escribir
      directamente. Decidir si se bloquea igual (mensaje ES/EN; y qué pasa con las que ya existen: un estado, nunca un borrado) o queda para «Reportar ·
      conflicto de interés».
      _Cerrada (29 nov) por la 0242 del mismo día (hecho por Sonnet, revisado por Opus): `guardarResena` rechaza al dueño y al equipo activo y el disparador `reviews_no_del_propio` lo respalda al insertar; ver la línea «El dueño y su equipo no reseñan su propio negocio»._
- [ ] **→ 9b** · **La fusión con lo que se queda, sin medir a escala (29 nov, Opus):** `fusion-cuenta` de `scripts/carga` (con la 0237: p50 38 / p95 49
      ms, presupuesto 100) no se volvió a medir con `CON_LA_OTRA` y la 0240: un «and not (…)» con subconsultas en 8 tablas, un conteo más en cada una,
      los disparadores nuevos por fila (com_autor_antes, com_autor_cifras, follows_comunidad al mover) y `user_stats_refresh` de las dos cuentas. Todo
      va por índices (llave primaria de com_votes, review_helpful y com_hidden_for, content_reports_uno_idx, businesses, business_members_biz_idx, y
      el índice de la persona de cada tabla, guardián purgaYFusionConIndice), pero no se midió con la base de 1 M: medirlo y, si pasa, fijar el
      presupuesto con lo medido. **Medido (29 nov, Opus, revisión de Fable)** con su script (`update follows / com_posts` de una cuenta con N filas a
      otra, con tl.fusion, en una transacción deshecha; base local de pruebas): **antes** (contadores por fila) follows 1 000 → 1,07 s · 4 000 → 6,35
      s · 9 000 → 24,6 s; com_posts 1 000 → 0,87 s · 4 000 → 7,85 s · 9 000 → 38,7 s (cuadrático). **Después** (sin sumar por fila dentro de la
      fusión y `com_perfil_recalcular` al final): follows 26 ms · 151 ms · 342 ms; com_posts 182 ms · 593 ms · 1,57 s (lineal: lo que cuesta es
      `com_posts_antes`, que rehace la ubicación y el índice de búsqueda de cada publicación); el recálculo de las dos cuentas, 13 ms con 9 000 de cada
      una. Sigue abierto: `fusion-cuenta` de `scripts/carga` con la base de 1 M (no corrido) y fijar el presupuesto.
      **Medido con la 0264 (30 nov, Opus):** una persona con 4 500 dobles (3 000 seguidores y 3 000 seguidos de D, la mitad también de H; 3 000 votos de D y 1
      500 de H a lo mismo; 1 000 «útil»), con las cifras de las tablas al día: la fusión de antes ~0,6 s, con lo que deja de contar 2,6–3,8 s (detalle en
      «Lo que la fusión todavía no deja de contar»). Dos vecinos sin nada doble no pasan por esos pasos (cada uno lee lo de la fusionada por su índice y
      termina). Sigue sin correr `fusion-cuenta` a escala 1.
- [ ] **→ 9b** · **Seguridad · Lo que queda de bloqueos y sanciones al fusionar (29 nov, Opus, tras la revisión de Fable):** los bloqueos y silencios de
      la cuenta que se va ya pasan a la que queda en los dos sentidos. Queda: (1) **una sanción no pasa**: `fusionar` solo rechazaba una cuenta borrada
      o fusionada; una cuenta silenciada, suspendida o baneada se podía fusionar en una limpia y su contenido seguía publicado desde ella.
      _hecho (29 nov, Opus):_ lo más seguro y reversible: `fusionar` devuelve «La cuenta que se va (o que queda) tiene una sanción activa: resuélvela
      (o espera a que venza) antes de fusionar.» antes de mover nada si CUALQUIERA de las dos tiene una sanción activa, con el criterio que ya usa la
      app: el estado de la cuenta (`cuenta_estado` silenciada, suspendida o baneada y sin vencer, como Usuarios 360° y `efectoSancion`) o una sanción
      viva de la Comunidad que quita algo (`sanctions` sin levantar ni vencer: mute7, nopub, susp14, ban, como apelaciones.ts; la advertencia no
      cuenta). `fusion9b`: silenciada → no fusiona y nada se movió; con una sanción viva de la Comunidad (la que queda) → no fusiona; vencida → fusiona.
      Guardián `fusionSinFilasImposibles` y al revés `alreves9bfusion`; ayuda admin-privacidad (ES/EN); la medida de la carga elige vecinos sin sanción.
      (2) Un bloqueo copiado es una fila nueva: si quien bloqueó a la cuenta vieja la desbloquea después, el de la nueva sigue (tiene que quitarlo
      aparte; desde la nueva lo ve). (3) Un bloqueo entre las dos cuentas no pasa (sería consigo misma): las dos son la misma persona.
- [x] **→ 9b** · **Lo que se queda en la fusionada es contenido público vivo en una cuenta que ya no entra (29 nov, Opus, revisión de Fable de b6cef3f):**
      la reseña del dueño a su propio negocio, la publicación con la mejor respuesta cruzada, lo que la que queda votó o reportó… siguen publicados con
      el nombre de la fusionada: la persona no los puede editar ni borrar, no salen en su «Descargar mis datos» (`exportar.ts` lee solo su id) y la
      purga de la cuenta que queda no los alcanza (`purgar.ts` filtra `status <> 'merged'`). La reseña de conflicto de interés sigue visible y contando en
      la nota del negocio. Hoy: la ayuda lo dice y el equipo los oculta desde Moderación si la persona lo pide. Arreglo real: la exportación y la purga
      de la que queda recorren también `users where merged_into = <la que queda>`; la reseña de conflicto de interés que se queda podría abrir sola un
      reporte «coi» (otro encargo, en paralelo, agrega la 0242: el dueño o su equipo no podrá escribirla).
      _hecho (29 nov, Opus):_ la exportación (datosDeCuenta: «Descargar mis datos», «Exportar sus datos» y «Ver como») recorre también las cuentas
      fusionadas en la persona, en cadena (fusionadas_en, 0244, por el índice nuevo users_fusionadas_idx), con las MISMAS consultas por persona y
      cada una en su carpeta del ZIP (cuenta-fusionada-1/, -2/…), solo con sus partes que traen algo; el LEEME lo explica (ES/EN). La purga
      (purgarCuenta) purga primero cada fusionada sin purgar, por el mismo camino (purgarUna: el mapa, sus fotos fuera antes, su corrida y su marca)
      y en la misma transacción; lo que le quede pendiente cuenta en la corrida de la cuenta (sin todo completo, ninguna lleva la marca y el barrido
      repite). La reseña de conflicto de interés que se queda abre sola un reporte «coi» en Reportes de contenido (la cola y el motivo ya existían),
      a nombre de quien aplica la fusión. Que la persona gestione lo que quedó necesita una pantalla nueva: no se inventó (línea nueva abajo).
      Medido por conjuntos (script de una transacción que se deshace, base local: 300 836 cuentas, 3 000 fusionadas en cadena, 400 000 seguimientos y votos, 200 000 publicaciones y comentarios, 100 000 reseñas, 200 000 «útil», 100 000 sanciones; EXPLAIN ANALYZE de cada consulta nueva): fusionadas_en por users_fusionadas_idx en cada nivel (8 bloques); la purga, por users_pkey sobre esas; el historial por sanctions_target_idx con sus_cuentas; los seguidores por follows_seguidos_idx; los votos por com_votes_persona_idx (y com_posts_autor_idx / com_comments_autor_idx); el «coi» por reviews_una_idx y businesses_pkey; el «útil» por review_helpful_user_id_purga_idx y reviews_usuario_idx; reviews_utiles por review_helpful_pkey; el candado de aplicarSancion por users_pkey. Ninguna recorre una tabla. fusion9b (archivo con la cadena E → D → H, «coi»), datos9d (la purga de la que quedó purga la fusionada, en el navegador
      con el barrido); ayuda admin-privacidad, descargar-mis-datos y borrar-mi-cuenta (ES/EN).
- [ ] **→ 9b** · **La reseña verificada partida por la fusión (29 nov, Opus, revisión de Fable de b6cef3f):** un pedido de la cuenta que se va en el
      negocio de la que queda pasa (la app deja pedir en el propio negocio), pero su reseña se queda (conflicto de interés): `reviews.operation_id`
      apunta a un pedido de la que queda mientras `reviews.user_id` es la fusionada. Arreglarlo no es de pocas líneas: dejar el pedido con su reseña
      arrastra a sus cobros, ayudas y rentas (que apuntan al pedido). Decidir: que una reseña que se queda deje también su pedido (y lo que cuelga de
      él) en la fusionada, o que la reseña pierda su sello de verificada (un estado).
- [x] **→ 9b** · **Fusión de cuentas: lo que dejó la segunda revisión de Fable (29 nov, de b6cef3f..627f631; sube sin esto):** (a) el historial de moderación no sigue a la persona: las advertencias y las sanciones vencidas o levantadas de la cuenta que se va siguen en `sanctions.target_id` de ella; si la escalera de sanciones cuenta reincidencias por cuenta, fusionar la reinicia (mirar cómo cuenta la escalera y decidir si pasan o si la escalera mira también `merged_into`); (b) una sanción a la cuenta que se va que arranca cuando la fusión ya tiene el candado entra en `sanctions` pero el `update users` se salta por `status = 'merged'`: queda una sanción sobre una cuenta fusionada con su contenido ya en la que queda (milisegundos entre dos acciones del equipo); (c) una cuenta en `deleted_pending` (sus 30 días antes de borrarse) se puede fusionar: si la que queda está en sus 30 días, lo fusionado se purga con ella. Decidir si `fusionar` rechaza `deleted_pending` como ya rechaza `deleted` y `merged`. Hecho en la misma revisión: `com_perfil_recalcular` toma el candado del perfil antes de contar (no pierde un «seguir» o una publicación que llega a la vez).
      _hecho (29 nov, Opus):_ (a) la escalera de sanciones no la cuenta el código: la decide una persona viendo el historial (Colas › Reportes de
      usuario y de la Comunidad, Usuarios 360° › Confianza, Apelaciones), que era por cuenta. Ahora esos cuatro historiales leen sus_cuentas (la
      cuenta y sus fusionadas, en cadena; 0244, por sanctions_target_idx) y marcan «de una cuenta fusionada en esta»; ninguna fila de sanctions se
      movió (solo inserción). «Levantar» sigue levantando solo las de esa cuenta. (b) aplicarSancion toma primero el candado de la cuenta (el mismo
      for update que la fusión): sobre una cuenta fusionada lanza «Esa cuenta se fusionó con la de …: sanciona la que quedó (Usuarios 360°). No se
      guardó nada.» (siguiendo la cadena) y las cuatro acciones que la llaman lo devuelven como su texto con la transacción entera deshecha; una
      sanción que llega mientras la fusión tiene el candado espera y la ve fusionada. Usuarios 360° dice ahora «Esta cuenta se fusionó con otra: hazlo
      en la que quedó». (c) fusionar rechaza, en las dos puntas, una cuenta en deleted_pending y también una con su borrado pedido por la persona
      (delete_at: el mismo riesgo), con su mensaje; DECISIÓN TOMADA en REVISION. fusion9b, guardián fusionSigueALaPersona, al revés alreves9bfusion.
- [ ] **→ 9b** · **La persona no gestiona lo que se quedó en su cuenta fusionada (29 nov, Opus, al cerrar la fusión):** lo que se queda en la fusionada
      (la reseña a su propio negocio, la publicación con la mejor respuesta cruzada, lo que la que queda votó…) ya sale en su archivo y se borra con
      su cuenta, pero sigue publicado con el nombre de la fusionada y la persona no lo puede editar, borrar ni ver desde su cuenta. Necesita una
      pantalla nueva en Mi cuenta («Lo de tu otra cuenta»): no existe en el sistema de diseño ni en el prototipo; no se inventó. Hoy el equipo lo
      oculta desde Moderación si la persona lo pide (la ayuda lo dice). Decidir la pantalla.
- [x] **→ 9b** · **Lo que la fusión todavía no deja de contar (29 nov, Opus, al cerrar la fusión):** (1) El seguimiento entre las dos cuentas (la que
      se va seguía a la que queda, o al revés) se queda y sigue sumando un seguidor (o un seguido) a la que queda: borrarlo sería «dejar de
      seguir» (un borrado) y no contarlo desde las cifras rompería los contadores por fila (follows_comunidad) cuando la purga borre esa fila.
      DECISIÓN TOMADA en REVISION (lo más seguro y reversible: se queda y cuenta). Arreglo real: un estado en follows. (2) La misma persona votó dos
      veces lo de un tercero (la que se va y la que queda votaron la misma publicación): los dos votos cuentan (los votos de la que se va no se
      mueven: el mapa dice «no»). (3) En cadena (E se fusionó en D y D en H), los votos de E a lo de H no dejan de contar: com_votos_fusion mira
      solo a la que se va directa (fusion_en_curso es de un par), y su «útil» a reseñas de H sigue en helpful_count hasta que alguien vuelva a marcar
      esa reseña (reviews_utiles ya no lo cuenta; el recálculo de la fusión mira solo las marcas de la que se va directa). (4) Si el voto de la que se va ayudó a abrir la «primera recomendación» (+50) de la
      que queda, esos 50 no se revierten. (5) Lo que la fusionada tenía por su teléfono de antes (códigos de entrada, SMS) no lo alcanza la purga de
      la que queda (fusionar vacía su teléfono); lo saca la retención (7 días los códigos, retener_sms_dias los SMS).
      _hecho (30 nov, Opus):_ (1)–(4) con la migración **0264** (`0264_fusion_una_persona_una_vez.sql`), lo más seguro y reversible: nada se borra, lo que
      contaba a la persona dos veces cambia de estado (DECISIÓN TOMADA en REVISION «Fusionar cuentas: una persona, una vez»; la de «lo que era entre ellas…»
      pasa a hecha con su texto). (1) `follows.ended_at` / `ended_reason = 'fusion'` (check «not valid»): el seguimiento entre cuentas de la persona (en
      cualquier sentido, también con una fusionada de antes) queda terminado y no cuenta. **La misma clase, buscada aparte** («¿dónde más cuenta dos veces a la
      persona?»): un tercero que seguía a dos cuentas suyas la sigue una vez (a la que queda; si no la sigue, a la primera) y lo que dos cuentas suyas seguían
      (una persona o un negocio) lo sigue una vez (desde la que queda): antes el tercero contaba dos seguidos y el negocio dos seguidores. `follows_fin_antes`
      (nace vivo; termina solo si es de la misma persona o doble, mirado en la fila por la llave de follows; nunca vuelve); `follows_comunidad` y
      `com_perfil_recalcular` no cuentan lo terminado, y la purga (que borra las filas de la persona) sigue cuadrando: borrar una terminada no resta. Las 29
      lecturas de follows de la app leen `ended_at is null` (listas y «sigues» de Mi cuenta, perfiles, sugeridos, el muro «Siguiendo», los seguidores de
      un negocio en Novedades, Hoy y Contenido, sus avisos, el cupón para seguidores, la traducción, la copia al juntar negocios, la red de seguidores de
      Moderación y Usuarios 360°); el guardián lo exige en cada consulta nueva. (2) Un voto por persona: `persona_una_vez` deja contando uno de los votos de
      la persona a lo mismo de un tercero (el de la que queda; si no votó, el más viejo) y los otros `counted = false` con sus puntos devueltos en la persona
      del autor; `com_votes_antes` lo deja (otra cuenta de la persona votó lo mismo, por la llave de com_votes) y la regla del mismo dispositivo no mira a la
      persona; `com_votar`: un voto NUEVO de la que queda a lo que su fusionada ya votó cuenta y deja sin contar el de la fusionada (con sus puntos
      devueltos), así la persona lo puede cambiar o quitar (lo que la REVISION de la 0246 dejaba en LAUNCH: «volver a votar después de fusionar»); «útil»:
      `reviews_utiles` cuenta una marca por persona. (3) Lo de la 0254 ya lo cerraba (com_votos_fusion y _vuelta con toda la persona; el «útil» de toda la
      cadena, recalculado al fusionar): comprobado en fusion9b (2b, E5 → D5, G5 → H5); lo nuevo de (1), (2) y (4) mira también la persona entera
      (`sus_cuentas` de la que queda; `persona_de`, plpgsql, por fila). (4) `pts_primera_rec_revisar`: la +50 que abrió un voto que deja de contar por ser de
      la misma persona se devuelve con su asiento inverso (motivo `fusion`; el libro sigue siendo solo inserción) si sin él no junta 3 que cuentan y con él
      sí; la llaman `com_votos_fusion`, `com_votos_fusion_vuelta` (redefinidas enteras, lo de la 0254 igual) y `persona_una_vez`. `lib/puntos.ts ›
      primeraRecomendacion` la vuelve a dar a esa cuenta cuando junta 3 votos que cuentan (encadenada a su reverso; cualquier otra ya dada, no) y lee por
      índices (antes recorría points_entries: Seq Scan). `users_fusionada_una_vez`: `persona_una_vez` corre en el mismo update que cierra la cuenta (también
      con la fusión de la app anterior) y recalcula ahí las cifras de cada cuenta de la persona (`fusionar` ya no lo hace aparte). Relleno de una vez para
      las personas que ya tenían cuentas juntadas. Guardián `fusionSigueALaPersona` (9) y `fusionSinFilasImposibles` / `votoUnico` al día; al revés
      `alreves9bfusion` (casos nuevos de guardián y de la base, uno por regla; los que mutaban follows_comunidad, com_perfil_recalcular, com_votes_antes,
      com_votos_fusion, _vuelta y reviews_utiles apuntan ahora a su última definición, `archivoUltimaFn`), `alreves5b`, `alreves5c`, `alreves9n21`; fusion9b
      (183 comprobaciones) con los cuatro casos y sus cifras antes y después, en cadena, con `votar` real y la primera recomendación que vuelve. Ayuda
      (ES/EN): admin-privacidad, comunidad-vecinos-seguir-bloquear-y-mensajes, comunidad-comentar-votar-y-encuestas, resenas y comunidad-puntos-rangos-y-tabla.
      **Medido** (base local, en una transacción que se deshace, con las cifras de las tablas al día): una persona con D de 3 000 seguidores y 3 000 seguidos
      y H con la mitad de cada uno, 3 000 votos de D y 1 500 de H a lo mismo y 1 000 «útil»: la fusión de antes ~0,6 s; con la 0264, 2,6–3,8 s (los 4 500 dobles
      que deja de contar: ~0,3 s los seguimientos, ~1 s los votos con sus disparadores, ~0,5 s sus puntos). Con «= any» por fila (la primera versión) eran
      16–24 s: el plan podía leer todos los seguimientos o votos de cada cuenta por cada fila; ahora cada «existe» de los disparadores va por la llave entera,
      una búsqueda por cuenta de la persona. «Útil» de una reseña con 5 000 marcas: 5,8 ms (antes 3,8). `com_votar` sin cuentas juntadas: 1,38 ms por voto
      (antes 1,46). Lo que queda, en «Fusión 0264: lo que queda», abajo.
      **Revisión de Fable (30 nov, de c973688; hecho encima, en la misma 0264, que solo estaba en la base del encargo):** (M1) `pts_restaurar_objetivo`
      (redefinida entera): al volver a verse algo oculto o borrado, el asiento de un voto vuelve solo si ese voto sigue ahí, es + y cuenta (la fusión lo pudo
      dejar sin contar mientras no se veía, sin reverso porque ya estaba restado; o quien votó lo quitó), y la +50 solo con 3 votos + que cuentan. (M2) El
      mismo teléfono: si D votó (cuenta) y H votó lo mismo desde ese teléfono (callado por la regla del dispositivo), al juntarlas sigue el de D; cuando H
      quita o cambia el suyo, `com_votar` deja sin contar el de D (sus puntos devueltos) y, al cambiarlo, el de H pide contar: `com_votes_antes` deja que un
      voto callado vuelva a contar SOLO si hoy contaría al votar (no es lo propio, ninguna otra cuenta de su persona cuenta ahí y nadie de otra persona votó
      desde su teléfono). Ayuda y REVISION dicen el caso. (M3) `primeraRecomendacion` busca el reverso «fusion» en toda la persona de quien recomendó
      (`sus_cuentas(cuenta_que_queda(…))`) y vuelve a dar la +50 en la cuenta que tiene la cadena (la recomendación pudo pasar a otra cuenta suya); sin el
      `join users` (el guardián oficialNoEsPersona la exceptúa por su forma: no es una lista). (M4) dejar de seguir (`vecinos.ts › dejarDeSeguir`,
      `novedades.ts › seguirNegocio`) borra solo el seguimiento vivo; el guardián lo exige en cada «delete from follows» de la app. (M5) El relleno de la 0264
      corre dentro de su transacción, con follows y users tomadas hasta el commit: solo vale con la base casi vacía (sandbox; producción vacía hasta 9);
      con una base grande, una migración aparte por tandas (lo dice su cabecera). (M7) El guardián de las lecturas de follows mira cada aparición (no una
      por alias en la plantilla) y las funciones de la base (su última definición): con «ended_at is null» en cada aparición o en una lista cerrada con su
      motivo y su lectura tal cual (hoy `dm_messages_antes`, 0187, y `oferta_precio`, 0178; las definiciones viejas de 0099, 0134 y 0028 ya no corren).
      fusion9b (M1, M2, M3), al revés (un caso por regla: base y guardián), ayuda (puntos, votar, admin-privacidad, ES/EN).
      **Segunda revisión de Fable (30 nov, de 05d8333; hecho encima, en la misma 0264):** (R1) la +50 al volver a verse: la primera versión de M1 dejaba sin
      volver una +50 ganada limpia a la que le faltaba un voto que alguien quitó (la 0102 la devolvía); ahora solo se queda sin volver si lo que le falta para
      3 es un voto que dejó de contar por ser de la misma persona (de la autora, o el doble de alguien con otro voto de su persona en lo mismo): un voto callado
      por otra persona del mismo teléfono no cuenta como tal. (R2) Al cambiar de signo el voto callado, `com_votar` deja sin contar el de su otra cuenta solo
      si el suyo va a poder contar (la misma comprobación que `com_votes_antes`: no es lo propio y nadie de otra persona votó desde su teléfono); si no, el de
      la otra cuenta sigue y la persona no se queda sin voto. (R3) Los puntos, el rango y la Tabla son de cada cuenta: `points_entries_despues` suma en
      `community_profiles` y `monthly_boards` de la cuenta del asiento, `pts_rango(uid)` y `miRango` leen la suya, y nada lee los de sus fusionadas. Así que la
      +50 vuelve en la cuenta de AHORA de quien recomendó, con `pts_primera_rec_otra_vez` (nueva): una cadena nueva en esa cuenta no cabe, porque
      `points_entries_primera_rec` deja UNA sola sin reverso por negocio y ciudad (chocaría con la de la fusionada), así que el asiento se encadena al último
      reverso «fusion» de la persona (que nadie haya encadenado: `points_entries_reverso`); `dada` y ese encadenado impiden darla dos veces. fusion9b (R1, R2,
      y M3 con la +50 de vuelta en H24, encadenada al reverso de D24, y una sola vez), al revés (base y guardián), ayuda y REVISION.
- [ ] **→ 9b** · **Fusión 0264: lo que queda (30 nov, Opus; sube sin esto):** (1) **El «útil» de la fusionada en la reseña de un tercero no se puede quitar**:
      si la que queda no la marcó, cuenta la de la fusionada (una por persona) y la persona no la quita desde su cuenta (su marca entra y sale; la de la
      fusionada sigue). Con los votos sí se puede (un voto nuevo deja sin contar el de la fusionada y después se quita). Decidir: que quitar «útil» quite
      también la de su fusionada (hoy quitar una marca la borra: sería borrar la de la otra cuenta) o un estado en review_helpful (como counted en los
      votos). (2) **Candados**: `persona_una_vez` toma los `pts:<autor>` de terceros (en orden de autor) después de los de la persona (`com_votos_fusion`) y
      los perfiles de los terceros (en orden de cuenta) antes de recalcular los de la persona: dos fusiones a la vez de personas que se votaron o se siguen
      entre sí, o un «seguir» que cruza en ese momento, pueden tomarlos en otro orden; Postgres corta una con 40P01 (nada a medias; esa fusión se reintenta).
      (3) **Durante el despliegue**, la app anterior lee follows sin `ended_at is null` (cuenta los terminados en «sigues», los seguidores de un negocio y
      sus listas en vivo) y su primeraRecomendacion no vuelve a dar la +50 devuelta; su fusión recalcula las cifras antes de cerrar la cuenta (sin efecto:
      el disparador recalcula después). (4) **Funciones de la base que leen follows sin el estado** (los mensajes solo de quien te sigue, 0187; lo que ve
      quien sigue a un negocio en Novedades, 0028/0178): un seguimiento terminado siempre tiene una cuenta fusionada en una punta (que no entra ni escribe),
      así que no cambian nada hoy; si un día una fila terminada tuviera dos cuentas vivas, filtrarlas también. (5) `account_merges` no anota cuántos
      seguimientos, votos y «útil» dejaron de contar (el estado está en cada fila; la auditoría de Cambios sensibles, en `acciones-colas.ts`, de otro
      encargo, tampoco). (6) **Medir en el CI** `alreves9bfusion` (casos nuevos) y regenerar `pruebas/reparto-alreves.json` (no se edita a mano); y la
      medida de la fusión arriba es con las cifras al día: en una base con las cifras de las tablas viejas (p. ej. una transacción que inserta miles de filas
      sin analyze), la consulta de una vez de `persona_una_vez` puede elegir otro plan (medido así: 15–23 s); `fusion-cuenta` de `scripts/carga` a escala 1
      sigue sin correr (línea «La fusión con lo que se queda, sin medir a escala»).
      (7) **De la revisión de Fable (M6), sin cambiar:** (a) los candados de los perfiles de los terceros (y los `pts:` de sus autores) se quedan hasta el
      commit de la fusión: un «seguir» normal que toma los dos perfiles en el orden contrario puede chocar (40P01: Postgres corta uno, nada a medias); (b)
      carrera con el borrado de la fila que se queda (k = 1): si quien sigue deja de seguir a la que queda justo mientras la fusión termina su seguimiento
      doble a la fusionada, se queda sin ninguno de los dos; propuesta: que la fusión se reintente sola ante 40P01 y un `analyze` de follows y com_votes antes
      de una fusión grande (la medida de arriba: con las cifras de las tablas viejas, 15–23 s). (8) **Menor:** una +50 ganada limpia y devuelta: A, B y C
      votan (+50); B y C quitan su voto (la +50 se queda, como siempre); después votan D y H, que son la misma persona, y se juntan: sin el de D quedan A y H
      (2) y con él 3, así que se devuelve aunque se ganó con otros tres. Saberlo pediría los votos de cuando se dio (quitar un voto lo borra).
- [x] **→ 9b** · **Consultas que comparan una llave convertida a texto (sin índice) (29 nov):** `decidirRepUsr`, el borrado de `decidirCambio` y otras
      consultas leían con `<col>::text = $N`: convertir la columna a texto tapa el índice de la llave primaria y Postgres recorre la tabla entera (a 1M
      de filas, cientos de ms por consulta y un candado más largo). _hecho (29 nov, Sonnet):_ 22 comparaciones en 12 archivos pasan a `col = $N::uuid` o
      `col = $N::bigint`, con el texto validado antes por `uuidONulo` / `enteroONulo` (`apps/web/lib/llave-sql.ts`; lo que no es llave es null y no
      encuentra nada, igual que el «no encontrado» de antes): users (`acciones-confianza.ts`, `acciones-colas.ts` ×3 con sessions, `admin-buscar.ts`,
      `admin-usuarios.ts`), media (`acciones-confianza.ts` ×3, `admin-colas.ts` ×3), support_cases, items (`citas-flujo.ts`, `resenas.ts` con `any($2::bigint[])`),
      user_addresses (`fiestas-reservas.ts`), trip_runs.item_id (`viajes.ts`), appointment_alerts.member_id, dm_messages (`mensajes-vecinos.ts`),
      com_posts/com_comments (`moderacion.ts`) y help_requests (`colas.ts`, con `$1::text::bigint` porque ese `$1` también se inserta como texto).
      EXPLAIN (500 000 filas, mismas llaves que users, media y operations; `explain analyze`): `id::text = '…'` → Parallel Seq Scan 47,9 ms (users), 43,3 ms
      (media), 25,9 ms (operations); `id = '…'::uuid` / `::bigint` → Index Scan (users_pkey, media_pkey, operations_pkey) 0,07 / 0,06 / 0,05 ms. Guardián
      `sinTextoEnLlave` (en apps/web, sin comentarios: `<col>::text = $N`, `cast(<col> as text) = $N`, `in (…)`, `= any($N)` y al revés) con su lista de
      EXCEPCIONES con motivo (hoy una: `cobros.ts` `o.id::text = any($4::text[])`, la cambia el encargo de cobros) y al revés `alrevesSinTextoEnLlave`
      (10 casos: 6 formas del defecto, excepción vieja, ayuda sin `uuidONulo` y 2 controles que no deben caer).
- [ ] **→ 9b** · **Lo que queda de las llaves convertidas a texto (29 nov, Sonnet):** (1) `apps/web/lib/cobros.ts:617` (`not (o.id::text = any($4::text[]))`): la cambia
      el encargo de cobros (es la única excepción del guardián `sinTextoEnLlave`; al cambiarla, quitar la excepción: el guardián lo exige). _(1) hecho (29 nov,
      Opus): `not (o.id = any($4::bigint[]))` (los vistos son ids de operations); la lista EXCEPCIONES del guardián queda vacía y alrevesSinTextoEnLlave
      prueba la forma vieja en cobros.ts y una excepción vieja en la lista._ (2) Las
      uniones entre una llave y una columna de texto de referencia (`u.id::text = a.actor_id` en las auditorías de Super Admin; `x.id::text = q.subject_id` y
      `h.id::text = q.subject_id` en las colas; `m.owner_id = e.id::text`, `x.target_id = p.id::text` en fotos y reportes: ~150 sitios) NO entran en el guardián:
      la columna de texto es polimórfica (guarda uuid, bigint o texto según `*_kind`) y no se puede convertir sin perder filas; con cada lado indexado el
      plan de unión usa el índice de la columna de texto, pero `users`/`audit_entries` unidas por `u.id::text = a.actor_id` pueden elegir una unión hash que lee `users`
      entera: medir con `scripts/carga` a 1M de cuentas y, si pesa, cambiar la unión a `u.id = a.actor_id::uuid` solo donde el `actor_kind` garantiza uuid.
      _hecho (29 nov, Sonnet):_ **(2) medido y cambiado: sí pesaba.** Medida en una base propia con 1 M de cuentas (`users`), 1,5 M de auditorías, 200 mil
      publicaciones, 400 mil comentarios, 300 mil fotos, 200 mil casos de cola (3 400 abiertos) y 50 mil disputas (el disco de la máquina de pruebas no dio
      para los 5 M de comentarios del generador de la Comunidad: lo que depende de la tabla grande es lineal y se dice abajo); `EXPLAIN (ANALYZE, BUFFERS)`
      y el código real de `listaCasos` (jiti, como `scripts/carga`), antes y después, mismos datos. **Lo que midió el plan:** `u.id::text = a.actor_id` NO
      puede buscar por la llave primaria de `users`: cuando la unión es de pocas filas elige un recorrido entero de `users` por cada búsqueda (155 ms con
      1 M, en paralelo) y cuando es de muchas, un hash o merge que ordena `users` y `audit_entries` enteras. Por forma:
      (A) auditoría ⟕ users (`Auditoría` del Super Admin, `order by at desc limit 50`): **4 054 ms → 0,9 ms** (merge join que ordenaba 1 M de cuentas y
      1,5 M de auditorías; solo con la función bajaba a 2 817 ms porque `audit_entries` no tenía índice por fecha: 142 ms de recorrido entero SIN la unión);
      la auditoría de un caso o de una cuenta (`target_id = …` + users): 250 ms (hash sobre `users` entera) → 0,26 ms.
      (B) colas (`x.id::text = q.subject_id` en ~25 subconsultas de `lib/admin-colas.ts`, una por tipo de caso, cada una un recorrido entero de su tabla por
      fila de la página; la de `users` y las de `com_posts`/`com_comments` las peores): `listaCasos` con 3 400 abiertos y 50 casos por página, p50 de 5 vueltas:
      todas las colas **8 272 → 171 ms**, repUsr (usuarios) **12 070 → 108 ms**, rep (publicaciones y comentarios) **2 462 → 100 ms**, disputa **1 078 → 62 ms**.
      El resto (100–170 ms) ya no es la llave: es ordenar los 3 400 abiertos por su plazo (`cfg_int` y la subconsulta del ticket por fila). Con una cola
      abierta de cientos, el costo de la llave era el mismo (50 búsquedas por página), no se movía con la cola.
      (C) el nombre de quien hizo cada cosa en la línea de tiempo de un pedido o de una reserva (`pedidos.ts:174`, `reservas.ts:662`; también el cliente ve
      esa línea): 155 ms POR EVENTO (3 100 ms con 20 eventos) → **0,04 ms** cada uno (0,7 ms los 20).
      (D) foto → su dueño (`media m join com_posts p on p.id::text = m.owner_id`; también las de `operations`, `help_requests`, `support_cases`, que son las
      rutas de las fotos privadas y la purga): 55 ms con 200 mil publicaciones (lineal: ~270 ms con 1 M, más con `operations`) → **0,2 ms**.
      (E) la llave que sale de un jsonb (`i.id::text = o.details->>'svcId'`, estimados, ayuda de estafa, inscripciones): 221 ms con 1 M de items (tabla de la
      misma forma, no la real) → **2,1 ms**. (F) Usuarios › «con sanción» (`users u join sanctions x on x.target_id = u.id::text`): 143 → 75 ms con 20 mil
      advertencias vigentes (ahora crece con las sanciones, no con las cuentas).
      **Lo que se hizo, y en qué se aparta de lo pedido:** en vez de `u.id = a.actor_id::uuid` con el filtro de tipo, el texto se convierte con dos
      funciones nuevas (migración **0252**: `uuid_o_nulo(text)` y `entero_o_nulo(text)`, `language sql immutable` sin `strict`: devuelven la llave o NULL, NUNCA
      error; espejo de `uuidONulo` / `enteroONulo` de `lib/llave-sql.ts`) y la unión es `u.id = uuid_o_nulo(a.actor_id)`; Postgres las deja en línea y busca por
      la llave primaria (comprobado en el plan: `Index Cond: (id = CASE WHEN (a.actor_id ~ …) THEN … END)`). Razón: el `actor_kind` no garantiza el formato
      (la base no tiene un check que lo diga, y hay cientos de escritores) y un `::uuid` a pelo falla con «invalid input syntax» en la primera fila de
      otro tipo si Postgres evalúa la conversión antes que el filtro; con la función una fila `system` con texto que no es uuid da NULL (probado). Y el índice
      `audit_entries_at_idx (at desc)` (misma 0252, dentro de la transacción como la 0233 y la 0235: ~1 s con 1,5 M de filas; con la tabla grande de verdad,
      la vía `concurrently` de 9o). 66 usos en 30 archivos: las auditorías de Super Admin (`Auditoria.tsx`, `admin-negocios`, `admin-catalogo`,
      `compa/admin-compa`, `config`, `vivienda-cola`, `acciones-analitica`, `admin-usuarios`, `soporte-equipo`, `sistema/flags`), las colas (`admin-colas`,
      `colas`, `acciones-colas`, `ninos-privado`, `fotos-privadas`, `sistema/vidrio`), la línea de tiempo (`pedidos`, `reservas`), las fotos y su dueño
      (`moderacion`, `apelaciones`, `repartidor-barrido`, `api/entrega/foto`, `api/ayuda/foto`), el jsonb (`estimados`, `ayuda-estafa`, `inscripciones`,
      `resenas`), `rsvp` (favoritos) y `admin-analitica` / `admin-confianza` (sanciones). **No se cambió** lo que RECORRE la llave y busca por el índice de la
      columna de texto (`m.owner_id = e.id::text`, `x.target_id = p.id::text`, `q.ref_id = s.id::text`: unos 95 sitios; 25 publicaciones con su foto, 0,3 ms) ni
      lo que la misma unión ya acota por otra llave (`ruta.ts`, `respuesta-auto.ts`, `resenas.ts`, `noche-publico.ts`: excepciones con su motivo en el guardián).
      **Guardián `llaveSinTexto`** (`guardianes/run.mjs`): ninguna `alias.id::text = otra columna / ->> de un jsonb` en `apps/web` fuera de esas excepciones; las
      dos funciones siguen `immutable`, sin `strict` y con su CASE de validación; `audit_entries_at_idx` existe; y al menos 40 usos (si no, se revirtió).
      Al revés: `alrevesLlaveSinTexto` (16 casos, en `pruebas/reparto-alreves.json`). La forma «al revés» de escribirla (`col = x.id::text` donde x es la tabla
      que se sondea, p. ej. `join users u … x.target_id = u.id::text` del conteo de Usuarios) la mira el guardián solo en cast-primero: esa se ve al medir.
      Verificado sobre lo servido (base propia, :3480): tipos limpios, guardianes completos, textos, `alrevesLlaveSinTexto` 16/16 y `alrevesSinTextoEnLlave` 10/10,
      26 pruebas de punta a punta de lo tocado en verde (1 500 comprobaciones: Colas, Auditoría, Usuarios, Soporte, fotos privadas, favoritos, patrocinio y
      dinero), capturas de Colas, Sistema › Auditoría y Usuarios 360° en teléfono (390) y escritorio (1360); una fila de auditoría `system` con texto que no
      es uuid y un caso de cola con `subject_id` que no es llave: salen NULL, sin error. No corrió la punta a punta entera ni el «al revés» entero.
      Presupuesto: Colas, la línea de tiempo y las fotos privadas no tienen uno escrito (Contenido y Usuarios, 80 ms; Analítica, 300 ms): la línea de tiempo y
      las fotos quedan en el orden de 1 ms; Colas queda sobre 80 ms por el orden por plazo (abajo). Sin `docs/ayuda/` nueva: no cambia lo que hace ninguna
      función, solo cómo la busca la base. Sensible (auditoría, colas, fotos privadas): la revisa un modelo distinto del que lo escribió.
- [x] **→ 9b** · **Llaves de texto (0252): lo que dejó la revisión de Opus (29 nov, de 7fe2ab8; sube sin esto).** Hecho en la misma revisión: (M1)
      `barrerRecordatoriosEvt` (`rsvp.ts`) vuelve a `f.target_id = e.id::text` (parte de las fechas de mañana y busca por `favorites_objetivo_idx`; con
      `entero_o_nulo` leía todos los favoritos de eventos cada minuto); (M2) las dos funciones aceptan exactamente la forma de `id::text` (uuid en
      minúsculas, entero sin signo ni ceros a la izquierda y con tope): solo une lo que la unión vieja unía; (M3) el motivo de no ser `strict`, corregido;
      (M4) el guardián `llaveSinTexto` fija las dos expresiones (al revés: sin tope, con ceros, con mayúsculas, sin anclas). Queda (M5): (a) el guardián
      exige `alias.id`; `pr.media_id::text = q.subject_id` y `pl.item_id::text = …->>'item_id'` (cinco sitios así se arreglaron aquí) pasan sin aviso, y
      quedan `admin-contenido.ts:122` (`h.user_id::text = y.uid`, contra `com_hosts`, pequeña) y `viajes.ts:636` (`s.run_id::text = o.details->>'run'`,
      acotada por `operation_id`); tampoco ve `cast(x.id as text)`, `::varchar`, `= lower(col)` ni la forma texto-primero con la tabla sondeada; (b) las
      excepciones casan por archivo y trozo de texto, no por la condición que acota (una cuarta copia en `noche-publico.ts` sin `e.business_id = …`
      pasaría); (c) en la base, fuera de `apps/web`: `content_reports_user_stats` (0159) hace `p.id::text = new.target_id` sin otra llave y recorre
      `com_posts` entera en CADA reporte que entra (medir y pasarla a `entero_o_nulo` en una migración); `appeals_antes` (0196, acotada por autor o
      por quien subió la foto) y la vista `evt_analitica_dia` (0137), a mirar.
      _hecho (29 nov, Opus):_ migración **0255** y el guardián. Medido con EXPLAIN (ANALYZE, BUFFERS) sobre 300 mil cuentas, 1 M de publicaciones, 1 M
      de comentarios, 200 mil reportes, 20 mil eventos, 2 M de «ver_evento» y 300 mil favoritos de eventos (sembrados con SQL en una base desechable,
      borrada al terminar). (c) `content_reports_user_stats`: cada reporte que entra, 220 ms (publicación) y 189 ms (comentario) → 2–5 ms (dentro del
      disparador no hay trabajadores en paralelo: com_posts o com_comments entera → búsqueda por la llave, 0,05 ms); lo que quedaba era
      `user_stats_refresh` (la corre también CADA operación enviada): 38 ms → 1,2–1,9 ms (el «or» entre tipos de objetivo recorría content_reports; ahora
      cada tipo por su índice y se suman: misma cuenta, comparadas 2 971 personas, 0 distintas); la rama de una persona usa `uuid_o_nulo` (la expresión
      vieja dejaba pasar 36 guiones y el `::uuid` tumbaba el reporte). `appeals_antes`: la rama de la foto de la Comunidad que quitó el equipo, 110 ms (su
      publicación, de Hazleton a medio año) y 255 ms (la más vieja de Wilkes-Barre) → 0,4–1 ms; las demás ramas ya iban acotadas por quien apela (~1 ms) y
      pasan a la llave igual. La vista `evt_analitica_dia` se queda: agrupa la ventana y une por hash, y con `entero_o_nulo` es el doble de lenta (41 días,
      684 mil vistas: 1,6–1,8 s → 3,4–3,7 s; toda la historia: 3,7–4,3 s → 9,0–13,5 s): excepción «ventana» con su condición. (a) `llaveSinTexto` ve
      `alias.algo_id::text`, `cast(… as text)`, `::varchar` y `= lower/upper/trim(col)`, y las 566 funciones y vistas VIVAS de la base (la última
      definición de cada una; `new.`/`old.` a la izquierda no cuentan); arreglados `admin-contenido.ts:122` (`h.user_id = uuid_o_nulo(y.uid)`) y
      `viajes.ts:636` (`s.run_id = entero_o_nulo(o.details->>'run')`). (b) Cada excepción casa con su condición: en la misma consulta, unida con «and»,
      nunca bajo un «or», y sobre la tabla sondeada (tipo «llave») o sobre la ventana de una consulta que agrupa (tipo «ventana»); una copia sin ella
      falla. Y `user_stats_refresh` sin «or» entre tipos, fijado; `apelacionOtraPersona` mira la `appeals_antes` viva (leía la de la 0100, reemplazada
      tres veces). Al revés: alrevesLlaveSinTexto, 35/35 (y alreves5d / alreves6a rompen ahora la 0255).
      _hecho (29 nov, Sonnet):_ lo que quedaba de M5 (a) y (b): (b) ya estaba cerrado en la 0255 (cada excepción casa con su condición); (a) `::varchar(36)`,
      `cast(… as varchar(36))`, `(x.id)::text` y las demás formas están en `llaveSinTexto` (ver la línea de la 0255 de Fable, (2) y (3)). Sigue abierta solo la forma
      texto-primero con la tabla sondeada (`a.actor_id = u.id::text` cuando se busca u), en la línea «Llaves de texto, lo que queda tras la 0257».
- [x] **→ 9b** · **Llaves de texto 0255: lo que dejó la revisión de Fable (29 nov; aprobada, sube sin esto).** Comparada la versión vieja
      contra la nueva en una base con estados fabricados: 19 057 intentos de apelación (0 distintas), 388 personas en sus cifras (0 distintas). Hecho:
      el `-- compatible:` de la 0255 nombra el uuid escrito de otra forma. Queda: (1) un reporte a persona con un uuid canónico que no es de nadie
      tumba el insert por la llave foránea de `user_stats_cache` (ya pasaba con la 0159): mirar si la app valida ese id antes de reportar y, si no,
      validarlo; (2) `llaveSinTexto` no caza `::varchar(36)`, `(p.id)::text`, `= coalesce(…)` / `nullif(…)` / `(x.t)`, `is not distinct from`, `like`
      ni `p.id || ''` (ninguno existe hoy; ampliar la expresión con su caso al revés); (3) la lectura de definiciones de la base toma mal una función
      cuyo cuerpo va entre comillas simples (solo afecta a qué se mira).
      _hecho (29 nov, Opus) (1):_ la app ya lo validaba, y ahora queda fijado. El único sitio que reporta a una persona es `lib/moderacion.ts › reportar`:
      exige la forma exacta del uuid (minúsculas, la de `id::text`; uno en mayúsculas no casaría con sus cifras ni con su nombre en Colas) y, dentro de su
      transacción y antes del insert, busca a la persona (users con su perfil de la Comunidad); si no está, «Eso ya no está.» / «That is gone.». Los demás
      inserts en `content_reports` escriben un tipo literal que no es 'user' o lo reciben validado (novedades y vacantes: «post» o «job»). Sin cambio en la
      app ni en la base. Guardián `reporteAPersonaQueExiste` (al revés `alrevesReportePersona`, 9/9); `com5d` repite la llamada real de «Enviar reporte»
      con un uuid de nadie y con el de una persona real en mayúsculas: el servidor dice el mensaje ES/EN y nada queda (ni reporte, ni caso, ni silencio, ni
      cifras). (2) y (3) siguen en la línea «Llaves de texto, lo que queda tras la 0257» (abajo).
      _hecho (29 nov, Sonnet) (2) y (3):_ `llaveSinTexto` caza ahora `::varchar(36)` / `::character varying(36)`, `cast(x.id as varchar(36))`, `(x.id)::text`,
      `(x.id::text)`, `x.id || ''` y `'' || x.id`; con `is [not] distinct from` y `[i]like` además de `=`; y lo comparado como `coalesce(…)` / `nullif(…)` (con una columna
      dentro; los de solo parámetros y literales no cuentan) o `(col)`. La lectura de las definiciones de la base toma el cuerpo tras el «as» de ESTA función (`$tag$`
      o comillas simples): antes tomaba el primer `$…$` que hallara después, que podía ser el de otra función (hoy ninguna función va entre comillas: 567 vivas antes
      y después, nada nuevo que marcar). Al revés: alrevesLlaveSinTexto, 60/60 (cada forma sembrada y cazada con su renglón, 8 controles que no caen, y 5 de funciones entre
      comillas simples con migración nueva).

- [x] **→ 9b** · **Las pruebas al revés que vigilan `refs/remotes/origin/pruebas` salen rojas en falso si otra sesión sube a mitad (29 nov, visto dos
      veces).** `alrevesDespliegue` y `alreves5d` salieron rojas porque la referencia compartida pasó de ffd5c6c a 42b4ae2 durante su corrida (una
      subida de `subir.mjs` desde la copia principal; los worktrees comparten las referencias de git). Repetidas solas, verdes. Arreglo: que esas
      comprobaciones distingan «la prueba movió la referencia» de «la movió otra sesión» (p. ej. mirar solo las referencias que la prueba podría
      tocar en su propia copia, o un `git` de mentira en el PATH de la suite que falle si alguien intenta empujar) y su caso al revés.
      _hecho (29 nov, Sonnet):_ **Qué comparaba:** la huella del árbol (`pruebas/lib/arbol.cjs`) llevaba `origin/pruebas` y `origin/produccion` en su digest; el corredor la
      comparaba tras cada suite y `alreves-fin.cjs` dentro de cada suite. **Qué protege:** que una suite nunca empuje ni mueva esas ramas (`migracionReversible` y
      `produccionSoloAvanza` las leen). **Cómo se distingue ahora** (la opción más sencilla que no deja pasar un empuje: ni `ls-remote`, que es red y no dice quién
      lo hizo, ni el reflog, que anota igual un push de otra sesión): (1) las dos referencias salen del digest y de las diferencias (siguen en `refs`);
      (2) cada suite corre con dos ganchos de git por `GIT_CONFIG_*` solo en su entorno (`pruebas/lib/guardia-refs/`: `pre-push` aborta cualquier push desde el
      repo real antes de enviar nada, `reference-transaction` aborta cualquier cambio de esas dos referencias: fetch, update-ref, el final de un push) y los
      dos anotan el intento; no actúan en otros repos (los de juguete de las suites) ni en las otras sesiones; (3) tras cada suite `refsCompartidas()` pone en
      rojo cualquier intento y cualquier cambio que no sea un avance (retroceso, lado, borrado, creación) y deja pasar, diciéndolo en la salida, un avance (lo
      que hace una subida). Guardián `alrevesRefsAjenas` (con 24 casos al revés en `alrevesRefsAjenas`) y `refs9z` de verdad en un repo de prueba con remoto
      y dos copias de trabajo: otra sesión que sube a mitad no es roja y la huella no cambia; una suite que empuja (remoto intacto), mueve (atrás o adelante),
      trae o borra la referencia es roja con el gancho abortando; en otro repo la misma operación pasa. `arbol9z` ajustada (la huella ya no nombra esas
      referencias). **Las carpetas `/tmp/tolatino-alparar-*`:** las dejaba el bloque de `alParar` de `alrevesSeguro` al correr en el modo de solo textos
      (`textos.cjs`, y por eso cada pasada de guardianes dejaba 3): la precarga `alreves-sin-guardian.cjs` anula `fs.rmSync` pero deja crear, así que no se
      podían borrar; ahora el bloque no corre en ese modo (no prueba textos), sus carpetas llevan el pid de la suite y la suite cuenta al final que no queda
      ninguna (✓ propio, 28 comprobaciones). Guardián `alrevesSinCarpetasSueltas` (4 casos en `alrevesRefsAjenas`; además exige que toda suite con
      `mkdtempSync` tenga con qué quitarla). **`pruebas/reparto-alreves.json`** regenerado con `scripts/ci/repartir.mjs --alreves` de los registros del CI de los
      dos últimos push verdes a main (46305934227 y 46300246903): `alreves9bfusion` 165 → 225 s (198 y 252 en el CI), 185 suites actualizadas; `refs9z` y
      `alrevesRefsAjenas` entran con 2 y 8 s medidos aquí. Salió también el aviso del punto (5) de la línea de la fusión (volver a medirlo en el CI).
      _hecho (29 nov, Sonnet, tras la revisión):_ un cambio REAL de una referencia compartida (no un intento abortado) corta el carril; en el CI
      (`GITHUB_ACTIONS`) cualquier cambio es roja y no hay «ajenas»; la creación de una referencia que no existía (origin/produccion) cuenta como avance; los
      ganchos se copian fuera del árbol; todo empuje falla, con o sin `--no-verify`, por nombre o por URL (`url.guardia-bloqueado:///.pushInsteadOf` para GitHub
      y para cada remoto + el ayudante `git-remote-guardia-bloqueado` en el PATH de la suite, que lo anota sin `usuario:clave@`); `alrevesRefsAjenas` prohíbe en
      las suites al revés `GIT_CONFIG_COUNT`, `GIT_CONFIG_PARAMETERS`, `core.hooksPath`, `--no-verify`, `env -i` y escribir en `.git/refs`/`packed-refs`; la
      precarga del modo de solo textos borra al salir toda carpeta temporal que cree una suite (alreves9o dejaba `/tmp/alreves9o-*`; el `rmSync` recursivo usa
      `unlinkSync`/`rmdirSync` del módulo, que la precarga anula: se restauran para borrar).
- [ ] **→ 9b** · **Lo que dejó la guardia de las referencias compartidas (29 nov, Sonnet):** (a) una suite que se salte el gancho a propósito
      (`git -c core.hooksPath=… update-ref`) y haga un avance exacto de `origin/pruebas` pasaría por «otra sesión»; ninguna lo hace y `alrevesRefsAjenas`
      vigila que el corredor ponga el entorno, pero no hay quien lo impida a una suite hostil. (b) Mientras otras copias de trabajo no integren el arreglo,
      su `alrevesSeguro` (código viejo) sigue dejando `/tmp/tolatino-alparar-*` en la máquina compartida (se vio con las sesiones vecinas corriendo
      `textos.cjs`): borrar las viejas a mano tras la integración (`find /tmp -maxdepth 1 -name 'tolatino-alparar-*' -mmin +10 -exec rm -rf {} +`). (c) Los
      ganchos necesitan git ≥ 2.31 (`GIT_CONFIG_COUNT`) y ≥ 2.28 (`reference-transaction`): aquí 2.43; comprobar la del runner en la primera corrida del CI
      (si fuera menor, la guardia no actuaría en silencio: `refs9z` lo diría en rojo). (d) `refs9z` y `alrevesRefsAjenas` sin duración medida en el CI: la
      primera corrida de `main` las corrige al regenerar `reparto-alreves.json`.

- [x] **→ 9b** · **Llaves de texto, lo que quedó de la 0255 (29 nov, Opus):** (a) `llaveSinTexto` no ve la forma texto-primero con la tabla sondeada
      (`a.actor_id = u.id::text` cuando Postgres busca u): no se distingue de la buena (la que recorre la llave y busca por el índice del texto) sin saber
      qué lado recorre; se ve al medir. Tampoco mira SQL dinámico (`execute format(…)`) ni los `do $$` de las migraciones (corren una vez). (b) El «or»
      entre tipos de objetivo sobre una columna polimórfica (lo que pesaba en `user_stats_refresh`) solo lo fija el guardián en esa función:
      `datos_purga_pendiente` (0235) tiene la misma forma; visto, NO medido (corre en la purga de una persona). (c) No se sembraron los 5 M de comentarios
      (disco): antes el costo era lineal con la tabla; después no depende de ella.
      _hecho (29 nov, Opus) (b):_ medido, NO pesa. Con 1 M de traducciones y 400 mil fotos (base desechable, EXPLAIN ANALYZE, BUFFERS), las dos consultas con
      «or» de `datos_purga_pendiente` ya van por índice desde la 0235 («= any (array(…))»: un BitmapOr, una búsqueda por tipo): traducciones 0,25 ms (124
      páginas), fotos 1,7 ms (1 170 páginas: las 1 087 de la persona); con el plan genérico, igual (0,2 ms). La función entera, 9 ms en caliente. Lo que pesaba
      en `user_stats_refresh` era «in (select …)» dentro del «or» (subplan con hash: no entra en el índice), que `purgaYFusionConIndice` ya prohíbe en esta
      función. Sin cambio, así que no hubo versión nueva que comparar fila por fila. (a) y (c) siguen en la línea «Llaves de texto, lo que queda tras la 0257».
- [x] **→ 9b** · **Llaves de texto, lo que quedó fuera del punto (2) (29 nov, Sonnet):** (a) Colas queda en 100–170 ms con 3 400 abiertos (presupuesto de
      Super Admin: 80): ordenar los abiertos por plazo evalúa `cfg_int` por fila y la subconsulta del ticket; un plazo ya calculado por caso (o el orden
      con el índice) lo baja; medir con `scripts/carga` cuando haya un generador de colas. (b) `notifications` no tiene índice por `(ref_kind, ref_id)` salvo
      el de campañas: `evt-cambios.ts:416` (`not exists … n.ref_kind = 'evt_cambio' and n.ref_id = x.id::text`) recorre la tabla más grande de la base en
      cada vuelta del barrido; visto, NO medido (no es el cast: es el índice que falta). (c) No se generaron los 5 M de comentarios ni 1 M de publicaciones
      (disco): (D) y (B) con `com_comments` son lineales con la tabla; `scripts/carga/comunidad-1m.mjs` no crea auditorías ni colas: los generadores nuevos
      de esta medida no quedaron en el repo (eran SQL de una vez); si se quiere repetir en el CI, un `colas-1m.mjs`. (d) El índice `audit_entries_at_idx`
      va a la lista de 9o «Índices sobre tablas grandes en producción» (vía `concurrently` con la tabla llena).
      _hecho (29 nov, Opus) (a), (b) y (d):_ (a) medido con el código real (`listaCasos` de HEAD y del árbol, cargados con `cargarApp` contra una base
      desechable con 3 419 casos abiertos, 400 de Soporte; mediana de 6): la lista (cuentas + total + página) 95–100 → 40–46 ms; con «Vencidos» 151–158 → 40
      ms; página 3, 108–122 → 39 ms; solo «ticket», 51–76 → 24 ms; el contador de la barra (`casosAbiertos`, en CADA página del Super Admin) 42 → 6 ms;
      «Tomar siguiente» 44 → 5 ms. Mismo orden, mismo estado de cada caso y mismas cifras (las 4 vistas comparadas caso por caso; total 3 419 y vencidos 2 453
      antes y después). La causa era cfg_int (plpgsql con un bloque de excepción: una subtransacción por llamada) en cada caso y en cada sitio del plazo: solo
      las cuentas, 37 ms; la subconsulta del ticket pesaba 1,2 ms (408 búsquedas por la llave). `slaCase` pone cada valor de Configuración dentro de
      «(select …)» (una vez por consulta; también lo aprovechan Confianza, «Tomar siguiente», la Analítica y el reporte diario) y la lista, sus cuentas y el
      contador miden «ticket» con `uneTicket` (lateral por la llave primaria, solo en una fila de esa cola, una vez por fila). Guardián
      `plazoUnaVezPorConsulta` (al revés `alrevesPlazoUnaVez`, 14/14). (b) migración **0257**: `notifications_ref_idx (ref_kind, ref_id) where ref_kind is
      not null`. Con 2 M de avisos: el barrido de los cambios de fecha, 102–107 ms (43 mil páginas: todos los avisos, en paralelo) → 0,5 ms (140 páginas);
      cada «¿ya se mandó?» (yaAvisados, boletos, liquidación, certificado, despliegues, salud), 92–100 ms → 0,03–0,07 ms; 29 MB, 2,8 s en construirse. Un
      «where ref_kind <> 'campaign'» medía 24 MB, pero con el tipo como parámetro (yaAvisados) el plan genérico no lo usa. Guardián
      `avisoPorReferenciaConIndice` (apps/web y las funciones vivas de la base; al revés `alrevesAvisoPorReferencia`, 14/14). (d) `audit_entries_at_idx`
      (0252) y `notifications_ref_idx` (0257) quedan en 9o «Índices sobre tablas grandes en producción». Corrieron aquí `adm9n3`, `sop7b`, `adm5i`,
      `evt6e`, `evt6f`, `datos9d` y `com5d` (en verde; com5d con el caso nuevo de la revisión de Fable, las demás sin tocar). (c) sigue en la línea de abajo.
- [ ] **→ 9b** · **0257: lo que dejó la revisión de Fable (29 nov; aprobada, sube sin esto).** Comparadas las colas vieja y nueva en 72
      combinaciones (48 712 filas, idénticas byte a byte) y los planes de todas las lecturas por referencia con plan genérico (todas por
      `notifications_ref_idx`). Queda: (1) `avisoPorReferenciaConIndice` exime una consulta con `user_id =` en cualquier sitio de la consulta (si
      `notifications` va sin alias, el de otra tabla la exime) y no ve `ref_kind in (…)`; (2) `plazoUnaVezPorConsulta` (3) no caza un `cfgSql('k')`
      guardado en una constante e interpolado en el `order by`; (3) un ticket sin caso tiene plazo NULL y sale primero en su nivel (heredado).
      _hecho (29 nov, Sonnet) (1) y (2):_ `avisoPorReferenciaConIndice`: la excepción «acotada por la persona» vale solo con la columna `user_id` de `notifications` (con su
      alias, `alias.user_id =`; sin alias, solo si la consulta lee una sola tabla: el `from` de `extract(… from …)` y el `is distinct from` no cuentan como otra), y ve
      `ref_kind in (…)` / `ref_id in (…)` como `=`. `plazoUnaVezPorConsulta` (3) caza una constante con `cfgSql(…)` (o con el texto «cfg_int(…)») interpolada en el
      `order by`; la que guarda «(select …)» no cuenta. Hoy no apareció nada nuevo en el repo (los cuatro `user_id =` sin alias eran de `notifications` en consulta de una tabla;
      las constantes con `cfgSql` no van en ningún orden). Al revés: alrevesAvisoPorReferencia 24/24 y alrevesPlazoUnaVez 21/21. Queda (3) (el ticket sin caso).
      _hecho (29 nov, Sonnet), segunda ronda (30 nov, tras la revisión de otro modelo):_ (1) `sinTextoEnLlave` con el mismo tipo (`varchar(n)`, `character varying(n)`,
      `char(n)`) y operador (`is [not] distinct from`, `[i]like`) que `llaveSinTexto`; (2) `plazoUnaVezPorConsulta` registra también la constante escrita como
      plantilla con `${cfgSql(` / `cfg_int(` y hace real la exención del «(select …)»; (3) sus nombres van por archivo, más los importados del que los define;
      (4) `llaveSinTexto`: concatenación con prefijo o sufijo (`'evt:' || x.id`, `x.id::text || ''`; la forma texto-primero buena no cae); (5) `avisoPorReferenciaConIndice`
      mira la consulta a su NIVEL (un CTE, un `not exists (select 1 from notifications …)` o un `extract(… from (…))` no son otra fuente), `notifications.user_id =`
      exime siempre, `notifications.ref_kind` calificada se ve como filtro y el mensaje ofrece el alias; (6) caso al revés sin alias, con dos tablas y sin subconsulta;
      (7) guardián nuevo `funcionConCuerpoEnDolares` (toda función y procedimiento de las migraciones lleva su cuerpo entre `$…$`; al revés `alrevesFuncionCuerpoDolares`,
      en `reparto-alreves.json`), y una definición ilegible (`begin atomic`, `return`) ya no deja «viva» a la anterior; (8) `coalesce(nullif($1,''),'x')` no cuenta como
      columna y el mensaje de `like` / `is distinct from` dice «pasa a `=` con el parámetro convertido»; (9) el barrido de nombres salta los archivos sin `cfgSql`/`cfg_int`.
      Hoy no cayó código real del repo. Al revés: LlaveSinTexto 70, AvisoPorReferencia 33, PlazoUnaVez 30, SinTextoEnLlave 22, FuncionCuerpoDolares 7.

- [ ] **→ 9b** · **Llaves de texto, lo que queda tras la 0257 (29 nov, Opus):** (1) de la revisión de Fable de la 0255: `llaveSinTexto` no caza
      `::varchar(36)`, `(p.id)::text`, `= coalesce(…)` / `nullif(…)` / `(x.t)`, `is not distinct from`, `like` ni `p.id || ''` (ninguno existe hoy), y la
      lectura de definiciones de la base toma mal una función cuyo cuerpo va entre comillas simples; (2) de la 0255: la forma texto-primero con la tabla
      sondeada (se ve al medir), el SQL dinámico (`execute format(…)`) y los `do $$` (tampoco los mira `avisoPorReferenciaConIndice`), y los 5 M de
      comentarios sin sembrar; (3) los generadores de esta medida no quedaron en el repo (SQL de una vez, como los de antes): un `colas-1m.mjs` si se quiere en
      el CI; (4) Colas: la página sigue en 15–30 ms porque une negocios, personas, recomendaciones y cambios sensibles de TODOS los casos abiertos antes de
      ordenar (pedir primero los 50 ids de la página y unir solo esos la bajaría); no se midió con 1 M de personas (con 388, la unión con users de los
      cambios sensibles va por hash); (5) con este cambio, las 9 vistas de dispositivos y la punta a punta entera solo corren en el CI.
      _hecho (29 nov, Sonnet) (1):_ las formas de `llaveSinTexto` y la lectura de funciones entre comillas simples, ver la línea de la 0255 de Fable. Quedan (2), (3) y (5) (el (4), abajo).
      _hecho (30 nov, Sonnet) el punto (4):_ `listaCasos` pide primero los 50 ids de la página (solo `queue_items` + `uneTicket`, el mismo `where`, el mismo orden con
      `q.id` de desempate, `limit/offset`) y une negocios, personas, recomendaciones, categorías y cambios sensibles solo a esos 50, en su orden (`with ordinality`).
      Con 61 019 abiertos (sembrados en una base desechable): la consulta de la página 1 292 ms → 163 ms; `listaCasos` entera (cuentas + total + página) todas las colas
      1 157 → 343 ms, última página 2 002 → 458 ms, «Vencidos» 1 101 → 410 ms, cola `rec` 345 → 195 ms, `ticket` 387 → 225 ms, `cambio` 253 → 159 ms, «Míos» 158 → 151 ms.
      Salida idéntica: `scripts/carga/colas-comparar.mjs --ref <commit anterior>` (una transacción «repeatable read read only», todas las páginas de 50 y de 7, 3 equipos × 26 colas
      × 8 filtros; la base se siembra con `scripts/carga/colas-semilla.mjs`, escala 0.1) dio 11 448 combinaciones idénticas, 204 232 filas, ningún id repetido. Afuera, `queue_items`
      se une por su llave (índice `queue_items_pkey`, 50 vueltas de 4 µs; explain analyze con 61 019 abiertos: la parte de dentro, 193 ms de los 163–199 ms, es un recorrido de
      `queue_items` + top-N). Queda abierto: las dos cuentas (`cuentas` y `hay`, ~90 ms cada una con 61 000 abiertos) siguen recorriendo todos los casos abiertos (la unión del plazo
      de «ticket» y la edad / plazo por fila); y lo medido es con 30 388 personas, no con 1 M. La forma «ids primero» la vigila el guardián `colasIdsPrimero` (al revés:
      `alrevesColasIdsPrimero`): la parte que corta no une otras tablas, lleva dentro el filtro de colas y de ciudades, el orden con `q.id` y el `limit`, y la de fuera une solo por `q.id` y ordena por `pg.orden`.
- [x] **→ 9b** · **Fusión 0244: lo que dejó la tercera revisión de Fable (29 nov, de 922ff2d; sube sin esto):** (M1) el reporte «coi» que abre sola la reseña del dueño a su negocio que se quedó en la fusionada va a nombre de quien aprobó la fusión: no da puntos ni avisa, pero cuenta en su cupo personal de 10 reportes al día (`reportar-contenido.ts:14`, `moderacion.ts:52`) y sale como suyo en su archivo y en la cola («reportó: …»): una marca de origen (`by_system`) que esos conteos excluyan. (M2) la purga borra del almacén las fotos de cada fusionada ANTES de la transacción (`purgar.ts` ~153-158), como ya hacía con la cuenta principal: si la persona restaura su cuenta entre la comprobación previa y el candado, pierde también las fotos de sus fusionadas sin purga: repetir «sigue vencida» justo antes de `fotosFuera` o borrar del almacén después del commit con lista guardada. (M3) se neutraliza lo que D le dio a lo de H (votos `counted = false`, «útil»), no lo que H le dio a lo de D que se quedó en la fusionada: el mismo tratamiento en sentido inverso. (M4) lo guardado por el teléfono de la fusionada (`otp_codes`) no entra en su purga (la fusión vacía su teléfono; no se puede purgar por un número que pudo quedar libre): depende de la retención propia (7 días); decirlo en la ayuda o purgar por el teléfono anotado en la fusión. (M5, ventana del despliegue) la app anterior que purga una cuenta durante el despliegue no purga sus fusionadas y la nueva ya no la vuelve a leer: un barrido de «purgadas con fusionadas sin purgar» lo cerraría (dicho en el `-- compatible:` de la 0244). Y la transacción de la purga ahora es (1 + fusionadas) cuentas: no se midió con una fusionada grande. M5 y la medida siguen en la línea de abajo.
      _hecho (29 nov, Opus):_ migración **0246**. (M1) `content_reports.by_system` (boolean, falso por omisión): el «coi» de la fusión lo lleva en
      verdadero (reporter_user_id sigue siendo quien la aplicó: no puede quedar vacía y deja rastro); los tres cupos que cuentan reportes de una persona
      (`reportar-contenido.ts`, `moderacion.ts › limiteDia`, `resenas.ts › reportarResena`) dicen «and not by_system»; no sale en su archivo
      (`exportar.ts › NO_ES_SUYA`, en la consulta de `datosDeCuenta`); la cola (reseña reportada) no manda su nombre ni la nota interna y dice «To'Latino
      (automático)» / «To'Latino (automatic)» con el motivo en ES/EN. Guardián `reporteDelSistema`. (M2) la purga ya no toca el almacén antes de su
      transacción: `purgarUna` lee las fotos (`fotosDe`) bajo el candado y antes de vaciar sus filas, las anota con su corrida (`media_deletions`, nueva:
      url, ancho, variantes, copia de la revisión, intentos, error, próximo intento, `done_at`; nada se borra) y salen del almacén DESPUÉS del commit
      (`sacarAnotadas`, cada una por su cuenta); la que falla queda con su error y el barrido de la purga la reintenta (5 min por intento, hasta 1 h) y sale
      fallido mientras alguna espere; Usuarios 360° › Privacidad dice «N fotos esperan salir del almacén». Para la cuenta y sus fusionadas. Guardián
      `fotosDespuesDelCommit`. (M3) en sentido inverso, dentro de la misma fusión: `com_votes_antes` deja que el voto de H a lo de D que se quedó deje de
      contar (`fusion_en_curso(autora, quien votó)`), `com_votos_fusion_vuelta` lo hace con los puntos que le dio a D revertidos (`pts_revertir`: solo el
      último asiento positivo, una sola vez); `reviews_utiles` ya no cuenta las marcas de la misma persona (`cuenta_que_queda` de la autora y sus
      fusionadas) y la fusión recalcula también las reseñas de D que H marcó. En `fusionSigueALaPersona`. (M4) la fusión no anota el teléfono de D en
      ningún sitio (guardarlo en `account_merges`, solo de inserción, lo dejaría para siempre, y el número pudo pasar a otra persona): lo cubre la
      retención, y queda fijado: `retener_codigos_dias` no pasa de 30, el borrado da exactamente 30 días antes de purgar (ningún otro plazo) y no se
      fusiona una cuenta con su borrado pedido; así, cuando la purga llega, todo código de antes de la fusión ya salió. Dicho en `admin-privacidad.md` y
      `borrar-mi-cuenta.md` (ES/EN). Guardián `telefonoDeLaFusionada`. Al revés de los cuatro en `alreves9bfusion` (y `restaurar()` vuelve a correr la
      0246); `fusion9b` lo prueba contra la base (el «coi» del sistema, el archivo y el cupo con `reportarContenido` real; lo de H a lo de D con sus
      puntos una sola vez y el «útil» con otra fusionada; la purga real con una restauración a mitad que no pierde fotos, la foto que falla anotada y su
      reintento) y `datos9d`, la cola y Privacidad en el navegador (1360 y 390).
- [x] **→ 9b** · **Fusión 0246: lo que queda de la tercera revisión de Fable (29 nov, Opus; sube sin esto):** (M5, ventana del despliegue) la app
      anterior que purga una cuenta durante el despliegue no purga sus fusionadas y la nueva ya no la vuelve a leer: un barrido de «purgadas con
      fusionadas sin purgar» lo cerraría. La transacción de la purga es (1 + fusionadas) cuentas: no se midió con una fusionada grande. **En cadena**
      (E se fusionó en D y después D en H): la fusión D → H neutraliza lo que D y H se dieron, no lo que E le dio a lo de H ni lo que H le dio a lo de E
      (votos); el «útil» sí queda bien en cuanto alguien vuelve a marcar esa reseña (`reviews_utiles` ya cuenta sin toda la persona), pero la fusión solo
      recalcula las reseñas entre D y H. **Después de la fusión**, la cuenta que queda puede quitar y volver a poner su voto a lo de la fusionada que se
      quedó (cuenta otra vez, porque `com_votes_antes` solo rechaza «lo propio» con la misma cuenta) y reportar una reseña de la fusionada; marcarla
      «útil» ya no cuenta. Quien aplicó la fusión ve esa reseña como «reportada» en la página del negocio (el reporte del sistema ocupa su lugar en el
      índice único) y no puede reportarla aparte. Entre el commit de la purga y su borrado (segundos; más si el almacén no contesta) las fotos siguen en el
      almacén con su llave de uuid, sin ninguna página que las nombre.
      _hecho (29 nov, Opus):_ migración **0254**. (M5) La base señala las fusionadas que quedaron sin purgar: `users.root_purged_at` (nula) la pone SOLO
      el disparador `users_purgada_fusionadas` (after update of purged_at, when de nula a fecha y la cuenta no es fusionada: la raíz), en la misma
      transacción que la marca, a sus fusionadas en cadena sin purgar; con la app nueva no hay ninguna (purga primero las fusionadas). Índice parcial
      `users_fusionada_sin_purgar_idx (root_purged_at, id) where root_purged_at is not null and purged_at is null`; la migración señala una vez las que
      ya estaban así (por `users_fusionadas_idx`). El barrido de la purga (`purgarVencidas`, en el barrido central) corre `purgarFusionadasSueltas`
      después de la tanda de la marca: las lee por ese índice (el «where» y el orden, palabra por palabra), una por una con `porTandas` (5 por vuelta, sin
      repetir lo visto; una incompleta espera una hora, como la purga) y purga las de su raíz con `purgarFusionadasDe`: candado `purga:<raíz>` (el de
      `purgarCuenta`), la raíz `for update` (purgada y sin fusionar; si no, nada), sus fusionadas sin purga completa `for update` por id, cada una por
      `purgarUna` (el mapa, sus fotos anotadas, su corrida y su marca); las fotos salen después del commit. Orden de candados: el mismo de `purgarCuenta`.
      **Medido** (1) la 0254, dos veces en una transacción deshecha sobre una copia de la base local con 1 000 438 cuentas (10 000 fusionadas, 1 000 raíces
      purgadas sin purgar la fusionada): add column 2,6 ms, índice 175 / 126 ms, relleno 224 / 181 ms, la transacción ~0,4 / ~0,3 s; la lectura del barrido
      0,13 / 0,17 ms (Index Only Scan users_fusionada_sin_purgar_idx); el disparador en una tanda de 1 000 marcas sin fusionadas 66–78 → 92–107 ms, con una
      fusionada cada una 223–268 ms. (2) La transacción de la purga con una fusionada grande (`purgarCuenta` real, base local, datos sembrados: 100 000
      avisos, 20 000 búsquedas, 3 000 votos, 2 000 publicaciones y 200 sesiones en la fusionada, 125 202 filas): 4,6 / 6,0 / 7,6 / 12,7 s en cuatro corridas;
      con la fusionada vacía, 0,20–0,24 s; LAS MISMAS filas en una cuenta sin fusionar, 9,4 / 9,8 s: la transacción cuesta lo que pesa la persona entera,
      no por ser fusionada (dicho en la línea nueva de abajo). Y de paso, la misma clase en `porTandas`: `purgarVencidas`, `reportes.ts` y `campanas.ts`
      guardaban en lo visto «cuenta <id>» (sin `clave`) y lo pasaban a `$N::uuid[]` / `::bigint[]`: con la primera tanda llena y un elemento que lanzó, la
      segunda tanda fallaba al leer y la vuelta entera salía con ese error; ahora llevan `{ clave: (x) => x.id }` y el guardián `barridoUnoPorUno` (D) lo
      exige en toda llamada que pasa lo visto como llaves. **En cadena** (E en D, G en H y después D en H): `com_votos_fusion` y `com_votos_fusion_vuelta`
      (misma firma) dejan de contar los votos de cualquier cuenta de las dos personas a lo de cada lado (lo que pasó a H en esta fusión incluido: el voto
      de G a la publicación de D) y revierten sus puntos una vez en la cuenta de la persona que los recibió (`pts_revertir` en cada cuenta: solo el último
      asiento positivo); `com_votes_antes` deja que un voto deje de contar entre cuentas de la misma persona o de las dos que se fusionan
      (`cuenta_que_queda` de cada una y `fusion_en_curso`; nunca vuelve a contar). `fusionar` recalcula el «útil» de las reseñas de toda la persona
      (`sus_cuentas`, ya cerrada la cuenta; por `reviews_usuario_idx` y la llave de `review_helpful`). **Después de la fusión**: al votar, «lo propio no se
      vota» mira a toda la persona (la base: `cuenta_que_queda(autor) = cuenta_que_queda(quien vota)`; la app, `votar()`, con su mensaje ES/EN antes de
      `com_votar`: «Eso es de tu otra cuenta, la que To'Latino juntó con esta: lo votan los demás.»; quitar o cambiar el voto que ya tenía sí, y no vuelve
      a contar); `reportarResena` y `reportar` (Comunidad: publicación, comentario o persona) rechazan lo de su otra cuenta con su mensaje ES/EN. **Reporte
      del sistema**: el «coi» va a nombre de la cuenta fusionada (la autora; ya no entra, nadie necesita su lugar), no de quien aplicó la fusión: ya no
      ocupa su lugar en `content_reports_uno_idx` y puede reportar la reseña aparte (quién la aplicó sigue en `account_merges`). Guardianes
      `fusionSigueALaPersona` (la base, el barrido, la app y la prueba), `reporteDelSistema`, `fotosDespuesDelCommit`, `purgaYFusionConIndice` y
      `barridoUnoPorUno`; al revés en `alreves9bfusion` (y `restaurar()` vuelve a correr la 0254, en MIGR de base-rota). `fusion9b` (2b: la cadena con
      votos cruzados y su puntaje una vez, el «útil» de la cadena, el voto quitado y vuelto a poner que la base rechaza, la purga que dejó la app anterior y
      que el barrido termina —purgarVencidas real—, la de antes de la marca, y que con la app nueva no queda ninguna señalada; 4b nueva: votar, reportar
      una reseña y una publicación de su fusionada con las funciones reales de la app, y quien aplicó la fusión reportando aparte). Ayuda:
      admin-privacidad, resenas, comunidad-comentar-votar-y-encuestas y comunidad-reportar-y-apelar (ES/EN).
- [x] **→ 9b** · **Fusión 0254: lo que dejó la revisión de Fable (29 nov, de 9440fc1; sube sin esto).** Hecho en la misma revisión: (M1)
      `purgarFusionadasSueltas` lanza si `purgarFusionadasDe` no purgó ninguna (la señalada ya no queda para siempre ocupando el cupo sin que nada lo
      diga; la tarea sale fallida y dice cuál) y salta la que ya purgó su misma raíz en la vuelta (en cadena); (M2) `com_votos_fusion*` toman los
      candados `pts:<cuenta>` en orden de id, como `pts_revertir_objetivo` (sin el interbloqueo teórico con moderación); (f) `huerf9b` toma
      `media_orphan_passes` en su transacción y lee la pasada que devolvió su vuelta (el 42/56 que no se reprodujo: una pasada confirmada por el
      barrido del servidor entre `otraPasada()` y la vuelta 1 la tapaba; si vuelve a pasar, la prueba vuelca las pasadas). Queda (M3, ya existía antes
      de la 0254): un tercero X vota la publicación de D, la fusión la pasa a H y X quita su voto: `puntos.ts:43` revierte en H (`t.autor`), no
      encuentra el asiento (está en D) y D conserva los puntos. Arreglo: revertir en la cuenta que recibió el asiento (buscarlo por su referencia en
      toda la persona), como ya hace `pts_revertir` con la persona en la fusión.
      _hecho (29 nov, Opus, 0256):_ M3: `lib/puntos.ts › revertir` llama a `pts_revertir_persona(uid, rk, rid, porque)` (0256): `pts_revertir` en cada
      cuenta de la persona del autor de ahora (`sus_cuentas(cuenta_que_queda(uid))`, en cadena), en orden de id (los candados `pts:<cuenta>` como
      `pts_revertir_objetivo` y `com_votos_fusion`); cada cadena revierte solo su último asiento positivo, así que la referencia se revierte una vez.
      Cubre quitar o cambiar el voto (`puntosDelVoto`) y cambiar la mejor respuesta (`puntosMejorRespuesta`, la misma clase: el comentario que pasó a
      otra cuenta). Guardián `fusionSigueALaPersona` (y nadie de la app llama a `pts_revertir` de una sola cuenta); fusion9b 4b con `votar` y
      `meSirvio` reales: X vota lo de E (fusionada en D) y lo de D y marca la respuesta de D; E → D → H; X quita sus votos y cambia de respuesta: se
      revierte en E y en D (H sin asientos); X vuelve a votar (recibe H) y lo quita: se revierte en H y lo de D no se toca otra vez. Al revés en
      `alreves9bfusion`.
- [ ] **→ 9b** · **Fusión 0254: lo que queda (29 nov, Opus; sube sin esto):** (1) **La misma persona en otros sitios** (la clase de «lo propio» con la
      cuenta fusionada; hoy solo votar y reportar miran a toda la persona): la cuenta que queda puede seguir a su fusionada (`follows_antes` compara la
      misma cuenta), marcar como «me sirvió» un comentario que se quedó en su fusionada (`com_posts_mejor`) y marcar «útil» una reseña de su fusionada (no
      cuenta: `reviews_utiles`, pero la app lo deja). Y `CON_LA_OTRA` decide «queda» solo con la cuenta que queda (`$2`), no con sus fusionadas de antes:
      en cadena, la publicación de D que G (fusionada en H) reportó u ocultó pasa a H (su voto ya no cuenta: 0254), y queda «reportada» por la misma
      persona. Decidir si se cierran con `cuenta_que_queda` (mensajes ES/EN) o se dejan así. _(1) hecho (29 nov, Opus, 0256; abajo «Fusión 0256: lo que
      queda»)_: cerrado en todos los sitios con `cuenta_que_queda` (DECISIÓN TOMADA en REVISION). (2) Los «coi» de antes de la 0254 (solo el sandbox) siguen a
      nombre de quien aplicó la fusión: esa persona sigue viendo esa reseña «reportada» y no la puede reportar aparte (no se migraron: tocaría
      content_reports a mano). (3) La transacción de la purga es UNA para toda la persona (la cuenta y sus fusionadas): con 125 202 filas, 5–13 s
      (medido arriba), lo mismo que si estuvieran en una sola cuenta; la purga de una persona muy grande puede pasar de lo que aguanta una vuelta del
      barrido. Medirlo con `scripts/carga` (no hay generador de una persona con fusionadas) y decidir un presupuesto o partirla por cuenta (cada
      fusionada en su transacción, la marca de la raíz al final). (4) Durante el despliegue, la app anterior deja votar lo de la otra cuenta hasta la
      base, que lo rechaza con un error genérico (no su mensaje): solo en esa ventana. (5) `alreves9bfusion` pasó de 165 s a ~303 s aquí (215 casos;
      los nuevos de la base corren fusion9b hasta la 2b o la 4b): volver a medirlo en el CI y regenerar `pruebas/reparto-alreves.json` (no se edita a mano).
- [ ] **→ 9b** · **Fusión 0256: lo que queda (29 nov, Opus; sube sin esto):** hecho en la 0256 (la DECISIÓN TOMADA de REVISION): la persona entera al
      seguir (`follows_antes` y `lib/vecinos.ts › seguir`), al bloquear y silenciar (solo la app: `user_blocks` no tiene disparador y su `check (user_id <>
      target_user_id)` no puede mirar la persona), en la mejor respuesta (`com_posts_mejor` y `meSirvio`), en «útil» (solo la app: `review_helpful` no tiene
      disparador; `reviews_utiles` ya no cuenta esa marca), en el autor nuevo de la fusión (`com_autor_antes`) y en `CON_LA_OTRA` (la que queda y sus
      fusionadas de antes, la que se va y las suyas; medido: la fusión de 6 883 filas, de 2,73–2,76 s a 2,88–3,11 s
      con la máquina cargada, ~+0,2 s). Queda: (1) **Los sitios del equipo de la misma clase**, revisados y no cerrados: «nadie decide su
      propia apelación» (`appeals_antes`), «nadie ajusta sus propios puntos / sus propias monedas / su propio rango» (0102, 0103) y «No puedes sancionar tu
      propia cuenta» (`acciones-usuarios.ts`, `acciones-confianza.ts`) comparan la misma cuenta. Una cuenta del equipo no se fusiona (fusionar lo rechaza):
      solo alcanza a quien entró al equipo DESPUÉS de que le juntaran una cuenta. Sancionar a su fusionada ya falla (`aplicarSancion`); los puntos, las
      monedas y el rango de una fusionada no llegan a la cuenta que queda (no se mueven); la apelación de una fusionada (de algo oculto antes de juntarlas)
      sí la podría decidir. Decidir si se cierran con `cuenta_que_queda` (base y app). _(1) hecho (30 nov, Opus, 0258; abajo «Fusión 0258: lo que queda»):_
      cerrados con `cuenta_que_queda` en la base y la app (DECISIÓN TOMADA en REVISION). (2) **Lo que ya estaba (revisión de la 0256)**: la 0256 no limpia las
      filas que dejaron las fusiones de antes: la cuenta que queda siguiendo a su fusionada (H siguiendo a G; 0244: «salvo la que queda misma»), la mejor
      respuesta de G en una pregunta de H marcada antes de juntarlas, y el bloqueo que una fusión anterior copió entre dos cuentas que después se juntaron
      (G bloqueó a D, G se fusionó en H y el bloqueo pasó a H → D; después D en H). Siguen ahí (nada se borra; la base solo rechaza lo nuevo). Hoy solo hay
      datos de prueba: decidir si se dejan, se cambian de estado o se limpian antes de producción. (3) **Durante el despliegue**, la fusión de la app anterior entre dos personas que ya tenían
      cuentas juntadas y se relacionaban (G votó, reportó o respondió mejor algo de D, o D seguía a G) falla entera y limpia (`follows_antes` /
      `com_autor_antes`) hasta la app nueva; su «Me sirvió» a la respuesta de su otra cuenta sale como un error sin texto. (4) **Medir** en el CI la
      duración de `alreves9bfusion` con sus casos nuevos y regenerar `pruebas/reparto-alreves.json` (no se edita a mano): aquí, 412–455 s con 247 casos y la
      máquina cargada (antes ~303 s con 215). (5) **com5b en rojo por el índice hinchado, no por el código** (en la base del encargo): «las raíces del hilo
      salen de com_comments_hilo_idx sin ordenar aparte» falló después de medir la fusión (unas 40 000 publicaciones y comentarios insertados y deshechos
      en transacciones): com_comments_hilo_idx quedó en 3,5 MB de entradas muertas y el plan eligió com_comments_hilo_new_idx con un Sort; ni VACUUM
      ANALYZE lo arregló, REINDEX sí (16 kB) y com5b salió 67 ✓. fusion9b (y alreves9bfusion, que la corre ~100 veces) también inserta y deshace
      comentarios raíz: en una base compartida que corre mucho alreves9bfusion, com5b puede caer igual. Que la comprobación del plan no dependa del
      hinchado (p. ej. REINDEX antes, o mirar el plan con su propia publicación recién sembrada en una base limpia) o que fusion9b siembre menos
      comentarios raíz visibles. (6) **Interbloqueo posible en «Me sirvió» (revisión de la 0256; ya pasaba antes):** `puntos.ts › puntosMejorRespuesta`
      revierte en la persona del autor de la respuesta anterior y después suma en el autor nuevo, sin orden entre las dos personas: dos cambios cruzados en
      publicaciones distintas (A → B en una y B → A en otra, a la vez) pueden tomar `pts:<A>` y `pts:<B>` en orden contrario; Postgres corta uno con error
      de interbloqueo (no queda nada a medias, pero esa persona ve un error). Arreglo posible: tomar los candados de las dos personas en orden de id antes
      de revertir y sumar. _(6) hecho (30 nov, Opus, 0258): `pts_candados_personas` en orden de id antes de revertir y sumar; probado con dos conexiones
      (equipo9b, sección 3; con el `puntos.ts` de antes cae con 40P01)._ _Hecho en la misma revisión:_ la copia de los bloqueos y silencios de la fusión (`fusionar.ts`) ya no pasa a la que queda los
      que había con el resto de la persona (la otra punta que termina en la que se va o en la que queda: D silenció a E o bloqueó a G, o G bloqueó a D);
      antes la que queda terminaba bloqueando a su propia fusionada sin pasar por `suOtraCuenta`. Guardián `fusionSigueALaPersona`, fusion9b (2b) y su al
      revés en `alreves9bfusion`.
- [ ] **→ 9b** · **Fusión 0258: lo que queda (30 nov, Opus; sube sin esto):** hecho en la 0258 (la DECISIÓN TOMADA de REVISION): nadie del equipo actúa
      sobre su propia persona (su cuenta, sus fusionadas en cadena y la cuenta en que terminó; `lib/su-persona.ts › esSuPersona` y `cuenta_que_queda` en la
      base): Usuarios 360° entero (`hacer()`: toda acción, con su pantalla sin permisos y el aviso arriba), pedir una fusión hacia su cuenta, los ajustes de
      puntos, monedas y rango y la Tabla (`acciones-gam.ts`; base: `pts_ajustar`, `mon_ajustar`, `pts_piso`, `tabla_excluir`), las apelaciones
      (`decidirApelacion` y `appeals_antes`: de su persona y de lo que ocultó o sancionó su persona), los reportes de usuario (`decidirRepUsr`: también
      «Sin acción»), toda sanción de la Comunidad (`aplicarSancion`) y el mensaje al dueño de su negocio. _Revisión de Fable (30 nov), hecho encima:_ Colas ›
      Cambios sensibles (`decidirCambio`: borrar o fusionar su cuenta, fusionar otra hacia la suya, transferir un negocio suyo o hacia ella; ni aplicar ni
      rechazar) y reclamos (`decidirReclamo`: el suyo o el de un negocio suyo), con su pantalla; pedir esa transferencia (`pedirTransferencia`); la sanción de
      repartidor (`repartidor-admin.ts › sancionar` y `levantarSancion`, con su 360°); devolver dinero de un pedido o un caso suyo (`devolverTx`,
      `resolverYDevolver`); `decidirRep` pasa su `E2` a `aplicarSancion`; `tabla_excluir` dice «no está en la tabla» con las filas que el update devolvió (con FOUND
      no saltaba nunca); y el guardián pide la forma exacta `if (await esSuPersona(…)) return …` antes de escribir, la clase entera (`<algo> === s.id`, `yo.id`,
      `staffId`) con una lista corta de excepciones con motivo, que toda acción de Usuarios 360° pase por `hacer()`, `esSuPersona` sin atajos y `as suya`
      con `cuenta_que_queda` en SQL. Guardián `equipoNoActuaSobreSuPersona` (al revés `alrevesEquipoPersona`), prueba `equipo9b`. Y los candados de «Me
      sirvió» en orden (punto (6) de arriba). _Tercera revisión de Fable (30 nov), hecho encima:_ Colas › Ayuda (`decidirSop` con o sin devolución y
      `reponerSop`: la ayuda que pidió su persona o un pedido suyo; `decidirEstafa` y `pausaEstafa`) y «Devolver otra vez» unos boletos
      (`dinero-alertas.ts › devolverOtraVez`, sin excepción: quien pagó y el dueño del pedido), con su pantalla: Colas › Ayuda, Transacciones y Soporte no
      ofrecen resolver ni devolver lo suyo y lo dicen con el candado. El guardián cubre la clase «dinero que sale por el equipo» (todo `por: "admin"`
      pregunta antes por su persona o va en una lista con motivo, por sitio; el «por» siempre escrito, y desde el Super Admin, «admin»), la lista de
      comparaciones permitidas va por sitio (archivo + función + expresión) y `driver_sanctions` tiene un solo camino (`repartidor-admin.ts › sancionar` y
      `levantarSancion`), cada forma con su caso en `alrevesEquipoPersona`. _Cuarta revisión de Fable (30 nov), hecho encima:_ Colas › Disputas
      (`decidirDisputa`: la disputa de un cobro suyo, quien pagó o el dueño del pedido; ni «Responder» ni «Aceptar», que le devolvía el dinero a costa del
      negocio), Colas › Daños de rentas (`decidirRenta` y otra vez `rentas.ts › resolverDano` antes del update: «No descontar» le liberaba su propio depósito)
      y «Elegir cuál vale» (`revision-pasarela.ts › decidirRevision`: de quién es el dinero de la intención, `dinero-alertas.ts › personasDeIntenciones`),
      con su pantalla (Colas con el candado; las alertas del dinero sin «Elegir cuál vale» ni «Devolver otra vez» sobre lo suyo). El guardián suma las
      funciones que deciden dinero de una persona sin `por: "admin"` (`aceptarDisputa`, `responderDisputa`, `resolverDano`, `decidirRevision`,
      `mon_asentar`; en la base, toda función que llama a `mon_asentar` con alguien del equipo) y las escrituras directas que `devolucionEnDosPasos` no
      cazaba (una devolución 'pending' escrita fuera de `anotarDevolucionPago` y poner `payments.refunded_cents` a mano; comprobado con una pasada: «refunded_cents
      + …», una devolución que nace 'done' y `pasarela.devolver` sí las caza él). _Revisión final de Fable (30 nov), hecho encima:_ nadie del equipo se
      nombra promotor (`promotores.ts › nombrarPromotor`: el código le daría las recompensas), y el guardián suma a su lista `liquidarDeposito` y el
      código de promotor (`insert into promo_codes … promoter_user_id`). Esa lista (DECIDEN) es de funciones, no la clase deducida: cada función nueva
      que decida dinero de una persona se suma a mano, con su motivo. La pantalla de Crecimiento › Promotores no se cambió: el teléfono se escribe a mano
      y el servidor responde con su mensaje. Queda: (1) **Moderar lo suyo** (otra clase, para el fundador: «Decide tú» en REVISION;
      sin regla antes ni ahora): un caso de Colas sobre CONTENIDO de su persona (su publicación o comentario reportado, `decidirRepCom` «Ocultar» / «Se
      queda»; su foto, `decidirFotoCom` y `decidirMedios`; su reseña reportada, `decidirRep`; su mensaje reportado, `chatOcultarMensaje` / `decidirChat`;
      Contenido › ocultar, fijar, cerrar comentarios o mover de ciudad lo suyo, `acciones-comunidad.ts` y `acciones-contenido.ts`) lo puede decidir ella
      (si pide sanción, `aplicarSancion` la rechaza y no se guarda nada). Decidir si «nadie modera lo suyo» y, si sí, cerrarlo igual (unos 12 sitios, con
      su pantalla). En la misma decisión, atender su propio caso de Soporte sin dinero (responder, resolver, reabrir, ligar, unir: `soporte-equipo.ts`;
      «Resolver y devolver» ya está cerrado). (2) **Sistema › Equipo** (fuera de esta clase, visto al revisarla): `agregarMiembro` con el teléfono propio cambia el rol de quien lo
      usa (on conflict do update); solo lo puede `sys:editar` (que ya cambia los permisos de cada rol), pero un Admin podría bajarse o un Ciudad con
      `sys:editar` subirse. `restablecerDosPasos` y `quitarMiembro` comparan la misma cuenta: una cuenta del equipo no se fusiona y una fusionada no
      entra, así que no se alcanza con otra cuenta. (3) **Lo de su NEGOCIO** (la clase «lo de su negocio», no la de su persona; sin cerrar; encargo
      propio, «Decide tú» en REVISION): las sanciones de un negocio suyo (`decidirVivienda` «Advertir»; `decidirEstafa` «Sanción» cuando la ayuda la pidió
      otra persona); en Colas › Cambios sensibles, los de un negocio suyo que no son transferirlo (`decidirCambio` con `mergeBiz`: juntarlo con otro;
      `changeCategory`: cambiarle la categoría); y el **dinero hacia su negocio**: `planCortesia`, `planExtender`, `patrocinioTerminar` y
      `patrocinioEventoTerminar` con «devolver», `liqSoltar`, `pagosPausar(false)`, `destacadoFijar`, «Responder» la disputa de un cobro de su negocio
      (`decidirDisputa`: la de un cobro suyo ya está cerrada) y «Elegir cuál vale» de una intención de un negocio (un cobro de Pro, la liquidación de un
      evento, su reversión o lo de un patrocinio: `personasDeIntenciones` no les da cuenta). Ninguno mira a la persona del dueño. _(1), (2) y (3) hechos (30 nov, Opus, 0260; las DECISIONES TOMADAS de REVISION; abajo «Fusión 0260: lo que queda»): nadie del equipo modera lo suyo ni actúa sobre su negocio (dueña o miembro activo con panel, con toda la persona), ni se toma o se asigna lo suyo, ni se cambia el rol con su teléfono._ (4) **Durante el despliegue**, la app anterior contra la
      0258: decidir la apelación de su otra cuenta sale como «Tú ocultaste o sancionaste esto…», un ajuste como «No se pudo ajustar.», el rango como «No
      se pudo cambiar el rango.» y la Tabla como «No se pudo cambiar.» (nada se guarda); y sin `pts_candados_personas`, el choque de «Me sirvió» sigue
      posible en esa ventana. (5) `lib/tabla.ts › excluir` dice «No se pudo cambiar.» si la base rechaza por su persona (solo con una fusión en medio:
      `gamExcluir` lo dice antes con su mensaje). (6) **Medir** en el CI `equipo9b` y `alrevesEquipoPersona`: entraron a
      `pruebas/reparto.json` y `pruebas/reparto-alreves.json` con lo medido en el corredor local (tras la revisión final de Fable: 15 s y 259 s,
      117 casos; alrevesEquipoPersona pasa a ser la suite más larga del carril «al revés»: si estorba, agrupar los casos que solo leen el código) y se corrigen con su primera corrida del CI (scripts/ci/repartir.mjs; no se editan a mano). (7) Con el `puntos.ts` de antes,
      la segunda transacción ya esperaba una FILA de la primera («transactionid») antes de sumar: los puntos de dos personas en la misma ciudad y mes tocan filas
      compartidas (el histograma de la Tabla, `monthly_board_hist`: una fila por ciudad, mes, pestaña y valor); hoy lo ordenan los candados de persona, pero cualquier camino nuevo que toque los puntos de dos personas tiene que
      tomar `pts_candados_personas` primero. (8) **Los candados de «Me sirvió» con una fusión en medio** (revisión de Fable, M4): `pts_candados_personas` calcula
      las cuentas de las dos personas en su sentencia y `pts_revertir_persona` las vuelve a calcular después; si una fusión confirma entre las dos, la
      cuenta que se sumó a la persona toma su `pts:` fuera de orden. Haría falta además un tercero cruzado a la vez; Postgres lo cortaría con 40P01 (nada a
      medias, un error para esa persona). Arreglo posible: que `pts_revertir_persona` reciba la lista ya bloqueada, o tomar `pts_candados_personas` también
      en la fusión. (9) **«Devolver otra vez» unos boletos** (`dinero-alertas.ts › devolverOtraVez`) no miraba la persona de quien la pide. _Hecho (30 nov,
      Opus, tercera revisión de Fable): se cierra igual, sin excepción: mira la persona de quien pagó y la del dueño del pedido antes de anotar nada
      (equipo9b, el guardián y su al revés)._
- [ ] **→ 9b** · **Fusión 0260: lo que queda (30 nov, Opus; sube sin esto):** hecho en la 0260 (las DECISIONES TOMADAS de REVISION «Moderar lo tuyo» y
      «Tu negocio»): `lib/su-persona.ts › esSuNegocio` (la base: `es_su_negocio` = `sus_negocios`, la dueña o un miembro con panel, activo, invitado
      o que pidió entrar, con `cuenta_que_queda`; `caso_partes` / `caso_es_de`, cerrados con lo que no conocen; `featured_reglas` no deja destacar ni
      retirar su negocio), con la forma exacta antes de escribir en Negocio 360° entero (`hacer()`), Planes (`hacer()`), pagos, El Compa (su negocio,
      pausar, levantar la pausa, la conversación, los números), cupones, Hoy, Transacciones, Soporte (devolver), eventos (decidir, ocultar,
      organizador, cancelar, congelar, cupo, venta, su caso en Colas), liquidaciones, destacados, patrocinios, «Elegir cuál vale», «Devolver otra vez»,
      «Resuelta» / «Resolver a mano» (el negocio de la alerta y el del dinero), la apelación de su negocio, la portada de una categoría, incidencias de
      entrega y Colas (`abrir()`: toda decisión; la ayuda; «Tomar», el lote, «Asignar a…», «Tomar siguiente»; «Soltar» lo suyo asignado sin repartir);
      moderar lo suyo con `esSuPersona` del autor (Colas: reseñas, medios, video, recomendación, chat; Comunidad: reportes y fotos; Contenido: ocultar,
      fijar, comentarios, mover, el lote; Negocio 360°: su reseña o su comentario en otro negocio); Sistema › Equipo (`agregarMiembro` con su teléfono;
      `cambiarPermiso` de su propio rol, salvo el Admin). Guardián `equipoNoActuaSobreSuNegocio` (toda acción exportada del Super Admin clasificada, por
      sitio, sin escribir antes de su sitio) con su al revés `alrevesEquipoNegocio` (una fila de SITIOS, un caso, leídas del guardián) y la e2e
      `equipo9b2`. Queda: (1) **Pantallas que todavía ofrecen el botón** (el servidor responde con su mensaje y no guarda nada): la ficha del evento y
      Colas de eventos fuera del caso (ocultar, cancelar, congelar, cupo, venta), Eventos › Liquidaciones (retener/soltar), Crecimiento › Destacados
      (buscar y fijar su negocio) y Patrocinios (terminar), Gamificación › Cupones, Repartidores › incidencias, El Compa › Negocios y Canales (pausar,
      levantar, conectar o retirar el número de su negocio) y Catálogo (la portada con la foto de su negocio). Mismo patrón que Transacciones: un «suyo»
      por fila y el candado una vez arriba. _hecho (30 nov, Opus): la ficha del evento (y Eventos › Organizadores), Liquidaciones, Crecimiento ›
      Destacados (la vitrina, la lista de fijados, los eventos fijados y lo que se busca) y Patrocinios (negocios y eventos), Gamificación › Cupones,
      Repartidores › Incidencias (y el 360° del repartidor), El Compa (la pausa de su negocio en POR NEGOCIO y su número en Canales) y Catálogo (la foto
      recién subida: `catFotoSuya`, de solo lectura, con la misma consulta de `catPortada`/`catMosaico`) leen lo suyo con la MISMA regla (`esSuNegocio` en
      la ficha; en las listas `susNegocios`, una consulta por página a `sus_negocios`, y «suyo» por fila en memoria), no ofrecen la acción y lo dicen con
      su candado ES/EN (la pieza de la 0260: nota con candado; el texto de su acción en la ficha y en Catálogo). Colas de eventos ya iba sin acciones
      con el «suyo» de Colas. Guardián: PANTALLAS de `equipoNoActuaSobreSuNegocio` (21 filas, 67 formas) y `susNegocios` sin atajos; al revés: cada
      forma de PANTALLAS leída del guardián, más casos de la vida real; `equipo9b2` mira cada pantalla a 390 y 1360 (capturas eq9b2-evento, -organizadores,
      -liquidaciones, -destacados, -patrocinios, -cupones, -incidencias, -compa-pausa, -compa-numero, -catalogo) con el control de Karla. Lo que se
      escribe a mano (El Compa: «Pausar en un negocio», «Conectar un número» con su negocio) lo sigue rechazando el servidor con su mensaje: la pantalla
      no sabe el negocio antes de que se escriba. Medido aquí con el corredor: `equipo9b2` 89 comprobaciones en 28 s (antes 62 en 14 s) y
      `alrevesEquipoNegocio` 264 casos en 112 s (antes 176 en 74 s); `pruebas/reparto*.json` no se tocó: se corrige con su primera corrida del CI._
      (2) **Soporte sin dinero** sobre su persona o su negocio (responder, resolver, reabrir, ligar, unir, ocultar
      un mensaje: `soporte-equipo.ts`; «Resolver y devolver» ya está cerrado): queda abierto (en SIN_NEGOCIO con su motivo); decidir si se cierra igual.
      _hecho (30 nov, Opus): se cierra igual (la DECISIÓN TOMADA de REVISION «Soporte de lo tuyo»). `soporte-equipo.ts › abrirAjeno` (su persona: quien lo
      abrió o la clienta de la operación ligada, con `esSuPersona`; un negocio suyo: el del panel, el de la operación o el de la ayuda ligada, con
      `esSuNegocio`; las partes, leídas de la base en un solo lugar, `PARTES_SOP`/`CUENTAS_SOP`/`NEGOCIOS_SOP`) antes de tomar, responder, la nota,
      resolver, pasar a Finanzas, unir (los dos casos), reabrir, ligar y ocultar un mensaje; `ligar` mira también lo que se liga (su clienta y su
      negocio); «Tomar el siguiente caso» salta lo suyo; `soltar` (nuevo, `sopSoltar`) deja sin asignar lo que tiene a su nombre, y nada más. La
      pantalla: la ficha sin ninguna acción, con su candado ES/EN y «Soltar» si lo tenía; la lista con el candado y «TUYO» por fila (`sus_cuentas` y
      `susNegocios` una vez por página) y el aviso arriba. Guardián: las acciones de Soporte salen de SIN_NEGOCIO (quedan solo las macros) a CAMINOS;
      SITIOS (abrirAjeno, ligar); las partes en un solo lugar, abrirAjeno antes de escribir en cada acción y abrir() a secas solo en abrirAjeno,
      «Resolver y devolver» y soltar; «Tomar el siguiente caso»; soltar; 3 filas de PANTALLAS. Al revés: sus filas de SITIOS y PANTALLAS (leídas del
      guardián), la regla de ligar después de escribir y 16 casos más. `equipo9b2`: el servidor (cada acción, ligar, «Tomar el siguiente caso»,
      «Soltar», en inglés) y la pantalla a 390 y 1360 con el control de Karla (capturas eq9b2-soporte-negocio, -soporte-soltar, -soporte-lista).
      Queda: «Tomar el siguiente caso» de Soporte filtra en la consulta con `sus_cuentas` y `sus_negocios` (la misma regla, leída una vez) en vez de
      preguntar caso por caso. Medido aquí con el corredor (los dos carriles a la vez): `equipo9b2` 117 comprobaciones en 46 s (antes 89 en 28 s) y
      `alrevesEquipoNegocio` 334 casos en 190 s (antes 264 en 112 s); `pruebas/reparto*.json` no se tocó: se corrige con su primera corrida del CI._
      _Revisión de Fable de 326c626 (2 dic, Opus): (S1) «Resolver y devolver» pregunta además con las partes enteras (`...k.cuentas`, `...k.negocios`),
      después de sus dos reglas del dinero (que conservan sus textos): ya no devuelve en un caso cuya ayuda ligada es de un negocio suyo ni en uno cuya
      operación es de su persona. (S2) La 0265 rehace `caso_partes` entera con la rama `support_case` de las mismas partes que `PARTES_SOP` (quien lo abrió,
      la clienta de la operación ligada; el negocio del panel, el de la operación y el de la ayuda): el ticket de un caso sobre un pedido de su negocio sale
      suyo en Colas («Tomar», «Tomar siguiente», «Asignar a…» y quién se ofrece). (S3) «Sugerir respuesta con El Compa» (`copilotoSugerir`) no pide un
      borrador de lo suyo: las partes del caso de Soporte (`partesSop`) o las de la ayuda de Colas (`caso_partes`), antes de pedirlo; de SIN_NEGOCIO a
      CAMINOS y SITIOS. Guardián, al revés (la regla quitada de cada sitio nuevo, caso_partes sin esas partes, el copiloto sin ellas) y `equipo9b2` (KA, KC,
      el ticket en la base y en Colas, el copiloto con un doble y el control de Karla)._
      _Revisión de Fable de b2b309d (2 dic, Opus): (T1) la ficha de Colas no ofrece «Sugerir respuesta con El Compa» en lo suyo (`copiloto` con `suyoP`,
      `suyoN` y `desconocido`, ya leídos; la pantalla ya lo escondía); (T2) el guardián exige que en «Resolver y devolver» las dos reglas del dinero vayan
      antes de las del caso entero. Al revés y `equipo9b2` (servidor, pantalla 390/1360 con el copiloto encendido y el control de Karla)._
      (3) **Dos `esSuNegocio`**: el de `lib/comunidad.ts` (un vecino no se recomienda: dueña o cualquier miembro activo, la misma cuenta) y el del
      equipo (`lib/su-persona.ts`: con panel, toda la persona). Decidir si la Comunidad usa la misma regla (y el mismo nombre no confunde: el guardián
      salta su declaración). (4) **`mensajeAlDueno`**: su regla de la persona del dueño queda en el código por si acaso, pero ya no se alcanza (Negocio
      360° la cierra antes con el negocio). (5) **«Tomar siguiente»** salta lo suyo entre los 25 casos más viejos contra su plazo («top» materializado:
      `caso_partes` corre a lo sumo 25 veces; medido con EXPLAIN ANALYZE en la base local con 398 casos abiertos: 15 candidatos, `caso_es_de` 15 veces, 25,6 ms; sin «materialized» el plan de hoy lo corría una sola vez, 1,9 ms, pero el tope de 25 ya no lo daba la consulta sino el plan): si los 25 son suyos, dice que no hay nada. (6) **Durante el despliegue**, la app anterior
      contra la 0260: destacar o retirar el destacado de su propio negocio sale como un error sin manejar de la acción (`fijarDestacado` vuelve a lanzar
      lo que no conoce y `retirarDestacado` no tiene try): la pantalla muestra el error de siempre y no se guarda nada; lo demás no cambia en la base.
      (7) **Medir** en el CI `equipo9b2` (14 s y 62 comprobaciones con el corredor) y `alrevesEquipoNegocio` (74 s, 176 casos): entraron a `pruebas/reparto.json` y
      `pruebas/reparto-alreves.json` con lo medido aquí (scripts/ci/repartir.mjs) y se corrigen con su primera corrida del CI. (8) **Dos rojas que no
      se reprodujeron** (corredor local con los dos carriles a la vez, `--reintentar`): `com5d` («Sin sanción» de la hoja de «Ocultar» no se quedaba
      quieta: «element is not stable», dos veces) y `sis9j` («VELOCIDAD EN TELÉFONOS REALES» sin «/n/:x» en Sistema › Salud, dos veces); solas,
      contra el mismo servidor y la misma base, 84/84 y 86/86. Ninguna toca lo de la 0260. Si el CI las vuelve a ver, son de la carga del carril «al
      revés» en la misma máquina. (9) **Conectar un número de El Compa a su negocio** (`agregarNumero`) lo cubren el guardián y su al revés, no la e2e:
      pide un negocio activo y `equipo9b2` usa negocios ocultos (uno activo saldría en las listas de otras pruebas). (10) **`compa7d` en rojo en la
      base local** (dos veces, el mismo sitio): eligió la visita `VS-…` que dejan las `altfin-*` (`pruebas/lib/compa7d-familias.sql` toma cualquier
      visita de una cuenta 555) y `/vis/VS-…/ayuda` es un 404 (`cabezaAyudaVisita` solo sirve números `D-…`): no lo toca la 0260 (las demás familias y
      `compa7c`, `compa7e`–`compa7h` en verde). Los datos de las `altfin-*` aparecieron en esa base durante la corrida sin que esta las pidiera. Que la
      consulta de familias elija solo visitas `D-…` (o que `altfin-visitas` numere como la app).
- [ ] **→ 9b** · **Un caso de `subir.mjs --casos` depende del estado de la máquina (2 dic, al subir 948fbb7 tras reiniciar el contenedor):** el caso
      «disco: comprobarDisco con poco espacio SIMULADO» exige que el mensaje diga `docker ps -a`, pero cuando hay contenedores de prueba PARADOS el
      mensaje los lista uno por uno y no lo dice: el guardián `subidaConHerramienta` cayó y frenó la subida (se arreglando arrancando esos contenedores).
      Arreglo: que el mensaje diga siempre «mira cuáles: docker ps -a» (o que el caso no dependa de los contenedores reales: inyectar la lista). Va solo (AM).
- [ ] **→ 9b** · **Avisos de seguridad moderados sin arreglo compatible (2 dic, main 46965775784 rojo por `pnpm audit --audit-level high`):** lo alto
      y crítico quedó arreglado con `pnpm.overrides` (`@capacitor/cli>tar` 8.0.5, `cross-spawn@>=7.0.0 <7.1.0` 7.1.2, `postcss` 8.5.29; la CLI de
      Capacitor descomprime sus plantillas igual que el `tar` del sistema). Quedan dos moderados, también solo dentro de `@capacitor/cli` (herramienta de
      compilar las apps, sin entrada de terceros): `glob` y `minimatch` vía `rimraf`, cuyo arreglo pide `glob` 14 (otra versión mayor para `rimraf`).
      Se quitan cuando Capacitor publique una CLI que los traiga (mirar en cada subida de Capacitor) o se fuerzan si el aviso sube a alto.
- [x] **→ 9b** · **Una prueba al revés que muta una definición vieja (30 nov, dirigida 46409050605 de la 0260):** la 0260 redefinió `featured_reglas` y el
      guardián `destacarEventosDelServidor` lee la ÚLTIMA definición (`ultimaFn`), pero `alreves9tevt` seguía mutando la 0183: 6 de sus 27 casos dejaron de
      cazar (roja en el CI, no en la parte local, que no eligió esa prueba porque no nombra la 0260). Arreglado: `alreves9tevt` busca el archivo que define hoy
      la función (`ultimaDef`), 27/27. Queda la clase: (a) `subir.mjs` debería elegir como «tocadas» las pruebas al revés que nombran una migración vieja
      que defina una función que la migración nueva redefine; (b) un guardián para que ninguna prueba al revés mute el cuerpo de una función en un archivo que
      ya no tiene su última definición. Va solo, como todo cambio del CI (AM).
      _hecho (30 nov, Sonnet):_ **(a)** `subir.mjs` (`porMigracion`, `migrEn.todas`) ya elegía las pruebas que nombran la ÚLTIMA definición anterior (29 nov; la
      dirigida de la 0260 habría elegido `alreves9tevt`: comprobado en seco sobre `8d05e44^`); ahora elige las que nombran CUALQUIER definición anterior de una función que la
      migración tocada redefine (no solo la inmediata; solo esas funciones y solo pruebas que nombran ese archivo), con su caso en `--casos` (340/340) y en `alrevesSubir`.
      **(b)** guardián `alrevesSinDefinicionVieja`: de cada prueba al revés lee las tuplas `[guardián, ARCHIVO, textoViejo, …]` (o `[ARCHIVO, textoViejo, …]`) con el
      archivo literal o en una constante, ubica el texto en el cuerpo de `create [or replace] function X` y falla si una migración posterior redefine X y el guardián
      del caso lee X con `ultimaFn` (si lee el archivo a mano, la mutación de la vieja sí la caza y no se señala). **No cubre:** casos con texto/archivo/guardián no literal
      (plantillas con `${}`, bucles, objetos), pruebas que reescriben con `replace` sobre el texto leído o `sed`, ni guardianes que lean la última por otro ayudante que
      `ultimaFn`; los no leídos salen como aviso con su cuenta. Pisos: 400 casos leídos y 40 dentro de una función. **(c)** `alrevesAlrevesDefinicionVieja` (5 casos: la
      constante y el literal de `alreves9tevt` vueltos a la 0183 caen con su mensaje; 3 controles que no caen). **(d)** sobre el repo entero: ninguna otra prueba muta una
      definición vieja con un guardián que lea la última (5 candidatas, todas con un guardián que lee el archivo a mano: `alreves5c`, `alreves5d`, `alrevesLlaveSinTexto`).
      **(e)** asignada en `pruebas/reparto-alreves.json` (2 s, medida local).
- [ ] **→ 9b** · **0260 restos: lo que dejó la revisión corta de Fable (30 nov, de a17f53d; no bloquea):** (Q1) «Reabrir» lo que tiene a su
      nombre lee `aSuNombre` con `db()` fuera de la transacción que inserta la nota (`dinero-alertas.ts:294`, `conciliacion.ts:295`): si otra persona la marca
      «Resuelta» en el mismo instante, la nota de soltar entra después y la alerta de su negocio vuelve a «abierta» (solo reabre, nunca cierra ni mueve dinero,
      queda en la auditoría). Arreglo: leer `aSuNombre` dentro de la transacción con el candado de la alerta (el de `cerrarAlertaSola`) o un
      `pg_advisory_xact_lock` por llave en las diferencias. (Q2) comprobado: el comentario de `notaDiferencia` ya dice el permiso real (`tx:aprobar`).
- [ ] **→ 9b** · **0260: lo que dejó la segunda revisión de Fable (30 nov, de 8e52262; no bloquea, sube sin esto):** (N1) la invitada al equipo
      no cuenta en la práctica (decisión en REVISION; texto de la 0260 y la ayuda corregidos al unir). (N2) el guardián de «una rama por `subject_kind`»
      cuenta también los `when … then` del `case` anidado de `appeal` (event, media, com_post, com_comment): borrar la rama real de uno de esos no cae
      (el caso saldría «desconocido», cerrado); contar solo las ramas del `case q.subject_kind`, con su caso al revés. _hecho (30 nov, Opus): el guardián recorre
      el «case q.subject_kind» por palabras (sin lo que va entre comillas), contando «case»/«begin» y su «end», y solo toma los «when '…' then» de primer
      nivel (23 hoy; cae si lee menos de 12); al revés: la rama de primer nivel de «event» borrada y la de «media» con otro nombre caen._ (N3) «Me hago cargo» y «Reabrir»
      en la alerta de dinero de su negocio (`dinero-alertas.ts:288`, `decide` solo con resuelta / resuelta_a_mano): queda «con dueño» a su nombre y el
      resto del equipo deja de mirarla; incluir `me_hago_cargo` (como no se «toma» un caso suyo en Colas). _hecho (30 nov, Opus): `notaAlerta`
      pregunta con TODA acción (`if (await esSuNegocio(db(), s.id, a.negocio, a.negocio_dinero)) return …`, sin mirar la acción antes: el guardián lo
      caza) y Planes › Ingresos no ofrece «Me hago cargo» en lo de su negocio («Reabrir» no sale en las alertas; el servidor lo rechaza igual); su fila de
      SITIOS con los argumentos nuevos, al revés (la regla saltada con la acción, la de antes solo al resolver, la pantalla con «Me hago cargo») y
      `equipo9b2` («Me hago cargo» en las dos alertas y «Reabrir»; la pantalla sin «Me hago cargo»; Karla sí)._ (N4) la portada/mosaico de categoría compara por
      contenido idéntico (sha256): una foto sin sha256 (antes de la 0196) o recodificada pasa; dicho en la ayuda de Catálogo. (N5) «Asignar a…» con un caso
      «desconocido» dice «es de esa persona o de un negocio suyo»: un tercer texto, el de `abrir()` (hoy no ocurre: todos los tipos tienen rama). _hecho (30 nov, Opus): `repartir`
      cuenta lo desconocido aparte y lo dice con `DESCONOCIDO`, el mismo texto ES/EN de `abrir()` (solo, o detrás de lo demás); guardián (el texto y su
      cuenta), al revés (3 casos) y `equipo9b2` (con un doble de `partesDelCaso`: la base no deja insertar un `subject_kind` sin rama)._ (N6) solo
      la base local del autor tuvo la 0260 de aab308c (`caso_partes` cambió sus parámetros de salida en el mismo archivo): ni el sandbox ni el CI.
- [x] **→ 9b** · **0260 · lo que dejó la revisión de Fable de 33cd4d9 (30 nov; no bloqueaba):** (P1) N3 dejaba atrapada la alerta que ya estaba «con dueño» a
      su nombre (tampoco podía «Reabrir»); (P2) la misma clase en la conciliación: `notaDiferencia` («Me hago cargo», «Resuelta», «Reabrir» de una diferencia)
      no miraba `recon_diffs.business_id` (estaba en SIN_NEGOCIO como «una nota»); (P3) el patrocinio de un evento miraba solo el negocio del evento, no el que lo
      pagó (`event_sponsorships.business_id`, a quien vuelve lo no usado); y el umbral de `ramasPrimerNivel` (12) era bajo.
      _hecho (30 nov, Opus): (P1) `aSuNombre` (`lib/su-persona.ts`: la última nota, por at e id, es un «Me hago cargo» de ESTA cuenta) deja «Reabrir» para soltar
      lo suyo, en la línea exacta que envuelve la regla de `notaAlerta`; nada más; Planes › Ingresos le ofrece solo «Reabrir» con su nota («La tienes a tu nombre,
      pero no la decides tú…»). (P2) `notaDiferencia` con `if (await esSuNegocio(db(), s.id, d.negocio)) return …` (y la misma salida de P1) antes de escribir;
      `conciliacionNota` pasa a CAMINOS y SITIOS; Planes, «suyo» por diferencia con `susNegocios` (una lectura por página) y la última nota «mia». (P3) servidor y
      pantalla miran el negocio del evento y el que lo pagó. Umbral a 20. Guardián (la salida exacta, `aSuNombre` sin atajos, PANTALLAS de Planes), al revés
      (292 casos) y `equipo9b2` (soltar en el servidor y desde la pantalla a 1360; la conciliación; el patrocinio que pagó NH; Karla sí)._
- [ ] **→ 9b** · **huerf9b salió 42/56 dos veces seguidas sin que se reprodujera (29 nov, Opus, al cerrar la 0254):** en la base propia del encargo,
      justo después de reconstruir el servidor y correr datos9d (18:29 UTC), las vueltas 1 y 2 de la sección 2 no abrieron su pasada (la última pasada
      que leyó la prueba era la de datos9d: «null…; 3 revisadas») y fallaron 14 comprobaciones encadenadas. Después, 56/56 cuatro veces: con el código de
      antes del encargo (e9a7101, exportado aparte) y con el de ahora, una de ellas recién insertada la pasada de datos9d y otra con datos9d → huerf9b
      seguidas. Los archivos que huerf9b carga son los mismos en los dos commits (almacen-huerfanas, medios, fotos-privadas, barrido-uno). Sospecha: la
      condición de «una pasada por hora» (`pasadaAbierta`) con una pasada que el barrido del servidor recién reiniciado dejaba a la vez; mirar si se repite
      en el CI y, si pasa, que la prueba espere o cierre cualquier pasada de otra conexión antes de la vuelta 1.
- [ ] **→ 9q** · **Cobros fuera de sesión 0243: lo que dejó la revisión de Fable (29 nov, de 1abdb63; sube sin esto):** (1, escala, antes de producción) cada verificación pendiente le pregunta a Stripe en cada vuelta del barrido hasta 12 h (`cobro-fuera.ts › cobroDelBanco`, desde `barrerCobrosFuera` y, para el plan, también `planes.ts › cobrarPeriodo`): unas 720 consultas por verificación de días tarde y el doble por una de plan; el barrido va en serie de 50 en 50 por `created_at`, y unos cientos de verificaciones esperando hacen que una vuelta pase del minuto y tapen los reintentos de verdad. Mientras la verificación esté pendiente y viva, mirar Stripe solo cada N minutos (patrón `gateway_checks`/`CADA_MIN` o una marca de última mirada); la hoja, el webhook y `vencerVerificaciones` ya cubren confirmar y vencer. (3) una verificación de 12 h que nace tarde (Stripe sin contestar más de 11 h y luego pide autenticar) vence después de las 23 h de su intención: la intención entra a la consulta y abre `offsession_stuck` sin motivo real (sin riesgo de dinero): acotar sus minutos a lo que le queda a la llave o no alertar con verificación viva. Notas para decidir: el plan del Hogar no bloquea el cambio de tarjeta con una verificación pendiente (la renta sí, desde 0241); y si el plan se cancela o pausa con la hoja abierta y el cliente confirma, Stripe cobra y queda `offsession_unapplied` para el equipo (la hoja podría negarse si el plan ya no lo espera). Hecho en la misma revisión: los comentarios decían que la pantalla de «un día más» reenvía la acción al confirmar (no lo hace y no debe: con otra clave sería otro día) y el guardián `diaMasConToque` ahora lo fija (al revés en `alreves9t8`).
- [x] **→ 9b** · **`alreves9bfusion` tarda ~11 min (29 nov):** con 103 casos, cada caso de la base corre `fusion9b` entero (644 s aquí con dos encargos en la máquina): llenó solo el tope de 15 min de las pruebas de lo tocado de `subir.mjs --dirigida`, que canceló la corrida del CI (las cinco pruebas habían salido en verde; se lanzó con `--sin-local` y lo dice su registro). Acelerarlo sin perder casos: que `fusion9b` acepte correr solo la sección que el caso rompe (p. ej. `--solo <tabla|bloque>`) o agrupar los casos de la base que se pueden comprobar en una sola pasada; y medir su duración en `pruebas/reparto-alreves.json`.
      _hecho (29 nov, Sonnet):_ `fusion9b` acepta `--solo <sección>[,<sección>…]` (las del encabezado «N ·» que imprime: 0, 1, 2, 2b, 3, 4, 5): corre esa sección
      y las anteriores que necesita (0 a 4 comparten una transacción y su estado; la 5 no necesita nada) y se detiene; lo que viene después no corre.
      Sin `--solo` hace TODO igual que antes (116 comprobaciones, dos veces seguidas). Cada caso «contra la base» de `alreves9bfusion` lleva al final la
      sección donde sale su mensaje (`casosBase`: 5.º elemento; `casosDeLaBase`: 4.º) y corre fusion9b solo hasta ahí; sin sección corre entero; una sección
      que no existe cae (también en el modo de solo textos) y una equivocada también (fusion9b se detiene antes y el mensaje no sale). Los 103 casos y sus
      mensajes son los mismos (lista ✓ comparada antes y después: idéntica, dos veces). Medido en el corredor local (`pruebas/correr.mjs alreves9bfusion`, 103
      casos): **289 s antes, 168 s después**; corrida suelta con hora por caso: casos 196 s antes, 189 s y 282 s después (la máquina varía hasta ±40 % de una
      corrida a otra: una pausa de 25-35 s cae en un caso distinto cada vez, también antes); por caso, medido seguido: fusion9b entero 4,9 s, `--solo 0` 0,8,
      `--solo 2` 3,9, `--solo 2b` 4,2, `--solo 3` 4,4, `--solo 4` 4,7, `--solo 5` 0,75 (los 29 casos de fusion9b suman ~111 s en vez de ~142: ~22 %; el resto es
      el tiempo de preparar las dos cuentas y fusionar, 3 s, que todo caso de la sección 2 en adelante necesita). Lo que NO se acelera: las secciones 1 y 2 de
      fusion9b (1.691 consultas; ninguna lenta). Si hace falta bajar más: correr los 21 casos solo de código en paralelo sobre una copia del árbol (hoy cada
      uno cambia el archivo en el repo y no pueden coincidir) y con otro rango de teléfonos cada uno; no se hizo (el aislamiento de cada caso manda).
      `pruebas/reparto-alreves.json`: `alreves9bfusion` 123 → 168 s (los 123 eran de 62 casos).
- [x] **→ 9b** · **`sop7b` en rojo en una base de encargo (29 nov, encargo de las llaves sin texto):** «Colas › Soporte · casos también lo muestra» falló con 374 casos abiertos en la cola `ticket` de esa base: el caso nuevo cae fuera de la primera página de Colas. No se comprobó contra el código anterior; en el CI (base nueva) la prueba pasa. Si es por datos que dejan otras pruebas, que `sop7b` busque su caso (filtro o página) en vez de esperar verlo en la primera página.
      _hecho (29 nov, Sonnet):_ reproducido en una base con 672 casos abiertos en la cola `ticket` (los 372 de la base más 300 viejos puestos con SQL aparte,
      no en la semilla): la prueba de antes cae en «Colas › Soporte · casos también lo muestra»; `sop7b` busca ahora su caso en la primera página de Colas
      y, si no está, pasa por las páginas que dice el propio paginador («1–50 · 672»: `?cola=ticket&pag=N`, la pantalla ya lo ofrece; la app no cambió) hasta
      verlo; si en ninguna sale, cae. Con la corrección, dos corridas seguidas en esa base: 104 ✓ y verde las dos veces. (Colas no tiene buscador por número;
      el paginador alcanza para encontrar cualquier caso.)
- [x] **→ 9q** · **Cobros fuera de sesión 0243: lo que dejó la revisión de Fable (29 nov, de 1abdb63; sube sin esto):** (1, escala, antes de producción) cada verificación pendiente le pregunta a Stripe en cada vuelta del barrido hasta 12 h (`cobro-fuera.ts › cobroDelBanco`, desde `barrerCobrosFuera` y, para el plan, también `planes.ts › cobrarPeriodo`): unas 720 consultas por verificación de días tarde y el doble por una de plan; el barrido va en serie de 50 en 50 por `created_at`, y unos cientos de verificaciones esperando hacen que una vuelta pase del minuto y tapen los reintentos de verdad. Mientras la verificación esté pendiente y viva, mirar Stripe solo cada N minutos (patrón `gateway_checks`/`CADA_MIN` o una marca de última mirada); la hoja, el webhook y `vencerVerificaciones` ya cubren confirmar y vencer. (3) una verificación de 12 h que nace tarde (Stripe sin contestar más de 11 h y luego pide autenticar) vence después de las 23 h de su intención: la intención entra a la consulta y abre `offsession_stuck` sin motivo real (sin riesgo de dinero): acotar sus minutos a lo que le queda a la llave o no alertar con verificación viva. Notas para decidir: el plan del Hogar no bloquea el cambio de tarjeta con una verificación pendiente (la renta sí, desde 0241); y si el plan se cancela o pausa con la hoja abierta y el cliente confirma, Stripe cobra y queda `offsession_unapplied` para el equipo (la hoja podría negarse si el plan ya no lo espera). Hecho en la misma revisión: los comentarios decían que la pantalla de «un día más» reenvía la acción al confirmar (no lo hace y no debe: con otra clave sería otro día) y el guardián `diaMasConToque` ahora lo fija (al revés en `alreves9t8`).
      _hecho (29 nov, Opus):_ (1) `cobro-fuera › cobroDelBanco` con `espaciar` (el mes del plan y los días tarde: `ESPERA_LARGA_SQL`): pendiente, viva y mirada
      hace menos de `MIRAR_BANCO_MIN` (15 min) sigue esperando sin preguntar a Stripe; cada pregunta deja la marca `payment_actions.stripe_checked_at`
      (migración **0245**; también si Stripe no contesta, para que no vuelva en cada vuelta delante de las demás). `barrerCobrosFuera` en dos pasadas:
      primero lo de verdad (sin las verificaciones vivas de quien no está); después solo las que llevan 15 min sin mirar, la más vieja primero, con tope
      `MIRAR_BANCO_TANDAS` (2 tandas: 100 por vuelta). `TOCA_PLAN` ya no toma el cobro de un plan que espera al banco (la pausa y la visita sí); las vistas
      del plan y del panel tampoco preguntan dentro de los 15 min. La hoja y el webhook la pasan a verificada antes de seguir el flujo y
      `vencerVerificaciones` la toma vencida: se miran siempre, al instante. La renta al recogerla y «un día más» (minutos, con quien paga delante), como
      antes. Medida (`scripts/carga/verificaciones-barrido.mjs`, 100 planes y 100 días tarde esperando, 10 cobros de verdad en camino, Stripe a 100 ms):
      antes, 300 preguntas por vuelta (2 por plan, 1 por días tarde) y ~40 s por vuelta; después, 0 por vuelta dentro de los 15 min y, cuando les toca,
      100 por vuelta (el tope, ~11 s); los 10 cobros de verdad se terminan en la primera vuelta en los dos casos. Por verificación en 12 h: plan 1440 → 48,
      días tarde 720 → 48. (3) Lo más seguro y simple: no alertar con verificación viva. La consulta de las de más de HORAS_LLAVE no toma la intención con
      una verificación viva (la de su cobro o la de su depósito) y `alertaVieja` no abre `offsession_stuck` mientras vive (tampoco «Preguntar a Stripe
      ahora»); su flujo nunca vuelve a la pasarela con la llave (lee la verificación antes) y la cierra al vencer. Las notas: el plan ya no cambia la
      tarjeta mientras el mes espera al banco o va en camino (`planCliente › tarjeta`: el plan tomado y el candado `cobro-fuera:plan:<id>`, el orden de la
      renta; el texto de la renta, «Tu banco está esperando que confirmes el cobro de tu plan…», y «en unos minutos / todavía no contesta / lo revisa
      To'Latino» como `caminoOtro`), y `anotarCobro` lee la tarjeta del plan bajo el candado (cobrarPeriodo la leía antes y sin él). Y cancelar, pausar o
      saltar el mes con la hoja abierta cierra en el acto el cobro que el plan ya no espera (cancela el intento en Stripe: la hoja ya no lo puede
      confirmar); solo el cliente que confirma en ese mismo instante deja `offsession_unapplied` para el equipo, como antes. Guardianes
      `tresDSecureEnTodos` (bloque 0245) y `cobroFueraAnotadoAntes`; al revés `alreves9n4`, `alrevesDineroDiceLoQuePaso`, `alreves9tdinero`; din9t4 (9),
      con dos transacciones en los dos sentidos.
- [x] **→ 9b** · **main en rojo por estado compartido entre pruebas (30 nov, corrida 46363417182 de 6cbbc1c):** (1) parte 3/8: din9v3 y expeq9t
      recibieron «Demasiados intentos» dos veces: el corredor cerraba entre pruebas solo los códigos de entrar del último MINUTO, y el tope por IP (20 por
      hora) se llenaba a lo largo de la parte (en el CI todas las entradas salen de la misma IP); (2) al revés 1/6: fusion9b chocó con `users_phone_key`:
      toma 50 teléfonos libres de golpe y el `telLibre` de negocio-nuevo.cjs podía dar uno de esa pila. _hecho (30 nov, Fable):_ `cerrarVentanas` borra los
      códigos de la última HORA (guardián `pruebasIndependientes`, al revés alreves9b3); todos los asignadores de teléfonos de un proceso comparten lo ya
      entregado (`entregar`/`yaEntregado` en telefono-libre.cjs; guardián `telefonoPruebaAvisaLlena`, al revés alreves9btel 27 casos, 5 nuevos).
- [x] **→ 9b** · **Fotos: la lectura por contenido de `bloqueo` sin tope (30 nov, última revisión de Fable de 80731e7; sube sin esto):** la CTE
      materializada por `sha256` (`fotos-revision-copia.ts:76-78`) lee todos los veredictos publicar/rechazar/ocultar de ese contenido; uno aprobado que
      suben muchas cuentas deja un `publicar` de la capa 1 por subida (20 000 filas = 8,3 ms; 1 M ≈ 0,4 s dentro de la transacción de restaurar). Solo
      corre al restaurar (acción humana) y en el barrido de copias que nadie ve. Acotarlo con un índice parcial `(sha256, id desc) where capa = 'persona'
      or decision in ('rechazar','ocultar')` y el mismo predicado en la CTE (los `publicar` de modelo no le sirven a `bloqueo`); medir antes a escala.
      _hecho (30 nov, Opus):_ 0261 `photo_reviews_bloqueo_idx (sha256, id desc) where capa = 'persona' or (capa in ('c1', 'c2', 'c3') and decision in
      ('rechazar', 'ocultar'))` y el MISMO predicado como último «and (…)» de la CTE (`fotos-revision-copia.ts:82`; sin él en la consulta el plan no
      puede usar el índice). No el predicado del punto: deja dentro los «rechazar» de la memoria (capa `memoria`, uno por cada vez que se vuelve a subir
      un contenido rechazado), que `bloqueo` tampoco usa. El resultado no cambia (cada parte de `bloqueo` ya filtraba un subconjunto del predicado):
      comparada con la versión de antes en 29 583 casos sembrados (9 861 fotos de 4 000 contenidos, sin y con la copia de revisión; todas las capas y
      decisiones, también las que hoy no se escriben; copias, purgadas con y sin su fila de `media_deletions`, sha256 nulo o de otro contenido; decide
      «propia» 13 056, «persona» 5 281, «modelo» 1 834, «c3» 344, nada 9 068): idénticos, y en los tres contenidos de 1 M de abajo también. Medido con
      EXPLAIN (ANALYZE, BUFFERS) en una base desechable con 5 M de veredictos (jit = off, como la base de la app; caché caliente): 1 M de «publicar» de
      la capa 1 sin persona, 1,0–1,6 s (la tabla entera: 1 M de filas en la CTE, ~81 700 páginas y 5 616 de disco temporal) → 0,07–0,09 ms (0 filas,
      9 páginas); con persona, ~1,03 s → 0,09 ms (2 filas, 10 páginas); un contenido rechazado que se volvió a subir 1 M de veces (1 M de «rechazar» de
      la memoria), 756 ms → 8 ms (1 fila, 10 páginas: los 8 ms son el arranque de dos procesos en paralelo que el plan pide porque estima 1 M × 5 %;
      con el predicado del punto, 261 ms y 34 889 páginas). El índice: 28 MB con 5 M (el del punto, 130 MB), 1,2–1,6 s. Guardián
      `purgaYFusionConIndice`: el «where» de la CTE palabra por palabra (sus dos condiciones de siempre y el predicado) y el índice parcial btree
      (sha256, id) con ese predicado en las migraciones (`copiaRevisionBajoCandado` al día); al revés alreves9bpurga 33/33 (8 nuevos: sin el
      predicado, el del punto, más estrecho, más ancho por un «or»; sin el índice, con otro predicado, por otra columna, borrado después). revcopia9b,
      caso O: los bordes del predicado con 300 «publicar» de la capa 1 después de lo que decide (el «publicar» viejo de una persona manda; un rechazo
      viejo de un modelo vale sin persona; la memoria, la capa 4 y «retener» no cuentan; lo oculto ahora por la capa 3 no vuelve) y, en la base
      servida, la CTE lee 2 filas de 302 por `photo_reviews_bloqueo_idx`.
- [x] **→ 9b** · **Fotos: la memoria de cada SUBIDA lee sin tope un contenido popular (30 nov, Opus, al medir la 0261; la misma clase, otra consulta):**
      `memoria()` (`fotos-revision.ts:78-82`, en cada subida pública) pide `where sha256 = $1 and decision in ('publicar', 'rechazar') and capa in ('c1',
      'c2', 'persona') order by id desc limit 50`. Con un contenido que el plan estima popular (con el sha256 como literal, como lo manda node-pg) elige
      `photo_reviews_pkey` hacia atrás con filtro: cree que encontrará 50 enseguida. En uno rechazado que se vuelve a subir, casi todo lo suyo es de la
      memoria (no cuenta): medido con 5 M de veredictos y 1 M de «rechazar» de la memoria de un contenido, 1,2–1,3 s POR SUBIDA de ese contenido (131 mil
      páginas, las 5 M de filas); uno aprobado con 1 M de «publicar», cuando ese millón de la memoria es más nuevo, 263 ms. Un índice parcial con el mismo
      predicado NO basta (medido: el plan sigue eligiendo la llave hacia atrás, 1,2 s). Rehacer la consulta para que solo pueda ir por el índice del
      contenido (materializada como `bloqueo`, o un orden que la llave no da, p. ej. `order by sha256, id desc`), medir a escala y su guardián.
      _hecho (30 nov, Opus): en «Fotos: memoria() a escala», justo debajo (0262 y la consulta por su índice, en su orden)._
- [x] **→ 9b** · **Fotos: memoria() a escala (30 nov):** `memoria()` (`fotos-revision.ts`) corre en CADA subida (y en cada retenida del barrido); con
      `sha256 = $1 … order by id desc limit 50` el plan recorría la llave primaria hacia atrás con el filtro, y con 1 M de «rechazar» de la memoria para un
      contenido (alguien que vuelve a subir lo rechazado) cada subida de ese contenido leía la tabla entera. Un índice parcial solo no bastaba.
      _hecho (30 nov, Opus):_ migración **0262** (`photo_reviews_memoria_idx`: `(sha256, id desc) where sha256 is not null and decision in ('publicar',
      'rechazar') and capa in ('c1', 'c2', 'persona')`, solo los veredictos que cuentan) y la consulta pasa a `where sha256 >= (select $1::text) and sha256
      <= (select $1::text) and <las mismas listas> order by sha256, id desc limit 50`: el rango deja el orden SOLO al índice (la llave no lo da) y el
      contenido como subconsulta no se estima (el índice en orden gana siempre a juntar y ordenar: con el valor a la vista, un contenido que las
      estadísticas no conocen —estimado en 3 filas, con 5 000— empataba 16,62 contra 16,58 y en una tabla de 63 mil se elegía juntar y ordenar; con la
      subconsulta, 186 contra 12 827). Lee a lo sumo 50 entradas; `memoriaDe` no cambia. EXPLAIN (ANALYZE, BUFFERS), jit apagado, base desechable con
      3,5 M de veredictos (2 M que cuentan): 1 M de «rechazar» de la memoria para X → **0,96–1,19 s, 102 mil páginas (3,5 M de filas quitadas) → 0,06 ms,
      5 páginas**; 1 M de «publicar» de la capa 1 para Y → 0,10 → 0,07 ms (50 filas, 8 páginas); un contenido normal 0,09–0,18 → 0,04–0,05 ms; uno que
      nadie subió 0,04 ms; la consulta vieja con el índice nuevo, 1,07 s (sigue en la llave). Con 5 M, X tardaba 2,0–2,4 s. El índice: 201 MB y 3,9 s con
      3,5 M; 402 MB y 26 s con 5 M (3,6 M que cuentan). Mismo resultado: `scripts/carga/fotos-memoria-comparar.mjs --ref <antes>` (la `memoria` real de
      las dos versiones sobre una copia de `photo_reviews` en su propio esquema): 63 711 veredictos, 8 700 contenidos (los 72 tipos capa × decisión × quién
      solos y las 5 184 parejas, 3 000 al azar de 3 a 8, el corte de las 50 con una persona de la 45.ª a la 56.ª, 300 largos; 317 con más de 50 que
      cuentan), 500 sin sha256, «» y uno que nadie subió × A, B, alguien sin filas y null: **34 808 preguntas, las mismas filas y la misma memoria, con dos
      semillas**; antes comprueba que ve un defecto («limit 49», sin «persona», `order by id`). Guardián `purgaYFusionConIndice` (la forma de `memoria`,
      el índice con ese `where` y, por clase, ninguna lectura de `photo_reviews` por sha256 con `order by id desc` en la app; al revés alreves9bpurga,
      7 casos nuevos). rev9u §10 (6 casos por la subida de verdad): la persona más nueva manda (también sobre un rechazo de un modelo posterior), sin
      persona un rechazo vale aunque haya una aprobación más nueva, lo que no cuenta no cuenta, la persona como la 50.ª más nueva todavía manda, y un
      rechazo viejo detrás de 3 000 filas que no cuentan.
      _Revisión de Fable de fcf1795 (30 nov, Opus):_ (M2) la comparación corre en UNA transacción que se deshace al final (el esquema y la copia no
      quedan nunca; detrás de un intermediario en modo transacción, todo por la misma conexión), se niega sin la semilla del sandbox o con veredictos de
      cuentas que no son de prueba, y el «drop schema» va después de esas comprobaciones. (M3) la regla de clase del guardián, en mayúsculas o minúsculas,
      con o sin esquema, en «from» o «join», en la app, en scripts/ y en la última definición de cada función de la base: ningún orden que no empiece por
      sha256, ningún orden con el contenido por igualdad, ni max(id)/min(id) (al revés alreves9bpurga, 11 casos de la clase). (M4) rev9u, com5d y msg9t
      apagan con `pkill -f '${ENT.RAIZ}/…'` (antes, el servicio de imágenes y el simulador de TODAS las copias); guardián `pruebasSinPuertoFijo`: ninguna
      prueba de pruebas/ apaga con «pkill -f» sin la ruta absoluta de su copia (al revés alreves9vc, 4 casos). (M5) **Para la fase 9:** la 0262 no usa
      `concurrently`: tardó 3,9 s con 2 M de veredictos que cuentan (caché caliente) y 26 s con 3,6 M (fría); hacia 25–30 M que cuentan (antes con el
      disco frío) pasaría el `statement_timeout` de 1 min y fallaría sin aplicar nada: entonces, la vía concurrently de 9o («Índices sobre tablas
      grandes en producción»). Tras unir la 0261: `photo_reviews_contenido_idx (sha256, id desc) where sha256 is not null` (0196) se queda sin quien lo
      pida (la memoria va por `photo_reviews_memoria_idx`, `bloqueo` por `photo_reviews_bloqueo_idx`; ninguna otra consulta de la app, de scripts/ ni de
      las funciones de la base lee `photo_reviews` por sha256). Sigue costando una escritura por veredicto y ~760 MB con 5 M; el comentario de la 0261
      («se queda: lo lee la memoria») y `purgaYFusionConIndice` (que aún lo exige para `bloqueo`) quedaron viejos. Quitarlo es decisión aparte (nada se
      borra sin ella).
- [x] **→ 9b** · **Fotos: la aprobación de una persona se pierde detrás de 50 veredictos de modelos (30 nov, visto al medir `memoria()`; ya existía; no
      se cambió porque el encargo pedía el mismo resultado):** `memoriaDe` mira solo los 50 veredictos más nuevos que cuentan. Si una persona aprueba un
      contenido para A (apelación ganada) y después 50 cuentas suben ese contenido y la capa 1 o 2 lo rechaza (cada una deja su «rechazar»), la aprobación
      sale de la ventana y A vuelve a recibir «rechazada» por la memoria; `bloqueo` (`fotos-revision-copia.ts`) mira toda la historia y sí ve a la persona:
      las dos dicen distinto. Propuesta: la última decisión de persona aparte, sin ventana, por un índice chico `(sha256, id desc) where capa = 'persona' and
      decision in ('publicar', 'rechazar')` (y «aprobó para quien la subió» por `(sha256, uploader_id)` en ese mismo conjunto), y la ventana solo para los
      modelos; cambia el resultado en ese caso (decisión de Fable), y rev9u §10 (e) pasaría a 60 rechazos.
      _hecho (30 nov, Opus):_ migración **0263** (`photo_reviews_memoria_persona_idx (sha256, id desc)` y `photo_reviews_memoria_persona_quien_idx
      (sha256, uploader_id)`, los dos `where sha256 is not null and capa = 'persona' and decision in ('publicar', 'rechazar')`: solo lo de una persona;
      5,7 MB y 6,1 MB, 0,28 s cada uno con 2,3 M de veredictos y 55 mil de personas; sin `concurrently`, con su tope). `memoria()` (`fotos-revision.ts`)
      sigue siendo UNA ida a la base y lee a lo sumo 51 filas: «modelos», la ventana de 50 con el `where` EXACTO de la 0262 (las de una persona que caen
      en ella se descartan después del límite); «persona», su última decisión de TODA la historia (rango con el contenido como subconsulta, `order by
      sha256, id desc limit 1`) y en `mio` si alguna persona lo aprobó para quien lo sube (`exists … and uploader_id = $2::uuid and decision =
      'publicar'`); y `order by id desc` fuera (≤ 51 filas). `memoriaDe(modelos, persona)` (`fotos-decision.ts`) aplica la MISMA precedencia (la persona
      manda; sin persona, cualquier rechazo de un modelo de la ventana; la capa 2 solo aprueba para quien subió). Por qué la ventana no pasó a `capa in
      ('c1', 'c2')`: el índice de la 0262 tiene también lo de las personas y las saltaba una por una (un contenido con 5 001 decisiones de personas:
      1,8–2,0 ms, 197 páginas) y con alguna persona en la historia los modelos ya no deciden: el resultado es el mismo y lee ≤ 50 entradas.
      EXPLAIN (ANALYZE, BUFFERS), jit apagado, plan a la medida (como el cliente de la app), base desechable con 2,3 M de veredictos (1 M de «rechazar»
      de la capa 1 para X detrás de una persona que lo aprobó para A; 300 mil «publicar» de la capa 2 para A en Y detrás de una persona que lo rechazó;
      5 001 decisiones de personas en W con la de A la más vieja; 1 M normales en 200 mil contenidos): X 0,10–0,25 ms y 17 páginas (antes 0,05–0,13 ms y
      9, pero «rechazada (desnudez)» para A y para B; ahora «aprobada» para A y sin memoria para B); Y 0,09–0,12 ms y 22 (antes 0,10 y 15, «aprobada» para
      A; ahora «rechazada (documento)»); W 0,08–0,10 ms y 15 (sin el índice `(sha256, uploader_id)`: 1,4–1,8 ms y 206, el `exists` salta 5 000);
      un contenido normal 0,06–0,10 ms y 12 (antes 0,07 y 9); uno que nadie subió 0,03–0,08 ms y 7. Siempre `photo_reviews_memoria_idx`,
      `…_persona_idx` y `…_persona_quien_idx`; nunca la llave ni la tabla. Solo cambia ese caso: `scripts/carga/fotos-memoria-comparar.mjs --ref
      fe0d894 --cambio persona` (la `memoria` real de las dos versiones sobre la copia en su esquema, con sus defensas) compara contra un oráculo escrito
      aparte (de las filas de la copia): con las semillas 1 y 2, **35 624 preguntas (8 906 contenidos × 4), la nueva lee y da lo del oráculo en todas;
      idéntica a la vieja en las 34 100 / 34 168 sin una decisión de una persona detrás de la ventana; en las 1 524 / 1 456 con alguna detrás, dice lo de
      la persona y cambia en 682 / 687** (p. ej. «rechazada → aprobada» 60 / 64, «rechazada → sin memoria» 152 / 160, «aprobada → rechazada»); antes ve
      5 defectos inyectados en la nueva («limit 49», la persona más vieja, la persona solo dentro de la ventana —lo de antes—, «mio» sin quién, sin
      descartar las de la ventana); el juego suma 9 × 3 × 7 contenidos con una o dos decisiones de personas detrás de 48 a 130 modelos y el corte de los
      modelos sin persona. Guardián `purgaYFusionConIndice`: la consulta entera palabra por palabra y los dos índices con ese `where` (al revés
      alreves9bpurga: 69 casos, 19 nuevos). Prueba pura fotos9urevision (memoriaDe en dos partes, 3 casos nuevos). rev9u §10: (e) 60 rechazos de
      modelos detrás de una persona que aprobó para A → A entra por la memoria, otra cuenta por la capa 1; (g) una persona rechazó y después 60
      aprobaciones de modelos (también de la capa 2 para A) → rechazada por la memoria con el motivo de la persona, para A y para otra cuenta. Ayuda
      ES/EN (`admin-fotos-revision-automatica.md`: lo de una persona manda por muchas veces que se suba después). Corrida con base propia:
      `correr.mjs --servir alreves9bpurga rev9u rev9u2 revcopia9b com5d --reintentar`, 7/7 en verde (327 ✓, 0 rojas, 0 inestables); la memoria de
      fe0d894 sobre los contenidos que deja rev9u da lo de antes (10e: «rechazada (desnudez)» para A y para otra cuenta; 10g: «aprobada» para A).
      Donde `memoria` y `bloqueo` todavía pueden decir distinto (no se cambió `bloqueo`; no es la misma clase o es a propósito): (1) un rechazo de un
      modelo detrás de ≥ 50 aprobaciones de modelos MÁS NUEVAS, sin persona: la memoria lo olvida (la ventana de los modelos queda, por decisión) y
      `bloqueo` dice «modelo». Casi no se alcanza: tras un rechazo, cada subida de ese contenido se rechaza por la memoria (capa «memoria», no cuenta)
      y no deja aprobaciones de modelos; solo las de la capa 2 sobre fotos REPORTADAS (el barrido no mira la memoria) o subidas a la vez. (2) Un
      «ocultar» de una persona: `bloqueo` lo cuenta como su última decisión y la memoria no (solo publicar/rechazar); hoy ningún código lo escribe
      (`decidirFotoPorPersona` solo anota publicar o rechazar): latente. (3) La capa 3: `bloqueo` no devuelve una foto mientras la capa 3 tiene oculto
      ese contenido en otra foto; la memoria no mira la capa 3 (a propósito, rev9u §10 (d)): una subida nueva de ese contenido pasa por las capas 1 y 2.
- [ ] **→ 9b** · **0263: lo que dejó la revisión de Fable (30 nov, de 08a32bd; no bloquea):** _(M1) hecho (30 nov, orquestador):_ el guardián
      `purgaYFusionConIndice` fija también lo que `memoria` le pasa a `memoriaDe` (`aproboParaMi: x.mio` y `memoriaDe(modelos, persona)`), 2 casos al revés
      (alreves9bpurga 71/71). Queda: (M2) el oráculo de `fotos-memoria-comparar.mjs --cambio persona` es independiente del código pero no de la lectura de la
      regla (lo escribió el mismo autor): cubre errores de la consulta, no un malentendido de la regla. (M3) la parte «persona» depende de que el plan elija
      el índice chico de la 0263 y no el de la 0262 con filtro (con 1 M de modelos y ninguna persona lo recorrería en cada subida): dejar ese EXPLAIN como
      caso fijo de la herramienta, que ya mira qué índices usa el plan. (M4) decisión de producto, no de este commit: la memoria nunca cuenta la capa 3, así
      que un contenido oculto por reportes y aún sin decidir se puede volver a subir y pasa la capa 1 como la primera vez (importa solo con la segunda
      opinión apagada o sin presupuesto).
- [x] **→ 9b** · **Fotos 0259: lo que dejó la tercera revisión de Fable (30 nov, de efc63cf; sube sin esto, todo del lado prudente):** (1) el «último
      veredicto» por contenido (`ultimoVeredicto`, `fotos-revision-copia.ts:59-63`) toma el de `id` más alto entre todas las fotos con ese sha256 sin mirar
      la capa: si una persona aprobó la foto A y otra cuenta sube el mismo contenido (foto C) que la capa 1 rechaza, restaurar A da «oculta»; aplicar la
      precedencia de `memoriaDe` (`fotos-decision.ts:118-129`, persona manda) a los veredictos por sha y dejar «el último a secas» solo para los de la propia
      foto. Se desbloquea solo con un `publicar` posterior. (2) El mensaje «oculta» manda a Medios marcados o a la apelación, que no existen si el bloqueo
      viene de una fila purgada o de otra foto con el mismo contenido: un resultado «rechazada» con su texto ES/EN («ese contenido fue rechazado u ocultado;
      pídele al negocio otra foto»). (3) `copiaRevisionBajoCandado` no caza `update media set status = $n` con «visible» en una variable: prohibir
      `set status = $n` en `media` fuera de `VISIBLE_EN`.
      _hecho (30 nov, Opus):_ sin migración (no se tomó la 0260). (1) `ultimoVeredicto` pasa a `bloqueo` (`fotos-revision-copia.ts`): lo último a secas
      solo para los veredictos de la foto misma (por sus filas, también las purgadas por `media_deletions`); por contenido, la precedencia de `memoriaDe`:
      lo último que decidió una PERSONA manda (rechazar u ocultar bloquea; publicar deja sin efecto los rechazos de los modelos), y sin persona cualquier
      rechazo de la capa 1 o 2; además, lo que la capa 3 tiene oculto AHORA en otra foto con ese contenido (su «ocultar» sin veredicto después en esa foto)
      bloquea aunque una persona lo aprobara. Una consulta, cada parte por su índice y sin tope de filas. `sacarCopiaRevision` solo saca la copia que
      nadie ve por un bloqueo definitivo (no por el de la capa 3, que se decide después): la copia de A ya no sale cuando la capa 1 rechaza la de otra
      cuenta. (2) `prepararVuelta`/`devolverQuitada` devuelven «rechazada» cuando lo bloquea lo decidido (fila purgada u otra foto con ese contenido);
      «oculta» queda para una fila viva de esta foto, que sí tiene su caso. El porqué va por `textoVuelta(v, E2)` (cada par fijo con E2: los tres salen al
      catálogo `cms-cadenas-e2.json` y se editan en el Super Admin; adiós a `TEXTO_VUELTA`, una tabla `{ es, en }` elegida por idioma): Negocios 360° ›
      Restaurar foto con `dosIdiomas` y la apelación con su `E2`. Ayuda ES/EN al día (`admin-negocios.md`, `admin-fotos-revision-automatica.md`).
      (3) `copiaRevisionBajoCandado` lee ENTERO lo que una actualización de `media` pone en `status` (`estadoQuePone`, también con alias `update media m
      set` y dentro de un `case … end`, dos formas que tampoco veía): «visible» en cualquier forma, o un estado por parámetro o interpolado (`set status =
      $n`, `'${…}'`, `coalesce($n, status)`), solo en `VISIBLE_EN`; ningún código de hoy cae. Al revés: alrevesCopiaRevision (88 casos, 20 nuevos; 7 de antes al día).
      Prueba revcopia9b, caso N (y L, K): A aprobada por una persona + C (otra cuenta) rechazada por la capa 1 → la copia de A se guarda y A vuelve; con
      otra foto del mismo contenido oculta por la capa 3, «rechazada» hasta que la segunda opinión la publica; el contenido que rechazó una persona →
      «rechazada», con su texto ES/EN y en pantalla (Negocios 360°). Antes del arreglo: 7 rojas de esas.
      _hecho (30 nov, Opus; cuarta revisión de Fable, de 86d197b, menores):_ (1) `bloqueo` lee lo propio con `media_id = any($1 || array(select … from
      media_deletions …))` y lo del contenido UNA vez (`with v as materialized`, por sha256) sin `order by id desc limit 1` ni `exists` sobre `photo_reviews`.
      Medido con EXPLAIN (ANALYZE) en la base local con 524 200 veredictos de otras fotos: antes, foto sin veredictos 153 ms (`photo_reviews_pkey` hacia
      atrás, 524 200 filas descartadas) y con un contenido de 20 000 veredictos sin persona 208 ms (lo propio y «persona» por la llave hacia atrás, «modelo»
      la tabla entera); después 0,17 ms y 8,3 ms (solo los 20 000 de ese contenido, por `photo_reviews_contenido_idx`). Guardián `purgaYFusionConIndice`
      (al revés: alreves9bpurga, 5 casos nuevos). (2) «c3» mira el estado de la fila reportada (en revisión con la marca de la capa 3), no la falta de un
      veredicto después: la apelación levantada de una copia anotaba su «publicar» en la copia y el contenido quedaba bloqueado para siempre. (3) La copia
      de revisión solo sale por lo decidido de la foto MISMA («propia»). (4) `estadoQuePone` caza `set "status" = $n` y el `do update set` de un
      `insert into media … on conflict`. (5) Con la capa 3, «Esa foto está en revisión: inténtalo cuando se decida.» (`en_revision`; cadena nueva; ayuda
      al día). revcopia9b, N3 y N2 (copia que se guarda): antes, 5 rojas.
- [x] **→ 9q** · **Cobros 0245: lo que dejó la revisión de Fable (29 nov, de a6998cf; sube sin esto):** (2) si el proceso se corta entre crear la verificación y mandar su aviso (`verificacionNueva`), el aviso `plan_verify`/`renta_verify_tarde` tarda hasta 15 min (la primera pasada del barrido excluye la intención con verificación viva y la segunda la toma a los 15 min sin mirar): que la segunda pasada tome también las que no tienen evento `verify_requested` aunque estén dentro de los 15 min. Notas para decidir: el cliente que dejó la tarjeta equivocada en el plan queda hasta 12 h sin poder cambiarla (la hoja no tiene «no lo voy a confirmar»; al vencer cuenta un fallo): ¿dejarle rechazar la verificación?; el tope de 100 miradas por vuelta da ~1 500 verificaciones por ciclo de 15 min (con más, cada una se mira menos seguido; confirmar y vencer no dependen de esa mirada); el plan cuyo negocio no tiene cuenta de cobro sigue contando como «tu banco rechazó» (¿fallo del cliente o texto propio?). Hecho en la misma revisión: el cierre en el acto del cobro del mes al cancelar, pausar o saltar va con `catch` (la persona no ve un error si falla; el barrido lo retoma).
      _hecho (29 nov, Opus): esta línea quedó abierta por una unión; lo hizo 61f4aba (+ ffcd97e) y está cerrado en su gemela «[x] Cobros 0245: lo que dejó
      la revisión de Fable», más abajo (la segunda pasada de `barrerCobrosFuera` toma, sin esperar `MIRAR_BANCO_MIN` y con su tanda dentro del tope, la
      verificación viva sin su marca, `AVISADA_SQL`; el aviso una vez por su candado y su llave `unaVez`). Comprobado otra vez: din9t4 (10.1–10.3) en verde.
      Las notas para decidir siguen en «Cobros 0245: lo que queda por decidir»._
- [x] **→ 9b** · **Fusión 0246: lo que dejó la cuarta revisión de Fable (29 nov, de bcde3fe; sube sin esto):** (M1) un reintento de borrar del almacén puede dejar huérfana la variante del ancho de la maestra: si la fila de la foto no sabe su ancho (`w` nulo), el primer intento borra la maestra y falla antes de las variantes; en el reintento `anchoDeMaestra` ya no la encuentra, esa variante no entra en la lista y la fila queda `done_at` con un archivo de la persona en el almacén (`purgar.ts › fotosFuera`/`sacarAnotadas`): guardar en `media_deletions.w` el ancho leído antes de borrar la maestra. (M2) `purge_runs.ok` y `users.purged_at` se ponen aunque queden fotos en `media_deletions` sin `done_at` (se ve en Usuarios 360° y la tarea sale fallida, y se reintenta sin fin con tope de una hora): una alerta al equipo cuando una foto pase de N intentos. Dicho en el `-- compatible:` de la 0246: el «coi» de la app anterior durante el despliegue queda con `by_system = false`.
      _hecho (29 nov, Opus):_ migración **0248**. (M1) `fotosFuera` recibe `anotarAncho` y, con el ancho nulo, guarda el ancho leído de la maestra
      ANTES de borrarla; `sacarAnotadas` lo escribe en su fila (`media_deletions.w`) dentro del mismo intento (si esa escritura falla, no se borra nada):
      el reintento, que ya no encuentra la maestra, saca también la variante de ese ancho. Y por la misma clase («la fila hecha con un archivo de la
      persona en el almacén»): `anchoDeMaestra` ya no da null ante CUALQUIER fallo del almacén, solo con 404 (no hay maestra) o foto ilegible; otro
      fallo lanza (`leerSiHay`) y ese intento no borra nada (antes borraba la maestra sin saber su ancho). (M2) `alertarFotosAtascadas`, en el barrido
      de la purga después del reintento. Tras la revisión de Fable de 0970db4, UNA alerta por corrida y no por foto (con el almacén caído y una cuenta de
      800 fotos eran 800 avisos por Admin, y otros 800 al volver): la foto que pasa de `purga_foto_alerta_intentos` (Configuración › Retención, 3–100, 10
      de fábrica ≈ 4 h 35 min de reintentos) se liga a la alerta ABIERTA de su corrida (`media_deletion_alerts`, nueva, una abierta por corrida;
      `media_deletions.alert_id`; por corrida para no sumar otra columna que apunte a una persona) y la alerta avisa a los Admins activos UNA vez
      (`purga_fotos_atascadas`, «Alerta: N fotos sin salir del almacén», grupo `mod`, sin SMS, con el enlace a Usuarios 360° › Privacidad y SOLO el
      código del último error, «almacenamiento 503»: el texto del almacén puede traer la llave del objeto y solo lo ve Privacidad); `notified_at` solo si
      el aviso quedó a TODOS: si a uno no le quedó, o no hay ningún Admin activo, lanza (el registro y Sistema › Tareas lo dicen) y la vuelta siguiente
      lo reintenta sin repetirlo a quien ya lo tiene (`unaVez` por alerta). Las que se atascan después se suman a la alerta abierta sin otro aviso. Cuando
      sale la última, la alerta se cierra sola (`closed_at`) con un aviso de cierre, una vez (`purga_fotos_salieron`, `close_notified_at`; sin él si
      nunca se pudo avisar). Índices parciales: la abierta de cada corrida (único), las cerradas sin su aviso y las fotos pendientes de cada alerta.
      Privacidad (`purgaDe` → U360) cuenta las fotos de TODAS las corridas de la cuenta (antes solo la última: una corrida incompleta con una foto
      atascada y la siguiente limpia daban «0 esperan»), las de la alerta aparte en rojo con sus intentos y el texto completo del último error, y dice si
      el aviso todavía no salió; la nota amarilla dice «la reintenta» con una. `purge_runs.ok` y `users.purged_at` siguen poniéndose (lo que el mapa borra
      ya se borró; la foto se reintenta sola). Ayuda: `admin-privacidad.md` (ES/EN). Guardianes `fotosDespuesDelCommit` (7, 8) y
      `almacenPrivadoSinQuinientos` (4) ampliados; al revés en `alreves9bfusion` (19 de guardián + 10 de `fusion9b`, al final de sus listas) y
      `alrevesAlmacenPrivado`; `fusion9b` 2b con un almacén que falla a mitad (sharp real, maestra de 900), dos Admins (a uno no le queda el aviso), cero
      Admins y dos corridas; `datos9d` mira la nota de Privacidad y la clave de Configuración en el servidor (390/1360).
- [x] **→ 9b** · **Purga 0248: la fila de una foto se da por hecha cuando su lista de llaves está completa, no comprobando el almacén (29 nov, Opus;
      sube sin esto):** desde la 0248 la lista es completa (el ancho de la maestra queda en su fila antes de borrarla y un almacén que no contesta no
      deja borrar nada), pero dos casos quedan fuera de lo que una fila puede ver: (a) las filas que el código de la 0246 dio por hechas con la variante
      del ancho en el almacén (solo el sandbox: producción no corrió la 0246) y (b) las variantes que `guardarVariantes` guarda en la carrera con la purga
      y no logra sacar al ver que la maestra ya no está (su borrado va con `.catch`). Lo que lo cerraría del todo: un barrido de huérfanas que liste el
      almacén por prefijo (`n/<uuid>.`, `privado/?/<uuid>.`; ListObjectsV2, que `lib/medios.ts` no firma hoy: firma sin consulta) y saque lo que no tenga
      fila viva en `media`.
      _hecho (29 nov, Opus):_ `lib/medios.ts` firma ListObjectsV2 (`listarObjetos`: la consulta canónica RFC 3986 ordenada en la petición canónica de
      SigV4 y la misma cadena en la URL; list-type=2, prefix, start-after, continuation-token, max-keys ≤ 1000; con señal y la respuesta leída con tope),
      probado contra el Garage local (no hay simulador de S3). El barrido de huérfanas (`lib/almacen-huerfanas.ts`, tarea `almacenHuerfanas` del barrido
      central; 0250) recorre `n/`, `privado/o|a|m|e|r/` y `privado/rev/` por páginas, con su cursor guardado en la pasada abierta
      (`media_orphan_passes`: prefijo + última llave, start-after) y su tope por vuelta, y decide cada archivo por sus filas con cuatro consultas por
      página contra índices (media por su llave primaria; las copias por `media_url_ajena_idx`, solo las filas cuya url no lleva su id; media_deletions
      por media_id y por url): más nuevo que el margen → no se toca; foto viva (la suya o una copia) → se queda; su media_deletions espera → la saca su
      purga; foto purgada o su media_deletions hecha → sale y se anota en `media_orphans` (la llave, sin datos de la persona); ninguna fila que lo
      explique → NO se borra, se anota y se avisa a los Admins UNA vez por pasada (`almacen_sin_explicar`; «tanda» = pasada: con una vez por vuelta, el
      sandbox con su almacén de antes avisaría cada minuto). Lo que el almacén no deja sacar queda «por sacar» (solo el código del error) y la pasada
      siguiente lo reintenta; lo sin explicar que una pasada entera no vuelve a ver queda «ya_no_esta». Una pasada nueva empieza como mucho cada hora
      (`PASADA_CADA_MIN`: con un almacén chico, el sandbox, una pasada cabe en una vuelta y sin eso quedaría una fila de pasada por minuto). Sistema ›
      Salud: sacados, sin explicar (las últimas 10 con su llave y por qué), la última vuelta y, entre pasadas, cuándo empieza la siguiente. Configuración › Retención: `huerfanas_tope_vuelta` (100–5000, 1000) y `huerfanas_margen_min`
      (60–10080, 60). Guardián `almacenSinHuerfanas` (con la clase: una ruta nueva que guarde fotos bajo otro `privado/<x>/` sin su prefijo en el barrido
      cae), al revés `alrevesHuerfanas`, prueba nueva `huerf9b` (las ramas, el cursor, el aviso, las mismas consultas con 200 archivos que con uno, y
      contra Garage de verdad) y `datos9d` (Salud y Retención en 390 y 1360). El índice parcial de media se construye dentro de la transacción de la
      0250: medido aquí con 2 M de filas, 1,07 s (las escrituras en media esperan eso, como 0195/0197/0210).
      _Revisión de Fable de 415550c (29 nov, Opus):_ (1) una foto retenida u oculta por la revisión automática (rev_llave, en revisión o quitada) ya no
      hace «viva» su copia pública en `n/`: esa copia sigue descargable si su borrado al ocultarla falló (`quitarDeLoPublico` va con `.catch`); sale por
      `sacarOculta`, bajo el candado de todas sus filas (`for update`; `aVisible` toma el de su fila antes de volver a escribir la maestra pública) y solo
      si su copia privada está en el almacén; sin copia privada no se borra (sería la única): «sin explicar» y aviso. (2) `listarObjetos` lanza si la
      lista llegó cortada (sin `</ListBucketResult>` o sin IsTruncated): ya no se toma por el fin del prefijo. (4) El comentario de la 0250 cita el 1,07 s
      medido. Segunda revisión (6cb921f): `sacarOculta` toma sus candados con `for update skip locked` (una fila que otro tiene, `aVisible` con la
      copia, es «cambio» al momento: sin interbloqueo) y compara el tamaño de la copia privada (HEAD, `tamanoObjeto`) con el de la maestra; 0 bytes,
      distinto o sin saberlo es «sin_copia». (5) **La purga de una cuenta borraba un archivo COMPARTIDO** (reproducido en huerf9b antes del arreglo): la foto de la galería de un negocio
      copiada en una novedad de quien se purga (`lib/novedades.ts`: otra fila `post` con la MISMA url) entraba en `fotosDe` y `sacarAnotadas` borraba el
      archivo de la galería (otra cuenta, fila viva). Ahora `sacarAnotadas` mira `archivoEnUso` (por la llave primaria y por las copias) antes de borrar;
      la fila queda hecha con `media_deletions.shared_at` (0250) y Privacidad no la cuenta como «fuera del almacén» y lo dice. Guardián
      `purgaNoSacaLoCompartido` (también: quien borra fotos con sus variantes dice por qué no rompe una copia), al revés `alrevesCompartido`. (3) La
      copia de revisión que sobra tras aprobar no se saca sola: ver la línea de abajo.
- [x] **→ 9b** · **Revisión de fotos: publicar y volver a ocultar a la vez puede perder la foto (29 nov, revisión de Fable de 6cb921f; ya existía, no
      se arregló aquí):** después de publicar una foto retenida, `despuesDePublicar` / `despuesDePersona` (`fotos-revision.ts`) borran su copia privada
      (`privado/rev/<uuid>.jpg`) DESPUÉS del commit y sin candado. Si en ese instante la misma foto se vuelve a ocultar por reportes (capa 3), la capa 3
      escribe esa misma llave privada, el borrado tardío se la lleva y después `quitarDeLoPublico` saca la pública: la foto queda sin ninguna copia.
      Arreglo probable: que la capa 3 tome el candado de la fila (`for update`) antes de escribir la copia privada, y que despuesDePublicar compruebe
      bajo ese candado que la fila sigue publicada (rev_llave nula, visible) antes de borrar la copia privada. Con eso también se podría sacar sola la
      copia de revisión que sobra (la línea de abajo).
      _hecho (30 nov, Opus):_ reproducido de verdad (prueba nueva `revcopia9b`: dos procesos con su propio pool contra la base y Garage, y puntos de
      espera en el almacén; con el código de antes, A, B y F terminan con la foto sin ninguna copia). En vez del candado de la fila, un candado POR FOTO
      de transacción (`pg_advisory_xact_lock` de «foto-rev:<uuid>»: las filas de una foto son varias —la de su nombre y sus copias— y no hay una que
      todas tomen; un conjunto de filas no sirve de candado si una copia aparece entre la lectura y el borrado), en un archivo nuevo,
      `lib/fotos-revision-copia.ts` (la llave, `candadoCopia` y `sacarCopiaRevision`, el único que saca la copia fuera de la purga). (1) La capa 3
      (`revisarReportes`) lee la maestra ANTES (fuera de la transacción) y, en UNA transacción, toma el candado de la copia lo primero (esperando:
      quien lo tiene lo suelta en un momento), sus filas sin esperar (`for update skip locked` sobre la de su nombre y sus copias por
      `media_url_ajena_idx`: ya no recorre media entera con `where url = $1`), escribe la copia y oculta sus filas; una fila tomada por otro es «nada» y
      el barrido de la capa 3 la vuelve a mirar en un minuto. (2) `despuesDePublicar` / `despuesDePersona` sacan la copia por `sacarCopiaRevision`:
      candado SIN esperar (`pg_try_advisory_xact_lock`: si lo tiene la capa 3, «ocupada» y no toca nada), y con él tomado mira otra vez la base: no
      saca la que una fila viva nombra (`rev_llave`), y solo con la foto publicada y su maestra entera (HEAD de las dos, del mismo tamaño); si no,
      la copia es la única que queda. (3) La otra mitad de la misma clase, que la revisión no había visto (revcopia9b F): la capa 3 sacaba la pública
      DESPUÉS de su commit y sin mirar; si la segunda opinión la volvía a publicar entretanto (y su copia salía), la foto publicada quedaba sin maestra y
      sin copia. Ahora `quitarDeLoPublico` (también desde `revisarRetenida`) toma las filas de ese archivo sin esperar y saca lo público solo si siguen
      TODAS ocultas y su copia privada está entera (como `sacarOculta` del barrido); `aVisible` ya tomaba el candado de su fila antes de volver a
      escribir la maestra. Orden de candados (no interbloquea): el de la copia SIEMPRE primero, en una transacción que no tomó nada; lo esperan solo
      la capa 3, y solo de quien nunca espera otra cosa (`sacarCopiaRevision` no toma filas); toda fila de la capa 3 y de `quitarDeLoPublico` se toma
      sin esperar, así que ninguno de los dos entra en un ciclo con `aVisible`, la purga, la fusión, `moverAPrivada` o el barrido de huérfanas (ninguno
      toma el candado de la copia). La capa 3 tiene la transacción abierta durante UN PUT (la copia; el GET va antes): lo mismo que ya hace `aVisible`
      (GET + PUT) y solo frena a quien toque las filas de esa foto; una marca de estado en la fila habría sido un estado nuevo que cada lectura de
      `status = 'visible'` tendría que conocer y que, con el proceso cortado a mitad, alguien tendría que recoger. Guardián `copiaRevisionBajoCandado`
      (también: nadie más borra o escribe una copia de revisión ni nombra ese candado), al revés `alrevesCopiaRevision` (28 casos). Ayuda:
      admin-fotos-revision-automatica (el caso «se aprueba justo cuando vuelve a juntar reportes»).
      _hecho (30 nov, Opus; revisión de Fable de 8f52880):_ (I, importante) una fila hermana QUITADA sin `rev_llave` (la copia de una novedad que el
      negocio sacó, 'autor'; también 'owner', 'replaced', 'admin') contaba como viva y retenía la pública de la foto que la capa 3 ocultaba o rechazaba
      (servida para siempre). Ahora solo la necesita una fila que se sirve (`sirveLoPublico`: visible, o en revisión de la Comunidad sin `rev_llave`) en
      `quitarDeLoPublico`, `decidir` y `sacarOculta`; y toda vuelta de una quitada a visible (Negocios 360° › Restaurar foto, la apelación de una foto que
      quitó el equipo) pasa antes por `prepararVuelta`: con el candado de la copia, «oculta» si otra fila de la foto está oculta o rechazada; si falta la
      maestra, vuelve de la copia de revisión (con sus variantes) o se niega («La foto ya no está en el almacén: pídele al negocio que la vuelva a
      subir.», ES/EN). (M3) `moverAPrivada` relee su fila bajo candado y no mueve ni borra si cambió (una publicada entre su lectura y su transacción
      quedaba sin ningún archivo; revcopia9b H). (M4) las copias de una fila (novedad desde la galería, «Repetir evento») toman la original «for share» y
      solo si sigue visible. (M6) `sacarCopiaRevision` compara también el ETag. El guardián caza la clase (lista por archivo `COPIA_EN`; `llaveRevision`
      solo en guardarNoPublicada y la capa 3; `sinFilaViva` solo del barrido; `fotosFuera` solo de la purga; las vueltas a visible y las copias), al
      revés con 52 casos. Ayuda: admin-negocios (FAQ «Restaurar foto»), admin-fotos-revision-automatica y admin-privacidad. La 0258 (otro encargo) no toca
      media_orphans: no choca; sí toca `decidirApelacion` (le suma `E2`): aquí se le suma con la MISMA firma para que la unión no choque, y el texto en
      inglés llega cuando la acción del Super Admin lo pase (la 0258 ya lo pasa).
      _hecho (30 nov, Opus; revisión de Fable de 377d59e):_ (1) devolver una quitada mira también lo último que se decidió de la foto (`photo_reviews`
      por cualquiera de sus filas —también las purgadas, por su llave y por `media_deletions`— o por su contenido, también el de la copia): rechazar u
      ocultar = «oculta»; y `sacarCopiaRevision` saca la copia de una foto que nadie ve si ese veredicto es rechazar u ocultar (antes la dejaba viva); la
      purga, cuando otra fila usa el archivo público, saca igual la copia de revisión de quien se purga por ese mismo camino. (2) El único camino es
      `devolverQuitada`: toma la fila con su predicado completo (quitada por el equipo, sin purgar, de ese negocio) `for update` y solo entonces
      `prepararVuelta` (ya privada); con el id de una foto que quitó su dueño o de otro negocio, «no_esta» y nada se escribe. (3) El guardián caza que
      se ignore lo que devuelve (las dos llamadas, fijadas) y lleva la lista cerrada de quien pone `status = 'visible'` en media; la moderación de la
      Comunidad (`acciones-confianza.ts`, `moderacion.ts`) publica solo `and rev_llave is null`. (4) «revision_sin_publicar» queda listada con su motivo
      pero no cuenta como sin explicar ni avisa (Salud dice cuántas se guardan); el barrido manda a `sacarCopiaRevision` toda copia de una foto con
      alguna fila viva. Casos L y M en revcopia9b; huerf9b, la guardada y la rechazada.
- [ ] **→ 9b** · **Despliegue de la copia de revisión bajo candado: la ventana con la app anterior (30 nov, Opus; revisión de Fable de 8f52880, M8):**
      mientras el despliegue tiene a la vez la app anterior y la nueva (segundos), la anterior saca la copia de revisión después de publicar SIN el candado
      (`despuesDePublicar` / `despuesDePersona` con `borrarObjeto`) y su capa 3 la escribe sin él: si en esa ventana una foto se publica en una y vuelve a
      juntar reportes en la otra, la carrera de antes sigue posible (la foto sin ninguna copia). Pide las dos cosas en segundos y en la misma foto; no se
      puede cerrar desde el código nuevo (la app anterior no conoce el candado). Decidir al subir: aceptarla (y mirar Sistema › Salud y las apelaciones
      de foto de esa hora) o desplegar con la capa 3 apagada unos minutos (Contenido › Auto-moderación › foto3) y volver a encenderla.
- [ ] **→ 9b** · **Barrido de huérfanas: lo que queda «sin explicar» con su fila viva (29 nov, Opus; de la línea de arriba):** el barrido no borra lo
      que ninguna fila explica, y en eso caen también dos restos que el código conoce: la copia de revisión `privado/rev/<uuid>.jpg` de una foto ya
      publicada que `despuesDePublicar` / `despuesDePersona` no lograron sacar (su borrado va con `.catch`; la fila vive, visible, con `rev_llave` nula)
      y los `n/<uuid>.*` de una foto que `moverAPrivada` (F3) pasó a `privado/o/` y no terminó de sacar (la fila vive y apunta a la privada). Salen como
      «su fila vive pero apunta a otro archivo» y avisan una vez por pasada. **La copia de revisión NO se saca sola** (revisión de Fable de 415550c, punto
      3): no es seguro. Ocultar una foto por reportes (`fotos-revision.ts`, capa 3) escribe `privado/rev/<uuid>.jpg` desde la maestra pública ANTES de
      tomar ningún candado de sus filas; un barrido que la diera por sobrante (fila visible, `rev_llave` nula) podría borrarla justo después de que la
      capa 3 la escribiera y antes de que marque las filas ocultas, y después la capa 3 saca la pública: la foto se quedaría sin ninguna copia. Para
      sacarla sola haría falta que la capa 3 tome el candado de la fila (`for update`) antes de escribir la copia privada (como hace `aVisible` al
      publicar) y que el barrido la saque bajo ese mismo candado. Decidir eso; si esos restos de `moverAPrivada` se sacan; y si el equipo puede sacar a
      mano lo sin explicar desde Sistema › Salud (hoy no hay botón: borrar lo desconocido no tiene vuelta atrás).
      _hecho (30 nov, Opus):_ la copia de revisión que sobra SÍ se saca sola: con el candado de la línea de arriba ya es seguro. `decidir` da «sobra» a la
      maestra de `privado/rev/` cuando ninguna fila viva la nombra y una viva visible muestra la foto, y TODA copia de revisión que el barrido saca (la
      que sobra y la de una foto purgada) pasa por `sacarCopiaRevision`: el candado de la copia sin esperar (si la capa 3 lo tiene, «cambio»: se mira en
      la pasada siguiente), mirando otra vez sus filas, y solo con la maestra publicada entera; si la maestra no está o es de otro tamaño, la copia es la
      única que queda: «sin explicar» con su motivo nuevo («revision_sin_maestra», con aviso). La 0259 suma a media_orphans «revision_sobra» y
      «revision_sin_maestra» (los dos checks de la 0250 sin nombre se buscan por lo que dicen y pasan a tener nombre propio). Sistema › Salud lo dice y
      la ayuda de Privacidad lo cuenta. huerf9b lo prueba con el barrido; revcopia9b G con la base y el almacén de verdad (y C: el barrido no espera a la
      capa 3 ni le quita la copia). **Sigue abierto:** (a) los `n/<uuid>.*` que `moverAPrivada` (F3) no terminó de sacar: no se tocó (no es de esta
      clase: ningún camino vuelve a escribir esa llave pública; se podría sacar con la misma regla —la fila privada con su `privado/o/` entero, ninguna
      copia viva con esa url—, pero es una decisión aparte); (b) sacar a mano lo sin explicar desde Sistema › Salud: sin botón, como estaba (borrar lo
      desconocido no tiene vuelta atrás; decisión del fundador).
      _hecho (30 nov, Opus; revisión de Fable de 8f52880):_ la copia de una foto que nadie ve ahora (quitada por su dueño o por el equipo) ya no sale
      como «otra_llave»: tiene su motivo («revision_sin_publicar», ES/EN en Sistema › Salud) y se guarda (`prepararVuelta` la usa si el equipo restaura la
      foto y su pública ya no está); la 0259 solo cambia los checks de nombre puesto por la base (`media_orphans_check…`).
- [x] **→ 9q** · **Cobros 0245: lo que dejó la revisión de Fable (29 nov, de a6998cf; sube sin esto):** (2) si el proceso se corta entre crear la verificación y mandar su aviso (`verificacionNueva`), el aviso `plan_verify`/`renta_verify_tarde` tarda hasta 15 min (la primera pasada del barrido excluye la intención con verificación viva y la segunda la toma a los 15 min sin mirar): que la segunda pasada tome también las que no tienen evento `verify_requested` aunque estén dentro de los 15 min. Notas para decidir: el cliente que dejó la tarjeta equivocada en el plan queda hasta 12 h sin poder cambiarla (la hoja no tiene «no lo voy a confirmar»; al vencer cuenta un fallo): ¿dejarle rechazar la verificación?; el tope de 100 miradas por vuelta da ~1 500 verificaciones por ciclo de 15 min (con más, cada una se mira menos seguido; confirmar y vencer no dependen de esa mirada); el plan cuyo negocio no tiene cuenta de cobro sigue contando como «tu banco rechazó» (¿fallo del cliente o texto propio?). Hecho en la misma revisión: el cierre en el acto del cobro del mes al cancelar, pausar o saltar va con `catch` (la persona no ve un error si falla; el barrido lo retoma).
      _hecho (29 nov, Opus):_ (2) la segunda pasada de `barrerCobrosFuera` toma también, primero y sin esperar `MIRAR_BANCO_MIN`, la verificación viva que sigue
      sin su marca (`AVISADA_SQL`: el evento `verify_requested` o, sin operación, notif_once «pat_verifica:<pi>»); su flujo no le pregunta a Stripe por eso
      (nació hace menos de `MIRAR_BANCO_MIN`) y manda el aviso una vez (el candado «renta-verifica:<pi>»). Y la misma clase en su otra mitad: si el proceso se
      cortaba entre el evento y el aviso, el evento decía «ya salió» y el aviso no salía nunca: ahora `verificacionNueva` manda el aviso (`avisar`, siempre con
      su llave `unaVez`) ANTES de su marca y solo la deja si el aviso quedó (plan_verify, renta_verify_tarde y, desde rentas › esperaBanco, renta_verify y
      renta_verify_cobro). din9t4 (10): cortado antes del aviso y después del aviso, en el plan, los días tarde y el patrocinio. Guardián tresDSecureEnTodos,
      alreves9n4. Las notas para decidir siguen abajo (línea nueva).
- [ ] **→ 9q** · **Cobros 0245: lo que queda por decidir de la revisión de Fable (29 nov, de la línea de arriba):** el cliente que dejó la tarjeta equivocada
      en el plan queda hasta 12 h sin poder cambiarla (la hoja no tiene «no lo voy a confirmar»; al vencer cuenta un fallo): ¿dejarle rechazar la verificación?
      (el patrocinio ya lo tiene: «No renovar» cierra la espera en el acto); el tope de 100 miradas por vuelta da ~1 500 verificaciones por ciclo de 15 min
      (con más, cada una se mira menos seguido; confirmar y vencer no dependen de esa mirada; desde 0247 entran también las renovaciones de patrocinios); el plan
      cuyo negocio no tiene cuenta de cobro sigue contando como «tu banco rechazó» (¿fallo del cliente o texto propio?). _(Esta última, decidida y hecha el
      29 nov, 0249: ver «El plan del Hogar cuenta "el negocio no tiene cuenta de cobro" como un "no" del banco».)_
- [ ] **→ 9q** · **Patrocinio 3-D Secure (0247): la ventana del despliegue (29 nov, Opus).** Mientras se despliega (o tras una vuelta atrás), la app anterior
      puede vencer un patrocinio cuya renovación espera al banco (la creó la nueva): para ella es una intención en camino; la manda otra vez sin verificación,
      Stripe contesta «authentication_required», la marca rechazada, suelta su intento y termina el patrocinio con «confirmar cada cobro». Quien la pagó tenía
      el aviso con el enlace y ya no la puede confirmar (no se cobró nada). Dura lo que dura el despliegue; la verificación que queda la cierra la app nueva al
      vencer (verificacionHuerfana). Se encuentra después: una verificación kind 'patrocinio' en «fallo» o «vencida» con su intención rechazada por
      authentication_required. Decidir en el despliegue de 9q si se mira (o se acepta).
- [ ] **→ 9q** · **Patrocinio 3-D Secure (0247): lo que se muestra mientras espera (29 nov, Opus; decisión tomada en REVISION).** Mientras la renovación
      espera al banco (hasta 12 h) el patrocinio no sale en la vitrina y, si la confirma, conserva sus fechas (empieza cuando terminó el anterior): el negocio
      pierde esas horas. Si el fundador prefiere seguir mostrándolo mientras espera (como Pro) o alargarle el período lo que esperó, es la vitrina
      (`vitrinaCategoria`, `PatrocinadosEventos`) y la fecha del período renovado (`vencerUno` / `vencerUnoEvt`).
- [x] **→ 9q** · **pat9q3ds sin su parte en pruebas/reparto.json (29 nov, Opus).** La prueba nueva del navegador va a la parte más vacía (aviso de
      repartoAsignado) hasta que `scripts/ci/repartir.mjs --regenerar` la asigne con su duración medida (otro encargo tenía scripts/ci).
      _hecho (29 nov, Opus):_ `node scripts/ci/repartir.mjs --regenerar --partes 8 --duraciones` con su duración medida (30 s, contra el build servido):
      va a la parte 3; ninguna otra prueba cambió de parte (el JSON no se tocó a mano); `--comprobar` y repartoAsignado limpios.
- [x] **→ 9q** · **Patrocinio 3-D Secure (0247): lo que dejó la revisión de Fable de 61f4aba (29 nov; «sube», arreglar antes de integrar).** (1) Un corte
      justo al cerrar una renovación no confirmada (cerrarVerif y rechazarSinCobro se confirman en sus conexiones y el proceso muere antes de que el
      vencimiento termine el patrocinio) dejaba el patrocinio vivo y vencido sin intención en camino: la vuelta siguiente anotaba otra y la cobraba fuera de
      sesión sin preguntar, y el «no se renovó» no salía. (2) Un aviso con el enlace que nunca queda volvía en cada vuelta, delante de todo, hasta 12 h
      (segunda pasada `or not AVISADA_SQL` / `order by AVISADA_SQL`; `esperaRenovacion` con `if (!d) return false`). (3) Mirar el patrocinio de un evento en
      pausa con la renovación esperando. (4) Asignar pat9q3ds en el reparto.
      _hecho (29 nov, Opus):_ (1) `patrocinio › renovRechazada`: el vencimiento (`vencerUno` y `vencerUnoEvt`), antes de nada, mira la última intención del
      patrocinio (offsession_charges_objeto_idx); si quedó rechazada con patrocinio_sin_verificar, patrocinio_banco_no, patrocinio_no_renueva o
      patrocinio_no_sigue, termina con ESE motivo y su aviso; nunca anota otra. (2) En la verificación (0247, payment_actions): `notice_tries`,
      `notice_try_at` y `notice_unsent_at`, cuidados por la base (al nacer en cero, de uno en uno, sus horas las pone ella, «ya no se manda» una vez con el
      intento que lo cierra; el disparador ahora también al insertar). `verificacionNueva` mira su turno (`AVISO_VERIF_ESPERA_MIN` = 1, 5, 15, 30 min) antes
      de mandar; el que no queda cuenta su intento; el quinto que no queda abre UNA alerta notice_stuck `verifica:<pi>` (antes de anotarlo) y ya no se manda;
      lo que no se puede armar (`esperaRenovacion` → «sin_objeto») deja su marca, sin decir que se mandó, y la misma alerta. La alerta se cierra sola al
      cerrarse la verificación (`cerrarAlertasResueltas`, verif_cerrada). `barrerCobrosFuera`: las que siguen sin su aviso van en su propia pasada, solo en su
      turno, una tanda por vuelta que cuenta dentro de `MIRAR_BANCO_TANDAS`; las que tocan por tiempo, aparte y sin nadie delante. (3) Había hueco: el
      barrido de eventos pausaba un patrocinio ya vencido con su renovación esperando (aviso «en pausa», al volver «sigue hasta» una fecha pasada) y la
      siguiente mirada cerraba la renovación diciendo «apagaste la renovación»; y si se confirmaba con el evento ya oculto, la base no dejaba crear el nuevo
      (`patrocinio_evt_evento`) y el error volvía en cada vuelta con el cobro hecho. Ahora no se pausa el que tiene su renovación en camino; dejar de esperar
      dice por qué (`forzar` «apagada» o «no_sigue»: «tu negocio/evento dejó de estar publicado antes de que se confirmara con tu banco y no se cobró
      nada», también en el panel y en el Super Admin); la confirmada con el evento oculto no se aplica (`noCabe` con patrocinio_evt_evento,
      `EVT_NO_APLICA`, offsession_unapplied una vez). (4) Arriba. Guardián tresDSecureEnTodos (bloque nuevo), alreves9n4 250/250; din9t4 (12, 13) y
      sqldin9b-patrocinio (3), comprobados también al revés (sin cada arreglo, su caso sale rojo).
- [ ] **→ 9q** · **La misma clase del corte (1) en el plan del Hogar (29 nov, Opus, al cerrar la revisión de 61f4aba; sube sin esto).** En
      `planes › terminarCobroPlan`, el «no» del banco de un mes que esperaba al cliente va en dos pasos sin transacción común: `rechazarSinCobro` (su
      conexión) y después `rechazoPlan` (cuenta el fallo, pone el día del reintento y avisa plan_sin_verificar). Si el proceso se corta entre los dos, el plan
      sigue activo sin el fallo contado ni el reintento: el siguiente barrido anota otra intención para el mismo mes y la cobra fuera de sesión en el acto (no
      a los 2 días), y el aviso no sale. Como el plan reintenta por diseño, es de tiempo y de aviso más que de cobrar lo que no se debía; arreglo probable:
      que `rechazoPlan` se aplique una vez por intención (por su evento payment_failed con la intención) y el barrido lo aplique si falta. Revisar también los
      días tarde (`tardeSinCobrar` después de `rechazarSinCobro`): ahí no se vuelve a anotar, pero el aviso y el renglón se pierden.
      _hecho (29 nov, Opus):_ por clase («lo que un "no" de un cobro fuera de sesión deja en su flujo se aplica en un paso aparte, después de rechazar la
      intención»), migración **0249**, como el «cambia la tarjeta» de 0232: `offsession_charges.fail_step` 'owed' entra en la MISMA sentencia que rechaza la
      intención por un «no» (`cobro-fuera › terminarCobro`, `rechazarSinCobro`, `terminarVieja` «consulta_fallido»; criterio único `DEBE_FALLO_SQL`: el plan y
      los días tarde / «un día más» de una renta; lo soltado sin mandar, lo devuelto y lo que nunca llegó no deben nada) y la base lo impone
      (`offsession_charges_fallo`: solo con pending → failed, después solo done o skipped, su hora la pone ella). Lo aplica UNA vez su flujo, con la intención
      tomada (`tomarFallo`, for update) en la transacción de lo que hace (`cerrarFallo`): `planes › falloPlan` (reemplaza a `rechazoPlan`; el plan y después la
      intención; el fallo, el reintento o la pausa, el renglón con la intención, las visitas que se quitan y el aviso anotado (0251: `aplicarFallo`, con la
      llave `plan_fallo:<intención>`, mandado después por `avisarFallo`; si se corta en medio, `barrerCobrosFuera`); si el plan ya no esperaba ese mes o la tarjeta de la intención ya no es la del plan, se salta) y `rentas › falloRenta` (reemplaza a
      `tardeSinCobrar`: los días tarde «sin cobrar» con late_cents a 0, su renglón y sus avisos con la llave `renta_tarde_fallo:<intención>`; el renglón de
      «un día más»). Quien rechazó la intención lo aplica justo después; si el proceso se corta en medio, `cobrarPeriodo` lo aplica ANTES de anotar otra
      (`fallosDebidos`: nunca cobra el mes en el acto) y `barrerCobrosFuera`, pasada la gracia (`GRACIA_DEPOSITO_MIN`), lo de todos. De paso se cerró el
      doble renglón de dos «no» a la vez (el toque y el barrido, «ya rechazado») en «un día más» y los días tarde, y el doble fallo del plan en la misma
      carrera. Guardián `falloUnaVez`; al revés `alrevesFalloUnaVez` (19 casos de esta clase); din9t4 (11.1–11.8): cortado después del «no» del banco y del
      que no se confirmó, tres a la vez, el tercero con la pausa, la tarjeta ya cambiada, los días tarde de los dos «no», «un día más» y la base; sin el
      arreglo de `cobrarPeriodo`, din9t4 sale roja (el plan anota otra intención y cobra). Nada que ver en la app.
- [ ] **→ 9q** · **0249: lo que queda (29 nov, Opus, al hacer «la misma clase del corte (1)» y el negocio sin cuenta de cobro; sube sin esto).** (1) _Hecho
      (29 nov, Opus, revisión de Fable de 7e9b28f, migración **0251**): el aviso del «no» (`falloPlan`, `falloRenta`) y los de la espera y el seguir
      (`esperaCuenta`, `siguePorCuenta`) ya no salen antes de decidir con lo leído sin candado: se decide dentro de la transacción, con el plan (o la
      intención) tomado, y los avisos, anotados en ella (`offsession_charges` 'applied' + `fail_notice`; `plan_subscriptions.notice_owed`), salen después con
      lo que de verdad se aplicó; si el proceso se corta entre confirmar y avisar, los manda el barrido una vez (`barrerCobrosFuera › avisarFallo`; el del
      plan, `TOCA_PLAN` + `avisosPlan`); uno que no queda se reintenta en cada vuelta y, pasadas 24 h, la alerta `notice_stuck` (`fallo:<intención>`,
      `espera:<plan>`). Y `TOCA_PLAN` toma el plan que espera solo con lo que acepta `cuentaDe` (el modo de la pasarela: no apagada y una cuenta de ese modo).
      din9t4 (11.10–11.12), guardianes `falloUnaVez` y `planSinCuentaNoEsDelBanco`, alrevesFalloUnaVez._ Queda: el aviso que no queda se reintenta cada minuto
      hasta las 24 h (sin espaciar, como sí hacen los de la 0236). _Hecho (29 nov, Opus, migración **0253**): como el «cambia la tarjeta» de la 0236, cada
      intento que no quedó se cuenta una vez (`offsession_charges.fail_notice_tries`; `plan_subscriptions.notice_tries`) y en la misma sentencia queda su
      próximo turno (`fail_notice_next_at` / `notice_next_at`): `cobro-fuera › AVISO_FALLO_ESPERA_MIN` (1, 5, 15 y 30 min, después cada 30), nunca más allá
      de las 24 h desde que se aplicó (ese último turno es el de la alerta `notice_stuck`, a la misma hora que antes). `avisarFallo` y `avisosPlan` miran su
      turno antes de mandar (nadie manda fuera de él: el barrido, el flujo que llega tarde, abrir el plan) y el barrido de los cobros y `TOCA_PLAN` solo
      toman lo que está en su turno. La base (0253) solo deja contar de uno en uno, con su turno, mientras hay avisos debidos, y deja los intentos en cero con
      avisos nuevos (disparador nuevo `plan_subscriptions_aviso`). din9t4 (12) con 22 casos (también al revés: con el código de antes, 19 rojos); guardián
      `avisoFalloEspaciado` (la clase: toda función que manda avisos debidos con `mandarAvisos`) y sus 19 casos en alrevesFalloUnaVez; ayuda en
      admin-conciliacion (ES/EN)._ (2) La ventana del despliegue: la app anterior sigue aplicando el
      «no» en dos pasos (sus intenciones quedan sin fail_step y la nueva no las toca) y sigue contando el negocio sin cuenta como un «no»; si reanuda o
      cambia la tarjeta de un plan que espera, vuelve a activo y la nueva lo vuelve a poner a esperar sin repetir avisos. (3) La alerta account_missing es una
      por negocio mientras haya planes esperando: si el equipo la marca resuelta y el negocio sigue sin cuenta, el siguiente plan que empieza a esperar abre
      otra. (4) Con la tarjeta de la plataforma apagada (producción sin la llave de Stripe) el plan no espera ni cuenta nada: sigue con sus visitas y su
      cobro queda pendiente hasta que vuelva (es de la plataforma, no del negocio); decidir si eso merece su propia alerta.
      (5) Revisión de Fable de d69ef71 (29 nov; aprobado, sube sin esto): la 0251 cambia el check de `offsession_charges` con `drop` + `add … not valid` +
      `validate` en la misma transacción: el candado exclusivo de la tabla dura hasta el commit y `validate` la recorre entera dentro. Hoy es chica (nada
      en producción; el `statement_timeout` de 60 s la hace fallar en vez de colgarse); a escala va en dos migraciones (el `add … not valid` en una y el
      `validate` en otra), como lo anotado para la 0236. (6) Dos planes del mismo negocio que empiezan a esperar a la vez pueden abrir dos alertas
      `account_missing` (la comprobación «¿hay una abierta?» de `avisosPlan` no lleva candado y cada alerta tiene su sujeto): una de más para el equipo,
      ningún dinero; ya pasaba en 7e9b28f. (7) Un plan cancelado con `notice_owed` sin vaciar se queda así (`TOCA_PLAN` no toma cancelados): sus avisos de una
      espera que ya no importa no salen (bien), pero la fila sigue en el índice parcial. (8) La vuelta atrás a la app de la 0249 busca `owed` y no toma las
      `applied`: sus avisos pendientes no saldrían (lo dice el `-- compatible:` de la 0251).
- [ ] **→ 9q** · **0253: lo que queda del aviso espaciado (29 nov, Opus; sube sin esto):** (1) la ventana del despliegue y una vuelta atrás: la app
      anterior no mira el turno y sigue reintentando cada minuto (lo dice el `-- compatible:` de la 0253); nada se rompe, solo vuelve el ruido. (2) Mientras
      un aviso de lo aplicado o de la espera no queda, el equipo no lo ve en ningún lado hasta la alerta de las 24 h (la tarea del barrido no sale roja,
      como antes de la 0253; el «cambia la tarjeta» de la 0236 sí la pone roja en cada reintento): decidir si merece una señal antes (Sistema › Tareas o un
      contador en Conciliación). (3) La prueba con la base de la espera creciente es del plan del Hogar (din9t4 (12)); los días tarde de una renta pasan por
      la misma `avisarFallo` (lo mira el guardián `avisoFalloEspaciado`), sin un caso propio con la base.

- [x] **→ 9b** · **Una prueba que cita una migración renumerada (29 nov, revisión de Fable de 1db75d7):** la migración del aviso después del plan del Hogar
      pasó de 0250 a 0251 (la 0250 es la de huérfanas del almacén) y `alrevesFalloUnaVez` siguió leyendo el nombre viejo: reventaba con ENOENT antes de su
      primer caso, mientras los guardianes ya veían la 0251.
      _hecho (29 nov):_ la ruta, al día; guardián `migracionRenumerada` (código, pruebas, scripts, infra y el CI que citan una migración por un nombre que no
      existe mientras el mismo nombre existe con otro número; los comentarios no cuentan; la semilla de pruebas tiene su propia numeración); al revés
      `alrevesMigrRenumerada` (7: la prueba al revés real, el guardián que no mira la carpeta, una e2e, la app y un script con el nombre viejo, y dos
      archivos limpios que no deben fallar).

- [x] **→ 9b** · **`subir.mjs`: la prueba que no cabe en el tope local queda solo para el CI, sin cancelar su corrida (29 nov):** dos veces ese día `--dirigida` cortó todo con SIGINT («pasaron del tope») y canceló la corrida del CI porque `alreves9bfusion` tardó ~13 min aquí (786 s cuando se cortó) y `reparto-alreves.json` decía 168 s; además la herramienta solo leía `reparto.json` y las pruebas al revés contaban 60 s.
      _hecho (29 nov, Sonnet):_ `duracionesEn` lee también `reparto-alreves.json`; la duración LOCAL medida de cada prueba se guarda tras cada corrida local en `$PRUEBAS_SALIDA/duraciones-locales.json` (fuera del repo; `anotarDuracionesLocales`, sale de las líneas «✓ prueba n ✓ s s» del corredor) y manda sobre la del CI (`duracionesParaLocal`); `antesDeLanzar` y `--local` eligen con `recortarLocal` y dicen una línea `SOLO EN EL CI (no cabe en el tope local: ~N s): <prueba>` por cada una que no cabe (no se arranca, no cancela el CI; si ninguna cabe, «NO HAY … todo queda para el CI» y el CI sale igual); lo que sí cabe corre y, si sale roja, cancela como siempre. Estimación mala: el tope corta como hoy (el FALTA dice cuál iba corriendo y «llevaba al menos N s») y `correrCorredor` devuelve `medidas` y `cortada`, que se anotan para la próxima. **Duración medida de `alreves9bfusion` (base propia, sin otra carga): 140 casos, 296 s la suite sola; con las dos pasadas reales de guardianes del carril (140 s + 128 s), 564 s (9 min)**; puesta en `pruebas/reparto-alreves.json` con `repartir.mjs --alreves` (antes 168; las seis partes «al revés» quedan en 401–402 s cada una). Casos nuevos en `subir.mjs --casos` (no cabe → solo CI sin cancelar; ninguna cabe; cabe → corre; roja → cancela; duraciones locales por nombre fuera del repo; medidas del corredor; estimación mala → se corta y se anota; anotar tras verde), guardián `subidaConHerramienta` ampliado y 12 mutaciones nuevas en `alrevesSubir`. Sin tocar: el workflow, `alreves9bfusion` ni `fusion9b`. Abierto: las dos pasadas de guardianes del carril al revés cuestan ~270 s aquí y `carrilAlReves` sigue en 150 s (la estimación de una al revés queda ~2 min corta; el tope de 15 min lo absorbe, y una cortada se anota).

- [x] **→ 9b** · **La base que rompe un «al revés» cortado a mitad quedaba rota (29 nov):** el tope de `subir.mjs` cortó `alreves9bfusion` a mitad de un
      caso de la base y `follows_comunidad` quedó sin la 0244 en la base compartida; después `fusion9b` salió 134/137 sin que nada dijera por qué (el
      «finally» que la devuelve no corre si el proceso muere por una señal, y un manejador no sirve en una suite sincrónica). Y `alreves9u2` quitaba y
      ponía su check en cada pasada de `textos.cjs`.
      _hecho (29 nov, Opus):_ `pruebas/lib/base-rota.cjs`: la suite deja ANTES de romper una marca fuera del repo con lo que la devuelve (migraciones y/o
      SQL) y su pid; la quita al devolverla. Si muere, la propia suite al empezar y su prueba (`fusion9b`, `nota9u2`) la devuelven y lo dicen; no la de
      una suite viva (sería curar el defecto antes de mirarlo). En el modo de solo textos `psql` no hace nada. Probado: base rota sin marca → 134/137; con
      la marca → «la devolví» y 137/137. Guardián `alrevesDevuelveLaBase`; 11 casos al revés en `alrevesSeguro`.
- [x] **→ 9b** · **`alreves9bfusion` no termina en el tope local de 25 min del corredor con la máquina cargada (29 nov):** 133–135 casos cazados y ninguno
      sin cazar cuando se corta; la mayor parte del tiempo son ~140 casos de guardián, cada uno un `node guardianes/run.mjs --solo` (~10 s con carga). En el
      CI corre en su parte y pasa. Arreglo probable: correr los casos de guardián de la suite en un solo proceso (cargar el guardián una vez) o partirla.
      _hecho (29 nov, Sonnet):_ `alreves9bfusion` 612 s → 165 s en la misma máquina, con otras sesiones usándola (la corrida con las dos pasadas reales de guardianes
      del corredor, de 15 min 27 s a 7 min 35 s con las otras dos suites). Dos causas, no una. (1) Los ~125 casos de guardián pagaban el arranque de
      `guardianes/run.mjs` cada uno: ahora cada guardián tiene UN proceso (`--solo X --servir <carpeta>`, solo para esto) que repite su pasada por dos tuberías
      con nombre (`pruebas/lib/guardian-lote.cjs`; la suite sigue siendo quien escribe y quita el defecto, con el diario del corredor). Cada pasada es de verdad:
      vuelve a listar el árbol, vacía la caché de lecturas y los índices de migraciones de la pasada anterior y no guarda veredicto; el caso cuenta como cazado solo
      con el renglón `[X]` de su guardián, como antes. Medido: las 173 líneas ✓ de la suite salen idénticas a las de antes, caso por caso. En el modo de solo
      textos (`textos.cjs`) y la base rota (`base-rota.cjs`) no cambia nada. (2) Lo más caro eran los ~48 casos de `fusion9b`: pedía una cuenta tras otra un teléfono
      libre con un `docker exec` cada una (~50 por corrida); ahora `telefonosLibres` los saca de 50 en 50 con una sola consulta y por el `psql` del equipo (45 ms
      en vez de 140; si no hay `psql`, el contenedor): `fusion9b --solo 2b` de ~6,5 s a ~4 s. En una máquina cargada el arranque de los guardianes pesaba hasta
      10 s por caso: ahí la ganancia es mayor que la medida aquí (~40 s de ~125 casos sin carga).
      Revisión de Fable: los procesos se arrancan ANTES de sembrar ningún defecto (`LOTE.preparar`, que exige verde con el árbol limpio; `correrGuardian` no arranca
      nunca) y `--servir` se niega con los guardianes que cargan estado al arrancar (CMS, SUBIR, BATERIA); si no, un proceso arrancado con el defecto del primer caso daba
      «cazados» en falso los siguientes. Guardián `guardianLoteSePrepara`; al revés `alreves9blote` (guardián de juguete: con preparar el segundo defecto sale «no cazado»).
- [x] **→ 9b** · **La base local compartida se llena de teléfonos 570555 (29 nov):** tras un día de corridas había 9 884 de 10 000 números ocupados y
      `din9t4` («no queda un teléfono 570-555 libre») y `fusion9b` (llave única del teléfono) fallaban por eso, no por el código. Se recreó la base
      (`base.sh` con el contenedor y su volumen nuevos). Arreglo probable: que `telefonoLibre` avise al 90 % con la orden para recrearla, o que las pruebas
      que crean cuentas las dejen en estado y reusen números de cuentas de prueba borradas.
      _hecho (29 nov, Sonnet):_ `pruebas/lib/telefono-libre.cjs` es ahora EL generador (las 10 pruebas y `alt-fin` que armaban su propio `telNuevo` con el mismo bucle de
      400 intentos al azar lo piden de ahí; guardián `telefonoPruebaAvisaLlena` lo exige). (a) Al pasar del 90 % ocupado (9 000 de 10 000) avisa una vez por proceso
      con la orden exacta que recrea la base (`docker rm -f <base> && docker volume rm <base>-data && <variables PRUEBAS_*> bash pruebas/servir/base.sh`; `negocio-nuevo.cjs`
      también). (b) El error final «no queda un teléfono 570-555 libre» trae cuántos hay ocupados y la misma orden. (c) Ya no falla con la base casi llena: una
      consulta saca los libres desde un punto al azar (antes 400 intentos al azar: con 9 884 ocupados fallaba el 0,8 % de las veces y din9t4/fusion9b cayeron);
      solo falla cuando de verdad no queda ninguno. Probado con la base llena de 9 991 y de 10 000. Reusar números: **no hace falta tocar nada**: la purga
      y la fusión dejan `users.phone` vacío (0134, D5) y la llave única (0006) solo cuenta los que hay, así que esos números ya salen libres; las cuentas con
      el borrado pedido (30 días) y las vivas conservan el suyo y no se pueden reusar. No se borra ni se purga nada para liberar números (regla 12: nada se
      borra). Al revés: `alreves9btel` (más de 20 casos: umbral, una sola vez, la orden en el aviso y en el error, el aviso de telefonoLibre/telefonosLibres/telNuevo/telLibre,
      un generador propio en una prueba) más el aviso de verdad en un proceso aparte.
- [x] **→ 9b** · **El corredor y la subida no miraban el disco: ENOSPC tras 130 s de guardianes y con la corrida del CI ya lanzada (29 nov):** `subir.mjs --dirigida`
      lanzó `pruebas/correr.mjs`, que hizo su pasada de guardianes y cayó con «arbol-inicio: ENOSPC … copyfile» al copiar el árbol de referencia a
      `/tmp/tolatino-alreves-ref-*` (900 MB libres; la copia de la copia principal ocupa ~950 MB por `infra/pruebas/demos`, que está fuera de git pero dentro de la
      huella). Ninguna prueba corrió y `subir.mjs` canceló la corrida del CI: ~5 min perdidos sin saber antes que faltaba disco.
      _hecho (29 nov, Sonnet):_ `pruebas/lib/disco.cjs`. (a) Antes de lanzar nada, `pruebas/correr.mjs` (antes de crear la salida, el candado, la primera pasada de guardianes
      y servir; sale con 2) y la parte local de `subir.mjs` (`antesDeLanzar`, antes de lanzar la corrida del CI y de correr nada; `decidirSubida`, antes de tipos,
      guardianes y textos; `--local`) miran el libre del tmpdir y de `$PRUEBAS_SALIDA` con `fs.statfsSync` (Node ≥ 18.15) y, si no hay, `df -Pk`; si falta, se
      niegan. El mínimo es medido: tmpdir = lo que ocupa la copia del árbol (estimado en cada corrida con la misma lista que la huella, bloques de 4 KiB: 949 MB en la
      copia principal, 76 MB en un worktree limpio) + 512 MB de margen (huella.json ~1 MB, diario, carpetas temporales de las suites, salida de las pasadas de
      guardianes, y lo que otras sesiones gastan en la misma máquina mientras corre); salida = 256 MB (una corrida completa deja ~3 MB en `res/`; lo que crece al lado,
      `consultas-ejecutadas.jsonl` ~100 MB, `build.log`, capturas, cabe con el doble); en el mismo disco se suman (1 717 MB en la copia principal con el carril al
      revés; 768 MB sin copia). (b) El mensaje dice qué ocupa espacio y las órdenes exactas, sin borrar nada: las copias viejas de `/tmp/tolatino-alreves-ref-*` y
      `/tmp/tolatino-alparar-*` (con su tamaño y si hay proceso vivo), `docker rm -v <nombre> && docker volume rm <nombre>-data` de los `tlprueba-*` parados que
      encuentra, y `git worktree remove <carpeta> && git branch -d <rama>` de los worktrees de `.claude/worktrees` ya unidos a `origin/main`. (c) `node pruebas/correr.mjs
      --limpiar` borra SOLO copias de referencia sin corredor vivo (cada copia lleva ahora el pid de su corredor; sin pid, solo si tiene más de 12 h; las que tienen
      «apartados» no) y carpetas «alparar» de hace más de 1 h, con nombre exacto y solo carpetas reales; dice lo que borró y lo que dejó, y nunca toca bases, volúmenes ni
      worktrees. (d) La copia de referencia se quita SIEMPRE al terminar (bien o mal; también la copia a medias si `ARBOL.copiar` cae con ENOSPC): dejarla llenaría más un disco que ya falló y lo nuevo
      de una suite ya queda en «apartados». Solo si tiene «apartados» se conserva, y entonces dice que `--limpiar` NO la toca y la orden exacta con la ruta entre comillas.
      El espacio simulado solo puede quitar (el menor entre lo real y lo simulado) y la línea dice «(simulado)»; tipos, guardianes y textos de la subida no piden el sitio de la salida;
      en `antesDeLanzar` el disco se mira tras quitar las de punta a punta sin servidor y antes de lanzar el CI; no se sugiere quitar un worktree con la cabeza de `origin/main`. Para probarlo sin llenar el disco:
      `PRUEBAS_DISCO_LIBRE_SIMULADO_MB=<n>` (el mensaje dice que es simulado) o `libre` inyectable. Guardián `discoLibreAntesDeEmpezar` (el libre se mide con statfs y df; el
      mínimo no baja de 512 + 256 MB; la copia se estima, no es una cifra; `--limpiar` no lanza programas; el mensaje trae las órdenes; el orden en el corredor y en la
      subida); al revés `alreves9bdisco` (37 defectos, cada uno con su renglón, y seis comprobaciones de verdad que también caen con el defecto que les toca: el límite
      exacto, el corredor con poco disco simulado sin crear la salida, `--limpiar` en un tmpdir de juguete, el cierre de la copia, y `subir` con poco disco). 12 casos nuevos
      en `subir.mjs --casos`.
- [ ] **→ 9b** · **com5c roja desde el 2 dic: buscaba «Héctor» en TODA la página de mensajes de escritorio (2 dic, corridas 46819799479, 46925305029, 46965775784):** la causa no era un hilo ni una prueba vecina: en escritorio `/comunidad/mensajes` lleva en la columna lateral la «Tabla del barrio» del mes, y al empezar diciembre «Héctor V.» (un vecino de la semilla, `+15705557008`) entró al top 5 con 198 pts; `noContiene(ap, 'Héctor')` lo tomó por la conversación bloqueada (reproducido en una base limpia: A no tenía ningún hilo con texto salvo el cerrado con B). Por eso pasaba en noviembre con el mismo commit 7ae8267 y falló con el cambio de mes. Arreglo: com5c comprueba ahora `sinConversacionCon(p, nombre)`, solo sobre las filas «Mensajes · conversación» (A y la lista de B), sin aflojar nada. La clase («nombre buscado en toda una página que lleva la Tabla del barrio, el top del mes u otro bloque que cambia con la fecha») queda sin guardián automático; las demás e2e que la rozan (com5f:201 `includes('Héctor V.')` sobre la Tabla, beta8f:357 `includes('Yaritza')` en Testers, com5c:227 y :234 con `noContiene(…, 'Yaritza')` en teléfono, donde no hay columna lateral) hoy no fallan. Pendiente: guardián que marque en `pruebas/e2e` un `noContiene`/`includes` de un nombre propio sobre una página de `/comunidad` en escritorio sin acotar a un elemento (hacerlo con la ronda de higiene de pruebas de 9b).
- [ ] **→ 9b** · **Los mensajes que devuelven las acciones del Super Admin salían solo en español (30 nov):** `setToast(r.mensaje)` los mostraba tal cual, así que con el Super Admin en inglés salían en español. _hecho (30 nov, Sonnet):_ 277 mensajes de `apps/web/app/admin/*.ts` (propiedades `mensaje`, `msg`, `error` y `err`: 156 literales sueltos y el resto en plantillas con `${…}` y ternarios; 24 archivos de `app/admin`, más 5 pruebas al revés ajustadas al texto nuevo) pasaron a `E2("español idéntico", "English")`, con un `await idioma()` por llamada (los helpers de módulo `SIN`, `sinRol` y `fin` ahora son funciones async); el inglés reutiliza el de las cadenas que ya existían («Tu rol no decide sobre dinero.», «Listo. Quedó en la auditoría.»…). `apps/web/lib/cms-cadenas-e2.json` regenerado con `node scripts/cms/extraer.mjs` (el mismo par es una sola cadena del CMS en todo el Super Admin). Guardián `mensajesAdminEnDosIdiomas` (en `.ts` de `apps/web/app/admin`, sin comentarios: ninguna propiedad `mensaje`/`msg`/`error`/`err` con un literal que empiece en mayúscula o «¿»/«¡» fuera de `E2(…)`/`dosIdiomas(…)`; un `{ es, en }` ya cuenta como los dos idiomas) y su al revés `alrevesMensajesAdmin` (literal suelto, plantilla, ternario, `error:` y `err:`, más dos controles que no deben caer). **Segunda ronda de `app/admin` — _hecho (30 nov, Sonnet):_** los textos que NO van en una propiedad con nombre: 709 pasaron a `E2("español idéntico", "English")` (un grep de `return "Texto."` y `no("Texto.")` daba 559; el recorrido por fichas del guardián halló 603 con los ternarios, las plantillas y los cuerpos de flecha, y otros 106 textos de éxito que se pasan a `hacer(…, "Texto.")`/`soloAdmin(…)`; por archivo: `acciones-negocios.ts` 151, `acciones-catalogo.ts` 149, `acciones-colas.ts` 133, `acciones-gam.ts` 93, `acciones-usuarios.ts` 70, `acciones-confianza.ts` 50, `acciones-comunidad.ts` 20, `acciones-contenido.ts` 16, `acciones-eventos.ts` 10, `acciones-hoy.ts` 6, `acciones-planes.ts` 5, `acciones-repartidores.ts` 4, `acciones.ts` 2), con un `const es = (await idioma()) !== "en", E2 = …` al inicio de cada función (antes iba después de las primeras validaciones) y `E2` de parámetro en los ayudantes que no son async (`dosNombres`, `sancionValida`); de paso, `gamRenombrar` no usaba el idioma de quien mira (su parámetro `es` era el nombre en español y tapaba la bandera: sus mensajes salían siempre en español). `cms-cadenas-e2.json` regenerado. Guardián `mensajesAdminTextosSueltos` (con su ayudante `textosSueltosEnAdmin` en `guardianes/run.mjs`): en los `.ts` de `app/admin` ningún `return` con un literal de texto (suelto, plantilla o ternario), ninguna llamada a un ayudante de error con un solo literal (`no(…)`, `mal(…)` o cualquier `const x = (m: string) => ({ ok: false, mensaje: m })` del archivo), ningún texto de éxito suelto en `hacer(…, "…")`/`soloAdmin(…)` y ningún cuerpo de flecha que sea un literal, fuera de `E2(…)`; un literal es texto si empieza en mayúscula o «¿»/«¡» y tiene espacios o termina en `.!?:…`: los códigos en minúscula, las claves (`"ok"`), el SQL dentro de una llamada y los ayudantes con el par `(es, en)` no caen; piso: `no(E2(…))` en al menos 8 archivos y al menos 300 `E2` en esas posiciones. Al revés: `alrevesMensajesAdmin` ahora con 18 casos (11 nuevos: `return` literal, plantilla y ternario; `no("…")` suelto y en un ternario; el éxito de `hacer`; la flecha; un ayudante de error propio del archivo; y 3 controles que no caen). 11 pruebas al revés y 4 guardianes (`copiaRevisionBajoCandado`, `fotosAdjuntarTodoONada`, `portadaCategoriaDelEquipo`, `mosaicosCategoriaDelEquipo`) que buscaban el texto español en el código se ajustaron al texto nuevo. **Falta (segunda parte, `lib/`):** (1) los mensajes de `apps/web/lib/**` que el Super Admin muestra por `r.msg`: 316 literales sueltos y 32 plantillas con `mensaje|msg|error|err:` en 39 archivos (más: `lib/compa/admin-compa.ts` 26, `repartidor-admin.ts` 23, `dinero-alertas.ts` 21, `beta.ts` 21, `tiendas/tuberia.ts` 17, `tiendas/llavero.ts` 15, `legal.ts` 15, `disputas.ts` 15), sin contar los 223 que ya son pares `{ es, en }`; ahí hay que mirar cuáles llegan al Super Admin y pasar a `{ es, en }` o recibir `E2`, y extender el guardián a `lib/`. Lo que queda del Super Admin en español, también de `lib/`: `{ ok: false, mensaje: r.msg.es }` de `acciones-planes.ts` y `return d.msg.es` de `acciones-colas.ts` (el texto viene de `lib/` solo en español: es parte de (1)).
- [ ] **→ 9b** · **Fusión 0264: menores de la revisión (2 dic).** (1) Signo visible distinto del que cuenta: si el voto de otra persona del mismo teléfono cuenta y el de la persona está callado, cambiar de signo cambia su fila pero sigue contando el otro (sin doble conteo; anotarlo en la ayuda). (2) `pts_primera_rec_otra_vez` comprueba `rev` antes del candado `pts:<uid>`: hoy lo cubre el candado de la referencia que toma quien llama y el índice único; tomar el candado dentro o dejarlo escrito. (3) `reverses_id` de la vuelta apunta a un reverso de otra cuenta de la persona: mirar que historial y exportación de puntos no asuman misma cuenta. (4) La vuelta respeta el tope diario (`least(50, tope - hoy)`), igual que `pts_sumar`.
- [ ] **→ 9b** · **Pruebas que tocan la pantalla en cuanto cambia la base (3 dic, CI 47112016905, main c23f6f7):** svc4h2, tra4w y compa7e cayeron dos veces
      porque la precarga de 4ec081e ponía una ruta de Playwright en cada contexto (el navegador paraba TODA petición y la caché se apagaba: la pantalla
      mostraba lo guardado 50–80 ms después de la base, antes ~5 ms). _Hecho (3 dic):_ en Chromium la precarga para solo las imágenes (sesión del protocolo,
      `Fetch.enable` con `resourceType: Image`); medido otra vez ~5 ms; las tres en verde; fotosfuera9t comprueba que la caché sigue encendida; guardián
      `pruebasSinFotosDeInternet` ampliado y su al revés (42). **Queda:** (1) la carrera sigue dentro de esas pruebas (esperan la base y tocan antes de que
      la pantalla lo muestre: el interruptor manda otra vez el valor viejo; el clic sobre «Preguntar» empieza con el botón todavía apagado y no se da en 30 s aunque el botón se encienda: causa exacta sin cerrar); hoy la gana la pantalla
      por ~5 ms, en un corredor más lento puede volver. Hacer que esperen la pantalla (el `aria-checked` del interruptor, el botón habilitado) y buscar la
      misma forma en las demás (`espera(() => sql(...))` seguido de un toque sobre el mismo control). (2) En WebKit (dispositivos iPhone) la precarga sigue
      con la ruta de Playwright (WebKit no tiene ese protocolo): las mismas pruebas pueden caer ahí por lo mismo.
- [x] **→ 9b** · **fich8i dependía de internet (3 dic, CI 47112016905):** «Lo que te toca» › 8-0 preguntaba a https://pruebas.tolatino.com si contesta;
      ese día quedó detrás de Cloudflare con HTTPS y la prueba («sin HTTPS») cayó dos veces. _Hecho (3 dic):_ `URL_DOMINIO_PRUEBAS` en
      lib/tiendas/direcciones.ts (TIENDAS_DOMINIO_URL solo fuera de producción, prohibida en producción), servir.sh la apunta a un puerto local donde nadie
      escucha y fich8i exige ECONNREFUSED. Guardián `servidorSinInternetEnPruebas`; al revés en alreves8h (8 casos).
- [ ] **→ 9b** · **Artefactos sin el intento en el nombre (3 dic, revisión del punto 5 de `subir.mjs`):** el reintento de red (`rerun-failed-jobs`)
      vuelve a correr los trabajos rojos con los mismos nombres de artefacto; un intento 2 tras un trabajo que llegó a subir su artefacto choca por
      nombre. No se tocó; mirarlo en el primer reintento real (y, si choca, poner el intento en el nombre del artefacto en ci.yml).

## Repartidor independiente, Envíos y Mandao (decisión AZ, 3 dic) — bloque 9w
_Plan: `docs/diseno/plan/repartidor-envios-mandao.md` (§0 las piezas, §8 los bloques). Una línea por pieza; el destino es el bloque que la
cierra, y la línea dice qué otros bloques la completan. Todo nace en el sandbox con su interruptor apagado de fábrica; en 9w-12 cada línea queda
hecha o apagada por su interruptor con la decisión del fundador._
- [ ] **→ 9b** · **`correrYBuscar` puede tardar ~16 min con la API de GitHub colgada y el cerrojo de `subir.mjs` se da por muerto a los 10 (4 dic, revisión de B):** otra subida podría tomar el cerrojo mientras la primera sigue viva. Arreglo: renovar la huella del cerrojo en cada espera larga o subir el plazo por encima del peor caso medido.
- [ ] **→ 9w-1** · **Repartidor independiente de To'Latino (§0 #1):** la misma app del Repartidor recibe de los negocios donde la persona es fija y
      de To'Latino como independiente (por entrega + por milla; tarifas del Super Admin); puede ser las dos cosas y prende o apaga de quién recibe.
      Base en 9w-1 (persona, fuentes, términos, tarifas versionadas, cotización del servidor con millas de OSRM); la completan 9w-7 y 9w-8 (app),
      9w-9 (Super Admin › Tarifas) y 9w-10 (invitación con términos en el panel, espera diseño).
- [ ] **→ 9w-2** · **Dinero del independiente (§0 #1):** libro solo inserción, saldo derivado, cuentas Express de personas, cargos y transferencias
      separadas, retener y cobrar por tramo, propina 100 % suya (sin comisión ni cargo), pago del lunes, «Cobrar ahora», pago fallido, pausa con
      motivo y conciliación. Necesita Paquete AZ #3 (Stripe: Instant Payouts y formularios de impuestos) para lo real; el simulador alcanza para
      construir. Preguntas A-59 y C-13 a C-16.
- [ ] **→ 9w-4** · **Envíos (§0 #2):** cualquier negocio (también el que no hace delivery) manda algo a un cliente, lo recoge o hace ida y vuelta;
      tramos, códigos y pruebas por tramo, link de la otra persona (solo hash, vence, una acción, atado al primer dispositivo), prohibidos y valor
      declarado en el servidor. Base hecha en 9w-3 (migración 0270, `apps/web/lib/reparto-envios.ts`, e2e `env9w3`, al revés
      `alrevesTramos`); la completan 9w-4 (despacho) y 9w-10 (panel del negocio, **espera diseño**). Pregunta A-57.
- [ ] **→ 9w-11** · **Mandao (§0 #3):** de persona a persona (mandar, traer, entre dos personas), con vuelta y fijo cada semana; paga quien lo pide.
      Base hecha en 9w-3 y despacho en 9w-4; 9w-11 hace la app de quien pide, el link y el seguimiento (diseño R-002), con El Compa que solo prellena.
      Pregunta A-57.
- [ ] **→ 9w-6** · **Llamar con número oculto (§0 #4):** Telnyx Voice, solo con el tramo activo, nadie ve el número del otro, sin grabar; sin Telnyx
      o con el interruptor apagado el botón no aparece y nunca se cae al número real. Necesita Paquete AZ #1; antes, el simulador. Es la línea
      «Llamada y mensaje enmascarados» de «Repartidor (bloque 2l)», aquí por pieza. Pregunta A-58.
- [ ] **→ 9w-5** · **Papeles del independiente (§0 #5):** licencia y seguro del carro con vencimiento (aviso a 30, 7 y 1 día; pausa sola al vencer),
      verificación de antecedentes (servicio pagado nuevo; recomendado Checkr) con aviso FCRA por separado, consentimiento y decisión adversa en
      dos pasos; nada sensible se guarda en To'Latino. Necesita Paquete AZ #2 para lo real. Preguntas A-54 y A-55.
- [ ] **→ 9w-4** · **Si nadie lo toma (§0 #6):** tras los minutos de búsqueda de la tarifa, el tramo pasa a «nadie lo tomó», se libera o devuelve
      el dinero y se avisa; ya recogido sin quien reciba, vuelve al origen. Sin Uber Direct: 9w-4 quita todo rastro de `uber` (guardián
      `sinFlotaExterna`). Despacho por tramos con un solo dueño y vencimiento en el servidor.
- [ ] **→ 9w-12** · **Abogado y contador del bloque 9w:** las preguntas A-52 a A-60 (`docs/legal/para-el-abogado.md`) y C-13 a C-16
      (`para-el-contador.md`), sumadas al Paquete 9-2 (`docs/PAQUETE-TERCEROS.md` §13, Paquete AZ #4). Sin las respuestas de A-52 (figura del
      independiente) y A-53 (seguro) no se encienden independientes en producción (plan §10 #5). 9w-12 aplica las respuestas.
- [ ] **→ 9w-10** · **Diseños que faltan del bloque 9w (plan §6.4, Paquete AZ #7):** el panel del negocio (crear y seguir Envíos, invitación con
      términos, «si no hay repartidor») y el alta del independiente no tienen diseño entregado: no se inventan (regla 7); el servidor y la base se
      construyen completos sin ellas.
- [ ] **→ 9w-2** · **Dinero de cada tramo (9w-3 lo dejó listo):** los tramos tienen id estable (`delivery_legs.id`) y su cotización atada
      (`delivery_legs.quote_id`, la única escritura en `delivery_quotes`); 9w-2 cuelga de ahí retener, cobrar y pagar por tramo, el cobro del
      trabajo del negocio en el link («Arreglo $18») y quién paga (negocio o cliente). Hoy el envío no mueve dinero.
- [ ] **→ 9w-4** · **Abrir la búsqueda de la vuelta de un Envío de ida y vuelta:** en 9w-3 la vuelta de un Mandao se abre sola al entregarse la
      ida (si ya tiene su cotización atada); la de un Envío queda en `scheduled` tras «Ya está listo» hasta que el despacho de 9w-4 la cotice y
      la abra.
- [ ] **→ 9w-11** · **Mandar el link a la otra persona:** 9w-3 crea el link (solo su hash, vence, una acción, atado al primer dispositivo); falta
      mandarlo por SMS o WhatsApp, el límite por IP de abrir y actuar sobre links, y el barrido semanal que crea los Mandaos fijos de
      `mandao_recurrences` (saltando cuentas borradas o suspendidas; la ventana puede cruzar la medianoche: 23:00–00:30 termina al día siguiente).
- [ ] **→ 9w-12** · **Retención de lo de Envíos y Mandao:** el punto de cada evento del tramo (`delivery_leg_events.geom`) se vacía a los 14 días
      como promete el inventario; las cotizaciones atadas siguen la retención del viaje; al borrar la cuenta se vacía la dirección de quien pidió
      en `shipment_parties` y se terminan sus `mandao_recurrences` (hoy el mapa de datos los seudonimiza). Al fusionar cuentas,
      `shipments.requested_by` no se mueve (fusión «no»): decidir si se mueve.
- [ ] **→ 9w-4** · **La foto de prueba atada a su envío (revisión de 9w-3):** hoy `delivery_leg_proofs` exige una foto privada de quien sube, pero
      no que sea de ESE envío: falta que la subida la guarde con `owner_id` = el `operation_id` del tramo, `unique (media_id)` en las pruebas (una
      foto no prueba dos tramos) y que sea reciente (subida en el tramo en curso, no una vieja de la galería).
- [ ] **→ 9w-11** · **La acción única del link no se gasta a medias (revisión de 9w-3):** hoy la otra persona puede gastar su única acción sin
      completar lo que falta (pone la hora y no la dirección, y el envío queda esperando sin link útil). El servidor calcula lo pendiente (dirección,
      hora o las dos) y rechaza, sin gastar la acción, lo que no lo completa.
- [ ] **→ 9w-11** · **El link se ata al dispositivo con un gesto, no al abrirlo (revisión de 9w-3):** hoy se ata en el primer GET, y la vista previa
      de WhatsApp o del SMS puede quedárselo antes que la persona. Atar con un POST (un toque de la persona en la página), nunca con la lectura.
- [ ] **→ 9w-10** · **Pantallas de Envíos y Mandao:** el servidor (`lib/reparto-envios.ts`) y la base están; faltan el panel del negocio, la vista
      del link y la del repartidor (espera diseño, regla 7). Cuando haya pantalla, prueba de navegador con capturas a 390 y 1360.
- [ ] **→ 9w-12** · **`leg_id` del dinero del repartidor sin llave foránea (9w-2):** `leg_charges`, `leg_charge_refunds` y `driver_ledger`
      guardan `leg_id` (bigint) sin FK porque la tabla de tramos (`delivery_legs`) nace en 9w-3/9w-4. Al nacer, 9w-12 agrega la FK (`not valid` +
      `validate`) y el guardián `libroRepartidorSoloInsercion` la exige.
- [ ] **→ 9w-12** · **Consultar a Stripe pasadas 23 h y «a mano» (9w-2):** las devoluciones de tramo (`leg_charge_refunds`), las reversiones
      (`driver_payout_reversals`) y las transferencias de pago (`ejecutarPago`) ya no se reenvían solas pasadas 23 h (Stripe olvida la llave a las
      24 h): llega la alerta (devolución atascada, sin saldo para revertir, transferencia sin respuesta) y hoy se mira en Stripe. Falta lo de 9t7:
      la consulta por `tl_intencion` (buscar la devolución, la reversión y la transferencia en Stripe y cerrarlas solas) y el «a mano» con nota en
      el Super Admin. Las devoluciones de tramo usan la llave `dev-…`: `buscarDevolucion` (REF_DEV) tiene que reconocerla.
- [ ] **→ 9w-8** · **Pantallas del dinero del repartidor (9w-2 sin pantallas):** Ganancias (saldo, disponible, movimientos con cursor, «Cobrar
      ahora» con el cargo antes de confirmar) y Perfil › Cuenta de pagos (alta y estado de la cuenta Express) en la app del Repartidor. El servidor
      (`apps/web/lib/repartidor-dinero.ts`) y su ayuda (`docs/ayuda/repartidor-ganancias-y-pagos.md`) ya están.
- [ ] **→ 9w-9** · **Super Admin › Pagos a repartidores (9w-2 sin pantallas):** libro y saldo por persona, devolver al cliente, ajuste, reclamo,
      pausar pagos con motivo, pagos fallidos y Costos › Connect. Las funciones (con su permiso y auditoría) y la ayuda
      (`docs/ayuda/admin-pagos-a-repartidores.md`) ya están; Configuración › Dinero gana las claves de 0269 (tope, mínimo y cargo de «Cobrar ahora»,
      costos de Connect).
- [ ] **→ 9w-4** · **Pedido de un negocio con repartidor independiente (9w-2):** 9w-2 cobra los tramos de To'Latino (Envíos y Mandao) y no tocó el
      cobro de los pedidos de un negocio. Cuando el despacho de 9w-4 le dé un independiente a un pedido de un negocio, falta decidir y construir quién
      paga el viaje (el negocio, el cliente o los dos), cómo entra al libro y la propina de un repartidor fijo (hoy se queda en el pedido del negocio).
- [ ] **→ 9w-12** · **`payout.failed` después de `paid` se pierde (revisión de 9w-2):** Stripe puede mandar `payout.failed` días después de `paid`
      (el banco lo devuelve tarde), y hoy `driver_payouts` solo pasa a fallido desde «en camino». Falta permitir `paid → failed` en la tabla y en
      `driver_payouts_antes` (con la vuelta al saldo y la reversión de siempre); como mínimo, que llegue una alerta al equipo de dinero.
- [ ] **→ 9w-12** · **Un pago que Stripe rechaza se queda en «creado» (revisión de 9w-2):** ningún camino pasa un pago de `created` a `failed`. Un
      rechazo definitivo de la transferencia debe dejarlo fallido (el dinero sigue en el saldo); uno reintentable, rotar la llave
      (`llaveDe(idem, key_n)`, como 9t7). Si la transferencia salió y el payout al banco se rechazó, el dinero queda en la cuenta Express del
      repartidor: reintentar el payout o revertir la transferencia, con su alerta.
- [ ] **→ 9w-12** · **El lunes pierde lo que entra entre el cálculo y el candado (revisión de 9w-2):** `pagarSemana` calcula lo disponible antes de
      que `driver_payouts_antes` tome el saldo; si entra un «Cobrar ahora» en medio, el semanal choca con «no sobregira» y esa persona se queda
      sin pago esa vuelta. El monto lo tiene que poner la base, dentro de `driver_payouts_antes`, con el saldo ya tomado.
- [ ] **→ 9w-12** · **Un cobro de tramo que quedó pendiente sin respuesta de Stripe (revisión de 9w-2):** la retención sin respuesta sigue
      `pending` y se reintenta con la misma llave cuando la persona vuelve a pedir; si no vuelve (o nadie toma el tramo), queda pendiente sin
      intento. La consulta por `tl_intencion` (la línea de 23 h de arriba) tiene que encontrarla en Stripe y soltarla o cerrarla.
- [ ] **→ 9w-12** · **Paquete AZ #3 (Stripe real del repartidor, 9w-2):** Express para personas, Instant Payouts y formularios de impuestos (1099)
      encendidos en la cuenta de Stripe; la prueba de contrato de `abrirCuentaRepartidor`, `transferir` y `revertirTransferencia` contra stripe-mock
      corre en el CI (no aquí). Hasta entonces el simulador.
