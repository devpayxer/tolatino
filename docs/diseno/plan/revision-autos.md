# Revisión de Autos: hallazgos

_24 dic 2026, sobre `main` f0e929c0c, en una base local. Rutas desde `apps/web/`. Lo de seguridad, permisos, datos personales o dinero que se pueda aprovechar no está aquí: va aparte (Seguridad · S-100 a S-103, S-107, S-108 y otros sin número, en manos de la coordinación)._

**Informe cerrado.** Se recorrieron citas de taller, inspección, servicio rápido y a domicilio; estimados y «algo más»; cotizar, pre-estimado, piezas y llantas; auxilio, traslado, lavado y flotas; concesionario y Mis vehículos; alta, panel, reseñas, ayuda, avisos y Super Admin. En la copia quedaron unas 50 citas, 14 solicitudes al concesionario y 26 de cotización, pieza, traslado o auxilio, en teléfono y computadora, español e inglés.

**El cierre, en cuatro listas:**
- **Frena abrir (14):** AUT-1, 2, 3, 33, 34, 42, 43, 48, 49, 50, 60, 61, 62 y 88. Aparte, lo de Seguridad y dinero que lleva la coordinación.
- **Se nota (39, uno ya arreglado: AUT-10):** AUT-4 a 19, 35 a 38, 44, 45, 51 a 53, 63, 64, 71, 72, 74 a 79 y 83 a 86.
- **Menor (35):** AUT-20 a 32, 39 a 41, 46, 47, 54 a 59, 65 a 70, 73, 80 a 82 y 87.
- **No se probó:** ver «Qué no se probó», al final.

«Comprobación» la hizo otro modelo intentando refutar el hallazgo. Cada una dice si se vio **en pantalla**, se reprodujo con las **funciones del servidor**, o solo se leyó en el **código**.

## Frena abrir

### AUT-1 · En el estimado, una pieza de «12,50» se cobra a $1,250 · frena abrir (amplía COM-19)
Dónde: panel › cita con el carro en el taller › Armar el estimado, teléfono, ES. Pasos: 1) teclear «12,50» en PRECIO DE LA PIEZA; 2) foto y Mandar al cliente; 3) el cliente aprueba; 4) Listo para recoger; 5) «Ya lo recogí». Se ve: el campo queda en «1250» sin aviso y se cobran $1,325 con impuesto. Al revés, «1.250,50» queda en $1.25. Debería verse: $12.50. El taller y el cliente ven la cifra mala antes de aprobar. Código: `app/panel/Estimado.tsx:85`, `:17` y `:123`; el mismo campo sirve a Hogar (material). La misma limpieza está en precio, extras y recargo (`app/panel/Oficios.tsx:23-24`) y en el monto a devolver o rebajar de una ayuda (`app/panel/Citas.tsx:413`; tope del servidor sin comprobar).

**Comprobación:** repetido dos veces en pantalla hasta el cobro; confirmado en el código. Arreglo: una sola función que lea dinero, con coma o punto, en todos esos campos.

### AUT-2 · El depósito de las citas se come el punto: «25.00» se guarda como $250 y «5.00» como $500 · frena abrir (amplía COM-19)
Dónde: panel › Lo que vendes › Citas › DEPÓSITO, Auto y Hogar. Pasos: teclear «25.00» y Guardar. Se ve: «Guardado» y un depósito de $250. Pasa la regla «de 5 en 5», así que nada avisa. Debería verse: $25. Código: `app/panel/Oficios.tsx:342`, y el trabajo grande en `:350-352`. Con un servicio con precio, el depósito no pasa de ese precio; en «desde», cotización o a $0 va entero (`lib/total-servicio.ts:69-78`).

**Comprobación:** el guardado lo vio en pantalla el carril Revisión, solo con «trabajo grande» encendido. En `main` 7a0d1b811, que arregla CIT-1, el campo sigue igual (`Oficios.tsx:343`) y ya se guarda siempre (la regla nueva, ejecutada aparte, acepta los $250). Lado del cliente, en pantalla: con «25.00» guardado, un servicio «Desde $50» enseña, retiene y cobra $250 (dos veces), y uno que «se cotiza», también; con precio cerrado de $40 se queda en $40.

### AUT-3 · Con la cita abierta, el estimado llega con lo necesario sin marcar y el botón principal lo rechaza todo; con una versión 2, aprobar falla · frena abrir
Dónde: `/cita/<número>` del cliente. Pasos (a): 1) abrir la cita antes de que llegue el estimado; 2) el taller lo manda y la pantalla se refresca sola. Se ve: «Necesario ahora» sin marcar y el botón «No hacer arreglos»; un toque lo rechaza todo y el taller ya no puede mandar otro. Recién abierta sale marcada y dice «Aprobar». Pasos (b): 1) tener abierta la versión 1; 2) llega la 2; 3) marcar y aprobar. Se ve: «El estimado cambió. Revísalo otra vez», siempre, hasta recargar. Código: `app/(app)/cita/[num]/EstimadoCliente.tsx:29` y `Estado.tsx:344`. Parecido a CAT-20, en otra pantalla.

**Comprobación:** en el navegador, (a) tres veces y (b) dos. Un toque en «No hacer arreglos» lo rechazó todo sin preguntar y retuvo los $89 del diagnóstico. Arreglo: `key` con la versión del estimado en `Estado.tsx:344`.

