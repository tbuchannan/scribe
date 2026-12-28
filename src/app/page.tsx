import Link from "next/link";
import { ArrowUpRight, BookOpen, FileText, Check, Sprout } from "lucide-react";
export default function Home() {
  return <>
    <div className="page-heading"><span className="eyebrow">A LITTLE PREPARATION. A NEW POSSIBILITY.</span><h1>Your next chapter<br />starts here.</h1><p>A thoughtful home for your experience. Start with what you know,<br className="desktop-break" /> shape your story, and make room for what comes next.</p></div>
    <div className="hero-note"><Sprout size={26} /><div><strong>Build a foundation that sounds like you.</strong><p>Add your career experience and master résumé. Everything stays local until you explicitly choose to share it.</p></div></div>
    <div className="workspace-grid">
      <Link href="/master-resume" className="workspace-card"><div className="card-top"><span className="icon-tile"><FileText size={23} /></span><ArrowUpRight size={22} /></div><span className="eyebrow">01 / THE FOUNDATION</span><h2>Your master résumé</h2><p>Keep a clear, structured record of your experience. One source of truth for every future application.</p><span className="card-link">Open résumé editor <span>→</span></span></Link>
      <Link href="/career" className="workspace-card"><div className="card-top"><span className="icon-tile peach"><BookOpen size={23} /></span><ArrowUpRight size={22} /></div><span className="eyebrow">02 / THE FULL PICTURE</span><h2>Your career knowledge</h2><p>Capture the work behind the bullet points. Roles, projects, skills, and accomplishments worth remembering.</p><span className="card-link">Explore your experience <span>→</span></span></Link>
    </div>
    <section className="principles"><h2>A workspace built around you.</h2><div><p><Check size={17} />Your experience stays yours</p><p><Check size={17} />Verified facts before AI</p><p><Check size={17} />No paid calls in this phase</p></div></section>
  </>;
}
