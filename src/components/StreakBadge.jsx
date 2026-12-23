import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const StreakBadge = ({ user, compact = false }) => {
  const [showAnim, setShowAnim] = useState(false);
  const [hovered, setHovered] = useState(false);

  const currentStreak = user?.currentStreak || 0;
  const longestStreak = user?.longestStreak || 0;
  const lastLoginDate = user?.lastLoginDate || '';

  useEffect(() => {
    if (user?.uid) {
      const animKey = `show_streak_anim_${user.uid}`;
      if (sessionStorage.getItem(animKey) === 'true') {
        setShowAnim(true);
        sessionStorage.removeItem(animKey);
        // Turn off anim state after 2 seconds
        const timer = setTimeout(() => {
          setShowAnim(false);
        }, 2200);
        return () => clearTimeout(timer);
      }
    }
  }, [user?.uid]);

  if (!user || user.role !== 'student') return null;

  return (
    <div 
      className="relative flex items-center"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Main Badge Pill */}
      <motion.div
        className={`flex items-center space-x-1.5 p-1.5 px-3 rounded-2xl bg-white border border-slate-200 shadow-premium hover:shadow-md hover:border-orange-200 transition-all duration-200 cursor-pointer select-none ${compact ? 'py-1 px-2' : ''}`}
        whileHover={{ scale: 1.03 }}
        animate={showAnim ? {
          scale: [1, 1.15, 1],
          boxShadow: [
            "0 4px 20px -2px rgba(249, 115, 22, 0.1)",
            "0 4px 24px 2px rgba(249, 115, 22, 0.35)",
            "0 4px 20px -2px rgba(249, 115, 22, 0.1)"
          ]
        } : {}}
        transition={{ duration: 1.2, ease: "easeInOut" }}
      >
        <motion.span 
          className="text-lg"
          animate={showAnim ? {
            rotate: [0, -15, 15, -15, 0],
            scale: [1, 1.25, 1]
          } : {}}
          transition={{ duration: 1.2, ease: "easeInOut" }}
        >
          🔥
        </motion.span>
        
        <div className="text-left leading-none">
          <p className={`font-extrabold font-manrope text-slate-800 ${compact ? 'text-xs' : 'text-sm'}`}>
            {currentStreak} {compact ? '' : 'Days'}
          </p>
          {!compact && (
            <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">Streak</p>
          )}
        </div>
      </motion.div>

      {/* Streak Increment (+1 Day) Animation */}
      <AnimatePresence>
        {showAnim && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.8 }}
            animate={{ opacity: 1, y: -35, scale: 1.1 }}
            exit={{ opacity: 0, y: -50, scale: 0.9 }}
            transition={{ duration: 1.8, ease: "easeOut" }}
            className="absolute -top-1 left-1/2 -translate-x-1/2 bg-gradient-to-r from-orange-500 to-amber-500 text-white font-extrabold text-[10px] py-1 px-2 rounded-full shadow-glow pointer-events-none whitespace-nowrap z-50 flex items-center space-x-1"
          >
            <span>🔥</span>
            <span>+1 DAY!</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tooltip Card */}
      <AnimatePresence>
        {hovered && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-full mt-2 w-56 p-4 bg-white border border-slate-200 shadow-premium rounded-2xl text-left z-50 pointer-events-none"
          >
            <div className="space-y-2">
              <div className="flex items-center space-x-2">
                <span className="text-xl">🔥</span>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-800">{currentStreak} Day Streak</h4>
                  <p className="text-[10px] text-slate-450 font-medium">
                    {currentStreak > 1 || (currentStreak === 1 && longestStreak <= 1) ? 'Keep logging in every day!' : 'Start a new streak today!'}
                  </p>
                </div>
              </div>
              
              <div className="h-px bg-slate-100 my-1" />

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between items-center text-slate-500">
                  <span>Longest Streak:</span>
                  <span className="font-bold text-slate-800">{longestStreak} Days</span>
                </div>
                <div className="flex justify-between items-center text-slate-500">
                  <span>Last Login:</span>
                  <span className="font-bold text-slate-850 truncate max-w-[100px]" title={lastLoginDate}>
                    {lastLoginDate || 'N/A'}
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default StreakBadge;
