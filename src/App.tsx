import { TerrainViewer } from '@/components/TerrainViewer'
import { PrefabBrowser } from '@/components/PrefabBrowser'
import { MapInfo } from '@/components/MapInfo'
import { FileUpload } from '@/components/FileUpload'

export default function App() {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
      {/* Sidebar */}
      <aside className="w-80 flex-shrink-0 flex flex-col border-r border-border bg-card overflow-hidden">
        <div className="flex items-center gap-2 px-3 py-3 border-b border-border">
          <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
          </svg>
          <h1 className="text-sm font-bold text-foreground">Rust Map Editor</h1>
          <span className="ml-auto text-xs text-muted-foreground">View-Only</span>
        </div>

        <div className="flex-1 flex flex-col overflow-hidden">
          <FileUpload />
          <MapInfo />
          <div className="flex-1 overflow-hidden">
            <PrefabBrowser />
          </div>
        </div>
      </aside>

      {/* Main viewport */}
      <main className="flex-1 relative overflow-hidden">
        <TerrainViewer />
      </main>
    </div>
  )
}
