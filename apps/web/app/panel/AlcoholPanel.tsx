"use client";
/* 9al-7 (plan docs/diseno/plan/alcohol.md §7.1; maqueta app/diseno-alcohol/AlcoholPanel.tsx) · El alcohol en el panel del negocio, con los bloques del panel
   (PanelBloques), sin pieza nueva:
   · Entrega › Alcohol: la licencia de licor (enviar, estado real, historial, renovar), la regla de su tipo de licencia (horas y límites, solo lectura) y lo
     que To'Latino enciende (vender, recoger, equipo, DoorDash: hoy apagado en producción por el candado; los interruptores del negocio llegan con 0442).
   · Lo que vendes › un artículo › Alcohol: clase, contenido, unidades y grado; bloqueado sin licencia vigente.
   · Un pedido con alcohol para recoger: «Revisar identificación» antes de «Lo recogió» (la base no deja marcarlo sin una revisión en regla).
   · Cobros: las cifras de los pedidos con alcohol.
   Como DoorDash (Merchant Portal › alcohol: la licencia se sube y la revisa el equipo; la ID se revisa en el mostrador antes de entregar), Uber Eats Manager
   (artículos marcados 21+ con su tipo; horas por la ley local) e Instacart (el límite por pedido sale de la ley, no lo pone la tienda). */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { AlcPanel, PedidoAlc } from "@/lib/panel-alcohol";
import { CLASES_ALCOHOL, CLASE_ALCOHOL_NOMBRE, ESTADO_LICENCIA_ALCOHOL, EVENTO_LICENCIA_ALCOHOL, horaDeMinuto, mlAOz, vendeConEstado, type ClaseAlcohol } from "@/lib/alcohol-comun";
import { fechaTecleada, RESULTADO_ID_CORTO, TIPO_ID_NOMBRE } from "@/lib/admin-alcohol-comun";
import { usd } from "@/lib/dinero-comun";
import { vigenciaDeRevision } from "@/lib/alcohol-pantallas";
import { alcArticulo, alcLicEnviar, alcLicRenovar, alcRampRetirar, alcRevisar, alcSugerido, alcVolvio } from "./acciones-alcohol";
import type { SugPanel } from "@/lib/onb/alta-catalogo";
import type { Ctx } from "./Panel";
import { enteroDe, leerDecimal, leerEntero, malEscrito, noSiMal, tecleo } from "@/lib/numero-escrito";

