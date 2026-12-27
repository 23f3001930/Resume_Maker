'use client';

import { useEffect, useRef, useState } from 'react';

type Entry = Record<string, string>;
type ResumeData = { personal: Entry; summary: string; sections: Record<string, Entry[]> };

const sectionDefinitions = [
  { id: 'education', title: 'Education', fields: ['Degree', 'Qualification', 'University / Institute name', 'Location', 'Start date', 'End date / Expected graduation', 'CGPA / Percentage', 'Description'] },
  { id: 'certificates', title: 'Certificates', fields: ['Certificate name', 'Issuing organisation', 'Issue date', 'Expiry date (optional)', 'Credential ID', 'Certificate URL'] },
  { id: 'projects', title: 'Projects', fields: ['Project title', 'Project category', 'Project description', 'Technologies used', 'GitHub repository link', 'Live deployment link', 'Demo video link', 'Project documentation link', 'Project start date', 'Project end date'] },
  { id: 'experience', title: 'Internships and work experience', fields: ['Organisation name', 'Job title / Role', 'Employment type', 'Start date', 'End date', 'Responsibilities', 'Skills used', 'Achievements', 'Internship certificate link'] },
  { id: 'skills', title: 'Technical and other skills', fields: ['Programming languages', 'Frameworks and libraries', 'Databases', 'Tools and platforms', 'Backend technologies', 'Data science and AI', 'Soft skills', 'Other skills'] },
  { id: 'achievements', title: 'Achievements and hackathons', fields: ['Achievement title', 'Description', 'Organisation', 'Date', 'Position / Rank', 'Certificate or proof link', 'Event website link'] },
  { id: 'publications', title: 'Publications', fields: ['Title', 'Publisher / Journal', 'Date', 'Description', 'URL'] },
  { id: 'research', title: 'Research experience', fields: ['Research title', 'Organisation / Institution', 'Role', 'Start date', 'End date', 'Description'] },
  { id: 'volunteer', title: 'Volunteer experience', fields: ['Organisation', 'Role', 'Start date', 'End date', 'Description'] },
  { id: 'extracurricular', title: 'Extracurricular activities', fields: ['Activity', 'Organisation', 'Date', 'Description'] },
  { id: 'awards', title: 'Awards', fields: ['Award title', 'Awarding organisation', 'Date', 'Description'] },
  { id: 'languages', title: 'Languages', fields: ['Language', 'Proficiency'] },
  { id: 'leadership', title: 'Leadership experience', fields: ['Role', 'Organisation', 'Start date', 'End date', 'Description'] },
  { id: 'custom', title: 'Custom section', fields: ['Section title', 'Entry title', 'Description', 'Date', 'Link'] },
];

const emptyData: ResumeData = { personal: {}, summary: '', sections: {} };
const personalFields = ['Full name', 'Phone number', 'Email', 'Location (City, Country)', 'Portfolio URL', 'LinkedIn URL', 'GitHub URL', 'Personal website', 'Other links'];

function normalizeResumeData(raw: Partial<ResumeData> & { openSections?: string[] }): ResumeData & { openSections?: string[] } {
  const sections = { ...(raw.sections ?? {}) };
  sections.education = (sections.education ?? []).map((entry: Entry) => {
    const oldTitle = entry.Degree || entry['Degree / Qualification'] || '';
    const split = oldTitle.match(/^(Diploma|B\.?E\.?|B\.?Tech\.?|M\.?E\.?|M\.?Tech\.?|Bachelor(?:'s)?|Master(?:'s)?|Ph\.?D\.?)\s+(?:in\s+)?(.+)$/i);
    return {
      Degree: entry.Degree || split?.[1] || oldTitle,
      Qualification: entry.Qualification || split?.[2] || '',
      'University / Institute name': entry['University / Institute name'] || entry['Institution name'] || entry.University || '',
      Location: entry.Location || '',
      'Start date': entry['Start date'] || '',
      'End date / Expected graduation': entry['End date / Expected graduation'] || entry['End date'] || '',
      'CGPA / Percentage': entry['CGPA / Percentage'] || '',
      Description: entry.Description || [entry['Relevant coursework'], entry['Additional description']].filter(Boolean).join('\n'),
    };
  });
  const oldAbout = sections.about?.[0] ?? {};
  sections.about = [{ 'Professional introduction': oldAbout['Professional introduction'] || oldAbout['Short professional summary'] || raw.summary || '' }];
  return { personal: raw.personal ?? {}, summary: raw.summary ?? '', sections, openSections: raw.openSections };
}

