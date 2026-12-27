# Transporte, completa — plan del 23 dic (carril Planes, decisión DQ)

**No se construye hasta el OK del fundador.** Sale de leer el código de las tres puntas (main 204bd03). **[V] = además visto en la app, en teléfono (23 dic); [v] = visto en parte.** Lo demás está leído. Sin recorrer: catálogo apagado, renta, reparto y grúa por dentro, inglés, computadora y Super Admin.
Rutas desde `apps/web/`. Lo de datos y permisos va en el documento privado, en su propia subida (TR-0), exigida antes de encender.

## En corto

- Transporte tiene 30 subcategorías y 252 servicios sugeridos en 9 familias, **sin cargar**. Dos subcategorías enteras esperan al abogado: transporte de trabajadores y conductor designado.
- Existe un motor bueno para lo principal: asiento en una salida con candado, viaje privado, caja a Latinoamérica y mudanza con fotos y precio cerrado, todo con la tarjeta retenida y cobrada al confirmar.
- Cuatro problemas de fondo. **Uno:** si la van no llega, el cliente ya pagó y no hay botón que lo ayude. **Dos:** el negocio no puede cancelar un viaje privado, una caja ni una mudanza que ya cobró. **Tres:** los permisos son los de Pensilvania: un taxi de Nueva Jersey no puede
  recibir una reserva. **Cuatro:** la mensajería, la grúa, la renta y la carga pesada usan pantallas prestadas que no les sirven.
- Se termina en once mandatos en serie, más la subida privada. Lo que hace especial a To'Latino aquí: la van a Nueva York, la caja a la familia y el viaje al aeropuerto, con precio cerrado y en español.

## 1. Lo que está mal hoy (va primero)

### Dinero
| # | Qué pasa | Dónde |
|---|---|---|
| D1 [V] | Se daña el carro: el negocio no puede cancelar un viaje privado, una caja ni una mudanza ya cobrados (una salida por asiento, sí). Si cancela el cliente a menos de 24 horas, o pasada la hora, **paga la mitad** de lo cobrado en la app aunque el que falló fue el negocio | `lib/viajes.ts:305,361-363,495`; `app/panel/ViajesPanel.tsx:128-145` |
| D2 [v] | Un viaje que nadie marcó «Llegó» queda confirmado y cobrado para siempre, sin alerta ni reseña | `lib/viajes.ts:561-577` |
| D3 [V] | Un precio de mudanza se puede aceptar, y cobrar entero, **después** del día de la mudanza | `lib/envios.ts:82,100-104` |
| D4 [V] | Aceptar ese precio a menos de 24 horas deja al cliente pagando la mitad desde el primer segundo si se arrepiente | `lib/viajes.ts:361-363` |
| D5 [V] | «Precio cerrado con peajes y lo que incluye» se dice de todos, aunque el negocio no haya escrito qué incluye; «se retiene en tu tarjeta», también de quien no puede cobrar | `n/[id]/Viaje.tsx:103,147,155` |

### Callejones sin salida
| # | Qué pasa | Dónde |
|---|---|---|
| S1 [V] | **No llegó el chofer:** solo quedan Llamar y Cancelar, y cancelar cuesta la mitad. Por su dirección, la ayuda abre El Compa, que ofrece cancelar y no tiene «no llegó» | `ViajeEstado.tsx:170`; `lib/ayuda-cita.ts:183`; `lib/ayuda-etapa.ts:13-19` |
| S2 [V] | Una salida que lleva más de 2 horas sin salir ya no se puede cancelar: los pasajeros quedan cobrados | `lib/viajes.ts:502` |
| S3 [V] | La caja en camino, que dura semanas, le quita al cliente llamar, cancelar y pedir ayuda. No existe «perdida», «dañada» ni «retenida en aduana» | `ViajeEstado.tsx:167`; `lib/puede-cancelar.ts:29`; `lib/envios.ts:172` |
| S4 [V] | Lo confirmado para dentro de más de 2 días no sale en el panel | `lib/viajes.ts:659` |
| S5 [V] | Dos personas pueden reservar el mismo carro a la misma hora, y las dos se confirman | `lib/viajes.ts:178-181` |
| S6 [v] | Las salidas se venden todos los días, también cuando el negocio cierra o es feriado | `lib/transporte.ts:35-39` |
| S7 [V] | Un viaje privado solo entre 5 AM y 10 PM, aunque la ficha diga «24/7»: el vuelo de las 4 no se puede pedir | `lib/viajes.ts:40,179` |
| S8 [v] | «No sale hoy» manda a cancelar desde la salida, y la salida no aparece si nadie está confirmado | `lib/transporte.ts:96`; `lib/viajes.ts:661` |
| S9 [V] | El transportista publica y nace sin nada que reservar, sin salidas. Lee «ya sale en» su ciudad y ningún aviso le dice qué le falta | `publica/acciones.ts:165,198-200` |
| S10 | La grúa de Transporte no recibe auxilios: solo se buscan grúas de Auto. Puede «pedir precio», con 24 horas para contestar | `lib/solicitudes.ts:1167`; `lib/servicios.ts:162` |
| S11 [V] | En cuanto el chofer de un viaje privado o de una mudanza marca «Salió», el cliente que lo espera pierde Llamar, Cancelar y Ayuda | `ViajeEstado.tsx:115,167,170`; `lib/puede-cancelar.ts:29` |

