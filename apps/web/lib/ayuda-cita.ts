import "server-only";
import { soloCobros } from "./aviso-dinero";
import { ES_UNA_SQL } from "./pro-camino";
import { cfgSql, valor } from "./config";
import { horasTxt } from "./plazo-txt";
import { AYUDA_HORAS, AYUDA_VENCE, horasAyudaAhora } from "./plazo-negocio";
import { pasarLoDeAntes } from "./ayuda-de-quien";
import { AYUDA_DE_HOY } from "./de-quien-sql";
import { COLA_AYUDA_SQL } from "./colas";
import { conGarantia, garantiaAlPedir, reclamarOtraVez } from "./garantia-reclamo";
import type { PoolClient } from "pg";
import { db, tx, type AlGuardar } from "./db";
import { ponerAcceso, qAcceso, txAcceso, type Acceso } from "./acceso-db";
import { SIN_AYUDA_SQL } from "./cita-razones";
import { devolverOperacion } from "./cobros";
import { escalarVencidas } from "./ayuda";
import { tapar } from "./compa/tapar";
import { esEstafa, esReservada, pausarPorAyuda } from "./ayuda-estafa";
import type { EntregaDe } from "./entrega-tarde";
import { aceptarTarde, acordarRebaja, cobroEnMarcha, topeRebaja } from "./ayuda-acuerdo";
import { soloLectura } from "./vista-equipo";
import { DA_GARANTIA_SQL, DADA_DE_PLAN_SQL, mesParaVer, mirarPagoDeVisita, pagoQueVuelve, salioAlgo, tomarPagoDeVisita } from "./ayuda-plan";
import { hayDelMes, porQueNo, type MesVisita } from "./ayuda-plan-txt";
import type { GarantiaPuesta } from "./garantia-plan";
import { OPERACION_DELICADA } from "./operacion-delicada";
import { A_DOMICILIO, CITA_A_MEDIAS, VIAJE_EN_MARCHA, ETAPA_SQL, etapaConCandado, PUEDE_NADIE_LLEGO, PUEDE_NO_ATENDIDA, RECLAMO_EN_CASA, PUEDE_SIFUI, type Etapa } from "./ayuda-etapa";

/* Ayuda con la cita (diseño neg-cita-help.js · TLCitaHelp bhelp: APP-NEG-CITA-AYUDA y su -ESTADO). La misma solicitud que
   los pedidos (help_requests, una por operación), con los motivos de Belleza. Regla A7: el negocio responde en las horas de Configuración (ayuda_negocio_h, 24 de fábrica)
   (acepta, propone un monto o no puede); si no responde, o la persona no está de acuerdo, To'Latino revisa en 48 h.
   Lo que vuelve a la tarjeta sale del depósito pagado en la app (Stripe); lo pagado en el local se arregla en el local.
   22 dic (S4 de docs/diseno/plan/citas-dinero-salidas.md) · En Auto y Hogar también a media cita: ahí no se devuelve nada, se acuerda una rebaja que se aplica al cerrar (ayuda-acuerdo).
   La que se abrió antes de terminar se puede ampliar UNA vez en los 7 días de después (un trámite contratado, los meses de pro_ayuda_meses) (first_version guarda cómo estaba). «No me atendieron»: citas-no-atendida. */
type Bi = { es: string; en: string };
export type MotivoCita = "cobro" | "quien" | "quedo" | "espera" | "dep" | "otro" | "win" | "more" | "bad" | "dmg" | "who" | "tarde" | "igual" | "dano" | "piezas"
  | "seguro" | "noseg" | "interp" | "trato" | "ley" | "nohizo" | "fecha" | "contesta"
  | "peso" | "falto" | "fresco" | "sust" | "caja" | "apa" | "talla" | "cambio"
  | "nollego" | "nocomo" | "inseguro" | "equipaje"
  | "cover" | "lista" | "mesa" | "minimo"
  | "cert" | "horario" | "ensena" | "lic" | "cuidado" | "salir" | "equipo"
  | "idioma" | "ver" | "mudar" | "fotos" | "precio" | "titulo"
  | "doble" | "monto" | "sinbol" | "pago"
  | "medias" | "noatendio" | "sifui";
export type RubroAyuda = "belleza" | "auto" | "hogar" | "salud" | "pro" | "merc" | "tienda" | "fiesta" | "trans" | "noche" | "edu" | "ninos" | "dep" | "fe" | "inm" | "dealer" | "evt" | "evp";
/* A dónde lleva la ayuda de cada operación (cliente) y su detalle en el panel. */
export const hrefAyuda = (numero: string) => (numero.startsWith("M-") ? `/mercado/${numero}/ayuda` : numero.startsWith("A-") ? `/apartado/${numero}/ayuda` : numero.startsWith("F-") ? `/fiesta/${numero}/ayuda` : numero.startsWith("V-") ? `/viaje/${numero}/ayuda` : numero.startsWith("N-") ? `/noche/${numero}/ayuda` : numero.startsWith("I-") ? `/insc/${numero}/ayuda` : numero.startsWith("D-") ? `/vis/${numero}/ayuda` : numero.startsWith("B-") ? `/eventos/orden/${numero}/ayuda` : numero.startsWith("EP-") ? `/privado/${numero}/ayuda` : `/cita/${numero}/ayuda`);
const detPanel = (biz: string, numero: string) => numero.startsWith("B-") ? `/panel/${biz}/eventos` : `/panel/${biz}/hoy?det=${numero.startsWith("M-") ? "merc" : numero.startsWith("A-") ? "apt" : numero.startsWith("F-") ? "fiesta" : numero.startsWith("V-") ? "viaje" : numero.startsWith("N-") ? "noche" : numero.startsWith("I-") ? "insc" : numero.startsWith("D-") ? "vis" : numero.startsWith("EP-") ? "evp" : "cita"}:${numero}`;
/* Los motivos de cada rubro (Belleza: bhelp · Auto: ahelp · Hogar: neg-hogar-rev.js RSN). */
export const MOTIVOS: Record<RubroAyuda, MotivoCita[]> = { belleza: ["cobro", "quien", "quedo", "espera", "dep", "otro"], auto: ["cobro", "tarde", "igual", "dano", "piezas", "dep", "otro"], hogar: ["win", "more", "bad", "dmg", "who", "dep", "otro"],
  // Doctores (neg-salud-rev.js RSN) y Profesionales (neg-pro-rev.js RSN): nada se cobra en la app, así que no hay depósito.
  salud: ["cobro", "seguro", "noseg", "interp", "espera", "trato", "otro"], pro: ["cobro", "ley", "nohizo", "fecha", "contesta", "trato", "otro"],
  // Mercados (neg-merc-rev.js RSN) y Tiendas (neg-tienda-rev.js RSN), 4s.
  merc: ["peso", "falto", "fresco", "sust", "caja", "tarde", "nollego", "otro"], tienda: ["caja", "apa", "talla", "cambio", "dano", "nollego", "otro"],
  // Fiestas (neg-fiesta-rev.js RSN) y Transporte (neg-trans-rev.js RSN), 4z. «Manejo inseguro» va directo a To'Latino.
  fiesta: ["nollego", "tarde", "nocomo", "falto", "cobro", "dano", "otro"], trans: ["cobro", "tarde", "nollego", "inseguro", "equipaje", "otro"],
  // Noche (neg-noche-rev.js RSN, 4nd) + «No me descontaron el depósito» (Preguntas #6). «Me sentí inseguro» va directo a To'Latino.
  noche: ["cover", "lista", "mesa", "minimo", "inseguro", "trato", "dep", "otro"],
  // Educación, Niños y Deporte (RSNS L24–26, 4ef). «No cuidaron bien a mi niño» va directo a To'Latino (§6 #8).
  edu: ["cobro", "cert", "horario", "ensena", "otro"], ninos: ["cobro", "lic", "horario", "cuidado", "otro"], dep: ["cobro", "salir", "horario", "equipo", "otro"],
  // Iglesias, Bienes Raíces y Autos (RSNS L27–29, 4if). Nada se cobra en la app: «Me pidieron dinero por la ayuda», «Me cobraron por ver» y
  // «Pidieron más para mudarme» van directo a To'Latino («Posible estafa») y lo ofrecido queda en pausa mientras se revisa.
  fe: ["cobro", "idioma", "horario", "trato", "otro"], inm: ["ver", "mudar", "fotos", "nollego", "otro"], dealer: ["precio", "titulo", "fotos", "nollego", "otro"],
  // 6d · Boletos (APP-EVT-AYUDA-PAGO, hueco #3): «Un problema con el pago» lo revisa To'Latino directamente (el cobro es de la plataforma).
  evt: ["doble", "monto", "sinbol", "otro"],
  // 6i · Evento privado (hueco: el diseño no trae su ayuda; se compone con la de Fiestas): el restaurante responde en ayuda_negocio_h; lo devuelto sale del depósito.
  evp: ["nocomo", "falto", "cobro", "trato", "dep", "otro"] };
/* Salud y Pro: las fotos son privadas (factura, recibo) y lo que se pide cambia (corregir el cobro al seguro / terminar). */
export const PRIVADA = (r: RubroAyuda) => r === "salud" || r === "pro" || r === "ninos" || r === "fe" || r === "inm" || r === "dealer";
/* 4if · Iglesias, Bienes Raíces y Autos: en la app no se cobra nada, así que una ayuda de estas NUNCA lleva a una devolución por la app (guardián
   sinDineroEnAyuda): «Que me devuelvan» lo hace el negocio fuera de la app y la persona confirma «Me lo devolvieron». */
export const SIN_DINERO = new Set<RubroAyuda>(["fe", "inm", "dealer"]);
export const QUIERE: Record<RubroAyuda, QuiereCita[]> = { belleza: ["corr", "rev", "avis"], auto: ["corr", "rev", "avis"], hogar: ["corr", "rev", "avis"], salud: ["rev", "seg", "avis"], pro: ["rev", "fin", "avis"], fiesta: ["rev", "desc", "avis"], trans: ["rev", "corr", "avis"], noche: ["rev", "avis"], edu: ["rev", "grupo", "avis"], ninos: ["rev", "arreglar", "avis"], dep: ["rev", "baja", "avis"], merc: ["rev", "corr", "avis"], tienda: ["rev", "corr", "avis"],
  fe: ["rev", "llamar", "avis"], inm: ["rev", "otra", "avis"], dealer: ["rev", "antes", "avis"], evt: ["rev", "avis"], evp: ["rev", "desc", "avis"] };
/* La URL de una foto de ayuda: las privadas solo por la ruta con permiso, nunca por /medios. Las de Salud y Pro (y Niños, Iglesias, Bienes Raíces y
   Autos) por /api/ayuda/foto/{id}; F3 · las demás («Ayuda con…» de belleza, auto, hogar, fiestas…: destino «privado» de /api/medios) ya traen su
   dirección privada en media.url (/api/medios/privada/{id}). */
export const FOTO_AYUDA_SQL = `case when m.private and m.url like 'privado/a/%' then '/api/ayuda/foto/' || m.id::text else m.url end`;
export const MOTIVOS_CITA: MotivoCita[] = MOTIVOS.belleza;
/* Los que piden foto (diseño: RSN[3] = 1; Hogar: needPh = quedó mal o dañó algo). */
export const CON_FOTO = new Set<MotivoCita>(["cobro", "quedo", "bad", "dmg", "dano", "seguro", "noseg", "peso", "falto", "fresco", "caja", "cambio", "nocomo", "equipaje", "cover", "minimo", "salir", "ver", "mudar", "precio"]);
/* Noche: «No me descontaron el depósito» pide la foto del recibo (Preguntas #6). */
const conFoto = (r: MotivoCita, rubro: RubroAyuda) => CON_FOTO.has(r) || (rubro === "noche" && r === "dep");
/* «Manejo inseguro» (4z): no espera al negocio: va a To'Latino con prioridad. */
export const DIRECTO = new Set<MotivoCita>(["inseguro", "cuidado", "ver", "mudar", "doble", "monto", "sinbol"]);
/* Iglesias (4if): «Me pidieron dinero por la ayuda» (cobro) también va directo; en los demás rubros «cobro» espera al negocio. */
// 6d · Boletos: todo va directo a To'Latino (el cobro de boletos es de la plataforma, no del organizador).
const directo = (r: MotivoCita, rubro: RubroAyuda) => DIRECTO.has(r) || esEstafa(r, rubro) || rubro === "evt";
const rubroDe = (cat: string, numero: string): RubroAyuda => (numero.startsWith("B-") ? "evt" : numero.startsWith("EP-") ? "evp" : cat === "NEG-TIENDA" && numero.startsWith("C-") ? "belleza" /* TIE-1b · la cita de una tienda, no una compra */ : rubroDeCat(cat));
const rubroDeCat = (cat: string): RubroAyuda => (cat === "NEG-FE" ? "fe" : cat === "NEG-INMUEBLE" ? "inm" : cat === "NEG-DEALER" ? "dealer" : cat === "NEG-EDU" ? "edu" : cat === "NEG-NINOS" ? "ninos" : cat === "NEG-DEPORTE" ? "dep" : cat === "NEG-NOCHE" ? "noche" : cat === "NEG-FIESTA" ? "fiesta" : cat === "NEG-TRANS" ? "trans" : cat === "NEG-AUTO" ? "auto" : cat === "NEG-HOGAR" ? "hogar" : cat === "NEG-SALUD" ? "salud" : cat === "NEG-PRO" ? "pro" : cat === "NEG-MERC" ? "merc" : cat === "NEG-TIENDA" ? "tienda" : "belleza");
/* A-1 (reglas 10 a 12) · Los motivos de un pedido del mercado o de una compra de la tienda, según cómo va su entrega (entrega-tarde › entregaDe): en camino y
   pasado el plazo, solo «No me llegó»; cerrado sin entregarse, eso, el pago u otro; entregado, los de siempre, y «No me llegó» solo si lo llevó el negocio. */
