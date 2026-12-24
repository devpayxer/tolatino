# Carril Servicios: formas de cobro y flujos de Belleza, Doctores, Profesionales, Hogar, Fiestas y Transporte (plan del 22 dic 2026)

> **Qué es:** el plan del carril Servicios para que los sugeridos de sus seis categorías que hoy no caben se carguen y se cobren de verdad, más los
> cuatro flujos compartidos (a domicilio, pedir a hasta 3, documentos antes de la cita, despacho), las piñatas y florerías de Fiestas sobre el motor
> de encargos de Productos (P-2) y los 56 productos de Belleza y Doctores.
> **Cuándo se construye:** cuando el contrato de formas de cobro esté en `main`. Ese contrato es una **PROPUESTA** de la sesión de Auto (22 dic, rama
> `claude/keen-mccarthy-tnz3yq`, aún no estable): un archivo por categoría en `apps/web/lib/cobro/`, la tabla `charge_kinds` y el guardián
> `formaConMotor`. Si cambia, cambian los nombres de archivo de este plan, no su orden. También hace falta **CA-7a** en `main` («Gratis» explícito CZ,
> tres grupos con licencia por estado, impuesto del artículo; `catalogo-abierto.md:137-146`).
> **Qué destraba:** **729 servicios sugeridos + 56 productos = 785.** Belleza 374 (+48 productos), Doctores 106 (+8), Profesionales 180, Transporte 69.
> Hogar y Fiestas no necesitan formas nuevas, solo flujos. De los 729, **43 son PERMISO** (Belleza 13, Doctores 30): se construyen, pero solo se ven con
> el permiso verificado del estado del negocio; hoy casi no hay reglas cargadas fuera de PA, así que en la práctica quedan apagados (ver Riesgos).
> **Reglas fijas:** todo EE. UU. (lo que varía por estado es dato); PERMISO, ABOGADO y NORMAL según `carga/tres-grupos.md`; sugeridos sin precio
> (el negocio pone el suyo); solo piezas de `packages/ui`, ES/EN, sin emoji; Auto y lo ya servido siguen igual.
> «Sin precio no sale» vale para toda forma, también `cotiza` y `visita`: el negocio pone su precio o marca «Gratis» (CZ).

## Lo que ya existe (leído en `wt-main`, c842e04; rutas de `apps/web/lib/`)

| Motor | Dónde | Qué cobra hoy |
|---|---|---|
| Citas de Belleza | `citas.ts:178` `calcular`, `:314` `enviarCita`, `:374` depósito `min(dep, total)`, `:123` lee `price_from` e `is_extra`, `:326` hasta 3 fotos | Precio por persona, opciones, extras, depósito retenido con comisión |
| Visibilidad | `visible-publico.ts:35` `CON_PRECIO_CATALOGO`; `:50` `SERVICIO_BELLEZA` **no** lo aplica | Sin precio no sale (salvo Belleza: hueco) |
| Alta del catálogo | `onb/alta-catalogo.ts:77` `verMotor` (solo conoce `rubroSvc`), `:88-94` `formaCobrable`, inserts `:118` y `:234` (no escriben `is_extra`) | Crea los sugeridos con precio 0 y apagados |
| Formas por categoría | `catalogo-kinds.ts:23` `KINDS_CAT` (sin `NEG-BELL`); `servicios.ts:22` `KINDS_SP`, `:44` `rubroSvc`, `:152` `KINDS_TRANS`, `:182` `KINDS_FIESTA`, `:203` visita de Fiestas a $0, `:207` `limpiarSP` | Validadores por motor |
| Profesionales | `pro-comun.ts:11` cons (con `cred`), `:14` cotiza con precio = «Desde $X · total por escrito»; `total-escrito.ts:33` solo `rubro='pro'`; `citas-pro.ts:29`, `:37` | Consulta y total por escrito |
| Doctores | `citas-salud.ts:68` `enviarCitaSalud`; `salud-compat.ts:33-42` `precioSalud` («Desde» solo con `esc`) | Nada se cobra en la app |
| Viajes | `viajes.ts:45` `calcularViaje`, `:135` `reservarViaje` | Asiento, privado, caja, cotiza |
| Rentas | `rentas.ts:33` `DIAS_RENTA` [1,2,3,7], `:102` `apartarRenta`, `:1049` licencia y 21+ en vehículos | Depósito, días, millas, daños |
| Inscripciones | `inscripciones-comun.ts:14` `rubroInsc` (edu, niños, deporte, fe) | Mes y semana se pagan en el lugar |
| Pedir a hasta 3 | `solicitudes.ts:600` `rubroDe` (solo auto y hogar), `:604` `candHogar`, `:640` `candAuto`, `:756` `pedirPqHogar`, `:185` `responderSolicitud`; `solicitudes-comun.ts:11-14` `PQ_K`, `admitePq`; base `0052_solicitudes_servicio.sql:14` `rubro in ('auto','hogar')` | Hogar y Auto |
| Despacho | `solicitudes.ts:1068` `EMER`, `:1077` `EMER_AUTO`, `:1085-1089` `RubroEm` y `MOTOR_EM`, `:1099` `candEm`, `:1151` `pedirEm` | Urgencias de Hogar y grúa de Auto |
| Lugar y zona | `lugar-auto.ts:60` `lugarDe`, `:95` `zonaNegocio`, `:109-114` `zonaLugar` (categorías fijas Auto y Hogar), `:157` `lugarCita` | Domicilio de Auto; casa de Hogar |
| Productos | `modulos-editor.ts:7-11` `EDITOR_PRODUCTOS` (Comida, Mercados, Tiendas); `apartados.ts` | Editor y apartado |
| Módulos por categoría | `packages/db/migrations/0004_catalogo_datos.sql:90` (BELL) y `:638` (SALUD) ya traen `shop`; Fiestas no lo trae (`:522`); Salud no trae `renta` | — |
| Encargos | **No está en main**: plan P-2 en `origin/claude/carril-productos:docs/diseno/plan/productos-p2.md` (`lib/encargos.ts`, migraciones 0543-0554) | — |

