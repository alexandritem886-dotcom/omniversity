import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../store/AppContext';
import { Icon } from '../components/Icon';
import { EmptyState, PageHeader } from '../components/ui';
import { buildNotifications, type NotificationItem, type NotifTone } from '../lib/selectors';
import { formatShortDate } from '../lib/utils';

const GROUPS: { tone: NotifTone; label: string; hint: string }[] = [
  { tone: 'danger', label: 'Needs attention now', hint: 'Overdue work and urgent deadlines' },
  { tone: 'warn', label: 'Due very soon', hint: 'Today, tomorrow and the next few days' },
  { tone: 'info', label: 'Heads-up', hint: 'Coming up in the next week or so' },
  { tone: 'success', label: 'Good news', hint: 'Milestones and wins' },
];

export function NotificationsPage() {
  const { data, dismissNotifs, restoreNotifs, toast } = useApp();
  const navigate = useNavigate();
  const items = useMemo(() => buildNotifications(data), [data]);
  const dismissed = data.settings.dismissedNotifs ?? [];

  const grouped = useMemo(() => {
    const map = new Map<NotifTone, NotificationItem[]>();
    for (const g of GROUPS) map.set(g.tone, []);
    for (const n of items) map.get(n.tone)?.push(n);
    return map;
  }, [items]);

  const dangerCount = (grouped.get('danger') ?? []).length;
  const warnCount = (grouped.get('warn') ?? []).length;

  return (
    <div className="page">
      <PageHeader
        eyebrow="Stay aware"
        title="Notifications"
        subtitle="Live, zero-configuration reminders derived from your tasks, assignments, exams, opportunity deadlines and events. Nothing is pushed to you — everything stays on this device."
        actions={
          dismissed.length > 0 ? (
            <button
              className="btn btn-secondary"
              onClick={() => {
                void restoreNotifs().then(() => toast('Dismissed notifications restored.', 'info'));
              }}
            >
              <Icon name="RotateCcw" size={16} /> Restore dismissed ({dismissed.length})
            </button>
          ) : undefined
        }
      />

      <div className="notif-summary">
        <div className={`notif-summary-card ${dangerCount ? 'danger' : ''}`}>
          <span className="notif-summary-icon"><Icon name="CircleAlert" size={20} /></span>
          <div>
            <strong>{dangerCount}</strong>
            <span>need attention now</span>
          </div>
        </div>
        <div className={`notif-summary-card ${warnCount ? 'warn' : ''}`}>
          <span className="notif-summary-icon"><Icon name="Clock" size={20} /></span>
          <div>
            <strong>{warnCount}</strong>
            <span>due very soon</span>
          </div>
        </div>
        <div className="notif-summary-card">
          <span className="notif-summary-icon"><Icon name="Bell" size={20} /></span>
          <div>
            <strong>{items.length}</strong>
            <span>active reminders</span>
          </div>
        </div>
        <div className="notif-summary-card">
          <span className="notif-summary-icon"><Icon name="CheckCircle2" size={20} /></span>
          <div>
            <strong>{dismissed.length}</strong>
            <span>dismissed</span>
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon="Bell"
            title="All clear — nothing needs your attention"
            text="When a task or assessment approaches its date, or an opportunity deadline nears, it will appear here automatically. Add due dates to tasks and assessments to get reminders."
            action={
              dismissed.length > 0 ? (
                <button className="btn btn-secondary btn-sm" onClick={() => void restoreNotifs()}>
                  <Icon name="RotateCcw" size={15} /> Restore dismissed
                </button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className="notif-groups">
          {GROUPS.map((g) => {
            const list = grouped.get(g.tone) ?? [];
            if (!list.length) return null;
            return (
              <section key={g.tone} className={`notif-group tone-${g.tone}`}>
                <div className="notif-group-head">
                  <div>
                    <h2>{g.label}</h2>
                    <span>{g.hint}</span>
                  </div>
                  <span className="notif-count">{list.length}</span>
                </div>
                <div className="notif-list card">
                  {list.map((n) => (
                    <div key={n.id} className={`notif-row tone-${n.tone}`}>
                      <span className="notif-icon"><Icon name={n.icon} size={18} /></span>
                      <button className="notif-copy" onClick={() => navigate(n.route)}>
                        <strong>{n.title}</strong>
                        <span>{n.subtitle}</span>
                      </button>
                      {n.date && <span className="notif-date">{formatShortDate(n.date)}</span>}
                      <button className="btn btn-ghost btn-xs notif-open" onClick={() => navigate(n.route)}>
                        Open <Icon name="ArrowRight" size={13} />
                      </button>
                      <button
                        className="icon-btn subtle"
                        title="Dismiss until the due date changes"
                        aria-label={`Dismiss reminder for ${n.title}`}
                        onClick={() => void dismissNotifs([n.id])}
                      >
                        <Icon name="X" size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <div className="panel notif-explainer">
        <Icon name="Info" size={17} />
        <div>
          <strong>How reminders work</strong>
          <p>
            Omniversity derives notifications from what you already entered, so there is nothing extra to maintain. Dismissing a reminder hides it for that specific due date; if the date changes, the reminder returns. Overdue tasks and assessments are surfaced here, on the dashboard and on their source pages.
          </p>
        </div>
      </div>
    </div>
  );
}
