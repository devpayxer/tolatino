/* 9dd-9 (BN; plan docs/diseno/plan/doordash-drive.md §4.9) · LAS CUENTAS de la conciliación con DoorDash, sin «server-only» y sin importaciones: funciones
   puras. El servidor (lib/drive-conciliacion.ts) lee la base y escribe; aquí solo se lee el reporte y se compara. Guardián driveConciliado.

   (1) leerReporteDrive: el CSV del reporte de DoorDash (el de la Reporting API o el que el equipo baja del portal), validado entero antes de cargar nada:
       tamaño, número de filas y columnas, columnas obligatorias, ids, fechas y montos (en dólares, «9.75», «$9.75» o «(1.00)» negativo; nunca flotantes:
       se pasan a centavos por el texto). Una fila mala rechaza la carga entera, con el número de línea (como Stripe con un archivo de conciliación).
   (2) compararDrive: el libro contra el reporte, ENTREGA POR ENTREGA (external_delivery_id), como Stripe concilia cada balance transaction contra su payout:
       COMPONENTE POR COMPONENTE (propina, cargo —costo menos crédito—, ajuste): cada uno que difiere es su propia diferencia y la suma de las de una entrega
       es su neto real (reporte − libro). Dentro del cargo, el costo y el crédito se separan si difieren los dos (un costo y su crédito iguales en un lado y
       nada en el otro —una cancelada que DoorDash no cobró— cuadran). Un reporte CORREGIDO (el mismo id de DoorDash con otro monto) es su propia diferencia
       (reporte_corregido: lo de antes contra lo que vale ahora). Con el día cubierto por la API, lo que SOLO trajo un CSV (otro id de DoorDash que la API no
       trae) no se suma ni encoge lo de la API, pero tampoco se pierde: es su propia diferencia (solo_en_csv, por su neto), con la firma de siempre. Además, lo que el plan pide del libro mismo: cada entrega entregada tiene su costo, su
       propina (si la hubo) y su recobro al negocio (el costo más la propina, R = C + P). */

export type LineaReporte = "delivery" | "refund" | "cancellation" | "adjustment";
export type FilaReporte = { ddId: string; tipo: LineaReporte; externo: string; dia: string; fee: number; tip: number; refund: number; ajuste: number; linea: number };
export const REPORTE_CSV_MAX_BYTES = 512 * 1024;
export const REPORTE_MAX_FILAS = 5000;              // el CSV del equipo; la API pide un día a la vez (REPORTE_API_MAX_FILAS)
export const REPORTE_API_MAX_FILAS = 50000;
export const REPORTE_CSV_MAX_DIAS = 31;
export const ERRORES_MAX = 8;
const ID_DD = /^[A-Za-z0-9._:-]{1,100}$/;
export const ID_EXTERNO = /^tl-[a-z0-9-]{3,80}$/;

/* Los nombres de columna que se aceptan (el portal y la API no siempre dicen lo mismo): el primero que esté. */
const COLUMNAS: Record<string, string[]> = {
  // El id de la TRANSACCIÓN (nunca el de la entrega: una entrega tiene varias transacciones —el cobro, un reembolso, un ajuste— y con el id de la entrega
  // una taparía a la otra).
  id: ["transaction_id", "transaction_uuid"],
  externo: ["external_delivery_id", "drive_order_id", "external_order_id"],
  tipo: ["transaction_type", "type"],
  dia: ["delivery_date", "transaction_date", "date", "created_at", "delivery_created_at"],
  fee: ["drive_fee", "delivery_fee", "fee"],
  impuesto: ["drive_fee_tax", "fee_tax", "tax"],
  tip: ["dasher_tip", "tip"],
  refund: ["refund_amount", "refund", "credit", "credit_amount"],
  ajuste: ["adjustments", "adjustment"],
};

