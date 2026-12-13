import * as T from 'three'
import { heightAt } from './simulation.js'
import { random,texture } from './materials.js'

export function floor(scene) {
  const ground=new T.Mesh(new T.PlaneGeometry(240,240),new T.ShaderMaterial({
    vertexShader:`
    varying vec3 wp;
    void main(){
      vec4 p=modelMatrix*vec4(position,1.);
      wp=p.xyz;
      gl_Position=projectionMatrix*viewMatrix*p;
    }`,
    fragmentShader:`
    varying vec3 wp;
    float boxDistance(vec2 p,vec2 b){
      vec2 d=abs(p)-b;
      return length(max(d,0.))+min(max(d.x,d.y),0.);
    }
    void main(){
      vec2 p=wp.xz;
      vec2 uv=p*.76;
      vec2 e=fwidth(uv);
      vec2 f=abs(fract(uv+.5)-.5);
      float grid=1.-smoothstep(.04,.84,min(f.x/e.x,f.y/e.y));
      float dotMask=1.-smoothstep(.38,1.28,length(f/e));
      vec2 c=abs(fract(uv/5.+.5)-.5)*5.;
      float marks=(1.-smoothstep(.35,.96,min(c.x/e.x,c.y/e.y)))*(1.-smoothstep(.062,.084,max(c.x,c.y)));
      float light=exp(-length((p-vec2(-3.,-4.))*vec2(.082,.062)));
      float edge=boxDistance(p,vec2(6.27,10.));
      float ao=1.-.94*exp(-max(0.,edge)*1.13);
      float edgeLight=exp(-abs(edge)*.38);
      vec3 color=vec3(.002,.0027,.0068)+vec3(.015,.025,.063)*light;
      color+=edgeLight*vec3(.005,.011,.032);
      float fade=1.-smoothstep(12.,32.,length(p));
      color+=vec3(.043,.066,.128)*fade*(.055*grid+.38*dotMask+.56*marks);
      gl_FragColor=vec4(mix(color*ao,vec3(.003677,.005182,.015996),smoothstep(17.,48.,length(p))),1.);
      #include <colorspace_fragment>
    }`
  }))
  ground.rotation.x=-Math.PI/2
  ground.position.y=-.38
  scene.add(ground)
}

function aura(map,color,w,h,opacity=1) {
  const sprite=new T.Sprite(new T.SpriteMaterial({color,map,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity,toneMapped:false}))
  sprite.scale.set(w,h,1)
  return sprite
}

function packets(scene,glow) {
  const geometry=new T.BoxGeometry(.136,.136,.136)
  const outline=new T.EdgesGeometry(geometry)
  const edges=new T.LineBasicMaterial({color:0xb6faff,toneMapped:false})
  const faces=[0x06acef,0x098ce5,0x77faff,0x0376e6,0x17ddff,0x05c1ff]
  const colors=[]
  for(const face of faces)for(let i=0;i<4;i++)colors.push(...new T.Color(face).toArray())
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const mat=new T.MeshBasicMaterial({toneMapped:false,vertexColors:true})
  const collection=[]
  const halo=aura(glow,0x00bfff,.72,.72,.7)
  const shine=aura(glow,0x00caff,.73,.19,.49)
  for(let i=0;i<12;i++){
    const g=new T.Group()
    const cube=new T.Mesh(geometry,mat)
    cube.add(new T.LineSegments(outline,edges))
    const spark=halo.clone()
    spark.position.y=.02
    spark.renderOrder=1
    const contact=shine.clone()
    g.add(cube,spark,contact)
    scene.add(g)
    collection.push({g,cube,spark,contact})
  }
  return (game,t)=>{
    collection.forEach(({g,cube,spark,contact},i)=>{
      const p=game.packets[i]
      g.visible=!p.taken
      if(p.taken)return
      g.position.set(p.x,p.y+.071,p.z)
      contact.position.y=.061
      cube.position.y=spark.position.y=.578+.078*Math.sin(t*2.45+i*.83)
      cube.rotation.set(.1,t*1.48+i*.51,.312)
    })
  }
}

