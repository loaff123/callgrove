export {parse} from './parse.mjs'

function integer(x,a,b){return Number.isInteger(x)&&x>=a&&x<=b}
const tuple=(xs,n)=>Array.isArray(xs)&&xs.length===n
function validate(d){
  if(!d||Object.getPrototypeOf(d)!==Object.prototype||
    Object.keys(d).sort().join(' ')!=='depth drop side speed stations')
    throw Error('Expected side, depth, speed, drop and stations')
  const {side,depth,speed,drop,stations}=d
  if(!integer(side,8,256)||!integer(depth,4,10))throw Error('Side 8–256 m, depth 4–10')
  if(!tuple(speed,2)||!integer(speed[0],300,380)||!integer(speed[1],speed[0],380))
    throw Error('Ordered speed bounds must be integers in 300–380 m/s')
  if(!integer(drop,0,1)||!Array.isArray(stations)||!integer(stations.length,3+drop,12))
    throw Error('Keep at least three stations, maximum twelve, drop 0 or 1')
  for(const s of stations){
    if(!tuple(s,4)||!integer(s[0],0,side*100)||!integer(s[1],0,side*100)||
      !integer(s[2],-1000000,1000000)||!integer(s[3],s[2],1000000))
      throw Error('Check station centimetres and ordered arrival bounds in microseconds')
  }
}

