"use client";
/* 9j · Super Admin › Sistema › Flags (prototipo secSys «flags»; lib/sistema/flags.ts): cada interruptor con su estado, su alcance y quién lo cambió.
   Los que tienen su pantalla llevan ahí; los demás se encienden o apagan aquí con motivo; los «por ciudad o porcentaje» (scopable) se acotan con el
   editor. Compuesto con PanelBloques y ConfirmarMotivo (patrón 2ao). ES/EN por el idioma del admin. */
import { refrescar } from "@/lib/nativo/senal";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Alcance, CiudadFlag, FlagAdm } from "@/lib/sistema/flags";
import { flagGuardar } from "./acciones-sistema";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { PestanasSistema } from "./sistema/Pestanas";
import { cuandoL, par, selectorIdioma, type L } from "./TextosComun";
import { enteroDe, leerEntero, malEscrito, tecleo, cajaCantidad } from "@/lib/dinero-comun";

/* 9w-p1 · El grupo «Repartidor independiente, Envíos y Mandao»: los interruptores reparto.* con su nombre en ES/EN (el `note` de la base es de una sola lengua). Cada uno se
   enciende por ciudad (por eso se abren con el editor); todos nacen apagados. */
const REPARTO = (E2: (a: string, b: string) => string): Record<string, { t: string; n: string }> => ({
  "reparto.independientes": { t: E2("Repartidores independientes", "Independent drivers"), n: E2("El alta del independiente: documentos, antecedentes y banco.", "The independent sign-up: documents, background check and bank.") },
  "repartidor.dinero": { t: E2("Dinero del independiente", "Independent driver money"), n: E2("Cuentas de pago, cobro por tramo y pago del lunes del independiente.", "Payment accounts, per-leg charges and the Monday payout for independent drivers.") },
  "reparto.envios": { t: E2("Envíos de los negocios", "Business shipments"), n: E2("Llevar, recoger e ida y vuelta desde el panel.", "Deliver, pick up and round trips from the dashboard.") },
  "reparto.mandao": { t: E2("Mandao", "Mandao"), n: E2("Mandar algo de persona a persona.", "Send something person to person.") },
  "reparto.chat_cliente": { t: E2("Chat del cliente con su repartidor", "Customer chat with their driver"), n: E2("El cliente le escribe a su repartidor, con la entrega activa.", "The customer writes to their driver while the delivery is active.") },
  "reparto.llamada_oculta": { t: E2("Llamada con número oculto", "Hidden-number call"), n: E2("Llamar al repartidor o a la otra persona sin ver su número.", "Call the driver or the other person without seeing their number.") },
  "repartidor.cobrar_ahora": { t: E2("Cobrar ahora del independiente", "Independent «Cash out now»"), n: E2("El pago al momento del repartidor independiente, con su cargo.", "The independent driver's instant payout, with its fee.") },
});
/* 9al-7 · El grupo «Alcohol» (plan alcohol §7.6): alcohol.* por ciudad, todos apagados de fábrica. Mientras el candado de producción esté puesto (§4.5,
   motivo 1) encenderlos no vende nada en producción; aquí solo se nombran en ES/EN y se agrupan. */
