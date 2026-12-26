import type { AccionVeredicto, VeredictoProps } from "@tolatino/ui";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { hora12, puertaNombre, QUE_HACER, RESULTADO, type Pregunta, type VistaEscaneo } from "@/lib/puerta-comun";

/* La app del portero · lo que dice cada veredicto (las pantallas aprobadas 07 a 21 de /diseno-puerta). Función pura: recibe lo que decidió el servidor
   (VistaEscaneo o Pregunta, de lib/puerta.ts) y devuelve las props de la pieza «Veredicto» de @tolatino/ui, con todo texto ES/EN.
   El portero ve nombre e inicial, tipo de boleto y los últimos 4 del código: nunca teléfonos ni montos (D1). */

export type CtxVeredicto = {
  /* Nombre de la puerta en la que está («Principal»). */
  puerta: string;
  /* Zona horaria de la ciudad del evento (para la hora de la cabecera); sin ella, la del teléfono. */
  tz?: string | null;
  /* «HH:MM» en que cierra la puerta (puerta_cierre_at), y el aforo de hoy con lo que hay adentro. */
  cierre?: string | null;
  adentro?: number; aforo?: number;
  /* Sin señal: la hora de la lista de este teléfono, ya en texto («10:38 PM»). */
  lista?: string | null;
  /* El instante del escaneo (Date.now() del teléfono al contestar el servidor): la hora de la cabecera del veredicto. */
  ahora: number;
};
export type AccionesVeredicto = {
  /* «Siguiente» (la etiqueta la pone quien usa la pieza, ES/EN) y lo que hace: volver a la cámara. */
  siguiente: { l: string; onClick: () => void };
  /* «Buscar por nombre» (otro evento, no encontrado). */
  buscar?: () => void;
  /* «Escanear salidas» (aforo lleno, si el evento deja salir y volver). */
  salidas?: () => void;
  /* «Reportar», «Avisar al organizador»: abre la incidencia de ese tipo con el código del boleto. */
  reportar?: (kind: "duplicado" | "devolucion" | "otro") => void;
  /* «Marcar llegada de la mesa»: si ya se marcó, la llegada marcada. */
  llegada?: { hecha: boolean; ocupado: boolean; marcar: () => void };
};

