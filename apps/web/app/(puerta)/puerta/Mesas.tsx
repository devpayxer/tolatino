"use client";
/* To'Latino Puerta · Mesas (pantallas 29 y 30 aprobadas): la lista de mesas de la noche con quién llegó y qué falta entregar, y una mesa con su llegada,
   su número y lo entregado (pieza Entregas de @tolatino/ui). Todo sale del sistema: bloques de PanelBloques + la pieza. Aquí solo se arman los
   bloques; los datos y las acciones al servidor las lleva Puerta.tsx (la base decide: tope de entregas, un número por grupo, llegada una sola vez).
   El portero no ve lo que pagó la mesa: nombre + inicial, zona, cuántos entraron y cuánto se entregó. */
import { Entregas, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import type { GrupoMesa, MesasApp } from "@/lib/puerta-app";
import { MOTIVOS_DESHACER } from "@/lib/puerta-comun";

type Dos = (a: string, b: string) => string;
export type EstadoMesa = "sin" | "llegando" | "falta" | "completa";

/* Cómo está una mesa: SIN LLEGAR (nadie entró ni se marcó), LLEGANDO (entraron algunos o falta marcar su llegada), FALTA ENTREGAR (llegó entera y queda
   algo por entregar) o COMPLETA (llegó entera, marcada y todo entregado). */
export function estadoMesa(g: GrupoMesa): EstadoMesa {
  const pend = g.entregas.some((x) => x.dados < x.de), entera = g.entraron >= g.de;
  if (g.llego && entera && !pend) return "completa";
  if (g.llego && entera && pend) return "falta";
  if (g.entraron > 0 || g.llego) return "llegando";
  return "sin";
}
const faltan = (g: GrupoMesa) => g.entregas.filter((x) => x.dados < x.de);

export { MOTIVOS_DESHACER };

export type MesasP = {
  E2: Dos; es: boolean; M: MesasApp; grupo: string | null; filtro: string; ocupado: boolean;
  deshacer: { id: string; motivo: string } | null;
  /* La nota para el equipo mientras se escribe (de qué mesa y el texto); «Listo» la guarda si cambió. */
  nota: { id: string; t: string } | null; setNota: (n: { id: string; t: string } | null) => void; guardarNota: (g: GrupoMesa, t: string) => void;
  setGrupo: (id: string | null) => void; setFiltro: (f: string) => void; atras: () => void;
  darNumero: (g: GrupoMesa, n: number) => void; llegada: (g: GrupoMesa) => void; pedirDeshacer: (g: GrupoMesa) => void;
  elegirMotivo: (m: string) => void; confirmarDeshacer: () => void; cancelarDeshacer: () => void;
  entregar: (g: GrupoMesa, i: number, delta: 1 | -1) => void;
};

export function bloquesMesas(p: MesasP): Bloque[] {
  const { E2, M } = p, g = p.grupo ? M.grupos.find((x) => x.id === p.grupo) ?? null : null;
  if (g) return bloquesUna(p, g);
  const B: Bloque[] = [{ type: "head", t: E2("Mesas", "Tables"), s: E2("Marca la llegada de cada mesa y lo que le entregas. El organizador lo ve al momento.", "Mark each table as arrived and what you hand out. The organizer sees it right away.") }];
  if (!M.grupos.length) return [...B, { type: "empty", icon: "drink", t: E2("No hay mesas vendidas en esta fecha", "No tables sold for this date"), s: "" }];
  // Las cifras: cuántas mesas llegaron y, de cada cosa que se entrega (hasta dos), cuánto va.
  const llegaron = M.grupos.filter((x) => x.llego).length;
  const porTipo = M.tipos.slice(0, 2).map((t) => { const e = M.grupos.flatMap((x) => x.entregas.filter((y) => y.tipo === t.id)); return { t, dados: e.reduce((a, y) => a + y.dados, 0), de: e.reduce((a, y) => a + y.de, 0) }; }).filter((x) => x.de > 0);
  B.push({ type: "kpis", cols: `repeat(${1 + porTipo.length},minmax(0,1fr))`, items: [
    { k: E2("LLEGARON", "ARRIVED"), v: String(llegaron), s: E2(`de ${M.grupos.length} mesas`, `of ${M.grupos.length} tables`), bg: "var(--tl-ink)", fg: "var(--tl-white)" },
    ...porTipo.map((x) => ({ k: x.t.nombre.toUpperCase(), v: String(x.dados), s: E2(`de ${x.de}`, `of ${x.de}`) }))] });
  const sin = M.grupos.filter((x) => estadoMesa(x) === "sin").length, pend = M.grupos.filter((x) => x.llego && faltan(x).length > 0).length;
  B.push({ type: "chips", items: ([["todas", E2(`Todas · ${M.grupos.length}`, `All · ${M.grupos.length}`)], ["sin", E2(`Sin llegar · ${sin}`, `Not here · ${sin}`)], ["falta", E2(`Falta entregar · ${pend}`, `Handouts left · ${pend}`)]] as const)
    .map(([k, l]) => ({ l, v: p.filtro === k ? "selected" : "filter", onClick: () => p.setFiltro(k) })) });
  const L = M.grupos.filter((x) => p.filtro === "sin" ? estadoMesa(x) === "sin" : p.filtro === "falta" ? x.llego && faltan(x).length > 0 : true);
  B.push(L.length ? { type: "rows", k: E2("MESAS DE ESTA NOCHE", "TONIGHT’S TABLES"), items: L.map((x): Fila => {
    const e = estadoMesa(x), f = faltan(x);
    const [tag, tone] = e === "completa" ? [E2("COMPLETA", "DONE"), "signal"] : e === "falta" ? [E2("FALTA ENTREGAR", "HANDOUTS LEFT"), "pro"] : e === "llegando" ? [E2("LLEGANDO", "ARRIVING"), "action"] : [E2("SIN LLEGAR", "NOT HERE"), "neutral"];
    return { key: x.id, icon: e === "completa" ? "check" : "drink", ...(e === "completa" ? { ibg: "rgba(0,229,196,.18)", ifg: "var(--tl-open-text)" } : {}),
      t: x.numero ? E2(`${x.nombre} · Mesa ${x.numero}`, `${x.nombre} · Table ${x.numero}`) : x.nombre,
      s: [x.zona, x.entraron > 0 || x.llego ? E2(`entraron ${x.entraron} de ${x.de}`, `${x.entraron} of ${x.de} in`) : E2(`${x.de} personas`, `${x.de} people`), !x.numero ? E2("sin número de mesa", "no table number") : null,
        e === "completa" ? E2("todo entregado", "all handed out") : x.llego && f.length ? E2(`falta ${f.map((y) => `${y.nombre} (${y.de - y.dados})`).join(", ")}`, `left: ${f.map((y) => `${y.nombre} (${y.de - y.dados})`).join(", ")}`) : null].filter(Boolean).join(" · "),
      tag, tone, chev: true, compact: true, onClick: () => p.setGrupo(x.id) };
  }) } : { type: "empty", icon: "drink", t: E2("Ninguna mesa con ese filtro", "No tables with that filter"), s: "" });
  return B;
}

function bloquesUna(p: MesasP, g: GrupoMesa): Bloque[] {
  const { E2, M } = p, z = M.zonas.find((x) => x.id === g.mesa) ?? null, B: Bloque[] = [];
  B.push({ type: "head", eye: E2(`${g.zona.toUpperCase()} · ${g.de} ${g.de === 1 ? "PERSONA" : "PERSONAS"}`, `${g.zona.toUpperCase()} · ${g.de} ${g.de === 1 ? "PERSON" : "PEOPLE"}`), t: g.nombre,
    s: E2(`Entraron ${g.entraron} de ${g.de} · a nombre de ${g.nombre}`, `${g.entraron} of ${g.de} in · under ${g.nombre}`), onBack: p.atras });
  B.push({ type: "rows", items: [{ key: "ll", icon: "check", ...(g.llego ? { ibg: "rgba(0,229,196,.18)", ifg: "var(--tl-open-text)" } : {}), t: E2("Llegó la mesa", "The table arrived"),
    s: g.llego ? (g.llegoPuerta ? E2(`${g.llego} · la marcó ${g.llegoQuien ?? "—"} en ${g.llegoPuerta}`, `${g.llego} · marked by ${g.llegoQuien ?? "—"} at ${g.llegoPuerta}`)
      : E2(`${g.llego} · la marcó ${g.llegoQuien ?? "—"} desde el panel`, `${g.llego} · marked by ${g.llegoQuien ?? "—"} from the dashboard`)) : E2("Márcala cuando llegue al lugar", "Mark it when it gets to its spot"), compact: true, tgOn: !!g.llego, tgBusy: p.ocupado,
    onTg: () => (g.llego ? p.pedirDeshacer(g) : p.llegada(g)) }] });
  if (p.deshacer?.id === g.id) {
    B.push({ type: "chips", k: E2("¿POR QUÉ SE DESHACE?", "WHY IS IT BEING UNDONE?"), items: MOTIVOS_DESHACER.map((o) => ({ l: p.es ? o.l.es : o.l.en, v: p.deshacer!.motivo === o.k ? "selected" : "filter", onClick: () => p.elegirMotivo(o.k) })) });
    B.push({ type: "acts", items: [{ l: E2("Deshacer la llegada", "Undo the arrival"), v: "primary", icon: "check", off: p.ocupado || !p.deshacer.motivo, onClick: p.confirmarDeshacer }, { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: p.cancelarDeshacer }] });
  }
  if (z) B.push({ type: "chips", k: g.numero ? E2(`${z.zona.toUpperCase()} · MESA ${g.numero}`, `${z.zona.toUpperCase()} · TABLE ${g.numero}`) : E2(`TIENE MESA · ${z.zona.toUpperCase()} · ¿CUÁL LE DAS?`, `HAS A TABLE · ${z.zona.toUpperCase()} · WHICH ONE?`),
    help: `${E2("OCUPADAS", "TAKEN")}: ${z.ocupadas.filter((n) => n !== g.numero).join(", ") || E2("ninguna", "none")}`,
    items: Array.from({ length: z.cantidad }, (_, i) => i + 1).map((n) => ({ l: String(n), v: g.numero === n ? "selected" : "filter", onClick: () => p.darNumero(g, n) })) });
  if (g.entregas.length) B.push({ type: "pieza", el: <Entregas k={E2("LO QUE SE LE ENTREGA", "WHAT TO HAND OUT")} menos={E2("Uno menos", "One fewer")} mas={E2("Uno más", "One more")}
    items={g.entregas.map((x) => { const t = M.tipos.find((y) => y.id === x.tipo); return { icon: t?.por === "mesa" ? "drink" : "ticket", t: x.nombre,
      s: t ? (t.por === "mesa" ? E2(t.cantidad === 1 ? "Uno por mesa" : `${t.cantidad} por mesa`, t.cantidad === 1 ? "One per table" : `${t.cantidad} per table`) : E2(t.cantidad === 1 ? "Una por persona" : `${t.cantidad} por persona`, t.cantidad === 1 ? "One per person" : `${t.cantidad} per person`)) : "", n: x.dados, de: x.de }; })}
    onMenos={(i) => p.entregar(g, i, -1)} onMas={(i) => p.entregar(g, i, 1)} /> });
  else B.push({ type: "note", tone: "info", icon: "info", t: E2("El negocio no puso nada para entregar a esta mesa.", "The business set nothing to hand out to this table.") });
  // Nota para el equipo (opcional, hasta 120; sin teléfonos: lo revisa la base). Queda quién la escribió y desde qué puerta.
  const nota = p.nota?.id === g.id ? p.nota.t : g.nota;
  B.push({ type: "field", k: E2("NOTA PARA EL EQUIPO · OPCIONAL", "NOTE FOR THE TEAM · OPTIONAL"), val: nota, area: true, rows: 2, max: 120, count: `${nota.length}/120`,
    onChange: (v: string) => p.setNota({ id: g.id, t: v.slice(0, 120) }) });
  B.push({ type: "acts", items: [{ l: E2("Listo", "Done"), v: "primary", icon: "check", off: p.ocupado,
    onClick: () => (p.nota?.id === g.id && p.nota.t.trim() !== g.nota ? p.guardarNota(g, p.nota.t) : p.atras()) }] });
  B.push({ type: "note", tone: "ink", icon: "lock", t: E2("Aquí no se cobra ni se ve lo que pagó la mesa. Queda anotado quién entregó cada cosa y a qué hora.", "Nothing is charged here and you do not see what the table paid. Who handed out each thing and when is logged.") });
  return B;
}
