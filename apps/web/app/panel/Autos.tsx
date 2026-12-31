"use client";
/* Lo que vendes de Venta de Autos (4ic · fase4-iglesias-inmuebles-autos.md §1b hueco #2, §4ic y §5). Compuesto solo con los bloques del
   panel (rows, step, chips, field, kv, note, photos, mprev, kpis, acts):
   - «Inventario»: la lista con su estado (En el lote · Apartado en persona · Vendido · Oculto) y el editor de cada vehículo (VIN, año,
     marca, modelo, versión, carrocería, millaje, transmisión, combustible, tracción, título, historial, inspección del estado, garantía, «no va
     por la calle», CDL, precio, fotos). El total en la puerta lo calcula el servidor mientras se escribe el precio (autosTotal): aquí solo
     se muestra, con su desglose. «Tómale foto al precio del parabrisas» es la ayuda de las fotos.
   - «Tu herramienta · Inventario del lote» (dash2-cat.js L429–443): cada toque se guarda, deja su línea en la auditoría y el servidor
     recalcula el total en la puerta y el pago de ejemplo de todos los carros. REGLAS que no se apagan.
   Cada vehículo que se pinta lleva sus notas (notasCarro): un título salvage dice siempre que no se maneja en la calle. */
import { FORMA_NOTA_PANEL } from "@/lib/formas-lugar-comun";
import { ctaPro } from "./pro-cta";
import { pasoSrv } from "@tolatino/ui";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import {
  BODIES, BODY, BUYERS_GUIDE, DRIVE, ESTADO_CARRO, FUEL, GARANTIA, LINEA_AUTOS_SUB, MESES_BHPH, MESES_PAGO, NO_OBLIGATORIA, PARABRISAS, SALVAGE, SIN_GARANTIA, TITULO, TOPE_CARROS_FREE, TRANS,
  anioDeVin, bhphTexto, conCdl, conInventario, enPausaLic, garantiaTexto, limpiarVin, lineaAutos, marcaDeVin, nombreCarro, notasCarro, pagoTexto, pctBp, pideMillas, puertaK, puertaTexto, usaPlacasGenerales, reglasAutos, resumenAutos, sinVin,
  tituloAutos, totalPagoTexto, usd, vinValido, visibleCarro,
  type Bhph, type Body, type CarroAuto, type Drive, type EstadoCarro, type Fuel, type Garantia, type HerrAutos, type Pago, type PlanCarro, type Puerta, type Titulo, type Trans,
} from "@/lib/autos-comun";
import { juntas, subirFoto } from "@/lib/subir-foto";
import { cortoVis } from "@/lib/inmuebles-comun";
import { DIA_FE, horaFe } from "@/lib/fe-comun";
import { autosEstado, autosGuardar, autosHerramienta, autosTotal } from "./acciones-autos";
import type { Ctx, Sec } from "./Panel";
import { enteroDe, leerDolares, leerEntero, leerPorcentaje, malEscrito, noSiMal, numeroDe, tecleo, cajaDinero, cajaCantidad } from "@/lib/dinero-comun";

const lock = (t: string, s: string): Fila => ({ icon: "lock", ibg: "rgba(11,14,18,.06)", ifg: "var(--tl-ink)", t, s, compact: true });
const bi = (x: { es: string; en: string } | null | undefined, es: boolean) => (x ? (es ? x.es : x.en || x.es) : "");
const tone = (s: EstadoCarro) => (s === "lot" ? "signal" : s === "pending" ? "action" : s === "hidden" ? "neutral" : "danger");
const millasL = (x: Pick<CarroAuto, "miles" | "hours">, es: boolean) => (x.miles != null ? `${x.miles.toLocaleString("en-US")} ${es ? "millas" : "miles"}` : x.hours != null ? `${x.hours.toLocaleString("en-US")} ${es ? "horas de motor" : "engine hours"}` : "");
const estL = (s: EstadoCarro, E2: (es: string, en: string) => string) => ESTADO_CARRO(E2)[s];

/* La fila de «Inventario» y la de «Tu herramienta» en Lo que vendes. */
export function filaInventario(c: Ctx): Fila | null {
  const h = c.svc?.autos, { E2 } = c;
  if (!h || !conInventario(h.kind)) return null;
  const vis = enPausaLic(h) ? 0 : h.carros.filter((x) => visibleCarro(x.status) && x.adm == null).length;
  return { icon: "car", t: E2("Inventario", "Inventory"), s: h.carros.length ? E2(`${h.carros.length} vehículos · ${vis} en tu página`, `${h.carros.length} vehicles · ${vis} on your page`) : E2("Agrega el primero: VIN, precio y fotos.", "Add the first one: VIN, price and photos."),
    tag: vis ? E2("EN TU PÁGINA", "LIVE") : null, tone: "signal", chev: true, onClick: () => c.go("mod", "inventario") };
}
export function filaHerramientaAutos(c: Ctx): Fila | null {
  const h = c.svc?.autos, { E2, es } = c;
  if (!h) return null;
  if (!conInventario(h.kind)) return { icon: "car", t: E2("Tu herramienta", "Your tool"), s: resumenAutos(h, es), tag: E2("TU HERRAMIENTA", "YOUR TOOL"), tone: "action" };
  return { icon: "car", t: tituloAutos(h, es), s: resumenAutos(h, es), tag: E2("TU HERRAMIENTA", "YOUR TOOL"), tone: "action", chev: true, onClick: () => c.go("mod", "herramienta") };
}

/* S-58 · Sus carros salen con la licencia de dealer al día: por qué están en pausa, o hasta cuándo siguen mientras se revisa la renovación. */
function notaLicencia(c: Ctx): Bloque | null {
  const { est, hasta } = c.svc!.autos!.anuncio, { E2, es } = c, d = hasta ? new Date(`${hasta}T12:00:00Z`).toLocaleDateString(es ? "es-US" : "en-US", { day: "numeric", month: "long", timeZone: "UTC" }) : "";
  if (est === "ok") return null;
  const t = est === "gracia" ? E2(`Revisamos la renovación de tu licencia de dealer. Tus carros siguen en tu página, sin el sello, hasta el ${d}.`, `We are reviewing your dealer license renewal. Your cars stay on your page, without the seal, until ${d}.`)
    : est === "revision" ? E2("Tus carros están en pausa: salen en tu página en cuanto verifiquemos tu licencia de dealer.", "Your cars are paused: they show on your page as soon as we verify your dealer license.")
    : est === "vencida" ? E2("Tus carros están en pausa: tu licencia de dealer venció. No se borró nada y vuelven solos cuando verifiquemos la renovada.", "Your cars are paused: your dealer license expired. Nothing was deleted and they come back on their own once we verify the renewed one.")
    : est === "fecha" ? E2("Tus carros están en pausa: a tu licencia de dealer le falta la fecha de vencimiento. Escríbela en Tus licencias.", "Your cars are paused: your dealer license is missing its expiration date. Add it in Your licenses.")
    : E2("Tus carros están en pausa: para que salgan en tu página hace falta tu licencia de dealer verificada.", "Your cars are paused: they need your verified dealer license to show on your page.");
  return { type: "note", tone: est === "gracia" || est === "revision" ? "warn" : "danger", icon: "law", t, cta: E2("Tus licencias", "Your licenses"), onCta: () => c.go("pag", "lic") };
}

