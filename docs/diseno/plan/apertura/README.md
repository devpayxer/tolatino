# Apertura: lo que depende de otros

Hecho el 23 de diciembre de 2026. Ordena los trámites de fuera, para empezarlos mientras se termina la app. Reemplaza los pasos y precios de `docs/PAQUETE-TERCEROS.md` donde no coincidan.

**Cómo leer los datos:** ✓ = lo leímos hoy en la página oficial. (b) = salió del buscador sobre el sitio oficial, porque la red de esta sesión no deja abrir la página, ni por el lector aparte (se intentó el 23 de diciembre). Hay que confirmarlo antes de pagar o decidir.

## Qué empezar ya

| Orden | Trámite | Por qué ahora | Lo hace |
|---|---|---|---|
| 1 | [D-U-N-S](tramites/01-duns-apple.md): ver si llegó y si dice LLC | Frena Apple y Google Play | Fundador |
| 2 | [Mandar los paquetes](para-mandar/README.md) al abogado y al contador, y pedir fecha para los textos de mensajes | Los textos frenan los mensajes; el impuesto frena los cobros | Fundador |
| 3 | Cambiar la web pública | Telnyx, Apple, Google, Stripe y Amazon la piden, y hoy muestra la versión 1 | Nosotros, con el OK del fundador |
| 4 | [DoorDash](tramites/07-doordash-drive.md): pedir acceso y cotizar seguros | No publica cuánto tarda y puede decir que no | Fundador |
| 5 | Cuentas sin espera: [Firebase](tramites/06-google-play-firebase.md), [Anthropic](tramites/05-anthropic.md), [Amazon](tramites/04-amazon-ses.md), [Vultr](tramites/10-servidores-dominio.md) y la llave de prueba de [Stripe](tramites/03-stripe.md) | No dependen de nadie y permiten probar | Fundador, unos toques cada una |

## Qué tiene que esperar

| Trámite | Espera a | Cuánto tarda después |
|---|---|---|
| [Mensajes de texto (Telnyx)](tramites/02-telnyx.md) | Web nueva, texto del abogado y [cinco cambios en la app](web-publica/README.md) | 1 a 3 semanas (b) |
| Correo a cualquiera (Amazon) | Web nueva | Hasta 96 h (b) |
| [Apple](tramites/01-duns-apple.md) | D-U-N-S y web nueva | Sin plazo publicado |
| [Google Play](tramites/06-google-play-firebase.md) | D-U-N-S y web nueva | Sin plazo oficial |
| [Stripe real](tramites/03-stripe.md) | Web y textos; para cobrar, el contador | Primer pago al banco: 7 a 14 días (b) |
| [Agente DMCA](tramites/09-agente-dmca.md) | Que el abogado diga quién figura | Sin plazo publicado |
| [Antecedentes](tramites/08-antecedentes.md) | Segunda etapa | No frena abrir |

## El camino más largo

**Abogado → textos de privacidad y mensajes → web nueva y cambios en la pantalla de entrar → registro de Telnyx → entrar en la app.**

Es el que marca la fecha: sin mensajes de texto nadie entra. Desde que la web esté lista son de 1 a 3 semanas (b), más si rechazan el registro. Lo que no sabemos es cuándo tendrá el abogado los textos de mensajes: es la fecha que hay que pedir.

El segundo camino es **D-U-N-S → Apple y Google → revisión de las apps**. La web puede abrir antes que las apps.

## La web pública

El 23 de diciembre, tolatino.com mostraba la versión 1 («Llegando a Houston»). Su privacidad y sus términos no hablan de mensajes de texto ni de quién es la empresa, y /contacto no existe.

**Propuesta:** una página sencilla, sin formularios, con inicio, contacto, mensajes de texto, privacidad y términos. El [borrador](web-publica/README.md) está escrito en español e inglés; le falta el abogado. Publicarla es producción, así que necesita el OK del fundador.

## Qué puede hacerse sin la app terminada

- **Sí:** todo lo de «Qué empezar ya», la cuenta de Apple y la de Google, los seguros y los registros del estado.
- **Con unos cambios antes:** el registro de mensajes. La pantalla de entrar todavía no enseña lo que piden las operadoras.
- **No:** mandar las apps a revisión, la demostración de DoorDash, encender Stripe real y mover el dominio a la app.

## Costos conocidos

| | Una vez | Al mes |
|---|---|---|
| Apple | | $99 al año ✓ |
| Google Play | $25 (b) | |
| Telnyx | $4.50 + $15 (b) | $1.50 a $10, más número y mensajes (b) |
| Servidores | | $96 ✓ + disco, cerca de $10 (b) |
| Anthropic | | Desde $5 de crédito ✓ |
| Agente DMCA | $6 cada 3 años (b) | |
| Registros del estado | $70 si hace falta ✓ | $7 al año ✓ |
| **Sin precio todavía** | Abogado, contador | Seguros |

## Los paquetes

- [Registros de Pensilvania y seguros](tramites/11-pensilvania-seguros.md)
- [Lo que se manda al abogado y al contador](para-mandar/README.md): cuatro documentos en Word, en español e inglés, con sus adjuntos.
- Para nosotros: [de dónde sale cada pregunta](equivalencias.md).
- Las preguntas completas, de donde salen: abogado en [español](abogado-es.md) e [inglés](abogado-en.md); contador en [español](contador-es.md) e [inglés](contador-en.md).

## Reglas para las llaves

Nunca van al chat ni al repositorio. Cada paquete dice si la llave va a los secretos del entorno o al Super Admin.

WhatsApp (Meta) no está aquí: no hace falta para abrir. Sus pasos siguen en `docs/PAQUETE-TERCEROS.md` §3.
