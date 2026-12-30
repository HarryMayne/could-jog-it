import json,glob,math,re,sys
def clean(n):
    n=re.sub(r'\s+(Underground|DLR|Rail|\(London\)|ELL)?\s*(Station)?$','',n.replace(' (London)','')); return n.strip()
def hav(a,b):
    p=math.pi/180; x=math.sin((b[0]-a[0])*p/2)**2+math.cos(a[0]*p)*math.cos(b[0]*p)*math.sin((b[1]-a[1])*p/2)**2
    return 12742*math.asin(math.sqrt(x))
def load(l):
    pos={};routes=[]
    for d in('outbound','inbound'):
        j=json.load(open(f'tfl/{l}-{d}.json'))
        nm={}
        for s in j['stations']+[x for q in j['stopPointSequences'] for x in q['stopPoint']]:
            i=s.get('stationId') or s['id']; n=clean(s['name']); nm[s['id']]=n; nm[i]=n; pos.setdefault(n,(s['lat'],s['lon']))
        for r in j['orderedLineRoutes']: routes.append([nm.get(i,i) for i in r['naptanIds']])
    return pos,routes
tot=0;allr=[]
lines=sorted(f[4:-14] for f in glob.glob('tfl/*-outbound.json'))
names=set()
for l in lines:
    pos,routes=load(l); names|=set(pos)
    w=lambda a,b:hav(pos[a],pos[b])
    left={frozenset(e) for r in routes for e in zip(r,r[1:]) if e[0]!=e[1]}
    # drop express skips: edge a-b where some route goes a..x..b
    for r in routes:
        for i in range(len(r)):
            for k in range(i+2,min(i+9,len(r))): 
                e=frozenset((r[i],r[k]))
                if e in left and len(e)==2 and l!='circle': left.discard(e); print('  skip-edge',l,set(e))
    full=sum(w(*e) for e in left); out=[]
    while left:
        best=(0,None)
        for r in routes:
            cur=[];L=0
            for a,b in zip(r,r[1:]):
                if a==b: continue
                if frozenset((a,b)) in left and frozenset((a,b)) not in {frozenset(x) for x in cur}: cur.append((a,b));L+=w(a,b)
                else: cur=[];L=0
                if L>best[0]+1e-9: best=(L,list(cur))
        L,p=best
        if not p: print('stuck',l,left);break
        left-={frozenset(e) for e in p}; out.append((L,p[0][0],p[-1][1],len(p)+1)); allr.append((L,l,p[0][0],p[-1][1],len(p)+1))
    print(f'## {l}: {len(pos)} stations, {full:.1f} km straight-line, {len(out)} runs')
    for o in out: print('   %.1f km  %s -> %s (%d stations)'%o)
print(len(allr),'runs',round(sum(r[0] for r in allr)),'km; unique station names',len(names))
print('SORTED'); 
for r in sorted(allr): print('  %.1f %s: %s -> %s (%d)'%r)
