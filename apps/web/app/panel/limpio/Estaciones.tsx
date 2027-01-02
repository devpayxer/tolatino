"use client";
/* Comida, panel nuevo · Menú › Cocina: las estaciones (crear, renombrar, quitar y repartir los platos) y el tope cada 15 minutos, como en el dibujo de la tanda 2.
   Los límites y sus avisos los decide el servidor (lib/cocina-estaciones.ts, lib/tope-franja.ts). */
import { useState, type FormEvent } from "react";
import { BotonLimpio, CampoLimpio, ChipsLimpios, HojaAparte, IconoLimpio, PanelBloquesLimpio, Trazo } from "@tolatino/ui/limpio";
import type { Ctx } from "../Panel";
import type { Res } from "../acciones";
import { estacionGuardar, estacionPlatos, estacionQuitar, topeFranja } from "../acciones-comida";
import { candadoPro } from "../pro-cta";

type Hoja = { t: "estacion"; id: string | null; n: string } | { t: "tope"; a: string; b: string };
type Mal = { es: string; en: string };

export default function Estaciones({ c }: { c: Ctx }) {
  const { E2, es } = c, k = c.comida!.menu!, [abierta, setAbierta] = useState(""), [quitar, setQuitar] = useState(""), [hoja, setHoja] = useState<Hoja | null>(null), [mal, setMal] = useState<Mal | null>(null);
  const S = k.estaciones, platos = (c.menu?.items ?? []).filter((i) => !k.combos.includes(i.id)), nom = (i: { name: { es: string; en: string } }) => (es ? i.name.es : i.name.en || i.name.es);
  const nombreE = (id: string | undefined) => S.find((e) => e.id === id)?.nombre ?? "General", n = (x: number, a: string, b: string) => `${x} ${x === 1 ? a : b}`;
  // Recién creada, se abre sola para repartirle platos (se sabe cuál por su nombre hasta que llega con su número).
  const esta = (e: { id: string; nombre: string }) => abierta === e.id || abierta === `n:${e.nombre}`;
  const abrir = (h: Hoja) => { setMal(null); setHoja(h); };
  // Lo que el servidor no acepta se dice dentro de la hoja, sin cerrarla.
  const guarda = (hacer: () => Promise<Res>, ok: string, despues: () => void) => {
    let bien = false;
    void c.run(async () => { const r = await hacer(); if (!r.ok) { setMal(r.mensaje); return { ok: true } as Res; } bien = true; setHoja(null); despues(); return r; }, () => (bien ? ok : undefined));
  };
  const envia = (e: FormEvent) => {
    e.preventDefault(); if (!hoja) return;
    if (hoja.t === "estacion") { const nombre = hoja.n.replace(/\s+/g, " ").trim(); guarda(() => estacionGuardar(c.d.id, { id: hoja.id, nombre }), hoja.id ? E2("Guardado", "Saved") : E2("Ahora escoge sus platos", "Now pick its items"), () => { if (!hoja.id) setAbierta(`n:${nombre}`); }); return; }
    // Solo un número entero; lo demás («1,5») no se adivina: va como fuera de rango y el servidor lo dice.
    const num = (t: string) => (t.trim() === "" ? null : /^\d{1,6}$/.test(t.trim()) ? Number(t.trim()) : -1), pedidos = num(hoja.a), de = num(hoja.b);
    guarda(() => topeFranja(c.d.id, { pedidos, platos: de }), pedidos || de ? E2("Tope guardado. Cuenta para los pedidos nuevos", "Limit saved. It counts for new orders") : E2("Sin tope", "No limit"), () => {});
  };
  const t = k.tope?.tope ?? { pedidos: null, platos: null }, hay = !!(t.pedidos || t.platos);
  const topeTexto = !hay ? E2("Sin tope", "No limit") : [t.pedidos ? n(t.pedidos, E2("pedido", "order"), E2("pedidos", "orders")) : "", t.platos ? n(t.platos, E2("plato", "item"), E2("platos", "items")) : ""].filter(Boolean).join(E2(" o ", " or "));
  const cambiaTope = () => { if (hay && !k.pro) { void c.run(() => topeFranja(c.d.id, { pedidos: null, platos: null }), E2("Sin tope", "No limit")); return; } abrir({ t: "tope", a: String(t.pedidos ?? ""), b: String(t.platos ?? "") }); };
  const sueltos = platos.filter((i) => !S.some((e) => e.id === k.mapa[i.id]));
  return (<div className="lm-mc">
    {k.pro ? null : <PanelBloquesLimpio bloques={[candadoPro(c, E2("Esto viene con Pro", "This comes with Pro"), E2("Pantalla por estación y tope cada 15 minutos.", "Station screens and a limit every 15 minutes."))]} atras="" />}
    {k.on && k.pro ? <>
      <div className="lm-cb"><h2 className="lm-st">{E2("Estaciones", "Stations")}</h2><BotonLimpio v="primary" onClick={() => { if (S.length >= 8) { c.toast(E2("Hasta 8 estaciones.", "Up to 8 stations.")); return; } abrir({ t: "estacion", id: null, n: "" }); }}><Trazo d="mas" /> {E2("Agregar", "Add")}</BotonLimpio></div>
      <p className="lm-in">{E2("Cada plato va a una, y cada una ve solo lo suyo. Lo que no tiene estación va a General.", "Each item goes to one, and each one sees only its own. Items without a station go to General.")}</p>
      {S.length ? null : <div className="lm-vac"><IconoLimpio k="menu" n={64} /><b>{E2("Crea tu primera estación", "Create your first station")}</b><p>{E2("Por ejemplo, Fritura o Fríos. Mientras tanto, todo sale junto.", "For example, Fryer or Cold. Until then, everything shows together.")}</p></div>}
      <div>{S.map((e) => { const cuantos = platos.filter((i) => k.mapa[i.id] === e.id).length, v = esta(e); return (
        <div key={e.id}>
          <button type="button" className="lm-ah" aria-expanded={v} onClick={() => { setAbierta(v ? "" : e.id); setQuitar(""); }}><span className="lm-tx"><b>{e.nombre}</b><p>{cuantos ? n(cuantos, E2("plato", "item"), E2("platos", "items")) : E2("Sin platos todavía", "No items yet")}</p></span><Trazo d="abajo" n={20} /></button>
          {v ? <div className="lm-ab">
            <p className="lm-in">{E2("Toca los platos que salen de aquí.", "Tap the items made here.")}</p>
            <ChipsLimpios items={platos.map((i) => { const d = k.mapa[i.id], on = d === e.id; return { k: i.id, l: d && !on && S.some((z) => z.id === d) ? `${nom(i)}, ${E2("en", "in")} ${nombreE(d)}` : nom(i), on, onClick: () => { if (!c.pending) void c.run(() => estacionPlatos(c.d.id, [i.id], on ? null : e.id)); } }; })} />
            {quitar === e.id ? <>
              <div className="lm-nt" data-t="warn"><span>{cuantos ? E2(`¿Quitar ${e.nombre}? ${cuantos === 1 ? "Su plato pasa" : `Sus ${cuantos} platos pasan`} a General.`, `Remove ${e.nombre}? ${cuantos === 1 ? "Its item moves" : `Its ${cuantos} items move`} to General.`) : E2(`¿Quitar ${e.nombre}?`, `Remove ${e.nombre}?`)}</span></div>
              <div className="lm-acts"><BotonLimpio onClick={() => setQuitar("")}>{E2("Volver", "Back")}</BotonLimpio><BotonLimpio v="danger" disabled={c.pending} onClick={() => { void c.run(() => estacionQuitar(c.d.id, e.id), E2(`Quitaste ${e.nombre}`, `${e.nombre} removed`), () => { setAbierta(""); setQuitar(""); }); }}>{E2("Quitar", "Remove")}</BotonLimpio></div>
            </> : <div className="lm-lks"><button type="button" className="lm-lk" onClick={() => abrir({ t: "estacion", id: e.id, n: e.nombre })}>{E2("Cambiar el nombre", "Rename")}</button><button type="button" className="lm-lk" data-rojo="" onClick={() => setQuitar(e.id)}>{E2("Quitar estación", "Remove station")}</button></div>}
          </div> : null}
        </div>); })}</div>
      {S.length ? <div className="lm-es"><span className="lm-tx"><b>General</b><p>{sueltos.length ? (sueltos.length < 4 ? sueltos.map(nom).join(", ") : n(sueltos.length, E2("plato", "item"), E2("platos", "items"))) : E2("Todos tus platos tienen estación", "All your items have a station")}</p></span></div> : null}
    </> : null}
    {k.tope?.on && (k.pro || hay) ? <>
      <h2 className="lm-st">{E2("Tope cada 15 minutos", "Limit every 15 minutes")}</h2>
      <p className="lm-in">{E2("Lo que saca tu cocina en ese rato. Cuando se llena, tu cliente ve la primera hora con sitio antes de pagar.", "What your kitchen can make in that time. When it’s full, your customer sees the first open time before paying.")}</p>
      <div className="lm-es"><span className="lm-tx"><b>{topeTexto}</b><p>{E2("Lo que ya aceptaste no se mueve.", "Orders you already accepted don’t move.")}</p></span><BotonLimpio disabled={c.pending} onClick={cambiaTope}>{!hay ? E2("Poner tope", "Set limit") : k.pro ? E2("Cambiar", "Change") : E2("Quitar", "Remove")}</BotonLimpio></div>
    </> : null}
    {hoja ? (() => { const titulo = hoja.t === "tope" ? E2("Tope cada 15 minutos", "Limit every 15 minutes") : hoja.id ? E2("Cambiar el nombre", "Rename") : E2("Nueva estación", "New station"); return (
      <HojaAparte l={titulo} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setHoja(null)}>
        <h1 className="lm-h1">{titulo}</h1>
        <form onSubmit={envia} noValidate style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {hoja.t === "tope" ? <>
            <p className="lm-in">{E2("Puedes poner uno o los dos. Con los dos, cuenta el que se llene primero. Vacío es sin tope.", "Set one or both. With both, whichever fills first counts. Empty means no limit.")}</p>
            <CampoLimpio l={E2("Pedidos", "Orders")} inputMode="numeric" placeholder={E2("Sin tope", "No limit")} value={hoja.a} onChange={(e) => { setMal(null); setHoja({ ...hoja, a: e.target.value }); }} />
            <CampoLimpio l={E2("Platos", "Items")} inputMode="numeric" placeholder={E2("Sin tope", "No limit")} value={hoja.b} onChange={(e) => { setMal(null); setHoja({ ...hoja, b: e.target.value }); }} />
          </> : <CampoLimpio l={E2("Nombre", "Name")} placeholder={E2("Plancha", "Grill")} value={hoja.n} onChange={(e) => { setMal(null); setHoja({ ...hoja, n: e.target.value }); }} />}
          {mal ? <p className="lm-mal" role="alert">{es ? mal.es : mal.en}</p> : null}
          <BotonLimpio v="primary" grande disabled={c.pending} type="submit">{E2("Guardar", "Save")}</BotonLimpio>
        </form>
      </HojaAparte>); })() : null}
  </div>);
}