## Lo que no se toca
- Auto entero: `MOTOR_EM.auto`, `candAuto`, `EMER_AUTO`, su alta (`formaCobrable` sigue devolviendo `true` para Auto y Hogar), `kindsMinDe`.
- Hogar: `limpiarOficio` (`oficios.ts:120`) y sus 7 formas; su `pq` y sus urgencias se pasan al registro común **sin cambiar lo que hacen** (sus pruebas, iguales).
- Fiestas: `calcularFiesta` y `pedirFecha` (`fiestas-reservas.ts`); `cotiza` a un negocio sigue existiendo junto al «hasta 3».
- Viajes: asiento, privado, caja y cotiza tal como cobran hoy. Rentas de herramienta de Hogar: `DIAS_RENTA` y `costoRenta` iguales para ellas.
- El validador de cada motor se queda en su motor (contrato, punto 1). El motor de encargos de P-2 solo se llama, no se copia. Ningún guardián se afloja.

## Mandatos, en orden (primero lo que enciende más)

| # | Mandato | Sugeridos que destraba | Días | Construye |
|---|---|---|---|---|
| S-1 | Belleza entra con su motor de citas | 358 (+1 si se acepta la conversión de «por hora») | 1.5 | Opus (visibilidad, depósito, migración) + Sonnet (panel y ficha) |
| S-2 | Profesionales: desde, diagnóstico, por unidad y gratis | 180 (24 de ellos esperan CZ) | 1 | Sonnet; Opus revisa «gratis» |
| S-3 | Doctores: precios a la vista sin cobro en la app | 69 (63 si los paquetes se cobran por adelantado) | 1 | Sonnet + Opus (migración) |
| S-4 | Transporte: extras del viaje, renta desde la plantilla y pases; equipo médico por mes | 66 | 2.5 | Opus |
| S-5 | Productos en Belleza y Doctores | 56 productos | 1.5 | Opus (impuesto, receta) + Sonnet (pantallas) |
| S-6 | Pedir a hasta 3 para cualquier rubro | 27 (+ mejora Fiestas, mudanzas, Pro) | 2 | Opus |
| S-7 | A domicilio con zona, dirección y cargo de viaje | 17 (+ renta con entrega de Fiestas) | 2 | Opus |
| S-8 | Despacho para grúas de Transporte y más urgencias de Hogar | 7 | 1 | Opus |
| S-9 | Paquetes de sesiones prepagadas | 4 (+6 si Doctores también prepaga) | 2.5 | Opus |
| S-10 | Piñatas y florerías de Fiestas por encargo (P-2) | 0 nuevos (convierte los de FIESTA-20 y 30) | 1.5 | Sonnet + Opus (cobro) |
| S-11 | Documentos o fotos antes de la cita | 0 (mejora Pro, Salud, Belleza) | 2 | Opus |
| | **Total** | **728 (+1 «por hora») + 56 productos** | **18.5** | |

Días estimados, no medidos; se afinan al cerrar cada mandato. Cada mandato toca su archivo `lib/cobro/<categoría>.ts` (contrato, 3a) y, si la clave
no existe en `charge_kinds`, una migración propia («la siguiente libre») con `insert … on conflict do nothing`.

