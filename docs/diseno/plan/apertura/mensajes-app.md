# Los cinco cambios de mensajes en la app

Plan del 23 de diciembre de 2026, para que lo construya otro carril. **No está construido.** Los textos son [borrador](web-publica/mensajes.md) hasta que conteste el abogado. (b) = del buscador; falta confirmarlo en la página oficial.

**Qué se logra:** con el interruptor encendido, por el número de To'Latino solo sale lo que la persona pidió o aceptó, y STOP y HELP contestan siempre. Con el interruptor apagado, todo sigue como hoy. Así se construye ya, y si el abogado cambia algo, se cambian textos y no la base.

## Comparación (BU)

| App | Cómo lo hace (b) | Qué tomamos |
|---|---|---|
| [DoorDash](https://developer.doordash.com/en-US/docs/drive/how_to/configure_sms) | Un STOP corta todos sus mensajes. En la cuenta hay un control para volver a recibir los del pedido | Un solo STOP para todo y un control propio en Mi cuenta |
| [Uber](https://help.uber.com/h/100ab814-ca0d-4bd2-91fa-3056ce7a9ede) | STOP corta y START vuelve, en el mismo número | Lo mismo, y decir en la pantalla del código cómo volver |

No encontramos qué dice ninguna de las dos junto a la casilla al crear la cuenta. Hay que mirarlo en su app antes de diseñar esa pantalla.

## La base de los cinco (va primero)

- **Interruptor** `sms_permiso` en Configuración › Avisos y canales: 0 = como hoy (de fábrica), 1 = con permiso. Mismo patrón que `sms_promociones` (`packages/db/migrations/0320_sms_promociones.sql`).
- **Registro del permiso:** tabla nueva, solo inserción: huella del teléfono, persona, acepta o quita, dónde, versión y idioma del texto que vio, fecha y ciudad. STOP y START siguen en `compa_canal_consent`.
- **Clase de cada plantilla:** columna nueva en `notif_templates`. Una plantilla sin clase no sale.
- **Quién decide:** una función de la base, que pregunta `enviarSms` (`apps/web/lib/sms/index.ts:28`), el único punto de salida, y otra vez `intentar` (`:64`) antes de cada reintento. Mira la clase, el permiso y la baja. Hoy la baja la miran `lib/avisos.ts:47` y `lib/compa/canales.ts:114`, no el punto de salida; por eso los mensajes de Mandao (`lib/mandao-avisos.ts:79` y `:101`) no la consultan. Si la base no contesta, no sale nada, salvo el código.
- **Estado nuevo** `sin_permiso` en `notifications` y `phone_messages`. El aviso sigue en la campana y por push.

Dos migraciones, con el número libre que toque ese día.

## Los cinco cambios

### 1. El texto bajo el teléfono

| Pantalla | Archivo |
|---|---|
| Entrar | `apps/web/app/entrar/Entrar.tsx:328` |
| Hoja de entrar | `apps/web/app/(app)/HojaEntrar.tsx:51` |
| Publicar un negocio | `apps/web/app/(app)/publica/Publica.tsx:325` |
| Acceso anticipado | `apps/web/lib/textos-acceso.ts:28` y `:112` |

- El texto vive en un solo archivo nuevo, `apps/web/lib/sms/permiso-textos.ts`, en español e inglés y con su versión. Las cuatro pantallas lo leen de ahí.
- Los enlaces se pueden tocar. Falta la página `/mensajes`: clave nueva en `scripts/legal/forma.mjs` y en `legal_pages`, y su texto en `docs/legal/us/`.
- La frase «Nunca te pedimos tu estatus ni tu seguro social» se queda.
- Los demás sitios que mandan un código (cambiar teléfono, borrar la cuenta, bajar los datos, reclamar un negocio) llevan una línea corta con el enlace.

### 2. La casilla de los avisos

- Opcional y sin marcar, en las mismas cuatro pantallas. Se puede seguir sin tocarla.
- El permiso se guarda **después** de comprobar el código (`apps/web/lib/cuenta.ts`, `verificarCodigo`), no antes: antes no se sabe de quién es el teléfono. Si la persona ya tenía sesión o entra con su llave de acceso, no hay código: vale el teléfono ya comprobado de su cuenta. El código de reclamar un negocio nunca guarda el permiso, porque comprueba el teléfono del negocio.
- Dejarla sin marcar no quita un permiso que ya se tenía. Se quita en Mi cuenta › Avisos o con STOP.
- **Mi cuenta › Avisos** (`apps/web/app/(app)/cuenta/avisos/Avisos.tsx`): una fila «Avisos por mensaje de texto». Si el número está de baja, dice cómo volver con START.
- **Reservar una mesa:** «Avísame por SMS» sale marcada hoy (`apps/web/app/(app)/n/[id]/reservar/Detalles.tsx:43`). Con el interruptor encendido sale sin marcar, con el texto completo, y marcarla guarda el mismo permiso.
- **El negocio:** sin permiso no recibe por mensaje el pedido nuevo (`biz_req`). El Panel lo avisa con un botón para aceptarlo, y se ofrece al publicar.
- **Las cuentas que ya existan** empiezan sin permiso. No se da por aceptado nada.

### 3. STOP en cada mensaje

- Una sola función añade «Responde STOP para salir.» o «Reply STOP to opt out.», según el idioma de quien recibe. La usan `lib/sms/codigo.ts:21` y `salirSms` en `lib/avisos.ts:26`. No la repite si la plantilla ya lo dice, y reemplaza la que Mandao pega por su cuenta (`lib/mandao-avisos.ts:78` y `:102`).
- En el código, la línea `@dominio #código` sigue siendo **la última**. Si no, el teléfono deja de llenarlo solo.
- **Mensaje de alta:** plantilla nueva. Sale una vez, al aceptar los avisos.
- Un mensaje más largo puede cobrarse como dos o más. Quien construya mide el largo antes y después y lo dice en su reporte.

### 4. STOP y HELP contestan siempre

- Hoy la respuesta pasa por `enviar` (`lib/compa/canales.ts:113`) y no sale si el canal de mensajes de El Compa está apagado. Con el cambio, STOP, START y HELP no dependen de El Compa ni de su candado de producción.
- **HELP** responde con la marca, un correo o teléfono de contacto y STOP. Hoy da solo un enlace (`:44`). El contacto sale de Configuración, no del código. También se atiende si el número está de baja (hoy no, `:199`).
- **La baja corta también los códigos.** Es lo que promete la página. La pantalla del código dice a todos, sin revelar nada de ese número: «¿No te llegó? Si alguna vez respondiste STOP, manda START al [número] y pide otro».
- **Una sola respuesta.** Telnyx parece contestar STOP por su cuenta y bloquear el número antes que nosotros [(b)](https://developers.telnyx.com/docs/messaging/messages/advanced-opt-in-out). Recomendamos que conteste Telnyx, con nuestro texto en los dos idiomas, y dejar `canal_stop_propia` en 0. Se decide al probar con un número real.
- **ALTO, PARAR y BAJA** quizá no los conoce Telnyx. A esas contestamos nosotros y nuestro punto de salida corta.
- El número tiene que estar dado de alta en `compa_channel_numbers`; si no, STOP no se procesa (`:184`). La salud del Super Admin (`lib/sistema/salud.ts`) debe marcarlo en rojo si falta; hoy no lo mira.

### 5. Qué sale por el número

Hoy 358 plantillas pueden salir por mensaje. Con el interruptor encendido:

| Clase | Qué es | Qué hace |
|---|---|---|
| Código | `cuenta_codigo`: entrar, cambiar teléfono, borrar cuenta, bajar datos, reclamar un negocio, llavero del equipo | Sale si se pidió y no hay baja |
| Aviso | Pedidos, citas, reservaciones, boletos, soporte, moderación y negocio | Sale solo con permiso |
| Seguridad y urgente | `cuenta_tel_cambio`, `cuenta_llave_*`, `cuenta_borrada`, evento cancelado o movido | Solo con permiso, hasta que conteste el abogado |
| Lista de espera | `ciudad_abierta` | Solo con permiso, dado al anotarse |
| A un número que dio otra persona | `bol_transfer_in`, `bol_cortesia`, `equipo_invitado`, `puerta_invitado`, `mandao_link`, `mandao_nadie` | No sale. Quien invita comparte el enlace desde su teléfono |
| Interno | `despliegue_vuelta`, `monitoreo_alerta`, `respaldo_alerta` | No sale. Va por push al equipo |
| Promoción | Las 7 de `sms_promo` | No sale, aunque `sms_promociones` esté encendido. Pide otro permiso |
| El Compa por mensaje | Respuestas sin plantilla (`lib/compa/canales.ts:132`) | No sale. Sigue en la app. También se apagan por mensaje las respuestas automáticas de los negocios |
| Respuesta | STOP, START, HELP y el alta | Sale siempre. Hoy van por el mismo camino que El Compa, sin plantilla: hay que darles su clase por su tipo (`baja`, `alta`, `ayuda`). La confirmación de STOP salta la baja |

- **Compartir a mano** ya tiene base en `apps/web/lib/nativo/compartir.ts`. Cada pantalla que hoy dice «le mandamos un mensaje» tiene que cambiar lo que dice; en Mandao, también el seguimiento.
- **Pantallas que hoy prometen un mensaje** y hay que cambiar: Mi cuenta › Avisos (`Avisos.tsx:37-42`, `:78`, `:87`), la respuesta a una apelación (`app/entrar/Entrar.tsx:522`) y recomendar un negocio (`app/(app)/recomendar/Recomendar.tsx:94`, `:168`, `:215`).
- La invitación a la puerta lleva un código (`lib/puerta-equipo.ts:72`): lo que se comparte tiene que incluirlo.
- Si esa otra persona ya tiene cuenta y permiso, le llega como un aviso normal. Boletos e invitaciones ya buscan la cuenta (`avisarTelefono`); Mandao no, y hay que construirlo.
- La descripción y los ejemplos del registro se copian de los mensajes reales al terminar, no de este plan.

## Casos límite

| Caso | Qué pasa |
|---|---|
| Cambia de teléfono | El número nuevo empieza sin permiso; se le ofrece la casilla |
| El número pasa a otra persona | El permiso vale para ese número **y** esa cuenta. No se hereda |
| Marca la casilla estando de baja | Se guarda el permiso, no sale nada y se le explica START |
| Responde START | Vuelven los códigos. Los avisos, solo si los había aceptado |
| Quita el permiso con mensajes en cola | No salen: se mira otra vez en cada intento |
| Borra la cuenta o cambia de número | `cuenta_borrada` y `cuenta_tel_cambio` salen después, al número viejo: el permiso se mira antes de borrar o cambiar. Luego termina. El registro se guarda el tiempo que diga el abogado |
| Se apaga el interruptor | Vuelve lo de hoy. El registro no se borra |
| Cambia el texto | Versión nueva. El permiso anterior sigue valiendo, salvo que el abogado diga lo contrario |

## Las tres puntas

- **Persona:** Mi cuenta › Avisos, y su archivo de datos incluye el permiso.
- **Negocio:** el aviso del Panel. Si varias personas atienden, cada una da su permiso.
- **Super Admin:** el interruptor; la ficha de la persona (desde cuándo, qué texto, si está de baja); la clase en cada plantilla, y cuántos no salieron y por qué, en Notificaciones › SMS y WhatsApp. Cambiar una clase pide motivo y queda en la auditoría.
- **Ayuda** (ES/EN): `notificaciones.md`, `cuenta-entrar.md`, `avisos-en-tu-telefono.md`, `panel-avisos.md`, `admin-notificaciones.md`, `el-compa-por-whatsapp-y-sms.md`, `ciudades-que-abren.md`.

## Orden y reparto

| Pieza | Qué | Quién |
|---|---|---|
| 1 | La base: interruptor, registro, clases y decisión en el punto de salida | Opus |
| 2 | STOP, START y HELP | Opus |
| 3 | Textos, casilla, `/mensajes`, Mi cuenta, Panel y reserva | Sonnet |
| 4 | Pie de STOP, mensaje de alta y pantallas de compartir | Sonnet |
| 5 | Super Admin, su salud y ayuda | Sonnet |

En serie, porque comparten `lib/sms/` y `lib/avisos.ts`. Después, una sola subida y una revisión de otro modelo, de permisos y datos.

**Costo:** a ojo, 2 días y 20 a 25 % de los tokens de la semana. No está medido. La clase «número que dio otra persona» es lo que más puede subirlo.

## Cómo se comprueba

Datos personales y permisos: nace con su guardián `smsConPermiso` y su «al revés». Se amplían `smsConReintento` y `smsPromoConInterruptor`. Pruebas de punta a punta, con el simulador:

- [ ] Interruptor en 0: salen los mismos mensajes que hoy, con el mismo texto.
- [ ] Sin permiso no sale ningún aviso, tampoco el de respaldo cuando falla el push.
- [ ] La casilla sale sin marcar en las cuatro pantallas y en la reserva, y se puede seguir sin ella.
- [ ] Un código equivocado no guarda el permiso.
- [ ] STOP corta avisos, códigos, Mandao y lo que estaba en cola.
- [ ] STOP, START y HELP contestan con El Compa apagado.
- [ ] Una plantilla sin clase no sale.
- [ ] El código sigue llenándose solo en un teléfono real.
- [ ] El permiso guardado dice qué texto vio la persona, y no se puede cambiar ni borrar.

## Lo que falta decidir

**El fundador** (mientras, se construye lo recomendado):

1. **Los avisos por mensaje pasan a ser opcionales.** Recomendado: sí. Menos personas los recibirán; el push y la campana siguen.
2. **Invitaciones, boletos regalados y Mandao se comparten a mano** en vez de salir por nuestro número. Recomendado: sí, para abrir.
3. **El Compa no contesta por mensaje al abrir.** Recomendado: sí.

**El abogado:** los textos; si los avisos de seguridad pueden salir sin la casilla; si se puede escribir a un número que dio otra persona; si STOP debe cortar los códigos; cuánto se guarda el registro.

**Solo con Telnyx y un número real:** quién contesta STOP, si bloquea los códigos, si reconoce las palabras en español y si HELP sale estando de baja.

**Antes de abrir:** el interruptor tiene que estar en 1 **antes** de poner la llave de Telnyx en producción. La salud del Super Admin debe marcarlo en rojo si no (pieza 5).
