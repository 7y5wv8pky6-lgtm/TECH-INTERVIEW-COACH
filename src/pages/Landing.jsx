// מסך 1: דף פתיחה
import { Link } from "react-router-dom";

const STEPS = [
  { n: "01", title: "מגדירים יעד", text: "תפקיד, ניסיון, שפה ונושאים לתרגול." },
  { n: "02", title: "מתראיינים", text: "שאלה אחת בכל פעם, עם שאלות המשך לפי התשובה." },
  { n: "03", title: "מקבלים משוב", text: "ציון לפי מחוון, חוזקות, פערים והמלצות." },
  { n: "04", title: "משתפרים", text: "היסטוריית תרגולים ומעקב אחר ההתקדמות." },
];

export default function Landing() {
  return (
    <div className="landing">
      <section className="hero">
        <p className="eyebrow">מאמן ראיונות טכנולוגיים מבוסס בינה מלאכותית</p>
        <h1>מתרגלים בביטחון.<br />מגיעים מוכנים.</h1>
        <p className="lead">
          סימולציית ראיון טקסטואלית שמתאימה את עצמה לתפקיד ולרמה שלכם, ובסופה דוח משוב אישי עם תוכנית שיפור.
        </p>
        <div className="row gap wrap hero-actions">
          <Link className="btn primary lg" to="/register">הרשמה והתחלת תרגול</Link>
          <Link className="btn ghost lg" to="/login">כבר רשומים? התחברות</Link>
        </div>
      </section>
      <section className="steps">
        {STEPS.map((s) => (
          <div className="card step" key={s.n}>
            <span className="step-n">{s.n}</span>
            <h3>{s.title}</h3>
            <p>{s.text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
