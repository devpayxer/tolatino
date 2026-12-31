"use client";
/* 30 dic (MG) · Talleres y servicios del hogar en la página nueva. El gancho (useOficio), las reglas del botón (modoDe, etiquetaBase), el total y el depósito son los de Oficios.tsx;
   aquí solo cambia el dibujo. El servidor recalcula todo al enviar. */
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { ctaEtiqueta } from "@/lib/catalogo-sub-comun";
import { usd as dinero, enteroDe, leerEntero, malEscrito, tecleo } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { marcasDichas } from "@/lib/marcas-cliente";
import { precioOpcionL } from "@/lib/opciones-svc";
import { PRE_K, detalleL, siNoDe } from "@/lib/oficios-texto";
import { admitePq, admitePz, conVisitaCot } from "@/lib/solicitudes-comun";
import { verAviso } from "@/lib/ver-aviso";
import { casaElegir, casaGuardar, vehiculoElegir, vehiculoGuardar } from "../acciones-oficio";
import { AGE, campoDelError, casaMeta, cuentaHoja, datosDe, etiquetaBase, faltaDeCasa, faltaVeh, formListo, formVacio, HEAT, MARCAS, mkName, modoDe, OWN, PETS, SZ, TIPO, TOPV, useFormVehiculo, vehName, WH, YR, type ErrVeh, type FormVeh, type Of, type PropsFormVeh } from "../Oficios";
import { CampoLf } from "@tolatino/ui/limpio-formas";
import { enFrase } from "./Comun";
import { Aviso, Caja, Elegir, HojaSvc, Pildoras, PestServicio, Precio, Puntos, Tuyo, type FilaD } from "./PestServicio";

type Hoja = NonNullable<Of["hoja"]>;
/* Lo del carro, sin pasarlo a mayúsculas: la placa y el VIN se leen como se escribieron (vehMeta del viejo sale en rótulo). */
const datosCarro = (x: NonNullable<Of["veh"]>, es: boolean) => [SZ(es)[x.size], x.mileage ? `${x.mileage.toLocaleString("en-US")} mi` : "", x.tire ? `${dosIdiomas(es, "gomas", "tires")} ${x.tire}` : "", x.placa ? `${dosIdiomas(es, "placa", "plate")} ${x.placa}` : "", x.vin ? `VIN …${x.vin.slice(-6)}` : ""].filter(Boolean).join(", ");
/* «Tu vehículo» o «Va a tu casa», en la pestaña y en la hoja. */
function Mio({ v, sz, cp = v.cp }: { v: Of; sz?: boolean; cp?: Of["cp"] }) {
  const { E2, es, auto } = v, tiene = auto ? !!v.veh : !!v.casa, ojo = !!cp && "warn" in cp && !!cp.warn;
  return <Tuyo ic={auto ? "car" : "home"} k={auto ? (v.veh ? E2("Tu vehículo", "Your vehicle") : E2("¿Qué carro es?", "Which car?")) : v.casa ? E2("Va a tu casa", "Coming to your home") : E2("¿Dónde es?", "Where is it?")}
    t={auto ? (v.veh ? vehName(v.veh, es) : sz ? E2("Agrégalo y te damos el precio exacto", "Add it for the exact price") : E2("Agrégalo: va con tu cita y tu estimado", "Add it: it goes with your booking and estimate")) : v.casa ? v.casa.dir : E2("Agrégala: te decimos si llegan hasta ahí", "Add it: we tell you if they reach you")}
    s={auto ? (v.veh ? datosCarro(v.veh, es) : "") : v.casa ? enFrase(casaMeta(v.casa, es)) : ""} estado={cp ? { t: cp.t, tono: !cp.ok ? "mal" : ojo ? "ojo" : "ok" } : null}
    accion={tiene ? E2("Cambiar", "Change") : E2("Agregar", "Add")} al={() => v.setSheet(auto ? "veh" : "casa")} />;
}

/* «Hasta 5 cuartos, con filtro. 30 min»: lo que escribió el negocio y cuánto dura. Sin descripción, el detalle de siempre. Lo que cambia el precio (mínimo, recargo) sigue en su hoja. */
export function metaOficio(v: Of, id: string, meta?: string) {
  const s = v.op.servicios.find((x) => x.id === id), d = s ? v.nm(s.desc).trim().replace(/\.$/, "") : "";
  return !d || /TODAVÍA NO|NOT YET|NO HOME/.test(meta ?? "") ? meta : `${d}.${s?.dur ? ` ${s.dur} min` : ""}`;
}
export function OfTabL({ v, desk, dib }: { v: Of; desk: boolean; dib?: DibujosPrecio }) {
  const { E2 } = v;
  const fila = (it: Of["top"][number]): FilaD => {
    const llama = !v.op.can || it.llama || (it.k === "grua" && !it.desp) || it.k === "emer";
    const cta = it.emer && it.lbl ? it.lbl : llama ? E2("Llamar", "Call") : it.walk ? E2("Ver", "See") : it.lbl && !/^(Reservar|Book)$/.test(it.lbl) ? it.lbl : E2("Escoger", "Choose");
    return { id: it.id, nombre: it.name, meta: metaOficio(v, it.id, it.meta), precio: it.pm ? E2("Pregunta el precio", "Ask for the price") : it.price, foto: null, cta, al: () => v.abrir(it.id),
      extra: it.pm ? <u data-pm="">{E2("El precio depende de la medida", "The price depends on the tire size")}</u> : null };
  };
  return <PestServicio pantalla={desk ? "Ficha · servicios · desktop" : "Ficha · servicios"} es={v.es} notas={v.notes.filter(([ic]) => ic === "emergency")} secs={[{ title: "", items: v.secs.flatMap((s) => s.items).map(fila) }]} despues={desk ? null : <SabePrecio v={v} dib={dib} />} />;
}

