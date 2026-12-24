"use client";
/* P-3 · El panel del mercado de agricultores (/panel/{id}/puestos): puestos, invitar y quitar vendedor, «Hoy no abrimos» y los ajustes del mercado.
   Lista y detalle (?puesto=). Lo que hace cada puesto (productos, apartados, ficha) es lo mismo de Mi puesto (app/_puestos/bloques.ts). */
import { conRed } from "@/lib/con-red";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { MiPuesto, PanelPuestos, PuestoPanel } from "@/lib/puestos";
import { diaConHora, diaLargo } from "@/lib/puestos-comun";
import { puestoBloques, pagosChips, programasFilas, type PuestoApi } from "../_puestos/bloques";
import { puestosAjustes, puestosAnularInvitacion, puestosFicha, puestosGuardar, puestosHay, puestosInvitar, puestosNoAbrimos, puestosNoVa, puestosPaso, puestosProducto, puestosQuitar, puestosQuitarProducto, puestosQuitarVendedor, puestosRenovar, puestosSiVa } from "./acciones-puestos";
import type { Ctx, Sec } from "./Panel";

export type PstPanel = { p: PanelPuestos; det: MiPuesto | null; cat: boolean; ord: boolean };
const DIAS: [number, string, string][] = [[1, "Lun", "Mon"], [2, "Mar", "Tue"], [3, "Mié", "Wed"], [4, "Jue", "Thu"], [5, "Vie", "Fri"], [6, "Sáb", "Sat"], [0, "Dom", "Sun"]];

export function filaPuestos(c: Ctx): Fila | null {
  const x = c.pst, { E2 } = c;
  if (!x || (!x.p.disponible && !x.p.puestos.length)) return null;
  const n = x.p.puestos.length;
  return { icon: "store", t: E2("Puestos del mercado", "Market stalls"), s: n ? E2(`${n} ${n === 1 ? "puesto" : "puestos"} · apartar para el próximo día`, `${n} ${n === 1 ? "stall" : "stalls"} · reserving for the next day`) : E2("Agrega a tus vendedores y lo que traen", "Add your vendors and what they bring"),
    tag: E2("TU HERRAMIENTA", "YOUR TOOL"), tone: "action", chev: true, onClick: () => c.nav(`/panel/${c.d.id}/puestos`) };
}

type FormPuesto = { nombre: string; lugar: string; dias: number[] };
function formPuesto(c: Ctx, id: string | null, base: FormPuesto, listo: (r: { id?: string }) => void): Bloque[] {
  const { E2, es } = c, k = `formPst${id ?? "new"}`, F = (c.ui[k] as FormPuesto | undefined) ?? base, poner = (x: Partial<FormPuesto>) => c.setUi({ [k]: { ...F, ...x } });
  return [
    { type: "field", k: E2("NOMBRE DEL PUESTO", "STALL NAME"), val: F.nombre, onChange: (v) => poner({ nombre: v }), ph: E2("Finca La Esperanza", "La Esperanza Farm"), max: 60 },
    { type: "field", k: E2("NÚMERO O LUGAR · OPCIONAL", "NUMBER OR SPOT · OPTIONAL"), val: F.lugar, onChange: (v) => poner({ lugar: v }), ph: E2("Puesto 4", "Stall 4"), max: 30 },
    { type: "chips", k: E2("DÍAS", "DAYS"), help: E2("Ninguno marcado = todos.", "None = all."),
      items: DIAS.map(([d, a, b]) => ({ l: es ? a : b, v: F.dias.includes(d) ? "selected" : "filter", onClick: () => poner({ dias: F.dias.includes(d) ? F.dias.filter((x) => x !== d) : [...F.dias, d] }) })) },
    ...(F.nombre.trim().length < 2 ? [{ type: "note", tone: "warn", t: E2("Falta: el nombre del puesto.", "Still needed: the stall name.") } as Bloque] : []),
    { type: "acts", items: [{ l: id ? E2("Guardar datos", "Save details") : E2("Agregar puesto", "Add stall"), v: "primary", icon: "check", off: c.pending || F.nombre.trim().length < 2, onClick: () => c.run(() => puestosGuardar(c.d.id, id, F), id ? E2("Guardado.", "Saved.") : E2("Puesto agregado.", "Stall added."), (r) => { c.setUi({ [k]: undefined, nuevoPst: false }); listo(r); }) },
      ...(id ? [] : [{ l: E2("Mejor no", "Never mind"), v: "secondary", icon: "close", onClick: () => c.setUi({ nuevoPst: false, [k]: undefined }) }])] },
  ];
}

