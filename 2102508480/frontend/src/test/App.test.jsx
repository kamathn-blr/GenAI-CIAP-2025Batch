import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import LoginPage from '../pages/LoginPage';
import KanbanBoard from '../components/tasks/KanbanBoard';
import { ToastProvider } from '../context/ToastContext';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    login: vi.fn(),
    user: null,
    loading: false,
  }),
}));

describe('TeamMate AI Frontend Critical Interactions', () => {
  it('renders login form and validates required fields', async () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <LoginPage />
        </ToastProvider>
      </MemoryRouter>
    );

    expect(screen.getByText(/Sign in to TeamMate AI/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));
    expect(await screen.findByText(/Email is required/i)).toBeInTheDocument();
  });

  it('renders Kanban columns and handles task card click', () => {
    const onSelectTask = vi.fn();
    const tasks = [
      {
        id: 't-1',
        title: 'Build JWT Auth',
        status: 'To Do',
        priority: 'High',
        comment_count: 2,
        is_overdue: false,
      },
      {
        id: 't-2',
        title: 'Design Dashboard',
        status: 'Completed',
        priority: 'Medium',
        comment_count: 0,
        is_overdue: false,
      },
    ];

    render(<KanbanBoard tasks={tasks} onMoveTask={vi.fn()} onSelectTask={onSelectTask} />);

    expect(screen.getByText('To Do')).toBeInTheDocument();
    expect(screen.getByText('In Progress')).toBeInTheDocument();
    expect(screen.getByText('In Review')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Build JWT Auth'));
    expect(onSelectTask).toHaveBeenCalledWith(tasks[0]);
  });
});