### AUT-33 · Con el depósito ya cobrado, «Tu dinero» dice «Vuelve a tu tarjeta $50 · No se ha cobrado ni retenido nada» · frena abrir
Dónde: `/cita/<número>`, teléfono, ES. Pasos: 1) cita con depósito de $50 cobrado; 2) el taller recibe el carro y manda el estimado; 3) abrir la cita sin contestar. Debería verse: los $50 ya pagados, que se descuentan de lo que apruebe. La frase también sale si luego aprueba menos que el depósito, o nada. El dinero sale bien: aprobó $636, se retuvieron $586 y quedó en $636. Igual en Hogar. Código: `lib/estimados.ts:135`; `app/(app)/cita/[num]/EstimadoCliente.tsx:165-187`.

**Comprobación:** en pantalla en dos citas; la cuenta, con las funciones del servidor.

### AUT-34 · Tras «No había nadie», el cliente ve «al terminar la visita $145», «el depósito se descuenta del total» y «¿Cómo te quedó?» · frena abrir
Dónde: `/cita/<número>`, a domicilio, computadora, EN. Pasos: confirmar, Voy en camino, No había nadie, abrir la cita como cliente. Debería verse: cerrada, el depósito se quedó con el negocio y nada por pagar. La reseña verificada solo se enseña: el servidor no la deja escribir. POR-8 daba por bueno el domicilio, y solo lo está el encabezado. Igual en Hogar. Código: `app/(app)/cita/[num]/Estado.tsx:235`.

**Comprobación:** repetido en pantalla; confirmado en el código.

### AUT-42 · Diagnóstico «Gratis con el arreglo; si no, $95»: los $95 no se cobran nunca · frena abrir
Dónde: ficha de un taller, un diagnóstico con esa forma de cobro, computadora, EN. Pasos: reservar, recibir el carro, mandar el estimado y tocar «No hacer arreglos». Se ve: $0 por pagar y «POR COBRAR $0» en el panel; ni la revisión ni el estimado mencionan los $95. Código: `lib/oficios.ts:171` guarda el precio y solo lo usa el texto de la ficha (`lib/oficios-texto.ts:35`). Hogar sí cobra su caso equivalente. Regla de la coordinación: el precio se congela en la cita, se dice antes de reservar y en el botón, y es $0 si aprueba algo.

**Comprobación:** repetido dos veces en pantalla y con las funciones del servidor.

### AUT-43 · Un negocio sin Cobros activados promete «Se retiene $25» y pide tarjeta, pero no retiene nada · frena abrir · arreglo hecho en la rama de Integración (a036d0923, visto en el código), falta servirlo
Dónde: ficha y reserva de cualquier negocio de Auto u Hogar con depósito puesto y sin cuenta de cobro; en la semilla, `splash-car-wash`. Pasos: reservar un servicio de $69. Se ve: depósito de $25 y «Al terminar $44». La cita se guarda con depósito $0, así que en el local debe $69. Es el lado del cliente; POR-6 es Belleza y el lado del dueño, y ahí el cliente ve bien «No pide». Código: `lib/oficios-publico.ts:80` y `:112` mandan el depósito sin mirar la cuenta; `lib/visitas.ts:248` sí la mira; `app/(app)/n/[id]/visita/Visita.tsx:101`, `:130`, `:304`.

**Comprobación:** en pantalla en dos negocios, uno de la semilla sin tocar. Arreglo: sin cuenta, `oficiosPublico` manda depósito 0, como `lib/citas.ts:121`.

### AUT-48 · Precalificación y oferta por tu carro: el negocio debe llamar al cliente y no tiene su teléfono · frena abrir
Dónde: panel › Hoy › la solicitud, también confirmada. Se ve: «Llamas al teléfono de su cuenta», sin número ni botón; los avisos tampoco lo traen y el negocio no puede empezar un chat. El cliente lee «Te llaman a esa hora». Igual en Bienes Raíces (hipotecas, compradores en efectivo). Las citas sí lo enseñan al confirmar (`lib/citas-panel.ts:147`) y la ayuda dice que el negocio ya lo tiene. Código: `lib/visitas-inm.ts:730`, `app/panel/Visitas.tsx:97`.

**Comprobación:** repetido dos veces en pantalla y con las funciones del servidor. Arreglo: el teléfono y «Llamar», solo con la solicitud confirmada.

### AUT-49 · Si el precio cambia con la hoja abierta, se guarda el nuevo y dice «es lo que viste al pedir» · frena abrir
Dónde: ficha de un carro › Prueba de manejo, último paso. Pasos: 1) el cliente ve $20,483; 2) el concesionario sube el precio; 3) el cliente envía. Se ve: guardado con $20,589, sin aviso. No se cobra nada, pero esa copia decide una Ayuda. Pasa al subir y al bajar, y en Bienes Raíces ($2,100 → $2,200). Código: `lib/visitas-inm.ts:171`, `:221`; `app/(app)/vis/[num]/VisEstado.tsx:128`.

**Comprobación:** repetido dos veces en pantalla y con las funciones del servidor. Arreglo: mandar el total visto y avisar si cambió, como `lib/pedir.ts:613`.

### AUT-50 · Un GAP de $495 dice «Gratis» · frena abrir (con corregir el texto deja de frenar)
Dónde: concesionario › Servicios › GAP › Pedir precalificación. Se ve: «PRECIO TOTAL $495 · COSTO GRATIS» y «PRECIO GAP Gratis». También la garantía extendida de $1,295. Lo gratis es la llamada. Además «Grúa» ofrece «Pedir oferta». Código: `app/(app)/n/[id]/ver/Visita.tsx:79`, `:150`; `lib/visitas-inm.ts:111`.

**Comprobación:** en pantalla una vez (GAP); lo demás, con las funciones del servidor.

