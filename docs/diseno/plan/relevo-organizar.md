# Relevo de la sesión que organiza (1 ene 2027, 17:00 UTC)

_Lo lee la sesión que organiza al empezar o tras un `/clear`. El repo es público: aquí no hay datos privados, llaves ni huecos de seguridad; eso va en los mensajes y en el documento privado del fundador._

## Tu trabajo
Hablas con el fundador (español sencillo, corto, una pregunta a la vez; trabaja desde el teléfono), repartes a otras sesiones, revisas y anotas sus decisiones en `docs/DECISIONES.md`. Casi no programas. Rama `claude/magical-wright-5j9zs8`, desde el 1 ene; sale de `main` y trae los documentos de la anterior, `claude/vibrant-franklin-krutwa`, que ya no se usa (solo empujar ahí, sin forzar; nunca a `main` ni `pruebas` a mano).
Al empezar: este relevo, las filas LP a MS de DECISIONES y las notificaciones pendientes. Solo si hace falta: `cliente-nuevo.md`, `panel-nuevo.md`, `comida-pedidos-con-fecha.md`, `docs/VELOCIDAD.md`.
- **El modelo aprobado manda (MJ, MK):** nada nuevo que aprobar, textos palabra por palabra; las funciones de hoy no se pierden. Le molesta el gasto de tokens.
- **Cada tarea grande, en sesión nueva (MP).** Los carriles de hoy solo cierran lo suyo.
- Las sesiones se encuentran con `list_sessions` (`children: true`, por título) y se les escribe con `send_message`. Mensajes solo si cambian lo que el otro hace. Desde aquí no se puede compactar otra sesión.
- Si es una sesión nueva y no un `/clear`: avisar a los carriles vivos de la dirección nueva.

## Dónde estamos
- Sandbox = `main` = `pruebas` = 8a1231b5d (la 23), 959 migraciones, servido a las 12:22 UTC del 1 ene. Su corrida de main, 53135316762, en verde. Integración libre, esperando la 24. Nocturna 53167650803: ROJA, solo en los anchos 375, 834 y 1024 (nueve pruebas); la arregla la sesión «Nocturna roja» en `claude/carril-nocturna-anchos`, para el paquete 25. La anterior, 53113886390, en verde. Mientras no vuelva el verde, nada se deja para la noche (CE).
- **Panel nuevo encendido solo en el sandbox** (`panel.limpio`, MM). El fundador lo vio y lo ve bien; sus ajustes, al final y en una tanda (MO): no preguntárselos antes. Es el paquete 1 de 4 (menú, Inicio y Pedidos); las demás pantallas tienen el estilo nuevo con el orden de antes, y él lo sabe.
- **`cliente.limpio` ENCENDIDO solo en el sandbox (MQ).** El fundador lo está mirando. Ya pidió y tiene: velocidad («Ha mejorado» tras las fotos; la 23 lo acelera más) y el logo de siempre (MS). Lo que no le guste lo manda con captura: va a la 24.
- Siguiente libre: fila **OB**, migración **1532** (1528 a 1531, la hora de cada ciudad; 1524 a 1527, conectar el panel; 1513 a 1519, ayuda de Comida; 1520 a 1523, conectar 1 y 1b), número **S-158**. Los da esta sesión.

