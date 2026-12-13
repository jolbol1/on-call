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
    const ctx=new OfflineAudioContext(1,42*48000,48000)
    window.AudioContext=function(){return ctx}
    const gameAudio=synthesizer()
    const events=[
      [.108,'surge'],[1.55,'spread'],[4.993,'shock'],[8.165,'fixed'],
      [8.46,'surge'],[9.057,'winch'],[10.88,'cargo'],[13.55,'field'],[14.49,'winch'],[16.55,'cargo'],[18.153,'field'],[20.79,'field'],
      [21.197,'jump'],[21.851,'field'],[22.52,'tap'],[23.27,'tap'],[24.02,'tap'],[26.623,'parity'],
      [27.98,'gate'],[29.81,'relay'],[30.22,'relay'],
      [31.56,'hit'],[32.21,'field'],[33.298,'boost'],[34.29,'land'],
      [35.08,'packet'],[37.365,'won'],[39.026,'cargo']
    ]
    const suspensions=[]
    function suspend(t,fn){suspensions.push(ctx.suspend(t).then(()=>{fn();return ctx.resume()}))}
    for(const [t,event] of events)suspend(t,()=>gameAudio.play(event))
    for(const [t,speed,spray=false,heat=false,foot=false] of [
      [0,0,false,true],[1.51,1,false,true],[2.76,3.38],[4.55,2.96],
      [6.075,.46,true,true],[8.19,0],[9.14,1.27],[10.9,3.27],
      [12.704,0],[15.28,2.42],[17.18,0,false,false,true],
      [26.75,3.38],[28.52,.02],[29.98,3.38],[31.37,0,false,false,true],
      [32.27,1.34,false,false,true],[34.41,3.2],[36.01,.12],[37.47,0],[38.8,-1]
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
  await writeFile('sources/foley.pcm',Buffer.from(bytes,'base64'))
}finally{await browser.close()}
const ff=(...args)=>execFileSync('ffmpeg',['-y','-loglevel','error',...args])
ff('-f','s16le','-ar','48000','-ac','1','-i','sources/foley.pcm','-af','highpass=f=36,volume=10dB','assets/game-fx.wav')
// Use a low pass on the intro, and interrupt the rhythm during the
// blackout. Preserve the unshifted 160 bpm grid and the stereo image throughout.
const fx=`
[0:a]aresample=48000,asetpts=PTS-STARTPTS,asplit=4[intro][beat][outage][last];
[intro]atrim=start=0:end=3,asetpts=PTS-STARTPTS,lowpass=f=740,volume=-11dB,afade=t=in:d=0.10,afade=t=out:st=2.9:d=.1[a];
[beat]atrim=start=3:end=31.5,asetpts=PTS-STARTPTS,volume=-7.4dB,afade=t=in:d=.025,afade=t=out:st=28.43:d=.07[b];
[outage]atrim=start=31.5:end=33,asetpts=PTS-STARTPTS,lowpass=f=310,volume=-15dB,afade=t=in:d=.02,afade=t=out:st=1.44:d=.06[c];
[last]atrim=start=33:end=42,asetpts=PTS-STARTPTS,volume=-7dB,afade=t=in:d=.02,afade=t=out:st=7.84:d=1.15[d];
[a][b][c][d]concat=n=4:v=0:a=1[music];
[1:a]pan=stereo|c0=c0|c1=c0,volume=1.86[game];
[music][game]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.79:level=false:latency=1,apad=whole_len=2016000,atrim=duration=42[mix]`.replaceAll('d=.','d=0.')
ff('-ss','6','-i','sources/roadway.ogg','-i','assets/game-fx.wav','-filter_complex',fx,'-map','[mix]','-ar','48000','-c:a','pcm_s24le','assets/soundtrack.wav')
