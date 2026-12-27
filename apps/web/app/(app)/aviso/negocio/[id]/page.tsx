import type { Metadata } from "next";
import Link from "next/link";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idioma } from "@/lib/idioma";
import { veloriosDe } from "@/lib/velorio";
import { cuandoVel } from "@/lib/velorio-comun";
import { AvisoNoEsta } from "../../[id]/Aviso";

export const dynamic = "force-dynamic";
/* Ig-7 · Los avisos de velorio de un negocio, aparte de su ficha: así ningún nombre queda en el HTML de la ficha, que sí va a buscadores. Esta página nunca va. */
export const metadata: Metadata = { title: "Avisos de velorio · To'Latino", robots: { index: false, follow: true, noarchive: true } };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, lang] = await Promise.all([params, idioma()]), es = lang === "es", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const L = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(id) ? await veloriosDe(id) : [];
  if (!L.length) return <AvisoNoEsta es={es} />;
  return (
    <main data-screen-label="Avisos de velorio · negocio" className="mx-auto flex w-full max-w-[1040px] flex-col gap-4 px-5 pb-16 pt-6 lg:pt-10">
      <h1 className="font-display text-[28px] font-extrabold leading-[1.1] tracking-[-0.035em] lg:text-[38px]">{E2("Avisos de velorio", "Funeral notices")}</h1>
      <Link prefetch={false} href={`/n/${L[0]!.negocio}`} className="inline-flex min-h-11 items-center text-[13px] font-bold text-action">{L[0]!.negocioNombre}</Link>
      <div className="grid gap-2.5 lg:grid-cols-2">
        {L.map((v) => { const s = v.servicios.find((x) => x.dia >= v.hoy) ?? v.servicios[v.servicios.length - 1]; return (
          <Link key={v.id} prefetch={false} href={`/aviso/${v.id}${v.busca ? "?buscar=1" : ""}`} className="rounded-[18px] border border-ink/[.08] bg-white px-4 py-3.5">
            <span className="block text-[15px] font-bold leading-[1.3]">{v.nombre}</span>
            {s && <span className="mt-1 block text-[12.5px] font-medium leading-[1.5] text-ink/60">{cuandoVel(s, es)}</span>}
          </Link>); })}
      </div>
    </main>
  );
}