### S-1 · Belleza entra con su motor de citas
- **Objetivo:** que las 35 subcategorías de Belleza sin ABOGADO dejen de entrar con 0 servicios (las otras 5 siguen apagadas).
- **Formas:** Belleza `fijo` 173, `desde` 116, `extra` 58, `cons` 11 = **358** (13 con PERMISO: arte corporal en BELL-19 y 35). `hora` 1 («Tatuaje por
  hora», BELL-32): no se hace motor por hora; se propone al carril Catálogo pasarlo a `fijo` con opciones de 1, 2 y 3 h.
- **Motor:** el de citas ya lo cobra todo (`citas.ts:178`, `:314`, `:374`). Falta: rama de Belleza en `verMotor` (`alta-catalogo.ts:77`); `is_extra` en
  los dos inserts (`:118`, `:234`); `desde` como `price_from` (ya lo pone); aplicar `CON_PRECIO_CATALOGO` dentro de `SERVICIO_BELLEZA`
  (`visible-publico.ts:50`) en ficha y reserva.
- **Archivos y tablas:** `lib/cobro/bell.ts` (nuevo), `onb/alta-catalogo.ts`, `visible-publico.ts`, `citas.ts` (solo la lectura), editor de servicios del
  panel de Belleza (archivo no comprobado). Tablas `items`, `service_templates`, `subcategory_profiles`. Migración: clave `extra` en `charge_kinds`.
- **Depende de CA-7a:** hoy `licenses` no tiene vencimiento ni estado (`catalogo-abierto.md:159-160`); sin eso los 13 PERMISO no se cargan.
- **Casos límite:** servicio a $0 (no sale ni se reserva); «desde» con depósito mayor que el precio base (se cobra `min`); un extra sin servicio
  principal (se rechaza); persona del equipo sin precio propio; permiso de arte corporal vencido, de otro estado o estado sin regla (no sale); consulta
  gratis sin la marca CZ (no sale); «Cargo por distancia» (BELL-02) queda como extra opcional hasta S-7.
- **BU:** StyleSeat, depósito para reservar y cuota de reserva [W]; Booksy, precio y servicio móvil definidos por el negocio [W]; Fresha y Booksy,
  extras («add-ons») y «desde» en la carta [M]. Tomamos: precio y depósito del negocio, extras como líneas aparte, «Desde» solo como rótulo.

### S-2 · Profesionales: desde, diagnóstico, por unidad y gratis
- **Formas:** Profesionales `desde` 148 → `cotiza` con precio («Desde $X · total por escrito», `pro-comun.ts:14`); `diag` 3 → `cons` con `cred`
  («se descuenta si lo contratas», `:11`); `unid` 5 → `cotiza` con precio y unidad («por página»); `free` 24 → `cons` gratis con la marca CZ (CA-7a).
  = **180**. Los 180 no incluyen lo ABOGADO (se cuenta aparte y no se carga).
- **Motor:** `limpiarSP` (`servicios.ts:207`) y `total-escrito.ts`. Solo hay que construir el mapeo en `lib/cobro/pro.ts` y el rótulo de unidad.
- **Archivos:** `lib/cobro/pro.ts`, `pro-comun.ts` (rótulo de unidad ES/EN), `onb/alta-catalogo.ts` (mapeo). Sin migración nueva salvo que falte una clave.
- **Casos límite:** `cotiza` sin precio no sale (regla de hoy); la tarifa de gobierno no se suma a `cotiza`; el crédito de `cred` en el total por escrito
  (`total-escrito.ts:85`, solo en `cons`); «gratis» puesto por la plantilla y no por el negocio (no sale); notas con números de documento siguen rechazadas (`citas-pro.ts:37`).
- **BU:** H&R Block, «drop-off desde 89 USD» con estimado previo [W]; Thumbtack, precio «desde» en el perfil del profesional [M]. Tomamos: «desde»
  honesto y el total por escrito antes de contratar.

### S-3 · Doctores: precios a la vista sin cobro en la app
- **Formas:** Doctores `desde` 38 (marca `desde` en `limpiarSP` salud y en `precioSalud`, `salud-compat.ts:33-42`); `cotiza` 25 («Desde $X ·
  se cotiza en la consulta» con el precio del negocio, o «Gratis» CZ; cita de evaluación sin cobro en la app; 2 con PERMISO, transporte médico); `pack` 6 como rótulo («6 sesiones $X», se reserva la primera y se paga en el
  consultorio) si el fundador lo decide (D1). = **69**.
- **Motor:** `enviarCitaSalud` (`citas-salud.ts:68`) sin cambiar el cobro: Salud no cobra en la app. `cotiza` y `pack` entran en `KINDS_SP.salud`.
- **Archivos:** `lib/cobro/salud.ts`, `servicios.ts` (validador de salud), `salud-compat.ts`, la ficha de Salud. Migración solo si `charge_kinds` no trae las claves.
- **Casos límite:** «desde» junto con «según tus ingresos» (`esc`); con seguro que lo cubre (manda el seguro, no el «desde»); paquete con seguro;
  `cotiza` de transporte médico sin licencia verificada (no sale); el rótulo nunca crea retención.
