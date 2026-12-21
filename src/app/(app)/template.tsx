import type { ReactNode } from "react";

/** Każda zmiana zakładki: treść wjeżdża lekko od dołu. */
export default function Template({ children }: { children: ReactNode }) {
  return <div className="animate-rise">{children}</div>;
}
