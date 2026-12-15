import "server-only";
import { createHmac, createPublicKey, timingSafeEqual, verify } from "node:crypto";
import { destinoEEUU } from "../destino-eeuu";
import { llave as llaveDe, llaveYa } from "../llaves-proveedores";
import { origenDePruebas } from "../origen-pruebas";

/* 7h · Los proveedores de WhatsApp y SMS de El Compa (fase7-compa.md §3 «Canales WhatsApp y SMS»; guardián canalConFirma). El ÚNICO archivo de
   El Compa que habla con Telnyx (SMS) o con Meta (WhatsApp Cloud API) y lee sus secretos del entorno. Todo lo demás (identidad, turno, bajas,
   silencio, ventana de 24 h) vive en canales.ts y no sabe qué proveedor corre.
   - Firmas: la entrada se verifica ANTES de leer el JSON. Telnyx firma «{telnyx-timestamp}|{cuerpo}» con Ed25519 (su llave pública,
     TELNYX_PUBLIC_KEY); la hora firmada tiene que estar dentro de compa_canal_firma_seg (repetición). Meta firma el cuerpo con HMAC-SHA256 y
     el secreto de la app (WHATSAPP_APP_SECRET) en X-Hub-Signature-256: se compara en tiempo constante; su hora va en cada mensaje (24 h, la
     ventana de WhatsApp). Sin secreto en el entorno, nada entra (nunca «sin firma = vale»).
   - Salida: POST /v2/messages de Telnyx y POST /{version}/{phone_number_id}/messages de Meta, con el texto plano. En el sandbox no hay llaves:
     contesta el simulador (canales.ts) y nada sale. Las llaves las da lib/llaves-proveedores.ts (el entorno o el llavero de Integraciones › Llaves),
     nunca el repo ni el chat. Las comprobaciones síncronas leen la copia del proceso (llaveYa); lo que llama al proveedor espera la llave (llave). */
export type Proveedor = "telnyx" | "whatsapp";
export type Entrante = { proveedor: Proveedor | "sim"; canal: "sms" | "whatsapp"; id: string; de: string; para: string; texto: string; media: boolean; hora: Date | null };
export type Firma = { ok: true } | { ok: false; motivo: "firma" | "hora" | "sin_secreto" };

export const CUERPO_MAX = 64 * 1024;
const SPKI_ED25519 = Buffer.from("302a300506032b6570032100", "hex");

/* Telnyx: Ed25519 sobre «timestamp|cuerpo». `ahora` y `ventana` en segundos. */
export function firmaTelnyx(cuerpo: Buffer, firma: string | null, hora: string | null, ahora: number, ventana: number): Firma {
  const llave = llaveYa("TELNYX_PUBLIC_KEY") ?? "";
  if (!llave) return { ok: false, motivo: "sin_secreto" };
  if (!firma || !hora || !/^\d{9,11}$/.test(hora)) return { ok: false, motivo: "firma" };
  let ok = false;
  try {
    const raw = Buffer.from(llave, "base64"), sig = Buffer.from(firma, "base64");
    if (raw.length !== 32 || sig.length !== 64) return { ok: false, motivo: "firma" };
    const k = createPublicKey({ key: Buffer.concat([SPKI_ED25519, raw]), format: "der", type: "spki" });
    ok = verify(null, Buffer.concat([Buffer.from(`${hora}|`, "utf8"), cuerpo]), k, sig);
  } catch { ok = false; }
  if (!ok) return { ok: false, motivo: "firma" };
  // La hora va DENTRO de lo firmado: una entrada vieja (o del futuro) es una repetición.
  if (Math.abs(ahora - Number(hora)) > ventana) return { ok: false, motivo: "hora" };
  return { ok: true };
}

