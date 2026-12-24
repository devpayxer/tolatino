// Navegador persistente. node demonio.cjs <puerto>. POST cuerpo JS → corre con {nueva,entrarComo,sql,foto,txt,errores,S,B,ok}. S persiste entre llamadas.
// La copia limpia: variable REV_COPIA (ver METODO.md).
const COPIA=process.env.REV_COPIA; if(!COPIA) throw new Error('falta REV_COPIA');
process.chdir(COPIA);
const http=require('http'),path=require('path');
const N=COPIA+'/pruebas/lib/';
const ENT=require(N+'entorno.cjs'); const NN=require(N+'negocio-nuevo.cjs');
const { chromium }=require('playwright');
const S={}, reg=[]; let b; const CAP=process.env.REV_CAPTURAS||path.join(COPIA,'..','cap');
const B=ENT.B;
async function nueva({movil=true,lang='es',tel=null,ciudad='hzl'}={}){
  const c=await b.newContext(movil?{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1}:{viewport:{width:1280,height:900}});
  c.setDefaultTimeout(8000); await NN.medios(c);
  await c.addCookies([{name:'tl_loc',value:ciudad+'|centro|30',url:B},...(lang==='en'?[{name:'tl_lang',value:'en',url:B}]:[])]);
  const p=await c.newPage(); vig(p); c.on('page',vig);
  if(tel) await NN.entrarComo(p,tel);
  return p;
}
const vistos=new WeakSet();
function vig(p){ if(vistos.has(p))return; vistos.add(p);
  const d=()=>p.url().replace(B,'');
  p.on('pageerror',e=>reg.push('PAGEERROR '+d()+' '+String(e.message).slice(0,300)));
  p.on('console',m=>{ if(m.type()==='error'&&!/status of 404/.test(m.text())) reg.push('CONSOLA '+d()+' '+m.text().slice(0,300)); });
  p.on('response',r=>{ if(r.status()>=400&&!/teselas|pexels/.test(r.url())) reg.push('HTTP'+r.status()+' '+r.request().method()+' '+r.url().replace(B,'')+' (en '+d()+')'); });
}
const foto=async(p,n,full=false)=>{const f=path.join(CAP,n+'.png');await p.screenshot({path:f,fullPage:full});return f;};
const txt=async(p,max=4000)=>(await p.innerText('body')).replace(/[ \t]+/g,' ').replace(/\n\s*\n+/g,'\n').slice(0,max);
const errores=()=>reg.splice(0);
// desborde horizontal + textos cortados + imágenes rotas
const revisa=(p)=>p.evaluate(()=>{const w=document.documentElement.clientWidth;const o=[];
  if(document.documentElement.scrollWidth>w+1)o.push('DESBORDE '+document.documentElement.scrollWidth+'>'+w);
  for(const i of document.images) if(i.complete&&!i.naturalWidth&&i.getBoundingClientRect().width)o.push('IMG ROTA '+i.src);
  const t=document.body.innerText; for(const re of [/\bundefined\b/,/\bNaN\b/,/\bnull\b/,/\[object/,/\{[a-z_]+\}/i,/Invalid Date/]) {const m=t.match(re); if(m)o.push('TEXTO '+m[0]+': '+t.slice(Math.max(0,m.index-40),m.index+40).replace(/\n/g,' '));}
  return o;});
const AF=Object.getPrototypeOf(async()=>{}).constructor;
(async()=>{ b=await chromium.launch();
 http.createServer((q,r)=>{let s='';q.on('data',x=>s+=x);q.on('end',async()=>{const L=[];const log=(...a)=>L.push(a.map(x=>typeof x==='string'?x:JSON.stringify(x,null,1)).join(' '));
  try{const v=await Promise.race([new AF('nueva','entrarComo','sql','foto','txt','errores','revisa','S','B','ENT','NN','log',s)(nueva,NN.entrarComo,NN.sql,foto,txt,errores,revisa,S,B,ENT,NN,log),new Promise((_,j)=>setTimeout(()=>j(new Error('tope 90 s')),90000))]); if(v!==undefined)log(v);}
  catch(e){log('ERROR '+String(e.stack||e).slice(0,1200));}
  r.end(L.join('\n')+'\n');});}).listen(+process.argv[2],'127.0.0.1',()=>console.log('listo'));
})();