/* «Sabe el precio antes» y la emergencia, como en el dibujo. Cada entrada sale solo si algún servicio la admite (las mismas reglas de su hoja) y abre su página con ese servicio. */
export type DibujosPrecio = Partial<Record<"fotos" | "compara" | "pieza" | "mover" | "compra", ReactNode>>;
export function SabePrecio({ v, dib }: { v: Of; dib?: DibujosPrecio }) {
  const router = useRouter(), { op, E2, auto } = v, S = op.servicios.map((s) => ({ s, m: modoDe(op, s, !!v.tienda) })), b = op.negocio.id;
  const urge = S.find((x) => x.m.emer || x.m.desp), abre = op.can && !op.cotOff;
  const pre = abre ? S.find(({ s, m }) => (PRE_K[op.rubro] ?? []).includes(s.k) && !m.nodom && !m.pm) : undefined;
  const pq = abre && !op.solOff.pq ? S.find(({ s, m }) => admitePq(op.rubro, s.k, { cta: s.cta }) && !m.nodom) : undefined;
  const pz = abre && auto && !op.solOff.pz ? S.find(({ s }) => admitePz({ cta: s.cta })) : undefined;
  if (!urge && !pre && !pq && !pz) return null;
  const F = ({ d, t, x, al }: { d: ReactNode; t: string; x: string; al: () => void }) => <button type="button" className="lcn-con lcs-antes" onClick={al}><span aria-hidden="true">{d}</span><span><b>{t}</b><small>{x}</small></span><Ic n="sig" s={20} /></button>;
  return <section className="lcn-blq" data-screen-label="Resumen · sabe el precio antes">
    {urge ? <button type="button" className="lcs-emer" onClick={() => router.push(auto ? `/emergencia?r=auto&b=${b}` : `/emergencia?b=${b}`)}><Ic n="rayo" s={24} lleno /><span><b>{auto ? E2("¿Te quedaste en la carretera?", "Stuck on the road?") : E2("¿Es una emergencia?", "Is it an emergency?")}</b><small>{E2("Pide ayuda ahora, a toda hora", "Get help now, any time")}</small></span><Ic n="sig" s={20} /></button> : null}
    {pre || pq || pz ? <><div className="lc-st"><h2>{E2("Sabe el precio antes", "Know the price first")}</h2></div>
      {pre ? <F d={dib?.fotos} t={E2("Manda fotos", "Send photos")} x={E2("Te dan un precio, gratis", "They give you a price, free")} al={() => router.push(`/n/${b}/preestimado?s=${pre.s.id}`)} /> : null}
      {pq ? <F d={dib?.compara} t={E2("Compara", "Compare")} x={auto ? E2("La misma pregunta a hasta tres talleres", "The same question to up to three shops") : E2("La misma pregunta a hasta tres negocios", "The same question to up to three businesses")} al={() => router.push(`/n/${b}/presupuestos?s=${pq.s.id}`)} /> : null}
      {pz ? <F d={dib?.pieza} t={E2("Pregunta por una pieza", "Ask about a part")} x={E2("Te dicen si la tienen y te la guardan", "They tell you if they have it and hold it")} al={() => router.push(`/n/${b}/pieza?s=${pz.s.id}`)} /> : null}</> : null}
  </section>;
}

