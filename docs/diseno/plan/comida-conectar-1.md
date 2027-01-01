# Comida: conectar las tandas 1 y 1b, lado del cliente (1 ene 2027). Aprobado por la que organiza

Dibujos: `claude/carril-comida-pantallas`, `docs/diseno/entrega/comida-pantallas/` (33 + 46 casos del cliente). Todo va en la vista `cliente.limpio`, ES/EN, teléfono y computadora; la vista de hoy no cambia. Comparación (BU): la de los dibujos (DoorDash, Uber Eats, Toast, Careem, Talabat).

**Comprobado:** el motor de Comida 4 (migraciones 1500 a 1512) está en lo servido y sus interruptores nacen en `false`. Nadie llama todavía a `dejarPropina`, `repetirPedido`, `carterasDe` ni `recibeDelCliente`. Rutas bajo `apps/web`; `app/` = `app/(app)/`.

## A. El motor ya lo da: falta pantalla y acción
| Casos | Lo alimenta | Falta |
|---|---|---|
| propina-recoger | `lib/pedir.ts:810-819`, `:249` (`comida.propina_recoger`) | pantalla; al recoger nada marcado (hoy `Pagar.tsx:135` marca 18 %) |
| propina-despues, -recogido, -banco, -devuelta; calificar-banco | `lib/propina-despues.ts:38`, `:48` (`comida.propina_despues`, 7 días) | acción y pantalla; pasar de 15/18/20 % a +$1/+$2/+$5/otra (NM) |
| otra-llenar, -pagar, -vivo, -alcohol, -doordash, -borrado; para-otra, recoger-otra | `lib/pedir.ts:21-37`, `:808`, `:828`; `lib/recibe-otra.ts:50` (`comida.otra_persona`) | campos al pagar, avisos y ficha en el pedido |
| envio-cerca, -minimo, -fuera, -cambio, -precios | `lib/tramos-envio.ts:25`, `lib/pedir.ts:246`, `:398`, `:520`, `:845` (`comida.tramos_envio`) | la hoja de precios (`dlv.tramos` llega y nadie lo pinta) |
| envio-direcciones | **no hay** millas, envío ni mínimo por dirección guardada (`app/n/[id]/pagar/page.tsx:36`) | calcularlo en el servidor (solo lectura) |
| cartera-escoger, -android, -apple, -cash, -otro-dia | `lib/pagos/carteras.ts:22`, `:32`; `lib/pedir.ts:856` (`pagos.*`) | botones oficiales de cada marca en el navegador; se prueba con el simulador (Stripe real: N-4) |
| repetir-lista, -cambios, -nada, -cerrado | `lib/repetir-pedido.ts:19` (`comida.repetir`) | acción, vista nueva de Pedidos (`app/cuenta/pedidos/Pedidos.tsx`). No dice cuándo abre: no sale |
| hora-llenas, -hoy-no, -pagar, -se-lleno | `lib/tope-franja.ts:33-44`, `lib/pedir.ts:389-393`, `:846-851` (`comida.tope_franja`) | devolver las horas llenas marcadas; `Pagar.tsx` debe reenviar `listo` (hoy, con el tope prendido, «lo antes posible» no pasaría) |
| recibo, -pagar, -chico | `lib/pedir.ts` `pedidoDe`, `lib/linea-pedido.ts:56` (`comida.cobro_completo`) | propina de después y cartera en el recibo y el correo. «Pequeño» ya está |
| esperando, cocina, asignado, camino, -mapa, -cerca, -tarde, llego, entregado, sin-senal, sin-mapa, sin-conexion, sin-pedido | `lib/pedir.ts:996-1084`, `app/_ruta/MapaVivo.tsx:18`, `lib/ruta.ts:171-206`, `lib/pedido-tarde.ts` | hoja que sube y baja, pasos con hora, «a tiempo / con retraso». «Cerca» se calcula con la distancia; sin trazo de ruta, minutos ni punto del local |
| otra-hora, alergia, alcohol, efectivo, fallo, fallo-sin, fallo-tarde, doordash, doordash-no | `app/pedido/[num]/limpio/Vista.tsx`, `acciones.ts:20-76`, `lib/drive-cliente.ts:83` | solo reordenar a como se dibujó |
| recoger-cocina, -listo, -ensena, recogido | `pedidoDe` + `pickup_note` | pantalla |

También se arregla: «Volver a pedir» pierde hoy las libras (`app/pedido/[num]/Pedido.tsx:298`). Se conserva todo lo de hoy (LV): escribir y llamar al negocio, recibo, Ayuda, cancelar, encargos, fechas, alcohol, camión y Fogón.

## B. Motor nuevo (sensible: Opus, revisión de otro modelo, guardián y «al revés», apagado)
1. **Propina mientras viene** (propina-camino, -sumada, calificar-sumada): apuntar, cambiar, quitar, cobrar al entregar.
2. **Ubicación de quien recoge** (recoger-permiso, -voy, -web, -para, -no, -llegue, -temprano): solo la última posición; se borra al recoger, cancelar o parar; el negocio recibe minutos, nunca el punto. Apagada hasta que el panel la enseñe.
3. **Escribir o llamar a quien lo llevó hasta 1 h después** (NM 3).
4. **Calificar a quien lo llevó** (calificar, -doordash, repartidor-nuevo): estrellas, motivos fijos, sale una vez, promedio desde 5.

## C. Aprobado, falta motor: no sale en este mandato (sin hueco ni botón apagado)
foto-bolsa (permisos y retención) · apartamento e indicaciones con el pedido hecho (van con la 1d) · «Ya lo tengo» y «Ya lo recogí» (que el cliente cierre el pedido cobra dinero; plan aparte) · hora de apertura al repetir · envío en el correo distinto del dibujo.

## Fuera (queda el sitio)
Ayuda y pasar a recoger (1c) · mesa · eventos · 1d (10 s para volver, plato agotado, compartir, cambiar dirección, chat traducido) · los 10 casos del negocio (sesión del panel).

## Orden (en serie: comparten `pedir.ts`, `Pagar.tsx` y `Pedido.tsx`)
1 pagar (envío, horas, recibo) → 2 dinero y datos al pagar (propina al recoger, otra persona, carteras) → 3 Pedidos y volver a pedir → 4 el pedido (camino, fallos, recoger sin ubicación) → 5 después de entregar (propina) → 6 motores B1 a B4. **Dos entregas, cada una con su sha, su verificación y su revisión de dos miradas:** A = piezas 1 a 5; después B = pieza 6.

## Piezas
Tres salen dibujadas y aprobadas en 1b y no existen: hoja que sube y baja, pasos con icono y hora, etiquetas del mapa. Van a `packages/ui`, copiadas del dibujo. Nada más nuevo.

## Costo (estimado por comparación, sin medición)
A: 2 días, ~16 % de la semana. B: 1,5 días, ~14 %. Verificación y revisión: 0,5 día, ~5 %. **Total: ~4 días, ~35 %.** Sin B: ~2,5 días, ~20 %. Migraciones: previstas 1520 a 1523 (aviso antes de usar cada una).
