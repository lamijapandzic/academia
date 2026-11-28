import { z } from "zod";
import { COURSE_COLORS } from "./types";

const trimmedOptional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD");
const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use the format HH:MM");

const stringList = z
  .array(z.string().trim().min(1).max(300))
  .max(50)
  .default([]);

export const semesterInputSchema = z
  .object({
    name: z.string().trim().min(1, "Give the semester a name").max(80),
    academic_year_id: z.string().uuid().nullable().optional().transform((v) => v ?? null),
    start_date: isoDate,
    end_date: isoDate,
    target_gpa: z.number().min(0).max(100).nullable().optional().transform((v) => v ?? null),
    notes: trimmedOptional(4000),
  })
  .refine((v) => v.end_date > v.start_date, {
    message: "The end date must be after the start date",
    path: ["end_date"],
  });
export type SemesterInput = z.input<typeof semesterInputSchema>;
export type SemesterValues = z.output<typeof semesterInputSchema>;

export const academicYearInputSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    start_date: isoDate,
    end_date: isoDate,
  })
  .refine((v) => v.end_date > v.start_date, { message: "The end date must be after the start date", path: ["end_date"] });
export type AcademicYearInput = z.input<typeof academicYearInputSchema>;
export type AcademicYearValues = z.output<typeof academicYearInputSchema>;

export const courseInputSchema = z.object({
  semester_id: z.string().min(1, "Choose a semester"),
  name: z.string().trim().min(1, "Course name is required").max(160),
  code: trimmedOptional(40),
  description: trimmedOptional(4000),
  credits: z.number().min(0).max(60).nullable().optional().transform((v) => v ?? null),
  credit_unit: z.enum(["ECTS", "credits"]).default("ECTS"),
  color: z.enum(COURSE_COLORS).default("sage"),
  category: trimmedOptional(60),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  room: trimmedOptional(120),
  learning_objectives: stringList,
  prerequisites: stringList,
  textbooks: stringList,
  target_grade: z.number().min(0).max(100).nullable().optional().transform((v) => v ?? null),
});
export type CourseInput = z.input<typeof courseInputSchema>;
export type CourseValues = z.output<typeof courseInputSchema>;

export const instructorInputSchema = z.object({
  course_id: z.string().min(1),
  name: z.string().trim().min(1, "Name is required").max(120),
  role: z.enum(["professor", "lecturer", "teaching_assistant", "lab_instructor", "other"]).default("professor"),
  email: z
    .string()
    .trim()
    .max(200)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null)
    .refine((v) => v === null || z.email().safeParse(v).success, "Enter a valid email address"),
  office: trimmedOptional(120),
  office_hours: trimmedOptional(200),
});
export type InstructorInput = z.input<typeof instructorInputSchema>;
export type InstructorValues = z.output<typeof instructorInputSchema>;

export const scheduleInputSchema = z
  .object({
    course_id: z.string().min(1),
    kind: z.enum(["lecture", "tutorial", "lab", "seminar", "office_hours"]).default("lecture"),
    weekday: z.number().int().min(1).max(7),
    start_time: timeOfDay,
    end_time: timeOfDay,
    location: trimmedOptional(120),
  })
  .refine((v) => v.end_time > v.start_time, { message: "Ends before it starts", path: ["end_time"] });
export type ScheduleInput = z.input<typeof scheduleInputSchema>;
export type ScheduleValues = z.output<typeof scheduleInputSchema>;

export const profileInputSchema = z.object({
  full_name: trimmedOptional(120),
  university: trimmedOptional(160),
  faculty: trimmedOptional(160),
  degree_program: trimmedOptional(160),
  academic_year: z.number().int().min(1).max(12).nullable().optional(),
  preferred_language: z.enum(["en", "bs", "tr"]).optional(),
  timezone: z.string().min(1).max(64).optional(),
  grading_system: z.enum(["percentage", "gpa_4", "ects", "letter", "points", "custom"]).optional(),
});
export type ProfileInput = z.input<typeof profileInputSchema>;
export type ProfileValues = z.output<typeof profileInputSchema>;
