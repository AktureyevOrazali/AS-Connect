// Bencho Huddle pattern, adapted to the portal's existing two-person calls.
// Only real participants are displayed; a status ring never implies speech detection.
export function Huddle({ name, connected, muted }: { name: string; connected: boolean; muted: boolean }) {
  return <div className="bencho-huddle" aria-label="Участники аудиозвонка">
    {[{ name: 'Вы', detail: connected ? muted ? 'Микрофон выключен' : 'Микрофон включён' : 'Подключение', active: connected && !muted }, { name, detail: connected ? 'Звонок принят' : 'Ожидание соединения', active: connected }].map((member, index) => <div key={index}><span className="bencho-huddle-orb" data-connected={member.active || undefined} aria-hidden="true">{member.name.slice(0, 1).toUpperCase()}</span><b>{member.name}</b><small>{member.detail}</small></div>)}
  </div>;
}
