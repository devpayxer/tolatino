# Relevo del carril Productos (25 dic)

Alcance cerrado el 24 dic. Comida, Mercados y Bodegas y la parte de rentas, en sus tres puntas (página, panel, Super Admin).
Lo servido: Paquete 5, 5b + 6 y citas + Belleza (`576ed3d8e`). Lo último del carril va en el **Paquete 7**, rama `claude/carril-comercio-p7`.
Los detalles de los puntos de Seguridad y de dinero están en el documento privado; aquí solo su número.

## Entradas para REVISION (Paquete 7)
- **24 dic · Mercados, el pedido completo (MER-0b) y sus ajustes MER-60, 63, 64 y 65.** Migraciones 0707 a 0709, 0711 y 0712. **Qué mirar:** (1) panel de un
  mercado › un pedido › pesar: si pasa de lo visto, la persona da el OK (10 min, recordatorio a los 5); (2) un sustituto que propone el equipo del negocio;
  (3) Super Admin › Colas › Ayuda de un pedido con dos cobros: la cifra «Hasta $X» es la que se acepta.
- **24 dic · Rentas, días tarde (S-86).** Migraciones 0693 y 0694. **Qué mirar:** devolver tarde una herramienta: las dos partes dan su versión antes de cobrar.
- **24 dic · Seguridad · S-82, segunda mitad.** Las salidas de un pedido del mercado devuelven solas lo cobrado y lo dicen una vez. **Qué mirar:** cancelar uno
  ya cobrado: el aviso al cliente y la nota del panel dicen el mismo monto.
- **24 dic · Seguridad · S-113 (unir cuentas).** Migraciones 0713 y 0714. **Qué mirar:** la persona invitada a un equipo une su cuenta y conserva su puesto.

## Entradas para DECISIONES (sandbox, reversibles, sin OK de producción)
- **FA** · Mercados: la entrega se pide 15 min antes de la franja; el OK por pasar de lo visto dura 10 min con recordatorio a los 5; tope de 50 lb para el
  respaldo de DoorDash; los sustitutos los propone el equipo del negocio; el mayoreo comparte el tope de 4 pedidos en curso.
- **FB** · Cobro que el equipo ya resolvió con el pedido vivo, y el pedido se cierra después: no vuelve solo; se abre una alerta para que el equipo decida y al
  cliente se le dice que se está revisando. Lo que se anote después de cerrar no cambia eso.
- **FC** · «Nadie abrió»: el viaje que se queda el negocio sale primero del cobro que el equipo tiene en revisión; lo demás vuelve.
- **FD** · Unir cuentas se niega, con un mensaje sin motivo, si hay algo vivo que se perdería; el equipo ve la razón completa. El puesto pasa a la cuenta que
  queda, sin subir permisos, y una expulsión gana.
- **FE** · Un layaway pagado entero se resuelve por Ayuda; cancelado por la tienda tras 14 días tarde, el cargo del acuerdo se lo queda la tienda.

## Entradas para LAUNCH (no se construye ahora)
**Antes de cerrar Mercados y Tiendas**
- Seguridad · S-131.
- Pieza junta de `cobros.ts`: alerta de devolución fallida, `devolverAlCancelar`, cuentas de cobro y el enganche de Fiestas. **Frena abrir.**
- Mirar `lib/cobros.ts:1194` (MER-61) y `lib/admin-colas.ts:538` (MER-62): mensajes con dos personas a la vez y con algo ya devuelto en un pedido.
- Dos avisos para el mismo vencido: `voyADecirlo` también en citas (`citas-flujo.ts` 251 y 256, `citas-salidas.ts` ~397) y en Comida (`pedidos.ts`, `vencer`).
- «Nadie abrió»: antes de cerrar, el panel enseña «total − viaje» aunque un cobro quede en revisión; y si el proceso se corta entre guardar y avisar, la
  alerta queda en la cola sin aviso al equipo.
- Antes de encender `reparto.drive` en Mercados: la condición ya escrita en LAUNCH.

**Bloquea abrir**
- C-3, C-5 y C-5b (Comida).

**Mercados**
- MER-4: «nadie lo recoge» en el mercado. Peso de lo que se vende por unidad. Plantillas de Ayuda del equipo que dicen «cita» en un pedido. Texto de la propina
  del Dasher. No volver a pedir el OK si el peso es el mismo. Línea de privacidad. Un mercado sin punto en el mapa le pide al cliente que revise su dirección.

**Tiendas y rentas**
- Layaway: cancelar con el cobro más viejo en disputa; lo ya cobrado espera a una cuota retenida; botón directo a Ayuda en uno pagado entero.
- Tope por persona y plazo en apartados y rentas. S-86b: Ayuda completa de una renta. Plantilla `renta_tarde_pide`. Etiqueta «días tarde» en Transacciones.

**Comida**
- El plazo de un pedido enviado no se alarga si cambia el horario; no hay aviso al abrir con lo que espera; el 360 del negocio no enseña el envío ni el pedido
  grande; la nota del cliente en la exportación, `mercado.ts`, `mayoreo.ts` y `citas-panel.ts`; prueba de pantalla del campo de envío y de «Hasta 99».
- K2b y K3. Foto de la entrega. `operaciones.partes_vivas`.

**Seguridad:** S-113-b. Regla de las 48 h del teléfono.

**Pruebas:** «Cáscaras» · Android es inestable (el emulador cierra una app al abrir; «ruta · empezar: undefined»): lo lleva Integración.
Dos bases: no correr los guardianes con las variables de una base mientras se siembra (`bateriaCompaFija` deja cuentas y la semilla se niega).

## Pendiente del fundador
OK del Paquete 5, del 5b + 6 y de citas + Belleza; valores de P-2; si vuelve el cargo de servicio al devolver tras cobrar; el cargo de pedido pequeño cuando el
peso pasa el mínimo; la página «no existe»; la renovación de un patrocinio a precio más alto; si borrar la cuenta del dueño pausa sus depósitos.
