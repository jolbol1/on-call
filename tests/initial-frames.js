// Compare the first gesture with Web Audio active and disabled in fresh tabs.
import { chromium } from 'playwright'
import fs from 'node:fs/promises'
const [label='first',url='http://127.0.0.1:4173/']=process.argv.slice(2)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const results=[]
const modes=process.argv[4]?.split(',')??['sound','quiet','keys','sound','quiet','keys']
try{
  for(const mode of modes){
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    await page.addInitScript(mode=>{
      localStorage.setItem('sw-muted',mode==='quiet'?'1':'0')
      const trace=window.trace={events:[],frames:[],entry:null}
      const record=e=>trace.events.push([e.type,performance.now()])
      for(const name of ['pointerdown','click','keydown'])window.addEventListener(name,record,true)
      let previous
      const sample=t=>{
        const visible=document.querySelector('#loading')?.hidden
        if(visible&&trace.entry==null)trace.entry=t
        if(previous&&visible)trace.frames.push([t,t-previous,performance.now()-t])
        previous=t
        requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
      const Base=window.AudioContext
      window.AudioContext=class extends Base {
        constructor(options){super(options);this.addEventListener('statechange',record)}
      }
    },mode)
    await page.goto(url,{waitUntil:'networkidle'})
    await page.waitForSelector('#loading',{state:'hidden'})
    await page.waitForTimeout(1150)
    if(mode==='plain')await page.addStyleTag({content:'*{transition:none!important;filter:none!important;box-shadow:none!important}'})
    if(mode==='cursor')await page.addStyleTag({content:'*{cursor:default!important}'})
    if(mode==='layer'||mode==='hud'||mode==='button'){
      const layer=mode==='layer'?'#objective':mode==='button'?'.response button':'#objective,.vignette,header,#message,footer,#status'
      await page.addStyleTag({content:layer+'{will-change:transform}'})
      await page.waitForTimeout(380)
    }
    if(['raw','hover','cursor','motion'].includes(mode)){
      const {x,y,width,height}=await page.locator('#ack').boundingBox()
      if(mode==='motion'){await page.mouse.move(980,560);await page.waitForTimeout(440)}
      if(mode==='hover'){await page.mouse.move(x+width/2,y+height/2);await page.waitForTimeout(640)}
      await page.mouse.click(x+width/2,y+height/2)
    }
    else if(mode==='keys')await page.keyboard.press('q')
    else await page.locator('#ack').click()
    await page.keyboard.down('Space')
    await page.waitForTimeout(930)
    await page.keyboard.up('Space')
    const result=await page.evaluate(()=>{
      const {events,frames,entry}=trace
      const t0=events.find(([t])=>t==='keydown'||t==='click')[1]
      const hitches=frames.filter(f=>f[1]>17).map(([t,dt,latency])=>[Math.round(t-t0),+dt.toFixed(1),+latency.toFixed(1)])
      const active=frames.filter(f=>f[0]>t0-100)
      return {entry:Math.round(entry),fps:document.querySelector('#fps').textContent,
        events:events.map(([name,t])=>[name,Math.round(t-t0)]),startup:hitches.filter(f=>f[0]<-100),
        hitches:hitches.filter(f=>f[0]>=-100),worst:+Math.max(...active.map(f=>f[1])).toFixed(1)}
    })
    results.push({mode,...result})
    console.log(mode,result.fps,result.worst,'after input',result.hitches,'loading',result.startup.slice(0,3))
    await page.close()
  }
  await fs.writeFile('test-output/'+label+'.json',JSON.stringify(results,null,2))
}finally{await browser.close()}
