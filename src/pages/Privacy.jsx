import { Link } from "react-router-dom";
import { showDay } from "../lib/dates.js";
import { useT } from "../i18n/index.js";
import { Page, Section } from "../ui/Page.jsx";

// Every sentence here describes what the app really does. Change it together with the code.
const CHANGED = "2027-01-01";

export default function Privacy() {
  const t = useT();
  const list = (...lines) => <ul className="points">{lines.map((x) => <li key={x}>{x}</li>)}</ul>;
  return (
    <Page title={t("Privacy")} note={t("What Spendly knows about you, where it is kept, and how to remove it.")}>
      <Section icon="🔒" title={t("In short")}>
        {list(t("Spendly has no ads and no trackers, and your data is not sold."), t("Spendly reads payment notifications only if you switch that on in the Android app. Everything else it sees only when you give it, and it reads all of it on your device."), t("You can delete your account with everything in it at any time."))}
      </Section>
      <Section icon="👤" title={t("In your account")}>
        {list(t("Your email address and name, and a photo if you add one."), t("If you sign in with Google: Google sends your name, your email address and the web address of your picture. Spendly does not show that picture, and never sees your Google password."), t("The expenses, income, budgets, bills, goals, trips, deliveries, vehicles, renewals, shopping and wish lists and other figures you enter."), t("The accounts you add, with their balance and, if you enter them, the last digits. Never the whole number, and no access to your bank."), t("The names you type when you split a bill or lend money. Those people are not told."), t("If you join a family budget: the name you choose for it, and which expenses you share. The members see these expenses with amount, date, category and note, and nothing else of yours."), t("Your settings, such as the language and the theme."), t("Your password, but only scrambled, so nobody can read it back."))}
        <p className="soft" style={{ marginTop: "0.75rem" }}>{t("The account is kept in a database in Mumbai, India. Other users cannot see it. The developer runs the database and could technically open it, as with most online services.")} {t("The one exception is what you share in a family budget.")}</p>
      </Section>
      <Section icon="📱" title={t("Only on your device")}>
        {list(t("A copy of your entries, so that Spendly works without a connection. Signing out removes it."), t("Your PIN, scrambled. It never leaves the device. A fingerprint or face is checked by your phone; Spendly only learns yes or no."), t("Reading what you write to Spendly, bank messages and statements, the forecast and the advisor. None of it goes to an AI service."), t("Photos of bills. They are read on your device, and neither stored nor sent."), t("The details for rent receipts, also your landlord's name and PAN. Signing out removes them."), t("Your UPI ID, if you enter it to be paid with a QR code. The code is made on your device. Signing out removes the ID."), t("Payment notifications, if you switched them on. Only those of your SMS app and known payment apps, never codes or chats. The text stays on the phone; only the entry goes to your account."))}
      </Section>
      <Section icon="🤝" title={t("Who else takes part")}>
        <ul className="lines">{[["Supabase", t("Sign-in, database and emails about your account")], ["Gmail", t("Carries the emails with your code")], ["Vercel", t("Delivers the website")], ["GitHub", t("Offers the Android app as a file")], ["Google", t("Confirms who you are, if you sign in with it")], [t("Your phone or browser"), t("Turns your voice into text, and may send the sound to its maker")]].map(([who, what]) => <li key={who}><div className="row"><div className="what"><strong>{who}</strong><small>{what}</small></div></div></li>)}</ul>
        <p className="soft" style={{ marginTop: "0.75rem" }}>{t("Like most web services, the first three see your internet address when they are used, and may keep technical records for a while.")}</p>
      </Section>
      <Section icon="🗑️" title={t("Take it with you, or delete it")}>
        {list(t("Reports exports your expenses and income as Excel or CSV."), t("Settings saves everything you entered as one backup file. It is not locked, so keep it where only you can open it."), t("Settings deletes all entries, or the whole account. The account is removed from the database at once, and this cannot be undone. Technical backups may keep it a little longer."), t("Another device loses its copy soon after it is next online."))}
        <p style={{ marginTop: "0.75rem" }}><Link to="/settings">{t("Open Settings")}</Link></p>
      </Section>
      <Section icon="💬" title={t("Questions")}>
        <p>{t("If you cannot sign in, or want to know more, write to the developer.")} <Link to="/developer">{t("About the developer")}</Link></p>
        <p className="soft small" style={{ marginTop: "0.75rem" }}>{t("Last changed on {date}", { date: showDay(CHANGED, t.locale) })}</p>
      </Section>
    </Page>
  );
}