### AUT-60 · El aviso «Reseña nueva» abre «No encontramos esta página», y otros ocho avisos del panel también · frena abrir · todas las categorías
Dónde: campana del dueño › Reseña nueva. Va a `/panel/<negocio>/resenas`; la buena es `/pagina/resenas`. La página del panel solo acepta una lista cerrada de rutas (`app/panel/[id]/[[...r]]/page.tsx:77-94`).

| Aviso | Lleva a | Debe ir a | Código |
|---|---|---|---|
| `biz_resena` | /resenas | /pagina/resenas | `lib/resenas.ts:638` |
| `biz_equipo_sin_acceso`, `biz_equipo_con_acceso` | /equipo | /pagina/equipo | `app/admin/acciones-negocios.ts:795` |
| `biz_quedan_pocos` (no es de Auto) | /menu | /vendes/menu o /vendes/productos | `lib/pedir.ts:721` |
| cinco `biz_alc_…` (Comida y Mercados) | /dlv | /entrega | `app/admin/acciones-alcohol.ts:148`, `:214`, `:246`, `:291` |

**Comprobación:** el de reseñas, repetido dos veces en pantalla; los demás, código. Arreglo: corregir los siete enlaces, redirigir `/resenas` para los avisos ya mandados y pasar cada enlace de aviso por la misma lista de rutas.

### AUT-61 · Apagar «Citas» con una cita viva la deja sin entrada en el panel · frena abrir · todo negocio que solo vende por citas
Pasos: 1) cita confirmada; 2) Lo que vendes › Citas › apagar. Se ve: sin aviso, desaparecen Hoy, Clientes y la campana; el cliente la sigue viendo confirmada. Al dueño le queda el enlace del aviso; el empleado con solo «Hoy y pedidos» no entra ni con él. Las cotizaciones siguen llegando, y se contestan en Hoy. Código: `lib/panel.ts:191`, `:55`; `app/panel/Panel.tsx:269`; `app/panel/acciones-servicios.ts:234-240`.

**Comprobación:** repetido dos veces en pantalla; lo del empleado y las cotizaciones, con las funciones del servidor. Arreglo: conservar Hoy mientras haya algo vivo y decir cuántas citas hay antes de apagar.

### AUT-62 · Un taller a domicilio sin punto en el mapa se publica sin aviso y toda dirección le sale «Fuera de la zona» · frena abrir para ese taller
El mensaje es falso: falta el punto del taller. Nadie se lo dice al dueño, salvo en la familia de urgencias; la salida está en Tu página › Dirección y mapa. En la copia local ningún alta saca punto porque no tiene calles cargadas; con ellas pasaría solo cuando la dirección no se encuentra, y no se sabe con qué frecuencia. `LAUNCH-CHECKLIST.md:34` dice «cuenta como dentro»: es cierto en otras categorías y falso aquí. Código: `lib/lugar-auto.ts:91-103`, `lib/onb/alta-auto.ts:91`, `app/(app)/publica/acciones.ts:250-260`.

**Comprobación:** repetido dos veces en pantalla (ES y EN); la regla, con las funciones del servidor. Arreglo: pedir el punto en «Lo que sigue» a todo el que va a domicilio y, sin él, no ofrecer domicilio.

### AUT-88 · El equipo no puede devolver una cita cobrada sin depósito: falta el botón «Devolver» · frena abrir (misma clase que HGR-42)
Dónde: Super Admin › Transacciones › buscar la cita. Se ve: «sin depósito · pagó en total $1,325.00», y solo «Ver negocio» y «Ver cliente». Con depósito sí sale «Devolver». La cola de ayuda solo existe si el cliente la pidió, toma solo el último cobro y se cierra tras una devolución: con $25 + $293 cobrados, rechaza $318 y dice «Hasta $293 (el depósito)». Con estimado y «algo más» sin depósito, el equipo no puede terminar la devolución. El negocio sí puede devolver todo. Textos: «Hasta $25» en Transacciones, y la fila sigue «COBRADO» tras devolver $100. Código: `app/admin/Transacciones.tsx:242-244`, `lib/admin-tx.ts:122` y `:182`, `lib/admin-colas.ts:440`, `app/admin/acciones-colas.ts:836`, `lib/soporte-equipo.ts:406`.

**Comprobación:** el botón que falta, en pantalla en dos citas; la cola, dos veces en pantalla y con las funciones del servidor; Soporte, solo código, igual que el caso del depósito ya devuelto entero, donde tampoco sale el botón. Lo construye el carril de HGR-42.

## Se nota

### AUT-4 · Un carro nuevo se publica con «Inspección del estado: Sí» sin que nadie lo diga, también con título salvage · se nota
Dónde: panel › Inventario › Agregar. Pasos: llenar el carro con título salvage, sin tocar la inspección, y publicarlo. Debería: nacer apagada, y con salvage no poder encenderse. Código: `app/panel/Autos.tsx:93`; `app/(app)/n/[id]/Dealer.tsx:114`.

**Comprobación:** repetido dos veces en pantalla.

### AUT-5 · Elegir garantía en «Tu herramienta» cambia la de todos los carros, sin avisar ni poder deshacer · se nota
Pasos: un carro «como está» y otro de 12 meses; Tu herramienta › «3 meses». Se ve: los dos quedan en 3 meses. Solo se salvan los de garantía de fábrica o certificados. Está dicho en la ayuda, no en la pantalla. Código: `lib/autos.ts:326-332`.

**Comprobación:** repetido tres veces en pantalla. Arreglo: confirmar diciendo cuántos carros cambian.

