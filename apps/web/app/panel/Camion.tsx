"use client";
/* C-9 (plan docs/diseno/plan/comida-parte-2.md, T1 a T12; dibujos aprobados) · «Tus paradas» en el panel de un camión o ambulante: la de hoy con «Estoy aquí», las que siguen, publicar una, cambiarla de
   lugar y cancelarla. Todo con los bloques del panel; qué se puede y cuándo lo decide la base (lib/camion-panel.ts).
   Comparado (BU): StreetFoodFinder (el camión publica su semana y la repite) y Square (los pedidos por lugar). */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { DireccionCampo, type ValorDir } from "@/app/_dir/DireccionCampo";
import { MapaPin } from "@/app/_dir/MapaPin";
import { CUPO_MAX, LUGAR_MAX, MOTIVO_MAX } from "@/lib/camion-comun";
import type { PanelCamion, ParadaPanel } from "@/lib/camion-panel";
import { horaPared } from "@/lib/encargos-comun";
import { notaCobros, tieneCobros } from "./cobros-permiso";
import { camionCancelar, camionIrse, camionMarcar, camionMover, camionPublicar } from "./acciones-camion";
import { diaChip, dos, grupo, type Lista } from "./Fogon";
import type { Ctx, Sec } from "./Panel";

export type CamData = { vista: "entrada" | "lista" | "nueva" | "una" | "mover" | "cancelar" | "irse"; panel: PanelCamion; p?: ParadaPanel };
const ruta = (c: Ctx, x = "") => `/panel/${c.d.id}/paradas${x}`;
const MITAD = "minmax(0,1fr) minmax(0,1fr)";
const titulo = (c: Ctx) => c.E2("Tus paradas", "Your stops");
const horas = (c: Ctx, p: { desde: string; hasta: string }) => { const a = horaPared(p.desde), b = horaPared(p.hasta); return `${a.slice(-2) === b.slice(-2) ? a.slice(0, -3) : a} ${c.E2("a", "to")} ${b}`; };
const dia = (c: Ctx, p: { dia: string; hoy: boolean }) => (p.hoy ? c.E2("Hoy", "Today") : diaChip(c, p.dia));
const nPed = (c: Ctx, n: number) => c.E2(`${n} ${n === 1 ? "pedido" : "pedidos"}`, `${n} ${n === 1 ? "order" : "orders"}`);
const masDias = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const hm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/* La entrada en «Lo que vendes» y en Hoy. null: no es un camión, su ciudad no lo tiene, o no hay nada que enseñar en Hoy. */
export function filaCamion(c: Ctx, donde: "hoy" | "vendes"): Bloque | null {
  const { E2 } = c, P = c.cam?.panel, p = P?.paradas[0];
  if (!P?.encendido || (donde === "hoy" && !p)) return null;
  return { type: "rows", lim: donde === "hoy" && p?.pregunta ? "espera" : undefined, items: [{ icon: "pin", t: titulo(c), s: p ? `${dia(c, p)}, ${horas(c, p)}: ${p.lugar}` : E2("Publica dónde vas a estar y la gente pide antes.", "Publish where you’ll be and people order ahead."),
    tag: p?.pregunta ? E2("¿YA LLEGASTE?", "ARE YOU THERE?") : p?.estado === "aqui" ? E2("AHORA", "NOW") : null, tone: p?.pregunta ? "pro" : "signal", chev: true, onClick: () => c.nav(ruta(c)) }] };
}
const permiso = (c: Ctx, P: PanelCamion): Bloque | null => {
  if (P.permiso.al) return null;
  const v = P.permiso.vence, f = v ? new Intl.DateTimeFormat(c.es ? "es-US" : "en-US", { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(`${v}T12:00:00Z`)) : "", ido = !!v && v < P.hoy;
  return { type: "note", tone: "danger", icon: "shield", t: ido ? c.E2(`Tu permiso de comida móvil venció el ${f}. Sube el nuevo para publicar paradas.`, `Your mobile food permit expired on ${f}. Upload the new one to publish stops.`)
    : c.E2("Para publicar paradas necesitas tu permiso de comida móvil verificado.", "To publish stops you need your verified mobile food permit."), ...(c.d.soloVer ? {} : { cta: c.E2("Subir permiso", "Upload permit"), onCta: () => c.nav(`/panel/${c.d.id}/pagina/lic`) }) };
};
const cab = (c: Ctx, eye: string, t: string, atras = ""): Bloque => ({ type: "head", onBack: () => c.nav(ruta(c, atras)), eye, t });

/* ── Una parada: la de hoy al abrir, o la que tocó ── */
function bloquesDe(c: Ctx, P: PanelCamion, p: ParadaPanel, sola: boolean): { izq: Lista; der: Lista } {
  const { E2 } = c, aqui = p.estado === "aqui", ver = !!c.d.soloVer, marcar = (que: "aqui" | "tarde" | "repetir", ok: string) => () => void c.run(() => camionMarcar(c.d.id, p.id, que), ok);
  const llegar = { l: E2("Estoy aquí", "I’m here"), v: "primary" as const, icon: "pin", off: c.pending || !p.puedeLlegar, onClick: marcar("aqui", E2("Listo: ya sales en el mapa.", "Done: you’re on the map.")) };
  const izq: Lista = [grupo(aqui ? E2(`ESTÁS AQUÍ${p.llego ? ` · DESDE LAS ${horaPared(p.llego)}` : ""}`, `YOU’RE HERE${p.llego ? ` · SINCE ${horaPared(p.llego)}` : ""}`) : `${dia(c, p)} · ${horas(c, p)}`.toUpperCase()),
    { type: "rows", items: [{ key: p.id, icon: "pin", t: p.lugar, s: aqui ? E2(`Sales en el mapa hasta las ${horaPared(p.hasta)}`, `You’re on the map until ${horaPared(p.hasta)}`) : p.faltan ? E2(`${nPed(c, p.faltan)} para recoger`, `${nPed(c, p.faltan)} to pick up`) : E2("Todavía sin pedidos", "No orders yet"),
      tag: aqui ? E2("AHORA", "NOW") : p.tarde ? E2("VAS TARDE", "RUNNING LATE") : p.repite ? E2("CADA SEMANA", "EVERY WEEK") : null, tone: aqui ? "signal" : p.tarde ? "pro" : "neutral", chev: false }] },
    p.pregunta ? { type: "note", tone: "warn", icon: "clock", t: E2(`¿Ya llegaste? Tenías que estar desde las ${horaPared(p.desde)} y hay ${nPed(c, p.faltan)}. Si no respondes antes de las ${horaPared(p.pregunta)}, les avisamos que vas tarde y pueden cancelar gratis.`, `Are you there? You were due from ${horaPared(p.desde)} and there ${p.faltan === 1 ? "is" : "are"} ${nPed(c, p.faltan)}. If you don’t reply by ${horaPared(p.pregunta)}, we tell them you’re late and they can cancel for free.`) }
      : p.tarde ? { type: "note", tone: "warn", icon: "clock", t: E2(`Les avisamos que vas tarde. Si no llegas antes de las ${horaPared(p.hasta)}, se les devuelve todo.`, `We told them you’re late. If you don’t arrive by ${horaPared(p.hasta)}, everyone is refunded.`) } : null,
    aqui && p.faltan ? { type: "note", tone: "info", icon: "info", t: E2(`Faltan ${p.faltan} por recoger. La parada termina sola a las ${horaPared(p.hasta)}.`, `${p.faltan} still to pick up. The stop ends on its own at ${horaPared(p.hasta)}.`) } : null,
    ver ? null : aqui ? (p.faltan && !p.irse ? null : { type: "acts", items: [{ l: E2("Me voy", "I’m leaving"), v: "secondary", off: c.pending, onClick: () => (p.faltan ? c.nav(ruta(c, `/${p.id}/irse`)) : irme(c, p, 0)) }] })
      : { type: "acts", items: [llegar, p.pregunta ? { l: E2("Voy tarde", "I’m running late"), v: "secondary", off: c.pending, onClick: marcar("tarde", E2("Les avisamos.", "We let them know.")) } : { l: E2("Cambiar de lugar", "Change the place"), v: "secondary", onClick: () => c.nav(ruta(c, `/${p.id}/mover`)) }] },
    !ver && !aqui && !p.puedeLlegar && p.hoy ? { type: "note", tone: "info", icon: "info", t: E2("«Estoy aquí» se enciende una hora antes de empezar.", "“I’m here” turns on one hour before the start.") } : null,
    aqui && p.faltan ? { type: "note", tone: "ok", icon: "check", t: E2("Les avisamos a quienes pidieron. A quienes te siguen les sale un aviso al día, en la primera parada.", "We told the people who ordered. Your followers get one alert a day, at the first stop.") } : null];
  const mas: Fila[] = ver ? [] : [...(p.repite ? [{ key: "r", icon: "calendar", t: E2("Dejar de repetirla", "Stop repeating it"), s: E2("Las ya publicadas se quedan.", "The ones already published stay."), chev: true, onClick: marcar("repetir", E2("Ya no se repite.", "It no longer repeats.")) }] : []),
    { key: "x", icon: "close", t: p.pregunta || p.tarde ? E2("No voy a llegar", "I won’t make it") : E2("Cancelar la parada", "Cancel the stop"), s: p.faltan ? E2("Devuelve todo a quien pidió.", "Refunds everyone who ordered.") : E2("Deja de salir en tu página.", "It comes off your page."), chev: true, onClick: () => c.nav(ruta(c, `/${p.id}/cancelar`)) }];
  const der: Lista = P.recoge.length ? [{ type: "group", k: E2(`QUIÉN RECOGE · ${P.recoge.length}`, `WHO’S PICKING UP · ${P.recoge.length}`), first: true },
    { type: "rows", items: P.recoge.map((x) => ({ key: x.num, t: x.nombre, s: `#${x.num} · ${horaPared(x.hora)}`, tag: x.espera ? E2("ESPERA RESPUESTA", "AWAITING REPLY") : null, tone: "pro", compact: true, chev: true, onClick: () => c.nav(`/panel/${c.d.id}/hoy?det=ped:${x.num}`) })) }] : [];
  return { izq: [...izq, ...(sola && mas.length ? [{ type: "rows" as const, items: mas }] : [])], der: [...der, ...(sola || !mas.length ? [] : [{ type: "rows" as const, items: mas }])] };
}
function lista(c: Ctx, P: PanelCamion): Bloque[] {
  const { E2 } = c, p = P.paradas[0], ver = !!c.d.soloVer, agregar = () => c.nav(ruta(c, "/nueva"));
  const arriba: Lista = [{ type: "head", eye: E2("PEDIDOS", "ORDERS"), t: titulo(c), ...(ver || !p || !P.encendido ? {} : { act: { l: E2("Agregar parada", "Add a stop"), v: "secondary" as const, icon: "plus", onClick: agregar } }) },
    P.encendido ? permiso(c, P) : { type: "note", tone: "warn", icon: "warning", t: E2("Las paradas están apagadas ahora en tu negocio o en tu ciudad. Las que ya tienen pedidos siguen.", "Stops are off right now for your business or your city. The ones with orders go on.") }];
  if (!p) return dos(c, [...arriba, { type: "empty", icon: "pin", t: E2("Todavía no tienes paradas", "You don’t have any stops yet"), s: E2("Publica dónde vas a estar esta semana. La gente pide antes y tú llegas con pedidos pagados.", "Publish where you’ll be this week. People order ahead and you arrive with paid orders."), ...(ver || !P.encendido ? {} : { cta: E2("Agregar parada", "Add a stop"), onCta: agregar }) }], [], []);
  const B = bloquesDe(c, P, p, false), resto = P.paradas.slice(1), todas = !!c.ui.camTodas;
  return dos(c, arriba, [...B.izq, ...(resto.length ? [{ type: "group" as const, k: E2("LAS QUE SIGUEN", "COMING UP"), first: true, ...(resto.length > 6 && !todas ? { link: E2("Ver todas", "See all"), onLink: () => c.setUi({ camTodas: true }) } : {}) },
    { type: "rows" as const, items: (todas ? resto : resto.slice(0, 6)).map((x) => ({ key: x.id, t: x.lugar, s: `${dia(c, x)} · ${horas(c, x)}`, r: x.n ? nPed(c, x.n) : undefined, chev: true, onClick: () => c.nav(ruta(c, `/${x.id}`)) })) }] : [])], B.der);
}

/* ── El lugar: cómo se llama y el punto exacto ── */
type Lugar = { lugar: string; dir: ValorDir };
const DIR0: ValorDir = { calle: "", zip: "", lugar: null, estado: null, origen: null, pin: null, calidad: null };
const puntoDe = (v: Lugar) => v.dir.pin ?? v.dir.origen;
function campoLugar(c: Ctx, v: Lugar, set: (o: Partial<Lugar>) => void, k: string, base: [number, number]): Lista {
  const { E2 } = c;
  return [{ type: "field", k, val: v.lugar, max: LUGAR_MAX, ph: E2("Estacionamiento del parque", "The park’s parking lot"), onChange: (x) => set({ lugar: x.slice(0, LUGAR_MAX) }), help: E2("Así lo ve la gente. Abajo, el punto exacto.", "This is what people see. The exact point is below.") },
    { type: "pieza", el: <DireccionCampo es={c.es} v={v.dir} onV={(dir) => set({ dir })} centro={base} conMapa={false} sinZip desk={c.desk} etiqueta={E2("BUSCA UNA DIRECCIÓN CERCA", "SEARCH FOR A NEARBY ADDRESS")} /> },
    { type: "pieza", el: <MapaPin es={c.es} desk={c.desk} origen={v.dir.origen ?? base} pin={v.dir.pin} onPin={(pin) => set({ dir: { ...v.dir, pin } })} maxM={Infinity} textos={{ aria: E2("Mapa: mueve el mapa con las flechas hasta que el pin quede donde te estacionas", "Map: move it with the arrow keys until the pin is where you park"), etiqueta: E2("EL PUNTO", "THE POINT"), pie: E2("Mueve el mapa hasta que el pin quede donde te estacionas.", "Move the map until the pin is where you park."), volver: E2("Volver al punto de antes", "Back to the previous point") }} /> }];
}
type Forma = Lugar & { dia: string; desde: number; dura: number; cupo: number; repite: boolean };
function nueva(c: Ctx, P: PanelCamion): Bloque[] {
  const { E2 } = c, F = c.form<Forma>("camnueva", { lugar: "", dir: DIR0, dia: P.hoy, desde: 1020, dura: 180, cupo: 4, repite: false }), v = F.d, mas = !!c.ui.camDias;
  const L = Array.from({ length: mas ? 14 : 5 }, (_, i) => masDias(P.hoy, i));
  const mueve = (k: "desde" | "dura" | "cupo", a: number, z: number, n: number) => ({ onM: () => F.set({ [k]: Math.max(a, v[k] - n) }), onP: () => F.set({ [k]: Math.min(z, v[k] + n) }) });
  const publicar = () => {
    const p = puntoDe(v);
    if (v.lugar.trim().length < 3) return c.toast(E2("Escribe el lugar como lo conoce la gente.", "Write the place the way people know it."));
    if (!p) return c.toast(E2("Pon el punto: busca una dirección o mueve el mapa.", "Set the point: search an address or move the map."));
    void c.run(() => camionPublicar(c.d.id, { lugar: v.lugar, lat: p[0], lng: p[1], dia: v.dia, desde: hm(v.desde), hasta: hm(v.desde + v.dura), cupo: v.cupo, repite: v.repite }), E2("Publicada: ya sale en tu página.", "Published: it’s on your page."), () => { c.nav(ruta(c)); });
  };
  return dos(c, [cab(c, titulo(c).toUpperCase(), E2("Nueva parada", "New stop"))], campoLugar(c, v, F.set, E2("LUGAR", "PLACE"), [P.centro.lat, P.centro.lng]),
    [permiso(c, P),
      { type: "chips", k: E2("DÍA", "DAY"), items: [...L.map((d, i) => ({ l: i ? diaChip(c, d) : E2("Hoy", "Today"), v: v.dia === d ? "selected" : "filter", onClick: () => F.set({ dia: d }) })), ...(mas ? [] : [{ l: E2("Otro", "Other"), v: "filter", onClick: () => c.setUi({ camDias: true }) }])] },
      { type: "step", t: E2("Llegas", "You arrive"), v: horaPared(hm(v.desde)), ...mueve("desde", 0, 1425, 15) },
      { type: "step", t: E2("Te vas", "You leave"), v: horaPared(hm(v.desde + v.dura)), ...mueve("dura", 60, 840, 15) },
      { type: "step", t: E2("Pedidos cada 15 minutos", "Orders every 15 minutes"), v: String(v.cupo), s: E2("Una hora llena ya no se puede escoger.", "A full time can’t be picked."), ...mueve("cupo", 1, CUPO_MAX, 1) },
      { type: "rows", items: [{ key: "r", icon: "calendar", t: E2("Repetir cada semana", "Repeat every week"), s: E2("Se publica sola; la cambias cuando quieras.", "It publishes itself; change it anytime."), tgOn: v.repite, onTg: () => F.set({ repite: !v.repite }) }] },
      { type: "acts", items: [{ l: E2("Publicar parada", "Publish stop"), v: "primary", icon: "check", off: c.pending || !P.permiso.al || !!c.d.soloVer, onClick: publicar }] }], MITAD);
}
function mover(c: Ctx, p: ParadaPanel): Bloque[] {
  const { E2 } = c, F = c.form<Lugar>(`cammover:${p.id}`, { lugar: "", dir: DIR0 }), v = F.d;
  const cambiar = () => {
    const x = puntoDe(v);
    if (v.lugar.trim().length < 3) return c.toast(E2("Escribe el lugar nuevo.", "Write the new place."));
    if (!x) return c.toast(E2("Pon el punto: busca una dirección o mueve el mapa.", "Set the point: search an address or move the map."));
    void c.run(() => camionMover(c.d.id, p.id, { lugar: v.lugar, lat: x[0], lng: x[1] }), (r: { preguntados?: number }) => (r.preguntados ? E2("Cambiada. Les preguntamos a quienes pidieron.", "Changed. We’re asking everyone who ordered.") : E2("Cambiada.", "Changed.")), () => { c.nav(ruta(c)); });
  };
  return dos(c, [cab(c, `${dia(c, p)} · ${horas(c, p)}`.toUpperCase(), E2("Cambiar de lugar", "Change the place"), `/${p.id}`)], campoLugar(c, v, F.set, E2("LUGAR NUEVO", "NEW PLACE"), [p.lat, p.lng]),
    [p.faltan ? { type: "note", tone: "warn", icon: "warning", t: E2(`Hay ${nPed(c, p.faltan)}. A cada uno le preguntamos si le sirve, y tiene hasta que empiece la parada para contestar, o 30 minutos si ya casi empieza; guarda su comida hasta entonces. A quien diga que no, o no responda, se le devuelve todo.`, `There ${p.faltan === 1 ? "is" : "are"} ${nPed(c, p.faltan)}. We ask each one if it works for them; they have until the stop starts to answer, or 30 minutes if it’s about to start. Hold their food until then. Anyone who says no, or doesn’t reply, is fully refunded.`) }
      : { type: "note", tone: "info", icon: "info", t: E2("Nadie ha pedido todavía para esta parada: cambia y ya.", "No one has ordered for this stop yet: just change it.") },
      { type: "acts", items: [{ l: p.faltan ? E2("Cambiar y avisar", "Change and notify") : E2("Cambiar", "Change"), v: "primary", off: c.pending || !!c.d.soloVer, onClick: cambiar }, { l: E2("Volver", "Back"), v: "secondary", onClick: () => c.nav(ruta(c)) }] }], MITAD);
}
function cancelar(c: Ctx, p: ParadaPanel): Bloque[] {
  const { E2 } = c, F = c.form(`camcancelar:${p.id}`, { motivo: "" }), v = F.d, sinPago = p.faltan > 0 && !tieneCobros(c);
  return dos(c, [cab(c, `${dia(c, p)} · ${p.lugar}`.toUpperCase(), E2("Cancelar la parada", "Cancel the stop"), `/${p.id}`)],
    [{ type: "field", k: E2("QUÉ PASÓ (LO VE EL CLIENTE)", "WHAT HAPPENED (CUSTOMERS SEE IT)"), area: true, rows: 3, val: v.motivo, max: MOTIVO_MAX, ph: E2("Se dañó el generador.", "The generator broke down."), onChange: (x) => F.set({ motivo: x.slice(0, MOTIVO_MAX) }) }],
    [...(sinPago ? [notaCobros(c, true)!] : []), { type: "note", tone: "warn", icon: "warning", t: p.faltan ? E2(`${p.faltan === 1 ? "Se devuelve el pedido completo y le avisamos" : `Se devuelven los ${p.faltan} pedidos completos y les avisamos`}. No se puede deshacer.`, `${p.faltan === 1 ? "The order is fully refunded and we let them know" : `All ${p.faltan} orders are fully refunded and we let them know`}. This can’t be undone.`) : E2("Deja de salir en tu página. No se puede deshacer.", "It comes off your page. This can’t be undone.") },
      { type: "acts", items: [{ l: p.faltan ? E2("Cancelar y devolver", "Cancel and refund") : E2("Cancelar la parada", "Cancel the stop"), v: "danger", off: c.pending || !!c.d.soloVer || sinPago || v.motivo.trim().length < 3, onClick: () => void c.run(() => camionCancelar(c.d.id, p.id, v.motivo), E2("Cancelada.", "Canceled."), () => { c.nav(ruta(c)); }) }, { l: E2("Dejarla", "Keep it"), v: "secondary", onClick: () => c.nav(ruta(c)) }] }], MITAD);
}
const irme = (c: Ctx, p: ParadaPanel, vio: number) => void c.run(() => camionIrse(c.d.id, p.id, vio), c.E2("Listo: la parada terminó.", "Done: the stop ended."), () => { c.nav(ruta(c)); });
/* T12 (dibujo camion-mevoy) · Irse con pedidos por recoger: qué le pasa a cada quien, y quedarse es lo primero. */
function irse(c: Ctx, P: PanelCamion, p: ParadaPanel): Bloque[] {
  const { E2 } = c, sinPago = p.vuelven > 0 && !tieneCobros(c), sinListo = P.recoge.some((x) => !x.vuelve && !x.listo), H = horaPared(p.hasta);
  return dos(c, [cab(c, E2(`${horaPared(p.reloj)} · LA PARADA ES HASTA LAS ${H}`, `${horaPared(p.reloj)} · THE STOP IS UNTIL ${H}`), E2(`Faltan ${p.faltan} por recoger`, `${p.faltan} still to pick up`), `/${p.id}`)],
    [{ type: "group", k: E2("SI TE VAS AHORA", "IF YOU LEAVE NOW"), first: true }, { type: "rows", items: P.recoge.map((x) => ({ key: x.num, t: x.nombre, s: `#${x.num} · ${x.vuelve ? E2(`recoge a las ${horaPared(x.hora)}`, `picks up at ${horaPared(x.hora)}`) : E2(`era a las ${horaPared(x.hora)}`, `was due at ${horaPared(x.hora)}`)}`,
      tag: x.vuelve ? E2("SE DEVUELVE", "REFUNDED") : x.listo ? E2("NO RECOGIÓ", "NOT PICKED UP") : E2("SIN «LISTO»", "NOT MARKED READY"), tone: x.vuelve ? "danger" : x.listo ? "neutral" : "pro", compact: true, chev: true, onClick: () => c.nav(`/panel/${c.d.id}/hoy?det=ped:${x.num}`) })) }],
    [...(sinPago ? [notaCobros(c, true)!] : []), { type: "note", tone: "warn", icon: "warning", t: E2("Te vas antes de la hora que publicaste: se le devuelve todo a quien todavía no le toca y a quien lleva menos de 30 minutos tarde. A quien ya se le pasó le vale la regla de «no lo recogió».", "You’re leaving before the time you published: anyone whose time hasn’t come, or who is less than 30 minutes late, is fully refunded. For anyone later than that, the “not picked up” rule applies.") },
      sinListo ? { type: "note", tone: "info", icon: "info", t: E2("Lo que no marcaste «Listo» también termina devolviéndose. Si ya estaba, márcalo antes de irte.", "Anything you didn’t mark “Ready” ends up refunded too. If it was ready, mark it before you leave.") } : null,
      { type: "acts", items: [{ l: E2("Quedarme", "Stay"), v: "primary", onClick: () => c.nav(ruta(c)) }, { l: p.vuelven ? E2(`Irme y devolver ${p.vuelven}`, `Leave and refund ${p.vuelven}`) : E2("Irme", "Leave"), v: "danger", off: c.pending || !!c.d.soloVer || sinPago, onClick: () => irme(c, p, p.vuelven) }] }], MITAD);
}
export function camionBloques(c: Ctx): Sec {
  const { E2 } = c, x = c.cam!, p = x.p;
  if (x.vista === "nueva" && x.panel.encendido) return { blocks: nueva(c, x.panel), ed: null };
  if (x.vista === "lista" || x.vista === "nueva" || x.vista === "entrada") return { blocks: lista(c, x.panel), ed: null };
  if (!p) return { blocks: [cab(c, titulo(c).toUpperCase(), E2("Esa parada ya no está", "That stop is gone")), { type: "empty", icon: "pin", t: E2("Terminó o se canceló", "It ended or was canceled"), s: E2("Mira las que siguen.", "See the ones coming up."), cta: titulo(c), onCta: () => c.nav(ruta(c)) }], ed: null };
  if (x.vista === "mover" && p.estado === "publicada") return { blocks: mover(c, p), ed: null };
  if (x.vista === "irse" && p.estado === "aqui" && p.irse && p.faltan) return { blocks: irse(c, x.panel, p), ed: null };
  if (x.vista === "cancelar") return { blocks: cancelar(c, p), ed: null };
  const B = bloquesDe(c, x.panel, p, true);
  return { blocks: dos(c, [cab(c, titulo(c).toUpperCase(), `${dia(c, p)}, ${horas(c, p)}`)], B.izq, B.der), ed: null };
}