/* ── Inventario: la lista ── */
export function inventarioBloques(c: Ctx): Sec {
  const h = c.svc!.autos!, { E2, es, ui } = c, f = (ui.autoF as string) || "all";
  const out: (Bloque | null)[] = [{ type: "head", eye: E2("LO QUE VENDES", "WHAT YOU SELL"), t: E2("Inventario", "Inventory"), onBack: () => c.go("mod"),
    s: E2("Cada vehículo con su VIN, su millaje, su título y el total en la puerta que calcula To’Latino.", "Each vehicle with its VIN, mileage, title and the out-the-door total calculated by To’Latino."),
    act: { l: E2("Agregar", "Add"), icon: "plus", onClick: () => c.det("auto:new") } }];
  out.push({ type: "note", tone: "ink", icon: "lock", t: bi(lineaAutos(h.kind, h.pro), es) });
  out.push(notaLicencia(c));
  const vis = enPausaLic(h) ? [] : h.carros.filter((x) => visibleCarro(x.status) && x.adm == null);
  out.push({ type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [{ k: E2("EN TU PÁGINA", "ON YOUR PAGE"), v: String(vis.length), s: !h.pro ? E2(`Free: hasta ${TOPE_CARROS_FREE}`, `Free: up to ${TOPE_CARROS_FREE}`) : undefined },
    { k: E2("APARTADOS", "ON HOLD"), v: String(h.carros.filter((x) => x.status === "pending").length) }, { k: E2("VENDIDOS · 30 DÍAS", "SOLD · 30 DAYS"), v: String(h.vendidos30) }] });
  const F: [string, string, (x: CarroAuto) => boolean][] = [["all", E2("Todos", "All"), () => true], ["lot", E2("En el lote", "On the lot"), (x) => visibleCarro(x.status) && x.adm == null],
    ["sold", E2("Vendidos", "Sold"), (x) => x.status === "sold"], ["hidden", E2("Ocultos", "Hidden"), (x) => x.status === "hidden" || x.adm != null]];
  out.push({ type: "chips", items: F.map(([k, l, fn]) => ({ l: `${l} · ${h.carros.filter(fn).length}`, v: f === k ? "selected" : "filter", onClick: () => c.setUi({ autoF: k }) })) });
  const L = h.carros.filter((F.find((x) => x[0] === f) ?? F[0]!)[2]);
  if (!L.length) out.push({ type: "empty", icon: "car", t: h.carros.length ? E2("Nada aquí", "Nothing here") : E2("Aún no tienes vehículos", "No vehicles yet"),
    s: E2("Con el VIN, el millaje y el precio ya sale en tu página con su total en la puerta.", "With the VIN, mileage and price it shows on your page with its out-the-door total."), cta: E2("Agregar", "Add"), onCta: () => c.det("auto:new") });
  else out.push({ type: "rows", cols: c.desk && c.w >= 1100 && !c.ruta.det ? "repeat(2,minmax(0,1fr))" : undefined, items: L.map((x): Fila => ({
    key: x.id, img: x.fotos[0] ? `url("${x.fotos[0]}")` : undefined, imgIni: x.fotos[0] ? undefined : x.make.slice(0, 1), imgW: "52px", t: bi(x.name, es),
    s: [millasL(x, es), TITULO(E2)[x.title], x.title === "salvage" ? bi(SALVAGE, es) : ""].filter(Boolean).join(" · "),
    m: x.adm != null ? E2("OCULTO POR TO’LATINO", "HIDDEN BY TO’LATINO") : x.espera ? E2("FALTA EL IMPUESTO DE TU CIUDAD", "YOUR CITY’S TAX IS MISSING") : `${puertaK(x.puerta, es)} ${usd(x.puerta.otd)}`,
    mFg: x.adm != null ? "var(--tl-danger)" : undefined, r: usd(x.puerta.price), tag: x.adm != null ? E2("NO SE VE", "NOT SHOWING") : x.espera ? E2("BORRADOR", "DRAFT") : estL(x.status, E2).toUpperCase(), tone: x.adm != null || x.espera ? "ink" : tone(x.status), chev: true, onClick: () => c.det(`auto:${x.id}`) })) });
  if (!h.pro) out.push({ type: "note", tone: "warn", t: E2(`Con Free se ven ${TOPE_CARROS_FREE} vehículos en tu página. Los vendidos u ocultos no cuentan.`, `On Free, ${TOPE_CARROS_FREE} vehicles show on your page. Sold or hidden ones do not count.`), ...ctaPro(c, "Pro") });
  out.push({ type: "note", tone: "info", icon: "info", t: bi(LINEA_AUTOS_SUB, es) });
  return { blocks: out, ed: null };
}

/* ── Vehículo: el editor (auto:new · auto:{id}) ── */
type FC = {
  vin: string; year: string; make: string; model: string; trim: string; body: Body; miles: string; hours: string; trans: Trans | null; fuel: Fuel | null; drive: Drive | null; title: Titulo;
  history: boolean; historySrc: string; inspeccion: boolean; warranty: Garantia; wMonths: string; wMiles: string; street: boolean; cdl: boolean; price: string; placas: string; plan: "gen" | "own" | "off"; pDown: string; pApr: string; pWeek: string; pMon: number | null; desc: string; descEn: string; fotos: string[];
};
type Cot = { k: string; puerta: Puerta; est: Pago | null; bhph: Bhph | null; no?: { apr: number; max: number | null } };
/* El precio de un carro va en dólares enteros. Vacío = 0; mal escrito = NaN (la caja dice por qué y no se guarda). */
const dol = (s: string) => numeroDe(s, leerDolares, 0);
const ent = (s: string) => (s.trim() ? enteroDe(s) : null);
const planF = (q: PlanCarro | null): Pick<FC, "plan" | "pDown" | "pApr" | "pWeek" | "pMon"> => (!q || "off" in q ? { plan: q ? "off" : "gen", pDown: "", pApr: "", pWeek: "", pMon: null }
  : { plan: "own", pDown: String(q.down / 100), pApr: q.aprBp != null ? String(q.aprBp / 100) : "", pWeek: q.week != null ? String(q.week / 100) : "", pMon: q.months });
/* La tasa se escribe en por ciento, con un decimal («8.9»), y se guarda en centésimas de punto. Vacía o mal escrita = null. */
const LEE_TASA = (t: unknown) => leerPorcentaje(t, { max: 30, decimales: 1 });
const tasaBp = (s: string) => { const n = numeroDe(s, LEE_TASA); return Number.isFinite(n) ? Math.round(n * 100) : null; };
/* Lo que se manda: null = el general, sin plan, o el suyo. Un dato que falta va null y el servidor dice qué falta. */
const planDeF = (z: FC, bhph: boolean) => (z.plan === "gen" ? null : z.plan === "off" ? { off: true as const }
  : { down: z.pDown ? dol(z.pDown) : (null as unknown as number), months: z.pMon as number, ...(bhph ? { week: z.pWeek ? dol(z.pWeek) : null } : { aprBp: tasaBp(z.pApr) }) });
let espera: ReturnType<typeof setTimeout> | null = null;

