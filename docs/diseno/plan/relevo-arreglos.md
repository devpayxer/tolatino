# Relevo · Carril ARREGLOS (24 dic 2026)

Rama `claude/carril-arreglos`. Todo está entregado a Integración; nada a medias. Migraciones usadas del rango 1120–1139: 1120 y 1123 a 1132.

| Pieza | Qué queda hecho | Prueba |
|---|---|---|
| CTA-2 | Borrar la cuenta con un negocio, y pasarlo a otra persona | `borrar-y-pasar`, `traspaso-regla` |
| S-45, S-47, S-84 | Seguridad (el detalle, en el documento privado) | `retenido-se-conserva`, `video-retenido`, `papel-retenido`, `archivo-oculto`, `video-oculto` |
| COM-22 | Aviso a quien escribió la reseña cuando el negocio responde | `resena-respuesta-aviso` |
| AUT-60 | Los avisos al negocio abren su pantalla del panel | `avisos-abren` |
| AUT-73 | La ayuda dice que la respuesta a una reseña se edita | (documento) |

## Pendiente de otros
- **Integración:** regenerar `pruebas/reparto.json`; hasta entonces `repartoAsignado` sale en rojo y los «al revés» terminan con código 1.
- **Cuando S-97 esté en `main`:** una sola lista de categorías con aviso neutro (hoy también la llevan `resenas.ts`, `partes-cierre.ts` y `negocio-se-fue.ts`).

## Al retomar
- `rev2g` necesita que ninguna otra prueba deje reseñas visibles en Sabor Dominicano: la ficha del Admin enseña las 8 más nuevas.
- Un «al revés» cambia archivos del árbol mientras corre: no a la vez que una prueba de punta a punta en el mismo worktree.