const estadoPuesto = (c: Ctx, p: PuestoPanel) => p.vendedor ? c.E2(`Lo lleva ${p.vendedor.nombre}`, `Run by ${p.vendedor.nombre}`) : p.invitacion ? c.E2(`Invitación a ${p.invitacion.nombre} · sin aceptar`, `Invite to ${p.invitacion.nombre} · not accepted`) : p.invitado ? c.E2("Invitación sin aceptar", "Invite not accepted") : c.E2("Lo lleva el mercado", "Run by the market");

function lista(c: Ctx, x: PstPanel): Bloque[] {
  const { E2, es } = c, P = x.p, B: Bloque[] = [], base = `/panel/${c.d.id}${c.ruta.sec === "hoy" ? "/hoy" : ""}/puestos`, nm = (t: { es: string; en: string }) => (es ? t.es : t.en);
  B.push({ type: "head", eye: E2("LO QUE VENDES · TU HERRAMIENTA", "WHAT YOU SELL · YOUR TOOL"), onBack: x.cat ? () => c.go("mod") : undefined, t: E2("Puestos del mercado", "Market stalls"),
    s: E2("Cada vendedor, lo que trae y sus apartados. Se paga en el puesto: la app no cobra.", "Each vendor, what they bring and their reservations. They pay at the stall: the app does not charge.") });
  if (!P.disponible) B.push({ type: "note", tone: "warn", icon: "info", t: E2("Los puestos todavía no están disponibles en tu ciudad: no salen en tu página.", "Stalls are not available in your city yet: they do not show on your page.") });
  if (P.pidePro) B.push({ type: "note", tone: "warn", icon: "info", t: E2("Apartar necesita el plan Pro en tu ciudad. Tus puestos salen igual.", "Reserving needs the Pro plan in your city. Your stalls still show.") });
  if (P.proximo && x.ord) {
    const d = P.proximo, abrir = (motivo: "clima" | "cerrado") => () => { if (window.confirm(E2(`¿No abrir el ${d.dia.es}? Se cancelan los apartados de ese día y avisamos a cada persona.`, `Not open on ${d.dia.en}? That day’s reservations are canceled and we tell each person.`)))
      c.run(() => puestosNoAbrimos(c.d.id, d.fecha, motivo), E2("Listo. Avisamos a quienes apartaron.", "Done. We told those who reserved.")); };
    B.push({ type: "rows", k: E2("PRÓXIMO DÍA DE MERCADO", "NEXT MARKET DAY"), items: [{ icon: "calendar", t: nm(diaConHora(d)), s: P.apartados ? E2(`${P.apartados} apartados en pie`, `${P.apartados} open reservations`) : E2("Sin apartados todavía", "No reservations yet") }] });
    B.push({ type: "chips", k: E2("HOY NO ABRIMOS · CIERRA ESE DÍA Y AVISA", "WE ARE NOT OPENING · CLOSES THAT DAY AND NOTIFIES"), items: [{ l: E2("Por el clima", "Weather"), v: "filter", onClick: abrir("clima") }, { l: E2("No abrimos", "Closed"), v: "filter", onClick: abrir("cerrado") }] });
  } else if (!P.proximo) B.push({ type: "note", tone: "warn", icon: "calendar", t: E2("Pon tu horario de mercado en Tu página › Horario: sin un próximo día no se puede apartar.", "Set your market hours under Your page › Hours: without an upcoming day nobody can reserve.") });
  if (P.puestos.length) B.push({ type: "rows", k: E2("PUESTOS", "STALLS"), items: P.puestos.map((p): Fila => ({ key: p.id, icon: "store", t: p.lugar ? `${p.nombre} · ${p.lugar}` : p.nombre,
    s: `${estadoPuesto(c, p)} · ${p.productos} ${p.productos === 1 ? E2("producto", "item") : E2("productos", "items")}`,
    ...(p.oculto != null ? { m: `${E2("OCULTO POR TO’LATINO", "HIDDEN BY TO’LATINO")}: ${p.oculto}`, mFg: "var(--tl-danger)" } : {}),
    tag: p.oculto != null ? E2("OCULTO", "HIDDEN") : x.ord && p.pendientes ? E2(`${p.pendientes} POR CONTESTAR`, `${p.pendientes} TO ANSWER`) : null, tone: p.oculto != null ? "danger" : "action", chev: true, onClick: () => c.nav(`${base}?puesto=${p.id}`) })) });
  else B.push({ type: "empty", icon: "store", t: E2("Todavía no hay puestos", "No stalls yet"), s: E2("Agrega cada vendedor y lo que trae.", "Add each vendor and what they bring.") });
  if (x.cat && P.disponible) {
    if (c.ui.nuevoPst) B.push({ type: "group", k: E2("PUESTO NUEVO", "NEW STALL") }, ...formPuesto(c, null, { nombre: "", lugar: "", dias: [] }, (r) => { if (r.id) c.nav(`${base}?puesto=${r.id}`); }));
    else B.push({ type: "acts", items: [{ l: E2("Agregar puesto", "Add stall"), v: "primary", icon: "plus", onClick: () => c.setUi({ nuevoPst: true }) }] });
  }
  if (x.cat) {
    const A = P.ajustes, base2 = { apartar: A.apartar, corteH: A.corteH, pagos: A.pagos, g: A.programas }, F = (c.ui.ajPst as typeof base2 | undefined) ?? base2, poner = (y: Partial<typeof base2>) => c.setUi({ ajPst: { ...F, ...y } });
    const corte = F.corteH ?? A.corteDeFabrica;
    const guardar = (confirmar: boolean) => c.run(() => puestosAjustes(c.d.id, { apartar: F.apartar, corteH: F.corteH, pagos: F.pagos, programas: F.g, confirmar }), E2("Guardado · tu página ya lo dice.", "Saved · your page says so now."), () => c.setUi({ ajPst: undefined }));
    B.push({ type: "group", k: E2("AJUSTES DEL MERCADO", "MARKET SETTINGS") },
      { type: "rows", items: [{ icon: "bag", t: E2("Apartar en los puestos", "Reserving at stalls"), s: E2("Para el próximo día de mercado; se paga en el puesto.", "For the next market day; paid at the stall."), tgOn: F.apartar, onTg: () => poner({ apartar: !F.apartar }) }] },
      { type: "step", t: E2("Corte para apartar y cancelar", "Cutoff to reserve and cancel"), s: E2("Antes de que abra el mercado.", "Before the market opens."), v: `${corte} h`, onM: () => poner({ corteH: Math.max(1, corte - 1) }), onP: () => poner({ corteH: Math.min(48, corte + 1) }) },
      pagosChips(es, E2("CÓMO SE PAGA EN EL MERCADO", "HOW PEOPLE PAY AT THE MARKET"), F.pagos, (v) => poner({ pagos: v })),
      { type: "rows", k: E2("SNAP Y VALES · SOLO INFORMA; LA APP NO LOS COBRA", "SNAP AND CHECKS · INFORMATION ONLY; THE APP DOES NOT CHARGE THEM"), items: programasFilas(c, F.g, (g) => poner({ g })) },
      ...(A.vencido ? [{ type: "note", tone: "warn", icon: "warning", t: E2("Hace más de un año que no se confirma: ya no sale en la página. Si sigue igual, toca «Guardar y confirmar hoy».", "Not confirmed for over a year: it no longer shows on the page. If it is still true, tap “Save and confirm today”.") } as Bloque] : []),
      { type: "acts", items: [{ l: E2("Guardar ajustes", "Save settings"), v: "primary", icon: "check", off: c.pending, onClick: () => guardar(false) },
        ...(F.g.snap || F.g.wic || F.g.mayores ? [{ l: E2("Guardar y confirmar hoy", "Save and confirm today"), v: "secondary", icon: "calendar", off: c.pending, onClick: () => guardar(true) }] : [])] });
  }
  return B;
}

