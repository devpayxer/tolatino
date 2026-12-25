# Revisión en pantalla: Servicios del Hogar

_24 dic 2026. Copia local limpia de `main` f0e929c0c; los planes, la garantía y Mi casa, en `claude/carril-hogar2` e0a5e9493. Método: `pruebas/revision/METODO.md` (rama de Revisión)._
_Cada hallazgo lo buscó un modelo y otro distinto intentó refutarlo con el código y la base. Los de seguridad, permisos, datos personales o dinero no se describen aquí: van en privado a la coordinación y solo queda su número. Rutas de código desde `apps/web/`._

## Frena abrir

### HGR-1 · Dinero · mandado en privado a la coordinación

### HGR-2 · Dinero · mandado en privado a la coordinación

### HGR-3 · La visita sin cargo que el negocio aceptó no se puede reservar si viene de un plan, una emergencia o un servicio que ya no se vende · frena abrir
Dónde: `/cita/C-…/ayuda`, teléfono ES. Pasos: 1) Ayuda › Quedó mal › «Que vuelva sin cargo»; 2) el negocio acepta; 3) «Reservar la visita sin cargo». Se ve: el botón cae en la ficha, sin explicación. En los planes, el panel además le promete al negocio «Al aceptar se pone otra visita sin cargo, la semana siguiente», y no se pone ninguna. Tras un «sí» ya no se puede pedir revisión. Código: `lib/visitas.ts:101-109`, `n/[id]/visita/page.tsx:39`, `cita/[num]/ayuda/AyudaCita.tsx:238`, `app/panel/Citas.tsx` ~405. Repetido con: planes, en pantalla, H-5002 / C-4843 y H-5004 / C-4858. Emergencias, en pantalla, C-4908 / H-5014 y C-4909 / H-5015. Servicio retirado: ejecutado con C-4862 y C-4863.

**Comprobación:** se sostiene. Ni el panel ni el Super Admin pueden crear esa cita; quedan los mensajes o el teléfono.

## Se nota

### HGR-4 · Garantía de meses que la Ayuda solo deja reclamar 7 días · se nota, se resuelve antes de abrir
Dónde: `/cuenta/casas/{casa}` y `/cita/C-…/ayuda`, rama Hogar 2, ES y EN. Se ve: Mi casa «Garantías vigentes · hasta el 24 nov 2027»; Ayuda «se pide hasta 7 días después». Debería verse: poder reclamarla mientras viva (DR-4: «reclamable desde la app»). Código: `lib/ayuda-cita.ts` ~164. Repetido con C-4863 y C-4864 (fechas movidas en la base).

**Comprobación:** cierto. En `main` ninguna pantalla deja declarar garantía; empieza a pasar cuando entre Hogar 2.

### HGR-5 · Al revisar el trabajo dice «GARANTÍA: Pregunta antes de pagar» aunque la cita lleva 1 año · se nota
Rama Hogar 2, ES y EN. La ficha la anuncia y Mi casa la enseña. Código: `lib/citas.ts:613` (solo lee la garantía del estimado). Repetido con C-4863 y C-4864.

**Comprobación:** se sostiene.

### HGR-6 · El negocio cancela, o no llega, a una visita de plan ya cobrada y la app dice «No se cobró nada» · se nota
Cliente (EN): «Nothing was charged»; negocio: «No se había cobrado nada». El plan enseña el cobro de $120. Debería verse: «Tu plan ya la pagó; se repone el…». Código: `cita/[num]/Estado.tsx:68`. Pariente de HOG-5. Repetido con C-4850, C-4846 y C-4860.

**Comprobación:** se acota: la visita se repone y el dinero no se pierde. Es la frase.

### HGR-7 · El recordatorio de una cita de hoy dice que es mañana · se nota
Avisos, ES. Pasos: a las 5:50 AM, cita confirmada para hoy a las 2:00 PM; corre el barrido. Se ve: «Tu cita… es mañana a las 2:00 PM». Código común de todas las citas: `lib/citas-flujo.ts:280` (de 2 a 24 h siempre dice «mañana»). Repetido con C-4877 y C-4878.

