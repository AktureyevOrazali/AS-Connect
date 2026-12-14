import { useState } from 'react';
import { RollingCounter } from './RollingCounter';
import type { CommunityReaction } from '../../api/community';

// Bencho Emoji reactions interaction, adapted to persisted portal reactions.
// MIT. See THIRD_PARTY_NOTICES.md.
export function EmojiReactions({ reactions, userId, onReact }: { reactions: CommunityReaction[]; userId?: string; onReact: (emoji: string) => Promise<void> }) {
  const [pending, setPending] = useState(false);
  const emojis = [...new Set([...reactions.map(reaction => reaction.emoji), '👍', '❤️', '🎉', '👏'])];
  return <div className="bencho-reactions" role="group" aria-label="Реакции на сообщение" aria-busy={pending}>{emojis.map(emoji => {
    const count = reactions.filter(reaction => reaction.emoji === emoji).length;
    const selected = reactions.some(reaction => reaction.emoji === emoji && reaction.userId === userId);
    return <button type="button" key={emoji} className="cm-reaction" disabled={pending} aria-pressed={selected} aria-label={`${emoji}: ${count}. ${selected ? 'Убрать реакцию' : 'Добавить реакцию'}`} onClick={async () => { setPending(true); try { await onReact(emoji); } finally { setPending(false); } }}><span className="bencho-reaction-emoji">{emoji}</span>{count > 0 && <RollingCounter value={count} />}</button>;
  })}</div>;
}
