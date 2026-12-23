import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { 
  FiArrowRight, FiBookOpen, FiClock, FiActivity, FiUsers, 
  FiCheckCircle, FiChevronDown, FiTrendingUp, FiCpu 
} from 'react-icons/fi';

const LandingPage = () => {
  const [activeFaq, setActiveFaq] = useState(null);
  const location = useLocation();

  // Handle smooth scrolling for hash links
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

  // Platform Capability Highlights (factual static platform features, not fabricated usage metrics)
  const stats = [
    { value: '5', label: 'Aptitude Domains', icon: FiBookOpen },
    { value: 'Timed', label: 'Proctored Assessments', icon: FiCheckCircle },
    { value: 'Live', label: 'Topic & Accuracy Analytics', icon: FiTrendingUp },
    { value: 'Role-Based', label: 'Department Dashboards', icon: FiUsers }
  ];

  // Features Data
  const features = [
    {
      title: 'Topic-wise Practice',
      description: 'Prepare category by category: Quantitative, Logic, Verbal, Data Interpretation, and Puzzle Solving. Structured for placement readiness.',
      icon: FiBookOpen,
      color: 'bg-blue-500/10 text-primary'
    },
    {
      title: 'Timed Assessments',
      description: 'Acclimate to pressure with countdown test timers, single-question layout focus, auto-save engines, and automatic test submission rules.',
      icon: FiClock,
      color: 'bg-purple-500/10 text-secondary'
    },
    {
      title: 'Detailed Analytical Reports',
      description: 'Analyze accuracy rates, score variations, difficulty level calibrations, and subject strengths utilizing premium interactive Chart.js charts.',
      icon: FiActivity,
      color: 'bg-cyan-500/10 text-accent'
    }
  ];

  // FAQ Data
  const faqs = [
    {
      question: "Is AptiNexus free for students?",
      answer: "Yes. Students can practice aptitude questions, take mock tests, track progress, and view performance analytics free of cost. There are no hidden fees or subscription charges required to access the core features."
    },
    {
      question: "How does the Faculty Dashboard operate?",
      answer: "Faculty members can upload questions, manage question banks, monitor student performance, and analyze results through a centralized dashboard. This empowers educators to create custom assessments tailored to their curriculum and track batch-wide progress effectively."
    },
    {
      question: "Is offline support available?",
      answer: "No. AptiNexus currently requires an internet connection to access tests, dashboards, and analytics. This ensures real-time syncing of your progress and provides the most up-to-date question banks."
    },
    {
      question: "Which aptitude topics are available?",
      answer: "AptiNexus currently provides practice tests for Quantitative Aptitude, Logical Reasoning, Verbal Ability, Data Interpretation, and Puzzle Solving. We are continuously adding more specific categories to cover every aspect of placement preparation."
    },
    {
      question: "Can students track their progress?",
      answer: "Yes. Students can monitor scores, accuracy, solved questions, weak areas, and leaderboard rankings. Detailed graphical insights help identify topics that require more focus and improvement over time."
    },
    {
      question: "Are mock tests timed?",
      answer: "Yes. Every mock test includes a configurable timer to simulate placement examinations. This feature helps students improve their time management skills and get accustomed to test-day pressure."
    },
    {
      question: "Is my performance data secure?",
      answer: "Yes. User authentication and data storage are secured using Firebase Authentication and Cloud Firestore. Your personal information and test scores are strictly protected and only accessible to authorized personnel."
    },
    {
      question: "Which companies' aptitude patterns are covered?",
      answer: "The platform focuses on commonly asked aptitude patterns used by companies such as TCS, Infosys, Accenture, Wipro, Cognizant, Zoho, Capgemini, and other product-based companies. We regularly update our question sets to align with the latest industry recruitment trends."
    }
  ];

  return (
    <div className="min-h-screen bg-background text-slate-800 transition-colors duration-300">
      <Navbar />

      {/* Hero Section */}
      <section className="relative pt-36 pb-24 overflow-hidden grid-pattern">
        {/* Glow meshes */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[500px] h-[500px] bg-primary/5 rounded-full blur-[120px] pointer-events-none"></div>
        <div className="absolute top-1/3 left-1/3 w-[300px] h-[300px] bg-secondary/5 rounded-full blur-[90px] pointer-events-none"></div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            
            {/* Left Hero Text */}
            <div className="lg:col-span-7 space-y-8 text-left">
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
                className="inline-flex items-center space-x-2 px-3 py-1.5 rounded-full bg-primary/5 border border-primary/20"
              >
                <FiCpu className="w-4 h-4 text-primary" />
                <span className="text-xs font-semibold text-primary uppercase tracking-wider">
                  Next-Gen Aptitude Platform
                </span>
              </motion.div>

              <motion.h1 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.15 }}
                className="text-5xl sm:text-6xl font-extrabold font-manrope tracking-tight leading-none"
              >
                Master Aptitude.<br />
                <span className="bg-gradient-to-r from-primary via-secondary to-accent bg-clip-text text-transparent">
                  Measure Progress.
                </span>
              </motion.h1>

              <motion.p 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.3 }}
                className="text-lg sm:text-xl text-slate-500 leading-relaxed font-sans max-w-2xl"
              >
                Prepare smarter with topic-wise aptitude tests, timed assessments, instant explanations, and detailed performance analytics. Built for high-achieving students and modern faculty.
              </motion.p>

              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.45 }}
                className="flex flex-col sm:flex-row items-stretch sm:items-center space-y-4 sm:space-y-0 sm:space-x-4"
              >
                <Link 
                  to="/register" 
                  className="group px-8 py-4 rounded-2xl bg-primary hover:bg-primary-dark text-white font-semibold text-center shadow-premium hover:shadow-glow flex items-center justify-center space-x-2 transition-all duration-300"
                >
                  <span>Start Practice</span>
                  <FiArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </Link>
                <a 
                  href="#features" 
                  className="px-8 py-4 rounded-2xl border border-slate-200 hover:border-primary font-semibold text-center bg-white/50 text-slate-700 hover:text-primary transition-all duration-200"
                >
                  Explore Features
                </a>
              </motion.div>
            </div>

            {/* Right Hero Graphic */}
            <div className="lg:col-span-5 relative flex justify-center items-center">
              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.8, delay: 0.2 }}
                className="relative w-full max-w-md aspect-square bg-gradient-to-br from-primary/10 to-secondary/10 rounded-[40px] flex items-center justify-center border border-white/20 shadow-2xl p-6 overflow-visible"
              >
                {/* Spinning Stopwatch Graphic */}
                <div className="relative w-56 h-56 rounded-full border-4 border-slate-700/80 flex items-center justify-center bg-white shadow-xl overflow-visible">
                  <div className="absolute top-0 w-2.5 h-6 bg-slate-700 -translate-y-6 rounded-t-sm"></div>
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-2 bg-slate-700 -translate-y-7 rounded-sm"></div>
                  
                  {/* Rotating hands */}
                  <motion.div 
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 60, ease: "linear" }}
                    className="absolute w-1 h-24 bg-primary origin-bottom -translate-y-12"
                  ></motion.div>
                  <motion.div 
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 6, ease: "linear" }}
                    className="absolute w-0.5 h-20 bg-secondary origin-bottom -translate-y-10"
                  ></motion.div>
                  
                  {/* Brain checkmark in center */}
                  <div className="absolute w-16 h-16 rounded-full bg-white shadow-md border border-slate-100 flex items-center justify-center">
                    <svg className="w-10 h-10 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" />
                      <path d="m9 12 2 2 4-4" />
                    </svg>
                  </div>
                </div>

                {/* Floating Analytics Card 1 */}
                <motion.div 
                  className="absolute -top-6 -left-6 glass px-4 py-3 rounded-2xl shadow-premium border border-white/20 text-left w-38 animate-float"
                >
                  <div className="flex items-center space-x-2">
                    <div className="p-1.5 rounded-lg bg-success/15 text-success">
                      <FiCheckCircle className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400 font-semibold uppercase">Analytics</p>
                      <p className="text-sm font-bold text-slate-800">Topic Breakdown</p>
                    </div>
                  </div>
                </motion.div>

                {/* Floating Analytics Card 2 */}
                <motion.div 
                  className="absolute -bottom-6 -right-6 glass px-5 py-3.5 rounded-2xl shadow-premium border border-white/20 text-left w-44 animate-float-delayed"
                >
                  <div className="flex items-center space-x-3.5">
                    <div className="p-2 rounded-xl bg-primary/10 text-primary">
                      <FiClock className="w-4.5 h-4.5" />
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400 font-semibold uppercase">Proctoring</p>
                      <p className="text-sm font-bold text-slate-800">Timed Exams</p>
                    </div>
                  </div>
                </motion.div>

                {/* Floating Analytics Card 3 */}
                <motion.div 
                  className="absolute -right-8 top-16 glass px-4 py-3 rounded-2xl shadow-premium border border-white/20 text-left w-36 animate-float"
                >
                  <div className="flex items-center space-x-2.5">
                    <div className="p-1.5 rounded-lg bg-yellow-400/10 text-yellow-500">
                      <FiTrendingUp className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400 font-semibold uppercase">Streaks</p>
                      <p className="text-sm font-bold text-slate-800">Daily Tracking</p>
                    </div>
                  </div>
                </motion.div>

              </motion.div>
            </div>

          </div>
        </div>
      </section>

      {/* Stats Counter Section */}
      <section className="bg-white border-y border-slate-200/50 py-12 relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
            {stats.map((stat, idx) => {
              const StatIcon = stat.icon;
              return (
                <div key={idx} className="flex flex-col items-center justify-center text-center p-4">
                  <div className="p-3.5 rounded-2xl bg-primary/5 text-primary mb-3">
                    <StatIcon className="w-6 h-6" />
                  </div>
                  <h3 className="text-3xl font-extrabold font-manrope text-slate-800 mb-1">{stat.value}</h3>
                  <p className="text-sm text-slate-400 font-medium">{stat.label}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="py-24 bg-white relative z-10 border-b border-slate-200/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div className="space-y-6">
              <h2 className="text-xs uppercase font-extrabold tracking-widest text-primary">About AptiNexus</h2>
              <h3 className="text-4xl font-extrabold font-manrope text-slate-800 leading-tight">
                Empowering Students for Campus Placements
              </h3>
              <p className="text-lg text-slate-500 leading-relaxed">
                AptiNexus was built with a single vision: to bridge the gap between academic learning and industry expectations. We provide a comprehensive platform where students can hone their aptitude skills through structured practice, simulated assessments, and real-time analytics.
              </p>
              <p className="text-lg text-slate-500 leading-relaxed">
                Whether you're preparing for top IT service companies or product-based giants, our curated question banks and timed mock tests ensure you're always exam-ready.
              </p>
            </div>
            <div className="relative">
              <div className="aspect-square md:aspect-[4/3] rounded-3xl bg-slate-100 overflow-hidden shadow-premium">
                <img src="https://images.unsplash.com/photo-1522071820081-009f0129c71c?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80" alt="Students learning" className="w-full h-full object-cover" />
              </div>
              <div className="absolute -bottom-6 -left-6 bg-white p-6 rounded-2xl shadow-xl border border-slate-100 hidden md:block animate-float">
                <div className="flex items-center space-x-4">
                  <div className="p-3 bg-primary/10 text-primary rounded-xl">
                    <FiUsers className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-800">Community Driven</p>
                    <p className="text-xs text-slate-500">Built for students, by educators</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid Section */}
      <section id="features" className="py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
          <h2 className="text-xs uppercase font-extrabold tracking-widest text-primary">Core Modules</h2>
          <h3 className="text-4xl font-extrabold font-manrope text-slate-800 leading-tight">
            Designed for High Performance Learning
          </h3>
          <p className="text-slate-500">
            AptiNexus combines robust database tools and exam engines to simplify test taking and analytical reports.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {features.map((feature, idx) => {
            const FeatureIcon = feature.icon;
            return (
              <div 
                key={idx}
                className="glass p-8 rounded-3xl text-left border border-slate-200/50 shadow-premium hover:shadow-glow transition-all duration-300 relative group overflow-hidden"
              >
                <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-bl-[100px] group-hover:scale-110 transition-transform duration-300"></div>
                <div className={`p-4 rounded-2xl w-14 h-14 flex items-center justify-center mb-6 ${feature.color}`}>
                  <FeatureIcon className="w-7 h-7" />
                </div>
                <h4 className="text-xl font-bold text-slate-800 mb-3 group-hover:text-primary transition-colors">
                  {feature.title}
                </h4>
                <p className="text-slate-500 text-sm leading-relaxed">
                  {feature.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>



      {/* FAQ Section */}
      <section id="faq" className="py-24 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16 space-y-3">
          <h2 className="text-xs uppercase font-extrabold tracking-widest text-primary">Got Questions?</h2>
          <h3 className="text-3xl font-extrabold font-manrope text-slate-800">
            Frequently Asked Questions
          </h3>
        </div>

        <div className="space-y-4">
          {faqs.map((faq, idx) => (
            <div 
              key={idx}
              className="bg-white border border-slate-200/60 rounded-2xl overflow-hidden shadow-premium"
            >
              <button 
                onClick={() => setActiveFaq(activeFaq === idx ? null : idx)}
                className="w-full px-6 py-5 text-left flex items-center justify-between font-bold text-slate-800 hover:bg-slate-50/50 transition-colors"
              >
                <span>{faq.question}</span>
                <FiChevronDown className={`w-5 h-5 text-slate-400 transition-transform duration-250 ${activeFaq === idx ? 'rotate-180 text-primary' : ''}`} />
              </button>

              <AnimatePresence initial={false}>
                {activeFaq === idx && (
                  <motion.div 
                    initial={{ height: 0 }}
                    animate={{ height: "auto" }}
                    exit={{ height: 0 }}
                    transition={{ duration: 0.25, ease: "easeInOut" }}
                    className="overflow-hidden"
                  >
                    <div className="px-6 pb-6 text-sm text-slate-500 border-t border-slate-100 pt-4 leading-relaxed">
                      {faq.answer}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default LandingPage;
