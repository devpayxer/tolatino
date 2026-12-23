# Revisión en pantalla: hallazgos

_Carril Revisión, 23 dic 2026, sobre `main` 204bd03, en una base local recién sembrada. No incluye nada de seguridad: eso va aparte. Las capturas quedan en la máquina de la revisión._

«Comprobación» la hizo otro modelo intentando refutar el hallazgo. Lo que no la lleva está sin comprobar.

## Eventos (primera parte)

### EVT-1 · La orden abre su carrusel «Muéstralo en la puerta» con un boleto ya TRANSFERIDO (tarjeta sin QR); el que sí entra queda fuera de pantalla · se nota

Dónde: /eventos/orden/B-9403, teléfono, ES, vecino 5705550122. Pasos: 1) comprar 2 generales + mesa VIP; 2) transferir un general y que lo reciban; 3) (opcional) cancelar el otro general; 4) volver a la orden. Se ve: «MUÉSTRALO EN LA PUERTA · SUBE EL BRILLO 1/3» y la primera tarjeta es «Entrada general · A TU NOMBRE · TRANSFERIDO», en blanco; la mesa VIP válida es la 3.ª. Debería verse: primero (o solo) los boletos válidos; los transferidos/devueltos al final o aparte, sin «A TU NOMBRE». Código probable: apps/web/app/(app)/eventos/orden/[num]/Orden.tsx:20-35,124 (orden de la lista, lib/boletos.ts:648). Repetido: dos cargas de la orden (con transferido+válidos y luego transferido+devuelto+válido).

**Comprobación:** Comprobado: captura y Orden.tsx:135 pinta todos los boletos sin envío, en el orden de la lista.

### EVT-2 · El recibo dice «DEVUELTO» aunque solo se devolvió una parte ($11.82 de $87) · menor

Dónde: /eventos/orden/B-9403 › Recibo, teléfono, ES, vecino 5705550122. Pasos: comprar 2 generales + mesa ($87); cancelar un solo general; abrir Recibo. Se ve: sello «DEVUELTO» en el recibo (la mesa sigue válida, total pagado $75.18). Debería verse: «PAGADO» o «DEVUELTO EN PARTE». Código: apps/web/app/(app)/eventos/orden/[num]/Orden.tsx:166 (status = o.devuelto ? "DEVUELTO"). Repetido: dos aperturas de la orden/recibo.

**Comprobación:** Comprobado en Orden.tsx:166: cualquier devolución, aunque sea parcial, pone «DEVUELTO».

### EVT-3 · Con los boletos de $15 AGOTADOS, la ficha sigue diciendo «Desde $15 · cargos incluidos» (solo queda la mesa de $40) · menor

Dónde: /eventos/rev-fiesta-de-prueba-14?fecha=29, teléfono, ES, vecino 5705550872. Pasos: 1) agotar el único tipo de boleto dejando mesas libres; 2) abrir la ficha. Se ve: «Entrada general · AGOTADO · $15» y abajo/fijo «Desde $15 · CARGOS INCLUIDOS · Boletos». Debería verse: el precio más bajo que de verdad se puede comprar (mesa $40) o «Quedan mesas». Repetido: dos cargas de la ficha.

**Comprobación:** Comprobado: FichaEvento.tsx:136 toma el mínimo de todos los boletos, también los agotados.

### EVT-4 · Apartado vencido: al tocar Pagar el botón se apaga y el porqué sale arriba, fuera de la pantalla · se nota

Dónde: /eventos/pagar/{apartado}, teléfono, ES, vecino 5705550433. Pasos: 1) apartar los 2 últimos generales; 2) dejar vencer el apartado (adelanté expires_at por SQL solo de MI apartado + barrido) y que otra persona los compre/aparte; 3) bajar al final y tocar «Pagar $30». Se ve: el botón queda gris y nada cambia en pantalla (la página no sube); arriba, fuera de vista, «YA NO ESTÁN GUARDADOS · Se acabaron mientras pagabas. No se cobró nada. · Volver a elegir». Debería verse: subir a ese aviso o ponerlo junto al botón (como sí hace la tarjeta rechazada). Repetido: dos veces (generales con otra persona apartándolos; mesa con su existencia agotada). Código: apps/web/app/(app)/eventos/pagar/[apartado]/Pagar.tsx:60 (aviso arriba, sin scroll).