const SIN_ENTREGAR: MotivoCita[] = ["nollego", "pago", "otro"];
const COMPRA = (n: string) => n.startsWith("M-") || n.startsWith("A-");
const entregaDeCompra = async (c: Pick<import("pg").PoolClient, "query">, numero: string, op: string): Promise<EntregaDe | null> => (COMPRA(numero) ? (await import("./entrega-tarde")).entregaDe(c, op) : null);
const motivosCompra = (rubro: RubroAyuda, e: EntregaDe): MotivoCita[] => (e.sinLlegar ? ["nollego"] : e.noEntregado ? SIN_ENTREGAR : MOTIVOS[rubro].filter((m) => m !== "nollego" || e.envio));
/* Si la cita no se dio (cancelada, vencida o no llegó), solo cabe el depósito u otra cosa. */
export const SIN_CITA = new Set<MotivoCita>(["dep", "otro"]);
/* 22 dic (S4) · Lo que se puede decir con la cita abierta (nada de «cómo quedó»): en camino, y en la casa o el taller. */
const A_MEDIAS: Partial<Record<RubroAyuda, MotivoCita[]>> = { auto: ["tarde", "medias", "dano", "cobro", "otro"], hogar: ["win", "who", "medias", "dmg", "more", "otro"] };
const EN_CAMINO: MotivoCita[] = ["win", "otro"];
export type QuiereCita = "corr" | "rev" | "avis" | "seg" | "fin" | "desc" | "grupo" | "arreglar" | "baja" | "llamar" | "otra" | "antes";
const Q2W: Record<QuiereCita, "reponer" | "devolver" | "avisar" | "seguro" | "terminar" | "descuento" | "otro_grupo" | "arreglar" | "cancelar_membresia" | "llamar" | "otra_visita" | "arreglar_antes"> = { corr: "reponer", rev: "devolver", avis: "avisar", seg: "seguro", fin: "terminar", desc: "descuento", grupo: "otro_grupo", arreglar: "arreglar", baja: "cancelar_membresia", llamar: "llamar", otra: "otra_visita", antes: "arreglar_antes" };
export const W2Q: Record<string, QuiereCita> = { reponer: "corr", devolver: "rev", avisar: "avis", seguro: "seg", terminar: "fin", descuento: "desc", otro_grupo: "grupo", arreglar: "arreglar", cancelar_membresia: "baja", llamar: "llamar", otra_visita: "otra", arreglar_antes: "antes" };
export type ResC = { ok: true; numero?: string; mensaje?: Bi } | { ok: false; msg: Bi; cerrar?: "enc_no_llevado" /* A-1 · la salida es cerrar el pedido con este motivo */ };
const no = (es: string, en: string): ResC => ({ ok: false, msg: { es, en } });
const ISO = (x: string) => `to_char((${x}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
import { usd as money, centavosDeTexto, leerDinero, LIM_NUM } from "./dinero-comun";
import { DEL_BANCO, EN_DISPUTA, msgDuda, type Duda } from "./cobro-queda";
import { AYUDA_CAMBIO, VISTO_AYUDA_SQL } from "./visto-colas";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/* 4if · Una visita o prueba de manejo «pasó» para la ayuda cuando el negocio marcó Pasó (o No vino: la persona puede decir que no llegaron) o
   cuando, confirmada, ya llegó su hora: lo de «me cobraron por ver» pasa en la puerta, antes de que nadie marque nada. */
const VIS_PASO = `(o.kind = 'visit' and (o.status = 'done' or (o.status = 'confirmed' and o.scheduled_at <= now() + interval '15 minutes')))`;
/* 6d · Una orden de boletos B-… pagada en la app admite ayuda con el pago desde que se paga hasta 7 días después de la fecha (o de la
   cancelación). Las cortesías (sin cobro) no. */
const BOL_PAGADA = `(o.kind = 'tickets' and o.pay_mode = 'app' and o.status = 'confirmed')`;
const BOL_RECIENTE = `(o.kind = 'tickets' and coalesce((select d.ends_at from event_dates d where d.id = (o.details->>'event_date_id')::bigint), o.sent_at) > now() - interval '7 days')`;
const NUM = /^(?:[CMAFVNIDB]|EP)-\d{1,10}$/;  // 6i · EP-… = evento privado  // 6d · B-… = orden de boletos  // cita C-…, pedido del mercado M-… (4s), apartado A-… (4s), visita o prueba D-… (4if)

export type AyudaCita = {
  id: string; number: string; reason: MotivoCita; wants: QuiereCita; body: string; amount: number | null; status: "open" | "answered" | "escalated" | "resolved";
  decision: "ok" | "alt" | "no" | null; offer: number | null; reply: string | null; replyAt: string | null; resolution: string | null; resolvedAt: string | null;
  refunded: number; closedBy: "user" | "admin" | "system" | null; porUsuario: boolean; at: string; vence: string; cierra: string | null; fotos: string[];
  // 4if · Sin dinero en la app: «Me lo devolvieron» (pending · confirmed · denied) y si lo ofrecido quedó en pausa por una posible estafa.
  fuera: "pending" | "confirmed" | "denied" | "expired" | null; pausa: "on" | "off" | null; directa: boolean;
  // 22 dic (S4) · Se amplió (cuándo) y cómo estaba antes; la rebaja acordada a media cita y qué pasó con ella (devuelve: lo que volvió de lo ya pagado).
  ampliada: string | null; antes: AyudaAntes | null; acuerdo: { monto: number; estado: "agreed" | "applied" | "cancelled"; devuelve: number } | null;
  plazoH: number; // 9n-5 · las horas que tiene el negocio para responder (respond_by: las de Configuración, o más si estaba cerrado), para decirlas
};
/* La solicitud como estaba antes de ampliarse. Sus fotos salen por la misma ruta con permiso. */
export type AyudaAntes = { at: string; reason: MotivoCita; wants: QuiereCita; body: string; amount: number | null; status: string; decision: "ok" | "alt" | "no" | null; offer: number | null; reply: string | null; replyAt: string | null; resolution: string | null; resolvedAt: string | null; fotos: string[] };
const FOTO_DE_ANTES = `coalesce(h.first_version->'fotos' ? m.id::text, false)`;
export const ANTES_SQL = `case when h.first_version is null then null else (h.first_version - 'por') || jsonb_build_object('fotos', array(select ${FOTO_AYUDA_SQL} from media m where m.owner_kind = 'help' and m.owner_id = h.id::text and m.status = 'visible' and ${FOTO_DE_ANTES} order by m.sort)) end`;
export const ACUERDO_SQL = `case when h.agreed_state is null then null else jsonb_build_object('monto', h.agreed_cents, 'estado', h.agreed_state, 'devuelve', coalesce(h.agreed_due_cents, 0)) end`;
export const FOTOS_AHORA_SQL = `array(select ${FOTO_AYUDA_SQL} from media m where m.owner_kind = 'help' and m.owner_id = h.id::text and m.status = 'visible' and not ${FOTO_DE_ANTES} order by m.sort)`;
const COLS = `h.id::text, h.number, h.reason, h.wants, coalesce(h.body, '') as body, h.amount_cents as amount, h.status, h.decision, h.offer_cents as offer, h.reply, ${ISO("h.reply_at")} as "replyAt",
  h.resolution, ${ISO("h.resolved_at")} as "resolvedAt", h.refunded_cents as refunded, h.closed_by as "closedBy", coalesce(h.escalated_by = 'user', false) as "porUsuario",
  ${ISO("h.created_at")} as at, ${ISO(AYUDA_VENCE("h."))} as vence, ${ISO(`h.reply_at + make_interval(hours => ${cfgSql("cita_sinmarcar_h")})`)} as cierra, ${AYUDA_HORAS("h.")} as "plazoH", h.outside_refund as fuera,
  case when h.paused_at is null then null when h.unpaused_at is null then 'on' else 'off' end as pausa, coalesce(h.escalated_by = 'system' and h.reply_at is null, false) as directa,
  ${ISO("h.widened_at")} as ampliada, ${ANTES_SQL} as antes, ${ACUERDO_SQL} as acuerdo, ${FOTOS_AHORA_SQL} as fotos`;
type FilaA = Omit<AyudaCita, "wants" | "antes"> & { wants: string; antes: (Omit<AyudaAntes, "wants"> & { wants: string }) | null };
const fila = (x: FilaA): AyudaCita => ({ ...x, wants: W2Q[x.wants] ?? "avis", antes: x.antes && { ...x.antes, wants: W2Q[x.antes.wants] ?? "avis" } });

/* Lo que se puede devolver a la tarjeta: el depósito cobrado en la app, menos lo ya devuelto. */
const KINDS_AYUDA = ["deposit", "estimate", "extra", "visit", "full", "balance"];
const depositoDe = (opId: string, quien: Acceso, mas: string | null = null) => txAcceso(quien, (c) => cobradoDe(c, opId, mas));
/* mas (S-111): el cobro del mes del plan que pagó esta visita (cuelga del plan, no de la cita). */
async function cobradoDe(c: PoolClient, opId: string, mas: string | null) {
  // 9k (L448) · Lo cobrado en la app de TODOS sus cobros (Belleza: el depósito; Auto y Hogar: también estimado, «algo más» y visita): la tarjeta es la del
  // cobro con más saldo; lo devolvible, la suma (devolverOperacion lo reparte entre los cobros).
  return (await c.query<{ id: string; amount: number; refunded: number; status: string; brand: string | null; l4: string | null; duda: Duda; disputa: boolean; banco: number }>(
    // S-98 · Con una disputa abierta ese cobro no ofrece nada; lo que ya devolvió el banco tampoco (cobro_queda lo descuenta).
    `with p as (select id, amount_cents, case when cobro_en_disputa(id) then amount_cents else amount_cents - cobro_queda(id) end as refunded_cents, cobro_en_duda(id) as duda, cobro_en_disputa(id) as disputa, cobro_al_banco(id) as banco,
                       status, card_brand, card_last4 from payments where operation_id = $1::bigint and kind = any($2::text[]) or id = $3::bigint)
     select (select id::text from p order by (status in ('captured', 'partially_refunded')) desc, amount_cents - refunded_cents desc, id desc limit 1) as id,
            coalesce(sum(amount_cents) filter (where status in ('captured', 'partially_refunded', 'refunded')), max(amount_cents))::int as amount,
            coalesce(sum(refunded_cents) filter (where status in ('captured', 'partially_refunded', 'refunded')), 0)::int as refunded,
            case when bool_or(status in ('captured', 'partially_refunded')) then 'captured' when bool_or(status = 'refunded') then 'refunded'
                 else (select status from p order by id desc limit 1) end as status,
            (select card_brand from p order by (status in ('captured', 'partially_refunded')) desc, amount_cents - refunded_cents desc, id desc limit 1) as brand,
            (select card_last4 from p order by (status in ('captured', 'partially_refunded')) desc, amount_cents - refunded_cents desc, id desc limit 1) as l4, max(duda) as duda, coalesce(bool_or(disputa), false) as disputa, coalesce(sum(banco), 0)::int as banco
       from p having count(*) > 0`, [opId, KINDS_AYUDA, mas])).rows[0] ?? null;
}
const devolvible = (p: Awaited<ReturnType<typeof depositoDe>>) => (p && ["captured", "partially_refunded"].includes(p.status) ? p.amount - p.refunded : 0);
/* S-98 · Por qué no hay nada que devolver a la tarjeta: el banco tiene una disputa abierta, o ya devolvió ese dinero. */
export type BancoDice = "disputa" | "devuelto" | null;
const bancoDice = (p: Awaited<ReturnType<typeof depositoDe>>): BancoDice => (!p || devolvible(p) > 0 ? null : p.disputa ? "disputa" : p.banco > 0 ? "devuelto" : null);
const tarjetaL = (p: { brand: string | null; l4: string | null } | null) => (p?.l4 ? `${({ visa: "Visa", mastercard: "Mastercard", mc: "Mastercard", amex: "Amex", discover: "Discover", disc: "Discover" } as Record<string, string>)[p.brand ?? ""] ?? "Tarjeta"} ·· ${p.l4}` : null);

/* ── La persona ── */
/* 9n-4 · garantia: «que vuelva sin cargo» aceptado (Auto y Hogar): la persona reserva la visita de garantía a $0 en el Booking (?warr=H-…), sin
   depósito ni retención; una sola (help_requests.warranty_op_id). usada = el número de la cita de garantía. */
export type GarantiaAyuda = { negocio: string; num: string; usada: string | null; no: Bi | null;
  plan: boolean; dia: string | null; diaL?: Bi }; // HGR-3 · la de una visita de plan la pone el servidor (garantia-plan); dia: la fecha de la que está por venir
export type CitaAyudaVista = { tz: string; tzYo: string; rubro: RubroAyuda; puede: boolean; hecho: boolean; motivo: string | null; a: AyudaCita | null; depPagado: number; devolvible: number; banco: BancoDice; tarjeta: string | null; garantia: GarantiaAyuda | null; plazoH: number;
  // 22 dic (S4) · momento: qué se puede decir ahora ('media' = la cita está en marcha: se acuerda, no se devuelve; 'noatendio' = llegó y no lo atendieron); motivos: los de ese momento;
  // ampliar: ya hay una solicitud de antes de terminar y se puede ampliar (una vez): se manda por la misma acción de pedirla. espera: los minutos para «No me atendieron».
  momento: Momento; motivos: MotivoCita[]; ampliar: boolean; espera: number;
  meses?: number; // PR-2a F · un trámite contratado que terminó: los meses que su Ayuda sigue abierta
  una?: boolean; // PR-2a D · Profesionales: cita de una vez (sin total por escrito)
  plan: { nadie: boolean; repuesta: boolean } | null; // 24 dic (S-88) · la visita de un plan que no se dio: sin depósito; se pide otra visita (si no tiene ya la que la repone) o se avisa
  mes: MesVisita | null; pideRevision: boolean; // 24 dic (S-111) · la visita de un plan que sí se dio: lo cobrado por su mes; y si, tras un «sí» que no devolvió nada, puede pedir revisión
  nadie?: true; // 31 dic · la visita está en «Llegó» y ya se puede decir «No ha llegado nadie»
  soloNoLlego?: boolean; noEntregado?: boolean }; // A-1 · solo en Mercados y Tiendas: por qué se ofrecen esos motivos
export type Momento = "media" | "noatendio" | "sifui" /* S-104 */ | "dada" | "sindar" | "aun";
/* Profesionales, desde que pasó la consulta: la consulta ya se dio aunque el caso siga abierto. Antes de contratar no hay plazo ni papeles que reclamar (PRO_ANTES). */
const PRO_EN_CURSO = `(o.kind = 'appointment' and o.status = 'confirmed' and o.status_detail in ('consulted', 'quote', 'hired') and b.category_id = 'NEG-PRO')`;
/* Un trámite contratado que ya terminó: la multa o el rechazo llega meses después, así que su Ayuda sigue abierta (Configuración · pro_ayuda_meses). Una consulta sola o una cita de una vez, 7 días. */
const PRO_TERMINADO = `(o.kind = 'appointment' and o.status = 'done' and o.status_detail in ('done', 'sinterminar') and b.category_id = 'NEG-PRO' and not ${ES_UNA_SQL("o")})`;
/* El momento de la cita para pedir ayuda, y hasta cuándo se puede. Una sola cuenta para la vista y para pedirla. Con alias o y b (el negocio). */
const ESTADO_SQL = `case when ${BOL_PAGADA} then 'done' when o.kind = 'tickets' then 'aun' when ${VIS_PASO} then 'done' when ${PUEDE_SIFUI} then 'sifui' when o.status_detail = 'noshow' then 'noshow' when ${PRO_EN_CURSO} then 'done'
                             when o.kind = 'enrollment' and o.status = 'confirmed' and o.status_detail in ('started', 'cancel_req') then 'done' when ${VIAJE_EN_MARCHA} then 'done' when ${RECLAMO_EN_CASA} then 'noatendio' when ${CITA_A_MEDIAS} then 'media' when ${PUEDE_NO_ATENDIDA} then 'noatendio' else o.status end`;
const RECIENTE_SQL = `case when o.kind = 'tickets' then ${BOL_RECIENTE} else coalesce(o.done_at, o.updated_at) > now() - interval '7 days' or (${PRO_TERMINADO} and coalesce(o.done_at, o.updated_at) > now() - make_interval(months => ${cfgSql("pro_ayuda_meses")})) or ${PRO_EN_CURSO} or ${CITA_A_MEDIAS} or ${PUEDE_NO_ATENDIDA} or ${VIAJE_EN_MARCHA}
              or (o.kind = 'enrollment' and o.status = 'confirmed' and o.status_detail in ('started', 'cancel_req')) end`;
/* 24 dic (S-88) · Una visita de un plan que no se dio: no lleva depósito propio, pero el mes ya la pagó. Se puede reclamar igual, 7 días. */
export const DE_PLAN_SQL = `coalesce(o.kind = 'appointment' and o.details ? 'plan' and (o.status_detail = 'noshow' or o.status = 'cancelled' and o.cancel_reason in ('negocio', 'no_llego', 'lic_vencida') or o.status = 'expired'), false)`;
/* La cita ya terminó (dada, cancelada o cerrada sin marcar) y la solicitud es de antes: se puede ampliar una vez. Las que ya devolvieron todo por esto mismo, no (cita-razones › sinAyuda), ni el viaje que se canceló devolviendo todo.
   23 dic (TR-1) · También el viaje: la caja que preguntaste en camino puede llegar dañada. */
/* 31 dic · La que pasó a «No ha llegado nadie» y siguió: el cambio no gastó su ampliación. */
const PASO_A_NADIE = `(h.reason = 'noatendio' and coalesce(h.first_version ? 'por', false))`;
const AMPLIABLE_SQL = `((o.kind in ('appointment', 'trip') and (h.widened_at is null and h.status = 'resolved' and o.status = 'confirmed' and o.status_detail = 'hired'
    or (h.widened_at is null or ${PASO_A_NADIE}) and h.created_at < coalesce(o.done_at, o.cancelled_at)
    or (h.widened_at is null or ${PASO_A_NADIE}) and o.status = 'expired' and h.created_at < (select max(e.at) from operation_events e where e.operation_id = o.id and e.kind = 'expired')) and coalesce(o.cancel_reason, '') not in ${SIN_AYUDA_SQL} and not (o.kind = 'trip' and coalesce(o.cancel_reason, '') in ('no_llego', 'negocio', 'salida', 'sin_servicio', 'equipo')))
    or (o.kind = 'party' and o.status = 'done' and h.reason = 'nollego' and h.status = 'resolved' and h.widened_at is null and h.created_at < o.done_at))`; // la fiesta que sí se dio: el caso de ese día no gasta su ayuda (Seguridad · S-140)
/* Sin contrato no hay trámite que no hicieran ni fecha que se pasara. */
const PRO_SIN_CONTRATO = new Set(["consulted", "quote", "nohire", "sintotal"]), PRO_ANTES: MotivoCita[] = ["cobro", "ley", "contesta", "trato", "otro"];
/* 31 dic · En «Llegó» y sin nadie en la puerta: «No ha llegado nadie» (motivo noatendio) va primero; lo demás de una visita en marcha sigue ahí. */
const motivosDe = (r: RubroAyuda, m: Momento, detalle: string | null, nadie = false): MotivoCita[] => nadie && m === "media" ? ["noatendio", ...motivosDe(r, m, detalle)] : m === "noatendio" ? ["noatendio"] : m === "sifui" ? ["sifui"] : m === "media" ? (detalle === "road" ? EN_CAMINO : A_MEDIAS[r] ?? []) : m === "dada" ? (r === "pro" && PRO_SIN_CONTRATO.has(detalle ?? "") ? PRO_ANTES : MOTIVOS[r]) : m === "sindar" ? [...SIN_CITA] : [];
/* 24 dic · El negocio marcó que no pudo entrar aunque el cliente avisó que no estaría (lib/no-pude-entrar.ts): su respuesta va directa al equipo. */
const NO_ENTRO = `(o.status_detail = 'noshow' and o.details ? 'ausencia')`;
export async function ayudaDeCita(userId: string, numero: string): Promise<CitaAyudaVista | null> {
  if (!NUM.test(numero)) return null;
  await escalarVencidas();
  const o = (await db().query<{ tz: string; tzYo: string; id: string; biz: string; status: string; reciente: boolean; cat: string; detalle: string | null; una: boolean; caso: boolean; plan: boolean; repuesta: boolean; dada: boolean; nadie: boolean }>(
    `select o.id::text, (select timezone from cities where id = o.city_id) as tz, zona_persona(o.user_id) as "tzYo", ${PUEDE_NADIE_LLEGO} as nadie, ${ES_UNA_SQL("o")} as una, coalesce(${PRO_TERMINADO}, false) as caso, o.business_id as biz, ${ESTADO_SQL} as status, ${RECIENTE_SQL} as reciente, o.details ? 'repuesta' as repuesta, ${DADA_DE_PLAN_SQL} as dada, ${DE_PLAN_SQL} as plan, b.category_id as cat, o.status_detail as detalle
       from operations o join businesses b on b.id = o.business_id where o.number = $1 and o.user_id = $2 and o.kind in ('appointment', 'market_order', 'hold', 'party', 'trip', 'night', 'enrollment', 'visit', 'tickets', 'private_event')`, [numero, userId])).rows[0];
  if (!o) return null;
  const a = (await db().query<FilaA & { ampliable: boolean }>(`select ${COLS}, coalesce(${AMPLIABLE_SQL}, false) as ampliable from help_requests h join operations o on o.id = h.operation_id where h.operation_id = $1::bigint and h.user_id = $2`, [o.id, userId])).rows[0];
  const rubro = rubroDe(o.cat, numero);
  // 4if · Iglesias, Bienes Raíces y Autos: nada se cobró en la app (no se busca un pago que devolver).
  const mes = o.dada ? await mirarPagoDeVisita(o.id) : null;
  const p = SIN_DINERO.has(rubro) ? null : await depositoDe(o.id, { usuario: userId }, pagoQueVuelve(mes)), hecho = o.status === "done";
  const conDep = !!p && p.status !== "failed";
  // Terminada: hasta 7 días. Sin darse: solo si hubo depósito (para reclamarlo), también hasta 7 días.
  const abierta = o.status === "media" || o.status === "noatendio" || o.status === "sifui";
  // BEL-9 · Marcada «No llegó», se puede pedir ayuda con o sin depósito.
  const falto = o.status === "noshow";
  const motivo = !o.reciente ? "tarde" : hecho || abierta || falto ? null : ["cancelled", "expired", "declined"].includes(o.status) && (conDep || o.plan) ? null : "aun";
  // A-1 · Un pedido con envío que no llega, o que el negocio cerró sin entregarlo, también tiene su ayuda (con pago en la app o en efectivo).
  const en = await entregaDeCompra(db(), numero, o.id), sinEntregar = !!en && (en.sinLlegar || en.noEntregado);
  // Salud y Pro no tienen depósito: si no se dio la cita, no hay nada que reclamar aquí.
  const motivo2 = sinEntregar ? null : en?.cerrado ? "tarde" : (PRIVADA(rubro) || SIN_DINERO.has(rubro)) && !hecho && !abierta && !falto && !motivo ? "aun" : motivo;
  const momento: Momento = motivo2 ? "aun" : hecho ? "dada" : abierta ? (o.status as "media" | "noatendio" | "sifui") : "sindar";
  const garantia = a && hecho && (rubro === "auto" || rubro === "hogar") && a.wants === "reponer" && (a.decision === "ok" || a.closedBy === "admin") && ["answered", "resolved"].includes(a.status)
    ? (await db().query<GarantiaAyuda>( // la de un plan la pone el servidor, también si la decidió el equipo: aquí solo se dice su fecha
        `select o.business_id as negocio, h.number as num, (select w.number from operations w where w.id = h.warranty_op_id and not garantia_perdida(w.id)) as usada, true as plan,
                (select (w.scheduled_at at time zone ci.timezone)::date::text from operations w join cities ci on ci.id = w.city_id where w.id = h.warranty_op_id and w.status in ('pending', 'confirmed', 'change_proposed')) as dia
           from help_requests h join operations o on o.id = h.operation_id where h.id = $1::bigint and ${DA_GARANTIA_SQL} and ${DADA_DE_PLAN_SQL}`, [a.id])).rows[0]
      ?? (await db().query<GarantiaAyuda>(
        `select o.business_id as negocio, h.number as num, (select w.number from operations w where w.id = h.warranty_op_id and not garantia_perdida(w.id)) as usada, false as plan, null as dia
           from help_requests h join operations o on o.id = h.operation_id where h.id = $1::bigint and h.closed_by is distinct from 'admin'`, [a.id])).rows[0] ?? null : null; // lo que decidió el equipo cierra la visita
  // 24 dic · Si el negocio ya no la puede recibir, se dice por qué y se ofrece la revisión, en vez de un botón que no lleva a nada. La de un plan la pone el servidor y dice lo suyo.
  if (garantia && !garantia.usada && !garantia.plan) garantia.no = await (await import("./visita-garantia")).garantiaSinSalida(userId, garantia.num);
  if (garantia?.dia) garantia.diaL = (await import("./planes")).diaLargo(garantia.dia);
  const { ampliable, ...sola } = a ?? { ampliable: false };
  const pideRevision = !!mes && a?.status === "answered" && a.decision === "ok" && a.wants === "devolver" && !(await salioAlgo(a.id, !!a.ampliada));
  return conGarantia({ tz: o.tz, tzYo: o.tzYo, rubro, mes: mesParaVer(mes), pideRevision, plan: o.plan && !conDep ? { nadie: o.detalle === "noshow", repuesta: o.repuesta } : null, puede: !motivo2 && !a, hecho, motivo, momento, motivos: en ? hecho || sinEntregar ? motivosCompra(rubro, en) : MOTIVOS[rubro].filter((m) => SIN_CITA.has(m)) : motivosDe(rubro, momento, o.detalle, o.nadie).filter((m) => m !== "dep" || !falto || conDep), ampliar: !motivo2 && ampliable, espera: await valor("cita_noatendio_min"), a: a ? fila(sola as FilaA) : null, depPagado: p && ["captured", "partially_refunded", "refunded"].includes(p.status) ? p.amount : 0, devolvible: devolvible(p), banco: bancoDice(p), tarjeta: tarjetaL(p), garantia,
    plazoH: a && !ampliable ? a.plazoH : await horasAyudaAhora(o.biz), ...(o.nadie && a?.reason !== "noatendio" && !a?.ampliada ? { nadie: true as const } : {}), ...(o.una ? { una: true } : {}), ...(o.caso ? { meses: await valor("pro_ayuda_meses") } : {}), ...(en ? { soloNoLlego: en.sinLlegar, noEntregado: en.noEntregado } : {}) }, o.id, userId, o.reciente); // HGR-4 · la garantía viva abre el reclamo
}

export type AyudaCitaIn = { reason: string; wants?: string; body?: string; amount?: string | number | null; fotos?: string[] };
export async function pedirAyudaCita(userId: string, numero: string, p: AyudaCitaIn): Promise<ResC> {
  if (!NUM.test(numero)) return no("Esa cita no existe.", "That booking does not exist.");
  // 11 dic (QA6) · El monto que pide la persona, estricto (lib/dinero-comun): «-5», «0», «5.001» o texto no (antes «-5» se leía 5). Guardián dineroEntradaEstricta.
  const monto = p?.amount == null || String(p.amount).trim() === "" ? null : leerDinero(p.amount, LIM_NUM.ayuda);
  if (monto && !monto.ok) return no(monto.msg.es, monto.msg.en);
  const cents = monto?.ok ? centavosDeTexto(p.amount) : null;
  const reason = String(p?.reason ?? "") as MotivoCita;
  // «Que me lo repongan / Cambiarlo» solo cabe si algo faltó, no estaba fresco, la talla o el cambio.
  const cat = (await db().query<{ cat: string }>(`select b.category_id as cat from operations o join businesses b on b.id = o.business_id where o.number = $1`, [numero])).rows[0]?.cat ?? "";
  const rubro = rubroDe(cat, numero);
  if (!MOTIVOS[rubro].includes(reason) && !(A_MEDIAS[rubro] ?? []).includes(reason) && !(reason === "win" && rubro === "auto") && reason !== "noatendio" && reason !== "sifui" && !(reason === "nollego" && rubro === "hogar") && !(COMPRA(numero) && SIN_ENTREGAR.includes(reason))) return no("Elige qué pasó.", "Pick what happened.");
  const body = tapar(String(p?.body ?? "").trim().slice(0, 500)).texto.slice(0, 500) || "";
  const CUENTA = () => no("Cuéntanos qué pasó (15 letras o más).", "Tell us what happened (15+ characters).");
  if (body.length < 15 && reason !== "sifui" && reason !== "noatendio") return CUENTA(); // «No ha llegado nadie» vale sin explicar nada; «No me atendieron», abajo, no
  const q = (QUIERE[rubro].includes(String(p?.wants) as QuiereCita) ? String(p.wants) : QUIERE[rubro][0]) as QuiereCita;
  const fotos = Array.isArray(p?.fotos) ? [...new Set(p.fotos.map(String).filter((x) => UUID.test(x)))] : [];
  if (fotos.length > 4) return no("Hasta 4 fotos.", "Up to 4 photos.");
  if (conFoto(reason, rubro) && !fotos.length) return no(rubro === "noche" ? "Agrega la foto del recibo o de la pantalla con el cover publicado." : "Agrega una foto.", rubro === "noche" ? "Add a photo of the receipt or of the screen with the posted cover." : "Add a photo.");
  let pausado: string | null = null, hnum = "", revisa = false, nadieHoy = false, alEquipo = directo(reason, rubro);
  const guardar = () => tx(async (c): Promise<ResC> => {
    await ponerAcceso(c, { usuario: userId });
    const o = (await c.query<{ id: string; business_id: string; city_id: string; status: string; ok: boolean; caso: boolean; dep: boolean; detalle: string | null; plan: boolean; aus: boolean; casa: boolean; nadie: boolean }>(
      `select o.id::text, ${PUEDE_NADIE_LLEGO} as nadie, o.business_id, o.city_id, coalesce(${PRO_TERMINADO}, false) as caso, ${ESTADO_SQL} as status, ${RECIENTE_SQL} as ok, ${DE_PLAN_SQL} as plan, ${NO_ENTRO} as aus, ${A_DOMICILIO} as casa, o.status_detail as detalle,
              exists (select 1 from payments p where p.operation_id = o.id and (p.kind = 'deposit' or (p.kind = 'full' and (o.kind in ('trip', 'tickets') or o.mayoreo and o.cancel_reason = 'no_recogido'))) and p.status <> 'failed') as dep
         from operations o join businesses b on b.id = o.business_id where o.number = $1 and o.user_id = $2 and o.kind in ('appointment', 'market_order', 'hold', 'party', 'trip', 'night', 'enrollment', 'visit', 'tickets', 'private_event') for update of o`, [numero, userId])).rows[0];
    if (!o) return no("Esa cita no existe.", "That booking does not exist.");
    // A-1 · Con la operación ya bloqueada: contra «No se pudo entregar» o «Entregado», la ayuda mira cómo quedó.
    const en = await entregaDeCompra(c, numero, o.id), sinEntregar = !!en && (en.sinLlegar || en.noEntregado);
    if (en && (sinEntregar || o.status === "done")) {
      if (!motivosCompra(rubro, en).includes(reason)) return en.sinLlegar ? no("Este pedido todavía no consta como entregado: por ahora solo puedes decir «No me llegó».", "This order is not marked as delivered yet: for now you can only say “It never arrived”.")
        : en.noEntregado ? no("Este pedido no se entregó: elige «No me llegó», el pago u otro problema.", "This order was not delivered: choose “It never arrived”, the payment or another issue.") : no("Elige qué pasó.", "Pick what happened.");
      if (sinEntregar && q === "corr") return no("Este pedido no consta como entregado: pide que te devuelvan el dinero.", "This order is not marked as delivered: ask for your money back.");
    }
    // HGR-4 · Pasados los 7 días, solo la garantía viva (lib/garantia-reclamo).
    const gar = await garantiaAlPedir(c, { opId: o.id, userId, reciente: o.ok, rubro, reason, wants: Q2W[q], cents });
    if (gar.no) return { ok: false, msg: gar.no };
    if (gar.abre) o.ok = true;
    if (!o.ok && o.caso) { const m = await valor("pro_ayuda_meses"); return no(`La ayuda con un trámite se pide hasta ${m} meses después de que terminó.`, `Help with a case can be asked up to ${m} months after it ended.`); }
    if ((!o.ok && !sinEntregar) || (en?.cerrado && !en.noEntregado)) return no(rubro === "evt" ? "La ayuda con una orden de boletos se pide hasta 7 días después del evento." : "La ayuda con una cita se pide hasta 7 días después.", rubro === "evt" ? "Help with a ticket order can be asked up to 7 days after the event." : "Booking help can be asked up to 7 days after.");
    if (reason === "noatendio" && o.status !== "noatendio" && !o.nadie && o.casa) { const m = await valor("nadie_llego_min"); return no(`«No ha llegado nadie» se puede decir ${m} minutos después de que el negocio marca que llegó, si no te ha mandado un estimado.`, `You can say “Nobody has come” ${m} minutes after the business marks it arrived, if it has not sent you an estimate.`); }
    if (reason === "noatendio" && o.status !== "noatendio" && !o.nadie) { const m = await valor("cita_noatendio_min"); return no(`«No me atendieron» se puede decir ${m} minutos después de tu hora, si el negocio no ha empezado tu cita.`, `You can say “They did not see me” ${m} minutes after your time, if the business has not started your booking.`); }
    if (reason === "sifui" && o.status !== "sifui") return no("Ya pasó el tiempo para contestar. Puedes pedir ayuda y contarnos qué pasó.", "The time to answer has passed. You can ask for help and tell us what happened.");
    if (reason === "noatendio" && !o.nadie && body.length < 15) return CUENTA();
    const cuenta = body || (reason === "noatendio" ? "No ha llegado nadie." : reason !== "sifui" ? "" : o.aus ? "No fue así." : o.casa ? "Sí estuve." : "Sí fui a mi cita."); // vale sin explicar nada
    const abierta = o.status === "media" || o.status === "noatendio" || o.status === "sifui";
    if (abierta && !motivosDe(rubro, o.status as Momento, o.detalle, o.nadie).includes(reason)) return no("Tu cita sigue abierta: elige uno de los motivos de este momento.", "Your booking is still open: pick one of the reasons for this moment.");
    const dada = o.status === "done", sinDar = o.status === "noshow" || (["cancelled", "expired", "declined"].includes(o.status) && (o.dep || o.plan));
    if (dada && !en && !motivosDe(rubro, "dada", o.detalle).includes(reason)) return no("Elige qué pasó.", "Pick what happened.");
    if (!abierta && !dada && !sinDar && !sinEntregar) return no("La ayuda se pide cuando la cita ya pasó.", "Help can be asked once the booking is over.");
    // 24 dic (S-88) · «Sí estaba en casa»: solo de la visita de un plan que el negocio cerró como «No había nadie».
    const estaba = reason === "nollego" && rubro === "hogar";
    if (estaba && !(o.plan && o.detalle === "noshow")) return no("Elige qué pasó.", "Pick what happened.");
    if (o.status === "noshow" && reason === "dep" && !o.dep) return no("Esta cita no tenía depósito: elige otra cosa y cuéntanos.", "This booking had no deposit: pick something else and tell us.");
    if (!abierta && !dada && !sinEntregar && !estaba && !SIN_CITA.has(reason)) return no("Esta cita no se dio: solo puedes preguntar por el depósito u otra cosa.", "This booking did not happen: you can only ask about the deposit or something else.");
    // 24 dic (S-88) · La paga la mensualidad, no esta visita: aquí no hay un cobro que devolver. Se pide otra visita o se avisa; si no se arreglan, decide To'Latino.
    if (o.plan && !o.dep && Q2W[q] === "devolver") return no("Esta visita la paga tu plan: pide que vuelvan sin cargo o solo avisa. Si no se arreglan, To'Latino lo revisa.", "Your plan pays for this visit: ask them to come back at no charge or just let them know. If you cannot settle it, To'Latino reviews it.");
    // 9t · el tope sale de Configuración (ayuda_tope_dia, 0182), leído en la misma consulta que cuenta.
    const { n, tope } = (await c.query<{ n: number; tope: number }>(`select count(*)::int as n, ${cfgSql("ayuda_tope_dia")} as tope from help_requests where user_id = $1 and created_at > now() - interval '1 day'`, [userId])).rows[0]!;
    // Un reporte de seguridad («Manejo inseguro») nunca se frena por el límite del día.
    // 24 dic · Ni contestar «Sí fui» o «Sí estuve» dentro de su plazo: es una sola por cita, y sin ella el depósito se queda con el negocio.
    if (reason !== "sifui") if (n >= tope && !directo(reason, rubro)) return no("Abriste muchas solicitudes hoy. Prueba mañana.", "You opened many requests today. Try tomorrow.");
    // «No me atendieron» pide lo pagado, entero: no lleva monto. Lo demás, lo que eligió.
    const noAt = reason === "noatendio" || reason === "sifui", pide = noAt ? (o.dep ? "devolver" : "avisar") : Q2W[q], monto = noAt ? null : cents;
    const h = (await c.query<{ id: string; number: string; revisa?: boolean }>(
      `insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, amount_cents)
       values ('H-' || nextval('help_request_number_seq'), $1, $2, $3, $4, $5, $6, $7, $8) on conflict (operation_id) do nothing returning id::text, number`,
      [o.id, o.business_id, o.city_id, userId, reason, pide, cuenta, monto])).rows[0] ?? (reason === "noatendio" && o.nadie ? await pasarANadie(c, o.id, userId, { wants: pide, body: cuenta }) : abierta && reason !== "sifui" ? undefined : await ampliar(c, o.id, userId, { reason, wants: pide, body: cuenta, cents: monto })
        ?? (gar.otraVez ? await reclamarOtraVez(c, o.id, userId, { reason, wants: pide, body: cuenta }) : undefined));
    if (!h) return no("Ya tienes una solicitud para esta cita.", "You already have a request for this booking.");
    hnum = h.number; revisa = !!h.revisa; nadieHoy = reason === "noatendio" && o.nadie;
    // 4ne: «No respetaron la mesa / la lista» cuenta para la cola «Mesas no respetadas».
    if (rubro === "noche" && (reason === "mesa" || reason === "lista")) await (await import("./noche-vigilar")).vigilarNoche(c, o.business_id, "mesa");
    alEquipo ||= o.aus;
    if (alEquipo) {
      await c.query(`update help_requests set status = 'escalated', escalated_at = now(), escalated_by = 'system', updated_at = now() where id = $1::bigint`, [h.id]);
      await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) select ${COLA_AYUDA_SQL}, 'help_request', $1, $2, $3, 'alta' on conflict do nothing`, [h.id, o.business_id, o.city_id]);
      // 4if · Posible estafa: lo ofrecido (la propiedad, el carro o «Pedir fecha») queda en pausa mientras To'Latino revisa.
      if (esEstafa(reason, rubro)) pausado = await pausarPorAyuda(c, { id: h.id, number: h.number, business_id: o.business_id, city_id: o.city_id, user_id: userId }, { kind: "user", id: userId });
    }
    await pasarLoDeAntes(c, o.business_id, o.id); // después de lo urgente: un caso con prioridad alta la conserva
    if (fotos.length) {
      // Salud y Pro: solo fotos privadas de la ayuda (privado/a/, con su ruta, su vidrio roto y su borrado a los 90 días): una pública con una factura
      // médica no entra, ni una privada de otra ruta (F3: las de destino «privado» de /api/medios también son private).
      const ok = await c.query(`update media set owner_kind = 'help', owner_id = $1, sort = array_position($3::uuid[], id)
                                 where id = any($3::uuid[]) and uploaded_by = $2 and owner_kind = 'user' and status = 'visible' and ($4::boolean = false or (private and url like 'privado/a/%'))`, [h.id, userId, fotos, PRIVADA(rubro)]);
      if (ok.rowCount !== fotos.length) throw new FotoPerdida();
    }
    return { ok: true, numero: h.number };
  });
  // S-141 · Si se cruza con una devolución que se está cerrando y la base tumba esta, se intenta otra vez y se ve cómo quedó.
  const r = await guardar().catch((e) => { if ((e as { code?: string })?.code !== "40P01") throw e; return guardar(); }).catch((e) => { if (e instanceof FotoPerdida) return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again."); throw e; });
  if (r.ok) {
    // 6d · Boletos: el pago es de To'Latino; el organizador lo ve en su panel (sin aviso: no tiene que hacer nada).
    if (rubro !== "evt" && !esReservada(reason, rubro)) await avisarAyudaCita(numero, nadieHoy ? (revisa ? "biz_help_nadie_rev" : "biz_help_nadie") : revisa ? "biz_help_rev" : "biz_help_cita");
    if (alEquipo) {
      const { avisar, avisarNegocio } = await import("./avisos");
      await avisar(userId, "help_directo", { num: hnum }, { href: hrefAyuda(numero), ref: ["help", hnum] });
      const biz = (await db().query<{ biz: string }>(`select business_id as biz from operations where number = $1`, [numero])).rows[0]?.biz;
      if (esEstafa(reason, rubro) && biz) await (await import("./visitas-inm")).avisarRetiradas(biz).catch(() => undefined); // S-40 · si falla, lo manda el barrido
      if (pausado != null && biz) await avisarNegocio(biz, "biz_help_pausa", { item: `«${pausado}»` }, { href: `/panel/${biz}/hoy`, ref: ["business", biz] });
    }
    // «No tenían licencia» (Niños) también abre la cola Licencias, como «ley» de Profesionales.
    if (reason === "ley" || reason === "lic") await marcarLicencia(numero).catch(() => undefined);
  }
  return r;
}
class FotoPerdida extends Error {}

/* 22 dic (S4) · La ayuda que se abrió antes de terminar la cita no gasta la única: después se amplía una vez, con la cita bloqueada por quien llama. Cómo estaba queda en
   first_version (con sus fotos y lo que respondieron). Vuelve al negocio y su plazo cuenta de nuevo; si ya la tenía To'Latino, sigue con To'Latino, que ve las dos. Lo acordado a media
   cita (agreed_*) y lo ya devuelto no se tocan. Sin fila: no se puede ampliar. */
const ANTES_JSON = `jsonb_build_object('at', ${ISO("h.created_at")}, 'reason', h.reason, 'wants', h.wants, 'body', coalesce(h.body, ''), 'amount', h.amount_cents, 'status', h.status,
              'decision', h.decision, 'offer', h.offer_cents, 'reply', h.reply, 'replyAt', ${ISO("h.reply_at")}, 'resolution', h.resolution, 'resolvedAt', ${ISO("h.resolved_at")}, 'closedBy', h.closed_by, 'refunded', h.refunded_cents,
              'fotos', coalesce((select jsonb_agg(m.id::text order by m.sort) from media m where m.owner_kind = 'help' and m.owner_id = h.id::text), '[]'::jsonb))`;
const SIN_RESPUESTA = "decision = null, offer_cents = null, reply = null, reply_at = null, reply_by = null, resolution = null, resolved_at = null, resolved_by = null, closed_by = null";
async function ampliar(c: PoolClient, opId: string, userId: string, x: { reason: MotivoCita; wants: string; body: string; cents: number | null }): Promise<{ id: string; number: string; revisa: boolean } | undefined> {
  return (await c.query<{ id: string; number: string; revisa: boolean }>(
    `update help_requests h set widened_at = now(), first_version = ${ANTES_JSON} || case when h.first_version is null then '{}'::jsonb else jsonb_build_object('previa', h.first_version - 'por') end,
            reason = $3, wants = $4, body = $5, amount_cents = $6, status = case when h.status = 'escalated' then 'escalated' else 'open' end,
            escalated_at = case when h.status = 'escalated' then h.escalated_at end, escalated_by = case when h.status = 'escalated' then h.escalated_by end,
            ${SIN_RESPUESTA}, updated_at = now()
       from operations o where o.id = $1::bigint and h.operation_id = o.id and h.user_id = $2 and ${AMPLIABLE_SQL}
     returning h.id::text, h.number, h.status = 'escalated' as revisa`, [opId, userId, x.reason, x.wants, x.body, x.cents])).rows[0];
}
/* 31 dic · «No ha llegado nadie» cuando esa visita ya tenía otra Ayuda (se pidió, por ejemplo, con el negocio en camino): pasa a ser este reclamo, con lo de antes guardado en first_version. Lo que ya
   tenía el equipo sigue con el equipo, y su caso ofrece cancelar. `por` guarda lo que solo sirve para devolverla como estaba si la persona dice «Ya llegaron» (citas-no-atendida); no sale a ninguna pantalla. Lo acordado (agreed_*) no se toca: si la visita se cancela, se cancela con ella. */
async function pasarANadie(c: PoolClient, opId: string, userId: string, x: { wants: string; body: string }) {
  return (await c.query<{ id: string; number: string; revisa: boolean }>(
    `update help_requests h set widened_at = now(), first_version = ${ANTES_JSON} || jsonb_build_object('por', jsonb_build_object('reply', h.reply_by, 'resolved', h.resolved_by, 'escalado', h.escalated_at, 'escalado_por', h.escalated_by)), reason = 'noatendio', wants = $3, body = $4, amount_cents = null, status = case when h.status = 'escalated' then 'escalated' else 'open' end,
            escalated_at = case when h.status = 'escalated' then h.escalated_at end, escalated_by = case when h.status = 'escalated' then h.escalated_by end, ${SIN_RESPUESTA}, updated_at = now()
       from operations o where o.id = $1::bigint and h.operation_id = o.id and h.user_id = $2 and h.reason <> 'noatendio' and h.widened_at is null and ${PUEDE_NADIE_LLEGO}
     returning h.id::text, h.number, h.status = 'escalated' as revisa`, [opId, userId, x.wants, x.body])).rows[0];
}
/* Lo que salió y lo que va en camino de la segunda vuelta (su llave), del libro. */
const libroAmpliada = async (negocio: string, opId: string, id: string) => (await qAcceso<{ salio: number; va: number }>({ negocio },
  `select coalesce(sum(r.amount_cents) filter (where r.status = 'done' or r.manual_at is not null), 0)::int as salio, coalesce(sum(r.amount_cents) filter (where r.status = 'pending' and r.manual_at is null), 0)::int as va
     from refunds r join payments p on p.id = r.payment_id where (p.operation_id = $1::bigint or p.kind = 'plan') and r.idem_key like $2`, [opId, `ayb-v${id}-p%`])).rows[0]!;

/* La persona responde a lo que dijo el negocio: «Entendido» (aceptó), aceptar la propuesta (se devuelve lo propuesto)
   o pedir que To'Latino revise (no pudo, o no le sirve la propuesta).
   4if · Sin dinero en la app (Iglesias, Bienes Raíces, Autos): si el negocio aceptó devolver (o la persona acepta lo que propone), lo devuelve
   el negocio FUERA de la app y la persona confirma «Me lo devolvieron» (devuelto) o dice que no (nodevuelto → To'Latino decide). Nunca
   pasa por devolverPago: no hay nada cobrado en la app que devolver. */
class NoCabe extends Error { constructor(readonly m: Bi) { super("no_cabe"); } }
export type AccionAyuda = "entendido" | "aceptar" | "revisar" | "devuelto" | "nodevuelto" | "llegaron" /* 31 dic · retira «No ha llegado nadie» */;
export async function citaAyudaCliente(userId: string, numero: string, accion: AccionAyuda, clave: string): Promise<ResC> {
  if (!NUM.test(numero)) return no("Esa cita no existe.", "That booking does not exist.");
  const h = (await db().query<{ id: string; op: string; status: string; decision: string | null; offer: number | null; reply_by: string | null; business_id: string; city_id: string; cat: string; wants: string; fuera: string | null; etapa: Etapa; ampliada: boolean; caida: boolean; antes: boolean; dada: boolean; motivo: string; deHoy: boolean }>(
    `select h.id::text, h.reason as motivo, h.operation_id::text as op, h.status, h.decision, h.offer_cents as offer, h.reply_by::text, h.business_id, h.city_id, b.category_id as cat, h.wants, h.outside_refund as fuera, ${ETAPA_SQL} as etapa,
            h.widened_at is not null as ampliada, ${AYUDA_DE_HOY()} as "deHoy", coalesce(o.kind = 'appointment' and (o.status = 'cancelled' or o.status_detail = 'noshow') and h.reply_at < coalesce(o.done_at, o.cancelled_at), false) as caida,
            coalesce(o.kind = 'appointment' and o.details->>'rubro' in ('auto', 'hogar') and o.status = 'done' and o.status_detail = 'done' and h.reply_at < o.done_at and h.agreed_state is null, false) as antes, ${DADA_DE_PLAN_SQL} as dada
       from help_requests h join operations o on o.id = h.operation_id join businesses b on b.id = h.business_id
      where o.number = $1 and o.kind in ('appointment', 'market_order', 'hold', 'party', 'trip', 'night', 'enrollment', 'visit', 'tickets', 'private_event') and h.user_id = $2`, [numero, userId])).rows[0];
  if (!h) return no("Esa solicitud no existe.", "That request does not exist.");
  const cambio = () => no("Esta solicitud ya cambió. Actualiza la pantalla.", "This request already changed. Refresh the screen.");
  const sinDinero = SIN_DINERO.has(rubroDe(h.cat, numero));
  // 24 dic · «Que vuelva sin cargo» aceptado y el negocio ya no puede recibir esa visita: To'Latino lo revisa, aunque la persona ya hubiera dicho «Entendido». Mientras se pueda reservar, no.
  if (accion === "revisar" && h.decision === "ok" && h.wants === "reponer" && ["answered", "resolved"].includes(h.status)) {
    const num = (await db().query<{ n: string }>(`select h.number as n from help_requests h join operations o on o.id = h.operation_id where h.id = $1::bigint and o.details->>'rubro' in ('auto', 'hogar') and o.status = 'done' and (h.warranty_op_id is null or garantia_perdida(h.warranty_op_id)) and h.closed_by is distinct from 'admin'`, [h.id])).rows[0]?.n;
    if (!num || !(await (await import("./visita-garantia")).garantiaSinSalida(userId, num))) return cambio();
    return escalar(h, numero);
  }
  if (accion === "llegaron") return h.motivo === "noatendio" && (await (await import("./citas-no-atendida")).yaLlegaron(h.op, h.business_id, userId)) ? { ok: true, mensaje: { es: "Listo. Tu visita sigue y ya se lo dijimos al negocio.", en: "Done. Your visit goes on and we told the business." } } : cambio();
  if (h.status !== "answered") return cambio();
  if (accion === "devuelto" || accion === "nodevuelto") {
    if (!sinDinero || h.fuera !== "pending") return cambio();
    if (accion === "devuelto") {
      const r = await db().query(`update help_requests set status = 'resolved', closed_by = 'user', outside_refund = 'confirmed', outside_at = now(), resolved_at = now(), updated_at = now() where id = $1::bigint and status = 'answered' and outside_refund = 'pending'`, [h.id]);
      if (!r.rowCount) return cambio();
      await avisarAyudaCita(numero, "biz_help_devuelto");
      return { ok: true };
    }
    const ok = await tx(async (c) => {
      const u = await c.query(`update help_requests set status = 'escalated', outside_refund = 'denied', outside_at = now(), escalated_at = now(), escalated_by = 'user', updated_at = now() where id = $1::bigint and status = 'answered' and outside_refund = 'pending'`, [h.id]);
      if (!u.rowCount) return false;
      await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) select ${COLA_AYUDA_SQL}, 'help_request', $1, $2, $3, 'alta' on conflict do nothing`, [h.id, h.business_id, h.city_id]);
      return true;
    });
    if (!ok) return cambio();
    await avisarAyudaCita(numero, "biz_help_rev");
    return { ok: true };
  }
  if (accion === "entendido") {
    if (h.decision !== "ok" || h.fuera === "pending") return cambio();
    const r = await db().query(`update help_requests set status = 'resolved', closed_by = 'user', resolved_at = now(), updated_at = now() where id = $1::bigint and status = 'answered'`, [h.id]);
    return r.rowCount ? { ok: true } : cambio();
  }
  if (accion === "aceptar") {
    if (h.decision !== "alt") return cambio();
    if (!/^[0-9a-f-]{36}$/.test(String(clave ?? ""))) return no("Prueba de nuevo.", "Try again.");
    if (sinDinero) {
      if (!h.deHoy && h.offer && h.offer > 0) return NO_ESTA;
      // Acepta lo que propone el negocio: si es dinero, lo devuelve el negocio fuera de la app y la persona luego confirma «Me lo devolvieron».
      const fuera = h.offer && h.offer > 0;
      const r = await db().query(fuera ? `update help_requests set outside_refund = 'pending', updated_at = now() where id = $1::bigint and status = 'answered' and outside_refund is null`
        : `update help_requests set status = 'resolved', closed_by = 'user', resolved_at = now(), updated_at = now() where id = $1::bigint and status = 'answered'`, [h.id]);
      return r.rowCount ? { ok: true, mensaje: fuera ? { es: `Listo. ${money(h.offer!)} te lo devuelve el negocio directamente; cuando lo tengas, confirma «Me lo devolvieron».`, en: `Done. The business refunds you ${money(h.offer!)} directly; once you have it, confirm «They refunded me».` } : undefined } : cambio();
    }
    // 22 dic (S4) · Con la cita en marcha no se devuelve nada: queda acordada (con el candado de la cita) y se aplica al cerrar. Si se cerró en este momento, que vuelva a mirar.
    if (h.etapa !== "fuera") {
      if (!h.deHoy) return NO_ESTA; // la rebaja saldría de quien hace la cita, y no la ofreció
      const monto = h.offer ?? 0;
      let mal: Bi | null = null;
      const si = h.etapa === "media" && await tx(async (c) => {
        await ponerAcceso(c, { usuario: userId });
        if ((await etapaConCandado(c, h.business_id, h.op)) !== "media") return false;
        const u = await c.query(`update help_requests set status = 'resolved', closed_by = 'user', resolved_at = now(), updated_at = now() where id = $1::bigint and status = 'answered' and decision = 'alt'`, [h.id]);
        if (!u.rowCount) return false;
        mal = await acordarRebaja(c, { opId: h.op, ayuda: h.id, centavos: monto, actor: "user", actorId: userId });
        if (mal) throw new NoCabe(mal);
        return true;
      }).catch((e) => { if (e instanceof NoCabe) return false; throw e; });
      if (mal) return { ok: false, msg: mal };
      return si ? { ok: true, mensaje: { es: `Acordado: ${money(monto)} menos. Se aplica cuando se cierre tu cita.`, en: `Agreed: ${money(monto)} off. It is applied when your booking closes.` } } : cambio();
    }
    if (h.caida) return no("Tu cita no se dio, así que esa propuesta ya no vale: vale la regla de la cancelación. Si no estás de acuerdo, pide que To'Latino la revise.", "Your booking did not happen, so that offer no longer stands: the cancellation rule applies. If you disagree, ask To'Latino to review it.");
    // D-3 · Lo propuso con la cita abierta y la cita se cerró sin que lo aceptara: vale lo mismo que antes. Mientras se termina de cobrar no se sabe cuánto vuelve a la tarjeta.
    const tarde = h.antes && !!h.offer && h.offer > 0;
    if (tarde && (await cobroEnMarcha(h.op, userId))) return no("Tu cita se está terminando de cobrar. Prueba en un minuto.", "Your booking is still being charged. Try again in a minute.");
    let devuelto = 0;
    const llave = h.ampliada ? `ayc-v${h.id}` : `ayc-${h.id}`;
    if (h.dada && !tarde) return aceptarDelPlan({ ...h, uid: userId }, llave, cambio);
    const p = SIN_DINERO.has(rubroDe(h.cat, numero)) ? null : await depositoDe(h.op, { usuario: userId }), maxi = devolvible(p);
    if (h.offer && bancoDice(p) === "disputa") return { ok: false, msg: EN_DISPUTA }; // S-98
    if (p?.duda && h.offer) return { ok: false, msg: msgDuda(p.duda) };
    // 1 ene · Lo que no vuelve a la tarjeta lo daba en persona quien tenía el negocio: si ya no está, no se acepta algo que nadie va a dar; lo arregla el equipo.
    if (!h.deHoy && h.offer && h.offer > maxi) return NO_ESTA;
    if (h.offer && h.offer > 0 && p && maxi > 0) {
      const n = Math.min(h.offer, maxi);
      const d = await devolverOperacion({ opId: h.op, centavos: n, kinds: KINDS_AYUDA, por: "business", actorId: h.reply_by, motivo: "Ayuda con la cita: propuesta aceptada", idem: llave });
      if (!d.ok) return { ok: false, msg: d.msg };
      devuelto = n;
    }
    if (tarde) {
      const t = await aceptarTarde({ opId: h.op, ayuda: h.id, llave, negocio: h.business_id, propuesta: h.offer!, userId });
      if (!t) return cambio();
      if (t.persona + t.vuelve > 0) await avisarPersona(h.business_id, numero, t);
      const L: Bi[] = [];
      if (t.salio > 0) L.push({ es: `Te devolvemos ${money(t.salio)} a tu tarjeta.`, en: `Refunding ${money(t.salio)} to your card.` });
      if (t.vuelve > 0) L.push({ es: `El negocio te devuelve ${money(t.vuelve)} en persona, como le pagaste.`, en: `The business gives you back ${money(t.vuelve)} in person, the way you paid.` });
      if (t.persona > 0) L.push({ es: `En persona pagas ${money(t.persona)} menos; si ya le pagaste, el negocio te los devuelve.`, en: `You pay ${money(t.persona)} less in person; if you already paid, the business gives it back.` });
      return { ok: true, mensaje: L.length ? { es: L.map((z) => z.es).join(" "), en: L.map((z) => z.en).join(" ") } : undefined };
    }
    // 9t2 · Lo devuelto lo suma el cierre de la devolución (lib/cobros: cerrarDelCaso, llave «ayc-<solicitud>-p<cobro>»), una vez, también si la
    // termina el barrido: aquí ya no se suma (antes se sumaba lo pedido, aunque la devolución hubiera quedado en camino).
    const r = await db().query(`update help_requests set status = 'resolved', closed_by = 'user', resolved_at = now(), updated_at = now() where id = $1::bigint and status = 'answered'`, [h.id]);
    return r.rowCount ? { ok: true, mensaje: devuelto ? { es: `Te devolvemos ${money(devuelto)} a tu tarjeta.`, en: `Refunding ${money(devuelto)} to your card.` } : h.offer && bancoDice(p) === "devuelto" ? DEL_BANCO : undefined } : cambio();
  }
  // S-111 · También tras un «sí» que no devolvió nada (la visita de un plan).
  if (h.decision !== "alt" && h.decision !== "no" && !(h.decision === "ok" && h.dada && h.wants === "devolver" && !(await salioAlgo(h.id, h.ampliada)))) return cambio();
  return escalar(h, numero);
}
const NO_ESTA = no("Ese negocio cambió de dueño y quien te hizo esa propuesta ya no está. Pide que To'Latino la revise.", "That business changed owners and the person who made you that offer is no longer there. Ask To'Latino to review it.");
/* A la cola de To'Latino, una vez: lo que respondió el negocio no le sirve, o lo que aceptó ya no se puede dar. */
async function escalar(h: { id: string; business_id: string; city_id: string; status: string }, numero: string): Promise<ResC> {
  const ok = await tx(async (c) => {
    await c.query(`select 1 from operations o join help_requests x on x.operation_id = o.id where x.id = $1::bigint and x.reason = 'noatendio' for update of o`, [h.id]); // contra «empezar» o «mandar estimado»: uno primero, el otro lo ve
    const u = await c.query(`update help_requests set status = 'escalated', escalated_at = now(), escalated_by = 'user', updated_at = now(), closed_by = null, resolved_at = null where id = $1::bigint and status = $2`, [h.id, h.status]);
    if (!u.rowCount) return false;
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) select ${COLA_AYUDA_SQL}, 'help_request', $1, $2, $3, 'normal' on conflict do nothing`, [h.id, h.business_id, h.city_id]);
    return true;
  });
  if (!ok) return { ok: false, msg: { es: "Esta solicitud ya cambió. Actualiza la pantalla.", en: "This request already changed. Refresh the screen." } };
  await avisarAyudaCita(numero, "biz_help_rev");
  return { ok: true };
}

