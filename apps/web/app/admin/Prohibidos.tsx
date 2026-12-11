"use client";
/* 9w-12h3 · Super Admin › Repartidores › Lo que no se manda (plan repartidor-envios-mandao.md §6.5 «prohibidos (texto y versión), topes»). La lista de lo que no se
   puede mandar en un Envío o un Mandao (cada cosa en español y en inglés) y el tope del valor declarado. Un cambio es una versión NUEVA con su motivo (la lista es
   solo de inserción) y quien pida desde ese momento la acepta otra vez. La pantalla no decide nada: el servidor vuelve a exigir el permiso, los largos, el techo
   de $100 y la versión que se vio (lib/reparto-prohibidos.ts). Compuesta con PanelBloques y ConfirmarMotivo, como Tarifas; ninguna pieza nueva. */
import { refrescar } from "@/lib/nativo/senal";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { ItemProhibido, VistaProhibidos } from "@/lib/reparto-prohibidos";
import { prohGuardar } from "./acciones-tarifas";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";
import { cuandoDlv } from "./Repartidores";

const MAX_ITEMS = 30;
const dinero = (c: number) => `$${(c / 100).toFixed(c % 100 ? 2 : 0)}`;

export function Prohibidos({ vista }: { vista: VistaProhibidos }) {
  const router = useRouter(), desk = useAncho() >= 1024, { E2 } = useE2(), en = E2("", "x") === "x";
  const [items, setItems] = useState<ItemProhibido[]>(vista.items), [max, setMax] = useState((vista.maxCents / 100).toFixed(2));
  const [conf, setConf] = useState<Confirmar | null>(null), [revisar, setRevisar] = useState(false), [toast, setToast] = useToast();
  // Lo que llega del servidor (guardado, o recargado) vuelve a poner el formulario en lo guardado.
  useEffect(() => { setItems(vista.items); setMax((vista.maxCents / 100).toFixed(2)); }, [vista]);
  const puede = vista.puedeCambiar;
  const maxCents = /^\d{1,3}(\.\d{1,2})?$/.test(max.trim()) ? Math.round(Number(max.trim()) * 100) : null;
  const maxMal = maxCents === null || maxCents > vista.techoCents;
  const cambiaLista = JSON.stringify(items) !== JSON.stringify(vista.items), cambiaMax = maxCents !== vista.maxCents;
  const nCambios = (cambiaLista ? 1 : 0) + (cambiaMax ? 1 : 0), sucio = nCambios > 0;
  const incompleta = items.some((i) => i.es.trim().length < 2 || i.en.trim().length < 2);
  const tab = (l: string, href: string, on = false) => ({ l, on, onClick: () => router.push(href) });
  const cab: Bloque[] = [
    { type: "head", eye: E2("SUPER ADMIN · REPARTIDORES", "SUPER ADMIN · DRIVERS"), t: E2("Lo que no se manda", "What can't be sent"), h1: desk ? 26 : 22,
      s: E2("La lista que quien pide un Envío o un Mandao tiene que aceptar, y lo más que puede declarar de valor. Cada cambio es una versión nueva, con su motivo; quien pida desde ahí la acepta otra vez.", "The list that whoever requests a delivery or an errand has to accept, and the most they can declare as value. Every change is a new version, with its reason; whoever requests from then on accepts it again.") },
    { type: "tabs", items: [tab(E2("Repartidores", "Drivers"), "/admin/repartidores"), tab(E2("Incidencias", "Incidents"), "/admin/repartidores?tab=incid"), tab(E2("Tarifas", "Rates"), "/admin/repartidores/tarifas"), tab(E2("Lo que no se manda", "What can't be sent"), "/admin/repartidores/prohibidos", true), tab("DoorDash", "/admin/repartidores/doordash")] },
  ];
  const cm = <PanelBloques bloques={[{ type: "head", eye: E2("LO QUE NO SE MANDA", "WHAT CAN'T BE SENT"), t: E2("Nueva versión", "New version"), onBack: () => { setConf(null); setRevisar(false); }, h1: desk ? 26 : 22 }]} />;
  const hecho = (m: string) => { setToast(m); setConf(null); setRevisar(false); refrescar(router); };
  const guardar = (): Confirmar => ({ titulo: E2("Guardar la lista nueva", "Save the new list"), cta: E2("Guardar", "Save"),
    sub: E2("Es una versión nueva: la anterior se queda en el historial. Quien pida desde ahora lee la lista y la acepta otra vez; lo que ya se pidió se queda como se aceptó. Los Mandaos de «cada semana» terminan en su próxima vuelta: la persona lo pide otra vez con la lista nueva.", "It is a new version: the previous one stays in the history. Whoever requests from now on reads the list and accepts it again; what was already requested stays as it was accepted. “Every week” errands end at their next run: the person requests it again with the new list."),
    plantillas: [E2("El abogado pidió agregar una cosa", "The lawyer asked to add an item"), E2("Se bajó el tope del valor declarado", "The declared value limit was lowered"), E2("Aclarar el texto de una cosa", "Clarify the wording of an item")], nota: "interna",
    hacer: (m) => prohGuardar(items, maxCents ?? -1, m, vista.id) });

  if (conf) return <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>{cm}<ConfirmarMotivo c={conf} desk={desk} onBack={() => setConf(null)} onDone={(r) => hecho(r.mensaje ?? E2("Listo.", "Done."))} /><Toast t={toast} desk={desk} /></div>;
  if (revisar) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      {cm}
      <PanelBloques bloques={[{ type: "rows", k: E2("LO QUE CAMBIA", "WHAT CHANGES"), items: [
        ...(cambiaMax ? [{ key: "max", t: `${E2("Valor declarado hasta", "Declared value up to")} ${dinero(vista.maxCents)} → ${dinero(maxCents ?? 0)}`, compact: true } as Fila] : []),
        ...(cambiaLista ? [{ key: "lista", t: E2(`La lista pasa de ${vista.items.length} a ${items.length} cosas`, `The list goes from ${vista.items.length} to ${items.length} items`), compact: true } as Fila] : []),
        ...items.filter((i) => !vista.items.some((v) => v.k === i.k)).map((i): Fila => ({ key: `n${i.k}`, t: `${E2("Se agrega", "Added")}: ${E2(i.es, i.en)}`, compact: true })),
        ...vista.items.filter((v) => !items.some((i) => i.k === v.k)).map((v): Fila => ({ key: `q${v.k}`, t: `${E2("Se quita", "Removed")}: ${E2(v.es, v.en)}`, compact: true })),
        ...items.filter((i) => vista.items.some((v) => v.k === i.k && (v.es !== i.es || v.en !== i.en))).map((i): Fila => ({ key: `e${i.k}`, t: `${E2("Cambia el texto de", "The wording changes for")}: ${E2(i.es, i.en)}`, compact: true })),
      ] }]} />
      <ConfirmarMotivo c={guardar()} desk={desk} onBack={() => setRevisar(false)} onDone={(r) => hecho(r.mensaje ?? E2("Lista guardada", "List saved"))} />
      <Toast t={toast} desk={desk} />
    </div>);

  const cambiar = (k: string, campo: "es" | "en", v: string) => setItems((a) => a.map((i) => (i.k === k ? { ...i, [campo]: v.slice(0, 80) } : i)));
  const quitar = (k: string) => setItems((a) => a.filter((i) => i.k !== k));
  const agregar = () => setItems((a) => { let n = a.length + 1; while (a.some((i) => i.k === `n${n}`)) n++; return [...a, { k: `n${n}`, es: "", en: "" }]; });
  const B: Bloque[] = [...cab];
  if (!puede) B.push({ type: "note", tone: "info", icon: "lock", t: E2("Tu rol ve la lista pero no la cambia: la cambia un rol de todas las ciudades con «Planes › aprobar».", "Your role sees the list but does not change it: a role for all cities with “Plans › approve” changes it.") });
  B.push({ type: "kpis", cols: desk ? "repeat(3,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
    { k: E2("COSAS EN LA LISTA", "ITEMS ON THE LIST"), v: String(vista.items.length), bg: "var(--tl-ink)", fg: "var(--tl-white)" }, { k: E2("VALOR DECLARADO HASTA", "DECLARED VALUE UP TO"), v: dinero(vista.maxCents) },
    { k: E2("TECHO", "CEILING"), v: dinero(vista.techoCents), s: E2("no se sube: sin seguro de la mercancía", "does not go up: no merchandise insurance") }] });
  B.push({ type: "group", k: E2("VALOR DECLARADO", "DECLARED VALUE") });
  B.push({ type: "field", k: E2("HASTA (DÓLARES)", "UP TO (DOLLARS)"), val: max, onChange: (v: string) => setMax(v.replace(/[^0-9.]/g, "").slice(0, 6)), pre: "$", im: "decimal", lock: !puede,
    help: maxMal ? E2(`Escribe un monto de $0 a ${dinero(vista.techoCents)}.`, `Write an amount from $0 to ${dinero(vista.techoCents)}.`) : E2("Más que esto no se puede declarar al pedir. Una versión nueva puede bajarlo, nunca subirlo del techo.", "More than this can't be declared when requesting. A new version can lower it, never raise it above the ceiling.") });
  B.push({ type: "group", k: E2(`LO QUE NO SE MANDA · ${items.length}`, `WHAT CAN'T BE SENT · ${items.length}`) });
  items.forEach((i, n) => {
    B.push({ type: "field", k: E2(`${n + 1} · ESPAÑOL`, `${n + 1} · SPANISH`), val: i.es, onChange: (v: string) => cambiar(i.k, "es", v), lock: !puede, max: 80, count: `${i.es.length}/80` });
    B.push({ type: "field", k: E2(`${n + 1} · INGLÉS`, `${n + 1} · ENGLISH`), val: i.en, onChange: (v: string) => cambiar(i.k, "en", v), lock: !puede, max: 80, count: `${i.en.length}/80` });
    if (puede && items.length > 1) B.push({ type: "acts", items: [{ l: E2("Quitar de la lista", "Remove from the list"), v: "danger", icon: "close", onClick: () => quitar(i.k) }] });
  });
  if (puede) B.push({ type: "acts", items: [{ l: E2("Agregar una cosa", "Add an item"), v: "secondary", icon: "plus", off: items.length >= MAX_ITEMS, onClick: agregar }] });
  if (puede && sucio) B.push({ type: "note", tone: "info", icon: "info", t: E2(`${nCambios} ${nCambios === 1 ? "cambio sin guardar" : "cambios sin guardar"}`, `${nCambios} unsaved ${nCambios === 1 ? "change" : "changes"}`) });
  if (puede) B.push({ type: "acts", items: [{ l: E2("Revisar y guardar", "Review and save"), v: "primary", icon: "check", off: !sucio || maxMal || incompleta, onClick: () => setRevisar(true) }, ...(sucio ? [{ l: E2("Descartar", "Discard"), v: "secondary", onClick: () => { setItems(vista.items); setMax((vista.maxCents / 100).toFixed(2)); } }] : [])] });
  B.push({ type: "rows", k: E2("VERSIONES", "VERSIONS"), items: vista.historial.map((h, i): Fila => ({ key: `h${h.id}`, icon: "clock", t: E2(`Versión ${h.id} · ${h.items} cosas · hasta ${dinero(h.maxCents)}`, `Version ${h.id} · ${h.items} items · up to ${dinero(h.maxCents)}`),
    s: [h.quien, cuandoDlv(h.cuando, en), h.motivo].filter(Boolean).join(" · "), tag: i === 0 ? E2("VIGENTE", "CURRENT") : null, tone: "signal", chev: false })) });
  return <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: desk ? 820 : undefined }}><PanelBloques bloques={B} h1={desk ? 26 : 22} /><Toast t={toast} desk={desk} /></div>;
}
