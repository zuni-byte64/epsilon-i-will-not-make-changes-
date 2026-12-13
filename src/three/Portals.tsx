import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { NOISE } from './noise.glsl'
import { sceneBus } from './bus'

const portalFrag = /* glsl */ `
  ${NOISE}
  uniform float uTime; uniform float uEnergy;
  uniform vec3 uA; uniform vec3 uB; uniform vec3 uC;
  varying vec2 vUv;
  void main(){
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float ang = atan(p.y, p.x);
    float swirl = ang + r * (5.0 + uEnergy * 3.0) - uTime * (0.35 + uEnergy * 0.6);
    float n = fbm(vec2(cos(swirl), sin(swirl)) * (1.5 + r * 2.5) + uTime * 0.05);
    float rim = smoothstep(0.78, 0.97, r) * smoothstep(1.0, 0.965, r);
    float core = smoothstep(1.0, 0.0, r);
    vec3 col = mix(uA, uB, smoothstep(0.3, 0.8, n));
    col = mix(col, uC, pow(rim, 2.0) * 0.9 + pow(n, 6.0) * 0.6);
    float alpha = core * n * 0.55 + rim * 0.9;
    alpha *= smoothstep(1.0, 0.94, r);
    gl_FragColor = vec4(col, alpha * (0.55 + uEnergy * 0.45));
  }
`
const portalVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`

function Portal({ position, radius, tilt, speed, palette }: { position: [number, number, number]; radius: number; tilt: [number, number, number]; speed: number; palette: [string, string, string] }) {
  const mesh = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: portalVert,
        fragmentShader: portalFrag,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: Math.random() * 10 },
          uEnergy: { value: 0 },
          uA: { value: new THREE.Color(palette[0]) },
          uB: { value: new THREE.Color(palette[1]) },
          uC: { value: new THREE.Color(palette[2]) },
        },
      }),
    [palette],
  )
  useEffect(() => () => material.dispose(), [material])
  useFrame((_, d) => {
    material.uniforms.uTime.value += d * speed
    const target = sceneBus.focus >= 0 ? 1 : 0
    material.uniforms.uEnergy.value += (target - material.uniforms.uEnergy.value) * 0.04
  })
  return (
    <mesh ref={mesh} position={position} rotation={tilt} material={material}>
      <circleGeometry args={[radius, 96]} />
    </mesh>
  )
}

/** Thin concentric orbits (solid + dashed), echoing the Epsilon identity. */
function Orbits() {
  const group = useRef<THREE.Group>(null)
  const rings = useMemo(() => {
    return [5.2, 6.6, 8.4, 10.4].map((r, i) => {
      const pts = new THREE.EllipseCurve(0, 0, r, r).getPoints(200).map((p) => new THREE.Vector3(p.x, p.y, 0))
      const g = new THREE.BufferGeometry().setFromPoints(pts)
      const dashed = i % 2 === 1
      const m = dashed
        ? new THREE.LineDashedMaterial({ color: '#7a1428', dashSize: 0.25, gapSize: 0.22, transparent: true, opacity: 0.55 })
        : new THREE.LineBasicMaterial({ color: '#7a1428', transparent: true, opacity: 0.45 })
      const line = new THREE.Line(g, m)
      if (dashed) line.computeLineDistances()
      return line
    })
  }, [])
  useEffect(() => () => rings.forEach((l) => { l.geometry.dispose(); (l.material as THREE.Material).dispose() }), [rings])
  useFrame((_, d) => {
    if (!group.current) return
    group.current.children.forEach((c, i) => (c.rotation.z += d * (i % 2 ? -0.02 : 0.012)))
  })
  return (
    <group ref={group} position={[0, 0, -6]}>
      {rings.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
    </group>
  )
}

export default function Portals({ simple }: { simple: boolean }) {
  return (
    <group>
      <Orbits />
      <Portal position={[0, 0, -7]} radius={4.6} tilt={[0, 0, 0]} speed={1} palette={['#3d0a14', '#7a1428', '#d9476a']} />
      {!simple && (
        <>
          <Portal position={[-11, 5, -16]} radius={2.4} tilt={[0.3, 0.6, 0]} speed={1.4} palette={['#22242a', '#b4561f', '#ecebe7']} />
          <Portal position={[12, -6, -20]} radius={3.2} tilt={[-0.4, -0.7, 0.2]} speed={0.8} palette={['#141519', '#7a1428', '#b4561f']} />
        </>
      )}
    </group>
  )
}