- **BU:** Zocdoc, precio sin seguro y reserva sin pago [M]; Solv, precio de la visita sin seguro antes de reservar [M]. Ninguna vende paquetes en
  la app [M]: por eso el paquete es solo rótulo aquí.

### S-4 · Transporte: extras del viaje, renta desde la plantilla y pases; equipo médico por mes
- **Formas:** Transporte `fijo` 25 y `unid` 12 como extras del viaje o del envío (espera, hora adicional, parada adicional, cargo por distancia, caja vacía,
  recogida, por libra) = 37; `fecha` 17 → renta de vehículo (`module='renta'`, TRANS-25 a 27); `semana` 5 y `mes` 2 → pase por inscripción, pagado en el
  lugar (TRANS-06, 08, 09). Doctores `mes` 5 → renta mensual de equipo médico (SALUD-50). = **66**. `visita` 1 va a S-7; `grua` 7 a S-8.
- **Motor:** extras: **hay que construirlos** en `calcularViaje` (`viajes.ts:45`) y `reservarViaje` (`:135`), calculados en servidor. Renta: `rentas.ts:102`
  existe con licencia y 21+ (`:1049`); falta que la plantilla cree el artículo de renta, `renta` en los módulos de Salud (hoy no lo trae) y una duración de 30 días solo
  para Salud. La renta con depósito sale con el interruptor por estado y ciudad de DI; edad mínima y requisitos del vehículo quedan como dato por estado. Pases: abrir
  `rubroInsc` (`inscripciones-comun.ts:14`) a Transporte.
- **Archivos y tablas:** `lib/cobro/trans.ts`, `lib/cobro/salud.ts`, `viajes.ts`, `rentas.ts`, `inscripciones-comun.ts`, `onb/alta-catalogo.ts`. Tablas
  `items`, `operation_lines`, reservas de renta. Migración: lo que pida `charge_kinds`, `allowed_modules` de Salud y el check de rubro
  de inscripciones (`0085_inscripciones_servicios.sql:54` y `0091_iglesias_horarios.sql:55` no admiten Transporte).
- **Casos límite:** extras que cambian la mitad de cancelación; 10 paradas o 500 libras (topes); extra sin viaje; renta sin licencia revisada o menor de 21;
  renta mensual con depósito que se renueva (`rentas.ts` ya renueva a los 6 días y 20 horas); pase escolar con datos de un menor (van a lo privado, como Niños).
- **BU:** Uber, paradas adicionales y espera con cargo [M], 2 min de gracia [W]; Turo y Enterprise, edad, licencia y depósito al recoger [M];
  HopSkipDrive, viajes escolares recurrentes [M].

### S-5 · Productos en Belleza y Doctores
- **Objetivo:** que los 56 productos (Belleza 48 en BELL-37, 38 y 39; Doctores 8 en SALUD-15, 16, 50 y 51) tengan dónde ponerles precio.
- **Motor:** el editor existe (`app/panel/Menu.tsx`, `acciones-menu.ts`) y la venta también (`apartados.ts`). Falta: `NEG-BELL` y `NEG-SALUD` en
  `EDITOR_PRODUCTOS` (`modulos-editor.ts:7`) con `shop` (ambas categorías ya lo traen en `allowed_modules`), la pestaña en panel y ficha, la marca «requiere receta»
  y `tasa_articulo` (aún no existe: la crea Productos o CA-7a).
- **Tablas:** `items` (`module='shop'`); migración para la marca de receta.
- **Casos límite:** lentes de contacto sin receta (según D4); suplementos con aviso; impuesto por clase de artículo (`tasa_articulo`, CA-7a); sin
  existencias; Belleza que solo vende productos (perfil con `kinds` vacío, cambio 10).
- **BU:** Vagaro, venta en el carrito del negocio [W]; Booksy y Fresha, productos del salón en la ficha [M]; 1-800 Contacts, receta verificada antes de
  vender lentes [M].

### S-6 · Pedir a hasta 3 para cualquier rubro
- **Formas:** Belleza `cotiza` 11 (novias, quinceañeras, pelucas, tatuajes) y Doctores `hora` 16 (cuidado en casa por horas a la semana; los 16 son
  PERMISO de agencia) = **27**. Suma `hora` a `lib/cobro/salud.ts` y a su validador; en ambas el servicio solo sale con precio del negocio o «Gratis». Además se abre para Fiestas (`cotiza`, hoy a un negocio), mudanzas y fletes, y Profesionales.
