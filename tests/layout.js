// Check the real header bounds at CSS breakpoint edges, with four controls.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const [label='layout',url='http://127.0.0.1:4173/']=process.argv.slice(2)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const failures=[]
try{
  for(const mobile of [false,true]){
    const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:mobile,isMobile:mobile})
    page.on('pageerror',e=>failures.push(String(e)))
    await page.goto(url,{waitUntil:'networkidle'})
    await page.waitForSelector('#loading',{state:'hidden'})
    await page.waitForTimeout(1240)
    assert.match(await page.title(),/^On Call/)
    const sizes=mobile?[[390,844],[320,568],[501,700],[660,360],[844,390],[1024,768]]:
      [[1920,1080],[1440,900],[1024,768],[966,650],[965,650],[921,620],[920,620],[861,600],[860,600],[780,650],[761,650],[760,600],[580,700],[390,840]]
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height})
      await page.waitForTimeout(125)
      const overlaps=await page.evaluate(()=>{
        // The eyebrow spans the HUD. Check the visible text inside it.
        const rects=['.wordmark','#statusLink','.buttons','#stats','#shift','#chapter','#count','#bearing','#status','.keys','.host']
          .map(s=>[s,document.querySelector(s).getBoundingClientRect()]).filter(([,r])=>r.width>0)
        const errors=[]
        for(let i=0;i<rects.length;i++){
          const [id,a]=rects[i]
          if(a.x<-.5||a.right>innerWidth+.5)errors.push(id+' clipped')
          for(const [other,b] of rects.slice(0,i)){
            if(Math.min(a.right,b.right)>Math.max(a.x,b.x)+1&&Math.min(a.bottom,b.bottom)>Math.max(a.y,b.y)+1)errors.push(id+' x '+other)
          }
        }
        return errors
      })
      if(overlaps.length)failures.push([width,height,mobile,overlaps])
      if([1440,921,861,390,320,844].includes(width)||overlaps.length){
        await page.waitForTimeout(410)
        await page.screenshot({path:'test-output/'+label+'-'+(mobile?'coarse':'desktop')+'-'+width+'.png'})
      }
    }
    await page.close()
  }
  console.log('Header overlaps',failures)
  assert.equal(failures.length,0)
}finally{await browser.close()}
