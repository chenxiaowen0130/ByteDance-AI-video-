'use client';

import { useState, useEffect } from 'react';

interface TeamMember {
  id: string;
  email: string;
  role: 'admin' | 'member';
  createdAt: number;
}

export default function TeamPage() {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [membersError, setMembersError] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [inviteSent, setInviteSent] = useState(false);

  const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001';

  const authHeader = () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : '';
    return { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  };

  useEffect(() => {
    async function load() {
      setLoadingMembers(true);
      try {
        const res = await fetch(`${apiBase}/api/team/members`, { headers: authHeader() });
        if (!res.ok) throw new Error('Failed to load members');
        const data = (await res.json()) as { members: TeamMember[] };
        setMembers(data.members);
      } catch {
        setMembersError('Could not load team members.');
      } finally {
        setLoadingMembers(false);
      }
    }
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError('');
    setInviteSent(false);
    setInviteLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/team/invite`, {
        method: 'POST',
        headers: authHeader(),
        body: JSON.stringify({ email: inviteEmail, role: 'member' }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setInviteError(data.error ?? 'Failed to send invitation');
      } else {
        setInviteSent(true);
        setInviteEmail('');
        setTimeout(() => setInviteSent(false), 5000);
      }
    } catch {
      setInviteError('Network error — please try again');
    } finally {
      setInviteLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-gray-900 rounded-xl border border-gray-800 p-6">
        <h2 className="text-lg font-semibold text-white mb-4">Team Members</h2>

        {loadingMembers ? (
          <p className="text-sm text-gray-400 animate-pulse">Loading members…</p>
        ) : membersError ? (
          <p className="text-sm text-red-400">{membersError}</p>
        ) : members.length === 0 ? (
          <p className="text-sm text-gray-400 mb-4">
            No team members yet. Invite collaborators to work together on video projects.
          </p>
        ) : (
          <div className="space-y-2 mb-4">
            {members.map((m) => (
              <div key={m.id} className="flex items-center justify-between py-2 border-b border-gray-800 last:border-0">
                <div>
                  <p className="text-sm text-white">{m.email}</p>
                  <p className="text-xs text-gray-500">Joined {new Date(m.createdAt).toLocaleDateString()}</p>
                </div>
                <span className="px-2 py-0.5 rounded text-xs bg-gray-800 text-gray-300 capitalize">
                  {m.role}
                </span>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleInvite} className="flex gap-2 mt-4">
          <input
            type="email"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="colleague@example.com"
            className="flex-1 px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white placeholder-gray-500 focus:ring-2 focus:ring-blue-500 outline-none"
          />
          <button
            type="submit"
            disabled={!inviteEmail.trim() || inviteLoading}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed text-white text-sm rounded-lg transition-colors"
          >
            {inviteLoading ? 'Sending…' : 'Invite'}
          </button>
        </form>
        {inviteError && <p className="mt-2 text-sm text-red-400">{inviteError}</p>}
        {inviteSent && (
          <p className="mt-2 text-sm text-green-400">✓ Invitation sent to {inviteEmail}!</p>
        )}
        <p className="mt-2 text-xs text-gray-500">
          Invitations expire after 7 days.
        </p>
      </div>
    </div>
  );
}