/* La hoja del servicio. */
export function OfHojaL({ v }: { v: Of }) {
  const router = useRouter();
  const { op, E2, es, hoja: q, auto } = v;
  if (!q || v.sheet) return null; // con «Tu vehículo» o «Tu casa» abierta, esta espera debajo
  const s0 = op.servicios.find((x) => x.id === q.svc);
  if (!s0) return null;
  const s = conVisitaCot(s0, v.pre?.svc === s0.id ? v.pre.de?.visita : null); // H-2 · con su presupuesto, la visita a lo que se comparó
  const up = (o: Partial<Hoja>) => v.setHoja({ ...q, ...o });
  const a = s.a ?? {};
  // El tamaño del carro (lavado): del vehículo si lo hay; si no, se elige. Con el perfil del servicio el vehículo puede ser obligatorio, opcional o no pedirse.
  const vehM = auto ? s.ask?.veh ?? "req" : "req", vehU = auto && vehM === "no" ? null : v.veh, cpU = auto && vehM === "no" ? null : v.cp;
  const szIdx = a.sz ? (vehU ? (vehU.size === "c" ? 0 : vehU.size === "v" ? 2 : 1) : q.sz) : null;
  const groups: { title: string; meta: string; done: boolean; opts: { label: string; price: string; selected: boolean }[]; onToggle: (k: number) => void }[] = [];
  if (a.sz && !vehU) groups.push({ title: E2("Tamaño de tu carro", "Your car size"), meta: E2("Escoge 1, cambia el precio", "Choose 1, changes the price"), done: q.sz != null,
    opts: (["c", "s", "v"] as const).map((k, i) => ({ label: SZ(es)[k]!, price: dinero(a.sz![i]!), selected: q.sz === i })), onToggle: (i) => up({ sz: i }) });
  s.opts.forEach((g, gi) => { const sel = q.opts[String(gi)]; groups.push({ title: v.nm(g.t), meta: E2("Escoge 1", "Choose 1"), done: sel != null,
    opts: g.o.map((o, k) => ({ label: `${v.nm(o.n)}${o.m ? `, ${o.m > 0 ? "+" : "−"}${Math.abs(o.m)} min` : ""}`, price: precioOpcionL(s, o.p, es), selected: sel === k })), onToggle: (k) => up({ opts: { ...q.opts, [String(gi)]: k } }) }); });
  if (auto && a.w === "ambos") groups.push({ title: E2("¿Esperas o lo dejas?", "Wait or drop off?"), meta: (a.days ? E2(`Te lo devuelven en ${a.days[0]}–${a.days[1]} días`, `Back in ${a.days[0]}–${a.days[1]} days`) : op.tool.cut ? E2(`Hoy, si lo dejas antes de las ${op.tool.cut % 12 || 12} ${op.tool.cut < 12 ? "AM" : "PM"}`, `Today, if dropped off by ${op.tool.cut % 12 || 12} ${op.tool.cut < 12 ? "AM" : "PM"}`) : E2("Cuándo te lo devuelven", "When you get it back")),
    done: q.wm != null, opts: [...((s.dur ?? 0) <= 120 ? [{ k: "espera", label: E2("Espero en el taller", "I wait at the shop") }] : []), { k: "deja", label: E2("Lo dejo y me avisan", "I drop it off and they text me") }].map((o) => ({ label: o.label, price: "", selected: q.wm === o.k })),
    onToggle: (i) => up({ wm: ((s.dur ?? 0) <= 120 ? ["espera", "deja"] : ["deja"])[i] ?? null }) });
  const { extras, dur, total, sinTotal, casaCot, dep, zipM, cero, totalL } = cuentaHoja(v, q, s, s0, szIdx); // la misma cuenta de la hoja de hoy (Oficios.tsx)
  const pend = groups.find((g) => !g.done), bad = !casaCot && ((!!cpU && !cpU.ok) || !!zipM), sinDato = auto ? vehM === "req" && !v.veh : !casaCot && !v.casa;
  const conPre = v.pre?.svc === s.id, marcas = marcasDichas(s.marcas, es);
  const { acc, tiendaGo, cotizarSolo, emer, desp, plan, llamar, pm, pmGo, nodom } = modoDe(op, s, !!v.tienda, conPre);
  const cta = etiquetaBase(op, s, es, !!v.tienda, false, conPre) ?? (sinDato ? (auto ? E2("Agrega tu vehículo", "Add your vehicle") : E2("Agrega tu casa", "Add your home"))
    : bad ? E2("No se puede con este", "Not possible with this one") : pend ? `${E2("Escoge: ", "Choose: ")}${pend.title.toLowerCase()}` : sinTotal ? E2("Escoge otra opción", "Choose another option") : acc === "reservar" ? ctaEtiqueta("reservar", !es) : auto ? E2("Escoger día y hora", "Choose day and time") : E2("Escoger franja", "Choose a time window"));
  const go = () => {
    if (desp) return router.push(`/emergencia?r=auto&b=${op.negocio.id}${a.sym?.find((k) => k.startsWith("u:")) ? `&ek=${encodeURIComponent(a.sym.find((k) => k.startsWith("u:"))!)}` : ""}`);
    if (emer) return router.push(`/emergencia?b=${op.negocio.id}${a.sym?.[0] ? `&ek=${encodeURIComponent(a.sym[0])}` : ""}`);
    if (plan && !llamar) return router.push(`/n/${op.negocio.id}/plan?s=${s.id}`);
    if (pmGo) return router.push(`/n/${op.negocio.id}/pieza?s=${s.id}`);
    if (tiendaGo) { v.cerrar(); return v.tienda?.(); }
    if (cotizarSolo) return router.push(`/n/${op.negocio.id}/preestimado?s=${s.id}`);
    if (nodom && !op.negocio.telefono) return op.negocio.direccion ? void abrirComoLlegar({ dir: op.negocio.direccion }) : undefined;
    if (llamar) return v.llamar();
    if (a.walk) return void abrirComoLlegar({ dir: op.negocio.direccion ?? op.negocio.nombre });
    if (sinDato) return v.setSheet(auto ? "veh" : "casa");
    if (bad || pend || sinTotal) return;
    const p = new URLSearchParams({ s: s.id });
    const o = Object.entries(q.opts).map(([g, k]) => `${g}-${k}`).join(","); if (o) p.set("o", o);
    if (q.adds.length) p.set("a", q.adds.join(","));
    if (q.wm) p.set("w", q.wm);
    if (a.sz && !vehU && q.sz != null) p.set("z", String(q.sz));
    if (v.pre && conPre) p.set("pre", v.pre.num);
    router.push(`/n/${op.negocio.id}/visita?${p.toString()}`);
  };
  const depT = dep && !total && !siNoDe(s, total) && cero.largo !== cero.corto ? `${cero.largo}. ${E2(`Se retiene al enviar y se cobra cuando confirman. Si ${op.negocio.nombre} no confirma, se libera completo.`, `Held when you send and charged once confirmed. If ${op.negocio.nombre} does not confirm, it is fully released.`)}` : dep ? E2(`Depósito de ${dinero(dep)}: se retiene al enviar, se cobra cuando confirman y se descuenta del total. Si ${op.negocio.nombre} no confirma, se libera completo.`, `${dinero(dep)} deposit: held when you send, charged once confirmed and taken off the total. If ${op.negocio.nombre} does not confirm, it is fully released.`) : "";
  const nom = op.negocio.nombre, apagado = (nodom && !op.negocio.telefono && !op.negocio.direccion) || (!emer && !desp && !plan && !llamar && !a.walk && !tiendaGo && !cotizarSolo && !pmGo && !sinDato && (bad || !!pend));
  const compara = (pantalla: string, t: string, txt: string, b: string, al: () => void) => <div className="lcs-compara" data-screen-label={pantalla}><div><b>{t}</b><small>{txt}</small></div><button type="button" className="lc-b2" onClick={al}>{b}</button></div>;
  return (
    <HojaSvc es={es} pantalla="Servicio · opciones" t={v.nm(s.name)} foto={s.foto ?? op.negocio.foto} cerrar={v.cerrar}
      pie={{ k: E2("Total", "Total"), v: pm ? E2("Pregunta el precio", "Ask for the price") : totalL, cta, al: go, ic: emer || desp ? "warning" : nodom && !op.negocio.telefono ? "pin" : llamar ? "phone" : cotizarSolo ? "image" : pmGo ? "search" : undefined, rojo: emer || desp, off: apagado }}>
      <Precio v={pm ? E2("Pregunta el precio", "Ask for the price") : totalL} s={<>{pm ? <span data-por-llanta="">{E2("Por llanta", "Per tire")}, </span> : null}{enFrase(detalleL(op.rubro, { ...s, dur: dur || s.dur }, es).toUpperCase())}</>} />
      {v.nm(s.desc) ? <p className="lc-gris">{v.nm(s.desc)}</p> : null}
      {marcas.length > 0 ? <div className="lcs-g" data-pieza="marcas"><h3>{E2("Sobre este trabajo", "About this job")}</h3><ul className="lcs-tags">{marcas.map((m) => <li key={m}>{m}</li>)}</ul></div> : null}
      {(a.inc?.length || a.no?.length) ? <Caja>{a.inc?.length ? <Puntos L={a.inc.map((z) => v.nm(z))} /> : null}{a.no?.length ? <ul>{a.no.map((z) => <li key={z.es} className="lc-gris"><span>{E2("No incluye: ", "Not included: ")}{v.nm(z)}</span></li>)}</ul> : null}</Caja> : null}
      {nodom ? (
        <div className="lcs-compara" data-pieza="sin-domicilio"><div><b>{E2(`${nom} todavía no puede atender a domicilio`, `${nom} can’t do home service yet`)}</b><small>{op.negocio.direccion ? (op.negocio.telefono ? E2("Llama para preguntar o ve al negocio.", "Call to ask or go to the business.") : E2("Puedes ir al negocio.", "You can go to the business.")) : op.negocio.telefono ? E2("Llama para preguntar.", "Call to ask.") : E2("Vuelve a mirar más adelante.", "Check back later.")}</small></div>
          {op.negocio.direccion && op.negocio.telefono ? <button type="button" className="lc-b2" onClick={() => void abrirComoLlegar({ dir: op.negocio.direccion! })}>{E2("Cómo llegar", "Directions")}</button> : null}</div>
      ) : null}
      {/* AUT-16 · con una cotización el carro ya es el cotizado, y se ve en el paso siguiente */}
      {!llamar && !desp && !pm && !a.walk && !conPre && !(auto && vehM === "no") ? <Mio v={v} sz={!!a.sz} cp={zipM ? zipM : v.cp} /> : null}
      {pm ? (
        <div className="lcs-compara" data-screen-label="Servicio · el precio depende de la medida"><div><b data-pm="">{E2("El precio depende de la medida", "The price depends on the tire size")}</b><small>{E2("Dinos la medida y cuántas llantas. El negocio te responde el precio por llanta ya instalada.", "Tell us the size and how many tires. The business replies with the price per installed tire.")}</small></div>
          {v.gomas && v.tienda ? <button type="button" className="lc-b2" onClick={() => { v.cerrar(); v.tienda?.(); }}>{E2("Ver las de tu medida", "See the ones in your size")}</button> : null}</div>
      ) : null}
      {groups.map((g, gi) => <Elegir key={gi} t={g.title} nombre={`g${gi}`} s={<>{g.meta}. <b>{g.done ? E2("Listo", "Done") : E2("Obligatorio", "Required")}</b></>} L={g.opts.map((o, k) => ({ id: String(k), t: o.label, d: o.price, on: o.selected, al: () => g.onToggle(k) }))} />)}
      {extras.length > 0 && !llamar && !desp ? <Elegir t="Extras" nombre="extras" varios s={E2("Opcional", "Optional")} L={extras.map((x, i) => ({ id: String(i), t: `${v.nm(x.n)}${x.m ? `, +${x.m} min` : ""}`, d: `+${dinero(x.p)}`, on: q.adds.includes(i), al: () => up({ adds: q.adds.includes(i) ? q.adds.filter((z) => z !== i) : [...q.adds, i] }) }))} /> : null}
      {!conPre && admitePq(op.rubro, s.k, { cta: s.cta }) && op.can && !op.cotOff && !op.solOff.pq ? compara("Servicio · presupuesto a hasta 3", E2("¿Quieres comparar?", "Want to compare?"),
        auto ? E2("Manda lo mismo a hasta 3 talleres y compara precio, qué incluye y cuánto tardan, en la app.", "Send the same request to up to 3 shops and compare price, what is included and how long it takes, in the app.") : E2("Manda la misma solicitud a hasta 3 negocios y compara los presupuestos en la app.", "Send the same request to up to 3 businesses and compare estimates in the app."),
        E2("Pedir a hasta 3", "Ask up to 3"), () => router.push(`/n/${op.negocio.id}/presupuestos?s=${s.id}`)) : null}
      {auto && admitePz({ cta: s.cta }) && op.can && !op.cotOff && !op.solOff.pz ? compara("Servicio · preguntar por una pieza", E2("¿Buscas una pieza?", "Looking for a part?"),
        E2("Pregunta por tu vehículo a hasta 3 negocios de piezas. Te dicen si la tienen, el precio y la garantía, y la apartas.", "Ask up to 3 parts businesses about your vehicle. They tell you if they have it, the price and the warranty, and you hold it."),
        E2("Preguntar por una pieza", "Ask about a part"), () => router.push(`/n/${op.negocio.id}/pieza?s=${s.id}`)) : null}
      {(PRE_K[op.rubro] ?? []).includes(s.k) && op.can && !op.cotOff && !cotizarSolo && !conPre && !nodom ? compara("Servicio · pre-estimado", E2("¿No sabes cuánto va a salir?", "Not sure what it will cost?"), // la misma lista de la regla común del servidor (puedePre)
        E2(`Manda fotos y ${nom} te da un rango antes de reservar. No te compromete.`, `Send photos and ${nom} gives you a range before you book. No commitment.`), E2("Pedir pre-estimado", "Ask for a pre-estimate"), () => router.push(`/n/${op.negocio.id}/preestimado?s=${s.id}`)) : null}
      {depT && !llamar ? <Aviso ic="lock" t={depT} tono="aviso" /> : null}
    </HojaSvc>
  );
}

