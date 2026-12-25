"use client";
/* CA-7a, porción P (P6; decisiones DG y DH) · Catálogo › Permisos por estado: qué licencia cumple cada clase de permiso, en qué estados hay regla y en cuáles no. Sin regla, lo
   que pide ese permiso no se ofrece en ese estado. Un Admin (cat:encender) agrega, enciende o apaga una regla con motivo; todo queda en la auditoría. Las reglas de licor solo se
   ven aquí: se cambian en Alcohol, con dos personas. Comparado (regla 4): Thumbtack y Angi (requisito de licencia por oficio y por estado) y el catálogo de requisitos de Google
   Local Services (por categoría y zona, con los que faltan a la vista). Diseño: los bloques del Panel (PanelBloques), como Catálogo › Alcohol. */
import { fechaCasa } from "@/lib/zona";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { ClasePermiso, GrupoPermiso, PermisosAdmin, ReglaPermiso } from "@/lib/admin-permisos";
import { ESTADOS, estadoDeKind, estadoNombre } from "@/lib/estados";
import type { ResAdm } from "./acciones-colas";
import { grupoEstado, reglaAgregar, reglaEstado, tipoNoVence } from "./acciones-permisos";
import type { Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";

export function CatalogoPermisos({ d, desk, setConf, setToast, historial }: { d: PermisosAdmin; desk: boolean; setConf: (c: Confirmar) => void; setToast: (t: string) => void; historial: ReactNode }) {
  const router = useRouter(), { E2 } = useE2(), en = E2("", "x") === "x", bi = (x: { es: string; en: string }) => (en ? x.en || x.es : x.es), est = (k: string) => bi(estadoNombre(k));
  const [nueva, setNueva] = useState<{ clase: string; scope: string; kind: string; q: string } | null>(null);
  const dia = (iso: string) => fechaCasa(iso, !en, { day: "numeric", month: "short", year: "numeric" });
  const cond = !d.encender ? () => setToast(E2("Solo un Admin cambia las reglas de permisos.", "Only an Admin changes permit rules.")) : null;
  const nNeg = (n: number) => `${n} ${n === 1 ? E2("negocio", "business") : E2("negocios", "businesses")}`;

  /* ── Agregar una regla ── */
  if (nueva) {
    const c = d.clases.find((x) => x.clase === nueva.clase)!, sc = nueva.scope, okS = sc === "US" || !!ESTADOS[sc], q = nueva.q.trim().toLowerCase();
    const libres = d.kinds.filter((k) => { const e = estadoDeKind(k.key); return (!e || e === sc) && !c.reglas.some((r) => r.scope === sc && r.kind === k.key) && (!q || `${k.t.es} ${k.t.en} ${k.key}`.toLowerCase().includes(q)); });
    const sel = d.kinds.find((k) => k.key === nueva.kind && libres.includes(k)), set = (x: Partial<NonNullable<typeof nueva>>) => setNueva({ ...nueva, ...x });
    return <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 820 }}><PanelBloques bloques={[
      { type: "head", eye: E2("AGREGAR UNA REGLA", "ADD A RULE"), t: bi(c.t), s: E2("Qué licencia cumple este permiso, y en qué estado.", "Which license meets this permit, and in which state."), onBack: () => setNueva(null) },
      { type: "chips", k: E2("DÓNDE VALE", "WHERE IT APPLIES"), help: E2("La federal vale en todo estado que no tenga reglas propias.", "The federal one applies in every state without its own rules."), items: ["US", ...d.estados.map((e) => e.st)].map((k) => ({ l: est(k), v: sc === k ? "selected" : "filter", onClick: () => set({ scope: k, kind: "" }) })) },
      { type: "field", k: E2("OTRO ESTADO", "ANOTHER STATE"), val: sc === "US" ? "" : sc, max: 2, ph: "TX", onChange: (v) => set({ scope: v.replace(/[^A-Za-z]/g, "").toUpperCase() || "US", kind: "" }), help: okS ? est(sc) : E2("Escribe las dos letras del estado.", "Type the state’s two letters.") },
      { type: "search", val: nueva.q, ph: E2("Buscar una licencia", "Search a license"), onChange: (v: string) => set({ q: v }), onClear: () => set({ q: "" }) } as Bloque,
      ...(okS && libres.length ? [{ type: "chips", k: E2("LICENCIA QUE LO CUMPLE", "LICENSE THAT MEETS IT"), items: libres.slice(0, 24).map((k) => ({ l: bi(k.t), v: nueva.kind === k.key ? "selected" : "filter", onClick: () => set({ kind: k.key }) })) } as Bloque]
        : [{ type: "note", tone: "info", icon: "info", t: E2("No hay una licencia así en el sistema. Una licencia nueva se carga con su registro oficial antes de poder usarla en una regla.", "There is no such license in the system. A new license is loaded with its official registry before it can be used in a rule.") } as Bloque]),
      ...(sel ? [{ type: "note", tone: "warn", icon: "law", t: E2(`Con esta regla, quien tenga «${sel.t.es}» verificada podrá ofrecer en ${estadoNombre(sc).es} lo que pide este permiso. Agrégala solo con la norma del estado a la vista. Registro: ${sel.registro}.`, `With this rule, anyone with “${sel.t.en || sel.t.es}” verified can offer what needs this permit in ${estadoNombre(sc).en}. Add it only with the state’s rule in front of you. Registry: ${sel.registro}.`) } as Bloque] : []),
      { type: "acts", items: [{ l: E2("Agregar regla", "Add rule"), v: "action", icon: "check", off: !sel || !okS, onClick: () => setConf({ titulo: E2(`¿De dónde sale que en ${estadoNombre(sc).es} se cumple así?`, `What is the source for this in ${estadoNombre(sc).en}?`), sub: E2("Escribe la norma o el enlace oficial. Queda en la auditoría.", "Write the rule or the official link. It stays in the audit log."), cta: E2("Agregar", "Add"), nota: "interna", hacer: async (m): Promise<ResAdm> => { const r = await reglaAgregar(c.clase, sc, sel!.key, m); if (r.ok) setNueva(null); return r; } }) }, { l: E2("Cancelar", "Cancel"), icon: "close", onClick: () => setNueva(null) }] }]} /></div>;
  }

  /* ── La lista ── */
  const fila = (c: ClasePermiso, r: ReglaPermiso): Fila => ({ key: `${c.clase}:${r.scope}:${r.kind}`, icon: "law", t: est(r.scope), s: bi(r.t), m: `${r.registro.toUpperCase()} · ${r.quien ?? E2("DE FÁBRICA", "BUILT IN")} · ${dia(r.cuando)}`, dim: !r.on, chev: false,
    ...(c.licor ? { tag: r.on ? E2("ENCENDIDA", "ON") : E2("APAGADA", "OFF"), tone: r.on ? "signal" : "danger" } : { tgOn: r.on, onTg: cond ?? (() => setConf(r.on
      ? { titulo: E2(`¿Apagar la regla de ${estadoNombre(r.scope).es}?`, `Turn off the ${estadoNombre(r.scope).en} rule?`), sub: E2("Quien solo tiene esta licencia deja de ofrecer en ese estado lo que pide el permiso, desde este momento. La federal no la sustituye.", "Anyone with only this license stops offering what needs the permit in that state, right away. The federal one does not replace it."), cta: E2("Apagar", "Turn off"), peligro: true, nota: "interna", hacer: (m) => reglaEstado(c.clase, r.scope, r.kind, false, m) }
      : { titulo: E2(`¿Por qué se enciende la regla de ${estadoNombre(r.scope).es}?`, `Why turn on the ${estadoNombre(r.scope).en} rule?`), cta: E2("Encender", "Turn on"), nota: "interna", hacer: (m) => reglaEstado(c.clase, r.scope, r.kind, true, m) })) }) });
  // GN · Todos los sugeridos de una categoría que piden este permiso, de una vez. Encendido = no queda ninguno apagado.
  const nSug = (n: number) => `${n} ${n === 1 ? E2("sugerido", "suggestion") : E2("sugeridos", "suggestions")}`;
  const grupo = (c: ClasePermiso, g: GrupoPermiso): Fila => { const todos = !g.off, regla = c.reglas.some((r) => r.on), n = todos ? g.on : g.off; return { key: `${c.clase}:${g.cat}`, icon: "grid", t: bi(g.t), s: `${g.on} ${E2("encendidos", "on")} · ${g.off} ${E2("apagados", "off")}`, chev: false,
    ...(!g.abierta ? { m: E2("SU CATEGORÍA ESTÁ APAGADA", "ITS CATEGORY IS OFF") } : !regla ? { m: E2("SIN REGLA EN NINGÚN ESTADO", "NO RULE IN ANY STATE") } : {}),
    tgOn: todos, onTg: cond ?? (!todos && !g.abierta ? () => setToast(E2("Primero enciende la experiencia por subcategoría de esa categoría.", "First turn on that category’s experience by subcategory.")) : !todos && !regla ? () => setToast(E2("Ese permiso no tiene regla en ningún estado: nadie lo podría cumplir.", "That permit has no rule in any state: no one could meet it."))
      : () => setConf(todos
        ? { titulo: E2(`¿Apagar ${nSug(n)} de ${g.t.es}?`, `Turn off ${nSug(n)} in ${bi(g.t)}?`), sub: E2("Dejan de sugerirse. Lo que los negocios ya crearon se queda.", "They stop being suggested. What businesses already created stays."), cta: E2("Apagar", "Turn off"), peligro: true, nota: "interna", hacer: (m) => grupoEstado(c.clase, g.cat, false, n, m) }
        : { titulo: E2(`¿Encender ${nSug(n)} de ${g.t.es}?`, `Turn on ${nSug(n)} in ${bi(g.t)}?`), sub: E2("Solo los ofrece quien tenga este permiso verificado y vigente. Lo que revisa un abogado no se enciende aquí.", "Only those with this permit verified and current can offer them. What is under legal review isn’t turned on here."), cta: E2("Encender", "Turn on"), nota: "interna", hacer: (m) => grupoEstado(c.clase, g.cat, true, n, m) })) }; };
  const bloques = (c: ClasePermiso): Bloque[] => {
    const on = c.reglas.filter((r) => r.on), fed = on.some((r) => r.scope === "US"), propios = new Set(c.reglas.map((r) => r.scope)), con = [...new Set(on.map((r) => r.scope))].filter((x) => x !== "US");
    const sin = d.estados.filter((e) => (propios.has(e.st) ? !con.includes(e.st) : !fed)), total = Object.keys(ESTADOS).length;
    return [
      { type: "group", k: bi(c.t).toUpperCase() },
      { type: "kv", cols: desk ? 4 : 2, items: [{ k: E2("SUGERIDOS QUE LO PIDEN", "SUGGESTIONS NEEDING IT"), v: `${c.sugeridos}${c.sugeridos ? E2(` · ${c.encendidos} encendidos`, ` · ${c.encendidos} on`) : ""}` }, { k: E2("SUBCATEGORÍAS ENTERAS", "WHOLE SUBCATEGORIES"), v: `${c.subs}${c.espera ? E2(` · ${c.espera} al encender su categoría`, ` · ${c.espera} when their category is on`) : ""}` }, { k: E2("LO OFRECEN", "OFFERED BY"), v: nNeg(c.negocios) },
        { k: E2("ESTADOS CON REGLA", "STATES WITH A RULE"), v: fed ? E2("Todos (federal)", "All (federal)") : `${con.length} ${E2("de", "of")} ${total}` }] },
      ...(c.reglas.length ? [{ type: "rows", cols: desk && c.reglas.length > 1 ? "repeat(2,minmax(0,1fr))" : undefined, items: c.reglas.map((r) => fila(c, r)) } as Bloque] : []),
      ...(!c.licor && c.grupos.length ? [{ type: "rows", k: E2("SUGERIDOS QUE LO PIDEN, POR CATEGORÍA", "SUGGESTIONS NEEDING IT, BY CATEGORY"), cols: desk && c.grupos.length > 1 ? "repeat(2,minmax(0,1fr))" : undefined, items: c.grupos.map((g) => grupo(c, g)) } as Bloque] : []),
      ...(sin.length ? [{ type: "note", tone: "warn", icon: "lock", t: E2(`Sin regla donde ya hay ciudades: ${sin.map((e) => `${estadoNombre(e.st).es} (${e.ciudades})`).join(", ")}. Allí nadie puede ofrecer lo que pide este permiso.`, `No rule where there are cities already: ${sin.map((e) => `${estadoNombre(e.st).en} (${e.ciudades})`).join(", ")}. No one can offer what needs this permit there.`) } as Bloque] : []),
      ...(c.casas ? [{ type: "note", tone: "info", icon: "info", t: E2(`También lo necesitan ${c.casas} ${c.casas === 1 ? "negocio de Comida que dijo" : "negocios de Comida que dijeron"} «Cocino en mi casa», para todo lo que venden. Si ninguna especialidad de Comida lo pide, a ellos tampoco se les pide.`, `${c.casas} Food ${c.casas === 1 ? "business" : "businesses"} that said “I cook at home” also ${c.casas === 1 ? "needs" : "need"} it, for everything they sell. If no Food specialty asks for it, they are not asked either.`) } as Bloque] : []),
      c.licor ? { type: "note", tone: "info", icon: "info", t: E2("El licor se cambia en la pestaña Alcohol, con otra persona del equipo.", "Liquor is changed in the Alcohol tab, with another team member.") }
        : { type: "acts", items: [{ l: E2("Agregar regla", "Add rule"), v: "secondary", icon: "plus", onClick: cond ?? (() => setNueva({ clase: c.clase, scope: d.estados[0]?.st ?? "US", kind: "", q: "" })) }] },
    ];
  };
  /* ── Ninguna licencia queda sin fecha (1236) ── un tipo marcado «no vence» ya no se puede poner; si alguno lo estuviera, sale aquí para quitárselo. */
  const nv = d.kinds.filter((k) => k.noVence);
  const conFecha: Bloque[] = [
    { type: "group", k: E2("LA FECHA DE LAS LICENCIAS", "LICENSE DATES") },
    { type: "note", tone: "info", icon: "calendar", t: E2("Toda licencia se verifica con su fecha. Si el documento no trae vencimiento, se elige al verificarla: se vuelve a comprobar a los 12 meses como mucho y, si nadie la comprueba, deja de contar.", "Every license is verified with its date. If the document has no expiration date, you choose that when verifying it: it gets checked again within 12 months and, if nobody checks it, it stops counting.") },
    ...(nv.length ? [{ type: "rows", cols: desk && nv.length > 1 ? "repeat(2,minmax(0,1fr))" : undefined, items: nv.map((k): Fila => ({ key: `nv:${k.key}`, icon: "law", t: bi(k.t), s: E2("No vence: se verifica sin fecha", "Doesn’t expire: verified without a date"), m: k.registro.toUpperCase(), chev: false, tgOn: true,
      onTg: cond ?? (() => setConf({ titulo: E2(`¿Volver a pedir fecha a «${k.t.es}»?`, `Require a date for “${k.t.en || k.t.es}” again?`), sub: E2("Las verificadas sin fecha que nunca tuvieron plazo cuentan 30 días más y se abre su caso en Licencias. Las que ya lo gastaron dejan de contar.", "Verified ones without a date that never had a grace period count for 30 more days, and a case opens in Licenses. Those that already used it stop counting."), cta: E2("Pedir fecha", "Require a date"), peligro: true, nota: "interna", hacer: (m) => tipoNoVence(k.key, false, m) })) })) } as Bloque] : []),
  ];
  return (
    <>
      <PanelBloques bloques={[{ type: "note", tone: "ink", icon: "law", t: E2("Un servicio que pide permiso solo sale del negocio que lo tiene verificado y vigente en su estado. Sin regla para un estado, allí no se puede comprobar y queda apagado: no se adivina.", "A service that needs a permit only shows for a business that has it verified and current in its state. Without a rule for a state, it can’t be checked there and stays off: we don’t guess.") },
        ...(d.cambios.length ? [{ type: "group", k: E2("CAMBIARON DE TIPO · POR REVISAR", "CHANGED TYPE · TO REVIEW") }, { type: "rows", items: d.cambios.map((x): Fila => ({ key: x.id, icon: "truck", t: `${x.negocio} · ${bi(x.servicio)}`, s: E2(`Antes pedía ${x.faltan.map((y) => y.es).join(" · ")}. Sigue sin mostrarse hasta que lo revises o tenga ese permiso.`, `It used to need ${x.faltan.map((y) => y.en).join(" · ")}. It stays hidden until you review it or it has that permit.`), onClick: () => router.push(`/admin/negocios/${x.biz}?tab=vende`) })) }] as Bloque[] : []),
        ...d.clases.flatMap(bloques), ...conFecha, { type: "group", k: E2("HISTORIAL RECIENTE", "RECENT HISTORY") }]} />
      {historial}
    </>);
}
