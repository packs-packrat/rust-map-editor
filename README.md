# Rust Map Editor

A view-only Electron desktop application that parses Rust server `.map` files and displays a 3D terrain viewer along with a prefab browser.

## Features

- **3D Terrain Viewer** — Renders heightmap data from `.map` files as a 3D mesh with vertex colors derived from splat data. Includes water plane and wireframe toggle.
- **Prefab Browser** — Searchable, filterable, and sortable list of all prefabs placed on the map. Click a prefab to highlight its position in the 3D viewer.
- **Prefab Name Resolution** — Link your Rust game install to resolve numeric prefab IDs to human-readable asset paths (e.g., `workbench1.deployed`).
- **Map Info Panel** — Displays map metadata including version, timestamp, terrain size, and counts of prefabs/paths/layers.

## Tech Stack

- **Electron** + **electron-vite** — Desktop app framework and build tooling
- **React** + **TypeScript** — UI framework
- **Three.js** — 3D terrain rendering
- **Zustand** — State management
- **TailwindCSS** — Styling

## Map File Format

Rust `.map` files use a binary format:
- 4-byte version header (9 or 10)
- 8-byte timestamp
- LZ4 legacy chunked compressed stream
- Protobuf-encoded `WorldData` containing terrain layers, prefabs, and paths

## Prefab ID Resolution

Prefab IDs in `.map` files are MD5 hashes of lowercase asset paths:
```
prefab_id = uint32_le(MD5(asset_path.to_lowercase())[0:4])
```

To resolve IDs to names, the app scans Unity `.unity3d` bundle files from your Rust game install and builds a hash-to-name mapping.

### Platform-specific instructions

- **macOS**: Select the `RustClient.app` bundle
- **Windows/Linux**: Select the folder containing `RustClient.exe`

## Getting Started

```bash
npm install
npm run dev
```

## Building

```bash
npm run build
```

## License

Proprietary — see [LICENSE](LICENSE). You may use the compiled application personally, but you may not redistribute, sell, repackage, or make derivative works available to others.
