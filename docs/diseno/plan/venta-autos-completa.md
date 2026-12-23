# Venta de Autos, completa — plan del 23 dic (decisión DQ)

**Aprobado por el fundador el 23 dic (decisión GU).** Sale de **leer** el código (commit `204bd03`) y de un recorrido en pantalla el 23 dic, en local y con datos de ejemplo.
**[C]** = línea leída dos veces (por un ayudante y por quien escribe este plan). **[L]** = leída solo por el ayudante. **[visto]** = además, pasó en pantalla tal como se dice. Rutas desde `apps/web/`; `Dealer.tsx` está en `app/(app)/n/[id]/`.
Las letras sueltas (CZ, DE, DG, DH, DI, EA) son decisiones de `docs/DECISIONES.md`. VIN es el número de serie del carro; ITIN, el número de impuestos de quien no tiene seguro social; GAP, el seguro que cubre lo que falta de la deuda si el carro se pierde.

## En corto

- Venta de Autos tiene 39 subcategorías en 8 familias y 309 servicios sugeridos, aprobados y **sin cargar**. Publicar un carro con su VIN, ver el **total en la puerta** desglosado, pedir prueba de manejo (también en casa), reseña y ayuda están hechos en el código.
- La cuenta del total tiene una sola fórmula y la base la comprueba. Falla lo que entra en ella: placas y título son siempre $150 y nadie puede cambiarlos.
- Lo que el dueño elige al darse de alta no crea ningún carro, y «oferta por tu carro» promete una llamada que el negocio no puede hacer.
- Faltan para abrir: **licencia de concesionario** (dealer) que bloquee de verdad, **interruptor de financiamiento** por estado y ciudad (DI) y freno a los anuncios engañosos.
- Visitas, buscar, guardar y avisos se heredan de `bienes-raices-completa.md` (Br-3 y Br-4). La app no presta, no aprueba crédito y no vende el carro. Se termina en diez mandatos, en serie.

## 1. Lo que está mal hoy (va primero)

### Dinero y cuentas
| # | Qué pasa | Dónde |
|---|---|---|
| D1 | **Placas y título: $150 en todos los carros**, botes y remolques. El dealer no tiene dónde cambiarlo, y la página lo da como dato suyo: «Antes de firmar; nada se agrega después» [C] **[visto]** | `lib/autos.ts:109,298-303`; `Dealer.tsx:126` |
| D2 | El impuesto es el de la ciudad del dealer. Quien registra en otro estado paga otro número y nadie se lo dice [C] | `lib/autos.ts:39-41,238` |
| D3 | El carro a cambio «se descuenta del precio», pero no mueve ni el total ni el impuesto [C] | `lib/autos-publico.ts:106` |
| D4 | El alta trae **$399 ya puestos** como cargo del dealer y deja subir a $1,000; después se recorta callado a $477 [C] **[visto]** | `lib/onb/datos.ts:394`; `lib/autos.ts:109` |
| D5 | **Tocar la garantía en la herramienta reescribe la de los carros** «como está» o «del dealer», con millas inventadas. Puede contradecir el papel de la ventana [C] **[visto]** | `lib/autos.ts:325-331` |
| D6 | El ejemplo de pago nace con 14.90 % que el dealer no escribió, y sale publicado [C] | `app/panel/Autos.tsx:209` |
| D7 | Un solo enganche, tasa y plazo para todos los carros [C] **[visto]** | `lib/autos.ts:238-240` |
| D8 | «Compre aquí, pague aquí» nace con un plan puesto; un carro que cuesta más no enseña plan y la página sigue diciendo que cada carro lo dice [L] | `lib/autos.ts:53-55,110`; `lib/autos-publico.ts:112` |
| D9 | El tope de tasa es fijo para todo el país: 30 %, o 200 % en ese plan [C]. Choca con DG | `lib/autos.ts:60,346` |
| D10 | Dos «desde $X» distintos en la misma página: uno sin impuestos ni cargos y otro con el total [L] | `Dealer.tsx:62-64`; `lib/autos-publico.ts:141-142` |
| D11 | «38 carros en el lote» es un número escrito a mano, hasta 5,000 [C] **[visto]** | `lib/autos.ts:337-340` |
| D12 | Un servicio en $0 sale «Gratis · sin compromiso» aunque solo falte cotizar [L]. Choca con CZ | `Dealer.tsx:40` |

