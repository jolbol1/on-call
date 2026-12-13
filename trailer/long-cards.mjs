import {chromium} from 'playwright'
import {readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {icon} from '../src/icons.js'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const cues=[
 [6.75,9.86,'water','Fan fire','Hold to spray coolant'],
 [10.5,14.9,'disk','Drive failure','Lift the failed NVMe from bay 04'],
 [15.75,20.16,'disk','Hot swap','Unload the drive and grab the spare'],
 [22.5,26.9,'nic','Network card offline','Carry the cable to the green port'],
 [28.5,31.28,'ram','Memory fault','Jump to seat the DIMM'],
 [31.5,34.46,'disk','Parity mismatch','Watch the drive lights'],
 [34.5,38.96,'disk','Rebuild the array','Step on the bays in the same order'],
 [40.5,44.9,'pulse','Power imbalance','Step off the plate at 50%'],
 [45.75,47.91,'water','CPU overheating','Fly through the coolant rings'],
 [48,50.17,'pulse','Sensor drift','Hold still to scan the probe'],
 [50.25,54.34,'nic','Fiber link down','Fly the lead to the other end'],
 [54.75,58.4,'fan','Blackout','Restart both fan banks'],
 [60,64.13,'cube','Last good copy','Collect the packets and transmit']
]
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const p=await browser.newPage({viewport:{width:780,height:186}})
 const css=(await readFile('index.html','utf8')).split('<style>')[1].split('</style>')[0]
 await p.setContent('<base href="'+new URL('./',import.meta.url)+'"><style>'+css+'body,html{width:780px;height:186px;background:transparent}.callout{left:12px;top:12px;box-shadow:none}.heading{font-size:33px}.reading{font-size:26px}.symbol{width:64px;height:64px}.symbol svg{width:39px;height:39px}.brief{padding:22px 28px 22px 22px;gap:19px}</style>')
 const font=await readFile('assets/inter.woff2','base64')
 await p.addStyleTag({content:'@font-face{font-family:Card;src:url(data:font/woff2;base64,'+font+') format("woff2");font-weight:100 900}.brief{font-family:Card}'})
 for(const [i,[from,to,symbol,title,sub]] of cues.entries()){
   await p.evaluate(async markup=>{document.body.innerHTML=markup;document.body.offsetWidth;await document.fonts.ready},'<section class="callout"><div class="brief"><div class="symbol">'+icon(symbol,40)+'</div><div><div class="heading">'+title+'</div><div class="reading">'+sub+'</div></div></div></section>')
   await p.screenshot({path:'assets/long-card-'+i+'.png',omitBackground:true})
 }
 await writeFile('assets/long-cues.json',JSON.stringify(cues))
}finally{await browser.close()}
