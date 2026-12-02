import type { Budget, Expense, Lecture, Opportunity, PortfolioProfile, PortfolioProject, Reference, WritingProject, FocusSession, StudySession, Flashcard, FlashcardDeck, KnowledgeEdge, KnowledgeNode, Mistake, PracticeSet, Question, Formula, Note, NoteLink, RichNode, AcademicGoal, AcademicYear, Assessment, AssessmentCategory, AttendancePolicy, AttendanceRecord, CalendarEvent, Course, CourseSchedule, GradingScheme, Instructor, Semester, Subtask, Task, WorkspaceSnapshot } from "@/lib/domain/types";
import { SCALE_PRESETS } from "@/lib/domain/grades";
import { richTextToPlain } from "@/lib/domain/notes";
import { expectedSessions } from "@/lib/domain/attendance";
import { addDays, isoWeekday, utcToISO } from "@/lib/domain/time";

/**
 * Sample data for the demonstration workspace. Every screen that shows it is
 * labelled "Demo workspace". Dates are relative to today so the demo always
 * shows an in-progress semester.
 */
export function buildDemoWorkspace(
  userId: string,
  now: Date,
): Partial<WorkspaceSnapshot> & Pick<WorkspaceSnapshot, "academic_years" | "semesters" | "courses" | "instructors" | "course_schedules" | "profile"> {
  const stamp = now.toISOString();
  const today = utcToISO(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const start = addDays(today, -33);
  const end = addDays(start, 15 * 7 - 1);
  const base = { user_id: userId, created_at: stamp, updated_at: stamp };

  const year: AcademicYear = { ...base, id: "d0000000-0000-4000-8000-0000000000a1", name: "Year 2 (demo)", start_date: addDays(start, -14), end_date: addDays(start, 340) };
  const semester: Semester = {
    ...base,
    id: "d0000000-0000-4000-8000-0000000000b1",
    academic_year_id: year.id,
    name: "Demo semester",
    start_date: start,
    end_date: end,
    target_gpa: null,
    notes: "Sample semester for exploring Academia.",
    is_archived: false,
  };

  const course = (
    n: number,
    name: string,
    code: string,
    credits: number,
    color: Course["color"],
    extra: Partial<Course> = {},
  ): Course => ({
    ...base,
    id: `d0000000-0000-4000-8000-0000000000c${n}`,
    semester_id: semester.id,
    name,
    code,
    description: null,
    credits,
    credit_unit: "ECTS",
    color,
    category: null,
    tags: [],
    room: null,
    learning_objectives: [],
    prerequisites: [],
    textbooks: [],
    target_grade: null,
    is_archived: false,
    position: n - 1,
    catalog_university: null, catalog_code: null, catalog_source_url: null, syllabus_version: null, section: null, enrollment_status: "in_progress", official_grade: null, 
    ...extra,
  });

  const courses: Course[] = [
    course(1, "Classical Mechanics", "PHY 201", 6, "slate", {
      description: "Newtonian mechanics, momentum, energy, rotational dynamics and oscillations.",
      room: "Physics Building, Hall 2",
      category: "Core",
      learning_objectives: ["Apply Newton's laws to multi-body systems", "Use conservation of momentum and energy", "Analyse simple harmonic motion"],
      textbooks: ["Any standard university physics textbook"],
      target_grade: 70,
    }),
    course(2, "Calculus II", "MAT 152", 7, "sage", {
      description: "Integration techniques, sequences and series, and an introduction to multivariable calculus.",
      room: "Main Building, Room 114",
      category: "Core",
      learning_objectives: ["Evaluate integrals using substitution and parts", "Test series for convergence"],
    }),
    course(3, "Data Structures", "CS 210", 6, "ochre", {
      description: "Lists, trees, hash tables, graphs and the analysis of algorithms.",
      room: "Computing Lab B",
      category: "Core",
      tags: ["programming"],
    }),
    course(4, "Academic Writing", "ENG 105", 4, "clay", { description: "Argumentation, structure and citation in academic texts.", room: "Library Seminar Room", category: "Elective" }),
    course(5, "Linear Algebra", "MAT 160", 5, "plum", { room: "Main Building, Room 208", category: "Core" }),
  ];

  const sched = (n: number, courseIdx: number, kind: CourseSchedule["kind"], weekday: number, s: string, e: string, location: string): CourseSchedule => ({
    ...base,
    id: `d0000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`,
    course_id: courses[courseIdx]!.id,
    kind,
    weekday,
    start_time: s,
    end_time: e,
    location,
  });

  const course_schedules: CourseSchedule[] = [
    sched(1, 0, "lecture", 1, "09:00", "10:30", "Physics Building, Hall 2"),
    sched(2, 0, "tutorial", 3, "14:00", "15:30", "Physics Building, Room 12"),
    sched(3, 1, "lecture", 1, "11:00", "12:30", "Main Building, Room 114"),
    sched(4, 1, "lecture", 4, "09:00", "10:30", "Main Building, Room 114"),
    sched(5, 2, "lecture", 2, "10:00", "11:30", "Computing Lab B"),
    sched(6, 2, "lab", 4, "13:00", "15:00", "Computing Lab B"),
    sched(7, 3, "seminar", 2, "15:00", "16:30", "Library Seminar Room"),
    sched(8, 4, "lecture", 3, "10:00", "11:30", "Main Building, Room 208"),
    sched(9, 4, "tutorial", 5, "11:00", "12:00", "Main Building, Room 210"),
    sched(10, 0, "lab", 5, "13:00", "15:00", "Physics Lab 1"),
  ];

  const instructor = (n: number, courseIdx: number, name: string, role: Instructor["role"], office: string, hours: string): Instructor => ({
    ...base,
    id: `d0000000-0000-4000-8000-0000000002${String(n).padStart(2, "0")}`,
    course_id: courses[courseIdx]!.id,
    name,
    role,
    email: null,
    office,
    office_hours: hours,
  });

  const instructors: Instructor[] = [
    instructor(1, 0, "Sample Professor", "professor", "Physics Building, 3.04", "Tue 13:00–14:00"),
    instructor(2, 0, "Sample Teaching Assistant", "teaching_assistant", "Physics Building, 1.12", "Thu 16:00–17:00"),
    instructor(3, 1, "Sample Lecturer", "lecturer", "Main Building, 2.21", "Mon 14:00–15:00"),
    instructor(4, 2, "Sample Professor", "professor", "Computing Building, 4.02", "Wed 12:00–13:00"),
  ];

  /* ---- Phase 2 sample data ------------------------------------------ */
  const id = (prefix: string, n: number) => `d0000000-0000-4000-8000-${prefix}${String(n).padStart(12 - prefix.length, "0")}`;
  const [mech, calc, ds, writing, linalg] = courses as [Course, Course, Course, Course, Course];
  const us4 = SCALE_PRESETS.find((p) => p.id === "us_4")!;

  const grading_schemes: GradingScheme[] = [mech, calc, ds, writing].map((c, i) => ({
    ...base,
    id: id("5a", i + 1),
    course_id: c.id,
    mode: "weighted",
    pass_percent: us4.pass_percent,
    scale: us4.scale,
    pass_fail: false,
    counts_toward_gpa: true,
    manual_final_percent: null,
    university_id: null,
    rounding: "none",
  }));

  const catRow = (n: number, course: Course, name: string, weight: number, extra: Partial<AssessmentCategory> = {}): AssessmentCategory => ({
    ...base, id: id("5b", n), course_id: course.id, name, weight, drop_lowest: 0, is_bonus: false, position: n, ...extra,
  });
  const assessment_categories: AssessmentCategory[] = [
    // The worked example from the product specification.
    catRow(1, mech, "Midterm", 35),
    catRow(2, mech, "Quizzes", 10),
    catRow(3, mech, "Assignments", 15),
    catRow(4, mech, "Final exam", 40),
    catRow(5, calc, "Homework", 30),
    catRow(6, calc, "Exams", 70),
    catRow(7, ds, "Labs", 40),
    catRow(8, ds, "Project", 30),
    catRow(9, ds, "Exam", 30),
    catRow(10, writing, "Essays", 100),
  ];
  const cat = (n: number) => assessment_categories[n - 1]!;
  const asRow = (n: number, c: AssessmentCategory, name: string, kind: Assessment["kind"], earned: number | null, extra: Partial<Assessment> = {}): Assessment => ({
    ...base,
    id: id("5c", n),
    course_id: c.course_id,
    category_id: c.id,
    name,
    kind,
    max_points: 100,
    earned_points: earned,
    status: earned == null ? "pending" : "graded",
    due_date: null,
    due_time: null,
    min_required_percent: null,
    location: null,
    notes: null,
    position: n, replaces_assessment_id: null,
    ...extra,
  });
  const assessments: Assessment[] = [
    asRow(1, cat(1), "Midterm exam", "midterm", 55, { due_date: addDays(today, -12), due_time: "09:00" }),
    asRow(2, cat(2), "Quiz 1", "quiz", 9, { max_points: 10 }),
    asRow(3, cat(2), "Quiz 2", "quiz", 7.4, { max_points: 10 }),
    asRow(4, cat(2), "Quiz 3", "quiz", 8.2, { max_points: 10 }),
    asRow(5, cat(3), "Problem sets", "assignment", 72),
    asRow(6, cat(4), "Final exam", "exam", null, { due_date: addDays(today, 4), due_time: "10:00", location: "Physics Building, Hall 1", min_required_percent: 40 }),
    asRow(7, cat(5), "Homework 1–4", "assignment", 88),
    asRow(8, cat(5), "Homework 5", "assignment", null, { due_date: addDays(today, 1), due_time: "23:59" }),
    asRow(9, cat(6), "Exam 1", "exam", 74, { due_date: addDays(today, -20) }),
    asRow(10, cat(6), "Exam 2", "exam", null, { due_date: addDays(today, 18), due_time: "13:00" }),
    asRow(11, cat(7), "Labs 1–5", "lab", 91),
    asRow(12, cat(8), "Hash map project", "project", null, { due_date: addDays(today, 9), due_time: "23:59", max_points: 50 }),
    asRow(13, cat(9), "Final exam", "exam", null, { due_date: addDays(today, 30), due_time: "09:00" }),
    asRow(14, cat(10), "Argumentative essay", "assignment", 81, { max_points: 20, earned_points: 16.2 }),
    asRow(15, cat(10), "Research essay", "assignment", null, { due_date: addDays(today, 12), max_points: 30 }),
  ];

  const taskRow = (n: number, title: string, extra: Partial<Task> = {}): Task => ({
    ...base, id: id("5d", n), course_id: null, assessment_id: null, title, description: null, status: "not_started", priority: "medium",
    due_date: null, due_time: null, estimated_minutes: null, actual_minutes: null, tags: [], progress: null, submission_url: null,
    recurrence: "none", completed_at: null, position: n, ...extra,
  });
  const tasks: Task[] = [
    taskRow(1, "Calculus homework 5", { course_id: calc.id, assessment_id: id("5c", 8), due_date: addDays(today, 1), due_time: "23:59", priority: "high", status: "in_progress", estimated_minutes: 120 }),
    taskRow(2, "Revise collisions and impulse", { course_id: mech.id, assessment_id: id("5c", 6), due_date: addDays(today, 2), priority: "urgent", tags: ["exam"] }),
    taskRow(3, "Hash map project", { course_id: ds.id, assessment_id: id("5c", 12), due_date: addDays(today, 9), priority: "high", estimated_minutes: 600, description: "Open addressing with linear probing; include benchmarks." }),
    taskRow(4, "Research essay: outline", { course_id: writing.id, due_date: addDays(today, 5), status: "waiting", description: "Waiting for topic approval from the seminar leader." }),
    taskRow(5, "Email TA about lab report feedback", { course_id: mech.id, due_date: addDays(today, -1), priority: "low" }),
    taskRow(6, "Review lecture notes", { recurrence: "weekly", due_date: addDays(today, 7 - isoWeekday(today)), tags: ["routine"] }),
    taskRow(7, "Buy linear algebra textbook", { course_id: linalg.id }),
    taskRow(8, "Lab 5 write-up", { course_id: ds.id, status: "submitted", completed_at: stamp, due_date: addDays(today, -3), submission_url: "https://example.com/submission" }),
  ];
  const subtasks: Subtask[] = [
    ["Problems 1–3", true], ["Problems 4–6", false], ["Check answers", false],
  ].map(([title, done], i) => ({ ...base, id: id("5e", i + 1), task_id: tasks[0]!.id, title: title as string, done: done as boolean, position: i }))
    .concat(["Design hashing scheme", "Implement insert/lookup", "Write benchmarks", "Report"].map((title, i) => ({ ...base, id: id("5e", i + 10), task_id: tasks[2]!.id, title, done: i === 0, position: i })));

  const calendar_events: CalendarEvent[] = [
    { ...base, subscription_id: null, id: id("5f", 1), course_id: mech.id, kind: "study", title: "Mechanics study group", location: "Library, room 3", notes: null, start_date: addDays(today, 1), end_date: addDays(today, 1), start_time: "16:00", end_time: "18:00", all_day: false, recurrence: { freq: "weekly", interval: 1 }, exdates: [], external_uid: null },
    { ...base, subscription_id: null, id: id("5f", 2), course_id: null, kind: "university", title: "Career fair", location: "Main hall", notes: null, start_date: addDays(today, 6), end_date: addDays(today, 6), start_time: "10:00", end_time: "15:00", all_day: false, recurrence: null, exdates: [], external_uid: null },
    { ...base, subscription_id: null, id: id("5f", 3), course_id: null, kind: "holiday", title: "Winter break", location: null, notes: null, start_date: addDays(end, -20), end_date: addDays(end, -7), start_time: null, end_time: null, all_day: true, recurrence: null, exdates: [], external_uid: null },
  ];

  const attendance_policies: AttendancePolicy[] = [
    { ...base, id: id("60", 1), course_id: mech.id, min_percent: 80, max_absences: null, tracked_kinds: ["lab"], late_counts_as_absence: false, notes: "Labs are compulsory (80%)." },
    { ...base, id: id("60", 2), course_id: writing.id, min_percent: null, max_absences: 3, tracked_kinds: ["seminar"], late_counts_as_absence: true, notes: null },
  ];
  const statuses: AttendanceRecord["status"][] = ["present", "present", "late", "present", "absent", "present"];
  const attendance_records: AttendanceRecord[] = expectedSessions(course_schedules, semester, addDays(today, -1))
    .filter((s) => s.schedule.course_id === mech.id || s.schedule.course_id === writing.id)
    .map((s, i) => ({
      ...base,
      id: id("61", i + 1),
      course_id: s.schedule.course_id,
      schedule_id: s.schedule.id,
      session_date: s.date,
      kind: s.schedule.kind,
      status: statuses[i % statuses.length]!,
      note: null,
    }));

  const academic_goals: AcademicGoal[] = [
    { ...base, id: id("62", 1), type: "target_course_grade", title: "Finish Classical Mechanics with at least 70%", semester_id: semester.id, course_id: mech.id, target_value: 70, manual_progress: null, deadline: end, status: "active", milestones: [], notes: null },
    { ...base, id: id("62", 2), type: "target_gpa", title: "Semester GPA of 3.3", semester_id: semester.id, course_id: null, target_value: 3.3, manual_progress: null, deadline: end, status: "active", milestones: [], notes: null },
    {
      ...base, id: id("62", 3), type: "exam_preparation", title: "Be ready for the Mechanics final", semester_id: semester.id, course_id: mech.id, target_value: null, manual_progress: null, deadline: addDays(today, 4), status: "active",
      milestones: [
        { id: "m1", title: "Re-do midterm mistakes", done: true },
        { id: "m2", title: "Past paper 2025", done: false },
        { id: "m3", title: "Formula sheet", done: false },
      ],
      notes: null,
    },
  ];

  // Knowledge workspace (Phase 3): two linked notes and a small formula sheet.
  const t = (text: string, marks?: string[]): RichNode => ({ type: "text", text, ...(marks ? { marks: marks.map((m) => ({ type: m })) } : {}) });
  const para = (...c: RichNode[]): RichNode => ({ type: "paragraph", content: c });
  const head = (text: string): RichNode => ({ type: "heading", attrs: { level: 2 }, content: [t(text)] });
  const kinematicsDoc: RichNode = {
    type: "doc",
    content: [
      head("Key ideas"),
      para(t("Velocity is the "), t("rate of change", ["bold"]), t(" of position: "), { type: "inlineMath", attrs: { latex: "v = \\frac{dx}{dt}" } }, t(".")),
      para(t("With constant acceleration the position is")),
      { type: "blockMath", attrs: { latex: "x(t) = x_0 + v_0 t + \\tfrac{1}{2} a t^2" } },
      head("Questions to follow up"),
      { type: "taskList", content: [{ type: "taskItem", attrs: { checked: false }, content: [para(t("Why is the area under v(t) the displacement?"))] }] },
      para(t("Forces come next — see [[Newton's laws]].")),
    ],
  };
  const newtonDoc: RichNode = {
    type: "doc",
    content: [
      head("The three laws"),
      { type: "orderedList", content: ["Inertia: no net force, no change in velocity.", "F = ma — net force equals mass times acceleration.", "Every action has an equal and opposite reaction."].map((x) => ({ type: "listItem", content: [para(t(x))] })) },
      para(t("Builds on [[Kinematics]].")),
    ],
  };
  const notes: Note[] = [
    { ...base, id: id("71", 1), course_id: mech.id, document_id: null, title: "Kinematics", content: kinematicsDoc, content_text: richTextToPlain(kinematicsDoc), template: "lecture", tags: ["week 1"], is_pinned: true, is_archived: false },
    { ...base, id: id("71", 2), course_id: mech.id, document_id: null, title: "Newton's laws", content: newtonDoc, content_text: richTextToPlain(newtonDoc), template: "lecture", tags: ["week 2"], is_pinned: false, is_archived: false },
  ];
  const note_links: NoteLink[] = [
    { ...base, id: id("72", 1), source_note_id: notes[0]!.id, target_note_id: notes[1]!.id },
    { ...base, id: id("72", 2), source_note_id: notes[1]!.id, target_note_id: notes[0]!.id },
  ];
  const formulas: Formula[] = [
    {
      ...base, id: id("73", 1), course_id: mech.id, name: "Newton's second law", latex: "\\vec{F}_{net} = m \\vec{a}", description: "Net force on a body of constant mass.",
      variables: [{ symbol: "F_{net}", meaning: "net force", unit: "N" }, { symbol: "m", meaning: "mass", unit: "kg" }, { symbol: "a", meaning: "acceleration", unit: "m/s²" }],
      example: "A 2 kg cart accelerating at 3 m/s² needs a net force of 6 N.", tags: ["dynamics"], is_favorite: true, position: 0,
    },
    {
      ...base, id: id("73", 2), course_id: mech.id, name: "Kinetic energy", latex: "E_k = \\frac{1}{2} m v^2", description: null,
      variables: [{ symbol: "E_k", meaning: "kinetic energy", unit: "J" }, { symbol: "m", meaning: "mass", unit: "kg" }, { symbol: "v", meaning: "speed", unit: "m/s" }],
      example: null, tags: ["energy"], is_favorite: false, position: 1,
    },
    {
      ...base, id: id("73", 3), course_id: calc.id, name: "Integration by parts", latex: "\\int u \\, dv = uv - \\int v \\, du", description: "Choose u so that du is simpler than u (LIATE).",
      variables: [], example: null, tags: ["integration"], is_favorite: false, position: 2,
    },
  ];

  // Intelligent learning (Phase 5): a concept map, a reviewed deck, a practice set and two mistakes.
  const node = (n: number, name: string, description: string | null = null): KnowledgeNode => ({ ...base, id: id("81", n), course_id: mech.id, name, description, position: n });
  const knowledge_nodes: KnowledgeNode[] = [node(1, "Kinematics"), node(2, "Vectors"), node(3, "Newton's laws"), node(4, "Work and energy"), node(5, "Momentum")];
  const edge = (n: number, from: number, to: number): KnowledgeEdge => ({ ...base, id: id("82", n), from_node_id: id("81", from), to_node_id: id("81", to) });
  const knowledge_edges: KnowledgeEdge[] = [edge(1, 1, 3), edge(2, 2, 3), edge(3, 3, 4), edge(4, 3, 5)];
  const deck: FlashcardDeck = { ...base, id: id("83", 1), course_id: mech.id, name: "Mechanics essentials", description: null, desired_retention: 0.9, new_per_day: 20 };
  const reviewedAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
  const card = (n: number, front: string, back: string, nodeN: number, reviewed: { daysAgo: number; stability: number; dueInDays: number } | null, extra: Partial<Flashcard> = {}): Flashcard => ({
    ...base,
    id: id("84", n),
    deck_id: deck.id,
    node_id: id("81", nodeN),
    kind: "basic",
    front,
    back,
    cloze_index: null,
    group_id: null,
    tags: [],
    state: reviewed ? "review" : "new",
    due: reviewed ? new Date(now.getTime() + reviewed.dueInDays * 86_400_000).toISOString() : stamp,
    stability: reviewed?.stability ?? 0,
    difficulty: reviewed ? 5 : 0,
    reps: reviewed ? 3 : 0,
    lapses: 0,
    step: 0,
    last_review: reviewed ? reviewedAgo(reviewed.daysAgo) : null,
    suspended: false,
    ...extra,
  });
  const flashcards: Flashcard[] = [
    card(1, "Velocity is the rate of change of …?", "Position (displacement) with respect to time.", 1, { daysAgo: 6, stability: 5, dueInDays: -1 }),
    card(2, "State Newton's second law.", "$F_{net} = m a$", 3, { daysAgo: 3, stability: 12, dueInDays: 9 }),
    card(3, "{{c1::Kinetic energy}} equals {{c2::½ m v²}}.", "", 4, null, { kind: "cloze", cloze_index: 1, group_id: id("85", 1) }),
    card(4, "{{c1::Kinetic energy}} equals {{c2::½ m v²}}.", "", 4, null, { kind: "cloze", cloze_index: 2, group_id: id("85", 1) }),
    card(5, "Unit of momentum?", "kg·m/s", 5, null),
  ];
  const practiceSet: PracticeSet = { ...base, id: id("86", 1), course_id: mech.id, title: "Mechanics quick check", description: "Five questions covering the first weeks.", time_limit_minutes: 15, shuffle: true, pass_percent: 50 };
  const question = (n: number, q: Omit<Question, "id" | "user_id" | "set_id" | "created_at" | "updated_at" | "position">): Question => ({ ...base, id: id("87", n), set_id: practiceSet.id, position: n, ...q });
  const questions: Question[] = [
    question(1, { node_id: id("81", 3), kind: "single_choice", prompt: "A net force of 10 N acts on a 2 kg mass. What is its acceleration?", choices: [{ id: "a", text: "5 m/s²", correct: true }, { id: "b", text: "20 m/s²", correct: false }, { id: "c", text: "0.2 m/s²", correct: false }], answer: {}, explanation: "$a = F/m = 10/2 = 5$ m/s².", points: 1 }),
    question(2, { node_id: id("81", 4), kind: "numeric", prompt: "Kinetic energy of a 2 kg ball moving at 3 m/s?", choices: [], answer: { value: 9, tolerance: 0.1, tolerance_type: "absolute", unit: "J" }, explanation: "$E_k = \\tfrac{1}{2} m v^2 = \\tfrac{1}{2}\\cdot 2 \\cdot 9 = 9$ J.", points: 2 }),
    question(3, { node_id: id("81", 5), kind: "true_false", prompt: "Momentum is conserved in every collision when no external force acts.", choices: [], answer: { truth: true }, explanation: null, points: 1 }),
    question(4, { node_id: id("81", 2), kind: "multiple_choice", prompt: "Which are vector quantities?", choices: [{ id: "a", text: "Velocity", correct: true }, { id: "b", text: "Mass", correct: false }, { id: "c", text: "Force", correct: true }, { id: "d", text: "Energy", correct: false }], answer: {}, explanation: null, points: 2 }),
    question(5, { node_id: id("81", 3), kind: "free_response", prompt: "Explain in two sentences why a passenger lurches forward when a bus brakes.", choices: [], answer: { model_answer: "By inertia (Newton's first law) the passenger keeps moving forward while the bus decelerates; the seat belt or friction must supply the force to slow them.", rubric: ["Mentions inertia / first law", "Bus decelerates while body continues"] }, explanation: null, points: 2 }),
  ];
  const mistakes: Mistake[] = [
    { ...base, id: id("88", 1), course_id: mech.id, node_id: id("81", 4), question_id: null, source: "assignment", category: "calculation", topic: null, description: "Forgot to square the speed in ½mv².", correction: "E = ½·m·v², so doubling speed quadruples energy.", prevention: "Write the formula before substituting numbers.", occurred_on: addDays(today, -6), resolved_at: null },
    { ...base, id: id("88", 2), course_id: calc.id, node_id: null, question_id: null, source: "exam", category: "careless", topic: "Integration by parts", description: "Dropped a minus sign in the second step.", correction: null, prevention: "Box signs when expanding.", occurred_on: addDays(today, -12), resolved_at: null },
  ];

  // Productivity (Phase 6): recent focus sessions and two planned study blocks.
  const focusAt = (daysAgo: number, hour: number, minutes: number, courseId: string, n: number): FocusSession => {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour, 0, 0);
    return { ...base, id: id("91", n), course_id: courseId, task_id: null, study_session_id: null, mode: "pomodoro", started_at: start.toISOString(), ended_at: new Date(start.getTime() + minutes * 60_000).toISOString(), focus_minutes: minutes, interruptions: 0, notes: null };
  };
  const focus_sessions: FocusSession[] = [focusAt(1, 16, 50, mech.id, 1), focusAt(1, 18, 25, calc.id, 2), focusAt(2, 10, 75, ds.id, 3), focusAt(4, 15, 45, mech.id, 4), focusAt(6, 17, 30, writing.id, 5)];
  const study_sessions: StudySession[] = [
    { ...base, id: id("92", 1), course_id: mech.id, task_id: null, assessment_id: null, title: "Mechanics: past paper questions", session_date: addDays(today, 1), start_time: "16:00", end_time: "16:50", status: "planned", source: "manual", notes: null },
    { ...base, id: id("92", 2), course_id: calc.id, task_id: null, assessment_id: null, title: "Calculus: integration practice", session_date: addDays(today, 2), start_time: "17:00", end_time: "17:50", status: "planned", source: "manual", notes: null },
  ];

  // Extended ecosystem (Phase 7): writing, lectures, opportunities, portfolio, finance.
  const essayDoc: RichNode = {
    type: "doc",
    content: [
      head("Introduction"),
      para(t("Academic writing in the sciences rewards clarity over ornament (Pinker, 2014). This essay argues that short, concrete sentences help readers follow technical arguments.")),
      head("Argument"),
      para(t("Strunk and White (1959) famously advised omitting needless words; later style guides keep the advice but add nuance.")),
      head("References"),
    ],
  };
  const essayNote: Note = { ...base, id: id("71", 3), course_id: writing.id, document_id: null, title: "Essay draft: Clarity in science writing", content: essayDoc, content_text: richTextToPlain(essayDoc), template: "blank", tags: ["essay"], is_pinned: false, is_archived: false };
  notes.push(essayNote);
  const ref = (n: number, r: Partial<Reference> & Pick<Reference, "type" | "citation_key" | "title" | "authors" | "year">): Reference => ({
    ...base, id: id("a1", n), course_id: writing.id, container_title: null, publisher: null, edition: null, volume: null, issue: null, pages: null, doi: null, url: null, isbn: null, accessed: null, notes: null, tags: [], ...r,
  });
  const references: Reference[] = [
    ref(1, { type: "book", citation_key: "pinker2014", title: "The sense of style: The thinking person's guide to writing in the 21st century", authors: [{ family: "Pinker", given: "Steven" }], year: 2014, publisher: "Viking" }),
    ref(2, { type: "book", citation_key: "strunk1959", title: "The elements of style", authors: [{ family: "Strunk", given: "William" }, { family: "White", given: "E. B." }], year: 1959, publisher: "Macmillan" }),
    ref(3, { type: "article", citation_key: "gopen1990", title: "The science of scientific writing", authors: [{ family: "Gopen", given: "George D." }, { family: "Swan", given: "Judith A." }], year: 1990, container_title: "American Scientist", volume: "78", issue: "6", pages: "550-558" }),
  ];
  const writing_projects: WritingProject[] = [
    { ...base, id: id("a2", 1), course_id: writing.id, note_id: essayNote.id, title: "Clarity in science writing", kind: "essay", target_words: 1500, due_date: addDays(today, 12), citation_style: "apa", status: "drafting" },
  ];
  const lectures: Lecture[] = [
    {
      ...base, id: id("a3", 1), course_id: mech.id, title: "Week 5 — Work and energy", lecture_date: addDays(today, -2), audio_document_id: null, note_id: null, duration_seconds: 5400,
      transcript: null,
      markers: [{ t: 420, label: "Definition of work", kind: "important" }, { t: 1980, label: "Why is work path-independent here?", kind: "question" }, { t: 3600, label: "Worked example: ramp", kind: "bookmark" }],
    },
  ];
  const opportunities: Opportunity[] = [
    { ...base, id: id("a4", 1), kind: "scholarship", title: "Merit scholarship (sample)", organization: "Example Foundation", url: null, location: null, deadline: addDays(today, 9), status: "preparing", requirements: [{ id: "r1", text: "Transcript", done: true }, { id: "r2", text: "Motivation letter", done: false }, { id: "r3", text: "Two references", done: false }], notes: null, applied_on: null },
    { ...base, id: id("a4", 2), kind: "internship", title: "Summer research internship (sample)", organization: "Example Lab", url: null, location: "Remote", deadline: addDays(today, 30), status: "saved", requirements: [{ id: "r1", text: "CV", done: false }], notes: null, applied_on: null },
    { ...base, id: id("a4", 3), kind: "exchange", title: "Exchange semester (sample)", organization: "Partner university", url: null, location: null, deadline: addDays(today, -5), status: "applied", requirements: [], notes: null, applied_on: addDays(today, -7) },
  ];
  const portfolio_profiles: PortfolioProfile[] = [{ ...base, id: id("a5", 1), slug: "demo-student", display_name: "Demo Student", headline: "Physics student interested in computation", bio: null, is_public: false }];
  const portfolio_projects: PortfolioProject[] = [
    { ...base, id: id("a6", 1), course_id: ds.id, kind: "project", title: "Hash table benchmark", summary: "Compared open addressing and chaining on realistic workloads.", role: "Sole author", skills: ["C++", "Benchmarking"], links: [], start_date: addDays(today, -20), end_date: null, is_public: false, position: 0 },
    { ...base, id: id("a6", 2), course_id: null, kind: "achievement", title: "Department maths competition — 3rd place (sample)", summary: null, role: null, skills: ["Problem solving"], links: [], start_date: addDays(today, -200), end_date: null, is_public: false, position: 1 },
  ];
  const money = (n: number, kind: Expense["kind"], amount: number, category: string, description: string, daysAgo: number): Expense => ({ ...base, id: id("a7", n), kind, amount, currency: "BAM", category, description, occurred_on: addDays(today, -daysAgo) });
  const expenses: Expense[] = [
    money(1, "income", 600, "Scholarship", "Monthly scholarship (sample)", 3),
    money(2, "expense", 45.5, "Food", "Groceries", 2),
    money(3, "expense", 30, "Transport", "Monthly bus pass", 5),
    money(4, "expense", 62.9, "Books & supplies", "Textbook", 8),
    money(5, "expense", 18, "Food", "Cafeteria", 1),
  ];
  const budgets: Budget[] = [
    { ...base, id: id("a8", 1), category: "Food", monthly_limit: 250, currency: "BAM" },
    { ...base, id: id("a8", 2), category: "Books & supplies", monthly_limit: 50, currency: "BAM" },
  ];

  return {
    references,
    writing_projects,
    lectures,
    opportunities,
    portfolio_profiles,
    portfolio_projects,
    expenses,
    budgets,
    focus_sessions,
    study_sessions,
    notifications: [],
    knowledge_nodes,
    knowledge_edges,
    flashcard_decks: [deck],
    flashcards,
    flashcard_reviews: [],
    practice_sets: [practiceSet],
    questions,
    test_attempts: [],
    question_attempts: [],
    mistakes,
    documents: [],
    notes,
    note_versions: [],
    note_links,
    formulas,
    grading_schemes,
    assessment_categories,
    assessments,
    grade_scenarios: [],
    tasks,
    subtasks,
    task_dependencies: [{ ...base, id: id("63", 1), task_id: tasks[2]!.id, depends_on_task_id: tasks[0]!.id }],
    calendar_events,
    attendance_policies,
    attendance_records,
    academic_goals,
    profile: {
      id: userId,
      full_name: "Demo Student",
      avatar_path: null,
      avatar_url: null,
      university: "Demo University",
      faculty: "Faculty of Science",
      degree_program: "BSc Physics",
      academic_year: 2,
      preferred_language: "en",
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      grading_system: "percentage",
      onboarding_completed_at: stamp,
      university_id: null,
      program_code: null,
      curriculum_ref: null,
      enrollment_year: null,
      degree_track: "standard",
      created_at: stamp,
      updated_at: stamp,
    },
    academic_years: [year],
    semesters: [semester],
    courses,
    instructors,
    course_schedules,
  };
}