const ult4 = (code: string | null) => (code ? `··${code.slice(-4)}` : null);
/* La hora de ahora, 12 h, en la ciudad del evento. */
export function horaAhora(tz: string | null | undefined, ahora: number): string {
  try { return new Intl.DateTimeFormat("en-US", { timeZone: tz || undefined, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(ahora)); } catch { return ""; }
}

const pieDe = (c: CtxVeredicto, es: boolean) => [c.puerta ? `${dosIdiomas(es, "PUERTA", "DOOR")} ${puertaNombre(c.puerta, es).toUpperCase()}` : null, horaAhora(c.tz, c.ahora)].filter(Boolean).join(" · ");

export function veredictoDe(x: VistaEscaneo, c: CtxVeredicto, es: boolean, a: AccionesVeredicto): VeredictoProps {
  const E2 = (s: string, t: string) => dosIdiomas(es, s, t), R = RESULTADO[x.res], bi = (z: { es: string; en: string }) => (es ? z.es : z.en);
  const pie = pieDe(c, es);
  const sig: AccionVeredicto = { l: a.siguiente.l, icon: "grid", onClick: a.siguiente.onClick };
  const lineaTipo = [x.tipo, ult4(x.code)].filter(Boolean).join(" · ");
  const base = { tono: x.tono, icon: R.icon, palabra: bi(R.t), pie, nombre: x.nombre ?? undefined, sinSenal: x.sinSenal ? E2("SIN CONEXIÓN", "OFFLINE") : undefined } as const;
  const sinConexionAyuda = x.sinSenal ? E2("Lo decidió este teléfono con su lista. Se sube al volver la señal y el servidor tiene la última palabra.", "Decided on this phone with its list. It uploads when the signal is back and the server has the last word.") : undefined;
  const rojo = (motivo: string | undefined, ayuda: string | undefined, extra: AccionVeredicto[] = [], datos?: VeredictoProps["datos"], linea?: string): VeredictoProps =>
    ({ ...base, linea: linea ?? (x.nombre ? lineaTipo : undefined), motivo, ayuda, datos, acciones: [sig, ...extra.map((e) => ({ ...e, v: "linea" as const }))] });
  const buscar: AccionVeredicto[] = a.buscar ? [{ l: E2("Buscar por nombre", "Search by name"), icon: "search", onClick: a.buscar }] : [];
  const aviso = (kind: "devolucion" | "otro"): AccionVeredicto[] => a.reportar ? [{ l: E2("Avisar al organizador", "Tell the organizer"), icon: "bell", onClick: () => a.reportar!(kind) }] : [];
  const que = (r: keyof typeof QUE_HACER) => { const q = QUE_HACER[r]; return q ? bi(q) : undefined; };

  switch (x.res) {
    case "valid":
    case "manual": {
      const salida = x.dir === "out";
      const revisa = x.tono === "warn" && !salida; // boleto transferido: entró, pero se revisa que el QR esté en su teléfono
      const palabra = salida ? E2("SALIÓ", "OUT") : revisa ? E2("ENTRA · REVISA", "IN · CHECK") : bi(R.t);
      const mesa = x.mesa && !salida;
      const datos: { k: string; v: string }[] = [];
      if (mesa) datos.push({ k: E2("MESA", "TABLE"), v: x.mesa!.numero ? (x.tipo && x.tipo === x.mesa!.zona ? E2(`Mesa ${x.mesa!.numero}`, `Table ${x.mesa!.numero}`) : `${x.mesa!.zona} · ${E2(`Mesa ${x.mesa!.numero}`, `Table ${x.mesa!.numero}`)}`) : `${x.mesa!.zona} · ${E2("sin número todavía", "no number yet")}` });
      datos.push(salida ? { k: E2("SALEN", "OUT"), v: String(x.k) }
        : { k: mesa || x.de > 1 ? E2("ENTRAN", "ADMITS") : E2("ENTRA", "ADMITS"), v: x.de > 1 ? E2(`${x.k} de ${x.de}`, `${x.k} of ${x.de}`) : E2("1 persona", "1 person") });
      if (!salida && x.de > 1 && x.entraron > x.k) datos.push({ k: E2("YA ADENTRO", "ALREADY IN"), v: E2(`${x.entraron} de ${x.de}`, `${x.entraron} of ${x.de}`) });
      if (!salida && x.edad > 0) datos.push({ k: E2("EDAD", "AGE"), v: x.pideId ? E2(`${x.edad}+ · ID revisado`, `${x.edad}+ · ID checked`) : E2(`Evento ${x.edad}+`, `${x.edad}+ event`) });
      if (x.sinSenal && c.lista) datos.push({ k: E2("LISTA", "LIST"), v: E2(`de las ${c.lista}`, `from ${c.lista}`) });
      if (mesa && x.entregas?.length) datos.push({ k: E2("SE LE ENTREGA", "HAND OUT"), v: x.entregas.map((e) => `${e.de} ${e.nombre}`).join(" · ") });
      const ll = a.llegada && mesa && x.tid ? a.llegada : null;
      const acciones: AccionVeredicto[] = ll
        ? [{ l: ll.hecha ? E2("Llegada de la mesa marcada", "Table arrival marked") : E2("Marcar llegada de la mesa", "Mark the table as arrived"), icon: ll.hecha ? "check" : "drink", onClick: ll.hecha || ll.ocupado ? undefined : ll.marcar }, { ...sig, v: "linea" }]
        : [sig];
      const sigue = !revisa && !ll; // lo válido sigue solo; con mesa, o con «revisa el QR», espera el toque
      return { ...base, tono: x.tono, icon: revisa ? "share" : R.icon, palabra, linea: lineaTipo || undefined, datos,
        motivo: revisa ? E2("Boleto transferido: revisa que el QR esté en su teléfono, no en una captura.", "Transferred ticket: check the QR is on their phone, not a screenshot.") : undefined,
        ayuda: sinConexionAyuda ?? (salida ? (x.reentrada ? E2("Su QR le deja volver a entrar.", "Their QR lets them back in.") : undefined) : undefined),
        auto: sigue ? E2("SIGUE SOLA EN 3 S · O TOCA SIGUIENTE", "CONTINUES IN 3 S · OR TAP NEXT") : undefined, acciones };
    }
    case "already_used": {
      const ya = x.ya;
      return rojo(ya ? E2(`Entró por Puerta ${puertaNombre(ya.puerta, true)} a las ${ya.hora}.`, `In through the ${puertaNombre(ya.puerta, false)} door at ${ya.hora}.`) : undefined,
        `${que("already_used") ?? ""} ${E2("Si insiste en que no entró, repórtalo.", "If they insist they did not get in, report it.")}`.trim(),
        a.reportar ? [{ l: E2("Reportar boleto duplicado", "Report duplicate ticket"), icon: "warning", onClick: () => a.reportar!("duplicado") }] : [],
        ya && (ya.quien || ya.hace != null) ? [...(ya.quien ? [{ k: E2("LO ESCANEÓ", "SCANNED BY"), v: ya.quien }] : []), ...(ya.hace != null ? [{ k: E2("HACE", "AGO"), v: E2(`${ya.hace} min`, `${ya.hace} min`) }] : [])] : undefined);
    }
    case "wrong_event":
      return rojo(que("wrong_event"), E2("Pídele que abra el boleto de esta noche en «Mis boletos». Si compró y no lo encuentra, búscalo por nombre.", "Ask them to open tonight’s ticket in “My tickets”. If they bought one and cannot find it, search by name."), buscar);
    case "wrong_day":
      return rojo(E2("Ese boleto no es de hoy.", "That ticket is not for today."), E2("Pídele que abra el boleto del día de hoy. Si no lo encuentra, búscalo por nombre.", "Ask them to open today’s ticket. If they cannot find it, search by name."), buscar, x.vale ? [{ k: E2("VALE", "VALID ON"), v: x.vale }] : undefined);
    case "not_found":
      return rojo(que("not_found"), undefined, buscar);
    case "forged":
      return rojo(que("forged"), undefined, a.reportar ? [{ l: E2("Reportar", "Report"), icon: "warning", onClick: () => a.reportar!("otro") }] : []);
    case "void":
      return rojo(que("void"), undefined, aviso("otro"));
    case "refunded":
      return rojo(x.devuelto ? E2(`Ese boleto se devolvió el ${x.devuelto}. No entra.`, `That ticket was refunded on ${x.devuelto}. No entry.`) : que("refunded"), E2("El dinero ya volvió a su tarjeta. En la puerta no se venden boletos.", "The money already went back to their card. No tickets are sold at the door."), aviso("devolucion"));
    case "replaced":
    case "pending_transfer":
      return rojo(que(x.res), undefined, []);
    case "over_capacity": {
      const lleno = c.aforo && c.aforo > 0 && (c.adentro ?? 0) >= c.aforo;
      return rojo(lleno ? E2(`Adentro ${c.adentro} de ${c.aforo}.`, `${c.adentro} of ${c.aforo} inside.`) : E2("Esta puerta llegó a su aforo.", "This door reached its capacity."),
        x.reentrada ? E2("Deja entrar a medida que salgan: escanea las salidas para que baje la cuenta.", "Let people in as others leave: scan the exits so the count goes down.") : que("over_capacity"),
        x.reentrada && a.salidas ? [{ l: E2("Escanear salidas", "Scan exits"), icon: "right", onClick: a.salidas }] : [],
        undefined, x.nombre ? [x.tipo, E2("su boleto vale: no se marcó", "their ticket is valid: not marked")].filter(Boolean).join(" · ") : undefined);
    }
    case "door_closed":
      return rojo(c.cierre ? E2(`La puerta cerró a las ${hora12(c.cierre)}.`, `The door closed at ${hora12(c.cierre)}.`) : que("door_closed"),
        E2("Es la hora que puso el organizador. Solo él puede cambiarla desde su panel.", "That is the time the organizer set. Only they can change it from their panel."), aviso("otro"), undefined,
        x.nombre ? [x.tipo, E2("su boleto vale: no se marcó", "their ticket is valid: not marked")].filter(Boolean).join(" · ") : undefined);
    case "not_inside":
    case "no_reentry":
    default:
      return rojo(que(x.res), undefined, []);
  }
}

/* Antes de marcar: un grupo («entran N de M»), un evento que pide ID o un boleto transferido (pantalla 11) se confirma con «Entró». */
export function preguntaDe(p: Pregunta, n: number, c: CtxVeredicto, es: boolean, a: { menos: () => void; mas: () => void; entro: () => void; noEntra: () => void }): VeredictoProps {
  const E2 = (s: string, t: string) => dosIdiomas(es, s, t);
  const grupo = p.quedan > 1, transf = p.transferido && !grupo && !p.pideId;
  const MOT_T = E2("Boleto transferido: revisa que el QR esté en su teléfono, no en una captura.", "Transferred ticket: check the QR is on their phone, not a screenshot.");
  // Uno solo (ID o transferido): tipo y los últimos 4 del código («VIP · ··8841»); un grupo: cuántas entradas trae y cuántos entraron.
  const linea = grupo ? [p.tipo, p.mesa && p.mesa !== p.tipo ? p.mesa : null, p.de > 1 ? E2(`${p.de} entradas en un QR`, `${p.de} admissions on one QR`) : null, p.entraron > 0 ? E2(`ya entraron ${p.entraron}`, `${p.entraron} already in`) : null].filter(Boolean).join(" · ")
    : [p.tipo, p.mesa && p.mesa !== p.tipo ? p.mesa : null, ult4(p.code ?? null)].filter(Boolean).join(" · ");
  return {
    tono: "warn", icon: p.pideId ? "shield" : transf ? "share" : "users", palabra: p.pideId ? E2(`PIDE ID · ${p.edad}+`, `CHECK ID · ${p.edad}+`) : transf ? E2("ENTRA · REVISA", "IN · CHECK") : E2("REVISA EL GRUPO", "CHECK THE GROUP"),
    pie: pieDe(c, es), nombre: p.nombre ?? undefined, linea: linea || undefined,
    motivo: p.pideId ? E2(`Mira su identificación. Si no muestra que tiene ${p.edad} o más, no entra.`, `Check their ID. If they cannot show they are ${p.edad} or older, no entry.`) : transf ? MOT_T : undefined,
    grupo: grupo ? { n, t: E2("entran ahora", "getting in now"), s: E2(`de los ${p.quedan} que faltan`, `of the ${p.quedan} still to come`), menos: E2("Uno menos", "One fewer"), mas: E2("Uno más", "One more"), onMenos: a.menos, onMas: a.mas } : undefined,
    ayuda: p.fuera ? E2("SIN CONEXIÓN · El QR es de To’Latino pero no está en la lista de este teléfono (se vendió hace poco). Si lo dejas entrar, se revisa al volver la señal.", "OFFLINE · The QR is To’Latino’s but it is not on this phone’s list (sold recently). If you let them in, it is checked when the signal is back.")
      : p.pideId ? `${E2("Se revisa en persona: To’Latino no guarda foto del ID ni fecha de nacimiento.", "Checked in person: To’Latino keeps no photo of the ID and no date of birth.")}${p.transferido ? ` ${MOT_T}` : ""}`
      : transf ? undefined
      : grupo ? `${E2("Cuenta a los que pasan contigo. Los demás entran después con el mismo QR.", "Count the ones walking in with you. The rest get in later with the same QR.")}${p.transferido ? ` ${MOT_T}` : ""}` : undefined,
    acciones: [
      { l: grupo ? E2(`Entraron ${n}`, `${n} got in`) : p.pideId ? E2(`Tiene ${p.edad} o más · Entró`, `${p.edad} or older · Got in`) : E2("Entró", "Got in"), icon: "check", onClick: a.entro },
      { l: grupo && !p.pideId ? E2("No entra nadie", "Nobody gets in") : E2("No entra", "No entry"), v: "linea", onClick: a.noEntra },
    ],
  };
}
