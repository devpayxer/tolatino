// 23 dic (ADM-17 y ADM-18) · Guardián fusionLlevaLoPagado: al fusionar dos cuentas, lo pagado y lo vivo de la persona pasa con ella, y quien aprueba ve lo mismo que se hace.
//   (1) cada columna de una persona (o su teléfono) que el mapa de datos no mueve está en UNA de las dos listas: LO_VIVO de fusionar.ts (pasa) o SE_QUEDA, aquí abajo (con su porqué ES/EN);
//       una tabla nueva sin clasificar no sube;  (2) boletos, transferencias, pases, apartados, RSVP, listas de espera y cupones están en LO_VIVO, el pase antes que su boleto;
//   (3) fusionar pone los candados antes de leer las cuentas y mueve lo vivo con tl.fusion encendida;  (4) en la base, los disparadores dejan cambiar la persona solo dentro de
//       esa fusión y sin cambiar nada más de la fila;
//   (6) CLASES: cada cosa viva de una cuenta, en una línea: pasa, se queda o frena, y sus tablas lo cumplen; un permiso de equipo o de dueño NUNCA pasa solo; lo que la app todavía no
//       tiene (regalos, crédito, cuotas, reventa, membresías con tabla propia) no nace sin su línea;  (7) el boleto que pasa lleva QR nuevo y la persona recibe el aviso.
//   (5) la ficha del cambio cuenta con resumenFusion, que recorre las mismas listas.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesFusionLlevaLoPagado.cjs. Lo que pasa de verdad: pruebas/e2e/fusion-boletos.cjs.
import { filas, leer } from "../../scripts/datos/mapa.mjs";
const G = "fusionLlevaLoPagado";
export const NOMBRE = G;
const F = "apps/web/lib/datos/fusionar.ts", A = "apps/web/lib/admin-colas.ts", M = "packages/db/migrations";
const PAGADO = ["tickets.holder_user_id", "ticket_transfers.from_user_id", "ticket_passes.issued_to", "ticket_holds.user_id", "rsvps.user_id", "waitlist.user_id", "reservation_waitlist.user_id", "coupon_redemptions.user_id"];
const BASE = [["tickets_antes", "holder_user_id"], ["ticket_transfers_antes", "from_user_id"], ["ticket_passes_antes", "issued_to"], ["ticket_holds_antes", "user_id"], ["rsvps_antes", "user_id"], ["waitlist_antes", "user_id"],
  ["reservation_waitlist_antes", "user_id"], ["coupon_redemptions_guardia", "user_id"]];
