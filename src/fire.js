import * as T from 'three'
import { random } from './materials.js'

// One tile shared by the fire, smoke and coolant. GPU trilinear filtering
// interpolates four independent noise fields per lookup.
function turbulence() {
  const size = 32
  const rng = random(34719)
  const data = new Uint8Array(4 * size ** 3)
  for (let i = 0; i < data.length; i++) data[i] = rng() * 256
  const tile = new T.Data3DTexture(data, size, size, size)
  tile.wrapS = tile.wrapT = tile.wrapR = T.RepeatWrapping
  tile.minFilter = tile.magFilter = T.LinearFilter
  tile.needsUpdate = true
  return tile
}

const common = `
  uniform highp sampler3D field;
  uniform float clockTime, fuel, jet, tail, vapor;
  uniform vec3 outlet;
  vec4 flow(vec3 p) { return textureLod(field, p * (1. / 32.), 0.) - .5; }
`

// Integrate emitted light through the burning volume. The sampling origin
// is the entry face of the box. This keeps top and side views consistent.
function flame(uniforms) {
  const box = new T.BoxGeometry(1.9, 2.14, 1.9).translate(0, 1.07, 0)
  const mat = new T.ShaderMaterial({
    uniforms, depthWrite: false, transparent: true, toneMapped: false,
    vertexShader: `
      varying vec3 entry, ray;
      varying float visibility;
      void main() {
        entry = position;
        vec4 world = modelMatrix * vec4(position, 1.);
        ray = world.xyz - cameraPosition;
        // On foot the orbit camera can enter the volume. Fade before the
        // entry face clips, so the pilot stays visible at point-blank range.
        float scale = length(modelMatrix[0].xyz);
        vec3 eye = (cameraPosition - modelMatrix[3].xyz) / scale;
        vec3 gap = abs(eye - vec3(0., 1.07, 0.)) - vec3(.95, 1.07, .95);
        visibility = smoothstep(.06, .72, length(max(vec3(0.), gap)) * scale);
        gl_Position = visibility > .001 ? projectionMatrix * viewMatrix * world : vec4(2., 2., 2., 1.);
      }
    `,
    fragmentShader: common + `
      varying vec3 entry, ray;
      varying float visibility;
      void main() {
        vec3 d = normalize(ray);
        vec3 bounds = vec3(.95, 1.07, .95);
        vec3 toExit = bounds - (entry - vec3(0., 1.07, 0.)) * sign(d);
        vec3 distances = toExit / max(abs(d), vec3(.000001));
        const int samples = 32;
        float stride = min(distances.x, min(distances.y, distances.z)) / float(samples);
        float energy = 0., front = 0.;
        // Vary the first sample slightly to prevent bands at grazing angles.
        vec3 h = fract(gl_FragCoord.xyx * .1031);
        h += dot(h, h.yzx + 33.33);
        float jitter = mix(.34, .11, smoothstep(2.5, 8., length(ray)));
        float offset = .5 + jitter * (fract((h.x + h.y) * h.z) - .5);
        vec3 p = entry + d * (stride * offset);
        for (int i = 0; i < samples; i++, p += d * stride) {
          float y = p.y;
          if (dot(p.xz, p.xz) > .83 - .235 * y) continue;
          vec3 q = p * vec3(4.17, 1.96, 4.17);
          q.y -= clockTime * 2.76;
          vec4 warp = flow(q * .78 + vec3(clockTime * .19, 0., 0.));
          vec4 roll = flow(q * 2.26 + warp.xyz * 1.41);
          float detail = flow(q * 6.33 + roll.xyz * 1.25).x;
          vec2 centered = p.xz - warp.xy * (.41 + y * .22) - roll.xy * .11;
          float radius = length(centered);
          // Keep the heat source attached to the component while the flame
          // tips stretch and tear away in the rising flow.
          float width = .546 - y * .334;
          float ripple = warp.z * .57 + roll.w * .825 + detail * .31;
          float edge = width - radius + ripple * (.74 + .26 * smoothstep(.0, .6, y));
          edge = max(edge, .25 - length(p.xz) - y * .27 + .143 * roll.y);
          float hot = max(0., edge) * (1. - smoothstep(1.74, 2.11, y))
                      * (1. - smoothstep(.57, .92, length(p.xz)));
          energy += hot * smoothstep(.09, .36, hot);
          front = max(front, hot);
        }
        energy = energy * stride * 3.14 + front * front * .93;
        if (energy < .002) discard;
        vec3 color = mix(vec3(.95, .188, .014), vec3(1., .59, .05), smoothstep(.045, .32, energy));
        color = mix(color, vec3(1., .93, .42), smoothstep(.31, .81, energy));
        color = mix(color, vec3(1., .995, .88), smoothstep(.71, 1.41, energy));
        gl_FragColor = vec4(color, smoothstep(.0, .193, energy) * smoothstep(.02, .3, fuel) * visibility);
      }
    `
  })
  return new T.Mesh(box, mat)
}

