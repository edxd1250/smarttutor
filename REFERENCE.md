# Retention Tutor MVP (Next.js + Supabase) — Claude Reference Doc

## Goal
Build a minimal, working web app that helps a signed-in user study material via a strategy-based chat tutor. Users can provide material by pasting text OR uploading a PDF. The app logs sessions and messages for future analysis. The priority is a reliable end-to-end MVP, not polish.

This is an MVP: focus on correctness, security (multi-user), and clean data logging. Avoid scope creep (no payments, no fancy dashboards).

## Definition of Done (MVP)
A user can:
1) Sign up / sign in
2) Start a new study session by either:
   - Pasting text, OR
   - Uploading a text-based PDF that the backend extracts into text
3) Pick a learning strategy: explain, quiz, or why/how
4) Chat with the tutor for that session
5) See the chat transcript in the UI for the current session
6) Have all sessions, materials, and messages stored in Supabase with Row Level Security so users can only access their own data
7) Deploy to Vercel with working Supabase auth and storage

## Non-goals (Explicitly Out of Scope)
- Stripe payments or subscriptions
- Complex analytics dashboard
- RAG / embeddings / vector search
- OCR for scanned PDFs (MVP will detect and message user)
- Admin panel
- Real-time multi-device sync (nice-to-have later)

## Tech Stack
- Next.js (latest stable) with App Router, TypeScript
- Supabase:
  - Auth (email/password)
  - Postgres DB
  - Storage bucket for PDFs (private)
- LLM provider: pick one and keep it server-side only (no API keys in browser)
- PDF text extraction on the server using a Node-compatible PDF text extraction library

## Core UX
### Pages
- /login
  - email/password sign up and sign in
- /app
  - New session panel:
    - Strategy dropdown: explain | quiz | why_how
    - Textarea for paste-text input
    - File upload for PDF
    - Button to "Upload & Extract" PDF
    - Button to "Start Session"
  - Chat panel after session starts:
    - Message list (role + content)
    - Input box + send button
    - "New session" button resets flow

### Behavior Requirements
- If pasted text is present, use that as the study material
- If no pasted text, but a PDF was uploaded successfully, use extracted text
- If PDF extraction yields too little text (likely scanned), show an error message:
  "This PDF appears to be scanned. OCR is not supported yet."
- Cap the stored/used source text to a safe size for MVP (e.g., first 20k characters) to avoid blowing up prompts and costs

## Data Model (Supabase Postgres)
Use three tables: documents, sessions, messages. All tables must include user_id for RLS.

### documents
Purpose: store metadata about uploaded PDFs and extracted text for MVP.

Fields:
- id (uuid, pk)
- user_id (uuid, fk to auth.users)
- storage_bucket (text, default "documents")
- storage_path (text)  # format like: {user_id}/{document_id}.pdf
- filename (text)
- mime_type (text, should be application/pdf)
- size_bytes (bigint)
- page_count (int, optional)
- extraction_method (text, e.g. library name)
- extraction_status (text: pending | success | needs_ocr | failed)
- extracted_text (text)  # MVP stores extracted text in DB
- extracted_text_chars (int)
- created_at (timestamp)

### sessions
Purpose: one per study session.

Fields:
- id (uuid, pk)
- user_id (uuid, fk)
- source_type (text: pasted | pdf)
- strategy (text: explain | quiz | why_how)
- document_id (uuid, nullable fk to documents.id)
- source_text (text)  # the study material used for this session (capped)
- source_text_chars (int)
- created_at (timestamp)

### messages
Purpose: chat transcript per session.

Fields:
- id (uuid, pk)
- session_id (uuid, fk to sessions.id)
- user_id (uuid, fk)
- role (text: user | assistant)
- content (text)
- created_at (timestamp)

## Security (Row Level Security)
Enable RLS on all three tables. Policies:
- documents: user can select/insert/update only where user_id = auth.uid()
- sessions: user can select/insert/update only where user_id = auth.uid()
- messages: user can select/insert only where user_id = auth.uid()
Also ensure messages.session_id references a session owned by the same user via application logic (or enforced via joins in policies if you choose, but simplest is app logic + user_id field).

