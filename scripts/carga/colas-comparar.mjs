#!/usr/bin/env node
/* Colas · Compara listaCasos (la página de casos de Super Admin › Colas) del árbol de trabajo contra la de un commit anterior: la salida debe ser IDÉNTICA.
   Uso: DATABASE_URL=postgres://…@127.0.0.1:…/… node scripts/carga/colas-comparar.mjs --ref <commit> [--colas rec,ticket] [--completo]      (p. ej. el commit anterior al cambio)
   Base: una DESECHABLE con casos sembrados: CARGA_ESCALA=0.1 node scripts/carga/colas-semilla.mjs (~6 100 abiertos; con 1 son ~61 000 y tarda mucho más).
   Las dos versiones corren dentro de UNA transacción «repeatable read read only» (misma foto de la base y mismo now() de SQL, sin tocar el reloj de la base).
   Date.now() de TypeScript (la etiqueta «esp» de cada caso) se deja quieto en el now() de esa foto.
   Matriz (equipos con ver colas): todo / solo hzl / hzl+alw con 4 colas × (todas las colas, cada una y una inexistente) × 8 combinaciones de Míos / Sin asignar /
   Vencidos × TODAS las páginas de 50 (más la 0 y una de más) + todas las de 7 (el corte cae en empates) con los filtros apagados (--completo: también con los 8).
   Además se comprueba que las páginas de 7 juntas dan los ids de la cola sin repetir ninguno. Los equipos que salen antes de cualquier SQL (sin permiso de ver
   colas, sin colas) se comparan aparte y no cuentan en las combinaciones. Para en la primera diferencia e imprime la primera fila distinta. */
import { createRequire } from "node:module";
import { candado, pool, fin } from "./lib/comun.mjs";

const require = createRequire(import.meta.url);
const { cargarApp } = require("../../pruebas/lib/ts-servidor.cjs");
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const REF = opt("ref", null), SOLO = opt("colas", null)?.split(","), COMPLETO = args.includes("--completo");
if (!REF) { console.error("falta --ref <commit> (el código anterior contra el que se compara)"); process.exit(2); }
await candado();

const cli = await pool.connect();
await cli.query("begin isolation level repeatable read read only");
const AHORA = Number((await cli.query("select (extract(epoch from now()) * 1000)::float8 as ms")).rows[0].ms);
Date.now = () => AHORA;
// Tamaño de página y desplazamiento a la medida (solo esta comparación): la consulta de la página dice «limit 50 offset N» en las dos versiones.
let tam = 50, desde = 0;
const enviar = cli.query.bind(cli); // la consulta de la app pasa tal cual (solo cambia el tamaño de la página); no es una consulta nueva de esta herramienta
const db = { query: (t, v) => enviar(tam === 50 || typeof t !== "string" ? t : t.replace(/limit 50 offset \d+/, "limit " + tam + " offset " + desde), v) };
/* Lo que listaCasos no usa y arrastra media aplicación (auditar, el panel del negocio, la pasarela de pagos, las citas de ayuda) va de mentira; las constantes y
   los textos que sí usa (cfgSql, MOTIVO de disputas, TEMAS, APELABLE…) salen del código real (del commit en --ref para el viejo). */
const S = {
  "apps/web/lib/db.ts": { db: () => db, tx: async () => { throw new Error("no se usa"); } },
  "apps/web/lib/admin.ts": { auditar: async () => undefined }, "apps/web/lib/cache-aviso.ts": { cacheConAviso: (f) => f },
  "apps/web/lib/pagos/pasarela.ts": { pasarela: {} }, "apps/web/lib/panel.ts": { telefonoBonito: (t) => t }, "apps/web/lib/ayuda-cita.ts": { FOTO_AYUDA_SQL: "null" },
};
const RUTA = "apps/web/lib/admin-colas.ts";
const nuevo = cargarApp(RUTA, S, {}), viejo = cargarApp(RUTA, S, { ref: REF });
const TODAS = cargarApp("apps/web/lib/colas.ts", S, {}).ORDEN_COLAS;

