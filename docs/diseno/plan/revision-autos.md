# Revisión de Autos: hallazgos

_24 dic 2026, sobre `main` f0e929c0c, en una base local. Rutas desde `apps/web/`. Lo de seguridad, permisos, datos personales o dinero que se pueda aprovechar no está aquí: va aparte (Seguridad · S-100 a S-103 y otros sin número, ya repartidos por la coordinación)._

**Informe en curso (primera parte).** Hechos: presupuesto, cotizar, piezas y llantas en pantalla; dinero, plazos, alta y equipo en el código. En marcha: citas de taller y a domicilio, concesionario y Mis vehículos. Falta: grúa y auxilio, lavado, flotas, panel y Super Admin en pantalla.

«Comprobación» la hizo otro modelo intentando refutar el hallazgo. Cada una dice si se vio **en pantalla**, se reprodujo con las **funciones del servidor**, o solo se leyó en el **código**.

## Frena abrir

### AUT-1 · En el estimado, una pieza de «12,50» se cobra a $1,250 · frena abrir (amplía COM-19)
Dónde: panel › cita con el carro en el taller › Armar el estimado, teléfono, ES. Pasos: 1) teclear «12,50» en PRECIO DE LA PIEZA; 2) foto y Mandar al cliente; 3) el cliente aprueba; 4) Listo para recoger; 5) «Ya lo recogí». Se ve: el campo queda en «1250» sin aviso y se cobran $1,325 con impuesto. Al revés, «1.250,50» queda en $1.25. Debería verse: $12.50. El taller y el cliente ven la cifra mala antes de aprobar. Código: `app/panel/Estimado.tsx:85`, `:17` y `:123`; el mismo campo sirve a Hogar (material). La misma limpieza está en precio, extras y recargo (`app/panel/Oficios.tsx:23-24`) y en el monto a devolver o rebajar de una ayuda (`app/panel/Citas.tsx:413`; tope del servidor sin comprobar).

**Comprobación:** en pantalla hasta el cobro, una vez; confirmado en el código. Arreglo: una sola función que lea dinero, con coma o punto, en todos esos campos.

### AUT-2 · El depósito de las citas se come el punto: «25.00» se guarda como $250 y «5.00» como $500 · frena abrir (amplía COM-19)
Dónde: panel › Lo que vendes › Citas › DEPÓSITO, Auto y Hogar. Pasos: teclear «25.00» y Guardar. Se ve: «Guardado» y un depósito de $250. Pasa la regla «de 5 en 5», así que nada avisa. Debería verse: $25. Código: `app/panel/Oficios.tsx:342`, y el trabajo grande en `:350-352`. Con un servicio con precio, el depósito no pasa de ese precio; en «desde», cotización o a $0 va entero (`lib/total-servicio.ts:69-78`).

**Comprobación:** el guardado lo vio en pantalla el carril Revisión, solo con «trabajo grande» encendido. En `main` 7a0d1b811, que arregla CIT-1, el campo sigue igual (`Oficios.tsx:343`) y ya se guarda siempre (la regla nueva, ejecutada aparte, acepta los $250). Qué se le retiene al cliente: leído en el código, sin ver.

### AUT-3 · Con la cita abierta, el estimado llega con lo necesario sin marcar y el botón principal lo rechaza todo; con una versión 2, aprobar falla · frena abrir
Dónde: `/cita/<número>` del cliente. Pasos (a): 1) abrir la cita antes de que llegue el estimado; 2) el taller lo manda y la pantalla se refresca sola. Se ve: «Necesario ahora» sin marcar y el botón «No hacer arreglos»; un toque lo rechaza todo y el taller ya no puede mandar otro. Recién abierta sale marcada y dice «Aprobar». Pasos (b): 1) tener abierta la versión 1; 2) llega la 2; 3) marcar y aprobar. Se ve: «El estimado cambió. Revísalo otra vez», siempre, hasta recargar. Código: `app/(app)/cita/[num]/EstimadoCliente.tsx:29` y `Estado.tsx:344`. Parecido a CAT-20, en otra pantalla.

**Comprobación:** reproducido dos veces con el componente real, sin navegador. Falta verlo en pantalla. Arreglo: `key` con la versión del estimado en `Estado.tsx:344`.

## Se nota

### AUT-4 · Un carro nuevo se publica con «Inspección del estado: Sí» sin que nadie lo diga, también con título salvage · se nota
Dónde: panel › Inventario › Agregar. Pasos: llenar el carro con título salvage, sin tocar la inspección, y publicarlo. Debería: nacer apagada, y con salvage no poder encenderse. Código: `app/panel/Autos.tsx:93`; `app/(app)/n/[id]/Dealer.tsx:114`.

**Comprobación:** código y base (acepta salvage con inspección). Falta en pantalla.

### AUT-5 · Elegir garantía en «Tu herramienta» cambia la de todos los carros, sin avisar ni poder deshacer · se nota
Pasos: un carro «como está» y otro de 12 meses; Tu herramienta › «3 meses». Se ve: los dos quedan en 3 meses. Solo se salvan los de garantía de fábrica o certificados. Está dicho en la ayuda, no en la pantalla. Código: `lib/autos.ts:326-332`.

**Comprobación:** reproducido en la base. Arreglo: confirmar diciendo cuántos carros cambian.

### AUT-6 · «Vendido» u «Oculto» cancela las pruebas de manejo con un toque, sin preguntar · se nota
Pasos: carro con prueba confirmada; panel › Tu herramienta › apagar «En el lote»; volver a encender. Se ve: la prueba sigue cancelada y el cliente ya recibió el aviso. Código: `app/panel/Autos.tsx:239-241`, `lib/autos.ts:272-296`.

**Comprobación:** código. Cancelar es a propósito; falta preguntar antes si hay pruebas vivas.