- **Motor:** el de Hogar y Auto. **Hay que construir** un registro por rubro (categoría, forma que se cotiza, qué exige: casa, origen y destino, fecha,
  invitados, fotos) que reemplace `rubroDe` (`solicitudes.ts:600`), `PQ_K` y `'NEG-HOGAR'` fijo en el SQL; topes por persona por rubro.
- **Tablas:** `service_requests` (checks de rubro de `0052…:14` y siguientes) y su RLS; migración nueva.
- **Casos límite:** cuarto negocio (lo rechaza el servidor); un negocio que no contesta (el cliente pide a otro); respuesta vencida; los tres sin
  zona; Hogar y Auto exactamente igual que hoy.
- **BU:** Angi, reservar a precio o comparar presupuestos [W]; Thumbtack, cobro por contacto al negocio y quejas por leads compartidos [W]; The Knot,
  «Request Quote» y panel de presupuestos [W]; «hasta 3» de Angi [M]. Tomamos: presupuesto estructurado para comparar en columnas, contacto del cliente
  solo al elegir, «compites con 2 más».

### S-7 · A domicilio con zona, dirección y cargo de viaje
- **Formas:** Doctores `visita` 16 (12 PERMISO de agencia) y Transporte `visita` 1 (estimado de mudanza) = **17**. Suma `visita` a los validadores de Salud y Transporte, con precio del negocio o «Gratis» CZ (nunca $0 sin marca). Además: Belleza BELL-02 (el
  «Cargo por distancia» pasa de extra opcional a cargo por zona) y la renta de Fiestas con entrega, montaje y recogida.
- **Motor:** `lugar-auto.ts` (`zonaLugar :109`, `lugarCita :157`). **Hay que construir:** la categoría como parámetro (hoy fija en `:114`), los textos
  por rubro («tu carro» no sirve), el paso por `enviarCita` y `enviarCitaSalud`, el cargo de viaje por tramos que pone el negocio con topes del admin, y
  la entrega en `rentas.ts`.
- **Tablas:** `businesses.service_radius_mi`, `user_addresses`, `operation_lines` (cargo de viaje), tabla de tramos (migración nueva).
- **Casos límite:** dirección fuera de zona (no se cobra); cambio de dirección después de reservar; el negocio no confirma a tiempo; el equipo ve la cita
  sin la dirección exacta; BELL-40 sigue en ABOGADO.
- **BU:** Booksy, radio y precio de viaje del negocio, confirmación manual [W]; Glamsquad, cargo de destino y fuera de zona [W]; Handy, cancelación
  por tramos de horas [W].

### S-8 · Despacho «el primero que acepta» para grúas de Transporte
- **Formas:** Transporte `grua` 7 (TRANS-23). Conductor designado (TRANS-10) queda fuera: es ABOGADO. Más tipos de urgencia de Hogar (garaje, gotera,
  sin agua caliente; es dato en `EMER`).
- **Motor:** `candEm` (`solicitudes.ts:1099`) y `pedirEm` (`:1151`). **Hay que construir:** que las grúas de TRANS-23 entren como candidatas de `u:grua`
  o un rubro `trans`; tiempo de llegada para Transporte (el `h24` ya sale del horario, `trans-publico.ts:52`).
  Las grúas de TRANS-23 y AUTO-34 van en una sola lista (supuesto reversible).
- **Tablas:** `trans_settings` o `trade_settings`, `service_requests`; migración.
- **Casos límite:** dos aceptan a la vez (un ganador); nadie acepta (sin cobro, aviso claro); grúa fuera de zona; el cliente cancela tras aceptar.
- **BU:** Honk, oferta a los cercanos con precio por adelantado y pago al proveedor si se cancela tarde [W]; Uber, gracia y sin cargo si el conductor se
  atrasa [W].

### S-9 · Paquetes de sesiones prepagadas
- **Formas:** Belleza `pack` 4 (BELL-10, 24 y 28) y, si D1 lo pide, Doctores `pack` 6.
- **Motor:** no hay. **Hay que construirlo:** paquete = N sesiones de servicios definidos, precio, caducidad; saldo como libro de movimientos; canje al reservar.
- **Tablas nuevas:** paquetes, compras y movimientos de saldo (solo inserción), con RLS; migración.
- **Casos límite:** dos reservas a la vez con la última sesión; cancelación tardía (consume); el negocio cancela (devuelve); paquete vencido; reembolso de lo no usado.
- **BU:** Vagaro, caducidad, compartir con familia y reembolso parcial [W]; Mindbody, la cancelación tardía descuenta sesión (guía no oficial) [W].

