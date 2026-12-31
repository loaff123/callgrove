import {solve,probe,parse,csv} from './engine.mjs'
import * as examples from './cases.mjs'

const el=id=>document.getElementById(id)
const text=(id,value)=>{el(id).textContent=value}
const warn=(id,message='')=>{text(id,message);el(id).hidden=!message}
const translations=Array.from(document.querySelectorAll('[data-cn]'),e=>[e,e.textContent])
let cn=false
const t=(en,zh)=>cn?zh:en
const letter=i=>String.fromCharCode(65+i)
const rounded=(x,n=3)=>Number(x.toFixed(n))
const metres=x=>x*data.input.side/1024
const label=k=>k?t('Omit ','剔除 ')+letter(k-1):t('All recorders','全部保留')
const canvas=el('map'),ctx=canvas.getContext('2d')
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const tick=x=>clamp(Math.round(x),0,1024)
let data=solve(examples.demo),preset='demo',key=preset,revision=0
let mode='0',mask=1,tiles=[],bands=[],target=null
let x=512,y=512,cx=512,cy=512,span=1024
let transform

function setLabels(){
  document.documentElement.lang=t('en','zh-CN')
  document.title=t('Callgrove · Acoustic field map','Callgrove · 野外声源图')
  text('lang',t('简中','EN'))
  el('lang').lang=t('zh-CN','en')
  for(const [element,en] of translations)element.textContent=t(en,element.dataset.cn)
  el('in').setAttribute('aria-label',t('Zoom in','放大'))
  el('out').setAttribute('aria-label',t('Zoom out','缩小'))
  canvas.setAttribute('aria-label',t('Map of compatible source locations','可行声源区域图'))
  const captions={
    demo:t('Two distant positions fit the same three arrivals. Zoom in to compare.',
      '同一组三个到达时间对应两处相距很远的位置。放大后可比较。'),
    field:t('ascr lightfooti row 30 · Relative arrivals with assumed ±500 μs. Source unknown.',
      'ascr lightfooti 第 30 行 · 相对到达时间，假设误差 ±500 微秒。声源位置未知。'),
    grove:t('Six recorders pick up a single call. Inspect the overlap near the centre.',
      '六台录音器收到同一次鸣叫。查看中央的重合区域。'),
    fault:t('One timestamp is shifted. Compare omissions to see which restore a match.',
      '一个时间戳发生了偏移。逐一剔除，查看哪些情景重新可行。'),
    blocked:t('The six picks conflict. Allow an omission and recalculate.',
      '六个时间区间有冲突。请允许剔除一台并重新计算。'),
    custom:t('Explore locations compatible with your arrival windows.',
      '查看与输入的到达时间范围相符的声源位置。')
  }
  text('caption',captions[key])
  text('case',(key==='custom'?t('Custom','自定义'):key==='field'?t('Field data','野外实测'):t('Constructed example','人工构造示例'))+
    ' · '+data.input.side+' × '+data.input.side+' m')
  el('scenario').replaceChildren(...data.scenarios.map((_,k)=>new Option(label(k),String(k))))
  if(data.input.drop)el('scenario').prepend(new Option(t('All scenarios','所有情景并集'),'union'))
  el('scenario').value=mode
  for(const a of el('rows').querySelectorAll('input')){
    const id=letter(+a.dataset.index)
    a.setAttribute('aria-label',id+' '+(a.id.startsWith('low')?t('earliest µs','最早微秒'):t('latest µs','最晚微秒')))
  }
}

