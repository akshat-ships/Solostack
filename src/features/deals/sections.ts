import {
  CalendarClock,
  ChartPie,
  CircleCheck,
  ClipboardList,
  Inbox,
  LayoutDashboard,
  ShieldCheck,
} from "lucide-react";
// `menu` pages sit under Collectant in the sidebar. The rest are filters of the
// full list, or tabs at the top of the workspace.
export const sections = [
  { id: "", title: "Cases", icon: LayoutDashboard },
  { id: "cases", title: "Full list", icon: ClipboardList, menu: true },
  { id: "today", title: "Needs attention", icon: Inbox },
  { id: "waiting", title: "Scheduled & held", icon: CalendarClock },
  { id: "settled", title: "Settled", icon: CircleCheck },
  { id: "outcomes", title: "Outcomes", icon: ChartPie },
  { id: "limits", title: "My limits", icon: ShieldCheck },
];
export type DeskMode = "collectant" | "negotiator" | "reviewer";
