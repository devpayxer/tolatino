# Hogar: cierre

Lista cerrada de Servicios del Hogar: los 58 hallazgos de la revisión (HGR-1 a HGR-58) y, de las otras listas, HOG-5, HOG-6, HOG-7, S-88 y GUA-2. Nada nuevo entra aquí. El detalle de cada punto está en `revision-hogar.md` (en la rama de Iglesias y Noche hasta que suba); los de dinero y datos llevan solo su número.

**Hecho** quiere decir que el código ya no tiene el fallo. **Visto en pantalla**: un «sí» solo, en lo ya servido, lo vio otra sesión sobre 576ed3d8e el 25 dic, en teléfono y computadora, español e inglés. En lo de la última entrega dice exactamente dónde se miró; lo demás lo cubre solo su prueba. **Subida:** servida = en `main` 576ed3d8e; A2 = la entrega de Autos; última = la entrega de Hogar con KG + JP, HGR-3 y los puntos del 25 dic, en `claude/carril-hogar2`, pendiente de turno para subir.

## Frenan abrir

| Punto | Qué era | Estado | Commit | Prueba | Subida | Visto en pantalla |
|---|---|---|---|---|---|---|
| HGR-1 | Dinero (privado) | Hecho | en 576ed3d8e | las de su arreglo | servida | sí |
| HGR-2 | Dinero (privado) | Hecho | en 576ed3d8e | las de su arreglo | servida | sí |
| HGR-3 | La visita sin cargo aceptada no se podía reservar si venía de un plan, una emergencia o un servicio retirado | Hecho | Autos (emergencia y servicio retirado); af1be8179, efa1cc316, e4633c78b, 3f9ad933a (plan) | visita-garantia, plan-garantia, tope-persona; guardianes garantiaSinCargo y topePersona | última | sí: emergencia y servicio retirado, teléfono y computadora, ES/EN; la del plan, solo su prueba |

## Se notan

