// Repairs stay in board space. These points are shared with the HUD and
// optional navigation, and are reached with the normal walking controller.
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export class FieldRepair {
  constructor(job,level,seed=Math.random()) {
    this.job=job
    this.level=level
    this.phase=0
    this.active=false
    this.locked=false
    this.seat=0
    this.port=Math.floor(seed*4)%4
    this.plate=0
    this.load=seed<.5?21:79
    this.hold=0
    this.jumped=false
    const at=(x,z)=>({x:job.x+x,z,y:job.y,type:job.type})
    this.ports=[-1.23,-.41,.41,1.23].map(x=>at(x,-9.03))
    this.steps=job.type==='restart'?[at(0,3.55),at(3.04,3.55)]:job.type==='nic'?[at(0,-7.28),this.ports[this.port]]:
      job.type==='ram'?[at(0,.08),at(0,-3.38),at(0,-1.66)]:
      [at(-.605,-7.49),at(0,-7.49),at(.605,-7.49)]
  }
  get type(){return this.job.type}
  get target(){
    if(!this.active)return this.job
    if(this.type==='psu')return this.steps[this.load>56?0:this.load<44?2:1]
    return this.steps[Math.min(this.phase,this.steps.length-1)]
  }
  get prompt(){
    if(!this.active)return 'Land on '+this.job.part
    if(this.type==='restart')return ['Press the left reset switch','Cross to the right reset switch','Spinning up the fans'][this.phase]
    if(this.type==='nic')return ['Pick up the loose cable','Carry the cable to green port '+(this.port+1),'Checking link'][this.phase]
    if(this.type==='ram')return ['Lock the front clip','Lock the far clip','Jump onto the center pad','Seating the DIMM'][this.phase]
    if(this.load<44)return 'Stand on + to raise A toward 50%'
    if(this.load>56)return 'Stand on − to lower A toward 50%'
    return this.plate?'Step off the plate now':'Stay off the plates · Stabilizing'
  }
  get verb(){
    if(this.type==='restart')return 'Restart fans '+(this.phase?'5–8':'1–4')
    if(this.type==='nic')return this.phase===0?'Grab cable':'Plug in'
    return this.phase<2?'Lock clip':'Jump on DIMM'
  }
  get finishing(){return ['restart','nic'].includes(this.type)?this.phase===2:this.type==='ram'&&this.phase===3}
  support(x,z,r){
    if(this.type==='restart'){
      const dx=Math.abs(Math.abs(x)-1.52), dz=Math.abs(z-3.55), d=Math.hypot(dx,dz)
      if(d<.23+r)return this.phase>(x<0?0:1)?1.58:1.61
      if(d<.278+r)return 1.5745
      return Math.max(dx,dz)<.31+r?1.55:0
    }
    const dx=x-this.job.x
    if(this.type==='ram'){
      const d=Math.abs(z+1.65)
      if(Math.abs(dx-Math.sign(this.job.x)*.43)<.067+r&&d<1.59+r)return 1.65-.366*this.seat
      if(Math.abs(dx)<.152+r){
        if(Math.abs(d-1.73)<.186+r){
          const closed=this.phase>(z> -1.66?0:1)
          return closed?1.281:1.288
        }
        if(d<.177+r)return 1.285
        if(d<1.66)return 1.272
      }
    }else if(this.type==='nic'){
      if(z>-9.35-r&&z< -8.843+r&&this.ports.some(t=>Math.abs(x-t.x)<.205+r))return 1.593
      if(!this.phase&&Math.abs(z+7.28)<.181+r&&Math.abs(dx)<.095+r)return 1.488
      if(Math.abs(dx)<1.745+r&&z>-9.44-r&&z< -8.19+r)return 1.369
    }else{
      const dz=z+7.49
      if(Math.abs(Math.abs(dx)-.605)<.29+r&&Math.abs(dz)<.274+r)return 1.47+(Math.sign(dx)===this.plate?.021:.067)
      if(Math.abs(dx)<.977+r&&Math.abs(dz+.69)<.17+r)return 1.615
    }
    return 0
  }
  onDeck(p){
    if(this.type==='restart')return p.y>1.31&&p.y<1.85&&Math.abs(p.z-3.55)<1.14&&Math.abs(p.x)<6.1
    return Math.abs(p.y-this.job.y)<.19&&Math.abs(p.z-this.job.z)<1.98&&Math.abs(p.x-this.job.x)<(this.type==='nic'?1.85:this.type==='ram'?.61:1.1)
  }
  canUse(p){
    if(!this.active||this.finishing||!p.grounded||!this.onDeck(p)||this.type==='psu')return false
    if(this.type==='nic'&&this.phase===1)return this.ports.some(t=>distance(p,t)<.373)
    return distance(p,this.target)<.367
  }
  engage(game){
    const p=game.player
    if(!this.canUse(p)||this.locked)return
    this.locked=true
    if(this.type==='nic'&&this.phase===1&&distance(p,this.target)>.38){
      game.damage(20,'shock')
      return
    }
    if(this.type==='ram'&&this.phase===2){
      game.jump()
      return
    }
    p.angle=Math.atan2(this.target.x-p.x,this.target.z-p.z)
    this.phase++
    game.notify('field',this)
  }
  update(game,dt,repair){
    const p=game.player
    if(!repair)this.locked=false
    if(!this.active)return
    if(this.finishing){
      this.seat=Math.min(1,this.seat+dt/.68)
      if(this.seat===1)game.resolve()
      return
    }
    if(this.type==='psu'){
      this.plate=0
      if(p.grounded&&this.onDeck(p)){
        if(distance(p,this.steps[0])<.255)this.plate=-1
        if(distance(p,this.steps[2])<.255)this.plate=1
      }
      this.load=Math.min(95,Math.max(5,this.load+this.plate*dt*(14+2*this.level)))
      const good=!this.plate&&Math.abs(this.load-50)<=6
      this.hold=good?this.hold+dt:0
      if(this.hold>=1.5)game.resolve()
    }else if(this.type==='ram'&&this.phase===2){
      if(!p.grounded&&p.y>this.job.y+.31)this.jumped=true
      if(this.jumped&&p.grounded){
        this.jumped=false
        if(this.canUse(p)){
          this.phase++
          game.notify('field',this)
        }
      }
    }
  }
}
