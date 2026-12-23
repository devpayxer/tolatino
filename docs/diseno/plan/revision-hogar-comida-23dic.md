# Revisión de Hogar y Comida en pantalla · 23 dic 2026

Hecha sobre la app de pruebas del commit 204bd036. Cada punto lo encontró un ayudante y lo comprobó otro. Lo que no está en esta lista se entregó aparte.

## Auto (13)

### hogar-negocio-2 · grave · Un negocio «a domicilio» nuevo no tiene punto: la zona de 20 millas no se aplica y una casa en Philadelphia recibe «Llega a tu casa» y emergencia

- **Pasos:** 1) Alta de Hogar con «Voy a domicilio» (viene marcado; no pide dirección) y 20 millas. 2) Cliente con casa en 100 Market St, 19103 (unas 90 millas). 3) Abrir la ficha, Reservar y /emergencia, «Fuga que no para».
- **Pasa:** El negocio queda con geo vacío. La ficha y la reserva dicen «Llega a tu casa» y dejan seguir. Emergencia dice «Puede ir 1 negocio Pro 24/7 · $150», que es este. Los 18 de ejemplo sin dueño no lo enseñan porque todos tienen punto. En el panel, la emergencia y el pre-estimado salen sin millas: «CASA: Zona aproximada», sin zona ni pueblo, junto a «Aceptar · salgo ahora». Leído: ese negocio además nunca sale en «Llama directo», que exige punto.
- **Debía:** El alta pide una dirección base o un punto (privado) aunque sea a domicilio, o usa el centro de la ciudad con la zona elegida. Sin punto no se promete «Llega a tu casa» ni se le despacha.
- **Dónde:** apps/web/lib/oficios-publico.ts:159; apps/web/lib/visitas.ts:212; apps/web/lib/solicitudes.ts:80,659,1181 (sin punto = siempre en zona); apps/web/app/panel/Solicitudes.tsx:233
- **Comprobado:** VISTO: el negocio creado por el alta tiene geo vacío y zona de 20 millas. Con una casa en 100 Market St, 19103 (Philadelphia), su ficha dice «Llega a tu casa» y /emergencia dice «Puede ir 1 negocio Pro 24/7 · $150»; la urgencia E-2121 se le mandó de verdad. Código: «b.geo_publico is null» cuenta como dentro de la zona en oficios-publico.ts (misCasas), visitas.ts y solicitudes.ts (casa, candHogar y candEm). Auto sí exige punto en urgencias y lo pide en «Lo que sigue». H-1b lo exige solo en «Llama directo».
- **Arreglo propuesto:** Pedir en el alta una dirección base privada, o usar el centro de la ciudad con su zona. Mientras no haya punto, no prometer «Llega a tu casa» ni despachar urgencias, y avisarlo en «Lo que sigue». Poner punto a los negocios que ya no lo tienen.

### hogar-negocio-3 · grave · El técnico invitado no ve sus visitas, no puede marcar «Voy en camino» ni «Llegué», y no le llega aviso cuando le pasan una

- **Pasos:** 1) Dueño: Equipo, Invitar a Tito. 2) Tito entra con su teléfono y acepta en /e/<código>. 3) Dueño: abre una cita confirmada, «Pasarla» a Tito. 4) Tito abre su cuenta y el panel.
- **Pasa:** Tito queda con panel_access vacío. Su panel solo tiene «Más»: ni Hoy ni Clientes. Su cuenta le dice «TU NEGOCIO · ABRIR MI PANEL». El aviso cita_pasada le llega solo al cliente («Tito te atiende»). Ninguna pantalla deja al dueño darle acceso (no encontré en el código quién escriba panel_access para un empleado).
- **Debía:** El técnico recibe aviso y ve sus visitas (hora, dirección, cómo entrar) con «Voy en camino», «Llegué» y «Terminé», como en Housecall Pro o Jobber. Misma clase en Auto, Belleza y todo equipo con empleados.
- **Dónde:** apps/web/lib/equipo-invitacion.ts:68-70 (aceptar no da panel_access); apps/web/lib/panel.ts:33; apps/web/lib/citas-negocio.ts:107; apps/web/app/(app)/cuenta/Inicio.tsx:96
- **Comprobado:** VISTO: un miembro activo con panel_access vacío (como quedó el técnico que el revisor invitó de verdad) abre /panel/<negocio>/hoy y cae en «Más». Al pasarle una cita, ningún aviso para él y cita_pasada solo al cliente. Código: aceptarEquipo no escribe panel_access; solo lo escriben los cambios de dueño y las bajas. El acceso ya está anotado en LAUNCH 2279 (PERM, 9w-12: «hoy no hay UI… Pide pieza de diseño»). H-6 trae «la agenda del equipo», pero ni el aviso ni el acceso están escritos en un mandato. Pasa en toda categoría con empleados.
- **Arreglo propuesto:** Al aceptar, dar al técnico una vista de sus propias citas (hora, dirección, Voy, Llegué, Terminé) y mandarle aviso cuando le toca o le pasan una. Escribirlo en H-6 junto con lo de LAUNCH 2279.

### hogar-negocio-4 · grave · El negocio cancela una emergencia aceptada y la página de la emergencia sigue diciendo «Aceptó · va en camino, llega en unos 60 min»

- **Pasos:** 1) Cliente pide «Fuga que no para». 2) El negocio toca «Aceptar · salgo ahora». 3) El negocio abre la cita y la cancela con un motivo. 4) Cliente abre otra vez /pre/E-2117.
- **Pasa:** La cita dice «El negocio canceló tu cita», pero /pre/E-2117 sigue con «ACEPTÓ · VA EN CAMINO · Llega en unos 60 min. Salida $150» y «En camino». No ofrece pedir a otro. En la cita, «Buscar otra hora» lleva a la ficha del mismo negocio que canceló, no a volver a pedir la urgencia.
- **Debía:** La emergencia pasa a «cancelada» (o se vuelve a despachar sola) con «Pedir ayuda otra vez» y «Llama directo». Revisar lo mismo con la grúa de Auto y con «No llegó».
- **Dónde:** apps/web/app/(app)/pre/[num]/Solicitud.tsx:69 (la solicitud queda «taken» y la pantalla no mira la cita)
- **Comprobado:** VISTO: el negocio canceló la cita de la urgencia E-2120 con motivo y /pre/E-2120 sigue diciendo «ACEPTÓ · VA EN CAMINO · Llega en unos 60 min» con el botón «Ver en camino». Código: Solicitud.tsx saca el estado solo de s.st = 'taken' y no mira la cita; nada actualiza service_requests al cancelar. Al cliente sí le llega el aviso de la cita cancelada, pero la página de la urgencia le miente cuando más lo necesita. La grúa de Auto usa la misma pantalla (leído).
- **Arreglo propuesto:** Que /pre lea el estado de la cita: si se canceló o nadie llegó, decirlo y ofrecer «Pedir ayuda otra vez» y «Llama directo». La cita cancelada debe ofrecer lo mismo en lugar de «Buscar otra hora».

### dinero-3 · importante · La visita dice «Si no dices nada en 48 horas, se cierra sola», pero con una Ayuda ya contestada no se cierra y la sobra del depósito no vuelve

- **Pasos:** 1. Visita de Hogar de $30 con $50 de depósito pagado, marcada «Listo» hace 100 horas. 2. El cliente pidió Ayuda y el negocio ya contestó que no, hace 99 horas. 3. Nadie toca nada más. 4. Abrir la página de la cita, que corre el cierre automático. Al lado, la misma visita sin Ayuda. (Las citas, la Ayuda y las horas se pusieron por SQL; el cierre es el de la app. Guion t2.cjs.)
- **Pasa:** La que no tiene Ayuda se cerró y devolvió $20. La otra (C-4909) sigue en «TERMINADO», no volvió nada, y la página promete a la vez «Vuelven $20 a tu tarjeta» y «Si no dices nada en 48 horas, se cierra sola», aunque pasaron 100. Al contestar «no», el cliente solo puede tocar «Todo bien» o pedir que To'Latino revise. No se encontró nada que cierre solo una Ayuda contestada, ni un recordatorio para ninguno de los dos. Lo mismo pasa con lo aprobado que está retenido: no se le cobra al cliente (leído).
- **Debía:** Cuando el negocio ya contestó, contar un plazo desde esa respuesta y cerrar, como ya se hace con «No me atendieron» (RECLAMO_ABIERTO, citas-salidas.ts:166-167). Mientras tanto, la página no debe prometer que se cierra sola. Que no se cierre con una Ayuda sin contestar sí está decidido y está bien.
- **Dónde:** apps/web/lib/citas-salidas.ts:216-218 (LISTA pide que la Ayuda esté «resolved») y apps/web/app/(app)/cita/[num]/Estado.tsx:115 (el texto sale siempre). También Auto a domicilio, que usa la misma regla
- **Comprobado:** VISTO: dos visitas de $30 con $50 de depósito, «Listo» hace 100 horas, y corrí el barrido de la app. La que no tiene Ayuda quedó done. La que tiene una Ayuda contestada hace 98 horas siguió confirmed/ready, y su página dice «Vuelven $20 a tu tarjeta… Si no dices nada en 48 horas, se cierra sola». Código: LISTA, en lib/citas-salidas.ts, exige que no haya ayuda con status <> 'resolved', y no hallé nada que resuelva sola una Ayuda contestada. El comentario del código («Con una Ayuda sin resolver no se cierra: primero se contesta») solo explica el caso sin contestar. Es de lo ya servido en H-1a.
- **Arreglo propuesto:** Dejar cerrar cuando la Ayuda está contestada y pasaron 48 horas desde reply_at, como ya hace RECLAMO_ABIERTO. Con la Ayuda abierta o escalada, no enseñar «se cierra sola» en Estado.tsx.

### dinero-5 · importante · El panel dice «TOTAL $0» en una visita con $318 aprobados y retenidos, mientras el cliente ve $262

