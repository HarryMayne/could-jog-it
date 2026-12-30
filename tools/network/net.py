# builds network.json + runs.json. ponytail: one-off data build from cached TfL API JSON
import json,re,sys
src=open('d2.py').read().split("for name,fn in")[0]; exec(src)
COL={'bakerloo':('Bakerloo','#B36305'),'central':('Central','#E32017'),'circle':('Circle','#FFD300'),'district':('District','#00782A'),'dlr':('DLR','#00A4A7'),'elizabeth':('Elizabeth line','#6950A1'),'hammersmith-city':('Hammersmith & City','#F3A9BB'),'jubilee':('Jubilee','#A0A5A9'),'liberty':('Liberty','#5D6061'),'lioness':('Lioness','#FAA61A'),'metropolitan':('Metropolitan','#9B0056'),'mildmay':('Mildmay','#0077AD'),'northern':('Northern','#000000'),'piccadilly':('Piccadilly','#003688'),'suffragette':('Suffragette','#5BBD72'),'victoria':('Victoria','#0098D4'),'waterloo-city':('Waterloo & City','#95CDBA'),'weaver':('Weaver','#823A62'),'windrush':('Windrush','#ED1B00')}
MODE=lambda l:'dlr' if l=='dlr' else 'elizabeth' if l=='elizabeth' else 'overground' if l in('liberty','lioness','mildmay','suffragette','weaver','windrush') else 'tube'
FIX={'Battersea Power':'Battersea Power Station','Custom House (for ExCel)':'Custom House','Cutty Sark (for Maritime Greenwich)':'Cutty Sark','Burnham (Berks)':'Burnham','Langley (Berks)':'Langley','Queens Park':"Queen's Park","Shepherd's Bush (Central)":"Shepherd's Bush",'Shepherds Bush':"Shepherd's Bush",'London Paddington':'Paddington','London Euston':'Euston','London Liverpool Street':'Liverpool Street',"King's Cross & St Pancras International":"King's Cross St. Pancras"}
def canon(n):
    n=re.sub(r"\s*\((H&C Line|Circle Line|Bakerloo|London|Dist&Picc Line)[^)]*\)",'',n); n=re.sub(r'[- ]Underground$','',n).strip()
    n=re.sub(r'\s+Station$','',n)
    return FIX.get(n,n)
names={}
out=[]
for l in lines:
    pos,routes,E=prep(l)
    out.append((l,pos,routes,E))
    used={x for e in E for x in e}
    for n in used: names.setdefault(canon(n),[]).append((l,n,pos.get(n)))


def slug(x): return re.sub(r'-+','-',re.sub(r'[^a-z0-9]+','-',x.lower().replace("'",'').replace('&','and'))).strip('-')
def sid(l,n):
    c=canon(n); s=slug(c)
    if c=='Bethnal Green' and l=='weaver': s='bethnal-green-overground'
    if c=='Edgware Road' and l=='bakerloo': s='edgware-road-bakerloo'
    return s,c
st={};L=[];R=[]
for l,pos,routes,E in out:
    ed=set()
    for e in E:
        ids=[]
        for n in e:
            i,c=sid(l,n); ids.append(i); p=pos.get(n)
            s=st.setdefault(i,{'id':i,'name':c,'p':[],'lines':[]}); 
            if p: s['p'].append(p)
            if l not in s['lines']: s['lines'].append(l)
        if ids[0]!=ids[1]: ed.add(tuple(sorted(ids)))
    L.append({'id':l,'name':COL[l][0],'color':COL[l][1],'mode':MODE(l),'edges':sorted(map(list,ed))})
for s in st.values():
    p=s.pop('p'); s['lat']=round(sum(a for a,_ in p)/len(p),6); s['lon']=round(sum(b for _,b in p)/len(p),6)
