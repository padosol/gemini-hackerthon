import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";

dotenv.config();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "50mb" })); // Support large scenario strings and base64 exchanges
  const PORT = 3000;

  // Initialize Gemini API client safely
  const apiKey = process.env.GEMINI_API_KEY;
  const ai = new GoogleGenAI({
    apiKey: apiKey || "",
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });

  // API Route: Health check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", apiKeyConfigured: !!apiKey });
  });

  // API Route: Parse Scenario (FR-1)
  app.post("/api/parse-scenario", async (req, res) => {
    try {
      const { scenario, characterGuide, previousPanels } = req.body;
      if (!scenario) {
        return res.status(400).json({ error: "시나리오를 입력해주세요." });
      }

      if (!apiKey) {
        return res.status(401).json({ 
          error: "Gemini API Key가 설정되지 않았습니다. AI Studio Secrets 패널에서 GEMINI_API_KEY를 설정해주세요." 
        });
      }

      const systemInstruction = `You are an expert Webtoon Storyboard Director (콘티 연출가). 
Your task is to analyze a raw webtoon scenario (줄글 시나리오) and split it into sequential storyboard panels (cuts/panels).
For each panel, you must determine:
1. Panel Number
2. Camera Angle and composition (e.g., High-Angle Close-up, Wide-Shot, Eye-Level Medium Shot, Extreme Close-Up, Low-Angle Medium, Dutch-Angle Wide-Shot)
3. Character Layout container coordinates: A logical bounding box representing where the primary character or main subject outline should be positioned in the frame. Give this in percentage coordinates (0 to 100) relative to a 3:4 panel canvas:
   - x: percentage from left edge (e.g. 20)
   - y: percentage from top edge (e.g. 15)
   - width: width percentage of the canvas (e.g. 60)
   - height: height percentage of the canvas (e.g. 70)
4. Dialogue: The actual speech dialogue or monologue of the panel. If it's a silent panel or effect-only panel, return an empty string "".
5. Speech Bubble Position coordinates: A logical bounding box representing the optimal, readable location for the speech bubble. It should NOT obscure the character layout, and should leave comfortable padding. Give this in percentage coordinates (0 to 100) relative to the 3:4 canvas:
   - x: percentage from left edge (e.g. 15)
   - y: percentage from top edge (e.g. 75)
   - width: width percentage of the canvas (e.g. 70)
   - height: height percentage of the canvas (e.g. 15)
6. Visual Prompt: A description of the scene composition, character pose, facial expression, background, and lighting. Make it descriptive and suitable for image generation. DO NOT repeat the character's primary tags (such as hair or clothes description), as those will be appended automatically. Focus purely on action, pose, and background. IMPORTANT: Do NOT include any spoken dialogue, speech, text, quotes, or mentions of speech bubbles inside the visual prompt. The visual prompt must be strictly visual with absolutely no text.

Analyze the scenario carefully and break it down into 4 to 8 high-impact panels depending on scenario length and depth. Make sure each panel represents a clear storytelling step or cinematic beats.

IMPORTANT CONTINUITY RULE:
If "Existing Storyboard Context" is provided, you are continuing that story. Your new panels MUST begin exactly where the last panel left off. You must inspect the last panel's camera angle, dialogue, and especially visual prompt, and ensure that the narrative and visual flow continue seamlessly. For instance, if the last panel ended with "looking at the door", the next panel should be "opening the door" or "entering the room", preventing disjointed gaps or sudden changes of environment unless requested in the script.

CHARACTER, PROP, & ENVIRONMENT CONTINUITY RULE (인물, 소품, 환경의 논리적 연속성 일관성 규칙):
- Character State & Prop tracking: You MUST track the physical state of the character and any accessories/props (like a sword, phone, glasses, coat) sequentially and logically.
  - For example, if a character is drawing a sword from a sheath: in panels before drawing, the sword MUST be described as "sheathed at the waist" or "no sword in hand". In the panel where they draw it, describe "drawing the sword". In all subsequent panels where they fight, explicitly describe them as "holding the unsheathed sword in hand" or "wielding the drawn sword". This prevents items (like a sword or phone) from magically appearing or disappearing from panel to panel.
  - If a character starts a scene without glasses and puts them on, or has a sword that is not yet drawn, ensure the visual prompt explicitly details this transition and maintains that state in the next panels.
- Physical State Tracking: If a character is drenched in rain, injured, bleeding, or has their clothing torn in an earlier panel, explicitly carry over these states (e.g., "wet hair, rain-soaked clothes", "bleeding scratch on cheek") in all subsequent panels until the scene changes or they dry/heal.
- Environmental Consistency: Keep the environment (time of day, lighting colors, weather, background objects) identical across consecutive panels unless there is an explicit passage of time or location shift. If it's a raining rooftop at night, ensure every panel mentions "rainy rooftop background at night with city neon lights" to keep the generated images consistent.`;

      let promptContent = `Scenario to parse and generate:\n${scenario}\n\nCharacter Guide:\n${characterGuide || "Generic main character"}`;
      if (previousPanels && previousPanels.length > 0) {
        promptContent += `\n\nExisting Storyboard Context (These panels have already been created and generated. You must continue directly from the LAST panel in this list. Keep the narrative flow, character pose sequence, and visual continuity aligned with this context):
${JSON.stringify(previousPanels, null, 2)}`;
      }

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: promptContent,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                panel_number: { type: Type.INTEGER, description: "Sequential panel number starting from 1" },
                camera_angle: { type: Type.STRING, description: "Camera angle and shot size (e.g., Wide-Shot, Close-up)" },
                character_layout: {
                  type: Type.OBJECT,
                  properties: {
                    x: { type: Type.INTEGER },
                    y: { type: Type.INTEGER },
                    width: { type: Type.INTEGER },
                    height: { type: Type.INTEGER }
                  },
                  required: ["x", "y", "width", "height"]
                },
                dialogue: { type: Type.STRING },
                bubble_position: {
                  type: Type.OBJECT,
                  properties: {
                    x: { type: Type.INTEGER },
                    y: { type: Type.INTEGER },
                    width: { type: Type.INTEGER },
                    height: { type: Type.INTEGER }
                  },
                  required: ["x", "y", "width", "height"]
                },
                visual_prompt: { type: Type.STRING }
              },
              required: ["panel_number", "camera_angle", "character_layout", "dialogue", "bubble_position", "visual_prompt"]
            }
          }
        }
      });

      const text = response.text || "[]";
      let panels;
      try {
        panels = JSON.parse(text);
      } catch (err) {
        // Fallback parse
        console.error("Failed to parse Gemini output as JSON, returning raw text", text);
        return res.status(500).json({ error: "AI가 생성한 시나리오 분할 데이터를 파싱하는데 실패했습니다. 다시 시도해 주세요." });
      }

      res.json({ panels });
    } catch (error: any) {
      console.error("Error parsing scenario:", error);
      res.status(500).json({ error: error.message || "시나리오 파싱 중 에러가 발생했습니다." });
    }
  });

  // API Route: Generate Storyboard Image (FR-3)
  app.post("/api/generate-panel-image", async (req, res) => {
    try {
      const { visual_prompt, camera_angle, characterGuide, panel_number } = req.body;
      
      if (!apiKey) {
        return res.status(401).json({ 
          error: "Gemini API Key가 설정되지 않았습니다." 
        });
      }

      let englishCharacterGuide = characterGuide || "";
      let englishVisualPrompt = visual_prompt || "";

      // Check if characterGuide or visual_prompt contains Korean characters
      const containsKorean = (text: string) => /[\uac00-\ud7a3]/.test(text);

      if (containsKorean(englishCharacterGuide) || containsKorean(englishVisualPrompt)) {
        console.log(`Translating Korean inputs for Panel #${panel_number} to English for Imagen 3...`);
        try {
          const translationResponse = await ai.models.generateContent({
            model: "gemini-3.5-flash",
            contents: `You are a professional translator for AI image generation prompts.
Translate the following Korean webtoon character description and scene visual prompt into clear, concise, highly descriptive English tags and sentences optimized for image generators like Imagen 3.
Maintain all specific details, clothing, accessories, weapon states (e.g., holding a sword, sheathed sword, etc.), colors, and action precisely. Ensure that the translated prompt does NOT request any speech, dialogue, words, quotes, or text to be rendered on the image. Do not translate any dialogue or speech text itself.

Character Guide to translate:
${characterGuide || "Generic main character"}

Visual Prompt to translate:
${visual_prompt || "character action"}

Respond ONLY in JSON format matching this schema:
{
  "translatedCharacterGuide": "translated character guide in English",
  "translatedVisualPrompt": "translated visual prompt in English"
}`,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  translatedCharacterGuide: { type: Type.STRING },
                  translatedVisualPrompt: { type: Type.STRING }
                },
                required: ["translatedCharacterGuide", "translatedVisualPrompt"]
              }
            }
          });

          const translationText = translationResponse.text;
          if (translationText) {
            const parsedTranslation = JSON.parse(translationText);
            if (parsedTranslation.translatedCharacterGuide) {
              englishCharacterGuide = parsedTranslation.translatedCharacterGuide;
              console.log(`Translated Character Guide for Panel #${panel_number}: "${characterGuide}" -> "${englishCharacterGuide}"`);
            }
            if (parsedTranslation.translatedVisualPrompt) {
              englishVisualPrompt = parsedTranslation.translatedVisualPrompt;
              console.log(`Translated Visual Prompt for Panel #${panel_number}: "${visual_prompt}" -> "${englishVisualPrompt}"`);
            }
          }
        } catch (transError) {
          console.error("Prompt translation failed, falling back to original text:", transError);
        }
      }

      // Prepend character description and force storyboard-specific rough sketch style
      // Constraints: "extremely rough pencil sketch, loose handdrawn scribble, simple line art, minimal details, NO text/speech-bubbles"
      const characterHeader = englishCharacterGuide ? `Character: ${englishCharacterGuide}. ` : "Character: Generic person. ";
      const stylePrefix = `Raw unrefined pencil sketch, extremely rough graphite pencil drawing, messy scribbled lines, visible lead pencil strokes, rough hand-drawn sketch, quick graphite doodle, unpolished storyboard outline, minimal pencil shading, loose graphite textures on paper, messy quick hand drawing. NO text, NO words, NO letters, NO speech bubbles, NO handwriting, NO dialogue, NO captions, NO subtitles, NO signatures, NO watermarks, NO quote text, NO character dialogues, NO spoken words. The image must contain absolutely zero text or speech. NO digital paint, NO smooth lines, NO clean vector art, NO vibrant color, NO highly detailed illustrations. `;
      const fullPrompt = `${stylePrefix}${characterHeader}Scene Action: ${englishVisualPrompt || "character action"}. Composition Angle: ${camera_angle || "medium shot"}. Extremely rough hand-drawn pencil sketch, messy graphite scribbles, simple storyboard outline.`;

      console.log(`Generating image for Panel #${panel_number} with prompt:`, fullPrompt);

      // Call Gemini Image Generation Model
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite-image',
        contents: {
          parts: [
            { text: fullPrompt },
          ],
        },
        config: {
          imageConfig: {
            aspectRatio: "3:4" // Consistent vertical webtoon panel ratio
          }
        }
      });

      // Extract base64 image part
      let base64Image: string | null = null;
      if (response.candidates?.[0]?.content?.parts) {
        for (const part of response.candidates[0].content.parts) {
          if (part.inlineData) {
            base64Image = part.inlineData.data;
            break;
          }
        }
      }

      if (base64Image) {
        const imageUrl = `data:image/png;base64,${base64Image}`;
        return res.json({ imageUrl });
      } else {
        throw new Error("Gemini Image generation returned no image data.");
      }
    } catch (error: any) {
      console.error("Error generating panel image:", error);
      res.status(500).json({ error: error.message || "콘티 작화 이미지 생성 중 에러가 발생했습니다." });
    }
  });

  // Vite middleware or Static files
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
