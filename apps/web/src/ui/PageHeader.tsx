import type { ReactNode } from 'react';
import * as s from './styles.js';

/** Compact page header: title, optional count, right-aligned actions, and a toolbar row below. */
export function PageHeader({
  title,
  count,
  actions,
  children,
}: {
  title: string;
  count?: number;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header>
      <div className={s.header}>
        <h1 className={s.headerTitle}>{title}</h1>
        {count !== undefined && <span className={s.headerCount}>{count}</span>}
        {actions && <div className={s.headerActions}>{actions}</div>}
      </div>
      {children && <div className={s.headerToolbar}>{children}</div>}
    </header>
  );
}
