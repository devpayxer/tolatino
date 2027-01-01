import sys,re
s=open(sys.argv[1],encoding='utf8').read()
i=s.index('"k-pedidos":')
# retroceder hasta el inicio del objeto de imagenes: declaraciones "var xx=" + "data:..." , objeto "={"
a=s.rindex('={',0,i); b=s.index('}',i)
obj=s[a+1:b+1]
v0=s.index('var ',s.index('hydrateRoot')) ; first=s.index('="data:image'); st=s.rindex('var ',0,first)
dec=s[st:a]
dec=dec[:dec.rindex(';')+1] if not dec.rstrip().endswith('}') else dec
print(len(dec),obj[:200],obj[-200:], repr(s[a-60:a+20]))
pairs=re.findall(r'(?:"([^"]+)"|([A-Za-z_$][\w$]*)):([A-Za-z_$][\w$]*)',obj)
vals=dict(re.findall(r'([A-Za-z_$][\w$]*)=("data:image[^"]*"|\'data:image[^\']*\'|`data:image[^`]*`)',s[st:i]))
import json
out={};miss=[]
for q,n,v in pairs:
    k=q or n
    if v in vals: out[k]=vals[v]
    else: miss.append(k)
print(len(pairs),len(out),miss[:20])
open('imgs.js','w',encoding='utf8').write('export default {\n'+',\n'.join(json.dumps(k)+':'+v for k,v in out.items())+'\n};\n')
