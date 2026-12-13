// Fly and walk the entire first shift from the public controls and visible HUD.
// No destination clicks, in-page state, N shortcut, or nonstandard browser hooks.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const [label='manual',site='http://127.0.0.1:4173/']=process.argv.slice(2)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const page=await browser.newPage({viewport:{width:1440,height:900}})
const log=[]
page.on('pageerror',e=>log.push(e.message))
const ms=t=>page.waitForTimeout(t)
const text=s=>page.locator(s).textContent()
const tap=k=>page.keyboard.press(k)
const hold=async(k,t)=>{await page.keyboard.down(k);await ms(t);await page.keyboard.up(k)}
const name=async (s,match,timeout=6500)=>page.waitForFunction(([s,t])=>document.querySelector(s).textContent.includes(t),[s,match],{timeout})
const prompt=()=>page.locator('#hint').waitFor({state:'visible',timeout:9200})
const shot=id=>page.screenshot({path:'test-output/'+label+'-'+id+'.png'})
const settle=async()=>{await tap('r');await ms(634)}
async function fly(mm){
  if(await text('#travel')==='ON FOOT'){await tap('f');await name('#travel','ALT');await ms(295)}
  for(let n=0;n<3;n++){
    const delta=mm-parseInt(await text('#altitude'))
    if(Math.abs(delta)<=6)break
    await hold(delta>0?'Space':'Shift',Math.abs(delta)/.0924)
    await ms(340)
  }
}
async function approach(mm){
  await fly(mm)
  if(await page.locator('#hint').isVisible())return
  await settle()
  await page.keyboard.down('w')
  try{await prompt()}finally{await page.keyboard.up('w')}
  await ms(471)
  assert.ok(await page.locator('#hint').isVisible(),'drifted from interaction')
}
async function job(index){
  await page.locator('#ack').waitFor({state:'visible',timeout:5700})
  await name('#count','Incident '+index+' of 6')
  console.log(index,await text('#mission'),await text('#hullValue'),await text('#hp'))
  await tap('q')
}
async function land(){
  await approach(106)
  await tap('e')
  await name('#travel','ON FOOT')
  await ms(700)
}
async function walkUntil(k,condition=prompt){
  await page.keyboard.down(k)
  try{await condition()}finally{await page.keyboard.up(k)}
  await ms(260)
}
async function spray(){
  await approach(120)
  await hold('e',2390)
  if((await text('#action')).startsWith('Put out the fire on')){
    await approach(120)
    await hold('e',2390)
  }
}
try{
  await page.goto(site,{waitUntil:'networkidle'})
  await page.waitForSelector('#loading',{state:'hidden'})
  await ms(960)
  const began=Date.now()
  await job(1)
  await spray()
  await job(2)
  for(const [i,signal] of ['service pad','green spare','to bay',''].entries()){
    await approach(152)
    await shot('claw-'+i)
    await tap('e')
    if(signal)await name('#action',signal)
  }
  await job(3)
  for(let ring=1;ring<=3;ring++){
    const before=await text('#action')
    assert.ok(before.includes('ring '+ring))
    await fly(Number(before.match(/(\d+) mm/)[1]))
    await settle()
    await walkUntil('w',()=>page.waitForFunction(s=>document.querySelector('#action').textContent!==s,before,{timeout:5500}))
  }
  await spray()
  await job(4)
  await land()
  await walkUntil('s')
  await tap('e')
  await name('#action','green port')
  const port=Number((await text('#action')).match(/port (\d)/)[1])
  const dx=[-1.23,-.41,.41,1.23][port-1]
  await hold(dx<0?'a':'d',Math.abs(dx)*1011)
  await ms(295)
  await walkUntil('w')
  await shot('plug')
  await tap('e')
  await job(5)
  await land()
  // Swing to look down the row. North is now W for both ends of the DIMM.
  await page.mouse.move(586,471)
  await page.mouse.down()
  await page.mouse.move(806,471,{steps:22})
  await page.mouse.up()
  await ms(588)
  await walkUntil('s')
  await tap('e')
  await name('#action','far clip')
  await walkUntil('w')
  await tap('e')
  await name('#action','Jump')
  await walkUntil('s')
  await shot('memory')
  await tap('Space')
  await job(6)
  await land()
  const positive=(await text('#action')).includes('+')
  await hold(positive?'d':'a',611)
  await name('#action','Step off')
  await hold(positive?'a':'d',611)
  await name('#action','Stabilizing')
  await shot('psu')
  await name('#heading','Shift complete')
  await shot('success')
  assert.equal(await page.locator('#overlay').isVisible(),true)
  assert.deepEqual(log,[])
  console.log('PASS all six incidents via keyboard and manual orbit in '+((Date.now()-began)/1000).toFixed(1)+' s')
}catch(e){
  console.error(e,log.slice(0,3))
  console.log('Last prompts',await text('#mission'),await text('#action'),await text('#hint'),await text('#hullValue'))
  await shot('fail')
  process.exitCode=1
}finally{await browser.close()}
