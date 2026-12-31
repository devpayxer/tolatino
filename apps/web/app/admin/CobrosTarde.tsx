"use client";
/* REP-1 · Super Admin › Repartidores › Cobros por decidir: el efectivo que un repartidor dijo que cobró y subió tarde (lib/cobro-tardio.ts). La lista, el caso y las
   salidas que el servidor deja; con alcohol sin revisar o cuando el repartidor no está de acuerdo, decide el equipo. */
import { useCallback, useEffect, useState, useTransition } from "react";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import type { CobroTardio } from "@/lib/cobro-tardio";
import { bloquesCobroTardio, filasCobro, type FormaCobro } from "../_cobro/bloques";
import { dlvCobroDecidir, dlvCobroDevuelto, dlvCobros, dlvCobrosDevolver } from "./acciones-repartidores";
import { Toast, useToast } from "./Colas";
import { cuandoDlv } from "./Repartidores";
import { useE2 } from "./idioma-admin";

export function CobrosTarde({ desk, numero }: { desk: boolean; numero: string | null }) {
  const { E2 } = useE2(), es = E2("es", "en") === "es", [toast, setToast] = useToast(), [pend, start] = useTransition();
  const [ver, setVer] = useState<"abiertos" | "devolver" | "decididos">("abiertos"), [sel, setSel] = useState<string | null>(null), [forma, setForma] = useState<FormaCobro | null>(null), [err, setErr] = useState("");
  const [d, setD] = useState<{ filas: CobroTardio[]; mas: string | null } | null | undefined>(undefined);
  const traer = useCallback(async (antes?: string) => {
    const o = { ...(numero ? { numero } : {}), ...(antes ? { antes } : {}) };
    const r = await (ver === "devolver" ? dlvCobrosDevolver(o) : dlvCobros({ decididos: ver === "decididos", ...o })).catch(() => null);
    setD((x) => (antes && x && r ? { filas: [...x.filas, ...r.filas], mas: r.mas } : r));
  }, [ver, numero]);
  useEffect(() => { setD(undefined); setSel(null); void traer(); }, [traer]);
  const elegido = d?.filas.find((x) => x.id === sel) ?? null;
  const B: Bloque[] = [{ type: "chips", items: ([["abiertos", E2("Por decidir", "To decide")], ["devolver", E2("Por devolver", "To give back")], ["decididos", E2("Decididos", "Decided")]] as const).map(([k, l]) => ({ l, v: ver === k ? "selected" : "filter", onClick: () => setVer(k) })) }];
  if (err) B.push({ type: "note", tone: "danger", icon: "warning", t: err });
  if (elegido) {
    B.push({ type: "note", tone: "ink", icon: "store", t: elegido.negocio.nombre });
    B.push(...bloquesCobroTardio({ E2, es, cuando: (iso) => cuandoDlv(iso, !es), x: elegido, forma, set: setForma, off: pend, devuelto: (cobro, monto) => start(async () => {
      setErr("");
      const r = await dlvCobroDevuelto(cobro, monto).catch(() => null);
      if (!r || !r.ok) { setErr(r?.mensaje ?? E2("No se pudo. Prueba otra vez.", "Could not. Try again.")); void traer(); return; }
      setSel(null); setToast(E2("Anotado como devuelto.", "Recorded as given back.")); void traer();
    }), decidir: (f) => start(async () => {
      setErr("");
      const r = await dlvCobroDecidir(f.id, f.d, f.motivo, f.d === "cobro" ? f.monto : null).catch(() => null);
      if (!r || !r.ok) { setErr(r?.mensaje ?? E2("No se pudo. Prueba otra vez.", "Could not. Try again.")); void traer(); return; }
      setForma(null); setSel(null); setToast(r.devolver ? E2("Decidido. Hay que devolverle dinero al cliente: está en «Por devolver».", "Decided. Money has to go back to the customer: see “To give back”.") : E2("Decidido. Quedó en la auditoría.", "Decided. It’s in the audit log.")); void traer();
    }) }));
    B.push({ type: "acts", items: [{ l: E2("Volver a la lista", "Back to the list"), v: "secondary", onClick: () => { setSel(null); setForma(null); } }] });
  } else if (d === undefined) B.push({ type: "note", tone: "ink", t: E2("Cargando…", "Loading…") });
  else if (d === null) B.push({ type: "note", tone: "warn", icon: "lock", t: E2("Ver los cobros pide poder editar Repartidores.", "Seeing payments needs edit access to Drivers.") });
  else if (d.filas.length) {
    B.push({ type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: filasCobro(E2, (iso) => cuandoDlv(iso, !es), d.filas, (x) => { setSel(x.id); setForma(null); setErr(""); }, true).map((f) => (ver === "decididos" ? { ...f, tag: E2("DECIDIDO", "DECIDED"), tone: "neutral" } : ver === "devolver" ? { ...f, tag: E2("DEVOLVER", "GIVE BACK") } : f)) });
    if (d.mas) B.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => void traer(d.mas!) }] });
  } else B.push({ type: "empty", icon: "check", t: ver === "decididos" ? E2("Sin cobros decididos", "No decided payments") : ver === "devolver" ? E2("Nada por devolver", "Nothing to give back") : E2("Ningún cobro por decidir", "No payments to decide"), s: E2("Aquí sale el efectivo que un repartidor dice que cobró de un pedido que ya no tenía o ya estaba cerrado.", "Cash a driver says they collected for an order they no longer had, or that was already closed, shows here.") });
  return <><PanelBloques bloques={B} h1={desk ? 26 : 22} /><Toast t={toast} desk={desk} /></>;
}
