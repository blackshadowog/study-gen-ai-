import React, { useState, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import {
  GraduationCap,
  BookOpen,
  ArrowRight,
  Sparkles,
  HelpCircle,
  Lightbulb,
  ExternalLink,
  RotateCcw,
  CheckCircle,
  AlertCircle,
  Lock,
  ArrowLeft,
  Github,
  Linkedin,
  MessageSquare,
  Search,
  BookMarked,
  Info,
  ChevronRight,
  Check,
  X,
  Menu,
  Moon,
  Sun
} from "lucide-react";
import { StudyOutline, ChapterDetail, StudyState, ChapterProgress } from "./types";
import Navbar from "./components/Navbar";

// Initial list of suggestions for the landing page
const PRESET_TOPICS = [
  "Transformer Neural Networks",
  "Quantum Computing Basics",
  "Photosynthesis Process",
  "Blockchain and Smart Contracts",
  "The Rise of Ancient Rome"
];

export default function App() {
  // Theme state
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("study-gen-ai-theme");
      if (saved) return saved === "dark";
      return window.matchMedia("(prefers-color-scheme: dark)").matches;
    }
    return false;
  });

  // State parameters
  const [topicInput, setTopicInput] = useState("");
  const [loadingOutline, setLoadingOutline] = useState(false);
  const [loadingChapter, setLoadingChapter] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  
  // App state loaded from localStorage or default
  const [state, setState] = useState<StudyState>(() => {
    const saved = localStorage.getItem("study-gen-ai-state-v1");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Error reading saved state", e);
      }
    }
    return {
      topic: "",
      outline: null,
      chapterDetails: {},
      progress: {
        currentChapterId: 1,
        maxUnlockedChapterId: 1,
        chapterProgress: {}
      }
    };
  });

  // Interactive tutor section states
  const [tutorQuestion, setTutorQuestion] = useState("");
  const [selectedTextToSimplify, setSelectedTextToSimplify] = useState("");
  const [tutorAnswer, setTutorAnswer] = useState("");
  const [loadingTutor, setLoadingTutor] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Apply dark mode class to root html element
  useEffect(() => {
    const root = window.document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem("study-gen-ai-theme", darkMode ? "dark" : "light");
  }, [darkMode]);

  // Persist study state
  useEffect(() => {
    localStorage.setItem("study-gen-ai-state-v1", JSON.stringify(state));
  }, [state]);

  // Handle selection of text in chapter content to simplify it
  const handleTextSelection = () => {
    const selection = window.getSelection();
    if (selection) {
      const text = selection.toString().trim();
      if (text.length > 5 && text.length < 500) {
        setSelectedTextToSimplify(text);
      }
    }
  };

  // Reset to initial home view
  const handleBackToHome = () => {
    setState({
      topic: "",
      outline: null,
      chapterDetails: {},
      progress: {
        currentChapterId: 1,
        maxUnlockedChapterId: 1,
        chapterProgress: {}
      }
    });
    setTopicInput("");
    setErrorMsg("");
    setTutorAnswer("");
    setSelectedTextToSimplify("");
    setTutorQuestion("");
  };

  // Submit and fetch study outline
  const handleStartStudy = async (targetTopic: string) => {
    const queryTopic = targetTopic.trim();
    if (!queryTopic) return;

    setLoadingOutline(true);
    setErrorMsg("");
    setTutorAnswer("");
    setSelectedTextToSimplify("");
    
    try {
      const response = await fetch("/api/study/outline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: queryTopic })
      });

      if (!response.ok) {
        throw new Error("Failed to generate course outline. Please try again.");
      }

      const outlineData: StudyOutline = await response.json();
      
      const newState: StudyState = {
        topic: outlineData.resolvedTopic,
        outline: outlineData,
        chapterDetails: {},
        progress: {
          currentChapterId: 1,
          maxUnlockedChapterId: 1,
          chapterProgress: {}
        }
      };

      setState(newState);
      
      // Immediately fetch content for chapter 1
      if (outlineData.chapters && outlineData.chapters.length > 0) {
        await fetchChapterContent(outlineData.resolvedTopic, outlineData.chapters[0].title, 1, outlineData.chapters.length, newState);
      }

    } catch (err: any) {
      setErrorMsg(err.message || "An unexpected error occurred.");
    } finally {
      setLoadingOutline(false);
    }
  };

  // Fetch individual chapter material and its quiz
  const fetchChapterContent = async (
    topicName: string, 
    chapterTitle: string, 
    chapterId: number, 
    totalChapters: number,
    currentState: StudyState
  ) => {
    setLoadingChapter(true);
    setErrorMsg("");
    try {
      const response = await fetch("/api/study/chapter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topicName,
          chapterTitle: chapterTitle,
          chapterIndex: chapterId,
          totalChapters: totalChapters
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to load content for Chapter ${chapterId}. Please reload.`);
      }

      const detail: ChapterDetail = await response.json();

      setState((prev) => {
        const updatedDetails = {
          ...prev.chapterDetails,
          [chapterId]: detail
        };
        const updatedProgress = {
          ...prev.progress,
          currentChapterId: chapterId,
          chapterProgress: {
            ...prev.progress.chapterProgress,
            [chapterId]: prev.progress.chapterProgress[chapterId] || {
              solvedQuiz: false,
              selectedAnswers: {},
              quizPassed: false,
              score: 0
            }
          }
        };

        return {
          ...prev,
          chapterDetails: updatedDetails,
          progress: updatedProgress
        };
      });

    } catch (err: any) {
      setErrorMsg(err.message || "Could not retrieve chapter content.");
    } finally {
      setLoadingChapter(false);
    }
  };

  // Switch to an unlocked chapter
  const handleSelectChapter = async (chapterId: number) => {
    if (!state.outline) return;
    if (chapterId > state.progress.maxUnlockedChapterId) return;

    const chapterObj = state.outline.chapters.find(c => c.id === chapterId);
    if (!chapterObj) return;

    // Check if we already have detailed material fetched
    if (state.chapterDetails[chapterId]) {
      setState(prev => ({
        ...prev,
        progress: {
          ...prev.progress,
          currentChapterId: chapterId
        }
      }));
    } else {
      await fetchChapterContent(
        state.topic, 
        chapterObj.title, 
        chapterId, 
        state.outline.chapters.length, 
        state
      );
    }
    setMobileMenuOpen(false);
  };

  // Select quiz option
  const handleSelectQuizOption = (questionIndex: number, optionIndex: number) => {
    const currentChId = state.progress.currentChapterId;
    setState(prev => {
      const currentProg = prev.progress.chapterProgress[currentChId] || {
        solvedQuiz: false,
        selectedAnswers: {},
        quizPassed: false,
        score: 0
      };

      if (currentProg.solvedQuiz) return prev; // already submitted

      const updatedAnswers = {
        ...currentProg.selectedAnswers,
        [questionIndex]: optionIndex
      };

      return {
        ...prev,
        progress: {
          ...prev.progress,
          chapterProgress: {
            ...prev.progress.chapterProgress,
            [currentChId]: {
              ...currentProg,
              selectedAnswers: updatedAnswers
            }
          }
        }
      };
    });
  };

  // Submit and grade quiz
  const handleSubmitQuiz = () => {
    const currentChId = state.progress.currentChapterId;
    const currentDetails = state.chapterDetails[currentChId];
    const currentProg = state.progress.chapterProgress[currentChId];

    if (!currentDetails || !currentProg) return;

    const questions = currentDetails.quiz;
    let score = 0;
    
    // Grade questions
    questions.forEach((q, idx) => {
      if (currentProg.selectedAnswers[idx] === q.correctOptionIndex) {
        score++;
      }
    });

    const passed = score === questions.length; // Must score 100% to pass and unlock

    setState(prev => {
      const updatedProgObj = {
        ...prev.progress.chapterProgress[currentChId],
        solvedQuiz: true,
        quizPassed: passed,
        score
      };

      let newMaxUnlocked = prev.progress.maxUnlockedChapterId;
      if (passed && prev.outline) {
        // If passed, unlock next chapter if available
        if (currentChId === prev.progress.maxUnlockedChapterId && currentChId < prev.outline.chapters.length) {
          newMaxUnlocked = currentChId + 1;
        }
      }

      return {
        ...prev,
        progress: {
          ...prev.progress,
          maxUnlockedChapterId: newMaxUnlocked,
          chapterProgress: {
            ...prev.progress.chapterProgress,
            [currentChId]: updatedProgObj
          }
        }
      };
    });
  };

  // Move to next unlocked chapter
  const handleProceedToNextChapter = async () => {
    if (!state.outline) return;
    const nextId = state.progress.currentChapterId + 1;
    if (nextId <= state.progress.maxUnlockedChapterId) {
      await handleSelectChapter(nextId);
    }
  };

  // Reset current quiz to retry
  const handleRetryQuiz = () => {
    const currentChId = state.progress.currentChapterId;
    setState(prev => {
      return {
        ...prev,
        progress: {
          ...prev.progress,
          chapterProgress: {
            ...prev.progress.chapterProgress,
            [currentChId]: {
              solvedQuiz: false,
              selectedAnswers: {},
              quizPassed: false,
              score: 0
            }
          }
        }
      };
    });
  };

  // Ask dynamic AI Tutor to simplify text or answer custom doubt
  const handleAskTutor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tutorQuestion && !selectedTextToSimplify) return;

    setLoadingTutor(true);
    setTutorAnswer("");

    const currentChId = state.progress.currentChapterId;
    const context = state.chapterDetails[currentChId]?.content || "";

    try {
      const response = await fetch("/api/study/simplify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: selectedTextToSimplify,
          context: context,
          question: tutorQuestion
        })
      });

      if (!response.ok) {
        throw new Error("Tutor was unable to respond. Please try again.");
      }

      const resData = await response.json();
      setTutorAnswer(resData.simplifiedText);
    } catch (err: any) {
      setTutorAnswer(`Error: ${err.message || "Unable to retrieve explanation right now."}`);
    } finally {
      setLoadingTutor(false);
    }
  };

  const currentChId = state.progress.currentChapterId;
  const currentChapterOutline = state.outline?.chapters.find(c => c.id === currentChId);
  const currentChapterDetails = state.chapterDetails[currentChId];
  const currentChapterProg = state.progress.chapterProgress[currentChId] || {
    solvedQuiz: false,
    selectedAnswers: {},
    quizPassed: false,
    score: 0
  };

  return (
    <div className="min-h-screen flex flex-col font-sans bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors duration-200">
      
      {/* Dynamic Navbar */}
      <Navbar
        topic={state.topic}
        chapters={state.outline?.chapters || []}
        currentChapterId={currentChId}
        maxUnlockedChapterId={state.progress.maxUnlockedChapterId}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        onBackToHome={handleBackToHome}
        onSelectChapter={handleSelectChapter}
      />

      {/* Main Container */}
      <div className="flex-1 flex flex-col md:flex-row max-w-8xl w-full mx-auto p-4 sm:p-6 lg:p-8 gap-6">

        {/* Left Side: Learn List (only shown once a topic outline is generated) */}
        {state.outline && (
          <aside className="w-full md:w-80 flex flex-col shrink-0 space-y-4">
            
            {/* Outline list */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display font-bold text-base flex items-center space-x-2 text-slate-900 dark:text-slate-50">
                  <BookOpen className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                  <span>Learning Path</span>
                </h3>
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  {state.progress.maxUnlockedChapterId} / {state.outline.chapters.length} Unlocked
                </span>
              </div>

              <div className="space-y-3">
                {state.outline.chapters.map((ch) => {
                  const isCurrent = ch.id === currentChId;
                  const isUnlocked = ch.id <= state.progress.maxUnlockedChapterId;
                  const isQuizPassed = state.progress.chapterProgress[ch.id]?.quizPassed;

                  return (
                    <button
                      key={ch.id}
                      disabled={!isUnlocked}
                      onClick={() => handleSelectChapter(ch.id)}
                      className={`w-full text-left p-3.5 rounded-xl transition-all border flex items-start space-x-3 group focus:outline-none ${
                        isCurrent
                          ? "bg-blue-50/70 dark:bg-blue-950/25 border-blue-200 dark:border-blue-900/60 ring-1 ring-blue-500/10"
                          : isUnlocked
                          ? "bg-slate-50 hover:bg-slate-100 dark:bg-slate-900/50 dark:hover:bg-slate-800/80 border-slate-200/60 dark:border-slate-800"
                          : "bg-slate-100/50 dark:bg-slate-900/10 border-slate-100 dark:border-slate-900/30 opacity-55 cursor-not-allowed"
                      }`}
                      id={`sidebar-chapter-btn-${ch.id}`}
                    >
                      <div className="mt-0.5">
                        {isQuizPassed ? (
                          <div className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-xs">
                            <Check className="h-3 w-3" />
                          </div>
                        ) : isUnlocked ? (
                          <div className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-mono font-bold ${
                            isCurrent 
                              ? "bg-blue-600 text-white" 
                              : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                          }`}>
                            {ch.id}
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-900/80 text-slate-400 dark:text-slate-600 flex items-center justify-center">
                            <Lock className="h-3 w-3" />
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className={`text-xs font-bold font-mono uppercase tracking-wider ${
                            isCurrent ? "text-blue-600 dark:text-blue-400" : "text-slate-400 dark:text-slate-500"
                          }`}>
                            Chapter {ch.id}
                          </span>
                          {!isUnlocked && (
                            <span className="text-[10px] text-slate-400 dark:text-slate-600 font-medium">Locked</span>
                          )}
                        </div>
                        <h4 className={`text-sm font-semibold truncate ${
                          isCurrent 
                            ? "text-slate-900 dark:text-white" 
                            : isUnlocked 
                            ? "text-slate-700 dark:text-slate-300 group-hover:text-blue-600 dark:group-hover:text-blue-400" 
                            : "text-slate-400 dark:text-slate-600"
                        }`}>
                          {ch.title}
                        </h4>
                        <p className="text-xs text-slate-400 dark:text-slate-500 line-clamp-1 mt-0.5">
                          {ch.summary}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* AI Doubt Simplifier panel */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col space-y-3">
              <div className="flex items-center space-x-2 text-slate-900 dark:text-slate-50">
                <Sparkles className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                <h3 className="font-display font-bold text-base">AI Doubt Solver</h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Highlight any text inside the chapter material, or type a custom question below to simplify.
              </p>

              {selectedTextToSimplify && (
                <div className="p-3 bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/40 rounded-xl relative">
                  <div className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase mb-1">
                    Selected Text to Simplify:
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 italic">
                    "{selectedTextToSimplify}"
                  </p>
                  <button
                    onClick={() => setSelectedTextToSimplify("")}
                    className="absolute top-2 right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    title="Clear selection"
                    id="clear-selection-btn"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <form onSubmit={handleAskTutor} className="space-y-2.5">
                <textarea
                  value={tutorQuestion}
                  onChange={(e) => setTutorQuestion(e.target.value)}
                  placeholder="What can I simplify or explain about this chapter?"
                  rows={3}
                  className="w-full p-3 text-xs bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 outline-none transition-all resize-none"
                  id="tutor-question-input"
                />
                <button
                  type="submit"
                  disabled={loadingTutor || (!tutorQuestion && !selectedTextToSimplify)}
                  className="w-full flex items-center justify-center space-x-2 py-2.5 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm shadow-blue-500/10 focus:outline-none"
                  id="ask-tutor-submit-btn"
                >
                  {loadingTutor ? (
                    <span className="flex items-center space-x-1.5">
                      <span className="w-2 h-2 bg-white rounded-full animate-bounce" />
                      <span className="w-2 h-2 bg-white rounded-full animate-bounce [animation-delay:0.2s]" />
                      <span className="w-2 h-2 bg-white rounded-full animate-bounce [animation-delay:0.4s]" />
                    </span>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Ask AI Tutor</span>
                    </>
                  )}
                </button>
              </form>

              {tutorAnswer && (
                <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 rounded-xl overflow-y-auto max-h-60 mt-2">
                  <div className="flex items-center space-x-1.5 mb-2 text-blue-600 dark:text-blue-400">
                    <Lightbulb className="h-4 w-4" />
                    <span className="text-xs font-bold">Simplified Answer:</span>
                  </div>
                  <div className="text-xs prose prose-slate dark:prose-invert prose-xs max-w-none text-slate-600 dark:text-slate-300">
                    <ReactMarkdown>{tutorAnswer}</ReactMarkdown>
                  </div>
                </div>
              )}
            </div>

            {/* Creator Footer inside Sidebar */}
            <div className="bg-slate-100/60 dark:bg-slate-900/40 border border-slate-200/40 dark:border-slate-800/40 rounded-2xl p-4 text-center">
              <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2">
                Built by "blackshadow"
              </div>
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Abhishek Kumar Tiwari
              </div>
              <div className="text-[10px] text-slate-400 dark:text-slate-500 italic mb-3">
                Full-Stack AI Developer
              </div>
              <div className="flex justify-center space-x-2">
                <a
                  href="https://github.com/blackshadowog"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-500 text-slate-600 dark:text-slate-300 rounded-lg transition-colors focus:outline-none"
                  title="GitHub profile"
                  id="creator-github-link"
                >
                  <Github className="h-4 w-4" />
                </a>
                <a
                  href="https://www.linkedin.com/in/abhishek-kumar-tiwari-b448b5328/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-500 text-slate-600 dark:text-slate-300 rounded-lg transition-colors focus:outline-none"
                  title="LinkedIn profile"
                  id="creator-linkedin-link"
                >
                  <Linkedin className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                </a>
              </div>
            </div>
          </aside>
        )}

        {/* Right Side: Primary Viewport */}
        <main className="flex-1 flex flex-col min-w-0">

          {/* 1. Dashboard Landing View (if outline is empty) */}
          {!state.outline ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center max-w-2xl mx-auto py-12 px-4 space-y-8">
              
              <div className="space-y-3">
                <div className="inline-flex p-4 bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 rounded-3xl shadow-sm shadow-blue-500/10">
                  <GraduationCap className="h-12 w-12" />
                </div>
                <h1 className="text-4xl sm:text-5xl font-display font-extrabold tracking-tight bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 dark:from-blue-400 dark:via-blue-300 dark:to-indigo-400 bg-clip-text text-transparent">
                  Study Gen AI
                </h1>
                <p className="text-slate-600 dark:text-slate-400 text-base sm:text-lg max-w-md mx-auto leading-relaxed">
                  Generate customized structured courses on any topic. Complete interactive quizzes to unlock and master higher levels of complexity.
                </p>
              </div>

              {/* Topic search / input box */}
              <div className="w-full bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-md">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleStartStudy(topicInput);
                  }}
                  className="space-y-4"
                >
                  <div>
                    <label htmlFor="topic-search" className="block text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider text-left mb-2 ml-1">
                      Enter what you want to learn:
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        id="topic-search"
                        value={topicInput}
                        onChange={(e) => setTopicInput(e.target.value)}
                        placeholder="e.g. quantum physics, javarsipt, artificial intelligence..."
                        required
                        className="w-full pl-12 pr-4 py-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium"
                      />
                      <Search className="absolute left-4 top-4 h-5 w-5 text-slate-400" />
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="p-3 bg-rose-50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-medium text-left flex items-start space-x-2">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loadingOutline || !topicInput.trim()}
                    className="w-full flex items-center justify-center space-x-2 py-3.5 px-6 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold transition-all disabled:opacity-50 shadow-md shadow-blue-500/20 focus:outline-none hover:-translate-y-0.5 duration-150"
                    id="submit-topic-btn"
                  >
                    {loadingOutline ? (
                      <span className="flex items-center space-x-2">
                        <span className="w-2.5 h-2.5 bg-white rounded-full animate-bounce" />
                        <span className="w-2.5 h-2.5 bg-white rounded-full animate-bounce [animation-delay:0.2s]" />
                        <span className="w-2.5 h-2.5 bg-white rounded-full animate-bounce [animation-delay:0.4s]" />
                        <span className="text-sm">Mapping Learning Path...</span>
                      </span>
                    ) : (
                      <>
                        <Sparkles className="h-5 w-5" />
                        <span>Generate Study Material</span>
                      </>
                    )}
                  </button>
                </form>

                {/* Preset Suggestions */}
                <div className="mt-6 border-t border-slate-100 dark:border-slate-800/80 pt-5">
                  <span className="block text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider text-left mb-3">
                    Popular Topics:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {PRESET_TOPICS.map((topic, i) => (
                      <button
                        key={i}
                        onClick={() => {
                          setTopicInput(topic);
                          handleStartStudy(topic);
                        }}
                        className="px-3.5 py-1.5 bg-slate-50 hover:bg-blue-50 dark:bg-slate-950 dark:hover:bg-blue-950/40 text-slate-600 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-300 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold transition-all focus:outline-none"
                        id={`preset-topic-${i}`}
                      >
                        {topic}
                      </button>
                    ))}
                  </div>
                </div>

              </div>

              {/* Home Landing Footer Details */}
              <div className="text-xs text-slate-400 dark:text-slate-500 space-y-2 mt-8">
                <p>Designed and built for educational growth and mastery of AI concepts.</p>
                <div className="flex justify-center items-center space-x-3 text-sm">
                  <a href="https://github.com/blackshadowog" target="_blank" rel="noopener noreferrer" className="hover:text-slate-700 dark:hover:text-slate-300 transition-colors flex items-center space-x-1">
                    <Github className="h-4 w-4" /> <span>GitHub</span>
                  </a>
                  <span>•</span>
                  <a href="https://www.linkedin.com/in/abhishek-kumar-tiwari-b448b5328/" target="_blank" rel="noopener noreferrer" className="hover:text-blue-500 transition-colors flex items-center space-x-1">
                    <Linkedin className="h-4 w-4" /> <span>LinkedIn</span>
                  </a>
                </div>
                <p className="text-[11px] font-mono opacity-80">
                  Built by <span className="font-bold">"blackshadow"</span> (Abhishek Kumar Tiwari)
                </p>
              </div>

            </div>
          ) : (

            // 2. Active Study Course View
            <div className="space-y-6">

              {/* Typo Correction Banner if any */}
              {state.outline.correctionMessage && (
                <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200/60 dark:border-blue-900/60 rounded-2xl p-4 flex items-start space-x-3.5">
                  <div className="p-1.5 bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-400 rounded-lg shrink-0">
                    <Info className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider block">
                      AI Auto-Understanding Note:
                    </span>
                    <p className="text-xs text-slate-700 dark:text-slate-300 font-medium leading-relaxed mt-0.5">
                      {state.outline.correctionMessage}
                    </p>
                  </div>
                </div>
              )}

              {/* Active Loading indicator */}
              {loadingChapter ? (
                <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-12 text-center shadow-sm">
                  <div className="inline-block relative w-16 h-16">
                    <div className="absolute inset-0 rounded-full border-4 border-slate-100 dark:border-slate-800" />
                    <div className="absolute inset-0 rounded-full border-4 border-blue-600 border-t-transparent animate-spin" />
                  </div>
                  <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white mt-6">
                    Generating Chapter {currentChId} Study Material...
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-2 leading-relaxed">
                    Analyzing academic publications and synthesising deep, progressive learning material with interactive questions.
                  </p>
                </div>
              ) : currentChapterDetails ? (
                
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                  {/* Left part of the study: Chapter Content (2 Columns on large screen) */}
                  <div className="lg:col-span-2 space-y-6">
                    
                    <article className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
                      {/* Chapter Header */}
                      <div className="p-6 sm:p-8 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <span className="text-xs font-bold font-mono text-blue-600 dark:text-blue-400 uppercase tracking-widest block">
                            Chapter {currentChId} of {state.outline.chapters.length}
                          </span>
                          <h2 className="text-2xl font-display font-extrabold text-slate-900 dark:text-white leading-tight">
                            {currentChapterOutline?.title}
                          </h2>
                        </div>
                      </div>

                      {/* Chapter Markdown Content */}
                      <div 
                        onMouseUp={handleTextSelection}
                        className="p-6 sm:p-8 markdown-body dark:prose-invert prose prose-slate max-w-none text-slate-700 dark:text-slate-300 selection:bg-blue-100 dark:selection:bg-blue-950/80"
                      >
                        <ReactMarkdown>{currentChapterDetails.content}</ReactMarkdown>
                      </div>

                      {/* Interactive help prompt inside article */}
                      <div className="px-6 py-5 sm:px-8 border-t border-slate-100 dark:border-slate-800/80 bg-blue-50/30 dark:bg-blue-950/10 flex items-center justify-between gap-4">
                        <div className="flex items-center space-x-2.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
                          </span>
                          <span>Need simplification? Select any sentence above to explain, or ask the tutor on the left side.</span>
                        </div>
                      </div>
                    </article>

                    {/* Original Resource Links */}
                    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
                      <div className="flex items-center space-x-2.5">
                        <BookMarked className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                        <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                          Verified Reference Material & Resources
                        </h3>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        These original external links represent reputable reference materials suggested by our educator to provide more extensive theoretical knowledge:
                      </p>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        {currentChapterDetails.links.map((lnk, idx) => (
                          <a
                            key={idx}
                            href={lnk.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between p-3.5 bg-slate-50 hover:bg-blue-50/50 dark:bg-slate-950 dark:hover:bg-blue-950/30 border border-slate-200/80 dark:border-slate-800/80 hover:border-blue-400/60 dark:hover:border-blue-800 rounded-2xl text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-all focus:outline-none group"
                            id={`resource-link-${idx}`}
                          >
                            <span className="truncate mr-3">{lnk.title}</span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-blue-500 transition-colors" />
                          </a>
                        ))}
                      </div>
                    </div>

                  </div>

                  {/* Right Column of study: Progressive Quiz panel (1 Column on large screen) */}
                  <div className="space-y-6">
                    
                    <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-blue-600 dark:border-blue-500 p-6 shadow-md shadow-blue-500/5 flex flex-col">
                      
                      <div className="flex items-center justify-between mb-5">
                        <div className="flex items-center space-x-2">
                          <span className="px-2.5 py-1 bg-blue-600 text-white text-[10px] font-bold rounded-lg uppercase tracking-wider">
                            Chapter Quiz
                          </span>
                          <h3 className="font-display font-extrabold text-base text-slate-950 dark:text-white">
                            Chapter {currentChId} Exam
                          </h3>
                        </div>
                        <HelpCircle className="h-5 w-5 text-blue-600" />
                      </div>

                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-4">
                        Test your understanding to unlock the next chapter! You must score **100% (3 out of 3)** to advance.
                      </p>

                      <div className="space-y-5 flex-1">
                        {currentChapterDetails.quiz.map((q, qIdx) => {
                          const selectedOpt = currentChapterProg.selectedAnswers[qIdx];
                          const isSolved = currentChapterProg.solvedQuiz;
                          
                          return (
                            <div key={qIdx} className="space-y-2 border-b border-slate-100 dark:border-slate-800/60 pb-4 last:border-0 last:pb-0">
                              <span className="block text-[11px] font-mono font-bold text-slate-400 dark:text-slate-500">
                                QUESTION {qIdx + 1} OF {currentChapterDetails.quiz.length}
                              </span>
                              <h4 className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 leading-relaxed">
                                {q.question}
                              </h4>

                              <div className="space-y-2 pt-1">
                                {q.options.map((opt, oIdx) => {
                                  const isSelected = selectedOpt === oIdx;
                                  const isCorrectSlot = oIdx === q.correctOptionIndex;
                                  
                                  let optionStyle = "border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 bg-slate-50/50 dark:bg-slate-900/50 hover:border-blue-400 dark:hover:border-blue-800";
                                  let pill = "◯";
                                  
                                  if (isSelected) {
                                    optionStyle = "border-blue-500 dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 font-medium";
                                    pill = "●";
                                  }

                                  // Post-submission style highlights
                                  if (isSolved) {
                                    if (isCorrectSlot) {
                                      optionStyle = "border-emerald-500 dark:border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 font-medium";
                                      pill = "✓";
                                    } else if (isSelected) {
                                      optionStyle = "border-rose-400 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-medium";
                                      pill = "✗";
                                    } else {
                                      optionStyle = "border-slate-100 dark:border-slate-800 bg-slate-50/20 dark:bg-slate-900/10 text-slate-400 dark:text-slate-600 opacity-60";
                                      pill = "◯";
                                    }
                                  }

                                  return (
                                    <button
                                      key={oIdx}
                                      disabled={isSolved}
                                      onClick={() => handleSelectQuizOption(qIdx, oIdx)}
                                      className={`w-full text-left p-3 border rounded-2xl text-xs flex justify-between items-center transition-all focus:outline-none ${optionStyle}`}
                                      id={`question-${qIdx}-option-${oIdx}`}
                                    >
                                      <span className="flex-1 pr-2">{opt}</span>
                                      <span className="text-xs font-mono font-bold shrink-0">{pill}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Action buttons for Quiz */}
                      <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
                        
                        {!currentChapterProg.solvedQuiz ? (
                          <button
                            onClick={handleSubmitQuiz}
                            disabled={Object.keys(currentChapterProg.selectedAnswers).length < currentChapterDetails.quiz.length}
                            className="w-full flex items-center justify-center space-x-2 py-3.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm rounded-2xl shadow-sm transition-all focus:outline-none"
                            id="quiz-submit-btn"
                          >
                            <span>Submit Quiz Answers</span>
                          </button>
                        ) : (
                          <div className="space-y-3">
                            
                            {currentChapterProg.quizPassed ? (
                              <div className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900 p-4 rounded-2xl space-y-2.5">
                                <div className="flex items-center space-x-2 text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle className="h-5 w-5" />
                                  <span className="font-bold text-sm">Perfect Score! Passed!</span>
                                </div>
                                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                                  Excellent! You got **{currentChapterProg.score} out of {currentChapterDetails.quiz.length}** questions correct. The next progressive module has been unlocked.
                                </p>
                                
                                {currentChId < (state.outline?.chapters.length || 0) ? (
                                  <button
                                    onClick={handleProceedToNextChapter}
                                    className="w-full flex items-center justify-center space-x-2 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition-all focus:outline-none mt-2"
                                    id="quiz-next-btn"
                                  >
                                    <span>Advance to Chapter {currentChId + 1}</span>
                                    <ChevronRight className="h-4 w-4" />
                                  </button>
                                ) : (
                                  <div className="p-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl text-center font-bold text-xs">
                                    🎓 Course Completed! Outstanding Job!
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="bg-rose-50 dark:bg-rose-950/20 border border-rose-200/80 dark:border-rose-900 p-4 rounded-2xl space-y-2.5">
                                <div className="flex items-center space-x-2 text-rose-700 dark:text-rose-400">
                                  <AlertCircle className="h-5 w-5" />
                                  <span className="font-bold text-sm">Review Required ({currentChapterProg.score}/3)</span>
                                </div>
                                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                                  You must answer all **3 questions** correctly to unlock the next progressive chapter. Re-read the chapter text carefully or use the AI Tutor to clarify tough concepts!
                                </p>
                                <button
                                  onClick={handleRetryQuiz}
                                  className="w-full flex items-center justify-center space-x-2 py-3 bg-slate-900 hover:bg-slate-800 dark:bg-slate-850 dark:hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition-all focus:outline-none"
                                  id="quiz-retry-btn"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  <span>Retry This Quiz</span>
                                </button>
                              </div>
                            )}

                          </div>
                        )}

                      </div>

                    </div>

                  </div>

                </div>

              ) : (
                <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-12 text-center shadow-sm">
                  <AlertCircle className="h-8 w-8 text-rose-500 mx-auto mb-4" />
                  <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    Study Material Unavailable
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-2">
                    We were unable to load the chapter details. Please check your internet connection or hit retry.
                  </p>
                  <button
                    onClick={() => handleSelectChapter(currentChId)}
                    className="mt-4 px-5 py-2.5 bg-blue-600 text-white text-xs font-bold rounded-xl hover:bg-blue-700"
                    id="retry-chapter-fetch-btn"
                  >
                    Retry Loading Chapter
                  </button>
                </div>
              )}

            </div>
          )}

        </main>

      </div>
    </div>
  );
}