**Comprobación:** Comprobado: captura; Pagar.tsx:111 oculta el aviso junto al botón cuando `fin` es verdadero.

### EVT-5 · El panel se contradice: «VENDIDO 3 de 4» arriba y «Entrada general · $15 · 4 vendidos · AGOTADO» abajo (la 4.ª es una cortesía, que no se vende) · menor

Dónde: /panel/la-terraza-night/eventos?det=evt:14, teléfono, ES, 5705550366. Pasos: vender 3 generales de 4 y dar 1 cortesía. Se ve: VENDIDO «3 de 4», lista «3 de 4 boletos vendidos», BOLETOS «4 vendidos». Debería verse: «3 vendidos · 1 cortesía». Repetido: dos aperturas de la ficha del panel. Código probable: apps/web/app/panel/EventosPanel.tsx (bloque BOLETOS, sold_n de ticket_stock incluye cortesías).

**Comprobación:** Comprobado en parte: arriba cuenta solo pagados y abajo usa los vendidos del inventario, que incluyen la cortesía.

### EVT-6 · En inglés, el aviso de cambio de fecha dice las fechas en español («New date: mié 30 dic · 10 PM (was mar 29 dic · 10 PM)») · se nota

Dónde: /eventos/orden/B-9405, teléfono, EN, vecino 5705550871. Pasos: comprar en inglés; el organizador cambia la fecha; abrir la orden en EN. Se ve: frase en inglés con «mié», «mar», «dic». Debería verse: «Wed Dec 30» (como el resto de la orden). Código: apps/web/lib/evt-cambios.ts:564 (diaCorto(..., true) fijo en español). Repetido: dos cargas de la orden en EN.

**Comprobación:** Comprobado en evt-cambios.ts:564: `diaCorto(…, true)` fija el español.

### EVT-7 · Orden con TODOS los boletos devueltos sigue diciendo «¡Listo, vas!», «Muéstralo en la puerta 0/1», paso «Muestra tu QR» y «Tus boletos valen igual» · se nota

Dónde: /eventos/orden/B-9406 y B-9403, teléfono, ES, vecinos 5705550872 y 5705550122. Pasos: comprar; cancelar todo (o «Devolución total» tras cambio de fecha); volver a la orden. Se ve: título «¡Listo, vas!», sección del QR con «0/1», línea de pasos «Día del evento · Muestra tu QR», Calendario/Cómo llegar, y la frase «Tus boletos valen igual, o te devolvemos todo» bajo «PEDISTE LA DEVOLUCIÓN TOTAL». Debería verse: «Boletos devueltos», sin QR ni pasos (como hace la orden de evento cancelado, ayuda «si-cambia-o-se-cancela»). Código probable: apps/web/app/(app)/eventos/orden/[num]/Orden.tsx (solo trata «cancelada», no «sin boletos válidos»). Repetido: dos órdenes distintas.

**Comprobación:** Comprobado: captura; Orden.tsx solo distingue cobro caído y evento cancelado.

### EVT-8 · Admin › ficha del evento: COMISIÓN $13.86 arriba y «comisión $8.18» en «Dinero por fecha» (y en el panel del organizador) para el mismo evento ya cancelado · se nota

