import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {solve,tileTest,probe,refine,csv,parse} from '../engine.mjs'
import {demo,field,grove,fault,blocked} from '../cases.mjs'

let rejected=0
function reject(fn){assert.throws(fn);rejected++}
for(const d of [null,[],{},1,{...demo,x:1},...[
  {depth:3},{depth:11},{side:257},{side:7},{side:8.5},{drop:1},{drop:2},{drop:false},
  {speed:[299,330]},{speed:[300,381]},{speed:[350,349]},{speed:[340.5,350]},
  {stations:Array(13).fill([10,10,0,0])},{stations:[]},
  ...[[0,0,0],[12801,0,1,1],[-1,0,0,0],[1,1,2,1],[0,1,2,1000001],
    [0,0,-1000001,5],[1,1,4.1,5]].map(s=>({stations:[s,...demo.stations]}))
].map(r=>({...demo,...r}))])reject(()=>solve(d))
for(const t of ['{"side":1,"\\u0073ide":2}','-0','1.2','1e-400','9007199254740993'])reject(()=>parse(t))
for(const k of [-1,1025,1.5])reject(()=>probe(field,k,1))
reject(()=>tileTest(field)(1024,1024,1))
reject(()=>refine(field,0));reject(()=>refine(field,40002))
for(const [op,input] of [['-',Buffer.of(255)],['-',Buffer.alloc(2**24+1,32)],['--batch',JSON.stringify(Array(101).fill(demo))],
  ['--verify',JSON.stringify(solve(blocked)).replace('"outer":0','"outer":1e-400')]]){
  const r=spawnSync(process.execPath,['cli.mjs',op],{input})
  assert.equal(r.status,1);assert.equal(r.stdout.length,0);assert(r.stderr.length);rejected++
}
assert.deepEqual(JSON.parse(readFileSync('field.json')),field)
for(const x of [256,768])assert(probe(demo,x,512)[0].full)
assert.equal(probe(demo,512,512)[0].possible,null)
assert.equal(solve(blocked).outer,0)
assert.deepEqual(solve(fault).scenarios.map(s=>!!s.inner),[false,false,false,false,true,false,false])
const extreme={side:256,depth:10,speed:[300,380],drop:1,stations:Array(12).fill([25600,25600,-1000000,1000000])}
assert.equal(solve(extreme).inner,1024**2)
const dup={...extreme,stations:Array(12).fill([25600,25600,0,0])}
assert.equal(solve(dup).inner,1024**2)
const deg={...demo,stations:[[0,0,0,0],[0,1,0,0],[1,0,0,0]]}
const capped=solve(deg)
assert(capped.limited&&capped.visited===40001)
assert(capped.inner===0&&capped.outer>0)
assert(probe(deg,0,0)[0].possible===null)
const third={...demo,speed:[300,380],stations:[[0,0,0,0],[100,0,2999,3000],[0,100,2999,3000]]}
const [a,b]=probe(third,0,0)[0].fullRatio
assert.equal(a*3,b*1000)
const captured=tileTest(third)
third.speed[0]=370
assert(captured(0,0,1).possible)
assert.equal(probe(third,0,0)[0].possible,null)

let cases=0,samples=0
const seed=8349756
let state=seed
function rand(n){
  state=(Math.imul(state,1664525)+1013904223)>>>0
  return Math.floor(state*n/2**32)
}
// Compare the conflict-based pruning against explicit rescans after each omission.
for(let i=0;i<120;i++){
  const n=4+rand(9),side=8+rand(249)
  const d={side,depth:6,speed:[300,380],drop:1,stations:Array.from({length:n},()=>{
    const x=rand(side*100),y=rand(side*100)
    const t=Math.round(Math.hypot(x-side*50,y-side*50)*1e4/340)
    return [x,y,t-rand(80000),t+rand(80000)]
  })}
  const test=tileTest(d),singles=d.stations.map((_,k)=>
    tileTest({...d,drop:0,stations:d.stations.filter((_,j)=>j!==k)}))
  for(let k=0;k<50;k++){
    const s=1+rand(512),args=[rand(1025-s),rand(1025-s),s],result=test(...args)
    singles.forEach((fn,j)=>{
      const row=fn(...args)
      for(const name of ['possible','full'])assert.equal(result[name]>>(j+1)&1,row[name])
      samples++
    })
  }
  const shifted={...d,stations:d.stations.toReversed().map(([x,y,l,h])=>[side*100-x,y,l+50000,h+50000])}
  const left=solve(d),right=solve(shifted)
  assert.deepEqual([left.inner,left.outer],[right.inner,right.outer])
  assert.deepEqual(left.scenarios.slice(1).map(s=>[s.inner,s.outer]),
    right.scenarios.slice(1).reverse().map(s=>[s.inner,s.outer]))
  cases++
}
for(const d of [demo,field,grove,fault,blocked]){
  const r=solve(d)
  assert.equal(csv(r).trim().split('\n').length,1+r.tiles.length)
  for(const [i,s] of r.scenarios.entries())if(s.witness)assert(probe(d,...s.witness)[i].full)
}
console.log(JSON.stringify({seed,rejected,cases,omissionChecks:samples,cap:capped.visited,unresolved:capped.outer},null,2))
