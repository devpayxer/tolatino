import { dosIdiomas } from "@/lib/dos-idiomas";
/* 6g · Lo que la pantalla de la puerta, el modo puerta del panel y el Super Admin comparten (tipos y textos; sin servidor).
   La puerta SOLO escanea (D1): ninguna de estas formas trae montos, teléfonos ni correos (guardián porteroSoloSuEvento). */
export type Bi = { es: string; en: string };
export type Resultado =
  | "valid" | "manual" | "count" | "already_used" | "wrong_event" | "wrong_day" | "not_found" | "forged" | "void" | "refunded"
  | "replaced" | "pending_transfer" | "over_capacity" | "door_closed" | "not_inside" | "no_reentry";
export type Tono = "ok" | "warn" | "bad";

/* El veredicto grande de la puerta: color + palabra + ícono (nunca solo color: accesibilidad). */
/* 24 dic · Por qué algo que se marcó sin señal no contó al subir (la puesta al día del portero). */
export const porQueNoConto = (por: string, es: boolean): string => {
  const M: Record<string, [string, string]> = {
    door_closed: ["Fue después de la hora de cerrar la puerta.", "It was after the door closing time."], not_inside: ["No quedaba nadie adentro por esta puerta.", "Nobody was inside through this door."],
    already_used: ["Ya habían llegado todos los de esa lista.", "Everyone on that RSVP had already arrived."], void: ["Estaba anulado o lo canceló la persona.", "It was void or the person cancelled it."],
    refunded: ["Ese boleto se devolvió.", "That ticket was refunded."], replaced: ["Ese QR ya no valía: el boleto cambió.", "That QR was no longer valid: the ticket changed."], pending_transfer: ["Ese boleto se estaba transfiriendo.", "That ticket was being transferred."],
    wrong_day: ["Es de otro día.", "It is for another day."], wrong_event: ["Es de otro evento.", "It is for another event."], not_found: ["No está en la lista de este evento.", "It is not on this event’s list."], forged: ["El QR no es válido.", "The QR is not valid."] };
  const m = M[por] ?? ["Esta puerta ya no lo recibe.", "This door no longer accepts it."];
  return m[es ? 0 : 1];
};
export const RESULTADO: Record<Resultado, { t: Bi; tono: Tono; icon: string }> = {
  valid: { t: { es: "VÁLIDO", en: "VALID" }, tono: "ok", icon: "check" },
  manual: { t: { es: "ENTRÓ · A MANO", en: "IN · BY HAND" }, tono: "ok", icon: "check" },
  count: { t: { es: "CONTADO", en: "COUNTED" }, tono: "ok", icon: "check" },
  already_used: { t: { es: "YA ENTRÓ", en: "ALREADY IN" }, tono: "bad", icon: "warning" },
  wrong_event: { t: { es: "NO ES DE ESTE EVENTO", en: "NOT FOR THIS EVENT" }, tono: "bad", icon: "ban" },
  wrong_day: { t: { es: "ES DE OTRO DÍA", en: "WRONG DAY" }, tono: "bad", icon: "calendar" },
  not_found: { t: { es: "NO ENCONTRADO", en: "NOT FOUND" }, tono: "bad", icon: "search" },
  forged: { t: { es: "QR NO VÁLIDO", en: "INVALID QR" }, tono: "bad", icon: "ban" },
  void: { t: { es: "ANULADO", en: "VOIDED" }, tono: "bad", icon: "ban" },
  refunded: { t: { es: "DEVUELTO", en: "REFUNDED" }, tono: "bad", icon: "ban" },
  replaced: { t: { es: "QR ANULADO", en: "QR VOIDED" }, tono: "bad", icon: "ban" },
  pending_transfer: { t: { es: "SE ESTÁ TRANSFIRIENDO", en: "BEING TRANSFERRED" }, tono: "bad", icon: "ban" },
  over_capacity: { t: { es: "AFORO LLENO", en: "AT CAPACITY" }, tono: "bad", icon: "users" },
  door_closed: { t: { es: "LA PUERTA YA CERRÓ", en: "DOOR IS CLOSED" }, tono: "bad", icon: "clock" },
  not_inside: { t: { es: "NO ESTÁ ADENTRO", en: "NOT INSIDE" }, tono: "warn", icon: "warning" },
  no_reentry: { t: { es: "SIN REENTRADA", en: "NO RE-ENTRY" }, tono: "bad", icon: "ban" },
};
/* Qué hacer en cada caso (una línea, sin culpar a nadie). */
export const QUE_HACER: Partial<Record<Resultado, Bi>> = {
  already_used: { es: "No lo dejes pasar otra vez.", en: "Do not let it in again." },
  wrong_event: { es: "Ese boleto es de otro evento.", en: "That ticket is for another event." },
  not_found: { es: "No es un boleto de To’Latino. Búscalo por nombre si dice que compró.", en: "Not a To’Latino ticket. Search by name if they say they bought one." },
  forged: { es: "La firma no es de To’Latino: el QR fue alterado o es falso. No entra.", en: "The signature is not To’Latino’s: the QR was altered or is fake. No entry." },
  void: { es: "Ese boleto se anuló. No entra.", en: "That ticket was voided. No entry." },
  refunded: { es: "Ese boleto se devolvió. No entra.", en: "That ticket was refunded. No entry." },
  replaced: { es: "Ese QR ya no vale: el boleto se transfirió o se reemitió. Pídele el QR nuevo.", en: "That QR is no longer valid: the ticket was transferred or reissued. Ask for the new QR." },
  pending_transfer: { es: "El dueño lo está mandando a otra persona. Hasta que se reciba o se deshaga, no entra.", en: "The owner is sending it to someone else. Until it is received or undone, no entry." },
  over_capacity: { es: "Deja entrar a medida que salgan, o manda a la otra puerta.", en: "Let people in as others leave, or send them to the other door." },
  door_closed: { es: "Pasó la hora de cerrar la puerta que puso el organizador.", en: "Past the door closing time the organizer set." },
  not_inside: { es: "No hay nadie adentro con ese boleto.", en: "Nobody is inside with that ticket." },
  no_reentry: { es: "Este evento no permite salir y volver a entrar.", en: "This event does not allow re-entry." },
};