/* S-111 · La persona acepta lo que el negocio propuso por una visita de su plan: en UNA transacción, con todo tomado, la solicitud se cierra y la devolución queda anotada con su llave; después,
   la pasarela. Dos toques: el segundo ya no la encuentra «respondida». */
async function aceptarDelPlan(h: { id: string; op: string; business_id: string; offer: number | null; reply_by: string | null; uid: string }, llave: string, cambio: () => ResC): Promise<ResC> {
  const cobros = await import("./cobros"), offer = h.offer ?? 0;
  const u = await tx(async (c): Promise<{ ids: string[]; n: number } | null> => {
    await ponerAcceso(c, { usuario: h.uid });
    const mes = await tomarPagoDeVisita(c, h.business_id, h.op, h.id), no = mes && porQueNo(mes);
    if (no) throw new NoCabe(no);
    const n = Math.min(offer, devolvible(await cobradoDe(c, h.op, pagoQueVuelve(mes))));
    if (!(n > 0)) throw new NoCabe(mes ? hayDelMes(mes, "cliente") : cambioTxt);
    if (!(await c.query(`update help_requests set status = 'resolved', closed_by = 'user', resolved_at = now(), updated_at = now() where id = $1::bigint and status = 'answered' and decision = 'alt'`, [h.id])).rowCount) return null;
    const a = await cobros.anotarDevolucionOperacion(c, { opId: h.op, centavos: n, kinds: KINDS_AYUDA, por: "business", actorId: h.reply_by, motivo: "Ayuda con la cita: propuesta aceptada", idem: llave, mas: pagoQueVuelve(mes) });
    if (!a.ok) throw new NoCabe(a.msg);
    return { ids: a.ids, n };
  }).catch((e) => { if (e instanceof NoCabe) return e.m; throw e; });
  if (!u) return cambio();
  if (!("ids" in u)) return { ok: false, msg: u };
  let mal: Bi | null = null, sale = false;
  for (const id of u.ids) { const d = await cobros.ejecutarDevolucionPago(id); if (d.ok || d.enCamino) sale = true; else mal = d.msg; }
  // Stripe dijo que no a todo: vuelve a poder aceptarla (su llave quedó libre) o pedir revisión.
  if (mal && !sale) { await db().query(`update help_requests set status = 'answered', closed_by = null, resolved_at = null, updated_at = now() where id = $1::bigint and status = 'resolved' and closed_by = 'user'`, [h.id]); return { ok: false, msg: mal }; }
  if (mal) return { ok: false, msg: mal };
  return { ok: true, mensaje: { es: `Te devolvemos ${money(u.n)} a tu tarjeta.`, en: `Refunding ${money(u.n)} to your card.` } };
}
const cambioTxt: Bi = { es: "Esta solicitud ya cambió. Actualiza la pantalla.", en: "This request already changed. Refresh the screen." };