| S12 [V] | La caja y la mudanza ofrecen recogida de 5 AM a 10 PM, también si el negocio cierra a las 7 | `lib/viajes.ts:40,179` |
| S13 [V] | El tope de 3 reservas esperando se lee al final, después de llenar los tres pasos | `ViajeBooking.tsx` |

### Promesas que nadie cumple
«No recogen tu caja: te devolvemos» y «si el negocio no sale, te devolvemos todo» (nada lo hace fuera de las salidas por asiento: `ViajeBooking.tsx:217`; `n/[id]/page.tsx:202`) · el interruptor «Recordatorio», que nadie lee (`ViajeBooking.tsx:223`) · «asiento de niño», que el alta guarda
con la etiqueta «silla» y no enciende: el negocio nuevo no lo ofrece hasta activarlo en su herramienta (`lib/onb/datos.ts:296,303`; `lib/viajes.ts:76`) · «24/7» · «Llega en ~8 min», que Buscar dice de un taxi de ejemplo que no se puede pedir al momento [V].

**Pantallas prestadas:** quien manda un sobre al otro lado de la ciudad llena «provincia, ej.: Santiago» y lee que no puede mandar comida fresca, también en el reparto de comida (`ViajeBooking.tsx:157-161`).
**Un solo estado:** permiso de Pensilvania para taxi, aeropuerto, médico y empleados; la van y la mudanza se salvan solo con el federal (`lib/transporte-comun.ts:56`; migración 0074:56-69); rutas de ejemplo desde Hazleton en cualquier ciudad (`datos.ts:299`); «cruza estados» sale del permiso federal o de nombres de Nueva York y Nueva Jersey escritos en el código
(`lib/transporte.ts:111,118`). Y la ayuda aún dice que la caja y la mudanza «se piden llamando» (`docs/ayuda/reservar-un-viaje.md:10`).

## 2. Los siete caminos

| Camino | Para quién | De dónde sale |
|---|---|---|
| **Salida** | Van de larga distancia, shuttle, entre estados | el asiento de hoy, con días, paradas y pases |
| **Viaje privado** | Local, aeropuerto, chofer, limosina y party bus | el privado de hoy, con duración, carro y chofer |
| **Caja** | Envíos a Latinoamérica | la caja de hoy, con contenido, valor y aduana |
| **Mudanza y carga** | Mudanza, flete, camión con chofer, hotshot, tráiler, maquinaria, vehículos, botes | la mudanza de H-2 y el traslado con dos lugares de Auto |
| **Reparto local** | Mensajería, mismo día, comida, compras, moto, bicicleta | el despacho de repartidores que ya existe (`lib/mandao-*.ts`) |
| **Auxilio** | Grúa | la urgencia de Auto, abierta a Transporte (S-8) |
| **Renta** | Autos, camionetas, remolques | la renta de hoy, con calendario |

El traslado escolar y el médico son viajes privados **que se repiten**, con reglas propias de cuidado. El camino es dato de la subcategoría, no del negocio: una misma empresa puede tener una van a Nueva York y un viaje al aeropuerto.

## 3. Pantalla por pantalla

