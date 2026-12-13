import { createRelay } from './air-jobs.js'
import { ParityRepair } from './parity.js'
import { FieldRepair } from './operations.js'
import { DriveMission,coolingRoute } from './tasks.js'

// One world unit is roughly 35 mm of the chassis. +Z faces the drive bays.
export const WIDTH = 12.6
export const LENGTH = 20
export const BASE = .18
export const banks = [-5.04, -1.08, 1.08, 5.04]
export const modules = [-4.56, -1.52, 1.52, 4.56]
export const surfaces = []
function platform(x,z,w,d,top) {
  surfaces.push({x,z,w,d,top})
}
platform(0,8.36,12.32,3.28,1.32)
platform(-1.8,5.6,2.34,2.04,.91)
for (const x of modules) platform(x,3.575,2.99,2.17,1.591)
for (const x of banks) platform(x,-1.66,1.18,4.14,1.27)
for (const side of [-1,1]) {
  platform(3.06*side,-1.65,2.62,3.54,1.67)
  platform(5.04*side,-7.49,2.16,4.88,1.47)
  platform(side*1.94,-8.12,3.78,3.64,1.36)
}

export function heightAt(x,z,r=0) {
  let h=BASE
  for(const s of surfaces) {
    if(Math.abs(s.x-x)<s.w/2+r&&Math.abs(s.z-z)<s.d/2+r)h=Math.max(h,s.top)
  }
  return h
}

// Lightweight bounds for headless simulation and the autopilot. The walking
// controller uses the baked triangle index whenever the chassis is loaded.
export function walkHeight(x,z,r=.037) {
  return heightAt(x,z,r)
}

const incidents = [
  ['Extinguish the fire','Chassis fan 02',-1.52,3.55,'fan',true],
  ['Replace the drive','NVMe bay 04',2.445,8.36,'disk',false],
  ['Cool the processor','AMD EPYC 02',3.06,-1.66,'cpu',true],
  ['Restore the uplink','Network card 01',-1.92,-8.02,'nic',false],
  ['Save the power supply','Power supply 02',5.04,-7.49,'psu',true],
  ['Reseat the memory','ECC bank A',-5.04,-1.65,'ram',false],
  ['Cool the drive bay','NVMe bay 01',-4.86,8.36,'disk',true],
  ['Restore backup power','Power supply 01',-5.04,-7.49,'psu',false],
  ['Stop the fan fire','Chassis fan 04',4.56,3.55,'fan',true],
  ['Repair the second link','Network card 02',1.92,-8.02,'nic',false],
  ['Save the processor','AMD EPYC 01',-3.06,-1.65,'cpu',true],
  ['Scrub memory errors','ECC bank B',5.04,-1.65,'ram',false],
  ['Restart the cooling bus','Fan controller',-1.52,3.55,'restart',false],
  ['Recover stranded packets','Replication queue',1.92,-8.02,'rescue',false],
  ['Calibrate the probes','Thermal sensors',0,0,'scan',false],
  ['Patch the backbone','Fiber backbone',0,-8.02,'route',false],
  ['Rebuild the array','NVMe array',0,8.36,'parity',false]
].map(([title,part,x,z,type,fire])=>({title,part,x,z,y:heightAt(x,z),type,fire}))
export const shifts=[
  [0,1,2,3,5,7],
  [12,8,11,9,1,10,7],
  [13,9,5,7,1,8,10],
  [14,0,2,12,11,4,7,10],
  [16,6,3,13,11,1,9,7],
  [15,5,8,14,12,2,3,13],
  [4,7,12,10,1,16,11,15,13],
  [14,6,16,1,9,15,5,2,12],
  [0,14,7,12,10,1,16,3,15,13]
]
export const chapters=[
  ['First response','Put out a fan fire and bring six services back online.'],
  ['Blackout','Restart the two fan banks in the dark, then repair the damage left by the outage.'],
  ['Last good copy','Recover the stranded packets and fly them to the surviving uplink.'],
  ['Thermal runaway','Scan the temperature probes and bring both processors under control.'],
  ['Degraded array','Remember the order of the flashing drive bays, then walk the pattern to rebuild the array.'],
  ['Split network','Fly a pair of patch leads across the chassis to bridge two failed links.'],
  ['Cascading failure','Both power supplies are burning. Cool each one before you restore the backup circuit.'],
  ['Failover','The backup is dark. Scan six probes to bring the lights back one bank at a time.'],
  ['Midnight recovery','Two fans are burning and the surge is already coming. Rescue all six packets to finish the shift.']
]
const positions=[[-2.46,1.48],[-4.73,1.49],[-4.69,6.01],[-3.42,8.49],[0,8.49],[2.1,5.94],[4.62,1.48],[2.37,1.48],[3.08,-4.35],[0,-5.02],[-3.62,-4.54],[-3.06,-1.66]]
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
export const damp=(rate,dt)=>1-Math.exp(-rate*dt)
export const sprayReach=3.25
export const maxFlight=6.25
export const fixReach=.86
const radius=.051

