# Barrido de la coma · todo campo con decimales de apps/web (23 dic 2026, commit 73d51a16)
Rutas desde apps/web/. «P» = pantalla, «S» = servidor. VISTO = tecleado en pantalla; LEÍDO = solo código (el valor sale de seguir la cuenta, no de guardar).
Casi todos hacen lo mismo: la pantalla borra la coma mientras se teclea («6,75» pasa a «675») y el servidor recibe un 675 válido.

## Lo que hay que saber antes de arreglar
1. **Poner `centavosDeTexto` solo en el servidor no arregla nada** donde la pantalla ya borró la coma: le llega «675». Hay que dejar de borrarla en la pantalla.
2. `centavosDeTexto` (lib/dinero-comun.ts:73) con el texto SIN limpiar: «6,75» → rechaza; «1,200» → $1,200; «1,200.50» → $1,200.50; «1.200» → rechaza (tres decimales); «0» → rechaza (en varios campos el 0 vale: usar `esCeroTexto`).
   Si se quiere ACEPTAR «6,75», hay que ampliarlo: coma final con 1 o 2 cifras = decimal. No choca con miles, que lleva 3.
3. **En Eventos falla también el PUNTO**: «6.75» tecleado queda en $500 (EventosPanel.tsx:56-57). El campo se repinta con el número ya convertido, se come el punto, y 675 baja al tope de $500. VISTO.
4. Dos servidores ya cambian la coma por punto (acciones-alcohol.ts:62 y acciones-mercado.ts:44), pero no sirve: la pantalla la borró antes.
5. Los topes no son un freno fiable: varios RECORTAN en silencio (`ent`, `Math.min`) en vez de rechazar.
6. LAUNCH-CHECKLIST 2278 ya anota «los precios del menú con parseo suelto» (por el signo «-5»), no la coma. ADM-10 anota solo Configuración.

## A · Cliente (vecino)
- P app/(app)/n/[id]/pagar/Pagar.tsx:536 y :138 · S lib/pedir.ts:587 · propina «Otro» al pagar delivery · **$100** (el tope recorta) · nada lo frena · VISTO: «2,50» y «5,00» → propina $100, total y botón $119.53 (con «2.50», $22.03); «0,75» → $75, total $94.53. Pedido 1107 enviado: 10000 de propina, $119.53 retenidos.
- P app/(app)/cita/[num]/ayuda/AyudaCita.tsx:351 · S lib/ayuda-cita.ts:204 (estricto, pero ya llega sin coma) · cuánto pide que le devuelvan en una cita · $675 pedidos · tope $10,000; no mueve dinero solo · LEÍDO
- P app/(app)/eventos/publicar/Publicar.tsx:193 · S app/(app)/eventos/publicar/acciones.ts:26 y lib/evt.ts:79 · precio de la entrada · $500 (675 recortado); la pantalla dice $675 · nada lo frena · LEÍDO
- P app/(app)/publica/PasosDE.tsx:20, 51, 65 y 79 · S app/(app)/publica/acciones.ts:154 y 199 · precios al publicar el negocio · 675 en los datos del alta (con catálogo encendido no crea precio de venta) · tope 1,000,000 · LEÍDO