### AUT-7 · Sin señal, «Ya lo hice» contesta «Ya estaba al día», y no guardó nada · se nota
Dónde: Mis vehículos › un vehículo › recordatorio. Código: `app/(app)/cuenta/vehiculos/[id]/Historial.tsx:70-71`. En `avisos/Bandeja.tsx:41-53` y `app/panel/Autos.tsx:99-103` hay otros botones que no dicen nada si falla la red.

**Comprobación:** código. Falta en pantalla. Arreglo: usar `conRed` y separar «sin señal» de «ya cambió».

### AUT-8 · La ayuda promete que anotar un servicio reinicia su recordatorio, y no lo hace · se nota
Código: `lib/vehiculos.ts:302-316`; `docs/ayuda/auto-recordatorios.md:13` (ES y EN).

**Comprobación:** reproducido en la base. Lo reinicia «Ya lo hice», no «Anotar».

### AUT-9 · Los carros que el vendedor escribe al publicar su negocio no llegan a su página ni a su panel · se nota
Dónde: Publica tu negocio › Venta de Autos › Tu inventario. Se guardan en `category_attrs.items`, y la ficha y el panel solo leen `vehicle_listings`. Los 4 de ejemplo ya vienen marcados. Código: `app/(app)/publica/acciones.ts:216-217`, `lib/autos.ts:85-92`, `lib/onb/datos.ts:398`.

**Comprobación:** código y base. Falta en pantalla.

### AUT-10 · Un depósito por encima del tope dice «Guardado» y queda en $0 · se nota · ARREGLADO en `main` 7a0d1b811 (visto en el código)
Pasos: Lo que vendes › Citas › DEPÓSITO 600 › Guardar. Se ve: queda en $0; el de trabajo grande de $1,500 desaparece. Debería: rechazarlo con «Hasta $500». Código: `app/panel/acciones-oficios.ts:208-209`.

**Comprobación:** código y la misma cuenta repetida aparte. Falta en pantalla.

### AUT-11 · «Estimado aprobado», con hora, sale antes de que el cliente apruebe · se nota
Dónde: `/cita/<número>` con el estimado esperando. La hora es la del envío, incluso después de aprobar. En Hogar, «Precio aprobado». Código: `app/(app)/cita/[num]/Estado.tsx:168`, `lib/citas.ts:528`.

**Comprobación:** visto en pantalla por dos recorridos; confirmado en el código.

### AUT-12 · No se puede agregar un carro anterior al año 2000 · se nota
La lista va de 2026 a 2000 y no hay campo para escribirlo; el servidor acepta desde 1950. Código: `app/(app)/n/[id]/Oficios.tsx:458`, `lib/vehiculos.ts:32`.

**Comprobación:** en pantalla y en el código.

### AUT-13 · Si se cae el apartado de una pieza, la solicitud queda en «Ya apartaste» y las otras ofertas siguen cerradas · se nota
Pasos: apartar con un negocio y cancelar el apartado. Se ve: «Ya apartaste», sin botón, aunque la otra oferta siga vigente. Por código pasa igual cuando el negocio dice «No lo tengo». Código: `lib/apartados.ts:593-608` y `:682-698`.

**Comprobación:** en pantalla una vez (cancelar); «No lo tengo», solo código.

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

## Menor

- **AUT-20 ·** Un «Sí» a «Algo más» no dice a qué línea responde (`app/(app)/cita/[num]/acciones.ts:31`). Con las funciones del servidor.
- **AUT-21 ·** Con el carro listo, «Lo final» puede bajar y volver a subir sin aviso, nunca por encima de lo aprobado (`lib/estimados.ts:393-413`). Con las funciones del servidor.
- **AUT-22 ·** Reenviar un pre-estimado vencido se salta la pausa de cotizaciones (`lib/solicitudes.ts:333-359`). Con las funciones del servidor.
- **AUT-23 ·** «Vale 7 días» cuenta desde la primera respuesta; la segunda dura menos, aunque la fecha se ve (`lib/solicitudes.ts:221`). Con las funciones del servidor.
- **AUT-24 ·** Una medida LT dice «Escribe la medida de tus llantas», como si no se hubiera escrito nada (`Pieza.tsx:47`). No aceptarla es a propósito; falta decir que llame. En pantalla.
- **AUT-25 ·** «11:00 a.m..», con doble punto, en el panel y en el aviso del apartado (`app/panel/Apartados.tsx:141`). En pantalla.
- **AUT-26 ·** «Ya no las necesito» cancela la cotización con un toque, sin confirmar. En pantalla.
- **AUT-27 ·** «Guardado · ya se ve en tu página» sale también con un carro oculto o vendido (`app/panel/Autos.tsx:174`). Código.
- **AUT-28 ·** Plurales fijos: «Cada 1 meses», «1 vehículos», «EN 1 DÍAS»; y «o a las 90,000 mi» sin fecha delante. Código.
- **AUT-29 ·** Los retiros de NHTSA salen sin decir que el texto es oficial y en inglés (`Historial.tsx`, `Dealer.tsx`). Código; la tabla local está vacía.
- **AUT-30 ·** En Venta de Autos el panel dice «Visitas» y avisa «con la dirección» en una precalificación u oferta, que son por teléfono; los avisos de Auto dicen «presupuesto» donde la pantalla dice «cotización». Código y base.
- **AUT-31 ·** Ayudas que nombran botones o pantallas que no existen: `auto-historial-del-vehiculo.md`, `auto-mis-vehiculos.md`, `admin-auto-llantas-traslado-y-flotas.md`. Código.
- **AUT-32 ·** El Negocio 360° no enseña marcas, tipos de vehículo ni piezas, que deciden quién recibe flotas, traslado y urgencias. Código.
