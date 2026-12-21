import { cn } from '../../utils/format';

const STATUS_STYLES = {
  Planning: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  Active: 'bg-indigo-100 text-[#6257E8] dark:bg-indigo-500/20 dark:text-[#A78BFA]',
  'On Hold': 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  Completed: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  'To Do': 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  'In Progress': 'bg-indigo-100 text-[#6257E8] dark:bg-indigo-500/20 dark:text-[#A78BFA]',
  'In Review': 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
  Low: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  Medium: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
  High: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  Critical: 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300',
  'Team Leader': 'bg-indigo-100 text-[#6257E8] dark:bg-indigo-500/20 dark:text-[#A78BFA]',
  'Team Member': 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

export default function Badge({ children, variant, className }) {
  const style = STATUS_STYLES[variant || children] || 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        style,
        className
      )}
    >
      {children}
    </span>
  );
}
