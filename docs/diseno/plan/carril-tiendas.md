# Carril TIENDAS · relevo de cierre (24 dic 2026)

Rama `claude/carril-tiendas`, ya junta con la de País (Paquete 6b, `2ff05ddb8`). El plan (`tiendas-completa.md`, decisión FL) no cambia. Tiendas sigue APAGADA.

## Dónde está cada mandato
| Mandato | Estado |
|---|---|
| TIE-0 | Hecho en esta rama, salvo lo que Productos lleva en S-82 (abajo) |
| TIE-1 | Hecho (`cd418584`, `806103711`) |
| TIE-1b · cita | Hecha (`6098b68d3`, `432387e0b`), ya en la rama de País |
| TIE-1b · por libra | **Sin construir.** Plan abajo; usa la función de pesar de Productos (`pesarUna`, `lib/pesar.ts`) |
| TIE-2 a TIE-6 | Sin abrir. Esperan C-3, MER-3a, MER-5, C-7c y C-3 |

## Lo que entrega esta rama
- **S4 y D4**: soltar un apartado ya confirmado, con motivo (tienda y equipo). El dinero va por `lib/devolucion-sola.ts`: `seDebe` en la transacción, `saldar` después, `dicho`
  tras el aviso. Si el aviso no llegó a quedar, `barrerSoltados` manda el mismo antes de «deudas». Guardián `apartadoSoltado`, «al revés» de 24 casos, pruebas `tie0-soltar` y `tie0-soltar-ui`. Cambia `apartados.ts` (2 líneas) y `layaway.ts`: Productos ya
  lleva esos mismos cambios en S-82, así que al unir S-82 manda su versión.
- **S8**: lo ya pagado que nadie recoge (`lib/sin-recoger.ts`, migraciones 0930 y 0931). Aviso el día y a los 3 días, los días de la tienda (30 de fábrica) y después la cola del equipo.
  Nada se cancela solo. Guardián `sinRecoger`, «al revés» de 12 casos, pruebas `tie0-recoger` y `tie0-recoger-ui`. Si el equipo resuelve la alerta para guardarlo más tiempo, no vuelve a salir sola.
- **Lo agotado se dice antes de enviar**: Guardados, la barra de la tienda y «Tu apartado» (prueba `tie0-agotado-ui`).
- **D1**: comprobado; ningún texto de Tiendas promete que en la caja se paga justo el precio que se ve.
- Fuera a propósito: el equipo no cancela encargos con fecha desde Transacciones (la tienda sí, desde su panel).

## Lo que falta para cerrar TIE-0
- De Productos (S-82): «Otra talla» respeta «Agotado» y los `on_the_way` sueltos. Lo confirmó el 24 dic. Al unir S-82, repetir `tie0-soltar`, `tie0-recoger`, `lay4r` y `apt4q`.
- Regenerar `pruebas/reparto.json` y volver a medir `reparto-alreves.json` (lo hace quien une).
- Sin correr: la batería entera, los 9 dispositivos y las pruebas nuevas sobre base recién sembrada.
- `permisos-negocio.ts`: la punta `2ff05ddb8` de País dejaba sin abrir el panel de todos los negocios. Aquí va un arreglo mínimo; al unir manda el de País.
- Rojos de guardianes que vienen de esa misma punta, no de Tiendas: `ningunaSalidaSoloAvisa` y `unaSolaCuentaDeLoDevuelto` (`frenar-negocio.ts`, `mercado.ts`, `partes-cierre.ts`).
- Mirar la ficha con CAT-1, que toca `FichaNueva.tsx`.

## TIE-1b · Lavandería por libra
**Flujo:** el cliente avisa que lleva ropa y ve la tarifa y el mínimo, sin total («se pesa en la tienda») → la tienda pesa con foto de la
balanza → el servidor calcula el mayor entre el mínimo y libras × la tarifa guardada al pedir, más su impuesto → el cliente ve libras, foto y total, y
dice que está bien → recién entonces se lava. Se paga en la tienda. Volver a pesar anula el OK.

**Acordado con Productos:** `pesarUna(c, {op, linea, lb, foto, actor, tope?})` sale de `lib/mercado.ts` en MER-0, encima de P-3, sin fecha; Productos manda
el commit. El OK guarda el total visto y la fecha, con la comparación de `montoVisto`. Es un apartado con marca, con el molde de los encargos
(`lib/apartados-encargo.ts`): las consultas de siempre excluyen la marca, no toca existencias, no vence por «no pasar a recoger» con la ropa en la tienda, y
nunca enseña un total de $0. Hasta ese commit no se abre `lib/mercado.ts`.

