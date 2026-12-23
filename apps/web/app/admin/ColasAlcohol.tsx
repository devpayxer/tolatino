"use client";
/* 9al-7 (BQ; plan docs/diseno/plan/alcohol.md §7.2; maqueta app/diseno-alcohol/AlcoholAdmin.tsx › ColasLicencias, Rechazar, ColaAlc) · El alcohol en Colas:
   (1) Licencias › una licencia de LICOR: se compara con el registro del PLCB y vale solo con dos personas (paso 1: una persona anota lo que dice el
       registro; paso 2: OTRA lo confirma). Rechazar o revocar, con motivo para el negocio.
   (2) Alcohol (alc): lo que el sistema marcó solo; cerrar sin acción o quitar el alcohol a la cuenta (con apelación, salvo orden legal).
   Se compone con las piezas de siempre (PanelBloques, ConfirmarMotivo). El servidor vuelve a exigir todo (app/admin/acciones-alcohol.ts y la base). */
import { useState } from "react";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import type { Caso } from "@/lib/admin-colas";
import type { ResAdm } from "./acciones-colas";
import { alcCasoCerrar, alcPropuestaCancelar, licAlcConfirmar, licAlcProponer, licAlcRechazar, licAlcRevocar } from "./acciones-alcohol";
import { CASO_ALC, MOTIVO_CUENTA, MOTIVO_RECHAZO_LIC, MOTIVO_REVOCAR_LIC, RESULTADO_ID_CORTO, fechaDeIso, fechaIso, fechaTecleada } from "@/lib/admin-alcohol-comun";
import { ESTADO_LICENCIA_ALCOHOL, EVENTO_LICENCIA_ALCOHOL } from "@/lib/alcohol-comun";
import type { Confirmar } from "./Colas";
import { fechaCasa, fechaConSigla } from "@/lib/zona";

