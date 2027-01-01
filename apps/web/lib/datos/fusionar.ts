import "server-only";
import type { PoolClient } from "pg";
import { dineroAtras } from "./fusion-dinero";
import { ident, mapa } from "./mapa";
import { ponerAcceso } from "../acceso-db";
import type { Motivo } from "./al-unir";

/* 9d · Fusionar cuentas (L186; fase9-apertura.md §2 0134 account_merges, §4 9d). Una persona con dos cuentas (cambió de número y creó otra):
   lo pide una persona del equipo en Usuarios 360° › Privacidad (Cambios sensibles, tipo mergeUser) y lo aplica OTRA (decidirCambio; la base lo
   exige también: account_merges.approved_by <> requested_by). Lo que se mueve lo dice el mapa (fusion = 'mover'): pedidos, cobros, direcciones,
   guardados, reseñas, publicaciones… Y lo VIVO de lo demás (LO_VIVO: el boleto que todavía entra, el RSVP, el cupón sin usar…; 23 dic, ADM-17). Lo que no se
   mueve (puntos, monedas, boletos usados, mensajes, sesiones, la tarjeta) queda en la cuenta fusionada con su porqué (SE_QUEDA, en el guardián fusionLlevaLoPagado). Una fila que chocaría con una que la otra cuenta ya tiene (el mismo guardado dos veces) se queda donde estaba. Una fila que, movida,
   relacionaría a la cuenta que queda consigo misma de una forma que la app no permite (CON_LA_OTRA, abajo) también se queda donde estaba. La
   cuenta de origen queda «fusionada» (no entra; su teléfono queda vacío) y apunta a la otra (merged_into). account_merges lo anota (solo
   inserción): lo movido por tabla (tables) y lo que se quedó en la fusionada, por apuntar a la otra cuenta o por chocar (stayed). Los bloqueos y
   silencios de la cuenta que se va pasan también a la que queda (copiados, en los dos sentidos). Una cuenta dueña o del equipo de un negocio no se
   fusiona: primero se transfiere el negocio. Tampoco si cualquiera de las dos tiene una sanción activa: primero se resuelve o vence. Ni si
   cualquiera de las dos se está borrando (sus 30 días): lo fusionado se borraría con ella.
   29 nov (0244) · Lo que otras personas tienen con la cuenta que se va: quienes la seguían pasan a seguir a la que queda (salvo la que queda misma,
   quien ya la sigue, quien tiene un bloqueo con ella y otra cuenta fusionada). Lo que la que se va le dio a lo de la que queda deja de contar (sus votos: counted = false,
   y los puntos que dieron se revierten; su «útil»: reviews_utiles). La reseña de conflicto de interés que se queda (la de la que se va a un negocio
   de la que queda) abre sola un reporte «coi» en Reportes de contenido. Después, la exportación y la purga de la que queda recorren también las
   fusionadas (fusionadas_en), y una sanción a la fusionada falla clara (aplicarSancion).
   29 nov (0246, tercera revisión de Fable) · Y en sentido inverso: lo que la que queda le dio a lo de la que se va que se quedó en la fusionada deja de
   contar también (sus votos, con sus puntos revertidos: com_votos_fusion_vuelta; su «útil»: reviews_utiles cuenta sin las marcas de la misma persona).
   El reporte «coi» es de To'Latino (by_system): no cuenta en el cupo de quien aplicó la fusión ni sale en su archivo, y la cola dice «To'Latino
   (automático)».
   29 nov (0254, lo que quedaba de la tercera revisión de Fable) · Toda la persona, en cadena (E se fusionó antes en D, G en H): los votos de cualquier
   cuenta de la persona a lo de cualquier otra dejan de contar con sus puntos revertidos una vez (com_votos_fusion y com_votos_fusion_vuelta), y el
   «útil» se recalcula en las reseñas de toda la persona. El reporte «coi» va a nombre de la cuenta fusionada (la autora de la reseña: ya no entra, nadie
   necesita su lugar en content_reports_uno_idx), no de quien aplicó la fusión: antes ocupaba su lugar y esa persona veía la reseña como «reportada» sin
   poder reportarla aparte. Quién aplicó la fusión queda en account_merges (approved_by).
   29 nov (0256) · Lo que se queda en la fusionada (CON_LA_OTRA) se decide con la persona entera, en cadena: lo que la que queda O sus fusionadas de
   antes (G en H) hicieron con lo de la que se va, y lo que la que se va hizo con sus fusionadas de antes (E en D), no pasa a la que queda. La base exige
   lo mismo al cambiar el autor y al seguir (com_autor_antes y follows_antes con toda la persona).
   30 nov (0264) · Una persona, una vez: nada la cuenta dos veces. Al cerrar la cuenta, la base (users_fusionada_una_vez → persona_una_vez) termina los
   seguimientos dobles o entre sus cuentas (un estado: follows.ended_at), deja contando un solo voto suyo a lo de un tercero y un solo «útil», devuelve la
   primera recomendación que abrió un voto de la misma persona, y recalcula las cifras de cada cuenta suya. La app lee follows con «ended_at is null».
   24 dic (0713) · El puesto de mercado que lleva la cuenta que se va pasa a la que queda, con su lista y sus apartados (cuelgan del puesto). Solo el que lleva hoy:
   uno que el mercado le quitó ya no la nombra, y no vuelve. No da nada del equipo ni del panel del mercado.
   24 dic (S-113) · Qué impide unirlas, qué se queda y por qué: lib/datos/al-unir.ts (LA lista). Se vuelve a mirar aquí, con las dos cuentas bloqueadas. La invitación a
   la beta de una ciudad pasa (0714); si la que queda ya tuvo una de esa ciudad, viva o quitada, manda la suya. */
export type ResFusion = { ok: true; avisos: Array<import("../negocio-cambios").Aviso>; tablas: Record<string, number>; quedan: Record<string, number>; bloqueos: number; votos: number; puntos: number; utiles: number; coi: number;
  votosVuelta: number; puntosVuelta: number; utilesVuelta: number } | { ok: false; msg: string; en?: string; motivos?: Motivo[] };

/* 29 nov · Lo que la fila tiene con la cuenta que QUEDA (LAUNCH 9b «La fusión de dos cuentas que se relacionaban entre sí deja filas que la app no
   permite»). La fusión movía cada fila «mover» tal cual: si la cuenta que se va seguía a la que queda, la que queda terminaba siguiéndose a sí misma;
   si reseñó un negocio de la otra, quedaba la reseña del dueño a su propio negocio; la mejor respuesta de una publicación propia, lo propio votado…
   Por cada fila «mover» del mapa (tabla.columna), cada columna de la tabla que apunta a otra persona, a un negocio o a algo que alguien publicó
   (`columnas`), y lo que otra tabla le pone encima a la fila (`encima`: un voto, «útil», un reporte), dice qué pasa cuando apunta a la cuenta que
   queda:
     queda  la fila NO se mueve: sigue en la fusionada, tal cual (nada se borra ni cambia de estado: es lo más reversible). Moverla dejaría algo que la
            app no permite (`regla`, con el texto que la app o la base dicen). `queda` es la condición SQL sobre la fila (alias x; $2 = la cuenta que queda;
            desde la 0256, lo de una persona mira la persona entera: PERSONA, abajo).
     pasa   la app lo deja con lo propio (pedir en su propio negocio, guardarlo, responderse en un hilo…) o la columna es del equipo o de la misma
            persona: se mueve como todo lo demás. Dice por qué.
   La prueba pruebas/e2e/fusion9b.cjs (contra la base, en una transacción que se deshace) falla si una columna de relación de una tabla «mover» no
   está aquí, si una tabla «mover» no tiene su caso, o si una fila de estas se mueve. Lo que la base ya rechaza al seguir, elegir la mejor respuesta
   o votar también lo rechaza al cambiar la persona (0240: follows_antes, com_autor_antes): sin esta lista, la fusión fallaría entera. Guardián
   fusionSinFilasImposibles; al revés alreves9bfusion. */
export type Caso = { queda: string; regla: string } | { pasa: string };
export type ConLaOtra = { columnas: Record<string, Caso>; encima?: Record<string, Caso> };
// Un negocio de la cuenta que queda: su dueña o alguien de su equipo activo (la regla «propio» de la Comunidad, esSuNegocio en lib/comunidad.ts). Solo
// la cuenta que queda: una fusionada no es dueña ni del equipo de un negocio (fusionar no la deja irse siéndolo, y ya no entra).
const SU_NEGOCIO = (col: string) =>
  `exists (select 1 from businesses b where b.id = x.${col} and (b.owner_user_id = $2::uuid or exists (select 1 from business_members m where m.business_id = b.id and m.user_id = $2::uuid and m.status = 'active')))`;
