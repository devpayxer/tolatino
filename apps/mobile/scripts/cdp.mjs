#!/usr/bin/env node
/* 8a · Humo de las cáscaras en el emulador (CI): habla con el WebView de una app de pruebas por el protocolo de DevTools (los builds de pruebas
   dejan depurar el WebView; los de producción no) para ver lo que de verdad muestra la cáscara.
   Uso: node cdp.mjs <puerto> titulo                 → imprime el título y la URL de la página
        node cdp.mjs <puerto> ir <ruta>              → navega (en el origen de la página) y espera
        node cdp.mjs <puerto> eval "<expresión>"      → imprime el resultado
   Sin dependencias (WebSocket de Node 22). */
const [puerto, op, arg] = process.argv.slice(2);
// 25 dic · Una app congelada (otra app delante) no contesta: a los 30 s se dice y se sale, en vez de esperar cinco minutos sin explicación.
const tope = setTimeout(() => { console.error("✗ cdp: el WebView no contestó en 30 s (la app está congelada o detrás de otra)"); process.exit(1); }, 30_000);
const L = await (await fetch(`http://127.0.0.1:${puerto}/json`)).json();
const p = L.find((x) => x.type === "page");
if (!p) { console.error("✗ sin página en el WebView"); process.exit(1); }
const ws = new WebSocket(p.webSocketDebuggerUrl);
await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = mal; });
let id = 0;
const pedir = (method, params = {}) => new Promise((ok) => { const n = ++id; ws.addEventListener("message", function f(e) { const m = JSON.parse(e.data); if (m.id === n) { ws.removeEventListener("message", f); ok(m.result); } }); ws.send(JSON.stringify({ id: n, method, params })); });
// 25 dic · Lo que la página lanzó (o que DevTools no contestó) se escribe en la salida de error: un «undefined» solo no dice si falló la app o la prueba.
const evaluar = async (expression) => {
  const x = await pedir("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (!x?.result || x.exceptionDetails) console.error(`  cdp · ${x ? String(x.exceptionDetails?.exception?.description ?? x.exceptionDetails?.text ?? "sin resultado").slice(0, 300) : "DevTools contestó con un error (la página cambió a mitad)"}`);
  return x?.result?.value;
};
if (op === "titulo") console.log(JSON.stringify({ titulo: await evaluar("document.title"), url: await evaluar("location.href"), texto: await evaluar("document.body.innerText.slice(0, 400)") }));
else if (op === "ir") { await evaluar(`location.href = location.origin + ${JSON.stringify(arg)}`); await new Promise((r) => setTimeout(r, 6000)); console.log("ok"); }
else if (op === "eval") console.log(JSON.stringify(await evaluar(arg)));
clearTimeout(tope);
ws.close();
