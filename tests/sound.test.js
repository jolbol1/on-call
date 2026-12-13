import test from 'node:test'
import assert from 'node:assert/strict'
import { synthesizer } from '../src/sound.js'

function soundTest(t,storage){
  for(const [key,value] of Object.entries({window:{},localStorage:storage})){
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>{
      if(descriptor)Object.defineProperty(globalThis,key,descriptor)
      else delete globalThis[key]
    })
  }
  return synthesizer()
}

test('blocked storage allows startup and session-only mute',t=>{
  const blocked=()=>{throw new DOMException('Blocked','SecurityError')}
  const audio=soundTest(t,{getItem:blocked,setItem:blocked})
  assert.ok(audio.enabled())
  audio.toggle()
  assert.equal(audio.enabled(),false)
  audio.toggle()
  assert.ok(audio.enabled())
})

test('sound respects a saved mute preference and saves changes',t=>{
  const values=new Map([['sw-muted','1']])
  const audio=soundTest(t,{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)})
  assert.equal(audio.enabled(),false)
  audio.toggle()
  assert.ok(audio.enabled())
  assert.equal(values.get('sw-muted'),'0')
  audio.toggle()
  assert.equal(values.get('sw-muted'),'1')
})