/* Una línea de CSV con comillas («"a, b"» y «""» dentro). */
export function partirCsv(t: string): string[][] {
  const out: string[][] = [];
  let fila: string[] = [], campo = "", dentro = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i]!;
    if (dentro) {
      if (ch === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else dentro = false; }
      else campo += ch;
    } else if (ch === '"') dentro = true;
    else if (ch === ",") { fila.push(campo); campo = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      fila.push(campo); campo = "";
      if (fila.some((x) => x.trim() !== "")) out.push(fila);
      fila = [];
    } else campo += ch;
  }
  fila.push(campo);
  if (fila.some((x) => x.trim() !== "")) out.push(fila);
  return out;
}

/* Dólares → centavos por el texto (nunca por un flotante). Vacío = 0. null = no es un monto. */
export function centavosDe(x: string): number | null {
  let t = x.trim().replace(/^\$/, "").replace(/,/g, "");
  if (!t) return 0;
  let neg = false;
  if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1).replace(/^\$/, ""); }
  if (t.startsWith("-")) { neg = !neg; t = t.slice(1).replace(/^\$/, ""); }
  const m = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(t);
  if (!m) return null;
  const c = Number(m[1]) * 100 + Number((m[2] ?? "0").padEnd(2, "0"));
  return neg ? -c : c;
}

/* La fecha del reporte (AAAA-MM-DD, un ISO con hora —se toma su día escrito— o M/D/AAAA). */
export function diaDe(x: string): string | null {
  const t = x.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(t);
  if (m) return valida(`${m[1]}-${m[2]}-${m[3]}`);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return valida(`${m[3]}-${m[1]!.padStart(2, "0")}-${m[2]!.padStart(2, "0")}`);
  return null;
}
const valida = (d: string) => { const x = new Date(`${d}T00:00:00Z`); return !Number.isNaN(x.getTime()) && x.toISOString().slice(0, 10) === d ? d : null; };

const TIPOS: Record<string, LineaReporte> = {
  "": "delivery", delivery: "delivery", drive_delivery: "delivery", order: "delivery",
  refund: "refund", credit: "refund", refund_credit: "refund",
  cancellation: "cancellation", cancellation_fee: "cancellation", cancel: "cancellation", return: "cancellation", return_fee: "cancellation",
  adjustment: "adjustment", adjustments: "adjustment",
};

/* AAAA-MM-DD más n días (en UTC: solo calendario). */
export const masDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export type LecturaReporte = { ok: true; filas: FilaReporte[]; desde: string; hasta: string } | { ok: false; errores: { linea: number; es: string; en: string }[] };
/* rango: lo que se PIDIÓ (la API, un día): el reporte cubre esos días aunque no traiga filas (un día sin entregas); una fila a ±1 día entra (zona horaria de
   DoorDash) y una más lejos lo rechaza. */
