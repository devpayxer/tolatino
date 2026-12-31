"use client";
/* F-3 (dibujos fogon-venta y fogon-carrito) · La venta: portada, datos, secciones pegadas, productos con unidades y el carrito con reloj (hoja en el teléfono, riel en la
   computadora). El servidor decide todo: aquí solo se pinta lo que contesta. Los toques van en fila: ninguno se pierde ni se duplica. */
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { conRed, esFallo } from "@/lib/con-red";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { refrescar } from "@/lib/nativo/senal";
import { horaPared } from "@/lib/encargos-comun";
import type { CestaV, ProductoV, VentaV } from "@/lib/fogon-cliente";
import type { LineaIn } from "@/lib/fogon";
import { avisameVenta, dejarDeEsperar, esperarProducto, guardarCesta } from "./acciones";
import { Cerrado } from "./Cerrado";
import { Aviso, Button, CartLine, Chip, diaCorto, Foto, H2, Icon, K, MenuTile, momentoLargo, OptionGroup, OrderBar, QtyStepper, Reloj, Tag, tx, unir } from "./piezas";
import { useReloj } from "./reloj";

const sinQ = (l: LineaIn) => JSON.stringify([l.p, l.ch ?? null, l.s ?? null, l.nota ?? ""]);
/* Sumar (o quitar) a una línea igual; si no la hay, se agrega. */
const mover = (lineas: LineaIn[], l: LineaIn, d: number): LineaIn[] => {
  const i = lineas.findIndex((x) => sinQ(x) === sinQ(l));
  if (i < 0) return d > 0 ? [...lineas, { ...l, q: d }] : lineas;
  return lineas.map((x, k) => (k === i ? { ...x, q: x.q + d } : x)).filter((x) => x.q > 0);
};
const conEleccion = (p: ProductoV) => p.opciones.length > 0 || !!p.piezas;
const VentaLimpia = dynamic(() => import("./limpio/Vista").then((m) => m.VentaLimpia));
const HojaLimpia = dynamic(() => import("./limpio/Vista").then((m) => m.HojaLimpia));