## B · Negocio: dinero que se cobra o se devuelve
- P app/panel/Menu.tsx:341 · S app/panel/acciones-menu.ts:100 · precio de un plato o producto · **$675** · solo frena más de $10,000 · VISTO: «6,75» → $675 · «1,200» → $1,200 · «1,200.50» → $1,200.50 · «1.200» → $1.20
- P app/panel/Menu.tsx:510 · S acciones-menu.ts:387 · lo que suma una opción · $675 · recorta a $1,000 · LEÍDO
- P app/panel/Pedidos.tsx:354 · S acciones-pedidos.ts:208 (centavos) · devolver dinero de un pedido · $675 · frena si pasa de lo cobrado: «4,50» en un pedido de $16.53 → «Revisa el monto»; **«0,05» → devolvió $5 de verdad**. El botón dice el monto · VISTO
- P app/panel/Citas.tsx:411 · S acciones-citas.ts:117 y lib/ayuda-cita.ts:425 (estricto, ya llega sin coma) · devolver o rebajar en una cita · $675 · tope: lo devolvible o la rebaja máxima · LEÍDO
- P app/panel/Citas.tsx:354 · S acciones-citas.ts:41 (lib/cita-cierre.ts) · precio final al cerrar (Belleza, «desde») · $675 · tope $20,000 · LEÍDO
- P app/panel/Servicios.tsx:216 y 364 · S acciones-servicios.ts:59 · precio de un servicio y de un extra · $675 · recorta a $10,000; en rubros de dólares enteros no lo frena · VISTO el campo («45,50» → «4550»); el guardado, LEÍDO
- P app/panel/Servicios.tsx:351 · S acciones-servicios.ts:121 y 154 · precio de cada silla · $675 · recorta a $10,000 · LEÍDO
- P app/panel/Servicios.tsx:247 · S lib/servicios.ts (limpiarTrans, child) · precio de niño (Transporte) · $675 solo si es menor que el de adulto; si no, se pierde sin avisar · LEÍDO
- P app/panel/Servicios.tsx:429 · S acciones-servicios.ts:207 · renta de la silla por semana · $675 · recorta a $5,000 · LEÍDO
- P app/panel/Oficios.tsx:22-23 y 166; campos en :179 (rango desde y hasta), :180 (lavado, 3 tamaños), :187 (precio), :193 (diagnóstico aparte), :198 (mínimo), :199 (recargo de emergencia), :231 (extras) · S lib/oficios.ts:135-193 (limpiarOficio) · Auto y Hogar · $675 cada uno · recortan a $20,000 (precio, mínimo), $50,000 o $100,000 (rango), $1,000 (aparte, recargo), $2,000 (extras) · LEÍDO
- P app/panel/Estimado.tsx:17 y 80 · S lib/estimados.ts:183 · precio de la pieza o material · $675 · tope $20,000; el cliente lo aprueba · LEÍDO
- P app/panel/Estimado.tsx:118 · S lib/estimados.ts:387-400 · monto final de una línea · $675 · frenado si pasa lo aprobado · LEÍDO
- P app/panel/Solicitudes.tsx:17, 131 y 132 · S lib/solicitudes.ts:202-203 · cotización desde y hasta · $675 · tope $100,000 y «hasta» ≤ 4 veces «desde» (con coma en los dos, pasa) · LEÍDO
- P app/panel/Solicitudes.tsx:135 · S lib/solicitudes.ts:208 · costo de la visita · $675 · tope $1,000 · LEÍDO
- P app/panel/Solicitudes.tsx:22 y 174 · S lib/solicitudes.ts:246 · precio exacto de una pieza o llanta · $675 · tope $50,000 · LEÍDO
- P app/panel/EventosPanel.tsx:57 y 437 · S lib/evt.ts:79 · precio del boleto · **$500** (recorta) · nada lo frena, y con punto pasa lo mismo · VISTO («6,75», «6.75» y «15.50» → 500 en el campo); el guardado, LEÍDO
- P app/panel/EventosPanel.tsx:456 y 457 · S lib/evt.ts:84-85 · consumo mínimo y depósito de una mesa · $675 (depósito, hasta el mínimo) · recorta a $3,000 · mismo código que el boleto, también con punto · LEÍDO
- P app/panel/EventosPanel.tsx:467 · S lib/evt.ts:88 · extra de un evento · $675 · recorta a $1,000; también con punto · LEÍDO
- P app/panel/EventosPanel.tsx:229 · S lib/codigos-evt.ts:36-39 · código de descuento, en $ o en % · $675 y 675 % · frenados ($500 y 90 %); «2,50» → $250 pasa; «5,5» % → 55 % pasa · LEÍDO
- P app/panel/EventoPrivado.tsx:20 y 72 · S lib/evento-privado.ts:75 · cargo por todo el local · $675 · tope $10,000 · LEÍDO
- P app/panel/EventoPrivado.tsx:83 · S lib/evento-privado.ts:90 · menú por persona · $675 · tope $1,000 · LEÍDO
- P app/panel/EventoPrivado.tsx:94 · S lib/evento-privado.ts:91 · extra · $675 · tope $5,000 · LEÍDO
- P app/panel/EventoPrivado.tsx:205 · S lib/evento-privado.ts:245 · línea de la propuesta · $675 · tope $10,000 por unidad · LEÍDO
- P app/panel/NovedadesPanel.tsx:222 · S lib/novedades.ts:282-284 · descuento del cupón · frenado (máx. $50); «2,5» → $25 pasa · LEÍDO
- P app/panel/NovedadesPanel.tsx:223 · S lib/novedades.ts:285 · compra mínima · frenado (máx. $200); «15,5» → $155 pasa · LEÍDO
- P app/panel/NovedadesPanel.tsx:235 · S lib/novedades.ts:326-328 · precio de la oferta · frenado casi siempre (tiene que bajar del normal) · LEÍDO
- P app/panel/JobsPanel.tsx:182-183 · S lib/jobs.ts:188-190 · pago por hora de una vacante · **$675 la hora**, público · solo hay mínimo, no tope · LEÍDO
- P app/panel/RentaArticulo.tsx:63 · S acciones-rentas.ts:53 · la milla de más · frenado (máx. $5): «0,35» → 35 → «Falta…», sin decir por qué; «0,05» → $5 pasa · LEÍDO
- P app/panel/envios-bloques.ts:163 y 176 · S acciones-repartidores.ts:108 (estricto, ya llega sin coma) · pago por entrega al repartidor fijo · frenado (máx. $100); «6,5» → $65 pasa · LEÍDO
- P app/panel/envios-bloques.ts:71 y 77 · S lib/reparto-envios.ts · valor declarado y cobro al cliente · hoy no se llega: «Nuevo envío» no está conectado (Envios.tsx:31) · LEÍDO

