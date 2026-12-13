import * as T from 'three'
import { Batch,materials,random,texture } from './materials.js'
import { banks,modules } from './simulation.js'

const silver=0xd4d8dc,edge=0xb6bec9,iron=0x4b515a,black=0x11151b,slot=0x080b10
const carbon=0x26292e,orange=0xff8305,blue=0x136ad1,gold=0xc8a15f,pcb=0x136045
const PI=Math.PI, q=PI/2
const both=[-1,1]
const bladeCount=7
export const driveHome={name:'NVMe bay 04',x:2.445,y:1.32,z:8.36}

// Sweep and pitch the blades so their edges catch light as they move. The
// span is deliberately narrower than the spacing to keep the air gaps visible.
function impellerBlade(){
  const positions=[],colors=[],indices=[]
  const shades=[0x303947,0x515d6b,0x718094,0x99a8b8].map(hex=>new T.Color(hex))
  const chords=[0,.22,.79,1]
  for(let row=0;row<=5;row++){
    const t=row/5
    for(let col=0;col<chords.length;col++){
      const u=chords[col]
      const radius=.194+t*(.413-.026*u*u)
      const theta=.42*t*t-.085*t+(u-.5)*(.51+.132*Math.sin(t*PI))
      const pitch=(u-.5)*(.074+.016*t)+.022*Math.sin(u*PI)
      positions.push(radius*Math.cos(theta),radius*Math.sin(theta),pitch)
      const shade=shades[col],ambient=.56+.44*t
      colors.push(shade.r*ambient,shade.g*ambient,shade.b*ambient)
      if(row===0||col===0)continue
      const i=row*chords.length+col,previous=i-chords.length
      indices.push(previous-1,i-1,i,previous-1,i,previous)
    }
  }
  const blade=new T.BufferGeometry()
  blade.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  blade.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  blade.setIndex(indices)
  blade.computeVertexNormals()
  return blade
}

// A folded sheet-metal edge only needs one chamfer. Share the four vertices of
// each face with its adjoining bevels and interpolate their normals across them.
function chamferedBox(){
  const cube=new T.BoxGeometry()
  const {position:p,normal:n}=cube.attributes
  const corner=Array.from({length:8},()=>[])
  for(let i=0;i<p.count;i++){
    const bits=Number(p.getX(i)>0)+2*Number(p.getY(i)>0)+4*Number(p.getZ(i)>0)
    corner[bits][n.getX(i)?0:n.getY(i)?1:2]=i
  }
  const indices=Array.from(cube.index.array)
  for(let bits=0;bits<8;bits++){
    const a=corner[bits]
    const flipped=((bits>>2)^(bits>>1)^bits)&1
    indices.push(a[0],a[flipped?1:2],a[flipped?2:1])
    for(let axis=0;axis<3;axis++){
      if(bits&(1<<axis))continue
      const b=corner[bits|(1<<axis)]
      const i=(axis+(flipped?1:2))%3, j=(axis+(flipped?2:1))%3
      indices.push(a[i],b[i],a[j],a[j],b[i],b[j])
    }
  }
  cube.setIndex(indices)
  const cache=new Map()
  return (w,h,d,r)=>{
    const key=[w,h,d,r].join()
    if(cache.has(key))return cache.get(key)
    const g=cube.clone()
    r=Math.min(w,h,d,r*2)
    for(let i=0;i<p.count;i++)g.attributes.position.setXYZ(i,
      p.getX(i)*(n.getX(i)?w:w-r),p.getY(i)*(n.getY(i)?h:h-r),p.getZ(i)*(n.getZ(i)?d:d-r))
    cache.set(key,g)
    return g
  }
}

// Apply the same single chamfer to the chassis, drive and service rig.
export class HardwareBatch extends Batch {
  box(m,col,x,y,z,w,h,d,r=0,rx=0,ry=0,rz=0){
    if(r<.008)return super.box(m,col,x,y,z,w,h,d,0,rx,ry,rz)
    this.bevel??=chamferedBox()
    this.add(this.bevel(w,h,d,r),m,col,x,y,z,1,1,1,rx,ry,rz)
  }
}

// The two DIMMs facing the central flight path can fill the camera. These
// larger atlas tiles preserve the lettering and mould detail at that range.
const dimmTiles={24:[3,2],27:[1,3],32:[3,1],36:[2,2],38:[2,2]}
function dimmPrint(c,cell){
  const rand=random(812)
  function fill(w,h,stops){
    const shade=c.createLinearGradient(0,0,0,h)
    for(const [n,color] of stops)shade.addColorStop(n,color)
    c.fillStyle=shade
    c.fillRect(0,0,w,h)
  }
  function dot(x,y,r,color){
    c.fillStyle=color
    c.beginPath()
    c.arc(x,y,r,0,2*PI)
    c.fill()
  }
  cell(24,()=>{
    fill(960,320,[[0,'#c1c5c4'],[.05,'#eff0ea'],[.82,'#e3e4df'],[1,'#b2b7b7']])
    c.fillStyle='#162028'
    c.font='bold 65px Arial'
    c.fillText('32GB',33,84)
    c.font='bold 47px monospace'
    c.fillText('2Rx8   PC4-3200AA-R',263,80)
    c.font='bold 32px monospace'
    c.fillText('DDR4   ECC   RDIMM',37,137)
    c.fillText('288 PIN     1.2 V',533,137)
    c.fillRect(35,153,886,3)
    for(let x=37;x<649;){
      const n=2+Math.floor(rand()*6)
      c.fillRect(x,174,n,64)
      x+=n+2+Math.floor(rand()*5)
    }
    c.font='29px monospace'
    c.fillText('R6525   /   DDR4-3200    CL22',38,281)
    c.fillStyle='#274940'
    c.fillRect(681,175,239,105)
    c.fillStyle='#f3f4ef'
    c.font='bold 39px monospace'
    c.fillText('ECC REG',719,241)
  })
  cell(27,()=>{
    fill(320,480,[[0,'#41474d'],[.08,'#2d333a'],[.74,'#282e33'],[1,'#1a1d22']])
    for(let i=0;i<4900;i++){
      c.fillStyle=rand()>.5?'#f4f9ff10':'#0000001a'
      c.fillRect(rand()*320,rand()*480,2,2)
    }
    dot(49,417,19,'#41484e')
    dot(49,414,17,'#10151b')
    c.fillStyle='#848888'
    c.font='bold 36px monospace'
    c.fillText('DDR4',37,123)
    c.font='29px monospace'
    c.fillText('16Gb   x8',37,185)
    c.fillText('3200  AA',37,225)
    c.fillText('FBGA',37,265)
  })
  cell(32,()=>{
    fill(960,160,[[0,'#0b392c'],[.2,'#14634b'],[.7,'#12573d'],[1,'#051f1c']])
    for(let i=0;i<4;i++){
      const x=12+i*238
      for(let j=0;j<6;j++){
        c.strokeStyle=j%3?'#217158':'#388467'
        c.lineWidth=4
        c.beginPath()
        c.moveTo(x+12*j,160)
        c.lineTo(x+12*j,91)
        c.lineTo(x+92+12*j,13)
        c.lineTo(x+131+12*j,13)
        c.stroke()
        dot(x+103+j*21,121,8,'#bd9956')
        dot(x+103+j*21,121,4,'#102521')
      }
    }
    c.fillStyle='#e9e3c9'
    c.font='bold 40px monospace'
    c.fillText('C18',239,75)
    c.fillText('1   ▸',708,78)
  })
  cell(36,()=>{
    fill(640,320,[[0,'#737a81'],[.06,'#f5f4ee'],[.24,'#d8d9d8'],[.83,'#999da2'],[1,'#525457']])
    for(let k=0;k<4;k++){
      const x=76+129*k
      c.fillStyle='#faf9f2'
      c.fillRect(x,49,86,164)
      c.fillStyle='#636970'
      c.fillRect(x,45,86,160)
      c.fillStyle='#222833'
      c.fillRect(x+7,49,72,142)
      c.fillStyle='#8b8678'
      c.fillRect(x+33,72,23,120)
      c.fillStyle='#d3d3be'
      c.fillRect(x+33,87,23,29)
    }
    c.fillStyle='#575b60'
    c.fillRect(0,238,640,5)
    c.fillStyle='#d0d2d3'
    c.fillRect(0,245,640,6)
  })
  cell(38,()=>{
    fill(640,320,[[0,'#0c3227'],[.4,'#186a46'],[1,'#11382b']])
    for(let i=0;i<4;i++){
      const x=117+i*130
      c.lineWidth=9
      c.strokeStyle='#4f9564'
      c.beginPath()
      c.moveTo(x,282)
      c.lineTo(x,107)
      c.lineTo(x+36,73)
      c.lineTo(x+36,0)
      c.stroke()
      dot(x-30,52,18,'#cca967')
      dot(x-30,52,10,'#071c19')
    }
  })
}