/* Meta (WhatsApp Cloud API): HMAC-SHA256 del cuerpo con el secreto de la app; «sha256=<hex>»; comparación en tiempo constante. */
export function firmaWhatsApp(cuerpo: Buffer, firma: string | null): Firma {
  const secreto = llaveYa("WHATSAPP_APP_SECRET") ?? "";
  if (!secreto) return { ok: false, motivo: "sin_secreto" };
  const m = /^sha256=([a-f0-9]{64})$/.exec(String(firma ?? "").trim());
  if (!m) return { ok: false, motivo: "firma" };
  const a = Buffer.from(m[1]!, "hex"), b = createHmac("sha256", secreto).update(cuerpo).digest();
  return a.length === b.length && timingSafeEqual(a, b) ? { ok: true } : { ok: false, motivo: "firma" };
}

/* La verificación del webhook de Meta (GET con hub.verify_token): en tiempo constante; devuelve el reto o null. */
export function retoWhatsApp(modo: string | null, token: string | null, reto: string | null): string | null {
  const esperado = llaveYa("WHATSAPP_VERIFY_TOKEN") ?? "";
  if (esperado.length < 16 || modo !== "subscribe" || !token || !reto || !/^[A-Za-z0-9_-]{1,100}$/.test(reto)) return null;
  const a = Buffer.from(token), b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b) ? reto : null;
}

const txt = (x: unknown, n = 2000) => (typeof x === "string" ? x : "").slice(0, n);
/* Lo que trae una entrada de Telnyx (message.received). Lo demás (los avisos de entrega de lo que mandamos) no es un mensaje: []. */
export function leerTelnyx(j: unknown): Entrante[] {
  const d = (j as { data?: { event_type?: string; occurred_at?: string; payload?: Record<string, unknown> } })?.data;
  if (!d || d.event_type !== "message.received" || !d.payload) return [];
  const p = d.payload as { id?: unknown; direction?: unknown; from?: { phone_number?: unknown }; to?: { phone_number?: unknown }[]; text?: unknown; media?: unknown[]; received_at?: unknown };
  if (p.direction && p.direction !== "inbound") return [];
  const id = txt(p.id, 200), de = txt(p.from?.phone_number, 40), para = txt(Array.isArray(p.to) ? p.to[0]?.phone_number : "", 40);
  if (!id || !de || !para) return [];
  const h = Date.parse(txt(p.received_at, 40) || txt(d.occurred_at, 40));
  return [{ proveedor: "telnyx", canal: "sms", id, de, para, texto: txt(p.text), media: Array.isArray(p.media) && p.media.length > 0, hora: Number.isFinite(h) ? new Date(h) : null }];
}

/* Lo que trae una entrada de Meta: solo los mensajes (los «statuses» de lo que mandamos no son mensajes). */
export function leerWhatsApp(j: unknown): Entrante[] {
  const out: Entrante[] = [];
  const o = j as { object?: string; entry?: { changes?: { field?: string; value?: { metadata?: { phone_number_id?: unknown }; messages?: Record<string, unknown>[] } }[] }[] };
  if (o?.object !== "whatsapp_business_account" || !Array.isArray(o.entry)) return out;
  for (const e of o.entry.slice(0, 20)) for (const c of (e?.changes ?? []).slice(0, 20)) {
    if (c?.field !== "messages" || !c.value) continue;
    const para = txt(c.value.metadata?.phone_number_id, 40);
    for (const m of (c.value.messages ?? []).slice(0, 50)) {
      const id = txt(m.id, 200), de = txt(m.from, 40), tipo = txt(m.type, 20);
      if (!id || !de || !para) continue;
      const t = tipo === "text" ? txt((m.text as { body?: unknown })?.body)
        : tipo === "button" ? txt((m.button as { text?: unknown })?.text)
          : tipo === "interactive" ? txt((m.interactive as { button_reply?: { title?: unknown }; list_reply?: { title?: unknown } })?.button_reply?.title ?? (m.interactive as { list_reply?: { title?: unknown } })?.list_reply?.title) : "";
      const s = Number(txt(m.timestamp, 20));
      out.push({ proveedor: "whatsapp", canal: "whatsapp", id, de: de.startsWith("+") ? de : `+${de}`, para, texto: t, media: !t, hora: Number.isFinite(s) && s > 0 ? new Date(s * 1000) : null });
    }
  }
  return out;
}

/* 9l · Los avisos de entrega (Telnyx `message.finalized`; Meta `statuses`) y el estado de las plantillas de WhatsApp (Meta
   `message_template_status_update`). No son mensajes: no pasan por El Compa. Se leen DESPUÉS de verificar la firma (la ruta). */