**Comprobación:** se sostiene. No lo provocó la prueba.

### HGR-8 · «Al calendario» guarda una visita a la casa con la dirección del negocio · se nota
Código: `cita/[num]/Estado.tsx:248` (solo usa la casa si es Auto a domicilio). Repetido con C-4877 y C-4878.

**Comprobación:** se sostiene.

### HGR-9 · Dinero · mandado en privado a la coordinación

### HGR-10 · Una emergencia cancelada sigue diciendo «Va en camino · llega en unos 40 min» · se nota
`/pre/E-…`, ES y EN. El botón abre una cita cancelada. Debería decir quién la canceló y ofrecer pedir otra. Código: `pre/[num]/Solicitud.tsx:69-72`. Repetido con E-2120 y E-2121.

**Comprobación:** se sostiene.

### HGR-11 · «Algo más» no enseña el impuesto y dice «1 h × $0 = $95» · se nota
«$159.24 · Lona $60.60 · Mano de obra… = $95»: faltan $3.64 a la vista. Código: `cita/[num]/EstimadoCliente.tsx:94`. Repetido con C-4874, C-4876 y C-4881.

**Comprobación:** se sostienen las dos partes.

### HGR-12 · Al negocio no le llega dónde es ni las medidas de un presupuesto · se nota
El cliente marca «Techo» y escribe «30 x 40 pies»; el panel no lo enseña y responde un rango a ciegas. Código: `app/panel/Solicitudes.tsx:112`. Repetido con Q-2107 y Q-2109.

**Comprobación:** se sostiene.

### HGR-13 · «Pasa tu pre-estimado» con un precio que está dentro de lo cotizado · se nota
Reservó con «$245–$295», el precio es $290.50 y sale en amarillo «Over your pre-estimate ($200–$250)»: no cuenta el extra que eligió. Código: `EstimadoCliente.tsx:107`. Repetido con C-4833 y C-4888.

**Comprobación:** se sostiene; el dato con extras ya existe y no se usa.

### HGR-14 · Dinero · mandado en privado a la coordinación

### HGR-15 · «Vendido hoy» marca $0 en un negocio que hoy cerró visitas · se nota
Código: `lib/pedidos.ts:165,174` cuenta solo pedidos; `vendidoHoy` (`lib/cobros.ts:1560`) no lo llama nadie. Repetido en dos negocios.

**Comprobación:** se sostiene.

### HGR-16 · Un plan se pone a la misma hora y con la misma persona que otra visita confirmada · se nota
Código: `lib/planes.ts:162-181` (rama Hogar 2; igual en `main`). Repetido con C-4865 / C-4866 y con dos planes entre sí.

**Comprobación:** se sostiene.

### HGR-17 · El plan promete «Cada visita te llega con lo que se hizo» y no llega nada · se nota
El negocio no tiene dónde escribirlo. Código: `plan/[num]/PlanEstado.tsx:98`. Repetido con C-4843 y C-4844.

**Comprobación:** se sostiene.

### HGR-18 · «Se cobra cada mes el día de tu visita» no es cierto · se nota
La misma pantalla dice visita el 28 ene y cobro el 24 ene. La decisión JP ya cambia la regla (se cobrará el día de la visita); mientras tanto, el texto es falso. Código: `n/[id]/plan/Plan.tsx:54,128`. Repetido con PL-6103 y PL-6104.

**Comprobación:** se acota a esa frase; la ayuda lo dice bien.

### HGR-19 · Un mes devuelto por el equipo desaparece del plan: «Hoy no se cobró nada» · se nota
Código: `lib/planes.ts:1163`. Repetido con PL-6104 y PL-6113. **Comprobación:** se sostiene; el aviso de la devolución sí llega.

### HGR-20 · Si el negocio elegido dice «No puedo», se pierden los presupuestos · se nota
Es AUT-15 en Hogar: `lib/solicitudes.ts:596-611`. Ejecutado con Q-2113 y Q-2114, no visto en pantalla. **Comprobación:** cierto; la cita ofrece «Buscar otra hora», pero sin el precio.

### HGR-34 a HGR-43 · Dinero · mandados en privado a la coordinación

