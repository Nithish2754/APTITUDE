import React from 'react';

const getInitials = (name = '') => {
  const parts = String(name || 'User')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

const UserAvatar = ({ name = '', src = '', size = 'md', className = '' }) => {
  const sizeClass =
    size === 'sm' ? 'w-8 h-8 text-xs'
    : size === 'lg' ? 'w-12 h-12 text-sm'
    : 'w-9 h-9 text-xs';

  const hasRealCustomImage =
    src &&
    !String(src).includes('dicebear.com') &&
    !String(src).includes('pravatar.cc');

  if (hasRealCustomImage) {
    return (
      <img
        src={src}
        alt={name || 'User'}
        width={40}
        height={40}
        className={`${sizeClass} rounded-lg object-cover border border-slate-200 bg-slate-50 shrink-0 ${className}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} cut inline-flex items-center justify-center font-semibold bg-slate-50 border border-slate-200 text-slate-800 shrink-0 ${className}`}
    >
      {getInitials(name)}
    </span>
  );
};

export default UserAvatar;
