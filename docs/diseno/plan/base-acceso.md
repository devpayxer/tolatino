# La base: mínimo privilegio por servicio y RLS en las tablas delicadas (BM, E5)

Decisión BM (10 dic): no RLS por cada tabla. **Mínimo privilegio por servicio** (la app sin DDL ni borrado de
auditoría, migraciones con otro rol, réplica de solo lectura) y **RLS solo en las tablas de datos delicados**
(documentos y antecedentes del repartidor, mensajes, datos de pago, niños). Corrige PLAN §3.3 «Acceso» y §Seguridad.

La regla de siempre no cambia: **el servidor decide**. Ningún cliente toca la base; los permisos se comprueban en
el servidor (`lib/admin.ts › puede`, la sesión, el dueño del negocio). La base es la segunda capa: si una consulta
del servidor se equivoca (o una inyección llega a correr), la base no la deja borrar la auditoría, cambiar el
esquema ni leer datos delicados de otra persona.

## 1. Roles

| Rol | Para qué | Puede | No puede |
|---|---|---|---|
| `tolatino` | dueño del esquema: migraciones (`packages/db/migrar.sh`), semillas, índices de ayuda/legal/cadenas, respaldos, restauración, diagnóstico | todo (es el usuario del contenedor de Postgres) | nunca lo usa la app |
| `tolatino_app` | la app web (Next) y todo lo que corre dentro de ella: barrido, push, webhooks, purga, fusión, exportación | leer y escribir filas (select/insert/update/delete) en las tablas; usar secuencias; ejecutar funciones | DDL (crear, cambiar o borrar tablas, índices, funciones); `truncate`; `delete` en las tablas de solo inserción (auditoría y libros); apagar disparadores; saltarse RLS (`nobypassrls`); crear roles o bases |
| `tolatino_lectura` | Analítica en la réplica (`DATABASE_URL_ANALISIS`), consultas de diagnóstico | `select` en las tablas (RLS aplica: sin identidad no ve filas delicadas) | escribir |
| `tolatino_monitor` | el exportador de métricas de Postgres (producción) | `pg_monitor` (estadísticas del servidor) | leer tablas |

- **Equipo de soporte:** no tiene rol de base propio. Entra por el Super Admin (la app) y la app comprueba su
  permiso por sección y ciudad; en las tablas delicadas la app declara «equipo:<id>» (ver §3).
- **Barridos y servicios:** `barrido` y `push` no se conectan a la base: llaman a la app por la red interna
  (`/api/interno/*`). Corren con `tolatino_app` y en las tablas delicadas declaran «sistema:<proceso>».
- **Lo que hace DDL en marcha** (el barrido crea el mes de `app_events`, suelta los viejos y refresca el
  vocabulario de búsqueda) va por funciones del dueño con `security definer` y `search_path` fijo:
  `app_events_mes`, `app_events_al_dia`, `refrescar_busqueda`. La app solo puede ejecutarlas.
- **Solo inserción:** cada tabla cuyo disparador rechaza siempre el `delete` (las `*_solo_insercion`,
  `*_inmutable`, `*_no_cambia`, `*_no_borra`) pierde también el permiso `delete` del rol de la app. Lo deriva la
  función `tolatino_privilegios()` desde los disparadores (no hay una lista a mano que se olvide): la corre la
  migración 0390 y `migrar.sh` después de cada despliegue, así una tabla nueva de solo inserción queda igual.
  Si su disparador rechaza también el `update`, el rol pierde además el permiso `update` (ni `update … where false`
  pasa), salvo las tablas que el código bloquea con `for update` / `on conflict do update`, que lo necesitan: una
  lista corta en `tolatino_privilegios()` (`delivery_rates`, `event_changes`, `money_alerts`,
  `operation_trip_splits`, `purge_runs`, `subscription_events`, `tax_rules`). El guardián falla si el código bloquea
  una tabla de solo inserción que no está en la lista.
- **Tablas del esquema:** `schema_migrations`, `schema_seeds` y `spatial_ref_sys` son de solo lectura para la app.
- **Funciones `security definer`:** corren como el dueño. Ninguna la ejecuta `PUBLIC`: cada migración hace
  `revoke execute … from public` y la da a quien la llama (guardián), y `tolatino_privilegios()` lo vuelve a
  quitar como red. `app_events_mes` acepta solo meses de hoy ± 3 para quien no es superusuario y la app no la
  ejecuta directo (`app_events_al_dia` sí, como el dueño).
