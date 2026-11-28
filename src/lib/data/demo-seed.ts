import type { AcademicYear, Course, CourseSchedule, Instructor, Semester, WorkspaceSnapshot } from "@/lib/domain/types";
import { addDays, utcToISO } from "@/lib/domain/time";

/**
 * Sample data for the demonstration workspace. Every screen that shows it is
 * labelled "Demo workspace". Dates are relative to today so the demo always
 * shows an in-progress semester.
 */
export function buildDemoWorkspace(
  userId: string,
  now: Date,
): Pick<WorkspaceSnapshot, "academic_years" | "semesters" | "courses" | "instructors" | "course_schedules" | "profile"> {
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
    ...extra,
  });

  const courses: Course[] = [
    course(1, "Classical Mechanics", "PHY 201", 6, "slate", {
      description: "Newtonian mechanics, momentum, energy, rotational dynamics and oscillations.",
      room: "Physics Building, Hall 2",
      category: "Core",
      learning_objectives: ["Apply Newton's laws to multi-body systems", "Use conservation of momentum and energy", "Analyse simple harmonic motion"],
      textbooks: ["Any standard university physics textbook"],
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

  return {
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
