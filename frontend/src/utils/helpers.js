// Reusable helper calculations and styling helpers

/**
 * Format seconds to mm:ss or m:s string
 */
export const formatTime = (seconds) => {
  if (isNaN(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
};

/**
 * Compute rounded percentage value
 */
export const calculatePercentage = (score, total) => {
  if (!total || total <= 0) return 0;
  return Math.round((score / total) * 100);
};

/**
 * Returns color classes for difficulty badges
 */
export const getDifficultyBadge = (difficulty) => {
  const diff = String(difficulty).toLowerCase();
  if (diff === 'easy') return 'bg-emerald-500/10 text-success border border-emerald-500/20';
  if (diff === 'hard') return 'bg-rose-500/10 text-danger border border-rose-500/20';
  return 'bg-amber-500/10 text-amber-500 border border-amber-500/20'; // Medium
};

/**
 * Returns color classes for role labels
 */
export const getRoleBadge = (role) => {
  const r = String(role).toLowerCase();
  if (r === 'admin') return 'bg-cyan-500/10 text-accent border border-cyan-500/20';
  if (r === 'faculty') return 'bg-purple-500/10 text-secondary border border-purple-500/20';
  if (r === 'hod') return 'bg-amber-500/10 text-amber-500 border border-amber-500/20';
  return 'bg-blue-500/10 text-primary border border-blue-500/20'; // Student
};
