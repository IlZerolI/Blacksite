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
        description="The address does not match any workspace section."
      />
      <Panel title="Unresolved route">
        <div className="flex items-start gap-2 py-2">
          <AlertTriangle className="mt-[2px] size-4 text-warn" aria-hidden="true" />
          <div>
            <p className="text-xs text-ink">
              Check the address, or use the navigation to open a workspace module.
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