- **Pasos:** 1. Visita de Hogar con presupuesto gratis. 2. El negocio manda un precio de dos líneas ($106 y $212) y el cliente las aprueba con tarjeta. 3. El negocio baja la primera a $50 en «Lo final». 4. Comparar el detalle del panel con la página del cliente (guion t3.cjs).
- **Pasa:** Panel: «TOTAL $0» arriba, y abajo «APROBADO $318», «RETENIDO EN SU TARJETA $318», «POR COBRAR EN PERSONA $0». Los $262 que de verdad se van a cobrar no salen como total en el panel hasta cerrar. Página del cliente: «TOTAL $262». Al cerrar se cobró bien ($262, y se soltaron $56), y ahí el panel pasa a $262.
- **Debía:** El panel y la página deben enseñar el mismo total mientras la visita está abierta, con lo aprobado y lo final. Seguramente pasa igual en Auto, que usa la misma pantalla (no probado).
- **Dónde:** apps/web/app/panel/Citas.tsx:183 (pinta x.total; en la base total_cents sigue en 0 hasta cerrar). El cliente ve lo que da la función cita_total_final
- **Comprobado:** VISTO: con $318 aprobados y la primera línea bajada a $50, el panel dice «TOTAL $0 · APROBADO $318 · RETENIDO EN SU TARJETA $318 · POR COBRAR EN PERSONA $0» y la página del cliente «TOTAL $262». Código: app/panel/Citas.tsx pinta x.total, que es total_cents y sigue en 0 hasta cerrar. D4 arregló el total al cerrar, no el de la cita abierta. Auto usa la misma pantalla (leído).
- **Arreglo propuesto:** En el detalle del panel, usar est.dinero.final (o cita_total_final) como TOTAL cuando haya estimado o «algo más». Revisar también las listas que lean total_cents de citas abiertas.

### hogar-cliente-1 · importante · Por medida, la opción de tamaño se cobra otra vez por cada pie²: un hueco de 20 pie² sale en $1,470

- **Pasos:** Teléfono. En un negocio de Hogar con copia de los servicios de ejemplo: Servicios > Hueco en la pared > elegir «10–30 pie² +$70» > Elegir franja > escribir 20 en «¿Cuánto mide?». Repetido en inglés con Paint a room > Large room > 400.
- **Pasa:** La pantalla muestra «20 × $73.50 = $1,470» (precio de $3.50 por pie² más los $70 de la opción, por cada pie²). Con Pintar un cuarto, «cuarto grande» y 400 pie² da un estimado de $60,800 y pide un presupuesto. La hoja anterior decía «Desde $150». Los datos de ejemplo traen lo mismo en Hermanos Díaz, y opciones parecidas en Limpieza de ductos (¿cuántas salidas?) y «Preparar apartamento» (¿cuántos cuartos?); esos dos casos solo los leí en los datos.
- **Debía:** La opción de tamaño no debe multiplicarse por la medida: o se pregunta la medida o se elige el tramo, no las dos cosas. Los $70 serían un recargo único.
- **Dónde:** apps/web/lib/visitas.ts (calcularVisita, unit = precio + opciones y base = unit × n, hacia las líneas 55-65); apps/web/app/(app)/n/[id]/visita/Visita.tsx (~línea 90, total = max(unitC × cant, mínimo)); infra/pruebas/semilla/0013_hogar_auto.sql:445,500,896,911.
- **Comprobado:** Miré la captura del revisor («20 × $73.50 = $1,470») y leí calcularVisita: unit = precio + opciones y base = unit × n. El motor hace lo que dice su plan (H-1a, P1 regla 2) y la ayuda («El total es (precio + opciones) × cantidad»), bien para una opción por unidad. Lo que está mal son los servicios de ejemplo (semilla 0013: Hueco en la pared, Pintar un cuarto, Limpieza de ductos), que preguntan el tamaño como opción y otra vez como medida. No lo pongo grave porque hoy el dueño no puede crear esas opciones (la ayuda dice «escríbenos y lo hacemos») y la semilla no va a producción. H-2 abre las «opciones con precio», y ahí sí llegaría a negocios reales.
- **Arreglo propuesto:** Quitar ya de la semilla la opción de tamaño en los servicios por medida. En H-2, distinguir la opción «por unidad» de la de «una sola vez», y no dejar una opción de tamaño en un servicio que ya pide la medida.

### hogar-cliente-2 · importante · Aprobar un arreglo pequeño sale más barato que no aprobar nada: la visita de $89 desaparece

- **Pasos:** Cita de «Visita y diagnóstico» de $89. El negocio marca Llegué, manda el precio con una línea de $31.80 y el cliente la aprueba, el negocio marca Terminé y el cliente toca «Todo bien».
- **Pasa:** La cuenta fue: trabajos $31.80 + visita $89 − «la visita se descuenta» $89 = $31.80, y se cobraron $31.80 a la tarjeta. Si el cliente no aprueba nada paga $89. El negocio pierde $57.20 por ir y además arreglar.
- **Debía:** El descuento de la visita debe ser como máximo lo aprobado (se paga el mayor entre la visita y el arreglo), o la regla debe decirse claro antes de aprobar. Puede venir así del diseño; conviene que lo decida el fundador.
- **Dónde:** apps/web/lib/estimados.ts:56-61 (credit = subtotal) y :114 (final = base − crédito + aprobado); apps/web/app/(app)/cita/[num]/EstimadoCliente.tsx:119-122
- **Comprobado:** VISTO: visita de $89, una línea de $31.80 aprobada, cita cerrada: total_cents 3180 y cobrado 3180. Sin aprobar nada, la pantalla retiene $89. El descuento entero es a propósito (D2 en citas-dinero-salidas.md; ayuda estimado-linea-por-linea: «se descuenta siempre»; el diseño usa la misma fórmula), pero ningún documento habla del arreglo que cuesta menos que la visita. No es un error de cálculo: es un caso sin decidir, y pasa igual con el diagnóstico de Auto.
- **Arreglo propuesto:** Que lo decida el fundador. Recomendado: descontar como máximo lo aprobado, o sea pagar el mayor entre la visita y el arreglo, y decirlo antes de aprobar. Toca regla(), dineroDe y cita_total_final a la vez.

### hogar-cliente-5 · importante · La ficha dice «Desde $2» aunque el mínimo de ese servicio es $350

- **Pasos:** Abrir la ficha de un negocio de Hogar con servicios por pie² (Pintar un cuarto, $2 por pie², mínimo $350).
- **Pasa:** La barra fija de abajo dice «Desde $2». Nada se puede contratar por $2: el más barato de ese servicio son $350. Pasa igual con cualquier precio por unidad; la tarjeta de categoría usa la misma función (eso solo leído).
- **Debía:** Para lo que va por medida u hora, el «Desde» debe usar el mínimo cobrable.
- **Dónde:** apps/web/lib/oficios-texto.ts:155-158 (desdeDe devuelve el precio por unidad); apps/web/app/(app)/n/[id]/Oficios.tsx:159-161.
- **Comprobado:** Miré la captura mio-ficha.png: la barra dice «Desde $2» en un negocio donde lo más barato visible es $89. Código: desdeDe (lib/oficios-texto.ts) devuelve s.cents para 'area' y no mira el mínimo; Oficios.tsx toma el menor. REFUTADA la parte de la tarjeta de categoría: EXTRAS, en lib/categoria.ts, solo calcula «desde» para Belleza y Auto, no para Hogar.
- **Arreglo propuesto:** En desdeDe, para 'area' devolver el mayor entre el precio y cobroMinimo; sin mínimo, no contarlo o decir «$2 por pie²».

### hogar-negocio-5 · importante · El «algo más» le enseña al cliente «Mano de obra 0.5 h × $0 = $47.50»

- **Pasos:** 1) Reservar un precio cerrado (Reparación de fuga, $120). 2) Negocio: En camino, Llegué, Empezar, «Encontré algo más» con material $40 y 0.5 h. 3) Cliente abre la cita.
- **Pasa:** Dice «× $0 = $47.50», antes de aprobar, ya aprobado y en la cita terminada, en español y en inglés. Pasa cuando no hubo estimado antes: la tarifa sale de `est`, que es nulo. Además, al bajar lo final a $50, el desglose sigue mostrando $40 + $47.50 + $2.40.
- **Debía:** «0.5 h × $95 = $47.50», con la tarifa guardada en la línea. Aplica igual en Auto.
- **Dónde:** apps/web/app/(app)/cita/[num]/EstimadoCliente.tsx:92 (est?.rate ?? 0); apps/web/lib/estimados.ts:100
- **Comprobado:** Miré la captura cli-algomas.png: «Mano de obra 0.5 h × $0 = $47.50», justo encima de «Sí, hazlo · +$89.90». Mi intento por acción no pasó porque «algo más» exige foto. Código: EstimadoCliente.tsx:92 usa est?.rate ?? 0, y sin estimado previo est es nulo (estadoEstimado). El monto está bien; el desglose no. Pasa en cualquier precio cerrado, también en Auto. Lo del desglose que no baja con lo final es lo mismo que dinero-6.
- **Arreglo propuesto:** Sacar la tarifa de la línea (lab ÷ hrs) o mandarla desde el servidor; nunca caer a 0.

### dinero-6 · menor · Cuando el negocio baja el precio, la cuenta del cliente no cuadra y nadie le avisa

