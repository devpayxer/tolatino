# DoorDash: el equipo decide qué pasó (plan de una página)

23 dic 2026 · Carril Comida 2 · Encargo de la coordinación, antes de encender DoorDash. Dinero: lo revisa otro modelo antes y después.

## Qué falta hoy
- DoorDash recoge el pedido y no lo entrega. `lib/drive-despacho.ts` lo deja «a soporte» y dice «lo resuelve el equipo: perdido o culpa del cliente».
- Las tres funciones que lo resuelven existen (`lib/drive-staff.ts`: `cerrarDriveStaff`, `creditoDoorDashStaff`, `devolverCulpaDoorDashStaff`), pero ninguna pantalla las llama.
- Cerrar el dinero no termina el pedido: uno de comida se quedaría «en camino».

## Con quién se compara
- **DoorDash (portal de comercios) y Uber Eats:** cada pedido con problema tiene su motivo, quién paga y cuánto; lo que falla quien reparte no se le descuenta al negocio. Se toma: el motivo decide quién paga, y se ve antes de confirmar.
- **Drive (DoorDash para comercios):** el crédito se pide a su soporte y llega con una referencia. Se toma: el crédito se anota con su referencia, una sola vez.

## Lo que ve el equipo (Super Admin › Transacciones › DoorDash, el detalle de la entrega)
1. **Resolver** (recogida, sin entregar y sin cierre): elige «DoorDash la perdió» o «Fue por el cliente» y escribe el motivo. Antes de confirmar ve quién paga qué, con el monto que da el servidor.
2. **Devolver por culpa de DoorDash** (entregada y cerrada): monto y motivo. Lo pone To'Latino; al negocio no le baja.
3. **Anotar crédito de DoorDash** (cualquier entrega cerrada): monto y referencia.
4. En la ficha: cómo se cerró, lo devuelto, lo acreditado y lo que falta por reclamar.

## Reglas (cada una es una prueba)
Revisado el 23 dic por otro modelo contra el código; lo que encontró ya está aquí.

**Quién y cuándo**
1. Solo con «Transacciones › aprobar» y la ciudad de la entrega en su rol. Nadie actúa sobre un pedido suyo o de un negocio suyo, en ninguna de las tres acciones.
2. Con una disputa viva, ninguna de las tres: lo resuelve la disputa.
3. Se resuelve solo la última entrega del pedido, recogida, terminada sin entregar, sin cierre y sin otra viva. La acción acepta dos respuestas y ninguna más.

**La decisión manda**
4. La decisión se guarda primero, en una transacción con la entrega y el pedido bloqueados: el pedido pasa a `done` con `status_detail` `dd_perdido` o `dd_cliente`, sin tocar su etapa (no es «Entregado»), con su auditoría. No es «cancelado»: así los barridos que devuelven cancelados no le quitan el dinero al negocio.
5. El cobro y el cierre obedecen esa decisión. Dos personas con respuestas distintas: gana una y a la otra se le dice cómo quedó.
6. Un barrido termina lo que quede a medias: decidido sin cierre, o cierre con devolución que no se llegó a pedir. No depende de un botón.
7. Una entrega ya recogida nunca se vuelve a pedir a DoorDash ni la cierra sola el sistema como cancelada. Mientras está en soporte, el negocio no la marca entregada ni le pone repartidor. «Recogida» cuenta desde cualquier paso desde «recogió», desde el aviso de DoorDash o desde la hora que da al leerla (0861).
8. Un encargo con fecha también se puede resolver (la base hoy pide prueba de entrega para terminarlo).

**El dinero**
9. «La perdió»: el cliente recupera todo lo que queda, también lo de más que aceptó en Mercados; el negocio cobra su comida y To'Latino lo absorbe. «Por el cliente»: no se devuelve nada. Las cuentas son las de `planCierre`.
10. Mercados: primero se cobra lo real y se vuelve a leer el cobro; si queda algo retenido, no se cierra.
11. Si el monto que vio cambió, no se hace nada y se le enseña el nuevo.
12. Devolver: `centavosDeTexto`, hasta lo que queda del cobro. La devolución y lo que absorbe To'Latino se anotan juntos. Dos toques, o repetir tras un fallo, devuelven una vez.
13. Crédito: la referencia vale una vez en todo To'Latino, sin distinguir mayúsculas. Repetida igual: «ya estaba». Con otro monto o en otra entrega: se rechaza y se dice cuál la tiene.
14. Un aviso al cliente y uno al negocio, una vez. Un pedido perdido no pide reseña ni cuenta como gasto, venta entregada o recompensa.

## Piezas
| Pieza | Archivos | Cuándo |
|---|---|---|
| A0. Lo que hay que arreglar antes (regla 7) | `lib/drive-despacho.ts` | ya |
| A. Motor | `lib/drive-culpas.ts` (nuevo), `lib/drive-dinero.ts`, `lib/drive-staff.ts`, `lib/drive-admin.ts`; migración 0858 (regla 8) | con A0 |
| B. Pantalla y acciones | `app/admin/DriveAdmin.tsx`, `app/admin/acciones-drive.ts` | ya |
| C. Guardián con su «al revés» y prueba sobre la base | `guardianes/fragmentos/`, `pruebas/` | con A |
| D. Avisos, lo que leen el cliente y el negocio, y los contadores (regla 14); el negocio en soporte (regla 7) | `lib/avisos*`, `cuenta/pedidos`, `lib/pedidos.ts`, `lib/mi-cuenta.ts`, `lib/resenas.ts` | con la C-1 de Productos |
| E. Ayuda ES/EN, capturas en teléfono y computadora | `docs/ayuda/admin-doordash-respaldo.md` | con B |

DoorDash no se enciende sin la pieza D: sin ella el cliente leería «Entregado» en un pedido perdido.

Costo estimado: 2 días, alrededor del 5 % de los tokens de la semana (subió con la revisión).
