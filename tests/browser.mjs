import {chromium} from "playwright"
import {createServer} from "node:http"
import {mkdirSync,readFileSync} from "node:fs"
import {resolve} from "node:path"
import {createRequire} from "node:module"
import {execFileSync} from "node:child_process"
import assert from "node:assert/strict"
import {demo,grove,field,fault,blocked} from "../cases.mjs"

const dir=resolve(process.env.CAPTURE||"dist/shots")
mkdirSync(dir,{recursive:true})
const root=resolve(process.env.STATIC_ROOT||".")
const files=["index.html","style.css","app.mjs","engine.mjs","cases.mjs","parse.mjs","LICENSE"]
const disk=f=>readFileSync(resolve(root,f))
const prefix="/callgrove/"
let url=process.argv[2], server
if(!url){
  server=createServer((req,res)=>{
    const f=req.url.slice(prefix.length)||"index.html"
    if(!req.url.startsWith(prefix)||!files.includes(f))return res.writeHead(404).end()
    const mime=f.endsWith(".json")?"application/json":f.endsWith(".mjs")?"text/javascript":f==="LICENSE"?"text/plain":f.endsWith(".css")?"text/css":"text/html"
    res.writeHead(200,{"Content-Type":mime+";charset=utf-8"}).end(disk(f))
  })
  await new Promise(done=>server.listen(0,"127.0.0.1",done))
  url="http://127.0.0.1:"+server.address().port+prefix
}
assert.equal(new URL(url).pathname,prefix)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium"})
console.log("Chromium", browser.version(),process.argv[2]||prefix)
try{
 await Promise.all([1280,390,320].map(async width=>{
  const page=await browser.newPage({viewport:{width,height:width>500?950:844},isMobile:width<500,hasTouch:width<500})
  const errors=[],seen=new Set(), checks=[]
  page.setDefaultTimeout(45000)
  page.on("pageerror",e=>errors.push(e.message))
  page.on("console",m=>{if(["error","warning"].includes(m.type()))errors.push(m.text())})
  page.on("requestfailed",r=>errors.push(r.url()))
  page.on("response",r=>{
    if(r.url().startsWith("blob:"+new URL(url).origin+"/"))return
    const name=r.url().slice(url.length)||"index.html"
    if(!r.ok()||!r.url().startsWith(url)||!files.includes(name))errors.push(r.url())
    else{
      seen.add(name)
      checks.push(r.body().then(b=>b.equals(disk(name))||name).catch(e=>e.message))
    }
  })
  const get=id=>page.locator("#"+id)
  const shot=async label=>page.screenshot({path:resolve(dir,width+"-"+label+".png"),fullPage:true})
  let scans=0,replays=0
  async function audit(){
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const violations=await page.evaluate(async()=>(await axe.run()).violations.map(v=>[v.id,v.impact,v.nodes.map(n=>n.target)]))
    assert.deepEqual(violations,[])
    scans++
  }
  async function save(id){
    const [dl]=await Promise.all([page.waitForEvent("download"),get(id).click()])
    return dl
  }
  async function download(label,expected){
    const file=resolve(dir,width+"-"+label+".json")
    await (await save("json")).saveAs(file)
    const data=JSON.parse(readFileSync(file))
    assert.deepEqual(data.input,expected)
    assert.equal(execFileSync(process.execPath,["cli.mjs","--verify",file],{encoding:"utf8"}).trim(),"Verified")
    replays++
    return data
  }
  const value=id=>get(id).textContent()
  async function ready(){
    await page.locator("#visited",{hasText:"2013"}).waitFor()
    await page.addScriptTag({path:createRequire(import.meta.url).resolve("axe-core/axe.min.js")})
    assert.equal(await page.locator("html").getAttribute("lang"),"en")
    assert.equal(await value("inner"),"5.093")
    assert.equal(await value("outer"),"13.063")
  }
  await page.goto(url)
  await ready();await audit();await shot("demo")
  await download("demo",demo)
  await get("method").press("Enter");await get("guide").waitFor()
  await audit();await page.keyboard.press("Escape")
  const cuts=page.locator("#bands button")
  assert.equal(await cuts.count(),2)
  const start=await value("point")
  await get("map").press("ArrowRight")
  assert.notEqual(await value("point"),start)
  for(const i of [0,1]){
    await cuts.nth(i).click()
    assert.match(await value("result"),/Compatible/)
    assert.equal(parseFloat((await value("point")).slice(2))>64,Boolean(i))
    if(i)await shot("east")
  }
  await get("home").click()
  await get("map").click()
  assert.match(await value("result"),/Ruled out/)
  await get("witness").click();assert.match(await value("result"),/Compatible/)
  await get("in").click();await get("out").click()
  await get("low").fill("350")
  assert(await get("json").isDisabled())
  await get("solve").click();await get("error").waitFor()
  await get("reset").click()
  for(const [name,d] of Object.entries({field,grove,fault,blocked})){
    await get("example").selectOption(name)
    const r=await download(name,d)
    if(name==="field"){
      assert.match(await value("caption"),/lightfooti/)
      assert.equal(r.inner,178);assert.equal(r.outer,449)
      await get("fit").click()
      const dl=await save("csv")
      assert(readFileSync(await dl.path()).equals(execFileSync(process.execPath,["cli.mjs","--csv","-"],{input:JSON.stringify(d)})))
    }
    if(name==="fault"){
      await get("scenario").selectOption("0")
      assert.equal(await value("outer"),"0")
      await get("scenario").selectOption("4")
      assert(+await value("inner")>0)
      await get("fit").click()
    }
    await audit();await shot(name)
    if(name==="blocked"){
      assert.equal(await value("outer"),"0")
      assert(await get("witness").isDisabled())
      await get("drop").check();await get("solve").click()
      await download("repaired",fault)
    }
  }
  await get("edit").click();await audit()
  await get("source").fill('{"side":8,"side":9}')
  await get("apply").click();await get("invalid").waitFor()
  const unresolved={side:8,depth:5,speed:[320,320],drop:0,
    stations:[[0,100,15625,15625],[800,100,15625,15625],[0,700,15625,15625]]}
  await get("source").fill(JSON.stringify(unresolved))
  await get("apply").click()
  assert.equal(await value("inner"),"0")
  assert(+await value("outer")>0)
  assert.match(await value("result"),/Compatible/)
  await download("exact",unresolved)
  await get("import").setInputFiles({name:"bad.json",mimeType:"application/json",buffer:Buffer.from("{}")})
  await get("notice").waitFor()
  assert.equal(await value("inner"),"0")
  await get("import").setInputFiles(resolve(dir,width+"-field.json"))
  await get("notice").waitFor({state:"hidden"})
  await get("example").selectOption("field")
  await get("lang").click()
  assert.equal(await page.locator("html").getAttribute("lang"),"zh-CN")
  await get("fit").click()
  await audit();await shot("zh")
  await get("edit").click();await audit();await page.keyboard.press("Escape")
  await page.reload()
  await ready()
  const license=await page.locator('a[download="LICENSE.txt"]').evaluate(async a=>{
    const response=await fetch(a.href)
    return response.ok ? Array.from(new Uint8Array(await response.arrayBuffer())) : []
  })
  assert(Buffer.from(license).equals(disk("LICENSE")))
  assert.deepEqual(seen,new Set(files))
  assert.deepEqual((await Promise.all(checks)).filter(x=>x!==true),[])
  assert.deepEqual(errors,[])
  console.log({width,scans,replays,files:files.length,errors})
  await page.close()
 }))
} finally {await browser.close();server?.close()}