// One texture for the different service tags, panel cutouts and small markings.
// Only the visible tag faces are submitted, all in the same draw.
function serviceTags(b){
  const rand=random(760)
  const sheet=b.materials.whiteLabel
  const w=320,h=160,columns=4,rows=11
  const panels=new Map()
  const tags=[
    ...Array.from({length:5},(_,i)=>['NVMe   PCIe','U.2   /   SSD    2.5"','0'+(i+1)]),
    ...Array.from({length:8},(_,i)=>['FAN   0'+(1+(i>>1))+(i%2?'B':'A'),'12V DC     +     AIRFLOW','↑']),
    ['DELL EMC','HOT PLUG   /   PSU 1','AC'],['DELL EMC','HOT PLUG   /   PSU 2','AC'],
    ['PCIe   4.0','POWEREDGE   R6525','R1'],['PCIe   4.0','POWEREDGE   R6525','R2'],
    ['DDR4   ECC','REGISTERED    DIMM','RD'],
    ['PERC','POWEREDGE   R6525','01']
  ]
  sheet.alphaTest=.4
  sheet.map=texture(w*columns,h*rows,c=>{
    function cell(id,draw){
      const [cols,lines]=dimmTiles[id]??[1,1]
      c.save()
      c.translate((id%columns)*w,Math.floor(id/columns)*h)
      c.beginPath()
      c.rect(0,0,w*cols,h*lines)
      c.clip()
      draw()
      c.restore()
    }
    tags.forEach(([title,detail,part],id)=>cell(id,()=>{
      c.fillStyle=id<5?'#202329':'#dedfda'
      c.fillRect(0,0,w,h)
      c.fillStyle=id<5?'#e7eaf3':'#222428'
      c.font='bold 26px Arial'
      c.fillText(title,17,36)
      c.font='bold 14px monospace'
      c.fillText(detail,17,59)
      c.font='bold 29px monospace'
      c.fillText(part,243,41)
      for(let x=17;x<216;){
        const n=1+rand()*3
        c.fillRect(x,72,n,36)
        x+=n+1+rand()*2
      }
      c.font='12px monospace'
      c.fillText('R6525  /  CN-0'+(4197823+id*1139),17,128)
      c.fillRect(17,139,199,2)
      for(let x=0;x<17;x++)for(let y=0;y<17;y++)if(rand()>.45)c.fillRect(231+x*4,71+y*4,4,4)
    }))
    // Punched honeycomb with a dark recess and a highlight on each rolled lip.
    cell(19,()=>{
      for(let i=0;i<10;i++)for(let j=0;j<18;j++){
        const x=10+j*17+(i%2)*8,y=13+i*15
        for(const offset of [1.7,0]){
          c.beginPath()
          for(let k=0;k<6;k++)c.lineTo(x+8.15*Math.sin(k*PI/3),y+offset+8.15*Math.cos(k*PI/3))
          c.closePath()
          c.fillStyle=offset?'#eff3ff':'#0f131a'
          c.fill()
        }
      }
    })
    cell(20,()=>{
      c.scale(2,1)
      c.translate(80,80)
      c.fillStyle='#06070a'
      c.beginPath()
      c.arc(0,0,75,0,PI*2)
      c.fill()
      c.strokeStyle='#353941'
      c.lineWidth=4
      for(let r=26;r<76;r+=12){
        c.beginPath()
        c.arc(0,0,r,0,PI*2)
        c.stroke()
      }
      c.fillStyle='#2b3039'
      for(let i=0;i<4;i++){
        c.rotate(PI/2)
        c.fillRect(-3,0,6,76)
      }
      c.beginPath()
      c.arc(0,0,19,0,PI*2)
      c.fill()
    })
    cell(21,()=>{
      c.scale(2,1)
      c.fillStyle='#333b44'
      c.font='bold 36px monospace'
      c.textAlign='center'
      c.fillText('330',80,67)
      c.fillText('6.3',80,102)
      c.beginPath()
      c.arc(80,80,74,.58,PI-.58)
      c.fill()
    })
    for(const kind of [22,23])cell(kind,()=>{
      c.fillStyle='#aeb8bb'
      c.fillRect(0,0,w,h)
      c.fillStyle=kind===22?'#af8b5b':'#28292b'
      c.fillRect(0,29,w,h-58)
    })
    dimmPrint(c,cell)
  })
  return (id,x,y,z,sx,sy,rx=-q,ry=0,target=b,tint=0xffffff)=>{
    if(!panels.has(id)){
      const component=id===22||id===23
      const [cols,lines]=dimmTiles[id]??[1,1]
      const g=component?new T.BoxGeometry(.054,.065,.132):new T.PlaneGeometry()
      const {uv,position}=g.attributes
      // The solder pads wrap around each chip. Keep the label samples inset
      // to avoid picking up the next tag when a distant mip is selected.
      const inset=id<19||id>=22?6:2
      for(let k=0;k<uv.count;k++){
        const v=component ? .5+position.getZ(k)/.132 : 1-uv.getY(k)
        uv.setXY(k,
          (id%columns+(inset+uv.getX(k)*(w*cols-2*inset))/w)/columns,
          1-(Math.floor(id/columns)+(inset+v*(h*lines-2*inset))/h)/rows)
      }
      panels.set(id,g)
    }
    target.add(panels.get(id),'whiteLabel',tint,x,y,z,sx,sy,1,rx,ry)
  }
}