export type EstadoEntrega = { proveedor: Proveedor; id: string; final: "entregado" | "fallo" | null; codigo: string | null };
export function leerEstadosTelnyx(j: unknown): EstadoEntrega[] {
  const d = (j as { data?: { event_type?: string; payload?: { id?: unknown; to?: { status?: unknown }[]; errors?: { code?: unknown }[] } } })?.data;
  if (!d || d.event_type !== "message.finalized" || !d.payload) return [];
  const id = txt(d.payload.id, 200), st = txt(Array.isArray(d.payload.to) ? d.payload.to[0]?.status : "", 40);
  if (!id) return [];
  const final = st === "delivered" ? "entregado" : st === "delivery_failed" || st === "sending_failed" || st === "expired" ? "fallo" : null;
  const codigo = Array.isArray(d.payload.errors) && d.payload.errors[0] ? txt(String(d.payload.errors[0].code ?? ""), 40) || null : null;
  return [{ proveedor: "telnyx", id, final, codigo }];
}
export function leerEstadosWhatsApp(j: unknown): EstadoEntrega[] {
  const out: EstadoEntrega[] = [];
  const o = j as { object?: string; entry?: { changes?: { field?: string; value?: { statuses?: { id?: unknown; status?: unknown; errors?: { code?: unknown }[] }[] } }[] }[] };
  if (o?.object !== "whatsapp_business_account" || !Array.isArray(o.entry)) return out;
  for (const e of o.entry.slice(0, 20)) for (const c of (e?.changes ?? []).slice(0, 20)) {
    const st0 = c?.field === "messages" ? c.value?.statuses : undefined;
    if (!Array.isArray(st0)) continue;
    for (const x of st0.slice(0, 50)) {
      const id = txt(x.id, 200), st = txt(x.status, 20);
      if (!id) continue;
      out.push({ proveedor: "whatsapp", id, final: st === "delivered" || st === "read" ? "entregado" : st === "failed" ? "fallo" : null,
        codigo: Array.isArray(x.errors) && x.errors[0] ? txt(String(x.errors[0].code ?? ""), 40) || null : null });
    }
  }
  return out;
}
export type EstadoPlantilla = { metaId: string; nombre: string; idioma: string; estado: "aprobada" | "rechazada" | "pausada" | "deshabilitada" | "enviada"; motivo: string | null };
export function leerPlantillasWhatsApp(j: unknown): EstadoPlantilla[] {
  const out: EstadoPlantilla[] = [];
  const o = j as { object?: string; entry?: { changes?: { field?: string; value?: Record<string, unknown> }[] }[] };
  if (o?.object !== "whatsapp_business_account" || !Array.isArray(o.entry)) return out;
  const M: Record<string, EstadoPlantilla["estado"]> = { APPROVED: "aprobada", REJECTED: "rechazada", PAUSED: "pausada", DISABLED: "deshabilitada", PENDING: "enviada", IN_APPEAL: "enviada", REINSTATED: "aprobada" };
  for (const e of o.entry.slice(0, 20)) for (const c of (e?.changes ?? []).slice(0, 20)) {
    if (c?.field !== "message_template_status_update" || !c.value) continue;
    const v = c.value, est = M[txt(v.event, 30)];
    const metaId = txt(String(v.message_template_id ?? ""), 60), nombre = txt(v.message_template_name, 60), idioma = txt(v.message_template_language, 10);
    if (!est || !nombre || !idioma) continue;
    const motivo = txt(v.reason, 300);
    out.push({ metaId, nombre, idioma, estado: est, motivo: motivo && motivo !== "NONE" ? motivo : null });
  }
  return out;
}
/* Los errores de Telnyx que no se reintentan (el número pidió STOP, número inválido o que no recibe SMS). Lo demás se reintenta hasta el tope. La lista se
   confirma con la cuenta de Telnyx en 9q (LAUNCH «Fase 9 · 9l»). */