### HGR-44 · Lo que el dueño vende en el alta no llega a su página ni a su panel · se nota, se repite al encender Hogar
Dónde: `/publica`, ES en teléfono y EN en computadora. Se ve: la pantalla final enseña de 5 a 7 servicios con precio («This is how Hazleton neighbors see it today»); la ficha no tiene nada que reservar y el panel dice «Todavía no tienes servicios». Además sugiere servicios de una sola de las especialidades elegidas. Código: `publica/acciones.ts:216`, `lib/onb/datos.ts:177`. Repetido con dos altas.

**Comprobación:** solo pasa con Hogar apagada (LAUNCH 2439). Encendida crea los servicios de verdad y sugiere por todas las especialidades, según el código; hay que repetir el alta al encender.

### HGR-45 · Un negocio de Hogar nuevo queda sin punto en el mapa y acepta reservas de cualquier distancia · se nota
«Llega a tu casa» para una casa en Filadelfia, con «hasta 20 mi» en la ficha. Código: `lib/visitas.ts:216`. Amplía LAUNCH 33-36. Repetido con C-4906 y C-4907.

**Comprobación:** se sostiene: el alta nunca ubica a un negocio a domicilio, salvo Auto. El dueño puede arreglarlo en Dirección, pero nadie se lo dice.

### HGR-46 · La disputa de una visita se cuenta como un pedido, también en la evidencia para el banco · se nota
«Lo que pidió», «Listo para recoger»; no salen «llegó», «precio aprobado» ni «todo bien», que son la mejor prueba. Código: `lib/disputas.ts:182,206`. Repetido con C-4899 y C-4900.

**Comprobación:** se sostiene; la primera línea sí dice «Cita #».

### HGR-47 · El alta dice «En To'Latino desde d 2026» · se nota
En inglés, «since e 2026». Código: `publica/vista.ts:43` (toma una letra del mes). Afecta a todas las categorías. Repetido con dos altas. **Comprobación:** se sostiene.

### HGR-48 · «Se me tapó el baño» no encuentra plomeros, y «clogged toilet» sí · se nota
La clase ya está en `hogar-completa.md:52` (mandato H-2). Cada búsqueda, una vez.

## Menor
- **HGR-21** · Quien perdió la emergencia tiene «Ver la visita», que abre «Esa cita no existe». `app/panel/Solicitudes.tsx:243`. E-2119 y E-2121.
- **HGR-22** · Presupuesto cancelado sin respuestas: «Visita gratis» y «Respuestas 1/1». `pre/[num]/Solicitud.tsx:81,142`. Q-2118 y Q-2125.
- **HGR-23** · Una pieza de más de $20,000 contesta «lleva nombre y precio» en vez del tope. `lib/estimados.ts:189`. C-4833 y C-4891.
- **HGR-24** · Los centavos se pierden en la solicitud y vuelven en la reserva ($186 y $185.50). `lib/solicitudes.ts:42`. P-2106, Q-2107 y E-2119. LAUNCH ya acepta algún redondeo.
- **HGR-25** · Con pre-estimado, el cliente ve «$245–$295» y el Super Admin «$195». Pariente de AUT-36. C-4833 y C-4888.
- **HGR-26** · Transacciones dice que la tarjeta de una cita es solo el depósito, y cobra precios aprobados. `app/admin/Transacciones.tsx:158`.
- **HGR-27** · Tras «No fui yo», la hoja del banco sigue ofreciendo un botón que ya no sirve. `pago/Verificacion.tsx:33,89`. Con el banco de prueba.
- **HGR-28** · Doble toque en «Todo bien»: se cierra y se cobra una sola vez, pero queda «Esta cita ya cambió». `EstimadoCliente.tsx:35-40`.
- **HGR-29** · En camino, la nota del panel dice «Podrás marcar Llegué desde» una hora que ya pasó. `app/panel/Citas.tsx:107-112`.
- **HGR-30** · «Agregar casa»: guardas la dirección, vuelves y no pasó nada; hay que tocar otra vez. `cuenta/casas/Casas.tsx:23`.
- **HGR-31** · El panel enseña como «Próxima visita» la que se terminó hoy. `lib/planes.ts` ~1177.
- **HGR-32** · Plan en pausa por tarjeta: dice «no hay visitas» y lista cuatro; al tercer rechazo no se avisa al negocio. PL-6113, visto una vez.
- **HGR-33** · Solo leído: «No lo hacen» promete otros negocios aunque no haya; «Pagas al recoger» en una visita a casa; el negocio no se entera si la persona cancela una emergencia o un presupuesto antes de elegir; `biz_plan_cambio`, `pq_cerrado` y `em_tomada` no llevan enlace.
- **HGR-49** · Tras perder una disputa, la cita sigue diciendo «Depósito pagado». `cita/[num]/Estado.tsx:211`. Misma clase que CIT-5. Visto una vez.
- **HGR-50** · Recargar en el paso 1 del alta pierde lo elegido, aunque dice «Todo se guarda solo». `Publica.tsx:81`. Tres veces.
- **HGR-51** · Vistos una vez y confirmados en el código: alta en inglés con «EN TO'LATINO» y «23 ENE»; ficha en inglés con la sección «SERVICIOS» (es el dato guardado); el panel saluda a un empleado con el nombre del dueño; la reseña llama «Pedido #» a una visita; dos plazos con la misma promesa en Citas; el caso de Ayuda dice «(depósito)» en una cita sin depósito.

