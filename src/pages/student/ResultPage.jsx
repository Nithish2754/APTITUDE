import React, { useEffect, useState } from 'react';
import { useLocation, useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { firebaseService } from '../../firebase/firebaseService';
import Navbar from '../../components/Navbar';
import Footer from '../../components/Footer';
import { Doughnut, Bar } from 'react-chartjs-2';
import { 
  Chart as ChartJS, ArcElement, Tooltip, Legend, 
  CategoryScale, LinearScale, BarElement, Title 
} from 'chart.js';
import { FiTrendingUp, FiActivity, FiClock, FiCheck, FiX, FiAward, FiArrowLeft, FiAlertTriangle } from 'react-icons/fi';
import { motion } from 'framer-motion';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement, Title);

const ResultPage = () => {
  const { testId } = useParams();
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [attempt, setAttempt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const loadAttempt = async () => {
      setError(null);
      // Check if attempt passed in location state and belongs to current student
      if (location.state?.attempt && location.state.attempt.userId === user.uid) {
        setAttempt(location.state.attempt);
        setLoading(false);
        return;
      }

      // Load the latest attempt for this user and test from Firestore
      try {
        const match = await firebaseService.getAttemptForStudentTest(user.uid, testId);
        if (match) {
          setAttempt(match);
        } else {
          setError('No examination attempt found for this assessment.');
        }
      } catch (err) {
        console.error('Failed to load test attempt:', err);
        setError(err.message || 'Unable to connect to the server to load your result.');
      } finally {
        setLoading(false);
      }
    };
    if (user && testId) {
      loadAttempt();
    }
  }, [testId, user, location.state]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <svg className="animate-spin h-10 w-10 text-primary" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
      </div>
    );
  }

  if (error || !attempt) {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-background text-slate-800">
        <Navbar />
        <main className="flex-1 max-w-lg w-full mx-auto px-4 pt-36 pb-20 text-center space-y-4">
          <FiAlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
          <h2 className="text-lg font-extrabold text-slate-800">Result Unavailable</h2>
          <p className="text-xs text-slate-500">{error || 'No examination attempt found.'}</p>
          <Link to="/student/dashboard" className="inline-block px-5 py-2.5 rounded-xl bg-primary text-white text-xs font-bold">
            Return to Dashboard
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  // Formatting helper
  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}m ${s}s`;
  };

  // --- CHART CONFIGURATIONS ---
  // 1. Doughnut Chart (Correct/Wrong/Skipped)
  const doughnutData = {
    labels: ['Correct', 'Wrong', 'Skipped'],
    datasets: [
      {
        data: [attempt.correctCount, attempt.wrongCount, attempt.skippedCount],
        backgroundColor: ['#10B981', '#EF4444', '#94A3B8'],
        borderWidth: 0,
        hoverOffset: 4
      }
    ]
  };

  // 2. Bar Chart (Topic Performances)
  const topics = Object.keys(attempt.topicPerformance || {});
  const topicScores = Object.values(attempt.topicPerformance || {});

  const topicChartData = {
    labels: topics,
    datasets: [
      {
        label: 'Accuracy Rate (%)',
        data: topicScores,
        backgroundColor: '#2563EB',
        borderRadius: 8,
        barThickness: 24
      }
    ]
  };

  const isTerminated = attempt.status === 'Terminated – Rule Violation';
  const isPass = !isTerminated && (attempt.percentage || 0) >= 60;
  const violationLogs = Array.isArray(attempt.violationLogs) ? attempt.violationLogs : [];

  return (
    <div className="min-h-screen flex flex-col justify-between bg-background text-slate-800 transition-colors duration-300">
      <Navbar />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 pt-32 pb-20 space-y-8">
        
        {/* Back Link */}
        <div className="text-left">
          <Link 
            to="/student/dashboard" 
            className="inline-flex items-center space-x-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors"
          >
            <FiArrowLeft />
            <span>Go to Dashboard</span>
          </Link>
        </div>

        {/* Top Header Card: Summary Pass/Fail/Terminated */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className={`glass p-6 sm:p-8 rounded-3xl border text-left flex flex-col md:flex-row items-center justify-between relative overflow-hidden shadow-premium ${attempt.status === 'Terminated – Rule Violation' ? 'border-rose-500/30 bg-rose-500/10' : isPass ? 'border-emerald-500/20 bg-emerald-500/5' : 'border-rose-500/20 bg-rose-500/5'}`}
        >
          <div className="space-y-3 z-10 text-center md:text-left">
            <div className="flex items-center justify-center md:justify-start space-x-3">
              <span className={`p-2.5 rounded-2xl ${attempt.status === 'Terminated – Rule Violation' ? 'bg-rose-500/20 text-rose-600' : isPass ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'}`}>
                {attempt.status === 'Terminated – Rule Violation' ? <FiAlertTriangle className="w-6.5 h-6.5" /> : <FiAward className="w-6.5 h-6.5" />}
              </span>
              <div>
                <h1 className="text-xl font-extrabold text-slate-800">
                  {attempt.status === 'Terminated – Rule Violation' ? 'Test Terminated – Rule Violation' : 'Assessment Result Summary'}
                </h1>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                  {attempt.testTitle}
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed max-w-md">
              {isTerminated
                ? `${attempt.terminationReason || 'This test session was automatically terminated due to proctoring rule violations.'} The score below reflects answers recorded prior to termination (${attempt.violationsCount || 1} violation(s)).`
                : isPass 
                ? "Excellent job! You have cleared the target baseline percentage. A certificate recommendation will be forwarded to your faculty dashboard." 
                : "You did not clear the target baseline score (60%). Please review the detailed question solutions below and attempt the practice modules again."}
            </p>
          </div>

          <div className="mt-6 md:mt-0 flex flex-col items-center justify-center z-10 px-6 py-4 bg-white border border-slate-200/50 rounded-2xl shadow-sm min-w-44">
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">
              {attempt.status === 'Terminated – Rule Violation' ? 'Final Status' : 'Percentage Score'}
            </p>
            {attempt.status === 'Terminated – Rule Violation' ? (
              <p className="text-sm font-extrabold text-rose-600 uppercase text-center mt-1">
                Terminated
              </p>
            ) : (
              <p className={`text-4xl font-extrabold ${isPass ? 'text-emerald-500' : 'text-rose-500'}`}>{attempt.percentage}%</p>
            )}
            <span className="text-[10px] text-slate-450 font-bold mt-2 uppercase tracking-wide">
              {attempt.score} / {attempt.totalMarks} Marks
            </span>
          </div>
        </motion.div>

        {/* Quick Numbers Metrics Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
          {[
            { label: 'Correct Answers', value: attempt.correctCount, icon: FiCheck, color: 'text-success bg-emerald-500/10' },
            { label: 'Wrong Answers', value: attempt.wrongCount, icon: FiX, color: 'text-danger bg-rose-500/10' },
            { label: 'Time Taken', value: formatTime(attempt.timeTaken), icon: FiClock, color: 'text-blue-500 bg-blue-500/10' },
            { label: 'Accuracy Rate', value: `${attempt.accuracy}%`, icon: FiActivity, color: 'text-cyan-500 bg-cyan-500/10' }
          ].map((metric, idx) => {
            const Icon = metric.icon;
            return (
              <div key={idx} className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium flex items-center space-x-4 text-left">
                <div className={`p-3 rounded-xl shrink-0 ${metric.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider leading-none mb-1.5">
                    {metric.label}
                  </p>
                  <h3 className="text-xl font-extrabold text-slate-800 leading-none">
                    {metric.value}
                  </h3>
                </div>
              </div>
            );
          })}
        </div>

        {/* Analysis Charts Breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          
          {/* Doughnut Chart correct/wrong */}
          <div className="md:col-span-4 glass p-6 rounded-3xl border border-slate-200/50 shadow-premium space-y-6">
            <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider text-left">
              Accuracy Ratio
            </h3>
            <div className="h-52 flex items-center justify-center">
              <Doughnut 
                data={doughnutData} 
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 10 } } } }
                }} 
              />
            </div>
            
            <div className="h-px bg-slate-100 my-4"></div>
            
            <div className="grid grid-cols-3 gap-2 text-center text-xs font-semibold">
              <div className="p-2 rounded-xl bg-emerald-500/5 text-success">
                <p className="text-[10px] text-slate-400 uppercase font-medium">Correct</p>
                <p className="text-sm font-bold mt-1">{attempt.correctCount}</p>
              </div>
              <div className="p-2 rounded-xl bg-rose-500/5 text-danger">
                <p className="text-[10px] text-slate-400 uppercase font-medium">Wrong</p>
                <p className="text-sm font-bold mt-1">{attempt.wrongCount}</p>
              </div>
              <div className="p-2 rounded-xl bg-slate-500/5 text-slate-450">
                <p className="text-[10px] text-slate-400 uppercase font-medium">Skipped</p>
                <p className="text-sm font-bold mt-1">{attempt.skippedCount}</p>
              </div>
            </div>
          </div>

          {/* Bar Chart topic-wise */}
          <div className="md:col-span-8 glass p-6 rounded-3xl border border-slate-200/50 shadow-premium space-y-6 text-left">
            <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">
              Topic-wise Strength Matrix
            </h3>
            
            {topics.length > 0 ? (
              <div className="h-56">
                <Bar 
                  data={topicChartData} 
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: { y: { min: 0, max: 100 } }
                  }} 
                />
              </div>
            ) : (
              <p className="py-20 text-center text-slate-400">No topic performance data found.</p>
            )}

            <div className="h-px bg-slate-100 my-4"></div>

            {/* Difficulty metrics */}
            <div className="space-y-4">
              <h4 className="text-xs font-extrabold text-slate-450 uppercase tracking-wider">Difficulty breakdown</h4>
              <div className="grid grid-cols-3 gap-4">
                {Object.keys(attempt.difficultyPerformance || {}).map(difficulty => {
                  const percent = attempt.difficultyPerformance[difficulty];
                  return (
                    <div key={difficulty} className="p-3 bg-slate-50 border border-slate-150 rounded-2xl flex flex-col justify-between">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">{difficulty}</span>
                      <span className={`text-base font-extrabold mt-1 ${percent >= 70 ? 'text-success' : percent >= 40 ? 'text-amber-500' : 'text-danger'}`}>
                        {percent}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

        </div>

        {/* Termination & Proctoring Audit Details */}
        {(isTerminated || violationLogs.length > 0) && (
          <div className="glass p-6 rounded-3xl border border-rose-200 bg-rose-50/50 text-left space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-rose-700">
                Proctoring & Violation Audit ({attempt.violationsCount || violationLogs.length})
              </h3>
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700">
                {attempt.status}
              </span>
            </div>
            {violationLogs.length > 0 && (
              <ul className="space-y-1.5 text-xs text-rose-800">
                {violationLogs.map((log, i) => (
                  <li key={i} className="flex items-center justify-between bg-white/80 px-3 py-2 rounded-xl border border-rose-100">
                    <span className="font-semibold">{log.details || log.type}</span>
                    <span className="text-[10px] text-slate-500">
                      {log.timestamp ? new Date(log.timestamp).toLocaleTimeString() : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* CTAs */}
        <div className="flex flex-col sm:flex-row justify-center items-center gap-4 pt-6">
          {!isTerminated && (
            <Link 
              to={`/student/test/${testId}/review`} 
              className="w-full sm:w-auto px-8 py-3.5 bg-primary hover:bg-primary-dark text-white font-semibold rounded-xl text-center shadow-premium transition-all"
            >
              Review Step-by-Step Solutions
            </Link>
          )}
          <Link 
            to="/student/dashboard" 
            className="w-full sm:w-auto px-8 py-3.5 border border-slate-200 bg-white text-slate-750 hover:bg-slate-55 font-semibold rounded-xl text-center transition-all"
          >
            Back to Dashboard
          </Link>
        </div>

      </main>

      <Footer />
    </div>
  );
};

export default ResultPage;