/* Lo que devuelve un escaneo. «pregunta» = antes de marcar (grupo o pedir ID): la puerta confirma con «Entró» y cuántos. */
export type VistaEscaneo = {
  id: string; res: Resultado; tono: Tono; dir: "in" | "out";
  /* Entran ahora (k) de cuántas entradas trae el boleto (de); cuántos entraron ya en total hoy. */
  k: number; de: number; entraron: number;
  nombre: string | null; tipo: string | null; code: string | null; cortesia: boolean; transferido: boolean;
  mesa: { zona: string; numero: number | null } | null; edad: number; pideId: boolean;
  /* YA ENTRÓ: por qué puerta y a qué hora (la última entrada), y quién lo escaneó (nombre + inicial) y hace cuántos minutos (la pantalla de la puerta). */
  ya: { puerta: string; hora: string; quien?: string | null; hace?: number | null } | null;
  /* ES DE OTRO DÍA: los días en que sí vale. */
  vale: string | null;
  reentrada: boolean;
  /* DEVUELTO: el día en que se devolvió («jue 10 dic»), para «Ese boleto se devolvió el …». */
  devuelto?: string | null;
  /* Encargo «app del portero»: el boleto (para marcar la llegada de su mesa) y lo que se le entrega a esa mesa (nombre y cuántos); nunca montos. */
  tid?: string | null; entregas?: { nombre: string; de: number }[];
  /* 6h · Lo decidió el teléfono sin señal (se sube con la cola al volver la señal; el servidor tiene la última palabra). */
  sinSenal?: boolean;
};
export type Pregunta = { id: string; quedan: number; de: number; entraron: number; nombre: string | null; tipo: string | null; mesa: string | null;
  /* Los últimos 4 del código (nunca el código entero): «VIP · ··8841». */
  code?: string | null; edad: number; pideId: boolean; cortesia: boolean; transferido: boolean; reentrada: boolean;
  /* 6h · Sin señal: un QR firmado por To'Latino que no está en la lista de este teléfono (se vendió después de la última lista). */
  fuera?: boolean };
export type ResEscaneo = { ok: true; v: VistaEscaneo } | { ok: true; pregunta: Pregunta } | { ok: false; msg: Bi; cerrada?: boolean };

/* Por qué se deshace la llegada de una mesa: se guarda la CLAVE (undo_reason), el texto sale de aquí en ES/EN. */
export const MOTIVOS_DESHACER: { k: string; l: Bi }[] = [
  { k: "error", l: { es: "La marqué por error", en: "I marked it by mistake" } },
  { k: "no_llego", l: { es: "Esa mesa todavía no llega", en: "That table has not arrived yet" } },
];

