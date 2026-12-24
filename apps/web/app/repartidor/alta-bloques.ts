import { createElement } from "react";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { Saldo } from "@/lib/repartidor-dinero";
import type { InvitacionVista } from "@/lib/repartidor-ganancias";
import type { MisPapeles } from "@/lib/repartidor-papeles";

/* 9w-p1 · El ALTA del independiente en la app del Repartidor (plan repartidor-envios-mandao.md §6.1 último párrafo y §6.4: sin diseño entregado), COMPUESTA con los
   bloques del sistema (PanelBloques) para que el fundador la apruebe con capturas. Funciones puras, como cuenta-bloques.ts: lo que el servidor da
   (lib/repartidor-papeles.ts · misPapeles, avisoAntecedentes, consentirAntecedentes, pedirAntecedentes; lib/repartidor-dinero.ts · miSaldo, abrirCuentaRepartidor)
   y los toques de la persona. Ninguna decisión vive aquí: qué falta, si vence o si puede recibir lo dice la base (driver_papeles_falta, driver_indep_al_dia).
   TODAVÍA NO ESTÁ CONECTADA: la ven solo /diseno-9w/* (sandbox) con datos de ejemplo. Al conectarla, Repartidor.tsx llama a estas funciones con lo del servidor
   (docs/REVISION.md y LAUNCH, línea 9w-p1). Una pieza que el sistema no tiene no se inventa: se anota como pregunta en el informe del encargo. */
