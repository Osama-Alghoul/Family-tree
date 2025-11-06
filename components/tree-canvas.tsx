"use client"

import type React from "react"

import { useRef, useState } from "react"
import type { TreeData, TreeNode, TextBox } from "@/lib/tree-types"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ZoomIn, ZoomOut, Plus, Trash2, Edit, Undo, Type } from "lucide-react"

interface TreeCanvasProps {
  treeData: TreeData
  onTreeDataChange: (data: TreeData) => void
  onUndo: () => void
  canUndo: boolean
}

export function TreeCanvas({ treeData, onTreeDataChange, onUndo, canUndo }: TreeCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [viewBox, setViewBox] = useState({ x: 0, y: 0, width: 1000, height: 800 })
  const [zoom, setZoom] = useState(1)
  const [isPanning, setIsPanning] = useState(false)
  const [panStart, setPanStart] = useState({ x: 0, y: 0 })
  const [selectedNode, setSelectedNode] = useState<string | null>(null)
  const [editingNode, setEditingNode] = useState<string | null>(null)
  const [editName, setEditName] = useState("")
  const [draggingNode, setDraggingNode] = useState<string | null>(null)
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 })

  const [touchStartTime, setTouchStartTime] = useState(0)
  const [longPressTimer, setLongPressTimer] = useState<NodeJS.Timeout | null>(null)
  const [lastTouchDistance, setLastTouchDistance] = useState<number | null>(null)
  const [isTouchDragging, setIsTouchDragging] = useState(false)

  const [showTextBoxDialog, setShowTextBoxDialog] = useState(false)
  const [selectedTextBox, setSelectedTextBox] = useState<string | null>(null)
  const [draggingTextBox, setDraggingTextBox] = useState<string | null>(null)
  const [editingTextBox, setEditingTextBox] = useState<string | null>(null)
  const [resizingTextBox, setResizingTextBox] = useState<{
    id: string
    handle: "nw" | "ne" | "sw" | "se"
    startX: number
    startY: number
    startWidth: number
    startHeight: number
  } | null>(null)
  const [textBoxForm, setTextBoxForm] = useState({
    text: "",
    shape: "oval" as "square" | "oval",
    backgroundColor: "#fef3c7",
    textColor: "#000000",
  })

  // Handle zoom
  const handleZoomIn = () => {
    setZoom((prev) => Math.min(prev * 1.2, 3))
  }

  const handleZoomOut = () => {
    setZoom((prev) => Math.max(prev / 1.2, 0.3))
  }

  const getTouchDistance = (touches: React.TouchList) => {
    if (touches.length < 2) return null
    const dx = touches[0].clientX - touches[1].clientX
    const dy = touches[0].clientY - touches[1].clientY
    return Math.sqrt(dx * dx + dy * dy)
  }

  const handleTouchStart = (e: React.TouchEvent<SVGSVGElement>) => {
    setTouchStartTime(Date.now())

    if (e.touches.length === 2) {
      // Two-finger touch for pinch zoom
      const distance = getTouchDistance(e.touches)
      setLastTouchDistance(distance)
      setIsPanning(false)
      setDraggingNode(null)
      setDraggingTextBox(null)
      setResizingTextBox(null)
    } else if (e.touches.length === 1) {
      // Single touch - could be pan or node drag
      const touch = e.touches[0]
      setPanStart({ x: touch.clientX, y: touch.clientY })
      setIsTouchDragging(false)
    }
  }

  const handleTouchMove = (e: React.TouchEvent<SVGSVGElement>) => {
    if (e.touches.length === 2) {
      // Pinch to zoom
      const distance = getTouchDistance(e.touches)
      if (distance && lastTouchDistance) {
        const scale = distance / lastTouchDistance
        setZoom((prev) => Math.max(0.3, Math.min(3, prev * scale)))
        setLastTouchDistance(distance)
      }
      e.preventDefault()
    } else if (e.touches.length === 1 && !draggingNode && !draggingTextBox && !resizingTextBox) {
      // Pan with single finger
      const touch = e.touches[0]
      const dx = (touch.clientX - panStart.x) / zoom
      const dy = (touch.clientY - panStart.y) / zoom

      // Only start panning if moved more than 5px (to distinguish from tap)
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
        setIsTouchDragging(true)
        setViewBox((prev) => ({
          ...prev,
          x: prev.x - dx,
          y: prev.y - dy,
        }))
        setPanStart({ x: touch.clientX, y: touch.clientY })
      }
    } else if (e.touches.length === 1 && (draggingNode || draggingTextBox || resizingTextBox)) {
      // Added draggingTextBox condition and resizingTextBox handling
      // Drag node or text box
      const touch = e.touches[0]
      const svg = svgRef.current
      if (!svg) return

      const pt = svg.createSVGPoint()
      pt.x = touch.clientX
      pt.y = touch.clientY
      const svgP = pt.matrixTransform(svg.getScreenCTM()?.inverse())

      if (draggingNode) {
        const newX = svgP.x - dragOffset.x
        const newY = svgP.y - dragOffset.y

        const updatedNodes = { ...treeData.nodes }
        updatedNodes[draggingNode] = {
          ...updatedNodes[draggingNode],
          x: newX,
          y: newY,
        }

        onTreeDataChange({ ...treeData, nodes: updatedNodes })
      } else if (draggingTextBox) {
        // Dragging text box logic
        const newX = svgP.x - dragOffset.x
        const newY = svgP.y - dragOffset.y

        const updatedTextBoxes = (treeData.textBoxes || []).map((tb) =>
          tb.id === draggingTextBox ? { ...tb, x: newX, y: newY } : tb,
        )

        onTreeDataChange({ ...treeData, textBoxes: updatedTextBoxes })
      } else if (resizingTextBox) {
        const dx = svgP.x - resizingTextBox.startX
        const dy = svgP.y - resizingTextBox.startY

        let newWidth = resizingTextBox.startWidth
        let newHeight = resizingTextBox.startHeight

        // Calculate new dimensions based on which handle is being dragged
        if (resizingTextBox.handle === "se") {
          newWidth = Math.max(50, resizingTextBox.startWidth + dx * 2)
          newHeight = Math.max(30, resizingTextBox.startHeight + dy * 2)
        } else if (resizingTextBox.handle === "sw") {
          newWidth = Math.max(50, resizingTextBox.startWidth - dx * 2)
          newHeight = Math.max(30, resizingTextBox.startHeight + dy * 2)
        } else if (resizingTextBox.handle === "ne") {
          newWidth = Math.max(50, resizingTextBox.startWidth + dx * 2)
          newHeight = Math.max(30, resizingTextBox.startHeight - dy * 2)
        } else if (resizingTextBox.handle === "nw") {
          newWidth = Math.max(50, resizingTextBox.startWidth - dx * 2)
          newHeight = Math.max(30, resizingTextBox.startHeight - dy * 2)
        }

        const updatedTextBoxes = (treeData.textBoxes || []).map((tb) =>
          tb.id === resizingTextBox.id ? { ...tb, width: newWidth, height: newHeight } : tb,
        )

        onTreeDataChange({ ...treeData, textBoxes: updatedTextBoxes })
      }
      e.preventDefault()
    }
  }

  const handleTouchEnd = (e: React.TouchEvent<SVGSVGElement>) => {
    setLastTouchDistance(null)
    setDraggingNode(null)
    setDraggingTextBox(null)
    setResizingTextBox(null)
    setIsTouchDragging(false)

    if (longPressTimer) {
      clearTimeout(longPressTimer)
      setLongPressTimer(null)
    }
  }

  // Handle panning
  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
      setIsPanning(true)
      setPanStart({ x: e.clientX, y: e.clientY })
      e.preventDefault()
    }
  }

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isPanning) {
      const dx = (e.clientX - panStart.x) / zoom
      const dy = (e.clientY - panStart.y) / zoom
      setViewBox((prev) => ({
        ...prev,
        x: prev.x - dx,
        y: prev.y - dy,
      }))
      setPanStart({ x: e.clientX, y: e.clientY })
    } else if (draggingNode) {
      const svg = svgRef.current
      if (!svg) return

      const pt = svg.createSVGPoint()
      pt.x = e.clientX
      pt.y = e.clientY
      const svgP = pt.matrixTransform(svg.getScreenCTM()?.inverse())

      const newX = svgP.x - dragOffset.x
      const newY = svgP.y - dragOffset.y

      const updatedNodes = { ...treeData.nodes }
      updatedNodes[draggingNode] = {
        ...updatedNodes[draggingNode],
        x: newX,
        y: newY,
      }

      onTreeDataChange({ ...treeData, nodes: updatedNodes })
    } else if (draggingTextBox) {
      // Dragging text box logic
      const svg = svgRef.current
      if (!svg) return

      const pt = svg.createSVGPoint()
      pt.x = e.clientX
      pt.y = e.clientY
      const svgP = pt.matrixTransform(svg.getScreenCTM()?.inverse())

      const newX = svgP.x - dragOffset.x
      const newY = svgP.y - dragOffset.y

      const updatedTextBoxes = (treeData.textBoxes || []).map((tb) =>
        tb.id === draggingTextBox ? { ...tb, x: newX, y: newY } : tb,
      )

      onTreeDataChange({ ...treeData, textBoxes: updatedTextBoxes })
    } else if (resizingTextBox) {
      const svg = svgRef.current
      if (!svg) return

      const pt = svg.createSVGPoint()
      pt.x = e.clientX
      pt.y = e.clientY
      const svgP = pt.matrixTransform(svg.getScreenCTM()?.inverse())

      const dx = svgP.x - resizingTextBox.startX
      const dy = svgP.y - resizingTextBox.startY

      let newWidth = resizingTextBox.startWidth
      let newHeight = resizingTextBox.startHeight

      if (resizingTextBox.handle === "se") {
        newWidth = Math.max(50, resizingTextBox.startWidth + dx * 2)
        newHeight = Math.max(30, resizingTextBox.startHeight + dy * 2)
      } else if (resizingTextBox.handle === "sw") {
        newWidth = Math.max(50, resizingTextBox.startWidth - dx * 2)
        newHeight = Math.max(30, resizingTextBox.startHeight + dy * 2)
      } else if (resizingTextBox.handle === "ne") {
        newWidth = Math.max(50, resizingTextBox.startWidth + dx * 2)
        newHeight = Math.max(30, resizingTextBox.startHeight - dy * 2)
      } else if (resizingTextBox.handle === "nw") {
        newWidth = Math.max(50, resizingTextBox.startWidth - dx * 2)
        newHeight = Math.max(30, resizingTextBox.startHeight - dy * 2)
      }

      const updatedTextBoxes = (treeData.textBoxes || []).map((tb) =>
        tb.id === resizingTextBox.id ? { ...tb, width: newWidth, height: newHeight } : tb,
      )

      onTreeDataChange({ ...treeData, textBoxes: updatedTextBoxes })
    }
  }

  const handleMouseUp = () => {
    setIsPanning(false)
    setDraggingNode(null)
    setDraggingTextBox(null)
    setResizingTextBox(null)
  }

  const handleNodeTouchStart = (e: React.TouchEvent, nodeId: string) => {
    e.stopPropagation()

    const touch = e.touches[0]
    const svg = svgRef.current
    if (!svg) return

    const pt = svg.createSVGPoint()
    pt.x = touch.clientX
    pt.y = touch.clientY
    const svgP = pt.matrixTransform(svg.getScreenCTM()?.inverse())

    const node = treeData.nodes[nodeId]
    setDragOffset({
      x: svgP.x - node.x,
      y: svgP.y - node.y,
    })

    // Set up long press for selection
    const timer = setTimeout(() => {
      setSelectedNode(nodeId)
      setSelectedTextBox(null) // Deselect text box on node long press
      setDraggingNode(null)
      // Haptic feedback if available
      if (navigator.vibrate) {
        navigator.vibrate(50)
      }
    }, 500)

    setLongPressTimer(timer)
    setTouchStartTime(Date.now())
  }

  const handleNodeTouchMove = (e: React.TouchEvent, nodeId: string) => {
    // Cancel long press if moved
    if (longPressTimer) {
      clearTimeout(longPressTimer)
      setLongPressTimer(null)
    }

    // Start dragging node
    if (!draggingNode && Date.now() - touchStartTime > 100) {
      setDraggingNode(nodeId)
    }
  }

  const handleNodeTouchEnd = (e: React.TouchEvent, nodeId: string) => {
    if (longPressTimer) {
      clearTimeout(longPressTimer)
      setLongPressTimer(null)
    }

    // If it was a quick tap (not drag), select the node
    if (!draggingNode && Date.now() - touchStartTime < 300) {
      setSelectedNode(nodeId)
      setSelectedTextBox(null) // Deselect text box on node tap
    }

    setDraggingNode(null)
  }

  // Handle node dragging
  const handleNodeMouseDown = (e: React.MouseEvent, nodeId: string) => {
    if (e.button === 0 && !e.shiftKey) {
      e.stopPropagation()
      setDraggingNode(nodeId)

      const svg = svgRef.current
      if (!svg) return

      const pt = svg.createSVGPoint()
      pt.x = e.clientX
      pt.y = e.clientY
      const svgP = pt.matrixTransform(svg.getScreenCTM()?.inverse())

      const node = treeData.nodes[nodeId]
      setDragOffset({
        x: svgP.x - node.x,
        y: svgP.y - node.y,
      })
    }
  }

  const handleTextBoxTouchStart = (e: React.TouchEvent, textBoxId: string) => {
    e.stopPropagation()

    const touch = e.touches[0]
    const svg = svgRef.current
    if (!svg) return

    const pt = svg.createSVGPoint()
    pt.x = touch.clientX
    pt.y = touch.clientY
    const svgP = pt.matrixTransform(svg.getScreenCTM()?.inverse())

    const textBox = (treeData.textBoxes || []).find((tb) => tb.id === textBoxId)
    if (!textBox) return

    setDragOffset({
      x: svgP.x - textBox.x,
      y: svgP.y - textBox.y,
    })

    const timer = setTimeout(() => {
      setSelectedTextBox(textBoxId)
      setSelectedNode(null) // Deselect node on text box long press
      setDraggingTextBox(null)
      if (navigator.vibrate) {
        navigator.vibrate(50)
      }
    }, 500)

    setLongPressTimer(timer)
    setTouchStartTime(Date.now())
  }

  const handleTextBoxTouchMove = (e: React.TouchEvent, textBoxId: string) => {
    if (longPressTimer) {
      clearTimeout(longPressTimer)
      setLongPressTimer(null)
    }

    if (!draggingTextBox && Date.now() - touchStartTime > 100) {
      setDraggingTextBox(textBoxId)
    }
  }

  const handleTextBoxTouchEnd = (e: React.TouchEvent, textBoxId: string) => {
    if (longPressTimer) {
      clearTimeout(longPressTimer)
      setLongPressTimer(null)
    }

    if (!draggingTextBox && Date.now() - touchStartTime < 300) {
      setSelectedTextBox(textBoxId)
      setSelectedNode(null) // Deselect node on text box tap
    }

    setDraggingTextBox(null)
  }

  const handleTextBoxMouseDown = (e: React.MouseEvent, textBoxId: string) => {
    if (e.button === 0 && !e.shiftKey) {
      e.stopPropagation()
      setDraggingTextBox(textBoxId)

      const svg = svgRef.current
      if (!svg) return

      const pt = svg.createSVGPoint()
      pt.x = e.clientX
      pt.y = e.clientY
      const svgP = pt.matrixTransform(svg.getScreenCTM()?.inverse())

      const textBox = (treeData.textBoxes || []).find((tb) => tb.id === textBoxId)
      if (!textBox) return

      setDragOffset({
        x: svgP.x - textBox.x,
        y: svgP.y - textBox.y,
      })
    }
  }

  const handleResizeHandleMouseDown = (e: React.MouseEvent, textBoxId: string, handle: "nw" | "ne" | "sw" | "se") => {
    e.stopPropagation()

    const svg = svgRef.current
    if (!svg) return

    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const svgP = pt.matrixTransform(svg.getScreenCTM()?.inverse())

    const textBox = (treeData.textBoxes || []).find((tb) => tb.id === textBoxId)
    if (!textBox) return

    setResizingTextBox({
      id: textBoxId,
      handle,
      startX: svgP.x,
      startY: svgP.y,
      startWidth: textBox.width,
      startHeight: textBox.height,
    })
  }

  const handleResizeHandleTouchStart = (e: React.TouchEvent, textBoxId: string, handle: "nw" | "ne" | "sw" | "se") => {
    e.stopPropagation()

    const touch = e.touches[0]
    const svg = svgRef.current
    if (!svg) return

    const pt = svg.createSVGPoint()
    pt.x = touch.clientX
    pt.y = touch.clientY
    const svgP = pt.matrixTransform(svg.getScreenCTM()?.inverse())

    const textBox = (treeData.textBoxes || []).find((tb) => tb.id === textBoxId)
    if (!textBox) return

    setResizingTextBox({
      id: textBoxId,
      handle,
      startX: svgP.x,
      startY: svgP.y,
      startWidth: textBox.width,
      startHeight: textBox.height,
    })
  }

  // Add child node
  const addChildNode = (parentId: string) => {
    const parent = treeData.nodes[parentId]
    const newId = `node-${Date.now()}`
    const angle = parent.children.length * 60 - 30
    const distance = 100
    const newX = parent.x + Math.sin((angle * Math.PI) / 180) * distance
    const newY = parent.y - Math.cos((angle * Math.PI) / 180) * distance

    const newNode: TreeNode = {
      id: newId,
      name: "New Member",
      type: parent.type === "root" ? "branch" : "leaf",
      x: newX,
      y: newY,
      parentId,
      children: [],
    }

    const updatedNodes = { ...treeData.nodes }
    updatedNodes[newId] = newNode
    updatedNodes[parentId] = {
      ...updatedNodes[parentId],
      children: [...updatedNodes[parentId].children, newId],
    }

    onTreeDataChange({ ...treeData, nodes: updatedNodes })
    setSelectedNode(newId)
  }

  // Delete node
  const deleteNode = (nodeId: string) => {
    if (nodeId === treeData.rootId) return

    const node = treeData.nodes[nodeId]
    const updatedNodes = { ...treeData.nodes }

    // Remove from parent's children
    if (node.parentId) {
      const parent = updatedNodes[node.parentId]
      updatedNodes[node.parentId] = {
        ...parent,
        children: parent.children.filter((id) => id !== nodeId),
      }
    }

    // Recursively delete children
    const deleteRecursive = (id: string) => {
      const n = updatedNodes[id]
      n.children.forEach(deleteRecursive)
      delete updatedNodes[id]
    }

    deleteRecursive(nodeId)
    onTreeDataChange({ ...treeData, nodes: updatedNodes })
    setSelectedNode(null)
  }

  // Edit node name
  const startEditing = (nodeId: string) => {
    setEditingNode(nodeId)
    const node = treeData.nodes[nodeId]
    if (node.type === "root" && node.names) {
      setEditName(node.names.join("\n"))
    } else {
      setEditName(node.name)
    }
  }

  const saveEdit = () => {
    if (editingNode && editName.trim()) {
      const updatedNodes = { ...treeData.nodes }
      const node = updatedNodes[editingNode]

      if (node.type === "root") {
        const names = editName
          .split("\n")
          .map((n) => n.trim())
          .filter((n) => n.length > 0)
        updatedNodes[editingNode] = {
          ...node,
          name: names[0] || "Family Tree",
          names: names.length > 0 ? names : undefined,
        }
      } else {
        updatedNodes[editingNode] = {
          ...node,
          name: editName.trim(),
        }
      }

      onTreeDataChange({ ...treeData, nodes: updatedNodes })
    }
    setEditingNode(null)
    setEditName("")
  }

  const openTextBoxDialog = () => {
    setTextBoxForm({
      text: "",
      shape: "oval",
      backgroundColor: "#fef3c7",
      textColor: "#000000",
    })
    setShowTextBoxDialog(true)
    setSelectedNode(null) // Deselect node when opening text box dialog
    setSelectedTextBox(null) // Deselect any existing text box
  }

  const addTextBox = () => {
    if (!textBoxForm.text.trim()) return

    const newTextBox: TextBox = {
      id: `textbox-${Date.now()}`,
      text: textBoxForm.text,
      x: viewBox.x + viewBox.width / zoom / 2,
      y: viewBox.y + viewBox.height / zoom / 2,
      shape: textBoxForm.shape,
      backgroundColor: textBoxForm.backgroundColor,
      textColor: textBoxForm.textColor,
      width: 150,
      height: 80,
    }

    const updatedTextBoxes = [...(treeData.textBoxes || []), newTextBox]
    onTreeDataChange({ ...treeData, textBoxes: updatedTextBoxes })
    setShowTextBoxDialog(false)
    setSelectedTextBox(newTextBox.id)
  }

  const deleteTextBox = (textBoxId: string) => {
    const updatedTextBoxes = (treeData.textBoxes || []).filter((tb) => tb.id !== textBoxId)
    onTreeDataChange({ ...treeData, textBoxes: updatedTextBoxes })
    setSelectedTextBox(null)
  }

  const startEditingTextBox = (textBoxId: string) => {
    const textBox = (treeData.textBoxes || []).find((tb) => tb.id === textBoxId)
    if (!textBox) return

    setEditingTextBox(textBoxId)
    setTextBoxForm({
      text: textBox.text,
      shape: textBox.shape,
      backgroundColor: textBox.backgroundColor,
      textColor: textBox.textColor,
    })
  }

  const saveTextBoxEdit = () => {
    if (!editingTextBox || !textBoxForm.text.trim()) return

    const updatedTextBoxes = (treeData.textBoxes || []).map((tb) =>
      tb.id === editingTextBox
        ? {
            ...tb,
            text: textBoxForm.text,
            shape: textBoxForm.shape,
            backgroundColor: textBoxForm.backgroundColor,
            textColor: textBoxForm.textColor,
          }
        : tb,
    )

    onTreeDataChange({ ...treeData, textBoxes: updatedTextBoxes })
    setEditingTextBox(null)
  }

  // Render branch connection
  const renderBranch = (node: TreeNode) => {
    if (!node.parentId) return null
    const parent = treeData.nodes[node.parentId]

    const dx = node.x - parent.x
    const dy = node.y - parent.y
    const length = Math.sqrt(dx * dx + dy * dy)
    const angle = Math.atan2(dy, dx) * (180 / Math.PI)

    // Calculate branch thickness based on distance from root
    const getDepth = (n: TreeNode): number => {
      if (!n.parentId) return 0
      return 1 + getDepth(treeData.nodes[n.parentId])
    }
    const depth = getDepth(node)
    const thickness = Math.max(3, 12 - depth * 2)

    return (
      <g key={`branch-${node.id}`}>
        <defs>
          <linearGradient id={`wood-${node.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#5d4037" />
            <stop offset="50%" stopColor="#6d4c41" />
            <stop offset="100%" stopColor="#5d4037" />
          </linearGradient>
        </defs>
        <line
          x1={parent.x}
          y1={parent.y}
          x2={node.x}
          y2={node.y}
          stroke={`url(#wood-${node.id})`}
          strokeWidth={thickness}
          strokeLinecap="round"
        />
        {/* Add wood texture lines */}
        <line
          x1={parent.x}
          y1={parent.y}
          x2={node.x}
          y2={node.y}
          stroke="#4a3428"
          strokeWidth={thickness * 0.15}
          strokeLinecap="round"
          opacity={0.3}
          strokeDasharray="2,8"
        />
      </g>
    )
  }

  const renderLeafShape = (x: number, y: number, rotation: number, color: string) => {
    const leafPath = `
      M ${x} ${y - 15}
      Q ${x + 8} ${y - 10}, ${x + 10} ${y}
      Q ${x + 8} ${y + 10}, ${x} ${y + 15}
      Q ${x - 8} ${y + 10}, ${x - 10} ${y}
      Q ${x - 8} ${y - 10}, ${x} ${y - 15}
      Z
    `

    return (
      <g transform={`rotate(${rotation} ${x} ${y})`}>
        <path d={leafPath} fill={color} fillOpacity={1} stroke="#2d5016" strokeWidth={1.5} />
        {/* Leaf vein */}
        <line x1={x} y1={y - 15} x2={x} y2={y + 15} stroke="#2d5016" strokeWidth={1} opacity={0.5} />
      </g>
    )
  }

  // Render node
  const renderNode = (node: TreeNode) => {
    const isSelected = selectedNode === node.id
    const isEditing = editingNode === node.id
    const isRoot = node.type === "root"
    const isBranch = node.type === "branch"

    return (
      <g key={node.id}>
        {/* Node circle/shape */}
        {isRoot ? (
          <g>
            <defs>
              <linearGradient id="trunk-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#4a3428" />
                <stop offset="30%" stopColor="#6d4c41" />
                <stop offset="70%" stopColor="#5d4037" />
                <stop offset="100%" stopColor="#4a3428" />
              </linearGradient>
              <pattern id="bark-texture" x="0" y="0" width="4" height="8" patternUnits="userSpaceOnUse">
                <line x1="0" y1="0" x2="0" y2="8" stroke="#3e2723" strokeWidth="0.5" opacity="0.3" />
                <line x1="2" y1="0" x2="2" y2="8" stroke="#3e2723" strokeWidth="0.5" opacity="0.2" />
              </pattern>
            </defs>
            {/* Main trunk - taller and tree-shaped */}
            <path
              d={`
                M ${node.x - 35} ${node.y + 60}
                L ${node.x - 30} ${node.y - 80}
                Q ${node.x - 30} ${node.y - 90}, ${node.x - 20} ${node.y - 95}
                L ${node.x + 20} ${node.y - 95}
                Q ${node.x + 30} ${node.y - 90}, ${node.x + 30} ${node.y - 80}
                L ${node.x + 35} ${node.y + 60}
                Q ${node.x + 35} ${node.y + 70}, ${node.x + 25} ${node.y + 75}
                L ${node.x - 25} ${node.y + 75}
                Q ${node.x - 35} ${node.y + 70}, ${node.x - 35} ${node.y + 60}
                Z
              `}
              fill="url(#trunk-gradient)"
              stroke={isSelected ? "var(--color-ring)" : "#3e2723"}
              strokeWidth={isSelected ? 3 : 2}
              onMouseDown={(e) => handleNodeMouseDown(e, node.id)}
              onClick={() => {
                // Deselect text box when selecting node
                setSelectedNode(node.id)
                setSelectedTextBox(null)
              }}
              onTouchStart={(e) => handleNodeTouchStart(e, node.id)}
              onTouchMove={(e) => handleNodeTouchMove(e, node.id)}
              onTouchEnd={(e) => handleNodeTouchEnd(e, node.id)}
              style={{ cursor: "move", touchAction: "none" }}
            />
            {/* Bark texture overlay */}
            <path
              d={`
                M ${node.x - 35} ${node.y + 60}
                L ${node.x - 30} ${node.y - 80}
                Q ${node.x - 30} ${node.y - 90}, ${node.x - 20} ${node.y - 95}
                L ${node.x + 20} ${node.y - 95}
                Q ${node.x + 30} ${node.y - 90}, ${node.x + 30} ${node.y - 80}
                L ${node.x + 35} ${node.y + 60}
                Q ${node.x + 35} ${node.y + 70}, ${node.x + 25} ${node.y + 75}
                L ${node.x - 25} ${node.y + 75}
                Q ${node.x - 35} ${node.y + 70}, ${node.x - 35} ${node.y + 60}
                Z
              `}
              fill="url(#bark-texture)"
              opacity={0.4}
              pointerEvents="none"
            />
            {/* Wood grain lines */}
            <line
              x1={node.x - 25}
              y1={node.y - 60}
              x2={node.x - 28}
              y2={node.y + 40}
              stroke="#3e2723"
              strokeWidth="1"
              opacity="0.2"
            />
            <line
              x1={node.x}
              y1={node.y - 80}
              x2={node.x}
              y2={node.y + 60}
              stroke="#3e2723"
              strokeWidth="1.5"
              opacity="0.15"
            />
            <line
              x1={node.x + 25}
              y1={node.y - 60}
              x2={node.x + 28}
              y2={node.y + 40}
              stroke="#3e2723"
              strokeWidth="1"
              opacity="0.2"
            />
          </g>
        ) : (
          <g
            onMouseDown={(e) => handleNodeMouseDown(e, node.id)}
            onClick={() => {
              // Deselect text box when selecting node
              setSelectedNode(node.id)
              setSelectedTextBox(null)
            }}
            onTouchStart={(e) => handleNodeTouchStart(e, node.id)}
            onTouchMove={(e) => handleNodeTouchMove(e, node.id)}
            onTouchEnd={(e) => handleNodeTouchEnd(e, node.id)}
            style={{ cursor: "move", touchAction: "none" }}
          >
            {renderLeafShape(node.x, node.y, Math.random() * 30 - 15, isBranch ? "#7cb342" : "#43a047")}
            {/* Add selection ring */}
            {isSelected && (
              <circle cx={node.x} cy={node.y} r={25} fill="none" stroke="var(--color-ring)" strokeWidth={3} />
            )}
          </g>
        )}

        {/* Name label */}
        {!isEditing && (
          <>
            {isRoot && node.names && node.names.length > 0 ? (
              <g>
                {node.names.map((name, index) => (
                  <text
                    key={index}
                    x={node.x}
                    y={node.y + 95 + index * 18}
                    textAnchor="middle"
                    fill="var(--color-foreground)"
                    fontSize="13"
                    fontWeight="500"
                    onDoubleClick={() => startEditing(node.id)}
                    style={{ cursor: "text", userSelect: "none" }}
                  >
                    {name}
                  </text>
                ))}
              </g>
            ) : (
              <text
                x={node.x}
                y={node.y + (isRoot ? 95 : 35)}
                textAnchor="middle"
                fill="var(--color-foreground)"
                fontSize={isRoot ? "14" : "13"}
                fontWeight="500"
                onDoubleClick={() => startEditing(node.id)}
                style={{ cursor: "text", userSelect: "none" }}
              >
                {node.name}
              </text>
            )}
          </>
        )}
      </g>
    )
  }

  const renderTextBox = (textBox: TextBox) => {
    const isSelected = selectedTextBox === textBox.id
    const lines = textBox.text.split("\n")
    const lineHeight = 18

    return (
      <g key={textBox.id}>
        {textBox.shape === "oval" ? (
          <ellipse
            cx={textBox.x}
            cy={textBox.y}
            rx={textBox.width / 2}
            ry={textBox.height / 2}
            fill={textBox.backgroundColor}
            stroke={isSelected ? "var(--color-ring)" : "#000"}
            strokeWidth={isSelected ? 3 : 2}
            onMouseDown={(e) => handleTextBoxMouseDown(e, textBox.id)}
            onClick={() => {
              // Deselect node when selecting text box
              setSelectedTextBox(textBox.id)
              setSelectedNode(null)
            }}
            onTouchStart={(e) => handleTextBoxTouchStart(e, textBox.id)}
            onTouchMove={(e) => handleTextBoxTouchMove(e, textBox.id)}
            onTouchEnd={(e) => handleTextBoxTouchEnd(e, textBox.id)}
            style={{ cursor: "move", touchAction: "none" }}
          />
        ) : (
          <rect
            x={textBox.x - textBox.width / 2}
            y={textBox.y - textBox.height / 2}
            width={textBox.width}
            height={textBox.height}
            fill={textBox.backgroundColor}
            stroke={isSelected ? "var(--color-ring)" : "#000"}
            strokeWidth={isSelected ? 3 : 2}
            rx={5}
            onMouseDown={(e) => handleTextBoxMouseDown(e, textBox.id)}
            onClick={() => {
              // Deselect node when selecting text box
              setSelectedTextBox(textBox.id)
              setSelectedNode(null)
            }}
            onTouchStart={(e) => handleTextBoxTouchStart(e, textBox.id)}
            onTouchMove={(e) => handleTextBoxTouchMove(e, textBox.id)}
            onTouchEnd={(e) => handleTextBoxTouchEnd(e, textBox.id)}
            style={{ cursor: "move", touchAction: "none" }}
          />
        )}
        {lines.map((line, index) => (
          <text
            key={index}
            x={textBox.x}
            y={textBox.y - ((lines.length - 1) * lineHeight) / 2 + index * lineHeight}
            textAnchor="middle"
            fill={textBox.textColor}
            fontSize="14"
            fontWeight="500"
            onDoubleClick={() => startEditingTextBox(textBox.id)}
            style={{ cursor: "text", userSelect: "none", pointerEvents: "none" }}
          >
            {line}
          </text>
        ))}
        {isSelected && (
          <>
            {/* Northwest handle */}
            <circle
              cx={textBox.x - textBox.width / 2}
              cy={textBox.y - textBox.height / 2}
              r={6}
              fill="white"
              stroke="var(--color-ring)"
              strokeWidth={2}
              onMouseDown={(e) => handleResizeHandleMouseDown(e, textBox.id, "nw")}
              onTouchStart={(e) => handleResizeHandleTouchStart(e, textBox.id, "nw")}
              style={{ cursor: "nwse-resize", touchAction: "none" }}
            />
            {/* Northeast handle */}
            <circle
              cx={textBox.x + textBox.width / 2}
              cy={textBox.y - textBox.height / 2}
              r={6}
              fill="white"
              stroke="var(--color-ring)"
              strokeWidth={2}
              onMouseDown={(e) => handleResizeHandleMouseDown(e, textBox.id, "ne")}
              onTouchStart={(e) => handleResizeHandleTouchStart(e, textBox.id, "ne")}
              style={{ cursor: "nesw-resize", touchAction: "none" }}
            />
            {/* Southwest handle */}
            <circle
              cx={textBox.x - textBox.width / 2}
              cy={textBox.y + textBox.height / 2}
              r={6}
              fill="white"
              stroke="var(--color-ring)"
              strokeWidth={2}
              onMouseDown={(e) => handleResizeHandleMouseDown(e, textBox.id, "sw")}
              onTouchStart={(e) => handleResizeHandleTouchStart(e, textBox.id, "sw")}
              style={{ cursor: "nesw-resize", touchAction: "none" }}
            />
            {/* Southeast handle */}
            <circle
              cx={textBox.x + textBox.width / 2}
              cy={textBox.y + textBox.height / 2}
              r={6}
              fill="white"
              stroke="var(--color-ring)"
              strokeWidth={2}
              onMouseDown={(e) => handleResizeHandleMouseDown(e, textBox.id, "se")}
              onTouchStart={(e) => handleResizeHandleTouchStart(e, textBox.id, "se")}
              style={{ cursor: "nwse-resize", touchAction: "none" }}
            />
          </>
        )}
      </g>
    )
  }

  return (
    <div className="relative w-full h-full">
      {/* Controls - Made mobile-friendly with larger touch targets */}
      <div className="absolute top-2 right-2 md:top-4 md:right-4 z-10 flex flex-col gap-2">
        <Button
          size="icon"
          onClick={onUndo}
          disabled={!canUndo}
          variant="secondary"
          className="h-12 w-12 md:h-10 md:w-10"
          title="Undo"
        >
          <Undo className="h-5 w-5 md:h-4 md:w-4" />
        </Button>
        <Button
          size="icon"
          onClick={openTextBoxDialog}
          variant="secondary"
          className="h-12 w-12 md:h-10 md:w-10"
          title="Add Text Box"
        >
          <Type className="h-5 w-5 md:h-4 md:w-4" />
        </Button>
        <Button size="icon" onClick={handleZoomIn} variant="secondary" className="h-12 w-12 md:h-10 md:w-10">
          <ZoomIn className="h-5 w-5 md:h-4 md:w-4" />
        </Button>
        <Button size="icon" onClick={handleZoomOut} variant="secondary" className="h-12 w-12 md:h-10 md:w-10">
          <ZoomOut className="h-5 w-5 md:h-4 md:w-4" />
        </Button>
      </div>

      {/* Node controls - Made responsive for mobile */}
      {selectedNode && (
        <div className="absolute top-2 left-2 md:top-4 md:left-4 z-10 flex flex-col md:flex-row gap-2 bg-card p-2 md:p-3 rounded-lg border shadow-lg max-w-[calc(100vw-6rem)]">
          <Button
            size="sm"
            onClick={() => addChildNode(selectedNode)}
            variant="default"
            className="h-10 md:h-9 text-sm"
          >
            <Plus className="h-4 w-4 mr-1" />
            {"Add"}
          </Button>
          {selectedNode !== treeData.rootId && (
            <Button
              size="sm"
              onClick={() => deleteNode(selectedNode)}
              variant="destructive"
              className="h-10 md:h-9 text-sm"
            >
              <Trash2 className="h-4 w-4 mr-1" />
              {"Delete"}
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => startEditing(selectedNode)}
            variant="secondary"
            className="h-10 md:h-9 text-sm"
          >
            <Edit className="h-4 w-4 mr-1" />
            {"Edit"}
          </Button>
        </div>
      )}

      {selectedTextBox && (
        <div className="absolute top-2 left-2 md:top-4 md:left-4 z-10 flex flex-col md:flex-row gap-2 bg-card p-2 md:p-3 rounded-lg border shadow-lg max-w-[calc(100vw-6rem)]">
          <Button
            size="sm"
            onClick={() => startEditingTextBox(selectedTextBox)}
            variant="default"
            className="h-10 md:h-9 text-sm"
          >
            <Edit className="h-4 w-4 mr-1" />
            {"Edit"}
          </Button>
          <Button
            size="sm"
            onClick={() => deleteTextBox(selectedTextBox)}
            variant="destructive"
            className="h-10 md:h-9 text-sm"
          >
            <Trash2 className="h-4 w-4 mr-1" />
            {"Delete"}
          </Button>
        </div>
      )}

      {/* Edit dialog - Made responsive for mobile */}
      {editingNode && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 bg-card p-4 md:p-6 rounded-lg border shadow-xl w-[90vw] max-w-[400px]">
          <h3 className="text-base md:text-lg font-semibold mb-3 md:mb-4">
            {treeData.nodes[editingNode].type === "root" ? "Edit Names (one per line)" : "Edit Name"}
          </h3>
          {treeData.nodes[editingNode].type === "root" ? (
            <textarea
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setEditingNode(null)
              }}
              placeholder="Enter names (one per line)"
              autoFocus
              className="w-full mb-3 md:mb-4 p-3 border rounded-md min-h-[120px] resize-y text-base"
              rows={4}
            />
          ) : (
            <Input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveEdit()
                if (e.key === "Escape") setEditingNode(null)
              }}
              placeholder="Enter name"
              autoFocus
              className="mb-3 md:mb-4 h-12 text-base"
            />
          )}
          <div className="flex gap-2">
            <Button onClick={saveEdit} size="sm" className="flex-1 h-10">
              {"Save"}
            </Button>
            <Button onClick={() => setEditingNode(null)} size="sm" variant="outline" className="flex-1 h-10">
              {"Cancel"}
            </Button>
          </div>
        </div>
      )}

      {showTextBoxDialog && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 bg-card p-4 md:p-6 rounded-lg border shadow-xl w-[90vw] max-w-[400px]">
          <h3 className="text-base md:text-lg font-semibold mb-4">{"Add Text Box"}</h3>
          <div className="space-y-4">
            <div>
              <Label htmlFor="text" className="text-sm mb-2 block">
                {"Text"}
              </Label>
              <textarea
                id="text"
                value={textBoxForm.text}
                onChange={(e) => setTextBoxForm({ ...textBoxForm, text: e.target.value })}
                placeholder="Enter text"
                className="w-full p-3 border rounded-md min-h-[80px] resize-y text-base"
                rows={3}
              />
            </div>
            <div>
              <Label htmlFor="shape" className="text-sm mb-2 block">
                {"Shape"}
              </Label>
              <select
                id="shape"
                value={textBoxForm.shape}
                onChange={(e) => setTextBoxForm({ ...textBoxForm, shape: e.target.value as "square" | "oval" })}
                className="w-full p-3 border rounded-md text-base h-12"
              >
                <option value="oval">{"Oval"}</option>
                <option value="square">{"Square"}</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="bgColor" className="text-sm mb-2 block">
                  {"Background"}
                </Label>
                <input
                  id="bgColor"
                  type="color"
                  value={textBoxForm.backgroundColor}
                  onChange={(e) => setTextBoxForm({ ...textBoxForm, backgroundColor: e.target.value })}
                  className="w-full h-12 border rounded-md cursor-pointer"
                />
              </div>
              <div>
                <Label htmlFor="textColor" className="text-sm mb-2 block">
                  {"Text Color"}
                </Label>
                <input
                  id="textColor"
                  type="color"
                  value={textBoxForm.textColor}
                  onChange={(e) => setTextBoxForm({ ...textBoxForm, textColor: e.target.value })}
                  className="w-full h-12 border rounded-md cursor-pointer"
                />
              </div>
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <Button onClick={addTextBox} size="sm" className="flex-1 h-10">
              {"Add"}
            </Button>
            <Button onClick={() => setShowTextBoxDialog(false)} size="sm" variant="outline" className="flex-1 h-10">
              {"Cancel"}
            </Button>
          </div>
        </div>
      )}

      {editingTextBox && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 bg-card p-4 md:p-6 rounded-lg border shadow-xl w-[90vw] max-w-[400px]">
          <h3 className="text-base md:text-lg font-semibold mb-4">{"Edit Text Box"}</h3>
          <div className="space-y-4">
            <div>
              <Label htmlFor="edit-text" className="text-sm mb-2 block">
                {"Text"}
              </Label>
              <textarea
                id="edit-text"
                value={textBoxForm.text}
                onChange={(e) => setTextBoxForm({ ...textBoxForm, text: e.target.value })}
                placeholder="Enter text"
                className="w-full p-3 border rounded-md min-h-[80px] resize-y text-base"
                rows={3}
              />
            </div>
            <div>
              <Label htmlFor="edit-shape" className="text-sm mb-2 block">
                {"Shape"}
              </Label>
              <select
                id="edit-shape"
                value={textBoxForm.shape}
                onChange={(e) => setTextBoxForm({ ...textBoxForm, shape: e.target.value as "square" | "oval" })}
                className="w-full p-3 border rounded-md text-base h-12"
              >
                <option value="oval">{"Oval"}</option>
                <option value="square">{"Square"}</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="edit-bgColor" className="text-sm mb-2 block">
                  {"Background"}
                </Label>
                <input
                  id="edit-bgColor"
                  type="color"
                  value={textBoxForm.backgroundColor}
                  onChange={(e) => setTextBoxForm({ ...textBoxForm, backgroundColor: e.target.value })}
                  className="w-full h-12 border rounded-md cursor-pointer"
                />
              </div>
              <div>
                <Label htmlFor="edit-textColor" className="text-sm mb-2 block">
                  {"Text Color"}
                </Label>
                <input
                  id="edit-textColor"
                  type="color"
                  value={textBoxForm.textColor}
                  onChange={(e) => setTextBoxForm({ ...textBoxForm, textColor: e.target.value })}
                  className="w-full h-12 border rounded-md cursor-pointer"
                />
              </div>
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <Button onClick={saveTextBoxEdit} size="sm" className="flex-1 h-10">
              {"Save"}
            </Button>
            <Button onClick={() => setEditingTextBox(null)} size="sm" variant="outline" className="flex-1 h-10">
              {"Cancel"}
            </Button>
          </div>
        </div>
      )}

      {/* SVG Canvas - Added touch event handlers */}
      <svg
        ref={svgRef}
        className="w-full h-full"
        viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width / zoom} ${viewBox.height / zoom}`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{ cursor: isPanning ? "grabbing" : "grab", touchAction: "none" }}
      >
        {/* Render branches first */}
        {Object.values(treeData.nodes).map(renderBranch)}

        {/* Render nodes */}
        {Object.values(treeData.nodes).map(renderNode)}

        {(treeData.textBoxes || []).map(renderTextBox)}
      </svg>

      {/* Instructions - Made responsive and touch-friendly */}
      <div className="absolute bottom-2 left-2 md:bottom-4 md:left-4 bg-card/90 p-2 md:p-3 rounded-lg border text-xs md:text-sm text-muted-foreground max-w-[calc(100vw-1rem)] md:max-w-none">
        <p className="hidden md:block">
          {"Click to select • Double-click name to edit • Drag to move • Shift+Drag to pan"}
        </p>
        <p className="md:hidden">{"Long-press to select • Pinch to zoom • Drag to move or pan"}</p>
      </div>
    </div>
  )
}
