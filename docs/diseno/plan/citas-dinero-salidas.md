# Citas de Auto y Hogar: el dinero y las salidas — plan de una página (22 dic; AE no aplica: la app no está abierta)

Sale de recorrer Hogar (`hogar-completa.md`, sección 1). Estos fallos viven en motores que Auto también usa, y Auto ya está servido. Van en **subida propia**, detrás de la 0570 y antes de los retoques.
Rutas desde `apps/web/`. Los números D y S son los de `hogar-completa.md`.

## Qué le pasa a cada categoría
| # | Auto | Hogar | Por qué |
|---|---|---|---|
| D1 mano de obra a $0 | solo si al taller le falta su fila de tarifa (el alta de Auto la crea; otros caminos no) | sí, en todo negocio nuevo | `lib/estimados.ts:224,296` y `lib/citas-panel.ts:129` caen a 0 |
| D2 «se descuenta» que no se descuenta | sí: el editor crea el diagnóstico sin descuento y el panel dice que se descuenta | sí | `app/panel/Oficios.tsx:147,273,283`; `lib/estimados.ts:53` |
| D3 total falso por medida | no: Auto no vende por medida | sí → **H-1** | `lib/visitas.ts` `calcularVisita` |
| D4 el total final no se guarda | sí | sí | `lib/citas-flujo.ts` («entregado», «recibi») no toca `total_cents` |
| D5 «pagar $X» no cobra ni dice cómo se pagó | sí, cuando se paga en el local | sí | `EstimadoCliente.tsx:149` |
| D6 plan de un negocio suspendido | no tiene planes | sí → **lo hace Productos** («lo vivo» 1, `frenarPlan`) | `lib/planes.ts` |
| S3 no llegó | sí, a domicilio; en el taller, «fui y no me atendieron» | sí | `lib/ayuda-cita.ts:187` exige cita terminada |
| S4 sin ayuda ni cancelar en camino o trabajando | sí | sí | `lib/citas-flujo.ts:423` |
| S5 el negocio no puede mover, cancelar ni pasar una cita confirmada | sí | sí (y Belleza: se avisa a Servicios) | `lib/citas-flujo.ts` |
| S9 franja «2:00 – 2:00» y «otra hora» sin elegir | sí, a domicilio | sí | `lib/citas-flujo.ts:384,454`; `lib/citas.ts:371` |

## Qué se construye (en este orden)
1. **D1.** Una sola función lee la tarifa; si falta la fila, la crea con la de fábrica, la misma que el panel ya enseña. El alta de catálogo la crea en Auto y Hogar. La 0579 la pone a quien le falte.
   Un estimado con horas y tarifa 0 se rechaza.
2. **D2.** El panel dice la verdad de cada servicio y deja cambiarla ahí. Un diagnóstico o visita **nuevo** nace con el descuento encendido. A los que existen no se les cambia nada.
3. **D4.** Al cerrar, `total_cents` y `tax_cents` quedan con lo final; `subtotal_cents` **no se toca** (de ahí sale la base del estimado). Transacciones, 360, Hoy, analítica, El Compa y Mi cuenta leen
   ese total sin sumarle otra vez lo aprobado. Las cerradas de antes se ponen al día en la 0579.
4. **D5.** Con tarjeta: «Todo bien · se cobran $X de tu tarjeta». En persona: el botón no dice «pagar»; dice cuánto y a quién. Al cerrar, el negocio marca efectivo, tarjeta, otra forma o «todavía no me
   pagó». El cliente ve su recibo con las líneas, el impuesto, lo final y cómo se pagó «según el negocio».
5. **S3 y S4.** A domicilio, 60 minutos después de la franja y sin que nadie marcara la llegada: «No llegó» cancela sin costo y devuelve todo lo pagado o retenido. En el taller, media hora después de la
   cita sin que lo reciban se abre la Ayuda (no se devuelve solo: el taller responde). La Ayuda se abre también en camino, en la casa y trabajando. En camino se puede cancelar con la regla de
   cancelar tarde del negocio, dicha antes de tocar.
6. **S5 y S9.** En una cita confirmada que no empezó, el negocio: (a) la pasa a otra persona que esté libre a esa hora y haga ese servicio; (b) propone otra hora eligiéndola en su agenda, y si el cliente
   no contesta la cita sigue como estaba; (c) la cancela con motivo, y el cliente recupera **todo**. Al aceptar cualquier hora se mueve también la franja.

## Lista de comprobaciones (cada fila es una prueba)
| # | Regla |
|---|---|
| 1 | Alta de Hogar y de Auto → estimado de 1,5 h cobra la tarifa que enseña el panel; sin fila también; «algo más» también |
| 2 | Diagnóstico nuevo: el panel, la ficha y el estimado dicen lo mismo del descuento; uno viejo sin descuento sigue igual |
| 3 | Total tras cerrar = lo final en Transacciones, 360, Hoy, analítica y Mi cuenta; lo cierre el cliente o el negocio, con extra, con descuento, con «lo final bajó» |
| 4 | Dos cierres a la vez (cliente y negocio) cobran y guardan una vez; volver a leer el estimado después de cerrar da lo mismo |
| 5 | Lo que se cobra y la comisión no cambian por guardar el total |
| 6 | «No llegó» solo del dueño de la cita, solo pasada la hora y sin llegada marcada; devuelve depósito y retenciones una vez aunque se toque dos; a la vez con «Llegué», gana uno |
| 7 | Cancela el negocio: devolución completa aunque sea tarde; motivo guardado; la hora queda libre |
| 8 | Pasar a otra persona: de ese negocio, activa, que haga el servicio y esté libre; un miembro sin permiso de agenda no puede |
| 9 | La propuesta del negocio que vence no cancela la cita confirmada; sin dos propuestas abiertas |
| 10 | La franja aceptada dura 2 horas en cliente, panel, avisos y correo |
| 11 | «No llegó» no queda en la reseña como trabajo hecho ni cuenta como venta |

**Guardián nuevo (toca dinero):** nadie lee la tarifa con un 0 de reserva, y quien cierra una cita de Auto u Hogar guarda su total. Con su «al revés».
**Archivos:** `lib/citas-flujo.ts`, `lib/citas-panel.ts`, `lib/estimados.ts`, `lib/ayuda-cita.ts`, `lib/oficios.ts`, `lib/onb/alta-catalogo.ts`, `lib/admin-tx.ts`, `app/panel/Oficios.tsx`, `app/panel/Citas.tsx`,
`cita/[num]/*`, 0579. En serie con «Cambiar hora» (S1 y S2), que toca los mismos y **sube junto**.
**Comparación (BU):** Thumbtack (a la hora se reclama y se devuelve todo; si cancela el profesional, reembolso completo) y Housecall Pro (reasignar en la agenda, marcar cómo se pagó, recibo).
**Decisiones que tomo mientras el fundador responde** (reversibles, a REVISION): 60 minutos; el descuento encendido solo en los nuevos.
**Quién:** servidor y 0579, Opus; pantallas, Sonnet; revisión de dos miradas, otro modelo. **Costo:** 7 a 9 horas de trabajo y 15 a 18 % de los tokens de una semana (estimado).
**No entra:** D3 y S6 a S8, S10 (H-1); cerrar solas las citas que nadie marcó (va con H-1); Belleza (Servicios).