### AUT-6 · «Vendido» u «Oculto» cancela las pruebas de manejo con un toque, sin preguntar · se nota
Pasos: carro con prueba confirmada; panel › Tu herramienta › apagar «En el lote»; volver a encender. Se ve: la prueba sigue cancelada y el cliente ya recibió el aviso. Código: `app/panel/Autos.tsx:239-241`, `lib/autos.ts:272-296`.

**Comprobación:** repetido dos veces en pantalla. Cancelar es a propósito; falta preguntar antes si hay pruebas vivas.

### AUT-7 · Sin señal, «Ya lo hice» contesta «Ya estaba al día», y no guardó nada · se nota
Dónde: Mis vehículos › un vehículo › recordatorio. Código: `app/(app)/cuenta/vehiculos/[id]/Historial.tsx:70-71`. En `avisos/Bandeja.tsx:41-53` y `app/panel/Autos.tsx:99-103` hay otros botones que no dicen nada si falla la red.

**Comprobación:** repetido dos veces en pantalla; en `/avisos` sin señal, «En 2 semanas» no hace ni dice nada. Los de `Autos.tsx`, solo código. Arreglo: usar `conRed` y separar «sin señal» de «ya cambió».

### AUT-8 · La ayuda promete que anotar un servicio reinicia su recordatorio, y no lo hace · se nota
Código: `lib/vehiculos.ts:302-316`; `docs/ayuda/auto-recordatorios.md:13` (ES y EN).

**Comprobación:** repetido dos veces en pantalla. Lo reinicia «Ya lo hice», no «Anotar».

### AUT-9 · Los carros que el vendedor escribe al publicar su negocio no llegan a su página ni a su panel · se nota
Dónde: Publica tu negocio › Venta de Autos › Tu inventario. Se guardan en `category_attrs.items`, y la ficha y el panel solo leen `vehicle_listings`. Los 4 de ejemplo ya vienen marcados. Código: `app/(app)/publica/acciones.ts:216-217`, `lib/autos.ts:85-92`, `lib/onb/datos.ts:398`.

**Comprobación:** en pantalla, un alta completa: «0 en el lote» en la ficha y en el panel.

### AUT-10 · Un depósito por encima del tope dice «Guardado» y queda en $0 · se nota · ARREGLADO en `main` 7a0d1b811 (visto en el código)
Pasos: Lo que vendes › Citas › DEPÓSITO 600 › Guardar. Se ve: queda en $0; el de trabajo grande de $1,500 desaparece. Debería: rechazarlo con «Hasta $500». Código: `app/panel/acciones-oficios.ts:208-209`.

**Comprobación:** repetido dos veces en pantalla sobre f0e929c0c.

### AUT-11 · «Estimado aprobado», con hora, sale antes de que el cliente apruebe · se nota
Dónde: `/cita/<número>` con el estimado esperando. La hora es la del envío, incluso después de aprobar. En Hogar, «Precio aprobado». Código: `app/(app)/cita/[num]/Estado.tsx:168`, `lib/citas.ts:528`.

**Comprobación:** visto en pantalla por dos recorridos; confirmado en el código.

### AUT-12 · No se puede agregar un carro anterior al año 2000 · se nota
La lista va de 2026 a 2000 y no hay campo para escribirlo; el servidor acepta desde 1950. Código: `app/(app)/n/[id]/Oficios.tsx:458`, `lib/vehiculos.ts:32`.

**Comprobación:** en pantalla y en el código.

### AUT-13 · Si se cae el apartado de una pieza, la solicitud queda en «Ya apartaste» y las otras ofertas siguen cerradas · se nota
Pasos: apartar con un negocio y cancelar el apartado. Se ve: «Ya apartaste», sin botón, aunque la otra oferta siga vigente. Pasa igual cuando el negocio dice «No lo tengo»; ahí el panel añade que los artículos «quedaron en 0 en tu Tienda», aunque era una pieza pedida. Código: `lib/apartados.ts:593-608` y `:682-698`.

**Comprobación:** en pantalla, cada caso dos veces.

### AUT-14 · Con una sola respuesta, el titular de la comparación no dice el precio · se nota
Un rango de $200 a $350 dice «Hay que verlo»; con «respondió 1 de 3» sale vacío. También en traslado y flotas. Código: `app/(app)/pre/[num]/SolicitudAuto.tsx:47-53`.

**Comprobación:** en pantalla en dos solicitudes; el titular vacío, solo código.

### AUT-15 · Si el taller elegido dice «No puedo», la cotización queda gastada y los otros talleres cerrados · se nota
Código: `lib/solicitudes.ts:606-609`. Arreglo: reabrirla si sigue vigente.

**Comprobación:** reproducido dos veces con las funciones del servidor; que pase igual si la deja vencer, solo código.

### AUT-16 · La cotización de un carro se puede usar para reservar otro, sin aviso · se nota
Se cotiza un Corolla y la cita sale para un Camry con el precio del Corolla, si ese es el vehículo principal. Código: `lib/visitas.ts:206`, `:215`; `lib/solicitudes.ts:598`.

**Comprobación:** reproducido dos veces con las funciones del servidor. En Hogar (la casa), solo código.

### AUT-17 · Una cotización que vence sin respuestas no avisa al cliente · se nota
Código: `lib/solicitudes.ts:186`, solo avisa en pre-estimados.

**Comprobación:** reproducido en cotización; pieza y traslado, solo código.

### AUT-18 · Una urgencia aceptada cerca de medianoche termina antes de lo prometido · se nota
Aceptada a las 11:50 PM con 60 minutos, acaba a las 11:59 PM y «No llegó» se abre a las 12:59 AM en vez de a la 1:50 AM. Código: `lib/solicitudes.ts:1366`, `:1370`.

**Comprobación:** la cuenta, en la base; el resto, código.

