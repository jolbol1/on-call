import { relayKit } from './relay.js'
import { breakers } from './breakers.js'
import { parityKit } from './parity.js'
import { fieldKit } from './field-kit.js'
import { networkKit } from './network.js'
import { electricalEffects } from './electric.js'
import { cargoRig } from './cargo.js'
import { coolantGates } from './gates.js'
import * as T from 'three'
import { studio,glowTexture } from './materials.js'
import { hardware,driveHome } from './hardware.js'
import { indexHardware } from './contact.js'
import { engineer } from './engineer.js'
import { effects,floor } from './effects.js'
import { rescueShip } from './ship.js'
import { fireEffects } from './fire.js'
import { clamp,BASE,surfaces,damp,heightAt } from './simulation.js'

const overviewYaw=.884
const v=new T.Vector3()
const dir=new T.Vector3()
const nozzle=new T.Vector3()

export function stage(canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=.9
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(47,1,.021,130)
  scene.background=new T.Color(0x0c1022)
  scene.fog=new T.Fog(0x11182b,8,29)
  const glow=glowTexture()
  studio(renderer,scene)
  const keyLights=scene.children.filter(child=>child.isLight).map(light=>[light,light.intensity])
  let power=1
  floor(scene)
  const firstPart=scene.children.length
  const updateHardware=hardware(scene,glow)
  const geometry=scene.children.slice(firstPart)
  const terrain=indexHardware(geometry,driveHome.name)
  const bot=engineer(scene,glow)
  const ship=rescueShip(scene,glow)
  const fx=effects(scene,glow)
  const fire=fireEffects(scene,glow)
  const cargo=cargoRig(scene,glow)
  const gates=coolantGates(scene,glow)
  const kit=fieldKit(scene,glow)
  const ethernet=networkKit(scene,glow)
  const electric=electricalEffects(scene,glow)
  const relay=relayKit(scene,glow)
  const restart=breakers(scene,glow)
  const parity=parityKit(scene,glow)
  // Warm texture uploads and GPU programs before the first interaction.
  scene.traverse(obj=>{
    const mat=obj.material
    if(mat?.map)renderer.initTexture(mat.map)
  })
  renderer.compile(scene,camera)
  let haul=0,working=0,arrayZoom=0
  const focus=new T.Vector3()
  const ray=new T.Raycaster()
  const rect=new T.Box3()
  let width,height,quality=1,needsResize=false,zoom=1,desiredZoom=1
  let azimuth=Math.PI,elevation=.042,yaw=azimuth,pitch=elevation
  let wide=false,blend=0,air=1,first=true,angle=0,avoid=0,mapAngle=overviewYaw
  function resize() {
    width=window.innerWidth
    height=window.innerHeight
    const px=Math.max(.72,Math.min(devicePixelRatio,2,Math.sqrt(3850000/(width*height)))*quality)
    renderer.setDrawingBufferSize(width,height,px)
    camera.aspect=width/height
    camera.updateProjectionMatrix()
    needsResize=false
  }
  resize()
  window.addEventListener('resize',()=>{needsResize=true})
  function cameraFrame(game,dt) {
    const p=game.player
    const portrait=height>width
    const field=game.field
    const array=field?.type==='parity',bus=field?.type==='restart'
    const nearDeck=field?.active&&!game.flying&&(array||bus?Math.abs(p.z-game.job.z)<2.05:Math.hypot(p.x-game.job.x,p.z-game.job.z)<2.48)
    working+=((nearDeck?1:0)-working)*damp(5,dt)
    const carrier=game.cargo
    const cargoView=carrier&&!game.grace&&game.flying?(carrier.busy||carrier.attached||carrier.phase==='pickup'?1:Math.max(0,1-Math.hypot(p.x-carrier.target.x,p.z-carrier.target.z)/6)):0
    haul+=(cargoView-haul)*damp(5,dt)
    const lookY=p.y+(game.flying?0:.097)-haul*1.064
    const k=damp(6.5,dt)
    air+=(Number(game.flying)-air)*k
    blend+=(Number(wide)-blend)*k
    if(Math.abs(blend-Number(wide))<.0001)blend=Number(wide)
    zoom+=(desiredZoom-zoom)*k
    azimuth+=(yaw-azimuth)*damp(14,dt)
    elevation+=(pitch-elevation)*damp(13,dt)
    const overview=portrait?mapAngle-.715:mapAngle
    const normalYaw=azimuth
    angle=normalYaw+Math.atan2(Math.sin(overview-normalYaw),Math.cos(overview-normalYaw))*blend
    const flightDistance=T.MathUtils.lerp((portrait?3.05:2.48)*zoom,(portrait?8.67:6.36)*Math.max(.84,zoom),haul)
    arrayZoom+=(Number(!!(array&&portrait&&!field.playing))-arrayZoom)*damp(5,dt)
    const arrayDistance=T.MathUtils.lerp(1.19+6.06/(Math.tan((portrait?63:55)*Math.PI/360)*camera.aspect),5.1,arrayZoom)
    const footDist=array?arrayDistance:bus?(portrait?3.45:3.22):field?.type==='psu'?(portrait?3.56:2.5):field?.type==='nic'?(portrait?3.99:2.72):(portrait?2.64:2.35)
    const distance=T.MathUtils.lerp(T.MathUtils.lerp(1.12,footDist,working)*zoom,flightDistance,air)
    const vx=Math.sin(angle),vz=Math.cos(angle)
    // A short look-ahead keeps the craft low in frame with a view of the next lane.
    const offset=(.10+air*.31)*Math.min(1,zoom)*Math.max(0,1-avoid*.78)
    const heading=.161
    const x=p.x-vx*offset,z=p.z-vz*offset
    v.set(x,lookY+heading*air,z)
    if(nearDeck){
      const weight=working*(array?1-arrayZoom*.975:bus?.05:field.type==='ram'?(portrait?.08:.33):.64)
      v.x+=(game.job.x-v.x)*weight
      v.z+=((field.type==='nic'?-8.36:game.job.z)-v.z)*weight
      v.y+=(game.job.y+.079-v.y)*weight
    }
    if(first){focus.copy(v);first=false}
    focus.lerp(v,damp(11,dt))
    // Lift the camera over walls instead of looking through a DIMM bank.
    let clearance=0
    if(p.y<1.83&&blend<.98){
      for(let i=.08;i<distance+.03;i+=.062) {
        const xx=p.x+vx*i,zz=p.z+vz*i
        if(Math.abs(xx)>6.43||Math.abs(zz)>10.2)continue
        const h=Math.abs(xx)>6.16?1.49:terrain.surface(xx,zz)
        if(h>p.y+.135)clearance=Math.max(clearance,Math.atan2(h+.096-p.y,i))
      }
    }
    avoid+=(clearance-avoid)*damp(clearance>avoid?25:6,dt)
    const skim=air*T.MathUtils.smoothstep(p.y,.8,3.6)*Math.max(.0,.275-elevation)
    const pitchNow=Math.min(1.437,Math.max(elevation+skim+(1-air)*.19,avoid,haul*.48))
    const elev=T.MathUtils.lerp(pitchNow,portrait?.86:.585,blend)
    // Bound both near rack ears at every yaw, including narrow portrait maps.
    let span=0
    for(const u of [-6.82,6.82])for(const v of [-10.87,9.88]) {
      const depth=(u*vx+v*vz)*Math.cos(elev)+2.1*Math.sin(elev)
      span=Math.max(span,Math.abs(u*vz-v*vx)*39/(39-depth))
    }
    const viewHeight=Math.max(portrait?27:19.45,span*2.2/camera.aspect)
    const cameraDistance=T.MathUtils.lerp(distance,39,blend)
    const fov=T.MathUtils.lerp(portrait?63:55,2*Math.atan(viewHeight/78)*180/Math.PI,blend)
    dir.set(vx*Math.cos(elev),Math.sin(elev),vz*Math.cos(elev))
    v.set(0,-.54,.59)
    v.lerp(focus,1-blend)
    camera.position.copy(v).addScaledVector(dir,cameraDistance)
    if(game.bump>0&&!wide){
      const impulse=game.impact*game.bump*.112
      camera.position.x+=Math.sin(game.bump*77)*impulse
      camera.position.y+=Math.cos(game.bump*92)*impulse
    }
    camera.fov=fov
    camera.lookAt(v)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    scene.fog.near=cameraDistance+5+blend*2.5
    scene.fog.far=cameraDistance+18
  }
  return {
    fx,bot,terrain,
    get angle(){return angle},
    get map(){return wide},
    get quality(){return quality},
    resolution(scale) {quality=scale;needsResize=true},
    rotate(x,y){
      if(wide)mapAngle-=x*.006
      else {
        yaw-=x*.006
        pitch=clamp(pitch+y*.005,-.086,1.25)
      }
    },
    zoom(delta){
      if(wide&&delta<0)wide=false
      else if(!wide){
        desiredZoom=clamp(desiredZoom*Math.exp(delta*.0015),.59,2.45)
        if(desiredZoom>2.4){wide=true;desiredZoom=1}
      }
    },
    overview(on=!wide){wide=on},
    deck(game){
      wide=false
      const ram=game.field.type==='ram'
      const a=ram?(width>height?Math.sign(-game.job.x)*1.32:.12):0
      yaw+=Math.atan2(Math.sin(a-yaw),Math.cos(a-yaw))
      pitch=ram?.688:.736
      desiredZoom=1
    },
    face(game){
      wide=false
      if(game.field?.active)return this.deck(game)
      const j=game.target,p=game.player
      if(j){
        const a=Math.atan2(p.x-j.x,p.z-j.z)+(j.fire?(height>width?.189:.355):0)
        yaw+=Math.atan2(Math.sin(a-yaw),Math.cos(a-yaw))
      }
      pitch=game.relay?.427:game.gate?.141:game.cargo?.645:game.job?.fire?.211:.547
      desiredZoom=1
    },
    reset(){
      desiredZoom=zoom=1
      wide=false
      blend=avoid=haul=working=arrayZoom=0
      yaw=azimuth=Math.PI
      pitch=elevation=.042
      mapAngle=overviewYaw
      air=1
      first=true
    },
    project(x,y,z) {
      v.set(x,y,z).project(camera)
      const behind=v.z>1
      return {x:(v.x*.5+.5)*width,y:(-v.y*.5+.5)*height,behind}
    },
    pick(x,y){
      ray.setFromCamera({x:x/width*2-1,y:1-y/height*2},camera)
      let result=null,dist=Infinity
      for(const s of [...surfaces,{x:0,z:0,top:BASE,w:12.6,d:20}]){
        rect.min.set(s.x-s.w/2,0,s.z-s.d/2)
        rect.max.set(s.x+s.w/2,s.top,s.z+s.d/2)
        if(ray.ray.intersectBox(rect,v)){
          const d=v.distanceTo(camera.position)
          if(d<dist){
            dist=d
            result={x:clamp(v.x,-5.89,5.89),z:clamp(v.z,-9.65,9.65)}
          }
        }
      }
      return result
    },
    render(game,dt,time) {
      // Changing the WebGL buffer clears it. Always draw the new picture in
      // the same frame, including after rotation or adaptive quality changes.
      if(needsResize)resize()
      cameraFrame(game,dt)
      bot.animate(game,dt,time,angle)
      ship.tick(game,dt,time)
      cargo.tick(game,dt,time)
      gates.tick(game,dt,time)
      kit.tick(game,dt,time)
      ethernet.tick(game,dt,time)
      electric.tick(game,dt,time)
      const p=game.player
      nozzle.set(p.x+.034*Math.sin(p.angle),p.y+.062,p.z+.034*Math.cos(p.angle))
      fire.tick(game,dt,time,game.flying?ship.nozzle:nozzle)
      relay.tick(game,dt,time)
      restart.tick(game,dt,time)
      parity.tick(game,dt,time)
      const intensity=game.job?.type==='restart'?[.31,.62,1][game.field.phase]:
        game.level===7&&game.relay?.kind==='scan'?.24+.76*game.relay.index/game.relay.points.length:1
      power+=(intensity-power)*damp(4.8,dt)
      for(const [light,base] of keyLights)light.intensity=base*power
      scene.environmentIntensity=.56*power
      updateHardware(dt,time,game.job,game)
      fx.tick(game,dt,time)
      renderer.render(scene,camera)
    }
  }
}
