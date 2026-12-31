import test from 'node:test'
import assert from 'node:assert/strict'
const api = await import('./collision.mjs').catch(() => ({}))
test('collision API exists', () => assert.equal(typeof api.createSceneFromMetrics, 'function'))
const metric = { size: 100, chunks: { Alpha: { width: 100, left: 0, right: 90, ascent: 70, descent: 20 }, Beta: { width: 100, left: 0, right: 90, ascent: 70, descent: 20 } } }
const net = { stations: [{id:'a',name:'Alpha',lines:['l'],lon:0,lat:0},{id:'b',name:'Beta',lines:['l'],lon:0,lat:1}],lines:[{id:'l',edges:[['a','b']]}] }
const sch = { stations:{a:{p:[0,0],d:'e',g:'e'},b:{p:[0,10],d:'e',g:'e'}},lines:{l:[[{a:'a',b:'b',p:[0,0,0,0,10,0]}]]},river:{d:[[[5,-5],[5,15]]],g:[[[0,0],[0,1]]]}}
const make = () => api.createSceneFromMetrics(net,sch,metric)
test('ink rows honour font advance, bounds and parsed nudges', () => {
 const s=make(),a=s.candidate('a','e:2,-1'),b=s.candidate('a','e')
 assert.ok(Math.abs(a.rows[0][0]-b.rows[0][0]-2)<1e-9)
 assert.ok(Math.abs(a.rows[0][1]-b.rows[0][1]+1)<1e-9)
 assert.ok(Math.abs(a.rows[0][2]-a.rows[0][0]-1.08)<1e-9)
})
test('thick segment uses round distance, not expanded-box false positives',()=>{
 assert.equal(api.segmentHitsBox([0,0,1,1],[1.3,1.3,2,2],.4),false)
 assert.equal(api.segmentHitsBox([0,0,1,1],[1.2,1.2,2,2],.4),true)
 assert.equal(api.segmentHitsBox([0,0,1,1],[-2,.5,2,.5],0),true)
})
test('detects own station, track, river and other label consistently',()=>{
 const s=make()
 const own=s.candidate('a','e:-1,0')
 assert.ok(s.collisions(own).stations.includes('a'))
 assert.ok(s.collisions(own).tracks.includes('l'))
 const river=s.candidate('a','e:3.5,5')
 assert.equal(s.collisions(river).river,true)
 const label=s.candidate('b','e:0,-10')
 assert.deepEqual(s.collisions(s.candidate('a','e'),[label]).labels,['b'])
})
test('two rings and the link between them all count as the station',()=>{
 const n={...net,stations:net.stations.map(x=>({...x,lines:['l','m']})),lines:[...net.lines,{id:'m',edges:[['a','b']]}]}
 const s=api.createSceneFromMetrics(n,{...sch,stations:{...sch.stations,a:{...sch.stations.a,p:[0,0,6,0]}},lines:{...sch.lines,m:[[{a:'a',b:'b',p:[6,0,0,0,10,0]}]]}},metric)
 const probe=x=>({id:'probe',side:'e',rows:[[x-.1,-.1,x+.1,.1]]})
 for(const x of [0,3,6]) assert.ok(s.collisions(probe(x)).stations.includes('a'))
 assert.ok(!s.collisions(probe(9)).stations.includes('a'))
})
test('candidate side changes its own tick and supplied labels change neighbouring ticks',()=>{
 const s=make()
 assert.ok(s.collisions(s.candidate('a','w')).stations.includes('a'))
 const nearTick={id:'probe',side:'e',rows:[[-1.2,-.1,-1.1,.1]]}
 assert.ok(!s.collisions(nearTick).stations.includes('a'))
 assert.ok(s.collisions(nearTick,[s.candidate('a','w')]).stations.includes('a'))
})