/* La cabecera viva (SSE): adentro, entraron, los que se esperan, rechazados y repetidos, aforo. */
export type Resumen = { adentro: number; entraron: number; esperados: number; faltan: number; rechazados: number; repetidos: number; aforo: number; pct: number; alerta: boolean; lleno: boolean; alertaPct: number };

export type FilaPuerta = {
  kind: "ticket" | "rsvp"; id: string; nombre: string; tipo: string; code: string | null; de: number; entraron: number; adentro: number;
  estado: "valid" | "used" | "void" | "refunded" | "replaced" | "going" | "attended" | "expired" | "cancelled" | "pending";
  mesa: string | null; cortesia: boolean; otroDia: string | null;
  /* El número de mesa que ya le dio la puerta (solo los boletos de mesa). */
  numero?: number | null;
  /* El cursor de «Ver más» (orden|t|id). */
  cursor?: string;
};

/* 6h · Las incidencias que abre sola la base al subir la cola sin conexión (no se eligen en la puerta). */
export const INCIDENCIAS_AUTO: Record<"duplicado" | "sin_valor", { l: Bi; icon: string }> = {
  duplicado: { l: { es: "Entró dos veces (sin conexión)", en: "Got in twice (offline)" }, icon: "ticket" },
  sin_valor: { l: { es: "Entró sin conexión con un boleto que ya no valía", en: "Got in offline with a ticket that was no longer valid" }, icon: "ban" },
};
export const INCIDENCIAS: { k: "duplicado" | "edad" | "seguridad" | "devolucion" | "otro"; l: Bi; icon: string }[] = [
  { k: "duplicado", l: { es: "Boleto duplicado", en: "Duplicate ticket" }, icon: "ticket" },
  { k: "edad", l: { es: "Edad o identificación", en: "Age or ID" }, icon: "shield" },
  { k: "seguridad", l: { es: "Seguridad", en: "Security" }, icon: "emergency" },
  { k: "devolucion", l: { es: "Pide devolución", en: "Wants a refund" }, icon: "card" },
  { k: "otro", l: { es: "Otra cosa", en: "Something else" }, icon: "info" },
];
export const MOTIVOS_MANUAL: { k: string; l: Bi }[] = [
  { k: "sin_qr", l: { es: "No trajo el QR", en: "No QR with them" } },
  { k: "no_lee", l: { es: "El QR no se lee", en: "QR won't scan" } },
  { k: "sin_bateria", l: { es: "Teléfono sin batería", en: "Phone is dead" } },
  { k: "otro", l: { es: "Otro motivo", en: "Other reason" } },
];
/* 23 dic (EVT-12) · Una puerta se identifica por su clave (`id`: lo que guarda la base en door_name, con lo que se cuenta y se mira su aforo), nunca por el texto del idioma:
   «Principal» y «Main» son la misma puerta. La base hace la misma cuenta (0817 › puerta_clave). Guardián puertaPorSuClave. */
export const PUERTAS_SUGERIDAS: { id: string; l: Bi }[] = [
  { id: "Principal", l: { es: "Principal", en: "Main" } }, { id: "VIP", l: { es: "VIP", en: "VIP" } }, { id: "Terraza", l: { es: "Terraza", en: "Terrace" } }, { id: "Lateral", l: { es: "Lateral", en: "Side" } },
];
const sugerida = (x: string) => { const k = x.toLowerCase(); return PUERTAS_SUGERIDAS.find((p) => [p.id, p.l.es, p.l.en].some((y) => y.toLowerCase() === k)); };
/* La clave de lo que se tocó o se escribió, en cualquiera de los dos idiomas; una puerta con nombre propio es su nombre (hasta 30). */
export function puertaClave(texto: unknown): string {
  const x = String(texto ?? "").replace(/\s+/g, " ").trim().slice(0, 30).trim();
  return sugerida(x)?.id ?? x;
}
/* Cómo se lee esa puerta en el idioma de quien mira. */
export function puertaNombre(clave: string, es: boolean): string {
  const p = sugerida(clave);
  return p ? (es ? p.l.es : p.l.en) : clave;
}

/* 6h · Lo que chocó al subir la cola (pantalla 24 «Volvió la señal»): un boleto que entró dos veces; la primera cuenta. `aqui` = la de este
   teléfono. De la persona, nombre + inicial y los últimos 4 del código. */
export type LadoChoque = { puerta: string; hora: string; quien: string | null; aqui: boolean; sinSenal: boolean };
export type Choque = { id: string; nombre: string; c4: string; primero: LadoChoque; repetido: LadoChoque };

