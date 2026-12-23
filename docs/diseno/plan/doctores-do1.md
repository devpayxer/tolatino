# DO-1 · Doctores: precios y promesas (plan de una página, 23 dic)

Primer mandato de `doctores-completa.md` (decisión GL). Salud sigue apagada. Migraciones desde la 1070. Costo del plan: 6 a 7 horas y 14 % de los tokens de una semana.

**Comparado (BU):** Zocdoc (el seguro se elige antes de ver horas, y si no lo aceptan se dice ahí, no al final) y Solv (el precio sin seguro a la vista). Diferencia nuestra: nunca decimos cuánto cubre un seguro que el consultorio no declaró.

## Qué cambia
| Pieza | Hoy | Queda |
|---|---|---|
| **1 · Precio según tu seguro** (D1, D2, D5) | «$0» con Medicaid en todo; «Gratis» sin que nadie lo marcara | Una sola función, `lib/salud-compat.ts`. «Gratis» solo si el consultorio lo marcó gratis. Un servicio «gratis con tu seguro» dice «Sin costo · normalmente, con tu seguro · lo confirma el consultorio». Los demás, «Pregunta tu copago» y el precio sin seguro al lado; el de precio fijo, su precio. Sin precio puesto: «Pregunta el precio» |
| **2 · El precio sin seguro del dueño** (D3, S2) | Se pierde al publicar y sale $85 | Publicar guarda su herramienta (`health_settings`): seguros, precio, video. `cash_cents` puede quedar vacío (1070): sin precio no se inventa uno. Los consultorios ya publicados se corrigen en la misma migración |
| **3 · No aceptan tu seguro** (S3) | Se avisa y se deja pasar | La persona elige «Pagar el precio sin seguro», otro seguro u otro consultorio. Si el consultorio no atiende sin seguro, no se puede enviar y se dice por qué. Lo decide el servidor |
| **4 · Confirmar solo** (S4) | Confirmada sin que nadie mire el seguro | Con un seguro que revisar, la cita queda como solicitud aunque el consultorio confirme solo. Sin seguro, o si la persona eligió pagar sin seguro, se confirma al instante |
| **5 · Sin tope de citas en Gratis** (S11, GL-1) | A la décima cita del mes, un callejón al final | En Salud no hay tope: ni al pedir, ni en la próxima hora, ni en los textos del panel, de Publica y del Super Admin. Los pedidos de productos siguen como están |
| **6 · Promesas** (D4, intérprete, recordatorios) | «24 horas antes», «intérprete gratis, es tu derecho», «llega 15 minutos antes con tu tarjeta» a todos | Cancelar no cuesta nada (en Salud nunca se cobra). El intérprete se promete solo si el consultorio lo marcó; si no, se puede pedir y se le dice al consultorio. Qué llevar depende de la cita: por video, nada; sin seguro, sin tarjeta; «sin papeles», sin identificación. El recordatorio que sale de la app no dice qué llevar (1070) |
| **7 · La licencia con su fecha** | «Verificada» sin fecha | Estado y vencimiento a la vista; vencida, no entran citas nuevas ni se le pasa una cita. **Espera a la función única de licencia vigente (Pendientes)** |

S10 y lo premarcado del alta los arregla el carril Planes; se traen de su rama.

## Lista de comprobaciones (cada una es una prueba)
1. Ningún seguro, público o privado, produce «$0» en un servicio que el consultorio no declaró «gratis con tu seguro». 2. «Gratis» solo con la marca del consultorio, con o sin seguro, y también al «seguir sin seguro». 3. Sin precio sin seguro declarado no sale ningún número.
4. Con un seguro que no aceptan, el servidor rechaza la cita si no viene «la pago sin seguro». 5. Si no atienden sin seguro, rechaza siempre: sin seguro, y con uno que no aceptan aunque venga la marca. 6. Con «confirmar solo» y un seguro aceptado, la cita queda pendiente y el consultorio todavía puede decir «no lo aceptamos».
7. La cita número 11 del mes entra en un consultorio Gratis; un pedido de productos sigue con su tope. 8. Publicar un consultorio con $120 y dos seguros los enseña en su ficha. 9. Guardar cualquier cosa en la herramienta sin precio puesto no borra los demás datos ni inventa el precio. 10. Ningún pago, retención ni comisión en una cita de Salud.

## Decisiones tomadas aquí (lo más seguro y reversible)
- Con seguro no hay confirmación instantánea: se pierde rapidez, se gana no decir «confirmada» sobre algo que nadie revisó.
- El total que se guarda en una cita con seguro sigue en 0 (no hay importe); lo que se enseña es el texto, nunca «$0».

## Para después
DO-2: qué cubre cada seguro servicio por servicio, los idiomas en el alta (hoy se da por hecho español e inglés), seguros por estado. DO-3: cambiar la hora y el nombre del paciente. DO-4: la espera con su hora. PR-6: el video.

## Revisión (otro modelo, dos miradas, 23 dic)
Arreglado: «Seguir sin seguro» solo donde atienden sin seguro (servidor, pantalla, guardián y «al revés»); el panel no dice «TOTAL $0» ni «Cobras $0»; un servicio gratis no pide elegir el precio sin seguro; «Desde» se
conserva; «PAGASTE» solo con un precio cierto; «Mis seguros» ya no promete «cuánto pagas».
Se deja, con su porqué: (a) las filas de `health_settings` que ya tenían $85 no se tocan: hoy solo hay datos de ejemplo y ese precio lo pone la semilla; (b) el filtro «Habla español» nace con el idioma de fábrica: el alta pregunta
los idiomas en DO-2 y ahí se corrige.