export function carroDetalle(c: Ctx, id: string): Sec {
  const { E2, es } = c, h = c.svc?.autos, isNew = id === "new", x0 = h?.carros.find((x) => x.id === id) ?? null;
  if (!h || (!isNew && !x0)) return { blocks: [{ type: "head", t: E2("Ya no está", "No longer here"), onBack: c.closeDet }], ed: null };
  const base: FC = x0 ? {
    vin: x0.vin ?? "", year: String(x0.year), make: x0.make, model: x0.model, trim: x0.trim ?? "", body: x0.body, miles: x0.miles != null ? String(x0.miles) : "", hours: x0.hours != null ? String(x0.hours) : "",
    trans: x0.trans, fuel: x0.fuel, drive: x0.drive, title: x0.title, history: x0.history, historySrc: x0.historySrc ?? "", inspeccion: x0.inspeccion, warranty: x0.warranty,
    wMonths: x0.wMonths != null ? String(x0.wMonths) : "", wMiles: x0.wMiles != null ? String(x0.wMiles) : "", street: x0.street, cdl: x0.cdl, price: String(x0.puerta.price / 100), placas: x0.tagsOwn != null ? String(x0.tagsOwn / 100) : "", ...planF(x0.plan),
    desc: x0.desc.es, descEn: x0.desc.en === x0.desc.es ? "" : x0.desc.en, fotos: x0.fotos,
  } : {
    vin: "", year: "", make: "", model: "", trim: "", body: h.kind === "moto" ? "moto" : h.kind === "work" ? "trabajo" : "carro", miles: "", hours: "", trans: "automatica", fuel: "gasolina", drive: null, title: "limpio",
    history: false, historySrc: "", inspeccion: false, warranty: h.garantia ? "dealer" : "como_esta", wMonths: h.garantia ? String(h.garantia) : "", wMiles: h.garantia ? String(h.garantia * 1000) : "",
    street: true, cdl: false, price: "", placas: "", ...planF(null), desc: "", descEn: "", fotos: [],
  };
  const F = c.form<FC>(`det:auto:${id}`, base), d = F.d, set = F.set, B = BODY[d.body];
  const vin = limpiarVin(d.vin), yr = enteroDe(d.year, 0) || 0, cents = dol(d.price);
  // El total en la puerta mientras se escribe el precio: lo calcula el servidor (impuesto de la ciudad, placas y cargo ≤ tope).
  const llave = (z: FC) => `${dol(z.price)}|${z.placas}|${usaPlacasGenerales(z.body, z.street)}|${z.year}|${JSON.stringify(planDeF(z, h.kind === "bhph"))}`;
  const cotizar = (z: FC) => {
    const precio = dol(z.price), k = llave(z);
    if (espera) clearTimeout(espera);
    if (!(precio >= 10000)) { c.setUi({ [`otd:${id}`]: null }); return; }
    espera = setTimeout(() => { void autosTotal(c.d.id, precio, { placas: z.placas ? dol(z.placas) : null, body: z.body, calle: z.street, plan: planDeF(z, h.kind === "bhph"), anio: enteroDe(z.year) || null }).then((r) => c.setUi({ [`otd:${id}`]: r.ok ? ({ k, puerta: r.puerta, est: r.est, bhph: r.bhph, no: r.no } as Cot) : { k, falla: true } })).catch(() => c.setUi({ [`otd:${id}`]: { k, falla: true } })); }, 350);
  };
  // Lo que mueve el total (precio, placas, qué es, título, si va por la calle) pide la cuenta otra vez.
  const setC = (z: Partial<FC>) => { set(z); cotizar({ ...d, ...z }); };
  const gen = usaPlacasGenerales(d.body, d.street) ? h.tags : null;
  const cot0 = c.ui[`otd:${id}`] as Cot | { k: string; falla: true } | null | undefined, kAhora = llave(d), falla = !!cot0 && "falla" in cot0 && cot0.k === kAhora, cot = cot0 && !("falla" in cot0) ? cot0 : null;
  const vivo: Cot | null = cot && cot.k === kAhora ? cot : x0 && !x0.espera && kAhora === llave(base) ? { k: kAhora, puerta: x0.puerta, est: x0.est, bhph: x0.bhph } : null;
  const out: (Bloque | null)[] = [{ type: "head", eye: isNew ? E2("VEHÍCULO NUEVO", "NEW VEHICLE") : `${E2("VEHÍCULO", "VEHICLE")} · ${estL(x0!.status, E2).toUpperCase()}`,
    t: isNew ? E2("Nuevo vehículo", "New vehicle") : bi(x0!.name, es), s: isNew ? E2("Con el VIN, el millaje y el precio ya sale en tu página con su total en la puerta.", "With the VIN, mileage and price it shows on your page with its out-the-door total.") : [es ? B.es : B.en, millasL(x0!, es)].filter(Boolean).join(" · "), onBack: c.closeDet }];
  if (x0?.adm != null) out.push({ type: "note", tone: "danger", icon: "ban", t: E2(`To’Latino ocultó este vehículo: no sale en tu página. Motivo: ${x0.adm}`, `To’Latino hid this vehicle: it is not on your page. Reason: ${x0.adm}`) });
  // Fotos: la primera sale en la lista. La ayuda de captura: el precio del parabrisas.
  out.push({ type: "photos", k: E2("FOTOS · LA PRIMERA SALE EN LA LISTA", "PHOTOS · THE FIRST ONE SHOWS IN THE LIST"), count: `${d.fotos.length}/12`, cols: 4, items: d.fotos.map((u) => ({ key: u, bg: `url("${u}")`, onClick: () => set({ fotos: d.fotos.filter((z) => z !== u) }) })),
    addL: E2("Subir foto", "Upload photo"), onAdd: d.fotos.length >= 12 ? undefined : () => c.pickFiles(true, async (fs) => { const L = [...d.fotos]; for (const f of juntas("item", fs.slice(0, 12 - L.length))) { const r = await subirFoto(f); if (r.ok && r.url) L.push(r.url); else { c.toast(r.mensaje ? r.mensaje[es ? "es" : "en"] : E2("No se pudo subir la foto.", "Couldn’t upload the photo.")); break; } } set({ fotos: L }); }) });
  out.push({ type: "note", tone: "info", icon: "image", t: E2(`${bi(PARABRISAS, true)}: así el precio de la app es el mismo del carro. Toca una foto para quitarla; nada de personas ni papeles con datos.`, `${bi(PARABRISAS, false)}: so the app price matches the car. Tap a photo to remove it; no people or documents with personal data.`) });
  out.push({ type: "chips", k: E2("QUÉ ES", "WHAT IT IS"), items: BODIES.map((k) => ({ l: es ? BODY[k].es : BODY[k].en, v: d.body === k ? "selected" : "filter", onClick: () => setC({ body: k, street: BODY[k].calle && d.title !== "salvage", cdl: conCdl(k) ? d.cdl : false }) })) });
  // VIN: 17 letras y números (sin I, O ni Q). El servidor revisa el dígito verificador; aquí solo se avisa mientras se escribe.
  out.push({ type: "group", k: E2("EL VEHÍCULO", "THE VEHICLE") },
    { type: "field", k: sinVin(d.body, yr || 2000) ? E2("VIN · OPCIONAL", "VIN · OPTIONAL") : "VIN", val: d.vin, max: 17, count: `${vin.length}/17`, ph: "1HGCM82633A004352", help: E2("Está en el parabrisas, abajo del lado del chofer, y en la puerta.", "It is on the windshield, driver’s side, and on the door."), onChange: (v) => set({ vin: limpiarVin(v) }) });
  if (vin.length === 17 && !vinValido(vin)) out.push({ type: "note", tone: "warn", icon: "info", t: E2("Ese VIN no cuadra con su dígito verificador: revisa letra por letra.", "That VIN does not match its check digit: check it character by character.") });
  if (vin.length === 17 && vinValido(vin) && (!d.year || !d.make)) {
    const ay = anioDeVin(vin, new Date().getFullYear()), mk = marcaDeVin(vin);
    if (ay || mk) out.push({ type: "acts", pt: "0", items: [{ l: E2("Llenar año y marca con el VIN", "Fill year and make from the VIN"), v: "secondary", icon: "check", onClick: () => setC({ year: d.year || (ay ? String(ay) : ""), make: d.make || (mk ?? "") }) }] });
  }
  out.push(cajaCantidad(E2, { k: E2("AÑO DEL MODELO", "MODEL YEAR"), val: d.year, decimales: 0, cero: false, ph: "2018", onChange: (v) => setC({ year: v }) }),
    { type: "field", k: E2("MARCA", "MAKE"), val: d.make, max: 30, ph: "Toyota", onChange: (v) => set({ make: v.slice(0, 30) }) },
    { type: "field", k: E2("MODELO", "MODEL"), val: d.model, max: 40, ph: "RAV4", onChange: (v) => set({ model: v.slice(0, 40) }) },
    { type: "field", k: E2("VERSIÓN · OPCIONAL", "TRIM · OPTIONAL"), val: d.trim, max: 40, ph: "LE AWD", onChange: (v) => set({ trim: v.slice(0, 40) }) });
  if (d.body === "bote") out.push(cajaCantidad(E2, { k: E2("HORAS DE MOTOR", "ENGINE HOURS"), val: d.hours, decimales: 0, suf: E2("horas", "hours"), onChange: (v) => set({ hours: v }) }));
  else out.push(cajaCantidad(E2, { k: pideMillas(d.body) ? E2("MILLAJE", "MILEAGE") : E2("MILLAJE · OPCIONAL", "MILEAGE · OPTIONAL"), val: d.miles, decimales: 0, suf: E2("millas", "miles"), onChange: (v) => set({ miles: v }) }));
  if (!["bote", "golf", "trailer", "remolque"].includes(d.body)) {
    out.push({ type: "chips", k: E2("TRANSMISIÓN", "TRANSMISSION"), items: TRANS.map(([k, le, ln]) => ({ l: es ? le : ln, v: d.trans === k ? "selected" : "filter", onClick: () => set({ trans: d.trans === k ? null : k }) })) },
      { type: "chips", k: E2("COMBUSTIBLE", "FUEL"), items: FUEL.map(([k, le, ln]) => ({ l: es ? le : ln, v: d.fuel === k ? "selected" : "filter", onClick: () => set({ fuel: d.fuel === k ? null : k }) })) },
      { type: "chips", k: E2("TRACCIÓN · OPCIONAL", "DRIVETRAIN · OPTIONAL"), items: DRIVE.map(([k, le, ln]) => ({ l: es ? le : ln, v: d.drive === k ? "selected" : "filter", onClick: () => set({ drive: d.drive === k ? null : k }) })) });
  }
  // Título e historial: lo declara el dealer (To'Latino no compra historiales); salvage = no va por la calle.
  out.push({ type: "group", k: E2("TÍTULO E HISTORIAL", "TITLE AND HISTORY") },
    { type: "chips", k: E2("TÍTULO", "TITLE"), items: (["limpio", "reconstruido", "salvage"] as Titulo[]).map((t) => ({ l: TITULO(E2)[t], v: d.title === t ? "selected" : "filter", onClick: () => setC({ title: t, street: t === "salvage" ? false : BODY[d.body].calle, inspeccion: t !== "salvage" && d.inspeccion }) })) });
  if (d.title === "salvage") out.push({ type: "note", tone: "danger", icon: "ban", t: bi(SALVAGE, es) });
  out.push({ type: "rows", cols: c.desk ? "repeat(2,minmax(0,1fr))" : undefined, items: [
    { icon: "check", t: E2("Tiene historial del carro", "Has a vehicle history report"), s: E2("Lo das tú; To’Latino no compra historiales.", "You provide it; To’Latino does not buy reports."), tgOn: d.history, onTg: () => set({ history: !d.history }), compact: true },
    d.title === "salvage" ? lock(E2("Sin inspección del estado", "No state inspection"), E2("Con título salvage no la tiene; al pasarla cambia su título.", "A salvage title does not have it; once it passes, the title changes."))
      : { icon: "shield", t: E2("Inspección del estado al día", "State inspection current"), tgOn: d.inspeccion, onTg: () => set({ inspeccion: !d.inspeccion }), compact: true },
    d.title === "salvage" ? lock(E2("No va por la calle", "Not street legal"), E2("Salvage: hasta pasar la inspección del estado.", "Salvage: until it passes state inspection."))
      : { icon: "car", t: E2("Va por la calle", "Street legal"), s: d.street ? E2("Se puede manejar en la calle.", "Can be driven on the street.") : E2("Tu página dice «No va por la calle».", "Your page says “Not street legal”."), tgOn: d.street, onTg: () => setC({ street: !d.street }), compact: true },
    ...(conCdl(d.body) ? [{ icon: "law", t: E2("Necesita CDL (26,001 libras o más)", "Needs a CDL (26,001 lbs or more)"), tgOn: d.cdl, onTg: () => set({ cdl: !d.cdl }), compact: true } as Fila] : [])] });
  if (d.history) out.push({ type: "field", k: E2("DE QUIÉN ES EL HISTORIAL", "WHO PROVIDES THE HISTORY"), val: d.historySrc, max: 30, ph: "Carfax", onChange: (v) => set({ historySrc: v.slice(0, 30) }) });
  // Garantía: lo mismo que la Buyers Guide de la ventana.
  out.push({ type: "group", k: E2("GARANTÍA", "WARRANTY") },
    { type: "chips", items: (["como_esta", "dealer", "fabrica", "certificado"] as Garantia[]).map((g) => ({ l: GARANTIA(es)[g], v: d.warranty === g ? "selected" : "filter", onClick: () => set({ warranty: g, wMonths: g === "como_esta" ? "" : d.wMonths || "3", wMiles: g === "como_esta" ? "" : d.wMiles }) })) });
  if (d.warranty !== "como_esta") out.push(cajaCantidad(E2, { k: E2("MESES", "MONTHS"), val: d.wMonths, decimales: 0, suf: E2("meses", "months"), onChange: (v) => set({ wMonths: v }) }),
    cajaCantidad(E2, { k: E2("MILLAS · OPCIONAL", "MILES · OPTIONAL"), val: d.wMiles, decimales: 0, suf: E2("millas", "miles"), onChange: (v) => set({ wMiles: v }) }));
  out.push({ type: "note", tone: "ink", icon: "law", t: bi(BUYERS_GUIDE, es) });
  // Precio y total en la puerta (del servidor).
  out.push({ type: "group", k: E2("PRECIO", "PRICE") },
    cajaDinero(E2, { k: E2("PRECIO · ANTES DE IMPUESTO, PLACAS Y CARGOS", "PRICE · BEFORE TAX, TAGS AND FEES"), val: d.price, cero: true, enteros: true, ph: "0", onChange: (v) => setC({ price: v }) }),
    cajaDinero(E2, { k: E2("PLACAS Y TÍTULO DE ESTE CARRO · OPCIONAL", "TAGS AND TITLE FOR THIS CAR · OPTIONAL"), val: d.placas, cero: true, enteros: true, max: 1000, ph: gen != null ? String(gen / 100) : "",
      help: gen != null ? E2(`Vacío: usa tus ${usd(gen)} generales.`, `Blank: uses your general ${usd(gen)}.`) : E2("Vacío: tu página dice que se cotizan aparte y no entran en el total.", "Blank: your page says they are quoted separately, outside the total."), onChange: (v) => setC({ placas: v }) }));
  out.push({ type: "kv", items: [{ k: E2("EN LA PUERTA · LO CALCULA TO’LATINO", "OUT THE DOOR · CALCULATED BY TO’LATINO"), v: vivo ? puertaTexto(vivo.puerta, es) : h.taxBp == null ? E2("Falta el impuesto de tu ciudad", "Your city’s tax is missing") : cents && falla ? E2("No se pudo calcular ahora. Al guardar sale con su total.", "Could not calculate it now. It gets its total when you save.") : cents ? E2("Calculando…", "Calculating…") : E2("Escribe el precio", "Type the price") }] });
  if (vivo?.est) out.push({ type: "note", tone: "info", icon: "dollar", t: `${pagoTexto(vivo.est, es)}. ${totalPagoTexto(vivo.est, es)}.` });
  if (vivo?.bhph) out.push({ type: "note", tone: "info", icon: "dollar", t: `${bhphTexto(vivo.bhph, es)}.` });
  if (h.taxBp == null) out.push({ type: "note", tone: "warn", icon: "clock", t: E2("To’Latino todavía no tiene el impuesto de tu ciudad y lo está revisando. Guarda el carro: queda en borrador y sale solo, con su total, en cuanto esté.", "To’Latino does not have your city’s tax yet and is checking it. Save the car: it stays as a draft and shows by itself, with its total, as soon as it is ready.") });
  if (vivo?.no) out.push({ type: "note", tone: "warn", icon: "law", t: vivo.no.max == null ? E2("Todavía no tenemos la tasa máxima de tu estado: este carro sale sin ejemplo de pago hasta que To’Latino la revise.", "We do not have your state’s maximum rate yet: this car shows no payment example until To’Latino checks it.")
    : E2(`Este plan sale a ${pctBp(vivo.no.apr)} y tu estado permite hasta ${pctBp(vivo.no.max)} en un carro de ese año: no sale en tu página.`, `This plan comes to ${pctBp(vivo.no.apr).replace(" %", "%")} and your state allows up to ${pctBp(vivo.no.max).replace(" %", "%")} on a car of that year: it does not show on your page.`) });
  // D7 · El plan de este carro. Solo si el negocio financia: el suyo, el general o ninguno.
  const esB = h.kind === "bhph";
  if (esB || h.fin) {
    out.push({ type: "chips", k: E2("PLAN DE PAGO DE ESTE CARRO", "PAYMENT PLAN FOR THIS CAR"), items: ([["gen", E2("El de Tu herramienta", "The one in Your tool")], ["own", E2("Uno propio", "Its own")], ["off", E2("Sin plan", "No plan")]] as const).map(([k, l]) => ({ l, v: d.plan === k ? "selected" : "filter", onClick: () => setC({ plan: k }) })) });
    if (d.plan === "own") {
      out.push(cajaDinero(E2, { k: E2("ENGANCHE", "DOWN PAYMENT"), val: d.pDown, cero: true, enteros: true, onChange: (v) => setC({ pDown: v }) }),
        esB ? cajaDinero(E2, { k: E2("PAGO A LA SEMANA", "WEEKLY PAYMENT"), val: d.pWeek, cero: false, enteros: true, onChange: (v) => setC({ pWeek: v }) })
          : cajaCantidad(E2, { k: E2("TASA (APR)", "RATE (APR)"), val: d.pApr, decimales: 1, max: 30, suf: "%", onChange: (v) => setC({ pApr: v }) }),
        { type: "chips", k: E2("MESES", "MONTHS"), help: E2("van juntos o no sale ningún pago", "all together or no payment shows"), items: (esB ? MESES_BHPH : MESES_PAGO).map((n) => ({ l: String(n), v: d.pMon === n ? "selected" : "filter", onClick: () => setC({ pMon: n }) })) });
    }
  }
  if (h.kind === "bhph" && vivo && !vivo.bhph && d.plan !== "off") out.push({ type: "note", tone: "warn", icon: "dollar", t: E2("Con tu enganche y tu pago a la semana no se cubre el total en la puerta de este carro: no sale plan de pagos. Cámbialos en Tu herramienta o ponle uno propio.", "Your down payment and weekly payment do not cover this car’s out-the-door total: no payment plan shows. Change them in Your tool or give it its own.") });
  out.push({ type: "field", k: E2("DESCRIPCIÓN · OPCIONAL", "DESCRIPTION · OPTIONAL"), val: d.desc, area: true, rows: 3, max: 300, count: `${d.desc.length}/300`, ph: E2("Un dueño, gomas nuevas, mantenimiento al día…", "One owner, new tires, maintenance up to date…"),
    help: E2("El pago al mes y el enganche los calcula To’Latino con la tasa y los meses: no los escribas aquí.", "Monthly payments and down payments are calculated by To’Latino with the rate and term: don’t type them here."), onChange: (v) => set({ desc: v.slice(0, 300) }) },
    { type: "field", k: E2("DESCRIPCIÓN EN INGLÉS · OPCIONAL", "DESCRIPTION IN ENGLISH · OPTIONAL"), val: d.descEn, area: true, rows: 2, max: 300, onChange: (v) => set({ descEn: v.slice(0, 300) }) });
  // Así se ve (con el total del servidor) y lo que dice debajo.
  const nombre = yr && d.make && d.model ? nombreCarro(yr, d.make, d.model, d.trim || null) : E2("Año, marca y modelo", "Year, make and model");
  const notas = notasCarro({ title: d.title, street: d.street, body: d.body, cdl: d.cdl, warranty: d.warranty, wMonths: enteroDe(d.wMonths) || null, wMiles: enteroDe(d.wMiles) || null, history: d.history, historySrc: d.historySrc || null }, es);
  out.push({ type: "mprev", k: E2("ASÍ SE VE EN TU PÁGINA", "HOW IT LOOKS ON YOUR PAGE"), name: nombre, desc: (es ? d.desc : d.descEn || d.desc) || "", price: cents ? usd(cents) : "$0",
    tags: [...(vivo ? [{ label: `${puertaK(vivo.puerta, es)} ${usd(vivo.puerta.otd)}`, tone: "ink" }] : []), ...(enteroDe(d.miles) >= 0 ? [{ label: `${enteroDe(d.miles).toLocaleString("en-US")} ${E2("MILLAS", "MILES")}`, tone: "neutral" }] : []),
      { label: TITULO(E2)[d.title].toUpperCase(), tone: d.title === "limpio" ? "signal" : "danger" }], image: d.fotos[0] ?? "" });
  for (const t of notas) out.push({ type: "note", tone: t === bi(SALVAGE, es) ? "danger" : "info", icon: t === bi(SALVAGE, es) ? "ban" : "info", t });
  const ponEstado = (s: EstadoCarro) => c.run(() => autosEstado(c.d.id, id, s), E2("Guardado · tu página ya lo dice.", "Saved · your page says so now."));
  if (!isNew) out.push({ type: "chips", k: E2("ESTADO · SE GUARDA AL TOCAR", "STATUS · SAVED WHEN TAPPED"), items: (["lot", "pending", "sold", "hidden"] as EstadoCarro[]).map((s) => ({ l: estL(s, E2), v: x0!.status === s ? "selected" : "filter",
    onClick: () => (x0!.status !== s && CIERRA(s) ? c.setUi({ autoCierra: { id, st: s } }) : ponEstado(s)) })) }, ...confirmarCierre(c, id, ponEstado));
  // El dígito verificador lo revisa el servidor al guardar (y dice qué está mal); aquí solo que estén los 17.
  const miss = [!sinVin(d.body, yr || 2000) && vin.length !== 17 ? "VIN" : null, !(yr >= 1900) ? E2("año", "year") : null, !d.make.trim() ? E2("marca", "make") : null, !d.model.trim() ? E2("modelo", "model") : null,
    pideMillas(d.body) && !d.miles ? E2("millaje", "mileage") : null, !(cents >= 10000) ? E2("precio", "price") : null, d.warranty !== "como_esta" && !enteroDe(d.wMonths) ? E2("meses de garantía", "warranty months") : null,
    (esB || h.fin) && d.plan === "own" && (!d.pDown || !d.pMon || (esB ? !d.pWeek : tasaBp(d.pApr) == null)) ? E2("el plan completo", "the full plan") : null].filter(Boolean);
  if (miss.length && F.dirty) out.push({ type: "note", falta: true, tone: "warn", t: E2(`Para guardar falta: ${miss.join(" · ")}.`, `To save, add: ${miss.join(" · ")}.`) });
  return { blocks: out, ed: { F, l: isNew ? E2("Agregar", "Add") : E2("Guardar", "Save"), valid: !miss.length, always: isNew,
    toast: h.taxBp == null && (isNew || x0?.espera) ? E2("Guardado en borrador · sale solo cuando esté el impuesto de tu ciudad", "Saved as a draft · it shows by itself once your city’s tax is ready") : x0 && (x0.adm != null || !visibleCarro(x0.status)) ? E2("Guardado · no sale en tu página: no está en el lote", "Saved · not on your page: it is not on the lot") : E2("Guardado · ya se ve en tu página", "Saved · it shows on your page now"), onDone: () => c.closeDet(),
    apply: (z: FC, ok) => noSiMal([z.year, leerEntero], [z.miles, leerEntero], [z.hours, leerEntero], [z.warranty !== "como_esta" ? z.wMonths : "", leerEntero], [z.warranty !== "como_esta" ? z.wMiles : "", leerEntero], [z.price, leerDolares], [z.placas, leerDolares], ...(z.plan === "own" ? [[z.pDown, leerDolares], [h.kind === "bhph" ? z.pWeek : "", leerDolares]] as const : [])) ?? autosGuardar(c.d.id, isNew ? "new" : id, {
      vin: z.vin, year: ent(z.year), make: z.make, model: z.model, trim: z.trim, body: z.body, miles: ent(z.miles), hours: ent(z.hours),
      trans: z.trans, fuel: z.fuel, drive: z.drive, title: z.title, history: z.history, historySrc: z.historySrc, inspeccion: z.inspeccion, warranty: z.warranty,
      wMonths: ent(z.wMonths), wMiles: ent(z.wMiles), street: z.street, cdl: z.cdl, price: dol(z.price), placas: z.placas ? dol(z.placas) : null, plan: planDeF(z, h.kind === "bhph"), desc: { es: z.desc, en: z.descEn }, fotos: z.fotos,
    }, ok) } };
}

