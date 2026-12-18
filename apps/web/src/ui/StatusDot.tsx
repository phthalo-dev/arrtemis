import * as s from './styles.js';

/** The status vocabulary shared by every list: what a dot's colour and default label mean. */
export type StatusKey = 'ok' | 'missing' | 'queued' | 'unmonitored' | 'error';

const DEFAULT_LABEL: Record<StatusKey, string> = {
  ok: 'OK',
  missing: 'Missing',
  queued: 'Queued',
  unmonitored: 'Unmonitored',
  error: 'Error',
};

/** A small coloured dot plus a text label. With `hideLabel` the label stays for screen readers. */
export function StatusDot({
  status,
  label,
  hideLabel = false,
}: {
  status: StatusKey;
  label?: string;
  hideLabel?: boolean;
}) {
  return (
    <span className={s.dotRow}>
      <span className={`${s.dot} ${s.dotColor[status]}`} aria-hidden="true" />
      <span className={hideLabel ? s.srOnly : undefined}>{label ?? DEFAULT_LABEL[status]}</span>
    </span>
  );
}