P={k:(v['lat'],v['lon']) for k,v in st.items()}
for (l,pos,routes,E),li in zip(out,L):
    rt=[[sid(l,n)[0] for n in r] for r in routes]; left={frozenset(e) for e in li['edges']}
    f=service if l in('circle','northern') else track
    while left:
        km,p=f(P,rt,left); left-={frozenset(e) for e in p}
        ss=[p[0][0]]+[b for _,b in p]
        if l=='circle': ss.append('edgware-road')
        a,b=ss[0],ss[-1]
        R.append({'id':f'{l}-{a}-{b}','line':l,'from':a,'to':b,'stations':ss,'straightKm':round(km,1)})

ORDER="""waterloo-city-waterloo-bank
district-earls-court-kensington-olympia
liberty-romford-upminster
northern-mill-hill-east-finchley-central
dlr-bank-westferry
windrush-sydenham-crystal-palace
weaver-liverpool-street-hackney-downs
central-ealing-broadway-north-acton
mildmay-richmond-willesden-junction
dlr-stratford-stratford-international
metropolitan-watford-moor-park
windrush-highbury-and-islington-new-cross
central-leytonstone-woodford
district-edgware-road-wimbledon
dlr-tower-gateway-shadwell
victoria-brixton-walthamstow-central
district-turnham-green-ealing-broadway
weaver-edmonton-green-enfield-town
northern-battersea-power-station-edgware
dlr-west-india-quay-woolwich-arsenal
elizabeth-heathrow-terminal-5-hayes-and-harlington
suffragette-gospel-oak-barking-riverside
metropolitan-chalfont-and-latimer-amersham
bakerloo-elephant-and-castle-harrow-and-wealdstone
elizabeth-abbey-wood-whitechapel
windrush-west-croydon-clapham-junction
circle-hammersmith-edgware-road
dlr-beckton-lewisham
hammersmith-city-barking-hammersmith
piccadilly-acton-town-heathrow-terminal-5
lioness-euston-watford-junction
mildmay-stratford-clapham-junction
weaver-chingford-cheshunt
jubilee-stanmore-stratford
piccadilly-heathrow-terminals-2-and-3-heathrow-terminal-4
northern-morden-high-barnet
metropolitan-uxbridge-harrow-on-the-hill
district-upminster-richmond
elizabeth-heathrow-terminals-2-and-3-heathrow-terminal-4
metropolitan-chesham-aldgate
piccadilly-uxbridge-cockfosters
central-epping-west-ruislip
elizabeth-reading-shenfield""".split()
# keep ids stable even if track() returns the other direction (set order varies)
want={frozenset((r['from'],r['to'])):r for r in R}
for r in R:
    if r['id'] not in ORDER:
        r['stations'].reverse(); r['from'],r['to']=r['to'],r['from']; r['id']=f"{r['line']}-{r['from']}-{r['to']}"
ids={r['id'] for r in R}
assert ids==set(ORDER),(ids-set(ORDER),set(ORDER)-ids)
for r in R:
    r['order']=ORDER.index(r['id'])+1; k=r['straightKm']; r['stage']='short' if k<15 else 'half' if k<30 else 'long'
R.sort(key=lambda r:r['order'])
nm={k:v['name'] for k,v in st.items()}
for li in L:
    cov=set()
    for r in R:
        if r['line']==li['id']: cov|={frozenset(e) for e in zip(r['stations'],r['stations'][1:])}
    assert cov=={frozenset(e) for e in li['edges']},li['id']
json.dump({'stations':sorted(st.values(),key=lambda s:s['id']),'lines':L,'runs':R},open('network.json','w'),ensure_ascii=False,indent=1)
ed={frozenset(e) for l in L for e in l['edges']}
print(len(st),'stations',len(R),'runs',round(sum(r['straightKm'] for r in R),1),'km; unique track',round(sum(hav(P[a],P[b]) for a,b in map(tuple,ed)),1))
for r in R: print(r['order'],r['straightKm'],r['stage'],r['id'],len(r['stations']))
