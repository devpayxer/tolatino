import { NextResponse } from "next/server";
import { Pool } from "pg";
import { atenderCortes } from "@/lib/db";
import { TESELAS } from "@/lib/mapa-geo";
import { ENTORNO_NOMBRE } from "@/lib/entorno";

/* Salud del servidor: app, base de datos y commit servido. Lo leen la puerta de salud del despliegue (azul/verde), la vigilancia de la vuelta atrás,
   el monitoreo de la réplica (blackbox de Prometheus) y el segundo testigo de GitHub Actions. 9o: también cuántos segundos hace que corrió el barrido
   (system_jobs) y que latió el monitoreo externo (health_checks 'vigia'): si el barrido entero o el monitoreo se callan, el testigo lo ve. Esas dos
   cifras van aparte: si fallan, la salud de la app no cambia (la puerta de salud solo mira la base). */
export const dynamic = "force-dynamic";

let pool: Pool | null = null;
function db(): Pool | null {
  if (!process.env.DATABASE_URL) return null;
  pool ??= atenderCortes(new Pool({ connectionString: process.env.DATABASE_URL, max: 2, connectionTimeoutMillis: 2000 }));
  return pool;
}

/* 16 dic · Diagnóstico del mapa SOLO en el sandbox: /api/salud?tesela=Z/X/Y[@2x][&estilo=ID] devuelve la PNG de esa tesela tal como la pinta el
   servidor de teselas interno, para mirarla sin pasar por Access. Seguridad: la URL interna es fija (TESELAS_INTERNA, del entorno); solo se
   interpolan Z/X/Y validados como enteros en rango (z 0–18, x e y dentro de la cuadrícula de ese z) y un id de estilo [a-z-]{1,40}. Tope de tiempo
   y de tamaño; nunca se guarda. En producción (y en «ensayo») el parámetro se ignora y la salud responde lo de siempre. */
