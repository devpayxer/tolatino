#!/usr/bin/env node
/* Colas · Compara listaCasos (la consulta de la página de casos) contra una copia de su versión anterior: la salida debe ser IDÉNTICA.
   Uso: DATABASE_URL=… node scripts/carga/colas-comparar.mjs <archivo-viejo-relativo-a-apps/web>   (p. ej. lib/admin-colas-viejo.ts; copia de HEAD antes del cambio)
   Matriz: 5 equipos (todo / una ciudad / dos ciudades con 4 colas / sin el permiso de ver colas / sin colas) × (todas las colas y cada una) × 8 combinaciones de Míos/Sin asignar/Vencidos ×
   páginas (1, la última, más allá de la última; con los 8 filtros apagados, también 2 y 0). Solo para una base DESECHABLE con casos sembrados. */
import { createRequire } from "node:module";
import { join } from "node:path";
import { RAIZ, app } from "./lib/app.mjs";
const pg = createRequire(join(RAIZ, "apps/web/package.json"))("pg");

const viejoRuta = process.argv[2];
if (!viejoRuta) throw new Error("falta la ruta del módulo viejo");
if (!/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL ?? "")) throw new Error("solo contra una base local");
/* El reloj queda quieto en las dos versiones (now() de la base y Date.now() de TypeScript): si no, el orden por «edad / plazo» y las etiquetas de espera
   cambian entre dos consultas hechas con un segundo de diferencia y la comparación vería diferencias que no lo son. */
const AHORA = Date.now(), AHORA_SQL = `'${new Date(AHORA).toISOString()}'::timestamptz`;
Date.now = () => AHORA;
const poolQuery = pg.Pool.prototype.query;
pg.Pool.prototype.query = function (t, v) { return poolQuery.call(this, typeof t === "string" ? t.replace(/\bnow\(\)/g, AHORA_SQL) : t, v); };
const nuevo = await app("lib/admin-colas.ts"), viejo = await app(viejoRuta), colasM = await app("lib/colas.ts");
const TODAS = colasM.ORDEN_COLAS;
const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
const asignados = (await c.query(`select distinct assigned_to as id from queue_items where assigned_to is not null limit 3`)).rows.map((r) => r.id);
const MIO = asignados[0];
const staff = (cities, colas) => ({ id: MIO, phone: "+10000000000", first_name: "Equipo", last_name: null, nick: null, lang: "es", estado: "ok", hasta: null, role: "staff", roleName: "Staff", cities, ciudadesRol: cities, ciudadVista: null, colas, puede: () => true });
const equipos = {
  todo: staff([], TODAS),
  hzl: staff(["hzl"], TODAS),
  dos: staff(["hzl", "alw"], ["rec", "cambio", "ticket", "medios"]),
  sinPermiso: { ...staff([], TODAS), puede: (s, a) => !(s === "colas" && a === "ver") },
  sinColas: staff([], []),
};
let n = 0, malas = 0, filasTotal = 0;
const reintentar = async (s, f) => {
  for (let i = 0; i < 3; i++) {
    const [a, b] = [await viejo.listaCasos(s, f), await nuevo.listaCasos(s, f)];
    const ja = JSON.stringify(a), jb = JSON.stringify(b);
    if (ja === jb) return { ok: true, a };
    if (i === 2) return { ok: false, a, b };
  }
};
for (const [nom, s] of Object.entries(equipos)) {
  for (const cola of [null, ...TODAS, "noexiste"]) {
    for (let m = 0; m < 8; m++) {
      const f0 = { cola, mios: !!(m & 1), sinAsignar: !!(m & 2), vencidos: !!(m & 4) };
      const primera = await viejo.listaCasos(s, { ...f0, pag: 1 });
      const ultima = Math.max(1, Math.ceil(primera.hay / primera.porPagina));
      for (const pag of new Set(m === 0 ? [1, 2, ultima, ultima + 5, 0] : [1, ultima, ultima + 5])) {
        n++;
        const r = await reintentar(s, { ...f0, pag });
        if (!r.ok) { malas++; console.log("DIFERENTE", nom, JSON.stringify({ ...f0, pag })); }
        else filasTotal += r.a.casos.length;
      }
    }
  }
}
console.log(`combinaciones: ${n} · idénticas: ${n - malas} · distintas: ${malas} · filas comparadas: ${filasTotal}`);
await c.end(); process.exit(malas ? 1 : 0);
