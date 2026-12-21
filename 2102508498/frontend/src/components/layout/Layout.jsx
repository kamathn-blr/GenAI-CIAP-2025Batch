import React, { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';
import { ChatDrawer } from '../chat/ChatDrawer';

export const Layout = () => {
  const [isChatOpen, setIsChatOpen] = useState(false);
  const location = useLocation();
  const isChatRoute = location.pathname === '/chat';

  return (
    <div
      className={`relative flex flex-col bg-[#F6FAF7] dark:bg-[#0F1714] text-[#263D32] dark:text-[#E7F0EA] transition-colors duration-200 overflow-x-hidden ${
        isChatRoute ? 'h-[100dvh] md:min-h-screen' : 'min-h-screen'
      }`}
    >
      {/* Subtle layered ambient background glow */}
      <div className="pointer-events-none fixed -top-40 -left-40 h-96 w-96 rounded-full bg-[#DCEFE3]/50 dark:bg-[#6BA985]/10 blur-3xl" />
      <div className="pointer-events-none fixed top-1/2 -right-40 h-96 w-96 rounded-full bg-[#EDF5EF]/80 dark:bg-[#6BA985]/5 blur-3xl" />

      <div className={isChatRoute ? 'hidden md:block' : ''}>
        <Navbar onOpenChat={() => setIsChatOpen(true)} />
      </div>

      <div className={`flex flex-1 relative z-10 min-h-0 ${isChatRoute ? 'overflow-hidden' : ''}`}>
        <div className={isChatRoute ? 'hidden md:flex' : 'flex'}>
          <Sidebar />
        </div>

        <main
          className={
            isChatRoute
              ? 'flex-1 min-w-0 h-full md:h-[calc(100vh-4rem)] overflow-hidden p-0'
              : 'flex-1 overflow-x-hidden p-4 md:p-8 pb-24 md:pb-8 max-w-7xl mx-auto w-full'
          }
        >
          <Outlet context={{ openChat: () => setIsChatOpen(true) }} />
        </main>
      </div>

      <ChatDrawer isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} />
    </div>
  );
};
