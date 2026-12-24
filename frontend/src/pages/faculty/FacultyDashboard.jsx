import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { firebaseService } from '../../services/aptitudeService';
import {
  FiPlus, FiBook, FiUsers, FiActivity,
  FiTrash2, FiCheck, FiFolderPlus, FiCheckCircle,
  FiUserCheck, FiSearch, FiEye, FiCalendar, FiClock
} from 'react-icons/fi';
import { motion, AnimatePresence } from 'framer-motion';
import { DataStateBanner, getErrorStateType } from '../../components/DataStateBanner';
import UserAvatar from '../../components/UserAvatar';
import {
  EXAM_ELIGIBLE_CATEGORIES,
  FORMAL_EXAM_CATEGORY_NAMES,
  computeTestLifecycleStatus
} from '../../utils/categories';

const ModalQuestionList = React.memo(({
  visibleQuestions,
  selectedSet,
  negativeMarkingEnabled,
  onToggleQ,
  onBundleGroup,
  hasMore,
  remainingCount,
  onLoadMore,
  totalFilteredCount
}) => (
  <div className="border border-slate-200 rounded-2xl p-3 h-72 overflow-y-auto space-y-2 bg-slate-50/50">
    {visibleQuestions.map(q => {
      const isChecked = selectedSet.has(q.id);
      return (
        <div
          key={q.id}
          onClick={() => onToggleQ(q.id)}
          className={`p-3 rounded-xl border text-xs font-semibold flex items-start space-x-3 cursor-pointer ${isChecked ? 'bg-primary/5 border-primary' : 'bg-white border-slate-200 hover:border-slate-300'}`}
        >
          <div className={`w-4 h-4 rounded border mt-0.5 flex items-center justify-center shrink-0 ${isChecked ? 'bg-primary border-primary text-white' : 'border-slate-300'}`}>
            {isChecked && <FiCheck className="w-3 h-3" />}
          </div>
          <div className="flex-1 min-w-0">
            <p className={`line-clamp-2 font-bold mb-1 leading-relaxed ${isChecked ? 'text-primary' : 'text-slate-800'}`}>
              {q.question}
            </p>
            <div className="flex flex-wrap gap-2 text-[9px] text-slate-400 uppercase items-center">
              <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary font-bold">{q.category}</span>
              <span>{q.topic}{q.subtopic && q.subtopic !== q.topic ? ` • ${q.subtopic}` : ''}</span>
              <span>•</span>
              <span className={q.difficulty === 'Easy' ? 'text-green-500' : q.difficulty === 'Hard' ? 'text-red-500' : 'text-amber-500'}>
                {q.difficulty}
              </span>
              <span>•</span>
              <span>+{q.marks || 4} / -{negativeMarkingEnabled ? (q.negativeMarks || 0) : 0} pts</span>
              {(q.groupId || q.passageId || q.datasetId) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onBundleGroup(q.groupId || q.passageId || q.datasetId);
                  }}
                  className="px-2 py-0.5 rounded bg-cyan-50 border border-cyan-200 text-cyan-700 font-extrabold hover:bg-cyan-100"
                >
                  + Bundle Linked Set
                </button>
              )}
            </div>
          </div>
        </div>
      );
    })}
    {hasMore && (
      <button
        type="button"
        onClick={onLoadMore}
        className="w-full py-2.5 rounded-xl border border-slate-200 bg-white text-primary text-xs font-bold hover:bg-primary/5 transition-colors"
      >
        Load More Questions ({remainingCount} remaining)
      </button>
    )}
    {totalFilteredCount === 0 && (
      <p className="text-center py-16 text-xs text-slate-400">
        No questions match your filters.
      </p>
    )}
  </div>
));

