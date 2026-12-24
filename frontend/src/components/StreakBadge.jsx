import React, { useEffect, useState } from 'react';
import { FiZap } from 'react-icons/fi';

const StreakBadge = ({ user, compact = false }) => {
  const [hovered, setHovered] = useState(false);

  const currentStreak = user?.currentStreak || 0;
  const longestStreak = user?.longestStreak || 0;
  const lastLoginDate = user?.lastLoginDate || '';

  useEffect(() => {
    if (user?.uid) {
      sessionStorage.removeItem(`show_streak_anim_${user.uid}`);
    }
  }, [user?.uid]);

  if (!user || user.role !== 'student') return null;

  return (
    <div
      className="relative flex items-center"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div
        className={`cut flex items-center space-x-1.5 bg-slate-50 text-slate-800 select-none ${
          compact ? 'py-1 px-2.5' : 'py-1.5 px-3'
        }`}
      >
        <FiZap aria-hidden="true" className="w-3.5 h-3.5 text-primary shrink-0" />
        <span className="text-xs font-semibold num">
          {currentStreak} day streak
        </span>
      </div>

      {hovered && (
        <div className="cut absolute right-0 top-full mt-2 w-52 p-3.5 shadow-lg text-left z-50 pointer-events-none">
          <p className="text-xs font-semibold text-slate-900">{currentStreak} {currentStreak === 1 ? 'day' : 'days'} active streak</p>
          <p className="text-xs text-slate-500 mt-1">Longest streak: {longestStreak} {longestStreak === 1 ? 'day' : 'days'}</p>
          {lastLoginDate && (
            <p className="text-xs text-slate-400 mt-1">Last check-in: {lastLoginDate}</p>
          )}
        </div>
      )}
    </div>
  );
};

export default StreakBadge;