### AUT-19 · El taller no puede marcar que el cliente nunca trajo el carro · se nota
Solo puede cancelar, y queda como cancelada por el negocio. Código: `lib/citas-flujo.ts:409`, `:420`. Ver junto con POR-8.

**Comprobación:** reproducido dos veces con las funciones del servidor.

### AUT-35 · Con el estimado sin contestar, la cita dice TOTAL $0 · se nota
Debería decir «Por aprobar». Igual en Hogar. Código: fila TOTAL de `app/(app)/cita/[num]/Estado.tsx`.

**Comprobación:** repetido en pantalla; confirmado en el código.

### AUT-36 · Un precio «Desde» o «Se cotiza» queda como total cerrado en la cita y en el panel · se nota
«Desde $165» pasa a TOTAL $165; uno que suele costar de $2,500 a $4,500, a TOTAL $2,500. La revisión antes de enviar sí dice «Desde». El «Desde» falla igual en Hogar. Código: `lib/visitas.ts:293-305` no lo guarda; `lib/citas.ts:632` y `lib/citas-panel.ts:150` lo buscan ahí.

**Comprobación:** en pantalla, tres citas; confirmado en la base.

### AUT-37 · «No había nadie» se queda con el depósito con un solo toque, sin preguntar ni deshacer · se nota
Igual en Hogar. «No puedo» también va directo, y ahí solo se suelta la retención. Código: `app/panel/Citas.tsx:79`, `:266-267`.

**Comprobación:** repetido dos veces en pantalla; confirmado en el código.

### AUT-38 · Diagnóstico de $89: «Tu dinero» dice «Pagas en el taller», y va a la tarjeta · se nota
La tarjeta de abajo sí avisa «Se retiene al aprobar $89»; las dos se contradicen. El botón «Solo el diagnóstico» sí dice el monto; «No hacer arreglos» no. Igual en Hogar. Código: `app/(app)/cita/[num]/EstimadoCliente.tsx`.

**Comprobación:** el texto, dos veces en pantalla; el botón «No hacer arreglos», una vez; confirmado en el código.

### AUT-44 · Al elegir el modelo, la app adivina la medida de las gomas y la guarda como si la hubiera dado el cliente · se nota
Dónde: Mis vehículos › Agregar. Un Camry queda con 215/55R17, sin mirar año ni versión, y al agregar o editar no hay campo para verla. Llega escrita a «Preguntar precio», a la cita por llanta y al filtro de la Tienda, y el taller la ve como dato del cliente. En las dos primeras se puede corregir. Código: `app/(app)/n/[id]/Oficios.tsx:37`, `:465`; `pieza/Pieza.tsx:44`; `Tienda.tsx:44`.

**Comprobación:** repetido dos veces en pantalla; confirmado en el código. Arreglo: enseñarla como «sugerida» en un campo opcional.

### AUT-45 · Un carro salvage que no puede ir por la calle ofrece «Prueba de manejo», también en tu casa · se nota
El servidor la acepta. Pasa con todos los que no van por la calle. Código: `lib/visitas-inm.ts:165`, `:204-209`.

**Comprobación:** en pantalla hasta el último paso, dos carros; el envío, con las funciones del servidor. Decidido por la coordinación (24 dic): un carro que no puede circular legalmente (salvage sin reconstruir, sin placa posible, «no enciende») no ofrece prueba de manejo en ningún sitio; dice «Verlo en el lote», sin moverlo, y el servidor lo rechaza.

### AUT-51 · «Otra hora»: el cliente lee «Esa hora ya no está libre», y sí lo está · se nota
Es un texto fijo; al proponer otra hora, la original se libera. Igual en Bienes Raíces. Código: `app/(app)/vis/[num]/VisEstado.tsx:54`.

**Comprobación:** repetido dos veces en pantalla y con las funciones del servidor.

### AUT-52 · En Buscar › Carros, un salvage sale igual que uno limpio · se nota
Solo se dice al abrirlo; un título reconstruido tampoco se marca. La lista mezcla además scooters, remolques y tráileres. Código: `lib/inventario-buscar.ts:36-46`.

**Comprobación:** repetido dos veces en pantalla; confirmado en el código. La regla del propio código es que un salvage lo diga siempre (`lib/autos-comun.ts:71`).

### AUT-53 · No se puede cambiar la hora de una prueba de manejo, precalificación u oferta · se nota
Hay que cancelar y pedir otra vez. No es un fallo sino algo que falta. Decidido por la coordinación (24 dic): se hace, detrás de los que frenan; «Cambiar hora» reserva la nueva y suelta la vieja en un solo paso, con aviso al negocio. Código: `lib/visitas-cambio.ts`.

**Comprobación:** en pantalla y en el código.

### AUT-63 · La vista previa del alta dice «En To'Latino desde d 2026» («since e 2026») · se nota · todas las categorías
Código: `app/(app)/publica/vista.ts:43` usa una letra del mes en vez del mes.

**Comprobación:** repetido dos veces en pantalla; confirmado en el código.

### AUT-64 · En esa vista previa, un servicio escrito a mano sale a «$0» y no «Sin precio» · se nota
Solo lo ve el dueño; el servicio queda sin venta. En Auto no hay dónde poner ese precio en el alta. Código: `app/(app)/publica/logica.ts:120`.

**Comprobación:** repetido dos veces en pantalla; confirmado en el código.

### AUT-71 · En una cita cancelada, «Cancelada» lleva la hora en que el negocio contestó · se nota
Cancelada a las 6:44, dice 6:08. Igual en Hogar y, por código, en las demás citas. Código: `app/(app)/cita/[num]/Estado.tsx:158-159`, `lib/citas.ts:607`.

