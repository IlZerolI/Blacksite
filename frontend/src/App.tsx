import { BrowserRouter, Route, Routes } from "react-router-dom";

import { ErrorBoundary } from "./components/ErrorBoundary";
import { AppShell } from "./components/layout/AppShell";
import { NotFoundPage } from "./features/system/NotFoundPage";
import { OverviewPage } from "./features/overview/OverviewPage";
import { InvestigationsPage } from "./features/investigations/InvestigationsPage";
import { InvestigationDetailPage } from "./features/investigations/InvestigationDetailPage";
import { BackendStatusProvider } from "./providers/BackendStatusProvider";

/** Routed application content, exported separately for tests. */
export function AppRoutes() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/investigations" element={<InvestigationsPage />} />
        <Route path="/investigations/:investigationId" element={<InvestigationDetailPage />} />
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