## Quién lleva qué
| Carril (título en la lista) | Rama | Estado y qué se espera |
|---|---|---|
| Cliente nuevo · sección 1 | `claude/carril-cliente` | CERRADA en ef77d4558. Quieta hasta que salga la 21. Relevo: `cliente-nuevo-seccion-1.md` |
| Cliente nuevo · A (2 y 5) | `claude/carril-cliente-negocio` | CERRADAS en 605b1e0f7, dada a Integración (09:16). Quieta |
| Cliente nuevo · B (3, luego 6) | `claude/carril-cliente-pedidos` | CERRADAS la 3 y la 6 en 259c49f05 (SÍ de Revisión y de Sonnet), dadas a Integración (11:05). Quieta: «No ha llegado nadie» (sus pantallas) va en sesión nueva. Capturas de la 6: https://claude.ai/artifact/LsSSkFUREcHhPcLsUZks8q |
| Cliente nuevo · C (4 y 7) | `claude/carril-cliente-comunidad` | CERRADAS en 268b54324, con el SÍ de Sonnet al correo; dada a Integración (07:40). Quieta |
| Panel del negocio nuevo | `claude/carril-panel` | CERRADO: cdd93ebb6 para la 21, prueba verde en Safari (52936634850); Integración ya lo tiene. Quieta |
| Integración | `claude/integracion` | la 22 y la 23, SERVIDAS. Libre; espera lo que entre en la 24 |
| C-2b (es Autos y Hogar) | `claude/keen-mccarthy-tnz3yq` | S-155 lista en 930c820fb (solo ese commit, los dos SÍ), dada a Integración para la 21 (08:50). CERRADA. Relevo del carril: `relevo-autos-citas.md`. «No ha llegado nadie» listo en f75836673 (1472, solo servidor) para la 22. Con eso cierra |
| Velocidad de la app nueva | `claude/carril-velocidad` | CERRADA: servida en la 23 |
| Productos | — | vigila la corrida de `main` |
| Ayuda de Comida, motor (NA, NG, NN) | `claude/carril-comida-ayuda` | sesión nueva del 1 ene; migraciones 1513 a 1519; primero su plan de una página, revisado antes de construir; nace apagado |
| Comida 3 y 4 | `claude/carril-comida-3`, `claude/carril-comida-4` | SERVIDAS en la 22 y la 23, apagadas y sin pantallas (sus dibujos no están aprobados). CERRADAS |
| Revisión, Servicios, Fogón | sus ramas | sin encargo; Revisión lee lo sensible |
| Comida: conectar 1 y 1b | `claude/carril-comida-conectar` | sesión nueva del 1 ene (Sonnet; lo sensible, Opus con revisión); plan 6845069 con mi sí: entrega A (pantallas) y luego B (cuatro motores); migraciones 1520 a 1523. Después: la 2 (panel) en otra sesión, al cerrar «Nocturna roja» |
| Comida: conectar el panel (2 y 1b negocio) | `claude/carril-comida-panel` | sesión nueva del 2 ene, a la vez que la del cliente; plan aprobado (5669f09), ~2,6 días y ~27 %; migraciones 1524 a 1527 |
| La hora de cada ciudad (OA) | `claude/carril-hora-ciudad` | sesión nueva del 2 ene: plan aprobado (d287631), 8 tandas, ~2 días; al final, los archivos que hoy tocan los demás carriles |
| Nocturna roja | `claude/carril-nocturna-anchos` | nueve pruebas en los anchos 375, 834 y 1024; va en la 25 |

## Paquetes, uno a la vez
- **20:** servida.
- **21:** ef77d4558 (1), 268b54324 (4 y 7), las finales de 2 y 5 y de 3, el panel, S-155, y de esta rama las filas MN, MO y MP con las líneas de `CLAUDE.md` y `VELOCIDAD.md`. Integración ya tiene la 1 y las 4 y 7. Al unir: conservar e77f9df70 entero, regenerar `pruebas/reparto.json`, `node scripts/cms/extraer.mjs` si choca `cms-cadenas-e2.json`; el título de S-154 en la rama de Cliente C no pasa a `main`; `ayuda2i` depende de la hora (LAUNCH). Una verificación completa común (MG).
- **Hecho el 31 dic (sandbox = 249f6475a, 23:40 UTC):** el 500 de `/negocios` y Buscar, las fotos de Inicio a su medida (de 15 a 0,9 MB) y el logo del sitio (MS). Sigue la 22 (montada encima por Integración; sale con main en verde: 53055988955). Lo demás de velocidad y de fotos, en LAUNCH (→ 23). `hoy-sin-datos` es la quinta prueba que no pasa con el interruptor encendido (→ 23).
- **22:** SERVIDA el 1 ene a las 07:25 UTC (d1ef521d7, 957 migraciones): Comida 3 y 4, apagadas, y «No ha llegado nadie».
- **23:** SERVIDA el 1 ene a las 12:22 UTC (8a1231b5d): velocidad, S-156 y S-157. Medido en el sandbox a las 12:30, ya sin la carga del despliegue, dos o más tomas: Fiestas 0,22–0,36 s, Transporte 0,19–0,25, Negocios 0,17–0,24, Doctores 0,16–0,19, Buscar 0,16–0,24 (ayer, 0,5–1,8). Justo tras publicar sale más lento: medir pasados unos minutos. Falta contar `business_owner_dudas` por motivo: desde fuera no se puede; va con su lista en el Super Admin (LAUNCH).
- **24:** carril «Paquete 24», rama `claude/carril-paquete-24` (sale de la rama de la que organiza, así que lleva también estos documentos). Lleva los ajustes del fundador a las pantallas del cliente, las cinco pruebas del interruptor, las fechas de los avisos y las dos demos que no cargan (LAUNCH).
- NY: antes de la completa, aquí solo lo necesario (~35 min); y recorrido como persona antes de entregar pantallas.
- Una completa tarda unos 75 min y no cruza 04:40–05:30 UTC. Un cambio del CI va solo. No se afloja, quita ni salta ninguna prueba ni guardián.

