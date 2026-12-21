import { cn, getInitials } from '../../utils/format';

export default function Avatar({ name = '', src, size = 'md', className }) {
  const sizes = {
    xs: 'h-6 w-6 text-[10px]',
    sm: 'h-8 w-8 text-xs',
    md: 'h-9 w-9 text-xs',
    lg: 'h-12 w-12 text-sm',
    xl: 'h-16 w-16 text-lg',
  };

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={cn(
          'rounded-full object-cover ring-2 ring-white dark:ring-[#1D1F3A] shrink-0',
          sizes[size] || sizes.md,
          className
        )}
      />
    );
  }

  return (
    <div
      title={name}
      className={cn(
        'inline-flex items-center justify-center rounded-full bg-gradient-to-br from-[#6257E8] to-[#A78BFA] font-semibold text-white ring-2 ring-white dark:ring-[#1D1F3A] shrink-0 select-none',
        sizes[size] || sizes.md,
        className
      )}
    >
      {getInitials(name)}
    </div>
  );
}
