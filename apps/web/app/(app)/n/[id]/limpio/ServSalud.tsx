"use client";
/* 30 dic (MG) · Salud en la página nueva: «Tu seguro», las filas con el precio según tu seguro, la hoja del servicio y la de los seguros. El gancho (useSalud), la compatibilidad y las acciones
   son los de Salud.tsx; el servidor decide al pedir la cita. */
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { refrescar } from "@/lib/nativo/senal";
import { alSitio } from "@/lib/salud-tipo";
import { nombreSeguro, precioSalud, sinCostoCon, compat, traeTxt, type SeguroRef } from "@/lib/salud-compat";
import { usd } from "@/lib/dinero-comun";
import type { SvcPub } from "@/lib/salud-publico";
import { verAviso } from "@/lib/ver-aviso";
import { seguroGuardar, seguroUsar } from "../../../cuenta/seguros/acciones";
import { QueTraer } from "../QueTraer";
import { PARA, saDatos, TIPOS, type Sa } from "../Salud";
import { Visitas } from "../Visitas";
import { enFrase } from "./Comun";
import { juntar, Kaj, Lista, PieServ } from "./ExtraServ";
import { Aviso, Caja, Elegir, HojaSvc, Pildoras, PestServicio, Precio, Puntos, Tuyo } from "./PestServicio";

type Seg = Sa["segs"][number];
const lang = (es: boolean, k: string) => ({ es: ["Español", "Spanish"], en: ["English", "English"], pt: ["Português", "Portuguese"], ht: ["Kreyòl", "Haitian Creole"] } as Record<string, [string, string]>)[k]?.[es ? 0 : 1] ?? k;
function TuSeguro({ v, it }: { v: Sa; it?: SvcPub }) {
  const { E2 } = v, s = v.seg, cp = it && s && sinCostoCon(it, v.sp.clinica, s) ? compat(v.sp.clinica, s, v.sp.cat, v.es, true) : v.cp;
  if (!v.conSeg) return null;
  return <Tuyo pantalla="Ficha · Tu seguro" ic="insurance" k={s ? E2("Tu seguro", "Your insurance") : E2("¿Aceptan tu seguro?", "Do they take your insurance?")} t={s ? nombreSeguro(s, v.sp.cat, v.es) : E2("Agrega tu seguro", "Add your insurance")}
    s={s?.last4 ? `••• ${s.last4}` : !s ? E2("Te decimos si lo aceptan y el precio sin seguro.", "We tell you if they take it and the uninsured price.") : ""} estado={cp ? { t: cp.t, tono: cp.ok ? "ok" : "ojo" } : null}
    accion={s ? E2("Cambiar", "Change") : E2("Agregar", "Add")} al={() => v.setSegHoja(true)} />;
}

