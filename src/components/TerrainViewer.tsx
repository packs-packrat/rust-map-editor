import { useRef, useMemo, useEffect } from 'react'
import { Canvas, useThree, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { useMapStore } from '@/store/mapStore'
import type { TerrainHeightmap, SplatData } from '@/parser/types'

const SPLAT_COLORS: THREE.Color[] = [
  new THREE.Color(0.6, 0.4, 0.2), // Dirt - brown
  new THREE.Color(0.9, 0.9, 0.95), // Snow - white
  new THREE.Color(0.85, 0.75, 0.5), // Sand - sandy
  new THREE.Color(0.5, 0.5, 0.5), // Rock - gray
  new THREE.Color(0.3, 0.6, 0.2), // Grass - green
  new THREE.Color(0.15, 0.35, 0.1), // Forest - dark green
  new THREE.Color(0.6, 0.6, 0.55), // Stones - light gray
  new THREE.Color(0.7, 0.65, 0.6), // Gravel - pale gray
]

const MAX_DISPLAY_RESOLUTION = 513

interface TerrainMeshProps {
  terrain: TerrainHeightmap
  splat: SplatData | null
}

function TerrainMesh({ terrain, splat }: TerrainMeshProps) {
  const meshRef = useRef<THREE.Mesh>(null)
  const { resolution, heights, size } = terrain

  // Downsample if needed for performance
  const displayRes = useMemo(() => {
    return Math.min(resolution, MAX_DISPLAY_RESOLUTION)
  }, [resolution])

  const step = useMemo(() => {
    return Math.max(1, Math.floor(resolution / displayRes))
  }, [resolution, displayRes])

  // Build geometry
  const geometry = useMemo(() => {
    const actualRes = Math.floor(resolution / step)
    const verts = actualRes + 1
    const geo = new THREE.PlaneGeometry(size, size, verts - 1, verts - 1)

    const positions = geo.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(positions.count * 3)

    for (let i = 0; i < positions.count; i++) {
      const ix = i % verts
      const iz = Math.floor(i / verts)

      // Source coordinates in the heightmap
      const sx = Math.min(ix * step, resolution - 1)
      const sz = Math.min(iz * step, resolution - 1)

      // Height is indexed [z, x]
      const heightIdx = sz * resolution + sx
      const y = heights[heightIdx] || 0

      // PlaneGeometry is in XY plane with Z=0. Set Z to height.
      // After rotateX(-PI/2), Z becomes Y (up) and Y becomes -Z (depth).
      positions.setZ(i, y)

      // Vertex colors from splat
      if (splat) {
        const splatRes = splat.resolution
        const splatX = Math.min(Math.floor((sx / resolution) * splatRes), splatRes - 1)
        const splatZ = Math.min(Math.floor((sz / resolution) * splatRes), splatRes - 1)
        const splatIdx = splatZ * splatRes + splatX

        let r = 0,
          g = 0,
          b = 0
        let totalWeight = 0
        for (let c = 0; c < Math.min(splat.channels.length, 8); c++) {
          const weight = splat.channels[c][splatIdx] / 255
          if (weight > 0) {
            r += SPLAT_COLORS[c].r * weight
            g += SPLAT_COLORS[c].g * weight
            b += SPLAT_COLORS[c].b * weight
            totalWeight += weight
          }
        }
        if (totalWeight > 0) {
          colors[i * 3] = r / totalWeight
          colors[i * 3 + 1] = g / totalWeight
          colors[i * 3 + 2] = b / totalWeight
        } else {
          // Default: grass-like
          colors[i * 3] = 0.3
          colors[i * 3 + 1] = 0.5
          colors[i * 3 + 2] = 0.2
        }
      } else {
        // No splat: color by height
        const t = Math.max(0, Math.min(1, (y + 200) / 700))
        colors[i * 3] = 0.2 + t * 0.3
        colors[i * 3 + 1] = 0.4 + t * 0.3
        colors[i * 3 + 2] = 0.15 + t * 0.2
      }
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    geo.rotateX(-Math.PI / 2)

    return geo
  }, [resolution, heights, size, step, splat])

  const showWireframe = useMapStore((s) => s.showWireframe)

  return (
    <mesh ref={meshRef} geometry={geometry} receiveShadow castShadow>
      <meshStandardMaterial
        vertexColors
        wireframe={showWireframe}
        roughness={0.9}
        metalness={0.0}
        side={THREE.DoubleSide}
      />
    </mesh>
  )
}

function WaterPlane({ size }: { size: number }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
      <planeGeometry args={[size, size]} />
      <meshStandardMaterial
        color={new THREE.Color(0.1, 0.3, 0.6)}
        transparent
        opacity={0.5}
        roughness={0.1}
        metalness={0.3}
      />
    </mesh>
  )
}

function PrefabMarker() {
  const selectedPrefab = useMapStore((s) => s.selectedPrefab)
  const ref = useRef<THREE.Group>(null)

  useFrame(() => {
    if (ref.current && selectedPrefab) {
      // Smoothly move marker to prefab position
      ref.current.position.lerp(
        new THREE.Vector3(selectedPrefab.position.x, selectedPrefab.position.y + 20, selectedPrefab.position.z),
        0.1
      )
    }
  })

  if (!selectedPrefab) return null

  return (
    <group ref={ref} position={[selectedPrefab.position.x, selectedPrefab.position.y + 20, selectedPrefab.position.z]}>
      {/* Pin shaft */}
      <mesh position={[0, 5, 0]}>
        <cylinderGeometry args={[0.5, 0.5, 10]} />
        <meshStandardMaterial color={new THREE.Color(1, 0.3, 0.1)} emissive={new THREE.Color(1, 0.3, 0.1)} emissiveIntensity={0.5} />
      </mesh>
      {/* Pin head */}
      <mesh position={[0, 10, 0]}>
        <sphereGeometry args={[2, 16, 16]} />
        <meshStandardMaterial color={new THREE.Color(1, 0.3, 0.1)} emissive={new THREE.Color(1, 0.3, 0.1)} emissiveIntensity={0.5} />
      </mesh>
      {/* Base ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.1, 0]}>
        <ringGeometry args={[1.5, 3, 32]} />
        <meshStandardMaterial color={new THREE.Color(1, 0.3, 0.1)} transparent opacity={0.6} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

function CameraSetup() {
  const { camera } = useThree()
  const terrain = useMapStore((s) => s.terrain)

  useEffect(() => {
    if (terrain) {
      const dist = terrain.size * 0.8
      camera.position.set(dist, dist * 0.6, dist)
      camera.lookAt(0, 0, 0)
    }
  }, [camera, terrain])

  return null
}

export function TerrainViewer() {
  const terrain = useMapStore((s) => s.terrain)
  const splat = useMapStore((s) => s.splat)
  const showWater = useMapStore((s) => s.showWater)
  const isLoading = useMapStore((s) => s.isLoading)
  const hasMap = useMapStore((s) => s.parsedMap !== null)

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full bg-background">
        <div className="text-center">
          <div className="inline-block w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin mb-4" />
          <p className="text-muted-foreground">Parsing map file...</p>
        </div>
      </div>
    )
  }

  if (!hasMap || !terrain) {
    return (
      <div className="flex items-center justify-center h-full bg-background">
        <div className="text-center text-muted-foreground">
          <svg className="w-16 h-16 mx-auto mb-4 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
          </svg>
          <p className="text-lg">No map loaded</p>
          <p className="text-sm mt-1">Open a .map file to view terrain</p>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full h-full bg-background">
      <Canvas
        shadows
        camera={{ fov: 50, near: 0.5, far: 20000, position: [1000, 600, 1000] }}
        gl={{ antialias: true, logarithmicDepthBuffer: true }}
      >
        <CameraSetup />
        <ambientLight intensity={0.5} />
        <directionalLight
          position={[500, 800, 300]}
          intensity={1.2}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-far={5000}
          shadow-camera-left={-2000}
          shadow-camera-right={2000}
          shadow-camera-top={2000}
          shadow-camera-bottom={-2000}
        />
        <hemisphereLight args={[0x8899ff, 0x445533, 0.3]} />

        <TerrainMesh terrain={terrain} splat={splat} />
        {showWater && <WaterPlane size={terrain.size} />}
        <PrefabMarker />

        <OrbitControls
          enableDamping
          dampingFactor={0.05}
          minDistance={50}
          maxDistance={8000}
          maxPolarAngle={Math.PI / 2 - 0.05}
        />
      </Canvas>
    </div>
  )
}
