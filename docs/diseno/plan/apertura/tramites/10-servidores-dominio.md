# Servidores y dominio de producción

**Qué se queda parado sin esto:** la app real no tiene dónde vivir. El ensayo completo, que es obligatorio antes de abrir, tampoco puede correr.

**Estado:** Vultr en New Jersey y los respaldos en Cloudflare están aprobados. El dominio ya está en Cloudflare, en el plan gratis. `tolatino.com` y `www` siguen apuntando a la versión 1.

| | Vultr | Cloudflare |
|---|---|---|
| **Pide** | Cuenta y tarjeta (b) | Un permiso de acceso solo para este dominio |
| **Cuesta** | App $48 al mes; base y réplica $24 cada una: **$96 al mes** ✓. Disco de 100 GB, cerca de $10 (b) | Dominio y protección: gratis. Respaldos: 10 GB gratis y luego $0.015 por GB al mes; sube a $0.0185 el 15 de marzo de 2027, o ya si se activa desde el 1 de enero ✓ |
| **Tarda** | No encontramos plazo ni límites para cuentas nuevas | Minutos |
| **Depende de** | Nada para el ensayo. Encender producción pide tu OK | El cambio del dominio pide tu OK |

## Pasos para el teléfono

1. Crea la cuenta en https://my.vultr.com/ con la tarjeta y actívale los dos factores.
2. Crea dos llaves de la API: la de producción con tu usuario, y la del ensayo con un segundo usuario.
3. Ponlas en los secretos del entorno como `VULTR_API_KEY_PRODUCCION` y `VULTR_API_KEY_ENSAYO`.
4. En Cloudflare, crea el permiso de acceso para este dominio y ponlo también en los secretos del entorno. Te decimos qué casillas marcar.

## Lo que hacemos nosotros

El ensayo en máquinas que se borran al terminar, crear los servidores, los respaldos, las alertas y, con tu OK, mover el dominio.

## Ojo

- **La máquina aprobada para la app no aparece hoy disponible en New Jersey** (`vhp-4c-8gb-amd`, visto el 23 de diciembre en la API de Vultr ✓). Puede ser temporal. No se cambia lo aprobado: se vuelve a mirar el día de encender. La alternativa, si sigue sin haber, es `vhp-4c-8gb-intel`, a $48.
- Cloudflare no deja pasar archivos de más de 100 MB en el plan gratis ✓.
- Las alertas por correo pueden salir gratis por Cloudflare a direcciones verificadas ✓. Es una opción, no está decidida.

## Sin comprobar

Precio del disco, límites de cuenta nueva y si el segundo usuario puede tener su propia llave.

## Fuentes

- ✓ https://api.vultr.com/v2/plans?type=vhp
- ✓ https://api.vultr.com/v2/regions/ewr/availability?type=vhp
- ✓ https://developers.cloudflare.com/r2/pricing/
- ✓ https://developers.cloudflare.com/support/troubleshooting/http-status-codes/4xx-client-error/error-413/
- ✓ https://developers.cloudflare.com/email-service/platform/pricing/
- (b) https://www.vultr.com/pricing/storage/
