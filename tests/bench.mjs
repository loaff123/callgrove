import {solve,refine,tileTest,probe} from '../engine.mjs'
import {demo,field,grove,fault} from '../cases.mjs'
import {cpus,arch,platform,release} from 'node:os'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const seed=360194
let state=seed
function rand(n){
  state=(Math.imul(state,1664525)+1013904223)>>>0
  return Math.floor(n*state/4294967296)
}
function make(n=5,drop=0){
  const side=96,x=rand(9601),y=rand(9601),v=333+rand(16),margin=[200,1000,8000,24000][rand(4)]
  const stations=Array.from({length:n},()=>{
    const a=rand(9601),b=rand(9601)
    const us=10000*Math.hypot(a-x,b-y)/v
    return [a,b,Math.floor(us)-margin,Math.ceil(us)+margin]
  })
  return {side,depth:10,speed:[320,360],stations,drop}
}
function uniform(d){
  const test=tileTest(d)
  let inner=0,outer=0,visited=0
  for(let y=0;y<1024;y+=32)for(let x=0;x<1024;x+=32){
    const {possible,full}=test(x,y,32)
    if(possible)outer+=1024
    if(full)inner+=1024
    visited++
  }
  return {visited,inner,outer}
}
// Relax by assigning speeds independently to each receiver. Intersect
// emission windows. Compare at exact grid points, using floating distances.
function independent({side,speed,stations},x,y){
  let low=-Infinity,high=Infinity
  for(const [a,b,l,u] of stations){
    const metres=Math.hypot(x*side/1024-a/100,y*side/1024-b/100)
    low=Math.max(low,l-1e6*metres/speed[0])
    high=Math.min(high,u-1e6*metres/speed[1])
  }
  return low<=high
}
const sum={seed,designs:200,budget:1024,smaller:0,equal:0,wider:0,
  adaptiveGap:0,fixedGap:0,points:0,independent:0,sharedExcluded:0,sharedCertified:0,uncertain:0}
const times={adaptive:[],fixed:[]},ms=[],rows=[]
const stress=Array.from({length:10},()=>make(8,1))
for(let i=0;i<30;i++){
  const d=stress[i%10],start=performance.now()
  const r=solve(d)
  JSON.stringify(r)
  ms.push(performance.now()-start)
  assert(r.visited<=40001&&r.outer>0)
  rows.push([r.visited,r.inner,r.outer,r.limited])
}
function timed(name,fn){
  const t=performance.now(),r=fn()
  times[name].push(performance.now()-t)
  const {visited,inner,outer}=r
  return {visited,inner,outer}
}
for(let i=0;i<sum.designs;i++){
  const d=make(),a=()=>timed('adaptive',()=>refine(d,sum.budget)),b=()=>timed('fixed',()=>uniform(d))
  const [ad,fixed]=i%2?[a(),b()]:[b(),a()].reverse()
  const ag=ad.outer-ad.inner,fg=fixed.outer-fixed.inner
  assert(ad.visited<=sum.budget&&fixed.visited===sum.budget)
  assert(ad.inner<=fixed.outer&&fixed.inner<=ad.outer)
  sum.adaptiveGap+=ag;sum.fixedGap+=fg
  if(ag<fg)sum.smaller++
  else if(ag===fg)sum.equal++
  else {sum.wider++;sum.firstWider??={d,ad,fixed}}
  for(let j=0;j<100;j++){
    const x=rand(1025),y=rand(1025)
    const {full,possible}=probe(d,x,y)[0]
    const relaxed=independent(d,x,y)
    sum.points++
    if(full){sum.sharedCertified++;assert(relaxed)}
    if(relaxed){
      sum.independent++
      if(!possible){sum.sharedExcluded++;sum.firstRejected??={d,x,y}}
      else if(!full)sum.uncertain++
    }
  }
}
assert(sum.sharedExcluded>0)
// Clustered sensors with generous time bands stress breadth-first overhead.
const cluster={side:96,depth:10,speed:[320,360],drop:0,
  stations:[[0,0,0,23000],[600,0,0,23000],[0,600,0,23000]]}
sum.counterexample=cluster
sum.presets={}
for(const [k,d] of Object.entries({demo,field,grove,fault,cluster})){
  const {visited,inner,outer}=refine(d,sum.budget)
  sum.presets[k]={adaptive:{visited,inner,outer},fixed:uniform(d)}
}
assert(sum.presets.cluster.fixed.inner>sum.presets.cluster.adaptive.inner)
writeFileSync('dist/baseline.json',JSON.stringify(sum,null,2)+'\n')
const peakMiB=process.resourceUsage().maxRSS/1024,p95=ms.toSorted((a,b)=>a-b)[28]
console.log(JSON.stringify({node:process.version,platform:platform(),kernel:release(),arch:arch(),
  cpu:cpus()[0].model,p95,peakMiB,ms,rows,stress,comparisonMs:times},null,2))
assert(p95<1000&&peakMiB<450)
