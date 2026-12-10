-- Idempotent category seed. No fictional questions are labeled as official content.
INSERT INTO categories (id, name, description) VALUES
('cat-upsc','UPSC Civil Services','Union Public Service Commission preparation'),
('cat-ssc-cgl','SSC CGL','Staff Selection Commission Combined Graduate Level'),
('cat-ssc-chsl','SSC CHSL','Staff Selection Commission Combined Higher Secondary Level'),
('cat-ssc-mts','SSC MTS','Staff Selection Commission Multi Tasking Staff'),
('cat-ssc-cpo','SSC CPO','Staff Selection Commission Central Police Organisation'),
('cat-rrb-ntpc','Railway RRB NTPC','Railway Recruitment Board NTPC'),
('cat-rrb-group-d','Railway Group D','Railway Group D preparation'),
('cat-ibps-po','IBPS PO','Banking probationary officer preparation'),
('cat-ibps-clerk','IBPS Clerk','Banking clerk preparation'),
('cat-sbi-po','SBI PO','State Bank of India PO preparation'),
('cat-sbi-clerk','SBI Clerk','State Bank of India clerk preparation'),
('cat-state-psc','State PSC','State public service commission preparation'),
('cat-state-police','State Police','State police recruitment preparation'),
('cat-other','Other government exams','Other government recruitment examinations')
ON CONFLICT (name) DO NOTHING;

-- Law entrance categories.
INSERT INTO categories (id, name, description) VALUES
('cat-ailet','AILET','All India Law Entrance Test (NLU Delhi) – BA LLB')
ON CONFLICT (name) DO NOTHING;

-- Exam patterns: section structure, marking and timer used to build real-format mocks from a PDF.
-- AILET UG (BA LLB): 150 MCQs, 120 minutes, +1 correct, -0.25 incorrect, 0 unanswered.
-- "range" is the usual printed question-number span of each section; a question's subject overrides it.
INSERT INTO exam_patterns (id, code, name, category_id, duration, instructions, sections) VALUES
('pattern-ailet-ug','ailet-ug','AILET UG (BA LLB)',(SELECT id FROM categories WHERE name='AILET'),120,
 'Single paper, all sections attempted in one 120-minute window. Each question has one correct option.',
 '[{"key":"english","name":"English Language","questions":50,"marks":1,"negative":0.25,"range":[1,50],"aliases":["English","English Language","Reading Comprehension","Verbal Ability"]},
   {"key":"gk","name":"Current Affairs & General Knowledge","questions":30,"marks":1,"negative":0.25,"range":[51,80],"aliases":["Current Affairs","GK","General Knowledge","Current Affairs & GK","Current Affairs and General Knowledge","Static GK"]},
   {"key":"reasoning","name":"Logical Reasoning","questions":70,"marks":1,"negative":0.25,"range":[81,150],"aliases":["Logical Reasoning","Reasoning","LR","Legal Reasoning","Analytical Reasoning","Critical Reasoning"]}]'::jsonb)
ON CONFLICT (code) DO UPDATE SET name=EXCLUDED.name, category_id=EXCLUDED.category_id, duration=EXCLUDED.duration, instructions=EXCLUDED.instructions, sections=EXCLUDED.sections;
