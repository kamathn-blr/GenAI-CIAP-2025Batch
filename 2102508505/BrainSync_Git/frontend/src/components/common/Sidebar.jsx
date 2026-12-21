import React, { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import {
  LayoutDashboard,
  Users,
  FolderArchive,
  UploadCloud,
  PlusCircle,
  Shield,
  Layers,
  Sparkles,
  Code2,
  Key,
  BookOpen,
  ExternalLink,
} from 'lucide-react';

export const Sidebar = ({ isMobile, onCloseMobile }) => {
  const { user, isAdmin } = useAuth();
  const [joinedGroups, setJoinedGroups] = useState([]);

  useEffect(() => {
    const fetchJoinedGroups = async () => {
      try {
        const { data } = await api.get('/groups?joined=true');
        if (data && data.success && Array.isArray(data.groups)) {
          setJoinedGroups(data.groups || []);
        }
      } catch (err) {
        // silent fail
      }
    };
    fetchJoinedGroups();
  }, []);

  const navItems = [
    { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    { name: 'Study Groups', path: '/groups', icon: Users },
    { name: 'Resource Library', path: '/resources', icon: FolderArchive },
    { name: 'Upload Notes', path: '/resources/upload', icon: UploadCloud },
    { name: 'AI Study Tutor', path: '/ai-assistant', icon: Sparkles },
    { name: 'Developer & APIs', path: '/developer', icon: Code2 },
  ];

  const handleLinkClick = () => {
    if (isMobile && onCloseMobile) onCloseMobile();
  };

  const safeUserName =
    typeof user?.full_name === 'object' && user?.full_name !== null
      ? user.full_name.message || user.full_name.code || 'Student'
      : user?.full_name || 'Student';

  const safeCollege =
    typeof user?.college === 'object' && user?.college !== null
      ? user.college.message || user.college.code || 'Student'
      : user?.college || 'Student';

  return (
    <aside className="w-64 bg-white border-r border-slate-100 flex flex-col h-[calc(100vh-4rem)] sticky top-16 select-none">
      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-6">
        <div>
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-3 mb-2">
            Main Menu
          </div>
          <nav className="space-y-1">
            {navItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={handleLinkClick}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`
                }
              >
                <item.icon className="w-4 h-4" />
                <span>{item.name}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        {/* My Study Groups Section */}
        <div>
          <div className="flex items-center justify-between px-3 mb-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              My Groups ({joinedGroups.length})
            </span>
            <NavLink
              to="/groups"
              onClick={handleLinkClick}
              className="text-slate-400 hover:text-indigo-600 transition-colors"
              title="Create Study Group"
            >
              <PlusCircle className="w-4 h-4" />
            </NavLink>
          </div>

          <div className="space-y-1">
            {joinedGroups.length === 0 ? (
              <div className="px-3 py-2 text-xs text-slate-400 italic">
                No groups joined yet
              </div>
            ) : (
              joinedGroups.slice(0, 5).map((group) => {
                const safeName =
                  typeof group.name === 'object' && group.name !== null
                    ? group.name.message || group.name.code || 'Study Group'
                    : group.name || 'Study Group';

                return (
                  <NavLink
                    key={group.id}
                    to={`/groups/${group.id}`}
                    onClick={handleLinkClick}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold truncate transition-colors ${
                        isActive
                          ? 'bg-indigo-50 text-indigo-700 font-bold'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`
                    }
                  >
                    <div className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
                    <span className="truncate">{safeName}</span>
                  </NavLink>
                );
              })
            )}

            {joinedGroups.length > 5 && (
              <NavLink
                to="/groups"
                onClick={handleLinkClick}
                className="block px-3 py-1.5 text-[11px] text-indigo-600 font-semibold hover:underline"
              >
                View all ({joinedGroups.length}) →
              </NavLink>
            )}
          </div>
        </div>

        {/* Developer Documentation Link */}
        <div>
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-3 mb-2">
            API Documentation
          </div>
          <a
            href="/api-docs"
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-indigo-600 hover:bg-indigo-50/60 transition-colors"
          >
            <div className="flex items-center gap-3">
              <BookOpen className="w-4 h-4 text-indigo-500" />
              <span>Swagger UI</span>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
          </a>
        </div>

        {/* Platform Admin Quick Link */}
        {isAdmin && (
          <div>
            <div className="text-[11px] font-bold text-amber-500 uppercase tracking-wider px-3 mb-2 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Administration
            </div>
            <NavLink
              to="/admin"
              onClick={handleLinkClick}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  isActive
                    ? 'bg-amber-600 text-white shadow-md shadow-amber-200'
                    : 'text-amber-800 bg-amber-50/60 hover:bg-amber-100/60'
                }`
              }
            >
              <Shield className="w-4 h-4" />
              <span>Admin Portal</span>
            </NavLink>
          </div>
        )}
      </div>

      {/* Footer Profile Mini-card */}
      <div className="p-4 border-t border-slate-100 bg-slate-50/50">
        <div className="flex items-center gap-3">
          <img
            src={user?.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(safeUserName)}`}
            alt=""
            className="w-9 h-9 rounded-full object-cover border border-slate-200"
          />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-slate-800 truncate">{safeUserName}</p>
            <p className="text-[11px] text-slate-400 truncate">{safeCollege}</p>
          </div>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
