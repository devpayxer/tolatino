"use client";
/* C-10 · Piezas que comparten las pantallas de la comida por semana del cliente. Marcado de los dibujos aprobados (diseno-fogon/ClienteSemana.tsx). */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { esFallo, type Fallo } from "@/lib/con-red";
import { alergiaValida, NOTA_ALERGIA_MAX } from "@/lib/alergia-comun";
import { NOMBRES, NUEVE, type Clave } from "@/lib/dieta";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "@/lib/dinero-comun";
import { diaLargo, horaPared } from "@/lib/encargos-comun";
import { refrescar } from "@/lib/nativo/senal";
import { AlergiaPedido, type AlergiaEscrita } from "../n/[id]/pagar/AlergiaPedido";
import { MetodoPago, marcaB, tarjetaL, type ModoTarjeta, type Tarjeta } from "../pago/MetodoPago";
import { caja, Foto, tx } from "../venta/[enlace]/piezas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { MenuItemRow, Chip } = UI as unknown as Record<"MenuItemRow" | "Chip", ComponentType<any>>;
export const FOTO_SEMANA = "/paginas/food-formato-comida-preparada-por-semana.10000e1c.webp";
export type Pago = { modo: ModoTarjeta; pk: string | null; tarjetas: Tarjeta[] } | null;
type Bi = { es: string; en: string };

/* Los días y las horas de pared ya vienen en la zona del negocio. */
export const fecha = (ymd: string, es: boolean) => tx(diaLargo(ymd), es);
export const momento = (pared: string, es: boolean) => `${fecha(pared.slice(0, 10), es)}, ${horaPared(pared.slice(11))}`;
/* Los de la app nueva: sin el mes, que el día ya lo dice («domingo 3», «viernes 1, 8:00 PM», «viernes 1 a las 8:00 PM»). */
export const fechaL = (ymd: string, es: boolean) => (es ? diaLargo(ymd).es.split(" de ")[0]! : diaLargo(ymd).en);
export const momentoL = (pared: string, es: boolean) => `${fechaL(pared.slice(0, 10), es)}, ${horaPared(pared.slice(11))}`;
export const momentoLas = (pared: string, es: boolean) => `${fechaL(pared.slice(0, 10), es)} ${es ? "a las" : "at"} ${horaPared(pared.slice(11))}`;
export const platosSemana = (dias: number, es: boolean) => dosIdiomas(es, `${dias} platos a la semana`, `${dias} meals a week`);
export const nombreSemana = (es: boolean) => dosIdiomas(es, "Comida por semana", "Weekly meals");

export const Suelto = ({ children, rojo, off, on }: { children: ReactNode; rojo?: boolean; off?: boolean; on: () => void }) => (
  <button type="button" disabled={off} onClick={on} className={`min-h-11 text-[13.5px] font-bold disabled:opacity-50 ${rojo ? "text-danger" : "text-ink/70"}`}>{children}</button>);

/* Los platos que lleva una semana. */
export const Lleva = ({ es, t, platos }: { es: boolean; t: string; platos: { nombre: Bi; foto: string | null; n: number }[] }) => (
  platos.length ? (
    <div className={caja}>
      <div className="font-display text-[16px] font-extrabold leading-none tracking-[-0.02em]">{t}</div>
      <div className="mt-3 flex flex-col gap-3">{platos.map((p, i) => (
        <div key={i} className="flex items-center gap-3"><Foto src={p.foto} w={160} className="size-[52px] flex-none rounded-[12px]" /><span className="min-w-0 flex-1 text-[13.5px] font-bold leading-[1.35]">{tx(p.nombre, es)}</span><span className="flex-none font-mono text-[12.5px] font-bold">{p.n}×</span></div>))}</div>
    </div>) : null);

