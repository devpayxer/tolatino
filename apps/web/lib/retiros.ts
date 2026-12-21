import "server-only";
import { db } from "./db";

/* 9m · Retiros del fabricante (recalls, L524) con los datos PÚBLICOS de NHTSA, sin pagar y sin llamar a nadie al mostrar una página: el archivo de
   retiros se baja una vez al mes (infra/retiros/generar.sh → vehicle_recalls) y aquí se cruza por marca, modelo y año. Lo que dicen los datos
   públicos es «este modelo y año tiene N retiros»; si ESTE carro (su VIN) ya se arregló lo confirma el dealer o nhtsa.gov con el VIN (la página lo
   dice así, sin inventar). «No lo manejes» (do_not_drive) va primero. */
export type Retiro = { campana: string; componente: string | null; resumen: string | null; arreglo: string | null; fecha: string | null; noManejar: boolean };
export type RetirosModelo = { cargados: boolean; porCarro: Record<string, Retiro[]> };

/* 21 dic (D-4, cambio 20) · El cruce por marca y modelo con lo que escribe NHTSA (upper(make), upper(model): cae en vehicle_recalls_modelo_idx).
   Antes todo signo se volvía espacio y «Mercedes-Benz» («MERCEDES BENZ») nunca cruzaba con «MERCEDES-BENZ», ni «F-150» con «F-150». Ahora cada
   marca y modelo prueba sus formas (tal cual, guion por espacio, espacio por guion y sin separadores): «F150», «F 150» y «F-150» dan con el mismo.
   La misma función la usa el barrido de retiros nuevos (lib/recordatorios-veh.ts). Guardián recordatorioUnaVez. */
export const formas = (s: string | null | undefined): string[] => {
  const b = String(s ?? "").toUpperCase().replace(/[^A-Z0-9 -]+/g, " ").replace(/\s*-\s*/g, "-").replace(/\s+/g, " ").trim();
  return b ? [...new Set([b, b.replace(/-/g, " "), b.replace(/ /g, "-"), b.replace(/[ -]/g, "")])] : [];
};
/* Las filas (llave, marca, modelo, año) para el unnest: una por cada combinación de formas. */
export function filasCruce(L: { k: string; make: string | null; model: string | null; year: number | null }[]) {
  const k: string[] = [], mk: string[] = [], md: string[] = [], y: number[] = [];
  for (const c of L) if (c.year) for (const a of formas(c.make)) for (const b of formas(c.model)) { k.push(c.k); mk.push(a); md.push(b); y.push(c.year); }
  return [k, mk, md, y] as [string[], string[], string[], number[]];
}

export async function retirosDe(carros: { id: string; make: string | null; model: string | null; year: number | null }[]): Promise<RetirosModelo> {
  const cargados = ((await db().query(`select 1 from geo_loads where kind = 'retiros' and status = 'ok' limit 1`)).rowCount ?? 0) > 0;
  const L = carros.filter((c) => c.make && c.model && c.year);
  if (!L.length) return { cargados, porCarro: {} };
  const r = await db().query<{ k: string; campaign: string; component: string | null; summary: string | null; remedy: string | null; fecha: string | null; dnd: boolean }>(
    `with c (k, make, model, year) as (select * from unnest($1::text[], $2::text[], $3::text[], $4::int[])),
          x as (select distinct on (c.k, v.campaign) c.k, v.campaign, v.component, left(v.summary, 600) as summary, left(v.remedy, 400) as remedy, v.report_date, v.do_not_drive as dnd
                  from c join vehicle_recalls v on upper(v.make) = c.make and upper(v.model) = c.model and v.year = c.year order by c.k, v.campaign)
     select k, campaign, component, summary, remedy, to_char(report_date, 'MM/DD/YYYY') as fecha, dnd from x
      order by k, dnd desc, report_date desc nulls last limit 400`,
    filasCruce(L.map((c) => ({ k: c.id, make: c.make, model: c.model, year: c.year }))));
  const porCarro: Record<string, Retiro[]> = {};
  for (const x of r.rows) (porCarro[x.k] ??= []).push({ campana: x.campaign, componente: x.component, resumen: x.summary, arreglo: x.remedy, fecha: x.fecha, noManejar: x.dnd });
  return { cargados, porCarro };
}
