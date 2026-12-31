"use client";
/* F-3 (dibujo fogon-cerrado) · La venta que ya cerró o que el negocio canceló: sin compra; seguir al negocio o ver su menú. «Seguir» lo guarda (el corazón de la ficha) y
   apunta el aviso de sus próximas ventas, que es lo que la pantalla promete. */
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { conRed, esFallo } from "@/lib/con-red";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { VentaV } from "@/lib/fogon-cliente";
import { guardarNegocio } from "../../acciones";
import { avisameVenta } from "./acciones";
import { Aviso, Button, Foto, K, Tag, tx } from "./piezas";

const CerradoLimpio = dynamic(() => import("./limpio/Cerrado").then((m) => m.CerradoLimpio));

export function Cerrado({ v, es, desk, limpio, cara = null }: { v: VentaV; es: boolean; desk: boolean; limpio?: boolean; cara?: string | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter();
  const [sigue, setSigue] = useState(v.avisame), [ocupado, setOcupado] = useState(false), [msg, setMsg] = useState<string | null>(null);
  const n = v.negocio.nombre, entrar = () => router.push(`/entrar?volver=${encodeURIComponent(`/venta/${v.enlace}`)}`);
  const seguir = async () => {
    if (ocupado) return;
    setOcupado(true);
    const r = await conRed(async () => {
      if (!sigue) { const g = await guardarNegocio(v.negocio.id, true); if (!g.ok) return { ok: false as const, entrar: !!g.entrar }; }
      return avisameVenta(v.enlace, !sigue);
    }, { repetible: true });
    setOcupado(false);
    if (esFallo(r)) return setMsg(tx(r.msg, es));
    if (!r.ok) { if (r.entrar || ("perfil" in r && r.perfil)) return entrar(); return setMsg("msg" in r ? tx(r.msg, es) : E2("No se pudo. Intenta otra vez.", "It did not work. Try again.")); }
    setSigue(r.si); if (limpio) setMsg(r.si ? E2("Te avisamos del próximo", "We’ll tell you about the next one") : E2("Ya no te avisamos", "We won’t tell you anymore"));
  };
  if (limpio) return <CerradoLimpio cara={cara} v={v} es={es} sigue={sigue} ocupado={ocupado} msg={msg} onSeguir={seguir} />;
  const texto = (
    <div className="min-w-0">
      <div className={`${K} uppercase`}>{n}</div>
      <h1 className="m-0 mt-2 text-balance font-display text-[27px] font-extrabold leading-[1.08] tracking-[-0.04em] lg:text-[38px]">{tx(v.titulo, es)}</h1>
      <div className="mt-3.5"><Tag tone="ink">{v.estado === "cancelada" ? E2("CANCELADA", "CANCELLED") : E2("YA CERRÓ", "CLOSED")}</Tag></div>
      <p className="m-0 mt-3 text-pretty text-[14px] font-medium leading-[1.5] text-ink/70">{v.estado === "cancelada" ? E2(`El negocio canceló esta venta. Sigue a ${n} y te avisamos de la próxima.`, `The business cancelled this sale. Follow ${n} and we’ll tell you about the next one.`) : E2(`Esta venta ya no recibe pedidos. Sigue a ${n} y te avisamos de la próxima.`, `This sale no longer takes orders. Follow ${n} and we’ll tell you about the next one.`)}</p>
    </div>);
  const botones = (
    <div className="grid gap-2.5">
      <Button variant="action" icon="heart" block aria-pressed={sigue} disabled={ocupado} onClick={seguir}>{sigue ? E2(`Sigues a ${n}`, `Following ${n}`) : E2(`Seguir a ${n}`, `Follow ${n}`)}</Button>
      <Button variant="secondary" icon="restaurant" block onClick={() => router.push(`/n/${v.negocio.id}?tab=menu`)}>{E2("Ver su menú", "See their menu")}</Button>
    </div>);
  return (
    <>
      {!desk ? (
        <div data-pantalla="FOGON-CERRADO" className="flex min-h-[calc(100dvh-57px)] flex-col bg-paper">
          <Foto src={v.foto} w={480} className="h-[260px]" />
          <div className="px-4 py-5">{texto}</div>
          <div className="mt-auto px-4 pb-5">{botones}</div>
        </div>
      ) : (
        <div data-pantalla="FOGON-CERRADO" className="grid min-h-[calc(100dvh-121px)] content-center bg-paper px-[30px] py-10">
          <div className="mx-auto grid w-full max-w-[1120px] grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-center gap-12">
            <Foto src={v.foto} w={800} className="h-[420px] rounded-[22px]" />
            <div>{texto}<div className="mt-6 max-w-[372px]">{botones}</div></div>
          </div>
        </div>
      )}
      {msg ? <Aviso msg={msg} /> : null}
    </>
  );
}