// All particles use fixed seeds and GPU animation. No CPU particle updates
// or buffer uploads as the ship and nozzle move.
function sprites(count, uniforms, shader, fragmentShader, additive = false) {
  const geo = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry())
  geo.instanceCount = count
  const rng = random(count * 341)
  const seeds = new Float32Array(count * 4)
  for (let i = 0; i < seeds.length; i++) seeds[i] = rng()
  geo.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4))
  const mat = new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false,
    blending: additive ? T.AdditiveBlending : T.NormalBlending,
    vertexShader: common + `
      attribute vec4 seed;
      varying vec2 local;
      varying vec4 tint;
      ` + shader,
    fragmentShader: common + `
      varying vec2 local;
      varying vec4 tint;
      ` + fragmentShader
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  return mesh
}

function clouds(uniforms) {
  return sprites(24, uniforms, `
    varying vec3 coords;
    void main() {
      // Rising soot and flash vapor from coolant evaporating on contact.
      bool steam = gl_InstanceID >= 14;
      float age = fract(clockTime * (steam ? 1.1 : .53) * (.72 + .44 * seed.y) + seed.x);
      float azimuth = 6.283 * seed.z + sin(clockTime + seed.y) * .26;
      vec2 dir = vec2(cos(azimuth), sin(azimuth));
      float spread = (.11 + .34 * seed.w) * (steam ? 1. + age : 1.);
      vec3 p = vec3(dir.x * spread, .18, dir.y * spread);
      p.y += steam ? 1.71 * age : .55 + 3.1 * age;
      p.x += age * age * (steam ? .3 : 1.01) + .10 * sin(clockTime * 2. + seed.x * 8.);
      p.z += .22 * sin(age * 6. + seed.z) * age;
      vec4 center = modelViewMatrix * vec4(p, 1.);
      float fade = smoothstep(0., .22, age) * (1. - smoothstep(.36, 1., age));
      float overhead = abs(viewMatrix[1].z);
      float opacity = steam ? vapor * .66 : fuel * .72 * (1. - .7 * overhead);
      opacity *= smoothstep(.48, 1.65, -center.z);
      float size = (.47 + 1.17 * age) * (.8 + .52 * seed.z) * (steam ? .9 : 1.31);
      if (opacity < .001) size = 0.;
      vec3 soot = mix(vec3(.36, .18, .10), vec3(.18, .19, .22), smoothstep(.01, .43, age));
      tint = vec4(steam ? vec3(.78,.88,.96) : soot, fade * opacity);
      local = position.xy * 2.;
      coords = vec3(local * 1.63, seed.w * 23. + clockTime * .38);
      coords.xy += seed.zy * 17.;
      center.xy += position.xy * size;
      gl_Position = projectionMatrix * center;
    }
  `, `
    varying vec3 coords;
    void main() {
      float r = dot(local, local);
      if (r > 1.) discard;
      vec4 f = flow(coords);
      float noise = f.r * .95 + flow(coords * 2.74 + f.yzw * 1.65).r * .63
                                 + flow(coords * 7.7).r * .35;
      float density = smoothstep(-.09, .66, .49 - r + noise);
      float alpha = tint.a * density * (1. - smoothstep(.52, 1., r));
      gl_FragColor = vec4(tint.rgb + .075 * (noise + local.y), alpha);
    }
  `)
}

// The nozzle and splash position share an arc, including the flight time
// and drop used by the droplets.
const trajectory = `
  vec3 path(float t) {
    vec3 p = mix(outlet, vec3(0., .18, 0.), t);
    p.y += t * (1. - t) * min(1.86, .37 * length(outlet));
    return p;
  }
`

