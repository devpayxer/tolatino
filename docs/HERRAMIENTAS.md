# To'Latino v2 — Herramientas de plataforma (lo que usan los grandes, hecho nuestro)

> Aprobado por el fundador el 5 nov 2026 (decisión S). Regla O aplicada: construimos
> lo nuestro; «propio sobre código abierto» = software libre corriendo en nuestros
> servidores con nuestros datos. Se paga solo lo irreplicable. Este documento crece
> conforme avanza el proyecto.

| # | Área | Qué hace | Lo usan los grandes | Nosotros |
|---|---|---|---|---|
| 1 | Analítica de producto | quién entra, qué toca, embudos, retención, origen | Amplitude, Mixpanel, GA; DoorDash/Uber propio | **Propio**: tabla de eventos (`SearchLog`, `ContactTap`, `BusinessDailyStats` + eventos de app) y paneles en `ADM-ANALIT`. Arranque posible con PostHog/Plausible autoalojado. |
| 2 | Grabación de sesiones | «película» de lo que hizo la persona, dónde se trabó | FullStory, Hotjar, LogRocket | **Propio sobre código abierto**: `rrweb`, almacenado en nuestro servidor, visor en el Super Admin. Con consentimiento; campos sensibles tapados. |
| 3 | Errores en vivo | cada error de cliente/servidor con pantalla, dispositivo, usuario y pasos previos | Sentry, Datadog, Bugsnag | **Propio sobre código abierto**: Sentry autoalojado o GlitchTip. Base de los guardianes (decisión N). |
| 4 | Salud y velocidad | Web Vitals por pantalla, latencia de consultas, caídas, alertas | Datadog, New Relic, Grafana | **Propio sobre código abierto**: Grafana + Prometheus, Uptime Kuma, Web Vitals a nuestra base. Presupuesto de velocidad por pantalla vigilado por guardián (decisión R). _9o: Prometheus + Alertmanager + blackbox_exporter + node_exporter + postgres_exporter en la réplica, configurados como código (`infra/comun/monitoreo/`); el tablero es Sistema › Salud (sin Grafana) y blackbox hace lo de Uptime Kuma sin pantalla que se configura a mano (REVISION 9o)._ |
| 5 | Logs y auditoría | historial inmutable de acciones + logs técnicos buscables | Datadog Logs, Elastic | **Propio**: `AuditEntry` (negocio) + Loki (técnico). |
| 6 | Interruptores y A/B | encender por % o por ciudad sin desplegar; probar dos versiones | LaunchDarkly, Optimizely, Statsig | **Propio**: `FeatureFlag` + `PlatformConfig` con porcentaje y A/B; panel en `ADM-SYS`. |
| 7 | Comunicación | push, SMS, WhatsApp, correo | — | Push **propio** (Web Push/FCM) con `NotificationTemplate`. **Se paga:** SMS (Telnyx, decisión E), WhatsApp (Meta API), envío de correo (Amazon SES); plantillas e historial propios. |
| 8 | Soporte y chat | tickets, macros, chat | Intercom, Zendesk | **Propio**: Soporte + El Compa ya diseñados. |
| 9 | Pagos y fraude | cobros, retención, pagos al negocio; fraude | Stripe, Adyen | **Se paga** Stripe (Radar incluido). Reglas de fraude propias (cuentas repetidas, reseñas falsas, abuso de códigos) en `ADM-CONF`. |
| 10 | Mapas, geo, direcciones, rutas | mapa, «cerca de mí», autocompletar, ruta del repartidor | Google Maps; Uber/Apple propio | **Propio sobre código abierto**: MapLibre + OpenStreetMap servidos por nosotros; PostGIS; Nominatim/Photon; OSRM/Valhalla para rutas. |
| 11 | Búsqueda | texto, sinónimos, ranking | Algolia, Elasticsearch | **Propio**: Postgres full-text + `Synonym`; Meilisearch autoalojado a escala. |
| 12 | Imágenes y archivos | subir, redimensionar, servir rápido | Cloudinary, imgix | **Propio**: almacenamiento propio (MinIO/Supabase Storage), redimensión al subir, CDN gratuita de Cloudflare. |
| 13 | Seguridad | bots y ataques, límites de intentos, análisis del código, secretos | Cloudflare, Snyk | Cloudflare (gratis) delante; límites de intentos **propios**; Semgrep + auditoría de dependencias como guardián del build; secretos solo en variables de entorno (decisión Q). |
| 14 | Estado público y respaldos | «¿está funcionando?», respaldos diarios probados | Statuspage | **Propio**: Uptime Kuma genera la página; respaldos automáticos de la base, verificados. _9o: pgBackRest (completo, diferencial, WAL continuo, cifrado, otra región) + rclone para las fotos + la restauración de prueba semanal en un contenedor desechable (`infra/comun/respaldos/`); el estado público sigue siendo /estado/ y el segundo testigo de GitHub Actions._ |
| 15 | Tablero del fundador | todo lo anterior en una pantalla: usuarios, pedidos, dinero, errores, velocidad, colas | interno en cada grande | **Propio** en el Super Admin, alimentado por los guardianes. |

