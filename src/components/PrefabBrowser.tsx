import { useState, useMemo, useRef } from 'react'
import { useMapStore } from '@/store/mapStore'
import type { PrefabData } from '@/parser/types'
import { getDisplayName } from '@/parser/prefabNames'

function formatNum(n: number): string {
  return n.toFixed(1)
}

function getPrefabDisplayName(prefab: PrefabData, nameMap: Map<number, string>): string {
  const fullPath = nameMap.get(prefab.id)
  if (fullPath) {
    return getDisplayName(fullPath)
  }
  return `#${prefab.id}`
}

export function PrefabBrowser() {
  const prefabs = useMapStore((s) => s.parsedMap?.world.prefabs ?? [])
  const selectedPrefab = useMapStore((s) => s.selectedPrefab)
  const selectPrefab = useMapStore((s) => s.selectPrefab)
  const prefabNames = useMapStore((s) => s.prefabNames)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('')
  const [sortBy, setSortBy] = useState<'category' | 'id' | 'name'>('category')
  const tableRef = useRef<HTMLDivElement>(null)

  const categories = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of prefabs) {
      counts.set(p.category, (counts.get(p.category) ?? 0) + 1)
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]))
  }, [prefabs])

  const filtered = useMemo(() => {
    let result = prefabs
    if (categoryFilter) {
      result = result.filter((p) => p.category === categoryFilter)
    }
    if (search) {
      const lower = search.toLowerCase()
      result = result.filter(
        (p) =>
          p.category.toLowerCase().includes(lower) ||
          p.id.toString().includes(search) ||
          (prefabNames.get(p.id) || '').toLowerCase().includes(lower)
      )
    }
    result = [...result].sort((a, b) => {
      if (sortBy === 'name') {
        const nameA = prefabNames.get(a.id) || ''
        const nameB = prefabNames.get(b.id) || ''
        if (nameA && nameB) return nameA.localeCompare(nameB)
        if (nameA) return -1
        if (nameB) return 1
        return a.id - b.id
      }
      if (sortBy === 'category') {
        const c = a.category.localeCompare(b.category)
        return c !== 0 ? c : a.id - b.id
      }
      return a.id - b.id
    })
    return result
  }, [prefabs, search, categoryFilter, sortBy])

  const handleRowClick = (prefab: PrefabData) => {
    selectPrefab(prefab)
  }

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-border space-y-2">
        <h2 className="text-sm font-semibold text-foreground">
          Prefabs ({prefabs.length})
        </h2>
        <input
          type="text"
          placeholder="Search name, category, or ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full px-3 py-1.5 text-sm bg-secondary text-foreground rounded border border-border focus:outline-none focus:border-primary"
        />
        <div className="flex gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="flex-1 px-2 py-1.5 text-sm bg-secondary text-foreground rounded border border-border focus:outline-none focus:border-primary"
          >
            <option value="">All categories</option>
            {categories.map(([cat, count]) => (
              <option key={cat} value={cat}>
                {cat} ({count})
              </option>
            ))}
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'category' | 'id' | 'name')}
            className="px-2 py-1.5 text-sm bg-secondary text-foreground rounded border border-border focus:outline-none focus:border-primary"
          >
            <option value="category">By Category</option>
            <option value="id">By ID</option>
            <option value="name">By Name</option>
          </select>
        </div>
      </div>

      <div ref={tableRef} className="flex-1 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="p-4 text-center text-muted-foreground text-sm">
            No prefabs found
          </div>
        ) : (
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-card z-10">
              <tr className="text-left text-muted-foreground border-b border-border">
                <th className="px-3 py-2 font-medium">Name</th>
                <th className="px-3 py-2 font-medium">Category</th>
                <th className="px-3 py-2 font-medium">Pos (X, Y, Z)</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((prefab, i) => (
                <tr
                  key={`${prefab.category}-${prefab.id}-${i}`}
                  onClick={() => handleRowClick(prefab)}
                  className={`cursor-pointer border-b border-border/50 hover:bg-accent transition-colors ${
                    selectedPrefab === prefab ? 'bg-primary/20' : ''
                  }`}
                >
                  <td className="px-3 py-1.5 text-foreground">
                    {prefabNames.get(prefab.id) ? (
                      <span title={prefabNames.get(prefab.id)}>{getPrefabDisplayName(prefab, prefabNames)}</span>
                    ) : (
                      <span className="text-muted-foreground font-mono">#{prefab.id}</span>
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-muted-foreground">{prefab.category}</td>
                  <td className="px-3 py-1.5 text-muted-foreground font-mono">
                    {formatNum(prefab.position.x)}, {formatNum(prefab.position.y)}, {formatNum(prefab.position.z)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selectedPrefab && (
        <div className="p-3 border-t border-border bg-card text-xs space-y-1">
          <div className="font-semibold text-foreground">
            {prefabNames.get(selectedPrefab.id) ? (
              <span title={prefabNames.get(selectedPrefab.id)}>
                {getDisplayName(prefabNames.get(selectedPrefab.id)!)}
              </span>
            ) : (
              <span>#{selectedPrefab.id}</span>
            )}
            <span className="text-muted-foreground font-normal ml-2">{selectedPrefab.category}</span>
          </div>
          {prefabNames.get(selectedPrefab.id) && (
            <div className="text-xs text-muted-foreground/60 truncate" title={prefabNames.get(selectedPrefab.id)}>
              {prefabNames.get(selectedPrefab.id)}
            </div>
          )}
          <div className="grid grid-cols-3 gap-2 text-muted-foreground">
            <div>
              <span className="text-muted-foreground/60">Pos:</span>
              <br />
              {formatNum(selectedPrefab.position.x)}, {formatNum(selectedPrefab.position.y)}, {formatNum(selectedPrefab.position.z)}
            </div>
            <div>
              <span className="text-muted-foreground/60">Rot:</span>
              <br />
              {formatNum(selectedPrefab.rotation.x)}, {formatNum(selectedPrefab.rotation.y)}, {formatNum(selectedPrefab.rotation.z)}
            </div>
            <div>
              <span className="text-muted-foreground/60">Scale:</span>
              <br />
              {formatNum(selectedPrefab.scale.x)}, {formatNum(selectedPrefab.scale.y)}, {formatNum(selectedPrefab.scale.z)}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
