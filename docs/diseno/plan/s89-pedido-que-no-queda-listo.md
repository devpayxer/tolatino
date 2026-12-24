# S-89 · El pedido aceptado que pasa su hora

Una sola función para el pedido del día y el encargo con fecha: qué pasa cuando llega la hora prometida y no está listo (o no ha salido), y cuando está listo y nadie lo recoge.
Costo estimado: 1 día, 8 % de los tokens de una semana.

## Con quién se comparó (BU)
- **DoorDash:** el negocio ajusta el tiempo por pasos de 5 minutos y solo antes de que haya un Dasher; lo que tarda demasiado se cancela, el cliente recibe todo y el negocio no cobra. Se toma: horas por pasos, cierre solo y que cuente en la tasa.
- **Uber Eats:** el restaurante avisa del retraso antes de que pidan al repartidor. Se toma: proponer otra hora solo si DoorDash todavía no va.
- **Nuestro:** la otra hora la decide el cliente, y «Seguir esperando» no le quita poder cancelar.

## El reloj (Configuración)
| Desde la hora prometida | Pedido del día | Encargo |
|---|---|---|
| Aviso al negocio, con sonido | 0 | 0 |
| Aviso al cliente | `pedido_tarde_min` (15) | `encargo_tarde_min` (30) |
| El cliente puede cancelar y vuelve todo | `pedido_tarde_cancela_min` (30) | al avisarle |
| Alerta al equipo | `pedido_tarde_equipo_min` (60) | `encargo_tarde_equipo_min` (180) |
| Se cancela solo y vuelve todo | `pedido_tarde_auto_min` (180) o al cerrar el negocio | `encargo_tarde_auto_h` (24) |

Listo y sin recoger: recordatorio a los `sinrecoger_aviso_min` (30); una hora después el negocio puede marcar «Nadie lo recogió»; a las `sinrecoger_cierra_h` (24) se cierra solo.

## Reglas
| # | Regla | Dónde |
|---|---|---|
| 1 | Cancela solo quien lo pidió o el reloj, y las dos cosas por la misma función que ya cancelaba (`pedido-cancelar`): cobros por id, pedido, estado y reloj releídos, devolución anotada, commit, pasarela | `cancelarTardeCliente`, `cancelarTardeSolo` |
| 2 | Vuelve todo, una vez, con la misma llave | `pcx-<pedido>` |
| 3 | El negocio propone otra hora de una lista calculada, dos veces como mucho; una vez propuesta, el cliente puede aceptarla (la que vio) o cancelar | `proponerHora`, `aceptarHora` |
| 4 | El cierre solo nunca llega sin haber avisado antes al negocio con tiempo | `SE_CANCELA_SOLO_SQL` |
| 5 | En camino o ya recogido, no es de este reloj (A-1) | `SIN_LISTO_SQL` |
| 6 | Listo y esperando a DoorDash no se cancela solo: lo ve el equipo; si el cliente cancela, el viaje lo cancela To'Latino | `ESPERA_DOORDASH_SQL` |
| 7 | «Nadie lo recogió»: lo cobrado se queda (EA-1). No con alcohol, ni con ayuda sin contestar, contestada hace menos de 24 horas o con el equipo, ni con una disputa, ni con el cobro a medias | `cerrarNoRecogido` |
| 8 | El cliente puede decir «No estaba listo» desde su hora y hasta 7 días después de cerrarse | `NO_ESTABA_LISTO_SQL` |
| 9 | Una alerta por pedido (`listo_stuck`), que se cierra sola | `barrerPedidosTarde` |
| 10 | Un pedido que se paga en el local y nadie contestó también avisa al cliente | `avisarSinRespuesta` |

| 11 | Con DoorDash pedido, un delivery del día también se marca listo: si el Dasher tarda, no le cuenta al negocio | `cambiarPaso` |
| 12 | La otra hora es siempre después de la prometida | `horasQuePuede` |

Vuelta atrás: el barrido de los encargos anterior a esto no conoce «nadie lo recogió» y devolvería el dinero de los ya cerrados así. Si se vuelve a la versión anterior, primero se apaga ese barrido.
Queda fuera: lo cobrado de un pedido cerrado sin recoger (y sin entregar, A-1) todavía no suma en «Vendido hoy».

## Tomado por Claude, para confirmar con el fundador
- Lo que nadie recogió no se devuelve (como «nadie lo recibió»), con 7 días para reclamar.
- El pedido del día se cancela solo al cerrar el negocio si ya pasaron 30 minutos de su hora.
