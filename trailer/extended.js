// A scripted camera pass over the real game. All setup stays outside the
// published Vite entry point. The only visible models are the game models.
export function createDirector({Shift,world}){
  const fps=60
  let dt=1/fps
  let game,shot,lastFrame
  const PI=Math.PI, sin=Math.sin, cos=Math.cos
  const mix=(a,b,t)=>a+(b-a)*t
  const clamp=x=>Math.max(0,Math.min(1,x))
  const smooth=x=>{const v=clamp(x);return v*v*(3-2*v)}
  const at=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t))
  function pilot(x,y,z,angle=0,vx=0,vz=0,vy=0){
    Object.assign(game.player,{x,y,z,angle,vx,vz,vy,grounded:!game.flying})
    game.hover=y
  }
  const lens=(eye,aim,fov=48,roll=0)=>({eye,aim,fov,roll})
  const orbit=(aim,angle,r,h,fov=48,roll=0)=>lens([aim[0]+sin(angle)*r,aim[1]+h,aim[2]+cos(angle)*r],aim,fov,roll)
  function stage(level,type,sub){
    game=new Shift(level,0,()=>{},world.terrain)
    game.mode='running'
    game.index=game.jobs.findIndex(j=>j.type===type)
    if(game.index<0)throw Error('No such job '+type)
    game.prepareJob()
    if(game.relay)game.relay.index=sub??0
    if(game.field){
      game.flying=false
      game.ship=null
      game.field.active=true
      game.field.phase=sub??0
    }
    for(const packet of game.packets)packet.taken=true
    if(game.cargo)game.cargo.deploy=1
    return game
  }
  function quiet(){
    stage(0,'fan')
    game.index=game.jobs.length
    game.prepareJob()
    game.mode='won'
    pilot(0,2.3,1.1)
  }
  function rise(dt){
    for(let n=0;n<2;n++)game.cargo.update(game,dt/2,false)
  }
  const shots=[
    [0,'alarm',()=>{stage(0,'fan');pilot(0,.57,-1.4)},(u,t)=>{
      const target=at([1.33,.4,.05],[-1.15,1.2,2.95],smooth(u))
      return orbit(target,.85-.22*u,19-6*u-4*u*u,15-8*u,44,-.025*sin(PI*u))
    }],
    [90,'fire',()=>{stage(0,'fan');pilot(0,.57,-1.4)},(u,t)=>{
      const f=game.job
      return orbit([f.x,1.86,f.z],2.26+.81*u,4.13-1.32*u,.79+u*.56,53,-.029)
    }],
    [180,'launch',()=>{stage(0,'fan')},(u,t)=>{
      const z=-3.32+3.88*u
      const y=.62+.033*sin(u*5)
      pilot(.038*sin(PI*u),y,z,0,0,2.6)
      return lens([.235*cos(3*u),y+.127+.09*u,z-1.14-u*.44],[0,y+.038,z+.21],54+6*u,.02*sin(5*u))
    }],
    [270,'spark',()=>{stage(0,'fan')},(u,t)=>{
      const lift=smooth((u-.11)/.79),z=.43+2.48*u
      pilot(-.16*lift,.637+1.64*lift,z,-.15*lift,-.1,1.65,2*sin(PI*lift))
      game.arcs[0].phase='live'
      const p=game.player
      return lens([.35+1.08*lift,p.y+.19,z-1.04-.38*u],[p.x,p.y-.047,z+.067],55,-.065*sin(PI*u))
    }],
    [360,'douse',()=>{stage(0,'fan')},(u,t,n)=>{
      const f=game.job
      const a=2.11-.31*u
      pilot(f.x+2.19*sin(a),2.48+.18*sin(u*PI),f.z+2.19*cos(a),a-PI)
      game.spraying=game.repair=t>.083
      game.progress=clamp((t-.083)/2.18)
      return orbit([f.x+.97,2.22,f.z-.42],3.77-.87*u,3.54-.79*u,1.56-.91*u,48,-.044+.072*u)
    }],
    [495,'drive-light',()=>{stage(0,'disk');pilot(-4,3.4,1);game.cargo.deploy=0;game.grace=1},(u,t)=>{
      return lens([4.44-u*.78,2.24-.27*u,8.03-u*.27],[3.25,1.3,7.34],45,.045)
    }],
    [540,'claw',()=>{stage(0,'disk');pilot(2.445,4.32,8.36,-2.15);game.cargo.start(game.player)},(u,t,n)=>{
      if(game.cargo.busy)rise(dt)
      else {
        const k=smooth((t-1.67)/.58)
        pilot(2.445-.47*k,4.26+.48*k,8.36-.38*k,-2.15,-k,-k)
        rise(dt)
      }
      const aim=[game.player.x,2.23+1.01*smooth((t-1.01)/.76)+.33*(1-smooth(t/.47)),game.player.z]
      return orbit(aim,.13+u*.82,5.18+u*.25,2.96-u*.95,43,.021)
    }],
    [675,'haul',()=>{
      stage(0,'disk')
      const c=game.cargo
      c.phase='deliver';c.attached=true;c.claw.grip=1
    },(u,t)=>{
      const x=1.8-u*3.41,z=7.84-u*2.68
      pilot(x,4.78+.23*sin(PI*u),z,-2.14,-2.21,-1.71)
      rise(dt)
      return orbit([x,3.84,z],-1.51+u*1.35,5.82,1.53+u*1.9,40,-.037)
    }],
    [765,'unload',()=>{
      stage(0,'disk')
      const c=game.cargo
      c.phase='deliver';c.attached=true;c.claw.grip=1
      pilot(-7.52,4.93,.52,-2.01)
      Object.assign(c.drive,{x:-7.31,y:3.55,z:.71})
      c.start(game.player)
    },(u,t)=>{
      rise(dt)
      return orbit([-7.91,2.87,.14],-1.17+u*.88,5.59,2.33,41,.031)
    }],
    [855,'spare',()=>{
      stage(0,'disk')
      const c=game.cargo
      c.phase='pickup';c.fresh=true
      pilot(-8,3.87,-4.48,1.06)
      Object.assign(c.drive,{x:-8,y:1.83,z:-4.48})
      c.start(game.player)
      for(let i=0;i<11;i++)rise(dt)
    },(u,t)=>{
      rise(dt)
      return orbit([-8,2.32+.82*smooth((u-.58)/.42),-4.48],-1.35+u*.74,4.75,1.52+u,44)
    }],
    [945,'install',()=>{
      stage(0,'disk')
      const c=game.cargo
      c.phase='install';c.attached=true;c.fresh=true;c.claw.grip=1
      pilot(1.72,4.42,7.73,.73)
      Object.assign(c.drive,{x:1.62,y:3.04,z:7.45})
      c.start(game.player)
    },(u,t)=>{
      rise(dt)
      return orbit([2.445,2.22-.32*u,8.36],.35+.36*u,4.41+.43*u,3.84-.66*u,47,-.02)
    }],
    [1035,'engineer',()=>{
      stage(0,'nic',0)
      game.field.port=2;game.field.steps[1]=game.field.ports[2]
    },(u,t)=>{
      const f=game.field
      const v=clamp(t/.93)
      const x=game.job.x-.83*(1-v),z=-7.37+.025*sin(3*u)
      const y=game.floor(x,z,.051,Infinity)
      pilot(x,y,z,1.57+1.29*smooth((t-.88)/.62),t<.93?.9:0,0)
      if(t>.888)f.phase=1
      const k=smooth(u)
      return orbit([x+.066,1.466,z+.015],.30+1.44*k,.691-.074*sin(u*3.14),.254+.137*u,39)
    }],
    [1125,'uplink',()=>{
      stage(0,'nic',1)
      game.field.port=2;game.field.steps[1]=game.field.ports[2]
    },(u,t)=>{
      const f=game.field,x=game.job.x,z=-7.42
      const v=clamp(t/1.47)
      const xx=x+.41*v,zz=z-1.30*v
      const ground=game.floor(xx,zz,.051,Infinity)
      pilot(xx,ground,zz,2.837,v<1?.28:0,v<1?-.9:0)
      if(t>1.47){f.phase=2;f.seat=clamp((t-1.47)/.68)}
      const k=smooth(t/1.8)
      return orbit([xx-.048,ground+.123,zz-.145],1.79-.955*k,.678+.426*k,.26+.42*k,45)
    }],
    [1260,'memory',()=>{stage(0,'ram',2)},(u,t)=>{
      const f=game.field,x=game.job.x
      const v=clamp((t-.17)/.655)
      const y=1.285+v*(1-v)*2.985
      pilot(x,y,-1.18-.48*v,PI,0,-.71,4.6-9.2*v)
      game.player.grounded=v===0||v===1
      if(v===1){f.phase=3;f.seat=clamp((t-.825)/.675)}
      return lens([x+1.007+.425*u,1.94+.61*sin(PI*u)+.52*smooth((u-.44)/.56),-.49-u*.91],[x,1.43+(y-1.285)*.61,-1.38-.28*v],48,-.025)
    }],
    [1350,'remember',()=>{
      stage(4,'parity')
      const f=game.field
      f.sequence=[1,2,3]
      f.steps=f.sequence.map(i=>f.pads[i])
      pilot(0,1.39,8.89,PI)
    },(u,t,n)=>{
      const f=game.field
      f.flash=n%45<33?f.sequence[Math.floor(n/45)]:-1
      return orbit([0,1.32,8.36],-.064+.128*u,5.28,6.94,45)
    }],
    [1485,'rebuild',()=>{
      stage(4,'parity',2)
      const f=game.field
      f.sequence=[1,2,3];f.steps=f.sequence.map(i=>f.pads[i])
      f.playing=false;f.flash=-1;f.latched=2
    },(u,t,n)=>{
      const x=Math.min(2.445,.32+1.31*t)
      const y=game.floor(x,8.36,.051,Infinity)
      pilot(x,y,8.36,1.57,x===2.445?0:1.31,0)
      game.field.update(game,dt,false)
      if(n===111)world.fx.burst(game.player,0x55ffb4,17,1.2)
      return orbit([x+.05,1.4,8.36],.73-u*.54,1.22+u*.89,.48+u*.83,42,-.02)
    }],
    [1620,'ring',()=>{stage(0,'cpu')},(u,t,n)=>{
      const r=game.route[1]
      const z=r.z+3.66-5.7*u
      pilot(r.x+.065*cos(u*6),r.y-.12+.18*u,z,PI,0,-3.39)
      game.gateIndex=z>r.z?1:2
      if(n===58)world.fx.burst(r,0x4dedff,34,3.24)
      return lens([r.x+.23*cos(4*u),r.y+.23,z+1.42],[r.x,r.y,z-.83],60,.058*sin(5*u))
    }],
    [1710,'probe',()=>stage(3,'scan',0),(u,t,n)=>{
      const r=game.relay.target
      pilot(r.x,r.y,r.z,-1.31)
      game.relay.progress=clamp(t/1.29)
      if(n===78)world.fx.burst(r,0x65e7ff,24,1.3)
      return orbit([r.x,r.y-.131,r.z],-.97+1.34*u,1.25+.48*u,.61+.64*u,51)
    }],
    [1800,'fiber',()=>{stage(5,'route',3)},(u,t)=>{
      const p=game.relay.points[2]
      const x=p.x+.33*u,z=p.z+1.23+4.8*u
      pilot(x,3.12+.76*u,z,.035,.17,3.2)
      return orbit([x,3.09+.76*u,z-.34],1.44-1.88*u,2.41+.4*sin(u*3),1.13,43,.058*sin(PI*u))
    }],
    [1890,'blackout',()=>{stage(1,'restart',1)},(u,t,n)=>{
      const x=.952+.568*clamp(t/.68)
      const y=game.floor(x,3.55,.051,Infinity)
      pilot(x,y,3.55,1.57,t<.68?.92:0,0)
      if(t>.68)game.field.phase=2
      if(n===41)world.fx.burst(game.player,0x65e7ff,18,1.02)
      return orbit([1.411,1.606,3.55],.63-u*.92,.97+u*.32,.88-.19*u,45)
    }],
    [1980,'surge',()=>{stage(0,'nic',0);game.field.active=false},(u,t)=>{
      // The engineer vaults the same traveling surge as in the game.
      const x=-2.22+u*1.44,z=8.09
      const v=clamp((t-.29)/.95)
      const y=game.floor(x,z,.051,Infinity)+v*(1-v)*3.165
      pilot(x,y,z,1.57,.99,0,6.68-13.36*v)
      game.player.grounded=!v||v===1
      game.sweep={z:5.97+t*2.93,hit:false}
      return lens([x+1.12,y+.29+v*.37,z+.81],[x,y+.087-(y-1.32)*.19,z],45,-.046)
    }],
    [2070,'rescue',()=>{stage(8,'rescue',3)},(u,t,n)=>{
      const r=game.relay.points[3],z=r.z-2.45+4.54*u
      pilot(r.x+.17*sin(PI*u),r.y+.12*sin(2*PI*u),z,.14*sin(2*PI*u),0,3.13)
      if(n===34){game.relay.index++;world.fx.burst(r,0x65e7ff,26,2.76)}
      const angle=3.51-.654*u
      return orbit([game.player.x,game.player.y+.01,z+.33],angle,1.81,.61,52,.042*sin(5*u))
    }],
    [2160,'transmit',()=>{stage(8,'rescue',6)},(u,t,n)=>{
      const r=game.relay.target
      pilot(r.x,r.y,r.z,2.57)
      game.relay.progress=Math.min(1,.45+.603*u)
      if(n===80)world.fx.burst(r,0x68ffab,42,3.16)
      return orbit([r.x,r.y-.08,r.z],1.81+u*1.45,1.71+.21*u,1.21+.38*u,48)
    }],
    [2250,'online',()=>quiet(),(u,t)=>{
      return orbit([0,.75,.22],.27+.57*u,5.37+u*14.33,6.13+6.44*u,48)
    }],
    [2340,'title',()=>quiet(),(u,t)=>{
      const a=.827+.19*u,r=29.2-1.16*u
      const cam=orbit([0,.53,0],a,r,14.12,43)
      cam.offset=-.208
      return cam
    }]
  ]
  const take=name=>shots.find(a=>a[1]===name)
  const keep=(t,name,end)=>[t,name,take(name)[2],take(name)[3],end]
  // The long cut follows each tool through its operation in a continuous tracking shot.
  const edit=[
    [3,'launch',()=>stage(0,'fan'),(u,t)=>{
      const v=smooth((u-.46)/.44),z=-3.28+6.17*u
      const y=.63+1.63*v
      pilot(-.18*v,y,z,-.18*v,-.11,1.67,1.7*sin(v*PI))
      game.arcs[0].phase='live'
      return lens([.18*cos(3*u)+1.32*v,y+.16+.12*v,z-1.25-.28*u],[-.18*v,y+.03-.08*v,z+.15],56,-.054*sin(PI*v))
    }],
    keep(6.75,'douse',135),
    [10.5,'claw',take('claw')[2],(u,t)=>{
      if(t<1.77){if(game.cargo.busy)rise(dt)}
      const k=clamp((t-1.77)/3.48),v=k*k*(2-k)
      const x=2.445-8.76*v,z=8.36-6.98*v
      if(t>=1.77){pilot(x,4.32+.55*smooth(3*k),z,-2.15,-2.41*k,-1.91*k);rise(dt)}
      const a=.16+.81*smooth(t/2.2)+1.46*smooth(k)
      return orbit([x,2.48+1.18*smooth((t-1)/1.38),z],a,5.21+.51*u,2.92-.87*sin(PI*u),43,.017)
    }],
    keep(15.75,'unload',90),keep(18,'spare',90),keep(20.25,'install',90),
    [22.5,'cable',take('engineer')[2],(u,t)=>{
      const f=game.field,v=clamp(t/1.47),k=clamp((t-2.02)/2.84)
      const x=game.job.x-.83*(1-v)+.41*k,z=-7.37-1.35*k,y=game.floor(x,z,.051,Infinity)
      pilot(x,y,z,1.57+1.27*smooth((t-1.41)/.6),v<1?.59:k<1?.14:0,k>0&&k<1?-.48:0)
      if(t>1.47)f.phase=1
      if(t>4.86){f.phase=2;f.seat=clamp((t-4.86)/.68)}
      if(Math.round(t*60)===311)world.fx.burst(game.player,0x65e7ff,16,.41)
      return orbit([x+.04,y+.105,z-.104*k],.35+1.21*smooth(t/2.38)-.77*smooth(k),.73+.39*k,.27+.4*k,45)
    }],
    keep(28.5,'memory',90),
    [31.5,'array',take('remember')[2],(u,t,n)=>{
      const a=game.field
      a.playing=t<3
      a.flash=t<3&&n%60<44?a.sequence[Math.floor(t)]:-1
      const x=-2.445*clamp((t-3)/1.53)+2.445*clamp((t-4.88)/1.53)+2.445*clamp((t-6.76)/1.53)
      const z=8.89-.53*clamp((t-3)/.52)
      const walking=(t>3&&t<4.53)||(t>4.88&&t<6.41)||(t>6.76&&t<8.29)
      pilot(x,game.floor(x,z,.051,Infinity),z,t<4.75?-1.57:1.57,walking?(t<4.75?-1.58:1.58):0,0)
      a.phase=Number(t>4.52)+Number(t>6.4)+Number(t>8.28)
      a.press=a.pads.map((p,i)=>Math.abs(p.x-x)<.36&&t>3?1:0)
      if([272,385,497].includes(n))world.fx.burst(game.player,0x65ffad,20,.94)
      const k=smooth((t-2.58)/2.59)
      return orbit([x*k,1.38,8.36],-.072+.27*u,5.28-1.84*k-1.77*smooth((t-6.41)/2.4),6.94-4.08*k-1.84*smooth((t-6.41)/2.4),45)
    }],
    [40.5,'power',()=>stage(0,'psu'),(u,t,n)=>{
      const f=game.field,x=game.job.x+.595*(smooth(t/1.12)-smooth((t-3.05)/.88))
      f.plate=t>.66&&t<3.42?1:0
      f.load=12+38*clamp((t-.66)/2.76)
      f.hold=clamp((t-3.42)/1.5)*1.5
      pilot(x,game.floor(x,-7.49,.051,Infinity),-7.49,t<2.95?1.57:-1.57,t<1.12?.6:t>3&&t<3.93?-.71:0,0)
      if(n===295)world.fx.burst(game.player,0x55ffab,20,.85)
      return orbit([game.job.x+.09,1.53,-7.71],.29-.48*u,2.06-.41*u,1.63+.31*u,45)
    }],
    keep(45.75,'ring',90),keep(48,'probe',90),
    [50.25,'fiber',()=>stage(5,'route',3),(u,t,n)=>{
      const p=game.relay.points[2],end=game.relay.points[3]
      const k=smooth(clamp(u*1.19)),x=mix(p.x,end.x,k),z=mix(p.z,end.z,k),y=mix(p.y,end.y,k)+1.66*sin(PI*k)
      pilot(x,y,z,.03,.13,k<1?3.2:0)
      game.relay.progress=clamp((u-.81)*6)
      if(n===238)world.fx.burst(end,0x55ffab,25,1.31)
      return orbit([x,y-.12,z-.36],1.37-1.79*u,2.49+1.2*sin(u*PI),1.3+u*.52,46)
    }],
    [54.75,'blackout',()=>stage(1,'restart',0),(u,t,n)=>{
      const x=-1.52+3.04*clamp((t-.56)/2.38)
      const y=game.floor(x,3.55,.051,Infinity)
      pilot(x,y,3.55,1.57,t>.56&&t<2.94?1.28:0,0)
      game.field.phase=Number(t>.39)+Number(t>3.01)
      if(n===24||n===181)world.fx.burst(game.player,0x65e7ff,18,1.02)
      return orbit([x,1.63,3.55],.49-.85*u,1.08+.9*sin(u*PI),.93+.38*sin(u*PI),46)
    }],
    keep(58.5,'surge',90),keep(60,'rescue',90),keep(62.25,'transmit',90),
    keep(64.5,'online',90)
  ]
  function frame(f){
    if(f<180)return
    const i=edit.findLastIndex(([t])=>f>=t*60)
    const [start,name,init,draw,num]=edit[i]
    const length=((edit[i+1]?.[0]??66)-start)*60
    const n=f-start*60,u=n/(length-1)
    dt=(num??length)/length/60
    if(shot!==i){init();shot=i}
    const adj=num?u*(num-1):n
    const camera=draw(u,adj/60,Math.round(adj))
    world.render(game,1/60,f/60+3.8,camera)
    return name
  }
  return {frame,cuts:edit.map(([t,name])=>[t*60,name])}
}
