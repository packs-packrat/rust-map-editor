/**
 * Prefab name display utilities.
 *
 * Prefab ID hashing is done in the Electron main process (which has Node.js crypto).
 * This file only contains display helpers for the renderer.
 */

/**
 * Extract a short display name from an asset path.
 * e.g., "assets/prefabs/deployable/tier 1 workbench/workbench1.deployed.prefab"
 * → "workbench1.deployed"
 */
export function getDisplayName(assetPath: string): string {
  const parts = assetPath.split('/')
  const filename = parts[parts.length - 1]
  return filename.replace(/\.prefab$/, '')
}

/**
 * Extract the category from an asset path.
 * e.g., "assets/prefabs/deployable/tier 1 workbench/workbench1.deployed.prefab"
 * → "deployable"
 */
export function getCategoryFromPath(assetPath: string): string {
  const parts = assetPath.split('/')
  // Find the category after "prefabs" or "content" or "bundled"
  for (let i = 0; i < parts.length - 1; i++) {
    if (parts[i] === 'prefabs' && i + 1 < parts.length) {
      return parts[i + 1]
    }
    if (parts[i] === 'content' && i + 1 < parts.length) {
      return parts[i + 1]
    }
    if (parts[i] === 'bundled' && i + 1 < parts.length) {
      return parts[i + 1]
    }
  }
  return parts.length > 1 ? parts[parts.length - 2] : 'unknown'
}
