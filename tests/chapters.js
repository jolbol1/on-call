// Verify actual game entry from each saved checkpoint on the published build,
// including status-page history, keyboard replay selection and mouse gestures.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { chapters,shifts } from '../src/simulation.js'
const [label='entries',site='http://127.0.0.1:4173/']=process.argv.slice(2)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const page=await browser.newPage({viewport:{width:1440,height:900}})
const wait=ms=>page.waitForTimeout(ms)
const shot=s=>page.screenshot({path:'test-output/'+label+'-'+s+'.png'})
const err=[]
page.on('pageerror',e=>err.push(e.message))
const entries=['Chassis fan 02 on fire','Cooling bus offline','Packets stranded','Sensor drift','Parity mismatch','Fiber link down','Both supplies on fire','Backup power offline','Two fans on fire']
try{
  await page.goto(site,{waitUntil:'networkidle'})
  await page.waitForSelector('#loading',{state:'hidden'})
  await page.evaluate(()=>{
    localStorage.setItem('server-walk:checkpoint',JSON.stringify({level:8,score:8520,seconds:1001,runStart:0}))
    localStorage.setItem('server-walk:unlocked',8)
  })
  await page.reload({waitUntil:'networkidle'})
  await page.waitForSelector('#loading',{state:'hidden'})
  assert.equal(await page.locator('#points').textContent(),'8,520')
  for(let i=8;i>=0;i--){
    if(i<8){
      await page.keyboard.press('Escape')
      await page.waitForSelector('#missionPick')
      await page.locator('#missionPick').focus()
      // On macOS ArrowUp opens the native picker. Verify game bindings don't
      // swallow it, then select the value via the native select element.
      await page.evaluate(()=>{
        window.addEventListener('keydown',event=>{window.prevented=event.defaultPrevented},{once:true})
      })
      await page.keyboard.press('ArrowUp')
      assert.equal(await page.evaluate(()=>window.prevented),false)
      await page.keyboard.press('Enter')
      await page.locator('#missionPick').selectOption(String(i))
      assert.equal(await page.locator('#missionPick').inputValue(),String(i))
      await page.locator('#replay').click()
    }
    await wait(1550)
    const mission=await page.locator('#mission').textContent()
    console.log('Shift',i+1,mission)
    assert.equal(mission,entries[i])
    assert.equal(await page.locator('#chapter').textContent(),chapters[i][0])
    assert.equal(await page.locator('#count').textContent(),'Incident 1 of '+shifts[i].length)
    await shot('start-'+(i+1))
    await page.locator('#detail').click()
    assert.ok((await page.locator('#screen').innerText()).includes(chapters[i][0]))
    if(i===1||i===6)await shot('brief-'+(i+1))
    await page.locator('#closePanel').click()
  }
  await page.reload({waitUntil:'networkidle'})
  assert.equal(await page.locator('#mission').textContent(),entries[0])
  assert.deepEqual(err,[])
  console.log('PASS checkpoint reload, score and nine shift openings')
}catch(e){
  console.error(e,err)
  await shot('blocked')
  process.exitCode=1
}finally{await browser.close()}