### Callejones sin salida
| # | Qué pasa | Dónde |
|---|---|---|
| S1 | **El alta pide carros con precio y no crea ninguno** [C] **[visto]** | `lib/onb/datos.ts:388-398`; `app/(app)/publica/acciones.ts:199-200` |
| S2 | **Oferta por tu carro y precalificación:** se promete llamar al teléfono de la cuenta; el panel no lo trae y el negocio no puede empezar un chat [C] **[visto]** | `app/(app)/n/[id]/ver/Visita.tsx:126`; `app/panel/Visitas.tsx:97`; `lib/visitas-inm.ts:617-622` |
| S3 | La oferta por tu carro solo pide día y hora: ni VIN, millas, estado, fotos, ni si debes dinero [C] **[visto]** | `lib/visitas-inm-comun.ts:14-24` |
| S4 | Los anuncios no caducan [L] | `barrerAutos`, final de `lib/autos.ts` |
| S5 | Con un negocio de plan gratis la hoja no se abre: el cliente no ve todas las fotos, la garantía ni los retiros de fábrica; el desglose le sale al pedir la prueba [C] **[visto]** | `Dealer.tsx:27`; `Visita.tsx:80-83` |
| S6 | Sin horas de prueba, el botón acaba en «Llama al lugar» [L] | `lib/autos.ts:111`; `Visita.tsx:114-119` |
| S7 | Subasta: «Ver en la subasta» no pide nada y la próxima fecha siempre dice «Pregunta» [L] **[visto]** | `lib/visitas-inm.ts:118`; `lib/autos-publico.ts:149` |
| S8 | «Apartado en persona» no dice hasta cuándo, y se sigue pidiendo prueba de ese carro [C] | `lib/autos.ts:275-290` |
| S9 | Desde la herramienta no se puede vender el último carro [C] | `lib/autos.ts:281-284` |
| S10 | Una prueba confirmada no se puede mover [C] | `lib/visitas-cambio.ts:32` |
| S11 | Del carro 41 en adelante, Buscar los enseña y la ficha no [L] | `lib/autos-publico.ts:35,60` |
| S12 | Sin impuesto cargado para su ciudad, el dealer no puede guardar **ningún** carro [C] | `lib/autos.ts:238` |

### Promesas que nadie cumple
- **[visto]** «Te llevan el carro a tu casa»; al confirmar, el aviso dice «Te recogen en tu casa» [C] (`Dealer.tsx:56`; `lib/visitas-inm.ts:360`).
- Garantía «por escrito, en motor y transmisión»: sale solo por una casilla del alta [C] (`lib/autos-publico.ts:105`).
- Consignación: «Una tarifa fija por escrito, nunca un porcentaje escondido»: el negocio nunca lo dijo [C] (`lib/autos-publico.ts:122`).
- **[visto]** «Pagar a tiempo te ayuda a subir tu puntaje» y «Nadie te cobra por la grúa»: lo añade la app cuando el negocio solo dijo que reporta los pagos o hasta dónde recoge [C] (`lib/autos-publico.ts:114,126`).
- «Sin tasa no hay ejemplo» (`docs/ayuda/inventario-del-lote.md:43-44`): el panel la pone solo (D6) [L].

**Textos de un solo estado:** el tope de $477 del cargo del dealer es de Pensilvania y rige para todo el país [C] (`packages/db/migrations/0093_autos_inventario.sql:141`); las licencias son las de allá; «Inspección del estado: No» sale también donde el estado no la tiene; a quien prueba un bote se le habla de «CARRO» y licencia de conducir [L].

