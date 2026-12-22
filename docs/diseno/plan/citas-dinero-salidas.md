# Citas de Auto y Hogar: el dinero y las salidas — plan (22 dic, ya con la revisión de otro modelo)

Sale de recorrer Hogar (`hogar-completa.md`, sección 1). Estos motores los comparten Auto (ya servido), Hogar y, en parte, Belleza, Doctores y Profesionales.
Rutas desde `apps/web/`. Dos subidas propias, detrás de la 0570: **(A) dinero**, lo más corta posible, y **(B) salidas**. Los números D y S son los de `hogar-completa.md`.

## Qué le pasa a cada categoría
| # | Auto | Hogar | Belleza y profesionales | Dónde |
|---|---|---|---|---|
| D1 mano de obra a $0 | si le falta su fila de tarifa | todo negocio nuevo | — | `lib/estimados.ts:224,296`, `lib/citas-panel.ts:129` |
| D2 promete que se descuenta y no descuenta | sí, también en 10 diagnósticos sugeridos | sí | — | `app/panel/Oficios.tsx:147,273,283`, `lib/estimados.ts:53`, 0502 |
| D4 el total final no se guarda | sí | sí | Belleza sí; Profesionales tiene su total escrito | cierres de `lib/citas-flujo.ts` |
| D5 cómo se pagó no se pregunta | en el local | en persona | Belleza sí | `EstimadoCliente.tsx:149`, `lib/citas-flujo.ts:355` |
| S3 no llegó / no me atendieron | sí | sí | sí | `lib/ayuda-cita.ts:187`, `lib/citas-flujo.ts:422-426` |
| S4 sin ayuda ni cancelar en camino o trabajando | sí | sí | Profesionales, tras la consulta | `lib/citas-flujo.ts:423` |
| S5 el negocio no puede mover, cancelar ni pasar una confirmada | sí | sí | sí | `lib/citas-flujo.ts:278,297` |
| S9 franja sin mover y recordatorios de la hora vieja | sí | sí | los recordatorios, sí | `lib/citas-flujo.ts:384,454`, `lib/citas.ts:371` |
| D3 (medida y hora) y D6 (planes) | no | D3 en Hogar; D6 lo hace Productos | — | |

## Subida A · dinero
1. **Tarifa (D1), lo primero.** Una sola función la lee; si falta la fila, la crea con la de fábrica, la que el panel ya enseña. El alta la crea en Auto y Hogar, y la 0579 la pone a quien le falte. Un estimado
   con horas y tarifa 0 se rechaza.
2. **Descuento (D2).** El diagnóstico y la visita se descuentan **siempre** si el cliente aprueba un trabajo, también en servicios ya creados; se quita el interruptor. Lo ya reservado conserva
   su forma de cobro, y un estimado ya mandado, su descuento.
3. **Total final (D4).** Al cerrar, `total_cents` queda en lo final y `tax_cents` con el impuesto de lo aprobado, prorrateado por línea si lo final bajó. `subtotal_cents` no se toca: es la base del estimado.
   El total nunca es menos que el depósito cobrado (el que se queda el negocio).
   Molde: `lib/total-escrito.ts:129`. Al cerrar se quita «Desde» en `Estado.tsx`, `Citas.tsx`, `compa/contexto-vecino.ts:45` y `soporte.ts:87`, y el recibo de una disputa (`disputas.ts:229`) lleva las líneas
   aprobadas. «Vendido hoy» y la analítica de dinero no leen citas: no cambian.
4. **Un solo cierre.** Una cita de Auto u Hogar solo se cierra por «entregado» o «recibí»; «terminada», «llegó» y «no llegó» de Belleza (`citas-flujo.ts:347-358`) se rechazan ahí. «No había nadie» no guarda total.
5. **Cómo se pagó (D5).** Con tarjeta retenida ya cobra: el botón dice que se cobra. Sin tarjeta, el botón no dice «pagar»; el negocio marca efectivo, tarjeta, otra forma o «todavía no me pagó». Se guarda una
   vez y el cliente, el panel y el equipo leen lo mismo. El cliente ve su recibo con lo que «dijo el negocio». Vale también para «Terminada · cobrar» de Belleza.
6. **Promesas que no se cumplen**, también en Auto: «menos de 5 minutos», «se manda a todos», «llama directo a uno», «Impuesto de PA» y «Devolución a mi tarjeta» a quien pagó en persona.
7. **Seguridad · S-26** (documento privado del fundador, CE). Migración 0581: el índice de la limpieza.

## Subida B · salidas
1. **No llegó (S3).** Va a domicilio: 60 minutos después de la franja, con la cita sin empezar o en camino, el cliente puede decir «No llegó». Queda **cancelada** con su propio motivo, nunca como «tarde» ni como
   «no había nadie», y vuelve todo lo pagado. Antes de cumplirse el plazo se avisa al negocio. Pasada esa hora, cancelar da lo mismo: devolución completa. «Llegué» solo se puede marcar cerca de la franja
   (desde una hora antes). El rastro lo ve el equipo. En el taller o el salón: media hora después sin que lo reciban se abre la Ayuda; ahí no se devuelve solo, y si el negocio no responde, se devuelve.
