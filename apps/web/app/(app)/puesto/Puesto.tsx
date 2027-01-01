"use client";
/* P-3 · Mi puesto, fuera del panel: la lista de mis puestos, el código de invitación y, en /puesto/[id], lo del puesto (app/_puestos/bloques.ts). */
import { volverA } from "@/lib/volver-atras";
import { conRed } from "@/lib/con-red";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { refrescar } from "@/lib/nativo/senal";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { useAncho } from "@/app/_ancho/Ancho";
import type { MiPuesto } from "@/lib/puestos";
import { puestoBloques, type PuestoApi, type ResUi } from "@/app/_puestos/bloques";
import { puestoAceptar, puestoGuardar, puestoHay, puestoNoVoy, puestoPagina, puestoPaso, puestoProducto, puestoQuitarProducto, puestoRenovar, puestoSiVoy } from "./acciones";

type R = { ok: boolean; msg?: { es: string; en: string }; entrar?: true };
/* Las acciones del vendedor contestan `msg`; los bloques compartidos leen `mensaje`. */
const res = async (p: Promise<R>): Promise<ResUi> => { const r = await p; return { ...r, mensaje: r.msg }; };

function useCosas(es: boolean) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [ui, setUiS] = useState<Record<string, any>>({}); // eslint-disable-line @typescript-eslint/no-explicit-any
  const [aviso, setAviso] = useState<string | null>(null), t = useRef<number | undefined>(undefined);
  const toast = (m: string) => { setAviso(m); window.clearTimeout(t.current); t.current = window.setTimeout(() => setAviso(null), 3600); };
  const setUi = (p: Record<string, any>) => setUiS((z) => ({ ...z, ...p })); // eslint-disable-line @typescript-eslint/no-explicit-any
  const run = (f: () => Promise<any>, ok?: string, after?: (r: any) => void) => start(async () => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const r = await f().catch(() => null);
    if (!r?.ok) { const m = r?.mensaje ?? r?.msg; toast(m ? (es ? m.es : m.en) : dosIdiomas(es, "No se pudo guardar. Revisa tu conexión.", "Couldn’t save. Check your connection.")); refrescar(router); return; }
    if (ok) toast(ok);
    after?.(r); refrescar(router);
  });
  const file = useRef<HTMLInputElement>(null), cb = useRef<((f: File[]) => void) | null>(null);
  const pick = (f: (x: File[]) => void) => { cb.current = f; if (file.current) { file.current.value = ""; file.current.click(); } };
  return { router, pending, ui, setUi, toast, run, pick, aviso, file, cb };
}
function Cuerpo({ c, B }: { c: ReturnType<typeof useCosas>; B: Bloque[] }): ReactNode {
  return (
    <div data-screen-label="Mi puesto" style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720, padding: "18px 16px 90px", margin: "0 auto" }}>
      <input ref={c.file} type="file" accept="image/*" hidden onChange={(e) => { const f = Array.from(e.target.files ?? []); if (f.length) c.cb.current?.(f); }} />
      <PanelBloques bloques={B} />
      {c.aviso ? <div role="status" className="fixed inset-x-5 bottom-[calc(90px+env(safe-area-inset-bottom))] z-50 mx-auto max-w-[480px] rounded-[14px] bg-ink px-3.5 py-3 text-center text-[13px] font-bold text-white">{c.aviso}</div> : null}
    </div>
  );
}

export function ListaPuestos({ es, puestos }: { es: boolean; puestos: { id: string; nombre: string; negocio: string; pendientes: number }[] }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), c = useCosas(es), codigo = (c.ui.codigo as string | undefined) ?? "";
  const B: Bloque[] = [{ type: "head", t: E2("Mi puesto", "My stall"), s: E2("Tu puesto en un mercado de agricultores: lo que traes y lo que te apartan.", "Your stall at a farmers market: what you bring and what people reserve."), onBack: () => volverA(c.router, "/cuenta") }];
  if (puestos.length) B.push({ type: "rows", k: E2("TUS PUESTOS", "YOUR STALLS"), items: puestos.map((p) => ({ key: p.id, icon: "store", t: p.nombre, s: p.negocio, tag: p.pendientes ? E2(`${p.pendientes} POR CONTESTAR`, `${p.pendientes} TO ANSWER`) : null, tone: "action", chev: true, onClick: () => c.router.push(`/puesto/${p.id}`) })) });
  B.push({ type: "group", k: E2("¿TE INVITARON?", "WERE YOU INVITED?") },
    { type: "field", k: E2("CÓDIGO DEL MERCADO", "MARKET CODE"), val: codigo, onChange: (v) => c.setUi({ codigo: v.toUpperCase().slice(0, 10) }), ph: "AB3D5F7H", max: 10, help: E2("8 letras y números. Sirve una vez y solo con tu teléfono.", "8 letters and numbers. It works once and only with your phone.") },
    { type: "acts", items: [{ l: E2("Aceptar invitación", "Accept invite"), v: "primary", icon: "check", off: c.pending || codigo.replace(/[^A-Z0-9]/g, "").length !== 8, onClick: () => c.run(() => puestoAceptar(codigo), E2("Listo: ya llevas el puesto.", "Done: the stall is yours to run."), (r) => { if (r.puesto) c.router.push(`/puesto/${r.puesto}`); }) }] });
  return <Cuerpo c={c} B={B} />;
}

export function Puesto({ es, p, paginas }: { es: boolean; p: MiPuesto; paginas: { id: string; name: string }[] }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), c = useCosas(es), desk = useAncho() >= 1024;
  const a: PuestoApi = { E2, es, desk, pending: c.pending, cat: true, ord: true, ui: c.ui, setUi: c.setUi, toast: c.toast, run: c.run, pick: c.pick,
    ficha: (x) => res(conRed(() => puestoGuardar(p.id, x))), producto: (id, x) => res(conRed(() => puestoProducto(p.id, id, x))), hay: (id, h) => res(conRed(() => puestoHay(p.id, id, h))), quitar: (id) => res(conRed(() => puestoQuitarProducto(p.id, id))), renovar: () => res(conRed(() => puestoRenovar(p.id))),
    paso: (n, paso, m) => res(conRed(() => puestoPaso(p.id, n, paso, m))), noVa: (f) => res(conRed(() => puestoNoVoy(p.id, f))), siVa: (f) => res(conRed(() => puestoSiVoy(p.id, f))) };
  const B: Bloque[] = [{ type: "head", eye: E2("MI PUESTO", "MY STALL"), t: p.nombre, s: p.lugar ? `${p.negocio.nombre} · ${p.lugar}` : p.negocio.nombre, onBack: () => volverA(c.router, "/puesto") }, ...puestoBloques(p, a)];
  if (paginas.length && c.ui.tabPst === "fi") B.push({ type: "rows", k: E2("«VER SU PÁGINA» EN TU PUESTO", "“SEE THEIR PAGE” ON YOUR STALL"), items: paginas.map((x) => ({ key: x.id, icon: "store", t: x.name, tgOn: p.pagina?.id === x.id, onTg: () => c.run(() => res(conRed(() => puestoPagina(p.id, p.pagina?.id === x.id ? null : x.id))), E2("Guardado.", "Saved.")) })) });
  return <Cuerpo c={c} B={B} />;
}
