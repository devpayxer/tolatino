# To'Latino v2 — Checklist de lanzamiento (lo diferido)

Todo lo que se decide «después / al lanzar / cuando esté listo» se anota aquí
en el momento. Se marca solo cuando está hecho de verdad.

- [ ] **→ 9b** · (Comida, parte 3, 31 dic) Impuesto sobre toda la propuesta de catering, chef, barra y camión (comida, montaje y servicio juntos), y propina obligatoria para grupos en la mesa: pregunta para el contador. No se enciende ninguno hasta que conteste.
- [ ] **→ 9b** · (Comida, parte 3, 31 dic) Conectar las pantallas cuando el fundador apruebe el diseño (lista en `docs/diseno/plan/comida-parte-3.md`). Con ellas van estos enlaces, que hoy abren el sitio del evento en el local o la ficha del negocio: `/evento-comida/EP-…`, `det=cat:` en el panel, el recibo `MQ-…` de una mesa (`refDe` en `lib/cobros.ts` lo manda a `/pedido/`), los avisos de la mesa, y los textos «Evento privado» de Mi cuenta, Ayuda, Transacciones y El Compa. Sin eso no se enciende.
- [ ] **→ 9b** · (Comida, parte 3, 31 dic) Encender las 12 plantillas «se cotiza» junto con las pantallas, no antes: cena romántica para dos, cumpleaños con chef en casa, evento completo con servicio de mesa, mesa de dulces, pastel de boda, pastel en forma de figura, barra de aguas frescas, barra de café y chocolate caliente, barra de cócteles sin alcohol, barra de jugos naturales, hielo y neveras, montaje de barra con mesa y cristalería. Algunas no tienen clase de impuesto. Las 3 con alcohol siguen apagadas.
- [ ] **→ 9b** · (Comida, parte 3, 31 dic) Pausar catering, chef, barra o camión de un solo negocio desde el Super Admin (la mesa y cada plan de chef ya se pausan): hoy se cancela evento por evento, se suspende el negocio o se apaga la ciudad. Va con la pantalla 28 del plan.
- [ ] **→ 9b** · (Comida, parte 3, 31 dic) Por decidir: un evento cuyo resto nunca se pudo intentar cobrar (el negocio perdió su cuenta de cobro) se cancela solo a su hora y devuelve todo. Recomendación: avisar antes al negocio y al equipo; y una alerta si ese cierre no entra o si se repite en un plan de chef.
- [ ] **→ 9b** · (Comida, parte 3, 31 dic) Sumar catering y mesa a la lista de cobros por módulo (`lib/cobros-modulos.ts`) para poder pararlos por separado desde Sistema.
- [ ] **→ 9b** · (Comida, parte 3, 31 dic) Ayuda ES/EN de catering, chef, barra, camión para un evento y QR de la mesa: se escribe con las pantallas, que es cuando se sabe qué botón toca cada quien (regla 9).
- [ ] **→ 9q** · (Fogón, con Stripe de verdad, 27 dic) Dos casos de los pagos por día que el simulador no enseña enteros: la cuenta de Stripe de un negocio se cierra con un pago ya en camino, y Stripe rechaza más tarde una devolución que ya se le había descontado al negocio. Ver qué hace cada uno y que el equipo pueda terminarlo.
- [ ] **→ 9b** · (mejora, C-b, 23 dic) Super Admin › Planes › Impuestos lista las tasas que faltan, pero no cuántos artículos espera cada una. Añadir la cuenta para saber cuál urge.
- [ ] **→ 9b** · (herramienta, 23 dic) `sinRetornoTrasEscribir` mira los bucles en toda transacción, pero fuera de los bucles no ve las de `txAuditada` ni las que llevan escrito el tipo de lo que devuelven: unas 50 funciones con «return no(…)» después de una escritura. Casi todas salen de un «no tocó ninguna fila». Mirarlas una por una y ampliar el guardián con su lista. Aparte, `otraTalla` (Tiendas) está en `BUCLE_PENDIENTE`.
- [ ] **→ 9b** · (condición para encender Doctores, 24 dic) Super Admin › Transacciones dice «nada se cobra en la app» aunque Salud tenga depósito: que diga lo que pasa de verdad.
- [ ] **→ 9b** · (condición de producción, 24 dic) Hace falta un segundo Admin en el equipo: el caso de una foto con apelación no lo cierra quien la quitó.
- [ ] **→ 9b** · (condición de abrir, 24 dic) Pausar un módulo en una ciudad, o suspender o borrar la cuenta del dueño, con citas vivas: decidir qué pasa con cada una, como al cerrar un día (FM).
- [ ] **→ 9b** · (condición de abrir, 24 dic) La dirección de una cita a domicilio se borra con la cuenta, no por días: fijar el plazo.
- [ ] **→ 9t** · (despliegue, 24 dic) Al desplegar la 0774 en producción, se detiene la app anterior antes de aplicar y se arranca la nueva después (sin las dos a la vez).
- [ ] **→ 9b** · (condición de abrir, 24 dic) Seguridad · S-112 en citas: va en la subida 7.
- [ ] **→ 9b** · (condición para encender Fiestas, 24 dic) Con un depósito en disputa, el aviso de cancelar no promete devolución.
- [ ] **→ 9b** · (condición para abrir Comida, 25 dic) Encender `panel.en_vivo` en producción desde Super Admin › Sistema › Interruptores: nace apagado (0568). Apagado, un pedido nuevo no aparece ni suena en el panel del restaurante hasta recargar. Comprobarlo con un pedido de verdad.
- [ ] **→ 9b** · (mejora, 24 dic) El depósito en revisión ya está en la cuenta del negocio; si vuelve, sale de ahí, y un saldo negativo avisa al equipo de dinero: valorar retenerlo mientras se revisa.
- [ ] **→ 9b** · (mejora, 24 dic) En Colas, ocultar o pausar un negocio no pide confirmar cuántas reservas vivas hay (sí las anota y avisa).
- [ ] **→ 9b** · (mejora, 24 dic) En pedidos, el cuadro de cancelar con una disputa abierta dice «Le devolvemos todo» y luego no deja: que lo diga antes.
- [ ] **→ 9b** · (24 dic) Mensajes por WhatsApp y SMS: plan no empezado.
- [ ] **→ 9r** · Seguridad · S-125 (antes de producción).
- [ ] **→ 9r** · Seguridad · S-141 (antes de producción).
- [ ] **→ 9b** · (pulido, 25 dic) La primera visita en un iPad acostado pinta un instante la versión de teléfono antes de pasar a la de computadora (`lib/ancho.ts` estima por el agente).
- [ ] **→ 9b** · (25 dic) Lo escrito en un formulario del panel se pierde si la página se recarga por otra causa: decidir si se guarda en el navegador, porque puede llevar códigos de entrada y fotos.
- [ ] **→ 9b** · (25 dic) Impuesto del estimado cuando la casa está en otro estado que el negocio: lo confirma el contador; hoy todo es PA.
- [ ] **→ 9b** · (25 dic) Planes de Hogar: si el banco abre una disputa en los milisegundos entre que el equipo decide «no se dio» y sale la devolución, la devolución no se manda (bien) y el mes vuelve a la cola, pero el aviso al cliente y al negocio dice igual que el dinero «vuelve a la tarjeta» (`trasDecidir`, `lib/plan-cola.ts`). No mueve dinero de más. Leído en el código, no reproducido.
- [ ] **→ 9b** · (CI, va solo; detrás de las inestables `640300cfc` y de `36d45890a`, 25 dic) `panel-guarda.cjs todos` cada noche: los siete negocios enteros, unas dos horas.
- [ ] **→ 9b** · (herramienta, va solo, 25 dic) `textos.cjs`: que aprenda a leer las 49 suites «al revés» con otro formato; una quedó con un texto viejo y solo la vio la completa.
- [ ] **→ 9b** · (herramienta, va solo, 25 dic) `subir.mjs --dirigida --ensayo` lanza de verdad: debe negarse o ensayar, nunca lanzar.
- [ ] **→ 9b** · (herramienta, 25 dic) `scripts/tiendas/ci.mjs:77`: el paso que pide las llaves falla a la primera si el servidor contesta 503 mientras cambia de versión (corrida 51837131928, Android · checkin). Que espere y reintente solo ante un 503, con tope; cualquier otra respuesta sigue siendo fallo.
- [x] **→ 9b** · (pruebas, con las inestables, 25 dic) Piden cita con la primera hora libre de hoy, y si cambia el minuto justo en el límite caen: `sal4j`, `sal4j2`, `doc-no-llego`, `doc-que-traer`, `doc-visitas` y `pro4l`; revisar `doc-sesiones` y `doc-sin-precio`. Arreglo como en `sal4j3`: otro día. Y `auto-fam-estetica`, inestable en 51846334352: la hoja de reservar no enseñó «DÍA» en 60 s. Hecho en la 12: las seis piden otro día (`pruebas/lib/otro-dia.cjs`); `doc-sesiones` y `doc-sin-precio`, revisadas, no envían una hora de hoy; las `auto-fam-*`, en `pruebas/lib/auto-familia.cjs`.
- [ ] **→ 9b** · (pruebas, 25 dic) Las que esperan «red quieta» (`networkidle`) en el panel se quedan paradas en algunos equipos, aunque en el CI van verdes: `app8a`, `c2a-panel`, `cit-auto-dom` y `noche-no-llegaron` (esta, ya arreglada en `7ce10a3f8`). Causa probable: el canal en vivo del panel deja la red siempre abierta. Arreglo: esperar un texto o un botón. 126 archivos lo mencionan; la lista de las que se paran no está completa.
- [x] **→ 9b** · (pruebas, 26 dic) `urgencia-otra` falló una vez y pasó al repetirla (completa 51865477430). Que la comprobación diga cuál de los textos encontró en la página, y averiguar la causa antes de abrir. **Hecho el 2 ene:** era el azar. Buscaba los 4 últimos números del teléfono en todo el código de la página y 240 de los 10.000 posibles salen ahí dentro de otros códigos; volvió a fallar en 53261884689. Ahora busca el número entero o sus 4 últimos sueltos.
- [x] **→ 9b** · (26 dic) Prueba inestable `recorte-de-reservas`: 1 de 94 falló una vez en la corrida 51941671577 y pasó a la segunda; en base nueva y en el orden del CI, siempre verde. La cola del CI no enseñó cuál fue. Causa sin probar. **Cerrada (27 dic):** la prueba buscaba montos en toda la página y chocaba con cifras al azar (número de pedido, hora en ms, teléfono de prueba); medido en 135 páginas. Lo quita `pruebas/lib/sin-azar.cjs` en sus cuatro hermanas, y lo que falla se repite al final para que la cola del CI lo enseñe.
- [ ] **→ 9b** · (27 dic) Prueba inestable `avisos2j` en iPhone SE (WebKit, corrida 52028636488): tras guardar una plantilla, «Probar en mi teléfono» no confirmó una vez y pasó a la segunda. Con la recarga retrasada a propósito, en Chromium pasa. Causa sin probar.
- [x] **→ 9b** · (27 dic) Roja conocida de la nocturna a 1024: `prd3-puestos-ui`. En computadora, con más ciudades que ancho (ocho a 1024), la barra de arriba del Super Admin se come el buscador y se sale de lado. Arreglado en la 13: las ciudades se deslizan dentro de su tira; prueba `admin-barra-ciudades`, en verde.
- [ ] **→ 9b** · (27 dic) Super Admin › negocio › Dinero: la comisión de 90 días (`lib/admin-dinero.ts:24`) incluye el cargo de servicio y descuenta toda la devolución, también la que pagó To'Latino; puede no cuadrar con la suma de las filas de abajo. Visto por Hogar 2, anterior a la 13.
- [x] **→ 9b** · (27 dic) Panel, detalle de un pedido: el recuadro «Cobro en efectivo por decidir» llega ~400 ms después que el pedido y baja los botones unos 300 px; un toque a «Entregado» puede caer en el de al lado. No mueve dinero (decidir un cobro pide confirmar y el servidor no entrega con el cobro abierto). Arreglo: que el recuadro venga con el pedido o guarde su sitio (`CobroTardePanel.tsx`). Anterior a la 13. Hecho con la 14 del Fogón: llega con el pedido, y `cobro-tardio-panel-ui` comprueba que los botones no se mueven.
- [ ] **→ 9b** · (27 dic) Ver en un iPhone y un iPad de verdad que `/repartidor` en el navegador toma sola la entrega (el servidor la da sola a lo que se maneja con el dedo): el WebKit del CI no lo dice y la prueba se lo pone.
- [ ] **→ 9b** · (26 dic) Eventos, «TE LLEGA» (`lib/boletos.ts`) no resta las disputas perdidas; el pago sí las descuenta. La pantalla puede decir de más.
- [ ] **→ 9b** · (25 dic) `pedirAyudaCita`: al repetir la transacción por un cruce, `alEquipo` no se recalcula desde cero. Sin caso real conocido.
- [ ] **→ 9b** · (25 dic) Colas › Ayuda · `decidirSop`, al cerrar el caso: si se agotan los reintentos por un cruce en la base, el equipo ve un error genérico. No se duplica dinero y el caso queda abierto; falta un mensaje que diga que lo del dinero ya quedó y que se vuelva a resolver.
- [ ] **→ 9b** · **BLOQUEA ABRIR** · (25 dic) Cambio de categoría de un salón que renta sillas: reproducir y cerrar con Belleza.
- [ ] **→ 9r** · (antes de producción) KR: el texto de privacidad que dice que se guarda la huella del teléfono, y el plazo que confirme el abogado; hoy no vence sola.
- [ ] **→ 9r** · (antes de producción) KR: la llave de las huellas se deriva de `DATOS_SECRET`; decidir qué pasa con ellas antes de la primera rotación.
- [ ] **→ 9r** · (pendiente del fundador) KR: una cuenta baneada que nunca pide el borrado conserva su teléfono sin fecha.
- [ ] **→ 9b** · **BLOQUEA ABRIR** · Dinero, pieza junta de `cobros.ts`: alerta de devolución fallida, `devolverAlCancelar`, cuentas de cobro y el enganche de Fiestas.
- [ ] **→ 9b** · **BLOQUEA ABRIR** · Comida: C-3, C-5 y C-5b.
- [ ] **→ 9b** · Seguridad · S-113-b, S-131, y lo que queda de S-112 y S-118 (documento privado).
- [ ] **→ 9b** · Citas: una visita con una disputa del banco que termina pasados 60 días de su fecha la cierra el equipo a mano; decidir si se cierra sola.
- [ ] **→ 9b** · Colas › Derechos (`decidirReincide`): si alguien del equipo acepta otro aviso mientras se decide «Se queda», ese aviso no reabre el caso hasta que llegue el siguiente. Menor: al cerrar sí se vuelve a contar.
- [ ] **→ 9b** · **BLOQUEA ABRIR** · El equipo puede cancelar el plan mensual de una persona que ya no puede entrar en su cuenta: botón en su ficha del Super Admin, con motivo y auditoría, y aviso a la persona y al negocio. Hoy solo lo cancela la persona.
- [ ] **→ 9b** · Mercados y Tiendas, antes de cerrarlas: mensajes con dos personas a la vez y con algo ya devuelto (MER-61, `lib/cobros.ts`; MER-62, `lib/admin-colas.ts`); dos avisos para el mismo vencido en citas y en Comida (`voyADecirlo`); en «Nadie abrió», el panel enseña «total − viaje» aunque un cobro quede en revisión, y si el proceso se corta entre guardar y avisar la alerta queda sin aviso.
- [ ] **→ 9b** · Mercados: «nadie lo recoge» (MER-4); el peso de lo que se vende por unidad; las plantillas de Ayuda que dicen «cita» en un pedido; el texto de la propina del Dasher; no volver a pedir el OK si el peso es el mismo; la línea de privacidad; un mercado sin punto en el mapa le pide al cliente que revise su dirección.
- [ ] **→ 9b** · Tiendas y rentas: cancelar un layaway con el cobro más viejo en disputa; lo cobrado espera a una cuota retenida; botón directo a Ayuda en uno pagado entero; tope por persona y plazo en apartados y rentas; Ayuda completa de una renta (S-86b); plantilla `renta_tarde_pide`; etiqueta «días tarde» en Transacciones.
- [ ] **→ 9b** · Comida: el plazo de un pedido enviado no se alarga si cambia el horario; no hay aviso al abrir con lo que espera; el 360 del negocio no enseña el envío ni el pedido grande; la nota del cliente en la exportación, `mercado.ts`, `mayoreo.ts` y `citas-panel.ts`; prueba de pantalla del campo de envío y de «Hasta 99»; K2b y K3; foto de la entrega; `operaciones.partes_vivas`.
- [ ] **→ 9b** · La regla de las 48 h del teléfono (Productos, relevo del 25 dic).
- [ ] **→ 9r** · Seguridad · S-147 (antes de producción).
- [ ] **→ 9r** · Seguridad · S-135 (antes de producción).
- [ ] **→ 9r** · Seguridad · S-136 (antes de producción).
- [ ] **→ 9r** · Seguridad · S-137 (antes de producción).
- [ ] **→ 9r** · Aviso al dueño cuando se publica un evento desde un aparato que está fuera de la puerta (decisión de la coordinación, 25 dic).
- [ ] **→ 9r** · **Antes de abrir** · Editar textos y fotos de un evento de varios días (o una serie) ya empezado: hoy no se guarda desde ningún aparato («Ese día ya pasó»). Sin tocar los días pasados. Lo asigna la coordinación.
- [ ] **→ 9r** · Textos de los avisos `puerta_tel_pide` y `puerta_tel_permitido`: dicen «abrir la puerta» también a quien solo atiende Hoy en un local de noche. Van en una migración (ES/EN).
- [ ] **→ 9b** · (25 dic) Cobros del panel (`app/panel/Cobros.tsx`): un cobro devuelto entero que cubrió To'Latino (`keep_transfer`) no enseña su comisión en la fila, y la semana sí la resta. Solo lectura.
- [ ] **→ 9b** · (25 dic) Doctores (apagada): los íconos de «Dental», «Veterinario» y «Mujer» son provisionales (cruz, pez y florero); el paquete no tiene un diente ni una mascota. Elegir los definitivos antes de encender la categoría.
- [ ] **→ 9b** · (25 dic) Transacciones, devoluciones pendientes (`lib/admin-tx.ts`, `porDevolverTx`): enseña la comisión entera después de una devolución parcial. Solo lectura.
- [ ] **→ 9b** · (25 dic) Un cobro que Stripe da por hecho y que no llegó a tener fila en `payments` deja trabada la clave de ese intento: hay que poder repetirlo.
- [ ] **→ 9b** · (condición para encender Noche) Noche: la ficha esconde una mesa con depósito donde el depósito está cerrado, aunque el motor la deja reservar sin él.
- [ ] **→ 9b** · (25 dic) La retención que espera la verificación del banco no se suelta al momento si la forma de cobro se cierra a la mitad: la suelta el barrido.
- [ ] **→ 9b** · (condición para encender Fiestas) Fiestas: si el depósito se abre con la reserva ya en pantalla, hay que recargarla para elegir tarjeta.
- [ ] **→ 9b** · (25 dic) El estado de la dirección en los datos para buscadores (`n/[id]/page.tsx`) sale siempre como Pensilvania.
- [ ] **→ 9b** · (25 dic) Hay dos mecanismos de aviso neutro (S-36 y S-97): juntarlos en uno.
- [ ] **→ 9b** · (condición para encender Doctores) Doctores: si se cancela (o no se llega a) la primera sesión de un paquete, la que sigue pasa a ser la primera y dice el precio, pero su total guardado se queda en $0. Nada se cobra en la app; solo afecta a los totales del panel.
- [ ] **→ 9b** · (condición para encender Doctores) Doctores: la pantalla cuenta la sesión de un paquete desde hoy y el servidor desde la hora elegida: a punto de cumplirse los 180 días, la pantalla puede decir «sesión 3» y guardarse un paquete nuevo. El precio de arriba sí es el correcto.
- [ ] **→ 9b** · (condición para encender Doctores) Doctores: una sesión 2 o posterior cancelada enseña en el panel el precio del paquete, aunque su total es $0.
- [ ] **→ 9b** · (25 dic) Las licencias que abren un viaje se miran sin el alcance de la regla (de la persona o del negocio).
- [ ] **→ 9b** · (condición para encender Doctores) Por decidir (fundador): «Suspender por licencia o seguridad» de Doctores no congela los pagos del consultorio.
- [ ] **→ 9b** · (diseño, 24 dic) Entrar, en computadora: el botón de abajo ocupa todo el ancho de la ventana (1328 px) y la columna es angosta.
- [ ] **→ 9b** · (pruebas, 24 dic) 48 pruebas tocan dos botones seguidos: repasar que ninguna caiga en el rebote de 600 ms del panel, como le pasó a `fe-respuestas`.

## Infraestructura
- [x] **→ 9o** · **Seguridad · S-06** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). — **✓ (14 dic):** cerrado (reglas de las ramas activas y revisada la lista de quien escribe); el detalle, en el documento privado del fundador.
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

## Cuenta (bloque 3b, 5 nov 2026)
- [ ] **→ 9q** · **Proveedor de SMS (decisión E/E2):** cuenta en Telnyx (o Twilio), registro 10DLC, clave en los secretos
      del entorno, y `lib/cuenta.ts` → envío real (hoy lanza `sin_proveedor` fuera del modo pruebas).
      WhatsApp como canal del código después de SMS.
- [ ] **→ 9p** · **Passkeys (Face ID / huella):** necesitan HTTPS y un dominio (WebAuthn no funciona sobre una IP con
      http). Construidas y probadas en 8d (11 nov); se usan cuando `pruebas.tolatino.com` esté detrás de Cloudflare (ver «Fase 8 · 8d»).

## Super Admin (bloque 3c, 5 nov 2026)
- [ ] **→ 9t** · **Código de arranque del primer Admin:** su huella vive en `lib/admin.ts` y solo sirve mientras no exista _E4 (10 dic): mecanismo listo: en producción solo vale ADMIN_ARRANQUE_HUELLA sellada (la del repo nunca), con tope de intentos (5 por persona, 20 por IP en 10 min) y auditoría sin el código; `scripts/produccion/arranque-admin.mjs sellar produccion` genera el código y lo enseña una vez. Falta el paso del día de apertura (paquete §11)._
      ningún Admin. En producción se genera uno nuevo (otra huella) y se usa el día de la apertura. — _9 dic (triaje BLOQUEA): no es código; es un paso del día de apertura: generar la huella nueva de producción y usarla ese día. Sigue abierta hasta la apertura._
- [ ] **→ 9q** · **Publica tu negocio — lo que falta (bloque 1g-2):** (1) **ubicar la dirección en el mapa** (geocodificar con un
  servicio propio sobre OpenStreetMap: Photon o Nominatim autoalojado); el que publica no tiene punto hasta que lo pone
  en «Dirección y mapa», y mientras no sale como pin. Qué pasa sin punto (24 dic): **Auto** no atiende a domicilio (se le pide en «Lo que sigue» y en su
  panel, y su página lo dice); **Hogar** cuenta como dentro en reservas y planes, y queda fuera de urgencias y cotizaciones (se le pide el punto; una sola
  regla para Hogar es HGR-45); (2) **la prueba Pro de 30 días** queda en category_attrs.onb.trial: la
  baja a Free al terminar llega con Suscripciones (Dinero); (3) **códigos de promotor** (HZL30 = 60 días, del diseño)
  como tabla del Super Admin; (4) «Tómale foto a tu lista: El Compa la lee» (el prototipo lo simulaba e inventaba
  precios) con El Compa; (5) «Es mío · recuperarlo» abre «Recuperar negocio» (pantalla propia); (6) H1 «Ir a mi panel» y
  las tareas de «Lo que sigue» abren el panel (bloque 1h); hoy «Ver mi página»; (7) lo que vende queda en
  category_attrs.items hasta la tabla de ítems del panel; (8) precios típicos de la lista sugerida = los del diseño
  («precios típicos de ejemplo, Hazleton 2026»): revisarlos con negocios reales; (9) la cola del Super Admin para ver los
  negocios nuevos (bloque 1i); (10) prueba de punta a punta de este flujo en CI (hoy corre a mano con Playwright); (11) «Publicar otro» (un segundo
  negocio con la misma cuenta): hoy el borrador es uno por persona; llega con el panel (varios negocios por cuenta). — _9a (11 nov): hecho: (2) prueba Pro → Free y primer cobro (lib/suscripcion.ts procesar/pasarAFree, 2m), (5) Recuperar negocio (app/(app)/recuperar), (6) «Ir a mi panel» (publica/Publica.tsx), (7) ítems del panel (Menú 2a y los módulos de la Fase 4), (9) la cola de negocios nuevos (1i). Falta: (1) ubicar la dirección en el mapa al publicar (lib/direcciones.ts existe; publica/acciones.ts no pone geo), (3) la tabla de códigos de promotor (hoy PROMO = { HZL30 } en publica/acciones.ts; → 9h con Promotores), (4) «Tómale foto a tu lista» con El Compa, (8) revisar los precios típicos con negocios reales (→ 9h, reclutamiento), (10) esta prueba en el CI (→ 9b), (11) «Publicar otro»._ — _9h (14 nov): (3) **hecho**: los códigos viven en `promo_codes` (0138; HZL30 y el de cada promotor, con sus días), Publica los lee de ahí (el código propio no vale: guardián `promotorAntiabuso`) y se administran en Super Admin › Crecimiento › Promotores (cre9h: un negocio publicado con el código de un promotor queda con 60 días y «traído»). (8) sigue: los precios típicos se revisan con los negocios reales del acceso anticipado (→ 9t, línea «Fase 9 · 9h»)._ — _9m (14 nov): (1) hecho: la dirección con sugerencias propias y su punto al publicar (`puntoFinal` o la primera sugerencia del estado); lo demás sigue en 9n._ — _(9n-7, 15 nov): (11) hecho: «Publicar otro negocio» en A1 (del diseño): el publicado se guarda en `onboarding_drafts_done` (0154, solo inserción; mapa de datos) y el borrador empieza en blanco; tope 5 negocios activos por cuenta; Analítica cuenta los dos; publica.cjs lo prueba. (10) ya corre en el CI (`publica.cjs`). Sigue abierto: (4) «Tómale foto a tu lista» con El Compa y (8) los precios típicos con negocios reales (→ 9t)._ — _(9n-12, 15 nov): solo queda (4) «Tómale foto a tu lista»: leer la foto de verdad pide El Compa real con visión; con el simulador del sandbox se inventarían precios (lo que hacía el prototipo; regla «nada falso»). Pasa a **9q** (Anthropic real en pruebas): la foto va al modelo con la lista sugerida (claves) y vuelve con precios y «REVISA»; el dueño confirma._

## Panel del negocio · base (bloque 1h, 5 nov 2026)
- [ ] **→ 9n** · **Pestaña Staff de la ficha** y «Ver equipo» de «Quién está detrás» (sin botón por ahora): con las pestañas Pro.
  «Sus platos» de cada persona: con el Menú (Fase 2). — _9a (11 nov): la pestaña Staff de la ficha y «Ver equipo» no están (solo «Sus platos» en app/panel/Menu.tsx)._ — _(9n-2, 14 nov): no hay pieza de diseño para la pestaña (solo StaffPicker de reservas); no se inventó. Pedir el diseño._

## Super Admin · Negocios y Colas (bloque 1i, 5 nov 2026) — **✓ (comprobado 15 nov):** ya resuelto en 9c: `scripts/portar-sistema.mjs` (`accesibilizar`, tabla A11Y) da a cada `<div>`/`<span>` con clic del sistema rol, foco y teclado con `__ds_scope.__btn` (packages/ui/src/ds/scope.js); Button e IconButton con su parche; lo vigilan los guardianes `botonAccesible` y `clicConTeclado` y axe en el CI.
- [ ] **→ 9q** · **«Teléfono verificado» del negocio** = el teléfono del negocio es el del dueño que entró con código. Verificar
  un teléfono distinto (llamada o SMS) llega con el proveedor de SMS.

## Licencia (bloque 1k, 5 nov 2026)
- [ ] **→ 9n** · **«Quién tiene licencia aquí»** (licencia de cada persona del equipo): sin gestión diseñada en el panel ni el admin. — _(9n-2, 14 nov): sin diseño para el panel ni el admin; no se inventó UI (regla 7). Pedir el diseño al fundador._

## Recuperar negocio y semillas (bloque 1j, 5 nov 2026)
- [ ] **→ 9q** · **Proveedor de SMS en producción** para el código del reclamo (R1). En el sandbox el código sale en pantalla;
  sin proveedor, producción responde «Los mensajes de texto todavía no están disponibles. Usa un documento».
- [x] **→ después de abrir (DA-01)** · **Botones de Soporte** del diseño (chat / llamar) ocultos hasta que exista Soporte. — 7b (10 nov): «chat» = Soporte (`/soporte`, casos con una
  persona) ya existe y los avisos del panel traen «Escribir a Soporte»; **llamar** sigue sin construirse (no hay línea telefónica, R1). — _9a (11 nov): «chat» = Soporte (7b); «llamar» no se construye: no hay servicio de voz (R1). En `docs/DESPUES-DE-ABRIR.md`._

## Usuarios 360° (bloque 1l, 5 nov 2026)

## Catálogo (bloque 1m, 6 nov 2026)
- [ ] **→ 9n** · **Free en Servicios y Tienda:** la página de un negocio Free muestra TODOS sus servicios o productos; solo el Menú corta en el límite
  de ítems (free_items). Cortar también Servicios y Tienda (y que el panel lo diga igual) — cambia lo que hoy ven los vecinos: con el OK del fundador.
- [ ] **→ 9n** · **Categoría apagada en la ciudad · sin diseño:** su página responde 404; falta el estado «todavía no está en tu ciudad» (diseño).

## Analítica propia (bloque 1n, 6 nov 2026)
- [ ] **→ 9s** · **Grabación de sesiones (rrweb, con consentimiento)** y Web Vitals propios (HERRAMIENTAS §2 y §4): bloque aparte. — _9b-3 (13 nov): no es de la escala; va con la Analítica completa (9g)._ — _9g (14 nov): no se construyó; rrweb → 9s y Web Vitals → 9j, con su porqué en «Fase 9 · 9g»._

## Menú (bloque 2a, 6 nov 2026)


## Pedir comida (bloque 2b, 6 nov 2026)

## Reservaciones de mesa (bloque 2e, 6 nov 2026)

## Entrega y delivery (bloque 2f, 6 nov 2026)
- [ ] **→ 9dd** · **App externa conectada de verdad: DoorDash Drive por API** (respaldo del repartidor del negocio, BN 11 dic): cotizar, aceptar, seguir por webhooks, cobrar al cliente y recobrar de DoorDash. Bloque 9dd (`docs/diseno/plan/doordash-drive.md`). Uber Direct sigue en DA-02.
- [x] **→ después de abrir (DA-02)** · **App externa conectada de verdad** (DoorDash Drive / Uber Direct por API): hoy el negocio pide el repartidor en la
  app externa y pega el enlace. Conectarla sería un servicio externo nuevo: decisión del fundador. — _9a (11 nov): conectar DoorDash Drive / Uber Direct es un servicio externo nuevo (regla 3): decisión del fundador. En `docs/DESPUES-DE-ABRIR.md`._

## Reseñas (bloque 2g-1, 6 nov 2026) — **✓ 19 nov:** el despliegue del sandbox las carga solo (`infra/pruebas/deploy.sh` 3e, unidad `tolatino-direcciones`); estado-sandbox 44603798811: `/api/direcciones?q=40 N Church St Hazleton` y `435 Hamilton St Allentown` responden con calidad «numero» (el número exacto del tramo del Censo).

## Novedades (bloque 2g-2, 6 nov 2026)

## Jobs (bloque 2g-3, 6 nov 2026)

## Mi cuenta (bloque 2h, 6 nov 2026)

## Ayuda con el pedido y Soporte (bloque 2i, 6 nov 2026)

## Notificaciones (bloque 2j, 6 nov 2026)
- [ ] **→ 9q** · **SMS de verdad:** con la clave de Telnyx (`TELNYX_API_KEY`, `TELNYX_FROM`) en los secretos del entorno de producción
      y el registro 10DLC, los avisos salen solos (`lib/avisos.ts`). Hoy en el sandbox quedan «en modo pruebas». El
      reintento con espera ya existe (`lib/avisos.ts`, guardián `smsConReintento`): la línea sigue abierta solo por la clave real y el 10DLC.

## Pagos con tarjeta (bloque 2d, 6 nov 2026)
- [ ] **→ 9q** · **Cuenta de Stripe (modo prueba y luego real) + Connect Express.** Claves en los secretos del entorno, por el formulario _E1 (10 dic): la lista de eventos de esta línea está vieja: el código maneja 14 (8 de plataforma + 6 de Connect). Verificación lista en `bash scripts/contrato-stripe/correr.sh --modo-prueba` (se niega con llave sk_live)._
      seguro: `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY` y `STRIPE_WEBHOOK_SECRET` (endpoint `/api/stripe/webhook`, eventos
      `account.updated`, `payment_intent.succeeded`, `payment_intent.canceled`, `charge.refunded`, `charge.dispute.created`).
      Sin clave: el sandbox usa el simulador; producción deja la tarjeta apagada (candado + guardián `simuladorAislado`).

## Repartidor (bloque 2l, 6 nov 2026)
- [ ] **→ 9r** · **App de tienda (Capacitor)** «To'Latino Repartidor» apuntando a `/repartidor` (decisión B) con su ícono; ubicación
      en vivo con permiso del sistema (mapa en vivo para el cliente y el negocio, plan §1.4) y push. _Ubicación en vivo y mapa del cliente y del negocio: hechos en 8e (11 nov; ver «Fase 8 · 8e»); la cáscara existe desde 8a y el push desde 8c. Faltan la firma y las tiendas (8h)._ — _9a (11 nov): cáscara (8a), ubicación en vivo y mapa del cliente y del negocio (8e), push (8c) hechos. Faltan la firma y las tiendas._
- [ ] **→ 9w-7** · **Llamada y mensaje enmascarados** (hoy el botón llama al número real del cliente, solo mientras la entrega está activa). — _4 dic (9w-6): el servidor de la llamada con número oculto está hecho para los tramos de Envíos y Mandao (ver «Llamar con número oculto», abajo en 9w); falta el botón en la app del repartidor (9w-7). Los pedidos de comida y del mercado no usan tramos: ver la línea «→ 9w-12 · Llamar en los pedidos de comida»._ — _Vuelve a pendiente por la decisión AZ (3 dic): llamar con número oculto (Telnyx Voice) entra antes de abrir, solo con el tramo activo, entre el repartidor y quien recibe o entrega; lo construye 9w-6 (plan `docs/diseno/plan/repartidor-envios-mandao.md` §5.1, Paquete AZ #1). El mensaje dentro de la app ya está hecho (9n, abajo) y se queda._ — **✓ 9n (14 nov), la parte del mensaje:** decisión del plan (§6 #20, R1: sin servicio de voz): «Llamar» es al negocio y al cliente se le escribe dentro de la app (frases fijas o un texto corto sin teléfonos ni enlaces; delivery_messages solo inserción; aviso ord_rep_msg). El repartidor nunca recibe el teléfono del cliente (guardián sinTelefonoAlRepartidor). Prueba neg9n paso 3.
- [ ] **→ 9w-1** · **Repartidores de To'Latino** (registro, verificación, payout por Stripe Connect). — _9a (11 nov): «más adelante», por ciudad (§3.9), pasó a `docs/DESPUES-DE-ABRIR.md` como DA-03. **Vuelve por la decisión AZ (3 dic): entra antes de abrir**; sale de DESPUES y su plan es `docs/diseno/plan/repartidor-envios-mandao.md`. Las piezas, cada una con su línea y su destino, están en «Repartidor independiente, Envíos y Mandao (decisión AZ, 3 dic)» al final de esta lista; esta línea se cierra cuando se cierren todas._

## Plan Pro (bloque 2m, 6 nov 2026) — **✓ 9c (14 nov):** los 190 clics mudos del sistema pasan por el motor de `scripts/portar-sistema.mjs` (tabla A11Y; `__ds_scope.__btn`); el guardián `sistemaClicMudo` quedó en cero (antes tope 190) y `panelClicMudo` también (antes 18); prueba a11y9c.
- [ ] **→ 9s** · **Recibo por correo** de cada cobro de Pro e **impuesto** si aplica (consultar con el contador antes de la fase 9).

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

- [ ] **→ 9s** · **Impuesto de Auto y Hogar (validar con contador):** el diseño dice «6 % de PA solo en piezas o materiales». En PA la
      mano de obra de reparación de vehículos suele ser gravable y en mejoras a inmuebles el contratista paga el impuesto
      de los materiales. Antes de producción: confirmar la regla y dejarla en datos por ciudad y categoría (bloque 4d).
- [ ] **→ 9s** · **Ley HIC de PA (contratistas del hogar):** el fundador decidió no mostrarla; el servidor topará el depósito de
      trabajos de Hogar de más de $1,000 a un tercio (bloque 4b/4d). Confirmar con abogado antes de abrir.


## Fase 4 · 4d (estimado y dinero de Auto y Hogar)
- [ ] **→ Paquete 9-4** · Plantillas del estimado para producción: hoy son las líneas de ejemplo del prototipo (solo en pruebas). El fundador
      aprueba la lista por categoría (o se arranca sin plantillas).
- [ ] **→ 9s** · Validar con el contador: impuesto de PA solo sobre piezas/materiales en reparaciones de carro y de casa (tax_rules).

## Fase 4 · 4f (planes)
- [ ] **→ 9b** · **Planes semanales, quincenales, varios días por semana, por temporada y por nevada:** vuelven de «después de abrir» (DA-04) por la decisión DR; los hace el mandato H-5 de `hogar-completa.md`.

## Fase 4 · 4f-2 (renta de herramienta)

## Fase 4 · 4f-3 (apartar productos)
- [ ] **→ 9q** · «Avisos por SMS» del apartado: salen cuando estén las llaves de Telnyx (lista del fundador); hoy quedan en la
      bandeja de avisos y el SMS en modo pruebas.

## Fase 4 · 4g-2 (ayuda con la visita)

## Fase 4 · 4g-3



- [ ] **→ 9s** · **Pro · cobrar en la app (4l):** hoy nada de Profesionales se cobra en la app (Preguntas #1 del plan Salud/Pro: honorarios de abogados, IOLTA, CROA). Verificar con abogado antes de encender cobros para los no legales.
- [ ] **→ 9s** · **Salud · HIPAA (4j):** consulta legal sobre si To’Latino es «business associate» de los consultorios antes de producción (Preguntas #2).

## Fase 4 · 4m (Doctores y Profesionales: reseñas y ayuda)
- [ ] **→ 9s** · La lista de términos de PRIVADO (`lib/resenas-filtro.ts`) es corta (diagnósticos y medicinas comunes): ampliarla con
      un listado revisado por alguien de salud antes de abrir, y medir falsos positivos en reseñas reales.
- [ ] **→ 9o** · Fotos privadas de ayuda: confirmar en el servidor real que Garage borra el objeto (el sandbox lo prueba contra el Garage local). — _9o (14 nov): el ensayo lo mide en la máquina de la base (sube 1 MB a medios/privado/, lo borra por la API S3 y comprueba que ya no está; GARAGE_BORRA en las cifras). No corrió aquí: va con el ensayo (línea «Fase 9 · 9o»)._

## Fase 4 · 4p (pedido del mercado)
- [ ] **→ 9s** · **Layaway (4r) — leyes por estado sin verificar:** PA/NJ/NY tienen reglas de layaway (aviso por escrito, devolución,
  cargos máximos). Hoy la red es el acuerdo por escrito aceptado (texto, hora, IP, versión, inmutable). Revisar con abogado antes
  de la fase 9 y ajustar `lay_cancel_pct` máximo por estado. También: Super Admin › Transacciones con el detalle del plan
  (pagado / falta / atrasado) y la cola de cancelaciones disputadas van en 4s.

- [ ] **→ 9s** · **Noche · licencia de licor (PLCB):** hoy es un sello que no bloquea nada y la lista legal no está revisada. Antes de abrir,
  revisar con abogado si hace falta algo más (hookah, after-hours después de las 2 AM, promotores). (4na, 7 nov)
- [ ] **→ 9s** · **Niños · ChildLine y obligaciones de reporte:** verificar el número de ChildLine de PA (1-800-932-0313) y revisar con abogado qué
      debe hacer To'Latino si recibe un reporte de maltrato; textos y registros de licencias DHS, escuelas, CDL y PennDOT sin verificar. (plan 4e, 7 nov)
- [x] **→ después de abrir (DA-05)** · **4ee:** el plan de pagos de una escuela no manda recordatorios de cuota (se pagan en la escuela); decidir si se avisa a la persona unos días antes de cada cuota. — _9a (11 nov): recordatorio de cuota del plan de pagos de una escuela (las cuotas se pagan en la escuela). En `docs/DESPUES-DE-ABRIR.md`._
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
- [ ] **→ 9s** · **4ic · Licencias de Venta de Autos:** verificar emisores y URL de registro de `pa_dealer` y `pa_vendedor_autos` (PALS, State Board of
  Vehicle Manufacturers, Dealers and Salespersons), `pa_venta_plazos` (licencia de venta a plazos del Department of Banking and Securities: si
  vive en NMLS) y `nmls_dealer`; textos «puede / no puede».
- [ ] **→ 9s** · **4id · Pie de vivienda justa y nota de animales de servicio en la ficha:** confirmar con abogado el texto ES/EN y si va el logo de Equal
  Housing Opportunity (HUD) junto al texto.
- [ ] **→ 9q** · **4ie · SMS de visitas** (`vis_ok`, `vis_alt`, `vis_recordatorio`, `biz_vis`…): en el sandbox quedan «en modo pruebas»; salen con el proveedor
  de SMS de producción. Revisar el texto ES/EN en el teléfono bloqueado (sobre todo los neutros `insc_fen_*`).
- [ ] **→ 9s** · **4ie · Prueba de manejo en casa:** no se comprueba que la dirección esté dentro del área del dealer; seguro y responsabilidad de la prueba
  (quién maneja, seguro del dealer) a revisar con abogado antes de abrir.
- [x] **→ después de abrir (DA-06)** · **4ie · Horas de prueba por carro:** el motor las admite; falta la pantalla si el fundador las pide. — _9a (11 nov): la pantalla de horas de prueba por carro (el motor ya las admite). En `docs/DESPUES-DE-ABRIR.md`._
- [ ] **→ 9v** · **4ie · Plantones:** revisar el umbral (3 en 30 días) con datos reales; hoy solo mira al negocio, no al cliente.
- [x] **→ después de abrir (DA-07)** · **4if · «Posible estafa»:** la pausa es automática y no cancela visitas ya confirmadas de otras personas; revisar con el fundador. Texto de
  la advertencia al negocio y escalera de sanciones (hoy solo «advertencia»; suspender va por Negocios 360°) a definir con datos reales. — _9a (11 nov): la pausa automática por «Posible estafa» queda como está (REVISION 9a); el texto de la advertencia y la escalera de sanciones se definen con datos reales. En `docs/DESPUES-DE-ABRIR.md`._

- [ ] **→ 9s** · **4ig · Colas › Vivienda justa:** protocolo escrito con abogado (cuándo un texto frenado es error de buena fe y cuándo advertencia; qué se
      revisa en una declaración de vivienda para mayores bajo HOPA) y la escalera después de la advertencia (hoy suspender va por Negocios 360°). (4ig, 7 nov)

- [ ] **→ 9s** · **5a · Comunidad, abogado (§3):** Sección 230 y Términos de la Comunidad versionados con las reglas del barrio; protocolo de material de
      abuso infantil (NCMEC, preservación); acoso (18 Pa.C.S. § 2709); difamación en recomendaciones; avisos de operativos de inmigración. (5a, 7 nov)
- [ ] **→ Paquete 9-4** · **5a · Foto de portada del muro de registro:** el prototipo usa una foto de Pexels; va sin foto hasta que el fundador elija una propia. (5a, 7 nov)
- [ ] **→ 9t** · **5b · Velocidad del hilo con 1 M publicaciones y 5 M comentarios** (hilo de 500 comentarios en 20 raíces ≤ 60 ms; votar ≤ 30 ms): no se
      corrió; en el sandbox las raíces salen de `com_comments_hilo_idx` sin ordenar aparte (`EXPLAIN` en `com5b`). (5b, 7 nov) — _9b-3 (13 nov): el hilo de 500 comentarios p95 4,3 / 3,8 ms (≤ 60) pasa en las dos corridas. Votar: p50 6,7 / 5,8 ms y p95 60 / 14 ms (≤ 30; cargas 43457199398 / 43460154153): una de dos corridas con cola. El runner de GitHub comparte disco y CPU con la base; se vuelve a medir votar en la máquina de producción antes de encenderla (9t)_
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
- [ ] **→ 9s** · **5d · NCMEC (abuso infantil):** protocolo de preservación y reporte al CyberTipline (18 U.S.C. § 2258A) con abogado; hoy un Admin
      oculta y preserva a mano. (5d, 7 nov)
- [ ] **→ 9q** · **5e · Aviso «Hoy en un negocio que sigues» a muchos seguidores:** el barrido escribe a todos los seguidores de un golpe (lotes de
      1,000); con negocios de decenas de miles de seguidores hace falta repartirlo en varias pasadas y medirlo. Push real llega con la app. (5e, 7 nov) — _9b-3 (13 nov): no se midió en la carga (la carga no arma negocios con decenas de miles de seguidores); va con los avisos listos (9l)._ — _9l (14 nov): pasa a 9q: medirlo con push real (APNs/FCM) y la base de carga; 9l no cambió ese envío._
- [ ] **→ Paquete 9-4** · **5e · Foto propia de la cuenta oficial por ciudad** (`city_official_accounts.photo_media_id`): hoy sale el logo de To'Latino; falta
      dónde subirla en Contenido › Cuenta oficial si el fundador quiere una por ciudad. (5e, 7 nov)
- [ ] **→ 9s** · **5g · Abogado:** monedas sin valor en dinero y cupones (leyes de tarjetas de regalo y de bienes no reclamados; premios del mes sin
      compra = no es sorteo); Términos de la Comunidad con «Sin valor en dinero · no se compran, no se venden, no se transfieren, no vencen».
      (5g, 7 nov)
- [ ] **→ 9q** · **5h · LibreTranslate real en el sandbox:** aquí solo se probó con un traductor de mentira (los modelos de argos-net.com están
      bloqueados en la red de la sesión de trabajo). En el sandbox: que `tolatino-traductor` baje los modelos y quede arriba, Auto-moderación
      «RESPONDE», tiempos reales de `/translate` y `/detect` (presupuesto: traducir ≤ 3 s; detectar ≤ 1.5 s) y la memoria con moderacion-img
      en el cx33 (§6 #24). (5h, 7 nov) — _9a (11 nov): el traductor tiene su perfil y sus modelos en el compose (traductor-modelos) y deploy.sh lo levanta; falta comprobar en el sandbox los tiempos reales (≤ 3 s, ≤ 1,5 s) y la memoria con moderacion-img._ — _9b-3 (13 nov): con los proveedores reales del sandbox (9q)._
- [ ] **→ 9q** · **5h · Calidad del traductor:** comparar 200 textos reales ES↔EN (Comunidad y reseñas) contra una referencia antes de abrir; si no
      alcanza, el fundador decide un traductor pago (§6 #15). (5h, 7 nov) — _9b-3 (13 nov): con los proveedores reales del sandbox (9q)._
- [ ] **→ 9s** · **5h · Abogado:** LibreTranslate es **AGPL-3.0** (lo corremos sin modificar como servicio aparte; revisar §13 si algún día se
      modifica o se expone) y las licencias de cada modelo Argos (es→en, en→es) y de MiniSBD. Aviso en los Términos: «traducción
      automática; vale el original». (5h, 7 nov)
- [ ] **→ 9p** · **5h · Límite sin cuenta:** es por cookie del dispositivo (se puede borrar); el costo lo acota la caché (cada texto se traduce una
      vez por idioma). En producción, límite por IP en Cloudflare para la acción. (5h, 7 nov) — _9o (14 nov): hecho como código: `infra/produccion/cloudflare/reglas.json` (una regla por IP para las acciones del servidor —«Ver traducción», «Avísame», el código— y /api/errores, el plan gratis trae una) y `scripts/produccion/cloudflare.sh reglas`. Se aplica por la API cuando exista la zona (Paquete 8-0 → 9p)._ — _3 dic: **aplicada y viva** en la zona (por el conector de Cloudflare; `GET …/rulesets/phases/http_ratelimit/entrypoint` la devuelve). El plan gratis no deja mirar cabeceras en el límite (Cloudflare contestó «not entitled … Advanced Rate Limiting» con `next-action`): la regla es ahora «POST a una ruta que no es /api/» (eso son las acciones del servidor) o /api/errores, 40 cada 10 s por IP. Queda abierta hasta producción (9p): hoy solo cubre el sandbox._

- [x] **→ después de abrir (DA-09)** · **5i · Rango del negocio** (§6 #23): no se construye hasta que se diseñe la ficha. (5i, 8 nov) — _9a (11 nov): el rango del negocio (§6 #23 de la Fase 5) espera el diseño de la ficha. En `docs/DESPUES-DE-ABRIR.md`._

## Fase 6 · 6a (base de eventos, panel, Publica tu evento, revisión)
      _9f-1/2 (14 nov): el mecanismo está (cookie `tl_lang`, selector Español / English, `par(l)` en `app/admin/TextosComun.tsx`) y Textos y páginas ya sale completo en los dos idiomas; este módulo sigue en español → resto del Super Admin en inglés (9f-4)._ — **✓ 9f-4 (15 nov):** el Super Admin entero sale en el idioma de la persona del equipo (`useE()` / `idioma()`; adm9n3 §11). Lo que arma el servidor (mensajes de las acciones, títulos de colas) sigue en español: va con 9f-3.

## Fase 6 · 6b (el módulo Eventos del cliente)

## Fase 6 · 6c (boletos, mesas, extras y códigos)
      _9f-1/2 (14 nov): el mecanismo está (cookie `tl_lang`, selector Español / English, `par(l)` en `app/admin/TextosComun.tsx`) y Textos y páginas ya sale completo en los dos idiomas; este módulo sigue en español → resto del Super Admin en inglés (9f-4)._ — **✓ 9f-4 (15 nov):** el Super Admin entero sale en el idioma de la persona del equipo (`useE()` / `idioma()`; adm9n3 §11). Lo que arma el servidor (mensajes de las acciones, títulos de colas) sigue en español: va con 9f-3.
- [ ] **→ 9r** · **6c · QR sin señal en el teléfono del cliente:** el QR verifica sin conexión en la puerta, pero la página del boleto necesita señal
      para abrirse; la app instalable (service worker) llega con 6h. Apple / Google Wallet: Fase 8 (§6 #17). (6c, 10 nov) _6h (10 nov): hecho —
      el boleto abierto una vez con señal se guarda cifrado en el teléfono y se ve sin señal (service worker de Mis boletos); falta probarlo en un
      iPhone (Safari puede borrar lo guardado de una web que no se abre en 7 días) y que Mis boletos guarde todos los próximos sin abrirlos uno por uno._ — _9a (11 nov): hecho en 6h (service worker de Mis boletos, boleto cifrado) y Wallet en 8g. Falta probarlo en un iPhone y que Mis boletos guarde todos los próximos sin abrirlos uno por uno._ — _9m (14 nov): Mis boletos ya guarda TODOS los próximos al abrirse (9m, `boletosParaGuardar`); queda probarlo en un iPhone real (Safari y los 7 días), con las tiendas._
- [x] **→ después de abrir (DA-10)** · **6c · QR rotativo y reventa:** _6j (10 nov): las señales de reventa ya están en Confianza; queda el QR rotativo._ QR fijo, firmado y con versión (§6 #10); el rotativo anti-captura y las señales de reventa (Confianza,
      6j) quedan para después. (6c, 10 nov) — _9a (11 nov): el QR rotativo anti-captura (§3.9); las señales de reventa ya están en Confianza (6j). En `docs/DESPUES-DE-ABRIR.md`._
- [ ] **→ 9s** · **6c · Abogado:** ley de reventa de boletos de PA, impuesto de diversiones (amusement tax) por ciudad, To'Latino como comerciante del
      cobro (1099-K del organizador), política de devoluciones en los Términos. (6c, 10 nov)

## Fase 6 · 6d (después de comprar: transferir, cancelar, cortesías, lista de espera, ayuda B-)
      _9f-1/2 (14 nov): el mecanismo está (cookie `tl_lang`, selector Español / English, `par(l)` en `app/admin/TextosComun.tsx`) y Textos y páginas ya sale completo en los dos idiomas; este módulo sigue en español → resto del Super Admin en inglés (9f-4)._ — **✓ 9f-4 (15 nov):** el Super Admin entero sale en el idioma de la persona del equipo (`useE()` / `idioma()`; adm9n3 §11). Lo que arma el servidor (mensajes de las acciones, títulos de colas) sigue en español: va con 9f-3.
- [ ] **→ 9q** · **6d · SMS de verdad para «Te mandaron un boleto», «Tienes una cortesía» y «Se liberó un lugar»:** salen con la clave del proveedor
      (Telnyx, decisión E2). Hoy: con cuenta llegan en Avisos; a un número sin cuenta solo queda el SMS (`phone_messages`, en el sandbox
      en modo pruebas). Hasta conectarlo, quien recibe sin cuenta no se entera: los textos ya dicen «le avisamos a ese teléfono». (6d, 10 nov)
- [x] **→ después de abrir (DA-11)** · **6d · Compartir el enlace de una transferencia** (WhatsApp, copiar): sin diseño; el enlace solo lo recibe ese teléfono, así que
      compartirlo es seguro. Útil mientras no haya SMS. (6d, 10 nov) — _9a (11 nov): compartir el enlace de una transferencia (WhatsApp, copiar): sin diseño. En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ después de abrir (DA-12)** · **6d · Lista de espera de eventos gratis con cupo («cupo lleno»):** no se construyó (el RSVP no aparta; libera a las puertas + 30 min).
      Si se quiere, oferta de 30 min que guarda el RSVP. (6d, 10 nov) — _9a (11 nov): lista de espera de eventos gratis con cupo lleno. En `docs/DESPUES-DE-ABRIR.md`._
- [ ] **→ 9s** · **6d · Abogado:** política de cancelación del comprador (24 h, menos el cargo) y de transferencia (sin precio) en los Términos; ley de
      reventa de PA. (6d, 10 nov)


## Fase 6 · 6e (cambios del evento y dinero del organizador)
- [x] **→ después de abrir (DA-13)** · **6e · Cambiar el lugar de un evento con ventas:** no se construyó (cancelar y publicar otro, o un cambio que revisa To'Latino). Las
      transferencias de boletos pendientes no se ajustan al mover la fecha (vencen a la hora de antes). (6e, 10 nov) — _9a (11 nov): cambiar el lugar de un evento con ventas. En `docs/DESPUES-DE-ABRIR.md`._
- [ ] **→ 9q** · **6e · Costo de la tarjeta absorbido (§6 #24):** _hecho en 6j (10 nov): vista `evt_sobreventa`, alerta en Eventos y boletos y en el Inicio del Super Admin (adm6j la fuerza con un boleto fuera de la regla)._ _hecho en 6j (10 nov): en la ficha del evento, por fecha, con motivo, aviso, event_changes y auditoría; nunca bajo lo vendido ni después del inicio._ se guarda un estimado (2.9 % + 30 ¢ por orden devuelta) para Confianza; con Stripe real, _E1 (10 dic): `payments.stripe_fee_cents` guarda balance_transaction.fee (solo la comisión de Stripe), fijo por trigger; la conciliación diaria lo llena y la cancelación usa el real proporcional a lo devuelto (estimado marcado si Stripe no contesta). Probado con simulador y stripe9q; falta verlo en modo prueba real (`correr.sh --modo-prueba`)._
      leer el `balance_transaction.fee` de cada cobro. (6e, 10 nov) — _9a (11 nov): el estimado del costo de la tarjeta está (6e/6j); falta leer balance_transaction.fee de cada cobro con Stripe real._
- [ ] **→ 9b** · **Al revés que cambia un valor fijo puede no cambiar nada (CI 48621551411, 10 dic):** alrevesMandaoCliente ponía `phone_last2 = '00'` a un teléfono al azar; si ya acababa en 00 el update no cambiaba nada y salía «pasó» (1 de cada 100). Arreglado ahí (valor siempre distinto). Clase: buscar en pruebas/alreves updates a un valor fijo sobre datos al azar y, si son varios, guardián.
- [ ] **→ 9q** · **Transferencia del lunes en el pago del martes, con Stripe de verdad (BM, 10 dic):** según la especificación de Stripe lo transferido sin source_transaction llega disponible; comprobarlo con `correr.sh --modo-prueba` y `STRIPE_CUENTA_PRUEBA` (transfer → saldo available) y luego con dinero real un ciclo lunes → martes.
- [ ] **→ 9q** · **Eventos de domingo: menos margen antes de transferir (BM, 10 dic):** con la transferencia el lunes, un evento de domingo se transfiere al día siguiente (antes 2 días); sábado 2 (antes 3). Las barreras reales siguen siendo estados (disputa abierta, devolución pendiente, ajuste posterior a 14 días). Mirar con datos tras abrir si hace falta un mínimo de días.
      calendario (semanal, martes). Con dinero real, confirmar que el calendario y la transferencia del mismo martes no atrasan una semana. (6e, 10 nov)
- [ ] **→ 9s** · **6e · Abogado:** To'Latino como comerciante del cobro y la transferencia al organizador (1099-K), la política de cancelación del
      organizador y del cambio de fecha en los Términos. (6e, 10 nov)


## Fase 6 · 6f (series y eventos de varios días)
- [x] **→ después de abrir (DA-14)** · **6f · Una serie sin fin** («cada jueves, siempre»): no existe; «cuántas fechas» cuenta desde la primera y el tope es Configuración (52).
      Si se quiere, n = sin límite con el barrido creando hasta el horizonte. (6f, 10 nov) — _9a (11 nov): una serie sin fin («cada jueves, siempre»). En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ después de abrir (DA-15)** · **6f · Mesas en un evento de varios días:** no se venden (una mesa es de una noche; REVISION 6f). Si el fundador las quiere, mesa por día
      con su existencia en cada día. (6f, 10 nov) — _9a (11 nov): mesas en un evento de varios días (mesa por día). En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ después de abrir (DA-16)** · **6f · Cancelar o mover UN día de un evento de varios días:** no se puede (se cancela entero); con pases, devolver la parte de un día
      necesita una regla de devolución parcial. (6f, 10 nov) — _9a (11 nov): cancelar o mover un solo día de un evento de varios días (necesita devolución parcial). En `docs/DESPUES-DE-ABRIR.md`._


## Fase 6 · 6g (la Puerta en línea)
- [ ] **→ Paquete 9-5** · **6g · Cámara en teléfonos reales:** _hecho en 6j (10 nov): señal «Entró dos veces» por persona en Confianza › Fraude._ probada con la cámara falsa de Chromium (jsQR en el Worker). Falta el iPhone del fundador (Safari: sin
      BarcodeDetector → jsQR) y un Android (BarcodeDetector), con poca luz y la linterna. (6g, 10 nov)
- [x] **→ después de abrir (DA-17)** · **6g · Foto en una incidencia:** no se construyó (riesgo de fotos de identificaciones); si el fundador la quiere, foto privada como Ayuda con
      un filtro de documentos. (6g, 10 nov) — _9a (11 nov): foto en una incidencia de la Puerta (riesgo de fotos de identificaciones). En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ después de abrir (DA-18)** · **6g · Chat rápido entre porteros** («cerramos VIP», apps-delivery-checkin CHK-EQUIPO): no se construyó; Equipo muestra quién está en cada
      puerta y el panel puede cerrar una. (6g, 10 nov) — _9a (11 nov): chat rápido entre porteros. En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ después de abrir (DA-19)** · **6g · Noche sin evento en `/puerta`:** la lista de la noche entra a la Puerta solo con una puerta abierta de un evento del local esa noche; una
      noche sin evento se marca desde Panel › Hoy. Si se quiere, una «puerta de la noche» sin evento. (6g, 10 nov) — _9a (11 nov): una «puerta de la noche» sin evento. En `docs/DESPUES-DE-ABRIR.md`._
- [ ] **→ 9q** · **6g · SMS de verdad para «Te invitaron a la puerta»** (`puerta_invitado`): sale con la clave del proveedor (Telnyx). Hoy en modo pruebas; el
      código también se ve en el panel para dictarlo. (6g, 10 nov)


## Fase 6 · 6h (la Puerta sin conexión)
- [ ] **→ Paquete 9-5** · **6h · Teléfonos de verdad sin señal:** probado con Chromium (Playwright `setOffline`, service worker, IndexedDB, WebCrypto Ed25519). Falta el
      iPhone del fundador (Safari: Ed25519 en WebCrypto desde 17; antes, @noble/ed25519 dentro del repo) y un Android, en modo avión, con la app en la
      pantalla de inicio y abriéndola en frío sin señal. (6h, 10 nov)
- [ ] **→ 9r** · **6h · Safari borra lo guardado de una web que no se abre en 7 días** (ITP): la lista de la puerta dura una noche (no importa), pero el boleto
      del cliente guardado hace más de 7 días puede no estar sin señal. Con la app de las tiendas (Fase 8) no pasa; hasta entonces, «abre tu boleto
      antes de llegar». (6h, 10 nov)
- [ ] **→ 9r** · **6h · Velocidad con la base de carga:** paquete de 10 k boletos ≤ 1 s y ≤ 1 MB comprimido, subir 500 escaneos ≤ 2 s, validar sin conexión
      ≤ 50 ms en un Pixel emulado (`scripts/carga/eventos-1m.mjs`). Hoy medido solo con los datos del e2e (11 boletos). (6h, 10 nov) — _9b-3 (13 nov): paquete de 10 mil boletos p95 252 / 239 ms y 165 KB (≤ 1 s y 1 MB); el de 50 mil, 1,2 s y 812 KB; subir 500 escaneos 1,35 s / 2,2 s (≤ 2 s; una sola vuelta, la segunda corrida pasó del tope; cargas 43457199398 / 43460154153). Falta volver a medir la subida y validar sin conexión ≤ 50 ms en un Pixel emulado, con las tiendas de verdad (9r)_
- [x] **→ después de abrir (DA-20)** · **6h · Red entre teléfonos de la puerta sin internet** (LAN / Bluetooth) y **QR que cambia cada pocos segundos** (anti-captura): no se
      construyen (§6 #10). Sin señal, dos porteros no se ven: el duplicado se resuelve al subir. (6h, 10 nov) — _9a (11 nov): red entre teléfonos de la puerta y QR rotativo (§3.9). En `docs/DESPUES-DE-ABRIR.md`._

## Fase 6 · 6i (evento privado)
- [ ] **→ 9s** · **6i · Impuesto de la comida preparada (6 % PA, `tax_rules` NEG-FOOD):** sembrado igual en las 5 ciudades; validar con el contador si aplica
      impuesto local y si el «Todo el local» o la decoración pagan impuesto (hoy todo el subtotal lo paga). (6i, 10 nov)
- [ ] **→ 9q** · **6i · El depósito llega directo al restaurante** (cobro con destino, como toda la app): si el restaurante cancela y su saldo en Stripe no _E1 (10 dic): todas las cuentas conectadas con `debit_negative_balances` (0321 marca las existentes); vigilancia `lib/saldo-conectadas.ts` en el barrido y alerta `connected_negative`. Falta: con dinero real, que Stripe cobre el negativo del banco del negocio._
      alcanza, la devolución depende de Stripe (la plataforma la cubre y la cobra al negocio). Revisar con Stripe el saldo negativo de cuentas
      conectadas antes de abrir. (6i, 10 nov) — _9k (14 nov): el saldo negativo de una cuenta conectada (la plataforma cubre y se lo cobra al negocio) solo se revisa con Stripe de verdad (Connect, modo prueba): 9q. Mientras, una devolución que Stripe no puede hacer cae en la alerta «devolución atascada» con su camino manual._
- [ ] **→ 9q** · **6i · SMS del evento privado:** `evp_nueva` (al restaurante), `evp_propuesta`, `evp_ok` y `evp_cancelado_negocio` llevan SMS; salen de verdad
      cuando haya proveedor (Telnyx, decisión E). Hoy quedan «en modo pruebas». (6i, 10 nov)
- [ ] **→ 9s** · **6i · Términos y políticas:** la política de cancelar de un evento privado (gratis hasta 72 h; después el depósito se queda con el
      restaurante; si cancela el restaurante, devolución completa) va en los Términos versionados (`LegalPage`), con el abogado. 9e dejó el mecanismo
      (`legal_pages` con versión) y los Términos dicen que la política que cada operación muestra antes de enviarla es parte de ellos; el texto de cada
      política dentro de los Términos lo escribe el abogado. (6i, 10 nov · 9e, 14 nov)
- [ ] **→ 9n** · **6i · Un cambio de un evento confirmado nunca cobra más en la app:** _hecho en 6j (10 nov): Analítica › Eventos › EVENTO PRIVADO (`evp_analitica_dia`)._ _hecho en 6j (10 nov): las evp_* del cliente pasaron al grupo `events` (lo no crítico en Boletos y cambios / Recordatorios; propuesta, confirmación y cancelación siempre); Configuración › Eventos › Evento privado._ si el nuevo total sube, la diferencia se paga en el local; si baja, nunca
      por debajo del depósito pagado (la base lo rechaza). Cobrar un depósito adicional por un cambio: si el fundador lo quiere. (6i, 10 nov) — _9a (11 nov): decisión pendiente: cobrar un depósito adicional por un cambio que sube el total (hoy la diferencia se paga en el local y la base no deja bajar del depósito)._

## Fase 6 · 6j (Super Admin completo, Configuración, avisos, analítica, Mi cuenta) · FASE 6 CERRADA

- [x] **→ después de abrir (DA-21)** · **6j · Promotores de eventos** (§6 #18: vender cortesías o cobrar por promotor, MEM 208): no se construye; los promotores usan códigos de
      descuento del organizador. Si el fundador lo quiere: un rol «promotor» con su código y su reporte. (6j, 10 nov) — _9a (11 nov): promotores de eventos (§3.9). En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ después de abrir (DA-22)** · **6j · Wallet como forma de pago** (§6 #8): solo tarjeta; el Wallet de To'Latino y Apple/Google Pay llegan con su fase. (6j, 10 nov) — _9a (11 nov): Wallet de To'Latino como forma de pago y Apple / Google Pay (§3.9). En `docs/DESPUES-DE-ABRIR.md`._

## Fase 7 · 7a (la ayuda como base de conocimiento y el Centro de ayuda)

## Fase 7 · 7b (Soporte: casos con To'Latino)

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
- [ ] **→ 9s** · **Abogado:** aviso de IA en Términos y Privacidad; el texto (tapado y mínimo) se procesa con Anthropic en EE. UU.; quién del equipo lee las
      conversaciones y cuánto se guardan.

## Fase 7 · 7d (El Compa para vecinos)
- [x] **→ después de abrir (DA-23)** · **7d · Botón «Ayuda» en operaciones vivas:** la hoja sale donde ya había «Ayuda con …» (casi siempre en operaciones terminadas). Para una
      cita o mesa pendiente, El Compa la cancela desde Soporte › Pregúntale al Compa; el diseño pone «Ayuda» también en la cita por venir. Decidir
      si se suma ese botón en cada pantalla de operación viva. (7d, 10 nov) — _9a (11 nov): el botón «Ayuda» en cada operación viva (hoy El Compa cancela desde Soporte). En `docs/DESPUES-DE-ABRIR.md`._
- [x] **→ después de abrir (DA-24)** · **7d · Ampliar lo que El Compa puede cancelar** (§6 #6): hoy solo citas y mesas pendientes y sin cobro (`CANCELABLES`); visitas, fiestas,
      viajes o noches pendientes abren su pantalla. Decisión del fundador. (7d, 10 nov) — _9a (11 nov): ampliar lo que El Compa puede cancelar (visitas, fiestas, viajes, noches). En `docs/DESPUES-DE-ABRIR.md`._

## Fase 7 · 7e (El Compa en el panel)
- [ ] **→ 9q** · **7e · Calidad con el modelo real:** la batería (`scripts/compa/bateria/`) debe sumar preguntas del panel (dueño y miembro con partes,
      ES/EN, «llévame a…», dinero, transferir el negocio) cuando haya llave. Con el simulador la respuesta es la guía o el primer trozo de ayuda;
      con Haiku debería elegir el trozo útil. (7e, 11 nov)

## Fase 7 · 7f (respuestas automáticas de El Compa y «Sugerir respuesta»)
- [ ] **→ 9q** · **7f · Calidad con el modelo real:** la batería (`scripts/compa/bateria/`) debe sumar preguntas de clientes a un negocio cerrado (horario,
      menú, cómo pedir, descuentos, «¿hay mesa?», inyecciones en la nota del dueño y en una FAQ, inglés y spanglish) y borradores de «Sugerir
      respuesta». Con el simulador, una pregunta de precio contesta los tres primeros del menú (no el que preguntaron): con Haiku debería elegir.
      El idioma del cliente se adivina por sus palabras (y si no, el de su cuenta). (7f, 11 nov)
- [ ] **→ 9c** · **7f · En los 9 dispositivos:** `compa7f` corre en 390 y 1360 en local; falta la matriz de CI. La prueba vieja de Mensajes (`msg2p`) pasa con
      El Compa apagado y al tope; con las respuestas automáticas encendidas en Sabor Dominicano su paso «cerrado → la fija» no pasa tal cual
      (contesta El Compa, que es el cambio): en CI debe correr con El Compa apagado o apagarlas antes. (7f, 11 nov) — _9b-3 (13 nov): corre en el CI en cada corrida (la regresión entera, teléfono 390 y escritorio 1360; 43392515329) y el recorrido `disp9b` en los 9 dispositivos; correr cada prueba en los 9 se decide en 9c con la lista de las que dependen del ancho (L1474)._
- [ ] **→ 9s** · **7f · Para el abogado:** respuestas automáticas en nombre de un negocio (que es una IA, que no confirma ni promete) y responsabilidad del
      negocio por lo que escribe en «Lo que El Compa debe saber». (7f, 11 nov)

## Fase 7 · 7g (el copiloto del equipo)
- [ ] **→ 9q** · **7g · Calidad del copiloto con el modelo real (Sonnet):** la batería (`scripts/compa/bateria/`) debe sumar casos de Soporte y ayudas escaladas
      (cobro doble, devolución que no llega, cuenta, técnico; ES/EN; inyección en el mensaje de la persona y en una nota interna; notas internas que
      no deben salir; montos que pide la persona) cuando haya llave. Con el simulador el borrador es fijo («Ya estoy revisando…») y el resumen dice
      el tema; con Sonnet debería resumir de verdad y elegir la macro. Revisar también si el esfuerzo bajo alcanza para Sonnet. (7g, 11 nov)
- [ ] **→ 9s** · **7g · Para el abogado y Privacidad:** el texto de un caso de Soporte (tapado, sin teléfono ni correo) y las notas internas del equipo se
      procesan con Anthropic en EE. UU. cuando el equipo pide un borrador (la ayuda `privacidad-de-el-compa` ya lo dice). Va con la retención cero
      y el aviso de IA de 7c. (7g, 11 nov)

## Pedidos sin hora de listo o de respuesta (10 nov)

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
- [ ] **→ 9n** · **7h · Bandeja de los negocios por SMS:** las respuestas automáticas por SMS a un número del negocio funcionan, pero el dueño no tiene
      dónde leer ni contestar esos SMS en To'Latino (el de WhatsApp lo lee en su app de WhatsApp Business). Antes de encender SMS a negocios,
      una bandeja en Mensajes o dejarlo solo en WhatsApp. (7h, 11 nov) — _(9n-2, 14 nov): no entró: necesita su diseño de bandeja en Mensajes; antes de encender SMS a negocios sigue valiendo dejarlo solo en WhatsApp._
- [ ] **→ 9s** · **7h · Para el abogado:** TCPA / 10DLC (consentimiento: el canal se enciende en Mi cuenta; STOP/HELP), política de WhatsApp Business
      (ventana de 24 h, opt-in, IA que se presenta) y el aviso de que el texto pasa por Telnyx/Meta y por el proveedor de IA. (7h, 11 nov)

## Fase 7 · 7i (Super Admin completo de El Compa y Soporte; cierre de la Fase 7)
- [ ] **→ 9q** · **7i · Batería del modelo real** (§7: ≥ 150 preguntas ES/EN, ≥ 95 %) y el **presupuesto de velocidad** con la base de carga (`compa-1m`):
      sin llave de Anthropic no se corren; todo lo de 7a–7i se probó con el simulador. (7i, 11 nov)


## Fase 8 → Fase 9 (del plan de las apps, 11 nov)
- [ ] **→ 9u** · Build de producción apuntando a `tolatino.com` con su `apple-app-site-association` y `assetlinks.json`; llave de APNs y proyecto de Firebase de producción, aparte de los del sandbox.
- [ ] **→ 9u** · Cuentas de revisión en producción (decisión I, choque anotado en REVISION) y textos finales de `/privacidad` y `/terminos` revisados por el abogado.
- [ ] **→ 9u** · Enviar a revisión y lanzamiento por fases; beta real en Hazleton.
- [ ] **→ 9r** · Apple Pay / Google Pay nativos; Smart App Banner; passkeys obligatorias para el equipo. — _9j (14 nov): lo del equipo está (segundo factor
      obligatorio: llave o TOTP). Apple Pay / Google Pay nativos y el Smart App Banner necesitan las apps en las tiendas y Stripe de verdad (Paquetes 8-1/8-2 y 9-1)._
- [ ] **→ 9u** · El día del envío: revisar de nuevo las reglas de compras externas en EE. UU. y el SDK mínimo que pide cada tienda.

## Fase 8 · 8a (las cuatro cáscaras, el puente, las islas y el llavero; 11 nov)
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
- [ ] **→ 9p** · **«Abrir en la web» desde una app en pausa** cuando existan los enlaces universales: que no vuelva a abrir la misma app (excluir
      `?web=1` en el AASA o abrir con la vista del navegador). (8a, 11 nov)
- [ ] **→ 9r** · **Presupuesto de velocidad de las apps** (tocar el ícono → primer pintado ≤ 1.5 s; isla ≤ 400 ms): medir en emulador y simulador. (8a, 11 nov) — _9b-3 (13 nov): se mide en emulador y simulador con las tiendas de verdad (9r); la carga de 9b-3 mide la base._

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
- [ ] **→ 9q** · **Web Push en Chromium de verdad:** la prueba `push8c` reemplaza `PushManager.subscribe` en la página (el Chromium de Playwright no tiene
      credenciales del servicio de push de Google); el resto es real (service worker, permiso, cifrado, VAPID, descifrar, mostrar, tocar). Probar
      una vez en un Chrome y un Safari reales con el dominio. (8c, 11 nov) — _9b-3 (13 nov): con los avisos listos (9l)._ — _9l (14 nov): pasa a 9q: necesita el dominio con HTTPS y un Chrome y un Safari reales._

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
- [ ] **→ 9u** · **Vuelta atrás por «Errores en vivo»:** en producción, un pico en la web servida debe volver al despliegue anterior y, en las apps, pausar el
      lanzamiento por fases por la API de las tiendas (Fase 9). Hoy avisa a los Admins. (8f, 11 nov) — _9o (14 nov): la web ya vuelve atrás sola si aparecen grupos de errores nuevos (vuelta_errores_nuevos, Configuración › Despliegues; `infra/comun/azulverde.sh`). Pausar el lanzamiento por fases de las apps por la API de las tiendas va con las apps públicas (9u)._
- [x] **→ 9t** · **Seguridad · S-14** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). — **Hecha el 14 dic** (tanda 5), con su guardián `simbolizarAparte` y su al revés; revisada por otro modelo en una ronda.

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
- [ ] **→ 9t** · **Ritmo y carga:** guardar una posición ≤ 30 ms y 200 por segundo sostenidas (2 000 repartidores cada 10 s) en la base de carga (`scripts/carga/apps-1m.mjs`, máquina aparte); SSE de la ruta ≤ 1 s. Aquí: 64 comprobaciones funcionales, sin medida de carga. Una parte de seguridad: **Seguridad · S-15** (en el documento privado del fundador; hecha el 14 dic). (8e, 11 nov) — _9b-3 (13 nov): una posición p95 3,9 / 3,6 ms (≤ 30) y el ritmo sostenido 189 / 200 por segundo (2 000 repartidores cada 10 s, 11 / 0 de menos). El p95 DURANTE el ritmo fue 2 860 / 673 ms (tope 30; cargas 43457199398 / 43460154153): un solo proceso de Node con 10 conexiones y la base en la misma máquina de 4 núcleos del runner. Se mide de nuevo con la app y la base en su sitio (varios procesos, la base aparte) antes de encender producción (9t)_
- [ ] **→ 9p** · **Teselas en las capturas:** en local no corre el servidor de teselas; las capturas de los mapas se ven sin calles. Rehacerlas en el sandbox
      con el dominio. (8e, 11 nov)
- [ ] **→ 9r** · **Privacidad en las tiendas:** declarar «Ubicación precisa · funcionalidad de la app · vinculada a la persona · sin rastreo» para To'Latino
      Repartidor (y To'Latino «al usar») en `PrivacyInfo.xcprivacy` y en la sección de seguridad de datos de Play; en Play, la **declaración de
      ubicación en segundo plano** no aplica (no se pide ACCESS_BACKGROUND_LOCATION) pero sí la de **servicio en primer plano de tipo ubicación**
      (video corto del flujo). (8i, 11 nov)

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
- [ ] **→ 9r** · **Dentro de la app iOS (Capacitor):** el botón abre el .pkpass con un enlace firmado de 10 minutos en la vista del sistema (Safari), porque
      el WebView no muestra «Agregar a Wallet». Probar en TestFlight; si no basta, un plugin nativo pequeño con `PKAddPassesViewController`
      (versión nueva de la app, revisada). (8g, 11 nov)
- [ ] **→ 9q** · **Ritmo:** un escaneo en la puerta marca el boleto «usado» y eso actualiza su pase (un aviso a cada teléfono que lo sigue). En una noche de
      2 000 personas con Wallet son 2 000 avisos a APNs en una hora: medir en la base de carga junto con el push (8c). (8g, 11 nov) — _9b-3 (13 nov): no se midió (los avisos a Apple necesitan APNs de verdad); con los avisos listos (9l)_ — _9l (14 nov): pasa a 9q: necesita APNs de verdad._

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
- [ ] **→ 9r** · **Seguridad · S-05** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic).
- [ ] **→ 9r** · **Cloudflare (plan gratis) corta los cuerpos en 100 MB:** un .aab o un dSYM más grande no pasaría; medir el tamaño real de los builds. (8h, 11 nov)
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
- [ ] **→ 9u** · **Reglas de EE. UU. sobre enlaces a compras externas** (caso Epic, 2025): hoy Pro no se ofrece ni se enlaza en las apps (3.1.3(f)); volver a
      leerlas el día del envío y decidir con el fundador. (8i, 11 nov)
- [ ] **→ 9r** · **Novedades de Google:** van con cada lanzamiento (notas de la versión de la pista), no con la ficha; la tubería todavía no las manda en
      `tracks.update`. (8i, 11 nov) — _9j (14 nov): no se hizo; las notas de la versión se prueban con la primera subida real a Play (9r): el simulador no
      comprueba su forma._
- [ ] **→ 9p** · **Analítica › Apps · enlaces que abren la app o la web:** espera los enlaces universales (8b). (8i, 11 nov)

## Fase 9 · 9a (las pruebas al repo y la LAUNCH con destino; 11 nov)

## Fase 9 · 9b-1 (la regresión entera en una base nueva; 12 nov)

## Fase 9 · 9b-2 (la tubería en el CI; 13 nov)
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
- [ ] **→ 9t** · **Lo de una sola vuelta varía en el runner de GitHub** (la base y la carga en la misma máquina de 4 núcleos, disco compartido): entre dos corridas
      iguales, la subida de 500 escaneos 1,35 → 2,2 s, el barrido 8,6 → 10,8 s, el ritmo de posiciones 2 860 → 673 ms. Antes de encender producción, correr
      `scripts/carga` contra una base del tamaño de la de producción (la misma máquina que se contrate) y dejar ahí los presupuestos de las líneas movidas
      a 9t. (9b-3, 13 nov)

## Fase 9 · 9c — accesibilidad del sistema de diseño (14 nov) — _19 nov (9t): con la imagen nueva del runner (20261111.196.1) todo sale ~1,5× más lento que con la 20261111.82.6 (generar los datos de la carga: vecinos 0,9 → 1,5 s; Tabla del Barrio 14,8 → 21 s); «contenido» (Super Admin › Contenido, p95 ~100 ms de 80) y «categoría» (p95 ~66 ms de 50) quedan por encima en las tres cargas 44575391134 / 44577890861 / 44581283913 y por debajo en 44571463348 (64 / 39 ms), sin cambios en su código. Se vuelve a medir en la máquina de producción antes de encender._

## Fase 9 · 9d — tus datos: exportar, borrar a los 30 días, retener y fusionar (14 nov)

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
- [ ] **→ 9t** · **El índice legal en producción:** el despliegue del sandbox indexa docs/legal/ (deploy.sh 3c-ter); el de producción (todavía no existe)
      hace lo mismo, sin la semilla 0053: allí la base es producción y nada se publica sin el abogado. (9e, 14 nov)

## Fase 9 · 9f — Textos y páginas completo: cadenas, rótulos, Home por ciudad, anuncios (14 nov)
- [ ] **→ 9v** · **Encender el pie de la web en todas las páginas** (interruptor `web.pie_todas`, Super Admin › Textos y páginas › Páginas): nace apagado porque cambia las capturas
      aprobadas del Inicio, la ficha y Buscar. Con tu OK sobre las capturas nuevas (`pruebas/visual`, REVISION 9f) se enciende; el día de la apertura solo se encienden interruptores. (9f, 14 nov)
- [ ] **→ 9t** · **El indexador de cadenas en producción:** el despliegue del sandbox corre `scripts/cms/indexar.mjs` (deploy.sh 3c-quater); el de producción (todavía no existe) hace
      lo mismo, sin la semilla 0054 (los anuncios de ejemplo son solo del sandbox). (9f, 14 nov)

## Fase 9 · 9g — Analítica completa, base de análisis y el reporte diario (14 nov)
- [ ] **→ 9s** · **Grabación de sesiones (rrweb, con consentimiento):** no se construyó en 9g. Graba pantallas donde hay nombres, direcciones, mensajes y datos de salud o de niños; pide
      una pantalla de consentimiento que el diseño no trae, cambiar el aviso de privacidad (hoy dice que no hay rastreo ni grabación) y la revisión del abogado. Se decide con el
      paquete legal (9s); si se hace, enmascarando todo campo y solo en la web. (9g, 14 nov)
- [ ] **→ 9n** · **El panel del negocio con vistas sin repetidos:** Analítica ya muestra las dos cifras (`business_views_daily.unicos`); el panel sigue con todas las vistas porque cambiarlo
      cambia las capturas aprobadas del panel (necesita el OK del fundador con las capturas nuevas). (9g, 14 nov) — _(9n-2, 14 nov): hecho detrás de feature_flags «panel.vistas_unicas» (nace APAGADO, no cambia las capturas aprobadas); el fundador lo enciende con las capturas nuevas._

## Fase 9 · 9j — Super Admin › Sistema completo y la seguridad del equipo (14 nov)
- [ ] **→ 9p** · **Dar el segundo paso con la llave dentro de una sesión de SMS** (sin salir y volver a entrar): necesita HTTPS en el dominio (las llaves no corren en
      el sandbox por IP). Hoy: «Salir y entrar con mi llave». (9j, 14 nov)

## Fase 9 · 9h — Crecimiento, la landing de acceso anticipado, los QR de calle y el SEO (14 nov)
- [ ] **→ 9b** · **`pruebas/visual` · admin-hoy:** «Crecimiento» dejó de verse «en construcción» en el menú del Super Admin (antes atenuado y con candado; en el teléfono, la lista de secciones
      decía «Se construye en la Fase 9»). Si la captura aprobada del Inicio del admin cambia más de lo tolerado, se aprueba la nueva (REVISION 9h). No se corrió aquí. (9h, 14 nov)
- [ ] **→ 9q** · **El mensaje de texto que promete la landing** («Te avisamos por mensaje de texto cuando abra tu zona. Nada más.»): sale con Telnyx (9q); el guardián `promesaSms` la tiene
      anotada (`lib/textos-acceso.ts`). La landing sale al público en 9t, después de 9q. (9h, 14 nov)
- [ ] **→ 9k** · **Pagar la recompensa del promotor a la Wallet:** el negocio traído califica solo (`promotor_operaciones` pedidos o citas hechos) y la recompensa queda anotada
      (`business_referrals.reward_cents`, «pendiente de pago»); pasar a «pagado» con el movimiento de Wallet llega con el dinero real (9k). (9h, 14 nov)
- [ ] **→ 9b** · **Destacar eventos (9t) en la corrida completa:** la e2e `evt9t` (Crecimiento › Destacados › EVENTOS, /eventos 390/1360, el panel del
      organizador, el tope, ocultar, retirar y la ficha del Super Admin) está escrita y no corrió (sin Docker ni Playwright en esa máquina), y `next build` no
      llegó a correr (disco lleno); tsc, guardianes, alreves9tevt y CMS sí. Correrlas en el CI dirigido y mirar las capturas `evt9t-*`. (9t, 19 nov)
      **21 nov:** `evt9t` pasó 7 de 7 (dos vueltas, barajada y anchos de iPad, iPhone SE y escritorio) y `alreves9tevt` también, en la
      confirmación 44856657972 (21 nov; registros leídos por Haiku, decidido por Fable). Quedan por mirar sus capturas (no salen en el registro).
- [ ] **→ 9n** · **Segmento «Free con N ítems» y la insignia Fundadores en la página del negocio:** las campañas segmentan por rol, ciudad, inactivos, categoría y plan; contar ítems no se
      construyó. El número de negocio fundador queda en `early_access.founder_negocio_n` y la landing lo dice; la insignia en la ficha del negocio no se pintó. (9h, 14 nov) — _(9n-7, 15 nov): el segmento «ÍTEMS EN SU CATÁLOGO» (5/10/20/50+, solo dueños; cre9h lo cuenta contra la base) está hecho. Sigue abierto: la insignia Fundadores en la ficha del negocio (sin diseño de esa pieza: va a REVISION para el fundador, regla 7)._
- [ ] **→ 9t** · **Encender la landing en producción** (interruptor `growth.landing`, nace apagado) con el OK-1, revisar en vivo `robots.txt`, `/sitemap.xml` y Open Graph con el dominio, y revisar
      los precios típicos de Publica con los negocios reales que lleguen (parte 8 de «Publica tu negocio»). (9h, 14 nov)
- [ ] **→ 9u** · **Smart App Banner de iOS en la web** (L1149): cuando la app To'Latino sea pública (su id de App Store); hoy no hay app pública que anunciar. (9h, 14 nov)

## Fase 9 · 9k — dinero real listo: conciliación, pagos al banco, disputas con evidencia, 3-D Secure y la huella (14 nov)
- [ ] **→ 9q** · **«Cambia la tarjeta»: la ventana del despliegue de 0241 (29 nov, revisión de Fable de 21392bd).** Mientras se despliega (o tras una vuelta
      atrás), la app anterior puede reintentar desde el barrido una intención que la nueva dejó «marked» con `card_ask_changed = true`: para ella es «se le
      pidió» con card_failed en false, así que no manda nada y la cierra «done», y el negocio que no tocó se queda sin su «vuelve a tocar «La recogió»» (y una
      «owed» la aplica como antes de 0241: le pide cambiar la tarjeta aunque ya la cambió). Dura
      lo que dura el despliegue y solo con un aviso al negocio que no quedó en ese rato. Se encuentra después: «done» con `card_ask_changed = true` y sin la
      marca `renta_tarjeta_neg:<intención>` en notif_once. Decidir en el despliegue de 9q si se mira y se manda (o se acepta).
- [ ] **→ 9q** · **El webhook de Stripe de verdad:** al crear el endpoint (Paquete 9-1), suscribirlo a payment_intent.succeeded / canceled / amount_capturable_updated, charge.refunded, _E1 (10 dic): los dos endpoints (8 + 6 eventos) ya están; `scripts/contrato-stripe/modo-prueba.cjs` compara lo registrado en Stripe con lo que maneja el código. Falta correrlo con la llave de prueba._
      charge.dispute.created / updated / closed, account.updated y, en los eventos de las cuentas conectadas, payout.created / updated / paid / failed / canceled; y fijar el calendario
      de los pagos al banco (martes) en las cuentas que ya existan. (9k, 14 nov)
- [ ] **→ 9q** · **Panel de pagos de los negocios en Stripe (Paquete 9-1; por comprobar en la documentación oficial):** al configurar Connect, decidir y dejar apagado que una cuenta Express cambie su calendario de pagos, se pague a mano o use pagos instantáneos; la pausa de pagos del Super Admin cuenta con eso.
- [ ] **→ 9q** · **La conciliación y 3-D Secure con Stripe de verdad (modo prueba):** aquí corren contra el simulador y el contrato (stripe-mock no guarda estado: no hay banco que pida _E1 (10 dic): modo-prueba.cjs prueba 3DS (pm_card_authenticationRequired) y el cobro fuera de sesión con authentication_required. Falta correrlo con la llave de prueba._
      verificar ni listas con objetos). Con la llave de prueba: la tarjeta 4000 0027 6000 3184 en la hoja (handleNextAction), una renovación con `authentication_required`, una conciliación de
      un día con objetos reales (paginación, payouts por cuenta conectada) y un archivo de evidencia real. (9k, 14 nov)

## Fase 9 · 9i — Ciudades: el asistente de apertura, la regla, la lista de espera, el estado «beta» y los barrios de las cinco (14 nov)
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
- [ ] **→ 9o** · **El ensayo completo en máquinas desechables NO corrió** (el sandbox no tiene el token del proveedor y crea máquinas que se cobran): `.github/workflows/ensayo.yml` (a mano) o `scripts/produccion/ensayo.sh`. Necesita el secreto HCLOUD_TOKEN del entorno de GitHub «ensayo» (lo pone Claude con `gh secret set HCLOUD_TOKEN --env ensayo` desde los secretos de su entorno) y que el flujo pueda empujar las ramas desechables «ensayo» y «recuperacion-ensayo». Mide: primer despliegue, sobre ajeno que no abre, vuelta atrás sola, expandir → contraer, RPO, PITR del dato borrado, restauración de prueba (RTO), Garage borra, reconstruir la app. Cifras a `docs/incidentes/simulacros.md` y PROGRESS. (9o, 14 nov) — _9 dic (triaje BLOQUEA): no es código; es un paso con el proveedor de producción (HCLOUD_TOKEN y máquinas que se cobran), a hacer cuando el fundador apruebe el proveedor (ver REVISION 9 dic)._
- [ ] **→ Paquete 9-3** · **Lo que producción necesita del fundador para nacer:** proveedor, región y tamaños con el precio del día (§6 #2–#3; los scripts aceptan TIPO_*, UBICACION y ZONA), el token del proveedor de producción (HCLOUD_TOKEN_PRODUCCION, entorno de GitHub «produccion» con aprobación), el **almacén de objetos de los respaldos** (Hetzner no tiene almacén en EE. UU.: otra región del mismo proveedor en la UE u otro proveedor S3 — decisión, REVISION 9o), y la variable TOLATINO_DOMINIO_PRODUCCION del repo para que el segundo testigo empiece a mirar. Claude crea la llave de recuperación (`sellar.sh recuperacion produccion`) y sella las llaves. (9o, 14 nov)
- [ ] **→ 9p** · **Cloudflare por la API** (`scripts/produccion/cloudflare.sh dns | ajustes | reglas | origen`): con la zona y el token (Paquete 8-0); también `pruebas.tolatino.com` para el sandbox. El certificado de origen se firma con la solicitud que publica la app y se sella (ORIGEN_CERT). (9o, 14 nov) — _3 dic: no hay `CLOUDFLARE_API_TOKEN` en el entorno; lo aplicó Claude por el **conector de Cloudflare** con los datos de `infra/produccion/cloudflare/reglas.json` (ahora con la zona, el DNS de hoy y `config_temporal`; `cloudflare.sh` gana `config`, `dns -` y los hosts del certificado del sandbox). Vivo: ssl strict, HTTPS siempre, TLS 1.2, WAF sin desafío, límite por IP, caché; desde el 3 dic (noche) sin ninguna excepción: el sandbox tiene su certificado de origen y la regla «flexible» se quitó. Falta: en 9p, producción con su token._
- [x] **→ 9p** · **Seguridad · S-12** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). — _hecho (14 dic): el sandbox solo se abre con el inicio de sesión de Cloudflare (comprobado: `/` y `/admin` llevan al inicio de sesión) y la vigilancia del CI entra con su token de GitHub (comprobada en la corrida del estado del sandbox); el detalle, en el documento privado._
- [x] **→ 9p** · **Seguridad · S-13** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). — _hecho (14 dic): el firewall del proveedor del sandbox deja entrar 80 y 443 solo desde los rangos de Cloudflare (22) e ICMP; aplicado por la API con la comprobación de salud y vuelta atrás del flujo «Firewall del sandbox»; `/api/salud` siguió en 200._
- [ ] **→ 9p** · **Seguridad · S-16** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). — _14 dic: la parte de producción, hecha; queda subir la del sandbox cuando el origen cifrado lleve semanas estable._
- [ ] **→ 9p** · **Subidas de más de 100 MB detrás de Cloudflare gratis (3 dic, revisión):** el plan gratis corta cuerpos de 100 MB, y nginx acepta 200 MB en `/api/tiendas/archivo` (`tiendas_archivo_mb`) y 120 MB en `/api/negocio/video`. Decidir: bajar los topes a < 100 MB, subir por partes, o una ruta sin proxy solo para el CI de las tiendas.
- [ ] **→ 9p** · **Manual de rescate del sandbox: la llave del origen (3 dic, revisión):** tras reconstruir el servidor (`sandbox-rescate.yml`, cloud-init) nace otra llave del origen y el ORIGEN_CERT sellado ya no casa: deploy.sh no lo instala y, con la zona en strict y sin excepción, Cloudflare da 521/526 hasta volver a firmar la solicitud nueva (`/estado/csr.txt`) o reponer la excepción «flexible» (`config_temporal` + `cloudflare.sh config`). Escribirlo en `docs/incidentes/sandbox-no-se-actualiza.md`.
- [ ] **→ 9t** · **El SMS crítico cuando la app está caída:** Alertmanager manda el correo directo (sale aunque la app esté caída) y avisa por la app (push y SMS al equipo) cuando la app contesta; un SMS que no dependa de la app (Telnyx desde la réplica) no se construyó. (9o, 14 nov)
- [ ] **→ 9t** · **Reconstruir la base o la réplica en máquinas:** el ensayo pierde y reconstruye la app; base y réplica tienen el mismo camino (`maquinas.sh reconstruir`, su disco aparte se vuelve a montar o PITR desde el almacén, estado provisional por la red privada) pero no se ensayaron. Se ensayan sobre producción en acceso anticipado antes de OK-3. (9o, 14 nov) — _9 dic (triaje BLOQUEA): no es código; se ensaya en producción en acceso anticipado con el proveedor ya elegido._

- [ ] **→ 9o** · **Vía urgente (DECISIONES AE, 20 nov):** un arreglo marcado «urgente» (seguridad, cobro mal hecho, app caída; con su motivo en la
      auditoría) sale a producción con la revisión rápida + una prueba corta contra producción ya desplegada (entrar, buscar, pedir, pagar en el
      simulador, Super Admin); la confirmación completa corre justo después sobre ese mismo paquete y, si cae, producción vuelve sola a la versión
      anterior. Guardián: un despliegue urgente sin motivo, sin la prueba corta o sin la confirmación de después. (20 nov)


## Fase 9 · 9l — avisos, correo y canales listos (14 nov)
- [ ] **→ 9q** · **Telnyx, Meta y SES de verdad:** `TELNYX_FROM`, `WHATSAPP_WABA_ID` y `CORREO_SNS_TEMA` (no son secretos) más las llaves; el tema de SNS
      suscrito a `/api/correo/entrada` (la suscripción se confirma sola) y la regla de recepción de SES con la dirección de Soporte; probar una vez cada
      camino con un teléfono y un correo reales. (9l, 14 nov)
- [ ] **→ 9q** · **Mandar las 8 plantillas de WhatsApp a Meta** con la cuenta real (Notificaciones › Plantillas de WhatsApp) y corregir las que rechace. (9l, 14 nov)
- [ ] **→ 9q** · **Los códigos de error permanentes de Telnyx** (hoy: 40300, 40310, 40311) y **el costo por SMS** en Notificaciones (el campo `cost` del aviso de
      entrega): confirmarlos con la cuenta. (9l, 14 nov)
- [ ] **→ 9q** · **Una sola respuesta de STOP:** al conectar Telnyx y Meta, apagar la de su perfil (o la nuestra en Configuración › Avisos y canales). (9l, 14 nov)

## Fase 9 · 9m — lo diferido del vecino que entra antes de abrir (14 nov) — **✓ (comprobado 15 nov):** `alreves8c` 37/37.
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


## Fase 9 · 9n — lo diferido del negocio, el Repartidor y la operación del Super Admin (14 nov)
_Hecho en esta pasada (cada línea de arriba marcada «✓ 9n»): prueba de entrega, código de recogida, oferta con cuenta regresiva, «Llamar al cliente» → escribirle en
la app, ADM-DLV, colas (atajos, lote, asignar, «tomado» que vence, plazos en Configuración, visibilidad en la base, feriados del equipo), la foto en la evidencia de
la disputa, feriados / vacaciones / días propios / temporada, Lo que te avisamos y los grupos cancelados de Educación editables. Las líneas «→ 9n» que siguen abiertas
arriba NO entraron en esta pasada (era el bloque más grande de la fase): siguen con su destino 9n y su texto original; lo nuevo, aquí._

## C-005 → C-008 — Ficha nueva del negocio (16 nov)
- [ ] **→ 9n** · **Ficha Free nueva (C-007):** el canvas dice que la versión Free no está decidida; los Free siguen con la ficha de siempre.
## C-002 — Página de categoría + Patrocinados (17 nov)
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
## C-003 — Página de Eventos por días + Patrocinados de eventos (17 nov)
- [ ] **→ 9n** · **Caritas de quién va en la tarjeta del evento:** el diseño las dibuja; hoy la tarjeta dice «N VAN». Mostrar caras de quien hizo
      RSVP o compró es un dato personal: falta decidir el permiso (por ejemplo, solo amigos o quien activó «mostrar que voy»).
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
- [ ] **→ 9b** · **dir9m en el iPad (WebKit), Anchos (4):** el ratón de las pruebas no arrastra el mapa del pin en el iPad (sí en el SE y en
      Chromium a tamaño iPad: ahí pasa todo, «muy lejos» incluido) y, moviéndolo con las flechas, el pin se ve movido pero al guardar llega sin
      pin (el servidor guarda el punto de la dirección). Mirarlo en un iPad real (REVISION · «Pin en el iPad»): si pasa con el dedo, es la
      prueba; si no, es la pantalla. La prueba ya usa el mapa VISIBLE (había dos copias) y dice dónde quedó.
      **21 nov:** `dir9m` pasó 7 de 7 en la confirmación 44856657972 (21 nov; registros leídos por Haiku, decidido por Fable), incluido el ancho de iPad. Queda probarlo en un iPad de verdad.


## Confirmación del 20 nov (44734711575) — lo que quedó anotado
- [ ] **→ 9t** · **La foto que llega vacía desde WebKit (causa de fondo):** el iPhone SE del CI mandó una foto normal y el servidor contestó «No
      llegó la foto» (400). Mitigado (la app reintenta una vez con la original, `subidaReintenta`) y el servidor registra qué recibió
      (`[subida] sin archivo: …`). Falta la causa: leer ese registro en la próxima corrida que lo repita y la prueba del fundador desde un
      iPhone de verdad en el sandbox (REVISION). Si es solo del WebKit de pruebas, se anota y se cierra. (20 nov)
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
- [ ] **→ 9q** · **Dinero por clase: lo que solo se comprueba con Stripe de verdad (de «lo que queda después de 9t8», 2 dic):** (e) suscribir el endpoint del _E1 (10 dic): (e) cubierto por los endpoints; (f) devolución con metadata + buscarDevolucion en modo-prueba.cjs. Falta correrlo._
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
- [ ] **→ 9t** · **Fotos a la medida · después:** AVIF para los anchos grandes; el color dominante mientras carga (hoy, el fondo neutro del
      sistema); variantes del póster del video del negocio (`/medios/v/…jpg`, que además no está en la regla de caché de Cloudflare). (20 nov)


## Fotos a la medida — F1 (decisión AI, 20 nov) — lo que quedó anotado
- [ ] **→ 9u** · **WebP y el caché de Cloudflare:** Cloudflare (plan gratis) no separa la caché por Accept. Una variante real guardada en el borde se
      le da también a un navegador sin WebP (Safari 13 o anterior, < 1 %); la maestra que se le da a un navegador sin WebP va «private» y nunca queda
      en el borde. Safari 14–15 no dice image/webp en Accept aunque lo lee: recibe la maestra (se ve bien, pesa más). Si pesa en las cifras: que F2
      pinte con `<picture type="image/webp">` o mirar «Vary for images» de Cloudflare. (20 nov)

## Revisión automática de las fotos públicas — R1 + R2 (decisión AJ, 20 nov) — lo que quedó anotado
- [ ] **→ 9u** · **Plazo de retención de las fotos rechazadas o retenidas** (`privado/rev/<uuid>.jpg` + su fila en `media`): hoy no se borran
      nunca (estados; nada se borra). Decidir con el fundador cuánto se guardan (y si la apelación cerrada cambia el plazo) y construir la purga
      con su guardián. No se inventó un plazo. (R1, 20 nov)
- [ ] **→ 9u** · **Restaurar una copia por texto en un caso raro:** si mientras la foto está oculta la persona pone otra foto de perfil (o logo, o
      foto del equipo) y después la quita, al aprobarse la de antes vuelve sola al lugar vacío; en un plato, vuelve si tiene menos de 5 fotos aunque
      el dueño haya cambiado las demás. Es lo que pide quien apela, pero no lo eligió de nuevo. Si molesta: que escribir esas columnas cierre como
      «descartada» lo retirado de esa fila (trigger en las cuatro tablas). (0200, 21 nov)
- [ ] **→ 9u** · **La capa 3 solo existe para la galería del negocio:** el reporte de fotos (`photo_reports`, «Reportar foto» de la galería) solo
      acepta fotos de `owner_kind = 'business'`. Las fotos de reseñas, eventos, novedades, menú y perfil no se pueden reportar como foto. Decidir
      si se agregan (y su pantalla) en R3. (R2, 20 nov)
- [ ] **→ 9u** · **R3 (pantallas, Sonnet):** el estado de la foto y «Pedir revisión» donde se ven las fotos propias (hoy cada pantalla que sube
      muestra el mensaje del servidor como un aviso; la apelación ya se pide en Mi cuenta › Avisos de moderación, que la lista como «Quitamos tu
      foto» aunque esté retenida: decir «En revisión»), Contenido › Auto-moderación (las cuatro capas ya salen con el patrón de siempre; falta el
      gasto de la capa 2), el bloque del reporte diario con `cifrasRevisionFotos()` y la ayuda en `docs/ayuda/` (quien sube y el equipo). La
      acción `pedirRevisionFoto` está hecha y sin botón. (R1, 20 nov)
- [ ] **→ 9u** · **El modelo de la segunda opinión es el «cotidiano» de El Compa** (Configuración › El Compa › modelo de cada papel; hoy Claude
      Haiku 5.5): cambiar ese modelo cambia también el de las fotos. Si hace falta separarlos, un papel nuevo en `compa_models`. (R2, 20 nov)
- [ ] **→ 9u** · **La segunda opinión en la subida contra el guardián compaSinRutaCritica:** El Compa nunca está en la ruta crítica, y la segunda
      opinión usa su modelo dentro de la subida (decisión AJ: en el mismo pedido, ≈ 8 s). Se permitió solo `lib/fotos-segunda-opinion.ts`, con
      tiempo límite y fallo cerrado (si no contesta, la foto queda retenida y la subida sigue). Confirmarlo con el fundador. (R2, 20 nov)

## Fotos a la medida — F3 · las fotos de destino privado (21 nov) — lo que quedó anotado
- [ ] **→ 9u** · **Las fotos de antes bajo n/ que el barrido mueve:** 0197 marca como de destino privado las de una solicitud, cita, viaje,
      balanza, estimado, ayuda no privada y daño de renta, y `barrerPrivadas` las pasa a `privado/o/` de a 20 por minuto. Cómo saber que terminó:
      `select count(*) from media where rev_sin_c2 and not private and purged_at is null` → 0. Mientras tanto, la que falta se sigue viendo por su
      dirección vieja. Lo ya movido puede seguir en el borde de Cloudflare (`/medios/n/` se cacheaba un año): la purga del borde ya existe (9 dic, s1: cola `edge_purges`). (21 nov)
- [ ] **→ 9u** · **El equipo en «Panel del dueño (solo lectura)» no ve las fotos privadas:** la ruta solo deja pasar al equipo con un caso
      ABIERTO de esa operación en su cola («Ayuda con…» o el daño de una renta). En la vista de solo lectura del panel, en una disputa o en el
      360° de una cita sin caso, la foto sale vacía (404). Decidir con el fundador si se abre (con motivo escrito y auditoría, como el vidrio
      roto) o se deja así. (21 nov)
- [ ] **→ 9u** · **Plazo de las fotos de destino privado:** no tienen purga propia (como antes de F3: vivían en n/ sin plazo). Las de una ayuda
      de Salud y Pro sí (90 días); decidir con el fundador si las de una cita, solicitud, viaje, balanza, estimado, daño y «Ayuda con…» de los
      demás rubros se borran a los N días de cerrar su operación, y construirlo con su guardián. No se inventó un plazo. (21 nov)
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
- [ ] **→ 9t** · **Armar el archivo de «Descargar mis datos» de una cuenta grande pide ~1,3 GB de pico (22 nov):** ya no es el ZIP (va a disco) sino lo que
      deja cada parte de 20.000 filas (JSON con sangría, CSV y compresión): partes más chicas o escribir el JSON por partes. «Exportar sus datos» del
      equipo (`acciones-usuarios.ts`) sigue armando el ZIP en memoria y lo devuelve en base64. La ruta pone `content-length` y el navegador lo recibe vacío: mirar por qué.
      **22 nov, a medias (sigue abierta):** cursor de a 2.000 filas y cada parte sale fila por fila al flujo de compresión; el archivo es idéntico byte a byte (`zip9tpartes`). En el servidor el armado pasa de +809 a +564 MB (texto normal) y de +804 a +705 MB (texto al azar). Queda: no tener en memoria las filas de la parte (cambia los archivos de dentro: decisión del fundador), «Exportar sus datos» del equipo (arma en memoria y devuelve base64) y el `content-length` vacío en el navegador.
      **26 nov, hechos el equipo y el `content-length` (sigue abierta solo por las filas de la parte, decisión del fundador):** «Exportar sus datos» va por el camino de la persona: la acción aparta una fila de `data_exports` (`requested_by` = quien la arma; migración 0227: «uno vivo a la vez» y la pantalla, los topes, bajar y el barrido de la persona miran solo `requested_by is null`), arma a disco, sube al almacén privado y deja la auditoría de siempre al quedar lista; vuelve solo el id y la pantalla lo baja con un POST a `/api/admin/usuarios/archivo/<id>` (un uso, 10 minutos, solo quien lo armó, `usr:exportar` y la ciudad revisados en cada descarga; GET no lo gasta); el barrido lo saca del almacén bajado, vencido o cortado. Mismo archivo byte a byte que el de la persona (`expeq9t`). **El `content-length`:** no era el archivo (llega entero) sino la cabecera: Next 15 (`send-response.ts`, `FORBIDDEN_HEADERS`) quita `content-length`, `content-encoding` y `transfer-encoding` de toda respuesta de una ruta, así que sale «chunked» y el navegador no sabe el total (sin barra de progreso). Medido en local: 200, sin `content-length`, `transfer-encoding: chunked`, cuerpo = `data_exports.bytes`; nginx no la comprime (`nginx-pruebas.conf` y `nginx-produccion.conf` no tocan `gzip`; el de fábrica de Debian solo comprime text/html). Se quitó el `content-length` que ponían la ruta, `entregarPrivado` y el APK de prueba (nunca llegaba); guardián `exportacionEnFlujo` (alreves9texpflujo). Para un tamaño real en el navegador habría que servirlo desde nginx (`X-Accel-Redirect` al almacén): infraestructura, sin hacer.
- [ ] **→ 9t** · **El toque de «Llamar» que se perdía en Safari, lo que queda (22 nov):** el toque (llamar, cómo llegar, compartir, escribir) ya sale por
      `lib/contar-toque.ts` (sendBeacon / keepalive → `/api/toque`, mismas reglas; guardián `toqueSobreviveSalida`). (1) `entroPatrocinado`
      (`acciones-patrocinio.ts`, `Patrocinados.tsx`) es de la misma clase: una acción del servidor seguida de `tel:` o del mapa; pasarlo a la misma vía y
      ampliar el guardián. (2) `beta8f` (iPad) lanza el error 10 ms después de `load`, antes de que el colector se monte: de la prueba, y un límite real
      menor (se pierden errores de los primeros instantes). (3) `evt6h` en escritorio no espera al service worker ni a que el boleto quede guardado antes de
      cortar la señal: de la prueba. (4) Verlo en un iPhone real: Llamar en una tarjeta y en la ficha, y en el panel del negocio Estadísticas › contactos sube 1.
      **22 nov (segunda parte):** en WebKit el beacon llegaba casi siempre, no siempre (CI 45060882235). Ahora hay una **bandeja de salida** (`lib/contar-toque.ts`): el toque se anota en el teléfono antes de mandarlo, se reintenta a los 1,5 s, al volver a la página y al montar la app, y solo un 204 lo saca; tope de 9 minutos. `lib/toques.ts` lleva un candado por persona y negocio (dos copias a la vez se contaban las dos). (1) hecho: `entroPatrocinado` va por la misma vía con sus reglas intactas (no es dinero: el patrocinio es a precio fijo). **Queda:** verlo en un iPhone real (que el reintento corra con el diálogo de `tel:` abierto); una persona sin sesión cuyo beacon llegó, cuyo reintento falló y que vuelve desde otra red puede contarse dos veces: lo cierra una columna única `contact_taps.tap_key` (migración propuesta, sin escribir); `entroPatrocinado` traga los errores de la base (204): si la base falla en ese instante la entrada se pierde.
      **22 nov (tercera parte):** visto en WebKit (CI 45078878395): en iPhone SE e iPad pasan todos los casos del toque, incluidos «abortado en el camino» y «se queda colgado» («en camino» caduca a los 4 s; los reintentos van sin `keepalive` y no esperan al envío anterior). Migración 0211: `contact_taps.tap_key` y `sponsorship_entries.tap_key` únicos, el id del toque viaja (`toque`) y `entroPatrocinado` da 500 si la base falla, para que la bandeja reintente. **Queda solo:** verlo en un iPhone real (que el reintento corra con el diálogo de `tel:` abierto).
- [ ] **→ 9o** · **Medida en frío de un índice concurrente (10 dic):** medir en el ensayo de producción (E6) un `create index concurrently` sobre una tabla con millones de filas y qué hace `deploy.sh` si la migración falla por su tope.
      **26 nov, hecho por Opus (sigue abierta por la decisión del fundador y la medida en frío):** guardián `migracionConTope`: desde la 0227, toda migración que toca una tabla grande (21, con la carga de 1M, las dos medidas con 2 M y los libros de pedidos, cobros y auditoría; la lista en fase9-apertura.md §3.5) lleva después de `begin;` `set local lock_timeout` (≤ 10 s) y `set local statement_timeout` (≤ 5 min). Qué hace el despliegue cuando choca: `migrar.sh` reintenta 3 veces cada 20 s (solo `lock_timeout` y solo un archivo con su transacción; nada queda aplicado), y si sigue ocupada se detiene diciendo el archivo y «lock_timeout»: en el sandbox la app no se cambia y `tolatino-sync` lo reintenta a los 15 min; en producción el azul/verde anota «fallo» con ese motivo, abre `migracion-mala` y sigue la versión anterior. Probado contra Postgres 16 (`migrar.test.sh` 24/24: tabla ocupada 30 s → falla en segundos en 2 intentos sin aplicar nada; ocupada 1,5 s → entra al reintento; `statement_timeout` → no se reintenta). `migracionConTransaccion` sin tocar. **Queda:** la decisión del fundador sobre `create index concurrently` fuera de transacción (REVISION, con recomendación) y la medida en frío.
      **29 nov (0252 y 0257):** con la tabla llena, en producción van con `create index concurrently` (fuera de la transacción), no como las
      migraciones los crean aquí: `notifications_ref_idx` (0257: 2,8 s con 2 M de avisos, que es lo que esperan las escrituras de avisos) y
      `audit_entries_at_idx` (0252: ~1 s con 1,5 M de auditorías). En la fase 9 las dos tablas nacen vacías.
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
- [ ] **→ 9s** · **Cerrar las líneas del abogado y del contador** con esa tabla cuando lleguen las respuestas.
- [ ] **→ 9s** · **Mandar al abogado los 14 borradores de `docs/legal/us` y `us-pa` junto con la lista** (la lista lo promete; el paso 9-2.1 del tablero
      solo nombra la lista).
- [ ] **→ 9s** · **Licencias de Transporte y Fiestas con abogado** (PUC de PA, USDOT/MC, CDL, limosina y party bus): lista por tipo sin verificar; hoy el
      servidor bloquea reservar sin la autorización válida (`lib/viajes.ts`). Pregunta A-42.
- [ ] **→ 9s** · **Mercados y tiendas: qué productos son exentos y cuáles pagan 6 %** (hoy el negocio marca 6 % o exento por producto, sin regla por
      sección). Pregunta C-05.
- [ ] **→ 9s** · **Lo que sigue [pendiente] en Privacidad, IA y Cookies (23 nov):** cuánto conserva Anthropic lo que recibe y si se contrata retención cero
      (el guardián prohíbe afirmarla mientras `terceros.json` diga «pendiente»), las cookies de Stripe en la pantalla de pagar, Cloudflare y el proveedor
      de servidores. Preguntas A-04 y A-11.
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
- [ ] **→ Paquete 9-1** · **`TELNYX_API_KEY` de producción: el círculo SMS y llavero (23 nov).** A producción solo se entra por SMS, y poner una llave
      en el llavero también pide un código por SMS: sin Telnyx no se entra, y sin entrar no se pone Telnyx. La del primer día tiene que llegar por el
      sobre sellado (variable de entorno, que manda sobre el llavero); `TELNYX_FROM` y `TELNYX_PUBLIC_KEY` no son secretas. Decisión del fundador en
      REVISION. Después se pasa al llavero y se quita el sobre.
- [ ] **→ 9u** · **Campo oculto en el sistema de diseño (23 nov):** el `field` de `PanelBloques` aprendió `oculto` (mismo aspecto, tipo contraseña) para
      pegar llaves. Falta el OK del fundador a la pieza (REVISION).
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
- [ ] **→ 9u** · **0214: `media_owner_kind_check` queda NOT VALID a propósito** (validarlo recorre `media` con candado); si se quiere validar, en su propia _E7 (10 dic): 0335 lo validó. Sigue abierta la otra mitad (aplicada → revertida → aplicada; dos Admin a la vez)._
      migración fuera de hora pico. Sin probar: aplicada → revertida → aplicada, y dos Admin a la vez (hay `for update`, no prueba de carrera).
- [ ] **→ 9u** · **Portada de categoría en el teléfono: la sección queda al final de la ficha**, después de toda la lista de subcategorías (decisión del
      fundador en REVISION si se sube). El inglés del Catálogo no se vio servido; los mensajes del servidor de Catálogo son solo en español, como los demás.
- [ ] **→ 9q** · **Meta: confirmar con la cuenta real qué contesta un token inválido.** La especificación fijada dice 401 con código 190; si la API real
      da 400 con 190, «Probar» diría «contestó con un error» y no «rechazó la llave» (`canales-proveedor.ts`, `leerCon`).
- [ ] **→ 9q** · **«Lo que te toca» 9-1.x no se marca solo en el sandbox** (regla correcta: «este entorno usa el simulador»). Falta verlo en un servidor
      real. Una prueba conjunta (token e ID de WhatsApp; el par de SES) ya anota las dos llaves (23 nov; el de SES sin ver servido).
- [ ] **→ 9q** · **SES: el envío firmado (`POST /v2/email/outbound-emails`) no se ha visto contra algo que compruebe la firma** (el simulador solo simula
      la lectura de «Probar»); la forma de la respuesta de `GetAccount` del simulador es de memoria (la documentación no se pudo abrir): cotejarla.
- [ ] **→ 9q** · **Batería de El Compa con el modelo real:** si se corre con `TOLATINO_ENTORNO=pruebas` y `ANTHROPIC_API_BASE` puestos iría al simulador
      (404). Correrla sin esa variable. Y `prov9v` dura ~135 s: su estimación en `pruebas/reparto.json` dice 60.
- [ ] **→ 9t** · **Pro: el ancla del período sale de `subscription_charges`** (el primer cobro hecho de la racha, una consulta por cobro). Si se quiere _decidido 10 dic (E7): sin columna: EXPLAIN da Index Scan sobre subscription_charges_un_cobro_por_periodo (unos 12 cobros por negocio y año). Sigue sin ver el anual servido._
      guardar, columna `subscriptions.period_anchor` (migración 0215, no aplicada). Sin ver: el anual servido, y si el sandbox tiene alguna suscripción
      con la fecha ya corrida (sigue con su día de hoy: nada se recalcula hacia atrás).

## Cabecera y pestañas nuevas de la ficha Pro (23 nov, pedido y aprobado por el fundador)
- [ ] **→ 9q** · **Ficha Pro en Safari y en un iPhone SE real:** «Contactar» con letra grande, la hoja y las pestañas que se deslizan (todo se vio en
      Chromium emulado). Sin barrer: el resto de las ~120 pruebas que visitan `/n/`, un nombre de una sola palabra enorme, la hoja con lector de pantalla.
- [ ] **→ 9u** · **La ficha Free (`Ficha.tsx`) no sigue la cabecera nueva** (tira de tres celdas y botón grande «Llamar»): igualarla es decisión del
      fundador (REVISION).

## El mes del patrocinio no pierde su día (23 nov)

## Ficha Pro en el teléfono: nombre pegado, pestañas solo de lado, categorías debajo (23 nov, pedido del fundador)
- [ ] **→ 9u** · **En escritorio, al pegarse las pestañas no sale el nombre** (sale el estado a la derecha): decisión del fundador si también lo quiere.
- [ ] **→ 9q** · **Verlo en un iPhone real con Safari** (el arrastre de la tira con el dedo solo se midió en Chromium emulado).

## Vista previa y despliegue más corto (23 nov, aprobado por el fundador; hecho por Opus, revisado por Fable)
- [ ] **→ 9u** · **Vista previa: salud en Super Admin › Sistema › Salud** (hoy solo `/estado/vista.txt`).
- [ ] **→ 9q** · **Nunca visto en el servidor real antes de este despliegue:** la imagen de la vista previa (Alpine + pnpm), BuildKit en el servidor y el puerto 8081 abierto.

## Anfitriones del barrio (decisión AO, 23 nov; hecho por Opus, revisado por Fable)
- [ ] **→ 9u** · 5b · Cargar en el sandbox las fuentes reales, apagadas, después de verificarlas con red (candidatas sin verificar en REVISION). Producción
      sin fuentes hasta la respuesta del abogado (pregunta A-51 de `docs/legal/para-el-abogado.md`: citar titular + resumen corto con enlace).
- [ ] **→ 9u** · 5b · Probar `pedirReal` contra un medio de verdad en el sandbox (TLS, gzip, IPv6) antes de encender una fuente: aquí solo corrió contra el simulador.
- [ ] **→ 9u** · 5b · Revisar los términos de uso de cada RSS antes de encenderlo; `Retry-After` solo probado contra el simulador; la lista de alojadores
      compartidos es cerrada (revisarla cada trimestre) y `medium.com` admite cualquier artículo de medium.com.
- [ ] **→ 9u** · 5b · `anfNot` y `anfAO` sin parte asignada en `pruebas/reparto.json` (se asignan en la próxima medición del reparto).
- [ ] **→ 9u** · **Avatares ilustrados de las 8 voces** (hoy iniciales): el fundador elige entre opciones de Creattie.
- [ ] **→ 9q** · **Las respuestas con el modelo real nunca se han visto:** en pruebas siempre responde el simulador o una plantilla. Verlas con una llave real antes de encender en producción.
- [ ] **→ 9u** · **Las voces cuentan contra el límite diario de una persona** (`com_lim_publicaciones`): con 5 ciudades encendidas una voz puede chocar; decidir si llevan límite propio.
- [ ] **→ 9u** · **Al encender en el sandbox responden a publicaciones de la semilla de hasta 3 días:** decidir si se encienden en Hazleton desde la semilla.
- [ ] **→ 9u** · **Vista previa: next dev se queda sin memoria** (tope de 1,8 GB de montón, 2,5 GB del contenedor) al compilar unas seis pantallas seguidas: el 24 nov
      entró en bucle de reinicios por precalentar diez. Ahora precalienta tres y el reinicio queda escrito en `/estado/vista.txt`. Si navegar siete u ocho
      pantallas lo vuelve a tumbar: probar Turbopack o subir el tope (hoy lo fija el guardián `vistaPreviaAcotada`; decisión del fundador).
- [ ] **→ 9q** · **Flechas de la tira en ventana estrecha:** vistas en Chromium con ratón; falta verlas en Safari y en una tableta con ratón.
- [ ] **→ 9u** · **Paso de limpieza de la vista previa (`deploy.sh` 3i):** su SQL (`drop owned by` / `drop role tolatino_vista`) no corrió contra un Postgres de
      verdad antes del despliegue. Ver una vez en el registro del sandbox «retirados los restos…» y después nada; retirar el paso cuando esté limpio.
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
- [ ] **→ 9b** · **Una prueba nueva que mide a un ancho concreto** usa `ENT.anchoPropio` (o `ENT.escritorioPropio` si necesita cursor); si vale a cualquier
      ancho, mide contra `innerWidth`/`viewportSize()`. El guardián `anchoPropioRespetado` cubre din9t6b, din9t7b y din9t10b, no una prueba nueva con un ancho escrito.
- [ ] **→ 9b** · **Mientras una dirigida ocupa la rama, un ajuste del fundador espera (24 nov):** se resolvió apartando el paquete con un commit de
      reversión. Mejor: lanzar las dirigidas largas solo cuando no hay ronda de ajustes, o que la herramienta suba un ajuste sobre `main` sin pasar por la rama.

- [ ] **→ 9b** · **Lo que queda de la familia de elegir idioma por índice (26 nov, hecho por Sonnet; antes, el cierre del Super Admin, hecho por Opus):** _hecho:_ el Super Admin (67 archivos de `app/admin/`) pasó de su `E(…)` propio a `E2(…)` por `dosIdiomas`; `OCASIONES`, `PRESUPUESTOS`, `TEMAS`, `HELP`, `RQ`/`BN` pasaron a función que recibe el idioma; `PENDIENTES_IDIOMA_ADMIN_E`, `_IDX` y ahora **`_CRUCE` quedan vacías**. Esta ronda: (1) unas 65 tablas y unos 45 `en ? {…} : {…}` del Super Admin y de Crecimiento (`TIPO`, `CADA`, `ESTADO`, `PN` de Analitica; `ST`/`DISP`/`FIN` de Transacciones; `ST`/`EST`/`SK`/`VEH`/`PR`/`SANC`; `VERBO`, `KIND_L`, `KL`, `DIAS` del 360° del negocio; `PLANT`/`PLANT_COM`, `REGLAS`/`PARAMS`, `TIPOS`, `CAMPO`/`ENTRADA`/`LOG`/`ST_EVT`, `PUSH_*` y `LLAVE_POR` del 360° de la persona, `SECCION_EN`, `MODO`/`CANAL`/`TIPO_ENLACE`/`TIPO_CAMPANA` de `lib/crecimiento/comun`…) pasaron a función que recibe `E2` (o, si son locales de una pantalla, a objetos con `E2("…", "…")`): 535 cadenas nuevas en el catálogo (15 901 → 16 436), ninguna perdida, ninguna llave cambiada; (2) `cadenaConLlave` ve ahora `N[k]?.[li]`, `en ? N[k][1] : N[k][0]`, `en ? N_EN : N`, `en ? N[k].en : N[k].es`, un `en ? { … } : { … }`, `en ? lEn : l` y `E2(X[k]![0], X[k]![1])`, en `app/admin/`, `lib/admin-*` y `lib/crecimiento/` (seis casos nuevos en `alreves9f3`, 57/57); (3) las cuatro tablas de `PENDIENTES_IDIOMA_CRUCE` (`TITULO`, `ESTADO_CARRO`, `ESTADO`, `NO_HAGO`) pasaron a función: `NO_HAGO(E2)` devuelve `[español, inglés, rótulo]` (lo que se guarda en la base y lo que se compara sigue siendo el par del código; el rótulo sale por E2); (4) `motivoAyuda(E2, k, rubro)` y `quiereAyuda(E2, k)` devuelven el texto por E2 (lo que se guarda es la clave); el servidor (`contexto-copiloto`, `admin-negocios`) las llama con un E2 que devuelve el español. _Queda:_
      (a) _hecho (26 nov, Sonnet):_ `DIA_SEM` pasó a función que recibe E2 y `plazo-txt.ts` salió de `LIB_CODIGO` (queda `nombre.ts`; `PENDIENTES_IDIOMA_ESEN` vacía; las mutaciones de `alrevesSubir` se ajustaron). Antes: `lib/plazo-txt.ts` `DIA_SEM`: está en `LIB_CODIGO` de `scripts/ci/subir.mjs` y el guardián de la vía rápida exige que sea inofensivo en el archivo ENTERO (sin `import`); con el import de `dosIdiomas` falla. Se pasa a la vez que se saca de esa lista (hay que tocar `subir.mjs`). (b) Los textos fijos de **otros archivos de `lib/`** que el Super Admin lee con `.en`/`.es` (`COLAS`, `SANCIONES`, `APELABLE`, `REP`/`MOTIVO_REP`, `EVT_NO`, `LIMITES`, `MARCA_ANF`, `TIPO_ANF_L`, `TEMA_L`…) siguen siendo `{ es, en }` compartidos con el servidor (los usa también en español para títulos y auditoría): el guardián no los mira porque no son tablas del archivo que los elige; y tres tablas de `lib/colas.ts` / `lib/moderacion-comun.ts` (`AYUDA_DE`, `MOTIVO_RESENA`, `REGLA_L`) duplican su español en `Colas.tsx` / `ColasComunidad.tsx` para llevar el inglés por E2 (si cambia el español de una, hay que cambiar el de la otra). (c) _hecho (26 nov, Sonnet):_ las ocho tienen su inglés («Photos · own model»…, «uploaded the intro video of»…) y el catálogo se regeneró sin perder ni cambiar llaves. Antes: ocho cadenas en inglés eran la clave cruda y se conservaron así (visible, idéntico a antes): las claves `foto1`–`foto4` de `REGLA_T` y las 4 acciones `negocio.video.subir/quitar/aprobar/rechazar` del historial del 360° del negocio, que `VERBO_EN` no traía: en inglés se ve la clave (`negocio.video.subir`); poner su inglés en Super Admin › Cadenas. (d) Los ternarios de texto suelto `en ? "…" : "…"` y las plantillas largas por idioma (`E_M` de Transacciones, la fila de `DisputasTx`, `subS` de `U360`, `ColasComunidad.sanciones`) no son tablas y siguen fuera del catálogo. (e) `RQ`/`BN` y `NO_HAGO` guardan la identidad en español/inglés del código: editar ese texto en el CMS cambia solo lo que se ve.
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
      retención ya cobrada en el simulador)._ _(23 dic, TR-1: si la devolución al cancelar un viaje no sale a la primera, el barrido la pide otra vez con la misma llave; tarde, cuando termina la otra.)_ Queda: cancelar el viaje (cliente) no lleva soltada (su regla tarde con lo cobrado la dicen el aviso y la vista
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

- [ ] **→ 9b** · **Rebalancear `pruebas/reparto.json` (27 nov):** regenerado sin rebalancear con la corrida 45923655073 (asigna `barr9t9b`, `din9z`, `expeq9t` y `pat9tmes`); la parte más larga queda 13 % sobre la media (949 s contra 842 s). Rebalancear (`--rebalancear`) en un commit propio con su confirmación completa (dos seguidas + barajada).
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
- [ ] **→ 9b** · **La reseña verificada partida por la fusión (29 nov, Opus, revisión de Fable de b6cef3f):** un pedido de la cuenta que se va en el
      negocio de la que queda pasa (la app deja pedir en el propio negocio), pero su reseña se queda (conflicto de interés): `reviews.operation_id`
      apunta a un pedido de la que queda mientras `reviews.user_id` es la fusionada. Arreglarlo no es de pocas líneas: dejar el pedido con su reseña
      arrastra a sus cobros, ayudas y rentas (que apuntan al pedido). Decidir: que una reseña que se queda deje también su pedido (y lo que cuelga de
      él) en la fusionada, o que la reseña pierda su sello de verificada (un estado).
- [ ] **→ 9b** · **La persona no gestiona lo que se quedó en su cuenta fusionada (29 nov, Opus, al cerrar la fusión):** lo que se queda en la fusionada
      (la reseña a su propio negocio, la publicación con la mejor respuesta cruzada, lo que la que queda votó…) ya sale en su archivo y se borra con
      su cuenta, pero sigue publicado con el nombre de la fusionada y la persona no lo puede editar, borrar ni ver desde su cuenta. Necesita una
      pantalla nueva en Mi cuenta («Lo de tu otra cuenta»): no existe en el sistema de diseño ni en el prototipo; no se inventó. Hoy el equipo lo
      oculta desde Moderación si la persona lo pide (la ayuda lo dice). Decidir la pantalla.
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

- [ ] **→ 9b** · **Lo que dejó la guardia de las referencias compartidas (29 nov, Sonnet):** (a) una suite que se salte el gancho a propósito
      (`git -c core.hooksPath=… update-ref`) y haga un avance exacto de `origin/pruebas` pasaría por «otra sesión»; ninguna lo hace y `alrevesRefsAjenas`
      vigila que el corredor ponga el entorno, pero no hay quien lo impida a una suite hostil. (b) Mientras otras copias de trabajo no integren el arreglo,
      su `alrevesSeguro` (código viejo) sigue dejando `/tmp/tolatino-alparar-*` en la máquina compartida (se vio con las sesiones vecinas corriendo
      `textos.cjs`): borrar las viejas a mano tras la integración (`find /tmp -maxdepth 1 -name 'tolatino-alparar-*' -mmin +10 -exec rm -rf {} +`). (c) Los
      ganchos necesitan git ≥ 2.31 (`GIT_CONFIG_COUNT`) y ≥ 2.28 (`reference-transaction`): aquí 2.43; comprobar la del runner en la primera corrida del CI
      (si fuera menor, la guardia no actuaría en silencio: `refs9z` lo diría en rojo). (d) `refs9z` y `alrevesRefsAjenas` sin duración medida en el CI: la
      primera corrida de `main` las corrige al regenerar `reparto-alreves.json`.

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
- [ ] **→ 9b** · **huerf9b salió 42/56 dos veces seguidas sin que se reprodujera (29 nov, Opus, al cerrar la 0254):** en la base propia del encargo,
      justo después de reconstruir el servidor y correr datos9d (18:29 UTC), las vueltas 1 y 2 de la sección 2 no abrieron su pasada (la última pasada
      que leyó la prueba era la de datos9d: «null…; 3 revisadas») y fallaron 14 comprobaciones encadenadas. Después, 56/56 cuatro veces: con el código de
      antes del encargo (e9a7101, exportado aparte) y con el de ahora, una de ellas recién insertada la pasada de datos9d y otra con datos9d → huerf9b
      seguidas. Los archivos que huerf9b carga son los mismos en los dos commits (almacen-huerfanas, medios, fotos-privadas, barrido-uno). Sospecha: la
      condición de «una pasada por hora» (`pasadaAbierta`) con una pasada que el barrido del servidor recién reiniciado dejaba a la vez; mirar si se repite
      en el CI y, si pasa, que la prueba espere o cierre cualquier pasada de otra conexión antes de la vuelta 1.
- [ ] **→ 9q** · **Cobros fuera de sesión 0243: lo que dejó la revisión de Fable (29 nov, de 1abdb63; sube sin esto):** (1, escala, antes de producción) cada verificación pendiente le pregunta a Stripe en cada vuelta del barrido hasta 12 h (`cobro-fuera.ts › cobroDelBanco`, desde `barrerCobrosFuera` y, para el plan, también `planes.ts › cobrarPeriodo`): unas 720 consultas por verificación de días tarde y el doble por una de plan; el barrido va en serie de 50 en 50 por `created_at`, y unos cientos de verificaciones esperando hacen que una vuelta pase del minuto y tapen los reintentos de verdad. Mientras la verificación esté pendiente y viva, mirar Stripe solo cada N minutos (patrón `gateway_checks`/`CADA_MIN` o una marca de última mirada); la hoja, el webhook y `vencerVerificaciones` ya cubren confirmar y vencer. (3) una verificación de 12 h que nace tarde (Stripe sin contestar más de 11 h y luego pide autenticar) vence después de las 23 h de su intención: la intención entra a la consulta y abre `offsession_stuck` sin motivo real (sin riesgo de dinero): acotar sus minutos a lo que le queda a la llave o no alertar con verificación viva. Notas para decidir: el plan del Hogar no bloquea el cambio de tarjeta con una verificación pendiente (la renta sí, desde 0241); y si el plan se cancela o pausa con la hoja abierta y el cliente confirma, Stripe cobra y queda `offsession_unapplied` para el equipo (la hoja podría negarse si el plan ya no lo espera). Hecho en la misma revisión: los comentarios decían que la pantalla de «un día más» reenvía la acción al confirmar (no lo hace y no debe: con otra clave sería otro día) y el guardián `diaMasConToque` ahora lo fija (al revés en `alreves9t8`).
- [ ] **→ 9b** · **0263: lo que dejó la revisión de Fable (30 nov, de 08a32bd; no bloquea):** _(M1) hecho (30 nov, orquestador):_ el guardián `purgaYFusionConIndice` fija también lo que `memoria` le pasa a `memoriaDe` (`aproboParaMi: x.mio` y `memoriaDe(modelos, persona)`), 2 casos al revés (alreves9bpurga 71/71). Queda: (M2) el oráculo de `fotos-memoria-comparar.mjs --cambio persona` es independiente del código pero no de la lectura de la regla (lo escribió el mismo autor): cubre errores de la consulta, no un malentendido de la regla. (M3) la parte «persona» depende de que el plan elija el índice chico de la 0263 y no el de la 0262 con filtro (con 1 M de modelos y ninguna persona lo recorrería en cada subida): dejar ese EXPLAIN como caso fijo de la herramienta, que ya mira qué índices usa el plan. (M4) una parte de seguridad: **Seguridad · S-17** (hecha el 14 dic; en el documento privado del fundador).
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
      _10 dic (E2): 0381, el plan cancelado pierde sus avisos debidos en la misma sentencia; `avisosPlan` decide «¿hay una abierta?» y anota `account_missing` bajo el candado del negocio (sin reabrir). planSinCuentaNoEsDelBanco al día._
- [ ] **→ 9q** · **0253: lo que queda del aviso espaciado (29 nov, Opus; sube sin esto):** (1) la ventana del despliegue y una vuelta atrás: la app
      anterior no mira el turno y sigue reintentando cada minuto (lo dice el `-- compatible:` de la 0253); nada se rompe, solo vuelve el ruido. (2) Mientras
      un aviso de lo aplicado o de la espera no queda, el equipo no lo ve en ningún lado hasta la alerta de las 24 h (la tarea del barrido no sale roja,
      como antes de la 0253; el «cambia la tarjeta» de la 0236 sí la pone roja en cada reintento): decidir si merece una señal antes (Sistema › Tareas o un
      contador en Conciliación). (3) La prueba con la base de la espera creciente es del plan del Hogar (din9t4 (12)); los días tarde de una renta pasan por
      la misma `avisarFallo` (lo mira el guardián `avisoFalloEspaciado`), sin un caso propio con la base.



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
- [ ] **→ 9b** · **Artefactos sin el intento en el nombre (3 dic, revisión del punto 5 de `subir.mjs`):** el reintento de red (`rerun-failed-jobs`)
      vuelve a correr los trabajos rojos con los mismos nombres de artefacto; un intento 2 tras un trabajo que llegó a subir su artefacto choca por
      nombre. No se tocó; mirarlo en el primer reintento real (y, si choca, poner el intento en el nombre del artefacto en ci.yml).

## Repartidor independiente, Envíos y Mandao (decisión AZ, 3 dic) — bloque 9w
_Plan: `docs/diseno/plan/repartidor-envios-mandao.md` (§0 las piezas, §8 los bloques). Una línea por pieza; el destino es el bloque que la
cierra, y la línea dice qué otros bloques la completan. Todo nace en el sandbox con su interruptor apagado de fábrica; en 9w-12 cada línea queda
hecha o apagada por su interruptor con la decisión del fundador._
- [ ] **→ 9b** · **`correrYBuscar` puede tardar ~16 min con la API de GitHub colgada y el cerrojo de `subir.mjs` se da por muerto a los 10 (4 dic, revisión de B):** otra subida podría tomar el cerrojo mientras la primera sigue viva. Arreglo: renovar la huella del cerrojo en cada espera larga o subir el plazo por encima del peor caso medido.
- [ ] **→ 9b** · **Las pruebas locales de `subir.mjs` corren sobre una base sin las migraciones nuevas (4 dic, tanda 9w):** la herramienta levanta la base si está caída, pero no aplica las migraciones pendientes; la primera dirigida de la tanda 9w dio una roja falsa (`relation "driver_profiles" does not exist`). Arreglo: antes de las pruebas locales, correr `pruebas/servir/base.sh` si `schema_migrations` no tiene todas las de `packages/db/migrations/`, y un guardián que lo exija + su al revés (herramientas congeladas por BB salvo rojas).
- [ ] **→ 9w-1** · **Repartidor independiente de To'Latino (§0 #1):** la misma app del Repartidor recibe de los negocios donde la persona es fija y
      de To'Latino como independiente (por entrega + por milla; tarifas del Super Admin); puede ser las dos cosas y prende o apaga de quién recibe.
      Base en 9w-1 (persona, fuentes, términos, tarifas versionadas, cotización del servidor con millas de OSRM); la completan 9w-7 y 9w-8 (app),
      9w-9 (Super Admin › Tarifas) y 9w-10 (invitación con términos en el panel, espera diseño).
- [ ] **→ 9w-2** · **Dinero del independiente (§0 #1):** libro solo inserción, saldo derivado, cuentas Express de personas, cargos y transferencias
      separadas, retener y cobrar por tramo, propina 100 % suya (sin comisión ni cargo), pago del lunes, «Cobrar ahora», pago fallido, pausa con
      motivo y conciliación. Necesita Paquete AZ #3 (Stripe: Instant Payouts y formularios de impuestos) para lo real; el simulador alcanza para
      construir. Preguntas A-59 y C-13 a C-16.
- [ ] **→ 9w-10** · **Envíos (§0 #2):** cualquier negocio (también el que no hace delivery) manda algo a un cliente, lo recoge o hace ida y vuelta;
      tramos, códigos y pruebas por tramo, link de la otra persona (solo hash, vence, una acción, atado al primer dispositivo), prohibidos y valor
      declarado en el servidor. Base hecha en 9w-3 (migración 0270, `apps/web/lib/reparto-envios.ts`, e2e `env9w3`, al revés
      `alrevesTramos`); el despacho ya está (9w-4, migración 0271, `lib/repartidor-ofertas.ts`); lo completa 9w-10 (panel del negocio, **espera
      diseño**). Pregunta A-57.
- [ ] **→ 9w-7** · **«Llamar» en la app del repartidor (9w-6):** el botón en el detalle del tramo con `GET /api/llamada?tramo=` (a quién puede
      llamar; vacío = sin botón) y `POST /api/llamada` (`{ tramo, a }` → solo el número de To'Latino y hasta cuándo vale: la app abre el marcador con
      ESE número). Sin componente propio en el sistema de diseño para «Llamar con número oculto»: preguntar antes de inventarlo. En el sandbox, la
      llamada se prueba con `POST /api/llamada/simulador` (marca desde el teléfono de la cuenta; `?contesta=no`, `?segundos=`).
- [ ] **→ 9w-11** · **«Llamar» desde el link de la otra persona y en la app de quien pide el Mandao (9w-6):** `pedirLlamadaDesdeLink(token,
      dispositivo, tramo)` ya está en `lib/llamada.ts`; falta su ruta (POST con el token y el dispositivo del link, mismo origen, límite por IP) y el
      botón en el link y en la app de quien pide (con `POST /api/llamada`).
  - Parcial (5 dic, 9w-12c): lo hecho la acción `lkLlamar` y los botones en el link y en la app de quien pide ya estaban en 9w-11 · falta: el límite por IP (ver la línea nueva del límite por IP de links).
- [ ] **→ 9w-10** · **Decisión del fundador, ciudad en «beta» y tarifas (9w-9):** la pantalla deja editar la tarifa de una ciudad `on` o `beta` (en beta ya entran sus invitados y la tarifa
      se afina antes de abrir) y no la de `soon` ni `off`. Si prefiere que solo se edite al abrir, es una línea en `nuevaTarifa` y en `tarifaParaEditar`.
- [ ] **→ 9w-10** · **Decisión del fundador: montos en cero y margen negativo en Tarifas (revisión de Opus M6, 9w-9):** hoy se aceptan `floor_cents` = 0 (el repartidor puede ganar $0) y una tarifa con la que
      To'Latino pierde en cada viaje. Propuesta: piso mayor que cero en `floor_cents` y una confirmación extra al guardar cuando el simulador diga «PIERDE». Espera la decisión (REVISION).
- [ ] **→ 9w-12** · **Telnyx Voice real (Paquete AZ #1, 9w-6):** en la cuenta de Telnyx, una aplicación de Call Control con el webhook
      `https://<dominio>/api/llamada/telnyx` y el número de To'Latino (el mismo `TELNYX_FROM` del SMS) asignado a ella para voz; su ID en Integraciones
      › Llaves (`telnyx_voz_app`: sin él la voz sigue apagada aunque estén las llaves del SMS; el Paquete 9-1 de Telnyx no la exige hoy porque el SMS
      no la necesita: sumarla a la lista de la voz cuando se encienda); la excepción del
      cortafuegos de Cloudflare para `/api/llamada/telnyx` (decisión en REVISION); medir el costo real por minuto y del número y ajustarlo en
      Configuración; una llamada real de punta a punta (contestada, no contestada y sin intento) antes de encender el interruptor.
- [ ] **→ 9w-12** · **Telnyx: el perfil de salida de la voz solo EE. UU. (revisión 9w-6):** en la cuenta de Telnyx, el «Outbound Voice Profile» de la
      aplicación de Call Control con destinos SOLO de EE. UU. (sin el Caribe, Canadá, internacional ni números de tarifa especial) y un tope de gasto
      diario. El servidor ya solo puentea a EE. UU. continental (lista blanca de `lib/llamada-puente.ts`, guardián `llamadaSoloEEUU`); el perfil es la
      segunda llave, del lado de Telnyx. Comprobarlo con una llamada real a un número del Caribe (tiene que rechazarse).
- [ ] **→ 9w-12** · **Papeles del independiente (§0 #5):** licencia y seguro del carro con vencimiento (aviso a 30, 7 y 1 día; pausa sola al vencer),
      verificación de antecedentes (servicio pagado nuevo; recomendado Checkr) con aviso FCRA por separado, consentimiento y decisión adversa en
      dos pasos; nada sensible se guarda en To'Latino. Base hecha en 9w-5 (migración 0272, `apps/web/lib/repartidor-papeles.ts` y
      `antecedentes-proveedor.ts` con el simulador, e2e `pap9w5`, al revés `alrevesPapeles`); la completan 9w-4 (el despacho llama a
      `driver_papeles_vigentes`), 9w-8 y 9w-9 (pantallas) y 9w-12 (el servicio real con el Paquete AZ #2). Preguntas A-54, A-55 y A-61.
- [ ] **→ 9w-12** · **El servicio de antecedentes de verdad (9w-5, Paquete AZ #2):** el adaptador de Checkr en `lib/antecedentes-proveedor.ts`
      (candidato e invitación con llave de idempotencia `bgc-<verificación>`, el aviso previo y el final por su API de decisión adversa, con la copia
      del reporte y el resumen de derechos), la llave en el llavero de proveedores, el secreto del webhook (`X-Checkr-Signature`), la regla de
      Cloudflare que no desafía `/api/repartidor/antecedentes/webhook` y el modo «checkr» con su candado. Hoy en producción la verificación queda
      apagada (nadie la puede pedir) y el simulador no existe.
- [ ] **→ 9w-10** · **Pantallas del alta del independiente (9w-5 sin pantallas, sin diseño; 9w-8 solo dejó el estado):** Cuenta › Documentos de 9w-8 **muestra**
      el estado de cada papel y de los antecedentes (`misPapeles`), sin subir ni cambiar nada (dice «escribe a soporte»). Falta, cuando exista el diseño
      (§6.1): subir con tipo y fecha de vencimiento (`guardarDocumento`, `POST /api/repartidor/documento`, probado hoy solo por su lib), «Ver» por su
      enlace firmado (`enlaceDocumento`), el aviso de antecedentes en su pantalla propia con «Acepto» (`avisoAntecedentes`, `consentirAntecedentes`,
      `pedirAntecedentes`), abrir la página del proveedor y, en el sandbox, el botón del simulador (`POST /api/repartidor/antecedentes/simulador`),
      el alta misma del independiente (primera vez) y la ayuda `docs/ayuda/repartidor-documentos-y-antecedentes.md` (ES/EN), con prueba de
      navegador de la subida y capturas a 390 y 1360.
      _10 dic (W1): A5b con los papeles de verdad y el botón del simulador de antecedentes en pantalla (solo pruebas); sigue abierta por las piezas que faltan en el sistema de diseño (línea de 9w-7)._
- [ ] **→ 9w-12** · **Pregunta A-54 al abogado: los días hábiles y los feriados (revisión 9w-5):** `dias_habiles_despues` (0272) cuenta de lunes a
      viernes y no descuenta feriados. Si el abogado dice que sí, la tabla de feriados por ciudad entra en la espera de la decisión adversa.
- [ ] **→ 9u** · **`sub9t2` y `msg9t` fallan en local leyendo las variantes por el puerto web de Garage (9 dic, integración s1+s2):** devuelve 404 incluso para la maestra; no es de s1 ni de s2. Verificar que pasan en la dirigida del CI.
- [ ] **→ 9w-12** · **Abogado y contador del bloque 9w:** las preguntas A-52 a A-61 (`docs/legal/para-el-abogado.md`) y C-13 a C-16
      (`para-el-contador.md`), sumadas al Paquete 9-2 (`docs/PAQUETE-TERCEROS.md` §13, Paquete AZ #4). Sin las respuestas de A-52 (figura del
      independiente) y A-53 (seguro) no se encienden independientes en producción (plan §10 #5). 9w-12 aplica las respuestas.
- [ ] **→ 9w-10** · **Diseños que faltan del bloque 9w (plan §6.4, Paquete AZ #7):** el panel del negocio (crear y seguir Envíos, invitación con
      términos, «si no hay repartidor») y el alta del independiente no tienen diseño entregado: no se inventan (regla 7); el servidor y la base se
      construyen completos sin ellas.
- [ ] **→ 9w-2** · **Dinero de cada tramo (9w-3 lo dejó listo):** los tramos tienen id estable (`delivery_legs.id`) y su cotización atada
      (`delivery_legs.quote_id`, la única escritura en `delivery_quotes`); 9w-2 cuelga de ahí retener, cobrar y pagar por tramo, el cobro del
      trabajo del negocio en el link («Arreglo $18») y quién paga (negocio o cliente). Hoy el envío no mueve dinero.
- [ ] **→ 9w-10** · **Pantallas de Envíos y Mandao:** el servidor (`lib/reparto-envios.ts`) y la base están; faltan el panel del negocio, la vista
      del link y la del repartidor (espera diseño, regla 7). Cuando haya pantalla, prueba de navegador con capturas a 390 y 1360.
      _10 dic (W2): la parte de Envíos del negocio hecha (ver las líneas de «nadie tomó», despacho, Llamar y términos; Compartir el seguimiento con su aviso). Sigue abierta por Mandao y por «Nuevo envío» con fotos (dinero)._
- [ ] **→ 9w-12** · **Consultar a Stripe pasadas 23 h y «a mano» (9w-2):** las devoluciones de tramo (`leg_charge_refunds`), las reversiones
      (`driver_payout_reversals`) y las transferencias de pago (`ejecutarPago`) ya no se reenvían solas pasadas 23 h (Stripe olvida la llave a las
      24 h): llega la alerta (devolución atascada, sin saldo para revertir, transferencia sin respuesta) y hoy se mira en Stripe. Falta lo de 9t7:
      la consulta por `tl_intencion` (buscar la devolución, la reversión y la transferencia en Stripe y cerrarlas solas) y el «a mano» con nota en
      el Super Admin. Las devoluciones de tramo usan la llave `dev-…`: `buscarDevolucion` (REF_DEV) tiene que reconocerla. — parcial 9w-12j2 (5 dic): sección «Esperan a Stripe» en Repartidores › Pagos y costos con «Preguntar a Stripe ahora» y «Resolver a mano»; falta: «a mano» del pago al repartidor (decisión del fundador, REVISION).
  - Parcial (5 dic, 9w-12a): lo hecho la consulta por `tl_intencion` de devoluciones de tramo, reversiones y pagos (transferencia y payout), «Preguntar a Stripe ahora» y «Resolver a mano» con nota para devolución y reversión (desde Planes › Ingresos › alertas), y REF_DEV con las llaves `dev-…` · falta: «a mano» para el pago a repartidor mismo (decisión del fundador, ver REVISION) y esas acciones dentro de la pantalla de Pagos a repartidores.
- [ ] **→ 9w-12** · **Pedido de un negocio con repartidor independiente (9w-2; 9w-4 no lo toma):** 9w-2 cobra los tramos de To'Latino (Envíos y
      Mandao) y no tocó el cobro de los pedidos de un negocio. 9w-4 (0271) despacha por TRAMOS (Envíos y Mandao, a fijos o independientes) y deja la
      oferta de 0144 (comida y mercado, `delivery_offers.leg_id` nulo) solo para el equipo del negocio: un pedido de comida o del mercado todavía NO va
      a un independiente. Para que vaya falta decidir (plan §10 #1 y #2) quién paga el viaje (el negocio, el cliente o los dos), cómo entra al libro y
      la propina de un fijo, y construirlo sobre tramos (un pedido = un tramo del negocio a la puerta, con la ruta, el código y las pruebas de 9n
      rehechos sobre `delivery_legs`, que es lo que 9w-7 hace en la app del repartidor). Hasta entonces `repartidor_ocupado` ya cuenta esos pedidos
      (una persona no lleva un tramo y un pedido a la vez).
- [ ] **→ 9w-12** · **Paquete AZ #3 (Stripe real del repartidor, 9w-2):** Express para personas, Instant Payouts y formularios de impuestos (1099)
      encendidos en la cuenta de Stripe; la prueba de contrato de `abrirCuentaRepartidor`, `transferir` y `revertirTransferencia` contra stripe-mock
      corre en el CI (no aquí). Hasta entonces el simulador.
- [ ] **→ 9w-5** · **El seguro vencido de verdad en el despacho (9w-4):** el despacho solo pregunta `driver_puede_recibir_indep` (0271), que llama a
      `driver_indep_requisitos` (el hueco de 0268, hoy «no» para todos). 0272 (9w-5) la redefine con `driver_papeles_vigentes` (documentos vigentes y
      antecedentes «clear») y la cuenta de cobro, y crea el interruptor `reparto.independientes`; al juntar las ramas, `alrevesDespacho` A5 (hoy simula el seguro vencido sustituyendo esa función dentro de su transacción, con
      `tl.prueba_sin_papeles`) tiene que correr también con un documento vencido de verdad, y el guardián `independienteConPapeles` gana la lista de
      lo que 9w-5 exige.
- [ ] **→ 9w-11** · **Lo programado avisa también a la otra persona (9w-4):** cuando un Mandao o Envío programado empieza a buscar (`despacho_programados`,
      `despacho_programado_min` antes de su ventana) y cuando «nadie lo tomó», hoy se avisa a quien pidió (`env_buscando`, `env_nadie`) y al negocio
      (`biz_env_nadie`); a la otra persona (por su link y, si hace falta, SMS) no. Va con su flujo (9w-11). El enlace de esos avisos es `/avisos` hasta
      que existan las pantallas de Envíos y Mandao (9w-10, 9w-11).
- [ ] **→ 9w-10** · **Reasignar sin destino (revisión de 9w-4):** `reasignarTramo` sin destino sobre un tramo `offered` o `searching` no hace nada y
      devuelve «hecho». Que diga «ya está buscando» (o cierre la oferta y vuelva a ofrecer) con su caso al revés.
- [x] **→ 9w-10** · **Seguridad · S-18** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). — **✓ (14 dic):** cerrado; la fecha y el commit, en el documento privado del fundador.
- [ ] **→ 9w-10** · **Reasignar del negocio sin `txAuditada` (revisión de 9w-4):** el equipo de To'Latino reasigna con su auditoría; el negocio, desde
      su panel, todavía no deja su línea en la auditoría del panel. Con la pantalla de 9w-10, `txAuditada` como el resto del panel.
- [ ] **→ 9w-10** · **El ritmo real de las rondas (revisión de 9w-4):** el barrido corre cada minuto; una oferta de 40 s que vence espera hasta el
      próximo barrido para pasar al siguiente (~60 s por ronda). Medir y decidir (fundador) si la ronda siguiente sale al vencer (un aviso diferido).
- [ ] **→ 9w-10** · **«Ya está listo» abre la vuelta antes de retener (revisión de 9w-4):** `shipments_listo_abre_vuelta` pone la vuelta a buscar
      aunque su dinero no esté retenido; a independientes no se le ofrece sin retener (la fase espera), pero queda «buscando». Retener al marcar «Ya
      está listo» (9w-10) o abrirla solo con lo retenido.
- [ ] **→ 9w-10** · **La incidencia del repartidor que ya no puede (revisión de 9w-4):** si lo banean o suspenden con el paquete en la mano, queda una
      incidencia abierta (una por envío, `delivery_incidents_una`). Si soporte la cierra sin mover el tramo, la red del barrido abre otra en la
      siguiente vuelta: cerrar la incidencia exige mover el tramo (entregado, devuelto o cancelado) en la pantalla de soporte.
- [ ] **→ 9w-11** · **Programado sin retención (revisión de 9w-4):** un Mandao programado que empieza a buscar sin su dinero retenido y se agota
      avisa «nadie lo tomó» como si se hubiera soltado algo (no había nada retenido). Con el flujo de pago de 9w-11, retener antes de abrir la
      búsqueda y el aviso que corresponda.
- [ ] **→ 9w-11** · **«Nadie lo tomó» y el proceso que se cae (revisión de 9w-4):** el aviso sale después de soltar el dinero; si el proceso muere
      entre `despacho_agotar` y el aviso de un tramo sin nada retenido, no se vuelve a avisar (lo retenido sí se reintenta, y avisa al soltarse).
      Un aviso pendiente en la base (`notify_after`) lo cerraría.
- [ ] **→ 9w-12** · **Seguridad · S-11** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). — **Hecha el 14 dic** la parte del servidor (tope global y solo destinos de EE. UU. validados). Faltan las dos líneas de abajo.
- [x] **→ 9w-12** · **Seguridad · S-11 (resto 1, hecho el 14 dic, tanda 5):** el botón de llamar solo aparece si el destino se puede llamar (la pantalla pregunta al servidor; nunca ofrece una llamada que el servidor va a negar).
- [x] **→ 9w-12** · **Seguridad · S-11 (resto 2a, hecho el 14 dic, tanda 6):** el aviso de privacidad dice cuánto guarda Telnyx el registro de cada llamada (90 días según su página de manejo de datos, leída por buscador porque telnyx.com no abre desde el entorno; queda [pendiente] para el abogado, A-58) y qué guarda To'Latino.
- [ ] **→ 9w-12** · **Seguridad · S-11 (resto 2b):** la cuenta de Telnyx queda con sus 5 pasos (PAQUETE-TERCEROS, sección 2); paso del fundador antes de encender la voz real.

- [ ] **→ 9b** · **Lo que dejó la revisión de 9w-9 (4 dic, Opus; detalle en el informe 9w9-revision2):** (1) dos casos dudosos del patrón
      «`return no(` después de escribir dentro de tx()»: `reservas.ts` › `rsvRetener` (si la hora nueva falla, la persona pierde la mesa retenida) y
      `vecinos.ts` › `bienvenida` (la ciudad queda guardada aunque la zona falle y otra ciudad se atasca); (2) el guardián `sinRetornoTrasEscribir`
      ata cada bloque a la última función exportada: no ve un tx en una función privada, un segundo tx en una función de la lista, escrituras por
      helpers ni salidas de error que no sean `return no(`; (3) `pruebaSinDesempate` no ve `created_at desc limit 1` (33 en pruebas/), otras
      columnas que empatan ni apps/; (4) `trianguloReparto` aún acepta `ok(x === x, …)` y un interruptor solo nombrado; (5) la línea final del
      resumen del arnés no dice «CORTADA».
- [ ] **→ 9w-12** · **Retirar una verificación con el proveedor real (9w-9c):** `retirarAntecedentes` cambia el estado en la base; con el servicio real,
      cancelar la invitación o el reporte en el adaptador. Avisar a la persona (plantilla ES/EN) y decidir qué dice su Cuenta › Documentos de una «cancelada».
      _9w-12d (5 dic): hecho el retiro contra el simulador (cancela primero, llave `ret-`), la plantilla ES/EN y «Cancelada» en Cuenta › Documentos. Queda: el adaptador real (Paquete AZ #2) y el botón «Retirar» en Confianza › Antecedentes (→ 9w-10, pieza de diseño)._
- [ ] **→ 9w-10** · **Pantallas que faltan del admin del reparto (9w-9b; sin pieza de diseño, no se inventaron):** el 360° con `indep` (estado y motivo ya
      enmascarado) y el botón «Retirar la verificación» (Confianza › aprobar, con motivo); elegir el repartidor destino al reasignar; la lista de
      documentos por persona; un buscador de envíos por negocio o estado; reintentar un pago fallido.
      _10 dic (W4): hecho «Retirar la verificación» (Confianza › Antecedentes y 360°: motivo 3–300, permiso conf:retirar, auditoría en la misma transacción, nunca sobre su persona; adm9w9b). Sigue abierta por: reintentar un pago fallido (decisión y dueño de repartidor-dinero.ts) y reasignar eligiendo el repartidor destino (repartidor-ofertas.ts)._

- [ ] **→ 9w-12** · **Mandao: la tarjeta guardada en Stripe (9w-11s):** adjuntar el método de pago al cliente (pm attach) para los cobros fuera de
      sesión (cancelación con cargo, propina de después, cobro de «que la ponga ella»); hoy probado contra el simulador.
      _10 dic (E2): `modo-prueba.cjs` sección 5 escrita (la tarjeta queda adjunta a su cliente y cobra fuera de sesión; el al revés exige el código de Stripe); corre con la línea «Stripe modo prueba real en el sandbox»._
  - Parcial (5 dic, 9w-12c): lo hecho `pedirMandao` exige el método de pago, el cobro usa `setup_future_usage` y `off_session`, y la pantalla guarda la tarjeta · falta: probarlo contra Stripe en modo de prueba (faltan las llaves).
- [ ] **→ 9w-10** · **Mandao sin pieza de diseño (9w-11p; no se inventaron):** mapa del seguimiento (y la ruta en vivo de un tramo), chat con el
      repartidor (hoy solo «Llamar»), «déjenlo en la puerta» en el link, pago por el link del cliente de un Envío de negocio y la entrada a /mandao desde
      el inicio.

- [ ] **→ 9w-12** · **El link del Mandao y las vistas previas (revisión de 9w-11p):** el link se ata al primer aparato que lo abre; una vista previa de
      iMessage o WhatsApp podría gastarlo antes que la persona. Probar en teléfonos reales y, si pasa, no atar con un GET de vista previa.
  - Parcial (5 dic, 9w-12c): lo hecho la página solo mira y el link se ata con un POST con la página visible; la e2e comprueba que sin JS el link sigue libre · falta: probarlo en teléfonos reales (iMessage puede correr JS).
- [ ] **→ 9w-10** · **Ícono «repetir» (9w-11p):** «Cada semana» usa el glifo ↻ porque el sistema de diseño no tiene el ícono; pedir la pieza.

## Confirmación programada del 3 dic (47199074230) — encargo «noche» (4 dic), lo que quedó anotado
La causa común de casi todas sus rojas en iPhone SE y iPad: la ruta de `pruebas/lib/sin-internet-precarga.cjs` en WebKit (interceptaba todo,
apagaba la caché y cortaba ~1 de cada 10 cuerpos multipart: «[subida] sin archivo»). Ya no hay ruta en WebKit (proxy local por navegador,
guardián `pruebasSinFotosDeInternet` y su al revés). Lo que queda:
- [ ] **→ 9b** · **Rutas propias de las pruebas en WebKit:** app8a, app8e, cat9n2, dlvsrv, dm9t, expeq9t, fich8i, llave8d, mapa, merc9n, nav9t,
      rev9u2, tarAK, wal8g y `negocio-nuevo.cjs` ponen su propio `route()`. En WebKit esa ruta tiene el mismo efecto que tenía la precarga (todo
      pasa por ella, sin caché, y una subida multipart puede llegar cortada). Pasar cada una a lo que no intercepta (servidor simulado o el proxy
      de la precarga) y dejar un guardián que no deje `route()` en una prueba que corre en los anchos de WebKit y sube archivos.
- [ ] **→ 9b** · **fetch de las pruebas reusa la conexión que el servidor está cerrando (keep-alive de 5 s):** sale «other side closed»
      (`UND_ERR_SOCKET`) antes de mandar. avi9l y compa7h (el barrido) lo repiten una vez, cada una por su cuenta. Falta el arreglo de la clase en
      `pruebas/lib/entorno.cjs` (un despachador con keep-alive por debajo del del servidor para todo fetch de las pruebas) con su guardián y su al
      revés, y quitar los dos reintentos locales.
- [ ] **→ 9b** · **Pruebas que no aguantan su propio reintento:** com5d cayó en la segunda vuelta porque la marca «red» del primer intento tenía
      segundos y el barrido marca una vez por persona y minuto; y a la tercera vuelta en la misma base, el tope de fotos por hora de cuenta nueva
      contestaba 429 (arreglados los dos: espera a que salga del minuto y deja fuera de la ventana lo que sus vecinos subieron; ayu4m y sop7b
      llevan lo mismo para sus topes de fotos por hora). Revisar por clase
      las pruebas que miden «algo nuevo después de T0» sobre una regla con ventana (una marca por minuto, un tope por hora) y que `--reintentar`
      puede repetir en segundos.
- [ ] **→ 9b** · **`(await vis(x)).accion(` sin esperar a que se pinte:** `vis()` devuelve null si el elemento aún no está, y la prueba cae
      con «Cannot read properties of null» en vez de esperar (veh4y y pro4l2 en el iPad, arreglados con `espera`/`verV`). Son 256 usos en 121
      archivos: un guardián que los prohíba todos hoy no se puede cumplir; pasar `vis()` a esperar (o a fallar con el nombre de lo que no apareció)
      en `pruebas/lib` y medir en una corrida completa.
- [ ] **→ 9b** · **fich8i en iPhone SE (`networkidle` sin llegar, línea 91):** con la precarga nueva pasa aquí 2 de 2; no se pudo probar que la
      causa fuera la ruta de la precarga. Si vuelve a caer en una confirmación, cambiar esa espera por la del elemento que la prueba necesita.

- [ ] **→ 9w-10** · **Piezas del sistema de diseño que la app del repartidor (9w-7) no tiene y no se inventaron:** el mapa de la ruta con la parada,
      el anillo de la cuenta regresiva de la oferta (hoy es la banda «Quedan N s para aceptar»), el teclado grande de 4 números para el código y el
      conmutador de turno con su estado (hoy son una fila con interruptor y los botones Conectarme/Desconectarme). Cuando existan, se cambian en
      `turno-bloques.ts` sin tocar el servidor. Además: la oferta no trae los minutos estimados (`OfertaTramo` no los da; no se mostró ninguno).
- [ ] **→ 9w-10** · **El fijo sin lo acordado ve una oferta sin monto (revisión de 9w-7, M2b; decisión de producto):** si el negocio no fijó
      `driver_terms.pay_per_delivery_cents`, la oferta dice «Lo acordado con tu negocio» en vez de una cifra, y «Entregado» igual. Lo más seguro
      (no inventar un monto) es lo de hoy; falta decidir si el panel del negocio exige el pago por entrega al invitar a un fijo, y su caso al revés.
      (9w-8 lo dejó así: Ganancias del fijo muestra «acordado $X por entrega» solo si el negocio lo fijó; si no, no inventa un monto.)
- [ ] **→ 9w-12** · **«Ganaste» del independiente: lo que 9w-8 conectó y lo que falta (revisión de Fable a 9w-7b):** 9w-8 llama `asentarEntrega` desde
      `repTramoPaso` tras «Entregado» o «Devuelto»: el viaje con un cobro CAPTURADO ya asienta en el libro y la pantalla dice «Ganaste $…» (`dlv9w8`,
      paso 4). Lo que NO se conectó porque es lógica nueva de dinero (decisión de dueño, no se escribió): (a) **capturar el cobro del tramo al
      «Recogí»** (`asentarCobros`): hoy nadie lo crea al recoger, así que un viaje sin cobro capturado sigue «Por confirmar»; (b) **crear el cobro
      `return` al devolver**; (c) ~~un barrido que asiente los tramos entregados cuyo asiento falló o se perdió~~ (hecho en la segunda revisión de
      9w-8: `capturasTramoAlLibro`; lo que no cubre, abajo); (d) decidir si `partially_refunded` y un `clawback` cambian lo que se muestra; y un caso
      de punta a punta que cuadre a $0.00 (entrega, vuelta, propina) cuando existan (a) y (b). — parcial 9w-12j2 (5 dic): (a) y (b) comprobados ya hechos (mdo9w11s §3, din9w12h1 §1) y el cuadre a $0.00 en din9w12j2 §5; falta: (d) cómo se muestran partially_refunded y clawback (decisión del fundador).
  - Parcial (5 dic, 9w-12f): lo hecho la pantalla de Ganancias con «Acordado» calculado en el servidor al momento de entregar, y la ayuda · falta: la captura del cargo del tramo al «Recogí», el cargo `return` al devolver y el caso de punta a punta que cuadre a $0.00; (d) sigue por decidir.
- [ ] **→ 9w-12** · **Lo que la red del barrido de 9w-8 no cubre (segunda y tercera revisión):** ~~(a) la propina RETENIDA de un tramo entregado que nunca se
      intentó cobrar~~ (hecho, revisión 3, M1: el barrido la cobra y la asienta a los 5 minutos, paso 1b de `capturasTramoAlLibro`, y la alerta
      `asiento-tramo:` ya no se cierra mientras quede una propina retenida; `asentarYCerrar`, al revés en `alreves9w8`, caso E de dlv9w8 7b). (a2) Si al tramo
      no le queda un cobro `leg` capturado (sin repartidor que cobrar), la propina sigue retenida y la alerta abierta: falta decidir a quién va. (b) Una
      captura «sin respuesta» que nunca sale se reintenta para siempre sin alerta propia (es de 9w-2). (c) Lo capturado hace más de 14 días sin asiento (la
      ventana de la red) solo lo ve `driver_libro_cuadra`, que no compara cobros con el libro. (d) `asentarEntrega` cobra la propina en Stripe dentro de la
      respuesta del toque; pasarlo al barrido o a segundo plano.
      _9w-12b (5 dic): hecho lo del despacho; (a2) a quién va la propina retenida de un tramo sin cobro es decisión del fundador (REVISION); (b), (c) y (d) viven en `repartidor-dinero.ts` → 9w-12a._ — parcial 9w-12j2 (5 dic): (b) capturas sin respuesta con tope de 5 y alerta, (c) alerta asiento-viejo, (d) asiento antes de contestar y propina con after(); falta: (a2) a quién va la propina sin viaje cobrado (decisión del fundador; hoy queda retenida con alerta propina-sin-viaje).
- [ ] **→ 9w-10** · **El interruptor de las fuentes y su prueba (revisión 3 de 9w-8, m5 y m6):** (m5) un refresco ajeno que llegue con datos de antes de la
      escritura, justo al terminar la acción, puede mostrar un instante el valor viejo (el siguiente lo corrige): llevar una versión del turno y no aplicar
      uno más viejo que lo escrito. (m6) dlv9w7 cuenta como petición del interruptor cualquier acción `(texto, booleano)` de `/repartidor` (p. ej.
      `repTerminos`); en ese paso no se dispara otra, pero filtrar por el id de la acción (`next-action`) la haría exacta.
- [ ] **→ 9w-10** · **Pruebas al revés que siembran en una definición vieja: lo que `alrevesSinDefinicionVieja` aún no ve (segunda revisión de 9w-8):**
      tres casos de `alrevesLibro` sembraban en la 0269 lo que hoy define la 0274 (`driver_payouts_antes`), salían «no cazado» y nadie lo vio porque el
      guardián no leía la forma `[guardián, 'qué', ARCHIVO, …]`; y `pagoRepartidorUnaVez` leía la 0269 a mano (no la última). Hecho: los casos apuntan a la
      0274, el guardián lee esa forma (caso en `alrevesAlrevesDefinicionVieja`, 6/6) y `pagoRepartidorUnaVez` lee `ultimaFn`. **Falta:** `leeUltima` solo
      reconoce el nombre de la función escrito literal en el guardián; los que lo arman (`ultimaFn(\`${tb}_antes\`)`, p. ej. `libroRepartidorSoloInsercion`)
      quedan fuera, y otros guardianes pueden seguir leyendo una migración a mano con `readFileSync(MIG + "/NNNN…")` donde la función ya se redefinió. Dar al
      guardián los nombres armados con plantilla (expandir las listas de `for`) y un guardián para `readFileSync` de una migración con una función redefinida.
- [ ] **→ 9w-10** · **Llave del intento tras un pago fallido y «Entregado» del fijo (menores de la revisión de Opus):** la llave del intento de «Cobrar
      ahora» ya se renueva tras un pago `failed` (M4); falta: sin cuenta y con saldo $0 Ganancias no enseña «Conectar» (M6) y la prueba de punta a punta de
      «Devuelto» con asiento y de dos pestañas con tokens distintos (M8).
- [ ] **→ 9w-10** · **El pago del fijo se lee con los términos VIGENTES (revisión de Fable a 9w-7b, 4):** un viaje viejo abierto con `?v=` cambia de
      monto si el negocio cambia lo acordado, o pasa a «Lo acordado con tu negocio» si los termina (la oferta usa el mismo criterio). Guardar el monto
      acordado en el tramo al aceptar, o leer los términos vigentes a la hora de la entrega.
- [ ] **→ 9w-10** · **El fijo en «Devuelto» ve «Ganaste $<lo acordado>» (segunda revisión de Fable a 9w-7b):** `PAGO_DEL_VIAJE` le da `PAGO_SQL`
      (lo acordado POR ENTREGA) en cualquier estado, también `returned`. Nadie decidió qué paga el negocio por una vuelta: decidirlo y, mientras
      tanto, que el fijo devuelto vea «Lo acordado con tu negocio» sin cifra. dlv9w7 solo prueba la vuelta con la independiente.
- [ ] **→ 9w-10** · **Piezas que 9w-8 no tiene en el sistema de diseño y no inventó:** subir un documento y su fecha de vencimiento, el aviso de
      antecedentes con «Acepto», el alta del independiente (§6.1: no hay diseño), elegir el monto de «Cobrar ahora» (hoy cobra el máximo que alcanza;
      el servidor ya acepta cualquier monto válido) y los impuestos (1099) del independiente.
- [ ] **→ 9w-10** · **La vuelta al origen de un Envío se cobra a quien paga (resto de la línea anterior, 9w-12h1):** 9w-12h1 lo hizo solo en el Mandao; en un Envío de negocio la vuelta no se cobra hasta 9w-10 (REVISION 5 dic, tercera parte, decisión 2). Mismo camino (`return_pay` al «Nadie recibe», cobro al «Devuelto»), con su al revés.
- [ ] **→ 9w-10** · **Envíos del negocio, lo que quedó fuera de W2 (10 dic):** (1) «Nuevo envío» con fotos desde el panel (cotizar y cobrar: dinero, Opus); (2) el costo por milla en «Si no hay repartidor» (falta su función en `reparto-tarifas.ts`; hoy una nota sin cifras por `cotizacionManda`); (3) avisar a quien pagó cuando el negocio cancela (hoy auditoría y mensaje en pantalla); (4) «Entrégalo tú» y «Cámbialo a recoger» para Envíos (no están en la galería aprobada); (5) el mensaje fijo de un Envío le llega al negocio (≈6221, sin investigar).
- [ ] **→ 9w-10** · **Auditoría después del hecho en el panel del reparto (revisión de W2, 10 dic):** `repProponer` (acciones-repartidores.ts) y `cancelarEnvio` con repartidor en camino escriben su auditoría en una transacción aparte, después de guardar; llevarla a la misma transacción (la firma de `proponerTerminos` es de W5).
- [ ] **→ 9w-10** · **Panel › Cobros: lo que costaron los Envíos y los independientes (plan §6.3):** `app/panel/Cobros.tsx` no lo lee. Espera diseño.
- [x] **→ 9w-12** · **Seguridad · S-10** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). — **✓ (14 dic):** cerrado; la fecha y el commit, en el documento privado del fundador. Lo que queda, en DESPUES (DA-28).
- [x] **→ después de abrir (DA-28)** · **Seguridad · S-10 · Las señales de ubicación siguen a quien las tuvo (14 dic, revisión de Sonnet de S-10):** si una entrega se reasigna, decidir si la prueba la pide la entrega o solo quien tuvo las señales.
- [ ] **→ 9w-10** · **La geocerca no aplica al repartidor fijo de un negocio (9w-12i1):** el repartidor fijo no pasa por la geocerca de 200 m / 120 s; decidir si le toca con el panel de Envíos.
- [ ] **→ 9w-12** · **El mensaje fijo de un Envío de negocio le llega al negocio (9w-12j4):** no a quien recibe (no tiene la app; sin SMS por costo y privacidad): decisión en REVISION.
- [ ] **→ 9w-12** · **Lo que no corrió fuera del CI en el cierre del reparto (9w-12a):** la prueba de contrato de Stripe (`scripts/contrato-stripe/prueba.cjs`,
      con `buscarPayout` y `buscarDevolucion`) necesita stripe-mock y corre en el CI; `nota9u2` (navegador) tampoco corrió. Además, en la base de pruebas la FK de
      `leg_charges` y `driver_ledger` queda sin validar por huérfanos viejos; en producción se valida en la migración 0278.
- [ ] **→ 9b** · **El deshacer de una prueba que se guarda (`pruebas/lib/deshacer-base.cjs`, dlv9w7) necesita la base para ella sola (segunda
      revisión de Fable a 9w-7b):** borra o devuelve TODO lo escrito desde su foto, sea de quien sea. En el CI lo es (una base por parte, una prueba a
      la vez). Hoy se niega antes de empezar si otra prueba que se deshace ya tiene la base (candado) o si otra conexión tiene una transacción que
      escribe abierta, y lo dice al deshacer; lo que NO ve: otro que escribe y confirma entre medias (`correr.mjs --paralelo` sobre una base, cuya
      ayuda dice «los dos carriles no se pisan»; dos corridas a la vez; alguien usando el servidor de desarrollo de esa base). Falta: que el corredor
      no ponga en `--paralelo` una prueba que se deshace (y corregir su ayuda), y que el tope de tiempo del corredor (SIGKILL directo) deje la base
      marcada para deshacerla al empezar la siguiente (como `base-rota.cjs`). Tampoco se devuelven secuencias, vistas materializadas (2) ni una tabla
      creada después de la foto.
      Y dos bordes más (revisión de Opus, tercera vuelta): (a) dos filas previas que INTERCAMBIAN un valor único: devolver la primera choca con la
      segunda, el deshacer se revierte entero y `cerrar()` falla en rojo con la base sucia (arreglo: devolver en dos pasadas o reintentar las que
      chocan); (b) el trabajo en segundo plano del servidor (`after()`, una subida en vuelo) que confirma DESPUÉS de la comparación queda en la base
      sin aviso (durante el deshacer, la comparación lo dice).
- [ ] **→ 9w-12** · **«No puedo recogerlo» en la vuelta: textos propios (9w-12k3):** hoy en la vuelta se usa «Problema»; escribir los textos propios ES/EN. — parcial 9w-12m2 (6 dic): textos propios hechos (ES/EN); la negativa en la vuelta sigue rechazada por seguridad (decisión), así que no puede usarse.
- [ ] **→ 9w-12** · **El pago «de una cancelación» al repartidor que se niega (9w-12k3):** lo decide el equipo desde la incidencia; hoy no se paga ni se cobra al repartidor de forma automática.
- [ ] **→ 9w-12** · **Correr alreves9w9c entero (9w-12l1):** no se terminó en local; correrlo completo en el CI.

- [ ] **→ 9w-12** · **Retirar las funciones viejas de la llamada (9w-12o1):** retirar llamada_intentar, llamada_intentar_link y llamada_tomar viejas (0273) en un despliegue posterior. Hoy llamada_tomar solo toma intentos sin PIN.
- [ ] **→ 9w-12** · **Telnyx real contra gather/SSML y STIR/SHAKEN (9w-12o1):** probar gather/SSML y los campos STIR/SHAKEN contra Telnyx real (solo simulador) y la voz Polly Lupe en inglés con `<lang>`.
- [ ] **→ 9w-12** · **`payout_failed` sobre `driver_payouts:<id>` no entra en el filtro «repartidor» (9w-12n2):** lo decide el producto.
- [ ] **→ 9w-12** · **«Ver llamadas» sin prueba servida (W4, 10 dic):** falta el e2e que pulse «Ver llamadas» en la fila de Transacciones y la prueba de `conLlamadas`/`llamadasDePedido` contra la base (ciudades del rol, sin permiso, sin números); y el flujo real de un pedido de mercado con llamada por la interfaz (hoy `lla9w12p1` usa un pedido mínimo insertado).
- [ ] **→ 9w-10** · **Piezas del sistema de diseño para Tarifas (W4, 10 dic):** mapa para dibujar el contorno de una zona, selector de hora y selector de fecha y hora (hoy campos de texto). Pedir a diseño.
- [ ] **→ 9w-10** · **App del Repartidor, lo que quedó de la revisión 3 de 9w-8 (W4, 10 dic):** m5 (un refresco viejo con versión de turno en Repartidor.tsx) y m6 (dlv9w7 filtrar por el id de next-action) siguen sin hacer.
- [ ] **→ 9t** · **Guardián `cancelarDevuelveMismoCamino` con un hueco (revisión de W2, 10 dic):** deja pasar un segundo `insert into leg_charge_refunds` en otra función de `repartidor-dinero.ts` mientras `intencionDevolucionTramo` tenga el suyo; hoy lo cubre `cancelarEnvioNegocioDevuelve` (una sola sentencia en el archivo). Endurecerlo con su al revés.
- [ ] **→ 9b** · **CI: el espejo de Ubuntu sin `age` (10 dic):** _hecho 10 dic: `scripts/ci/instalar-age.sh` (apt o la versión oficial v1.2.1 fijada por huella)._ Revisar la huella al subir de versión.
- [ ] **→ 9w-12** · **El e2e del mercado usa un pedido mínimo (9w-12p1):** falta un flujo real completo de mercado con llamada.
- [ ] **→ 9w-12** · **Intentos del código del tramo y techos del valor declarado y la propina en Configuración (9w-12q):** hoy fijos en código; pasarlos a Configuración. La pantalla del Mandao y «Lo que no se manda» deben leer el techo del valor declarado.
- [ ] **→ 9w-12** · **decidirRepartidor con un stripe_refund_id ya guardado aborta con error genérico (9w-12r1):** hay que darle un mensaje propio y un camino claro.
- [ ] **→ 9w-12** · **La alerta gateway_review de la devolución de un tramo no tiene «Resolver a mano» (va por refund_stuck) (9w-12r1):** hoy solo se resuelve por la otra alerta.
- [ ] **→ 9w-12** · **Devoluciones hermanas reconocidas por created_at = now() (9w-12r1):** frágil si dos devoluciones nacen en instantes distintos de la misma transacción; usar una marca propia.
- [ ] **→ 9w-12** · **ConMotivo (ui.tsx) conserva cta = "Confirmar" por omisión en español (9w-12r2):** un llamador que no pase el idioma lo ve en español en EN.
- [ ] **→ 9w-12** · **Quién paga el viaje del independiente: conectar el flujo real (paga, 9 dic, c3fefd21 + cc89e824):** la regla por ciudad, el reparto congelado (0312/0313), el libro del negocio y el arrastre de Cobros existen, pero ningún pedido de comida o mercado con independiente los llama todavía. Al conectar: llamar `congelarViaje` / `asentarViajeNegocio` / `devolverViaje` (lib/reparto-paga.ts); cobrar la comisión aparte de lo cubierto (que Cobros no reste dos veces); quien cancela cambia el estado ANTES de `devolverViaje`; el pago real del martes usa `neto` y `arrastre` (hoy el arrastre solo se calcula y se muestra); un pedido sin `addressId` (recoger en el local) no congela viaje. 9w-con pinta `cob.viajes`, `cob.semana.arrastre`/`pasa`, `negocioCents` antes de aceptar y `clienteCents` al cliente.
- [x] **→ 9o** · **Seguridad · S-01** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). — **✓ (14 dic):** cerrado; la fecha y el commit, en el documento privado del fundador. Lo que queda, en la línea siguiente.
- [x] **→ 9o** · **Seguridad · S-01 (resto):** Analítica (`tolatino_lectura`, en la réplica) con lectura solo de las tablas que usan `lib/admin-analitica.ts`, `lib/reportes.ts` y `lib/reporte-diario.ts`: inventario de esas consultas, migración nueva (retirar la lectura general y darla por tabla, también en los privilegios por defecto) y un guardián que compare la lista con las consultas que pasan por `dbAnalisis()`, con su al revés. — _hecho (14 dic): `tolatino_lectura` lee solo las 75 tablas o vistas que leen las consultas por `dbAnalisis()` (0472; lista viva en `packages/db/lectura.json`); guardián `lecturaSoloAnalitica` con su al revés `alrevesLectura` (30/30); revisado por otro modelo._
- [x] **→ 9o** · **Seguridad · S-01 (columnas):** lo que dejó la revisión del 14 dic (dos puntos medios y cuatro bajos, sin hueco abierto); el detalle está en el documento privado del fundador. — **✓ (15 dic):** cinco hechos (0473 y la comprobación en `alrevesRolesBase`); el del correo sigue en su línea («S-01 (correo)»).
- [ ] **→ 9o** · **`tiendas.yml` (CI) entra a la base como el dueño (E5, 11 dic):** pasarlo a `tolatino_app` o dejar escrito por qué no.
- [x] **→ 9w** · **Seguridad · S-02** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). — **Hecha el 14 dic en cinco partes** (mensajes directos y seguros; cuentas de pago y de cobro; cuenta de cobro del negocio; los mensajes; los cobros), cada una revisada por otro modelo, con su guardián y su «al revés».
- [ ] **→ 9w** · **Seguridad · S-02 (ajustes menores de las revisiones del 14 dic):** seis puntos bajos (tres de las partes 1 a 3, uno de los mensajes y dos de los cobros), sin hueco abierto; el detalle está en el documento privado del fundador. — **15 dic:** hechos los de la tarjeta guardada y del al revés de los cobros (vista y `grant` suelto, guardián (3b)). El último, por la decisión CH del fundador (15 dic): con los pagos en pausa se sigue vendiendo todo y el dinero queda retenido (0474, con su ayuda). Queda quitar la columna «pausada» de `negocio_cuenta_cobro` cuando no quede app vieja.
- [x] **→ 9w** · **Guardián `rlsTablasDelicadas`, más fino (14 dic, de la junta de S-02):** hoy da por declarado un bloque si tiene `ponerAcceso` o `txAcceso` en cualquier parte; que exija la declaración en el mismo callback que recibe la transacción (así habría cazado el cobro de un plan que ya no aplica, que cazó el CI). Con su caso en el al revés. — **✓ (15 dic):** la declaración cuenta solo en la función que recibe la transacción; también exige que quien pide una devolución salga de la sesión. Al endurecerlo cazó un sitio real en las rentas (cambiar la tarjeta), ya arreglado.
- [ ] **→ 9w** · **Privacidad: el plazo de Telnyx (90 días) sin confirmar en su página** (14 dic): se leyó por un resumen de búsqueda porque su sitio no abre desde aquí; confirmarlo en su página antes de abrir. La pregunta ya está en `para-el-abogado` (A-58).
- [ ] **→ 9b** · **`renta4f` INESTABLE (14 dic, en la base del encargo de S-02):** se cortó una vez en la llamada al barrido («other side closed») sin reinicio del servidor y pasó al repetirla. Mirar la causa.
- [x] **→ 9w** · **Seguridad · S-03** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). — **Parte A hecha el 14 dic** (tanda 5: la app declara como antes y además firma). **Parte B hecha el 14 dic** (tanda 6: la base comprueba la firma; 18 políticas en la forma `(select …)`), revisada por otro modelo en una ronda.
- [ ] **→ 9t** · **Velocidad · S-03 (14 dic, revisión de la parte B):** las funciones que no son políticas y llaman `acceso_ve_todo()`, `acceso_usuario()` o `acceso_negocio()` por fila pagan la comprobación de la firma por fila (~6 µs): envolverlas en `(select …)` en una pasada de rendimiento; el guardián del `(select …)` hoy solo mira políticas.
- [ ] **→ 9o** · **Seguridad · S-01 (correo):** la base de lectura de Analítica lee `users.email` porque `reportes.ts` y `reporte-diario.ts` mandan los reportes a los admins; leer esos correos por otro camino y quitárselo.
- [ ] **→ 9b** · **`correr.mjs` no cierra a veces** (15 dic): tras «árbol idéntico» del carril al revés se queda colgado y lo corta el `timeout` (visto dos veces en el encargo de S-01 columnas). Mirar qué proceso queda vivo.
- [ ] **→ 9o** · **Seguridad · S-01 y S-02 (revisión del mandato, 15 dic):** tres puntos bajos (dos de lo que lee Analítica y uno de la finura del guardián de las tablas delicadas), sin hueco abierto; el detalle está en el documento privado del fundador.
- [x] **→ 9b** · **CI: la señal rápida no trae `origin/pruebas`** (15 dic): ahí el guardián `migracionServidaIntacta` solo avisa (los carriles al revés sí traen la historia). Añadir `git fetch --depth=1 origin pruebas` a ese trabajo; sube solo (CC). — **✓ (15 dic):** baja un commit de `pruebas` y el guardián compara contra su árbol.
- [ ] **→ 9b** · **Herramienta de subida, de la revisión del 15 dic (bajos):** (1) en la señal rápida, sin base común, una migración servida borrada o renumerada no cae (solo una cambiada; donde hay historia entera sí cae); (2) ningún guardián comprueba que el paso que baja `pruebas` siga en la señal rápida; (3) un secreto vacío en `secretos.env` (`DB_ACCESO_LLAVE=`) da FALTA en vez de repararse (base.sh solo agrega los que faltan).
- [x] **→ 9w** · **Seguridad · S-21** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). — **✓ (14 dic):** cerrado; la fecha y el commit, en el documento privado del fundador.
- [x] **→ 9w** · **Seguridad · S-20** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). — **✓ (14 dic):** cerrado; la fecha y el commit, en el documento privado del fundador.
- [ ] **→ 9w-12** · **9w-con, lo que falta de las pantallas aprobadas (9 dic):** alta (L5685, parcial): aviso de renovación a 30 y 7 días y el botón del simulador en pantalla. Envíos: «Nuevo envío» desde el panel (cotizar y cobrar: dinero, Opus) y ver las fotos desde el panel. Pedido de comida: «Nadie lo tomó» con «Volver a buscar» y «Mandar a independientes» (tocan pedidos.ts). Equipo y términos del fijo (turno/pago/periodo: dinero nuevo). Aviso push al repartidor cuando el cliente escribe. La auditoría de las acciones de Envíos va dentro de la misma transacción (hoy después).
      _10 dic: la parte del alta (aviso de renovación y botón del simulador) hecha en W1; Envíos en W2._
- [ ] **→ 9w-12** · **barr9t9b cae en «fotosEntrega» (2 mal) sobre una base con datos de otras corridas (visto en conf3, 9 dic):** pasa igual en main; que no dependa de lo que dejen otras pruebas.
- [ ] **→ Paquete 9-1** · **Avisos de Stripe en producción (whconn, 9 dic):** antes de abrir, en producción se toca «Conectar los avisos de Stripe» (Super Admin › Sistema › Integraciones › Proveedores) con la llave live y TOLATINO_URL en https. Si STRIPE_WEBHOOK_SECRET viene sellado en el entorno, el botón se niega a propósito: se quita del sobre y se deja que el botón cree los dos endpoints (plataforma y Connect). Un endpoint único viejo ya no sirve para Connect: account.updated y payout.* firmados con la plataforma y con cuenta dan 400. prov9v ahora exige un solo «Probar» en la fila de la firma de la plataforma (más estricta).
- [ ] **→ 9q** · **Stripe modo prueba real en el sandbox (E1, 10 dic):** correr `bash scripts/contrato-stripe/correr.sh --modo-prueba` donde estén la llave sk_test_/rk_test_ y salida a api.stripe.com (este contenedor no tiene ni una ni otra). Cierra 377, 1957, 1960, 2675(f) y 6294 y confirma 875/966 en modo prueba. Cada corrida crea una cuenta Express de prueba.
      _10 dic (E2): incluye la sección 5 (Mandao fuera de sesión); al correrla por primera vez, confirmar la expresión del código de error de Stripe que espera su al revés._
- [ ] **→ Paquete 9-1** · **SMS de promoción apagados: dos efectos a conocer (10 dic):** con el interruptor apagado, una campaña por SMS cuenta igual para el tope semanal/mensual de cada persona (le queda en la campana), y la marca de «una sola vez» de `rec_negocio` se gasta aunque el SMS no salga. Decidir antes de encender el interruptor si se cambia.
- [ ] **→ 9b** · **QA2, lo que queda (11 dic):** indicador «cerrado hoy» en el 360° del Super Admin (pieza de diseño); teselas del mapa e imagen externa con respaldo en producción; «Cómo llegar» y teselas 404 en el sandbox (ya en la línea de teselas); con portal cautivo, Wi-Fi sin internet o servidor caído `navigator.onLine` sigue en true y `refrescar()` puede dejar la página en blanco (la guarda cubre solo el modo avión); `router.push/replace` sin red sin cubrir; confirmar que cada acción de cobro aguanta un segundo toque (la renta sí).
- [ ] **→ 9b** · **QA1/QA3, menores (11 dic):** chips de Guardados cortan «Eventos» a 1280; semilla con casos de cola de eventos ya publicados; falta `docs/ayuda/eventos-buscar-y-ver.md` para #8/#10 de QA3 (ficha de evento terminado y RSVP sin red).
- [ ] **→ 9b** · **QA5, menores (11 dic):** aviso FCRA muestra la versión borrador; copy de Inicio del independiente «el negocio te asigne»; una parte de seguridad (**Seguridad · S-07**, en el documento privado del fundador; hecha el 14 dic); nombre/marca aceptan HTML (escapado) y el año 1850 sin aviso en el botón; #3 sin prueba de punta a punta propia.
- [ ] **→ 9dd-5** · **Activar el independiente no crea `delivery_drivers kind='independent'` (QA5, 2ª etapa, BLOQUEA al abrir la 2ª etapa):** hace falta migración + guardián antes de subir `ETAPA_APROBADA`. Abrir la 2ª etapa = migración `reparto_etapa=2` + subir `ETAPA_APROBADA` del guardián.
- [ ] **→ 9dd-5** · **Etapa 2 → 1 y el candado (DD5, 11 dic):** bajar la etapa no apaga los interruptores ya encendidos (la migración que baje debe apagarlos; `llamada_sin_intento` lee flags directo); la comprobación de `repAjuste` en etapa 1 es blanda (si no halla el número en el 360° solo anota); el fijo y el cliente no tienen llamada oculta en etapa 1; `PantallaPronto` (pieza «Pronto» de función falta en el sistema de diseño; se usó Nota + dim); el admin solo marca la 2ª etapa en Flags, no en Tarifas/Pagos/colas; acción directa de Mandao en etapa 1 dice «Entra para seguir»; chat/llamada/acciones de Envíos y `lk*` sin prueba directa.
- [x] **→ 9o** · **Seguridad · S-04** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). — _14 dic: la parte de `migrar.sh`, hecha; lo demás se cierra con S-01._ — **✓ (14 dic):** cerrado; la fecha y el commit, en el documento privado del fundador.
- [ ] **→ 9dd-3** · **DoorDash, despacho (DD1/9dd-2/9dd-3, 11 dic):** `sim_drive`, «Avanzar entrega», webhook y «Generar» secreto; Business/Store por local + `dispose`; `anotarAceptada` en la transacción de aceptar; `cerrarDrive` al terminar (sin `devolverAlCancelar` además); cotización en modo «full» (hoy cobra cargo fijo y el negocio cubre la diferencia; 0428 libre; cotizar al pedir); `mercado.ts` en 3 trozos; `sinFlotaExterna` con 'drive'; el llavero no distingue sandbox de producción de DoorDash (campo modo o interruptor por entorno; BLOQUEA de la revisión de DD1, lo hace 9dd-3 y por eso no lleva línea aparte); `TOLATINO_DRIVE_SIMULADOR "0"` en `compose-app.yml` (mismoPaquete) y ningún guardián lo fija.
- [x] **→ 9dd-3** · **Seguridad · S-19** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). — **✓ (14 dic):** cerrado; la fecha y el commit, en el documento privado del fundador.
- [ ] **→ 9dd-3** · **Despliegue de DoorDash en producción:** añadir `/api/doordash/webhook` a `sin_desafio` de Cloudflare (`infra/produccion/cloudflare/reglas.json`) antes de encender Drive; `businesses.address` sin código postal (usa el primero de la ciudad); el mercado se cobra al entregar, así que cancelar Drive de mercado antes del cobro da `drive_sin_cobro`; `sim_drive` vacía existe en producción (candado).
- [ ] **→ 9dd-6** · **Pantallas de DoorDash de soporte (9dd-2/9dd-3):** soporte/cancelar/crédito/«Avanzar entrega» (hoy solo ruta `/api/admin/drive/avanzar`, 404 fuera de pruebas); deuda carry→settled y pausa por deuda; Cobros del panel excluye `keep_transfer`; reverso `failed` definitivo → alerta al equipo de dinero.
- [ ] **→ 9dd-7** · **Propina y privacidad en el checkout (DD1):** propina por `tip` en el checkout, sin propina posterior, con consentimiento TCPA; `privacidad/terceros.json` no nombran `dropoff_instructions` ni apto (o no mandarlas) y falta la línea «Al pagar se muestra…»; las pantallas mandan `reglaEntrega`; Panel.tsx Entrega solo cubre Comida/Mercado.
- [ ] **→ 9dd-2** · **Leer lo que la red no dejó (DD1/9dd-2) [verificar]:** Refunds Matrix y help.doordash.com (cancelar antes/después del Dasher; `dispose` cancelled vs delivered), Drive Addendum y lo prohibido; devoluciones parciales grandes tras el reverso; `devolverOperacion` concurrente con la misma llave puede contestar «Stripe no pudo» sin mover dinero; `din9dd2` siembra un inicio DoorDash de `alw` hace 61 días (solo pruebas); tiendas sin flujo de pedido con entrega todavía; florerías de Fiestas (NEG-FIESTA-30) fuera hasta Catálogo.
- [ ] **→ 9dd-10** · **Demo de la propina (DD1):** confirmar en la demo que la propina baja −$2.75 sobre cualquier tarifa y si con propina $0 se pierde el descuento; ayuda de DoorDash (`docs/ayuda/`, 9dd-10) con el reverso al cierre.
- [ ] **→ 9s** · **DoorDash para el abogado y el contador (A-64 a A-69, C-17 a C-20, DD1):** derecho de preferencia, seguros, Merchant ToS, aviso de 30 días de la propina; las preguntas de la sección «DoorDash Drive de respaldo (BN)» de `docs/legal/` (las escribe el cierre 9dd-0).
- [ ] **→ 9dd-10** · **Cargo de servicio (SF, 11 dic):** ✓ 13 dic: el pedido de comida compara el envío, la propina y el total que vio la persona (`visto`, obligatorio; si no coinciden, «El precio cambió» con el nuevo y sin retener nada); `Pagar.tsx`: la clave va con el monto (otro total = clave nueva + `anterior`; la verificación 3DS del intento anterior se suelta y queda `soltada`, 0434) y `retenerPedido` ya no reusa una verificación de la misma clave con otro monto (la suelta antes de la pasarela; era un fallo real: `verificacionPrevia` la daba por buena); el precio entero de `order`/`market_order` (subtotal, impuesto, envío, propina, descuento y total) congelado contra UPDATE (`operations_totales_fijos`, 0434); índice `operations.margin_rule_id` (0435, concurrente: el guardián `migracionGrandeSinBloqueo` no deja uno normal en operations); aviso `biz_comision_cambio` (ES/EN) a cada negocio al que le toca un cambio de Comisiones o de la comisión de Márgenes, una vez por negocio y cambio (al programar y por el barrido); `retenerMas` con prueba de punta a punta (ya usaba la comisión de la regla congelada desde M3; la «`comision()` vieja» estaba resuelta). Guardianes `precioVistoEnElPedido`, `claveNuevaConOtroMonto`, `pedidoTotalesFijos`, `avisoCambioComision` (al revés `alrevesPrecioVisto`); punta a punta `din9dd10`. **Queda:** el mercado no compara aún el precio visto (solo la regla; su total es estimado y se cobra lo pesado); avisar a los negocios cuando un cambio de Márgenes ya avisado se anula; la pieza InfoSheet (ⓘ del cargo) en el diseño; choque con el guardián `precioConCargos` (boletos) sin aflojar; contador: sales tax de PA sobre el cargo de servicio y el pedido pequeño. Residual aceptado: un INSERT sin nombrar columnas pasa 0/0/null (compatibilidad de despliegue), el guardián lo vigila.
- [ ] **→ 9b** · **Margenes: `centesimasDeTexto` (margenes-calculo) vs `centavosDeTexto` (dinero-comun):** ver si deben quedar las dos al unir SF con QA6. Y `comisionProgramar`/`impuestoProgramar` y los precios del menú con parseo suelto («-5» pasa a 5); la pantalla Transacciones sin tope de largo del motivo.
- [ ] **→ 9w-12** · **PERM, equipo del negocio (11 dic):** Panel › Tu página › Equipo: elegir las partes del panel de cada persona (`panel_access`) y verlo en el Super Admin; hoy no hay UI y un invitado entra sin partes (aterriza en Más). Pide pieza de diseño. Se liga con la decisión del coordinador: el dueño invita a su equipo con permisos por parte (Square/Fresha), con auditoría y tope (ver REVISION).
- [ ] **→ 9w-12** · **Dinero del repartidor y avisos (REP/COD, 11 dic):** riesgo latente de acaparar el tope si avisar no escribe marca (plantilla o usuario faltante, o `biz_dispute` con `biz_pref` apagable en el futuro); el simulador de avisos de pruebas lleva las marcas en memoria, no en `notif_once`, y usa solo llave, no `llave:persona`; `din9w12p2` inestable (Devolver vs Cancelar y devolver a la vez) y carrera de la parte D arreglada por lectura + guardián, sin prueba determinista; `alreves9w12b` con causa del CI no confirmada (registro cortado).
- [ ] **→ 9w-12** · **Código de entrega bloqueado (COD, 11 dic):** avisar al equipo al bloquearse; filtro «Código bloqueado» combinable con el de repartidor; prueba de punta a punta del bloqueo en un envío que vuelve; con re-bloqueo, ¿la vuelta se cobra a quien pidió o la absorbe To'Latino? (ver REVISION).
- [ ] **→ 9b** · **OP1, filtros de teléfono y ciudad (11 dic):** filtros de teléfono en solicitudes/planes/evento-privado/visitas-inm/evt-admin sin `normalizarDatos`; el filtro de reseñas no bloquea `wa.me`; constraint de `com_host_questions` sin nombre `*_datos`; `com5b` plan de consulta inestable una vez; el filtro deja pasar 10 dígitos con separadores raros en grupos no 3-3-4 («57055·50123», «5·7·0·5·5·5·0·1·2·3») por balance contra falsos positivos de fechas; cosmético: `com_normal` deja «+570-…»/«(570-…»; `evt6e` cubre menos los lunes de 0 a 6 a. m. (NY). Comunidad de otra ciudad: `novEncuesta` no pasa por la puerta de ciudad (intencional, no es Comunidad).
- [ ] **→ 9b** · **Pruebas que se estorban (11 dic):** `pta9d` deja un usuario «Gina Hazleton» sin borrar y `com5e` falla (busca «To'Latino Hazleton» en `users`); clase «prueba depende del orden de una lista que otras pruebas llenan» y «prueba elige el último pedido que la pantalla no abre» (`pat002` deja PAT…): posible guardián; `msg9t` rojo previo (traductor de mentira 127.0.0.1:6000, detecta idioma `en`) falla igual en 3580b6db: investigar; `mdo9w11s` inestable en la subida de E5 parte 2 (7c2dc247); `pta9c` inestable una vez (ASSERT 6 «Z03», tiempos de UI); propuesta: guardián que prohíba `includes` negativos de ≤3 caracteres sobre respuestas crudas de acciones; `ayu4m` necesita fotos en la base local.
- [ ] **→ 9b** · **QA4, Mandao (11 dic):** C código bloqueado tras 5 intentos sin explicación a Rosa/Marta (DTO del link, Opus); E menores: aviso tapa el botón, Atrás pierde el asistente, «cada semana» sigue tras cancelar, El Compa rellena prohibidos sin tope, link EN con textos en español, color del vehículo en español; el editor de Mi cuenta también arranca `pin:null` (`Editor.tsx:20`), revisar. Decidido por el fundador (DECISIONES, 11 dic): «Tu gente» con dirección, editar y quitar, y Mandao no cubre nada (se quita «Cubrimos hasta $100»).
- [ ] **→ 9b** · **QA6, Super Admin (11 dic):** «Gamification» en español (migración nueva de `admin_sections`); `roleName` EN (`lib/admin.ts`); filas de permisos en inglés; auditoría con claves crudas; semilla de eventos live con caso abierto; colas de reportes/fotos/apelaciones, fusionar, ciudades, soporte, segunda firma y exportaciones sin recorrer; correr `din9t6/7/8` (`decidirRevision`) en la dirigida.
- [ ] **→ 9dd-10** · **Reparto de la punta a punta y del «al revés» por medir en el CI (11 dic):** `alrevesCodigoBloqueado` (~253 s), `alrevesDineroEntrada` (~170 s en una medida, 10 s en otra), `alrevesSegundaEtapa` (~223 s), `alreves8e-senal` (el 6 queda corto), `alrevesCargoServicio` (80, 213 y 32 s según la medida), `alreves8h` 116 s, `alrevesDriveSimulador` 219 s: rebalancear `pruebas/reparto.json` con la corrida real.
- [ ] **→ 9dd-8** · **«DoorDash confirmó que no la tiene» (9dd-3 rev 6, ALTO, no bloquea):** una entrega en soporte `sin_respuesta` / `otra_cuenta` solo sale si DoorDash contesta; si DoorDash nunca vuelve (o la llave queda revocada con 401 permanente), el pedido confirmado queda en soporte. Falta la acción del panel «DoorDash confirmó que no la tiene» (`tx:aprobar`, segunda firma, motivo, auditoría). Ya en construcción.
- [ ] **→ 9dd-10** · **Conciliación con DoorDash: lo que falta verificar con DoorDash (9dd-9, 13 dic):** (a) las columnas reales del CSV de la factura del portal y del reporte DRIVE_INVOICE_TRANSACTIONS (hoy se aceptan los nombres que da la ayuda de DoorDash y sus variantes [verificar con un archivo real]); (b) si el `report_link` de la API es de otro dominio (un almacén firmado), hoy no se baja (guardián driveSimuladorAislado) y se sigue con el CSV: abrir ese dominio es decisión del fundador; (c) ~~una alerta drive_recon que el equipo ya resolvió no se reabre sola si la diferencia vuelve~~ hecho (13 dic, revisión de Fable A1: la diferencia que vuelve o cambia de monto se reabre sola con su alerta); (d) la ZONA HORARIA de las fechas del reporte de DoorDash (`delivery_date`/`transaction_date`): por confirmar con un archivo real; hoy la carga de la API acepta ±1 día de lo pedido y el día de cada entrega es el de su aceptación en hora del Este.


## 11-12 dic · DoorDash (9dd), panel, Hoy y CI

Lo diferido de la tanda del 11-12 dic. «Ref.» son los identificadores tal como los da la nota (encargos o revisiones de agente); no se confirmó que sean hashes de commit.

### DoorDash (9dd)

- [ ] **→ 9dd** · **BLOQUEA ENCENDER `reparto.drive` en Mercados (23 dic):** con la regla de DoorDash encendida, un pedido de mercado a domicilio con tarjeta se rechaza con «El cargo de entrega cambió», porque su pantalla no ofrece DoorDash. Se arregla y se prueba antes de encenderlo en cualquier ciudad.
- [ ] **→ 9dd-7** · **Tope de fotos de entrega y mercado con tarjeta (11-12 dic, Opus 7eeb92b4):** tope de fotos por proceso (compartido en la base cuando haya varios procesos). La pantalla del mercado no ofrece Drive: con la regla de Drive encendida, los pedidos a domicilio con tarjeta del mercado se rechazan con «El cargo de entrega cambió» (preexistente). Reparto alrevesDriveConsentimiento 6 (alreves) y ped9dd7 ~130 (e2e, por asignar).
- [ ] **→ 9dd-7** · **Foto de entrega, «Ayuda con el pedido» y texto TCPA (11-12 dic, Opus 7eeb92b4):** foto de entrega sin almacenamiento ni simulador; «Ayuda con el pedido» cuando DoorDash falla con el pedido abierto; texto TCPA al abogado (A-65).
- [ ] **→ 9dd-6** · **Reversos, mercado y leyes de comida (11-12 dic, Sonnet eecc05ae):** reversos DoorDash en Cobros › TE LLEGA (decisión de dinero); Mercado sin bloque DoorDash en Entrega; texto de leyes de comida (A-70) y su guardado en audit_entries; con el flag apagado, Cobros no muestra reversos ya hechos. Reparto pan9dd6 ~62 (por asignar). Falta la captura real del alta E1 con la línea de leyes.
- [ ] **→ 9dd-6** · **Devolución con recobro de DoorDash (12 dic, DECISIONES BW):** la devolución partida en dos (estándar + keep_transfer `-dd`, cc21957a/bc231c2c/0a392a4e) dejó huecos en tres revisiones seguidas; se rehace como BW (al cliente una sola devolución keep_transfer; la parte del negocio se le recobra aparte). En curso (Fable, revisión de Opus). Al cerrarla: confirmar en Stripe de prueba el reverso de la transferencia y la llave de idempotencia del reintento tras un «no».
- [ ] **→ 9dd-7** · **Pausa en la pantalla DoorDash del panel (11-12 dic, Opus 22c3cf22):** mostrar la pausa en la futura pantalla DoorDash del panel.
- [ ] **→ 9dd-8** · **Alta de tienda con pausa y entrega liberada sin cierre (11-12 dic, revisión Sonnet de p8):** alta de tienda en DoorDash con pausa (aceptado); entrega liberada sin cierre si cerrarDrive y el barrido fallan 7 días (rastro drive_liberada_sin_cierre).
- [ ] **→ 9dd-8** · **Pausa entre la comprobación y el aceptar (11-12 dic, Opus 95088099):** si la pausa cae entre la comprobación y el aceptar de DoorDash, se acepta y el pedido termina (la base no vuelve a mirar al pasar a created).

### Panel (9dd-6)

- [ ] **→ 9dd-6** · **Cancelar un pedido aceptado y «Te llega» (11-12 dic, Opus 2186245e):** (a) el panel no tiene botón para cancelar un pedido ya aceptado: decidir (si lleva DoorDash vivo, cancelaPedido:true); (b) cancelarEntregaDriveStaff con cancelaPedido:true devuelve ok pero no marca el pedido cancelado; (c) pedido perdido: refunded_cents sube y «Te llega» lo resta aunque Stripe no lo quite al negocio (anterior).
- [ ] **→ 9dd-6** · **Menores de la revisión Sonnet de p6 (11-12 dic):** cancelarEntregaDriveStaff con cancelaPedido:true, tras cancelar el negocio la entrega, devuelve ok sin cancelar el pedido; el turno drive_cx de más de 2 min deja entrar un segundo toque; si cerrarDrive falla tras «cancelled», el panel dice «ya no tiene viaje» y el recobro queda al barrido; ayuda: el recobro cae en la semana del cierre, no en la del cobro.

### CI

- [ ] **→ 9b** · **CI · Docker Hub caído (11-12 dic):** Docker Hub estuvo caído dos veces el mismo día (auth.docker.io 504; corridas 48853496546 y 48864679246). base.sh baja postgis/postgis y dxflrs/garage de docker.io en cada corrida. Arreglo propuesto (CI, va solo): respaldo por mirror.gcr.io o imágenes en caché del CI.
- [ ] **→ 9b** · **Super Admin 360° › Operación, «CONVERSIÓN 2262.5 %» (12 dic):** con 0 contactos y 181 pedidos sale una conversión imposible (`N360Oper.tsx:52`, `o.k30.conv` sin guardia de cero ni tope). Preexistente, visto en la captura pcx-10 de BX. Arreglo: con 0 contactos mostrar «—» y nunca más de 100 %.

### Hoy

- [ ] **→ 9dd-6** · **Índice de pedidos de Hoy a escala (11-12 dic, encargo f461a749):** índice hecho en la 0431 (operations_pedidos_vivos_idx); falta medir con datos a escala que el conteo de pestañas lo use; pieza de diseño «tabla de pedidos de Hoy para escritorio»; e2e del filtro DoorDash con reparto.drive encendido.
- [ ] **→ 9dd-6** · **Búsqueda y listas de Hoy (11-12 dic, Opus bbea6332):** la búsqueda por apellido completo confirma que alguien pidió (anterior); pedidosLista no escapa % _ (anterior); revisar si repararPagos/vencer escriben en modo ?equipo=1.
- [ ] **→ 9dd-6** · **Menores de la revisión Sonnet de Hoy (11-12 dic, bbea6332 + e50903ca):** el guardián pedidosSoloConOrd se puede esquivar por alias, re-export, ruta relativa o `ord && x || y`; pedidoNegocio no tiene guardián propio; el cursor de «hechos» pegado en «todos» da una página mal ubicada (sin riesgo); medir el índice 0431 a escala en el conteo de pestañas.
- [ ] **→ 9dd-6** · **Parte del negocio rechazada por Stripe (12 dic, p6 BW):** la parte que se le revierte al negocio tras una devolución keep_transfer, si Stripe dice que no en definitiva, hoy queda en alerta (drive-parte) y decide una persona; definir deuda del negocio o cobro automático.
- [ ] **→ 9dd-6** · **Parte huérfana resuelta por fuera (12 dic):** la alerta pide marcar la devolución fallida como resuelta a mano (manual_at), pero «Resolver a mano» no se ofrece en una fallida; dar al equipo de dinero esa acción.
- [ ] **→ 9dd-6** · **Reintento del cierre por el total (12 dic):** si otra llave ya devolvió una parte del cobro, el reintento de drive-dev por el total contesta «Puedes devolver hasta X»; decidir si el cierre reintenta por lo que quede.
- [ ] **→ 9dd-6** · **Antes de abrir · Cobros resta reversos rechazados (12 dic, preexistente):** «Te llega» resta los reverse de Drive aunque Stripe los rechazó en definitiva; el negocio ve menos de lo que Stripe le paga hasta resolver el pendiente.
- [ ] **→ 9dd-6** · **cerrarDrive sin candado del cobro (12 dic, preexistente):** calcula el restante sin tomar el candado del cobro; con dos operaciones a la vez el plan sale alto y Stripe lo topa (alerta).
- [ ] **→ 9dd-6** · **Segunda entrega pierde su reverso (12 dic, preexistente):** la llave drive-rev-<pedido> y el índice de un reverso por pedido descartan sin aviso el reverso de una segunda entrega; lo absorbe To'Latino.
- [ ] **→ 9dd-6** · **drive-dev fallida después de hecha (12 dic, preexistente):** drive_parte_huerfana solo cuenta refund_share; si Stripe no repone el reverse_transfer, el reintento keep_transfer cobra otra vez la parte al negocio.
- [ ] **→ 9dd-6** · **Llave de idempotencia tras un «no» definitivo (12 dic, preexistente):** Stripe reutiliza la llave de una devolución rechazada en definitiva; revisar el reintento.
- [ ] **→ 9dd-6** · **Cancelar DoorDash «con pedido» del Super Admin no cancela el pedido (12 dic, preexistente, visto en BX):** la cancelación del equipo con «cancelar también el pedido» devuelve al cliente por el cierre pero deja operations.status en confirmed; el del negocio (BX, lib/pedido-cancelar.ts) sí lo cancela. Igualar.
- [ ] **→ 9dd-6** · **Umbral de la tasa de cancelaciones del negocio (12 dic):** decidir el umbral que se marca en rojo (hoy 3 %) y si una tasa alta pausa pedidos (como Grubhub); hoy solo se muestra.
- [ ] **→ 9dd-6** · **BX · viaje de DoorDash cancelado sin cierre (12 dic, re-revisión):** si DoorDash cancela el viaje pero no queda cierre (p. ej. `drive_sin_cobro`), el cliente recibe todo por la devolución `pcx-<pedido>`, pero lo que DoorDash cobre no se le recobra al negocio: lo absorbe To'Latino. Decidir si se cobra al negocio por el cierre o se deja así.
- [ ] **→ 9dd-10** · **9dd-4 · la herencia de listas de `drive_city_rules` sin prueba de comportamiento (13 dic, re-revisión Fable):** solo la vigila el guardián de texto. Sumar a dlv9dd4: abrir Tiendas, insertar una versión sin listas y comprobar que Tiendas sigue.
- [ ] **→ 9dd-11** · **9dd-4 · validar `items_restricted_clase` en otra migración (13 dic, re-revisión Fable):** en 0424 el `not valid` + `validate` van en la misma transacción, así que la validación recorre `items` bajo el mismo bloqueo. Hoy inocuo (tabla chica); antes de cargar volumen, mover el `validate constraint` a una migración aparte (con los índices concurrentes de 9dd-11).
- [ ] **→ 9dd-10** · **9dd-9 · ruido del arrastre en la transición de CSV a API (13 dic, revisión Fable de H1):** (1) `csvFuera` cuenta cualquier versión de CSV que ya no cuenta, también la que la API reemplazó: toda diferencia grande de esa entrega que desaparece por una causa legítima (la API corrige, un asiento del libro) se arrastra y pide dos firmas en vez de cerrarse sola; (2) un `solo_en_csv` grande que la API recoge en la vuelta de las 48 h también queda arrastrado hasta las dos firmas; (3) dos filas solo-CSV de la misma entrega con neto 0 no dan diferencia (inocuo); (4) una diferencia que cambia de signo con el mismo tamaño no se arrastra (sigue grande y con dos firmas). Conservador: revisar con datos reales si mete ruido.
- [ ] **→ 9dd-10** · **Cargo de servicio, menores de la revisión de Fable (13 dic, LISTO):** (1) si Stripe no suelta la verificación anterior, el pedido nuevo retiene igual: dos retenciones a la vez hasta que el barrido suelte la vieja (`verificacion_min`; no es doble captura); (2) `Pagar.tsx` manda `anterior` solo en el primer envío tras cambiar el total: si esa petición se pierde, la vieja espera al barrido; (3) una pantalla abierta con el JS de antes del despliegue no manda `visto` y recibe «El precio cambió» en bucle hasta recargar: confirmar que las apps de Capacitor no empaquetan `Pagar`; (4) `comision-aviso.ts` `faltan`: 200 negocios seguidos que fallan siempre dejan sin turno a los de después (`order by b.id limit 200`).
- [ ] **→ 9dd-10** · **Cola «Por firmar», menor de la revisión de Fable (13 dic, LISTO):** el barrido de firmas vencidas y `asignarCaso` en lote bloquean varios casos sin orden: cruce teórico caso-caso que Postgres corta y el try/catch de `firmasDelBarrido` absorbe (reintenta al minuto). Ordenar por id si aparece en los registros.
- [ ] **→ 9dd-10** · **Guardián `liquidacionDelMartesSinReloj`, huecos de la regla nueva (13 dic, revisión de Fable, LISTO):** (a) en un insert de varias tuplas solo mira la primera; (b) basta `time 'HH:MM'` o `date_trunc('day'` en cualquier parte de la expresión para pasar; (c) `GUARDIAN-OK` vale sin exigir texto de motivo; (d) un fin pasado por parámetro (`$1` calculado en JS) no se ve. Endurecer si aparece una prueba que se cuele.
- [ ] **→ 9dd-10** · **Una cabecera por vista (13 dic, bb0d1156):** (1) tres hojas de lista no nombran la fila: «Resolver incidencia» (Repartidores), «Cerrar incidente» (SistemaDespliegues), «Cancelar mantenimiento» (SistemaSalud); (2) la lista de pantallas «de detalle» de `unaCabeceraPorVista` es fija: una pantalla de detalle nueva con hoja hay que sumarla; (3) col9dd10 busca su caso en la primera página de la cola: con cientos de casos abiertos de otras suites en la misma base (local) la fila queda fuera; filtrar por su RUN.
- [ ] **→ 9dd-10** · **Triángulo de DoorDash, cierre (13 dic): huecos que quedan.** (1) **BLOQUEA (pequeño, código de dinero: lo hace Opus):** Super Admin › Márgenes › «Tope de DoorDash que cubre el negocio» (`apps/web/app/admin/Margenes.tsx` líneas 48 y 74, `lib/margenes.ts`, `margin_rules.drive_cap_cents` de 0415) dice «se conecta con Drive / Preparado», pero nada lo lee: el tope real es el de Repartidores › DoorDash (`drive_city_rules`). Quitar el campo o conectarlo; hoy engaña a quien lo cambia. (2) No bloquea: «Avanzar entrega» del sandbox sin botón (solo la ruta `/api/admin/drive/avanzar`). (3) Sin prueba de punta a punta: la nota del panel Entrega «tu tipo de negocio» y la de cocina de casa bloqueada por la ciudad (`lib/drive-panel.ts` líneas 39 a 45); el pedido PROGRAMADO con Drive (`drive-despacho.ts` línea 702, 20 min antes; sin prueba, BLOQUEA); el mercado por Drive («Está listo» y `return_to_pickup`; dinero sí en din9dd2, despacho no en dlv9dd3, BLOQUEA); el webhook `failed_to_return` hasta soporte «perdido»; el cambio de dirección con Drive vivo. Ayuda: `docs/ayuda/pedido-delivery` creada; los tres admin-doordash-* cubren lo que el plan llama `admin-doordash`.
- [ ] **→ 9dd-10** · **`esperaQueEspera`, anchuras de la regla nueva (13 dic, revisión de Fable, LISTO):** (a) pasa si la sentencia siguiente empieza con `ok(`, `assert`, `if (` o `throw`, mire o no lo esperado; (b) exime el archivo entero si la definición de `espera` contiene `ok(`; (c) solo ve `espera`/`esperaV` (un `esperar`, `hasta` o `waitFor` propio no entra) y el motivo de la excepción vale con 4 caracteres.
- [ ] **→ 9dd-10** · **Clase «espera() cuyo resultado se descarta» (13 dic, msg9t INESTABLE en 49098891895; arreglada en 33c6bea7 sin causa reproducida):** hay ~169 `await espera(...)` sueltos en `pruebas/e2e` (adm9w9b, com5d, ayu7a, adm9w12i4…): si la espera vence, la prueba sigue a ciegas y la roja sale más abajo con otro nombre. Revisar cuáles son intencionales y endurecer `esperaQueEspera` para que una espera sin `ok(`/`if` se marque (con su al revés).
- [ ] **→ 9dd-10** · Notas menores de la revisión del mercado devuelto (13 dic, Fable, no bloquean): (a) si el proceso cae a mitad de `devueltoPorDoorDash` (mercado.ts ~269-279) el cobro y el cierre se recuperan pero el evento `drive_returned` y los dos avisos no salen: meter update + evento en una transacción y avisos con candado propio; (b) `drive_deliveries_mover` (0422) rechaza pasar a vuelta sin `picked_up`: si se pierde la recogida y la primera lectura ya es `returned`, la entrega queda activa; en el catch de `drive_estado` anotar `picked_up` y reintentar; (c) paso 4 del barrido (drive-despacho.ts ~721-727) no cuenta `returned` en comida: añadir `or d.status = 'returned'` (hoy no se da: la comida va con `dispose`).

## Alcohol (9al) — lo que bloquea ENCENDER la venta (13 dic)
- [x] **→ 9s** · (alcohol, antes de encender) **Seguridad · S-08** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). — **✓ (14 dic):** cerrado; la fecha y el commit, en el documento privado del fundador. Queda la decisión del fundador sobre el plazo de la foto de una aprobada que se retira (hoy 30 días, como las demás).
- [ ] **→ 9s** · (alcohol, antes de encender) **RAMP: avisos de vencimiento** `rep_alc_ramp_vence` / `biz_alc_ramp_vence` sin enganchar; la cola no tiene
  tarjeta en el índice de Colas (se llega por Repartidores); `alcohol_ramp_de` (0443) corta en 200 filas.
- [ ] **→ 9s** · (alcohol, antes de encender) **Cobros con alcohol devuelto** (9al-13): `cobrado30` suma el total del pedido devuelto aunque el alcohol se
  devolvió; y en la vista del pedido del repartidor el panel aún muestra «Entregado» junto a «Volvió a la tienda» (la base lo rechaza).
- [ ] **→ 9s** · (alcohol, antes de encender) **Ofertas sobre alcohol del menú** (9al-9): `oferta_precio` (0178:15-19) solo excluye `module = 'shop'`;
  un artículo de menú con oferta viva antes de clasificarse como alcohol cobra el precio de oferta (`lib/pedir.ts:199`) y clasificar no termina sus ofertas.
- [x] **→ 9s** · (alcohol, antes de encender) **Seguridad · S-09** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). — **✓ (14 dic):** cerrado; la fecha y el commit, en el documento privado del fundador.
- [x] **→ 9s** · (hecho el 22 dic, 0571: `items_tabaco_en_tienda`) **Tabaco sin edad** (9al-9): `items_edad_en_tienda` (0439:50) solo ata a la tienda lo que tiene `age_min > 0`;
  un artículo `restricted = 'tabaco'` con `age_min = 0` se vende a domicilio.
- [ ] **→ 9w** · **Lista de prohibidos de Envíos y Mandao** (9al-9): `shipment_prohibited_lists` (0270:63) acepta una versión nueva sin la clave alcohol;
  ni `lib/reparto-prohibidos.ts` ni la base lo exigen (hoy 9w apagado; el guardián solo cuida la lista de fábrica).
- [ ] **→ 9s** · (alcohol, antes de encender) **Capturas que faltan de 9al-8**: el pedido de mercado con alcohol en el navegador (envío, «Tu pedido»,
  panel) y los rechazos del servidor con la tarjeta del simulador (apagado, licencia, límite…).
- [ ] **→ 9s** · (alcohol, antes de encender) **Piezas de packages/ui** (9al-8): el campo `field` no admite `autocomplete="bday"` ni `aria-describedby`
  para la ayuda, y OptionCard no expone `aria-checked`; hoy se usa `role="checkbox"`.
- [ ] **→ 9s** · (alcohol, antes de encender) «Tu pedido» con el alcohol devuelto sigue mostrando «Tu código para recibir»: ocultarlo.
- [ ] **→ 9s** · (alcohol, antes de encender) **Listas del panel sin paginar** (9al-7): propuestas (50), motivos (20) y artículos (500) se cortan en
  ese tope; con más, pasar a paginación por cursor.
- [ ] **→ 9s** · (alcohol, antes de encender) **«Apelable» sin camino** (9al-7): la pausa de una cuenta se marca apelable pero no hay flujo para apelar.
- [ ] **→ 9s** · (alcohol, antes de encender) **Destino congelado** (9al-5): el pedido guarda lat, lng y estado al crearse; hoy la decisión y la revisión de entrega (9al-6) leen la dirección viva
  (editarla después cambia «fuera de PA», «direccion prohibida» y el radio de 200 m). Alcance mediano: `details.to` inmutable, `alcohol_puede_vender`
  con destino, guardián y e2e.
- [ ] **→ 9s** · (alcohol, antes de encender) **Impuesto en carritos mixtos:** `round(no alcohol) + round(alcohol)` puede diferir 1 ¢ de la pantalla; 9al-8 usa la misma cuenta y `revisarCupon`
  recibe la base sin alcohol.
- [ ] **→ 9s** · (alcohol, antes de encender) **Ofertas:** `oferta_precio` y `business_posts_oferta_item` (0178) filtran solo por edad; alinearlas con EL predicado en una migración posterior (no se
  puede vender igual: lo para el disparador de líneas).
- [ ] **→ 9s** · (alcohol, antes de encender) **Velocidad:** la decisión por carrito tiene un peor caso de 7 ms (presupuesto 5 ms, §4.7); medir en el servidor real antes de encender.
- [ ] **→ 9s** · (alcohol, antes de encender) **«done + devuelto» leído como entregado** (9al-6): 15 archivos leen `status = 'done'` sin mirar `status_detail = 'devuelto'` (admin
  acciones-colas, admin-analitica, admin-colas, admin-tx, ayuda-cita, ayuda, cobros, correo/recibos, crecimiento/promotores, drive-despacho, menu-ventas,
  pedido-cancelar, pedidos, repartidor-ganancias, resenas): reseñas, ventas, analítica, ganancias y recibos.
- [ ] **→ 9s** · (alcohol, antes de encender) **Comisión de la vuelta en proporción** (9al-6): `reverse_transfer` devuelve la comisión en proporción, no exacta sobre el alcohol (~38 ¢ en contra
  de To'Latino por vuelta en el ejemplo); ajustar con el reparto del plan.
- [ ] **→ 9s** · (alcohol, antes de encender) **Dos avisos con el mismo monto** si la pasarela falla al cerrar la vuelta (al cerrar y cuando el barrido devuelve); el caso e2e de dos
  devoluciones a la vez no reproduce el choque real (lo cuida el guardián alcoholLleva).
- [ ] **→ 9s** · (alcohol, antes de encender) **Errores crudos** de la base cuando el disparador niega la entrega en `pasoMercado` y `entregadoPorDoorDash`; `acciones.ts:70` ignora el `tpl`
  de `problemaRepartidor` (→ 9al-8). La RAMP retirada a mitad de viaje no impide «Entregado» de lo que ya salió (a propósito, como cuando vence).


## 16 dic · Negocios › Inicio (decisión CI)
- [ ] **→ 9dd-11** · Validar `events_specials_forma` (0475, `not valid`) en una migración aparte, fuera de la transacción que agrega la columna (junto con la de `items_restricted_clase`, 9dd-11).
- [ ] **→ 9f** · El pie de la web: las tiendas de apps y las redes sociales salen vacías hasta que el Super Admin tenga dónde ponerlas (falta su lugar en el Super Admin).
- [ ] **→ 9f** · El pie dejó fuera los enlaces a páginas que todavía no existen: Planes Pro, Cómo cobrar, El Patio, Torneos, Vacantes, Renta de silla, Preguntas frecuentes, «Todo EE. UU.»; se agregan cuando exista cada página.
- [ ] **→ 9j** · El mapa de «Cerca de ti» en el sandbox: `/api/salud` dice `mapa`; si sale `false`, el servidor de teselas no responde y el mapa sale sin calles.
- [ ] **→ 9n** · Los flyers reales de Cabanas y Fiesta VIP (Hazleton) nunca van al repositorio público: se cargan desde el panel de esos negocios en el sandbox.
- [ ] **→ 9n** · El Super Admin solo puede ocultar un evento entero; corregir un especial suelto no existe todavía.
- [ ] **→ 9m** · En «El barrio está hablando», la respuesta más votada no respeta lo que el vecino ocultó para sí en comentarios (`com_hidden_for` de comentarios): es preferencia propia, no seguridad.
- [ ] **→ 9b** · INESTABLE `leg9e` (16 dic, local): en el paso 6 (modo producción simulado) no encontró el «No» de la hoja de publicar a la primera; repetida, 72/72 en verde. Mirar la espera antes de ese clic.
- [ ] **→ 9b** · **Sandbox · contenido vivo (16 dic):** `infra/pruebas/vivo.sql` pone al día Comunidad, Novedades y los eventos de un día de la semilla 0035; quedan sin mover (a propósito) el «Jueves de Bachata» (tiene las ventas de prueba de la 0036: su fecha no se mueve sin los avisos de 6e) y los eventos de UN día de los demos generados (`infra/pruebas/demos`, r2-eventos-*: con RSVP y «pasados con asistencia»; sus series siguen solas). Decidir si los demos de un día también se ponen al día.
- [ ] **→ 9o** · **Categorías · datos sin fuente en el panel (C-018, 17 dic, 0479):** estos filtros no tienen todavía un control del negocio y se conservan como los dejó el alta o la semilla: Belleza «Sin cita» (`walkin`: no hay ajuste de atención sin cita) y «Atiende niños» por servicio marcado (solo sale de la subcategoría NEG-BELL-03); Comida «Para comer aquí» (`dinein`) solo se suma con Reservaciones encendido (nada dice «no se come aquí»), «Menú del día» (`menudia`) y «Solo fin de semana» (`finde`); Hogar «Llega hoy» (`sameday`): el panel de Hogar no tiene el corte del mismo día (solo Auto); y en Auto el corte no se puede quitar (siempre «Llega hoy» si guardó su herramienta). `y10` es exacto en el filtro (lee `founded_year`), pero la etiqueta de `filter_values` (Buscar) se recalcula al escribir el negocio: el 1 de enero no cambia sola.
- [ ] **→ 9o** · **Categorías · paginación numerada (C-018, 17 dic):** la lista de la categoría sigue con número de página (tope de 100 páginas, 12 o 8 por página), no con cursor (regla 12): el diseño pide «‹ 1 2 3 ›» y «1–12 de N»; las listas por ciudad y categoría son de cientos. Revisar con la carga de 1M.
- [ ] **→ 9m** · Comunidad en vivo (17 dic, 0481): si moderación devuelve un comentario a visible, la cifra de comentarios de la tarjeta del muro no se pone al día hasta recargar (el aviso «e» no lleva el conteo). Al volver de un corte, el muro trae lo nuevo pero no refresca las cifras de las tarjetas ya cargadas.
- [ ] **→ 9m** · Avisos de la Comunidad agrupados (18 dic, 0483, revisión de otro modelo): (1) dos comentarios o Me gusta al mismo instante en el mismo grupo pueden dejar el aviso con un nombre de menos («Ana y 1 más» en vez de «y 2»); no duplica avisos ni push. Arreglo de fondo: un candado corto por grupo (`pg_advisory_xact_lock`) en una transacción que cubra buscar, insertar y unir. (2) El disparador `notifications_vivo` avisa por fila a un solo canal que escuchan todos los procesos web; a escala (1M+) pasar a un canal por partición o a nivel de sentencia, y medir el costo de `pg_notify` en los commits.
- [ ] **→ 9b** · CI · la corrida de capturas 50244395112 (18 dic) dio un error de hidratación de React (#418) en `disp9b` solo en escritorio-1440; repetida aquí sobre un build real salió en verde. Si vuelve en una corrida del CI, se busca la pantalla con el servidor de desarrollo (el mensaje completo) antes de nada. 22 dic: la causa del #418 de `cat020` y `cat1m` está arreglada (línea de abajo); esta puede ser la misma, sin comprobar.
- [ ] **→ 9b** · Auto por subcategoría, mandato A (19 dic, CR), lo que queda: (1) ✓ hecho en el mandato B (19 dic; `esp` se lee en la ficha, en `oficios-publico.ts`, y en el filtro «esp» de Buscar, `buscar.ts`): `category_attrs.esp` (datos de la especialidad) no se leía en la ficha, Buscar ni los filtros; ya hay `mk` y `veh` en `category_attrs` (compatibilidad del alta) que hay que unir con `esp`. (2) ✓ hecho 22 dic (se declaran en Tu herramienta, sin volverse verificadas; falta en el Super Admin un botón para verificarlas): Las etiquetas ASE, inspector de PA y seguro de choques no se editan en el panel (hoy solo se muestran en el admin). (3) `subcategory_merges.item_ids` guarda todos los ids movidos en una fila: con cientos de miles de servicios hay que pasar a una marca por fusión. (4) ✓ hecho 22 dic: Las marcas y tipos de vehículo mandan la lista completa en cada toque: dos toques más rápidos que el refresco pueden pisarse. (5) La analítica y las colas del admin no separan todavía por subcategoría ni excluyen las citas de ejemplo de Auto (mandato E). (6) ✓ hecho en el mandato E (E-5, 21 dic): `docs/ayuda/` de servicios sugeridos y especialidades, ES/EN (`panel-servicios-sugeridos-de-auto`, `panel-datos-de-tu-especialidad-de-auto`, `admin-auto-experiencia-y-servicios`, `admin-cambiar-especialidades-de-un-negocio`). (7) ✓ hecho en el mandato E (E-5, 21 dic): `seeds/paginas.sql` decía «deshuesadero» en el capítulo de la página de Auto; ahora dice «Yonke». (8) Límites de oscuridad del papel ahumado en PA: sin aviso legal; lo decide el abogado (9s).
- [ ] **→ 9b** · Auto por subcategoría, mandato B (19 dic, CR), lo que queda: (1) ✓ hecho en el mandato C-1 (19 dic): la nota libre de la solicitud sale al borrar la cuenta (el mapa de datos ya quita claves de `form` y de `details`). (2) `operations_customer_answers_chk` y los checks de placa y VIN de `operations` y `service_requests` quedaron «not valid»: validarlos con la tabla estable. (3) ✓ hecho en el mandato D (21 dic; «Mis vehículos» trae casa rodante y tráiler, `TAMANOS` r y t en `vehiculos.ts`, 0503; REVISION «21 dic · Mandato D»): el tipo de vehículo del cliente no cubría casa rodante ni tráiler. (4) Hogar todavía dice «Booking» en español en la fila de servicios (no se tocó Hogar en este mandato). (5) ✓ hecho 22 dic: El panel muestra la marca del vehículo con su código en minúscula («2020 honda Civic»). (6) La fila «Qué necesitas» usa el volante para Llantas y el cono para Grúa y auxilio (Creattie estilo Z no tiene llanta ni grúa): cambiar si el fundador elige otros. (7) ✓ hecho en el mandato C-1 (19 dic): la ubicación del cliente se pide donde el servicio va a donde está el carro. (8) Los servicios de ejemplo creados desde plantillas no tienen foto (se ven con el recuadro vacío en la ficha).
- [ ] **→ 9b** · Auto por subcategoría, mandato C-1 (19 dic, CR), lo que queda: (1) `packages/db/catalogo/auto.json` (la fuente de la carga inicial, 0485) conserva el «dónde se hace» anterior en las plantillas de cerrajero, grúa y traslado; lo vivo es la base (la 0488 las pasó a «a domicilio» y el admin las edita): alinear el archivo cuando se use para el alta de negocios. (2) Los checks de largo de `operations.address_text`, `address_ref` y `tow_dest` quedaron «not valid»: validarlos con la tabla estable. (3) Admin (mandato E): las urgencias en Analítica salen sumadas (Hogar y Auto juntas), la ficha 360 de un negocio de Auto no muestra «24 horas» ni la zona, y no hay un interruptor para apagar el despacho de un rubro sin tocar el otro. (4) El auxilio en carretera solo se pide desde la página de un negocio con despacho («Pedir ahora»), igual que la emergencia de Hogar: una entrada general desde la categoría es decisión del fundador (hace falta su pieza de diseño). (5) «Dónde está tu carro» no sesga las sugerencias hacia la ciudad del cliente (no recibe un centro). (6) Una suscripción de plan activa de una cuenta borrada sigue generando visitas sin dirección: cancelarla en el borrado. (7) Usuarios 360° no distingue «pendiente por repaso» mientras el repaso de cuentas ya borradas no termina. (8) El despacho de un pedido con entrega y los avisos del repartidor no llevan texto propio para un pedido vivo de una cuenta ya borrada (sin calle). (9) Las pruebas de fotos obligatorias por la pantalla no corren en local (el almacén de medios local no acepta subidas): las cubre el CI. (10) ✓ hecho (`panel/Citas.tsx`: la cita que nace de una urgencia dice una sola ventana, la de llegada, la misma de «FRANJA»): en la cita que nace de una urgencia, «CUÁNDO» mostraba dos horas y «FRANJA» el tiempo estimado de llegada.
- [x] **→ 9b** · **Seguridad · S-22** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). Sale de la revisión del mandato C-1 (19 dic). — **✓ (19 dic):** cerrado; la fecha y el commit, en el documento privado del fundador.
- [x] **→ 9b** · **Seguridad · S-23** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). Sale de la revisión del mandato C-1 (19 dic). — **✓ (19 dic):** cerrado; la fecha y el commit, en el documento privado del fundador.
- [ ] **→ 9b** · **Seguridad · S-24** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). Decisiones del fundador que quedaron de S-22 y S-23 (19 dic); se cierran antes de abrir.
- [ ] **→ 9b** · **Seguridad · S-25** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). Sale de la revisión de «la zona se avisa al elegir» (20 dic); menor.
- [ ] **→ 9b** · **Seguridad · S-26** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic).
- [ ] **→ 9b** · **Seguridad · S-29** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic).
- [ ] **→ 9b** · **BLOQUEA ABRIR** · **Seguridad · S-40** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic).
- [ ] **→ 9b** · **BLOQUEA ABRIR** · **Seguridad · S-41** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic).
- [ ] **→ 9b** · **BLOQUEA ABRIR** · **Seguridad · S-36** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). Condición de apertura: ninguna categoría se enciende en producción mientras esté abierta (23 dic).
- [ ] **→ 9b** · **BLOQUEA ABRIR** · La puerta de la fase 9 (`TOLATINO_FASE=9`: ninguna línea pendiente en esta lista) está en el plan (`fase9-apertura.md`) y todavía no la enciende ningún flujo: conectarla al CI de `produccion` y al servidor de producción, que falle cerrado, con guardián y «al revés». Va sola, en su turno del CI (23 dic).
- [x] **→ después de abrir (DA-29)** · **El Compa en las iglesias de culto (23 dic):** al abrir queda apagado en todas las iglesias; encenderlo en las de culto se decide después.
- [ ] **→ 9b** · El flujo «Estado del sandbox» sale verde aunque el despliegue deje avisos: que salga rojo si hay avisos (cambio del CI, va solo, con `deploy.sh`: el aviso publica solo que lo hay y el código del error, nunca el texto; el registro es público). Lo vio la sesión organizadora el 22 dic: el contenido de muestra llevaba tres días sin cargar y nadie lo notó.
- [ ] **→ 9b** · Auto y Hogar: «Diagnóstico gratis · si no, $X» (`svc_attrs.alt`) y «visita gratis con el arreglo»: comprobar que la app cobre ese precio si el cliente no aprueba nada; si no, quitar la promesa (mandato H-1a).
- [ ] **→ 9b** · Citas de Auto y Hogar: si el cliente no aprueba nada (o aprueba menos que el depósito), el depósito se queda con el negocio, y desde el 22 dic el total lo dice. Decidir con el fundador si debe devolverse lo que sobra (mandato H-1a).
- [ ] **→ 9b** · Citas: si el cobro del depósito falla al confirmar y la cita se cierra antes de que el barrido lo reintente, la liquidación no lo descuenta. Es cosa de minutos, pero puede cobrarse dos veces: que el cierre espere o lo cuente (subida B).
- [ ] **→ 9b** · Zona al elegir (20 dic), lo menor que queda: (1) en escritorio, la columna del resumen muestra la dirección nueva aunque quede fuera de la zona (el bloque y la línea de lo que falta sí lo dicen y el envío queda apagado): marcarla también ahí. (2) Mover el pin vuelve a comprobar la zona, pero no tiene prueba automática. (3) Las direcciones guardadas se comprueban una a una al abrir la pantalla (hasta 20, casi siempre 1 a 3): pasarlo a una sola consulta cuando la regla de zona pueda compartirse sin copiarla. (4) La misma pregunta para las demás reservas que van a una dirección (fiestas, viajes, mercado a domicilio): revisar si avisan al elegir o al enviar.
- [ ] **→ 9b** · Borrado de cuenta y punto público (19 dic, S-22 y S-23), lo que queda: (1) un guardián de clase que exija clasificar en el mapa de datos toda tabla que cuelga de una operación, una publicación o un envío (hoy `purgaPorPadre` fija las reglas que existen, no las que falten en una tabla nueva). (2) Las filas «por padre» van en `data_map` con el rol que la versión anterior de la app deja pasar: cuando ninguna versión anterior pueda volver, pasarlas a un rol propio con una migración. (3) Los checks nuevos de `push_tokens` se validan en la misma migración (la tabla es chica hoy): con la tabla grande, separar la validación. (4) `pruebas/e2e/punto-publico-casa.cjs` no cubre todavía por la pantalla «llega a tu casa» desde una dirección guardada ni las millas que el negocio ve de un cliente antes y después de confirmar (el código y el guardián sí). (5) Los botones «Cómo llegar» de los servicios sin cita de un negocio que trabaja desde casa abren el mapa con su nombre: decidir qué ve ahí el cliente (pieza de diseño). (6) Usuarios 360° no distingue «pendiente por repaso» de las reglas nuevas mientras el repaso no termina.
- [ ] **→ 9b** · Auto por subcategoría, mandato C-2a (19 dic, CR), lo que queda: (1) hecho el 20 dic (C-2b, primera parte): «Mis cotizaciones» en Mi cuenta. (2) Los recibos, la ayuda, las disputas y las reseñas que leen el nombre de la línea de un apartado dicen «Pieza» en el de una pieza; el panel y la cuenta sí muestran la pieza que se apartó. (3) La validez de una cotización respondida son 7 días fijos en el servidor: pasarla a Configuración si el fundador la quiere mover. (4) En Hogar y en el pre-estimado el filtro de teléfonos de la nota se aplica después de recortarla (en Auto, antes): igualarlo sin cambiar el resultado de Hogar. (5) Los topes por persona (abiertas y por día) valen solo para Auto: decidir si también para Hogar. (6) El equipo ve las fotos de una cotización con «Colas › ver» y alguna cola asignada: afinarlo al permiso exacto de la cola nueva. (7) «Respondidas» no tiene estado propio para «no» en el servidor (el panel lo pinta por el estado del destino). (8) En desarrollo el almacén de fotos no corre: las capturas del mandato con fotos reales salen del sandbox. (9) Las pantallas nuevas en WebKit: la nocturna de anchos las ve por primera vez la noche de la subida.
- [ ] **→ 9b** · Guardianes de «está el texto» (19 dic, sale del C-2a): varios guardianes comprueban que una regla aparezca al menos una vez en un archivo; cuando el código gana una segunda puerta, quitar la regla de una ya no los hace caer (pasó con `moduloPorCiudad` y `reservaPorServicio`, ya corregidos para contar). Repasar por clase los guardianes que usan `R(archivo, /texto/)` o `.test(` sobre archivos con varias puertas (pedir, reservar, apartar, pagar) y pasarlos a contar o a exigir la regla por función.
- [ ] **→ 9b** · Pruebas nuevas contra la base recién sembrada (20 dic, sale del C-1, de S-22/S-23 y del C-2a: tres rojas del CI por pruebas que dependían de datos de la base local de trabajo). Hoy quien orquesta la levanta con `bash pruebas/servir/limpia.sh` (decisión CU) y corre ahí las pruebas nuevas antes de subir; dejarlo en la herramienta de subida (las pruebas de punta a punta que el mandato agrega corren aquí contra una base desechable recién sembrada) cuando el proceso se descongele (regla 15), con su medición.
- [x] **→ 9b** · ✓ hecho en C-2b, segunda parte (21 dic; REVISION «21 dic · C-2b, segunda parte»; `presupuestos/PresupuestosAuto.tsx` y la medida de llanta en el Booking): Auto por subcategoría, lo que queda del C-2b (20 dic; el fundador: «lo que busco es hacerlo todo»): traslado de vehículos (NEG-AUTO-39) con dos lugares y lo que ve cada transportista antes de ser elegido. Hoy va como cotización a hasta 3 sin direcciones. El plan y su revisión (14 hallazgos) están hechos; se construye en el carril de flujos.
- [x] **→ 9b** · ✓ hecho en C-2b, segunda parte (21 dic; REVISION «21 dic · C-2b, segunda parte»; `presupuestos/PresupuestosAuto.tsx` y la medida de llanta en el Booking): Auto por subcategoría, lo que queda del C-2b (20 dic; el fundador: «lo que busco es hacerlo todo»): mantenimiento de flotas (NEG-AUTO-30) con formulario propio y candidatos por las clases que atienden. Hoy va como cotización a hasta 3. El plan y su revisión (14 hallazgos) están hechos; se construye en el carril de flujos.
- [x] **→ 9b** · ✓ hecho en C-2b, segunda parte (21 dic; REVISION «21 dic · C-2b, segunda parte»; `presupuestos/PresupuestosAuto.tsx` y la medida de llanta en el Booking): Auto por subcategoría, lo que queda del C-2b (20 dic; el fundador: «lo que busco es hacerlo todo»): llantas nuevas o usadas con precio según la medida («Preguntar precio» y apartar por cantidad; medidas LT y de flotación). Hoy se reservan al precio «por llanta» del negocio, con la cantidad. El plan y su revisión (14 hallazgos) están hechos; se construye en el carril de flujos.
- [ ] **→ 9b** · Auto por subcategoría, C-2b primera parte (20 dic), lo menor que queda: (1) la cantidad en Transacciones del Super Admin se comprobó por tipos y por la base, no por pantalla: sumarla a la prueba de pantalla del Super Admin. (2) «Mis cotizaciones» entra por la navegación de Mi cuenta; el Resumen no la lista todavía (decidir si lleva tarjeta propia en el mandato D). (3) La hoja del servicio muestra el precio por unidad y la cantidad se elige en el Booking: revisar en el cierre de las tres puntas (mandato E) si la hoja debe decir «por llanta» más a la vista. (4) Limpiezas de pruebas que borran por patrón de nombre («Prueba %») dentro de un negocio de la semilla: `of-auto-sug` ya borra solo lo suyo; barrer las demás pruebas por la misma clase (una prueba no borra lo que creó otra).
- [ ] **→ 9b** · Auto por subcategoría, C-2b segunda parte (21 dic), lo menor que queda: (1) ✓ hecho 22 dic (ya estaba del mandato E): la cabecera de la respuesta de una llanta dice «1 la consiguen» (en llantas, «las»). (2) ✓ hecho 22 dic (ya estaba del mandato E): La lista Hoy del panel muestra «Llanta 225/65R17» sin la cantidad. (3) ✓ hecho 23 dic: el detalle de un servicio en el panel ya abre con `descr` vacío (`'{}'`); mismo arreglo en las 20 lecturas iguales (prueba `adm-auto-declarado`). (4) En el panel de un traslado se ocultó «PARA: esta semana» después de las capturas: verlo servido. (5) El destino de un traslado fuera de PA se ubica por el centro del código postal hasta que producción cargue las calles de todo el país (`ESTADOS=todos` en infra/direcciones). (6) Medidas LT y de flotación, catálogo de llantas por marca y modelo, medida por año-marca-modelo, rastreo del camión, inspección con fotos al recoger y entregar, varios vehículos en una solicitud, cuentas de empresa y facturación de flotas: fuera de este mandato (plan auto-c2b.md). (7) Tiempos de las 4 pruebas al revés nuevas sin medir en `pruebas/reparto-alreves.json` (cuentan 60 s). (8) ✓ hecho 22 dic (la ficha dice «Pregunta el precio», del mandato E; textos de flota): Visto en las capturas: la ficha muestra el precio base («$25») en un servicio cuyo precio depende de la medida (¿«desde» o sin precio?); el formulario de flota hereda textos del de cotizar («La pieza, la luz del tablero o donde suena», «el estimado final sale al ver el vehículo»): textos propios de flota en el mandato E. (9) Las capturas de página completa muestran la cabecera y la barra fijas a media página (es la forma de tomarlas, no la pantalla): tomar las del cierre por tramos de pantalla.
- [ ] **→ 9b** · Auto, mandato D (21 dic), lo que queda: (1) Fuera del mandato (plan auto-d.md «No entra»): foto del recibo en «Lo hice yo», alta por placa o VIN decodificado, inspección digital con semáforo y video, aprobar sin app por enlace, «esperando pieza» como subpaso, analítica por subcategoría (mandato E). (2) Inestable ajena en la dirigida 50787420196: `cat1m` (pasó al repetir). (3) Las urgencias del rechazado van fijas en 14, 30 y 90 días, sin llave de Configuración. (4) Los botones del aviso del carro (Reservar, Ya lo hice, En 2 semanas, No me avises) se comprobaron en la bandeja de la web; en la notificación del sistema del teléfono no se probaron (sin dispositivo): comprobarlo con la tanda de apps. (6) Inestables en la dirigida 50815811234: `ana9g` y `cat018` (pasaron al repetir). (7) ✓ hecho 22 dic (ya estaba del mandato E): En el progreso de la cita, el paso «Confirmada por …» muestra «~15 MIN» (lo que tarda en responder) en vez de su hora: ya pasaba antes del mandato. (5) La herramienta de subida dijo tres veces «el sandbox no sirve» y sí lo servía: espera menos que el despliegue con migraciones (no se toca la herramienta sin decisión: proceso congelado, regla 15).
- [ ] **→ 9b** · Auto, mandato E (21 dic), lo que queda: (1) Nombre de la subcategoría 38: la base dice «Deshuesadero» y `auto.json` «Yonke / deshuesadero»; unificar con la lista que apruebe el fundador. (2) La cola de urgencias del Super Admin enlaza al caso desde Mis cotizaciones; no hay una vista propia de la urgencia en el admin. (3) ✓ hecho 22 dic (solicitudes, planes, zona y El Compa leen CON_PRECIO_CATALOGO; guardián `servicioSinPrecioOculto`). Antes: el precio obligatorio de Auto no se aplica al elegir candidatos ni al pre-estimado de `solicitudes.ts` (un «se cotiza» real guarda «desde» > 0; unas 10 pruebas crean servicios a $0): aplicarlo y poner precio a esos datos de prueba. (4) ✓ hecho 22 dic (capturas; la disputa no: un apartado de pieza se paga en caja y no abre disputa): Los textos de flota, la marca con su nombre («2020 Honda Civic») y «Pieza» en recibos, disputas y reseñas se comprobaron por código y pruebas de texto, no en pantalla: verlos en la captura del cierre de la categoría. (5) Las 3 pruebas al revés nuevas (`alrevesAutoE1-3`) cuentan 60 s en `pruebas/reparto-alreves.json` hasta medirlas en una corrida del CI.
- [ ] **→ 9b** · Catálogo abierto (22 dic), lo que queda: (1) Profesionales no tiene tipo forzado (falta su columna `kind_override`). (2) Cambiar el tipo de una subcategoría con cientos de miles de negocios marca todos en una sola transacción, y los filtros tardan (200-500 por minuto y categoría): marcar por lotes. (3) Si el barrido rehace un negocio justo al confirmarse el cambio de tipo, sus filtros pueden quedar viejos hasta el día siguiente. (4) Un tipo forzado inválido o viejo no se cuenta entre los que cambian de tipo. (5) `subMover` bloquea la subcategoría antes que la categoría, al revés del orden del plan. (6) Inestables por vigilar: `auto-fam-flota`, `cat-auto-fam`, `dir9m`, `noc4d`, `veh-mios-ui`. (7) `scripts/catalogo/tipos.mjs` queda congelado (leía los mapas que ya no existen).
- [ ] **→ 9b** · **BLOQUEA ABRIR (DI, 22 dic)** · Interruptor propio, por estado y ciudad, para renta con depósito, financiamiento de autos, mesas y VIP con depósito, y citas por video (mandato «Reglas por estado»). Al apagar, lo que está en curso termina y solo se detiene lo nuevo: comprobarlo con una renta apartada, un depósito retenido, una mesa confirmada y una cita por video agendada. Hoy solo la renta tiene interruptor (el módulo, por ciudad), y no está comprobado qué hace con lo que está en curso. **Quinta, confirmada el 22 dic:** el plan de apartado con abonos de Tiendas (los planes en curso terminan). Paquete para el abogado (20 temas): `docs/diseno/plan/carga/paquete-abogado.md` en la rama de Catálogo.
- [ ] **→ 9b** · **BLOQUEA ABRIR** · Citas por video o teléfono (Doctores y Profesionales): la app no manda el enlace ni la llamada. Desde S-2 los textos dicen la verdad («Escríbele… en Mensajes para acordar el enlace»). Lo que hay hoy: la oficina solo puede contestar en Mensajes si el cliente escribió primero (`mensajes.ts`: el hilo solo lo crea `enviarCliente`, línea ~187; `enviarNegocio`, ~290, exige uno) y un enlace con el número de la reunión (Zoom) se rechaza como teléfono (`TEL`, línea 32); uno de Google Meet pasa. Se cierra con la sala de video de Doctores. (22 dic)
- [ ] **→ 9b** · **Condición para encender Doctores** · Dos tarjetas de la semilla dicen una espera fija («Sin cita · espera ~25 min»): `urgencias-express-hazleton` y `laboratorio-hazleton`. Nada recalcula ese texto; la espera de «Tu herramienta» (`salud-pro-comun.ts:32`) la escribe el consultorio a mano y no llega a la tarjeta. O sale de un dato vivo, o queda «Sin cita» (`generar-sql.mjs`). Y 23 con hora fija: sumar Salud a `CATS_PROXIMA` (`lib/proxima-hora.ts`). (22 dic)
- [ ] **→ 9b** · `mdo9w11` inestable en la corrida 50574290036 del 20 dic (falló una vez y pasó al repetir; el mandato no tocó Mandaos): mirar su registro en esa corrida, encontrar de qué depende y arreglarla (regla de las inestables, AG).
- [ ] **→ 9b** · Pruebas que miran la primera fila de una lista ordenada por la hora o el día (20 dic, `cat020` roja un domingo): barrer `pruebas/e2e` por `.first()` sobre resultados de listados públicos (categorías, búsqueda, inicio) y hacerlas mirar todas las filas o una fila buscada por su nombre; valorar correr la nocturna con el reloj en otro día de la semana.
- [ ] **→ 9b** · Tarjeta (20 dic, CV), lo que queda: (1) **el CI no cubre el modo Stripe de la hoja**: `tarjeta-hoja` trae esa rama (con un doble de Stripe.js) pero solo corre si el servidor arranca con llaves; falta un segundo servidor de pruebas con llaves de doble (toca `pruebas/servir` y el reparto). (2) **Verificar «sobre lo servido» desde la sesión**: el sandbox está detrás del acceso de Cloudflare y la sesión no pasa; decidir con el fundador una credencial de servicio solo para el sandbox (Seguridad · S-12). (3) Probar en el sandbox, con la 4242 de Stripe, la retención del depósito de punta a punta con un negocio de ejemplo sin cuenta de cobro. (4) La ficha del negocio (`FichaNueva`) y la maqueta `/diseno-alcohol` siguen con las piezas de pago del prototipo: la ficha no cambia sin «LISTO PARA CÓDIGO». (5) `ResumenPago` vive en `apps/web/app/(app)/pago`: pasarlo a `packages/ui` (el sistema de diseño es el código) y retirar PaymentSummary/DepositOutcomes portados cuando nadie los use. (6) «HOY PAGAS» en las demás reservas cuando el depósito solo se retiene (noche, fiesta, inscripción, viaje): revisar una a una. (7) Otros trozos de pantalla pintados dos veces con una referencia dentro (entradas de archivo ocultas en la visita, la reseña y el armazón de categorías): hoy funcionan; unificarlos en un solo árbol. (8) Accesibilidad de la hoja: trampa de foco del diálogo y rol de las cajas de los campos seguros. (9) Apple Pay y Google Pay en la hoja (los líderes los ofrecen primero): decisión del fundador.
- [x] **→ 9b** · Error #418 de React (`cat020` en `/c/hogar` el 20 dic, `cat1m` en `/c/comida` el 22 dic): **causa encontrada**. No es un valor distinto: el HTML del servidor es idéntico en las cargas buenas y las malas. Es un fallo de React al hidratar: si una etiqueta grande (aquí, el dibujo de un icono de `FilaIconos`) llega en un trozo aparte y el navegador la alcanza antes, React repite ese elemento con el cursor ya corrido y vuelve a pintar la página entera. Se ve en ~7 de cada 100 cargas seguidas de teléfono. Corregido en React 19.3; Next 15.5.29 lleva dentro una 19.2 anterior. Con ese mismo arreglo puesto a mano en el build local: 0 de 200, contra 14 de 200 sin él. Hecho: parche del React de Next en la instalación (`patches/`), con su guardián y su prueba; se quita al subir a una Next con React 19.3. Probablemente la misma causa de los #418 sueltos de `cms9f3` y `disp9b`, sin comprobar.
- [x] **→ 9b** · `pta9c` dio una vez «el boleto siguiente NO entra: AFORO LLENO» en rojo (CI 51097133274) y pasó al repetir. **No es un exceso de aforo:** la base cuenta y marca en la misma transacción con la fecha bloqueada, y 200 vueltas de 8 entradas a la vez contra el último lugar dieron exactamente una dentro cada vez (1.600 entradas, 0 de más). En esa corrida la pantalla ya leía 56 adentro de 56. Lo que contestó la puerta no quedó en el registro; desde ahora la prueba lo escribe (respuesta, adentro, aforo y freno). Si vuelve, se arregla con ese dato. ✓ 23 dic: era un fallo real de la app. Tocar «Avisarme al 90 %» con la pantalla sin refrescar volvía a guardar el freno al 100 % como estaba. Cada regla de la puerta se guarda sola (guardián `puertaCambiaSoloLoTocado`).
- [ ] **→ 9b** · Productos P-1 (22 dic, DA), lo que queda: (1) **Impuesto por estado:** confirmar con contador, estado por estado, si el envío o la entrega llevan impuesto (Comida, Mercados y Tiendas no lo suman) y qué ropa y alimentos están exentos; cargar la regla como dato antes de abrir una ciudad de otro estado. Un envío de tienda a otro estado va hoy sin impuesto. (2) El filtro «paga en línea» del buscador (archivos del catálogo abierto; después de su base). (3) «Ya llegué» y entrega en el carro. (4) El cambio propuesto por el mercado no descuenta inventario. (5) «Volver a pedir» del mercado solo abre la ficha. (6) La hora de la costa este está fija en unos 167 archivos de `apps/web`: antes de abrir una ciudad de otra zona, sacarla de la ciudad. (7) Ver enteras en inglés las pantallas nuevas (solo se vio el código de recogida).
- [ ] **→ 9b** · Cambio de versión del sandbox con P-1 (22 dic): `/api/salud` contestaba con la versión anterior a las 05:15:37 UTC, daba 503 (página de mantenimiento) a las 05:16:10 y ya servía 81b34062 a las 05:21:25; no se midió en medio. El plan dice «unos segundos» (`infra/pruebas/deploy.sh` 4b): medir cuánto dura de verdad y por qué, antes de abrir al público.
- [ ] **→ 9b** · `scripts/ci/subir.mjs --subir` (22 dic): esperó 12 min diciendo «el sandbox sirve (nada)» y terminó en FALTA, con el sandbox ya servido y sus corridas «Estado del sandbox» en verde: no supo leer la respuesta. Comprobar a mano `/api/salud` mientras tanto. Causa: el registro de `estado-sandbox.yml` ya solo trae un resumen y `estadoDelSandbox` busca ahí el commit; arreglo: leerlo de `/api/salud` pública. Va solo (herramienta del CI).
- [ ] **→ 9b** · Inestables de la dirigida 50972403523 (22 dic; fallaron una vez y pasaron al repetirse): `evt022` (la línea de cifras de eventos, 617 s), `pan9n2` (no salió el SMS «equipo_invitado»), `pat003` (30 s sin leer un texto, 623 s).
- [ ] **→ 9b** · Hogar por subcategoría (CA-7a, porción H, 22 dic), lo que queda: (1) **encenderla** con el OK del fundador; (2) los 7 sugeridos en permiso esperan el motor de permisos (porción P); (3) opciones con precio en el panel de oficios (tamaño de la casa y demás), guardadas en la plantilla y sin usar; (4) avisos (3: asbesto y audio de cámaras), secciones y marcas se guardan y todavía no llegan al negocio ni al cliente; (5) que alguien con inglés nativo lea `scripts/catalogo/en/hogar.json`; (6) enlaces viejos `/c/hogar?need=plom` dejan de filtrar al encender: que lleven a su familia; (7) 36 negocios de Hogar cuentan 0 servicios en su panel aunque tienen filas (ya era así): decidir `counts_loose_rows`; (8) segunda versión de su lista (ce34723 de Catálogo): «Limpieza entre huéspedes» en vez del nombre con una marca, sin cambiar la clave que ya está en la base, y las claves de permiso nuevas de los 7 apagados.
- [ ] **→ 9b** · Belleza por subcategoría (S-1, 22 dic), lo que queda: (1) **encenderla** con el OK del fundador; (2) 13 sugeridos esperan el motor de permisos (porción P) y 63 al abogado, entre ellos 11 que Claude pasó de normal a abogado por la regla DH; (3) la edad mínima es una declaración del cliente, no una verificación: decidir si basta; (4) cotizaciones, paquetes y cobro por hora esperan sus mandatos (S-6, S-9); (5) las respuestas al reservar pueden traer datos de salud (alergias, embarazo): revisar cómo se declaran en la privacidad y en las tiendas de apps; (6) la edad mínima de una subcategoría se ve y cambia solo por migración: ponerla en el Super Admin; (7) que alguien con inglés nativo lea `scripts/catalogo/en/belleza.json`; (8) **condición para encender:** seis subcategorías llevan su control en una migración propia, con prueba, cuando Auto sirva esos controles: 22, 31, 33, 36 y 40 «abogado» y 35 «permiso»; los negocios que ya las tienen conservan lo suyo (en la base de pruebas local hay uno en cada una, todos de ejemplo).
- [ ] **→ 9b** · Despacho de camiones (NEG-PRO-54, S-2, 22 dic), para el abogado: la subcategoría entera pide la autoridad de corredor de la FMCSA (`autoridad_corredor_fmcsa`), lo más estricto, porque la app no sabe para cuántos transportistas trabaja un negocio. Según Auto, que leyó la guía de la FMCSA del 16 jun 2023 (88 FR 39368, sobre 49 CFR 371.2), quien trabaja para un solo transportista o no consigue la carga no la necesita, y una propuesta de regla del 10 dic 2026 lo revisaría (aún no rige). Decidir: (1) si ese negocio puede salir sin ella y con qué declaración; (2) si «Facturación y papeleo de cargas» y «Planeación de rutas y paradas» pueden salir sin permiso.
- [ ] **→ 9b** · Permisos, Fiestas e Iglesias (CA-7a, porción P, 22 dic), lo que queda: (1) **encender** Fiestas e Iglesias con el OK del fundador; (2) **cargar reglas reales por estado** (Catálogo › Permisos por estado): no hay ninguna para las 4 clases de Hogar (fertilizante, pesticidas, refrigerantes EPA 608, sistemas de seguridad) ni para las 3 de Fiestas (inflables, dron, transporte de pasajeros), y sin regla lo suyo sigue apagado; (3) adjuntar un documento a la licencia (columna, ruta firmada, purga y mapa de datos): hoy se pide el número y el equipo lo busca en el registro; (4) un negocio guarda una sola licencia de cada tipo: falta para quien trabaja en dos estados con dos licencias; (5) los pedidos de comida y tienda no miran el estado del cliente (sí visitas, traslados, fiestas y viajes): entra con la porción C; (6) decidir qué pasa con un plan mensual ya contratado si el permiso del negocio vence (hoy ningún sugerido con permiso admite plan).
- [x] **→ 9b** · Servicios propios de Hogar a $0 sin especialidad (22 dic): la página dice «Gratis» sin que el negocio lo marque, y si el negocio retiene depósito, `depositoDe` lo pide entero. Lo resuelve P7 de `ca7a.md` en todos los motores. **Hecho en la porción P (0536).**
- [ ] **→ 9b** · Super Admin › Catálogo: agregar un sugerido de curso, lista, mesa, VIP, asiento, vehículo completo, por unidad o de Iglesias no pide los datos que su motor exige (semanas, personas, hora límite, forma…; `pide` en `lib/cobro`), así que se guarda y nunca se sugiere. Hoy entran solo por la lista (generador), que sí los exige. Faltan esos campos en el editor.
- [ ] **→ 9b** · Bloquea ENCENDER Belleza, Deporte, Doctores y Noche (y Comida y Mercados, en la porción C) · La edad de un sugerido (`service_templates.age_min`, 18 o 21) se guarda y no se exige: la hará cumplir `edadMinima` (carril Servicios), que suma esta columna. Hasta entonces la base no deja encender una categoría con un sugerido encendido con edad; cada carril agrega la suya a `catalog_age_ready`, con su prueba, cuando su motor la exija (0535).
- [ ] **→ 9b** · El evento privado de Comida (`lib/evento-privado.ts`) cobra su menú con la tasa única de `tax_rules`, no con la clase de cada plato (porción C): pasarlo a la misma regla antes de abrir en un estado que grave distinto.
- [ ] **→ 9b** · Dos marcas de las listas son reglas que nadie hace cumplir por servicio y el generador las rechaza: `privado` de Doctores (reseña sin perfil público y aviso neutro; 89 sugeridos) y `solo_contacto` de Deporte (no se vende ni se reserva en la app; 7). Decidir en qué porción se construyen antes de cargar esos sugeridos.
- [ ] **→ 9b** · Buscar: `platos()` tarda 300 a 500 ms con términos amplios («limpieza») y 2,450 negocios en una ciudad (medido el 22 dic con 121,000 servicios); ya pasaba antes de los alias.
- [x] **→ 9f** · **«Pickup» en español (22 dic, P-2b):** el panel de Pedidos, el cobro de encargos y Transacciones ya dicen «Recoger». Falta el barrido en las demás pantallas (ficha, menú, mercado, Entrega, Menú del panel, N360, onboarding), con las pruebas que citan la palabra. Va de una vez, no de una en una. **Hecho el 23 dic (C-1 F).**
- [ ] **→ 9f** · **«Pickup» que quedó en archivos de otras sesiones (23 dic, C-1 F):** `n/[id]/MenuCliente.tsx` (70, 71, 254, 428), `n/[id]/Mercado.tsx` (73, 75, 379, 396), `panel/Menu.tsx` (141, 205, 399, 426-448), `lib/mercado.ts` (167, 193, 237, 238). La ayuda ya dice «Recoger».
- [ ] **→ 9b** · **Mayoreo: compra exenta de impuesto para reventa, por estado (22 dic, P-3).** Hoy se cobra el impuesto a todo comprador y la factura lo separa. Falta la respuesta del contador por estado (qué certificado, qué dato, quién lo guarda, cada cuánto se renueva). Diseño escrito en la primera versión de `docs/diseno/plan/productos-p3.md` (commit 0c0e9c76, decisiones 13-15).
- [ ] **→ 9b** · **Volver atrás con encargos de entrega vivos (P-2b, 0552):** la app anterior no puede terminar un encargo con entrega. Antes de volver a una versión sin P-2b: (1) apagar `productos.encargos`; (2) listar los vivos con la consulta de la cabecera de `0552_encargos_entrega.sql`; (3) terminarlos (entregado, cancelado o «No se pudo entregar») y volver solo con la lista vacía.
- [ ] **→ 9b** · «Tiendas» (apps de Android) roja por Maven Central: «status code 429, Too Many Requests» en las corridas 50489312545, 50527564174 y 51010765753 (esta, del 22 dic, relanzada). No es del código ni frena el sitio. Arreglo: guardar las descargas de Gradle entre corridas (`setup-java` con `cache: gradle`, sin las llaves de firma en lo guardado) en `tiendas.yml` y `cascaras`; va SOLO por ser del CI y se ve correr en la rama antes de `main`.
- [ ] **→ 9b** · «Reglas por estado» (DG, 22 dic): barrido de las 16 listas en `docs/diseno/plan/carga/todo-eeuu.md` (rama de Catálogo). Las claves de datos del negocio que nombran un estado (`registro_hic_pa`, `licencia_pa_dealer`, `inspeccion_pa`, `pa_puc`, `antecedentes_pa`…) pasan a su nombre genérico cuando su motor las use, con su migración. Dos reglas de un estado metidas en los datos: «sin alcohol» de after-hours (Noche) por la hora de cierre y el tope de depósito de Hogar. Y la comprobación de la licencia de licor contra el registro de un solo estado (`lib/alcohol-licencia.ts`).
- [ ] **→ 9b** · **ANTES de cargar otra lista** (22 dic): una subcategoría entera de abogado (`subcategory_profiles.control = 'abogado'`), con el mismo trato que «permiso» en todos los lectores y sin forma de encenderla desde el Super Admin mientras no conste la revisión. Son 30: 25 sin cargar (Mercados 3, Tiendas 3, Noche 4, Transporte 2, Profesionales 10, Doctores 3) y 5 de Belleza, que se cargó antes (22, 31, 33, 36 y 40); la 35 de Belleza pide permiso y tampoco tiene el suyo. **Antes de encender Belleza.** Lo ya publicado se conserva. Con prueba, guardián y «al revés», y la cuenta de negocios que ya están en cada una.
- [ ] **→ 9b** · **BLOQUEA ABRIR** · dueño: Auto, mandato H-5 de Hogar · con el negocio en cierre temporal, la visita de un plan que cae dentro del cierre se mueve o se salta sin cobro, y se le avisa al cliente (hoy sigue en pie: la decisión DE solo cubre suspendido, cerrado del todo, fusionado o sin dueño).
- [ ] **→ 9b** · Lo que está en curso (DE, subida 2): pausa de los pagos al negocio unida a suspender, y las sillas.
- [ ] **→ 9b** · Lo que está en curso (DE, subida 2): cancelar lo pendiente sin aceptar al suspender un negocio o pedir el borrado de una cuenta (incluye el Mandao programado).
- [ ] **→ 9b** · Lo que está en curso (DE, subida 2): que vuelvan los depósitos de fiestas, noche, inscripciones y citas si el negocio se fue.
- [ ] **→ 9b** · **BLOQUEA ABRIR** · Lo que está en curso (DE, subida 2): pantallas del Super Admin y del borrado de cuenta; encender `operaciones.partes_vivas` después de la subida 2, con sus pantallas, cuando todas traduzcan la respuesta (servido apagado el 23 dic).
- [ ] **→ 9b** · **BLOQUEA ABRIR** · Lo que está en curso (DE, subida 2): si llega el día de la visita que un plan ya pagó, el negocio sigue sin dar servicio y nadie la marca como hecha, hoy no vuelve sola: solo hay devolución si el cliente cancela (y si la hora ya pasó, una alerta al equipo). Regla aprobada (decisión EB): construirla, con las 48 h en Configuración, su prueba de carreras, su guardián y un solo cálculo de cuánto vuelve, en `planes.ts`, que parte de UN cobro concreto (no de «el último» ni de «el mes»: H-5 cobrará cada visita hecha) y lo llaman EB, la cancelación y H-5. Con la subida B de Auto, una visita perdida puede tener su repuesta (`details.repuesta` / `details.repone`, el mismo cobro): con la repuesta viva o hecha no se devuelve; si tampoco se da y el negocio ya no atiende, vuelve ese cobro una sola vez.
- [ ] **→ 9b** · Lo que está en curso (DE, subida 2), textos: el plan en pausa del cliente dice ahí mismo que puede cancelar y se le devuelve la visita pagada, sin tener que tocar «Cancelar» para saberlo (ES/EN); «EN PAUSA» del panel en ámbar, como en la cuenta del cliente, no en rojo.
- [ ] **→ 9b** · Salto visual en el iPad acostado: en la primera página de un navegador nuevo, Safari no manda el ancho, el servidor estima 820 y la pantalla pasa de la versión angosta a la ancha al medir 1194. Desde la segunda página ya se recuerda (galleta `tl_ancho`, `app/_ancho/Ancho.tsx`); falta solo la primera (por ejemplo, medir antes de pintar). Nocturna 51211391987.
- [ ] **→ 9b** · Lo que está en curso (DE, subida 2): un plan pausado porque el negocio se fue no debe seguir solo si la persona pidió y canceló su borrado mientras tanto.

- [ ] **→ 9b** · **ANTES de cargar otra lista** (22 dic): una subcategoría entera de abogado (`subcategory_profiles.control = 'abogado'`), con el mismo trato que «permiso» en todos los lectores y sin forma de encenderla desde el Super Admin mientras no conste la revisión. Son 30: 25 sin cargar (Mercados 3, Tiendas 3, Noche 4, Transporte 2, Profesionales 10, Doctores 3) y 5 de Belleza, que se cargó antes (22, 31, 33, 36 y 40); la 35 de Belleza pide permiso y tampoco tiene el suyo. **Antes de encender Belleza.** Lo ya publicado se conserva. Con prueba, guardián y «al revés», y la cuenta de negocios que ya están en cada una. **C-0a (0570, 22 dic): hecho el mecanismo** (`subcategory_controls`, en todos los lectores, con prueba, guardián y «al revés») y las 6 de Belleza (5 de abogado y la 35 en permiso). Se quita solo con `cat:encender` y un motivo, que queda en la auditoría. Falta: las 25 sin cargar, cada una con su lista, y contar en el sandbox servido los negocios que ya están en cada una antes de encender su categoría.
- [ ] **→ 9b** · **ANTES de encender cada una** (22 dic): textos fijos con fecha o disponibilidad que nadie recalcula (`category_attrs.tarjeta.eta` y `next`), todos en `infra/pruebas/semilla/0001_negocios.sql`. Que salgan del calendario del negocio, como en Fiestas (`etaSabado` en `lib/fiestas.ts`, tarea `fiestasDia` del barrido), o que no salgan. **Salud** (23; carril Servicios, S-3): líneas 3833, 3887, 3914, 3941, 3968, 3995, 4022, 4049, 4076, 4337, 4364, 4391, 4418, 4445, 4472, 4499, 4526, 4553, 4580, 4634, 4661, 4688 y 4742. **Profesionales** (15; S-2): 4807, 4888, 4915, 4969, 4996, 5212, 5266, 5318, 5345, 5372, 5399, 5424, 5451, 5478 y 5532. **Transporte** (3; su mandato): 8294, 8598 y 8652. **Autos en venta** (2; el suyo): 11410 y 11537. Iglesias, Deporte, Educación, Niños y Noche ya se derivan.
- [ ] **→ 9s** · Impuesto por clase (CA-7a, porción C): el **contador confirma** las cinco tasas sembradas para el único estado con ciudades (0575, 22 dic; fuente: la guía REV-717 del estado) **antes de cobrar de verdad (producción)**; en el sandbox no hace falta para encender Comida, Mercados o Tiendas (esperan solo a C-b). También confirma qué ropa y qué comida quedan fuera de la regla (formal, de novia, de baño, deportiva y de piel; la comida de casa que vende un restaurante). Un estado nuevo entra con las suyas y su fuente, desde Planes › Impuestos; sin regla, lo de esa clase no se vende.
- [ ] **→ 9b** · Impuesto por clase, lo que queda: (1) lo que no tiene clase sigue con la tasa de la ciudad a dos decimales de porcentaje (`cities.tax_rate`, `lib/ciudades/apertura.ts`): alcanza donde la tasa tiene dos; en una ciudad con tres (8.875) se usan las clases; (2) validar el check `operation_lines_tasa_exacta` (0585, nació NOT VALID) en una migración aparte.
- [ ] **→ 9b** · **BLOQUEA ABRIR** · Citas por video (22 dic): `cita/[num]/Estado.tsx:120` y `n/[id]/consulta/Consulta.tsx:135,169` dicen que el enlace llega a Avisos 10 minutos antes y ninguna tarea lo envía. Carril Servicios: la sala con su enlace, o quitar la opción y el texto mientras no exista (junto al interruptor DI).
- [ ] **→ 9b** · **BLOQUEA ABRIR** · **Disputas a cargo del negocio** (22 dic, EA (3), cambia BJ): en todas las categorías, la disputa perdida la paga el negocio que cobró, menos lo ya devuelto, de sus próximos pagos; To'Latino pone el cargo del banco, las que sean culpa suya o de DoorDash, las que tienen la entrega probada y las de un negocio sin saldo. Mandato C-5b de `docs/diseno/plan/comida-completa.md`; antes de cobrar dinero real. Trae el aviso, Cobros, la vigilancia de saldos, `docs/ayuda/admin-conciliacion.md` y los términos del negocio (nota al abogado). Boletos sigue como está.
- [ ] **→ 9b** · **Cierre por categoría** (22 dic): cada categoría pasa su propio cierre, como el mandato E de Auto, antes de llamarse «lista»; también Hogar, Fiestas e Iglesias. La lista de siete puntos y los nueve flujos del barrido con su carril están en `docs/diseno/plan/categorias-por-subcategoria.md`. El carril Inventario todavía no tiene plan.
- [ ] **→ 9t** · Pruebas que dependen del orden o fallan a ratos (22 dic): `push8c` INESTABLE en la corrida 51142181601 (el aviso del navegador no llegó a tiempo; pasó al repetirla); `control-permisos-base` y `tx4g` solo fallan detrás de otras en la misma base; `belleza-catalogo`, `pro-catalogo` y las demás de catálogo guardan sus capturas dentro de `docs/capturas/` y hacen roja a la «al revés» que corra después en la misma tanda.
- [x] **→ 9b** · ✓ hecho 23 dic («PRECIO DESPUÉS»; botón Verificar en Negocio 360° › Ficha, guardián `declaradoVerificaElEquipo`) · Auto: «PON EL PRECIO DESPUÉS» (`PasosAuto.tsx:98`) y el Super Admin sin botón para verificar lo que un taller declara (22 dic).
- [x] **→ 9b** · ✓ hecho 23 dic (Hogar H-2: los dos leen `ATIENDE_HOY`; prueba `hogar-hasta-3`, parte G; guardián `pqTopesYUnaAbierta`) · Urgencias 24/7: el despacho a los Pro (`candEm`, `lib/solicitudes.ts`) contaba al negocio que el equipo cerró un tiempo, al que cerró hoy y al que se va; «Llama directo» ya no.
- [x] **→ 9b** · `noc4d` inestable (repaso 51182192746, 22 dic; nocturna 51373266238, 23 dic, en iPhone SE, iPad y escritorio 1024): **era la prueba, no la espera.** La estrella se llama «2 ★» y la prueba buscaba «2 estrellas»; al no hallarla tocaba lo primero con un «2» en su nombre, y con 2, 12 o 20 avisos sin ver eso es la campana («Notificaciones, 2 sin leer»): la pantalla se iba a Avisos a mitad de las preguntas. Al repetir, los avisos ya estaban vistos y pasaba. Ahora toca «2 ★» por su nombre exacto y mira que quede marcada; la espera vuelve de 20 a 6 s. Reproducido con 22 avisos sin ver.
- [x] **→ 9b** · `cita-salidas-ui` inestable (nocturna 51373266238, 23 dic): **era la prueba.** Tras «Sí, no llegó» esperaba el texto «Nadie llegó», que ya estaba en la pantalla antes de confirmar («Ya pasó tu franja. ¿Nadie llegó?» y el título de la hoja), y leía la base con la acción a medias. Ahora espera el título exacto «Nadie llegó», que solo sale con la cita cancelada y la devolución ya hecha. Reproducido con 3 s de demora en la acción.
- [x] **→ 9b** · `con9w1` inestable (nocturna 51373266238, iPad, 23 dic): **era la prueba.** Sacaba sus cuatro teléfonos con cuatro cifras al azar sin mirar si ya eran de alguien (`users_phone_key`). Ahora los pide a `telLibre`. Reproducido forzando un número ocupado.
- [ ] **→ 9b** · Pruebas INESTABLES del 23 dic (fallaron una vez y pasaron al repetirlas): `auto-fam-llantas` y `din9dd2` (corrida 51220082132); `auto-fam-taller` («lo que le pasa al carro queda en la cita») (corrida 51299487243). Sin causa todavía.
- [ ] **→ 9b** · `din9paga` y `pcx9bx` fallan en una base de trabajo con muchas corridas encima y pasan en una recién sembrada (23 dic): cuentan datos de otras pruebas; que cuenten solo los suyos.
- [ ] **→ 9b** · **Condición para ENCENDER Viajes y Noche** (24 dic, decidido por la coordinación) · En los dos, el rechazo del negocio y lo que vence sin respuesta todavía no pasan por la devolución que se reintenta sola (Seguridad · S-126). Se deja así con los motores apagados; antes de encenderlos, se pasan.
- [ ] **→ 9b** · Citas y pedidos: la pantalla puede decir que el dinero «se liberó» cuando en realidad se devolvió. La cuenta sale bien; se arregla con `vistaDevuelta` (`lib/devolucion-cancelar.ts`), como en Viajes, Noche y Planes (24 dic).
- [ ] **→ 9b** · Plan del Hogar: por el último cobro pueden salir dos alertas al equipo, nunca dos devoluciones (24 dic).
- [ ] **→ 9b** · `noche-cuentas` inestable («dos pasadas a la vez: un aviso a cada uno»): falló 6 de 14 veces en la punta de Confianza, sin cambios encima, con un servidor encendido contra la misma base (24 dic).
- [ ] **→ 9b** · Autos (última vuelta, 24 dic) · Stripe de verdad: repetir con cuenta real los cobros, las devoluciones y la disputa. Todo lo visto hasta hoy es con la pasarela de mentira. **Bloquea abrir.**
- [ ] **→ 9b** · Autos (última vuelta, 24 dic) · Con una disputa del banco abierta, la cita en curso o terminada no lo dice, ni al cliente ni al taller (solo «Depósito pagado»); `docs/ayuda/ayuda-con-la-cita.md:39` promete que sí. En las canceladas y en Ayuda sí sale.
- [ ] **→ 9b** · Autos (última vuelta, 24 dic) · El cliente no recibe ningún aviso cuando se abre su disputa ni cuando se cierra.
- [ ] **→ 9b** · Autos (última vuelta, 24 dic) · Con la disputa abierta y dinero que sobra, la cita dice «Vuelven $20 a tu tarjeta» sin aclarar que espera al banco. Perdida y cancelada tarde, dice que el taller se quedó con «$0» en vez de que el banco lo devolvió (`cita/[num]/Estado.tsx:119`). Ganada y cancelada a tiempo, dice «escríbenos en Soporte» hasta que corre el barrido.
- [ ] **→ 9b** · Autos (última vuelta, 24 dic) · La evidencia que se manda al banco por una cita no nombra el estimado aprobado ni la entrega del carro (`lib/disputas.ts:278-296`).
- [ ] **→ 9b** · Autos (última vuelta, 24 dic) · Tras «No se hizo» del taller y el «sí» del cliente, el aviso al negocio todavía dice «Si no contestas antes del…», aunque ya contestó.
- [ ] **→ 9b** · Autos (última vuelta, 24 dic) · `docs/ayuda/auto-a-domicilio.md` no menciona el botón «No llegó» del cliente (sí está en `tu-cita.md`).
- [ ] **→ 9b** · Autos (último repaso, 25 dic) · Arreglo ya aprobado y depósito devuelto por el banco después: el encabezado de la cita lista dice «el depósito ya está pagado», mientras el desglose de abajo dice bien que lo devolvió el banco. Los montos salen bien.
- [ ] **→ 9b** · Autos (último repaso, 25 dic) · «No llegó» con el depósito ya devuelto por el banco: el panel todavía dice que está en revisión y que «es tuyo» si el cliente no contesta; y si el cliente dice «Sí fui», el taller no puede contestar «Sí, sí llegó» (hay que esperar el plazo, que lo cierra bien). No sale dinero de más.
- [ ] **→ 9b** · Visitas «Lista» sin cerrar (23 dic, D-3), lo que queda: (1) la que tenía una Ayuda y la resolvió el equipo después de 60 días no se cierra sola: la cierra el negocio o el cliente; falta que el equipo la pueda cerrar desde su cola; (2) la de más de 60 días sin Ayuda no se cierra ni se cobra y hoy no sale en ninguna cola del equipo.
- [ ] **→ 9b** · **BLOQUEA ABRIR Comida, Mercados y Tiendas con envío:** «Nadie abre» pide dos llamadas con número oculto y hoy están apagadas (`reparto.llamada_oculta`). Mientras tanto solo se puede cerrar como «No pudimos llevarlo»: el cliente que no abrió recupera todo y el negocio pierde la comida. Hace falta: (1) la cuenta de voz de Telnyx con su número y sus claves en los secretos del entorno; (2) los topes de gasto por viaje y del mes, en Configuración; (3) una llamada real de prueba en cada tramo (Comida, Mercado y Tienda), con la persona sin contestar, y comprobar que cuenta como prueba; (4) encender el interruptor por ciudad. (A-1, 23 dic)
- [ ] **→ 9b** · **BLOQUEA CERRAR Comida:** un pedido programado con el local cerrado vence a los 10 minutos de reloj, antes de abrir (Comida y Mercados; probado el 23 dic). Se pierde el pedido y la tarjeta se suelta sola. Se arregla con la función común del plazo (migración 0596); los textos dejan de prometer «10 minutos» con el local cerrado. En Comida en efectivo, además, no sale aviso de que venció.
- [x] **→ 9b** · Mercados aceptaba pedidos con la pausa puesta o con «cerrado hoy», y «Mucho trabajo» no corría las horas. Arreglado en A-2 (23 dic; `pruebas/e2e/merc-pausa.cjs`).
- [ ] **→ 9b** · **BLOQUEA ENCENDER una ciudad fuera de la hora del Este:** 172 archivos de la app y sus librerías tienen escrita la zona «America/New_York» (contados el 23 dic con grep). Las cinco ciudades de hoy están en esa hora y se ve bien; en Chicago, Houston o Los Ángeles las horas de pedidos, apartados y paneles saldrían corridas. Pasan a la zona de la ciudad del negocio (`cities.timezone`), con un guardián que no deje entrar una nueva.
- [ ] **→ 9b** · «Ordenar» en las listas no cuenta los encargos: un negocio de Comida sin tarjeta y sin efectivo al recoger que sí toma encargos en efectivo sale con «Ver menú» (hoy no hay ninguno así). Se suma en `lib/pide-en-app.ts`.
- [ ] **→ 9b** · Disputas (C-5b): en Mi cuenta y en Apartados, un cobro que el banco le devolvió al cliente por una disputa perdida se sigue leyendo «PAGADO»; `COBRO_SQL` (`lib/como-se-pago.ts`) no mira `disputes`.
- [ ] **→ 9b** · **BLOQUEA ENCENDER Belleza** (23 dic, ED): su especialidad de tatuaje y 13 sugeridos piden `permiso_arte_corporal`, que no tiene regla en ningún estado. Hace falta su licencia y su regla (como la 0690 de Comida) antes de encender la categoría.
- [ ] **→ 9b** · **BLOQUEA ENCENDER Fiestas** (23 dic, ED): sin regla en ningún estado `inspeccion_inflables` (1 especialidad y 4 sugeridos), `certificado_dron_faa` (1 especialidad; es federal) y `licencia_transporte_pasajeros` (1 especialidad). `alimentos` ya tiene la suya (0690).
- [ ] **→ 9b** · **BLOQUEA ENCENDER Mercados** (23 dic, ED): `licencia_cerveza_barril` sin regla en ningún estado (1 sugerido, apagado).
- [ ] **→ 9b** · **BLOQUEA ENCENDER Tiendas** (23 dic, ED): `licencia_comerciante_segunda_mano` sin regla en ningún estado (1 sugerido, apagado).
- [ ] **→ 9b** · **BLOQUEA ENCENDER Profesionales** (23 dic, ED): `caa` (2 sugeridos) y `ea` (1 sugerido) sin regla en ningún estado, apagados; las dos son federales (IRS).
- [ ] **→ 9b** · Permisos de comida, **lo de Pennsylvania que sigue por confirmar** (23 dic, ED): 10 de las 15 filas de `license_guides` (0690) se comprobaron en su documento oficial; 5 siguen sin confirmar y solo las ve el equipo. **Hazleton** (comida preparada y móvil): las dos listas del estado, de 2015, se contradicen sobre quién inspecciona; lo resuelve una llamada al Departamento de Agricultura o su buscador de jurisdicción. **Scranton** (preparada y móvil): falta la oficina y el nombre del permiso. **Reading** (venta ambulante): el permiso de salud lo da su Health Office; falta si la calle pide otro. Sin fila, porque no se sabe quién lo da: venta ambulante en Hazleton, Wilkes-Barre y Scranton. Confirmar una es una migración: falta la pantalla en el Super Admin.
- [ ] **→ 9b** · Permisos de comida, **para el abogado** (23 dic, ED): (1) si el chef que cocina en casa del cliente necesita licencia, y cuál (los documentos oficiales abiertos no lo dicen; preguntarlo también al Departamento de Agricultura); (2) si basta con lo que dice el estado sobre el registro de cocina de casa: solo comida que no necesita frío ni mantenerse caliente, y venta directa al consumidor. Un almuerzo cocinado no entra: decidir si «Comida casera» y «Cocina de fin de semana» deben pedir el de comida preparada. Hoy las dos especialidades piden su permiso y ninguna pantalla dice que la ley lo exija.
- [ ] **→ 9b** · **La página «no existe» es la de fábrica, en inglés** («404 This page could not be found»): la app no tiene `not-found.tsx`. Falta la nuestra, ES/EN, con salida al inicio y al buscador (diseño y OK del fundador); sale con cualquier enlace viejo o mal escrito.
- [ ] **→ 9f** · **PENDIENTE de decidir por el fundador (22 dic, sale de DF): el cargo de servicio cuando falta algo DESPUÉS de cobrar** («Faltó algo» del mayoreo y las devoluciones de Ayuda, también en Comida). DF no lo cubre: hoy queda como estaba, sin una regla nueva.
- [ ] **→ 9b** · Plazo del negocio según su horario, segunda subida (23 dic, H-1b; reglas en `docs/diseno/plan/plazo-del-negocio.md`, filas y líneas en su lista `POR_RELOJ`, `guardianes/fragmentos/plazo-del-negocio.mjs`): mesas y noche (`reservas.ts`, `noche-reservas.ts`), hoy 30 y 60 minutos de reloj. Cada función arreglada sale de la lista, y su pantalla dice la hora límite con su día. Migraciones 0720 a 0749.
- [ ] **→ 9b** · Plazo del negocio, segunda subida: fiestas, inscripciones, apartados con envío y plan de pagos, encargos y viajes (`fiestas-reservas.ts`, `inscripciones.ts`, `apartados.ts`, `apartados-encargo.ts` con `encargos.ts`, `viajes.ts`). Con dinero retenido, nunca más de 144 horas desde el envío; el filtro de fechas de los encargos usa la misma cuenta; quitar «24 h» fijo de sus pantallas y avisos (`fiesta_exp`, `biz_fiesta`, `biz_fiesta_visita`).
- [ ] **→ 9b** · Plazo del negocio, segunda subida: pre-estimados, presupuestos, preguntas por una pieza y evento privado (`solicitudes.ts`, `evento-privado.ts`): 24 o 48 horas y al menos 4 con el local abierto; con varios negocios, el plazo más largo de los elegidos (regla 11). Con ellos, las cifras públicas del tiempo de respuesta (`panel-actividad.ts`, `svc_resp_ciudad_rehacer`).
- [ ] **→ 9b** · **BLOQUEA ABRIR** · Plazo del negocio en Comida programada y Mercado con el local cerrado (`pedir.ts`, `mercado.ts`): vencen a los 10 minutos de reloj. Lo lleva Productos con `plazo_negocio`; al arreglarlo, sus dos líneas salen de `POR_RELOJ`.
- [ ] **→ 9b** · «Booking es una solicitud» en español (23 dic): sigue en las fichas de Belleza, Doctores y Profesionales (`Servicios.tsx`, `Salud.tsx`, `Pro.tsx`); en Hogar, Auto y la vista previa del panel ya dice «Es una solicitud».
- [x] **→ 9b** · Seguridad · S-87 (24 dic): reponer la visita de un plan con la razón «lic_vencida» y con «silencio» está previsto en `apps/web/lib/cita-razones.ts` y se conecta al juntar Hogar 2 (`reponerVisita(c, opId, razón)`; hoy se repone por su forma de antes). Al conectarlas, se les quita `prevista` y nacen con su prueba. **Cerrado el 26 dic:** la visita se repone con la licencia vencida (`citas-flujo.ts`) y cuando nadie marca (`citas-salidas.ts`); prueba `plan-meses-botones`.
- [ ] **→ 9b** · Visita a domicilio empezada que nadie termina (26 dic): hoy se avisa al negocio a las 48 h y pasa al equipo a las 96 h. Queda preguntar también al cliente, el botón «Sigo en esto» del negocio y devolver sola a las 48 h si nadie contesta y no hay nada aprobado. El paso al equipo solo mira hasta el día 14: si un caso de «No ha llegado nadie» se cierra después («Ya llegaron», o el equipo dice que siga), la visita ya no pasa sola (31 dic).
- [ ] **→ 9b** · Cuando el cliente cancela porque nadie llegó (26 dic): que el negocio pueda contestar «Sí fui». No mueve dinero.
- [ ] **→ 9k** · Herramienta del CI (24 dic; va sola, después de la puerta de la fase 9): `scripts/ci/subir.mjs --dirigida` no hace caso de `--ensayo` y lanza de verdad. Tiene que decir qué lanzaría y no lanzar nada, como `--repaso --ensayo`.
- [ ] **→ 9k** · Herramienta de pruebas (24 dic; va sola): las suites «al revés» cuentan `ESTADO.md` (fuera de git; lo reescribe el arranque de cada sesión) como un cambio del árbol. Una roja falsa canceló la dirigida 51515982160 con las 80 siembras cazadas.
- [ ] **→ 9k** · Pruebas que dependen de la hora (24 dic): visita-cambiar falló a las 23:56 de Pensilvania y pasó después de medianoche (mirar primero si es la app al cruzar el día); compa7e compara dos fotos de Hoy y «AHORA» puede pasar a «HACE…» entre una y otra.
- [ ] **→ 9k** · Rojas una vez y verdes al repetir en base limpia, sin causa (24 dic): din9paga y prov9v.
- [ ] **→ 9k** · Pruebas de Fiestas (24 dic): fiestas-sin-cambios sale roja (26/27) si alta-respuestas corrió antes en la misma base: compara también el negocio que esa prueba dejó publicado, y su servicio, creado con el catálogo encendido, pide ubicación al encenderlo. En base recién sembrada da 27/27. Que la foto mire solo negocios de la semilla.
- [ ] **→ 9k** · Reseñas: cuando S-97 esté en main, una sola lista de categorías con aviso neutro (hoy también la llevan resenas.ts, partes-cierre.ts y negocio-se-fue.ts).
- [ ] **→ 9k** · Videos retenidos: validar en otra migración `media_owner_kind_check` y `media_video_quitado` (1129); decidir cuánto se guardan los archivos de una subida de video que no terminó; probar a la vez retener un video y borrar la cuenta; revisar cada cierto tiempo las copias aparte que no tengan su fila.
- [ ] **→ 9k** · Videos: medir videos_por_conciliar con 50 000 videos. Con un iPhone real, comprobar que el video privado del panel se puede adelantar.
- [ ] **→ 9o** · Probar el vaciado real de Cloudflare con un video pedido por partes.
- [ ] **→ 9k** · Camión de comida: pone su lugar en Panel › Dirección y mapa, que pide calle, número y código postal. DoorDash deja al camión cambiar de lugar cada día o compartir su GPS; aquí falta.
- [ ] **→ 9k** · Mercados: una disputa perdida no sale en «devuelto» de Transacciones; si la conciliación corre con una retención de más a medio soltar, sale como diferencia; mientras el mercado corrige, la línea del cliente enseña el peso nuevo con el precio estimado; la Ayuda del equipo suma los cobros del mercado sin prueba propia.
- [ ] **→ 9k** · INESTABLE, causa desconocida · a2-ui-panel en iPhone SE con WebKit (24 dic). Dueño: Arreglos, con el CI (aquí no hay WebKit). En 51476341837 falló «y vuelve a sonar»
      (con arreglo ya hecho); en 51569437108, dos veces, «Sin conexión en vivo… cada 15 segundos y no suena». En Chromium a ese ancho y en iPad pasa. Si vuelve a fallar, la prueba dice qué
      enseñaba la franja, cuántas veces se reconectó y qué le contestaron.
- [ ] **→ 9k** · Causa desconocida · c6-dieta-ui en iPad con WebKit (24 dic, 51569437108, dos veces): en la vista de computadora, «ALERGIAS Y DIETA» no llega a estar viva en 15 s. En la de
      teléfono de esa misma corrida pasa, y en Chromium a 1194 de ancho está viva enseguida. Dueño: Comida 2, con el CI.
- [ ] **→ 9k** · Lo que se escribe antes de que la pantalla termine de conectar se pinta y se pierde (24 dic): en «Pedir a hasta 3» de Autos, con el JavaScript demorado 2,5 s, la nota escrita queda en
      «0 / 500» y el botón sigue apagado. auto-fam-flota salió roja por eso (la prueba ya espera). Falta mirar la app: con señal lenta le pasa a una persona, y puede pasar en cualquier formulario.
- [ ] **→ 9k** · Pruebas inestables vistas el 24 dic (corrida 51569437108), ya arregladas; se cierra con tres corridas seguidas en verde:
      `beta8f` («la respuesta no espera a simbolizar» comparaba dos relojes, 1 ms; y agitaba antes de que la app escuchara, de ahí el TimeoutError) y
      `barr9t9b` (los errores que otra prueba dejó sin avisar llenaban el lote de diez).
- [ ] **→ 9b** · **BLOQUEA ENCENDER Iglesias y Noche** (23 dic): el Super Admin ve el programa por noche, las fechas especiales y el enlace de transmisión, pero no puede ocultar uno suelto; falta esa acción (cierres Ig-8 y No-9).
- [ ] **→ 9b** · **Mi casa (H-7)** (23 dic): no guarda fotos ni recibos.
- [ ] **→ 9b** · **Mi casa y Mis vehículos** (23 dic): el texto de un recordatorio escrito por la persona se ve en el registro de Notificaciones del Super Admin.
- [ ] **→ 9b** · **Fusionar cuentas** (23 dic): `lib/datos/fusionar.ts` no mueve las direcciones que chocan con el índice parcial (ya pasaba antes).
- [ ] **→ 9b** · **Recordatorios del carro** (23 dic): el barrido marca como avisado aunque el aviso falle; en la casa ya está arreglado.
- [ ] **→ 9b** · **Buscador** (23 dic): el de Recomendar aún encuentra por la calle, y «snap» suelto siempre filtra por EBT.
- [ ] **→ 9b** · **Niños** (23 dic): la etiqueta y el filtro «Con licencia» se recalculan con la fecha de vencimiento; va en Ni-2.
- [ ] **→ 9b** · **Condición para encender Doctores** (23 dic): la licencia vencida todavía no frena citas nuevas; espera la función única de licencia vigente (Pendientes).
- [ ] **→ 9b** · **Doctores** (23 dic): las filas de `health_settings` que ya tenían $85 no se tocaron: hoy son solo de ejemplo.
- [ ] **→ 9b** · **Super Admin, Auditoría** (23 dic): enseña solo las 50 últimas filas, sin filtro por acción ni persona.
- [ ] **→ 9b** · **Avisos después de contestar** (23 dic): no se repiten si el servidor cae de golpe en ese instante; garantizarlo pide una tabla de pendientes.
- [ ] **→ 9b** · **Seguridad · S-65** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic).
- [x] **→ 9k** · Toda la app (24 dic): con señal lenta, lo escrito en un formulario recién abierto no contaba. Es el mismo de abajo («Toda la app (25 dic)»); arreglado con `apps/web/app/LoEscrito.tsx`.
- [ ] **→ 9b** · S-47 · Quedan puntos menores de papeles; el detalle lo tiene la coordinación.
- [ ] **→ 9k** · Mensajes por WhatsApp y SMS del negocio: solo hay plan, nada construido. No se empieza hasta que el fundador lo pida.
- [ ] **→ 9k** · Fiestas no se enciende sin P5 y sin dos arreglos menores de su reserva (la devolución al cancelar una fecha y el reenvío del mismo intento para otro día); el detalle lo tiene la coordinación.
- [ ] **→ 9k** · Devoluciones que salen solas: dos arreglos menores del carril de Planes (el texto del aviso en Salud y el reintento de una operación de cierre rechazada); el detalle lo tiene la coordinación.
- [ ] **→ 9k** · Comida C-6, piezas 9 y 10, no construidas: enganchar combos, libras y opciones con cantidad al carrito, el pago, el tablero y «Volver a pedir», con su Super Admin, ayuda, capturas y revisión. menu_completo y carta_foto siguen apagados.
- [ ] **→ 9k** · Comida: los 7 huecos de docs/diseno/plan/relevo-comida2.md (ninguno frena abrir).
- [ ] **→ 9q** · Velocidad: al reanudar los pagos de un negocio, la consulta que suma las devoluciones pendientes (lib/frenar-negocio.ts > porDevolver) no tiene índice propio. Medirla con volumen real y añadirlo si pasa del presupuesto.
- [ ] **→ 9b** · **Seguridad · S-47** · lo que queda, pendiente; bloquea abrir (documento privado).
- [ ] **→ 9b** · CI, pieza que va sola: `contexto-imagen.test.sh` cae si Docker Hub limita las bajadas (429). Reintentar con espera o una copia de la imagen, sin dejar de fallar si no pudo mirar (24 dic).
- [ ] **→ 9b** · Restaurante cerrado: en «Populares» los platos se ven normales pero al tocarlos no pasa nada; en la lista de abajo sí salen apagados. Que abran la ficha solo para mirar, o que se vean apagados (24 dic).
- [ ] **→ 9b** · Bienes Raíces no se enciende sin Br-5 y Br-6 (24 dic).
- [ ] **→ 9b** · Pruebas y la hora: faltan por mirar las que usan negocios propios con horario de 06:00–22:00, 08:00–20:00 o 09:00–18:00 (hogar-medida, llanta-cantidad, hogar-promesas, belleza-catalogo, pro-catalogo, impuesto-cobro, prd2-*, tie0-*, vivo-motores), las reservas para «hoy» y Mandao de madrugada; las de platos ya tienen su negocio abierto todo el día (24 dic).
- [ ] **→ 9b** · **BLOQUEA ABRIR** · 0806 crea sus comprobaciones y su índice sin `concurrently`/`not valid`: vale en el sandbox; con producción encendida y datos, va en dos pasos (23 dic).
- [ ] **→ 9o** · Con producción encendida, una migración que quita permisos de lectura al rol de Analítica (como la 0809) va en el despliegue siguiente al de la app que deja de usarlos (24 dic).
- [ ] **→ 9b** · Super Admin: pantalla para ver y cambiar qué subcategorías son delicadas y cuáles puede leer El Compa (hoy solo por migración) (23 dic).
- [ ] **→ 9b** · El borrado por plazos (notas de citas, datos de Niños) recorre todo de una vez: por lotes antes de tener volumen (23 dic).
- [ ] **→ 9b** · Una vacante publicada o en pausa sin fecha de fin nunca cierra sus solicitudes: falta el barrido (23 dic).
- [ ] **→ 9b** · Un caso de Profesionales abierto más de 60 días pierde su nota (23 dic).
- [ ] **→ 9b** · Niños por mes o por semana: comprobar que su plazo de borrado empieza cuando se cierra la inscripción por «¿Sigue viniendo?» (Ni-1, 1201) (24 dic).
- [ ] **→ 9b** · Alta: la comisión de mercado que se enseña usa la regla de pedidos y el cobro la suya; hoy las dos son 10 %. Unificar antes de cambiar una (24 dic).
- [ ] **→ 9b** · Alta: el aviso «ya puedes cobrar» no sale con el `account.updated` real de Stripe (`lib/stripe-eventos.ts`) (24 dic).
- [ ] **→ 9b** · Renta: qué hacer con «La recogió» si el negocio pierde su cuenta de cobro a mitad (24 dic).
- [ ] **→ 9o** · Profesionales PR-1: vuelta atrás de la 1180. Antes de volver a la app anterior, correr el `update` escrito en la cabecera de la migración (24 dic).
- [ ] **→ 9b** · Profesionales PR-1: una consulta en espera de total de más de 30 días que ya exista al estrenar se cierra sin recordatorio previo. Comprobar si hay alguna antes de encender (24 dic).
- [ ] **→ 9b** · Profesionales: los 12 meses de Ayuda del caso entran con PR-2a (24 dic).
- [ ] **→ 9b** · «No se renovó tu patrocinio» llega a los dueños; si quien paga es otra persona, no le llega (24 dic).
- [ ] **→ 9b** · Al volver a «rentan silla», una combinación de opciones con precio guardado puede quedar sin precio y no reservarse hasta ponerlo (no cobra de más) (24 dic).
- [ ] **→ 9b** · H-3 · Siete servicios que piden permiso siguen apagados hasta la respuesta del abogado (24 dic).
- [ ] **→ 9b** · **BLOQUEA ABRIR** · H-3 · Poner personas y teléfonos reales en la guardia de seguridad, y el envío de SMS real (hoy, simulador) (24 dic).
- [ ] **→ 9b** · H-3 · Quitar `con-seguro` y `con-licencia` de los negocios de ejemplo que no tienen nada que lo respalde (24 dic).
- [ ] **→ 9b** · Tope del depósito · Falta enganchar 0835–0837 al aprobar un presupuesto (Auto) y cobrar el resto al terminar (24 dic).
- [ ] **→ 9b** · Transacciones › Cancelar pedido con uno al por mayor: probado por el motor, falta su prueba en navegador (24 dic).
- [ ] **→ 9b** · **Error a la vista** (24 dic, `lib/ver-aviso.ts`): Tu cita (`cita/[num]/Estado.tsx`), los presupuestos (`pre/[num]/`) y las pantallas nuevas del Paquete 5b (puestos, mayoreo, caso profesional) ya usan la pieza, comprobadas con tipos; falta provocar el fallo en el navegador en ellas. — _24 dic: lo que falta («Falta: …») ya se ve en el navegador en puestos, mayoreo (cliente y panel), el link del Mandao y «Llamar al repartidor» sin señal; quedan caso profesional, garantía de Confianza, trámite del panel, Tu cita, presupuestos y la carta por foto._
- [ ] **→ 9b** · **Error a la vista** (24 dic): solo por lectura del código, sin provocar el fallo en el navegador, quedaron las pantallas de Repartidor, Puerta, Super Admin, Mandao y Soporte que ya usan la pieza.
- [ ] **→ 9b** · **Reservar cita en una pantalla baja** (24 dic): a 1440 × 900 la columna del pago es más alta que la ventana y su botón queda por debajo (y 1009 al cargar) hasta bajar casi toda la página. El aviso sí se ve. Falta decidir el arreglo de la columna (botón siempre a la vista), en teléfono no pasa.
- [ ] **→ 9b** · **«Guardar» apagado sin decir por qué** (24 dic): hay editores del panel que no traen ninguna nota de lo que falta (cupones, encargo de un producto, novedades en varios casos, categoría del menú sin nombre o sin días, textos cortos de Iglesias). La barra de «Guardar» ya enseña las notas marcadas `falta`; falta escribir la de esos.
- [ ] **→ 9b** · **Acciones que fallan sin decir nada** (24 dic): sin recorrer como clase. Vistas de paso: elegir el vehículo principal (`cuenta/vehiculos/Vehiculos.tsx` y `Oficios.tsx`), usar o quitar un seguro (`cuenta/seguros/Seguros.tsx`) y borrar una dirección (`cuenta/direcciones/[id]/Editor.tsx`).
- [x] **→ 9o** · Puerta de apertura (24 dic) — construida: la máquina de producción cuenta las casillas abiertas de este documento en el commit exacto y no despliega con una abierta, sin excepciones. Guardián `puertaDeApertura`.
- [ ] **→ 9o** · **BLOQUEA ABRIR** · Seguridad · S-49: lo que queda (documento privado).
- [ ] **→ 9o** · Al encender producción, poner `TOLATINO_OK_IDENTIDADES` en los secretos del entorno (quién puede dar el OK). Sin ese dato la máquina no despliega (24 dic).
- [ ] **→ 9b** · Una cita que nadie marcó (KC): cuando se junte Hogar 2, la visita de un plan que se cierra sin contestar se repone; el sitio está señalado en `citas-salidas.ts` › sinMarcar (24 dic).
- [ ] **→ 9b** · Una cita que nadie marcó (KC): el taller contesta «Sí, se hizo» o «No se hizo» (la revisa el equipo); su «No llegó» todavía no existe (va en otra rama). Al juntarla, ese botón toma el lugar de «No se hizo» en la misma fila del panel (24 dic).
- [ ] **→ 9b** · Traspaso: probar con Stripe real la devolución de un cobro en camino y la de un patrocinio de evento (24 dic).
- [ ] **→ 9b** · Traspaso: la cuenta de Stripe sigue a nombre del dueño anterior hasta que se conecte otra (Alta y S-72) (24 dic).
- [ ] **→ 9b** · CTA-2: quitar el freno de cambio de dueño (cobraPorLaApp) en el commit que suelte la cuenta de cobro (Alta y Equipo) (24 dic).
- [ ] **→ 9b** · S-72 (VIII): no se sirve sin la parte de eventos de Equipo (1247, corre después de la 1147) (24 dic).
- [ ] **→ 9b** · intento-nuevo.cjs falló una vez en 47 corridas: si vuelve, guardar su salida y sim_intents (24 dic).
- [ ] **→ 9b** · IX: al vencer o retirarse una licencia, lo escrito a mano ya publicado sigue hasta el siguiente guardado (24 dic).
- [ ] **→ 9b** · IX: si el dueño quita un artículo con la revisión abierta, su caso queda abierto (24 dic).
- [ ] **→ 9b** · IX: un negocio sin punto en el mapa no puede recibir delivery y el mensaje culpa a la dirección del cliente (Productos) (24 dic).
- [ ] **→ 9b** · Colas > Rechazar: la nota salió vacía una vez en computadora, sin causa conocida (24 dic).
- [ ] **→ 9b** · Videos: probar en un iPhone real que el video privado del panel se puede adelantar (24 dic).
- [ ] **→ 9b** · Videos: medir videos_por_conciliar con 50 000 videos (24 dic).
- [ ] **→ 9b** · Validar en otra migración `media_owner_kind_check` y `media_video_quitado` (1129) (24 dic).
- [ ] **→ 9b** · Decidir cuánto se guardan los archivos de una subida de video que no terminó (24 dic).
- [ ] **→ 9b** · Probar a la vez retener un video y borrar la cuenta (24 dic).
- [ ] **→ 9b** · Revisar cada cierto tiempo las copias aparte que no tengan su fila (24 dic).
- [ ] **→ 9b** · Cuando S-97 esté en main: una sola lista de categorías con aviso neutro (hoy también la llevan resenas.ts, partes-cierre.ts y negocio-se-fue.ts) (24 dic).
- [ ] **→ 9o** · Seguridad · S-84: probar el vaciado real de Cloudflare al quitar una foto y con un video pedido por partes (24 dic).
- [ ] **→ 9b** · Venta de Autos · AUT-29: en la ficha del concesionario, decir que el texto de los retiros de NHTSA es oficial y viene en inglés (24 dic).
- [ ] **→ 9b** · Venta de Autos · AUT-30: en el panel, una precalificación o una oferta por tu carro no es una «visita» ni lleva dirección; comprobar lo que falta (24 dic).
- [ ] **→ 9b** · Venta de Autos · AUT-55: el enlace de un carro oculto dice que el negocio no está; que diga que ese carro ya no está a la vista (24 dic).
- [ ] **→ 9b** · Venta de Autos · AUT-59: la oferta por tu carro pregunta año, marca, modelo, millas y estado (24 dic).
- [ ] **→ 9b** · Autos: prueba propia para AUT-6, 7, 8, 14, 51, 63, 64, 74 y 76, que hoy solo se miraron en el código y en pantalla (24 dic).
- [ ] **→ 9k** · Pruebas INESTABLES del 24 dic (fallaron una vez y pasaron al repetirlas): `compa7d` (tiempo de espera, aquí) y `din9sf-cargos` (corrida 51661679259). Sin causa todavía.
- [x] **→ 9k** · `mandao-sin-sms`, INESTABLE (corrida 51995275827, 26 dic). Causa vista: la prueba leía la cola antes de que se anotara que el número pidió no recibir mensajes. La app lo mira antes de contar un intento. Arreglada en la prueba (`1d26bb8a1`).
- [ ] **→ 9k** · «Cáscaras», Android, INESTABLE (51122104907 y 51655587491): `ruta` llega antes de que la página tenga el puente. `apps/mobile/scripts/humo-android.sh` espera 10 s fijos; que espere a `Capacitor.nativePromise`, con tope, y escriba el error en vez de «undefined». Sube solo (herramienta del CI).
- [ ] **→ 9k** · «Cáscaras», Android, INESTABLE, otra causa (51655587491 con Puerta y la de `main` del 24 dic con la del cliente): la app se cierra al abrir justo tras «Failed to find ColorBuffer» del emulador gráfico. Al repetir, abre bien.
- [ ] **→ 9k** · En envíos, patrocinio y solicitudes, si el mismo envío llega dos veces a la vez, el segundo recibe un error en vez de la respuesta del primero. No hay doble cobro (24 dic).
- [ ] **→ 9k** · Seguridad · S-132: antes de encender producción.
- [ ] **→ 9b** · Autos (recorrido del 24 dic) · Super Admin › Transacciones: tras devolver toda una cita, la fila sigue diciendo la comisión entera (C-4835, «$56.23»). Es solo el texto: la comisión se devuelve en proporción (`lib/admin-tx.ts:27`).
- [ ] **→ 9b** · Autos (recorrido del 24 dic) · Panel › «Tiene razón», después de que el equipo devolvió todo, dice «No pagó nada en la app» cuando sí pagó.
- [ ] **→ 9b** · Autos (recorrido del 24 dic) · Panel › «No puedo» rechaza una cita pendiente con un solo toque, sin preguntar.
- [ ] **→ 9b** · Autos (recorrido del 24 dic) · «Preguntar algo» desde un pre-estimado abre «Consulta general», sin decir de qué solicitud es.
- [ ] **→ 9b** · Autos (recorrido del 24 dic) · Mis vehículos sin señal: «Actualizar millaje» dice «Revisa el millaje» y «Quitar» dice «Recarga la página», en vez de «Revisa tu conexión». No se guarda nada en falso (`cuenta/vehiculos/[id]/Historial.tsx:53-54`).
- [ ] **→ 9b** · Autos (recorrido del 24 dic) · El aviso de que el equipo quitó un acceso dice «El motivo está en Equipo», y ahí no sale ni el motivo ni que está sin acceso.
- [ ] **→ 9b** · Autos (recorrido del 24 dic) · Una precalificación u oferta ya pasada ofrece la ayuda de la prueba de manejo («¿El precio en la puerta fue más…?»).
- [ ] **→ 9b** · Autos (recorrido del 24 dic) · Un taller a domicilio cuya dirección no encuentra el mapa no puede poner el punto a mano en Dirección y mapa: tiene que ponerlo el equipo.
- [ ] **→ 9b** · Autos (recorrido del 24 dic) · Al cerrar por días con citas dentro, si el dueño no decide qué hacer con ellas, al cliente no se le avisa solo (resto de AUT-85).
- [ ] **→ 9b** · Bienes Raíces: un negocio sin ninguna especialidad a la vista conserva la etiqueta «sin seguro social», porque sin especialidades su tipo vuelve a ser «renta» (`filtros_a_la_vista`, 1207) (25 dic).
- [ ] **→ 9b** · Autos (repaso de A2, 24 dic) · El panel enseña «No llegó» todo el día de la cita, y solo después de «Sí, no llegó» dice desde qué hora se puede. El servidor ya lo impide antes.
- [ ] **→ 9b** · Autos (repaso de A2, 24 dic) · Cuando el taller calla ante un «Sí fui», su panel lee un texto escrito para el cliente («vale que sí fuiste… vuelve a ti»).
- [ ] **→ 9b** · Autos (repaso de A2, 24 dic) · En inglés, la cita y el panel enseñan en español lo que la app escribió por el cliente: «Sí fui a mi cita.».
- [ ] **→ 9o** · Antes de producción · **Velocidad · `subcategorias_a_la_vista` (1207):** con 2.000 negocios con control tarda 1,0 s en el CI y de 2,0 a 3,4 s en una máquina cargada; el tope de la prueba es 1,5 s y no se sube. La 1207 decía centésimas con 1.000: mirar si cambió con la 1235, porque `permiso_vigente` busca la licencia negocio por negocio. Dueño: Niños/Deporte (S-106).
- [ ] **→ 9b** · «Tus puertas»: ordenar por cercanía y no por creación (tope de 40) (25 dic).
- [ ] **→ 9b** · Guardián de S-129: cubrir también las redefiniciones con prefijo `public.` (25 dic).
- [ ] **→ 9b** · Autos: la visita para ver un carro en el lote dice «Cancelar la verlo en el lote» y «Tu verlo en el lote»; ponerle un nombre que concuerde (VisEstado) (25 dic).
- [ ] **→ 9b** · Mercado con repartidor o DoorDash: la tarjeta se mira al pasar a «listo» y al salir; «entregado» lo marca quien lo lleva y no vuelve a preguntar. Si la retención muere en el camino, queda la alerta y un aviso a cada parte (25 dic).
- [ ] **→ 9b** · La alerta «no se pudo soltar» de una retención que se soltó más tarde sin operación la cierra el equipo a mano: que se cierre sola al comprobarlo (25 dic).
- [ ] **→ 9b** · Autos (cierre de A2, 25 dic) · Un negocio abierto 24 horas no puede aceptar directamente una cita que cruza la medianoche: el horario se mira día por día (`trabaja` en `lib/citas.ts`). Tiene salida («La atiendo igual») y las urgencias no pasan por ahí. El aviso «Ese día ya no abres a esa hora» no es cierto para ese negocio.
- [ ] **→ 9b** · Autos (cierre de A2, 25 dic) · La comprobación de textos de las pruebas al revés (`pruebas/alreves/textos.cjs`) no reconoce la frase «aparece 0 veces en»: un caso sin su texto solo cayó en el CI. Además, 41 archivos usan otro formato y no se miran.
- [ ] **→ 9b** · Autos (cierre de A2, 25 dic) · Menores de la lista de Autos sin hacer: AUT-29 (ficha del concesionario), AUT-30 (en parte), AUT-55 y AUT-59 (`docs/diseno/plan/autos-cierre.md`).
- [ ] **→ 9b** · Autos (cierre de A2, 25 dic) · «Me equivoqué» puede dejar puesto el plazo anterior de la pregunta; por confirmar.
- [ ] **→ 9b** · Autos (cierre de A2, 25 dic) · `docs/ayuda/servicios-citas.md` (líneas 63 y 143): repasar que diga lo mismo que la app.
- [x] **→ 9b** · Autos (recorrido sobre el 7, 25 dic) · Un taller que cobra con tarjeta: antes de que llegue el estimado, la cita del cliente y el panel dicen que el resto del diagnóstico se paga en el local («Efectivo o tarjeta»). Al aprobar se retiene en la tarjeta; el estimado sí lo avisa, con el monto. Falta decirlo desde el principio (`Estado.tsx` y `panel/Citas.tsx`). Mirar si Hogar tiene lo mismo. **Hecho en Auto el 25 dic (addfbdd98):** la cita y el panel lo dicen; entregado para la 10.
- [x] **→ 9b** · Citas con equipo (reproducido el 25 dic sobre el 7; nuevo del 7, no estaba en lo servido) · Si la única persona marcada en un servicio sale del equipo con un trabajo empezado, la cita queda «por asignar» y nadie sale para tomarla, aunque otros reciban citas: el trabajo aprobado no se termina ni se cobra, y cancelar no deja. Sale cuando el dueño recibe citas y se marca en ese servicio, pero la pantalla no lo dice ni lleva ahí. Que el dueño pueda tomar siempre un trabajo empezado, o un botón que lleve a arreglarlo (`lib/citas-negocio.ts`, `pueden`). **Arreglado por Equipo en 6bda6c2a1 y repetido en pantalla por Autos (terminar y cobrar, y cancelar con todo devuelto); servido el 25 dic en 4c290b3e8.**
- [ ] **→ 9b** · Dinero de citas (25 dic) · Un caso raro al cerrar una cita con estimado: lo lleva Transporte y va en la 10. No cobra de más. Se cierra con su prueba.
- [ ] **→ 9b** · Citas a domicilio en Safari (25 dic; lo probó Productos, venía de antes del 7) · En el panel, «No pude entrar» › «Llamar» recarga la página y se pierde lo escrito. La llamada sí queda registrada. Arreglado en la 9 (dbb860f00): no-pude-entrar-ui, con Auto a domicilio, sale verde en el Safari del CI, en iPhone SE y iPad (corrida 51828756784). Se cierra al servirse la 9.
- [ ] **→ 9b** · Visitas a domicilio (31 dic) · «No ha llegado nadie»: servidor, panel y Colas construidos (`docs/diseno/plan/nadie-llego.md`), sin servir. Falta la pantalla de la persona en «Tu cita» y su Ayuda, que lleva Cliente B; con ella entran lo de El Compa, los textos de ayuda y su prueba de punta a punta (en el plan, «Lo que entra con esa pantalla»). Mientras tanto, a la persona no se le ofrece.
- [ ] **→ 9b** · Menor, puede esperar · «No me atendieron» en el local (31 dic, leído en el código): si la persona pidió que To'Latino lo revise y el negocio después empieza la cita, sus pasos siguen frenados hasta que el equipo decida. En una visita a domicilio ya no pasa.
- [ ] **→ 9b** · Menor, puede esperar · Visita cancelada porque no llegó nadie (31 dic, leído en el código): la Ayuda no repite cuánto se devolvió. El dinero vuelve bien, y la cita y el aviso sí dicen el monto.
- [ ] **→ 9b** · Menor, puede esperar · Cita cancelada por el dueño con trabajo aprobado (visto el 25 dic en 6bda6c2a1): la página del cliente dice que vuelve el depósito, pero no que se soltó lo retenido por lo aprobado; eso solo va en el aviso. El dinero queda bien.
- [ ] **→ 9b** · Autos (25 dic) · Ver en un iPhone de verdad la fecha de «Presupuestos» puesta con su selector. En WebKitGTK llega a la página, tecleada y con el valor puesto por un guion; el selector de un teléfono no se puede probar aquí. En el sandbox se podrá abrir cuando se sirva la semilla 0077 (Grúas El Primo cotiza traslados; va en la 10).
- [x] **→ 9b** · Toda la app (25 dic, visto en Auto) · Lo que se escribe en una caja antes de que la página termine de cargar no contaba. Unas veces la caja volvía a quedar vacía («Qué le pasa», al reservar) y otras el texto se quedaba a la vista con el botón apagado («Preguntar por una pieza»: «Dinos qué pieza buscas»), y poner otra vez el mismo texto no lo encendía. **Construido, sin servir:** una sola pieza para toda la app, `apps/web/app/LoEscrito.tsx`, que se lo entrega a la página cuando despierta. No pulsa, envía ni guarda nada; un borrador recuperado manda sobre lo escrito; los códigos de un solo uso quedan fuera. Pruebas: `escrito-antes-caja.cjs` (la pieza sola) y `escrito-antes.cjs` (pieza, reservar, pre-estimado, entrar y pagar).
- [ ] **→ 9k** · Toda la app (25 dic) · Queda un resto pequeño de lo anterior, leído en el código y sin reproducir: en Recomendar y en Publicar un evento, si la persona sigue tecleando justo en el instante en que la página despierta (unas décimas de segundo), puede contar solo lo último y perderse lo de antes. Sin la pieza se perdía igual. Es `apuntar` en `apps/web/app/LoEscrito.tsx`; primero, un caso en `escrito-antes-caja.cjs` que lo enseñe.
- [x] **→ 9b** · Menor, puede esperar · Traslado de vehículos (visto el 25 dic en 5bd1f3b5b): en la hoja del servicio, «Pedir a hasta 3» abre el formulario del traslado, con recoger, entregar y fecha; «Cotizar» abre el pre-estimado general, que solo pregunta dónde está el carro. El pedido se manda igual, pero el transportista tiene que preguntar a dónde va. Lo natural es que los dos botones lleven al del traslado. **Hecho el 25 dic (1bb008a47):** «Cotizar» abre el mismo formulario; entregado para la 10.
- [x] **→ 9b** · Hogar (25 dic, leído en el código) · Lo mismo que ya se arregló en Auto: antes del estimado, con un negocio que cobra con tarjeta, la cita dice que el resto se paga «al terminar la visita», y al responder se retiene en la tarjeta. La pieza (`pagaAlResponder` en `lib/cita-cuenta.ts`) ya está; falta incluir Hogar. **Hecho el 25 dic (be6ea5e7a)**, entregado para la 10.
- [ ] **→ 9b** · Flotas (25 dic, leído en el código) · «Cotizar» en un servicio de flota abre el pre-estimado general, que no pregunta cuántos carros son; «Pedir a hasta 3» sí. Mismo arreglo que el del traslado.
- [x] **→ 9b** · Menor, puede esperar · Traslado de vehículos (visto el 25 dic): en «Entregar», la opción «Otra dirección» dice «Escribe la dirección donde está el carro»; ahí debería decir a dónde se lleva. **Hecho el 25 dic (be6ea5e7a)**, entregado para la 10.
- [ ] **→ 9b** · Si el proceso se corta justo entre soltar a propósito una retención y anotarlo, el vigilante puede mandar un aviso de más («tu banco soltó lo retenido»). No mueve dinero (25 dic).
- [ ] **→ 9b** · (Transporte, antes de abrir) Seis avisos del trabajo del día solo le llegan al dueño porque dicen el monto: `biz_cx_tarde`, `biz_no_recogido`, `biz_sin_recoger`, `biz_dlv_falta`, `biz_may_cx` y `biz_dev_sola`. Que lleguen también a quien lleva «Hoy y pedidos», sin el monto (`sin` de avisarNegocio, en todos los sitios que los mandan), y salgan de la lista «solo del dueño» de `equipo-avisos.cjs`. Va después de servir la 1381 (25 dic).
- [ ] **→ 9b** · (Pedidos, antes de abrir) Si el cliente paga con otra tarjeta en el mismo segundo en que su pedido se cancela por ir tarde, se cancela bien y sin cobro, pero el motivo puede decir que la tarjeta no se dejó cobrar. Solo es el rótulo.
- [ ] **→ 9b** · (Mercado, antes de abrir) Al repartidor de un pedido de mercado sin pago confirmado se le dice que espere cuando toca «Recogí»; en Comida lo lee antes, en su lista. Igualarlo.
- [ ] **→ 9b** · Si la base guarda una solicitud y la respuesta se pierde, la persona ve un error (al reintentar sale bien) y el negocio no recibe el aviso de la solicitud nueva (25 dic).
- [ ] **→ 9b** · Si el lugar confirma una inscripción y la persona la cancela antes de que se cobre, puede llegarle el aviso de confirmada con «no se pudo cobrar». No mueve dinero (25 dic).
- [ ] **→ 9b** · Super Admin › Colas, «Escrito a mano» (25 dic): si el equipo apaga la subcategoría o la categoría con un caso abierto, la ficha sale sin botones y el caso no se puede cerrar desde Colas (`vistoEscrito` en `lib/escrito-a-mano.ts` pasa por la subcategoría viva). Visto solo leyendo el código. Le toca a Super Admin.
- [ ] **→ 9b** · Planes, el cargo de «Cobrar ahora» (S-114, 1383, 25 dic): mientras la app anterior siga viva en un despliegue, cada pasada del barrido toca el pago y la hora de espera vuelve a empezar; el cargo tarda más en volver, nunca vuelve de más. Se arregla en la base (devolver la fila de antes si solo cambia `fee_waived_at`). Le toca a Planes.
- [ ] **→ 9b** · (menor) Mercado, el OK por más (25 dic): si el proceso se corta entre retener lo de más y aprobar, y además la primera tarjeta se cae y se pone otra, lo de más se cobra en la tarjeta anterior y lo primero en la nueva. El total es el que la persona aprobó. Al poner otra tarjeta, soltar también lo de más sin aprobar (`pagarConOtra` en `lib/otra-tarjeta.ts`).
- [ ] **→ 9b** · **Decisión del fundador antes de abrir** (25 dic): pagar con otra tarjeta algo que ya se entregó y no se pudo cobrar. Hoy se avisa a los dos y al equipo, y se ponen de acuerdo; no hay botón. Es una función nueva: compararla antes con el saldo pendiente de Uber y de Instacart. Con la misma decisión: en mercado, tienda, encargos, fiestas y rentas el negocio no puede anotar «Me pagó en persona» lo que la tarjeta no dejó cobrar (en citas sí).
- [ ] **→ 9b** · **Antes de abrir** (25 dic): comprobar que no queda ninguna cita cerrada con «pagado en persona» entero (`local_paid`) y algo todavía retenido en la tarjeta, de antes del 25 dic. Desde ese día se guarda el monto y no puede pasar; las de antes no se corrigieron, y si la tarjeta falla su recibo diría que se pagó todo.
- [ ] **→ 9b** · (menor) Recibo de una cita pagada en persona en dos veces y de dos formas (25 dic): si las dos se anotan antes o durante el cierre con la tarjeta pendiente, el recibo dice solo la última forma. El monto está bien y el historial dice cada una.
- [ ] **→ 9b** · (menor) Apartado pagado en línea y ya recogido (25 dic): si el proceso se corta antes de cobrar y es el barrido quien descubre que la tarjeta ya no se deja cobrar, el equipo tiene su alerta, pero no se avisa a la persona ni a la tienda. Con el aviso de Stripe sí se avisa.
- [ ] **→ 9b** · El barrido, a escala (25 dic, antes de abrir): recorre los negocios uno por uno (cobros por cerrar, retenciones, salidas de cada flujo), así que una vuelta crece con los negocios que haya. Medido aquí: de 15 a 18 s con 853 negocios. Salida: buscar por lote lo que toca hoy, no negocio por negocio, y medirlo con 10,000. Mientras tanto, `cita-plazo-cliente` puede caer en una base muy usada por su corte de 15 s («el barrido se quedó esperando»): no es un bloqueo (con la cita tomada, la vuelta tarda lo mismo) y en base recién sembrada pasa. Ese corte no se sube.
- [ ] **→ 9b** · **Decisión del fundador** (Fogón, cierre, 27 dic): enseñar en la ficha del negocio una venta que todavía no abre. Hoy se comparte su enlace; la ficha solo cambia con dibujo y su OK.
- [ ] **→ 9b** · (Fogón, 27 dic) La ayuda para quien reparte (`docs/ayuda/repartidor*.md`) lleva la audiencia «vecino», porque no existe una de repartidor y quien reparte por su cuenta la tiene que poder leer. El Compa ya no la usa cuando contesta en nombre de un negocio; falta la audiencia propia (migración, `audienciasDe` y su guardián).
- [ ] **→ 9b** · (menor, Fogón, 27 dic) El error por un teléfono en el texto corto sale en el paso 2, no en el campo donde se escribió.
- [ ] **→ 9b** · (menor, Fogón, 27 dic) Cobros: «Qué se cobra» dice la comisión de siempre y no la del Fogón, y lo pendiente no dice de qué pedido es.
- [ ] **→ 9b** · (menor, Fogón, 27 dic) Un enlace a mano sin pagar cuenta como «en carritos» en el panel.
- [ ] **→ 9b** · (menor, 27 dic) El botón de volver del panel se llama «Atrás» también en inglés para un lector de pantalla (`packages/ui/src/panel/Bloques.tsx`): es de todo el panel, no solo del Fogón.
- [ ] **→ 9b** · (menor, Fogón, 27 dic) En inglés, el pedido a domicilio de un Fogón dice «Made to order».
- [ ] **→ 9b** · (menor, Fogón, 27 dic) Super Admin: la fila del pedido no dice que es de un Fogón y junta «no vuelve nada» con «Devuelto en parte».
- [ ] **→ 9b** · (menor, Fogón, 27 dic) El mapa del pedido pide `/api/ruta/vivo` y recibe un 404 antes de que haya viaje.
- [ ] **→ 9b** · (Hogar 2, HGR-65, 27 dic) Con las disputas a cargo del negocio (C-5b), la regla de la comisión que queda (`QUEDA`, `lib/cobros.ts`) también cambia: hoy el neto de un cobro normal no resta lo perdido en la disputa.
- [ ] **→ 9b** · (Hogar 2, HGR-65, 27 dic) Super Admin, Analítica y el reporte diario suman la comisión original (`metricas_resumir`, 0471), antes de lo devuelto y con cargos: no cuadran con Ingresos. Pide migración; la ayuda de Analítica ya lo explica.
- [ ] **→ 9b** · (pruebas, 27 dic) `doc-sesiones` salió inestable en 52086068670: «abrir con motivo no abrió la fila» en 20 s, y pasó al repetirla. Sin causa probada; la misma función está en `adm4m`, `pro-caminos` y `pro-salidas`.
- [ ] **→ 9b** · (pruebas, 27 dic) `prd1-corte-ui` salió inestable en 52112933195: tras elegir la hora y cambiar un precio, «Enviar pedido» no enseñó en 20 s el aviso de que una opción cambió; seguía en el paso 3. Pasó al repetirla y en el repaso. Sin causa probada: hay que descartar que el botón se quede sin respuesta.

## 28 dic · Panel nuevo del negocio (LU), paquete 1 — lo que quedó anotado
- [ ] **→ 9b** · (menor, Panel) Botones de fila: los 30 s con aviso son de la acción, no del refresco. Si la acción sale bien y el refresco se cuelga, siguen quietos, sin aviso, hasta que el navegador corte o se recargue.
- [ ] **→ 9b** · (menor, Panel) Sin red justo después de una acción, la lista se vuelve a pintar cuando vuelve la señal, con los botones ya sueltos: ahí solo vale el margen de 600 ms.
- [ ] **→ 9b** · (Panel nuevo) `panel.limpio` nace apagado y es para todos los negocios a la vez. Encenderlo es del fundador, en Super Admin › Sistema.
- [ ] **→ 9b** · (Panel nuevo, paquetes siguientes) Del dibujo, lo que hoy no existe en el servidor: mandar con DoorDash a mano, anotar una cita, la nota del cliente y la pausa general.
- [ ] **→ 9b** · (Panel nuevo) Menú, Productos, Servicios, Delivery, Cotizaciones, Fogón, Renta y Envíos no tienen interruptor en «Agregar función»: no hay una acción del negocio que los apague.
- [ ] **→ 9b** · (menor, Panel nuevo) Un delivery que lleva tu equipo enseña los cuatro pasos del modelo, pero no se puede marcar listo aparte: el servidor solo lo acepta en un encargo o con DoorDash pedido. Al salir en camino, «Listos» y «En camino» quedan hechos a la vez. Si hace falta el botón «Está listo», se decide con el paquete 2.
- [ ] **→ 9b** · (menor, Panel nuevo) En el teléfono, tocar «Más» con algo sin guardar lo descarta sin preguntar.
- [ ] **→ 9b** · (menor, Panel nuevo) Menú y Productos no tienen botón «Ver mi página»; sale «Ver» al guardar y está en Mi página.
- [ ] **→ 9b** · (pruebas, 28 dic) `plan2m` salió inestable en 52193177148: al abrir «Tu plan» con la renovación vencida y una tarjeta que rechaza, no salió «intento 1 de 3» en 30 s; pasó al repetirla. Sin causa probada; sospecha: el barrido tenía el candado de ese plan en ese momento y la página salió con el estado de antes.
- [ ] **→ 9b** · (pruebas, 28 dic) `fe-turnos` no se corre de 11:40 PM a 12:30 AM de Pensilvania: necesita dos ventanas del mismo día, y a esa hora sale en rojo (así salió en 52224867519). Falta que esa parte sirva a cualquier hora.
- [ ] **→ 9b** · (pruebas, 28 dic) `cobro-tardio-panel-ui` falló una vez aquí, en computadora: los botones bajaron 1 px (el defecto que vigila eran unos 300 px). Seis repeticiones en verde. Sin causa probada; sospecha: la letra que termina de cargar. No se le hace esperar a la letra, porque taparía ese defecto.
- [ ] **→ 9b** · (menor, 27 dic) En un pedido ya cancelado, a «voy a llegar tarde a recoger» El Compa contesta que se está tardando y cómo cancelarlo (visto con el modelo simulado). Falta mirarlo con el modelo real y darle el estado del pedido antes de responder.

## 30 dic · Cliente nuevo (LV, MF), sección 1 — lo que quedó anotado
- [ ] **→ 9b** · (Cliente nuevo) `cliente.limpio` nace apagado y es para todos a la vez. Encenderlo es del fundador, en Super Admin › Sistema, cuando estén servidas las secciones que quiera encender.
- [ ] **→ 9b** · (Cliente nuevo, secciones 2, 3 y 6) Del dibujo del Inicio y de las categorías, lo que todavía no va: «Pedir presupuesto» y «¿Qué carro tienes?».
- [ ] **→ 9b** · (menor, pantalla de hoy) En Negocios, «Verificados», «Con cita», «A domicilio» y «Pago en línea» abren Buscar sin negocios (visto el 31 dic con el interruptor apagado). La pantalla nueva ya los trae; la de hoy no se toca porque la nueva la sustituye.
- [ ] **→ 9b** · (menor, Cliente nuevo) En el mapa nuevo, los botones de acercar, alejar y volver tapan a medias las notas que caen debajo al abrir (dos en Comida, 31 dic). Mover el mapa las enseña.
- [ ] **→ 9b** · (Cliente nuevo) De las 20 pruebas que leían el dibujo de hoy, 16 pasan ya con `cliente.limpio` apagado y encendido (31 dic). Las cuatro que faltan son de otras secciones; quién debe cada una, en `docs/diseno/plan/cliente-nuevo-seccion-1.md`, «Relevo».

## 30 dic · Cliente nuevo (LV, MG), secciones 3 y 6 — lo que quedó anotado
- [ ] **→ 9b** · **OK del fundador** (Cliente nuevo) Del dibujo, lo que hoy el servidor no da y no se inventó: «Ya lo tengo» y «Ya lo recogí», foto de quien reparte, ruta dibujada, «Llega en unos N minutos», «Mandar a mi correo», cupones «Para ti», fotos en citas y avisos, agregar tarjeta fuera del pago, y en Comida por semana «No, terminar antes», «Cambiar mi alergia» y día, hora y código de recoger en el plan.
- [ ] **→ 9b** · **OK del fundador** (Cliente nuevo) Distinto del dibujo por conservar lo de hoy: la propina va en porcentaje con su monto debajo, el efectivo está en la hoja de «Cómo pagas», cancelar es una página, el pago de una venta con fecha va en dos pasos y presupuestos no lleva pestañas.
- [ ] **→ 9b** · (Cliente nuevo) Con `cliente.limpio` encendido, las pruebas que leen el texto de hoy de pagar, pedido, citas, cuenta, urgencias, presupuestos, viajes, planes y fogones se ponen rojas: se pasan al nuevo antes de encender, sin quitar ninguna (con el interruptor apagado siguen verdes).
- [ ] **→ 9b** · (menor, Cliente nuevo) En Mi cuenta, el editor de dirección conserva sus rótulos en mayúsculas: son de la pieza común `app/_dir/DireccionCampo`, que usan todas las pantallas.
## 30 dic · Cliente nuevo (LV, MG), secciones 2 y 5: la página del negocio — lo que quedó anotado
- [ ] **→ 9b** · (Cliente nuevo) `cliente.limpio` sigue apagado. Antes de encenderlo hay que pasar al dibujo nuevo las pruebas que leen la página de hoy (la lista está en el plan `cliente-nuevo-seccion-2.md`); apagado siguen igual. No se quita ninguna.
- [ ] **→ 9b** · (Cliente nuevo, del dibujo, sin dato en el servidor) Guardar un carro o una casa, «Avísame cuando vuelva» y «Avísame cuando quede libre», subasta e ITIN por carro, el mapa de las paradas del camión, el reloj del Fogón que abre pronto, la foto de quien escribe la reseña y las fotos de vecinos.
- [ ] **→ 9b** · (Cliente nuevo) Vistos el 31 dic con datos puestos a mano en la base local; falta verlos con la respuesta del negocio (aceptar, proponer otra hora, vencer): pieza por encargo, cambiar la hora, visita de garantía, fila de clínica, inscripción con depósito y mesa con tarjeta en garantía.
- [ ] **→ 9b** · (Cliente nuevo, páginas de después de enviar) «Tu inscripción» sigue con el dibujo de hoy; la visita de garantía ya enviada dice «Solo pagas el trabajo que apruebes» (es sin cargo); una cotización sin precio dice «Precio cerrado $0»; la cita por video enseña la dirección de la oficina; y a llevar un carro se le llama «mudanza».
- [ ] **→ 9b** · (Cliente nuevo) Iglesias: la próxima misa se calcula con el horario y no sabe de cierres ni vacaciones; la lista de fechas debe venir del servidor.
- [ ] **→ 9b** · (menor, ya estaba) Mayoreo: «Cancelas gratis hasta …» puede enseñar una hora que ya pasó si recoges a menos de 24 horas.
- [ ] **→ 9b** · (menor, ya estaba, textos) «Elige el sesión» y «Elige el temporada» en inscripción, «1 semanas», «Faltan 1 días» en la fiesta de hoy, y la guardería con beca que dice «$0 al mes» junto a «Total gratis».
- [ ] **→ 9b** · (menor, ya estaba) Un paquete de viaje de 12 horas dice «Dura 10 horas»: el cálculo tiene un tope de 600 minutos.

## 30 dic · Cliente nuevo (LV, MF), sección 4 — lo que quedó anotado
- [ ] **→ 9b** · (prueba, de antes) `ayuda2i` depende del día y la hora: siembra una ayuda de «hace 25 horas», pero el plazo cuenta las horas con el negocio abierto (`help_requests.respond_by`, 0598). Falló de noche, tres de tres, sobre base recién sembrada. Debe poner `respond_by` vencido.
- [ ] **→ 9b** · (Cliente nuevo, sección 4) Del dibujo de Comunidad, lo que el servidor no da: deshacer al borrar un comentario, «Yo también lo recomiendo», «¿Para qué?» al recomendar, votar desde Hoy la encuesta de un negocio y el ganador del mes.
- [ ] **→ 9b** · (Cliente nuevo, sección 4) Del dibujo de Eventos, lo que el servidor no da: seguir o reportar a un organizador, preguntas del evento, un nombre por cada entrada de una mesa, «Se repite» al publicar y el nombre de la persona al transferir.
- [ ] **→ 9b** · (menor, Cliente nuevo, sección 7) «Un negocio para ti» (el enlace para recibir un negocio) sale sin la cabecera en la computadora: su ruta vive fuera del marco de la app, como hoy.
- [ ] **→ 9b** · (Cliente nuevo, sección 7) Del dibujo, lo que el servidor no da: «Puedes reabrirlo por 7 días» y «Cierro al mediodía» (dos turnos) al publicar.
- [ ] **→ 9b** · (menor, Comunidad de hoy) Las flechas de votar no cambian de color al tocarlas: en `comunidad/Tarjeta.tsx` un comentario se come esas dos propiedades. En la app nueva sí cambian.
- [ ] **→ 9b** · (textos, de antes) Recomendar dice «Nada se publica sin que el negocio diga que sí»: revisar la frase con lo que pasa con las fichas sin reclamar.
- [ ] **→ 9b** · (textos, de antes) Recuperar un negocio con dueño: «le avisamos a esa cuenta» es un aviso en su panel; decidir si además sale por otra vía.
- [ ] **→ 9b** · (menor, Cliente nuevo, sección 4) En «Cancelar mis boletos» el modelo pone los centavos ($40.00) y la app no ($15): igualarlo.
- [ ] **→ 9b** · (menor) Limpieza de la base pendiente, con la próxima migración que se haga.
- [ ] **→ 9b** · (textos) Configuración › Soporte › «Casos que abre una persona al día»: su explicación vive en la base y hay que ponerla al día con la próxima migración (la ayuda ya está).
- [ ] **→ 9b** · (de antes) El Compa de siempre: igualar el resumen que se enseña al pasar a una persona con el de la app nueva.
- [ ] **→ 9b** · (textos, de antes) Publicar dice «tu página pasa a Free» aunque Pro todavía no esté a la venta.
- [ ] **→ 9b** · (textos, de antes) Recomendar de hoy: con el mensaje al negocio encendido, promete un SMS que solo va a un teléfono, una vez y nunca de noche. La app nueva ya lo dice bien.
- [ ] **→ 9b** · (latente, 28 dic) Si un negocio se quedara sin dueño y después recibiera otro, la base no anota el cambio y lo vendido antes contaría como del nuevo. Hoy no pasa: la app siempre pone a una persona. Se cubre antes de que algo pueda dejar un negocio sin dueño.
- [ ] **→ 9b** · (pruebas, 28 dic) `com5ciudad` salió inestable en 52268433266: miraba la llamada capturada antes de que llegara su aviso. Ahora la espera; si vuelve a salir, la causa es otra.
- [ ] **→ 9b** · (menor, 31 dic) En una entrega, si la cocina pide «Más minutos» cuando la hora dicha está por vencer y el pedido no ha salido, la llegada nueva puede quedar más corta que el viaje. Ya pasaba al tocar justo antes de la promesa; con un tiempo menor escogido al aceptar puede pasar antes. Falta sumar lo que tarda el viaje.

## 31 dic · Cliente nuevo (LV, MG, MJ), sección 3: pagar, el pedido, citas, Mi cuenta y avisos — lo que quedó anotado
- [x] (Cliente nuevo, sección 3) Diez cosas informativas de la app de hoy que el dibujo no trae quedan fuera (decidido el 31 dic). Están marcadas `[fuera]` en `docs/diseno/plan/cliente-nuevo-seccion-3.md`.
- [ ] **→ 9b** · (Cliente nuevo, del dibujo, sin dato en el servidor) «Llega en unos 8 minutos», «Ya lo recogí» con código en un pedido normal, foto del repartidor, cupones «Para ti», mandar el recibo al correo, «Desde $X» en Cotizaciones, «Va tarde» en la lista de pedidos, llamar desde el chat y agregar una tarjeta sin comprar.
- [ ] **→ 9b** · (Doctores, app de hoy también) Cambiar la hora de una cita sin persona asignada («El primero libre») dice que quien la tiene ya no recibe citas en línea. Visto en un consultorio de prueba sin equipo; falta saber si pasa en uno con equipo.
- [ ] **→ 9b** · (Cliente nuevo, del dibujo) «Agregar» una tarjeta desde Mi cuenta › Pagos: hoy se agrega al pagar; falta guardar una sin compra. «Mandar a mi correo» en el recibo: falta el envío del recibo a pedido y su plantilla. Cupón «Para ti» al pagar: falta quién reparte esos cupones. Código para recoger en un pedido normal: hoy solo lo llevan los de otro día; falta en la base y en el panel.
- [ ] **→ 9b** · (Cliente nuevo) En Avisos, la foto y el nombre del negocio salen cuando el aviso apunta a una orden de la persona (pedido, cita, mesa, viaje, plan). Los de mensajes, presupuestos, encargos a la medida y comida por semana siguen con su icono, y los de consultorios, iglesias y abogados quedan neutros a propósito.
- [ ] **→ 9b** · (Cliente nuevo) «Tu inscripción» (`/insc/{número}`), la noche, el evento privado, la fiesta y el Mandao siguen con el dibujo de hoy: van después de la sección 6.

## 31 dic · Cliente nuevo (LV, MG, MJ), sección 6: presupuestos, urgencias, viajes, planes y comida para otro día — lo que quedó anotado
- [ ] **→ 9b** · (Cliente nuevo, del dibujo, sin dato en el servidor) El mapa y «Sí, ya está aquí» en la urgencia, los cargos de una venta que venció sin pagar, el tipo de camión y su segunda parada, «Cómo entrar» y «Pedirles a otros» en un presupuesto, y «¿Se puede manejar?» en el taller.
- [ ] **→ 9b** · (Cliente nuevo) El viaje y el plan de la casa no tienen dibujo en el modelo: se hicieron con las mismas piezas. Esperan que el fundador los mire.
- [ ] **→ 9b** · (menor, Cliente nuevo) Si en una venta con fecha se escoge delivery y no llega a esa dirección, la hora escogida se pierde y hay que tocarla otra vez.
- [ ] **→ 9b** · (pruebas, 31 dic) Las pruebas corren sobre la semilla, y el sandbox tiene además unos 7.000 negocios de demostración con datos guardados de otra forma: un fallo de Negocios solo se vio al servirse. Falta una pasada por las pantallas del cliente con una muestra de esos negocios antes de dar una subida por buena.
- [ ] **→ 9b** · (pruebas, 31 dic) `tx-devolver-queda` falló una vez aquí, con otras corridas a la vez: «solo estimate: sale «Devolver»». Pasó entera al repetirla. Sin causa probada; sospecha: `fila` lee la lista medio segundo después de ver el número, que también está en el buscador.
- [ ] **→ 9b** · (pruebas, 31 dic) `seg9w12j3` falló una vez en la completa 52996020727 (67 de 69) y pasó al repetirla. El registro no enseña cuáles dos: la cola que se guarda empieza después. Sin causa probada.
- [ ] **→ 9b** · (menor, Cliente nuevo, sección 3) En la Ayuda de un pedido ya devuelto, la opción de pedir dinero diría «Si lo aprueban, vuelve a tu tarjeta»: comprobar si se llega ahí y corregirlo.
- [ ] **→ 9b** · (mirar en el sandbox) (Cliente nuevo, sección 3) Mirar el mapa «En camino» con las calles: en la máquina de prueba salen grises.
- [ ] **→ 9b** · (mejora, comida por semana; no urgente) Que el cobro de la semana compruebe si queda un «no» del banco sin anotar antes de volver a probar la tarjeta, para no depender solo del cerrojo del barrido. Hoy no pasa en la app: el barrido corre de uno en uno.
- [x] **→ 9b** · (paquete 24) Cinco pruebas que no pasan con `cliente.limpio` encendido (la quinta, `hoy-sin-datos`). De la prueba: `viajes-pantalla` y `com5e` (buscan mayúsculas) y `bus9t` (busca «Lo recoges y pagas en el local»: confirmar que en Apartados se quitó a propósito). De la app: `nav9t`, la página del negocio llega en dos partes con contenido escondido hasta que el navegador lo coloca (puede notarse un salto al cargar).
- [x] **→ 9b** · (paquete 24) (textos, de antes) Fechas de los avisos con el mes en letras, como `lib/plazo-txt.ts` («3 ene», no «3/1», que en EE. UU. se lee al revés): `lib/avisos.ts` (mesas), `venceTxt` de `lib/plazo-negocio.ts`, `lib/ya-es-hora.ts`, `lib/planes.ts` y los avisos de citas. Hoy un mismo aviso puede mezclar las dos formas.
- [ ] **→ 9b** · (textos, de antes) El paquete 25 pasó al mes en letras los avisos de mesas, garantía, eventos y citas. Siguen con números («3/1») inscripciones, visitas de inmueble, el chofer y parte del total por escrito: mirar cuáles son avisos y pasarlos.
- [ ] **→ 9b** · Cambio de dueño con un pedido en efectivo abierto ese día: el pedido queda de quien era dueño al enviarse (1147); si lo entrega y cobra el nuevo, no sale en su cierre, y el corte de Repartidores no separa por dueño, así que ese día puede no cuadrar. No mueve dinero, solo lo que se enseña.
- [x] **→ paquete 23 (servido el 1 ene)** · **Seguridad · S-156** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). Lo lleva Comida 4 (migración 1474); se arregla antes de abrir.
- [x] **→ paquete 23 (servido el 1 ene)** · **Seguridad · S-157** (el detalle está en el documento privado del fundador: el repositorio es público; decisión CE, 14 dic). Lo lleva Comida 4 (migración 1475), detrás de S-156.
- [ ] **→ 9b** · (Super Admin) Sitio para la lista de cambios de dueño que el equipo tiene que mirar (`business_owner_dudas`, S-156). Hoy solo está en la base. Al servirse la 23, contar cuántos hay por motivo: la lista tiene que estar vacía o resuelta antes de abrir. Lleva pantalla, así que va con el OK del fundador.
- [ ] **→ 9b** · (velocidad) «Vendido hoy» en un negocio que cambió de dueño y con 2.000 ventas en el día tarda 1 s (15 ms antes de S-157; en los demás no cambia, 14 ms). Bajarlo antes de abrir.
- [x] **→ paquete 23 (servido el 1 ene)** · (velocidad, app nueva del cliente; el fundador la notó lenta el 31 dic) La primera vez que se toca Comunidad, Eventos o Buscar, el código baja en cuatro pasos seguidos (datos, código de la pantalla, código del dibujo nuevo, hoja de estilo): 0,8 a 0,9 s con 150 ms de red, contra 0,3 s la segunda vez. Adelantar esos trozos en cuanto la pantalla queda quieta. Buscar, con el dibujo de antes, tardaba 0,54 s.
- [x] **→ paquete 23 (servido el 1 ene)** · (velocidad, servidor) Por encima de 0,5 s medido dentro del sandbox: `/c/fiestas` 1,15 s, `/c/transporte` 0,98 s, `/buscar?q=plomero` 0,78 s, `/buscar?q=pizza` 0,71 s, `/c/doctores` 0,55 s (una toma cada una). Y mirar que las fotos que sube un negocio real también se pidan chicas en las tarjetas.
- [x] **→ paquete 23 (servido el 1 ene)** · (sandbox) `demo-z-eventos-boletos.sql` falla en una base al día por una regla de unicidad que cambió la 1247, y se reintenta en cada despliegue.
- [x] **→ paquete 23 (servido el 1 ene)** · (fotos, decisión AI) `packages/ui/src/limpio/Formas.tsx`: `FilaLf` y `OpcionLf` pintan su foto chica con `<img src={foto}>`, así que una foto nuestra baja la maestra JPEG y no su WebP. Pasarlas a `<Foto ancho={…}>` y mirar por qué el guardián de fotos a la medida no lo cazó. El resto de las pantallas nuevas usa `<Foto>` o `fotoFondo` (mirado en el código el 31 dic).
- [x] **→ 9b** · (paquete 24) (sandbox) En una base nueva, `demo-y-semilla-1.sql` falla («mayoreo: una caja solo va en un pedido al por mayor») y `demo-x-edu` se queda sin memoria compartida con el `max_locks_per_transaction` de fábrica, el mismo del sandbox (con 2048 carga). Hallado por Velocidad el 1 ene; mirar si en el sandbox también se reintentan en cada despliegue.
- [ ] **→ 9b** · (paquete 24, app nueva del cliente) La flecha de volver y la cabecera siempre visible se probaron en Chromium (teléfono, muesca simulada y computadora), NO en WebKit: aquí no hay. Correr `MOTOR=webkit` con `volver-sin-vueltas` y `cabecera-siempre` en el CI y mirarlas en un iPhone real.
- [ ] **→ 9b** · (paquete 25, nocturna por anchos) `belleza-sin-cambios` salió roja a 1024 en la nocturna del 1 ene («7/8 · 1 FALLAS») y no se pudo reproducir: sola pasa en los tres anchos. El mensaje ya dice las cifras; si vuelve, mirar de qué prueba anterior quedan datos.
- [ ] **→ 9b** · (paquete 25, boletos) El boleto sin señal se comprueba ahora en el WebKit de la herramienta con un puente que se corta (`pruebas/lib/sin-senal.cjs`). Falta verlo en un iPhone de verdad. `evt6h` usa cámara falsa y corre en Chromium también en los trabajos de iPhone y iPad: su parte sin señal no prueba Safari.
- [ ] **→ 9b** · (sandbox) El informe del sandbox no dice si los datos de ejemplo cargaron bien; que diga «bien» o «falló», sin detalle.
- [ ] **→ 9b** · (paquete 25, catering) Si el banco dijo «no» y la persona cambia la tarjeta antes de que ese «no» se aplique, el «no» viejo se aplica igual; la tarjeta nueva se prueba en la segunda vez.
- [ ] **→ 9b** · (paquete 25, catering) Si el barrido estuvo parado hasta después de empezado el evento, al volver sale un aviso con una hora que ya pasó.
- [ ] **→ 9b** · (antes de abrir · panel, citas a domicilio) «Voy en camino» y «Llegué» salen solo el día de la visita: para una a las 12:00 AM no se puede marcar la salida a las 11:30 PM del día antes. Mirarlo para quien atiende las 24 horas (plomería, grúas).
- [ ] **→ 9b** · (iglesias, turnos; apagado) Cuando un día está reservado a quienes perdieron su turno, las horas salen libres («Quedan 1») y el aviso llega al final, al tocar «Apartar turno». Decirlo en el día, antes de que escoja hora y apodo.

## 1 ene · Comida, motor de la ayuda (1513 a 1517, apagado): lo que quedó anotado
- [ ] **→ 9b** · (Pasar a recoger, decisión pendiente) Un pedido que nace con el reparto de DoorDash fijado no puede pasar a recoger. Se fija al pedir en **todo negocio que tenga DoorDash elegido en Entrega, sea de respaldo o siempre**, aunque al final lo lleve su propio repartidor: esos negocios quedan fuera enteros. También quedan fuera los pedidos ya aceptados de un negocio que entrega con otra app. El servidor contesta que no se puede y por qué (`recogerDelCliente`, `puede: false`), para que la pantalla no ofrezca el botón. Abrirlo pide deshacer el reparto fijado y es otra pieza.
- [ ] **→ 9b** · (Ayuda de Comida) El servidor está hecho; faltan las pantallas del cliente, del panel y del Super Admin. Hasta entonces los tres interruptores siguen apagados. Las vistas nuevas de las colas de reclamos y de salud no se han visto en un navegador.
- [ ] **→ 9b** · (Ayuda de Comida, **requisito para encender**) Cada acción nueva de las pantallas comprueba el permiso antes de llamar a `reclamarAlMomento`, `alMomentoDelNegocio`, `reclamoDelNegocio` y `platosDelNegocio` (quien lleva Cobros o Pedidos de ese negocio), y a `quitarAlMomento` y `devolverleAlMomento` (el equipo, con su permiso y su ciudad), y trae su prueba de que otra persona recibe un no. Sin eso no se enciende el interruptor.
- [ ] **→ 9b** · (Pasar a recoger, decidido: se queda así) Si el pedido ya estaba cobrado, lo que vuelve lleva su parte de la comisión y del cargo de servicio, en proporción, como toda devolución en parte. Ejemplo: plato $20.00, impuesto $1.20, envío $3.00, propina $4.00 y cargo de servicio $1.60 = $29.80; To'Latino cobró $3.60 (comisión $2.00 y servicio $1.60). Vuelven $7.00 (23.5 %), y de ellos To'Latino pone unos $0.47 de comisión y $0.38 de servicio: unos $0.85 por pedido. Si todavía estaba retenido, $0. La comisión es sobre la comida, así que esos $0.85 no tendrían que volver; cambiarlo complica una devolución total posterior y hoy no compensa.
- [ ] **→ 9b** · (Ayuda, pantallas de la persona) `AyudaEstado.tsx` y `AyudaCita.tsx` escriben la hora con la zona de Nueva York: tiene que ser la de la ciudad del pedido o de la cita antes de abrir fuera del Este. Y cuando la ayuda la lleva el equipo desde el principio, el subtítulo de `AyudaEstado.tsx` no debe decir que el negocio no respondió.
- [ ] **→ 9b** · (paquete 25, ayuda del pedido) Cada toque en «Me cobraron de más» abre un caso nuevo de Soporte aunque ya haya uno abierto del mismo pedido (visto en el recorrido del 2 ene). Que lleve al caso que ya existe.
- [x] **→ paquete 25** · (pruebas, 2 ene, dinero) `tx-devolver-queda` inestable en 53261884689. La app está bien: al volver a la hoja, el primer toque avisa de lo que ya salió y no manda nada. La prueba tocaba dos veces cada 2,5 s fijos y con el servidor cargado perdía el segundo; ahora espera el aviso.
- [ ] **→ 9b** · (pruebas, 2 ene) `beta8f` inestable en 53261884689: tras «Enviar» en «Reportar un problema» no salió «Recibimos tu reporte» en 30 s; pasó al repetirla. Sin causa probada. Que diga qué se ve en la pantalla y si el envío salió, y averiguarlo antes de abrir.