- **Pasos:** Con la visita del hallazgo anterior, abrir la página del cliente después de que el negocio baja una línea de $106 a $50 (guion t3.cjs).
- **Pasa:** La línea dice $50, pero debajo sigue «Pieza $100 · Impuesto $6». Las líneas suman $262 y la fila de abajo dice «Trabajos aprobados $318». En «Tu dinero», $50 más $212 terminan en «RETENIDO AHORA $318», con el texto «Se cobra al final solo lo que aprobaste», sin decir que serán $262 y que $56 se sueltan. No llegó ningún aviso de la rebaja (0 avisos nuevos). En «Listo» sí sale bien «LO FINAL $262».
- **Debía:** Decir en ese momento «Bajó a $50 (aprobaste $106)», que se cobrarán $262 y que se sueltan $56, y mandar un aviso corto.
- **Dónde:** apps/web/app/(app)/cita/[num]/EstimadoCliente.tsx:120 y 168-173; apps/web/lib/estimados.ts:387-407 (ajustarFinal no avisa)
- **Comprobado:** VISTO: tras la rebaja, la página del cliente dice «Cambiar llave $50 … Pieza $100 … Impuesto $6», «Trabajos aprobados $318» y «RETENIDO AHORA $318», con TOTAL $262. Avisos nuevos al cliente: 0. Código: EstimadoCliente.tsx suma l.tot en «Trabajos aprobados» y l.final en «Tu dinero»; ajustarFinal, en lib/estimados.ts, no avisa. El cobro final sale bien, así que es confusión, no dinero mal cobrado.
- **Arreglo propuesto:** Enseñar «Bajó a $50 (aprobaste $106)», sumar lo final en las dos partes y mandar un aviso corto al bajar el precio.

### dinero-7 · menor · «Lo final» puede dar error y aun así guardar una parte de la rebaja, sin historial ni auditoría

- **Pasos:** 1. Visita con dos líneas aprobadas ($106 y $212). 2. Llamar a la acción finalAjustar con la primera en $50 y la segunda en $900 (guion t1.cjs). La pantalla normal apaga el botón cuando un monto pasa de lo aprobado, así que por ahí es difícil llegar.
- **Pasa:** Responde «Lo final no puede pasar lo aprobado ($212)», pero la primera línea quedó en $50 y el total final bajó a $262. No quedó evento en el historial (0) ni auditoría (0).
- **Debía:** Todo o nada: revisar todas las líneas antes de guardar la primera. El guardián sinRetornoTrasEscribir no lo ve porque mira el orden del texto y aquí la escritura está dentro de un bucle. Al buscar la misma forma en lib y app salió un caso más: apartados de Tiendas, «Sí, la otra talla» con dos artículos; si la segunda talla se acabó, la primera ya quedó descontada y aceptada (solo leído).
- **Dónde:** apps/web/lib/estimados.ts:396-403; misma clase en apps/web/lib/apartados.ts:622-628; el guardián, en guardianes/run.mjs:32077
- **Comprobado:** VISTO: finalAjustar con $50 y $900 respondió «Lo final no puede pasar lo aprobado ($212)», pero en la base la primera línea quedó en 5000 y no hubo ningún evento final_adjusted. Código: el return del bucle de ajustarFinal sale después de un update, y tx() hace commit con cualquier retorno. El caso hermano también está en el código (LEÍDO, no probado): en lib/apartados.ts, «otraTalla» descuenta existencias de la primera línea y luego puede devolver no(). Ese sí puede pasarle a un cliente, porque basta con que la segunda talla se acabe. La parte de apartados le toca a Productos.
- **Arreglo propuesto:** Validar todas las líneas antes del primer update, o lanzar un error para que se deshaga todo. Hacer lo mismo en apartados y que el guardián sinRetornoTrasEscribir también vea los bucles.

### admin-avisos-3 · menor · Al rechazar una cita, el aviso dice «Te devolvemos $20» y la pantalla dice que no se cobró nada

- **Pasos:** Cita de Hogar pendiente con $20 retenidos. El negocio toca «No puedo». Mirar los avisos del cliente y abrir /cita/C-4923.
- **Pasa:** Aviso cita_no: «…no pudo tomar tu cita… Te devolvemos $20 del depósito.». El otro aviso dice «Liberamos $20 retenidos» y la página dice «No se cobró nada: se soltó la retención de $20».
- **Debía:** Decir que se soltó la retención (no hay devolución). La persona esperará un reembolso que no existe. Por el código, igual en cita_exp (venció sin respuesta) y cita_alt_fin (venció la otra hora).
- **Dónde:** apps/web/lib/citas-flujo.ts:100-102 (devL/devS); usos en 226, 231 y 329
- **Comprobado:** VISTO: rechacé una cita con $20 retenidos. Aviso cita_no: «…Te devolvemos $20 del depósito.»; aviso pay_released: «Liberamos $20 retenidos…»; la página: «No se cobró nada: se soltó la retención de $20 de tu tarjeta». Código: devL y devS en lib/citas-flujo.ts, usados igual en cita_exp y cita_alt_fin (leído). Vale para toda categoría con depósito. El dinero se mueve bien, solo el texto está mal; por eso la bajo a menor.
- **Arreglo propuesto:** Cambiar devL a «No se cobró nada: se soltó la retención de $X de tu tarjeta». El texto es solo español: pasarlo a ES/EN, como los demás.

### hogar-cliente-7 · menor · «No hacer nada» retiene $89 en la tarjeta

- **Pasos:** Visita de $89 sin depósito > el negocio manda el precio > el cliente toca «Solo la visita: pago $89 y lo dejo así» > botón «No hacer nada».
- **Pasa:** Se retienen $89 en la tarjeta. Encima del botón se lee «Se retiene al aprobar $89», pero el botón dice «No hacer nada» y antes decía «Pagas $89 en el negocio al terminar». Después la pantalla dice «TERMINADO», «APROBADO $89» y «Revisa el trabajo antes de pagar», sin que hubiera trabajo.
- **Debía:** Un botón que diga lo que hace (por ejemplo «Pagar solo la visita · $89») y una pantalla final que hable de la visita, no de un trabajo.
- **Dónde:** apps/web/app/(app)/cita/[num]/EstimadoCliente.tsx (botón de aprobar con 0 trabajos y bloque «Al terminar»)
- **Comprobado:** VISTO en mi cita: con nada marcado sale «Trabajos aprobados $0 · Visita $89 · SE RETIENE AL APROBAR $89» y debajo el botón «No hacer nada». Las capturas del revisor (solo1.png y solo2.png) muestran que retiene $89 y que después pide «Revisa el trabajo antes de pagar». Código: EstimadoCliente.tsx, botón con selL.length = 0. Auto tiene lo mismo con «No hacer arreglos». Cobrar la visita es correcto; lo malo es el nombre del botón.
- **Arreglo propuesto:** Cuando hay algo que cobrar, el botón dice «Pagar solo la visita · $89» (en Auto, el diagnóstico) y el estado final habla de la visita, no del trabajo.

## Comida 2 (17)

### dinero-2 · importante · Si se devuelve todo y se cancela el pedido a la vez, el cliente recibe dos avisos contrarios y el equipo una alerta falsa que le pide devolver otra vez

- **Pasos:** 1. Pedido de Comida con tarjeta, ya aceptado y cobrado ($13.59). 2. En el panel, casi en el mismo segundo, una persona toca «Devolver dinero» por el total y otra (o la misma en otro teléfono) toca «Cancelar pedido». Pasó en las 2 veces que se miraron los avisos (pedidos 1111 y 1115; guiones t5.cjs y t7.cjs).
- **Pasa:** El dinero salió bien, una sola vez ($13.59 en el libro y en la pasarela simulada). Pero el cliente recibe «Te devolvimos $13.59 a tu Visa» y enseguida «canceló tu pedido... La devolución de $13.59 no salió: el equipo de To'Latino ya tiene el aviso para resolverlo contigo». Al equipo le llega una alerta refund_stuck: «El cliente no la recibió: revisa el cobro en Stripe y devuélvela».
- **Debía:** Antes de decir «no salió», volver a leer el cobro: si ya está devuelto entero, decir «Ya se te había devuelto todo lo cobrado», que es lo que sale cuando se hace una cosa después de la otra (comprobado), y no abrir alerta. Una alerta falsa invita a pagar dos veces a mano.
- **Dónde:** apps/web/lib/cobros.ts:1123-1165 (devolverAlCancelar usa el saldo leído antes; si devolverPago dice que no y no hay fila con su llave, da «fallida» y alerta sin releer el cobro). La misma función la usan encargos.ts:324, citas-flujo.ts:541, citas-salidas.ts:125, citas-no-atendida.ts:53, fiestas-reservas.ts:378 y 448, noche-reservas.ts:356 y 412, inscripciones.ts:389 y 507, viajes.ts:391 y 521, evento-privado.ts:349-357 (en esos, solo leído)
- **Comprobado:** VISTO: repetí el caso. Una cosa después de la otra (pedido 1128) sale bien: «Ya se te había devuelto todo lo cobrado». Las dos a la vez (pedido 1137): el cliente recibe «Te devolvimos $13.59» y también «La devolución de $13.59 no salió»; en el libro y en la pasarela simulada hay una sola devolución de 1359 centavos, y se abrió una alerta refund_stuck que pide revisarla y devolverla. El dinero no se movió dos veces. Código: lib/cobros.ts:1123-1165 usa el saldo leído antes y no vuelve a leer el cobro. Las demás categorías que usan la función, solo leídas. Mi prueba dejó una alerta más en la base de auditoría.
- **Arreglo propuesto:** En devolverAlCancelar, cuando la devolución dice que no, volver a leer el cobro. Si ya está devuelto entero, responder «ya se había devuelto» y no abrir alerta.

### dinero-4 · importante · «VENDIDO HOY» cuenta dinero que ya se devolvió y el cargo de servicio que no es del negocio

