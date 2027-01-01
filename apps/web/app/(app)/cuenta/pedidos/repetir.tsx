"use client";
/* R1 · «Volver a pedir» en un toque (Pedidos y la página del pedido, con cliente.limpio): sin cambios y abierto, directo a pagar; si algo cambió o está cerrado, la hoja. Con comida.repetir apagado
   para su ciudad, o si es de lo que tiene su propia pantalla, `hoy()` hace lo de siempre. La hoja se descarga solo cuando hace falta. */
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { conRed } from "@/lib/con-red";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { guardarCarrito, guardarModo } from "../../n/[id]/MenuCliente";
import { repetirElPedido } from "../../pedido/[num]/acciones";
import type { RepetidoCarro } from "./limpio/RepiteHoja";

const RepiteHoja = dynamic(() => import("./limpio/RepiteHoja").then((m) => m.RepiteHoja), { loading: () => null });
/* El aviso corto del dibujo (la pieza lc-avi), puesto fuera de la pantalla para que siga a la vista al llegar a pagar. */
function avisaAlLlegar(t: string) {
  const caja = document.createElement("div"), a = document.createElement("div");
  caja.setAttribute("data-lc", ""); a.setAttribute("role", "status"); a.className = "lc-avi"; a.textContent = t;
  caja.append(a); document.body.append(caja); window.setTimeout(() => caja.remove(), 2800);
}

export function useRepetir(es: boolean, falla: (msg: string) => void) {
  const router = useRouter(), [r, setR] = useState<RepetidoCarro | null>(null), va = useRef(false);
  const llena = (x: RepetidoCarro) => { if (!x.lineas.length) return; guardarCarrito(x.negocio, x.lineas); guardarModo(x.negocio, x.modo); };
  const pagar = (x: RepetidoCarro) => { llena(x); setR(null); router.push(`/n/${x.negocio}/pagar`); };
  const repite = async (numero: string, hoy: () => void) => {
    if (va.current) return;
    va.current = true;
    const res = await conRed(() => repetirElPedido(numero));
    va.current = false;
    if (!res.ok) { if ("apagado" in res && res.apagado) return hoy(); falla(dosIdiomas(es, res.msg.es, res.msg.en)); return; }
    const x = res.r;
    if (!("lineas" in x)) return hoy();
    if (x.cambios.length || !x.abierto || !x.lineas.length) { setR(x); return; }
    pagar(x); avisaAlLlegar(dosIdiomas(es, "El mismo pedido, con los precios de hoy", "The same order, at today's prices"));
  };
  const hoja = r ? <RepiteHoja r={r} es={es} cerrar={() => setR(null)} menu={() => { llena(r); setR(null); router.push(`/n/${r.negocio}?tab=menu`); }} pagar={() => pagar(r)} /> : null;
  return { repite, hoja };
}
