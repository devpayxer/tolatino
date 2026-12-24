# Carril TIENDAS · relevo (24 dic 2026, 11:35 UTC)

Rama `claude/carril-tiendas`. En pausa por la decisión JV (primero Autos, Comida, Hogar y Belleza, más seguridad y dinero). El plan
(`tiendas-completa.md`, decisión FL) no cambia. Tiendas sigue APAGADA.

## Dónde está cada mandato
| Mandato | Estado |
|---|---|
| TIE-0 | Piezas 1, 2 y S3 hechas (hasta `748d0049`). **Falta lo que espera a «lo vivo» 2 de Productos en `main`** (abajo) |
| TIE-1 | Hecho (`cd418584`) y ayuda de dinero (`806103711`). En Integración, Paquete 6 |
| TIE-1b · cita | Hecha (`6098b68d3`, `432387e0b`). En Integración, Paquete 6 |
| TIE-1b · por libra | **Sin construir.** Plan abajo; espera la función de pesar de Productos |
| TIE-2 en adelante | Sin abrir |

En la rama, `repartoAsignado` sale en rojo: seis pruebas nuevas sin asignar. Se arregla al regenerar `pruebas/reparto.json` en la junta.
Sin correr: la batería entera y los 9 dispositivos.

## TIE-0: sigue cuando «lo vivo» 2 esté en `main`
- **S4 y D4: hechos** (`lib/apartado-soltar.ts`, `app/panel/SoltarApartado.tsx`, `soltarApartadoEquipo`; guardián `apartadoSoltado`, «al revés» de 22 casos, pruebas
  `tie0-soltar` y `tie0-soltar-ui`). **Falta antes de unirlos:** montarlos sobre S-82 de Productos (`lib/devolucion-sola.ts`): `seDebe` dentro de la transacción en vez de
  `anotarDevolucionPago`, `saldar` en vez de `mover`, `dicho` después del aviso. Su guardián `ningunaSalidaSoloAvisa` lo pide. Productos avisa con el commit.
- El equipo de To'Latino cancela apartados, no encargos con fecha.
- **S8: hecho** (`lib/sin-recoger.ts`, migraciones 0930 y 0931, `apartado_para()`; guardián `sinRecoger`, «al revés» de 12 casos, pruebas `tie0-recoger` y `tie0-recoger-ui`).
  No toca `apartados.ts`, `layaway.ts` ni `encargos.ts`. Comparado con Best Buy (guarda 5 días y devuelve solo) y Walmart (unos 7 días, según guías de terceros): de ellos, el plazo a la
  vista; distinto a propósito: aquí nada se cancela solo (regla aprobada). Si el equipo resuelve la alerta «para guardarlo más tiempo», no vuelve a salir sola.
  El guardián `repartoAsignado` queda rojo en esta rama (7 pruebas nuevas sin parte): lo regenera quien une, como está acordado.
- **D1: hecho** por Productos (A-2); comprobado en todos sus sitios el 24 dic: ningún texto de Tiendas promete ya que en la caja se paga justo ese precio.
- Los tres `stage <> 'on_the_way'` pasan a `is distinct from`.
- «Otra talla» tiene que mirar «Agotado» (`lib/apartados.ts`, ~626-650 y ~721). Pedido a Productos el 24 dic, que tiene el archivo abierto.
- Después: cerrar TIE-0 y mirar la ficha con CAT-1, que toca `FichaNueva.tsx`.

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
