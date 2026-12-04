import { Link } from 'react-router-dom';
import { Brain, Terminal } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="bg-black text-zinc-400 border-t border-zinc-900 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-lime-400 flex items-center justify-center text-black font-extrabold shadow-sm">
              <Brain className="w-4 h-4 stroke-[2.5]" />
            </div>
            <div>
              <span className="text-sm font-extrabold text-white">BrainSync</span>
              <p className="text-[11px] text-zinc-500">Student Study Circles & Academic Resource Sharing</p>
            </div>
          </div>

          <div className="flex items-center gap-6 text-xs font-semibold text-zinc-400">
            <Link to="/groups" className="hover:text-lime-400 transition-colors">Study Circles</Link>
            <Link to="/resources" className="hover:text-lime-400 transition-colors">Resources</Link>
            <Link to="/sessions" className="hover:text-lime-400 transition-colors">Sessions</Link>
            <Link to="/ai-tutor" className="hover:text-lime-400 transition-colors">AI Study Assistant</Link>
            <a href="/api-docs" target="_blank" rel="noreferrer" className="hover:text-lime-400 transition-colors flex items-center gap-1 text-zinc-400">
              <Terminal className="w-3.5 h-3.5 text-lime-400" />
              API Docs
            </a>
          </div>

          <div className="text-[11px] text-zinc-600 font-mono">
            BrainSync Platform • Built with React & Express
          </div>
        </div>
      </div>
    </footer>
  );
}