type EF = (es: string, en: string) => string;
const ES: EF = (es) => es;
type Acc = { l: string; v?: string; icon?: string; off?: boolean; onClick: () => void };
type Ctx = { setConf: (c: Confirmar) => void; run: (f: () => Promise<ResAdm>, after?: (r: ResAdm) => void) => void; fuera: () => void; usuario: (id: string) => void; negocio: (id: string) => void; E2?: EF };
const DIA_HORA: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" };
const cuando = (d: string, en: boolean) => fechaCasa(d, !en, DIA_HORA);
const cuandoLugar = (d: string, en: boolean, tz: string) => fechaConSigla(d, !en, tz, DIA_HORA);
const dia = (iso: string, en: boolean) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(en ? "en-US" : "es-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
type LicAlc = NonNullable<Extract<Caso, { alcLic?: unknown }>["alcLic"]>;
type AlcCaso = NonNullable<Extract<Caso, { alc?: unknown }>["alc"]>;

export function tituloAlcohol(k: Caso, E2: EF = ES): string | null {
  if (k.queue === "alc" && "alc" in k) return `${E2("Alcohol", "Alcohol")} · ${k.alc?.nombre ?? E2("Vecino", "Neighbor")}`;
  if (k.queue === "lic" && "alcLic" in k && k.alcLic) return `${E2("Licencia de licor", "Liquor license")} · ${k.alcLic.nombre}`;
  return null;
}

export function cuerpoAlcohol(k: Caso, x: Ctx): { bloques: Bloque[]; acts: Acc[]; extra: React.ReactNode } | null {
  const E2 = x.E2 ?? ES, en = E2("", "x") === "x";
  if (k.queue === "lic" && "alcLic" in k && k.alcLic) return licencia(k.alcLic, k.id, "puedeLicAlc" in k && !!k.puedeLicAlc, "licencia" in k ? k.licencia?.url ?? null : null, x, E2, en);
  if (k.queue === "alc" && "alc" in k) return caso(k.alc, k.id, "puedeQuitarAlc" in k && !!k.puedeQuitarAlc, x, E2, en);
  return null;
}

/* ── (1) La licencia de licor ── */
function licencia(a: LicAlc, caso: string, puede: boolean, registro: string | null, x: Ctx, E2: EF, en: boolean) {
  const l = a.lic, p = a.propuesta;
  const permisos = [E2("Cerveza", "Beer"), ...(l.vino ? [E2("Vino", "Wine")] : []), ...(l.rtd ? [E2("Cocteles listos", "Ready-to-drink")] : []), ...(l.domingo ? [E2("Domingo", "Sunday")] : []), ...(l.transportista ? [E2("Transportista", "Transporter")] : [])].join(" · ");
  const tipoL = (t: string) => { const y = a.tipos.find((z) => z.key === t); return y ? E2(y.t.es, y.t.en) : t; };
  const renov = l.renovacion;
  const bloques: Bloque[] = [
    { type: "kv", cols: 2, items: [{ k: "LID", v: l.lid ?? "—" }, { k: E2("NÚMERO", "NUMBER"), v: l.numero ?? "—" }, { k: E2("TIPO QUE DICE", "TYPE CLAIMED"), v: tipoL(l.tipo) },
      { k: E2("PERMISOS QUE DICE", "PERMITS CLAIMED"), v: permisos }, { k: renov ? E2("VENCE · RENOVACIÓN", "EXPIRES · RENEWAL") : E2("VENCE", "EXPIRES"), v: dia(renov ? renov.vence : l.vence, en) },
      { k: E2("ESTADO HOY", "STATUS TODAY"), v: E2(ESTADO_LICENCIA_ALCOHOL[l.estado].es, ESTADO_LICENCIA_ALCOHOL[l.estado].en) }, { k: E2("LA ENVIÓ", "SENT BY"), v: a.subio ?? "—" }] },
    { type: "timeline", k: E2("VERIFICACIÓN", "VERIFICATION"), items: [
      { t: E2("El negocio la envió", "The business sent it"), s: ((h) => (h ? cuandoLugar(h.at, en, a.tz) : undefined))(a.historial.find((h) => h.kind === "enviada")) },
      p ? { t: E2(`${p.quien} la comparó con el registro del PLCB`, `${p.quien} matched it against the PLCB registry`), s: `${E2("Paso 1 de 2", "Step 1 of 2")} · ${cuando(p.at, en)}${p.motivo ? ` · ${p.motivo}` : ""}` }
        : { t: E2("Comparar el LID, el nombre y el vencimiento con el registro del PLCB", "Match the LID, name and expiration against the PLCB registry"), s: E2("Paso 1 de 2 · lo hace una persona", "Step 1 of 2 · done by one person"), now: true },
      { t: E2("Otra persona lo confirma", "Another person confirms"), s: E2("Paso 2 de 2 · otra persona del equipo", "Step 2 of 2 · a different team member"), now: !!p, future: !p }] },
  ];
  if (p) bloques.push({ type: "kv", cols: 2, items: [{ k: E2("TIPO SEGÚN EL REGISTRO", "TYPE PER REGISTRY"), v: tipoL(String(p.payload.tipo)) }, { k: E2("VENCE SEGÚN EL REGISTRO", "EXPIRES PER REGISTRY"), v: dia(String(p.payload.vence), en) },
    { k: E2("PERMISOS SEGÚN EL REGISTRO", "PERMITS PER REGISTRY"), v: [E2("Cerveza", "Beer"), ...(p.payload.vino ? [E2("Vino", "Wine")] : []), ...(p.payload.rtd ? [E2("Cocteles listos", "Ready-to-drink")] : []), ...(p.payload.domingo ? [E2("Domingo", "Sunday")] : []), ...(p.payload.transportista ? [E2("Transportista", "Transporter")] : [])].join(" · ") },
    { k: E2("EL PASO 1 VALE HASTA", "STEP 1 VALID UNTIL"), v: cuando(p.vence, en) }] });
  if (a.historial.length) bloques.push({ type: "timeline", k: E2("HISTORIAL", "HISTORY"), items: a.historial.slice(0, 6).map((h) => ({ t: E2(EVENTO_LICENCIA_ALCOHOL[h.kind].es, EVENTO_LICENCIA_ALCOHOL[h.kind].en), s: `${cuandoLugar(h.at, en, a.tz)}${h.motivo ? ` · ${h.motivo}` : ""}` })) });
  bloques.push({ type: "note", tone: "ink", icon: "lock", t: E2("La licencia vale solo si una persona la compara con el registro y otra la confirma. Cada decisión queda en la auditoría.", "A license counts only if one person matches it against the registry and another confirms it. Every decision is audited.") });
  if (!puede) bloques.push({ type: "note", tone: "warn", icon: "lock", t: E2("Tu rol solo puede ver esta licencia, o es de un negocio tuyo.", "Your role can only view this license, or it belongs to a business of yours.") });
  const acts: Acc[] = [];
  if (puede && p && !p.mia) acts.push({ l: E2("Confirmar · paso 2 de 2", "Confirm · step 2 of 2"), v: "action", icon: "verified", onClick: () => x.run(() => licAlcConfirmar(p.id), x.fuera) });
  if (puede && p) acts.push({ l: E2("Cancelar el paso 1", "Cancel step 1"), icon: "close", onClick: () => x.setConf({ titulo: E2("¿Por qué se cancela el paso 1?", "Why is step 1 cancelled?"), nota: "interna", hacer: (m) => alcPropuestaCancelar(p.id, m) }) });
  if (puede && !(l.estado === "verificada" || l.estado === "por_vencer") || (puede && renov)) acts.push({ l: E2("No se pudo verificar", "Could not verify"), v: "danger", icon: "close", onClick: () => x.setConf({
    titulo: E2(`No se pudo verificar la licencia de ${a.nombre}`, `${a.nombre}’s license could not be verified`), sub: E2("El negocio ve el motivo y puede enviarla otra vez. Mientras tanto, su alcohol no se vende.", "The business sees the reason and can send it again. Meanwhile, its alcohol is not sold."),
    plantillas: MOTIVO_RECHAZO_LIC.map((y) => E2(y.es, y.en)), peligro: true, cta: E2("No verificar y avisar", "Don’t verify and notify"), nota: "persona", hacer: (m) => licAlcRechazar(caso, m) }) });
  if (puede && (l.estado === "verificada" || l.estado === "por_vencer")) acts.push({ l: E2("Revocar", "Revoke"), v: "danger", icon: "ban", onClick: () => x.setConf({
    titulo: E2(`Revocar la licencia de ${a.nombre}`, `Revoke ${a.nombre}’s license`), sub: E2("La licencia deja de valer y todo su alcohol se pausa. Para volver a vender tendrá que enviar y verificar otra.", "The license stops counting and all its alcohol is paused. To sell again it must send and verify another."),
    plantillas: MOTIVO_REVOCAR_LIC.map((y) => E2(y.es, y.en)), peligro: true, cta: E2("Revocar y avisar", "Revoke and notify"), nota: "persona", hacer: (m) => licAlcRevocar(a.negocio, m) }) });
  if (registro) acts.push({ l: E2("Abrir el registro del PLCB", "Open the PLCB registry"), icon: "law", onClick: () => window.open(registro, "_blank", "noopener") });
  acts.push({ l: E2("Ver el negocio", "See the business"), icon: "store", onClick: () => x.negocio(a.negocio) });
  const extra = puede && !p ? <Paso1 a={a} caso={caso} x={x} t={E2} /> : null;
  return { bloques, acts, extra };
}

/* Paso 1: lo que dice el registro (tipo, vencimiento y permisos). Empieza con lo que el negocio declaró; quien verifica lo corrige con el registro. */
function Paso1({ a, caso, x, t: E2 }: { a: LicAlc; caso: string; x: Ctx; t: EF }) {
  const l = a.lic;
  const [tipo, setTipo] = useState(l.tipo), [vence, setVence] = useState(fechaDeIso(l.renovacion?.vence ?? l.vence));
  const [p, setP] = useState({ vino: l.vino, rtd: l.rtd, domingo: l.domingo, transportista: l.transportista }), [tv, setTv] = useState(fechaDeIso(l.transportistaVence));
  const iso = fechaIso(vence), tvIso = fechaIso(tv), listo = !!iso && (!p.transportista || !!tvIso);
  const fila = (key: keyof typeof p, icon: string, t: string, s: string) => ({ key, icon, t, s, compact: true, tgOn: p[key], onTg: () => setP({ ...p, [key]: !p[key] }) });
  const B: Bloque[] = [
    { type: "group", k: E2("PASO 1 DE 2 · LO QUE DICE EL REGISTRO DEL PLCB", "STEP 1 OF 2 · WHAT THE PLCB REGISTRY SAYS"), first: true },
    { type: "chips", k: E2("TIPO DE LICENCIA", "LICENSE TYPE"), items: a.tipos.map((t) => ({ l: E2(t.t.es, t.t.en), v: tipo === t.key ? "selected" : "filter", onClick: () => setTipo(t.key as typeof tipo) })) },
    { type: "field", k: E2("VENCE", "EXPIRES"), val: vence, onChange: (v: string) => setVence(fechaTecleada(v)), ph: E2("MM/DD/AAAA", "MM/DD/YYYY"), im: "numeric", max: 10, help: E2("La fecha que dice el registro.", "The date the registry shows.") },
    { type: "rows", k: E2("PERMISOS", "PERMITS"), items: [
      fila("vino", "drink", E2("Vino", "Wine"), E2("Permiso de vino", "Wine permit")),
      fila("rtd", "drink", E2("Cocteles listos para tomar", "Ready-to-drink cocktails"), E2("Permiso de bebidas listas", "Ready-to-drink permit")),
      fila("domingo", "calendar", E2("Domingo", "Sunday"), E2("Permiso de venta en domingo", "Sunday sales permit")),
      fila("transportista", "truck", E2("Transportista", "Transporter"), E2("Licencia de transportista para entregar", "Transporter license to deliver"))] },
    ...(p.transportista ? [{ type: "field", k: E2("VENCE LA DE TRANSPORTISTA", "TRANSPORTER LICENSE EXPIRES"), val: tv, onChange: (v: string) => setTv(fechaTecleada(v)), ph: E2("MM/DD/AAAA", "MM/DD/YYYY"), im: "numeric", max: 10 } as Bloque] : []),
    { type: "acts", items: [{ l: E2("Verificar · paso 1 de 2", "Verify · step 1 of 2"), v: "primary", icon: "check", off: !listo, onClick: () => listo && x.setConf({
      titulo: E2(`Paso 1 · licencia de ${a.nombre}`, `Step 1 · ${a.nombre}’s license`), sub: E2("Anota qué comparaste. Otra persona del equipo la confirma para que valga.", "Note what you compared. Another team member confirms it for it to count."),
      plantillas: [E2("Coincide con el registro del PLCB: LID, nombre y vencimiento", "Matches the PLCB registry: LID, name and expiration")], cta: E2("Guardar paso 1", "Save step 1"), nota: "interna",
      hacer: (m) => licAlcProponer(caso, { tipo, vence: iso!, ...p, transportistaVence: p.transportista ? tvIso : null }, m) }) }] },
  ];
  return <PanelBloques bloques={B} />;
}

/* ── (2) Un caso de la cola «alc» ── */
function caso(a: AlcCaso | null, id: string, puedeQuitar: boolean, x: Ctx, E2: EF, en: boolean) {
  const cerrar: Acc = { l: E2("Cerrar sin acción", "Close with no action"), icon: "check", onClick: () => x.setConf({ titulo: E2("¿Por qué se cierra sin acción?", "Why close it with no action?"), nota: "interna", hacer: (m) => alcCasoCerrar(id, false, "", m) }) };
  if (!a) return { bloques: [{ type: "empty", icon: "drink", t: E2("Esta cuenta ya no está o no es de tus ciudades", "This account is gone or not in your cities"), s: E2("Ciérralo sin acción con el motivo.", "Close it with no action, with the reason.") } as Bloque], acts: [cerrar], extra: null };
  const bloques: Bloque[] = [
    { type: "note", tone: a.motivos.some((m) => m.kind === "id_menor" || m.kind === "menor_reintenta") ? "danger" : "warn", icon: "shield", t: E2("Lo marcó el sistema solo. Revisa los motivos y decide: cerrarlo sin acción o quitar el alcohol a la cuenta. Nunca se guarda la fecha de nacimiento ni la identificación.", "Flagged by the system on its own. Review the reasons and decide: close it with no action or remove alcohol from the account. The date of birth and the ID are never stored.") },
    { type: "rows", k: E2("POR QUÉ", "WHY"), items: a.motivos.map((m, i) => ({ key: `m${i}`, icon: "warning", t: E2(CASO_ALC[m.kind]?.es ?? m.kind, CASO_ALC[m.kind]?.en ?? m.kind), s: `${cuandoLugar(m.at, en, m.tz)}${m.negocio ? ` · ${m.negocio}` : ""}${m.numero ? ` · #${m.numero}` : ""}`, compact: true, chev: false })) },
    { type: "kv", cols: 2, items: [{ k: E2("PERSONA", "PERSON"), v: a.nombre }, { k: E2("PUEDE PEDIR ALCOHOL", "CAN ORDER ALCOHOL"), v: a.bloqueo ? E2("No · se lo quitó el equipo", "No · removed by the team") : E2("Sí", "Yes"), fg: a.bloqueo ? "var(--tl-danger)" : undefined },
      { k: E2("DECLARACIONES DE EDAD", "AGE STATEMENTS"), v: a.declaraciones.length ? a.declaraciones.slice(0, 4).map((d) => `${d.resultado === "ok" ? "21+" : E2("menor", "under 21")} ${cuandoLugar(d.at, en, a.tz)}`).join(" · ") : "—" },
      { k: E2("REVISIONES DE IDENTIFICACIÓN", "ID CHECKS"), v: a.revisiones.length ? a.revisiones.slice(0, 4).map((r) => E2(RESULTADO_ID_CORTO[r.resultado]?.es ?? r.resultado, RESULTADO_ID_CORTO[r.resultado]?.en ?? r.resultado)).join(" · ") : "—" }] },
  ];
  const acts: Acc[] = [
    ...(puedeQuitar && !a.bloqueo ? [{ l: E2("Quitar el alcohol a esta cuenta", "Remove alcohol from this account"), v: "danger", icon: "ban", onClick: () => x.setConf({
      titulo: E2("Quitar el alcohol a esta cuenta", "Remove alcohol from this account"), sub: E2("Esta cuenta ya no podrá pedir artículos 21+. Lo demás de la cuenta sigue igual. La persona recibe un aviso con el motivo y puede apelar, salvo orden legal.", "This account will no longer be able to order 21+ items. Everything else stays the same. The person gets a notice with the reason and can appeal, unless it is a legal order."),
      elegir: { label: E2("MOTIVO", "REASON"), items: Object.entries(MOTIVO_CUENTA).map(([k, v]) => ({ k, l: E2(v.es, v.en) })) }, peligro: true, cta: E2("Quitar alcohol y avisar", "Remove alcohol and notify"), nota: "persona",
      hacer: (m, e) => alcCasoCerrar(id, true, e ?? "", m) }) } as Acc] : []),
    cerrar,
    { l: E2("Ver la cuenta", "See the account"), icon: "users", onClick: () => x.usuario(a.uid) },
  ];
  return { bloques, acts, extra: null };
}