**Comprobación:** en pantalla, tres citas; repetido con las funciones del servidor. Arreglo: dejar «Confirmada» con su hora y añadir «Cancelada» con la suya.

### AUT-72 · «Listo aprox.» solo ofrece hoy y tres días más; el servidor y la ayuda dicen 14 · se nota
Una pieza que tarda más no se puede anunciar hasta que falten tres días. Código: `app/panel/Citas.tsx:303`, `lib/citas-flujo.ts:164-167`; `docs/ayuda/auto-progreso-del-taller.md:27`.

**Comprobación:** repetido dos veces en pantalla; confirmado en el código.

### AUT-74 · Auxilio aceptado: al cliente se le dice una franja sin minutos, «5 AM–6 AM», cuando el negocio tiene 5:53–6:23 · se nota
Además «CUÁNDO» dice 5:53–7:53. En la segunda cita, hasta las 6:56 y se le dijo «5–6 AM». Código: `app/(app)/cita/[num]/Estado.tsx:110` (quita los minutos) y `:115`.

**Comprobación:** en pantalla, dos citas; confirmado en el código por otro modelo. Arreglo: usar la hora de llegada de la cita, con minutos.

### AUT-75 · El remolque puede llegar como «Cambio de goma en carretera», con el precio de la goma · se nota
Pasos: 1) un negocio con «Remolque» $95 y «Cambio de goma» $65, sin marcar para qué tipo de auxilio es cada uno; 2) el cliente pide un remolque. Se ve: el negocio recibe su ítem de $65 y el cliente ve «salida $65–$95». Código: `lib/solicitudes.ts:1160-1166` (sin marca, toma el más barato).

**Comprobación:** repetido en pantalla en dos solicitudes; confirmado en el código por otro modelo. El negocio de la semilla está así, y el panel deja no marcarlo. Arreglo: pedir el tipo al publicar, y sin tipo no ofrecerlo para remolque.

### AUT-76 · Reservar con extras: la línea del servicio ya trae los extras y luego salen otra vez, como si se cobraran doble · se nota
«Lavado a mano $95 · Pelo $25 · Motor $25 · Total $95», con base de $45. El total es correcto. Código: `app/(app)/n/[id]/visita/Visita.tsx:113` y `:306`.

**Comprobación:** en pantalla en cuatro negocios, ES y EN, por tres ayudantes; confirmado en el código. Arreglo: en la primera línea, el precio sin extras.

### AUT-77 · El traslado enseña textos de taller, no dice a dónde se entrega y acepta el mismo origen y destino · se nota
Reserva: «Esperas en el taller», «Antes de tocar el carro» y «Guárdame las piezas viejas». La cita del cliente solo dice «DÓNDE», con el origen (también en la grúa); el panel sí dice «ENTREGAR». Se puede pedir con los dos lugares iguales («0 mi»), y un precio exacto sale «$200–$200». Código: `app/(app)/n/[id]/visita/Visita.tsx:290-296` y `:329`, `app/(app)/cita/[num]/Estado.tsx:188`.

**Comprobación:** en pantalla una vez; los textos y el destino que falta, confirmados en el código por otro modelo.

### AUT-78 · Con la cita abierta antes de que el taller reciba el carro, la pantalla no se refresca · se nota
80 segundos después de mandar el estimado seguía «Cita confirmada · Cambiar hora · Cancelar». Cancelar desde ahí no cancela. Código: `app/(app)/cita/[num]/Estado.tsx:60` (solo mira si espera respuesta o si el carro ya está en el taller).

**Comprobación:** en pantalla, dos citas; confirmado en el código por otro modelo. Arreglo: mirar también en «confirmada» el día de la cita.

### AUT-79 · «Retenido en tu visa ·· 3184: $371», cuando $159 están retenidos en otra tarjeta · se nota
Pasa si el cliente aprueba el estimado con una tarjeta y «Encontré algo más» con otra. Lo retenido es correcto; el texto nombra solo la primera. Código: `app/(app)/cita/[num]/EstimadoCliente.tsx:177`.

**Comprobación:** en pantalla, dos citas; confirmado en el código por otro modelo. Arreglo: una línea por tarjeta.

### AUT-83 · Panel «Hoy» del taller: «VENDIDO HOY $0» después de cobrar $318 · se nota (misma causa que COM-18)
Hoy solo suma pedidos. Vale para todo negocio de citas. Código: `lib/pedidos.ts:167` y `:174`; la cuenta que sí incluye citas ya existe y nadie la usa (`lib/cobros.ts:1551`).

**Comprobación:** en pantalla, dos veces; confirmado en el código. Arreglo: que Hoy use esa cuenta; cierra también COM-18.

### AUT-84 · Si el equipo pausa las cotizaciones, un servicio que «se cotiza» pasa a reservarse con un precio que nadie publicó · se nota
Pasos: Super Admin › el negocio › Lo que vende › Pausar Cotizaciones. El equipo lee que la página dirá «llama al negocio», pero sale «Reservar». Con la semilla sin tocar («A otro estado», traslado-autos-quisqueya) la cita queda en $450, el mínimo del rango. Código: `app/(app)/n/[id]/Oficios.tsx:85`; `lib/visitas.ts` no mira la pausa.

**Comprobación:** en pantalla, dos veces, con un servicio preparado para la prueba; con la semilla sin tocar, con las funciones del servidor. El total es la causa de AUT-36; que se abra la reserva es otra. Arreglo: con la pausa, «llamar», y que el servidor lo rechace.