const mio = (await cli.query(`select assigned_to as id from queue_items where assigned_to is not null limit 1`)).rows[0].id;
const staff = (cities, colas, puede = () => true) => ({ id: mio, phone: "+10000000000", first_name: "Equipo", last_name: null, nick: null, lang: "es", estado: "ok", hasta: null, role: "staff", roleName: "Staff", cities, ciudadesRol: cities, ciudadVista: null, colas, puede });
const equipos = { todo: staff([], TODAS), hzl: staff(["hzl"], TODAS), dos: staff(["hzl", "alw"], ["rec", "cambio", "ticket", "medios"]) };
const aparte = { sinPermiso: staff([], TODAS, (s, a) => !(s === "colas" && a === "ver")), sinColas: staff([], []) };

let combinaciones = 0, filas = 0;
function igual(etiqueta, a, b) {
  const ja = JSON.stringify(a), jb = JSON.stringify(b);
  if (ja === jb) return;
  console.log(`DIFERENTE ${etiqueta}`);
  const ca = a.casos ?? [], cb = b.casos ?? [];
  const k = ca.findIndex((x, i) => JSON.stringify(x) !== JSON.stringify(cb[i]));
  if (k >= 0 || ca.length !== cb.length) console.log(`  primera fila distinta (${k >= 0 ? k : Math.min(ca.length, cb.length)}):\n  viejo: ${JSON.stringify(ca[k >= 0 ? k : ca.length])}\n  nuevo: ${JSON.stringify(cb[k >= 0 ? k : cb.length])}`);
  else console.log(`  las filas son iguales; cambian los conteos:\n  viejo: ${JSON.stringify({ ...a, casos: 0 })}\n  nuevo: ${JSON.stringify({ ...b, casos: 0 })}`);
  process.exit(1);
}
const las = async (s, f) => { const a = await viejo.listaCasos(s, f), b = await nuevo.listaCasos(s, f); return [a, b]; };

for (const [nom, s] of Object.entries(aparte)) { tam = 50; const [a, b] = await las(s, { pag: 1 }); igual(`${nom} (aparte)`, a, b); console.log(`aparte · ${nom}: idéntico, ${a.casos.length} filas`); }

for (const [nom, s] of Object.entries(equipos)) {
  for (const cola of [null, ...(SOLO ?? TODAS), "noexiste"]) {
    for (let m = 0; m < 8; m++) {
      const f0 = { cola, mios: !!(m & 1), sinAsignar: !!(m & 2), vencidos: !!(m & 4) };
      tam = 50; desde = 0;
      const primera = await viejo.listaCasos(s, { ...f0, pag: 1 }), hay = primera.hay;
      const ultima = Math.max(1, Math.ceil(hay / 50));
      const paginas = [0, ...Array.from({ length: ultima + 1 }, (_, i) => i + 1)];
      for (const pag of paginas) {
        const [a, b] = await las(s, { ...f0, pag });
        igual(`${nom} ${JSON.stringify({ ...f0, pag, tam: 50 })}`, a, b); combinaciones++; filas += a.casos.length;
      }
      if (m === 0 || COMPLETO) {
        tam = 7;
        const ids = [], vistos = new Set();
        for (let d = 0; d < hay + 7; d += 7) {
          desde = d;
          const [a, b] = await las(s, { ...f0, pag: 1 });
          igual(`${nom} ${JSON.stringify({ ...f0, desde: d, tam: 7 })}`, a, b); combinaciones++; filas += a.casos.length;
          for (const x of b.casos) { if (vistos.has(x.id)) { console.log(`ID REPETIDO ${x.id} en ${nom} ${JSON.stringify(f0)} (páginas de 7)`); process.exit(1); } vistos.add(x.id); ids.push(x.id); }
        }
        if (ids.length !== hay) { console.log(`LAS PÁGINAS DE 7 SUMAN ${ids.length} y hay ${hay}: ${nom} ${JSON.stringify(f0)}`); process.exit(1); }
        tam = 50; desde = 0;
      }
    }
  }
  console.log(`equipo ${nom}: ok (acumulado ${combinaciones} combinaciones)`);
}
console.log(`combinaciones: ${combinaciones} · idénticas: ${combinaciones} · filas comparadas: ${filas} · (los 2 equipos sin SQL, aparte, idénticos)`);
await cli.query("rollback"); cli.release(); await fin(); process.exit(0);
