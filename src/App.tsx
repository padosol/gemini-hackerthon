import React, { useState, useEffect, useRef } from "react";
import { 
  Sparkles, 
  Film, 
  MousePointer, 
  Move, 
  Settings, 
  Play, 
  Check, 
  RotateCcw, 
  HelpCircle, 
  PenTool, 
  MessageSquare, 
  Download, 
  LayoutGrid, 
  Share2, 
  Maximize2, 
  ArrowRight, 
  ArrowLeft,
  Layers, 
  AlertCircle, 
  Tv, 
  RefreshCw, 
  Trash2, 
  Type as FontIcon, 
  Plus, 
  FileText, 
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Eye,
  Info,
  X
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { SCENARIO_PRESETS, ScenarioPreset } from "./presets";
import { PanelData, LayoutCoords, ProjectData, SpeechBubble, SpeechBubbleShape } from "./types";

export default function App() {
  // Navigation & Workspace State
  const [currentStage, setCurrentStage] = useState<"input" | "editor">("input");
  
  // Inputs
  const [scenario, setScenario] = useState("");
  const [characterGuide, setCharacterGuide] = useState("");
  const [selectedPresetId, setSelectedPresetId] = useState<string>("");
  
  // Project State
  const [panels, setPanels] = useState<PanelData[]>([]);
  const [selectedPanelIndex, setSelectedPanelIndex] = useState<number>(0);
  const [projectName, setProjectName] = useState("새 웹툰 프로젝트");
  
  // App UX States
  const [isParsingScenario, setIsParsingScenario] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  
  // Appending Panels ("이어서 그리기") States
  const [isAppendModalOpen, setIsAppendModalOpen] = useState(false);
  const [appendScenario, setAppendScenario] = useState("");
  const [isAppendingScenario, setIsAppendingScenario] = useState(false);
  
  // Ref for canvas elements to calculate drag bounds
  const containerRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Helper to ensure panel always has bubbles list (backward compatibility)
  const getPanelBubbles = (panel: PanelData): SpeechBubble[] => {
    if (panel.bubbles && panel.bubbles.length > 0) {
      return panel.bubbles;
    }
    if (panel.dialogue) {
      return [
        {
          id: `legacy_bubble_${panel.panel_number}`,
          text: panel.dialogue,
          x: panel.bubble_position?.x ?? 15,
          y: panel.bubble_position?.y ?? 70,
          width: panel.bubble_position?.width ?? 70,
          height: panel.bubble_position?.height ?? 18,
          shape: 'oval',
        },
      ];
    }
    return [];
  };

  // Helper to get high-resolution SVG path based on shape style
  const getBubblePath = (shape: SpeechBubbleShape): string => {
    switch (shape) {
      case 'oval':
        // A perfect cartoon speech bubble path (oval with a nice tail at bottom-left)
        return "M 12 50 C 12 25, 30 12, 50 12 C 70 12, 88 25, 88 50 C 88 72, 72 85, 52 87 C 46 88, 38 90, 24 93 C 28 85, 29 80, 26 77 C 16 72, 12 62, 12 50 Z";
      case 'shout':
        // Spiky dramatic action/shouting speech bubble path
        return "M 10 50 L 22 38 L 14 26 L 34 26 L 36 8 L 48 20 L 58 5 L 64 20 L 78 8 L 80 26 L 95 24 L 88 38 L 96 52 L 84 64 L 90 78 L 76 74 L 72 92 L 60 80 L 50 96 L 42 78 L 28 88 L 26 72 L 8 74 L 16 60 Z";
      case 'cloud':
        // Fluffy thought cloud path
        return "M 22 45 C 16 38, 16 22, 28 22 C 32 10, 52 10, 58 22 C 68 15, 80 15, 84 27 C 94 32, 94 48, 88 58 C 92 68, 86 82, 74 80 C 68 92, 48 92, 42 80 C 32 85, 22 82, 22 72 C 12 68, 12 52, 22 45 Z";
      case 'rectangle':
        // A clean modern narration box path with slight rounded corners
        return "M 8 12 L 92 12 L 95 16 L 95 84 L 92 88 L 8 88 L 5 84 L 5 16 Z";
      default:
        return "M 12 50 C 12 25, 30 12, 50 12 C 70 12, 88 25, 88 50 C 88 72, 72 85, 52 87 C 46 88, 38 90, 24 93 C 28 85, 29 80, 26 77 C 16 72, 12 62, 12 50 Z";
    }
  };

  // Drag & Resize State
  const [dragState, setDragState] = useState<{
    panelIndex: number;
    target: 'character' | 'bubble';
    bubbleId?: string;
    mode: 'move' | 'resize';
    anchor?: 'tl' | 'tr' | 'bl' | 'br';
    startX: number;
    startY: number;
    startCoords: LayoutCoords;
  } | null>(null);

  // Set default state with first preset to showcase the app
  useEffect(() => {
    applyPreset(SCENARIO_PRESETS[0]);
  }, []);

  // Handle Preset Application
  const applyPreset = (preset: ScenarioPreset) => {
    setSelectedPresetId(preset.id);
    setScenario(preset.scenario);
    setCharacterGuide(preset.characterGuide);
    setProjectName(`${preset.title} 콘티`);
  };

  // Drag and Drop global mouse handlers
  useEffect(() => {
    if (!dragState) return;

    const handleGlobalMouseMove = (e: MouseEvent) => {
      const { panelIndex, target, bubbleId, mode, anchor, startX, startY, startCoords } = dragState;
      const container = containerRefs.current[panelIndex];
      if (!container) return;

      const rect = container.getBoundingClientRect();
      
      // Calculate delta in pixels
      const deltaX_px = e.clientX - startX;
      const deltaY_px = e.clientY - startY;
      
      // Convert to percentage of container size (highly precise float for smooth dragging)
      const deltaX_pct = (deltaX_px / rect.width) * 100;
      const deltaY_pct = (deltaY_px / rect.height) * 100;

      const updatedPanels = [...panels];
      const panel = { ...updatedPanels[panelIndex] };

      let coords = { ...startCoords };
      const minSize = 10; // minimum size percentage

      if (mode === 'move') {
        // Prevent moving off limits
        coords.x = Math.max(0, Math.min(100 - coords.width, startCoords.x + deltaX_pct));
        coords.y = Math.max(0, Math.min(100 - coords.height, startCoords.y + deltaY_pct));
      } else if (mode === 'resize') {
        if (anchor === 'br') {
          coords.width = Math.max(minSize, Math.min(100 - coords.x, startCoords.width + deltaX_pct));
          coords.height = Math.max(minSize, Math.min(100 - coords.y, startCoords.height + deltaY_pct));
        } else if (anchor === 'tl') {
          const newX = Math.max(0, Math.min(startCoords.x + startCoords.width - minSize, startCoords.x + deltaX_pct));
          coords.width = startCoords.width - (newX - startCoords.x);
          coords.x = newX;

          const newY = Math.max(0, Math.min(startCoords.y + startCoords.height - minSize, startCoords.y + deltaY_pct));
          coords.height = startCoords.height - (newY - startCoords.y);
          coords.y = newY;
        } else if (anchor === 'tr') {
          const newY = Math.max(0, Math.min(startCoords.y + startCoords.height - minSize, startCoords.y + deltaY_pct));
          coords.height = startCoords.height - (newY - startCoords.y);
          coords.y = newY;
          coords.width = Math.max(minSize, Math.min(100 - coords.x, startCoords.width + deltaX_pct));
        } else if (anchor === 'bl') {
          const newX = Math.max(0, Math.min(startCoords.x + startCoords.width - minSize, startCoords.x + deltaX_pct));
          coords.width = startCoords.width - (newX - startCoords.x);
          coords.x = newX;
          coords.height = Math.max(minSize, Math.min(100 - coords.y, startCoords.height + deltaY_pct));
        }
      }

      // Keep decimals rounded to 2 digits for super smooth rendering without integer jump
      coords.x = Math.round(coords.x * 100) / 100;
      coords.y = Math.round(coords.y * 100) / 100;
      coords.width = Math.round(coords.width * 100) / 100;
      coords.height = Math.round(coords.height * 100) / 100;

      if (target === 'character') {
        panel.character_layout = coords;
      } else {
        const bubbles = getPanelBubbles(panel);
        const updatedBubbles = bubbles.map(b => {
          if (b.id === bubbleId) {
            return {
              ...b,
              x: coords.x,
              y: coords.y,
              width: coords.width,
              height: coords.height
            };
          }
          return b;
        });
        panel.bubbles = updatedBubbles;

        // Legacy fallback sync
        if (updatedBubbles.length > 0) {
          const first = updatedBubbles[0];
          panel.bubble_position = {
            x: Math.round(first.x),
            y: Math.round(first.y),
            width: Math.round(first.width),
            height: Math.round(first.height)
          };
          panel.dialogue = updatedBubbles.map(b => b.text).join('\n');
        }
      }

      updatedPanels[panelIndex] = panel;
      setPanels(updatedPanels);
    };

    const handleGlobalMouseUp = () => {
      setDragState(null);
    };

    window.addEventListener('mousemove', handleGlobalMouseMove);
    window.addEventListener('mouseup', handleGlobalMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [dragState, panels]);

  // Parallel Webtoon Storyboard image generation flow (FR-3 & FR-1)
  const generateImagesForPanels = async (parsedPanels: PanelData[]) => {
    // We update panels list with isGenerating=true
    const initialPanelsState = parsedPanels.map(p => ({
      ...p,
      isGenerating: true,
      error: undefined
    }));
    setPanels(initialPanelsState);

    // Fetch images in parallel
    initialPanelsState.forEach(async (panel, index) => {
      try {
        const response = await fetch("/api/generate-panel-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            visual_prompt: panel.visual_prompt,
            camera_angle: panel.camera_angle,
            characterGuide: characterGuide,
            panel_number: panel.panel_number
          })
        });

        if (!response.ok) {
          const errData = await response.json();
          throw new Error(errData.error || "Failed to generate image");
        }

        const data = await response.json();
        setPanels(prev => prev.map((p, i) => i === index ? {
          ...p,
          imageUrl: data.imageUrl,
          isGenerating: false
        } : p));
      } catch (err: any) {
        console.error(`Error generating image for Panel #${index + 1}:`, err);
        setPanels(prev => prev.map((p, i) => i === index ? {
          ...p,
          isGenerating: false,
          error: err.message || "작화 생성 실패"
        } : p));
      }
    });
  };

  // Parse Scenario and Start Flow
  const handleParseAndGenerate = async () => {
    if (!scenario.trim()) {
      setGlobalError("시나리오를 입력해주세요.");
      return;
    }

    setIsParsingScenario(true);
    setGlobalError(null);
    setCurrentStage("editor");

    try {
      // Step 1: Parse scenario into panel structure JSON (FR-1)
      const parseResponse = await fetch("/api/parse-scenario", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenario,
          characterGuide
        })
      });

      if (!parseResponse.ok) {
        const errData = await parseResponse.json();
        throw new Error(errData.error || "Scenario parsing failed");
      }

      const parseData = await parseResponse.json();
      if (!parseData.panels || parseData.panels.length === 0) {
        throw new Error("분해된 콘티 컷이 존재하지 않습니다. 시나리오 내용을 확인해주세요.");
      }

      // Set state and trigger parallel image generator (FR-3)
      setPanels(parseData.panels);
      setSelectedPanelIndex(0);
      await generateImagesForPanels(parseData.panels);

    } catch (err: any) {
      console.error(err);
      setGlobalError(err.message || "시나리오 분석 중 오류가 발생했습니다.");
      setCurrentStage("input");
    } finally {
      setIsParsingScenario(false);
    }
  };

  // Re-recommend angle & regenerate specific panel's artwork (FR-2 Specific Panel Targeting)
  const regenerateSinglePanel = async (index: number) => {
    const targetPanel = panels[index];
    if (!targetPanel) return;

    // Set panel generating state
    setPanels(prev => prev.map((p, i) => i === index ? { ...p, isGenerating: true, error: undefined } : p));

    try {
      const response = await fetch("/api/generate-panel-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visual_prompt: targetPanel.visual_prompt,
          camera_angle: targetPanel.camera_angle,
          characterGuide: characterGuide,
          panel_number: targetPanel.panel_number
        })
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "Failed to generate image");
      }

      const data = await response.json();
      setPanels(prev => prev.map((p, i) => i === index ? {
        ...p,
        imageUrl: data.imageUrl,
        isGenerating: false
      } : p));
    } catch (err: any) {
      console.error(`Error regenerating image for panel #${index + 1}:`, err);
      setPanels(prev => prev.map((p, i) => i === index ? {
        ...p,
        isGenerating: false,
        error: err.message || "작화 재생성 실패"
      } : p));
    }
  };

  // Apply default relative layouts (FR-2 Composition Shortcuts)
  const applyLayoutTemplate = (type: "left" | "center" | "right" | "wide") => {
    const updated = [...panels];
    const panel = { ...updated[selectedPanelIndex] };
    
    if (type === "left") {
      panel.character_layout = { x: 10, y: 15, width: 45, height: 75 };
      panel.bubble_position = { x: 55, y: 20, width: 35, height: 25 };
    } else if (type === "center") {
      panel.character_layout = { x: 25, y: 10, width: 50, height: 80 };
      panel.bubble_position = { x: 15, y: 75, width: 70, height: 15 };
    } else if (type === "right") {
      panel.character_layout = { x: 45, y: 15, width: 45, height: 75 };
      panel.bubble_position = { x: 10, y: 20, width: 35, height: 25 };
    } else if (type === "wide") {
      panel.character_layout = { x: 15, y: 30, width: 70, height: 60 };
      panel.bubble_position = { x: 20, y: 10, width: 60, height: 15 };
    }

    updated[selectedPanelIndex] = panel;
    setPanels(updated);
  };

  // Helper: start drag action
  const startDrag = (
    e: React.MouseEvent, 
    panelIndex: number, 
    target: 'character' | 'bubble', 
    bubbleId: string | undefined,
    mode: 'move' | 'resize', 
    anchor?: 'tl' | 'tr' | 'bl' | 'br'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    
    const panel = panels[panelIndex];
    let coords: LayoutCoords;
    if (target === 'character') {
      coords = panel.character_layout;
    } else {
      const bubbles = getPanelBubbles(panel);
      const bubble = bubbles.find(b => b.id === bubbleId);
      if (bubble) {
        coords = { x: bubble.x, y: bubble.y, width: bubble.width, height: bubble.height };
      } else {
        coords = panel.bubble_position || { x: 15, y: 70, width: 70, height: 18 };
      }
    }
    
    setDragState({
      panelIndex,
      target,
      bubbleId,
      mode,
      anchor,
      startX: e.clientX,
      startY: e.clientY,
      startCoords: { ...coords }
    });
  };

  // Add new speech bubble dynamically to a panel
  const handleAddSpeechBubble = (panelIdx: number) => {
    const updated = [...panels];
    const panel = { ...updated[panelIdx] };
    const currentBubbles = getPanelBubbles(panel);
    
    const newBubble: SpeechBubble = {
      id: `bubble_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      text: "여기에 대사를 입력하세요",
      x: 30 + (currentBubbles.length * 5) % 25, // cascading placement
      y: 40 + (currentBubbles.length * 5) % 25,
      width: 40,
      height: 16,
      shape: "oval"
    };
    
    panel.bubbles = [...currentBubbles, newBubble];
    panel.dialogue = panel.bubbles.map(b => b.text).join('\n');
    
    if (panel.bubbles.length > 0) {
      const first = panel.bubbles[0];
      panel.bubble_position = {
        x: Math.round(first.x),
        y: Math.round(first.y),
        width: Math.round(first.width),
        height: Math.round(first.height)
      };
    }
    
    updated[panelIdx] = panel;
    setPanels(updated);
  };

  // Remove a speech bubble dynamically from a panel
  const handleRemoveSpeechBubble = (panelIdx: number, bubbleId: string, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    
    const updated = [...panels];
    const panel = { ...updated[panelIdx] };
    const currentBubbles = getPanelBubbles(panel);
    
    if (currentBubbles.length <= 1) {
      if (!window.confirm("마지막 남은 말풍선입니다. 정말로 삭제하시겠습니까?")) {
        return;
      }
    }
    
    const filtered = currentBubbles.filter(b => b.id !== bubbleId);
    panel.bubbles = filtered;
    panel.dialogue = filtered.map(b => b.text).join('\n');
    
    if (filtered.length > 0) {
      const first = filtered[0];
      panel.bubble_position = {
        x: Math.round(first.x),
        y: Math.round(first.y),
        width: Math.round(first.width),
        height: Math.round(first.height)
      };
    } else {
      panel.dialogue = "";
    }
    
    updated[panelIdx] = panel;
    setPanels(updated);
  };

  // Update a single bubble's property (text or shape) dynamically
  const handleUpdateBubbleProp = (
    panelIdx: number, 
    bubbleId: string, 
    prop: 'text' | 'shape', 
    value: any
  ) => {
    const updated = [...panels];
    const panel = { ...updated[panelIdx] };
    const bubbles = getPanelBubbles(panel);
    
    const updatedBubbles = bubbles.map(b => {
      if (b.id === bubbleId) {
        return { ...b, [prop]: value };
      }
      return b;
    });
    
    panel.bubbles = updatedBubbles;
    panel.dialogue = updatedBubbles.map(b => b.text).join('\n');
    
    // Legacy sync
    if (updatedBubbles.length > 0) {
      const first = updatedBubbles[0];
      panel.bubble_position = {
        x: Math.round(first.x),
        y: Math.round(first.y),
        width: Math.round(first.width),
        height: Math.round(first.height)
      };
    }
    
    updated[panelIdx] = panel;
    setPanels(updated);
  };

  // Reset current workspace to input screen
  const handleResetWorkspace = () => {
    if (window.confirm("현재 작업 중인 콘티가 초기화됩니다. 계속하시겠습니까?")) {
      setPanels([]);
      setCurrentStage("input");
    }
  };

  // Move panel up in sequence
  const movePanelUp = (idx: number, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (idx === 0) return;
    const updated = [...panels];
    const temp = updated[idx];
    updated[idx] = updated[idx - 1];
    updated[idx - 1] = temp;

    // Update panel numbering to match the new order
    const renumbered = updated.map((panel, i) => ({
      ...panel,
      panel_number: i + 1
    }));

    setPanels(renumbered);
    if (selectedPanelIndex === idx) {
      setSelectedPanelIndex(idx - 1);
    } else if (selectedPanelIndex === idx - 1) {
      setSelectedPanelIndex(idx);
    }
  };

  // Move panel down in sequence
  const movePanelDown = (idx: number, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (idx === panels.length - 1) return;
    const updated = [...panels];
    const temp = updated[idx];
    updated[idx] = updated[idx + 1];
    updated[idx + 1] = temp;

    // Update panel numbering to match the new order
    const renumbered = updated.map((panel, i) => ({
      ...panel,
      panel_number: i + 1
    }));

    setPanels(renumbered);
    if (selectedPanelIndex === idx) {
      setSelectedPanelIndex(idx + 1);
    } else if (selectedPanelIndex === idx + 1) {
      setSelectedPanelIndex(idx);
    }
  };

  // Generate images only for newly appended panels (supporting '이어서 그리기')
  const generateImagesForSpecificPanels = async (newPanels: PanelData[], startIndex: number) => {
    newPanels.forEach(async (panel, index) => {
      const globalIndex = startIndex + index;
      try {
        const response = await fetch("/api/generate-panel-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            visual_prompt: panel.visual_prompt,
            camera_angle: panel.camera_angle,
            characterGuide: characterGuide,
            panel_number: panel.panel_number
          })
        });

        if (!response.ok) {
          const errData = await response.json();
          throw new Error(errData.error || "Failed to generate image");
        }

        const data = await response.json();
        setPanels(prev => prev.map((p, i) => i === globalIndex ? {
          ...p,
          imageUrl: data.imageUrl,
          isGenerating: false
        } : p));
      } catch (err: any) {
        console.error(`Error generating image for Panel #${globalIndex + 1}:`, err);
        setPanels(prev => prev.map((p, i) => i === globalIndex ? {
          ...p,
          isGenerating: false,
          error: err.message || "작화 생성 실패"
        } : p));
      }
    });
  };

  // Append scenario to current panels
  const handleAppendScenario = async () => {
    if (!appendScenario.trim()) return;
    setIsAppendingScenario(true);
    try {
      const parseResponse = await fetch("/api/parse-scenario", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenario: appendScenario,
          characterGuide,
          previousPanels: panels // Pass existing panels as context!
        })
      });

      if (!parseResponse.ok) {
        const errData = await parseResponse.json();
        throw new Error(errData.error || "Scenario parsing failed");
      }

      const parseData = await parseResponse.json();
      if (!parseData.panels || parseData.panels.length === 0) {
        throw new Error("분해된 콘티 컷이 존재하지 않습니다. 추가 시나리오 내용을 확인해주세요.");
      }

      const startIndex = panels.length;
      const renumberedNewPanels = parseData.panels.map((p: PanelData, i: number) => ({
        ...p,
        panel_number: startIndex + i + 1,
        isGenerating: true,
        error: undefined
      }));

      // Combine existing panels with new ones
      setPanels(prev => [...prev, ...renumberedNewPanels]);
      setSelectedPanelIndex(startIndex);
      setIsAppendModalOpen(false);
      setAppendScenario("");

      // Start generation for new ones
      await generateImagesForSpecificPanels(renumberedNewPanels, startIndex);
    } catch (err: any) {
      alert(err.message || "시나리오 추가 중 오류가 발생했습니다.");
    } finally {
      setIsAppendingScenario(false);
    }
  };

  // Append manual empty panel
  const handleAppendEmptyPanel = () => {
    const newIndex = panels.length;
    const newPanel: PanelData = {
      panel_number: newIndex + 1,
      camera_angle: "Medium Shot",
      character_layout: { x: 25, y: 10, width: 50, height: 80 },
      dialogue: "",
      bubble_position: { x: 15, y: 75, width: 70, height: 15 },
      visual_prompt: "character action storyboard sketch",
      isGenerating: false,
    };

    setPanels(prev => [...prev, newPanel]);
    setSelectedPanelIndex(newIndex);
    setIsAppendModalOpen(false);
  };

  // Delete a specific panel from the sequence
  const handleDeletePanel = (idx: number, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }

    if (!window.confirm(`선택한 #${idx + 1}번째 콘티 컷을 삭제하시겠습니까?`)) {
      return;
    }

    const updated = panels.filter((_, i) => i !== idx);
    
    // Renumber remaining panels
    const renumbered = updated.map((panel, i) => ({
      ...panel,
      panel_number: i + 1
    }));

    setPanels(renumbered);

    // Adjust selected index safely
    if (renumbered.length === 0) {
      setSelectedPanelIndex(0);
      setCurrentStage("input"); // Go back to input if no panels remain
    } else {
      if (selectedPanelIndex >= renumbered.length) {
        setSelectedPanelIndex(renumbered.length - 1);
      } else if (selectedPanelIndex === idx) {
        setSelectedPanelIndex(Math.max(0, idx - 1));
      } else if (selectedPanelIndex > idx) {
        setSelectedPanelIndex(selectedPanelIndex - 1);
      }
    }
  };

  // Export JSON Schema
  const handleExportJSON = () => {
    const exportData = {
      project_title: projectName,
      character_guide: characterGuide,
      original_scenario: scenario,
      panels: panels.map(p => ({
        panel_number: p.panel_number,
        camera_angle: p.camera_angle,
        dialogue: p.dialogue,
        character_layout_percentages: p.character_layout,
        bubble_position_percentages: p.bubble_position,
        bubbles: getPanelBubbles(p),
        visual_prompt: p.visual_prompt
      }))
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${projectName.replace(/\s+/g, "_")}_storyboard.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Trigger browser print to allow saving complete webtoon storyboard vertical view as PDF
  const handleDownloadPDF = () => {
    window.print();
  };

  const selectedPanel = panels[selectedPanelIndex];

  return (
    <div className={`${currentStage === "editor" ? "h-screen overflow-hidden" : "min-h-screen overflow-y-auto"} flex flex-col bg-[#0A0A0A] text-gray-200 font-sans selection:bg-blue-600 selection:text-white antialiased`}>
      
      {/* HEADER BAR (Professional Polish style) */}
      <header className="h-14 border-b border-gray-800 bg-[#1A1A1A] sticky top-0 z-50 px-6 flex items-center justify-between shrink-0 print:hidden">
        <div className="flex items-center gap-4">
          {currentStage === "editor" && (
            <button
              onClick={handleResetWorkspace}
              className="p-1.5 bg-[#252525] hover:bg-rose-950/80 hover:text-rose-200 text-gray-400 hover:border-rose-900 rounded border border-gray-700 transition-colors cursor-pointer flex items-center justify-center mr-1"
              title="프로젝트 초기화 (처음으로)"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="w-8 h-8 bg-blue-600 rounded flex items-center justify-center font-bold text-white shadow-md shadow-blue-500/10">
            M
          </div>
          <div className="flex items-baseline gap-2">
            <h1 className="text-sm md:text-base font-semibold tracking-tight text-white">
              Mangstoon AI
            </h1>
            <span className="text-gray-600 font-normal text-xs">/</span>
            <span className="text-xs text-gray-400 font-mono hidden sm:inline">{projectName || "Episode Draft"}</span>
          </div>
        </div>

        {/* Global Actions */}
        <div className="flex items-center gap-3">
          {currentStage === "editor" && (
            <div className="flex items-center gap-2">
              <button
                onClick={handleExportJSON}
                className="px-3 py-1.5 border border-gray-700 bg-[#1A1A1A] hover:bg-gray-800 text-gray-300 rounded text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>JSON 내보내기</span>
              </button>
              <button
                onClick={handleDownloadPDF}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>PDF 인쇄/저장</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* STAGE 1: INPUT AND PRESETS VIEW */}
      {currentStage === "input" && (
        <main className="max-w-6xl mx-auto w-full px-6 py-10 flex-1">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-1.5 bg-[#252525] text-blue-400 px-3 py-1 rounded-full border border-gray-700 text-xs font-semibold mb-4"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>웹툰 프리 프로덕션 혁신</span>
            </motion.div>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-white mb-3">
              줄글 시나리오를 <br className="sm:hidden" />
              <span className="bg-gradient-to-r from-blue-400 to-indigo-300 bg-clip-text text-transparent">고품질 웹툰 콘티</span>로 혁신하다
            </h1>
            <p className="text-sm text-gray-400 leading-relaxed">
              시나리오를 입력하는 즉시 스크롤뷰 최적 연출 연산, 인물/대사 레이아웃 설계, 그리고 주인공 태그 기반 일관성 있는 러프 콘티 작화까지 5분 이내에 완료합니다.
            </p>
          </div>

          {/* Preset Selector */}
          <section className="mb-10">
            <h3 className="text-xs uppercase tracking-widest text-gray-500 font-bold mb-3 flex items-center gap-2">
              <Film className="w-4 h-4 text-blue-400" />
              <span>실전 장르별 시나리오 프리셋 테스트</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {SCENARIO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => applyPreset(preset)}
                  className={`text-left p-4 rounded border transition-all relative overflow-hidden group cursor-pointer ${
                    selectedPresetId === preset.id
                      ? "bg-[#1A1A1A] border-blue-500/80 shadow-lg"
                      : "bg-[#1A1A1A]/40 border-gray-800 hover:border-gray-700 hover:bg-[#1A1A1A]/80"
                  }`}
                >
                  {selectedPresetId === preset.id && (
                    <div className="absolute top-0 right-0 bg-blue-600 text-white text-[10px] px-2 py-0.5 rounded-bl font-bold">
                      선택됨
                    </div>
                  )}
                  <span className="text-[10px] uppercase font-mono text-blue-400 font-bold block mb-1">
                    {preset.genre}
                  </span>
                  <h3 className="font-semibold text-white group-hover:text-blue-300 transition-colors">
                    {preset.title}
                  </h3>
                  <p className="text-xs text-gray-400 mt-1.5 line-clamp-2">
                    {preset.scenario}
                  </p>
                </button>
              ))}
            </div>
          </section>

          {/* Input Form Card */}
          <div className="bg-[#1A1A1A] border border-gray-800 rounded-xl p-6 md:p-8 shadow-xl">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              
              {/* Left Column: Scenario Input */}
              <div className="lg:col-span-7 flex flex-col gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-200 mb-2 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-400" />
                    <span>줄글 시나리오 입력 (Scenario)</span>
                  </label>
                  <textarea
                    value={scenario}
                    onChange={(e) => {
                      setScenario(e.target.value);
                      setSelectedPresetId("");
                    }}
                    placeholder="웹툰으로 변환할 줄거리나 스크립트를 입력해 주세요..."
                    className="w-full h-80 bg-[#0F0F0F] border border-gray-700 hover:border-gray-600 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded p-4 text-gray-100 placeholder-gray-600 text-sm focus:outline-none transition-all resize-none font-sans leading-relaxed"
                  />
                  <div className="flex justify-between items-center mt-2 text-xs text-gray-500 font-mono">
                    <span>공백 포함 {scenario.length}자</span>
                    <span>최대 100,000자 지원</span>
                  </div>
                </div>
              </div>

              {/* Right Column: Character Guide */}
              <div className="lg:col-span-5 flex flex-col justify-between gap-6">
                <div className="flex flex-col gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-200 mb-2 flex items-center gap-2">
                      <PenTool className="w-4 h-4 text-blue-400" />
                      <span>주인공 고유 작화 캐릭터 가이드 (Tags)</span>
                    </label>
                    <p className="text-xs text-gray-400 mb-3">
                      각 컷의 작화 생성 시 고유의 외모적 일관성(Consistency)을 유지하기 위해 사용될 핵심 외모 묘사 태그를 설정해 주세요.
                    </p>
                    <textarea
                      value={characterGuide}
                      onChange={(e) => setCharacterGuide(e.target.value)}
                      placeholder="예: 20세 잘생긴 한국인 남성, 곱슬거리는 검은 머리, 빨간색 바람막이 점퍼, 강렬하고 어두운 눈빛"
                      className="w-full h-32 bg-[#0F0F0F] border border-gray-700 hover:border-gray-600 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded p-4 text-gray-100 placeholder-gray-600 text-xs focus:outline-none transition-all resize-none font-mono"
                    />
                  </div>

                  {/* Character tag chips helper */}
                  <div>
                    <span className="text-xs text-gray-400 block mb-2 font-medium">추천 태그 조합 클릭 가이드</span>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        "은발", "젖은 머리", "교복", "후드티", "가죽 재킷",
                        "차가운 미소", "빛나는 푸른 눈", "고글", "트렌치 코트"
                      ].map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => {
                            const current = characterGuide.trim();
                            const separator = current ? ", " : "";
                            setCharacterGuide(current + separator + tag);
                          }}
                          className="text-[10px] bg-[#252525] hover:bg-blue-950/40 text-gray-300 hover:text-blue-300 px-2.5 py-1 rounded border border-gray-700 hover:border-blue-800 transition-all cursor-pointer"
                        >
                          +{tag}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Important Technical Reminder */}
                <div className="bg-[#0F0F0F] p-4 rounded border border-gray-800 flex gap-3 text-xs text-gray-400">
                  <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-gray-300 block mb-0.5">러프 콘티 작화 스타일 가이드</span>
                    연필로 대충 그린 느낌을 위해 <code className="text-blue-300 font-mono">rough pencil sketch, messy pencil strokes, graphite texture</code> 프롬프트 엔진이 내부적으로 자동 고정 합성됩니다.
                  </div>
                </div>
              </div>

            </div>

            {/* Error Message display */}
            {globalError && (
              <div className="mt-6 bg-rose-950/40 border border-rose-900 text-rose-200 text-sm p-4 rounded flex items-center gap-3">
                <AlertCircle className="w-5 h-5 text-rose-400" />
                <span>{globalError}</span>
              </div>
            )}

            {/* Submit Action */}
            <div className="mt-8 flex justify-end border-t border-gray-800 pt-6">
              <button
                onClick={handleParseAndGenerate}
                disabled={isParsingScenario}
                className="w-full sm:w-auto flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-800 text-white font-medium px-8 py-4 rounded transition-all shadow-lg shadow-blue-500/10 disabled:cursor-not-allowed cursor-pointer text-sm"
              >
                <span>콘티 연출 및 작화 자동 생성 시작</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

          </div>
        </main>
      )}

      {/* STAGE 2: STUDIO WORKSPACE & EDITOR */}
      {currentStage === "editor" && (
        <div className="flex flex-1 overflow-hidden">
          
          {/* LEFT SIDEBAR: PANEL THUMBNAIL LIST */}
          <aside className="w-64 border-r border-gray-800 bg-[#1A1A1A] flex flex-col shrink-0 print:hidden">
            <div className="p-4 border-b border-gray-800">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold uppercase tracking-widest text-gray-500 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-400" />
                  <span>스토리 컷 분할 ({panels.length} Cuts)</span>
                </h3>
                {isParsingScenario && (
                  <RefreshCw className="w-3.5 h-3.5 text-blue-400 animate-spin" />
                )}
              </div>
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="w-full bg-[#0F0F0F] text-xs font-medium text-gray-200 border border-gray-700 rounded px-2.5 py-1.5 focus:outline-none focus:border-blue-600 transition-all font-mono"
              />
            </div>

            {/* Loading Parsing Slate */}
            {isParsingScenario && panels.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-gray-500">
                <RefreshCw className="w-8 h-8 text-blue-500 animate-spin mb-3" />
                <p className="text-xs font-medium text-gray-300">시나리오 문장 파싱 중...</p>
                <p className="text-[10px] text-gray-500 mt-1">인물과 공간, 연출 의도를 컷 단위로 완벽하게 쪼개고 있습니다.</p>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {panels.map((panel, idx) => {
                  const isSelected = selectedPanelIndex === idx;
                  return (
                    <div
                      key={panel.panel_number}
                      onClick={() => setSelectedPanelIndex(idx)}
                      className={`w-full text-left p-2 rounded transition-all flex gap-2 cursor-pointer relative group/item ${
                        isSelected
                          ? "bg-[#252525] border-2 border-blue-500 ring-4 ring-blue-500/10"
                          : "bg-[#1A1A1A]/40 border border-gray-800/60 hover:border-gray-700 hover:bg-[#1A1A1A]/80"
                      }`}
                    >
                      {/* Image Preview Container */}
                      <div className="w-16 h-20 bg-[#0F0F0F] border border-gray-800 rounded relative overflow-hidden shrink-0 flex items-center justify-center">
                        {panel.isGenerating ? (
                          <div className="absolute inset-0 bg-black/80 flex items-center justify-center">
                            <RefreshCw className="w-4 h-4 text-blue-500 animate-spin" />
                          </div>
                        ) : panel.imageUrl ? (
                          <img
                            src={panel.imageUrl}
                            alt={`Panel #${panel.panel_number}`}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="text-[9px] text-gray-600 font-mono text-center px-1">
                            {panel.error ? "오류" : "작화 대기"}
                          </div>
                        )}
                        <span className="absolute bottom-1 left-1 bg-black/80 text-white font-mono text-[8px] px-1 py-0.5 rounded">
                          #{panel.panel_number}
                        </span>
                      </div>

                      {/* Panel Summary Info */}
                      <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5 pr-6">
                        <div>
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="text-[9px] font-mono bg-[#252525] text-gray-300 px-1 py-0.5 rounded font-medium truncate">
                              {panel.camera_angle}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-400 font-medium line-clamp-2 leading-relaxed">
                            {panel.dialogue || "(대사 없음 - 지문 연출)"}
                          </p>
                        </div>
                        <span className="text-[8px] text-gray-500 font-mono truncate">
                          X:{panel.character_layout.x}% Y:{panel.character_layout.y}%
                        </span>
                      </div>

                      {/* Reorder Buttons Overlay */}
                      <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex flex-col gap-1 opacity-0 group-hover/item:opacity-100 transition-opacity bg-[#1A1A1A]/95 p-1 rounded border border-gray-700/80 z-10">
                        <button
                          onClick={(e) => movePanelUp(idx, e)}
                          disabled={idx === 0}
                          className="p-1 hover:bg-[#252525] text-gray-400 hover:text-white rounded disabled:opacity-30 disabled:hover:bg-transparent disabled:text-gray-600 transition-colors cursor-pointer"
                          title="위로 이동"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => movePanelDown(idx, e)}
                          disabled={idx === panels.length - 1}
                          className="p-1 hover:bg-[#252525] text-gray-400 hover:text-white rounded disabled:opacity-30 disabled:hover:bg-transparent disabled:text-gray-600 transition-colors cursor-pointer"
                          title="아래로 이동"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => handleDeletePanel(idx, e)}
                          className="p-1 hover:bg-rose-950/60 text-gray-400 hover:text-rose-400 rounded transition-colors cursor-pointer border-t border-gray-800 mt-0.5 pt-1"
                          title="컷 삭제"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* "이어서 그리기" 추가 버튼 영역 */}
            {!isParsingScenario && panels.length > 0 && (
              <div className="p-3 border-t border-gray-800 bg-[#151515] flex flex-col gap-2 shrink-0">
                <button
                  onClick={() => setIsAppendModalOpen(true)}
                  className="w-full py-2 bg-gradient-to-r from-blue-600/90 to-indigo-600/90 hover:from-blue-500 hover:to-indigo-500 text-white rounded text-xs font-semibold shadow-lg shadow-blue-500/10 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>이어서 그리기</span>
                </button>
              </div>
            )}
            
            {/* Scenario Sidebar Footer */}
            <div className="p-4 bg-[#0F0F0F] border-t border-gray-800">
              <span className="text-[9px] font-mono text-gray-500 block mb-1">GLOBAL CHARACTER TAGS</span>
              <p className="text-xs text-blue-400 font-mono line-clamp-2" title={characterGuide}>
                {characterGuide || "일반적인 주인공"}
              </p>
            </div>
          </aside>

          {/* CENTER PANEL: THE CANVAS EDITOR */}
          <main className="flex-1 bg-[#0A0A0A] flex flex-col overflow-y-auto p-6 md:p-8 relative">
            
            {/* View Tab Selector */}
            <div className="max-w-xl mx-auto w-full mb-4 flex justify-between items-center print:hidden">
              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-gray-300">{projectName}</span>
                <ChevronRight className="w-3.5 h-3.5 text-gray-600" />
                <span className="text-blue-400 font-medium font-mono">Panel #{selectedPanel?.panel_number}</span>
              </div>
              <div className="flex bg-[#1A1A1A] border border-gray-800 p-0.5 rounded">
                <div className="px-3 py-1 text-[11px] font-medium text-blue-400 bg-[#0F0F0F] rounded shadow-sm">
                  캠버스 에디터 뷰
                </div>
              </div>
            </div>

            {/* MAIN INTERACTIVE CANVAS VIEW (FR-2) */}
            <div className="max-w-xl mx-auto w-full flex-1 flex items-center justify-center print:hidden">
              {selectedPanel ? (
                <div className="relative w-full aspect-[3/4] max-w-sm md:max-w-md bg-[#1A1A1A] border border-gray-800 shadow-2xl overflow-hidden group">
                  
                  {/* CANVAS REF & RENDER WRAPPER */}
                  <div 
                    ref={(el) => { containerRefs.current[selectedPanelIndex] = el; }}
                    className="absolute inset-0 select-none overflow-hidden"
                  >
                    {/* Render generated artwork (FR-3) */}
                    {selectedPanel.isGenerating ? (
                      <div className="absolute inset-0 bg-[#0F0F0F]/90 flex flex-col items-center justify-center p-6 text-center z-10">
                        <RefreshCw className="w-10 h-10 text-blue-500 animate-spin mb-4" />
                        <h3 className="font-medium text-gray-200 text-sm">러프 작화 렌더링 중</h3>
                        <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
                          "{selectedPanel.camera_angle}" 구도에 맞춰 연출 가이드 기반 스케치를 생성하고 있습니다.
                        </p>
                      </div>
                    ) : selectedPanel.imageUrl ? (
                      <img
                        src={selectedPanel.imageUrl}
                        alt={`Panel ${selectedPanel.panel_number}`}
                        className="w-full h-full object-cover pointer-events-none"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="absolute inset-0 bg-[#0F0F0F]/90 flex flex-col items-center justify-center p-6 text-center z-10 border border-dashed border-gray-800 m-3">
                        <AlertCircle className="w-8 h-8 text-gray-600 mb-2" />
                        <h4 className="text-xs font-medium text-gray-300">작화가 생성되지 않았습니다</h4>
                        <p className="text-[11px] text-gray-500 mt-1 max-w-[240px] leading-relaxed">
                          {selectedPanel.error || "일시적인 지연이 있을 수 있습니다. 아래 버튼을 눌러 생성을 재시도 해주세요."}
                        </p>
                        <button
                          onClick={() => regenerateSinglePanel(selectedPanelIndex)}
                          className="mt-4 px-3 py-1.5 rounded bg-blue-900/60 hover:bg-blue-800 border border-blue-700 text-xs font-medium text-blue-200 transition-all flex items-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>작화 다시 그리기</span>
                        </button>
                      </div>
                    )}

                    {/* Floating Canvas Toolbelt */}
                    {!selectedPanel.isGenerating && (
                      <div className="absolute top-3 right-3 z-30 flex items-center gap-1.5 print:hidden">
                        <button
                          onClick={() => handleAddSpeechBubble(selectedPanelIndex)}
                          className="bg-[#151515]/90 hover:bg-blue-600 border border-gray-700 hover:border-blue-500 text-gray-200 hover:text-white px-2.5 py-1.5 rounded text-[10px] font-semibold flex items-center gap-1 transition-all cursor-pointer shadow-lg backdrop-blur-md"
                          title="이 컷에 말풍선 추가"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>말풍선 추가</span>
                        </button>
                      </div>
                    )}

                    {/* INTERACTIVE DRAG-AND-DROP OVERLAY LAYERS (FR-2) */}
                    {!selectedPanel.isGenerating && (
                      <div className="absolute inset-0 z-20">
                        
                        {/* LAYER 1: CHARACTER LAYOUT COORDINATES GUIDE */}
                        <div
                          style={{
                            left: `${selectedPanel.character_layout.x}%`,
                            top: `${selectedPanel.character_layout.y}%`,
                            width: `${selectedPanel.character_layout.width}%`,
                            height: `${selectedPanel.character_layout.height}%`
                          }}
                          className="absolute border border-dashed border-blue-400 bg-blue-400/10 shadow-lg flex flex-col justify-between p-2 select-none group/char cursor-move"
                          onMouseDown={(e) => startDrag(e, selectedPanelIndex, 'character', undefined, 'move')}
                        >
                          {/* Top-Left anchor for resize */}
                          <div 
                            className="absolute -top-1 -left-1 w-2.5 h-2.5 bg-blue-500 border border-white z-30 cursor-nwse-resize"
                            onMouseDown={(e) => startDrag(e, selectedPanelIndex, 'character', undefined, 'resize', 'tl')}
                          />
                          {/* Bottom-Right anchor for resize */}
                          <div 
                            className="absolute -bottom-1 -right-1 w-2.5 h-2.5 bg-blue-500 border border-white z-30 cursor-nwse-resize"
                            onMouseDown={(e) => startDrag(e, selectedPanelIndex, 'character', undefined, 'resize', 'br')}
                          />

                          {/* Guide Label */}
                          <span className="text-[8px] bg-blue-600 text-white font-mono px-1 py-0.5 rounded font-semibold tracking-wider self-start flex items-center gap-1">
                            <PenTool className="w-2 h-2" />
                            <span>CHAR BOUNDS</span>
                          </span>

                          <span className="text-[8px] text-blue-300 font-mono self-end">
                            {selectedPanel.character_layout.width}% x {selectedPanel.character_layout.height}%
                          </span>
                        </div>

                        {/* LAYER 2: SPEECH BUBBLES */}
                        {getPanelBubbles(selectedPanel).map((bubble) => {
                          return (
                            <div
                              key={bubble.id}
                              style={{
                                left: `${bubble.x}%`,
                                top: `${bubble.y}%`,
                                width: `${bubble.width}%`,
                                height: `${bubble.height}%`
                              }}
                              className="absolute select-none cursor-move group/bubble"
                              onMouseDown={(e) => startDrag(e, selectedPanelIndex, 'bubble', bubble.id, 'move')}
                            >
                              {/* High-Resolution SVG Background Shape */}
                              <svg 
                                className="absolute inset-0 w-full h-full drop-shadow-md overflow-visible" 
                                viewBox="0 0 100 100" 
                                preserveAspectRatio="none"
                              >
                                <path 
                                  d={getBubblePath(bubble.shape)} 
                                  fill="white" 
                                  fillOpacity="0.95"
                                  stroke="black" 
                                  strokeWidth="2.5" 
                                />
                                {bubble.shape === 'cloud' && (
                                  <>
                                    <circle cx="15" cy="85" r="4" fill="white" stroke="black" strokeWidth="1.5" />
                                    <circle cx="8" cy="92" r="2.5" fill="white" stroke="black" strokeWidth="1.2" />
                                  </>
                                )}
                              </svg>

                              {/* Editable Text overlay */}
                              <div className="absolute inset-0 flex items-center justify-center p-3 text-center pointer-events-none">
                                <span className="text-black font-bold text-[10px] tracking-tight line-clamp-4 leading-snug break-all select-none">
                                  {bubble.text || "..."}
                                </span>
                              </div>

                              {/* Selection overlay border on hover */}
                              <div className="absolute inset-0 border border-transparent group-hover/bubble:border-dashed group-hover/bubble:border-amber-500 pointer-events-none z-10 rounded-sm" />
                              
                              {/* Resizer Anchors */}
                              {/* Top-Left */}
                              <div 
                                className="absolute -top-1 -left-1 w-2.5 h-2.5 bg-amber-500 border border-white z-30 opacity-0 group-hover/bubble:opacity-100 cursor-nwse-resize transition-opacity rounded-full"
                                onMouseDown={(e) => startDrag(e, selectedPanelIndex, 'bubble', bubble.id, 'resize', 'tl')}
                              />
                              {/* Top-Right */}
                              <div 
                                className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-500 border border-white z-30 opacity-0 group-hover/bubble:opacity-100 cursor-nesw-resize transition-opacity rounded-full"
                                onMouseDown={(e) => startDrag(e, selectedPanelIndex, 'bubble', bubble.id, 'resize', 'tr')}
                              />
                              {/* Bottom-Left */}
                              <div 
                                className="absolute -bottom-1 -left-1 w-2.5 h-2.5 bg-amber-500 border border-white z-30 opacity-0 group-hover/bubble:opacity-100 cursor-nesw-resize transition-opacity rounded-full"
                                onMouseDown={(e) => startDrag(e, selectedPanelIndex, 'bubble', bubble.id, 'resize', 'bl')}
                              />
                              {/* Bottom-Right */}
                              <div 
                                className="absolute -bottom-1 -right-1 w-2.5 h-2.5 bg-amber-500 border border-white z-30 opacity-0 group-hover/bubble:opacity-100 cursor-nwse-resize transition-opacity rounded-full"
                                onMouseDown={(e) => startDrag(e, selectedPanelIndex, 'bubble', bubble.id, 'resize', 'br')}
                              />

                              {/* Quick Delete X button (Hover only) */}
                              <button
                                onClick={(e) => handleRemoveSpeechBubble(selectedPanelIndex, bubble.id, e)}
                                className="absolute -top-3.5 -right-3.5 bg-rose-600 hover:bg-rose-500 text-white rounded-full p-0.5 border border-rose-400 opacity-0 group-hover/bubble:opacity-100 transition-opacity duration-200 z-40 shadow-md cursor-pointer flex items-center justify-center w-5 h-5"
                                title="말풍선 삭제"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          );
                        })}

                      </div>
                    )}

                  </div>

                  {/* Panel Number Badge Watermark */}
                  <div className="absolute top-3 left-3 z-30 bg-black/80 border border-gray-800 text-gray-200 text-[10px] px-2 py-1 rounded font-mono font-bold flex items-center gap-1">
                    <span className="text-blue-500">PANEL</span>
                    <span>#{selectedPanel.panel_number}</span>
                  </div>

                  {/* Quick Drag Guide Accent Overlay */}
                  <div className="absolute bottom-3 left-3 z-30 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity bg-black/90 px-3 py-1.5 rounded text-[9px] text-gray-300 font-medium border border-gray-800 flex items-center gap-1.5">
                    <MousePointer className="w-3 h-3 text-blue-500" />
                    <span>드래그앤드롭으로 인물/말풍선 자유 이동 및 조절</span>
                  </div>

                </div>
              ) : (
                <div className="text-center text-gray-500 py-12">
                  <Film className="w-12 h-12 text-gray-700 mx-auto mb-4" />
                  <span>선택된 컷 정보가 없습니다.</span>
                </div>
              )}
            </div>

            {/* FULL COMPOSITION LIST FOR PDF PRINT MODE */}
            <div className="hidden print:block space-y-8 max-w-lg mx-auto w-full pt-10">
              <h1 className="text-2xl font-bold text-black border-b-2 border-black pb-2 text-center mb-6">
                MANGSTOON AI STORYBOARD - {projectName}
              </h1>
              {panels.map((p) => (
                <div key={p.panel_number} className="page-break bg-white text-black p-4 border border-slate-400 rounded space-y-4">
                  <div className="flex justify-between items-center border-b border-slate-200 pb-2">
                    <span className="font-bold text-lg font-mono">Panel #{p.panel_number}</span>
                    <span className="text-sm font-semibold bg-slate-100 px-2 py-0.5 rounded font-mono">
                      {p.camera_angle}
                    </span>
                  </div>
                  <div className="relative w-full aspect-[3/4] bg-slate-100 rounded overflow-hidden border border-slate-300 flex items-center justify-center">
                    {p.imageUrl ? (
                      <img src={p.imageUrl} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <span className="text-sm text-slate-400 font-mono">작화 생성 중/대기</span>
                    )}
                    <div 
                      style={{
                        left: `${p.character_layout.x}%`,
                        top: `${p.character_layout.y}%`,
                        width: `${p.character_layout.width}%`,
                        height: `${p.character_layout.height}%`
                      }}
                      className="absolute border border-dashed border-blue-600 rounded bg-blue-500/5"
                    />

                    {/* Print Preview Speech Bubbles overlay */}
                    {getPanelBubbles(p).map((bubble) => (
                      <div
                        key={bubble.id}
                        style={{
                          left: `${bubble.x}%`,
                          top: `${bubble.y}%`,
                          width: `${bubble.width}%`,
                          height: `${bubble.height}%`
                        }}
                        className="absolute select-none pointer-events-none"
                      >
                        <svg 
                          className="absolute inset-0 w-full h-full drop-shadow-sm overflow-visible" 
                          viewBox="0 0 100 100" 
                          preserveAspectRatio="none"
                        >
                          <path 
                            d={getBubblePath(bubble.shape)} 
                            fill="white" 
                            stroke="black" 
                            strokeWidth="2.5" 
                          />
                          {bubble.shape === 'cloud' && (
                            <>
                              <circle cx="15" cy="85" r="4" fill="white" stroke="black" strokeWidth="1.5" />
                              <circle cx="8" cy="92" r="2.5" fill="white" stroke="black" strokeWidth="1.2" />
                            </>
                          )}
                        </svg>
                        <div className="absolute inset-0 flex items-center justify-center p-2 text-center">
                          <span className="text-black font-bold text-[8px] leading-snug break-all">
                            {bubble.text || "..."}
                          </span>
                        </div>
                      </div>
                    ))}

                  </div>
                  <div className="space-y-1.5 text-sm">
                    <p><strong>시각적 연출안 (Visual Prompt):</strong> {p.visual_prompt}</p>
                    <p><strong>대사 (Dialogue):</strong> {p.dialogue || "(없음)"}</p>
                  </div>
                </div>
              ))}
            </div>

          </main>

          {/* RIGHT SIDEBAR: PANEL INSPECTOR & PROPERTIES EDITOR */}
          <aside className="w-72 border-l border-gray-800 bg-[#1A1A1A] flex flex-col shrink-0 print:hidden overflow-y-auto">
            {selectedPanel ? (
              <div className="flex flex-col h-full">
                {/* Panel Title Header */}
                <div className="p-4 border-b border-gray-800 bg-[#222222] flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm font-bold text-blue-400">Inspector: Panel #{selectedPanel.panel_number}</h3>
                      <button
                        onClick={(e) => handleDeletePanel(selectedPanelIndex, e)}
                        className="p-1 text-gray-500 hover:text-rose-400 hover:bg-rose-950/20 rounded transition-all cursor-pointer"
                        title="이 컷 삭제"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[10px] text-gray-500 font-mono">Coordinates (JSON) System</p>
                  </div>
                  <div className="flex items-center gap-1 bg-[#1A1A1A] p-1 rounded border border-gray-700/80">
                    <button
                      onClick={(e) => movePanelUp(selectedPanelIndex, e)}
                      disabled={selectedPanelIndex === 0}
                      className="p-1 hover:bg-[#252525] text-gray-400 hover:text-white rounded disabled:opacity-30 disabled:hover:bg-transparent disabled:text-gray-600 transition-colors cursor-pointer flex items-center justify-center"
                      title="위로 이동"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[9px] font-mono text-gray-500 px-1 select-none">순서</span>
                    <button
                      onClick={(e) => movePanelDown(selectedPanelIndex, e)}
                      disabled={selectedPanelIndex === panels.length - 1}
                      className="p-1 hover:bg-[#252525] text-gray-400 hover:text-white rounded disabled:opacity-30 disabled:hover:bg-transparent disabled:text-gray-600 transition-colors cursor-pointer flex items-center justify-center"
                      title="아래로 이동"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 p-4 space-y-5">
                  
                  {/* Property: Speech Bubbles Manager (FR-2) */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] uppercase text-gray-500 font-bold block">
                        말풍선 편집 &amp; 관리 ({getPanelBubbles(selectedPanel).length})
                      </label>
                      <button
                        onClick={() => handleAddSpeechBubble(selectedPanelIndex)}
                        className="px-2 py-1 rounded bg-blue-950 hover:bg-blue-900 border border-blue-800 text-blue-300 hover:text-white text-[10px] font-semibold flex items-center gap-1 transition-all cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>말풍선 추가</span>
                      </button>
                    </div>

                    <div className="space-y-2.5 max-h-[280px] overflow-y-auto pr-1.5 custom-scrollbar">
                      {getPanelBubbles(selectedPanel).map((bubble, bIdx) => {
                        const shapesList: { value: SpeechBubbleShape; icon: string; label: string }[] = [
                          { value: 'oval', icon: '💬', label: '타원형' },
                          { value: 'shout', icon: '⚡', label: '외침형' },
                          { value: 'cloud', icon: '☁️', label: '생각형' },
                          { value: 'rectangle', icon: '⬜', label: '사각형' }
                        ];

                        return (
                          <div 
                            key={bubble.id} 
                            className="bg-[#111111] p-3 rounded border border-gray-800 hover:border-gray-700 transition-all space-y-2.5 relative group"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] text-gray-400 font-bold font-mono">
                                #{(bIdx + 1)} 말풍선
                              </span>
                              <button
                                onClick={() => handleRemoveSpeechBubble(selectedPanelIndex, bubble.id)}
                                className="p-1 text-gray-600 hover:text-rose-400 rounded transition-colors cursor-pointer"
                                title="말풍선 삭제"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <textarea
                              value={bubble.text}
                              onChange={(e) => handleUpdateBubbleProp(selectedPanelIndex, bubble.id, 'text', e.target.value)}
                              placeholder="대사를 입력하세요..."
                              className="w-full h-14 bg-[#0A0A0A] border border-gray-800 p-2 text-xs rounded text-gray-300 focus:outline-none focus:border-blue-500 transition-all resize-none leading-relaxed font-sans"
                            />

                            {/* Shape Selector Buttons */}
                            <div className="flex items-center gap-1">
                              <span className="text-[9px] text-gray-500 font-semibold mr-1">모양:</span>
                              <div className="grid grid-cols-4 gap-1 flex-1">
                                {shapesList.map(s => {
                                  const isActive = bubble.shape === s.value;
                                  return (
                                    <button
                                      key={s.value}
                                      onClick={() => handleUpdateBubbleProp(selectedPanelIndex, bubble.id, 'shape', s.value)}
                                      className={`py-1 rounded text-[9px] font-medium flex flex-col items-center justify-center transition-all border cursor-pointer ${
                                        isActive
                                          ? "bg-amber-950/40 text-amber-400 border-amber-800"
                                          : "bg-[#0A0A0A] hover:bg-[#1A1A1A] text-gray-400 border-gray-800"
                                      }`}
                                      title={s.label}
                                    >
                                      <span className="text-xs">{s.icon}</span>
                                      <span className="scale-[0.85] text-[7px] mt-0.5">{s.label}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Property: Camera Angle */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] uppercase text-gray-500 font-bold block">
                      카메라 앵글 &amp; 구성 (Camera settings)
                    </label>
                    <input
                      type="text"
                      value={selectedPanel.camera_angle}
                      onChange={(e) => {
                        const updated = [...panels];
                        updated[selectedPanelIndex].camera_angle = e.target.value;
                        setPanels(updated);
                      }}
                      className="w-full bg-[#0F0F0F] border border-gray-700 p-2 text-xs rounded text-gray-300 focus:outline-none focus:border-blue-500 transition-colors font-mono"
                    />
                    
                    {/* Quick Suggestions */}
                    <div className="flex flex-wrap gap-1">
                      {["Close-up", "Medium Shot", "Wide-Shot", "High-Angle", "Low-Angle"].map(ang => (
                        <button
                          key={ang}
                          onClick={() => {
                            const updated = [...panels];
                            updated[selectedPanelIndex].camera_angle = ang;
                            setPanels(updated);
                          }}
                          className={`text-[9px] px-1.5 py-0.5 rounded transition-all cursor-pointer ${
                            selectedPanel.camera_angle.toLowerCase().includes(ang.toLowerCase())
                              ? "bg-blue-950 text-blue-400 border border-blue-900"
                              : "bg-[#0F0F0F] hover:bg-[#252525] text-gray-400 border border-gray-800"
                          }`}
                        >
                          {ang}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Layout Presets */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] uppercase text-gray-500 font-bold block">
                      구도 프리셋 (Layout presets)
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={() => applyLayoutTemplate("center")}
                        className="p-1.5 rounded bg-[#0F0F0F] hover:bg-[#252525] text-gray-300 border border-gray-800 transition-all text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <LayoutGrid className="w-3 h-3 text-blue-500" />
                        <span>중앙형</span>
                      </button>
                      <button
                        onClick={() => applyLayoutTemplate("left")}
                        className="p-1.5 rounded bg-[#0F0F0F] hover:bg-[#252525] text-gray-300 border border-gray-800 transition-all text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <LayoutGrid className="w-3 h-3 text-blue-500" />
                        <span>좌측형</span>
                      </button>
                      <button
                        onClick={() => applyLayoutTemplate("right")}
                        className="p-1.5 rounded bg-[#0F0F0F] hover:bg-[#252525] text-gray-300 border border-gray-800 transition-all text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <LayoutGrid className="w-3 h-3 text-blue-500" />
                        <span>우측형</span>
                      </button>
                      <button
                        onClick={() => applyLayoutTemplate("wide")}
                        className="p-1.5 rounded bg-[#0F0F0F] hover:bg-[#252525] text-gray-300 border border-gray-800 transition-all text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <LayoutGrid className="w-3 h-3 text-blue-500" />
                        <span>원경형</span>
                      </button>
                    </div>
                  </div>

                  {/* Property: Visual Prompt */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] uppercase text-gray-500 font-bold block">
                      연출 묘사 프롬프트 (Visual Prompt)
                    </label>
                    <textarea
                      value={selectedPanel.visual_prompt}
                      onChange={(e) => {
                        const updated = [...panels];
                        updated[selectedPanelIndex].visual_prompt = e.target.value;
                        setPanels(updated);
                      }}
                      className="w-full h-24 bg-[#0F0F0F] border border-gray-700 p-2 text-xs rounded text-gray-400 focus:outline-none focus:border-blue-500 transition-colors resize-none leading-relaxed italic font-mono"
                    />
                  </div>

                  {/* Coords Feedback Box */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] uppercase text-gray-500 font-bold block">
                      Layout Data (JSON)
                    </label>
                    <div className="bg-black/40 p-3 rounded font-mono text-[10px] text-emerald-400 leading-relaxed overflow-x-auto">
                      {"{"}
                      <div className="pl-3">"char_x": {selectedPanel.character_layout.x},</div>
                      <div className="pl-3">"char_y": {selectedPanel.character_layout.y},</div>
                      <div className="pl-3">"bubble_x": {selectedPanel.bubble_position.x},</div>
                      <div className="pl-3">"bubble_y": {selectedPanel.bubble_position.y}</div>
                      {"}"}
                    </div>
                  </div>

                </div>

                {/* Regenerate Action bar at bottom of right sidebar */}
                <div className="p-4 border-t border-gray-800 bg-[#1A1A1A]">
                  <button
                    onClick={() => regenerateSinglePanel(selectedPanelIndex)}
                    disabled={selectedPanel.isGenerating}
                    className="w-full py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-800 text-white rounded text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-blue-500/10"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${selectedPanel.isGenerating ? "animate-spin" : ""}`} />
                    <span>작화 재생성 및 갱신</span>
                  </button>
                  <div className="flex justify-between items-center text-[10px] text-gray-500 mt-3 font-mono">
                    <span>AI Suggestion Precision</span>
                    <span className="text-blue-500 font-semibold">92%</span>
                  </div>
                </div>

              </div>
            ) : (
              <div className="h-full flex items-center justify-center p-6 text-center text-gray-500 text-xs font-mono">
                컷을 선택하시면 검사기가 활성화됩니다.
              </div>
            )}
          </aside>

        </div>
      )}

      {/* BOTTOM STATUS BAR (Professional Polish style) */}
      <footer className="h-8 border-t border-gray-800 bg-[#0F0F0F] px-4 flex items-center justify-between text-[10px] text-gray-500 shrink-0 print:hidden font-mono select-none">
        <div className="flex gap-4">
          <span>PROJECT: {projectName ? projectName.toUpperCase().replace(/\s+/g, "_") : "PROJ_A021"}</span>
          <span className="hidden sm:inline">FORMAT: WEBTOON STANDARD (720PX)</span>
          <span className="hidden md:inline">SPRING WEBFLUX: IDLE</span>
        </div>
        <div className="flex gap-4">
          <span className="flex items-center">
            <span className="w-1.5 h-1.5 bg-blue-500 rounded-full mr-1 animate-pulse"></span>
            EDITOR MODE: {currentStage === "editor" ? "SELECTION & LAYOUT" : "INPUT"}
          </span>
          <span className="hidden sm:inline">CANVAS: 100% ZOOM</span>
        </div>
      </footer>
      
      {/* 이어서 그리기 MODAL */}
      <AnimatePresence>
        {isAppendModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                if (!isAppendingScenario) setIsAppendModalOpen(false);
              }}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm animate-fade-in"
            />

            {/* Modal Content Card */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ type: "spring", duration: 0.4 }}
              className="bg-[#1A1A1A] border border-gray-800 rounded-xl w-full max-w-lg overflow-hidden shadow-2xl relative z-10 flex flex-col"
            >
              {/* Header */}
              <div className="p-5 border-b border-gray-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-blue-400" />
                  <h3 className="font-semibold text-white text-base">콘티 이어서 그리기 (Continue)</h3>
                </div>
                <button
                  onClick={() => setIsAppendModalOpen(false)}
                  disabled={isAppendingScenario}
                  className="p-1 hover:bg-gray-800 text-gray-400 hover:text-white rounded transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body */}
              <div className="p-5 space-y-6 flex-1 overflow-y-auto">
                {/* Option 1: AI Scenario Parsing */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-400" />
                    <h4 className="text-xs uppercase tracking-wider text-gray-400 font-bold">
                      1. AI 시나리오 분석으로 컷 이어서 생성
                    </h4>
                  </div>
                  <p className="text-xs text-gray-500 leading-relaxed">
                    이전 스토리에 연결될 추가 시나리오 줄글을 입력하면, AI가 자동으로 컷을 분석 및 기획하고 작화를 이어 그립니다.
                  </p>
                  <textarea
                    value={appendScenario}
                    onChange={(e) => setAppendScenario(e.target.value)}
                    disabled={isAppendingScenario}
                    placeholder="예: 주인공이 문을 박차고 나가며 소리친다. '더 이상은 못 참아!' 멀리서 이를 지켜보는 의문의 검은 그림자..."
                    className="w-full h-32 bg-[#0F0F0F] border border-gray-700 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded p-3 text-gray-200 placeholder-gray-600 text-xs focus:outline-none transition-all resize-none font-sans leading-relaxed disabled:opacity-50"
                  />
                  <div className="flex justify-end">
                    <button
                      onClick={handleAppendScenario}
                      disabled={isAppendingScenario || !appendScenario.trim()}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-800 text-white text-xs font-semibold rounded transition-all cursor-pointer disabled:cursor-not-allowed flex items-center gap-1.5 shadow-md shadow-blue-500/10"
                    >
                      {isAppendingScenario ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>시나리오 파싱 중...</span>
                        </>
                      ) : (
                        <>
                          <ArrowRight className="w-3.5 h-3.5" />
                          <span>AI 시나리오 추가 생성</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="border-t border-gray-800" />

                {/* Option 2: Append Manual Blank Panel */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Plus className="w-4 h-4 text-emerald-400" />
                    <h4 className="text-xs uppercase tracking-wider text-gray-400 font-bold">
                      2. 수동으로 빈 컷 직접 설계
                    </h4>
                  </div>
                  <p className="text-xs text-gray-500 leading-relaxed">
                    구도와 대사, 연출 묘사를 직접 하나하나 세밀하게 설정하고 싶다면 빈 콘티 컷을 수동으로 즉시 추가해보세요.
                  </p>
                  <button
                    onClick={handleAppendEmptyPanel}
                    disabled={isAppendingScenario}
                    className="w-full py-3 bg-[#222222] hover:bg-[#2e2e2e] border border-gray-700 hover:border-gray-600 text-gray-200 hover:text-white rounded text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4 text-emerald-400" />
                    <span>새로운 빈 컷 즉시 추가</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
