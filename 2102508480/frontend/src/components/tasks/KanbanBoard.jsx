import { useState } from 'react';
import { Calendar, MessageSquare, AlertCircle, GripVertical } from 'lucide-react';
import Avatar from '../common/Avatar';
import Badge from '../common/Badge';
import { cn, formatDate } from '../../utils/format';

const COLUMNS = ['To Do', 'In Progress', 'In Review', 'Completed'];

const COLUMN_ACCENTS = {
  'To Do': 'border-t-slate-400',
  'In Progress': 'border-t-[#6257E8]',
  'In Review': 'border-t-[#8B7CF6]',
  Completed: 'border-t-[#22C55E]',
};

export default function KanbanBoard({ tasks, onMoveTask, onSelectTask }) {
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);

  const handleDragStart = (e, taskId) => {
    setDraggingId(taskId);
    e.dataTransfer.setData('text/plain', taskId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, col) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverCol !== col) setDragOverCol(col);
  };

  const handleDrop = (e, targetStatus) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain') || draggingId;
    setDraggingId(null);
    setDragOverCol(null);
    if (!taskId) return;
    const task = tasks.find((t) => t.id === taskId);
    if (task && task.status !== targetStatus) {
      onMoveTask(task, targetStatus);
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
      {COLUMNS.map((col) => {
        const colTasks = tasks.filter((t) => t.status === col);
        const isOver = dragOverCol === col;

        return (
          <div
            key={col}
            onDragOver={(e) => handleDragOver(e, col)}
            onDragLeave={() => setDragOverCol(null)}
            onDrop={(e) => handleDrop(e, col)}
            className={cn(
              'flex flex-col rounded-2xl border border-[#E5E6F3] dark:border-[#2D3158] bg-[#F7F7FC]/70 dark:bg-[#15162B]/60 p-3 min-h-[420px] border-t-4 transition-colors',
              COLUMN_ACCENTS[col],
              isOver && 'ring-2 ring-[#6257E8] bg-[#EFEFFC]/80 dark:bg-[#25284A]/60'
            )}
          >
            <div className="flex items-center justify-between px-1 pb-3">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">{col}</h3>
                <span className="rounded-full bg-white dark:bg-[#1D1F3A] px-2 py-0.5 text-xs font-semibold text-slate-500 border border-[#E5E6F3] dark:border-[#2D3158]">
                  {colTasks.length}
                </span>
              </div>
            </div>

            <div className="space-y-2.5 flex-1">
              {colTasks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#E5E6F3] dark:border-[#2D3158] py-8 text-center text-xs text-slate-400">
                  Drop tasks here
                </div>
              ) : (
                colTasks.map((task) => (
                  <div
                    key={task.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, task.id)}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setDragOverCol(null);
                    }}
                    onClick={() => onSelectTask(task)}
                    className={cn(
                      'card-surface p-3.5 cursor-pointer hover:border-[#6257E8]/60 hover:shadow-md transition-all group',
                      draggingId === task.id && 'opacity-50 scale-[0.98]'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white leading-snug group-hover:text-[#6257E8] dark:group-hover:text-[#A78BFA]">
                        {task.title}
                      </span>
                      <GripVertical className="h-4 w-4 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5" />
                    </div>

                    {task.project_name && (
                      <p className="text-[11px] font-medium text-slate-400 mt-1 truncate">
                        {task.project_name}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 mt-3">
                      <Badge variant={task.priority}>{task.priority}</Badge>
                      {task.is_overdue && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 dark:bg-red-500/20 px-2 py-0.5 text-[11px] font-semibold text-[#EF4444]">
                          <AlertCircle className="h-3 w-3" /> Overdue
                        </span>
                      )}
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-[#E5E6F3] dark:border-[#2D3158] flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {task.deadline ? formatDate(task.deadline) : 'No due'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="h-3.5 w-3.5" />
                          {task.comment_count || 0}
                        </span>
                      </div>

                      {task.assignee ? (
                        <Avatar name={task.assignee.full_name} src={task.assignee.avatar_url} size="xs" />
                      ) : (
                        <span className="text-[10px] text-slate-400 italic">Unassigned</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
