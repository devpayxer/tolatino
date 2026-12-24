# Relevo del carril Fiestas · 24 dic
Rama `claude/carril-fiestas`. En pausa por orden de la coordinadora: se vuelve si Integración manda una roja de aquí, o cuando se dé el turno. Fiestas sigue APAGADA.

## Hecho y entregado (Paquete 6: dinero y datos)
| Commit | Qué |
|---|---|
| `6c12e673` | FI-1a P1: política de cancelar y verdad del depósito |
| `0339e03f` | P2: el día de la fiesta |
| `1593b99e` | P3: el equipo cancela o cierra |
| `060fb39d` | Función común de Productos para comparar lo que la persona vio |
| `b7e83b85` | S-46, S-48, S-59, CAT-2, CAT-10 |
| `84566f1d` | S-62 y P4: lo personal se borra a los 30 días |
| `d3c5e48d` | Plan de P5 (solo el documento) |

## Falta
- **P5, adelantar la devolución cuando al negocio no le alcanza: es condición para encender Fiestas.** Espera P-3 y «lo vivo» 2 de Productos en `main`. Plan: `fiestas-fi1a-p5.md`. Antes: ver en el modo de prueba de Stripe el código de «sin saldo» y si deja revertir después.
- FI-1b y de FI-2 a FI-10, en serie (`fiestas-completa.md`). Ninguno empezado.
- Enganches que esperan a otros en `main`: S-42 y las funciones comunes de topes y plazos (Auto); el interruptor del depósito por estado, `c20de1105` (País); la lista de inflables, dron, licor y pirotecnia con su fuente se le manda a País al abrir FI-2.
- `lib/frenar.ts` (Planes, `claude/carril-planes` `32b12c70d`, va al Paquete 6): única entrada para frenar por seguridad un negocio; según Planes, las reservas de fiestas ya entran por ahí. Un cobro nuevo que no pase por `operations` se suma en `lib/frenar-negocio.ts` y en `sinTerminar`, con el candado del negocio primero. Al juntar, comprobar su orden de candados contra el de aquí (`fiesta:<negocio>:<día>` y luego la fila) y frenar con una fiesta pendiente y otra confirmada.
- Ya se puede enganchar (Auto, `main` `8374bb4de`): `VE_LA_NOTA_FECHA` en `lib/lugar-pedido.ts` para la nota en `fiestaPanel` (S-42), `tope_persona` (0720) y `plazo_negocio` (0596–0599, `lib/plazo-negocio.ts`). Los plazos de `pedirFecha` siguen en `POR_RELOJ`: los cambia Auto en su segunda subida; si se tocan antes desde aquí, avisarle y quitar su línea. `negocio_llega` (0730) todavía no está.
- Texto por arreglar en `FiestaEstado.tsx`: el acuerdo dice «después, el depósito se queda con el negocio» aunque la fiesta no tenga depósito (lo vio País). Con su prueba, al reabrir esa pantalla.
- Aviso que sobra en `FiestaEstado.tsx`: si el negocio cancela con la hoja del cliente abierta, la pantalla se pone al día pero arriba sigue «Esta fiesta ya cambió. Actualiza la pantalla.» (lo vio Revisión, CAT-2; menor).

## Revisado en pantalla por Revisión (24 dic, base recién sembrada)
Bien: S-62 por los dos caminos, precio y depósito que suben con el formulario abierto, días del paquete, paquete que deja de estar publicado, CAT-2 y CAT-10. No probó: precio que baja, «Otra hora» con paquete no publicado, dos acciones a la vez, ni P4.

Con la copia del 5b (`6e17a2421`, solo hasta P3) vio dos fallos que ya tienen arreglo: FIE-1 (la hoja seguía diciendo «es gratis»), en `b7e83b85` y `84566f1d`; FIE-2 (textos de depósito en un negocio que no lo pide), en `8bbad7222` de País, que en esta rama no está. Repetir los dos cuando estén juntos en `main`.

## Sin probar
Las pruebas automáticas sobre base recién sembrada (`limpia.sh`), el CI, y la junta con otros carriles. El guardián `loQueCuelgaClasificado` no está en esta rama: `fiesta_dia` ya está clasificada en `mapa-de-datos.json`, pero aquí no se pudo correr.
Tras construir la app solo se partió una línea de `fiestaCliente` en dos, sin cambio de lógica.

## Al juntar
- `soltarOtroMonto`: vale la de Cursos (`9b94c6d2d`). Cursos ya tiene `1593b99e` y le sumó el permiso «Cobros» a `cancelarFechaNegocio` y `fiestaCancelarNeg`: quedan las dos cosas.
- País choca en `panel/Fiestas.tsx` y `lib/fiestas-publico.ts`: quedan sus líneas y las de aquí; en `pedirFecha`, la suya va antes de `montoVisto` y de retener.
- `mapa-de-datos.json`: se suman las filas de Pendientes (`10657ba5f`) y se corre `node scripts/datos/mapa.mjs`. `cms-cadenas-e2.json`: `node scripts/cms/extraer.mjs`. `pruebas/reparto.json` no se sube desde aquí.
- País `8bbad7222`: añade `soltarSinDeposito` en `pedirFecha`, justo después de calcular `dep`. Complementa el bloque de «otro depósito» de aquí (que cubre dep > 0): se quedan los dos. También toca textos de `n/[id]/Fiesta.tsx` y `fiesta/Booking.tsx`.

## Para retomar
`bash pruebas/servir/servir.sh completo` levanta base y app en :3100. Pruebas: `fi1a-{politica,dia,equipo,visto,cancelar,datos}`, `fie4v`, `fiestas-sin-cambios` (estas dos nunca a la vez). Al revés: `alrevesFiestasDia`, `alrevesMontoQueVio`. Siguiente migración: 0907. Letras: HF propuesta a Integración; siguiente, HG.
