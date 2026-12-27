# Amazon SES: correo

**Qué se queda parado sin esto:** recibos, avisos por correo y el buzón de Soporte. No impide entrar en la app.

Todo lo de esta tabla viene del buscador sobre el sitio de Amazon (b).

| | |
|---|---|
| **Pide** | Cuenta de AWS (correo, teléfono, tarjeta), web pública, dominio verificado y explicar qué correos se mandan |
| **Cuesta** | $0.16 por cada 1,000 correos en cuentas nuevas. Su página también lista $0.10 por envío suelto: se mira antes de activar |
| **Tarda** | Activar la cuenta: minutos, hasta 24 h. Salir del modo de prueba: primera respuesta en hasta 96 h |
| **Depende de** | Web pública. El dominio ya está en Cloudflare |

## Pasos para el teléfono

1. Crea la cuenta en https://aws.amazon.com/ con la tarjeta y actívale los dos factores.
2. Cuando la web esté lista, abre SES y envía la petición para salir del modo de prueba. Te dejamos el texto escrito.
3. Crea la llave de acceso de SES y ponla en Super Admin › Sistema › Integraciones › Proveedores.

## Lo que hacemos nosotros

Los registros del dominio, con tu OK antes de tocarlos; la recepción de rebotes, quejas y correos de Soporte; y una alarma si suben los rebotes.

## Ojo

- En modo de prueba solo se escribe a direcciones verificadas y hasta 200 correos al día.
- Amazon revisa la cuenta desde 5 % de rebotes o 0.1 % de quejas. Puede pausarla con más de 10 % y 0.5 %.

## Sin comprobar

Todas las cifras en su página, y qué regiones reciben correo hoy.

## Fuentes (b)

- https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html
- https://aws.amazon.com/ses/pricing/
- https://docs.aws.amazon.com/ses/latest/dg/creating-identities.html
- https://docs.aws.amazon.com/ses/latest/dg/reputation-dashboard-dg.html
