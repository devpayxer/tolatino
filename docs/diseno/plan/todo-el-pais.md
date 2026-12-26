# To'Latino para todo el país · hora y estado · plan (carril PAÍS, 23 dic)

**Pedido (DG).** La app es para todo Estados Unidos; las cinco ciudades de Pensilvania son solo donde se lanza. Dos cosas lo impiden: la hora del Este escrita a mano y
los textos y reglas que dan por hecho un estado. Migraciones de este carril: 0780–0799. En las cinco ciudades de hoy no cambia nada, y se prueba.

## 1. Inventario (contado el 23 dic sobre `main`, 204bd03)
`America/New_York` está en **423 archivos**: 172 en `apps/web`, 36 en `packages/db`, 11 de despliegue y CI, y el resto pruebas, semillas, scripts y documentos, que no cambian la app. Los de `apps/web` suman 323 líneas:

| Tipo | Archivos | Líneas | Qué pasa en otra zona |
|---|---|---|---|
| Texto en pantalla (`timeZone:` fijo) | 101 | 126 | la hora sale corrida: una cita de las 3 PM de Chicago se lee «4 PM» |
| Cálculo en SQL (`at time zone` fijo) | 45 | 125 | el día cambia a deshoras: plazos, «hace N días», vencimientos, cortes |
| Texto armado en SQL (`to_char`) | 9 | 12 | igual que el texto |
| Cálculo en el teléfono (hoy, hora de ahora) | 7 | 11 | ofrece horas que ya pasaron o esconde las que quedan |
| Respaldo `coalesce(zona, Este)` | 21 | 40 | **bien**: ya usan la zona de la ciudad |
| Otro (constante, lista de zonas, comentario) | 8 | 9 | se revisa una a una |

(Un archivo puede salir en dos filas.) Además, sin nombrar la zona:
- **14 archivos** dan formato a una fecha sin decir zona: sale la del teléfono, y en el servidor la del proceso (Este). Lista: Muro, Hilo, Publicar (evento), Novedades,
  Vacante, Recuperar, Colas:321, EventosAdmin, N360, U360, Usuarios, NovedadesPanel, Pedidos:491, SinSenalRep. Y 5 usan `getDate()/getHours()`: Historial (vehículos), `publica/vista`,
  PasosFH, Licencia, Plan (panel).
- **La base:** 27 funciones, 2 índices, 1 vista (`push_cifras_dia`) y 5 tablas con valor por defecto nombran la zona; 17 de esas funciones solo como respaldo. `post_views` usa `current_date`.
- **4 `to_char` sin zona** (salen en la de la sesión de la base): `puerta-flujo:98`, `evt-liquidacion:569`, `admin-negocios:135`, `compa/admin-compa:42`.
- **156 archivos ya leen `cities.timezone`.** Citas, pedidos, eventos y reparto calculan bien en su mayoría; lo que falla es sobre todo lo que se lee y los informes.
- **Pensilvania:** unos 90 archivos la nombran, o a una de las cinco ciudades, contando comentarios. Ver §6.

## 2. De quién es la hora
Cuatro dueños; todo cae en uno. Es la regla que se aplica archivo por archivo.

| Dueño | Zona | Para qué |
|---|---|---|
| **Lugar** | `cities.timezone` de la ciudad de la cosa; un negocio, un evento, un turno o un viaje usan la de SU ciudad | citas, pedidos, eventos, horarios, plazos, licencias, vencimientos, informes del negocio |
| **Persona** | su ciudad (`users.home_city_id`); sin ciudad, la que está viendo; si no, la casa | fechas de su cuenta, horas de silencio de sus avisos, puntos y monedas |
| **Casa** | `America/New_York`, con nombre (`ZONA_CASA`) | lo que es de To'Latino y no de un lugar: tareas globales, reporte diario del fundador, conciliación con Stripe y DoorDash, llaves y certificados, costo mensual de proveedores |
| **Fecha sin hora** | ninguna | una columna `date` se muestra tal cual, nunca se convierte |

- **Topes por día**, uno por uno: el cobro del repartidor, la ciudad de su cuenta de cobro; puntos y monedas, la persona; las confirmaciones de un envío por link, la ciudad del envío. Pantalla y base
  usan la misma.
