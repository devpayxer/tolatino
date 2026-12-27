"use client";
/* 9m · Panel › Tu página › Dirección y mapa: la dirección del negocio como DoorDash (sugerencias reales, «Usar mi ubicación», el pin en la puerta)
   con DireccionCampo y el botón del sistema. El servidor decide el punto (acciones-direccion.ts). Si el equipo de To'Latino corrigió el punto, se
   dice aquí (el dueño ve lo que hizo el admin: triángulo panel ↔ página ↔ admin). */
import { conRed, esFallo } from "@/lib/con-red";
import { refrescar } from "@/lib/nativo/senal";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ComponentType } from "react";
import { DireccionCampo, type ValorDir } from "@/app/_dir/DireccionCampo";
import { direccionGuardar, direccionLeer, radioGuardar, type DirNegocio } from "./acciones-direccion";
import { RADIOS_MI } from "@/lib/radio-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button, Chip } = UI as unknown as Record<"Button" | "Chip", ComponentType<any>>;

export function DireccionPanel({ negocio, es, desk, inicial = null }: { negocio: string; es: boolean; desk: boolean; inicial?: DirNegocio | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), [pend, start] = useTransition();
  const [d, setD] = useState<DirNegocio | null>(null), [v, setV] = useState<ValorDir | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  useEffect(() => {
    let vivo = true;
    // 9n-23 · En la vista del equipo (solo lectura) la dirección ya viene del servidor: la acción de leer exige ser miembro del negocio.
    void (inicial ? Promise.resolve(inicial) : direccionLeer(negocio)).then((x) => {
      if (!vivo || !x) return;
      setD(x);
      setV({ calle: x.calle, zip: x.zip, lugar: null, estado: null, origen: x.lat != null && x.lng != null ? [x.lat, x.lng] : null, pin: null, calidad: null });
    });
    return () => { vivo = false; };
  }, [negocio, inicial]);
  if (!d || !v) return <div style={{ minHeight: 180 }} aria-busy="true" />;
  const guardar = (local = false) => start(async () => {
    setMsg(null);
    const r = await direccionGuardar(negocio, { calle: v.calle, zip: v.zip, pin: v.pin, ...(local ? { local } : {}) }).catch(() => ({ ok: false as const, mensaje: { es: "No se pudo guardar. Revisa tu conexión.", en: "Could not save. Check your connection." } }));
    if (!r.ok) { setMsg({ ok: false, t: es ? r.mensaje.es : r.mensaje.en }); return; }
    setMsg({ ok: true, t: local ? E2("Listo. La dirección de tu local ya sale en tu página.", "Done. Your shop’s address now shows on your page.") : d.casa && !soloDom ? E2("Guardado. Tu dirección exacta sigue sin verse en tu página.", "Saved. Your exact address still doesn’t show on your page.") : soloDom ? E2("Guardado. Desde ese punto medimos hasta dónde llegas.", "Saved. We measure how far you go from that point.") : E2("Guardado. Tu página y el mapa ya muestran este punto.", "Saved. Your page and the map now show this point.") });
    const x = await conRed(() => direccionLeer(negocio)); if (x && !esFallo(x)) { setD(x); setV({ ...v, origen: x.lat != null && x.lng != null ? [x.lat, x.lng] : v.origen, pin: null }); }
    refrescar(router);
  });
  // BEL-4 · Belleza a domicilio: el radio se guarda al tocarlo.
  const radio = (mi: number) => start(async () => {
    setMsg(null);
    const r = await radioGuardar(negocio, mi).catch(() => ({ ok: false as const, mensaje: { es: "No se pudo guardar. Revisa tu conexión.", en: "Could not save. Check your connection." } }));
    if (!r.ok) { setMsg({ ok: false, t: es ? r.mensaje.es : r.mensaje.en }); return; }
    setD((x) => (x?.zona ? { ...x, zona: { ...x.zona, millas: mi } } : x));
    setMsg({ ok: true, t: d.zona?.punto ? E2(`Guardado. Recibes reservas a domicilio hasta ${mi} mi.`, `Saved. You get at-home bookings up to ${mi} mi.`) : E2("Guardado. Falta tu punto: guarda la dirección de donde sales.", "Saved. Your point is missing: save the address you leave from.") });
    refrescar(router);
  });
  const Z = d.zona, soloDom = Z?.modo === "casa";
  return (
    <div data-pantalla="PANEL-DIRECCION" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {Z ? (
        <div data-pieza="radio" style={{ display: "flex", flexDirection: "column", gap: 10, padding: 14, borderRadius: 16, border: "1px solid rgba(11,14,18,.08)", background: "var(--tl-white)" }}>
          <div style={{ font: "700 14px/1.4 Manrope,sans-serif" }}>{E2("Hasta dónde llegas", "How far you go")}</div>
          <div style={{ font: "500 12.5px/1.5 Manrope,sans-serif", color: "rgba(11,14,18,.6)" }}>{E2("Millas desde tu punto. Fuera de ahí no se puede reservar a domicilio. Sin tu punto y tu radio no recibes reservas a domicilio en línea.", "Miles from your point. Outside it, at-home bookings are not possible. Without your point and your radius you get no at-home bookings online.")}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{RADIOS_MI.map((mi) => <Chip key={mi} variant={Z.millas === mi ? "selected" : "filter"} onClick={() => { if (!pend) radio(mi); }}>{`${mi} mi`}</Chip>)}</div>
          {Z.millas != null && !RADIOS_MI.includes(Z.millas) ? <div style={{ font: "600 12.5px/1.5 Manrope,sans-serif" }}>{E2(`Hoy llegas hasta ${Z.millas} mi.`, `Today you go up to ${Z.millas} mi.`)}</div> : null}
        </div>
      ) : null}
      {soloDom ? <div style={{ padding: "12px 14px", borderRadius: 14, background: "rgba(75,55,245,.07)", color: "var(--tl-action-ink)", font: "600 12.5px/1.5 Manrope,sans-serif" }}>{E2("Vas a domicilio: la dirección de donde sales no se publica ni se guarda, solo su punto en el mapa, para medir hasta dónde llegas. En el mapa sale una zona aproximada.", "You go to the client: the address you leave from is not published or stored, only its point on the map, to measure how far you go. The map shows an approximate area.")}</div> : null}
      {d.espera ? <div data-pieza="local-espera" style={{ padding: "12px 14px", borderRadius: 14, background: "rgba(255,176,32,.14)", color: "var(--tl-pro-ink)", font: "600 12.5px/1.5 Manrope,sans-serif" }}>{E2("To'Latino anotó que ahora cocinas en un local. Escribe la dirección de ese local y toca «Es mi local: mostrarla». La verá todo el mundo en tu página; hasta que lo confirmes, tu calle no sale.", "To'Latino noted that you now cook in a commercial space. Enter that shop’s address and tap “It’s my shop: show it”. Everyone will see it on your page; until you confirm, your street stays hidden.")}</div> : null}
      {d.casa && !soloDom && !d.espera ? <div style={{ padding: "12px 14px", borderRadius: 14, background: "rgba(75,55,245,.07)", color: "var(--tl-action-ink)", font: "600 12.5px/1.5 Manrope,sans-serif" }}>{E2("Trabajas desde casa: en tu página sale solo la calle; la dirección exacta la ve quien confirmas.", "You work from home: your page shows only the street; people you confirm see the exact address.")}</div> : null}
      {d.fijadoPorEquipo ? <div data-fijado="1" style={{ padding: "12px 14px", borderRadius: 14, background: "rgba(255,176,32,.14)", color: "var(--tl-pro-ink)", font: "600 12.5px/1.5 Manrope,sans-serif" }}>{E2(`To'Latino corrigió el punto de tu negocio el ${d.fijadoPorEquipo}. Si lo cambias, queda el tuyo.`, `To'Latino corrected your business point on ${d.fijadoPorEquipo}. If you change it, yours stays.`)}</div> : null}
      <DireccionCampo es={es} desk={desk} v={v} onV={setV} centro={d.centro} etiqueta={soloDom ? E2("DE DÓNDE SALES", "WHERE YOU LEAVE FROM") : E2("DIRECCIÓN DEL NEGOCIO", "BUSINESS ADDRESS")} ph="412 N Wyoming St" />
      {msg ? <div role={msg.ok ? "status" : "alert"} style={{ padding: "12px 14px", borderRadius: 14, background: msg.ok ? "rgba(0,229,196,.12)" : "rgba(192,57,43,.08)", color: msg.ok ? "var(--tl-open-text)" : "var(--tl-danger)", font: "600 12.5px/1.5 Manrope,sans-serif" }}>{msg.t}</div> : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{d.espera ? <Button variant="primary" size="md" icon="store" disabled={pend || v.calle.trim().length < 4 || !/^\d{5}$/.test(v.zip)} onClick={() => guardar(true)}>{E2("Es mi local: mostrarla", "It’s my shop: show it")}</Button> : null}<Button variant={d.espera ? "secondary" : "primary"} size="md" icon="check" disabled={pend || v.calle.trim().length < 4 || !/^\d{5}$/.test(v.zip)} onClick={() => guardar()}>{d.espera ? E2("Guardar sin mostrarla", "Save without showing it") : E2("Guardar dirección", "Save address")}</Button></div>
    </div>
  );
}