| Punto | Qué era | Estado | Commit | Prueba | Subida | Visto en pantalla |
|---|---|---|---|---|---|---|
| HGR-4 | La garantía de meses solo se reclamaba 7 días | Hecho | 95095261d, 3733c4209, 12a5c1d82 | garantia-se-reclama y su guardián | servida | sí |
| HGR-5 | «GARANTÍA: Pregunta antes de pagar» en una cita con garantía | Hecho | 95095261d, dc6238576 | garantia-se-reclama y su guardián | servida | sí |
| HGR-6 | El negocio cancelaba una visita de plan ya cobrada y decía «No se cobró nada» | Hecho | 799688336 | plan-meses-botones; guardián planUnMesUnPago | última | sí: teléfono ES (panel y cliente) |
| HGR-7 | El recordatorio de hoy decía «mañana» | Hecho | en 576ed3d8e | cita-salidas | servida | sí |
| HGR-8 | «Al calendario» guardaba la dirección del negocio en una visita a la casa | Hecho | en 576ed3d8e | las de su arreglo | servida | sí |
| HGR-9 | Dinero (privado) | Hecho | en 576ed3d8e | las de su arreglo | servida | sí |
| HGR-10 | Una emergencia cancelada seguía «en camino» | Hecho | 35ad729fc | solicitud-cerrada y su guardián | servida | sí |
| HGR-11 | «Algo más» no enseñaba el impuesto | Hecho | 86dc6ee18 | est4d | última | sí: teléfono ES |
| HGR-12 | Al negocio no le llegaba dónde es ni las medidas | Hecho | en 576ed3d8e | las de su arreglo | servida | sí |
| HGR-13 | «Pasa tu pre-estimado» con un precio dentro de lo cotizado | Hecho | 2fe7e7df0 | las de su arreglo | servida | sí |
| HGR-14 | Dinero (privado) | Hecho | 35ad729fc | urgencia-precio y guardián salidaQueVio | servida | sí |
| HGR-15 | «Vendido hoy» marcaba $0 en un negocio con visitas cerradas | Hecho | Autos A2 | c6-vendido-base; guardián pedidoTarde | A2 | lo lleva Autos |
| HGR-16 | Un plan se ponía encima de otra visita confirmada | Hecho | 799688336 | plan-meses-botones, plan-visita-carreras | última | no: solo su prueba (en la base) |
| HGR-17 | «Cada visita te llega con lo que se hizo» no era cierto | Hecho | 9e6a6af8d | plan-meses-ui | última | sí: teléfono y computadora, ES/EN |
| HGR-18 | «Se cobra cada mes el día de tu visita» no era cierto | Hecho | e08e09c8e, 9e6a6af8d | plan-meses-ui, plan-meses-dinero | última | sí: teléfono y computadora, ES/EN |
| HGR-19 | Un mes devuelto por el equipo desaparecía del plan | Hecho | 799688336 | plan-meses-botones | última | sí: teléfono ES y computadora EN |
| HGR-20 | Si el elegido decía «No puedo», se perdían los presupuestos | Hecho | 35ad729fc | solicitud-cerrada y su guardián | servida | sí |
| HGR-34 | Dinero (privado) | Hecho | en 576ed3d8e | las de su arreglo | servida | sí |
| HGR-35 | Dinero (privado) | Hecho | 799688336, 67c2f5cf5 | plan-meses-cambio, con sus carreras | última | no tiene pantalla propia; en la base |
| HGR-36 | Dinero (privado) | Hecho | 799688336, 67c2f5cf5 | plan-meses-cambio, con sus carreras | última | no tiene pantalla propia; en la base |
| HGR-37 | Dinero (privado) | Hecho | 2efa1fff5, 8bf5aca9d | plan-ayuda-devuelve (con la repetición tras un rechazo del banco); guardián planUnMesUnPago | última | sí: teléfono ES y computadora EN |
| HGR-38 | Seguridad · S-134 | Hecho | d82918541 (Autos), 14d1a4045 | no-pude-entrar, no-pude-entrar-ui; guardianes noPudeEntrar y noLlegoSeContesta | última | sí: panel y cliente, teléfono, ES/EN |
| HGR-39 | Dinero (privado) | Hecho | en 576ed3d8e | las de su arreglo | servida | sí |
| HGR-40 | Dinero (privado) | Hecho | 35ad729fc | importe-tope y guardián importeSinRecorte | servida | sí |
| HGR-41 | Dinero (privado) | Hecho | 35ad729fc | visita-sin-cargo y guardián gratisSinDeposito | servida | sí |
| HGR-42 | Dinero (privado) | Hecho | 972216460 | tx-devolver-queda, devolver-lo-justo | servida | sí |
| HGR-43 | Dinero (privado) | Hecho | en 576ed3d8e | las de su arreglo | servida | sí |
| HGR-44 | Lo que el dueño vende en el alta no llegaba a su página ni a su panel | Hecho | en 576ed3d8e | las de su arreglo | servida | sí |
| HGR-45 | Negocio nuevo sin punto en el mapa: aceptaba cualquier distancia | Hecho | en 576ed3d8e | domicilio-sin-punto | servida | sí |
| HGR-46 | La disputa de una visita se contaba como un pedido, también al banco | Hecho | 86dc6ee18 | devolver-con-disputa, devolver-con-disputa-ui | última | cola del equipo, sí (ES); lo que va al banco, solo su prueba |
| HGR-47 | «En To'Latino desde d 2026» | Hecho | en 576ed3d8e | las de su arreglo | servida | sí |
| HGR-48 | «Se me tapó el baño» no encontraba plomeros | Hecho | en 576ed3d8e | las de su arreglo | servida | sí |
| HGR-53 | «Si la dejas así, publicas igual», y Publicar no publicaba | Hecho | 9eaa5fe0e | alta-falta | última | sí: teléfono ES |
| HGR-54 | Visita de plan con «TOTAL Por definir» y «Cobras el resto» | Hecho | 9eaa5fe0e | hogar-cierre-ui | última | sí: teléfono, ES/EN |
| HGR-56 | El Compa ofrecía «Pedir otra hora» donde no se puede | Hecho | 9eaa5fe0e | a1-callejon | última | no: solo su prueba |
| HGR-57 | «5 de 5 se ven en tu página» con 3 que no salían | Hecho | 9eaa5fe0e | hogar-cierre-ui | última | sí: teléfono ES; computadora por su prueba |
| HGR-52 | La lista de Servicios del panel no se leía en teléfono | Fuera de este carril | lo hace Iglesias/Noche | — | — | — |

## Menores