- **Pasos:** 1. Pedido con tarjeta de $13.59 (platos $10, impuesto $0.60, cargos de To'Latino $2.99). 2. El negocio lo acepta y lo entrega. 3. Devuelve los $13.59 enteros. 4. Mirar Panel › Hoy. (Guion t8.cjs, único pedido del negocio.)
- **Pasa:** El panel dice «VENDIDO HOY $14», aunque el pedido se devolvió completo. Además, suma los $2.99 que el detalle del mismo pedido describe como «de To'Latino, no es tuyo».
- **Debía:** Restar lo devuelto y no contar los cargos de To'Latino. En este caso, $0.
- **Dónde:** apps/web/lib/pedidos.ts:174 (suma total_cents de los pedidos confirmados y entregados, sin mirar refunded_cents ni service_fee_cents y small_order_fee_cents) y apps/web/app/panel/Pedidos.tsx:84
- **Comprobado:** Es el mismo que comida-negocio-1. VISTO por mí lo del cargo: con un solo pedido de $22.10, Hoy dice «VENDIDO HOY $22», y el detalle dice «cargo de servicio del cliente $1.20 (de To'Latino, no es tuyo)». Lo de no restar la devolución de un pedido entregado lo LEÍ, no lo repetí: lib/pedidos.ts, alrededor de la línea 174, suma total_cents de los pedidos confirmados o hechos y no usa refunded_cents. Un pedido cancelado sí baja a $0 (visto).
- **Arreglo propuesto:** Sumar el total menos lo devuelto y menos los cargos de To'Latino, con la misma definición que Cobros.

### comida-cliente-1 · importante · Con el pedido tarde en camino, «Ayuda con el pedido» abre El Compa y no deja decir «No me llegó»

- **Pasos:** 1) Pedir a domicilio con tarjeta. 2) El negocio acepta y marca «Salió en camino». 3) Pasar el plazo de 1 hora (en la prueba se atrasó la hora en la base). 4) En el pedido, tocar el botón de abajo «Ayuda con el pedido» (o entrar a /pedido/N/ayuda).
- **Pasa:** La página dice «Si no te llegó, dilo en la ayuda». La hoja de El Compa solo ofrece «Cancelarlo», «Me cobraron de más» y «Otra cosa». Al tocar «Cancelarlo» responde «Ya no se puede cancelar. Llama al negocio». Solo sirve el botón «No me llegó» del aviso de arriba. Quedó mal en A-1, ya servido.
- **Debía:** Si el pedido va tarde, la hoja debe ofrecer «No me llegó» primero. La misma función de razones sirve a Mercados (grupo pedido, leído en el código), así que allí pasa igual.
- **Dónde:** apps/web/lib/compa/hoja.ts:92-115 (razonesDe); apps/web/app/(app)/pedido/[num]/Pedido.tsx:294-295 (el comentario ya dice que la hoja no lo ofrece).
- **Comprobado:** VISTO: pedido 1138 a domicilio, en camino y fuera de plazo (atrasé la hora con un evento en mi pedido). La página dice «Si no te llegó, dilo en la ayuda», pero «Ayuda con el pedido» abre la hoja con «Cancelarlo», «Me cobraron de más», «Otra cosa» y «Hablar con una persona». «Cancelarlo» lleva a «Ya no se puede cancelar… llama a Cocina comprobar». La salida existe: el botón «No me llegó» del aviso de la página funciona, y el comentario del código reconoce que la hoja no lo ofrece. Código: lib/compa/hoja.ts:92-115. Que en Mercados pase igual, solo leído.
- **Arreglo propuesto:** En razonesDe, si el pedido ya puede marcarse como no llegado, poner «No me llegó» de primero, con el mismo enlace que el botón de la página.

### comida-cliente-2 · importante · La ficha dice «Pagas en el local» aunque se pague con tarjeta en la app o en efectivo al recibir

- **Pasos:** 1) Restaurante con delivery y tarjeta encendidos. 2) Abrir su ficha, en español y en inglés.
- **Pasa:** La tarjeta «HOY» dice en grande «Delivery, pickup o para comer aquí. Pagas en el local.» (en inglés «You pay in store»). En el mismo restaurante pagué $28.08 con tarjeta en un pedido a domicilio. El texto está escrito fijo.
- **Debía:** Decir las formas de pago que el negocio tiene encendidas. Es de la misma familia que el texto del carrito ya anotado (D3), pero en otra pantalla. El texto es el mismo para toda ficha que pase por esa tarjeta.
- **Dónde:** apps/web/lib/ficha.ts:161 (también la columna «PAGO: En el local», línea 152)
- **Comprobado:** VISTO: restaurante mío con delivery y tarjeta encendidos. La tarjeta HOY dice «Delivery o pickup. Pagas en el local.» y «PAGO: En el local», y en ese mismo negocio pagué $22.10 con Visa a domicilio. En inglés solo lo leí. El texto es fijo en lib/ficha.ts:152 y 161. Es el mismo que comida-negocio-5. No lo doy por previsto: D3 (mandato A-2) habla del texto del carrito y no nombra la ficha.
- **Arreglo propuesto:** Armar la frase y la columna PAGO con las formas de pago encendidas en los ajustes del negocio. Conviene hacerlo junto con D3 en A-2.

### comida-cliente-4 · importante · El panel dice «Esperan tu respuesta: 0 · Nada pendiente» con un «No me llegó» sin contestar

- **Pasos:** 1) El cliente envía «No me llegó» desde su pedido. 2) El dueño abre Panel › Hoy.
- **Pasa:** Arriba sale «ESPERAN TU RESPUESTA 0» y «Nada pendiente · Te avisamos al instante cuando llegue algo». La solicitud, con 24 horas de plazo y «POR RESPONDER», queda más abajo, fuera de la primera pantalla, bajo «Ayuda con pedidos».
- **Debía:** Contar la ayuda sin contestar en la cifra de arriba y no decir «Nada pendiente».
- **Dónde:** apps/web/app/panel/Pedidos.tsx:82 y 96-97.
- **Comprobado:** VISTO (miré mi captura): con la solicitud H-5014 «No le llegó» abierta, Hoy dice «ESPERAN TU RESPUESTA 0» y «Nada pendiente · Te avisamos al instante cuando llegue algo». La solicitud, «POR RESPONDER» y con 24 horas de plazo, sale mucho más abajo, en «Ayuda con pedidos». Código: app/panel/Pedidos.tsx:82-97, nPend no cuenta las ayudas abiertas.
- **Arreglo propuesto:** Sumar las ayudas sin contestar a la cifra de arriba y enseñarlas dentro de «Esperan tu respuesta». «Nada pendiente» solo cuando tampoco haya ayudas.

### comida-negocio-1 · importante · «Vendido hoy» cuenta como venta del restaurante el cargo de servicio que es de To'Latino

- **Pasos:** Restaurante nuevo con 3 pedidos con tarjeta ($13.59, $18.39, $18.39) y 1 en efectivo ($15.40), todos con platos de $10. Abrir Panel › Hoy y luego Cobros › Cobros con tarjeta.
- **Pasa:** Hoy dice «VENDIDO HOY $66», la suma de los totales enteros. Incluye $8.97 de cargo de servicio que el detalle del pedido y Cobros llaman «de To'Latino, no es tuyo». Cobros da $50.37 cobrado con tarjeta, −$8.97 de cargo y −$3 de comisión. Por el código, la suma tampoco resta lo devuelto (eso no lo probé).
- **Debía:** «Vendido hoy» resta el cargo de servicio y lo devuelto, igual que Cobros, o dice claramente qué incluye.
- **Dónde:** apps/web/lib/pedidos.ts:166-175 (sum(o.total_cents) as vendido); apps/web/app/panel/Pedidos.tsx:84
- **Comprobado:** Duplicado de dinero-4: misma suma en lib/pedidos.ts, alrededor de la línea 174. VISTO por mí: «VENDIDO HOY $22» incluye el cargo de $1.20 que el detalle llama «de To'Latino, no es tuyo». Le bajo la gravedad: es una cifra de resumen, no mueve dinero, y Cobros da la cuenta separada.
- **Arreglo propuesto:** El mismo de dinero-4. Arreglarlo una sola vez.

### comida-negocio-2 · importante · Menú › Horarios dice «Listo en 25 min» con un número escrito a mano; el cliente ve otro

- **Pasos:** Con tiempo de preparación en 20 min (Pedidos en línea), abrir Lo que vendes › Menú › Horarios. Luego tocar +10 min.
- **Pasa:** Dice «LISTO EN 25 MIN» y con +10 «LISTO EN 35 MIN». Pedidos en línea, Entrega y la página del cliente usan 20 (30 con +10). El código tiene prep = 25.
- **Debía:** Usar el tiempo de preparación real del negocio.
- **Dónde:** apps/web/app/panel/Menu.tsx:273 (const prep = 25)
- **Comprobado:** VISTO: guardé la preparación en 20 min con la acción real del panel (la base dice 20) y Lo que vendes › Menú › Horarios dice «LISTO EN 25 MIN». Código: app/panel/Menu.tsx, hrsV, prep = 25 escrito a mano y sumado al tiempo extra. Que con +10 diga 35 solo lo leí.
- **Arreglo propuesto:** Usar el tiempo de preparación guardado del negocio en vez de 25.

### comida-negocio-3 · importante · Cerrado hoy o en pausa, la página del restaurante sigue prometiendo hora de llegada con el botón «Ordenar»

- **Pasos:** Panel › Hoy › Cerrar por hoy (o Menú › Horarios › Pausar 15 min). Abrir la página del negocio en el teléfono.
- **Pasa:** Arriba dice «Cerrado hoy · abre mañana 11 AM», pero abajo sigue «Desde $10 · LLEGA ENTRE 4:18 PM Y 4:33 PM · Ordenar». La tarjeta HOY sale con punto verde, titulada «Delivery o pickup. Pagas en el local.». Al tocar Ordenar dice que no se puede pedir. En pausa también sale la hora de llegada.
- **Debía:** La barra y la tarjeta HOY dicen «Cerrado hoy» o «En pausa hasta X», sin hora de llegada. Revisar la misma barra en Mercados y Tiendas.
- **Dónde:** apps/web/app/(app)/n/[id]/FichaNueva.tsx:191-194 (barra) y 290 (título de HOY); MenuCliente.tsx:372-374 (etaCaps solo mira cerrado por horario); apps/web/lib/ficha.ts:160 (punto según b.open)
- **Comprobado:** VISTO (miré mi captura): con «Cerrar por hoy», la ficha dice arriba «Cerrado hoy · abre mañana», pero la tarjeta HOY sale con punto verde y abajo sigue «Desde $15 · LLEGA ENTRE 4:43 PM Y 4:58 PM · Ordenar». Con la pausa de 60 minutos sale la misma hora de llegada. No toqué «Ordenar» para ver el rechazo. No es lo ya sabido de Mercados: esto es la ficha de Comida. Código: FichaNueva.tsx 189-195 y 290, MenuCliente.tsx 372-376.
- **Arreglo propuesto:** Que la barra y la tarjeta HOY miren también «cerrado hoy» y la pausa: decir «Cerrado hoy» o «En pausa hasta X», sin hora de llegada. Revisar la misma barra en Mercados y Tiendas.