/* Hora corta 12 h desde «HH:MM» (la de la ciudad, ya convertida en el servidor). */
export function hora12(hhmm: string | null | undefined): string {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return "";
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
/* La hora con segundos (la auditoría del Super Admin: «11:23:41 PM»). */
export function hora12s(hhmmss: string | null | undefined): string {
  if (!hhmmss || !/^\d{1,2}:\d{2}:\d{2}$/.test(hhmmss)) return "";
  const [h = 0, m = 0, x = 0] = hhmmss.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
/* Nombre + inicial (lo único que ve la puerta de una persona). Una cortesía muestra el nombre que puso el organizador. */
export function nombreCorto(nombre: string | null | undefined, apellido?: string | null): string {
  const p = String(nombre ?? "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!p.length) return "—";
  const ap = apellido != null ? String(apellido).trim() : p.length > 1 ? p[p.length - 1]! : "";
  return ap ? `${p[0]} ${ap.slice(0, 1).toUpperCase()}.` : p[0]!;
}

/* 6h · Cómo se lee una incidencia en la puerta, el panel y el Super Admin (las automáticas con las dos puertas y horas). */
export type IncidenciaVista = { kind: string; nota: string; code: string | null; quien: string; puerta: string | null; auto?: boolean; aPuerta?: string | null; aHora?: string | null; gPuerta?: string | null; gHora?: string | null; res?: Resultado | null };
export function textoIncidencia(x: IncidenciaVista, es: boolean): { t: string; s: string; icon: string } {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), pn = (p: string | null | undefined) => (p ? puertaNombre(p, es) : "—");
  if (x.auto && (x.kind === "duplicado" || x.kind === "sin_valor")) {
    const A = INCIDENCIAS_AUTO[x.kind];
    const linea = x.kind === "duplicado"
      ? E2(`Entró por ${pn(x.aPuerta)} a las ${x.aHora ?? "—"}; ya había entrado por ${pn(x.gPuerta)} a las ${x.gHora ?? "—"}.`, `Got in through ${pn(x.aPuerta)} at ${x.aHora ?? "—"}; already in through ${pn(x.gPuerta)} at ${x.gHora ?? "—"}.`)
      : E2(`Entró por ${pn(x.aPuerta)} a las ${x.aHora ?? "—"} sin señal; al subir: ${x.res ? RESULTADO[x.res].t.es : "no valía"}.`, `Got in through ${pn(x.aPuerta)} at ${x.aHora ?? "—"} offline; on upload: ${x.res ? RESULTADO[x.res].t.en : "not valid"}.`);
    return { t: es ? A.l.es : A.l.en, s: [linea, x.code].filter(Boolean).join(" · "), icon: A.icon };
  }
  const I = INCIDENCIAS.find((o) => o.k === x.kind);
  return { t: I ? (es ? I.l.es : I.l.en) : x.kind, s: [x.nota, x.code, `${x.quien}${x.puerta ? ` · ${pn(x.puerta)}` : ""}`].filter(Boolean).join(" · "), icon: I?.icon ?? "info" };
}
/* Un escaneo en «últimos en la puerta»: el resultado vigente, y si fue sin conexión o quedó repetido. */
export function lineaUltimo(x: { res: Resultado; k: number; dir: string; puerta: string; offline?: boolean; repetido?: boolean; desviado?: boolean }, es: boolean): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const r = x.repetido ? E2("REPETIDO", "REPEATED") : es ? RESULTADO[x.res].t.es : RESULTADO[x.res].t.en;
  return `${r}${x.k > 1 ? ` · ${x.k}` : ""}${x.dir === "out" ? E2(" · salida", " · exit") : ""} · ${puertaNombre(x.puerta, es)}${x.offline ? E2(" · sin conexión", " · offline") : ""}${x.desviado ? E2(" · reloj desviado", " · clock off") : ""}`;
}

/* S-67 · Qué aparato es (aparato_clase de la base, por cómo se presentó al entrar en la cuenta). */
export const APARATO: Record<string, Bi> = { iphone: { es: "un iPhone", en: "an iPhone" }, ipad: { es: "un iPad", en: "an iPad" }, android: { es: "un Android", en: "an Android" }, mac: { es: "una Mac", en: "a Mac" },
  windows: { es: "una computadora con Windows", en: "a Windows computer" }, linux: { es: "una computadora", en: "a computer" }, cros: { es: "una Chromebook", en: "a Chromebook" }, otro: { es: "otro aparato", en: "another device" } };
