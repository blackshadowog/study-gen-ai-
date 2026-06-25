import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
app.use(express.json());

const PORT = 3000;

// Lazy getter for GoogleGenAI SDK client
let aiInstance: GoogleGenAI | null = null;
function getAI() {
  if (!aiInstance) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is missing in secrets/env.");
    }
    aiInstance = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiInstance;
}

// Robust retry wrapper to handle transient 503 Service Unavailable / Rate limits gracefully
async function robustGenerateContent(params: {
  model: string;
  contents: any;
  config?: any;
}) {
  const ai = getAI();
  
  // List of high-availability backup models to cycle through if a model fails with 530/UNAVAILABLE/Rate-Limit
  const modelChain = [
    params.model,
    "gemini-2.5-flash",
    "gemini-3.1-flash-lite"
  ];

  // Remove duplicates to keep it clean
  const uniqueModels = Array.from(new Set(modelChain));
  let lastError: any = null;

  for (const currentModel of uniqueModels) {
    console.log(`Attempting content generation with model: ${currentModel}`);
    const maxAttempts = 2;
    let delay = 800;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await ai.models.generateContent({
          ...params,
          model: currentModel
        });
        return response;
      } catch (err: any) {
        lastError = err;
        const errMsg = err?.message || "";
        const isTransient = errMsg.includes("503") || errMsg.includes("UNAVAILABLE") || errMsg.includes("high demand") || errMsg.includes("429") || errMsg.includes("limit");
        
        console.warn(`Model ${currentModel} (attempt ${attempt}/${maxAttempts}) failed:`, errMsg);
        
        if (isTransient && attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, delay));
          delay *= 1.5;
          continue;
        }
        // If it's transient but we used all attempts for this model, we break and try the next model in the chain
        break;
      }
    }
  }

  throw lastError || new Error("All models in fallback chain failed to generate content.");
}

// Fisher-Yates shuffle for quiz options to ensure option A is not always correct
function shuffleQuizQuestions(questions: any[]) {
  if (!Array.isArray(questions)) return [];
  return questions.map((q) => {
    const questionText = q.question || "Question";
    const options = Array.isArray(q.options) ? q.options : ["Option A", "Option B", "Option C", "Option D"];
    const correctIndex = typeof q.correctOptionIndex === "number" ? q.correctOptionIndex : 0;
    
    // Identify the correct answer's value
    const correctAnswerValue = options[correctIndex] || options[0];

    // Map to objects with original correct status
    const mapped = options.map((opt: string, index: number) => ({
      text: opt,
      isCorrect: index === correctIndex,
    }));

    // Shuffle the options array
    for (let i = mapped.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const temp = mapped[i];
      mapped[i] = mapped[j];
      mapped[j] = temp;
    }

    const shuffledOptions = mapped.map((item) => item.text);
    const newCorrectOptionIndex = mapped.findIndex((item) => item.isCorrect);

    return {
      question: questionText,
      options: shuffledOptions,
      correctOptionIndex: newCorrectOptionIndex !== -1 ? newCorrectOptionIndex : 0,
    };
  });
}

// 1. Generate study topic outline and handle typos
app.post("/api/study/outline", async (req, res) => {
  try {
    const { topic } = req.body;
    if (!topic || typeof topic !== "string") {
      return res.status(400).json({ error: "Please provide a valid study topic." });
    }

    const ai = getAI();
    const prompt = `
      You are an expert AI educator. The user wants to study the topic: "${topic}".
      First, analyze the input for typos, spelling errors, slang, or poor phrasing. Understand what topic they actually meant.
      Generate a professional, resolved topic name and a brief, encouraging, friendly 1-sentence note addressing any corrections (e.g., "I understood you wanted to study 'JavaScript' instead of 'javarsipt'! Let's dive in!").
      Then, design a structured learning outline consisting of exactly 3 or 4 chapters.
      Each chapter should have a 1-based index id, a clear title, and a brief 1-2 sentence description of what it covers. The difficulty and depth of the chapters must progress sequentially.
    `;

    const response = await robustGenerateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            resolvedTopic: { 
              type: Type.STRING, 
              description: "The corrected, professional, standardized name of the topic." 
            },
            correctionMessage: { 
              type: Type.STRING, 
              description: "A friendly, conversational note to the user explaining what you understood or corrected." 
            },
            chapters: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.INTEGER, description: "1-based incremental ID of the chapter." },
                  title: { type: Type.STRING, description: "Clear, engaging, and professional title of the chapter." },
                  summary: { type: Type.STRING, description: "Brief summary of what this chapter covers." }
                },
                required: ["id", "title", "summary"]
              }
            }
          },
          required: ["resolvedTopic", "correctionMessage", "chapters"]
        }
      }
    });

    const data = JSON.parse(response.text || "{}");
    res.json(data);
  } catch (error: any) {
    console.error("Error generating outline:", error);
    res.status(500).json({ error: error.message || "Failed to generate study outline." });
  }
});

