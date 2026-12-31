# Relevo de la sesión que organiza (30 dic 2026)

_Para la sesión nueva que organiza. El repo es público: aquí no hay datos privados, llaves ni huecos de seguridad; eso va en el mensaje con que se abre la sesión y en el documento privado del fundador._

## Tu trabajo
Hablas con el fundador (español sencillo, respuestas cortas, una pregunta a la vez), repartes, revisas, dibujas lo que falta y anotas sus decisiones en `docs/DECISIONES.md`. Casi no programas. Trabaja en `claude/vibrant-franklin-krutwa` (solo empujar ahí, sin forzar; nunca a `main` ni `pruebas` a mano).
Lee: `CLAUDE.md`, las filas LP a MN de DECISIONES, `docs/VELOCIDAD.md`, `docs/diseno/plan/cliente-nuevo.md`, `panel-nuevo.md`, `comida-pedidos-con-fecha.md`.

## Quién construye qué
| Carril | Rama | Qué lleva |
|---|---|---|
| Cliente | `claude/carril-cliente` | sección 1 (Inicio, Negocios, lista, Buscar) y la base |
| Cliente A | `claude/carril-cliente-negocio` | sección 2 (página del negocio); después la 5 (tiendas, autos, casas) |
| Cliente B | `claude/carril-cliente-pedidos` | sección 3 (pagar, pedidos, citas, cuenta), 6 (presupuestos, Fogón) y después noche, privado, fiesta, insc y mandao con sus ayudas |
| Cliente C | `claude/carril-cliente-comunidad` | sección 4 (Comunidad y Eventos); después la 7 (El Compa, ayuda, publicar) |
| Comida 3 | `claude/carril-comida-3` | catering, chef, barra sin alcohol, mesa con QR (MH); migraciones 1480 a 1499 |
| Comida 4 | `claude/carril-comida-4` | pedir y cocinar mejor, carteras, informes y recorrido final (MH); 1500 a 1519 |
| Integración | `claude/integracion` | junta y sube los paquetes con la herramienta; el 19 está servido (05e4b89e8, 936 migraciones); después la 20 (rol de la app en las pruebas), sola, y la 21 (secciones 1 a 4 y retoques del panel) |
| Autos y Hogar (session_01CAVQodp2AEAVLcdfbh3G7d) | `claude/keen-mccarthy-tnz3yq` | «No ha llegado nadie» tras «Llegué», solo servidor: listo en f75836673 (firmado por Sonnet, Revisión y País; sin CI). Usa la 1472; la 1473 queda libre. Va en la 22, sin esperar la pantalla de Cliente B. Por contar al fundador: la regla del depósito (REVISION) y las cinco pantallas. Ojo: si el equipo da por resuelta la alerta de una visita parada tras «Sí estuve», el depósito se queda con el negocio (la alerta lo advierte) |
| Servicios, Revisión, Panel, Fogón | sus ramas | esperan encargo; Revisión lee lo sensible |

## Reglas de reparto en vuelo
- Motores de Comida 3 y 4 terminados, apagados y sin pantallas: unidos en `claude/carril-comida-3` (`39416983a`), migraciones 1480 a 1510, sin CI todavía. Son el paquete 22, después del 21.
- Las pantallas de Comida 3 y 4 están paradas: sus dibujos no están aprobados (MJ). Cuando él las pida, van sobre la pantalla de pagar nueva.
- Varias secciones apagadas comparten una verificación completa (MG). Una completa tarda ~75 min y no cruza 04:40–05:30 UTC. Solo una subida a la vez.
- `cliente.limpio` sigue apagado. `panel.limpio` se enciende solo en el sandbox (MM); en producción, apagado hasta su OK.
  Lo enciende e77f9df70 al servirse. Su completa 52872581052 falló solo en dos pruebas ajenas (`panel-guarda`, `semana-motor`); Integración las arregla y repasa. El fundador dijo que espera: avisarle al servirse, con Sabor Dominicano y capturas. Los retoques y los minutos al aceptar (claude/carril-panel a55f30624, SÍ de Revisión y lectura de otro modelo, capturas comparadas) van en la 21.
