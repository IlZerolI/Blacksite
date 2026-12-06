import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";

import { PageHeader } from "../../components/ui/PageHeader";
import { Panel } from "../../components/ui/Panel";

export function NotFoundPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Navigation"
        title="Section unavailable"
        description="The requested workspace section is not part of this build."
      />
      <Panel title="Unresolved route">
        <div className="flex items-start gap-2 py-2">
          <AlertTriangle className="mt-[2px] size-4 text-warn" aria-hidden="true" />
          <div>
            <p className="text-xs text-ink">
              This section has not been implemented or the address is incorrect.
            </p>
            <Link
              to="/"
              className="mt-2 inline-block border border-edge bg-elevated px-2 py-1 font-mono text-2xs text-muted hover:text-ink"
            >
              Return to overview
            </Link>
          </div>
        </div>
      </Panel>
    </div>
  );
}