## Ya estaban, y en Hogar siguen igual
HOG-6, HOG-7, CIT-1, POR-7, CAT-10 (Atrás saca de la reserva), AUT-3 (visto en pantalla con C-4833 y C-4855), AUT-11, AUT-17, AUT-33, AUT-34, AUT-35, AUT-37, AUT-40, AUT-41. HOG-5 cambió: la visita pagada ya no se deja cancelar, pero tampoco se puede pasar al mes siguiente. Cayeron al refutarlos, por estar ya escritos: las tres horas de llegada de una emergencia (H-6), las colas del Super Admin que solo miran Auto, los ejemplos de taller al responder, y quitar del equipo a alguien con citas (`carril-equipo.md`, E-4).

## Qué salió bien
67 recorridos con navegador, en teléfono y computadora, español e inglés: la visita entera con depósito; tarjeta rechazada y que pide confirmar; cancelar a tiempo y tarde, por los dos lados; no llegó; vencida; última franja entre dos personas; sin señal; fuera de zona; pre-estimado, tres presupuestos y precio por escrito con sumas a mano; dos negocios que aceptan la misma emergencia; por medida, por hora y «no sé la medida»; plan contratado, cobrado, rechazado y suspendido; garantía sin cargo de una visita normal; ayuda, devoluciones y disputas ganada y perdida; negocio 360; empleado con acceso parcial.

## Qué no se probó
- **Licencias** de punta a punta: hoy ningún oficio de Hogar las pide (7 sugeridos apagados, 0 reglas por estado).
- Stripe de verdad: todo fue con el simulador. Correos y SMS reales.
- Hogar encendida: el alta y los servicios sugeridos hay que repetirlos entonces.
- Trabajo por etapas: no está construido (H-4b).
- Planes: tarjeta que pide confirmar, reanudar uno en pausa, cambio de quién va, sin señal, visita sin marcar 48 h con el negocio suspendido.
- Aceptar la invitación al equipo desde el teléfono y qué puede tocar un empleado; guardar horario, zona, tarifas y plazos.
- Contactar, Guardar, Compartir y los filtros de `/c/hogar`; fotos de un servicio; Super Admin en inglés.
- Emergencia aceptada cerca de medianoche o pedida desde la ficha; renta de herramienta.
- Las fechas de los planes y los plazos vencidos se adelantaron en la base local.

---

# Repetición sobre 576ed3d8e («citas + Belleza» ya servido) · 25 dic 2026

_Copia local limpia de 576ed3d8e (731 migraciones), con Hogar encendida como en el sandbox. No se miró el sandbox servido. Teléfono y computadora, español e inglés, con el simulador de pagos. Solo se recorrió y se anotó; no se arregló nada._
_«Pendiente» quiere decir que hoy falla y que su arreglo está escrito en `eb03567c5` (Hogar 2, KG + JP), que en esa rama sigue sin aplicar ni verificar. Aquí ese arreglo solo se leyó. Los de dinero llevan solo su número; el detalle va en privado._

