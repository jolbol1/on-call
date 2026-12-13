// Verify the actual production HTML without letting game scripts populate it.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
const [label='share',base='http://127.0.0.1:4173/']=process.argv.slice(2)
const site='https://server-walk.onbetterstack.com/'
const local=url=>new URL(new URL(url,site).pathname,base).href
await mkdir('test-output',{recursive:true})
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--enable-gpu','--use-angle=metal']})
try {
  const bot=await browser.newContext({javaScriptEnabled:false,userAgent:'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)'})
  const reader=await bot.newPage()
  for(const path of ['','trailer/']){
    const res=await reader.goto(base+path)
    assert.equal(res.status(),200)
    const meta=name=>reader.locator('meta[property="'+name+'"],meta[name="'+name+'"]').getAttribute('content',{timeout:3000})
    assert.equal(await reader.locator('link[rel="canonical"]').getAttribute('href'),site+path)
    assert.equal(await meta('og:url'),site+path)
    assert.equal(await meta('twitter:card'),'summary_large_image')
    assert.equal(await meta('og:image'),await meta('twitter:image'))
    assert.match(await meta('og:title'),/^On Call/)
    assert.ok((await meta('og:description')).length>40)
    assert.ok((await meta('og:image:alt')).length>20)
    const schema=JSON.parse(await reader.locator('script[type="application/ld+json"]').textContent())
    assert.equal(schema['@type'],path?'VideoObject':'VideoGame')
    if(!path){await reader.screenshot({path:'test-output/'+label+'-fallback.png'});assert.ok(await reader.locator('#loading noscript a').isVisible())}
    const width=Number(await meta('og:image:width')),height=Number(await meta('og:image:height'))
    for(const [src,w,h] of [[await meta('og:image'),width,height],['/share/on-call-square.png',1080,1080],['/apple-touch-icon.png',180,180],['/icon-96.png',96,96],['/icon-192.png',192,192],['/icon-512.png',512,512]]){
      const img=await bot.request.get(local(src))
      assert.equal(img.status(),200)
      assert.match(img.headers()['content-type'],/image\/png/)
      const bytes=await img.body()
      assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[w,h])
    }
    console.log('Unscripted metadata and images OK',site+path)
  }
  for(const path of ['robots.txt','sitemap.xml','manifest.json','favicon.ico','favicon.svg']){
    const res=await bot.request.get(base+path)
    assert.equal(res.status(),200,path)
    assert.doesNotMatch(res.headers()['content-type'],/text\/html/,path)
  }
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[],requests=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',req=>requests.push(req.url()))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
  const shot=key=>page.screenshot({path:'test-output/'+label+'-'+key+'.png'})
  await page.goto(base+'trailer/',{waitUntil:'networkidle'})
  await shot('watch')
  await page.setViewportSize({width:390,height:844})
  await shot('phone')
  await page.setViewportSize({width:1440,height:900})
  await page.locator('button[aria-label="Play trailer"]').click({timeout:4000})
  await page.waitForFunction(()=>document.querySelector('video').currentTime>.25,null,{timeout:12000})
  const video=page.locator('video')
  const info=await video.evaluate(v=>{
    v.textTracks[0].mode='showing'
    v.currentTime=24.2
    return [v.videoWidth,v.videoHeight,Math.round(v.duration)]
  })
  assert.deepEqual(info,[1920,1080,69])
  await page.waitForFunction(()=>{const v=document.querySelector('video');return v.currentTime>24.4&&!v.seeking&&v.textTracks[0].cues?.length>10},null,{timeout:15000})
  await video.evaluate(v=>v.pause())
  await shot('watching')
  requests.length=0
  await page.locator('a.play').click()
  await page.waitForSelector('#loading',{state:'hidden',timeout:12000})
  await page.waitForTimeout(1200)
  assert.equal(await page.locator('h1').textContent(),'On Call')
  assert.ok(!requests.some(url=>url.endsWith('.mp4')||url.includes('/share/')))
  await shot('game')
  await page.keyboard.press('q')
  assert.equal(await page.locator('#state').textContent(),'Acknowledged')
  assert.deepEqual(errors,[])
  console.log('PASS player, seek, English captions, play link, game load and acknowledgement')
}finally{await browser.close()}
