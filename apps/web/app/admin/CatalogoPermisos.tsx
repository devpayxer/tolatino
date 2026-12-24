"use client";
/* CA-7a, porción P (P6; decisiones DG y DH) · Catálogo › Permisos por estado: qué licencia cumple cada clase de permiso, en qué estados hay regla y en cuáles no. Sin regla, lo
   que pide ese permiso no se ofrece en ese estado. Un Admin (cat:encender) agrega, enciende o apaga una regla con motivo; todo queda en la auditoría. Las reglas de licor solo se
   ven aquí: se cambian en Alcohol, con dos personas. Comparado (regla 4): Thumbtack y Angi (requisito de licencia por oficio y por estado) y el catálogo de requisitos de Google
   Local Services (por categoría y zona, con los que faltan a la vista). Diseño: los bloques del Panel (PanelBloques), como Catálogo › Alcohol. */
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useState, type ReactNode } from "react";
import type { ClasePermiso, PermisosAdmin, ReglaPermiso } from "@/lib/admin-permisos";
import { ESTADOS, estadoDeKind, estadoNombre } from "@/lib/estados";
import type { ResAdm } from "./acciones-colas";
import { reglaAgregar, reglaEstado, tipoNoVence } from "./acciones-permisos";
import type { Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";

export function CatalogoPermisos({ d, desk, setConf, setToast, historial }: { d: PermisosAdmin; desk: boolean; setConf: (c: Confirmar) => void; setToast: (t: string) => void; historial: ReactNode }) {
  const { E2 } = useE2(), en = E2("", "x") === "x", bi = (x: { es: string; en: string }) => (en ? x.en || x.es : x.es), est = (k: string) => bi(estadoNombre(k));
  const [nueva, setNueva] = useState<{ clase: string; scope: string; kind: string; q: string } | null>(null);
  const [qNv, setQNv] = useState("");
  const dia = (iso: string) => new Date(iso).toLocaleDateString(en ? "en-US" : "es-US", { day: "numeric", month: "short", year: "numeric", timeZone: "America/New_York" });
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
  const bloques = (c: ClasePermiso): Bloque[] => {
    const on = c.reglas.filter((r) => r.on), fed = on.some((r) => r.scope === "US"), propios = new Set(c.reglas.map((r) => r.scope)), con = [...new Set(on.map((r) => r.scope))].filter((x) => x !== "US");
    const sin = d.estados.filter((e) => (propios.has(e.st) ? !con.includes(e.st) : !fed)), total = Object.keys(ESTADOS).length;
    return [
      { type: "group", k: bi(c.t).toUpperCase() },
      { type: "kv", cols: desk ? 4 : 2, items: [{ k: E2("SUGERIDOS QUE LO PIDEN", "SUGGESTIONS NEEDING IT"), v: `${c.sugeridos}${c.sugeridos ? E2(` · ${c.encendidos} encendidos`, ` · ${c.encendidos} on`) : ""}` }, { k: E2("SUBCATEGORÍAS ENTERAS", "WHOLE SUBCATEGORIES"), v: `${c.subs}${c.espera ? E2(` · ${c.espera} al encender su categoría`, ` · ${c.espera} when their category is on`) : ""}` }, { k: E2("LO OFRECEN", "OFFERED BY"), v: nNeg(c.negocios) },
        { k: E2("ESTADOS CON REGLA", "STATES WITH A RULE"), v: fed ? E2("Todos (federal)", "All (federal)") : `${con.length} ${E2("de", "of")} ${total}` }] },
      ...(c.reglas.length ? [{ type: "rows", cols: desk && c.reglas.length > 1 ? "repeat(2,minmax(0,1fr))" : undefined, items: c.reglas.map((r) => fila(c, r)) } as Bloque] : []),
      ...(sin.length ? [{ type: "note", tone: "warn", icon: "lock", t: E2(`Sin regla donde ya hay ciudades: ${sin.map((e) => `${estadoNombre(e.st).es} (${e.ciudades})`).join(", ")}. Allí nadie puede ofrecer lo que pide este permiso.`, `No rule where there are cities already: ${sin.map((e) => `${estadoNombre(e.st).en} (${e.ciudades})`).join(", ")}. No one can offer what needs this permit there.`) } as Bloque] : []),
      c.licor ? { type: "note", tone: "info", icon: "info", t: E2("El licor se cambia en la pestaña Alcohol, con otra persona del equipo.", "Liquor is changed in the Alcohol tab, with another team member.") }
        : { type: "acts", items: [{ l: E2("Agregar regla", "Add rule"), v: "secondary", icon: "plus", onClick: cond ?? (() => setNueva({ clase: c.clase, scope: d.estados[0]?.st ?? "US", kind: "", q: "" })) }] },
    ];
  };
  /* ── Qué tipos no vencen (1235) ── los marcados siempre a la vista; los demás, al buscarlos. */
  const qv = qNv.trim().toLowerCase(), nv = d.kinds.filter((k) => k.noVence || (qv && !k.local && `${k.t.es} ${k.t.en} ${k.key}`.toLowerCase().includes(qv))).slice(0, 30);
  const noVencen: Bloque[] = [
    { type: "group", k: E2("LICENCIAS QUE NO VENCEN", "LICENSES THAT DON’T EXPIRE") },
    { type: "note", tone: "info", icon: "calendar", t: E2("Toda licencia se verifica con su fecha. Marca aquí solo un tipo que, según quien lo da, no vence nunca.", "Every license is verified with its date. Only mark a type here if whoever issues it says it never expires.") },
    { type: "search", val: qNv, ph: E2("Buscar un tipo de licencia", "Search a license type"), onChange: (v: string) => setQNv(v), onClear: () => setQNv("") } as Bloque,
    ...(nv.length ? [{ type: "rows", cols: desk && nv.length > 1 ? "repeat(2,minmax(0,1fr))" : undefined, items: nv.map((k): Fila => ({ key: `nv:${k.key}`, icon: "law", t: bi(k.t), s: k.noVence ? E2("No vence: se verifica sin fecha", "Doesn’t expire: verified without a date") : E2("Pide fecha", "Needs a date"), m: `${k.registro.toUpperCase()}${k.sinFecha ? ` · ${k.sinFecha} ${E2("SIN FECHA", "WITHOUT A DATE")}` : ""}`, chev: false, tgOn: k.noVence,
      onTg: cond ?? (() => setConf(k.noVence
        ? { titulo: E2(`¿Volver a pedir fecha a «${k.t.es}»?`, `Require a date for “${k.t.en || k.t.es}” again?`), sub: E2("Las verificadas sin fecha que nunca tuvieron plazo cuentan 30 días más y se abre su caso en Licencias. Las que ya lo gastaron dejan de contar.", "Verified ones without a date that never had a grace period count for 30 more days, and a case opens in Licenses. Those that already used it stop counting."), cta: E2("Pedir fecha", "Require a date"), peligro: true, nota: "interna", hacer: (m) => tipoNoVence(k.key, false, m) }
        : { titulo: E2(`¿De dónde sale que «${k.t.es}» no vence?`, `What is the source that “${k.t.en || k.t.es}” doesn’t expire?`), sub: E2("Escribe la norma o el enlace oficial. Desde ahora se verifica sin fecha. Queda en la auditoría.", "Write the rule or the official link. From now on it’s verified without a date. It stays in the audit log."), cta: E2("No vence", "Doesn’t expire"), nota: "interna", hacer: (m) => tipoNoVence(k.key, true, m) })) })) } as Bloque] : qv ? [{ type: "note", tone: "info", icon: "info", t: E2("No hay un tipo así. Los que da una autoridad local siempre llevan fecha.", "There is no such type. Those issued by a local authority always carry a date.") } as Bloque] : []),
  ];
  return (
    <>
      <PanelBloques bloques={[{ type: "note", tone: "ink", icon: "law", t: E2("Un servicio que pide permiso solo sale del negocio que lo tiene verificado y vigente en su estado. Sin regla para un estado, allí no se puede comprobar y queda apagado: no se adivina.", "A service that needs a permit only shows for a business that has it verified and current in its state. Without a rule for a state, it can’t be checked there and stays off: we don’t guess.") },
        ...d.clases.flatMap(bloques), ...noVencen, { type: "group", k: E2("HISTORIAL RECIENTE", "RECENT HISTORY") }]} />
      {historial}
    </>);
}
