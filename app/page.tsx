"use client";

import { useEffect, useState } from "react";
import { TreeCanvas } from "@/components/tree-canvas";
import type { TreeData } from "@/lib/tree-types";
import {
  loadTreeData,
  saveTreeData,
  getDefaultTreeData,
} from "@/lib/tree-storage";
import { Button } from "@/components/ui/button";
import { Download, Upload } from "lucide-react";

export default function FamilyTreePage() {
  const [treeData, setTreeData] = useState<TreeData | null>(null);
  const [history, setHistory] = useState<TreeData[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  useEffect(() => {
    const loaded = loadTreeData();
    const initialData = loaded || getDefaultTreeData();
    setTreeData(initialData);
    setHistory([initialData]);
    setHistoryIndex(0);
  }, []);

  useEffect(() => {
    if (treeData) {
      saveTreeData(treeData);
    }
  }, [treeData]);

  const handleUndo = () => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      setHistoryIndex(newIndex);
      setTreeData(history[newIndex]);
    }
  };

  const handleTreeDataChange = (newData: TreeData) => {
    // Remove any future history if we're not at the end
    const newHistory = history.slice(0, historyIndex + 1);
    // Add new state to history
    newHistory.push(newData);
    // Limit history to last 50 states to prevent memory issues
    if (newHistory.length > 50) {
      newHistory.shift();
    } else {
      setHistoryIndex(historyIndex + 1);
    }
    setHistory(newHistory);
    setTreeData(newData);
  };

  const importTree = () => {
    window.print();
  };

  if (!treeData) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-lg text-muted-foreground">{"Loading..."}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen">
      <header className="border-b bg-card px-3 py-3 md:px-6 md:py-4 no-print">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg md:text-2xl font-bold text-balance">
              {"شجرة العائلة"}
            </h1>
            <p className="text-xs md:text-sm text-muted-foreground hidden sm:block">
              {"شجرة عائلية بالكامل"}
            </p>
          </div>
          <div className="flex gap-1 md:gap-2">
            <Button
              onClick={importTree}
              variant="outline"
              size="sm"
              className="h-9 px-2 md:px-3 bg-transparent"
            >
              <Upload className="h-4 w-4 md:mr-2" />
              <span className="hidden md:inline">{"تصدير"}</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-hidden">
        <TreeCanvas
          treeData={treeData}
          onTreeDataChange={handleTreeDataChange}
          onUndo={handleUndo}
          canUndo={historyIndex > 0}
        />
      </main>
    </div>
  );
}