/* D-3 · Al negocio: aceptaron su propuesta con la cita ya cerrada y una parte se arregla en persona. */
async function avisarPersona(negocio: string, numero: string, t: { salio: number; persona: number; vuelve: number }) {
  const h = (await db().query<{ num: string; cliente: string | null }>(`select h.number as num, u.first_name as cliente from help_requests h join operations o on o.id = h.operation_id join users u on u.id = h.user_id where o.number = $1 and ${AYUDA_DE_HOY()}`, [numero])).rows[0];
  if (!h) return;
  const { avisarNegocio } = await import("./avisos");
  await avisarNegocio(negocio, "biz_ayuda_persona", { cliente: h.cliente || { es: "El cliente", en: "The customer" }, num: h.num, tarjeta: soloCobros(t.salio > 0 ? { es: ` A su tarjeta volvieron ${money(t.salio)}.`, en: ` ${money(t.salio)} went back to their card.` } : ""),
    persona: { es: `${t.vuelve ? ` Ya te había pagado en persona: devuélvele ${money(t.vuelve)}.` : ""}${t.persona ? ` En persona te paga ${money(t.persona)} menos; si ya te pagó, devuélveselos.` : ""}`,
      en: `${t.vuelve ? ` They had already paid you in person: give back ${money(t.vuelve)}.` : ""}${t.persona ? ` They pay you ${money(t.persona)} less in person; if they already paid, give it back.` : ""}`, sin: { es: `${t.persona ? ` En persona te paga ${money(t.persona)} menos.` : ""}${t.vuelve || t.persona ? " Si ya te había pagado, avísale a quien lleva Cobros." : ""}`, en: `${t.persona ? ` They pay you ${money(t.persona)} less in person.` : ""}${t.vuelve || t.persona ? " If they had already paid, tell whoever handles Payments." : ""}` } } }, { href: detPanel(negocio, numero), ref: ["help", h.num] });
}

