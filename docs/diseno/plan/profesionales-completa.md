# Servicios Profesionales, completa — plan del 23 dic (carril Planes, decisión DQ)

**No se construye hasta el OK del fundador.** Sale de leer el código de las tres puntas (main 204bd03) y de recorrer la app de verdad (base local, teléfono de 390; sin recorrer: computadora, inglés, «Terminó el trámite», la reseña y las acciones del Super Admin).
**[V]** = visto en pantalla. Lo que no lleva marca está **leído en el código**, no probado. Rutas desde `apps/web/`. Lo que toca seguridad va en el documento privado, en su propia subida (PR-0).

## En corto

- Profesionales tiene 60 subcategorías y 509 servicios sugeridos en 10 familias, **cargados y apagados** (S-2, 0602 y 0603): 408 normales, 9 con permiso y 92 en espera del abogado. Diez subcategorías enteras esperan al abogado.
- El camino principal existe: ficha con precio, consulta en tres pasos (oficina, video o teléfono), total por escrito con honorario y tarifa del gobierno aparte, aceptar, terminar y reseñar.
- Hay tres problemas de fondo. **Uno:** todo pasa por el molde del abogado; una imprenta, un taller de celulares y un topógrafo le hablan al cliente de «tu trámite». **Dos:** después de la consulta casi no hay salidas: nadie puede
  cancelar, cerrar ni corregir el precio. **Tres:** un caso dura meses y la app no lo acompaña: ni avances, ni fechas, ni lista de papeles.
- Se termina en diez mandatos en serie, más una subida previa. Se enciende **por familia**: primero imprenta y diseño, después reparación, después impuestos; lo legal, al final y con el abogado.
- En lo legal, los impuestos, los seguros y el dinero **no se cobra en la app ni hay comisión**, como hoy (sección 6).

## 1. Lo que está mal hoy (va primero)

### Dinero
| # | Qué pasa | Dónde |
|---|---|---|
| D1 | Al escribir el total, la vista previa de la oficina no resta la consulta que se descuenta. Consulta de $75, honorario de $500: la oficina lee $500 y al cliente le llega $425. Ya mandado, los dos leen lo mismo. Con la tarifa del gobierno, $965 y $890 [V] | `app/panel/Citas.tsx:337` suma sin restar; `lib/total-escrito.ts:85-86` sí resta |
| D2 | Un porcentaje siempre dice «SOLO SI GANAS · SI NO, $0», también en el cambio de cheques, las fianzas y el despacho de camiones. Visto en «Fianza · 10 %» y «Cambio de cheque · 1 %» [V] | `lib/pro-comun.ts:14`, `Pro.tsx:28,130`, `Tramite.tsx:113` |
| D3 | «Cancelar es gratis hasta 24 horas antes», escrito a mano. El plazo real lo pone el negocio y, como no hay depósito, cancelar nunca cuesta [V] | `Tramite.tsx:133`; `lib/citas.ts:46` |
| D4 | El precio aceptado no se puede cambiar, aunque la pantalla y el panel prometen «si algo cambia, te piden tu OK». La ayuda sí dice que no se puede. La promesa, [V] | `lib/total-escrito.ts:83`; `Estado.tsx:142,269`; `Citas.tsx:334` |
| D5 | Los servicios «más la tarifa del gobierno» (67 sugeridos) se activan sin esa línea: el cliente cree que el precio es todo | 0602 guarda la marca y nadie la lee |
| D6 | El dinero de la misma cita no cuadra: aceptado $890, y la tarjeta «Dinero» dice $425; en un precio fijo de $69 o de $150 dice $0; y una consulta por video dice «en la oficina» [V] | `Estado.tsx`; `Citas.tsx` |

