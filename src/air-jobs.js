// Routes are in chassis coordinates. Each shift has different approaches and
// clearances. The end of a recovery route is always a surviving network card.
const routes={
  rescue:[
    [[-4.3,2.45,7.8],[4.7,3.9,3.27],[-3.2,3.05,-1.6],[1.92,2.55,-8.02]],
    [[4.7,2.6,8.3],[-4.65,3.7,4.2],[.3,2.48,1.5],[4.3,4.3,-3.7],[-1.92,2.53,-8.02]],
    [[3.22,3.74,-4.8],[-4.94,2.64,-1.7],[.34,3.29,5.3],[5.05,2.53,8.6],[-4.2,4.84,8.9],[1.92,2.67,-8.02]],
    [[4.86,3.29,-7.8],[-3.8,4.54,-4.21],[.42,2.31,.93],[4.56,3.25,5.4],[-2.7,4.78,8.3],[-4.9,2.43,3.43],[-1.92,3.13,-8.02]]
  ],
  scan:[
    [[-3.06,2.69,-1.65],[3.06,3.32,-1.65],[1.52,2.54,3.55],[-4.88,3.16,8.36]],
    [[4.87,3.77,8.36],[-1.52,2.43,3.55],[4.68,2.85,3.55],[-3.06,4.12,-1.65],[5.04,2.58,-7.49]],
    [[-5.04,2.63,-7.49],[1.92,3.26,-8.02],[3.06,2.55,-1.65],[-5.04,3.66,-1.65],[4.56,2.54,3.55],[0,4.01,8.36]]
  ],
  route:[
    [[-1.92,2.64,-8.02],[-4.56,3.73,3.55],[1.92,2.63,-8.02],[2.44,3.33,8.36]],
    [[0,2.61,8.36],[1.92,3.39,-8.02],[3.06,4.07,-1.65],[-1.92,2.45,-8.02]],
    [[4.88,2.7,8.36],[-1.92,3.51,-8.02],[-4.88,2.46,8.36],[1.92,4.22,-8.02]]
  ]
}
export function createRelay(job,level){
  if(!job||!Object.hasOwn(routes,job.type))return null
  const options=routes[job.type]
  const variation=job.type==='rescue'?level<4?0:level<6?1:level<8?2:3:
    job.type==='scan'?level<5?0:level<7?1:2:level<6?0:level<8?1:2
  return new Relay(job.type,options[variation])
}
class Relay {
  constructor(kind,points){
    this.kind=kind
    this.points=points.map(([x,y,z])=>({x,y,z,type:kind}))
    this.index=0
    this.progress=0
    this.latched=false
  }
  get target(){return this.points[this.index]}
  get collecting(){return this.kind==='rescue'&&this.index<this.points.length-1}
  get verb(){
    if(this.kind==='scan')return 'Scan probe'
    if(this.kind==='rescue')return this.collecting?'Collect packet':'Transmit data'
    return this.index%2?'Connect lead':'Take lead'
  }
  get prompt(){
    const count=this.kind==='route'?(Math.floor(this.index/2)+1)+' of 2':
      this.kind==='rescue'&&!this.collecting?'':(this.index+1)+' of '+(this.points.length-Number(this.collecting))
    return this.verb+(count?' '+count:'')+' · '+Math.round(this.target.y*35)+' mm'
  }
  close(p){
    return Math.hypot(p.x-this.target.x,p.z-this.target.z)<(this.collecting?.77:.67)&&Math.abs(p.y-this.target.y)<.53
  }
  update(game,dt,repair){
    if(!repair)this.latched=false
    if(!game.flying||!this.close(game.player)||!this.collecting&&(!repair||this.latched)){
      this.progress=Math.max(0,this.progress-dt*.8)
      return
    }
    if(!this.collecting&&this.kind!=='route'){
      const p=game.player
      const stable=Math.hypot(p.vx,p.vy,p.vz)<1.1
      if(!stable)return
      this.progress=Math.min(1,this.progress+dt/(this.kind==='scan'?1.28:2.15))
      if(this.progress<1)return
    }
    this.latched=repair
    this.progress=0
    game.score+=game.assisted?100:175
    game.assisted=false
    game.integrity=Math.min(100,game.integrity+1.5)
    const message=this.collecting?'Packet '+(this.index+1)+' secured':this.kind==='scan'?'Probe '+(this.index+1)+' calibrated':this.kind==='route'?(this.index%2?'Circuit restored':'Lead secured'):'Data transmitted'
    const point=this.target
    // The operation log reads the current prompt synchronously, including
    // altitude. Keep the completed station selected until the snapshot exists.
    game.notify('relay',{message,point})
    this.index++
    if(!this.target)game.resolve()
  }
}
