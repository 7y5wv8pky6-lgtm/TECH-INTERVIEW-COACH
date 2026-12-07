-- 0002_ai_fields.sql — fields required by the AI layer (stage 4)

-- How the AI judged the answer (PRD §3.2: off-topic / unclear answers get a respectful clarification).
alter table app.answer_analyses
  add column relevance text not null default 'relevant'
    check (relevance in ('relevant', 'off_topic', 'unclear'));

-- Each analysis must contain the four rubric scores, each 0..100 (validated in code too).
alter table app.answer_analyses
  add constraint answer_analyses_scores_shape check (
    scores ?& array['correctness', 'communication', 'problemSolving', 'completeness']
  );

-- Short narrative summary written by the AI for the final report.
alter table app.feedback_reports
  add column summary text not null default ''
    check (char_length(summary) <= 2000);