/* ── El negocio ── */
/* 22 dic (S4) · etapa: 'media' = la cita está en marcha (lo que se ofrezca queda acordado y se aplica al cerrar, hasta tope); 'sin' con el motivo «No me atendieron» = aceptar cancela la cita
   y devuelve lo pagado. */
export type AyudaCitaPanel = AyudaCita & { visto: string; /* la versión que ve quien contesta (visto-colas) */ dada: boolean; mes: MesVisita | null; /* S-111 · la visita de un plan que sí se dio (dada): lo cobrado por su mes */ plan: { repuesta: boolean } | null; /* S-88 · la visita la paga la mensualidad */ devolvible: number; banco: BancoDice; tarjeta: string | null; etapa: Etapa; tope: number; pideCobros: { ok: boolean; alt: boolean } /* S-148 · lo que solo contesta quien lleva Cobros */; retenido: number /* A-1 · solo en Mercados y Tiendas: lo que sigue retenido, sin cobrar */ };
/* S-148 · Contestar que sí, o proponer un monto, mueve dinero cuando hay un cobro de la app (o la cita está en marcha y se rebaja): lo hace quien lleva Cobros. La misma pregunta para lo que
   enseña la pantalla y para lo que se ejecuta; no distingue si está retenido, devuelto o en disputa. */