### comida-negocio-4 · importante · Un restaurante sin punto en el mapa puede encender delivery, y al cliente se le dice que la mala es SU dirección

- **Pasos:** Publicar un restaurante escribiendo la dirección sin elegir sugerencia. Aquí no hay buscador de direcciones, así que quedó sin punto. En el panel, encender Delivery y guardar. Como cliente con dirección buena, pedir a domicilio.
- **Pasa:** El negocio quedó con geo vacío y el panel no avisó nada. El cliente lee «No encontramos tu dirección en el mapa. Revisa la calle y el número, o pide pickup» y no puede pedir nunca. Con buscador real pasará menos, pero el alta acepta una dirección sin punto.
- **Debía:** El panel avisa «no pudimos ubicar tu local, ajusta el pin» y no ofrece delivery hasta tenerlo. El cliente no recibe la culpa.
- **Dónde:** apps/web/app/(app)/publica/acciones.ts:230-238; apps/web/lib/pedir.ts:363, 332 y 556; apps/web/app/panel/Entrega.tsx (sin aviso)
- **Comprobado:** VISTO en parte: quité el punto a mi restaurante directo en la base, con delivery encendido. Una clienta con dirección buena recibe «No encontramos tu dirección en el mapa. Revisa la calle y el número en Mis direcciones, o pide pickup.». Le devolví el punto y el mismo pedido entró. LEÍDO: el alta publica igual sin punto (publica/acciones.ts:230-238), y Entrega.tsx y entregaAjustes no lo comprueban ni avisan. En la base, 0 de 45 restaurantes activos están sin punto, así que solo pasa si el mapa no encuentra la dirección. S9 de Comida trata la dirección del cliente, no la del local.
- **Arreglo propuesto:** No dejar encender delivery sin punto y avisar al dueño de que ajuste el pin. Si el que no tiene punto es el local, decir al cliente «Este negocio no puede hacer delivery ahora».

### comida-negocio-5 · importante · La página dice «Pagas en el local» aunque el restaurante cobre con tarjeta en la app y lleve a domicilio

- **Pasos:** Encender Tarjeta en la app, Efectivo al entregar y Delivery. Abrir la página del negocio como cliente, en español y en inglés.
- **Pasa:** La tarjeta HOY dice «Delivery o pickup. Pagas en el local.» / «You pay in store.». Al pagar viene puesta la tarjeta y se retiene el dinero. Es la misma familia que el texto del carrito ya anotado (D3), en otro sitio.
- **Debía:** Decir las formas de pago que el negocio tiene encendidas.
- **Dónde:** apps/web/lib/ficha.ts:150 y 161
- **Comprobado:** Duplicado de comida-cliente-2: mismo texto fijo de lib/ficha.ts:152 y 161. VISTO por mí en español con delivery y tarjeta encendidos; el inglés, leído.
- **Arreglo propuesto:** El mismo de comida-cliente-2. Arreglarlo una sola vez.

### comida-cliente-3 · menor · Cambiar el envío o el tiempo de preparación no cambia lo que enseñan la ficha y el buscador de Comida

- **Pasos:** 1) Restaurante propio de prueba. 2) Poner envío $6 y preparación 50 min (cambiado directo en la base, en la misma tabla que guarda el panel). 3) Abrir la ficha.
- **Pasa:** La ficha sigue diciendo «PICKUP 25 min · ENVÍO $3» y abajo, en la misma pantalla, «LISTO A LAS 4:35 PM» (50 minutos después). Esos datos salen de un texto guardado en el negocio que en Comida nadie actualiza (solo venía de los datos de ejemplo). En los datos de ejemplo, además, el buscador pone «Delivery $3» a Sabor Dominicano, que no tiene delivery.
- **Debía:** La ficha y el buscador deben calcular envío y tiempo desde los ajustes reales del negocio. Que el pago cobre el envío nuevo lo leí en el código (pedir.ts usa fee_cents); no lo volví a ver en pantalla. Un restaurante real sin ese texto no enseñaría ninguno de los dos datos (leído).
- **Dónde:** apps/web/lib/ficha.ts:143-150; apps/web/lib/tarjeta.ts:90; el panel guarda en delivery_settings (apps/web/app/panel/acciones-pedidos.ts:143-177) y no toca category_attrs.tarjeta.
- **Comprobado:** VISTO: guardé con la acción real del panel envío $5 y preparación 20 min; la ficha siguió diciendo «PICKUP 25 min · ENVÍO $3». Ese texto lo puse yo en la base igual que lo trae la semilla (category_attrs.tarjeta). Matiz que baja la gravedad: para Comida nadie escribe ese dato fuera de la semilla, así que un restaurante real no enseñaría un dato falso, sino ninguno (leído). Los filtros del buscador sí se calculan de los ajustes (migración 0479). En la base, Sabor Dominicano tiene «Delivery $3» con el delivery apagado. C-6 prevé filtros por tiempo y envío, pero no arreglar la ficha.
- **Arreglo propuesto:** Calcular envío y tiempo de la ficha y del buscador desde delivery_settings, y dejar de leer el texto guardado en Comida. Así los restaurantes reales también los enseñan.

### comida-cliente-5 · menor · En «No me llegó», el negocio lee «Pide que le devuelvan lo de esos platos» y no hay platos elegidos

- **Pasos:** 1) Cliente: «No me llegó» y «Que me devuelvan el dinero». 2) Dueño: abrir el pedido y ver «Qué quiere».
- **Pasa:** Dice «Pide que le devuelvan lo de esos platos». Al cliente se le ofreció «Que me devuelvan el dinero», todo. El negocio puede entender que es una devolución parcial.
- **Debía:** «Pide que le devuelvan el dinero del pedido». El mismo texto está en el Super Admin, que además tiene una plantilla de respuesta con «lo de esos platos» (leído).
- **Dónde:** apps/web/app/panel/Pedidos.tsx:165; apps/web/app/admin/Colas.tsx:431 y 453; apps/web/lib/compa/contexto-copiloto.ts:58
- **Comprobado:** VISTO (miré mi captura): solicitud «No le llegó» sin platos elegidos y pidiendo devolución; el panel dice «QUÉ QUIERE: Pide que le devuelvan lo de esos platos». Al cliente se le ofrece «Que me devuelvan el dinero» (Ayuda.tsx:91, leído). El mismo texto está en app/panel/Pedidos.tsx:165, app/admin/Colas.tsx:431 y 453 y lib/compa/contexto-copiloto.ts:58 (leído).
- **Arreglo propuesto:** Si la solicitud no trae platos, decir «Pide que le devuelvan el dinero del pedido». Usar una sola función de texto en los tres sitios.

### comida-cliente-6 · menor · Al cancelar un pedido sale «NO PAGAS NADA» junto a «$10.07»

- **Pasos:** 1) Pedido para recoger, pagando en el local. 2) Tocar «Cancelar pedido».
- **Pasa:** El renglón del total dice «NO PAGAS NADA ........ $10.07», en grande. Parece que sí se pagan $10.07.
- **Debía:** «NO PAGAS NADA $0.00», o quitar la cifra.
- **Dónde:** apps/web/app/(app)/pedido/[num]/cancelar/Cancelar.tsx:92.
- **Comprobado:** VISTO (miré mi captura): pedido 1139, para recoger y en efectivo. La pantalla de cancelar dice «NO PAGAS NADA» y al lado, en grande, «$15.90». Código: app/(app)/pedido/[num]/cancelar/Cancelar.tsx, línea 92 aproximadamente.
- **Arreglo propuesto:** Con «No pagas nada», enseñar $0 o quitar la cifra.

### comida-cliente-7 · menor · Textos raros: «1 PEDIDOS» en Mi cuenta y «Si no se vende nada…» en el pago de Mercados

- **Pasos:** 1) Mi cuenta › Pedidos con un solo pedido. 2) Mercado › envío a casa › leer la explicación del cargo de servicio.
- **Pasa:** Sale «1 PEDIDOS · RECIBOS Y ESTADO» (en inglés sería «1 ORDERS», leído en el código). En Mercados: «Si no se vende nada o te devolvemos todo, también se devuelve», que no se entiende.
- **Debía:** «1 PEDIDO». Y algo como «Si el pedido no se concreta o te devolvemos todo, el cargo también se devuelve».
- **Dónde:** apps/web/app/(app)/cuenta/pedidos/Pedidos.tsx:68; apps/web/app/(app)/n/[id]/mercado/PedidoMercado.tsx:177
- **Comprobado:** «1 PEDIDOS · RECIBOS Y ESTADO» lo VI en Mi cuenta con un solo pedido. El inglés sin singular está LEÍDO (Pedidos.tsx:68). El texto de Mercados «Si no se vende nada o te devolvemos todo, también se devuelve.» solo lo LEÍ, en PedidoMercado.tsx:177.
- **Arreglo propuesto:** Poner singular y plural en los dos idiomas. En Mercados: «Si el pedido no se concreta o te devolvemos todo, este cargo también se devuelve».

### comida-negocio-6 · menor · Al cerrar como «No se pudo entregar», el panel titula el pedido «Lo cancelaste»

