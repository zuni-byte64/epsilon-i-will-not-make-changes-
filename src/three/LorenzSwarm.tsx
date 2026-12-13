import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { sceneBus } from './bus'

// Lorenz system — the canonical "butterfly effect" attractor.
const SIGMA = 10
const RHO = 28
const BETA = 8 / 3
const DT = 0.0055

function step(s: Float32Array, i: number, dt: number) {
  const x = s[i], y = s[i + 1], z = s[i + 2]
  const dx = SIGMA * (y - x)
  const dy = x * (RHO - z) - y
  const dz = x * y - BETA * z
  s[i] = x + dx * dt
  s[i + 1] = y + dy * dt
  s[i + 2] = z + dz * dt
  return Math.sqrt(dx * dx + dy * dy + dz * dz)
}

const vertex = /* glsl */ `
  attribute float aSeed;
  attribute float aSpeed;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSize;
  varying float vSpeed;
  varying float vSeed;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float twinkle = 0.75 + 0.25 * sin(uTime * 3.0 + aSeed * 40.0);
    gl_PointSize = max(2.0 * uPixelRatio, uSize * uPixelRatio * (0.6 + aSeed * 0.9) * twinkle * (10.0 / -mv.z));
    vSpeed = aSpeed;
    vSeed = aSeed;
  }
`
const fragment = /* glsl */ `
  uniform vec3 uCold; uniform vec3 uWarm; uniform vec3 uHot;
  uniform float uFocus;
  varying float vSpeed; varying float vSeed;
  void main(){
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float a = smoothstep(0.5, 0.0, d);
    float t = clamp(vSpeed / 260.0, 0.0, 1.0);
    vec3 col = mix(uCold, uWarm, smoothstep(0.0, 0.55, t));
    col = mix(col, uHot, smoothstep(0.55, 1.0, t) + uFocus * 0.25 * vSeed);
    gl_FragColor = vec4(col * (0.9 + a * 0.8), a * 0.95);
  }
`

export default function LorenzSwarm({ count, reduced }: { count: number; reduced: boolean }) {
  const points = useRef<THREE.Points>(null)
  const group = useRef<THREE.Group>(null)

  // Ghost trajectory (the attractor's shape), computed once.
  const ghost = useMemo(() => {
    const s = new Float32Array([0.1, 0, 0])
    const pts: number[] = []
    for (let i = 0; i < 16000; i++) {
      step(s, 0, 0.005)
      if (i > 200) pts.push(s[0], s[1], s[2] - 25)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#5b5e68', transparent: true, opacity: 0.22 }))
  }, [])

  const { geometry, state, speed, material } = useMemo(() => {
    const state = new Float32Array(count * 3)
    const pos = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    const speed = new Float32Array(count)
    // Start particles spread along the attractor so the shape is visible at once.
    const s = new Float32Array([0.1, 0, 0])
    for (let i = 0; i < 400; i++) step(s, 0, 0.005)
    for (let p = 0; p < count; p++) {
      const skip = 3 + Math.floor(Math.random() * 12)
      for (let k = 0; k < skip; k++) step(s, 0, 0.005)
      state[p * 3] = s[0] + (Math.random() - 0.5) * 0.3
      state[p * 3 + 1] = s[1] + (Math.random() - 0.5) * 0.3
      state[p * 3 + 2] = s[2] + (Math.random() - 0.5) * 0.3
      seed[p] = Math.random()
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1).setUsage(THREE.DynamicDrawUsage))
    const material = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.max(1.25, Math.min(window.devicePixelRatio, 1.75)) },
        uSize: { value: 5.5 },
        uFocus: { value: 0 },
        uCold: { value: new THREE.Color('#7a1428') },
        uWarm: { value: new THREE.Color('#b4561f') },
        uHot: { value: new THREE.Color('#ff6f8f') },
      },
    })
    return { geometry, state, speed, material }
  }, [count])

  const write = () => {
    const pos = geometry.attributes.position.array as Float32Array
    for (let i = 0; i < state.length; i += 3) {
      pos[i] = state[i]
      pos[i + 1] = state[i + 1]
      pos[i + 2] = state[i + 2] - 25
    }
    geometry.attributes.position.needsUpdate = true
    geometry.attributes.aSpeed.needsUpdate = true
  }

  // Butterfly effect: collapse all particles into one tiny cloud and watch them diverge.
  useEffect(() => {
    const perturb = (nx: number, ny: number) => {
      const cx = nx * 12, cy = ny * 8, cz = 24 + ny * 6
      for (let i = 0; i < state.length; i += 3) {
        state[i] = cx + (Math.random() - 0.5) * 0.05
        state[i + 1] = cy + (Math.random() - 0.5) * 0.05
        state[i + 2] = cz + (Math.random() - 0.5) * 0.05
      }
      if (reduced) {
        for (let k = 0; k < 600; k++) for (let i = 0; i < state.length; i += 3) step(state, i, DT)
        write()
      }
    }
    sceneBus.perturbListeners.add(perturb)
    write()
    return () => void sceneBus.perturbListeners.delete(perturb)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, reduced])

  useEffect(() => () => {
    geometry.dispose()
    material.dispose()
    ghost.geometry.dispose()
    ;(ghost.material as THREE.Material).dispose()
  }, [geometry, material, ghost])

  useFrame((_, delta) => {
    material.uniforms.uTime.value += delta
    const target = sceneBus.focus >= 0 ? 1 : 0
    material.uniforms.uFocus.value += (target - material.uniforms.uFocus.value) * 0.05
    if (reduced) return
    // Time-based: the chaos evolves at the same speed on fast and slow devices.
    const steps = Math.min(14, Math.max(1, Math.round((Math.min(delta, 0.1) * 1.4) / DT)))
    for (let i = 0, p = 0; i < state.length; i += 3, p++) {
      let v = 0
      for (let k = 0; k < steps; k++) v = step(state, i, DT)
      speed[p] = v
    }
    write()
    if (group.current) group.current.rotation.z += delta * 0.03
  })

  return (
    <group ref={group} rotation={[-Math.PI / 2, 0, 0]} scale={0.16}>
      <primitive object={ghost} />
      <points ref={points} geometry={geometry} material={material} frustumCulled={false} />
    </group>
  )
}