export class Shift {
  constructor(level=0,score=0,notify=()=>{},terrain=null) {
    this.terrain=terrain
    this.notify=notify
    this.level=level
    this.difficulty=Math.min(level,2)
    this.previous=score
    this.score=score
    this.jobs=shifts[level].map(id=>incidents[id])
    this.index=0
    this.integrity=100
    this.hull=100
    this.shock=0
    this.bump=0
    this.impact=0
    this.hits=0
    this.arcs=[
      {x:0,y:.531,z:1.56,axis:'x',length:1.14,offset:1.35},
      ...[-1,1].flatMap(side=>[
        {x:side*5.03,y:1.74,z:-5.28,axis:'x',length:1.49,offset:3.11+side},
        {x:side*3.395,y:.698,z:-3.92,axis:'x',length:1.89,offset:4.65+side},
        {x:side*3.39,y:.68,z:.79,axis:'x',length:1.9,offset:1.6+side},
      ])
    ]
    this.arcWarning=null
    for(const a of this.arcs)a.phase='safe' 
    this.time=0
    this.mode='ready'
    this.flying=true
    this.ship=null
    // Later shifts begin on approach to the new incident, clear of the RAM.
    this.hover=level?3.37:.568
    this.player={x:0,y:this.hover,z:-1.35,vx:0,vz:0,vy:0,angle:0,grounded:false}
    this.packets=positions.map(([x,z])=>({x,z,y:Math.max(.46,this.floor(x,z,.04,Infinity)),taken:false}))
    this.collected=0
    this.progress=0
    this.repair=false
    this.spraying=false
    this.grace=0
    this.jumpQueue=0
    this.coyote=0
    this.airJump=true
    this.sweep=null
    this.nextSweep=level===8?5:Infinity
    this.recovery=0
    this.streak=0
    this.transition=null
    this.heatTime=0
    this.prepareJob()
  }
  prepareJob(){
    const j=this.job
    this.elapsedJob=0
    this.spread=null
    this.spreadProgress=this.progress=0
    this.releaseRequired=false
    this.paired=!!j?.fire&&this.index===0&&(this.level===6||this.level===8)
    if(this.paired)this.ignite(true)
    this.spreadAt=j?.fire?(j.type==='cpu'?38-this.difficulty*3+(this.level>2?9:0):21-this.difficulty*3):Infinity
    this.cargo=j?.type==='disk'&&!j.fire?new DriveMission():null
    this.route=j?.type==='cpu'?coolingRoute(j,this.level):[]
    this.gateIndex=0
    this.relay=createRelay(j,this.level)
    this.field=j?.type==='parity'?new ParityRepair(j,this.level):j&&!j.fire&&!this.cargo&&!this.relay?new FieldRepair(j,this.difficulty):null
    this.assisted=false
  }
  get gate(){return this.route[this.gateIndex]}
  get sprayTarget(){return this.progress>=1&&this.spread?this.spread:this.job}
  get target(){return this.relay?.target??this.cargo?.target??this.gate??this.field?.target??this.sprayTarget}
  get extinguished(){return this.sprayTarget===this.spread?this.spreadProgress:this.progress}
  get spreadIn(){return Math.max(0,Math.ceil(this.spreadAt-this.elapsedJob))}
  get clearance(){
    const j=this.target
    if(!this.flying||!j||this.grace||this.cargo?.busy)return ''
    if(this.gate||this.relay)return Math.abs(this.player.y-j.y)>.49?(this.player.y<j.y?'Climb':'Dive')+' to '+Math.round(j.y*35)+' mm':''
    if(this.cargo&&this.player.y<j.y+1.41)return 'Climb above '+Math.ceil((j.y+1.41)*35)+' mm'
    if(j.fire&&this.player.y<j.y+.04)return 'Climb above '+Math.ceil((j.y+.04)*35)+' mm'
    if(j.fire&&this.player.y>j.y+3.24)return 'Dive below '+Math.floor((j.y+3.24)*35)+' mm'
    return ''
  }
  get instruction(){
    if(this.grace||!this.job)return ''
    if(this.cargo){
      if(this.cargo.busy)return {extract:'Gripping failed drive',deliver:'Lowering drive onto pad',pickup:'Lifting replacement',install:'Seating replacement'}[this.cargo.phase]
      return (this.flying?'':'Board ship · ')+this.cargo.text[0]
    }
    if(this.relay)return (this.flying?'':'Board ship · ')+this.relay.prompt
    if(this.gate)return 'Fly through ring '+(this.gateIndex+1)+' of '+this.route.length+' · '+Math.round(this.gate.y*35)+' mm'
    if(this.spread)return this.progress>=1?'Put out the fire on '+this.spread.part:'Two fires · Cool '+this.job.part+' first'
    if(this.route.length)return 'Coolant ready · Spray the heat sink'
    if(this.job.fire)return this.near?'Hold to spray coolant':'Fly within range to spray coolant'
    return this.field?.prompt??this.job.title
  }
  floor(x,z,r=radius,feet=this.player.y){
    let h=this.terrain?this.terrain.height(x,z,r,feet,this.cargo?.attached||this.cargo?.fresh):walkHeight(x,z,r)
    const f=this.field
    if(f)h=Math.max(h,f.support(x,z,r))
    if(this.lastField&&!this.flying)h=Math.max(h,this.lastField.support(x,z,r))
    return h
  }
  get job(){return this.jobs[this.index]}
  get near(){
    const p=this.player,j=this.target
    if(!j||this.grace||this.transition||this.field?.finishing||this.gate)return false
    if(this.relay)return this.flying&&!this.relay.collecting&&this.relay.close(p)
    if(this.cargo)return this.flying&&!this.cargo.busy&&p.y>j.y+1.41&&distance(p,j)<.96
    if(j.fire) return distance(p,j)<(this.flying?sprayReach:1.68)&&p.y-j.y<3.29&&p.y-j.y>-.045
    return this.flying?distance(p,this.job)<1.13:!!this.field?.canUse(p)
  }
  jump(){
    if(!this.flying&&!this.transition)this.jumpQueue=.13
  }
  // Land on the same platform as the job when the pilot is close. A parked
  // craft can be called back from anywhere to avoid stranding the engineer.
  board() {
    if(this.transition||!this.job||this.field?.finishing)return
    if(this.cargo&&(this.cargo.busy||this.cargo.attached||this.cargo.phase==='pickup')){
      this.notify('locked')
      return
    }
    if(this.mode==='ready')this.mode='running'
    const p=this.player,j=this.job
    if(this.flying) {
      const dock=this.near&&!!this.field
      const x=dock?j.x:clamp(p.x,-5.61,5.61),z=dock?j.z:clamp(p.z,-9.35,9.44)
      const side=dock?(Math.sin(p.angle)>0?1:-1):x>0?-1:1
      let footX=x+(dock?.24:0)*side
      let footZ=z+(dock?-.11:0)
      let sx=x+.43*side
      let sz=z
      if(dock){
        footX=x
        footZ=z
        if(j.type==='parity'){
          sx=-1.2
          sz=9.35
        }else if(j.type==='restart'){
          sx=x-.65
          sz=z+.62
          footZ=z+.42
        }else if(j.type==='ram'){
          sx=x-.334*Math.sign(x)
          sz=z-.27
          footZ=-.416
        }else if(j.type==='nic'){
          sx=x+1.11
          sz=-7.10
          footZ=-7.74
        }else{
          sx=x-.39
          sz=z+.81
        }
      }
      const sy=this.floor(sx,sz,.113,Infinity)+.098
      this.transition={time:0,total:.51,landing:true,dock,from:{...p},to:{x:sx,z:sz,y:sy},footX,footZ}
      this.notify('landing')
    } else {
      if(this.field){
        this.field.active=false
        if(this.field.type==='nic')this.field.phase=0
      }
      const to={x:p.x,y:Math.max(2.34,p.y+1.13),z:p.z}
      this.transition={time:0,total:.61,landing:false,from:{...this.ship},to}
      this.notify('launch')
    }
    p.vx=p.vy=p.vz=0
    this.jumpQueue=0
  }

