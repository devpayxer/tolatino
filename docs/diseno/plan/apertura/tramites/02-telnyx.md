# Telnyx: mensajes de texto y registro 10DLC

**Qué se queda parado sin esto:** nadie puede entrar en la app en producción, porque se entra con un código por mensaje. Tampoco salen avisos por mensaje.

Todo lo de esta página viene del buscador sobre el sitio de Telnyx, sin abrir la página (b).

| | |
|---|---|
| **Pide** | Nombre legal y EIN, dirección, teléfono, tipo de empresa y web. Además: qué mensajes se mandan, ejemplos, cómo se pide el permiso y las palabras STOP y HELP. La cuenta de Telnyx debe estar verificada en el nivel 2 |
| **Cuesta** | Marca $4.50 una vez. Revisión de cada campaña $15, y otra vez si hay que reenviarla. Campaña $10 al mes, o $1.50 si es de poco volumen, con 3 meses por adelantado. Número, cerca de $1.10 al mes. Cada mensaje $0.004 más el recargo de la operadora (unos $0.0025 a $0.005; sus páginas no coinciden) |
| **Tarda** | Marca: 1 a 7 días hábiles. Campaña: sus guías van de 3 a 10. En total, de 1 a 3 semanas si no la rechazan |
| **Depende de** | Web pública con privacidad y términos que hablen de los mensajes, y el texto de consentimiento del abogado |

**Lo que hoy haría que lo rechacen:** tolatino.com sirve la versión 1 («Llegando a Houston»). Su privacidad no habla de mensajes, y /contacto da error 404 (visto el 23 de diciembre).

## Pasos para el teléfono

1. Crea la cuenta en https://portal.telnyx.com/ y verifica el teléfono y la empresa.
2. Pon la tarjeta.
3. Cuando te avisemos de que la web está lista, revisa el registro y toca «Enviar». Los textos ya estarán escritos; tú pones los datos de la empresa.
4. Crea la llave de la API. La de producción del primer día va a los secretos del entorno; las demás, a Super Admin › Sistema › Integraciones › Proveedores.

## Lo que hacemos nosotros

- Escribir las campañas, los ejemplos y la descripción del permiso.
- Comprar el número, conectar la recepción y dejar una sola respuesta de STOP.
- Probar cada tipo de mensaje con un teléfono real.

## Cómo conviene registrarlo (propuesta nuestra)

- **Primero, una campaña de códigos y avisos** (poco volumen). Basta para abrir.
- **Después, una de promociones**, con su permiso y su número aparte. No frena la apertura.
- **Plan B:** un número gratuito (toll-free) verificado, unos 5 días hábiles. También pide EIN y web.

## Ojo

- Sin registro, las operadoras bloquean los mensajes.
- La privacidad debe decir que el permiso y el número no se comparten con otros para publicidad.
- Si se mandan promociones en nombre de cada negocio, quizá cada negocio necesite su registro. Hay que preguntarlo a Telnyx antes de encenderlas.

## Sin comprobar

Todas las cifras y plazos en su página; si el servicio de códigos de Telnyx (Verify) evita el registro propio: no lo damos por hecho.

## Fuentes (b)

- https://support.telnyx.com/en/articles/5634625-10dlc-fees-and-charges
- https://developers.telnyx.com/docs/messaging/10dlc/quickstart
- https://support.telnyx.com/en/articles/16256133-10dlc-campaign-compliance-guide
- https://support.telnyx.com/en/articles/7127078-10dlc-campaign-approval-best-practices
- https://telnyx.com/pricing/messaging
- https://developers.telnyx.com/docs/messaging/toll-free-verification
