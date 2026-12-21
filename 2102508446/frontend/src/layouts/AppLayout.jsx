import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import AITaskModal from '../components/AITaskModal';

export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [isAITaskModalOpen, setIsAITaskModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex">
      {/* Sidebar */}
      <Sidebar collapsed={collapsed} setCollapsed={setCollapsed} />

      {/* Main Container */}
      <div
        className={`flex-1 flex flex-col transition-all duration-300 ${
          collapsed ? 'md:ml-16' : 'md:ml-64'
        } ml-0`}
      >
        <Navbar onOpenAITaskModal={() => setIsAITaskModalOpen(true)} />

        <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full">
          <Outlet context={{ openAITaskModal: () => setIsAITaskModalOpen(true) }} />
        </main>
      </div>

      {/* Global AI Natural Language Task Creation Modal */}
      {isAITaskModalOpen && (
        <AITaskModal
          isOpen={isAITaskModalOpen}
          onClose={() => setIsAITaskModalOpen(false)}
          onTaskCreated={() => {
            // Dispatch custom event so pages can re-fetch tasks dynamically
            window.dispatchEvent(new CustomEvent('task-created'));
          }}
        />
      )}
    </div>
  );
}
