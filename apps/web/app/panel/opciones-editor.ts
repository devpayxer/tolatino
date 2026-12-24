/* El editor de opciones de un servicio (dash2-serv.js «OPCIONES · EL CLIENTE ELIGE UNA»), el mismo en Belleza (Servicios.tsx) y en Hogar y Auto (Oficios.tsx). Cada uno pone
   cómo se escribe el precio (`precio`), sus ejemplos y sus límites; lo demás es igual. Las reglas del servidor: lib/opciones-svc.ts. */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import { OPC, type GrupoForm } from "@/lib/opciones-svc";

type E2Fn = (es: string, en: string) => string;
const sg = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "");
export function editorOpciones<P>(E2: E2Fn, x: {
  G: GrupoForm<P>[]; setG: (g: GrupoForm<P>[]) => void; nuevo: P; letras?: number;
  vacio: string; ej: { grupo: string; una: string; otra: string };
  precio: (o: GrupoForm<P>["o"][number], pon: (p: P) => void, i: { gi: number; oi: number }) => Bloque[]; precioL: (p: P) => string;
  /* Al cambiar un nombre en español se quita el inglés que traía: no diría otra cosa que el nuevo. */
  sinInglesViejo?: boolean;
}): Bloque[] {
  const { G, setG } = x, letras = x.letras ?? OPC.letras, out: Bloque[] = [];
  const upG = (gi: number, o: Partial<GrupoForm<P>>) => setG(G.map((g, j) => (j === gi ? { ...g, ...o } : g)));
  const upO = (gi: number, oi: number, o: Partial<GrupoForm<P>["o"][number]>) => upG(gi, { o: G[gi]!.o.map((z, j) => (j === oi ? { ...z, ...o } : z)) });
  const vacia = () => ({ n: "", nEn: "", p: x.nuevo, m: 0 });
  out.push({ type: "group", k: E2("OPCIONES · EL CLIENTE ELIGE UNA", "OPTIONS · THE CLIENT PICKS ONE"), link: G.length < OPC.grupos ? E2("Agregar grupo", "Add group") : undefined, onLink: () => setG([...G, { t: "", tEn: "", o: [vacia(), vacia()] }]) });
  if (!G.length) out.push({ type: "note", tone: "info", icon: "info", t: x.vacio });
  G.forEach((g, gi) => {
    out.push({ type: "field", k: E2(`GRUPO ${gi + 1} · QUÉ ELIGE`, `GROUP ${gi + 1} · WHAT THEY PICK`), val: g.t, max: letras, ph: x.ej.grupo, onChange: (v) => upG(gi, { t: v.slice(0, letras), ...(x.sinInglesViejo ? { tEn: "" } : {}) }) });
    g.o.forEach((o, oi) => {
      out.push({ type: "field", k: E2(`OPCIÓN ${oi + 1}`, `OPTION ${oi + 1}`), val: o.n, max: letras, ph: oi === 0 ? x.ej.una : x.ej.otra, onChange: (v) => upO(gi, oi, { n: v.slice(0, letras), ...(x.sinInglesViejo ? { nEn: "" } : {}) }) },
        ...x.precio(o, (p) => upO(gi, oi, { p }), { gi, oi }),
        { type: "step", t: E2("Cambia el tiempo", "Time change"), s: o.m ? `${sg(o.m)}${Math.abs(o.m)} min` : E2("Igual", "Same"), v: `${o.m > 0 ? "+" : ""}${o.m} min`, onM: () => upO(gi, oi, { m: Math.max(OPC.mMin, o.m - 5) }), onP: () => upO(gi, oi, { m: Math.min(OPC.mMax, o.m + 5) }) });
      if (g.o.length > OPC.min) out.push({ type: "acts", items: [{ l: E2(`Quitar opción ${oi + 1}`, `Remove option ${oi + 1}`), v: "ghost", icon: "trash", onClick: () => upG(gi, { o: g.o.filter((_x, j) => j !== oi) }) }] });
    });
    out.push({ type: "acts", items: [...(g.o.length < OPC.max ? [{ l: E2("Agregar opción", "Add option"), v: "secondary" as const, icon: "plus", onClick: () => upG(gi, { o: [...g.o, vacia()] }) }] : []), { l: E2("Quitar grupo", "Remove group"), v: "ghost", icon: "trash", onClick: () => setG(G.filter((_x, j) => j !== gi)) }] });
  });
  const vis = G.filter((g) => g.t.trim());
  if (vis.length) out.push({ type: "note", tone: "info", icon: "info", t: E2("Así lo ve el cliente al reservar: ", "What clients see when booking: ") + vis.map((g) => `«${E2("Elige", "Choose")}: ${g.t}» — ${g.o.filter((o) => o.n.trim()).map((o) => `${o.n}${x.precioL(o.p)}${o.m ? ` ${sg(o.m)}${Math.abs(o.m)} min` : ""}`).join(" · ")}`).join(" / ") + "." });
  return out;
}
