import * as T from 'three'
import { Batch } from './materials.js'

const turn = Math.PI * 2
const sides = [-1, 1]
const light = options => new T.MeshBasicMaterial({ toneMapped: false, ...options })

// Model a luminous pipe, not a flat decal. Its inner radius stays at 0.92
// as the highlights orbit the bore, matching the flight clearance.
function coolingLoop() {
  const geometry = new T.TorusGeometry(1, .08, 16, 120)
  const uv = geometry.attributes.uv
  const colors = new Float32Array(uv.count * 3)
  const edge = new T.Color(0x0959ec), tube = new T.Color(0x0cdafa)
  const core = new T.Color(0xaefaff), pulse = new T.Color(0xf5ffff)
  const color = new T.Color()
  for (let i = 0; i < uv.count; i++) {
    const face = Math.abs(Math.sin(uv.getY(i) * turn))
    const wave = Math.max(0, Math.cos(uv.getX(i) * turn * 3)) ** 12
    color.copy(edge).lerp(tube, face ** 1.4).lerp(core, face ** 16)
      .lerp(pulse, wave * (.18 + face * .8))
    color.toArray(colors, i * 3)
  }
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
  const loop = new T.Mesh(geometry, light({ vertexColors: true }))
  loop.scale.z = 1.26
  return loop
}

// Four ceramic bridge clamps with lit inlays on both faces.
function collars(parent) {
  const b = new Batch(parent, {
    shell: new T.MeshStandardMaterial({ vertexColors: true, roughness: .34, metalness: .46 }),
    lit: light({ vertexColors: true })
  })
  for (let i = 0; i < 4; i++) {
    const a = (i + .5) * turn / 4
    const c = Math.cos(a), s = Math.sin(a)
    function block(finish, color, r, offset, z, w, h, d, bevel) {
      b.box(finish, color, c*r-s*offset, s*r+c*offset, z, w, h, d, bevel, 0, 0, a)
    }
    block('shell', 0x1f304a, 1.016, 0, 0, .193, .294, .244, .038)
    block('shell', 0xdbe7f5, 1.076, 0, 0, .125, .177, .259, .024)
    block('lit', 0x42deff, 1.14, 0, 0, .016, .042, .166, .005)
    for (const sign of sides) {
      block('shell', 0x4d6c88, 1.013, sign*.12, 0, .158, .025, .251, .01)
      block('lit', 0x61f4ff, .979, 0, sign*.127, .028, .125, .012, .004)
    }
  }
  b.finish(false)
}

function bloom(map) {
  const positions = []
  for (let i = 0; i < 68; i++) {
    const a = i * turn / 68
    positions.push(Math.cos(a), Math.sin(a), 0)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  return new T.Points(geometry, new T.PointsMaterial({
    map, color: 0x179fff, transparent: true, toneMapped: false,
    size: 1.28, depthWrite: false, blending: T.AdditiveBlending
  }))
}

// Tangentially staggered streamlines make the flight axis readable when the
// ring is seen edge-on. The local +Z side faces the previous waypoint.
function flow(parent) {
  const count = 18
  const shape = new T.ConeGeometry(.024,.145,5).rotateX(-Math.PI/2)
  const stream = new T.InstancedMesh(shape, light({
    transparent: true, color: 0x93f5ff, opacity: .89, depthWrite: false
  }), count)
  stream.frustumCulled = false
  parent.add(stream)
  const matrix = new T.Matrix4()
  return time => {
    for (let i=0; i<count; i++) {
      const phase = (time * .85 + (i % 3) / 3) % 1
      const a = i * turn / count + time * .354
      const strength = Math.sin(Math.PI * phase)
      const radius = .869 - .097 * strength
      matrix.makeScale(strength, strength, strength * 1.19)
      matrix.setPosition(radius * Math.cos(a), radius * Math.sin(a), .93 - 1.86 * phase)
      stream.setMatrixAt(i, matrix)
    }
    stream.instanceMatrix.needsUpdate = true
  }
}

function place(mesh, gate) {
  mesh.position.set(gate.x, gate.y, gate.z)
  mesh.rotation.y = gate.yaw
}

export function coolantGates(scene, glow) {
  const current = new T.Group()
  const loop = coolingLoop()
  const halo = bloom(glow)
  current.add(loop, halo)
  collars(current)
  const animateFlow = flow(current)

  // The next hoop remains a thin silhouette. Passed hoops shed a brief
  // expanding ring, leaving no obstacle behind the ship.
  const outline = new T.TorusGeometry(1, .029, 8, 80)
  const preview = new T.Mesh(outline, light({
    color: 0x68d4ff, transparent: true, opacity: .34, depthWrite: false
  }))
  preview.scale.z = 2.56
  const wake = new T.Mesh(outline, light({
    color: 0x6bffe0, transparent: true, depthWrite: false
  }))
  current.visible = preview.visible = wake.visible = false
  scene.add(current, preview, wake)
  let lastRoute, previous, previousIndex = -1, age = 1
  return {
    tick(game, dt, time) {
      const index = game.gateIndex
      const gate = !game.grace && game.gate
      const next = gate && game.route[index+1]
      if (game.route !== lastRoute) {
        lastRoute = game.route
        age = 1
      } else if (previous && index > previousIndex) {
        place(wake, previous)
        age = 0
      }
      previous = gate
      previousIndex = index
      current.visible = !!gate
      preview.visible = !!next
      if (next) place(preview, next)
      if (gate) {
        place(current, gate)
        loop.rotation.z = time * 1.12
        halo.material.opacity = .31 + .08 * Math.cos(time * 4.8)
        animateFlow(time)
      }
      age += dt / .42
      wake.visible = age < 1
      if (wake.visible) {
        wake.scale.setScalar(1 + .58 * age)
        wake.material.opacity = (1-age) ** 2
      }
    }
  }
}
