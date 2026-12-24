# Relevo · Dinero de citas de Hogar y Auto (24 dic)

Todo lo de aquí está en tres commits. No uses la punta de `claude/carril-iglesias-noche`: usa los commits.

| Commit | Qué trae | Migraciones | Estado el 24 dic |
|---|---|---|---|
| `35ad729fc` | S-109, S-103, HGR-10, 14, 20, 21, 22, 40 y 41 | 0770, 0772 | Unido por Auto |
| `972216460` (sobre `76d1b9020`; reemplaza a `d2041b088`) | HGR-42, AUT-88, HGR-26 y S-124: el equipo devuelve cualquier cobro de una cita | 0774 | Entregado a Integración |
| `8896f236d` (encima de `972216460`) | SOP-1: un monto que no salió se puede corregir y nunca se dice devuelto | No trae | Entregado a Integración, para el 7 |

## Reglas que quedan
- **Una sola puerta** para devolver: `apps/web/lib/cobros.ts`. En una cita se reparte entre todos sus cobros, con el tope de lo que queda.
- **Un solo orden de candados:** el candado de la cita, los cobros por id y después la fila de la cita. Lo cuida el guardián `devolverDiceLoQueQueda`.
- **Excepción:** `visitaSinMarcar` (planes) toma la visita antes que el cobro. Si choca con una devolución, la vuelta siguiente lo termina; lo prueba `vivo-cierre`.
- **Un intento que no salió no traba la hoja:** el servidor contesta `otra` y la hoja pide otra llave. Una llave cerrada no se cambia (lo impide la base).
- **Se dice devuelto solo lo hecho.** Lo que va en camino se dice aparte.

## Pruebas
`tx-devolver-queda` (pantalla, teléfono y computadora), `devolver-lo-justo` (dos a la vez y el aviso del banco), `vivo-cierre` (planes). «Al revés»: `alreves9k`.

## Qué falta
1. Repetir la revisión de Hogar en pantalla cuando esté todo unido, con las etapas y el alta encendidas. Incluye HGR-4, 5, 12 y 24, GUA-2 y S-88. La lista está en `revision-hogar.md`.
2. Los menores se los mandó este carril a Revisión, que arma la lista de LAUNCH.
3. Vida Nocturna: comprobar que el aviso `noche_nollego` diga claro «Si sí fuiste, dilo aquí», con su botón.
