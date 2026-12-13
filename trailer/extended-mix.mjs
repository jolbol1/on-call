// Bounce the same events that play inside On Call, with an offline audio
// clock. No microphone, user audio, external synthesis service or system playback.
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { synthesizer } from '../src/sound.js'
process.chdir(dirname(fileURLToPath(import.meta.url)))
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--disable-gpu']})
try{
  const page=await browser.newPage()
  const bytes=await page.evaluate(`(async()=>{
    const synthesizer=(${synthesizer.toString()})
    // The game checks a local preference before starting the sound engine.
    const localStorage={getItem(){return '0'}}
    let seed=2227
    Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
    const ctx=new OfflineAudioContext(1,69*48000,48000)
    window.AudioContext=function(){return ctx}
    const gameAudio=synthesizer()
    const events=[
      [.108,'surge'],[1.55,'spread'],[5.32,'shock'],[10.35,'fixed'],
      [10.58,'winch'],[12.15,'cargo'],[16.97,'field'],[18.11,'winch'],[19.95,'cargo'],[21.85,'field'],
      [23.98,'field'],[27.57,'field'],[28.84,'jump'],[30.26,'field'],
      [31.52,'tap'],[32.52,'tap'],[33.52,'tap'],[36.01,'relay'],[37.91,'relay'],[39.82,'parity'],
      [41.19,'field'],[43.99,'tap'],[45.43,'fixed'],[47.21,'gate'],[49.89,'relay'],
      [50.36,'relay'],[54.19,'cargo'],[54.81,'hit'],[55.13,'field'],[57.77,'field'],
      [58.78,'boost'],[59.77,'land'],[60.84,'packet'],[64.23,'won'],[66.13,'cargo']
    ]
    const suspensions=[]
    function suspend(t,fn){suspensions.push(ctx.suspend(t).then(()=>{fn();return ctx.resume()}))}
    for(const [t,event] of events)suspend(t,()=>gameAudio.play(event))
    for(const [t,speed,spray=false,heat=false,foot=false] of [
      [0,0,false,true],[1.51,1,false,true],[2.76,3.38],[5.01,2.96],
      [6.91,.46,true,true],[10.37,0],[10.7,1.27],[12.35,3.27],[15.7,0],[18.2,2.42],[20.25,0],
      [22.41,0,false,false,true],[45.7,3.38],[48,.03],[50.38,3.38],[54.64,.18,false,false,true],
      [59.95,3.3],[62.35,0],[64.37,-1]
    ])suspend(t,()=>gameAudio.tick(speed<0?null:{mode:'running',player:{x:0,z:0,vx:speed,vz:0,vy:0},job:{fire:heat,x:1,z:1},flying:!foot,spraying:spray}))
    const buffer=await ctx.startRendering()
    await Promise.all(suspensions)
    const source=buffer.getChannelData(0)
    const samples=new Int16Array(source.length)
    for(let i=0;i<samples.length;i++)samples[i]=Math.max(-32767,Math.min(32767,Math.round(source[i]*32767)))
    const raw=new Uint8Array(samples.buffer)
    let result=''
    for(let i=0;i<raw.length;i+=16384)result+=String.fromCharCode(...raw.subarray(i,i+16384))
    return btoa(result)
  })()`)
  await writeFile('sources/extended.pcm',Buffer.from(bytes,'base64'))
}finally{await browser.close()}
const ff=(...args)=>execFileSync('ffmpeg',['-y','-loglevel','error',...args])
ff('-f','s16le','-ar','48000','-ac','1','-i','sources/extended.pcm','-af','highpass=f=36,volume=10dB','assets/extended-fx.wav')
// Use a low pass on the intro, and interrupt the rhythm during the
// blackout. Preserve the unshifted 160 bpm grid and the stereo image throughout.
const fx=`
[0:a]aresample=48000,asetpts=PTS-STARTPTS,asplit=4[intro][beat][outage][last];
[intro]atrim=start=0:end=3,asetpts=PTS-STARTPTS,lowpass=f=740,volume=-11dB,afade=t=in:d=0.10,afade=t=out:st=2.9:d=.1[a];
[beat]atrim=start=3:end=54.75,asetpts=PTS-STARTPTS,volume=-7.4dB,afade=t=in:d=.025,afade=t=out:st=51.68:d=.07[b];
[outage]atrim=start=54.75:end=58.5,asetpts=PTS-STARTPTS,lowpass=f=310,volume=-15dB,afade=t=in:d=.02,afade=t=out:st=3.69:d=.06[c];
[last]atrim=start=58.5:end=69,asetpts=PTS-STARTPTS,volume=-7dB,afade=t=in:d=.02,afade=t=out:st=9.34:d=1.15[d];
[a][b][c][d]concat=n=4:v=0:a=1[music];
[1:a]pan=stereo|c0=c0|c1=c0,volume=1.86[game];
[music][game]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.79:level=false:latency=1,apad=whole_len=3312000,atrim=duration=69[mix]`.replaceAll('d=.','d=0.')
ff('-ss','6','-i','sources/roadway.ogg','-i','assets/extended-fx.wav','-filter_complex',fx,'-map','[mix]','-ar','48000','-c:a','pcm_s24le','assets/long-sound.wav')