- Los carriles escriben solo al cerrar algo, si algo falla de verdad o si falta una decisión.
- **Ahorro de tokens (pedido del fundador, 31 dic):** desde aquí no se puede compactar otra sesión. Al cerrar un carril su mandato: deja su relevo escrito y empujado, y lo siguiente se da a una sesión NUEVA con encargo corto, no a la vieja. No se corta un carril a mitad de una pieza. Mensajes entre sesiones: solo si cambian lo que el otro hace. Al encenderse el panel, el fundador abre una sesión nueva para organizar («Eres la que organiza, retoma»): avisar a los carriles vivos de la dirección nueva.
- **Encendido del panel (31 dic, 03:52 UTC):** 52887590244 salió con una roja, `puerta-aparato-fuera`: era la prueba (un código de 4 cifras chocaba con otro número), sin fuga; reproducido y con su «al revés» según Integración. El repaso sale a las 05:30 UTC, solo y por delante de la 20; acabaría hacia las 07:00. Si la herramienta no admite el repaso, Integración avisa antes de lanzar otra completa.
- **Cliente C, secciones 4 y 7:** e1c199b23 en `claude/carril-cliente-comunidad`, comparadas por quien organiza (47 pantallas, https://claude.ai/artifact/Vb3nNN3g14ncNMqMsAb3Z1): SÍ con seis retoques pedidos y un arreglo de datos personales en commit aparte, S-154 (detalle en el mensaje a Cliente C, no aquí; lo lee Revisión). A Integración se le da el commit cuando vuelvan los dos. Al unir: regenerar `pruebas/reparto.json`; `ayuda2i` depende de la hora (LAUNCH); Cliente B debe tres «al revés». Se le pidió también admitir el tema «Me siento en riesgo», que el modelo trae.
- **Nocturna 52877535568 (roja, sobre 05e4b89e8), repartida:** `panel-menu-limpio` (iPad, iPhone SE): era la prueba, arreglada en a55f30624; en iPhone falta confirmarlo con una corrida corta del CI que lanza Panel tras el repaso; `s99-delicado` → es S-153, lo aplica Autos con el parche de Revisión y va en la 21 (detalle solo en los mensajes); `pat003` → Cliente C; `semana-motor` ya arreglada, sube con el encendido.
- **Sección 1 (Cliente): CERRADA en ef77d4558** (`claude/carril-cliente`), con el SÍ de quien organiza; va en la 21, falta dárselo a Integración junto con las demás secciones. Su relevo (rojas con el interruptor encendido, qué mirar al unir y al servir, el mapa con sus calles) está en `docs/diseno/plan/cliente-nuevo-seccion-1.md`. Al unir: conservar e77f9df70 entero, regenerar el reparto y `node scripts/cms/extraer.mjs` si choca `cms-cadenas-e2.json`.
- **S-153 (9cd2ba8b2, firmado, en la rama de Autos: se toma solo ese commit; ya lo tiene Integración) y S-154 (`claude/s154`, Cliente C):** van en la 20 si llegan firmados antes de las 06:50 UTC; si no, en la 21. Anotados en el documento privado del fundador.
- **S-155 (datos personales, solo hacia dentro del equipo):** lo hace Autos, lo lee Revisión, va en la 21. Con eso Autos cierra.
- Siguiente libre: migración 1474 (con 1480 a 1519 repartidas), fila MQ, número S-156. Los da esta sesión.
- No se afloja, quita ni salta ninguna prueba ni guardián. Un cambio del CI va solo.

## Lo que sigue
1. Panel: encenderlo en el sandbox con el bloque de `contenido.sql` (MM), comprobarlo servido y decirle qué mirar. Cinco detalles los lleva el carril Panel. «Dejar de recibir nuevos»: aprobado (MN).
2. Cerrar secciones 1 a 4 del cliente (la 1, 67583b32a, comparada el 31 dic: SÍ, es la misma pantalla; quedan cinco retoques cortos y después sus pruebas; la 7 tiene el SÍ de Revisión y le faltan lectura de otro modelo y capturas), con «dibujo y construido» juntos, Revisión de lo sensible y una completa común.
3. Repartir los rojos que queden en la nocturna: archivo-oculto, entrada-panel, equipo-un-dia, vi4b, adm4y, ana4z, ayu4z, res4z.
4. Paquetes 2 a 4 del panel; luego Belleza (KY, dos partes).
5. Que Comida enseñe su recorrido final entero.

## Lo que espera al fundador (uno a la vez)
probar Fogón, pastel, comida por semana y camión en el sandbox · entrar al panel por el botón nuevo · lista de 66 pantallas · correo del dominio y después la cuenta de Apple.

## Decidido con la opción segura en Comida 3 y 4, se le cuenta con los dibujos
- Catering y chef: en el plan gratis un evento cuenta al pedirse y se descuenta si no se acepta · cancelar tarde una visita ya cobrada pierde solo el % de depósito acordado.
- Mesa con QR: una cuenta sin pagar no deja pedir de nuevo en ese negocio hasta que se cierre · un resto de menos de $0.50 se perdona.
- Pedir para otra persona: no se le escribe, y sus datos se borran a los 30 días de cerrado el pedido.
- Cash App: hecha y apagada; no se enciende sin probarla con la cuenta real de Stripe.
24 h para pagar con otra tarjeta si el resto no pasa · con el resto ya pagado no hay cambios · se pide a un negocio a la vez, hasta 3 abiertas · la propuesta vale 5 días · la mesa paga al final · quien se va sin pagar no abre otra cuenta ahí hasta resolverlo · los datos de «otra persona» se borran a los 30 días · propina después, hasta 7 días · Cash App, solo si sirve con el reparto al negocio.

## Al 31 dic, 06:45 UTC
- **Secciones 2 y 5 (página del negocio), 72384991a:** comparadas con el modelo (26 de 66 comparaciones): SÍ con nueve retoques y siete casos por ver, ya pedidos a su carril. Se queda el filtro por estrellas; salen el
  contador de vecinos y la frase del cumpleaños. Al cerrar une ef77d4558 (sección 1). Comparación: https://claude.ai/artifact/GQqbGwkSBHCKs3YQGGGxTC. Falta su commit final para la 21.
- **Paquete 20:** Integración ya le sumó `garantia-se-reclama` (fallaba los días 31, era la prueba) y S-153. S-154 está listo y firmado: 1d2e28e69, se toma con cherry-pick; Integración lo tiene.
- **«Me siento en riesgo»** (Cliente C): va, lo trae el modelo (MJ). Le falta el arreglo del tope diario de casos, firma de Sonnet y lectura corta de Revisión.
- **ENCENDIDO SERVIDO (07:11 UTC, 758a81ba2, 936 migraciones, salud ok, main = pruebas):** `panel.limpio` se enciende con `contenido.sql`; el despliegue terminó sin avisos. No se leyó el interruptor en el sandbox
  (detrás de Access): lo confirma el fundador al entrar, o en Super Admin > Sistema > Interruptores. Ya se le dijo qué mirar (Pedro, Sabor Dominicano). Si ve el panel viejo, alguien lo tocó antes a mano: se enciende ahí.
- **La 20** (5e83d7932, con S-153, S-154 y `garantia-se-reclama`): sale hacia las 07:45 UTC si las fechas acaban en verde. La prueba del menú en iPhone SE la arregla Panel y va en la 21; la 20 no la espera.
- **Sección 3 (Cliente B, ac4b781b3):** SÍ de Revisión con dos frases de cobro por corregir; falta lectura de Sonnet, tres «al revés» y su comparación con el modelo.
- **Al empezar la sesión nueva:** avisar a los carriles vivos de la dirección nueva.
- **Sección 3, comparada con el modelo (25 de 92 pares, https://claude.ai/artifact/5LPqKQ9mUfnQK1HQkzQ7gc):** SÍ con ocho puntos pedidos a Cliente B (propina «Nada», el dinero de la cita terminada, horas que se contradicen, «Hoy»/«Ayer»
  en Pagos, llamar en el chat, fotos, mapa) y los «al revés» repetidos sobre el commit final. Las 10 notas informativas quedan fuera, como el modelo. La sección 6 va en commits aparte; la 21 no la espera.
- **Secciones 4 y 7: CERRADAS en c54aa9a85** (`claude/carril-cliente-comunidad`), con el SÍ de quien organiza tras mirar las capturas cambiadas de teléfono. Dadas a Integración para la 21 junto con la sección 1 (ef77d4558).
  Falta que Revisión lea el cambio del correo de ese commit. Para la 21 siguen abiertas: 2 y 5, 3 y la prueba de Panel. Las sesiones de Cliente y Cliente C quedan quietas hasta que salga la 21.
- **Panel nuevo: el fundador lo recorrió y lo ve bien (MO, 31 dic).** Sus ajustes los dará al final, en una tanda; no preguntárselos antes. La fila MO va a `main` con la 21.
- Cliente C añade el asunto al correo que entra en un caso abierto (lo pidió Revisión) con lectura de Sonnet: su punta nueva sustituye a c54aa9a85 en la 21; avisar a Integración.
- **Cambio de sesión (fundador, 31 dic):** abre la sesión nueva de mandatos cuando terminen las que trabajan (Cliente A, B y C, Autos y Hogar, Integración, Panel, Productos). Quien organiza le avisa en ese momento, con este relevo al día; la sesión nueva avisa su dirección a los carriles que sigan vivos.
- **MP (31 dic): cada tarea grande, en sesión nueva.** Los carriles de hoy solo cierran lo suyo; paquetes 2 a 4 del panel, Belleza y lo demás nacen en sesiones nuevas. MO y MP, con la línea de CLAUDE.md y la de VELOCIDAD, van a `main` con la 21.