export const SMS_PERMANENTES = new Set(["40300", "40310", "40311", "sim_invalido"]);
/* El número de To'Latino que manda los avisos y los códigos por SMS (TELNYX_FROM). */
export function numeroSms(): string | null {
  const n = llaveYa("TELNYX_FROM") ?? "";
  return /^\+1\d{10}$/.test(n) ? n : null;
}

/* ¿Hay llaves para mandar de verdad? (sin ellas: el simulador en el sandbox, nada en producción). */
export function hayLlaves(p: Proveedor): boolean {
  return p === "telnyx" ? !!(llaveYa("TELNYX_API_KEY") && process.env.TOLATINO_SMS_MODO === "telnyx") : !!llaveYa("WHATSAPP_TOKEN");
}

/* 23 nov · TELNYX_API_BASE y WHATSAPP_API_BASE (el simulador de «Probar», el servidor del contrato) cambian SOLO el origen y solo por LA regla de
   lib/origen-pruebas.ts (TOLATINO_ENTORNO=pruebas y una dirección local, sin ruta): en producción los SMS y WhatsApp, con la llave real en la cabecera,
   van siempre al proveedor. Guardián proveedoresSimuladorAislado. */
const API_TELNYX = () => origenDePruebas(process.env.TELNYX_API_BASE)?.origin ?? "https://api.telnyx.com";
const API_META = () => origenDePruebas(process.env.WHATSAPP_API_BASE)?.origin ?? "https://graph.facebook.com";
const VERSION_META = "v23.0";
export type Envio = { ok: true; id: string | null } | { ok: false; error: string };

/* Manda un texto plano. `de` = el número que recibió (SMS: E.164; WhatsApp: phone_number_id); `para` = E.164. Nunca lanza. */
export async function mandar(p: Proveedor, de: string, para: string, texto: string): Promise<Envio> {
  try {
    if (p === "telnyx") {
      const key = await llaveDe("TELNYX_API_KEY");
      if (!key) return { ok: false, error: "sin_llave" };
      const r = await fetch(`${API_TELNYX()}/v2/messages`, { method: "POST", signal: AbortSignal.timeout(8000),
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ from: de, to: para, text: texto, type: "SMS" }) });
      const j = (await r.json().catch(() => null)) as { data?: { id?: string } } | null;
      return r.ok ? { ok: true, id: j?.data?.id ?? null } : { ok: false, error: `telnyx_${r.status}` };
    }
    const token = await llaveDe("WHATSAPP_TOKEN");
    if (!token) return { ok: false, error: "sin_llave" };
    if (!/^\d{6,20}$/.test(de)) return { ok: false, error: "numero" };
    const r = await fetch(`${API_META()}/${VERSION_META}/${de}/messages`, { method: "POST", signal: AbortSignal.timeout(8000),
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: para.replace(/^\+/, ""), type: "text", text: { preview_url: false, body: texto } }) });
    const j = (await r.json().catch(() => null)) as { messages?: { id?: string }[] } | null;
    return r.ok ? { ok: true, id: j?.messages?.[0]?.id ?? null } : { ok: false, error: `meta_${r.status}` };
  } catch {
    return { ok: false, error: "red" };
  }
}

/* 9w-6 · La VOZ de Telnyx (la llamada con número oculto; quien decide es lib/voz-proveedor.ts): la misma cuenta, la misma llave pública de los avisos
   (la firma: firmaTelnyx) y el mismo número de To'Latino (numeroSms), MÁS su configuración propia: la aplicación de Call Control (TELNYX_VOZ_APP, del
   llavero; el número tiene que estar en ella para que entren las llamadas). Sin ella la voz queda apagada aunque estén las llaves del SMS. Aquí lo que
   toca las llaves y la dirección de Telnyx: si están las cuatro, y UNA orden a una llamada (Call Control v2), con el cuerpo que el contrato
   (scripts/contrato-canales) prueba contra la especificación. Solo cinco órdenes: contestar, rechazar sin contestar (no gasta), puentear, decir el
   mensaje corto y colgar; ninguna de grabar ni opción de grabación (guardián llamadaSinGrabar). */
