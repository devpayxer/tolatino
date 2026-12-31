"use client";
/* 30 dic (MG) · Las fotos que la persona agrega a lo que pide: verlas, quitarlas y sumar otra. Quién sube y con qué límite lo decide cada pantalla. */
import { Foto } from "@tolatino/ui";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { useRef } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";

export function FotosL({ es, fotos, max, subiendo, subir, quitar, varias, boton }: { boton?: string /* lo que dice el botón */; es: boolean; fotos: { id: string; url: string }[]; max: number; subiendo: boolean; subir: (f: File | undefined) => unknown; quitar: (id: string) => void; varias?: (l: File[]) => unknown }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), r = useRef<HTMLInputElement>(null);
  return <div className="lcf-fts">{fotos.map((f) => <span key={f.id}><Foto src={f.url} alt="" ancho={96} /><button type="button" className="lc-red" aria-label={E2("Quitar foto", "Remove photo")} onClick={() => quitar(f.id)}><Ic n="x" s={16} /></button></span>)}
    {fotos.length < max ? <button type="button" className="lcf-ft" disabled={subiendo} onClick={() => r.current?.click()}><Ic n="img" s={24} /><small>{subiendo ? E2("Subiendo…", "Uploading…") : boton ?? E2("Agregar", "Add")}</small></button> : null}
    <input ref={r} type="file" accept="image/*" hidden multiple={!!varias} onChange={(e) => { if (varias) void varias([...(e.target.files ?? [])]); else void subir(e.target.files?.[0]); e.target.value = ""; }} /></div>;
}