/* Lo que se queda en la cuenta fusionada, por su porqué (tabla.columna del mapa, rol persona o teléfono, con fusion «no»). Nada se borra: el equipo lo sigue viendo en su ficha. */
const SE_QUEDA = {
  tarjeta: { t: { es: "La tarjeta guardada y sus verificaciones son de la cuenta que las guardó: la persona guarda su tarjeta otra vez.", en: "The saved card and its checks belong to the account that saved them: the person saves their card again." },
    cols: ["payment_methods.user_id", "payment_actions.user_id", "card_attempts.user_id"] },
  puesto: { t: { es: "El puesto de mercado que lleva hoy pasa a la que queda; la invitación es de ese teléfono y no cambia. Los datos para comprar al por mayor se escriben de nuevo.", en: "The market stall they run today moves to the account that stays; the invitation belongs to that phone and does not change. Wholesale buyer details are written again." },
    cols: ["puesto_invitaciones.telefono", "compradores.user_id"] },
  monedas: { t: { es: "Las monedas y los puntos se ganan en una cuenta y su libro no se reescribe.", en: "Coins and points are earned in one account and their ledger is not rewritten." },
    cols: ["coin_entries.user_id", "points_entries.user_id", "user_badges.user_id", "monthly_boards.user_id", "referral_codes.user_id", "referrals.promoter_user_id", "referrals.referred_user_id",
      "promo_codes.promoter_user_id", "business_referrals.promoter_user_id"] },
  usado: { t: { es: "Ya pasó: es la historia de lo que se compró, se usó o se pidió.", en: "It already happened: the history of what was bought, used or requested." },
    cols: ["ticket_choices.user_id", "follower_coupon_uses.user_id", "discount_attempts.user_id", "private_event_asks.user_id", "private_event_acceptances.user_id", "catering_cambios.user_id", "catering_aceptaciones.user_id", "review_requests.user_id", "operation_delays.proposed_by", "delivery_handoffs.requested_by"] },
  venta: { t: { es: "Un carrito de una venta con fecha dura minutos y se vence solo; lo que ya se pagó es un pedido y ese sí pasa.", en: "A cart in a dated sale lasts minutes and expires on its own; what was already paid is an order, and that does move." },
    cols: ["fogon_apartados.user_id"] },
  hoy: { t: { es: "El lugar en la fila de hoy de un local dura horas y no cambia de persona (lo guarda la base): el local lo sigue viendo y llama a su nombre.", en: "A place in today’s line lasts hours and never changes person (the database keeps it so): the business still sees it and calls their name." },
    cols: ["walkin_queue.user_id", "health_queue.user_id"] },
  ayuda: { t: { es: "Los turnos de una ayuda y el «puedes volver» los pasa aid_turnos_fusionar: con dos turnos vivos queda el más próximo. La constancia de quién abrió una lista no cambia de persona.", en: "Aid turns and “you can come back” are moved by aid_turnos_fusionar: with two live turns the nearest one stays. The record of who opened a list never changes person." },
    cols: ["aid_turns.user_id", "aid_turn_again.user_id", "aid_turn_opens.user_id"] },
  cita_dicha: { t: { es: "Lo último que se le dijo a esa cuenta sobre una cita que atiende: solo sirve para no repetir un aviso, y la cuenta que queda recibe el suyo si algo cambia.", en: "The last thing that account was told about a booking they take: it only avoids repeating a notice, and the remaining account gets its own if anything changes." },
    cols: ["cita_avisada.user_id"] },
  momento: { t: { es: "A quién el equipo le quitó la devolución al momento: el límite y el bloqueo se miran siempre por la cuenta que queda, con todas las que se juntaron con ella.", en: "Who the team took instant refunds from: the limit and the block are always looked up by the account that stays, with every account merged into it." },
    cols: ["instant_blocks.user_id"] },
  garantia: { t: { es: "La garantía de una mesa sigue con su reservación y la tarjeta que se aceptó; se mira siempre por la cuenta que queda.", en: "A table guarantee stays with its reservation and the card that was accepted; it is always looked up by the account that stays." },
    cols: ["reservation_guarantees.user_id"] },
  mandao: { t: { es: "Un Mandao en camino frena la fusión; los que terminaron se quedan con su cobro. Con uno de cada semana sin terminar tampoco se fusiona.", en: "A Mandao on its way stops the merge; finished ones stay with their charge. An active weekly one also stops it." },
    cols: ["shipments.requested_by", "shipment_parties.user_id", "mandao_orders.user_id", "mandao_orders.rated_driver", "mandao_recurrences.user_id", "mandao_otra_vez.user_id", "mandao_contacts.user_id",
      "leg_charges.payer_user", "shipment_links.created_by", "shipment_links.revoked_by", "delivery_quotes.created_by", "masked_calls.caller_user", "masked_calls.caller_hash", "masked_call_unknowns.caller_hash",
      "delivery_leg_events.actor_id", "delivery_leg_proofs.actor_id", "delivery_leg_contacts.actor_id", "delivery_geo_fallos.actor_id", "delivery_proofs.actor_id"] },
  cuenta: { t: { es: "Es de la cuenta y no de la persona: su entrada, sus teléfonos, sus avisos, sus borradores y sus cifras.", en: "It belongs to the account, not the person: sign-in, devices, notices, drafts and counters." },
    cols: ["users.id", "users.merged_into", "account_changes.user_id", "community_profiles.user_id", "user_stats_cache.user_id", "search_logs.user_id", "event_save_reminders.user_id", "user_event_plans.user_id", "user_days.user_id",
      "onboarding_drafts.user_id", "onboarding_drafts_done.user_id", "notif_digests.user_id", "notifications.user_id", "notifications.actor_user_id", "email_verifications.user_id", "email_outbox.user_id", "contact_taps.user_id",
      "otp_codes.phone", "sessions.user_id", "push_tokens.user_id", "passkeys.user_id", "passkey_log.user_id", "webauthn_challenges.user_id", "action_keys.user_id", "app_events.user_id", "media.uploaded_by", "ugc_translations.target_id",
      "phone_messages.phone_hash", "sms_outbox.to_hash", "campaign_sends.user_id", "email_unsubscribes.user_id", "city_notices.user_id"] },
  votos: { t: { es: "Un voto o una marca cuenta una vez por persona: pasarlos la contaría dos veces.", en: "A vote or a mark counts once per person: moving them would count it twice." },
    cols: ["post_votes.user_id", "post_poll_votes.user_id", "post_comment_votes.user_id", "review_helpful.user_id", "com_votes.user_id", "com_poll_votes.user_id", "com_mentions.user_id"] },
  mensajes: { t: { es: "Las conversaciones son también de la otra parte y se quedan donde se escribieron.", en: "Conversations also belong to the other side and stay where they were written." },
    cols: ["dm_threads.a_user_id", "dm_threads.b_user_id", "dm_threads.last_from", "dm_messages.sender_user_id", "chat_threads.user_id", "chat_messages.sender_user_id", "support_cases.user_id", "support_messages.user_id", "support_email_in.user_id",
      "admin_messages.user_id", "compa_conversations.user_id", "compa_messages.user_id", "compa_actions.user_id", "compa_usage.user_id", "compa_inbound.user_id", "compa_outbound.user_id", "compa_links.user_id"] },
  seguridad: { t: { es: "La seguridad y las reglas quedan con la cuenta donde pasó; los bloqueos vivos se copian a la que queda.", en: "Safety and rules stay with the account where it happened; active blocks are copied to the one that stays." },
    cols: ["user_blocks.user_id", "user_blocks.target_user_id", "content_reports.reporter_user_id", "safety_reports.user_id", "photo_reports.reporter_user_id", "appeals.user_id", "mod_flags.user_id", "photo_reviews.uploader_id", "blocked_devices.user_id", "door_revoked_devices.user_id", "door_device_requests.user_id",
      "door_searches.user_id", "alcohol_casos.user_id", "retencion_legal.quien_subio", "retencion_papeles.quien_subio", "retencion_papeles.de_quien", "com_hosts.user_id", "staff_mfa.user_id", "staff_mfa_log.user_id", "dmca_items.user_id", "dmca_counters.user_id"] },
  ley: { t: { es: "La ley pide guardarlo como se firmó o se declaró, en la cuenta que lo hizo.", en: "The law requires keeping it as it was signed or declared, in the account that did it." },
    cols: ["legal_acceptances.user_id", "compa_canal_consent.user_id", "age_attestations.user_id", "alcohol_id_checks.customer_user_id", "alcohol_id_checks.by_user_id", "alcohol_license_events.actor_id", "business_alcohol_rules.created_by",
      "data_exports.user_id", "data_exports.requested_by", "purge_runs.user_id", "account_merges.from_user_id", "account_merges.to_user_id"] },
  negocio: { t: { es: "Es de un negocio: quien es dueña o de su equipo no se fusiona hasta transferirlo.", en: "It belongs to a business: an owner or team member is not merged until it is transferred." },
    cols: ["claims.user_id", "wake_consents.noted_by", "claims.had_owner_id", "negocio_traspasos.from_user", "negocio_traspasos.to_user", "business_owner_changes.from_owner", "business_owner_changes.to_owner", "business_owner_exits.owner", "stripe_accounts.owner_user_id", "stripe_accounts_past.owner_user_id", "business_declarations.declared_by", "business_members.user_id", "businesses.owner_user_id", "subscriptions.payer_user_id", "subscription_charges.payer_user_id", "offsession_charges.payer_user_id", "business_videos.uploaded_by",
      "sponsorships.payer_user_id", "sponsorships.ended_by", "sponsorship_payments.payer_user_id", "sponsorship_entries.user_id", "event_sponsorships.payer_user_id", "event_sponsorships.ended_by", "business_notif_prefs.updated_by", "special_hours.created_by", "work_warranties.updated_by",
      "driver_terms.proposed_by", "business_drive_rules.created_by", "drive_deliveries.created_by", "drive_deliveries.cap_override_by", "order_business_cancellations.actor_id", "delivery_offers.created_by",
      "menu_readings.created_by", "menu_readings.closed_by", "menu_reading_photos.uploaded_by",
      "ticket_scans.user_id", "door_staff.user_id", "door_sessions.user_id", "door_sessions.member_user_id", "door_packages.user_id", "door_syncs.user_id"] },
  repartidor: { t: { es: "Repartir pide papeles y una cuenta de cobro a nombre de esa cuenta: no se pasan solos.", en: "Delivering requires papers and a payout account under that account: they do not move on their own." },
    cols: ["delivery_drivers.user_id", "driver_profiles.user_id", "delivery_quotes.driver_user", "delivery_offer_targets.user_id", "driver_stripe_accounts.user_id", "leg_charges.driver_user", "driver_payouts.user_id", "driver_payouts.requested_by",
      "driver_ledger.user_id", "driver_pay_holds.user_id", "driver_balances.user_id", "driver_adjust_requests.user_id", "driver_documents.user_id", "driver_background_consents.user_id", "driver_background_checks.user_id", "driver_alcohol_certs.user_id",
      "driver_alcohol_certs.created_by", "driver_alcohol_certs.ended_by", "delivery_positions.rider_user_id", "delivery_tracks.rider_user_id", "delivery_incidents.driver_user", "delivery_assignments.driver_user", "delivery_late_steps.driver_user", "delivery_late_steps.resolved_by", "delivery_late_steps.handed_by", "delivery_late_steps.returned_by", "driver_sanctions.user_id", "delivery_location_signals.rider_user_id"] },
  equipo: { t: { es: "Es del equipo de To'Latino: una cuenta del equipo no se fusiona.", en: "It belongs to the To'Latino team: a team account is not merged." }, cols: ["staff_members.user_id", "staff_duty.user_id", "review_accounts.user_id", "beta_testers.user_id"] },
};
/* Lo vivo de una cuenta: [qué es, qué hace la fusión, sus columnas]. «frena» lleva además lo que fusionar mira antes de mover. */
const CLASES = [
  ["pedidos, citas, reservas, inscripciones, cotizaciones, viajes, noches y fiestas", "pasa", ["operations.user_id"]],
  ["compras a plazos (layaway): van con su operación", "pasa", ["operations.user_id"]],
  ["sus cobros y devoluciones", "pasa", ["payments.user_id"]],
  ["rentas", "pasa", ["rentals.user_id"]],
  ["planes de cada mes", "pasa", ["plan_subscriptions.user_id"]],
  ["solicitudes de servicio y pedidos de ayuda", "pasa", ["service_requests.user_id", "help_requests.user_id"]],
  ["boletos (con QR nuevo) y su pase de Wallet", "pasa", ["tickets.holder_user_id", "ticket_passes.issued_to"]],
  ["boletos enviados sin recibir", "pasa", ["ticket_transfers.from_user_id"]],
  ["compras de boletos a medias", "pasa", ["ticket_holds.user_id"]],
  ["lugares apartados (RSVP)", "pasa", ["rsvps.user_id"]],
  ["listas de espera (evento, mesa, cita de Doctores y fila del negocio) y mesas ofrecidas", "pasa", ["waitlist.user_id", "health_waits.user_id", "reservation_waitlist.user_id", "reservation_holds.user_id", "waitlist_entries.user_id"]],
  ["cupones canjeados sin usar", "pasa", ["coupon_redemptions.user_id"]],
  ["postulaciones a empleos y alertas", "pasa", ["job_applications.user_id", "search_alerts.user_id", "appointment_alerts.user_id"]],
  ["casa, direcciones, carros y seguros", "pasa", ["user_homes.user_id", "user_addresses.user_id", "user_vehicles.user_id", "user_insurances.user_id"]],
  ["la tarjeta guardada y sus verificaciones", "queda", ["payment_methods.user_id", "payment_actions.user_id"]],
  ["monedas y puntos", "queda", ["coin_entries.user_id", "points_entries.user_id"]],
  ["invitaciones y códigos propios", "queda", ["referral_codes.user_id", "referrals.promoter_user_id", "private_event_asks.user_id"]],
  ["códigos de promotor y negocios traídos", "frena", ["promo_codes.promoter_user_id", "business_referrals.promoter_user_id"], "await U2.motivosParaNoUnir(c, o.desde, o.hacia)"],
  ["el puesto de mercado que lleva hoy", "pasa", ["mercado_puestos.vendedor_id"]],
  ["invitación a la beta de una ciudad", "pasa", ["city_beta_invites.user_id"]],
  ["Mandaos de cada semana", "frena", ["mandao_recurrences.user_id"], "await dineroAtras(c, o.desde)"],
  ["permiso de puerta y de pruebas", "frena", ["door_staff.user_id", "door_sessions.user_id", "review_accounts.user_id", "beta_testers.user_id"], "await U2.motivosParaNoUnir(c, o.desde, o.hacia)"],
  ["repartir: papeles, cuenta de cobro, equipo de reparto y sanciones", "frena", ["driver_profiles.user_id", "delivery_drivers.user_id", "driver_stripe_accounts.user_id", "driver_sanctions.user_id"], "await U2.motivosParaNoUnir(c, o.desde, o.hacia)"],
  ["saldo de repartidor y pagos en camino", "frena", ["driver_balances.user_id", "driver_payouts.user_id"], "await dineroAtras(c, o.desde)"],
  ["Mandao en camino o programado", "frena", ["shipments.requested_by"], "select ${MANDAO_VIVO} as si"],
  ["negocio propio y equipo de un negocio", "frena", ["businesses.owner_user_id", "business_members.user_id"], "if (neg) return { ok: false"],
  ["equipo de To'Latino", "frena", ["staff_members.user_id"], "if (d.staff || h.staff) return { ok: false"],
];
const PERMISOS = ["businesses.owner_user_id", "business_members.user_id", "staff_members.user_id", "door_staff.user_id", "door_sessions.user_id", "claims.user_id", "delivery_drivers.user_id", "review_accounts.user_id", "beta_testers.user_id"];
const SIN_CONSTRUIR = /create table (?:if not exists )?(\w*(?:gift|credit|installment|cuota|abono|resale|reventa|membership)\w*)/g;

