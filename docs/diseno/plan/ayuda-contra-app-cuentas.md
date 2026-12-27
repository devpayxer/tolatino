# La ayuda de cuentas y privacidad contra la app (23 dic)

**Qué es:** 38 artículos de `docs/ayuda` sobre la cuenta, la entrada, los avisos, los mensajes, la privacidad y los datos personales, más la herramienta del lote de carros. Se cotejaron contra el código de `main` 73d51a16. El Compa contesta con estos artículos: cada frase falsa sobre qué se guarda, quién lo ve o qué pasa con tu cuenta es una respuesta falsa.
**Cómo:** Sonnet cotejó cada artículo contra el código. Opus, estricto en datos personales y permisos, intentó tumbar cada hallazgo, corrigió el texto cuando tampoco era exacto y buscó lo que faltaba. De 163 se tumbaron 2: quedan 161 (136 confirmados y 25 hallados por el revisor), de los que 74 frenan abrir. Quien orquesta comprobó a mano en el código los puntos más delicados, y el tope del cargo del dealer en el aviso oficial de Pennsylvania (pa.gov, «Annual Fee»: $490 electrónico y $409 no electrónico en 2026).
**Qué no está aquí:** 10 frases que dependen de puntos que se tratan en privado. Van a la coordinadora, y el texto entra cuando ella decida si cambia la app o el artículo. Este documento no cambia ningún artículo: cada dueño pega su lote con su próxima pieza. Las 6 que caen en líneas del parche de notas internas van dentro de ese parche.

| Dueño | Frases | Frenan abrir |
|---|---|---|
| Super Admin | 19 | 11 |
| Confianza y El Compa | 21 | 12 |
| Comida 2 (Repartidor) | 22 | 10 |
| Auto (lote de carros) | 9 | 2 |
| Doctores | 1 | 1 |
| Sin dueño claro (a la coordinadora) | 73 | 25 |
| En el parche de notas internas | 6 | 3 |

# Super Admin

## docs/ayuda/admin-privacidad.md
**L12 (ES y EN)**
- Dice: **Sus archivos (Descargar mis datos)**: cada pedido / **Their files (Download my data)**: each request
- Pasa: La pantalla trae solo los 10 pedidos más recientes (apps/web/lib/datos/exportar.ts:506-511, limit 10).
- ES: **Sus archivos (Descargar mis datos)**: los 10 pedidos más recientes
- EN: **Their files (Download my data)**: the 10 most recent requests
**L21 (ES y EN) · FRENA ABRIR**
- Dice: la nota privada de una cita (aunque la cita siga abierta) / the private note of an appointment (even if the appointment is still open)
- Pasa: Desde la 0556, a los 30 días la base no cambia las filas de una operación en curso (pedido o cita aceptados y sin terminar, renta, plan o boletos vigentes): la nota privada (op_private), las instrucciones de cada producto, los eventos del pedido y lo escrito al repartidor esperan hasta que termine (packages/db/migrations/0556_lo_vivo_con_tope.sql:52-72 y 94-109). Pasado el tope vivo_tope_dias (90 días desde que se pide el borrado, 0556:18) salen igual y se avisa a los Admins (apps/web/lib/datos/purgar.ts:43-52).
- ES: la nota privada de una cita. Si el pedido o la cita sigue en curso (aceptado y sin terminar, o todavía dentro de su plazo para contestar), todo lo de esa operación (la fila misma, las instrucciones, la nota privada y lo escrito al repartidor) espera a que termine, con un plazo por tipo (por ejemplo, una cita que nadie cierra, hasta 30 días después de su fecha); a los 90 días de empezar el borrado (Configuración › Retención) sale igual y se avisa a los Admins
- EN: the private note of an appointment. If the order or appointment is still in progress (accepted and not finished, or still within its time to be answered), everything on that operation (the row itself, the instructions, the private note and what was written to the driver) waits until it ends, with a limit for each type (for example, an appointment nobody closes waits until 30 days after its date); 90 days after the deletion started (Settings › Retention) it goes anyway and the Admins are told
**L26 (ES y EN)**
- Dice: **Ver como (solo lectura)**: lo mismo que trae su archivo, las primeras filas de cada parte / **View as (read-only)**: the same as their file, the first rows of each part
- Pasa: «Ver como» tapa la placa y el VIN (••••); el archivo no pasa por ese filtro (apps/web/app/admin/acciones-usuarios.ts:269-271; apps/web/lib/vehiculos.ts:345-347; apps/web/lib/datos/exportar.ts:457-468).
- ES: **Ver como (solo lectura)**: las mismas partes que su archivo, cada una con cuántas filas tiene y un resumen de las 3 primeras (la placa y el VIN salen tapados, también los que copió una cita), sin poder cambiar nada.
- EN: **View as (read-only)**: the same parts as their file, each with how many rows it has and a summary of the first 3 (the plate and VIN are masked, including those copied onto an appointment), without being able to change anything.
**L96 (ES y EN) · FRENA ABRIR**
- Dice: **Las fotos de una cuenta que se purga** salen del almacén **después** de que la purga queda guardada / **The photos of an account being purged** leave storage **after** the purge is saved
- Pasa: La foto que la persona subió para personalizar un encargo que sigue en curso no sale en esa purga. fotosDe la deja fuera (apps/web/lib/datos/purgar.ts:112, 118) y la base no deja marcarla purgada (disparador media_encargo_purga, packages/db/migrations/0543_encargos_con_fecha.sql:174-176). Espera a que el encargo termine o a que la cuenta llegue al tope vivo_tope_dias (encargo_vivo, 0556_lo_vivo_con_tope.sql:84-87), y la purga se repite.
- ES: **Las fotos de una cuenta que se purga** salen del almacén **después** de que la purga queda guardada (la foto que la persona puso en un encargo que sigue en curso espera a que termine, o a los 90 días de empezar el borrado, Configuración › Retención)
- EN: **The photos of an account being purged** leave storage **after** the purge is saved (a photo the person added to a made-to-order item still in progress waits until it ends, or until 90 days after the deletion started, Settings › Retention)
**L100 (ES)**
- Dice: ninguna. Una foto que el almacén no deja borrar queda anotada y el barrido la reintenta sola
- Pasa: Queda una palabra suelta («ninguna.») de la frase de las líneas 97-98, que la mitad en inglés no tiene (docs/ayuda/admin-privacidad.md:97-100 frente a 310-314).
- ES: Una foto que el almacén no deja borrar queda anotada y el barrido la reintenta sola
- EN: A photo that storage does not let us delete stays recorded and the sweep retries it on its own
**L129 (ES y EN) · FRENA ABRIR**
- Dice: Pasaron los 30 días | El barrido la purga en el minuto siguiente, por el mapa; Privacidad muestra cada tabla. / 30 days passed | The sweep purges it the next minute, by the map; Privacy shows each table.
- Pasa: La purga corre, pero no saca los datos de las operaciones en curso: queda incompleta («Faltan N filas»), se repite una vez al día mientras sigan vivas y, al llegar a 90 días desde el pedido, salen igual y se avisa a los Admins (apps/web/lib/datos/purgar.ts:38-52 y 76-78; packages/db/migrations/0556_lo_vivo_con_tope.sql:74-109).
- ES: El barrido la purga en el minuto siguiente, por el mapa; Privacidad muestra cada tabla. Si tiene un pedido, una cita, una renta, un plan o boletos en curso, los datos de esa operación esperan a que termine: la purga dice «Faltan N filas» y se repite una vez al día; a los 90 días de empezar el borrado (Configuración › Retención) salen igual y se avisa a los Admins.
- EN: The sweep purges it the next minute, by the map; Privacy shows each table. If it has an order, appointment, rental, plan or tickets in progress, that operation's data waits until it ends: the purge says "N rows left" and runs again once a day; 90 days after the deletion started (Settings › Retention) it goes anyway and the Admins are told.
**L131 (ES y EN) · FRENA ABRIR**
- Dice: uno en curso espera: sale en «Faltan N filas» como shipment_parties.operation_id hasta que termine o se cancele. / one still in progress waits: it shows in "N rows missing" as shipment_parties.operation_id until it ends or is cancelled.
- Pasa: La espera tiene tope: al cumplirse vivo_tope_dias (90 días desde que se pide el borrado) los datos salen aunque el viaje no haya terminado (tramo_necesita_direccion y encargo_vivo respetan el tope: packages/db/migrations/0556_lo_vivo_con_tope.sql:83-92).
- ES: uno en curso espera: sale en «Faltan N filas» como shipment_parties.operation_id hasta que termine o se cancele, y como mucho hasta 90 días después de empezar el borrado (Configuración › Retención), cuando sale igual.
- EN: one still in progress waits: it shows in "N rows left" as shipment_parties.operation_id until it ends or is cancelled, and at most until 90 days after the deletion started (Settings › Retention), when it goes anyway.
## docs/ayuda/admin-segundo-factor.md
**L11 (ES y EN)**
- Dice: **Mis dos pasos** (`/admin/seguridad`, desde Sistema › Equipo) / **My two steps** (`/admin/seguridad`, from System › Team)
- Pasa: El único enlace está en Sistema, que pide sys:ver (por defecto solo el Admin). apps/web/app/admin/sistema/page.tsx:18 y 63; app/admin/seguridad/page.tsx pide solo home:ver.
- ES: **Mis dos pasos** (`/admin/seguridad`; el enlace está en Sistema › Equipo, que hoy solo ve el Admin: los demás abren la dirección)
- EN: **My two steps** (`/admin/seguridad`; the link is in System › Team, which today only the Admin sees: everyone else opens the address)
**L11 (ES y EN)**
- Dice: Al cambiar la app, las demás sesiones vuelven a pedir el segundo factor. / When the app changes, your other sessions ask for the second factor again.
- Pasa: confirmarCambioApp solo limpia mfa_at de las otras sesiones (apps/web/lib/equipo/dos-pasos.ts:339). Las sesiones abiertas con llave de acceso tienen el segundo paso por via='llave' (:72) y siguen dentro sin pedir nada.
- ES: Al cambiar la app, las demás sesiones que pasaron con la app o con un código de recuperación vuelven a pedir el segundo factor; las abiertas con tu llave de acceso siguen dentro.
- EN: When the app changes, your other sessions that passed with the app or a recovery code ask for the second factor again; those opened with your passkey stay signed in.
**L21 (ES y EN) · FRENA ABRIR**
- Dice: su app de códigos deja de servir, sus sesiones vuelven a pedir el segundo paso y le llega un aviso. / their code app stops working, their sessions ask for the second step again and they get a notice.
- Pasa: Las sesiones abiertas con llave de acceso siguen dentro sin pedir nada (apps/web/lib/equipo/dos-pasos.ts: estadoDosPasos da «ok» si via = 'llave'), y las llaves no se quitan.
- ES: su app de códigos deja de servir, las sesiones que dieron el segundo paso con la app o con un código de recuperación vuelven a pedirlo y le llega un aviso. Sus llaves de acceso no se quitan y las sesiones abiertas con ellas siguen dentro. Al entrar con SMS da de alta la app otra vez (si todavía tiene una llave de acceso, se le pide entrar con la llave).
- EN: their code app stops working, the sessions that took the second step with the app or a recovery code ask for it again and they get a notice. Their passkeys are not removed and the sessions opened with them stay signed in. When they sign in by SMS they set up the app again (if they still have a passkey, they are asked to sign in with it).
**L29 (ES y EN) · FRENA ABRIR**
- Dice: Si la perdiste, un Admin restablece. / if you lost it, an Admin resets.
- Pasa: «Restablecer sus dos pasos» revoca la app de códigos y el segundo factor de las sesiones, pero no quita las llaves de acceso (apps/web/lib/equipo/dos-pasos.ts, restablecerEn). Con la llave todavía viva, estadoDosPasos sigue pidiendo entrar con la llave; y sin app de códigos puede contestar «No tenía nada que restablecer» (app/admin/acciones.ts:80-97). La llave se quita en Usuarios 360° › Seguridad (acciones-usuarios.ts, llaveRevocar).
- ES: Si la perdiste, otra persona del equipo con permiso de editar Usuarios revoca esa llave en Usuarios 360° › Seguridass › Llaves de acceso («Restablecer sus dos pasos» no quita llaves); después entras con SMS y das de alta tu app de códigos.
- EN: If you lost it, another team member who can edit Users revokes that passkey in Users 360° › Security › Passkeys («Reset their two steps» does not remove passkeys); then you sign in by SMS and set up your code app.
**L34 (ES y EN) · FRENA ABRIR**
- Dice: Un Admin restablece tus dos pasos | Tu app vieja deja de servir y das de alta la nueva al entrar; te llega el aviso. / An Admin resets your two steps: your old app stops working, you set up the new one when you enter, and you get a notice.
- Pasa: Si la persona también tiene una llave de acceso viva, después del restablecimiento no da de alta nada al entrar con SMS. estadoDosPasos devuelve 'llave' (apps/web/lib/equipo/dos-pasos.ts:87) y empezarAlta responde «Tu cuenta tiene llave de acceso: entra con ella.» (:123). restablecerEn no quita llaves (:220-226). Pasa lo mismo en la FAQ «¿Y si cambio de teléfono?» (línea 46, EN 91).
- ES: Un Admin restablece tus dos pasos | Tu app vieja deja de servir y te llega el aviso. Al entrar con SMS das de alta la nueva; si tienes una llave de acceso, se te pide entrar con la llave.
- EN: An Admin resets your two steps: your old app stops working and you get a notice. When you sign in by SMS you set up the new one; if you have a passkey, you are asked to sign in with it.
## docs/ayuda/admin-usuarios.md
**L11 (ES y EN)**
- Dice: **360°** con cuatro pestañas: / **360°** with four tabs:
- Pasa: Hay hasta diez pestañas: Resumen, Actividad, Dinero (tx ver), Seguridad, Confianza, Privacidad, Alcohol, Comunidad, Soporte (sop ver) y El Compa (compa ver). apps/web/app/admin/U360.tsx:137; app/admin/usuarios/[id]/page.tsx.
- ES: **360°** con estas pestañas: Resumen, Actividad, Dinero (solo quien ve Transacciones), Seguridad, Confianza, Privacidad, Alcohol, Comunidad, Soporte (con permiso de Soporte) y El Compa (con permiso de El Compa):
- EN: **360°** with these tabs: Overview, Activity, Money (only for those who see Transactions), Security, Trust, Privacy, Alcohol, Community, Support (with the Support permission) and El Compa (with the El Compa permission):
**L25 (ES y EN) · FRENA ABRIR**
- Dice: cuántas conversaciones privadas tiene (**nunca su contenido**: solo se lee con un reporte abierto en Colas › Mensajes reportados) / how many private conversations they have (**never their content**: it is read only with an open report in Queues › Reported messages)
- Pasa: El equipo sí puede llegar al contenido por otros caminos. El archivo de «Exportar sus datos» trae el texto de los mensajes que la persona escribió (packages/db/mapa-de-datos.json:124 y 234; apps/web/lib/datos/exportar.ts:113-131). Además, un mensaje oculto se lee con su apelación abierta (apps/web/lib/apelaciones.ts, apelacionDeCaso; lib/admin-dm.ts:60-62).
- ES: cuántas conversaciones privadas tiene (aquí solo el número, nunca su contenido; en Colas el equipo lee una conversación con su reporte abierto, o un mensaje oculto con su apelación abierta; el archivo de «Exportar sus datos» sí trae los mensajes que la persona escribió)
- EN: how many private conversations they have (only the count here, never their content; in Queues the team reads a conversation while its report is open, or a hidden message while its appeal is open; the «Export their data» file does include the messages the person wrote)
**L33 (ES y EN) · FRENA ABRIR**
- Dice: conversaciones privadas (nunca su contenido) / private conversations (never their content)
- Pasa: Mismo caso que la línea 25: la exportación incluye el texto de sus mensajes (packages/db/mapa-de-datos.json:124) y una apelación abierta muestra el mensaje oculto (apps/web/lib/admin-dm.ts:60-62).
- ES: conversaciones privadas (aquí solo el número)
- EN: private conversations (only the count here)
**L49 (ES y EN) · FRENA ABRIR**
- Dice: No puede mandar recomendaciones (ni publicar en Comunidad cuando abra). / They cannot send recommendations (nor post in the Community when it opens).
- Pasa: La Comunidad ya existe. Las dos sanciones impiden recomendar, publicar en la Comunidad, escribir reseñas y comentar novedades. El Silencio 7 días además impide comentar y mandar mensajes en la Comunidad; Bloquear publicación no. apps/web/lib/sanciones.ts (mute7/nopub `puede`); lib/comunidad.ts:304; lib/comunidad-hilo.ts:233; lib/mensajes-vecinos.ts:164; app/(app)/n/[id]/acciones-resena.ts:39; acciones-novedades.ts:24; app/(app)/recomendar/acciones.ts:26.
- ES: Con las dos no puede mandar recomendaciones, publicar en la Comunidad, escribir reseñas ni comentar novedades. Con Silencio 7 días tampoco puede comentar ni escribir mensajes en la Comunidad (puede leer, votar y reportar); con Bloquear publicación sí puede.
- EN: With either one they cannot send recommendations, post in the Community, write reviews or comment on business updates. With Mute 7 days they also cannot comment or message in the Community (they can read, vote and report); with Block posting they can.
**L70 (ES y EN) · FRENA ABRIR**
- Dice: **¿Le llega un SMS cuando lo sancionan?** No: los avisos de moderación no salen por SMS. / **Do they get a text when they are sanctioned?** No: moderation notices do not go out by SMS.
- Pasa: Silencio, bloqueo, suspensión y baneo sí salen por SMS cuando no hay push que los lleve; solo la advertencia no. Respeta STOP y las horas de silencio. apps/web/lib/apelaciones.ts:39-41 (avisarSancion, sinSms solo para adv); packages/db/migrations/0147_admin.sql:90. Contradice además la línea 96 del mismo artículo.
- ES: **¿Le llega un SMS cuando lo sancionan?** Con una advertencia, no. Con silencio, bloqueo de publicación, suspensión o baneo, sí, cuando no hay push que lleve el aviso; no sale de noche (salvo que la persona apagó sus horas de silencio) ni a quien dijo STOP. Siempre lo ve en la campana y en Mi cuenta ›
- EN: **Do they get a text when they are sanctioned?** Not for a warning. For a mute, posting block, suspension or ban, yes, when there is no push to carry the notice; it does not go out at night (unless the person turned off their quiet hours) or to someone who said STOP. They always see it in the bell and in My account ›
**L79 (ES y EN)**
- Dice: **¿Dónde están pedidos, citas, Wallet, rango y Comunidad?** En las pestañas Actividad, Dinero y Comunidad, que llegan con sus módulos. / **Where are orders, appointments, Wallet, rank and Community?** In the Activity, Money and Community tabs, each with its own module.
- Pasa: Las tres pestañas ya existen y no hay Wallet (la línea 118 lo dice). apps/web/app/admin/U360.tsx:137 y 322-353. Además, ES y EN no dicen lo mismo.
- ES: **¿Dónde están pedidos, citas, boletos, rango y Comunidad?** En las pestañas Actividad (cifras de 90 días, boletos y RSVP), Dinero (solo quien ve Transacciones) y Comunidad. No hay Wallet.
- EN: **Where are orders, appointments, tickets, rank and Community?** In the Activity (90-day numbers, tickets and RSVPs), Money (only for those who see Transactions) and Community tabs. There is no Wallet.
**L96 (ES y EN)**
- Dice: **Una sanción también avisa por SMS** cuando no hay push que la lleve / **A sanction also notifies by SMS** when there is no push to carry it
- Pasa: La advertencia nunca sale por SMS (apps/web/lib/apelaciones.ts:40, sinSms: kind === "adv").
- ES: **Una sanción que quita algo (no la advertencia) también avisa por SMS** cuando no hay push que la lleve
- EN: **A sanction that takes something away (not a warning) also notifies by SMS** when there is no push to carry it