function stream(uniforms) {
  const mat = new T.ShaderMaterial({
    uniforms, transparent: true, toneMapped: false, depthWrite: false,
    side: T.DoubleSide, forceSinglePass: true,
    vertexShader: common + trajectory + `
      varying vec2 coords;
      void main() {
        float t = mix(tail, jet, uv.x);
        float width = (.042 + .085 * t + .069 * t * t) * mix(.56, 1., smoothstep(.5, 2., length(outlet)));
        vec4 center = modelViewMatrix * vec4(path(t), 1.);
        // Account for depth along the arc when viewed from behind the
        // pilot. A view-space tangent alone can flatten a foreshortened jet.
        vec3 tangent = mat3(modelViewMatrix) * (path(t + .01) - path(t - .01));
        vec2 slope = tangent.z * center.xy - center.z * tangent.xy;
        vec2 perp = normalize(vec2(-slope.y, slope.x) + vec2(.000001));
        coords = vec2(t, position.y * 2.);
        center.xy += perp * width * coords.y * smoothstep(0., .25, jet - tail);
        gl_Position = projectionMatrix * center;
      }
    `,
    fragmentShader: common + `
      varying vec2 coords;
      void main() {
        vec3 q = vec3(coords.x * 7. - clockTime * 17., coords.y * 4., clockTime * 1.6);
        vec4 r = flow(q);
        float streaks = r.r + flow(q * 2.58 + r.yzw).r * .64;
        float center = abs(coords.y + streaks * .25);
        float edge = .56 - center + .32 * streaks;
        float coverage = smoothstep(-.21, .25, edge) * (1. - smoothstep(.82, 1., coords.x + .17 * streaks));
        vec3 water = mix(vec3(.045,.59,1.), vec3(.88,1.,1.), smoothstep(.0,.67,edge));
        gl_FragColor = vec4(water, coverage * .926);
      }
    `
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1, 24, 1), mat)
  mesh.frustumCulled = false
  return mesh
}

function sparks(uniforms) {
  return sprites(182, uniforms, trajectory + `
    void main() {
      bool hot = gl_InstanceID < 48;
      bool splash = gl_InstanceID >= 126;
      float age = fract(seed.x + clockTime * (.73 + .53 * seed.w) * (hot ? .97 : (splash ? 1.96 : 4.2)));
      float phi = seed.y * 6.283;
      vec3 dir = vec3(cos(phi), 0., sin(phi));
      vec3 p, v;
      float size = .017 + .034 * seed.z;
      float fade = 1. - smoothstep(.52, 1., age);
      if (hot) {
        float dist = .25 + .72 * age * seed.z;
        p = dir * dist;
        p.y = .14 + age * (1.25 + 1.9 * seed.w);
        p.x += .55 * age * age + sin(age * 11. + phi) * .105;
        p.z += .136 * sin(age * 8. + phi);
        v = dir * .4 + vec3(.48 + cos(age * 11. + phi), 2.5, cos(age * 8. + phi));
        tint = vec4(1., .36 + seed.z * .37, .051, fade * fuel);
      } else if (splash) {
        p = dir * age * (1.22 * seed.z + .3);
        p.y = .165 + age * ((2.48 + 1.21 * seed.w) - 4.2 * age);
        v = dir + vec3(0., (2.48 + 1.21 * seed.w) - 8.4 * age, 0.);
        tint = vec4(.53, .88, 1., fade * smoothstep(.08, .2, p.y) * vapor);
      } else {
        float t = mix(tail, jet, age);
        p = path(t) + dir * (.02 + t * t * .34 * seed.z);
        v = path(t + .027) - path(t);
        tint = vec4(.36 + seed.z * .38, .89, 1., .79 * (jet - tail));
      }
      vec4 center = modelViewMatrix * vec4(p, 1.);
      tint.a *= smoothstep(.18, .72, -center.z);
      vec2 heading = normalize((mat3(modelViewMatrix) * v).xy + vec2(.000001));
      local = position.xy * 2.;
      if (tint.a < .01) size = 0.;
      center.xy += size * (local.x * vec2(heading.y, -heading.x) + local.y * heading * (hot ? 1.67 : 2.26));
      gl_Position = projectionMatrix * center;
    }
  `, `
    void main() {
      float r = dot(local, local);
      float alpha = exp(-15. * r) + .19 * exp(-3.8 * r);
      gl_FragColor = vec4(tint.rgb, tint.a * alpha);
    }
  `, true)
}

