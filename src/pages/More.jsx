import { Link } from "react-router-dom";
import { GROUPS } from "../routes.jsx";
import { useT } from "../i18n/index.js";
import { Icon } from "../ui/icons.jsx";
import { Page } from "../ui/Page.jsx";

export default function More() {
  const t = useT();
  return (
    <Page back={false} title={t("More")}>
      <div className="menu">{GROUPS.map(([name, links]) => <section key={name || "main"}><h2>{name ? t(name) : t("Money")}</h2><ul className="lines">{links.filter(([to]) => !["/", "/expenses", "/reports"].includes(to)).map(([to, text, icon]) => <li key={to}><Link to={to}><Icon name={icon} />{t(text)}</Link></li>)}</ul></section>)}</div>
    </Page>
  );
}