/* El menú de una semana para escoger: completos o ninguno. */
export function Escogidos({ es, desk, platos, dias, cuantos, alergenos, onCambio, onLleno }: { es: boolean; desk: boolean; platos: { id: string; nombre: Bi; descr: Bi; foto: string | null; alergenos: string[] }[]; dias: number; cuantos: Record<string, number>; alergenos: string[]; onCambio: (x: Record<string, number>) => void; onLleno: () => void }) {
  const suma = Object.values(cuantos).reduce((a, n) => a + n, 0);
  const [abierto, setAbierto] = useState<string | null>(null); // los botones − y + del último plato tocado
  const poner = (id: string, d: number) => {
    setAbierto(id);
    if (d > 0 && suma >= dias) return onLleno();
    onCambio({ ...cuantos, [id]: Math.max(0, (cuantos[id] ?? 0) + d) });
  };
  return (
    <div className={desk ? "mt-3 grid grid-cols-2 gap-2.5" : "mt-2.5 flex flex-col gap-2.5"}>
      {platos.map((p) => (
        <div key={p.id} className="grid min-w-0"><MenuItemRow lang={es ? "ES" : "EN"} card name={tx(p.nombre, es)} desc={tx(p.descr, es)} price={dosIdiomas(es, "Incluido", "Included")} qty={cuantos[p.id] ?? 0} open={abierto === p.id} onExpand={() => setAbierto(p.id)} image={p.foto ?? undefined}
          tags={p.alergenos.flatMap((k) => { const n = NOMBRES[k as Clave]?.n; return n ? [{ label: tx(n, es).toUpperCase(), tone: alergenos.includes(k) ? "danger" : "neutral" }] : []; })}
          onOpen={() => poner(p.id, 1)} onPlus={() => poner(p.id, 1)} onMinus={() => poner(p.id, -1)} /></div>))}
    </div>);
}

export const FilaTarjeta = ({ es, t, on, off }: { es: boolean; t: { marca: string; ultimos4: string } | null; on: () => void; off?: boolean }) => (
  <button type="button" disabled={off} onClick={on} className="flex min-h-11 w-full items-center gap-3 rounded-[14px] border border-ink/[.12] px-3.5 py-3 text-left disabled:opacity-50">
    {t ? <span className="grid h-[26px] w-[40px] flex-none place-items-center rounded-[6px] bg-ink font-mono text-[8.5px] font-extrabold tracking-[0.06em] text-white">{marcaB(t.marca)}</span> : null}
    <span className="min-w-0 flex-1 text-[14px] font-bold">{t ? tarjetaL(t as Tarjeta) : dosIdiomas(es, "Sin tarjeta", "No card")}</span>
    <span className="flex-none text-[12.5px] font-bold text-action">{t ? dosIdiomas(es, "Cambiar", "Change") : dosIdiomas(es, "Agregar", "Add")}</span>
  </button>);

/* La hoja de tarjetas de siempre; aquí la tarjeta queda guardada porque se cobra cada semana. */
export function HojaTarjeta({ es, pago, sel, total, onUsar, onClose }: { es: boolean; pago: NonNullable<Pago>; sel: string | null; total: number; onUsar: (t: Tarjeta) => void; onClose: () => void }) {
  return <MetodoPago es={es} tarjetas={pago.tarjetas} sel={sel} declinada={null} modo={pago.modo} pk={pago.pk} guardarSiempre onClose={onClose}
    nota={dosIdiomas(es, `Se cobra cada semana: ${usd(total)}.`, `Charged every week: ${usd(total)}.`)} onUsar={onUsar} />;
}

export const AvisoAlergia = ({ es, alergenos, nota }: { es: boolean; alergenos: string[]; nota?: string | null }) => {
  const a = [...alergenos.flatMap((k) => { const n = NOMBRES[k as Clave]?.n; return n ? [tx(n, es)] : []; }), ...(nota ? [nota] : [])].join(", ").toLowerCase();
  return !a ? null : (
    <div className="flex items-start gap-[11px] rounded-2xl bg-pro/[.16] px-4 py-3.5"><span className="grid flex-none pt-px"><UI.Icon name="info" size={17} color="var(--tl-pro-ink)" /></span>
      <div className="min-w-0"><div className="break-words text-[13.5px] font-bold">{dosIdiomas(es, `Marcaste una alergia: ${a}`, `You marked an allergy: ${a}`)}</div><p className="m-0 mt-1 text-[12.5px] font-medium leading-[1.5] text-ink/75">{dosIdiomas(es, "Ninguna cocina puede garantizar cero contacto con un alérgeno. Si tu alergia es grave, llama antes de pedir.", "No kitchen can guarantee zero contact with an allergen. If your allergy is severe, call before ordering.")}</p></div></div>);
};