function source(scene, glow, field, secondary) {
  const uniforms = {
    field, clockTime: { value: 0 }, fuel: { value: 0 },
    jet: { value: 0 }, tail: { value: 0 }, vapor: { value: 0 }, outlet: { value: new T.Vector3() },
  }
  const plume = new T.Group()
  const smoke = clouds(uniforms)
  const flames = flame(uniforms)
  const spray = stream(uniforms)
  const flecks = sparks(uniforms)
  const halo = new T.Sprite(new T.SpriteMaterial({
    color: 0xff5706, map: glow, transparent: true, depthWrite: false,
    blending: T.AdditiveBlending, toneMapped: false,
  }))
  const haloCenter = new T.Vector3()
  let haloStrength = 0
  halo.onBeforeRender = (renderer, scene, camera) => {
    const distance = haloCenter.setFromMatrixPosition(halo.matrixWorld).distanceTo(camera.position)
    halo.material.opacity = haloStrength * T.MathUtils.smoothstep(distance, .32, 1.56)
  }
  // Smoke behind the bright flame, spray and sparks in front.
  for (const [i, part] of [smoke, flames, halo, spray, flecks].entries()) {
    part.renderOrder = 2 + i
    plume.add(part)
  }
  // A local glow on the second hot surface avoids another point light in
  // every server shader. There is no per-frame draw for an inactive fire.
  const light = secondary ? new T.Mesh(new T.PlaneGeometry(3.5,3.5), new T.MeshBasicMaterial({
    map:glow, transparent:true, toneMapped:false, depthWrite:false, blending:T.AdditiveBlending
  })) : new T.PointLight(0xff670e, 0, 4.7, 1.66)
  if (secondary) {
    light.rotation.x = -Math.PI / 2
    plume.add(light)
  } else scene.add(light)
  const warm = new T.Color(0xff670e)
  const cool = new T.Color(0x5fc6ff)
  let shift, previous, growth = 1
  plume.visible = false
  scene.add(plume)

  return {
    tick(game, dt, time, nozzle, target) {
      const job = secondary ? game.spread : game.job
      const progress = (secondary ? game.spreadProgress : game.progress) ?? 0
      const burning = job?.fire && !game.grace && progress < 1
      const spraying = burning && target === job && nozzle
      if (shift !== game || (burning && job !== previous)) {
        shift = game
        growth = secondary ? .08 : 1
        uniforms.jet.value = uniforms.tail.value = uniforms.vapor.value = 0
      }
      previous = job
      growth = Math.min(1, growth + dt * 2.8)
      const fuel = burning ? (1 - progress) * growth : 0
      if (target && !spraying) uniforms.jet.value = uniforms.tail.value = 0
      // Releasing the trigger stops the stream at the nozzle first. The
      // last droplets keep moving until they reach the hot component.
      let jet = uniforms.jet.value, tail = uniforms.tail.value
      if (spraying || jet > 0) {
        jet = Math.min(1, jet + dt * 9)
        tail = spraying ? 0 : tail + dt * 9
        if (tail >= 1) jet = tail = 0
      }
      const vapor = T.MathUtils.clamp(uniforms.vapor.value + dt * (jet > .84 ? 5.2 : -1.25), 0, 1)
      uniforms.clockTime.value = time
      uniforms.fuel.value = fuel
      uniforms.jet.value = jet
      uniforms.tail.value = tail
      uniforms.vapor.value = vapor
      plume.visible = !!burning || vapor > 0 || jet > 0
      if (!secondary) light.intensity = 0
      if (!plume.visible) return
      if (burning) plume.position.set(job.x, job.y + .053, job.z)
      if (spraying) uniforms.outlet.value.copy(nozzle).sub(plume.position)

      const flicker = 1 + .093 * Math.sin(time * 14) + .051 * Math.cos(time * 23)
      const scale = (.22 + .78 * Math.sqrt(fuel)) * (.54 + .46 * flicker)
      flames.visible = fuel > 0
      spray.visible = jet > 0
      flecks.geometry.instanceCount = jet > 0 || vapor > 0 ? 182 : 48
      smoke.geometry.instanceCount = vapor > 0 ? 24 : 14
      flames.scale.setScalar(scale)
      halo.position.y = .48 * scale
      halo.scale.set(4.5 * scale, 3.97 * scale, 1)
      haloStrength = flicker * fuel * .86
      const chilled = vapor * (1 - fuel) ** 2
      if (secondary) {
        light.material.color.copy(warm).lerp(cool, chilled)
        light.material.opacity = .93 * fuel * flicker + .44 * vapor
      } else {
        light.position.copy(plume.position)
        light.position.y += .48 * scale
        light.color.copy(warm).lerp(cool, chilled)
        light.intensity = 6.75 * fuel * flicker + .69 * vapor
      }
    }
  }
}

export function fireEffects(scene, glow) {
  const field = { value: turbulence() }
  const primary = source(scene, glow, field, false)
  const spread = source(scene, glow, field, true)
  return {
    tick(game, dt, time, nozzle) {
      const target = game.spraying ? game.sprayTarget ?? game.job : null
      primary.tick(game, dt, time, nozzle, target)
      spread.tick(game, dt, time + 6.721, nozzle, target)
    }
  }
}