### Callejones sin salida
| # | Qué pasa | Dónde |
|---|---|---|
| S1 | Con el catálogo apagado, el profesional nuevo publica con cinco servicios y **no se le puede pedir consulta**: el alta los guarda donde la ficha no los lee. Lo mismo que el menú vacío de Comida. **Con el catálogo encendido ya no pasa:** el alta le dice «Pon el precio a tus 3 servicios», y su ficha sale sin servicios hasta que lo hace [V] | `publica/acciones.ts:199-200`; `lib/pro-publico.ts:42` |
| S2 | Entre «Pasó la consulta» y el total, el cliente no puede cancelar ni pedir ayuda. La pantalla de ayuda contesta «se pide cuando la cita ya pasó» [V]. Con el total en la mano solo puede aceptarlo o decir que no [V] | `lib/citas-salidas.ts:115`; `lib/ayuda-cita.ts:187`; `Estado.tsx:251` |
| S3 | «Pasó la consulta» se puede tocar días **antes** de la consulta, y deja al cliente en S2. Una consulta del 28 quedó «hecha» el 23, y se contrató sin haberse dado [V] | `Citas.tsx:323`; `lib/total-escrito.ts:46-48` |
| S4 | Si la oficina no manda el total, la consulta queda abierta para siempre: nada la vence y el panel no tiene cómo cerrarla sin total | `lib/citas-salidas.ts:168` |
| S5 | Contratado, nadie puede salirse: ni el cliente que se arrepiente ni el abogado que renuncia. Lo único que queda es «Terminó el trámite», que es mentira [V] | `lib/citas-salidas.ts:115`; `lib/citas-negocio.ts:46` |
| S6 | Consulta el viernes, y la oficina quiere mandar el total el lunes sin haberla marcado: ya se cerró sola a las 48 horas y no se puede | `lib/citas-salidas.ts:168,202` |
| S7 | Un total que vence se cierra como «no contrató» sin avisar a nadie, y no se puede mandar otro | `lib/total-escrito.ts:139-143` |
| S8 | La oficina no puede marcar «No llegó»: la cita se cierra sola y cuenta como cualquier otra. El botón no está [V] | `Citas.tsx:314-343` |
| S9 | Una consulta por video no tiene enlace, y la oficina no puede escribir primero en Mensajes (LAUNCH 2424 y 2464, bloquea abrir). La pantalla le pide al cliente que lo acuerde él [V] | `Estado.tsx:143` |
| S10 | Cerrar sin total no existe como tal: el servidor solo sabe decir «terminado», que avisa «tu trámite terminó» y cuenta como contratado en los números | `lib/total-escrito.ts:52`; `lib/admin-analitica.ts:101` |
| S11 | Un negocio sin nadie que tome citas enseña su botón y, después de llenar todo, «No hay horas para pedir en línea». Así está la imprenta de ejemplo, y 25 de los 29 de la semilla [V] | semilla y ficha |
| S12 | Pone el precio, como le pidieron, y el servicio sigue «Oculto»: hay que encender además «Se ve en tu página», y nadie se lo dice. «Agrega 3 o más servicios», con tres ya puestos, no lleva a ningún lado [V] | `app/panel/Servicios.tsx` |
| S13 | La hora ya pasó y el cliente sigue con «Confirmada», «Voy tarde» y «Cancelar»; la oficina, con «Proponer otra hora» [V] | `Estado.tsx`; `Citas.tsx` |
| S14 | La ficha dice «Preparador con PTIN» y, al pedir, «No declaró licencia» [V]. Si la oficina toca «No puedo», el cliente lee que «no tiene otra hora», aunque la tenga [V]. Mi cuenta dice «Tu semana está libre» con cuatro citas [V] | ficha, reserva y Mi cuenta |

### Promesas que nadie cumple
«Garantía de 90 días», «listo en un día» y «comparan 6 compañías»: salen de fábrica en la ficha de quien nunca las dijo [V] (`lib/salud-pro-comun.ts:16`; `lib/salud-pro.ts:40`) · «Primera consulta gratis», marcada de fábrica en el alta (`lib/onb/datos.ts:256`), contra CZ y DN-3 · «Te mandan la prueba: nada se imprime sin tu OK»: no existe ninguna prueba
(`Pro.tsx:42`) · «Lo revisan y te dicen el precio antes de arreglar»: no hay estimado de reparación · «El cliente elige una opción al pedir la cita»: la ficha no enseña opciones [V] (`Servicios.tsx:374`; `lib/citas-pro.ts:83`) ·
«También por video o teléfono» en 98 sugeridos, que se activan solo en oficina · «Trae tu identificación y los papeles de tu trámite», a quien pidió 500 tarjetas · quien pide un rótulo llena «Tu trámite» con el ejemplo «es para renovar; vence en noviembre», y un arreglo de computadora se llama «honorario» [V] · «Tengo una fecha límite», sin sitio donde poner la fecha.

**Textos de Pensilvania en una app de todo el país:** notario, arquitecto y emisores de licencia (`packages/db/seeds/licencias.sql`), «Fiscalía de Pennsylvania» (`AyudaCita.tsx:349`), el aviso del alta (`lib/onb/datos.ts:255`) y unas 140 menciones en
el catálogo. Con el catálogo apagado, el alta lee además «Notario público» y «Envío de dinero», que esperan al abogado (`datos.ts:252`); encendido ya no salen [V].