function setDirty(flag){
  el('dirty').hidden=!flag
  for(const id of ['json','csv','edit'])el(id).disabled=flag
  warn('error')
}
function render(){
  const {speed,depth,drop,stations}=data.input
  el('example').value=key
  el('low').value=speed[0]
  el('high').value=speed[1]
  el('depth').value=depth
  el('drop').checked=!!drop
  el('drop').disabled=stations.length<=3
  el('rows').replaceChildren()
  for(const [i,[u,v,start,end]] of stations.entries()){
    const row=el('rows').insertRow()
    const site=document.createElement('th')
    site.scope='row'
    const b=document.createElement('b'),pos=document.createElement('small')
    b.textContent=letter(i)
    pos.textContent=u/100+', '+v/100
    site.append(b,pos)
    row.append(site)
    for(const [name,value] of [['low',start],['high',end]]){
      const input=document.createElement('input')
      Object.assign(input,{id:name+i,type:'number',min:-1000000,max:1000000,required:true,value})
      input.dataset.index=i
      row.insertCell().append(input)
    }
  }
  setDirty(false)
  warn('notice')
  setLabels()
  selectArea()
}
function change(report,name='custom',nextMode){
  revision++
  data=report
  key=name
  if(name!=='custom')preset=name
  mode=nextMode??(data.input.drop?'union':'0')
  render()
}
function readout(n,upper){
  // Directed display rounding preserves the two area bounds.
  const scaled=n*(data.input.side/1024)**2
  if(!scaled)return '0'
  const unit=scaled<1?100000:scaled<1000?1000:100
  return String((upper?Math.ceil:Math.floor)(scaled*unit)/unit)
}
function bounds(list){
  let l=1024,b=1024,r=0,u=0
  for(const [a,d,s] of list){
    l=Math.min(a,l);b=Math.min(d,b);r=Math.max(r,a+s);u=Math.max(u,d+s)
  }
  return {l,b,r,u}
}
// Navigation aid only. Split on large gaps in the x projection.
// These shortcuts make no claim about connected components.
function shortcuts(){
  const groups=[]
  let end=-Infinity
  for(const box of [...tiles].sort((a,b)=>a[0]-b[0])){
    if(box[0]>end+24)groups.push([])
    groups.at(-1).push(box)
    end=Math.max(end,box[0]+box[2])
  }
  return groups.length>=2&&groups.length<=4?groups:[]
}
function renderArea(){
  const {inner,outer}=mode==='union'?data:data.scenarios[+mode]
  const status=inner?t('Compatible','有可行区域'):outer?t('No confirmed tiles','暂无整格确认'):t('No match','无解')
  text('status',status)
  text('visited',data.visited)
  text('inner',readout(inner,false))
  text('outer',readout(outer,true))
  el('limited').hidden=!data.limited
  el('fit').disabled=!outer
  el('witness').disabled=!target
  for(const [i,row] of Array.from(el('rows').rows).entries())row.classList.toggle('skip',+mode===i+1)
  el('bands').replaceChildren()
  el('bands').hidden=!bands.length
  for(const group of bands){
    const {l,r}=bounds(group)
    const button=document.createElement('button')
    button.textContent=t('Zoom','放大')+' · x '+rounded(metres(l),2)+'–'+rounded(metres(r),2)+' m'
    button.onclick=()=>fit(group)
    el('bands').append(button)
  }
  updatePoint()
}
function selectArea(){
  mask=mode==='union'?-1:1<<Number(mode)
  tiles=data.tiles.filter(q=>q[3]&mask)
  bands=shortcuts()
  target=mode==='union'?data.scenarios.find(s=>s.witness)?.witness:data.scenarios[+mode].witness
  x=target?.[0]??512;y=target?.[1]??512
  cx=cy=512;span=1024
  renderArea()
}

function updatePoint(){
  const tests=probe(data.input,x,y)
  const find=name=>tests.findIndex((r,k)=>(mask&(1<<k))&&r[name])
  const good=find('full'),candidate=good<0?find('possible'):good
  text('point','x '+metres(x)+' m   ·   y '+metres(y)+' m')
  if(candidate<0)text('result',t('Ruled out by these arrival windows.','当前到达时间范围排除了这一点。'))
  else{
    const [low,high]=tests[candidate][good>=0?'full':'possible']
    const prefix=good>=0?t('Compatible','可行'):t('Unresolved','尚未判定')
    text('result',prefix+' · '+label(candidate)+' · ≈ '+rounded(low,5)+'–'+rounded(high,5)+' m/s')
  }
  draw()
}
function zoom(nextSpan,u=x,v=y){
  span=clamp(nextSpan,6,1024)
  cx=clamp(u,span/2,1024-span/2);cy=clamp(v,span/2,1024-span/2)
  draw()
}
function fit(group){
  if(!group.length)return
  const {l,b,r,u}=bounds(group)
  if(!group.some(([a,d,s])=>a<=x&&x<=a+s&&d<=y&&y<=d+s)){
    const [a,d,s]=group.find(q=>q[4]&mask)??group[0]
    x=a+Math.floor(s/2);y=d+Math.floor(s/2)
  }
  zoom(Math.max(r-l,u-b)*1.35,(l+r)/2,(b+u)/2)
  updatePoint()
}