/* Las alergias del plan: al apuntarse y al cambiar los platos de una semana. */
const DE_FRENTE = ["leche", "huevo", "nueces", "trigo"] as const;
export function CajaAlergias({ es, negocio, atiende, al, onCambio }: { es: boolean; negocio: string; atiende: boolean; al: AlergiaEscrita; onCambio: (x: AlergiaEscrita) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), av = alergiaValida(al), [otra, setOtra] = useState(() => !!al.nota || al.alergenos.some((k) => !(DE_FRENTE as readonly string[]).includes(k)));
  const marcar = (k: (typeof NUEVE)[number]) => onCambio({ ...al, alergenos: al.alergenos.includes(k) ? al.alergenos.filter((y) => y !== k) : NUEVE.filter((y) => y === k || al.alergenos.includes(y)) });
  if (!atiende) return <AlergiaPedido es={es} negocio={negocio} atiende={false} valor={al} onCambio={onCambio} />;
  return (
    <div className={caja}><div className="flex items-baseline justify-between gap-2.5"><span className="text-[14px] font-bold">{E2("Alergias", "Allergies")}</span><span className="font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{E2("OPCIONAL", "OPTIONAL")}</span></div>
      <div className="mt-2.5 flex flex-wrap gap-2">{(otra ? NUEVE : DE_FRENTE).map((k) => <Chip key={k} variant={al.alergenos.includes(k) ? "selected" : "filter"} onClick={() => marcar(k)}>{tx(NOMBRES[k].n, es)}</Chip>)}
        {otra ? null : <Chip variant="filter" onClick={() => setOtra(true)}>{E2("Otra", "Other")}</Chip>}</div>
      {otra ? <textarea rows={2} value={al.nota} autoComplete="off" onChange={(e) => onCambio({ ...al, nota: e.target.value.slice(0, NOTA_ALERGIA_MAX) })} placeholder={E2("Otra alergia o un detalle para la cocina", "Another allergy or a detail for the kitchen")} aria-label={E2("Nota de alergia para la cocina", "Allergy note for the kitchen")}
        className={`mt-2.5 block w-full resize-none rounded-[14px] border bg-white px-3.5 py-3 text-[13.5px] font-medium leading-[1.45] text-ink outline-none focus:border-action ${av.ok ? "border-ink/[.12]" : "border-danger/40"}`} /> : null}
      {al.alergenos.length || al.nota.trim() ? <p className="m-0 mt-2.5 text-[12px] font-medium leading-[1.5] text-ink/60">{E2(`${negocio} te dice si puede prepararlo así. Si no contesta o no puede, no se cobra.`, `${negocio} tells you if it can make it that way. If it doesn’t reply or can’t, you aren’t charged.`)}</p> : null}
      {otra && !av.ok ? <div role="alert" className="mt-2 text-[12.5px] font-semibold leading-[1.45] text-danger">{tx(av.msg, es)}</div> : null}
    </div>);
}

/* Un botón que cobra o cambia algo: uno a la vez, con el motivo del servidor a la vista. */
type Resp = { ok: boolean; msg?: Bi; entrar?: true; perfil?: true; cambio?: true; llena?: true; tarde?: true; tarjeta?: true };
export function useHacer(es: boolean, volver: string) {
  const router = useRouter(), enCurso = useRef(false);
  const [ocupado, setOcupado] = useState(false), [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 5000); return () => clearTimeout(t); }, [aviso]);
  const entrar = () => router.push(`/entrar?volver=${encodeURIComponent(volver)}`);
  const hacer = async <T extends Resp>(f: () => Promise<T | Fallo>): Promise<Extract<T, { ok: true }> | null> => {
    if (enCurso.current) return null;
    enCurso.current = true; setOcupado(true);
    const r = await f(); // cada pantalla lo llama con conRed
    enCurso.current = false; setOcupado(false);
    if (esFallo(r)) { setAviso(tx(r.msg, es)); return null; }
    const x = r as Resp;
    if (x.ok) { refrescar(router); return r as Extract<T, { ok: true }>; }
    if (x.entrar || x.perfil) { entrar(); return null; }
    if (x.msg) setAviso(tx(x.msg, es));
    if (x.cambio || x.tarde || x.llena) refrescar(router);
    return null;
  };
  return { ocupado, aviso, setAviso, hacer, entrar, router };
}