/* Lo primero del Resumen (SegF): si aceptan tu seguro, cuánto se espera sin cita, qué llevar y el 911. */
export function SeguroDeSalud({ v }: { v: Sa; ir: (tab: string) => void }) {
  const { E2, sp, seg: s, cp, conSeg, nm } = v, cash = sp.clinica.cash, si = !!cp?.ok && !cp.sinSeguro, fila = sp.fila && (sp.fila.on || sp.fila.mio != null) ? sp.fila : null, esp = sp.espera;
  const t = !s || !cp ? E2("Pon tu seguro y te decimos", "Add your insurance and we tell you")
    : cp.sinSeguro ? (!cp.puede ? E2("Aquí no atienden sin seguro", "They do not see uninsured patients here") : cash ? E2(`Sin seguro, la consulta cuesta ${usd(cash)}`, `Without insurance, a visit costs ${usd(cash)}`) : E2("Sin seguro: pregunta el precio", "No insurance: ask the price"))
    : si ? E2(`Sí, aceptan ${nombreSeguro(s, sp.cat, v.es)}`, `Yes, they take ${nombreSeguro(s, sp.cat, v.es)}`) : E2(`No aceptan ${nombreSeguro(s, sp.cat, v.es)}`, `They do not take ${nombreSeguro(s, sp.cat, v.es)}`);
  const ingresos = sp.clinica.escala ? E2("O pagas según tus ingresos", "Or you pay based on income") : "";
  const d = !s || !cp ? (sp.sesion ? E2("Se guarda en tu cuenta", "Saved to your account") : E2("Sin cuenta, solo para esta visita", "Without an account, only for this visit"))
    : cp.sinSeguro ? (cp.puede ? ingresos || (cash ? E2("Es el precio completo", "That is the full price") : "") : "")
    : si ? E2("Pregunta tu copago. Lo pone tu seguro", "Ask about your copay. Your insurance sets it") : !cp.puede ? E2("Y no atienden sin seguro", "And they do not see uninsured patients") : cash ? juntar(E2(`Puedes ir pagando ${usd(cash)} sin seguro`, `You can go and pay ${usd(cash)} uninsured`), ingresos) : E2("Pregunta el precio sin seguro", "Ask the uninsured price");
  /* Lo que no cuesta: con tu seguro si ya lo pusiste; si no, lo que el lugar marcó como gratis con algunos. */
  const libre = sp.servicios.find((x) => (s ? sinCostoCon(x, sp.clinica, s) : x.k === "free" && x.seg.length > 0));
  const grat = libre ? s ? E2(`${nm(libre.name)}: normalmente sin costo con tu seguro, confírmalo antes de ir.`, `${nm(libre.name)}: usually no cost with your insurance, confirm before you go.`) : E2(`${nm(libre.name)}: normalmente sin costo con algunos seguros, confírmalo antes de ir.`, `${nm(libre.name)}: usually no cost with some insurance, confirm before you go.`) : "";
  const conCita = sp.servicios.filter((x) => x.k !== "walk"), trae = conCita.length ? traeTxt(conCita[0]!.trae.filter((k) => conCita.every((x) => x.trae.includes(k))), v.es, false) : []; // solo lo que piden para cualquier cita; lo de cada servicio va en su hoja
  const idi = v.medico && v.tg("medesp") ? E2("El médico habla español", "The doctor speaks Spanish") : "";
  return <div className="lcs-pz"><Kaj t={conSeg ? E2("¿Aceptan tu seguro?", "Do they take your insurance?") : undefined} pantalla="Resumen · tu seguro">
    {conSeg ? <><div className="lcs-seg" data-ok={si ? "" : undefined}><span className="lcn-cir" aria-hidden="true"><Ic n={!s ? "escu" : cp?.ok ? "ok" : "ale"} /></span><p><b>{t}</b>{d ? <small>{d}</small> : null}</p><button type="button" className="lc-b2" onClick={() => v.setSegHoja(true)}>{s ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</button></div>
      {v.insL.length || grat ? <p className="lc-gris">{[v.insL.length ? E2(`Aceptan ${v.insL.join(", ")}.`, `They take ${v.insL.join(", ")}.`) : "", grat].filter(Boolean).join(" ")}</p> : null}</> : null}
    {esp || fila ? <div className="lcs-res" data-screen-label="Resumen · sin cita ahora"><p><b>{fila?.mio != null ? E2(`Tienes el número ${fila.mio}`, `You have number ${fila.mio}`) : esp ? E2(`Sin cita, espera de ${esp.min} min`, `Walk-in, ${esp.min} min wait`) : E2("Aparta tu lugar antes de salir", "Save your spot before you leave")}</b>
      <small>{juntar(fila?.mio != null && esp ? E2(`Sin cita, espera de ${esp.min} min`, `Walk-in, ${esp.min} min wait`) : "", esp ? E2(`Lo dijeron hace ${esp.hace} min`, `Updated ${esp.hace} min ago`) : fila!.mio != null ? E2("Mira cuántos van antes que tú", "See how many are ahead of you") : E2("No es una cita", "It is not an appointment"), esp ? idi : "")}</small></p>
      {fila ? <Link className={fila.mio != null ? "lc-b2" : "lc-b1"} href={`/n/${sp.negocio.id}/fila`} prefetch={false}>{fila.mio != null ? E2("Ver", "See") : E2("Apartar lugar", "Save a spot")}</Link> : null}</div> : null}
    {trae.length ? <><h3>{E2("Qué llevar", "What to bring")}</h3><Lista L={trae} /></> : null}
    <p className="lc-gris lcs-leg">{conSeg ? E2("Si es una emergencia, llama al 911. To’Latino no da consejo médico.", "If it is an emergency, call 911. To’Latino does not give medical advice.") : saDatos(v).ley}</p>
  </Kaj></div>;
}
/* La pestaña: las filas con «Escoger»; al pie, lo que se pregunta antes. Con quién, el seguro, «Llamar» y «Cómo llegar» van en la hoja. */
export function SaTabL({ v, desk }: { v: Sa; desk: boolean }) {
  const { E2, sp, es, nm } = v, pie = saDatos(v);
  const fila = (it: Sa["top"][number]) => { const s = sp.servicios.find((x) => x.id === it.id)!, P = precioSalud(s, sp.clinica, v.seg, es), des = nm(s.desc);
    return { id: it.id, nombre: it.name, precio: it.price, cta: E2("Escoger", "Choose"), al: () => v.abrir(it.id), ...(des ? { desc: juntar(des, [s.k === "walk" ? E2("Sin cita", "Walk-in") : `${s.dur} min`, P.s ? enFrase(P.s).toLowerCase() : ""].filter(Boolean).join(", ")) } : { meta: it.meta }) }; };
  return <PestServicio pantalla={desk ? "Ficha · servicios · desktop" : "Ficha · servicios"} es={es} secs={v.secs.map((s) => ({ title: s.title, items: s.items.map(fila) }))}
    despues={<PieServ es={es} notas={[...v.notes.map(([, t]) => t), pie.ley]} d={pie} />} />;
}

export function SaHojaL({ v }: { v: Sa }) {
  const { sp, E2, es, nm } = v;
  const [con, setCon] = useState<string>("any");
  if (!v.hoja || v.segHoja) return null; // con «Tu seguro» abierta, esta espera debajo
  const s = sp.servicios.find((x) => x.id === v.hoja);
  if (!s) return null;
  const P = precioSalud(s, sp.clinica, v.seg, es), walk = s.k === "walk";
  const docs = sp.gente.filter((p) => !s.who.length || s.who.includes(p.id));
  const habla = (p: { langs: string[] }) => (p.langs.includes("es") ? E2("Habla español", "Speaks Spanish") : sp.h.interp ? E2("Habla inglés, intérprete gratis", "Speaks English, free interpreter") : p.langs.map((l) => lang(es, l)).join(", "));
  const llamar = !walk && (!sp.can || !sp.booking);
  const fila = walk && (sp.fila?.on || sp.fila?.mio != null); // DO-4 · apartar un lugar sin cita
  const cta = fila ? (sp.fila!.mio != null ? E2(`Tu número: ${sp.fila!.mio}`, `Your number: ${sp.fila!.mio}`) : E2("Apartar mi lugar", "Save my spot")) : walk ? E2("Cómo llegar", "Directions") : llamar ? (sp.negocio.telefono ? E2("Llama para tu cita", "Call to book") : E2("Pide tu cita en el local", "Book in person")) : s.k === "tele" ? E2("Escoger hora del video", "Choose video time") : E2("Escoger hora", "Choose a time");
  const go = () => {
    if (fila) return v.router.push(`/n/${sp.negocio.id}/fila?s=${s.id}`);
    if (walk) return v.llegar();
    if (llamar) return v.llamar();
    const q = new URLSearchParams({ s: s.id }); if (con !== "any") q.set("c", con); if (v.seg && v.seg.cuenta) q.set("seg", v.seg.id);
    v.router.push(`/n/${sp.negocio.id}/consulta?${q.toString()}`);
  };
  const pagoT = P.declarado ? E2(`${v.Sitio} dice que normalmente no tiene costo con tu seguro. Confírmalo antes de ir.`, `${v.Sitio} says it usually has no cost with your insurance. Confirm with them before you go.`)
    : P.copago && s.k === "pack" ? E2("Apartas la primera sesión. Pregunta cuánto cubre tu seguro del paquete; se paga en el local, nada en la app.", "You book the first session. Ask how much of the package your insurance covers; it is paid in person, nothing in the app.")
    : P.copago ? E2(`Pregunta tu copago ${alSitio(sp.tipo)} o a tu seguro. Pagas ese día; nada se cobra antes.`, `Ask ${v.sitio} or your insurer about your copay. You pay at the visit; nothing is charged before.`)
    : !sp.clinica.sin && v.cp && !v.cp.puede ? E2("Aquí solo atienden con un seguro que acepten.", "They only see patients with an insurance they take.")
      : s.k === "pack" ? E2("Apartas la primera sesión. El paquete se paga en el local; nada se cobra en la app.", "You book the first session. The package is paid in person; nothing is charged in the app.")
      : s.k === "cotiza" || s.k === "desde" ? E2(`${v.Sitio} te dice el total antes de hacer nada. Nada se cobra en la app.`, `${v.Sitio} gives you the total before doing anything. Nothing is charged in the app.`)
      : E2("Pagas en la cita. Nada se cobra antes.", "You pay at the visit. Nothing is charged before.");
  const k = !v.conSeg ? E2("Precio", "Price") : v.seg && !v.cp?.sinSeguro && v.cp?.ok ? E2("Con tu seguro", "With your insurance") : !sp.clinica.sin ? E2("Precio", "Price") : E2("Sin seguro", "Uninsured");
  return (
    <HojaSvc es={es} pantalla="Servicio · Salud" t={nm(s.name)} foto={s.foto ?? sp.negocio.foto} cerrar={v.cerrar} pie={{ cta, al: go, ic: fila ? "clock" : walk ? "pin" : llamar ? "phone" : "calendar" }}>
      {nm(s.desc) ? <p className="lcs-des">{nm(s.desc)}</p> : null}
      <Precio v={P.l} s={P.s ? enFrase(P.s) : k} />
      {s.k === "free" && s.seg.length > 0 && !s.gratis ? <p>{`${E2(`${v.Sitio} dice que no cuesta con: `, `${v.Sitio} says it costs nothing with: `)}${sp.cat.filter((x) => s.seg.includes(x.key) && sp.clinica.ins.includes(x.key)).map((x) => nm(x.name)).join(", ")}.`}</p> : null}
      {s.no.length > 0 ? <Caja t={E2("Importante", "Important")}><Puntos ok={false} L={s.no.map((z) => nm(z))} /></Caja> : null}
      <Visitas fases={s.fases} conSeguro={v.conSeg} es={es} />
      <QueTraer trae={s.trae} tele={s.k === "tele"} quien={sp.negocio.nombre} mascota={!v.conSeg} es={es} />
      {!walk ? <TuSeguro v={v} it={s} /> : null}
      {!walk && docs.length > 0 ? <Elegir t={E2("¿Con quién?", "With whom?")} nombre="doc" L={[{ id: "any", t: E2("Cualquiera", "Anyone"), s: E2("El primero libre", "First available") }, ...docs.map((p) => ({ id: p.id, t: p.nombre, s: [p.lic ? nm(p.lic) : "", habla(p)].filter(Boolean).join(", ") }))].map((o) => ({ ...o, on: con === o.id, al: () => setCon(o.id) }))} /> : null}
      <Aviso ic="card" t={walk ? (sp.espera ? E2(`Sin cita: llegas y te atienden por orden. Espera ahora ~${sp.espera.min} min.`, `Walk-in: you are seen in order. Wait now ~${sp.espera.min} min.`) : E2("Sin cita: llegas y te atienden por orden.", "Walk-in: you are seen in order.")) : pagoT} />
    </HojaSvc>
  );
}

/* «Tu seguro» (segVals): la lista (en tu cuenta o solo esta visita) o el formulario. */
export function SaSeguroL({ v }: { v: Sa }) {
  const { sp, E2, es } = v;
  const [modo, setModo] = useState<"list" | "form">(v.segs.length && v.segHoja !== "form" ? "list" : "form");
  const [f, setF] = useState({ kind: "", plan: "", num: "", para: "yo" });
  const [err, setErr] = useState(""), [busy, start] = useTransition();
  const viva = useRef(true); useEffect(() => { viva.current = true; return () => { viva.current = false; }; }, []);
  if (!v.segHoja) return null;
  const pubs = sp.cat.filter((c) => c.kind === "pub"), privs = sp.cat.filter((c) => c.kind === "priv");
  const planes = f.kind === "priv" ? privs.map((p) => ({ key: p.key, l: es ? p.name.es : p.name.en })) : (pubs.find((p) => p.key === f.kind)?.plans ?? []).filter((p) => !p.hidden).map((p) => ({ key: p.key, l: es ? p.name.es : p.name.en }));
  const can = !!f.kind && (f.kind === "none" || (f.kind === "priv" ? !!f.plan : !planes.length || !!f.plan));
  const cerrar = () => v.setSegHoja(false);
  const guardar = () => {
    if (!can) return;
    setErr("");
    if (!sp.sesion) { // sin cuenta: solo para esta visita (no se guarda en ningún lado)
      v.setTmp({ id: "tmp", kind: f.kind as SeguroRef["kind"], insurer: f.kind === "priv" ? f.plan : f.kind === "none" ? null : f.kind, plan: f.kind === "priv" || f.kind === "none" ? null : f.plan || null, st: sp.clinica.st, last4: f.num ? f.num.slice(-4).toUpperCase() : null, para: f.para, cuenta: false });
      v.elegir("tmp"); cerrar(); return;
    }
    if (v.cita && f.kind === "none") { v.elegir("none"); cerrar(); return; }
    start(async () => {
      const r = await seguroGuardar({ kind: f.kind, plan: f.plan || null, num: f.num || null, para: f.para, st: sp.clinica.st }).catch(() => null);
      if (!r || !r.ok) { setErr(r && !r.ok ? (es ? r.msg.es : r.msg.en) : E2("No se pudo guardar.", "Could not save.")); return; }
      if (!viva.current) { refrescar(v.router); return; } // cerró la hoja mientras guardaba: queda en su cuenta, pero lo elegido después no se pisa
      if (!v.cita) await seguroUsar(r.id).catch(() => null); // lo que se elige para UNA cita no cambia el principal de la cuenta
      v.elegir(r.id); cerrar(); refrescar(v.router);
    });
  };
  const usar = (x: Seg) => { v.elegir(x.id); if (x.cuenta && !v.cita) start(async () => { setErr(""); const r = await seguroUsar(x.id).catch(() => null); if (!r?.ok) { setErr(r ? E2("No se pudo. Prueba de nuevo.", "Could not do it. Try again.") : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); return; } refrescar(v.router); }); };
  const lista = modo === "list" && v.segs.length > 0;
  const para = (p: string) => { const x = PARA.find((z) => z[0] === p); return x ? (es ? x[1] : x[2]) : ""; };
  return (
    <HojaSvc es={es} pantalla="Tu seguro" t={E2("Tu seguro", "Your insurance")} cerrar={cerrar}
      pie={lista ? { cta: E2("Listo", "Done"), al: cerrar } : { cta: busy ? E2("Guardando…", "Saving…") : E2("Guardar seguro", "Save insurance"), al: guardar, off: !can || busy, falta: can ? undefined : !f.kind ? E2("Falta: tu seguro", "Still needed: your insurance") : f.kind === "priv" ? E2("Falta: la compañía", "Still needed: the company") : E2("Falta: el plan", "Still needed: the plan") }}>
      <p className="lc-gris">{E2("En cada lugar te decimos si lo aceptan. Tu copago lo sabe tu seguro.", "We tell you at every place whether they take it. Your insurer knows your copay.")}</p>
      {err ? <div role="alert" ref={verAviso} className="lcn-err">{err}</div> : null}
      {lista ? (<>
        <Elegir t={E2("Tus seguros", "Your insurance")} nombre="seg" L={v.segs.map((x) => ({ id: x.id, t: nombreSeguro(x, sp.cat, es, sp.clinica.st), s: [x.last4 ? `••• ${x.last4}` : "", para(x.para), x.cuenta ? E2("En tu cuenta", "In your account") : E2("Solo esta visita", "This visit only")].filter(Boolean).join(", "), on: v.cita ? v.sel === x.id || (v.sel === "none" && x.kind === "none") : v.seg?.id === x.id, al: () => usar(x) }))} />
        <button type="button" className="lc-b2" onClick={() => setModo("form")}>{E2("Agregar otro seguro", "Add another insurance")}</button>
      </>) : (<>
        {v.segs.length > 0 ? <button type="button" className="lc-lnk" onClick={() => setModo("list")}>{E2("Tus seguros", "Your insurance")}</button> : null}
        <Pildoras t={E2("Tu seguro", "Your insurance")} L={TIPOS.filter(([k]) => k === "none" || (k === "priv" ? privs.length > 0 : pubs.some((p) => p.key === k))).map(([k, a, b]) => ({ l: es ? a : b, on: f.kind === k, al: () => setF({ ...f, kind: f.kind === k ? "" : k, plan: "" }) }))}
          ayuda={f.kind === "none" ? E2("Cada lugar dice su precio sin seguro. Algunos cobran según tus ingresos o no piden papeles.", "Each place shows its uninsured price. Some charge by income or ask for no papers.") : undefined} />
        {f.kind && f.kind !== "none" && planes.length > 0 ? <Pildoras t={f.kind === "priv" ? E2("Compañía", "Company") : E2("Plan", "Plan")} L={planes.map((p) => ({ l: p.l, on: f.plan === p.key, al: () => setF({ ...f, plan: f.plan === p.key ? "" : p.key }) }))} /> : null}
        {f.kind && f.kind !== "none" ? <div className="lcs-campo"><b>{E2("Número de miembro (opcional)", "Member ID (optional)")}</b><input className="lcs-in" aria-label={E2("Número de miembro", "Member ID")} value={f.num} onChange={(e) => setF({ ...f, num: e.target.value.replace(/[^0-9A-Za-z]/g, "").slice(0, 20) })} placeholder={E2("Está en tu tarjeta", "It is on your card")} />
          <small>{E2("Guardamos solo los últimos 4. Los ve quien confirma tu cita.", "We keep only the last 4. Whoever confirms your visit sees them.")}</small></div> : null}
        <Pildoras t={E2("¿Para quién es?", "Who is it for?")} L={PARA.map(([k, a, b]) => ({ l: es ? a : b, on: f.para === k, al: () => setF({ ...f, para: k }) }))} />
        {!sp.sesion ? <small>{E2("Sin cuenta, lo usamos solo en esta visita. Entra para guardarlo.", "Without an account, we use it only on this visit. Sign in to save it.")}</small> : null}
      </>)}
      <Aviso ic="lock" t={E2("To’Latino no ve tu historial médico. Tu seguro solo se usa para decirte si lo aceptan.", "To’Latino never sees your medical records. Your insurance is only used to tell you if it is accepted.")} />
    </HojaSvc>
  );
}
