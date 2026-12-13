// The page should still start and play if the browser blocks site storage.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const url=process.argv[2]??'http://127.0.0.1:4173/'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    Object.defineProperty(window,'localStorage',{get(){
      throw new DOMException('Disabled in this context','SecurityError')
    }})
  })
  await page.goto(url,{waitUntil:'networkidle'})
  await page.waitForSelector('#loading',{state:'hidden',timeout:8000})
  assert.match(await page.title(),/^On Call/)
  await page.keyboard.press('v')
  assert.equal(await page.locator('#audio').getAttribute('aria-label'),'Enable sound')
  await page.keyboard.press('q')
  assert.equal(await page.locator('#state').innerText(),'Acknowledged')
  await page.keyboard.down('Space')
  await page.waitForTimeout(790)
  await page.keyboard.up('Space')
  assert.ok(parseInt(await page.locator('#altitude').innerText())>55)
  await page.keyboard.press('v')
  assert.equal(await page.locator('#audio').getAttribute('aria-label'),'Mute sound')
  assert.deepEqual(errors,[])
  console.log('PASS storage denied, startup, sound, acknowledge and flight')
}finally{await browser.close()}