  changeMode(dt){
    const tr=this.transition
    tr.time+=dt
    const u=clamp(tr.time/tr.total,0,1)
    const f=u*u*(3-2*u)
    const body=tr.landing?this.player:this.ship
    for(const a of ['x','y','z'])body[a]=tr.from[a]+(tr.to[a]-tr.from[a])*f
    body.y+=Math.sin(Math.PI*u)*(tr.landing?.11:1.94)
    if(u<1)return
    const p=this.player
    this.flying=!tr.landing
    if(tr.landing){
      this.ship={...p}
      p.x=tr.footX;p.z=tr.footZ
      p.y=this.floor(p.x,p.z,radius,Infinity)
      p.grounded=true
      if(this.field&&tr.dock){
        this.field.active=true
        this.field.locked=true
        this.notify('arrive',this.field)
      }
      this.notify('land',p)
    } else {
      Object.assign(p,this.ship)
      this.hover=p.y
      p.grounded=false
      this.ship=null
      this.lastField=null
    }
    this.transition=null
  }

  flightFloor(x,z){
    const load=this.cargo?.attached
    let h=this.floor(x,z,.195,Infinity)+.126
    if(this.cargo&&Math.abs(x+8)<1.74&&z<2.36&&z>-6.76){
      h=Math.max(h,2.215)
    }
    if(!load)return h
    // A hanging sled is much wider than its tug. Sample the corners, lips
    // and center of the case, accounting for lag under acceleration.
    const cx=x+this.cargo.swayX,cz=z+this.cargo.swayZ
    for(let i=-1;i<=1;i++)for(let k=-1;k<=1;k++){
      const sx=cx+1.17*i,sz=cz+1.49*k
      let base=heightAt(sx,sz,.054)
      if(Math.abs(sx)>6.12&&Math.abs(sx)<6.42)base=Math.max(base,1.46)
      if(Math.abs(sx+8)<1.535&&sz<2.19&&sz>-6.64)base=1.88
      h=Math.max(h,base+1.697)
    }
    return h
  }
  collide(speed){
    if(this.bump>0||speed<.4)return
    this.bump=.34
    this.impact=Math.min(1,speed/3.2)
    if(speed>1.49&&!this.recovery&&!this.grace)this.damage(8,'crash')
    else this.notify('bump',this.player)
  }
  fly(dt,x,z,lift,working) {
    const p=this.player
    const hauling=this.cargo?.attached
    const speed=working?.62:hauling?2.63:p.y<1.42?1.91:3.39
    const recoil=this.bump>.235
    const k=damp(recoil?2.67:working?12:hauling?4.8:7.5,dt)
    p.vx+=((recoil?0:x)*speed-p.vx)*k
    p.vz+=((recoil?0:z)*speed-p.vz)*k
    // Only pilot input changes the altitude setpoint. A rising obstacle is a
    // wall. Resolve the two lateral axes separately to allow glancing slides.
    const nx=clamp(p.x+dt*p.vx,-9.5,9.5)
    const nz=clamp(p.z+dt*p.vz,-11.49,11.49)
    const check=p.y<(hauling?3.63:2.29)
    if(check&&Math.abs(p.vx)>.001&&this.flightFloor(nx,p.z)>p.y+.001){
      this.collide(Math.abs(p.vx))
      p.vx*=-.49
    }else p.x=nx
    if(check&&Math.abs(p.vz)>.001&&this.flightFloor(p.x,nz)>p.y+.001){
      this.collide(Math.abs(p.vz))
      p.vz*=-.49
    }else p.z=nz
    const floor=check?this.flightFloor(p.x,p.z):0
    this.hover=clamp(this.hover+lift*dt*2.64,.306,maxFlight)
    const old=p.y
    const y=p.y+(this.hover-p.y)*damp(13.5,dt)
    if(y<floor&&this.hover<=old){
      if(old>floor-.0002&&p.vy<-.6)this.collide(-p.vy)
      // A surface can stop a descent, but will never lift a moving ship.
      this.hover=p.y=Math.min(old,floor)
    }else p.y=y
    p.vy=(p.y-old)/dt
  }

