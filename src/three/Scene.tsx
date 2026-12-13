import { useEffect, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import LorenzSwarm from './LorenzSwarm'
import Portals from './Portals'
import QuantumFoam from './QuantumFoam'
import { sceneBus } from './bus'

// One viewpoint per page: navigating glides the camera to a new angle.
const VIEWS: [number, number, number][] = [
  [0, 0, 0],
  [-5, 2, -2],
  [5, -1, -3],
  [-3, -3, 1],
  [4, 3, -1],
  [0, 4, -4],
  [-6, 0, 2],
]

/** Camera rig: scroll dollies through the multiverse, pointer adds parallax. */
function Rig({ reduced }: { reduced: boolean }) {
  const { camera } = useThree()
  const look = useRef(new THREE.Vector3())
  useFrame((_, d) => {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
    const p = window.scrollY / max
    const k = reduced ? 1 : 1 - Math.pow(0.02, d)
    const v = VIEWS[sceneBus.view % VIEWS.length]
    const tx = sceneBus.pointer.x * 1.4 + Math.sin(p * Math.PI * 2) * 3 + v[0]
    const ty = sceneBus.pointer.y * 0.9 + p * 2 - 0.5 + v[1]
    const tz = 15 - Math.sin(p * Math.PI) * 5 + v[2]
    camera.position.x += (tx - camera.position.x) * k
    camera.position.y += (ty - camera.position.y) * k
    camera.position.z += (tz - camera.position.z) * k
    look.current.set(Math.sin(p * Math.PI * 2) * 1.5, p * 1.5, -4)
    camera.lookAt(look.current)
  })
  return null
}

/** Drops resolution if the device can't keep up. */
function AdaptiveDpr() {
  const { setDpr } = useThree()
  const frames = useRef<number[]>([])
  const lowered = useRef(false)
  useFrame((_, d) => {
    if (lowered.current) return
    frames.current.push(d)
    if (frames.current.length >= 90) {
      const avg = frames.current.reduce((a, b) => a + b, 0) / frames.current.length
      frames.current = []
      if (avg > 1 / 40) {
        lowered.current = true
        setDpr(1)
      }
    }
  })
  return null
}

function Ready({ onReady }: { onReady?: () => void }) {
  useEffect(() => {
    const t = requestAnimationFrame(() => onReady?.())
    return () => cancelAnimationFrame(t)
  }, [onReady])
  return null
}

export default function Scene({ reduced, onReady }: { reduced: boolean; onReady?: () => void }) {
  const small = window.innerWidth < 768 || (navigator.hardwareConcurrency ?? 8) <= 4
  useEffect(() => {
    const move = (e: PointerEvent) => {
      sceneBus.pointer.x = (e.clientX / window.innerWidth) * 2 - 1
      sceneBus.pointer.y = -((e.clientY / window.innerHeight) * 2 - 1)
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => window.removeEventListener('pointermove', move)
  }, [])

  return (
    <Canvas
      dpr={[1, small ? 1.25 : 1.75]}
      frameloop={reduced ? 'demand' : 'always'}
      camera={{ position: [0, 0, 15], fov: 45, near: 0.1, far: 120 }}
      gl={{ antialias: false, alpha: true, powerPreference: 'high-performance' }}
      aria-hidden
    >
      <fog attach="fog" args={['#0b0b0e', 18, 55]} />
      <Rig reduced={reduced} />
      {!reduced && <AdaptiveDpr />}
      <QuantumFoam count={small ? 450 : 1200} />
      <Portals simple={small} />
      <LorenzSwarm count={small ? 1400 : 3600} reduced={reduced} />
      <Ready onReady={onReady} />
    </Canvas>
  )
}
