# WhatsApp y SMS dentro de «Mensajes» del panel

Plan del carril Confianza (24 dic). **En cola: no se construye hasta que le toque y el fundador decida lo del final.** Va detrás de Seguridad · S-58. Es condición para conectar el número real de un negocio, no para abrir.

**El problema.** Lo que una persona escribe al WhatsApp o SMS conectado de un negocio no entra en su panel. Por eso hoy el servidor no conecta números reales de negocios. Esta pieza lo resuelve y quita ese freno.

## Con quién se comparó (BU)
Leído en el buscador el 24 dic; sus páginas no se abren desde este entorno.

| App | Qué hace | Qué se toma |
|---|---|---|
| Podium | Una bandeja para todos los canales, asignar la conversación, juntar las del mismo cliente | una sola lista con el canal marcado; «Quién lo lleva» |
| Fresha (Client Connect) | Contesta por el último canal que usó el cliente; permisos separados para ver y para contestar; quien no es cliente aún va aparte | se contesta por donde escribió |
| Booksy | Solo un botón que abre WhatsApp desde la ficha del cliente. **No tiene bandeja**, así que no sirve de modelo | «Llamar» con un toque |

No se toma: escribir primero al cliente ni campañas.

## Cómo queda
1. **La lista:** las conversaciones de WhatsApp y SMS salen en «Mensajes» con las de la app, por hora, con su canal en la fila. Cuentan en «sin leer» y en Hoy.
2. **La conversación:** los mismos bloques del panel. Arriba, el canal y el teléfono del cliente, con «Llamar»: escribió al número del negocio, así que el teléfono ya es suyo. Sin nombre de su cuenta de To'Latino, aunque la tenga.
3. **El aviso:** a quien lleva Mensajes, sin el texto ni el teléfono: «Te escribieron por WhatsApp».
4. **Contestar:** desde ahí, por el mismo canal, con el nombre del negocio y sin la marca de IA. Lo de El Compa sale marcado «EL COMPA · IA». Si no salió, la burbuja lo dice y por qué.
5. **Cuándo no se puede:** el cliente respondió STOP; pasaron 24 horas en WhatsApp (se ofrece «Llamar»); el canal está apagado. El campo se cierra con el motivo.
6. **Fotos:** la primera versión dice «Mandó una foto: pídesela por la app o llámalo». Guardarlas y revisarlas es otra pieza.
7. **Super Admin:** El Compa › Canales sigue sin texto ni teléfono. Una conversación reportada se abre como las de hoy, con motivo y registro.

## Datos y permisos
Tablas propias (`canal_hilos`, `canal_mensajes`), no las del chat: allí toda conversación es de una cuenta y 13 archivos cuentan con eso. La lista las une con un cursor común.

| Regla (cada una es una prueba) |
|---|
| Un negocio solo lee sus hilos: lo exige la base |
| Solo quien tiene la parte Mensajes ve y contesta |
| En Doctores, el texto solo lo lee quien tiene el permiso del motivo (Doctores y Equipo); los demás ven que hay un mensaje y quién lo lleva |
| El teléfono y el texto se guardan cifrados; el texto pasa antes por el mismo tapado de tarjetas y códigos |
| Nada dice si ese teléfono tiene cuenta en To'Latino |
| El mismo mensaje dos veces entra una; dos respuestas a la vez salen en orden |
| STOP y las 24 horas las decide el servidor al enviar, no la pantalla |
| Tope de envíos por negocio y por mes en Configuración, con su aviso |
| Se borra a su plazo y con «Borrar mi cuenta» si ese teléfono es de la cuenta |
| Retirar el número deja leer lo anterior hasta su plazo, y no deja contestar |
| El freno de conectar números se quita en el mismo paquete, nunca antes |

