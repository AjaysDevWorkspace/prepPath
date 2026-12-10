# PrepPath API (v1)

All endpoints use `METHOD /api/portal?path=<route>`. Send JSON unless specified. Successful responses return JSON data directly; failures return `{ "error": "message" }` with an appropriate 4xx/5xx status. Session authentication uses an HTTP-only cookie. Cross-origin write requests are rejected when an Origin is supplied.

| Route | Method | Access | Notes |
| --- | --- | --- | --- |
| `auth/register` | POST | Public | `{name,email,password}`; password 8+ chars, sets cookie |
| `auth/login` | POST | Public | `{email,password}`, sets cookie |
| `auth/logout` | POST | Any | Clears cookie |
| `auth/me` | GET | Any | `{user}` or `{user:null}` |
| `auth/profile` | PATCH | Student+ | `{name?,targetExam?}` |
| `categories` | GET / POST | Public / Admin | Category catalog / create |
| `dashboard` | GET | Student+ | Own attempt history, averages and bookmarks |
| `exams` | GET | Public | Published and own private exams; filter client-side |
| `exams/:id` | GET | Public if published | Exam metadata and safe question text/options; no answers |
| `exams/:id/publish` | POST | Owner manager or admin | Publish to catalog, audit logged |
| `exams/:id/attempts` | POST | Student+ with access | Creates attempt with server deadline |
| `documents` | GET | Owner/admin | Document list |
| `documents/upload` | POST | Student+ | Multipart `file`, `title`, `categoryId?`, `year?`; PDF ≤15 MB |
| `documents/:id` | GET | Owner/admin | Metadata |
| `documents/:id/file` | GET | Owner/admin | Protected PDF stream |
| `documents/:id/process` | POST | Owner/admin | Extract PDF questions synchronously; persists job status |
| `documents/:id/status` | GET | Owner/admin | Metadata and job history |
| `documents/:id/questions` | GET | Owner/admin | Full review data including unverified answers |
| `documents/:id/answer-key` | POST | Owner/admin | `{text}` or multipart `file` PDF/txt; answers marked needs_review |
| `documents/:id/generate-exam` | POST | Owner/admin | `{title,duration,mode}` or `{title,patternId,mode}`; passage sets are kept whole; only approved+verified questions. With a pattern, questions are placed into sections, marks/negative come from the section, and the timer comes from the pattern (scaled when the PDF is short) |
| `documents/:id/blueprint/:patternId` | GET | Owner/admin | Preview of how approved questions fit a pattern: per-section found/picked/required, unassigned question numbers, timer |
| `documents/:id/passages` | GET / POST | Owner/admin | List passages with linked question numbers; create `{title,body,from,to}` and link those questions |
| `passages/:id` | PATCH / DELETE | Owner/admin | Edit `{title?,body?,from?,to?}` (relinks the range) or remove; refused once used in an exam |
| `documents/:id/explanations` | POST | Owner/admin | Drafts up to 8 missing explanations with a local Ollama model (needs `OLLAMA_MODEL`); returns `{generated,remaining}` |
| `config` | GET | Public | `{explainer}`: whether local explanation drafting is configured |
| `patterns` | GET | Public | Active exam patterns with sections, total questions/marks, duration |
| `patterns` | POST | Admin | `{code,name,categoryId,duration,instructions?,sections:[{key,name,questions,marks,negative,aliases[],range?:[from,to]}]}` |
| `questions` | POST | Document owner/admin | Manually add `{documentId,number,text,options}` |
| `questions/:id` | PATCH | Document owner/admin | Edit, verify, approve or exclude |
| `questions/:id/bookmark` | POST | Question owner or public | Toggle own bookmark |
| `questions/:id/report` | POST | Question owner or public | `{reason}`, create issue report |
| `attempts/:id` | GET | Attempt owner | Safe exam questions and saved responses; expired attempts finalize |
| `attempts/:id/responses/:questionId` | PATCH | Attempt owner, active before deadline | `{answer:["A"],marked:false}`; upsert |
| `attempts/:id/submit` | POST | Attempt owner | Transactional/idempotent scoring |
| `attempts/:id/result` | GET | Attempt owner after submission | Totals, `sections`, `topics` (gap/practice/strong), `feedback` `{headline,points}`, `passages`, and `review` items with your answer, correct answer, explanation and topic |
| `materials` | GET / POST | Public / Manager+ | Published notes/own private notes; create text note |
| `materials/:id` | PATCH | Owner manager/admin | Edit and publish note |
| `admin/stats` | GET | Admin | Real counts |
| `admin/users` | GET | Admin | First 100 accounts; no password hashes |
| `admin/users/:id` | PATCH | Admin | `{role}`; audit logged |
| `admin/jobs` | GET | Admin | Recent job history |
| `admin/reports` | GET | Admin | Question reports |

Never rely on the browser to score or enforce time. Correct answers are withheld from exam details and active attempts; results expose them only after submission. User-uploaded documents are private by default.
