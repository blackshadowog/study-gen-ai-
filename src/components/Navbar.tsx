import React from "react";
import { BookOpen, Moon, Sun, ArrowLeft, GraduationCap } from "lucide-react";
import { ChapterOutline } from "../types";

interface NavbarProps {
  topic: string;
  chapters: ChapterOutline[];
  currentChapterId: number;
  maxUnlockedChapterId: number;
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
  onBackToHome: () => void;
  onSelectChapter: (id: number) => void;
}

export default function Navbar({
  topic,
  chapters,
  currentChapterId,
  maxUnlockedChapterId,
  darkMode,
  setDarkMode,
  onBackToHome,
  onSelectChapter,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Left Section: Logo & Topic Title */}
        <div className="flex items-center space-x-3 min-w-0">
          <button
            onClick={onBackToHome}
            className="flex items-center space-x-2 text-slate-800 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 font-semibold group transition-colors focus:outline-none"
            id="logo-btn"
          >
            <div className="p-2 bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 rounded-lg group-hover:scale-105 transition-transform duration-200">
              <GraduationCap className="h-6 w-6" />
            </div>
            <span className="font-display text-lg tracking-tight hidden sm:inline">
              Study Gen AI
            </span>
          </button>

          {topic && (
            <>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">|</span>
              <div className="text-sm font-medium text-slate-600 dark:text-slate-300 truncate max-w-[150px] md:max-w-[300px]">
                Topic: <span className="text-blue-600 dark:text-blue-400 font-semibold">{topic}</span>
              </div>
            </>
          )}
        </div>

        {/* Center Section: Progress Tracker (only shown if outline/chapters are loaded) */}
        {chapters.length > 0 && (
          <nav className="hidden md:flex items-center space-x-1" aria-label="Chapter progress">
            {chapters.map((ch, idx) => {
              const isCurrent = ch.id === currentChapterId;
              const isUnlocked = ch.id <= maxUnlockedChapterId;
              
              return (
                <button
                  key={ch.id}
                  disabled={!isUnlocked}
                  onClick={() => onSelectChapter(ch.id)}
                  className={`px-3 py-1.5 text-xs font-mono rounded-full transition-all flex items-center space-x-1.5 focus:outline-none ${
                    isCurrent
                      ? "bg-blue-600 text-white shadow-sm shadow-blue-500/20 font-semibold"
                      : isUnlocked
                      ? "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-950/80"
                      : "bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-600 cursor-not-allowed"
                  }`}
                  id={`nav-chapter-${ch.id}`}
                  title={ch.title}
                >
                  <span>Ch {ch.id}</span>
                  {isCurrent && <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />}
                </button>
              );
            })}
          </nav>
        )}

        {/* Right Section: Actions */}
        <div className="flex items-center space-x-2">
          {topic && (
            <button
              onClick={onBackToHome}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all focus:outline-none"
              id="back-home-btn"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>New Topic</span>
            </button>
          )}

          <button
            onClick={() => setDarkMode(!darkMode)}
            className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all focus:outline-none"
            aria-label="Toggle theme"
            id="theme-toggle-btn"
          >
            {darkMode ? <Sun className="h-5 w-5 text-amber-400" /> : <Moon className="h-5 w-5 text-blue-600" />}
          </button>
        </div>
      </div>
    </header>
  );
}