**Lo que está bien y no se toca:** una sola fórmula del total; el ejemplo de pago nunca sale sin enganche, tasa y meses juntos; el carro con título de pérdida total lleva siempre su aviso; los retiros aclaran que son del modelo, no de ese carro; la dirección de la prueba en casa va cifrada, se ve solo confirmada y se borra a los 30 días.

### Lo que añadió el recorrido (23 dic)
Las páginas públicas, en teléfono y computadora, español e inglés; los pasos para pedir, el alta y el panel, casi todo en teléfono y en español. En inglés, los textos de la app salen traducidos: en español queda solo lo que escribió el negocio. Ninguna decisión aprobada cambia.
- **D5, comprobado:** un carro «como está» pasó a «garantía del dealer, 6 meses o 6,000 millas» al tocar «6 meses» en la herramienta.
- **El alta marca cuatro carros inventados** (un Civic 2018 de 68,000 millas, un Camry…) con precio, y no guarda ninguno. Al construir S1 se quitan los de fábrica. Va en **Va-3**, con S1.
- Un solo toque en «Vendido», sin confirmar, cancela las pruebas pedidas. Va en **Va-1**.
- En un carro nuevo, «Inspección del estado al día» viene prendida: es un dato que el dealer no dio. Va en **Va-1**, junto a D6.
- Un remolque y un tráiler salen con «Prueba de manejo», y una cuatrimoto que no va por la calle también: el botón va por tipo en **Va-2**.
- D1: $150 de placas también en un bote, un camper y un carrito de golf.
- De las dos frases que añade la app, en pantalla se vio la de la grúa; la de la puntuación, solo leída.

## 2. Pantalla por pantalla

### Cliente
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Buscar carro | año, millas, precio, marca o modelo | precio sin decir si es el total | carrocería, título, distancia, orden por total en la puerta, guardar, avisar si baja |
| Ficha del carro | total desglosado, VIN, retiros | no en plan gratis (S5) | color, dueños, choques, reporte de historial, **el papel de la ventana**, video |
| Cuánto pagaría | ejemplo fijo | del dealer, no tuyo | mover enganche, meses y tasa; tu estado y tu carro a cambio |
| Prueba de manejo | en el lote o en casa | | moverla |
| Oferta por mi carro | hora de llamada | nadie puede llamar | VIN, fotos, deuda, oferta por escrito con fecha |
| Apartar | | | (decisión 2) |
| Precalificación | hora de llamada | | formulario corto, sin seguro social |

### Negocio
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Alta | preguntas | no crea nada (S1) | primer carro de verdad, licencia de su estado |
| Inventario | VIN llena año y marca, 12 fotos | garantía que se pisa (D5) | placas y título por carro, duplicar, subir una lista, renovar |
| Hoy | pruebas por responder | sin teléfono | sonido y refresco; ofertas por responder |
| Financiar | enganche, ejemplo | uno para todos | plan por carro; aviso si lleva GPS o bloqueo de arranque |

### Super Admin
Existe: 360 con ocultar, tope del cargo con recálculo, analítica. Falta: tope, tasa, impuesto y licencia **por estado**; interruptor de financiamiento por estado y ciudad; VIN repetido o de otro dealer; cola de anuncios engañosos.

**No recorrido, y se prueba en su mandato:** D2, D3, D6, D8 a D10, D12, S4, S6, S8 a S12, un carro con título de pérdida total (no hay en los datos de ejemplo) y las colas del Super Admin. Tampoco los pasos para pedir ni el panel en inglés.

## 3. Contra las grandes

