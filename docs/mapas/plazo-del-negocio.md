# Mapa · el plazo que tiene un negocio para contestar

**Una sola cuenta:** `plazo_negocio` (migración `0596_plazo_del_negocio.sql`). Ninguna pantalla ni motor suma horas por su lado. Plan y reglas: `docs/diseno/plan/plazo-del-negocio.md`.

```sql
plazo_negocio(p_biz text, p_desde timestamptz, p_min int, p_tope timestamptz default null, p_piso timestamptz default null, p_despierto boolean default false)
returns table (vence timestamptz, abre timestamptz, abiertos_min int, con_horario boolean)   -- siempre UNA fila
```
| Entra | Qué es |
|---|---|
| `p_desde` | desde cuándo se cuenta (casi siempre `now()`) |
| `p_min` | minutos con el local ABIERTO que tiene para contestar |
| `p_tope` | nunca después de aquí (la hora de la cita o la programada, y lo que vive la retención). **El tope manda.** Con dinero retenido o una hora fijada, pásalo siempre |
| `p_piso` | nunca antes de aquí: para los plazos de 24 y 48 h (`now()` + esas horas, con `p_min` = `plazo_min_abierto_h` × 60) |
| `p_despierto` | `true` = tampoco cuenta de 22:00 a 7:00, cuando los avisos al negocio callan. Es para citas; comida, mercado, mesas y noche: `false` |

| Sale | Qué es |
|---|---|
| `vence` | lo que se guarda en `respond_by`. Nunca nulo |
| `abre` | desde cuándo cuenta: `p_desde` si está abierto; si no, cuando abre. **Nulo** si no abre en 14 días |
| `abiertos_min` | minutos abiertos entre `p_desde` y `p_tope`: si son pocos, se le dice al cliente antes de enviar. Nulo sin tope |
| `con_horario` | `false` si el negocio nunca puso horario: cuenta por reloj |

Con el local abierto y tiempo de sobra antes de cerrar, da lo mismo que `now() + p_min`. Cuesta unos 10 ms: se llama al enviar, dentro del mismo `insert` y con el reloj de la base; nunca por fila de una lista.
Mira varios tramos, cruce de medianoche, `23:59` como medianoche, días especiales, feriados que marcó, temporada, cierre temporal (el día entero), «Cerrar por hoy» y cambio de hora.

## Las citas (pieza 1, 23 dic)
| Qué | Dónde |
|---|---|
| Los topes de una cita (una hora antes; media hora si se pide con menos de 90 min; 144 h desde que se envió) | `plazo_cita` y `cita_tope_envio` (0596). Las horas salen de `booking_policies.expires_h` y se guardan en `operations.answer_h`. Menos de 24: con el local abierto. 24 o más: de reloj desde que se pidió, y al menos `plazo_min_abierto_h` abierto |
| La puerta desde la app: enviar, cambiar, mover y leer | `apps/web/lib/plazo-negocio.ts` (`PLAZO_CITA`, `PLAZO_CAMBIO`, `CABE_MOVER`, `noCabeMover`, `plazoAntesDeEnviar`, `plazoDeSolicitud`, `plazoVisita`, `RESPUESTA_MIN`) |
| Mover la hora de una solicitud | `citas-salidas.ts › moverHora`: plazo nuevo con el tope del envío original; la vencida no vuelve. Con el local abierto, `answer_from` sigue donde estaba (ni tiempo de respuesta nuevo ni aviso «al abrir») |
| El plazo del cliente cuando el negocio propone otra hora | `citas-salidas.ts › abrirPropuesta`: 24 h de Configuración y, con el depósito retenido en una solicitud, nunca más de las 144 h del envío |
| Cancelar sin costo si se confirmó tarde | `citas-salidas.ts › CONFIRMO_TARDE` y `alCancelar` (`confirmo_tarde`): solo antes de la hora y si eligió esa hora antes de que empezara el plazo con costo |
| Cuántas solicitudes puede tener una persona | `tope_persona` (0720; 0721: un pedido de Comida aceptado cuenta hasta su hora, la programada o la de estar listo), por `tope-persona.ts › topePersona` y, en las citas, `citas-tope.ts › topeSolicitudes`: candado del negocio, candado de la persona y después las filas. Los números, en Configuración (`tope_persona_*`) |
| Si cambia el horario, se alarga | 0597: disparadores diferidos en `business_hours`, `special_hours` y `businesses` → `plazos_alargar`. Solo solicitudes de cita vivas que esperan al negocio; solo hacia adelante, y con las horas con que se envió cada una (`answer_h`) |

