import {openSync,readSync,closeSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {solve,csv,probe,parse} from './engine.mjs'
import {demo} from './cases.mjs'

function read(path){
  const fd=path&&path!=='-'?openSync(path,'r'):0
  try{
    const b=Buffer.alloc(2**24+1)
    let size=0
    while(size<b.length){
      const n=readSync(fd,b,size,b.length-size)
      if(!n)break
      size+=n
    }
    if(size===b.length)throw Error('Input exceeds 16 MiB')
    return parse(new TextDecoder('utf8',{fatal:true}).decode(b.subarray(0,size)))
  }finally{if(fd!==0)closeSync(fd)}
}

try{
  const [op,file,...extra]=process.argv.slice(2)
  if(extra.length||file!==undefined&&!['--csv','--summary','--verify','--example'].includes(op))
    throw Error('See --help')
  const show=x=>console.log(JSON.stringify(x))
  if(op==='--help')console.log(`Callgrove · 声源区域
node cli.mjs                 Two possible locations / 双解示例
node cli.mjs --example       Example input / 示例输入
node cli.mjs --summary field.json    Six recorder example / 实测示例
node cli.mjs file.json       Solve one survey / 求解
node cli.mjs --csv report.json   Tile export / 区域导出
node cli.mjs --verify report.json   Replay all fields / 重算核对
node cli.mjs --batch < list.json   Up to 100 inputs / 最多 100 组
Use - for stdin / 用 - 从标准输入读取`)
  else if(op==='--batch'){
    const list=read()
    if(!Array.isArray(list)||list.length>100)throw Error('Up to 100 inputs')
    show(list.map(d=>solve(d)))
  }else if(op==='--verify'){
    const report=read(file)
    if(!isDeepStrictEqual(report,solve(report.input)))throw Error('Report differs from replay')
    console.log('Verified')
  }else if(op==='--example'){
    const cases=await import('./cases.mjs')
    if(!Object.hasOwn(cases,file??'demo'))throw Error('Use demo, grove, fault, blocked or field')
    show(cases[file??'demo'])
  }else if(op==='--summary'){
    const {input,inner,outer,visited,limited,scenarios}=solve(read(file))
    const scale=input.side/1024
    show({innerM2:inner*scale**2,outerM2:outer*scale**2,visited,limited,
      witnesses:scenarios.map(({witness:p},k)=>p&&({
        omitted:k?String.fromCharCode(64+k):null,x:p[0]*scale,y:p[1]*scale,
        approximateSpeed:probe(input,...p)[k].full
      }))})
  }else if(op==='--csv'){
    const raw=read(file)
    process.stdout.write(csv(solve(raw.input??raw)))
  }else if(!op){
    const {inner,outer,visited}=solve(demo),m2=(demo.side/1024)**2
    console.log(JSON.stringify({innerM2:inner*m2,outerM2:outer*m2,visited,
      probes:[32,64,96].map(x=>({x,y:64,...probe(demo,x*8,512)[0]}))},null,2))
  }else show(solve(read(op)))
}catch(e){console.error(e.message);process.exitCode=1}