export function Venta({ v, cesta: cesta0, es, vencido = false, limpio = false, cara = null, venc = false }: { v: VentaV; cesta: CestaV | null; es: boolean; vencido?: boolean; limpio?: boolean; cara?: string | null; venc?: boolean /* solo la app nueva: tenía algo y se le acabó el tiempo */ }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), desk = useAncho() >= 1024;
  const [cesta, setCesta] = useState(cesta0), [aviso, setAviso] = useState<string | null>(null), [abierta, setAbierta] = useState(false), [hoja, setHoja] = useState<{ p: ProductoV; espera: boolean } | null>(null), [sec, setSec] = useState(v.secciones[0]?.id ?? ""), [exp, setExp] = useState("");
  const confirmada = useRef(cesta0), cola = useRef<Promise<void>>(Promise.resolve()), pendientes = useRef(0), seVencio = useRef(false);
  const se = () => venc || setAviso(E2("Se acabó el tiempo. No se cobró nada.", "Time ran out. Nothing was charged."));
  useEffect(() => { if (vencido) { se(); router.replace(`/venta/${v.enlace}`, { scroll: false }); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 4500); return () => clearTimeout(t); }, [aviso]);
  useEffect(() => {
    if (pendientes.current) return;
    if (seVencio.current && !cesta0) se();
    seVencio.current = false; confirmada.current = cesta0; setCesta(cesta0); if (!cesta0) setAbierta(false);
  }, [cesta0]); // eslint-disable-line react-hooks/exhaustive-deps
  const txtReloj = useReloj(cesta, () => { if (confirmada.current) { seVencio.current = true; refrescar(router); } });
  // Si el servidor confirma que sigue vivo, no hubo vencimiento.
  const entrar = () => router.push(`/entrar?volver=${encodeURIComponent(`/venta/${v.enlace}`)}`);

  const enFila = (f: () => Promise<void>) => {
    pendientes.current++;
    cola.current = cola.current.then(f).catch(() => undefined).then(() => { if (!--pendientes.current) refrescar(router); });
  };
  const dice = (t: string) => { if (limpio) setAviso(t); }; // los avisos cortos del dibujo nuevo
  const poner = (op: (l: LineaIn[]) => LineaIn[], agrega = false) => enFila(async () => {
    const antes = confirmada.current?.entra ?? [], nuevas = op(antes);
    if (nuevas === antes) return;
    const r = await conRed(() => guardarCesta(v.enlace, nuevas), { repetible: true });
    if (esFallo(r)) return setAviso(tx(r.msg, es));
    if (!r.ok) { if (r.entrar || r.perfil) return entrar(); setAviso(tx(r.msg, es)); return; }
    seVencio.current = false; confirmada.current = r.cesta; setCesta(r.cesta); if (!r.cesta) setAbierta(false); else if (agrega) dice(E2("Guardado para ti", "Held for you"));
  });
  const esperar = (linea: LineaIn) => enFila(async () => {
    const r = await conRed(() => esperarProducto(v.enlace, linea), { repetible: true });
    if (esFallo(r)) return setAviso(tx(r.msg, es));
    if (!r.ok) { if (r.entrar || r.perfil) return entrar(); setAviso(tx(r.msg, es)); }
    else dice(E2("Si vuelve a haber, te lo guardamos y te avisamos", "If it comes back, we’ll hold it and tell you"));
  });
  const salir = (producto: string) => enFila(async () => {
    const r = await conRed(() => dejarDeEsperar(v.enlace, producto), { repetible: true });
    if (esFallo(r)) return setAviso(tx(r.msg, es));
    if (!r.ok) { if (r.entrar || r.perfil) return entrar(); setAviso(tx(r.msg, es)); }
    else dice(E2("Ya no te avisamos", "We won’t tell you anymore"));
  });
  const pagar = () => { cola.current = cola.current.then(() => { if (confirmada.current) router.push(`/venta/${v.enlace}/pagar`); }); };

  const abiertaVenta = v.estado === "abierta" && v.vende;
  /* Todavía no abre (dibujo fogon-programado): solo lo que el negocio deja ver, sin agregar. */
  const previo = v.estado === "programada" && v.vende ? v.previo : null;
  const [avisado, setAvisado] = useState(v.avisame);
  useEffect(() => { setAvisado(v.avisame); }, [v.avisame]);
  const avisarme = () => enFila(async () => {
    const r = await conRed(() => avisameVenta(v.enlace, !avisado), { repetible: true });
    if (esFallo(r)) return setAviso(tx(r.msg, es));
    if (!r.ok) { if (r.entrar || r.perfil) return entrar(); return setAviso(tx(r.msg, es)); }
    setAvisado(r.si); if (r.si) dice(E2("Te avisamos cuando abra", "We’ll tell you when it opens")); else dice(E2("Ya no te avisamos", "We won’t tell you anymore"));
  });
  const orden = new Map(v.secciones.map((s, i) => [s.id, i])), lista = v.productos.filter((p) => p.suelto).sort((a, b) => (orden.get(a.sec) ?? 99) - (orden.get(b.sec) ?? 99));
  const enCarro = (id: string) => (cesta?.entra ?? []).filter((l) => l.p === id).reduce((a, l) => a + l.q, 0);
  const n = (cesta?.lineas ?? []).reduce((a, l) => a + l.q, 0);

  /* ── Los datos de la venta ── */
  const dias = v.horario.map((h) => diaCorto(h.fecha, es)), iguales = v.horario.every((h) => h.desde === v.horario[0]?.desde && h.hasta === v.horario[0]?.hasta);
  const rango = (h: { desde: string; hasta: string }) => E2(`de ${horaPared(h.desde)} a ${horaPared(h.hasta)}`, `${horaPared(h.desde)} to ${horaPared(h.hasta)}`);
  const verbo = v.recoge && v.lleva ? E2("Recoges o te lo llevan", "Pickup or delivery") : v.lleva ? E2("Te lo llevan", "Delivery") : E2("Recoges", "Pick up");
  const datos: [string, string][] = [];
  if (v.horario.length) datos.push(["clock", iguales ? `${verbo} ${unir(dias, E2("o", "or"))}, ${rango(v.horario[0]!)}` : `${verbo} ${v.horario.map((h, i) => `${dias[i]} ${rango(h)}`).join("; ")}`]);
  if (abiertaVenta) datos.push(["check", E2(`Pedidos hasta el ${momentoLargo(v.cierra, v.tz, true)}`, `Orders close ${momentoLargo(v.cierra, v.tz, false)}`)]);
  datos.push(["pin", v.negocio.casa || !v.negocio.direccion ? E2(`Zona de ${v.negocio.zona}; la dirección exacta al confirmarse`, `${v.negocio.zona} area; exact address once confirmed`) : v.negocio.direccion]);

  const abre = previo ? E2(`Abre el ${momentoLargo(v.abre, v.tz, true).replace(", ", " a las ")}`, `Opens ${momentoLargo(v.abre, v.tz, false).replace(", ", " at ")}`) : "";
  const botonAviso = previo && !v.privada ? <Button variant="action" icon="bell" block aria-pressed={avisado} onClick={avisarme}>{avisado ? E2("Te avisamos cuando abra", "We’ll tell you when it opens") : E2("Avísame cuando abra", "Tell me when it opens")}</Button> : null;
  const cabeza = (
    <div className="min-w-0">
      <div className={`${K} uppercase`}>{v.negocio.nombre}</div>
      <h1 className="m-0 mt-2 text-balance font-display text-[27px] font-extrabold leading-[1.08] tracking-[-0.04em] lg:text-[38px]">{tx(v.titulo, es)}</h1>
      <div className="mt-3.5 flex flex-col gap-2.5">
        {datos.map(([ic, t]) => <div key={ic} className="flex items-start gap-2.5 text-[13px] font-semibold leading-[1.45] text-ink/80 lg:text-[14px]"><span className="grid flex-none pt-0.5"><Icon name={ic} size={15} /></span><span className="text-pretty">{t}</span></div>)}
      </div>
      {tx(v.nota, es) ? <p className="m-0 mt-3 text-pretty text-[13px] font-medium leading-[1.55] text-ink/70">{tx(v.nota, es)}</p> : null}
      {previo ? (
        <div data-abre className="mt-4 flex items-start gap-[11px] rounded-2xl bg-ink/5 px-3.5 py-[13px]">
          <span className="grid flex-none pt-px"><Icon name="clock" size={17} /></span>
          <div className="min-w-0">
            <div className="text-[13.5px] font-bold leading-[1.35]">{abre}</div>
            <div className="mt-[3px] text-[12.5px] font-medium leading-[1.5] text-ink/65">{E2(`Pedidos hasta el ${momentoLargo(v.cierra, v.tz, true)}.`, `Orders close ${momentoLargo(v.cierra, v.tz, false)}.`)}</div>
          </div>
        </div>) : null}
      {botonAviso && desk ? <div className="mt-4 flex">{botonAviso}</div> : null}
    </div>);

  /* ── Los productos ── */
  const producto = (p: ProductoV, alto: number) => {
    const q = enCarro(p.id), espera = v.esperas.find((e) => e.producto === p.id), agotado = !previo && p.quedan <= 0 && !q;
    const mas = () => { setExp(p.id); if (conEleccion(p)) setHoja({ p, espera: false }); else poner((l) => mover(l, { p: p.id, q: 1 }, 1)); };
    const menos = () => poner((l) => { const x = [...l].reverse().find((y) => y.p === p.id); return x ? mover(l, x, -1) : l; });
    return (
      <div key={p.id} data-producto={p.id} data-sec={p.sec} className="flex min-w-0 scroll-mt-[130px] flex-col rounded-[18px] border border-ink/[.07] bg-white p-2 lg:scroll-mt-[190px]">
        <div className="relative grid">
          <div className={`grid min-w-0 ${agotado ? "[&>div>div:first-child]:opacity-50" : ""}`}><MenuTile lang={es ? "ES" : "EN"} off={agotado || !!previo} name={tx(p.nombre, es)} price={usd(p.precio)} image={p.foto ?? undefined} qty={q} open={q > 0 && exp === p.id} width="100%" height={alto} onPlus={mas} onMinus={menos} onExpand={() => setExp(p.id)} /></div>
          {agotado ? <span className="absolute left-2 top-2"><Tag tone="ink">{E2("AGOTADO", "SOLD OUT")}</Tag></span> : null}
        </div>
        <div className="mt-auto grid pt-2.5">
          {previo ? (previo.quedan ? <span className="pb-1 font-mono text-[11px] font-bold tracking-[0.08em] text-ink/70">{E2(`${p.quedan} ${p.quedan === 1 ? "DISPONIBLE" : "DISPONIBLES"}`, `${p.quedan} AVAILABLE`)}</span> : null)
            : espera?.estado === "offered" ? <Button size="md" block onClick={() => router.push(`/venta/${v.enlace}/pagar`)}>{E2("Pagar", "Pay")}</Button>
            : agotado ? <Button variant="secondary" size="md" block aria-pressed={!!espera} onClick={() => (espera ? salir(p.id) : conEleccion(p) ? setHoja({ p, espera: true }) : esperar({ p: p.id, q: 1 }))}>{espera ? E2("Te avisamos", "We’ll tell you") : E2("Avísame", "Notify me")}</Button>
              : <span className="pb-1 font-mono text-[11px] font-bold tracking-[0.08em] text-ink/70">{E2(`${p.quedan === 1 ? "QUEDA" : "QUEDAN"} ${p.quedan}`, `${p.quedan} LEFT`)}</span>}
        </div>
      </div>);
  };
  const irA = (id: string) => { setSec(id); document.querySelector(`[data-sec="${id}"]`)?.closest("[data-grupo], [data-producto]")?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const chips = v.secciones.length >= 2 ? (
    <div className="sticky top-[57px] z-[15] border-b border-ink/[.07] bg-paper py-[11px] lg:top-[121px]">
      <div className="hs flex gap-2 overflow-x-auto px-4 lg:px-0">{v.secciones.map((s) => <Chip key={s.id} variant={s.id === sec ? "selected" : "filter"} onClick={() => irA(s.id)}>{tx(s.n, es)}</Chip>)}</div>
    </div>) : null;
  const grupos = [...v.secciones.map((s) => ({ id: s.id, t: tx(s.n, es), l: lista.filter((p) => p.sec === s.id) })), { id: "", t: "", l: lista.filter((p) => !orden.has(p.sec)) }].filter((g) => g.l.length);
  const linea1 = E2("No está tomando pedidos ahora", "Not taking orders right now");
  const rejilla = !abiertaVenta && !previo ? (
    <div data-venta-cerrada className="px-4 py-12 text-center text-[14px] font-bold">{linea1}</div>
  ) : (
    <div className="px-4 lg:px-0">
      {!desk ? grupos.map((g) => (
        <div key={g.id} data-grupo className="scroll-mt-[120px] pt-5">{g.t ? <div className={H2}>{g.t}</div> : null}<div className={`grid grid-cols-2 gap-2.5 ${g.t ? "mt-3" : ""}`}>{g.l.map((p) => producto(p, 116))}</div></div>))
        : <div className="grid grid-cols-3 gap-3 pt-5">{lista.map((p) => producto(p, 170))}</div>}
    </div>);

  /* ── El carrito ── */
  const titulo = <span className="font-display text-[18px] font-extrabold leading-none tracking-[-0.03em]">{E2("Tu pedido", "Your order")}</span>;
  const foto = (id: string) => v.productos.find((p) => p.id === id)?.foto ?? undefined;
  const contenido = cesta ? (
    <>
      <Reloj es={es} txt={txtReloj} className="flex-none rounded-[14px]" />
      <div className="flex-none rounded-[17px] border border-line bg-white px-3.5">
        {cesta.lineas.map((l, i) => {
          const e = cesta.entra[i]!, sum = [...l.ops.map((o) => tx(o, es)), ...l.sabores.map((s) => `${s.q}× ${tx(s.n, es)}`), l.nota ? `“${l.nota}”` : ""].filter(Boolean).join(" · ");
          return <div key={sinQ(e)} className="grid"><CartLine first={i === 0} name={tx(l.n, es)} summary={sum || undefined} price={usd(l.cents)} qty={l.q} image={foto(l.p)} onDec={() => poner((x) => mover(x, e, -1))} onInc={() => poner((x) => mover(x, e, 1))} /></div>;
        })}
      </div>
      <div className="flex items-baseline justify-between px-1 py-1"><span className="text-[13.5px] font-bold">Subtotal</span><span data-subtotal className="font-display text-[20px] font-extrabold leading-none tracking-[-0.02em]">{usd(cesta.sub)}</span></div>
      <div className="flex"><Button variant="action" block onClick={pagar}>{E2("Elegir hora y pagar", "Pick a time and pay")}</Button></div>
    </>) : null;
  const riel = desk && cesta && abiertaVenta ? <div data-carrito className="flex flex-col gap-3 rounded-[22px] border border-ink/10 bg-white p-5 shadow-[var(--shadow-float)]">{titulo}{contenido}</div> : null;

  if (v.estado === "cerrada" || v.estado === "cancelada" || (limpio && !abiertaVenta && !previo)) return <Cerrado v={v} es={es} desk={desk} limpio={limpio} cara={cara} />;
  if (limpio) return (
    <>
      <VentaLimpia v={v} es={es} desk={desk} previo={previo} abiertaVenta={abiertaVenta} abre={abre} cierraTxt={momentoLargo(v.cierra, v.tz, es)} cesta={cesta} cara={cara} venc={venc && !cesta} avisa={setAviso} ver={(p) => setHoja({ p, espera: false })} n={n} reloj={txtReloj} avisado={avisado} abierta={abierta} hoja={!!hoja} aviso={aviso}
        grupos={grupos.map((g) => ({ id: g.id, t: g.t, l: g.l.map((p) => ({ p, q: enCarro(p.id), espera: v.esperas.find((e) => e.producto === p.id) ?? null, agotado: !previo && p.quedan <= 0 && !enCarro(p.id) })) }))}
        foto={(id) => v.productos.find((p) => p.id === id)?.foto ?? null} setAbierta={setAbierta} avisarme={avisarme} pagar={pagar} pagarOferta={() => router.push(`/venta/${v.enlace}/pagar`)}
        mas={(p) => { if (conEleccion(p)) setHoja({ p, espera: false }); else poner((l) => mover(l, { p: p.id, q: 1 }, 1), true); }}
        espera={(x) => (x.espera ? salir(x.p.id) : conEleccion(x.p) ? setHoja({ p: x.p, espera: true }) : esperar({ p: x.p.id, q: 1 }))}
        mueve={(i, d) => { const e = cesta?.entra[i]; if (e) poner((x) => mover(x, e, d)); }} />
      {hoja ? <HojaProducto limpio es={es} desk={desk} p={hoja.p} todos={v.productos} espera={hoja.espera} onCerrar={() => setHoja(null)} onListo={(l) => { setHoja(null); if (hoja.espera) esperar(l); else poner((x) => mover(x, l, l.q), true); }} /> : null}
    </>);
  return (
    <>
      {!desk ? (
        <div data-pantalla="FOGON-VENTA" className={`min-h-dvh bg-paper ${cesta || botonAviso ? "pb-[120px]" : "pb-10"}`}>
          <Foto src={v.foto} w={480} className="h-[190px]" />
          <div className="px-4 py-4">{cabeza}</div>
          {abiertaVenta || previo ? chips : null}{rejilla}
          {botonAviso ? <div className="fixed inset-x-0 bottom-0 z-30 grid border-t border-ink/[.08] bg-white px-4 pb-5 pt-3">{botonAviso}</div> : null}
          {cesta && abiertaVenta && !abierta && !hoja ? <div className="fixed inset-x-3.5 bottom-[22px] z-30 grid grid-cols-[minmax(0,1fr)]"><OrderBar label={E2(`Ver tu pedido · ${n}`, `View your order · ${n}`)} sub={E2(`TE LO GUARDAMOS ${txtReloj}`, `WE’RE HOLDING IT ${txtReloj}`)} total={usd(cesta.sub)} onClick={() => setAbierta(true)} /></div> : null}
          {cesta && abiertaVenta && abierta ? (
            <div data-carrito className="fixed inset-0 z-[60]">
              <div onClick={() => setAbierta(false)} className="absolute inset-0 bg-ink/50" />
              <div role="dialog" aria-modal="true" aria-label={E2("Tu pedido", "Your order")} className="absolute inset-x-0 bottom-0 flex max-h-full flex-col gap-3 overflow-y-auto rounded-t-[26px] bg-paper px-4 pb-[22px] pt-3">
                <div className="flex items-center justify-between pl-1">{titulo}<button type="button" aria-label={E2("Cerrar", "Close")} onClick={() => setAbierta(false)} className="grid size-11 flex-none place-items-center rounded-xl bg-ink/5"><Icon name="close" size={15} strokeWidth={2.4} /></button></div>
                {contenido}
              </div>
            </div>) : null}
        </div>
      ) : (
        <div data-pantalla="FOGON-VENTA" className="min-h-dvh bg-paper">
          <div className="mx-auto max-w-[1180px] px-[30px] pb-[60px] pt-[22px]">
            <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-center gap-10"><Foto src={v.foto} w={800} className="h-[280px] rounded-[22px]" />{cabeza}</div>
            <div className={`mt-6 ${riel ? "grid grid-cols-[minmax(0,1fr)_372px] items-start gap-8" : ""}`}><div className="min-w-0">{abiertaVenta || previo ? chips : null}{rejilla}</div>{riel ? <aside className="sticky top-[137px]">{riel}</aside> : null}</div>
          </div>
        </div>
      )}
      {hoja ? <HojaProducto es={es} desk={desk} p={hoja.p} todos={v.productos} espera={hoja.espera} onCerrar={() => setHoja(null)} onListo={(l) => { setHoja(null); if (hoja.espera) esperar(l); else poner((x) => mover(x, l, l.q)); }} /> : null}
      {aviso ? <Aviso msg={aviso} /> : null}
    </>
  );
}