export type OrdenVoz =
  | { accion: "answer"; estado: string }
  | { accion: "reject" }
  | { accion: "transfer"; a: string; limiteSeg: number; estado: string }
  | { accion: "speak"; texto: string; idioma: "es-US" | "en-US"; estado: string }
  | { accion: "gather_using_speak"; texto: string; estado: string }
  | { accion: "hangup" };
export function vozTelnyxLista(): boolean {
  return !!(llaveYa("TELNYX_API_KEY") && llaveYa("TELNYX_PUBLIC_KEY") && numeroSms() && /^\d{6,30}$/.test(llaveYa("TELNYX_VOZ_APP") ?? ""));
}
/* El cuerpo de cada orden. command_id = la clave (Telnyx ignora la misma orden dos veces). El puente muestra SIEMPRE el número de To'Latino (from), nunca
   el de quien llama, y se corta solo al tope. La voz del mensaje: Polly neural de EE. UU. (Lupe en español, Joanna en inglés). */
function cuerpoVoz(o: OrdenVoz, clave: string): Record<string, unknown> | null {
  const c: Record<string, unknown> = { command_id: clave.slice(0, 120) };
  if (o.accion === "answer") c.client_state = o.estado;
  if (o.accion === "reject") c.cause = "CALL_REJECTED";
  if (o.accion === "speak") Object.assign(c, { payload: o.texto, voice: o.idioma === "es-US" ? "AWS.Polly.Lupe-Neural" : "AWS.Polly.Joanna-Neural", language: o.idioma, client_state: o.estado });
  // 9w-12o1 · Pedir el PIN (2 números) cuando el número de quien llama no viene verificado: el mensaje en SSML (español y, dentro, inglés), un solo
  // intento por orden (el servidor cuenta los intentos: llamada_pin) y solo dígitos. Lo marcado llega en call.gather.ended.
  if (o.accion === "gather_using_speak") Object.assign(c, { payload: o.texto, payload_type: "ssml", voice: "AWS.Polly.Lupe-Neural", language: "es-US",
    minimum_digits: 2, maximum_digits: 2, maximum_tries: 1, valid_digits: "0123456789", timeout_millis: 20000, inter_digit_timeout_millis: 5000, client_state: o.estado });
  if (o.accion === "transfer") {
    const de = numeroSms();
    if (!de || !destinoEEUU(o.a)) return null;   // Seguridad · S-11 · solo la lista blanca de EE. UU.
    Object.assign(c, { to: o.a, from: de, timeout_secs: 30, time_limit_secs: Math.max(60, Math.min(o.limiteSeg, 1800)), client_state: o.estado, target_leg_client_state: o.estado });
  }
  return c;
}
export async function ordenVozTelnyx(llamada: string, o: OrdenVoz, clave: string): Promise<boolean> {
  try {
    const key = await llaveDe("TELNYX_API_KEY"), cuerpo = cuerpoVoz(o, clave);
    if (!key || !cuerpo || !/^[A-Za-z0-9:_-]{8,200}$/.test(llamada)) return false;
    const r = await fetch(`${API_TELNYX()}/v2/calls/${encodeURIComponent(llamada)}/actions/${o.accion}`, { method: "POST", signal: AbortSignal.timeout(8000),
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(cuerpo) });
    return r.ok;
  } catch {
    return false;
  }
}

/* 9l · Escribir primero por WhatsApp (fuera de la ventana de 24 h): solo con una plantilla APROBADA por Meta. `de` = phone_number_id; `vars` en orden
   ({{1}}, {{2}}…). Nunca lanza. */
export async function mandarPlantilla(de: string, para: string, nombre: string, idioma: string, vars: string[]): Promise<Envio> {
  try {
    const token = await llaveDe("WHATSAPP_TOKEN");
    if (!token) return { ok: false, error: "sin_llave" };
    if (!/^\d{6,20}$/.test(de) || !/^[a-z0-9_]{3,60}$/.test(nombre) || !/^(es|en_US)$/.test(idioma)) return { ok: false, error: "datos" };
    const r = await fetch(`${API_META()}/${VERSION_META}/${de}/messages`, { method: "POST", signal: AbortSignal.timeout(8000),
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: para.replace(/^\+/, ""), type: "template",
        template: { name: nombre, language: { policy: "deterministic", code: idioma }, components: vars.length ? [{ type: "body", parameters: vars.map((t) => ({ type: "text", text: String(t).slice(0, 1000) })) }] : [] } }) });
    const j = (await r.json().catch(() => null)) as { messages?: { id?: string }[] } | null;
    return r.ok ? { ok: true, id: j?.messages?.[0]?.id ?? null } : { ok: false, error: `meta_${r.status}` };
  } catch { return { ok: false, error: "red" }; }
}