- **Pasos:** Delivery en camino › No se pudo entregar › No pudimos llevarlo › Confirmar. Mirar el detalle y Clientes.
- **Pasa:** El detalle y la lista dicen «Lo cancelaste a las 3:43 PM». El historial del mismo detalle dice «No se pudo entregar» y el cliente ve «Tu pedido no se entregó». Es de A-1, ya servido. Por el código pasará igual en Mercados y Tiendas si usan esta función.
- **Debía:** «No se entregó a las 3:43 PM».
- **Dónde:** apps/web/lib/pedidos.ts:108
- **Comprobado:** VISTO (miré mi captura): cerré el pedido 1138 como no entregado, con el motivo «no pudimos llevarlo». Arriba dice «Lo cancelaste a las 4:09 PM», y en la misma pantalla el historial dice «No se pudo entregar» y el aviso «El negocio no pudo llevarlo». Código: lib/pedidos.ts:108 solo mira quién canceló, no el motivo. Quedó mal en A-1, ya servido. En la lista de Clientes no lo miré.
- **Arreglo propuesto:** Si el motivo es de no entrega, titular «No se entregó a las 4:09 PM» en el detalle y en las listas.

### comida-negocio-7 · menor · Con los pedidos en pausa, la pantalla Hoy no lo dice

- **Pasos:** Menú › Horarios › Pausar pedidos (15 min o Resto del día). Ir a Hoy.
- **Pasa:** Hoy dice «ABIERTO · HASTA 9 PM» y «Te avisamos al instante cuando llegue algo», sin mención de la pausa ni botón para reanudar. Solo se ve dentro de Menú. «Cerrar por hoy», en cambio, sí sale en Hoy.
- **Debía:** Aviso en Hoy: «Pedidos en pausa hasta X · Reanudar».
- **Dónde:** apps/web/app/panel/Pedidos.tsx (bloques de Hoy); el aviso solo está en Menu.tsx
- **Comprobado:** VISTO: con los pedidos en pausa 60 minutos, el texto entero de Hoy no trae la palabra «pausa»: dice «ABIERTO · HASTA 11:59 PM» y «Te avisamos al instante cuando llegue algo». LEÍDO: el aviso de pausa solo está en Menú › Horarios y en el módulo Pedidos en línea.
- **Arreglo propuesto:** Poner en Hoy una franja «Pedidos en pausa hasta X» con el botón «Reanudar».

### comida-negocio-8 · menor · En delivery con equipo propio no hay «Listo»: el repartidor no sabe cuándo pasar

- **Pasos:** Aceptar un delivery, asignar repartidor, mirar el panel y la app del repartidor.
- **Pasa:** El panel solo ofrece «Salió en camino». «Listo para recoger» existe solo en pedidos de recoger. El repartidor ve «EN COCINA» hasta que él mismo marca «Recogí».
- **Debía:** Botón «Listo» también en delivery, con aviso al repartidor, como en DoorDash y Uber Eats (comparación no verificada en esta revisión). No lo vi en el plan de Comida.
- **Dónde:** apps/web/app/panel/Pedidos.tsx (acciones del detalle); apps/web/app/repartidor/Repartidor.tsx
- **Comprobado:** VISTO: en un delivery aceptado, los botones del detalle son «Salió en camino», «Devolver dinero» y «Cancelar pedido», sin «Listo»; el servidor también rechazó el paso «listo». El repartidor asignado ve el pedido como «EN COCINA». Es una función que falta, no algo roto: la ayuda (panel-pedidos.md) solo describe «Listo para recoger». No lo encontré en el plan de Comida; C-4a (minutos por pedido) sería un buen sitio. La comparación con DoorDash y Uber Eats no la comprobé.
- **Arreglo propuesto:** Añadir el paso «Listo» en delivery con equipo propio, que avise al repartidor asignado. Meterlo en C-4a si el fundador lo quiere.

## Hogar 2 (18)

### admin-avisos-1 · importante · To'Latino devuelve dinero del negocio desde Colas y al negocio no le llega ningún aviso

- **Pasos:** Pedido entregado: el cliente pide ayuda, el negocio contesta que no, el cliente pide revisión. Super Admin › Colas › caso › «Resolver y devolver» $12.50. Repetido con la cita C-4930 (el negocio dijo «no puede»), devolviendo $20.
- **Pasa:** El cliente recibe «Te devolvimos $12.50» y «Solicitud resuelta» (en la cita, igual con $20). La dueña no recibe nada: sus únicos avisos son «Un cliente pide ayuda» y «To'Latino revisa una solicitud… Te escribimos si hace falta algo». Solo lo ve si vuelve a abrir ese pedido o esa cita.
- **Debía:** Avisar al negocio de la decisión, con el monto y el mensaje, y enlace al pedido o la cita. Revisar lo mismo en mercado, tiendas y en el resto de ayudas que resuelve el equipo.
- **Dónde:** apps/web/app/admin/acciones-colas.ts:794-797 y 843-844 (solo avisarAyuda / avisarAyudaCita al cliente); decidirSop en la línea 678
- **Comprobado:** COMPROBADO en la base y en el código, no repetido en pantalla. En los casos del otro revisor (cita C-4930, solicitud H-5012), la dueña solo tiene los avisos de que pidieron ayuda y de que To'Latino la revisa; «Te devolvimos dinero» y «Solicitud resuelta» fueron solo al cliente. Código: en app/admin/acciones-colas.ts, decidirSop y reponerSop avisan solo al cliente, y el aviso de devolución de lib/cobros.ts:1062 también. No encontré que sea a propósito. Es del Super Admin común: vale para pedidos y para citas.
- **Arreglo propuesto:** Al decidir un caso, avisar también al negocio con la decisión, el monto y el enlace al pedido o la cita. Hacerlo en decidirSop y reponerSop para todas las categorías.

### admin-avisos-2 · importante · «Vendido hoy» marca $0 en negocios de citas aunque hayan terminado y cobrado visitas hoy

- **Pasos:** Negocio de Hogar: dos visitas de hoy (C-4926 y C-4930, $89 cada una, depósito cobrado) llevadas a Terminada desde las acciones del panel; en C-4930 se marcó efectivo $69. Abrir Panel › Hoy en 393 y 1440.
- **Pasa:** «VENDIDO HOY $0», con «HOY EN TU AGENDA 1» al lado.
- **Debía:** Sumar lo vendido por citas y visitas, o no enseñar la cifra. Es parte de D4 de hogar-completa («Vendido hoy»), y en lo servido sigue mal. Por el código pasa en toda categoría sin módulo de pedidos de comida (Belleza, Auto, Salud, Mercado); eso solo lo leí.
- **Dónde:** apps/web/app/panel/Pedidos.tsx:74 y 84 (H = c.ped?.hoy); apps/web/lib/pedidos.ts:165-174 (solo o.kind = 'order')
- **Comprobado:** VISTO: cerré desde el panel una visita de $89 y Hoy sigue con «VENDIDO HOY $0». Código: Pedidos.tsx usa c.ped?.hoy y pedidos.ts solo suma o.kind = 'order'. No es nuevo del todo: es parte de D4 de hogar-completa, y citas-dinero-salidas.md anota que «Vendido hoy» no lee citas y no cambia. H-1a decía llevarse lo que quedara de dinero, ya se sirvió y sigue igual; ningún mandato posterior lo nombra.
- **Arreglo propuesto:** Sumar las citas cerradas hoy con su total final en toda categoría con citas; mientras no se sume, no enseñar la cifra.

### admin-avisos-4 · importante · Cuando el negocio no llegó, el Super Admin dice «canceló el cliente»

- **Pasos:** Cita de Hogar pasada la franja. El cliente toca «No llegó» (cancel_reason = no_llego, se devuelven $20). Super Admin › Transacciones › buscar C-4928.
- **Pasa:** La fila dice «DEVUELTO $20.00 · canceló el cliente · CANCELADO». En el 360 del negocio sale solo «CANCELADO». No vi nada en el Super Admin que diga que el negocio faltó.
- **Debía:** «El negocio no llegó (lo marcó el cliente)», y que el 360 del negocio lo cuente.
- **Dónde:** apps/web/lib/admin-tx.ts:101 (manda cancelled_by y solo pasa cancel_reason si es de no-entrega); apps/web/app/admin/Transacciones.tsx:~211-222
- **Comprobado:** COMPROBADO en la base y en el código. C-4928 tiene cancelled_by = user y cancel_reason = no_llego. En el texto de pantalla que guardó el otro revisor, la fila dice «DEVUELTO $20.00 · … · canceló el cliente · CANCELADO». lib/admin-tx.ts:101 solo pasa el motivo si es de pedido no entregado. El plan citas-dinero-salidas dice «El rastro lo ve el equipo», y aquí no se ve. H-8 (abrir por categoría las piezas del Super Admin que siguen solo en Auto) no lo nombra.
- **Arreglo propuesto:** Pasar también el motivo no_llego y decir «El negocio no llegó (lo marcó el cliente)». Contarlo en el 360 del negocio.

### admin-avisos-5 · importante · El Super Admin no ve por qué el negocio canceló una cita, ni cuántas cancela

- **Pasos:** El negocio cancela desde el panel la cita confirmada C-4924 con motivo «Se nos dañó la camioneta». Ver Transacciones y el 360 del negocio › Operación. Comparar con un negocio de comida que canceló un pedido.
- **Pasa:** La cita dice solo «canceló el negocio», sin «Ver cierre» ni motivo. El 360 de Hogar no tiene el bloque «Cancelaciones del negocio». El de comida sí lo tiene (tasa, motivo y quién), y sus pedidos tienen «Ver cierre».
- **Debía:** Para citas y visitas, lo mismo: motivo, quién canceló, historial y tasa del negocio.
- **Dónde:** apps/web/app/admin/Transacciones.tsx:247 («Ver cierre» solo order, market_order y hold); apps/web/lib/admin-negocio-oper.ts:18-22 (cancelacionesNegocio solo pedidos)
- **Comprobado:** LEÍDO, más el texto de pantalla que guardó el otro revisor: la fila de C-4924 dice solo «canceló el negocio» y no tiene «Ver cierre». En Transacciones.tsx «Ver cierre» es solo para pedidos, mercado y retenciones, y cancelacionesNegocio (lib/admin-negocio-oper.ts) solo cuenta pedidos. Las decisiones BX y BZ se tomaron para pedidos, así que falta extenderlo a citas. No lo encontré en ningún mandato; H-8 no lo nombra.
- **Arreglo propuesto:** Abrir «Ver cierre» para citas y visitas, con motivo y quién canceló, y sumar las cancelaciones de citas al bloque del 360. Encajaría en H-8.

