import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { FiArrowRight, FiCheck, FiChevronDown, FiShield } from 'react-icons/fi';

const SAMPLE_WORKBENCH = {
  topic: 'Quantitative Aptitude: Percentages',
  prompt: 'An engineering textbook price rises by 20%, then drops by 15% during semester clearance. What is the net percentage change?',
  options: [
    { key: 'A', label: '2% net increase', correct: true },
    { key: 'B', label: '2% net decrease', correct: false },
    { key: 'C', label: '5% net increase', correct: false },
    { key: 'D', label: 'No net change', correct: false },
  ],
  explanation: '100 × 1.20 = 120, followed by 120 × 0.85 = 102. Net result is a 2% increase.',
};

const LandingPage = () => {
  const [activeFaq, setActiveFaq] = useState(0);
  const [samplePick, setSamplePick] = useState(null);
  const location = useLocation();

  useEffect(() => {
    if (location.hash) {
      setTimeout(() => {
        const id = location.hash.replace('#', '');
        const element = document.getElementById(id);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth' });
        }
      }, 100);
    }
  }, [location]);

  const domains = [
    {
      name: 'Quantitative Aptitude',
      topics: 'Percentages, probability, ratios, profit and loss, time and work',
      mode: 'Exams and practice',
      questions: '2,694 questions',
    },
    {
      name: 'Logical Reasoning',
      topics: 'Number series, syllogisms, blood relations, directional deduction',
      mode: 'Exams and practice',
      questions: '884 questions',
    },
    {
      name: 'Verbal Ability',
      topics: 'Grammar accuracy, cloze completion, shared reading comprehension',
      mode: 'Exams and practice',
      questions: '500 questions',
    },
    {
      name: 'Data Interpretation',
      topics: 'Tabular datasets, bar graphs, pie distributions, tolerance scoring',
      mode: 'Exams and practice',
      questions: '500 questions',
    },
    {
      name: 'Puzzle Solving',
      topics: 'Circular seating, floor arrangements, multi-clue constraint sets',
      mode: 'Practice only',
      questions: '10 guided sets',
    },
  ];

  const faqs = [
    {
      question: 'Who can register and take assessments on AptiNexus?',
      answer: 'Students register with their @sairamtap.edu.in address and access assigned department tests right away. Faculty, HODs, and Admins sign in to author exams, inspect analytics, and review completion ledgers.',
    },
    {
      question: 'How does 3-Set Question Paper assignment work?',
      answer: 'Faculty curate Sets A, B, and C from department question banks or use the automatic 15-question-per-set generator. Each student receives one deterministic set in shuffled order.',
    },
    {
      question: 'How are answer keys protected during live testing?',
      answer: 'Correct answers and explanations remain isolated on the FastAPI SQLite server during every exam session and are delivered only when post-exam review is authorized by faculty.',
    },
    {
      question: 'Does the platform work on a department lab network without internet quotas?',
      answer: 'Yes. Authentication, question banks, proctoring logs, and grading run locally on SQLite inside the department backend without external cloud read limits.',
    },
  ];

  const pickedOption = SAMPLE_WORKBENCH.options.find((o) => o.key === samplePick);

  return (
    <div className="min-h-screen bg-background text-slate-900 flex flex-col">
      <Navbar />

      {/* Settled Stage Hero: copy left, live interactive question workbench right */}
      <section className="bg-background border-b border-slate-200 py-14 lg:py-20">
        <div className="container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy Block */}
            <div className="lg:col-span-5 space-y-6 text-left">
              <h1 className="display-hero font-manrope font-semibold text-slate-900">
                Aptitude testing built for department teams.
              </h1>

              <p className="lead text-slate-600">
                Faculty assign timed three-set exams while students drill curated banks and review verified scorecards.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link to="/register" className="key key--primary key--lg">
                  <span>Create account</span>
                  <FiArrowRight aria-hidden="true" className="w-4 h-4" />
                </Link>
                <Link to="/login" className="key key--lg">
                  <span>Sign in</span>
                </Link>
              </div>
            </div>

            {/* Right Interactive Product Workbench Slot */}
            <div className="lg:col-span-7" data-slot="hero" data-kind="product" data-alt="Interactive sample aptitude question workbench">
              <div className="cut p-6 sm:p-8 text-left space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200">
                  <span className="text-sm font-semibold text-slate-900">
                    {SAMPLE_WORKBENCH.topic}
                  </span>
                  <span className="font-mono text-xs text-slate-500 num">
                    Set B, +4 / -1 marking
                  </span>
                </div>

                <p className="text-base font-medium text-slate-900 leading-relaxed">
                  {SAMPLE_WORKBENCH.prompt}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Sample aptitude options">
                  {SAMPLE_WORKBENCH.options.map((opt) => {
                    const selected = samplePick === opt.key;
                    const showOutcome = Boolean(pickedOption);
                    const isRight = opt.correct;

                    let stateClass = 'bg-background border-slate-200 text-slate-800 hover:bg-slate-50';
                    if (selected && showOutcome && isRight) {
                      stateClass = 'bg-primary text-white border-primary';
                    } else if (selected && showOutcome && !isRight) {
                      stateClass = 'bg-slate-100 text-slate-900 border-danger';
                    }

                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setSamplePick(opt.key)}
                        className={`p-3.5 rounded-md border text-left text-sm font-medium flex items-center justify-between transition-colors cursor-pointer ${stateClass}`}
                      >
                        <span className="flex items-center space-x-2.5">
                          <span className={`font-mono text-xs font-semibold ${selected && isRight ? 'text-white' : 'text-slate-500'}`}>
                            {opt.key}
                          </span>
                          <span>{opt.label}</span>
                        </span>
                        {selected && isRight && <FiCheck aria-hidden="true" className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
                  {pickedOption ? (
                    <span className={pickedOption.correct ? 'text-success font-medium' : 'text-danger font-medium'}>
                      {pickedOption.correct ? 'Correct: ' : 'Try Option A: '}
                      {SAMPLE_WORKBENCH.explanation}
                    </span>
                  ) : (
                    <span>Select an option above to preview instant answer verification.</span>
                  )}
                  <span className="flex items-center space-x-1.5 text-slate-500 shrink-0">
                    <FiShield aria-hidden="true" className="w-3.5 h-3.5 text-primary" />
                    <span>Fullscreen proctoring enabled in live exams</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Ruled Syllabus Index */}
      <section id="domains" className="bg-background py-20 lg:py-24 border-b border-slate-200">
        <div className="container space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end text-left">
            <div className="lg:col-span-6">
              <h2 className="display-section font-manrope font-semibold text-slate-900">
                Five structured aptitude domains
              </h2>
            </div>
            <div className="lg:col-span-6">
              <p className="lead text-slate-600">
                Four examination categories feed formal tests and rankings, while Puzzle Solving stays isolated in the student practice arena.
              </p>
            </div>
          </div>

          <div className="border-t border-slate-900">
            <div className="hidden md:grid grid-cols-12 gap-4 py-3 text-sm font-medium text-slate-500 text-left">
              <div className="col-span-3">Domain</div>
              <div className="col-span-5">Topic scope</div>
              <div className="col-span-2">Access mode</div>
              <div className="col-span-2 text-right">Seeded bank</div>
            </div>

            {domains.map((row) => (
              <div
                key={row.name}
                className="rule-row grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 py-5 text-left items-center"
              >
              <div className="md:col-span-3 font-manrope font-semibold text-base text-slate-900">
                {row.name}
              </div>
                <div className="md:col-span-5 text-sm text-slate-600">
                  {row.topics}
                </div>
                <div className="md:col-span-2 text-sm font-medium text-slate-800">
                  {row.mode}
                </div>
                <div className="md:col-span-2 text-sm font-mono text-slate-600 md:text-right num">
                  {row.questions}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: Cobalt Graphite Contrast Band — Assessment Execution Engine */}
      <section className="graphite py-20 lg:py-24">
        <div className="container space-y-12 text-left">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-7">
              <h2 className="display-section font-manrope font-semibold text-white">
                Server-authoritative grading from start to scorecard
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-base text-slate-300 leading-relaxed">
                Every student session is timed, logged, and graded against protected answer keys on the SQLite FastAPI backend.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 border-t border-slate-700 pt-8 gap-8">
            <div className="space-y-3">
              <span className="font-mono text-xs text-primary-light">POST /api/exams/start</span>
              <h3 className="text-xl font-semibold text-white">Deterministic Set Assignment</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Computes Set A, B, or C deterministically per student ID, strips correct answers, and locks server deadline timestamps.
              </p>
            </div>

            <div className="space-y-3">
              <span className="font-mono text-xs text-primary-light">PUT /api/exams/session</span>
              <h3 className="text-xl font-semibold text-white">Fullscreen and Tab Auditing</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Syncs responses continuously and enforces department violation policies across fullscreen exits and window switches.
              </p>
            </div>

            <div className="space-y-3">
              <span className="font-mono text-xs text-primary-light">POST /api/exams/submit</span>
              <h3 className="text-xl font-semibold text-white">Protected Key Evaluation</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Grades single MCQ, multi-select, fill-in-blank, and numerical tolerance questions server-side and opens solution review.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Two-Column Role Workflow Matrix */}
      <section id="workflow" className="bg-slate-50 py-20 lg:py-24 border-b border-slate-200">
        <div className="container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 text-left">
            <div className="lg:col-span-6 space-y-6">
              <h2 className="text-xl font-semibold text-slate-900">Student workflow</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                One workspace covering assigned department tests, self-paced topic drills, bookmarks, rankings, and earned certificates.
              </p>
              <dl className="divide-y divide-slate-200 border-y border-slate-200 text-sm">
                <div className="py-3.5 grid grid-cols-12 gap-3">
                  <dt className="col-span-4 font-semibold text-slate-900">Assigned tests</dt>
                  <dd className="col-span-8 text-slate-600">Attend live tests within scheduled windows with resume recovery.</dd>
                </div>
                <div className="py-3.5 grid grid-cols-12 gap-3">
                  <dt className="col-span-4 font-semibold text-slate-900">Practice arena</dt>
                  <dd className="col-span-8 text-slate-600">Filter by category, topic, subtopic, or difficulty with instant explanations.</dd>
                </div>
                <div className="py-3.5 grid grid-cols-12 gap-3">
                  <dt className="col-span-4 font-semibold text-slate-900">Scorecard review</dt>
                  <dd className="col-span-8 text-slate-600">Inspect accuracy charts, difficulty metrics, and step-by-step solutions.</dd>
                </div>
              </dl>
            </div>

            <div className="lg:col-span-6 space-y-6">
              <h2 className="text-xl font-semibold text-slate-900">Faculty and HOD workflow</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Manage department question banks, generate balanced three-set papers, monitor proctoring alerts, and export batch results.
              </p>
              <dl className="divide-y divide-slate-200 border-y border-slate-200 text-sm">
                <div className="py-3.5 grid grid-cols-12 gap-3">
                  <dt className="col-span-4 font-semibold text-slate-900">Question manager</dt>
                  <dd className="col-span-8 text-slate-600">Create individual items, bulk JSON banks, or shared DI tables and passages.</dd>
                </div>
                <div className="py-3.5 grid grid-cols-12 gap-3">
                  <dt className="col-span-4 font-semibold text-slate-900">Blueprint builder</dt>
                  <dd className="col-span-8 text-slate-600">Assemble 15-question Sets A, B, and C with validated answer keys.</dd>
                </div>
                <div className="py-3.5 grid grid-cols-12 gap-3">
                  <dt className="col-span-4 font-semibold text-slate-900">Result ledger</dt>
                  <dd className="col-span-8 text-slate-600">Audit attempt accuracy, inspect violation logs, and export CSV reports.</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: FAQ Rows */}
      <section id="faq" className="bg-background py-20 lg:py-24 flex-1">
        <div className="container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start text-left">
            <div className="lg:col-span-4 space-y-3">
              <h2 className="text-xl font-semibold text-slate-900">Common questions</h2>
              <p className="text-sm text-slate-600">
                Operational answers for students and department staff.
              </p>
            </div>

            <div className="lg:col-span-8 border-t border-slate-900 divide-y divide-slate-200 border-b">
              {faqs.map((faq, idx) => (
                <div key={faq.question}>
                  <button
                    type="button"
                    aria-expanded={activeFaq === idx}
                    onClick={() => setActiveFaq(activeFaq === idx ? null : idx)}
                    className="w-full py-5 text-left flex items-center justify-between font-medium text-base text-slate-900 hover:text-primary transition-colors cursor-pointer"
                  >
                    <span>{faq.question}</span>
                    <FiChevronDown
                      aria-hidden="true"
                      className={`w-4 h-4 text-slate-500 transition-transform shrink-0 ml-4 ${
                        activeFaq === idx ? 'rotate-180 text-primary' : ''
                      }`}
                    />
                  </button>
                  {activeFaq === idx && (
                    <p className="pb-5 text-sm text-slate-600 leading-relaxed">
                      {faq.answer}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default LandingPage;