export function leerReporteDrive(texto: string, o: { maxBytes?: number; maxFilas?: number; maxDias?: number; rango?: { desde: string; hasta: string } } = {}): LecturaReporte {
  const mal = (linea: number, es: string, en: string): LecturaReporte => ({ ok: false, errores: [{ linea, es, en }] });
  if (typeof texto !== "string" || !texto.trim()) return mal(0, "El archivo está vacío.", "The file is empty.");
  const max = o.maxBytes ?? REPORTE_CSV_MAX_BYTES;
  if (new TextEncoder().encode(texto).length > max) return mal(0, `El archivo pasa de ${Math.round(max / 1024)} KB.`, `The file is over ${Math.round(max / 1024)} KB.`);
  const L = partirCsv(texto.replace(/^﻿/, ""));
  if (L.length < (o.rango ? 1 : 2)) return mal(1, "El archivo no tiene filas.", "The file has no rows.");
  const maxF = o.maxFilas ?? REPORTE_MAX_FILAS, maxD = o.maxDias ?? REPORTE_CSV_MAX_DIAS;
  if (L.length - 1 > maxF) return mal(0, `El archivo pasa de ${maxF} filas: bájalo por menos días.`, `The file has more than ${maxF} rows: download fewer days.`);
  const cab = L[0]!.map((x) => x.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  if (cab.length > 60) return mal(1, "El archivo tiene demasiadas columnas.", "The file has too many columns.");
  const col: Record<string, number> = {};
  for (const [k, nombres] of Object.entries(COLUMNAS)) { const i = nombres.map((n) => cab.indexOf(n)).find((x) => x >= 0); if (i !== undefined) col[k] = i; }
  const faltan = ["id", "externo", "dia", "fee", "tip"].filter((k) => col[k] === undefined);
  if (faltan.length) return mal(1, `Faltan columnas: ${faltan.map((k) => COLUMNAS[k]![0]).join(", ")}.`, `Missing columns: ${faltan.map((k) => COLUMNAS[k]![0]).join(", ")}.`);
  const errores: { linea: number; es: string; en: string }[] = [], filas: FilaReporte[] = [], vistos = new Set<string>();
  let desde = "9999-12-31", hasta = "0000-01-01";
  for (let i = 1; i < L.length && errores.length < ERRORES_MAX; i++) {
    const r = L[i]!, v = (k: string) => (col[k] === undefined ? "" : String(r[col[k]!] ?? "").trim()), n = i + 1;
    if (r.length > cab.length + 1) { errores.push({ linea: n, es: "tiene más columnas que el encabezado", en: "has more columns than the header" }); continue; }
    const ddId = v("id"), externo = v("externo").toLowerCase(), dia = diaDe(v("dia")), tipo = TIPOS[v("tipo").toLowerCase().replace(/[\s-]+/g, "_")];
    if (!ID_DD.test(ddId)) { errores.push({ linea: n, es: "el id de DoorDash no es válido", en: "the DoorDash id is not valid" }); continue; }
    if (!ID_EXTERNO.test(externo)) { errores.push({ linea: n, es: `«${externo.slice(0, 40)}» no es una entrega de To'Latino`, en: `“${externo.slice(0, 40)}” is not a To'Latino delivery` }); continue; }
    if (!dia) { errores.push({ linea: n, es: "la fecha no es válida", en: "the date is not valid" }); continue; }
    // ±1 día de lo pedido: DoorDash puede fechar en otra zona horaria (por confirmar, LAUNCH 9dd-10); más lejos, la fila no es de ese pedido.
    if (o.rango && (dia < masDias(o.rango.desde, -1) || dia > masDias(o.rango.hasta, 1))) { errores.push({ linea: n, es: "la fecha está fuera de lo pedido", en: "the date is outside what was requested" }); continue; }
    if (!tipo) { errores.push({ linea: n, es: "el tipo de transacción no se conoce", en: "the transaction type is unknown" }); continue; }
    const fee = centavosDe(v("fee")), imp = centavosDe(v("impuesto")), tip = centavosDe(v("tip")), refund = centavosDe(v("refund")), ajuste = centavosDe(v("ajuste"));
    if ([fee, imp, tip, refund, ajuste].some((x) => x === null || Math.abs(x) > 100000)) { errores.push({ linea: n, es: "un monto no es válido", en: "an amount is not valid" }); continue; }
    const k = `${ddId}|${tipo}`;
    if (vistos.has(k)) { errores.push({ linea: n, es: "la misma transacción está dos veces", en: "the same transaction appears twice" }); continue; }
    vistos.add(k);
    filas.push({ ddId, tipo, externo, dia, fee: fee! + imp!, tip: tip!, refund: Math.abs(refund!), ajuste: ajuste!, linea: n });
    if (dia < desde) desde = dia;
    if (dia > hasta) hasta = dia;
  }
  if (errores.length) return { ok: false, errores };
  if (o.rango) { desde = o.rango.desde; hasta = o.rango.hasta; }
  if ((Date.parse(hasta) - Date.parse(desde)) / 864e5 >= maxD) return mal(0, `El archivo cubre más de ${maxD} días: bájalo por menos días.`, `The file covers more than ${maxD} days: download fewer days.`);
  return { ok: true, filas, desde, hasta };
}

/* ── La comparación ── */
export type ClaseDif = "falta_en_libro" | "falta_en_reporte" | "fee" | "tip" | "credit" | "ajuste" | "libro_incompleto" | "recobro" | "reporte_corregido" | "solo_en_csv";
/* Lo del libro de una entrega (todas sus fechas): costo = −(fee + cancel_fee + return_fee), propina = −tip, crédito = credit, ajuste = −adjustment (lo que
   cobra DoorDash: negativo en el libro = lo que se le debe); el estado de la entrega, su cierre y su recobro (reverse + carry). En las diferencias del libro
   mismo (libro_incompleto, recobro), «reporte» es lo que DEBERÍA haber. aceptada = existe en drive_deliveries con accepted_at. */
export type LibroEntrega = {
  externo: string; entrega: string | null; negocio: string | null; aceptada: boolean; estado: string | null; cierre: string | null;
  costo: number; propina: number; credito: number; ajuste: number; fees: number; tips: number; propinaAceptada: number; costoAceptado: number; recobro: number;
};
/* Lo del reporte de una entrega (sus filas VIGENTES: de cada transacción, la versión que vale). corregidas = transacciones con más de una versión; antes y
   ahora = lo neto de esas transacciones en la versión anterior y en la que vale. */
/* soloCsvN / soloCsv: transacciones que SOLO trajo un CSV en un día que cubre la API (no cuentan en el neto) y su neto; csvFuera: filas de CSV de la entrega
   que dejaron de contar porque la API cubre su día (H1: lo que desaparece con ellas se arrastra). */
export type ReporteEntrega = { externo: string; filas: number; fee: number; tip: number; refund: number; ajuste: number; corregidas: number; antes: number; ahora: number;
  soloCsvN?: number; soloCsv?: number; csvFuera?: number };
export type Diferencia = { clase: ClaseDif; externo: string; entrega: string | null; negocio: string | null; libro: number; reporte: number; dif: number };
export const netoLibro = (l: Pick<LibroEntrega, "costo" | "propina" | "credito" | "ajuste">) => l.costo + l.propina - l.credito + l.ajuste;
export const netoReporte = (r: Pick<ReporteEntrega, "fee" | "tip" | "refund" | "ajuste">) => r.fee + r.tip - r.refund + r.ajuste;
/* Las clases que comparan el libro con el reporte (su suma por entrega es el neto real) y las que no. */
export const CLASES_NETO: readonly ClaseDif[] = ["falta_en_libro", "falta_en_reporte", "fee", "tip", "credit", "ajuste"];

export function compararDrive(libro: LibroEntrega[], reporte: ReporteEntrega[], o: { cubierto: boolean }): { difs: Diferencia[]; libroN: number; reporteN: number; libroCents: number; reporteCents: number } {
  const L = new Map(libro.map((x) => [x.externo, x])), R = new Map(reporte.filter((x) => x.filas > 0).map((x) => [x.externo, x]));
  const S = new Map(reporte.filter((x) => (x.soloCsvN ?? 0) > 0).map((x) => [x.externo, x.soloCsv ?? 0]));
  const difs: Diferencia[] = [];
  let libroCents = 0, reporteCents = 0, libroN = 0;
  for (const ext of [...new Set([...L.keys(), ...R.keys(), ...S.keys()])].sort()) {
    const l = L.get(ext), r = R.get(ext), en = l?.aceptada ? l : null;
    const nl = en ? netoLibro(en) : 0, nr = r ? netoReporte(r) : 0;
    if (en) { libroN++; libroCents += nl; }
    reporteCents += nr;
    // dif = lo que el reporte cobra de más que el libro, en neto (el crédito resta: un crédito de más en el reporte es una diferencia negativa).
    const d = (clase: ClaseDif, lib: number, rep: number, dif = rep - lib) => difs.push({ clase, externo: ext, entrega: l?.entrega ?? null, negocio: l?.negocio ?? null, libro: lib, reporte: rep, dif });
    // (1) Libro ↔ reporte, componente por componente: la suma de lo de una entrega es nr − nl.
    if (r && !en) d("falta_en_libro", 0, nr);
    else if (en && !r) { if (o.cubierto && nl !== 0) d("falta_en_reporte", nl, 0); }
    else if (en && r) {
      if (en.propina !== r.tip) d("tip", en.propina, r.tip);
      if (en.costo - en.credito !== r.fee - r.refund) {
        if (en.costo !== r.fee) d("fee", en.costo, r.fee);
        if (en.credito !== r.refund) d("credit", en.credito, r.refund, en.credito - r.refund);
      }
      if (en.ajuste !== r.ajuste) d("ajuste", en.ajuste, r.ajuste);
    }
    // (2) Un reporte corregido: lo de antes contra lo que vale ahora (no cuenta en el neto: ya está en las de arriba).
    if (r && r.corregidas > 0) d("reporte_corregido", r.antes, r.ahora);
    // (2b) Lo que SOLO trajo un CSV en un día que cubre la API: su propia diferencia (no cuenta en el neto; la API no lo trae).
    const sc = S.get(ext);
    if (sc !== undefined && sc !== 0) d("solo_en_csv", 0, sc);
    // (3) El libro mismo: cada entrega entregada tiene UN costo, UNA propina (si la hubo) y su recobro (R = C + P, o con la vuelta si no la absorbió To'Latino).
    if (en && en.estado === "delivered") {
      const debe = en.costoAceptado + en.propinaAceptada;
      if (en.fees !== 1 || (en.propinaAceptada > 0 && en.tips !== 1)) d("libro_incompleto", (en.fees === 1 ? en.costoAceptado : 0) + (en.tips === 1 ? en.propinaAceptada : 0), debe);
      if (en.cierre !== "delivered" || en.recobro !== debe) d("recobro", en.recobro, debe);
    }
  }
  return { difs, libroN, reporteN: R.size, libroCents, reporteCents };
}

/* Qué se dice de cada clase (la alerta del servidor y la pantalla del Super Admin). */
export const CLASE: Record<ClaseDif, { es: string; en: string }> = {
  falta_en_libro: { es: "DoorDash la cobró y no está en el libro", en: "DoorDash charged it and it is not in the ledger" },
  falta_en_reporte: { es: "Está en el libro y no en el reporte de DoorDash", en: "It is in the ledger and not in DoorDash's report" },
  fee: { es: "Costo distinto al del libro", en: "Cost differs from the ledger" },
  tip: { es: "Propina distinta a la del libro", en: "Tip differs from the ledger" },
  credit: { es: "Reembolso o crédito de DoorDash distinto al del libro", en: "DoorDash refund or credit differs from the ledger" },
  ajuste: { es: "Ajuste de DoorDash", en: "DoorDash adjustment" },
  libro_incompleto: { es: "Entregada sin su costo o su propina en el libro", en: "Delivered without its cost or tip in the ledger" },
  recobro: { es: "Entregada sin su recobro al negocio", en: "Delivered without its recovery from the business" },
  reporte_corregido: { es: "DoorDash corrigió su reporte", en: "DoorDash corrected its report" },
  solo_en_csv: { es: "La factura (CSV) lo cobra y el reporte de la API no", en: "The invoice (CSV) charges it and the API report does not" },
};

/* La llave estable de una diferencia (la de la base: clase:external_delivery_id). */
export const llaveDif = (d: Pick<Diferencia, "clase" | "externo">) => `${d.clase}:${d.externo}`;