/* El formulario del vehículo: lo mismo que se pide hoy (marca, modelo, año, millaje, tipo, gomas, y placa y VIN si el negocio los usa). */
function FormVehiculoL({ es, f, setF, vin, errC, setErrC }: PropsFormVeh) {
  const { E2, M, anios, viejos, antes, setAntes, viejo, sugerida, miMal, gomaDice, setEscribe, gomaT } = useFormVehiculo(es, f), otraMk = !!f.mk && !TOPV.includes(f.mk);
  return <>
    <Pildoras t={E2("Marca", "Make")} L={[...TOPV.map((k) => ({ l: mkName(k, es), on: f.mk === k, al: () => setF({ ...f, mk: k, model: "", other: "", tire: "", mkOpen: false }) })), { l: otraMk ? mkName(f.mk, es) : E2("Otra marca", "Other make"), on: otraMk, al: () => setF({ ...f, mkOpen: !f.mkOpen }) }]} />
    {f.mkOpen ? <div className="lcs-campo"><select className="lcs-in" aria-label={E2("Marca", "Make")} value={f.mk} onChange={(e) => setF({ ...f, mk: e.target.value, model: "", other: "", tire: "", mkOpen: false })}><option value="">{E2("Escoge la marca", "Pick the make")}</option>{MARCAS.filter((m) => !TOPV.includes(m[0])).map(([k, l]) => <option key={k} value={k}>{k === "otra" ? E2("Otra marca", "Other make") : l}</option>)}</select></div> : null}
    {M ? <Pildoras t={E2("Modelo", "Model")} L={[...M.map(([n, sz]) => ({ l: n, on: f.model === n, al: () => setF({ ...f, model: n, sz, tire: f.model === n ? f.tire : "" }) })), ...(f.model && !M.some((m) => m[0] === f.model) ? [{ l: f.model, on: true, al: () => setF({ ...f, model: f.model }) }] : [])]} />
      : f.mk ? <CampoLf l={f.mk === "otra" ? E2("Marca y modelo", "Make and model") : E2("Modelo", "Model")} value={f.other} onChange={(e) => setF({ ...f, other: e.target.value.slice(0, 40) })} placeholder={f.mk === "otra" ? E2("Ej.: Suzuki Grand Vitara", "E.g. Suzuki Grand Vitara") : E2("Escríbelo", "Type it")} /> : null}
    <Pildoras t={E2("Año", "Year")} L={[...anios.map((y) => ({ l: String(y), on: f.y === y, al: () => { setAntes(false); setF({ ...f, y }); } })), { l: viejo ? String(f.y) : E2("Más antiguo", "Older"), on: viejo, al: () => setAntes(!antes) }]} />
    {antes ? <div className="lcs-campo"><select className="lcs-in" aria-label={E2("Año, antes de 2000", "Year, before 2000")} value={viejo ? String(f.y) : ""} onChange={(e) => { setAntes(false); setF({ ...f, y: e.target.value ? Number(e.target.value) : f.y }); }}><option value="">{E2("Escoge el año", "Pick the year")}</option>{viejos.map((y) => <option key={y} value={y}>{y}</option>)}</select></div> : null}
    <CampoLf l={E2("Millaje (si quieres)", "Mileage (optional)")} inputMode="numeric" value={f.mi} error={miMal} onChange={(e) => setF({ ...f, mi: tecleo(e.target.value).slice(0, 12) })} placeholder={E2("Ej.: 84200", "E.g. 84200")} />
    <Pildoras t={E2("Tipo", "Type")} L={(["c", "s", "v", "m", "d", "r", "t"] as const).map((k) => ({ l: SZ(es)[k]!, on: f.sz === k, al: () => setF({ ...f, sz: k }) }))} />
    <CampoLf l={E2("Medida de las gomas (si quieres)", "Tire size (optional)")} value={f.tire} onFocus={() => setEscribe(true)} onBlur={() => setEscribe(false)} onChange={(e) => setF({ ...f, tire: e.target.value.toUpperCase().slice(0, 20) })} placeholder={E2("Ej.: 225/65R17", "E.g. 225/65R17")} error={gomaDice ? gomaT : null} ayuda={gomaDice ? undefined : gomaT} />
    {sugerida && !f.tire ? <button type="button" className="lc-b2" onClick={() => setF({ ...f, tire: sugerida })}>{E2(`Usar ${sugerida}`, `Use ${sugerida}`)}</button> : null}
    {vin ? <><CampoLf l={E2("Placa (si quieres)", "Plate (optional)")} value={f.placa} error={errC.placa} onChange={(e) => { setErrC({ ...errC, placa: undefined }); setF({ ...f, placa: e.target.value.toUpperCase().replace(/[^A-Z0-9 -]/g, "").slice(0, 12) }); }} placeholder={E2("Ej.: ABC1234", "E.g. ABC1234")} />
      <CampoLf l={E2("VIN, 17 letras y números (si quieres)", "VIN, 17 characters (optional)")} value={f.vin} error={errC.vin} onChange={(e) => { setErrC({ ...errC, vin: undefined }); setF({ ...f, vin: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17) }); }} placeholder="1HGCM82633A004352" ayuda={E2("Con la placa o el VIN, el taller da con la pieza exacta.", "With the plate or VIN, the shop finds the exact part.")} /></> : null}
  </>;
}
/* «Tu vehículo» (vhs): la lista de la cuenta o el formulario de siempre (el mismo de Mi cuenta). */
export function HojaVehiculoL({ v, vin = false }: { v: Of; vin?: boolean }) {
  const { E2, es } = v;
  const [modo, setModo] = useState<"list" | "form">(v.vehs.length ? "list" : "form");
  const [f, setF] = useState<FormVeh>(formVacio());
  const [err, setErr] = useState(""), [errC, setErrC] = useState<ErrVeh>({}), [busy, setBusy] = useState(false);
  if (v.sheet !== "veh") return null;
  const can = formListo(f);
  const guardar = async () => { if (!can || busy) return; setBusy(true); setErr(""); setErrC({});
    const r = await vehiculoGuardar(datosDe(f, vin)).catch(() => null); setBusy(false);
    if (r?.ok) { v.setVehs(r.lista); v.setSheet(null); } else if (r && !r.ok) {
      const m = es ? r.msg.es : r.msg.en;
      const campo = campoDelError(r.msg.es, vin);
      if (campo) setErrC({ [campo]: m }); else setErr(m);
    } else setErr(E2("No se pudo guardar.", "Could not save.")); };
  const elegir = async (id: string) => { setErr(""); const r = await vehiculoElegir(id).catch(() => null); if (r?.ok) v.setVehs(r.lista); else setErr(r ? (es ? r.msg.es : r.msg.en) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); };
  const lista = modo === "list" && v.vehs.length > 0;
  return (
    <HojaSvc es={es} pantalla="Mi vehículo" t={E2("Tu vehículo", "Your vehicle")} cerrar={() => v.setSheet(null)}
      pie={lista ? { cta: E2("Listo", "Done"), al: () => v.setSheet(null) } : { cta: busy ? E2("Guardando…", "Saving…") : E2("Guardar vehículo", "Save vehicle"), al: () => void guardar(), off: !can || busy, falta: can ? undefined : faltaVeh(es, f) }}>
      <p className="lc-gris">{E2("Los talleres lo usan para el precio, el estimado y la garantía.", "Shops use it for the price, the estimate and the warranty.")}</p>
      {err ? <div role="alert" ref={verAviso} className="lcn-err">{err}</div> : null}
      {lista ? (<>
        <Elegir t={E2("Tus vehículos", "Your vehicles")} nombre="veh" L={v.vehs.map((x) => ({ id: x.id, t: vehName(x, es), s: `${datosCarro(x, es)}. ${E2("En tu cuenta", "In your account")}`, on: v.veh?.id === x.id, al: () => { if (v.veh?.id !== x.id) void elegir(x.id); } }))} />
        <button type="button" className="lc-b2" onClick={() => setModo("form")}>{E2("Agregar otro vehículo", "Add another vehicle")}</button>
      </>) : (<>
        {v.vehs.length > 0 ? <button type="button" className="lc-lnk" onClick={() => setModo("list")}>{E2("Tus vehículos", "Your vehicles")}</button> : null}
        <FormVehiculoL es={es} f={f} setF={setF} vin={vin} errC={errC} setErrC={setErrC} />
        <small>{E2("Se guarda en tu cuenta. El precio, el estimado y la garantía van con tu vehículo.", "Saved to your account. The price, estimate and warranty go with your vehicle.")}</small>
      </>)}
    </HojaSvc>
  );
}