| De quién | Qué se toma | Dónde va |
|---|---|---|
| **CarGurus** | Dice si el precio es bueno comparándolo con carros parecidos ([cómo](https://www.cargurus.com/about/how-cargurus-works)). Aquí, después de abrir: hace falta tener muchos carros | (falta) |
| **CarMax, tu carro** | Oferta por escrito que vale siete días ([oferta](https://www.carmax.com/faq/selling-a-car/what-do-i-do-after-i-get-an-online-offer-from-carmax)) | Va-7 |
| **CarMax, apartar** | Aparta el carro hasta siete días y acepta devoluciones por diez ([política](https://www.carmax.com/faq/warranties/what_is_CarMax_return_policy)). El plazo se toma; la devolución la decide cada dealer y se dice | Va-8 |
| **Carvana** | Siete días para devolverlo, dicho en la primera pantalla ([cómo](https://Carvana.com/how-it-works)) | Va-5: «¿se puede devolver?», siempre contestado |

Son páginas leídas por el buscador, no abiertas enteras. Lo que seguirá faltando frente a ellas: precio bueno o malo calculado, crédito aprobado al momento, compra entera desde el teléfono, historial incluido gratis y entrega a domicilio propia. Lo que tendremos y ellas no juntan: el total en la puerta en cada anuncio, con un estimado aparte para **tu** estado y tu carro a cambio, el lote del barrio, en español, y si aceptan ITIN dicho por el dealer.

## 4. Los casos que salen mal, y qué pasará

| Caso | Regla |
|---|---|
| Llegas y el precio es más alto | «El precio en la puerta fue más»: el dealer contesta en 24 h, como hoy; dos casos ciertos en 60 días pausan sus anuncios |
| El carro ya se vendió, o no existía | se renueva cada 30 días o se esconde; vendido cancela las pruebas y avisa; «no estaba» cuenta como anuncio engañoso |
| El mismo VIN en dos dealers | no sale el segundo hasta revisar |
| Título de pérdida total sin decirlo | botón propio en Ayuda; el anuncio se pausa al momento |
| El dealer no llegó a tu casa | «No llegó» desde los 15 minutos; otra hora o cancelar |
| Apartaste y te arrepientes | el depósito vuelve entero en el plazo dicho |
| Apartaste y lo vendieron a otro | vuelve todo, solo, y es caso |
| Apartaste y el crédito no salió | vuelve todo |
| La oferta bajó al ver tu carro | el dealer marca por qué (golpe, millas, deuda); tú aceptas o te vas sin costo |
| Te presionan con una garantía extendida o un seguro | la ficha dice antes que no son obligatorios; botón en Ayuda |
| Disputa del depósito con el banco | EA: si el dealer pierde, lo paga él |
| El dealer se va o pierde su licencia | sus carros se esconden ese día y no recibe nada nuevo. Si se va o lo suspenden, la prueba ya confirmada se cumple (DE); si perdió la licencia se cancela y se avisa, como excepción. Los depósitos vuelven |
| El dealer dice que no hubo venta, o que sí | se pregunta a los dos; sin acuerdo en 48 h, el depósito vuelve al cliente |

## 5. Las reglas que se fijan antes de construir

### Licencia de concesionario
- **Sin licencia de concesionario verificada en su estado no se publican carros** (decisión 1). El sello de hoy es solo adorno; pasa a bloquear al publicar, renovar y recibir solicitudes, y se esconde solo al vencer.
- **Venta por dueño (32)** no es una persona que vende su carro: es un **negocio** que ayuda a particulares. Da citas y papeles, no publica carros sin licencia. Una persona que vende el suyo no publica en esta categoría al abrir.
- Rige DH. **Servicios sugeridos apagados hasta el abogado:** compre aquí pague aquí, financiamiento, con ITIN y sin crédito, arrendamiento, garantía extendida y GAP; y sueltos, la solicitud de financiamiento, el plan de enganche, comprar en subasta por ti y la verificación del VIN. Exportar y enviar pide su
  licencia federal marítima.
- Eso es la lista nueva. Lo que **ya está servido** de financiamiento (ejemplo de pago y plan del lote) sigue encendido en el sandbox y lo gobierna el interruptor de DI.
- **Por estado, siempre dato (DG).** Qué se apaga si falta: *licencia*, no se publica; *tope del cargo o impuesto*, el carro se guarda como borrador y **no sale** hasta tenerlos; *tasa máxima*, no sale ningún pago de ejemplo; *placas*, dice «se cotizan aparte» y no entran en el total; *inspección*, no se menciona; *apartar*, apagado.

### Anuncios que no engañan
1. **El total del anuncio es uno**, con el impuesto del dealer, igual en la ficha, Buscar y la solicitud. «Para tu estado y con tu carro a cambio» es un **estimado aparte**, rotulado así y calculado en el servidor; el valor de tu carro sale de una oferta escrita o de lo que tú pongas, y lo dice.
2. No entra «todos aprobados», «aprobación garantizada», «sin crédito no importa» ni «cero enganche» sin sus condiciones: en el carro, la lista subida, los servicios, la página, las respuestas y las ofertas, en los dos idiomas; tampoco en los textos de la propia app: «SIN CRÉDITO», «Enganche bajo» y el nombre de la 05 cambian. Lo dudoso va a la cola.
3. Pago, enganche, tasa o plazo sale **con los cuatro juntos** o no sale. Lo pone el dealer; la app no rellena ninguno.
4. **El papel de la ventana** (Buyers Guide) que la ley federal exige a los dealers en sus carros usados (no en motos): el dealer lo llena o sube una foto por carro, y **sin él un carro usado no se publica**. La ficha lo enseña tal como está, garantía o «como está». Si la venta es en español, también en español; Maine y Wisconsin tienen el suyo ([guía de la Comisión Federal de Comercio](https://ftc.gov/business-guidance/resources/dealers-guide-used-car-rule)). La garantía
  sale de ahí, por carro, y ninguna casilla general la cambia.
5. La regla federal contra trucos de dealers fue anulada en 2025 y retirada en febrero de 2026 ([aviso](https://www.govinfo.gov/content/pkg/FR-2026-02-12/pdf/2026-02866.pdf)). La app se porta como si siguiera: el engaño ya está prohibido sin ella, y algunos estados (California) tienen la suya. Al abogado.

### El interruptor de financiamiento (DI)
Lo construye el carril País (paquete E), por estado y ciudad; aquí se conecta. Apagado: no sale ejemplo de pago, plan, «sin crédito» ni precalificación; el carro sí. Lo que ya se pidió se contesta. **La app nunca presta, aprueba, cobra cuotas ni recibe la solicitud de crédito.**

### Dinero
| | Cuándo se cobra | Comisión | Si te arrepientes |
|---|---|---|---|
| Comprar el carro | nunca en la app | 0 | — |
| Apartar (decisión 2) | $100 a $500 cuando el dealer confirma; si no contesta en 4 h de su horario, no se cobra | 0; el costo de la tarjeta lo paga el dealer (decisión 3) | vuelve todo. Plazo de 3 días, 7 como tope |
| Precalificación y oferta | nada | 0 | gratis |
| Trámites, detallado, taller | la pieza de Citas y Auto | la de esos motores | la suya |

El que aparta es uno solo; mientras dura no se piden pruebas de ese carro. El dinero **no llega al dealer** hasta que los dos marcan «lo compré»; entonces se descuenta del precio. Al vencer el plazo sin esa marca, el carro vuelve solo al lote y el dinero a su dueño. Un depósito en la app **nunca** es «no reembolsable». Sale **apagado en cada estado** hasta que el abogado confirme su regla, con interruptor propio.

### Personas y datos
- Precalificación: nombre, teléfono, rango de enganche y qué carro. **Nunca** seguro social, ITIN, ingresos exactos, estatus, licencia ni documentos por la app; eso es en el lote, y la pantalla lo dice.
- «Aceptan ITIN» y «sin crédito» son datos del dealer; que tú los uses de filtro no se guarda contigo ni se le cuenta a nadie.
- El teléfono se comparte solo para que te llamen por **esa** solicitud. La oferta por tu carro (VIN, fotos, millas, deuda, placa tapada) la ven los concesionarios **con licencia verificada** que elijas, hasta tres, con las fotos guardadas como privadas, y se borra a los 30 días de vencer, incluido lo del carro a cambio.
- Prueba de manejo: solo «tengo licencia vigente», nunca su número ni foto.

### Gratis y Pro
Todo carro abre su hoja entera, gratis o Pro. Gratis: 5 carros y 10 solicitudes al mes, como hoy. Pro: sin tope, subir una lista, ofertas y apartar. **Pagar no sube un carro en Buscar.**

## 6. Los mandatos, en orden (en serie, CF; después de Br-3 y Br-4)

| | Mandato | Qué deja hecho | Horas | % tokens |
|---|---|---|---|---|
| **Va-1** | Cuentas | D1 a D12: placas y título por carro, estimado para **tu** estado y tu carro a cambio, garantía por carro, un solo «desde» | 7 a 8 | 16 |
| **Va-2** | Salidas | S2, S4 a S6, S8 a S12 con Br-3: llamar, renovar, mover, apartado con fecha; botes y remolques con sus palabras; duplicar un carro; todas las promesas | 5 a 6 | 12 |
| **Va-3** | Alta, catálogo y licencia | S1; los 309 con su forma, familias y botón; licencia que bloquea; lo del abogado, apagado | 7 a 8 | 16 |
| **Va-4** | Estados, financiamiento y anuncios | datos por estado, interruptor DI conectado, las cinco reglas de anuncios y su cola; aviso de GPS o bloqueo de arranque | 6 a 7 | 14 |
| **Va-5** | El carro completo | color, dueños, choques, enlace al historial, papel de la ventana, «¿se puede devolver?», video, retiros | 7 a 9 | 18 |
| **Va-6** | Buscar | carrocería, título, total en la puerta, distancia; guardar, comparar y avisar con Br-4; repetidos por VIN | 4 a 5 | 10 |
| **Va-7** | Oferta por tu carro | S3: VIN, fotos, deuda, hasta tres dealers, oferta por escrito que vence, por qué bajó | 7 a 8 | 16 |
| **Va-8** | Apartar y precalificar | depósito con plazo, «lo compré» de los dos y devolución sola, con su ayuda (**apagado** por estado); calculadora tuya; precalificación corta (**apagada**) | 7 a 9 | 18 |
| **Va-9** | Por tipo | motos, botes, casas rodantes, camiones y remolques con sus campos; S7, subasta con fecha y quién puede comprar; consignación; envío con cotización; trámites | 5 a 7 | 13 |
| **Va-10** | Cierre | subir una lista, alta de punta a punta, triángulo, ayuda ES/EN, comparación final, las 8 familias, capturas en teléfono y computadora | 6 a 7 | 14 |

**Total: 61 a 74 horas y cerca del 147 % de los tokens de una semana.** El porcentaje es una estimación. Sin apartar en la app (decisión 2): unas 5 horas y 10 % menos. **No incluye Br-3 ni Br-4** (16 a 20 horas, 40 %), contados en Bienes Raíces: si Autos va primero, se suman aquí.

**Comprobaciones que son una prueba cada una:** (1) el total de la ficha, de Buscar y de la solicitud es el mismo; (2) dos apartan el mismo carro, entra uno; (3) al vencer vuelve el dinero una sola vez; (4) vender y apartar a la vez terminan en una sola cosa; (5) sin licencia vigente no se publica, renueva ni recibe; (6) interruptor apagado: ni un número
de crédito en ninguna pantalla; (7) una frase prohibida no entra por ninguna puerta; (8) la garantía de un carro no cambia al tocar la herramienta; (9) otro dealer no abre tu oferta; (10) el VIN repetido no sale; (11) la oferta y lo que lleva se borran a los 30 días; (12) sin el papel de la ventana un usado no sale; (13) un negocio sin licencia no recibe ofertas; (14) el depósito no llega al dealer sin las dos marcas.

**Guardianes que cambian, dicho antes; ninguno se afloja:** `totalEnLaPuerta` (una sola fórmula y total siempre presente) se queda y suma el estimado aparte, que nunca se guarda como total del carro. `sinDineroEnVisitas` y `sinDineroEnAyuda` prohíben hoy todo cobro en Autos: con el sí a la decisión 2, Va-8 los sustituye por
otros más estrictos (solo existe «apartar», en su propio archivo, con tope, plazo y devolución), con su «al revés». Sin ese sí, no se tocan.

**Depende de:** Br-3 y Br-4; el interruptor de País; migraciones de Inventario (0660 a 0689). Comparte archivos con Bienes Raíces: nunca a la vez.

## 7. Pendiente de antes, y dónde entra
Tope del cargo, papel de la ventana, publicidad de crédito y licencias (LAUNCH 198 a 209; las claves dejan de llevar el nombre del estado) → Va-1, Va-4 y Va-5; la ley, el abogado · distancia de la prueba en casa (LAUNCH 214) → Va-2 · interruptor (LAUNCH 2423) → Va-4, **bloquea abrir** · subcategorías de abogado apagables enteras (LAUNCH 2449) → antes de Va-3 ·
horas de prueba por carro (DA-06) → sigue para después de abrir.

**Dudas del catálogo; rige lo más conservador hasta que alguien pida otra cosa:** inspección, solo estación oficial · «Sin crédito» pasa a «Primer crédito: pregunta» · sin prueba de manejo en la calle para un carro con título de pérdida total · trámites, solo con autorización de su estado · subasta: se dice si es para el público o solo para
dealers · GPS y bloqueo de arranque se explican antes de firmar (Va-4) · piezas sueltas, en Autos, no aquí.

## 8. Decisiones del fundador
| # | Pregunta | Recomendación |
|---|---|---|
| 1 | ¿Un dealer sin licencia verificada puede publicar carros? Hoy sí | **No.** Una persona que vende su propio carro, después de abrir: hoy no hay cómo comprobar que es suyo |
| 2 | ¿Apartar un carro con depósito en la app? La ayuda de hoy dice que no | **Sí: $100 a $500, siempre devuelto** si no compras. Construido y apagado por estado hasta el abogado |
| 3 | ¿Comisión de ese depósito? | **Ninguna al abrir;** el dealer paga solo el costo de la tarjeta. Cobrar «si se compra» invita a decir que no hubo venta |
| 4 | ¿Cada cuánto caduca un anuncio? | **30 días,** se renueva con un toque |
| 5 | ¿Decir si un precio es bueno o malo? | **Después de abrir,** cuando haya carros con qué comparar |
| 6 | ¿Enseñar la oferta por tu carro a varios dealers? | **Sí, hasta tres que tú elijas** |

## 9. Ayuda de El Compa (ES/EN)
Se reescriben `inventario-del-lote`, `pedir-visita-y-prueba-de-manejo`, `privacidad-de-tus-datos-en-visitas` y `licencias-inmuebles-y-autos`. Nuevas: qué incluye el total en la puerta · qué es el papel de la ventana · apartar un carro y recuperar mi depósito · vender mi carro a un dealer · qué significa título reconstruido · qué hago si me cambiaron
el precio. El Compa no dice si te van a aprobar, no recomienda un préstamo y no pide papeles.

## 10. Cuándo está terminada
Los siete puntos del cierre por categoría (`categorias-por-subcategoria.md`), las 8 familias probadas de punta a punta (menos lo que espera al abogado), ninguna promesa sin quien la cumpla, y tu OK.

## Para anotar en los documentos vivos (lo hace quien los lleva)
- **PROGRESS:** plan de Venta de Autos listo; va detrás de Br-3 y Br-4 y del interruptor.
- **DECISIONES:** las seis de arriba, cuando se contesten; la 2 cambia `docs/ayuda/inventario-del-lote.md`.
- **LAUNCH:** D1, D5 y D6 (números que el dealer no puso) como **bloqueo para encender** Venta de Autos · tasa máxima, impuesto y placas por estado: quién los mantiene.
