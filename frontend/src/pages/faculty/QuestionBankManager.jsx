import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { firebaseService } from '../../services/aptitudeService';
import { DataStateBanner, getErrorStateType } from '../../components/DataStateBanner';
import FacultyGroupBuilderModal from '../../components/FacultyGroupBuilderModal';
import QuestionContextPanel from '../../components/QuestionContextPanel';
import {
  EXAM_ELIGIBLE_CATEGORIES,
  QUESTION_TYPES_BY_CATEGORY,
  TOPIC_STRUCTURE_BY_CATEGORY
} from '../../utils/categories';
import { 
  FiSearch, FiFilter, FiPlus, FiEye, FiEdit2, FiTrash2, 
  FiFolderPlus, FiCheck, FiInfo, FiUploadCloud, FiAlertCircle 
} from 'react-icons/fi';
import { motion, AnimatePresence } from 'framer-motion';

const QuestionBankManager = () => {
  const { user } = useAuth();
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedTopic, setSelectedTopic] = useState('all');
  const [selectedSubtopic, setSelectedSubtopic] = useState('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedMarks, setSelectedMarks] = useState('all');
  const [sortBy, setSortBy] = useState('default');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 25;

  // Modal States
  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showGroupBuilderModal, setShowGroupBuilderModal] = useState(false);
  const [questionGroupsMap, setQuestionGroupsMap] = useState({});

  // Active question for CRUD or Preview
  const [activeQuestion, setActiveQuestion] = useState(null);
  const [isEditing, setIsEditing] = useState(false);

  // Form Field States
  const [formCategory, setFormCategory] = useState('Quantitative Aptitude');
  const [formTopic, setFormTopic] = useState('');
  const [formSubtopic, setFormSubtopic] = useState('');
  const [formQuestionType, setFormQuestionType] = useState('single_mcq');
  const [formDifficulty, setFormDifficulty] = useState('Medium');
  const [formQuestion, setFormQuestion] = useState('');
  const [optionA, setOptionA] = useState('');
  const [optionB, setOptionB] = useState('');
  const [optionC, setOptionC] = useState('');
  const [optionD, setOptionD] = useState('');
  const [correctAnswerSelect, setCorrectAnswerSelect] = useState('A'); // A, B, C, D
  const [multiCorrectSelect, setMultiCorrectSelect] = useState(['A']);
  const [directAnswerInput, setDirectAnswerInput] = useState('');
  const [numericalTolerance, setNumericalTolerance] = useState('0.5');
  const [formExplanation, setFormExplanation] = useState('');
  const [formTimeLimit, setFormTimeLimit] = useState(60);
  const [formMarks, setFormMarks] = useState(4);
  const [formNegativeMarks, setFormNegativeMarks] = useState(1);
  const [formTags, setFormTags] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Bulk Import state
  const [importJson, setImportJson] = useState('');
  const [importError, setImportError] = useState('');
  const [importSuccess, setImportSuccess] = useState('');

  const fetchQuestions = async () => {
    setLoading(true);
    setDataError(null);
    try {
      const [list, groupsList] = await Promise.all([
        firebaseService.getQuestionsForStaff(),
        firebaseService.getQuestionGroups().catch(() => [])
      ]);
      setQuestions(list);
      const gMap = {};
      groupsList.forEach(g => { gMap[g.id] = g; });
      setQuestionGroupsMap(gMap);
    } catch (err) {
      console.error(err);
      setDataError({
        status: getErrorStateType(err),
        message: err.message || 'Unable to load questions from the database.'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuestions();
  }, []);

  const handleDelete = async (id) => {
    if (window.confirm("Permanent deletion may affect historical attempt references. Prefer 'Archive' to hide a question safely while preserving history. Delete permanently anyway?")) {
      try {
        await firebaseService.deleteQuestion(id);
        fetchQuestions();
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleToggleStatus = async (q, nextStatus) => {
    try {
      await firebaseService.updateQuestion(q.id, {
        ...q,
        status: nextStatus
      });
      fetchQuestions();
    } catch (err) {
      console.error('Status update failed:', err);
    }
  };

  const handleOpenEdit = (q) => {
    setActiveQuestion(q);
    setIsEditing(true);
    setFormCategory(q.category);
    setFormTopic(q.topic);
    setFormSubtopic(q.subtopic || '');
    setFormQuestionType(q.questionType || 'single_mcq');
    setFormDifficulty(q.difficulty);
    setFormQuestion(q.question);
    const opts = Array.isArray(q.options) ? q.options : [];
    setOptionA(opts[0] || '');
    setOptionB(opts[1] || '');
    setOptionC(opts[2] || '');
    setOptionD(opts[3] || '');

    const correctIdx = opts.indexOf(q.correctAnswer);
    setCorrectAnswerSelect(correctIdx !== -1 ? ['A', 'B', 'C', 'D'][correctIdx] : 'A');
    if (Array.isArray(q.correctAnswer)) {
      const letters = ['A', 'B', 'C', 'D'];
      const picked = q.correctAnswer.map(ans => letters[opts.indexOf(ans)]).filter(Boolean);
      setMultiCorrectSelect(picked.length ? picked : ['A']);
    } else {
      setMultiCorrectSelect(['A']);
    }
    setDirectAnswerInput(typeof q.correctAnswer === 'string' ? q.correctAnswer : '');
    setNumericalTolerance(q.numericalTolerance !== undefined ? String(q.numericalTolerance) : '0.5');

    setFormExplanation(q.explanation || '');
    setFormTimeLimit(q.timeLimit || 60);
    setFormMarks(q.marks || 4);
    setFormNegativeMarks(q.negativeMarks || 0);
    setFormTags(q.tags ? q.tags.join(', ') : '');

    setErrorMsg('');
    setShowQuestionModal(true);
  };

  const handleOpenAdd = () => {
    setIsEditing(false);
    setActiveQuestion(null);
    setFormCategory('Quantitative Aptitude');
    setFormTopic('');
    setFormSubtopic('');
    setFormQuestionType('single_mcq');
    setFormDifficulty('Medium');
    setFormQuestion('');
    setOptionA('');
    setOptionB('');
    setOptionC('');
    setOptionD('');
    setCorrectAnswerSelect('A');
    setMultiCorrectSelect(['A']);
    setDirectAnswerInput('');
    setNumericalTolerance('0.5');
    setFormExplanation('');
    setFormTimeLimit(60);
    setFormMarks(4);
    setFormNegativeMarks(1);
    setFormTags('');
    setErrorMsg('');
    setShowQuestionModal(true);
  };

  const handleQuestionFormSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const isTextAnswerOnly = formQuestionType === 'numerical' || (formQuestionType === 'fill_blank' && !optionA && !optionB);
    if (!formTopic || !formQuestion || !formExplanation) {
      return setErrorMsg('Please fill in topic, question text, and explanation.');
    }

    let options = [];
    let correctText = '';

    if (formQuestionType === 'numerical') {
      if (directAnswerInput === '' || Number.isNaN(Number(directAnswerInput))) {
        return setErrorMsg('Please enter a valid numerical correct answer.');
      }
      correctText = String(directAnswerInput).trim();
    } else if (isTextAnswerOnly) {
      if (!directAnswerInput.trim()) {
        return setErrorMsg('Please enter the exact blank answer.');
      }
      correctText = directAnswerInput.trim();
    } else {
      if (!optionA || !optionB || !optionC || !optionD) {
        return setErrorMsg('Please fill in all four MCQ options A–D.');
      }
      options = [optionA, optionB, optionC, optionD];
      const mapChoice = { A: optionA, B: optionB, C: optionC, D: optionD };
      if (formQuestionType === 'multi_mcq') {
        if (multiCorrectSelect.length === 0) {
          return setErrorMsg('Select at least one correct option for Multiple-Correct MCQ.');
        }
        correctText = multiCorrectSelect.map(letter => mapChoice[letter]).filter(Boolean);
      } else {
        correctText = mapChoice[correctAnswerSelect];
      }
    }

    const questionData = {
      category: formCategory,
      topic: formTopic.trim(),
      subtopic: (formSubtopic || formTopic).trim(),
      questionType: formQuestionType,
      difficulty: formDifficulty,
      question: formQuestion.trim(),
      options,
      correctAnswer: correctText,
      ...(formQuestionType === 'numerical' ? { numericalTolerance: Number(numericalTolerance) || 0 } : {}),
      explanation: formExplanation.trim(),
      timeLimit: Number(formTimeLimit),
      marks: Number(formMarks),
      negativeMarks: Number(formNegativeMarks),
      tags: formTags ? formTags.split(',').map(t => t.trim()).filter(Boolean) : [],
      status: 'Active',
      department: user?.department || '',
      ...(!isEditing ? { createdBy: user?.uid || null } : {})
    };

    try {
      if (isEditing) {
        await firebaseService.updateQuestion(activeQuestion.id, questionData);
      } else {
        await firebaseService.addQuestion(questionData);
      }
      setShowQuestionModal(false);
      fetchQuestions();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save question.');
    }
  };

  const handleBulkImportSubmit = async (e) => {
    e.preventDefault();
    setImportError('');
    setImportSuccess('');

    if (!importJson.trim()) {
      return setImportError('Please paste a valid JSON array.');
    }

    try {
      const parsed = JSON.parse(importJson);
      if (!Array.isArray(parsed)) {
        throw new Error('Root element must be a JSON array of question objects.');
      }

      await firebaseService.importQuestions(parsed, user?.uid || null);
      setImportSuccess(`Successfully imported ${parsed.length} questions!`);
      setImportJson('');
      fetchQuestions();
      
      setTimeout(() => {
        setShowImportModal(false);
        setImportSuccess('');
      }, 1500);
    } catch (err) {
      setImportError(err.message || 'Failed to parse JSON. Please check coordinates and try again.');
    }
  };

  // Populate sample import JSON template
  const handleLoadSampleJson = () => {
    const sample = [
      {
        category: "Quantitative Aptitude",
        topic: "Averages",
        subtopic: "Group Averages",
        difficulty: "Easy",
        question: "The average of 5 consecutive odd numbers is 15. What is the greatest of these numbers?",
        options: ["17", "19", "21", "15"],
        correctAnswer: "19",
        explanation: "Let the 5 consecutive odd numbers be x-4, x-2, x, x+2, x+4.\nAverage = x = 15.\nThe greatest number is x+4 = 15+4 = 19.",
        timeLimit: 60,
        marks: 4,
        negativeMarks: 1,
        tags: ["Averages", "Numbers"]
      }
    ];
    setImportJson(JSON.stringify(sample, null, 2));
  };

  // Load RS Aggarwal book questions from public json
  const handleLoadBookQuestions = async () => {
    try {
      const response = await fetch('/rs_aggarwal_questions.json');
      if (!response.ok) throw new Error("Failed to fetch questions file.");
      const data = await response.json();
      setImportJson(JSON.stringify(data, null, 2));
    } catch (err) {
      setImportError("Error loading book questions: " + err.message);
    }
  };

  const availableTopics = useMemo(() => {
    const s = new Set();
    questions.forEach(q => {
      if ((selectedCategory === 'all' || q.category === selectedCategory) && q.topic) {
        s.add(q.topic);
      }
    });
    return Array.from(s).sort();
  }, [questions, selectedCategory]);

  const availableSubtopics = useMemo(() => {
    const s = new Set();
    questions.forEach(q => {
      if (
        (selectedCategory === 'all' || q.category === selectedCategory) &&
        (selectedTopic === 'all' || q.topic === selectedTopic) &&
        q.subtopic &&
        q.subtopic !== q.topic
      ) {
        s.add(q.subtopic);
      }
    });
    return Array.from(s).sort();
  }, [questions, selectedCategory, selectedTopic]);

  const availableMarks = useMemo(() => {
    const s = new Set();
    questions.forEach(q => s.add(Number(q.marks) || 4));
    return Array.from(s).sort((a, b) => a - b);
  }, [questions]);

  // Filtered & sorted list
  const filteredQuestions = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    const diffRank = { Easy: 1, Medium: 2, Hard: 3 };
    const filtered = questions.filter(q => {
      const matchesSearch =
        !qLower ||
        (q.question || '').toLowerCase().includes(qLower) ||
        (q.topic || '').toLowerCase().includes(qLower) ||
        (q.subtopic || '').toLowerCase().includes(qLower) ||
        (Array.isArray(q.tags) && q.tags.some(t => String(t).toLowerCase().includes(qLower)));
      const matchesCategory = selectedCategory === 'all' || q.category === selectedCategory;
      const matchesTopic = selectedTopic === 'all' || q.topic === selectedTopic;
      const matchesSubtopic = selectedSubtopic === 'all' || q.subtopic === selectedSubtopic;
      const matchesDifficulty = selectedDifficulty === 'all' || q.difficulty === selectedDifficulty;
      const qStatus = q.status || 'Active';
      const matchesStatus = selectedStatus === 'all' || qStatus === selectedStatus;
      const matchesMarks = selectedMarks === 'all' || (Number(q.marks) || 4) === Number(selectedMarks);
      return matchesSearch && matchesCategory && matchesTopic && matchesSubtopic && matchesDifficulty && matchesStatus && matchesMarks;
    });

    if (sortBy === 'topic') return [...filtered].sort((a, b) => (a.topic || '').localeCompare(b.topic || ''));
    if (sortBy === 'diffAsc') return [...filtered].sort((a, b) => (diffRank[a.difficulty] || 2) - (diffRank[b.difficulty] || 2));
    if (sortBy === 'diffDesc') return [...filtered].sort((a, b) => (diffRank[b.difficulty] || 2) - (diffRank[a.difficulty] || 2));
    if (sortBy === 'marksDesc') return [...filtered].sort((a, b) => (Number(b.marks) || 4) - (Number(a.marks) || 4));
    return filtered;
  }, [questions, searchQuery, selectedCategory, selectedTopic, selectedSubtopic, selectedDifficulty, selectedStatus, selectedMarks, sortBy]);

  const categoryCounts = useMemo(() => {
    const counts = {};
    EXAM_ELIGIBLE_CATEGORIES.forEach(c => { counts[c.name] = 0; });
    questions.forEach(q => {
      if (counts[q.category] !== undefined) counts[q.category] += 1;
    });
    return counts;
  }, [questions]);

  const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedQuestions = useMemo(
    () => filteredQuestions.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE),
    [filteredQuestions, safePage]
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedTopic('all');
    setSelectedSubtopic('all');
    setSelectedDifficulty('all');
    setSelectedStatus('all');
    setSelectedMarks('all');
    setSortBy('default');
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6 pb-10">
      
      {/* Title block */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5 text-left">
        <div>
          <h1 className="text-2xl font-extrabold font-manrope text-slate-800 mb-2">
            Question Bank Workspace
          </h1>
          <p className="text-sm text-slate-500 leading-none">
            Query, manage, and distribute aptitude database items.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            onClick={() => setShowGroupBuilderModal(true)}
            className="px-4 py-3 border border-cyan-200 bg-cyan-50/70 text-cyan-800 hover:bg-cyan-100 font-semibold text-xs rounded-xl flex items-center space-x-1.5 transition-colors"
          >
            <FiFolderPlus className="w-4.5 h-4.5" />
            <span>Create Passage / DI Dataset</span>
          </button>

          <button 
            onClick={() => setShowImportModal(true)}
            className="px-4 py-3 border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-semibold text-xs rounded-xl flex items-center space-x-1.5 transition-colors"
          >
            <FiUploadCloud className="w-4.5 h-4.5" />
            <span>Bulk Import JSON</span>
          </button>
          
          <button 
            onClick={handleOpenAdd}
            className="px-4 py-3 bg-primary hover:bg-primary-dark text-white font-semibold text-xs rounded-xl shadow-premium flex items-center space-x-1.5 transition-colors"
          >
            <FiPlus className="w-4.5 h-4.5" />
            <span>Add Question</span>
          </button>
        </div>
      </div>

      {/* Live Category Breakdown Bar */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => { setSelectedCategory('all'); setSelectedTopic('all'); setSelectedSubtopic('all'); setCurrentPage(1); }}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${selectedCategory === 'all' ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
        >
          All Eligible ({questions.length})
        </button>
        {EXAM_ELIGIBLE_CATEGORIES.map(c => (
          <button
            key={c.id}
            type="button"
            onClick={() => { setSelectedCategory(c.name); setSelectedTopic('all'); setSelectedSubtopic('all'); setCurrentPage(1); }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${selectedCategory === c.name ? 'bg-primary text-white border-primary' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}
          >
            {c.name} ({categoryCounts[c.name] || 0})
          </button>
        ))}
      </div>

      {/* Filter toolbar */}
      <div className="glass p-4 rounded-2xl border border-slate-200/50 space-y-3">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          {/* Search */}
          <div className="relative w-full md:w-80 text-left">
            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
              <FiSearch className="w-4.5 h-4.5" />
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
              placeholder="Search questions, topics, subtopics, tags..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white/60 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="flex items-center justify-between md:justify-end gap-3 text-xs font-semibold text-slate-500">
            <span>
              Showing <strong className="text-slate-800">{filteredQuestions.length}</strong> of {questions.length} questions
            </span>
            {(searchQuery || selectedCategory !== 'all' || selectedTopic !== 'all' || selectedSubtopic !== 'all' || selectedDifficulty !== 'all' || selectedStatus !== 'all' || selectedMarks !== 'all' || sortBy !== 'default') && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 text-xs font-bold"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* Dropdowns */}
        <div className="flex flex-wrap gap-2.5 items-center">
          <div className="flex items-center space-x-1.5 text-xs font-semibold text-slate-400 shrink-0">
            <FiFilter />
            <span>Filters:</span>
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => { setSelectedCategory(e.target.value); setSelectedTopic('all'); setSelectedSubtopic('all'); setCurrentPage(1); }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="all">All Categories</option>
            {EXAM_ELIGIBLE_CATEGORIES.map(c => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </select>

          <select
            value={selectedTopic}
            onChange={(e) => { setSelectedTopic(e.target.value); setSelectedSubtopic('all'); setCurrentPage(1); }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="all">All Topics ({availableTopics.length})</option>
            {availableTopics.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          {availableSubtopics.length > 0 && (
            <select
              value={selectedSubtopic}
              onChange={(e) => { setSelectedSubtopic(e.target.value); setCurrentPage(1); }}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value="all">All Subtopics ({availableSubtopics.length})</option>
              {availableSubtopics.map(st => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          )}

          <select
            value={selectedDifficulty}
            onChange={(e) => { setSelectedDifficulty(e.target.value); setCurrentPage(1); }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="all">All Difficulties</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => { setSelectedStatus(e.target.value); setCurrentPage(1); }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Draft">Draft</option>
            <option value="Archived">Archived</option>
          </select>

          <select
            value={selectedMarks}
            onChange={(e) => { setSelectedMarks(e.target.value); setCurrentPage(1); }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="all">All Marks</option>
            {availableMarks.map(m => (
              <option key={m} value={String(m)}>{m} Marks</option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => { setSortBy(e.target.value); setCurrentPage(1); }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="default">Sort: Default</option>
            <option value="topic">Sort: Topic (A-Z)</option>
            <option value="diffAsc">Sort: Easy → Hard</option>
            <option value="diffDesc">Sort: Hard → Easy</option>
            <option value="marksDesc">Sort: Highest Marks</option>
          </select>
        </div>
      </div>

      {/* Main Questions Grid Table */}
      {loading ? (
        <div className="py-20 flex justify-center">
          <svg className="animate-spin h-10 w-10 text-primary" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
        </div>
      ) : dataError ? (
        <DataStateBanner
          status={dataError.status}
          title={dataError.status === 'offline' ? 'Connection Unavailable' : 'Database Error'}
          message={dataError.message}
          onRetry={fetchQuestions}
        />
      ) : (
        <div className="glass rounded-3xl border border-slate-200/60 overflow-hidden shadow-premium text-left">
          <div className="overflow-x-auto font-sans">
            <table className="w-full text-sm text-left text-slate-500">
              <thead className="text-xs text-slate-450 bg-slate-50 border-b border-slate-100 font-bold uppercase">
                <tr>
                  <th className="px-6 py-4.5">Question details</th>
                  <th className="px-6 py-4.5">Category</th>
                  <th className="px-6 py-4.5">Topic</th>
                  <th className="px-6 py-4.5 text-center">Difficulty</th>
                  <th className="px-6 py-4.5 text-center">Marks</th>
                  <th className="px-6 py-4.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedQuestions.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-55/20 transition-colors">
                    <td className="px-6 py-4 max-w-sm">
                      <p className="font-semibold text-slate-800 line-clamp-2 leading-relaxed">
                        {q.question}
                      </p>
                      <div className="flex items-center space-x-2 mt-1">
                        <span className="text-[9px] font-mono text-slate-400">ID: {q.id}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${(q.status || 'Active') === 'Active' ? 'bg-emerald-50 text-emerald-700' : q.status === 'Draft' ? 'bg-amber-50 text-amber-700' : 'bg-slate-200 text-slate-600'}`}>
                          {q.status || 'Active'}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-xs font-semibold whitespace-nowrap">{q.category}</td>
                    <td className="px-6 py-4 text-xs font-semibold whitespace-nowrap">{q.topic}</td>
                    <td className="px-6 py-4 text-center">
                      <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold ${q.difficulty === 'Easy' ? 'bg-success/15 text-success' : q.difficulty === 'Medium' ? 'bg-amber-500/15 text-amber-500' : 'bg-danger/15 text-danger'}`}>
                        {q.difficulty}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-center font-bold text-slate-800">{q.marks} pts</td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end space-x-1.5">
                        <button
                          onClick={() => { setActiveQuestion(q); setShowPreviewModal(true); }}
                          className="p-2 text-slate-450 hover:text-primary hover:bg-primary/5 rounded-lg transition-colors"
                          title="Preview Question"
                        >
                          <FiEye className="w-4.5 h-4.5" />
                        </button>
                        <button
                          onClick={() => handleOpenEdit(q)}
                          className="p-2 text-slate-450 hover:text-secondary hover:bg-secondary/5 rounded-lg transition-colors"
                          title="Edit Question"
                        >
                          <FiEdit2 className="w-4.5 h-4.5" />
                        </button>
                        <button
                          onClick={() => handleToggleStatus(q, (q.status || 'Active') === 'Active' ? 'Archived' : 'Active')}
                          className="px-2 py-1 text-[10px] font-bold rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition-colors"
                          title={(q.status || 'Active') === 'Active' ? 'Archive Question' : 'Publish Active'}
                        >
                          {(q.status || 'Active') === 'Active' ? 'Archive' : 'Publish'}
                        </button>
                        <button
                          onClick={() => handleDelete(q.id)}
                          className="p-2 text-slate-450 hover:text-danger hover:bg-rose-500/5 rounded-lg transition-colors"
                          title="Delete Question"
                        >
                          <FiTrash2 className="w-4.5 h-4.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredQuestions.length === 0 && (
                  <tr>
                    <td colSpan="6" className="px-6 py-12 text-center text-slate-405 font-medium">
                      No matching question records.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-slate-500">
                Page <strong className="text-slate-800">{safePage}</strong> of {totalPages} ({filteredQuestions.length} matching records)
              </span>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-600 disabled:opacity-40 hover:bg-slate-100"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-600 disabled:opacity-40 hover:bg-slate-100"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: ADD/EDIT QUESTION FORM */}
      <AnimatePresence>
        {showQuestionModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
              onClick={() => setShowQuestionModal(false)}
            ></motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-4xl w-full bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-2xl z-10 text-left overflow-y-auto max-h-[85vh] scrollbar-thin"
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-extrabold text-slate-850">
                  {isEditing ? 'Modify Question Database Item' : 'Add New Question to Bank'}
                </h3>
                <button onClick={() => setShowQuestionModal(false)} className="text-slate-400 hover:text-white text-xs font-bold">
                  Close
                </button>
              </div>

              {errorMsg && (
                <div className="mb-4 p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-danger text-xs flex items-center space-x-2">
                  <FiAlertCircle className="w-4 h-4 shrink-0 text-danger" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handleQuestionFormSubmit} className="space-y-5">
                
                {/* Meta details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Category</label>
                    <select
                      value={formCategory}
                      onChange={(e) => {
                        const cat = e.target.value;
                        setFormCategory(cat);
                        const defaultType = QUESTION_TYPES_BY_CATEGORY[cat]?.[0]?.id || 'single_mcq';
                        setFormQuestionType(defaultType);
                      }}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800"
                    >
                      {EXAM_ELIGIBLE_CATEGORIES.map(c => (
                        <option key={c.id} value={c.name}>{c.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Format / Type</label>
                    <select
                      value={formQuestionType}
                      onChange={(e) => setFormQuestionType(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800"
                    >
                      {(QUESTION_TYPES_BY_CATEGORY[formCategory] || [{ id: 'single_mcq', label: 'Single-Correct MCQ' }]).map(qt => (
                        <option key={qt.id} value={qt.id}>{qt.label}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Topic</label>
                    <input
                      type="text"
                      list="faculty-topic-suggestions"
                      value={formTopic}
                      onChange={(e) => setFormTopic(e.target.value)}
                      placeholder="e.g. Grammar, Bar Graphs, Time and Work"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800"
                      required
                    />
                    <datalist id="faculty-topic-suggestions">
                      {Object.keys(TOPIC_STRUCTURE_BY_CATEGORY[formCategory] || {}).map(t => (
                        <option key={t} value={t} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Subtopic</label>
                    <input
                      type="text"
                      list="faculty-subtopic-suggestions"
                      value={formSubtopic}
                      onChange={(e) => setFormSubtopic(e.target.value)}
                      placeholder="e.g. Subject-Verb Agreement"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800"
                    />
                    <datalist id="faculty-subtopic-suggestions">
                      {((TOPIC_STRUCTURE_BY_CATEGORY[formCategory] || {})[formTopic] || []).map(st => (
                        <option key={st} value={st} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Difficulty</label>
                    <select
                      value={formDifficulty}
                      onChange={(e) => setFormDifficulty(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-850"
                    >
                      <option value="Easy">Easy</option>
                      <option value="Medium">Medium</option>
                      <option value="Hard">Hard</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Time Limit (secs)</label>
                    <input 
                      type="number"
                      value={formTimeLimit}
                      onChange={(e) => setFormTimeLimit(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-850"
                      min="1"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Marks</label>
                    <input 
                      type="number"
                      value={formMarks}
                      onChange={(e) => setFormMarks(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-850"
                      min="1"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Negative Marks</label>
                    <input 
                      type="number"
                      value={formNegativeMarks}
                      onChange={(e) => setFormNegativeMarks(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-850"
                      min="0"
                      step="0.01"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-550 uppercase tracking-wider mb-2">Question Text</label>
                  <textarea 
                    value={formQuestion}
                    onChange={(e) => setFormQuestion(e.target.value)}
                    placeholder="Enter the question contents..."
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 h-24"
                    required
                  />
                </div>

                {/* Conditional Answer Input Fields */}
                {formQuestionType === 'numerical' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Exact Numerical Answer</label>
                      <input
                        type="number"
                        step="any"
                        value={directAnswerInput}
                        onChange={(e) => setDirectAnswerInput(e.target.value)}
                        placeholder="e.g. 42.5"
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-800"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Decimal Tolerance (±)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={numericalTolerance}
                        onChange={(e) => setNumericalTolerance(e.target.value)}
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800"
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="space-y-3.5">
                      <label className="block text-xs font-bold text-slate-550 uppercase tracking-wider">
                        Answer Options {formQuestionType === 'fill_blank' ? '(leave blank to grade typed answer directly)' : ''}
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="flex items-center space-x-2">
                          <span className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-xs font-extrabold text-slate-450 shrink-0">A</span>
                          <input
                            type="text"
                            value={optionA}
                            onChange={(e) => setOptionA(e.target.value)}
                            placeholder="Option A text"
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
                            required={formQuestionType !== 'fill_blank'}
                          />
                        </div>
                        <div className="flex items-center space-x-2">
                          <span className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-xs font-extrabold text-slate-450 shrink-0">B</span>
                          <input
                            type="text"
                            value={optionB}
                            onChange={(e) => setOptionB(e.target.value)}
                            placeholder="Option B text"
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
                            required={formQuestionType !== 'fill_blank'}
                          />
                        </div>
                        <div className="flex items-center space-x-2">
                          <span className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-xs font-extrabold text-slate-450 shrink-0">C</span>
                          <input
                            type="text"
                            value={optionC}
                            onChange={(e) => setOptionC(e.target.value)}
                            placeholder="Option C text"
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
                            required={formQuestionType !== 'fill_blank'}
                          />
                        </div>
                        <div className="flex items-center space-x-2">
                          <span className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-xs font-extrabold text-slate-450 shrink-0">D</span>
                          <input
                            type="text"
                            value={optionD}
                            onChange={(e) => setOptionD(e.target.value)}
                            placeholder="Option D text"
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
                            required={formQuestionType !== 'fill_blank'}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {formQuestionType === 'multi_mcq' ? (
                        <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Correct Choices (Multi-Select)</label>
                          <div className="flex space-x-2">
                            {['A', 'B', 'C', 'D'].map(letter => {
                              const active = multiCorrectSelect.includes(letter);
                              return (
                                <button
                                  key={letter}
                                  type="button"
                                  onClick={() =>
                                    setMultiCorrectSelect(prev =>
                                      prev.includes(letter) ? prev.filter(x => x !== letter) : [...prev, letter]
                                    )
                                  }
                                  className={`px-3.5 py-2.5 rounded-xl border text-xs font-extrabold ${active ? 'bg-primary text-white border-primary' : 'bg-white text-slate-600 border-slate-200'}`}
                                >
                                  {letter}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : formQuestionType === 'fill_blank' && !optionA && !optionB ? (
                        <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Accepted Fill-in Answer (use | for variants)</label>
                          <input
                            type="text"
                            value={directAnswerInput}
                            onChange={(e) => setDirectAnswerInput(e.target.value)}
                            placeholder="e.g. had gone|went"
                            className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800"
                            required
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Correct Answer Choice</label>
                          <select
                            value={correctAnswerSelect}
                            onChange={(e) => setCorrectAnswerSelect(e.target.value)}
                            className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-850"
                          >
                            <option value="A">Option A</option>
                            <option value="B">Option B</option>
                            <option value="C">Option C</option>
                            <option value="D">Option D</option>
                          </select>
                        </div>
                      )}
                      <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Tags (comma-separated)</label>
                        <input
                          type="text"
                          value={formTags}
                          onChange={(e) => setFormTags(e.target.value)}
                          placeholder="e.g. Verbal, Grammar"
                          className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-550 uppercase tracking-wider mb-2">Detailed Solution & Explanation</label>
                  <textarea 
                    value={formExplanation}
                    onChange={(e) => setFormExplanation(e.target.value)}
                    placeholder="Enter the step-by-step logic detailing the correct solution choice..."
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 h-24 whitespace-pre-line"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-4">
                  <button 
                    type="button"
                    onClick={() => setShowQuestionModal(false)}
                    className="py-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="py-3 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold text-xs shadow-premium animate-pulse-glow"
                  >
                    {isEditing ? 'Save Modifications' : 'Add Question'}
                  </button>
                </div>

              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 2: BULK IMPORT JSON */}
      <AnimatePresence>
        {showImportModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
              onClick={() => setShowImportModal(false)}
            ></motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-2xl w-full bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-2xl z-10 text-left"
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-extrabold text-slate-850 flex items-center space-x-2">
                  <FiFolderPlus className="text-primary w-6 h-6" />
                  <span>Bulk Import JSON array</span>
                </h3>
                <button onClick={() => setShowImportModal(false)} className="text-slate-400 hover:text-white text-xs font-bold">
                  Close
                </button>
              </div>

              {importError && (
                <div className="mb-4 p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-danger text-xs flex items-center space-x-2">
                  <FiAlertCircle className="w-4 h-4 shrink-0 text-danger" />
                  <span>{importError}</span>
                </div>
              )}
              {importSuccess && (
                <div className="mb-4 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs flex items-center space-x-2">
                  <FiCheck className="w-4 h-4 shrink-0 text-emerald-500" />
                  <span>{importSuccess}</span>
                </div>
              )}

              <form onSubmit={handleBulkImportSubmit} className="space-y-4">
                <div className="flex justify-between items-center mb-1">
                  <span className="text-xs font-semibold text-slate-450 leading-relaxed">
                    Paste raw JSON questions matching our database keys:
                  </span>
                  <div className="flex space-x-3">
                    <button 
                      type="button" 
                      onClick={handleLoadBookQuestions}
                      className="text-xs font-bold text-secondary hover:underline"
                    >
                      Load RS Aggarwal Book Questions
                    </button>
                    <button 
                      type="button" 
                      onClick={handleLoadSampleJson}
                      className="text-xs font-bold text-primary hover:underline"
                    >
                      Load Sample Template
                    </button>
                  </div>
                </div>
                
                <textarea 
                  value={importJson}
                  onChange={(e) => setImportJson(e.target.value)}
                  placeholder='[\n  {\n    "category": "Quantitative Aptitude",\n    "topic": "...",\n    ...\n  }\n]'
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-xs font-mono text-slate-800 h-60 focus:outline-none"
                  required
                />

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <button 
                    type="button"
                    onClick={() => setShowImportModal(false)}
                    className="py-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="py-3 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold text-xs shadow-premium"
                  >
                    Start Parse & Import
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 3: PREVIEW QUESTION */}
      <AnimatePresence>
        {showPreviewModal && activeQuestion && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
              onClick={() => setShowPreviewModal(false)}
            ></motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-2xl w-full bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-2xl z-10 text-left"
            >
              <div className="flex justify-between items-center mb-4">
                <div className="flex space-x-2">
                  <span className="text-[10px] px-2.5 py-1 rounded-full bg-primary/10 text-primary font-bold uppercase">
                    {activeQuestion.category}
                  </span>
                  <span className="text-[10px] px-2.5 py-1 rounded-full bg-slate-100 text-slate-505 font-bold uppercase">
                    {activeQuestion.topic}
                  </span>
                </div>
                <span className={`text-[10px] px-2.5 py-1 rounded-full font-extrabold ${activeQuestion.difficulty === 'Easy' ? 'bg-success/15 text-success' : activeQuestion.difficulty === 'Medium' ? 'bg-amber-500/15 text-amber-500' : 'bg-danger/15 text-danger'}`}>
                  {activeQuestion.difficulty}
                </span>
              </div>

              <div className="h-px bg-slate-100 my-4"></div>

              {(activeQuestion.groupId || activeQuestion.passageId || activeQuestion.datasetId) &&
                questionGroupsMap[activeQuestion.groupId || activeQuestion.passageId || activeQuestion.datasetId] && (
                <div className="mb-5">
                  <QuestionContextPanel
                    group={questionGroupsMap[activeQuestion.groupId || activeQuestion.passageId || activeQuestion.datasetId]}
                  />
                </div>
              )}

              <h4 className="text-base font-bold text-slate-850 mb-6 leading-relaxed">
                {activeQuestion.question}
              </h4>

              {/* Options list or numerical answer */}
              {Array.isArray(activeQuestion.options) && activeQuestion.options.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
                  {activeQuestion.options.map((opt, oIdx) => {
                    const letters = ['A', 'B', 'C', 'D'];
                    const isCorrect = Array.isArray(activeQuestion.correctAnswer)
                      ? activeQuestion.correctAnswer.includes(opt)
                      : opt === activeQuestion.correctAnswer;
                    return (
                      <div
                        key={oIdx}
                        className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between ${isCorrect ? 'bg-success/10 border-success/35 text-success' : 'bg-slate-50 border-slate-200 text-slate-600'}`}
                      >
                        <span><strong>{letters[oIdx]}.</strong> {opt}</span>
                        {isCorrect && <FiCheck className="w-4 h-4 text-success" />}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700 mb-6">
                  Correct Answer: {Array.isArray(activeQuestion.correctAnswer) ? activeQuestion.correctAnswer.join(', ') : activeQuestion.correctAnswer}
                  {activeQuestion.numericalTolerance !== undefined ? ` (±${activeQuestion.numericalTolerance})` : ''}
                </div>
              )}

              {/* Explanation block */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-150 text-xs mb-6">
                <div className="flex items-center space-x-1 text-primary font-bold mb-2">
                  <FiInfo />
                  <span className="uppercase tracking-wider">Solution explanation</span>
                </div>
                <p className="leading-relaxed text-slate-600 whitespace-pre-line">
                  {activeQuestion.explanation}
                </p>
              </div>

              <button 
                onClick={() => setShowPreviewModal(false)}
                className="w-full py-3 rounded-xl bg-primary text-white text-xs font-semibold shadow-premium"
              >
                Close Preview
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 4: SHARED PASSAGE & DI DATASET BUILDER */}
      <FacultyGroupBuilderModal
        isOpen={showGroupBuilderModal}
        onClose={() => setShowGroupBuilderModal(false)}
        onSaved={fetchQuestions}
        user={user}
      />

    </div>
  );
};

export default QuestionBankManager;
