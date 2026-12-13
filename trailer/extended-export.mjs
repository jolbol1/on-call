import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const cues=JSON.parse(readFileSync('assets/long-cues.json'))
const args=['-y','-loglevel','error','-stats','-filter_complex_threads','5','-t','3','-i','../On-Call-Trailer.mp4','-i','assets/long-a.mp4','-i','assets/long-b.mp4','-ss','37.5','-i','../On-Call-Trailer.mp4','-i','assets/long-sound.wav']
let filters=[...Array.from({length:4},(_,i)=>'['+i+':v]setsar=1,setpts=PTS-STARTPTS[v'+i+']'),'[v0][v1][v2][v3]concat=n=4:v=1:a=0,fps=60[cut0]']
for(const [i,[a,b]] of cues.entries()){
  args.push('-framerate','60','-loop','1','-t',String(b-a),'-i','assets/long-card-'+i+'.png')
  filters.push('['+(i+5)+':v]format=yuva420p,fade=t=in:st=0:d=0.18:alpha=1,fade=t=out:st='+(b-a-.16)+':d=0.16:alpha=1,setpts=PTS-STARTPTS+'+a+'/TB[card'+i+']')
  filters.push('[cut'+i+'][card'+i+']overlay=x=54:y=46:eof_action=pass:repeatlast=0:enable=between(t\\,'+a+'\\,'+b+')[cut'+(i+1)+']')
}
execFileSync('ffmpeg',[...args,'-filter_complex',filters.join(';'),'-map','[cut'+cues.length+']','-map','4:a','-c:v','libx264','-preset','veryfast','-crf','17','-threads','12','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:a','aac','-b:a','224k','-movflags','+faststart','-metadata','title=On Call · Extended gameplay trailer','-metadata','comment=Music — Hot Roadway by MintoDog (CC0)','../On-Call-Extended.mp4'],{stdio:'inherit'})