### Cliente
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Buscar y categoría | filtros, disponible hoy | nueve familias sin verse | de dónde a dónde y qué día; «aeropuerto», «caja a Santo Domingo» |
| Ficha | servicios, próxima salida y cupos | licencia de un solo estado | permiso con su estado y fecha; qué incluye; fotos del vehículo |
| Reservar salida | asiento, maletas | solo 7 días y hora en punto | días reales, parada, ida y vuelta, pases |
| Reservar privado | hora, personas, lugares | 5 AM a 10 PM | número de vuelo, espera, paradas, extras, regreso |
| Mandar una caja | cantidad, destinatario cifrado | sin contenido | qué va, cuánto vale, foto, quién recibe, comprobante |
| Mudanza | fotos y precio cerrado | sin inventario | pisos, ascensor, lista, cambio de precio con tu OK |
| Reparto, grúa, renta | | prestados | los suyos |
| Tu viaje | estados, rastreo, otra salida | sin ayuda hasta que termina | «no ha llegado», llamar en cualquier momento, reclamo |
| Mi cuenta | viajes | | repetir el viaje, direcciones, personas que reciben cajas |

### Negocio
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Alta | tipo, asientos, cómo operas | nace sin nada | por camino, con los permisos de su estado y «te falta esto» |
| Tu herramienta | maletas, rampa, día de la caja | ocho tipos internos, uno por negocio | varios caminos a la vez |
| Salidas | «no sale», vendidos en oficina | todos los días | días, feriados, paradas, cupo mínimo |
| Vehículos y choferes | asignar chofer a una salida | | lista de vehículos; un carro no se vende dos veces; permiso de cada chofer |
| Confirmados | Hoy y mañana | | calendario; cancelar con motivo; cambiar hora o precio con OK |
| Cajas | recogida, en camino, entregada | | lote por embarque, aduana, perdida, dañada, avisar a todos de un golpe |
| Renta | entregar, devolver, daño | 1, 2, 3 o 7 días | fotos al entregar, combustible, seguro, calendario |

### Super Admin
Existe: transacciones, devolver, cambiar el tipo, cola de licencias, comisión (`lib/admin-tx.ts:86`; `app/admin/acciones-tx.ts:45-47`; `app/admin/acciones-negocios.ts:479-488`). Falta: salidas de hoy con riesgo (sin chofer, sin salir, permiso por vencer); viajes con la fecha pasada; cajas detenidas más de lo prometido; cancelar o
cerrar por el equipo con motivo; reglas por estado; negocios que cancelan mucho.

**Dónde queda cada falta:** sección 7. **Después de abrir:** taxi «ahora» con mapa, ver el carro moverse, elegir el asiento en un plano, y varias empresas en un mismo boleto.

## 4. Contra las grandes