### S-10 · Piñatas y florerías de Fiestas por encargo
- **Objetivo:** las piñatas (FIESTA-20) y flores (FIESTA-30) de catálogo como producto por encargo con fecha; las de personaje o a medida siguen como `cotiza`.
- **Motor:** `lib/encargos.ts` de P-2 (no está en main; este mandato espera a P-2). **Hay que construir:** `shop` para `NEG-FIESTA` en `EDITOR_PRODUCTOS` y en sus `allowed_modules` (migración), filas
  en `item_encargo` y `encargo_settings`, la llamada desde la ficha de Fiestas y las pantallas compartidas de P-2. Entrega de flores: espera P-2b.
- **Casos límite:** fecha antes de la anticipación; cupo del día lleno; cancelar cuando ya empezó la preparación; foto de referencia de otra persona.
- **BU:** Etsy, pedido personalizado con fecha y anuncio privado [W]; 1-800-Flowers, fecha y corte según la zona horaria [W]; Publix, anticipación de 24 h
  (de P-2) [W].

### S-11 · Documentos o fotos antes de la cita
- **Objetivo:** el negocio arma por servicio la lista de lo que pide (foto, documento, pregunta; obligatorio u opcional); el cliente reserva primero y sube
  después, con «faltan N». Para trámites de Pro, admisión de Salud y referencia de Belleza.
- **Motor:** fotos privadas (`fotos-privadas.ts`) y las fotos de la cita (`citas.ts:326`). **Hay que construir:** la lista por servicio (clave nueva en
  `ask`), PDF, cifrado, retención y borrado, y quién lo ve. Hoy Salud y Pro no aceptan adjuntos.
- **Tablas:** `media` (nuevo `owner_kind` o tabla de requisitos), registro de accesos (solo inserción); migración.
- **Casos límite:** archivo que no es imagen ni PDF; documento de otra persona; cita cancelada (se corta el acceso); cuenta borrada.
- **BU:** Zocdoc, formularios y fotos de seguro tras reservar, recordatorios a 48 h, 24 h y 90 min [W]; Fresha, formulario ligado al servicio [W]; H&R Block,
  subir o fotografiar documentos en la app [W].

## Lo sensible (cada regla es una prueba; lo revisa otro modelo en una ronda de dos miradas: permisos y datos; dinero y carreras). Las de dinero, permisos y datos nacen con su guardián y su «al revés» (CE)

| Pieza | Comprobaciones |
|---|---|
| S-1 Belleza | 1) un servicio a $0 no sale ni se reserva por ficha ni por acción directa; 2) el depósito es `min(dep, total)` calculado en servidor, el precio del cliente se ignora; 3) la comisión se cobra sobre el depósito y nunca pasa de él; 4) un extra sin su servicio se rechaza; 5) PERMISO sin permiso, vencido, de otro estado o con estado sin regla no sale ni se reserva; 6) al vencer el permiso se oculta solo; 7) el alta nunca pone la marca «gratis»; 8) Auto sigue creando sus mismos sugeridos (prueba de antes, igual) |
| S-2 Profesionales | 1) «gratis» solo con la marca del negocio; 2) `cotiza` sin precio no sale; 3) el total por escrito descuenta `cred` una sola vez; 4) la tarifa de gobierno no entra en `cotiza`; 5) las subcategorías ABOGADO siguen apagadas |
| S-3 Doctores | 1) ninguna forma de salud crea retención ni cobro; 2) el rótulo no saca datos de salud en avisos ni reseñas (`op_private`); 3) `cotiza` de transporte médico sin licencia no sale |
| S-4 Transporte y rentas | 1) el total con extras sale del servidor; 2) los extras cuentan en la mitad de cancelación; 3) topes de unidades; 4) renta de vehículo sin licencia revisada o menor de 21 no se entrega; 5) depósito retenido y renovado; 6) los 30 días solo para Salud, Hogar sigue en 1, 2, 3 y 7; con el interruptor de DI apagado no se apartan rentas nuevas y las vivas terminan; 7) pases sin cobro en la app; 8) datos del menor del pase escolar solo para el negocio |
| S-5 Productos | 1) impuesto por clase de artículo con `tasa_articulo`; 2) un producto con receta no se aparta sin cumplir D4; 3) existencias con candado; 4) receta e impuesto guardados en lo ya cobrado no cambian |
| S-6 Hasta 3 | 1) un cuarto envío lo rechaza el servidor; 2) teléfono y dirección del cliente no llegan hasta que elige; 3) las fotos las ven solo los 3; 4) topes por persona y día por rubro; 5) RLS de `service_requests` por lado; 6) agencias de cuidado sin licencia verificada no son candidatas; 7) Auto y Hogar igual que hoy |
| S-7 Domicilio | 1) la dirección se valida con PostGIS antes de cobrar; 2) fuera de zona no se cobra; 3) el cargo de viaje es línea aparte calculada en servidor dentro de los topes del admin; 4) la dirección exacta solo tras confirmar (`lugarCita`); 5) el equipo no la ve exacta; 6) borrar la cuenta borra la dirección guardada |
| S-8 Despacho | 1) un solo ganador con candado; 2) dirección exacta solo al ganador; 3) se autoriza al pedir y se captura al completar; 4) nadie acepta = sin cobro; 5) tope por persona y día; 6) la línea del 911 sale siempre; 7) sin licencia verificada de su estado no es candidata |
| S-9 Paquetes | 1) el saldo es la suma del libro, nunca un número editable; 2) dos canjes de la última sesión: entra uno; 3) cancelar a tiempo devuelve la sesión una vez; 4) tardía la consume; 5) reembolso de lo no usado con regla escrita antes de pagar; 6) caducidad como dato por estado (estado sin regla = no se vende) |
| S-10 Encargos | La lista de 9 reglas de P-2 tal cual, corrida sobre una piñatería y una florería |
| S-11 Documentos | 1) solo el negocio de esa cita y la persona los ven; 2) enlaces firmados que caducan; 3) cada acceso queda anotado (solo inserción); 4) se borran al plazo y con la cuenta; 5) solo JPEG, PNG, HEIC convertido y PDF, con tope de tamaño; 6) cita cancelada corta el acceso |