## C · Negocio: dinero en dólares enteros (borran coma Y punto: «6.75» también queda en 675)
- P Autos.tsx:152 (dol :79) · S lib/autos.ts · precio del vehículo · $675 · mínimo $100 · LEÍDO
- P Inmuebles.tsx:86, 127, 130, 131, 133 y 137 · S lib/inmuebles.ts:149-163 · renta, depósito, cuota, otro pago y precio de venta · $675 · depósito ≤ 2 meses, cuota ≤ $100, otro pago ≤ 1 mes, venta ≥ $1,000 · LEÍDO
- P RentaArticulo.tsx:59 y 60 · S acciones-rentas.ts · por día y depósito · $675 · $1,000 al día; depósito de 5 en 5 · LEÍDO
- P Servicios.tsx:271, 303, 326, 356-357, 359 y 361-363 · S lib/servicios.ts:84-260 · depósito de Noche, matrícula, tarifa del gobierno y precios de esos rubros · $675 · depósito de Noche ≤ $500; matrícula menor que el precio · LEÍDO
- P Citas.tsx:330-336 · S lib/total-escrito.ts:66-67 · honorario, gobierno y extra del total escrito · $675 · tope $100,000 y $50,000 · LEÍDO
- P ViajesPanel.tsx:113 · S lib/envios.ts:68 · precio cerrado de una mudanza · $675 · $20 a $20,000 · LEÍDO
- P Oficios.tsx:340, 348, 349 y 350 · S acciones-oficios.ts:207-208 · depósitos y «desde qué precio» · $675 · depósito ≤ $500: si se pasa, **queda en $0 sin avisar** · LEÍDO
- P app/(app)/buscar/inventario/Inventario.tsx:76 · filtro de precio máximo del vecino · busca hasta $675; no guarda nada · LEÍDO

## D · Pesos, grados, millas, horas y porcentajes
- P MercadoPanel.tsx:141 · S acciones-mercado.ts:44 y lib/mercado.ts:1036-1043 · **peso real en la balanza (se cobra por él)** · frenado (máx. 300 lb y 3 veces lo pedido); «1,5» en un pedido de 5 lb → 15 lb pasa (10 veces lo pesado); después el cliente ve el peso para aprobarlo · LEÍDO
- P AlcoholPanel.tsx:140 (producto y sugerido) · S acciones-alcohol.ts:62-66 · grado alcohólico · frenado (máx. 80); «5,5» → **55 %** pasa · LEÍDO
- Sin decimales a propósito (la coma de miles está bien quitada; «6,75» → 675): millaje en Autos.tsx:127 y 148, Citas.tsx:263, Rentas.tsx:68 y 81, RentaArticulo.tsx:62, Vehiculos.tsx:77, Historial.tsx:95, 105, 145 y 151, n/[id]/Oficios.tsx:465, Visita.tsx:179; horas de motor Autos.tsx:126; horas de curso Servicios.tsx:301; pies cuadrados Inmuebles.tsx:123 y n/[id]/Oficios.tsx:541; ml y unidades AlcoholPanel.tsx:138-139; cupos, usos, garantías y días.