function draw(){
  const width=canvas.clientWidth,height=canvas.clientHeight
  if(!width||!height)return
  const ratio=Math.min(window.devicePixelRatio||1,3)
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio)
  ctx.scale(canvas.width/width,canvas.height/height)
  const n=Math.min(width-86,height-46)
  const ox=(width-n)/2+12,oy=(height-n)/2-6
  const k=n/span
  const X=u=>ox+n/2+(u-cx)*k,Y=v=>oy+n/2-(v-cy)*k
  transform={ox,oy,n,k}
  const line=(a,b,c,d,color='rgba(161,212,188,.19)',w=1)=>{
    ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=w
    ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.stroke()
  }
  const circle=(a,b,r,color,fill=false,w=1)=>{
    ctx.beginPath();ctx.arc(a,b,r,0,2*Math.PI)
    if(fill){ctx.fillStyle=color;ctx.fill()}
    else{ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke()}
  }
  const write=(s,a,b,align='center',color='#bad7cd',font='12px monospace')=>{
    ctx.fillStyle=color;ctx.font=font;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(s,a,b)
  }
  ctx.fillStyle='#0a2422';ctx.fillRect(0,0,width,height)
  ctx.fillStyle='#133632';ctx.fillRect(ox,oy,n,n)
  ctx.fillStyle='#23463f'
  for(let a=ox;a<ox+n;a+=n/24)for(let b=oy;b<oy+n;b+=n/24)ctx.fillRect(a,b,1,1)
  const div=n<216?3:n<448?4:8
  const axis=u=>rounded(metres(u),span<=64?3:2)
  const font=n<300?'10px monospace':'11px monospace'
  for(let i=0;i<=div;i++){
    const a=ox+i*n/div,b=oy+n-i*n/div
    line(a,oy,a,oy+n);line(ox,b,ox+n,b)
    write(axis(cx-span/2+i*span/div),a,oy+n+15,'center','#bdd5cf',font)
    write(axis(cy-span/2+i*span/div),ox-7,b,'right','#bdd5cf',font)
  }
  const size=metres(span)
  text('scale',rounded(size,3)+' × '+rounded(size,3)+' m')
  ctx.save()
  ctx.beginPath();ctx.rect(ox,oy,n,n);ctx.clip()
  // Share rounded edges between neighbouring tiles at high zoom.
  // Give subpixel tiles a pixel in the overview so islands stay discoverable.
  for(const [a,d,s,,f] of tiles){
    if(a>cx+span/2||a+s<cx-span/2||d>cy+span/2||d+s<cy-span/2)continue
    const l=Math.round(X(a)),r=Math.round(X(a+s))
    const b=Math.round(Y(d)),u=Math.round(Y(d+s))
    ctx.fillStyle=f&mask?'#baf972':'#ffb15b'
    ctx.fillRect(Math.min(l,ox+n-1),Math.min(u,oy+n-1),Math.max(1,r-l),Math.max(1,b-u))
  }
  if(tiles.length){
    for(const group of bands.length?bands:[tiles]){
      const {l,r,b,u}=bounds(group)
      if(Math.min(r-l,u-b)*k>14)continue
      ctx.setLineDash([4,3])
      ctx.strokeStyle='#ffeab5'
      ctx.strokeRect(X(l)-8,Y(u)-8,(r-l)*k+16,(u-b)*k+16)
      ctx.setLineDash([])
    }
  }
  const px=X(x),py=Y(y)
  ctx.setLineDash([4,4])
  line(px,oy,px,oy+n,'#edf8ed88');line(ox,py,ox+n,py,'#edf8ed88')
  ctx.setLineDash([])
  ctx.restore()
  const used=[]
  for(const [i,[a,d]] of data.input.stations.entries()){
    const ux=a*10.24/data.input.side,uy=d*10.24/data.input.side
    const ax=X(ux),ay=Y(uy)
    if(ax<ox-1e-5||ay<oy-1e-5||ax>ox+n+1e-5||ay>oy+n+1e-5)continue
    const off=+mode===i+1
    let qx=ax,qy=ay,free=false
    for(const radius of [0,24,44,64,84]){
      for(let j=0;j<12;j++){
        const angle=Math.PI*j/6
        qx=clamp(ax+radius*Math.cos(angle),ox+12,ox+n-12)
        qy=clamp(ay+radius*Math.sin(angle),oy+12,oy+n-12)
        if(Math.hypot(px-qx,py-qy)<21||used.some(([m,v])=>Math.hypot(m-qx,v-qy)<24))continue
        free=true;break
      }
      if(free)break
    }
    used.push([qx,qy])
    const ink=off?'#95aaa3':'#f6fff4'
    line(ax,ay,qx,qy,ink)
    circle(ax,ay,3,ink,true)
    circle(qx,qy,10,'#102f2b',true);circle(qx,qy,10,ink,false,1.5)
    write(letter(i),qx,qy+1,'center',ink,'bold 12px sans-serif')
    if(off)line(qx-9,qy+9,qx+9,qy-9,ink,2)
  }
  if(px>=ox&&px<=ox+n&&py>=oy&&py<=oy+n){
    circle(px,py,6,'#112c27',false,4)
    circle(px,py,6,'white',false,2)
  }
  el('in').disabled=span<=6;el('out').disabled=span>=1024
}