const FacultyDashboard = ({ section = 'overview' }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const activeTab = section === 'tests' ? 'tests' : 'overview';

  // Preserve compatibility for any old bookmark to /faculty/dashboard?tab=tests
  useEffect(() => {
    if (section === 'overview' && searchParams.get('tab') === 'tests') {
      navigate('/faculty/tests', { replace: true });
    }
  }, [section, searchParams, navigate]);

  const [tests, setTests] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [questionsLoaded, setQuestionsLoaded] = useState(false);
  const [attempts, setAttempts] = useState([]);
  const [allStudents, setAllStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState(null);

  // Create Test Modal States
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showPreviewQs, setShowPreviewQs] = useState(false);
  const [testTitle, setTestTitle] = useState('');
  const [testDesc, setTestDesc] = useState('');
  const [testDuration, setTestDuration] = useState(20);
  const [testCategory, setTestCategory] = useState('Quantitative Aptitude');
  const [selectedQs, setSelectedQs] = useState([]);
  const [testSchedule, setTestSchedule] = useState('');
  const [testDeadline, setTestDeadline] = useState('');
  const [negativeMarkingEnabled, setNegativeMarkingEnabled] = useState(true);
  const [allowReview, setAllowReview] = useState(true);

  const facultyDept = user?.department?.trim() || '';
  const isGeneralOrAdmin =
    !facultyDept ||
    facultyDept.toLowerCase() === 'general' ||
    facultyDept.toLowerCase() === 'all' ||
    facultyDept.toLowerCase() === 'other' ||
    user?.role === 'admin';

  const [targetDepartment, setTargetDepartment] = useState(facultyDept || 'All');
  const [assignToAll, setAssignToAll] = useState(true);
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [modalError, setModalError] = useState('');
  const [modalSuccess, setModalSuccess] = useState('');

  // Question picker search/filter inside modal
  const [qSearch, setQSearch] = useState('');
  const [qFilterCat, setQFilterCat] = useState('Quantitative Aptitude');
  const [qFilterTopic, setQFilterTopic] = useState('all');
  const [qFilterSubtopic, setQFilterSubtopic] = useState('all');
  const [qFilterDiff, setQFilterDiff] = useState('all');
  const [qFilterMarks, setQFilterMarks] = useState('all');
  const [qFilterSelected, setQFilterSelected] = useState('all');
  const [qSortBy, setQSortBy] = useState('default');
  const [qVisibleCount, setQVisibleCount] = useState(50);
  const [showBlueprintDist, setShowBlueprintDist] = useState(false);
  const [catDistribution, setCatDistribution] = useState({
    'Quantitative Aptitude': 10,
    'Logical Reasoning': 10,
    'Verbal Ability': 5,
    'Data Interpretation': 5
  });
  const [topicRuleTopic, setTopicRuleTopic] = useState('');
  const [topicRuleCount, setTopicRuleCount] = useState(3);
  const [topicRules, setTopicRules] = useState([]);
  const [bpDifficulty, setBpDifficulty] = useState('all');

  // 3-Set Question Paper (15 Questions / Set, Randomized Order)
  const [threeSetMode, setThreeSetMode] = useState(true);
  const [paperTopic, setPaperTopic] = useState('all');
  const [selectionMode, setSelectionMode] = useState('random');
  const [generatedSets, setGeneratedSets] = useState(null);

  // Recent Submissions Performance filters
  const [recentTestFilter, setRecentTestFilter] = useState('all');
  const [recentStatusFilter, setRecentStatusFilter] = useState('all');
  const [recentStudentSearch, setRecentStudentSearch] = useState('');

  useEffect(() => {
    setTargetDepartment(isGeneralOrAdmin ? 'All' : facultyDept);
  }, [facultyDept, isGeneralOrAdmin]);

  const fetchFacultyData = async () => {
    setLoading(true);
    setDataError(null);
    try {
      const [testsList, attemptsList, usersList] = await Promise.all([
        firebaseService.getTests(),
        firebaseService.getAllAttempts(),
        firebaseService.getUsers()
      ]);

      const authorizedTests = testsList.filter(t => {
        if (isGeneralOrAdmin) return true;
        if (t.createdBy === user?.uid) return true;
        if (!t.department) return true;
        return t.department.toLowerCase().trim() === facultyDept.toLowerCase();
      });
      setTests(authorizedTests);

      const registeredStudents = usersList.filter(u => u.role === 'student');
      setAllStudents(registeredStudents);

      const deptStudents = registeredStudents.filter(u => {
        if (isGeneralOrAdmin) return true;
        return (u.department || '').toLowerCase().trim() === facultyDept.toLowerCase();
      });
      const deptStudentIds = new Set(deptStudents.map(s => s.uid));

      const filteredAttempts = attemptsList.filter(a => {
        if (isGeneralOrAdmin) return true;
        if (a.department) return a.department.toLowerCase().trim() === facultyDept.toLowerCase();
        return deptStudentIds.has(a.userId);
      });
      setAttempts(filteredAttempts);
    } catch (err) {
      console.error('Failed to load faculty dashboard data:', err);
      setDataError({
        status: getErrorStateType(err),
        message: err.message || 'Unable to load faculty records from the database.'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) fetchFacultyData();
  }, [user?.uid]);

  // Lazy-load staff question bank only when the Create Test modal is opened
  useEffect(() => {
    if (!showCreateModal || questionsLoaded) return;
    let cancelled = false;
    (async () => {
      try {
        const qsList = await firebaseService.getQuestionsForStaff();
        if (!cancelled) {
          setQuestions(qsList.filter(q => (q.status || 'Active') === 'Active'));
          setQuestionsLoaded(true);
        }
      } catch (err) {
        if (!cancelled) {
          setModalError(err.message || 'Failed to load question bank.');
        }
      }
    })();
    return () => { cancelled = true; };
  }, [showCreateModal, questionsLoaded]);

  const handleToggleQ = useCallback((qId) => {
    setSelectedQs(prev =>
      prev.includes(qId) ? prev.filter(id => id !== qId) : [...prev, qId]
    );
  }, []);

  const handleToggleStudent = (uid) => {
    setSelectedStudents(prev =>
      prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]
    );
  };

  // Available departments from registered students
  const departmentOptions = useMemo(() => {
    const depts = new Set();
    if (facultyDept) depts.add(facultyDept);
    allStudents.forEach(s => {
      if (s.department && s.department.trim()) depts.add(s.department.trim());
    });
    return Array.from(depts).sort();
  }, [allStudents, facultyDept]);

  // Eligible students filtered by selected targetDepartment & search query
  const eligibleStudents = useMemo(() => {
    const deptNorm = (targetDepartment || '').trim().toLowerCase();
    return allStudents.filter(s => {
      if (deptNorm && deptNorm !== 'all' && deptNorm !== 'general') {
        if ((s.department || '').trim().toLowerCase() !== deptNorm) return false;
      }
      if (studentSearch) {
        const q = studentSearch.toLowerCase();
        const matchName = (s.name || '').toLowerCase().includes(q);
        const matchEmail = (s.email || '').toLowerCase().includes(q);
        const matchRoll = (s.rollNo || '').toLowerCase().includes(q);
        return matchName || matchEmail || matchRoll;
      }
      return true;
    });
  }, [allStudents, targetDepartment, studentSearch]);

  const selectedQsSet = useMemo(() => new Set(selectedQs), [selectedQs]);

  const selectedQuestionObjects = useMemo(() => {
    return questions.filter(q => selectedQsSet.has(q.id));
  }, [questions, selectedQsSet]);

  const computedTotalMarks = useMemo(() => {
    if (threeSetMode && generatedSets?.A?.length > 0) {
      const qMarks = new Map(questions.map(q => [q.id, Number(q.marks) || 4]));
      return generatedSets.A.reduce((acc, qid) => acc + (qMarks.get(qid) || 4), 0);
    }
    return selectedQuestionObjects.reduce((acc, q) => acc + (Number(q.marks) || 4), 0);
  }, [threeSetMode, generatedSets, questions, selectedQuestionObjects]);

  const shuffleIds = (arr) => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const buildThreeSetsFromPool = (poolIds, perSet = 15) => {
    const uniquePool = Array.from(new Set(poolIds));
    if (uniquePool.length < perSet) return null;

    const shuffled = shuffleIds(uniquePool);
    const sets = { A: [], B: [], C: [] };
    const keys = ['A', 'B', 'C'];

    if (shuffled.length >= perSet * 3) {
      sets.A = shuffleIds(shuffled.slice(0, perSet));
      sets.B = shuffleIds(shuffled.slice(perSet, perSet * 2));
      sets.C = shuffleIds(shuffled.slice(perSet * 2, perSet * 3));
    } else {
      // Deal disjointly first, then fill each set up to perSet from other shuffled items
      shuffled.forEach((qid, idx) => {
        const key = keys[idx % 3];
        if (sets[key].length < perSet) {
          sets[key].push(qid);
        }
      });
      keys.forEach((key) => {
        const inSet = new Set(sets[key]);
        const extras = shuffleIds(uniquePool.filter(id => !inSet.has(id)));
        while (sets[key].length < perSet && extras.length > 0) {
          sets[key].push(extras.shift());
        }
        sets[key] = shuffleIds(sets[key]);
      });
    }
    return sets;
  };

  const handleAutoPickThreeSets = () => {
    setModalError('');
    setModalSuccess('');
    const pool = questions.filter((q) => {
      const catOk = testCategory === 'Mixed' || q.category === testCategory;
      const topicOk = paperTopic === 'all' || q.topic === paperTopic;
      const diffOk = bpDifficulty === 'all' || q.difficulty === bpDifficulty;
      return catOk && topicOk && diffOk;
    });

    if (pool.length < 15) {
      return setModalError(
        `Only ${pool.length} question(s) match "${testCategory}"${paperTopic !== 'all' ? ` • "${paperTopic}"` : ''}. Need at least 15 questions (ideally 45 for 0 overlap across 3 sets).`
      );
    }

    const sets = buildThreeSetsFromPool(pool.map(q => q.id), 15);
    const unionIds = Array.from(new Set([...sets.A, ...sets.B, ...sets.C]));
    setSelectionMode('random');
    setGeneratedSets(sets);
    setSelectedQs(unionIds);
    setModalSuccess(
      pool.length >= 45
        ? 'Generated 3 completely distinct sets (Set A, Set B, Set C) with 15 randomized questions each!'
        : `Generated 3 randomized sets of 15 questions from ${pool.length} available items (add ${45 - pool.length} more for zero overlap across sets).`
    );
  };

  const handleCreateOrSaveTest = async (publishStatus) => {
    setModalError('');
    setModalSuccess('');

    if (!testTitle.trim() || !testDesc.trim()) {
      return setModalError('Please enter a test title and description.');
    }
    if (selectedQuestionObjects.length === 0) {
      return setModalError('Please select at least one valid question from the question bank.');
    }
    if (threeSetMode && selectedQuestionObjects.length < 15) {
      return setModalError('3-Set Exam Mode requires at least 15 selected questions (45 recommended so Set A, B, and C have zero overlap).');
    }
    if (Number(testDuration) < 1) {
      return setModalError('Test duration must be at least 1 minute.');
    }
    if (testSchedule && testDeadline && Date.parse(testDeadline) <= Date.parse(testSchedule)) {
      return setModalError('Availability deadline must be later than the scheduled start date/time.');
    }

    const assignedList = assignToAll ? ['all'] : selectedStudents;

    if (publishStatus === 'Active' && assignedList.length === 0) {
      return setModalError('Please select at least one eligible student (or ensure the selected department has registered students).');
    }

    const scheduledIso = testSchedule ? new Date(testSchedule).toISOString() : new Date().toISOString();
    const deadlineIso = testDeadline ? new Date(testDeadline).toISOString() : null;

    const effectivePublishStatus =
      publishStatus === 'Draft'
        ? 'Draft'
        : Date.parse(scheduledIso) > Date.now()
        ? 'Scheduled'
        : 'Active';

    let setsToSave = generatedSets;
    if (threeSetMode) {
      const selectedIds = selectedQuestionObjects.map(q => q.id);
      const selectedIdSet = new Set(selectedIds);
      const existingValid =
        setsToSave &&
        ['A', 'B', 'C'].every(k => Array.isArray(setsToSave[k]) && setsToSave[k].length === 15 && setsToSave[k].every(id => selectedIdSet.has(id)));
      if (!existingValid) {
        setsToSave = buildThreeSetsFromPool(selectedIds, 15);
      }
    }

    const newTest = {
      title: testTitle.trim(),
      description: testDesc.trim(),
      duration: Number(testDuration),
      category: testCategory,
      questions: selectedQuestionObjects.map(q => q.id),
      scheduledAt: scheduledIso,
      deadlineAt: deadlineIso,
      negativeMarkingEnabled,
      allowReview,
      randomizeOrder: true,
      threeSetMode,
      questionsPerSet: 15,
      ...(threeSetMode && setsToSave ? { questionSets: setsToSave } : {}),
      selectedTopics: paperTopic === 'all' ? [] : [paperTopic],
      selectionMode,
      status: effectivePublishStatus,
      assignedTo: assignedList,
      department: targetDepartment === 'All' ? '' : targetDepartment,
      createdBy: user.uid,
      createdByName: user.name || user.email || 'Faculty'
    };

    try {
      await firebaseService.addTest(newTest, selectedQuestionObjects);
      setModalSuccess(
        effectivePublishStatus === 'Draft'
          ? 'Examination saved as Draft.'
          : `Examination (${effectivePublishStatus}) published and assigned to ${
              assignedList.includes('all') ? 'all students' : `${assignedList.length} student(s)`
            }!`
      );

      setTestTitle('');
      setTestDesc('');
      setSelectedQs([]);
      setGeneratedSets(null);
      setPaperTopic('all');
      setSelectionMode('random');
      setTestSchedule('');
      setTestDeadline('');
      setAssignToAll(true);
      setSelectedStudents([]);
      setStudentSearch('');
      setQSearch('');
      setQFilterCat(testCategory === 'Mixed' ? 'all' : testCategory);
      setQFilterTopic('all');
      setQFilterSubtopic('all');
      setQFilterDiff('all');
      setQFilterMarks('all');
      setQFilterSelected('all');
      setQSortBy('default');
      setQVisibleCount(50);

      await fetchFacultyData();

      setTimeout(() => {
        setShowCreateModal(false);
        setModalSuccess('');
      }, 1500);
    } catch (err) {
      setModalError('Failed to save test: ' + err.message);
    }
  };

  const handleDeleteTest = async (testId) => {
    if (window.confirm('Are you sure you want to delete this test blueprint?')) {
      try {
        await firebaseService.deleteTest(testId);
        fetchFacultyData();
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handlePublishToggle = async (test) => {
    const current = test.status;
    let nextStatus = 'Active';
    if (current === 'Active' || current === 'Scheduled') {
      nextStatus = 'Draft';
    } else if (test.scheduledAt && Date.parse(test.scheduledAt) > Date.now()) {
      nextStatus = 'Scheduled';
    }
    try {
      await firebaseService.updateTest(test.id, { status: nextStatus });
      fetchFacultyData();
    } catch (err) {
      console.error(err);
    }
  };

  const availableTopics = useMemo(() => {
    const topicSet = new Set();
    questions.forEach(q => {
      if ((qFilterCat === 'all' || q.category === qFilterCat) && q.topic) {
        topicSet.add(q.topic);
      }
    });
    return Array.from(topicSet).sort();
  }, [questions, qFilterCat]);

  const availableSubtopics = useMemo(() => {
    const subSet = new Set();
    questions.forEach(q => {
      if (
        (qFilterCat === 'all' || q.category === qFilterCat) &&
        (qFilterTopic === 'all' || q.topic === qFilterTopic) &&
        q.subtopic &&
        q.subtopic !== q.topic
      ) {
        subSet.add(q.subtopic);
      }
    });
    return Array.from(subSet).sort();
  }, [questions, qFilterCat, qFilterTopic]);

  const availableMarks = useMemo(() => {
    const marksSet = new Set();
    questions.forEach(q => marksSet.add(Number(q.marks) || 4));
    return Array.from(marksSet).sort((a, b) => a - b);
  }, [questions]);

  const modalQuestions = useMemo(() => {
    const selectedSet = new Set(selectedQs);
    const searchLower = qSearch.trim().toLowerCase();
    const diffRank = { Easy: 1, Medium: 2, Hard: 3 };

    const filtered = questions.filter(q => {
      const matchSearch =
        !searchLower ||
        (q.question || '').toLowerCase().includes(searchLower) ||
        (q.topic || '').toLowerCase().includes(searchLower) ||
        (q.subtopic || '').toLowerCase().includes(searchLower) ||
        (q.category || '').toLowerCase().includes(searchLower) ||
        (Array.isArray(q.tags) && q.tags.some(t => String(t).toLowerCase().includes(searchLower)));
      const matchCat = qFilterCat === 'all' || q.category === qFilterCat;
      const matchTopic = qFilterTopic === 'all' || q.topic === qFilterTopic;
      const matchSubtopic = qFilterSubtopic === 'all' || q.subtopic === qFilterSubtopic;
      const matchDiff = qFilterDiff === 'all' || q.difficulty === qFilterDiff;
      const qMarks = Number(q.marks) || 4;
      const matchMarks = qFilterMarks === 'all' || qMarks === Number(qFilterMarks);
      const isSel = selectedSet.has(q.id);
      const matchSelected =
        qFilterSelected === 'all' ||
        (qFilterSelected === 'selected' && isSel) ||
        (qFilterSelected === 'unselected' && !isSel);
      return matchSearch && matchCat && matchTopic && matchSubtopic && matchDiff && matchMarks && matchSelected;
    });

    if (qSortBy === 'diffAsc') {
      return [...filtered].sort((a, b) => (diffRank[a.difficulty] || 2) - (diffRank[b.difficulty] || 2));
    }
    if (qSortBy === 'diffDesc') {
      return [...filtered].sort((a, b) => (diffRank[b.difficulty] || 2) - (diffRank[a.difficulty] || 2));
    }
    if (qSortBy === 'marksAsc') {
      return [...filtered].sort((a, b) => (Number(a.marks) || 4) - (Number(b.marks) || 4));
    }
    if (qSortBy === 'marksDesc') {
      return [...filtered].sort((a, b) => (Number(b.marks) || 4) - (Number(a.marks) || 4));
    }
    if (qSortBy === 'topic') {
      return [...filtered].sort((a, b) => (a.topic || '').localeCompare(b.topic || ''));
    }
    return filtered;
  }, [questions, selectedQs, qSearch, qFilterCat, qFilterTopic, qFilterSubtopic, qFilterDiff, qFilterMarks, qFilterSelected, qSortBy]);

  const handleResetQFilters = () => {
    setQSearch('');
    setQFilterCat('all');
    setQFilterTopic('all');
    setQFilterSubtopic('all');
    setQFilterDiff('all');
    setQFilterMarks('all');
    setQFilterSelected('all');
    setQSortBy('default');
    setQVisibleCount(50);
  };

  const handleBundleGroupSiblings = useCallback((groupId) => {
    if (!groupId) return;
    const siblingIds = questions
      .filter(q => (q.groupId || q.passageId || q.datasetId) === groupId)
      .map(q => q.id);
    if (siblingIds.length > 0) {
      setSelectedQs(prev => Array.from(new Set([...prev, ...siblingIds])));
    }
  }, [questions]);

  const uniqueTopicsForRules = useMemo(
    () => Array.from(new Set(questions.map(q => q.topic).filter(Boolean))).sort(),
    [questions]
  );

  const visibleModalQuestions = useMemo(
    () => modalQuestions.slice(0, qVisibleCount),
    [modalQuestions, qVisibleCount]
  );

  const handleLoadMoreModalQs = useCallback(() => {
    setQVisibleCount(v => v + 50);
  }, []);

  const handleGenerateBlueprint = () => {
    setModalError('');
    const chosen = [];
    const chosenSet = new Set();
    const shortfalls = [];
    const matchesDiff = (q) => bpDifficulty === 'all' || q.difficulty === bpDifficulty;

    const pickWithGroupIntegrity = (pool, needed, label) => {
      if (needed <= 0) return;
      const availableUnpicked = pool.filter(q => !chosenSet.has(q.id));
      if (availableUnpicked.length < needed) {
        shortfalls.push(`${label}: requested ${needed}, only ${availableUnpicked.length} available`);
        return;
      }
      const shuffled = [...availableUnpicked].sort(() => Math.random() - 0.5);
      let added = 0;
      for (const candidate of shuffled) {
        if (added >= needed) break;
        if (chosenSet.has(candidate.id)) continue;
        const gid = candidate.groupId || candidate.passageId || candidate.datasetId;
        if (gid) {
          const siblings = questions.filter(
            q => (q.groupId || q.passageId || q.datasetId) === gid && !chosenSet.has(q.id)
          );
          if (siblings.length > 0 && added + siblings.length <= needed + 2) {
            siblings.forEach(s => {
              chosenSet.add(s.id);
              chosen.push(s.id);
            });
            added += siblings.length;
            continue;
          }
        }
        chosenSet.add(candidate.id);
        chosen.push(candidate.id);
        added += 1;
      }
    };

    // 1. Honor explicit topic rules first
    topicRules.forEach(rule => {
      const pool = questions.filter(q => q.topic === rule.topic && matchesDiff(q));
      pickWithGroupIntegrity(pool, Number(rule.count) || 0, `Topic "${rule.topic}"`);
    });

    // 2. Fill remaining targets per category (never substituting across categories)
    FORMAL_EXAM_CATEGORY_NAMES.forEach(catName => {
      const target = Number(catDistribution[catName]) || 0;
      const alreadyInCat = chosen.filter(id => questions.find(q => q.id === id)?.category === catName).length;
      const remaining = Math.max(0, target - alreadyInCat);
      if (remaining <= 0) return;
      const pool = questions.filter(q => q.category === catName && matchesDiff(q));
      pickWithGroupIntegrity(pool, remaining, `${catName}${bpDifficulty !== 'all' ? ` (${bpDifficulty})` : ''}`);
    });

    if (shortfalls.length > 0) {
      return setModalError(
        `Insufficient questions in bank (never substituted across categories): ${shortfalls.join('; ')}.`
      );
    }
    if (chosen.length === 0) {
      return setModalError('No matching questions found in the question bank for the configured distribution.');
    }
    setSelectedQs(chosen);
  };

  const selectedCategoryCounts = useMemo(() => {
    const counts = {};
    selectedQuestionObjects.forEach(q => {
      counts[q.category] = (counts[q.category] || 0) + 1;
    });
    return counts;
  }, [selectedQuestionObjects]);

  const handleSelectAllFiltered = () => {
    setSelectedQs(prev => Array.from(new Set([...prev, ...modalQuestions.map(q => q.id)])));
  };

  const handleQuickAddRandom = (count) => {
    const selectedSet = new Set(selectedQs);
    const pool = modalQuestions.filter(q => !selectedSet.has(q.id));
    if (pool.length === 0) return;
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    const picked = shuffled.slice(0, count).map(q => q.id);
    setSelectedQs(prev => [...prev, ...picked]);
  };

  const recentTestOptions = useMemo(() => {
    const map = new Map();
    tests.forEach(t => {
      if (t.id) map.set(t.id, { key: t.id, label: t.title || t.id, count: 0 });
    });
    attempts.forEach(att => {
      const k = att.testId || att.testTitle || 'unknown';
      const existing = map.get(k);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(k, { key: k, label: att.testTitle || k, count: 1 });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [tests, attempts]);

  const filteredRecentAttempts = useMemo(() => {
    const sLower = recentStudentSearch.trim().toLowerCase();
    return [...attempts]
      .sort((a, b) => (Date.parse(b.submittedAt || 0) || 0) - (Date.parse(a.submittedAt || 0) || 0))
      .filter(att => {
        const keyMatch =
          recentTestFilter === 'all' ||
          att.testId === recentTestFilter ||
          att.testTitle === recentTestFilter;
        const statusMatch =
          recentStatusFilter === 'all' ||
          (recentStatusFilter === 'terminated'
            ? att.status === 'Terminated – Rule Violation'
            : att.status === 'Completed');
        const resolvedName = (
          att.userName ||
          allStudents.find(s => s.uid === att.userId)?.name ||
          att.userId ||
          ''
        ).toLowerCase();
        const searchMatch = !sLower || resolvedName.includes(sLower) || (att.testTitle || '').toLowerCase().includes(sLower);
        return keyMatch && statusMatch && searchMatch;
      });
  }, [attempts, recentTestFilter, recentStatusFilter, recentStudentSearch, allStudents]);

  const totalTests = tests.length;
  const activeTests = tests.filter(t => ['Active', 'Scheduled'].includes(computeTestLifecycleStatus(t))).length;
  const completedAttempts = attempts.filter(a => a.status === 'Completed');
  const classAttempts = attempts.length;
  const averageGrade = completedAttempts.length > 0
    ? Math.round(completedAttempts.reduce((acc, curr) => acc + (Number(curr.percentage) || 0), 0) / completedAttempts.length)
    : 0;

  return (
    <div className="space-y-8 pb-10">

      {/* Title Header bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="text-left">
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
            {activeTab === 'tests' ? `Tests and assignments (${tests.length})` : 'Faculty workspace'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {activeTab === 'tests'
              ? 'Create timed examinations from question banks, assign eligible students, and manage publication.'
              : 'Overview of departmental examinations, student participation, and recent submissions.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeTab === 'overview' && (
            <button
              type="button"
              onClick={() => navigate('/faculty/tests')}
              className="key text-xs"
            >
              Manage tests ({tests.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => { setModalError(''); setModalSuccess(''); setShowCreateModal(true); }}
            className="key key--primary text-xs"
          >
            <FiPlus aria-hidden="true" className="w-4 h-4" />
            <span>Create new examination</span>
          </button>
        </div>
      </div>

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
          onRetry={fetchFacultyData}
        />
      ) : (
        <div className="text-left">

          {/* VIEW 1: ANALYTICS SUMMARY */}
          {activeTab === 'overview' && (
            <div className="space-y-8">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
                {[
                  { label: 'Total Assessments', value: totalTests, icon: FiBook, color: 'text-primary bg-blue-500/10' },
                  { label: 'Published / Scheduled', value: activeTests, icon: FiCheckCircle, color: 'text-success bg-emerald-500/10' },
                  { label: 'Student Attempts', value: classAttempts, icon: FiUsers, color: 'text-secondary bg-purple-500/10' },
                  { label: 'Completed Avg Score', value: `${averageGrade}%`, icon: FiActivity, color: 'text-cyan-500 bg-cyan-500/10' }
                ].map((stat, idx) => {
                  const Icon = stat.icon;
                  return (
                    <div key={idx} className="glass p-5 rounded-2xl border border-slate-200/50 shadow-premium flex items-center space-x-4">
                      <div className={`p-3 rounded-xl shrink-0 ${stat.color}`}>
                        <Icon className="w-5.5 h-5.5" />
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1 leading-none">{stat.label}</p>
                        <h3 className="text-2xl font-extrabold text-slate-800 leading-none">{stat.value}</h3>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-800">Recent Submissions Performance</h2>
                    <p className="text-xs text-slate-500">
                      Showing <strong className="text-slate-700">{filteredRecentAttempts.length}</strong> of {attempts.length} submission(s)
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <FiSearch className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={recentStudentSearch}
                        onChange={e => setRecentStudentSearch(e.target.value)}
                        placeholder="Filter by student..."
                        className="pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 placeholder-slate-400 focus:outline-none focus:border-primary"
                      />
                    </div>
                    <select
                      value={recentTestFilter}
                      onChange={e => setRecentTestFilter(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-primary"
                    >
                      <option value="all">All Tests ({attempts.length})</option>
                      {recentTestOptions.map(opt => (
                        <option key={opt.key} value={opt.key}>
                          {opt.label} ({opt.count})
                        </option>
                      ))}
                    </select>
                    <select
                      value={recentStatusFilter}
                      onChange={e => setRecentStatusFilter(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-primary"
                    >
                      <option value="all">All Statuses</option>
                      <option value="completed">Completed</option>
                      <option value="terminated">Terminated</option>
                    </select>
                    {(recentTestFilter !== 'all' || recentStatusFilter !== 'all' || recentStudentSearch) && (
                      <button
                        type="button"
                        onClick={() => {
                          setRecentTestFilter('all');
                          setRecentStatusFilter('all');
                          setRecentStudentSearch('');
                        }}
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-600"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
                <div className="glass rounded-3xl border border-slate-200/60 overflow-hidden shadow-premium">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left text-slate-500">
                      <thead className="text-xs text-slate-450 bg-slate-50 border-b border-slate-100 font-bold uppercase">
                        <tr>
                          <th className="px-6 py-4">Student</th>
                          <th className="px-6 py-4">Assessment Title</th>
                          <th className="px-6 py-4 text-center">Status</th>
                          <th className="px-6 py-4 text-center">Score</th>
                          <th className="px-6 py-4 text-center">Accuracy</th>
                          <th className="px-6 py-4 text-right">Submitted</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRecentAttempts.map(att => {
                          const isTerminated = att.status === 'Terminated – Rule Violation';
                          return (
                            <tr key={att.id} className="hover:bg-slate-55/20 transition-colors">
                              <td className="px-6 py-4 font-bold text-slate-800">
                                {att.userName || allStudents.find(s => s.uid === att.userId)?.name || att.userId || '—'}
                              </td>
                              <td className="px-6 py-4 font-semibold">{att.testTitle}</td>
                              <td className="px-6 py-4 text-center">
                                {isTerminated ? (
                                  <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase bg-rose-500/10 text-rose-600 border border-rose-200">
                                    Terminated – Rule Violation
                                  </span>
                                ) : (
                                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-emerald-500/10 text-emerald-600">
                                    Completed
                                  </span>
                                )}
                              </td>
                              <td className="px-6 py-4 text-center font-bold text-slate-800">{att.score}/{att.totalMarks}</td>
                              <td className="px-6 py-4 text-center">
                                <span className="inline-block px-2 py-0.5 rounded bg-emerald-500/10 text-success text-xs font-bold">
                                  {att.accuracy}%
                                </span>
                              </td>
                              <td className="px-6 py-4 text-right text-xs text-slate-450">
                                {new Date(att.submittedAt).toLocaleDateString()}
                              </td>
                            </tr>
                          );
                        })}
                        {filteredRecentAttempts.length === 0 && (
                          <tr>
                            <td colSpan="6" className="px-6 py-10 text-center text-slate-400">
                              {attempts.length === 0
                                ? 'No examination attempts recorded yet.'
                                : 'No submissions match the selected test or status filter.'}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VIEW 2: MANAGE TESTS */}
          {activeTab === 'tests' && (
            tests.length === 0 ? (
              <DataStateBanner
                status="empty"
                title="No Tests Available Yet"
                message="You haven't created or published any examinations yet. Click 'Create New Examination' to build one."
                actionLabel="Create New Examination"
                onAction={() => setShowCreateModal(true)}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {tests.map(test => {
                  const lifecycle = computeTestLifecycleStatus(test);
                  const badgeStyle =
                    lifecycle === 'Active' ? 'bg-emerald-500/10 text-success' :
                    lifecycle === 'Scheduled' ? 'bg-blue-500/10 text-primary' :
                    lifecycle === 'Expired' ? 'bg-rose-500/10 text-rose-500' :
                    'bg-slate-100 text-slate-500';
                  return (
                    <div key={test.id} className="glass p-6 rounded-3xl border border-slate-200/50 shadow-premium hover:shadow-md transition-all flex flex-col justify-between">
                      <div>
                        <div className="flex justify-between items-center mb-4">
                          <span className="text-[10px] px-2.5 py-1 rounded-full bg-primary/10 text-primary font-bold uppercase tracking-wider">
                            {test.category}
                          </span>
                          <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wide ${badgeStyle}`}>
                            {lifecycle}
                          </span>
                        </div>

                        <h3 className="text-base font-extrabold text-slate-850 line-clamp-1 mb-2">
                          {test.title}
                        </h3>
                        <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-4">
                          {test.description}
                        </p>

                        <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-bold text-slate-500 border-t border-slate-100 pt-4 mb-4">
                          <div>
                            <p className="text-slate-400 uppercase font-medium">Duration</p>
                            <p className="text-sm font-extrabold text-slate-800 mt-1">{test.duration} min</p>
                          </div>
                          <div>
                            <p className="text-slate-400 uppercase font-medium">Questions</p>
                            <p className="text-sm font-extrabold text-slate-800 mt-1">{test.totalQuestions || (test.questions || []).length}</p>
                          </div>
                          <div>
                            <p className="text-slate-400 uppercase font-medium">Total Marks</p>
                            <p className="text-sm font-extrabold text-slate-800 mt-1">{test.marks} pts</p>
                          </div>
                        </div>

                        <div className="space-y-1 text-[10px] text-slate-500 font-semibold mb-5">
                          <div className="flex items-center space-x-1.5">
                            <FiUserCheck className="w-3.5 h-3.5 text-primary" />
                            <span>
                              {Array.isArray(test.assignedTo) && test.assignedTo.includes('all')
                                ? 'Assigned to all eligible students'
                                : Array.isArray(test.assignedTo) && test.assignedTo.length > 0
                                ? `Assigned to ${test.assignedTo.length} student${test.assignedTo.length > 1 ? 's' : ''}`
                                : 'Not yet assigned'}
                              {test.department ? ` • ${test.department}` : ''}
                            </span>
                          </div>
                          {test.scheduledAt && (
                            <div className="flex items-center space-x-1.5">
                              <FiCalendar className="w-3.5 h-3.5 text-slate-400" />
                              <span>Start: {new Date(test.scheduledAt).toLocaleString()}</span>
                            </div>
                          )}
                          {test.deadlineAt && (
                            <div className="flex items-center space-x-1.5">
                              <FiClock className="w-3.5 h-3.5 text-slate-400" />
                              <span>Deadline: {new Date(test.deadlineAt).toLocaleString()}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex space-x-3">
                        <button
                          onClick={() => handlePublishToggle(test)}
                          className={`flex-1 py-3 text-xs font-semibold rounded-xl border transition-all ${['Active', 'Scheduled'].includes(test.status) ? 'border-amber-500/20 hover:bg-amber-500/10 text-amber-600' : 'bg-primary text-white border-transparent'}`}
                        >
                          {['Active', 'Scheduled'].includes(test.status) ? 'Unpublish to Draft' : 'Publish Test'}
                        </button>
                        <button
                          onClick={() => handleDeleteTest(test.id)}
                          className="p-3 bg-rose-500/10 border border-rose-500/10 text-danger hover:bg-rose-500 hover:text-white rounded-xl transition-all"
                          title="Delete Test Blueprint"
                        >
                          <FiTrash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}

        </div>
      )}

      {/* CREATE TEST BLUEPRINT MODAL */}
      <AnimatePresence>
        {showCreateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
              onClick={() => setShowCreateModal(false)}
            ></motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-4xl w-full bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-2xl z-10 text-left overflow-y-auto max-h-[88vh] scrollbar-thin"
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-extrabold text-slate-800 flex items-center space-x-2">
                  <FiFolderPlus className="text-primary w-6 h-6" />
                  <span>Create & Assign Institutional Examination</span>
                </h3>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="p-1 px-3 text-slate-400 hover:text-slate-700 text-xs font-bold"
                >
                  Close
                </button>
              </div>

              {modalError && (
                <div className="mb-4 p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-danger text-xs flex items-center space-x-2">
                  <FiPlus className="w-4 h-4 shrink-0 rotate-45 text-danger" />
                  <span>{modalError}</span>
                </div>
              )}
              {modalSuccess && (
                <div className="mb-4 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs flex items-center space-x-2">
                  <FiCheckCircle className="w-4 h-4 shrink-0 text-emerald-500" />
                  <span>{modalSuccess}</span>
                </div>
              )}

              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Test Title</label>
                    <input
                      type="text"
                      value={testTitle}
                      onChange={(e) => setTestTitle(e.target.value)}
                      placeholder="e.g. Placement Diagnostic — Quant & Logic"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-850"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Aptitude Category</label>
                    <select
                      value={testCategory}
                      onChange={(e) => {
                        const nextCat = e.target.value;
                        setTestCategory(nextCat);
                        setQFilterCat(nextCat === 'Mixed' ? 'all' : nextCat);
                        setQFilterTopic('all');
                        setQFilterSubtopic('all');
                        setQVisibleCount(50);
                      }}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-850"
                    >
                      {EXAM_ELIGIBLE_CATEGORIES.map(c => (
                        <option key={c.id} value={c.name}>{c.name}</option>
                      ))}
                      <option value="Mixed">Mixed (Multi-Category Placement Test)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Duration (minutes)</label>
                    <input
                      type="number"
                      value={testDuration}
                      onChange={(e) => setTestDuration(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-850"
                      min="1"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Scheduled Start</label>
                    <input
                      type="datetime-local"
                      value={testSchedule}
                      onChange={(e) => setTestSchedule(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-850"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Availability Deadline</label>
                    <input
                      type="datetime-local"
                      value={testDeadline}
                      onChange={(e) => setTestDeadline(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-850"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Test Description & Instructions</label>
                  <textarea
                    value={testDesc}
                    onChange={(e) => setTestDesc(e.target.value)}
                    placeholder="Provide exam details, syllabus coverage, and grading guidelines..."
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-850 h-20"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex items-center space-x-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={negativeMarkingEnabled}
                      onChange={e => setNegativeMarkingEnabled(e.target.checked)}
                      className="w-4 h-4 accent-primary"
                    />
                    <div>
                      <p className="text-xs font-bold text-slate-800">Enable Negative Marking</p>
                      <p className="text-[10px] text-slate-500">Deduct each question's configured negativeMarks on wrong answers.</p>
                    </div>
                  </label>
                  <label className="flex items-center space-x-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowReview}
                      onChange={e => setAllowReview(e.target.checked)}
                      className="w-4 h-4 accent-primary"
                    />
                    <div>
                      <p className="text-xs font-bold text-slate-800">Allow Post-Exam Solution Review</p>
                      <p className="text-[10px] text-slate-500">Students can inspect correct answers only after submission.</p>
                    </div>
                  </label>
                </div>

                {/* SELECT QUESTIONS FROM BANK */}
                <div className="space-y-3">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">
                      Select Questions ({selectedQuestionObjects.length} selected{threeSetMode && generatedSets?.A?.length ? ' pool' : ''} • {threeSetMode && generatedSets?.A?.length ? 'Marks per Set' : 'Total Marks'}: {computedTotalMarks})
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setShowBlueprintDist(v => !v)}
                        className="text-xs font-bold text-secondary hover:underline"
                      >
                        {showBlueprintDist ? 'Hide Auto-Distribution' : 'Configure Category/Topic Blueprint'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowPreviewQs(!showPreviewQs)}
                        className="text-xs font-bold text-primary hover:underline flex items-center space-x-1"
                      >
                        <FiEye className="w-3.5 h-3.5" />
                        <span>{showPreviewQs ? 'Hide Selected Preview' : `Preview Selected (${selectedQuestionObjects.length})`}</span>
                      </button>
                      <span className="text-[10px] text-slate-400 font-bold">
                        {modalQuestions.length} of {questions.length} shown
                      </span>
                    </div>
                  </div>

                  {Object.keys(selectedCategoryCounts).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(selectedCategoryCounts).map(([cat, cnt]) => (
                        <span key={cat} className="text-[10px] px-2.5 py-0.5 rounded-full bg-primary/10 text-primary font-bold">
                          {cat}: {cnt}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Topic-Based 3-Set Question Paper (15 Qs/Set, Randomized) */}
                  <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200/80 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-slate-800">
                          3-Set Randomized Question Paper (Set A, Set B, Set C • 15 Qs Each)
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Prevents neighboring students from getting the same questions and randomizes question order per student.
                        </p>
                      </div>
                      <label className="inline-flex items-center space-x-2 text-xs font-bold text-indigo-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={threeSetMode}
                          onChange={(e) => {
                            setThreeSetMode(e.target.checked);
                            if (!e.target.checked) setGeneratedSets(null);
                          }}
                          className="rounded text-primary"
                        />
                        <span>Enable 3-Set Mode</span>
                      </label>
                    </div>

                    {threeSetMode && (
                      <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        <select
                          value={paperTopic}
                          onChange={(e) => {
                            setPaperTopic(e.target.value);
                            setQFilterTopic(e.target.value);
                          }}
                          className="px-3 py-2 rounded-xl border border-indigo-200 bg-white text-xs font-semibold text-slate-700"
                        >
                          <option value="all">All Topics in {testCategory}</option>
                          {Array.from(
                            new Set(
                              questions
                                .filter(q => testCategory === 'Mixed' || q.category === testCategory)
                                .map(q => q.topic)
                                .filter(Boolean)
                            )
                          )
                            .sort()
                            .map(t => (
                              <option key={t} value={t}>{t}</option>
                            ))}
                        </select>

                        <button
                          type="button"
                          onClick={handleAutoPickThreeSets}
                          className="px-3.5 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-dark transition-colors"
                        >
                          Auto-Pick 3 Random Sets (15 Qs each)
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectionMode('manual');
                            if (selectedQuestionObjects.length >= 15) {
                              const sets = buildThreeSetsFromPool(selectedQuestionObjects.map(q => q.id), 15);
                              setGeneratedSets(sets);
                            }
                          }}
                          className={`px-3 py-2 rounded-xl border text-xs font-bold transition-colors ${
                            selectionMode === 'manual'
                              ? 'bg-white border-primary text-primary'
                              : 'bg-white border-slate-200 text-slate-600'
                          }`}
                        >
                          Manual Selection ({selectedQuestionObjects.length} picked)
                        </button>

                        {generatedSets && (
                          <div className="flex flex-wrap gap-1.5 w-full pt-1">
                            {['A', 'B', 'C'].map(k => (
                              <span key={k} className="text-[10px] px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                                Set {k}: {generatedSets[k]?.length || 0} Qs (Shuffled)
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {showBlueprintDist && (
                    <div className="p-4 rounded-2xl bg-purple-50/40 border border-purple-200/70 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold text-slate-800">Dynamic Category, Topic & Difficulty Blueprint Builder</p>
                          <p className="text-[10px] text-slate-500">Auto-picks balanced questions across eligible categories while keeping linked passages & DI datasets intact.</p>
                        </div>
                        <div className="flex items-center space-x-2">
                          <select
                            value={bpDifficulty}
                            onChange={e => setBpDifficulty(e.target.value)}
                            className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
                          >
                            <option value="all">Mixed Difficulty</option>
                            <option value="Easy">Easy Only</option>
                            <option value="Medium">Medium Only</option>
                            <option value="Hard">Hard Only</option>
                          </select>
                          <button
                            type="button"
                            onClick={handleGenerateBlueprint}
                            className="px-3.5 py-2 rounded-xl bg-secondary hover:opacity-90 text-white text-xs font-bold"
                          >
                            Generate Balanced Set
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {FORMAL_EXAM_CATEGORY_NAMES.map(catName => {
                          const availCount = questions.filter(q => q.category === catName && (bpDifficulty === 'all' || q.difficulty === bpDifficulty)).length;
                          return (
                            <div key={catName} className="bg-white p-2.5 rounded-xl border border-slate-200">
                              <label className="block text-[10px] font-bold text-slate-600 truncate" title={catName}>
                                {catName} ({availCount})
                              </label>
                              <input
                                type="number"
                                min="0"
                                max={availCount}
                                value={catDistribution[catName] ?? 0}
                                onChange={e => setCatDistribution(prev => ({ ...prev, [catName]: Math.max(0, Number(e.target.value) || 0) }))}
                                className="mt-1 w-full px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-800"
                              />
                            </div>
                          );
                        })}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <select
                          value={topicRuleTopic}
                          onChange={e => setTopicRuleTopic(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                        >
                          <option value="">Add specific topic target (optional)...</option>
                          {uniqueTopicsForRules.map(t => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min="1"
                          max="50"
                          value={topicRuleCount}
                          onChange={e => setTopicRuleCount(Math.max(1, Number(e.target.value) || 1))}
                          className="w-16 px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold"
                        />
                        <button
                          type="button"
                          disabled={!topicRuleTopic}
                          onClick={() => {
                            if (!topicRuleTopic) return;
                            setTopicRules(prev => [...prev.filter(r => r.topic !== topicRuleTopic), { topic: topicRuleTopic, count: topicRuleCount }]);
                            setTopicRuleTopic('');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-white border border-purple-200 text-purple-700 text-xs font-bold disabled:opacity-40"
                        >
                          + Add Topic Rule
                        </button>
                        {topicRules.map(rule => (
                          <span key={rule.topic} className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full bg-white border border-purple-200 text-[10px] font-bold text-purple-700">
                            <span>{rule.topic}: {rule.count}</span>
                            <button type="button" onClick={() => setTopicRules(prev => prev.filter(r => r.topic !== rule.topic))} className="text-rose-500 font-extrabold ml-1">×</button>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {showPreviewQs && selectedQuestionObjects.length > 0 && (
                    <div className="p-4 rounded-2xl bg-blue-50/50 border border-blue-200 space-y-2 max-h-48 overflow-y-auto">
                      <p className="text-[10px] font-bold uppercase text-primary">Selected Questions Preview</p>
                      {selectedQuestionObjects.map((q, idx) => (
                        <div key={q.id} className="text-xs bg-white p-2.5 rounded-xl border border-blue-100 flex justify-between gap-2">
                          <span className="font-semibold text-slate-800">
                            {idx + 1}. {q.question}
                          </span>
                          <span className="text-[10px] text-slate-500 shrink-0">
                            +{q.marks || 4} / -{negativeMarkingEnabled ? (q.negativeMarks || 0) : 0}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={qSearch}
                        onChange={e => { setQSearch(e.target.value); setQVisibleCount(50); }}
                        placeholder="Search question, topic, subtopic, or tags..."
                        className="flex-1 min-w-52 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-primary"
                      />
                      <select
                        value={qFilterCat}
                        onChange={e => { setQFilterCat(e.target.value); setQFilterTopic('all'); setQFilterSubtopic('all'); setQVisibleCount(50); }}
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
                      >
                        <option value="all">All Categories</option>
                        {EXAM_ELIGIBLE_CATEGORIES.map(c => (
                          <option key={c.id} value={c.name}>{c.name}</option>
                        ))}
                      </select>
                      <select
                        value={qFilterTopic}
                        onChange={e => { setQFilterTopic(e.target.value); setQFilterSubtopic('all'); setQVisibleCount(50); }}
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
                      >
                        <option value="all">All Topics ({availableTopics.length})</option>
                        {availableTopics.map(t => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
                      {availableSubtopics.length > 0 && (
                        <select
                          value={qFilterSubtopic}
                          onChange={e => { setQFilterSubtopic(e.target.value); setQVisibleCount(50); }}
                          className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
                        >
                          <option value="all">All Subtopics ({availableSubtopics.length})</option>
                          {availableSubtopics.map(st => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      )}
                      <select
                        value={qFilterDiff}
                        onChange={e => { setQFilterDiff(e.target.value); setQVisibleCount(50); }}
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
                      >
                        <option value="all">All Difficulties</option>
                        <option value="Easy">Easy</option>
                        <option value="Medium">Medium</option>
                        <option value="Hard">Hard</option>
                      </select>
                      <select
                        value={qFilterMarks}
                        onChange={e => { setQFilterMarks(e.target.value); setQVisibleCount(50); }}
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
                      >
                        <option value="all">All Marks</option>
                        {availableMarks.map(m => (
                          <option key={m} value={String(m)}>+{m} Marks</option>
                        ))}
                      </select>
                      <select
                        value={qFilterSelected}
                        onChange={e => { setQFilterSelected(e.target.value); setQVisibleCount(50); }}
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
                      >
                        <option value="all">All Status</option>
                        <option value="selected">Selected Only ({selectedQs.length})</option>
                        <option value="unselected">Unselected Only</option>
                      </select>
                      <select
                        value={qSortBy}
                        onChange={e => setQSortBy(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none"
                      >
                        <option value="default">Sort: Default</option>
                        <option value="topic">Sort: Topic (A-Z)</option>
                        <option value="diffAsc">Sort: Easy → Hard</option>
                        <option value="diffDesc">Sort: Hard → Easy</option>
                        <option value="marksDesc">Sort: Highest Marks</option>
                        <option value="marksAsc">Sort: Lowest Marks</option>
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase text-slate-400 mr-1">Quick Pick:</span>
                        {[5, 10, 20, 30].map(cnt => (
                          <button
                            key={cnt}
                            type="button"
                            disabled={modalQuestions.length === 0}
                            onClick={() => handleQuickAddRandom(cnt)}
                            className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary hover:bg-primary hover:text-white font-bold transition-colors disabled:opacity-40"
                          >
                            +{cnt} Random
                          </button>
                        ))}
                        {modalQuestions.length > 0 && modalQuestions.length <= 100 && (
                          <button
                            type="button"
                            onClick={handleSelectAllFiltered}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 hover:bg-emerald-600 hover:text-white font-bold transition-colors"
                          >
                            Select All Filtered ({modalQuestions.length})
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {(qSearch || qFilterCat !== 'all' || qFilterTopic !== 'all' || qFilterSubtopic !== 'all' || qFilterDiff !== 'all' || qFilterMarks !== 'all' || qFilterSelected !== 'all' || qSortBy !== 'default') && (
                          <button
                            type="button"
                            onClick={handleResetQFilters}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 font-semibold"
                          >
                            Reset Filters
                          </button>
                        )}
                        {selectedQs.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedQs([])}
                            className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-500 font-semibold hover:bg-rose-100 transition-all"
                          >
                            Clear Selected ({selectedQs.length})
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <ModalQuestionList
                    visibleQuestions={visibleModalQuestions}
                    selectedSet={selectedQsSet}
                    negativeMarkingEnabled={negativeMarkingEnabled}
                    onToggleQ={handleToggleQ}
                    onBundleGroup={handleBundleGroupSiblings}
                    hasMore={modalQuestions.length > qVisibleCount}
                    remainingCount={modalQuestions.length - qVisibleCount}
                    onLoadMore={handleLoadMoreModalQs}
                    totalFilteredCount={modalQuestions.length}
                  />
                </div>

                {/* DEPARTMENT & STUDENT ASSIGNMENT */}
                <div className="space-y-3 border-t border-slate-100 pt-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                        Target Department
                      </label>
                      <select
                        value={targetDepartment}
                        disabled={!isGeneralOrAdmin}
                        onChange={(e) => { setTargetDepartment(e.target.value); setSelectedStudents([]); }}
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 disabled:bg-slate-100"
                      >
                        {isGeneralOrAdmin && <option value="All">All Departments</option>}
                        {departmentOptions.map(d => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                        Search Eligible Students
                      </label>
                      <div className="relative">
                        <FiSearch className="absolute left-3 top-3 text-slate-400 w-3.5 h-3.5" />
                        <input
                          type="text"
                          value={studentSearch}
                          onChange={(e) => setStudentSearch(e.target.value)}
                          placeholder="Name, email, or roll number..."
                          className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div
                      onClick={() => { setAssignToAll(true); setSelectedStudents([]); }}
                      className={`flex items-center space-x-3 p-3 rounded-xl border cursor-pointer transition-all ${assignToAll ? 'bg-primary/5 border-primary text-primary' : 'border-slate-200 text-slate-600 bg-white'}`}
                    >
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${assignToAll ? 'border-primary' : 'border-slate-300'}`}>
                        {assignToAll && <div className="w-2 h-2 rounded-full bg-primary" />}
                      </div>
                      <div>
                        <p className="text-xs font-bold">All Eligible Students ({targetDepartment === 'All' ? allStudents.length : eligibleStudents.length})</p>
                        <p className="text-[10px] text-slate-400">Assign to every registered student in scope</p>
                      </div>
                    </div>

                    <div
                      onClick={() => setAssignToAll(false)}
                      className={`flex items-center space-x-3 p-3 rounded-xl border cursor-pointer transition-all ${!assignToAll ? 'bg-primary/5 border-primary text-primary' : 'border-slate-200 text-slate-600 bg-white'}`}
                    >
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${!assignToAll ? 'border-primary' : 'border-slate-300'}`}>
                        {!assignToAll && <div className="w-2 h-2 rounded-full bg-primary" />}
                      </div>
                      <div>
                        <p className="text-xs font-bold">Select Individual Students ({selectedStudents.length} chosen)</p>
                        <p className="text-[10px] text-slate-400">Pick specific students from the list below</p>
                      </div>
                    </div>
                  </div>

                  {!assignToAll && (
                    <div className="border border-slate-200 rounded-2xl p-3 max-h-48 overflow-y-auto space-y-2 bg-slate-50/50">
                      <div className="flex justify-between items-center pb-1 border-b border-slate-200 text-[10px] font-bold text-slate-500">
                        <span>Showing {eligibleStudents.length} eligible student(s)</span>
                        <div className="space-x-2">
                          <button
                            type="button"
                            onClick={() => setSelectedStudents(eligibleStudents.map(s => s.uid))}
                            className="text-primary hover:underline"
                          >
                            Select All Shown
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedStudents([])}
                            className="text-rose-500 hover:underline"
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                      {eligibleStudents.length === 0 && (
                        <p className="text-xs text-center text-slate-400 py-4">No registered student accounts match this department/search.</p>
                      )}
                      {eligibleStudents.map(s => {
                        const checked = selectedStudents.includes(s.uid);
                        return (
                          <div
                            key={s.uid}
                            onClick={() => handleToggleStudent(s.uid)}
                            className={`flex items-center space-x-3 p-2.5 rounded-xl border cursor-pointer transition-all text-xs font-semibold ${checked ? 'bg-primary/5 border-primary text-primary' : 'bg-white border-slate-200 text-slate-700'}`}
                          >
                            <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${checked ? 'bg-primary border-primary text-white' : 'border-slate-300'}`}>
                              {checked && <FiCheck className="w-2.5 h-2.5" />}
                            </div>
                            <UserAvatar name={s.name} src={s.avatar} size="sm" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate">{s.name}</p>
                              <p className="text-[10px] text-slate-400 truncate">{s.email}</p>
                            </div>
                            <span className="text-[10px] text-slate-400 font-mono">{s.rollNo || s.department || ''}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Assignment Review Summary */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <span className="text-[10px] uppercase text-slate-400 font-bold block">Questions</span>
                    <strong className="text-slate-800">{selectedQuestionObjects.length}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-slate-400 font-bold block">Maximum Marks</span>
                    <strong className="text-slate-800">{computedTotalMarks} pts</strong>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-slate-400 font-bold block">Department</span>
                    <strong className="text-slate-800">{targetDepartment}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-slate-400 font-bold block">Recipients</span>
                    <strong className="text-slate-800">
                      {assignToAll
                        ? `${targetDepartment === 'All' ? allStudents.length : eligibleStudents.length} (All eligible)`
                        : `${selectedStudents.length} selected`}
                    </strong>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="py-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCreateOrSaveTest('Draft')}
                    className="py-3 rounded-xl border border-slate-300 bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800"
                  >
                    Save as Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCreateOrSaveTest('Active')}
                    className="py-3 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold text-xs shadow-premium"
                  >
                    Publish & Assign Examination
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};

export default FacultyDashboard;
