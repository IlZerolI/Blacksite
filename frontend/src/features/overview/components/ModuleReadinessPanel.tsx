import { NAVIGATION, phaseLabel } from "../../../lib/navigation";
import { Badge } from "../../../components/ui/Badge";
import { Panel } from "../../../components/ui/Panel";

export function ModuleReadinessPanel() {
  const available = NAVIGATION.filter((item) => item.status === "available").length;

  return (
    <Panel
      title="Module readiness"
      hint={`${available} of ${NAVIGATION.length} modules implemented`}
      bodyClassName="p-0"
    >
      <table className="w-full text-left">
        <thead>
          <tr className="border-b border-line">
            <th className="label-caps px-3 py-2 font-semibold">Module</th>
            <th className="label-caps hidden px-3 py-2 font-semibold md:table-cell">
              Purpose
            </th>
            <th className="label-caps px-3 py-2 font-semibold">Milestone</th>
            <th className="label-caps px-3 py-2 text-right font-semibold">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">
          {NAVIGATION.map((item) => {
            const Icon = item.icon;
            return (
              <tr key={item.id} className="hover:bg-elevated/40">
                <td className="px-3 py-1.5">
                  <span className="flex items-center gap-2 text-xs text-ink">
                    <Icon className="size-3.5 shrink-0 text-faint" aria-hidden="true" />
                    {item.label}
                  </span>
                </td>
                <td className="hidden max-w-[420px] truncate px-3 py-1.5 text-2xs text-faint md:table-cell">
                  {item.description}
                </td>
                <td className="px-3 py-1.5 font-mono text-2xs text-muted">
                  {phaseLabel(item)}
                </td>
                <td className="px-3 py-1.5 text-right">
                  {item.status === "available" ? (
                    <Badge tone="ok">Available</Badge>
                  ) : (
                    <Badge tone="neutral">Planned</Badge>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Panel>
  );
}