- **Casa, tablas y tareas:** `app_events.day`, `sponsorship_views.day`, `sponsorship_entries.day`, `compa_canal_rechazos.day`, `push_cifras_dia`, `post_views.day` y los cobros por día del Super Admin
  (`driver_payouts`, con sus dos índices) suman varias ciudades: día de la casa, sin tocar el valor por defecto ni el índice.
- **Filtro con margen** (ni casa ni lugar): una consulta acota con «hoy de la casa + 31» para usar el índice y decide con la zona de la ciudad. Es correcto y se queda: `papeles-admin:32`,
  `repartidor-papeles:590`, `licencias:118` y `:130`, `mandao-barrido:221`. El guardián exige que la misma consulta decida con la ciudad.
- **Respaldo:** solo el formato de una fecha cae en la casa si falta la zona. Las funciones que calculan (`instanteEn`, `minutoEn`, `hoyEn`) la exigen.
- **En SQL la casa sigue como literal** (hay guardianes que lo leen); `ZONA_CASA` es solo para TypeScript.
- **Super Admin:** lo que es de un lugar sale en la hora de ese lugar; lo demás, en la de la casa. Si no es la de la casa, lleva su sigla («3:00 PM CST»). Con las cinco ciudades no aparece ninguna sigla.
- **El cliente que está en otra zona** ve la hora del LUGAR (la cita es allá). La sigla sale cuando la zona del lugar no marca la misma hora que la de la
  ciudad de la persona; la calcula el servidor (no conoce la del teléfono). Nunca se convierte a la suya. Un viaje entre dos zonas: la salida en la hora del origen y la llegada en la del destino.
- **Estado de cada cosa:** el del lugar es `cities.state`; el de la persona, `users.legal_state` o el de su ciudad; el de una entrega, el de la dirección (`user_addresses.state`). Un
  negocio cuya dirección cae en otro estado que su ciudad (frontera) queda **para decidir**: hoy manda la ciudad.
- **Zonas que se pueden elegir** (`lib/ciudades/comun.ts`): faltan Arizona (`America/Phoenix`, sin cambio de hora), Alaska y Hawái. Se añaden. La base ya rechaza una zona inexistente.