**Aviso de Productos (24 dic, 07:14 UTC; sin comprobar por este carril):** ya está en `claude/carril-comercio-mer0` @ `74be6a223`, todavía no en `main`. `pesarUna` vive en
`apps/web/lib/pesar.ts` y exige quién es el actor de la foto. El OK atado al total: `mirarYAprobar` y `aprobarPeso` en `lib/mercado.ts` (guardan `approved_total`; corregir
lo ya mandado anula el OK). Guardianes: `mercado-cobra-lo-visto` y `foto-puesta-una-vez`. «Lo vivo» 2 sigue fuera de `main`: Productos avisa. Al retomar, se
empieza cuando MER-0 esté en `main`.

### Si el cliente no contesta y la ropa ya está en la tienda
Recomendación:
1. El silencio nunca es un sí: no se lava ni se cobra.
2. Avisos al pesar, a las 2 h y a las 24 h, con el total y dos botones: «Está bien, laven» y «La recojo sin lavar».
3. A las 48 h pasa a «Esperando que la recojas»: ya no se puede lavar sin pesar otra vez, y la tienda ve el teléfono para llamar.
4. Se cierra cuando la tienda marca «Se la llevó». To'Latino no pone cargo por guardarla ni decide qué se hace con ropa abandonada: el plazo es del local,
   escrito donde el cliente lo vea antes de dejarla.
5. Los plazos de 2, 24 y 48 h son propuesta nuestra, no copia de nadie. El plazo de guarda y lo que se puede hacer después los revisa el abogado (Pensilvania).

### Si no acepta tras dos pesadas
Recomendación:
1. Primera vez: «Pésenla otra vez», con foto nueva. Una sola repetición pedida por el cliente.
2. Si tampoco acepta la segunda: se cierra «sin lavar», sin cobro ni cargo, y el cliente la recoge. No hay tercera pesada en la app.
3. La tienda puede bajar el total antes de cerrar, nunca subirlo sin otro OK.
4. Las dos pesadas quedan guardadas con foto, hora y quién pesó, para Soporte. No cuenta como «no llegó» ni como falta de nadie.

### Con quién se comparó, y qué no se pudo confirmar
- **Tide Cleaners** (términos de su plan de campus, vistos solo en el resumen de una búsqueda): dona lo que no se recoge en 120 días y puede retener la ropa
  con una cuenta vencida de 30 días. De ahí se toma que el plazo se diga por escrito. No se toma la retención: aquí no se lava sin OK, así que no hay deuda.
- **Poplin** (resumen de una búsqueda): precio por libra y mínimo por pedido a la vista. De ahí se toma enseñar los dos antes de dejar la ropa. No apareció qué hace si
  el cliente no contesta o discute el peso.
- Los términos de Poplin, Tide y Rinse **no se pudieron leer**: la red de este entorno no llega a esos sitios. Quien lo construya los lee antes (regla 4).

## Hallazgos que quedan
- Reseña de tienda: con una cita por reseñar, «vine sin pedir por la app» pregunta por la cita y esas respuestas no se guardan.
- Belleza (visto en el código, no en pantalla): Buscar y la ficha no miran la pausa de Servicios.
- Alta: en cambios y devoluciones, «0 días» y «sin contestar» se ven igual.
- **Hecho (24 dic):** lo agotado se dice antes de enviar en Guardados, en la barra de la tienda y en «Tu apartado» (`quedanDe`; prueba `tie0-agotado-ui`).
- «Alergias y dieta» sale en productos que no son comida; «Cantidad en stock» puede empezar en 0.

### Vistos por el Catálogo en pantalla, sin arreglar
- Ficha: la oferta sale en un artículo que ya no se vende.
- El carrito en plan, con el plan de pagos apagado, falla solo al final.
- «Pagaste $168» no dice que falta el impuesto.
- El panel dice «Cobrado» después de «No se pudo entregar».
- El Compa contesta «SIN RESPUESTA» en `no_paso`.
- `/panel/<tienda>/encargos` lleva a hoy.
- Con 23 tallas se guardan 20, sin aviso; el tope de 3 se dice al final.
- Textos: «ELIGE LA NÚMERO», «1 agotados», «6 se piden o apartan» cuenta los 21+, y español dentro del inglés.