## Lo que cerró la revisión del plan (otro modelo, 24 dic): manda sobre lo de arriba
- **Entra todo:** el mensaje se guarda en el hilo al recibirlo, antes de mirar límites, El Compa o apagados. El límite diario frena respuestas automáticas; nunca le esconde un mensaje al negocio.
- **Lo que escribe una persona** es un tipo de envío propio: sin marca de IA, sin horas de silencio (el cliente escribió antes) y sin limpiar su texto. Por SMS el campo llega a 480 letras y lo dice; no se corta al enviar.
- **El Compa y una persona a la vez:** si alguien del negocio contestó, El Compa calla en ese hilo 12 horas. Se mira con el hilo bloqueado, justo antes de enviar. «Si no contestas en N min» pasa a medirse de verdad.
- **STOP:** valen las mismas palabras de hoy (las operadoras las exigen). La baja se ve en el hilo, con cómo volver: START.
- **Bloquear y reportar** existen también aquí. Lo de un bloqueado no avisa ni recibe respuesta.
- **Doctores:** el permiso del motivo cubre también la copia de El Compa, su registro en el panel y el aviso «El Compa te pasó un mensaje», que deja de llevar texto en WhatsApp y SMS. Un solo aviso por mensaje. Si un negocio pasa a Doctores, lo ya guardado toma ese permiso y ese plazo.
- **Doctores, hasta que se decida (24 dic):** por WhatsApp y SMS, El Compa no contesta solo y el nombre del consultorio no sale en ningún mensaje; manda sobre «con el nombre del negocio» de arriba. Los avisos usan el neutro que ya existe, `apps/web/lib/aviso-neutro.ts` (`neutroDe`; lo trae el carril Doctores): no se escribe otro. Las dos cosas llevan su prueba en las piezas 1 y 2.
- **Una sola fecha de borrado:** el texto y el teléfono viven en el hilo; las demás copias (entrada, salida, conversación de El Compa, cola de SMS) se vacían a los 30 días como mucho. «Borrar mi cuenta» busca por la huella del teléfono, antes de borrarlo de la cuenta. Quien no tiene cuenta lo pide en la página de privacidad y lo prueba con un código a ese teléfono.
- **Tope y dobles:** el cupo se reserva antes de enviar, en la misma operación. Cuentan los SMS por partes y todo lo que sale en nombre del negocio, salvo STOP y el aviso del 911 y el 988. Cada envío lleva su propia clave: dos toques, un mensaje. Lo que quedó a medias pasa a «no salió» a los 10 minutos.
- **De Pro a Free:** los mensajes siguen entrando, se leen y se puede llamar; no se envía. A los 30 días se retira el número, con aviso antes.
- **Negocio cerrado, unido o con otro dueño:** el número se retira en la misma operación. El dueño nuevo no ve las conversaciones anteriores.

## El número de WhatsApp del dueño
Según la documentación de Meta ([Onboard WhatsApp Business app users](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users/), leída en el buscador el 24 dic):
- El dueño puede seguir usando la app WhatsApp Business con el mismo número (versión 2.24.17 o más nueva). Lo que manda desde ella nos llega y hay que mostrarlo en la conversación.
- Lo que manda desde su app sigue gratis; lo que sale por aquí se cobra a precio de la API.
- To'Latino tiene que ser antes «Tech Provider» o «Solution Partner» de Meta y conectar cada número con su registro integrado («Embedded Signup»). **Es un trámite con Meta y va al paquete de pasos del fundador.**
- De entrada se conectan hasta 10 negocios cada 7 días; con las verificaciones de Meta, 200.
- Al conectar hay 24 horas para traer el historial; si no, se repite el registro. No lo traeríamos: por comprobar si se puede omitir.

**Sin confirmar en Meta:** si un número ya conectado solo por la API puede pasar después a compartirse con la app. Un proveedor dice que no. Hasta saberlo, cada número se conecta compartido desde el primer día. Se vuelve a leer la página completa antes de la pieza 4.

## Piezas
| # | Qué | Modelo |
|---|---|---|
| 1 | Tablas, permisos, entrada y borrado, con guardián y «al revés» | Opus |
| 2 | Contestar: envío, STOP, 24 horas, tope | Opus |
| 3 | Lista, conversación, aviso y Hoy; ayuda ES/EN; capturas en teléfono y computadora | Sonnet |
| 4 | Lo que el dueño contesta desde su app de WhatsApp; quitar el freno | Opus |
| 5 | Revisión de otro modelo (permisos y datos; dinero y carreras) y pruebas sobre base recién sembrada | otro modelo |

**Costo estimado:** 2 a 2,5 días y ~9 % de los tokens de la semana. Es por comparación con los paquetes 1 y 2 de este carril, no una medida. Dos migraciones, del rango 1300-1319.

**Espera a:** S-58, el permiso del motivo (Doctores y Equipo) el aviso neutro de Doctores y el paquete de Equipo en `main`, que cambia `lib/mensajes.ts`.

## Lo que decide el fundador
| Pregunta | Recomendación |
|---|---|
| ¿Quién puede conectar su número? | Pro, como dice hoy la ayuda: cada mensaje cuesta |
| ¿Quién paga los mensajes? | Incluidos hasta un tope al mes; el dueño ve «Te quedan 20» antes; al llegar no se corta en silencio: ve que se acabaron y puede llamar o seguir por el chat de la app |
| ¿El dueño nuevo ve lo anterior? | No: puede haber datos personales que no son suyos |
| En Doctores, ¿El Compa contesta solo por WhatsApp y SMS, y sale el nombre del consultorio? | Mientras no se decida, no a las dos |
| ¿Cuánto se guardan? | 30 días en Doctores, como la nota de la cita; 12 meses en lo demás |
