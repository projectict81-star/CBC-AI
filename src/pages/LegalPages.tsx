import { useState } from 'react';
import { ArrowLeft, Mail, ShieldCheck, BookOpen, FileText, AlertCircle } from 'lucide-react';
import { NCDC_REFERENCE_URL } from '../shared/curriculumData';

export type LegalPageKind = 'about' | 'privacy' | 'terms' | 'disclaimer' | 'contact';

const PUBLISHER_EMAIL = 'projectict81@gmail.com';
const LAST_UPDATED = 'January 1, 2027';

export function LegalPages({
  kind,
  onNavigate,
}: {
  kind: LegalPageKind;
  onNavigate: (target: 'home' | 'guides' | LegalPageKind) => void;
}) {
  const [senderName, setSenderName] = useState('');
  const [senderTopic, setSenderTopic] = useState('General Support');
  const [senderMessage, setSenderMessage] = useState('');
  const [submittedNotice, setSubmittedNotice] = useState(false);

  const tabs: Array<{ id: LegalPageKind; label: string }> = [
    { id: 'about', label: 'About Us' },
    { id: 'privacy', label: 'Privacy Policy' },
    { id: 'terms', label: 'Terms of Service' },
    { id: 'disclaimer', label: 'Disclaimer' },
    { id: 'contact', label: 'Contact Us' },
  ];

  function handleContactSubmit(e: React.FormEvent) {
    e.preventDefault();
    const subject = encodeURIComponent(`[Uganda CBC AI] ${senderTopic} — ${senderName || 'Visitor'}`);
    const body = encodeURIComponent(senderMessage || 'Hello Uganda CBC AI team,');
    window.location.href = `mailto:${PUBLISHER_EMAIL}?subject=${subject}&body=${body}`;
    setSubmittedNotice(true);
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0d6a45] dark:text-emerald-400 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Home</span>
        </button>

        <nav aria-label="Information pages" className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onNavigate(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                kind === t.id
                  ? 'bg-[#0b1d36] text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-[#0d6a45]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      <article className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        {kind === 'about' && (
          <>
            <header className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0d6a45] dark:text-emerald-400">
                <BookOpen className="h-4 w-4" />
                <span>About Uganda CBC AI</span>
              </div>
              <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white">
                Helping Ugandan Learners Master the Competence-Based Curriculum
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Independent educational platform · Serving P1–P7, S1–S4, and S5–S6 learners and teachers
              </p>
            </header>

            <section className="space-y-3">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">Our Mission</h2>
              <p>
                Uganda CBC AI is an independent online learning platform designed to make quality study support, step-by-step Mathematics help, subject-specific examination guidance, and classroom lesson planning more accessible to Ugandan students and teachers.
              </p>
              <p>
                Under Uganda’s revised Competence-Based Curriculum (CBC), assessment emphasizes real-life problem solving, practical application, critical thinking, and clear explanation rather than rote memorization. Our tools translate those expectations into guided explanations, everyday Ugandan scenarios, structured practice items, and revision planning.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">What You Can Do Here</h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li><strong>Interactive AI Teacher &amp; Mathematics Tutor:</strong> Step-by-step explanations with Ugandan examples, comprehension checks, and English, Luganda, or Kiswahili language support.</li>
                <li><strong>UNEB Exam Simulator &amp; Answering Coach:</strong> Practice complete scenario-based items with connected subquestions, command-word guidance, and estimated practice feedback.</li>
                <li><strong>Study Guides &amp; Revision Hub:</strong> Free public curriculum guides, flashcards, mistake notebooks, and personalized revision timetables.</li>
                <li><strong>Teacher Resources:</strong> Lesson plan drafts, marking rubrics, schemes of work, and supplementary teacher lesson research tools.</li>
              </ul>
            </section>

            <section className="space-y-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 text-xs">
              <p className="font-semibold text-[#0b1d36] dark:text-white">Independence &amp; Official Sources</p>
              <p>
                Uganda CBC AI is an independent study aid and is <strong>not</strong> owned, operated, or officially endorsed by the National Curriculum Development Centre (NCDC), Uganda National Examinations Board (UNEB), or the Ministry of Education and Sports. Learners and teachers should always verify official syllabuses and examination notices directly at{' '}
                <a href={NCDC_REFERENCE_URL} target="_blank" rel="noopener noreferrer" className="text-[#0d6a45] dark:text-emerald-400 underline">
                  ncdc.go.ug
                </a>{' '}
                and{' '}
                <a href="https://uneb.ac.ug/" target="_blank" rel="noopener noreferrer" className="text-[#0d6a45] dark:text-emerald-400 underline">
                  uneb.ac.ug
                </a>
                .
              </p>
            </section>

            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('guides')}
                className="px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236]"
              >
                Read Free Study Guides
              </button>
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                Contact Our Team
              </button>
            </div>
          </>
        )}

        {kind === 'privacy' && (
          <>
            <header className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0d6a45] dark:text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
                <span>Privacy Policy</span>
              </div>
              <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white">
                Privacy Policy — Uganda CBC AI
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">Last updated: {LAST_UPDATED}</p>
            </header>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">1. Information We Collect</h2>
              <p>
                You can browse public pages, study guides, and informational resources without creating an account. If you choose to sign in with Google (powered by Firebase Authentication), we store your basic profile details (display name, email address stored privately, selected class level, preferred language, and role) along with the learning records you create (saved tutor sessions, exam attempts, flashcards, mistake notebook items, and study preferences).
              </p>
              <p>
                We also store limited local preferences in your browser’s <code>localStorage</code>, such as theme preference (light/dark), cookie-notice dismissal, offline study drafts, and cached public curriculum guides so the platform works smoothly on slower connections.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">2. How We Use Information</h2>
              <ul className="list-disc pl-5 space-y-1">
                <li>To authenticate your account and sync your saved progress, notes, and revision history securely.</li>
                <li>To tailor AI tutoring explanations and practice examination items to your class level and areas needing practice.</li>
                <li>To maintain platform reliability, prevent abuse, and respond to support inquiries.</li>
                <li>We do <strong>not</strong> sell your personal information to third parties.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">3. Cookies &amp; Third-Party Advertising (Google AdSense)</h2>
              <p>
                Third-party vendors, including Google, may use cookies to serve advertisements based on a user’s prior visits to this website or other websites on the internet. Google’s use of advertising cookies enables it and its partners to serve ads to visitors based on their visits to this site and/or other sites on the Internet.
              </p>
              <p>
                Users may opt out of personalized advertising by visiting{' '}
                <a
                  href="https://www.google.com/settings/ads"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#0d6a45] dark:text-emerald-400 underline"
                >
                  Google Ads Settings
                </a>
                . Alternatively, you can opt out of a third-party vendor’s use of cookies for personalized advertising by visiting{' '}
                <a
                  href="https://www.aboutads.info/choices/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#0d6a45] dark:text-emerald-400 underline"
                >
                  www.aboutads.info/choices
                </a>
                .
              </p>
              <p>
                You can also manage or clear cookies directly in your browser settings at any time. Disabling essential browser storage may prevent offline draft auto-save or sign-in sessions from working correctly.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">4. AI Processing &amp; External Links</h2>
              <p>
                When signed-in users submit questions, notes, or uploaded homework photos to AI-powered features, those inputs are processed securely via our server to generate educational responses. Please avoid submitting sensitive personal identification numbers, passwords, or confidential private records in chat prompts.
              </p>
              <p>
                Our site links to external official educational portals (such as <code>ncdc.go.ug</code>, <code>uneb.ac.ug</code>, and <code>education.go.ug</code>) and teacher-submitted reference URLs. We are not responsible for the privacy practices of external websites.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">5. Student Safety &amp; Children’s Privacy</h2>
              <p>
                Uganda CBC AI is intended for educational use by students, parents, and teachers. Younger learners should use Google Sign-In only with parent, guardian, or school supervision. We do not knowingly collect unnecessary personal information beyond what is required to save study progress.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">6. Data Retention, Deletion &amp; Contact</h2>
              <p>
                You may delete individual saved tutor sessions, mistakes, or flashcards inside the application. To request deletion of your entire account or ask a privacy question, email{' '}
                <a href={`mailto:${PUBLISHER_EMAIL}`} className="text-[#0d6a45] dark:text-emerald-400 underline font-medium">
                  {PUBLISHER_EMAIL}
                </a>
                .
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                We may update this Privacy Policy as features or advertising partners change. Updates will always be posted on this page with a revised date.
              </p>
            </section>
          </>
        )}

        {kind === 'terms' && (
          <>
            <header className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0d6a45] dark:text-emerald-400">
                <FileText className="h-4 w-4" />
                <span>Terms of Service</span>
              </div>
              <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white">
                Terms of Service — Uganda CBC AI
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">Last updated: {LAST_UPDATED}</p>
            </header>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">1. Acceptance of Terms</h2>
              <p>
                By accessing or using Uganda CBC AI, you agree to these Terms of Service and our Privacy Policy. If you do not agree, please discontinue use of the site.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">2. Educational Purpose &amp; Academic Integrity</h2>
              <p>
                Uganda CBC AI is built strictly as a learning aid to explain concepts, practice problem-solving, and support classroom preparation. Users must not use the platform to cheat on live examinations or present AI-generated drafts verbatim as original assessed coursework.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">3. AI-Generated Practice Content &amp; Estimated Scores</h2>
              <p>
                Exam papers generated in the Exam Simulator, model answers, tutoring explanations, and marking feedback are AI-generated practice resources. Estimated scores shown on this platform are <strong>not</strong> official UNEB grades or statutory NCDC assessments. Always cross-check critical calculations, quotations, and syllabus outcomes with a qualified teacher or official textbook.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">4. User Accounts &amp; Acceptable Use</h2>
              <ul className="list-disc pl-5 space-y-1">
                <li>You are responsible for maintaining the security of your Google account used to sign in.</li>
                <li>Do not upload harmful, unlawful, infringing, or abusive content or attempt to bypass access controls or rate limits.</li>
                <li>Teachers and administrators submitting third-party educational links confirm they have the right to summarize or share supplementary study notes for educational use.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">5. Intellectual Property &amp; Third-Party Credits</h2>
              <p>
                The Uganda CBC AI interface, branding, and original guide content belong to the platform operators. Official syllabus titles and public educational portals remain the property of their respective Ugandan institutions (NCDC, UNEB, Ministry of Education and Sports).
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-[#0b1d36] dark:text-white">6. Availability &amp; Limitation of Liability</h2>
              <p>
                The platform is provided “as is” without warranties of uninterrupted availability or error-free output. To the maximum extent permitted by law, Uganda CBC AI is not liable for examination outcomes, academic decisions, or indirect damages arising from reliance on AI-generated explanations.
              </p>
            </section>
          </>
        )}

        {kind === 'disclaimer' && (
          <>
            <header className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0d6a45] dark:text-emerald-400">
                <AlertCircle className="h-4 w-4" />
                <span>Educational Disclaimer</span>
              </div>
              <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white">
                Educational &amp; Assessment Disclaimer
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">Last updated: {LAST_UPDATED}</p>
            </header>

            <section className="space-y-3">
              <p>
                <strong>No Official Affiliation:</strong> Uganda CBC AI is an independent educational technology project developed to help Ugandan learners and educators. It is <strong>not</strong> affiliated with, funded by, or officially endorsed by NCDC, UNEB, or the Ministry of Education and Sports.
              </p>
              <p>
                <strong>Practice Exams &amp; Scores:</strong> Any examination items labelled as practice or AI-generated are original educational exercises created to mirror competence-based structures. Any awarded score is an <strong>estimated AI-generated mark</strong> for self-study feedback—never an official UNEB mark or final academic grade.
              </p>
              <p>
                <strong>Supplementary Teacher Resources:</strong> Teacher-submitted video summaries and web notes are clearly labelled as supplementary guidance and do not replace official statutory NCDC syllabuses or approved textbooks.
              </p>
              <p>
                <strong>Verify Critical Facts:</strong> Although our system encourages careful verification and source transparency, AI models can occasionally make mistakes. Always confirm syllabus wording, scientific constants, dates, biblical/scriptural references, and examination instructions with your subject teacher and official sources at{' '}
                <a href={NCDC_REFERENCE_URL} target="_blank" rel="noopener noreferrer" className="text-[#0d6a45] dark:text-emerald-400 underline">
                  ncdc.go.ug
                </a>{' '}
                and{' '}
                <a href="https://uneb.ac.ug/" target="_blank" rel="noopener noreferrer" className="text-[#0d6a45] dark:text-emerald-400 underline">
                  uneb.ac.ug
                </a>
                .
              </p>
            </section>
          </>
        )}

        {kind === 'contact' && (
          <>
            <header className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0d6a45] dark:text-emerald-400">
                <Mail className="h-4 w-4" />
                <span>Contact Us</span>
              </div>
              <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white">
                Contact the Uganda CBC AI Team
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Feedback, curriculum corrections, privacy inquiries, or school partnerships
              </p>
            </header>

            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-semibold text-[#0b1d36] dark:text-white">Direct Email</p>
                <a
                  href={`mailto:${PUBLISHER_EMAIL}`}
                  className="text-[#0d6a45] dark:text-emerald-400 font-medium hover:underline"
                >
                  {PUBLISHER_EMAIL}
                </a>
              </div>
              <span className="text-slate-500 dark:text-slate-400">
                Typical response time: 1–3 working days
              </span>
            </div>

            <form onSubmit={handleContactSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Your Name</span>
                  <input
                    type="text"
                    required
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder="e.g., Sarah Namukasa"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Inquiry Topic</span>
                  <select
                    value={senderTopic}
                    onChange={(e) => setSenderTopic(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="General Support">General Support</option>
                    <option value="Academic / Curriculum Correction">Academic / Curriculum Correction</option>
                    <option value="School or Teacher Partnership">School or Teacher Partnership</option>
                    <option value="Privacy / Account Deletion Request">Privacy / Account Deletion Request</option>
                    <option value="Advertising Inquiry">Advertising Inquiry</option>
                  </select>
                </label>
              </div>
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Message</span>
                <textarea
                  rows={5}
                  required
                  value={senderMessage}
                  onChange={(e) => setSenderMessage(e.target.value)}
                  placeholder="Share your question, subject feedback, or privacy request..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </label>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] text-white text-sm font-semibold"
              >
                <Mail className="h-4 w-4" />
                <span>Compose Email to Support</span>
              </button>
              {submittedNotice && (
                <p className="text-xs text-emerald-700 dark:text-emerald-400">
                  Your email app should now open with your message pre-filled. You can also write directly to {PUBLISHER_EMAIL}.
                </p>
              )}
            </form>
          </>
        )}
      </article>
    </div>
  );
}
