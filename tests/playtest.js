import { chromium } from 'playwright'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
import { shifts } from '../src/simulation.js'

// node tests/playtest.js LABEL URL perf-campaign 1440x900 [FIRST_SHIFT] [SHIFT_COUNT]
// Shift numbers on the command line are one-based, matching the HUD.
const [label='play',site='http://127.0.0.1:4173/',action='short',resolution='1440x900',startArg,countArg]=process.argv.slice(2)
const timed=action.startsWith('perf')
const campaign=action==='campaign'||action==='perf-campaign'
const [width,height]=resolution.split('x').map(Number)
const first=Number(startArg??1)-1
const count=Number(countArg??(campaign?shifts.length-first:1))
assert(Number.isInteger(first)&&first>=0&&first<shifts.length,'Invalid starting shift')
assert(Number.isInteger(count)&&count>0&&first+count<=shifts.length,'Invalid shift count')
const short=action==='short'&&!countArg
const browser=await chromium.launch({channel:'chrome',headless:true,args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-gpu']})
const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
const logs=[]
page.on('pageerror',err=>{logs.push(err);console.error(err)})
page.on('console',msg=>{if(msg.type()==='error'||msg.type()==='warning')console.log(msg.text().slice(0,600))})
await fs.mkdir('test-output',{recursive:true})
const shot=async name=>{if(!timed)await page.screenshot({path:'test-output/'+label+'-'+name+'.png'})}
const wait=ms=>page.waitForTimeout(ms)
const click=sel=>page.locator(sel).click({timeout:4200})
const press=key=>page.keyboard.press(key)
const read=sel=>page.locator(sel).innerText()
const open=(selector,timeout=9200)=>page.waitForSelector(selector,{state:'visible',timeout})
const hidden=(selector,timeout=3500)=>page.waitForSelector(selector,{state:'hidden',timeout})
const visible=sel=>page.locator(sel).isVisible()
const isText=(sel,text,timeout=5000)=>page.waitForFunction(([s,t])=>document.querySelector(s)?.textContent.includes(t),[sel,text],{timeout})
const task=()=>page.locator('#action').textContent()
const changed=(before,timeout=10000)=>page.waitForFunction(old=>
  document.querySelector('#action').textContent!==old||document.querySelector('#state').textContent==='Resolved',
  before,{timeout})
const targetHeight=text=>{
  const mm=text.match(/(\d+)\s*mm/i)
  assert.ok(mm,'Missing target altitude in '+text)
  // Follow the on-screen surge warning. Use the upper part of a low
  // target's capture radius to clear the 92 mm wave where possible.
  const center=Number(mm[1])
  return Math.max(center,Math.min(99,center+12))
}
// The browser pilot must actually fly vertically. Aim using the visible
// altimeter and key holds, including before the first set of RAM banks.
async function flyAt(mm){
  if(await read('#travel')==='ON FOOT'){
    await press('f')
    await isText('#travel','ALT')
    await wait(210)
  }
  for(let i=0;i<3;i++){
    const h=parseInt(await read('#altitude'))
    const distance=mm-h
    if(Math.abs(distance)<5)return
    const key=distance>0?'Space':'Shift'
    await page.keyboard.down(key)
    await wait(Math.max(40,Math.abs(distance)/.0924))
    await page.keyboard.up(key)
    await wait(260)
  }
}
const approach=async()=>{
  if(!await visible('#hint'))await press('n')
  await open('#hint',12000)
}
async function onFoot(i,title){
  await press('e')
  await isText('#travel','ON FOOT')
  await wait(670)
  await shot('land-'+i)
  const step=async (n)=>{
    await approach()
    await wait(405)
    await shot('walk-'+i+'-'+n)
    await press('e')
    await wait(240)
  }
  if(title.includes('Network')){
    await step(0)
    await isText('#action','green port')
    await click('#navigate')
    await wait(930)
    await shot('cable-'+i)
    await open('#hint')
    await wait(180)
    await press('e')
    await wait(410)
    await shot('plugged-'+i)
  }else if(title.includes('ECC')){
    await step(0)
    await isText('#action','far clip')
    await step(1)
    await isText('#action','Jump')
    await step(2)
    await wait(175)
    await shot('jump-'+i)
  }else if(title==='Cooling bus offline'){
    for(let n=0;n<2;n++){
      await isText('#action',n?'right reset':'left reset')
      await approach()
      await wait(240)
      await shot('breaker-'+i+'-'+n)
      await press('e')
      await isText('#action',n?'Spinning up':'right reset',2600)
      await wait(120)
    }
    await shot('restart-'+i)
  }else if(title==='Parity mismatch'){
    // The automatic approach walks to one expected pad per key press. E
    // would replay the light sequence, so allow the grounded dwell to finish.
    await shot('pattern-'+i)
    await isText('#action','Stand on the pads',9000)
    const count=Number((await task()).match(/0\/(\d+)/)?.[1])
    assert(count>=3&&count<=5,'Unexpected parity sequence: '+await task())
    for(let n=0;n<count;n++){
      const before=await task()
      assert.ok(before.includes(n+'/'+count),before)
      await press('n')
      await changed(before,14500)
      if(n<count-1)await isText('#action',(n+1)+'/'+count)
      else await isText('#action','Verifying')
      await shot('parity-'+i+'-'+n)
    }
  }else if(title.includes('Redundancy')){
    await click('#navigate')
    await isText('#action','Step off',6000)
    await click('#navigate')
    await isText('#action','Stabilizing')
    await wait(680)
    await shot('balanced-'+i)
  }else throw Error('Unexpected repair '+title)
}
async function disk(i){
  await press('e')
  await wait(914)
  await shot('winch-'+i)
  await isText('#action','service pad')
  await wait(440)
  await shot('suspended-'+i)
  await click('#navigate')
  await wait(2020)
  await shot('carrying-'+i)
  await open('#hint')
  await wait(510)
  await shot('pad-'+i)
  await press('e')
  await isText('#action','green spare')
  await approach()
  await wait(550)
  await shot('spare-'+i)
  await press('e')
  await isText('#action','to bay')
  await click('#navigate')
  await open('#hint')
  await wait(524)
  await shot('replacement-'+i)
  await press('e')
  await wait(940)
  await shot('install-'+i)
}
async function gates(i){
  let n=0
  const total=Number((await task()).match(/ring 1 of (\d+)/)?.[1])
  assert.ok(total>0,'Missing cooling route: '+await task())
  while(n<total){
    const current=await task()
    assert.ok(current.includes('ring '+(n+1)+' of '+total),current)
    await flyAt(targetHeight(current))
    await press('r')
    await wait(timed?30:480)
    await shot('gate-'+i+'-'+n)
    if(!timed&&n===0){await press('m');await wait(1220);await shot('course-'+i);await press('m');await wait(1000)}
    if(await task()===current)await press('n')
    await changed(current,12500)
    n++
  }
  console.log('  Gates',n)
  assert.ok(!(await task()).includes('through ring'))
}
const airborne=new Set(['Packets stranded','Sensor drift','Backup power offline','Fiber link down'])
async function relay(i){
  const initial=await task()
  const total=Number(initial.match(/of (\d+)/)?.[1])
  assert.ok(total>0,'Missing air route: '+initial)
  const steps=initial.includes('Take lead')?total*2:initial.includes('Collect packet')?total+1:total
  for(let step=0;step<steps;step++){
    const current=(await task()).replace(/^Board ship · /,'')
    assert.match(current,/Collect packet|Transmit data|Scan probe|Take lead|Connect lead/)
    await flyAt(targetHeight(current))
    // A packet can be collected while climbing or descending over it.
    if(await task()!==current)continue
    await press('n')
    if(current.includes('Collect packet')){
      await changed(current,12000)
      await shot('packet-'+i+'-'+step)
      continue
    }
    await open('#hint',12000)
    await wait(130)
    await shot('air-'+i+'-'+step)
    if(current.includes('lead')){
      await press('e')
      await changed(current,3500)
    }else{
      await page.keyboard.down('e')
      try{await changed(current,4500)}finally{await page.keyboard.up('e')}
    }
    await wait(90)
  }
  console.log('  Air stages',steps)
}

async function work(i,title){
  if(airborne.has(title))return relay(i)
  if((await task()).includes('through ring'))await gates(i)
  await flyAt(title==='Drive failure'?148:101)
  await approach()
  await wait(timed?130:680)
  await shot('close-'+i)
  if(title==='Drive failure')return disk(i)
  if(!title.includes('fire'))return onFoot(i,title)
  for(let n=0;n<2;n++){
    await page.keyboard.down('e')
    try{
      await wait(790)
      await shot((n?'spread-':'work-')+i)
      await wait(1630)
    }finally{await page.keyboard.up('e')}
    if(!(await task()).includes('Put out the fire on'))break
    await wait(110)
    await approach()
    await wait(230)
  }
}

// Collect real RAF intervals only while playing. Do not count time on the
// shift-complete screens or time spent writing one shift's report to disk.
const samples=[],reports=[]
async function beginTiming(){
  await page.evaluate(()=>new Promise(resolve=>{
    const action=document.querySelector('#action')
    const overlay=document.querySelector('#overlay')
    const trace=window.pilotTrace={frames:[]}
    let last
    function sample(t){
      if(last===undefined)resolve()
      else trace.frames.push([t-last,action.textContent])
      last=t
      if(overlay.hidden)trace.pending=requestAnimationFrame(sample)
    }
    trace.pending=requestAnimationFrame(sample)
  }))
}
function summarize(frames){
  const ms=frames.map(f=>f[0]).sort((a,b)=>a-b)
  const percentile=q=>ms[Math.ceil(q*ms.length)-1]
  let elapsed=0
  const hitches=[],windows=[]
  for(const [duration,action] of frames){
    elapsed+=duration
    const second=Math.max(0,Math.ceil((elapsed-.0001)/1000)-1)
    windows[second]=(windows[second]??0)+1
    if(duration>17)hitches.push([elapsed,duration,action])
  }
  const seconds=elapsed/1000
  windows.length=Math.floor(seconds+.0000001)
  return {frames:frames.length,seconds,fps:frames.length/seconds,median:percentile(.5),
    p95:percentile(.95),p99:percentile(.99),worst:ms.at(-1),over17:hitches.length,hitches,windows}
}
async function finishTiming(shift,incidents){
  const rows=await page.evaluate(()=>{
    cancelAnimationFrame(window.pilotTrace.pending)
    return window.pilotTrace.frames
  })
  assert.ok(rows.length,'No frame samples')
  const report={shift,incidents,...summarize(rows)}
  reports.push(report)
  samples.push(...rows)
  console.log('Shift performance',{...report,hitches:report.hitches.slice(0,5),windows:undefined})
  const result={label,site,width,height,...summarize(samples),shifts:reports}
  await fs.writeFile('test-output/'+label+'.json',JSON.stringify(result,null,2))
}

let tested=0
try {
  await page.goto(site,{waitUntil:'networkidle'})
  if(startArg!==undefined){
    await page.evaluate(level=>localStorage.setItem('server-walk:checkpoint',JSON.stringify({level,score:0})),first)
    await page.reload({waitUntil:'networkidle'})
  }
  await hidden('#loading',14500)
  await wait(1160)
  await shot('initial')
  if(!timed) {
    await click('#statusLink')
    await wait(250)
    await shot('status')
    await click('#incidentTab')
    await wait(250)
    await shot('incident')
    await click('#closePanel')
    await press('m')
    await wait(1200)
    await shot('overview')
    await press('m')
    await wait(1200)
    await press('Escape')
    await shot('paused')
    await press('Escape')
  }
  for(let level=first;level<first+count;level++){
    if(level>first){
      await open('#resume')
      await click('#resume')
      await wait(930)
    }
    await open('#ack')
    const shiftLabel=await read('#shift')
    assert.equal(Number(shiftLabel.match(/\d+/)?.[0]),level+1,'Unexpected checkpoint: '+shiftLabel)
    const size=shifts[level].length
    const limit=short?Math.min(2,size):size
    const offset=shifts.slice(0,level).reduce((n,jobs)=>n+jobs.length,0)
    console.log('Shift',level+1,'of',shifts.length,'with',size,'incidents')
    if(timed)await beginTiming()
    for(let job=0;job<limit;job++){
      const i=offset+job
      await open('#ack')
      await isText('#count','Incident '+(job+1)+' of '+size)
      const title=await read('#mission')
      console.log('Job',i,title,await read('#hp'),await read('#hullValue'))
      await click('#ack')
      await work(i,title)
      if(job<size-1){
        await page.waitForFunction(name=>document.querySelector('#mission').innerText!==name||
          document.querySelector('#state').innerText==='Resolved',title,{timeout:4800})
        if(i===1&&title==='Drive failure'&&!timed){
          await click('#statusLink')
          await shot('history')
          await click('#incidentTab')
          await shot('timeline')
          await click('#logsTab')
          await open('#logSearch')
          await page.locator('#logSearch').fill('drive')
          await open('.log-line')
          await page.locator('.log-line summary').first().click()
          await shot('logs')
          await page.locator('.log-fields button').first().click()
          assert.equal(await page.locator('#incidentTab').getAttribute('aria-pressed'),'true')
          await click('#closePanel')
        }
      }else{
        await open('#heading')
        await shot('win-'+i)
        assert.match(await read('#heading'),/complete|online/i)
        if(!timed){
          await click('#report')
          await shot('healthy-'+i)
          await click('#logsTab')
          assert(!(await read('#mttr')).includes('—'))
          await shot('report-'+i)
          await click('#statusTab')
          assert.equal(await page.locator('#screen .history button').count(),size)
          await click('#closePanel')
        }
      }
      tested++
    }
    if(timed)await finishTiming(level+1,limit)
  }
  if(timed){
    const all=summarize(samples)
    console.log('Full performance',{...all,hitches:all.hitches.slice(0,15),windows:undefined})
  }
  await shot('end')
  assert.equal(logs.length,0)
  console.log('PASS',tested,'incidents')
}catch(err){
  console.error(err)
  console.error('Last HUD',await page.evaluate(()=>Object.fromEntries(
    ['shift','count','mission','state','action','travel','altitude','hp','hullValue','heading','hint','pilotText']
      .map(id=>[id,document.getElementById(id)?.innerText]))).catch(()=>null))
  await shot('blocked')
  process.exitCode=1
}finally{
  await browser.close()
}