function detalle(c: Ctx, x: PstPanel, m: MiPuesto, p: PuestoPanel): Bloque[] {
  const { E2, es } = c, B: Bloque[] = [], base = `/panel/${c.d.id}${c.ruta.sec === "hoy" ? "/hoy" : ""}/puestos`, volver = () => c.nav(base);
  B.push({ type: "head", eye: E2("PUESTOS DEL MERCADO", "MARKET STALLS"), onBack: volver, t: m.nombre, s: estadoPuesto(c, p) });
  if (x.cat) {
    const i = p.invitacion, V = (c.ui[`invPst${p.id}`] as { n: string; t: string } | undefined) ?? { n: "", t: "" }, poner = (y: Partial<typeof V>) => c.setUi({ [`invPst${p.id}`]: { ...V, ...y } });
    B.push({ type: "group", k: E2("QUIÉN LO LLEVA", "WHO RUNS IT"), first: true });
    if (p.vendedor) B.push({ type: "rows", items: [{ icon: "users", t: p.vendedor.nombre, s: E2("Maneja sus productos y sus apartados desde Mi puesto.", "Manages their items and reservations from My stall."), acts: [{ l: E2("Quitar vendedor", "Remove vendor"), v: "secondary", off: c.pending,
      onClick: () => { if (window.confirm(E2("¿Quitar a este vendedor? Deja de ver el puesto al momento y lo llevas tú.", "Remove this vendor? They lose access right away and you run it."))) c.run(() => puestosQuitarVendedor(c.d.id, p.id), E2("Quitado.", "Removed.")); } }] }] });
    else {
      if (i) {
        if (i.codigo) B.push({ type: "note", tone: "ok", icon: "key", t: E2(`Código de ${i.nombre}: ${i.codigo}. Díselo: entra con el teléfono ··${i.tel.slice(-4)}, va a Mi cuenta › Mi puesto y escribe el código. Vence el ${diaLargo(i.vence).es}.`, `Code for ${i.nombre}: ${i.codigo}. Tell them: sign in with phone ··${i.tel.slice(-4)}, go to My account › My stall and type the code. Expires ${diaLargo(i.vence).en}.`),
          cta: E2("Anular código", "Cancel code"), onCta: () => c.run(() => puestosAnularInvitacion(c.d.id, p.id), E2("Código anulado.", "Code canceled.")) });
      }
      B.push({ type: "field", k: E2("NOMBRE DEL VENDEDOR", "VENDOR NAME"), val: V.n, onChange: (v) => poner({ n: v }), ph: "Tomás", max: 40 },
        { type: "field", k: E2("SU TELÉFONO", "THEIR PHONE"), val: V.t, onChange: (v) => poner({ t: v }), ph: "570 555 0134", im: "tel", max: 20 },
        ...((() => { const L = [V.n.trim().length < 2 && E2("su nombre", "their name"), V.t.replace(/\D/g, "").length < 10 && E2("su teléfono con 10 números", "their 10-digit phone")].filter(Boolean); return L.length ? [{ type: "note", tone: "warn", t: `${E2("Falta: ", "Still needed: ")}${L.join(" · ")}.` } as Bloque] : []; })()),
        { type: "acts", items: [{ l: i ? E2("Invitar de nuevo", "Invite again") : E2("Invitar", "Invite"), v: "primary", icon: "plus", off: c.pending || V.n.trim().length < 2 || V.t.replace(/\D/g, "").length < 10, onClick: () => c.run(() => puestosInvitar(c.d.id, p.id, V.n, V.t), E2("Listo: dile el código.", "Done: tell them the code."), () => c.setUi({ [`invPst${p.id}`]: undefined })) }] });
    }
    B.push({ type: "group", k: E2("DATOS DEL PUESTO", "STALL DETAILS") }, ...formPuesto(c, p.id, { nombre: p.nombre, lugar: p.lugar ?? "", dias: p.dias }, () => undefined));
  }
  B.push({ type: "group", k: E2("LO DEL PUESTO", "AT THE STALL"), first: !x.cat });
  const a: PuestoApi = { E2, es, desk: c.desk, pending: c.pending, cat: x.cat, ord: x.ord, ui: c.ui, setUi: c.setUi, toast: c.toast, run: (f, ok, after) => c.run(f, ok, after), pick: (cb) => c.pickFiles(false, cb),
    ficha: (y) => conRed(() => puestosFicha(c.d.id, p.id, y)), producto: (id, y) => conRed(() => puestosProducto(c.d.id, p.id, id, y)), hay: (id, h) => conRed(() => puestosHay(c.d.id, p.id, id, h)), quitar: (id) => conRed(() => puestosQuitarProducto(c.d.id, p.id, id)), renovar: () => conRed(() => puestosRenovar(c.d.id, p.id)),
    paso: (n, paso, mot) => conRed(() => puestosPaso(c.d.id, p.id, n, paso, mot)), noVa: (f) => conRed(() => puestosNoVa(c.d.id, p.id, f)), siVa: (f) => conRed(() => puestosSiVa(c.d.id, p.id, f)) };
  B.push(...puestoBloques(m, a));
  if (x.cat) B.push({ type: "acts", pt: "18px", items: [{ l: E2("Quitar puesto", "Remove stall"), v: "secondary", icon: "close", off: c.pending, onClick: () => { if (window.confirm(E2("¿Quitar el puesto? Sale de tu página y lo apartado se cancela con aviso.", "Remove the stall? It leaves your page and reservations are canceled with a notice."))) c.run(() => puestosQuitar(c.d.id, p.id), E2("Puesto quitado.", "Stall removed."), volver); } }] });
  return B;
}

export function puestosBloques(c: Ctx): Sec {
  const x = c.pst!, p = x.det ? x.p.puestos.find((y) => y.id === x.det!.id) : undefined;
  return { blocks: x.det && p ? detalle(c, x, x.det, p) : lista(c, x), ed: null };
}
