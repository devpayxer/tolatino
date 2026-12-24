# Página pública mínima

> **BORRADOR. Falta el abogado.** Nada de esto está publicado. Publicarlo es decisión del fundador.

Es la web que abrirán las operadoras de mensajes, Apple, Google, Stripe y Amazon para comprobar que la empresa existe. Hoy verían la versión 1 («Llegando a Houston»).

## Qué tiene

| Página | Archivo | Quién la mira |
|---|---|---|
| Inicio | [inicio.md](inicio.md) | Todos |
| Contacto | [contacto.md](contacto.md) | Todos; Stripe pide atención al cliente (b) |
| Mensajes de texto | [mensajes.md](mensajes.md) | Telnyx y las operadoras |
| Privacidad | [privacidad.md](privacidad.md) | Todos |
| Términos | [terminos.md](terminos.md) | Todos; Stripe pide reembolsos y cancelación (b) |

Cada archivo trae el español y el inglés. La página no pide datos ni tiene formularios: así se publica sin encender la app, su base ni el acceso anticipado.

## Qué se reutiliza de la app v2

| Ya existe | Dónde | Qué se aprovecha |
|---|---|---|
| Página de acceso anticipado | `apps/web/app/acceso/`, textos en `apps/web/lib/textos-acceso.ts` | El diseño y la mitad de los textos. Tal cual no sirve todavía: pide el teléfono y manda un código, y eso necesita Telnyx |
| Privacidad y Términos completos | `docs/legal/us/` y `docs/legal/us-pa/` | De ahí salen estos resúmenes. Al abrir, los completos los reemplazan |
| Páginas legales con versión y fecha | `apps/web/lib/legal.ts` | Para la app completa. No dejan publicar en producción sin la revisión del abogado |
| Soporte | `/soporte` | Más adelante. Hoy hace falta un correo y un teléfono a la vista |

**Falta y es nuevo:** la página de contacto, la de mensajes de texto, el apartado de mensajes en la Privacidad y los datos de la empresa.

## Lo que hay que cambiar en la app v2

No lo hace este carril; el plan para construirlos está en [mensajes-app.md](../mensajes-app.md). **La página de mensajes promete cosas que la app todavía no cumple.** Los cinco cambios van antes de enviar el registro a Telnyx y antes de abrir:

1. **La pantalla del teléfono** solo dice «Al seguir aceptas los Términos y la Privacidad». Le falta lo que piden las operadoras (b): quién escribe, qué manda, cuántos, tarifas, STOP, HELP y los enlaces. Vale también para la hoja de entrar, la de publicar un negocio y la de acceso anticipado.
2. **La casilla de los avisos,** opcional y sin marcar (b). Hoy los avisos salen mientras la persona no los apague. Es un cambio de producto: lo decide el fundador. Sin la casilla, los textos cambian y el registro puede ser rechazado.
3. **Los mensajes.** Hoy ni los códigos ni los avisos dicen STOP, y no existe el mensaje de alta.
4. **STOP y HELP.** Hoy las respuestas dependen de que El Compa esté encendido por mensaje, y HELP no da un contacto. Deben contestar siempre. Hay que probar con un número real si STOP corta también los códigos.
5. **Qué más sale por ese número.** También salen invitaciones de equipo, avisos de moderación, «ya abrimos» y El Compa. O se declaran en la campaña, o no salen por ahí. Las promociones están apagadas; encenderlas pide otro permiso.

La Privacidad completa (`docs/legal/us/privacidad.es.md` y `.en.md`) ya tiene el apartado de mensajes, como borrador.

## Para publicarla

1. El abogado revisa los cinco textos (preguntas 1 a 3 de su paquete).
2. El fundador da los datos de la empresa y decide qué dirección, teléfono y correo son públicos. No conviene una dirección particular.
3. El fundador da el OK.
4. Nosotros la montamos con el sistema de diseño, enviamos la captura en teléfono y computadora, y la publicamos.

La página de mensajes debe llevar además una **captura real** de la pantalla donde se escribe el teléfono, porque quien revisa no puede entrar en la app. Se hace cuando esa pantalla tenga el texto nuevo.

**Un riesgo con Stripe (b):** puede rechazar una web que parezca «en construcción». La nuestra dice que la app no está abierta, porque es verdad. Por eso explica ya qué se vende, cómo se paga y cómo se devuelve.

## Lista antes de enviar el registro de mensajes

Sale del buscador sobre los sitios de Telnyx y Stripe (b). La red no deja abrir sus páginas.

- [ ] Los cinco cambios de la app están hechos.
- [ ] La web abre sin contraseña y dice la marca y qué hace.
- [ ] El nombre de la empresa es el mismo que en el registro y en Stripe.
- [ ] Hay contacto, reembolsos y cancelación.
- [ ] La Privacidad dice que el número y el permiso no se comparten con otros para publicidad.
- [ ] El permiso para mensajes va aparte del correo, de las llamadas y de los Términos.
- [ ] Los mensajes de ejemplo coinciden con el tipo de campaña. Si uno lleva un código, la campaña tiene que incluir códigos.

Fuentes (b): [requisitos de campaña](https://support.telnyx.com/en/articles/9940291-10dlc-campaign-compliance-requirements), [formulario de permiso](https://support.telnyx.com/en/articles/10684260-10dlc-opt-in-form), [privacidad y términos](https://support.telnyx.com/en/articles/8159875-10dlc-privacy-policy-terms-and-conditions-best-practices), [web para Stripe](https://support.stripe.com/questions/business-website-for-account-activation-faq).
