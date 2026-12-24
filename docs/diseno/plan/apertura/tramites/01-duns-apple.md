# D-U-N-S y Apple Developer

**Qué se queda parado sin esto:** las cuatro apps de iPhone, los avisos al iPhone y los boletos en Apple Wallet. La web y Android siguen.

| | D-U-N-S | Apple Developer (empresa) |
|---|---|---|
| **Pide** | Nombre legal, dirección, contacto de trabajo y los documentos de registro a mano ✓ | D-U-N-S; nombre legal, sin nombres comerciales; web pública y con contenido; correo del dominio de la empresa; Apple Account con dos factores; autoridad para firmar por la empresa ✓ |
| **Cuesta** | Gratis ✓ | $99 al año ✓ |
| **Tarda** | Apple: hasta 5 días hábiles, más 2 hasta que Apple lo vea ✓. D&B: hasta 30 días hábiles (b) | Apple no publica cuánto tarda en aprobar la empresa. Revisión de cada app: la mitad en menos de 24 h y el 90 % en menos de 48 h ✓ |
| **Depende de** | Empresa registrada | D-U-N-S y web pública |

**Estado:** está en espera. No consta que haya llegado.

## Mirar si llegó el D-U-N-S, en cinco líneas

1. Busca en tu correo «D-U-N-S» o «Dun & Bradstreet», también en correo no deseado.
2. Si no está, abre https://developer.apple.com/enroll/duns-lookup/, entra con tu Apple Account y busca la empresa.
3. Debe decir el **nombre legal exacto, con LLC**, y la dirección de los papeles de la empresa. No la marca ni tu nombre.
4. Si aparece, guarda el número de 9 cifras; no hace falta mandarlo por el chat. Espera 2 días hábiles antes de usarlo con Apple.
5. Si está mal, o pasaron más de dos semanas, escribe a https://support.dnb.com/?CUST=APPLEDEV con los papeles a mano. No envíes otra solicitud.

## Pasos para el teléfono

1. Con el número y la web nueva publicada, instala la app «Apple Developer», inscríbete como organización.
2. Si Apple llama para verificar, contesta. Cuando apruebe la empresa, acepta el contrato y paga los $99.
3. Crea la llave de App Store Connect y la de avisos (APNs). Se descargan una sola vez.
4. Súbelas en Super Admin › Sistema › Integraciones › Llaves.

## Lo que hacemos nosotros

Crear las cuatro apps y sus fichas (lo que la API de Apple no deje, serán unos toques tuyos con todo escrito), firmar, subir a TestFlight, preparar las cuentas de prueba para el revisor y las declaraciones.

## Ojo

- Si D&B tiene mal el tipo de empresa, se corrige escribiéndoles con los documentos. El cambio tarda hasta 2 días hábiles en llegar a Apple ✓.
- Todas las apps deben declarar si comparten ubicación («Shared Location») antes del 12 de enero de 2027 ✓. Las nuestras, al ser nuevas, lo declaran en el primer envío. La del repartidor probablemente cuenta.
- Comida, citas y boletos se cobran fuera de la compra de Apple ✓. El plan Pro sería compra dentro de la app si se vendiera ahí. En EE. UU. Apple permite enlazar a la web ✓.
- **Decidido (KF, 24 dic): el Pro se vende solo en la web.** La app de Negocios no lleva precio, botón ni enlace de pago del Pro. Qué puede decir lo confirma el abogado (pregunta 50) **antes de mandar esa app a Apple**: la excepción que usa nuestro plan, la 3.1.3(f), nombra solo VoIP, nube, correo y alojamiento web ✓, y puede no cubrirnos.
- Los patrocinios tampoco se compran en la app: Apple pide su compra propia para anuncios que se ven en la misma app (3.1.3(g)) ✓.
- Apple exige borrar la cuenta desde la app, y poder reportar y bloquear a otras personas ✓.
- No encontramos aviso de Apple sobre retrasos por las fiestas de 2026.

## Sin comprobar

Plazo de aprobación de la empresa; si cambiar de persona a empresa cuesta algo; precio del D-U-N-S urgente.

## Fuentes

- ✓ https://developer.apple.com/support/D-U-N-S/
- ✓ https://developer.apple.com/help/account/membership/program-enrollment/
- ✓ https://developer.apple.com/distribute/app-review/
- ✓ https://developer.apple.com/app-store/review/guidelines/
- ✓ https://developer.apple.com/news/?id=yxkh08us
- (b) https://www.dnb.com/en-us/smb/duns/get-a-duns.html
