import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { initials } from '../utils/format';

export function Modal({ title, onClose, children, footer, width = 640 }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal" style={{ width }}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const h = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  return { open, setOpen, ref };
}

export function Dropdown({ trigger, children, align = 'left', className = '' }) {
  const { open, setOpen, ref } = usePopover();
  return (
    <div className={`dd ${className}`} ref={ref}>
      <div onClick={() => setOpen(!open)}>{trigger}</div>
      {open && (
        <div className={`dd-menu ${align}`} onClick={(e) => e.target.closest('[data-close]') && setOpen(false)}>
          {typeof children === 'function' ? children(() => setOpen(false)) : children}
        </div>
      )}
    </div>
  );
}

export function Avatar({ name, size = 22, solid }) {
  if (solid) {
    return <span className="avatar solid" style={{ width: size, height: size, fontSize: size * 0.45 }}>{initials(name).slice(0, 1)}</span>;
  }
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials(name)}
    </span>
  );
}

export function TagChip({ tag, onRemove, colors }) {
  const color = tag.color || colors?.[tag.name] || '#A3A3A3';
  return (
    <span className="tag-chip" style={{ background: `${color}66`, color: '#2b2b2b' }}>
      {tag.name}
      {onRemove && <X size={11} className="tag-x" onClick={(e) => { e.stopPropagation(); onRemove(); }} />}
    </span>
  );
}

export const Spinner = () => <div className="spinner" />;

export function Empty({ icon, title, children }) {
  return (
    <div className="empty">
      {icon}
      <h4>{title}</h4>
      {children}
    </div>
  );
}

export function confirmAsk(msg) {
  return window.confirm(msg);
}