function silkscreen(map){
  const canvas=map.image,c=canvas.getContext('2d')
  c.save()
  c.scale(canvas.width/12.6,canvas.height/20)
  c.translate(6.3,10)
  c.textAlign='center'
  c.font='bold .101px monospace'
  c.lineWidth=.011
  c.strokeStyle='#a7ba9e'
  c.fillStyle='#c6d0b1'
  for(const side of both){
    // Falloff under the plastic socket feet in the flight lane.
    const shade=c.createLinearGradient(side*.265,0,side*.491,0)
    shade.addColorStop(0,'rgba(1,5,8,0)')
    shade.addColorStop(.58,'rgba(1,5,8,.22)')
    shade.addColorStop(.89,'rgba(0,3,5,.61)')
    shade.addColorStop(1,'rgba(0,1,2,.92)')
    c.save()
    c.fillStyle=shade
    c.fillRect(side*.265,-3.655,side*.24,3.99)
    c.restore()
    for(const z of [.787,-3.925]){
      for(let i=0;i<16;i++){
        const x=side*(.86+i*.315)
        if(i%5===0)c.strokeRect(x-.12,z-.215,.24,.43)
        else {
          c.beginPath()
          c.arc(x,z,.129,0,PI*2)
          c.stroke()
        }
      }
    }
    for(let i=0;i<2;i++){
      const x=(i===0?1.08:5.04)*side
      const n=(i===0?1:9)
      const channel=side<0?'A':'B'
      c.fillText('DIMM '+channel+n+'–'+channel+(n+7),x,1.126)
    }
    c.fillText('CPU '+(side<0?'1':'2'),side*3.06,1.13)
    c.fillText('PSU '+(side<0?'1':'2'),side*5.04,-4.735)
    c.fillText('RISER '+(side<0?'1':'2'),side*2.51,-5.985)
    for(let i=0;i<2;i++){
      const x=side*(1.52+3.04*i)
      c.fillText('FAN 0'+(side<0?2-i:3+i),x,2.483)
      c.strokeRect(x-.475,2.353,.95,.18)
    }
  }
  c.restore()
}

// The removable drive is the lid, latch, vents and metal sled as a single
// assembly. Its origin is the pickup point in the middle of the upper face.
function driveAssembly(scene,board,label){
  const drive=new T.Group()
  drive.name=driveHome.name
  drive.position.copy(driveHome)
  scene.add(drive)
  const {steel,satin,whiteLabel}=board.materials
  const indicator=new T.MeshBasicMaterial({color:0x65ffbb,vertexColors:true,toneMapped:false})
  const b=new HardwareBatch(drive,{steel,satin,whiteLabel,indicator})
  const box=b.box.bind(b)
  // A shallow stamped body and a board visible underneath while airborne.
  box('satin',carbon,0,-.15,-.017,2.375,.215,3.063,.048)
  box('steel',silver,0,-.065,0,2.401,.049,3.101,.017)
  box('satin',pcb,0,-.259,0,2.11,.018,2.738)
  box('satin',slot,0,-.05,1.206,2.154,.03,.399)
  for(const s of both){
    box('satin',iron,s*1.136,-.254,0,.135,.049,3.038,.014)
    box('satin',edge,s*1.188,-.168,0,.029,.085,2.756,.012)
    for(let k=0;k<3;k++)box('satin',black,s*.552,-.272,k*.652-.521,.794,.016,.514)
    for(let k=0;k<8;k++)box('satin',gold,s*.41-.14+k*.04,-.274,-1.161,.021,.012,.213)
    for(const end of both)box('satin',black,s*.965,-.156,end<0?-1.532:1.50,.277,.151,.062,.015)
    box('indicator',0xffffff,0,-.148,s<0?-1.547:1.526,1.39,.04,.014)
    box('indicator',0xffffff,s*1.204,-.154,0,.018,.039,1.12)
  }
  box('satin',black,0,-.048,-1.506,2.394,.085,.141,.019)
  box('indicator',0xffffff,0,-.003,-1.507,1.169,.013,.052)
  box('indicator',0xffffff,.91,0,-1.17,.052,.04,.069)
  // Three contact shoes accept the crane tips without wedging into the
  // narrow channels between adjacent bays.
  for(let i=0;i<3;i++){
    const a=PI/2+i*2*PI/3,x=Math.cos(a),z=-Math.sin(a)
    b.cyl('satin',iron,x,.004,z,.119,.023)
    b.cyl('satin',black,x,.016,z,.085,.012)
    b.cyl('indicator',0xffffff,x,.023,z,.048,.009)
  }
  return {
    panel:box,
    screw(x,y,z,r){
      b.cyl('satin',iron,x,y+.009,z,r,.027)
      box('satin',slot,x,y+.024,z,r*1.36,.01,r*.29)
      box('satin',slot,x,y+.024,z,r*.29,.01,r*1.36)
    },
    label(){label(3,0,0,-.18,1.35,.69,-q,0,b)},
    finish(){
      b.finish(false)
      drive.children.find(mesh=>mesh.material===indicator).name='Drive indicator'
    }
  }
}