/* Vendido u oculto cancela las pruebas de manejo vivas: se confirma antes, en el mismo sitio. */
const CIERRA = (s: string) => s === "sold" || s === "hidden";
function confirmarCierre(c: Ctx, id: string, si: (st: EstadoCarro) => void): Bloque[] {
  const { E2 } = c, q = c.ui.autoCierra as { id: string; st: EstadoCarro } | null | undefined;
  if (!q || q.id !== id) return [];
  return [{ type: "note", tone: "warn", icon: "calendar", t: `${q.st === "sold" ? E2("¿Ya se vendió?", "Is it sold?") : E2("¿Lo ocultas?", "Hide it?")} ${E2("Sale de tu página, y las pruebas de manejo pedidas o confirmadas se cancelan y se le avisa a cada persona. Las pruebas no vuelven si lo publicas otra vez.", "It leaves your page, and requested or confirmed test drives are cancelled and each person is told. The test drives do not come back if you post it again.")}` },
    { type: "acts", items: [{ l: q.st === "sold" ? E2("Sí, ya se vendió", "Yes, it is sold") : E2("Sí, ocultarlo", "Yes, hide it"), onClick: () => { c.setUi({ autoCierra: null }); si(q.st); } },
      { l: E2("No, dejarlo", "No, keep it"), v: "secondary", onClick: () => c.setUi({ autoCierra: null }) }] }];
}

