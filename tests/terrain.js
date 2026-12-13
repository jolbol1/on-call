import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const label=process.argv[2]??'terrain'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const page=await browser.newPage({viewport:{width:1280,height:800}})
page.on('pageerror',e=>console.error(e))
try{
  await page.goto('http://127.0.0.1:5173/tests/rig.html')
  await page.waitForFunction(()=>window.qa)
  const metrics=await page.evaluate(()=>{
    const {world,THREE:T,hardware,glowTexture}=window.qa
    const board=new T.Scene()
    hardware(board,glowTexture())
    board.updateMatrixWorld(true)
    const ray=new T.Raycaster()
    ray.ray.direction.set(0,-1,0)
    let max=0,bad=0,checks=0
    const actual=[]
    const roots=board.children.filter(m=>!m.isInstancedMesh&&!m.isPoints&&!m.material?.transparent)
    for(let i=0;i<440;i++){
      const x=((i*137.073)%11.84)-5.92,z=i<235?4.49+(i*.071)%2.25:-9.44+(i*.4313)%19
      const value=world.terrain.surface(x,z)
      ray.ray.origin.set(x,5,z)
      const y=ray.intersectObjects(roots,true)[0]?.point.y
      const d=Math.abs(y-value)
      max=Math.max(max,d)
      if(d>.001){bad++;if(actual.length<4)actual.push({x,z,value,y})}
      checks++
    }
    const floor=world.terrain.height
    return {triangles:world.terrain.triangles,checks,bad,max,actual,
      gap:floor(3.66,5.04),perc:floor(-1.8,5.6),fan:floor(1.52,3.55),ram:floor(1.08,-1.66,.051),cpu:floor(3.06,-1.66),bay:floor(2.445,8.36),open:floor(2.445,8.36,.037,Infinity,true)}
  })
  console.log(metrics)
  await fs.writeFile('test-output/'+label+'.json',JSON.stringify(metrics,null,2))
  for(const [name,x,z,angle,pitch] of [
    ['fan-gap',3.66,5.04,.23,.078],
    ['front',2.53,5.305,.48,.214],
    ['under',3.13,5.35,-1.131,.012],
    ['perc',-1.8,5.6,.46,.173],
    ['ram',0,-.67,Math.PI,.017],
    ['drive',3.06,8.37,.21,.19],
    ['cpu',3.06,-1.66,.336,.28],
    ['socket',1.08,-1.66,.515,.33],
    ['psu',5.04,-7.49,.05,.28],
    ['nic',-1.92,-8.02,-.51,.26]
  ]){
    const foot=await page.evaluate(async({x,z,angle,pitch})=>{
      const {world,Shift}=window.qa
      const game=new Shift(0,0,()=>{},world.terrain)
      world.reset()
      world.rotate((Math.PI-angle)/.006,(pitch-.042)/.005)
      Object.assign(game.player,{x,z,y:2.15,angle:angle+.45})
      game.board()
      for(let i=0;i<120;i++)game.advance(1/120)
      game.ship={x:2.5,y:1.47,z:7.22,angle:1}
      for(let i=0;i<12;i++)world.render(game,.14,1+i*.01)
      return {y:game.player.y,grounded:game.player.grounded}
    },{x,z,angle,pitch})
    console.log(name,foot)
    assert(foot.grounded)
    await page.screenshot({path:'test-output/'+label+'-'+name+'.png'})
  }
  assert(metrics.gap<.195)
  assert(metrics.ram>1.25)
  assert(metrics.perc>.90)
  assert(metrics.open<.95&&metrics.bay>1.28)
  assert.equal(metrics.bad,0)
}finally{await browser.close()}