type Tr = [number, number] | null;
const tramo = (c: Ctx, t: Tr) => (t ? `${horaDeMinuto(t[0])} – ${horaDeMinuto(t[1])}` : c.E2("Cerrado", "Closed"));
const dia = (c: Ctx, iso: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString(c.es ? "es-US" : "en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).replace(/\./g, "") : "—");
const cuando = (c: Ctx, iso: string) => new Date(iso).toLocaleString(c.es ? "es-US" : "en-US", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }).replace(/\./g, "");
const bi = (c: Ctx, x: { es: string; en: string }) => (c.es ? x.es : x.en);
const puedeLic = (c: Ctx) => !c.d.soloVer && (c.d.kind === "owner" || c.d.partes.includes("all") || c.d.partes.includes("page"));

/* ── Entrega › Alcohol ── */
type LicF = { tipo: string; numero: string; lid: string; vence: string; renueva: string };
export function alcoholEntrega(c: Ctx): (Bloque | null)[] {
  const A = c.alc;
  if (!A) return [];
  const { E2 } = c, L = A.lic, est = L?.estado ?? "sin", R = A.regla;
  const F = c.form<LicF>(`alc:lic:${c.d.id}`, { tipo: "", numero: "", lid: "", vence: "", renueva: "" }), v = F.d;
  const out: (Bloque | null)[] = [{ type: "group", k: E2("ALCOHOL", "ALCOHOL") }];
  if (A.pausa) out.push({ type: "note", tone: "danger", icon: "lock", t: E2(`To’Latino pausó tu alcohol: no se muestra ni se vende. Motivo: ${A.pausa.texto}. Si no estás de acuerdo, escríbenos en Ayuda.`, `To’Latino paused your alcohol: it is hidden and not sold. Reason: ${A.pausa.texto}. If you disagree, write to us in Help.`) });
  const tag: [string, string] = est === "revision" ? [E2("EN REVISIÓN", "IN REVIEW"), "pro"] : est === "vencida" || est === "no_vale" ? [bi(c, ESTADO_LICENCIA_ALCOHOL[est]).toUpperCase(), "danger"] : est === "por_vencer" ? [E2("VENCE PRONTO", "EXPIRES SOON"), "pro"] : est === "verificada" ? [E2("VERIFICADA", "VERIFIED"), "signal"] : [E2("SIN LICENCIA", "NO LICENSE"), "neutral"];
  out.push(est === "verificada" ? { type: "note", tone: "ok", icon: "check", t: E2(`Verificada contra el registro del PLCB hasta el ${dia(c, L!.vence)}. Vence en ${L!.dias} días.`, `Verified against the PLCB registry until ${dia(c, L!.vence)}. Expires in ${L!.dias} days.`) }
    : est === "por_vencer" ? { type: "note", tone: "warn", icon: "clock", t: E2(`Tu licencia vence en ${L!.dias} días (${dia(c, L!.vence)}). Sube la renovación antes de esa fecha: después, el alcohol se pausa solo.`, `Your license expires in ${L!.dias} days (${dia(c, L!.vence)}). Send the renewal before then: after that, alcohol pauses on its own.`) }
    : est === "vencida" ? { type: "note", tone: "danger", icon: "lock", t: E2(`Tu licencia venció el ${dia(c, L!.vence)}. El alcohol está pausado: no se muestra ni se vende.`, `Your license expired on ${dia(c, L!.vence)}. Alcohol is paused: it is hidden and not sold.`) }
    : est === "revision" ? { type: "note", tone: "info", icon: "clock", t: E2("Tu licencia está en revisión. Te avisamos cuando se verifique. Mientras tanto, el alcohol no se vende.", "Your license is in review. We tell you when it is verified. Until then, alcohol is not sold.") }
    : est === "no_vale" ? { type: "note", tone: "danger", icon: "warning", t: E2("No pudimos verificar tu licencia. Revisa el aviso que te llegó y envíala otra vez.", "We could not verify your license. Check the notice you got and send it again.") }
    : { type: "note", tone: "info", icon: "law", t: E2("Con una licencia de licor verificada y vigente puedes marcar artículos con alcohol. Sin ella, no.", "With a verified, current liquor license you can mark alcohol items. Without one, you can’t.") });
  if (L) {
    out.push({ type: "rows", items: [{ key: "lic", icon: "verified", t: E2("Licencia de licor", "Liquor license"), s: `${L.numero ?? "—"}${L.lid ? ` · LID ${L.lid}` : ""} · ${E2("vence", "expires")} ${dia(c, L.vence)}`, tag: tag[0], tone: tag[1], compact: true, chev: false }] },
      { type: "kv", cols: 2, items: [
        { k: E2("TIPO", "TYPE"), v: bi(c, A.tipos.find((t) => t.key === L.tipo)?.t ?? { es: L.tipo, en: L.tipo }) },
        { k: E2("PERMISOS", "PERMITS"), v: [E2("Cerveza", "Beer"), L.vino ? E2("Vino", "Wine") : null, L.rtd ? E2("Listas para tomar", "Ready-to-drink") : null, L.domingo ? E2("Domingo", "Sunday") : null].filter(Boolean).join(" · ") },
        { k: E2("VENCE", "EXPIRES"), v: dia(c, L.vence), fg: est === "vencida" ? "var(--tl-danger)" : undefined },
        { k: E2("RENOVACIÓN", "RENEWAL"), v: L.renovacion ? E2(`Enviada · vence ${dia(c, L.renovacion.vence)}`, `Sent · expires ${dia(c, L.renovacion.vence)}`) : "—" }] });
    if (A.historial.length) out.push({ type: "timeline", k: E2("HISTORIAL", "HISTORY"), items: A.historial.slice(0, 6).map((h, i) => ({ t: bi(c, EVENTO_LICENCIA_ALCOHOL[h.kind]), s: `${cuando(c, h.at)}${h.motivo ? ` · ${h.motivo}` : ""}`, now: i === 0 })) });
  }
  // Enviar (sin licencia o la que no se pudo verificar) o renovar (por vencer o vencida, sin renovación enviada).
  if (puedeLic(c) && (!L || est === "sin" || est === "no_vale")) {
    const ok = !!v.tipo && v.numero.trim().length >= 1 && /^\d{2}\/\d{2}\/\d{4}$/.test(v.vence);
    out.push({ type: "chips", k: E2("TIPO DE LICENCIA", "LICENSE TYPE"), items: A.tipos.map((t) => ({ l: bi(c, t.t), v: v.tipo === t.key ? "selected" : "filter", onClick: () => F.set({ tipo: t.key }) })) },
      { type: "field", k: E2("NÚMERO DE LICENCIA", "LICENSE NUMBER"), val: v.numero, max: 40, ph: "R-12345", onChange: (x) => F.set({ numero: x.replace(/[^A-Za-z0-9 #./-]/g, "").slice(0, 40) }), help: E2("Tal como sale en el documento.", "Exactly as it appears on the document.") },
      { type: "field", k: E2("LID · OPCIONAL", "LID · OPTIONAL"), val: v.lid, max: 10, im: "numeric", onChange: (x) => F.set({ lid: x.replace(/\D/g, "").slice(0, 10) }), help: E2("El número del registro del PLCB. To’Latino lo compara con el registro.", "The PLCB registry number. To’Latino checks it against the registry.") },
      { type: "field", k: E2("VENCE", "EXPIRES"), val: v.vence, max: 10, im: "numeric", ph: E2("MM/DD/AAAA", "MM/DD/YYYY"), onChange: (x) => F.set({ vence: fechaTecleada(x) }) },
      { type: "acts", items: [{ l: E2("Enviar a verificar", "Send for verification"), v: "primary", icon: "law", off: c.pending || !ok, onClick: () => c.run(() => alcLicEnviar(c.d.id, v), E2("Enviada. Dos personas de To’Latino la verifican; te avisamos.", "Sent. Two people at To’Latino verify it; we will let you know."), () => F.set({ tipo: "", numero: "", lid: "", vence: "" })) }] });
  } else if (puedeLic(c) && L && (est === "por_vencer" || est === "vencida" || est === "verificada") && !L.renovacion) {
    const ok = /^\d{2}\/\d{2}\/\d{4}$/.test(v.renueva);
    out.push({ type: "field", k: E2("RENOVAR · NUEVA FECHA DE VENCIMIENTO", "RENEW · NEW EXPIRATION DATE"), val: v.renueva, max: 10, im: "numeric", ph: E2("MM/DD/AAAA", "MM/DD/YYYY"), onChange: (x) => F.set({ renueva: fechaTecleada(x) }),
      help: E2("Sigues vendiendo con la fecha de hoy hasta que To’Latino verifique la nueva.", "You keep selling with today’s date until To’Latino verifies the new one.") },
      { type: "acts", items: [{ l: E2("Enviar renovación", "Send renewal"), v: est === "verificada" ? "secondary" : "primary", icon: "check", off: c.pending || !ok, onClick: () => c.run(() => alcLicRenovar(c.d.id, v.renueva), E2("Renovación enviada. Te avisamos cuando se verifique.", "Renewal sent. We will let you know when it is verified."), () => F.set({ renueva: "" })) }] });
  }
  if (R) {
    const lim = (k: ClaseAlcohol) => (R.ml[k] ? E2(`Hasta ${mlAOz(R.ml[k])} oz por pedido`, `Up to ${mlAOz(R.ml[k])} oz per order`) : E2("No se vende por la app", "Not sold through the app"));
    out.push({ type: "kv", cols: 2, items: [
      { k: E2("HORAS DE TU LICENCIA · LUN A SÁB", "YOUR LICENSE HOURS · MON TO SAT"), v: tramo(c, R.horas["1"]) }, { k: E2("DOMINGO", "SUNDAY"), v: L?.domingo ? tramo(c, R.horasDomingo) : tramo(c, R.horas["7"]) },
      ...CLASES_ALCOHOL.map((k) => ({ k: bi(c, CLASE_ALCOHOL_NOMBRE[k]).toUpperCase(), v: lim(k) }))] },
      { type: "note", tone: "info", icon: "lock", t: E2("Las horas y los límites los fija la regla de tu tipo de licencia. Solo To’Latino las cambia, con motivo. Si algo no te cuadra, escríbele a Soporte.", "Hours and limits come from your license type’s rule. Only To’Latino changes them, with a reason. If something doesn’t look right, write to Support.") });
  }
  out.push({ type: "rows", k: E2("VENTA POR LA APP", "SALES THROUGH THE APP"), items: [
    { key: "r", icon: "bag", t: E2("Para recoger", "Pickup"), s: E2("Revisas la identificación en el mostrador, antes de entregar.", "You check ID at the counter before handing it over."), tag: E2("LO ENCIENDE TO’LATINO", "TO’LATINO TURNS IT ON"), tone: "neutral", compact: true, chev: false },
    { key: "e", icon: "truck", t: E2("Entrega con mi equipo", "Delivery with my team"), s: E2("Solo repartidores tuyos con constancia RAMP vigente.", "Only your own drivers with a current RAMP certificate."), tag: E2("LO ENCIENDE TO’LATINO", "TO’LATINO TURNS IT ON"), tone: "neutral", compact: true, chev: false },
    { key: "d", icon: "truck", t: E2("Entrega con DoorDash", "Delivery with DoorDash"), s: E2("No lleva alcohol.", "Does not carry alcohol."), tag: E2("APAGADO", "OFF"), tone: "neutral", compact: true, chev: false }] },
    { type: "note", tone: "warn", icon: "shield", t: E2("Un pedido con alcohol nunca se deja en la puerta: se entrega en mano a una persona de 21 años o más que muestre su identificación.", "An alcohol order is never left at the door: it is handed to a person aged 21 or older who shows ID.") },
    { type: "note", tone: "ink", icon: "shield", t: E2("Un pedido con alcohol se cobra completo a nombre de tu negocio, con tu licencia. To’Latino es la plataforma: no vende ni distribuye alcohol.", "An alcohol order is charged in full in your business’s name, under your license. To’Latino is the platform: it does not sell or distribute alcohol.") });
  out.push(...rampBloques(c));
  return out;
}

/* ── 9al-13 · Entrega › Alcohol › Constancia RAMP de tus repartidores ── el estado de cada repartidor activo (nunca la foto: la ve solo To’Latino, quien la
   revisa), subir la constancia (foto o PDF y su vencimiento) y retirarla. Sin «alcohol.entrega» en la ciudad no se sube. Lo decide la base (0443). */
type RampF = { vence: string; archivo: File | null };
const RAMP_TAG: Record<string, [string, string, string]> = { aprobada: ["APROBADA", "APPROVED", "signal"], vencida: ["VENCIDA", "EXPIRED", "danger"], revision: ["EN REVISIÓN", "IN REVIEW", "pro"], rechazada: ["RECHAZADA", "REJECTED", "danger"], sin: ["SIN CONSTANCIA", "NO CERTIFICATE", "neutral"] };
const isoDeTecleada = (v: string) => (/^\d{2}\/\d{2}\/\d{4}$/.test(v) ? `${v.slice(6)}-${v.slice(0, 2)}-${v.slice(3, 5)}` : null);
async function subirConstancia(negocio: string, driver: string, vence: string, archivo: File): Promise<{ ok: boolean; mensaje?: { es: string; en: string } }> {
  const fd = new FormData();
  // Seguridad · S-08 · negocio, repartidor y vencimiento van en la dirección: el servidor decide antes de recibir el archivo (el cuerpo solo lo lleva a él).
  fd.append("constancia", archivo, archivo.name || "constancia");
  const r = await fetch(`/api/alcohol/ramp?${new URLSearchParams({ negocio, repartidor: driver, vence })}`, { method: "POST", body: fd, credentials: "same-origin" }).catch(() => null);
  const j = r ? ((await r.json().catch(() => null)) as { ok: boolean; mensaje?: { es: string; en: string } } | null) : null;
  return j ?? { ok: false, mensaje: { es: "No se pudo subir. Revisa tu señal e inténtalo otra vez.", en: "Could not upload. Check your signal and try again." } };
}
function rampBloques(c: Ctx): Bloque[] {
  const R = c.alc?.ramp;
  if (!R || (!R.on && R.repartidores.every((x) => x.estado === "sin"))) return [];
  const { E2 } = c, puede = !c.d.soloVer && R.on, abre = c.ui.rampAbre as string | undefined;
  const out: Bloque[] = [{ type: "group", k: E2("CONSTANCIA RAMP DE TUS REPARTIDORES", "YOUR DRIVERS’ RAMP CERTIFICATES") },
    { type: "note", tone: "info", icon: "shield", t: E2("Solo lleva alcohol el repartidor de tu equipo con su constancia RAMP del PLCB aprobada y vigente. Súbela tú; To’Latino la revisa. Al vencer, deja de recibir pedidos con alcohol solo.", "Only a driver on your team with an approved, current PLCB RAMP certificate carries alcohol. You upload it; To’Latino reviews it. When it expires, they stop getting alcohol orders on their own.") }];
  if (!R.on) out.push({ type: "note", tone: "warn", icon: "lock", t: E2("La entrega de alcohol todavía no está encendida en tu ciudad: por ahora no se suben constancias.", "Alcohol delivery is not on in your city yet: certificates can’t be uploaded for now.") });
  if (!R.repartidores.length) { out.push({ type: "empty", icon: "truck", t: E2("Sin repartidores en tu equipo", "No drivers on your team"), s: E2("Invita a tu repartidor en Tus repartidores; después sube su constancia aquí.", "Invite your driver in Your drivers; then upload their certificate here.") }); return out; }
  out.push({ type: "rows", items: R.repartidores.map((x): Fila => {
    const [tes, ten, tone] = RAMP_TAG[x.estado]!;
    const s = x.estado === "aprobada" ? E2(`Puede llevar alcohol · vence el ${dia(c, x.vence)}${x.renovacion ? " · renovación en revisión" : ""}`, `Can carry alcohol · expires ${dia(c, x.vence)}${x.renovacion ? " · renewal in review" : ""}`)
      : x.estado === "vencida" ? E2(`Venció el ${dia(c, x.vence)}: no lleva alcohol. Sube la vigente.`, `Expired on ${dia(c, x.vence)}: does not carry alcohol. Upload the current one.`)
      : x.estado === "revision" ? E2(`To’Latino la está revisando · vence el ${dia(c, x.vence)}`, `To’Latino is reviewing it · expires ${dia(c, x.vence)}`)
      : x.estado === "rechazada" ? E2(`No se aprobó${x.rechazo ? `: ${x.rechazo.es.toLowerCase()}` : ""}. Sube otra.`, `Not approved${x.rechazo ? `: ${x.rechazo.en.toLowerCase()}` : ""}. Upload another.`)
      : E2("No lleva alcohol hasta que su constancia esté aprobada.", "Does not carry alcohol until their certificate is approved.");
    const acts: NonNullable<Fila["acts"]> = [];
    if (puede && x.estado !== "revision" && !x.renovacion) acts.push({ l: x.estado === "aprobada" ? E2("Renovar", "Renew") : E2("Subir", "Upload"), v: abre === x.driver ? "primary" : "secondary", icon: "image", off: c.pending, onClick: () => c.setUi({ rampAbre: abre === x.driver ? null : x.driver, rampF: null }) });
    if (!c.d.soloVer && x.certId && (x.estado === "aprobada" || x.estado === "revision" || x.estado === "vencida")) acts.push({ l: E2("Retirar", "Withdraw"), v: "secondary", off: c.pending,
      onClick: () => { if (window.confirm(E2(`¿Retirar la constancia de ${x.nombre}? Desde ya no lleva alcohol de tu negocio.`, `Withdraw ${x.nombre}’s certificate? From now on they don’t carry alcohol for your business.`))) void c.run(() => alcRampRetirar(c.d.id, x.estado === "revision" ? x.revisionId ?? x.certId! : x.certId!), E2("Retirada. Ya no lleva alcohol de tu negocio.", "Withdrawn. They no longer carry alcohol for your business.")); } });
    return { key: x.driver, icon: "truck", t: x.nombre, s, tag: c.es ? tes : ten, tone, compact: true, chev: false, acts: acts.length ? acts : undefined };
  }) });
  const sel = abre ? R.repartidores.find((x) => x.driver === abre) : null;
  if (sel && puede) {
    const v: RampF = { vence: "", archivo: null, ...((c.ui.rampF as Partial<RampF> | undefined) ?? {}) }, set = (p: Partial<RampF>) => c.setUi({ rampF: { ...v, ...p } });
    const iso = isoDeTecleada(v.vence), ok = !!iso && !!v.archivo;
    out.push({ type: "group", k: E2(`CONSTANCIA DE ${sel.nombre.toUpperCase()}`, `${sel.nombre.toUpperCase()}’S CERTIFICATE`) },
      { type: "rows", items: [{ key: "f", icon: "image", t: v.archivo ? v.archivo.name || E2("Archivo elegido", "File chosen") : E2("Foto o PDF de la constancia", "Photo or PDF of the certificate"),
        s: v.archivo ? E2("Listo para enviar. Solo lo ve To’Latino.", "Ready to send. Only To’Latino sees it.") : E2("Que se lean el nombre, el número y la fecha. Máximo 10 MB.", "The name, number and date must be readable. 10 MB max."), compact: true, chev: false,
        acts: [{ l: v.archivo ? E2("Cambiar", "Change") : E2("Elegir", "Choose"), v: "secondary", icon: "image", off: c.pending, onClick: () => c.pickFiles(false, (fs) => set({ archivo: fs[0] ?? null }), "image/jpeg,image/png,image/webp,application/pdf") }] }] },
      { type: "field", k: E2("VENCE", "EXPIRES"), val: v.vence, max: 10, im: "numeric", ph: E2("MM/DD/AAAA", "MM/DD/YYYY"), onChange: (x) => set({ vence: fechaTecleada(x) }), help: E2("La fecha que dice la constancia.", "The date on the certificate.") },
      { type: "acts", items: [{ l: E2("Enviar a revisión", "Send for review"), v: "primary", icon: "check", off: c.pending || !ok,
        onClick: () => { if (iso && v.archivo) void c.run(() => subirConstancia(c.d.id, sel.driver, iso, v.archivo!) as never, E2("Enviada. To’Latino la revisa y te avisamos.", "Sent. To’Latino reviews it and we let you know."), () => c.setUi({ rampAbre: null, rampF: null })); } },
        { l: E2("Cancelar", "Cancel"), v: "secondary", off: c.pending, onClick: () => c.setUi({ rampAbre: null, rampF: null }) }] });
  }
  return out;
}

/* Lo que trae: mililitros por unidad, unidades del paquete y grado (los mismos campos al clasificar un artículo y al agregar una bebida sugerida). */
function medida(c: Ctx, v: { mlUnidad: string; unidades: string; abv: string }, set: (p: Partial<{ mlUnidad: string; unidades: string; abv: string }>) => void, ml: number): Bloque[] {
  const { E2 } = c;
  return [
    { type: "field", k: E2("CONTENIDO DE CADA UNIDAD", "CONTENT OF EACH UNIT"), val: v.mlUnidad, onChange: (x) => set({ mlUnidad: tecleo(x) }), im: "numeric", suf: "ml", max: 7, help: malEscrito(E2, v.mlUnidad, leerEntero) ?? (enteroDe(v.mlUnidad) > 0 ? `${mlAOz(enteroDe(v.mlUnidad))} oz` : undefined )},
    { type: "field", k: E2("UNIDADES EN EL PAQUETE", "UNITS IN THE PACK"), val: v.unidades, onChange: (x) => set({ unidades: tecleo(x) }), im: "numeric", max: 4, help: malEscrito(E2, v.unidades, leerEntero) ?? (ml >= 30 ? E2(`En total ${ml} ml por cada uno que se vende`, `In total ${ml} ml per one sold`) : undefined )},
    { type: "field", k: E2("GRADO ALCOHÓLICO · OPCIONAL", "ALCOHOL BY VOLUME · OPTIONAL"), val: v.abv, help: malEscrito(E2, v.abv, (t) => leerDecimal(t, { decimales: 1 })), onChange: (x) => set({ abv: tecleo(x) }), im: "decimal", suf: "% ALC", max: 6 }];
}

/* ── Lo que vendes › un artículo › Alcohol ── */
type ArtF = { clase: string; mlUnidad: string; unidades: string; abv: string };
export function alcoholArticulo(c: Ctx, iid: string): (Bloque | null)[] {
  const A = c.alc;
  if (!A || iid === "new") return [];
  const { E2 } = c, cur = A.articulos[iid] ?? null, vende = !!A.lic && vendeConEstado(A.lic.estado) && !A.pausa;
  const out: (Bloque | null)[] = [{ type: "group", k: E2("ALCOHOL", "ALCOHOL") }];
  if (A.pausados.includes(iid)) out.push({ type: "note", tone: "danger", icon: "lock", t: E2("To’Latino pausó el alcohol de este artículo: no se muestra ni se vende. Si no estás de acuerdo, escríbenos en Ayuda.", "To’Latino paused this item’s alcohol: it is hidden and not sold. If you disagree, write to us in Help.") });
  if (!vende) {
    out.push({ type: "note", tone: cur ? "danger" : "info", icon: "lock", t: cur ? E2("El alcohol está pausado: tu licencia de licor no está vigente. Renuévala en Entrega › Alcohol para volver a vender este artículo.", "Alcohol is paused: your liquor license is not current. Renew it in Delivery › Alcohol to sell this item again.")
      : E2("Para marcar un artículo con alcohol necesitas tu licencia de licor verificada y vigente.", "To mark an item as alcohol you need your liquor license verified and current."), cta: E2("Ir a Entrega", "Go to Delivery"), onCta: () => c.go("dlv") });
    if (cur) out.push({ type: "kv", cols: 2, items: [{ k: E2("CLASE", "CLASS"), v: bi(c, CLASE_ALCOHOL_NOMBRE[cur.clase]) }, { k: E2("CONTENIDO", "CONTENT"), v: `${cur.ml} ml` }, { k: E2("GRADO ALCOHÓLICO", "ALCOHOL BY VOLUME"), v: cur.abv != null ? `${cur.abv} %` : "—" }] });
    return out;
  }
  const F = c.form<ArtF>(`alc:art:${iid}`, { clase: cur?.clase ?? "", mlUnidad: cur ? String(cur.ml) : "", unidades: "1", abv: cur?.abv != null ? String(cur.abv) : "" }), v = F.d;
  const ml = enteroDe(v.mlUnidad) * enteroDe(v.unidades, 1), ok = !!v.clase && enteroDe(v.mlUnidad) >= 30 && enteroDe(v.unidades, 1) >= 1;
  out.push({ type: "chips", k: E2("CLASE", "CLASS"), help: E2("DEFINE QUÉ LÍMITE Y QUÉ HORAS LE TOCAN", "SETS ITS LIMIT AND HOURS"), items: CLASES_ALCOHOL.map((k) => ({ l: bi(c, CLASE_ALCOHOL_NOMBRE[k]), v: v.clase === k ? "selected" : "filter", onClick: () => F.set({ clase: k }) })) },
    ...medida(c, v, F.set, ml),
    { type: "note", tone: "info", icon: "shield", t: E2("Se muestra «21+» en este artículo y se pide la identificación de quien recibe. No entra en EBT. Mientras la venta por la app siga apagada, se compra en tu tienda.", "This item shows “21+” and the recipient’s ID is checked. It is never EBT. While app sales stay off, it is bought in your store.") },
    { type: "acts", items: [{ l: E2("Guardar alcohol", "Save alcohol"), v: "primary", icon: "check", off: c.pending || !ok, onClick: () => c.run(() => noSiMal([v.abv, leerDecimal]) ?? alcArticulo(c.d.id, iid, v), E2("Guardado. Este artículo es 21+.", "Saved. This item is 21+.")) },
      ...(cur ? [{ l: E2("Quitar el alcohol", "Remove alcohol"), v: "secondary", off: c.pending, onClick: () => c.run(() => alcArticulo(c.d.id, iid, null), E2("Ya no está marcado como alcohol. Sigue siendo 21+ y solo en la tienda.", "No longer marked as alcohol. It stays 21+ and in store only.")) }] : [])] });
  return out;
}

/* CA-7a, porción C (regla 4) · Las bebidas sugeridas van aparte de la lista: piden licencia vigente y su medida. La clase la dice el sugerido. Al crearla se abre para
   ponerle precio. Sin sugeridos de alcohol (o con la categoría apagada) no sale nada. */
type SugF = { mlUnidad: string; unidades: string; abv: string };
export function alcoholSugeridos(c: Ctx, S: SugPanel | null | undefined): Bloque[] {
  const A = c.alc, L = S?.alc ?? [];
  if (!A || !S || !L.length) return [];
  const { E2, ui } = c, vende = !!A.lic && vendeConEstado(A.lic.estado) && !A.pausa, P = L.filter((t) => !S.tiene.includes(t.id));
  const out: Bloque[] = [{ type: "group", k: E2("BEBIDAS CON ALCOHOL SUGERIDAS", "SUGGESTED ALCOHOLIC DRINKS") }];
  if (!vende) return [...out, { type: "note", tone: "info", icon: "lock", t: E2(`Hay ${L.length} para tu negocio. Para agregarlas necesitas tu licencia de licor verificada y vigente.`, `There are ${L.length} for your business. To add them you need your liquor license verified and current.`), cta: E2("Ir a Entrega", "Go to Delivery"), onCta: () => c.go("dlv") }];
  if (!P.length) return [...out, { type: "note", tone: "ok", icon: "check", t: E2("Ya ofreces todas las bebidas sugeridas.", "You already offer every suggested drink.") }];
  const abre = P.find((t) => t.id === ui.alcSug), todas = !!ui.alcSugTodas, ver = todas ? P : P.filter((t, i) => i < 5 || t === abre);
  const clase = (t: (typeof P)[number]) => { const n = CLASE_ALCOHOL_NOMBRE[t.clase as ClaseAlcohol]; return n ? bi(c, n) : ""; };
  out.push({ type: "rows", items: ver.map((t): Fila => ({ key: `sga${t.id}`, imgIni: (t.name.es || "?").slice(0, 1).toUpperCase(), imgW: "44px", t: bi(c, t.name), s: `${clase(t)} · 21+`, chev: false,
    tag: abre === t ? E2("ELEGIDA", "PICKED") : E2("AGREGAR", "ADD"), tone: "action", ...(abre === t ? { bd: "1.5px solid var(--tl-ink)" } : {}), onClick: () => c.setUi({ alcSug: abre === t ? null : t.id }) })) });
  if (P.length > 5) out.push({ type: "acts", items: [{ l: todas ? E2("Ver menos", "Show less") : E2(`Ver las ${P.length} bebidas`, `See all ${P.length} drinks`), v: "secondary", onClick: () => c.setUi({ alcSugTodas: !todas }) }] });
  if (!abre) return out;
  const F = c.form<SugF>(`alc:sug:${abre.id}`, { mlUnidad: "", unidades: "1", abv: "" }), v = F.d, ml = enteroDe(v.mlUnidad) * enteroDe(v.unidades, 1), ok = enteroDe(v.mlUnidad) >= 30 && enteroDe(v.unidades, 1) >= 1;
  out.push({ type: "group", k: `${bi(c, abre.name)} · ${clase(abre)}`.toUpperCase() }, ...medida(c, v, F.set, ml),
    { type: "note", tone: "info", icon: "shield", t: E2("Entra como 21+, solo en la tienda y sin EBT. Después le pones tu precio.", "It is added as 21+, in store only and not EBT. Then you set your price.") },
    { type: "acts", items: [{ l: E2("Agregar bebida", "Add drink"), v: "primary", icon: "plus", off: c.pending || !ok,
      onClick: () => c.run(() => noSiMal([v.abv, leerDecimal]) ?? alcSugerido(c.d.id, abre.id, v), E2(`«${abre.name.es}» agregada: ponle tu precio.`, `“${abre.name.en}” added: set your price.`), (r) => { c.setUi({ alcSug: null }); if (r.id) c.det(`item:${r.id}`); }) }] });
  return out;
}

/* ── Un pedido con alcohol para recoger: revisar la identificación en el mostrador ── */
type RevF = { que: "" | "vista" | "sin_id" | "se_nego" | "no_esta"; tipo: string; estado: string; nac: string; vence: string; foto: boolean; nombre: boolean; sobrio: boolean };
const REV0: RevF = { que: "", tipo: "", estado: "", nac: "", vence: "", foto: false, nombre: false, sobrio: false };
export function alcoholPedido(c: Ctx, P: PedidoAlc): (Bloque | null)[] {
  const { E2 } = c, rec = P.modo !== "delivery";
  const out: (Bloque | null)[] = [{ type: "group", k: E2("ALCOHOL · 21+", "ALCOHOL · 21+") }];
  // 9al-8 · «En regla» con su vigencia: una revisión «ok» vale alcohol_id_vigencia_min minutos; pasado ese plazo la base frena «Lo recogió» y «Entregado».
  const okRev = P.revisiones.find((r) => r.resultado === "ok"), vig = P.ok && okRev ? vigenciaDeRevision(okRev.at, P.vigMin, Date.now()) : null;
  if (P.ok && vig?.estado === "vencida") out.push({ type: "note", tone: "warn", icon: "clock", t: E2(`La revisión de identificación pasó de ${P.vigMin} minutos y ya no vale: hay que revisarla otra vez. Hasta entonces el sistema no deja entregarlo.`, `The ID check is older than ${P.vigMin} minutes and no longer counts: it has to be checked again. Until then the system will not let it be handed over.`) });
  else out.push({ type: "note", tone: P.ok ? (vig?.estado === "por_vencer" ? "warn" : "ok") : "warn", icon: "shield", t: P.ok ? (vig?.estado === "por_vencer"
      ? E2(`Identificación en regla. Entrégalo ya: la revisión vale ${vig.quedan} min más.`, `ID checked and in order. Hand it over now: the check is good for ${vig.quedan} more min.`)
      : E2("Identificación en regla. Ya puedes entregarlo.", "ID checked and in order. You can hand it over now."))
    : rec ? E2("Antes de entregarlo, revisa la identificación de quien recoge. Sin una revisión en regla, «Lo recogió» no se puede tocar.", "Before handing it over, check the pickup person’s ID. Without a passing check, “Picked up” can’t be tapped.")
      : E2("Quien lo lleva revisa la identificación en la puerta. Tú ves el resultado aquí.", "Whoever delivers checks ID at the door. You see the result here.") });
  if (P.revisiones.length) out.push({ type: "rows", k: E2("REVISIONES", "CHECKS"), items: P.revisiones.slice(0, 5).map((r): Fila => ({ key: r.id, icon: r.resultado === "ok" ? "check" : "warning",
    t: bi(c, RESULTADO_ID_CORTO[r.resultado] ?? { es: r.resultado, en: r.resultado }), s: `${r.tipo ? `${bi(c, TIPO_ID_NOMBRE[r.tipo] ?? { es: r.tipo, en: r.tipo })} · ` : ""}${r.donde === "mostrador" ? E2("en el mostrador", "at the counter") : E2("en la puerta", "at the door")} · ${cuando(c, r.at)}`,
    tag: r.resultado === "ok" ? E2("EN REGLA", "PASSED") : E2("NO SE ENTREGA", "DO NOT HAND OVER"), tone: r.resultado === "ok" ? "signal" : "danger", compact: true, chev: false })) });
  // 9al-13 · La vuelta: con una revisión que no pasó, «Volvió a la tienda» (a domicilio) o «Se queda en la tienda» (mostrador). El botón sale solo cuando la regla
  // de volvioALaTienda lo deja (la misma, preguntada en el servidor); si todavía no, se dice por qué. Al confirmar se cierra como devuelto.
  const V = P.vuelta;
  if (V && !c.d.soloVer) {
    const dom = V.modo === "delivery";
    if (V.puede) out.push({ type: "note", tone: "warn", icon: "truck", t: dom ? (V.avisada ? E2("El repartidor avisó que vuelve con el pedido. Cuando el alcohol esté de vuelta en tu tienda, confírmalo: se cierra como devuelto, el alcohol no se le cobra al cliente y lo demás sí.", "The driver said they are bringing the order back. When the alcohol is back in your store, confirm it: it closes as returned, the customer isn’t charged for the alcohol and the rest is charged.")
        : E2("La identificación no pasó y el repartidor ya no puede avisar. Cuando el alcohol esté de vuelta en tu tienda, confírmalo.", "The ID didn’t pass and the driver can no longer report it. When the alcohol is back in your store, confirm it."))
      : E2("La identificación no pasó: el alcohol se queda en la tienda. Confírmalo; lo demás se entrega y se cobra.", "The ID didn’t pass: the alcohol stays in the store. Confirm it; the rest is handed over and charged.") },
      { type: "acts", items: [{ l: dom ? E2("Volvió a la tienda", "Back at the store") : E2("Se queda en la tienda", "Stays in the store"), v: "primary", icon: "check", off: c.pending,
        onClick: () => c.run(() => alcVolvio(c.d.id, P.numero), (r: { mensaje?: { es: string; en: string } }) => (r?.mensaje ? bi(c, r.mensaje) : undefined)) }] });
    else out.push({ type: "note", tone: "info", icon: "clock", t: E2(`La identificación no pasó y el repartidor vuelve con el pedido. «Volvió a la tienda» se activa cuando avise que lo trae, o a los ${V.esperaMin} minutos de la revisión.`, `The ID didn’t pass and the driver is bringing the order back. “Back at the store” turns on when they report it, or ${V.esperaMin} minutes after the check.`) });
  }
  if (!rec || P.ok || !P.listo || c.d.soloVer) return out;
  const v = { ...REV0, ...((c.ui.alcRev as Partial<RevF> | undefined) ?? {}) }, set = (p: Partial<RevF>) => c.setUi({ alcRev: { ...v, ...p } });
  out.push({ type: "chips", k: E2("REVISAR IDENTIFICACIÓN", "CHECK ID"), items: ([["vista", E2("Me la mostró", "They showed it")], ["sin_id", E2("No tiene", "Doesn’t have one")], ["se_nego", E2("No quiso mostrarla", "Wouldn’t show it")], ["no_esta", E2("No es la persona del pedido", "Not the person on the order")]] as [RevF["que"], string][])
    .map(([k, l]) => ({ l, v: v.que === k ? "selected" : "filter", onClick: () => set({ que: k }) })) });
  if (v.que === "vista") {
    out.push({ type: "chips", k: E2("QUÉ IDENTIFICACIÓN", "WHICH ID"), items: Object.entries(TIPO_ID_NOMBRE).map(([k, n]) => ({ l: bi(c, n), v: v.tipo === k ? "selected" : "filter", onClick: () => set({ tipo: k }) })) },
      { type: "field", k: E2("FECHA DE NACIMIENTO", "DATE OF BIRTH"), val: v.nac, max: 10, im: "numeric", ph: E2("MM/DD/AAAA", "MM/DD/YYYY"), onChange: (x) => set({ nac: fechaTecleada(x) }), help: E2("Se usa para calcular la edad y no se guarda.", "Used to work out the age and not stored.") },
      { type: "field", k: E2("VENCE", "EXPIRES"), val: v.vence, max: 10, im: "numeric", ph: E2("MM/DD/AAAA", "MM/DD/YYYY"), onChange: (x) => set({ vence: fechaTecleada(x) }), help: E2("No se guarda: solo si está vigente.", "Not stored: only whether it is current.") },
      { type: "field", k: E2("ESTADO · OPCIONAL", "STATE · OPTIONAL"), val: v.estado, max: 2, ph: "PA", onChange: (x) => set({ estado: x.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase() }) },
      { type: "rows", items: [
        { key: "f", icon: "image", t: E2("La foto es de la persona", "The photo is of the person"), tgOn: v.foto, onTg: () => set({ foto: !v.foto }), compact: true, chev: false },
        { key: "n", icon: "edit", t: E2("El nombre es el del pedido", "The name matches the order"), tgOn: v.nombre, onTg: () => set({ nombre: !v.nombre }), compact: true, chev: false },
        { key: "s", icon: "shield", t: E2("No se ve bajo los efectos del alcohol", "Does not appear intoxicated"), tgOn: v.sobrio, onTg: () => set({ sobrio: !v.sobrio }), compact: true, chev: false }] });
  }
  const listo = v.que === "vista" ? !!v.tipo && /^\d{2}\/\d{2}\/\d{4}$/.test(v.nac) && /^\d{2}\/\d{2}\/\d{4}$/.test(v.vence) : !!v.que;
  const entrada = v.que === "vista" ? { vista: true as const, tipo: v.tipo as never, estado: v.estado || null, nacimiento: v.nac, vence: v.vence, fotoCoincide: v.foto, nombreCoincide: v.nombre, sobrio: v.sobrio }
    : { vista: false as const, motivo: (v.que || "sin_id") as "sin_id" | "se_nego" | "no_esta" };
  out.push({ type: "acts", items: [{ l: E2("Guardar revisión", "Save check"), v: "primary", icon: "shield", off: c.pending || !listo,
    onClick: () => c.run(() => alcRevisar(c.d.id, P.numero, entrada), (r: { mensaje?: { es: string; en: string } }) => (r?.mensaje ? bi(c, r.mensaje) : undefined), () => c.setUi({ alcRev: null })) }] });
  return out;
}

/* ── Cobros › pedidos con alcohol ── */
export function alcoholCobros(c: Ctx): (Bloque | null)[] {
  const K = c.alc?.cifras;
  if (!K || !K.pedidos30) return [];
  const { E2 } = c;
  return [{ type: "group", k: E2("PEDIDOS CON ALCOHOL · 30 DÍAS", "ALCOHOL ORDERS · 30 DAYS") },
    { type: "kpis", cols: c.desk ? "repeat(3,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
      { k: E2("PEDIDOS", "ORDERS"), v: String(K.pedidos30) }, { k: E2("COBRADO A TU NOMBRE", "CHARGED IN YOUR NAME"), v: usd(K.cobrado30) },
      { k: E2("NO ENTREGADOS POR LA IDENTIFICACIÓN", "NOT HANDED OVER (ID CHECK)"), v: String(K.noEntregados30), s: E2("devueltos y cancelados", "returned and cancelled") }] },
    { type: "note", tone: "info", icon: "info", t: E2("Cada pedido con alcohol se cobra a nombre de tu negocio. Si no se entrega por la identificación, la bebida vuelve cerrada a tu estante.", "Each alcohol order is charged in your business’s name. If it is not handed over for lack of ID, the drink comes back sealed to your shelf.") }];
}
export type { AlcPanel };
