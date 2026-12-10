# La Puerta — flujo completo (app del portero · panel del negocio · Super Admin)

> Fase: **solo diseño compuesto con captura**, para el OK del fundador. Nada de esto está
> conectado a la base. Las pantallas viven en `/diseno-puerta` (404 en producción, datos de
> ejemplo) y se abren con `?p=<id>` y `&l=en`.
> Vara de medir: Eventbrite Organizer, Dice, Ticketmaster Presence.
> Base que ya existe y no se rehace: `apps-delivery-checkin.md` §2, `fase6-eventos.md`
> (migraciones 0112/0113: `door_staff`, `door_sessions`, `ticket_scans`, `door_incidents`,
> `door_packages`, `door_syncs`, `door_table_numbers`), `apps/web/app/(puerta)/puerta/*`,
> `panel/EventosPuerta.tsx`, `admin/PuertaAdmin.tsx`.

## 0. Lo decidido que manda aquí

- **D1.** El portero solo escanea. En la V1 no se venden boletos en la puerta.
- Nadie escanea anónimo: cuenta por código al teléfono (OTP) o código del negocio.
- Fuera de la V1: chat entre porteros (DA-18), foto en incidencias (DA-17), QR rotativo y
  malla entre teléfonos (DA-20). En las pantallas se dice con una nota sobria, no se esconde.
- El fundador pidió cerrar el triángulo con: (a) historial de check-in y monitor en vivo en el
  panel; (b) cola de incidencias escaladas en el Super Admin; (c) exportar lista y cierre de la
  noche en CSV, en panel y admin; (d) mesas: llegada y entregas (pulsera, paquete) en app y panel.
- El portero ve nombre e inicial; nunca teléfonos, correos ni lo que pagó cada quien.

## 1. El flujo de punta a punta (portero)

1. **Invitación.** El negocio agrega al portero por teléfono (panel `pan-invitar`): alcance
   «este evento» o «todos mis eventos», puerta asignada, vence sola. Sale un SMS con enlace y
   un código de 6 caracteres.
2. **Entrar** (`pta-entrar`, `pta-codigo`). Teléfono + OTP, o código del negocio. Sin
   invitación vigente no hay nada que escanear: estado vacío con «pídele al organizador».
3. **Elegir evento y puerta** (`pta-eventos`, `pta-puerta`). Solo los eventos donde está
   invitado y que abren hoy; la puerta ya viene sugerida por la invitación.
4. **Descargar la lista** (`pta-descarga`). Antes de abrir, baja la lista firmada (438
   boletos) para poder trabajar sin señal. Sin lista no se abre la puerta.
5. **Escanear** (`pta-escanear`). Pantalla completa oscura, visor, tres cifras vivas (adentro,
   faltan, rechazados), último escaneo, linterna, contador de entradas y búsqueda al pulgar.
6. **Veredicto** a pantalla completa, un color y una palabra (se lee a un brazo de distancia,
   de noche):
   - Verde · `pta-valido`, `pta-valido-mesa` (mesa: número y lo que hay que entregar),
     `pta-transferido` (boleto regalado: vale el nuevo dueño), `pta-sin-senal-valido`.
   - Ámbar · `pta-grupo` (un QR, varias entradas: cuenta los que entran ahora),
     `pta-pide-id` (edad mínima: confirmar ID antes de marcar), `pta-aforo-lleno`,
     `pta-puerta-cerrada`.
   - Rojo · `pta-ya-entro` (dónde, cuándo y con quién entró), `pta-otro-evento`,
     `pta-devuelto`, `pta-anulado`, `pta-falso`.
   Lo válido sigue solo a los 3 s; lo ámbar y lo rojo esperan un toque. Cada rojo trae su
   «qué hago» en una línea y, si aplica, «Reportar».
7. **Salidas y reentrada** (`pta-salidas`). Si el evento lo permite, el mismo QR marca salida
   y deja volver; el aforo baja.
8. **Buscar y entrada a mano** (`pta-buscar`, `pta-manual`). Por nombre o últimos 4 del
   boleto; la entrada a mano exige motivo (sin batería, QR no se lee…) y queda marcada.
9. **Lista y aforo** (`pta-lista`, `pta-aforo`). Quién falta, quién entró, por tipo; aforo
   total y por puerta con aviso al 90 % y freno al 100 %.