/* La hoja del producto con opciones o caja surtida: el mismo marcado que la del menú (MenuCliente › Plato). */
function HojaProducto({ es, desk, p, todos, espera, onCerrar, onListo, limpio = false }: { limpio?: boolean; es: boolean; desk: boolean; p: ProductoV; todos: ProductoV[]; espera: boolean; onCerrar: () => void; onListo: (l: LineaIn) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [ch, setCh] = useState<Record<string, number[]>>({}), [s, setS] = useState<Record<string, number>>({}), [q, setQ] = useState(1), [nota, setNota] = useState("");
  const sabores = p.sabores.map((id) => todos.find((x) => x.id === id)).filter((x): x is ProductoV => !!x);
  const van = Object.values(s).reduce((a, x) => a + x, 0), falta = p.opciones.some((g) => g.req && !(ch[g.id] ?? []).length) || (!!p.piezas && van !== p.piezas);
  const unit = p.precio + p.opciones.reduce((a, g) => a + (ch[g.id] ?? []).reduce((b, i) => b + (g.o[i]?.cents ?? 0), 0), 0);
  const nombre = tx(p.nombre, es);
  const listo = () => onListo({ p: p.id, q, ...(Object.keys(ch).length ? { ch } : {}), ...(p.piezas ? { s: Object.entries(s).filter(([, n]) => n > 0).map(([id, n]) => ({ p: id, q: n })) } : {}), ...(nota.trim() ? { nota: nota.trim() } : {}) });
  if (limpio) return <HojaLimpia es={es} p={p} nombre={nombre} sabores={sabores} ch={ch} s={s} q={q} nota={nota} van={van} falta={falta} total={usd(unit * q)} espera={espera} onCerrar={onCerrar} listo={listo} setNota={setNota} repartir={(l) => setS(l)}
    marca={(g, max, i) => setCh((x) => { const c = x[g] ?? []; return { ...x, [g]: max === 1 ? [i] : c.includes(i) ? c.filter((y) => y !== i) : c.length < max ? c.concat(i) : c }; })}
    sabor={(id, d) => setS((y) => (d < 0 ? { ...y, [id]: Math.max(0, (y[id] ?? 0) - 1) } : van >= p.piezas! ? y : { ...y, [id]: (y[id] ?? 0) + 1 }))} cantidad={(d) => setQ((x) => Math.max(1, x + d))} />;
  const cuerpo = (
    <>
      <div className="relative">
        <Foto src={p.foto} w={540} className={desk ? "h-[230px]" : "h-[210px]"} />
        {!desk && <div className="absolute left-1/2 top-2.5 -ml-[19px] h-1 w-[38px] rounded-[9px] bg-white/85" />}
        <button type="button" aria-label={E2("Cerrar", "Close")} onClick={onCerrar} className="absolute right-3.5 top-3.5 grid size-11 place-items-center rounded-xl bg-white/95"><Icon name="close" size={15} strokeWidth={2.4} /></button>
      </div>
      <div className={desk ? "px-6 pb-6 pt-5" : "px-5 pb-6 pt-[18px]"}>
        <div className={`font-display font-extrabold leading-[1.15] tracking-[-0.035em] ${desk ? "text-[24px]" : "text-[22px]"}`}>{nombre}</div>
        <div className="mt-[9px]"><span className="font-display text-[17px] font-extrabold leading-none tracking-[-0.02em]">{usd(p.precio)}</span></div>
        {tx(p.descr, es) ? <p className="mt-2.5 text-pretty text-[13px] leading-[1.6] text-ink/65">{tx(p.descr, es)}</p> : null}
        {p.opciones.map((g) => {
          const cur = ch[g.id] ?? [], multi = g.max > 1;
          return (
            <div key={g.id} className="mt-5 grid">
              <OptionGroup title={tx(g.name, es)} required={g.req} done={g.req && cur.length > 0} multi={multi} reqLabel={E2("OBLIGATORIO", "REQUIRED")} doneLabel={E2("LISTO", "DONE")}
                meta={g.req ? (multi ? E2(`ELIGE HASTA ${g.max}`, `CHOOSE UP TO ${g.max}`) : E2("ELIGE 1", "CHOOSE 1")) : E2(`OPCIONAL · HASTA ${g.max}`, `OPTIONAL · UP TO ${g.max}`)}
                options={g.o.map((o, i) => ({ label: es ? o.es : o.en || o.es, price: o.cents ? `+${usd(o.cents)}` : "", selected: cur.includes(i), disabled: multi && !cur.includes(i) && cur.length >= g.max }))}
                onToggle={(i: number) => setCh((x) => { const c = x[g.id] ?? []; const nx = g.max === 1 ? [i] : c.includes(i) ? c.filter((y) => y !== i) : c.length < g.max ? c.concat(i) : c; return { ...x, [g.id]: nx }; })} />
            </div>);
        })}
        {p.piezas ? (
          <div className="mt-5" data-sabores>
            <div className="flex items-baseline justify-between gap-3"><span className="text-[15px] font-bold">{E2(`Elige ${p.piezas} piezas`, `Choose ${p.piezas} pieces`)}</span><span className="font-mono text-[11px] font-bold tracking-[0.08em] text-ink/70">{van}/{p.piezas}</span></div>
            {sabores.map((x) => (
              <div key={x.id} data-sabor={x.id} className="flex items-center justify-between gap-3 border-t border-ink/[.07] py-2.5">
                <span className="min-w-0 flex-1 text-[13.5px] font-bold">{tx(x.nombre, es)}</span>
                <div className="flex-none"><QtyStepper size="sm" decLabel={E2("Uno menos", "One less")} incLabel={E2("Uno más", "One more")} value={s[x.id] ?? 0} onDec={() => setS((y) => ({ ...y, [x.id]: Math.max(0, (y[x.id] ?? 0) - 1) }))} onInc={() => setS((y) => (van >= p.piezas! ? y : { ...y, [x.id]: (y[x.id] ?? 0) + 1 }))} /></div>
              </div>))}
          </div>) : null}
        <div className="mt-[22px] border-t border-line pt-[18px]">
          <div className="text-[15px] font-bold">{E2("Nota para la cocina", "Note for the kitchen")}</div>
          <textarea value={nota} onChange={(e) => setNota(e.target.value)} aria-label={E2("Nota para la cocina", "Note for the kitchen")} maxLength={200}
            className="mt-2.5 h-[72px] w-full resize-none rounded-[14px] border border-ink/[.12] bg-white px-3.5 py-3 text-[13px] font-medium leading-[1.5] text-ink outline-none" />
        </div>
      </div>
    </>);
  const pie = (
    <div className={`flex flex-none items-center gap-[11px] border-t border-line bg-white ${desk ? "px-5 py-3.5" : "px-4 pb-[22px] pt-3"}`}>
      <div className="flex-none"><QtyStepper decLabel={E2("Uno menos", "One less")} incLabel={E2("Uno más", "One more")} value={q} onDec={() => setQ((x) => Math.max(1, x - 1))} onInc={() => setQ((x) => x + 1)} /></div>
      <div className="flex min-w-0 flex-1"><Button block disabled={falta} onClick={listo}>{espera ? E2("Avísame", "Notify me") : `${E2("Agregar · ", "Add · ")}${usd(unit * q)}`}</Button></div>
    </div>);
  return desk ? (
    <div onClick={onCerrar} className="fixed inset-0 z-[70] bg-ink/45">
      <div role="dialog" aria-modal="true" aria-label={nombre} onClick={(e) => e.stopPropagation()} className="absolute left-1/2 top-[60px] flex max-h-[calc(100vh-100px)] w-[560px] -translate-x-1/2 flex-col overflow-hidden rounded-[24px] bg-white shadow-[0_30px_60px_-20px_rgba(11,14,18,.5)]">
        <div className="hs flex-1 overflow-y-auto">{cuerpo}</div>{pie}
      </div>
    </div>
  ) : (
    <div className="fixed inset-0 z-[70]">
      <div onClick={onCerrar} className="absolute inset-0 bg-ink/50" />
      <div role="dialog" aria-modal="true" aria-label={nombre} className="absolute inset-x-0 bottom-0 top-[60px] flex flex-col overflow-hidden rounded-t-[26px] bg-white">
        <div className="hs flex-1 overflow-y-auto">{cuerpo}</div>{pie}
      </div>
    </div>);
}
