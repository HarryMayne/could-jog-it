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
# The average of the platforms and entrances lands well off these three. Checked against OpenStreetMap.
for k,(a,o) in {'custom-house':(51.50964,.0267),'heathrow-terminal-5':(51.47222,-.48773),'blackfriars':(51.51159,-.10377)}.items(): st[k].update(lat=a,lon=o)
P={k:(v['lat'],v['lon']) for k,v in st.items()}
# Split by the longest trip a train really makes, then the longest real trip left. The other lines' runs were
# first found as longest unbroken track; they are real trips already, so they keep their ids and directions.
REAL=('central','dlr','elizabeth','weaver','windrush')
S={} # real services as station ids, for network.test.ts
for (l,pos,routes,E),li in zip(out,L):
    rt=[[sid(l,n)[0] for n in r] for r in routes]; left={frozenset(e) for e in li['edges']}
    S[l]=sorted({min(tuple(r),tuple(r[::-1])) for r in rt})
    f=service if l in('circle','northern')+REAL else track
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
dlr-canning-town-stratford-international
windrush-sydenham-crystal-palace
central-ealing-broadway-north-acton
mildmay-richmond-willesden-junction
windrush-surrey-quays-new-cross
metropolitan-watford-moor-park
central-hainault-woodford
district-edgware-road-wimbledon
dlr-tower-gateway-shadwell
weaver-hackney-downs-chingford
victoria-brixton-walthamstow-central
district-turnham-green-ealing-broadway
dlr-canning-town-beckton
weaver-edmonton-green-enfield-town
windrush-surrey-quays-clapham-junction
northern-battersea-power-station-edgware
central-leytonstone-hainault
elizabeth-heathrow-terminal-5-hayes-and-harlington
dlr-lewisham-stratford
suffragette-gospel-oak-barking-riverside
metropolitan-chalfont-and-latimer-amersham
dlr-bank-woolwich-arsenal
bakerloo-elephant-and-castle-harrow-and-wealdstone
weaver-liverpool-street-cheshunt
circle-hammersmith-edgware-road
windrush-highbury-and-islington-west-croydon
hammersmith-city-barking-hammersmith
piccadilly-acton-town-heathrow-terminal-5
lioness-euston-watford-junction
mildmay-stratford-clapham-junction
jubilee-stanmore-stratford
piccadilly-heathrow-terminals-2-and-3-heathrow-terminal-4
northern-morden-high-barnet
metropolitan-uxbridge-harrow-on-the-hill
elizabeth-shenfield-whitechapel
district-upminster-richmond
elizabeth-heathrow-terminals-2-and-3-heathrow-terminal-4
metropolitan-chesham-aldgate
piccadilly-uxbridge-cockfosters
central-epping-west-ruislip-direct
elizabeth-reading-abbey-wood""".split()
# Westferry to West India Quay is left over. Three ways meet at Westferry, West India Quay and Poplar, so no two
# through runs can cover all three sides without repeating one: Lewisham to Stratford goes out to Westferry and back instead.
R=[r for r in R if {r['from'],r['to']}!={'westferry','west-india-quay'}]
for r in R:
    if r['line']=='dlr' and {r['from'],r['to']}=={'lewisham','stratford'}:
        ss=r['stations']; i=ss.index('west-india-quay'); ss[i:i+1]=['west-india-quay','westferry','west-india-quay']
        r['straightKm']=round(sum(hav(P[a],P[b]) for a,b in zip(ss,ss[1:])),1)
# keep ids stable even if track() returns the other direction (set order varies)
# the old central-epping-west-ruislip went round the Hainault loop; an id never changes its meaning
RENAME={'central-epping-west-ruislip':'central-epping-west-ruislip-direct'}
for r in R:
    if RENAME.get(r['id'],r['id']) not in ORDER:
        r['stations'].reverse(); r['from'],r['to']=r['to'],r['from']; r['id']=f"{r['line']}-{r['from']}-{r['to']}"
    r['id']=RENAME.get(r['id'],r['id'])
# Harry, 1 January 2027: the first run goes from Bank to Waterloo. Its id stays as it was.
for r in R:
    if r['id']=='waterloo-city-waterloo-bank' and r['from']=='waterloo': r['stations'].reverse(); r['from'],r['to']=r['to'],r['from']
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
open('services.json','w').write('{\n'+',\n'.join(json.dumps(l)+': [\n '+',\n '.join(json.dumps(r) for r in S[l])+']' for l in S)+'}\n')
ed={frozenset(e) for l in L for e in l['edges']}
print(len(st),'stations',len(R),'runs',round(sum(r['straightKm'] for r in R),1),'km; unique track',round(sum(hav(P[a],P[b]) for a,b in map(tuple,ed)),1))
for r in R: print(r['order'],r['straightKm'],r['stage'],r['id'],len(r['stations']))
