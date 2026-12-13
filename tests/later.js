// Development-only fixture: stage the new physical tasks for visual inspection.
// Performance and completion timing instead use the unmodified, built game.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const [name='later']=process.argv.slice(2)
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--enable-gpu','--use-angle=metal']})
const page=await browser.newPage({viewport:{width:1440,height:900}})
const wait=n=>page.waitForTimeout(n)
const shot=id=>page.screenshot({path:'test-output/'+name+'-'+id+'.png'})
const issues=[]
page.on('pageerror',e=>{issues.push(e.message);console.log(e.message)})
await page.route('**/src/main.js*',async route=>{
  const response=await route.fetch()
  const text=await response.text()
  const fixture=`
    window.stageJob=(type,level,index)=>{
      start(level)
      game.index=game.jobs.findIndex(j=>j.type===type)
      game.prepareJob()
      const p=game.player
      const relay=game.relay
      if(relay)relay.index=index
      const j=game.target
      if(game.field){
        Object.assign(p,{x:j.x,y:3,z:j.z})
        game.hover=p.y
        game.board()
        game.changeMode(.56)
        game.mode='running'
        if(type==='restart'&&index)game.field.phase=index
      }else{
        game.mode='running'
        game.hover=j.y
        Object.assign(p,{x:j.x,y:j.y,z:j.z+(type==='rescue'&&!relay.collecting?.31:relay.collecting?1.42:.21)})
        world.face(game)
      }
      incidents.reset()
      incidents.acknowledge()
      updateObjective()
    }
  `
  await route.fulfill({response,body:text+'\n'+fixture})
})
try{
  await page.goto('http://127.0.0.1:5173/',{waitUntil:'networkidle'})
  await page.waitForFunction(()=>window.stageJob!=null)
  const place=async(type,level,index=0)=>{await page.evaluate(a=>window.stageJob(...a),[type,level,index]);await wait(950)}
  await place('restart',1)
  await shot('restart')
  await page.keyboard.press('n')
  await wait(440)
  await page.keyboard.press('e')
  await wait(560)
  await page.keyboard.press('n')
  await wait(1470)
  await shot('cross')
  await place('parity',6)
  await wait(835)
  await shot('parity')
  await wait(2750)
  await page.keyboard.press('n')
  await wait(1600)
  await shot('parity-walk')
  await place('rescue',8,3)
  await shot('packet')
  await page.keyboard.press('m')
  await wait(1130)
  await shot('rescue-map')
  await place('rescue',8,6)
  await page.keyboard.down('e')
  await wait(1120)
  await shot('transmit')
  await page.keyboard.up('e')
  await place('scan',3,3)
  await page.keyboard.down('e')
  await wait(730)
  await shot('sensors')
  await page.keyboard.up('e')
  await place('route',5,2)
  await shot('port')
  await page.keyboard.press('m')
  await wait(1290)
  await shot('routes')
  await page.setViewportSize({width:390,height:844})
  await place('parity',8)
  await wait(1320)
  await shot('small-parity')
  await place('restart',1)
  await shot('small-fans')
  await place('route',5)
  await shot('small-route')
  await page.setViewportSize({width:1280,height:800})
  await place('scan',3)
  await page.keyboard.press('Escape')
  await shot('paused')
  assert.deepEqual(issues,[])
  console.log('PASS all repair scenes rendered')
}finally{await browser.close()}