## 2. Los cuatro caminos (la idea del plan)

Hoy hay un solo camino. Cada subcategoría tendrá el suyo, **como dato de su perfil**, no escrito por número en el código:

| Camino | Para quién | Pasos que ve el cliente | De dónde sale |
|---|---|---|---|
| **Caso** | 01, 03 a 13, 19 a 21, 24, 25, 27 a 30, 49, 50, 52, 54, 55 (y 02, 14 y 31 a 37 cuando conteste el abogado) | Consulta → total por escrito → contratado → avances con fecha → terminado | el de hoy, completo |
| **Encargo con prueba** | 39 a 41, 43 y 44; traducción (17 y 18), sin subir el documento | Lo que necesitas y para cuándo → precio → **prueba** → tu OK → listo | encargos con fecha de P-2 y total por escrito |
| **Reparación** | 46 a 48 | Qué le pasa → lo revisan → precio → tu OK → reparando → listo | el estimado de Auto, sin rehacerlo |
| **Proyecto** | 26, 38, 42, 45, 51 y 56 a 59; lo mensual de 22, 23, 42 y 46 | Pedir a hasta 3 → presupuesto formal → etapas → entregado | H-2, H-4a y H-4b de Hogar |

La apostilla (16), el oficiante (60) y, cuando el abogado conteste, la notaría (15) son **citas de una vez**: se reserva, se hace y se paga, sin total por escrito. La mensajería (53) usa el reparto local
de Transporte (TR-8). Un negocio puede tener servicios de varios caminos, y cada operación guarda el camino con el que nació aunque el dato cambie después. Cada camino tiene sus palabras («tu caso», «tu pedido», «tu equipo», «tu proyecto»), sus motivos de ayuda, sus preguntas de reseña y su vista en el Super Admin, **en el mismo mandato que lo estrena**.

## 3. Pantalla por pantalla

### Cliente
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Buscar y categoría | lista, ficha, próxima hora libre | diez familias cargadas, sin verse | entrar por la necesidad: «renovar la green card», «me pararon manejando», «pantalla rota» |
| Ficha | servicios, honorario y gobierno aparte, «no incluye» | promesas de fábrica; opciones que no salen | licencia con su estado y fecha; idiomas; qué traer |
| Pedir | consulta en tres pasos, nota cifrada | el mismo formulario para todos | las preguntas del catálogo; fecha límite de verdad; cantidad y archivos en imprenta; modelo y falla en reparación |
| Pedir a hasta 3 | solo Auto y Hogar (`lib/solicitudes.ts`) | | imprenta, diseño, seguros, proyectos |
| Video y teléfono | se elige | sin enlace | el enlace, el aviso de antes y qué pasa si falla |
| Tu caso | consulta, total, contratado, terminado | sin fechas entre medio | avances, próxima fecha, papeles que faltan, nueva cita del mismo caso |
| Total por escrito | líneas, extras, aceptar o decir que no | vence en silencio | cambio de precio con tu OK, copia para guardar |
| Prueba de imprenta | | | ver, pedir cambios, aprobar |
| Cancelar y ayuda | antes de la consulta | | en cualquier momento, con la regla dicha |
| Reseña | preguntas propias del trámite | iguales para una imprenta | las de cada camino |
| Mi cuenta | citas | | casos vivos con su próxima fecha; «otra vez lo mismo» (impuestos cada año, tarjetas) |

### Negocio
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Alta | horario y licencias «en revisión» | servicios que no se pueden reservar | por especialidad, con su camino y su licencia por estado |
| Servicios | consulta, fijo, hora, porcentaje, sin cita, se cotiza; gobierno, crédito, mensual | video y gobierno apagados al activar un sugerido | opciones que lleguen al cliente; lista de qué traer |
| Tu herramienta | días, garantía, plan de pagos, «lo que no hago» | valores de fábrica publicados | nada se publica hasta que el negocio lo escriba |
| Consultas | contestar, mover, pasar o cancelar antes de la consulta | «Pasó la consulta» sin mirar la hora | «No llegó», «no lo tomo», cerrar sin total |
| Casos | total con versiones | | tablero de casos: en qué va cada uno, próxima fecha, quién lo lleva, qué papel falta |
| Encargos y equipos | | | mandar la prueba, foto al recibir el equipo, «listo para recoger» |
| Clientes que vuelven | lista general | | recordatorio de temporada, solo a quien lo aceptó |