const pideCobros = (h: { reason: string; etapa: Etapa; wants: string }, dec: string, cobro: boolean): boolean => dec === "alt" ? h.etapa === "media" || cobro
  : dec === "ok" && (h.reason === "sifui" || h.reason === "noatendio" && h.etapa === "sin" ? cobro : h.wants === "devolver" && (h.etapa === "media" || cobro));
// La visita de un plan que sí se dio cuenta siempre como cobrada: si no, la respuesta diría si su mes se cobró, está en disputa o no se cobró.
const hayCobro = (p: { status: string } | null, mes: unknown): boolean => !!mes || (!!p && p.status !== "failed");
export async function ayudaCitaPanel(negocio: string, numero: string): Promise<AyudaCitaPanel | null> {
  if (!NUM.test(numero)) return null;
  await escalarVencidas();
  const r = (await db().query<FilaA & { visto: string; op: string; cat: string; reservada: boolean; etapa: Etapa; dada: boolean; plan: AyudaCitaPanel["plan"] }>(
    `select ${COLS}, ${VISTO_AYUDA_SQL("h")} as visto, h.operation_id::text as op, b.category_id as cat, ${OPERACION_DELICADA("o")} as reservada, ${ETAPA_SQL} as etapa, ${DADA_DE_PLAN_SQL} as dada, case when o.kind = 'appointment' and o.details ? 'plan' then jsonb_build_object('repuesta', o.details ? 'repuesta') end as plan from help_requests h join operations o on o.id = h.operation_id join businesses b on b.id = h.business_id
      where o.number = $1 and o.kind in ('appointment', 'market_order', 'hold', 'party', 'trip', 'night', 'enrollment', 'visit', 'tickets', 'private_event') and h.business_id = $2 and ${AYUDA_DE_HOY()}`, [numero, negocio])).rows[0];
  if (!r || ((r.cat === "NEG-SALUD" || r.reservada) && soloLectura())) return null; // en Doctores y en lo reservado (S-99), el equipo la ve en su caso, no en el panel del negocio
  // HN · Un reporte de seguridad no le llega al negocio (ni motivo, ni palabras, ni fotos, ni quién): su ficha dice lo mismo en todas las visitas del anuncio (enRevisionDelEquipo).
  const rub = rubroDe(r.cat, numero);
  if (esReservada(r.reason, rub) || (r.antes && esReservada(r.antes.reason, rub))) return null;
  // S-73 · En la vista del equipo (solo lectura) ni lo escrito, ni lo de antes, ni las fotos: qué pasó, qué pide, cuánto y en qué va. El texto se lee en Colas, con el caso.
  if (soloLectura()) Object.assign(r, { body: null, reply: null, resolution: null, antes: null, fotos: [] });
  const mes = r.dada ? await mirarPagoDeVisita(r.op) : null;
  const p = SIN_DINERO.has(rubroDe(r.cat, numero)) ? null : await depositoDe(r.op, { negocio }, pagoQueVuelve(mes));
  const retenido = /^[AM]-/.test(numero) ? (await qAcceso<{ n: number }>({ negocio }, `select coalesce(sum(coalesce(held_cents, amount_cents)), 0)::int as n from payments where operation_id = $1::bigint and status = 'held'`, [r.op])).rows[0]?.n ?? 0 : 0;
  return { ...fila(r), visto: r.visto, dada: r.dada, mes: mesParaVer(mes), plan: r.plan, devolvible: devolvible(p), banco: bancoDice(p), tarjeta: tarjetaL(p), retenido, pideCobros: { ok: pideCobros(r, "ok", hayCobro(p, mes)), alt: pideCobros(r, "alt", hayCobro(p, mes)) }, etapa: r.etapa, tope: r.etapa === "media" ? await txAcceso({ negocio }, (c) => topeRebaja(c, r.op)) : devolvible(p) };
}
/* Responder: ok (acepta lo que pide; si pide que le devuelvan y pagó el depósito en la app, se devuelve ya),
   alt (propone un monto; se devuelve cuando la persona acepta) o no (no puede; la persona puede pedir revisión).
   Devolver dinero pide el permiso de Cobros (`pagar`). */
