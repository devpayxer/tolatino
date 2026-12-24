# Paquete 6b · textos para REVISION y LAUNCH (los pega Integración)

Los de Doctores y Bienes Raíces ya los tiene Integración. Cuando estén pegados, este archivo se puede quitar.

## REVISION
**HV · 24 dic · Tiendas, TIE-0 (S4, S8, D4 y lo agotado).** La tienda o el equipo pueden soltar un apartado ya confirmado, con motivo: al cliente le vuelve todo, sin cargo, y lo que pagó en la tienda se lo devuelve la tienda. Lo pagado que nadie recoge avisa el día y a los 3 días; pasado el plazo de la tienda (30 días de fábrica) entra en la cola del equipo, y nada se cancela solo. Lo agotado se dice en Guardados, en la barra y en «Tu apartado». Comparado con Shopify y Target (soltar), y Best Buy y Walmart (recoger): se toma el motivo obligatorio y el plazo a la vista; distinto a propósito, no se cancela solo. Por decidir: nada. Tiendas sigue apagada.

## LAUNCH (falta el destino de cada línea)
- Un cobro que Stripe da por hecho y que no llegó a tener fila en `payments` deja trabada la clave de ese intento: hay que poder repetirlo.
- Noche: la ficha esconde una mesa con depósito donde el depósito está cerrado, aunque el motor la deja reservar sin él.
- La retención que espera la verificación del banco no se suelta al momento si la forma de cobro se cierra a la mitad: la suelta el barrido.
- Fiestas: si el depósito se abre con la reserva ya en pantalla, hay que recargarla para elegir tarjeta.
- El estado de la dirección en los datos para buscadores (`n/[id]/page.tsx`) sale siempre como Pensilvania.
- Hay dos mecanismos de aviso neutro (S-36 y S-97): juntarlos en uno.
- Doctores: si se cancela (o no se llega a) la primera sesión de un paquete, la que sigue pasa a ser la primera y dice el precio, pero su total guardado se queda en $0. Nada se cobra en la app; solo afecta a los totales del panel.
- Doctores: la pantalla cuenta la sesión de un paquete desde hoy y el servidor desde la hora elegida: a punto de cumplirse los 180 días, la pantalla puede decir «sesión 3» y guardarse un paquete nuevo. El precio de arriba sí es el correcto.
- Doctores: una sesión 2 o posterior cancelada enseña en el panel el precio del paquete, aunque su total es $0.
- Las licencias que abren un viaje se miran sin el alcance de la regla (de la persona o del negocio).
- Por decidir (fundador): «Suspender por licencia o seguridad» de Doctores no congela los pagos del consultorio.
