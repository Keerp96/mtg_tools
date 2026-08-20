import type { ReactNode } from 'react';

export const Button = ({
  children,
  onClick,
  className = '',
  variant = 'primary'
}: {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
  variant?: 'primary' | 'secondary' | 'danger';
}) => {
  const palette =
    variant === 'primary'
      ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
      : variant === 'danger'
        ? 'bg-rose-500 hover:bg-rose-400 text-white'
        : 'bg-slate-700 hover:bg-slate-600 text-white';

  return (
    <button
      className={`rounded-xl px-4 py-2 font-semibold shadow-sm transition ${palette} ${className}`}
      type="button"
      onClick={onClick}
    >
      {children}
    </button>
  );
};

export const Badge = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <span className={`inline-flex items-center rounded-full bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 ${className}`}>
    {children}
  </span>
);