Dónde: /admin/eventos/14 (computadora, ES, 5705550199) contra /panel/la-terraza-night/eventos?det=evt:14. Pasos: 3 órdenes ($157), cancelaciones del comprador, una devolución total por cambio de fecha y el organizador cancela. Se ve: BRUTO $157 · COMISIÓN $13.86 · DEVUELTOS $148.82; en la misma página «bruto $157.00 · comisión $8.18 · devuelto $148.82»; la retenida de verdad es $8.18 (157 − 148.82). Con $157 − $13.86 − $148.82 no cuadra (negativo). Debería verse: la misma comisión (la que de verdad quedó) en las tres puntas. Además arriba «BRUTO ... menos devuelto» en la lista de Eventos y «BRUTO $157» sin restar en la ficha. Repetido: dos cargas. Código probable: apps/web/lib/admin (suma de fee_cents de todas las órdenes sin restar lo devuelto).

**Comprobación:** Comprobado en boletos-admin.ts:123: suma `fee_cents` entero, sin restar la parte devuelta.

### EVT-9 · Panel tras cancelar el evento: «BRUTO $8.18 · EXTRAS $20 · DESCUENTOS −$3 · COMISIÓN −$8.18 · TE LLEGA $0»: extras y descuentos ya devueltos siguen sumando y el desglose no cuadra · menor

Dónde: mismo panel, teléfono, ES, 5705550366. Debería verse: extras/descuentos en $0 (o netos) como ya hacen mesas ($0) y boletos (0). Repetido: dos cargas. Extra: la cortesía que tenía teléfono pasa a decir «sin teléfono: la puerta la busca por nombre · QUITADA».

**Comprobación:** Visto en la captura del panel; el código no se siguió.

### EVT-10 · Plurales rotos en avisos de dinero: «1 boleto de la orden B-9403 se cancelaron», «1 órdenes devueltas», «1 pidieron devolución», «0 se quedan» · menor

Dónde: aviso al organizador (evt_devolucion), admin ficha («CANCELADO · Mal tiempo · 1 órdenes devueltas»), panel («1 pidieron devolución · 2 sin responder»). Repetido: textos de dos pantallas/avisos.

**Comprobación:** Comprobado: EventosAdmin.tsx:199 y acciones-eventos.ts:84 escriben el plural fijo.

### EVT-11 · La tarjeta que el banco rechazó queda guardada como PREDETERMINADA y sale preseleccionada en la siguiente compra (la buena no) · se nota

Dónde: pago de boletos, teléfono, ES, 5705550122. Pasos: 1) sin tarjetas, agregar 4000…0002 («Guardar para la próxima» encendido) y Pagar → rechazada; 2) agregar 4242 y pagar bien; 3) empezar otra compra. Se ve: «Visa ·· 0002 · Se cobra ahora»; en «Cambiar»: 0002 «Predeterminada». Debería verse: la que sí funcionó (no guardar como predeterminada una rechazada). Repetido: preseleccionada en dos compras posteriores distintas. Código probable: apps/web/lib (guardado de tarjeta del cobro; es común a todos los módulos).

**Comprobación:** Comprobado y acotado: la regla es que la última que pagó quede predeterminada (docs/ayuda/pagar-con-tarjeta.md:56; la aplica `registrarRetencion`, cobros.ts:134). boletos.ts:526 inserta su propio cobro y no la aplica. En la base, tras dos compras con la 4242, sigue predeterminada la 0002. layaway, planes, rentas y estimados tampoco la aplican (solo leído en el código).

## Comunidad y Mi cuenta

### CTA-1 · Quien elige «English» al registrarse queda en español al terminar (app y avisos) · se nota

Dónde: /entrar, teléfono y computadora, EN, vecino nuevo (5705558803 y 5705558804). Pasos: 1 Abrir /entrar sin idioma guardado 2 tocar «English» en IDIOMA 3 registrarse y hacer los 5 pasos (todo en inglés) 4 «Go to Community» / «Go to My account». Se ve: la app entera en español (ES en el encabezado) y users.lang='es', así que los avisos y textos que le manden salen en español. Debería verse: todo en inglés (regla 7: ES/EN; el selector es de la cuenta). Código probable: apps/web/app/entrar/Entrar.tsx:253 (`onClick={() => setLang(k)}` solo cambia estado local: ni cookie tl_lang ni users.lang; lib/cuenta.ts:162 crea el usuario sin lang). Repetido: dos teléfonos nuevos desde cero, móvil y escritorio.
Además (mismo origen): tras elegir English en Mi cuenta › Ajustes (users.lang='en'), al entrar en otro dispositivo la app sale en español: el idioma de la cuenta no se pone al entrar (api/cuenta/verificar no fija tl_lang).

