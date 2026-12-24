# Hogar H-7 · Mi casa — plan de una página (23 dic)

Carril HOGAR 2, migraciones 0840-0849, rama `claude/carril-hogar2`. Mismo modelo que «Mis vehículos» de Auto (mandato D), para no inventar otra forma.

**Comparado (BU):** [Thumbtack](https://www.thumbtack.com/guide/content/the-biggest-product-update-in-our-history) (perfil de la casa con sus equipos; recordatorios de una vez o que se
repiten) y [Centriq](https://intercom.help/centriq/en/articles/1235530-getting-started-with-centriq-build-your-home-inventory) (cada equipo con su garantía y sus tareas; recibos guardados). Se toma: la casa se
llena sola con lo que se hace en ella, y cada equipo trae sus fechas. De Angi no encontramos una página que confirme algo igual.

## Lo que hay y lo que falta
- Hay: `user_homes` (tipo, cuartos, año, calefacción, calentador, cómo entrar), que se llena desde la reserva; cada cita de Hogar guarda `details.casa.id`; y, desde H-3, `operation_warranties`.
- Falta: una pantalla de la casa, sus equipos, su historial con recibos, sus garantías vivas y sus recordatorios.

## Reglas (cada una es una prueba)
| # | Regla |
|---|---|
| 1 | Todo es de la persona: cada consulta lleva `user_id`. El negocio nunca ve equipos, notas ni recordatorios; solo su cita, como hoy |
| 2 | El historial sale de las citas de esa casa, sin copiarlas. Cada fila abre su cita, con su recibo |
| 3 | Garantía viva = la copia de la cita, contada desde que se terminó el trabajo. Una visita de regreso no la alarga. Sin garantía escrita no se dice nada |
| 4 | Un equipo lleva tipo (lista cerrada), marca y modelo opcionales, año y hasta cuándo tiene garantía de fábrica. Sin número de serie: no hace falta y es un dato más que cuidar |
| 5 | Un recordatorio avisa una vez por ciclo, a hora de su ciudad: Ya lo hice, En 2 semanas, No me avises. Aplazar no lo repite |
| 6 | Cada cuánto se recuerda cada cosa es dato (tabla), no código, y siempre lo confirma la persona: nada se crea solo |
| 7 | Quitar no borra: apaga sus recordatorios en la misma transacción. Topes: 10 casas, 40 equipos y 300 apuntes por casa |
| 8 | Al borrar la cuenta se vacían las notas y se apagan los recordatorios; se exporta todo; al fusionar cuentas, se mueve |
| 9 | Los recordatorios se apagan en Mi cuenta › Avisos, como los del vehículo |

## Base
| Migración | Qué |
|---|---|
| 0840 | `home_equipment_kinds` (tipos y cada cuánto se revisan, ES/EN) · `home_equipment` · `home_services` («Lo hice yo», con costo y equipo opcionales) |
| 0841 | `home_reminders` (como `vehicle_reminders`, sin millas) y su interruptor de avisos |

El historial no pide índice nuevo: se busca dentro de las citas de la persona (`operations_user_idx`), que son pocas.

## Archivos
Míos y nuevos: `lib/mi-casa.ts`, `lib/recordatorios-casa.ts`, `cuenta/casas/**`, `pruebas/e2e/mi-casa*.cjs`, guardián `casaSoloSuya` con su «al revés», ayuda ES/EN.
Con una línea: `cuenta/Marco.tsx` (menú), `lib/barrido.ts`, `lib/avisos.ts`, `mapa-de-datos.json`, `lib/datos/*`, y el 360 de la persona. **De Auto y no los abro:** `lib/visitas*`, `lib/citas*`, `lib/oficios*`: agregar y editar la
casa sigue usando su función (`guardarCasa`). No cambia ninguna columna de `user_homes`.

## Piezas
1. Base y `lib/mi-casa.ts` (Opus, revisada en dos miradas) · 2. Pantallas · 3. Recordatorios y avisos · 4. Mapa de datos, 360, guardián, ayuda y capturas. Costo: 10 % de los tokens de la semana, 4 a 5 días (los del plan aprobado).