## Decisiones del fundador
1. **Paquetes de sesiones (Belleza 4, Doctores 6):** ¿se cobran por adelantado en la app o se anuncian y se pagan en el lugar? Recomiendo: Doctores en el
   lugar ya (S-3) y Belleza prepagado en S-9, o a `DESPUES-DE-ABRIR.md` si aprieta: son 4 sugeridos por 2.5 días de dinero prepagado.
2. **Pedir a hasta 3:** ¿se le cobra al negocio por cada pedido que recibe? Recomiendo: no; si algún día, solo sobre trabajo aceptado.
3. **Barbero a domicilio (BELL-02)** está NORMAL y Belleza a domicilio (BELL-40) está en ABOGADO por la misma pregunta (cosmetología fuera del salón).
   Recomiendo: BELL-02 al mismo paquete del abogado (el más estricto); el flujo de S-7 se construye igual.
4. **Productos con receta y suplementos:** lentes de contacto (SALUD-15 y 16), nebulizador (SALUD-50) y suplementos y hierbas (BELL-37 y 38). Recomiendo: los de receta en ABOGADO
   hasta su revisión; suplementos NORMAL con aviso «no sustituye el consejo de un médico».

## Riesgos y lo que no se comprobó
- El contrato de formas es propuesta y CA-7a no está en main: S-1, S-2 (gratis), S-5 (impuesto) y todo lo PERMISO dependen de ellos.
- **Destrabar no es encender:** los 16 `hora` y 12 de los 16 `visita` de Doctores son PERMISO con claves que aún no existen en `license_kinds`
  (`licencia_agencia_cuidado_casa`, `licencia_agencia_salud_casa`, `licencia_cuidado_adultos_mayores`, `licencia_hospicio`); sin la clave y la regla del
  estado quedan apagados. Lo mismo los 2 de transporte médico (`licencia_transporte_medico`) y los 13 de arte corporal
  de Belleza (`permiso_arte_corporal`): ninguna de esas claves está en las migraciones.
- **Fiestas `visita` 45:** `no-cabe.md` los cuenta como «entran», pero `limpiarFiesta` los deja en $0 (`servicios.ts:203`) y `formaCobrable` los descarta:
  hoy no se crean. Necesitan la marca CZ puesta por el negocio. Hay que corregir el conteo.
- Doctores: `catalogo-abierto.md:147` dice 76 sin forma; los datos dan 106 (y dice Belleza 361 y Transporte 73; los datos dan 374 y 69). Hay que reconciliarlo.
- BELL-40 en ABOGADO deja el domicilio de Belleza casi solo para BELL-02 (ver D3). Conductor designado (TRANS-10) fuera del despacho por ABOGADO.
- No comprobé: el archivo del editor de servicios de Belleza; los `allowed_modules` en una base viva (leí las migraciones); los campos de `trans_settings`;
  `acciones-oficios.ts`, `fiestas-comun.ts` y `salud-publico.ts`.
- BU: la red no dejó leer las páginas de las apps; [W] es solo el extracto del buscador y [M] es memoria sin confirmar.
- No corrí pruebas, build ni consultas: nada de esto está verificado en ejecución. Los días son estimados.
- P-2 es plan (no hay `lib/encargos.ts` en main); la entrega de flores espera P-2b. S-10 no arranca antes.