const TESELA_MAX = 2 * 1024 * 1024;
async function teselaDiagnostico(u: URL): Promise<Response | null> {
  const t = u.searchParams.get("tesela");
  if (t === null || ENTORNO_NOMBRE !== "pruebas") return null;
  const m = /^(\d{1,2})\/(\d{1,6})\/(\d{1,6})(@2x)?$/.exec(t);
  const estilo = u.searchParams.get("estilo") ?? TESELAS.replace(/^\/teselas\/styles\//, "");
  const mal = (error: string) => NextResponse.json({ ok: false, error }, { status: 400, headers: { "cache-control": "no-store" } });
  if (!m) return mal("tesela: Z/X/Y (enteros), opcional @2x");
  const z = Number(m[1]), x = Number(m[2]), y = Number(m[3]), n = 2 ** z;
  if (!(z >= 0 && z <= 18 && x < n && y < n)) return mal("tesela fuera de rango (z 0–18; x, y < 2^z)");
  if (!/^[a-z-]{1,40}$/.test(estilo)) return mal("estilo: [a-z-]{1,40}");
  const url = `${process.env.TESELAS_INTERNA ?? "http://mapa:8080"}/styles/${estilo}/${z}/${x}/${y}${m[4] ?? ""}.png`;
  try {
    const r = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
    const tipo = r.headers.get("content-type") ?? "";
    const largo = Number(r.headers.get("content-length") ?? "0");
    if (!r.ok || !tipo.startsWith("image/png") || largo > TESELA_MAX) {
      void r.body?.cancel().catch(() => {});
      return NextResponse.json({ ok: false, tesela: `${r.status} ${tipo || "?"} ${largo || "?"}` }, { status: 502, headers: { "cache-control": "no-store" } });
    }
    // Se lee por trozos con tope (sin content-length, el tope corta igual).
    const trozos: Uint8Array[] = [];
    let total = 0;
    const lector = r.body?.getReader();
    for (;;) {
      const p = lector ? await lector.read() : { done: true as const, value: undefined };
      if (p.done) break;
      total += p.value.byteLength;
      if (total > TESELA_MAX) {
        void lector?.cancel().catch(() => {});
        return NextResponse.json({ ok: false, tesela: "demasiado grande" }, { status: 502, headers: { "cache-control": "no-store" } });
      }
      trozos.push(p.value);
    }
    const png = new Uint8Array(total);
    let i = 0;
    for (const c of trozos) { png.set(c, i); i += c.byteLength; }
    return new Response(png, { status: 200, headers: { "content-type": "image/png", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
  } catch (e) {
    return NextResponse.json({ ok: false, tesela: `error ${e instanceof Error ? e.name : "?"}` }, { status: 502, headers: { "cache-control": "no-store" } });
  }
}

export async function GET(req: Request) {
  const diag = await teselaDiagnostico(new URL(req.url));
  if (diag) return diag;
  const inicio = Date.now();
  let base: { ok: boolean; postgis?: string; migraciones?: number; ciudades?: number; categorias?: number; error?: string } = {
    ok: false,
    error: "sin DATABASE_URL",
  };
  const p = db();
  if (p) {
    try {
      const r = await p.query<{ v: string; m: number; c: number; k: number }>(
        `select postgis_version() as v,
                (select count(*)::int from schema_migrations) as m,
                (select count(*)::int from cities) as c,
                (select count(*)::int from categories) as k`,
      );
      const x = r.rows[0];
      base = { ok: true, postgis: x?.v, migraciones: x?.m, ciudades: x?.c, categorias: x?.k };
    } catch (e) {
      base = { ok: false, error: e instanceof Error ? e.message : "error" };
    }
  }
  // Seguridad · S-03 · La llave de la app y la de la base coinciden: declarado como el sistema y FIRMADO (lib/acceso-db.ts), la base lo cree
  // (acceso_ve_todo()). Si no (llaves distintas o sin llave), la salud falla: la puerta del despliegue no da por buena la app nueva y vuelve atrás.
  let firma: { ok: boolean; error?: string } = { ok: false, error: "sin base" };
  if (p && base.ok) {
    try {
      const { qAcceso } = await import("@/lib/acceso-db");
      const v = (await qAcceso<{ v: boolean }>({ sistema: "salud" }, "select acceso_ve_todo() as v")).rows[0]?.v === true;
      firma = v ? { ok: true } : { ok: false, error: "la base no cree la declaración firmada (la llave de la app y la de la base no coinciden)" };
    } catch (e) {
      firma = { ok: false, error: e instanceof Error ? e.message.slice(0, 160) : "error" };
    }
  }
  // 23 dic · Las categorías con su catálogo encendido (categories.catalog_on): solo sus claves, que ya son públicas. En el sandbox las páginas están detrás de
  // Access: así se ve desde fuera que un encendido entró. null = no se pudo leer; no cambia `ok`.
  let catalogo: string[] | null = null;
  if (p && base.ok) {
    try { catalogo = (await p.query<{ id: string }>("select id from categories where catalog_on order by id")).rows.map((x) => x.id); }
    catch { /* sin esta lista la salud sigue igual */ }
  }
  let latidos: { barrido_s: number | null; vigia_s: number | null } = { barrido_s: null, vigia_s: null };
  if (p && base.ok) {
    try {
      const r = await p.query<{ b: number | null; v: number | null }>(
        `select extract(epoch from now() - (select max(last_run_at) from system_jobs where name like 'barrido.%'))::int as b,
                extract(epoch from now() - (select max(at) from health_checks where service = 'vigia' and not is_test))::int as v`);
      latidos = { barrido_s: r.rows[0]?.b ?? null, vigia_s: r.rows[0]?.v ?? null };
    } catch { /* sin estas cifras la salud sigue igual */ }
  }
  // 15 dic · ¿Sirve el mapa? El servidor de teselas (tileserver-gl, servicio «mapa» del compose) está detrás de Access para quien mira desde
  // fuera; aquí se pregunta desde dentro, con tope corto. No cambia `ok`: sin mapa la app sigue (el mini mapa sale sin calles).
  let mapa: boolean | null = null;
  try {
    const r = await fetch(`${process.env.TESELAS_INTERNA ?? "http://mapa:8080"}/health`, { cache: "no-store", signal: AbortSignal.timeout(800) });
    mapa = r.ok;
  } catch { mapa = false; }
  // 16 dic · El fundador ve el mini mapa gris en el sandbox aunque `mapa` dice true: además de /health, se pide UNA tesela de verdad (la del
  // centro de Hazleton, zoom 14, por la misma ruta de estilo que usa la app) y se dice qué volvió («200 image/png 41235»). Solo diagnóstico.
  let tesela: string | null = null;
  if (mapa) {
    try {
      const r = await fetch(`${process.env.TESELAS_INTERNA ?? "http://mapa:8080"}${TESELAS.replace(/^\/teselas/, "")}/14/4734/6145.png`, { cache: "no-store", signal: AbortSignal.timeout(3000) });
      tesela = `${r.status} ${r.headers.get("content-type") ?? "?"} ${(await r.arrayBuffer()).byteLength}`;
    } catch (e) { tesela = `error ${e instanceof Error ? e.name : "?"}`; }
  }
  const cuerpo = {
    ok: base.ok && firma.ok,
    app: "tolatino-web",
    entorno: ENTORNO_NOMBRE,
    commit: process.env.TOLATINO_COMMIT ?? "desconocido",
    hora: new Date().toISOString(),
    base,
    firma,
    ...latidos,
    catalogo,
    mapa,
    tesela,
    ms: Date.now() - inicio,
  };
  return NextResponse.json(cuerpo, { status: base.ok && firma.ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
