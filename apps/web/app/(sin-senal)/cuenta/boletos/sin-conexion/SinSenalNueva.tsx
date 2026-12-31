"use client";
/* 30 dic (MF) · Los boletos sin señal, en la app nueva: la misma tarjeta de Mis boletos. Qué hay guardado y quién lo puede leer lo decide BoletosSinSenal.tsx.
   Se importa directo (no aparte): sin señal no hay de dónde bajar otro archivo. */
import "@tolatino/ui/limpio-eventos.css";
import "@tolatino/ui/limpio-boletos.css";
import * as UI from "@tolatino/ui";
import { Ic, SinFoto } from "@tolatino/ui/limpio-cliente";
import { Pildora, Vacio } from "@tolatino/ui/limpio-mas";
import type { ComponentType } from "react";
import { enFrase } from "@/app/(app)/eventos/limpio/frase";
import { matrizDe, type BoletoGuardado } from "@/lib/boletos-sin-conexion";
import { dosIdiomas } from "@/lib/dos-idiomas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const QrCode = (UI as unknown as Record<"QrCode", ComponentType<any>>).QrCode;
type P = { es: boolean; L: BoletoGuardado[]; b: BoletoGuardado | null; setSel: (c: string | null) => void; grande: boolean; setGrande: (v: boolean) => void; probar: () => void };

export function SinSenalNueva({ es, L, b, setSel, grande, setGrande, probar }: P) {
  const E2 = (x: string, y: string) => dosIdiomas(es, x, y), qr = (x: BoletoGuardado, n: number) => <QrCode matrix={matrizDe(x.filas)} size={n} label={E2(`Código QR del boleto ${x.code}`, `QR code for ticket ${x.code}`)} />;
  return (
    <div data-lc="" data-pantalla="USR-BOLETO-SIN-SENAL"><div className="lc-pag lc-pagr lc-sinsen">
      <p role="status"><Pildora>{E2("Sin conexión", "Offline")}</Pildora></p>
      {b ? <>
        {L.length > 1 ? <button type="button" className="lc-b2 lc-anc" onClick={() => setSel(null)}><Ic n="atras" s={18} />{E2("Tus boletos en este teléfono", "Your tickets on this phone")}</button> : null}
        <h1 className="lc-h2c">{E2("Tu boleto", "Your ticket")}</h1>
        <article className="lc-bolt" data-boleto={b.code}>
          <div className="lc-bolf"><span className="lc-afb" aria-hidden="true"><SinFoto n="cal" s={54} /></span><div className="lc-osc"><h2>{b.titulo}</h2><p>{enFrase(b.cuando)}, {b.lugar}</p></div></div>
          <button type="button" className="lc-bolq" onClick={() => setGrande(true)} aria-label={E2(`Ver grande el código ${b.code}`, `See code ${b.code} big`)}>{qr(b, 208)}</button>
          <p className="lc-bolc"><Pildora>{enFrase(b.estado)}</Pildora><b>{b.nombre || E2("A tu nombre", "In your name")}</b><small>{b.tipo.replace(/\s*·\s*/g, ", ")}</small><small>{E2("Código", "Code")} {b.code}</small></p>
        </article>
        <ul className="lc-regl lc-pun"><li>{E2("Sin señal, el código funciona igual: la puerta lo revisa con la firma.", "Without signal, the code still works: the door checks its signature.")}</li><li>{E2("Toca el código para verlo grande. Sube el brillo.", "Tap the code to see it big. Turn up the brightness.")}</li>
          <li>{E2("El estado es el de la última vez que lo abriste con señal.", "The status is from the last time you opened it with signal.")}</li></ul>
        {grande ? <div role="dialog" aria-modal="true" aria-label={E2("Código QR grande", "Big QR code")}><button type="button" autoFocus className="lc-qrg" onClick={() => setGrande(false)} onKeyDown={(e) => { if (e.key === "Escape") setGrande(false); }}>{qr(b, 300)}<b>{b.titulo}</b><span>{b.code}</span><span>{E2("Sube el brillo. Toca para cerrar.", "Turn up the brightness. Tap to close.")}</span></button></div> : null}
      </> : L.length ? <>
        <h1 className="lc-h2c">{E2("Tus boletos en este teléfono", "Your tickets on this phone")}</h1>
        {L.map((x) => <button key={x.code} type="button" className="lc-ordt" onClick={() => setSel(x.code)}><span className="lc-ordi"><SinFoto n="cal" s={22} /></span><span><b>{x.titulo}</b><small>{enFrase(x.cuando)}</small><small>{x.code}</small></span><span className="lc-b2">{E2("Ver boleto", "See ticket")}</span></button>)}
      </> : <Vacio icono={<Ic n="bol" s={34} />} t={E2("No hay boletos guardados en este teléfono", "No tickets saved on this phone")} d={E2("Abre tu boleto una vez con señal y queda guardado para verlo sin conexión. Si saliste de tu cuenta, se borró.", "Open your ticket once with signal and it is saved to view offline. If you signed out, it was erased.")} b={E2("Probar con señal", "Try with signal")} al={probar} />}
    </div></div>);
}
