import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

/**
 * Each particle exists in a superposition of two positions and flickers
 * between them — a playful nod to quantum states.
 */
const vert = /* glsl */ `
  attribute vec3 aB; attribute float aSeed;
  uniform float uTime; uniform float uPixelRatio;
  varying float vAlpha; varying float vSeed;
  void main(){
    float phase = sin(uTime * (0.3 + aSeed * 0.7) + aSeed * 31.0);
    float m = smoothstep(-0.2, 0.2, phase);
    vec3 p = mix(position, aB, m);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (1.0 + aSeed * 2.2) * uPixelRatio * (18.0 / -mv.z);
    vAlpha = 0.25 + 0.75 * abs(phase);
    vSeed = aSeed;
  }
`
const frag = /* glsl */ `
  varying float vAlpha; varying float vSeed;
  void main(){
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d) * vAlpha;
    vec3 col = vSeed > 0.94 ? vec3(0.85, 0.28, 0.42) : vec3(0.78, 0.78, 0.8);
    gl_FragColor = vec4(col, a * 0.6);
  }
`

export default function QuantumFoam({ count }: { count: number }) {
  const { geometry, material } = useMemo(() => {
    const a = new Float32Array(count * 3)
    const b = new Float32Array(count * 3)
    const s = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 60, y = (Math.random() - 0.5) * 36, z = -Math.random() * 40 + 4
      a.set([x, y, z], i * 3)
      const j = 0.6 + Math.random() * 1.6
      b.set([x + (Math.random() - 0.5) * j, y + (Math.random() - 0.5) * j, z + (Math.random() - 0.5) * j], i * 3)
      s[i] = Math.random()
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(a, 3))
    geometry.setAttribute('aB', new THREE.BufferAttribute(b, 3))
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(s, 1))
    const material = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: Math.min(window.devicePixelRatio, 1.75) } },
    })
    return { geometry, material }
  }, [count])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  useFrame((_, d) => (material.uniforms.uTime.value += d))
  return <points geometry={geometry} material={material} frustumCulled={false} />
}