## Lo que sí se paga (lista cerrada; crece solo con decisión del fundador)
SMS · WhatsApp API · envío de correo (SES) · Stripe · tiendas Apple ($99/año) y Google ($25) · IA de El Compa (Claude API) · minutos de Mac en la nube para compilar iPhone (si se agotan los gratis; decisión W) · servidores en la nube (pruebas: Hetzner Alemania cx33 ≈ $12/mes con respaldos; producción en EE. UU. al encenderla: Vultr New Jersey, planes High Performance AMD, con los respaldos en Cloudflare R2 (9 dic; antes C2: proveedor por precio real ese día). Las herramientas: `scripts/produccion/proveedor.sh` elige Vultr o Hetzner; `vultr.sh` y `hetzner.sh` hablan con cada API; prueba en seco `pruebas/infra/proveedor.test.sh`).

## Agregadas el 5 nov 2026 (decisión T — todas aprobadas)

### A. Para que no se caiga y no dependa solo del fundador
| # | Herramienta | Qué hace | Nosotros |
|---|---|---|---|
| 16 | Tubería de entrega (CI/CD) | cada cambio pasa solo por pruebas, build, guardianes y despliegue a pruebas; a real solo con OK del fundador; si tras un despliegue suben los errores, **vuelve atrás solo** | Propio (GitHub Actions + Vercel). |
| 17 | Pruebas de punta a punta | pedir, pagar, reservar, publicar negocio, escanear boleto, en tamaños de teléfono reales; si algo falla no se despliega | Propio (Playwright). |
| 18 | Pruebas visuales | captura automática de cada pantalla comparada con la aprobada; avisa si cambió el aspecto sin aprobación | Propio (Playwright + comparación). Guardián de «no se inventa UI». |
| 19 | Guardián del triángulo | prueba que cada opción del panel se refleja en la página y en el admin | Propio. |
| 20 | Guardián del dinero | conciliación diaria Stripe ↔ `WalletEntry`/`Payment`/`Payout`; cualquier centavo que no cuadre, reporte inmediato | Propio. |
| 21 | Guardián de costos | vigila gasto en el servidor, Telnyx, WhatsApp, Claude; alerta si se dispara | Propio. |
| 22 | Respaldos probados + recuperación a un punto en el tiempo + manual de incidentes | qué hacer si se cae; respaldos verificados | Propio. |
| 23 | Modo sin conexión en Puerta y Repartidor | cola local y sincronización al volver la señal | Propio. |

### B. Para crecer gratis
| # | Herramienta | Qué hace | Nosotros |
|---|---|---|---|
| 24 | SEO completo | cada negocio, categoría y evento = página pública indexable; schema `LocalBusiness`/`Event`; sitemap; tarjetas Open Graph al compartir | Propio (Next.js). |
| 25 | Enlaces universales | un link abre la app si está instalada, la web si no | Propio (iOS Universal Links / Android App Links). |
| 26 | Programa beta en Hazleton | TestFlight / pruebas internas de Play; botón «Reportar un problema» con captura + grabación de sesión → Soporte | Propio + tiendas. |

### C. Confianza y legal
| # | Herramienta | Qué hace | Nosotros |
|---|---|---|---|
| 27 | Accesibilidad WCAG AA | lectores de pantalla, contraste, tamaño táctil; guardián en el build | Propio (axe en CI). |
| 28 | Moderación automática de fotos y detección de abuso | desnudez/violencia con modelo abierto antes de la revisión humana; cuentas duplicadas y reseñas falsas por dispositivo y patrón | Propio sobre código abierto. |
| 29 | Legal por estado y ciudad, exportar mis datos, borrado a 30 días | textos legales versionados (`LegalPage`), exportación para vecino y negocio, D5 como proceso vigilado | Propio. |
| 30 | Segundo factor para el equipo del Super Admin + rotación de claves | | Propio. |

### D. Para el día a día del fundador
| # | Herramienta | Qué hace | Nosotros |
|---|---|---|---|
| 31 | Reporte diario automático al fundador | por WhatsApp o correo: negocios nuevos, pedidos, dinero, errores, lo que los guardianes corrigieron y lo que necesitan de él | Propio. |
| 32 | Vista previa por rama | cada cambio tiene su URL antes de llegar a pruebas | Vercel (incluido). |
| 33 | Base de datos de análisis separada | réplica de lectura: los reportes nunca frenan la app (regla R) | Propio (Postgres réplica). |

## Por agregar conforme avancemos
- **7 nov 2026 · #28 Moderación de fotos (5d):** servicio propio `services/moderacion-img` (Python + onnxruntime en CPU, solo en la red
  interna del compose) con el detector **NudeNet 3.4.2** (`320n.onnx`, viene dentro del paquete de PyPI). **Licencia: MIT** según el paquete
  de PyPI (metadatos y clasificador). **A revisar con abogado antes de producción:** el detector se entrenó con YOLOv8 y Ultralytics dice
  que los pesos entrenados con su código quedan bajo AGPL-3.0 (LAUNCH-CHECKLIST). Solo mide **desnudez**; violencia y texto promocional
  no tienen modelo todavía (los revisa una persona). Costo: $0 (cabe en el cx33; límite de 768 MB en el compose). Sin proveedor pago.