- **Sin ventana:** una migración posterior a la 0390 que crea tablas o disparadores (`create [or replace]
  [constraint] trigger`, `create [unlogged] table`, también dentro de un `do`) o deja una función de disparador
  que solo rechaza (su tabla pasa a solo inserción) termina con `select tolatino_privilegios();` fuera de todo
  cuerpo `$$…$$` (guardián): los permisos quedan bien en la misma transacción, no en el refresco
  de `migrar.sh`.
- **La clave de cada rol** la pone `packages/db/roles.sh` por la entrada de psql, con la sesión sin registro
  (`log_statement`, `log_min_duration_statement`, `log_min_error_statement`) y sin `pg_stat_statements`
  (`pg_stat_statements.track = 'none'`: esa vista la lee `tolatino_monitor`).
- **Puerta de apertura:** con `TOLATINO_FASE=9` el guardián falla si alguna `DATABASE_URL` de `infra/produccion`
  entra como `tolatino` (hasta entonces, aviso; el cambio es de E6).
- **Tablas nuevas:** `alter default privileges` del dueño da a `tolatino_app` las filas y a `tolatino_lectura` el
  `select` de toda tabla que cree una migración.

### Cómo se conecta cada servicio

| Servicio | Hoy (antes de E5) | Con E5 |
|---|---|---|
| App del sandbox (`infra/pruebas/docker-compose.yml › web`) | `tolatino` | `tolatino_app` con `DB_APP_PASSWORD` (nace en el servidor, `secreto_nace`; `deploy.sh` le pone la clave al rol con `packages/db/roles.sh` antes de cambiar la app) |
| `migrar.sh`, semilla, ayuda/legal/cadenas, respaldos, diagnóstico | `tolatino` | `tolatino` (sin cambio) |
| Pruebas locales y CI (`pruebas/servir/base.sh` + `servir.sh`) | `tolatino` | el servidor con `tolatino_app` (`DATABASE_URL_APP` en los secretos de la corrida); las pruebas preparan datos con `tolatino` (`DATABASE_URL`) |
| Producción (`infra/produccion/*`) | `tolatino` | **pendiente (E6)**: `DB_APP_PASSWORD` en `secretos.json` (origen base, para app), línea de `pg_hba` para `tolatino_app` desde la red de la app, `compose-app.yml` con `tolatino_app`, Analítica con `tolatino_lectura` y el exportador con `tolatino_monitor`. Producción aún no existe; lo hace el encargo de producción. |

## 2. Tablas delicadas

| Clase | Tablas | RLS |
|---|---|---|
| Documentos y antecedentes del repartidor | `driver_documents` (+ vista `driver_documents_now`), `driver_background_checks`, `driver_background_consents`, `driver_background_events` | tanda 1 (0391) |
| Niños, salud, consejería, destinatario y dirección de casa (cifrado) | `op_private` | tanda 1 (0391) |
| Mensajes entre vecinos (las dos personas de la conversación) | `dm_threads`, `dm_messages` | tanda 2, primera parte (0455, Seguridad · S-02) |
| Seguro médico de la persona | `user_insurances` | tanda 2, primera parte (0455, Seguridad · S-02) |
| Mensajes | `chat_threads`, `chat_messages`, `delivery_messages`, `support_messages`, `compa_messages`, `admin_messages`, `phone_messages` | tanda 2 |
| Tarjetas guardadas (su dueña), cuenta de pagos del repartidor (él), cuenta de cobro de una silla (la persona de la silla; su negocio solo lee) | `payment_methods`, `driver_stripe_accounts`, `member_payout_accounts` | tanda 2, segunda parte (0466, Seguridad · S-02) |
| Cuenta de cobro del negocio (la cuenta conectada de Stripe: el negocio dueño la ve y la gestiona; la compra de un cliente lee solo la cuenta, si cobra y si está en pausa por `negocio_cuenta_cobro`) | `stripe_accounts` | tanda 2, tercera parte (0467, Seguridad · S-02) |
| Datos de pago y cuentas | `payments` | tanda 2 (después de E2: lo escribe `lib/pagos/*`) |

`driver_background_disclosures` no lleva RLS: es el texto público del aviso FCRA por versión, sin datos de nadie.
La lista viva (con el motivo de cada tabla que espera) está en `packages/db/rls.json`; el guardián `rlsTablasDelicadas`
la hace cumplir.

## 3. Cómo sabe la base quién pide

Cada transacción que toca una tabla con RLS declara primero quién pide, con
`select set_config('tolatino.acceso', '<quién>', true)` (dura lo que la transacción). Solo lo pone el servidor,
con `apps/web/lib/acceso-db.ts` (`qAcceso`, `txAcceso`, `ponerAcceso`), después de haber comprobado el permiso como siempre:

