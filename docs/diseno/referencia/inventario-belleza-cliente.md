# Belleza: inventario de procesos del lado clienta (Fresha y Booksy contra To'Latino)

> 1 ene 2027 · decisión NJ. Detalle y pantallas de cada recorrido: `recorridos-belleza.md` (secciones 1, 2, 3 y 5); aquí no se repite.
> «ver» = visto en Mobbin (iOS). «buscador» = por resumen del buscador de la ayuda oficial, no visto. «no visto» = no lo encontré, no quiere decir que no exista.
> Lo nuestro se comprobó leyendo el código (rutas desde `apps/web/app/(app)/` o `apps/web/`), no en el navegador. Belleza sigue apagada.

**Total: 84 procesos.** TENEMOS: 47 · A MEDIAS: 14 · EN PLAN: 12 · FALTA: 9 · DESPUÉS o NO: 2.

## Entrar

| nº | Proceso | Fresha | Booksy | Estado | Prueba | Qué falta |
|--|--|--|--|--|--|--|
| 1 | Crear cuenta y entrar con código al teléfono | [ver](https://mobbin.com/flows/ee946f6c-7e67-4454-a1d6-c62187efffba) | [ver](https://mobbin.com/flows/67d5bc46-8447-4952-b650-388bf23fa47c) | TENEMOS | `app/entrar/Entrar.tsx:276` | - |
| 2 | Entrar con Apple, Google, Facebook o correo | [ver](https://mobbin.com/flows/ec266298-c5ec-475b-965d-c4944177a589) | [ver](https://mobbin.com/flows/f5bf240c-7024-41e1-8e32-7de2930812ab) | FALTA | no encontré en `app/entrar`; hay llave de acceso `:337` | Decidir si hace falta (Apple/Google = servicio externo). |
| 3 | Permiso de avisos del teléfono | [ver](https://mobbin.com/flows/6558dbd2-ab87-41c1-bf16-3189974089ab) | [ver](https://mobbin.com/flows/0636f66b-1edf-4d88-ab6a-7cb9e6633dd0) | TENEMOS | `lib/nativo/avisos.ts:61` | - |
| 4 | Ubicación o ciudad | [ver](https://mobbin.com/flows/fec99541-f3a9-444f-bb19-a2a25b2c722c) | [ver](https://mobbin.com/flows/0636f66b-1edf-4d88-ab6a-7cb9e6633dd0) | TENEMOS | `app/(app)/CiudadSelector.tsx:143` | - |
| 5 | Elegir categorías favoritas al empezar | no visto | [ver](https://mobbin.com/flows/0636f66b-1edf-4d88-ab6a-7cb9e6633dd0) | FALTA | no encontré | Poco valor: la app no es solo de belleza. |

## Descubrir

| nº | Proceso | Fresha | Booksy | Estado | Prueba | Qué falta |
|--|--|--|--|--|--|--|
| 6 | Inicio con categorías y recomendados | [ver](https://mobbin.com/flows/98f220ae-7b2b-40d3-b298-88c73f8d32a6) | [ver](https://mobbin.com/flows/0636f66b-1edf-4d88-ab6a-7cb9e6633dd0) | A MEDIAS | `app/(app)/Inicio.tsx:77` (carrusel de hoy) | Categorías de Belleza sí existen (`c/[slug]`); falta la portada propia de belleza. |
| 7 | Reservar otra vez y favoritos en el inicio | [ver](https://mobbin.com/flows/98f220ae-7b2b-40d3-b298-88c73f8d32a6) | [ver](https://mobbin.com/screens/f5492109-e61a-40e3-82ed-3f3457e00269) | A MEDIAS | solo en Cuenta: `cuenta/citas/Citas.tsx:39`, `cuenta/guardados/Guardados.tsx:40` | Traer ambos al inicio (no los encontré en `Inicio.tsx`). |
| 8 | Buscar por servicio o nombre | [ver](https://mobbin.com/flows/f65969a9-1804-4d82-b40d-3f582f9c4e2e) | [ver](https://mobbin.com/screens/e2a4751f-4111-4c74-a9c5-5911d2d16c7f) | TENEMOS | `app/(app)/buscar/Buscar.tsx:53` | Sugerencias de servicios populares (Booksy) no vistas en la nuestra. |
| 9 | Buscar por lugar | [ver](https://mobbin.com/flows/fec99541-f3a9-444f-bb19-a2a25b2c722c) | [ver](https://mobbin.com/screens/eac7a986-feb1-4389-8d93-679a11bc6d29) | TENEMOS | ciudad `CiudadSelector.tsx:143`; distancia `c/[slug]/CategoriaVista.tsx:216` | Sin buscar por barrio o dirección escrita. |
| 10 | Buscar por día y hora, con horas libres en el resultado | [ver](https://mobbin.com/flows/cdcb07b6-9e24-4332-9ece-0515733f10e4) | [ver](https://mobbin.com/screens/eac7a986-feb1-4389-8d93-679a11bc6d29) | FALTA | no encontré filtro de fecha | Filtro «hoy / mañana / fecha» y 3 horas en cada tarjeta. |
| 11 | Mapa de salones | [ver](https://mobbin.com/screens/d7de64ba-df34-4e8f-99de-a90d6a848ab7) | [ver](https://mobbin.com/flows/3770de3a-1d94-432e-a1ff-ab8719326dd0) | TENEMOS | `app/(app)/mapa/Mapa.tsx:95` | Mapa general; sin precio en el pin. |
| 12 | Filtros: tipo, a domicilio, precio, abierto, sin cita | [ver](https://mobbin.com/flows/f65969a9-1804-4d82-b40d-3f582f9c4e2e) | [ver](https://mobbin.com/screens/eac7a986-feb1-4389-8d93-679a11bc6d29) | TENEMOS | `lib/categoria-vista.ts:82`, `lib/categoria.ts:134` | Precio máximo con barra: no encontré. |
| 13 | Ordenar (cerca, nota, precio) | [ver](https://mobbin.com/flows/f65969a9-1804-4d82-b40d-3f582f9c4e2e) | [ver](https://mobbin.com/screens/eac7a986-feb1-4389-8d93-679a11bc6d29) | A MEDIAS | búsqueda de precio más bajo `Buscar.tsx:132` | No encontré selector de orden en la categoría. |

## Página del salón

| nº | Proceso | Fresha | Booksy | Estado | Prueba | Qué falta |
|--|--|--|--|--|--|--|
| 14 | Fotos, horario, dirección, cómo llegar | [ver](https://mobbin.com/flows/1f88498d-1c3b-4610-b61b-cb3f098f6296) | [ver](https://mobbin.com/flows/dbd59a8e-9c33-4349-aad4-00ec6c7b50ed) | TENEMOS | `n/[id]/limpio/FichaLimpia.tsx:151`, pestañas `:214` | - |
| 15 | Lista de servicios con precio y duración | [ver](https://mobbin.com/flows/98f220ae-7b2b-40d3-b298-88c73f8d32a6) | [ver](https://mobbin.com/screens/f8e8b4ec-382f-4c67-a835-1152c195079b) | TENEMOS | `n/[id]/limpio/FichaLimpia.tsx:214` | - |
| 16 | Ver el equipo | [ver](https://mobbin.com/flows/1f88498d-1c3b-4610-b61b-cb3f098f6296) | no visto | TENEMOS | `n/[id]/limpio/FichaLimpia.tsx:126` | - |
| 17 | Perfil de cada persona (servicios, reseñas, idiomas) | [ver](https://mobbin.com/flows/d5677748-4182-4160-b293-8b30b03feb8d) | no visto | EN PLAN B-7 | hoy solo silla rentada: `n/[id]/silla/[n]/page.tsx` | Perfil de empleada. |
| 18 | Portafolio por persona, antes y después, foto con servicio | [ver](https://mobbin.com/flows/d5677748-4182-4160-b293-8b30b03feb8d) | [ver](https://mobbin.com/flows/dbd59a8e-9c33-4349-aad4-00ec6c7b50ed) | EN PLAN B-7 | solo fotos del negocio `FichaLimpia.tsx:151` | Foto ligada a servicio y persona, con botón reservar. |
| 19 | Reseñas: ordenar y filtrar | [ver](https://mobbin.com/flows/68ebf44c-095c-40d3-8192-c419b968cbef) | [ver](https://mobbin.com/flows/4fd50c68-3b5f-49e2-bf07-1ee2384da8e7) | TENEMOS | `n/[id]/limpio/PestResenas.tsx:98` | - |
| 20 | Reseñas por persona o servicio | [ver](https://mobbin.com/flows/68ebf44c-095c-40d3-8192-c419b968cbef) | [ver](https://mobbin.com/flows/4fd50c68-3b5f-49e2-bf07-1ee2384da8e7) | A MEDIAS | no encontré filtro por persona en `PestResenas.tsx:98` | Filtro por persona y servicio. |
| 21 | Guardar en favoritos | [ver](https://mobbin.com/screens/b47e1fca-6a3d-484f-954b-c2ee0cda42ce) | [ver](https://mobbin.com/screens/f5492109-e61a-40e3-82ed-3f3457e00269) | TENEMOS | `n/[id]/limpio/FichaLimpia.tsx:138` | - |
| 22 | Compartir el salón | [ver](https://mobbin.com/screens/b47e1fca-6a3d-484f-954b-c2ee0cda42ce) | no visto | TENEMOS | `n/[id]/limpio/FichaLimpia.tsx:141` | - |
| 23 | Datos útiles (silla de ruedas, parqueo, pago) | [ver](https://mobbin.com/flows/1f88498d-1c3b-4610-b61b-cb3f098f6296) | no visto | A MEDIAS | aviso del depósito `FichaLimpia.tsx:257` | No comprobé accesibilidad ni parqueo en la ficha. |
| 24 | Paquetes, vales y membresías a la venta en la ficha | [ver](https://mobbin.com/flows/1f88498d-1c3b-4610-b61b-cb3f098f6296) | [ver](https://mobbin.com/flows/fcc0149d-6d32-4844-905e-18e7fdcd4e03) | EN PLAN B-8 | no hay en el código | Paquetes; vales y membresía ver Decidido. |

## Reservar

| nº | Proceso | Fresha | Booksy | Estado | Prueba | Qué falta |
|--|--|--|--|--|--|--|
| 25 | Reservar un servicio, elegir día y hora | [ver](https://mobbin.com/flows/7121fd1b-35ef-48da-87d5-aacbd1ba81a8) | [ver](https://mobbin.com/flows/eda17f47-0e6c-4281-bc64-9e014c1af13e) | TENEMOS | `n/[id]/cita/CitaL.tsx:32`, 14 días `lib/citas.ts:62` | Hasta 6 meses (FF) aún no: hoy 14 días. |
| 26 | Ver más de 14 días / calendario | [ver](https://mobbin.com/flows/f82d8a36-8251-4140-bcef-e1a35cd4119e) | [ver](https://mobbin.com/flows/eda17f47-0e6c-4281-bc64-9e014c1af13e) | A MEDIAS | `lib/citas.ts:62` DIAS=14 | Calendario de mes y hasta 6 meses (FF). |
| 27 | Extras del servicio | [ver](https://mobbin.com/flows/98f220ae-7b2b-40d3-b298-88c73f8d32a6) | [ver](https://mobbin.com/screens/f8e8b4ec-382f-4c67-a835-1152c195079b) | TENEMOS | `n/[id]/limpio/Cita.tsx:14`, `n/[id]/cita/Booking.tsx:107` | - |
| 28 | Varios servicios en una cita o combo | [ver](https://mobbin.com/flows/98f220ae-7b2b-40d3-b298-88c73f8d32a6) | [ver](https://mobbin.com/flows/eda17f47-0e6c-4281-bc64-9e014c1af13e) | EN PLAN B-4 | hoy un servicio por reserva | Sumar servicios y combos. |
| 29 | Elegir persona o «cualquiera» | [ver](https://mobbin.com/flows/7121fd1b-35ef-48da-87d5-aacbd1ba81a8) | [ver](https://mobbin.com/flows/eda17f47-0e6c-4281-bc64-9e014c1af13e) | TENEMOS | `n/[id]/cita/CitaL.tsx:29` | - |
| 30 | Reservar en grupo | [ver](https://mobbin.com/flows/4dbd517d-542d-4d23-85d2-6ee325414003) | no visto | EN PLAN B-4 | no hay en el código | 2 a 4 personas. |
| 31 | Para otra persona o un niño | no visto | [ver](https://mobbin.com/screens/efcc898e-9db4-49d3-b882-6b4cbfcec8bc) | TENEMOS | `n/[id]/cita/CitaL.tsx:40`, `Booking.tsx:177` | Casilla de tutor para menores. |
| 32 | Guardar familiares para no escribirlos otra vez | no visto | [ver](https://mobbin.com/flows/e20871b2-50fe-446c-b2f9-166c690a1c8d) | A MEDIAS | se escribe cada vez `CitaL.tsx:40` | Lista de personas en la cuenta. |
| 33 | A domicilio (dirección) | no visto | [ver](https://mobbin.com/screens/eac7a986-feb1-4389-8d93-679a11bc6d29) | TENEMOS | `n/[id]/cita/CitaL.tsx:37` | - |
| 34 | Día lleno: ir al siguiente día libre | [ver](https://mobbin.com/flows/7121fd1b-35ef-48da-87d5-aacbd1ba81a8) | [ver](https://mobbin.com/screens/f0d70080-560a-45b4-92d0-36b906228356) | TENEMOS | `n/[id]/cita/CitaL.tsx:36` | No hay «ver todo el equipo» desde ahí. |
| 35 | Lista de espera | [ver](https://mobbin.com/screens/e7f0bf07-0aa9-402e-9b35-182a0345ac82) | [ver](https://mobbin.com/screens/f0d70080-560a-45b4-92d0-36b906228356) | A MEDIAS | `lib/citas.ts:630`, aviso `lib/citas-flujo.ts:153` | Rango de horas y lista en «Mis citas» (B-4); no vi aviso al mover una cita. |
| 36 | Nota y fotos de referencia | [ver](https://mobbin.com/flows/9e2f475b-e2bf-4bad-9f2c-4cd6c0d738cf) | [ver](https://mobbin.com/flows/eda17f47-0e6c-4281-bc64-9e014c1af13e) | TENEMOS | `n/[id]/cita/CitaL.tsx:46` | - |
| 37 | Preguntas y formulario del servicio | buscador: [ayuda](https://www.fresha.com/help-center/knowledge-base/clients/102283-complete-and-sign-forms) | no visto | A MEDIAS | preguntas `n/[id]/cita/CitaL.tsx:45` | Formulario guardado y prueba de alergia (B-5). |
| 38 | Consentimiento firmado | [ver](https://mobbin.com/flows/a52b9e8d-f553-4b15-b2af-c16f6bf7d08b) | no visto (hay «Custom Forms»: [ver](https://mobbin.com/flows/a683288e-ee3f-45d1-b930-2dcd0a24b1c6)) | EN PLAN B-5 | no encontré firma | Firma antes de la cita y ver lo firmado. |
| 39 | Edad mínima | no visto | no visto | TENEMOS | `n/[id]/cita/CitaL.tsx:44` | Por propia declaración (FF). |
| 40 | Ver la regla de cancelar antes de confirmar | [ver](https://mobbin.com/flows/3f8df243-a46b-4089-a0b9-818b04735a48) | [ver](https://mobbin.com/screens/eda14120-a4bf-4017-b1f9-0758a8d90bf6) | A MEDIAS | una línea (`v.pol`) en `CitaL.tsx` | «Regla de esta cita» con montos, fecha límite y aceptación. |
| 41 | Depósito con tarjeta al reservar | [ver](https://mobbin.com/flows/7121fd1b-35ef-48da-87d5-aacbd1ba81a8) | [ver](https://mobbin.com/screens/eda14120-a4bf-4017-b1f9-0758a8d90bf6) | TENEMOS | `n/[id]/cita/CitaL.tsx:56`, `Booking.tsx:212` | Por servicio, en B-1. |
| 42 | Tarjeta guardada y tarjeta rechazada | [ver](https://mobbin.com/flows/7121fd1b-35ef-48da-87d5-aacbd1ba81a8) | [ver](https://mobbin.com/flows/5a98b488-c1b2-43e3-8416-db78d035bd1e) | TENEMOS | `Booking.tsx:215`, `CitaL.tsx:51` | - |
| 43 | Código de descuento | [ver](https://mobbin.com/screens/f5fe3d21-065d-409d-89dc-81c269ac390e) | no visto | A MEDIAS | solo cupones de monedas `lib/cupones.ts:64` | No hay casilla de código en la reserva. |
| 44 | Confirmación de la reserva | [ver](https://mobbin.com/flows/7121fd1b-35ef-48da-87d5-aacbd1ba81a8) | [ver](https://mobbin.com/flows/eda17f47-0e6c-4281-bc64-9e014c1af13e) | TENEMOS | `cita/[num]/limpio/Vista.tsx:111` | - |

## Antes de la cita

| nº | Proceso | Fresha | Booksy | Estado | Prueba | Qué falta |
|--|--|--|--|--|--|--|
| 45 | Añadir al calendario | [ver](https://mobbin.com/flows/98f220ae-7b2b-40d3-b298-88c73f8d32a6) | buscador: [ayuda](https://biz.booksy.com/en-us/features/customer-app) | TENEMOS | `cita/[num]/Estado.tsx:395` | - |
| 46 | Recordatorios | [ver](https://mobbin.com/screens/fda7f9f7-3b82-413d-ac4b-0a98251a657a) | [ver](https://mobbin.com/flows/797b60aa-3d54-45ff-bf00-67ce662cc1ba) | A MEDIAS | 24 h y 2 h en Avisos `lib/citas-flujo.ts:343` | Por SMS o correo: esperan proveedor. |
| 47 | Confirmar asistencia desde el recordatorio | buscador: no hallado | no visto | FALTA | no encontré | Botón «Sí voy» y aviso al salón. |
| 48 | Voy tarde | no visto | no visto | TENEMOS | `cita/[num]/limpio/Vista.tsx:43`, `lib/citas-flujo.ts:706` | Más de lo que vi en ellos. |
| 49 | Ya llegué | no visto | no visto | FALTA | solo lo marca el negocio (`lib/citas-no-atendida.ts:78`) | Idea de theCut (ideas-grandes-apps-belleza.md). |
| 50 | Cómo llegar y notas de entrada | [ver](https://mobbin.com/flows/a52b9e8d-f553-4b15-b2af-c16f6bf7d08b) | [ver](https://mobbin.com/flows/4b64f0b3-384d-4ccf-808f-588d0c191d46) | TENEMOS | `cita/[num]/limpio/Vista.tsx:111` | Nota de parqueo del salón: no comprobé. |
| 51 | Mis citas: próximas y pasadas | [ver](https://mobbin.com/flows/6efa412c-a6d5-44e8-83ab-7be1162c7206) | [ver](https://mobbin.com/flows/4b64f0b3-384d-4ccf-808f-588d0c191d46) | TENEMOS | `cuenta/citas/Citas.tsx:28` | - |
| 52 | Mensajes con el salón | [ver](https://mobbin.com/screens/1b70e7df-5947-417d-a8a7-3665bf4cabdf) | no visto | TENEMOS | `cuenta/mensajes/[negocio]/Chat.tsx:112` | - |
| 53 | Compartir la cita | no visto | no visto | FALTA | no encontré | Enviar fecha y dirección a quien acompaña. |

## Cambiar o cancelar

| nº | Proceso | Fresha | Booksy | Estado | Prueba | Qué falta |
|--|--|--|--|--|--|--|
| 54 | Cambiar de hora | [ver](https://mobbin.com/flows/dedcca26-351c-4e76-8c6f-c0961ae79db7) | [ver](https://mobbin.com/flows/7f8dadcc-b532-4d8e-afd2-541ce4c67c58) | TENEMOS | `cita/[num]/limpio/Vista.tsx:114` | - |
| 55 | Cancelar, viendo lo que cuesta | [ver](https://mobbin.com/flows/dbf5a9e8-ead8-4164-9144-6a88ec98d659) | [ver](https://mobbin.com/flows/93ec43fb-9130-44b9-8b4d-fbfc615c1b38) | TENEMOS | `cita/[num]/limpio/Vista.tsx:118`, `lib/citas-salidas.ts:217` | - |
| 56 | Devolución del depósito | buscador: [ayuda](https://www.fresha.com/help-center/knowledge-base/payments/617-charge-no-show-and-cancellation-fees) | buscador: [ayuda](https://biz.booksy.com/features/no-show-protection) | TENEMOS | `lib/citas-salidas.ts:234` | - |
| 57 | No llegó: defensa de la clienta | buscador: [ayuda](https://www.fresha.com/help-center/knowledge-base/payments/617-charge-no-show-and-cancellation-fees) | buscador: [ayuda](https://biz.booksy.com/features/no-show-protection) | TENEMOS | «Sí fui» 24 h `lib/cita-no-llego.ts:56` | Más de lo que vi en ellos. |
| 58 | Disputar un cargo o pedir ayuda | buscador: [ayuda](https://www.fresha.com/help-center/knowledge-base/wallets/107-manage-chargebacks) | no visto | TENEMOS | `lib/ayuda-cita.ts:47`, `cita/[num]/ayuda` | - |
| 59 | Cargo por no llegar a la tarjeta, con tope | buscador: [ayuda](https://www.fresha.com/help-center/knowledge-base/payments/617-charge-no-show-and-cancellation-fees) | buscador: [ayuda](https://biz.booksy.com/features/no-show-protection) | EN PLAN B-6 | solo depósito hoy | Solo si el negocio lo activa (FF). |

## Pagar

| nº | Proceso | Fresha | Booksy | Estado | Prueba | Qué falta |
|--|--|--|--|--|--|--|
| 60 | Pagar el resto en la app | [ver](https://mobbin.com/flows/7121fd1b-35ef-48da-87d5-aacbd1ba81a8) | [ver](https://mobbin.com/screens/eda14120-a4bf-4017-b1f9-0758a8d90bf6) | EN PLAN B-6 | hoy se anota el pago en el local `lib/cita-cierre.ts:94` | - |
| 61 | Propina en la app | no visto | no visto | EN PLAN B-6 | no hay en el código | - |
| 62 | Recibo | no visto | [ver](https://mobbin.com/screens/ff860e7e-03c6-4ba6-8307-f12eabfaf568) | TENEMOS | `cita/[num]/limpio/Piezas.tsx:15` | Por correo: espera proveedor. |
| 63 | Movimientos y reembolsos | [ver](https://mobbin.com/flows/4052ac9c-8646-4527-b55c-bc6ae270b20f) | [ver](https://mobbin.com/flows/a683288e-ee3f-45d1-b930-2dcd0a24b1c6) | TENEMOS | `cuenta/pagos/Pagos.tsx:81` | - |
| 64 | Métodos de pago: añadir y quitar | [ver](https://mobbin.com/flows/4325b81a-abf1-4d2a-8e20-bef6a942f62e) | [ver](https://mobbin.com/flows/5a98b488-c1b2-43e3-8416-db78d035bd1e) | A MEDIAS | quitar `cuenta/pagos/Pagos.tsx:37`; se agrega solo al pagar | Añadir tarjeta desde la cuenta. |
| 65 | Puntos o sellos de fidelidad del salón | buscador: [ayuda](https://www.fresha.com/help-center/knowledge-base/clients/101619-client-loyalty-overview) | [ver](https://mobbin.com/flows/1ae22bda-b036-419c-9f88-203a2ee0b41e) | FALTA | no encontré (hay monedas de comunidad) | Decidir; no está en B-0..B-10. |
| 66 | Invitar y ganar por recomendar el salón | buscador: [ayuda](https://www.fresha.com/help-center/knowledge-base/clients/101651-set-up-and-manage-client-loyalty-referrals) | no visto | FALTA | solo invitar a la app `cuenta/invitar/Invitar.tsx:11` | Decidir. |
| 67 | Comprar paquete y usar sus sesiones | [ver](https://mobbin.com/flows/bb2da415-8d9d-4262-b1d5-9f356dd9a48b) | [ver](https://mobbin.com/flows/d71e2a8c-83c3-40fc-84c2-cafd70f8fe68) | EN PLAN B-8 | no hay en el código | Saldo de sesiones visible. |
| 68 | Membresía del salón | [ver](https://mobbin.com/flows/4ffa454a-4f0c-4a47-be91-5ed5fcf6f628) | no visto | DESPUÉS (FF) | - | - |
| 69 | Tarjeta de regalo o vale | [ver](https://mobbin.com/flows/b5e004db-70e3-41d2-81e5-5267a12c268a) | [ver](https://mobbin.com/flows/648515ed-8b7b-4e52-967b-9b41f9e3b68c) | DESPUÉS (FF) | - | - |
| 70 | Comprar productos del salón | [ver](https://mobbin.com/flows/4325b81a-abf1-4d2a-8e20-bef6a942f62e) | no visto | EN PLAN B-9 | no hay en el código | - |

## Después

| nº | Proceso | Fresha | Booksy | Estado | Prueba | Qué falta |
|--|--|--|--|--|--|--|
| 71 | Escribir reseña con fotos | no visto | [ver](https://mobbin.com/screens/c1003608-fd13-4ea9-9319-3df8a977c375) | TENEMOS | `n/[id]/resena/EscribirL.tsx:39` | - |
| 72 | Ver la respuesta del salón | [ver](https://mobbin.com/flows/68ebf44c-095c-40d3-8192-c419b968cbef) | [ver](https://mobbin.com/flows/4fd50c68-3b5f-49e2-bf07-1ee2384da8e7) | TENEMOS | respuestas en `n/[id]/limpio/PestResenas.tsx:98` | - |
| 73 | Repetir la cita | [ver](https://mobbin.com/flows/6efa412c-a6d5-44e8-83ab-7be1162c7206) | [ver](https://mobbin.com/flows/93ec43fb-9130-44b9-8b4d-fbfc615c1b38) | TENEMOS | `cuenta/citas/Citas.tsx:39` | Confirmar que precarga persona y extras (no lo comprobé). |
| 74 | Citas fijas (cada 2 o 3 semanas) | buscador: no hallado (lado clienta) | no visto | EN PLAN B-4 | no hay en el código | - |
| 75 | Reportar reseña, negocio o mensaje | no visto | [ver](https://mobbin.com/screens/d959db7a-4b94-44ca-81d1-4162e77d5f5f) | TENEMOS | `PestResenas.tsx:144`, `FichaLimpia.tsx:301`, `Chat.tsx:86` | - |
| 76 | Bloquear a un salón en los mensajes | [ver](https://mobbin.com/flows/64076695-4038-4f32-9087-f3d798d8b406) (archivar) | no visto | FALTA | no encontré | Bloquear o archivar conversación. |

## Cuenta

| nº | Proceso | Fresha | Booksy | Estado | Prueba | Qué falta |
|--|--|--|--|--|--|--|
| 77 | Perfil (nombre, foto, teléfono) | [ver](https://mobbin.com/flows/46cfd46b-c078-40e9-be75-c377a1fda15c) | [ver](https://mobbin.com/flows/a683288e-ee3f-45d1-b930-2dcd0a24b1c6) | TENEMOS | `cuenta/perfil/Perfil.tsx:57` | - |
| 78 | Familia y amigos | no visto | [ver](https://mobbin.com/flows/e20871b2-50fe-446c-b2f9-166c690a1c8d) | A MEDIAS | solo dentro de la reserva `CitaL.tsx:40` | Mismo hueco que «guardar familiares». |
| 79 | Direcciones | [ver](https://mobbin.com/flows/46cfd46b-c078-40e9-be75-c377a1fda15c) | [ver](https://mobbin.com/flows/a683288e-ee3f-45d1-b930-2dcd0a24b1c6) | TENEMOS | `cuenta/direcciones/Direcciones.tsx:29` | - |
| 80 | Avisos: qué y por dónde | [ver](https://mobbin.com/screens/fda7f9f7-3b82-413d-ac4b-0a98251a657a) | [ver](https://mobbin.com/flows/797b60aa-3d54-45ff-bf00-67ce662cc1ba) | TENEMOS | `cuenta/avisos/Avisos.tsx:53` | - |
| 81 | Idioma y letra grande | [ver](https://mobbin.com/flows/4325b81a-abf1-4d2a-8e20-bef6a942f62e) | [ver](https://mobbin.com/flows/59db1bce-7ab5-42d0-8eda-d28e86b1194e) | TENEMOS | `cuenta/ajustes/Ajustes.tsx:33` | - |
| 82 | Privacidad y bajar mis datos | [ver](https://mobbin.com/flows/46cfd46b-c078-40e9-be75-c377a1fda15c) | no visto | TENEMOS | `cuenta/ajustes/privacidad/Privacidad.tsx:67`, `privacidad/datos/Datos.tsx:19` | - |
| 83 | Borrar la cuenta | [ver](https://mobbin.com/flows/f09f0f08-0e7e-4fdd-a859-6760579a71c3) | no visto | TENEMOS | `cuenta/ajustes/borrar/Borrar.tsx:21` | - |
| 84 | Ayuda y comentarios | [ver](https://mobbin.com/flows/4325b81a-abf1-4d2a-8e20-bef6a942f62e) | [ver](https://mobbin.com/flows/a683288e-ee3f-45d1-b930-2dcd0a24b1c6) | TENEMOS | `ayuda/CentroAyuda.tsx:32` | - |

## FALTA y A MEDIAS, por orden de valor para abrir

| orden | nº | Qué | Tamaño | Toca |
|--|--|--|--|--|
| 1 | 10 | Buscar por fecha y hora | grande | - |
| 2 | 40 | «Regla de esta cita» con montos, fecha y aceptación | medio | dinero |
| 3 | 35 | Completar la lista de espera (rango, Mis citas, mover cita) | medio | datos personales |
| 4 | 26 | Calendario y reserva hasta 6 meses | medio | - |
| 5 | 47 | Confirmar asistencia (menos faltas) | chico | permisos |
| 6 | 37 | Formulario guardado (con B-5) | grande | datos personales (salud) |
| 7 | 7 | Volver a reservar y favoritos en el inicio | chico | - |
| 8 | 20 | Filtro de reseñas por persona | chico | - |
| 9 | 32 | Familia guardada en la cuenta (también nº 78) | medio | datos personales (menores) |
| 10 | 49 | Botón «Ya llegué» | chico | permisos |
| 11 | 43 | Código de descuento en la reserva | medio | dinero |
| 12 | 64 | Añadir tarjeta desde la cuenta | chico | dinero |
| 13 | 65 | Sellos o puntos (decidir primero) | grande | dinero |
| 14 | 46 | Recordatorio por SMS y correo (espera proveedor) | medio | datos personales |
| 15 | 13 | Ordenar resultados | chico | - |
| 16 | 6 | Portada de belleza | medio | - |
| 17 | 23 | Datos útiles del local | chico | - |
| 18 | 53 | Compartir la cita | chico | datos personales |
| 19 | 76 | Bloquear o archivar conversación | chico | permisos |
| 20 | 66 | Premio por recomendar (decidir) | grande | dinero |
| 21 | 2 | Otras formas de entrar (decidir) | grande | permisos, datos personales |
| 22 | 5 | Categorías favoritas | chico | datos personales |

Ya en plan (no olvidar al construir): B-4 varios servicios, grupo y citas fijas; B-5 consentimiento; B-6 pagar, propina y cargo por no llegar; B-7 perfil y portafolio; B-8 paquetes; B-9 productos.

## Decidido no, o después

- Tarjeta de regalo y membresía mensual: después de abrir (FF).
- No se cobra renta ni comisión a quien renta silla; cada quien lleva lo suyo (FF). Es del negocio; se anota para no copiarlo.
- Cargo por no llegar: solo si el negocio lo activa, con tope y tarjeta (FF, B-6).
- No copiar (`recorridos-belleza.md`): ventanas de publicidad a mitad de reserva, resultados pagados o sello «recomendado», propina sugerida hasta 45 %, grupos de 15.
- Precio más caro en hora llena y quiosco de entrada: no se copian.
- Cargo de conveniencia a la clienta (visto en Fresha) y cobrar todo al reservar: cambiaría una regla; no está decidido, no se hace sin el fundador.

## No comprobado

- Nada se probó en el navegador; solo código y planes.
- Ayuda de Booksy sobre disputas, bloquear, idioma y borrar cuenta: no hallada en el buscador. Reservas fijas y confirmar asistencia en Fresha desde la clienta: no halladas.