## Los tres números
Son 56 puntos: HGR-1 a HGR-51, HOG-5, HOG-6, HOG-7, S-88 y GUA-2.

| Vistos bien | Fallan | Pendientes de otra subida |
|---|---|---|
| **33** | **12** | **11** |

- **Bien (33):** HGR-1, 2, 4, 5, 7, 8, 9, 10, 12, 13, 14, 20, 21, 22, 23, 26, 28, 29, 34, 39, 40, 41, 42, 43, 44, 45, 47, 48, 50; HOG-6, HOG-7, S-88 y GUA-2.
- **Fallan, sin arreglo escrito que hayamos encontrado (12):** HGR-3, 11, 15, 24, 25, 27, 30, 33, 38, 46, 49 y 51.
- **Pendientes de `eb03567c5` (11):** HGR-6, 16, 17, 18, 19, 31, 32, 35, 36, 37 y HOG-5.

De los tres que frenaban abrir, HGR-1 y HGR-2 quedaron bien. **HGR-3 sigue frenando.**

## Lo que falla
- **HGR-3 · frena abrir.** La visita sin cargo de un servicio normal ya se reserva a $0 y una sola vez (C-4916). Si viene de una emergencia (C-4894), de un servicio retirado (C-4905) o de un plan (C-4901, C-4903), «Reservar la visita sin cargo» cae en la ficha sin explicación. En los planes, el panel promete «Al aceptar se pone otra visita sin cargo, la semana siguiente» y no se pone ninguna. `lib/visitas.ts:109`, `app/panel/Citas.tsx:573`.
- **HGR-11 · la mitad.** «1 h × $0» ya está bien. La tarjeta «Algo más · tu OK» sigue sin enseñar el impuesto: $60.60 + $47.50 y total $111.74 (C-4905). `cita/[num]/EstimadoCliente.tsx:120`.
- **HGR-15 · arreglado en Autos A2 (AUT-83), según la coordinación; falta subir y volver a mirarlo.** «Vendido hoy» sigue en $0. La cuenta nueva (`vendidoHoy`) da bien: $95 y $420 en los dos negocios mirados. Pero el panel solo la carga en negocios de comida (`panel/[id]/[[...r]]/page.tsx:176`). Por ese código, les pasa a todas las categorías sin comida. `c6-vendido-base` prueba la cuenta, no la pantalla: por eso está en verde.
- **HGR-24 · solo el panel.** El cliente ve «$185.50–$240.50» y el panel «$186–$241» (Q-2110). `app/panel/Solicitudes.tsx:19`.
- **HGR-25.** El cliente ve «$245–$295»; el panel y el Super Admin, $600, que es el mínimo del servicio por medida (C-4933).
- **HGR-27.** Tras «No fui yo», la hoja del banco sigue con sus dos botones, que ya solo contestan que la verificación venció. `pago/Verificacion.tsx`.
- **HGR-30.** «Agregar casa»: se guarda la dirección, se vuelve a la lista y no se abre nada. `cuenta/casas/Casas.tsx:24`.
- **HGR-33 · en parte.** Ya está bien el aviso al negocio cuando la persona cancela antes de elegir, y no volvimos a ver «Pagas al recoger». Falla: «No lo hacen» promete «Te dejamos negocios de la ciudad que sí lo hacen» sin haber ninguno (P-2114, P-2115; `pre/[num]/Solicitud.tsx:52`), y siguen sin enlace `biz_plan_cambio` (`lib/planes.ts:1346`), `pq_cerrado` y `em_tomada` (`lib/solicitudes.ts:680` y `:1598`).
- **HGR-38 · Dinero.** Falla; visto una vez y confirmado en el código. Detalle en privado.
- **HGR-46.** La disputa de una visita todavía se cuenta como un pedido: «Lo que pidió», «Listo para recoger», sin la llegada, el precio aprobado ni el «todo bien» (C-4917). `lib/disputas.ts:259-295`.
- **HGR-49.** Con la disputa perdida, la cita terminada dice «Depósito pagado · $50» y más abajo «Pagaste en total $0» (C-4934, teléfono ES y computadora EN). El texto «Te lo devolvió tu banco» existe, pero no sale en una cita terminada. `cita/[num]/Estado.tsx:263`.
- **HGR-51 · en parte.** Bien: el alta en inglés y «(depósito)» en una cita sin depósito. La sección «SERVICIOS» es un dato guardado y no se repitió. Falla: el panel saluda a un empleado con el nombre del dueño (`lib/panel.ts:139`), la reseña llama «Pedido #C-4932» a una visita (`n/[id]/Resenas.tsx:350`) y Citas enseña dos plazos con la misma promesa.

