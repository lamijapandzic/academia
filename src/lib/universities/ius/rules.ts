import type { UniversityRules } from "../types";

/**
 * International University of Sarajevo — first-cycle (undergraduate) rules.
 *
 * Source: Study Rules for the First and Integrated Study Cycles, May 2024,
 * IUS-SENAT-11-1615/24 (Articles 28–31, 36–37, 40, 44), and the grading table
 * repeated on every E-Campus syllabus page. Verified 2026-11-28.
 *
 * Academia is an independent student tool and is not affiliated with,
 * endorsed by, or connected to IUS or its Student Information System.
 */
export const IUS_RULES: UniversityRules = {
  id: "ius",
  name: "International University of Sarajevo",
  shortName: "IUS",
  country: "Bosnia and Herzegovina",
  creditUnit: "ECTS",
  // Table 1, Article 37. B&H letter and numeric equivalents as printed in the table.
  scale: [
    { min: 95, max: 100, letter: "A", coefficient: 4.0, passing: true, local: { numeric: 10, letter: "A" }, description: "Remarkable success in achieving learning outcomes without errors or with minor errors." },
    { min: 85, max: 94, letter: "A-", coefficient: 3.7, passing: true, local: { numeric: 9, letter: "B" }, description: "Above average in achieving learning outcomes, with some errors." },
    { min: 80, max: 84, letter: "B+", coefficient: 3.3, passing: true, local: { numeric: 8, letter: "C" }, description: "Average in achieving learning outcomes, with noticeable errors." },
    { min: 75, max: 79, letter: "B", coefficient: 3.0, passing: true, local: { numeric: 8, letter: "C" }, description: "Average in achieving learning outcomes, with noticeable errors." },
    { min: 70, max: 74, letter: "B-", coefficient: 2.7, passing: true, local: { numeric: 7, letter: "D" }, description: "Generally good in achieving learning outcomes, but with significant shortcomings." },
    { min: 65, max: 69, letter: "C+", coefficient: 2.3, passing: true, local: { numeric: 7, letter: "D" }, description: "Generally good in achieving learning outcomes, but with significant shortcomings." },
    { min: 55, max: 64, letter: "C", coefficient: 2.0, passing: true, local: { numeric: 6, letter: "E" }, description: "Meets minimum criteria in achieving learning outcomes." },
    { min: 45, max: 54, letter: "E", coefficient: 1.0, passing: false, local: { numeric: 5, letter: "F" }, description: "Does not meet the minimum requirements." },
    { min: 0, max: 44, letter: "F", coefficient: 0.0, passing: false, local: { numeric: 5, letter: "F" }, description: "Does not meet the minimum requirements." },
  ],
  specialGrades: [
    { code: "IP", label: "In progress", countsInGpa: false, coefficient: null, earnsCredits: false, verified: true, description: "Unfinished obligations for a graduation project, thesis or internship (Art. 37/2a)." },
    { code: "S", label: "Satisfactory", countsInGpa: false, coefficient: null, earnsCredits: true, verified: true, description: "Passed a non-numerically graded examination or accepted written work (Art. 37/2b)." },
    { code: "U", label: "Unsatisfactory", countsInGpa: false, coefficient: null, earnsCredits: false, verified: true, description: "Failed a non-numerically graded examination (Art. 37/2c)." },
    { code: "W", label: "Withdrawal", countsInGpa: false, coefficient: null, earnsCredits: false, verified: true, description: "Withdrawn from the course; shown on the transcript, no effect on GPA/CGPA (Art. 25, 37/2d)." },
    {
      code: "N/A",
      label: "Not attending",
      countsInGpa: true,
      coefficient: 0,
      earnsCredits: false,
      verified: false,
      description:
        "Failed attendance or suspended from the course. The Study Rules state that N/A affects the CGPA (Art. 37/3) but do not state its coefficient; Academia assumes 0.0 until this is confirmed.",
    },
  ],
  passPercent: 55,
  rounding: {
    mode: "none",
    verified: false,
    note: "The Study Rules do not state how fractional course points are rounded before the letter grade is assigned. Academia uses the exact value by default; you can choose a rounding rule per course if your instructor confirms one.",
  },
  workload: { semesterCredits: 30, yearCredits: 60 },
  // Article 29(2a).
  standings: [
    { key: "freshman", label: "Freshman", minCredits: 0 },
    { key: "sophomore", label: "Sophomore", minCredits: 48 },
    { key: "junior", label: "Junior", minCredits: 108 },
    { key: "senior", label: "Senior", minCredits: 168 },
  ],
  // Article 44.
  honors: {
    lists: [
      { key: "rector", label: "Rector's List (high honor)", minGpa: 3.8, maxGpa: 4.0 },
      { key: "dean", label: "Dean's List (honor)", minGpa: 3.5, maxGpa: 3.79 },
    ],
    minCgpa: 2.0,
    minSemesterCredits: 30,
    disqualifyingGrades: ["F"],
    note: "Lists are published by IUS at the end of each academic year. Academia's indicator is an estimate from the grades you enter. The rule names only F; an E is also failing and earns no ECTS, so it can still take you below the credit minimum.",
  },
  // Article 30 (talented students).
  extraLoad: {
    minCgpa: 3.7,
    maxCredits: 42,
    note: "With a CGPA of at least 3.7 you may apply to register additional courses next semester, up to 42 ECTS. Registration still requires the Dean's approval, met prerequisites and available capacity (Art. 30).",
  },
  repeatPolicy: "latest_attempt",
  assumptions: [
    {
      key: "na_coefficient",
      grade: "N/A",
      title: "N/A is counted as 0.0 grade points",
      detail:
        "The Study Rules say an N/A grade affects the CGPA (Art. 37/3) but don't state its grade-point value. Academia assumes 0.0 (like F) and credits are not earned. Check your official transcript or ask Student Affairs.",
    },
    {
      key: "rounding",
      title: "Course results are not rounded before the letter grade",
      detail:
        "The Study Rules don't say whether a result such as 54.5 is rounded up. Academia uses the exact value by default; you can choose a rounding rule per course if your instructor confirms one.",
    },
    {
      key: "honors_e_grade",
      title: "Only an F rules out the honour lists",
      detail:
        "Article 44 names F. An E is also failing (1.0 grade points, no credits earned); Academia follows the literal text, so an E only affects eligibility through the GPA and the 30 ECTS minimum.",
    },
    {
      key: "gpa_boundary",
      title: "Honour-list GPAs are compared unrounded",
      detail: "The rules don't say whether a semester GPA such as 3.495 is rounded. Academia compares the exact GPA and flags results within 0.005 of a threshold.",
    },
  ],
  sources: [
    {
      title: "Study Rules for the First and Integrated Study Cycles (May 2024)",
      url: "https://www.ius.edu.ba/sites/default/files/docs/first-cycle-study-rules-final-ver.1-1.pdf",
      reference: "IUS-SENAT-11-1615/24",
      verified_at: "2026-11-28",
    },
    { title: "IUS E-Campus syllabi (grading table on each syllabus)", url: "https://ecampus.ius.edu.ba/syllabi", verified_at: "2026-11-28" },
    { title: "IUS curricula", url: "https://www.ius.edu.ba/en/curricula", verified_at: "2026-11-28" },
  ],
  disclaimer:
    "Academia is an independent student tool. It is not an official IUS application and is not affiliated with or endorsed by the International University of Sarajevo. Your official grades are those recorded in the IUS Student Information System.",
};
