import type { TreeData } from "./tree-types"

const STORAGE_KEY = "family-tree-data"

export function saveTreeData(data: TreeData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch (error) {
    console.error("[v0] Failed to save tree data:", error)
  }
}

export function loadTreeData(): TreeData | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (!stored) return null
    return JSON.parse(stored)
  } catch (error) {
    console.error("[v0] Failed to load tree data:", error)
    return null
  }
}

export function getDefaultTreeData(): TreeData {
  const rootId = "root-1"
  return {
    nodes: {
      [rootId]: {
        id: rootId,
        name: "Family Root",
        type: "root",
        x: 400,
        y: 500,
        parentId: null,
        children: [],
      },
    },
    rootId,
  }
}
