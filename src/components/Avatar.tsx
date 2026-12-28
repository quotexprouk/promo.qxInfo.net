import { useState } from 'react';
import { getAvatarTone, getInitials } from '../utils/formatters';

interface AvatarProps {
  name: string;
  photoURL?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
};

export function Avatar({ name, photoURL, size = 'md', className = '' }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(photoURL && !failed);
  const sizeClass = SIZE_CLASSES[size];

  if (showImage) {
    return (
      <img
        src={photoURL}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 bg-slate-200 dark:bg-slate-800 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${sizeClass} ${getAvatarTone(name)} rounded-full flex items-center justify-center font-semibold shrink-0 select-none ${className}`}
    >
      {getInitials(name)}
    </div>
  );
}
