import {
  CalendarClock,
  ChartPie,
  CircleCheck,
  ClipboardList,
  Inbox,
  LayoutDashboard,
} from "lucide-react";
export const sections = [
  { id: "", title: "Overview", icon: LayoutDashboard },
  { id: "cases", title: "All cases", icon: ClipboardList },
  { id: "today", title: "Needs attention", icon: Inbox },
  { id: "waiting", title: "Scheduled & held", icon: CalendarClock },
  { id: "settled", title: "Settled", icon: CircleCheck },
  { id: "outcomes", title: "Outcomes", icon: ChartPie },
];
export type DeskMode = "collectant" | "negotiator" | "reviewer";
