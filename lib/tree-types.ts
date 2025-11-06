export type NodeType = "root" | "branch" | "leaf"

export interface TextBox {
  id: string
  text: string
  x: number
  y: number
  shape: "square" | "oval"
  backgroundColor: string
  textColor: string
  width: number
  height: number
}

export interface TreeNode {
  id: string
  name: string
  names?: string[]
  type: NodeType
  x: number
  y: number
  parentId: string | null
  children: string[]
}

export interface TreeData {
  nodes: Record<string, TreeNode>
  rootId: string
  textBoxes?: TextBox[]
}
