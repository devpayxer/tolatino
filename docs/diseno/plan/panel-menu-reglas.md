# Panel nuevo · el menú: quién ve qué (paquete 1)

Plan de una página para lo sensible del paquete 1 (`panel-nuevo.md`, DECISIONES LS, LT, LU). Todo detrás de `panel.limpio` (migración 1460, nace apagado). Apagado, nada de esto corre.

## Cómo se decide
1. **El menú lo arma el servidor** en un solo archivo, `apps/web/lib/panel-menu.ts › menuDelPanel(acc)`. Al navegador llega la lista ya recortada (`k`, dirección, número). La pantalla la pinta tal cual: no vuelve a preguntar por partes, por módulos ni por categoría.
2. Cada entrada declara **una** parte (tabla `ENTRADAS`), la misma que `page.tsx` exige para abrir esa dirección. Sin esa parte, la entrada no se agrega y su número **no se consulta**. **Única excepción: «Agregar función»**, que abre con cualquiera de tres (`cat`, `evt`, `page`): el servidor manda solo las funciones cuya parte tiene esa persona (Eventos `evt`, Novedades `page`, lo demás `cat`, como sus acciones de hoy). La vista del equipo no entra ni escribiendo la dirección.
3. Esconder una entrada no es el permiso: el permiso sigue siendo `accesoPanel` en cada página y en cada acción, sin cambios. Las direcciones nuevas pasan por la misma puerta.
4. Los números salen de `esperanRespuesta(negocio, partes)` (ya filtra por parte) y de los mensajes sin leer (solo con `msg`). Son cuentas: ni nombres ni montos.
5. Si el interruptor no se puede leer, se pinta el panel de hoy.

## Entrada × parte
| Entrada | Parte | Sale cuando | Abre | Número |
|---|---|---|---|---|
| Inicio | `ord` | el negocio vende, renta o le queda algo vivo (como Hoy) | `/hoy` | no |
| Mis citas | `own` (y no `ord`) | su categoría da citas | `/citas` | no |
| Pedidos | `ord` | `pedidos` encendido, o queda uno vivo | `/hoy/pedidos` | los que esperan |
| Menú, Servicios, Productos | `cat` | lo que maneja su categoría | `/vendes/menu`, `/servicios`, `/productos` | no |
| Citas | `ord` | `citas` encendido, o queda una viva | `/hoy/citas` | las que esperan |
| Reservaciones | `ord` | `rsv` encendido, o queda una viva | `/hoy/reservaciones` | las que esperan |
| Cotizaciones | `ord` | Auto y Hogar (hoy reciben solicitudes) | `/hoy/cotizaciones` | las que esperan |
| Fogón | `ord` | Comida con Fogón, o le quedan ventas por entregar | `/fogon` | no |
| Delivery | `dlv` | Comida o Mercado con `pedidos`, o le queda una entrega viva | `/entrega` | no |
| Envíos | `dlv` | solo `reparto.envios` encendido en su ciudad (un envío vivo no la deja puesta); la vista del equipo no la ve | `/envios` | no |
| Renta | `cat` | `renta` encendido | `/vendes?ver=renta` (sección `mod`, solo los artículos; las rentas de personas se leen en `/hoy` y siguen siendo `ord`) | no |
| Eventos | `evt` | su categoría los admite y están encendidos, o le queda uno sin terminar: en vivo, en pausa, en revisión o con cambios pedidos, hasta el día siguiente a su fecha | `/eventos` | no |
| Novedades | `page` | encendidas | `/pagina/nov` | no |
| Vacantes | `cat` | encendidas | `/vendes/jobs` | no |
| Agregar función | `cat`, `evt` o `page` | tiene al menos una función que puede mover | `/agregar` | no |
| Clientes | `ord` | igual que Inicio | `/clientes` | no |
| Mensajes | `msg` | siempre | `/mensajes` | sin leer |
| Cobros | `pay` | siempre | `/cobros` | no |
| Mi página | `page` | siempre | `/pagina` | no |
| Equipo | `team` | siempre | `/pagina/equipo` | no |
| Ayuda, Más | ninguna | todo miembro activo | `/ayuda?t=panel`, `/mas` | no |
| Volver a To'Latino | ninguna | no en la app Negocios ni en la vista del equipo | `/` | no |

Lo que cada categoría ya tiene y no está en la tabla (herramienta, inscripciones, visitas, propiedades, inventario, puestos, encargos, pasteles, comida por semana, paradas del camión) queda en `/vendes`, que sigue abriendo con `cat`: se llega desde Servicios, Productos o Menú. Nada se pierde.