| De quién | Qué se toma | Dónde va |
|---|---|---|
| **FlixBus** | Según su ayuda, si se cancela o se demora, el cliente elige: otra salida en su mismo boleto o su dinero ([demoras](https://support.flixbus.com/global/en/delays-and-cancellations)); cambiar el boleto desde el teléfono, como en [Wanderu](https://wanderu.com/blog/cancel-change-bus-ticket/) | TR-1, TR-3 |
| **Uber Reserve** | Según páginas de otro país: la espera en el aeropuerto cuenta desde que aterriza el vuelo; cancelar es gratis si el chofer no llega ([aeropuerto](https://www.uber.com/au/en/blog/uber-reserve-airport-pickup-drivers/), [términos](https://www.uber.com/global/en/legal/uber-reserve-terms-of-use/)) | TR-1, TR-4 |
| **uShip** | Cancelar pide motivo, y la otra parte lo acepta o lo discute; el depósito vuelve ([cliente](https://help.uship.com/hc/en-us/articles/206464327-Cancelling-a-Shipment), [transportista](https://help.uship.com/hc/en-us/articles/205835908-Cancelling-a-shipment)) | TR-6 |
| **UPS** | Un reclamo con número, fotos y prueba del valor; guardar la caja y el empaque ([reclamos](https://www.ups.com/us/es/support/file-a-claim)) | TR-5 |
| **Turo** | Fotos al entregar y al devolver, plazo corto para reclamar un daño ([daños](https://help.turo.com/en_us/managing-a-damage-claim-through-turo-or-us-guests-HJhZBElNc.md)) | TR-9 |

Son páginas leídas por el buscador, no abiertas enteras; son referencia, no fundamento. **Cada mandato empieza abriendo dos líderes de su camino y, sin eso, no se construye.** Faltan enteras las de grúa, reparto local, escolar y médico, y la segunda de mudanza y de renta. **No se encontró la política completa de ninguna empresa de cajas a Latinoamérica.** Lo que seguirá faltando: taxi
al momento, carro en el mapa y garantía de la plataforma. Lo que juntaremos en una sola app: la van, la caja, el aeropuerto, la mudanza y la grúa en español, con precio cerrado.

## 5. Los casos que salen mal, y qué pasará

Los minutos y los días de esta tabla son datos de Configuración, no números fijos.

| Caso | Regla |
|---|---|
| El chofer no llega | a los 15 minutos, «no ha llegado» avisa y enseña cómo llamar. A los 30 en un viaje privado (15 si va al aeropuerto) y a los 60 en una salida, cancelas y **vuelve todo**. Si el negocio marcó «Salió» o «Abordó», no vuelve solo: decide el equipo. Si marcó «va tarde», cuenta desde la hora nueva |
| La van llega tarde y pierdes un vuelo | vuelve el viaje si pasó del plazo; la app no paga el vuelo y lo dice antes de reservar |
| La van se daña en camino | el negocio lo marca; cada pasajero elige otra salida o su dinero. Vuelve todo si no llegaste; el negocio puede proponer cobrar la parte recorrida, y si no la aceptas decide el equipo |
| Nieve, carretera cerrada | cancela cualquiera de los dos sin costo cuando hay alerta oficial en la ruta; otra salida o el dinero |
| Cancela el negocio | siempre puede, con motivo; vuelve todo; cuenta en su historial |
| Cancela el cliente | gratis hasta 24 horas antes; después, la mitad, como hoy. Nunca se cobra si el negocio ya falló, ni en la primera hora después de confirmarse algo pedido con menos de 24 horas, mientras el chofer no haya salido |
| Cancelas 2 de 4 asientos, o solo el regreso | la misma política, solo sobre esa parte |
| Cambias de salida | la diferencia se cobra o se devuelve en el momento; el asiento viejo se suelta cuando el nuevo quedó tomado |
| Viaja otra persona | se cambia el nombre gratis hasta que sale |
| Nadie marca «Llegó» | un recordatorio al negocio; a las 24 horas se pregunta «¿llegaste bien?». Si dices que no, va al equipo. Si el negocio está suspendido o sin servicio, vuelve entero a las 48 (EB). Si no, se cierra a las 48, con la ayuda abierta 7 días. **La caja no se cierra sola:** sigue su fecha prometida |
| El pasajero no aparece | espera dicha antes: 10 minutos en una salida, 15 en un privado, 60 en el aeropuerto; después se cobra entero, como hoy |
| Vuelo atrasado | tú o el chofer mueven la hora con un toque, sin costo si el chofer puede; si no puede, vuelve todo |
| Salida con pocos pasajeros | el negocio pone el mínimo y hasta cuándo decide; se dice antes de reservar. Si no sale, otra salida o el dinero |
| Pagas al chofer, no en la app | la app no cobra ni devuelve; cancelar no cuesta, y se dice antes |
| Espera, peaje u hora extra | con su precio y su tope antes de reservar, y tu OK en ese momento; sin OK no se cobra |
| Se pierde o se daña el equipaje, olvidas algo | «Olvidé algo» avisa al negocio; lo dañado se reclama con foto, y lo resuelve el negocio con lo que escribió |
| Menor que viaja solo en una salida | no, al abrir |
| Silla de ruedas o animal de servicio | se dice al reservar y no cuesta más; qué está obligado a aceptar cada uno lo dice el abogado |
| La salida la opera otra empresa | se dice su nombre antes de pagar, y el permiso que cuenta es el de quien maneja |
| Party bus | alcohol y menores según la regla de su estado; limpieza o daño, solo con tope escrito antes y tu OK o la decisión del equipo |
| Caja retenida en aduana | estado propio, con qué falta y quién lo resuelve. No es «perdida» y no se devuelve sola |
| Caja perdida o dañada | el negocio dice antes hasta cuándo tarda. A los 15 días de pasado se reclama. El envío vuelve por la app; el valor declarado, hasta el tope que el negocio **escribió**, lo paga el negocio como diga el abogado, y mientras la app registra el reclamo y la respuesta. Sin tope escrito, lo sabes antes de pagar |
| Algo prohibido en la caja | el negocio la rechaza al recoger y vuelve lo pagado; la lista de prohibidos es por país |
| El que recibe no está | dos intentos y aviso a los dos lados |
| Borras tu cuenta con una caja en camino | sigue hasta que llega, con tope de 90 días (DE-7) |
| Mudanza: había más cosas | precio nuevo antes de cargar, con tu OK. Si no aceptas, se hace lo acordado o se cancela sin costo. **La app no acepta un cobro mayor sin tu OK.** Si retienen tus cosas, hay botón directo al equipo, que te dice a qué autoridad acudir |
| Precio de mudanza después de la fecha | no se puede mandar ni aceptar |
| Carga o vehículo dañado, o medida distinta a la dicha | fotos al cargar y al entregar; precio nuevo solo con tu OK; el seguro de carga es del transportista y sale en la ficha |
| Doble venta de un carro | la segunda no se confirma |
| Nadie toma la grúa | sin cobro; se enseñan teléfonos con 24 horas y el 911 si estás en peligro |
| Reparto: no se entregó, llegó mal o falta algo | se reclama con foto, como en Comida. En una compra, pagas la compra en la app antes de que salgan: el repartidor nunca adelanta |
| Renta: no hay vehículo al llegar | vuelve todo, también el depósito |
| Renta: devuelves tarde, daño, multa o peaje que llega después | precio y tope escritos antes; fotos al entregar y al devolver; fuera del depósito, solo con tu OK |
| Renta: sin licencia vigente, o un accidente | sin licencia no se entrega, y rige la política; en un choque, 911 primero y el seguro que se aceptó |
| Choque o herido | 911 primero; el equipo recibe el caso como urgente; el seguro es del negocio y la app no reparte culpas |
| El niño o el paciente no aparece | aviso inmediato a su contacto; no se deja solo ni se entrega a quien no está en la lista |
| Negocio con paradas en dos ciudades | la salida se encuentra desde las dos y se cobra una vez |
| Disputa con el banco | EA-3; la evidencia es abordó, llegó, rastreo y comprobante de entrega |
| Negocio suspendido | decisión DE; las cajas en camino siguen con el equipo mirándolas hasta que lleguen |

## 6. Las reglas que se fijan antes de construir

**Dinero.** Se retiene al reservar y se cobra al confirmar, como hoy. En una salida con mínimo no se cobra hasta que el negocio decide; si eso cae fuera de lo que dura la retención, se cobra y, si no sale, vuelve entero. Mudanza: depósito y resto al terminar, como DR-3, con el tope de su estado si lo tiene o el de
Configuración, el menor. **Lo devuelto sale del negocio;** sin saldo, de sus próximos pagos. El costo del banco lo paga quien causó la devolución. Lo reservado a más de 7 días se le paga al negocio después de servir, si Stripe y el abogado lo permiten (decisión 3).
**Pases:** pagados por adelantado, con regla por estado; sin regla, apagados (DL-1). Escolar y médico que se repiten: se cobra cada viaje hecho o la semana vencida (DR-1), nunca el mes adelantado. **Propina:** opcional al terminar, entera para el negocio, como DR-8. Comisión: el 8 % de hoy en lo pagado en la app.

**Mudanza entre estados.** La regla federal separa el estimado cerrado, que no se puede pasar, del que no lo es, donde al entregar no se puede exigir más del 110 % y el resto se factura a 30 días ([FMCSA](https://www.fmcsa.dot.gov/consumer-protection/protect-your-move/what-binding-move-estimate),
[derechos](https://www.law.cornell.edu/cfr/text/49/part-375/appendix-A)). **En la app el precio es siempre cerrado;** el abogado confirma que uno hecho con fotos vale como estimado escrito. Se enseña el número federal del mudador y su folleto de derechos.

**Permisos: por servicio y por estado, siempre dato (DG). Borrador para el abogado; nada se enciende sin su tabla (DH).** En general, lo que cruza estados pide el federal, con excepciones, y lo que no, el de su estado o ciudad. Uno estatal no se toma como permiso para vender a otro estado, ni uno de
pasajeros como uno de carga. Caja: el federal de carga marítima si va por barco; por avión, por confirmar. Escolar y médico: el de su estado; camilla, según el estado. Reparto en bicicleta: ninguno conocido, se confirma por ciudad. En un estado sin regla, el servicio con permiso no se vende: ficha y teléfono.

**Personas y datos.**
- Direcciones y destinatario: cifrados, para el negocio confirmado y el chofer de ese viaje. Se borran al plazo de Configuración (hoy 30 días) desde que termina, si no queda reclamo ni disputa abierta; el comprobante de entrega se queda como evidencia, sin la dirección.
- Tu libreta de «personas que reciben cajas» es tuya, cifrada, y la borras cuando quieras. A quien recibe solo se le avisa si tú lo pides, una vez por estado y sin datos tuyos.
- **La app no pide ni guarda documento de identidad ni estatus de ningún pasajero, ni ofrece exportar la lista.** Dice qué documento pide la empresa para una ruta, si lo escribió. Si la aduana de un país pide la cédula de quien recibe, la pide el negocio por su cuenta. Lo que una autoridad pida a To'Latino lo contesta
  el equipo con el abogado; qué debe hacer el negocio con lo suyo, lo dice el abogado.
- **Niño o paciente:** nombre, contacto y quién recibe; los escribe su responsable, los ve solo el chofer asignado el día del viaje y se borran al mismo plazo. Nada de diagnósticos. El destino de un traslado médico se trata como dato de salud: cifrado y fuera de los avisos (`doctores-completa.md`). La revisión del
  chofer la acredita el negocio con su permiso; To'Latino no corre antecedentes.
- **Chofer:** nombre, foto, vehículo y placa, con su consentimiento, solo para clientes confirmados y desde el día del viaje; se borra al darlo de baja. De su permiso y de la licencia de quien renta se guarda vigencia y estado, no la foto ni el número.

**Seguridad.** Saber quién maneja antes de subir; «No me siento seguro» (H-3), con el 911; compartir el viaje con un enlace con clave que vence al terminar, sin teléfono ni dirección exacta. Llamar enseña el teléfono del negocio; el número oculto depende de la decisión 9.

**Gratis y Pro.** Hoy reservar en la app pide Pro. Se propone (decisión 6): **gratis**, reservas con el tope del mes que ya usan las demás (dato), cancelar, avisar, rastrear y todo lo que protege al cliente, y recibir auxilios de grúa; **Pro**, sin tope, varios vehículos, calendario, pases y lotes de cajas. El tope nunca
corta un viaje ya vendido.

## 7. Los mandatos, en orden (en serie, CF)

**Antes: TR-0**, los puntos de datos y permisos del documento privado, en su propia subida. 3 a 4 horas, 8 %. Bloquea encender.

| | Mandato | Qué deja hecho | Se puede encender | Horas | % tokens |
|---|---|---|---|---|---|
| **TR-1** | Dinero y salidas | D1 a D4, S1, S2, S4, S8, S11, S13 y lo de S3 que es llamar y pedir ayuda con la caja en camino: el negocio cancela, «no ha llegado», todo viaje se cierra, calendario de confirmados, cambiar hora o precio con OK; el equipo cancela o cierra con motivo y ve los viajes con la fecha pasada. Ya lee el camino del servicio, no el del negocio |  | 10 a 12 | 25 |
| **TR-2** | Alta y catálogo | D5, S9; las 9 familias cargadas **y apagadas**, con sus formas de cobro; varios caminos por negocio; su tabla de permisos; rutas y textos de cada ciudad; buscar por origen, destino y día; fotos del vehículo; asiento de niño; Gratis y Pro; cada promesa se cumple o se quita |  | 10 a 12 | 25 |
| **TR-3** | Rutas con salidas | S6, S12; días, feriados, paradas, cupo mínimo, regreso, cambiar y cancelar parte, recordatorio, pases (S-4); repetir un viaje y direcciones en Mi cuenta; salidas de hoy con riesgo | Rutas con salidas | 8 a 9 | 19 |
| **TR-4** | Viaje privado | S5, S7; vehículos y duración, vuelo, espera, paradas, extras, propina, viaje de noche; quién maneja, compartir el viaje, «No me siento seguro»; limosina para Fiestas | Privados y chofer | 8 a 10 | 20 |
| **TR-5** | La caja | el resto de S3: aduana, perdida, dañada; contenido, valor, foto, prohibidos por país, lotes, comprobante, reclamo, libreta y aviso al que recibe; cajas detenidas en el Super Admin | Envíos a Latinoamérica | 9 a 10 | 21 |
| **TR-6** | Mudanza y carga | D3 y D4 en su pantalla; inventario y dos lugares de H-2 y Auto; precio cerrado que cambia con OK; depósito y resto; hasta 3, sin costo para el negocio (DL-2); fotos y seguro de carga | Mudanza y flete; carga pesada | 6 a 8 | 16 |
| **TR-7** | Grúa | S10: el auxilio de Auto con grúas de las dos categorías, el primero que acepta (S-8) | Grúa | 4 a 5 | 10 |
| **TR-8** | Reparto local | mensajería, comida, compras, moto y bicicleta sobre el despacho que ya existe, con el negocio como dueño de sus repartidores; tarifa mínima; quién paga el viaje si algo falla | Mensajería y reparto | 7 a 8 | 17 |
| **TR-9** | Renta de vehículos | calendario, fotos, combustible, seguro, daños, multas; **usa** el interruptor de DI | En el sandbox sigue encendida; en producción, **apagada hasta el abogado** | 7 a 9 | 18 |
| **TR-10** | Escolar y médico | viajes que se repiten, quién entrega y quién recibe, contacto, avisos; lo usa Doctores (DO-5) | Escolar y médicos, con permiso verificado | 5 a 6 | 12 |
| **TR-11** | Cierre | comparación final, negocios que cancelan mucho, repaso de inglés, teléfono y computadora, las nueve familias de punta a punta |  | 6 a 7 | 15 |

**Total: 80 a 96 horas y cerca del 198 % de los tokens de una semana; con TR-0, 83 a 100 horas y el 206 %.** Es una estimación hecha con lo que costaron S-1, S-2 y los mandatos de Hogar. TR-0 a TR-5 (118 %) dejan listo lo que más usa la comunidad: la van, el aeropuerto y la caja. Cada mandato trae su parte del
panel y del Super Admin, su ayuda ES/EN, sus capturas de teléfono y computadora, y una sola subida. Dinero, permisos y datos los escribe Opus y los revisa otro modelo, de dos miradas; Sonnet, las pantallas.
**De qué depende:** el turno, de DQ, y antes de cerrar Doctores y Fiestas, que usan TR-10 y TR-4. TR-2, de CA-7a y de «Reglas por estado», que es quien barre los textos de Pensilvania; aquí solo se carga la tabla de Transporte. TR-4, de H-3. TR-6, de H-2. TR-7, de S-8. TR-8, de lo que falta decidir del despacho
(LAUNCH 2056 a 2237). TR-9, de «Reglas por estado».

**Lista de comprobaciones de lo sensible (cada una es una prueba):** el último asiento y el último carro los gana uno, también contra «vendidos en oficina» y al cambiar de salida · «no llegó» del cliente contra «Salió» o «Abordó» en el mismo segundo: gana uno, y con «Abordó» no vuelve solo · «llegó», cancelar, el
cierre de las 48 horas y un reclamo a la vez: gana uno y se devuelve una vez, también si devuelve el equipo · si falló el negocio, al cliente no se le cobra nada, lo cancele quien lo cancele · sin saldo del negocio, el cliente cobra una vez y la deuda se anota una vez · decidir el mínimo mientras entra una reserva ·
ningún precio se acepta pasada su fecha, y se acepta la versión que se nombró · el resto de la mudanza con una tarjeta que falla · un pase no se usa dos veces desde dos teléfonos · cerrar un viaje de noche o al cambiar la hora de verano da la hora correcta en las dos ciudades · un servicio sin el permiso de **ese**
servicio y de su estado no se vende (detalle en TR-0) · el valor y los extras los calcula el servidor · grúa: un solo ganador, sin cobro si nadie acepta · un niño no se marca entregado a quien no está en su lista · el enlace compartido vence y no enseña teléfono ni dirección. Y no se pierde lo que ya es así: el chofer ve
solo su salida y no el teléfono; el depósito de la renta no se toma sin OK o decisión del equipo.

### Ayuda y El Compa (ES/EN, en el mandato que la estrena)
Nuevas: «No ha llegado mi chofer», «Mi caja no llega» (aduana, perdida, dañada), «Cambiar mi salida», «Tu mudanza y tus derechos», «Pedir una grúa», «Rentar un vehículo», «Traslado escolar y médico», «Mandar algo en la ciudad»; para el negocio «Abrir tu negocio de transporte», «Tus permisos», «Tus
salidas» y «Tus embarques». Se corrige `reservar-un-viaje.md`. El Compa busca salidas y precios por ciudad y día, y dice en qué va tu viaje; no aconseja sobre documentos para viajar, y ante un choque da el 911.

## 8. Pendiente de antes, y dónde entra
LAUNCH: licencias con abogado (1147 y 1148, A-42) → TR-0 y TR-2 · reglas por estado (2438) → TR-2, con «Reglas por estado» · textos fijos con fecha de la semilla (2461) → TR-2 · tarifa mínima del repartidor (2003) → TR-8 · la devolución que falta al cancelar (1445) → TR-1. DESPUES-DE-ABRIR: viaje sin servicio que da error (53) → TR-1; El Compa cancela
viajes (33) → TR-11. S-4, S-7 y S-8 del carril Servicios quedan absorbidos aquí en su parte de Transporte.

**Las ocho dudas del catálogo siguen pendientes del fundador; mientras, rige lo más conservador:** la grúa se ve en las dos categorías con **un** solo despacho · «urgente» sin prometer minutos · conductor designado, apagado · rutas de temporada para trabajadores, apagadas · las rutas a Nueva York y Nueva Jersey, solo
en «viajes entre estados», y se encuentran desde las dos · Puerto Rico no es envío al extranjero para el permiso marítimo (aduana e impuestos, con el abogado); el permiso de cada país lo confirma el abogado · camión con chofer por horas, se cotiza · contenedor y carga rodada, se cotiza.

## 9. Decisiones del fundador
Ya decidido, no se pregunta: pedir a hasta 3 sin costo (DL-2) · disputas (EA-3) · la renta espera al abogado (DI).

| # | Pregunta | Recomendación |
|---|---|---|
| 1 | Si el chofer no llega, ¿cuándo vuelve el dinero? | A los 30 minutos en un viaje privado (15 al aeropuerto) y a los 60 en una salida: todo, no la mitad. Si el negocio marcó que salió, decide el equipo |
| 2 | Si cancela el cliente a menos de 24 horas, ¿sigue la mitad? ¿Y si no aparece, entero? | Sí a las dos, como hoy; con una hora de gracia, y nunca si falló el negocio |
| 3 | ¿Cuándo recibe el negocio lo vendido con más de 7 días? | Después de servir, si Stripe y el abogado lo permiten: así hay con qué devolver |
| 4 | Si nadie marca «Llegó», ¿el viaje se cierra solo a las 48 horas y el negocio se queda el dinero? | Sí, preguntando antes al cliente; si dice que no llegó, decide el equipo |
| 5 | ¿Quién paga una caja perdida? | El negocio: el envío y el valor declarado, hasta el tope que escribió. To'Latino no pone dinero (igual que DR) |
| 6 | ¿Reservar en la app sigue siendo solo para Pro? | No: gratis con el tope del mes, como en las demás, y la grúa también |
| 7 | ¿Una mudanza se cobra entera al aceptar, como hoy? | **No:** depósito y resto al terminar, como en Hogar (DR-3) |
| 8 | ¿Grúa y mensajería usan lo que ya existe? | Sí: un solo despacho de grúas con Auto. En mensajería, el negocio pone su precio (8 %) y sale aparte de Mandao |
| 9 | ¿Pagamos dos servicios de fuera: llamadas con número oculto y estado de los vuelos? | Al abrir, **ninguno**: se llama al negocio y la hora del vuelo se mueve a mano. El número oculto ya está aprobado solo para el Repartidor |
| 10 | ¿Taxi al momento, como Uber? | **No al abrir:** viajes con hora, desde 1 hora antes, como hoy |

## 10. Cuándo está terminada
Los siete puntos del cierre por categoría (`categorias-por-subcategoria.md`), los siete caminos y las nueve familias probados de punta a punta, **una van que no sale, una caja que se pierde y un vuelo atrasado resueltos en pantalla**, ninguna promesa sin quien la cumpla, y tu OK.

## 11. Para anotar (este carril no edita esos archivos)
- **PROGRESS:** plan de Transporte escrito, en espera del OK. **DECISIONES:** las diez de la sección 9 y las ocho dudas del catálogo, cuando el fundador conteste.
- **LAUNCH, bloquea encender Transporte:** TR-0; el abogado: permiso de cada camino y estado, caja por barco y por avión, renta, qué contestar si una autoridad pide una lista de pasajeros, y el folleto federal de mudanzas; **si To'Latino,
  por cobrar y llevar comisión en mudanzas, carga y cajas, necesita registro propio de intermediario**; si enseñar un «valor declarado» es vender seguro; datos de menores y de salud, y qué se le exige al chofer; silla de ruedas y animal de servicio. Stripe: cuánto se puede tener quieto un pago. El contador: impuesto de renta y de viajes.