- **7 nov 2026 · #29 Traductor propio «Ver traducción» (5h, D3):** **LibreTranslate 1.9.6** (`libretranslate/libretranslate:v1.9.6`, imagen
  oficial sin modificar) con los modelos abiertos **Argos Translate** español ↔ inglés (solo `es,en`), servicio `traductor` del compose en
  su perfil propio, **solo en la red interna** (`internal: true`: sin salida a internet ni puertos hacia afuera); los modelos los baja una
  vez `traductor-modelos` a un volumen. Detección de idioma con su `/detect` al publicar; traducción con su `/translate` (3 s, corta-circuito,
  caché `ugc_translations`, 60 por persona y hora). **Licencia: AGPL-3.0** (LibreTranslate) — lo corremos **sin modificar y como servicio
  aparte** al que solo habla nuestra app; los modelos Argos se publican con licencias abiertas (a confirmar modelo por modelo).
  **A revisar con abogado antes de producción** (LAUNCH-CHECKLIST): las obligaciones de la AGPL §13 si algún día se modifica o se expone,
  y las licencias de los modelos. Calidad menor que Claude o DeepL: comparar 200 textos reales antes de abrir (§6 #15); un traductor
  pago = decisión del fundador. Costo: $0 (límite de 1.5 GB y 1.5 CPU en el compose, junto a moderacion-img de 768 MB en el cx33).
  Sin proveedor pago; ningún texto sale de nuestros servidores (guardián `traduccionPropia`).
- **10 nov 2026 · Generador de QR de los boletos (6c):** el **QR Code generator de Project Nayuki** (versión 1.8.0, empaquetada en npm como
  `nayuki-qr-code-generator`), **licencia MIT**, copiado tal cual dentro del repo (`apps/web/lib/qr/qrcodegen.ts`, con su aviso de licencia;
  una sola línea agregada para exportarlo). Sin CDN ni dependencia en tiempo de ejecución; lo usa solo `lib/boletos-qr.ts` para la matriz del
  texto firmado (Ed25519 con `node:crypto`, sin librería). Verificado con jsQR (Apache-2.0, solo en las pruebas locales, no entra al repo).
  Costo: $0. Sin proveedor pago.
- **23 nov 2026 · Herramienta de subida `scripts/ci/subir.mjs` (propia, $0):** `--plan` (sin red: clases de la entrega, dirigida propuesta y
  qué falta), `--dirigida` (la lanza en partes y espera), `--subir` (árbol limpio y al día · tipos, guardianes y textos · evidencia del CI de ese
  árbol · empuje sin forzar a main y pruebas · espera a que el sandbox lo sirva), `--casos` (los corre el guardián `subidaConHerramienta`).
  **Vía rápida de diseño (decisión AL):** si todo lo que no es documento de trabajo cae en su lista blanca cerrada (`packages/ui/src`, los
  componentes `.tsx` y `.css` de `apps/web/app` sin page/layout/route/acciones/api, las fotos de `public/paginas`, `docs/ayuda`, LAUNCH y las
  capturas de `pruebas/visual`), sin clases vigiladas (herramientas, despliegue, sensible) ni señales en sus renglones (imports de lib/ o
  acciones, await/fetch, cookies, redirecciones, «use server», centavos…), y lo dicen las listas de la rama Y las de origin/main, `--subir` corre
  aquí tipos, **build de la web**, guardianes y textos, empuja sin esperar la dirigida y al final dice dónde corren DESPUÉS la punta a punta y
  «al revés» (la corrida del push a main), con la lista de pruebas que la dirigida habría propuesto. `--sin-via-rapida` fuerza el camino normal.
  No cambia producción ni la confirmación completa.
  **A la vez, no en fila (decisión AY, 28 nov):** `--dirigida` y `--repaso` despachan la corrida del CI al momento y corren las pruebas de lo tocado
  aquí en paralelo; una roja local (o no poder correrlas) la cancela con `gh run cancel` y lo dice (nada más se lanza); en verde se espera al CI y
  solo se declara éxito cuando terminaron las dos cosas. Ctrl-C/SIGTERM mientras corren las dos también la cancela; si la cancelación falla, se dice a
  gritos con la orden a mano. Antes de correr pruebas locales comprueba la base (`pg_isready` en `tlprueba-db-1`): si Docker o los contenedores estaban
  caídos arranca `dockerd` y hace `docker start` (nunca para ni recrea, salvo `cuidarTelefonos` por teléfonos de prueba llenos, más abajo), y si no contesta para con «la base local de pruebas no contesta: …».
  **Cuatro arreglos (3 dic):** (1) tras un reinicio, si `docker start` dice `mkdir …/io.containerd.runtime.v2.task/moby/<id>: file exists`, borra solo ese
  directorio (estado de ejecución del contenedor, tras comprobar que el id es el de Docker) y reintenta una vez; cualquier otro error se informa igual.
  (2) `--dirigida`, `--repaso`, `--subir` y `--local` paran con un árbol con cambios sin commit **listando los archivos** y avisando que pueden ser restos de
  un «al revés» cortado por un reinicio (no restaura solo). (3) Antes de la parte local, si los teléfonos de prueba 570-555 pasan del 90 %, recrea la base
  local con la orden de `pruebas/lib/telefono-base.cjs` (sin efectos al cargarse: `subir.mjs` no carga `entorno.cjs`; cuenta en el mismo contenedor que borra, nunca por `DATABASE_URL`; nombre validado y valores entre comillas), relee la `DATABASE_URL` nueva de `secretos.env` para las pruebas hijas y, si hay pruebas de punta a punta y un servidor levantado con la clave vieja, para con «reinicia el servidor (la base cambió de clave)»; lo dice en una línea; y el motivo de una excepción en el corredor del «al revés» (`motivoDeOtraCosa`)
  ya no se corta a 200 caracteres. (4) Una migración que añade una columna `reason`/`*_reason`/`note`/`*_note`/`notes`/`motivo`/`*_motivo`/`nota`/`*_nota`/`notas`
  arrastra `nota9u2` y `alreves9u2` a la parte local; el guardián `columnaDeNotaClasificada` exige que toda columna así de una tabla que sale en «Descargar
  mis datos» esté en «notas» del mapa de datos (las de tablas que nunca salen no se clasifican, como en `nota9u2`).
  **Tres arreglos más (3 dic, tarde):** (5) El motivo de una excepción o de una roja ya no se corta en el registro de `subir.mjs`: `motivoDe(e)` da el
  `stderr` (o el mensaje) ENTERO, en una línea con « ⏎ » entre sus líneas (antes: la primera línea y 100–200 caracteres, y el «Command failed: …» tapaba lo que decía
  por qué); solo un volcado de más de 4000 caracteres se corta y el texto completo queda en `<tmp>/tolatino-subir-motivo-<hora>.log`, con la ruta en la misma línea. Lo
  usan todos los `catch` de la herramienta (incluido el de la entrada, que cortaba a 300) y el `FALTA` de un paso local ya no corta su última línea. (6) `--repaso` y la
  cadena de `--subir`: una corrida del CI de la rama CANCELADA cuyo commit no es el de HEAD (hay diferencia real, no solo documentos) ya no obliga a la dirigida entera
  porque una parte suya se canceló antes de arrancar y no trae la línea `RESULTADOS` (no corrió ninguna prueba); las partes que sí la traen siguen sumando sus rojas e
  inestables, y una parte que terminó sin ella (verde o roja), una roja no cancelada, o una cancelada con la cabeza de HEAD (o sin poder saber la diferencia) siguen
  rehusándose como antes. **Varios encargos a la vez, sin fila (3 dic, punto 3 del fundador):** un encargo en un worktree (rama local que no existe en
  origin, o HEAD separada) lanza su dirigida y sube solo. La corrida va a la rama remota de trabajo (`SUBIR_RAMA_REMOTA`; si no, la local si existe en origin;
  si no, la de la copia principal; nunca main, pruebas ni producción). Si su punta no es HEAD, `--dirigida`/`--repaso` empujan una **instantánea** (commit nuevo
  con el árbol de HEAD encima de la punta remota, `git commit-tree`, avance rápido, nunca forzado), lanzan la corrida sobre ella y empujan su **vuelta** (commit con
  el árbol de antes): la rama conserva su árbol y su historia. Cerrojo en el directorio común de git solo durante esos segundos; una instantánea que quedó sin vuelta
  la devuelve la subida siguiente. `--subir` acepta la corrida por **árbol** (igual que antes), desde un encargo empuja HEAD a main y pruebas sin tocar la rama
  remota y para si lo que sube trae una instantánea sin su vuelta. **Revisión del punto 3 (3 dic):** desde la copia principal (la rama local ES la remota)
  con la punta remota ancestro de HEAD, `--dirigida`/`--repaso` empujan HEAD en avance rápido y la corrida va directa sobre HEAD, como antes (los commits
  llegan a origin con su historia); la instantánea queda para los worktrees o cuando el avance rápido no es posible. El cerrojo: uno vacío o ilegible solo
  se da por muerto con más de 30 s; uno muerto se aparta con `rename` antes de borrarlo (si lo apartado no era el que se vio muerto, se devuelve); soltar
  borra solo el de su huella; `ls-remote`, `fetch` y `push` de la instantánea con tope de 30 s. Si la vuelta no entra porque la rama se movió, se relee la
  punta y se intenta una vez más (solo si sigue con el árbol de la instantánea y no es la de otro); si no, dice en qué árbol quedó. Ramas `archivo/*`,
  nunca. `--subir` para (FALTA) si origin/pruebas va detrás de origin/main con un cambio de despliegue entre ambas (otra subida espera sus imágenes); con
  HEAD = origin/main (la subida cortada en ese rato, repetida) no para y espera «verificación · imágenes» antes de empujar pruebas. Límite: las corridas no verdes de otros encargos posteriores a una roja cuentan para
  `--repaso` y la cadena (lo estricto): con ellas, la dirigida entera. **Repetir solo lo que falló por la red (3 dic, punto 5; cambia AG):** si en el intento 1
  de una dirigida o un repaso TODOS los trabajos rojos cayeron por la infraestructura, demostrable en lo que GitHub guardó de cada uno (el trabajo en `failure`, o
  cancelado con la anotación de su tope de tiempo; cada paso rojo es de preparación —checkout, setup-node/python, pnpm/action-setup, cache, bajar/subir artefactos—
  o una acción compuesta cuyas sub-acciones rojas lo son; cada `##[error]` está dentro de uno de esos pasos con una firma de la lista cerrada: ECONNRESET/ETIMEDOUT
  y compañía, «Unable to make request», «Could not resolve host», 502/503/504, runner apagado o sin comunicación, y con el tope «The operation was canceled.»;
  ninguna prueba INESTABLE en su registro; «la tubería» solo roja en «Cada parte terminó en verde»), la herramienta pide UNA vez `rerun-failed-jobs` y espera el
  intento 2. Un fallo dentro de un paso de pruebas, guardianes o «al revés» nunca cuenta, aunque su salida diga ECONNRESET; una corrida cancelada a mano o con un
  trabajo rojo, tampoco; cualquier duda = no. `--subir` acepta ese intento 2 (también como R2 de la cadena) releyendo de la API su
  intento 1 y dice la firma hallada; el 3, nunca. R1 del repaso, `--vigilar` (main) y producción siguen con el primer intento. Comprobado contra corridas reales:
  47174095173 (ECONNRESET al bajar el artefacto «web» en «al revés 3/6») y 47202192768 (pnpm/action-setup colgado hasta el tope de 15 min) dan SÍ; las 15 rojas o
  canceladas de ci.yml anteriores (2 y 3 dic: pruebas rojas, inestables, canceladas sin tope) dan NO. Límite: si vuelve el corte al primer rojo de c9f8cc7 (hoy
  aparcado), una roja de red cortaría la corrida y lo demás quedaría cancelado sin tope, así que no se repetiría. **Corrida cancelada (3 dic):** una corrida cancelada con un trabajo rojo, o a mano, termina `cancelled` (el corte al primer rojo en ci.yml quedó aparcado: hoy no hay vigía). El estado de main (freno de la vía rápida) da «rojo»
  si la más nueva de main terminó `cancelled` (en main la concurrencia no cancela una que corre), nunca «duda»; `--vigilar` dice «CANCELADA con un trabajo rojo: …» y sale con 1
  sin buscar reemplazo si un trabajo (sin contar «la tubería» ni «cortar al primer rojo») terminó `failure`/`timed_out` o hay constancia del corte (el que pasa su tope
  queda `cancelled`); un fallo de la API al leer sus trabajos se reintenta una vez y, si vuelve a fallar, también roja. Solo una cancelada sin trabajo rojo busca la que la reemplazó. (7) Guardián nuevo `unicaVivaSinApartar` (al revés: `alrevesUnicaViva`): de las migraciones salen los índices únicos PARCIALES vigentes
  (`create unique index … where`, menos los que quita un `drop index`) cuya clave no nombra una fila concreta (nada que acabe en `id`, `hash`, `token`, `code`, `phone`, `pi`, `vin`, `key`,
  `device`, `from` u `of`: `store_secrets_una_viva` por `kind`, `help_edits`, `server_keys`, `compa_channel_numbers`, `com_host_sources`, `media_orphan_passes`); un archivo
  de `pruebas/e2e` que inserta en una de esas tablas tiene que apartar o devolver la fila viva en el mismo archivo (`update <tabla> set`, `delete from`, `truncate`), o
  insertar con clave al azar en el SQL del insert (`gen_random_uuid`, `randomUUID`, una interpolación con random/uuid/Date.now/nonce/uniq), o insertar solo si no hay otra
  (`where not exists`, `on conflict`); lo demás va en `EXCEPCIONES` con su motivo (hoy una: `datos9d`, una pasada ya cerrada) y una excepción que ya no hace falta también
  falla. La clase: dos pruebas de la misma parte con la misma llave viva chocan con 23505 (`barr9t9b`, 3 dic). Los puntos 1 (teléfonos 570-555 > 90 %) y 4 (columnas de
  nota arrastran `nota9u2` y `alreves9u2`; `columnaDeNotaClasificada` + `archivoPorColumna` cazan `follows.ended_reason` antes del CI, comprobado quitándola del mapa) ya estaban en (3) y (4).
  **Lo que no cabe en el tope local queda solo para el CI (29 nov):** en `--dirigida`, `--repaso` y `--local`, una prueba cuya duración estimada no cabe en lo
  que queda del tope (25 pruebas y 10 min, ×1,5) no se arranca aquí: se dice en una línea, `SOLO EN EL CI (no cabe en el tope local: ~N s): <prueba>`, y
  su corrida del CI sigue (nunca se cancela por eso). La estimación usa lo medido AQUÍ la última vez (`$PRUEBAS_SALIDA/duraciones-locales.json`, fuera
  del repo; se anota tras cada corrida local) y, sin eso, `pruebas/reparto.json` y `pruebas/reparto-alreves.json`. Si una pasa del tope a mitad, se corta
  como siempre (aviso honesto), se anota lo que llevaba y la próxima vez queda solo para el CI. Guardián `subidaConHerramienta`; al revés: `alrevesSubir`.
  Una medida local **caduca**: cada una guarda cuándo se tomó y se ignora a las 48 h (la «cortada», una cota inferior, a las 12 h; el formato viejo cuenta como caducado), para que una medida tomada con la máquina cargada no deje una prueba fuera de lo local para siempre.
  **Una migración que redefine una función elige también a quien muta una definición vieja (30 nov):** además de las pruebas al revés que nombran la función o el
  archivo de su última definición anterior (29 nov), `porMigracion` elige las que nombran CUALQUIER definición anterior de esa función (`migr.todas`: la 0138 y la 0183
  de `featured_reglas` cuando la 0260 la redefine). Solo funciones que la migración tocada redefine y solo pruebas que nombran ese archivo: sin «tocados» masivos. Guardián
  `subidaConHerramienta`; al revés: `alrevesSubir`. Y la otra mitad, el guardián `alrevesSinDefinicionVieja` (al revés: `alrevesAlrevesDefinicionVieja`): ninguna prueba
  al revés inyecta su defecto dentro de una función SQL en un archivo que ya no tiene su última definición, si el guardián de ese caso la lee con `ultimaFn`
  (lo que la selección no ve porque la prueba no nombra la migración nueva; se cae en la revisión de guardianes, no en el CI).

- **3 dic 2026 · GitHub Pro en el CI (decisión del fundador):** el tope de la cuenta pasa de ~20 a ~40 trabajos a la vez; `ci.yml` abre las matrices: dispositivos 9 a la vez (antes 3), confirmación 16 (antes 12), anchos 12 (antes 4). Coinciden: push 24, dirigida 15, push + dirigida 39, confirmación 32, programada 36. Guardianes `tuberiaVisual` y `tuberiaNoSeSalta`; al revés: `alreves9b2`.
- **3 dic 2026 · La preparación de cada trabajo del CI no se cuelga (A1):** pnpm se instala con su propio paso (60 s por intento y un segundo intento, `perl alarm`), setup-node y download-artifact con tope de 3 min, upload-artifact de 5, y «la tubería» con 15 min y `if: always()` en sus pasos de informe, en `ci.yml`, `carga.yml`, `tiendas.yml` y `cascaras.yml` (motivo: la corrida 47202192768 perdió 15 min en pnpm/action-setup). Guardián `ciPreparacionConTope`; al revés: `alrevesCiPreparacion`.
- **4 dic 2026 · «Al revés» en 8 partes (antes 6):** con el tope de ~24 trabajos medido, `ci.yml` reparte `alreves` en 8 por tiempo (`pruebas/reparto-alreves.json`, LPT de `repartir.mjs --alreves`). Parte más larga con las 200 suites (3052 s en serie): 509 s en 6, 382 s en 8, 306 s en 10, 259 s en 12 (suelo: la suite más larga); con ~270 s fijos por parte, el trabajo dura 779, 652, 576 y 529 s. En un push coinciden 8 + 8 + 9 + 1 = 26. Guardianes `dirigidaEnPartes` y `alrevesArbolIdentico`; al revés: `alrevesDirigida`, `alreves9b2`.
- **4 dic 2026 · «Todas las fases» en 12 partes (antes 8; decisión del fundador, «dale, parte la prueba de 20 minutos»):** medido en la corrida 47285950118, 8 partes de 15–19 min (~3,5 de entorno + 12–16 de pruebas). `pruebas/reparto.json` pasa a 12 (LPT con las duraciones guardadas: 576–578 s por parte, 0 % sobre la media; antes 849–949 s). `inputs.partes` acepta 1/4/8/12 y vale 12 por omisión solo para la regresión del push y la dirigida (`PARTES_DIRIGIDA = 12`); la confirmación y los anchos se quedan en 8 (`inputs.partes == '12' && '8' || …`) para no pasar del tope. Con otra n que la del reparto, la punta a punta entera va por tiempo (`parteSubconjunto`), ya no por posición. Cuenta de un push con todo: «al revés» 8 + «todas las fases» 12 + dispositivos 9 + 1 (imágenes o compuerta) = 30 a la vez (tope ~40). Estimado: ~14 min de camino crítico tras el build (antes ~19), push a main ~17 en vez de ~22. Guardianes `repartoAsignado` y `dirigidaEnPartes` y sus pruebas al revés actualizados sin aflojarlos.
- **4 dic 2026 · La dirigida completa y el reuso en main (decisión BE):** `subir.mjs --dirigida` lanza una corrida COMPLETA (`alcance=todo`, sin «solo», en 12 partes; las pruebas locales de lo tocado siguen corriendo a la vez, AY); `--repaso` no cambia; `--subir` exige como evidencia una corrida completa en verde de ese árbol (o la cadena del repaso). En un push a main, «cambios» corre `scripts/ci/reuso.mjs`: si en las últimas 24 h hay una corrida de `ci.yml` de este repo (no fork), de `push` o `workflow_dispatch` (nunca `pull_request` ni programada), en verde en su primer intento, con las entradas enteras (`alcance=todo`, sin «solo», `aprobar=no`, `medir=no`), todos sus trabajos completos (los 9 dispositivos incluidos), que no reusó a su vez y cuyo commit tiene el MISMO árbol (según la API y según git), «al revés», «todas las fases» y los dispositivos se saltan a propósito y «la tubería» queda verde diciendo «reusa la corrida N (mismo árbol T)»; cualquier duda o error de la API o de git = corrida entera. No aplica a programadas ni a mano; el despliegue a pruebas no cambia. Un push que reusó no cuenta como pasada completa para `produccion` (hace falta la confirmación o una corrida entera), y un push de solo documentos detrás de uno que reusó corre entero. Guardián `reusoDeCorrida` (casos propios + textos de `reuso.mjs` y `ci.yml`); al revés: `alrevesReuso`; `subidaConHerramienta`, `ciSoloDocumentos` y `tuberiaNoSeSalta` fijan la orden completa y la cláusula `reusa == ''` sin aflojarlos.
- **12 dic 2026 · Terceros caídos o mal firmados no tumban la corrida (apt de Microsoft y Docker Hub):** `scripts/ci/preparar-apt.sh` quita la fuente de `packages.microsoft.com` (403 «no longer signed», CI 48931288305) y comprueba que no queda; lo llaman todos los trabajos que piden índices de apt (el entorno de pruebas antes de `apt-get update` y de `playwright install --with-deps`, «imágenes», `estado-sandbox.yml`, las capturas de `tiendas.yml`; también `playwright@x.y.z`). `pruebas/servir/imagen.sh` baja postgis y garage por su huella fija (una etiqueta local con otra huella se vuelve a bajar; Docker Hub con reintentos y, si no, la misma huella de `mirror.gcr.io`, con 200 s por imagen para que las dos quepan en los 600 s de `base.sh`; auth.docker.io 504, CI 48853496546 y 48864679246) y `base.sh`/`carga.yml` arrancan con `docker run --pull never`. Guardián `ciFuentesExternas`; al revés: `alrevesCiFuentesExternas`.

## Pruebas al revés y teléfonos de prueba (29 nov)
- **Un guardián varias veces, un solo arranque.** `node guardianes/run.mjs --solo X --servir <carpeta>` deja el proceso del guardián X esperando órdenes por dos
  tuberías con nombre (`entrada`, `salida`) y repite su pasada cada vez que le llega `correr` (vuelve a listar el árbol, vacía las cachés y no guarda ningún
  veredicto: cada pasada es de verdad). Sale solo cuando la suite cierra la tubería. No se usa a mano: lo usa `pruebas/lib/guardian-lote.cjs`
  (`correrGuardian(g, R)` devuelve lo mismo que `execSync('node guardianes/run.mjs --solo g')`; `cerrar()` al terminar). Hoy lo usan `alreves9bfusion` y
  `alreves9btel`; otra suite al revés con muchos casos del mismo guardián lo adopta con una línea (en el modo de solo textos, `ALREVES_SOLO_TEXTOS`, sigue
  llamando al `--solo` de siempre: la precarga de `textos.cjs` lo contesta). Una suite nueva debe pasar sus casos por el mismo `correr` con el renglón `[X]`.
  **Se prepara antes de sembrar defectos (revisión de Fable):** `LOTE.preparar([guardianes], R)` arranca los procesos con el árbol limpio y exige una pasada en verde;
  `correrGuardian` nunca arranca uno (si no se preparó, error claro que no cuenta como cazado). Si arrancara con un defecto ya sembrado, el estado que run.mjs carga
  una vez (CMS, SUBIR, BATERIA) quedaría roto y los casos siguientes saldrían «cazados» en falso; por eso `--servir` se niega con esos guardianes. Guardián
  `guardianLoteSePrepara`; al revés: `alreves9blote` (con un guardián de juguete con estado).
- **Teléfonos 570-555 de las pruebas.** Solo hay 10 000 y la base local los ocupa. `pruebas/lib/telefono-libre.cjs` (`telefonoLibre`, `telefonosLibres`,
  `telNuevo(q1)`) es el único generador: saca los libres con una consulta, avisa al pasar del 90 % ocupado (una vez por proceso) y su error final dice la orden
  que recrea la base local: `docker rm -f <base> && docker volume rm <base>-data && <variables PRUEBAS_*> bash pruebas/servir/base.sh`. Los números de
  cuentas purgadas o fusionadas ya salen libres (su `users.phone` queda vacío). Guardián `telefonoPruebaAvisaLlena`; al revés: `alreves9btel`.
- **Una prueba en un iPhone o un iPad de verdad (WebKit), aquí (19 dic).** El WebKit de Playwright está instalado en la máquina de trabajo (junto al
  Chromium): `node pruebas/correr.mjs --dispositivo iphone-se <prueba>` (o `ipad`, `escritorio-1024`…) corre esa prueba con el motor y el ancho del
  dispositivo, contra el servidor ya servido (`bash pruebas/servir/servir.sh completo`). Un fallo de la nocturna de anchos se reproduce así antes de
  arreglarlo (rojo antes, verde después); ya no se infiere del registro. Una prueba que necesita cambiar lo que la pantalla manda envuelve `fetch` en la
  página (`cambiarCuerpo` en `of-auto-esp.cjs`): cambiar el cuerpo con `route()` no actúa en WebKit.
- **La base limpia, como la del CI (20 dic, decisión CU).** `bash pruebas/servir/limpia.sh levantar` crea al lado una base recién sembrada (migraciones y
  semilla, sin el contenido de muestra) y sirve ahí el build ya hecho en :3120; `… correr <prueba>…` corre las pruebas NUEVAS de un mandato contra
  ella; `… quitar` la apaga. Es un paso de la verificación única del mandato: una prueba que solo pasa con los datos de la base de trabajo sale roja
  en el CI media hora después.

## La sesión arranca lista (3 dic, decisión del fundador, punto 2)
- `.claude/hooks/session-start.sh` corre al arrancar o reanudar cada sesión en la nube (`.claude/settings.json`, SessionStart; solo con
  `CLAUDE_CODE_REMOTE=true`, en primer plano: la sesión empieza cuando termina, ~5 s si no hay nada que hacer). Levanta Docker si no corre y arranca los
  contenedores de pruebas parados (`tlprueba-db-1`, `tlprueba-medios-1`) y espera a que la base conteste; instala las dependencias solo si cambió lo que
  decide qué se instala (hash en `node_modules/.session-start.sha256` y en `pruebas/herramientas/node_modules/`); avisa con menos de 6 GB libres. Nunca
  borra nada: las órdenes para liberar disco las da `scripts/ci/subir.mjs`. Así una roja local por equipo (base apagada tras un reinicio, como la del
  guardián `bateriaCompaFija` del 3 dic) no se confunde con una del código. Todo lo que puede colgarse lleva tope (`timeout`) y el hook, el suyo (900 s). Guardián `sesionArrancaLista` (también un `exit` temprano, `async`, un `matcher` o un comando que no lo corre); al revés: `alrevesArranque` (22 casos).
- **Pasada de guardianes: 4 dic, 101 s a 65 s (misma máquina, 0 ✗ las dos).** `alrevesConSuTexto` 30 s a 4 s: `pruebas/lib/alreves-sin-guardian.cjs` ya no corre de verdad el guardián ni la prueba `pruebas/e2e/*.cjs` que las suites lanzan con `spawnSync` (alreves9usql 29 s, alrevesAltFin 13 s, alreves9u2 11 s, alrevesAltMesas 6 s); en ese modo no hay defecto sembrado y el resultado se descartaba. `bateriaCompaFija` 6,4 s a 4,7 s (los 5 procesos del corredor a la vez) y `scriptsSeLeen` 6,5 s a 1,6 s (los `node --check` de 4 en 4). Misma cobertura y mismos mensajes; los tres vigilados por `alreves9b2`, `alrevesBateriaCompa` y `alreves6e`.

## Mobbin: ver cómo lo hacen las grandes apps (1 ene, NE)
- Conector ya puesto en la cuenta. `search_flows` = recorridos enteros (reservar, pedir ayuda); `search_screens` = pantallas sueltas. Se pregunta en inglés y nombrando la app («Booksy booking an appointment»).
- **Todo lo que trae:** pantallas y recorridos de apps (`ios`) y de web (`web`: sirve para paneles de negocio); elementos sueltos (barra de pasos, hoja, filtros) pidiéndolos en `search_screens`; partes de páginas públicas con `search_sections` (portada, precios, preguntas); colecciones y comentarios. «Site» y «UI Elements» de su página son esto mismo. Las animaciones y el historial de versiones solo se ven en mobbin.com.
- **Colecciones del fundador** (privadas, las ve en su teléfono): Comida, Belleza y Tiendas. Ahí se guarda lo mejor de cada estudio (`save_content`); una por categoría nueva. Si él guarda o comenta algo, se lee con `get_collection_contents` antes de dibujar.
- En `search_screens` se empieza con `mode: standard`. Si no aparece, `deep`: entiende la frase y encontró lo que la normal no, pero gasta créditos del mes (unos 5 de 300). Con 3 o 4 resultados basta: cada imagen ocupa memoria de la sesión.
- Se miran las imágenes, no los títulos; solo llega una muestra de cada recorrido, así que no se afirma lo que no se vio. Se cita el enlace `mobbin_url`.
- **Nunca** se sube al repo una imagen ajena, ni se escriben en la búsqueda datos del proyecto. Está Booksy, Fresha, Uber Eats y DoorDash; Toast no.