## Quién mira
| Caso | Qué pasa |
|---|---|
| Dueño (`all`) | Todas las entradas que apliquen a su negocio |
| Empleado con partes sueltas | Solo las suyas. En el teléfono, la barra usa sus dos primeras funciones; si no tiene Inicio o Mensajes, no queda el hueco |
| Empleado sin ninguna parte | Más (con el aviso que ya existe), Ayuda y Volver. Ningún número y ningún dato |
| Quien renta una silla | Solo Mis citas (lo impone la base, 1353) |
| Vista del equipo (`soloVer`) | El menú del dueño, sin Agregar función ni Volver, y **sin números de personas**: no se consultan. Cada enlace conserva `?equipo=1`. **La raíz va siempre a `/pagina?equipo=1`**, nunca a Inicio: mirar un negocio no abre pedidos ni citas con nombres sin haberlo pedido |
| Vista del equipo en un negocio reservado | Solo lo de `page` y `cat` (`PARTES_RESERVADO`); Vacantes no sale (trae personas). La raíz también es `/pagina?equipo=1` |
| Negocio oculto, suspendido o cerrado | El menú no cambia: su dueño termina lo pendiente. El aviso de siempre sale en Inicio y Mi página, y «Ver mi página» explica que no se ve |
| Cerrado por hoy | Igual; Inicio lo dice y deja abrir |
| Le quitan una parte con el panel abierto | La siguiente lectura no trae la entrada; la acción ya la negaba el servidor |

## Funciones
| Estado | En el menú | En «Agregar función» |
|---|---|---|
| Encendida | sale | encendida |
| Apagada, sin nada vivo | no sale | apagada |
| Apagada, con algo vivo | sale hasta que se termine (regla 6 de Belleza) | apagada |
| Pausada por To'Latino (`modules_off`) | sale (lo vivo se atiende) | «Pausada por To'Latino», sin interruptor. El motivo no viaja aquí: sigue solo en su pantalla |
| Su categoría no la admite | no sale | no sale |
| Pro, y el negocio está en Free | sale si ya la tenía | marca Pro; sin compra en las apps de las tiendas (`siVendePro`) |
| Sin interruptor en el servidor (Menú, Servicios, Productos, Cotizaciones, Fogón, Renta, Delivery) | según la tabla | no se finge un interruptor: no sale, o lleva a donde se configura |

- Encender y apagar usa **las acciones de hoy** (`pedidosModulo`, `reservasModulo`, `citasModulo`, `evtModulo`, `novModulo`, `vacModulo`), cada una con su parte y su auditoría. No hay una acción nueva.
- **Apagar con algo sin terminar (LS): provisional, falta el OK del fundador (REVISION).** No se apaga de golpe: la pantalla ofrece «Dejar de recibir nuevos». Usa la acción de hoy, sin migración: no entra nada nuevo, lo que hay se termina, y la entrada sigue en el menú y sale sola cuando no queda nada. Prohibirlo dejaría a un negocio con citas a tres semanas sin poder apagar nunca.
- Si el fundador prefiere prohibirlo, qué sería «sin terminar»: Pedidos, Reservaciones y Citas, sus `operations` en `pending`, `change_proposed` o `confirmed`; Eventos, un evento por venir con boletos vendidos; Vacantes, solicitudes sin contestar; Novedades, nada. En la transacción: primero el `update` del negocio, después contar; si hay algo se deshace todo, también la auditoría. El guardián miraría todo sitio que quite algo de `modules_on`.

## Direcciones
- `/panel/{negocio}`: va a Inicio o a la primera entrada que esa persona sí tiene. «Mi página» pasa a `/pagina`. Se conserva **toda** la consulta (`det`, `equipo`, `b`, `f`, `vuelta`, `puesto`…).
- Un dueño que todavía no vende nada (sin Inicio) cae en Mi página, nunca en un menú vacío ni en «Agregar función».
- **Una sola lista:** con el interruptor encendido, `primeraSeccion` sale de la misma `ENTRADAS` que el menú, en este orden: Inicio, Mis citas, Mi página, Mensajes, las funciones, Cobros, Equipo, Más. Dos listas distintas darían una vuelta sin fin.
- `/vendes` sigue abriendo para quien tiene `cat`; deja de estar en el menú.
- Con el interruptor apagado, `/pagina`, `/agregar` y `/hoy/{función}` llevan a la pantalla de hoy equivalente: un enlace guardado no se rompe al apagar.

## Guardián `panelMenuPorPermiso` y su «al revés»
1. Cada entrada declara su parte (y «Agregar función», sus tres), y coincide con la que `page.tsx` exige para su dirección.
2. `menuDelPanel` filtra por `puedeParte` antes de agregar y antes de contar.
3. La pantalla limpia no lee `d.partes`, `d.kind` ni `d.mods` para el menú.
4. La vista del equipo no pide números, no entra a `/agregar` y su raíz es `/pagina`.
5. `panel.limpio` nace apagado, y apagado no se llama a `menuDelPanel`.
6. La raíz y el menú salen de la misma lista.

Prueba de punta a punta `panel-menu-limpio.cjs`: los casos de «Quién mira» uno por uno, mirando también lo que viaja al navegador, y el panel de hoy con el interruptor apagado.

Revisión: visto bueno el 28 dic, con estos cambios ya recogidos.