| Quién | Cuándo | Ve |
|---|---|---|
| `usuario:<uuid>` | la persona con su sesión (el repartidor sus papeles, el cliente su cita) | solo sus filas |
| `negocio:<id>` | el panel del negocio, después de comprobar que la persona es del negocio | las filas de las operaciones de ese negocio |
| `equipo:<uuid>` | el Super Admin, después de `puede(sección, acción)` | todas (el permiso y la ciudad ya los filtró la app) |
| `sistema:<proceso>` | barrido, webhook verificado por firma, purga, fusión, exportación | todas |

Sin `tolatino.acceso` (una consulta suelta con `db().query`, la réplica, un error) la política no deja ver ni
escribir ninguna fila: falla cerrada. Las funciones de la base que deciden reglas sobre esas tablas para otra
persona (p. ej. si un repartidor tiene los papeles al día cuando se le ofrece un envío) son del dueño con
`security definer` y `search_path` fijo: dan un sí o un no, nunca las filas. Las vistas sobre esas tablas llevan
`security_invoker` (si no, una vista del dueño se saltaría la política).

Las funciones del dueño que **escriben** (`antecedentes_aplicar/decidir/adversa_final/cancelar/retirar/cuenta_borrada`,
`papeles_barrido`, `driver_indep_al_dia`) exigen quién pide como primera orden del `begin` de nivel superior:
`acceso_exigir_sistema` (solo `sistema:<etiqueta>`, el webhook verificado y el barrido; ni el equipo ni la persona),
`acceso_exigir_equipo(p_staff)` (la persona de Confianza que decide, la misma que declaró) o
`acceso_exigir_persona(u)` (la persona, lo suyo; el equipo y el sistema también). Si no, falla con 42501. El dueño
(sesión de superusuario: migraciones, semilla, pruebas) pasa; se mira `session_user`, no `set role` ni lo declarado
(`acceso_es_dueno()`, con `search_path = pg_catalog, pg_temp` y `pg_catalog.pg_roles`). Eso supone que el dueño que
aplica las migraciones ES el superusuario: `POSTGRES_USER: tolatino` en `infra/produccion/compose-base.yml` y en el
compose del sandbox (la imagen oficial crea ese rol como superusuario) y `migrar.sh` entra con `-U tolatino`. El guardián
lo comprueba en estático siempre (también en la apertura, `TOLATINO_FASE=9`); si un día el dueño dejara de ser
superusuario (una base gestionada), hay que cambiar `acceso_es_dueno()` antes, no aflojar la exigencia. «Escribe»
cuenta también `execute` (SQL dinámico), `truncate`, `copy … from`, `drop`, `alter`, `call` y los nombres entre comillas dobles
(los comentarios se quitan solo fuera de las cadenas). Lo transitivo (una función del dueño que solo hace `perform` de otra que
escribe, o una `language sql` sin `begin`) no se sigue todavía: la exigencia la lleva la que escribe. `acceso_texto` y los
`acceso_exigir_*` corren con `search_path` fijo (0392).
Los disparadores no exigen: solo corren detrás de una escritura que ya pasó la política de su tabla o de una de esas
funciones. Guardián: `rlsTablasDelicadas` (4b).

**Qué protege la RLS.** Lo que el código olvida: una consulta que no declara quién pide (cero filas), un IDOR (un id
ajeno en una consulta de la persona o del negocio: la política no deja ver ni escribir la fila de otro) y una función
del dueño llamada sin declarar.

**Quién pide va firmado (Seguridad · S-03, 0468 y 0469).** La base solo cree una identidad firmada por el servidor. `ponerAcceso`
pide a la base, en la misma transacción, el pid de la conexión y `now()` en microsegundos (la hora del `begin`) y pone,
en una sola orden, `tolatino.acceso` y `tolatino.acceso_firma` = HMAC-SHA256 con la llave del entorno (`DB_ACCESO_LLAVE`)
sobre `<texto>|<pid>|<µs>`. `acceso_texto()` (0469: plpgsql, `security definer`, `search_path = pg_catalog, pg_temp`,
`parallel restricted`: un trabajador paralelo tiene otro pid) recalcula la firma con la llave de `acceso_llave`, compara
las dos por su resumen (sha256 de cada lado) y, si no casan, devuelve `''`: `acceso_ve_todo()` falso,
`acceso_usuario()`/`acceso_negocio()` nulos, las `acceso_exigir_*` niegan y la RLS no deja ver ni escribir nada (cierra
en falso). La firma vale para ESA transacción de ESA conexión: una firma de otra transacción, de otra conexión, de otra
llave o de otro texto no sirve. `acceso_llave` la lee solo el dueño (ni `tolatino_app`, ni `tolatino_lectura`, ni
`tolatino_monitor`; no es un parámetro, que cualquier rol podría leer). La llave nace en el servidor (`secreto_nace`),
`roles.sh` la deja en la base en cada despliegue (en la orden sin registro) y se detiene si falta; la app la recibe del
compose. En producción, sin ella la app no arranca (`instrumentation.ts`) y en cualquier entorno `ponerAcceso` lanza antes
de declarar sin firma. `/api/salud` declara como el sistema, firmado, y falla (`firma.ok: false`, 503) si la base no lo
cree: con llaves distintas, la puerta del despliegue no da por buena la app nueva y vuelve atrás. Las pruebas que declaran
a mano firman igual (`pruebas/lib/acceso-firmado.cjs`, con la llave de prueba de `secretos.env`). La identidad declarada
vale para toda su transacción y solo para ella; las consultas van con parámetros (semgrep) y las transacciones son cortas.

