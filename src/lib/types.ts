import type { MusicStageMap } from "@/lib/audio/audioConfig";

export type QuestionTypeDTO = "YES_NO" | "OPEN_ENDED" | "VIEW_ONLY";
export type YesNoChoiceDTO = "YES" | "NO";

export interface QuestionDTO {
  id: string;
  order: number;
  slug: string;
  text: string;
  type: QuestionTypeDTO;
}

export interface AnswerDTO {
  id: string;
  sessionId: string;
  questionId: string;
  questionText: string;
  questionType: QuestionTypeDTO;
  yesNoAnswer: YesNoChoiceDTO | null;
  textAnswer: string | null;
  submittedAt: string;
}

export interface ClosingConfigDTO {
  title: string;
  message: string;
  signature: string;
}

export interface AccessWindowConfigDTO {
  enabled: boolean;
  openTime: string; // 24-hour "HH:MM", e.g. "23:00"
  closeTime: string; // 24-hour "HH:MM", e.g. "00:00"
  desktopOnly: boolean;
}

export interface PhotoDTO {
  id: string;
  name: string;
  caption: string | null;
  url: string;
}

export interface VisitorSessionPayload {
  session: {
    id: string;
    isCompleted: boolean;
    completedAt: string | null;
    createdAt: string;
    lastQuestionIndex: number;
  };
  questions: QuestionDTO[];
  answers: AnswerDTO[];
  closing: ClosingConfigDTO;
  musicMap?: MusicStageMap;
  photos?: PhotoDTO[];
}

export interface AdminStatsDTO {
  totalSessions: number;
  completedSessions: number;
  incompleteSessions: number;
  totalAnswers: number;
  yesCount: number;
  noCount: number;
  openEndedCount: number;
}

export interface AdminSessionDetailDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  isCompleted: boolean;
  lastQuestionIndex: number;
  userAgent: string | null;
  answerCount: number;
  answers: AnswerDTO[];
}

export const FIRST_QUESTION_EXACT =
  "Kadaisiya soldrenga last sorry, last year enna theivasenji mothal yepidi irunthingalo apdiyae irunga";