  walk(dt,x,z,auto) {
    const p=this.player
    const dampening=damp(p.grounded?17:9,dt)
    p.vx+=(x*.99-p.vx)*dampening
    p.vz+=(z*.99-p.vz)*dampening
    this.coyote=p.grounded?.093:Math.max(0,this.coyote-dt)
    if(auto&&!(this.field?.active&&this.field.type==='nic')&&p.grounded&&this.floor(p.x+x*.184,p.z+z*.184)>p.y+.112)this.jump()
    if(this.jumpQueue>0&&(this.coyote>0||this.airJump)) {
      const boost=this.coyote<=0
      if(boost)this.airJump=false
      p.vy=boost?5.41:this.field?.active?4.59:6.68
      p.grounded=false
      this.coyote=0
      this.jumpQueue=0
      this.notify(boost?'boost':'jump',p)
    }
    this.jumpQueue=Math.max(0,this.jumpQueue-dt)
    const nx=clamp(p.x+p.vx*dt,-5.94,5.94)
    const nz=clamp(p.z+p.vz*dt,-9.71,9.71)
    if(this.floor(nx,p.z)<=p.y+.112)p.x=nx
    else p.vx=0
    if(this.floor(p.x,nz)<=p.y+.112)p.z=nz
    else p.vz=0
    p.vy-=14.1*dt
    p.y+=p.vy*dt
    const floor=this.floor(p.x,p.z,radius)
    if(p.y<=floor||p.grounded&&p.vy<0&&p.y-floor<.079) {
      if(!p.grounded&&p.vy < -3)this.notify('land',p)
      p.y=floor
      p.vy=0
      p.grounded=true
      this.airJump=true
    } else p.grounded=false
  }

