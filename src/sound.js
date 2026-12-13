// Short synthesized cues. No audio plays before the first input.
export function synthesizer(){
  let ctx,bus,whine,fan,hiss,pressure,engine,prop,wind,last=0
  // A blocked storage API must not prevent startup or disable the mute key.
  let muted=false
  try{muted=localStorage.getItem('sw-muted')==='1'}catch{}
  const enabled=()=>!muted
  // Allocate the device and noise source while the world loads. Only a user
  // gesture can resume them. A silent device never blocks flight controls.
  function prepare(){
    if(ctx||!window.AudioContext)return
    try{
      ctx=new AudioContext({latencyHint:'interactive'})
      bus=ctx.createGain()
      bus.gain.value=.35
      bus.connect(ctx.destination)
      const sample=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
      const data=sample.getChannelData(0)
      for(let i=0;i<data.length;i++)data[i]=2*Math.random()-1
      const noise=ctx.createBufferSource()
      noise.buffer=sample
      noise.loop=true
      function bed(frequency,kind,node){
        const filter=ctx.createBiquadFilter()
        filter.type=kind
        filter.frequency.value=frequency
        filter.Q.value=.68
        const level=ctx.createGain()
        level.gain.value=0
        node.connect(filter).connect(level).connect(bus)
        return level.gain
      }
      fan=bed(440,'lowpass',noise)
      pressure=bed(3100,'bandpass',noise)
      wind=bed(1300,'bandpass',noise)
      engine=ctx.createOscillator()
      engine.type='triangle'
      whine=bed(460,'lowpass',engine)
      prop=ctx.createOscillator()
      prop.type='sine'
      hiss=bed(1050,'lowpass',prop)
      let running=false
      ctx.onstatechange=()=>{
        if(!running&&ctx.state==='running'){
          running=true
          noise.start()
          engine.start()
          prop.start()
        }
      }
      ctx.onstatechange()
    }catch{ctx=null}
  }
  if(enabled())prepare()
  function unlock(){
    if(!enabled())return
    prepare()
    if(ctx?.state==='suspended')ctx.resume().catch(()=>{})
  }
  function tick(game){
    if(!ctx||ctx.state!=='running')return
    const now=ctx.currentTime
    if(game&&now-last<.042)return
    last=now
    const live=game?.mode==='running'
    const p=game?.player
    const throttle=p&&live?Math.min(1,Math.hypot(p.vx,p.vy*.49,p.vz)/3):0
    const fly=live&&game.flying
    const heat=live&&game.job?.fire?Math.max(0,1-Math.hypot(game.job.x-p.x,game.job.z-p.z)/5):0
    const set=(node,value)=>node.setTargetAtTime(value,now,.061)
    set(engine.frequency,71+throttle*49)
    set(prop.frequency,258+throttle*141+Math.sin(now*8)*3)
    set(whine,fly?.048+throttle*.032:0)
    set(hiss,fly?.009+throttle*.011:0)
    set(fan,live?.096+throttle*.086+heat*.25:0)
    set(wind,fly?throttle*.052:0)
    set(pressure,live&&game.spraying?.203:0)
  }
  function tone(from,to,length,type='sine',volume=.18,delay=0) {
    if(!ctx||!enabled())return
    const start=ctx.currentTime+delay
    const osc=ctx.createOscillator(),env=ctx.createGain()
    osc.type=type
    osc.frequency.setValueAtTime(from,start)
    osc.frequency.exponentialRampToValueAtTime(to,start+length)
    env.gain.setValueAtTime(.0001,start)
    env.gain.exponentialRampToValueAtTime(volume,start+.012)
    env.gain.exponentialRampToValueAtTime(.0001,start+length)
    osc.connect(env)
    env.connect(bus)
    osc.start(start)
    osc.stop(start+length+.02)
    osc.onended=()=>{osc.disconnect();env.disconnect()}
  }
  function play(name){
    if(name==='relay'||name==='parity'){
      tone(584,880,.19,'triangle',.23)
      tone(1174,1174,.26,'sine',.105,.073)
    }
    if(name==='jump')tone(230,625,.22,'triangle')
    if(name==='boost')tone(360,970,.245,'triangle')
    if(name==='land')tone(130,44,.09,'sine',.13)
    if(name==='packet'){
      tone(790,891,.21)
      tone(1286,1398,.32,'sine',.14,.065)
    }
    if(name==='surge')for(let i=0;i<2;i++)tone(383,273,.24,'triangle',.22,i*.149)
    if(name==='hit')tone(170,36,.39,'sawtooth',.19)
    if(name==='crash'||name==='bump'){
      tone(163,39,.22,'triangle',name==='crash'?.47:.24)
      tone(407,75,.089,'sawtooth',name==='crash'?.25:.117)
    }
    if(name==='shock'){
      for(let n=0;n<5;n++)tone(198+n*34,76,.081,'sawtooth',.139,n*.055)
    }
    if(name==='heat'||name==='spread')tone(360,127,.52,'triangle',.31)
    if(name==='winch'){
      tone(135,377,.69,'triangle',.282)
      tone(910,485,.19,'sine',.165,.774)
      tone(170,54,.29,'triangle',.34,.81)
    }
    if(name==='field'){
      tone(259,78,.093,'square',.14)
      tone(1300,876,.073,'sine',.18,.068)
    }
    const notes={
      cargo:[523,784],
      gate:[659,988,1318],
      contained:[587,880],
      fixed:[523,659,784,1047],
      won:[523,659,784,1047,1318,1568,2093],
      lost:[370,330,277,165],
      tap:[602,806]
    }[name]
    notes?.forEach((n,i)=>tone(n,n,.376,'sine',.16,i*.078))
  }
  return {tick,unlock,enabled,play,toggle(){
    const next=!enabled()
    muted=!next
    try{localStorage.setItem('sw-muted',muted?'1':'0')}catch{}
    if(next)unlock()
    if(bus)bus.gain.value=next?.35:0
    play('tap')
  }}
}