### AUT-85 · Un cierre temporal con citas dentro no avisa a los clientes, y les sigue llegando «tu cita es mañana» · se nota
Pasa si cierra el equipo o el propio negocio, y a ninguno se le dice que hay citas esos días. Todas las categorías con citas. Código: `lib/citas-flujo.ts:279`. La línea 2455 de `LAUNCH-CHECKLIST.md` solo cubre la visita de un plan: conviene ampliarla.

**Comprobación:** el cierre del equipo, en pantalla con dos citas; el del negocio y el recordatorio, solo código. Arreglo: enseñar las citas al cerrar, avisar con cambiar o cancelar y no mandar el recordatorio.

### AUT-86 · Alta solo a domicilio: falta la calle y el botón dice «MARCA AL MENOS UN DÍA» · se nota
Ya había seis días marcados. Solo Auto. Código: `app/(app)/publica/Publica.tsx:214`, `logica.ts:146`.

**Comprobación:** en pantalla, dos veces; confirmado en el código. Arreglo: «FALTA TU PUNTO BASE».

## Menor

- **AUT-20 ·** Un «Sí» a «Algo más» no dice a qué línea responde (`app/(app)/cita/[num]/acciones.ts:31`). Con las funciones del servidor.
- **AUT-21 ·** Con el carro listo, «Lo final» puede bajar y volver a subir sin aviso, nunca por encima de lo aprobado (`lib/estimados.ts:393-413`). Con las funciones del servidor.
- **AUT-22 ·** Reenviar un pre-estimado vencido se salta la pausa de cotizaciones (`lib/solicitudes.ts:333-359`). Con las funciones del servidor.
- **AUT-23 ·** «Vale 7 días» cuenta desde la primera respuesta; la segunda dura menos, aunque la fecha se ve (`lib/solicitudes.ts:221`). Con las funciones del servidor.
- **AUT-24 ·** Una medida LT dice «Escribe la medida de tus llantas», como si no se hubiera escrito nada (`Pieza.tsx:47`). No aceptarla es a propósito; falta decir que llame. En pantalla.
- **AUT-25 ·** «11:00 a.m..», con doble punto, en el panel y en el aviso del apartado (`app/panel/Apartados.tsx:141`). En pantalla.
- **AUT-26 ·** «Ya no las necesito» cancela la cotización con un toque, sin confirmar. En pantalla.
- **AUT-27 ·** «Guardado · ya se ve en tu página» sale también con un carro oculto o vendido (`app/panel/Autos.tsx:174`). En pantalla.
- **AUT-28 ·** Plurales fijos: «Cada 1 meses», «1 vehículos», «EN 1 DÍAS»; y «o a las 90,000 mi» sin fecha delante. Código.
- **AUT-29 ·** Los retiros de NHTSA salen sin decir que el texto es oficial y en inglés (`Historial.tsx`, `Dealer.tsx`). Código; la tabla local está vacía.
- **AUT-30 ·** En Venta de Autos el panel dice «Visitas» y avisa «con la dirección» en una precalificación u oferta, que son por teléfono; los avisos de Auto dicen «presupuesto» donde la pantalla dice «cotización». Código y base.
- **AUT-31 ·** Ayudas que nombran botones o pantallas que no existen: `auto-historial-del-vehiculo.md`, `auto-mis-vehiculos.md`, `admin-auto-llantas-traslado-y-flotas.md`. Código.
- **AUT-32 ·** El Negocio 360° no enseña marcas, tipos de vehículo ni piezas, que deciden quién recibe flotas, traslado y urgencias. Código.
- **AUT-39 ·** «1 reseñas» en el panel (`ResenasPanel.tsx:37`; familia de CAT-14). En pantalla.
- **AUT-40 ·** Super Admin › Transacciones enseña la comisión entera ($4.00) tras devolver en parte; quedan $1.60 (`lib/admin-tx.ts:122`). En pantalla y código.
- **AUT-41 ·** La ayuda de una cita marcada «No había nadie» no tiene el motivo «Sí estaba»; solo «No me devolvieron el depósito» u «Otra cosa» (`lib/ayuda-cita.ts:87`, `:170`). Igual en Hogar. En pantalla y código.
- **AUT-46 ·** Un millaje de «85,000.5» se guarda como 850,005 (`app/(app)/n/[id]/Oficios.tsx:468`, `Vehiculos.tsx:77`, `Historial.tsx:95`). En pantalla y código.
- **AUT-47 ·** Mis vehículos acepta el VIN de otro carro; el panel del concesionario sí compara el año (`lib/vehiculos.ts:42`). En pantalla y código.
- **AUT-54 ·** La hoja de prueba no dice que el carro está «Apartado en persona» (`lib/visitas-inm.ts`). En pantalla y código.
- **AUT-55 ·** El enlace de un carro oculto dice «Este negocio no está en To'Latino», y el negocio sigue abierto (`app/(app)/n/[id]/ver/page.tsx:19`). En pantalla y código.
- **AUT-56 ·** Un carro oculto por el equipo conserva la etiqueta «EN EL LOTE» (`app/panel/Autos.tsx:67`). En pantalla y código.
- **AUT-57 ·** En una llamada dice «2 horas antes de ir» (`app/(app)/n/[id]/ver/Visita.tsx:190`). En pantalla y código.
- **AUT-58 ·** «Hasta 24 h para aceptar» no dice el otro límite: 1 h antes de la hora nueva (`app/panel/Visitas.tsx:122`). Código.
- **AUT-59 ·** La oferta por tu carro no pide año, marca, millas ni estado. Ya previsto en `catalogo-venta-autos.md:824`; pesa más junto con AUT-48. En pantalla y código.
- **AUT-65 ·** La ayuda del alta dice «hasta 5 especialidades» y el tope es 3 (`docs/ayuda/panel-publica-tu-taller-de-auto.md:11`). En pantalla y código.
- **AUT-66 ·** «Otro servicio» con el nombre de uno ya marcado crea dos iguales (`lib/onb/alta-auto.ts:49-53`; igual en `lib/onb/alta-catalogo.ts:202`). En pantalla y código.
- **AUT-67 ·** Tras una cita a domicilio, el aviso dice «te entregó tu carro» (`lib/citas-flujo.ts:146`, `lib/estimados.ts:475`). En pantalla y código.
- **AUT-68 ·** El cliente no recibe aviso cuando el negocio contesta su reseña; en todas las categorías (`lib/resenas.ts:788-802`). Repetido de COM-22, ya hecho en `claude/carril-arreglos` 5a11fb62b, sin integrar. En pantalla y código.
- **AUT-69 ·** En el alta en inglés salen «23 ENE» y «EN TO'LATINO» (`app/(app)/publica/acciones.ts:152`, `:212`; `vista.ts:39`). En pantalla y código.
- **AUT-70 ·** El dueño no recibe aviso cuando el equipo le verifica o le quita ASE, inspector o seguros. En pantalla (ASE) y código.
- **AUT-73 ·** La ayuda dice que la respuesta a una reseña no se cambia, y el panel deja editarla 3 veces en 7 días, a propósito (`docs/ayuda/panel-resenas.md:14`, `:24`, `:34`, `:47`, `:57`, `:67`). Todas las categorías. En pantalla y código.
- **AUT-80 ·** Al negocio que pierde un auxilio, «Ver la visita» le abre «Cita no encontrada» (`app/panel/Solicitudes.tsx:243`). Repetido de HGR-21. En pantalla, dos veces, y código.
- **AUT-81 ·** «Ya no la necesito» cancela el auxilio de un toque, sin preguntar; al negocio no le avisa y su panel dice «Se cerró sin que nadie la tomara» (`lib/solicitudes.ts:298-303`, `app/panel/Solicitudes.tsx:242`). En pantalla, dos veces, y código.
- **AUT-82 ·** Textos del servicio a domicilio: al terminar una grúa, «lo pagas en el negocio»; en un lavado, «El mecánico va a donde está» y «El taller te da el estimado» (`lib/pago-local.ts:57`, `app/_dir/LugarCarro.tsx:108`, `app/(app)/n/[id]/Oficios.tsx:155`). En pantalla una vez y código.
- **AUT-87 ·** Una cotización sin respuestas que cierra el equipo dice «Respuestas · 1/1»; por código, también cuenta a quien no contestó cuando la persona elige a otro o cancela. Auto y Hogar. En pantalla, dos veces, y código.

