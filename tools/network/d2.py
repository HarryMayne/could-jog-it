import sys,io,contextlib,re
src=open('decomp.py').read().split("tot=0;allr=[]")[0]; exec(src)
lines=sorted(f[4:-14] for f in glob.glob('tfl/*-outbound.json'))
from collections import defaultdict
def prep(l):
    pos,routes=load(l)
    if l=='elizabeth':
        f=lambda n:{'London Paddington':'Paddington','London Liverpool Street':'Liverpool Street'}.get(n,n)
        routes=[[f(n) for n in r] for r in routes]
        for a,b in(('Paddington','London Paddington'),('Liverpool Street','London Liverpool Street')): pos.setdefault(a,pos.get(b))
    E={frozenset(e) for r in routes for e in zip(r,r[1:]) if e[0]!=e[1]}
    if l not in('circle','northern'):
        for r in routes:
            for i in range(len(r)):
                for k in range(i+2,min(i+9,len(r))): E.discard(frozenset((r[i],r[k])))
    return pos,routes,E
def service(pos,routes,left):
    best=(0,None)
    for r in routes:
        cur=[];L=0;seen=set()
        for a,b in zip(r,r[1:]):
            if a==b: continue
            e=frozenset((a,b))
            if e in left and e not in seen: cur.append((a,b));seen.add(e);L+=hav(pos[a],pos[b])
            else: cur=[];L=0;seen=set()
            if L>best[0]+1e-9: best=(L,list(cur))
    return best
def track(pos,routes,left):
    adj=defaultdict(list)
    for e in left:
        a,b=e; w=hav(pos[a],pos[b]); adj[a].append((b,w)); adj[b].append((a,w))
    best=[0,None]
    def go(n,seen,path,L):
        if L>best[0]+1e-9: best[0]=L;best[1]=list(path)
        for m,w in adj[n]:
            if m not in seen: seen.add(m);path.append((n,m));go(m,seen,path,L+w);path.pop();seen.discard(m)
    sys.setrecursionlimit(5000)
    for s in list(adj): go(s,{s},[],0)
    return best
for name,fn in(('REAL TRAIN',service),('TRACK',track)):
    allr=[];print('=====',name)
    for l in lines:
        pos,routes,left=prep(l); left=set(left); f=service if l=='circle' else fn
        out=[]
        while left:
            L,p=f(pos,routes,left); left-={frozenset(e) for e in p}; out.append((L,p[0][0],p[-1][1],len(p)+1)); allr.append((L,l)+out[-1][1:])
        print('##',l,len(out),'|',' ; '.join('%.1f %s>%s(%d)'%o for o in out))
    print(len(allr),'runs',round(sum(a[0] for a in allr)),'km', 'under5',sum(a[0]<5 for a in allr),'5-15',sum(5<=a[0]<15 for a in allr),'15-30',sum(15<=a[0]<30 for a in allr),'30+',sum(a[0]>=30 for a in allr))
