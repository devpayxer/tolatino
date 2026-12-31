"use client";
/* 31 dic (MJ) · Las dos hojas de la cabecera, del modelo aprobado: «Idioma» y el menú de tu cuenta (tus negocios, las puertas de Mi cuenta, el idioma y cerrar sesión). Cada una se baja al tocarla. */
import "@tolatino/ui/limpio-ciudad.css";
import { Hoja, Ic, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { NegocioMenu } from "@/lib/panel";
import { useSalir } from "../cuenta/useSalir";

export function IdiomaNuevo({ es, onCambia, onClose }: { es: boolean; onCambia: () => void; onClose: () => void }) {
  return <Hoja t={dosIdiomas(es, "Idioma", "Language")} cerrarL={dosIdiomas(es, "Cerrar", "Close")} onCerrar={onClose} data-hoja="idioma">{([[true, "Español"], [false, "English"]] as const).map(([k, l]) => (
    <button key={l} type="button" lang={k ? "es" : "en"} className="lc-fila" aria-pressed={es === k} onClick={() => { onClose(); if (es !== k) onCambia(); }}><span><b>{l}</b></span><span className="lc-punto" data-si={es === k ? "" : undefined} aria-hidden="true" /></button>))}</Hoja>;
}

type Pregunta = { title: string; sub?: string; yes: string; onYes: () => void };
export function MenuNuevo({ es, nombre, negocios, onIdioma, onClose }: { es: boolean; nombre: string; negocios: NegocioMenu[]; onIdioma: () => void; onClose: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), [p, setP] = useState<Pregunta | null>(null), [aviso, setAviso] = useState("");
  const salir = useSalir(es, { toast: setAviso, setHoja: setP as never }), ir = (h: string) => () => { onClose(); router.push(h); };
  const cerrarL = E2("Cerrar", "Close");
  if (p) return <Hoja t={p.title} cerrarL={cerrarL} onCerrar={() => setP(null)} data-hoja="menu" pie={<><button type="button" className="lc-b2" onClick={() => setP(null)}>{E2("Volver", "Back")}</button><button type="button" className="lc-gde" onClick={() => p.onYes()}>{p.yes}</button></>}>{p.sub ? <p>{p.sub}</p> : null}{aviso ? <p role="alert" className="lc-mal">{aviso}</p> : null}</Hoja>;
  const fila = (k: string, i: TrazoLc, t: string, f: () => void, s?: string) => <button key={k} type="button" className="lc-fila" onClick={f}><span className="lc-cir"><Ic n={i} /></span><span><b>{t}</b>{s ? <small>{s}</small> : null}</span><Ic n="sig" s={20} /></button>;
  const F: [TrazoLc, string, string][] = [["yo", E2("Mi cuenta", "My account"), "/cuenta"], ["bolsa", E2("Pedidos", "Orders"), "/cuenta/pedidos"], ["cal", E2("Citas y reservas", "Appointments and bookings"), "/cuenta/citas"], ["cor", E2("Guardados", "Saved"), "/cuenta/guardados"],
    ["env", E2("Mensajes", "Messages"), "/cuenta/mensajes"], ["filtro", E2("Ajustes", "Settings"), "/cuenta/ajustes"], ["camp", E2("Avisos", "Notifications"), "/avisos"]];
  return (
    <Hoja t={nombre || E2("Tu cuenta", "Your account")} cerrarL={cerrarL} onCerrar={onClose} data-hoja="menu">
      {negocios.map((n) => fila(n.id, "tienda", n.dueno ? E2("Abrir mi panel", "Open my dashboard") : E2("Abrir el panel", "Open the dashboard"), ir(`/panel/${n.id}`), n.name))}
      {negocios.some((n) => n.dueno) ? null : fila("publica", "tienda", E2("Publicar mi negocio", "List my business"), ir("/publica"))}
      {F.map(([i, t, h]) => fila(h, i, t, ir(h)))}
      {fila("idioma", "lista", E2("Idioma: español", "Language: English"), onIdioma)}
      <button type="button" className="lc-b2 lc-salir" onClick={() => setP({ title: E2("¿Cerrar sesión?", "Sign out?"), sub: E2("Para volver a entrar te pedimos tu teléfono.", "To sign back in we ask for your phone."), yes: E2("Cerrar sesión", "Sign out"), onYes: () => void salir() })}>{E2("Cerrar sesión", "Sign out")}</button>
    </Hoja>);
}