// 2. Generate detailed chapter material and its quiz
app.post("/api/study/chapter", async (req, res) => {
  try {
    const { topic, chapterTitle, chapterIndex, totalChapters } = req.body;
    if (!topic || !chapterTitle || typeof chapterIndex !== "number") {
      return res.status(400).json({ error: "Missing required parameters to generate chapter content." });
    }

    const ai = getAI();
    const isFirstChapter = chapterIndex === 1;
    
    const prompt = `
      You are an expert academic educator and technical content writer.
      Generate comprehensive, detailed, and high-quality study materials for Chapter ${chapterIndex}: "${chapterTitle}" as part of the overall topic: "${topic}".
      
      Requirements for Chapter Content:
      - Since this is Chapter ${chapterIndex} of ${totalChapters}, adjust the depth accordingly. ${
        isFirstChapter 
          ? "This is the introductory chapter. Make it accessible but rich, establishing solid fundamentals." 
          : "This is an advanced progressive chapter. Provide highly extensive data, practical applications, in-depth breakdowns, and thorough conceptual knowledge as requested by the user."
      }
      - Write in clear, well-formatted Markdown. Use bullet points, bold key terms, logical sections with clear headings, and illustrative code snippets or structured examples where appropriate.
      - Make the explanations extremely clear and educational. Do not cut corners or summarize heavily. Give extensive, thorough reading material.

      Requirements for Original Resource Links:
      - Provide exactly 2 or 3 links to high-quality, reputable, and active original web resource links relevant to this specific chapter (e.g., Wikipedia, official language documentation, MDN, standard academic journals, or trusted educational sites).
      - Do NOT use dummy URLs or mock domains. The URL must be a real web address matching the resource's official site.

      Requirements for Chapter Quiz:
      - Generate exactly 3 challenging multiple-choice questions to test the student's mastery of the material in this chapter.
      - Each question must have exactly 4 choices.
      - Ensure you provide varied correct choices. The correct option index MUST correctly reflect the true answer. We will shuffle these programmatically as well, so do your best to make all 4 choices realistic and robust.
    `;

    const response = await robustGenerateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            content: { 
              type: Type.STRING, 
              description: "The complete, detailed study guide for the chapter in Markdown format." 
            },
            links: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING, description: "Title/Name of the reference resource (e.g. 'Wikipedia - Deep Learning')" },
                  url: { type: Type.STRING, description: "Real, active URL link to the official resource (e.g. 'https://en.wikipedia.org/wiki/Deep_learning')" }
                },
                required: ["title", "url"]
              },
              description: "Exactly 2 or 3 highly relevant reference resource links."
            },
            quiz: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING, description: "Multiple choice question text." },
                  options: { 
                    type: Type.ARRAY, 
                    items: { type: Type.STRING },
                    description: "Exactly 4 options representing possible choices." 
                  },
                  correctOptionIndex: { 
                    type: Type.INTEGER, 
                    description: "The correct option index (0 to 3)." 
                  }
                },
                required: ["question", "options", "correctOptionIndex"]
              },
              description: "Exactly 3 distinct questions testing this chapter's material."
            }
          },
          required: ["content", "links", "quiz"]
        }
      }
    });

    const data = JSON.parse(response.text || "{}");
    
    // Programmatically shuffle options to prevent any generation bias (e.g. answer always option A)
    if (data.quiz && Array.isArray(data.quiz)) {
      data.quiz = shuffleQuizQuestions(data.quiz);
    }

    res.json(data);
  } catch (error: any) {
    console.error("Error generating chapter content:", error);
    res.status(500).json({ error: error.message || "Failed to generate chapter study material." });
  }
});

// 3. AI doubt simplifier / explainer
app.post("/api/study/simplify", async (req, res) => {
  try {
    const { text, context, question } = req.body;
    if (!text && !question) {
      return res.status(400).json({ error: "Please highlight text to simplify or ask a custom doubt." });
    }

    const ai = getAI();
    let prompt = "";
    if (text && question) {
      prompt = `
        You are a supportive, friendly, and highly skilled AI Tutor.
        A student is studying. They have highlighted the following text:
        "${text}"
        
        Within the context of this study chapter:
        "${context || ""}"
        
        They have asked this question about it:
        "${question}"
        
        Please simplify this concept. Explain it like the student is 10 years old, using clear analogies, friendly language, simple terms, and formatting (bullet points, bold highlights) to make it immediately intuitive.
      `;
    } else if (text) {
      prompt = `
        You are a supportive, friendly, and highly skilled AI Tutor.
        A student is struggling to understand this specific section of their study material:
        "${text}"
        
        Please simplify this concept. Break it down step-by-step using an intuitive analogy, plain english, and simple bullet points to make it easy to grasp. Keep the explanation clear, encouraging, and informative.
      `;
    } else {
      prompt = `
        You are a supportive, friendly, and highly skilled AI Tutor.
        A student has asked a question while studying:
        "${question}"
        
        Using the context of what they are learning:
        "${context || ""}"
        
        Please answer their doubt clearly and simply. Use basic terms, helpful analogies, and engaging markdown formatting to make the concept intuitive. Keep it brief but highly instructional.
      `;
    }

    const response = await robustGenerateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            simplifiedText: { 
              type: Type.STRING, 
              description: "The simplified, intuitive explanation formatted nicely in Markdown." 
            }
          },
          required: ["simplifiedText"]
        }
      }
    });

    const data = JSON.parse(response.text || "{}");
    res.json(data);
  } catch (error: any) {
    console.error("Error simplifying concept:", error);
    res.status(500).json({ error: error.message || "Failed to simplify concept." });
  }
});

// Setup Vite as middleware in development or serve static assets in production
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