## Nuevos
Con segunda comprobación, en captura o en el código:
- **HGR-52 · casi frena · ARREGLADO en `59511a437`** (sobre Autos A2; falta subir). En teléfono, la lista de Servicios del panel no se puede leer: los nombres salen a una letra por línea y la página se desborda. Pasa con todo servicio sin precio de Precio cerrado, Presupuesto, Emergencia y Visita, o sea, en todo negocio recién dado de alta. También con precio, cuando «El precio depende de la medida». En computadora está bien. `packages/ui/src/panel/Bloques.tsx:364-385`, `app/panel/Oficios.tsx:114`.
- **HGR-53 · se nota.** Alta a domicilio con una dirección que no se encuentra: el aviso dice «Si la dejas así, publicas igual», pero Publicar no publica y regresa al paso 4. `publica/PasosDE.tsx:107` contra `publica/acciones.ts:278`.
- **HGR-54 · se nota.** El panel de una visita de plan dice «TOTAL Por definir» y «Cobras el resto al terminar», cuando la paga el plan. `app/panel/Citas.tsx:166` y `:480`.
- **HGR-55 · menor.** La Ayuda ofrece «No me devolvieron el depósito» en una visita sin depósito. `cita/[num]/ayuda/AyudaCita.tsx`.
- **HGR-56 · se nota.** El Compa ofrece «Pedir otra hora · Lo pides desde tu cita» en visitas de plan ya pagadas, que no tienen ese botón. En las que reponen otra sí lo tienen (C-4909 y C-4929). `lib/compa/hoja.ts:121`.
- **HGR-57 · se nota.** El panel dice «5 de 5 se ven en tu página» y debajo pide poner precio a 3 que no salen. `app/panel/Oficios.tsx:85`.

Vistos por una sola persona, sin segunda comprobación:
- **HGR-58 · menores.** Panel en inglés con los servicios en español, «$0/room» y «minimum $0»; el aviso de una solicitud cerrada conserva el título «Te piden un presupuesto»; «¿Dónde es?» no ofrece «Techo» aunque se marcó al pedir; «No respondió» en quien se cerró porque se reservó con otro; «Se mandó a varios negocios 24/7» cuando fue a uno.

## Para que Revisión lo mire aparte
Quien hizo esta repetición escribió también estos arreglos: HGR-10, 14, 20, 21, 22, 26, 34, 40, 41 y 42 (con AUT-88). Los diez salieron bien, y conviene que los mire otra sesión. S-103, S-109 y S-124 son de la misma mano y no se volvieron a recorrer aquí. SOP-1 (`8896f236d`) no está en 576ed3d8e.

## Qué no se probó
- Los once pendientes con su arreglo puesto: hay que repetirlos cuando `eb03567c5` se una.
- HGR-20 con dos precios vivos a la vez; HGR-8 en teléfono; HGR-51 (reseña) en computadora; S-88 con la segunda «No había nadie» del mes y con dos personas a la vez.
- HGR-39 en el Super Admin. La pérdida parcial de la disputa se puso por SQL.
- Trabajo por etapas (H-4b): no está construido. Licencias, Stripe de verdad, correos y SMS reales: igual que la primera vez.
- Las horas, los cobros y los «terminado» se adelantaron por SQL en la base local. La base local no tiene direcciones, así que el alta se terminó con un punto de prueba.