/* «Tu casa» (hcs). */
export function HojaCasaL({ v }: { v: Of }) {
  const { E2, es } = v;
  const [modo, setModo] = useState<"list" | "form">(v.casas.length ? "list" : "form");
  const [f, setF] = useState<Record<string, string>>({ address: v.op.dirs[0]?.id ?? "" });
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  if (v.sheet !== "casa") return null;
  const ch = (key: string, L: [string, string][]) => L.map(([k, l]) => ({ l, on: f[key] === k, al: () => setF({ ...f, [key]: f[key] === k ? "" : k }) }));
  const nums = (key: string, L: string[]) => ch(key, L.map((x) => [x, x] as [string, string]));
  const can = !!(f.address && f.kind && f.tenure);
  const guardar = async () => { if (!can || busy) return; setBusy(true); setErr("");
    const r = await casaGuardar(v.op.negocio.id, { address: f.address!, kind: f.kind!, tenure: f.tenure!, beds: f.beds ? Number(f.beds.replace("+", "")) : null, baths: f.baths ? Number(f.baths.replace("+", "")) : null, sqft: f.sqft?.trim() ? enteroDe(f.sqft) : null,
      year: f.year || null, pets: f.pets || null, heat: f.heat || null, heatAge: f.heatAge || null, wh: f.wh || null, whAge: f.whAge || null, access: f.access || null }).catch(() => null); setBusy(false);
    if (r?.ok) { v.setCasas(r.lista); v.setSheet(null); } else setErr(r && !r.ok ? (es ? r.msg.es : r.msg.en) : E2("No se pudo guardar.", "Could not save.")); };
  const elegir = async (id: string) => { setErr(""); const r = await casaElegir(v.op.negocio.id, id).catch(() => null); if (r?.ok) v.setCasas(r.lista); else setErr(r ? (es ? r.msg.es : r.msg.en) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); };
  const lista = modo === "list" && v.casas.length > 0, volver = encodeURIComponent(typeof location !== "undefined" ? location.pathname + location.search : "/"), malo = malEscrito((x, y) => dosIdiomas(es, x, y), f.sqft, leerEntero);
  return (
    <HojaSvc es={es} pantalla="Mi casa" t={E2("Tu casa", "Your home")} cerrar={() => v.setSheet(null)}
      pie={lista ? { cta: E2("Listo", "Done"), al: () => v.setSheet(null) } : { cta: busy ? E2("Guardando…", "Saving…") : E2("Guardar casa", "Save home"), al: () => void guardar(), off: !can || busy, falta: can ? undefined : faltaDeCasa(es, f.address, f.kind, f.tenure) }}>
      <p className="lc-gris">{E2("Con esto te decimos quién llega hasta ahí y el negocio llega preparado.", "With this we tell you who reaches you and the business comes prepared.")}</p>
      {err ? <div role="alert" ref={verAviso} className="lcn-err">{err}</div> : null}
      {lista ? (<>
        <Elegir t={E2("Tus casas", "Your homes")} nombre="casa" L={v.casas.map((x) => ({ id: x.id, t: x.dir, s: `${enFrase(casaMeta(x, es))}. ${E2("En tu cuenta", "In your account")}`, on: v.casa?.id === x.id, al: () => { if (v.casa?.id !== x.id) void elegir(x.id); } }))} />
        <button type="button" className="lc-b2" onClick={() => setModo("form")}>{E2("Agregar otra casa", "Add another home")}</button>
      </>) : (<>
        {v.casas.length > 0 ? <button type="button" className="lc-lnk" onClick={() => setModo("list")}>{E2("Tus casas", "Your homes")}</button> : null}
        <div className="lcs-campo"><b>{E2("Dirección", "Address")}</b>
          {v.op.dirs.length ? <select className="lcs-in" aria-label={E2("Dirección", "Address")} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })}>{v.op.dirs.map((d) => <option key={d.id} value={d.id}>{d.t}</option>)}</select> : null}
          <a className="lc-lnk" href={`/cuenta/direcciones/nueva?volver=${volver}`}>{v.op.dirs.length ? E2("Otra dirección", "Another address") : E2("Agrega tu dirección", "Add your address")}</a></div>
        <Pildoras t={E2("Tipo", "Type")} L={ch("kind", TIPO(es))} />
        <Pildoras t={E2("¿Eres dueño?", "Do you own it?")} L={ch("tenure", OWN(es))} ayuda={f.tenure === "inq" ? E2("Para arreglos necesitas el permiso de tu landlord. Te lo pedimos en el Booking; algunos negocios solo trabajan con dueños.", "For repairs you need your landlord’s permission. We ask for it when you book; some businesses only work with owners.") : undefined} />
        <Pildoras t={E2("Cuartos", "Bedrooms")} L={nums("beds", ["1", "2", "3", "4", "5+"])} />
        <Pildoras t={E2("Baños", "Bathrooms")} L={nums("baths", ["1", "1.5", "2", "3+"])} />
        <div className="lcs-campo"><b>{E2("Pies² (opcional)", "Sq ft (optional)")}</b><input className="lcs-in" aria-label={E2("Pies cuadrados", "Square feet")} inputMode="numeric" value={f.sqft ?? ""} onChange={(e) => setF({ ...f, sqft: tecleo(e.target.value) })} placeholder={E2("Ej.: 1400", "E.g. 1400")} />{malo ? <div role="alert" className="lcn-err">{malo}</div> : null}</div>
        <Pildoras t={E2("Año de la casa", "Year built")} L={ch("year", YR(es))} ayuda={f.year === "pre50" || f.year === "50" ? E2("Casas de antes de 1978 pueden tener pintura con plomo: el negocio lo tiene en cuenta al lijar o romper paredes.", "Homes built before 1978 may have lead paint: the business accounts for it when sanding or opening walls.") : undefined} />
        <Pildoras t={E2("Mascotas", "Pets")} L={ch("pets", PETS(es))} />
        <Pildoras t={E2("Calefacción", "Heating")} L={ch("heat", HEAT(es))} />
        <Pildoras t={E2("Edad de la calefacción", "Heating age")} L={ch("heatAge", AGE(es))} />
        <Pildoras t={E2("Calentador de agua", "Water heater")} L={ch("wh", WH(es))} />
        <Pildoras t={E2("Edad del calentador", "Water heater age")} L={ch("whAge", AGE(es))} />
        <div className="lcs-campo"><b>{E2("Dónde estacionar y cómo entrar (opcional)", "Parking and access (optional)")}</b><input className="lcs-in" aria-label={E2("Cómo entrar", "Access")} value={f.access ?? ""} onChange={(e) => setF({ ...f, access: e.target.value.slice(0, 120) })} placeholder={E2("Ej.: entrada al lado, timbre no sirve", "E.g. side driveway, doorbell broken")} /></div>
        <small>{E2("Se guarda en tu cuenta. La dirección exacta solo la ve el negocio que confirma tu visita.", "Saved to your account. Only the business that confirms your visit sees the exact address.")}</small>
      </>)}
    </HojaSvc>
  );
}