const ALCOHOL = (E2: (a: string, b: string) => string): Record<string, { t: string; n: string }> => ({
  "alcohol.venta": { t: E2("Venta de alcohol", "Alcohol sales"), n: E2("Recoger en el local, con licencia vigente y la edad declarada.", "Pickup at the store, with a current license and declared age.") },
  "alcohol.entrega": { t: E2("Entrega de alcohol", "Alcohol delivery"), n: E2("Llevar alcohol a domicilio, con identificación en la puerta.", "Deliver alcohol, with ID checked at the door.") },
  "alcohol.noche": { t: E2("Vida nocturna con alcohol", "Nightlife with alcohol"), n: E2("Bebidas de bares y discotecas, siempre consumo en el local.", "Drinks from bars and clubs, always consumed on site.") },
  "alcohol.drive": { t: E2("Alcohol por DoorDash Drive", "Alcohol through DoorDash Drive"), n: E2("Solo con la adenda de alcohol, el permiso del Super Admin y el consentimiento del cliente.", "Only with the alcohol addendum, Super Admin approval and customer consent.") },
});
/* P-1 · Los interruptores de Tiendas con su nombre en ES/EN. */
const TIENDAS = (E2: (a: string, b: string) => string): Record<string, { t: string; n: string }> => ({
  "tiendas.pago_recoger": { t: E2("Pagar en línea lo que se recoge", "Pay online for pickup"), n: E2("Las tiendas pueden cobrar con tarjeta los apartados que se recogen; se cobra al entregar.", "Stores can charge pickup holds by card; charged at handover.") },
});
/* Ig-7 · El aviso de velorio, con su nombre y qué pasa al apagarlo. */
const IGLESIAS = (E2: (a: string, b: string) => string): Record<string, { t: string; n: string }> => ({
  "iglesias_velorio": { t: E2("Avisos de velorio", "Funeral notices"), n: E2("Funerarias con licencia e iglesias verificadas. Apagado, ninguno se publica ni se ve; quitar, cerrar y borrar siguen.", "Licensed funeral homes and verified churches. Off, none is posted or shown; removing, closing and deleting keep working.") },
});
/* A-2 · El interruptor del panel en vivo, con su nombre y qué pasa al apagarlo (el `note` de la base es de una sola lengua). */
const PANEL = (E2: (a: string, b: string) => string): Record<string, { t: string; n: string }> => ({
  "panel.en_vivo": { t: E2("Panel en vivo y con sonido", "Live dashboard with sound"), n: E2("Apagado, el panel del negocio vuelve a actualizarse solo al recargar y no suena.", "Off, the business dashboard only updates on reload again and stays silent.") },
});
export function SistemaFlags({ flags, ciudades, l, editar }: { flags: FlagAdm[]; ciudades: CiudadFlag[]; l: L; editar: boolean }) {
  const { E2 } = par(l), cuando = cuandoL(l), router = useRouter(), w = useAncho(), desk = w >= 1024;
  const [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast();
  const [sel, setSel] = useState<FlagAdm | null>(null);
  const [on, setOn] = useState(true), [scope, setScope] = useState<Alcance>("all"), [cities, setCities] = useState<string[]>([]), [pct, setPct] = useState("10");
  const nombre = (id: string) => ciudades.find((c) => c.id === id)?.name ?? id;
  const alcance = (f: Pick<FlagAdm, "scope" | "cities" | "percent">) => f.scope === "all" ? E2("Todas las ciudades", "All cities")
    : f.scope === "city" ? f.cities.map(nombre).join(", ") : `${f.percent} %${f.cities.length ? ` ${E2("en", "in")} ${f.cities.map(nombre).join(", ")}` : ` ${E2("de todas las ciudades", "of all cities")}`}`;
  const hecho = (m: string) => { setToast(m); setConf(null); setSel(null); refrescar(router); };
  const guardar = (f: FlagAdm, c: { enabled: boolean; scope: Alcance; cities: string[]; percent: number }, titulo: string) => setConf({
    titulo, cta: E2("Guardar", "Save"), sub: E2("Aplica al momento en todos los procesos. Queda en la auditoría con tu motivo.", "Applies right away in every process. It goes in the audit log with your reason."),
    plantillas: [E2("Prueba con pocas personas antes de abrirlo a todos.", "Test with a few people before opening it to everyone."), E2("Se apaga mientras se arregla un problema.", "Turned off while a problem is fixed.")],
    nota: "interna", hacer: async (m) => { const r = await flagGuardar(f.key, c.enabled, c.scope, c.cities, c.percent, m); return r.ok ? { ok: true, mensaje: E2(r.msg.es, r.msg.en) } : { ok: false, mensaje: E2(r.msg.es, r.msg.en) }; },
  });
  const cab: Bloque[] = [
    { type: "head", eye: E2("SUPER ADMIN · SISTEMA", "SUPER ADMIN · SYSTEM"), t: E2("Flags", "Flags"), h1: desk ? 26 : 22,
      s: E2("Los interruptores de la plataforma: qué está encendido, dónde y para cuántos. Cada cambio pide motivo y queda en la auditoría.", "The platform switches: what is on, where and for how many. Every change asks for a reason and goes in the audit log.") },
    selectorIdioma(l, router),
  ];
  if (conf) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <ConfirmarMotivo c={conf} desk={desk} onBack={() => setConf(null)} onDone={(r) => hecho(r.mensaje ?? E2("Listo.", "Done."))} />
      <Toast t={toast} desk={desk} />
    </div>);
  if (sel) {
    const B: Bloque[] = [
      { type: "head", eye: E2("SISTEMA · FLAGS", "SYSTEM · FLAGS"), t: sel.key, s: sel.note ?? undefined, onBack: () => setSel(null), h1: desk ? 26 : 22 },
      { type: "chips", k: E2("INTERRUPTOR", "SWITCH"), items: [{ l: E2("Encendido", "On"), v: on ? "selected" : "filter", onClick: () => setOn(true) }, { l: E2("Apagado", "Off"), v: !on ? "selected" : "filter", onClick: () => setOn(false) }] },
      { type: "chips", k: E2("ALCANCE", "SCOPE"), items: ([["all", E2("Todas las ciudades", "All cities")], ["city", E2("Por ciudad", "By city")], ["percent", E2("Por porcentaje", "By percentage")]] as [Alcance, string][])
        .map(([k, t]) => ({ l: t, v: scope === k ? "selected" : "filter", onClick: () => setScope(k) })) },
    ];
    if (scope !== "all") B.push({ type: "chips", k: scope === "city" ? E2("CIUDADES", "CITIES") : E2("CIUDADES (NINGUNA = TODAS)", "CITIES (NONE = ALL)"),
      items: ciudades.map((c) => ({ l: c.name, v: cities.includes(c.id) ? "selected" : "filter", onClick: () => setCities((x) => (x.includes(c.id) ? x.filter((y) => y !== c.id) : [...x, c.id])) })) });
    if (scope === "percent") B.push(cajaCantidad(E2, { k: E2("PORCENTAJE DE PERSONAS (1 A 99)", "PERCENTAGE OF PEOPLE (1 TO 99)"), val: pct, decimales: 0, cero: false, suf: "%", min: 1, max: 99, help: E2("La misma persona cae siempre del mismo lado: subir de 10 a 20 % suma personas, nunca cambia a las que ya lo tenían.", "The same person always lands on the same side: going from 10 to 20% adds people, it never changes those who already had it."), onChange: (v) => setPct(v) }));
    B.push({ type: "note", tone: "info", icon: "info", t: E2(`Ahora: ${sel.enabled ? "encendido" : "apagado"} · ${alcance(sel)}.`, `Now: ${sel.enabled ? "on" : "off"} · ${alcance(sel)}.`) },
      { type: "acts", items: [{ l: E2("Guardar", "Save"), v: "action", off: (scope === "city" && !cities.length) || (scope === "percent" && !(enteroDe(pct) >= 1 && enteroDe(pct) <= 99)),
        onClick: () => guardar(sel, { enabled: on, scope, cities: scope === "all" ? [] : cities, percent: scope === "percent" ? enteroDe(pct) : enteroDe(pct, 0) || 0 }, E2(`Cambiar ${sel.key}`, `Change ${sel.key}`)) }] });
    return <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}><PanelBloques bloques={B} /><Toast t={toast} desk={desk} /></div>;
  }
  const RP = { ...REPARTO(E2), ...ALCOHOL(E2) }, reparto = flags.filter((f) => REPARTO(E2)[f.key]), alcohol = flags.filter((f) => f.key.startsWith("alcohol."));
  const NOM = { ...RP, ...TIENDAS(E2), ...IGLESIAS(E2), ...PANEL(E2) };
  const grupos = [reparto, alcohol, flags.filter((f) => !RP[f.key] && !f.key.startsWith("alcohol."))].filter((g) => g.length);
  const abrir = (f: FlagAdm) => { setSel(f); setOn(f.enabled); setScope(f.scope); setCities(f.cities); setPct(String(f.scope === "percent" ? f.percent : 10)); };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <PanelBloques bloques={cab} h1={desk ? 26 : 22} />
      <PestanasSistema on="flags" l={l} />
      <PanelBloques bloques={[
        { type: "note", tone: "info", icon: "info", t: E2("Los que tienen su pantalla (El Compa, las apps, Push, las fichas, el pie de la web) se cambian ahí. Por ciudad o por porcentaje solo los que el código lee persona por persona.", "Those with their own screen (El Compa, the apps, Push, the listings, the web footer) are changed there. By city or percentage only those the code reads person by person.") },
        ...grupos.map((g) => ({ type: "rows" as const, k: g === reparto ? E2("REPARTIDOR INDEPENDIENTE, ENVÍOS Y MANDAO", "INDEPENDENT DRIVERS, SHIPMENTS AND MANDAO") : g === alcohol ? E2("ALCOHOL · APAGADO EN PRODUCCIÓN HASTA QUITAR EL CANDADO", "ALCOHOL · OFF IN PRODUCTION UNTIL THE LOCK IS REMOVED") : E2(`${g.length} INTERRUPTORES`, `${g.length} FLAGS`), cols: desk ? "repeat(auto-fill,minmax(360px,1fr))" : undefined, items: g.map((f) => ({
          key: f.key, icon: "bolt", t: NOM[f.key] ? `${NOM[f.key]!.t} · ${f.key}` : f.key,
          s: f.segundaEtapa ? `${NOM[f.key] ? NOM[f.key]!.n + " · " : ""}${E2("Segunda etapa: no se enciende mientras el reparto esté en la etapa 1 (repartidor del negocio y DoorDash Drive). Lo cambia una migración con la decisión del fundador.", "Second stage: it cannot be turned on while delivery is in stage 1 (the business's own driver and DoorDash Drive). A migration changes it, on the founder's decision.")}` : `${NOM[f.key] ? NOM[f.key]!.n : f.note ?? ""}${NOM[f.key] || f.note ? " · " : ""}${f.duenio ? `${E2("Se cambia en", "Changed in")} ${E2(f.duenio.t.es, f.duenio.t.en)}` : alcance(f)}${f.por ? ` · ${f.por} · ${cuando(f.at)}` : ""}`,
          tag: f.segundaEtapa ? E2("SEGUNDA ETAPA", "SECOND STAGE") : !f.enabled ? E2("APAGADO", "OFF") : f.scope === "all" ? E2("ENCENDIDO", "ON") : f.scope === "city" ? E2("POR CIUDAD", "BY CITY") : `${f.percent} %`,
          tone: !f.enabled ? "neutral" : f.scope === "all" ? "signal" : "action",
          dim: f.segundaEtapa || undefined,
          tgOn: f.duenio || f.scopable || f.segundaEtapa ? undefined : f.enabled,
          onTg: editar && !f.duenio && !f.scopable && !f.segundaEtapa ? () => { setSel(f); guardar(f, { enabled: !f.enabled, scope: "all", cities: [], percent: 100 }, f.enabled ? E2(`Apagar ${f.key}`, `Turn off ${f.key}`) : E2(`Encender ${f.key}`, `Turn on ${f.key}`)); } : undefined,
          chev: !!f.duenio || (editar && f.scopable && !f.segundaEtapa),
          onClick: f.duenio ? () => router.push(f.duenio!.href) : editar && f.scopable && !f.segundaEtapa ? () => abrir(f) : undefined,
        })) })),
      ]} />
      <Toast t={toast} desk={desk} />
    </div>);
}
