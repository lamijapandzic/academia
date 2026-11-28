import type { Metadata } from "next";
import { AttendanceOverview } from "@/components/attendance/attendance";

export const metadata: Metadata = { title: "Attendance" };

export default function AttendancePage() {
  return <AttendanceOverview />;
}