/* 29 nov (0256 · LAUNCH 9b «Fusión 0254: lo que queda», (1)) · La persona ENTERA, en cadena: las cuentas de la que queda (ella y sus fusionadas de antes:
   G en H) y las de la que se va (ella y las suyas: E en D). Antes las condiciones miraban solo la cuenta que queda ($2): lo que G (fusionada en H) votó, reportó, ocultó o respondió mejor de D pasaba
   a H y quedaba «de la misma persona» (la publicación «reportada» por ella misma), y H terminaba siguiendo a G si D la seguía; con la base de la 0256
   (follows_antes y com_autor_antes miran la persona) esa fusión fallaría entera. Lo de la que se va con sus fusionadas (D seguía a E, la mejor respuesta
   de E en una publicación de D…) tampoco pasa a la que queda: ya era de la misma persona y movido sería algo que la app no deja hacer a la que entra.
   La lista: sus_cuentas de la que queda ($2, en una subconsulta que no mira la fila: una vez por sentencia) y sus_cuentas de la columna de la persona
   de la fila (en este update, la que se va); cada condición busca por la llave de su tabla (user_id = any). Medido en la 0256: la fusión de 6 883 filas, de
   ~2,75 s a ~2,9–3,1 s. Como texto para follows.target_id; como uuid[] para lo demás. */
