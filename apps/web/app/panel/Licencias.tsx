"use client";
/* Tu página › Tus licencias. CA-7a, porción P (P5 · docs/diseno/plan/ca7a.md): UNA sola entrada para todas las categorías. Arriba, los permisos que piden los servicios y
   subcategorías del negocio en SU estado, con su estado real (falta, en revisión, verificada con su fecha, vencida, no se pudo verificar y por qué, o todavía no lo podemos
   comprobar en su estado); debajo, cada licencia con su número, las de su equipo (Salud y Profesionales) y la de licor (Comida y Mercados), que se gestiona en Entrega.
   La base decide si un servicio sale (0532 y 0533); aquí solo se cuenta y se manda a revisar. Comparado (regla 4): Thumbtack y Angi (licencia por oficio y por estado, lo
   declarado y lo comprobado se dicen distinto) y Google Local Services (un renglón por requisito con lo que falta). Diseño: Panel v2, dash2-cat.js DC:332-364. */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { fechaDeIso, fechaTecleada } from "@/lib/admin-alcohol-comun";
import { ESTADO_LICENCIA_ALCOHOL } from "@/lib/alcohol-comun";
import { estadoNombre } from "@/lib/estados";
import { motivoLic, NOTA_USDOT, QUIEN_MAX, RENUEVA_DIAS, tocaComprobar } from "@/lib/licencias-comun";
import { LIC_LEGAL, NO_HAGO } from "@/lib/no-hago";
import type { LicOpcion, PermisoNeg } from "@/lib/permisos-negocio";
import { licenciaAgregar, licenciaFecha, licenciaNumero, licenciaQuitar, licenciaRenovada, noHago } from "./acciones";
import { especialidadDeclarar } from "./acciones-oficios";
import type { Ctx, Sec } from "./Panel";