2. **Ayuda a media cita (S4).** Se abre en camino, en la casa y trabajando. No gasta la única ayuda de la cita: al cerrar, la misma se puede ampliar. Nada se devuelve por Ayuda antes del cierre, porque el cobro
   final lo volvería a tomar; se acuerda y se aplica al cerrar.
3. **Cancelar en camino.** Se permite con la regla de cancelar tarde del negocio, dicha antes de tocar; en camino siempre cuenta como tarde.
4. **El negocio con una cita confirmada que no empezó (S5).** Permiso `ord`; cancelar con dinero de por medio pide además `pay`.
   - *Pasarla* a otra persona activa, que reciba citas, haga ese servicio y esté libre con su margen. Doctores y Profesionales: además, con su licencia verificada. Silla rentada con depósito: no se pasa, se cancela
     con devolución. El cliente recibe el nombre de quien va.
   - *Proponer otra hora* que el negocio elige en su agenda. La cita sigue **confirmada** con una propuesta que vence sola; si no se acepta, nada cambia. Una sola propuesta abierta, de cualquiera de los dos lados.
   - *Cancelar* con motivo: devolución completa y aviso. Moldes: `noche-reservas.ts:399`, `fiestas-reservas.ts:437`, `viajes.ts:504`.
5. **Mover la hora (S9), en todos los caminos:** se mueve la franja, se borran los recordatorios enviados y el «llego tarde», y se revalidan persona y hora.
6. **«No llegó» que marca el negocio** (Belleza) espera la tolerancia que ya se le dice al cliente, y el «llego tarde» si lo avisó.
7. **Cambiar hora (S1, S2)** en visitas, con «Volver a reservar» y «Buscar otra hora», que caían en la misma página inexistente.
8. **Las que nadie marcó:** a las 48 horas se cierran solas sin cobrar nada nuevo; si hay depósito, queda quieto mientras se aclara en la Ayuda.

## Lista de comprobaciones (cada fila es una prueba)
| # | Sub. | Regla |
|---|---|---|
| 1 | A | Alta de Hogar y de Auto → 1,5 h cobran la tarifa del panel; sin fila también; «algo más» también |
| 2 | A | Ningún texto (sugerido, panel, ficha, estimado) promete un descuento que no se aplica |
| 3 | A | Total tras cerrar = lo final en 360, Transacciones, panel, cliente, El Compa, exportar y recibo de disputa; lo cierre quien lo cierre, con extra, con descuento y con «lo final bajó» |
| 4 | A | Dos cierres a la vez cobran y guardan una vez; leer el estimado después da lo mismo; la comisión y lo cobrado no cambian |
| 5 | A | Ninguna cita de Auto u Hogar se cierra por otro camino; la 0579 solo toca terminadas de verdad y correrla dos veces da lo mismo |
| 6 | A | Cómo se pagó: una vez, solo quien tiene permiso, y los tres lados leen lo mismo |
| 7 | B | «No llegó»: solo su dueño, solo a su hora; a la vez con «Llegué», «voy en camino», «no había nadie» y cancelar, gana uno; se devuelve una vez |
| 8 | B | Cancela el negocio: todo vuelve aunque sea tarde, con motivo, aviso y la hora libre; sin `pay` no puede si hay dinero |
| 9 | B | Pasar a otra persona: Belleza con empleados sí; silla rentada con depósito no; Profesionales sin licencia no; ocupada no |
| 10 | B | La propuesta que vence o se rechaza no cambia la cita; nunca dos abiertas |
| 11 | B | La hora nueva mueve franja y recordatorios en cliente, panel y avisos |
| 12 | B | Ayuda a media cita: se puede reclamar después de cerrar y no provoca un segundo cobro |
| 13 | B | «No llegó» no cuenta como venta ni deja reseña de trabajo hecho; una visita de plan perdida se repone |
| 14 | B | El cierre a las 48 h no cobra nada nuevo |

**Guardianes nuevos (dinero y datos personales), con su «al revés»:** nadie lee la tarifa con un 0 de reserva; quien cierra una cita de Auto u Hogar guarda su total; mover la hora pasa por una sola función.
**Comparación (BU):** Thumbtack (a la hora se reclama y se devuelve todo; si cancela el profesional, reembolso completo) y Housecall Pro (reasignar en la agenda, marcar cómo se pagó, recibo).
**Decisión que tomo mientras el fundador responde** (reversible): 60 minutos para «No llegó».
**Quién:** servidor y migraciones, Opus; pantallas, Sonnet; una ronda de dos miradas por subida, otro modelo. Pruebas en Auto, Hogar y Belleza.
**Costo estimado:** A, 4 a 5 horas y 9 a 10 %; B, 5 a 7 horas y 11 a 13 % de los tokens de una semana. Migraciones: 0579, 0581 y 0582 (A), 0583 (B).
**No entra:** D3, S6, S7, S8, S10 y las demás categorías con licencia vencida (H-1).