function openBay(box,screw){
  const x=driveHome.x,z=driveHome.z
  const gap=1.2225
  // Split the backing sheet rather than leaving a solid top under the drive.
  for(const side of both){
    const end=x+side*gap
    box('matte',slot,(side*6.19+end)/2,.532,8.4,6.19-side*end,1.37,3.28,.038)
    const w=6.195-side*end
    box('steel',silver,(side*6.195+end)/2,1.242,8.016,w,.072,2.62,.034)
    box('steel',silver,(side*6.195+end)/2,1.242,9.902,w,.072,.208,.034)
  }
  box('matte',slot,x,.321,8.4,2.445,.947,3.28)
  box('matte',black,x,.825,z,2.427,.077,3.222)
  box('satin',pcb,x,.868,z,2.065,.031,2.818)
  box('steel',silver,x,1.243,6.737,2.445,.07,.062)
  box('steel',silver,x,1.243,9.969,2.445,.07,.073)
  for(const side of both){
    box('nickel',iron,x+side*1.121,.934,z,.17,.194,3.085,.016)
    for(const end of both){
      box('nickel',silver,x+side*1.12,1.025,z+end*.48,.088,.018,.755)
      screw(x+side*1.12,1.009,z+end*1.302,.047)
    }
    const px=x+side*.453
    box('matte',slot,px,.932,z-1.062,.796,.09,.438,.025)
    for(let i=0;i<15;i++)box('nickel',gold,px-.321+.046*i,.988,z-1.062,.026,.031,.298)
    for(let i=0;i<3;i++){
      const pz=z-.45+i*.61
      box('satin',carbon,px,.911,pz,.683,.07,.448,.012)
      for(let k=0;k<9;k++)box('nickel',edge,px-.253+k*.062,.901,pz+.249,.03,.027,.096)
    }
  }
}

// Pressed tray between the fan wall and the drive backplane. Paint in chassis
// X/Z coordinates so the soft contact shadows follow the actual cable runs.
function serviceDeck(b,harnesses){
  const width=12.3,depth=2.19,center=5.586,front=center-depth/2
  const rand=random(8081)
  const tray=b.materials.deck=b.materials.steel.clone()
  const grain=tray.map.image
  tray.map=tray.bumpMap=texture(3072,548,(c,w,h)=>{
    // Keep the grain fine at walking distance, with longer hairline scuffs
    // across the rolling direction of the sheet.
    for(let i=0;i<6;i++)c.drawImage(grain,i*w/6,0,w/6,h)
    for(let i=0;i<3100;i++){
      c.fillStyle=rand()<.5?'#18202a16':'#ffffff40'
      c.fillRect(rand()*w,rand()*h,4+rand()**3*149,.4+rand()*.7)
    }
    c.scale(w/width,h/depth)
    c.translate(width/2,-front)
    c.lineCap=c.lineJoin='round'
    function stroke(width,color){
      c.strokeStyle=color
      c.lineWidth=width
      c.stroke()
    }
    // Shallow draw beads and countersunk cross-heads are part of the bump
    // map, keeping the walking surface a single uninterrupted steel sheet.
    for(const x of modules){
      if(x===-1.52)continue // PERC mounting footprint
      for(const side of both){
        const cx=x+side*.727
        for(const z of [4.88,5.49]){
          c.beginPath()
          c.moveTo(cx-.474,z)
          c.lineTo(cx+.474,z)
          stroke(.123,'#18243340')
          stroke(.108,'#f0f4fc')
          stroke(.096,'#788699')
          stroke(.080,'#adb6c1')
          stroke(.057,'#d6dce2')
        }
        const px=cx+side*.639
        c.save()
        c.translate(px,5.17)
        const head=c.createRadialGradient(0,0,0,0,0,.1)
        for(const [r,col] of [[0,'#b9c2cd'],[.43,'#b2becb'],[.53,'#edf2f3'],[.57,'#434f60'],
          [.65,'#2c3640'],[.72,'#909da9'],[.81,'#f1f4f5'],[1,'#8792a000']])head.addColorStop(r,col)
        c.fillStyle=head
        c.fillRect(-.1,-.1,.2,.2)
        c.rotate(rand()*q)
        c.fillStyle='#29303c'
        c.fillRect(-.035,-.009,.07,.018)
        c.fillRect(-.009,-.035,.018,.07)
        c.restore()
      }
    }
    const shade=c.createLinearGradient(0,front,0,front+depth)
    for(const [p,a] of [[0,.78],[.036,.55],[.112,.18],[.25,.02],[.54,0],[.79,.12],[.92,.49],[1,.85]]){
      shade.addColorStop(p,'rgba(9,14,23,'+a+')')
    }
    c.fillStyle=shade
    c.fillRect(-width/2,front,width,depth)
    for(const x of modules)for(const side of both){
      const cx=x+side*.727
      const dark=c.createRadialGradient(cx,4.5,0,cx,4.5,.56)
      dark.addColorStop(0,'#090e17b8')
      dark.addColorStop(1,'#090e1700')
      c.fillStyle=dark
      c.fillRect(cx-.56,front,1.12,.57)
    }
    // Layered penumbrae avoid canvas blur filters at startup. The suspended
    // bundles have wider, fainter shadows than the hard edge of the PERC.
    for(const points of harnesses){
      const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
      c.beginPath()
      for(const p of path.getPoints(36))c.lineTo(p.x+.036,p.z-.019)
      for(let i=16;i>0;i--)stroke(.072+.033*i,'rgba(14,22,32,'+(.004*(17-i))+')')
    }
    c.beginPath()
    c.rect(-2.97,4.585,2.34,2.03)
    for(const s of both){
      c.moveTo(s*6.15,front)
      c.lineTo(s*6.15,front+depth)
    }
    for(let i=20;i>0;i--)stroke(.025+.55*(i/20)**1.6,'rgba(9,12,22,'+(.0066*(21-i))+')')
  })
  tray.bumpScale=.003
  b.box('deck',0x808993,0,.183,center,width,.019,depth)
}