**Comprobación:** Comprobado: Entrar.tsx:253 solo cambia el estado de la pantalla; la cookie del idioma solo la escriben el botón ES/EN y Mi cuenta, nunca el registro ni la entrada.

### CTA-2 · Borrar mi cuenta no avisa que el negocio queda sin dueño (y termina Pro), ni que se quitan publicaciones, mensajes y monedas · frena abrir (amplía L2454)

Dónde: /cuenta/ajustes/borrar, paso 2 de 3, teléfono y computadora, ES, dueño de negocio 5705550133 (Sabor Dominicano, es owner_user_id) y vecinos 5705550122 (con un boleto vigente) y 5705550211. Pasos: 1 Ajustes › Borrar mi cuenta 2 «Seguir». Se ve: cuatro filas fijas iguales para todos (perfil/direcciones/guardados; reseñas y comentarios; solicitudes de empleo; pedidos y reservaciones). Nada de su negocio, de publicaciones ni mensajes de la Comunidad, de monedas, ni de lo que tiene en curso (boleto vigente, pedido). Debería verse: según la ayuda borrar-mi-cuenta: «si eres el único dueño, el negocio queda sin dueño» y su Pro termina; publicaciones y mensajes se quitan; lo en curso no se corta (Uber/DoorDash lo dicen antes de borrar). Código probable: apps/web/app/(app)/cuenta/ajustes/borrar/Borrar.tsx (paso 2: filas estáticas; page.tsx no consulta nada de la persona). Repetido: tres cuentas, mismas filas. No se confirmó ningún borrado en esas cuentas.

**Comprobación:** Comprobado: las cuatro filas de Borrar.tsx son fijas. Toca la regla 4 de la decisión DE (el dueño único puede irse, el negocio deja de recibir ese día y se ofrece pasarlo a otra persona). LAUNCH L2454 ya tiene anotadas, como «bloquea abrir», las pantallas del borrado para lo que está en curso; lo nuevo aquí es lo del negocio, las publicaciones, los mensajes y las monedas.

### CTA-3 · Entrar durante los 30 días cancela el borrado sin decirlo · menor

Dónde: /entrar → volver, teléfono, EN, vecino 5705558811 (Nora). Pasos: 1 pedir el borrado 2 salir 3 entrar con el código. Se ve: aterriza en la página pedida sin ningún aviso; delete_at queda vacío. Debería verse: «Cancelamos el borrado: tu cuenta sigue activa» (Facebook/Instagram lo dicen). Código probable: apps/web/app/api/cuenta/verificar (cancela en silencio). Repetido: una vez por UI; comprobar en base.

**Comprobación:** Visto una sola vez en pantalla. La ayuda dice que entrar cancela el borrado; lo que falta es decirlo.

### CTA-4 · Si falla la señal al entrar, el botón queda muerto y no dice nada · se nota

Dónde: /entrar, teléfono y computadora, ES/EN, cualquier número (5705558820, 5705558821). Pasos: 1 escribir el teléfono 2 sin red, tocar «Enviarme el código» (o «Verificar» con el código puesto) 3 recuperar la red. Se ve: ningún mensaje; «Enviarme el código»/«Verificar» (y «Usar mi llave») quedan apagados para siempre; solo recargar (y en «Verificar» se pierde el paso). Debería verse: «No se pudo. Revisa tu conexión.» y el botón vivo, como en Publicar. Código probable: apps/web/app/entrar/Entrar.tsx:38-41 (`enviar` sin catch) y 108-125, 126-134 (`setOcupado(false)` nunca corre; error «Failed to fetch» sin manejar). Mismo `enviar` en «Continuar» del nombre (comprobado: queda apagado) y en apelar. Repetido: dos veces en «Enviar código» (ES y EN) y una en «Verificar».

