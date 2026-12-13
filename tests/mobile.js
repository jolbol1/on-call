// Exercise the production build with touch input and check the control hit areas.
// Run against a Vite production preview or pass a deployed URL as argument 2.
import { chromium, webkit, devices } from 'playwright'
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
const [label='mobile',site='http://127.0.0.1:4173/']=process.argv.slice(2)
await mkdir('test-output',{recursive:true})
const failures=[]
for(const engine of [webkit,chromium]){
  const name=engine.name()
  const browser=await engine.launch(engine===webkit?{headless:true}:{channel:'chrome',headless:true,args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-gpu']})
  try{
    const page=await browser.newPage({...devices['iPhone 13'],deviceScaleFactor:2,viewport:{width:390,height:844}})
    const wait=ms=>page.waitForTimeout(ms)
    const shot=id=>page.screenshot({path:'test-output/'+label+'-'+name+'-'+id+'.png',scale:'css'})
    page.on('pageerror',e=>failures.push([name,e.message]))
    page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,130))})
    await page.addInitScript(()=>{
      const log=window.inputEvents=[]
      window.dropEvents=[]
      for(const type of ['pointerdown','pointerup','pointercancel','gotpointercapture','lostpointercapture','touchend','touchcancel']){
        window.addEventListener(type,e=>{
          log.push([type,e.pointerId,e.target.id||e.target.tagName,e.touches?.length].filter(v=>v!=null))
          if(window.dropEvents.includes(type))e.stopImmediatePropagation()
        },true)
      }
    })
    await page.goto(site,{waitUntil:'networkidle'})
    console.log(name,browser.version())
    await page.waitForSelector('#loading',{state:'hidden',timeout:8000})
    await wait(600)
    const check=(v,...info)=>{if(!v)failures.push([name,...info])}
    const box=async s=>{
      const r=await page.locator(s).boundingBox()
      assert.ok(r,s+' unavailable')
      return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}
    }
    const stick=await box('#stick')
    const knob=()=>page.locator('#stick i').evaluate(e=>e.style.transform)
    const tapStick=async dx=>page.touchscreen.tap(stick.x+dx,stick.y)
    const drop=types=>page.evaluate(list=>{window.dropEvents=list;window.inputEvents.length=0},types)
    for(const [mode,events] of [['normal',[]],['no-capture',['lostpointercapture']],['touch-end-only',['lostpointercapture','pointerup']]]){
      await drop(events)
      await tapStick(30)
      await wait(100)
      const position=await knob()
      const seen=await page.evaluate(()=>window.inputEvents.map(row=>row[0]))
      assert.ok(seen.includes('pointerdown')&&seen.includes('touchend'),mode+' requires real touch input')
      console.log(mode,position||'centered')
      if(position)await shot(mode)
      check(!position,mode,position)
      await drop([])
      await tapStick(-30)
      check(!(await knob()),'next thumb ignored after '+mode)
      if(await knob())await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
      if(await page.locator('#resume').isVisible())await page.locator('#resume').tap()
    }
    // No terminal events at all. The next primary finger must take over,
    // without a timeout that would disrupt a long stationary hold.
    await drop(['pointerup','lostpointercapture','touchend'])
    await tapStick(30)
    assert.match(await knob(),/^translate\(30px/)
    await tapStick(-30)
    check((await knob()).startsWith('translate(-30px'),'regrab after interrupted gesture')
    await drop([])
    await tapStick(0)
    check(!await knob(),'regrab must release')
    const press=(type,id,el='#stick',primary=true)=>page.locator(el).dispatchEvent(type,{
      pointerId:id,isPrimary:primary,pointerType:'touch',clientX:stick.x+31,clientY:stick.y,
      buttons:type==='pointerdown'?1:0
    })
    for(const interrupt of ['pointercancel','orientationchange','pagehide','blur']){
      await press('pointerdown',101)
      assert.ok(await knob(),'stick moved before '+interrupt)
      if(interrupt==='pointercancel')await press('pointercancel',101,'body')
      else await page.evaluate(type=>window.dispatchEvent(new Event(type)),interrupt)
      check(!await knob(),interrupt)
      if(await page.locator('#resume').isVisible())await page.locator('#resume').tap()
    }
    // Simulate a second thumb and a late end on the wrong surface.
    await press('pointerdown',102)
    await press('pointerdown',103,'#jumpBtn',false)
    await press('pointerup',103,'body',false)
    assert.ok(await knob(),'lifting climb must preserve steering')
    await press('pointerdown',104,'#diveBtn',false)
    await press('pointercancel',102,'body')
    assert.equal(await knob(),'')
    assert.ok(await page.locator('#diveBtn.held').count())
    await press('pointerup',104,'body',false)
    assert.equal(await page.locator('#mobile .held').count(),0)
    await press('pointerdown',108,'#diveBtn')
    await press('pointerdown',109,'#stick',false)
    // The original steering press disappears silently while dive stays held.
    await press('pointerdown',110,'#stick',false)
    await press('pointerup',109,'body',false)
    assert.ok(await knob(),'the replacement finger must own the stick')
    await press('pointerup',110,'body',false)
    assert.equal(await knob(),'')
    assert.equal(await page.locator('#diveBtn.held').count(),1)
    await press('pointerup',108,'body')
    await press('pointerdown',105)
    await page.locator('#pause').tap()
    await page.locator('#resume').tap()
    check(!await knob(),'pause')
    // Chrome supports sending multi-contact gestures through the browser.
    if(engine===chromium){
      const session=await page.context().newCDPSession(page)
      const send=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
      const a={...stick,id:1,y:stick.y-30}
      const b={...await box('#jumpBtn'),id:2}
      const altitude=async()=>parseInt(await page.locator('#altitude').innerText())
      const before=await altitude()
      await send('touchStart',a)
      await send('touchStart',a,b)
      await wait(460)
      assert.ok(await altitude()>before+12,'two-finger climb')
      await send('touchMove',{...a,x:a.x+143},b)
      await shot('two-thumbs')
      await send('touchEnd',b)
      assert.ok(await knob(),'still steering outside stick after releasing climb')
      assert.equal(await page.locator('#jumpBtn.held').count(),0)
      await send('touchEnd')
      assert.equal(await knob(),'')
      await send('touchStart',a)
      await send('touchStart',a,b)
      await send('touchEnd',a)
      assert.equal(await knob(),'')
      assert.equal(await page.locator('#jumpBtn.held').count(),1)
      await send('touchCancel')
      assert.equal(await page.locator('#mobile .held').count(),0)
      await session.detach()
    }
    await page.reload({waitUntil:'networkidle'})
    await page.waitForSelector('#loading',{state:'hidden'})
    // Inspect the world before composition, on the very frame the buffer
    // changes. A screenshot taken later will miss a one-frame black flash.
    await page.evaluate(()=>{
      const canvas=document.querySelector('#stage')
      const gl=canvas.getContext('webgl2')
      const pixels=new Uint8Array(16*16*4)
      const stats=window.resizeStats={count:0,blank:[]}
      let width=canvas.width,height=canvas.height
      function inspect(){
        if(width!==canvas.width||height!==canvas.height){
          width=canvas.width
          height=canvas.height
          stats.count++
          gl.readPixels(Math.floor(width/2),Math.floor(height/2),16,16,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
          if(!pixels.some((value,i)=>i%4!==3&&value))stats.blank.push([width,height])
        }
        requestAnimationFrame(inspect)
      }
      requestAnimationFrame(inspect)
    })
    for(const [width,height] of [[390,844],[320,568],[375,548],[375,620],[568,264],[568,320],[667,301],[667,375],[812,320],[844,300],[844,390],[932,430],[1024,768]]){
      await page.setViewportSize({width,height})
      await wait(540)
      const blocked=await page.evaluate(()=>{
        const blocked=[]
        const rect=sel=>document.querySelector(sel).getBoundingClientRect()
        for(const control of ['#stick','#boardBtn','#jumpBtn','#repairBtn','#diveBtn']){
          for(const text of ['#risk','#pilot','#bearing','#status','#task']){
            const a=rect(control),b=rect(text)
            if(Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)&&Math.min(a.right,b.right)>Math.max(a.left,b.left))blocked.push(control+' overlaps '+text)
          }
        }
        for(const sel of ['#stick','#jumpBtn','#diveBtn','#boardBtn','#repairBtn','#ack','#map','#pause']){
          const el=document.querySelector(sel),b=el.getBoundingClientRect()
          if(!b.width)continue
          for(const [x,y] of [[0,0],[0,-.39],[.39,0],[0,.39],[-.39,0]]){
            const target=document.elementFromPoint(b.x+(.5+x)*b.width,b.y+(.5+y)*b.height)
            if(!el.contains(target))blocked.push(sel+' under '+(target?.id||target?.tagName))
          }
        }
        return [...new Set(blocked)]
      })
      if(blocked.length||[320,390,568,844].includes(width)||height===548)await shot(width+'x'+height)
      check(!blocked.length,width,height,blocked)
    }
    const stats=await page.evaluate(()=>window.resizeStats)
    console.log('Resized frames',stats)
    check(stats.count>=12&&!stats.blank.length,'missing world after resize',stats)
  }catch(e){failures.push([name,e.message]);console.error(e)}
  finally{await browser.close()}
}
console.log(JSON.stringify(failures))
assert.equal(failures.length,0)