export function fusionLlevaLoPagado({ existsSync, falla, readdirSync, readFileSync, sinComent, ultimaFn }) {
  for (const f of [F, A]) if (!existsSync(f)) return falla(G, f, 0, "falta el archivo de la fusión de cuentas");
  const t = sinComent(F), a = sinComent(A);
  const trozo = (x, ini, fin) => { const i = x.indexOf(ini); return i < 0 ? "" : x.slice(i, x.indexOf(fin, i)); };
  // (1)
  const vivo = [...trozo(t, "export const LO_VIVO", "\n];").matchAll(/\{ tabla: "(\w+)", columna: "(\w+)", t: \{ es: "[^"]+", en: "[^"]+" \}/g)].map((m) => `${m[1]}.${m[2]}`);
  const queda = Object.values(SE_QUEDA).flatMap((g) => g.cols);
  if (!vivo.length) return falla(G, F, 0, "no encuentro LO_VIVO: qué pasa al fusionar");
  for (const [g, x] of Object.entries(SE_QUEDA)) if (x.t.es.length < 20 || x.t.en.length < 20) falla(G, F, 0, `SE_QUEDA.${g}: falta su porqué en español o en inglés`);
  const no = new Set(filas(leer()).filter((x) => (x.rol === "persona" || x.rol === "telefono") && x.fusion !== "mover").map((x) => `${x.tabla}.${x.columna}`)), dicho = [...vivo, ...queda];
  for (const k of no) if (!dicho.includes(k)) falla(G, F, 0, `${k}: es de una persona y nadie dijo si pasa al fusionar (fusion «mover» en el mapa, LO_VIVO o SE_QUEDA con su porqué)`);
  for (const k of new Set(dicho)) {
    if (!no.has(k)) falla(G, F, 0, `${k}: está en LO_VIVO o SE_QUEDA y el mapa ya la mueve, o no existe`);
    if (dicho.filter((x) => x === k).length > 1) falla(G, F, 0, `${k}: está dos veces entre LO_VIVO y SE_QUEDA`);
  }
  // (2)
  for (const k of PAGADO) if (!vivo.includes(k)) falla(G, F, 0, `${k}: lo pagado o apartado que sigue vivo pasa con la persona (LO_VIVO)`);
  if (vivo.indexOf("ticket_passes.issued_to") > vivo.indexOf("tickets.holder_user_id")) falla(G, F, 0, "el pase de Wallet pasa antes que su boleto (si no, la base lo anula)");
  // (6)
  const F0 = trozo(t, "export async function fusionar(", "\n}"), mapa = new Set(filas(leer()).filter((x) => x.rol === "persona" && x.fusion === "mover").map((x) => `${x.tabla}.${x.columna}`));
  for (const [que, hace, cols, mira] of CLASES) {
    for (const k of cols) if (hace === "pasa" ? !mapa.has(k) && !vivo.includes(k) : !queda.includes(k)) falla(G, F, 0, `${k} (${que}): la fusión dice «${hace}» y las listas hacen otra cosa`);
    if (hace === "frena" && !F0.includes(mira)) falla(G, F, 0, `${que}: frena la fusión y fusionar ya no lo mira`);
  }
  for (const k of PERMISOS) if (mapa.has(k) || vivo.includes(k)) falla(G, F, 0, `${k}: un permiso de equipo o de dueño nunca pasa solo al fusionar`);
  for (const x of readdirSync(M).filter((y) => y.endsWith(".sql"))) for (const m of readFileSync(`${M}/${x}`, "utf8").matchAll(SIN_CONSTRUIR)) if (!CLASES.some((c) => c[2].some((k) => k.startsWith(`${m[1]}.`)))) falla(G, `${M}/${x}`, 0, `${m[1]}: algo de valor de una persona sin su línea en CLASES (pasa, queda o frena al fusionar)`);
  // (7)
  if (!/v\.tabla === "tickets"\) \{\s*await c\.query\(`update tickets t set qr_ver = t\.qr_ver \+ 1 where t\.id = any/.test(trozo(t, "async function moverLoVivo(", "\n}"))) falla(G, F, 0, "el boleto que pasa lleva QR nuevo: el anterior no puede seguir abriendo la puerta");
  if (!/if \(F\) await avisar\(F\.uid, "cuenta_fusionada"/.test(sinComent("apps/web/app/admin/acciones-colas.ts"))) falla(G, "apps/web/app/admin/acciones-colas.ts", 0, "la persona recibe el aviso de la fusión (cuenta_fusionada)");
  // (3)
  const f = trozo(t, "export async function fusionar(", "\n}"), candado = f.indexOf("await candadosDeLoVivo(c, o.desde)"), cuentas = f.indexOf("for update of u"), prende = f.indexOf("set_config('tl.fusion', $1::text, true)"),
    mueve = f.indexOf("await moverLoVivo(c, o, tablas, quedan)"), apaga = f.indexOf("set_config('tl.fusion', '', true)");
  if (prende < 0 || f.indexOf("await c.query(`select aid_turnos_fusionar($1, $2)`, [o.desde, o.hacia]);") < prende) falla(G, F, 0, "los turnos de una ayuda pasan con la persona (aid_turnos_fusionar), con tl.fusion encendida");
  if (candado < 0 || cuentas < candado) falla(G, F, 0, "fusionar bloquea lo vivo antes que las cuentas (el mismo orden que pagar, mandar o cancelar un boleto)");
  if (prende < 0 || mueve < prende || apaga < mueve) falla(G, F, 0, "fusionar mueve lo vivo con tl.fusion encendida");
  if (!/for \(const v of LO_VIVO\)/.test(trozo(t, "async function moverLoVivo(", "\n}"))) falla(G, F, 0, "moverLoVivo recorre LO_VIVO");
  // (4)
  for (const [fn, c] of BASE) if (!ultimaFn(fn).includes(`fusion_en_curso(old.${c}, new.${c}) and (to_jsonb(new) - '${c}') = (to_jsonb(old) - '${c}')`)) falla(G, M, 0, `${fn}: deja cambiar la persona solo dentro de esa fusión y sin cambiar nada más`);
  if (!/if not fusion_en_curso\(de, a\) then raise exception/.test(ultimaFn("cup_fusionar"))) falla(G, M, 0, "cup_fusionar solo corre dentro de la fusión de esas dos cuentas");
  // (5)
  if (!/for \(const v of LO_VIVO\)/.test(trozo(t, "export async function resumenFusion(", "\n}"))) falla(G, F, 0, "resumenFusion cuenta con LO_VIVO, la misma lista que mueve");
  if (!/\.resumenFusion\(c, sc\.target_id, sc\.hacia_id!\)/.test(a) || !/cuentas: \[\{ id: sc\.target_id, queda: false,/.test(a) || !/\{ id: sc\.hacia_id, queda: true,/.test(a)) falla(G, A, 0, "quien aprueba una fusión ve las dos cuentas y qué se mueve (resumenFusion)");
}