## Supabase Storage
- Create a private bucket named: documents
- Store PDFs under path: {user_id}/{document_id}.pdf
- Storage policies should ensure users can only read/write objects within their own folder.

## Backend/API (Next.js route handlers)
Implement minimal server routes. Use server-side Supabase client with auth cookies.

1) POST /api/documents/upload
- Input: multipart/form-data with file
- Requirements:
  - Only accept PDF
  - Enforce size limit (e.g., 10MB)
  - Extract text on server
  - If extracted text is too small, mark needs_ocr and return status; still store file and metadata (optional), but do not allow session creation from needs_ocr
  - Insert row into documents
  - Upload file to Supabase Storage
  - Update documents.storage_path
- Output JSON: { documentId, extractionStatus, extractedTextPreview, extractedTextChars }

2) POST /api/sessions
- Input JSON:
  - strategy
  - either pastedText OR documentId
- Behavior:
  - If pastedText present: use it (trim, cap length)
  - Else if documentId present: fetch documents row, check extraction_status == success, use extracted_text (trim, cap length)
  - Create sessions row
- Output JSON: { sessionId }

3) POST /api/sessions/{id}/messages
- Input JSON: { content }
- Behavior:
  - Verify session exists and belongs to user
  - Insert user message into messages
  - Load recent conversation history (e.g., last 12 messages) and session.source_text + strategy
  - Call LLM server-side
  - Insert assistant message into messages
  - Return assistant reply JSON: { reply }

Optional later: streaming responses, but MVP can be non-streaming.

## LLM Prompting (Strategy Templates)
Use a system prompt that:
- Instructs the assistant to stay grounded in the provided study material
- Avoid introducing facts not in the material
- Be concise, friendly, and structured

Strategies:
1) explain:
- Teach the concept clearly in short chunks
- Ask 1–2 check-for-understanding questions periodically

2) quiz:
- Use retrieval practice
- Ask one question at a time
- Wait for answer
- Give immediate feedback and brief explanation tied to source text
- Adjust difficulty lightly based on correctness

3) why_how:
- Ask “why” and “how” questions to deepen understanding
- Encourage user to connect ideas, but do not invent new info beyond source

All strategies:
- If user asks something outside the source text: respond that it is not answerable based on provided material and suggest what to look for in the text.

## UX Copy Requirements
- If needs_ocr: "This PDF looks like a scanned document. OCR is not supported yet in the MVP. Please upload a text-based PDF or paste the text."
- Clear loading states: "Uploading…", "Extracting…", "Tutor thinking…"
- Friendly error messages; do not expose secrets

## Deployment (Vercel)
- Use environment variables for Supabase URL/keys and LLM keys
- Ensure Supabase auth redirects work in prod (auth callback URLs updated)
- Test sign up, login, upload, session creation, chat in production

## Milestones (Implement in this order)
1) Project setup + Supabase connection + auth (login page + protected /app)
2) DB schema + RLS policies created via SQL migration instructions
3) Storage bucket setup + storage policies
4) PDF upload route + extraction + documents table integration
5) Session creation route (pasted text + pdf-based)
6) Chat route (messages logging + LLM call)
7) UI wiring: paste/upload + session + chat
8) Basic deploy to Vercel + prod auth config

## Acceptance Tests (Manual)
- Create user A, upload PDF, start session, chat, verify messages appear
- Log out, create user B, confirm user B cannot see user A sessions/documents/messages
- Upload scanned PDF (or a PDF that yields little text): app blocks session creation with needs_ocr message
- Ensure no LLM keys are visible in browser network responses or client code

## Claude Instructions (How to work)
- Start in plan mode. Confirm table schemas, routes, and UI flow match this doc.
- Generate the Supabase SQL migration and the Next.js project structure.
- Implement milestone-by-milestone, verifying each step builds/runs before moving on.
- Keep code minimal and readable; avoid unnecessary abstractions.
- When uncertain, choose the simplest approach that satisfies the MVP definition and security requirements.

End.