/* 9l · Mandar una plantilla a Meta para que la apruebe (POST /{waba_id}/message_templates). Sin WHATSAPP_TOKEN o sin WHATSAPP_WABA_ID no hay a dónde
   (en el sandbox la marca el simulador). El resultado (aprobada o rechazada) llega por el webhook `message_template_status_update`. */
export function wabaListo(): boolean {
  return !!(llaveYa("WHATSAPP_TOKEN") && /^\d{6,20}$/.test(llaveYa("WHATSAPP_WABA_ID") ?? ""));
}
export async function crearPlantillaMeta(x: { nombre: string; idioma: string; categoria: string; cuerpo: string; ejemplo: string[] }): Promise<{ ok: true; id: string | null } | { ok: false; error: string }> {
  try {
    const token = await llaveDe("WHATSAPP_TOKEN"), waba = (await llaveDe("WHATSAPP_WABA_ID")) ?? "";
    if (!token || !/^\d{6,20}$/.test(waba)) return { ok: false, error: "sin_llave" };
    const componentes = x.categoria === "AUTHENTICATION"
      ? [{ type: "BODY", add_security_recommendation: true }, { type: "FOOTER", code_expiration_minutes: 10 }, { type: "BUTTONS", buttons: [{ type: "OTP", otp_type: "COPY_CODE" }] }]
      : [{ type: "BODY", text: x.cuerpo, ...(x.ejemplo.length ? { example: { body_text: [x.ejemplo] } } : {}) }];
    const r = await fetch(`${API_META()}/${VERSION_META}/${waba}/message_templates`, { method: "POST", signal: AbortSignal.timeout(10_000),
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ name: x.nombre, language: x.idioma, category: x.categoria, components: componentes }) });
    const j = (await r.json().catch(() => null)) as { id?: string } | null;
    return r.ok ? { ok: true, id: j?.id ?? null } : { ok: false, error: `meta_${r.status}` };
  } catch { return { ok: false, error: "red" }; }
}

/* 23 nov · «Probar» de Integraciones › Llaves: la llamada de solo lectura más barata con ESA llave. Telnyx: GET /v2/balance. Meta (el token y el ID de la
   cuenta de negocio, juntos): GET /{versión}/{WABA-ID}?fields=id con el token, la lectura de la especificación publicada que usa los dos. Nada se manda a
   nadie; nunca devuelve el valor. */
export type Prueba = { ok: boolean; resultado: string };
async function leerCon(url: string, token: string): Promise<Prueba> {
  try {
    const r = await fetch(url, { headers: { authorization: `Bearer ${token}`, accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    return r.ok ? { ok: true, resultado: "sirve" } : { ok: false, resultado: r.status === 401 ? "rechazada" : r.status === 403 ? "sin_permiso" : `http_${r.status}` };
  } catch { return { ok: false, resultado: "sin_conexion" }; }
}
export async function probarTelnyx(): Promise<Prueba> {
  const key = await llaveDe("TELNYX_API_KEY");
  return key ? leerCon(`${API_TELNYX()}/v2/balance`, key) : { ok: false, resultado: "falta" };
}
export async function probarMeta(): Promise<Prueba> {
  const token = await llaveDe("WHATSAPP_TOKEN"), waba = (await llaveDe("WHATSAPP_WABA_ID")) ?? "";
  if (!token) return { ok: false, resultado: "falta_token" };
  if (!/^\d{6,20}$/.test(waba)) return { ok: false, resultado: "falta_waba" };
  return leerCon(`${API_META()}/${VERSION_META}/${waba}?fields=id`, token);
}