### Super Admin
Existe: total por escrito y paso en Transacciones (`app/admin/Transacciones.tsx:223`), embudo de consultas a contratos (`lib/admin-analitica.ts:100-107`), cola de licencias, controles por subcategoría y vigencia del total.
A medias: los números tratan igual un caso y unas tarjetas. Falta: qué subcategoría va por qué camino; reglas de licencia por estado para los oficios de Profesionales; ver casos detenidos (sin leer su contenido) y destrabarlos con motivo;
negocios que atienden desde un estado a clientes de otro; textos legales por estado.

**Dónde queda cada falta:** sección 7. **Después de abrir:** firma electrónica de contratos, comparar pólizas dentro de la app, conexión con programas de abogados o contadores, y cobrar honorarios legales.

## 4. Contra las grandes

| De quién | Qué se toma | Dónde va |
|---|---|---|
| **Clio** (despachos) | El cliente ve su caso, qué documento falta y su próxima fecha, con recordatorios ([admisión](https://clio.com/web/clio-for-client-intake), [Clio Grow](https://www.clio.com/products/grow/)) | PR-5 |
| **H&R Block** (impuestos) | Lista de papeles según tu caso, dejarlo y recogerlo, saber en qué va, y nada se presenta sin que lo revises y apruebes ([drop-off](https://www.hrblock.com/tax-offices/drop-off/), [virtual](https://www.hrblock.com/tax-offices/virtual-tax-preparation/)) | PR-5; subir los papeles, apagado (decisión 3) |
| **Sticker Mule** (imprenta) | La prueba en línea, cambios sin costo hasta aprobar, y después de aprobar ya no cambia ([prueba](https://stickermule.com/support/artwork), [cambios](https://stickermule.com/support/change-requests)) | PR-3 |
| **uBreakiFix** (reparación) | Seguir la reparación y una garantía escrita ([uBreakiFix](https://www.ubreakifix.com/)) | PR-4 |
| **Thumbtack** | Comparar varios presupuestos del mismo trabajo (comparado en `hogar-completa.md`; falta su fuente propia) | PR-7 |
| **Zocdoc** (cita por video) | El enlace va en la confirmación y en el recordatorio, sin instalar nada; o lo manda el proveedor ([cómo entrar](https://www.zocdoc.com/patient-help/en/articles/8711864-how-do-i-join-my-video-visit)) | PR-6 |

Son páginas leídas por el buscador, no abiertas enteras, y la de uBreakiFix es solo su portada: **abrirlas y usarlas es el primer paso de cada mandato**; sin eso, la pieza no se da por hecha. **Lo que seguirá faltando al terminar:** firma electrónica, guardar los documentos del caso, presentar los impuestos desde la app, y cobrar lo legal.
**Lo que tendremos y ellas no juntan:** español primero, honorario y tarifa del gobierno separados y aceptados por escrito, y encontrar, comparar, contratar y reclamar en el mismo sitio.

## 5. Los casos que salen mal, y qué pasará

| Caso | Regla |
|---|---|
| El cliente cancela después de la consulta, sin aceptar | gratis, siempre |
| El cliente se retira ya contratado | puede decirlo en la app: el caso queda **«cerrado sin terminar»**, con motivo. La app no decide cuánto se debe del honorario: dice que lo hablen y enseña lo aceptado. Puede pedir ahí copia de su expediente. Si pagó algo en la app, rige «Qué vuelve» (sección 6) |
| La oficina no puede seguir | lo cierra con motivo y aviso al cliente, que ve qué fechas tenía cerca y otros profesionales. Con una fecha en los próximos 7 días, la oficina tiene que confirmar que ya habló con el cliente, y queda registrado; al cliente le sale esa fecha arriba, con el teléfono |
| Fecha límite cerca y la oficina no contesta | «tengo una fecha límite» pide la fecha. A menos de 3 días, la solicitud va primero, se dice «llama ya» y se enseñan otras oficinas sin esperar a que venza |
| La oficina cambia quién lleva el caso, se vende o cierra | se avisa quién lo lleva ahora; si se vende, manda DE: el cliente decide si sigue |
| La oficina no manda el total | a los 7 días se le recuerda; a los 30 se cierra sola como «sin total», con aviso a los dos; no cuenta como contratada. El cliente puede cerrarla antes. El plazo es dato de Configuración |
| El total vence | aviso 3 días antes y al vencer; la oficina puede mandar otro durante 30 días más, sin repetir la consulta. Es una reapertura: se avisa al cliente y no cuenta otra vez en el tope |
| Cambia el precio ya aceptado | total nuevo, con qué cambió y por qué; hasta que el cliente acepta, vale el anterior. Decir que no **no** cancela el caso. El anterior queda guardado, como hoy |
| La consulta no se marcó | a las 48 horas se cierra, pero la oficina tiene 7 días para decir «sí pasó» y mandar el total. Reabre la misma cita, con aviso al cliente, y no si él ya la canceló o reservó otra |
| El cliente no llega | «No llegó», media hora después de la hora; el cliente puede decir que sí estuvo. No cuesta nada, no se ve en su perfil, no gasta el tope de la oficina y no da derecho a reseña |
| Consulta de pago por video o teléfono | la app no la cobra: dice «se paga directo con la oficina» y cómo, antes de reservar |
| Alguien la pide por su mamá | «para otra persona»: el caso y los avisos son de quien reserva, y la oficina ve el nombre de quien va |
| Nadie se conecta al video | a los 15 minutos cualquiera de los dos pide «por teléfono» u otra hora; no cuenta como falta |
| Dos partes del mismo pleito en la misma oficina | la app no puede saberlo y no lo adivina. La oficina tiene «no puedo tomarlo», sin explicar por qué: el motivo no se le enseña al cliente ni al equipo |
| Prueba con error | si el cliente aprobó, lo impreso se paga; si no se parece a lo aprobado, se repite o se devuelve; si no se ponen de acuerdo, el equipo compara la versión aprobada con la foto de lo entregado |
| Equipo que nadie recoge | avisos a los 3, 7 y 15 días. No se vende ni se tira desde la app: el plazo legal es de cada estado |
| Reparación que no quedó | la garantía que el negocio escribió, pedida desde el trabajo (H-3); si no escribió ninguna, la ficha lo dice |
| Licencia vencida o retirada | no recibe consultas nuevas de ese oficio; los casos vivos siguen, con aviso al cliente, que puede cerrar gratis |
| Negocio suspendido | decisión DE: lo aceptado se cumple, nada nuevo entra. En un caso legal o de impuestos el cliente conserva siempre lo aceptado y sus fechas |
| Presentó tarde y hubo multa | la Ayuda recoge los hechos y las fechas; la app no da consejo legal ni reparte culpas. Se enseña dónde quejarse **en su estado**. En el camino caso la Ayuda queda abierta 12 meses, no 7 días |

## 6. Las reglas que se fijan antes de construir

**Dinero.** Por camino, no por categoría:
| Camino | Cómo se paga | Comisión |
|---|---|---|
| Caso (legal, impuestos, seguros, dinero, cumplimiento) y citas de una vez | en la oficina, siempre. La app guarda el acuerdo, no el pago | **ninguna** |
| Encargo con prueba, reparación, proyecto | en el local o, si el negocio lo activa, depósito y resto en la app; lo que sobre vuelve, como DS | la de una cita (8 %), solo sobre lo pagado en la app |

**Qué vuelve** de lo pagado en la app: antes de mandar la prueba o de abrir el equipo, todo · con la prueba mandada y sin aprobar, todo menos el diseño, si se dijo su precio antes · prueba aprobada o pieza comprada con tu OK, nada de esa parte · revisión que no
apruebas, todo menos la revisión que aceptaste al reservar · proyecto, las reglas de etapas de Hogar. El depósito se **cobra** al aceptar el precio, no se deja retenido: una prueba o un equipo pueden tardar más que lo que dura una retención. Impuesto de
venta en impresos, piezas y equipos: dato por estado; sin su regla, ese servicio no se paga en la app. Una oficina con servicios de abogado no paga comisión en ningún camino hasta que conteste el abogado.

Por qué ninguna en lo legal: las opiniones de ética de [Nueva York](https://nysba.org/ethics-opinion-1132/) y [Nueva Jersey](https://njlaw.rutgers.edu/collections/ethics/caa/caa44_1.html) trataron una comisión por servicio como repartir el honorario con quien no es
abogado, y Avvo cerró su servicio de precio fijo después de ellas ([resumen](https://www.hinshawlaw.com/print/v2/content/3841/avvo-shuts-down-its-legal-services-product-in-wake-of-ethics-opinions-warning-attorneys-not-to-participate.pdf)). Lo pagado por adelantado a un abogado va muchas veces a
una cuenta aparte ([ABA](https://www.americanbar.org/groups/criminal_justice/publications/criminal-justice-magazine/2024/winter/obligations-when-receiving-flat-fees-others-paid-advance/)). En impuestos, seguros y dinero es por prudencia, no por esa regla. Lo contesta el abogado (A-19), junto con la
suscripción: hoy Pro quita el tope de solicitudes, y **para un abogado eso puede parecerse a pagar por clientes**; hasta su respuesta, en lo legal el tope es igual en Gratis y en Pro. Un precio en porcentaje espera al abogado, y «solo si ganas» solo puede salir en un caso de abogado.

**Por estado, siempre dato (DG).** Qué oficio pide licencia, cómo se llama y dónde se comprueba · qué puede y qué no puede hacer un notario o un preparador · el aviso de «no soy abogado» · dónde quejarse · el tope del depósito · contrato y días para
arrepentirse en reparación de crédito. Se carga con su fuente; en un estado sin regla, el oficio con permiso no se ofrece. Lo federal (inmigración, agente registrado, FMCSA) vale en todos.

**Licencias (rige DH).** «Verificada», «declarada» o «sin declarar», con su estado y su fecha. Se guarda **dónde ejerce**, no solo dónde está la oficina: en general, uno de inmigración
atiende a clientes de otros estados y uno de divorcios no (lo confirma el abogado). Las palabras reservadas («abogado», «notario público», «consultor de inmigración») son dato por estado; sin regla cargada quedan bloqueadas para quien no lo es.

**Personas y datos.** La app no pide ni guarda número de Seguro Social, A-number, número de caso, estatus migratorio, declaraciones de impuestos ni expedientes.
- **Las preguntas del catálogo se dividen antes de cargarlas:** las de logística (para cuándo, qué consulado, cuántas copias) se preguntan; las que revelan estatus, audiencias o antecedentes, no: las hace la oficina en la consulta. Lo guardado va cifrado con la nota y se borra con ella.
- Los avances son **opciones de una lista** y una fecha, no texto libre. El aviso dice solo «hay una novedad en tu caso»; qué es, dentro de la app. El caso lo ven quien lo lleva y el dueño. El equipo ve que existe, su paso y sus fechas; no el servicio, sino su familia.
- El Compa sigue sin leer citas ni casos de Profesionales, y no da consejo legal, de impuestos ni migratorio.
- Archivos de imprenta: tipos permitidos, revisión de lo que no se imprime (identificaciones, sellos oficiales, marcas ajenas) y borrado 90 días después de entregar. Reparación: **la app nunca pide la clave del equipo**; la foto y el número de serie se borran 90 días después.
- Enlace de video: solo servicios de una lista, solo para el cliente confirmado y nunca dentro del aviso. A hasta 3 oficinas les llega lo que pides y el pueblo, no tu situación ni tu teléfono; a las no elegidas se les cierra a los 7 días.
- Reseña de un caso: nombre corto y sin monto. La oficina contesta sin confirmar que esa persona fue su cliente. El recordatorio de temporada se acepta al terminar y se quita desde el mismo aviso.
- Borrar la cuenta: rige DE; un caso vivo se cierra a los 90 días como mucho, con aviso a la oficina, y el total aceptado queda sin los datos de la persona.

**Gratis y Pro.** Gratis: todo lo de proteger al cliente y al caso (total por escrito, cambio de precio, avances, video, cerrar). Pro: sin tope de solicitudes, tablero de casos con filtros y responsables, plantillas de lista de papeles y de total, y
recordatorios de temporada. Un caso cuenta una sola vez al mes en que empieza, y el tope nunca corta uno vivo.

## 7. Los mandatos, en orden (en serie, CF)

**Antes: PR-0**, los puntos de datos y permisos del documento privado, en una sola subida con los de Salud (DO-0): 7 a 9 horas, 18 %, contada una vez. Bloquea encender.

El número es el nombre, no el orden: se hacen de arriba abajo.
| | Mandato | Qué deja hecho | Se puede encender | Horas | % tokens |
|---|---|---|---|---|---|
| **PR-1** | Cuentas y salidas | D1 a D4, D6, S2 a S8, S10 y S13: cancelar y cerrar en cualquier paso, cambio de precio con OK, total que avisa y se renueva, «No llegó», «sí pasó»; la oficina puede escribir primero a quien tiene algo vivo con ella; la ayuda abierta desde la consulta | | 9 a 11 | 23 |
| **PR-2a** | Alta, ficha y caminos | S11, S12, S14 y S1: el alta con el catálogo encendido, y pasar lo ya guardado; nada de fábrica se publica; el camino de cada subcategoría como dato; las citas de una vez | | 6 a 7 | 14 |
| **PR-2b** | Catálogo de verdad | D5; gobierno, video, opciones y preguntas hasta la reserva; los datos de licencia y textos por estado; buscar por necesidad | Apostilla | 6 a 7 | 14 |
| **PR-6** | Video y teléfono | el enlace que pone la oficina, con aviso si cambia; quién llama a quién. Lo usa también Doctores | | 3 a 4 | 8 |
| **PR-3** | Encargo con prueba | archivos, cantidad y fecha; prueba con su versión, cambios, aprobar; listo para recoger; depósito opcional; traducción sin subir el documento | Diseño, imprenta y mercadeo; traducción | 9 a 11 | 22 |
| **PR-4** | Reparación | el estimado de Auto en un mostrador: modelo, falla, foto al recibir, precio, OK, listo, garantía; «borra tus datos antes de dejarlo» | Reparación y soporte | 5 a 6 | 12 |
| **PR-5** | El caso | avances, fechas con recordatorio, lista de papeles sin subirlos, citas del mismo caso, tablero de la oficina, temporada de impuestos (dejar y recoger) | Impuestos y contabilidad; empresas, salvo despacho de camiones | 8 a 10 | 20 |
| **PR-7** | Pedir a hasta 3 | S-6 en Profesionales, sin costo para el negocio (DL), sobre el registro por categoría de H-2 | Seguros, con su permiso | 4 a 5 | 10 |
| **PR-8** | Proyecto y servicio mensual | presupuesto formal y etapas de Hogar; el mes de contabilidad o soporte con los planes de H-5 | Arquitectura e ingeniería | 4 a 5 | 10 |
| **PR-9** | Cierre | lo que quede del Super Admin, comparación final, inglés, teléfono y computadora, las diez familias de punta a punta | Oficiante; lo legal y la notaría, **cuando el abogado conteste** | 7 a 8 | 17 |

**Total: 61 a 74 horas y cerca del 150 % de los tokens de una semana; con PR-0, 68 a 83 horas y el 168 %.** Es una estimación hecha con lo que costaron S-1, S-2 y los mandatos de Hogar.
**De qué depende:** PR-2b, del filtro por permiso (CA-7a) y de la tabla de «Reglas por estado»; PR-6, del interruptor de video de ese mismo mandato (DI): aquí se usan, no se construyen. PR-4 espera a H-3; PR-7, a H-2; PR-8, a H-4a, H-4b y H-5. Por DQ,
Profesionales empieza cuando Hogar ya cerró. Opus escribe PR-1 y todo lo de dinero, permisos y datos, y lo revisa otro modelo, de dos miradas; Sonnet, las pantallas. Una subida por mandato, con sus capturas en teléfono y computadora y su ayuda.

**Lista de comprobaciones de lo sensible (cada una es una prueba):** el camino «caso» no crea un cobro ni una comisión por ninguna vía · el precio nuevo no vale hasta aceptarse, y se acepta una versión con nombre · aceptar a la vez que vence, que llega otra versión o que se cierra: gana uno · «Pasó la
consulta» antes de su hora se rechaza; a la vez con «No llegó» o cancelar, gana uno · «Terminó» con un cambio de precio sin contestar se rechaza · reabrir a la vez que el cliente cancela: gana cancelar · cerrar sin total no avisa «terminado» ni cuenta como contratado · el cliente y la oficina leen el mismo
total · lo aprobado en una prueba no se cambia · la prueba y los archivos los ven solo ese negocio y ese cliente · dos oficinas elegidas a la vez: gana una · ninguna respuesta de la reserva queda fuera del borrado · un aviso no dice el trámite · en un estado sin regla, el oficio con permiso no aparece · el depósito se
devuelve una vez y con su comisión.

### Ayuda y El Compa (ES/EN, en el mandato que la estrena)
Nuevas: «Tu caso, paso a paso», «Si cambia el precio», «Dejar un caso», «Aprobar la prueba de imprenta», «Dejar un equipo a reparar», «Consulta por video», «Notario no es abogado», «Pedir a tres oficinas», «No llegué, o sí estuve», y para el negocio «Tus casos», «Mandar una prueba» y la del Super Admin. Se corrigen
`total-por-escrito.md` (cambia con PR-1, y da 30 días fijos), `ayuda-tramite.md` (Pensilvania) y `ficha-profesionales.md`. El Compa ayuda a encontrar el oficio y explica la diferencia entre un abogado, un acreditado y un notario; no aconseja sobre el caso.

## 8. Pendiente de antes, y dónde entra
LAUNCH: enlace de video (2424 y 2464, bloquea abrir) y su interruptor por estado (2423) → PR-6, con «Reglas por estado» · cambiar la forma de cobro del sugerido (2422) → PR-2b · FMCSA (2437) → PR-2b · textos con fecha fija de la semilla (2461) → PR-9 · «quién tiene licencia aquí» (54) →
PR-9 · cobrar en la app (163) → decisiones 1 y 2 · abogado y contador (2035) → antes de encender lo legal. Condición de S-2 para encender (alta y reserva de cada forma, en pantalla) → el mandato que enciende cada familia. S-6 y S-11 del carril Servicios quedan
absorbidos aquí en su parte de Profesionales.

**Las ocho dudas del catálogo; rige lo más conservador hasta que alguien pida otra cosa:** la notaría (15) sigue apagada; su nombre y su aviso los redacta el abogado · DACA y TPS, solo con abogado o acreditado · ITIN por correo con el original, solo con agente certificador
verificado; sin él se ofrece «ayuda para llenar el W-7» · el porcentaje y el efecto migratorio esperan al abogado · póliza sin Seguro Social sí, sin prometer precio; el SR-22 depende del estado · préstamos, remesas, cheques y crédito siguen apagados ·
fianzas y vigilancia, apagadas; el despachador, con su permiso FMCSA · el oficiante sale «declarado», con el aviso de que cada condado decide si acepta su ordenación.

## 9. Decisiones del fundador
| # | Pregunta | Recomendación |
|---|---|---|
| 1 | ¿Seguimos sin cobros ni comisión en lo legal, los impuestos, los seguros y el dinero? | **Sí, sin ninguno**, hasta que conteste el abogado (A-19). Y en lo legal, el mismo tope de solicitudes en Gratis y en Pro mientras tanto |
| 2 | ¿Se puede pagar en la app una imprenta, una reparación o un proyecto? | Sí, si el negocio lo activa: depósito y resto, 8 % de lo pagado en la app, y lo que sobre vuelve (como DS en Auto y Hogar). Solo donde el impuesto de su estado esté cargado |
| 3 | ¿El cliente sube a la app sus papeles de inmigración, de impuestos o de un caso? | **No al abrir.** Ve la lista de lo que falta y lo lleva o lo manda como diga la oficina. Lo mismo con el acta o el diploma que se traduce. Archivos de imprenta y fotos de un equipo, sí |
| 4 | Los servicios de abogado que la división dejó en «normal» (01 y 04 a 13), ¿pasan a pedir licencia verificada? | **Sí**, al grupo «permiso». Lo que ya espera al abogado sigue esperando: nada se afloja |
| 5 | ¿Se enciende por familia, con lo legal al final? | Sí: imprenta y diseño, reparación, impuestos, y así |
| 6 | Si el cliente deja un caso ya contratado, ¿la app dice cuánto debe? | No. Lo cierra, avisa a los dos y enseña lo que se aceptó. En lo pagado dentro de la app sí decide el equipo |
| 7 | ¿Cuánto espera una consulta a su total? | Recordatorio a los 7 días y cierre a los 30, sin costo para nadie |
| 8 | ¿El reparto Gratis y Pro de la sección 6? | Sí: lo que protege al cliente es gratis; Pro es volumen, tablero y plantillas |

## 10. Cuándo está terminada
Los siete puntos del cierre por categoría (`categorias-por-subcategoria.md`), los cuatro caminos y las diez familias probados de punta a punta, ninguna promesa sin quien la cumpla, lo legal con la respuesta del abogado, y tu OK.

## 11. Para anotar (este carril no edita esos archivos)
- **PROGRESS:** plan de Profesionales escrito, en espera del OK. **DECISIONES:** las ocho, cuando el fundador conteste; las dudas del catálogo, como «tomadas por Claude, se pueden cambiar»; y que PR-6 cambia DN-6 (el enlace deja de acordarse en Mensajes).
- **LAUNCH, bloquea encender Profesionales:** PR-0; respuesta del abogado sobre la suscripción y los destacados en lo legal, el porcentaje y los avisos por estado; reglas de licencia por estado de cada oficio; CA-7a y «Reglas por estado».
- **Para el abogado:** ¿una suscripción fija y un anuncio destacado son publicidad permitida para un abogado en cada estado?, ¿basta el aviso de «notario»?, ¿qué debe decir «cerrar sin terminar» en un caso legal?, ¿el tope
  distinto de Pro es pagar por clientes?, ¿crea alguna obligación guardar las fechas de un caso?, ¿cuánto tiempo se conserva un total aceptado?
