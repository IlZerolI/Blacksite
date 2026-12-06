import {
  Activity,
  Archive,
  FileSearch,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Network,
  ScrollText,
  Settings2,
  Workflow,
  type LucideIcon,
} from "lucide-react";

export type ModuleStatus = "available" | "planned";

export type NavigationGroup = "Workspace" | "Analysis" | "Output" | "System";

export interface NavigationItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  group: NavigationGroup;
  status: ModuleStatus;
  phase: number | null;
  description: string;
}

export const NAVIGATION_GROUPS: readonly NavigationGroup[] = [
  "Workspace",
  "Analysis",
  "Output",
  "System",
];

export const NAVIGATION: readonly NavigationItem[] = [
  {
    id: "overview",
    label: "Overview",
    path: "/",
    icon: LayoutDashboard,
    group: "Workspace",
    status: "available",
    phase: 1,
    description: "Workspace status, system diagnostics and module readiness.",
  },
  {
    id: "investigations",
    label: "Investigations",
    path: "/investigations",
    icon: FolderKanban,
    group: "Workspace",
    status: "available",
    phase: 2,
    description: "Create, archive and search investigation records.",
  },
  {
    id: "events",
    label: "Event Explorer",
    path: "/events",
    icon: Activity,
    group: "Workspace",
    status: "available",
    phase: 3,
    description: "Record, filter and examine events across investigations.",
  },
  {
    id: "timeline",
    label: "Timeline",
    path: "/timeline",
    icon: ScrollText,
    group: "Workspace",
    status: "available",
    phase: 4,
    description: "Chronological reconstruction of investigation activity.",
  },
  {
    id: "evidence",
    label: "Evidence",
    path: "/evidence",
    icon: Archive,
    group: "Analysis",
    status: "available",
    phase: 5,
    description: "Evidence registry, provenance and integrity hashes.",
  },
  {
    id: "logs",
    label: "Log Analysis",
    path: "/logs",
    icon: FileSearch,
    group: "Analysis",
    status: "available",
    phase: 6,
    description: "Import and normalise structured log datasets.",
  },
  {
    id: "network",
    label: "Network Analysis",
    path: "/network",
    icon: Network,
    group: "Analysis",
    status: "available",
    phase: 7,
    description: "Passive analysis of authorised network activity data.",
  },
  {
    id: "files",
    label: "File Analysis",
    path: "/files",
    icon: FileSearch,
    group: "Analysis",
    status: "available",
    phase: null,
    description: "File metadata and artefact inspection.",
  },
  {
    id: "correlation",
    label: "Correlation Engine",
    path: "/correlation",
    icon: Workflow,
    group: "Analysis",
    status: "available",
    phase: 8,
    description: "Explainable relationships between records.",
  },
  {
    id: "reports",
    label: "Reports",
    path: "/reports",
    icon: FileText,
    group: "Output",
    status: "available",
    phase: 9,
    description: "Generate investigation reports from stored data.",
  },
  {
    id: "settings",
    label: "Settings",
    path: "/settings",
    icon: Settings2,
    group: "System",
    status: "available",
    phase: 10,
    description: "Workspace configuration, backups and versioning.",
  },
];

export function phaseLabel(item: NavigationItem): string {
  if (item.phase === null) return "Later phase";
  return `Phase ${item.phase}`;
}

export function findNavigationByPath(path: string): NavigationItem | undefined {
  const exact = NAVIGATION.find((item) => item.path === path);
  if (exact) return exact;

  return NAVIGATION.filter(
    (item) => item.path !== "/" && path.startsWith(`${item.path}/`),
  ).sort((a, b) => b.path.length - a.path.length)[0];
}
