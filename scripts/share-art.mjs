// npm run artwork uses the same local Three.js and font packages as the game.
// It produces static files only. Nothing from this tool ships in the game JS.
import { build } from 'vite'
import { chromium } from 'playwright'
import { mkdir,readFile,writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const data=async(file,type)=>'data:'+type+';base64,'+(await readFile(file)).toString('base64')
const inter=await data('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2','font/woff2')
const logo=await data('public/better-stack.svg','image/svg+xml')
const icon=await data('public/favicon.svg','image/svg+xml')
const [bundle]=await build({configFile:false,logLevel:'error',build:{
  write:false,lib:{entry:'scripts/share-scene.js',formats:['iife'],name:'Art'}
}})
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--enable-gpu','--use-angle=metal']})
try{
  await mkdir('public/share',{recursive:true})
  for(const square of [false,true]){
    const viewport=square?{width:1080,height:1080}:{width:1200,height:630}
    const page=await browser.newPage({viewport})
    await page.setContent(`<!doctype html><style>
      @font-face{font-family:Inter;font-weight:100 900;src:url(${inter})}
      body{margin:0;background:#0b0c14;color:white;font-family:Inter}
      canvas,section{position:absolute;inset:0;width:100%;height:100%}
      section{background:linear-gradient(90deg,#0b0c14 0%,#0b0c14f9 15%,#0b0c14cf 30%,#0b0c1400 55%)}
      main{position:absolute;left:68px;top:50%;transform:translateY(-50%)}
      header{display:flex;align-items:center;margin-left:6px;gap:9px;color:#aab2cb;font-size:28px;font-weight:455;letter-spacing:-1.2px}
      img{width:204px;filter:brightness(0) invert(1)}
      h1{font-size:133px;line-height:1.1;letter-spacing:-.06em;margin:20px 0 16px;font-weight:450}
      p{font-size:30px;color:#acb6d2;font-weight:440;margin:0 0 0 7px;letter-spacing:-.98px}
      @media(aspect-ratio:1/1){
        section{background:linear-gradient(180deg,#0b0c14 0%,#0b0c14ee 19%,#0b0c1400 44%)}
        main{left:0;right:0;top:74px;transform:none;text-align:center}
        header{justify-content:center}
        h1{font-size:162px;margin:12px 0 8px}
        p{font-size:37px}
      }
    </style><canvas></canvas>
    <section><main><header><img src="${logo}">Cloud</header>
      <h1>On Call</h1><p>9 shifts. 72 incidents.</p></main></section>`)
    await page.addScriptTag({content:bundle.output[0].code})
    await page.evaluate(async s=>{
      await document.fonts.ready
      await document.images[0].decode()
      Art.frame(document.querySelector('canvas'),s)
    },square)
    const name='public/share/on-call'+(square?'-square':'')
    await page.screenshot({path:name+'.png'})
    await page.close()
  }

  // Multiple native sizes keep the visor and eyes crisp even at tab size.
  const page=await browser.newPage()
  await page.setContent(`<style>body{margin:0}img{display:block;width:100%}</style><img src="${icon}">`)
  const sizes=[16,32,48],header=Buffer.alloc(6+sizes.length*16),images=[]
  header.writeUInt16LE(1,2)
  header.writeUInt16LE(sizes.length,4)
  let offset=header.length
  for(const size of [...sizes,96,180,192,512]){
    const opaque=size===180
    const encoded=await page.evaluate(async s=>{
      const img=document.images[0]
      await img.decode()
      const canvas=document.createElement('canvas')
      canvas.width=canvas.height=s
      const ctx=canvas.getContext('2d')
      if(s===180){ctx.fillStyle='#5b63d3';ctx.fillRect(0,0,s,s)}
      ctx.drawImage(img,0,0,s,s)
      return canvas.toDataURL().split(',')[1]
    },size)
    const png=Buffer.from(encoded,'base64')
    if(size>=96)await writeFile('public/'+(opaque?'apple-touch-icon':'icon-'+size)+'.png',png)
    else {
      const at=6+16*images.length
      header[at]=header[at+1]=size
      header.writeUInt16LE(1,at+4)
      header.writeUInt16LE(32,at+6)
      header.writeUInt32LE(png.length,at+8)
      header.writeUInt32LE(offset,at+12)
      images.push(png)
      offset+=png.length
    }
  }
  await writeFile('public/favicon.ico',Buffer.concat([header,...images]))
}finally{await browser.close()}