function move(a,b){
  x=tick(a);y=tick(b)
  if(Math.abs(x-cx)>span/2||Math.abs(y-cy)>span/2)zoom(span)
  updatePoint()
}
canvas.onclick=e=>{
  const {ox,oy,n,k}=transform
  const rect=canvas.getBoundingClientRect()
  const u=e.clientX-rect.left-ox,v=e.clientY-rect.top-oy
  if(u<0||u>n||v<0||v>n)return
  move(cx+(u-n/2)/k,cy+(n/2-v)/k)
}
canvas.onkeydown=e=>{
  const d=e.shiftKey?10:1
  const steps={ArrowRight:[d,0],ArrowLeft:[-d,0],ArrowDown:[0,-d],ArrowUp:[0,d]}
  if(!Object.hasOwn(steps,e.key))return
  e.preventDefault()
  const [u,v]=steps[e.key]
  move(x+u,y+v)
}
el('in').onclick=()=>zoom(span/2)
el('out').onclick=()=>zoom(span*2)
el('home').onclick=()=>zoom(1024)
el('fit').onclick=()=>fit(tiles)
el('witness').onclick=()=>{if(target)move(...target)}
el('scenario').onchange=e=>{mode=e.target.value;selectArea()}
el('lang').onclick=()=>{
  cn=!cn
  setLabels()
  renderArea()
  if(!el('error').hidden)warn('error',t('Check the order of your intervals.','请检查各区间的先后顺序。'))
  if(!el('notice').hidden)warn('notice',t('Import failed. Check your file.','导入失败，请检查文件。'))
}
el('method').onclick=()=>el('guide').showModal()
el('example').onchange=e=>change(solve(examples[e.target.value]),e.target.value)
el('reset').onclick=()=>change(solve(examples[preset]),preset)
el('params').oninput=()=>{revision++;setDirty(true);warn('notice')}
el('params').onsubmit=e=>{
  e.preventDefault()
  const next=structuredClone(data.input)
  next.speed=['low','high'].map(id=>el(id).valueAsNumber)
  next.drop=Number(el('drop').checked)
  next.depth=el('depth').valueAsNumber
  let issue
  next.stations.forEach((row,i)=>{
    row[2]=el('low'+i).valueAsNumber
    row[3]=el('high'+i).valueAsNumber
    if(row[2]>row[3])issue=letter(i)+t(' · Earliest arrival exceeds latest.',' · 最早时刻晚于最晚时刻。')
  })
  if(next.speed[0]>next.speed[1])issue=t('Minimum speed exceeds maximum.','最低声速大于最高声速。')
  if(issue){warn('error',issue);return}
  const same=JSON.stringify(next)===JSON.stringify(data.input)
  change(solve(next),same?key:'custom',next.drop===data.input.drop?mode:undefined)
}
el('edit').onclick=()=>{
  warn('invalid')
  el('source').value=JSON.stringify(data.input,null,2)
  el('editor').showModal()
}
el('cancel').onclick=()=>el('editor').close()
function load(raw){
  const d=parse(raw)
  change(solve(d&&Object.hasOwn(d,'input')?d.input:d))
}
function invalid(e){
  const messages={
    'Expected side, depth, speed, drop and stations':'须提供 side、depth、speed、drop 和 stations。',
    'Side 8–256 m, depth 4–10':'边长 8–256 米，深度 4–10。',
    'Ordered speed bounds must be integers in 300–380 m/s':'声速上下限应为 300–380 米/秒的整数，按从小到大排列。',
    'Keep at least three stations, maximum twelve, drop 0 or 1':'使用 3–12 台录音器，drop 取 0 或 1，至少保留三台。',
    'Check station centimetres and ordered arrival bounds in microseconds':'请检查厘米坐标及微秒到达时间的先后顺序。',
    'Duplicate key':'键名重复。',
    'Use plain integers':'请使用简单整数。'
  }
  if(e instanceof SyntaxError)return t('Invalid JSON.','JSON 语法错误。')
  return t(e.message,messages[e.message]??'请检查输入格式、数值和文件编码。')
}
el('apply').onclick=()=>{
  try{load(el('source').value);el('editor').close()}
  catch(e){warn('invalid',invalid(e))}
}
el('import').onchange=async e=>{
  const [file]=e.target.files
  e.target.value=''
  if(!file)return
  const ticket=++revision
  if(file.size>2**24){warn('notice',t('Limit 16 MiB.','上限 16 MiB。'));return}
  try{
    const bytes=await file.arrayBuffer()
    if(ticket===revision)load(new TextDecoder('utf8',{fatal:true}).decode(bytes))
  }catch(e){if(ticket===revision)warn('notice',invalid(e))}
}
function save(ext,type,content){
  const link=document.createElement('a')
  link.download='callgrove.'+ext
  link.href=URL.createObjectURL(new Blob([content],{type}))
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
el('json').onclick=()=>save('json','application/json',JSON.stringify(data)+'\n')
el('csv').onclick=()=>save('csv','text/csv',csv(data))
render()
new ResizeObserver(draw).observe(el('plot'))
