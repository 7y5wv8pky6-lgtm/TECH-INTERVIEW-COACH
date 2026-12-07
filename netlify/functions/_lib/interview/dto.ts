import type { InterviewSessionDTO, InterviewSummaryDTO } from "../../../../shared/api";
import type { InterviewSession, SessionSummary } from "../repositories/interviewRepository";

export const toSessionDTO = (s: InterviewSession): InterviewSessionDTO => ({
  id: s.id,
  status: s.status,
  targetRole: s.targetRole,
  experienceLevel: s.experienceLevel,
  language: s.language,
  topics: s.topics,
  difficulty: s.difficulty,
  durationMinutes: s.durationMinutes,
  maxQuestions: s.maxQuestions,
  startedAt: s.startedAt.toISOString(),
  endedAt: s.endedAt?.toISOString() ?? null,
});

export const toSummaryDTO = (s: SessionSummary): InterviewSummaryDTO => ({
  id: s.id,
  status: s.status,
  targetRole: s.targetRole,
  difficulty: s.difficulty,
  startedAt: s.startedAt.toISOString(),
  endedAt: s.endedAt?.toISOString() ?? null,
  questionCount: s.questionCount,
  answeredCount: s.answeredCount,
  overallScore: s.overallScore,
});
