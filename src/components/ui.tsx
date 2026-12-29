import { useEffect, type ReactNode } from 'react';
import { Icon } from './Icon';
import { clamp } from '../lib/utils';

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal modal-${size}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle && <p className="modal-sub">{subtitle}</p>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <Icon name="X" size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-danger"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="confirm-text">{message}</p>
    </Modal>
  );
}

export function ProgressRing({
  value,
  size = 92,
  stroke = 9,
  label,
  sublabel,
  color = 'var(--primary)',
}: {
  value: number;
  size?: number;
  stroke?: number;
  label?: string;
  sublabel?: string;
  color?: string;
}) {
  const v = clamp(value);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="ring-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="ring-svg">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--ring-track)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (v / 100) * c}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="ring-progress"
        />
      </svg>
      <div className="ring-center">
        <strong style={{ fontSize: size * 0.24 }}>{label ?? `${Math.round(v)}%`}</strong>
        {sublabel && <span>{sublabel}</span>}
      </div>
    </div>
  );
}

export function ProgressBar({ value, color, height = 7, className = '' }: { value: number; color?: string; height?: number; className?: string }) {
  return (
    <div className={`progress ${className}`} style={{ height }}>
      <div className="progress-fill" style={{ width: `${clamp(value)}%`, background: color ?? 'var(--primary)' }} />
    </div>
  );
}

export function EmptyState({
  icon = 'Sparkles',
  title,
  text,
  action,
  compact = false,
}: {
  icon?: string;
  title: string;
  text?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`empty ${compact ? 'empty-compact' : ''}`}>
      <div className="empty-icon">
        <Icon name={icon} size={compact ? 20 : 26} />
      </div>
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

export function StatCard({
  icon,
  label,
  value,
  hint,
  tone = 'default',
  onClick,
}: {
  icon: string;
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: 'default' | 'primary' | 'accent' | 'warm' | 'cool';
  onClick?: () => void;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={`stat-card tone-${tone} ${onClick ? 'stat-click' : ''}`} onClick={onClick}>
      <span className="stat-icon">
        <Icon name={icon} size={19} />
      </span>
      <div className="stat-copy">
        <span className="stat-label">{label}</span>
        <strong className="stat-value">{value}</strong>
        {hint && <span className="stat-hint">{hint}</span>}
      </div>
    </Tag>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function StatusPill({ status, tone }: { status: string; tone?: 'ok' | 'warn' | 'danger' | 'info' | 'muted' }) {
  const derived = tone ?? statusTone(status);
  return <span className={`pill pill-${derived}`}>{status}</span>;
}

export function statusTone(status: string): 'ok' | 'warn' | 'danger' | 'info' | 'muted' {
  const s = status.toLowerCase();
  if (['active', 'finished', 'verified', 'mastered', 'complete', 'completed', 'paid', 'graded', 'achieved', 'offer', 'written', 'submitted'].some((x) => s.includes(x))) return 'ok';
  if (['in progress', 'reading', 'preparing', 'drafting', 'draft', 'submitted', 'scheduled', 'confirmed', 'exploring', 'validated', 'interview', 'in-progress'].some((x) => s.includes(x))) return 'info';
  if (['overdue', 'urgent', 'high', 'danger', 'closed', 'abandoned', 'paused', 'parked', 'on hold', 'promoted'].some((x) => s.includes(x))) return 'warn';
  if (['want', 'saved', 'spark', 'planning', 'researching', 'todo', 'planned'].some((x) => s.includes(x))) return 'muted';
  return 'muted';
}
