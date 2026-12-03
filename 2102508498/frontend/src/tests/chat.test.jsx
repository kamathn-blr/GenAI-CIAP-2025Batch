import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ChatPage } from '../pages/ChatPage';
import { ChatMessage } from '../components/chat/ChatMessage';
import { ClarificationChips } from '../components/chat/ClarificationChips';
import { FitnessProvider } from '../context/FitnessContext';
import { api } from '../services/api';

describe('Chat Components & Page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  describe('ChatMessage Component', () => {
    it('renders user message correctly', () => {
      render(
        <ChatMessage
          message={{
            id: '1',
            sender: 'user',
            text: 'Bench press 100kg for 5 reps 3 sets',
          }}
        />
      );

      expect(screen.getByText('Bench press 100kg for 5 reps 3 sets')).toBeInTheDocument();
    });

    it('renders assistant message with workout parsing card', () => {
      const msg = {
        id: '2',
        sender: 'assistant',
        reply: 'Logged workout successfully.',
        saved: {
          workouts: [
            {
              exercise: 'bench_press',
              sets: 3,
              reps: 5,
              weight_kg: 100,
              rpe: 8,
            },
          ],
        },
      };

      render(<ChatMessage message={msg} />);

      expect(screen.getByText('Logged workout successfully.')).toBeInTheDocument();
      expect(screen.getByText('bench press')).toBeInTheDocument();
      expect(screen.getByText(/100 kg/)).toBeInTheDocument();
      expect(screen.getByText(/@RPE 8/)).toBeInTheDocument();
    });

    it('renders bold notes inside <strong>, bullets as list items, and zero raw * or # characters', () => {
      const { container } = render(
        <ChatMessage
          message={{
            id: 'fmt-1',
            sender: 'assistant',
            reply:
              '**Important:** rest 2 days\n\n• Greek yogurt: 140 kcal\n• Oats: 150 kcal\n\n1. Drink water\n\nGeneral guidance and estimates, not medical advice. For injuries, symptoms, or medical conditions, see a qualified professional.',
          }}
        />
      );

      const strongEl = screen.getByText('Important:').closest('strong');
      expect(strongEl).not.toBeNull();
      expect(strongEl.tagName).toBe('STRONG');

      const items = screen.getAllByRole('listitem');
      expect(items.length).toBeGreaterThanOrEqual(3);
      expect(items[0]).toHaveTextContent('Greek yogurt: 140 kcal');
      expect(items[1]).toHaveTextContent('Oats: 150 kcal');
      expect(items[2]).toHaveTextContent('Drink water');

      expect(container.textContent).not.toContain('*');
      expect(container.textContent).not.toContain('#');
    });
  });

  describe('ClarificationChips Component', () => {
    it('renders chips and handles click', () => {
      const handleSelect = vi.fn();
      const clarifications = [
        {
          question: 'How many sets did you perform for squats?',
          field: 'sets',
        },
      ];

      render(<ClarificationChips clarifications={clarifications} onSelectChip={handleSelect} />);

      expect(screen.getByText('Clarification Required')).toBeInTheDocument();
      expect(screen.getByText(/How many sets/)).toBeInTheDocument();
      const chipBtn = screen.getByText('3 sets');
      fireEvent.click(chipBtn);

      expect(handleSelect).toHaveBeenCalledWith('3 sets');
    });
  });

  describe('ChatPage Conversations & Mobile UI', () => {
    const renderChatPage = () =>
      render(
        <BrowserRouter>
          <FitnessProvider>
            <ChatPage />
          </FitnessProvider>
        </BrowserRouter>
      );

    it('creates a conversation on first send and displays coach reply', async () => {
      vi.spyOn(api, 'listCoachConversations').mockResolvedValueOnce([]);
      vi.spyOn(api, 'createCoachConversation').mockResolvedValueOnce({
        id: 'conv-1',
        title: 'New chat',
        message_count: 0,
        preview: '',
      });
      vi.spyOn(api, 'sendCoachMessage').mockResolvedValueOnce({
        conversation: {
          id: 'conv-1',
          title: 'How much protein do I need?',
          message_count: 2,
          preview: 'Aim for ~140g protein daily.',
        },
        user_message: { id: 'u1', role: 'user', content: 'How much protein do I need?' },
        assistant_message: {
          id: 'a1',
          role: 'assistant',
          content: 'Aim for ~140g protein daily as an estimate.',
        },
        profile_updated: {},
      });

      renderChatPage();

      await waitFor(() => {
        expect(screen.getByPlaceholderText(/Ask your coach or type your workout/i)).toBeInTheDocument();
      });

      const input = screen.getByPlaceholderText(/Ask your coach or type your workout/i);
      const sendBtn = screen.getByLabelText('Send Message');

      fireEvent.change(input, { target: { value: 'How much protein do I need?' } });
      fireEvent.click(sendBtn);

      await waitFor(() => {
        expect(screen.getByText('Aim for ~140g protein daily as an estimate.')).toBeInTheDocument();
      });
      expect(api.createCoachConversation).toHaveBeenCalledTimes(1);
      expect(api.sendCoachMessage).toHaveBeenCalledWith('conv-1', 'How much protein do I need?', undefined);
    });

    it('opens mobile drawer and closes on tap outside', async () => {
      vi.spyOn(api, 'listCoachConversations').mockResolvedValueOnce([]);
      renderChatPage();

      await waitFor(() => {
        expect(screen.getByLabelText('Open conversations')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByLabelText('Open conversations'));
      const dialog = screen.getByRole('dialog', { name: /Conversations drawer/i });
      expect(dialog).toBeInTheDocument();

      fireEvent.click(screen.getByTestId('drawer-backdrop'));
      expect(screen.queryByRole('dialog', { name: /Conversations drawer/i })).not.toBeInTheDocument();
    });

    it('creates a new chat via New chat button and updates list', async () => {
      vi.spyOn(api, 'listCoachConversations').mockResolvedValueOnce([
        { id: 'conv-old', title: 'Old Workout Chat', message_count: 2, preview: 'Squats' },
      ]);
      vi.spyOn(api, 'getCoachConversation').mockResolvedValueOnce({
        id: 'conv-old',
        title: 'Old Workout Chat',
        messages: [{ id: 'm1', role: 'assistant', content: 'Previous squats summary.' }],
      });
      vi.spyOn(api, 'createCoachConversation').mockResolvedValueOnce({
        id: 'conv-new',
        title: 'New chat',
        message_count: 0,
        preview: '',
      });

      renderChatPage();

      await waitFor(() => {
        expect(screen.getByText('Previous squats summary.')).toBeInTheDocument();
      });

      const desktopSidebar = screen.getByLabelText('Desktop Conversations Sidebar');
      fireEvent.click(within(desktopSidebar).getByRole('button', { name: /New chat/i }));

      await waitFor(() => {
        expect(api.createCoachConversation).toHaveBeenCalledTimes(1);
        expect(within(desktopSidebar).getByText('New chat')).toBeInTheDocument();
      });
    });

    it('renames a conversation and updates the list', async () => {
      vi.spyOn(api, 'listCoachConversations').mockResolvedValueOnce([
        { id: 'conv-1', title: 'Leg Day', message_count: 2, preview: 'Squats 3x8' },
      ]);
      vi.spyOn(api, 'getCoachConversation').mockResolvedValueOnce({
        id: 'conv-1',
        title: 'Leg Day',
        messages: [],
      });
      vi.spyOn(api, 'renameCoachConversation').mockResolvedValueOnce({
        id: 'conv-1',
        title: 'Knee-Safe Leg Plan',
        message_count: 2,
        preview: 'Squats 3x8',
      });

      renderChatPage();

      const desktopSidebar = await screen.findByLabelText('Desktop Conversations Sidebar');
      await waitFor(() => {
        expect(within(desktopSidebar).getByText('Leg Day')).toBeInTheDocument();
      });

      fireEvent.click(within(desktopSidebar).getByLabelText('Rename Leg Day'));
      const editInput = within(desktopSidebar).getByLabelText('Edit conversation title');
      fireEvent.change(editInput, { target: { value: 'Knee-Safe Leg Plan' } });
      fireEvent.click(within(desktopSidebar).getByLabelText('Save title'));

      await waitFor(() => {
        expect(api.renameCoachConversation).toHaveBeenCalledWith('conv-1', 'Knee-Safe Leg Plan');
        expect(within(desktopSidebar).getByText('Knee-Safe Leg Plan')).toBeInTheDocument();
      });
    });

    it('requires confirmation before deleting a conversation', async () => {
      vi.spyOn(api, 'listCoachConversations').mockResolvedValueOnce([
        { id: 'conv-1', title: 'Delete Target', message_count: 2, preview: 'Test' },
      ]);
      vi.spyOn(api, 'getCoachConversation').mockResolvedValueOnce({
        id: 'conv-1',
        title: 'Delete Target',
        messages: [],
      });
      vi.spyOn(api, 'deleteCoachConversation').mockResolvedValueOnce({ status: 'deleted', id: 'conv-1' });

      renderChatPage();

      const desktopSidebar = await screen.findByLabelText('Desktop Conversations Sidebar');
      await waitFor(() => {
        expect(within(desktopSidebar).getByText('Delete Target')).toBeInTheDocument();
      });

      // Click delete once -> shows confirmation prompt, does not delete yet
      fireEvent.click(within(desktopSidebar).getByLabelText('Delete Delete Target'));
      expect(within(desktopSidebar).getByText('Delete this chat?')).toBeInTheDocument();
      expect(api.deleteCoachConversation).not.toHaveBeenCalled();

      // Confirm deletion
      fireEvent.click(within(desktopSidebar).getByRole('button', { name: 'Confirm' }));

      await waitFor(() => {
        expect(api.deleteCoachConversation).toHaveBeenCalledWith('conv-1');
        expect(within(desktopSidebar).queryByText('Delete Target')).not.toBeInTheDocument();
      });
    });

    it('wraps quick-prompt chips instead of clipping horizontally', async () => {
      vi.spyOn(api, 'listCoachConversations').mockResolvedValueOnce([]);
      renderChatPage();

      const chip = await screen.findByRole('button', { name: 'What is my BMI and daily target?' });
      expect(chip.className).not.toContain('whitespace-nowrap');
      expect(chip.parentElement.className).toContain('flex-wrap');
      expect(chip.parentElement.className).not.toContain('overflow-x-auto');
    });
  });
});
