"use client";
/* 30 dic (MG) · Pedir un evento privado con el diseño nuevo: qué celebran y cuántos, cuándo, y el menú con su presupuesto. Como Peerspace y OpenTable (private dining). Todo sale de usePedirEvp. */
import { AvisoLf, CampoLf, CantidadLf, DiasLf, FilaLf, HorasLf, OpcionLf, PildoraLf } from "@tolatino/ui/limpio-formas";
import { AREAS_EVP, OCASIONES, PRESUPUESTOS, dinero, horaL } from "@/lib/evento-privado-comun";
import { enFrase } from "../limpio/Comun";
import { Flujo, ResumenL, Tramo } from "../limpio/Flujo";
import { diaCorto, TURNOS, usePedirEvp, type PropsPedirEvp } from "./PedirEvp";

export function PedirEvpL(pr: PropsPedirEvp) {
  const v = usePedirEvp(pr), { x, es, E2, a, p } = v, B = v.B, atras = () => v.router.push(`/n/${x.negocio.id}?tab=rsv`), area = (k: string) => (es ? AREAS_EVP[k]?.es : AREAS_EVP[k]?.en) ?? k;
  const lleno = v.llenoT ? <AvisoLf tono="av" t={v.llenoT} /> : null;
  const s1 = <><Tramo t={E2("¿Qué celebran?", "What are you celebrating?")}><div className="lf-pils">{OCASIONES(es).map(([k, l]) => <PildoraLf key={k} on={v.occ === k} onClick={() => { v.setOcc(k); v.setError(null); }}>{l}</PildoraLf>)}</div></Tramo>
    <Tramo t={E2("¿Cuántos son?", "How many guests?")}><div className="lcf-cta"><span><b>{p} {E2("personas", "guests")}</b><small>{E2(`Desde ${a.minParty} hasta ${a.capacity} personas.`, `From ${a.minParty} to ${a.capacity} guests.`)}</small></span>
      <CantidadLf q={p} menosL={E2("Menos", "Fewer")} masL={E2("Más", "More")} onMenos={() => v.setP(Math.max(a.minParty, p - 1))} onMas={() => v.setP(Math.min(a.capacity, p + 1))} offMenos={p <= a.minParty} offMas={p >= a.capacity} /></div></Tramo>
    <Tramo t={E2("¿Dónde los sientan?", "Where do you sit?")}><div role="radiogroup" aria-label={E2("Dónde los sientan", "Where you sit")}>{v.areas.map((k) => <OpcionLf key={k} tipo="radio" nombre="area" on={v.area === k} onCambio={() => v.setArea(k)} t={area(k)} d={v.areaD(k)} />)}</div></Tramo></>;
  const s2 = <><Tramo t={E2("¿Qué día?", "Which day?")}><DiasLf l={E2("¿Qué día?", "Which day?")} dias={v.dias.map((d) => ({ ...d, dow: enFrase(d.dow) }))} sel={v.lejos ? "" : v.dia} onSel={(id) => { v.setDia(id); v.setError(null); }} />
      <p className="lf-leg">{E2(`Con ${v.diasAntes} días o más para que preparen la comida.`, `At least ${v.diasAntes} days ahead so they can prepare the food.`)}</p><CampoLf l={E2("Otra fecha", "Another date")} type="date" value={v.lejos} min={x.desde} max={x.hasta} onChange={(e) => { if (e.target.value) v.setDia(e.target.value); }} /></Tramo>
    <Tramo t={E2("¿A qué hora?", "What time?")}>{TURNOS(E2).map(([k, L]) => <div key={k}><h3>{k}</h3><HorasLf l={k} horas={L.map((m) => ({ id: String(m), t: horaL(m) }))} sel={v.h != null ? String(v.h) : null} onSel={(m) => { v.setH(Number(m)); v.setError(null); }} /></div>)}</Tramo>
    <Tramo t={E2("¿Cuánto dura?", "How long?")}><div className="lf-pils">{[2, 3, 4].map((n) => <PildoraLf key={n} on={v.dur === n} onClick={() => v.setDur(n)}>{`${n} h`}</PildoraLf>)}</div></Tramo></>;
  const s3 = <><Tramo t={E2("¿Qué van a comer?", "What will you eat?")}><div role="radiogroup" aria-label={E2("Qué van a comer", "What you will eat")}>{a.menus.map((z) => <OpcionLf key={z.k} tipo="radio" nombre="menu" on={v.menu === z.k} onCambio={() => v.setMenu(z.k)} t={es ? z.es : z.en || z.es}
      d={<>{es ? z.des : z.desEn || z.des}{z.cents != null ? <span className="lcf-l">{E2(`Desde ${dinero(z.cents)} por persona`, `From ${dinero(z.cents)} per person`)}</span> : null}</>} />)}</div></Tramo>
    <Tramo t={E2("Presupuesto por persona", "Budget per person")}><div className="lf-pils">{PRESUPUESTOS(es).map(([k, l]) => <PildoraLf key={k} on={v.bud === k} onClick={() => v.setBud(k)}>{l}</PildoraLf>)}</div></Tramo>
    {a.extras.length ? <Tramo t={E2("También necesitan", "You also need")}>{a.extras.map((z) => <OpcionLf key={z.k} tipo="checkbox" caja on={v.ext.includes(z.k)} onCambio={() => v.setExt(v.ext.includes(z.k) ? v.ext.filter((y) => y !== z.k) : [...v.ext, z.k])} t={es ? z.es : z.en || z.es} d={v.precioExt(z.cents)} />)}</Tramo> : null}
    <CampoLf area l={E2("Algo más, si quieres", "Anything else, if you want")} value={v.nota} onChange={(e) => v.setNota(e.target.value.slice(0, 300))} placeholder={E2("Alergias, sorpresas, a qué hora llega el bizcocho…", "Allergies, surprises, when the cake arrives…")} />
    <AvisoLf tono="ok" t={v.nadaT} /><FilaLf i="yo" t={x.yo ? `${E2("A nombre de ", "Under ")}${x.yo.nombre || E2("tu cuenta", "your account")}` : E2("Entra para enviarla", "Sign in to send it")}
      d={x.yo ? E2(`Teléfono que termina en ${x.yo.tel4}. Te avisamos en tus avisos.`, `Phone ending in ${x.yo.tel4}. We notify you in your notifications.`) : E2("Te mandamos un código por SMS. Lo que llenaste se queda igual.", "We text you a code. What you filled in stays the same.")} /></>;
  const T = [E2("Tu evento", "Your event"), E2("Fecha y hora", "Date and time"), E2("Menú y presupuesto", "Menu and budget")], n = v.paso - 1, off = v.ocupado || v.lleno;
  return <Flujo es={es} pantalla="APP-NEG-EVENTO-PRIVADO" etiqueta="APP-NEG-EVENTO-PRIVADO" titulo={E2("Pide tu evento privado", "Request your private event")} sub={E2(`${B} atiende grupos de ${a.minParty} o más como evento privado. Cuéntales qué necesitas y te mandan una propuesta con el precio total.`, `${B} hosts groups of ${a.minParty} or more as a private event. Tell them what you need and they send a proposal with the full price.`)}
    volver={atras} paso={n} irA={(k) => { v.setPaso(k + 1); v.setError(null); }} error={v.error} pasos={[s1, s2, s3].map((c, i) => ({ t: T[i]!, c: <>{lleno}{c}</> }))} izq={<>{lleno}{s1}{s2}{s3}</>}
    lado={<><FilaLf i="tienda" foto={x.negocio.foto} t={B} d={[x.negocio.ciudad, x.negocio.direccion ?? (x.negocio.alConfirmar ? E2("La dirección se ve al confirmar", "The address shows once confirmed") : "")].filter(Boolean).join(", ")} /><Tramo t={E2("Tu evento", "Your event")}><ResumenL filas={v.resumen.map(([, t], i) => [[E2("Ocasión", "Occasion"), E2("Grupo", "Group"), E2("Cuándo", "When"), E2("Menú", "Menu")][i]!, t])} /></Tramo></>}
    barra={{ k: `${diaCorto(v.dia, es)}${v.h != null ? `, ${horaL(v.h)}` : ""}`, v: `${p} ${E2("personas", "guests")}`, cta: v.paso === 3 ? v.sendL : E2("Continuar", "Continue"), al: v.sigue, off: v.ocupado || (v.paso === 3 && v.lleno) }}
    barraLado={{ cta: v.sendL, al: () => void v.enviar(), off, nota: v.respL }} capas={v.llave.hoja} />;
}
