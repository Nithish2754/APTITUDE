import React, { useEffect, useState } from 'react';
import { useLocation, useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { firebaseService } from '../../firebase/firebaseService';
import Navbar from '../../components/Navbar';
import Footer from '../../components/Footer';
import { FiArrowLeft, FiCheck, FiX, FiInfo, FiClock, FiBookmark } from 'react-icons/fi';
import { motion } from 'framer-motion';
import QuestionContextPanel from '../../components/QuestionContextPanel';

const QuestionReview = () => {
  const { testId } = useParams();
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [attempt, setAttempt] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [questionGroups, setQuestionGroups] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all'); // all, correct, wrong, skipped

  useEffect(() => {
    const loadReviewData = async () => {
      setError(null);
      try {
        const reviewData = await firebaseService.getPostExamReview(testId);
        if (!reviewData?.attempt) {
          setError('No examination attempt found for this test.');
          setLoading(false);
          return;
        }
        setAttempt(reviewData.attempt);
        setQuestions(reviewData.questions || []);
        setQuestionGroups(reviewData.questionGroups || {});
      } catch (err) {
        console.error('Failed to load review questions:', err);
        setError(err.message || 'Unable to load review data from Firestore.');
      } finally {
        setLoading(false);
      }
    };
    if (user && testId) {
      loadReviewData();
    }
  }, [testId, user]);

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
          <h2 className="text-lg font-extrabold text-slate-800">Review Unavailable</h2>
          <p className="text-xs text-slate-500">{error || 'No examination attempt found.'}</p>
          <Link to="/student/dashboard" className="inline-block px-5 py-2.5 rounded-xl bg-primary text-white text-xs font-bold">
            Return to Dashboard
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  // Filter questions based on student results
  const filteredQuestions = questions.filter(q => {
    const resp = attempt.responses[q.id];
    if (filter === 'correct') return resp?.status === 'correct';
    if (filter === 'wrong') return resp?.status === 'wrong';
    if (filter === 'skipped') return resp?.status === 'skipped' || !resp || !resp.selected;
    return true;
  });

  return (
    <div className="min-h-screen flex flex-col justify-between bg-background text-slate-800 transition-colors duration-300">
      <Navbar />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 pt-32 pb-20 space-y-6">
        
        {/* Back Link */}
        <div className="flex justify-between items-center">
          <Link 
            to={`/student/test/${testId}/result`} 
            className="inline-flex items-center space-x-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors"
          >
            <FiArrowLeft />
            <span>Back to Results</span>
          </Link>
          
          <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider">
            Review Mode: {attempt.testTitle}
          </span>
        </div>

        {/* Filter Toolbar tabs */}
        <div className="glass p-3 rounded-2xl border border-slate-200/50 flex flex-wrap gap-2 justify-between items-center">
          <div className="flex space-x-1">
            {[
              { id: 'all', label: 'All Questions', count: questions.length },
              { id: 'correct', label: 'Correct', count: attempt.correctCount, color: 'text-success hover:bg-emerald-500/10' },
              { id: 'wrong', label: 'Incorrect', count: attempt.wrongCount, color: 'text-danger hover:bg-rose-500/10' },
              { id: 'skipped', label: 'Skipped', count: attempt.skippedCount, color: 'text-slate-500 hover:bg-slate-55' }
            ].map(btn => (
              <button
                key={btn.id}
                onClick={() => setFilter(btn.id)}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all duration-150 ${filter === btn.id ? 'bg-primary text-white shadow-premium' : `text-slate-550 ${btn.color || 'hover:bg-slate-50'}`}`}
              >
                {btn.label} ({btn.count})
              </button>
            ))}
          </div>

          <span className="text-[11px] font-bold text-slate-400 px-3">
            Score: <strong className="text-primary">{attempt.score}/{attempt.totalMarks}</strong>
          </span>
        </div>

        {/* Questions list */}
        <div className="space-y-6">
          {filteredQuestions.map((q, idx) => {
            const resp = attempt.responses[q.id];
            const hasResponse = resp && resp.selected;
            const isCorrect = resp?.status === 'correct';
            const isWrong = resp?.status === 'wrong';
            const isSkipped = !hasResponse;

            return (
              <div 
                key={q.id} 
                className="glass p-6 sm:p-8 rounded-3xl border border-slate-200/50 shadow-premium text-left relative overflow-hidden"
              >
                {/* Left boundary strip indicator */}
                <div className={`absolute top-0 left-0 w-2.5 h-full ${isCorrect ? 'bg-success' : isWrong ? 'bg-danger' : 'bg-slate-400'}`}></div>
                
                {/* Question Info Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pl-3">
                  <div className="flex items-center space-x-2">
                    <span className="text-xs font-bold text-slate-450 uppercase">
                      Q. {idx + 1}
                    </span>
                    <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 font-bold uppercase">
                      {q.topic}
                    </span>
                  </div>
                  
                  <div className="flex items-center space-x-3 text-[10px] font-bold uppercase">
                    <span className={`px-2 py-0.5 rounded-full ${q.difficulty === 'Easy' ? 'bg-emerald-500/15 text-emerald-500' : q.difficulty === 'Medium' ? 'bg-amber-500/15 text-amber-500' : 'bg-danger/15 text-danger'}`}>
                      {q.difficulty}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full ${isCorrect ? 'bg-emerald-500/15 text-emerald-500' : isWrong ? 'bg-rose-500/15 text-rose-500' : 'bg-slate-100 text-slate-400'}`}>
                      {isCorrect ? `+${q.marks} Marks` : isWrong ? `-${q.negativeMarks || 0} Marks` : '0 Marks'}
                    </span>
                  </div>
                </div>

                {/* Shared Context (Reading Passage / DI Dataset) */}
                {(q.groupId || q.passageId || q.datasetId) &&
                  questionGroups[q.groupId || q.passageId || q.datasetId] && (
                  <div className="mb-5 pl-3">
                    <QuestionContextPanel
                      group={questionGroups[q.groupId || q.passageId || q.datasetId]}
                    />
                  </div>
                )}

                {/* Question body */}
                <p className="text-base font-bold text-slate-850 leading-relaxed mb-6 pl-3">
                  {q.question}
                </p>

                {/* Options List or Direct Answer */}
                {Array.isArray(q.options) && q.options.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6 pl-3">
                    {q.options.map((option, oIdx) => {
                      const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
                      const isOptionCorrect = Array.isArray(q.correctAnswer)
                        ? q.correctAnswer.includes(option)
                        : option === q.correctAnswer;
                      const selectedText = String(resp?.selected || '');
                      const isOptionSelected = Array.isArray(q.correctAnswer)
                        ? selectedText.split(',').map(s => s.trim()).includes(option)
                        : option === resp?.selected;

                      let cardStyles = 'border-slate-200 bg-white/40 text-slate-600';
                      let letterStyles = 'bg-slate-100 text-slate-450';

                      if (isOptionCorrect) {
                        cardStyles = 'border-success bg-emerald-500/10 text-success';
                        letterStyles = 'bg-success text-white';
                      } else if (isOptionSelected && isWrong) {
                        cardStyles = 'border-danger bg-rose-500/10 text-danger';
                        letterStyles = 'bg-danger text-white';
                      }

                      return (
                        <div
                          key={oIdx}
                          className={`p-4 rounded-xl border text-xs font-semibold flex items-center ${cardStyles}`}
                        >
                          <span className={`w-6 h-6 rounded-lg flex items-center justify-center mr-3.5 text-xs font-extrabold ${letterStyles}`}>
                            {letters[oIdx]}
                          </span>
                          <span className="flex-1">{option}</span>
                          {isOptionCorrect && <FiCheck className="w-5 h-5 text-success shrink-0 ml-2" />}
                          {isOptionSelected && isWrong && <FiX className="w-5 h-5 text-danger shrink-0 ml-2" />}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6 pl-3 text-xs">
                    <div className={`p-3.5 rounded-xl border font-bold ${isCorrect ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : isWrong ? 'bg-rose-50 border-rose-300 text-rose-700' : 'bg-slate-50 border-slate-200 text-slate-500'}`}>
                      Your Answer: {resp?.selected || 'Skipped'}
                    </div>
                    <div className="p-3.5 rounded-xl border bg-emerald-50 border-emerald-200 text-emerald-700 font-bold">
                      Authoritative Answer: {Array.isArray(q.correctAnswer) ? q.correctAnswer.join(', ') : q.correctAnswer}
                    </div>
                  </div>
                )}

                {/* Explanation Solution section */}
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/60 text-xs ml-3">
                  <div className="flex items-center space-x-2 text-primary font-bold mb-3.5">
                    <FiInfo className="w-4.5 h-4.5" />
                    <span className="uppercase tracking-wider">Detailed Solution & Explanation</span>
                  </div>
                  <p className="leading-relaxed text-slate-600 whitespace-pre-line text-left">
                    {q.explanation}
                  </p>
                </div>

              </div>
            );
          })}
          {filteredQuestions.length === 0 && (
            <div className="glass p-12 rounded-3xl border border-slate-200/50 text-center text-slate-400 font-medium">
              No questions found matching the selected filter query ({filter}).
            </div>
          )}
        </div>

        {/* CTAs */}
        <div className="text-center pt-4">
          <Link 
            to="/student/dashboard"
            className="inline-block px-8 py-3.5 bg-primary hover:bg-primary-dark text-white font-semibold rounded-xl text-center shadow-premium transition-colors"
          >
            Go back to Student Dashboard
          </Link>
        </div>

      </main>

      <Footer />
    </div>
  );
};

export default QuestionReview;
