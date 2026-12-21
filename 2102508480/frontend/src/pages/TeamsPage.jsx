import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, MailPlus, MessageSquare, Plus, Shield, Trash2, UserPlus, Users, Edit3 } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import Avatar from '../components/common/Avatar';
import Badge from '../components/common/Badge';
import ConfirmDialog from '../components/common/ConfirmDialog';
import EmptyState from '../components/common/EmptyState';
import Modal from '../components/common/Modal';
import { CardSkeleton } from '../components/common/Skeleton';

export default function TeamsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [teams, setTeams] = useState([]);
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(true);

  const [teamModal, setTeamModal] = useState({ open: false, mode: 'create', name: '', description: '' });
  const [inviteModal, setInviteModal] = useState({ open: false, email: '', role: 'Team Member' });
  const [lastInvite, setLastInvite] = useState(null);
  const [deleteTeamConfirm, setDeleteTeamConfirm] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState(null);

  const loadTeams = async (preferredId) => {
    try {
      const { data } = await api.get('/teams');
      setTeams(data);
      const next = data.find((t) => t.id === (preferredId || selectedTeam?.id)) || data[0] || null;
      setSelectedTeam(next);
      if (next && next.my_role === 'Team Leader') {
        const invRes = await api.get(`/teams/${next.id}/invitations`);
        setInvitations(invRes.data || []);
      } else {
        setInvitations([]);
      }
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTeams();
  }, []);

  const handleSelectTeam = async (team) => {
    setSelectedTeam(team);
    setLastInvite(null);
    if (team.my_role === 'Team Leader') {
      try {
        const { data } = await api.get(`/teams/${team.id}/invitations`);
        setInvitations(data || []);
      } catch {
        setInvitations([]);
      }
    } else {
      setInvitations([]);
    }
  };

  const handleSaveTeam = async (e) => {
    e.preventDefault();
    try {
      if (teamModal.mode === 'create') {
        const { data } = await api.post('/teams', {
          name: teamModal.name,
          description: teamModal.description,
        });
        toast('Team created!', 'success');
        setTeamModal({ open: false, mode: 'create', name: '', description: '' });
        loadTeams(data.id);
      } else {
        await api.put(`/teams/${selectedTeam.id}`, {
          name: teamModal.name,
          description: teamModal.description,
        });
        toast('Team updated!', 'success');
        setTeamModal({ open: false, mode: 'create', name: '', description: '' });
        loadTeams(selectedTeam.id);
      }
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const handleDeleteTeam = async () => {
    if (!selectedTeam) return;
    try {
      await api.delete(`/teams/${selectedTeam.id}`);
      toast('Team deleted', 'success');
      setDeleteTeamConfirm(false);
      loadTeams();
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!selectedTeam) return;
    try {
      const { data } = await api.post(`/teams/${selectedTeam.id}/invite`, {
        email: inviteModal.email,
        role: inviteModal.role,
      });
      setLastInvite(data);
      toast(
        data.email_sent
          ? `Invitation emailed to ${data.invited_email}`
          : 'Invitation created! Share the secure token or link below.',
        'success'
      );
      setInviteModal({ open: false, email: '', role: 'Team Member' });
      loadTeams(selectedTeam.id);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const handleRoleToggle = async (member) => {
    const newRole = member.role === 'Team Leader' ? 'Team Member' : 'Team Leader';
    try {
      await api.patch(`/teams/${selectedTeam.id}/members/${member.id}/role`, { role: newRole });
      toast(`Role updated to ${newRole}`, 'success');
      loadTeams(selectedTeam.id);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const handleRemoveMember = async () => {
    if (!memberToRemove || !selectedTeam) return;
    try {
      await api.delete(`/teams/${selectedTeam.id}/members/${memberToRemove.id}`);
      toast('Member removed', 'success');
      setMemberToRemove(null);
      loadTeams(selectedTeam.id);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const copyText = (text) => {
    navigator.clipboard.writeText(text);
    toast('Copied to clipboard', 'success');
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  const isLeader = selectedTeam?.my_role === 'Team Leader';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#15162B] dark:text-white">
            Team Workspace
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage teams, invite members, assign roles, and monitor workload
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" onClick={() => navigate('/join-team')} className="btn-secondary">
            <UserPlus className="h-4 w-4" /> Join with Token
          </button>
          <button
            type="button"
            onClick={() => setTeamModal({ open: true, mode: 'create', name: '', description: '' })}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" /> Create Team
          </button>
        </div>
      </div>

      {teams.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No teams yet"
          description="Create your first team or join an existing team with an invitation token."
          action={
            <button
              type="button"
              onClick={() => setTeamModal({ open: true, mode: 'create', name: '', description: '' })}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" /> Create Your First Team
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Team List */}
          <div className="lg:col-span-4 space-y-3">
            {teams.map((t) => (
              <div
                key={t.id}
                onClick={() => handleSelectTeam(t)}
                className={`card-surface p-4 cursor-pointer transition-all ${
                  selectedTeam?.id === t.id
                    ? 'ring-2 ring-[#6257E8] border-[#6257E8]'
                    : 'hover:border-[#6257E8]/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-slate-900 dark:text-white">{t.name}</h3>
                  <Badge variant={t.my_role}>{t.my_role}</Badge>
                </div>
                {t.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{t.description}</p>
                )}
                <div className="mt-3 flex items-center gap-4 text-xs text-slate-500">
                  <span>{t.member_count} members</span>
                  <span>{t.project_count} projects</span>
                </div>
              </div>
            ))}
          </div>

          {/* Team Details */}
          {selectedTeam && (
            <div className="lg:col-span-8 space-y-5">
              <div className="card-surface p-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                        {selectedTeam.name}
                      </h2>
                      <Badge variant={selectedTeam.my_role}>{selectedTeam.my_role}</Badge>
                    </div>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                      {selectedTeam.description || 'No team description provided.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/chat?teamId=${selectedTeam.id}`)}
                      className="btn-secondary"
                    >
                      <MessageSquare className="h-4 w-4" /> Team Chat &amp; Call
                    </button>
                    {isLeader && (
                      <>
                        <button
                          type="button"
                          onClick={() => setInviteModal({ open: true, email: '', role: 'Team Member' })}
                          className="btn-primary"
                        >
                          <MailPlus className="h-4 w-4" /> Invite Member
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setTeamModal({
                              open: true,
                              mode: 'edit',
                              name: selectedTeam.name,
                              description: selectedTeam.description || '',
                            })
                          }
                          className="btn-secondary"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTeamConfirm(true)}
                          className="btn-ghost text-[#EF4444]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {lastInvite && (
                  <div className="mt-4 rounded-xl border border-[#6257E8]/30 bg-[#F2F1FE] dark:bg-[#25284A] p-4 space-y-2">
                    <p className="text-xs font-bold text-[#6257E8] dark:text-[#A78BFA]">
                      Invitation Ready for {lastInvite.invited_email}
                    </p>
                    <div className="flex items-center gap-2">
                      <input
                        readOnly
                        value={lastInvite.invite_url || lastInvite.token}
                        className="input-field text-xs font-mono py-1.5"
                      />
                      <button
                        type="button"
                        onClick={() => copyText(lastInvite.invite_url || lastInvite.token)}
                        className="btn-secondary py-1.5"
                      >
                        <Copy className="h-3.5 w-3.5" /> Copy
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Member Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(selectedTeam.members || []).map((member) => (
                  <div key={member.id} className="card-surface p-4 flex flex-col justify-between gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={member.user?.full_name} src={member.user?.avatar_url} size="md" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {member.user?.full_name}
                          </p>
                          <p className="text-xs text-slate-500 truncate">{member.user?.email}</p>
                        </div>
                      </div>
                      <Badge variant={member.role}>{member.role}</Badge>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(member.user?.skills || []).length > 0 ? (
                        member.user.skills.map((skill, idx) => (
                          <span
                            key={idx}
                            className="rounded-lg bg-[#EFEFFC] dark:bg-[#25284A] px-2 py-0.5 text-[11px] font-medium text-[#6257E8] dark:text-[#A78BFA]"
                          >
                            {skill}
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-slate-400">No skills listed</span>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-[#E5E6F3] dark:border-[#2D3158] flex items-center justify-between text-xs">
                      <span className="text-slate-500">
                        Active: <strong className="text-slate-800 dark:text-slate-200">{member.active_task_count}</strong> · Completed:{' '}
                        <strong className="text-[#22C55E]">{member.completed_task_count}</strong>
                      </span>
                      <div className="flex items-center gap-1">
                        {member.user_id !== user?.id && (
                          <button
                            type="button"
                            onClick={() => navigate(`/chat?teamId=${selectedTeam.id}&dm=${member.user_id}`)}
                            className="btn-ghost px-2 py-1 text-xs text-[#6257E8] dark:text-[#A78BFA]"
                            title={`Message ${member.user?.full_name}`}
                          >
                            <MessageSquare className="h-3.5 w-3.5" /> Chat
                          </button>
                        )}
                        {isLeader && member.user_id !== user?.id && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleRoleToggle(member)}
                              className="btn-ghost px-2 py-1 text-xs"
                              title="Toggle Team Role"
                            >
                              <Shield className="h-3.5 w-3.5" /> Role
                            </button>
                            <button
                              type="button"
                              onClick={() => setMemberToRemove(member)}
                              className="btn-ghost px-2 py-1 text-xs text-[#EF4444]"
                              title="Remove Member"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Invitations Table for Team Leaders */}
              {isLeader && invitations.length > 0 && (
                <div className="card-surface p-5">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Team Invitations</h3>
                  <div className="space-y-2">
                    {invitations.map((inv) => (
                      <div
                        key={inv.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E6F3] dark:border-[#2D3158] px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-slate-800 dark:text-slate-100">{inv.invited_email}</span>
                          <span className="ml-2 text-slate-400">({inv.role})</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge>{inv.status}</Badge>
                          {inv.status === 'Pending' && (
                            <button
                              type="button"
                              onClick={() => copyText(inv.token)}
                              className="btn-ghost px-2 py-1 text-xs"
                            >
                              <Copy className="h-3 w-3" /> Token
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Create/Edit Team Modal */}
      <Modal
        open={teamModal.open}
        onClose={() => setTeamModal({ ...teamModal, open: false })}
        title={teamModal.mode === 'create' ? 'Create New Team' : 'Edit Team'}
      >
        <form onSubmit={handleSaveTeam} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Team Name</label>
            <input
              type="text"
              required
              value={teamModal.name}
              onChange={(e) => setTeamModal({ ...teamModal, name: e.target.value })}
              placeholder="e.g. Capstone AI Squad"
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Description</label>
            <textarea
              rows={3}
              value={teamModal.description}
              onChange={(e) => setTeamModal({ ...teamModal, description: e.target.value })}
              placeholder="What is this team working on?"
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTeamModal({ ...teamModal, open: false })} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              {teamModal.mode === 'create' ? 'Create Team' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Invite Modal */}
      <Modal
        open={inviteModal.open}
        onClose={() => setInviteModal({ ...inviteModal, open: false })}
        title={`Invite to ${selectedTeam?.name}`}
      >
        <form onSubmit={handleInvite} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Member Email</label>
            <input
              type="email"
              required
              value={inviteModal.email}
              onChange={(e) => setInviteModal({ ...inviteModal, email: e.target.value })}
              placeholder="teammate@university.edu"
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Role</label>
            <select
              value={inviteModal.role}
              onChange={(e) => setInviteModal({ ...inviteModal, role: e.target.value })}
              className="input-field"
            >
              <option value="Team Member">Team Member</option>
              <option value="Team Leader">Team Leader</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setInviteModal({ ...inviteModal, open: false })} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Generate Invite
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTeamConfirm}
        onClose={() => setDeleteTeamConfirm(false)}
        onConfirm={handleDeleteTeam}
        title="Delete Team"
        description={`Deleting "${selectedTeam?.name}" will also delete all of its projects and tasks. Continue?`}
        confirmLabel="Delete Team"
      />

      <ConfirmDialog
        open={Boolean(memberToRemove)}
        onClose={() => setMemberToRemove(null)}
        onConfirm={handleRemoveMember}
        title="Remove Team Member"
        description={`Remove ${memberToRemove?.user?.full_name} from ${selectedTeam?.name}?`}
        confirmLabel="Remove Member"
      />
    </div>
  );
}
