"use client";
/* Puerta · flujo completo · LA APP DEL PORTERO (To'Latino Puerta), compuesta con DATOS DE EJEMPLO (solo /diseno-puerta, fuera de producción; nada llama al servidor).
   El marco es el de la app real (Marco.tsx: cabecera oscura con las cifras en vivo y la hoja clara con los bloques del sistema; EstadoPuerta; BottomNav).
   Escanear y su resultado van a pantalla completa y oscuros, con las piezas nuevas de piezas.tsx (para aprobar). La puerta SOLO escanea (D1): ninguna pantalla
   trae montos, teléfonos de clientes ni correos; de cada persona se ve el nombre y la inicial. */
import { BottomNav, Button, Icon, PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import type { ReactNode } from "react";
import { Cabeza, Hoja, kpiOscuro } from "@/app/(puerta)/puerta/Marco";
import { EstadoPuerta } from "@/app/(puerta)/puerta/sin-conexion/Estado";
import type { EstadoLocal } from "@/app/(puerta)/puerta/sin-conexion/usePuertaLocal";
import { Cifras, Descarga, Entregas, Pulgar, Ultimo, Veredicto, Visor, type VeredictoProps as VeredictoP, type VisorProps as VisorP } from "@tolatino/ui";
import type { Ctx, Pantalla } from "./tipos";

const MONO = "'JetBrains Mono',ui-monospace,monospace";
const nada = () => undefined;
const EVT = (c: Ctx) => c.E2("Noche de Bachata · Aniversario", "Bachata Night · Anniversary");
const NEG = "La Terraza Club";
/* El estado de la puerta (lo que da usePuertaLocal): en línea y al día, o sin señal con escaneos por subir. La lista es de las 10:38 PM (hora de Hazleton). */
const linea = (x: Partial<EstadoLocal> = {}): EstadoLocal => ({ listo: true, preparando: false, n: 438, lista: "2026-12-13T03:38:00Z", enLinea: true, desde: null, porSubir: 0, avisoMin: 10, sincronizado: 1, error: null, tz: "America/New_York", revocada: false, ...x });

type Tab = "escanear" | "buscar" | "lista" | "mesas" | "mas";
function Nav({ c, tab }: { c: Ctx; tab: Tab }) {
  return (
    <div style={{ position: "fixed", insetInline: 0, bottom: 0, zIndex: 40 }}>
      <BottomNav items={[{ id: "escanear", label: c.E2("ESCANEAR", "SCAN"), icon: "grid" }, { id: "buscar", label: c.E2("BUSCAR", "SEARCH"), icon: "search" }, { id: "lista", label: c.E2("LISTA", "LIST"), icon: "users" },
        { id: "mesas", label: c.E2("MESAS", "TABLES"), icon: "drink" }, { id: "mas", label: c.E2("MÁS", "MORE"), icon: "more" }]} active={tab} onChange={nada} homeIndicator={false} translucent={false} />
    </div>);
}
/* Las tres cifras de la cabecera a las 10:42 PM (o las de las 11:24 PM, con el aforo al 92 %). */
const kp = (c: Ctx, tarde: boolean | "fin" = false) => tarde === "fin"
  ? [kpiOscuro(c.E2("ADENTRO", "INSIDE"), "12", c.E2("de 450", "of 450")), kpiOscuro(c.E2("FALTAN", "TO COME"), "7", c.E2("de 438", "of 438")), kpiOscuro(c.E2("RECHAZADOS", "REJECTED"), "14", c.E2("4 repetidos", "4 repeats"))]
  : tarde
  ? [kpiOscuro(c.E2("ADENTRO", "INSIDE"), "414", c.E2("de 450", "of 450"), "warn"), kpiOscuro(c.E2("FALTAN", "TO COME"), "17", c.E2("de 438", "of 438")), kpiOscuro(c.E2("RECHAZADOS", "REJECTED"), "12", c.E2("4 repetidos", "4 repeats"))]
  : [kpiOscuro(c.E2("ADENTRO", "INSIDE"), "286", c.E2("de 450", "of 450")), kpiOscuro(c.E2("FALTAN", "TO COME"), "147", c.E2("de 438", "of 438")), kpiOscuro(c.E2("RECHAZADOS", "REJECTED"), "9", c.E2("3 repetidos", "3 repeats"))];

/* Una pantalla de lista: cabecera oscura con las cifras + la hoja con los bloques + la barra de abajo. */
function Lista({ c, tab, B, tarde, estado }: { c: Ctx; tab: Tab; B: Bloque[]; tarde?: boolean | "fin"; estado?: EstadoLocal }) {
  return (
    <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <Cabeza eye={`${c.E2("PUERTA PRINCIPAL", "MAIN DOOR")} · ${NEG.toUpperCase()}`} t={EVT(c)} kpis={kp(c, tarde)}>
        <EstadoPuerta x={estado ?? linea()} es={c.es} />
      </Cabeza>
      <Hoja pb={110}><PanelBloques bloques={B} h1={22} /></Hoja>
      <Nav c={c} tab={tab} />
    </div>);
}
/* Una pantalla de antes de abrir la puerta (entrar, mis eventos, elegir puerta): cabecera oscura + hoja, sin barra. */
function Antes({ eye = "TO’LATINO PUERTA", t, s, B, onBack, children }: { eye?: string; t: string; s?: string; B: Bloque[]; onBack?: boolean; children?: ReactNode }) {
  return (
    <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <Cabeza eye={eye} t={t} s={s} onBack={onBack ? nada : undefined}>{children}</Cabeza>
      {B.length ? <Hoja><PanelBloques bloques={B} h1={22} /></Hoja> : <span style={{ flex: 1 }} />}
    </div>);
}

/* ESCANEAR a pantalla completa: la franja de la puerta, las tres cifras, el estado, la cámara, el último y los tres botones del pulgar. Una sola pantalla, sin desplazar. */
function Escanear({ c, visor, estado, dir = "in", luz = false, tarde, ultimo }: { c: Ctx; visor: VisorP; estado?: EstadoLocal; dir?: "in" | "out"; luz?: boolean | "sugerida"; tarde?: boolean; ultimo?: { t: string; s: string; tono: "ok" | "warn" | "bad" } }) {
  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", background: "var(--tl-dark-1)", color: "var(--tl-white)" }}>
      <div style={{ flex: 1, minHeight: 0, width: "100%", maxWidth: 560, margin: "0 auto", boxSizing: "border-box", padding: "calc(env(safe-area-inset-top, 0px) + 14px) 14px 76px", display: "flex", flexDirection: "column", gap: 9 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
            <span style={{ font: `700 9.5px ${MONO}`, letterSpacing: ".12em", color: "rgba(255,255,255,.66)" }}>{c.E2("PUERTA PRINCIPAL", "MAIN DOOR")}</span>
            <span style={{ font: "800 17px/1.2 Sora,sans-serif", letterSpacing: "-.02em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{EVT(c)}</span>
          </div>
          <span style={{ display: "flex", alignItems: "center", gap: 6, height: 32, padding: "0 10px", borderRadius: 10, background: "var(--tl-dark-2)", border: "1px solid var(--tl-dark-line)", font: `800 10px ${MONO}`, letterSpacing: ".08em", flex: "none" }}><Icon name="shield" size={14} color="var(--tl-pro)" />{c.E2("21+ · PIDE ID", "21+ · CHECK ID")}</span>
        </div>
        <Cifras items={tarde
          ? [{ k: c.E2("ADENTRO", "INSIDE"), v: "450", s: c.E2("de 450", "of 450"), pct: 100, alerta: "bad" }, { k: c.E2("FALTAN", "TO COME"), v: "9" }, { k: c.E2("RECHAZADOS", "REJECTED"), v: "13" }]
          : [{ k: c.E2("ADENTRO", "INSIDE"), v: "286", s: c.E2("de 450", "of 450"), pct: 64 }, { k: c.E2("FALTAN", "TO COME"), v: "147" }, { k: c.E2("RECHAZADOS", "REJECTED"), v: "9" }]} />
        <EstadoPuerta x={estado ?? linea()} es={c.es} />
        <Visor {...visor} />
        {ultimo ? <Ultimo k={c.E2("ÚLTIMO", "LAST")} t={ultimo.t} s={ultimo.s} tono={ultimo.tono} /> : null}
        <Pulgar items={[{ l: luz === true ? c.E2("LUZ ENCENDIDA", "LIGHT ON") : c.E2("LINTERNA", "FLASHLIGHT"), icon: "bolt", on: !!luz, tono: luz === "sugerida" ? "pro" : undefined },
          dir === "in" ? { l: c.E2("ENTRADAS", "ENTRIES"), icon: "check" } : { l: c.E2("SALIDAS", "EXITS"), icon: "right", on: true, tono: "danger" },
          { l: c.E2("BUSCAR", "SEARCH"), icon: "search" }]} />
      </div>
      <Nav c={c} tab="escanear" />
    </div>);
}
const visorListo = (c: Ctx): VisorP => ({ estado: "listo", ayuda: c.E2("Apunta al QR del boleto. Se lee solo.", "Point at the ticket QR. It reads by itself.") });
const ult = (c: Ctx) => ({ t: `Yaritza V. · ${c.E2("VÁLIDO", "VALID")}`, s: "10:41 PM", tono: "ok" as const });

const pieP = (c: Ctx, h = "10:42 PM") => `${c.E2("PUERTA PRINCIPAL", "MAIN DOOR")} · ${h}`;
const sig = (c: Ctx) => ({ l: c.E2("Siguiente", "Next"), icon: "grid" });
const V = (f: (c: Ctx) => VeredictoP) => (c: Ctx): ReactNode => <Veredicto {...f(c)} />;

/* Las filas de la lista y de buscar (FilaPuerta de la app real): nombre e inicial, tipo, los últimos 4 del código y dónde va. */
type Per = [nombre: string, tipo: string, code: string | null, de: number, entraron: number, estado: "falta" | "adentro" | "devuelto" | "anulado" | "transfiere", icon?: string];
const gente = (c: Ctx): Per[] => [
  ["Yaritza V.", c.E2("General", "General"), "··2345", 1, 0, "falta"], ["Rosa A.", c.E2("General", "General"), "··9017", 5, 2, "falta"], ["Carlos M.", c.E2("Mesa VIP · Mesa 12", "VIP table · Table 12"), "··4410", 4, 4, "adentro", "drink"],
  ["Miguel S.", c.E2("VIP", "VIP"), "··8841", 1, 0, "falta"], ["Pedro N.", c.E2("General", "General"), "··5530", 1, 1, "adentro"], ["Kiara B.", c.E2("Cortesía", "Comp"), null, 2, 0, "falta"],
  ["Luis R.", c.E2("General", "General"), "··3306", 1, 0, "devuelto"], ["Daniela R.", c.E2("VIP", "VIP"), "··6128", 1, 1, "adentro"], ["Marisol P.", c.E2("Mesa VIP · Mesa 3", "VIP table · Table 3"), "··7754", 6, 2, "falta", "drink"]];
const filaDe = (c: Ctx, [n, tipo, code, de, ent, st, icon]: Per, acts = true): Fila => {
  const vivo = st === "falta" || st === "adentro", quedan = de - ent;
  const [tag, tone] = st === "devuelto" ? [c.E2("DEVUELTO", "REFUNDED"), "danger"] : st === "anulado" ? [c.E2("ANULADO", "VOIDED"), "danger"] : st === "transfiere" ? [c.E2("SE ESTÁ TRANSFIRIENDO", "BEING TRANSFERRED"), "danger"] : quedan <= 0 ? [c.E2("ADENTRO", "INSIDE"), "signal"] : [c.E2("FALTA", "MISSING"), "neutral"];
  return { key: n, icon: icon ?? "ticket", t: n, compact: true, chev: false, dim: !vivo, s: [tipo, code, de > 1 ? c.E2(`entraron ${ent} de ${de}`, `${ent} of ${de} in`) : null].filter(Boolean).join(" · "), tag, tone,
    acts: acts && vivo && quedan > 0 ? [{ l: c.E2("Dejar entrar", "Let in"), v: "primary", icon: "check", onClick: nada }] : undefined };
};

export const APP: Pantalla[] = [
  /* ── Entrar ── */
  { id: "pta-entrar", donde: "app", grupo: "Entrar", es: "Entrar con el teléfono y el código del SMS", en: "Sign in with phone and SMS code", que: "Nadie escanea de forma anónima: la misma cuenta de To'Latino, por OTP.",
    v: (c) => <Antes t={c.E2("Entra con tu teléfono", "Sign in with your phone")} s={c.E2("La misma cuenta de To’Latino. Nadie escanea en una puerta sin entrar con su cuenta.", "The same To’Latino account. Nobody scans at a door without signing in.")} B={[
      { type: "chips", k: c.E2("IDIOMA", "LANGUAGE"), items: [{ l: "Español", v: c.es ? "selected" : "filter", onClick: nada }, { l: "English", v: c.es ? "filter" : "selected", onClick: nada }] },
      { type: "field", k: c.E2("TU TELÉFONO", "YOUR PHONE"), val: "(570) 555-0142", pre: "+1", im: "tel", onChange: nada },
      { type: "note", tone: "ok", icon: "check", t: c.E2("Te mandamos un código de 6 números por SMS al (570) 555-0142.", "We texted a 6-digit code to (570) 555-0142.") },
      { type: "field", k: c.E2("CÓDIGO DEL SMS · 6 NÚMEROS", "SMS CODE · 6 DIGITS"), val: "482913", im: "numeric", max: 6, help: c.E2("Puedes pedir otro en 0:42", "You can ask for another one in 0:42"), onChange: nada },
      { type: "acts", items: [{ l: c.E2("Entrar", "Sign in"), v: "primary", icon: "check", onClick: nada }, { l: c.E2("Cambiar el teléfono", "Change the phone"), v: "secondary", onClick: nada }] },
      { type: "note", tone: "ink", icon: "shield", t: c.E2("Solo escaneas: en la puerta no se venden boletos. Ves el nombre y la inicial de cada persona, nunca su teléfono ni lo que pagó.", "You only scan: no tickets are sold at the door. You see each person’s first name and initial, never their phone or what they paid.") },
    ]} /> },
  { id: "pta-codigo", donde: "app", grupo: "Entrar", es: "Aceptar la invitación con el código del negocio", en: "Accept the invite with the business code", que: "El código de 6 que el negocio manda por SMS; solo sirve con el teléfono invitado.",
    v: (c) => <Antes t={c.E2("Hola, Junior", "Hi, Junior")} s={c.E2("Escanea los boletos en la puerta. Solo escaneas: en la puerta no se venden boletos.", "Scan tickets at the door. You only scan: no tickets are sold at the door.")} B={[
      { type: "empty", icon: "key", t: c.E2("Todavía no tienes puertas", "You have no doors yet"), s: c.E2("Para escanear en una puerta, el negocio te invita con un código. Escríbelo abajo.", "To scan at a door, the business invites you with a code. Type it below.") },
      { type: "group", k: c.E2("ENTRA CON EL CÓDIGO DEL NEGOCIO", "JOIN WITH THE BUSINESS CODE") },
      { type: "note", tone: "info", icon: "chat", t: c.E2("SMS de To’Latino: «La Terraza Club te invitó a escanear en su puerta. Tu código: K7M2QD. Vale 7 días.»", "Text from To’Latino: “La Terraza Club invited you to scan at its door. Your code: K7M2QD. Valid 7 days.”") },
      { type: "field", k: c.E2("CÓDIGO · 6 LETRAS Y NÚMEROS", "CODE · 6 LETTERS AND NUMBERS"), val: "K7M2QD", onChange: nada },
      { type: "acts", items: [{ l: c.E2("Entrar al equipo de la puerta", "Join the door team"), v: "primary", icon: "check", onClick: nada }] },
      { type: "note", tone: "ink", icon: "shield", t: c.E2("Entraste con (570) 555-0142. El código solo sirve con el teléfono que invitó el negocio.", "Signed in as (570) 555-0142. The code only works with the phone the business invited.") },
      { type: "rows", k: c.E2("AYUDA", "HELP"), items: [{ key: "a", icon: "help", t: c.E2("Cómo funciona la puerta", "How the door works"), s: c.E2("Escanear, sin señal y qué hacer en cada caso.", "Scanning, offline and what to do in each case."), chev: true, onClick: nada }] },
    ]} /> },
  { id: "pta-eventos", donde: "app", grupo: "Entrar", es: "Mis eventos: hoy y los próximos 7 días", en: "My events: today and the next 7 days", que: "Solo lo que le asignaron; el de hoy se abre 2 horas antes de las puertas.",
    v: (c) => <Antes t={c.E2("Hola, Junior", "Hi, Junior")} s={c.E2("Tus puertas de hoy y de la semana.", "Your doors for today and this week.")} B={[
      { type: "rows", k: c.E2("HOY", "TODAY"), items: [{ key: "h", icon: "ticket", t: EVT(c), s: c.E2(`${NEG} · sáb 12 dic · 9:00 PM · puertas 8:00 PM`, `${NEG} · Sat Dec 12 · 9:00 PM · doors 8:00 PM`), tag: c.E2("ABRIR", "OPEN"), tone: "action", chev: true, onClick: nada }] },
      { type: "note", tone: "info", icon: "clock", t: c.E2("Son las 7:46 PM. Abre tu puerta ya: baja la lista mientras tienes buena señal.", "It is 7:46 PM. Open your door now: download the list while the signal is good.") },
      { type: "rows", k: c.E2("PRÓXIMOS · 7 DÍAS", "UPCOMING · 7 DAYS"), items: [
        { key: "p1", icon: "ticket", t: c.E2("Merengue en Vivo", "Live Merengue"), s: c.E2(`${NEG} · vie 18 dic · 10:00 PM · puertas 9:00 PM`, `${NEG} · Fri Dec 18 · 10:00 PM · doors 9:00 PM`), tag: c.E2("PRÓXIMO", "UPCOMING"), tone: "neutral", chev: false, dim: true },
        { key: "p2", icon: "ticket", t: c.E2("Brunch Navideño", "Christmas Brunch"), s: c.E2("El Mesón de Doña Carmen · dom 20 dic · 11:00 AM · puertas 10:30 AM", "El Mesón de Doña Carmen · Sun Dec 20 · 11:00 AM · doors 10:30 AM"), tag: c.E2("PRÓXIMO", "UPCOMING"), tone: "neutral", chev: false, dim: true }] },
      { type: "group", k: c.E2("¿TE INVITÓ OTRO NEGOCIO?", "INVITED BY ANOTHER BUSINESS?") },
      { type: "field", k: c.E2("CÓDIGO · 6 LETRAS Y NÚMEROS", "CODE · 6 LETTERS AND NUMBERS"), val: "", onChange: nada },
      { type: "acts", items: [{ l: c.E2("Entrar al equipo de la puerta", "Join the door team"), v: "primary", icon: "check", off: true, onClick: nada }] },
      { type: "rows", k: c.E2("TUS EQUIPOS DE PUERTA", "YOUR DOOR TEAMS"), items: [NEG, "El Mesón de Doña Carmen"].map((n): Fila => ({ key: n, icon: "store", t: n, chev: false, compact: true, acts: [{ l: c.E2("Salir", "Leave"), v: "secondary", onClick: nada }] })) },
      { type: "rows", k: c.E2("TU CUENTA", "YOUR ACCOUNT"), items: [{ key: "c", icon: "shield", t: c.E2("Mi cuenta y ajustes", "My account and settings"), s: c.E2("Tu teléfono, idioma, privacidad y borrar tu cuenta.", "Your phone, language, privacy and deleting your account."), chev: true, onClick: nada }] },
    ]} /> },
  { id: "pta-puerta", donde: "app", grupo: "Abrir", es: "Elegir la puerta y ver las reglas de la noche", en: "Pick the door and see tonight’s rules", que: "Qué puerta, quién está ya en las otras y las reglas que puso el negocio.",
    v: (c) => <Antes eye={`${NEG.toUpperCase()} · ${c.E2("SÁB 12 DIC", "SAT DEC 12")}`} t={EVT(c)} s={c.E2("Empieza a las 9:00 PM · puertas 8:00 PM", "Starts at 9:00 PM · doors 8:00 PM")} onBack B={[
      { type: "chips", k: c.E2("¿EN QUÉ PUERTA ESTÁS?", "WHICH DOOR ARE YOU AT?"), items: [[c.E2("Principal", "Main"), true], ["VIP", false], [c.E2("Terraza", "Terrace"), false], [c.E2("Lateral", "Side"), false]].map(([l, on]) => ({ l: l as string, v: on ? "selected" : "filter", onClick: nada })) },
      { type: "field", k: c.E2("O ESCRIBE EL NOMBRE · HASTA 30", "OR TYPE THE NAME · UP TO 30"), val: c.E2("Principal", "Main"), max: 30, onChange: nada },
      { type: "rows", k: c.E2("QUIÉN ESTÁ YA EN LA PUERTA", "WHO IS ALREADY AT THE DOOR"), items: [
        { key: "v", icon: "key", t: "Kelvin B.", s: c.E2("Puerta VIP · desde 7:41 PM", "VIP door · since 7:41 PM"), tag: c.E2("ABIERTA", "OPEN"), tone: "signal", compact: true, chev: false }] },
      { type: "rows", k: c.E2("REGLAS DE ESTA NOCHE", "TONIGHT’S RULES"), items: [
        { key: "id", icon: "shield", t: c.E2("Pide ID: 21+", "Check ID: 21+"), s: c.E2("Si no lo muestra, no entra. No se guarda foto del ID.", "If they cannot show it, no entry. No photo of the ID is kept."), compact: true, chev: false },
        { key: "re", icon: "right", t: c.E2("Pueden salir y volver a entrar", "Re-entry allowed"), s: c.E2("Escanea la salida para que el QR deje volver.", "Scan the exit so the QR lets them back in."), compact: true, chev: false },
        { key: "ci", icon: "clock", t: c.E2("La puerta cierra a las 12:00 AM", "The door closes at 12:00 AM"), s: c.E2("Después no entra nadie nuevo.", "No new entries after that."), compact: true, chev: false },
        { key: "af", icon: "users", t: c.E2("Aforo 450 · VIP 100", "Capacity 450 · VIP 100"), s: c.E2("Te avisa al 90 % y se detiene al 100 %.", "It warns at 90% and stops at 100%."), compact: true, chev: false }] },
      { type: "acts", items: [{ l: c.E2("Abrir la puerta y bajar la lista", "Open the door and download the list"), v: "primary", icon: "key", onClick: nada }] },
      { type: "note", tone: "ink", icon: "shield", t: c.E2("Solo escaneas: en la puerta no se venden boletos.", "You only scan: no tickets are sold at the door.") },
    ]} /> },
  { id: "pta-descarga", donde: "app", grupo: "Abrir", es: "Bajar la lista para trabajar sin señal", en: "Download the list to work offline", que: "Cuánto va, qué trae y que la lista va firmada y cifrada. (Pieza nueva: Descarga.)",
    v: (c) => <Antes eye={`${c.E2("PUERTA PRINCIPAL", "MAIN DOOR")} · ${NEG.toUpperCase()}`} t={c.E2("Preparando tu puerta", "Getting your door ready")} s={c.E2("Bajamos la lista a este teléfono para que sigas escaneando aunque se caiga la señal.", "We download the list to this phone so you keep scanning even if the signal drops.")} B={[]}>
      <Descarga k={c.E2("LISTA DE ESTA NOCHE", "TONIGHT’S LIST")} pct={72} t={c.E2("315 de 438 personas", "315 of 438 people")} listo={false}
        filas={[{ icon: "ticket", l: c.E2("Boletos", "Tickets"), v: "315 / 412", ok: false }, { icon: "heart", l: c.E2("Cortesías", "Comps"), v: "26", ok: true }, { icon: "drink", l: c.E2("Mesas y lo que se entrega", "Tables and what is handed out"), v: "10", ok: true }, { icon: "shield", l: c.E2("Reglas de la puerta", "Door rules"), v: "21+", ok: true }]}
        s={c.E2("La lista va firmada y cifrada: solo abre en este teléfono, vale hasta 6 horas después del evento y se borra al cerrar tu puerta.", "The list is signed and encrypted: it only opens on this phone, lasts until 6 hours after the event and is wiped when you close your door.")} />
      <div style={{ display: "flex" }}><Button variant="secondary" size="lg" block icon="grid" disabled style={{ height: 62, borderRadius: 18, font: "800 16px Manrope,sans-serif", background: "var(--tl-dark-2)", color: "rgba(255,255,255,.55)" }}>{c.E2("Empezar a escanear", "Start scanning")}</Button></div>
      <span style={{ font: "600 13px/1.45 Manrope,sans-serif", color: "rgba(255,255,255,.72)", textAlign: "center" }}>{c.E2("Falta poco. Si se corta, sigue sola cuando vuelva la señal.", "Almost there. If it drops, it resumes when the signal is back.")}</span>
    </Antes> },

  /* ── Escanear y sus estados ── */
  { id: "pta-escanear", donde: "app", grupo: "Escanear", es: "Escanear: la cámara a pantalla completa", en: "Scan: full-screen camera", que: "Una sola pantalla sin desplazar: cifras en vivo, estado, cámara y los tres botones del pulgar. (Piezas nuevas: Visor, Cifras, Pulgar, Ultimo.)",
    v: (c) => <Escanear c={c} visor={visorListo(c)} ultimo={ult(c)} /> },
  { id: "pta-valido", donde: "app", grupo: "Escanear", es: "Verde · VÁLIDO", en: "Green · VALID", que: "Se lee a un metro: color + palabra + ícono; sigue sola a los 2,6 s. (Pieza nueva: Veredicto.)",
    v: V((c) => ({ tono: "ok", icon: "check", palabra: c.E2("VÁLIDO", "VALID"), pie: pieP(c), nombre: "Yaritza V.", linea: `General · ··2345`,
      datos: [{ k: c.E2("ENTRA", "ADMITS"), v: c.E2("1 persona", "1 person") }, { k: c.E2("EDAD", "AGE"), v: c.E2("21+ · ID revisado", "21+ · ID checked") }],
      auto: c.E2("SIGUE SOLA EN 2 S · O TOCA SIGUIENTE", "CONTINUES IN 2 S · OR TAP NEXT"), acciones: [sig(c)] })) },
  { id: "pta-valido-mesa", donde: "app", grupo: "Escanear", es: "Verde · VÁLIDO con mesa y lo que se le entrega", en: "Green · VALID with table and handouts", que: "La mesa, cuántos entran y lo que hay que entregarle; un toque lleva a marcar la llegada de la mesa.",
    v: V((c) => ({ tono: "ok", icon: "check", palabra: c.E2("VÁLIDO", "VALID"), pie: pieP(c, "10:31 PM"), nombre: "Carlos M.", linea: c.E2("Mesa VIP · ··4410", "VIP table · ··4410"),
      datos: [{ k: c.E2("MESA", "TABLE"), v: c.E2("VIP · Mesa 12", "VIP · Table 12") }, { k: c.E2("ENTRAN", "ADMITS"), v: c.E2("4 de 4", "4 of 4") }, { k: c.E2("SE LE ENTREGA", "HAND OUT"), v: c.E2("4 pulseras VIP · 1 paquete de botella", "4 VIP wristbands · 1 bottle package") }],
      acciones: [{ l: c.E2("Marcar llegada de la mesa", "Mark the table as arrived"), icon: "drink" }, { ...sig(c), v: "linea" }] })) },
  { id: "pta-grupo", donde: "app", grupo: "Escanear", es: "Ámbar · grupo «entran N de M»", en: "Amber · group “N of M in”", que: "Un QR con varias entradas: el portero dice cuántos pasan ahora con − y +.",
    v: V((c) => ({ tono: "warn", icon: "users", palabra: c.E2("REVISA EL GRUPO", "CHECK THE GROUP"), pie: pieP(c), nombre: "Rosa A.", linea: c.E2("General · 5 entradas en un QR · ya entraron 2", "General · 5 admissions on one QR · 2 already in"),
      grupo: { n: 2, t: c.E2("entran ahora", "getting in now"), s: c.E2("de los 3 que faltan", "of the 3 still to come"), menos: c.E2("Uno menos", "One fewer"), mas: c.E2("Uno más", "One more") },
      ayuda: c.E2("Cuenta a los que pasan contigo. Los demás entran después con el mismo QR.", "Count the ones walking in with you. The rest get in later with the same QR."),
      acciones: [{ l: c.E2("Entraron 2", "2 got in"), icon: "check" }, { l: c.E2("No entra nadie", "Nobody gets in"), v: "linea" }] })) },
  { id: "pta-pide-id", donde: "app", grupo: "Escanear", es: "Ámbar · PIDE ID (edad mínima 21+)", en: "Amber · CHECK ID (minimum age 21+)", que: "Antes de marcar: se confirma la edad en persona; no se guarda foto ni fecha.",
    v: V((c) => ({ tono: "warn", icon: "shield", palabra: c.E2("PIDE ID · 21+", "CHECK ID · 21+"), pie: pieP(c), nombre: "Miguel S.", linea: "VIP · ··8841",
      motivo: c.E2("Mira su identificación. Si no muestra que tiene 21 o más, no entra.", "Check their ID. If they cannot show they are 21 or older, no entry."),
      ayuda: c.E2("Se revisa en persona: To’Latino no guarda foto del ID ni fecha de nacimiento.", "Checked in person: To’Latino keeps no photo of the ID and no date of birth."),
      acciones: [{ l: c.E2("Tiene 21 o más · Entró", "21 or older · Got in"), icon: "check" }, { l: c.E2("No entra", "No entry"), v: "linea" }] })) },
  { id: "pta-transferido", donde: "app", grupo: "Escanear", es: "Ámbar · boleto transferido", en: "Amber · transferred ticket", que: "Vale, pero se revisa que el QR esté en el teléfono de quien lo recibió.",
    v: V((c) => ({ tono: "warn", icon: "share", palabra: c.E2("ENTRA · REVISA", "IN · CHECK"), pie: pieP(c), nombre: "Daniela R.", linea: "VIP · ··6128",
      motivo: c.E2("Boleto transferido: revisa que el QR esté en su teléfono, no en una captura.", "Transferred ticket: check the QR is on their phone, not a screenshot."),
      acciones: [{ l: c.E2("Entró", "Got in"), icon: "check" }, { l: c.E2("No entra", "No entry"), v: "linea" }] })) },
  { id: "pta-ya-entro", donde: "app", grupo: "Escanear", es: "Rojo · YA ENTRÓ por otra puerta", en: "Red · ALREADY IN through another door", que: "Dice por qué puerta, a qué hora y quién lo escaneó; un toque abre la incidencia de duplicado.",
    v: V((c) => ({ tono: "bad", icon: "warning", palabra: c.E2("YA ENTRÓ", "ALREADY IN"), pie: pieP(c), nombre: "Pedro N.", linea: "General · ··5530",
      motivo: c.E2("Entró por Puerta VIP a las 10:17 PM.", "In through the VIP door at 10:17 PM."),
      datos: [{ k: c.E2("LO ESCANEÓ", "SCANNED BY"), v: "Kelvin B." }, { k: c.E2("HACE", "AGO"), v: "25 min" }],
      ayuda: c.E2("No lo dejes pasar otra vez. Si insiste en que no entró, repórtalo.", "Do not let it in again. If they insist they did not get in, report it."),
      acciones: [sig(c), { l: c.E2("Reportar boleto duplicado", "Report duplicate ticket"), icon: "warning", v: "linea" }] })) },
  { id: "pta-otro-evento", donde: "app", grupo: "Escanear", es: "Rojo · NO ES DE ESTE EVENTO", en: "Red · NOT FOR THIS EVENT", que: "Sin nombre ni datos del otro evento: solo qué hacer.",
    v: V((c) => ({ tono: "bad", icon: "ban", palabra: c.E2("NO ES DE ESTE EVENTO", "NOT FOR THIS EVENT"), pie: pieP(c),
      motivo: c.E2("Ese boleto es de otro evento.", "That ticket is for another event."),
      ayuda: c.E2("Pídele que abra el boleto de esta noche en «Mis boletos». Si compró y no lo encuentra, búscalo por nombre.", "Ask them to open tonight’s ticket in “My tickets”. If they bought one and cannot find it, search by name."),
      acciones: [sig(c), { l: c.E2("Buscar por nombre", "Search by name"), icon: "search", v: "linea" }] })) },
  { id: "pta-devuelto", donde: "app", grupo: "Escanear", es: "Rojo · DEVUELTO (reembolsado)", en: "Red · REFUNDED", que: "El boleto se devolvió: no entra. Si pide explicación, incidencia «Pide devolución».",
    v: V((c) => ({ tono: "bad", icon: "ban", palabra: c.E2("DEVUELTO", "REFUNDED"), pie: pieP(c), nombre: "Luis R.", linea: "General · ··3306",
      motivo: c.E2("Ese boleto se devolvió el jue 10 dic. No entra.", "That ticket was refunded on Thu Dec 10. No entry."),
      ayuda: c.E2("El dinero ya volvió a su tarjeta. En la puerta no se venden boletos.", "The money already went back to their card. No tickets are sold at the door."),
      acciones: [sig(c), { l: c.E2("Avisar al organizador", "Tell the organizer"), icon: "bell", v: "linea" }] })) },
  { id: "pta-anulado", donde: "app", grupo: "Escanear", es: "Rojo · ANULADO", en: "Red · VOIDED", que: "El organizador o To'Latino anuló el boleto.",
    v: V((c) => ({ tono: "bad", icon: "ban", palabra: c.E2("ANULADO", "VOIDED"), pie: pieP(c), nombre: "Kelvin P.", linea: "General · ··1182",
      motivo: c.E2("Ese boleto se anuló. No entra.", "That ticket was voided. No entry."),
      acciones: [sig(c), { l: c.E2("Avisar al organizador", "Tell the organizer"), icon: "bell", v: "linea" }] })) },
  { id: "pta-falso", donde: "app", grupo: "Escanear", es: "Rojo · QR NO VÁLIDO (alterado o falso)", en: "Red · INVALID QR (altered or fake)", que: "La firma no es de To'Latino.",
    v: V((c) => ({ tono: "bad", icon: "ban", palabra: c.E2("QR NO VÁLIDO", "INVALID QR"), pie: pieP(c),
      motivo: c.E2("La firma no es de To’Latino: el QR fue alterado o es falso. No entra.", "The signature is not To’Latino’s: the QR was altered or is fake. No entry."),
      acciones: [sig(c), { l: c.E2("Reportar", "Report"), icon: "warning", v: "linea" }] })) },
  { id: "pta-aforo-lleno", donde: "app", grupo: "Escanear", es: "Rojo · AFORO LLENO", en: "Red · AT CAPACITY", que: "El boleto vale pero no se marca: entra cuando salga alguien.",
    v: V((c) => ({ tono: "bad", icon: "users", palabra: c.E2("AFORO LLENO", "AT CAPACITY"), pie: pieP(c, "11:52 PM"), nombre: "Ana P.", linea: c.E2("General · su boleto vale: no se marcó", "General · their ticket is valid: not marked"),
      motivo: c.E2("Adentro 450 de 450.", "450 of 450 inside."),
      ayuda: c.E2("Deja entrar a medida que salgan: escanea las salidas para que baje la cuenta.", "Let people in as others leave: scan the exits so the count goes down."),
      acciones: [sig(c), { l: c.E2("Escanear salidas", "Scan exits"), icon: "right", v: "linea" }] })) },
  { id: "pta-puerta-cerrada", donde: "app", grupo: "Escanear", es: "Rojo · LA PUERTA YA CERRÓ", en: "Red · DOOR IS CLOSED", que: "Pasó la hora que puso el organizador; el boleto no se marca.",
    v: V((c) => ({ tono: "bad", icon: "clock", palabra: c.E2("LA PUERTA YA CERRÓ", "DOOR IS CLOSED"), pie: pieP(c, "12:14 AM"), nombre: "Jonathan F.", linea: c.E2("General · su boleto vale: no se marcó", "General · their ticket is valid: not marked"),
      motivo: c.E2("La puerta cerró a las 12:00 AM.", "The door closed at 12:00 AM."),
      ayuda: c.E2("Es la hora que puso el organizador. Solo él puede cambiarla desde su panel.", "That is the time the organizer set. Only they can change it from their panel."),
      acciones: [sig(c), { l: c.E2("Avisar al organizador", "Tell the organizer"), icon: "bell", v: "linea" }] })) },
  { id: "pta-salidas", donde: "app", grupo: "Escanear", es: "Escanear salidas (reentrada)", en: "Scan exits (re-entry)", que: "El modo SALIDAS se nota: botón rojo y pastilla sobre la cámara.",
    v: (c) => <Escanear c={c} dir="out" ultimo={{ t: `Daniela R. · ${c.E2("SALIÓ", "OUT")}`, s: "10:44 PM", tono: "warn" }} visor={{ ...visorListo(c), ayuda: c.E2("Escanea a quien sale para que pueda volver a entrar.", "Scan whoever leaves so they can come back in."), pastilla: { l: c.E2("Escaneando SALIDAS", "Scanning EXITS"), tono: "danger", icon: "right" } }} /> },
  { id: "pta-poca-luz", donde: "app", grupo: "Escanear", es: "Poca luz: la app sugiere la linterna", en: "Low light: the app suggests the flashlight", que: "La cámara no alcanza a leer: aviso ámbar y el botón de la linterna marcado.",
    v: (c) => <Escanear c={c} luz="sugerida" ultimo={ult(c)} visor={{ estado: "poca_luz", ayuda: c.E2("O pídele que suba el brillo de su pantalla.", "Or ask them to turn their screen brightness up."), pastilla: { l: c.E2("Poca luz · enciende la linterna", "Low light · turn the flashlight on"), tono: "pro", icon: "bolt" } }} /> },
  { id: "pta-camara-negada", donde: "app", grupo: "Escanear", es: "Cámara negada", en: "Camera denied", que: "Cómo permitirla y, mientras, buscar por nombre: la fila no se detiene.",
    v: (c) => <Escanear c={c} visor={{ estado: "sin_permiso", ayuda: "", t: c.E2("La cámara está bloqueada", "The camera is blocked"), s: c.E2("Permite la cámara para To’Latino Puerta en los Ajustes del teléfono. Mientras, busca a cada persona por nombre o código.", "Allow the camera for To’Latino Puerta in your phone Settings. Meanwhile, search each person by name or code."), cta: c.E2("Abrir Ajustes", "Open Settings"), cta2: c.E2("Buscar por nombre", "Search by name") }} /> },
  { id: "pta-sin-senal", donde: "app", grupo: "Sin señal", es: "Sin señal: sigue escaneando con su lista", en: "Offline: keeps scanning with its list", que: "La franja dice SIN CONEXIÓN, cuántos faltan por subir y de qué hora es la lista.",
    v: (c) => <Escanear c={c} estado={linea({ enLinea: false, porSubir: 7, desde: 1, sincronizado: null })} ultimo={{ t: `Kiara B. · ${c.E2("VÁLIDO", "VALID")}`, s: "10:49 PM", tono: "ok" }}
      visor={{ ...visorListo(c), pastilla: { l: c.E2("Sin señal · decide este teléfono", "No signal · this phone decides"), tono: "pro", icon: "wifi" } }} /> },
  { id: "pta-sin-senal-valido", donde: "app", grupo: "Sin señal", es: "Verde sin señal: lo decidió el teléfono", en: "Green offline: decided on the phone", que: "El mismo verde, con la marca SIN CONEXIÓN y la hora de la lista.",
    v: V((c) => ({ tono: "ok", icon: "check", palabra: c.E2("VÁLIDO", "VALID"), pie: pieP(c, "10:49 PM"), sinSenal: c.E2("SIN CONEXIÓN", "OFFLINE"), nombre: "Kiara B.", linea: c.E2("Cortesía · 2 entradas", "Comp · 2 admissions"),
      datos: [{ k: c.E2("ENTRAN", "ADMITS"), v: c.E2("2 de 2", "2 of 2") }, { k: c.E2("LISTA", "LIST"), v: c.E2("de las 10:38 PM", "from 10:38 PM") }],
      ayuda: c.E2("Lo decidió este teléfono con su lista. Se sube al volver la señal y el servidor tiene la última palabra.", "Decided on this phone with its list. It uploads when the signal is back and the server has the last word."),
      auto: c.E2("SIGUE SOLA EN 2 S · O TOCA SIGUIENTE", "CONTINUES IN 2 S · OR TAP NEXT"), acciones: [sig(c)] })) },
  { id: "pta-sync", donde: "app", grupo: "Sin señal", es: "Volvió la señal: lo que subió y lo que chocó", en: "Signal is back: what uploaded and what clashed", que: "El mismo boleto entró por dos puertas: el servidor decide y abre la incidencia sola.",
    v: (c) => <Lista c={c} tab="escanear" B={[
      { type: "head", eye: c.E2("PUESTA AL DÍA · 10:53 PM", "CATCH-UP · 10:53 PM"), t: c.E2("Volvió la señal", "The signal is back"), s: c.E2("Subimos lo que escaneaste sin conexión y bajamos lo que cambió.", "We uploaded what you scanned offline and downloaded what changed."), onBack: nada },
      { type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [{ k: c.E2("SUBIDOS", "UPLOADED"), v: "7", bg: "var(--tl-ink)", fg: "var(--tl-white)" }, { k: c.E2("ACEPTADOS", "ACCEPTED"), v: "6" }, { k: c.E2("REPETIDOS", "REPEATED"), v: "1", sFg: "var(--tl-danger)", s: c.E2("revisar", "review") }] },
      { type: "rows", k: c.E2("LO QUE CHOCÓ", "WHAT CLASHED"), items: [{ key: "x", icon: "ticket", ibg: "rgba(192,57,43,.1)", ifg: "var(--tl-danger)", t: c.E2("Ana C. entró dos veces", "Ana C. got in twice"), s: c.E2("Puerta VIP 10:46 PM (Kelvin B.) y aquí 10:48 PM sin conexión. Cuenta la primera.", "VIP door 10:46 PM (Kelvin B.) and here 10:48 PM offline. The first one counts."), tag: c.E2("INCIDENCIA", "INCIDENT"), tone: "danger", chev: false }] },
      { type: "rows", k: c.E2("LO QUE CAMBIÓ MIENTRAS TANTO", "WHAT CHANGED MEANWHILE"), items: [
        { key: "a", icon: "ban", t: c.E2("1 boleto devuelto", "1 ticket refunded"), s: c.E2("Ya no entra: tu lista lo sabe.", "No longer valid: your list knows."), compact: true, chev: false },
        { key: "b", icon: "share", t: c.E2("2 boletos transferidos", "2 tickets transferred"), s: c.E2("El QR viejo ya no vale.", "The old QR is no longer valid."), compact: true, chev: false },
        { key: "d", icon: "ticket", t: c.E2("3 boletos vendidos", "3 tickets sold"), s: c.E2("Ya están en tu lista.", "They are on your list now."), compact: true, chev: false }] },
      { type: "note", tone: "ink", icon: "lock", t: c.E2("El servidor tiene la última palabra: lo repetido no cuenta dos veces en el aforo y el organizador ya lo ve.", "The server has the last word: repeats do not count twice toward capacity and the organizer already sees it.") },
      { type: "acts", items: [{ l: c.E2("Seguir escaneando", "Keep scanning"), v: "primary", icon: "grid", onClick: nada }] },
    ]} /> },

  /* ── Buscar · Lista · Aforo ── */
  { id: "pta-buscar", donde: "app", grupo: "Buscar y lista", es: "Buscar a quien no trae el QR", en: "Search for someone without the QR", que: "Por nombre, código, orden o últimos 4 del teléfono; sin mostrar teléfonos.",
    v: (c) => <Lista c={c} tab="buscar" B={[
      { type: "search", val: "yari", ph: c.E2("Nombre, código, orden B- o últimos 4 del teléfono", "Name, code, B- order or last 4 of the phone"), onChange: nada, onClear: nada },
      { type: "rows", k: c.E2("ENCONTRADOS · 3", "FOUND · 3"), items: [filaDe(c, gente(c)[0]!), filaDe(c, ["Yaritza C.", c.E2("VIP", "VIP"), "··7712", 1, 1, "adentro"]), filaDe(c, ["Yarisa M.", c.E2("Cortesía", "Comp"), null, 1, 0, "falta"])] },
      { type: "note", tone: "info", icon: "search", t: c.E2("Las cortesías salen por el nombre que puso el organizador. Cada búsqueda queda anotada.", "Comps show under the name the organizer gave. Every search is logged.") },
    ]} /> },
  { id: "pta-manual", donde: "app", grupo: "Buscar y lista", es: "Entrada a mano con motivo", en: "Entry by hand with a reason", que: "Sin QR: se elige el porqué y queda en la auditoría.",
    v: (c) => <Lista c={c} tab="buscar" B={[
      { type: "head", eye: c.E2("ENTRADA A MANO", "ENTRY BY HAND"), t: "Yaritza V.", s: "General · ··2345", onBack: nada },
      { type: "note", tone: "warn", icon: "shield", t: c.E2("Pide ID: 21+. Si no lo muestra, no entra.", "Check ID: 21+. If they cannot show it, no entry.") },
      { type: "chips", k: c.E2("¿POR QUÉ ENTRA SIN ESCANEAR?", "WHY ARE THEY GETTING IN WITHOUT A SCAN?"), items: [[c.E2("No trajo el QR", "No QR with them"), false], [c.E2("El QR no se lee", "QR won't scan"), false], [c.E2("Teléfono sin batería", "Phone is dead"), true], [c.E2("Otro motivo", "Other reason"), false]].map(([l, on]) => ({ l: l as string, v: on ? "selected" : "filter", onClick: nada })) },
      { type: "acts", items: [{ l: c.E2("Entró", "Got in"), v: "primary", icon: "check", onClick: nada }, { l: c.E2("Cancelar", "Cancel"), v: "secondary", onClick: nada }] },
      { type: "note", tone: "ink", icon: "lock", t: c.E2("Queda en la auditoría de la puerta: quién lo dejó entrar, por qué y a qué hora.", "It is logged in the door audit: who let them in, why and when.") },
    ]} /> },
  { id: "pta-lista", donde: "app", grupo: "Buscar y lista", es: "Lista de invitados con filtros", en: "Guest list with filters", que: "Todos, faltan, adentro, con mesa, cortesías; cada fila dice dónde va.",
    v: (c) => <Lista c={c} tab="lista" B={[
      { type: "chips", items: [[c.E2("Todos · 438", "All · 438"), true], [c.E2("Faltan · 147", "Missing · 147"), false], [c.E2("Adentro · 286", "Inside · 286"), false], [c.E2("Con mesa · 40", "With table · 40"), false], [c.E2("Cortesías · 26", "Comps · 26"), false]].map(([l, on]) => ({ l: l as string, v: on ? "selected" : "filter", onClick: nada })) },
      { type: "rows", k: c.E2("LISTA", "LIST"), items: gente(c).map((p) => filaDe(c, p)) },
      { type: "acts", items: [{ l: c.E2("Ver más", "See more"), v: "secondary", onClick: nada }] },
    ]} /> },
  { id: "pta-aforo", donde: "app", grupo: "Aforo", es: "Aforo en vivo con la alerta del 90 %", en: "Live capacity with the 90% alert", que: "Adentro, por tipo, por puerta y por hora; la cabecera se pone ámbar.",
    v: (c) => <Lista c={c} tab="mas" tarde B={[
      { type: "head", eye: "11:24 PM", t: c.E2("Aforo", "Capacity"), onBack: nada },
      { type: "note", tone: "warn", icon: "users", t: c.E2("Adentro 92 % del aforo (414 de 450). Al llegar a 450 la puerta deja de marcar entradas.", "92% of capacity inside (414 of 450). At 450 the door stops marking entries.") },
      { type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [{ k: c.E2("ADENTRO", "INSIDE"), v: "414", s: "92 %", bg: "var(--tl-ink)", fg: "var(--tl-white)" }, { k: c.E2("ENTRARON", "CAME IN"), v: "421", s: c.E2("de 438", "of 438") }, { k: c.E2("SALIERON", "LEFT"), v: "7" }] },
      { type: "chart", k: c.E2("ENTRADAS POR HORA", "ENTRIES BY HOUR"), v: "421", bars: [["8 PM", 38], ["9 PM", 121], ["10 PM", 164], ["11 PM", 98]].map(([l, n], i) => ({ h: `${Math.round(((n as number) * 100) / 164)}%`, l: l as string, on: i === 3 })), s: c.E2("La hora más fuerte: 10 PM (164).", "Busiest hour: 10 PM (164).") },
      { type: "rows", k: c.E2("POR PUERTA", "BY DOOR"), items: [
        { key: "p", icon: "key", t: c.E2("Principal", "Main"), s: c.E2("adentro 259 · rechazados 8", "inside 259 · rejected 8"), r: "263", compact: true, chev: false },
        { key: "v", icon: "key", t: "VIP", s: c.E2("adentro 96 de 100 · rechazados 3", "inside 96 of 100 · rejected 3"), r: "96", tag: c.E2("CASI LLENA", "ALMOST FULL"), tone: "pro", compact: true, chev: false },
        { key: "t", icon: "key", t: c.E2("Terraza", "Terrace"), s: c.E2("adentro 59 · rechazados 1", "inside 59 · rejected 1"), r: "62", compact: true, chev: false }] },
      { type: "rows", k: c.E2("POR TIPO", "BY TYPE"), items: [["General", "General", "292 / 300"], ["VIP", "VIP", "68 / 72"], ["Mesa VIP", "VIP table", "37 / 40"], ["Cortesía", "Comp", "24 / 26"]].map(([a, b, r]): Fila => ({ key: a!, icon: "ticket", t: c.E2(a!, b!), r, compact: true, chev: false })) },
    ]} /> },

  /* ── Mesas ── */
  { id: "pta-mesas", donde: "app", grupo: "Mesas", es: "Mesas: quién llegó y qué falta entregar", en: "Tables: who arrived and what is left to hand out", que: "Cada mesa con su estado; arriba, cuántas llegaron y cuánto se entregó.",
    v: (c) => <Lista c={c} tab="mesas" B={[
      { type: "head", t: c.E2("Mesas", "Tables"), s: c.E2("Marca la llegada de cada mesa y lo que le entregas. El organizador lo ve al momento.", "Mark each table as arrived and what you hand out. The organizer sees it right away.") },
      { type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [{ k: c.E2("LLEGARON", "ARRIVED"), v: "6", s: c.E2("de 10 mesas", "of 10 tables"), bg: "var(--tl-ink)", fg: "var(--tl-white)" }, { k: c.E2("PULSERAS", "WRISTBANDS"), v: "22", s: c.E2("de 40", "of 40") }, { k: c.E2("PAQUETES", "PACKAGES"), v: "5", s: c.E2("de 10", "of 10") }] },
      { type: "chips", items: [[c.E2("Todas · 10", "All · 10"), true], [c.E2("Sin llegar · 4", "Not here · 4"), false], [c.E2("Falta entregar · 2", "Handouts left · 2"), false]].map(([l, on]) => ({ l: l as string, v: on ? "selected" : "filter", onClick: nada })) },
      { type: "rows", k: c.E2("MESAS DE ESTA NOCHE", "TONIGHT’S TABLES"), items: [
        { key: "1", icon: "drink", t: c.E2("Carlos M. · Mesa 12", "Carlos M. · Table 12"), s: c.E2("VIP · entraron 4 de 4 · falta 1 paquete", "VIP · 4 of 4 in · 1 package left"), tag: c.E2("FALTA ENTREGAR", "HANDOUTS LEFT"), tone: "pro", chev: true, compact: true, onClick: nada },
        { key: "2", icon: "drink", t: c.E2("Marisol P. · Mesa 3", "Marisol P. · Table 3"), s: c.E2("VIP · entraron 2 de 6", "VIP · 2 of 6 in"), tag: c.E2("LLEGANDO", "ARRIVING"), tone: "action", chev: true, compact: true, onClick: nada },
        { key: "3", icon: "check", ibg: "rgba(0,229,196,.18)", ifg: "var(--tl-open-text)", t: c.E2("Jonathan F. · Mesa 7", "Jonathan F. · Table 7"), s: c.E2("Terraza · entraron 4 de 4 · todo entregado", "Terrace · 4 of 4 in · all handed out"), tag: c.E2("COMPLETA", "DONE"), tone: "signal", chev: true, compact: true, onClick: nada },
        { key: "4", icon: "drink", t: "Rosa A.", s: c.E2("VIP · 4 personas · sin número de mesa", "VIP · 4 people · no table number"), tag: c.E2("SIN LLEGAR", "NOT HERE"), tone: "neutral", chev: true, compact: true, onClick: nada },
        { key: "5", icon: "drink", t: "Ana C.", s: c.E2("Terraza · 2 personas · sin número de mesa", "Terrace · 2 people · no table number"), tag: c.E2("SIN LLEGAR", "NOT HERE"), tone: "neutral", chev: true, compact: true, onClick: nada }] },
    ]} /> },
  { id: "pta-mesa", donde: "app", grupo: "Mesas", es: "Una mesa: llegada, número y lo entregado", en: "One table: arrival, number and handouts", que: "Marcar que llegó, darle su número y contar pulseras y paquete. (Pieza nueva: Entregas.)",
    v: (c) => <Lista c={c} tab="mesas" B={[
      { type: "head", eye: c.E2("MESA VIP · 4 PERSONAS", "VIP TABLE · 4 PEOPLE"), t: "Carlos M.", s: c.E2("Entraron 4 de 4 · a nombre de Carlos M.", "4 of 4 in · under Carlos M."), onBack: nada },
      { type: "rows", items: [{ key: "ll", icon: "check", ibg: "rgba(0,229,196,.18)", ifg: "var(--tl-open-text)", t: c.E2("Llegó la mesa", "The table arrived"), s: c.E2("10:31 PM · la marcó Junior A. en Principal", "10:31 PM · marked by Junior A. at Main"), compact: true, tgOn: true, onTg: nada }] },
      { type: "chips", k: c.E2("ZONA VIP · MESA 12", "VIP AREA · TABLE 12"), help: c.E2("OCUPADAS: 3, 5, 8", "TAKEN: 3, 5, 8"), items: Array.from({ length: 14 }, (_, i) => ({ l: String(i + 1), v: i + 1 === 12 ? "selected" : "filter", onClick: nada })) },
      { type: "pieza", el: <Entregas k={c.E2("LO QUE SE LE ENTREGA", "WHAT TO HAND OUT")} menos={c.E2("Uno menos", "One fewer")} mas={c.E2("Uno más", "One more")} items={[
        { icon: "ticket", t: c.E2("Pulsera VIP", "VIP wristband"), s: c.E2("Una por persona", "One per person"), n: 4, de: 4 },
        { icon: "drink", t: c.E2("Paquete de botella", "Bottle package"), s: c.E2("Uno por mesa", "One per table"), n: 0, de: 1 }]} /> },
      { type: "field", k: c.E2("NOTA PARA EL EQUIPO · OPCIONAL", "NOTE FOR THE TEAM · OPTIONAL"), val: c.E2("Piden el paquete cuando llegue el cumpleañero.", "They want the package when the birthday guest arrives."), area: true, rows: 2, max: 120, count: "47/120", onChange: nada },
      { type: "acts", items: [{ l: c.E2("Listo", "Done"), v: "primary", icon: "check", onClick: nada }] },
      { type: "note", tone: "ink", icon: "lock", t: c.E2("Aquí no se cobra ni se ve lo que pagó la mesa. Queda anotado quién entregó cada cosa y a qué hora.", "Nothing is charged here and you do not see what the table paid. Who handed out each thing and when is logged.") },
    ]} /> },

  /* ── Más · Incidencia · Equipo · Cierre ── */
  { id: "pta-mas", donde: "app", grupo: "Más", es: "Más: aforo, incidencias, equipo, cierre", en: "More: capacity, incidents, team, close", que: "Lo que no es de todos los minutos, a un toque.",
    v: (c) => <Lista c={c} tab="mas" B={[{ type: "rows", items: [
      { key: "af", icon: "building", t: c.E2("Aforo", "Capacity"), s: c.E2("Adentro 286 de 450 · por puerta y por hora", "286 of 450 inside · by door and by hour"), chev: true, onClick: nada },
      { key: "in", icon: "warning", t: c.E2("Incidencias", "Incidents"), s: c.E2("Duplicado, edad, seguridad, pide devolución", "Duplicate, age, security, refund request"), r: "2", chev: true, onClick: nada },
      { key: "eq", icon: "users", t: c.E2("Equipo", "Team"), s: c.E2("Quién está en cada puerta", "Who is at each door"), r: "3", chev: true, onClick: nada },
      { key: "ci", icon: "check", t: c.E2("Cierre de la noche", "Close the night"), s: c.E2("Resumen y cerrar tu puerta", "Summary and close your door"), chev: true, onClick: nada },
      { key: "ca", icon: "key", t: c.E2("Cambiar de puerta", "Change door"), s: c.E2("Volver a tus puertas", "Back to your doors"), chev: true, onClick: nada },
      { key: "fi", icon: "lock", t: c.E2("Fijar la Puerta en esta pantalla", "Pin the Door to this screen"), s: c.E2("Nadie sale a otra app mientras escaneas", "Nobody leaves to another app while you scan"), chev: true, onClick: nada },
      { key: "cu", icon: "shield", t: c.E2("Mi cuenta y ajustes", "My account and settings"), s: c.E2("Tu teléfono, idioma, privacidad y borrar tu cuenta.", "Your phone, language, privacy and deleting your account."), chev: true, onClick: nada }] }]} /> },
  { id: "pta-incidencia", donde: "app", grupo: "Más", es: "Reportar una incidencia", en: "Report an incident", que: "Qué pasó en una línea; le llega al organizador al momento. Sin fotos (fuera de V1).",
    v: (c) => <Lista c={c} tab="mas" B={[
      { type: "head", t: c.E2("Incidencias", "Incidents"), s: c.E2("Le llega al organizador al momento.", "The organizer gets it right away."), onBack: nada },
      { type: "chips", k: c.E2("¿QUÉ PASÓ?", "WHAT HAPPENED?"), items: [[c.E2("Boleto duplicado", "Duplicate ticket"), true], [c.E2("Edad o identificación", "Age or ID"), false], [c.E2("Seguridad", "Security"), false], [c.E2("Pide devolución", "Wants a refund"), false], [c.E2("Otra cosa", "Something else"), false]].map(([l, on]) => ({ l: l as string, v: on ? "selected" : "filter", onClick: nada })) },
      { type: "field", k: c.E2("QUÉ PASÓ · EN UNA LÍNEA", "WHAT HAPPENED · ONE LINE"), val: c.E2("Dice que no entró, pero el boleto ya se usó en VIP a las 10:17.", "Says he did not get in, but the ticket was used at VIP at 10:17."), area: true, rows: 2, max: 300, count: "62/300", onChange: nada },
      { type: "field", k: c.E2("CÓDIGO DEL BOLETO · OPCIONAL", "TICKET CODE · OPTIONAL"), val: "TL-KQF-5530", ph: "TL-ABC-2345", onChange: nada },
      { type: "acts", items: [{ l: c.E2("Avisar al organizador", "Tell the organizer"), v: "primary", icon: "bell", onClick: nada }] },
      { type: "note", tone: "ink", icon: "lock", t: c.E2("No subas fotos de identificaciones: la puerta revisa el ID en persona y no lo guarda.", "Do not upload photos of IDs: the door checks ID in person and does not keep it.") },
      { type: "rows", k: c.E2("DE ESTA FECHA", "FOR THIS DATE"), items: [
        { key: "1", icon: "shield", t: c.E2("Edad o identificación", "Age or ID"), s: c.E2("Puerta Terraza · Daniela R. · «ID vencido, no entró»", "Terrace door · Daniela R. · “Expired ID, no entry”"), m: "9:58 PM", tag: c.E2("CERRADA", "CLOSED"), tone: "neutral", compact: true, chev: false },
        { key: "2", icon: "ticket", t: c.E2("Boleto duplicado", "Duplicate ticket"), s: c.E2("Puerta VIP · Kelvin B. · «Dos personas con la misma captura»", "VIP door · Kelvin B. · “Two people with the same screenshot”"), m: "10:09 PM", tag: c.E2("ABIERTA", "OPEN"), tone: "pro", compact: true, chev: false }] },
    ]} /> },
  { id: "pta-equipo", donde: "app", grupo: "Más", es: "Equipo: quién está en cada puerta", en: "Team: who is at each door", que: "Cada puerta es un teléfono: desde cuándo, cuántos dejó entrar y si está sin señal.",
    v: (c) => <Lista c={c} tab="mas" B={[
      { type: "head", t: c.E2("Equipo", "Team"), s: c.E2("Quién está en cada puerta y cuántos dejó entrar.", "Who is at each door and how many they let in."), onBack: nada },
      { type: "rows", items: [
        { key: "1", icon: "key", t: c.E2("Junior A. (tú)", "Junior A. (you)"), s: c.E2("Principal · desde 7:48 PM", "Main · since 7:48 PM"), r: "176", tag: c.E2("EN LA PUERTA", "AT THE DOOR"), tone: "signal", compact: true, chev: false },
        { key: "2", icon: "key", t: "Kelvin B.", s: c.E2("VIP · desde 7:41 PM", "VIP · since 7:41 PM"), r: "84", tag: c.E2("EN LA PUERTA", "AT THE DOOR"), tone: "signal", compact: true, chev: false },
        { key: "3", icon: "key", t: "Daniela R.", s: c.E2("Terraza · desde 8:05 PM · 7 por subir", "Terrace · since 8:05 PM · 7 to upload"), r: "31", tag: c.E2("SIN SEÑAL", "NO SIGNAL"), tone: "pro", compact: true, chev: false }] },
      { type: "note", tone: "info", icon: "users", t: c.E2("El chat entre porteros llega después de abrir. Por ahora, lo urgente va por «Incidencias».", "Chat between door staff comes after launch. For now, urgent things go through “Incidents”.") },
    ]} /> },
  { id: "pta-cierre", donde: "app", grupo: "Cierre", es: "Cierre de la noche y cerrar la puerta", en: "Close the night and close the door", que: "El resumen de la noche, lo de tu puerta y que todo subió antes de cerrar.",
    v: (c) => <Lista c={c} tab="mas" tarde="fin" B={[
      { type: "head", eye: "2:05 AM", t: c.E2("Cierre de la noche", "Close the night"), s: `${EVT(c)} · ${c.E2("sáb 12 dic", "Sat Dec 12")}`, onBack: nada },
      { type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [{ k: c.E2("ENTRARON", "CAME IN"), v: "431", s: "98 %", bg: "var(--tl-ink)", fg: "var(--tl-white)" }, { k: c.E2("BOLETOS", "TICKETS"), v: "438" }, { k: c.E2("NO VINIERON", "NO-SHOWS"), v: "7" }] },
      { type: "rows", k: c.E2("TU PUERTA · PRINCIPAL", "YOUR DOOR · MAIN"), items: [
        { key: "t1", icon: "key", t: c.E2("Dejaste entrar", "You let in"), s: c.E2("7:48 PM a 2:05 AM", "7:48 PM to 2:05 AM"), r: "268", compact: true, chev: false },
        { key: "t2", icon: "wifi", t: c.E2("Escaneos sin conexión", "Offline scans"), s: c.E2("Todos subidos", "All uploaded"), r: "16", compact: true, chev: false }] },
      { type: "rows", k: c.E2("TODA LA NOCHE", "THE WHOLE NIGHT"), items: [
        [c.E2("Cortesías", "Comps"), "25", "heart"], [c.E2("Entradas a mano", "Entries by hand"), "6", "edit"], [c.E2("Rechazados", "Rejected"), "14", "ban"], [c.E2("Intentaron entrar otra vez", "Tried to get in again"), "4", "warning"],
        [c.E2("Mesas que llegaron", "Tables that arrived"), "10 / 10", "drink"], [c.E2("Incidencias", "Incidents"), "3", "info"]].map(([t, r, icon]): Fila => ({ key: t!, icon: icon!, t: t!, r, compact: true, chev: false })) },
      { type: "note", tone: "ok", icon: "check", t: c.E2("Todo subido: 0 escaneos por subir. Ya puedes cerrar.", "All uploaded: 0 scans left. You can close now.") },
      { type: "acts", items: [{ l: c.E2("Cerrar mi puerta", "Close my door"), v: "primary", icon: "check", onClick: nada }] },
      { type: "note", tone: "ink", icon: "lock", t: c.E2("Al cerrar se borra la lista de este teléfono. El reporte completo y la exportación los tiene el organizador en su panel.", "Closing wipes the list from this phone. The organizer has the full report and the export in their panel.") },
    ]} /> },
  { id: "pta-revocada", donde: "app", grupo: "Cierre", es: "Sesión revocada", en: "Session revoked", que: "El negocio quitó este teléfono: la lista se borra y lo que no subió ya no cuenta.",
    v: (c) => <Antes t={c.E2("Ya no tienes acceso a esta puerta", "You no longer have access to this door")} s={c.E2("La puerta se cerró, ya pasó la hora del evento o el negocio te quitó de sus porteros. Si es un error, habla con el negocio.", "The door was closed, the event time is over, or the business removed you from its door staff. If this is a mistake, talk to the business.")} B={[
      { type: "note", tone: "danger", icon: "lock", t: c.E2("Se borró la lista de este teléfono. Los escaneos que ya habían subido siguen contando.", "The list was wiped from this phone. Scans that had already uploaded still count.") },
      { type: "acts", items: [{ l: c.E2("Volver a tus puertas", "Back to your doors"), v: "primary", icon: "key", onClick: nada }] },
      { type: "rows", k: c.E2("AYUDA", "HELP"), items: [{ key: "a", icon: "help", t: c.E2("Cómo funciona la puerta", "How the door works"), s: c.E2("Escanear, sin señal y qué hacer en cada caso.", "Scanning, offline and what to do in each case."), chev: true, onClick: nada }] },
    ]} /> },
];