export async function responderAyudaCita(negocio: string, numero: string, x: { decision: string; texto: string; monto?: string | null; clave: string; visto?: string | null }, actorId: string, pagar: boolean, alGuardar?: AlGuardar): Promise<ResC> {
  if (!NUM.test(numero)) return no("Esa cita no existe.", "That booking does not exist.");
  const dec = String(x?.decision ?? "");
  if (!["ok", "alt", "no"].includes(dec)) return no("Elige tu respuesta.", "Pick your answer.");
  const t = String(x?.texto ?? "").trim();
  if (t.length < 5) return no("Escribe tu respuesta.", "Write your reply.");
  if (t.length > 500) return no("Máximo 500 letras.", "Up to 500 characters.");
  if (!/^[0-9a-f-]{36}$/.test(String(x?.clave ?? ""))) return no("Prueba de nuevo.", "Try again.");
  // 11 dic (QA6) · El monto que el negocio devuelve o propone, estricto (lib/dinero-comun) y antes de mirar nada: «-5», «0», «5.001» o texto no (antes «-5»
  // devolvía $5 a la tarjeta). Vacío: sin monto (lo pedido o el depósito, como siempre). Guardián dineroEntradaEstricta.
  const pedido = x?.monto == null || String(x.monto).trim() === "" ? null : centavosDeTexto(x.monto);
  if (x?.monto != null && String(x.monto).trim() !== "" && pedido === null) return no("Escribe el monto en dólares: mayor que cero y con dos decimales como máximo.", "Write the amount in dollars: more than zero and at most two decimals.");
  const h = (await db().query<{ id: string; op: string; wants: string; amount: number | null; status: string; cat: string; reason: string; etapa: Etapa; ampliada: boolean; plan: boolean; dada: boolean; visto: string }>(
    `select ${VISTO_AYUDA_SQL("h")} as visto, h.id::text, h.operation_id::text as op, h.wants, h.amount_cents as amount, h.status, b.category_id as cat, h.reason, ${ETAPA_SQL} as etapa, h.widened_at is not null as ampliada, ${DADA_DE_PLAN_SQL} as dada, ${DE_PLAN_SQL} as plan from help_requests h join operations o on o.id = h.operation_id join businesses b on b.id = h.business_id
      where o.number = $1 and o.kind in ('appointment', 'market_order', 'hold', 'party', 'trip', 'night', 'enrollment', 'visit', 'tickets', 'private_event') and h.business_id = $2 and ${AYUDA_DE_HOY()}`, [numero, negocio])).rows[0];
  if (!h || h.status !== "open") return no("Esta solicitud ya cambió (pasó a To'Latino o ya respondiste).", "This request already changed (it went to To'Latino or you already replied).");
  // 31 dic · Se contesta lo que se estaba viendo: la misma solicitud puede pasar a ser «No ha llegado nadie» (y aceptar cancela la visita), o dejar de serlo, con la pantalla abierta.
  if (x?.visto != null ? String(x.visto) !== h.visto : h.reason === "noatendio") return { ok: false, msg: AYUDA_CAMBIO };
  // 4if · Sin dinero en la app: nada vuelve a una tarjeta; si acepta devolver, lo devuelve fuera de la app y la persona lo confirma.
  const sinDinero = SIN_DINERO.has(rubroDe(h.cat, numero));
  const mes = h.dada ? await mirarPagoDeVisita(h.op) : null;
  const p = SIN_DINERO.has(rubroDe(h.cat, numero)) ? null : await depositoDe(h.op, { negocio }, pagoQueVuelve(mes)), maxi = devolvible(p);
  if (!pagar && pideCobros(h, dec, hayCobro(p, mes))) return no("Solo el dueño puede devolver dinero, o quien lleva «Cobros». Avísale para que responda.", "Only the owner can refund money, or whoever handles “Payouts”. Let them know so they can reply.");
  // S-98 · Con la disputa abierta, o con el dinero ya devuelto por el banco, no se acepta ni se propone devolver: nada saldría de aquí, o saldría dos veces.
  if (h.etapa === "fuera" && bancoDice(p) && (dec === "alt" || (dec === "ok" && h.wants === "devolver"))) return { ok: false, msg: bancoDice(p) === "disputa" ? EN_DISPUTA : DEL_BANCO };
  if (p?.duda && h.etapa === "fuera" && (dec === "alt" || (dec === "ok" && h.wants === "devolver"))) return { ok: false, msg: msgDuda(p.duda) }; // S-95
  let offer: number | null = null, devolver = 0, acordar = 0;
  // A-1 · En camino y con el pago solo retenido no hay nada cobrado que devolver: la salida es cerrarlo, y la retención se suelta entera. La ayuda sigue abierta.
  const en = await entregaDeCompra(db(), numero, h.op), daDinero = dec === "alt" || (dec === "ok" && h.wants === "devolver");
  // S-72 (1247) · Los boletos que vendió un dueño anterior son su dinero: el de hoy contesta, pero devolver lo decide To'Latino.
  if (daDinero && (await qAcceso({ negocio }, `select 1 from evt_venta_dueno($1::bigint) v where not v.hoy`, [h.op])).rowCount)
    return no("Estos boletos los vendió el dueño anterior y el dinero es suyo: contesta «No» con tu mensaje, y si el cliente no está de acuerdo lo decide To'Latino.", "The previous owner sold these tickets and the money is theirs: answer “No” with your message, and if the customer disagrees, To'Latino decides.");
  // 2 ene (1518) · Quien atendió la visita cuenta qué pasó, pero no devuelve lo que cobró otra persona: eso lo decide el equipo. Cancelar una cita sin empezar sigue igual.
  if (h.etapa === "fuera" && maxi > 0 && daDinero && !(await qAcceso<{ si: boolean | null }>({ negocio }, `select operacion_ayuda_de_hoy($1, $2::bigint) as si`, [negocio, h.op])).rows[0]?.si)
    return no("Este dinero lo cobró el dueño anterior: contesta «No» y cuenta qué pasó; lo decide To'Latino.", "The previous owner received this money: answer “No” and say what happened; To'Latino decides.");
  if (en?.camino && daDinero && (await qAcceso({ negocio }, `select 1 from payments where operation_id = $1::bigint and status = 'held' limit 1`, [h.op])).rowCount)
    return { ...no("Este pedido sigue en camino y su pago está solo retenido: no hay nada cobrado que devolver. Si no llegó, ciérralo con «No pudimos llevarlo» y al cliente no se le cobra nada; después responde aquí.",
      "This order is still on its way and its payment is only on hold: there is no charge to refund. If it did not arrive, close it with “We could not deliver it” and the customer is charged nothing; then reply here."), cerrar: "enc_no_llevado" } as ResC;
  // Ya cerrado sin entregarse: se devuelve hasta lo que queda cobrado; sin nada cobrado, nadie propone ni promete un monto.
  if (en?.cerrado && dec === "alt" && maxi <= 0) return no("De este pedido ya no queda nada cobrado: no hay un monto que proponer.", "Nothing is left charged on this order: there is no amount to propose.");
  // S-111 · La visita de un plan sin nada que devolver ahora: en disputa o con otra en camino, no (y se dice); sin cobro, no hay monto que proponer; si no es seguro qué cobro fue, un «sí» pasa al equipo.
  const sinMes = !!mes && maxi <= 0 && daDinero;
  if (sinMes && mes!.que === "cobrado" && mes!.no && mes!.no !== "revision") return { ok: false, msg: porQueNo(mes!)! };
  if (sinMes && dec === "alt") return { ok: false, msg: hayDelMes(mes!, "negocio") };
  const alEquipo = sinMes && (mes!.que === "no_se_sabe" || (mes!.que === "cobrado" && mes!.no === "revision"));
  // 22 dic (S4) · Con la cita abierta nada se devuelve por la Ayuda. «No me atendieron»: aceptar la cancela y devuelve todo; en marcha (Auto y Hogar): lo que se ofrece queda acordado.
  const noAtendio = h.reason === "noatendio" && h.etapa === "sin";
  const siFui = h.reason === "sifui"; // S-104 · darle la razón devuelve todo; si no, decide el equipo con lo que muestren los dos
  if (siFui && dec === "alt") return no("Aquí puedes aceptar que sí fue (se devuelve lo pagado) o decir qué pasó: entonces lo decide To'Latino.", "Here you can accept that they came (what was paid is refunded) or say what happened: then To'Latino decides.");
  if (siFui && dec === "ok" && maxi > 0 && pedido != null && pedido !== maxi) return no(`Si sí fue, vuelve todo lo pagado: ${money(maxi)}.`, `If they came, everything paid goes back: ${money(maxi)}.`);
  if (noAtendio) {
    if (dec === "alt") return no("Aquí puedes aceptar (la cita se cancela y se devuelve lo pagado) o decir qué pasó.", "Here you can accept (the booking is cancelled and what was paid is refunded) or say what happened.");
    if (dec === "ok" && !pagar && p && p.status !== "failed") return no("Solo el dueño puede devolver dinero.", "Only the owner can refund money.");
  } else if (h.etapa !== "fuera" && (dec === "alt" || (dec === "ok" && h.wants === "devolver"))) {
    if (h.etapa !== "media") return no("La cita sigue abierta: el dinero se ve cuando termine. Por ahora, contéstale con un mensaje.", "The booking is still open: money is handled when it ends. For now, reply with a message.");
    if (!pagar) return no("Solo el dueño puede rebajar o devolver dinero.", "Only the owner can reduce the price or refund money.");
    acordar = pedido ?? (dec === "ok" ? h.amount ?? 0 : 0);
    if (!(acordar > 0)) return no("Escribe cuánto le rebajas.", "Write how much you take off.");
    const tope = await txAcceso({ negocio }, (c) => topeRebaja(c, h.op));
    if (acordar > tope) return no(`Puedes rebajar hasta ${money(tope)}, el total de la cita.`, `You can take off up to ${money(tope)}, the booking total.`);
    offer = acordar;
  } else if (dec === "alt") {
    if (!pedido || pedido <= 0) return no("Escribe cuánto le propones devolver.", "Write how much you propose to refund.");
    if (mes && maxi > 0 && pedido > maxi) return no(`A su tarjeta puedes devolver hasta ${money(maxi)}: es lo que queda de lo cobrado en la app por esta visita.`, `You can refund up to ${money(maxi)} to their card: that is what is left of what was charged in the app for this visit.`); // S-111
    if (maxi > 0 && pedido > maxi) return no(`A su tarjeta puedes devolver hasta ${money(maxi)} (el depósito). Lo demás, en el local.`, `You can refund up to ${money(maxi)} to their card (the deposit). The rest, at the shop.`);
    if (maxi > 0 && !pagar) return no("Solo el dueño puede devolver dinero.", "Only the owner can refund money.");
    offer = pedido;
  }
  if (h.etapa !== "fuera") { /* nada que devolver ahora */ } else if (dec === "ok" && h.wants === "devolver" && maxi > 0) {
    if (!pagar) return no("Solo el dueño puede devolver dinero.", "Only the owner can refund money.");
    devolver = Math.min(maxi, pedido ?? h.amount ?? maxi);
    if (devolver <= 0) return no("Escribe cuánto le devuelves.", "Write how much you refund.");
    offer = devolver;
  } else if (dec === "ok" && h.wants === "devolver") offer = en?.cerrado || mes ? null : pedido ?? h.amount ?? null;
  // 21 nov (9t2) · Como Colas › Ayuda (decidirSop), en tres pasos y con la llave DEL CASO (`ayb-h<solicitud>`, no la del toque):
  // (1) en UNA transacción: la solicitud pasa a respondida (con su estado en el where: nadie más responde a la vez), la devolución queda 'pending'
  //     con su llave (anotarDevolucionOperacion) y la auditoría del negocio; si algo no cabe, nada de eso queda;
  // (2) la pasarela, fuera de la base, con esa llave; sin respuesta, queda en camino y el barrido la termina;
  // (3) lo devuelto lo suma a help_requests.refunded_cents el cierre de CADA devolución (lib/cobros: cerrarDelCaso), una vez, la cierre quien la
  //     cierre (esta acción o el barrido). Si el proceso muere entre (1) y (2), el barrido la manda con la misma llave.
  const fuera = sinDinero && dec === "ok" && h.wants === "devolver" ? "pending" : null;
  const devuelve = devolver > 0 && !!p;
  const cobros = await import("./cobros");
  let nadie = null as import("./citas-no-atendida").Cancelada | null;
  let repuso = null as import("./planes").Reposicion | null, vuelve = null as GarantiaPuesta | null;
  const u = await tx(async (c): Promise<{ ids: string[] } | null> => {
    // El candado de las citas primero: el mismo orden que quien cierra una visita (la cita, la solicitud y el plan).
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
    await ponerAcceso(c, { negocio });
    // 22 dic (S4) · La cita, con su candado: si cambió de momento desde que se leyó (se cerró, la empezaron, se canceló), no se escribe nada y se vuelve a mirar.
    if (h.etapa !== "fuera" && (await etapaConCandado(c, negocio, h.op)) !== h.etapa) return null;
    // S-111 · El cobro del mes, con todo tomado: si algo cambió desde que se leyó (una disputa, otra devolución), no se escribe nada.
    const ahora = h.dada ? await tomarPagoDeVisita(c, negocio, h.op, h.id) : null;
    if (devuelve && pagoQueVuelve(mes) !== pagoQueVuelve(ahora)) throw new NoCabe((ahora && porQueNo(ahora)) ?? cambioTxt);
    const u = await c.query(
      `update help_requests set status = 'answered', decision = $3, offer_cents = $4, reply = $5, reply_at = now(), reply_by = $6, outside_refund = $7, updated_at = now()
        where id = $1::bigint and business_id = $2 and status = 'open' and (widened_at is not null) = $8 and ${VISTO_AYUDA_SQL("help_requests")} = $9`, [h.id, negocio, dec, offer, t, actorId, fuera, h.ampliada, h.visto]);
    if (!u.rowCount) return null;
    if (alEquipo) {
      await c.query(`update help_requests set status = 'escalated', escalated_at = now(), escalated_by = 'system', updated_at = now() where id = $1::bigint and status = 'answered'`, [h.id]);
      await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) select ${COLA_AYUDA_SQL}, 'help_request', $1, h.business_id, h.city_id, 'normal' from help_requests h where h.id = $1::text::bigint on conflict do nothing`, [h.id]);
    }
    // Aceptado a medias («alt») lo acuerda el cliente al decir que sí; aceptado del todo queda acordado ya.
    const mal = acordar && dec === "ok" ? await acordarRebaja(c, { opId: h.op, ayuda: h.id, centavos: acordar, actor: "member", actorId }) : null;
    if (mal) throw new NoCabe(mal);
    if (noAtendio && dec === "ok" && !(nadie = await (await import("./citas-no-atendida")).cancelarNoAtendida(c, negocio, h.op, { por: "business", actorId }))) throw new NoCabe({ es: "Esta cita ya cambió. Actualiza la pantalla.", en: "This booking already changed. Refresh the screen." });
    // 24 dic (S-88) · «Que vuelva sin cargo» en una visita de un plan que no se dio: al aceptarlo nace la que la repone (una sola; planes › reponerVisita).
    if (dec === "ok" && h.wants === "reponer" && h.plan) repuso = await (await import("./planes")).reponerVisita(c, h.op, "negocio");
    // 24 dic (HGR-3) · Y en una que sí se dio: nace la visita de garantía, sin cargo y fuera del plan. Si no se puede ahora, el «sí» queda y la persona la pone después.
    if (dec === "ok" && h.wants === "reponer" && h.dada) vuelve = await (await import("./garantia-plan")).ponerGarantiaDePlan(c, h.op, h.id);
    let ids: string[] = [];
    if (devuelve) {
      const a = await cobros.anotarDevolucionOperacion(c, { opId: h.op, centavos: devolver, kinds: KINDS_AYUDA, por: "business", actorId, motivo: `Ayuda con la cita: ${t.slice(0, 200)}`, idem: `ayb-h${h.id}`, ...(h.ampliada ? { idem: `ayb-v${h.id}` } : {}), mas: pagoQueVuelve(mes) }); // ampliada: su propia llave
      if (!a.ok) throw new NoCabe(a.msg);
      ids = a.ids;
    }
    if (siFui && dec === "no" && maxi > 0) { // el depósito sigue detenido: pasa solo al equipo, sin que la persona tenga que pedirlo
      await c.query(`update help_requests set status = 'escalated', escalated_at = now(), escalated_by = 'system', updated_at = now() where id = $1::bigint`, [h.id]);
      await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) select ${COLA_AYUDA_SQL}, 'help_request', h.id, h.business_id, h.city_id, 'normal' from help_requests h where h.id = $1::bigint on conflict do nothing`, [h.id]);
    }
    await alGuardar?.(c);
    return { ids };
  }).catch((e) => { if (e instanceof NoCabe) return e.m; throw e; });
  if (!u) return no("Esta solicitud ya cambió (pasó a To'Latino o ya respondiste).", "This request already changed (it went to To'Latino or you already replied).");
  if (!("ids" in u)) return { ok: false, msg: u };
  // 21 nov (9t3) · Se mandan TODAS las partes (una que Stripe rechaza no detiene a las demás: el negocio decidió devolver todo eso) y después se mira
  // lo que de verdad pasó, del libro (las devoluciones de la llave del caso): lo que salió, lo que va en camino (el barrido lo termina) y lo que Stripe
  // rechazó. Sin estados contradictorios:
  //   - nada salió ni va en camino (Stripe dijo que no a todo): la solicitud vuelve a quedar abierta para responder otra vez (como antes);
  //   - algo salió o va en camino: la respuesta se queda (no se reabre: responder otra vez dejaría decidir de nuevo sobre dinero que ya salió) y lo que
  //     la persona ve que le devuelven (offer_cents) es lo que salió más lo que va en camino, nunca lo que Stripe rechazó. El negocio lo lee en el mensaje.
  let camino = false, rechazo: Bi | null = null;
  for (const id of u.ids) {
    const d = await cobros.ejecutarDevolucionPago(id);
    if (!d.ok && d.enCamino) camino = true;
    else if (!d.ok) rechazo = d.msg;
  }
  if (devuelve && (camino || rechazo)) {
    const L = h.ampliada ? await libroAmpliada(negocio, h.op, h.id) : (await qAcceso<{ salio: number; va: number }>({ negocio }, 
      `select coalesce(sum(r.amount_cents) filter (where r.status = 'done' or r.manual_at is not null), 0)::int as salio,
              coalesce(sum(r.amount_cents) filter (where r.status = 'pending' and r.manual_at is null), 0)::int as va
         from refunds r join payments p on p.id = r.payment_id
        where (p.operation_id = $1::bigint or p.kind = 'plan') and r.idem_key like $2`, [h.op, `ayb-h${h.id}-p%`])).rows[0]!;
    if (L.salio + L.va === 0) {
      // Stripe dijo que no a todo: nada salió. La solicitud vuelve a quedar abierta (la misma llave del caso, libre después del «no»).
      await db().query(`update help_requests set status = 'open', decision = null, offer_cents = null, reply = null, reply_at = null, reply_by = null, updated_at = now() where id = $1::bigint and status = 'answered'`, [h.id]);
      return { ok: false, msg: rechazo ?? { es: "Stripe no pudo hacer la devolución. Prueba de nuevo en un momento.", en: "Stripe could not make the refund. Try again in a moment." } };
    }
    if (rechazo) await db().query(`update help_requests set offer_cents = $2, updated_at = now() where id = $1::bigint and status in ('answered', 'resolved')`, [h.id, L.salio + L.va]);
    const falta = devolver - L.salio - L.va;
    if (!rechazo) return { ok: false, msg: { es: `Respondida. Stripe no contestó: la devolución de ${money(L.va)} quedó en camino y se termina sola en unos minutos (no la repitas).${L.salio ? ` Ya salieron ${money(L.salio)}.` : ""}`,
      en: `Replied. Stripe did not answer: the ${money(L.va)} refund is on its way and finishes by itself in a few minutes (do not repeat it).${L.salio ? ` ${money(L.salio)} already went out.` : ""}` } };
    return { ok: false, msg: { es: `Respondida. A su tarjeta salieron ${money(L.salio)}${L.va ? ` y ${money(L.va)} van en camino` : ""}; Stripe no pudo devolver ${money(falta)}. La persona ve lo que de verdad le devolvimos; lo que falta, arréglalo con ella en el local.`,
      en: `Replied. ${money(L.salio)} went back to their card${L.va ? ` and ${money(L.va)} is on its way` : ""}; Stripe could not refund ${money(falta)}. The person sees what was really refunded; settle the rest with them at the shop.` } };
  }
  // S-85 · Dijo que sí lo atendieron: al cliente, qué dijo y hasta cuándo pedir la revisión antes de que la cita se cierre.
  if (noAtendio && dec === "no") await (await import("./citas-no-atendida")).avisarSiAtendio(numero); else await avisarAyudaCita(numero, "help_reply");
  if (repuso) await (await import("./planes")).avisarReposicion(numero, repuso, "otro");
  if (vuelve?.nueva) await (await import("./garantia-plan")).avisarGarantia(vuelve.num!);
  if (noAtendio && dec === "ok") {
    const d = await (await import("./citas-no-atendida")).devolverNoAtendida(h.op, nadie), con = !!p && p.status !== "failed";
    return { ok: true, mensaje: { es: `Respondida. La cita quedó cancelada.${con ? d.es : ""}`, en: `Replied. The booking was cancelled.${con ? d.en : ""}` } };
  }
  if (acordar) return { ok: true, mensaje: dec === "ok" ? { es: `Respondida. Quedó acordado: ${money(acordar)} menos, que se aplican al cerrar la cita.`, en: `Replied. Agreed: ${money(acordar)} off, applied when the booking closes.` }
    : { es: `Respondida. Si acepta, se le rebajan ${money(acordar)} al cerrar la cita.`, en: `Replied. If they accept, ${money(acordar)} comes off when the booking closes.` } };
  const dl = repuso?.dia ? (await import("./planes")).diaLargo(repuso.dia) : null;
  if (dl) return { ok: true, mensaje: { es: `Respondida. Quedó puesta la visita que la repone: ${dl.es}.`, en: `Replied. The visit that makes it up is set: ${dl.en}.` } };
  if (vuelve?.dia) { const d = (await import("./planes")).diaLargo(vuelve.dia); return { ok: true, mensaje: { es: `Respondida. Quedó puesta la visita sin cargo ${vuelve.num}: ${d.es}.`, en: `Replied. The free visit ${vuelve.num} is set: ${d.en}.` } }; }
  if (vuelve) return { ok: true, mensaje: { es: "Respondida. No se pudo poner la fecha sola: la persona puede ponerla después desde su solicitud, o acuérdenla por mensaje.", en: "Replied. The date could not be set automatically: the person can set it later from their request, or agree on it by message." } };
  if (repuso) return { ok: true, mensaje: { es: "Respondida. No se pudo poner otra fecha sola: acuérdala con la persona.", en: "Replied. A new date could not be set automatically: agree on it with the person." } };
  if (sinMes) { const t2 = hayDelMes(mes!, "negocio"); return { ok: true, mensaje: { es: `Respondida. ${t2.es}`, en: `Replied. ${t2.en}` } }; }
  if (fuera) return { ok: true, mensaje: { es: "Respondida. Devuélvele lo cobrado directamente (no pasó por la app); cuando lo tenga, lo confirma.", en: "Replied. Refund the charge directly (it did not go through the app); once they have it, they confirm." } };
  return { ok: true, mensaje: devolver ? { es: `Respondida. Le devolvimos ${money(devolver)} a su tarjeta.`, en: `Replied. We refunded ${money(devolver)} to their card.` } : undefined };
}

