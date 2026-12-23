import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FiBookOpen, FiBarChart2, FiPlus, FiTrash2, FiAlertCircle, FiCheckCircle } from 'react-icons/fi';
import { firebaseService } from '../firebase/firebaseService';
import { DI_TOPIC_STRUCTURE, VERBAL_TOPIC_STRUCTURE } from '../utils/categories';
import QuestionContextPanel from './QuestionContextPanel';

const emptyLinkedQuestion = (mode) => ({
  question: '',
  questionType: mode === 'passage' ? 'passage_mcq' : 'single_mcq',
  difficulty: 'Medium',
  optionA: '',
  optionB: '',
  optionC: '',
  optionD: '',
  correctSelect: 'A',
  numericAnswer: '',
  numericalTolerance: '0.5',
  explanation: '',
  marks: 4,
  negativeMarks: 1
});

/**
 * Faculty Authoring Modal for Shared Reading Passages / Cloze Contexts (Verbal Ability)
 * and Shared Charts / Tables / Caselets (Data Interpretation).
 * Strictly enforces exam-eligible categories (Verbal Ability & Data Interpretation only).
 */
const FacultyGroupBuilderModal = ({ isOpen, onClose, onSaved, user }) => {
  const [mode, setMode] = useState('passage'); // 'passage' | 'dataset'
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('Reading Comprehension');
  const [subtopic, setSubtopic] = useState('Reading Comprehension');
  const [instructions, setInstructions] = useState('');

  // Passage fields
  const [passageText, setPassageText] = useState('');

  // DI Dataset fields
  const [chartType, setChartType] = useState('bar');
  const [unit, setUnit] = useState('Units');
  const [xLabel, setXLabel] = useState('Year / Category');
  const [yLabel, setYLabel] = useState('Value');
  const [diDescription, setDiDescription] = useState('');
  const [columnsInput, setColumnsInput] = useState('Year, Company A, Company B, Company C');
  const [rowsInput, setRowsInput] = useState('2022, 120, 95, 140\n2023, 150, 110, 165\n2024, 180, 145, 190');

  const [linkedQuestions, setLinkedQuestions] = useState([emptyLinkedQuestion('passage')]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setErrorMsg('');
    setSuccessMsg('');
    if (nextMode === 'passage') {
      setTopic('Reading Comprehension');
      setSubtopic('Reading Comprehension');
      setLinkedQuestions([emptyLinkedQuestion('passage')]);
    } else {
      setTopic('Bar Graphs');
      setSubtopic('Multiple Bar Graphs');
      setLinkedQuestions([emptyLinkedQuestion('dataset')]);
    }
  };

  const parsedDataset = useMemo(() => {
    const columns = columnsInput
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    const rows = rowsInput
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => line.split(',').map(cell => cell.trim()));

    const labels = rows.map(r => r[0] || '');
    const series = [];
    for (let colIdx = 1; colIdx < columns.length; colIdx++) {
      series.push({
        name: columns[colIdx],
        values: rows.map(r => {
          const val = parseFloat(r[colIdx]);
          return Number.isFinite(val) ? val : 0;
        })
      });
    }
    return { columns, rows, labels, series };
  }, [columnsInput, rowsInput]);

  const previewGroup = useMemo(() => {
    if (mode === 'passage') {
      return {
        groupType: 'passage',
        category: 'Verbal Ability',
        topic,
        subtopic,
        title: title || 'Passage Preview',
        instructions,
        content: passageText || 'Enter reading passage text to preview...'
      };
    }
    return {
      groupType: 'dataset',
      category: 'Data Interpretation',
      topic,
      subtopic,
      title: title || 'DI Dataset Preview',
      instructions,
      description: diDescription,
      chartType,
      unit,
      xLabel,
      yLabel,
      columns: parsedDataset.columns,
      rows: parsedDataset.rows,
      labels: parsedDataset.labels,
      series: parsedDataset.series
    };
  }, [mode, topic, subtopic, title, instructions, passageText, diDescription, chartType, unit, xLabel, yLabel, parsedDataset]);

  const updateQuestionField = (idx, field, val) => {
    setLinkedQuestions(prev =>
      prev.map((q, i) => (i === idx ? { ...q, [field]: val } : q))
    );
  };

  const handleSaveGroup = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!title.trim()) {
      return setErrorMsg('Please provide a title for the passage or DI dataset.');
    }
    if (mode === 'passage' && passageText.trim().length < 30) {
      return setErrorMsg('Please enter the shared reading passage or cloze text (at least 30 characters).');
    }
    if (mode === 'dataset' && chartType !== 'caselet' && (parsedDataset.columns.length < 2 || parsedDataset.rows.length === 0)) {
      return setErrorMsg('Please enter valid dataset columns and at least one data row.');
    }

    const formattedQuestions = [];
    for (let i = 0; i < linkedQuestions.length; i++) {
      const q = linkedQuestions[i];
      if (!q.question.trim() || !q.explanation.trim()) {
        return setErrorMsg(`Question #${i + 1} requires both a statement and explanation.`);
      }
      if (q.questionType === 'numerical') {
        if (q.numericAnswer === '' || Number.isNaN(Number(q.numericAnswer))) {
          return setErrorMsg(`Question #${i + 1} (Numerical) requires a valid numeric correct answer.`);
        }
        formattedQuestions.push({
          question: q.question.trim(),
          questionType: 'numerical',
          difficulty: q.difficulty,
          options: [],
          correctAnswer: String(q.numericAnswer).trim(),
          numericalTolerance: Number(q.numericalTolerance) || 0,
          explanation: q.explanation.trim(),
          marks: Number(q.marks) || 4,
          negativeMarks: Number(q.negativeMarks) || 0,
          topic,
          subtopic
        });
      } else {
        const opts = [q.optionA.trim(), q.optionB.trim(), q.optionC.trim(), q.optionD.trim()];
        if (opts.some(o => !o)) {
          return setErrorMsg(`Question #${i + 1} requires all 4 answer options (A–D).`);
        }
        const correctMap = { A: opts[0], B: opts[1], C: opts[2], D: opts[3] };
        formattedQuestions.push({
          question: q.question.trim(),
          questionType: q.questionType,
          difficulty: q.difficulty,
          options: opts,
          correctAnswer: correctMap[q.correctSelect] || opts[0],
          explanation: q.explanation.trim(),
          marks: Number(q.marks) || 4,
          negativeMarks: Number(q.negativeMarks) || 0,
          topic,
          subtopic
        });
      }
    }

    setSaving(true);
    try {
      const groupPayload =
        mode === 'passage'
          ? {
              groupType: 'passage',
              category: 'Verbal Ability',
              topic,
              subtopic,
              title: title.trim(),
              instructions: instructions.trim(),
              content: passageText.trim(),
              department: user?.department || '',
              createdBy: user?.uid || null
            }
          : {
              groupType: 'dataset',
              category: 'Data Interpretation',
              topic,
              subtopic,
              title: title.trim(),
              instructions: instructions.trim(),
              description: diDescription.trim(),
              chartType,
              unit: unit.trim(),
              xLabel: xLabel.trim(),
              yLabel: yLabel.trim(),
              columns: parsedDataset.columns,
              rows: parsedDataset.rows,
              labels: parsedDataset.labels,
              series: parsedDataset.series,
              department: user?.department || '',
              createdBy: user?.uid || null
            };

      await firebaseService.saveQuestionGroupWithQuestions(groupPayload, formattedQuestions);
      setSuccessMsg(`Saved ${mode === 'passage' ? 'Reading Passage' : 'DI Dataset'} with ${formattedQuestions.length} linked question(s)!`);
      if (onSaved) onSaved();
      setTimeout(() => {
        setSuccessMsg('');
        setTitle('');
        setPassageText('');
        setDiDescription('');
        setLinkedQuestions([emptyLinkedQuestion(mode)]);
        onClose();
      }, 1200);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save grouped context.');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  const availableTopics = mode === 'passage' ? Object.keys(VERBAL_TOPIC_STRUCTURE) : Object.keys(DI_TOPIC_STRUCTURE);
  const availableSubtopics = (mode === 'passage' ? VERBAL_TOPIC_STRUCTURE[topic] : DI_TOPIC_STRUCTURE[topic]) || [];

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
          onClick={onClose}
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          className="max-w-5xl w-full bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-2xl z-10 text-left overflow-y-auto max-h-[90vh] space-y-6"
        >
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <h3 className="text-xl font-extrabold text-slate-800">
                Create Shared Reading Passage or DI Dataset
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Store context once and link multiple formal examination & practice questions without duplication.
              </p>
            </div>
            <button type="button" onClick={onClose} className="text-xs font-bold text-slate-400 hover:text-slate-700">
              Close
            </button>
          </div>

          <div className="flex space-x-2">
            <button
              type="button"
              onClick={() => switchMode('passage')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition-colors ${mode === 'passage' ? 'bg-cyan-600 text-white border-cyan-600' : 'bg-white text-slate-600 border-slate-200'}`}
            >
              <FiBookOpen className="w-4 h-4" />
              <span>Verbal Reading / Cloze Passage</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode('dataset')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition-colors ${mode === 'dataset' ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-slate-600 border-slate-200'}`}
            >
              <FiBarChart2 className="w-4 h-4" />
              <span>Data Interpretation Chart / Table</span>
            </button>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center space-x-2">
              <FiAlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center space-x-2">
              <FiCheckCircle className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSaveGroup} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Topic</label>
                <select
                  value={topic}
                  onChange={e => {
                    const t = e.target.value;
                    setTopic(t);
                    const subs = (mode === 'passage' ? VERBAL_TOPIC_STRUCTURE[t] : DI_TOPIC_STRUCTURE[t]) || [];
                    setSubtopic(subs[0] || t);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold"
                >
                  {availableTopics.map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Subtopic</label>
                <select
                  value={subtopic}
                  onChange={e => setSubtopic(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold"
                >
                  {availableSubtopics.map(st => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder={mode === 'passage' ? 'e.g. Digital Economy Passage' : 'e.g. Quarterly Revenue Growth (2022–2024)'}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Instructions (Optional)</label>
              <input
                type="text"
                value={instructions}
                onChange={e => setInstructions(e.target.value)}
                placeholder="e.g. Read the passage / study the chart carefully and answer the questions below."
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            {mode === 'passage' ? (
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                  Shared Passage / Cloze Text (use [1], [2] for cloze blanks)
                </label>
                <textarea
                  value={passageText}
                  onChange={e => setPassageText(e.target.value)}
                  placeholder="Paste or write the 300–500 word reading passage or cloze paragraph..."
                  className="w-full px-4 py-3 rounded-2xl border border-slate-200 text-xs leading-relaxed h-44"
                  required
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Chart Type</label>
                      <select
                        value={chartType}
                        onChange={e => setChartType(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                      >
                        <option value="table">Structured Table</option>
                        <option value="bar">Bar Graph</option>
                        <option value="stacked_bar">Stacked Bar Graph</option>
                        <option value="line">Line Graph</option>
                        <option value="pie">Pie Chart</option>
                        <option value="mixed_bar">Mixed (Table + Bar Graph)</option>
                        <option value="caselet">Caselet Paragraph + Table</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Unit</label>
                      <input
                        type="text"
                        value={unit}
                        onChange={e => setUnit(e.target.value)}
                        placeholder="e.g. ₹ Crores / %"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={xLabel}
                      onChange={e => setXLabel(e.target.value)}
                      placeholder="X-Axis Label"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                    <input
                      type="text"
                      value={yLabel}
                      onChange={e => setYLabel(e.target.value)}
                      placeholder="Y-Axis Label"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <textarea
                    value={diDescription}
                    onChange={e => setDiDescription(e.target.value)}
                    placeholder="Optional caselet notes / background description..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs h-16"
                  />
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Columns (comma-separated; first col = Category/Year)</label>
                    <input
                      type="text"
                      value={columnsInput}
                      onChange={e => setColumnsInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Data Rows (one row per line, comma-separated)</label>
                    <textarea
                      value={rowsInput}
                      onChange={e => setRowsInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono h-28"
                    />
                  </div>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase text-slate-500 mb-2">Live Dataset & Chart Preview</p>
                  <QuestionContextPanel group={previewGroup} collapsible={false} />
                </div>
              </div>
            )}

            <div className="space-y-4 border-t border-slate-200 pt-5">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold text-slate-800">
                  Linked Questions ({linkedQuestions.length})
                </h4>
                <button
                  type="button"
                  onClick={() => setLinkedQuestions(prev => [...prev, emptyLinkedQuestion(mode)])}
                  className="px-3 py-1.5 rounded-xl bg-primary/10 text-primary text-xs font-bold flex items-center space-x-1 hover:bg-primary hover:text-white transition-colors"
                >
                  <FiPlus className="w-3.5 h-3.5" />
                  <span>Add Linked Question</span>
                </button>
              </div>

              {linkedQuestions.map((lq, idx) => (
                <div key={idx} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-extrabold text-slate-700">Question #{idx + 1}</span>
                    {linkedQuestions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLinkedQuestions(prev => prev.filter((_, i) => i !== idx))}
                        className="text-xs font-bold text-rose-500 flex items-center space-x-1 hover:underline"
                      >
                        <FiTrash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <select
                      value={lq.questionType}
                      onChange={e => updateQuestionField(idx, 'questionType', e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                    >
                      {mode === 'passage' ? (
                        <>
                          <option value="passage_mcq">Passage MCQ</option>
                          <option value="cloze">Cloze Blank MCQ</option>
                        </>
                      ) : (
                        <>
                          <option value="single_mcq">Single-Correct MCQ</option>
                          <option value="numerical">Numerical Answer</option>
                        </>
                      )}
                    </select>
                    <select
                      value={lq.difficulty}
                      onChange={e => updateQuestionField(idx, 'difficulty', e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                    >
                      <option value="Easy">Easy</option>
                      <option value="Medium">Medium</option>
                      <option value="Hard">Hard</option>
                    </select>
                    <input
                      type="number"
                      min="1"
                      value={lq.marks}
                      onChange={e => updateQuestionField(idx, 'marks', e.target.value)}
                      placeholder="Marks"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.25"
                      value={lq.negativeMarks}
                      onChange={e => updateQuestionField(idx, 'negativeMarks', e.target.value)}
                      placeholder="Neg Marks"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>

                  <textarea
                    value={lq.question}
                    onChange={e => updateQuestionField(idx, 'question', e.target.value)}
                    placeholder="Question statement..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs h-16"
                    required
                  />

                  {lq.questionType === 'numerical' ? (
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="number"
                        step="any"
                        value={lq.numericAnswer}
                        onChange={e => updateQuestionField(idx, 'numericAnswer', e.target.value)}
                        placeholder="Exact Numerical Answer (e.g. 25.5)"
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                        required
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={lq.numericalTolerance}
                        onChange={e => updateQuestionField(idx, 'numericalTolerance', e.target.value)}
                        placeholder="Tolerance (e.g. 0.5)"
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                      />
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {['A', 'B', 'C', 'D'].map(letter => (
                          <input
                            key={letter}
                            type="text"
                            value={lq[`option${letter}`]}
                            onChange={e => updateQuestionField(idx, `option${letter}`, e.target.value)}
                            placeholder={`Option ${letter}`}
                            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                            required
                          />
                        ))}
                      </div>
                      <select
                        value={lq.correctSelect}
                        onChange={e => updateQuestionField(idx, 'correctSelect', e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-emerald-700"
                      >
                        <option value="A">Correct Option: A</option>
                        <option value="B">Correct Option: B</option>
                        <option value="C">Correct Option: C</option>
                        <option value="D">Correct Option: D</option>
                      </select>
                    </div>
                  )}

                  <textarea
                    value={lq.explanation}
                    onChange={e => updateQuestionField(idx, 'explanation', e.target.value)}
                    placeholder="Step-by-step explanation..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs h-14"
                    required
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button type="button" onClick={onClose} className="py-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-600">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="py-3 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold disabled:opacity-50">
                {saving ? 'Saving...' : `Publish ${mode === 'passage' ? 'Passage' : 'DI Dataset'} & ${linkedQuestions.length} Question(s)`}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default FacultyGroupBuilderModal;
