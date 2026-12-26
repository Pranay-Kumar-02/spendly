import { useMemo } from "react";
import { useLook } from "../look.js";
import { engraving } from "./drawings.js";

/** The line drawing of a theme, of the chosen one unless another is asked for. It is decoration only. */
export function Engraving({ theme }) {
  const { accent } = useLook();
  const lines = useMemo(() => engraving(theme || accent), [theme, accent]);
  return <svg className="engraving" viewBox="0 0 200 200" aria-hidden="true"><path d={lines} /></svg>;
}