## E · Super Admin
- P Repartidor360.tsx:97 y 101 · S acciones-reparto.ts:27, 70 y 101 (quita la coma en el servidor) · **ajuste y reclamo al repartidor** · $675 · el ajuste, tope del día y segunda firma; el reclamo, contra lo cobrado del tramo (repartidor-dinero.ts:701-705) · LEÍDO
- P Reparto9w.tsx:152 · S acciones-reparto.ts:27 y 37 · devolver un viaje o propina · $675 · tope: lo que queda por devolver · LEÍDO
- P Tarifas.tsx:178 · S acciones-tarifas.ts:96 (estricto, ya llega sin coma) · lo que cubre el negocio por viaje · frenado por la base (máx. $50); «3,5» → $35 pasa · LEÍDO
- P Tarifas.tsx:225 · S acciones-tarifas.ts:38 · extra de una zona · frenado (2 cifras, $20); «1,5» → $15 pasa · LEÍDO
- P Prohibidos.tsx:66 y 26 · S prohGuardar · valor declarado máximo · frenado por el techo ($100); «6,5» → $65 pasa · LEÍDO
- P Catalogo.tsx:433 · S acciones-catalogo.ts:471 · tope del cargo del dealer · $675 · tope $2,000 · LEÍDO
- P ElCompaAdmin.tsx:148 · S lib/compa/admin-compa.ts:79 · tope del mes de El Compa · $675 · límites de Configuración · LEÍDO
- P Configuracion.tsx:95, Catalogo.tsx:106, IntegracionesPush.tsx:67 y AutoModeracion.tsx:158 y 164 · S lib/config.ts:227 · valores de Configuración (enteros) · 675 · límites de cada clave · LEÍDO; es ADM-10
- P EventosAdmin.tsx:234 · S lib/evt-admin.ts:92 · cupo · 675 (entero) · LEÍDO
- P Ciudades.tsx:94-95 · S guardarBarrio (lib/ciudades/apertura.ts:388) · latitud y longitud · «40,6» → «406» · no comprobé qué lo frena · LEÍDO
- P Gamificacion.tsx:51-59 y 118 · S acciones-gam.ts:62, 93, 155, 209, 231 y 262 · puntos y monedas (enteros) · 675 · límites propios · LEÍDO

## F · Ya bien (no tocar, o copiar)
- Con lector estricto y sin borrar la coma en pantalla («6,75» se rechaza): Transacciones.tsx:237 → acciones-tx.ts:39; Colas.tsx:420, 423, 426 y 458 y SoporteAdmin.tsx:263 → acciones-colas.ts:692 y lib/soporte-equipo.ts:374; Margenes.tsx:38 y Planes.tsx:177 y 200 → `centesimasDeTexto` (acciones-planes.ts:72, 98 y 182).
- Leen la coma como decimal: impuesto de la ciudad (Ciudades.tsx:238 → lib/ciudades/apertura.ts:376) y valores de AutoModeracion.tsx:60 (→ acciones-confianza.ts:249).
- Con botones −/+ (sin teclear): envío, mínimos y precio por libra (Entrega, Retail), propina de Mandao.
- Tasa de impuesto, Planes.tsx:222: lector estricto propio (lib/dinero-comun.ts:46).

## Quién pasa hoy por centavosDeTexto
Solo cuatro sitios: acciones-tx.ts:39, acciones-colas.ts:692, soporte-equipo.ts:374 y ayuda-cita.ts:204 y 425. Los dos primeros y Soporte sí protegen. En ayuda-cita no protege de la coma, porque AyudaCita.tsx:351 y Citas.tsx:411 la borran antes.
La propina, la devolución de un pedido y todos los precios NO pasan por él. El guardián dineroEntradaEstricta mira lo que devuelve dinero en el servidor, no lo que borra la pantalla.
## Límite de este barrido
Se buscaron todos los limpiadores de texto, teclados decimal/numérico y lectores de número de app/ y lib/. No se teclearon todos: lo marcado LEÍDO no se guardó de verdad. No se buscó fuera de apps/web.

## Anotar en LAUNCH (lo hace su dueño)
- Dueño único: carril Super Admin, junto con ADM-10. Frena abrir: precio del menú, propina al pagar y precio del boleto (este último falla también con punto).