export default function Builder() {
  const [data, setData] = useState<ResumeData>(emptyData);
  const [step, setStep] = useState<'edit' | 'review'>('edit');
  const [format, setFormat] = useState('pdf');
  const [openSections, setOpenSections] = useState<string[]>(['education', 'certificates', 'projects', 'experience', 'skills', 'achievements']);
  const [saveStatus, setSaveStatus] = useState('');
  const [exportStatus, setExportStatus] = useState('');
  const [importStatus, setImportStatus] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const importSequence = useRef(0);

  useEffect(() => {
    try {
      const startsNewResume = new URLSearchParams(window.location.search).get('new') === '1';
      if (startsNewResume) {
        localStorage.removeItem('resumeforge-draft');
        localStorage.removeItem('resumeforge-draft-id');
        localStorage.removeItem('resumeforge-sections');
        setData(emptyData);
        setOpenSections(['education', 'certificates', 'projects', 'experience', 'skills', 'achievements']);
        return;
      }
      const removeLegacyAwards = localStorage.getItem('resumeforge-awards-optional') !== 'yes';
      const saved = localStorage.getItem('resumeforge-draft');
      if (saved) setData(normalizeResumeData(JSON.parse(saved)));
      const savedSections = localStorage.getItem('resumeforge-sections');
      if (savedSections) {
        const parsedSections = JSON.parse(savedSections) as string[];
        const cleanedSections = removeLegacyAwards ? parsedSections.filter(section => section !== 'awards') : parsedSections;
        setOpenSections(cleanedSections);
        localStorage.setItem('resumeforge-sections', JSON.stringify(cleanedSections));
      }
      if (removeLegacyAwards) localStorage.setItem('resumeforge-awards-optional', 'yes');
      const draftId = localStorage.getItem('resumeforge-draft-id');
      if (draftId) {
        const api = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';
        fetch(`${api}/resumes/${draftId}`).then(response => {
          if (!response.ok) throw new Error('Could not load saved resume');
          return response.json();
        }).then(savedDraft => {
          if (importSequence.current > 0) return;
          const normalized = normalizeResumeData(savedDraft.data);
          setData(normalized);
          if (Array.isArray(savedDraft.data.openSections)) {
            const remoteSections = removeLegacyAwards ? savedDraft.data.openSections.filter((section: string) => section !== 'awards') : savedDraft.data.openSections;
            setOpenSections(remoteSections);
            localStorage.setItem('resumeforge-sections', JSON.stringify(remoteSections));
          }
          localStorage.setItem('resumeforge-draft', JSON.stringify(savedDraft.data));
        }).catch(() => setSaveStatus('Using the browser copy of your saved draft.'));
      }
    } catch { /* keep an empty draft if saved data is unreadable */ }
  }, []);

  async function saveDraft() {
    localStorage.setItem('resumeforge-draft', JSON.stringify(data));
    localStorage.setItem('resumeforge-sections', JSON.stringify(openSections));
    setSaveStatus('Saving your resume…');
    try {
      const api = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';
      const draftId = localStorage.getItem('resumeforge-draft-id');
      let response = draftId ? await fetch(`${api}/resumes/${draftId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { ...data, openSections } }) }) : undefined;
      if (!response || response.status === 404) {
        response = await fetch(`${api}/resumes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { ...data, openSections } }) });
      }
      if (!response.ok) throw new Error('Database save failed');
      const saved = await response.json();
      localStorage.setItem('resumeforge-draft-id', saved.id);
      localStorage.setItem('resumeforge-draft', JSON.stringify(saved.data));
      setSaveStatus('Saved to the database.');
    } catch {
      setSaveStatus('Backend unavailable. Saved in this browser for now.');
    }
    setStep('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function importResume(file?: File) {
    if (!file) return;
    importSequence.current += 1;
    setIsImporting(true);
    setImportStatus('Reading your resume…');
    try {
      const body = new FormData();
      body.append('file', file);
      const api = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';
      const response = await fetch(`${api}/import-resume`, { method: 'POST', body });
      const result = await response.json();
      if (response.status === 404) throw new Error('Import API was not found. Restart the backend from the project backend folder, then try again.');
      if (!response.ok) throw new Error(result.detail || 'Could not import this file.');
      const imported = normalizeResumeData(result.data);
      const sections = (result.openSections ?? []).filter((section: string) => section !== 'about');
      setData(imported);
      setOpenSections(sections);
      setStep('edit');
      const projectCount = imported.sections.projects?.length ?? 0;
      const experienceCount = imported.sections.experience?.length ?? 0;
      const linkedCount = [
        ...Object.values(imported.personal),
        ...Object.values(imported.sections).flatMap(entries => entries.flatMap(entry => Object.entries(entry).filter(([key, value]) => /url|link/i.test(key) && Boolean(value)))),
      ].filter(value => typeof value === 'string' && /^https?:\/\//i.test(value)).length;
      setImportStatus(`Imported ${projectCount} projects, ${experienceCount} work or internship entries, and ${linkedCount} links. Review the filled fields before saving.`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      setImportStatus(error instanceof Error ? error.message : 'Import failed. Please try another PDF or DOCX file.');
    } finally {
      setIsImporting(false);
    }
  }

  function updatePersonal(field: string, value: string) {
    setData(current => ({ ...current, personal: { ...current.personal, [field]: value } }));
  }

  function updateEntries(sectionId: string, entries: Entry[]) {
    setData(current => ({ ...current, sections: { ...current.sections, [sectionId]: entries } }));
  }

  function exportResume() {
    const content = document.getElementById('resume-document')?.innerHTML ?? '';
    const name = data.personal['Full name']?.trim() || 'resume';
    const printable = `<!doctype html><html><head><meta charset="utf-8"><title>${name} - Resume</title><style>@page{size:A4;margin:.55in .6in}*{box-sizing:border-box}body{font:10pt/1.42 Arial,sans-serif;color:#20242b;margin:0;background:#edf0f5}.resume-document{width:8.5in;min-height:11in;margin:28px auto;padding:.62in .68in;background:#fff;box-shadow:0 5px 28px #14213d20}.resume-header{text-align:center;margin-bottom:18px}.resume-header h1{font-size:21pt;margin:0 0 7px}.contact-line{font-size:9pt;color:#454b55;line-height:1.5}.resume-document a{color:#245b9e;text-decoration:underline}.resume-section{margin-top:15px}.resume-section h2{font-size:11pt;letter-spacing:.7px;border-bottom:1.5px solid #333;padding-bottom:4px;margin:0 0 8px;break-after:avoid-page;page-break-after:avoid}.resume-section p{margin:4px 0;white-space:pre-wrap}.resume-entry{margin:0 0 9px;break-inside:avoid-page;page-break-inside:avoid}.resume-entry-title{font-weight:700}.resume-line{display:flex;justify-content:space-between;gap:12px;align-items:baseline;break-inside:avoid-page;page-break-inside:avoid}.resume-meta{display:flex;align-items:baseline;gap:12px;white-space:nowrap}.resume-tag{font-size:8pt;font-weight:bold}.resume-date,.resume-muted{color:#454b55}.resume-date{font-size:9pt}.resume-muted{font-style:italic}.resume-inline-link{white-space:nowrap;margin-left:5px}@media print{body{background:white}.resume-document{width:auto;min-height:0;margin:0;padding:0;box-shadow:none}}</style></head><body>${content}</body></html>`;
    if (format === 'pdf') {
      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        setExportStatus('Your browser blocked the PDF window. Allow pop-ups for ResumeForge, then click Make resume again.');
        return;
      }
      printWindow.document.write(printable);
      printWindow.document.close();
      setExportStatus('In the print window, choose “Save as PDF” to download your resume.');
      window.setTimeout(() => {
        if (!printWindow.closed) {
          printWindow.focus();
          printWindow.print();
        }
      }, 400);
    } else {
      const blob = new Blob(['\ufeff', printable], { type: 'application/msword' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${name.replace(/[^a-z0-9-_ ]/gi, '').trim() || 'resume'}.doc`;
      link.click();
      URL.revokeObjectURL(url);
    }
  }

  const enabled = sectionDefinitions.filter(section => openSections.includes(section.id));
  const titleFields: Record<string, string> = {
    education: 'Degree', certificates: 'Certificate name', projects: 'Project title',
    experience: 'Job title / Role', achievements: 'Achievement title', publications: 'Title',
    research: 'Research title', volunteer: 'Role', extracurricular: 'Activity', awards: 'Award title',
    languages: 'Language', leadership: 'Role', custom: 'Entry title',
  };
  const contactItems = [
    data.personal['Phone number'] && { label: data.personal['Phone number'], href: `tel:${data.personal['Phone number']}` },
    data.personal.Email && { label: data.personal.Email, href: `mailto:${data.personal.Email}` },
    data.personal['Portfolio URL'] && { label: 'Portfolio', href: data.personal['Portfolio URL'] },
    data.personal['GitHub URL'] && { label: 'GitHub', href: data.personal['GitHub URL'] },
    data.personal['LinkedIn URL'] && { label: 'LinkedIn', href: data.personal['LinkedIn URL'] },
    data.personal['Personal website'] && { label: 'Website', href: data.personal['Personal website'] },
    data.personal['Location (City, Country)'] && { label: data.personal['Location (City, Country)'] },
  ].filter(Boolean) as { label: string; href?: string }[];

  return <main className="builder builder-wide">
    <a href="/">← ResumeForge</a>
    <div className="step-label">{step === 'edit' ? 'STEP 1 OF 2 · BUILD YOUR RESUME' : 'STEP 2 OF 2 · REVIEW YOUR RESUME'}</div>
    {step === 'edit' ? <>
      <h1>Resume information</h1>
      <p>Add the sections you need. You can add multiple entries, then review everything before exporting.</p>
      <section className="import-panel"><div><strong>Have an existing resume?</strong><p>Upload a PDF or Word DOCX. We’ll extract details into this form for you to review.</p></div><label className="import-button" htmlFor="resume-upload">{isImporting ? 'Importing…' : 'Import existing resume'}</label><input id="resume-upload" className="file-input" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" disabled={isImporting} onChange={event => { void importResume(event.target.files?.[0]); event.currentTarget.value = ''; }}/>{importStatus && <p className="import-status" role="status">{importStatus}</p>}</section>
      <section className="form-section"><h2>Personal information</h2><div className="field-grid">{personalFields.map(field => <label key={field}>{field}<input value={data.personal[field] ?? ''} onChange={event => updatePersonal(field, event.target.value)} placeholder={field}/></label>)}</div></section>
      <section className="form-section"><h2>About me / Professional summary</h2><label>Professional introduction<textarea value={data.sections.about?.[0]?.['Professional introduction'] ?? ''} onChange={event => { const about = { ...(data.sections.about?.[0] ?? {}), 'Professional introduction': event.target.value }; updateEntries('about', [about]); }} placeholder="Write your professional introduction..." /></label></section>
      {enabled.map(section => {
        const entries = data.sections[section.id] ?? [];
        return <section className="form-section" key={section.id}><div className="section-heading"><h2>{section.title}</h2><button type="button" className="add-button" onClick={() => updateEntries(section.id, [...entries, {}])}>＋ Add {section.id === 'custom' ? 'entry' : 'item'}</button></div>
          {entries.length === 0 && <p className="muted">No entries yet. Add one when you’re ready.</p>}
          {entries.map((entry, index) => <article className="entry-card" key={`${section.id}-${index}`}><div className="entry-top"><strong>{section.title} {index + 1}</strong><div className="entry-actions"><button type="button" aria-label="Move up" disabled={index === 0} onClick={() => { const next = [...entries]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; updateEntries(section.id, next); }}>↑</button><button type="button" aria-label="Move down" disabled={index === entries.length - 1} onClick={() => { const next = [...entries]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; updateEntries(section.id, next); }}>↓</button><button type="button" className="remove-button" onClick={() => updateEntries(section.id, entries.filter((_, i) => i !== index))}>Delete</button></div></div>
            <div className="field-grid">{section.fields.map(field => <label key={field}>{field}{/description|responsibilities|coursework|technologies|skills used|achievements/i.test(field) ? <textarea value={entry[field] ?? ''} onChange={event => { const next = [...entries]; next[index] = { ...entry, [field]: event.target.value }; updateEntries(section.id, next); }} placeholder={field}/> : <input value={entry[field] ?? ''} onChange={event => { const next = [...entries]; next[index] = { ...entry, [field]: event.target.value }; updateEntries(section.id, next); }} placeholder={field}/>}</label>)}</div>
            {section.id === 'certificates' && entry['Certificate URL'] && <a className="certificate-link" href={entry['Certificate URL']} target="_blank" rel="noreferrer">View certificate ↗</a>}
          </article>)}
        </section>;
      })}
      <section className="form-section optional-section"><h2>Add an optional section</h2><p className="muted">Choose additional sections to include in your resume.</p><div className="optional-list">{sectionDefinitions.filter(section => !openSections.includes(section.id)).map(section => <button type="button" key={section.id} className="add-button" onClick={() => setOpenSections(current => [...current, section.id])}>＋ {section.title}</button>)}</div></section>
      <div className="footer-actions"><span>{saveStatus || 'Save your draft and continue to review.'}</span><button type="button" className="primary-button" onClick={saveDraft}>Save and review →</button></div>
    </> : <>
      <h1>Review your resume</h1><p>Check your information below. Choose Edit to make changes, or select an export format.</p>
      <div id="resume-document" className="resume-document">
        <header className="resume-header"><h1>{data.personal['Full name'] || 'Your name'}</h1><p className="contact-line">{contactItems.length ? contactItems.map((item, index) => <span key={`${item.label}-${index}`}>{index > 0 && ' | '}{item.href ? <a href={item.href}>{item.label}</a> : item.label}</span>) : 'Your contact information'}</p></header>
        {(data.sections.about?.[0] || data.summary) && <section className="resume-section"><h2>ABOUT ME</h2><p>{data.sections.about?.[0]?.['Professional introduction'] || data.sections.about?.[0]?.['Short professional summary'] || data.summary}</p>{data.sections.about?.[0]?.['Career objective'] && <p>{data.sections.about[0]['Career objective']}</p>}</section>}
        {enabled.map(section => {
          const entries = data.sections[section.id] ?? [];
          if (!entries.length) return null;
          const primary = titleFields[section.id];
          return <section className="resume-section" key={section.id}><h2>{section.title.toUpperCase()}</h2>{entries.map((entry, index) => <article className="resume-entry" key={index}>
            {section.id === 'education' ? <>
              <div className="resume-line"><strong className="resume-entry-title">{[entry.Degree, entry.Qualification].filter(Boolean).join(' ') || 'Education'}</strong><span className="resume-meta"><span className="resume-date">{[entry['Start date'], entry['End date / Expected graduation']].filter(Boolean).join(' – ')}</span></span></div>
              {(entry['University / Institute name'] || entry.Location) && <p className="resume-muted">{[entry['University / Institute name'], entry.Location].filter(Boolean).join(', ')}</p>}
              {entry['CGPA / Percentage'] && <p><strong>CGPA / Percentage:</strong> {entry['CGPA / Percentage']}</p>}
              {entry.Description && <p>{entry.Description}</p>}
            </> : section.id === 'certificates' ? <p className="resume-inline-row"><strong className="resume-entry-title">{entry['Certificate name'] || 'Certificate'}</strong>{entry['Issuing organisation'] && <span className="resume-muted"> — {entry['Issuing organisation']}</span>}{entry['Certificate URL'] && <a className="resume-inline-link" href={entry['Certificate URL']}>View certificate</a>}</p>
            : section.id === 'projects' ? <>
              <div className="resume-line"><strong className="resume-entry-title">{entry['Project title'] || 'Project'}</strong><span className="resume-meta">{entry['Project category'] && <span className="resume-tag">{entry['Project category']}</span>}<span className="resume-date">{[entry['Project start date'], entry['Project end date']].filter(Boolean).join(' – ')}</span></span></div>
              <p>{entry['Project description']}{entry['Technologies used'] && ` ${entry['Technologies used']}`}{entry['Demo video link'] && <a className="resume-inline-link" href={entry['Demo video link']}>Watch video</a>}{entry['GitHub repository link'] && <a className="resume-inline-link" href={entry['GitHub repository link']}>GitHub project</a>}{entry['Live deployment link'] && <a className="resume-inline-link" href={entry['Live deployment link']}>Live demo</a>}{entry['Project documentation link'] && <a className="resume-inline-link" href={entry['Project documentation link']}>Documentation</a>}</p>
            </> : section.id === 'experience' ? <>
              <div className="resume-line"><strong className="resume-entry-title">{entry['Job title / Role'] || 'Experience'}</strong><span className="resume-meta"><span className="resume-date">{[entry['Start date'], entry['End date']].filter(Boolean).join(' – ')}</span></span></div>
              {(entry['Organisation name'] || entry['Employment type']) && <p className="resume-muted">{[entry['Organisation name'], entry['Employment type']].filter(Boolean).join(' — ')}{!entry.Responsibilities && entry['Internship certificate link'] && <a className="resume-inline-link" href={entry['Internship certificate link']}>Certificate</a>}</p>}
              {entry.Responsibilities && <p>{entry.Responsibilities}{entry['Internship certificate link'] && <a className="resume-inline-link" href={entry['Internship certificate link']}>Certificate</a>}</p>}
              {!entry.Responsibilities && !entry['Organisation name'] && !entry['Employment type'] && entry['Internship certificate link'] && <p className="resume-inline-row"><a className="resume-inline-link" href={entry['Internship certificate link']}>Certificate</a></p>}
              {section.fields.filter(field => ['Skills used', 'Achievements'].includes(field) && entry[field]?.trim()).map(field => <p key={field}><strong>{field}:</strong> {entry[field]}</p>)}
            </> : section.id === 'skills' ? section.fields.filter(field => entry[field]?.trim()).map(field => <p key={field}><strong>{field}:</strong> {entry[field]}</p>) : <>
              <div className="resume-line"><strong className="resume-entry-title">{entry[primary] || Object.values(entry).find(Boolean) || section.title}</strong><span className="resume-meta">{(entry['Project category'] || entry['Employment type']) && <span className="resume-tag">{entry['Project category'] || entry['Employment type']}</span>}<span className="resume-date">{[entry['Start date'], entry['End date'] || entry['End date / Expected graduation']].filter(Boolean).join(' – ')}</span></span></div>
              {section.fields.filter(field => field !== primary && !['Project category', 'Employment type', 'Start date', 'End date', 'End date / Expected graduation'].includes(field) && entry[field]?.trim()).map(field => <p key={field}><strong>{field}:</strong> {entry[field]}</p>)}
            </>}
          </article>)}</section>;
        })}
      </div>
      <div className="footer-actions review-actions"><button type="button" className="secondary-button" onClick={() => { setStep('edit'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>← Edit details</button><div className="export-controls"><label htmlFor="export-format">Format</label><select id="export-format" value={format} onChange={event => { setFormat(event.target.value); setExportStatus(''); }}><option value="pdf">PDF</option><option value="word">Word (.doc)</option></select><button type="button" className="primary-button" onClick={exportResume}>Make resume ↓</button></div>{exportStatus && <span className="export-status" role="status">{exportStatus}</span>}</div>
    </>}
  </main>;
}