**Comprobación:** Comprobado: `enviar` (Entrar.tsx:38) no atrapa el fallo de red y `setOcupado(false)` va después, así que nunca corre.

### CTA-5 · «1 GUARDADAS» en Direcciones · menor

Dónde: /cuenta/direcciones, teléfono, ES, vecino nuevo. Pasos: guardar una sola dirección. Se ve: «1 GUARDADAS · PARA TUS PEDIDOS». Debería: «1 GUARDADA». Repetido: tras el alta y tras borrar la segunda. Código probable: apps/web/app/(app)/cuenta/direcciones (subtítulo sin singular).

**Comprobación:** Comprobado: Direcciones.tsx:34; el mismo plural fijo está en Inicio.tsx:87.

### COM-1 · Lo escrito en «Publicar» se pierde sin aviso al tocar Atrás · se nota

Dónde: /comunidad/nuevo, teléfono, ES, vecino nuevo 5705558801. Pasos: 1 Comunidad › «¿Qué pasa en tu cuadra?» 2 escribir 60+ letras 3 flecha «Volver» de la pantalla (o atrás del navegador) 4 entrar otra vez a Publicar. Se ve: la caja vacía; no preguntó nada ni guardó borrador. Debería verse: «¿Descartar lo escrito?» o el borrador de vuelta (Facebook, Reddit y Nextdoor lo hacen; regla 4). Código probable: apps/web/app/(app)/comunidad/nuevo/Nuevo.tsx (estado solo en memoria; sin sessionStorage ni confirmación). Repetido: con atrás del navegador y con «Volver»; las dos vacías.
Además (mismo origen): con la sesión vencida, «Publicar» manda a Entrar y al volver la caja está vacía y el tipo cambió de «Publicación» a «Pregunta» (Nuevo.tsx: `volver` es "/comunidad/nuevo" sin ?k= y no guarda el texto).

**Comprobación:** Comprobado: Nuevo.tsx no guarda borrador ni pregunta, y al vencer la sesión vuelve a /comunidad/nuevo sin el tipo ni el texto (línea 89).

### COM-2 · «1 FOLLOWERS» en inglés en Mi perfil · menor

Dónde: /comunidad/v/yo, computadora, EN, vecino 5705558802. Pasos: 1 tener 1 seguidor 2 abrir Mi perfil. Se ve: «1 FOLLOWING · 1 FOLLOWERS». Debería: «1 follower». Código probable: apps/web/app/(app)/comunidad/v/[id] (subtítulo de «Following and followers»). Repetido: leído en la pantalla, fijo por plantilla.

**Comprobación:** Visto en pantalla; el código no se siguió.

### COM-3 · Bienvenida en inglés: las zonas de «Neighbors who help most» salen en español · menor

Dónde: /entrar paso 5, computadora, EN, vecino nuevo 5705558802. Pasos: bienvenida en inglés hasta las reglas. Se ve: «CENTRO DE HAZLETON · HAZLETON, PA» (en el muro la misma zona sale «Downtown Hazleton»). Código: apps/web/lib/vecinos.ts:312 llama sugeridos(userId, ciudad, 4) sin `es` (por omisión true). Repetido: visto en pantalla una vez y confirmado en el código (siempre pasa).

**Comprobación:** Comprobado: vecinos.ts:312 no pasa el idioma.

## Buscador, inglés y Centro de ayuda

Comprobados sobre lo servido y en el código por quien los encontró; falta la segunda mirada de otro modelo.

### BUS-1 · Buscar «vacantes» (ES) o «jobs» (EN) dice «No encontramos…» y justo debajo enseña las vacantes · se nota

