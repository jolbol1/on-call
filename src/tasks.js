// Mission-specific interactions. All distances are in board coordinates.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
const mix=(a,b,f)=>a+(b-a)*f
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)}
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const bay={x:2.445,y:1.32,z:8.36,type:'extract'}
const pad={x:-8,y:1.83,z:.10,type:'deliver'}
export const sparePad={x:-8,y:1.83,z:-4.48,type:'pickup'}

export class DriveMission {
  constructor(){
    this.phase='extract'
    this.fresh=false
    this.attached=false
    this.action=0
    this.deploy=0
    this.drive={x:bay.x,y:bay.y,z:bay.z}
    this.claw={x:bay.x,y:bay.y+1,z:bay.z,grip:0}
    this.swayX=this.swayZ=0
    this.lock=null
    this.blocked=false
  }
  get target(){return ['extract','install'].includes(this.phase)?bay:this.phase==='pickup'?sparePad:pad}
  get text(){
    return {
      extract:['Lift the failed drive','Lower claw'],
      deliver:['Fly the drive to the service pad','Unload drive'],
      pickup:['Fly to the green spare drive','Lift spare drive'],
      install:['Fly the new drive to bay 04','Seat drive']
    }[this.phase]
  }
  get busy(){return this.lock!==null}
  start(p) {
    this.lock={x:p.x,y:p.y,z:p.z,dx:this.drive.x,dz:this.drive.z}
    this.action=0
  }
  update(game,dt,repair){
    const p=game.player,target=this.target
    const c=this.claw,d=this.drive
    const dist=range(p,target)
    if(!repair)this.blocked=false
    if(!this.busy&&game.near&&repair&&!this.blocked){
      this.start(p)
      game.notify('winch',target)
    }
    if(!this.busy){
      const want=game.flying&&(this.attached||dist<2.52&&p.y>target.y+1.33)?1:0
      this.deploy=mix(this.deploy,want,1-Math.exp(-dt*8))
      c.x=p.x;c.y=p.y-1.07;c.z=p.z
      if(this.attached){
        // The suspended drive trails the nose through turns.
        const pull=1-Math.exp(-dt*5)
        this.swayX=mix(this.swayX,-p.vx*.131,pull)
        this.swayZ=mix(this.swayZ,-p.vz*.131,pull)
        c.x+=this.swayX
        c.z+=this.swayZ
        c.y=p.y-1.38+Math.hypot(this.swayX,this.swayZ)*.11
        d.x=c.x;d.y=c.y;d.z=c.z
        c.grip=1
      }else c.grip=0
      return
    }
    const lock=this.lock
    this.action=Math.min(1,this.action+dt/1.67)
    const t=this.action, align=smooth(t/.24),reach=smooth((t-.14)/.29),grab=smooth((t-.41)/.21),lift=smooth((t-.61)/.39)
    const lifting=this.phase==='extract'||this.phase==='pickup'
    this.deploy=Math.min(1,this.deploy+dt*5)
    p.vx=p.vy=p.vz=0
    p.x=mix(lock.x,target.x,align)
    p.z=mix(lock.z,target.z,align)
    p.y=mix(lock.y,target.y+1.64,align)+lift*(lifting?1.3:.29)
    c.x=mix(lifting?p.x:lock.dx,target.x,align)
    c.z=mix(lifting?p.z:lock.dz,target.z,align)
    c.y=mix(lock.y-(lifting?1.07:1.38),target.y,reach)+lift*(lifting?1.56:.89)
    // Keep the hull above the gripper while descending from a high approach.
    p.y=Math.max(p.y,c.y+1.055)
    c.grip=lifting?grab:1-grab
    if((lifting&&t>=.6)||(!lifting&&t<.53)){
      d.x=c.x;d.y=c.y;d.z=c.z
    }else {
      d.x=target.x;d.y=target.y;d.z=target.z
    }
    if(t<1)return
    this.lock=null
    this.action=0
    this.swayX=this.swayZ=0
    this.attached=lifting
    this.blocked=true
    if(this.phase==='install') {
      game.hover=p.y
      game.resolve()
      return
    }
    this.phase={extract:'deliver',deliver:'pickup',pickup:'install'}[this.phase]
    game.hover=p.y
    game.score+=125
    game.notify('cargo',this)
    if(this.phase==='pickup'){
      this.fresh=true
      Object.assign(this.drive,{x:sparePad.x,y:sparePad.y,z:sparePad.z})
    }
  }
}

// Coolant rings are an ordered flight route. A gate's normal follows the
// incoming leg. On touch, tapping the waypoint provides flight assistance.
export function coolingRoute(j,level){
  const side=Math.sign(j.x)
  let points=[
    [-side*3.98,2.73,5.49],
    [-side*3.3,3.48,-.66],
    [side*.71,2.53,-5.09]
  ]
  if(level>0)points.splice(1,0,[-side*5.04,2.12,2.03])
  if(level>=2)points.splice(3,0,[-side*3.88,4.35,-5.59])
  if(level>2){
    const layouts=[
      [[-5,2.91,7],[1,4.1,4.42],[5,2.53,1.85],[2,3.81,-4.67],[-3,2.73,-7.71],[-5,3.71,-3.06]],
      [[4,3.51,-8.03],[-1,2.72,-5.6],[-5,3.23,.52],[-1,4.67,5.9],[4,2.31,3.89]],
      [[5,2.76,6.48],[0,4.67,7.5],[-5,2.61,4.09],[0,3.66,1.57],[5,2.79,-4],[-2,4.32,-6.65]]
    ]
    points=layouts[level%3].map(([x,y,z])=>[x*side,y,z])
  }
  return points.map(([x,y,z],i)=>{
    const [u,,v]=points[i-1]??[2.445,0,8.36]
    return {x,y,z,yaw:Math.atan2(u-x,v-z),type:'gate',order:i+1}
  })
}