/* ── Tu herramienta: «Inventario del lote» (dash2-cat.js L429–443) ── */
export function herramientaAutosBloques(c: Ctx): Sec {
  const h = c.svc!.autos!, { E2, es } = c, cols2 = c.desk ? "repeat(2,minmax(0,1fr))" : undefined;
  const ok = E2("Guardado · tu página ya lo dice.", "Saved · your page says so now.");
  const save = (p: Parameters<typeof autosHerramienta>[1], m = ok) => c.run(() => autosHerramienta(c.d.id, p), m);
  const out: (Bloque | null)[] = [{ type: "head", eye: E2("LO QUE VENDES · TU HERRAMIENTA", "WHAT YOU SELL · YOUR TOOL"), onBack: () => c.go("mod"), t: tituloAutos(h, es),
    s: E2("Financiamiento, garantía, el cargo del dealer y lo que está en el lote. Cada cambio recalcula el total en la puerta de todos tus carros.", "Financing, warranty, the dealer fee and what is on the lot. Each change recalculates the out-the-door total of all your cars.") }];
  out.push({ type: "note", tone: "ink", icon: "lock", t: bi(lineaAutos(h.kind, h.pro), es) });
  if (c.d.cerradas?.includes("auto_financiamiento")) out.push({ type: "note", tone: "warn", icon: "info", t: E2(FORMA_NOTA_PANEL.auto_financiamiento.es, FORMA_NOTA_PANEL.auto_financiamiento.en) });
  const bhph = h.kind === "bhph", tax = h.taxBp ?? 0;
  if (bhph) {
    // D8 · El plan general lo escribe el dealer completo la primera vez; después se ajusta con − y +.
    const g = (c.ui.bhphG as { d?: string; w?: string; m?: number } | undefined) ?? {}, ponG = (z: typeof g) => c.setUi({ bhphG: { ...g, ...z } });
    if (h.bhphDown == null || h.bhphWeek == null || h.bhphMonths == null) out.push({ type: "note", tone: "info", icon: "dollar", t: E2("Todavía no has puesto tu plan: ningún carro enseña pagos. Escríbelo completo, o ponle el suyo a cada carro.", "You have not set your plan yet: no car shows payments. Type it in full, or give each car its own.") },
      cajaDinero(E2, { k: E2("ENGANCHE", "DOWN PAYMENT"), val: g.d ?? "", cero: true, enteros: true, onChange: (v) => ponG({ d: v }) }),
      cajaDinero(E2, { k: E2("PAGO A LA SEMANA", "WEEKLY PAYMENT"), val: g.w ?? "", cero: false, enteros: true, help: E2("Desde $25.", "From $25."), onChange: (v) => ponG({ w: v }) }),
      { type: "chips", k: E2("MESES", "MONTHS"), items: MESES_BHPH.map((n) => ({ l: String(n), v: g.m === n ? "selected" : "filter", onClick: () => ponG({ m: n }) })) },
      { type: "acts", pt: "0", items: [{ l: E2("Poner mi plan", "Set my plan"), v: "secondary", icon: "check", off: c.pending || !(dol(g.d ?? "") >= 0) || !(dol(g.w ?? "") > 0) || !g.d || !g.m, onClick: () => save({ bhphPlan: { down: dol(g.d!), week: dol(g.w!), months: g.m! } }) }] });
    else out.push(pasoSrv({ t: E2("Enganche", "Down payment"), s: E2("Lo que pagan para llevarse el carro.", "What they pay to drive off."), n: h.bhphDown!, fmt: usd, sig: (n, d) => d < 0 ? Math.max(0, n - 10000) : n + 10000, save: (n) => save({ bhphEng: n }) }),
      pasoSrv({ t: E2("Pago a la semana", "Weekly payment"), s: E2("Sale en cada carro con el total pagado y la tasa.", "Shows on each car with the total paid and the rate."), n: h.bhphWeek!, fmt: usd,
        sig: (n, d) => d < 0 ? (n - 500 < 2500 ? undefined : n - 500) : n + 500, tope: () => c.toast(E2("El pago a la semana va desde $25.", "The weekly payment starts at $25.")), save: (n) => save({ bhphSem: n }) }),
      { type: "chips", k: E2("MESES", "MONTHS"), items: MESES_BHPH.map((n) => ({ l: String(n), v: h.bhphMonths === n ? "selected" : "filter", onClick: () => save({ bhphMeses: n }) })) });
    out.push(
      { type: "rows", items: [{ icon: "check", t: E2("Reportas los pagos al crédito", "You report payments to credit"), s: h.reporta ? E2("Tu página dice que pagar a tiempo sube el puntaje.", "Your page says paying on time builds credit.") : E2("Tu página dice que no reportas.", "Your page says you do not report."), tgOn: h.reporta, onTg: () => save({ reporta: !h.reporta }) }] });
  } else {
    out.push({ type: "rows", k: E2("FINANCIAMIENTO Y GARANTÍA", "FINANCING AND WARRANTY"), cols: cols2, items: [
      { icon: "dollar", t: E2("Financias en el lote", "You finance in-house"), tgOn: h.fin, onTg: () => save({ fin: !h.fin }), compact: true },
      { icon: "card", t: E2("Financias con ITIN", "You finance with ITIN"), tgOn: h.itin, onTg: () => save({ itin: !h.itin }), compact: true },
      { icon: "check", t: E2("Financias sin historial de crédito", "You finance with no credit history"), tgOn: h.noCredit, onTg: () => save({ noCredit: !h.noCredit }), compact: true },
      { icon: "car", t: E2("Aceptas carros a cambio", "You take trade-ins"), tgOn: h.trade, onTg: () => save({ trade: !h.trade }), compact: true },
      { icon: "home", t: E2("Prueba de manejo en casa", "Test drive at home"), tgOn: h.casa, onTg: () => save({ casa: !h.casa }), compact: true }] });
    if (h.fin) {
      if (h.itinDown != null) out.push(pasoSrv({ t: h.itin ? E2("Enganche con ITIN desde", "ITIN down payment from") : E2("Enganche desde", "Down payment from"), s: E2("Sale en cada carro con la tasa y los meses.", "Shows on each car with the rate and term."), n: h.itinDown!, fmt: usd,
        sig: (n, d) => d < 0 ? (n - 10000 < 50000 ? undefined : n - 10000) : n + 10000, tope: () => c.toast(E2("El enganche va desde $500.", "The down payment starts at $500.")), save: (n) => save({ enganche: n }) }));
      out.push({ type: "chips", k: E2("PAGO DE EJEMPLO · MESES", "EXAMPLE PAYMENT · TERM"), help: E2("con tasa, meses y enganche juntos", "rate, term and down payment together"),
        items: [{ l: E2("Sin ejemplo", "No example"), v: h.termM == null && !c.ui.pagoM ? "selected" : "filter", onClick: () => { c.setUi({ pagoM: undefined, pagoT: undefined }); if (h.termM != null) save({ pago: null }); } },
          ...MESES_PAGO.filter((n) => n >= 24).map((n) => ({ l: `${n}`, v: (h.termM ?? c.ui.pagoM) === n ? "selected" : "filter", onClick: () => (h.aprBp != null && h.itinDown != null ? save({ pago: { aprBp: h.aprBp, meses: n } }) : c.setUi({ pagoM: n })) }))] });
      // D6 · La tasa la escribe el dealer: la app no pone ninguna. Sin ella no hay ejemplo.
      const pagoM = c.ui.pagoM as number | undefined, tasa = (c.ui.pagoT as string | undefined) ?? "", engT = (c.ui.pagoE as string | undefined) ?? "", bp = h.aprBp ?? tasaBp(tasa), eng = h.itinDown ?? (engT ? dol(engT) : null);
      if (h.itinDown == null && pagoM) out.push(cajaDinero(E2, { k: E2("TU ENGANCHE", "YOUR DOWN PAYMENT"), val: engT, cero: false, enteros: true, help: E2("Desde $500.", "From $500."), onChange: (v) => c.setUi({ pagoE: v }) }));
      if (h.aprBp == null && pagoM) out.push(cajaCantidad(E2, { k: E2("TU TASA (APR)", "YOUR RATE (APR)"), val: tasa, decimales: 1, max: 30, suf: "%", ph: "0", help: E2("La que das por escrito a la mayoría. Sin tu tasa no sale ningún pago.", "The one you put in writing for most buyers. Without your rate, no payment shows."), onChange: (v) => c.setUi({ pagoT: v }) }));
      if ((h.aprBp == null || h.itinDown == null) && pagoM) out.push({ type: "acts", pt: "0", items: [{ l: E2("Poner el ejemplo", "Add the example"), v: "secondary", icon: "check", off: c.pending || bp == null || bp > 3000 || eng == null || !(eng >= 50000), onClick: () => { c.setUi({ pagoM: undefined, pagoT: undefined, pagoE: undefined }); save({ pago: { aprBp: bp!, meses: pagoM, enganche: eng! } }); } }] });
      if (h.aprBp != null && h.termM != null) out.push(pasoSrv({ t: E2("Tasa (APR) del ejemplo", "Example rate (APR)"), s: E2("La que das por escrito a la mayoría.", "The one you put in writing for most buyers."), n: h.aprBp, fmt: pctBp,
        sig: (n, d) => d < 0 ? Math.max(0, n - 50) : n + 50 > 3000 ? undefined : n + 50, tope: () => c.toast(E2("La tasa va hasta 30 %.", "The rate goes up to 30%.")), save: (n) => save({ pago: { aprBp: n, meses: h.termM! } }) }));
      out.push({ type: "note", tone: "info", icon: "info", t: `${bi(NO_OBLIGATORIA, es)} ${bi(SIN_GARANTIA, es)}` });
    }
    out.push({ type: "chips", k: E2("GARANTÍA CON LA QUE EMPIEZA CADA CARRO NUEVO", "WARRANTY EACH NEW CAR STARTS WITH"), help: E2("no cambia los que ya están: esa se cambia en cada carro", "does not change the ones already there: change it on each car"), items: ([[0, E2("Se vende como está", "Sold as is")], [3, E2("3 meses", "3 months")], [6, E2("6 meses", "6 months")]] as [number, string][]).map(([n, l]) => ({ l, v: h.garantia === n ? "selected" : "filter", onClick: () => save({ garantia: n }) })) });
    out.push({ type: "note", tone: "ink", icon: "law", t: bi(BUYERS_GUIDE, es) });
  }
  out.push(pasoSrv({ t: E2("Cargo del dealer", "Dealer fee"), s: h.topeRegla ? E2(`Se suma al total en la puerta de cada carro. Tope: ${usd(h.tope)}.`, `Added to each car’s out-the-door total. Cap: ${usd(h.tope)}.`) : E2("To’Latino está revisando el tope de tu estado: por ahora solo lo puedes bajar.", "To’Latino is checking your state’s cap: for now you can only lower it."), n: h.fee, fmt: usd,
    sig: (n, d) => d < 0 ? Math.max(0, n - 5000) : n + 5000 > h.tope ? undefined : n + 5000, tope: () => c.toast(E2(`El cargo del dealer no puede pasar del tope del estado (${usd(h.tope)}).`, `The dealer fee cannot exceed the state cap (${usd(h.tope)}).`)), save: (n) => save({ cargo: n }) }));
  if (h.topeRegla && h.topeRegla.mode === "cap" && h.topeRegla.num !== h.topeRegla.alt) out.push({ type: "rows", items: [{ icon: "globe", t: E2("Mando las placas y el título por vía electrónica", "I file tags and title electronically"), s: E2(`Tu estado permite hasta ${usd(h.topeRegla.alt ?? 0)} así y ${usd(h.topeRegla.num ?? 0)} si los haces en papel.`, `Your state allows up to ${usd(h.topeRegla.alt ?? 0)} this way and ${usd(h.topeRegla.num ?? 0)} on paper.`), tgOn: h.elec === true, onTg: () => save({ elec: h.elec !== true }), compact: true }] });
  // D1 · Placas y título: el general de los que van por la calle. La app no pone ninguno.
  const plc = (c.ui.placasG as string | undefined) ?? (h.tags != null ? String(h.tags / 100) : ""), plcC = plc ? dol(plc) : null;
  out.push(cajaDinero(E2, { k: E2("PLACAS Y TÍTULO · LOS QUE VAN POR LA CALLE", "TAGS AND TITLE · STREET-LEGAL ONES"), val: plc, cero: true, enteros: true, max: 1000, ph: "",
    help: h.tags == null ? E2("Hoy tu página dice que se cotizan aparte. Pon lo que cobras y entra en el total de cada carro. Botes y remolques llevan el suyo.", "Today your page says they are quoted separately. Enter what you charge and it goes into each car’s total. Boats and trailers carry their own.")
      : E2("Entra en el total de cada carro sin el suyo. Déjalo vacío si se cotizan aparte.", "It goes into the total of each car without its own. Leave it blank if quoted separately."), onChange: (v) => c.setUi({ placasG: v }) }));
  if (plcC !== h.tags) out.push({ type: "acts", pt: "0", items: [{ l: E2("Guardar placas y título", "Save tags and title"), v: "secondary", icon: "check", off: c.pending || (plcC != null && !(plcC <= 100000)), onClick: () => { c.setUi({ placasG: undefined }); save({ placas: plcC }); } }] });
  const V = h.carros.filter((x) => x.adm == null && x.status !== "hidden"), enApp = V.filter((x) => visibleCarro(x.status)).length;
  // 4ie · Horas de prueba de manejo «cualquier carro»: patrón semanal → 14 días adelante; toca para prender o apagar. La prueba es gratis.
  const P0 = h.prueba.pattern, pDow = (c.ui.pDow as number | undefined) ?? 6, pMin = (c.ui.pMin as number | undefined) ?? 600;
  const savePrueba = (pattern: typeof P0, cupo = h.prueba.cupo) => save({ prueba: { pattern, cupo } }, E2("Guardado: las horas ya salen en tu página.", "Saved: the times show on your page now."));
  out.push({ type: "group", k: E2("HORAS DE PRUEBA DE MANEJO · CUALQUIER CARRO", "TEST DRIVE TIMES · ANY CAR") });
  if (P0.length) out.push({ type: "chips", k: E2(`${h.prueba.horas} ABIERTAS EN 14 DÍAS`, `${h.prueba.horas} OPEN IN 14 DAYS`), help: E2("toca para prender o apagar", "tap to turn on or off"),
    items: P0.map((v, i) => ({ l: cortoVis(v.dow, v.min, es), v: v.on ? "selected" : "filter", onClick: () => savePrueba(P0.map((x, j) => (j === i ? { ...x, on: !x.on } : x))) })) });
  else out.push({ type: "note", tone: "info", icon: "calendar", t: E2("Sin horas de prueba: la gente te llama para pedirla. Agrega una y la piden en la app.", "No test drive times: people call to ask. Add one and they request it in the app.") });
  out.push({ type: "chips", k: E2("DÍA", "DAY"), items: DIA_FE(es).map((d, i) => ({ l: d[0], v: pDow === i ? "selected" : "filter", onClick: () => c.setUi({ pDow: i }) })) },
    { type: "step", t: E2("Hora de prueba", "Test drive time"), v: horaFe(pMin), onM: () => c.setUi({ pMin: Math.max(360, pMin - 30) }), onP: () => c.setUi({ pMin: Math.min(1320, pMin + 30) }) },
    { type: "acts", pt: "0", items: [{ l: E2("Agregar hora", "Add time"), v: "secondary", icon: "plus", off: c.pending || P0.some((x) => x.dow === pDow && x.min === pMin) || P0.length >= 21, onClick: () => savePrueba([...P0, { dow: pDow, min: pMin, on: true }]) },
      ...(P0.length ? [{ l: E2("Quitar las apagadas", "Remove the off ones"), v: "ghost", off: c.pending || !P0.some((x) => !x.on), onClick: () => savePrueba(P0.filter((x) => x.on)) }] : [])] },
    pasoSrv({ t: E2("Personas por hora", "People per time"), s: E2("Cuántas pruebas caben a la misma hora.", "How many test drives fit at the same time."), n: h.prueba.cupo, fmt: String, sig: (n, d) => d < 0 ? Math.max(1, n - 1) : Math.min(5, n + 1), save: (n) => savePrueba(P0, n) }));
  out.push({ type: "kpis", cols: "repeat(2,minmax(0,1fr))", items: [{ k: E2("VENDIDOS", "SOLD"), v: String(h.vendidos30), s: E2("30 días", "30 days") }, { k: E2("EN LA APP", "IN THE APP"), v: String(enApp) }] });
  if (!V.length) out.push({ type: "note", tone: "info", icon: "car", t: E2("Agrega tus carros en Inventario: VIN, millaje, precio y fotos.", "Add your cars in Inventory: VIN, mileage, price and photos."), cta: E2("Inventario", "Inventory"), onCta: () => c.go("mod", "inventario") });
  for (const x of V) {
    const vend = x.status === "sold";
    out.push({ type: "group", k: bi(x.name, es).toUpperCase(), link: E2("Editar", "Edit"), onLink: () => c.det(`auto:${x.id}`) });
    out.push({ type: "rows", items: [{ icon: "car", t: vend ? E2("Vendido", "Sold") : E2("En el lote", "On the lot"), s: vend ? E2("Ya no sale en la app.", "No longer in the app.") : puertaTexto(x.puerta, es),
      tag: vend ? E2("VENDIDO", "SOLD") : x.status === "pending" ? E2("APARTADO", "ON HOLD") : null, tone: "neutral", compact: true,
      tgOn: !vend, onTg: () => (vend ? save({ estado: { item: x.id, status: "lot" } }) : c.setUi({ autoCierra: { id: x.id, st: "sold" } })) }] }, ...confirmarCierre(c, x.id, (st) => save({ estado: { item: x.id, status: st } })));
    if (vend) continue;
    out.push(pasoSrv({ t: E2("Precio", "Price"), s: E2("Antes de impuesto, placas y cargos.", "Before tax, plates and fees."), n: x.puerta.price, fmt: usd,
      sig: (n, d) => d < 0 ? Math.max(10000, n - 10000) : n + 10000, save: (n) => save({ precio: { item: x.id, cents: n } }) }));
    const L = [x.est ? pagoTexto(x.est, es) : "", x.bhph ? bhphTexto(x.bhph, es) : "", ...notasCarro(x, es).filter((t) => t === bi(SALVAGE, es))].filter(Boolean);
    for (const t of L) out.push({ type: "note", tone: t === bi(SALVAGE, es) ? "danger" : "info", icon: t === bi(SALVAGE, es) ? "ban" : "dollar", t });
  }
  out.push({ type: "rows", k: E2("REGLAS · NO SE APAGAN", "RULES · ALWAYS ON"), cols: cols2, items: reglasAutos(h.kind, tax).map(([t, s]) => lock(bi(t, es), bi(s, es))) });
  if (!h.pro) out.push({ type: "note", tone: "warn", t: E2(`Con Free se ven ${TOPE_CARROS_FREE} vehículos en tu página.`, `On Free, ${TOPE_CARROS_FREE} vehicles show on your page.`), ...ctaPro(c, "Pro") });
  return { blocks: out, ed: null };
}

export { garantiaTexto };
export type { HerrAutos };