10. **Mesas** (`pta-mesas`, `pta-mesa`). Llegada de la mesa, número, y entregas con contador
    (pulseras 4/4, paquete 0/1) y nota para el equipo.
11. **Incidencias** (`pta-incidencia`). Tipos fijos, texto corto, sin foto. Seguridad muestra
    primero «Llamar al 911».
12. **Equipo** (`pta-equipo`). Quién está en cada puerta y cuántos dejó entrar. Sin chat.
13. **Sin señal** (`pta-sin-senal`, `pta-sync`). Se sigue escaneando contra la lista
    descargada; la cola se sube sola y avisa de los repetidos que aparezcan al subir.
14. **Cierre** (`pta-cierre`). Cifras de su puerta y de la noche; no deja cerrar con
    escaneos por subir; al cerrar se borra la lista del teléfono.
15. **Sesión revocada** (`pta-revocada`). Si el negocio revoca el teléfono, la app se queda
    sin lista en el acto y lo dice sin drama.

## 2. Todos los estados límite y dónde se ven

| Caso | App del portero | Panel | Super Admin |
|---|---|---|---|
| Sin señal | `pta-sin-senal`, `pta-sin-senal-valido`, `pta-sync` | «23 sin conexión (subió 11:21 PM)» por portero en `pan-monitor`; filtro en `pan-historial` | filtro «Sin conexión» y reloj del teléfono en `adm-auditoria` |
| Ya usado en otra puerta | `pta-ya-entro` (puerta, hora, portero) | fila «Ya entró» con la primera entrada | fila con «1.ª entrada: VIP 10:17 PM» |
| Otro evento | `pta-otro-evento` | cuenta en rechazados | rechazados |
| Anulado / devuelto | `pta-anulado`, `pta-devuelto` | fila «Devuelto» | fila + incidencia si entró sin conexión |
| Código que no es nuestro | `pta-falso` | «QR no válido» | idem |
| Edad mínima | `pta-pide-id` | regla «Pedir ID · 21+»; incidencia «Edad» | tipo «Edad» en la cola |
| Grupo parcial | `pta-grupo` (2 de 5) | «2 de 5» en historial | «grupo» en la columna cómo |
| Aforo lleno | `pta-aforo-lleno`, `pta-aforo` | alerta ámbar + «Subir el aforo» en `pan-monitor` | cambio de aforo en el registro del negocio |
| Puerta cerrada por hora | `pta-puerta-cerrada` | regla «Hora de cerrar la puerta» | — (queda en reglas) |
| Sesión revocada | `pta-revocada` | «Revocar este teléfono» en `pan-monitor` | sesión «Revocada 1:30 AM» + registro |
| Cámara negada | `pta-camara-negada` (abrir ajustes / buscar a mano) | — | — |
| Poca luz | `pta-poca-luz` (linterna sugerida) | — | — |
| Repetido al subir | `pta-sync` | «1 repetido» por portero | «Repetidos 4 · 1 sin conexión»; incidencia automática |

**Aforo (decidido en la revisión de 964cd51b):** el aforo nunca se pasa. Con el freno al 100 % encendido, cuenta todo lo que entra en línea:
boletos, RSVP, conteo **y la Noche** (lista de reservas); la Noche también respeta la hora de cerrar la puerta. Lo que llega **sin conexión**
(`puerta_registrar_offline`) **no frena**: la persona ya entró cuando el teléfono lo decidió sin señal; se registra tal cual, se ve en el
monitor (puede quedar por encima del aforo) y, si no valía, deja su incidencia. Los candados van siempre en el mismo orden (fecha → contador de
la puerta → contador por hora), para que subir una cola y escanear en línea a la vez no se traben.

## 3. Panel del negocio (Eventos → evento → Puerta)

Cinco pestañas: **Porteros y reglas · En vivo · Historial · Mesas · Cierre.**

- `pan-porteros` — porteros (activo / invitado, alcance, puerta), reglas (reentrada, pedir ID,
  **avisarme al 90 %**, **detener al 100 %**), hora de cerrar la puerta, aforo por puerta y
  **lo que se entrega a las mesas** (pulsera, paquete).