**En dos subidas (ampliar y luego cerrar).** 0468 prepara (la tabla de la llave, `parallel restricted`) y la app que firma
sube con ella; esa base todavía no mira la firma, así que la app vieja y la nueva ven lo mismo. 0469 (la verificación y las
políticas con `(select …)`) **se sirve solo cuando el servidor ya sirve la app que firma**; su vuelta atrás es esa misma app.

Cómo lo hacen otros. PostgREST/Supabase: el servidor verifica el JWT y lo deja en `request.jwt.claims` con `set_config`
local; la base (`auth.uid()`) confía en la variable sin verificarla, como hacíamos antes de 0468. Hasura: pasa las
variables de sesión (`x-hasura-*`) a la consulta y la base tampoco las verifica. Aquí la base verifica la firma (como
`pgjwt` verificando un JWT dentro de Postgres), con HMAC simétrico y atada a la transacción en vez de a un vencimiento.
Costo: unos 6 µs por llamada a `acceso_texto()` (antes 1,5 µs) y una ida y vuelta más por transacción declarada. Las
políticas (0469) la envuelven en `(select acceso_ve_todo())`, `(select acceso_usuario())`, `(select acceso_negocio())`, como
recomienda Supabase para `auth.uid()`: se evalúa una vez por sentencia, no por fila (100 000 filas: de 1,5 s a 10 ms).

## 4. Guardianes

- `rolesMinimoPrivilegio`: el sandbox y las pruebas sirven la app con `tolatino_app`; `migrar.sh` corre
  `tolatino_privilegios()`; ninguna migración da `bypassrls`, `superuser`, `create` en el esquema ni `truncate` al
  rol de la app (ni la hace miembro del dueño ni le pasa un objeto); `roles.sh` pone las claves sin registrarlas.
  Al revés: `pruebas/alreves/alrevesRolesBase.cjs` (casos sembrados y, contra la base, como `tolatino_app`: no puede
  crear una tabla, truncar, borrar la auditoría, apagar un disparador ni hacerse el dueño; sí lee, escribe filas y
  crea las particiones por su función).
- `rlsTablasDelicadas`: toda tabla de `packages/db/rls.json` con tanda hecha tiene `enable`+`force row level
  security` y su política en una migración; toda tabla nueva con columnas de esas clases (documentos, antecedentes,
  mensajes, tarjetas, cuentas de banco, niños) está en la lista; ningún archivo de la app consulta una tabla con RLS
  con `db().query` (va por `qAcceso`, `txAcceso` o `ponerAcceso`; una función que recibe la transacción de quien llama,
  solo si todos sus llamadores declaran); toda función que toca una de esas tablas es `security definer` después de su
  última definición y toda vista sobre ellas `security_invoker`; la purga, la fusión, la exportación y «ver como»
  declaran al sistema o al equipo; `tolatino.acceso` solo se pone en `lib/acceso-db.ts`. Al revés:
  `pruebas/alreves/alrevesRls.cjs` (casos sembrados y, contra la base, como `tolatino_app` en una transacción que se
  deshace: sin identidad no se ve nada, la persona solo lo suyo, el negocio lo de sus operaciones, `equipo`/`sistema`
  todo, un id mal armado nada, no se escribe la fila de otra persona y la lectura no ve nada).
- Las pruebas que cargan un módulo con su base de mentira (`pruebas/lib/ts-servidor.cjs`) reciben solo el doble de
  `acceso-db` (`pruebas/lib/acceso-doble.cjs`): exige la forma de quién pide; lo que RLS deja ver lo prueba `alrevesRls`.
