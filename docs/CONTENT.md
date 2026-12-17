# Content Structure and Writing Rules

## Where content lives

| File | Contents |
| --- | --- |
| `public/content.json` | Subject/unit/topic index (50 subjects, 4 units each, 2,951 topics), PYQs per subject, mock subject codes and MCQ counts, provenance `meta` |
| `public/notes/<CODE>.json` | Topic notes for one subject (50 files), lazy-loaded per subject |
| `public/mcqs.json` | Mock question bank keyed by subject code (5,120 questions), lazy-loaded when a test starts |

Subject names, codes, units, and topic titles come from the official MCA
syllabus PDF (parsed by `scripts/generate-content.py`); Semester 1
Discrete Structures (MCA-101) and Semester 2 Data and File Structures
(MCA-102) are separate subjects and must never be merged.

## Notes format

Each notes file is a JSON object keyed by topic title. Where the same title
appears in more than one unit of a subject, the key carries a `|Unit<n>`
suffix (29 such keys) so the right note is found. Every one of the 2,951
entries has all ten fields:

| Field | Type | Rendered as |
| --- | --- | --- |
| `d` | string | **Definition** |
| `w` | string | **Why It Matters / Where It Is Used** |
| `p` | string[] | **Explanation (Point-wise)** — bullet list |
| `s` | string[] | **Working / Types (Step by Step)** — numbered list |
| `e` | string | **Example** |
| `c` | `{h: string[], r: string[][]}` or `null` | **Comparison** table (`h` = headers, `r` = rows); present on 1,474 topics where a comparison genuinely helps |
| `a` | string | **Advantages** |
| `l` | string | **Disadvantages / Limitations** |
| `x` | string | **Exam / PYQ Focus** — what examiners ask, common mistake |
| `r` | string[] | **Quick Revision (1 Minute)** — bullet list |

A diagram (generated inline SVG, not stored in JSON) is inserted between
`w` and `p` when the topic matches a diagram rule — see below.

## Language rule (most important)

Notes are written so that **a completely new student, who knows nothing
about the subject, can read and understand**. Hard MCA-level language is not
allowed. Concretely:

- **Simple English first.** Short sentences, everyday words. If a sentence
  needs a dictionary, rewrite it.
- **Daily-life example before the technical idea.** Start from something the
  reader already knows (a post office, a library, a queue at a counter),
  then connect it to the technical concept.
- **Every technical term is explained in simple words the first time it
  appears**, in the same sentence — never assume the reader knows it.
- The topic titles and unit-wise structure stay exactly as in the syllabus;
  only the explanation language is simplified.
- Point-wise, exam-ready structure is kept: definition, explanation points,
  example, advantages, limitations — a student should be able to write the
  answer in the exam from the note.
- **No template filler.** Every field must say something specific to that
  topic. The same definition/example/why/exam text must never repeat across
  topics (audited — see [TESTING.md](TESTING.md)).

## Diagrams

- Diagrams are inline SVGs generated in `public/app.js` (`diagramFor` +
  `extraDiagram`, built from helpers like `flowDiagram`, `layerDiagram`,
  `cycleDiagram`, `treeDiagram`, `vsDiagram`, `gridDiagram`, `barsDiagram`,
  `nodesDiagram`, plus hand-built ones such as OSI vs TCP/IP layers, the TCP
  3-way handshake, and ER-diagram basics).
- **A diagram appears only on the right topic.** Matching is tight and
  topic-led: rules test the topic title, and where a word is ambiguous
  (e.g. "class", "graph", "stack") the subject must also match. Broad
  keyword matching once put the same diagram on dozens of wrong topics;
  that class of bug is what the relevance audit guards against. No diagram
  is better than a wrong diagram.
- Diagrams must stay readable in dark mode (SVG colours are recoloured by
  CSS) and scroll horizontally on small screens instead of shrinking.

## Comparison tables

- Use field `c` only where two or more things are genuinely compared
  (forms, types, models, approaches). First column is the basis of
  comparison; cells are short phrases, not paragraphs.
- Do not force a table onto a topic with nothing to compare — `c: null`
  is correct there.

## PYQ format

PYQs live in `content.json` under `pyqs[<CODE>]` (164 questions, Semester 1
subjects). Each entry:

```json
{
  "q": "Question text, including marks where known",
  "points": ["Point-wise answer line", "..."],
  "source": "Where the question came from (paper/PDF, year if known)",
  "label": "Q1(a)"
}
```

- Answers are point-wise and exam-ready; duplicate questions collapse to one
  entry (the long version).
- Where a PYQ maps to a syllabus topic, the topic's deep note sections
  (definition, example, advantages, limitations) are shown with the answer.
- The `source`/question text carries the year when known; the UI derives
  year filters and the 🔁 Repeated badge from it.
- Provenance honesty: questions extracted from real papers and PYQ-style
  questions generated from syllabus topics are labelled as such in `source`
  and in `content.json` `meta`.

## MCQ format

`mcqs.json` maps subject code → array of questions:

```json
{
  "q": "Question text",
  "options": ["A", "B", "C", "D"],
  "answer": 0,
  "unit": 1,
  "topic": "Syllabus topic this question tests",
  "explanation": "Why the correct option is correct"
}
```

- Counts: 120 per subject for the five Semester 1 subjects + MCA-102,
  100 for the other 44 — 5,120 total. `content.json` `mcqCounts` must match
  the real array lengths (the sitemap and cards read it).
- **Real concept questions only:** definition, identification, example,
  application, NOT-true style. Never meta questions ("which unit is X in?",
  "how many topics…") and never template questions that only swap the topic
  name.
- Every question names its `unit` and `topic` (used for unit-wise result
  analysis and weak-topic tracking) and carries an `explanation` shown in
  the answer review.
- Options are shuffled at test time, so `answer` position in the file does
  not need balancing for the student experience — but options must still be
  plausible and unambiguous.