function warning(scene,glow) {
  const target=new T.Group()
  const material=new T.MeshBasicMaterial({color:0xff9a24,toneMapped:false})
  const pad=new T.Mesh(new T.RingGeometry(.784,.84,64),material)
  pad.rotation.x=-Math.PI/2
  const ping=new T.Mesh(new T.RingGeometry(.94,.969,64),new T.MeshBasicMaterial({color:0xffb335,transparent:true,depthWrite:false}))
  ping.rotation.x=-Math.PI/2
  const circle=new T.Mesh(new T.PlaneGeometry(3.8,3.8),new T.MeshBasicMaterial({map:glow,color:0xff5b08,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}))
  circle.rotation.x=-Math.PI/2
  const beam=new T.Mesh(new T.CylinderGeometry(.79,.79,1.22,48,1,true),new T.MeshBasicMaterial({
    map:texture(8,128,(c,w,h)=>{
      const g=c.createLinearGradient(0,0,0,h)
      g.addColorStop(0,'rgba(255,255,255,0)')
      g.addColorStop(.72,'rgba(255,255,255,.10)')
      g.addColorStop(1,'rgba(255,255,255,.64)')
      c.fillStyle=g
      c.fillRect(0,0,w,h)
    }),color:0xff8a0c,blending:T.AdditiveBlending,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false
  }))
  beam.position.y=.603
  const haze=aura(glow,0xff5a00,3.2,3,.65)
  haze.position.y=.351
  const amber=new T.PointLight(0xff6104,3.8,3.31,1.9)
  amber.position.y=.701
  target.add(pad,ping,beam,circle,haze)
  target.scale.setScalar(.67)
  scene.add(amber)
  scene.add(target)
  return (game,t)=>{
    const j=game.target
    target.visible=!!j&&!game.grace&&!j.fire&&!game.gate&&!game.relay&&!game.cargo?.busy&&(!game.field?.active||game.field.type==='nic'&&!game.field.phase)
    amber.intensity=target.visible?(game.field?.active?.18:3.4+.5*Math.sin(t*5)):0
    if(!target.visible)return
    target.scale.setScalar(game.field?.active?.222:.67)
    target.position.set(j.x,j.y+(game.field?.active?.037:.072),j.z)
    amber.position.set(j.x,j.y+.59,j.z)
    const phase=(t*.78)%1
    ping.scale.setScalar(.91+phase*.46)
    ping.material.opacity=1-phase
    beam.scale.y=.952+.157*Math.sin(t*4.7)
  }
}

function sweepLine(scene,glow) {
  const seg=144
  const verts=new T.BufferAttribute(new Float32Array((seg+1)*3),3)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',verts)
  const line=new T.Line(geo,new T.LineBasicMaterial({color:0xffc6ad,toneMapped:false}))
  const burn=new T.Points(geo,new T.PointsMaterial({map:glow,color:0xff351e,size:.84,blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false}))
  line.frustumCulled=burn.frustumCulled=false
  scene.add(line,burn)
  return game=>{
    line.visible=burn.visible=!!game.sweep
    if(!game.sweep)return
    const z=game.sweep.z
    for(let i=0;i<=seg;i++) {
      const x=-6.16+12.32*i/seg
      verts.setXYZ(i,x,heightAt(x,z)+.21,z)
    }
    verts.needsUpdate=true
  }
}

export function effects(scene,glow) {
  const updatePackets=packets(scene,glow)
  const updateTarget=warning(scene,glow)
  const updateSweep=sweepLine(scene,glow)
  const rand=random(39)
  const debris=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({toneMapped:false}),160)
  const particles=[]
  const o=new T.Object3D()
  debris.frustumCulled=false
  scene.add(debris)
  return {
    burst(pos,color,count,speed,offset=.038){
      for(let i=0;i<count&&particles.length<160;i++) {
        particles.push({x:pos.x,z:pos.z,y:pos.y+offset,vx:(rand()-.5)*speed,vz:(rand()-.5)*speed,vy:rand()*speed*.87,life:rand()*.5+.24,color:new T.Color(color)})
      }
    },
    tick(game,dt,t) {
      updatePackets(game,t)
      updateTarget(game,t)
      updateSweep(game)
      for(let i=particles.length-1;i>=0;i--){
        const p=particles[i]
        p.life-=dt
        p.vy-=dt*7
        p.x+=dt*p.vx;p.y+=dt*p.vy;p.z+=dt*p.vz
        if(p.life<=0)particles.splice(i,1)
      }
      debris.count=particles.length
      particles.forEach((p,i)=>{
        o.position.set(p.x,p.y,p.z)
        o.scale.set(.018*p.life,.119*p.life,.019*p.life)
        o.rotation.set(t*3,i,t*5)
        o.updateMatrix()
        debris.setMatrixAt(i,o.matrix)
        debris.setColorAt(i,p.color)
      })
      debris.visible=debris.count>0
      debris.instanceMatrix.needsUpdate=true
      if(debris.instanceColor)debris.instanceColor.needsUpdate=true
    }
  }
}
