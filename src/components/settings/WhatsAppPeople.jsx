import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { whatsappApi } from './settingsModel';
import { Alert, Badge, Button, Card, Disclosure, Input, Select, useConfirm, useToast } from '../../ui';
import { Activity } from 'lucide-react';

const DID = { made: 'made a meme', published: 'posted to Instagram', scheduled: 'scheduled a post' };
const when = d => new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function Person({ member, disabled, onChange }) {
  const [name, setName] = useState(member.name);
  const [limit, setLimit] = useState(String(member.dailyLimit));
  useEffect(() => setName(member.name), [member.name]);
  useEffect(() => setLimit(String(member.dailyLimit)), [member.dailyLimit]);
  const owner = member.role === 'owner';

  const saveName = () => name.trim() !== member.name && onChange({ name: name.trim() });
  const saveLimit = () => {
    const n = Number(limit);
    if (limit.trim() === '' || !Number.isInteger(n) || n < 0) return setLimit(String(member.dailyLimit));
    if (n !== member.dailyLimit) onChange({ dailyLimit: n });
  };

  return (
    <li className="space-y-3 rounded-md border border-line p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[13px] font-semibold">+{member.phone}</span>
        <Badge size="sm" tone={owner ? 'ok' : 'neutral'}>{owner ? 'Owner' : 'Friend'}</Badge>
        {member.paused && <Badge size="sm" tone="warn">Paused</Badge>}
        <span className="ml-auto text-[12px] text-muted">
          {member.madeToday} meme{member.madeToday === 1 ? '' : 's'} today{member.dailyLimit ? ` of ${member.dailyLimit}` : ''}
        </span>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-[10rem] flex-1 text-[12px] font-semibold text-muted">
          Name
          <Input value={name} maxLength={40} placeholder="e.g. Ravi" disabled={disabled} onChange={e => setName(e.target.value)} onBlur={saveName} onKeyDown={e => e.key === 'Enter' && saveName()} />
        </label>
        <label className="text-[12px] font-semibold text-muted">
          Access
          <Select value={member.role} disabled={disabled} onChange={e => onChange({ role: e.target.value })}>
            <option value="friend">Friend: bot only</option>
            <option value="owner">Owner: bot and studio</option>
          </Select>
        </label>
        {!owner && (
          <label className="w-32 text-[12px] font-semibold text-muted">
            Memes a day (0 = no limit)
            <Input type="number" min="0" max="200" value={limit} disabled={disabled} onChange={e => setLimit(e.target.value)} onBlur={saveLimit} onKeyDown={e => e.key === 'Enter' && saveLimit()} />
          </label>
        )}
      </div>
      {!owner && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={member.canPost} disabled={disabled} onChange={e => onChange({ canPost: e.target.checked })} />
            May post and schedule on Instagram
          </label>
          <Button variant="ghost" size="sm" disabled={disabled} onClick={() => onChange({ paused: !member.paused })}>
            {member.paused ? 'Resume access' : 'Pause access'}
          </Button>
        </div>
      )}
    </li>
  );
}

/** Who the allowed numbers are, what each may do, and what they did. `refreshKey` changes when the list is saved. */
export default function WhatsAppPeople({ refreshKey }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [members, setMembers] = useState(null);
  const [activity, setActivity] = useState([]);
  const [who, setWho] = useState(''); // '' = everyone
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setMembers(await whatsappApi.members());
      setError(null);
    } catch (err) {
      setError(err.message || 'Could not load the people.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  useEffect(() => {
    let stale = false;
    setActivity([]);
    whatsappApi
      .activity(who)
      .then(a => !stale && setActivity(a))
      .catch(err => !stale && setError(err.message || 'Could not load the activity.'));
    return () => {
      stale = true;
    };
  }, [who, refreshKey]);

  const change = async (member, patch) => {
    if (patch.role === 'owner') {
      const ok = await confirm({
        title: `Make +${member.phone} an owner?`,
        body: 'An owner can sign in to this studio with full access, sign every device out, post to Instagram and has no daily limit.',
        confirmLabel: 'Make owner',
        tone: 'danger'
      });
      if (!ok) return;
    }
    setSaving(true);
    try {
      setMembers(await whatsappApi.updateMember(member.phone, patch));
      setError(null);
      toast.success('Saved.');
    } catch (err) {
      setError(err.message || 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card pad="lg">
      <h4 className="text-[17px] font-bold">People</h4>
      <p className="mb-5 mt-1 max-w-2xl text-[13.5px] leading-relaxed text-muted">
        <strong className="text-ink">Owners</strong> can do everything, including signing in to this studio. <strong className="text-ink">Friends</strong> can only use the bot. Add or remove numbers in the settings above.
      </p>
      {error && <Alert tone="bad" title="Could not complete that">{error}</Alert>}
      {members && !members.length && <p className="text-[13px] text-muted">No numbers yet.</p>}
      <ul className="space-y-3">
        {(members || []).map(m => (
          <Person key={m.phone} member={m} disabled={saving} onChange={patch => change(m, patch)} />
        ))}
      </ul>
      <div className="mt-5">
        <Disclosure icon={Activity} title="Recent activity" summary={activity.length ? `Latest: ${when(activity[0].at)}` : 'Nothing yet'}>
          <div className="mb-3 flex flex-wrap gap-2">
            {[{ phone: '', name: 'Everyone' }, ...(members || [])].map(m => (
              <Button key={m.phone} size="sm" variant={who === m.phone ? 'secondary' : 'ghost'} aria-pressed={who === m.phone} onClick={() => setWho(m.phone)}>
                {m.name || `+${m.phone}`}
              </Button>
            ))}
          </div>
          {!activity.length && <p className="text-[13px] text-muted">Nothing yet.</p>}
          <ul className="space-y-2 text-[13px]">
            {activity.map((a, i) => (
              <li key={i} className="flex flex-wrap gap-x-2">
                <span className="text-muted">{when(a.at)}</span>
                <span className="font-semibold">{a.name || `+${a.phone}`}</span>
                <span>{DID[a.kind] || a.kind}</span>
                {a.summary && <span className="text-muted">“{a.summary}”</span>}
                {a.memeId && (
                  <Link to={`/meme/${a.memeId}`} className="font-semibold underline">
                    Open
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </Disclosure>
      </div>
    </Card>
  );
}
