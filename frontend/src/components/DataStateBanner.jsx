import React from 'react';
import { firebaseService } from '../services/aptitudeService';

/**
 * Reusable status banner / card for Loading, Error, Offline, and Empty states.
 */
export const DataStateBanner = ({
  status = 'error',
  title,
  message,
  onRetry,
  actionLabel,
  onAction
}) => {
  const isOffline = status === 'offline';
  const isEmpty = status === 'empty';

  const containerStyle = isEmpty
    ? 'border-slate-200/70 bg-white'
    : isOffline
    ? 'border-amber-200 bg-amber-50/70'
    : 'border-rose-200 bg-rose-50/70';

  const titleStyle = isEmpty
    ? 'text-slate-700'
    : isOffline
    ? 'text-amber-800'
    : 'text-rose-800';

  const msgStyle = isEmpty
    ? 'text-slate-500'
    : isOffline
    ? 'text-amber-700'
    : 'text-rose-600';

  return (
    <div className={`glass p-6 rounded-2xl border shadow-sm text-center space-y-2.5 ${containerStyle}`}>
      {title && <p className={`text-sm font-extrabold ${titleStyle}`}>{title}</p>}
      {message && <p className={`text-xs font-medium max-w-md mx-auto leading-relaxed ${msgStyle}`}>{message}</p>}
      {(onRetry || onAction) && (
        <div className="pt-1 flex justify-center gap-2">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Retry
            </button>
          )}
          {onAction && actionLabel && (
            <button
              type="button"
              onClick={onAction}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
            >
              {actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * Hook or helper to inspect service errors into UI states ('offline' | 'error').
 */
export const getErrorStateType = (err) => {
  if (
    err?.isOffline ||
    err?.code === 'offline' ||
    err?.code === 'unavailable' ||
    (typeof navigator !== 'undefined' && navigator.onLine === false)
  ) {
    return 'offline';
  }
  return 'error';
};

/**
 * Ensures student profile rollNo/batch never display fake defaults.
 */
export const formatOptionalField = (val, fallback = 'Not specified') => {
  if (!val || typeof val !== 'string' || !val.trim()) return fallback;
  return val.trim();
};

export const markAlertRead = async (id, uid) => {
  return firebaseService.markNotificationAsRead(id, uid);
};