/buscar?q=vacantes y /buscar?q=jobs, sin sesión, ES y EN. Se ve «No encontramos «vacantes» en Hazleton… Revisa cómo lo escribiste» + «Avísame cuando haya», y debajo «Empleos · 3 VACANTES». «trabajo», «empleo» y «job» sí van bien. Debería: con empleos encontrados, no decir que no hay nada. Código: apps/web/app/(app)/buscar/ y apps/web/lib/buscar.ts (el vacío solo mira negocios, platos y eventos). Repetido dos veces por consulta.

### BUS-2 · Buscar «ebt» dice que no hay ninguno, y 16 mercados de Hazleton lo tienen puesto · se nota

/buscar?q=ebt, ES. «No encontramos «ebt» en Hazleton». La base tiene 16 mercados activos con el filtro «ebt» marcado (businesses.filter_values); «medicaid», que también es un filtro, sí encuentra 27. Código: el documento de búsqueda (search_doc) no lleva EBT y no hay sinónimo. Se arregla con el documento o con un sinónimo de tipo filtro.

### BUS-3 · «church» trae 86 negocios: control de plagas, gomeras y salones, porque están en Church St · se nota

/buscar?q=church, ES y EN. Las iglesias salen primero, pero dice «86 BUSINESSES» y de la página 3 en adelante son negocios con la dirección N/S Church St (Keratina Express, Gomera La 22, Plagas Fuera). Le pasa a cualquier palabra que sea nombre de calle. Código: apps/web/lib/buscar.ts y el search_doc, que incluye la dirección con el mismo derecho que el nombre.

### ING-1 · El Buscador del Super Admin sale entero en español con la app en inglés · se nota

/admin/buscar (⌘K). Títulos, caja, vacío y grupos literales. Código: apps/web/app/admin/Buscar.tsx:25-30 (sin E2). No está en L1958, que habla de lib.

### ING-2 · Eventos › Puerta del Super Admin mezcla español e inglés · se nota

/admin/eventos/puerta y su detalle: «Ninguna puerta abierta ahora», KPIs, tablas, etiquetas ABIERTA/CERRADA. Código: apps/web/app/admin/PuertaAdmin.tsx:25-49.

### ING-3 · Colas de Eventos: «Evento · … · nuevo · nada se publica antes» en español · menor

/admin/colas (12 de las filas). Código: apps/web/lib/admin-colas.ts:171. Cae en la familia de L1958.

### ING-4 · El título de la pestaña del navegador sale en español con la app en inglés · menor

Casi todas las pantallas de cliente: «Mi cuenta · To'Latino», «Tu cita…», «Publica tu negocio…». Código: metadata fija en ~118 page.tsx; usar generateMetadata con idioma(), como ya hacen 20.

### AYU-1 · El Centro de ayuda público enseña notas internas a los vecinos · se nota

Sin sesión, ES y EN. Ejemplos servidos: /ayuda/mandao «Le llegó el link a quien entrega (9w-12m2)»; /ayuda/transferir-boletos «(bol_transferir_h)»; /ayuda/cancelar-y-devoluciones-de-boletos «(bol_cancelar_h, Configuración › Eventos)»; /ayuda/lista-de-espera «(espera_oferta_min, Configuración)»; /ayuda/mi-cuenta «(LAUNCH-CHECKLIST)»; /ayuda/pagar-con-tarjeta y /ayuda/plan-pro un apartado «Sandbox» con tarjetas de prueba; /ayuda/renta-de-herramienta «(Equipo) ¿Dónde lo veo? Super Admin › …»; rutas como /cita/{n} y /pre/{número}; y marcadores sin llenar «{N} minutos» en /ayuda/comprar-boletos y /ayuda/rsvp-gratis.
Debería: texto para personas; lo del equipo, en artículos con audiencia de equipo. El Compa también se alimenta de aquí. Código: docs/ayuda/*.md (audiencia vecino); indexador apps/web/lib/compa/ayuda-indice.ts. Repetido: araña en ES y EN y segunda pasada (ayu.txt).
