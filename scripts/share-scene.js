// The card uses the game's materials, ship, hardware and fire shader. Only
// the offline camera and lighting setup live outside the interactive scene.
import * as T from 'three'
import { Shift } from '../src/simulation.js'
import { studio,glowTexture } from '../src/materials.js'
import { hardware } from '../src/hardware.js'
import { rescueShip } from '../src/ship.js'
import { fireEffects } from '../src/fire.js'
import { floor } from '../src/effects.js'

export function frame(canvas, square) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true})
  const width=innerWidth,height=innerHeight
  renderer.setSize(width*2,height*2,false)
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.02
  const scene=new T.Scene()
  scene.background=new T.Color(0x0b0c14)
  scene.fog=new T.Fog(0x14172f,4,15)
  studio(renderer,scene)
  floor(scene)
  const glow=glowTexture(),update=hardware(scene,glow)
  const ship=rescueShip(scene,glow),fire=fireEffects(scene,glow)
  const game=new Shift()
  const f=game.job
  const camera=new T.PerspectiveCamera(square?59:46,width/height,.02,70)
  const az=.28, distance=3.36, heading=az+(square?.189:.146)
  const radius=2.3, t=6.55
  Object.assign(game.player,{
    x:f.x+radius*Math.sin(heading),z:f.z+radius*Math.cos(heading),
    angle:heading-Math.PI,y:2.53,vx:2.3,vz:-1.25,vy:.8
  })
  game.mode='running'
  game.spraying=true
  game.progress=.064
  camera.position.set(f.x+distance*Math.sin(az),2.65,f.z+distance*Math.cos(az))
  camera.lookAt(f.x,2.29,f.z)
  camera.rotateZ(-.057)
  camera.setViewOffset(width,height,width*(square?.215:-.067),height*(square?-.138:.02),width,height)
  update(1/60,t,game.job,game)
  ship.tick(game,.5,t)
  fire.tick(game,.17,t,ship.nozzle)
  renderer.render(scene,camera)
}
