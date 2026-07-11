import { useMapStore } from '@/store/mapStore'
import { getTerrainResolution } from '@/parser/rustMap'

function formatDate(timestamp: number): string {
  if (timestamp === 0) return 'Unknown'
  const date = new Date(timestamp * 1000)
  return date.toLocaleString()
}

export function MapInfo() {
  const parsedMap = useMapStore((s) => s.parsedMap)
  const fileName = useMapStore((s) => s.fileName)
  const terrain = useMapStore((s) => s.terrain)
  const showWater = useMapStore((s) => s.showWater)
  const showWireframe = useMapStore((s) => s.showWireframe)
  const toggleWater = useMapStore((s) => s.toggleWater)
  const toggleWireframe = useMapStore((s) => s.toggleWireframe)

  if (!parsedMap) return null

  const { version, timestamp, world } = parsedMap
  const mapNames = world.maps.map((m) => m.name)
  const terrainRes = getTerrainResolution(world.size)

  return (
    <div className="p-3 border-b border-border space-y-2 text-sm">
      <h2 className="font-semibold text-foreground">Map Info</h2>

      {fileName && (
        <div className="text-xs text-muted-foreground truncate" title={fileName}>
          {fileName.split('/').pop() || fileName}
        </div>
      )}

      <div className="space-y-1 text-xs">
        <InfoRow label="Version" value={String(version)} />
        <InfoRow label="Timestamp" value={formatDate(timestamp)} />
        <InfoRow label="Terrain Size" value={`${world.size}m`} />
        <InfoRow label="Heightmap Res" value={terrain ? `${terrain.resolution}×${terrain.resolution}` : `${terrainRes}×${terrainRes}`} />
        <InfoRow label="Prefabs" value={String(world.prefabs.length)} />
        <InfoRow label="Paths" value={String(world.paths.length)} />
        <InfoRow label="Map Layers" value={String(world.maps.length)} />
      </div>

      {mapNames.length > 0 && (
        <div className="text-xs">
          <div className="text-muted-foreground mb-1">Layers:</div>
          <div className="flex flex-wrap gap-1">
            {mapNames.map((name) => (
              <span
                key={name}
                className="px-1.5 py-0.5 bg-secondary rounded text-muted-foreground text-xs"
              >
                {name}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-1 pt-1">
        <label className="flex items-center gap-2 text-xs cursor-pointer text-muted-foreground hover:text-foreground">
          <input
            type="checkbox"
            checked={showWater}
            onChange={toggleWater}
            className="accent-primary"
          />
          Show Water
        </label>
        <label className="flex items-center gap-2 text-xs cursor-pointer text-muted-foreground hover:text-foreground">
          <input
            type="checkbox"
            checked={showWireframe}
            onChange={toggleWireframe}
            className="accent-primary"
          />
          Wireframe
        </label>
      </div>
    </div>
  )
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-foreground font-mono">{value}</span>
    </div>
  )
}