# Confianza y El Compa

## docs/ayuda/el-compa.md
**L3 (ES)**
- Dice: la hoja de El Compa que se abre al tocar Ayuda en un pedido, una cita, una reservación, un boleto...
- Pasa: La reservación de mesa no tiene botón Ayuda ni ruta /reserva/{n}/ayuda (app/(app)/reserva/[num] solo tiene page, Estado y acciones; lib/compa/hoja.ts, mapa AYUDA sin «table»). Con la reservación El Compa se usa desde Soporte › Pregúntale al Compa.
- ES: la hoja de El Compa que se abre al tocar Ayuda en un pedido, una cita, un boleto, un evento privado, una compra del mercado, un apartado, una fiesta, un viaje, una noche, una inscripción (salvo las de niños) o una visita (/…/{n}/ayuda); una reservación se elige desde Soporte › Pregúntale al Compa
- EN: (la línea está solo en español; para EN, si se agrega:) the El Compa sheet that opens when you tap Help on an order, an appointment, a ticket, a private event, a market purchase, a layaway, a party, a trip, a night out, an enrollment (except children's) or a visit; a reservation is chosen from Support › Ask El Compa
**L13 (ES y EN)**
- Dice: Cancelarla (una solicitud que el negocio todavía no confirmó y que no tiene cobro): El Compa te muestra Así queda (EN líneas 63-65)
- Pasa: El Compa solo prepara la cancelación de una cita o una reservación pendiente y gratis (KINDS_CANCELABLES en lib/compa/contexto-vecino.ts; CANCELABLES en lib/compa/hoja.ts). Un pedido, fiesta, viaje, noche, visita, etc., aunque esté pendiente y sin cobro, abre su pantalla para cancelar ahí (lib/compa/conversacion.ts, paso «cancel»).
- ES: Cancelarla: si es una cita o una reservación que el negocio todavía no confirmó y que no tiene cobro, El Compa te muestra Así queda (Cobro $0 · lo retenido se libera · el negocio lo ve al instante) y tú confirmas con «Sí, cancelar la solicitud». En los demás casos te abre la operación o su cancelación para que canceles ahí y veas si tiene algún costo.
- EN: Cancel it: if it is an appointment or a reservation the business has not confirmed yet and that has no charge, El Compa shows you Here's how it ends up (Charge $0 · whatever was held is released · the business sees it right away) and you confirm with «Yes, cancel the request». In the other cases it opens the operation or its cancellation so you cancel there and see whether it has any cost.
**L40 (ES y EN) · FRENA ABRIR**
- Dice: Es dinero, tu cuenta o seguridad | No lo resuelve El Compa: pasa a una persona con el resumen. (EN línea 91)
- Pasa: Igual que en privacidad-de-el-compa.md:21: lo de cuenta abre Mi cuenta y no abre un caso (conversacion.ts:166-168 y 210-211). La línea 22 del mismo artículo ya lo dice bien.
- ES: | Es dinero o seguridad | No lo resuelve El Compa: pasa a una persona con el resumen. Cambiar tu teléfono, tu ciudad o tu privacidad te abre Mi cuenta. |
- EN: | It is money or safety | El Compa does not resolve it: it goes to a person with the summary. Changing your phone, your city or your privacy opens My account. |
**L51 (ES y EN)**
- Dice: ¿Contesta en inglés? Sí: te contesta en el idioma en que le escribes. (EN línea 102)
- Pasa: En la app las líneas fijas (emergencia, dinero, seguridad, cuenta) y las reglas sin IA salen en el idioma de la app, no en el del mensaje (app/(app)/soporte/compa/acciones-compa.ts, lang = idioma(); lib/compa/conversacion.ts, LINEAS[...][lang]). Solo por WhatsApp o SMS se mira el idioma del texto (canales.ts, idiomaDe).
- ES: Sí. Por WhatsApp o SMS se guía por el idioma en que le escribes. En la app, las respuestas fijas salen en el idioma de tu app: cámbialo en Mi cuenta si las quieres en el otro idioma.
- EN: Yes. By WhatsApp or SMS it goes by the language you write in. In the app, the fixed replies come in your app's language: change it in My account if you want them in the other language.
**L71 (EN)**
- Dice: you choose what it is about: **An appointment or reservation · An order · ...
- Pasa: La pantalla dice «A booking or reservation» (CompaVecino.tsx, caso «kinds»).
- ES: (sin cambio) Una cita o reservación.
- EN: In Support › Ask El Compa you choose what it is about: **A booking or reservation · An order · A ticket · A payment or charge · My account**, and then which one.
**L74 (EN)**
- Dice: **With a person** is always in view
- Pasa: El botón en inglés dice «Talk to a person» (app/(app)/soporte/compa/CompaVecino.tsx, personLabel); ES «Con una persona».
- ES: (sin cambio) Con una persona está siempre a la vista.
- EN: **Talk to a person** is always in view: it opens a Support case (TK-…) with a summary of what you talked about, so you do not have to repeat it.
## docs/ayuda/el-compa-por-whatsapp-y-sms.md
**L18 (ES y EN)**
- Dice: cuando está **cerrado** El Compa puede contestar en su nombre (EN línea 66)
- Pasa: El negocio puede elegir «Siempre, al instante» y entonces El Compa contesta también con el negocio abierto; además tiene que tener encendidas las respuestas automáticas y ese canal (apps/web/lib/compa/canales.ts:268-270).
- ES: Si un negocio Pro conectó su número de WhatsApp o SMS a To'Latino y encendió las respuestas automáticas, El Compa puede contestar en su nombre cuando está fuera de su horario (o a cualquier hora, si el negocio lo eligió) con lo que dice su página (horario, dirección, lo que ofrece y cómo pedir). No usa nada de tu cuenta y lo que no sabe se lo pasa al negocio.
- EN: If a Pro business connected its WhatsApp or SMS number to To'Latino and turned on automatic replies, El Compa can reply on its behalf outside its hours (or at any time, if the business chose that) with what its page says (hours, address, what it offers and how to order). It uses nothing from your account, and what it does not know it passes to the business.
**L36 (ES y EN) · FRENA ABRIR**
- Dice: Dinero, tu cuenta o algo de seguridad: pasa tu caso a una persona del equipo (te dice el número TK-…). (EN línea 85)
- Pasa: Por WhatsApp o SMS se usa el mismo turno (canales.ts:229, turno()). Lo de cuenta devuelve open_screen de Mi cuenta y llega como enlace de un uso (canales.ts:242-245), sin caso TK-.
- ES: - **Dinero o algo de seguridad:** pasa tu caso a una persona del equipo (te dice el número TK-…). Si es cambiar tu teléfono, tu ciudad o tu privacidad, te manda un enlace de un uso para abrir Mi cuenta. Si es una emergencia, llama al 911.
- EN: - **Money or something about safety:** it passes your case to a person on the team (it tells you the number TK-…). If it is changing your phone, your city or your privacy, it sends you a one-use link to open My account. If it is an emergency, call 911.
**L37 (ES y EN) · FRENA ABRIR**
- Dice: STOP: deja de mandarte mensajes por ese número al instante (también los avisos por SMS de To'Latino) (EN línea 87; privacidad-de-el-compa.md líneas 32 y 78: «tampoco avisos por SMS»)
- Pasa: La baja se guarda por canal (compa_canal_en_baja(huella, canal, negocio), 0123_compa_canales.sql:241). Los avisos por SMS solo se frenan con un STOP enviado por SMS al número de To'Latino (apps/web/lib/avisos.ts:47-52); un STOP por WhatsApp no los frena y un STOP por SMS no da de baja WhatsApp.
- ES: STOP: deja de mandarte mensajes al instante por el canal y el número al que lo enviaste (SMS o WhatsApp), y queda anotado. Si lo envías por SMS al número de To'Latino, también paran los avisos por SMS de To'Latino. Con START vuelve.
- EN: STOP: it immediately stops sending you messages on the channel and number you sent it to (SMS or WhatsApp), and it is recorded. If you send it by SMS to To'Latino's number, To'Latino's SMS notices stop too. With START it comes back.
## docs/ayuda/privacidad-de-el-compa.md
**L9 (ES y EN) · FRENA ABRIR**
- Dice: tus operaciones más recientes (el número, el negocio, el estado y el total). Nada más. (EN líneas 55-57)
- Pasa: De cada operación van también el tipo (cita, pedido, etc.), la fecha y hora, si se puede cancelar gratis y el plazo de una hora propuesta por el negocio (apps/web/lib/compa/contexto-vecino.ts, objeto ops: tipo, estado con propuesta, cuando, cancelable_gratis).
- ES: Qué ve de ti: tu nombre de pila, tu idioma, tu ciudad y tus operaciones más recientes: el número, el tipo, el negocio, la fecha y hora, el estado (en una cita, hasta cuándo contestas si te proponen otra hora), el total y si todavía se puede cancelar gratis. Nada más de tu cuenta.
- EN: What it sees of you: your first name, your language, your city and your most recent operations: the number, the type, the business, the date and time, the status (for an appointment, until when you can answer if another time is proposed), the total and whether it can still be canceled for free. Nothing more from your account.
**L21 (ES y EN) · FRENA ABRIR**
- Dice: Si es de dinero, de tu cuenta o de seguridad, te pasa a una persona del equipo con un resumen (EN línea 67)
- Pasa: Lo de cuenta no abre un caso. detectar() de tipo «cuenta» (teléfono, ciudad, privacidad) responde LINEAS.cuenta y abre Mi cuenta (conversacion.ts:166-168; reglas.ts:62). El motivo «account» del modelo también abre Mi cuenta, sin caso (conversacion.ts:210-211). Solo dinero, seguridad (alguien entró a tu cuenta) y «pidió una persona» llaman a pasarAPersona.
- ES: 3. Si es de dinero o de seguridad (por ejemplo, alguien entró a tu cuenta), te pasa a una persona del equipo con un resumen, para que no tengas que repetirlo. Si es cambiar tu teléfono, tu ciudad o tu privacidad, te abre Mi cuenta y tú confirmas cada cambio.
- EN: 3. If it is about money or safety (for example, someone got into your account), it passes you to a person on the team with a summary, so you do not have to repeat it. If it is changing your phone, your city or your privacy, it opens My account and you confirm each change.
**L31 (ES y EN) · FRENA ABRIR**
- Dice: El registro de mensajes no guarda tu teléfono (solo una huella) y su texto se borra a los 30 días. / The message log does not keep your phone (only a fingerprint) and its text is erased after 30 days. (línea 77)
- Pasa: La entrada por WhatsApp o SMS guarda la huella y además el teléfono cifrado (from_enc), que se vacía junto con el texto a los compa_canal_retener_dias (30): apps/web/lib/compa/canales.ts:157-160 y 383; packages/db/migrations/0123_compa_canales.sql:71.
- ES: El registro de mensajes guarda una huella de tu teléfono y el número cifrado, para poder contestarte. El número cifrado y el texto se borran a los 30 días; la huella queda.
- EN: The message log keeps a fingerprint of your phone and the number encrypted, so it can reply to you. The encrypted number and the text are erased after 30 days; the fingerprint stays.
**L37 (ES y EN) · FRENA ABRIR**
- Dice: ¿Quién lee mis conversaciones con El Compa? Solo el equipo de To'Latino con permiso de El Compa (Admin y Soporte) ... cada vez que alguien abre una queda anotado ... El negocio nunca las ve. (EN líneas 83-84)
- Pasa: Cuando El Compa contesta en nombre de un negocio por su WhatsApp o SMS (use 'auto_reply'), Panel › El Compa › LO QUE CONTESTÓ EL COMPA le muestra al negocio, sin dejar anotado quién lo abrió, el mensaje del cliente (left(q.text,140)) y la respuesta, de los últimos 30 días (lib/compa/conversacion.ts:866-876, registroCanalNegocio; lo pide quien lleva Mensajes). En Mensajes de la app, lo que El Compa contesta por el negocio queda en el hilo del negocio (chat_messages.compa).
- ES: ¿Quién lee mis conversaciones con El Compa? Las tuyas con El Compa de To'Latino solo las lee el equipo de To'Latino con permiso de El Compa (Admin y Soporte), para revisar respuestas, y cada vez que alguien abre una queda anotado quién y cuándo; el negocio no las ve. Si le escribes al WhatsApp, al SMS o a los Mensajes de un negocio y El Compa contesta en su nombre, el negocio (el dueño y quien lleva sus Mensajes) ve lo que escribiste y lo que El Compa contestó.
- EN: Who reads my conversations with El Compa? Your conversations with To'Latino's El Compa are read only by To'Latino staff with El Compa permission (Admin and Support), to review replies, and every time someone opens one, who and when is logged; the business does not see them. If you write to a business's WhatsApp, SMS or Messages and El Compa replies on its behalf, the business (the owner and whoever handles its Messages) sees what you wrote and what El Compa replied.
**L42 (ES y EN) · FRENA ABRIR**
- Dice: Tu caso con un resumen de lo que escribiste (tapado), la operación de la que hablas y el número de tu conversación. Nada más de tu cuenta. / ... Nothing more from your account. (línea 88)
- Pasa: El caso queda ligado a tu cuenta y la ficha del equipo muestra tu nombre completo, teléfono, ciudad, idioma, desde cuándo tienes cuenta, cuántos casos has abierto y el estado de la cuenta (apps/web/lib/soporte-equipo.ts:132-133 y 179; app/admin/SoporteAdmin.tsx:210). Además, Admin y Soporte pueden abrir la conversación completa, y queda anotado (lib/compa/admin-compa.ts:97-107).
- ES: Tu caso con un resumen de lo que escribiste (tapado), la operación de la que hablas y el número de tu conversación. Como en cualquier caso de Soporte, el equipo ve además tu nombre, tu teléfono, tu ciudad, tu idioma, desde cuándo tienes cuenta, el estado de tu cuenta, cuántos casos has abierto y, si pagaste esa operación en la app, el pago con la marca y los últimos 4 números de la tarjeta. Admin y Soporte pueden abrir la conversación con El Compa, y queda anotado.
- EN: Your case with a summary of what you wrote (covered), the operation you are talking about and the number of your conversation. As with any Support case, the team also sees your name, your phone, your city, your language, how long you have had an account, your account status, how many cases you have opened and, if you paid for that operation in the app, the payment with the card brand and last 4 digits. Admin and Support can open the conversation with El Compa, and it is logged.
**L43 (ES y EN) · FRENA ABRIR**
- Dice: Para eso, tu caso (lo que escribiste y lo que te contestó el equipo, tapado y sin tu teléfono ni tu correo) va al mismo proveedor de IA. (EN líneas 89-90)
- Pasa: Al proveedor van además tu nombre de pila, idioma, ciudad y número de casos, el negocio, la operación con su estado y total, lo cobrado y devuelto, el resumen, el dispositivo y las notas internas del equipo (apps/web/lib/compa/contexto-copiloto.ts:133-148). En las ayudas escaladas van también el motivo y la respuesta del negocio (líneas 171-184).
- ES: Para eso, al mismo proveedor de IA va tu caso: lo que escribiste y lo que te contestó el equipo (tapado y sin teléfonos ni correos), las notas internas del equipo, tu nombre de pila, tu idioma, tu ciudad, cuántos casos has abierto, tu dispositivo y la operación de la que se trata, con lo cobrado y lo devuelto. Si es una ayuda con un pedido o una cita que pasó a To'Latino, también va lo que le contaste al negocio y lo que te respondió.
- EN: For that, your case goes to the same AI provider: what you wrote and what the team answered (covered and without phone numbers or emails), the team's internal notes, your first name, your language, your city, how many cases you have opened, your device and the operation it is about, with what was charged and refunded. If it is a help request about an order or appointment that passed to To'Latino, what you told the business and its reply go too.
**L72 (EN)**
- Dice: you see «Don't share that here. We never ask you for it.»
- Pasa: El aviso en pantalla es «Don't share that here. We never ask for it.» (lib/compa/tapar.ts, AVISO_TAPADO).
- ES: (sin cambio) «No compartas eso aquí. Nunca te lo pedimos.»
- EN: | You type data that is not shared (card, SSN, password) | It is covered and you see «Don't share that here. We never ask for it.». |
## docs/ayuda/reportar-un-problema.md
**L30 (ES y EN) · FRENA ABRIR**
- Dice: | Tocas «Enviar» | Se sube la captura (privada: solo la ven tú y el equipo de To'Latino) y el registro, y se abre tu caso TK-. |
- Pasa: Si el reporte sale del panel (?negocio=), el caso es del negocio (app/(app)/soporte/reportar/acciones.ts:15), y la captura la ven también el dueño y los miembros con panel_access 'all' (app/api/ayuda/foto/[id]/route.ts, rama m.tkbiz; lib/soporte.ts:33-35).
- ES: | Tocas «Enviar» | Se sube la captura (privada: la ven tú y el equipo de Soporte de To'Latino; si el caso es de tu negocio, también el dueño y quienes tienen acceso completo al panel) y el registro, y se abre tu caso TK-. |
- EN: | You tap «Send» | The capture (private: you and the To'Latino Support team see it; if the case belongs to your business, also the owner and those with full dashboard access) and the log are uploaded, and your TK- case opens. |
**L34 (ES y EN) · FRENA ABRIR**
- Dice: | Otra persona tiene el número de tu caso | No lo puede abrir: para cualquier otra cuenta, ese caso no existe. |
- Pasa: Un caso reportado desde el panel lo abren también el dueño del negocio y quienes tienen acceso completo al panel (apps/web/lib/soporte.ts:33-35).
- ES: | Otra persona tiene el número de tu caso | No lo puede abrir: para ella ese caso no existe. Si el caso es de un negocio, sí lo ven el dueño y quienes tienen acceso completo al panel. |
- EN: | Someone else has your case number | They cannot open it: for them that case does not exist. If the case belongs to a business, the owner and those with full dashboard access do see it. |
**L43 (ES y EN) · FRENA ABRIR**
- Dice: **¿Quién ve la captura?** Tú y el equipo de To'Latino que atiende tu caso. El negocio no la ve.
- Pasa: Si el reporte se hace desde el panel, el caso es del negocio: el dueño y quienes tienen acceso completo al panel ven el caso y su captura (apps/web/app/api/ayuda/foto/[id]/route.ts, rama m.tkbiz; lib/soporte.ts:33-35). La línea 30 («solo la ven tú y el equipo») tiene el mismo error.
- ES: **¿Quién ve la captura?** Tú y el equipo de Soporte de To'Latino (cada vez que la abren queda anotado). Si lo reportas desde el panel de tu negocio, el caso es del negocio y también la ven el dueño y quienes tienen acceso completo al panel. Si lo reportas como vecino, ningún negocio la ve.
- EN: **Who sees the capture?** You and the To'Latino Support team (every time they open it, it is logged). If you report it from your business dashboard, the case belongs to the business, so the owner and those with full dashboard access see it too. If you report it as a neighbor, no business sees it.
## docs/ayuda/soporte.md
**L10 (ES y EN)**
- Dice: Si tu problema es con un pedido, una cita o un boleto, primero ábrelo y toca Ayuda: el negocio te responde y, si no, To'Latino lo revisa. (EN líneas 57-58)
- Pasa: La ayuda de una orden de boletos va directo a To'Latino, no al organizador (apps/web/app/(app)/eventos/orden/[num]/ayuda/page.tsx:14-16; lib/ayuda-cita.ts:74).
- ES: Si tu problema es con un pedido, una cita o un boleto, primero ábrelo y toca Ayuda. En un pedido o una cita te responde el negocio y, si no, To'Latino lo revisa. Lo de un boleto lo revisa To'Latino directamente. Esas ayudas salen aquí arriba en To'Latino está revisando.
- EN: If your problem is with an order, an appointment or a ticket, open it first and tap Help. For an order or an appointment the business replies and, if not, To'Latino reviews it. A ticket problem goes straight to To'Latino. Those help requests show up here at the top in To'Latino is reviewing.
## docs/ayuda/ver-traduccion.md
**L38 (ES y EN)**
- Dice: Solo tú y la otra persona pueden pedir esa traducción; nadie más la ve. (también líneas 14 y 49 en ES y 59 y 83 en EN: «solo las dos personas de la conversación»)
- Pasa: En los mensajes con un negocio también pueden traducirlos, y leer la conversación, el dueño y cualquier miembro del equipo del negocio con la parte «Mensajes» del panel (apps/web/lib/traduccion.ts, FUENTE_TR_CHAT y comentario 9t). Lo de «solo dos personas» vale para mensajes entre vecinos.
- ES: Sí: en los mensajes con un negocio y entre vecinos sale «Ver traducción» debajo de lo que te escriben en el otro idioma. Entre vecinos solo las dos personas pueden pedirla. En los mensajes con un negocio, tú y quienes atienden los Mensajes de ese negocio (el dueño y su equipo con acceso a Mensajes).
- EN: Yes: in messages with a business and between neighbors, «See translation» shows under what they write to you in the other language. Between neighbors only the two people can ask for it. In messages with a business, you and whoever handles that business's Messages (the owner and team members with Messages access).

# Comida 2 (Repartidor)

## docs/ayuda/repartidor-cuenta.md
**L3 (ES y EN)**
- Dice: `/repartidor` › Cuenta (**Dónde trabajo**, **Documentos**, **Cobros**) / `/repartidor` › Account (y «Cuenta/Account» en las líneas 11, 24, 29, 54, 66)
- Pasa: La pestaña se llama PERFIL / PROFILE (Repartidor.tsx:729, barra de abajo); no hay «Cuenta».
- ES: `/repartidor` › **Perfil** (y «Perfil» donde el artículo dice «Cuenta» como pantalla).
- EN: `/repartidor` › **Profile** (and "Profile" wherever the article says "Account" as the screen).
**L20 (ES y EN)**
- Dice: Con **Conectar mi cuenta de pagos** la abres o la terminas / **Connect my payout account** opens or finishes it
- Pasa: Ese botón sale solo sin cuenta; si quedó a medias es «Terminar de conectar mi cuenta» y, lista, «Cambiar mi banco o mi tarjeta» (cuenta-bloques.ts:214, 223-224).
- ES: Con **Conectar mi cuenta de pagos** la abres; si falta algo (o una tarjeta de débito para «Cobrar ahora»), con **Terminar de conectar mi cuenta** lo completas, y con todo listo, **Cambiar mi banco o mi tarjeta**. Al volver estás otra vez en Cobros.
- EN: **Connect my payout account** opens it; if something is missing (or a debit card for «Cash out now»), **Finish connecting my account** completes it, and once everything is ready, **Change my bank or card**. When you come back you are in Payouts again.
**L29 (ES y EN) · FRENA ABRIR**
- Dice: **Un documento rechazado o por vencer:** Cuenta marca **Revisar** en Documentos; escribe a soporte para cambiarlo. / A rejected or expiring document: Account marks Check ... write to support to change it.
- Pasa: «Revisar» sale si falta algo o hay un documento rechazado o vencido, no por estar por vencer (cuenta-bloques.ts:141-143). Se cambia en la app (Repartidor.tsx:476).
- ES: - **Un documento rechazado o vencido:** Perfil marca **Revisar** en Documentos; ábrelo y sube uno nuevo. Si está por vencer, dentro dice **Por vencer** y puedes subir el nuevo antes.
- EN: - **A rejected or expired document:** Profile marks **Check** under Documents; open it and upload a new one. If it is about to expire, inside it says **Expiring** and you can upload the new one beforehand.
**L36 (ES y EN) · FRENA ABRIR**
- Dice: **Borras tu cuenta:** los documentos que estaban en revisión salen de la cola y se borran, y la verificación en curso se cancela con el proveedor.
- Pasa: Pasa cuando la cuenta queda borrada del todo, 30 días después de pedirlo (lib/perfil.ts:166; repartidor-papeles.ts: el barrido solo mira status 'deleted', línea 674). Mientras tanto siguen en la cola.
- ES: - **Borras tu cuenta:** cuando se borra del todo (30 días después de pedirlo), los documentos que estaban en revisión salen de la cola y se borran, y la verificación en curso se cancela con el proveedor.
- EN: - **You delete your account:** when it is fully deleted (30 days after you ask), documents that were in review leave the queue and are deleted, and the check in progress is canceled with the provider.
**L42 (ES y EN) · FRENA ABRIR**
- Dice: Hoy, escribiendo a soporte desde Documentos: una persona del equipo la revisa. / Today, by writing to support from Documents
- Pasa: Se sube en la app: Perfil › Documentos, tocar la licencia, «Subir documento» (Repartidor.tsx:444-451, 476).
- ES: - **¿Dónde subo mi licencia?** En Perfil › Documentos: toca la licencia y **Subir documento**. Una persona del equipo la revisa.
- EN: - **Where do I upload my license?** In Profile › Documents: tap the license and **Upload document**. A person on the team reviews it.
## docs/ayuda/repartidor-documentos.md
**L10 (ES y EN) · FRENA ABRIR**
- Dice: El archivo se guarda privado y solo lo ve esa persona del equipo (con un enlace que dura 5 minutos). / The file is stored privately and only that team member sees it (EN línea 88-89)
- Pasa: Pueden abrirlo la persona dueña y cualquier miembro del equipo con permiso Repartidores › aprobar en la ciudad del documento (o en todas, si su rol no tiene ciudades), no solo quien lo revisa (repartidor-papeles.ts:160-163, 169-178). El enlace dura 300 s (repartidor-papeles.ts:81).
- ES: El archivo se guarda privado y solo lo ven tú y quienes del equipo de To'Latino tienen permiso para revisar repartidores en tu ciudad (con un enlace que dura 5 minutos).
- EN: The file is stored privately and only you and To'Latino team members with permission to review drivers in your city can see it (with a link that lasts 5 minutes).
**L26 (ES y EN)**
- Dice: Abre **Perfil › Documentos**. Arriba, si algo falta, ves una nota: «Falta tu licencia de conducir aprobada y vigente»...
- Pasa: Solo quien está Activo ve la lista; mientras no, Perfil › Documentos muestra el alta con los cinco pasos (Repartidor.tsx:476). Esas notas salen con la cuenta en pausa o en la lista (alta-bloques.ts, bloquesAlta y bloquesDocsLista).
- ES: 1. Abre **Perfil › Documentos**. Mientras no estés activo ves tus cinco pasos; después, la lista de tus papeles. Si tu cuenta está en pausa, arriba ves qué falta: «Falta tu licencia de conducir aprobada y vigente», «Tu seguro no está al día: súbelo para volver a recibir», «Falta el registro del vehículo aprobado y vigente» o «Falta tu verificación de antecedentes».
- EN: 1. Open **Profile › Documents**. Until you are active you see your five steps; after that, the list of your papers. If your account is paused, the top says what is missing: "Your driver's license is missing, not approved or expired", "Your insurance is not up to date: upload it to receive orders again", "Your vehicle registration is missing, not approved or expired" or "Your background check is missing".
**L28 (ES y EN)**
- Dice: toca su fila y **Subir uno nuevo** / tap its row and **Upload a new one**
- Pasa: Sin documento, la fila abre la subida directa; en revisión, o aprobado con más de 30 días, el botón dice «Reemplazar»/«Replace» (alta-bloques.ts:157-158).
- ES: Para **subir o cambiar un papel**, toca su fila: si aún no lo subiste se abre la subida; si ya está, toca **Subir uno nuevo** (o **Reemplazar**, si está en revisión o le faltan más de 30 días).
- EN: To **upload or change a paper**, tap its row: if you have not uploaded it yet the upload opens; otherwise tap **Upload a new one** (or **Replace**, if it is in review or has more than 30 days left).
**L46 (ES y EN)**
- Dice: Documentos dice «Conecta tu cuenta de pagos.» / Documents says "Connect your payout account."
- Pasa: En el alta con los papeles aprobados la pantalla dice «Te faltan pasos de tu parte» y «Falta conectar tu cuenta de pagos.» / "Your payout account still needs to be connected." (alta-bloques.ts:74).
- ES: | Documentos aprobados, pero sin cuenta de pagos | No eres **Activo** todavía: Documentos dice «Falta conectar tu cuenta de pagos.» Conéctala en el paso 5 o en Perfil › Cobros. |
- EN: | Documents approved, but no payout account | You are not **Active** yet: Documents says "Your payout account still needs to be connected." Connect it in step 5 or in Profile › Payouts. |
**L47 (ES y EN) · FRENA ABRIR**
- Dice: Un documento queda reemplazado, rechazado o vencido, o cierras la cuenta | El archivo se borra del almacenamiento a los 90 días
- Pasa: Al cerrar la cuenta, los 90 días cuentan desde que queda borrada del todo (purged_at), que es 30 días después de pedirlo (repartidor-papeles.ts:670; lib/perfil.ts:166). Lo que estaba en revisión se borra al quedar borrada la cuenta.
- ES: | Un documento queda reemplazado, rechazado o vencido, o cierras la cuenta | El archivo se borra del almacenamiento a los 90 días; si cierras la cuenta, los 90 días cuentan desde que queda borrada del todo (30 días después de pedirlo), y lo que estaba en revisión se borra en ese momento. Queda solo el tipo y la fecha. |
- EN: | A document is replaced, rejected or expired, or you close the account | The file is deleted from storage after 90 days; if you close the account, the 90 days count from when it is fully deleted (30 days after you ask), and anything still in review is deleted at that point. Only the type and date remain. |
**L60 (ES y EN)**
- Dice: Porque un documento venció o dejó de valer. / Because a document expired or stopped being valid.
- Pasa: También pausa la verificación de antecedentes vencida o cancelada (0272_repartidor_papeles.sql, driver_indep_al_dia: motivo 'antecedentes').
- ES: **¿Por qué estoy «En pausa»?** Porque un documento venció o dejó de valer, o tu verificación de antecedentes venció o se canceló. Documentos te dice qué falta. Cuando vuelve a estar en regla, pasas a **Activo** solo.
- EN: **Why am I "Paused"?** Because a document expired or stopped being valid, or your background check expired or was canceled. Documents tells you what is missing. When it is in order again you go back to **Active** by itself.
**L76 (ES y EN)**
- Dice: si no, la pantalla lo dice («Primero necesitamos tus documentos aprobados.»).
- Pasa: La fila del paso 4 dice «Antes necesitamos tus tres documentos aprobados y tu cuenta de pagos lista.» / "First we need your three documents approved and your payout account ready." (alta-bloques.ts:56).
- ES: si no, la pantalla lo dice («Antes necesitamos tus tres documentos aprobados y tu cuenta de pagos lista.»).
- EN: if not, the screen says so ("First we need your three documents approved and your payout account ready.").
**L77 (ES y EN) · FRENA ABRIR**
- Dice: To'Latino no ve tu banco ni tu SSN. / To'Latino sees neither your bank nor your SSN.
- Pasa: To'Latino guarda y muestra los últimos 4 dígitos del banco (repartidor-dinero.ts:636; alta-bloques.ts:243). El SSN no lo ve.
- ES: **Cuenta de pagos:** **Conectar con Stripe** te lleva a su página; To'Latino nunca ve tu SSN y de tu banco solo guarda los últimos 4 dígitos.
- EN: **Payout account:** **Connect with Stripe** takes you to its page; To'Latino never sees your SSN and keeps only the last 4 digits of your bank.
**L78 (ES y EN)**
- Dice: Si el interruptor de tu ciudad está apagado, no ves nada de esto
- Pasa: Quien ya tiene perfil de repartidor sigue viendo las pantallas aunque el interruptor esté apagado (page.tsx:58); lo que no puede es subir papeles (repartidor-papeles.ts:96).
- ES: Si el interruptor de tu ciudad está apagado, esto solo lo sigues viendo si ya subiste algún papel; y con él apagado el servidor no deja subir papeles: «Esto todavía no está disponible en tu ciudad.»
- EN: If your city's switch is off, you only keep seeing this if you already uploaded a paper; and while it is off the server does not accept papers: "This is not available in your city yet."
## docs/ayuda/repartidor-ubicacion.md
**L8 (ES y EN) · FRENA ABRIR**
- Dice: Antes y después, nada: ni cuando estás «en línea» esperando, ni entre entregas. / Before and after, nothing: not when you are «online» waiting, nor between deliveries.
- Pasa: Quien tiene perfil de independiente y está en línea manda su punto cada 30 s, también esperando y durante un viaje (apps/web/app/repartidor/Repartidor.tsx:206-213). Se guarda solo el último.
- ES: - **El recorrido, solo durante una entrega.** En el pedido de un negocio, tu ubicación se comparte desde que tocas **Voy por el pedido** (o **Recogí, voy en camino**, si no tocaste el primero) hasta que tocas **Entregado**. Si no tienes perfil de repartidor independiente (no empezaste esa alta), antes y después no se manda nada. Si lo tienes, mira el punto siguiente.
- EN: - **The route, only during a delivery.** On a business's order, your location is shared from when you tap **Heading to pick up** (or **Picked up, on my way**, if you did not tap the first) until you tap **Delivered**. If you have no independent driver profile (you never started that sign-up), nothing is sent before or after. If you have one, see the next point.
**L10 (ES y EN) · FRENA ABRIR**
- Dice: mientras estás **en línea** y sin un viaje se manda también tu último punto / while you are **online** with no trip your last point is also sent
- Pasa: El envío cada 30 s depende solo de estar en línea y tener perfil, no de estar sin viaje (Repartidor.tsx:206-213).
- ES: - **Si tienes perfil de repartidor independiente** (se crea al guardar tu vehículo en el alta), mientras estás **en línea** (esperando, en un viaje, y también si te conectaste solo para tu negocio) la app manda tu último punto cada 30 segundos. Se guarda uno solo, sin historial, para el despacho y los pasos del viaje; no lo ven el negocio ni el cliente. Si te desconectas, deja de mandarse y ese punto se borra.
- EN: - **If you have an independent driver profile** (it is created when you save your vehicle in the sign-up), while you are **online** (waiting, on a trip, and also if you went online only for your business) the app sends your last point every 30 seconds. Only one is kept, no history, for dispatch and the trip steps; the business and the customer do not see it. If you go offline it stops and that point is erased.
**L12 (ES y EN) · FRENA ABRIR**
- Dice: A quien reparte en el equipo de un negocio le sigue valiendo lo de arriba. / For drivers on a business's team the above still holds. (EN líneas 59-60)
- Pasa: Lo que decide es tener perfil de repartidor (driver_profiles, se crea al guardar el vehículo en el alta: repartidor-papeles.ts:317), no ser de un equipo. Un repartidor de equipo que empezó el alta y se conecta para su negocio también prende el perfil (turno.ts:45, repartidor-ofertas.ts:280-285). La app manda entonces su punto cada 30 s (Repartidor.tsx:206-213) y la base lo guarda (0271 repartidor_punto).
- ES: A quien reparte solo en el equipo de un negocio y nunca empezó el alta de independiente le sigue valiendo lo de arriba. Si empezaste esa alta, aunque te conectes solo para tu negocio, se manda tu último punto como se dice aquí.
- EN: If you only deliver on a business's team and never started the independent sign-up, the above still holds. If you started that sign-up, even when you go online only for your business, your last point is sent as described here.
**L42 (ES y EN)**
- Dice: Tocaste **Entregado** sin señal | Se guarda el paso; al volver la señal se marca entregado / The step is saved
- Pasa: Si la entrega pide código o foto, sin señal no se guarda: pide señal (Repartidor.tsx:238).
- ES: | Tocaste **Entregado** sin señal | Se guarda el paso; al volver la señal se marca entregado y deja de compartirse. Si la entrega pide un código o una foto, necesitas señal: muévete a donde la haya y vuelve a tocar. |
- EN: | You tapped **Delivered** without a signal | The step is saved; when the signal comes back it is marked delivered and sharing stops. If the delivery asks for a code or a photo, you need signal: move to where there is some and tap again. |
**L46 (ES y EN) · FRENA ABRIR**
- Dice: No. Sin una entrega empezada, la app no pide ni manda tu ubicación. / No. Without a delivery started, the app neither asks for nor sends your location.
- Pasa: Un independiente en línea sin entrega: la app pide la posición al teléfono y la manda cada 30 s (Repartidor.tsx:206-213).
- ES: - **¿Me siguen cuando no estoy entregando?** Si no tienes perfil de repartidor independiente, no: sin una entrega empezada la app no pide ni manda tu ubicación. Si lo tienes y estás en línea, la app pide tu ubicación y manda tu último punto cada 30 segundos (solo se guarda el último, para el despacho). Al desconectarte se borra.
- EN: - **Do they follow me when I am not delivering?** If you have no independent driver profile, no: without a delivery started the app neither asks for nor sends your location. If you have one and are online, the app asks for your location and sends your last point every 30 seconds (only the last one is kept, for dispatch). When you go offline it is erased.
**L48 (ES y EN)**
- Dice: y solo durante la entrega. / and only during the delivery.
- Pasa: Como independiente en línea también manda un punto cada 30 s sin entrega (Repartidor.tsx:213).
- ES: - **¿Gasta mucha batería?** Durante la entrega de un negocio manda tu posición cada 10 segundos o cuando te mueves (lo ajusta To'Latino). Si tienes perfil de repartidor independiente, además manda tu último punto cada 30 segundos mientras estás en línea.
- EN: - **Does it use a lot of battery?** During a business delivery it sends your position every 10 seconds or when you move (To'Latino adjusts it). If you have an independent driver profile, it also sends your last point every 30 seconds while you are online.
**L54 (EN)**
- Dice: tap **I'm going for the order** ... tap **I'm going for the order** ... **I arrived** and **Delivered** (líneas 54, 80 y 83)
- Pasa: Los botones en inglés dicen «Heading to pick up» (Repartidor.tsx:565) e «I'm here» (Repartidor.tsx:571).
- ES: (sin cambio en español)
- EN: Line 54: **Heading to pick up**. Line 80: tap **Heading to pick up**. Line 83: **I'm here** and **Delivered**.
**L68 (EN)**
- Dice: **Sharing your location · Delivery #… · last 3:42 PM** ... **No signal · sent when back**
- Pasa: La banda en inglés dice «last sent» (Repartidor.tsx:715) y «No signal · it sends when it’s back» (Repartidor.tsx:712).
- ES: (sin cambio en español)
- EN: **Sharing your location · Delivery #… · last sent 3:42 PM** ... the banner says **No signal · it sends when it's back**.

# Auto (lote de carros)

## docs/ayuda/inventario-del-lote.md
**L4 (ES)**
- Dice: Las pruebas de manejo se responden en Panel › Pruebas de manejo
- Pasa: La pantalla está en Panel › Lo que vendes › Pruebas de manejo (apps/web/app/panel/Visitas.tsx:4 y :73, encabezado «LO QUE VENDES»).
- ES: Las pruebas de manejo se responden en Panel › Lo que vendes › Pruebas de manejo
- EN: Test drives are answered in Dashboard › What you sell › Test drives
**L27 (ES y EN)**
- Dice: En compre aquí pague aquí: **Enganche**, **Pago a la semana** (desde $25), **Meses** (12, 18, 24 o 36) y «Reportas los pagos al crédito». / In buy here pay here: ... [líneas 92-93]
- Pasa: En compre aquí pague aquí la herramienta no muestra los interruptores de financiamiento, «Aceptas carros a cambio», «Prueba de manejo en casa» ni la garantía: esos solo salen en la otra rama (apps/web/app/panel/Autos.tsx, herramientaAutosBloques, if (bhph) ... else ...). Sí salen el cargo del dealer, carros en el lote, las horas de prueba y los precios.
- ES: En compre aquí pague aquí no salen los interruptores de financiamiento, cambios y prueba en casa, ni el enganche con ITIN, el pago de ejemplo o la garantía; en su lugar salen **Enganche**, **Pago a la semana** (desde $25), **Meses** (12, 18, 24 o 36) y «Reportas los pagos al crédito». El cargo del dealer, Carros en el lote, las horas de prueba y el precio de cada carro salen igual.
- EN: In buy here pay here the financing, trade-in and home test drive switches do not show, nor the ITIN down payment, the example payment or the warranty; instead you get **Down payment**, **Weekly payment** (from $25), **Months** (12, 18, 24 or 36) and "You report payments to credit." The dealer fee, Cars on the lot, test drive times and each car's price show the same.
**L36 (ES y EN) · FRENA ABRIR**
- Dice: **El cargo del dealer no pasa del tope del estado** (hoy $477, a verificar cada año). / (today $477, to be verified every year) [línea 101]
- Pasa: $477 era el tope de 2025. El aviso oficial de la State Board of Vehicle Manufacturers, Dealers and Salespersons de PA, fechado 01/13/2026, fija para 2026 $490 (trámite electrónico) y $409 (no electrónico): https://www.pa.gov/content/dam/copapwp-pagov/en/dos/department-and-offices/bpoa/vehicle/Annual%20Fee.pdf . La app sigue con 47700 en platform_config.dealer_doc_fee_cap_cents (packages/db/migrations/0093_autos_inventario.sql:141-143; valor de fábrica en 0105_configuracion_comunidad.sql:109-110; la base local tiene 47700). Se cambia en Super Admin › Catálogo › Cargo del dealer (apps/web/app/ad
- ES: **El cargo del dealer no pasa del tope que usa la app** (lo ves en Tu herramienta › Cargo del dealer). El tope del estado en 2026 es $490 si el trámite es electrónico y $409 si no lo es; se revisa cada año. La app guarda un solo tope: si haces el trámite sin sistema electrónico, no pongas más de $409.
- EN: **The dealer fee does not exceed the cap the app uses** (you see it in Your tool › Dealer fee). The state cap for 2026 is $490 if the paperwork is processed electronically and $409 if it is not; it is reviewed every year. The app keeps a single cap: if you process it non-electronically, do not set more than $409.
**L47 (ES y EN) · FRENA ABRIR**
- Dice: **Free**: se ven **5 vehículos** a la vez (los vendidos u ocultos no cuentan). Con Pro, todos. / With Pro, all of them. [línea 115]
- Pasa: Con Pro la página del negocio muestra como máximo 40 vehículos (apps/web/lib/autos-publico.ts:35 TOPE_CARROS_FICHA = 40 y :60 limit). En Free el tope de 5 solo se aplica al agregar un carro o volver a mostrarlo (lib/autos.ts topeFree). Al bajar de Pro a Free no se esconde ninguno: aFree solo cambia el plan (lib/suscripcion.ts:409-419) y la consulta pública no filtra por plan (autos-publico.ts:53-60).
- ES: **Free**: puedes tener **5 vehículos** a la vista (en el lote o apartados); con 5, no puedes agregar ni volver a mostrar otro (los vendidos o los que tú ocultas no cuentan). Si pasas de Pro a Free, los que ya estaban a la vista se quedan. Con Pro puedes agregar más; tu página muestra hasta 40.
- EN: **Free**: you can have **5 vehicles** showing (on the lot or held); with 5, you cannot add or show another one (sold ones or ones you hide do not count). If you go from Pro to Free, the ones already showing stay. With Pro you can add more; your page shows up to 40.
**L51 (ES y EN)**
- Dice: Los filtros (Con ITIN, Sin crédito, Enganche bajo, Con garantía, Aceptan tu carro, Título limpio, Prueba en casa) también salen solos. / (With ITIN, No credit, Low down payment, With warranty, They take your car, Clean title, Test drive at home) [líneas 119-120]
- Pasa: No existe un filtro «Prueba en casa» en Venta de Autos. El de prueba se llama «Prueba de manejo» y sale cuando tienes horas de prueba abiertas (lib/autos.ts, recalcularFiltrosAutos: F.add("prueba"); opciones en packages/db/seeds/paginas.sql:500-512). En inglés los nombres son «Warranty» y «Trade-in». «Título limpio» exige que todos los carros a la vista tengan título limpio e historial (lib/autos.ts, V.every title limpio && history).
- ES: Los filtros (Con ITIN, Sin crédito, Enganche bajo, Con garantía, Aceptan tu carro, Título limpio, Prueba de manejo) también salen solos. «Título limpio» solo sale si todos tus carros a la vista tienen título limpio e historial; «Prueba de manejo», si tienes horas de prueba abiertas.
- EN: The filters (With ITIN, No credit, Low down payment, Warranty, Trade-in, Clean title, Test drive) also show by themselves. "Clean title" only shows if every car showing has a clean title and a history report; "Test drive", if you have open test drive times.
**L90 (EN)**
- Dice: "Test drive at your home"; **ITIN down payment from**
- Pasa: El interruptor del panel en inglés se llama «Test drive at home» (apps/web/app/panel/Autos.tsx, fila home: E2("Prueba de manejo en casa", "Test drive at home")). «Test drive at your home» es el texto de la tarjeta del buscador.
- ES: «Prueba de manejo en casa» (sin cambio)
- EN: "Test drive at home"; **ITIN down payment from**
**L106 (EN)**
- Dice: it always says "Salvage title: not driven on the road until it passes state inspection,"
- Pasa: El texto real en inglés es «Salvage title: it cannot be driven on the street until it passes state inspection.» (apps/web/lib/autos-comun.ts:72).
- ES: Siempre dice «Título salvage: no se maneja en la calle hasta pasar la inspección del estado.» (sin cambio)
- EN: it always says "Salvage title: it cannot be driven on the street until it passes state inspection."
**L118 (EN)**
- Dice: "They finance with ITIN · rate, months and down payment in writing"
- Pasa: La tarjeta en inglés dice «ITIN financing · rate, term and down payment in writing» (apps/web/lib/autos.ts, recalcularFiltrosAutos, tj.fee).
- ES: «Financian con ITIN · tasa, meses y enganche por escrito» (sin cambio)
- EN: "ITIN financing · rate, term and down payment in writing"
**L127 (EN)**
- Dice: Fixed line: "The out-the-door price: with taxes, tags and dealer fees, before signing."
- Pasa: La línea fija en inglés termina en «before you sign.» (apps/web/lib/autos-comun.ts:58).
- ES: Línea fija: «El precio en la puerta: con impuestos, placas y cargos del dealer, antes de firmar.» (sin cambio)
- EN: Fixed line: "The out-the-door price: with taxes, tags and dealer fees, before you sign."

# Doctores

## docs/ayuda/privacidad-de-datos-de-salud.md
**L24 (ES y EN) · FRENA ABRIR**
- Dice: Tu nota, tu motivo y tu seguro no salen en búsquedas, analítica, exportaciones ni en El Compa. / ...analytics, exports or in El Compa.
- Pasa: «Descargar mis datos» y «Exportar sus datos» del equipo traen el seguro guardado (user_insurances exporta «seguros»: aseguradora, plan, últimos 4) y el seguro copiado en la cita (operations.details.seguro; apps/web/lib/citas-salud.ts:123; mapa-de-datos.json archivo.operations.sale incluye details). La nota y el motivo (op_private) no salen.
- ES: - Tu nota y tu motivo no salen en búsquedas, analítica, exportaciones ni en El Compa. Tu seguro tampoco sale en búsquedas, en El Compa ni en el archivo que exporta un negocio. Sí viene en tu archivo de «Descargar mis datos» y en el que arma el equipo de To'Latino cuando atiende un pedido de tus datos.
- EN: - Your note and your reason don't appear in searches, analytics, exports or in El Compa. Your insurance doesn't appear in searches, in El Compa or in the file a business exports either. It does come in your «Download my data» file and in the one the To'Latino team prepares when it handles a request for your data.

# Sin dueño claro (a la coordinadora)

## docs/ayuda/avisos-en-tu-telefono.md
**L11 (ES y EN)**
- Dice: Lo crítico (una cancelación o un cambio de fecha u hora de tu evento) te llega siempre también por texto. / Critical ones always also arrive by text.
- Pasa: Si el número respondió STOP, tampoco sale el SMS crítico: queda «baja» (lib/avisos.ts:78-79). La misma frase está en notificaciones.md líneas 18 y 131.
- ES: Lo crítico (una cancelación o un cambio de fecha u hora de tu evento) te llega también por texto, aun con avisos encendidos o de noche, salvo que hayas respondido STOP.
- EN: Critical ones (a cancellation or a date or time change of your event) also arrive by text, even with notifications on or at night, unless you replied STOP.
**L34 (ES y EN)**
- Dice: Apagaste un tipo (por ejemplo «Pedidos») | No te llega ni push ni texto; queda en la campana. / You turned a type off ... it stays in the bell.
- Pasa: Con los tipos de Comunidad y Eventos apagados, el aviso no llega ni a la campana (lib/avisos.ts:81; avisarMuchos, lib/avisos.ts:187). La frase de la línea 13 («Todo aviso queda además en la campana») tiene la misma excepción.
- ES: Si es de Comunidad o Eventos, no te llega ni a la campana. Los demás tipos (pedidos, reservaciones, empleos, tu carro…): no te llega ni push ni texto; queda en la campana.
- EN: If it is Community or Events, it does not arrive, not even in the bell. Other types (orders, bookings, jobs, your car…): no push and no text; it stays in the bell.
**L39 (ES y EN) · FRENA ABRIR**
- Dice: No te mandamos más textos. / We stop texting you.
- Pasa: STOP corta los SMS de avisos y de El Compa (lib/avisos.ts:74-78; lib/compa/canales.ts:188-199). El código para entrar va por lib/sms › enviarSms, que no consulta la baja (lib/sms/index.ts:30-45). El operador podría bloquearlo por su cuenta.
- ES: No te mandamos más textos de avisos ni de El Compa; los avisos push siguen si los tienes encendidos. To'Latino no frena tu código para entrar ni el link de un Mandao que alguien te manda. Para volver, responde START.
- EN: We stop texting you notices and El Compa messages; push notifications continue if you have them on. To'Latino does not hold back your sign-in code or the link of a Mandao someone sends you. To come back, reply START.
**L44 (ES y EN) · FRENA ABRIR**
- Dice: Nunca publicidad por aquí / Never ads here
- Pasa: Con «Novedades de To'Latino» encendido (enciende también mkt_push), las campañas salen por push (lib/perfil.ts:108; lib/avisos.ts:88; lib/crecimiento/campanas.ts:175; plantilla mkt_campana_push con push).
- ES: No. Las novedades de To'Latino solo te llegan si enciendes «Novedades de To'Latino» en Mi cuenta › Avisos (viene apagado), nunca de 10 PM a 7 AM y con tope por semana. Lo que publica hoy un negocio que sigues te llega con «Lo que traen hoy» (viene encendido; lo apagas en Mi cuenta › Avisos). Lo que se puede se agrupa: el estado nuevo de un pedido reemplaza al anterior.
- EN: No. To'Latino updates only reach you if you turn on «To'Latino updates» in My account › Notifications (off by default), never from 10 PM to 7 AM and with a weekly cap. What a business you follow posts today reaches you with «What they have today» (on by default; you turn it off in My account › Notifications). We group what we can: an order's new status replaces the previous one.
**L48 (ES y EN) · FRENA ABRIR**
- Dice: ¿Qué ven Apple o Google? Solo el título y el texto del aviso; lo de Salud, Soporte y tu cuenta, ni eso. / Only the notice's title and text; for Health, Support and your account, not even that.
- Pasa: Además del título y el texto, a Apple y Google les llega la etiqueta para agrupar: collapse_key «<tipo>:<id>», tomada de la referencia del aviso (lib/push/cola.ts:54). Va como apns-collapse-id y thread-id (lib/push/apns.ts:54, 84; lib/push/cola.ts:113-114) y como collapseKey de FCM (lib/push/fcm.ts:43). También en lo privado: «support:<número de caso>» (lib/soporte.ts:336-337) y «appointment:<número>» en las citas de Salud (lib/citas-salud.ts:158). Lo privado solo cambia el título y el texto por el genérico (lib/push/cola.ts:24, 43). La app debería quitar esa etiqueta en lo privado.
- ES: El título y el texto del aviso, y una etiqueta para agruparlos con el tipo y el número de lo que trata (por ejemplo, tu pedido o tu caso). Lo de Salud, Soporte y tu cuenta va sin título ni texto (solo «Tienes un aviso nuevo en To'Latino.»). Tu número de teléfono no viaja en el aviso.
- EN: The notice's title and text, plus a label to group them with the type and number of what it is about (for example, your order or your case). Health, Support and account notices go without title or text (only «You have a new notice in To'Latino.»). Your phone number does not travel in the notice.
## docs/ayuda/borrar-mi-cuenta.md
**L7 (ES y EN) · FRENA ABRIR**
- Dice: Si borras tu cuenta tienes 30 días para arrepentirte; después se borra todo. Los cobros quedan en Stripe como pide la ley. / after that everything is deleted. Payment records stay with Stripe as the law requires. (líneas 7 y 73-74)
- Pasa: No se borra todo, y lo que queda no está solo en Stripe. To'Latino guarda sus propios registros de pedidos, citas, boletos y cobros, seudonimizados como «Cuenta borrada» (packages/db/mapa-de-datos.json: operations, payments, tickets, mandao_orders = seudonimizar; users.first_name = 'Cuenta borrada'). También quedan filas de auditoría (data_exports, mandao_otra_vez = guardar) (apps/web/lib/datos/purgar.ts:10-16). La línea 14 del mismo artículo lo dice, pero la frase de arriba, sola, es lo que El Compa citaría.
- ES: **Si borras tu cuenta tienes 30 días para arrepentirte; después se borra lo tuyo. Tus pedidos, citas, boletos y cobros se guardan como pide la ley, sin tu nombre ni tu teléfono, y lo de tus tarjetas queda en Stripe.**
- EN: **If you delete your account you have 30 days to change your mind; after that your data is deleted. Your orders, appointments, tickets and payments are kept as the law requires, without your name or phone, and your card data stays with Stripe.**
**L8 (ES y EN) · FRENA ABRIR**
- Dice: Durante esos 30 días tu cuenta sigue como está: si entras (con el código o con tu llave de acceso) o tocas **«Cancelar el borrado»**, se cancela. / During those 30 days your account stays as it is (líneas 8 y 75)
- Pasa: No sigue como está: no se puede empezar algo nuevo como un «Voy» o un patrocinio (apps/web/lib/rsvp.ts:65-69, lib/patrocinio.ts:627), el plan del hogar queda en pausa (lib/partes-vivas.ts, frenarPlan), los Mandaos programados o semanales no salen (lib/mandao-cliente.ts:351-356) y el negocio de un único dueño deja de cobrar (packages/db/migrations/0555_partes_vivas.sql, negocio_se_fue). La tabla del propio artículo lo dice.
- ES: Durante esos 30 días tus datos siguen ahí y puedes seguir usando la app, pero algunas cosas se frenan: no puedes empezar algo nuevo como un «Voy» o un patrocinio, tus Mandaos programados no salen y tu plan del hogar queda en pausa (ver «Qué pasa en cada caso»). Si vuelves a entrar (con el código o con tu llave de acceso) o tocas **«Cancelar el borrado»**, se cancela. Si el borrado lo programó To'Latino, solo Soporte lo cancela.
- EN: During those 30 days your data is still there and you can keep using the app, but some things stop: you can't start something new like a "Going" or a sponsorship, your scheduled Mandaos don't go out and your home plan is paused (see "What happens in each case"). If you sign in again (with the code or your passkey) or tap **"Cancel deletion"**, it is cancelled. If To'Latino scheduled the deletion, only Support can cancel it.
## docs/ayuda/comunidad-reportar-y-apelar.md
**L11 (ES y EN)**
- Dice: Lo que reportas **deja de verse solo para ti**. Los demás lo siguen viendo mientras una persona de To'Latino decide.
- Pasa: Reportar una conversación no la oculta a nadie, tampoco a quien reporta (apps/web/lib/mensajes-vecinos.ts:244-269). La hoja dice «Lo revisamos en 48 h. Solo con tu reporte el equipo puede leer esta conversación…», no «Ya no lo ves» (app/(app)/comunidad/mensajes/[id]/Chat.tsx:106).
- ES: La publicación o el comentario que reportas **deja de verse solo para ti**; los demás lo siguen viendo mientras una persona de To'Latino decide. Una conversación reportada la sigues viendo: la pantalla dice «Lo revisamos en 48 h.» y, si te sientes en peligro, bloquea a la persona.
- EN: The post or comment you report **stops showing, only for you**; everyone else keeps seeing it while a To'Latino person decides. A reported conversation stays visible to you: the screen says «We review it within 48 h.» and, if you feel unsafe, block the person.
**L14 (ES y EN)**
- Dice: **Nadie sabe que fuiste tú.** Cuando decidimos, te llega «Revisamos tu reporte» con el resultado.
- Pasa: El aviso com_rep_ok/com_rep_no solo se manda al decidir publicaciones y comentarios (apps/web/app/admin/acciones-confianza.ts:96; acciones-contenido.ts:72). La decisión sobre una persona (acciones-confianza.ts:102-132) o sobre una conversación no avisa a quien reportó.
- ES: **Nadie sabe que fuiste tú.** Si reportaste una publicación o un comentario, cuando decidimos te llega «Revisamos tu reporte» con el resultado. De un reporte a una persona o a una conversación no te llega respuesta.
- EN: **Nobody knows it was you.** If you reported a post or a comment, when we decide you get «We reviewed your report» with the result. For a report about a person or a conversation you do not get an answer.
**L15 (ES y EN)**
- Dice: **Cuando To'Latino oculta algo tuyo** (publicación, comentario, mensaje o foto) o **te sanciona**, te llega un aviso con **el motivo** («Ocultamos tu comentario: …») y **Apelar**.
- Pasa: Una foto de un mensaje que quita el equipo solo avisa con mod_hide, sin enlace ni apelación (apps/web/app/admin/acciones-confianza.ts:169-176). Los avisos apelables solo incluyen fotos de publicaciones o las de la revisión automática (lib/apelaciones.ts, FILAS; migración 0100, appeals_antes).
- ES: **Cuando To'Latino oculta algo tuyo** (publicación, comentario, mensaje entre vecinos o foto de una publicación) o **te sanciona**, te llega un aviso con **el motivo** («Ocultamos tu comentario: …») y puedes **Apelar**. Lo oculto lo sigues viendo tú, con el motivo. Nada se borra. Si quitamos una foto que mandaste en un mensaje, te llega el motivo, pero la foto ya no se ve (ni para ti: sale «Foto quitada por To’Latino.») y no se apela desde la app: escribe a Soporte.
- EN: **When To'Latino hides something of yours** (post, comment, message between neighbors or a post photo) or **sanctions you**, you get a notice with **the reason** («We hid your comment: …») and you can **Appeal**. You still see what is hidden, with the reason. Nothing is deleted. If we remove a photo you sent in a message, you get the reason, but the photo no longer shows (not even for you: it says «Photo removed by To’Latino.») and there is no appeal in the app: write to Support.
**L18 (ES y EN)**
- Dice: Se apela **una vez** y hasta **14 días** después del aviso.
- Pasa: Una sanción solo se puede apelar mientras sigue vigente (packages/db/migrations/0100_moderacion_apelaciones.sql, appeals_antes: ends_at > now(); apps/web/lib/apelaciones.ts FILAS 'sanction'). Un silencio de 7 días deja de poder apelarse al día 7.
- ES: Se apela **una vez** y hasta **14 días** después del aviso. Una sanción solo se apela mientras está vigente: el silencio de 7 días, dentro de esos 7 días.
- EN: You can appeal **once** and up to **14 days** after the notice. A sanction can only be appealed while it is in force: the 7-day mute, within those 7 days.
**L25 (ES y EN)**
- Dice: Publicar (y el hilo y Mensajes) te dice **hasta cuándo y por qué**, con «Ver y apelar».
- Pasa: «Ver y apelar» solo está en Publicar (app/(app)/comunidad/nuevo/Nuevo.tsx:115) y en el hilo (p/[id]/Hilo.tsx:359). En Mensajes solo sale el texto de error al enviar, con fecha y motivo (lib/moderacion.ts:92-96), sin enlace.
- ES: Publicar y el hilo te dicen **hasta cuándo y por qué**, con «Ver y apelar». En Mensajes, al intentar enviar, ves hasta cuándo y por qué; apelas en Mi cuenta › Avisos de moderación.
- EN: Posting and the thread tell you **until when and why**, with «View and appeal». In Messages, when you try to send, you see until when and why; you appeal in My account › Moderation notices.
**L26 (ES y EN)**
- Dice: **Lo que las reglas revisan solas** (marcan para que una persona decida; nunca ocultan solas) / they never hide anything on their own
- Pasa: Los textos solo se marcan (apps/web/lib/moderacion.ts:145-175). Las fotos públicas se retienen o se rechazan solas al subirlas (apps/web/app/api/medios/route.ts:73-77; lib/fotos-revision.ts:341-355), y el auto-ocultar por reportes oculta sin persona (moderacion.ts:341).
- ES: **Lo que las reglas revisan solas:** en los textos (muy parecidos repetidos, 3 en 24 h; palabras de odio, estafas o de inmigración; señales de dónde vive alguien o placas) solo marcan para que una persona decida; nunca los ocultan solas. Las fotos sí: un modelo propio revisa desnudez antes de que la foto se vea y puede retenerla o rechazarla solo. En las fotos públicas, si duda, pide una segunda opinión a un proveedor de IA; las fotos de mensajes nunca salen a un proveedor. Si una foto pública queda retenida o rechazada, te avisamos y puedes pedir que la revise una persona (ver «Tus fotos»); la de un mensaje la revisa una persona del equipo. Los **teléfonos, correos y números privados** nunca se guardan: se rechazan al escribir.
- EN: **What the rules check on their own:** in text (very similar texts repeated, 3 in 24 h; hate words, scams or immigration scams; signs of where someone lives or license plates) they only flag it for a person to decide; they never hide text on their own. Photos are different: our own model checks for nudity before the photo shows and can hold or reject it on its own. For public photos, if it is unsure, it asks an AI provider for a second opinion; photos in messages never go to a provider. If a public photo is held or rejected, we tell you and you can ask a person to review it (see “Your photos”); a person on the team reviews a photo in a message. **Phone numbers, emails and private numbers** are never saved: they are rejected as you type.
**L29 (ES y EN)**
- Dice: si **5 personas distintas** (de teléfonos distintos y con cuentas de más de 3 días) reportan lo mismo en 24 h, se oculta
- Pasa: El reporte de un Coronel (rango que da el equipo) vale 3 (apps/web/lib/moderacion.ts:338), así que pueden bastar menos de 5 personas.
- ES: **Auto-ocultar:** si **5 personas distintas** (de teléfonos distintos y con cuentas de más de 3 días) reportan lo mismo en 24 h, se oculta mientras lo revisamos, con aviso y Apelar. El reporte de un Coronel o de un General del Barrio cuenta como 3. Varias cuentas desde un mismo teléfono cuentan como una sola persona.
- EN: **Auto-hide:** if **5 different people** (from different phones and with accounts more than 3 days old) report the same thing in 24 h, it is hidden while we review it, with a notice and Appeal. A report from a Colonel or a Neighborhood General counts as 3. Several accounts from one phone count as one person.
**L40 (ES y EN)**
- Dice: **Mi foto dice «espera revisión»:** el modelo la marcó o no pudo revisarla; una persona la mira (plazo 4 h). La publicación sí salió.
- Pasa: Una foto retenida al subirla no queda en la publicación (app/api/medios/route.ts:73-77; Nuevo.tsx:75-76). La reintenta el barrido automático (lib/fotos-revision.ts:303-367); no abre un caso con plazo de 4 h y una persona la ve cuando se pide revisión. El aviso es foto_revision (migración 0196).
- ES: **Mi foto quedó en revisión:** no se agregó a tu publicación. Te llega el aviso «Tu foto está en revisión»; la volvemos a revisar y también puedes pedir que la revise una persona en Mi cuenta › Avisos de moderación. No hay un plazo fijo. Si publicas mientras tanto, sale sin esa foto. Si está bien, te llega «Tu foto ya se puede publicar»: súbela otra vez y entra directo.
- EN: **My photo went under review:** it was not added to your post. You get the notice «Your photo is under review»; we check it again and you can also ask a person to review it in My account › Moderation notices. There is no fixed time. If you post meanwhile, it goes out without that photo. If it is fine, you get «Your photo can be published»: upload it again and it goes straight in.
**L54 (ES y EN) · FRENA ABRIR · texto fijado por la coordinadora (punto 15 de apertura-correcciones-2-23dic.md): solo la respuesta, tras «¿Leen mis mensajes?»**
- Dice: **¿Leen mis mensajes?** Solo si alguien reporta esa conversación (y solo mientras el caso está abierto), o el mensaje que tú apelaste.
- Pasa: Una foto de un mensaje entre vecinos que el modelo dejó en revisión va a la cola Medios sin reporte (lib/mensajes-vecinos.ts:144, marcar regla img), y el equipo la ve por app/api/mensajes/foto/[id]/route.ts:103-114 (auditado: mensajes.foto.ver, «foto en revisión»). El mensaje apelado solo se ve mientras la apelación está abierta (lib/admin-dm.ts:61-66).
- ES: El texto, solo si alguien reporta esa conversación (y solo mientras el caso está abierto) o si apelas un mensaje oculto. Además, una foto que la revisión automática marca o no puede revisar la mira una persona. Y si un banco disputa el cobro de un pedido, tu chat con el negocio sobre ese pedido va en la evidencia.
- EN: The text, only if someone reports that conversation (and only while the case is open) or if you appeal a hidden message. Also, a photo that the automatic check flags or cannot check is looked at by a person. And if a bank disputes the charge for an order, your chat with the business about that order is included in the evidence.
## docs/ayuda/comunidad-vecinos-seguir-bloquear-y-mensajes.md
**L22 (ES y EN)**
- Dice: **⌄** (silenciar, bloquear)
- Pasa: El menú del perfil también tiene «Reportar a {nombre}» (apps/web/app/(app)/comunidad/v/[id]/Vecino.tsx:73-77).
- ES: **⌄** (silenciar, bloquear, reportar)
- EN: **⌄** (mute, block, report)
**L54 (ES y EN)**
- Dice: - «Ocultamos tu foto»: con el motivo, cuando el equipo quita una foto que mandaste.
- Pasa: Cuando el equipo quita una foto de un mensaje se manda mod_hide con tipo «foto» (app/admin/acciones-confianza.ts:177). Esa plantilla tiene el título «Contenido oculto» y el texto «Ocultamos tu {tipo}: {motivo}.» (packages/db/migrations, plantilla mod_hide). No hay ningún aviso titulado «Ocultamos tu foto» y el aviso no trae enlace.
- ES: - «Contenido oculto»: «Ocultamos tu foto: {motivo}.», cuando el equipo quita una foto que mandaste en un mensaje (sin Apelar).
- EN: - «Content hidden»: «We hid your photo: {reason}.», when the team removes a photo you sent in a message (no Appeal).
**L71 (ES y EN)**
- Dice: «Ya empezaste 10 conversaciones hoy. Sigue mañana.» / «You already started 10 conversations today. Continue tomorrow.»
- Pasa: El mensaje real es «Llegaste a {tope} conversaciones nuevas hoy. Vuelve mañana.», y el primer día de la cuenta el tope es 5 (apps/web/lib/moderacion.ts:67-71).
- ES: | Empiezas la conversación 11 del día (la 6 en las primeras 24 h de tu cuenta) | «Llegaste a 10 conversaciones nuevas hoy. Vuelve mañana.» (el primer día: «Llegaste a 5 conversaciones nuevas hoy (la mitad el primer día de tu cuenta). Vuelve mañana.») |
- EN: | You start conversation 11 of the day (6 in your account's first 24 h) | «You reached 10 new conversations today. Come back tomorrow.» (on the first day: «You reached 5 new conversations today (half on your account's first day). Come back tomorrow.») |
**L86 (ES y EN)**
- Dice: **¿Puedo reportar una conversación si ya bloqueé a la persona?** Sí, desde la conversación antes de bloquear; el reporte sigue.
- Pasa: Con un bloqueo la conversación no existe para ninguno de los dos (apps/web/lib/mensajes-vecinos.ts:94-96, otraPersona con sinBloqueo), así que desde la pantalla ya no se puede reportar. Un reporte hecho antes sigue.
- ES: **¿Puedo reportar una conversación si ya bloqueé a la persona?** Desde la app, no: con el bloqueo la conversación ya no se ve. Repórtala antes de bloquear; el reporte sigue aunque bloquees después. Si ya bloqueaste, puedes desbloquear, reportarla y volver a bloquear (mientras está desbloqueada, la persona te puede ver y escribir; si ella también te bloqueó, la conversación no vuelve).
- EN: **Can I report a conversation if I already blocked the person?** Not from the app: with the block you no longer see the conversation. Report it before blocking; the report continues even if you block afterwards. If you already blocked, you can unblock, report it and block again (while unblocked, the person can see you and message you; if they also blocked you, the conversation does not come back).
**L87 (ES y EN) · FRENA ABRIR**
- Dice: **¿To'Latino lee mis mensajes?** No. El equipo solo los puede leer cuando alguien de la conversación la reporta, y solo mientras el caso está abierto.
- Pasa: El equipo también lee el mensaje oculto que su autor apela, mientras la apelación está abierta, aunque el caso del reporte ya esté cerrado (apps/web/lib/admin-dm.ts:82-86). La línea 47 («Solo con un reporte abierto…») tiene la misma omisión.
- ES: **¿To'Latino lee mis mensajes?** No. El equipo solo puede leer una conversación cuando alguien de ella la reporta, y solo mientras el caso está abierto. Si apelas un mensaje tuyo que ocultamos, puede leer ese mensaje mientras la apelación está abierta. Una foto que mandas y queda en revisión la ve una persona del equipo para decidir. Cada vez queda anotado.
- EN: **Does To'Latino read my messages?** No. The team can only read a conversation when someone in it reports it, and only while the case is open. If you appeal a message of yours that we hid, the team can read that message while the appeal is open. A photo you send that goes under review is seen by a person on the team to decide. Every view is logged.
**L150 (EN)**
- Dice: «You have a new follower»: «{name} started following you. You can write to them now.»
- Pasa: La plantilla dice «{nombre} started following you. You can now message them.» (packages/db/migrations/0099_vecinos_mensajes.sql:212).
- ES: «Tienes un seguidor nuevo»: «{nombre} te empezó a seguir. Ya le puedes escribir.»
- EN: «You have a new follower»: «{name} started following you. You can now message them.»
## docs/ayuda/correo.md
**L10 (ES y EN)**
- Dice: Recibos ... cuando terminan tu pedido (recogido o entregado), cuando el restaurante confirma tu mesa y, para el dueño, cada cobro de Pro.
- Pasa: También sale recibo de la compra de boletos (lib/boletos.ts:643; lib/correo/recibos.ts:109-113) y de un encargo de tienda cuando se cobra al confirmarlo (lib/correo/recibos.ts:52-70; lib/encargos-ciclo.ts:142).
- ES: Recibos (encendidos por defecto; se apagan en Avisos): cuando terminan tu pedido (recogido o entregado), cuando compras boletos, cuando una tienda confirma y cobra tu encargo, cuando el restaurante confirma tu mesa y, para el dueño, cada cobro de Pro.
- EN: Receipts (on by default; you turn them off in Notifications): when your order is finished (picked up or delivered), when you buy tickets, when a store confirms and charges your special order, when the restaurant confirms your table and, for the owner, each Pro charge.
**L12 (ES y EN) · FRENA ABRIR**
- Dice: qué se mandó, a quién (enmascarado para el equipo) / to whom (masked for the team)
- Pasa: Solo el correo sale enmascarado (a***@dominio, lib/admin-notif.ts:27, 59). En la misma lista el equipo ve a la persona: su nombre o, si no tiene nombre, su teléfono completo (lib/admin-notif.ts:47, campo quien = nombre o u.phone).
- ES: qué se mandó, a quién (el equipo ve tu correo enmascarado y tu nombre, o tu teléfono si no tienes nombre), cuándo y si salió.
- EN: what was sent, to whom (the team sees your email masked and your name, or your phone number if you have no name), when and whether it went out.
**L27 (ES y EN) · FRENA ABRIR**
- Dice: No mandamos publicidad por correo. / We do not send advertising by email.
- Pasa: Sí salen campañas de Crecimiento por correo a quien encendió «Novedades de To'Latino» y confirmó su correo, con «Darme de baja» (apps/web/lib/crecimiento/campanas.ts:156, 177-186). También hay un resumen semanal opcional (lib/canales/barrido.ts:100-131).
- ES: Para tus recibos y, si escribes a Soporte, sus respuestas. Solo te llegan novedades de To'Latino por correo si encendiste «Novedades de To'Latino» en Mi cuenta › Avisos (viene apagado) y confirmaste tu correo, y cada una trae «Darme de baja». El «Resumen semanal del barrio» también viene apagado.
- EN: For your receipts and, if you write to Support, its replies. You only get To'Latino updates by email if you turned on «To'Latino updates» in My account › Notifications (it is off by default) and confirmed your email, and each one has «Unsubscribe». The «Weekly neighborhood digest» is also off by default.
**L27 (ES y EN) · FRENA ABRIR**
- Dice: Para tus recibos y para recuperar tu cuenta. / For your receipts and to recover your account.
- Pasa: No hay ninguna forma de recuperar la cuenta con el correo. Se entra solo con el teléfono y el código (lib/sms/codigo.ts; app/entrar no usa el correo). «Recuperar» solo aparece en textos (lib/correo/index.ts:88; lib/panel-reglas.ts:21). El correo sirve para recibos, respuestas de Soporte (lib/soporte-canales.ts:24), campañas si las encendiste, el resumen semanal y el aviso de «tu ciudad abrió» (lib/ciudades/aviso.ts:73).
- ES: Para tus recibos y, si escribes a Soporte, sus respuestas. Con tu correo no se entra ni se recupera la cuenta: se entra con tu teléfono.
- EN: For your receipts and, if you write to Support, its replies. Your email is not used to sign in or to recover your account: you sign in with your phone.
**L53 (EN)**
- Dice: Yes: My account › Notices › Email › Receipts. (también «in Notices», línea 35)
- Pasa: La pantalla en inglés se llama «Notifications» (app/(app)/cuenta/avisos/Avisos.tsx, título E2("Avisos", "Notifications")).
- ES: Sí: Mi cuenta › Avisos › Correo › Recibos.
- EN: Yes: My account › Notifications › Email › Receipts.
## docs/ayuda/cuenta-entrar.md
**L25 (ES y EN)**
- Dice: | 5 códigos equivocados, o más de 5 códigos pedidos en una hora | «Demasiados intentos. Prueba otra vez en una hora.» | Esperar una hora. Es para proteger tu cuenta. | / | 5 wrong codes, or more than 5 codes asked in an hour | ... | Wait an hour. |
- Pasa: El tope de 5 intentos equivocados es por código: se puede pedir otro con Reenviar y ese empieza de cero, mientras no se hayan pedido 5 en la última hora (apps/web/lib/cuenta.ts, pedirCodigo y verificarCodigo: `attempts` de la fila más reciente). La hora de espera solo aplica al tope de códigos pedidos. El mensaje en pantalla dice «en una hora» en los dos casos (app/api/cuenta/_respuesta.ts).
- ES: | 5 códigos equivocados, o 5 códigos pedidos en una hora | «Demasiados intentos. Prueba otra vez en una hora.» | Si fueron códigos equivocados, toca Reenviar y usa el código nuevo. Si ya pediste 5 códigos en una hora, espera. Es para proteger tu cuenta. |
- EN: | 5 wrong codes, or 5 codes asked in an hour | «Too many tries. Try again in an hour.» | If it was wrong codes, tap Resend and use the new code. If you already asked for 5 codes in an hour, wait. It is to protect your account. |
**L29 (ES y EN) · FRENA ABRIR**
- Dice: | Cuenta borrándose (30 días de gracia) | «Esta cuenta se está borrando: se borra del todo el {fecha}. Si fue un error, escríbele a Soporte antes.» | Soporte puede pedir a un Admin que la restaure antes de la fecha. | / | Account being deleted (30 days of grace) | ... | Support can ask an Admin to restore it before the date. |
- Pasa: Eso solo pasa cuando el borrado lo aplica el equipo (estado deleted_pending, apps/web/app/admin/acciones-colas.ts:615). Si la persona pidió borrar su cuenta, sigue activa y al entrar antes de los 30 días el borrado se cancela solo (lib/cuenta.ts abrirSesionEn, «Entrar antes de los 30 días cancela el borrado»; lib/perfil.ts borrarCuenta).
- ES: | Tú pediste borrar tu cuenta y entras antes de los 30 días | Entras como siempre y el borrado se cancela. | Si todavía quieres borrarla, pídelo otra vez. |
| El equipo está borrando la cuenta (30 días de gracia) | «Esta cuenta se está borrando: se borra del todo el {fecha}. Si fue un error, escríbele a Soporte antes.» | Soporte puede pedir a un Admin que la restaure antes de la fecha. |
- EN: | You asked to delete your account and you sign in within 30 days | You sign in as usual and the deletion is canceled. | If you still want to delete it, ask again. |
| The team is deleting the account (30 days of grace) | «This account is being deleted: it is fully erased on {date}. If this is a mistake, contact Support before then.» | Support can ask an Admin to restore it before the date. |
**L40 (ES y EN) · FRENA ABRIR**
- Dice: Nunca ofrezcas cambiar el número de una cuenta: eso lo hace
  una persona de Soporte. / Never offer to change the number of an account: a Support person does that.
- Pasa: La persona cambia su número sola en Mi cuenta › Mi perfil › Teléfono › Cambiar, con un código al número nuevo, y se avisa al número viejo (apps/web/app/(app)/cuenta/perfil/Perfil.tsx:67; lib/perfil.ts codigoTelNuevo y cambiarTelefono).
- ES: Nunca cambies tú el número de una cuenta. La persona lo cambia sola en Mi cuenta › Perfil › Teléfono › Cambiar, con un código que llega al número nuevo (ese número no puede tener ya una cuenta); al número viejo le llega un aviso. Si no puede entrar a su cuenta, pásalo a una persona de Soporte.
- EN: Never change the number of an account yourself. The person changes it in My account › Profile › Phone › Change, with a code sent to the new number (that number cannot already have an account); the old number gets a notice. If they cannot sign in to their account, pass it to a Support person.
## docs/ayuda/descargar-mis-datos.md
**L15 (ES y EN) · FRENA ABRIR**
- Dice: Lo de otras personas no viene: ni sus nombres, ni sus teléfonos, ni sus mensajes. Tampoco claves, códigos ni la ubicación exacta. / No passwords, codes or exact location either. (EN línea 69)
- Pasa: El archivo sí trae lo que la persona escribió sobre otros: los contactos de «Tu gente» (mandao_contacts: nombre, apodo, calle, apartamento, indicaciones y los 2 últimos dígitos; packages/db/mapa-de-datos.json archivo.mandao_contacts.sale, regla exporta «tu_gente»; migrations/0277_mandao_cliente.sql:31-44). También trae códigos propios: tickets.code, operations.door_code, rsvps.door_code, cupones y código de invitar (todos en archivo.*.sale; NUNCA_SE_EXPORTA en apps/web/lib/datos/mapa.ts:61 no cubre «code»). El teléfono completo de un contacto y las coordenadas no salen.
- ES: - **Lo de otras personas no viene**: ni sus cuentas, ni sus teléfonos, ni sus mensajes. **Sí viene lo que tú guardaste sobre alguien**, como tus contactos de «Tu gente» (nombre, apodo, dirección, indicaciones y los dos últimos números de su teléfono). No vienen claves, los códigos para entrar a tu cuenta ni las coordenadas de tu ubicación. **Sí vienen los códigos de tus boletos y de tus entradas, y tu código de invitar**: guarda el archivo en un lugar seguro.
- EN: - **Other people's data is not included**: not their accounts, phones or messages. **What you saved about someone does come**, such as your «Tu gente» contacts (name, nickname, address, directions and the last two digits of their phone). No passwords, sign-in codes or the coordinates of your location. **The codes of your tickets and entries, and your invite code, are included**: keep the file somewhere safe.
## docs/ayuda/direcciones.md
**L11 (ES y EN) · FRENA ABRIR**
- Dice: **Usar mi ubicación** pone la dirección más cercana a donde estás (con el permiso de ubicación del teléfono); el punto de tu
teléfono no se guarda. / **Use my location** puts the address closest to where you are (with the phone's location permission); your phone's point is not saved.
- Pasa: El punto del GPS del teléfono queda como pin de la puerta (apps/web/app/_dir/DireccionCampo.tsx:66-67, `pin: puerta`); al guardar viaja al servidor (app/(app)/cuenta/direcciones/[id]/Editor.tsx:36) y se guarda como punto de la dirección si está a 250 m o menos (lib/direcciones.ts puntoFinal y guardarDireccion: geo y pin_at). Solo la búsqueda no lo guarda.
- ES: **Usar mi ubicación** busca la dirección más cercana a donde estás (con el permiso de ubicación del teléfono) y pone el pin donde está tu teléfono. Si guardas así, ese punto queda guardado como el de tu puerta. Si no estás en tu puerta, mueve el mapa o toca **Volver al punto de la dirección** antes de guardar.
- EN: **Use my location** looks up the address closest to where you are (with the phone's location permission) and puts the pin where your phone is. If you save it like that, that point is saved as your door. If you are not at your door, move the map or tap **Back to the address point** before saving.
**L36 (ES y EN) · FRENA ABRIR**
- Dice: **¿Guardan dónde estoy?** No. «Usar mi ubicación» solo busca la dirección más cercana; el punto del teléfono no se guarda. / **Do you save where I am?** No. «Use my location» only looks up the closest address; the phone's point is not saved.
- Pasa: Si la persona guarda después de «Usar mi ubicación», el punto del teléfono se guarda como el pin de esa dirección (apps/web/app/_dir/DireccionCampo.tsx:66-67; lib/direcciones.ts puntoFinal/guardarDireccion).
- ES: **¿Guardan dónde estoy?** Solo si tú guardas. Si usas «Usar mi ubicación» y guardas la dirección, el punto donde está tu teléfono queda guardado como el punto de tu puerta. Si no quieres eso, toca «Volver al punto de la dirección» o mueve el mapa antes de guardar.
- EN: **Do you save where I am?** Only if you save. If you use «Use my location» and save the address, the point where your phone is gets saved as your door point. If you do not want that, tap «Back to the address point» or move the map before saving.
## docs/ayuda/entrar-con-face-id.md
**L36 (ES y EN)**
- Dice: | Tu cuenta está suspendida o se está borrando | No entra; ves el motivo y hasta cuándo, como con el código. | / | Your account is suspended or being deleted | It doesn't get in; you see the reason and until when, like with the code. |
- Pasa: Solo no entra si el borrado lo aplicó el equipo. Si lo pidió la persona, la llave entra y cancela el borrado, como dice la fila siguiente (apps/web/lib/cuenta.ts abrirSesionEn, la misma puerta para código y llave).
- ES: | Tu cuenta está suspendida, o el equipo la está borrando | No entra; ves el motivo y hasta cuándo, como con el código. |
- EN: | Your account is suspended, or the team is deleting it | It doesn't get in; you see the reason and until when, like with the code. |
## docs/ayuda/llamar-sin-ver-el-numero.md
**L6 (ES y EN)**
- Dice: **Llamar** te comunica con el repartidor de tu Mandao o de tu envío **sin que ninguno vea el número del otro**. (todo el artículo, incluidos el pedido de comida y el chat; EN línea 133)
- Pasa: La llamada con número oculto, el chat con el repartidor, Envíos y Mandao son de la segunda etapa y con la etapa 1 (producción) están apagados en el servidor: no hay botón y la acción contesta «Esto llega en la segunda etapa» (apps/web/lib/reparto-etapa.ts:14-26; app/_llamada/acciones.ts:11; app/api/llamada/route.ts:37; packages/db/migrations/0410_reparto_etapa.sql). El artículo no lo dice. El entorno de pruebas está en etapa 2.
- ES: Añadir al empezar «Qué hace»: **Todavía no está disponible.** Llamar sin ver el número, el chat con el repartidor, Mandao y Envíos llegan con la segunda etapa del reparto. Hoy, para hablar de tu pedido, usa **Llamar al negocio** o **Escribir al negocio**. Lo que sigue explica cómo funcionará.
- EN: Add at the start of "What it does": **Not available yet.** Calling without seeing the number, the chat with the driver, Mandao and Deliveries arrive with the second stage of delivery. Today, to talk about your order, use **Call the business** or **Write to the business**. What follows explains how it will work.
**L8 (ES y EN)**
- Dice: Solo queda el registro de que hubo una llamada: quién llamó a quién (por su papel, no por su número), cuándo, cuánto duró y cuánto costó. (EN línea 135: «who called whom (by role, not by number)»)
- Pasa: masked_calls guarda, además del papel, la cuenta de quien llama (caller_user, uuid referenciado a users). Es obligatoria para todo papel salvo counterpart y origin. También guarda el tramo o pedido y la referencia de la llamada en el proveedor (packages/db/migrations/0273_llamada_oculta.sql:88-99 y 109). El registro queda ligado a la persona, no solo a su papel. Lo cierto: nunca se guarda el número; la huella del teléfono se vacía al día (0273:474-478).
- ES: **No se graba.** To'Latino no guarda el audio de la llamada. Solo queda el registro de la llamada: quién llamó a quién (su papel y su cuenta de To'Latino, nunca su número), cuándo, cuánto duró y cuánto costó.
- EN: **It is not recorded.** To'Latino does not keep call audio. Only a record of the call stays: who called whom (their role and their To'Latino account, never their number), when, how long it lasted and what it cost.
**L15 (ES y EN)**
- Dice: En el panel de Envíos de un negocio no hay botón de llamar: ahí se escribe por la app (EN línea 142: «The business Deliveries panel has no call button»; también la nota del equipo, línea 91: «Sin botón todavía: el panel de Envíos»)
- Pasa: El panel de Envíos sí tiene «Llamar al repartidor», con número oculto y PIN, para el envío en curso (apps/web/app/panel/envios-bloques.ts:128; app/panel/Envios.tsx:53; app/panel/acciones-envios.ts:75-84; app/panel/[id]/[[...r]]/page.tsx:432-436). Lo ve el dueño o quien tiene «Entrega» (docs/ayuda/panel-envios.md:42). Es de la segunda etapa.
- ES: **Quién llama a quién:** quien pidió el Mandao y la otra persona de su link llaman **al repartidor**. En el panel de Envíos, el negocio tiene **Llamar al repartidor** mientras el envío está en curso, también con el número oculto. El repartidor de un negocio puede usar **Llamar al negocio**, que marca el teléfono público del negocio. (Nota del equipo: quitar «Sin botón todavía: el panel de Envíos» y sumar `envLlamar` a los botones de hoy.)
- EN: **Who calls whom:** whoever ordered the Mandao and the other person in their link call **the driver**. In the Deliveries panel, the business has **Call the driver** while the delivery is in progress, also with the number hidden. A business's driver can use **Call the business**, which dials the business's public phone.
**L17 (ES y EN)**
- Dice: **Del lado de un negocio, quién puede llamar:** solo su **dueño** o una persona de su equipo que tiene en su panel **«Hoy y pedidos»** o **«Entrega»**. (y fila de la línea 46; EN líneas 144 y 173)
- Pasa: El único botón del negocio está en el panel de Envíos, que exige «Entrega» (o ser el dueño o tener todo): apps/web/app/panel/acciones-envios.ts:16-21 (accesoPanel(id, "dlv")) y app/panel/[id]/[[...r]]/page.tsx:68 y 94. La ruta /api/llamada y la base aceptan también «Hoy y pedidos», pero ninguna pantalla se lo ofrece a esa persona.
- ES: **Del lado de un negocio, quién puede llamar:** su **dueño** o una persona de su equipo que tiene **«Entrega»** en su panel. Quien en el equipo solo lleva otras partes (Hoy y pedidos, Mensajes, Página, Pagos…) no llama a nadie por el negocio. (Fila: «Llamas por un negocio sin tener «Entrega» en tu panel | No ves el botón. Pídele al dueño que te dé esa parte en Panel › Tu página › Equipo.»)
- EN: **On a business's side, who can call:** its **owner** or a team member who has **«Delivery»** in their panel. A team member who only handles other parts (Today and orders, Messages, Page, Payments…) does not call anyone for the business. (Row: "You call for a business without «Delivery» in your panel | You do not see the button. Ask the owner to give you that part in Panel › Your page › Team.")
## docs/ayuda/mensajes.md
**L15 (ES y EN)**
- Dice: algunos negocios Pro encienden las respuestas automáticas de El Compa. Cuando el negocio está **cerrado**, El Compa te contesta (también la línea 89: «contestando por el negocio mientras está cerrado»; EN líneas 102 y 175)
- Pasa: El negocio elige entre tres opciones: «Fuera de tu horario», «Si no contestas en N min» (10 de fábrica) y «Siempre, al instante». Las dos últimas contestan también con el negocio abierto (apps/web/lib/compa/conversacion.ts, MODOS_AUTO, cuandoContesta y debeContestarAuto; app/panel/CompaPanel.tsx:105; lib/compa/respuesta-auto.ts:36-39).
- ES: **El Compa · IA:** algunos negocios Pro encienden las respuestas automáticas de El Compa. Según lo que elija el negocio, te contesta cuando está cerrado, cuando nadie te contestó en unos minutos o siempre, al instante. FAQ: El asistente de IA de To'Latino, que contesta por el negocio según cómo lo haya encendido. No es el dueño y nunca confirma ni promete nada.
- EN: **El Compa · AI:** some Pro businesses turn on El Compa's automatic replies. Depending on what the business chooses, it answers you when the business is closed, when nobody has replied within a few minutes, or always, right away. FAQ: To'Latino's AI assistant, answering for the business the way the business set it up. It is not the owner and it never confirms or promises anything.
**L91 (ES y EN)**
- Dice: **¿Puedo escribirle a otro vecino?** Llega con Comunidad (solo a quien te sigue). (EN línea 177: «It comes with Community»)
- Pasa: Los mensajes entre vecinos ya existen: Mi cuenta › Mensajes › «Mensajes con vecinos» lleva a /comunidad/mensajes (apps/web/app/(app)/cuenta/mensajes/Mensajes.tsx:37; la misma ayuda, líneas 37-39).
- ES: **¿Puedo escribirle a otro vecino?** Sí, en **Comunidad › Mensajes**, solo con quien te sigue.
- EN: **Can I write to another neighbor?** Yes, in **Community › Messages**, only with people who follow you.
## docs/ayuda/mi-cuenta.md
**L30 (ES y EN)**
- Dice: **Mis cotizaciones:** lo que pediste a los negocios de Auto y de Hogar (pre-estimados, cotizaciones, preguntas por piezas y urgencias) / what you asked businesses for in Auto and Home (líneas 30 y 162)
- Pasa: También salen los pedidos de Transporte, con el tipo «Traslado» (apps/web/app/(app)/cuenta/cotizaciones/Cotizaciones.tsx:23).
- ES: **Mis cotizaciones:** lo que pediste a los negocios de Auto, de Hogar y de Transporte (pre-estimados, cotizaciones, preguntas por piezas, urgencias y traslados)
- EN: **My quotes:** what you asked businesses for in Auto, Home and Transport (pre-estimates, quotes, part requests, emergencies and transport requests)
**L41 (ES y EN)**
- Dice: correo (queda «sin verificar» hasta que existan los correos) / email (it stays «not verified» until emails exist) (líneas 41-42 y 173-174)
- Pasa: El correo ya se confirma: en Perfil, «Mandar el enlace», de un solo uso y 24 horas (apps/web/app/(app)/cuenta/perfil/Perfil.tsx:63-66, lib/correo/index.ts:74-101).
- ES: correo (queda «sin verificar» hasta que abres el enlace que te mandamos con «Mandar el enlace»).
- EN: email (it stays «not verified» until you open the link we send you with «Send the link»).
**L65 (ES y EN)**
- Dice: 3 pasos con código a tu teléfono. / 3 steps with a code to your phone. (líneas 65 y 196)
- Pasa: El último paso se puede confirmar con la llave de acceso en vez del código (apps/web/app/(app)/cuenta/ajustes/borrar/Borrar.tsx:75-78, acciones-perfil.ts:61-67).
- ES: 3 pasos; el último se confirma con un código a tu teléfono o con tu llave de acceso. Queda programado a 30 días; arriba en Mi cuenta sale la fecha.
- EN: 3 steps; the last one is confirmed with a code to your phone or with your passkey. It is scheduled 30 days out; the date shows at the top of My account.
**L82 (ES y EN) · FRENA ABRIR**
- Dice: tus solicitudes de empleo se cierran y tus pedidos y reservaciones salen de tu cuenta. / your job applications are closed and your orders and bookings leave your account. (líneas 82-83 y 213-214)
- Pasa: Los pedidos y reservaciones no se borran: se guardan ligados a la cuenta borrada, sin nombre, teléfono ni dirección, y el negocio los sigue viendo como «Cuenta borrada» (packages/db/mapa-de-datos.json, operations: seudonimizar; apps/web/lib/datos/purgar.ts:14-15).
- ES: tus solicitudes de empleo se cierran. A los 30 días, tus pedidos, citas, boletos y cobros se guardan como pide la ley, sin tu nombre ni tu teléfono: el negocio los ve como «Cuenta borrada».
- EN: your job applications are closed. After 30 days, your orders, appointments, tickets and payments are kept as the law requires, without your name or phone: the business sees them as "Cuenta borrada" (Deleted account).
**L145 (EN)**
- Dice: **Your support for the neighborhood** this month
- Pasa: En inglés la pantalla dice «YOUR LOCAL SUPPORT · THIS MONTH» (apps/web/app/(app)/cuenta/Inicio.tsx:82).
- ES: **Tu apoyo al barrio** este mes
- EN: **Your local support** this month
**L147 (EN)**
- Dice: with a filter (All, In progress, Delivered, Canceled) and «See more».
- Pasa: En inglés el filtro dice «Completed» y el botón «See more orders» (apps/web/app/(app)/cuenta/pedidos/Pedidos.tsx:27 y 70).
- ES: con filtro (Todos, En curso, Entregados, Cancelados) y «Ver más pedidos».
- EN: with a filter (All, In progress, Completed, Canceled) and «See more orders».
## docs/ayuda/mis-direcciones.md
**L23 (ES y EN) · FRENA ABRIR**
- Dice: | La dirección de otra persona | Nadie más la ve ni la puede abrir. | / | Someone else’s address | Nobody else sees it or can open it. |
- Pasa: Ningún otro usuario la abre: direccionDe y misDirecciones filtran por user_id (lib/direcciones.ts:73-80). Pero «nadie más la ve» es falso: el negocio y quien lleva el pedido o el envío la reciben cuando la eliges para un pedido, una visita, un plan para tu casa, un viaje, una fiesta o una solicitud (lib/visitas.ts:210-213, lib/planes.ts:117-119, lib/viajes.ts:187-189, lib/fiestas-reservas.ts:161-163, lib/mandao-cliente.ts:110-114).
- ES: | La dirección de otra persona | Ningún otro vecino la ve ni la puede abrir. Solo le llega al negocio (y a quien lleva el pedido) cuando la eliges para algo que pides. |
- EN: | Someone else’s address | No other neighbor sees it or can open it. Only the business (and whoever brings the order) gets it when you choose it for something you ask for. |
**L26 (ES y EN) · FRENA ABRIR**
- Dice: **¿Quién ve mi dirección?** Tú, y el negocio y su repartidor solo en los pedidos con delivery que hagas. / **Who sees my address?** You, and the business and its driver only on the delivery orders you place.
- Pasa: La dirección guardada también llega al negocio fuera de los pedidos con delivery: visitas a tu casa (apps/web/lib/visitas.ts:210-216, la cita lleva calle, apartamento y código postal), viajes (lib/viajes.ts:189), servicios para fiestas (lib/fiestas-reservas.ts:163) y solicitudes de servicio (lib/solicitudes.ts).
- ES: **¿Quién ve mi dirección?** Tú, y quien atiende lo que pides a esa dirección: el negocio y quien lo lleva en un pedido con delivery o en un envío, y el negocio cuando el servicio es en tu casa o te recogen ahí (una visita o un plan para tu casa, un viaje, un servicio para tu fiesta o una solicitud de servicio). Los demás vecinos no la ven.
- EN: **Who sees my address?** You, and whoever handles what you ask for at that address: the business and whoever brings it on a delivery order or a shipment, and the business when the service is at your home or they pick you up there (a visit or a plan for your home, a ride, a service for your party or a service request). Other neighbors do not see it.
## docs/ayuda/mis-seguros.md
**L20 (ES y EN) · FRENA ABRIR**
- Dice: **¿To'Latino ve mi historial médico?** No. Tu seguro solo se usa para decirte si lo aceptan y cuánto pagas. / **Does To'Latino see my medical history?** No. Your insurance is only used to tell you whether they accept it and how much you pay.
- Pasa: El seguro no se usa solo para decirte si lo aceptan. Al pedir una cita se copia a la cita: tipo, aseguradora, plan y los últimos 4 (lib/citas-salud.ts:104-123). El consultorio lo ve en su panel junto con para quién es (app/panel/Citas.tsx:200-205). El historial médico no se guarda (lib/mis-seguros.ts:5-6).
- ES: **¿To'Latino ve mi historial médico?** No, no lo guardamos. Tu seguro se usa para decirte si lo aceptan y cuánto pagas, y cuando pides una cita le llega al consultorio: qué seguro, el plan, para quién es y, si lo pusiste, los últimos 4 del número de miembro.
- EN: **Does To'Latino see my medical history?** No, we do not keep it. Your insurance is used to tell you whether they accept it and how much you pay, and when you request an appointment the clinic gets it: which insurance, the plan, who it is for and, if you added it, the last 4 of the member number.
## docs/ayuda/notificaciones.md
**L28 (ES y EN)**
- Dice: Y hay un tope por hora de avisos de la Comunidad al teléfono (8 de fábrica, en Configuración): pasado, llegan solo a la campana.
- Pasa: El tope solo se aplica en avisarCom: comentarios, respuestas, menciones y Me gusta (lib/avisos-comunidad.ts, sinPush/com_push_hora). Seguidores, «Me sirvió», 10 votos y encuestas cerradas no se frenan (lib/vecinos.ts:117; lib/comunidad-hilo.ts:380, 423, 478). Se repite en la fila de la línea 51.
- ES: Y hay un tope por hora para los comentarios, respuestas, menciones y Me gusta al teléfono (8 de fábrica, en Configuración): pasado, esos llegan solo a la campana.
- EN: There is also an hourly limit on phone notifications for comments, replies, mentions and likes (8 by default, in Configuration): past it, those reach the bell only.
**L30 (ES y EN)**
- Dice: Nunca te avisamos de algo tuyo, de alguien con quien hay un bloqueo o un silencio (en cualquier sentido) / from someone you have a block or a mute with (either way)
- Pasa: Solo avisarCom (comentarios, respuestas, menciones y Me gusta) mira bloqueos y silencios en los dos sentidos (lib/avisos-comunidad.ts:40). «Me sirvió» (com_best) se avisa sin mirar nada (lib/comunidad-hilo.ts:417-423). El aviso de seguidor solo mira lo que hizo quien lo recibe (lib/vecinos.ts:113). La bandeja solo esconde los bloqueos (kind='block'), no los silencios (lib/avisos.ts:277-282). Un «Me sirvió» de alguien a quien silenciaste sí te llega.
- ES: Nunca te avisamos de algo tuyo ni de alguien con quien hay un bloqueo (en cualquier sentido). Los comentarios, respuestas, menciones y Me gusta tampoco te llegan si hay un silencio entre ustedes.
- EN: We never notify you about something of your own or from someone you have a block with (either way). Comments, replies, mentions and likes also do not reach you if there is a mute between you.
**L34 (ES y EN)**
- Dice: Avisos de la Comunidad al teléfono apagado: siguen llegando a la campana, nunca al teléfono. / they keep reaching the bell, never your phone
- Pasa: El interruptor solo se mira en avisar() (lib/avisos.ts:88). estadoPushSql no lo mira (lib/push/cola.ts, estadoPushSql), así que el aviso de encuesta cerrada, el de los primeros de la tabla y el resumen diario pueden salir por push (lib/comunidad-hilo.ts:478; lib/tabla.ts:124; lib/avisos.ts resumenComunidad).
- ES: Avisos de la Comunidad al teléfono apagado: los comentarios, respuestas, menciones, Me gusta, «Me sirvió», votos y seguidores llegan solo a la campana. El resumen diario, las encuestas cerradas y el aviso de la tabla del mes todavía pueden llegarte al teléfono.
- EN: Community notifications on your phone off: comments, replies, mentions, likes, «Helped me», votes and followers reach the bell only. The daily summary, closed polls and the monthly leaderboard notice can still reach your phone.
**L37 (ES y EN) · FRENA ABRIR**
- Dice: Nada de la Comunidad va con SMS. / Nothing from Community goes by SMS.
- Pasa: Una sanción (silencio, bloqueo de publicación, etc.; todo salvo la advertencia) usa mod_sancion, que lleva SMS de respaldo (lib/apelaciones.ts:34; lib/sanciones.ts:8-14).
- ES: Los avisos de actividad de la Comunidad no van con SMS. Una sanción (salvo la advertencia) y la respuesta a tu apelación sí pueden llegarte por texto, con el motivo, si no tienes avisos en el teléfono o el push no llega.
- EN: Community activity notices do not go by SMS. A sanction (other than a warning) and the answer to your appeal can reach you by text, with the reason, if you have no notifications on your phone or the push does not arrive.
**L42 (ES y EN)**
- Dice: Apagaste «Pedidos», «Citas y reservas» o «Empleos» en Mi cuenta › Avisos / You turned off "Orders," "Bookings and reservations" or "Jobs"
- Pasa: Los interruptores se llaman «Cómo va tu pedido» y «Respuesta a tus reservaciones» (grupo PEDIDOS Y RESERVAS) y «Respuesta a tus solicitudes» (EMPLEOS) (app/(app)/cuenta/avisos/Avisos.tsx, lista G).
- ES: Apagaste «Cómo va tu pedido», «Respuesta a tus reservaciones» o «Respuesta a tus solicitudes» en Mi cuenta › Avisos | Te llega a la bandeja, no al teléfono.
- EN: You turned off "Order updates," "Booking replies" or "Replies to your applications" in My account › Notifications | It reaches the inbox, not the phone.
**L43 (ES y EN)**
- Dice: Son entre las 10 PM y las 7 AM (hora de tu ciudad) | El mensaje de texto no sale; el aviso queda en la bandeja.
- Pasa: De noche sí salen lo crítico (grupo crit) y el aviso de solicitud nueva al negocio; y tampoco sale el push de lo demás (lib/avisos.ts:74, 88).
- ES: Ni el push ni el mensaje de texto salen (con las horas de silencio encendidas); el aviso queda en la bandeja. Lo crítico sí sale. Puedes quitar las horas de silencio en Mi cuenta › Avisos.
- EN: Neither the push nor the text message goes out (with quiet hours on); the notice stays in the inbox. Critical ones do go out. You can remove quiet hours in My account › Notifications.
**L98 (ES y EN)**
- Dice: «Hoy tienes mesa» (el día de tu reservación, si pediste el SMS al reservar) / (the day of your reservation, if you asked for the SMS when booking)
- Pasa: «Hoy tienes mesa» se avisa para toda mesa confirmada de hoy, desde 4 horas antes; marcar el SMS solo decide si además va por texto (lib/canales/barrido.ts:26-35; lib/avisos.ts avisarMesa, sinSms).
- ES: «Hoy tienes mesa» (el día de tu reservación; por SMS solo si lo pediste al reservar)
- EN: "You have a table today" (the day of your reservation; by SMS only if you asked for it when booking)
**L107 (ES y EN) · FRENA ABRIR**
- Dice: respondes STOP al número de To'Latino y no te llegan más SMS de avisos ni de El Compa / you get no more SMS notices or El Compa messages
- Pasa: El SMS del link de un Mandao y el de «nadie lo tomó» van directo a enviarSms (lib/mandao-avisos.ts:79-80, 101), y enviarSms no mira compa_canal_en_baja (lib/sms/index.ts:28-45). Le llegan a quien respondió STOP, aunque el mismo texto dice «STOP para salir». Al código para entrar tampoco lo frena la app (lib/sms/codigo.ts:21). Lo mismo dice la línea 105 («si ... pediste STOP, no se insiste»). La app debería respetar el STOP en el Mandao.
- ES: STOP: respondes STOP al número de To'Latino y no te llegan más SMS de avisos ni de El Compa (la campana sigue). To'Latino no frena tu código para entrar ni el link de un Mandao que alguien te manda. Te llega UNA confirmación. Para volver, responde START.
- EN: STOP: you reply STOP to To'Latino's number and you get no more SMS notices or El Compa messages (the bell keeps working). To'Latino does not hold back your sign-in code or the link of a Mandao someone sends you. You get ONE confirmation. To come back, reply START.
**L147 (EN)**
- Dice: **One summary a day instead of each notice**
- Pasa: En inglés el interruptor dice «One daily digest instead of each alert» (app/(app)/cuenta/avisos/Avisos.tsx, fila dig).
- ES: **Un resumen al día en vez de cada aviso** (sin cambio)
- EN: **One daily digest instead of each alert**
## docs/ayuda/panel-equipo-acceso-por-parte.md
**L6 (ES y EN) · FRENA ABRIR**
- Dice: A cada persona de tu equipo le das **partes** del panel / You give each team member **parts** of the dashboard
- Pasa: Hoy no hay forma de dar partes: ni el panel ni el Super Admin escriben panel_access, salvo '{all}' para el dueño y vacío al quitar a alguien (apps/web/app/panel/acciones-equipo.ts:138; lib/equipo-invitacion.ts:69; app/admin/acciones-colas.ts:537). La línea 17 lo reconoce solo para el panel.
- ES: El panel se divide en **partes**: Tu página, Hoy y pedidos, Mensajes, Lo que vendes, Entrega, Eventos, Cobros y plan. El dueño tiene todas; todavía no hay una pantalla para dárselas a otra persona del equipo.
- EN: The dashboard is split into **parts**: Your page, Today and orders, Messages, What you sell, Delivery, Events, Payouts and plan. The owner has them all; there is no screen yet to give them to another team member.
**L34 (ES y EN)**
- Dice: Esas cifras son de Tu página. Dale esa parte si quieres que las vea. / Those numbers belong to Your page. Give them that part if you want them to see them.
- Pasa: El dueño no tiene ninguna pantalla para dar partes (no hay escritura de panel_access en apps/web/app/panel; la línea 17 del mismo artículo lo dice).
- ES: Esas cifras son de Tu página, y todavía no hay una pantalla en el panel para darle esa parte a otra persona.
- EN: Those numbers belong to Your page, and there is no screen in the dashboard yet to give that part to someone else.
## docs/ayuda/panel-equipo-invitacion.md
**L6 (ES y EN)**
- Dice: Le llega un SMS con un enlace. / They get an SMS with a link.
- Pasa: No llega si la invitación se manda de 10 PM a 7 AM: queda en 'silencio' y no se reintenta (apps/web/lib/avisos.ts:80-82 y 153; equipo_invitado es del grupo 'tx', packages/db/migrations/0142_canales.sql:373). Tampoco llega a un número que dijo STOP (avisos.ts:84, 154).
- ES: Le llega un SMS con un enlace (de día, y si su número no pidió dejar de recibir SMS).
- EN: They get an SMS with a link (during the day, and if their number did not ask to stop getting SMS).
**L28 (ES y EN)**
- Dice: El teléfono pidió no recibir SMS | La invitación se guarda, pero el SMS no sale: avísale tú a la persona. / The phone asked not to get SMS | The invite is saved, but the SMS does not go out: tell the person yourself.
- Pasa: Tampoco sale si se manda de noche (10 PM a 7 AM, hora de la ciudad): el SMS queda en «silencio» y no se reintenta. apps/web/lib/avisos.ts:74-82 (con cuenta) y 147-156 (sin cuenta); equipo_invitado es del grupo tx, no crit. La pantalla además dice que el número pidió no recibir mensajes (app/panel/Equipo.tsx:65). Igual afecta la línea 6 («Le llega un SMS»).
- ES: El teléfono pidió no recibir SMS, o la mandas de noche (10 PM a 7 AM) | La invitación se guarda, pero el SMS no sale: si fue de noche, toca «Reenviar SMS» de día; si la persona pidió no recibir SMS, avísale tú.
- EN: The phone asked not to get SMS, or you send it at night (10 PM to 7 AM) | The invite is saved, but the SMS does not go out: if it was at night, tap «Resend SMS» during the day; if the person asked not to get SMS, tell them yourself.
## docs/ayuda/panel-exportar-los-datos.md
**L7 (ES y EN)**
- Dice: tu página (nombre, dirección, contacto, horarios y lo que ofreces) / your page (name, address, contact, hours and what you offer)
- Pasa: La consulta «negocio» del archivo no trae horarios y no se consulta business_hours ni special_hours (apps/web/lib/datos/exportar.ts:138-139 y 137-154).
- ES: Te armamos **un archivo con lo que tu panel ya muestra** de tu negocio: tu página (nombre, dirección, contacto y la información de tu negocio; los horarios no vienen), tu
- EN: We put together **a file with what your dashboard already shows** about your business: your page (name, address, contact and your business information; opening hours are not included), your
**L38 (ES y EN)**
- Dice: ¿Sirve para llevarme mi catálogo? Sí: el catálogo va completo en .csv. / Yes: the catalog comes complete as .csv.
- Pasa: El archivo de catálogo es solo la tabla items (apps/web/lib/datos/exportar.ts:143). No van las variantes (item_variants), los datos de propiedades (property_listings), los de carros (vehicle_listings) ni los eventos (events).
- ES: - **¿Sirve para llevarme mi catálogo?** En parte: va en .csv la lista de lo que ofreces (nombre, descripción, precio, fotos y sus ajustes). No van las variantes, las secciones, los datos de cada propiedad o carro ni la ficha de tus eventos.
- EN: - **Can I use it to take my catalog with me?** Partly: the list of what you offer comes as .csv (name, description, price, photos and its settings). Variants, sections, the details of each property or car, and your event pages are not included.
**L44 (EN)**
- Dice: your operations (orders, appointments, bookings…), your payouts, your clients and your reviews.
- Pasa: El archivo trae los cobros a clientes (tabla payments: forma, monto, comisión, devuelto), no las transferencias ni liquidaciones al negocio (apps/web/lib/datos/exportar.ts:148-149). El ES dice «tus cobros».
- ES: (sin cambio: «tus cobros»)
- EN: your operations (orders, appointments, bookings…), the payments from your customers, your clients and your reviews.
## docs/ayuda/panel-terminos-y-privacidad.md
**L21 (ES y EN)**
- Dice: Lo que aceptaste está en Mi cuenta › Ajustes › Privacidad › Términos que aceptaste («Términos de uso · por {tu negocio}»).
- Pasa: «por {negocio}» solo sale en lo aceptado al publicar (apps/web/app/(app)/publica/acciones.ts:274). Lo aceptado en la hoja de Hoy se anota sin negocio (app/(app)/acciones-legal.ts:17, sin businessId) y sale sin «por …» (lib/datos/terminos.ts:34).
- ES: 4. Lo que aceptaste está en Mi cuenta › Ajustes › Privacidad › **Términos que aceptaste**. Lo que aceptaste al publicar sale como «Términos de uso · por {tu negocio}». Lo que aceptas en la hoja de Hoy sale a tu nombre, sin el negocio.
- EN: 4. What you accepted is in My account › Settings › Privacy › **Terms you accepted**. What you accepted when publishing shows as «Terms of use · for {your business}». What you accept in the Today sheet is recorded under your name, without the business.
## docs/ayuda/privacidad.md
**L16 (ES y EN)**
- Dice: Avisos: apaga cada tipo en Mi cuenta › Avisos. / Notifications: turn off each type in My account › Notifications.
- Pasa: Hay avisos que no se apagan: lo crítico de Eventos (boleto, cancelación, cambio de fecha u hora) y los de tus casos de Soporte (apps/web/app/(app)/cuenta/avisos/Avisos.tsx:5-7, 87 y 97).
- ES: - **Avisos**: elige cuáles quieres en Mi cuenta › Avisos. Algunos siempre te llegan: el código para entrar, tu boleto, una cancelación o un cambio de fecha u hora de tu evento, y lo de tus casos de Soporte.
- EN: - **Notifications**: choose the ones you want in My account › Notifications. Some always reach you: your sign-in code, your ticket, a cancellation or a date or time change of your event, and updates on your Support cases.
**L21 (ES y EN)**
- Dice: La app sigue funcionando; te lo vuelve a preguntar solo cuando lo uses. / it asks you again only when you use it.
- Pasa: Si el permiso ya se negó, no se vuelve a preguntar: al usarlo sale una hoja que manda a los Ajustes del teléfono o a la configuración del sitio en el navegador (apps/web/app/_cascara/HojaPermiso.tsx:41-52).
- ES: | Dices que no a la cámara, la ubicación o los avisos | La app sigue funcionando. En las apps no te lo vuelve a preguntar: si usas algo que lo necesita, te dice cómo encenderlo en los Ajustes del teléfono. En la web, lo cambias en la configuración del sitio en tu navegador. |
- EN: | You say no to the camera, location or notifications | The app keeps working. In the apps it does not ask again: if you use something that needs it, it tells you how to turn it on in your phone Settings. On the web, you change it in this site's settings in your browser. |
**L22 (ES y EN) · FRENA ABRIR**
- Dice: Tu ubicación se comparte solo durante una entrega activa y se deja de compartir al marcar «Entregado». / Your location is shared only during an active delivery...
- Pasa: El repartidor independiente manda su punto también mientras está conectado y sin pedido; se guarda el último y se borra al desconectarse (apps/web/lib/repartidor-ofertas.ts miPunto ~297-304; app/repartidor/Repartidor.tsx:173 y 210; apps/mobile/tiendas/declaraciones.json:36 y el inventario «La ubicación del repartidor en viaje y conectado»).
- ES: | Eres repartidor | Tu ubicación se comparte durante una entrega activa y se deja de compartir al marcar «Entregado». Si repartes como independiente, mientras estás conectado esperando viajes guardamos además solo tu último punto, para mandarte ofertas cercanas; se borra al desconectarte. |
- EN: | You are a driver | Your location is shared during an active delivery and stops being shared when you mark «Delivered». If you deliver as an independent, while you are online waiting for trips we also keep only your last point, to send you nearby offers; it is deleted when you go offline. |
## docs/ayuda/privacidad-de-tus-datos-en-visitas.md
**L40 (ES y EN) · FRENA ABRIR**
- Dice: El negocio ya lo tiene por la visita; así nadie lo copia en otro lado. / The business already has it through the visit
- Pasa: El panel de una visita o prueba de manejo muestra solo el nombre de pila, sin teléfono ni botón de llamar (apps/web/lib/visitas-inm.ts:260 SEL y la consulta FILA; app/panel/Visitas.tsx visDetalleBloques ~89-140).
- ES: - **¿Por qué no me dejan escribir mi teléfono en la nota?** Por seguridad. En una visita o una prueba de manejo el negocio ve tu nombre de pila, no tu teléfono: todo pasa en la app y los avisos te llegan a ti.
- EN: - **Why can't I write my phone number in the note?** For safety. For a visit or a test drive the business sees your first name, not your phone: everything happens in the app and the notifications reach you.
## docs/ayuda/recuperar-negocio.md
**L32 (ES y EN)**
- Dice: | Muchos intentos | 3 códigos por hora y 5 al día por teléfono; 5 reclamos al mes por persona. Después: «Escríbenos desde Ayuda» | / | Many attempts | ... After that: "Write to us from Help" |
- Pasa: Al pasar el tope de códigos la pantalla dice «Demasiados intentos. Prueba más tarde o usa un documento.»; el aviso de escribir solo sale en el tope de reclamos: «Ya mandaste varios reclamos este mes. Escríbenos en Mi cuenta › Ayuda y soporte.» (apps/web/app/(app)/recuperar/acciones.ts, ERR.demasiados y `veces >= 5`).
- ES: | Muchos intentos | 3 códigos por hora y 5 al día por teléfono: «Demasiados intentos. Prueba más tarde o usa un documento.» 5 reclamos en 30 días por persona: «Ya mandaste varios reclamos este mes. Escríbenos en Mi cuenta › Ayuda y soporte.» |
- EN: | Many attempts | 3 codes per hour and 5 per day per phone: "Too many tries. Try later or use a document." 5 claims in 30 days per person: "You sent several claims this month. Write to us in My account › Help and support." |
**L36 (ES y EN) · FRENA ABRIR**
- Dice: Todo queda en la auditoría (quién pidió, quién decidió, el cambio de
dueño). Nada se borra. / Everything is recorded in the audit log (who asked, who decided, the change of owner). Nothing is deleted.
- Pasa: La foto del documento se borra del almacén privado 90 días después de decidido el reclamo (ajustable entre 30 y 365); queda constancia de que hubo un documento (apps/web/lib/datos/retener.ts retenerDocReclamo; packages/db/migrations/0134_mis_datos.sql:256).
- ES: Todo queda en la auditoría (quién pidió, quién decidió, el cambio de dueño). La foto del documento se borra unos 90 días después de decidido el reclamo (el equipo puede ajustar ese plazo); queda anotado que hubo un documento.
- EN: Everything is recorded in the audit log (who asked, who decided, the change of owner). The photo of the document is deleted about 90 days after the claim is decided (the team can adjust that period); the record that there was a document stays.
## docs/ayuda/sms-de-promocion.md
**L11 (ES y EN)**
- Dice: Siempre te llegan por SMS los mensajes que necesitas: tu código para entrar, y lo de tu pedido, cita, boleto, reserva, envío o Mandao, y lo crítico / These always reach you by text
- Pasa: Lo de pedido, cita, etc. es SMS de respaldo («sin_push»): no sale si el push llegó, ni si apagaste ese tipo, ni de noche, ni tras STOP; varias plantillas no llevan SMS (por ejemplo bol_comprado) (lib/avisos.ts:74-91; lib/push/cola.ts resolver).
- ES: Lo que necesitas no cambia: tu código para entrar llega por SMS. Lo de tu pedido, cita, boleto, reserva, envío o Mandao te llega por push si tienes avisos encendidos y, si no, por SMS cuando ese aviso lo lleva (en una reservación de mesa, solo si pediste el SMS). No sale de 10 PM a 7 AM con las horas de silencio, ni si apagaste ese tipo o respondiste STOP. Lo crítico (una cancelación o un cambio de fecha u hora de tu evento) sale por SMS también de noche y con avisos encendidos, salvo STOP.
- EN: What you need does not change: your sign-in code arrives by text. Anything about your order, appointment, ticket, booking, delivery or Mandao reaches you by push if notifications are on and otherwise by text when that notice carries one (for a table reservation, only if you asked for the text). It does not go out from 10 PM to 7 AM with quiet hours, nor if you turned that type off or replied STOP. What is critical (a cancellation or a date or time change of your event) goes by text even at night and with notifications on, unless you replied STOP.

# En el parche de notas internas

## docs/ayuda/mi-cuenta.md
**L43 (ES y EN)**
- Dice: **Avisos:** qué te llega (pedidos, reservas, empleos, negocios que guardas, correo) y horas de silencio. Se guarda hoy y se aplica cuando salgan los avisos. / It is saved today and applies when notifications go out. (líneas 43-44 y 175-176)
- Pasa: Los avisos ya salen (al teléfono, SMS, campana y correo) y los interruptores rigen; en la pantalla se encienden los de este teléfono y hay además Comunidad, Eventos, carro, Soporte, El Compa y tus alertas (apps/web/app/(app)/cuenta/avisos/Avisos.tsx:49-116).
- ES: **Avisos:** encender los avisos en este teléfono, elegir qué te llega (pedidos y reservas, tu carro, Comunidad, Eventos, empleos, negocios que guardas, correo, Novedades de To'Latino, El Compa por WhatsApp y SMS), tus alertas y las horas de silencio (de 10 PM a 7 AM). Lo crítico te llega siempre.
- EN: **Notifications:** turn on notifications on this phone, choose what reaches you (orders and bookings, your car, Community, Events, jobs, businesses you save, email, To'Latino updates, El Compa on WhatsApp and SMS), your alerts and quiet hours (10 PM to 7 AM). Critical ones always reach you.
**L100 (ES y EN) · FRENA ABRIR**
- Dice: **Pagos y movimientos**: la pantalla Pagos de Mi cuenta todavía no existe; el recibo de cada orden de boletos está en la orden (Recibo) y en Mi cuenta › Boletos (LAUNCH-CHECKLIST). / A Payments screen in My account does not exist yet; each ticket order has its receipt. (también líneas 104-105 y 232-233)
- Pasa: La pantalla existe: Ajustes › Pagos, con tarjetas y movimientos, boletos incluidos (apps/web/app/(app)/cuenta/pagos/page.tsx, ajustes/Ajustes.tsx:38, lib/movimientos.ts:21). La línea 86 del mismo artículo ya lo dice.
- ES: **Pagos y movimientos** (Mi cuenta › Ajustes › Pagos): ahí salen también los cobros y devoluciones de tus boletos, con el enlace a la orden. El recibo está en la orden (Recibo).
- EN: **Payments and activity** (My account › Settings › Payments): your ticket charges and refunds show there too, with a link to the order. The receipt is in the order (Receipt).
**L180 (EN)**
- Dice: your open sessions, with «Close» for the other ones
- Pasa: En inglés el botón dice «Sign out»; en español «Cerrar» (apps/web/app/(app)/cuenta/ajustes/privacidad/Privacidad.tsx:73).
- ES: tus sesiones abiertas, con «Cerrar» para las otras
- EN: your open sessions, with «Sign out» for the other ones
## docs/ayuda/notificaciones.md
**L114 (ES y EN)**
- Dice: To'Latino lo reintenta solo (hasta 3 veces). / To'Latino retries by itself (up to 3 times).
- Pasa: sms_reintentos = 3 es el total de intentos, contando el primero: son hasta 2 reintentos (lib/sms/index.ts: max_attempts y fallar, n >= max; 0142_canales.sql:387 «intentos antes de darlo por fallido»).
- ES: To'Latino lo reintenta solo (hasta 3 intentos en total).
- EN: To'Latino retries by itself (up to 3 attempts in total).
## docs/ayuda/repartidor-cuenta.md
**L18 (ES y EN) · FRENA ABRIR**
- Dice: Hoy los papeles se ven aquí pero se cambian o se suben escribiendo a soporte. / Today papers are viewed here but changed or uploaded by writing to support.
- Pasa: Perfil › Documentos abre las pantallas del alta, donde se sube y se reemplaza cada papel (Repartidor.tsx:476; alta-bloques.ts:157; POST /api/repartidor/documento). El servidor solo lo rechaza con el interruptor de la ciudad apagado (repartidor-papeles.ts:96).
- ES: Los papeles se suben y se cambian aquí mismo: toca el documento y súbelo. Si el alta de independientes está apagada en tu ciudad, no se aceptan.
- EN: Papers are uploaded and changed right here: tap the document and upload it. If independent sign-up is off in your city, they are not accepted.
**L38 (ES y EN) · FRENA ABRIR**
- Dice: en Cuenta ves el promedio de tus Mandaos y las últimas 10 (número, estrellas y día). / Account shows the average of your Mandaos and the latest 10 (number, stars and day).
- Pasa: Solo se ve el promedio (desde 5 calificaciones), cuántas son y cuántas de cada estrella; nunca un número de Mandao ni una fecha (cuenta-bloques.ts:152-159; repartidor-tramo.ts:207-218).
- ES: - **Tu calificación:** en Perfil ves el promedio de tus Mandaos (desde 5 calificaciones) y cuántas tienes de cada estrella. Nunca ves de qué Mandao ni de qué día es cada una, el comentario que escribió quien calificó ni quién fue.
- EN: - **Your rating:** Profile shows the average of your Mandaos (from 5 ratings) and how many you have of each star. You never see which Mandao or day each one is from, the comment the rater wrote or who they were.