type Tr = (a: string, b: string) => string;
type Fn = () => void;
const noop: Fn = () => undefined;
const fechaDia = (dia: string, es: boolean) => new Date(`${dia}T12:00:00Z`).toLocaleDateString(es ? "es-US" : "en-US", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export const TIPOS_DOC = ["license", "insurance", "registration"] as const;
export type TipoDocA = (typeof TIPOS_DOC)[number];
const NOMBRE = (E2: Tr): Record<TipoDocA, string> => ({ license: E2("Licencia de conducir", "Driver's license"), insurance: E2("Seguro del vehículo", "Vehicle insurance"), registration: E2("Registro del vehículo", "Vehicle registration") });
const AYUDA = (E2: Tr): Record<TipoDocA, string> => ({
  license: E2("La licencia vigente a tu nombre: las dos caras.", "The current license in your name: both sides."),
  insurance: E2("La tarjeta o la póliza vigente del vehículo con el que repartes.", "The current card or policy for the vehicle you deliver with."),
  registration: E2("El registro vigente del vehículo con el que repartes.", "The current registration for the vehicle you deliver with."),
});
const ICONO: Record<TipoDocA, string> = { license: "key", insurance: "insurance", registration: "car" };
/* Los estados de un documento (los mismos de cuenta-bloques.ts › ESTADO_DOC) y de la verificación (ESTADO_BGC). */
const ESTADO_DOC = (E2: Tr): Record<string, [string, string]> => ({ pending: [E2("EN REVISIÓN", "IN REVIEW"), "neutral"], approved: [E2("APROBADO", "APPROVED"), "signal"], rejected: [E2("RECHAZADO", "REJECTED"), "danger"], expired: [E2("VENCIDO", "EXPIRED"), "danger"] });
const ESTADO_BGC = (E2: Tr): Record<string, [string, string]> => ({ invited: [E2("POR AUTORIZAR", "TO AUTHORIZE"), "action"], pending: [E2("EN REVISIÓN", "IN REVIEW"), "neutral"], consider: [E2("EN REVISIÓN", "IN REVIEW"), "neutral"],
  adverse_pending: [E2("EN REVISIÓN", "IN REVIEW"), "neutral"], adverse_final: [E2("EN REVISIÓN", "IN REVIEW"), "neutral"], clear: [E2("AL DÍA", "UP TO DATE"), "signal"], expired: [E2("VENCIDA", "EXPIRED"), "danger"], cancelled: [E2("CANCELADA", "CANCELED"), "danger"] });
type Doc = MisPapeles["documentos"][number];
const docDe = (p: MisPapeles | null, k: TipoDocA): Doc | undefined => p?.documentos.find((d) => d.tipo === k);
const venceTxt = (E2: Tr, es: boolean, d: Doc) => d.dias < 0 ? E2(`Venció el ${fechaDia(d.vence, es)}`, `Expired on ${fechaDia(d.vence, es)}`)
  : E2(`Vence el ${fechaDia(d.vence, es)}${d.dias <= 30 ? ` · en ${d.dias} ${d.dias === 1 ? "día" : "días"}` : ""}`, `Expires ${fechaDia(d.vence, es)}${d.dias <= 30 ? ` · in ${d.dias} ${d.dias === 1 ? "day" : "days"}` : ""}`);
/* La etiqueta de un documento tal como la dice la pantalla (por vencer = aprobado a 30 días o menos). */
function etiquetaDoc(E2: Tr, d: Doc | undefined): [string, string] {
  if (!d) return [E2("FALTA", "MISSING"), "action"];
  if (d.estado === "approved" && d.dias >= 0 && d.dias <= 30) return [E2("POR VENCER", "EXPIRING"), "action"];
  // QA5 · Aprobado pero con la fecha ya pasada (el barrido tarda en marcarlo «vencido»): la base ya no lo deja repartir, la pantalla no puede decir «APROBADO».
  if (d.estado === "approved" && d.dias < 0) return ESTADO_DOC(E2).expired ?? [E2("VENCIDO", "EXPIRED"), "danger"];
  return ESTADO_DOC(E2)[d.estado] ?? [d.estado.toUpperCase(), "neutral"];
}

/* ════════ 1 · El alta: lo que falta, en orden (cinco pasos, los que exige driver_papeles_falta) ════════
   `estado` es driver_profiles.indep_status; `falta` la primera cosa que falta (papeles:<tipo> · antecedentes · pagos) con su texto del servidor. */
export type AltaDatos = { estado: "none" | "applying" | "review" | "active" | "paused" | "suspended"; papeles: MisPapeles | null; pagos: Saldo | null };
export function bloquesAlta(a: { E2: Tr; es: boolean; d: AltaDatos; ir: (paso: string) => void; volver?: Fn }): Bloque[] {
  const { E2, es, d } = a, p = d.papeles, B: Bloque[] = [];
  const bgc = p?.antecedentes ?? null, banco = d.pagos?.cuenta?.estado === "enabled" && d.pagos.cuenta.pagos;
  const filaDoc = (k: TipoDocA, n: number): Fila => { const x = docDe(p, k), [tag, tone] = etiquetaDoc(E2, x);
    return { key: k, icon: ICONO[k], t: `${n}. ${NOMBRE(E2)[k]}`, s: x ? (x.estado === "rejected" && x.rechazo ? E2(x.rechazo.es, x.rechazo.en) : venceTxt(E2, es, x)) : AYUDA(E2)[k], tag, tone, chev: true, onClick: () => a.ir(x ? `doc:${k}` : `subir:${k}`) }; };
  // La base pide los tres papeles aprobados y vigentes y la cuenta de pagos lista ANTES de pedir la verificación (driver_background_checks): mientras no, el paso 4 no se abre (la base lo vuelve a exigir).
  const listoParaAntecedentes = TIPOS_DOC.every((k) => { const x = docDe(p, k); return x?.estado === "approved" && x.dias >= 0; }) && !!banco;
  const [tBgc, nBgc] = bgc ? ESTADO_BGC(E2)[bgc.estado] ?? ["", "neutral"] : [E2("FALTA", "MISSING"), "action"];
  const pasos: Fila[] = [filaDoc("license", 1), filaDoc("insurance", 2), filaDoc("registration", 3),
    { key: "antecedentes", icon: "shield", t: E2("4. Verificación de antecedentes", "4. Background check"), s: !bgc && !listoParaAntecedentes ? E2("Antes necesitamos tus tres documentos aprobados y tu cuenta de pagos lista.", "First we need your three documents approved and your payout account ready.") : bgc ? (bgc.estado === "clear" ? E2("Al día. Solo vemos su estado.", "Up to date. We only see its status.") : bgc.estado === "invited" ? E2("Lee el aviso y da tu autorización para empezar.", "Read the notice and give your authorization to begin.") : E2("Está en curso con el servicio de verificación.", "It is in progress with the verification service.")) : E2("Un servicio especializado la hace; tú escribes tus datos en su página.", "A specialized service runs it; you enter your details on its page."),
      tag: tBgc, tone: nBgc, chev: !!bgc || listoParaAntecedentes, ...(!bgc && !listoParaAntecedentes ? {} : { onClick: () => a.ir(bgc ? "antecedentes" : "aviso") }) },
    { key: "pagos", icon: "wallet", t: E2("5. Cuenta de pagos", "5. Payout account"), s: banco ? E2(`Conectada${d.pagos?.cuenta?.banco ? ` · banco ${d.pagos.cuenta.banco}` : ""}`, `Connected${d.pagos?.cuenta?.banco ? ` · bank ${d.pagos.cuenta.banco}` : ""}`) : E2("Con Stripe: tus datos y tu banco. Ahí te mandamos lo que ganas.", "With Stripe: your details and your bank. That is where we send what you earn."),
      tag: banco ? E2("LISTA", "READY") : d.pagos?.cuenta ? E2("FALTA INFORMACIÓN", "INFORMATION NEEDED") : E2("FALTA", "MISSING"), tone: banco ? "signal" : "action", chev: true, onClick: () => a.ir("banco") }];
  const hechos = [docDe(p, "license"), docDe(p, "insurance"), docDe(p, "registration")].filter((x) => x && (x.estado === "approved" || x.estado === "pending")).length + (bgc && bgc.estado !== "invited" ? 1 : 0) + (banco ? 1 : 0);
  const rechazado = p?.documentos.find((x) => x.estado === "rejected"), vencido = p?.documentos.find((x) => x.estado === "expired" || (x.estado === "approved" && x.dias < 0));
  if (d.estado === "active") {
    B.push({ type: "head", eye: "TO'LATINO REPARTIDOR", t: E2("Estás activo", "You are active"), s: E2("Ya puedes recibir pedidos de To'Latino. Elige de dónde en Inicio.", "You can now receive To'Latino orders. Choose where from in Home."), onBack: a.volver });
    B.push({ type: "note", tone: "ok", icon: "check", t: E2("Tus papeles están al día. Te avisamos 30, 7 y 1 día antes de que venza alguno.", "Your papers are up to date. We warn you 30, 7 and 1 day before one expires.") });
  } else if (d.estado === "paused") {
    B.push({ type: "head", eye: "TO'LATINO REPARTIDOR", t: E2("Tu cuenta está en pausa", "Your account is paused"), s: E2("Mientras falte algo no recibes pedidos de To'Latino. Los de tu negocio siguen igual.", "While something is missing you do not receive To'Latino orders. Your business orders continue as usual."), onBack: a.volver });
    if (p?.falta) B.push({ type: "note", tone: "danger", icon: "warning", t: E2(p.falta.es, p.falta.en) });
  } else if (d.estado === "review") {
    // QA5 · «review» dura hasta que los antecedentes salen limpios: con los papeles ya aprobados y la verificación o la cuenta de pagos por hacer, decir «no hace falta que
    // hagas nada» dejaba a la persona esperando algo que solo ella podía mover.
    const porHacer = !banco || !bgc || bgc.estado === "invited", enRevision = [docDe(p, "license"), docDe(p, "insurance"), docDe(p, "registration")].some((x) => x?.estado === "pending");
    if (porHacer && !enRevision) {
      B.push({ type: "head", eye: "TO'LATINO REPARTIDOR", t: E2("Te faltan pasos de tu parte", "You still have steps to do"), s: E2("Tus papeles ya están aprobados. Termina los pasos que faltan, abajo.", "Your papers are approved. Finish the steps still missing, below."), onBack: a.volver });
      B.push({ type: "note", tone: "warn", icon: "clock", t: !banco ? E2("Falta conectar tu cuenta de pagos.", "Your payout account still needs to be connected.") : E2("Falta tu verificación de antecedentes.", "Your background check is still missing.") });
    } else {
      B.push({ type: "head", eye: "TO'LATINO REPARTIDOR", t: E2("Estamos revisando tus papeles", "We are reviewing your papers"), s: E2("Una persona del equipo de To'Latino los revisa. Te avisamos cuando haya respuesta.", "A person on the To'Latino team reviews them. We will let you know when there is an answer."), onBack: a.volver });
      B.push({ type: "note", tone: "info", icon: "clock", t: porHacer ? E2("Mientras revisamos, puedes avanzar con los pasos que faltan, abajo.", "While we review, you can move ahead with the steps still missing, below.") : E2("Mientras tanto no hace falta que hagas nada. Si algo no se lee o no coincide, te decimos qué subir otra vez.", "In the meantime you do not need to do anything. If something is unreadable or does not match, we tell you what to upload again.") });
    }
  } else {
    B.push({ type: "head", eye: "TO'LATINO REPARTIDOR", t: d.estado === "none" ? E2("Reparte como independiente", "Deliver as an independent") : E2("Tu alta", "Your application"), onBack: a.volver,
      s: d.estado === "none" ? E2("Tú decides cuándo conectarte y de dónde recibir pedidos. Lo que ganas va a tu saldo y se paga a tu banco. La propina es 100 % tuya.", "You decide when to go online and where to receive orders from. What you earn goes to your balance and is paid to your bank. The tip is 100% yours.")
        : E2(`Llevas ${hechos} de 5 pasos.`, `You have done ${hechos} of 5 steps.`) });
    if (rechazado) B.push({ type: "note", tone: "danger", icon: "warning", t: E2(`${NOMBRE(E2)[rechazado.tipo]}: ${rechazado.rechazo?.es ?? "no se pudo aprobar."} Súbelo otra vez.`, `${NOMBRE(E2)[rechazado.tipo]}: ${rechazado.rechazo?.en ?? "it could not be approved."} Upload it again.`) });
    else if (vencido) B.push({ type: "note", tone: "danger", icon: "warning", t: E2(`${NOMBRE(E2)[vencido.tipo]}: venció. Sube el vigente.`, `${NOMBRE(E2)[vencido.tipo]}: it expired. Upload the current one.`) });
  }
  if (d.estado === "none") B.push({ type: "kv", items: [
    { k: E2("LO QUE GANAS", "WHAT YOU EARN"), v: E2("Por entrega y por milla", "Per delivery and per mile") }, { k: E2("PAGO", "PAYOUT"), v: E2("Cada lunes, sin costo", "Every Monday, free") },
    { k: E2("PROPINA", "TIP"), v: E2("100 % tuya", "100% yours") }, { k: E2("COBRAR AHORA", "CASH OUT NOW"), v: E2("Si tu ciudad lo tiene", "If your city has it") }] });
  if (d.estado !== "active") B.push({ type: "rows", k: d.estado === "none" ? E2("LO QUE PEDIMOS · 5 PASOS", "WHAT WE ASK FOR · 5 STEPS") : E2("TUS PASOS", "YOUR STEPS"), items: pasos });
  else B.push({ type: "rows", k: E2("TUS PAPELES", "YOUR PAPERS"), items: pasos });
  if (d.estado === "none") B.push({ type: "acts", items: [{ l: E2("Empezar", "Start"), v: "primary", icon: "check", onClick: () => a.ir("vehiculo") }, { l: E2("Ahora no", "Not now"), v: "secondary", onClick: a.volver ?? noop }] });
  else if (d.estado === "applying") { const sig = TIPOS_DOC.find((k) => !docDe(p, k) || docDe(p, k)?.estado === "rejected" || docDe(p, k)?.estado === "expired");
    if (sig) B.push({ type: "acts", items: [{ l: E2(`Subir: ${NOMBRE(E2)[sig].toLowerCase()}`, `Upload: ${NOMBRE(E2)[sig].toLowerCase()}`), v: "primary", icon: "image", onClick: () => a.ir(`subir:${sig}`) }] }); }
  else if (d.estado === "paused") { const x = vencido ?? rechazado ?? null; if (x) B.push({ type: "acts", items: [{ l: E2("Subir el documento vigente", "Upload the current document"), v: "primary", icon: "image", onClick: () => a.ir(`subir:${x.tipo}`) }] }); }
  else if (d.estado === "active") B.push({ type: "acts", items: [{ l: E2("Ir a Inicio", "Go to Home"), v: "primary", icon: "home", onClick: () => a.ir("inicio") }] });
  B.push({ type: "note", tone: "ink", icon: "shield", t: E2("Tus papeles son privados: solo los ve la persona del equipo que los revisa, con un enlace que dura 5 minutos. Del documento guardamos la fecha de vencimiento y nada más: ni el número de tu licencia ni el de tu póliza.", "Your papers are private: only the team member who reviews them sees them, through a link that lasts 5 minutes. From each document we keep the expiration date and nothing else: not your license number nor your policy number.") });
  return B;
}

/* ════════ 2 · Tu vehículo (driver_profiles: tipo, marca, modelo, año, color, placa, bolsa térmica; los mismos límites de la base) ════════ */
export type VehiculoForm = { tipo: string; marca: string; modelo: string; anio: string; color: string; placa: string; bolsa: boolean; nombre: string };
export function bloquesVehiculo(a: { E2: Tr; v: VehiculoForm; set?: (p: Partial<VehiculoForm>) => void; volver?: Fn; seguir?: Fn }): Bloque[] {
  const { E2, v } = a, set = a.set ?? noop;
  const tipos: [string, string][] = [["pie", E2("A pie", "On foot")], ["bici", E2("Bici", "Bike")], ["moto", E2("Moto", "Motorbike")], ["auto", E2("Auto", "Car")], ["camioneta", E2("Camioneta", "Van")]];
  const motor = v.tipo === "moto" || v.tipo === "auto" || v.tipo === "camioneta";
  const B: Bloque[] = [{ type: "head", eye: E2("TU ALTA · EMPEZAR", "YOUR APPLICATION · START"), t: E2("Cómo repartes", "How you deliver"), s: E2("Esto lo ve quien recibe: tu nombre corto y tu vehículo, solo mientras llevas su pedido.", "The person receiving sees this: your short name and your vehicle, only while you carry their order."), onBack: a.volver },
    { type: "field", k: E2("TU NOMBRE EN LA APP · 2 A 40 LETRAS", "YOUR NAME IN THE APP · 2 TO 40 CHARACTERS"), val: v.nombre, max: 40, onChange: (x: string) => set({ nombre: x }), help: E2("Quien recibe ve tu nombre y la inicial del apellido.", "The person receiving sees your first name and last initial.") },
    { type: "chips", k: E2("¿CÓMO REPARTES?", "HOW DO YOU DELIVER?"), items: tipos.map(([k, l]) => ({ l, v: v.tipo === k ? "selected" : "filter", onClick: () => set({ tipo: k }) })) }];
  if (motor) B.push(
    { type: "field", k: E2("MARCA", "MAKE"), val: v.marca, max: 30, onChange: (x: string) => set({ marca: x }), ph: E2("Ej. Honda", "e.g. Honda") },
    { type: "field", k: E2("MODELO", "MODEL"), val: v.modelo, max: 30, onChange: (x: string) => set({ modelo: x }), ph: E2("Ej. Civic", "e.g. Civic") },
    { type: "field", k: E2("AÑO · 1980 EN ADELANTE", "YEAR · 1980 ONWARD"), val: v.anio, max: 4, im: "numeric", onChange: (x: string) => set({ anio: x.replace(/\D/g, "").slice(0, 4) }) },
    { type: "field", k: E2("COLOR", "COLOR"), val: v.color, max: 20, onChange: (x: string) => set({ color: x }), ph: E2("Ej. Gris", "e.g. Gray"), help: E2("Quien recibe ve el color, la marca y el modelo para reconocerte.", "The person receiving sees the color, make and model to recognize you.") },
    { type: "field", k: E2("PLACA", "PLATE"), val: v.placa, max: 12, onChange: (x: string) => set({ placa: x.toUpperCase() }), help: E2("La placa no se muestra a quien recibe; la ve el equipo si hay un reclamo.", "The plate is not shown to the person receiving; the team sees it if there is a claim.") });
  B.push({ type: "chips", k: E2("¿LLEVAS BOLSA TÉRMICA?", "DO YOU CARRY A THERMAL BAG?"), items: [{ l: E2("Sí", "Yes"), v: v.bolsa ? "selected" : "filter", onClick: () => set({ bolsa: true }) }, { l: E2("No", "No"), v: !v.bolsa ? "selected" : "filter", onClick: () => set({ bolsa: false }) }] });
  /* La ayuda va en texto normal debajo (como la de los campos), no como una segunda etiqueta en otra columna (decisión del orquestador, 9 dic). */
  B.push({ type: "pieza", el: createElement("span", { style: { font: "500 12px/1.4 Manrope,sans-serif", color: "rgba(11,14,18,.6)", marginTop: -6 } }, E2("Para los pedidos de comida caliente.", "For hot-food orders.")) });
  B.push({ type: "acts", items: [{ l: E2("Guardar y seguir", "Save and continue"), v: "primary", icon: "check", off: v.nombre.trim().length < 2 || !v.tipo, onClick: a.seguir ?? noop }, { l: E2("Volver", "Back"), v: "secondary", onClick: a.volver ?? noop }] });
  return B;
}

/* ════════ 3 · Subir un documento (POST /api/repartidor/documento: tipo, fecha de vencimiento y el archivo) ════════
   Lo que el servidor acepta: foto JPG, PNG o WebP, o un PDF sin contenido activo; hasta 10 MB; 12 subidas por hora; el vencimiento en el futuro.
   `error` es uno de los textos de guardarDocumento (en palabras, nunca el error crudo). */
export type SubirForm = { tipo: TipoDocA; archivo: string | null; vence: string };
export function bloquesSubir(a: { E2: Tr; f: SubirForm; error?: { es: string; en: string } | null; subiendo?: boolean; hecho?: boolean; set?: (p: Partial<SubirForm>) => void; volver?: Fn; elegir?: Fn; subir?: Fn; siguiente?: Fn }): Bloque[] {
  const { E2, f } = a, set = a.set ?? noop, N = NOMBRE(E2)[f.tipo];
  const B: Bloque[] = [{ type: "head", eye: E2("TU ALTA · PAPELES", "YOUR APPLICATION · PAPERS"), t: E2(`Sube tu ${N.toLowerCase()}`, `Upload your ${N.toLowerCase()}`), s: AYUDA(E2)[f.tipo], onBack: a.volver }];
  if (a.hecho) {
    B.push({ type: "note", tone: "ok", icon: "check", t: E2(`Listo: tu ${N.toLowerCase()} quedó en revisión. Una persona del equipo la revisa y te avisamos.`, `Done: your ${N.toLowerCase()} is in review. A team member reviews it and we will let you know.`) });
    B.push({ type: "acts", items: [{ l: E2("Seguir con mi alta", "Continue my application"), v: "primary", icon: "check", onClick: a.siguiente ?? noop }] });
    return B;
  }
  B.push({ type: "rows", k: E2("1 · EL ARCHIVO", "1 · THE FILE"), items: [{ key: "archivo", icon: "image", t: f.archivo ? f.archivo : E2("Tomar una foto o elegir un archivo", "Take a photo or choose a file"), tag: f.archivo ? E2("LISTO", "READY") : undefined, tone: "signal",
    s: f.archivo ? E2("Puedes cambiarlo antes de subir.", "You can change it before uploading.") : E2("Foto en JPG, PNG o WebP, o un PDF. Hasta 10 MB.", "A JPG, PNG or WebP photo, or a PDF. Up to 10 MB."), chev: false, compact: true,
    acts: [{ l: f.archivo ? E2("Cambiar", "Change") : E2("Tomar foto", "Take photo"), v: f.archivo ? "secondary" : "primary", icon: "image", onClick: a.elegir ?? noop }, ...(f.archivo ? [] : [{ l: E2("Elegir archivo", "Choose file"), v: "secondary", onClick: a.elegir ?? noop }])] }] });
  B.push({ type: "note", tone: "ink", icon: "info", t: E2("Con buena luz, sin reflejos y que se lean todas las letras. Si es una licencia, las dos caras; si es un PDF, todas las páginas.", "In good light, without glare and with every letter readable. For a license, both sides; for a PDF, every page.") });
  B.push({ type: "field", k: E2("2 · FECHA DE VENCIMIENTO · AAAA-MM-DD", "2 · EXPIRATION DATE · YYYY-MM-DD"), val: f.vence, max: 10, im: "numeric", ph: "2027-08-31", onChange: (x: string) => set({ vence: x.replace(/[^0-9-]/g, "").slice(0, 10) }),
    help: E2("La que dice el documento. Tiene que ser una fecha que todavía no pasó.", "The one printed on the document. It has to be a date that has not passed yet.") });
  if (a.error) B.push({ type: "note", tone: "danger", icon: "warning", t: E2(a.error.es, a.error.en) });
  B.push({ type: "acts", items: [{ l: a.subiendo ? E2("Subiendo…", "Uploading…") : E2("Subir documento", "Upload document"), v: "primary", icon: "check", off: !!a.subiendo || !f.archivo || !/^\d{4}-\d{2}-\d{2}$/.test(f.vence), onClick: a.subir ?? noop }, { l: E2("Volver", "Back"), v: "secondary", onClick: a.volver ?? noop }] });
  B.push({ type: "note", tone: "ink", icon: "shield", t: E2("La foto se endereza y se guarda sin la ubicación de la cámara. Solo la ve el equipo que la revisa. De ella guardamos la fecha de vencimiento y nada más.", "The photo is straightened and saved without the camera location. Only the team that reviews it sees it. From it we keep the expiration date and nothing else.") });
  return B;
}

/* ════════ 4 · Detalle de un documento ════════ */
export function bloquesDocDetalle(a: { E2: Tr; es: boolean; d: Doc; volver?: Fn; ver?: Fn; subirNuevo?: Fn }): Bloque[] {
  const { E2, es, d } = a, [tag, tone] = etiquetaDoc(E2, d), B: Bloque[] = [];
  B.push({ type: "head", eye: E2("DOCUMENTO", "DOCUMENT"), t: NOMBRE(E2)[d.tipo], s: AYUDA(E2)[d.tipo], onBack: a.volver });
  B.push({ type: "rows", items: [{ key: "estado", icon: ICONO[d.tipo], t: NOMBRE(E2)[d.tipo], s: d.estado === "rejected" ? E2("Lo revisó una persona del equipo.", "A team member reviewed it.") : d.estado === "pending" ? E2("Una persona del equipo lo está revisando.", "A team member is reviewing it.") : venceTxt(E2, es, d), tag, tone, chev: false }] });
  if (d.estado === "rejected" && d.rechazo) B.push({ type: "note", tone: "danger", icon: "warning", t: E2(`Motivo: ${d.rechazo.es}`, `Reason: ${d.rechazo.en}`) });
  if (d.estado === "expired") B.push({ type: "note", tone: "danger", icon: "warning", t: E2("Venció: mientras no subas el vigente no recibes pedidos de To'Latino.", "It expired: until you upload the current one you do not receive To'Latino orders.") });
  if (d.estado === "approved" && d.dias >= 0 && d.dias <= 30) B.push({ type: "note", tone: "warn", icon: "clock", t: E2(`Vence en ${d.dias} ${d.dias === 1 ? "día" : "días"}. Sube el nuevo antes para no quedarte sin recibir pedidos.`, `It expires in ${d.dias} ${d.dias === 1 ? "day" : "days"}. Upload the new one before then so you do not stop receiving orders.`) });
  if (d.estado === "approved" && d.dias > 30) B.push({ type: "note", tone: "ok", icon: "check", t: E2("Aprobado. Te avisamos 30, 7 y 1 día antes de que venza.", "Approved. We warn you 30, 7 and 1 day before it expires.") });
  B.push({ type: "kv", items: [{ k: E2("ESTADO", "STATUS"), v: tag.charAt(0) + tag.slice(1).toLowerCase() }, { k: E2("VENCE", "EXPIRES"), v: d.estado === "rejected" ? "—" : fechaDia(d.vence, es) }] });
  const acts = d.estado === "rejected" ? [] : [{ l: E2("Ver mi documento", "See my document"), v: "secondary", icon: "image", onClick: a.ver ?? noop }];
  if (d.estado !== "pending" && !(d.estado === "approved" && d.dias > 30)) acts.unshift({ l: E2("Subir uno nuevo", "Upload a new one"), v: "primary", icon: "image", onClick: a.subirNuevo ?? noop });
  else acts.push({ l: E2("Reemplazar", "Replace"), v: "secondary", icon: "edit", onClick: a.subirNuevo ?? noop });
  B.push({ type: "acts", items: acts });
  B.push({ type: "note", tone: "ink", icon: "lock", t: d.estado === "rejected" ? E2("Subir uno nuevo reemplaza a este; su archivo se borra del almacén a los 90 días.", "Uploading a new one replaces this one; its file is deleted from storage after 90 days.") : E2("«Ver mi documento» abre un enlace que dura 5 minutos y solo sirve en tu cuenta. Subir uno nuevo reemplaza al anterior; el anterior se borra del almacén a los 90 días.", "“See my document” opens a link that lasts 5 minutes and only works in your account. Uploading a new one replaces the previous one; the previous one is erased from storage after 90 days.") });
  return B;
}

/* ════════ 5 · Documentos (la lista de Cuenta, ahora con detalle y subida) ════════ */
export function bloquesDocsLista(a: { E2: Tr; es: boolean; p: MisPapeles; volver?: Fn; ir?: (x: string) => void }): Bloque[] {
  const { E2, es, p } = a, B: Bloque[] = [], ir = a.ir ?? noop;
  B.push({ type: "head", t: E2("Documentos", "Documents"), s: E2("Los papeles que pedimos para repartir como independiente.", "The papers we ask for to deliver as an independent."), onBack: a.volver });
  if (p.falta) B.push({ type: "note", tone: "warn", icon: "warning", t: E2(p.falta.es, p.falta.en) });
  B.push({ type: "rows", k: E2("DOCUMENTOS", "DOCUMENTS"), items: TIPOS_DOC.map((k): Fila => { const x = docDe(p, k), [tag, tone] = etiquetaDoc(E2, x);
    return { key: k, icon: ICONO[k], t: NOMBRE(E2)[k], s: x ? (x.estado === "rejected" && x.rechazo ? E2(x.rechazo.es, x.rechazo.en) : x.estado === "pending" ? E2("Lo está revisando el equipo.", "The team is reviewing it.") : venceTxt(E2, es, x)) : E2("Todavía no lo subes.", "You have not uploaded it yet."), tag, tone, chev: true, onClick: () => ir(x ? `doc:${k}` : `subir:${k}`) }; }) });
  if (p.antecedentes) { const [tag, tone] = ESTADO_BGC(E2)[p.antecedentes.estado] ?? ["", "neutral"];
    B.push({ type: "rows", k: E2("ANTECEDENTES", "BACKGROUND CHECK"), items: [{ key: "bgc", icon: "shield", t: E2("Verificación de antecedentes", "Background check"), s: p.antecedentes.renovar ? E2(`Se renueva antes del ${fechaDia(p.antecedentes.renovar, es)}`, `Renews before ${fechaDia(p.antecedentes.renovar, es)}`) : E2("Solo vemos su estado: lo que sale en el reporte no se guarda aquí.", "We only see its status: what is in the report is not kept here."), tag, tone, chev: true, onClick: () => ir("antecedentes") }] }); }
  B.push({ type: "acts", items: [{ l: E2("Escribir a soporte", "Write to support"), v: "secondary", icon: "help", onClick: () => ir("soporte") }] });
  return B;
}

/* ════════ 6 · Antecedentes: el aviso por separado y la autorización (FCRA; plan §5.5) ════════
   El texto del aviso es la versión vigente de driver_background_disclosures (avisoAntecedentes): hoy el BORRADOR `fcra-2026-12-borrador` (A-54: lo confirma el
   abogado; el texto final es una versión nueva). La pantalla del aviso lleva SOLO el aviso (la regla FCRA: «documento aparte», sin otra cosa que se le parezca). */
export function bloquesAviso(a: { E2: Tr; es: boolean; aviso: { version: string; texto: { es: string; en: string } }; borrador?: boolean; volver?: Fn; seguir?: Fn }): Bloque[] {
  const { E2, es, aviso } = a, B: Bloque[] = [];
  B.push({ type: "head", eye: E2("AVISO", "DISCLOSURE"), t: E2("Aviso sobre la verificación de antecedentes", "Background check disclosure"), onBack: a.volver });
  if (a.borrador) B.push({ type: "note", tone: "warn", icon: "law", t: E2(`Texto en borrador (${aviso.version}): el abogado lo confirma antes de abrir. Esta nota no sale en la app.`, `Draft text (${aviso.version}): the lawyer confirms it before launch. This note does not show in the app.`) });
  B.push({ type: "note", tone: "info", t: es ? aviso.texto.es : aviso.texto.en });
  B.push({ type: "acts", items: [{ l: E2("Continuar", "Continue"), v: "primary", icon: "right", onClick: a.seguir ?? noop }, { l: E2("Ahora no", "Not now"), v: "secondary", onClick: a.volver ?? noop }] });
  return B;
}
export function bloquesAutorizo(a: { E2: Tr; version: string; pend?: boolean; volver?: Fn; autorizo?: Fn; leerOtraVez?: Fn }): Bloque[] {
  const { E2 } = a, B: Bloque[] = [];
  B.push({ type: "head", eye: E2("ANTECEDENTES", "BACKGROUND CHECK"), t: E2("Tu autorización", "Your authorization"), s: E2("Es un paso aparte del aviso que acabas de leer.", "It is a separate step from the notice you just read."), onBack: a.volver });
  B.push({ type: "rows", items: [{ key: "texto", icon: "sign", t: E2("Autorizo a To'Latino y a su servicio de verificación a pedir un informe de mis antecedentes.", "I authorize To'Latino and its verification service to request a report of my background."),
    s: E2(`Aviso leído: versión ${a.version}. Queda guardado con la fecha de hoy.`, `Notice read: version ${a.version}. It is saved with today's date.`), chev: false }] });
  B.push({ type: "note", tone: "ink", icon: "shield", t: E2("Después te llevamos a la página del servicio de verificación. Ahí escribes tus datos (como tu número de seguro social y tu fecha de nacimiento). To'Latino no los ve ni los guarda: solo recibe el estado.", "Next we take you to the verification service's page. There you enter your details (such as your Social Security number and date of birth). To'Latino does not see or store them: it only receives the status.") });
  B.push({ type: "acts", items: [{ l: a.pend ? E2("Abriendo…", "Opening…") : E2("Autorizo y seguir", "I authorize and continue"), v: "primary", icon: "check", off: !!a.pend, onClick: a.autorizo ?? noop }, { l: E2("Leer el aviso otra vez", "Read the notice again"), v: "secondary", onClick: a.leerOtraVez ?? noop }, { l: E2("Ahora no", "Not now"), v: "secondary", onClick: a.volver ?? noop }] });
  return B;
}
/* El estado de la verificación después de autorizar (misPapeles.antecedentes). `consider` y las decisiones adversas se dicen «en revisión»: las decide una persona, nunca una regla. */
export function bloquesAntecedentes(a: { E2: Tr; es: boolean; b: NonNullable<MisPapeles["antecedentes"]>; volver?: Fn; continuar?: Fn; soporte?: Fn; simulador?: boolean; simular?: (r: "clear" | "consider") => void; pend?: boolean }): Bloque[] {
  const { E2, es, b } = a, [tag, tone] = ESTADO_BGC(E2)[b.estado] ?? ["", "neutral"], B: Bloque[] = [];
  B.push({ type: "head", eye: E2("ANTECEDENTES", "BACKGROUND CHECK"), t: E2("Verificación de antecedentes", "Background check"), s: E2("La hace un servicio especializado. Nosotros solo vemos su estado.", "A specialized service runs it. We only see its status."), onBack: a.volver });
  B.push({ type: "rows", items: [{ key: "bgc", icon: "shield", t: E2("Verificación de antecedentes", "Background check"), tag, tone, chev: false,
    s: b.estado === "invited" ? E2("Falta que termines tus datos en la página del servicio.", "You still need to finish your details on the service's page.")
      : b.estado === "clear" ? (b.renovar ? E2(`Al día. Se renueva antes del ${fechaDia(b.renovar, es)}.`, `Up to date. It renews before ${fechaDia(b.renovar, es)}.`) : E2("Al día.", "Up to date."))
      : b.estado === "expired" ? E2("Venció. Para seguir recibiendo necesitas una nueva.", "It expired. To keep receiving you need a new one.")
      : b.estado === "cancelled" ? E2("Se canceló. Para repartir como independiente necesitas una nueva; si tienes dudas, escríbenos.", "It was canceled. To deliver as an independent you need a new one; if you have questions, write to us.")
      : E2("Está en curso. Te avisamos cuando haya respuesta.", "It is in progress. We will let you know when there is an answer.") }] });
  if (b.estado === "adverse_pending" || b.estado === "adverse_final") B.push({ type: "note", tone: "warn", icon: "law", t: b.espera
    ? E2(`El servicio de verificación te mandó un aviso previo con una copia de tu informe y tus derechos. Tienes hasta el ${fechaDia(b.espera, es)} para disputarlo con ese servicio antes de que se decida. Texto pendiente del abogado.`, `The verification service sent you a pre-adverse notice with a copy of your report and your rights. You have until ${fechaDia(b.espera, es)} to dispute it with that service before a decision is made. Text pending from the lawyer.`)
    : E2("El servicio de verificación te mandó un aviso con una copia de tu informe y tus derechos. Texto pendiente del abogado.", "The verification service sent you a notice with a copy of your report and your rights. Text pending from the lawyer.") });
  // 9w-10 · Aviso previo a la renovación: el servidor da los días (misPapeles › dias); a 30 o menos se avisa aquí (y por push/SMS a 30 y 7) y se pide la nueva
  // con un consentimiento nuevo (la «clear» sigue valiendo hasta su fecha). Los días no se calculan en el teléfono.
  const porRenovar = b.estado === "clear" && b.dias != null && b.dias <= 30;
  if (porRenovar) {
    B.push({ type: "note", tone: b.dias! <= 7 ? "danger" : "warn", icon: "clock", t: b.dias! <= 0 ? E2("Tu verificación se renueva hoy. Pide la nueva ya para no quedar en pausa.", "Your check renews today. Request the new one now so you are not paused.")
      : E2(`Tu verificación se renueva en ${b.dias} ${b.dias === 1 ? "día" : "días"}${b.renovar ? ` (${fechaDia(b.renovar, es)})` : ""}. Si no pides la nueva antes, quedas en pausa y dejas de recibir pedidos de To'Latino.`,
           `Your check renews in ${b.dias} ${b.dias === 1 ? "day" : "days"}${b.renovar ? ` (${fechaDia(b.renovar, es)})` : ""}. If you do not request the new one before then, you are paused and stop receiving To'Latino orders.`) });
    B.push({ type: "acts", items: [{ l: E2("Renovar ahora", "Renew now"), v: "primary", icon: "shield", onClick: a.continuar ?? noop }] });
  }
  if (b.estado === "invited" && a.simulador) {
    B.push({ type: "note", tone: "warn", icon: "warning", t: E2("Solo en pruebas: no hay servicio de verificación real. Elige cómo termina; en producción esto no aparece.", "Tests only: there is no real verification service. Choose how it ends; this does not appear in production.") });
    B.push({ type: "acts", items: [{ l: a.pend ? E2("Simulando…", "Simulating…") : E2("Simular: sin hallazgos", "Simulate: clear"), v: "primary", icon: "check", off: !!a.pend, onClick: () => a.simular?.("clear") },
      { l: E2("Simular: con algo por revisar", "Simulate: something to review"), v: "secondary", icon: "warning", off: !!a.pend, onClick: () => a.simular?.("consider") }] });
  }
  if (b.estado === "invited" && !a.simulador) B.push({ type: "acts", items: [{ l: E2("Seguir en la página del servicio", "Continue on the service's page"), v: "primary", icon: "shield", onClick: a.continuar ?? noop }] });
  if (b.estado === "expired" || b.estado === "cancelled") B.push({ type: "acts", items: [{ l: E2("Pedir una nueva", "Request a new one"), v: "primary", icon: "shield", onClick: a.continuar ?? noop }] });
  B.push({ type: "acts", items: [{ l: E2("Escribir a soporte", "Write to support"), v: "secondary", icon: "help", onClick: a.soporte ?? noop }] });
  B.push({ type: "note", tone: "ink", icon: "lock", t: E2("Lo que dice el informe se queda con el servicio de verificación: aquí no se guarda ni lo ve el equipo, solo el estado.", "What the report says stays with the verification service: it is not stored here and the team does not see it, only the status.") });
  return B;
}

/* ════════ 7 · Conectar el banco (traspaso a Stripe Connect Express; abrirCuentaRepartidor da el enlace) ════════
   Antes de salir a Stripe: qué va a pedir. Al volver, el estado lo da la base (driver_stripe_accounts): usa bloquesCobros de cuenta-bloques.ts (sin conectar,
   falta información, lista) —no se repite aquí. */
export function bloquesBancoAlta(a: { E2: Tr; pend?: boolean; volver?: Fn; conectar?: Fn }): Bloque[] {
  const { E2 } = a, B: Bloque[] = [];
  B.push({ type: "head", eye: E2("TU ALTA · PAGOS", "YOUR APPLICATION · PAYOUTS"), t: E2("Conecta tu cuenta de pagos", "Connect your payout account"), s: E2("Ahí te mandamos lo que ganas: cada lunes, o al momento con «Cobrar ahora» si tu ciudad lo tiene.", "That is where we send what you earn: every Monday, or right away with “Cash out now” if your city has it."), onBack: a.volver });
  const pasos: [string, string, string][] = [
    ["user", E2("Tus datos", "Your details"), E2("Nombre, fecha de nacimiento y dirección.", "Name, date of birth and address.")],
    ["law", E2("Datos fiscales", "Tax details"), E2("Stripe te pide tu SSN o ITIN: lo exige la ley para pagarte. To'Latino no lo ve ni lo guarda.", "Stripe asks for your SSN or ITIN: the law requires it to pay you. To'Latino never sees or stores it.")],
    ["wallet", E2("Tu banco o tu tarjeta de débito", "Your bank or debit card"), E2("Número de ruta y de cuenta, o una tarjeta de débito para cobrar al momento.", "Routing and account number, or a debit card to cash out right away.")],
    ["shield", E2("Verificación", "Verification"), E2("La hace Stripe, nuestro socio de pagos, en minutos.", "Done by Stripe, our payments partner, in minutes.")]];
  B.push({ type: "rows", k: E2("LO QUE PIDE STRIPE · 4 PASOS", "WHAT STRIPE ASKS FOR · 4 STEPS"), items: pasos.map(([i, t, s], n): Fila => ({ key: String(n), icon: i === "user" ? "users" : i, t: `${n + 1}. ${t}`, s, compact: true, chev: false })) });
  B.push({ type: "note", tone: "ink", icon: "lock", t: E2("To'Latino no guarda el número de tu cuenta: solo los últimos 4 dígitos. Solo tú ves tu saldo y tus movimientos.", "To'Latino does not keep your account number: only the last 4 digits. Only you see your balance and activity.") });
  B.push({ type: "acts", items: [{ l: a.pend ? E2("Abriendo…", "Opening…") : E2("Conectar con Stripe", "Connect with Stripe"), v: "primary", icon: "wallet", off: !!a.pend, onClick: a.conectar ?? noop }, { l: E2("Ahora no", "Not now"), v: "secondary", onClick: a.volver ?? noop }] });
  B.push({ type: "note", tone: "info", icon: "info", t: E2("Sales de la app a la página de Stripe. Al terminar, vuelves aquí y te decimos si falta algo.", "You leave the app for Stripe's page. When you finish, you come back here and we tell you if anything is missing.") });
  return B;
}

/* ════════ 8 · Impuestos ════════
   Lo que existe hoy: Stripe Connect Express genera, entrega y presenta el 1099 y se lo muestra a la persona (plan §3.9, contador). Qué formulario toca y desde qué monto
   lo decide el contador (sin responder): aquí NO se escribe una cifra ni un nombre de formulario. */
export function bloquesImpuestos(a: { E2: Tr; cuenta: boolean; volver?: Fn; stripe?: Fn; viajes?: Fn; soporte?: Fn }): Bloque[] {
  const { E2 } = a, B: Bloque[] = [];
  B.push({ type: "head", t: E2("Impuestos", "Taxes"), s: E2("Trabajas con To'Latino como independiente: tú reportas lo que ganas.", "You work with To'Latino as an independent: you report what you earn."), onBack: a.volver });
  B.push({ type: "note", tone: "warn", icon: "law", t: E2("Texto en borrador: el contador y el abogado confirman qué formulario te toca y desde qué monto. Antes de abrir se reemplaza.", "Draft text: the accountant and the lawyer confirm which form applies to you and from what amount. It is replaced before launch.") });
  B.push({ type: "rows", k: E2("TUS FORMULARIOS", "YOUR FORMS"), items: [
    { key: "stripe", icon: "folder", t: E2("Formularios de impuestos", "Tax forms"), s: a.cuenta ? E2("Stripe, nuestro socio de pagos, los prepara y los pone a tu disposición en tu cuenta de pagos.", "Stripe, our payments partner, prepares them and makes them available in your payout account.") : E2("Primero conecta tu cuenta de pagos: ahí aparecen.", "First connect your payout account: that is where they appear."), tag: a.cuenta ? undefined : E2("FALTA LA CUENTA", "ACCOUNT MISSING"), tone: "action", chev: true, onClick: a.stripe ?? noop },
    { key: "viajes", icon: "truck", t: E2("Mis ganancias por viaje", "My earnings per trip"), s: E2("Cada entrega con su pago y su propina.", "Each delivery with its pay and tip."), chev: true, onClick: a.viajes ?? noop }] });
  B.push({ type: "note", tone: "ink", icon: "shield", t: E2("Tu número fiscal (SSN, ITIN o EIN) lo escribes en Stripe. To'Latino no lo ve ni lo guarda.", "You enter your tax ID (SSN, ITIN or EIN) in Stripe. To'Latino does not see or store it.") });
  B.push({ type: "note", tone: "info", icon: "info", t: E2("Lo que te paga tu negocio, si trabajas también como fijo, lo reporta tu negocio fuera de la app. Si tienes dudas sobre tus impuestos, habla con un contador.", "What your business pays you, if you also work as a fixed driver, is reported by your business outside the app. If you have questions about your taxes, talk to an accountant.") });
  B.push({ type: "acts", items: [{ l: E2("Escribir a soporte", "Write to support"), v: "secondary", icon: "help", onClick: a.soporte ?? noop }] });
  return B;
}

/* ════════ 9 · Unirme a un negocio con un código (hoy en línea dentro de Repartidor.tsx; aquí como función pura, con la propuesta de términos) ════════ */
export function bloquesUnirme(a: { E2: Tr; nombre: string; tel: string; cod: string; veh: string; invit: InvitacionVista | null; textoTerminos: string; pend?: boolean; setCod?: (v: string) => void; setVeh?: (v: string) => void; volver?: Fn; entrar?: Fn }): Bloque[] {
  const { E2 } = a, B: Bloque[] = [];
  const veh: [string, string][] = [["pie", E2("A pie", "On foot")], ["bici", E2("Bici", "Bike")], ["moto", E2("Moto", "Motorbike")], ["auto", E2("Auto", "Car")], ["camioneta", E2("Camioneta", "Van")]];
  B.push({ type: "head", eye: "TO'LATINO REPARTIDOR", t: E2("Unirme a un negocio", "Join a business"), s: E2("Para repartir con el equipo de un negocio, entra con el código que te dio. Usa este mismo teléfono.", "To deliver with a business's team, join with the code they gave you. Use this same phone."), onBack: a.volver });
  B.push({ type: "field", k: E2("CÓDIGO DEL NEGOCIO · 6 LETRAS Y NÚMEROS", "BUSINESS CODE · 6 LETTERS AND NUMBERS"), val: a.cod, max: 6, onChange: a.setCod ?? noop });
  if (a.invit) B.push({ type: "rows", k: E2(`${a.invit.negocio.toUpperCase()} TE PROPONE`, `${a.invit.negocio.toUpperCase()} OFFERS`), items: [{ key: "invit", icon: "sign", t: E2("Lo acordado para repartir", "What is agreed for delivering"), s: a.textoTerminos, chev: false, bd: "1.5px solid var(--tl-ink)" }] });
  B.push({ type: "chips", k: E2("¿CÓMO REPARTES?", "HOW DO YOU DELIVER?"), items: veh.map(([k, l]) => ({ l, v: a.veh === k ? "selected" : "filter", onClick: () => a.setVeh?.(k) })) });
  B.push({ type: "acts", items: [{ l: a.pend ? E2("Entrando…", "Joining…") : E2("Entrar al equipo", "Join the team"), v: "primary", icon: "check", off: !!a.pend || a.cod.length !== 6, onClick: a.entrar ?? noop }, { l: E2("Volver", "Back"), v: "secondary", onClick: a.volver ?? noop }] });
  B.push({ type: "note", tone: "ink", icon: "shield", t: E2(`Entraste con ${a.tel}. El código solo sirve con el teléfono que te invitó el negocio.`, `Signed in as ${a.tel}. The code only works with the phone the business invited.`) });
  return B;
}