  damage(amount,source) {
    if(this.grace||this.recovery||this.transition||this.cargo?.busy)return
    this.hull=Math.max(0,this.hull-amount)
    this.hits++
    this.streak=0
    this.recovery=1.6
    if(source==='shock'){
      this.shock=.49
      const p=this.player
      p.vx=-p.vx*.71
      p.vz=-p.vz*.71
      if(this.flying)this.hover=Math.max(this.hover,p.y+.57)
      else p.vy=3.14
    }
    this.notify(source,this.player)
  }
  ignite(paired=false){
    const j=this.job
    const fan=j.type==='fan'
    const x=fan?j.x+(j.x<0?3.04:-3.04):-j.x
    const z=j.z
    this.spread={x,y:heightAt(x,z),z,fire:true,type:j.type,
      part:fan?'Chassis fan 03':j.type==='psu'?'Power supply 01':j.type==='disk'?'NVMe bay 05':x>0?'AMD EPYC 02':'AMD EPYC 01'}
    if(paired)return
    this.integrity=Math.max(0,this.integrity-8)
    this.streak=0
    this.notify('spread',this.spread)
  }
  failed(){
    if(this.integrity>0&&this.hull>0)return false
    this.mode='lost'
    this.notify('lost')
    return true
  }
  hazards(dt) {
    const p=this.player
    if(!this.grace&&this.job.fire&&!this.spread&&this.elapsedJob>=this.spreadAt)this.ignite()
    const exposed=j=>distance(p,j)<.74&&p.y<j.y+1.55
    if(!this.grace&&this.job.fire&&(this.progress<1&&exposed(this.job)||this.spread&&exposed(this.spread))){
      this.heatTime+=dt
      if(this.heatTime>.41)this.damage(14,'heat')
    }else this.heatTime=0
    this.arcWarning=null
    for(const a of this.arcs){
      const f=(this.time+a.offset)%(5.5-this.difficulty*.48)
      a.phase=f<1.4?'warning':f<3.51?'live':'safe'
      if(a.phase==='safe')continue
      const dx=Math.max(0,Math.abs(p.x-a.x)-(a.axis==='x'?a.length*.5:0))
      const dz=Math.max(0,Math.abs(p.z-a.z)-(a.axis==='z'?a.length*.5:0))
      const range=Math.hypot(dx,dz,p.y+(this.flying?0:.116)-a.y)
      if(range<1.49)this.arcWarning=a
      if(range<.257&&a.phase==='live')this.damage(20,'shock')
    }
    if(this.time>=this.nextSweep) {
      this.sweep={z:-10,hit:false}
      this.nextSweep=this.time+14-this.difficulty*1.75
      this.notify('surge')
    }
    const sweep=this.sweep
    if(!sweep)return
    sweep.z+=dt*(2.93+this.difficulty*.62)
    const tooLow=this.flying?p.y<2.63:p.y-this.floor(p.x,p.z)<.3
    if(Math.abs(p.z-sweep.z)<.2&&Math.abs(p.x)<6.37&&!sweep.hit&&tooLow){
      sweep.hit=true
      this.damage(17,'hit')
    }
    if(sweep.z>10)this.sweep=null
  }
  resolve(){
    this.repair=this.spraying=false
    this.progress=0
    const fixed=this.job
    this.lastField=this.field
    this.index++
    this.integrity=Math.min(100,this.integrity+7)
    if(this.jobs.length>=8)this.hull=Math.min(100,this.hull+4)
    this.score+=500+100*this.streak++
    this.grace=1.38
    this.player.vx=this.player.vz=0
    this.prepareJob()
    this.notify('fixed',fixed)
    if(this.index===2)this.nextSweep=this.time+9
    if(!this.job) {
      this.score+=Math.ceil(this.integrity)*10+Math.max(0,1200-Math.floor(this.time*10))
      this.mode='won'
      this.notify('won')
    }
  }
  advance(dt,{x=0,z=0,lift=0,repair=false,auto=false}={}) {
    const p=this.player
    const moving=Math.hypot(x,z)>.01
    if(this.mode==='ready'&&(moving||lift||repair))this.mode='running'
    if(this.mode!=='running')return
    this.time+=dt
    if(!repair)this.releaseRequired=false
    if(this.shock>0){
      this.shock=Math.max(0,this.shock-dt)
      x=z=lift=0
      repair=false
    }
    this.bump=Math.max(0,this.bump-dt)
    this.recovery=Math.max(0,this.recovery-dt)
    this.grace=Math.max(0,this.grace-dt)
    if(!this.grace&&!this.cargo?.busy){
      this.elapsedJob+=dt
      const extra=this.spread&&this.progress<1?1.34:0
      // Long, multi-stage shifts have more jobs under a single health budget.
      const drain=this.job.fire&&this.level<3?.59+.22*this.level:.56+.016*this.level
      this.integrity=Math.max(0,this.integrity-dt*(drain+extra))
    }
    if(this.failed())return
    this.spraying=this.repair=false
    if(auto&&(!this.field||this.field.active))this.assisted=true
    if(this.near&&repair&&this.field){
      if(this.flying)this.board()
      else this.field.engage(this)
      if(this.failed())return
    }
    if(this.transition)this.changeMode(dt)
    else if(!this.cargo?.busy) {
      const working=this.near&&repair&&this.job.fire
      if(working)p.angle=Math.atan2(this.sprayTarget.x-p.x,this.sprayTarget.z-p.z)
      else if(moving)p.angle=Math.atan2(x,z)
      if(this.flying)this.fly(dt,x,z,lift,working)
      else this.walk(dt,working?0:x,working?0:z,auto)
    }
    if(this.relay&&!this.grace&&!this.transition)this.relay.update(this,dt,repair)
    if(this.cargo&&!this.grace&&!this.transition)this.cargo.update(this,dt,repair)
    if(this.mode!=='running'||this.transition)return
    if(this.field&&!this.grace&&!this.flying){
      if(!this.field.active&&this.field.onDeck(p)){
        this.field.active=true
        this.notify('arrive',this.field)
      }
      this.field.update(this,dt,repair)
      if(this.mode!=='running')return
    }
    if(this.gate&&!this.grace&&this.flying){
      const g=this.gate
      const dx=p.x-g.x,dz=p.z-g.z
      const depth=dx*Math.sin(g.yaw)+dz*Math.cos(g.yaw)
      const lateral=dx*Math.cos(g.yaw)-dz*Math.sin(g.yaw)
      if(Math.abs(depth)<.36&&Math.hypot(lateral,p.y-g.y)<.93){
        this.gateIndex++
        this.score+=this.assisted?100:200
        this.notify('gate',g)
        this.assisted=false
      }
    }

    for(const packet of this.packets){
      if(!packet.taken&&distance(p,packet)<(this.flying?.66:.4)&&Math.abs(p.y-packet.y)<1.92){
        packet.taken=true
        this.integrity=Math.min(100,this.integrity+5)
        this.hull=Math.min(100,this.hull+20)
        this.score+=100
        this.collected++
        this.notify('packet',packet)
      }
    }
    this.hazards(dt)
    if(this.failed())return
    const second=this.spread&&this.progress>=1
    const bar=second?'spreadProgress':'progress'
    if(repair&&!this.releaseRequired&&this.near&&this.job.fire){
      this.repair=this.spraying=true
      this[bar]=Math.min(1,this[bar]+dt/2.18)
    }else this[bar]=Math.max(0,this[bar]-dt*.13)
    if(this[bar]>=1){
      if(!this.spread||second)this.resolve()
      else {
        this.repair=this.spraying=false
        this.releaseRequired=true
        this.notify('contained',this.spread)
      }
    }
  }
}