### hogar-cliente-3 · importante · «Mi cuenta» dice «Tu semana está libre» y «0 reservas» teniendo visitas confirmadas

- **Pasos:** Cliente con una visita pendiente para mañana, otra confirmada para el viernes y una terminada hoy > pestaña Yo (/cuenta), en teléfono y computadora.
- **Pasa:** Sale «Tu semana está libre», «Este mes todavía no pides ni reservas», 0 reservas y sin número en el botón Reservas. En /cuenta/citas sí salen las 2 próximas. En el código, «Tu semana», el contador y «Pendiente de ti» solo miran mesas de restaurante: ninguna cita (Belleza, Auto, Hogar, Salud), ni planes. Una cita con otra hora propuesta tampoco entra en «Pendiente de ti» (esto último solo leído).
- **Debía:** Las citas y visitas de planes salen en Tu semana, en los contadores y en lo que espera respuesta del cliente.
- **Dónde:** apps/web/lib/mi-cuenta.ts, función resumen() (~líneas 83-155: solo o.kind = 'table').
- **Comprobado:** VISTO: con una visita confirmada para el 25 de diciembre, /cuenta en teléfono dice «Tu semana está libre», «Este mes todavía no pides ni reservas» y «0 RESERVAS», mientras /cuenta/citas la enseña. Código: resumen(), en lib/mi-cuenta.ts, solo mira kind = 'table' en agenda, «alt», «esp», contador y mes. De citas solo hay «Tu carro en el taller». Tampoco pide la reseña de una cita terminada. Afecta a todas las categorías con citas.
- **Arreglo propuesto:** Sumar kind = 'appointment' a la agenda, a lo pendiente (otra hora propuesta, esperando respuesta, reseña), al contador de próximas y al resumen del mes, con enlace a /cita/.

### hogar-cliente-4 · importante · En el teléfono no hay cómo volver a «Mis cotizaciones» (pre-estimados y presupuestos)

- **Pasos:** Teléfono: pedir un pre-estimado y 3 presupuestos > ir a Yo (/cuenta) y buscar dónde verlos. Repetir a 1440.
- **Pasa:** En el teléfono no hay botón ni fila de cotizaciones en Mi cuenta, y «Citas y reservas» no las muestra. En computadora sí está «Mis cotizaciones» en el menú lateral. En el teléfono solo quedan el aviso o la dirección a mano.
- **Debía:** Una entrada «Mis cotizaciones» en Mi cuenta del teléfono, con el número de las que tienen respuesta.
- **Dónde:** apps/web/app/(app)/cuenta/Inicio.tsx:73-95 (los botones y filas no la incluyen) frente a apps/web/app/(app)/cuenta/Marco.tsx:67
- **Comprobado:** VISTO: en /cuenta en teléfono hay 0 textos visibles con «cotizaciones». Código: ni los botones ni las filas de Inicio.tsx la incluyen; solo está en el menú de Marco.tsx (computadora). La ayuda promete «Mi cuenta › Mis cotizaciones». LAUNCH 2418 (2) ya anota que el Resumen no la lista y lo dejaba para el mandato D de Auto, que ya pasó; ningún mandato de Hogar lo nombra.
- **Arreglo propuesto:** Agregar «Mis cotizaciones» a los botones del teléfono, con el número de las que ya tienen respuesta.

### hogar-negocio-1 · importante · Encender «Emergencias 24 horas» en el alta de Hogar no enciende nada: la página le dice al cliente «EMERGENCIAS: No»

- **Pasos:** 1) /publica, categoría Hogar, Plomería + Electricista + Multiservicios. 2) En «Tu zona», encender «Emergencias 24 horas» y publicar. 3) Abrir el panel, Visitas, planes y renta. 4) En Servicios, agregar «Emergencia de plomería 24/7» a $150 y abrir la página pública.
- **Pasa:** trade_settings.h24 quedó en false, pero filter_values quedó con {h24}. El panel dice «sin emergencias» y el interruptor sale apagado. La ficha dice «EMERGENCIAS: No» y el servicio de emergencia ya publicado no salía, aunque el panel dice «Se ve en tu página». Tras encender el interruptor en el panel salieron el botón «Pedir ahora» y el despacho.
- **Debía:** Lo elegido en el alta queda encendido en la herramienta, como en Auto. Si no, no se pregunta. Revisar la misma clase en las demás categorías que pasan por altaCatalogo y piden h24 o zona.
- **Dónde:** apps/web/app/(app)/publica/acciones.ts:288-294 (tool solo pasa a altaAuto; altaCatalogo no lo recibe); apps/web/lib/onb/alta-catalogo.ts; apps/web/lib/onb/datos.ts:174-184
- **Comprobado:** El negocio que el revisor creó por /publica guarda en su alta tool {h24:true}, pero la captura publica2.png dice «EMERGENCIAS No»; hoy dice 24/7 porque él lo encendió después en el panel. Código: publica/acciones.ts pasa tool y zona a altaAuto, y altaCatalogo no recibe ninguno de los dos. No repetí el alta. Además la ficha se contradice: el chip «Emergencia 24/7» sí sale por amenities. H-8 habla de «alta por especialidad de punta a punta», pero esto no está escrito en ningún mandato. No lo pongo grave porque el dueño lo ve y lo enciende en el panel.
- **Arreglo propuesto:** Pasar tool a altaCatalogo y guardarla con herramientaAplicar, como hace altaAuto, con una prueba del alta de Hogar.

### admin-avisos-6 · menor · El equipo no puede cancelar ni cerrar una cita que se quedó colgada

- **Pasos:** Cita de Hogar en «En la casa» (C-4927) con $20 cobrados. Super Admin › Transacciones › buscarla.
- **Pasa:** Solo hay «Ver negocio», «Ver cliente», «Devolver» y «Simular disputa». Los pedidos aceptados sí tienen «Cancelar pedido».
- **Debía:** Una salida del equipo para citas (cancelar o cerrar, con motivo y el dinero claro), como la de A-1 en pedidos.
- **Dónde:** apps/web/app/admin/Transacciones.tsx:240 (botón según x.cxPuede, solo pedidos)
- **Comprobado:** LEÍDO, más el texto de pantalla que guardó el otro revisor: la cita C-4927, EN CURSO con $20 cobrados, solo tiene «Ver negocio», «Ver cliente», «Devolver» y «Simular disputa». cxPuede (lib/admin-tx.ts:144) es solo para pedidos. Le bajo la gravedad: las citas sin marcar se cierran solas a las 48 horas y el equipo ya puede devolver el dinero. No está previsto en ningún plan que encontré.
- **Arreglo propuesto:** Dar al equipo «Cancelar cita» o «Cerrar cita», con motivo, el dinero claro y aviso a los dos, usando el mismo motor de cancelación de citas.

### admin-avisos-7 · menor · La fila de una cita en Transacciones no dice para qué día y hora es

- **Pasos:** Cita confirmada para el 24/12 a las 10:00. Super Admin › Transacciones › buscar C-4922.
- **Pasa:** Muestra «23 dic, 3:52 pm», que es cuando se pidió; la fecha de la cita no sale. En visitas y encargos sí sale «para el…».
- **Debía:** Enseñar la fecha y hora de la cita y la de la solicitud.
- **Dónde:** apps/web/lib/admin-tx.ts:101 (solo sent_at); apps/web/app/admin/Transacciones.tsx:~222
- **Comprobado:** LEÍDO, más el texto de pantalla que guardó el otro revisor: la fila de C-4922 dice «23 dic, 3:52 pm», que es cuando se pidió; su aviso de confirmación dice que la cita es el 24/12 a las 10:00 AM. lib/admin-tx.ts:101 manda sent_at como única fecha, y la fila de cita de Transacciones.tsx no usa otra.
- **Arreglo propuesto:** Mandar también la hora de la cita y escribir «para el 24 dic, 10:00 AM», como ya se hace en visitas y encargos.

### admin-avisos-8 · menor · «COBRADO · 90 D» en el 360 del negocio cuenta como cobros las retenciones soltadas

- **Pasos:** 360 del negocio › Dinero, con un negocio que tiene cobros y retenciones soltadas.
- **Pasa:** Hogar: «$160.00 · 9 cobros con tarjeta» cuando cobrados son 8 (8 x $20) y uno se soltó. Comida: «$103.00 · 8 cobros» cuando cobrados son 4; el mismo panel dice «$78 al banco · 4 cobros».
- **Debía:** Contar solo los cobrados, con el mismo filtro que la suma.
- **Dónde:** apps/web/lib/admin-dinero.ts:16-20 (count(*) sin filtro de estado)
- **Comprobado:** LEÍDO: lib/admin-dinero.ts:16-21 cuenta todas las filas (count(*) sin mirar el estado), mientras la suma solo toma lo cobrado. En el texto de pantalla que guardó el otro revisor sale «$160.00 · 9 cobros con tarjeta» en Hogar, y 160 entre 20 son 8. En Comida dice «$103.00 · 8 cobros»; no volví a contar los suyos. Es del Super Admin, común a todas las categorías.
- **Arreglo propuesto:** Poner al recuento el mismo filtro de estado que a la suma.

### admin-avisos-9 · menor · «COBRADO · 90 D» significa bruto en el 360 del negocio y neto en el de la persona

