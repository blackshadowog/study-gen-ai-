export interface ChapterOutline {
  id: number;
  title: string;
  summary: string;
}

export interface StudyOutline {
  resolvedTopic: string;
  correctionMessage: string;
  chapters: ChapterOutline[];
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctOptionIndex: number;
}

export interface ResourceLink {
  title: string;
  url: string;
}

export interface ChapterDetail {
  content: string;
  links: ResourceLink[];
  quiz: QuizQuestion[];
}

export interface ChapterProgress {
  solvedQuiz: boolean;
  selectedAnswers: { [questionIndex: number]: number };
  quizPassed: boolean;
  score: number; // number of correct answers
}

export interface StudyState {
  topic: string;
  outline: StudyOutline | null;
  chapterDetails: { [chapterId: number]: ChapterDetail };
  progress: {
    currentChapterId: number; // currently viewing chapter ID
    maxUnlockedChapterId: number; // highest unlocked chapter ID
    chapterProgress: { [chapterId: number]: ChapterProgress };
  };
}