const PERSONA_TXT = (col: string) => `((select sus_cuentas($2::uuid)) || sus_cuentas(x.${col}))`;
const PERSONA = (col: string) => `(${PERSONA_TXT(col)}::uuid[])`;
// Alguien de la persona votó, reportó u ocultó para sí lo que la fila es (target_kind de com_votes, content_reports y com_hidden_for); `col`, la columna
// de la persona de la fila (su autora).
const VOTO = (k: string, col: string) => `exists (select 1 from com_votes v where v.target_kind = '${k}' and v.target_id = x.id and v.user_id = any ${PERSONA(col)})`;
const REPORTE = (k: string, col: string) => `exists (select 1 from content_reports r where r.target_kind = '${k}' and r.target_id = x.id::text and r.reporter_user_id = any ${PERSONA(col)})`;
const OCULTO = (k: string, col: string) => `exists (select 1 from com_hidden_for h where h.target_kind = '${k}' and h.target_id = x.id and h.user_id = any ${PERSONA(col)})`;
const EQUIPO: Caso = { pasa: "lo hizo alguien del equipo de To'Latino o del negocio; no es de la persona" };
const SUYO: Caso = { pasa: "es de la misma persona (su pedido, su casa, su carro, su dirección): se mueve con ella" };
const NEGOCIO_PASA: Caso = { pasa: "la app deja hacerlo con su propio negocio (pedir, reservar, guardar, postularse, esperar un cupo)" };
const NADIE: Caso = { pasa: "no es de ninguna persona (catálogo, categoría, aseguradora, enlace del equipo, foto del negocio)" };
export const CON_LA_OTRA: Record<string, ConLaOtra> = {
  "follows.follower_user_id": { columnas: {
    target_id: { queda: `case when x.target_kind = 'user' then x.target_id = any ${PERSONA_TXT("follower_user_id")} or com_bloqueados($2::uuid, x.target_id::uuid) else false end`,
      regla: "«nadie se sigue a sí mismo» (ni a su otra cuenta: 0256) y «hay un bloqueo entre las dos personas», de cualquiera de las dos (follows_antes; bloquear quita los seguimientos). Seguir su propio negocio sí se puede" },
  } },
  "favorites.user_id": { columnas: { target_id: { pasa: "guardar su propio negocio, plato o evento se puede" } } },
  "appointment_alerts.user_id": { columnas: { business_id: NEGOCIO_PASA, member_id: NEGOCIO_PASA } },
  "fogon_avisame.user_id": { columnas: { business_id: NEGOCIO_PASA } },
  "medidas.user_id": { columnas: { business_id: NEGOCIO_PASA, pastel_id: NEGOCIO_PASA, operation_id: SUYO, cerrada_por: EQUIPO } },
  "semana_espera.user_id": { columnas: { plan_id: NEGOCIO_PASA } },
  "chef_semanas.user_id": { columnas: { business_id: NEGOCIO_PASA, origen_id: SUYO, propuesta_id: SUYO } },
  "mesa_personas.user_id": { columnas: { cuenta_id: NEGOCIO_PASA } },
  "mesa_rondas.user_id": { columnas: { cuenta_id: NEGOCIO_PASA, business_id: NEGOCIO_PASA } },
  "mesa_pagos.user_id": { columnas: { cuenta_id: NEGOCIO_PASA, business_id: NEGOCIO_PASA, operation_id: SUYO } },
  "semana_clientes.user_id": { columnas: { business_id: NEGOCIO_PASA, plan_id: NEGOCIO_PASA } },
  "job_saves.user_id": { columnas: { job_id: NEGOCIO_PASA } },
  "post_saves.user_id": { columnas: { post_id: NEGOCIO_PASA } },
  "item_saves.user_id": { columnas: { item_id: NEGOCIO_PASA } },
  "com_saves.user_id": { columnas: { post_id: { pasa: "guardar su propia publicación se puede" } } },
  "com_hidden_for.user_id": { columnas: {
    target_id: { queda: `case x.target_kind when 'post' then exists (select 1 from com_posts p where p.id = x.target_id and p.author_user_id = any ${PERSONA("user_id")}) else exists (select 1 from com_comments k where k.id = x.target_id and k.author_user_id = any ${PERSONA("user_id")}) end`,
      regla: "«Lo tuyo no se reporta» (moderacion.ts; reportar oculta lo reportado para quien reporta): la cuenta que queda dejaría de ver lo suyo" },
  } },
  "city_waitlist.user_id": { columnas: { notice_launch_id: NADIE } },
  "user_homes.user_id": { columnas: { address_id: SUYO } },
  "user_insurances.user_id": { columnas: { insurer: NADIE, state: NADIE } },
  // 21 dic (mandato D, 0503) · El millaje, «Lo hice yo» y los recordatorios del carro van con su vehículo y su cita (de la misma persona). La línea del
  // estimado que hizo nacer un recordatorio es del taller (el título va copiado): no relaciona a nadie con la cuenta que queda.
  "vehicle_odometer.user_id": { columnas: { vehicle_id: SUYO, operation_id: SUYO } },
  "vehicle_services.user_id": { columnas: { vehicle_id: SUYO } },
  "vehicle_reminders.user_id": { columnas: { vehicle_id: SUYO, operation_id: SUYO, source_line_id: NADIE } },
  // 23 dic (Hogar H-7, 0840) · Los equipos, los apuntes y los recordatorios van con su casa.
  "home_equipment.user_id": { columnas: { home_id: SUYO, kind: NADIE } },
  "home_services.user_id": { columnas: { home_id: SUYO, equipment_id: SUYO } },
  "home_reminders.user_id": { columnas: { home_id: SUYO, equipment_id: SUYO } },
  // D-4 (0508) · Los retiros que ya vio el vehículo van con su vehículo (la llave es vehículo y campaña: la fusión no repite el aviso, cambio 9).
  "vehicle_recall_seen.user_id": { columnas: { vehicle_id: SUYO } },
  "operations.user_id": { columnas: { business_id: NEGOCIO_PASA, member_id: NEGOCIO_PASA, driver_id: EQUIPO, coupon_post_id: NEGOCIO_PASA, margin_rule_id: NADIE,
    // 9al-5 · La regla y la licencia del alcohol son del catálogo y del negocio; la declaración de 21+ es de la misma persona (va con su pedido).
    alcohol_rule_id: NADIE, alcohol_license_id: NADIE, alcohol_attestation_id: SUYO,
    // 21 dic (mandato D, 0503) · El vehículo de la cita es de la misma persona: se mueven juntos (user_vehicles también es «mover»).
    vehicle_id: SUYO } },
  // C-6 (0855) · La petición de alergia es de su pedido, que también se mueve; la contestó alguien del negocio (o quien pidió, si aprobó un ajuste: su cuenta de entonces queda en el registro).
  "operation_allergies.user_id": { columnas: { operation_id: SUYO, answered_by: EQUIPO } },
  // C-7a (1502) · Quién recibe un pedido para otra persona va con su pedido.
  "operation_recibe.user_id": { columnas: { operation_id: SUYO, business_id: NEGOCIO_PASA } },
  // C-12 (1508) · La nota de un negocio sobre su cliente sigue a la persona; quien la escribió es del equipo.
  "cliente_notas.user_id": { columnas: { business_id: NEGOCIO_PASA, escrita_por: EQUIPO, dueno: EQUIPO } },
  "payments.user_id": { columnas: { operation_id: SUYO, business_id: NEGOCIO_PASA, renewed_from: SUYO } },
  "rentals.user_id": { columnas: { operation_id: SUYO, business_id: NEGOCIO_PASA, item_id: NEGOCIO_PASA, damage_photo: NADIE, said_photo: NADIE, license_checked_by: EQUIPO } },
  "plan_subscriptions.user_id": { columnas: { operation_id: SUYO, business_id: NEGOCIO_PASA, item_id: NEGOCIO_PASA, home_id: SUYO } },
  "service_requests.user_id": { columnas: { vehicle_id: SUYO, home_id: SUYO, accepted_business_id: NEGOCIO_PASA, operation_id: SUYO, category_id: NADIE, subcategory_id: NADIE } },
  "health_waits.user_id": { columnas: { business_id: NEGOCIO_PASA, item_id: NEGOCIO_PASA, member_id: NEGOCIO_PASA } },
  "wake_saves.user_id": { columnas: { notice_id: { pasa: "guardar un aviso de velorio de su propio negocio se puede" } } },
  "waitlist_entries.user_id": { columnas: { business_id: NEGOCIO_PASA, item_id: NEGOCIO_PASA, group_id: NEGOCIO_PASA, band_id: NEGOCIO_PASA, operation_id: SUYO, offered_by: EQUIPO } },
  "puesto_apartados.user_id": { columnas: { business_id: NEGOCIO_PASA, puesto_id: { pasa: "apartar no cobra nada: si el puesto lo lleva la cuenta que queda, ve lo apartado por los dos lados y lo cancela" } } },
  // 24 dic (0713) · Una persona puede llevar varios puestos, también en el mismo mercado: pasan todos, sin juntarlos.
  "mercado_puestos.vendedor_id": {
    columnas: { business_id: { pasa: "llevar un puesto en su propio mercado se puede (aceptar la invitación no mira de quién es); el puesto no da nada del panel" },
      pagina_id: { pasa: "la página se conserva solo si la cuenta que queda es dueña de ese negocio, activo; si no, la base la vacía al pasar el puesto (puestos_antes)" }, foto_media: NADIE, hidden_by: EQUIPO },
    encima: { puesto_apartados: { pasa: "lo que la cuenta que queda ya había apartado en ese puesto sigue: no cobra nada, y lo ve y lo cancela por los dos lados. Apartar de nuevo en él, no (puesto_propio)" } },
  },
  "help_requests.user_id": { columnas: { operation_id: SUYO, business_id: NEGOCIO_PASA, reply_by: EQUIPO, resolved_by: EQUIPO, replacement_op_id: SUYO, warranty_op_id: SUYO } },
  // 1513 · Los platos de una ayuda de Comida van con su solicitud y su pedido.
  "help_request_items.user_id": { columnas: { help_id: SUYO, line_id: SUYO, business_id: NEGOCIO_PASA, photo_id: SUYO } },
  // 1514 · La devolución al momento y el bloqueo siguen a la persona (su límite suma las dos cuentas); la huella de la tarjeta se queda.
  // 1517 · El pedido que pasó a recoger sigue a quien lo pidió.
  "pickup_switches.user_id": { columnas: { operation_id: SUYO, business_id: NEGOCIO_PASA } },
  // 1516 · Un reporte de salud sigue a quien lo mandó, con su pedido.
  "health_reports.user_id": { columnas: { operation_id: SUYO, business_id: NEGOCIO_PASA, photo_id: SUYO, answered_by: EQUIPO } },
  "instant_refunds.user_id": { columnas: { help_id: SUYO, operation_id: SUYO, payment_id: SUYO, refund_id: SUYO, business_id: NEGOCIO_PASA } },
  "job_applications.user_id": { columnas: { job_id: NEGOCIO_PASA, business_id: NEGOCIO_PASA } },
  "reviews.user_id": {
    columnas: {
      business_id: { queda: SU_NEGOCIO("business_id"), regla: "la reseña del dueño (o de su equipo) a su propio negocio: conflicto de interés (motivo «coi» de Reportar una reseña)" },
      operation_id: SUYO, reply_by: EQUIPO, hidden_by: EQUIPO,
    },
    encima: {
      review_helpful: { queda: `exists (select 1 from review_helpful u where u.review_id = x.id and u.user_id = any ${PERSONA("user_id")})`, regla: "«No puedes marcar tu propia reseña» (marcarUtil; la de tu otra cuenta tampoco: 0256)" },
      content_reports: { queda: REPORTE("review", "user_id"), regla: "«No puedes reportar tu propia reseña» (reportarResena)" },
    },
  },
  "post_comments.user_id": { columnas: { post_id: NEGOCIO_PASA, reply_by: EQUIPO }, encima: { post_comment_votes: { pasa: "dar «me gusta» a su propio comentario de una novedad se puede" } } },
  "com_posts.author_user_id": {
    columnas: {
      business_id: { queda: SU_NEGOCIO("business_id"), regla: "«No puedes recomendar tu propio negocio. Tu negocio publica en sus Novedades.» (regla «propio» de la Comunidad)" },
      best_comment_id: { queda: `exists (select 1 from com_comments k where k.id = x.best_comment_id and k.author_user_id = any ${PERSONA("author_user_id")})`, regla: "«la mejor respuesta es de otra persona» (com_posts_mejor, con toda la persona desde la 0256)" },
      staff_id: EQUIPO, hidden_staff_id: EQUIPO,
    },
    encima: {
      com_votes: { queda: VOTO("post", "author_user_id"), regla: "«lo propio no se vota» (com_votes_antes)" },
      content_reports: { queda: REPORTE("com_post", "author_user_id"), regla: "«Lo tuyo no se reporta» (moderacion.ts)" },
      com_hidden_for: { queda: OCULTO("post", "author_user_id"), regla: "la cuenta que queda la reportó y la tiene oculta para sí: dejaría de ver lo suyo («Lo tuyo no se reporta»)" },
      com_comments: { pasa: "comentar su propia publicación se puede" },
      com_saves: { pasa: "guardar su propia publicación se puede" },
      com_poll_votes: { pasa: "votar en su propia encuesta se puede" },
    },
  },
  "com_comments.author_user_id": {
    columnas: {
      post_id: { queda: `exists (select 1 from com_posts p where p.id = x.post_id and p.best_comment_id = x.id and p.author_user_id = any ${PERSONA("author_user_id")})`,
        regla: "«la mejor respuesta es de otra persona» (com_posts_mejor): es la mejor respuesta de una publicación de la cuenta que queda. Comentar en una publicación suya sí pasa" },
      parent_id: { pasa: "responderse a sí misma en un hilo se puede" }, reply_to_id: { pasa: "responderse a sí misma en un hilo se puede" },
      business_id: { queda: SU_NEGOCIO("business_id"), regla: "«No puedes recomendar tu propio negocio. Tu negocio publica en sus Novedades.» (regla «propio» de la Comunidad)" },
      hidden_staff_id: EQUIPO,
    },
    encima: {
      com_votes: { queda: VOTO("comment", "author_user_id"), regla: "«lo propio no se vota» (com_votes_antes)" },
      content_reports: { queda: REPORTE("com_comment", "author_user_id"), regla: "«Lo tuyo no se reporta» (moderacion.ts)" },
      com_hidden_for: { queda: OCULTO("comment", "author_user_id"), regla: "la cuenta que queda lo reportó y lo tiene oculto para sí: dejaría de ver lo suyo («Lo tuyo no se reporta»)" },
      com_mentions: { pasa: "una mención es un aviso que ya se mandó; no cuenta nada" },
    },
  },
  "recommendations.by_user_id": { columnas: {
    business_id: { queda: SU_NEGOCIO("business_id"), regla: "recomendar como de otra persona su propio negocio (se recomienda a sí mismo; la recomendación dice is_mine)" },
    category_id: NADIE, decided_by: EQUIPO, seed_id: NADIE,
  } },
  "sponsorship_waits.user_id": { columnas: { business_id: NEGOCIO_PASA, category_id: NADIE } },
  "early_access.user_id": { columnas: { source_code: NADIE } },
  "city_beta_invites.user_id": { columnas: { invited_by: EQUIPO, revoked_by: EQUIPO } },
};
/* Las condiciones «queda» de una fila del mapa (vacío si no tiene). */
export const condicionesQueda = (tabla: string, columna: string): string[] => {
  const k = CON_LA_OTRA[`${tabla}.${columna}`];
  return k ? [...Object.values(k.columnas), ...Object.values(k.encima ?? {})].flatMap((x) => ("queda" in x ? [`(${x.queda})`] : [])) : [];
};

/* Las columnas de cada índice único de la tabla que incluye la columna de la persona (para no chocar con lo que la otra cuenta ya tiene). */
async function unicos(c: PoolClient, tabla: string, col: string): Promise<string[][]> {
  const r = (await c.query<{ cols: string[] }>(
    `select array_agg(a.attname order by a.attnum)::text[] as cols from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
      where i.indrelid = $1::regclass and i.indisunique
      group by i.indexrelid`, [tabla])).rows;
  return r.map((x) => x.cols).filter((cols) => cols.includes(col)).map((cols) => cols.filter((x) => x !== col));
}

