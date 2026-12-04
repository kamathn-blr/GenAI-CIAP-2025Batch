import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  Brain,
  Users,
  BookOpen,
  Calendar,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Lock,
} from 'lucide-react';

export default function LandingPage() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="bg-black text-white min-h-[calc(100vh-4rem)]">
      {/* Hero Section */}
      <section className="relative overflow-hidden pt-16 pb-24 lg:pt-28 lg:pb-32">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-96 bg-lime-500/5 blur-[140px] pointer-events-none rounded-full" />

        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-zinc-900 border border-zinc-800 text-lime-400 text-xs font-bold mb-8">
            <span className="w-2 h-2 rounded-full bg-lime-400 animate-pulse" />
            University Student Collaborative Study Hub
          </div>

          <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-[1.1] text-zinc-100">
            Synchronize Study Circles. <br />
            <span className="text-lime-400">Share Real Academic Resources.</span>
          </h1>

          <p className="mt-6 text-base sm:text-lg text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            BrainSync connects university students in course-specific study groups. Exchange peer-reviewed lecture notes, discuss exam problems, and coordinate live study sessions.
          </p>

          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className="w-full sm:w-auto px-8 py-3.5 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-sm rounded-xl shadow-lg shadow-lime-400/20 transition-all flex items-center justify-center gap-2"
              >
                Go to Student Dashboard
                <ArrowRight className="w-4 h-4 stroke-[3]" />
              </Link>
            ) : (
              <>
                <Link
                  to="/register"
                  className="w-full sm:w-auto px-8 py-3.5 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-sm rounded-xl shadow-lg shadow-lime-400/20 transition-all flex items-center justify-center gap-2"
                >
                  Create Student Account
                  <ArrowRight className="w-4 h-4 stroke-[3]" />
                </Link>
                <Link
                  to="/login"
                  className="w-full sm:w-auto px-8 py-3.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-800 font-bold text-sm rounded-xl transition-all"
                >
                  Sign In
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Core Features */}
      <section className="py-20 bg-zinc-950 border-t border-zinc-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <h2 className="text-xs font-black uppercase tracking-wider text-lime-400 mb-2">Core Platform</h2>
            <p className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Built Exclusively for University Students
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-8 rounded-3xl bg-zinc-900/60 border border-zinc-800 hover:border-lime-500/40 transition-all flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-2xl bg-lime-400/10 text-lime-400 border border-lime-400/20 flex items-center justify-center mb-6">
                  <Users className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-white mb-2">Course Study Groups</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Create public or private subject circles. Join with a unique 6-character invite code, chat with classmates in real time, and solve doubts.
                </p>
              </div>
              <div className="mt-6 pt-6 border-t border-zinc-800/80">
                <Link to="/groups" className="text-xs font-bold text-lime-400 hover:text-lime-300 flex items-center gap-1.5">
                  Browse Groups <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            <div className="p-8 rounded-3xl bg-zinc-900/60 border border-zinc-800 hover:border-lime-500/40 transition-all flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-2xl bg-lime-400/10 text-lime-400 border border-lime-400/20 flex items-center justify-center mb-6">
                  <BookOpen className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-white mb-2">Curated Resource Library</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Upload actual lecture notes, cheatsheets, and past exam question papers. Peer-upvote high-yield materials and download files directly.
                </p>
              </div>
              <div className="mt-6 pt-6 border-t border-zinc-800/80">
                <Link to="/resources" className="text-xs font-bold text-lime-400 hover:text-lime-300 flex items-center gap-1.5">
                  Access Library <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            <div className="p-8 rounded-3xl bg-zinc-900/60 border border-zinc-800 hover:border-lime-500/40 transition-all flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-2xl bg-lime-400/10 text-lime-400 border border-lime-400/20 flex items-center justify-center mb-6">
                  <Calendar className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-white mb-2">Study Sessions</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Schedule group study sessions with meeting links (Google Meet, Zoom), RSVP to upcoming peer lectures, and stay synchronized before midterms.
                </p>
              </div>
              <div className="mt-6 pt-6 border-t border-zinc-800/80">
                <Link to="/sessions" className="text-xs font-bold text-lime-400 hover:text-lime-300 flex items-center gap-1.5">
                  View Sessions <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
