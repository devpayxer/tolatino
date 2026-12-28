"use client";
/* 28 dic (LU) · Panel nuevo › Agregar función. Cada interruptor llama a la acción que ya tenía esa función en su propia pantalla, con su permiso y su aviso. La lista llega del servidor
   (lib/panel-menu.ts › funciones): aquí no se decide quién puede. */
import { BotonLimpio, IconoLimpio, InterruptorLimpio } from "@tolatino/ui/limpio";
import type { FuncionPanel } from "@/lib/panel-menu-comun";
import type { Ctx } from "../Panel";
import { pedidosModulo } from "../acciones-pedidos";
import { reservasModulo } from "../acciones-reservas";
import { citasModulo } from "../acciones-servicios";
import { evtModulo } from "../acciones-eventos";
import { novModulo } from "../acciones-novedades";
import { vacModulo } from "../acciones-jobs";
import { ctaPro } from "../pro-cta";
import { iconoDe, nombreDe, queHace } from "./nombres";

/* Lo que se dice al apagar con algo sin terminar: lo que ya entró sigue en su pantalla hasta que se termine. */
const mover = (c: Ctx, f: FuncionPanel, on: boolean) => {
  const { E2, d } = c, n = nombreDe(E2)[f.k], ok = on ? E2(`${n}: ya está en tu panel y en tu página.`, `${n}: now in your panel and on your page.`) : E2(`${n}: ya no sale en tu página.`, `${n}: no longer on your page.`), fin = () => c.setUi({ apaga: null });
  if (f.k === "rsv") return c.guardaHorario(() => reservasModulo(d.id, on), ok, fin);
  if (f.k === "citas") return c.guardaHorario(() => citasModulo(d.id, on), ok, fin);
  if (f.k === "pedidos") return c.run(() => pedidosModulo(d.id, on), ok, fin);
  if (f.k === "eventos") return c.run(() => evtModulo(d.id, on), ok, fin);
  if (f.k === "nov") return c.run(() => novModulo(d.id, on), ok, fin);
  return f.k === "jobs" ? c.run(() => vacModulo(d.id, on), ok, fin) : undefined;
};
/* Lo que se toca en una función apagada: prenderla, abrir su pantalla (el Fogón no tiene interruptor) o ver Pro. Sin comprar Pro aquí (apps de las tiendas), no se ofrece. */
export const seOfrece = (c: Ctx, f: FuncionPanel) => !f.on && !f.pausa && (!f.falta || c.compraPro);
const Texto = ({ c, f, children }: { c: Ctx; f: FuncionPanel; children?: React.ReactNode }) => <span className="lm-tx"><b>{nombreDe(c.E2)[f.k]}{f.pro && c.compraPro ? <i className="lm-pr">Pro</i> : null}</b><p>{queHace(c.E2)[f.k]}</p>{children}</span>;

export function Sugeridas({ c, ir }: { c: Ctx; ir: (a: string) => void }) {
  const { E2 } = c, L = (c.lim?.funciones ?? []).filter((f) => seOfrece(c, f)).slice(0, 3);
  if (!L.length) return null;
  return (<><h2 className="lm-st">{E2("Todavía no lo usas", "Not using it yet")}</h2><div className="lm-ls">{L.map((f) => (
    <div key={f.k} className="lm-fi"><div className="lm-es"><IconoLimpio k={iconoDe(f.k, c.d.cat)} n={42} /><Texto c={c} f={f} />
      <BotonLimpio disabled={c.pending} aria-label={`${E2("Agregar", "Add")} ${nombreDe(E2)[f.k]}`} onClick={() => (f.falta ? ctaPro(c, "Pro").onCta?.() : f.ir ? ir(f.a) : void mover(c, f, true))}>{E2("Agregar", "Add")}</BotonLimpio></div></div>))}</div></>);
}

export function AgregarFuncion({ c, ir }: { c: Ctx; ir: (a: string) => void }) {
  const { E2 } = c, L = [...(c.lim?.funciones ?? [])].sort((a, b) => Number(b.on) - Number(a.on)), n = nombreDe(E2);
  return (<>
    <div className="lm-cb"><div><h1 className="lm-h1">{E2("Agregar función", "Add a feature")}</h1><p className="lm-in">{E2("Prende lo que tu negocio usa. Sale en tu panel y en tu página en el momento.", "Turn on what your business uses. It shows in your panel and on your page right away.")}</p></div></div>
    <div className="lm-gd">{L.map((f) => (
      <div key={f.k} className="lm-md" style={{ flexWrap: "wrap" }}><IconoLimpio k={iconoDe(f.k, c.d.cat)} n={42} />
        <Texto c={c} f={f}>{f.pausa ? <p className="lm-mal">{E2("En pausa por To’Latino. Escríbenos en Ayuda y Soporte.", "Paused by To’Latino. Write to us in Help and Support.")}</p> : f.falta && !c.compraPro ? <p>{E2("No está en tu plan.", "Not in your plan.")}</p> : null}</Texto>
        {f.ir ? <BotonLimpio onClick={() => ir(f.a)}>{E2("Abrir", "Open")}</BotonLimpio>
          : f.pausa ? null : f.falta && !f.on ? c.compraPro ? <BotonLimpio onClick={ctaPro(c, "Pro").onCta}>{E2("Ver Pro", "See Pro")}</BotonLimpio> : null
          : <InterruptorLimpio on={f.on} label={n[f.k]} busy={c.pending} onTg={() => (f.on && f.queda ? c.setUi({ apaga: f.k }) : mover(c, f, !f.on))} />}
        {c.ui.apaga === f.k && f.on ? <div className="lm-nt" data-t="warn" role="status" style={{ flexBasis: "100%", flexWrap: "wrap" }}><span style={{ flexBasis: "100%" }}>{E2("Tienes algo sin terminar aquí. Puedes dejar de recibir nuevos: lo que ya tienes sigue en tu menú y sale solo cuando lo termines.", "You have unfinished work here. You can stop getting new ones: what you already have stays in your menu and goes away once you finish it.")}</span>
          <BotonLimpio v="danger" disabled={c.pending} onClick={() => void mover(c, f, false)}>{E2("Dejar de recibir nuevos", "Stop getting new ones")}</BotonLimpio><BotonLimpio onClick={() => c.setUi({ apaga: null })}>{E2("Dejarlo encendido", "Keep it on")}</BotonLimpio></div> : null}
      </div>))}</div>
  </>);
}
