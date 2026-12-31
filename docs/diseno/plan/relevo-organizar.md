# Relevo de la sesión que organiza (31 dic 2026, 07:45 UTC)

_Lo lee la sesión que organiza al empezar o tras un `/clear`. El repo es público: aquí no hay datos privados, llaves ni huecos de seguridad; eso va en los mensajes y en el documento privado del fundador._

## Tu trabajo
Hablas con el fundador (español sencillo, corto, una pregunta a la vez; trabaja desde el teléfono), repartes a otras sesiones, revisas y anotas sus decisiones en `docs/DECISIONES.md`. Casi no programas. Rama `claude/vibrant-franklin-krutwa` (solo empujar ahí, sin forzar; nunca a `main` ni `pruebas` a mano).
Al empezar: este relevo, las filas LP a MP de DECISIONES y las notificaciones pendientes. Solo si hace falta: `cliente-nuevo.md`, `panel-nuevo.md`, `comida-pedidos-con-fecha.md`, `docs/VELOCIDAD.md`.
- **El modelo aprobado manda (MJ, MK):** nada nuevo que aprobar, textos palabra por palabra; las funciones de hoy no se pierden. Le molesta el gasto de tokens.
- **Cada tarea grande, en sesión nueva (MP).** Los carriles de hoy solo cierran lo suyo.
- Las sesiones se encuentran con `list_sessions` (`children: true`, por título) y se les escribe con `send_message`. Mensajes solo si cambian lo que el otro hace. Desde aquí no se puede compactar otra sesión.
- Si es una sesión nueva y no un `/clear`: avisar a los carriles vivos de la dirección nueva.

## Dónde estamos
- Sandbox = `main` = `pruebas` = 758a81ba2, 936 migraciones. Corrida de `main` 52919821875 en curso a las 07:33; Productos avisa si cae.
- **Panel nuevo encendido solo en el sandbox** (`panel.limpio`, MM). El fundador lo vio y lo ve bien; sus ajustes, al final y en una tanda (MO): no preguntárselos antes. Es el paquete 1 de 4 (menú, Inicio y Pedidos); las demás pantallas tienen el estilo nuevo con el orden de antes, y él lo sabe.
- `cliente.limpio` apagado. Se enciende en el sandbox después de la 21 y de que él lo pruebe navegando.
- Siguiente libre: fila **MQ**, migración **1474** (1480 a 1519 son de Comida), número **S-156**. Los da esta sesión.

## Quién lleva qué
| Carril (título en la lista) | Rama | Estado y qué se espera |
|---|---|---|
| Cliente nuevo · sección 1 | `claude/carril-cliente` | CERRADA en ef77d4558. Quieta hasta que salga la 21. Relevo: `cliente-nuevo-seccion-1.md` |
| Cliente nuevo · A (2 y 5) | `claude/carril-cliente-negocio` | 930c343f2 tiene el SÍ (07:55, capturas vistas). Solo falta un commit aparte: las fechas de los plazos con el mes en letras (`lib/plazo-txt.ts`). Con su commit final, dárselo a Integración: no hace falta que una ef77d4558; choca con Cliente B en `n/[id]/presupuestos/limpio/Vistas.tsx` y en `cms-cadenas-e2.json` |
| Cliente nuevo · B (3, luego 6) | `claude/carril-cliente-pedidos` | ac4b781b3 tiene el SÍ de pantallas y de Revisión con arreglos: dos frases de cobro, lectura de Sonnet, «al revés» repetidos sobre el commit final y ocho puntos (abajo). La 6 va en commits aparte y la 21 no la espera; después, «No ha llegado nadie» |
| Cliente nuevo · C (4 y 7) | `claude/carril-cliente-comunidad` | CERRADAS en 268b54324, con el SÍ de Sonnet al correo; dada a Integración (07:40). Quieta |
| Panel del negocio nuevo | `claude/carril-panel` | a55f30624 más el arreglo de la prueba `panel-menu-limpio` en iPhone SE (falla la prueba, no la app) y su corrida corta; va en la 21 |
| Integración | `claude/integracion` | la 20 (432f4b2a8: S-153, S-154, `garantia-se-reclama`; sin migraciones) en su completa 52926378669 desde las 07:49, acaba hacia las 09:15; en verde, la sube Integración |
| C-2b (es Autos y Hogar) | `claude/keen-mccarthy-tnz3yq` | S-155 para la 21: db436ccf9 NO va todavía; Revisión pidió un arreglo corto. Autos manda un solo mensaje con el commit final y los dos SÍ (Revisión y Sonnet), y entonces se le da a Integración. Relevo del carril: `relevo-autos-citas.md`. «No ha llegado nadie» listo en f75836673 (1472, solo servidor) para la 22. Con eso cierra |
| Productos | — | vigila la corrida de `main` |
| Comida 3 y 4 | `claude/carril-comida-3` | motores unidos en 39416983a, apagados y sin pantallas (sus dibujos no están aprobados); van en la 22 |
| Revisión, Servicios, Fogón | sus ramas | sin encargo; Revisión lee lo sensible |