## Cierre por categoría y flujos sin mandato (coordinadora, 22 dic)
- **Cada categoría termina con su propio mandato de cierre**, como el E de Auto: alta, página, panel, Super Admin, Mi cuenta, ayuda, una prueba por
  familia, comparación con dos apps grandes y capturas. Cargar la lista no cierra la categoría.
- **Sin mandato todavía:** (1) Doctores: sala de video para consultas; (2) Profesionales: tarifa y tipo de cambio de remesas (con licencia y abogado).

## Relevo (22 dic · decisión del fundador transmitida por la coordinadora: dos categorías a la vez, cada una cerrada con su OK)
Orden: Comida y Hogar; después Mercados y Belleza; luego Tiendas y Profesionales. Este carril no abre nada después de S-2.
**S-6, S-7 y S-8 tocan también a Hogar:** si Hogar las necesita, las construye la sesión de Auto y Hogar con el diseño de este plan; el carril Servicios las reutiliza, no las rehace.

| | Belleza | Profesionales |
|---|---|---|
| **Hecho** | Lista (396: 320 normales, 13 permiso, 63 abogado; 0600-0601), motor de citas, edad y preguntas por servicio, íconos y una fila (S-1, S-1b servidas), 6 controles de subcategoría (0570, Auto). Edad por sugerido y marcas (0603, servida con S-2). APAGADA | Lista (509: 408 normales, 9 permiso, 92 abogado; 0602), «Desde $X por página», «Gratis» solo con su marca, íconos y una fila, próxima hora desde la agenda (`lib/proxima-hora.ts`), textos del video, 11 controles de subcategoría (0602). Servida (6b7c1900). APAGADA |
| **Falta para cerrarla** | Nota libre y datos de salud antes de abrir; mandato de cierre (alta, página, panel, Super Admin, Mi cuenta, ayuda, una prueba por familia, dos apps, capturas) | Remesas (tarifa y cambio, con licencia y abogado); enlace de video; revisión de abogado de Despacho de camiones; mandato de cierre completo |
| **Comprobado** | `belleza-catalogo` (base, panel, ficha y reserva; teléfono, computadora, inglés), `belleza-sin-cambios`, «al revés» de edad y marcas | `pro-catalogo` (base, editor, ficha, categoría; teléfono, computadora, inglés), `gratis-motores`, `cat-familias-icono` |
| **Sin comprobar** | El alta y el Super Admin en pantalla con la categoría encendida; cada familia por separado; cuántos negocios reales hay en subcategorías controladas (en el sandbox no se puede contar desde aquí) | Lo mismo, y la reserva entera en pantalla de cada forma de cobro (en la base sí se probó) |

**S-2 cerrada con el OK del fundador** (22 dic: «OK a Profesionales», transmitido por la sesión coordinadora); Profesionales queda apagada. **Condición para encenderla:** (1) el alta y la reserva completa de cada forma de cobro probadas en pantalla con la categoría encendida; (2) el enlace de las citas por video (en LAUNCH, BLOQUEA ABRIR).

**Motor de citas, compartido (22 dic, sin construir aquí).** Lo arregla Auto en `docs/diseno/plan/citas-dinero-salidas.md` (su rama). Lo que alcanza a Belleza, Profesionales y Doctores, leído en el código, sin reproducirlo en pantalla:
- **S5:** el negocio no puede mover, cancelar ni pasar una cita confirmada (`citas-flujo.ts:278`, «otra hora» solo con la solicitud pendiente; `:297`). En Belleza con sillas rentadas el precio y el depósito son de cada silla;
  en Profesionales y Doctores solo atiende quien tiene licencia verificada (`citas-salud.ts`, `preparar`): pasar la cita a otra persona tiene que respetar las dos cosas.
- **S3:** si nadie atiende al cliente no hay salida: la Ayuda exige una cita terminada (`ayuda-cita.ts:187`).
- **«No llegó» en Belleza** se puede marcar desde el minuto de la cita y el depósito se queda, aunque la tolerancia que ve el cliente sea de 15 min (`citas-flujo.ts:348-350`; `Estado.tsx:378`).
- **S4 en Profesionales:** pasada la consulta (`consulted`, `quote`, `hired`) el cliente ya no puede cancelar (`citas-flujo.ts:423`).
- **Al mover una hora** quedan las marcas `rec24` y `rec2` de la anterior: el recordatorio de la hora nueva no sale (`citas-flujo.ts:224-233`, `:384`, `:455`).
- **D4 y D5 en Belleza:** «Terminada · cobrar» no guarda el total final ni cómo se pagó (`citas-flujo.ts:355-357`).
- **S9** (franja) no aplica: ninguna de las tres vende franjas.
