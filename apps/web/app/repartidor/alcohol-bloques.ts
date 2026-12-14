/* 9al-8 · La revisión de la identificación en la puerta (pedido con alcohol), como bloques del panel del repartidor. Puro: no lee ni escribe nada.
   Comparado con DoorDash (escanea la identificación y, si no se puede, «devolver a la tienda» y no se paga la entrega) y Uber Eats (revisa la
   fecha de nacimiento en la puerta y, sin identificación válida, se devuelve): aquí se teclea lo que se ve, el servidor decide, y solo «ok» deja entregar. */
import { RESULTADO_PUERTA, TIPO_ID, estadoFecha, fechaParaEnviar, fechaTecleada } from "@/lib/alcohol-pantallas";
import type { EntradaRevision } from "@/lib/alcohol-id";
import type { MiRampVista } from "@/lib/alcohol-ramp-estado";
export type { MiRampVista };

type Dos = (a: string, b: string) => string;
export type RevForm = {
  vista: boolean | null; motivo: "sin_id" | "se_nego" | "no_esta" | ""; tipo: string; estado: string; nac: string; vence: string;
  foto: boolean; nombre: boolean; sobrio: boolean; res: string;
};
export const REV_VACIA: RevForm = { vista: null, motivo: "", tipo: "", estado: "", nac: "", vence: "", foto: false, nombre: false, sobrio: false, res: "" };

/* Lo que se manda al servidor, o null mientras falte algo. */
export function entradaDeRevision(f: RevForm): EntradaRevision | null {
  if (f.vista === false) return f.motivo ? { vista: false, motivo: f.motivo } : null;
  if (f.vista !== true) return null;
  const nac = fechaParaEnviar(f.nac), vence = fechaParaEnviar(f.vence);
  if (!f.tipo || !nac || !vence || (f.estado !== "" && !/^[A-Za-z]{2}$/.test(f.estado))) return null;
  return { vista: true, tipo: f.tipo as never, estado: f.estado || null, nacimiento: nac, vence, fotoCoincide: f.foto, nombreCoincide: f.nombre, sobrio: f.sobrio };
}

type P = {
  E2: Dos; es: boolean; x: { alcohol: boolean; revisionOk: boolean; vuelta: boolean }; f: RevForm; set: (p: Partial<RevForm>) => void; pend: boolean;
  guardar: () => void; volver: () => void;
};
export function bloquesRevisionId({ E2, es, x, f, set, pend, guardar, volver }: P): Record<string, unknown>[] {
  const B: Record<string, unknown>[] = [];
  B.push({ type: "group", k: E2("ALCOHOL · IDENTIFICACIÓN EN LA PUERTA", "ALCOHOL · ID AT THE DOOR") });
  B.push({ type: "note", tone: "warn", icon: "shield", t: E2("Este pedido lleva alcohol. Se entrega en la mano a la persona que lo pidió, con su identificación a la vista. Nunca se deja en la puerta.", "This order has alcohol. Hand it to the person who ordered it, with their ID in view. Never leave it at the door.") });
  if (x.vuelta) { B.push({ type: "note", tone: "danger", icon: "warning", t: E2("No se entrega. Vuelve a la tienda con el pedido: el negocio ya lo sabe.", "Do not hand it over. Take it back to the store: the business already knows.") }); return B; }
  if (x.revisionOk) { B.push({ type: "note", tone: "ok", icon: "check", t: RESULTADO_PUERTA.ok![es ? "es" : "en"] }); return B; }
  const res = f.res && f.res !== "ok" ? RESULTADO_PUERTA[f.res] : null;
  if (res) {
    B.push({ type: "note", tone: "danger", icon: "warning", t: res[es ? "es" : "en"] });
    B.push({ type: "acts", items: [{ l: E2("Volver a la tienda con el pedido", "Take it back to the store"), v: "primary", icon: "truck", off: pend, onClick: volver }] });
    return B;
  }
  B.push({ type: "chips", k: E2("¿QUÉ PASÓ?", "WHAT HAPPENED?"), items: [
    { l: E2("Me mostró su identificación", "They showed their ID"), v: f.vista === true ? "selected" : "filter", onClick: () => set({ vista: true, motivo: "" }) },
    { l: E2("No tiene identificación", "No ID"), v: f.motivo === "sin_id" ? "selected" : "filter", onClick: () => set({ vista: false, motivo: "sin_id" }) },
    { l: E2("No quiso mostrarla", "Would not show it"), v: f.motivo === "se_nego" ? "selected" : "filter", onClick: () => set({ vista: false, motivo: "se_nego" }) },
    { l: E2("No estaba la persona", "The person was not there"), v: f.motivo === "no_esta" ? "selected" : "filter", onClick: () => set({ vista: false, motivo: "no_esta" }) },
  ] });
  if (f.vista === true) {
    B.push({ type: "chips", k: E2("TIPO DE IDENTIFICACIÓN", "TYPE OF ID"), items: TIPO_ID.map(([k, l]) => ({ l: l[es ? "es" : "en"], v: f.tipo === k ? "selected" : "filter", onClick: () => set({ tipo: k }) })) });
    const aviso = (t: string) => (t && estadoFecha(t) !== "ok" && t.length === 10 ? E2("Esa fecha no existe.", "That date does not exist.") : E2("MM/DD/AAAA", "MM/DD/YYYY"));
    B.push({ type: "field", k: E2("FECHA DE NACIMIENTO · COMO SALE EN LA IDENTIFICACIÓN", "DATE OF BIRTH · AS SHOWN ON THE ID"), val: f.nac, im: "numeric", max: 10, help: aviso(f.nac), onChange: (v: string) => set({ nac: fechaTecleada(v) }) });
    B.push({ type: "field", k: E2("VENCE", "EXPIRES"), val: f.vence, im: "numeric", max: 10, help: aviso(f.vence), onChange: (v: string) => set({ vence: fechaTecleada(v) }) });
    B.push({ type: "field", k: E2("ESTADO · DOS LETRAS · OPCIONAL", "STATE · TWO LETTERS · OPTIONAL"), val: f.estado, max: 2, onChange: (v: string) => set({ estado: v.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase() }) });
    B.push({ type: "chips", k: E2("CONFIRMA", "CONFIRM"), items: [
      { l: E2("La foto es la persona", "The photo is the person"), v: f.foto ? "selected" : "filter", onClick: () => set({ foto: !f.foto }) },
      { l: E2("El nombre coincide con el pedido", "The name matches the order"), v: f.nombre ? "selected" : "filter", onClick: () => set({ nombre: !f.nombre }) },
      { l: E2("Se ve sobrio", "They appear sober"), v: f.sobrio ? "selected" : "filter", onClick: () => set({ sobrio: !f.sobrio }) },
    ] });
    B.push({ type: "note", tone: "ink", icon: "info", t: E2("Las fechas no se guardan: solo queda el resultado. Si algo no coincide, el pedido vuelve a la tienda.", "The dates are not kept: only the result is. If something does not match, the order goes back to the store.") });
  }
  B.push({ type: "acts", items: [{ l: E2("Guardar revisión", "Save the check"), v: "primary", icon: "check", off: pend || entradaDeRevision(f) === null, onClick: guardar }] });
  return B;
}