/* 23 dic (ADM-17, 1167) · Lo VIVO de la persona que el mapa dice «no» (fusion): el mapa mueve la tabla entera; de estas pasa solo la fila que todavía le sirve (el
   boleto que entra, el lugar guardado, el código sin usar) y lo ya usado, cancelado o devuelto se queda con su historia. Cada columna de una persona que el mapa no
   mueve está en UNA de las dos listas: LO_VIVO (pasa, y cuándo) o SE_QUEDA, en el guardián (no pasa, y por qué). El guardián fusionLlevaLoPagado falla si una tabla nueva no está en
   ninguna. La ficha de Cambios sensibles (resumenFusion) cuenta con estas MISMAS condiciones: lo que se aprueba es lo que se hace.
     vivo   la fila que pasa (alias x; $1 = la cuenta que se va).   choque   la que se queda porque la cuenta que queda ya tiene lo mismo ($2).
     sobra  qué estado toma la que choca, para no guardar dos lugares a la misma persona (rsvps_antes y las listas de espera dejan ese paso).
   El orden importa: el pase de Wallet antes que su boleto (pase_tocar anula el pase que no es de quien tiene el boleto) y el apartado de una oferta antes que su lugar
   en la lista. La base deja cambiar la persona de estas filas solo dentro de esta fusión y si no cambia nada más (1167). */
export type Bi = { es: string; en: string };
export type Vivo = { tabla: string; columna: string; vivo: string; choque?: string; sobra?: string; fn?: "cup_fusionar"; t: Bi };
const FECHA_VIVA = (a: string) => `exists (select 1 from event_dates d where d.id = ${a}.event_date_id and d.ends_at > now())`;
const BOLETO_VIVO = (a: string) => `${a}.status in ('valid', 'used') and ${FECHA_VIVA(a)}`;
const YA_ESPERA = (a: string) => `exists (select 1 from waitlist y where y.event_date_id = ${a}.event_date_id and y.user_id = $2::uuid and y.status in ('waiting', 'offered'))`;
const YA_ESPERA_MESA = (a: string) => `exists (select 1 from reservation_waitlist y where y.user_id = $2::uuid and y.business_id = ${a}.business_id and y.starts_at = ${a}.starts_at and y.party_size = ${a}.party_size and y.status in ('waiting', 'offered'))`;
export const LO_VIVO: readonly Vivo[] = [
  { tabla: "ticket_passes", columna: "issued_to", t: { es: "Pases de Wallet", en: "Wallet passes" },
    vivo: `x.voided_at is null and exists (select 1 from tickets t where t.id = x.ticket_id and t.holder_user_id = $1::uuid and ${BOLETO_VIVO("t")})` },
  { tabla: "ticket_transfers", columna: "from_user_id", t: { es: "Boletos enviados que nadie ha recibido", en: "Tickets sent and not yet received" }, vivo: `x.status = 'pending'` },
  { tabla: "ticket_holds", columna: "user_id", t: { es: "Compras de boletos a medias", en: "Ticket purchases in progress" }, vivo: `x.status = 'held'`,
    choque: `exists (select 1 from waitlist w where w.id = x.waitlist_id and w.user_id = $1::uuid and ${YA_ESPERA("w")})` },
  { tabla: "tickets", columna: "holder_user_id", t: { es: "Boletos de eventos que no han pasado", en: "Tickets for upcoming events" }, vivo: BOLETO_VIVO("x") },
  { tabla: "rsvps", columna: "user_id", t: { es: "Lugares apartados (RSVP)", en: "RSVPs" }, vivo: `x.status = 'going' and ${FECHA_VIVA("x")}`, sobra: "status = 'cancelled'",
    choque: `exists (select 1 from rsvps y where y.event_date_id = x.event_date_id and y.user_id = $2::uuid and y.status in ('going', 'attended'))` },
  { tabla: "waitlist", columna: "user_id", t: { es: "Listas de espera de eventos", en: "Event waitlists" }, vivo: `x.status in ('waiting', 'offered') and ${FECHA_VIVA("x")}`, choque: YA_ESPERA("x"), sobra: "status = 'left'" },
  { tabla: "fogon_espera", columna: "user_id", t: { es: "Listas de espera de ventas con fecha", en: "Dated sale waitlists" }, vivo: `x.status = 'waiting'`, sobra: "status = 'left'",
    choque: `exists (select 1 from fogon_espera y where y.producto_id = x.producto_id and y.user_id = $2::uuid and y.status in ('waiting', 'offered'))` },
  { tabla: "reservation_holds", columna: "user_id", t: { es: "Mesas ofrecidas", en: "Tables on offer" },
    vivo: `x.expires_at > now() and exists (select 1 from reservation_waitlist w where w.hold_id = x.id and w.user_id = $1::uuid and w.status = 'offered')`,
    choque: `exists (select 1 from reservation_waitlist w where w.hold_id = x.id and w.user_id = $1::uuid and ${YA_ESPERA_MESA("w")})` },
  { tabla: "reservation_waitlist", columna: "user_id", t: { es: "Listas de espera de una mesa", en: "Table waitlists" }, vivo: `x.status in ('waiting', 'offered') and x.starts_at > now()`,
    choque: YA_ESPERA_MESA("x"), sobra: "status = 'left', ended_at = now()" },
  { tabla: "coupon_redemptions", columna: "user_id", t: { es: "Cupones canjeados sin usar", en: "Redeemed coupons not used yet" }, vivo: `x.status = 'issued' and x.expires_at > now()`, fn: "cup_fusionar",
    choque: `(exists (select 1 from coupon_redemptions y where y.coupon_id = x.coupon_id and y.user_id = $2::uuid and y.status in ('issued', 'used')) or exists (select 1 from business_members m where m.business_id = x.business_id and m.user_id = $2::uuid and m.status = 'active'))` },
];
// Un Mandao que todavía va en camino o está programado: su cobro, sus tramos y su propina son de quien lo pidió; se espera a que termine (o se cancela).
const MANDAO_VIVO = `exists (select 1 from shipments s join operations o on o.id = s.operation_id where s.requested_by = $1::uuid and s.business_id is null and o.status in ('pending', 'change_proposed', 'confirmed'))`;

/* Los candados de lo vivo, ANTES que los de las cuentas: quien paga, manda, recibe o cancela un boleto bloquea primero su fila y después lee la cuenta (llave foránea);
   en el mismo orden no se traban, y lo que estaba a medias termina antes y se ve aquí. La fila de una fecha, con el candado de quien reparte lo liberado (lib/espera.ts). */
async function candadosDeLoVivo(c: PoolClient, desde: string): Promise<void> {
  await c.query(`select pg_advisory_xact_lock(hashtext('espera:' || f.id)) from (select distinct event_date_id::text as id from waitlist where user_id = $1::uuid and status in ('waiting', 'offered') order by 1) f`, [desde]);
  await c.query(`select id from tickets where holder_user_id = $1::uuid and status in ('valid', 'used') order by id for update`, [desde]);
  await c.query(`select id from ticket_transfers where from_user_id = $1::uuid and status = 'pending' order by id for update`, [desde]);
  await c.query(`select id from ticket_holds where user_id = $1::uuid and status = 'held' order by id for update`, [desde]);
  await c.query(`select id from rsvps where user_id = $1::uuid and status = 'going' order by id for update`, [desde]);
  await c.query(`select id from waitlist where user_id = $1::uuid and status in ('waiting', 'offered') order by id for update`, [desde]);
  await c.query(`select id from reservation_waitlist where user_id = $1::uuid and status in ('waiting', 'offered') order by id for update`, [desde]);
  await c.query(`select id from reservation_holds where user_id = $1::uuid and expires_at > now() order by id for update`, [desde]);
  await c.query(`select id from coupon_redemptions where user_id = $1::uuid and status = 'issued' order by id for update`, [desde]);
  await c.query(`select id from semana_clientes where user_id = $1::uuid and estado <> 'terminado' order by id for update`, [desde]); // C-10 · el que sigue vivo frena la fusión (DINERO.comida)
  await c.query(`select id from chef_semanas where user_id = $1::uuid and estado <> 'terminado' order by id for update`, [desde]); // C-8b · lo mismo (DINERO.evento)
  // 25 dic · Un plan o una renta que la persona está cambiando (reanudar, otra tarjeta): se espera y se mira como quedó.
  await c.query(`select id from plan_subscriptions where user_id = $1::uuid and status <> 'cancelled' order by id for update`, [desde]);
  await c.query(`select id from rentals where user_id = $1::uuid and status in ('held', 'out', 'back') order by id for update`, [desde]);
}

