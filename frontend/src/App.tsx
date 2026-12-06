import { BrowserRouter, Route, Routes } from "react-router-dom";

import { ErrorBoundary } from "./components/ErrorBoundary";
import { AppShell } from "./components/layout/AppShell";
import { NotFoundPage } from "./features/system/NotFoundPage";
import { OverviewPage } from "./features/overview/OverviewPage";
import { InvestigationsPage } from "./features/investigations/InvestigationsPage";
import { InvestigationDetailPage } from "./features/investigations/InvestigationDetailPage";
import { EventsExplorerPage } from "./features/events/EventsExplorerPage";
import { EventDetailPage } from "./features/events/EventDetailPage";
import { TimelinePage } from "./features/timeline/TimelinePage";
import { EvidencePage } from "./features/evidence/EvidencePage";
import { FileAnalysisPage } from "./features/files/FileAnalysisPage";
import { EvidenceDetailPage } from "./features/evidence/EvidenceDetailPage";
import { LogAnalysisPage } from "./features/logs/LogAnalysisPage";
import { NetworkAnalysisPage } from "./features/network/NetworkAnalysisPage";
import { CorrelationPage } from "./features/correlation/CorrelationPage";
import { ReportsPage } from "./features/reports/ReportsPage";
import { SettingsPage } from "./features/settings/SettingsPage";
import { BackendStatusProvider } from "./providers/BackendStatusProvider";

/** Routed application content, exported separately for tests. */
export function AppRoutes() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/investigations" element={<InvestigationsPage />} />
        <Route path="/investigations/:investigationId" element={<InvestigationDetailPage />} />
        <Route path="/events" element={<EventsExplorerPage />} />
        <Route path="/events/:eventId" element={<EventDetailPage />} />
        <Route path="/timeline" element={<TimelinePage />} />
        <Route path="/evidence" element={<EvidencePage />} />
        <Route path="/files" element={<FileAnalysisPage />} />
        <Route path="/evidence/:evidenceId" element={<EvidenceDetailPage />} />
        <Route path="/logs" element={<LogAnalysisPage />} />
        <Route path="/network" element={<NetworkAnalysisPage />} />
        <Route path="/correlation" element={<CorrelationPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </AppShell>
  );
}

export function AppBody() {
  return (
    <ErrorBoundary>
      <BackendStatusProvider>
        <AppRoutes />
      </BackendStatusProvider>
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppBody />
    </BrowserRouter>
  );
}
