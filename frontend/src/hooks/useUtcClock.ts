import { useEffect, useState } from "react";

/** Current time, refreshed every second, for the UTC workstation clock. */
export function useUtcClock(): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  return now;
}