export function hardware(scene,glow){
  const rand=random(411)
  const b=new HardwareBatch(scene,materials())
  const label=serviceTags(b)
  silkscreen(b.materials.board.map)
  const brush=b.materials.steel.map.image
  const finish=brush.getContext('2d')
  finish.fillStyle='rgba(218,220,224,.32)'
  finish.fillRect(0,0,brush.width,brush.height)
  const box=b.box.bind(b)
  const plane=b.plane.bind(b)
  const smallCylinder=new T.CylinderGeometry(1,1,1,10)
  function cyl(m,col,x,y,z,r,h,rx=0,rz=0) {
    if(r<.10)b.add(smallCylinder,m,col,x,y,z,r,h,r,rx,0,rz)
    else b.cyl(m,col,x,y,z,r,h,rx,rz)
  }
  const rotors=[],lights=[]
  const screw=(x,y,z,r=.071,head=iron)=>{
    cyl('nickel',head,x,y+.009,z,r,.027)
    box('matte',slot,x,y+.024,z,r*1.36,.01,r*.29)
    box('matte',slot,x,y+.024,z,r*.29,.01,r*1.36)
  }
  function led(x,y,z,color=0x47ffa7,size=.034,part=null){
    const first=(b.buffers.bright?.color.length??0)/3
    box('bright',color,x,y,z,size,size*.93,size*1.46)
    lights.push({x,y,z,color,part,first,end:b.buffers.bright.color.length/3})
  }

  // Folded rails, screws and rack ears.
  box('steel',iron,0,-.06,0,12.64,.24,20,.05)
  box('matte',0x123d30,0,.115,-.15,12.32,.122,19.3)
  plane('board',0,.18,0,12.6,20)
  for(const s of both) {
    const x=s*6.26
    box('steel',edge,x,.64,0,.122,1.61,20.06,.025)
    box('nickel',silver,x,1.44,0,.14,.036,20.05,.015)
    box('steel',iron,x+s*.09,.54,0,.078,.91,19.91,.02)
    box('nickel',edge,x+s*.13,.86,-.04,.035,.085,19.83)
    box('nickel',edge,x+s*.13,.17,-.04,.035,.05,19.83)
    for(let i=0;i<14;i++){
      const z=-9+i*1.39
      cyl('satin',0x343740,x+s*.135,.56,z,.097,.026,0,q)
      cyl('nickel',silver,x+s*.152,.56,z,.065,.024,0,q)
      box('matte',iron,x+s*.164,.56,z,.016,.023,.09)
      box('matte',iron,x+s*.164,.56,z,.016,.086,.023)
      if(i%2===0)box('matte',slot,x+s*.135,.53,z+.57,.025,.15,.42,.012)
    }
    box('satin',carbon,s*6.48,.655,9.98,.63,1.64,.48,.083)
    box('matte',black,s*6.54,.66,10.229,.37,1.32,.095,.036)
    box('nickel',iron,s*6.58,.66,10.282,.22,.86,.035,.016)
    for (const y of [.17,1.16])cyl('nickel',edge,s*6.56,y,10.31,.066,.08,q)
    for(let i=0;i<3;i++)led(s*6.31,.96-i*.17,10.261,i===0?0x37baff:0x50f59f,.058)
    for(const z of [-9.7,-7,-4,-1,2,5.85,9.65])screw(x,1.46,z,.046)
    // Pressed-in guide channels and stamped tabs on the inside of the rail.
    for(const z of [-4.77,1.64,5.64]){
      box('satin',iron,x-s*.062,.96,z,.02,.155,1.42,.009)
      box('nickel',edge,x-s*.072,.91,z,.02,.048,1.42,.009)
      for(const a of both)box('nickel',silver,x-s*.078,.58,z+a*.567,.054,.376,.088,.014)
    }
  }

  // Ten front hot-swap NVMe caddies, two rows of five.
  openBay(box,screw)
  const removable=driveAssembly(scene,b,label)
  for(let j=0;j<5;j++){
    const x=(j-2)*2.445
    for(let row=0;row<2;row++){
      const y=.216+row*.675
      box('nickel',iron,x,y,10,2.405,.633,.21,.037)
      box('matte',black,x,y,10.099,2.34,.58,.12,.045)
      box('satin',0x383e46,x+.03,y,10.165,1.86,.495,.052,.018)
      box('matte',slot,x+.046,y,10.194,1.63,.366,.023,.011)
      for(let k=0;k<19;k++)box('satin',carbon,x-.725+k*.085,y,10.213,.03,.34,.027,0,0,0,-.16)
      box('nickel',0x656970,x-.01,y-.184,10.216,1.73,.03,.032)
      box('matte',carbon,x-1.009,y,10.21,.23,.497,.079,.024)
      box('satin',orange,x-1.009,y,10.26,.118,.232,.042,.02)
      for(let i=0;i<2;i++)led(x+1.057,y+.111-i*.21,10.186,i===1?0x32f594:0x98ff9f,.052)
    }
  }
  for(let i=0;i<5;i++){
    const moving=i===3
    const x=moving?0:(i-2)*2.445
    const y=moving?-1.306:0,z=moving?-driveHome.z:0
    const panel=moving?removable.panel:box
    const fasten=moving?removable.screw:screw
    const metal=moving?'satin':'nickel'
    const plate=i%2?0xc8cdd2:0xcfd4d9
    // Leave real openings between the ribs so you can look down into the bay.
    panel('steel',plate,x,y+1.28,z+8.186,2.42,.033,2.412,.013)
    panel('steel',plate,x,y+1.28,z+9.83,2.42,.033,.18,.013)
    for(let k=0;k<12;k++)panel('steel',plate,x-.825+k*.15,y+1.28,z+9.566,.064,.033,.349)
    for(const s of both) {
      panel('steel',plate,x+s*1.0765,y+1.28,z+9.566,.267,.033,.349)
      panel(metal,0xa9b0b8,x+s*.979,y+1.3,z+8.226,.066,.026,1.142,.012)
      fasten(x+s*1.051,y+1.298,z+7.22,.051)
      fasten(x+s*1.051,y+1.298,z+9.69,.05)
    }
    panel(metal,edge,x,y+1.305,z+7.27,1.6,.038,.068,.017)
    panel('satin',carbon,x+.91,y+1.305,z+7.19,.101,.021,.145,.009)
    if(moving){
      removable.label()
      removable.finish()
    }else{
      label(i,x,1.306,8.18,1.35,.69)
      led(x+.91,1.318,7.19,0x60ffa2,.045,'disk')
    }
  }

  // Backplane, power harnesses, data cables and PERC.
  const harnesses=[]
  box('satin',pcb,0,.704,6.696,12.23,1.09,.094)
  for(let i=0;i<10;i++) {
    const x=(i-4.5)*1.207
    box('matte',black,x,.62,6.55,1.08,.47,.23)
    box('nickel',gold,x,.702,6.42,.82,.05,.06)
    for(let k=0;k<9;k++)box('nickel',edge,x-.4+k*.096,1.08,6.602,.019,.13,.085)
  }
  for(const s of both){
    for(let k=0;k<6;k++){
      const x=s*(1.05+k*.173)
      const points=[[s*5.84,.31,4.02],[s*5.88,.35,5.15],[s*5.62,.39+k*.077,5.72],[s*4.74,.4+k*.067,6.08],[x,.61,6.31],[x,.73,6.66]]
      b.tube('satin',k%2?0x222936:0x101722,points,.067,18)
      if(k===2)harnesses.push(points)
    }
  }
  for(let i=0;i<5;i++) {
    const x=(i-2)*2.4
    box('matte',carbon,x,.72,6.433,.452,.33,.304,.029)
    box('satin',iron,x,.89,6.418,.264,.049,.284,.015)
    box('nickel',edge,x,.922,6.414,.149,.019,.176)
    for(let k=0;k<3;k++){
      const f=(k-1)*.083
      const points=[[x+f,.66,6.6],[x+f,.8,6.17],[x*.84+f,.72,5.72],[-.1+x*.19+f,.53,5.21],[x*.1+f,.37,4.75],[x*.04+f,.33,3.43]]
      b.tube('satin',i===1||i===3?0x3c566a:0x8cbbd5,points,.043,18)
      if(k===1)harnesses.push(points)
    }
  }
  serviceDeck(b,harnesses)
  box('satin',black,-1.8,.455,5.6,2.34,.55,2.03,.052)
  box('satin',iron,-1.8,.716,5.6,2.23,.067,1.95)
  for(let k=0;k<24;k++)box('nickel',iron,-2.82+k*.088,.815,5.61,.046,.16,1.82)
  box('satin',carbon,-1.8,.898,5.613,1.03,.024,.559,.01)
  label(18,-1.8,.913,5.613,.842,.413)
  for(const s of both) {
    box('matte',black,s*5.96,.67,5.26,.338,.842,.21,.047)
    box('nickel',edge,s*5.96,1.09,5.26,.189,.031,.187)
    for(const z of [4.78,6.29])screw(s*5.65,.199,z,.079)
  }
  for(const x of [-2.86,-.74])for(const z of [4.71,6.44])screw(x,.89,z)
  for(const s of both)for(let i=0;i<3;i++) {
    const x=5.97*s
    b.tube('satin',i===1?0x1e5060:0x1a232b,[[x,.48+i*.114,5.6],[x,.5+i*.114,2.1],[x,.56+i*.11,-3.6],[x-.5*s,.36,-5.35]],.058,10)
  }

  // Four dual-rotor fans with rolled orange release catches.
  const duct=new T.LatheGeometry([
    new T.Vector2(.685,0),new T.Vector2(.685,.094),
    new T.Vector2(.664,.117),new T.Vector2(.638,.117),
    new T.Vector2(.62,.092),new T.Vector2(.62,0)
  ],32)
  const ductBack=new T.CircleGeometry(.642,32)
  const intake=new T.LatheGeometry([
    new T.Vector2(.683,0),new T.Vector2(.669,.109),
    new T.Vector2(.625,.118),new T.Vector2(.616,0)
  ],28)
  const guards=[.354,.49].map(r=>new T.LatheGeometry([
    new T.Vector2(r+.013,0),new T.Vector2(r,.016),new T.Vector2(r-.013,0)
  ],28))
  const rivet=new T.CircleGeometry(.042,8)
  const bladeM=new T.MeshStandardMaterial({vertexColors:true,metalness:.27,roughness:.37})
  const fan=new T.InstancedMesh(impellerBlade(),bladeM,modules.length*4*bladeCount)
  fan.instanceMatrix.setUsage(T.DynamicDrawUsage)
  fan.frustumCulled=false
  scene.add(fan)
  let nFan=0
  for(const x of modules) {
    box('matte',black,x,.816,3.55,2.98,1.31,1.78,.06)
    for(const sign of both) {
      const cx=x+sign*.727
      box('satin',carbon,cx,.81,4.34,1.413,1.39,.215,.09)
      b.add(duct,'satin',0x46505e,cx,.81,4.446,1,1,1,q)
      b.add(ductBack,'bright',0x020306,cx,.81,4.45)
      rotors.push(cx)
      cyl('satin',carbon,cx,.81,4.51,.218,.137,q)
      for(const a of both)box('satin',0x343b45,cx,.81,4.58,.033,1.356,.038,0,0,0,a*PI/4)
      cyl('nickel',iron,cx,.81,4.599,.205,.031,q)
      cyl('satin',0x212933,cx,.81,4.622,.16,.024,q)
      cyl('nickel',0x8292a5,cx,.81,4.637,.057,.019,q)
      for(const side of both)for(const t of both)cyl('nickel',iron,cx+side*.585,.81+t*.56,4.47,.045,.066,q)
      for(let k=0;k<9;k++) {
        box('satin',0x242b33,cx-.525+k*.131,1.493,3.598,.076,.04,1.23)
      }
      box('satin',0x313841,cx,1.522,3.35,1.158,.027,.67,.011)
      label(5+nFan++,cx,1.542,3.34,.774,.385)
      // The approach from the DIMMs looks straight into these intakes.
      // Each thin rolled guard sits just in front of the pitched blades.
      b.add(ductBack,'bright',0x030509,cx,.81,2.655,1,1,1,0,PI)
      b.add(intake,'satin',0x47515e,cx,.81,2.654,1,1,1,-q)
      for(const guard of guards)b.add(guard,'satin',0x646d79,cx,.81,2.548,1,1,1,-q)
      for(const a of both)box('satin',0x555e68,cx,.81,2.537,.042,1.31,.023,0,0,0,a*PI/4)
      cyl('satin',carbon,cx,.81,2.582,.211,.141,q)
      cyl('nickel',0x748295,cx,.81,2.505,.12,.018,q)
      for(const s of both)for(const a of both)b.add(rivet,'nickel',edge,cx+s*.593,.81+a*.559,2.654,1,1,1,0,PI)
    }
    box('matte',orange,x,1.534,4.264,2.96,.107,.151,.051)
    for(let k=-5;k<=5;k++)box('matte',0xf36e00,x+k*.081,1.535,4.265,.034,.121,.17,.014)
    for(const s of both)box('matte',orange,x+s*1.437,1.328,4.264,.085,.463,.15,.03)
    for(const s of both)box('satin',iron,x+s*1.24,1.504,2.792,.32,.061,.14,.022)
    box('satin',carbon,x,1.496,2.91,.144,.047,.167,.018)
    led(x,1.529,2.91,0x47ffa7,.062,'fan')
  }

  // 32 ECC DIMMs with alternating socket clips and individual ICs.
  for(const center of banks)for(let j=0;j<8;j++) {
    const x=center+(j-3.5)*.149
    const clip=j%2===0?0xe3e6da:0x394048
    const facing=Math.abs(x)<.6
    box('matte',clip,x,.343,-1.66,.133,.289,3.99)
    box('matte',j%3?0x12714f:0x17533e,x,.838,-1.66,.047,.836,3.84)
    box('satin',j%2===0?0x82b58a:0x75a97a,x,1.256,-1.66,.05,.02,3.85)
    for(let k=0;k<9;k++){
      // Each pair of opposed packages shares its volume inside the DIMM.
      box('satin',facing?0x343a40:carbon,x,.876,-3.249+k*.4,.134,.513,.321,facing?.011:0)
    }
    for(const s of both) {
      box('matte',clip,x,.651,-1.66+s*1.96,.12,.62,.103)
      box('matte',clip,x,.911,-1.66+s*1.99,.125,.185,.159,.017)
      if((s===-1&&j!==0)||(s===1&&j!==7))continue
      if(facing){
        const face=(id,dx,y,z,w,h,tint)=>label(id,x+s*dx,y,z,w,h,0,s*q,b,tint)
        // Moulded socket with a recessed spring behind each contact.
        const trim=j?0x606c7d:0xdddcd6
        for(let k=0;k<10;k++){
          const z=-1.66+(k-4.5)*.392
          face(36,.0675,.345,z,.393,.274,trim)
          box('matte',clip,x+s*.074,.345,z-.195,.026,.259,.042,.01)
          box('nickel',iron,x+s*.103,.189,z,.071,.013,.092)
          plane('satin',x+s*.115,.196,z,.043,.061,-q,0,0xa59469)
        }
        box('matte',clip,x+s*.074,.23,-1.66,.035,.063,3.952,.016)
        box('satin',slot,x+s*.044,.489,-1.66,.037,.006,3.861)
        for(let k=-2;k<=2;k++)face(32,.0248,1.183,-1.66+k*.756,.757,.123)
        for(let k=0;k<9;k++){
          const z=-3.249+k*.4
          if(k<3||k>5)face(27,.068,.876,z,.302,.491)
          face(38,.0248,.554,z,.401,.131)
          for(let a=0;a<4;a++){
            const pz=z-.125+a*.079
            box('satin',0xe2b858,x+s*.029,.535,pz,.011,.091,.049)
            plane('nickel',x+s*.036,.57,pz,.043,.014,0,s*q,0xf8df94)
          }
          box('nickel',silver,x+s*.035,1.18,z,.023,.039,.125)
          box('satin',0xb08557,x+s*.037,1.18,z,.026,.041,.072)
        }
        box('matte',0xc8cbc6,x+s*.07,.884,-1.65,.006,.405,1.206)
        face(24,.0738,.885,-1.65,1.202,.401)
        continue
      }
      for(let k=0;k<9;k++) {
        const z=-3.249+k*.4
        for(let a=0;a<4;a++)box('nickel',gold,x+s*.032,.548,z-.125+a*.079,.028,.103,.045)
      }
      label(17,x+s*.069,.871,-1.6,1.3,.5,0,s*q)
    }
  }

  // EPYC sockets, nickel base plates, heat pipes and fin stacks.
  for(const s of both) {
    const cx=3.06*s
    box('satin',0x273240,cx,.34,-1.65,2.87,.273,3.55,.082)
    box('nickel',0xba7340,cx,.516,-1.65,2.578,.139,3.422,.04)
    box('steel',edge,cx,.612,-1.65,2.65,.112,3.55,.044)
    for(let i=0;i<36;i++) {
      const x=cx-1.211+i*.0692
      const short=i<4||i>31
      const d=short?2.645:3.43
      box('nickel',i%2?0x989fa7:0xadb4bb,x,1.142,-1.65,.032,.983,d)
      box('nickel',silver,x,1.636,-1.65,.034,.018,d)
    }
    for(const k of both) {
      box('steel',silver,cx,1.64,-1.65+k*1.47,2.564,.063,.157,.018)
      for(const t of both) {
        const x=cx+t*1.129,z=-1.65+k*1.49
        cyl('nickel',iron,x,1.117,z,.18,1.026)
        cyl('nickel',silver,x,1.666,z,.188,.069)
        cyl('satin',blue,x,1.724,z,.123,.091)
        screw(x,1.765,z,.083,0x4582d6)
      }
      for(let j=0;j<4;j++){
        const x=cx-.86+j*.569
        cyl('satin',0x695549,x,.938,-1.65+k*1.711,.078,.04,q)
        cyl('nickel',0xdf9060,x,.938,-1.65+k*1.716,.059,.088,q)
      }
    }
  }

  // Open board areas. Leave the silkscreen and service paths exposed.
  const sleeve=new T.CylinderGeometry(.112,.112,.304,14,1,true)
  const cap=new T.CircleGeometry(.112,14)
  const chip=(x,z,w,d)=>{
    box('matte',0x14191b,x,.238,z,w,.122,d,.015)
    box('satin',0x26292a,x,.301,z,w*.846,.012,d*.88)
    for(const s of both)for(let i=0;i<Math.floor(d/.064);i++)box('nickel',edge,x+s*w*.51,.213,z-d*.42+i*.058,.092,.04,.02)
    cyl('satin',0xd4d0bd,x-w*.332,.311,z-d*.32,.026,.02)
  }
  for(let i=0;i<2;i++){
    const z=i===0?.787:-3.925
    for(const s of both)for(let k=0;k<16;k++){
      const x=s*(.86+k*.315)
      if(k%5===0)chip(x,z,.175,.364)
      else {
        b.add(sleeve,'satin',0x292833,x,.334,z)
        b.add(cap,'nickel',silver,x,.486,z,1,1,1,-q)
        label(21,x,.489,z,.219,.219)
      }
      box('satin',iron,x,.271,z+(i===0?-.311:.311),.226,.18,.228,.02)
    }
  }
  for(let i=0;i<110;i++) {
    const x=rand()*11.55-5.775,z=i<55?1.105+rand()*1.38:-6.15+rand()*1.84
    if(Math.abs(x)>4&&z<-5)continue
    for(let j=0;j<3;j++){
      const cx=x+j*.085
      label(rand()>.4?22:23,cx,.212,z,1,1,0)
    }
  }
  for(const s of both) {
    chip(s*3.532,-5.455,.63,.65)
    chip(s*1.57,-5.8,.49,.49)
    chip(s*.492,2.103,.433,.494)
    chip(s*5.53,2.104,.474,.501)
    for(let k=0;k<4;k++) {
      led(s*(.29+k*.132),.239,-5.765,k===3?0xffae34:0x57ffb1,.051)
      led(s*(4.84+k*.132),.262,2.328,0x50ff95,.049)
    }
  }

  // Twin power modules and PCIe riser covers with blue tool-less latches.
  box('steel',edge,0,.678,-9.97,12.5,1.444,.09)
  for(const s of both){
    const cx=s*5.04
    box('satin',0x2c3139,cx,.769,-7.49,2.155,1.29,4.88,.075)
    box('steel',silver,cx,1.409,-7.49,2.16,.099,4.89,.037)
    label(19,cx,1.465,-8.92,1.94,1.235)
    label(s<0?13:14,cx,1.466,-6.91,1.43,.817)
    for(const z of [-9.71,-5.263])for(const a of both)screw(cx+.91*a,1.463,z,.055)
    box('satin',0x6f7780,cx,.792,-5.042,1.931,1.03,.044,.021)
    label(19,cx,.79,-5.015,1.825,.953,0)
    for(const side of both)box('nickel',iron,cx,.79+side*.527,-5.023,1.906,.048,.066,.016)
    box('satin',blue,cx,1.487,-5.696,.571,.079,.297,.031)
    for(let k=0;k<6;k++)box('satin',0x378ee3,cx-.195+k*.078,1.534,-5.697,.025,.019,.24)
    for(const a of both)led(cx+a*.67,1.49,-5.471,0x66ffab,.065,'psu')
    const x=1.94*s
    box('satin',iron,x,.709,-8.12,3.78,1.176,3.64,.049)
    box('steel',edge,x,1.294,-8.12,3.782,.089,3.636,.034)
    box('matte',slot,x,.739,-6.295,3.56,.855,.034)
    for(let k=0;k<3;k++){
      const y=.41+k*.327
      box('nickel',iron,x,y,-6.264,3.563,.079,.13)
      box('satin',pcb,x-s*.377,y+.106,-6.241,2.464,.044,.132)
      for(const a of both)box('satin',carbon,x-s*.377+a*.615,y+.181,-6.238,.874,.125,.084)
      for(let i=0;i<6;i++)led(x+s*(1.45-.133*i),y+.12,-6.234,i%2===0?0x52ff92:0xffbf34,.036,'nic')
    }
    for(let k=0;k<7;k++)box('matte',0x2a3035,x+s*1.45,1.345,-7.65-k*.235,.342,.014,.112)
    for(const z of [-6.509,-9.719]){
      for(const a of both)screw(x+1.632*a,1.343,z)
      box('nickel',silver,x,1.343,z,2.69,.039,.064,.016)
    }
    label(s<0?15:16,x-s*.62,1.344,-8.59,1.455,.733)
    label(19,x+s*.525,1.344,-8.81,.675,.434)
    box('satin',blue,x+s*.644,1.41,-7.01,.501,.134,.491,.041)
    for(let k=0;k<5;k++)box('satin',0x418ceb,x+s*.644,1.48,-7.172+k*.082,.421,.035,.031)
    for(const a of both){
      const px=x+a*.66
      box('nickel',edge,px,.73,-10.061,1.19,.697,.258,.059)
      box('matte',slot,px,.73,-10.206,.869,.456,.076)
      led(px+.481,.854,-10.214)
      led(px+.481,.638,-10.214,0xffac25)
    }
    const outlet=cx+s*.528
    box('steel',edge,cx,.735,-10.058,2.094,1.346,.124,.032)
    label(20,cx-s*.47,.72,-10.124,1.055,1.055,0,PI)
    box('matte',black,outlet,.715,-10.245,.898,.696,.744,.078)
    box('matte',0x333840,outlet,1.218,-10.151,.798,.156,.12,.039)
    led(outlet,1.218,-10.224,0x4affe1,.079)
    for(let i=0;i<6;i++)cyl('matte',carbon,outlet,.715,-10.61-i*.095,.256-i*.015,.061,q)
    b.tube('matte',0x252a33,[[outlet,.715,-10.56],[outlet,.715,-11.59],[outlet+.18*s,.527,-13.314],[cx+s*.84,.175,-15.28],[cx+s*2,-.135,-23],[cx+s*4,-.38,-39]],.142,30)
    box('satin',0x1b252d,x-.66*s,.74,-10.338,.604,.431,.535,.035)
    b.tube('satin',0x375672,[[x-.66*s,.74,-10.52],[x-.66*s,.742,-11.65],[x-s*.82,.52,-13.86],[x-s*1.15,.135,-16.6],[x+s*1.74,-.31,-24.6],[x+s*2,-.44,-39]],.079,48)
  }
  b.finish()
  const shine=new T.PointsMaterial({map:glow,transparent:true,depthWrite:false,blending:T.AdditiveBlending,size:.84,vertexColors:true})
  const lg=new T.BufferGeometry()
  const coords=[],colors=[]
  for(const {x,y,z,color} of lights){
    coords.push(x,y+.019,z+.028)
    colors.push(...new T.Color(color).toArray())
  }
  lg.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  lg.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const leds=new T.Points(lg,shine)
  scene.add(leds)
  const matrix=new T.Matrix4(),reverse=new T.Matrix4().makeRotationY(PI)
  const angles=rotors.map((x,i)=>i*1.73)
  const speeds=rotors.map(()=>1)
  const baseColors=lights.map(l=>new T.Color(l.color))
  const lamps=scene.children.find(o=>o.material===b.materials.bright).geometry.attributes.color
  const fault=new T.Color(0xff6121)
  let previousJob=null,previousPower=2
  return (dt,time,job,game)=>{
    // The two independent supply rails feed the left and right halves.
    const power=job?.type==='restart' ? game?.field?.phase??0 : 2
    for(let i=0;i<rotors.length;i++) {
      const stalled=job?.type==='fan'&&Math.abs(job.x-rotors[i])<1
      const target=power>=(rotors[i]<0?1:2)?1:0
      // Integrate drag through the whole frame. The powered motor picks up
      // faster than a disconnected impeller coasts down on its bearings.
      const rate=target?4.9:2.24+.08*i
      const delta=(target-speeds[i])*(1-Math.exp(-rate*dt))
      if(stalled)speeds[i]=0
      else{
        angles[i]+=(dt*target-delta/rate)*(6.2+i*.225)
        speeds[i]+=delta
        if(Math.abs(speeds[i]-target)<.003)speeds[i]=target
      }
      for(let k=0;k<bladeCount;k++){
        matrix.makeRotationZ(angles[i]+k*PI*2/bladeCount)
        matrix.setPosition(rotors[i],.81,4.511)
        fan.setMatrixAt(i*bladeCount+k,matrix)
        matrix.multiply(reverse).setPosition(rotors[i],.81,2.604)
        fan.setMatrixAt((rotors.length+i)*bladeCount+k,matrix)
      }
    }
    fan.instanceMatrix.needsUpdate=true
    const changed=previousJob!==job||power!==previousPower
    for(let i=0;i<lights.length;i++){
      const led=lights[i]
      const failed=job&&led.part===job.type&&Math.abs(job.x-led.x)<1.5
      const powered=power>=(led.x<0?1:2)
      const blink=Math.sin(i*147+time*(i%6+3))>.46 ? .21 : 1
      const intensity=!powered ? 0 : failed ? 1.4+Math.sin(time*9) : blink
      const c=failed?fault:baseColors[i]
      if(changed){
        const gain=powered ? 1 : .006
        for(let v=led.first;v<led.end;v++)lamps.setXYZ(v,c.r*gain,c.g*gain,c.b*gain)
      }
      lg.attributes.color.setXYZ(i,c.r*intensity,c.g*intensity,c.b*intensity)
    }
    if(changed)lamps.needsUpdate=true
    previousJob=job
    previousPower=power
    lg.attributes.color.needsUpdate=true
  }
}