/* Hoy · «Ayuda con citas»: las que esperan respuesta (en las horas de Configuración · ayuda_negocio_h). */
export async function ayudasCitasNegocio(negocio: string) {
  await escalarVencidas();
  return (await db().query<{ num: string; quien: string; reason: MotivoCita; vence: string; rub: string | null; plazoH: number; reservada: boolean }>(
    `select /* pantalla */ o.number as num, ${OPERACION_DELICADA("o")} as reservada, coalesce(u.first_name, 'Cliente') as quien, h.reason, coalesce(case when h.reason = 'noatendio' and ${A_DOMICILIO} then 'hogar' end, o.details->>'rubro', case o.kind when 'party' then 'fiesta' when 'trip' then 'trans' when 'night' then 'noche' when 'market_order' then 'merc' when 'hold' then 'tienda' end) as rub, ${ISO(AYUDA_VENCE("h."))} as vence, ${AYUDA_HORAS("h.")} as "plazoH"
       from help_requests h join operations o on o.id = h.operation_id join users u on u.id = h.user_id
      where h.business_id = $1 and h.status = 'open' and o.kind in ('appointment', 'market_order', 'hold', 'party', 'trip', 'night', 'enrollment', 'visit', 'tickets', 'private_event') and ${AYUDA_DE_HOY()} order by h.created_at limit 10`, [negocio])).rows.map(({ reservada, ...x }) => ((x.rub === "salud" || reservada) && soloLectura() ? { ...x, reason: "otro" as const } : x));
}

/* Avisos de la ayuda con una cita (enlace a su solicitud o al detalle en el panel). */
export async function avisarAyudaCita(numero: string, tpl: "help_reply" | "help_done" | "biz_help_cita" | "biz_help_nadie" | "biz_help_nadie_rev" | "biz_help_rev" | "biz_help_devuelto") {
  const { avisar, avisarNegocio } = await import("./avisos");
  const h = (await db().query<{ uid: string; hnum: string; negocio: string; biz: string; cliente: string | null; cat: string; ph: number; delicado: boolean; deHoy: boolean }>(
    `select ${AYUDA_DE_HOY()} as "deHoy", h.user_id::text as uid, h.number as hnum, b.name as negocio, b.id as biz, u.first_name as cliente, b.category_id as cat, ${AYUDA_HORAS("h.")} as ph, negocio_delicado(b.id) as delicado from help_requests h join operations o on o.id = h.operation_id
       join businesses b on b.id = h.business_id join users u on u.id = h.user_id where o.number = $1 and o.kind in ('appointment', 'market_order', 'hold', 'party', 'trip', 'night', 'enrollment', 'visit', 'tickets', 'private_event')`, [numero])).rows[0];
  if (!h || (tpl.startsWith("biz_") && !h.deHoy)) return; // lo del dueño de antes lo atiende el equipo
  // 9n-5 · {horas}/{hours}: el plazo que tiene de verdad para responder (respond_by), para las plantillas que lo digan con el valor.
  const pz: Record<string, string> = tpl === "biz_help_cita" || tpl === "biz_help_nadie" ? { horas: horasTxt(h.ph, true), hours: horasTxt(h.ph, false) } : {};
  // 4if · Iglesias: a la persona, avisos NEUTROS (puede ser consejería: ni el lugar ni el servicio en la pantalla bloqueada).
  if (h.cat === "NEG-FE" && (tpl === "help_reply" || tpl === "help_done")) { await avisar(h.uid, tpl === "help_reply" ? "fe_help_reply" : "fe_help_done", { num: h.hnum }, { href: hrefAyuda(numero), ref: ["help", h.hnum] }); return; }
  if (tpl === "biz_help_cita" && (h.cat === "NEG-FE" || numero.startsWith("D-"))) { await avisarNegocio(h.biz, h.cat === "NEG-FE" ? "biz_fe_help" : "biz_vis_help", { cliente: h.cliente ?? { es: "Un cliente", en: "A customer" }, num: numero, ...pz }, { href: detPanel(h.biz, numero), ref: ["help", h.hnum] }); return; }
  if (tpl === "biz_help_devuelto") { await avisarNegocio(h.biz, tpl, { cliente: h.cliente ?? { es: "Un cliente", en: "A customer" }, num: h.hnum }, { href: detPanel(h.biz, numero), ref: ["help", h.hnum] }); return; }
  // Salud (§3): avisos neutros, sin consultorio ni paciente.
  if (h.cat === "NEG-SALUD") {
    const t = ({ help_reply: "sal_help_reply", help_done: "sal_help_done", biz_help_cita: "biz_sal_help", biz_help_nadie: "biz_sal_help" /* no pasa: solo Hogar y Auto */, biz_help_nadie_rev: "biz_sal_help_rev", biz_help_rev: "biz_sal_help_rev" } as const)[tpl];
    const num = tpl === "biz_help_cita" ? numero : h.hnum;
    if (tpl === "biz_help_cita" || tpl === "biz_help_rev") await avisarNegocio(h.biz, t, { num, ...pz }, { href: detPanel(h.biz, numero), ref: ["help", h.hnum] });
    else await avisar(h.uid, t, { num }, { href: hrefAyuda(numero), ref: ["help", h.hnum] });
    return;
  }
  if (tpl === "biz_help_cita" || tpl === "biz_help_nadie" || tpl === "biz_help_nadie_rev" || tpl === "biz_help_rev") await avisarNegocio(h.biz, tpl, { cliente: h.cliente ?? { es: "Un cliente", en: "A customer" }, num: tpl !== "biz_help_rev" ? numero : h.hnum, ...pz }, { href: detPanel(h.biz, numero), ref: ["help", h.hnum] });
  // S-78 · A la persona, un negocio delicado (negocio_delicado, 0805) tampoco se le nombra.
  else if (h.delicado !== false) await avisar(h.uid, tpl === "help_reply" ? "sal_help_reply" : "sal_help_done", { num: h.hnum }, { href: hrefAyuda(numero), ref: ["help", h.hnum] });
  else await avisar(h.uid, tpl, { negocio: h.negocio, num: h.hnum }, { href: hrefAyuda(numero), ref: ["help", h.hnum] });
}

/* Pro · «Ofreció algo que no podía hacer por ley»: cada licencia del negocio (y de su equipo) vuelve a la cola Licencias,
   con prioridad alta, para que To'Latino la revise contra el registro (fase4-salud-pro §4m). La solicitud sigue su camino
   normal (24 h el negocio, luego To'Latino). Sin duplicados: una entrada abierta por licencia. */
async function marcarLicencia(numero: string) {
  await db().query(
    `insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority)
     select 'lic', 'license', l.id::text, o.business_id, o.city_id, 'alta' from operations o join licenses l on l.business_id = o.business_id
      where o.number = $1 and l.status in ('valid', 'review')
     on conflict do nothing`, [numero]);
}

/* 9n-4 · 4if «Me lo devolvieron» sin respuesta (LAUNCH L561): si la persona nunca confirma ni dice que no, a la mitad del plazo
   (ayuda_devuelto_dias, Configuración) le llega un recordatorio (una vez: outside_reminded_at es el candado) y al cumplirse la solicitud se cierra
   sola (closed_by 'system', outside_refund 'expired'; nada se borra) con su aviso. Los avisos son NEUTROS (sin el lugar ni el servicio: puede ser
   una iglesia). Si después dice que no se lo devolvieron, lo pide en Soporte: la solicitud cerrada queda con su historia. */
export async function cerrarDevueltosSinRespuesta(): Promise<number> {
  const { avisar } = await import("./avisos");
  const dias = `${cfgSql("ayuda_devuelto_dias")}`;
  const rec = (await db().query<{ uid: string; hnum: string; numero: string; dias: number }>(
    `update help_requests h set outside_reminded_at = now(), updated_at = now() from operations o
      where o.id = h.operation_id and h.status = 'answered' and h.outside_refund = 'pending' and h.outside_reminded_at is null
        and h.outside_pending_at <= now() - make_interval(hours => (${dias}) * 12)
      returning h.user_id::text as uid, h.number as hnum, o.number as numero, (${dias})::int as dias`)).rows;
  // 27 nov (9t9, los barridos que no son de dinero, 2ª tanda) · Cada aviso por su cuenta (lib/barrido-uno.ts), sin tragar el error: el recordatorio y el
  // cierre ya quedaron anotados (una vez), así que un aviso que no sale es una persona que no se entera; antes se perdía en silencio, ahora la tarea sale
  // fallida diciendo cuál (los de detrás, y el cierre de abajo, siguen igual).
  const U = await import("./barrido-uno"), B = new U.Fallos("ayudaDevuelto");
  await B.cada(rec, (x) => `recordatorio ${x.hnum}`, (x) => avisar(x.uid, "help_devuelto_rec", { num: x.hnum, dias: String(Math.ceil(x.dias / 2)) }, { href: hrefAyuda(x.numero), ref: ["help", x.hnum] }));
  const L = (await db().query<{ uid: string; hnum: string; numero: string; dias: number }>(
    `update help_requests h set status = 'resolved', closed_by = 'system', outside_refund = 'expired', outside_at = now(), resolved_at = now(), updated_at = now(),
            resolution = 'Se cerró sola: pasaron ' || (${dias})::text || ' días sin que dijeras si te lo devolvieron.'
       from operations o
      where o.id = h.operation_id and h.status = 'answered' and h.outside_refund = 'pending' and h.outside_pending_at <= now() - make_interval(days => ${dias})
      returning h.user_id::text as uid, h.number as hnum, o.number as numero, (${dias})::int as dias`)).rows;
  await B.cada(L, (x) => `cierre ${x.hnum}`, (x) => avisar(x.uid, "help_devuelto_cierre", { num: x.hnum, dias: String(x.dias) }, { href: hrefAyuda(x.numero), ref: ["help", x.hnum] }));
  B.fin();
  return L.length;
}

/* Las fotos privadas de una ayuda (las de /api/ayuda/foto: Salud, Pro, Niños, Iglesias, Bienes Raíces y Autos, privado/a/) se borran a los días de
   Configuración (sp_fotos_ayuda_dias, 90 por defecto) de cerrarse la ayuda (status 'resolved' con resolved_at): el archivo sale del almacenamiento
   y la fila queda como borrada (status 'removed', purged_at, url 'privado/borrada': nada se borra de la base), con su renglón en la auditoría
   (system, ayuda.fotos.purga) en la misma transacción. Una ayuda abierta, respondida o escalada no se toca. P-2b · También la foto de lo que llegó mal en un
   encargo (destino «privado», /api/medios/privada/<id>), unida a su ayuda; una de ese destino que use otra cosa no se toca. Sin almacén no hace nada (no marca borrado lo que sigue ahí). Lo corre el barrido (fotosAyudaPurga),
   de a 50; un error del almacén deja esa foto para la próxima vuelta. Guardián fotosPrivadasConPermiso; prueba fotosf3privadas. */
const fotoAyudaEnUso = async (id: string, url: string): Promise<boolean> => (await qAcceso<{ x: boolean }>({ sistema: "ayuda-fotos" },
  `select exists (select 1 from rentals r where r.damage_photo = $1::uuid or r.said_photo = $1::uuid) or exists (select 1 from operation_line_encargo l where l.media_id = $1::uuid)
       or exists (select 1 from media o where o.url = $2 and o.id <> $1::uuid and o.purged_at is null) as x`, [id, url])).rows[0]?.x !== false;
// P-2b · Solo la ayuda de un encargo une una foto de ese destino con este plazo; las de otras categorías (AyudaCita › subirFoto privado) no lo prometen y no se tocan.
// Mientras el banco tiene abierta una disputa de ese pedido, su foto se queda (decisión DE, 6): sale en la vuelta siguiente a que se cierre.
const AYUDA_DE_ENCARGO = `exists (select 1 from operation_encargos ec join operations oc on oc.id = ec.operation_id where ec.operation_id = h.operation_id and oc.kind = 'order')
          and not exists (select 1 from disputes d where d.operation_id = h.operation_id and d.status in ('needs_response', 'under_review'))`;
// S-120 · Y la de cualquier otra categoría, igual: con la disputa del banco abierta sobre esa operación, sus fotos esperan.
const SIN_DISPUTA = `not exists (select 1 from disputes dp where dp.operation_id = h.operation_id and dp.status in ('needs_response', 'under_review'))`;
export async function purgarFotosAyuda(): Promise<number> {
  const { mediosListos } = await import("./medios");
  const F = await import("./fotos-privadas"), { borrarConVariantes } = F;
  if (!mediosListos()) return 0;
  // 27 nov (9t9, los barridos que no son de dinero) · La ayuda cerrada hace más tiempo primero, por tandas de 50 sin repetir en la corrida lo ya visto, y
  // cada foto por su cuenta (lib/barrido-uno.ts): una que el almacén no deja borrar ya no se salta en silencio (antes try/catch → continue, y con 50 así
  // ninguna otra salía): las de detrás siguen y la tarea sale fallida diciendo cuál (se reintenta en la siguiente vuelta, como antes).
  const U = await import("./barrido-uno"), B = new U.Fallos("fotosAyudaPurga"), { conFotoLibre } = await import("./foto-libre");
  let n = 0;
  await U.porTandas(B, 50, async (vistos) => (await db().query<{ id: string; url: string; w: number | null; var_widths: number[] | null; hnum: string; city: string }>(
    `select m.id::text, m.url, m.w, m.var_widths, h.number as hnum, h.city_id as city from media m join help_requests h on m.owner_kind = 'help' and m.owner_id ~ '^[0-9]{1,18}$' and h.id = m.owner_id::bigint
      where m.private and m.status = 'visible' and m.purged_at is null and (m.url like 'privado/a/%' or (m.url = '/api/medios/privada/' || m.id::text and ${AYUDA_DE_ENCARGO}))
        and h.status = 'resolved' and h.resolved_at < now() - make_interval(days => ${cfgSql("sp_fotos_ayuda_dias")}) and ${SIN_DISPUTA} and not foto_se_queda(m.id) and not (m.id = any($1::uuid[]))
      order by h.resolved_at, m.id limit 50`, [vistos])).rows, (m) => m.id, async (m) => {
    // P-2b · La foto de un encargo lleva su ruta con permiso: su llave es la del almacén (llaveDeUrl), con el ancho real si la fila no lo sabe (como datos/purgar).
    // Si otra cosa la usa (una renta, lo personalizado de un encargo u otra fila viva), no se toca.
    const llave = F.llaveDeUrl(m.url);
    if (!llave || (await fotoAyudaEnUso(m.id, m.url))) return;
    m.w ??= F.DE_URL_PRIVADA.test(m.url) ? await (await import("./fotos-variantes")).anchoDeMaestra(llave) : null;
    m.url = llave;
    // F3b · Con la maestra salen sus variantes (privado/a/<id>.w<ancho>.webp).
    if (!(await conFotoLibre(m.id, async () => {
    await borrarConVariantes(m.url, m.w, m.var_widths);
    await tx(async (c) => {
      const u = await c.query(`update media set status = 'removed', removed_reason = 'Borrada a los ' || ${cfgSql("sp_fotos_ayuda_dias")} || ' días (ayuda cerrada)', url = 'privado/borrada', purged_at = now()
                                where id = $1::uuid and purged_at is null`, [m.id]);
      if (u.rowCount) await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('system', null, 'ayuda.fotos.purga', 'media', $1, $2, $3::jsonb, null, $4)`,
        [m.id, m.city, JSON.stringify({ ayuda: m.hnum }), "Foto privada de una ayuda cerrada: pasó el plazo de Configuración (sp_fotos_ayuda_dias)"]);
    });
    }))) return;
    n++;
  });
  B.fin();
  return n;
}