/* Pasa LO_VIVO, dentro de la fusión (con su marca puesta) y en su transacción. */
async function moverLoVivo(c: PoolClient, o: { desde: string; hacia: string; aprobo: string }, tablas: Record<string, number>, quedan: Record<string, number>): Promise<void> {
  // Un boleto que se mandó al teléfono de su otra cuenta: ya es de quien lo iba a recibir. Se deshace como «Deshacer» (vuelve con QR nuevo).
  const env = (await c.query<{ id: string; ph: string }>(`select id::text, to_phone_hash as ph from ticket_transfers where from_user_id = $1::uuid and status = 'pending' and kind = 'transfer'`, [o.desde])).rows;
  const tel = env.length ? (await c.query<{ phone: string | null }>(`select phone from users where id = $1::uuid`, [o.hacia])).rows[0]?.phone : null;
  if (tel) {
    const suyo = (await import("../cifrado")).huella(tel), ids = env.filter((x) => x.ph === suyo).map((x) => x.id);
    if (ids.length) {
      const T = (await c.query<{ id: string }>(`update ticket_transfers set status = 'cancelled', ended_at = now() where id = any ($1::bigint[]) and status = 'pending' returning ticket_id::text as id`, [ids])).rows.map((x) => x.id);
      await c.query(`update tickets set qr_ver = qr_ver + 1 where id = any ($1::bigint[]) and status = 'valid'`, [T]);
      await c.query(`insert into ticket_log (ticket_id, operation_id, city_id, kind, by_user, by_kind) select id, operation_id, city_id, 'transfer_cancelado', $2::uuid, 'staff' from tickets where id = any ($1::bigint[])`, [T, o.aprobo]);
    }
  }
  for (const v of LO_VIVO) {
    const T = ident(v.tabla), K = ident(v.columna), k = `${v.tabla}.${v.columna}`;
    if (v.fn) {
      const n = (await c.query<{ n: number }>(`select cup_fusionar($1::uuid, $2::uuid) as n`, [o.desde, o.hacia])).rows[0]?.n ?? 0;
      if (n) tablas[k] = n;
    } else {
      // nosemgrep: tolatino-sql-con-texto-interpolado — tabla y columna de LO_VIVO (constante de este archivo) pasan por ident(); las condiciones son constantes; los valores van como $1/$2
      const r = await c.query<{ id: string }>(`update ${T} x set ${K} = $2::uuid where x.${K} = $1::uuid and ${v.vivo}${v.choque ? ` and not ${v.choque}` : ""} returning x.id::text as id`, [o.desde, o.hacia]);
      if (r.rowCount) tablas[k] = r.rowCount;
      if (r.rowCount && v.tabla === "tickets") {
        // QR nuevo: el que mostraba la cuenta que se va deja de valer (como «Reemitir»: la lista de la puerta sin señal y el pase de Wallet llevan la versión). El enviado que
        // nadie ha recibido no entra por la puerta mientras espera (bol_vigente) y recibe el suyo al volver o al recibirse: no se toca.
        await c.query(`update tickets t set qr_ver = t.qr_ver + 1 where t.id = any ($1::bigint[]) and not exists (select 1 from ticket_transfers x where x.ticket_id = t.id and x.status = 'pending' and x.kind = 'transfer')`, [r.rows.map((x) => x.id)]);
        await c.query(`insert into ticket_log (ticket_id, operation_id, city_id, kind, by_user, by_kind) select id, operation_id, city_id, 'fusion', $2::uuid, 'staff' from tickets where id = any ($1::bigint[])`, [r.rows.map((x) => x.id), o.aprobo]);
      }
    }
    // Lo que la que queda ya tenía: se queda en la fusionada y, si guardaba un lugar, lo suelta (una persona, un lugar). Una oferta con su apartado vence sola; un RSVP que ya entró, no se toca.
    if (!v.choque) continue;
    // nosemgrep: tolatino-sql-con-texto-interpolado — tabla y columna de LO_VIVO (constante de este archivo) pasan por ident(); las condiciones son constantes; los valores van como $1/$2
    const q = (await c.query<{ n: number }>(`select count(*)::int as n from ${T} x where x.${K} = $1::uuid and ${v.vivo} and ${v.choque}`, [o.desde, o.hacia])).rows[0]?.n ?? 0;
    if (q) quedan[k] = q;
    // nosemgrep: tolatino-sql-con-texto-interpolado — «sobra» es una constante de LO_VIVO; tabla y columna de LO_VIVO (constante de este archivo) pasan por ident(); las condiciones son constantes; los valores van como $1/$2
    if (q && v.sobra) await c.query(`update ${T} x set ${v.sobra} where x.${K} = $1::uuid and ${v.vivo} and ${v.choque} and x.${v.tabla === "rsvps" ? "arrived_n = 0" : "status = 'waiting'"}`, [o.desde, o.hacia]);
  }
}

/* Para la mirada de al-unir.ts: el mismo Mandao vivo que frena abajo. */
// nosemgrep: tolatino-sql-con-texto-interpolado — MANDAO_VIVO es una constante de este archivo; el valor va como $1
export const mandaoVivo = async (c: PoolClient, desde: string): Promise<boolean> => !!(await c.query<{ si: boolean }>(`select ${MANDAO_VIVO} as si`, [desde])).rows[0]?.si;

/* ADM-18 · Lo que verá quien aprueba: qué se mueve y qué se queda, contado AHORA con las mismas listas que usa fusionar (el mapa, CON_LA_OTRA y LO_VIVO). Solo
   lee; la llama la ficha del cambio (lib/admin-colas.ts) en una transacción que declara a la persona del equipo. */
const MUEVE_L: Record<string, Bi> = {
  "operations.user_id": { es: "Pedidos, citas, reservas y órdenes", en: "Orders, bookings, reservations and purchases" }, "payments.user_id": { es: "Cobros", en: "Charges" }, "rentals.user_id": { es: "Rentas", en: "Rentals" },
  "plan_subscriptions.user_id": { es: "Planes", en: "Plans" }, "service_requests.user_id": { es: "Solicitudes de servicio", en: "Service requests" }, "help_requests.user_id": { es: "Pedidos de ayuda", en: "Help requests" },
  "user_addresses.user_id": { es: "Direcciones", en: "Addresses" }, "favorites.user_id": { es: "Guardados", en: "Saved items" }, "reviews.user_id": { es: "Reseñas", en: "Reviews" },
  "com_posts.author_user_id": { es: "Publicaciones", en: "Posts" }, "com_comments.author_user_id": { es: "Comentarios", en: "Comments" },
};
export type ResumenFusion = { mueve: { t: Bi; n: number }[]; queda: { t: Bi; n: number }[] };
export async function resumenFusion(c: PoolClient, desde: string, hacia: string): Promise<ResumenFusion> {
  const M = (await mapa(c)).filter((x) => x.fusion === "mover" && x.rol === "persona");
  const partes: string[] = [];
  for (const f of M) {
    const T = ident(f.tabla), K = ident(f.columna), queda = condicionesQueda(f.tabla, f.columna);
    const choque = (await unicos(c, f.tabla, f.columna)).map((resto) => `exists (select 1 from ${T} y where y.${K} = $2::uuid${resto.map((x) => ` and y.${ident(x)} is not distinct from x.${ident(x)}`).join("")})`);
    const fuera = [...queda, ...choque].map((q) => `coalesce((${q}), false)`).join(" or ") || "false";
    partes.push(`select '${f.tabla}.${f.columna}' as k, count(*) filter (where not (${fuera}))::int as si, count(*) filter (where ${fuera})::int as no from ${T} x where x.${K} = $1::uuid`);
  }
  for (const v of LO_VIVO) partes.push(`select '${v.tabla}.${v.columna}' as k, count(*) filter (where not (${v.choque ?? "false"}))::int as si, count(*) filter (where ${v.choque ?? "false"})::int as no from ${ident(v.tabla)} x where x.${ident(v.columna)} = $1::uuid and ${v.vivo}`);
  // Lo que se queda y conviene saber antes de aprobar.
  partes.push(`select 'tarjetas' as k, 0 as si, count(*)::int as no from payment_methods x where x.user_id = $1::uuid and x.status = 'active'`,
    `select 'monedas' as k, 0 as si, coalesce((select p.coins from community_profiles p where p.user_id = $1::uuid), 0)::int as no`,
    `select 'pasados' as k, 0 as si, count(*)::int as no from tickets x where x.holder_user_id = $1::uuid and not (${BOLETO_VIVO("x")})`,
    `select 'mensajes' as k, 0 as si, count(*)::int as no from chat_threads x where x.user_id = $1::uuid`);
  // nosemgrep: tolatino-sql-con-texto-interpolado — nombres de data_map y de LO_VIVO por ident(); las condiciones son constantes de este archivo; los valores van como $1/$2
  const R = new Map((await c.query<{ k: string; si: number; no: number }>(partes.join("\nunion all\n"), [desde, hacia])).rows.map((x) => [x.k, x]));
  const si = (k: string) => R.get(k)?.si ?? 0, no = (k: string) => R.get(k)?.no ?? 0;
  const otras = M.map((f) => `${f.tabla}.${f.columna}`).filter((k) => !MUEVE_L[k]);
  const repetido = [...M, ...LO_VIVO].reduce((a, f) => a + no(`${f.tabla}.${f.columna}`), 0);
  return {
    mueve: [...LO_VIVO.map((v) => ({ t: v.t, n: si(`${v.tabla}.${v.columna}`) })), ...Object.entries(MUEVE_L).map(([k, t]) => ({ t, n: si(k) })),
      { t: { es: "Lo demás suyo: su casa, sus carros, a quién sigue, sus alertas", en: "The rest of theirs: home, vehicles, who they follow, alerts" }, n: otras.reduce((a, k) => a + si(k), 0) }].filter((x) => x.n > 0),
    queda: [{ t: { es: "Tarjetas guardadas: las vuelve a guardar", en: "Saved cards: they save them again" }, n: no("tarjetas") }, { t: { es: "Monedas", en: "Coins" }, n: no("monedas") },
      { t: { es: "Boletos usados, devueltos o de eventos que ya pasaron", en: "Tickets used, refunded or for past events" }, n: no("pasados") }, { t: { es: "Conversaciones con negocios", en: "Conversations with businesses" }, n: no("mensajes") },
      { t: { es: "Repetido o de las dos cuentas entre sí: la que queda ya lo tiene", en: "Duplicates or between the two accounts: the one that stays already has it" }, n: repetido }].filter((x) => x.n > 0),
  };
}

