import { chromium,webkit,devices } from 'playwright'
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
const [label='touch',site='http://127.0.0.1:5173/',engine='chromium']=process.argv.slice(2)
const safari=engine==='webkit'
const browser=safari?await webkit.launch():await chromium.launch({channel:'chrome',headless:true,args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-gpu']})
try{
  await mkdir('test-output',{recursive:true})
  for(const [width,height] of [[390,844],[844,390],[320,568],[1024,768]]) {
    const page=await browser.newPage({...(safari?devices['iPhone 13']:{}),viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true})
    const errors=[]
    page.on('pageerror',e=>errors.push(e))
    const delay=t=>page.waitForTimeout(t)
    const shot=name=>page.screenshot({path:'test-output/'+label+'-'+width+'-'+name+'.png'})
    const tap=sel=>page.locator(sel).tap({timeout:3000})
    const hold=async (sel,duration)=>{
      const r=await page.locator(sel).boundingBox()
      const x=Math.floor(r.x+r.width*.5),y=Math.floor(r.y+r.height*.5)
      if(safari){
        // Playwright supports native WebKit taps but has no press-and-hold
        // API. Drive just the sustained presses using DOM pointer events.
        const point={pointerId:51,pointerType:'touch',clientX:x,clientY:y,isPrimary:true}
        await page.locator(sel).dispatchEvent('pointerdown',{...point,buttons:1})
        await delay(duration)
        await page.locator('body').dispatchEvent('pointerup',{...point,buttons:0})
        return
      }
      const client=await page.context().newCDPSession(page)
      await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
      await delay(duration)
      await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      await client.detach()
    }
    await page.goto(site,{waitUntil:'networkidle'})
    await page.waitForSelector('#loading',{state:'hidden',timeout:10000})
    await delay(850)
    await shot('initial')
    await tap('#map')
    await delay(1100)
    await shot('map')
    if(width===390||width===844) {
      await tap('#statusLink')
      await shot('status')
      await tap('#closePanel')
      const text=(sel,t,timeout=6500)=>page.waitForFunction(([sel,t])=>document.querySelector(sel).textContent.includes(t),[sel,t],{timeout})
      const flyAt=async mm=>{
        if(await page.locator('#travel').innerText()==='ON FOOT'){
          await tap('#boardBtn')
          await text('#travel','ALT')
          await delay(260)
        }
        for(let n=0;n<3;n++){
          const delta=mm-parseInt(await page.locator('#altitude').innerText())
          if(Math.abs(delta)<7)return
          await hold(delta>0?'#jumpBtn':'#diveBtn',Math.max(44,Math.abs(delta)/.0924))
          await delay(310)
        }
      }
      const approach=async()=>{
        if(!await page.locator('#hint').isVisible())await tap('#navigate')
        await page.locator('#hint').waitFor({state:'visible',timeout:10500})
        await delay(438)
      }
      try{
        for(let i=0;i<6;i++) {
          await page.locator('#ack').waitFor({state:'visible',timeout:4600})
          await tap('#ack')
          if(i===2)for(let g=1;g<=3;g++){
            await text('#action','ring '+g)
            await flyAt(Number((await page.locator('#action').innerText()).match(/(\d+) mm/)[1]))
            await tap('#navigate')
            await text('#action',g===3?'Coolant ready':'ring '+(g+1),9000)
          }
          await flyAt(i===1?148:87)
          await approach()
          await shot('near'+i)
          if(i===0||i===2)await hold('#repairBtn',2620)
          if(i===1){
            for(const goal of ['service pad','green spare','to bay']){
              await tap('#hint')
              await text('#action',goal)
              await approach()
            }
            await shot('spare')
            await tap('#repairBtn')
          }
          if(i>=3){
            await tap('#hint')
            await text('#travel','ON FOOT')
            await delay(515)
            await shot('deck'+i)
            if(i===5){
              await tap('#navigate')
              await text('#action','Step off')
              await tap('#navigate')
              await text('#action','Stabilizing')
              await shot('power')
            }else{
              for(let n=0;n<(i===3?2:3);n++){
                await approach()
                await shot('task'+i+'-'+n)
                await tap('#hint')
                await delay(304)
              }
            }
          }
          await text('#state','Resolved',3500)
          console.log({width,job:i,status:await page.locator('#state').innerText()})
        }
        await shot('end')
        assert.equal(await page.locator('#heading').innerText(),'Shift complete')
      }catch(e){await shot('error');throw e}
    }
    assert.equal(errors.length,0,errors.join(' '))
    await page.close()
  }
}finally{await browser.close()}
