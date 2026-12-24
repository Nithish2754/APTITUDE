import React from 'react';
import { FiCheck, FiX } from 'react-icons/fi';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

/**
 * Shared answer input supporting:
 * - single_mcq, passage_mcq, error_identification, sentence_correction, rearrangement, puzzle_mcq
 * - multi_mcq (checkbox multi-select stored as array of chosen option strings)
 * - fill_blank / cloze / numerical (controlled input + submit trigger in practice mode)
 */
const QuestionAnswerInput = ({
  question,
  value,
  onChange,
  disabled = false,
  revealed = false,
  correctAnswer = null,
  showSubmitButton = false,
  onSubmitTextAnswer = null
}) => {
  const qtype = (question?.questionType || 'single_mcq').toLowerCase();
  const options = Array.isArray(question?.options) ? question.options : [];
  const hasOptions = options.length > 0 && !['numerical', 'fill_blank'].includes(qtype);

  if (!hasOptions || qtype === 'numerical' || (qtype === 'fill_blank' && options.length === 0)) {
    const textVal = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
    return (
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <input
            type={qtype === 'numerical' ? 'number' : 'text'}
            step={qtype === 'numerical' ? 'any' : undefined}
            disabled={disabled || revealed}
            value={textVal}
            onChange={(e) => onChange(e.target.value)}
            placeholder={
              qtype === 'numerical'
                ? 'Enter numerical value (e.g. 24.5)...'
                : 'Type your exact answer...'
            }
            className="flex-1 px-4 py-3.5 rounded-2xl border border-slate-200 bg-white text-sm font-semibold text-slate-800 focus:outline-none focus:border-primary"
          />
          {showSubmitButton && !revealed && onSubmitTextAnswer && (
            <button
              type="button"
              disabled={disabled || !textVal.trim()}
              onClick={() => onSubmitTextAnswer(textVal.trim())}
              className="px-5 py-3.5 rounded-2xl bg-primary hover:bg-primary-dark text-white text-xs font-bold disabled:opacity-40 transition-colors"
            >
              Check Answer
            </button>
          )}
        </div>
        {qtype === 'numerical' && question?.numericalTolerance !== undefined && (
          <p className="text-[11px] text-slate-400 font-medium">
            Accepted numeric tolerance: ±{question.numericalTolerance}
          </p>
        )}
        {revealed && correctAnswer !== null && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">
            Correct Answer: {Array.isArray(correctAnswer) ? correctAnswer.join(', ') : String(correctAnswer)}
          </div>
        )}
      </div>
    );
  }

  if (qtype === 'multi_mcq') {
    const selectedArr = Array.isArray(value) ? value : [];
    const correctArr = Array.isArray(correctAnswer)
      ? correctAnswer
      : typeof correctAnswer === 'string' && correctAnswer
      ? correctAnswer.split(',').map(s => s.trim())
      : [];

    const toggleOpt = (opt) => {
      if (disabled || revealed) return;
      const exists = selectedArr.includes(opt);
      const next = exists ? selectedArr.filter(o => o !== opt) : [...selectedArr, opt];
      onChange(next);
    };

    return (
      <div className="space-y-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Select all applicable options
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {options.map((opt, idx) => {
            const isSelected = selectedArr.includes(opt);
            const isCorrectOpt = revealed && correctArr.includes(opt);
            let cls = isSelected
              ? 'bg-primary/5 border-primary text-primary shadow-glow'
              : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300';
            if (revealed) {
              if (isCorrectOpt) cls = 'bg-emerald-50 border-emerald-400 text-emerald-700';
              else if (isSelected) cls = 'bg-rose-50 border-rose-400 text-rose-700';
              else cls = 'bg-slate-50 border-slate-200 text-slate-400';
            }
            return (
              <button
                key={idx}
                type="button"
                disabled={disabled || revealed}
                onClick={() => toggleOpt(opt)}
                className={`p-4 rounded-2xl border text-left text-xs font-semibold flex items-center justify-between transition-all ${cls}`}
              >
                <span className="flex items-center">
                  <span className={`w-5 h-5 rounded border mr-3 flex items-center justify-center text-[10px] font-extrabold shrink-0 ${isSelected ? 'bg-primary border-primary text-white' : 'border-slate-300 bg-white'}`}>
                    {isSelected && <FiCheck className="w-3 h-3" />}
                  </span>
                  <span><strong>{LETTERS[idx]}.</strong> {opt}</span>
                </span>
                {revealed && isCorrectOpt && <FiCheck className="w-4 h-4 text-emerald-600 shrink-0" />}
                {revealed && isSelected && !isCorrectOpt && <FiX className="w-4 h-4 text-rose-600 shrink-0" />}
              </button>
            );
          })}
        </div>
        {showSubmitButton && !revealed && onSubmitTextAnswer && (
          <button
            type="button"
            disabled={disabled || selectedArr.length === 0}
            onClick={() => onSubmitTextAnswer(selectedArr)}
            className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold disabled:opacity-40"
          >
            Check Selected Answers ({selectedArr.length})
          </button>
        )}
      </div>
    );
  }

  // Standard single-correct choice (MCQ / Error ID / Sentence Correction / Rearrangement / Cloze / Passage / Puzzle MCQ)
  return (
    <div className="space-y-3">
      {options.map((opt, idx) => {
        const isSelected = value === opt;
        const isCorrectOpt = revealed && opt === correctAnswer;
        let cls = isSelected
          ? 'bg-primary/5 border-primary text-primary shadow-glow'
          : 'border-slate-200 bg-white/80 text-slate-700 hover:border-slate-300';
        if (revealed) {
          if (isCorrectOpt) cls = 'bg-emerald-50 border-emerald-400 text-emerald-700';
          else if (isSelected) cls = 'bg-rose-50 border-rose-400 text-rose-700';
          else cls = 'bg-slate-50 border-slate-200 text-slate-400';
        }
        return (
          <button
            key={idx}
            type="button"
            disabled={disabled || revealed}
            onClick={() => onChange(opt)}
            className={`w-full p-4 rounded-2xl border text-left text-xs font-semibold flex items-center justify-between transition-all ${cls}`}
          >
            <span className="flex items-center">
              <span className={`w-6 h-6 rounded-lg flex items-center justify-center mr-4 text-xs font-extrabold shrink-0 ${isSelected ? 'bg-primary text-white' : 'bg-slate-100 text-slate-500'}`}>
                {LETTERS[idx] || idx + 1}
              </span>
              <span>{opt}</span>
            </span>
            {revealed && isCorrectOpt && <FiCheck className="w-4 h-4 text-emerald-600 shrink-0" />}
            {revealed && isSelected && !isCorrectOpt && <FiX className="w-4 h-4 text-rose-600 shrink-0" />}
          </button>
        );
      })}
    </div>
  );
};

export default QuestionAnswerInput;