export async function fusionar(c: PoolClient, o: { desde: string; hacia: string; pidio: string; aprobo: string; motivo: string; cambio: string | null }): Promise<ResFusion> {
  // 29 nov · Solo dentro de una transacción (la de quien llama: decidirCambio abre tx()). Fuera de una, cada sentencia se confirma sola: lo movido
  // quedaría aunque algo falle después (la cuenta sin cerrar, sin su anotación) y tl.fusion, local, se perdería entre sentencias. Se mira ANTES de
  // nada: la misma transacción en dos sentencias seguidas (fuera de una, cada sentencia es su propia transacción).
  const xa = (await c.query<{ x: string }>(`select pg_current_xact_id()::text as x`)).rows[0]?.x, xb = (await c.query<{ x: string }>(`select pg_current_xact_id()::text as x`)).rows[0]?.x;
  if (!xa || xa !== xb) throw new Error("fusionar: va dentro de una transacción (tx); fuera de una, cada paso se confirmaría solo y la fusión podría quedar a medias. No se movió nada.");
  // E5 · La fusión mueve también lo de las tablas con RLS (papeles y antecedentes del repartidor): declara al sistema en ESTA transacción.
  await ponerAcceso(c, { sistema: "fusion" });
  if (o.pidio === o.aprobo) return { ok: false, msg: "Lo pidió esa misma persona: lo aprueba otra persona del equipo.", en: "That same person requested it: another team member approves it." };
  if (o.desde === o.hacia) return { ok: false, msg: "Es la misma cuenta.", en: "It is the same account." };
  // 23 dic (plan cta2) · Los traspasos vivos de un negocio en los que está cualquiera de las dos (quien lo da, quien lo aceptó, o el teléfono de la que se va, que ya no podrá
  // aceptarlo): sus candados, antes que los de las cuentas. Se cierran abajo, cuando ya se sabe que la fusión sigue.
  const { cerrarTraspaso, tomarTraspasos } = await import("../negocio-cambios");
  const telD = (await c.query<{ t: string | null }>(`select phone as t from users where id = $1::uuid`, [o.desde])).rows[0]?.t ?? null;
  const TV = (await c.query<{ id: string; negocio: string; suyo: boolean }>(
    `select t.id::text, t.business_id as negocio, (t.from_user = any($1::uuid[]) or t.to_user = any($1::uuid[])) as suyo from negocio_traspasos t
      where t.status in ('offered', 'accepted') and (t.from_user = any($1::uuid[]) or t.to_user = any($1::uuid[]) or (t.status = 'offered' and t.to_phone_hash = $2)) order by t.id`,
    [[o.desde, o.hacia], telD ? (await import("../cifrado")).huella(telD) : null])).rows;
  if (TV.length) await tomarTraspasos(c, TV.map((x) => x.negocio));
  // 24 dic (S-113) · Después del negocio, las dos personas, bloqueadas en un orden fijo: primero el candado con el que cada motor crea algo para una persona, después su fila. Lo que nazca
  // a la vez para una de las dos (una sanción, una invitación aceptada) o ya se ve aquí o espera y encuentra la cuenta cerrada (cuenta_unida_no_recibe, 0714).
  for (const u of [o.desde, o.hacia].sort()) await c.query(`select pg_advisory_xact_lock(hashtext('persona:' || $1))`, [u]);
  await candadosDeLoVivo(c, o.desde);
  // 29 nov · «sancion»: una sanción activa, con el criterio que ya usa la app: el estado de la cuenta (cuenta_estado, como Usuarios 360° y
  // efectoSancion de la Comunidad: silenciada, suspendida o baneada y sin vencer) o una sanción viva de la Comunidad que quita algo (sanctions sin
  // levantar ni vencer, como apelaciones.ts: mute7, nopub, susp14, ban; la advertencia no quita nada).
  // 24 dic · El mismo orden de candados que decidirReincide (el caso y después la cuenta): decidir su reincidencia a la vez que se juntan no se traba.
  await c.query(`select id from queue_items where queue = 'dmca' and subject_kind = 'user' and subject_id = any ($1::text[]) and status = 'open' order by id for update`, [[o.desde, o.hacia]]);
  const U = (await c.query<{ id: string; status: string; borrar: boolean; staff: boolean; sancion: boolean }>(
    `select u.id::text, u.status, u.delete_at is not null as borrar, exists (select 1 from staff_members s where s.user_id = u.id and s.status in ('active', 'paused')) as staff,
            (cuenta_estado(u.status, u.status_until) in ('muted', 'suspended', 'banned')
              or exists (select 1 from sanctions x where x.target_kind = 'user' and x.target_id = u.id::text and x.lifted_at is null and (x.ends_at is null or x.ends_at > now())
                           and x.kind in ('mute7', 'nopub', 'susp14', 'ban'))) as sancion
       from users u where u.id = any ($1::uuid[]) order by u.id for update of u`,
    [[o.desde, o.hacia]])).rows;
  const d = U.find((x) => x.id === o.desde), h = U.find((x) => x.id === o.hacia);
  if (!d || !h) return { ok: false, msg: "Una de las dos cuentas no existe.", en: "One of the two accounts does not exist." };
  if (["deleted", "merged"].includes(d.status) || ["deleted", "merged"].includes(h.status)) return { ok: false, msg: "Una de las dos cuentas ya está borrada o fusionada.", en: "One of the two accounts is already deleted or merged." };
  // 29 nov · Una cuenta en sus 30 días antes de borrarse: si es la que queda, lo fusionado se purgaría con ella (la purga recorre sus fusionadas); si
  // es la que se va, su contenido escaparía del borrado que se pidió. Primero se restaura (Usuarios 360°, el borrado del equipo) o la persona cancela
  // el suyo entrando con esa cuenta (el borrado que pidió ella); o se deja que se borre.
  for (const [x, cual] of [[d, "se va"], [h, "queda"]] as const) {
    if (x.status === "deleted_pending") return { ok: false, msg: `La cuenta que ${cual} se está borrando (30 días de gracia, por el equipo): restáurala en Usuarios 360° antes de fusionar, o deja que se borre.` };
    if (x.borrar) return { ok: false, msg: `La cuenta que ${cual} tiene pedido su borrado (sus 30 días): la persona lo cancela entrando con esa cuenta antes de fusionar, o deja que se borre.` };
  }
  if (d.staff || h.staff) return { ok: false, msg: "Una de las dos es del equipo de To’Latino: se revisa desde Sistema › Equipo." };
  // 29 nov · Seguridad: fusionar una cuenta sancionada en una limpia dejaría su contenido publicado desde una cuenta sin la sanción (y al revés, la
  // sanción de la que queda alcanzaría lo que pasa). Primero se levanta (Usuarios 360°, «Levantar») o se espera a que venza.
  if (d.sancion) return { ok: false, msg: "La cuenta que se va tiene una sanción activa: resuélvela (o espera a que venza) antes de fusionar." };
  if (h.sancion) return { ok: false, msg: "La cuenta que queda tiene una sanción activa: resuélvela (o espera a que venza) antes de fusionar." };
  // 29 nov · Un negocio de la cuenta que se va (dueña, o en su equipo activo) quedaría en manos de una cuenta que ya no entra: primero se transfiere
  // (Negocios 360° › Transferir dueño) o se le quita el acceso en Equipo. businesses.owner_user_id y business_members no se mueven (mapa: «no»).
  const neg = (await c.query<{ n: string | null }>(
    `select coalesce((select b.name from businesses b where b.owner_user_id = $1::uuid and b.status <> 'merged' order by b.id limit 1),
                     (select b.name from business_members m join businesses b on b.id = m.business_id where m.user_id = $1::uuid and m.status = 'active' and b.status <> 'merged' order by b.id limit 1)) as n`,
    [o.desde])).rows[0]?.n;
  if (neg) return { ok: false, msg: `La cuenta que se va es dueña o del equipo de «${neg}»: transfiere el negocio (o quítale el acceso en Equipo) antes de fusionar.` };
  // 23 dic (ADM-17) · Un Mandao vivo es de quien lo pidió hasta que termina: su cobro y su propina se cierran con esa cuenta. Se espera, no se deja atrás.
  // nosemgrep: tolatino-sql-con-texto-interpolado — MANDAO_VIVO es una constante de este archivo; el valor va como $1
  if ((await c.query<{ si: boolean }>(`select ${MANDAO_VIVO} as si`, [o.desde])).rows[0]?.si) return { ok: false, msg: "La cuenta que se va tiene un Mandao en camino o programado: espera a que termine, o que la persona lo cancele, antes de fusionar." };
  // 24 dic · El dinero no se queda atrás: con saldo, retención, devolución o reclamo sin resolver, no sigue. Con las cuentas ya bloqueadas (for update): lo que se escribe a su nombre
  // espera por la llave foránea y no se cuela entre mirar y fusionar. Lo que nazca DESPUÉS (una propina, algo que cuelga de un cobro viejo) sale en la lista de Colas.
  const falta = await dineroAtras(c, o.desde);
  if (falta.length) return { ok: false, msg: `Antes de fusionar falta resolver esto en la cuenta que se va: ${falta.map((x) => x.t.es).join(" ")}` };
  // Los textos de aquí son los de quien aplica sin pantalla; lo que lee el equipo, con todo a la vez y según su rol, sale de porQueNo (al-unir.ts).
  // 24 dic (S-113) · Lo demás que impide unirlas, en las dos cuentas y ya bloqueadas (también se miró al pedirlo y al abrir el caso).
  const U2 = await import("./al-unir"), motivos = await U2.motivosParaNoUnir(c, o.desde, o.hacia);
  if (motivos.length) return { ok: false, msg: U2.enUnaLinea(U2.decirMotivos(motivos, () => true)).es, motivos };
  const avisos: Array<import("../negocio-cambios").Aviso> = [];
  for (const t of TV) {
    const x = await cerrarTraspaso(c, { id: t.id, estado: t.suyo ? "canceled" : "expired", actor: { kind: "staff", id: o.aprobo }, razon: t.suyo ? "cuenta_fusionada" : "vencio" });
    if (x && t.suyo) for (const u of [x.de, x.a]) if (u) avisos.push({ uid: u === o.desde ? o.hacia : u, tpl: "traspaso_cerrado", vars: { negocio: x.nombre }, href: "/soporte", ref: ["business", x.negocio] });
  }
  const tablas: Record<string, number> = {}, quedan: Record<string, number> = {};
  // 29 nov · Seguridad: los bloqueos y silencios vivos de la cuenta que se va —los que hizo y los que otras personas le hicieron— pasan también a la que
  // queda (es la misma persona), salvo el que haya entre las dos. Antes de mover: el disparador del bloqueo (user_blocks_despues, 0099) quita los
  // seguimientos entre la que queda y esa persona y cierra su conversación, como al bloquear; y la condición «queda» de follows (com_bloqueados) ve
  // el bloqueo nuevo, así que un seguimiento de la que se va hacia esa persona se queda en la fusionada. Lo de la que se va no se toca.
  // 29 nov (0256, revisión) · Ni el que haya con el resto de la persona, en cadena: la otra punta que termina en la que se va o en la que queda
  // (cuenta_que_queda: E fusionada en D, G fusionada en H) es la misma persona. Si no, D que bloqueó o silenció a G cuando parecían dos personas dejaba a
  // H bloqueando a su propia fusionada (com_bloqueados(H, G) verdadero), sin pasar por suOtraCuenta. Una lectura de cuenta_que_queda por bloqueo de la que se va.
  const bloqueos = (await c.query(
    `insert into user_blocks (user_id, target_user_id, kind)
       select $2::uuid, b.target_user_id, b.kind from user_blocks b where b.user_id = $1::uuid and b.removed_at is null and b.target_user_id <> $2::uuid
         and cuenta_que_queda(b.target_user_id) not in ($1::uuid, $2::uuid)
       union
       select b.user_id, $2::uuid, b.kind from user_blocks b where b.target_user_id = $1::uuid and b.removed_at is null and b.user_id <> $2::uuid
         and cuenta_que_queda(b.user_id) not in ($1::uuid, $2::uuid)
     on conflict do nothing`, [o.desde, o.hacia])).rowCount ?? 0;
  // 28 nov (0237) · Los comentarios de la Comunidad y la lista de acceso anticipado se mueven (el mapa lo dice), pero sus disparadores no dejan cambiar
  // a la persona de la fila (com_comments_forma, early_access_reglas) salvo dentro de ESTA transacción y de ESTA cuenta a ESA otra (fusion_en_curso:
  // tl.fusion = '<de>><a>', local con set_config(…, true)); se apaga al terminar de mover. Solo este archivo la enciende (guardián fusionMueveLoQueDice).
  await c.query(`select set_config('tl.fusion', $1::text, true)`, [`${o.desde}>${o.hacia}`]);
  // Iglesias, Ig-6 · Los turnos de una ayuda: con dos vivos queda el más próximo y el otro se cancela. No se anotan en account_merges (diría que la persona pidió ayuda).
  await c.query(`select aid_turnos_fusionar($1, $2)`, [o.desde, o.hacia]);
  for (const f of (await mapa(c)).filter((x) => x.fusion === "mover" && x.rol === "persona")) {
    const T = ident(f.tabla), K = ident(f.columna);
    const choque = (await unicos(c, f.tabla, f.columna)).map((resto) =>
      `not exists (select 1 from ${T} y where y.${K} = $2::uuid${resto.map((x) => ` and y.${ident(x)} is not distinct from x.${ident(x)}`).join("")})`);
    // 29 nov · Lo que apunta a la cuenta que queda de una forma que la app no permite se queda en la fusionada (CON_LA_OTRA).
    const queda = condicionesQueda(f.tabla, f.columna);
    const fuera = queda.length ? ` and not (${queda.join(" or ")})` : "";
    // nosemgrep: tolatino-sql-con-texto-interpolado — tabla y columnas de data_map (solo la semilla) pasan por ident(); las condiciones son constantes de CON_LA_OTRA; los valores van como $1/$2
    const r = await c.query(`update ${T} x set ${K} = $2::uuid where x.${K} = $1::uuid${choque.length ? ` and ${choque.join(" and ")}` : ""}${fuera}`, [o.desde, o.hacia]);
    if (r.rowCount) tablas[`${f.tabla}.${f.columna}`] = r.rowCount;
    // Lo que se quedó en la fusionada: por apuntar a la cuenta que queda (CON_LA_OTRA) o porque la otra ya lo tenía (el choque del índice único).
    // nosemgrep: tolatino-sql-con-texto-interpolado — tabla y columna de data_map pasan por ident(); el valor va como $1
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from ${T} x where x.${K} = $1::uuid`, [o.desde])).rows[0]?.n ?? 0;
    if (n) quedan[`${f.tabla}.${f.columna}`] = n;
  }
  // 23 dic (ADM-17) · Lo vivo que el mapa no mueve: sus boletos, su RSVP, sus listas de espera, sus cupones sin usar.
  await moverLoVivo(c, o, tablas, quedan);
  // 29 nov (0244) · Quienes seguían a la cuenta que se va pasan a seguir a la que queda (es la misma persona): la fila cambia a quién sigue, salvo la
  // que queda misma (nadie se sigue a sí mismo), quien ya sigue a la que queda (sería el mismo seguimiento dos veces) y quien tiene un bloqueo con
  // ella (follows_antes lo rechaza; los bloqueos de la que se va ya se copiaron arriba) y una cuenta fusionada (ya no entra: una fusionada en la que
  // se va que la seguía es la misma persona; lo suyo queda como estaba). Esas se quedan siguiendo a la fusionada, tal cual. Por follows_target_idx.
  // Dentro de la fusión follows_comunidad no suma por fila (0244): las cifras de las dos se recalculan abajo; quien sigue sigue a una cuenta (su
  // following_n no cambia).
  const seg = (await c.query(
    `update follows x set target_id = $2::text
      where x.target_kind = 'user' and x.target_id = $1::text and x.follower_user_id <> $2::uuid
        and not exists (select 1 from follows y where y.follower_user_id = x.follower_user_id and y.target_kind = 'user' and y.target_id = $2::text)
        and not com_bloqueados(x.follower_user_id, $2::uuid)
        and not exists (select 1 from users m where m.id = x.follower_user_id and m.status = 'merged')`, [o.desde, o.hacia])).rowCount ?? 0;
  if (seg) tablas["follows.target_id"] = seg;
  const segQ = (await c.query<{ n: number }>(`select count(*)::int as n from follows x where x.target_kind = 'user' and x.target_id = $1::text`, [o.desde])).rows[0]?.n ?? 0;
  if (segQ) quedan["follows.target_id"] = segQ;
  // 29 nov (0244) · Los votos de la que se va a publicaciones y comentarios de la que queda dejan de contar (es la misma persona: «lo propio no se
  // vota»): counted = false, un estado (el voto queda; com_votes_despues resta su cifra; com_votes_antes solo lo deja dentro de esta fusión), y los
  // puntos que dieron a la que queda se revierten (pts_revertir: asiento inverso; el rango se recalcula después de guardar). Lo hace la base
  // (com_votos_fusion, 0244; la app no escribe com_votes: guardián votoUnico), por com_votes_persona_idx.
  // 29 nov (0254) · En cadena: los de CUALQUIER cuenta de las dos personas (la que se va y sus fusionadas, la que queda y las suyas) a lo de la que
  // queda y sus fusionadas (lo que acaba de pasar a ella incluido), con los puntos revertidos una vez en la cuenta que los recibió.
  const vt = (await c.query<{ n: number; p: number }>(`select n, p from com_votos_fusion($1::uuid, $2::uuid)`, [o.desde, o.hacia])).rows[0] ?? { n: 0, p: 0 };
  // 29 nov (0246) · Y al revés: los votos de la que queda a publicaciones y comentarios de la que se va que se quedaron en la fusionada (por ese mismo
  // voto no se movieron: «lo propio no se vota») dejan de contar, y los puntos que le dieron a la que se va se revierten. Solo dentro de esta fusión
  // (com_votes_antes lo deja con fusion_en_curso(autora, quien votó)); pts_revertir solo revierte el último asiento positivo: no resta dos veces.
  // 29 nov (0254) · En cadena: los de cualquier cuenta de las dos personas a lo de la que se va y sus fusionadas (lo que H le dio a lo de E incluido).
  const vv = (await c.query<{ n: number; p: number }>(`select n, p from com_votos_fusion_vuelta($1::uuid, $2::uuid)`, [o.desde, o.hacia])).rows[0] ?? { n: 0, p: 0 };
  await c.query(`select set_config('tl.fusion', '', true)`);
  // 29 nov · La reseña de la que se va a un negocio de la que queda (conflicto de interés) se quedó en la fusionada (CON_LA_OTRA) y sigue publicada:
  // abre sola un reporte «coi» (el motivo de Reportar una reseña) en la cola de siempre, Reportes de contenido (rep), para que una persona decida si se
  // oculta. Uno por reseña (on conflict) y un caso abierto por reseña (como abrirCaso de lib/resenas.ts). 29 nov (0246) · Es de To'Latino (by_system):
  // reporter_user_id es quien aplica la fusión (no puede quedar vacía y deja rastro), pero no cuenta en su cupo del día, no sale en su archivo y la
  // cola dice «To'Latino (automático)».
  // 29 nov (0254) · A nombre de la cuenta fusionada (la autora de la reseña), no de quien aplica la fusión: el reporte ocupaba su lugar en
  // content_reports_uno_idx (una vez por reseña y persona) y esa persona veía la reseña como «reportada» sin poder reportarla aparte. La fusionada ya no
  // entra: nadie necesita su lugar. Quién aplicó la fusión queda en account_merges (approved_by). La app anterior lo abre a nombre de quien la aplica.
  // nosemgrep: tolatino-sql-con-texto-interpolado — SU_NEGOCIO es una constante de este archivo con la columna fija; los valores van como $1/$2
  const coi = (await c.query<{ id: string; negocio: string; ciudad: string }>(
    `insert into content_reports (target_kind, target_id, business_id, city_id, reporter_user_id, reason, note, by_system)
       select 'review', x.id::text, x.business_id, x.city_id, $1::uuid, 'coi', 'Fusión de cuentas: reseña de la cuenta fusionada a un negocio de la cuenta que quedó (la misma persona).', true
         from reviews x where x.user_id = $1::uuid and x.status = 'visible' and ${SU_NEGOCIO("business_id")}
     on conflict (target_kind, target_id, reporter_user_id) do nothing
     returning target_id as id, business_id as negocio, city_id as ciudad`, [o.desde, o.hacia])).rows;
  for (const r of coi)
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('rep', 'review', $1, $2, $3) on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing`, [r.id, r.negocio, r.ciudad]);
  // 29 nov · user_stats_cache (pedidos, citas y reportes de lo suyo) de las dos, recalculado una vez después de mover. 30 nov (0264) · Las cifras de la
  // Comunidad (following_n, followers_n, posts_n, answers_best_n: dentro de la fusión sus disparadores no suman por fila, 0240) las recalcula la base al
  // cerrar la cuenta, abajo (users_fusionada_una_vez → persona_una_vez), para cada cuenta de la persona y con lo que deja de contar por ser de la misma
  // persona; antes se recalculaban aquí, solo las dos y antes de eso.
  await c.query(`select user_stats_refresh($1::uuid), user_stats_refresh($2::uuid)`, [o.desde, o.hacia]);
  await c.query(`update sessions set signed_out_at = coalesce(signed_out_at, now()), salio_solo = false where user_id = $1::uuid and (signed_out_at is null or salio_solo)`, [o.desde]);
  // 30 nov (0264) · Este update cierra la cuenta y, en la misma sentencia, la base deja de contar lo que contaría a la persona dos veces (users_fusionada_una_vez
  // → persona_una_vez, con toda la persona en cadena): el seguimiento entre sus cuentas, el de un tercero a dos cuentas suyas y el de dos cuentas suyas a lo
  // mismo (follows.ended_at, un estado), el voto doble a lo de un tercero (cuenta el de la que queda; los puntos del otro se devuelven), el «útil» doble, y la
  // primera recomendación que abrió un voto de la persona; y recalcula las cifras de la Comunidad de cada cuenta de la persona.
  // 24 dic (Doctores · DO-3) · Si una de las dos ocultaba lo de Doctores, la que queda también: sus citas llegan con ella.
  await c.query(`update users set health_hidden = true where id = $2::uuid and not health_hidden and exists (select 1 from users x where x.id = $1::uuid and x.health_hidden)`, [o.desde, o.hacia]);
  await c.query(`update users set status = 'merged', merged_into = $2::uuid, phone = null, status_reason = 'Fusionada con otra cuenta' where id = $1::uuid`, [o.desde, o.hacia]);
  await (await import("../derechos")).alFusionarCuentas(c, o.desde, o.hacia); // 24 dic · su caso por avisos de derechos de autor pasa a la que queda
  // 29 nov (0244) · Ya fusionada: el «útil» de la que se va a reseñas de la que queda deja de contar (reviews_utiles no cuenta las marcas de las
  // fusionadas en la autora, igual que marcarUtil). 29 nov (0246) · Y al revés: el «útil» de la que queda a reseñas de la que se va que se quedaron en la
  // fusionada (por esa marca no se movieron: «No puedes marcar tu propia reseña») deja de contar: reviews_utiles no cuenta las marcas de la cuenta en que
  // terminó la autora ni de sus fusionadas.
  // 29 nov (0254) · De toda la persona, en cadena (antes solo las marcas entre la que se va y la que queda: lo de E a una reseña de H, o de H a una de E,
  // seguía contando hasta que alguien volviera a marcar). Ya cerrada la cuenta, sus_cuentas(la que queda) es la persona entera; sus_cuentas(la que se
  // va), su lado. Se recalculan las reseñas de cada lado que alguien de la persona marcó: «utiles», las de la que queda y sus fusionadas de antes (lo que
  // pasó a ella en esta fusión incluido); «utilesVuelta», las de la que se va y sus fusionadas (se quedaron en ellas). Por reviews_usuario_idx
  // (user_id = any) y la llave de review_helpful (review_id, user_id = any): cuentas de una persona, no la tabla.
  const P = (await c.query<{ va: string[]; todo: string[] }>(`select sus_cuentas($1::uuid) as va, sus_cuentas($2::uuid) as todo`, [o.desde, o.hacia])).rows[0]!;
  const ladoQueda = P.todo.filter((x) => !P.va.includes(x));
  const UTIL = `update reviews r set helpful_count = reviews_utiles(r.id)
      where r.user_id = any ($2::uuid[]) and exists (select 1 from review_helpful h where h.review_id = r.id and h.user_id = any ($1::uuid[])) and r.helpful_count <> reviews_utiles(r.id)`;
  const utiles = (await c.query(UTIL, [P.todo, ladoQueda])).rowCount ?? 0;
  const utilesVuelta = (await c.query(UTIL, [P.todo, P.va])).rowCount ?? 0;
  await c.query(`insert into account_merges (from_user_id, to_user_id, requested_by, approved_by, change_id, reason, tables, stayed) values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::text, $6::text, $7::jsonb, $8::jsonb)`,
    [o.desde, o.hacia, o.pidio, o.aprobo, o.cambio, o.motivo.slice(0, 500), JSON.stringify(tablas), JSON.stringify(quedan)]);
  return { ok: true, avisos, tablas, quedan, bloqueos, votos: vt.n, puntos: vt.p, utiles, coi: coi.length, votosVuelta: vv.n, puntosVuelta: vv.p, utilesVuelta };
}
