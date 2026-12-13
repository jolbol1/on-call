// Run from the repository root with the local game running on port 5173.
// --proof produces contact sheets from the same animation clock as the master.
// --from and --to allow a short shot to be retaken for review.
import {chromium} from 'playwright'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {mkdir,writeFile} from 'node:fs/promises'
import {dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const {createDirector}=await import(process.argv.includes('--extended')?'./extended.js':'./director.js')
const here=dirname(fileURLToPath(import.meta.url))
const proof=process.argv.includes('--proof')
const value=(flag,defaultValue)=>process.argv.includes(flag)?process.argv[process.argv.indexOf(flag)+1]:defaultValue
const number=(flag,n)=>Number(value(flag,n))
const width=number('--width',proof?832:1920),height=width*9/16
const output=resolve(here,'../test-output',value('--name','cinema'))
const from=number('--from',0),to=number('--to',2520)
const target=resolve(here,'assets',value('--out','gameplay.mp4'))
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--enable-gpu','--use-angle=metal','--disable-background-timer-throttling'
]})
const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
const errors=[]
page.on('pageerror',e=>{console.log(e);errors.push(e)})
page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,220))})
let encoder
try{
  await mkdir(output,{recursive:true})
  await page.route('**/src/stage.js*',async route=>{
    const res=await route.fetch()
    const src=await res.text()
    const modified=src.replace('renderer.render(scene,camera)',`
      // Off-line camera. No scene object, game package, shader or material
      // changes between the production build and these replays.
      const shot=window.filmCamera
      if(shot&&shot.show){
        camera.clearViewOffset()
        camera.position.set(...shot.eye)
        camera.lookAt(...shot.aim)
        camera.rotateZ(shot.roll||0)
        camera.fov=shot.fov
        if(shot.offset)camera.setViewOffset(width,height,shot.offset*width,0,width,height)
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
        const d=Math.hypot(...shot.eye.map((x,i)=>x-shot.aim[i]))
        scene.fog.near=d+5.4
        scene.fog.far=d+20
        renderer.render(scene,camera)
      }`)
    if(modified===src)throw Error('The rendering hook has changed')
    await route.fulfill({response:res,body:modified})
  })
  await page.goto('http://127.0.0.1:5173/tests/rig.html',{waitUntil:'networkidle'})
  await page.waitForFunction(()=>window.qa)
  const cuts=await page.evaluate(`(()=>{
    const original=window.qa.world.render
    window.qa.world.render=(game,dt,t,view)=>{
      window.filmCamera={...view,show:window.showFrame}
      original(game,dt,t)
    }
    window.direct=(${createDirector.toString()})(window.qa)
    return window.direct.cuts
  })()`)
  let frames=0
  const start=Date.now()
  if(!proof){
    encoder=spawn('ffmpeg',['-y','-hide_banner','-loglevel','error','-f','image2pipe','-framerate','60','-c:v','mjpeg','-i','pipe:0',
      '-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
      '-c:v','libx264','-threads','6','-preset','veryfast','-crf','12','-g','30','-movflags','+faststart',target],
      {stdio:['pipe','inherit','inherit']})
  }
  await page.exposeFunction('commit',async(f,shot,b64)=>{
    const data=Buffer.from(b64,'base64')
    if(proof)await writeFile(output+'/'+String(f).padStart(4,'0')+'-'+shot+'.jpg',data)
    else if(!encoder.stdin.write(data))await once(encoder.stdin,'drain')
    frames++
    if(frames%120===0)console.log(frames,shot,((Date.now()-start)/1000).toFixed(1)+' s')
  })
  const picks=cuts.flatMap(([start],i)=>{
    const end=cuts[i+1]?.[0]??2520
    return [.069,.47,.889].map(f=>Math.round(start+f*(end-start-1)))
  })
  await page.evaluate(async({from,to,proof,picks})=>{
    const canvas=document.querySelector('#canvas')
    for(let i=0;i<to;i++){
      window.showFrame=i>=from&&(!proof||picks.includes(i))
      const shot=window.direct.frame(i)
      if(!window.showFrame)continue
      const data=canvas.toDataURL('image/jpeg',proof?.95:.977)
      await window.commit(i,shot,data.slice(data.indexOf(',')+1))
    }
  },{from,to,proof,picks})
  if(encoder){
    const exit=once(encoder,'exit')
    encoder.stdin.end()
    const [code]=await exit
    if(code!==0)throw Error('Encoder exited with '+code)
  }
  if(proof){
    execFileSync('ffmpeg',['-v','error','-y','-pattern_type','glob','-i',output+'/*.jpg','-vf','scale=410:-2,tile=3x6:padding=3:color=0x24263a','-q:v','2',output+'-sheet-%d.jpg'])
  }
  if(errors.length||(!proof&&frames!==to-from))throw Error('Errors in the capture')
  console.log('Complete',frames,'frames in',((Date.now()-start)/1000).toFixed(1),'s')
}finally{
  if(encoder?.exitCode==null)encoder?.stdin.end()
  await browser.close()
}
