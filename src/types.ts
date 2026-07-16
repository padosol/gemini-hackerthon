export interface LayoutCoords {
  x: number; // percentage (0 - 100)
  y: number; // percentage (0 - 100)
  width: number; // percentage (0 - 100)
  height: number; // percentage (0 - 100)
}

export type SpeechBubbleShape = 'oval' | 'shout' | 'cloud' | 'rectangle';

export interface SpeechBubble {
  id: string;
  text: string;
  x: number; // percentage (0 - 100)
  y: number; // percentage (0 - 100)
  width: number; // percentage (0 - 100)
  height: number; // percentage (0 - 100)
  shape: SpeechBubbleShape;
}

export interface PanelData {
  panel_number: number;
  camera_angle: string;
  character_layout: LayoutCoords;
  dialogue: string;
  bubble_position: LayoutCoords;
  visual_prompt: string;
  imageUrl?: string;
  isGenerating?: boolean;
  error?: string;
  bubbles?: SpeechBubble[];
}

export interface ProjectData {
  id: string;
  title: string;
  scenario: string;
  characterGuide: string;
  panels: PanelData[];
  createdAt: string;
}