**Los ocho puntos de Cliente B:** propina con «Nada» primero · cita terminada: no decir $0 si no consta el pago del resto · no prometer llegada mientras el negocio pueda contestar más tarde · «Hoy» y «Ayer» del mismo pedido en Pagos y Pedidos · llamar desde el chat · enlazar «Recuperar mi negocio» · foto del plato en pedidos y del negocio en avisos · captura del mapa «En camino». Las 10 notas informativas quedan fuera, como el modelo. Además lleva seis fallos que vio Cliente A en citas y viajes (enviados a las 07:55). La 6 (c4ceda221): permisos y datos SÍ; dinero, falta un arreglo en el plan de comida por semana (`MiPlan.tsx` y `lib/semana.ts`), que hace Cliente B.

## Paquetes, uno a la vez
- **20:** arriba. No espera a nadie.
- **21:** ef77d4558 (1), 268b54324 (4 y 7), las finales de 2 y 5 y de 3, el panel, S-155, y de esta rama las filas MN, MO y MP con las líneas de `CLAUDE.md` y `VELOCIDAD.md`. Integración ya tiene la 1 y las 4 y 7. Al unir: conservar e77f9df70 entero, regenerar `pruebas/reparto.json`, `node scripts/cms/extraer.mjs` si choca `cms-cadenas-e2.json`; el título de S-154 en la rama de Cliente C no pasa a `main`; `ayuda2i` depende de la hora (LAUNCH). Una verificación completa común (MG).
- **22:** Comida 3 y 4 y «No ha llegado nadie» (al unir, repetir `9tdinero` y `LoQueSobra`).
- Una completa tarda unos 75 min y no cruza 04:40–05:30 UTC. Un cambio del CI va solo. No se afloja, quita ni salta ninguna prueba ni guardián.

## Comparaciones modelo | construido
Panel https://claude.ai/artifact/EhLuNkm6PrN1YQJo2qoJWr · 1 https://claude.ai/artifact/5g8hkLrvy2t2Wqi6hQQz7J · 2 y 5 https://claude.ai/artifact/GQqbGwkSBHCKs3YQGGGxTC · 3 https://claude.ai/artifact/5LPqKQ9mUfnQK1HQkzQ7gc · 4 y 7 https://claude.ai/artifact/Vb3nNN3g14ncNMqMsAb3Z1
Modelos: cliente https://claude.ai/artifact/WBcdy1j41qLNk48giLP5wi · panel https://claude.ai/artifact/3BR39AuQctNYKqwFmyR7G4

## Lo que sigue
1. Cerrar 2 y 5, 3, 4 y 7, panel y S-155; dar los commits a Integración; sale la 21; el fundador prueba las pantallas del cliente navegando y se enciende `cliente.limpio` en el sandbox.
2. Avisarle cuando las siete que trabajan terminen (Cliente A, B y C, Autos y Hogar, Integración, Panel, Productos): ahí abre la sesión nueva de mandatos («Eres la que organiza, retoma»).
3. Paquete 22; paquetes 2 a 4 del panel; Belleza (KY, dos partes); recorrido final de Comida. Todo en sesiones nuevas.
4. Rojos que queden en la nocturna: archivo-oculto, entrada-panel, equipo-un-dia, vi4b, adm4y, ana4z, ayu4z, res4z.

## Lo que espera al fundador (de uno en uno, sin prisa)
Probar Fogón, pastel, comida por semana y camión · lista de 66 pantallas · pantallas de «No ha llegado nadie» y probar «Llamar» en su iPhone; la regla del depósito ya se le contó (REVISION) · correo del dominio y después la cuenta de Apple.

Curso a 3 pagos: es un pago cada 30 días, así que el último puede caer después de terminar el curso (regla de hoy, sin cambiar); contárselo sin prisa.

## Decidido con la opción segura en Comida 3 y 4: se le cuenta con las pantallas
- Catering y chef: en el plan gratis un evento cuenta al pedirse y se descuenta si no se acepta · cancelar tarde una visita ya cobrada pierde solo el % de depósito acordado · 24 h para pagar con otra tarjeta si el resto no pasa · con el resto pagado no hay cambios · se pide a un negocio a la vez, hasta 3 abiertas · la propuesta vale 5 días · propina después, hasta 7 días.
- Mesa con QR: se paga al final · una cuenta sin pagar no deja pedir de nuevo en ese negocio hasta que se cierre · un resto de menos de $0.50 se perdona.
- Pedir para otra persona: no se le escribe, y sus datos se borran a los 30 días de cerrado el pedido.
- Cash App: hecha y apagada; no se enciende sin probarla con la cuenta real de Stripe y si sirve con el reparto al negocio.