// Exact ordering of small rationals. Products of whole numerators and
// denominators can exceed 2^53. Products of remainders never exceed 32e6².
function less(a,b,c,d){
  // Unequal rounded products have the same order as the exact ones.
  if(a*d!==c*b)return a*d<c*b
  const q=Math.floor(a/b),r=Math.floor(c/d)
  return q===r?(a-q*b)*d<(c-r*d)*b:q<r
}
function root(n,upper){
  let k=Math.floor(Math.sqrt(n))
  if(k*k>n)k--
  if((k+1)*(k+1)<=n)k++
  return upper&&k*k<n?k+1:k
}
function classifier({stations,speed,side,drop}){
  const n=stations.length,m=drop?n+1:1
  const sites=stations.map(([x,y])=>[256*x,256*y])
  const near=new Float64Array(n),far=new Float64Array(n)
  const slope=stations.map(a=>stations.map(b=>16*(a[2]-b[3])))
  // The reverse triangle inequality also bounds the difference of ranges.
  // This is exact for duplicate stations, even on a large tile.
  const separation=sites.map(([x,y])=>sites.map(([a,b])=>
    625*root((x-a)**2+(y-b)**2,true)))
  // At a fixed point, eliminating common emission time gives
  // v * (low[i] - high[j]) <= distance[i] - distance[j] for all i,j.
  // An empty intersection is witnessed by a single impossible pair or
  // by two incompatible bounds. Only omissions touching those pairs help.
  let conflict
  function fail(bits){conflict=bits;return null}
  function clip(skip,inner){
    let lower=0,upper=0
    let a=speed[0],b=1,c=speed[1],d=1
    const plus=inner?near:far,minus=inner?far:near
    for(let i=0;i<n;i++){
      if(i===skip)continue
      for(let j=0;j<n;j++){
        if(i===j||j===skip)continue
        const t=slope[i][j],span=separation[i][j],diff=plus[i]-minus[j]
        const z=inner?Math.max(-span,diff):Math.min(span,diff)
        const pair=(2<<i)|(2<<j)
        if(t===0){if(z<0)return fail(pair)}
        else if(t>0){
          if(less(z,t,a,b))return fail(pair|lower)
          if(less(z,t,c,d)){c=z;d=t;upper=pair}
        }else{
          if(less(c,d,-z,-t))return fail(pair|upper)
          if(less(a,b,-z,-t)){a=-z;b=-t;lower=pair}
        }
      }
    }
    return [a,b,c,d]
  }
  return (x,y,size,details)=>{
    // 25600 exact coordinate units per metre. Convert distance bounds to
    // 1/16000000 m, consistent with time in 1/16 microseconds.
    for(let i=0;i<n;i++){
      const dx=sites[i][0]-x*side*25,dy=sites[i][1]-y*side*25,w=size*side*25
      const u=Math.max(0,-dx,dx-w),v=Math.max(0,-dy,dy-w)
      const p=Math.max(Math.abs(dx),Math.abs(dx-w)),q=Math.max(Math.abs(dy),Math.abs(dy-w))
      near[i]=625*root(u*u+v*v,false)
      far[i]=625*root(p*p+q*q,true)
    }
    if(!details){
      const all=(1<<m)-1
      const common=clip(-1,false)
      const candidates=common?all:conflict
      if(common&&clip(-1,true))return [all,all]
      const trials=conflict & candidates
      let possible=common?all:0,full=0
      for(let k=1;k<m;k++){
        const bit=1<<k
        if(!(trials&bit))continue
        if(common||clip(k-1,false)){
          possible|=bit
          if(clip(k-1,true))full|=bit
        }
      }
      return [possible,full]
    }
    let possible=0,full=0
    for(let k=0;k<m;k++){
      const outer=clip(k-1,false),inner=outer&&clip(k-1,true)
      if(outer)possible|=1<<k
      if(inner)full|=1<<k
      if(details){
        const display=r=>r&&[r[0]/r[1],r[2]/r[3]]
        details.push({possible:display(outer),full:display(inner),
          possibleRatio:outer,fullRatio:inner})
      }
    }
    return [possible,full]
  }
}
export function probe(input,x,y){
  validate(input)
  if(!integer(x,0,1024)||!integer(y,0,1024))throw Error('Use map ticks 0–1024')
  const rows=[]
  classifier(input)(x,y,0,rows)
  return rows
}
// Uniform sampling is useful when a fixed tile layout is required.
export function tileTest(input){
  validate(input)
  const test=classifier(structuredClone(input))
  return (x,y,s)=>{
    if(!integer(s,1,1024)||!integer(x,0,1024-s)||!integer(y,0,1024-s))
      throw Error('Invalid square in map ticks')
    const [possible,full]=test(x,y,s)
    return {possible,full}
  }
}
export function solve(input){return refine(input,40001)}
// Analysis-only. Use solve for the canonical replayable report.
export function refine(input,limit){
  if(!integer(limit,1,40001))throw Error('Use a visit budget in 1–40001')
  validate(input)
  const check=classifier(input),tiles=[]
  const scenarios=Array.from({length:input.drop?input.stations.length+1:1},
    ()=>({inner:0,outer:0,witness:null}))
  let inner=0,outer=0,limited=false
  const queue=[[0,0,1024]],min=1024>>input.depth
  for(let k=0;k<queue.length;k++){
    const [x,y,s]=queue[k],h=s/2
    const [p,f]=check(x,y,s)
    if(!p)continue
    if(p!==f&&s>min){
      if(queue.length+4<=limit){
        queue.push([x,y,h],[x+h,y,h],[x,y+h,h],[x+h,y+h,h])
        continue
      }
      limited=true
    }
    tiles.push([x,y,s,p,f])
    if(f)inner+=s*s
    outer+=s*s
    for(let j=0;j<scenarios.length;j++){
      const row=scenarios[j]
      if(p&(1<<j))row.outer+=s*s
      if(f&(1<<j)){
        row.inner+=s*s
        row.witness??=[x+Math.floor(h),y+Math.floor(h)]
      }
    }
  }
  return {input:structuredClone(input),visited:queue.length,limited,inner,outer,tiles,scenarios}
}
export function csv({input:{side},tiles}){
  const m=side/1024
  return ['west_m,south_m,size_m,possible_bits,full_bits',
    ...tiles.map(([x,y,s,p,f])=>[x*m,y*m,s*m,p,f].join(','))].join('\n')+'\n'
}
