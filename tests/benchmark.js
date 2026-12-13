import { chromium } from 'playwright'
import fs from 'node:fs/promises'
const [label='build',site='http://127.0.0.1:5173/',seconds='12',resolution='1440x900',density='1']=process.argv.slice(2)
const [width,height]=resolution.split('x').map(Number)
const browser=await chromium.launch({channel:'chrome',headless:true,args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-gpu']})
try {
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:Number(density)})
  let errors=0
  page.on('pageerror',err=>{errors++;console.error(err)})
  page.on('console',msg=>{if(['warning','error'].includes(msg.type()))console.log(msg.text().slice(0,600))})
  await page.goto(site,{waitUntil:'networkidle'})
  await page.waitForSelector('#loading',{state:'hidden',timeout:10000})
  await fs.mkdir('test-output',{recursive:true})
  const shot=name=>page.screenshot({path:'test-output/'+label+'-'+name+'.png'})
  await page.waitForTimeout(1350)
  await shot('ready')
  await page.keyboard.press('v')
  await page.keyboard.down('KeyW')
  await page.waitForTimeout(580)
  await page.keyboard.up('KeyW')
  await page.waitForTimeout(480)
  await shot('moving')
  await page.waitForTimeout(600)
  const stats=await page.evaluate(async seconds=>{
    const canvas=document.getElementById('stage')
    const gl=canvas.getContext('webgl2')
    const gpu=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    let t0,last,st,prev='',j=0,slowest=Infinity,fastest=0
    const ms=[],windows=[]
    const events=['KeyD','KeyS','KeyA','KeyW']
    const key=(type,code)=>document.body.dispatchEvent(new KeyboardEvent(type,{code,key:code.slice(-1).toLowerCase(),bubbles:true}))
    const resolutionStart=[canvas.width,canvas.height]
    await new Promise(resolve=>{
      function animate(t){
        if(t0===undefined)t0=last=st=t
        else {
          const dt=t-last
          ms.push(dt)
          last=t
          if(t-st>=995){
            const fps=(ms.length-j)*1000/(t-st)
            windows.push(+fps.toFixed(2))
            slowest=Math.min(slowest,fps);fastest=Math.max(fastest,fps)
            j=ms.length;st=t
          }
        }
        const now=events[Math.floor((t-t0)/900)%4]
        if(now!==prev){
          if(prev)key('keyup',prev)
          key('keydown',now)
          prev=now
        }
        if(t-t0>=seconds*1000){key('keyup',now);resolve()}
        else requestAnimationFrame(animate)
      }
      requestAnimationFrame(animate)
    })
    ms.sort((a,b)=>a-b)
    const pct=(x)=>+ms[Math.ceil((ms.length-1)*x)].toFixed(2)
    const fps=ms.length*1000/(last-t0)
    return {gpu,innerWidth,innerHeight,devicePixelRatio,resolutionStart,resolutionEnd:[canvas.width,canvas.height],frames:ms.length,durationMs:Math.round(last-t0),fps:+fps.toFixed(2),minOneSecond:+slowest.toFixed(2),maxOneSecond:+fastest.toFixed(2),medianMs:pct(.5),p95Ms:pct(.95),p99Ms:pct(.99),worstMs:pct(1),over17ms:ms.filter(n=>n>17).length,over25ms:ms.filter(n=>n>25).length,windows}
  },Number(seconds))
  await shot('end')
  const result={label,site,browser:browser.version(),...stats,errors}
  console.log(result)
  await fs.writeFile('test-output/'+label+'.json',JSON.stringify(result,null,2)+'\n')
  if(errors)process.exitCode=1
} finally {await browser.close()}
