# Stripe Connect: prueba y real

**Qué se queda parado sin esto:** todo cobro real (pedidos, citas, boletos, depósitos y Pro). Sin tarjeta, la app abre solo como directorio y comunidad.

**Estado:** el modo de prueba está configurado y contestó en el sandbox. Falta la llave de prueba en el entorno para correr nuestras comprobaciones, y todo el modo real.

Todo lo de esta tabla viene del buscador sobre el sitio de Stripe (b).

| | |
|---|---|
| **Pide** | Nombre legal, EIN, dirección física, web terminada con contacto, reembolsos, cancelación y privacidad. Del dueño: fecha de nacimiento, domicilio y seguro social, aunque haya EIN. Y el perfil de plataforma completo |
| **Cuesta** | Tarjeta 2.9 % + 30¢. Por cada negocio que cobra: $2 al mes, más 0.25 % y 25¢ por cada pago a su banco. Disputa $15, y $15 más si se contesta (vuelven si se gana) |
| **Tarda** | Verificar un negocio: casi al momento, salvo que lo revisen. El primer pago al banco: 7 a 14 días después del primer cobro |
| **Depende de** | Web pública y textos legales. Para cobrar de verdad, además, la respuesta del contador sobre quién entrega el impuesto |

## Pasos para el teléfono

1. Crea o copia la llave de **prueba** en el panel de Stripe y ponla en los secretos del entorno.
2. Con la web nueva publicada, abre el panel de Stripe y completa la verificación de la empresa y la tuya.
3. Completa el perfil de plataforma y acepta sus condiciones.
4. Cuando te avisemos, crea las llaves **reales** y ponlas en Super Admin › Sistema › Integraciones › Proveedores.

## Lo que hacemos nosotros

Correr las comprobaciones contra Stripe de prueba, dejar lista la recepción de avisos, registrar los dominios para Apple Pay, fijar el pago de los martes y vigilar disputas y saldos.

## Ojo

- To'Latino responde ante Stripe por lo que un negocio no pague.
- Stripe restringe o pide permiso para remesas, préstamos, tabaco y vape, fianzas y consultas médicas a distancia. Coincide con lo que tenemos apagado.
- Hubo cambios en junio de 2026 para este tipo de cuentas: los leemos antes de pasar a real.

## Sin comprobar

Si Stripe revisa la plataforma antes de dejarla cobrar, y cuánto tarda; su postura sobre alcohol, boletos y apartados con depósito. Hay que preguntarlo a su soporte.

## Fuentes (b)

- https://docs.stripe.com/connect/required-verification-information
- https://support.stripe.com/questions/business-website-for-account-activation-faq
- https://stripe.com/pricing
- https://stripe.com/connect/pricing
- https://docs.stripe.com/payouts
- https://docs.stripe.com/connect/risk-management
- https://stripe.com/legal/restricted-businesses