/* 9al-13 · Cuenta › Constancia RAMP: por cada negocio donde reparte, el estado de su constancia (en revisión, aprobada hasta…, rechazada con el motivo,
   vencida). Solo se ve: la sube su negocio (0443) y la aprueba To’Latino. Sin la aprobada y vigente no recibe pedidos con alcohol de ese negocio. Puro. */
const diaRamp = (iso: string | null, es: boolean) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString(es ? "es-US" : "en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).replace(/\./g, "") : "—");
export function bloquesMiRamp({ E2, es, ramp }: { E2: Dos; es: boolean; ramp: MiRampVista[] }): Record<string, unknown>[] {
  if (!ramp.length) return [];
  const TAG: Record<MiRampVista["estado"], [string, string]> = { aprobada: [E2("APROBADA", "APPROVED"), "signal"], vencida: [E2("VENCIDA", "EXPIRED"), "danger"], revision: [E2("EN REVISIÓN", "IN REVIEW"), "neutral"], rechazada: [E2("RECHAZADA", "REJECTED"), "danger"], sin: [E2("SIN CONSTANCIA", "NO CERTIFICATE"), "neutral"] };
  return [{ type: "rows", k: E2("CONSTANCIA RAMP · ALCOHOL", "RAMP CERTIFICATE · ALCOHOL"), items: ramp.map((r) => {
    const v = diaRamp(r.vence, es);
    const s = r.estado === "aprobada" ? E2(`Puedes llevar alcohol de este negocio · vence el ${v}${r.renovacion ? " · renovación en revisión" : ""}`, `You can carry this business’s alcohol · expires ${v}${r.renovacion ? " · renewal in review" : ""}`)
      : r.estado === "vencida" ? E2(`Venció el ${v}: no recibes pedidos con alcohol. Pídele a tu negocio que suba la vigente.`, `Expired on ${v}: you get no alcohol orders. Ask your business to upload the current one.`)
      : r.estado === "revision" ? E2(`To’Latino la está revisando · vence el ${v}. Mientras tanto no recibes pedidos con alcohol.`, `To’Latino is reviewing it · expires ${v}. Until then you get no alcohol orders.`)
      : r.estado === "rechazada" ? E2(`No se aprobó${r.rechazo ? `: ${r.rechazo.es.toLowerCase()}` : ""}. Tu negocio puede subir otra.`, `Not approved${r.rechazo ? `: ${r.rechazo.en.toLowerCase()}` : ""}. Your business can upload another.`)
      : E2("Sin constancia: no recibes pedidos con alcohol. La sube tu negocio.", "No certificate: you get no alcohol orders. Your business uploads it.");
    return { key: `ramp-${r.negocio}`, icon: "shield", t: r.nombre, s, tag: TAG[r.estado][0], tone: TAG[r.estado][1], compact: true, chev: false };
  }) }, { type: "note", tone: "ink", icon: "lock", t: E2("La foto de tu constancia solo la ve To’Latino para revisarla. Tu negocio ve el estado; el cliente, nada.", "Only To’Latino sees the photo of your certificate, to review it. Your business sees the status; the customer, nothing.") }];
}