| Punto | Qué era | Estado | Commit | Prueba | Subida | Visto en pantalla |
|---|---|---|---|---|---|---|
| HGR-21 | Quien perdió la emergencia tenía un botón que abría «no existe» | Hecho | 35ad729fc | solicitud-cerrada-ui | servida | sí |
| HGR-22 | Presupuesto cancelado sin respuestas: «Visita gratis» | Hecho | 35ad729fc | solicitud-cerrada-ui | servida | sí |
| HGR-23 | Pieza de más de $20,000 con el mensaje equivocado | Hecho | en 576ed3d8e | importe-tope | servida | sí |
| HGR-24 | Los centavos se perdían en el panel | Hecho | 2fe7e7df0, 86dc6ee18 | pq4e, cotizado-vale | A2 y última | sí: panel en computadora y cliente en teléfono, ES |
| HGR-25 | Rango del cliente distinto en el panel y en el Super Admin | Hecho | f3e4bf71d | cotizado-vale | A2 | panel y cliente, sí; Super Admin, solo su prueba |
| HGR-26 | Transacciones decía que la tarjeta era solo el depósito | Hecho | 972216460 | tx-devolver-queda | servida | sí |
| HGR-27 | Tras «No fui yo», botones que ya no servían | Hecho | 86dc6ee18 | din9n4 | última | sí: panel en computadora, ES |
| HGR-28 | Doble toque en «Todo bien» dejaba un mensaje de error | Hecho | en 576ed3d8e | las de su arreglo | servida | sí |
| HGR-29 | «Podrás marcar Llegué desde» una hora pasada | Hecho | en 576ed3d8e | las de su arreglo | servida | sí |
| HGR-30 | «Agregar casa» volvía sin haber hecho nada | Hecho | 9eaa5fe0e | hogar-cierre-ui | última | sí: teléfono ES; computadora por su prueba |
| HGR-31 | «Próxima visita» era la que ya se terminó | Hecho | 9e6a6af8d | plan-meses-ui | última | sí: panel en teléfono, ES |
| HGR-32 | Plan en pausa por tarjeta: listaba visitas y no avisaba al negocio | Hecho | 9e6a6af8d | plan-meses-ui | última | sí: teléfono, ES/EN; el aviso al negocio, solo su prueba |
| HGR-33 | «No lo hacen» prometía otros negocios; tres avisos sin enlace | Hecho | 9eaa5fe0e | solicitud-cerrada, urgencia-carreras, pre4e | última | las pantallas cerradas, sí: teléfono y computadora, ES; los tres enlaces y «No lo hacen», solo su prueba |
| HGR-49 | Disputa perdida y la cita decía «Depósito pagado» | Hecho | 86dc6ee18 | devolver-con-disputa-ui | última | sí: teléfono ES |
| HGR-50 | Recargar en el paso 1 del alta perdía lo elegido | Hecho | en 576ed3d8e | las de su arreglo | servida | sí |
| HGR-51 | Saludo al empleado, «Pedido #» en una visita y dos plazos iguales | Hecho | 9eaa5fe0e | perm-panel-miembro, res4g, plazo-citas-ui | última | saludo y plazos, sí: teléfono ES; «Pedido #», solo su prueba |
| HGR-55 | La Ayuda ofrece «No me devolvieron el depósito» sin depósito | Sin hacer | sin hacer | — | después | — |
| HGR-58 | Textos menores del panel y de solicitudes cerradas | Sin hacer | sin hacer | — | después | — |

## De las otras listas

| Punto | Qué era | Estado | Commit | Prueba | Subida | Visto en pantalla |
|---|---|---|---|---|---|---|
| HOG-5 | La visita ya pagada no se podía pasar al mes siguiente | Hecho | 799688336, b815a49f3, effe7f15d | plan-meses-botones | última | sí: teléfono y computadora, ES/EN; al usarla el mes que viene, teléfono ES |
| HOG-6 | Saltar un plan con la próxima visita pagada | Hecho | dac407b69 | plan-visita-repuesta | servida | sí |
| HOG-7 | Pausar un plan con la próxima visita pagada | Hecho | dac407b69 | plan-visita-repuesta | servida | sí |
| S-88 | Planes: «No había nadie» se repone una vez al mes | Hecho | 4f245b5db y su serie | plan-visita-repuesta, plan-visita-carreras | servida | sí |
| GUA-2 | El rango «Suele salir» se guarda entero o vacío | Hecho | 778702c27, be66be310 | oficio-rango-entero | servida | sí |

## Lo que cazó mirar las pantallas (25 dic)

- Con la visita del mes movida de día, «Tu plan» seguía enseñando la fecha de antes, a veces como la próxima. El cobro iba bien. Arreglado en b815a49f3; prueba en plan-meses-botones.
- Desde una visita de plan cancelada no había cómo pedir ayuda (KG pide que siempre se pueda). Ahora están «Ver tu plan» y «Ayuda con la visita». Arreglado en effe7f15d; prueba en plan-meses-ui.
- La visita de plan cancelada mandaba a «Buscar otra hora», una reserva aparte que se paga. Ahora lleva a la visita que la repone o a tu plan; sin nada que reponer, no hay botón. Prueba en plan-meses-ui, en teléfono y computadora, ES/EN.
- Si la visita de plan la canceló el negocio y pasaron 7 días, la pantalla de ayuda no llevaba a nadie. Ahora tiene «Escríbenos en Soporte». Prueba en plan-meses-ui.

- HGR-59: un plan de meses fijos no se podía contratar casi medio año, porque la primera visita solo se buscaba 60 días adelante. Ahora se busca un año. Prueba en plan-fijos-cancelar, con la fecha puesta en enero, abril, junio y noviembre.
- Al cambiar de día una visita de meses fijos se ofrecen hasta 60 días, pero los días cerrados y las citas de la persona solo se miraban 14 días. Ahora se miran hasta el último día que se ofrece. Prueba en plan-fijos-cancelar.
- HGR-60: con dos casas, la cita de una cotización salía para la principal y no para la cotizada. Ahora va a la cotizada; si ya no está guardada, no se reserva y se dice. Prueba en cotizado-vale; guardián cotizadoVale con su «al revés».
- De la revisión: la hoja del servicio también usa la casa cotizada y no cierra el paso por la principal; y la primera visita de meses fijos no se adelanta a su primer cobro. Pruebas en hogar-cierre-ui (desde la solicitud) y plan-fijos-cancelar; guardián planUnMesUnPago con su «al revés».

## Queda sin hacer

- HGR-55 y HGR-58, menores: en `docs/DESPUES-DE-ABRIR.md`. HGR-52 lo hace Iglesias/Noche.
- Caso raro: si la visita sin cargo de un plan también sale mal y se pide otra, no nace ninguna sola; la ve el equipo.