type Bi = { es: string; en: string };
type Res = { ok: boolean; mensaje?: { es: string; en: string } };
const VERDE = { tone: "signal", ibg: "rgba(0,229,196,.14)", ifg: "var(--tl-open-text)" }, AMBAR = { tone: "action", ibg: "rgba(255,176,32,.14)", ifg: "var(--tl-pro-ink)" }, ROJO = { tone: "danger", ibg: "rgba(192,57,43,.08)", ifg: "var(--tl-danger)" }, GRIS = { tone: "neutral", ibg: "rgba(11,14,18,.06)", ifg: "var(--tl-ink)" };
const limpio = (v: string) => v.replace(/[^A-Za-z0-9 #./-]/g, "").slice(0, 40);
const bi = (c: Ctx, x: Bi) => (c.es ? x.es : x.en || x.es);
const dia = (c: Ctx, iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString(c.es ? "es-US" : "en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).replace(/\./g, "");
const motivoL = (c: Ctx, m: string | null, local = false) => { const x = m ? motivoLic(m, local) : null; return x ? bi(c, x) : null; };
/* Permisos de comida (0690) · La que da una autoridad local: quién te la dio (el servidor lo exige y lo revisa) y la ayuda del número, sin prometer un registro oficial. */
const quienTxt = (v: string) => v.replace(/[\p{Cc}\p{Cf}]/gu, "").slice(0, QUIEN_MAX);
const campoQuien = (c: Ctx, k: string, val: string, onChange: (v: string) => void): Bloque => ({ type: "field", k, val, max: QUIEN_MAX, ph: c.E2("Ej.: la ciudad o el departamento de salud de tu condado", "E.g.: the city or your county health department"), onChange, help: c.E2("El equipo la comprueba con quien te la dio. Vale en el estado que la dio.", "The team checks it with whoever issued it. It counts in the state that issued it.") });
const ayudaNum = (c: Ctx, local: boolean) => local ? c.E2("Con el número y quién te la dio, el equipo la comprueba.", "With the number and who issued it, the team checks it.") : c.E2("Con el número, el equipo la busca en el registro oficial.", "With the number, the team looks it up in the official registry.");
const enviada = (c: Ctx) => c.E2("Enviada. To’Latino la verifica en 72 h.", "Sent. To’Latino verifies it within 72 h.");
/* 1235 · La fecha que dice su documento: la confirma el equipo; sola no cuenta. La usa también la hoja de cada persona (Equipo.tsx). */
export const campoFecha = (c: Ctx, k: string, val: string, onChange: (v: string) => void): Bloque => ({ type: "field", k, val, max: 10, im: "numeric", ph: c.E2("MM/DD/AAAA", "MM/DD/YYYY"), onChange: (v: string) => onChange(fechaTecleada(v)), help: c.E2("La fecha que dice tu documento. Cuenta cuando el equipo la confirma.", "The date on your document. It counts once the team confirms it.") });
export const sinFechaTxt = (c: Ctx, plazo: string | null | undefined, cuenta: boolean) => cuenta ? c.E2(`Verificada · falta su fecha: cuenta hasta el ${plazo ? dia(c, plazo) : "—"}`, `Verified · date missing: counts until ${plazo ? dia(c, plazo) : "—"}`) : plazo ? c.E2(`Falta la fecha · contó hasta el ${dia(c, plazo)}`, `Date missing · counted until ${dia(c, plazo)}`) : c.E2("Falta la fecha: no cuenta hasta que el equipo la confirme", "Date missing: it doesn’t count until the team confirms it");
/* 1236 · La fecha de una verificada: la del documento o, si no trae vencimiento, cuándo se vuelve a comprobar. Y la que ya pasó ese día: dejó de contar, no «venció». */
export const fechaLic = (c: Ctx, vence: string, otra: boolean | undefined) => otra ? c.E2(`se vuelve a comprobar el ${dia(c, vence)}`, `gets checked again on ${dia(c, vence)}`) : c.E2(`vence el ${dia(c, vence)}`, `expires ${dia(c, vence)}`);
export const tocaTxt = (c: Ctx, vence: string | null) => vence ? c.E2(`Dejó de contar: tocaba volver a comprobarla el ${dia(c, vence)}`, `It stopped counting: it was due for a new check on ${dia(c, vence)}`) : c.E2("Dejó de contar: toca volver a comprobarla", "It stopped counting: it’s due for a new check");
export const tagToca = (c: Ctx) => c.E2("TOCA COMPROBARLA", "CHECK DUE");
const pronto = (c: Ctx, vence: string | null) => !!vence && (Date.parse(`${vence}T12:00:00Z`) - Date.parse(`${c.d.hoy.fecha}T12:00:00Z`)) / 864e5 <= RENUEVA_DIAS;

/* La fila de un servicio que hoy no sale porque le falta su permiso: lo dice y lleva a Tus licencias (quien no tiene «Tu página» solo lo lee). */
export function faltaPermiso(c: Ctx, id: string): Partial<Fila> | null {
  if (!c.d.sinPermiso.includes(id)) return null;
  if (c.d.enRevision.includes(id)) return { m: c.E2("ESPECIALIDAD EN REVISIÓN · NO SALE EN TU PÁGINA", "SPECIALTY UNDER REVIEW · NOT ON YOUR PAGE"), mFg: "var(--tl-danger)" }; // ninguna licencia lo cambia: no se manda a buscar una
  return { m: c.E2("FALTA TU PERMISO · NO SALE EN TU PÁGINA", "PERMIT NEEDED · NOT ON YOUR PAGE"), mFg: "var(--tl-danger)", ...(c.d.lic ? { acts: [{ l: c.E2("Ver el permiso que falta", "See the permit needed"), v: "secondary", icon: "law", onClick: () => c.go("pag", "lic") }] } : {}) };
}
/* Un sugerido que pide un permiso que el negocio no tiene: no se ofrece como listo. Dice cuál y lleva a pedirlo; con él verificado vuelve a decir «Agregar». */
export function pidePermiso(c: Ctx, tpl: string): Partial<Fila> | null {
  const p = c.d.pidePermiso[tpl];
  if (!p) return null;
  return { tag: c.E2("PIDE PERMISO", "PERMIT NEEDED"), tone: "neutral", m: `${c.E2("NECESITAS", "YOU NEED")}: ${bi(c, p)}`, chev: !!c.d.lic, ...(c.d.lic ? { onClick: () => c.go("pag", "lic") } : {}) };
}
/* La nota de Lo que vendes: cuántos no salen por esto. Sirve a toda categoría, tenga o no una fila propia. */
export function notaSinPermiso(c: Ctx): Bloque | null {
  const rev = c.d.enRevision.length, n = c.d.sinPermiso.length - rev;
  // H-2 · Una empresa de mudanza sin su licencia declarada: no le llegan solicitudes; lo demás sigue.
  if (!n && c.d.lic?.permisos.some((p) => p.solicitudes && !["verificada", "revision"].includes(p.estado))) return { type: "note", tone: "warn", icon: "law", t: c.E2("No te llegan solicitudes de mudanza: declara tu licencia. Tus reservas directas siguen igual.", "You are not getting moving requests: declare your license. Your direct bookings stay the same."), cta: c.E2("Tus licencias", "Your licenses"), onCta: () => c.go("pag", "lic") };
  if (!n) return rev ? { type: "note", tone: "warn", icon: "law", t: rev === 1 ? c.E2("1 de lo que vendes no sale en tu página: una de tus especialidades está en revisión.", "1 of the things you sell doesn’t show on your page: one of your specialties is under review.") : c.E2(`${rev} de lo que vendes no salen en tu página: una de tus especialidades está en revisión.`, `${rev} of the things you sell don’t show on your page: one of your specialties is under review.`) } : null;
  return { type: "note", tone: "warn", icon: "law", t: n === 1 ? c.E2("1 de lo que vendes no sale en tu página: falta un permiso.", "1 of the things you sell doesn’t show on your page: a permit is needed.") : c.E2(`${n} de lo que vendes no salen en tu página: falta un permiso.`, `${n} of the things you sell don’t show on your page: a permit is needed.`),
    ...(c.d.lic ? { cta: c.E2("Tus licencias", "Your licenses"), onCta: () => c.go("pag", "lic") } : {}) };
}
/* El resumen de la fila «Tus licencias» en Tu página. */
export function resumenLicencias(c: Ctx): string {
  const { E2 } = c, L = c.d.lic, f = [...(L?.filas ?? []), ...(L?.personas ?? [])], ok = f.filter((x) => x.status === "valid").length, rev = f.filter((x) => x.status === "review").length;
  const falta = (L?.permisos ?? []).filter((p) => p.para.length && !["verificada", "revision"].includes(p.estado)).length;
  const a = f.length ? `${ok} ${ok === 1 ? E2("licencia verificada", "verified license") : E2("licencias verificadas", "verified licenses")}${rev ? E2(` · ${rev} en revisión`, ` · ${rev} in review`) : ""}` : L?.alcohol ? E2("Licencia de licor", "Liquor license") : E2("Sin licencias", "No licenses");
  return falta ? `${falta === 1 ? E2("Falta 1 permiso", "1 permit needed") : E2(`Faltan ${falta} permisos`, `${falta} permits needed`)}${f.length ? ` · ${a}` : ""}` : a;
}

/* Pedir una licencia con su número (elige cuál si su estado acepta más de una). */
function pedir(c: Ctx, clave: string, op: LicOpcion[], k: string): Bloque[] {
  const { E2, d } = c, F = c.form<{ n: string; k: string; q: string }>(`licn:${d.id}:${clave}`, { n: "", k: op[0]?.kind ?? "", q: "" }), o = op.find((x) => x.kind === F.d.k) ?? op[0];
  if (!o || d.soloVer) return [];
  const manda = () => c.run(() => licenciaAgregar(d.id, o.kind, null, F.d.n, o.local ? F.d.q : null), enviada(c), () => F.set({ n: "", q: "" }));
  return [
    ...(op.length > 1 ? [{ type: "chips", k: E2("CUÁL TIENES", "WHICH ONE YOU HAVE"), items: op.map((x) => ({ l: bi(c, x.t), v: x.kind === o.kind ? "selected" : "filter", onClick: () => F.set({ k: x.kind }) })) } as Bloque] : []),
    { type: "field", k: `${E2("NÚMERO", "NUMBER")} · ${k.toUpperCase()}`, val: F.d.n, max: 40, pre: o.label, ph: E2("Como sale en tu licencia", "As it appears on your license"), onChange: (v: string) => F.set({ n: limpio(v) }), help: ayudaNum(c, o.local) },
    ...(o.local ? [campoQuien(c, E2("QUIÉN TE LA DIO", "WHO ISSUED IT"), F.d.q, (v) => F.set({ q: quienTxt(v) }))] : []),
    { type: "acts", items: [{ l: E2("Mandar a verificar", "Send for verification"), v: "primary", icon: "law", off: c.pending || !F.d.n.trim() || (o.local && F.d.q.trim().length < 3), onClick: manda }] },
  ];
}

/* 0792 · La inspección del estado: no lleva número. El taller declara su etiqueta de inspector aquí mismo y el equipo la verifica; donde el estado no tiene programa no se pide. */
function etiquetaBloques(c: Ctx, p: PermisoNeg): Bloque[] {
  const { E2, d } = c, st = bi(c, estadoNombre(d.lic!.st)), lista = (L: Bi[]) => L.map((x) => bi(c, x)).join(", ");
  const T = p.sinPrograma ? { ...VERDE, tag: E2("NO SE PIDE", "NOT NEEDED"), s: E2(`${st} no tiene programa de inspección ni de emisiones`, `${st} has no inspection or emissions program`) }
    : p.estado === "verificada" ? { ...VERDE, tag: E2("VERIFICADA", "VERIFIED"), s: E2("Verificada por To’Latino · tu inspección sale en tu página", "Verified by To’Latino · your inspection shows on your page") }
    : p.estado === "revision" ? { ...AMBAR, tag: E2("EN REVISIÓN", "IN REVIEW"), s: E2("Ya la declaraste: To’Latino la comprueba", "You declared it: To’Latino is checking it") }
    : p.estado === "no" ? { ...ROJO, tag: E2("NO VERIFICADA", "NOT VERIFIED"), s: E2("No pudimos comprobar que estás autorizado", "We couldn’t confirm you are authorized") }
    : { ...ROJO, tag: E2("FALTA", "NEEDED"), s: p.sinComprobar ? E2(`Todavía no comprobamos las reglas de ${st}: mientras, la pedimos`, `We haven’t checked ${st}’s rules yet: meanwhile, we ask for it`) : E2(`La inspección de ${st} la hace solo un taller autorizado`, `Only an authorized shop can do the ${st} inspection`) };
  const m = p.para.length ? `${E2("PARA", "FOR")}: ${lista(p.para)}${p.ocultos ? E2(` · ${p.ocultos} ${p.ocultos === 1 ? "NO SALE" : "NO SALEN"} HOY`, ` · ${p.ocultos} NOT SHOWING TODAY`) : ""}` : `${E2("SI OFRECES", "IF YOU OFFER")}: ${lista(p.podria)}`;
  const out: Bloque[] = [{ type: "rows", items: [{ key: `perm:${p.clase}`, icon: "shield", ibg: T.ibg, ifg: T.ifg, t: bi(c, p.t), s: T.s, m, tag: T.tag, tone: T.tone, chev: false }] }];
  if (p.estado === "verificada") return out;
  out.push({ type: "note", tone: "info", icon: "info", t: p.estado === "revision" ? E2("Hasta que quede verificada, la inspección del estado y la de emisiones no salen en tu página ni se reservan. Al verificarla salen solas. Tus citas ya hechas y tus demás servicios siguen igual.", "Until it is verified, the state inspection and the emissions test don’t show on your page or get booked. Once verified they show on their own. Your existing bookings and other services stay the same.")
    : p.estado === "no" ? E2("Si ya estás autorizado, decláralo otra vez y lo volvemos a comprobar. Mientras, la inspección del estado y la de emisiones no salen en tu página.", "If you are authorized now, declare it again and we’ll check it again. Meanwhile, the state inspection and the emissions test don’t show on your page.")
    : p.sinComprobar ? E2(`Si ${st} autoriza a los talleres de inspección y tú estás autorizado, dilo aquí y To’Latino lo comprueba. Si tu estado no tiene inspección ni emisiones, escríbenos por Ayuda y Soporte: al comprobarlo, tu servicio sale sin pedirte nada. Tus citas ya hechas y tus demás servicios siguen igual.`, `If ${st} authorizes inspection shops and you are authorized, tell us here and To’Latino checks it. If your state has no inspection or emissions program, write to us from Help and Support: once we check it, your service shows without asking you for anything. Your existing bookings and other services stay the same.`)
    : E2("Si tu estado te autorizó como taller de inspección, dilo aquí. To’Latino lo comprueba y, al quedar verificado, tu inspección sale sola. Tus citas ya hechas y tus demás servicios siguen igual.", "If your state authorized you as an inspection shop, tell us here. To’Latino checks it and, once verified, your inspection shows on its own. Your existing bookings and other services stay the same.") });
  if (!d.soloVer) out.push({ type: "acts", items: [p.estado === "revision" ? { l: E2("Ya no soy inspector autorizado", "I’m no longer an authorized inspector"), v: "secondary", off: c.pending, onClick: () => c.run(() => especialidadDeclarar(d.id, "inspector_pa", false), E2("Guardado", "Saved")) }
    : { l: p.estado === "no" ? E2("Declararlo otra vez", "Declare it again") : E2("Soy inspector autorizado", "I’m an authorized inspector"), v: "primary", icon: "shield", off: c.pending, onClick: () => c.run(() => especialidadDeclarar(d.id, "inspector_pa", true), E2("Listo. To’Latino lo comprueba.", "Done. To’Latino will check it.")) }] });
  return out;
}

function permisoBloques(c: Ctx, p: PermisoNeg): Bloque[] {
  if (p.etiqueta) return etiquetaBloques(c, p);
  const { E2, d } = c, st = bi(c, estadoNombre(d.lic!.st)), nombre = bi(c, p.t), v = p.lic?.vence, local = p.opciones.some((o) => o.local);
  const T = p.estado === "verificada" && p.lic?.plazo ? { ...AMBAR, tag: E2("FALTA LA FECHA", "DATE MISSING"), s: sinFechaTxt(c, p.lic.plazo, true) }
    : p.estado === "sin_fecha" ? { ...ROJO, tag: E2("FALTA LA FECHA", "DATE MISSING"), s: sinFechaTxt(c, p.lic?.plazo, false) }
    : p.estado === "verificada" ? { ...VERDE, tag: E2("VERIFICADA", "VERIFIED"), s: v ? `${E2("Verificada", "Verified")} · ${fechaLic(c, v, p.lic?.recomprobar)}` : local ? E2("Verificada por To’Latino", "Verified by To’Latino") : E2("Verificada en el registro oficial", "Verified in the official registry") }
    : p.estado === "revision" ? { ...AMBAR, tag: E2("EN REVISIÓN", "IN REVIEW"), s: p.lic?.numero ? E2("To’Latino la verifica en 72 h", "To’Latino verifies it within 72 h") : E2("Falta el número: escríbelo abajo", "The number is missing: enter it below") }
    : p.estado === "vencida" && p.lic && tocaComprobar({ ...p.lic, status: "expired" }) ? { ...ROJO, tag: tagToca(c), s: tocaTxt(c, v ?? null) }
    : p.estado === "vencida" ? { ...ROJO, tag: E2("VENCIDA", "EXPIRED"), s: v ? E2(`Venció el ${dia(c, v)}`, `Expired on ${dia(c, v)}`) : E2("Venció: manda la renovada", "It expired: send the renewal") }
    : p.estado === "no" ? { ...ROJO, tag: E2("NO VERIFICADA", "NOT VERIFIED"), s: motivoL(c, p.lic?.motivo ?? null, local) ?? E2("No se pudo verificar · revisa el número", "Could not be verified · check the number") }
    : p.estado === "falta" ? { ...ROJO, tag: E2("FALTA", "NEEDED"), s: local ? E2("Con él verificado, lo que lo pide sale en tu página", "Once verified, what needs it shows on your page") : E2(`Lo pide tu estado (${st})`, `Required in your state (${st})`) }
    : { ...GRIS, tag: E2("AÚN NO", "NOT YET"), s: E2("Todavía no podemos comprobar este permiso en tu estado", "We can’t check this permit in your state yet") };
  // H-2 · La licencia que solo hace falta declarar para recibir solicitudes: dice qué pasa hoy con ellas.
  if (p.solicitudes) T.s = p.estado === "verificada" ? T.s : p.estado === "revision" ? (p.lic?.numero ? E2("Ya te llegan solicitudes · To’Latino la verifica en 72 h", "Requests are reaching you · To’Latino verifies it within 72 h") : E2("Falta el número: sin él no te llegan solicitudes", "The number is missing: without it you get no requests")) : E2("Declárala para que te lleguen solicitudes. Tus reservas directas siguen igual.", "Declare it to get requests. Your direct bookings stay the same.");
  const lista = (L: Bi[]) => L.map((x) => bi(c, x)).join(", ");
  const m = p.para.length ? `${E2("PARA", "FOR")}: ${lista(p.para)}${p.ocultos ? E2(` · ${p.ocultos} ${p.ocultos === 1 ? "NO SALE" : "NO SALEN"} HOY`, ` · ${p.ocultos} NOT SHOWING TODAY`) : ""}` : `${E2("SI OFRECES", "IF YOU OFFER")}: ${lista(p.podria)}`;
  const out: Bloque[] = [{ type: "rows", items: [{ key: `perm:${p.clase}`, icon: "law", ibg: T.ibg, ifg: T.ifg, t: nombre, s: T.s, m, tag: T.tag, tone: T.tone, chev: false }] }];
  if (p.estado === "sin_regla") out.push({ type: "note", tone: "info", icon: "info", t: E2(`En ${st} todavía no sabemos con qué registro comprobarlo. Hasta entonces, lo que lo pide no sale en tu página ni se vende. Lo demás sigue igual.`, `In ${st} we don’t know yet which registry to check it against. Until then, what needs it doesn’t show on your page or get sold. Everything else stays the same.`) });
  // La guía de quién lo da ahí llega solo si el equipo la confirmó (lib/permisos-negocio.ts); sin confirmar, ni siquiera viaja.
  if (p.guia && p.estado !== "verificada") { const g = p.guia; out.push({ type: "note", tone: "info", icon: "info", t: `${E2("Donde estás lo da", "Where you are, it is issued by")}: ${bi(c, g.quien)}.`, cta: E2("Ver su página", "See their page"), onCta: () => window.open(g.url, "_blank", "noopener") }); }
  if (p.estado === "falta") out.push(...pedir(c, p.clase, p.opciones, nombre));
  return out;
}

/* Los permisos en otros estados: solo cuentan cuando el servicio va a la dirección del cliente. */
function fueraBloques(c: Ctx, P: PermisoNeg[]): Bloque[] {
  const { E2, ui } = c, L = P.flatMap((p) => (p.para.length ? p.fuera.map((f) => ({ p, f })) : []));
  if (!L.length) return [];
  const abierto = ui.licFuera as string | undefined, sel = L.find(({ p, f }) => `${p.clase}:${f.estado}` === abierto);
  return [
    { type: "rows", k: E2("SI VAS A LA CASA DE UN CLIENTE EN OTRO ESTADO", "IF YOU GO TO A CLIENT’S HOME IN ANOTHER STATE"), items: L.map(({ p, f }): Fila => {
      const e = f.lic?.estado, T = e === "verificada" ? { ...VERDE, tag: E2("VERIFICADA", "VERIFIED") } : e === "revision" ? { ...AMBAR, tag: E2("EN REVISIÓN", "IN REVIEW") } : e ? { ...ROJO, tag: E2("NO VIGENTE", "NOT CURRENT") } : { ...GRIS, tag: E2("AGREGAR", "ADD") }, id = `${p.clase}:${f.estado}`;
      return { key: `fuera:${id}`, icon: "pin", ibg: T.ibg, ifg: T.ifg, t: bi(c, estadoNombre(f.estado)), s: bi(c, f.t), tag: T.tag, tone: T.tone, chev: !e, ...(e || c.d.soloVer ? {} : { onClick: () => c.setUi({ licFuera: abierto === id ? null : id }) }) };
    }) },
    ...(sel && !sel.f.lic ? pedir(c, `${sel.p.clase}:${sel.f.estado}`, sel.f.opciones, bi(c, estadoNombre(sel.f.estado))) : []),
    { type: "note", tone: "info", icon: "info", t: E2("El permiso cuenta en tu estado y en el del cliente. Sin el del otro estado, no te llegan visitas a domicilio allá.", "The permit counts in your state and in the client’s. Without the other state’s, you don’t get home visits there.") },
  ];
}

export function licencias(c: Ctx): Sec {
  // 23 dic (H-1a) · Una categoría sin nada que comprobar (sin sugeridos con permiso ni licencia propia) no trae `lic`: se dice, no se rompe.
  if (!c.d.lic) return { blocks: [{ type: "note", tone: "info", icon: "info", t: c.E2("Tu categoría no pide licencias en To’Latino.", "Your category does not need licenses on To’Latino.") }], ed: null };
  const { d, E2 } = c, L = d.lic!, out: (Bloque | null)[] = [], vivas = L.filas, legal = ["NEG-PRO", "NEG-FE", "NEG-INMUEBLE", "NEG-DEALER"].includes(d.cat), pideFecha = (x: (typeof vivas)[number]) => !!x.falta && !x.alcohol && ["valid", "sin_fecha", "review"].includes(x.status);
  const F = c.form<{ nums: Record<string, string>; quien: Record<string, string>; fechas: Record<string, string> }>(`lic:${d.id}`, { nums: Object.fromEntries(vivas.map((x) => [x.id, x.number ?? ""])), quien: Object.fromEntries(vivas.filter((x) => x.local).map((x) => [x.id, x.quien ?? ""])), fechas: Object.fromEntries(vivas.filter(pideFecha).map((x) => [x.id, fechaDeIso(x.dicha ?? null)])) });
  // S-58 · La de dealer que está por vencer: su renovación se manda con el número de trámite que da el estado; sin él también se manda, pero no da días de más.
  const T = c.form<{ t: Record<string, string> }>(`licren:${d.id}`, { t: {} }), porVencer = (x: (typeof vivas)[number]) => !d.soloVer && !!x.dealer && !!x.number && x.status === "valid" && !x.recomprobar && pronto(c, x.vence);
  if (L.permisos.length) {
    out.push({ type: "group", k: E2("PERMISOS QUE PIDE LO QUE VENDES", "PERMITS NEEDED FOR WHAT YOU SELL") });
    for (const p of L.permisos) out.push(...permisoBloques(c, p));
    out.push(...fueraBloques(c, L.permisos));
  }
  if (vivas.length) out.push({ type: "rows", k: E2("TUS LICENCIAS", "YOUR LICENSES"), items: vivas.map((x): Fila => {
    const st = x.status === "valid" && x.falta ? { ...AMBAR, s: sinFechaTxt(c, x.plazo, true), tag: E2("FALTA LA FECHA", "DATE MISSING") }
      : x.status === "sin_fecha" ? { ...ROJO, s: sinFechaTxt(c, x.plazo, false), tag: E2("FALTA LA FECHA", "DATE MISSING") }
      : x.status === "valid" ? { ...VERDE, s: `${E2("Verificada por To’Latino", "Verified by To’Latino")}${x.vence ? ` · ${fechaLic(c, x.vence, x.recomprobar)}` : legal ? E2(" · sale en tu página", " · shows on your page") : ""}`, tag: E2("VERIFICADA", "VERIFIED") }
      : x.status === "review" ? { ...AMBAR, s: E2("En revisión · To’Latino la verifica en 72 h", "In review · To’Latino verifies it within 72 h"), tag: E2("EN REVISIÓN", "IN REVIEW") }
      : tocaComprobar(x) ? { ...ROJO, s: tocaTxt(c, x.vence), tag: tagToca(c) }
      : x.status === "expired" ? { ...ROJO, s: x.vence ? E2(`Venció el ${dia(c, x.vence)}`, `Expired on ${dia(c, x.vence)}`) : motivoL(c, x.motivo, x.local) ?? E2("Venció según el registro oficial", "Expired per the official registry"), tag: E2("VENCIDA", "EXPIRED") }
      : { ...ROJO, s: motivoL(c, x.motivo, x.local) ?? E2("No se pudo verificar · revisa el número", "Could not be verified · check the number"), tag: E2("NO VERIFICADA", "NOT VERIFIED") };
    const deCat = L.catalogo.some((k) => k.key === x.kind), quita = !d.soloVer && (!deCat || vivas.filter((y) => L.catalogo.some((k) => k.key === y.kind)).length > 1), renueva = !d.soloVer && !!x.number && (x.status === "valid" ? pronto(c, x.vence) : x.status !== "review");
    const acts = [
      ...(renueva && !porVencer(x) ? [{ l: x.status === "not_found" ? E2("Mandarla otra vez", "Send it again") : x.recomprobar ? E2("Pedir que la comprueben", "Ask for the check") : E2("Ya la renové", "I renewed it"), v: "secondary", icon: "calendar", off: c.pending, onClick: () => c.run(() => licenciaRenovada(d.id, x.id), enviada(c)) }] : []),
      ...(quita ? [{ l: E2("Quitar", "Remove"), v: "secondary", off: c.pending, onClick: () => c.run(() => licenciaQuitar(d.id, x.id), E2("Licencia quitada.", "License removed.")) }] : [])];
    return { key: x.id, icon: "law", ibg: st.ibg, ifg: st.ifg, t: `${bi(c, x.title)}${x.estado ? ` · ${x.estado}` : ""}`, s: st.s, ...(x.quien ? { m: `${E2("LA DIO", "ISSUED BY")}: ${x.quien}` } : {}), tag: st.tag, tone: st.tone, chev: false, acts: acts.length ? acts : undefined };
  }) });
  for (const x of vivas.filter(porVencer)) { const t = (T.d.t[x.id] ?? "").trim();
    out.push({ type: "field", k: `${E2("TRÁMITE DE LA RENOVACIÓN", "RENEWAL APPLICATION")} · ${bi(c, x.title).toUpperCase()}`, val: T.d.t[x.id] ?? "", max: 40, ph: E2("El número que te dio el estado", "The number the state gave you"), onChange: (v: string) => T.set({ t: { ...T.d.t, [x.id]: limpio(v) } }),
      help: x.tramite ? E2(`Enviado: ${x.tramite}. Si vence antes de que la verifiquemos, tus carros siguen hasta 10 días más, sin el sello.`, `Sent: ${x.tramite}. If it expires before we verify it, your cars stay up to 10 more days, without the seal.`) : E2("Con este número antes de que venza, tus carros siguen hasta 10 días más mientras la verificamos. Sin él, quedan en pausa el día que venza.", "With this number before it expires, your cars stay up to 10 more days while we verify it. Without it, they are paused the day it expires.") });
    out.push({ type: "acts", items: [{ l: E2("Ya la renové", "I renewed it"), v: "secondary", icon: "calendar", off: c.pending, onClick: () => c.run(() => licenciaRenovada(d.id, x.id, t), t || x.tramite ? enviada(c) : E2("Enviada sin número de trámite. Si vence antes de verificarla, tus carros quedan en pausa.", "Sent without an application number. If it expires before we verify it, your cars are paused."), () => T.set({ t: { ...T.d.t, [x.id]: "" } })) }] }); }
  for (const x of vivas) { out.push({ type: "field", k: `${E2("NÚMERO", "NUMBER")} · ${bi(c, x.title).toUpperCase()}`, val: F.d.nums[x.id] ?? "", max: 40, pre: x.label, ph: E2("Como sale en tu licencia", "As it appears on your license"), onChange: (v) => F.set({ nums: { ...F.d.nums, [x.id]: limpio(v) } }), help: x.status === "valid" && x.dealer ? E2("Si cambias el número, vuelve a revisión y el sello se quita. Tus carros siguen hasta 10 días mientras se verifica.", "If you change the number, it goes back to review and the seal is removed. Your cars stay up to 10 days while it is verified.") : x.status === "valid" ? E2("Si cambias el número, vuelve a revisión y deja de contar hasta que se verifique.", "If you change the number, it goes back to review and stops counting until it is verified.") : ayudaNum(c, x.local) });
    if (x.local) out.push(campoQuien(c, `${E2("QUIÉN TE LA DIO", "WHO ISSUED IT")} · ${bi(c, x.title).toUpperCase()}`, F.d.quien[x.id] ?? "", (v) => F.set({ quien: { ...F.d.quien, [x.id]: quienTxt(v) } })));
    if (pideFecha(x)) out.push(campoFecha(c, `${E2("VENCE", "EXPIRES")} · ${bi(c, x.title).toUpperCase()}`, F.d.fechas?.[x.id] ?? "", (v) => F.set({ fechas: { ...F.d.fechas, [x.id]: v } }))); }
  if (vivas.some((x) => x.kind === "usdot")) out.push({ type: "note", tone: "info", icon: "info", t: bi(c, NOTA_USDOT.dueno) });
  // Salud y Profesionales: la licencia es de cada persona; se agrega en su hoja (?det=lcp:).
  if (L.personas) out.push(L.personas.length ? { type: "rows", k: E2("LAS DE TU EQUIPO", "YOUR TEAM’S"), items: L.personas.map((x): Fila => ({ key: `per:${x.id}`, icon: "users", t: x.who ?? "—", s: `${bi(c, x.title)}${x.number ? ` · ${x.number}` : ""}`, tag: x.status === "valid" && x.falta ? E2("FALTA LA FECHA", "DATE MISSING") : x.status === "valid" ? E2("VERIFICADA", "VERIFIED") : x.status === "review" ? E2("EN REVISIÓN", "IN REVIEW") : tocaComprobar(x) ? tagToca(c) : x.status === "expired" ? E2("VENCIDA", "EXPIRED") : x.status === "sin_fecha" ? E2("FALTA LA FECHA", "DATE MISSING") : E2("NO VERIFICADA", "NOT VERIFIED"), tone: x.status === "valid" && x.falta ? "action" : x.status === "valid" ? "signal" : x.status === "review" ? "action" : "danger", chev: true, onClick: () => c.det(`lcp:${x.member}`) })) }
    : { type: "note", tone: "info", icon: "users", t: E2("Todavía no hay licencias de tu equipo. Se agregan persona por persona.", "No team licenses yet. Add them person by person.") });
  const sinLic = L.personas && !d.soloVer ? d.equipo.filter((m) => m.st === "ok" && !L.personas!.some((x) => x.member === m.id)) : [];
  if (sinLic.length) out.push({ type: "rows", k: E2("AGREGAR LA DE UNA PERSONA", "ADD ONE FOR A PERSON"), items: sinLic.map((m): Fila => ({ key: `lcp:${m.id}`, icon: "users", t: m.name, s: E2("Sin licencia puesta", "No license added"), onClick: () => c.det(`lcp:${m.id}`) })) });
  if (L.alcohol) out.push({ type: "rows", k: E2("ALCOHOL", "ALCOHOL"), items: [{ key: "licor", icon: "law", t: E2("Licencia de licor", "Liquor license"), s: L.alcohol === "sin" ? E2("Con ella verificada puedes marcar artículos con alcohol", "Once verified you can mark alcohol items") : E2("Se envía y se renueva en Entrega › Alcohol", "Sent and renewed in Delivery › Alcohol"), tag: L.alcohol === "sin" ? E2("SIN LICENCIA", "NO LICENSE") : bi(c, ESTADO_LICENCIA_ALCOHOL[L.alcohol]).toUpperCase(), tone: L.alcohol === "verificada" ? "signal" : L.alcohol === "sin" ? "neutral" : L.alcohol === "revision" || L.alcohol === "por_vencer" ? "action" : "danger", chev: true, onClick: () => c.go("dlv") }] });
  const tengo = new Set([...vivas.map((x) => x.kind), ...L.permisos.flatMap((p) => p.opciones.map((o) => o.kind))]), libres = d.soloVer ? [] : L.catalogo.filter((k) => !tengo.has(k.key));
  if (libres.length) out.push({ type: "chips", k: E2("AGREGAR UNA LICENCIA", "ADD A LICENSE"), help: E2("se verifica antes de salir", "verified before it shows"), items: libres.map((k) => ({ l: k.l, v: "filter", onClick: () => c.run(() => licenciaAgregar(d.id, k.key), enviada(c)) })) });
  if (!out.length) out.push({ type: "note", tone: "info", icon: "info", t: E2("Todavía no podemos comprobar licencias de tu categoría en tu estado. Cuando podamos, las agregas aquí.", "We can’t check licenses for your category in your state yet. When we can, you’ll add them here.") });
  if (vivas.some((x) => LIC_LEGAL.includes(x.kind))) out.push({ type: "chips", k: E2("LO QUE NO HACES · SALE EN TU PÁGINA", "WHAT YOU DO NOT DO · SHOWN ON YOUR PAGE"), items: NO_HAGO(E2).map((x, i) => ({ l: x[2], v: L.cant === (c.es ? x[0] : x[1]) ? "selected" : "filter", onClick: () => c.run(() => noHago(d.id, i), E2("Guardado · ya se ve en tu página", "Saved · it shows on your page now")) })) });
  // Iglesias (4ia): los sellos no bloquean nada; el 501(c)(3) es opcional. Bienes Raíces (4ib) y Autos (4ic): el sello sale solo con la licencia verificada.
  // H-2 · La licencia que se declara para recibir solicitudes (mudanza) cuenta para eso desde que se declara: la regla de «solo cuenta la comprobada» vale para lo demás.
  if (L.permisos.some((p) => p.solicitudes)) out.push({ type: "note", tone: "ink", icon: "law", t: E2("Para recibir solicitudes de mudanza basta con declarar tu licencia con su número: cuenta desde ese momento, mientras To’Latino la revisa. Si no la encontramos, dejan de llegarte. «Verificada» sale solo cuando la comprobamos.", "To get moving requests, declaring your license with its number is enough: it counts from that moment, while To’Latino reviews it. If we can’t find it, they stop. “Verified” shows only once we check it.") });
  else out.push(d.cat === "NEG-FE" ? { type: "note", tone: "ink", icon: "law", t: E2("Los sellos salen solo cuando To’Latino los revisa en el registro público. El 501(c)(3) es opcional: no tenerlo nunca sale en tu página.", "Badges show only after To’Latino checks the public registry. The 501(c)(3) is optional: not having it never shows on your page.") }
    : d.cat === "NEG-DEALER" ? { type: "note", tone: "ink", icon: "law", t: E2("El sello de dealer con licencia sale solo cuando To’Latino revisa tu licencia en el registro público de tu estado. Si vendes a plazos, agrega la licencia de venta a plazos. Nadie garantiza la aprobación de un préstamo.", "The licensed dealer badge shows only after To’Latino checks your license in your state’s public registry. If you sell on installments, add the installment seller license. No one guarantees loan approval.") }
    : d.cat === "NEG-INMUEBLE" ? { type: "note", tone: "ink", icon: "law", t: E2("El sello de agente con licencia o «NMLS» sale solo cuando To’Latino revisa tu licencia en el registro público de tu estado. Nadie garantiza la aprobación de un préstamo.", "The licensed agent or “NMLS” badge shows only after To’Latino checks your license in your state’s public registry. No one guarantees loan approval.") }
    : d.cat === "NEG-PRO" ? { type: "note", tone: "ink", icon: "law", t: E2("Nadie te garantiza un resultado. En EE. UU. un notario no es abogado: tu página lo dice.", "No one can guarantee a result. In the U.S. a notary is not a lawyer: your page says so.") }
    : vivas.some((x) => x.local) || L.permisos.some((p) => p.opciones.some((o) => o.local)) ? { type: "note", tone: "ink", icon: "law", t: E2("Lo que declaras y lo que comprobamos no es lo mismo: solo cuenta la licencia que To’Latino comprueba.", "What you declare and what we check are not the same: only the license To’Latino verifies counts.") }
    : { type: "note", tone: "ink", icon: "law", t: E2("Lo que declaras y lo que comprobamos no es lo mismo: solo cuenta la licencia que To’Latino encuentra en el registro oficial.", "What you declare and what we check are not the same: only the license To’Latino finds in the official registry counts.") });
  return { blocks: out, ed: vivas.length ? { F, l: E2("Guardar", "Save"), valid: true, toast: E2("Enviado. To’Latino lo revisa en 72 h.", "Sent. To’Latino checks it within 72 h."),
    apply: async (z: { nums: Record<string, string>; quien: Record<string, string>; fechas?: Record<string, string> }) => { for (const x of vivas) { const v = (z.nums[x.id] ?? "").trim(), q = x.local ? (z.quien[x.id] ?? "").trim() : null; if (v && (v !== (x.number ?? "") || (q !== null && q !== (x.quien ?? "")))) { const r = await licenciaNumero(d.id, x.id, v, q); if (!r.ok) return r; }
      const f = pideFecha(x) ? (z.fechas?.[x.id] ?? "").trim() : ""; if (f && f !== fechaDeIso(x.dicha ?? null)) { const r = await licenciaFecha(d.id, x.id, f); if (!r.ok) return r; } } return { ok: true } as Res; } } as unknown as Sec["ed"] : null };
}