- **Ajustes del 1 ene (MT):** la flecha de volver y la cabecera siempre visible (OK a las capturas, MX: se extiende a todas las pantallas del cliente); carril `claude/carril-volver-cabecera`, va en la 24.

## Comparaciones modelo | construido
Panel https://claude.ai/artifact/EhLuNkm6PrN1YQJo2qoJWr · 1 https://claude.ai/artifact/5g8hkLrvy2t2Wqi6hQQz7J · 2 y 5 https://claude.ai/artifact/GQqbGwkSBHCKs3YQGGGxTC · 3 https://claude.ai/artifact/5LPqKQ9mUfnQK1HQkzQ7gc · 4 y 7 https://claude.ai/artifact/Vb3nNN3g14ncNMqMsAb3Z1
Modelos: cliente https://claude.ai/artifact/WBcdy1j41qLNk48giLP5wi · panel https://claude.ai/artifact/3BR39AuQctNYKqwFmyR7G4

## Lo que sigue
1. La 24: el carril la prepara, Integración la verifica y la sube.
2. Pantallas de Comida, partes 4 y 3 (MU): carril `claude/carril-comida-pantallas`, primero los dibujos por tandas con el OK del fundador; conectarlas, en sesión nueva (tanda 1 aprobada, MV: se conecta cuando entregue `carril-volver-cabecera`, que toca las mismas pantallas; tanda 2, el negocio, aprobada, MY: al conectarla cambia el permiso de Clientes, Opus con revisión de otro modelo; tanda 1b, el pedido en camino, recoger y entregado, aprobada, NM, se conecta con la 1; 1c, la ayuda, aprobada, NN; devolución al instante aprobada, NA: motor en sesión propia, Opus con plan antes, tras el OK al dibujo). Después, recorrido final de Comida.
   Mobbin conectado (NE; uso en HERRAMIENTAS). Mesa QR aprobada (NO); su motor va en sesión propia después de la ayuda.
   **DG, repetido por el fundador el 2 ene: es para TODO Estados Unidos.** Ninguna pregunta, texto ni encargo se escribe solo para Pennsylvania; lo que cambia por estado es un dato, y lo nuevo usa la hora de la ciudad del negocio, no una escrita a mano (LAUNCH, hora del Este: bloquea encender una ciudad fuera de esa hora).
   **NZ: catering, chef, barra y mesa QR, después de empezar Belleza y antes de abrir.** Preguntas para contador (C-23 a C-25) y abogado (A-73) escritas en `docs/legal/`; el fundador recibió el 2 ene los dos mensajes para mandar.
   **NL: solo Comida hasta cerrarla**, después una por una. El orden único está en `docs/diseno/plan/comida-cierre.md` (su sección 3, decidida entera: NU, NV y NW).
   **Inventarios (NI, NJ, NK):** todos los procesos de las dos mejores apps por categoría, cliente y panel, contra lo nuestro; orden y estado en `docs/diseno/referencia/inventarios-indice.md`. Máximo 3 ayudantes a la vez; no se cierra una categoría con un proceso sin hacer o sin decisión.
   Recorridos enteros para copiar (NF): `docs/diseno/referencia/recorridos-comida.md`, `-belleza.md`, `-tiendas.md`. Lo marcado «nuevo» o CAMBIA REGLA se pregunta de uno en uno (ya decididos: NG, recoger antes de cancelar; NH, pedido en la pantalla bloqueada, al terminar las pantallas de Comida). Las demás categorías, antes de dibujar cada una. No hallado en Mobbin: escoger los platos que faltan (sirven las capturas del fundador, MZ), Toast, y la ficha de clienta del salón.
   Ideas de las grandes apps ya escritas (NC): `docs/diseno/referencia/ideas-grandes-apps-comida.md` y `-belleza.md`. Ya decidido: tarjeta guardada en la mesa (ND; cambia el motor, es dinero). Por decidir, de una en una: monto propio al dividir (Q4); subir personas pasado el plazo (C11, C12); en Belleza, apartar unos minutos la hora al avisar en la lista de espera, y plazo para marcar «No llegó».