- **Pasos:** Comparar los dos 360 › Dinero con las mismas operaciones.
- **Pasa:** Persona: «COBRADO $113» y «DEVUELTO $85»; lo cobrado fue $198 y 113 es lo que queda tras devolver. Negocio: «COBRADO $160» es bruto y la devolución va aparte.
- **Debía:** Una sola definición, o decir «neto de devoluciones».
- **Dónde:** apps/web/lib/admin-usuarios.ts:193 (amount - refunded) contra apps/web/lib/admin-dinero.ts:16
- **Comprobado:** LEÍDO: lib/admin-usuarios.ts:193 suma lo cobrado menos lo devuelto (neto) y lib/admin-dinero.ts:16 suma lo cobrado entero (bruto); las dos pantallas usan la etiqueta «COBRADO · 90 D». En el texto de pantalla que guardó el otro revisor, la persona sale con $113 cobrado y $85 devuelto. Al poner lo devuelto al lado, parece que se resta dos veces. Es del Super Admin, común a todas las categorías.
- **Arreglo propuesto:** Usar bruto en los dos 360, con lo devuelto aparte, que es como ya está en el del negocio.

### hogar-cliente-6 · menor · H-1b quedó a medias: el panel de Hogar sigue poniendo ejemplos de taller al responder

- **Pasos:** Cliente pide pre-estimado o presupuesto de Hogar (hueco en la pared, baño completo) > el negocio lo abre en su panel > Mandar un rango.
- **Pasa:** Los campos de ejemplo dicen «Pastillas delanteras / Mano de obra» y «Si los discos están bajo la medida mínima».
- **Debía:** Ejemplos de casa; el plan de H-1b (P4) decía quitar los textos de taller en Hogar.
- **Dónde:** apps/web/app/panel/Solicitudes.tsx:133-134 (solo separa traslado y flota, no Hogar)
- **Comprobado:** LEÍDO: app/panel/Solicitudes.tsx, 133-134, solo separa traslado y flota; lo demás, Hogar incluido, ve «Pastillas delanteras / Mano de obra» y «Si los discos están bajo la medida mínima». El ejemplo de «Hay que verlo» también dice «Hay que ponerlo en el elevador». hogar-1b.md, P4, prometía quitar estos ejemplos, así que quedó a medias. Es el mismo hallazgo que hogar-negocio-7 a).
- **Arreglo propuesto:** Agregar el caso de Hogar en los tres ejemplos («Parcho y masilla / Mano de obra», «Si hay humedad detrás de la pared», «Hay que verlo en la casa»).

### hogar-cliente-8 · menor · Una urgencia se cancela con un solo toque, sin preguntar

- **Pasos:** Emergencia en casa > Fuga que no para > Pedir ayuda ahora > tocar «Ya no la necesito».
- **Pasa:** Queda CANCELADA al instante, sin confirmación ni botón para volver a mandarla. La línea de pasos sigue mostrando «Aceptó…» y «En camino» debajo.
- **Debía:** Preguntar «¿Seguro?» como al cancelar un plan o una cita, y quitar los pasos que ya no van a pasar.
- **Dónde:** apps/web/app/(app)/pre/ (pantalla de seguimiento de la solicitud; no abrí el archivo)
- **Comprobado:** VISTO: mandé una urgencia (E-2121), toqué «Ya no la necesito» una vez y quedó «CANCELADA», sin pregunta ni forma de volver a mandarla; debajo siguen «Aceptó …» y «En camino». Código: Solicitud.tsx:106 llama a hacer("cancelar") directo. La misma forma está en pre-estimados y presupuestos, y en SolicitudAuto.tsx.
- **Arreglo propuesto:** Pedir confirmación con la hoja que ya se usa en otras pantallas y, cancelada, dejar solo los pasos que ocurrieron y un botón «Pedir ayuda otra vez».

### hogar-negocio-7 · menor · Siguen textos de taller y de restaurante en un negocio de Hogar (lo de taller era de H-1b, P4)

- **Pasos:** Como plomería: a) responder un pre-estimado con «Mandar un rango»; b) Equipo, Invitar; c) Mensajes.
- **Pasa:** a) Ejemplos «Pastillas delanteras / Mano de obra» y «Si los discos están bajo la medida mínima». b) Rol: «Ej. Cocina, Delivery, Caja». c) El Compa «contesta horario, menú y cómo pedir».
- **Debía:** Ejemplos según el rubro. La clase de b) y c) pasa en toda categoría que no es Comida.
- **Dónde:** apps/web/app/panel/Solicitudes.tsx:133; apps/web/app/panel/Equipo.tsx:82; apps/web/app/panel/MensajesPanel.tsx:51-52; apps/web/app/panel/CompaPanel.tsx:83
- **Comprobado:** LEÍDO los tres. a) es el mismo que hogar-cliente-6. b) Equipo.tsx:82: «Ej. Cocina, Delivery, Caja» para todo lo que no es Belleza. c) MensajesPanel.tsx:51-52 y CompaPanel.tsx:83: «contesta horario, menú y cómo pedir», fijo para toda categoría. b) y c) son comunes a las 17 categorías, no solo de Hogar.
- **Arreglo propuesto:** Texto por categoría, o uno neutro: «Ej. Técnico, Recepción» y «horario, servicios y cómo reservar».

### hogar-negocio-8 · menor · A una visita en la casa se le dice «en el local»

- **Pasos:** a) Abrir la ficha de un negocio solo a domicilio antes de ponerle precios. b) Terminar una visita y mirar el historial en el panel.
- **Pasa:** a) La tarjeta de hoy dice solo «Pagas en el local.». b) «Lo final: $170 · se paga en el local»; en inglés, «paid in person», que sí está bien.
- **Debía:** «Pagas al terminar la visita» / «se paga al negocio en persona».
- **Dónde:** apps/web/lib/ficha.ts:161; apps/web/lib/estimados.ts:427
- **Comprobado:** Miré la captura publica1.png: la tarjeta de hoy dice solo «Pagas en el local.» en un negocio a domicilio. LEÍDO: ficha.ts:161 lo pone siempre, y estimados.ts:426-427 dice «en el local» en español y «in person» en inglés. Hay un sitio más: EstimadoCliente.tsx, «Pagas $X en el local.», también en Hogar.
- **Arreglo propuesto:** En lo que va a domicilio decir «al negocio, en persona» en los tres sitios, y «Pagas al terminar la visita» en la tarjeta.

### hogar-negocio-9 · menor · El panel dice «Podrás marcar Llegué desde las 2:58 PM» cuando ya son las 4 y el botón está ahí

- **Pasos:** Abrir en el panel una cita de hoy cuya hora para marcar ya pasó (una emergencia recién aceptada, o la franja en curso).
- **Pasa:** El aviso «podrás marcar … desde las X» sigue saliendo junto a los botones ya activos, con una hora pasada.
- **Debía:** El aviso sale solo antes de esa hora. También en Auto a domicilio.
- **Dónde:** apps/web/app/panel/Citas.tsx:108-111
- **Comprobado:** VISTO: a las 4:08 PM, en una cita de las 3:38 PM, el panel dice «Podrás marcar «Voy en camino» desde las 1:38 PM y «Llegué» desde las 2:38 PM» junto a los botones ya activos. Código: salidasCita, en Citas.tsx, pone la nota siempre que st es ok o road, sin comparar con la hora actual. También en Auto a domicilio.
- **Arreglo propuesto:** Enseñar la nota solo antes de esa hora, con el dato del servidor. De paso, «desde la 1:38», no «las 1:38».

### hogar-negocio-10 · menor · El editor enseña «Gratis» en «Así lo ve el cliente» para un servicio sin precio

- **Pasos:** Recién publicado, Servicios, abrir «Reparación de fuga» (sin precio, sin marcar «Gratis»).
- **Pasa:** La vista previa dice «Gratis» y «Se ve en tu página · Sale en Servicios y se puede reservar». En la realidad no sale sin precio.
- **Debía:** «Pon tu precio» (como ya hace al agregar un sugerido) y decir que todavía no sale.
- **Dónde:** apps/web/app/panel/Oficios.tsx (vista previa del editor de servicio)
- **Comprobado:** «Reparación de fuga … Gratis» y «Se ve en tu página · Sale en Servicios y se puede reservar». Código: Oficios.tsx:249, sinPrecio pide !s0 para las formas que no pueden ser gratis (precio cerrado), así que un servicio ya guardado a $0 cae en precioL y dice «Gratis». La lista sí dice «PON EL PRECIO», y al guardar no pasa nada malo. Vale también para Auto.
- **Arreglo propuesto:** Quitar el !s0 (o usar s0.sinPrecio) para que diga «Pon tu precio», y que el interruptor diga «Sale cuando le pongas precio».

### hogar-negocio-11 · menor · La pantalla «PUBLICADA» se sale del ancho del teléfono y dice «FALTAN 1»

- **Pasos:** Terminar el alta de Hogar a 393 px con dos o más especialidades.
- **Pasa:** La tarjeta del negocio se corta por la derecha y la página mide 413 px. Dice «PARA EMPEZAR A RECIBIR CLIENTES · FALTAN 1».
- **Debía:** Todo dentro de 393 px y «FALTA 1».
- **Dónde:** apps/web/app/(app)/publica/PasosAuto.tsx:122 (FALTAN) y la tarjeta de la pantalla final del alta
- **Comprobado:** Miré la captura alta7.png: mide 413 px de ancho en un teléfono de 393; la tarjeta «Plomería Revisor 8457 · PLOMERÍA · ELECTRICISTA · A DOMICILIO» se sale por la derecha y arriba dice «FALTAN 1». Código: PasosAuto.tsx:122 usa «FALTAN» fijo. SigueAuto la usan Auto y las demás categorías del catálogo.
- **Arreglo propuesto:** Poner minWidth 0 y cortar con puntos suspensivos el texto de la tarjeta; «FALTA 1» en singular.