- `pan-invitar` — teléfono, alcance, puerta, vista previa del SMS.
- `pan-monitor` — alerta de aforo, cuatro cifras, entradas por hora, por puerta, por portero
  (cerrar su puerta / revocar teléfono), incidencias (cerrar / **escalar a To'Latino**), mesas.
- `pan-historial` — quién escaneó qué, cuándo, en qué puerta y cómo. Buscador, filtros por
  resultado y por puerta/portero, tabla densa en computadora y filas en teléfono, exportar CSV.
  No se edita ni se borra.
- `pan-mesas` — llegadas y entregas; el negocio también puede marcar.
- `pan-cierre` — cifras de la noche, pico, por puerta y portero, resumen por tipo, y dos
  descargas CSV: lista de asistencia y cierre de la noche.

## 4. Super Admin (Contenido y oferta → Eventos y boletos)

- `adm-incidencias` — cola de incidencias escaladas en **todas las ciudades**, con estados
  (Nueva · En revisión · Esperando al negocio · Resuelta), tipo, prioridad, plazo (24 h;
  seguridad 4 h) y dueño. En computadora, lista + detalle al lado.
- `adm-incidencia` — detalle: estado, datos, línea de tiempo, boletos y escaneos relacionados,
  nota interna (el negocio nunca la ve), resolver con motivo / escribir al negocio / pasar.
- `adm-auditoria` — auditoría de la puerta de un evento, solo lectura: sesiones de portero,
  todos los escaneos con hora del servidor, lo que hizo el negocio en la puerta, y tres
  exportaciones CSV que piden motivo y quedan auditadas.

## 5. Espejo: cada opción en las tres puntas

| Opción | Panel (se decide) | App (se cumple) | Admin (se controla) |
|---|---|---|---|
| Porteros y alcance | `pan-porteros`, `pan-invitar` | `pta-entrar`, `pta-eventos` | registro «Invitó a un portero» |
| Puerta asignada / aforo por puerta | `pan-porteros` | `pta-puerta`, `pta-aforo` | registro de cambios de aforo |
| Reentrada | interruptor | `pta-salidas` | filtro «Salidas» |
| Pedir ID | interruptor | `pta-pide-id` | tipo «Edad» |
| Aviso 90 % / freno 100 % | interruptores + alerta | `pta-aforo`, `pta-aforo-lleno` | visible en auditoría |
| Hora de cierre | chips | `pta-puerta-cerrada` | reglas del evento |
| Entregas de mesa | config + `pan-mesas` | `pta-valido-mesa`, `pta-mesa` | cifras en el cierre CSV |
| Cerrar puerta / revocar teléfono | `pan-monitor` | `pta-cierre`, `pta-revocada` | sesiones + registro |
| Incidencias | cerrar / escalar | `pta-incidencia` | `adm-incidencias`, `adm-incidencia` |
| Historial | `pan-historial` | «Entradas» (su puerta) | `adm-auditoria` |
| Exportar | `pan-historial`, `pan-cierre` | — (el portero no exporta) | `adm-auditoria` con motivo |

## 6. Lista de pantallas (id · piezas de `@tolatino/ui`)

Marco común de la app: `Cabeza` + `kpiOscuro` + `EstadoPuerta` + `Hoja` (ya aprobados) y
`PanelBloques` dentro de la hoja. Panel: `PanelBloques`. Admin: `AdminBar`, `AdminNav`,
`KpiRow`, `QueueCard`, `DenseTable`, `AuditLog`, `AdminNote`, `Pager`.

**App del portero (35)**

| # | id | Piezas |
|---|---|---|
| 01 | pta-entrar | head, field, acts, note |
| 02 | pta-codigo | head, field (código), acts |
| 03 | pta-eventos | head, rows, empty |
| 04 | pta-puerta | head, rows, kv, acts |
| 05 | pta-descarga | **Descarga/Progreso (nueva)**, note |
| 06 | pta-escanear | **Visor, Cifras, Ultimo, Pulgar (nuevas)**, BottomNav |
| 07–11 | pta-valido, pta-valido-mesa, pta-grupo, pta-pide-id, pta-transferido | **Veredicto (nueva)** |
| 12–16 | pta-ya-entro, pta-otro-evento, pta-devuelto, pta-anulado, pta-falso | **Veredicto** |
| 17–18 | pta-aforo-lleno, pta-puerta-cerrada | **Veredicto** |
| 19 | pta-salidas | **Veredicto** (salida / vuelve) |
| 20 | pta-poca-luz | **Visor** + pastilla |
| 21 | pta-camara-negada | **Visor** estado sin permiso, Button |
| 22–23 | pta-sin-senal, pta-sin-senal-valido | Visor + EstadoPuerta; Veredicto |
| 24 | pta-sync | head, rows, note |
| 25 | pta-buscar | search, rows |
| 26 | pta-manual | head, kv, chips (motivo), field, acts |
| 27 | pta-lista | chips, rows |
| 28 | pta-aforo | kpis, rows, note |
| 29 | pta-mesas | kpis, chips, rows |
| 30 | pta-mesa | head, rows (interruptor), chips (número), **Entregas (nueva)**, field, acts |
| 31 | pta-mas | rows |
| 32 | pta-incidencia | chips (tipo), field, acts, note |
| 33 | pta-equipo | rows, note |
| 34 | pta-cierre | kpis, rows, note, acts |
| 35 | pta-revocada | empty, acts |

**Panel (6)** — 36 pan-porteros (tabs, group, rows, chips, note) · 37 pan-invitar (field,
chips, kv, acts) · 38 pan-monitor (note, kpis, chart, rows, acts) · 39 pan-historial (search,
chips, **DenseTable en el panel** / rows, Pager, note) · 40 pan-mesas (kpis, chips, rows,
**Entregas**) · 41 pan-cierre (note, kpis, chart, rows, acts).

**Super Admin (3)** — 42 adm-incidencias (KpiRow, chips, QueueCard) · 43 adm-incidencia
(chips, kv, timeline, rows, field, acts, AdminNote) · 44 adm-auditoria (KpiRow, rows,
DenseTable, Pager, AuditLog, AdminNote).

### Piezas nuevas para aprobar

Compuestas solo con primitivas y tokens del sistema; viven en
`apps/web/app/diseno-puerta/piezas.tsx` hasta el OK y entonces suben a `packages/ui`.

1. **Veredicto** — resultado del escaneo a pantalla completa (3 tonos, palabra, nombre,
   motivo, contador de grupo, datos, acción al pulgar, avance automático).
2. **Visor** — marco de cámara con esquinas, pastilla de aviso y estado «sin permiso».
3. **Cifras** — tres cifras vivas sobre oscuro con barra de aforo.
4. **Pulgar** — tres botones grandes al pie (linterna · entradas · buscar).
5. **Ultimo** — línea del último escaneo.
6. **Descarga / Progreso** — tarjeta de descarga de la lista.
7. **Entregas** — fila con contador − N/M + para lo que se entrega a una mesa.
8. **DenseTable en el panel** — la pieza existe; es su primer uso fuera del Super Admin.

## 7. Cambios de base que harán falta (descritos; **sin migración todavía**)

Todo con `city_id`, estados en vez de borrados y auditoría solo inserción.

1. `door_incidents`: `escalated_at`, `escalated_by`, `escalation_reason`, `admin_state`
   (`nueva`·`en_revision`·`esperando_negocio`·`resuelta`), `admin_owner_id`, `priority`,
   `due_at`, `resolved_at`, `resolution_reason`, `source` (`portero`·`negocio`·`sistema`).
   Índice parcial por `(admin_state, due_at)` donde está escalada.
2. `door_incident_events` (solo inserción): cambios de estado, notas internas, mensajes al
   negocio. La nota interna nunca sale por la API del panel.
3. `event_door_rules` (o columnas en la regla del evento): `capacity_alert_pct` (90),
   `capacity_stop` (bool), `door_close_at`. Aforo por puerta ya existe en 0113.
4. `event_handout_types`: por evento, qué se entrega (nombre, `per` = persona|mesa, a qué
   tipos de boleto aplica, activo).
5. `table_arrivals`: llegada de la mesa (orden/mesa, `arrived_at`, puerta, sesión, número).
6. `table_handouts` (solo inserción, con contramovimiento): tipo, cantidad (+/−), quién,
   sesión, hora. El total es derivado y cacheado, nunca editable.
7. `door_sessions`: `revoked_at`, `revoked_by`, `revoke_reason`, `clock_skew_ms`.
8. `ticket_scans`: confirmar `offline` (bool), `device_at` + `server_at`, `manual_reason`,
   `first_scan_id` para repetidos; índices `(event_id, server_at desc, id)` para paginar por
   cursor y `(event_id, door_id)`, `(event_id, session_id)`.
9. `door_exports` (solo inserción): quién exportó qué, cuándo, motivo (admin), filas.
10. Derivado por evento y puerta para el monitor (adentro, entraron, rechazados, por hora):
    contadores mantenidos por el servidor; el monitor no cuenta escaneos en cada carga.
11. RLS: el portero solo lee/escribe su sesión viva del evento invitado; el negocio, sus
    eventos; exportar exige permiso (`evt:exportar` en admin). CSV sin teléfonos ni correos.

## 8. Pruebas

- **Punta a punta:** invitar → entrar → descargar → escanear cada veredicto; grupo parcial;
  reentrada; a mano con motivo; mesa con entregas; incidencia → escalar → resolver en admin;
  cierre con cola pendiente (no deja) y sin ella; revocar a mitad de noche.
- **Sin conexión:** escanear sin red, volver, subir; mismo boleto en dos puertas sin red →
  un repetido y una incidencia automática.
- **Concurrencia:** dos puertas, mismo QR a la vez: una sola entrada; aforo al 100 % con dos
  escaneos simultáneos no pasa de 450.
- **Al revés (guardianes):** portero revocado no escanea; portero de otro evento no lee la
  lista; el panel no ve la nota interna; el CSV no trae teléfonos; el historial no se edita;
  un escaneo sin sesión es rechazado; `/diseno-puerta` da 404 en producción.
- **Visual / accesibilidad / velocidad:** los 9 dispositivos; veredicto con contraste AA;
  objetivos de toque ≥ 48 px; veredicto en < 300 ms con la lista en el teléfono.
- **Ayuda:** `docs/ayuda/puerta-*.md` ES/EN (portero, negocio, soporte) antes de producción.

## 9. Pasos para construir (regla 14)

| # | Paso | Modelo | Lo revisa |
|---|---|---|---|
| 1 | Subir las piezas nuevas aprobadas a `packages/ui` con su ficha | Sonnet | Fable |
| 2 | Migración: escalado de incidencias, entregas, llegadas, reglas, exportaciones, RLS | Opus | Fable (modelo distinto) |
| 3 | Contadores del monitor y concurrencia del escaneo (aforo, repetidos) | Opus | Fable |
| 4 | App: veredictos, visor, grupo, ID, salidas, sobre lo que ya existe | Sonnet | Fable |
| 5 | App: sin conexión, cola, repetidos al subir, sesión revocada | Opus | Fable |
| 6 | App: mesas, entregas, incidencias, equipo, cierre | Sonnet | Fable |
| 7 | Panel: reglas nuevas, monitor, historial, mesas, cierre | Sonnet | Fable |
| 8 | Exportar CSV (panel y admin) con permiso y auditoría | Opus | Fable |
| 9 | Admin: cola de incidencias, detalle, auditoría | Sonnet | Fable |
| 10 | Guardianes y «al revés» de lo sensible; ampliar el guardián de maquetas a `/diseno-puerta` (cambio de CI, va solo) | Opus | Fable |
| 11 | Pruebas de punta a punta y reparto | Sonnet | Fable |
| 12 | Catálogo ES/EN, `docs/ayuda/`, listas | Haiku | Fable |
| 13 | Revisión final de las tres puntas y casos límite | Fable | — |

## 10. Decisiones tomadas en este encargo (lo más seguro y reversible)

- Barra del portero: **Escanear · Buscar · Lista · Mesas · Más**; el aforo queda en la
  cabecera (siempre visible) y su detalle en «Más».
- El escaneo y los veredictos son oscuros a pantalla completa; las listas conservan el marco
  aprobado (cabeza oscura + hoja clara). Una lista toda oscura pediría una variante oscura de
  los bloques del sistema: se pregunta antes.
- Lo que el portero ve de una persona: nombre e inicial, tipo de boleto y últimos 4.
- El freno al 100 % es una regla del negocio (encendida por defecto); el negocio puede subir
  el aforo desde el monitor y queda en el registro.
- Escalar a To'Latino lo hace el negocio, no el portero; el sistema escala solo los
  repetidos sin conexión y los intentos en serie con el mismo QR.
- No se tocó ningún guardián: ampliar `maquetas9wSoloPruebas` a esta ruta es un cambio de CI
  que va solo (paso 10). La página ya hace el 404 en producción por su cuenta.