## 3. Comparación (BU)
- **Square** (Reporting API): da la fecha local según la zona de cada local, y la hora UTC para totales entre locales, y pide no mezclarlas. Se toma: el día de un negocio es el de su
  local; una suma de varias ciudades suma días locales. Su tablero web usa la zona del aparato y sus usuarios se quejan de eso: **no** se toma.
  [Square: manejo del tiempo](https://developer.squareup.com/docs/reporting-api/cubes/time)
- **DoorDash:** el estado de cuenta trae las dos horas (UTC y local del comercio) y los informes de entregas llevan una columna con la zona del local. Se toma: los archivos que se descargan
  dicen la zona. [DoorDash: estado de cuenta](https://merchants.doordash.com/en-us/learning-center/payout-and-monthly-statement) ·
  [informe de entregas](https://developer.doordash.com/docs/reporting/overview/reports/marketplace_dasher_pick)
- **Uber Eats:** las fechas de un informe se entienden en la zona del local. [Uber: pedir un informe](https://developer.uber.com/docs/eats/references/api/v1/post-eats-report)
- Eventbrite: no se halló una página oficial que diga cómo lo muestra; no se cita.

## 4. La función común (pieza 1)
- `apps/web/lib/zona.ts` (pura, sirve en servidor y teléfono): `ZONA_CASA`; `fechaEn(iso, { es, tz, … })`, el único formato de fecha y hora; `sigla(iso, tz)`; `hoyEn` (ya existe, sigue en
  `fecha-local.ts`); `horaDePared(fecha, hora, tz)` → instante, sacada de `periodo-pro.ts`, que ya resuelve la hora que se salta y la que se repite.
- Migración **0780**: `zona_ciudad(text)`, `zona_negocio(text)`, `zona_persona(uuid)`, junto a `hoy_en_ciudad` y `fecha_en_ciudad`, que ya existen. En una consulta de muchas filas se une
  `cities`, no se llama la función por fila.
- La zona llega a la pantalla desde el servidor (en los datos de la cosa, en `yo` de la cuenta, en la fila del admin). Ninguna pantalla la adivina.
- **Guardián `todoElPais`:** una zona fija (cualquiera, no solo la del Este; también `ZONA_CASA`, un `hoyEn()` sin zona y un valor por defecto) solo vale como respaldo, en líneas de la casa o como
  filtro con margen, con lista cerrada por contenido y motivo; lo pendiente va por archivo y número exacto, y **solo baja**. Cubre también las migraciones desde la 0780. Lo mismo para un texto que
  nombra un estado. Con su «al revés».
- **Guardianes que hoy exigen el literal.** Ninguno se afloja; el que vigila algo de un lugar pasa a exigir la zona de la ciudad, y se cambia con su «al revés» en una subida aparte (CC):

| Guardián (`run.mjs`) | Qué vigila | Dueño | Qué se hace |
|---|---|---|---|
| 5714, 15065 | reporte diario, llaves | casa | nada |
| 31593, 36191, 35423, 36186 | cobros por día del Super Admin y sus índices | casa | nada |
| 36222 | aviso de papeles del repartidor | filtro con margen | nada |
| 10951, 10953 | desde cuándo vale el impuesto de una ciudad | la ciudad | pasa a exigir la zona de la ciudad de la regla (pieza 8) |
| 36059 | tope diario de confirmaciones de un envío | la ciudad del envío | pasa a exigirla, sobre la última definición de la función (pieza 6) |
| `hoyEnLaBaseConZona` | «hoy» sin zona | — | su mensaje deja de recomendar el literal para lo que es de un lugar |

## 5. Casos difíciles y su prueba
Ciudad de ejemplo **solo en la base de pruebas**, creada y quitada por la prueba: una en Pacífico y otra en Phoenix. Fechas fijas, nunca «hoy».

| # | Caso | Lo que debe pasar |
|---|---|---|
| 1 | Las cinco ciudades de hoy | el texto y el valor nuevos son **idénticos** a los de antes: se comparan las dos formas en 400 instantes de un año, con los dos cambios de hora, ES y EN |
| 2 | Marzo: las 2:30 AM no existen | cae a las 3:30, una sola vez |
| 3 | Noviembre: la 1:30 AM pasa dos veces | la primera; un plazo de 24 horas dura 24 horas |
| 4 | Phoenix no cambia de hora | en verano va igual que Los Ángeles y en invierno una hora por delante |
| 5 | 10 PM en Los Ángeles, 1 AM en Hazleton | «hoy», «hace 1 día», licencia vencida y tope diario usan el día del lugar |
| 6 | Cita o evento que cruza la medianoche | es del día en que empieza, en su lugar |
| 7 | Cliente de Hazleton con una cita en Los Ángeles | lee la hora de Los Ángeles con su sigla; sus horas de silencio son las de Hazleton |
| 8 | Tarea «a las 8 AM» | si es para un negocio o una persona, a sus 8 AM; si es de la casa, a la de la casa. Nunca dos veces ni ninguna en el cambio de hora |
| 9 | Cierre del día de los informes | hoy el recálculo completo corre a las 3 AM del Este: medianoche justa en Pacífico, y antes en Alaska y Hawái. Dinero, Pro y Comunidad por día se rehacen solos (ventana de 40 días). **No** se corrigen solas la retención ni las fotos del día (`mrr_cents`, `pro_pagando`, `en_prueba`): `user_days` guarda el día de la casa y se cruza con el día local del registro. Se cambian juntos quien escribe `user_days`, quien lo lee y `metricas_resumir` (pieza 5). Prueba: registro a las 10 PM del Pacífico, que no cuenta como «volvió al día 1». Las filas viejas no guardan la hora y no se rehacen; hoy todas son del Este |
| 10 | Suma de varias ciudades por día | suma los días locales; la ventana «últimos N días» se cuenta en la casa |
| 11 | Persona sin ciudad | hora: casa, sin error. Estado: el de la ciudad que está viendo; en Hazleton ve lo mismo que hoy, y solo lo regulado se apaga si no hay dato |
| 12 | Se cambia la zona de una ciudad ya abierta | no se permite sin rehacer: con la ciudad abierta se rechaza y se dice por qué; antes de abrir, libre |
| 13 | Recogida de un Mandao «2 PM» en Los Ángeles | la franja guardada, la cotizada y la mostrada son la misma hora local |
| 14 | Impuesto «desde el mes que viene» en Los Ángeles | entra a la medianoche de Los Ángeles, no a las 9 PM |

## 6. Estado: lo que nombra Pensilvania
| Clase | Dónde | Qué se hace |
|---|---|---|
| **Regla escrita en el código** | sueldo mínimo $7.25 «de Pensilvania» (`lib/jobs.ts`, `JobsPanel`) · alcohol (`alcohol-reglas`, `panel-alcohol` y tres `check (state = 'PA')`) · seguros médicos (`citas-salud`, `salud-pro`, `mis-seguros`, `admin-catalogo`) · tope del cargo del dealer (`autos`, `admin-catalogo`) · teléfono de maltrato infantil (`colas`, `AyudaCita`) · desalojo (`inmuebles-publico`) · notario (`onb/datos`) · `estadoDe` sin estado → «PA» (`legal.ts`) | dato por estado con su fuente. Sin fuente, «por confirmar» y apagado: **no** se aplica la de PA |
| **«, PA» pegado a la ciudad** | cuenta (Inicio, Ajustes, Ciudad, Perfil, Editor), `CiudadSelector`, `publica/vista`, `n/[id]/page` (datos para buscadores), `compa/contexto-negocio`, `ficha` | sale de `cities.state` |
| **Texto general que nombra una ciudad o el estado** | alta del negocio (`onb/`: rutas «Hazleton → Nueva York», zonas, licencias), ejemplos de campos, `Landing`, `PieWeb`, `PaginaLegal` | se arma con la ciudad de quien lo ve, o se dice sin estado |
| **Se queda** | la lista de ciudades donde se empieza (Landing, tiendas de apps), la adenda legal de PA, maquetas `diseno-*`, datos de ejemplo, comentarios, licencias que de verdad emite PA (`license_rules` ya va por estado) | nada |

Ya son dato por estado: `license_rules`, `deposit_rules`, `tax_class_rules`, `insurers`, `geo_*`, `legal_pages`. Se reutilizan; no se crea otra forma.
**Los cinco interruptores (DI, bloquean abrir)** van aquí, por estado y ciudad: renta con depósito, financiamiento de autos, mesas y VIP con depósito, citas por video y apartado con abonos. Tocan
motores que tienen abiertos otras sesiones: se construye la tabla y su pantalla, y se conecta cada motor cuando quede libre.

## 7. Piezas, en orden
| # | Pieza | Qué lleva | Estado |
|---|---|---|---|
| 1 | Función común | `lib/zona.ts`, 0780, zonas que faltan, prueba con las dos ciudades de ejemplo, guardián con «al revés» | primero |
| 2 | Cuenta, avisos y legales | fechas de `cuenta/**`, `_legal`, `soporte`, `puntos`, `moderacion`, `correo/recibos` | libre |
| 3 | Eventos, Comunidad, El Compa | «hace N días», Muro, Hilo, `publicar`, `comunidad*`, `compa/e`, `EventoPrivado`, `privado` | libre |
| 4 | Super Admin | unos 50 archivos: casa con nombre, o la zona de la fila | libre, salvo §8 |
| 5 | Informes y tareas | `reportes`, `admin-analitica`, `admin-planes`, `papeles-admin`, `mandao-barrido`, funciones de la base (0781), `user_days` con sus lectores y `metricas_resumir`, cambio de zona de una ciudad | espera a que se libere `admin-analitica` para `user_days`; lo demás, libre |
| 6 | Reparto y Mandao | `Mandao`, `EnvioLink`, `Repartidor`, `mandao-vista`, `reparto-*`, `repartidor-*`, `mapa-ruta`: la zona es la de la ciudad del viaje; topes de §2 y casos 13 | libre; lleva revisión (dinero) |
| 7 | Panel sin citas ni pedidos | cobros, plan, cupones, mensajes, visitas, viajes, noche, fiestas, inscripciones | libre, salvo §8 |
| 8 | Estado | «, PA» → `cities.state`, textos, reglas por estado (0782–0786), vigencia del impuesto (caso 14) | textos libres; reglas, con revisión; `acciones-planes` espera |
| 9 | Interruptores de DI | 0787–0789 y su sección en el Super Admin | tabla libre; conectar, espera |

Subidas, en el turno que dé la coordinadora: **A** = 1 + 2 + 3 · **B** = 4 + 5 · **C** = 6 + 7 · **D** = 8 · **E** = 9. Cada una con tipos, guardianes, sus pruebas y las de lo tocado. Llevan revisión de otro modelo las
piezas 1, 5, 6, 8 y 9 (dinero, plazos o permisos).
**Costo estimado:** 5 a 7 horas de sesión en total, sin contar la espera de turnos ni el CI: A 1.5 h, B 1.5 h, C 1 h, D 1–2 h, E 1 h. El % de los tokens de la semana no se puede medir desde aquí;
se anota el gasto real de A con `scripts/medir/proceso.py` y con él se corrige el resto. No cuesta servicios nuevos.

## 8. Esperan (otra sesión los tiene abiertos)
**Por encargo:** `lib/citas*`, `lib/pedir*`, `lib/mercado*`, `lib/cobro/`, `lib/estimados*`, `lib/solicitudes*`, `lib/planes*`, y las pantallas de citas, pedidos y mercado (`cita/`, `pedido/`, `mercado/`,
`panel/Citas`, `panel/Pedidos`, `panel/MercadoPanel`, `n/[id]/presupuestos`).
**Porque cambian en una rama viva** (comparado hoy con `main`): `ApartadoEstado`, `panel/Apartados`, `cuenta/Inicio`, `admin/Colas`, `admin/N360Dinero`, `admin/Planes`, `admin/Transacciones`,
`admin/acciones-planes`, `panel/acciones`, y en `lib/`: `admin-analitica`, `admin-catalogo`, `admin-colas`, `admin-negocio-oper`, `admin-tx`, `comision-aviso`, `compa/contexto-vecino`, `datos/exportar`,
`licencias`, `mi-cuenta`, `panel`, `resenas`, `soporte`, `soporte-equipo`, `visitas*`. Se repasa la lista antes de cada pieza; quedan en el guardián como pendientes.
**No se duplica:** `plazo_negocio` (0596–0599, Auto y Hogar) ya cuenta en la zona de la ciudad del negocio, con el mismo respaldo.

## 9. Decidido (respuestas del 23 dic, traídas por la coordinadora)
1. Super Admin: cada cosa en la hora de su lugar, con la sigla solo si no es la del Este.
2. Negocio cuya dirección cae en otro estado que su ciudad: para impuesto y licencias manda la **dirección**; para lo demás, su ciudad. En una visita o entrega, lo que diga la regla del estado. Va como dato
   y es reversible. **Por confirmar por el contador.** Es dinero: revisión de dos miradas, y prueba de que en las cinco ciudades no cambia nada (pieza 8).
3. Puerto Rico entra **después de la apertura** (FU). La zona y el estado son dato, para que añadirlo no pida código.
4. Un guardián que hoy exige la hora del Este puede pasar a exigir la de la ciudad si vigila lo mismo o más, con su «al revés», en subida aparte y enseñando antes a la coordinadora el texto viejo y el nuevo.
5. **Archivos:** `lib/admin-analitica` y `admin/acciones-planes` son de este carril; la retención se habla antes con Pendientes. Esperan a que sirva Productos: `admin/Catalogo`, `Colas`, `N360`, `SistemaFlags`,
   `acciones-catalogo`, `acciones-colas`, `acciones-negocios`, `lib/admin-catalogo` y `lib/admin-colas`.
6. **Por confirmar, no es decisión:** en qué zona corta DoorDash el informe con el que se concilia cada noche. Si es la del comercio, una ciudad de otra zona daría diferencias falsas; se comprueba en su
   documentación antes de dejar la conciliación en la casa.

## 10. Revisión
La hizo otro modelo el 23 dic, contra el código y la base local: 12 hallazgos, todos recogidos arriba (guardianes que exigen el literal, retención, respaldo silencioso, topes, casos 11 a 14).

**Pieza 8 (estado del negocio, 0782; 23 dic), dos miradas de otro modelo.** Hoy ningún negocio tiene un estado distinto del de su ciudad. Antes de admitir a uno así falta:
- **Hecho (0788):** evento privado, estimados, total del carro y citas del panel preguntan `ciudad_da_tasa`: en otro estado no hay tasa y no se cobra (nunca con la de la ciudad ni con 0). Lo vigila
  `tasaDeLaCiudad`. Falta el dato de la tasa de esos cuatro en otro estado: `tax_rules` es por ciudad y en centésimas enteras (6.625 % no cabe).
- **Candado (0788):** la base no admite un negocio en un estado distinto del de su ciudad (`businesses_mismo_estado`). Se quita con otra migración cuando esta lista esté vacía; no es un interruptor.
- Permisos: `permiso_vigente` y `articulo_en_estado` cambian juntas al estado del negocio, en la migración de Pendientes. Hasta entonces se exige el del estado de la ciudad y el del destino.
- El cambio de dirección o de punto que hace el equipo (`acciones-negocios`) no actualiza el estado: espera a Productos.
- El alta con una calle que no está en el mapa queda con el estado de su ciudad; la revisión del equipo lo ve.

## 11. Relevo (24 dic)
**Dónde va.** Rama `claude/carril-pais`. Entregado a Integración para el Paquete 6: `31a23f891`, ya montado sobre el Paquete 5 (`45823bdf0`): D, E, la tasa de la ciudad con su candado (0788) y el depósito
de Fiestas (0789). Van juntos, nunca por separado. Migraciones nuevas: 0782, 0787, 0788 y 0789. No quedó nada a medias; el carril está en espera (JV).
**Sin segunda mirada de otro modelo:** `soltarSinDeposito` (`lib/fiestas-reservas.ts`) y la resolución de los choques con el 5.
**Menor, sin arreglar:** si el depósito de Fiestas se abre con la reserva ya en pantalla, hay que recargarla para elegir tarjeta; el resumen del panel sigue diciendo el monto junto al aviso de cerrado; el acuerdo
de una fiesta sin depósito dice que el negocio se lo queda (avisado a Fiestas).

**El candado (0788) se quita con otra migración cuando se cumplan las tres:**
1. Una tasa con tres decimales, por estado, para evento privado, estimados, total del carro y citas del panel.
2. Que el cambio de dirección o de punto que hace el equipo (`acciones-negocios`) actualice el estado del negocio.
3. Los permisos por el estado del negocio: `permiso_vigente` y `articulo_en_estado` juntas, en la 0807 de Pendientes.

**Sin empezar, esperan su turno:**
- Impuesto de un envío a otro estado: hoy sale sin impuesto y así sigue hasta que conteste el contador. No se abrió a medias: pide su tabla con fuente y fecha, su gestión en Super Admin, su guardián y otra
  mirada, y la respuesta puede ser enviar solo dentro de Pensilvania. Ojo: varios estados vecinos suman tasas locales, y la del estado sola no basta.
- C (reparto y panel) y los informes por día (0781), sobre lo de Pendientes.
- `n/[id]/page.tsx` (el estado de la dirección en los datos para buscadores), `compa/contexto-negocio.ts`, `ficha.ts`, `alcohol-reglas.ts`, `legal.ts`, `Entrar.tsx`, la portada y el pie: textos y reglas que dan por hecha Pensilvania.

## 12. Paquete 6b (24 dic): qué lleva esta rama
**Qué se unió**, sobre `claude/integracion` `e1487cde8` (el 5b y el 6, con sus pruebas al día y KP): Profesionales `e7ad59fc0`, Doctores `a14b2db42`, Bienes Raíces y Venta de Autos `0e45a17a8`, Tiendas `eef6ca631`, Transporte, Iglesias, Noche
y lo de este carril. Las migraciones de la unión son 1321–1325, 1340 y 1341; quedan libres 1326–1329.
- `1340`: `caso_partes` con todas sus ramas. Va por número después de la 1331, que no conocía las de vivienda (1046) ni las de velorio (1031). **Quien la rehaga, parte de la 1340.**
- `1341`: `archivo_se_ve` conoce la foto de un aviso de velorio. **Quien la rehaga, parte de la 1341.**

**Reglas que quedaron al unir** (no se vuelven a separar):
- Todo precio de Autos, Bienes Raíces, Viajes, Iglesias, Doctores y Profesionales se escribe en `cajaDinero` o `cajaCantidad` y se lee con `lib/dinero-comun.ts`. `lib/numero-escrito.ts` se borró y su guardián no lo deja volver.
- La dirección de otro estado se rechaza en `puntoDelAlta` (0788), que contesta «otro» y no publica.
- El aviso de un apartado soltado lo manda solo `barrerSoltados`, con su motivo; `barrerDeudas` salda ese dinero, pero no avisa.
- El seguro y «para quién» de una cita salen en el panel solo mientras la cita sigue viva, también dentro del precio de una sesión de paquete.
- La página de la fila (`/n/[id]/fila`) es una sola para clínicas (`FilaSalud`) y restaurantes (`Fila`).

**Los dos repartos** (`pruebas/reparto*.json`) son los de Integración: los mide ella al unir. Hasta entonces, `dirigidaEnPartes` y `repartoAsignado` salen en rojo aquí.
**Ya dentro (24 dic, tarde):** «dinero de citas» y «cierre de Belleza» (Integración `c59521840`, sin la 1171).
- Deshacer un «No llegó» de Doctores, o contestar «Sí fui», no deja escrito en la línea de tiempo que lo hubo; una falta discutida no cuenta; la fusión de cuentas lleva las esperas de Doctores y lo guardado de velorio.
- Un apartado soltado que debe dinero lo termina `barrerDeudas`; si la tienda se queda con un cargo, primero se suelta la cuota retenida y lo abonado vuelve a la vuelta siguiente.
**Comprobado aquí:** tipos, semgrep, redefiniciones y todos los guardianes (salvo los dos repartos); más de 130 pruebas de lo tocado en base recién sembrada, y los «al revés» de lo que cambió en la unión.
**Sin correr aquí:** la batería completa, los 9 dispositivos, el contrato con Stripe (no se pudo bajar `stripe-mock`) y `registro-nginx.test.sh` (no hay nginx). Los corre la completa.
**Los textos para REVISION y LAUNCH** ya están pegados en `docs/REVISION.md` y `docs/LAUNCH-CHECKLIST.md` (25 dic).

## 13. Lo que va encima, para el 7 (24 dic)
Son S-119, S-120 y S-121, cada uno con su guardián, su «al revés» y una mirada de otro modelo. Migraciones 1357 a 1362 y 1374: no queda ninguna libre. De la 1360 en adelante son índices para borrar avisos viejos sin recorrer la tabla. La 6b sola es la rama sin estos commits.
- S-119 usa el candado que ya traía la unión (`'intento:'`), uno solo para todos los motores. El guardián `mismoEnvio` lo exige también a los que vengan.
- **`lib/datos/exportar.ts` al unir con Servicios** (`36b0a3ced`): conservar las dos reglas. «operaciones»: su unión con `business_members m` y su columna `cobra_quien_renta_silla`, y los importes con `DE_DOCTORES`. «clientes»: su `filter`
  de la silla por fuera y `case when DE_DOCTORES then null` por dentro. Después, `dineroDeLaSilla` y `saludSinDatosAlEquipo` con sus «al revés».

**Unido encima (25 dic):** Servicios y Equipo (`b8bfb02f2`), Alta (`9e68bd00e`) y Productos (`05ee00ff9`). Lo que quien venga después no puede perder:
- `0799`: `media_foto_puesta` con la foto de la devolución de una renta (0693) y la de «No pude entrar» (0767). Con lo servido al día o en una base nueva, es la última que la define.
- `1344`: `caso_partes` con todas sus ramas, también las de velorio y vivienda. **Quien la rehaga, parte de la 1344** (ya no de la 1340).
- `0798` (en la 6b): la etiqueta de inspector mira el estado del negocio.
- `cobros.ts`: una retención suelta se suelta una sola vez; con llave pregunta por la llave y, sin ella, por su operación.
- `rentas.ts`: el freno de lo que ya no se deja cobrar va dentro del cierre fijado de los días tarde.
- Los textos de Productos para REVISION, DECISIONES (FA a FE) y LAUNCH están en `docs/relevo-productos.md`: los pega Integración.
- Los dos repartos se vuelven a medir al final. Hasta entonces, `dirigidaEnPartes` y `repartoAsignado` salen en rojo.