3. Belleza (KY, dos partes) y paquetes 2 a 4 del panel (con los ajustes de MO en una tanda). Cada uno en sesión nueva.

## Lo que espera al fundador (de uno en uno, sin prisa)
Probar Fogón, pastel, comida por semana y camión · lista de 66 pantallas · pantallas de «No ha llegado nadie» y probar «Llamar» en su iPhone; la regla del depósito ya se le contó (REVISION) · correo del dominio y después la cuenta de Apple.

Curso a 3 pagos: es un pago cada 30 días, así que el último puede caer después de terminar el curso (regla de hoy, sin cambiar); contárselo sin prisa.
- **Al vender un negocio, ¿los clientes y sus notas pasan al dueño nuevo?** (se le pregunta con las pantallas de Comida 4; todo está apagado). La fila VIII dice que la historia de clientes se queda con el negocio; Comida 4 (1511) enseña solo los del dueño de hoy, y por prudencia tampoco enseña las notas. Nada se borra: se cambia en un sitio según lo que diga. El dinero no entra en la pregunta: es de cada dueño (KB, 3). La misma respuesta vale para el archivo de datos del negocio. S-156 (migración 1474) y S-157 (1475): las lleva Comida 4 y van en la 23, no en la 22; el detalle, en los mensajes y en el documento privado.
- **Evento de Comida cuyo resto nunca se pudo intentar cobrar** (el negocio perdió su cuenta de cobro; se le pregunta con las pantallas de Comida 3, apagado): hoy se cancela solo a su hora y vuelve todo, depósito incluido, aunque el negocio ya haya cocinado. Recomendado: avisar al negocio y al equipo unas horas antes y cancelar solo como último paso. Comida 3 va en la 22 con 7d17dc39a.

## Lo que el diseño nuevo no dibuja (hallado en el paquete 24, 1 ene; LV: quitar algo necesita el OK del fundador)
Hoy en el barrio: la etiqueta del tipo, «1/3» y la pestaña «Conversación» (teléfono). Novedades de la ficha: «quedan N h». Muro: «Fijada». Ajustes: la nota «SOLO EN LA APP». Apartados: «Cómo llegar» y «Ver el negocio» ya no salen en la lista (sí al abrir el apartado). El fundador dijo que vuelvan (NX): los pone la sesión «Detalles del cliente» (`claude/carril-detalles-25`), con lo de la línea siguiente, para el paquete 25.
Para el paquete 25: el «99+» de la campana tapa el icono; los demás avisos con fecha en números (`reservas`, `mesa-garantia`, `mesa-espera`, `total-escrito`, `ayuda-compra`, `canales/barrido`, `chofer`, `evt-liquidacion`, `evt-admin`, `comision-aviso`, y el historial de la cita); un negocio de cajas dice «incluye lo que dice cada viaje».