**Comida y encargos (C-4a, 24 dic):** `pedir.ts › crearPedido` pide el plazo dentro del `insert` (10 min abiertos; tope: `topeResponder`, la hora prometida menos camino y preparación, y nunca menos de 10 min abiertos) y guarda `answer_from`. Encargos: `PLAZO_HORAS`.
La pantalla de pagar pregunta con `plazoDelPedido` y el seguimiento lee `PedidoVista.plazo`; las dos lo dicen con `plazo-txt.ts › plazoPedidoFrase`. No se alarga si el horario cambia después. Prueba: `c4a-plazo.cjs`.

**Para la pantalla:** la acción `plazoDeCita(negocio, i, m, cambiar?)` (`n/[id]/acciones-cita.ts`) dice, antes de enviar, `{ hasta, abierto, abre, margen, poco, conHorario }`; sin `i` ni `m`, lo mismo para la ficha.
`citaVista(...).plazo` trae lo mismo de una solicitud ya enviada, y `chg.hasta` hasta cuándo contesta el cambio que pidió. Pruebas: `plazo-negocio.cjs` (la cuenta) y `plazo-citas.cjs` (por el servidor).

## La Ayuda y «No me atendieron» (pieza 2, 23 dic)
| Qué | Dónde |
|---|---|
| Hasta cuándo contesta el negocio: 24 h de reloj (`ayuda_negocio_h`) y al menos `plazo_min_abierto_h` abierto, con tope de 7 días | `plazo_ayuda` y `help_requests.respond_by` (0598) |
| Quién lo escribe | La base, al crear la solicitud y al ampliarla (`help_requests_plazo_nace` y `help_requests_plazo_amplia`). Ninguna pantalla ni acción lo calcula, y un cambio de horario no lo mueve |
| Leerlo desde la app | `plazo-negocio.ts`: `AYUDA_VENCE`, `AYUDA_VENCIDA`, `AYUDA_HORAS`. Sin plazo guardado, las horas de reloj de antes |
| «Pagaste en total», «Por pagar» y lo que se está cobrando de una cita cerrada de Auto o de Hogar | La cuenta, en `cita-recibo.ts › RECIBO_SQL` (la usan `estimados.ts`, `citas-flujo.ts` y `admin-tx.ts`); las palabras, en `pago-local.ts › reciboCitaTxt` y `montoEntrega` |

Pruebas: `plazo-ayuda.cjs` y `cita-pago-total.cjs`.

## Lo que se lee y el aviso al abrir
- Antes de enviar: `apps/web/app/(app)/pago/PlazoAntes.tsx` (pregunta `plazoDeCita`); las frases, `plazoFrase` en `lib/plazo-txt.ts`.
- Avisos al negocio con su hora y día: `venceDeAviso` (`lib/plazo-negocio.ts`) y `notif_templates.body_plazo` (0599), que es el texto que ve y edita el Super Admin; sin `vence` sale `body`.
- Aviso al abrir: `lib/citas-aviso-abrir.ts`, en el barrido como `citasAlAbrir`.
- Plazo que elige el negocio: `app/panel/plazo-chips.ts` y `lib/plazos-cita.ts`; el Super Admin lo ve en `N360Oper.tsx`.
- Prueba en el navegador: `pruebas/e2e/plazo-citas-ui.cjs`.

## El guardián
`guardianes/fragmentos/plazo-del-negocio.mjs` (`plazoDelNegocioCuentaAbierto`): todo lo que escribe `respond_by` pasa por la cuenta de la base. Lo que sigue por reloj está en `POR_RELOJ`, función por función, con
cuántas veces y por qué; quien arregla una la quita de ahí (si sobra, falla). Al revés: `pruebas/alreves/alrevesPlazoDelNegocio.cjs`.
