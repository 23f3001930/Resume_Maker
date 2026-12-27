export default function Home() {
  return <main className="shell">
    <nav><strong className="brand">ResumeForge</strong><span>Build a resume that grows with you.</span><a href="#start">Get started</a></nav>
    <section className="hero">
      <p className="eyebrow">YOUR CAREER, WELL PRESENTED</p>
      <h1>One place for every version of your resume.</h1>
      <p className="sub">Import an existing PDF or Word file, review the information we detect, and create a polished resume you can update whenever you need.</p>
      <div className="actions" id="start"><a className="primary" href="/builder?new=1">Create a resume</a><a className="secondary" href="/builder?mode=import&amp;new=1">Import existing resume</a></div>
      <p className="note">No AI service required. Your uploaded information is parsed locally by the application.</p>
    </section>
    <section className="features">
      <article><b>01 / Import</b><h2>Start with what you have</h2><p>Extract text from PDF and DOCX resumes and suggest common sections.</p></article>
      <article><b>02 / Review</b><h2>You stay in control</h2><p>Confirm and edit every suggested field before it becomes part of your resume.</p></article>
      <article><b>03 / Export</b><h2>Ready when you are</h2><p>Build a clean resume and export it to PDF or Word.</p></article>
    </section>
  </main>;
}