### AUT-89 · La cita del panel sigue con el total de antes después de aprobar un arreglo · menor (de Auto, con AUT-35)
Visto una vez en pantalla («TOTAL $89» con $212 aprobados) y repetido el 24 dic con las funciones del servidor, en 3 casos: servicio de $45 y arreglo aprobado de $106; la cita sigue
en $45 mientras se trabaja y solo pasa a $151 al cerrarla. El dinero está bien. «TOTAL» enseña el total guardado (`app/panel/Citas.tsx:267`), que no cuenta lo aprobado (`lib/estimados.ts`).
Arreglo: mientras se trabaja, sumar lo aprobado o decir «Servicio $45 · Aprobado $106».

## Ya conocidos que también pasan en Autos
CAT-10 («Atrás» en el paso 3 de la reserva pierde todo), CIT-2, CIT-4, CIT-6 y POR-10 (el taller no tiene «No llegó»; la decisión JS ya manda ponerlo).

## Qué no se probó
- Nada en el sandbox ni con Stripe de verdad: los cobros son simulados. Tampoco la disputa del banco.
- Los arreglos: todo se vio sobre f0e929c0c. Falta repetir cada uno cuando esté servido, empezando por AUT-43.
- Rentas de vehículos: las lleva otra revisión (REN).
- Subir y quitar fotos de un carro a la venta; bajar desde Super Admin el tope del cargo por documentos.
- Revisión antes de comprar, reinspección y emisiones; «Hay que verlo» y «Preguntar algo» en un pre-estimado.
- Reservar en un negocio que solo va a domicilio, recién dado de alta; el «No puedo» de un negocio a domicilio.
- Cerrar una pieza con motivo desde Super Admin; dos devoluciones a la vez.
- Sin señal, fuera de cotizar; traslado y flotas en inglés de principio a fin.
- No existen, así que no se probaron: precio por milla y cambiar el destino de una grúa.

## Cómo se comprobó auxilio, traslado, lavado y flotas
El ayudante que iba a refutar ese bloque quedó parado y no entregó nada. AUT-74 a 82 se comprobaron de otra forma: un modelo distinto del que los vio leyó el código, sin repetirlos con las funciones del servidor. AUT-75, 76, 78, 79 y 80 se vieron además en otra vuelta de pantalla; AUT-77 y 82, en una sola.

## Arreglos hechos (24 dic)
Primer bloque de este carril: AUT-8, 12, 14, 24, 25, 31, 32, 44, 65 y 70, y AUT-46 y 47 en el formulario del vehículo. Va como parche sobre la punta del 5b (`89d4cae1b`), porque esta rama
trae Transporte sin integrar: `git am -3 docs/diseno/plan/entregas/autos-1.patch`. Trae la migración 0881.
Sin empezar, para LAUNCH: AUT-7, AUT-29, AUT-89 y el resto de AUT-46 (los campos de «Millaje» y de «Anotar» todavía leen «85,000.5» como 850,005).
