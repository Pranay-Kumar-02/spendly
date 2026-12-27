import { Link } from "react-router-dom";
import { useT } from "../i18n/index.js";
import { Empty, Page } from "../ui/Page.jsx";

export default function NotFound() {
  const t = useT();
  return <Page title={t("There is no page here")}><Empty icon="🧭" title={t("The address may be old or mistyped.")} action={<Link className="button" to="/">{t("Go to Home")}</Link>} /></Page>;
}