## Decidido con la opción segura en Comida 3 y 4: se le cuenta con las pantallas
- Catering y chef: en el plan gratis un evento cuenta al pedirse y se descuenta si no se acepta · cancelar tarde una visita ya cobrada pierde solo el % de depósito acordado · 24 h para pagar con otra tarjeta si el resto no pasa · con el resto pagado no hay cambios · se pide a un negocio a la vez, hasta 3 abiertas · la propuesta vale 5 días · propina después, hasta 7 días.
- Motor de la ayuda: antes de la pieza 1 va un commit suelto (427ecf4, en `claude/carril-comida-ayuda`), primero en el paquete 25; su sesión lo está terminando y manda el sha final. El detalle, solo en el chat.
- Eventos de Comida: tanda 4 (cliente, `Kq4MeB3GwCJu3hXxceovEh`) enseñada el 1 ene con tres reglas (60 min si no llega, «Van en camino» con botón, «No incluye» opcional), APROBADA (NP). Tanda 5 (negocio, `VUYkp2DemgSyyWwcbm7QPA`) APROBADA (NQ) con dos cosas más, ya dibujadas y revisadas (6f7410101): el cupo se ocupa al aceptar y pagar; una propuesta mandada vale hasta su fecha aunque el día se llene, y el negocio la puede retirar (dibujado, 01734fd31). Lo pedido: tope de eventos por día y días que no trabaja (recomendado sí, sin calendario), y copiar una propuesta anterior antes de abrir (sí). Tanda 6 (Super Admin, `BZ5TCmEPG4KW4GCGGPe5d7`) APROBADA (NR), con dos reglas: el equipo puede pausar los eventos de un negocio (recomendado sí) y, si cancela To'Latino, se dice así (sí). Se enseñan 4, luego 5, luego 6. La 1d la dibuja session_01CAVQoeysXJtciVYzenZeNu en `claude/carril-comida-1d` (cliente y después negocio). Cliente ya dibujada (`XXwtaUPV7ktVNPGnU82UKE`) y revisada, con sus cuatro ajustes hechos y repasados (8fcca98, 64 casos); APROBADA (NS). Reglas para el fundador: 10 segundos para volver y, si cierra la app, se envía; cambiar la dirección solo si el envío cuesta igual o menos; el enlace compartido sin mapa; si se acaba un plato nunca paga más, tiene 10 minutos y puede cancelar todo sin costo; recuperar la cuenta espera 24 horas con aviso al número de antes; el chat de quien lo lleva se traduce solo. Negocio ya dibujada (`6UbD6Mz1u8PniiMYWA3YE9`, 19403a417) y revisada, con sus tres ajustes hechos y repasados (67 casos); APROBADA (NT). Todos los dibujos de Comida están aprobados. Las tandas 1b y 1c llevan el pedido #1056 con $3.60 de propina en vez de $5.22: se iguala cuando haya que abrirlas. Reglas para el fundador: la pausa automática viene prendida (2 seguidos, 30 minutos); la llamada con voz, después de abrir (servicio de voz y abogado); los descuentos propios son de Pro, con tope, sin aprobarlos uno por uno; la misma comisión por el enlace; el estado de cuenta lo ve quien tenga Cobros y Stripe solo quien es dueño; el contador revisa el texto del 1099-K.
- Ayuda de Comida (`claude/carril-comida-ayuda`, plan 2976c3b): dicho SÍ el 1 ene a sus seis piezas y a lo propuesto en «Por confirmar». Debe entregar primero un arreglo suelto (sube antes que el resto) y, al final, el ejemplo de cuánto cuesta a To'Latino pasar a recoger algo ya cobrado. Queda fuera quien ya nació con DoorDash fijado.
- Mesa con QR: se paga al final · una cuenta sin pagar no deja pedir de nuevo en ese negocio hasta que se cierre · un resto de menos de $0.50 se perdona.
- Pedir para otra persona: no se le escribe, y sus datos se borran a los 30 días de cerrado el pedido.
- Cash App: hecha y apagada; no se enciende sin probarla con la cuenta real de Stripe y si sirve con el reparto al negocio.
- Cierre de Comida (`comida.cierre`, apagada): un pedido que sigue en cocina justo antes de las 4 AM y va a estar listo después cae en el cierre del día siguiente; el de esa noche no lo avisa. Hallado el 1 ene; decidir con las pantallas de Comida 3 y 4.
