'use client';

import { useEffect, useState } from 'react';
import { formatDuration, formatElapsed, formatIstTime } from '@/lib/jobUtils';

interface TimedJob {
  status: string;
  startedAt?: string | null;
  workDoneAt?: string | null;
}

/**
 * Live elapsed timer for IN_PROGRESS jobs. Counts up from startedAt and stops
 * as soon as workDoneAt is set (it never counts to completedAt).
 */
export function JobTimer({ job, compact }: { job: TimedJob; compact?: boolean }) {
  const { status, startedAt, workDoneAt } = job;
  const running = status === 'IN_PROGRESS' && !!startedAt && !workDoneAt;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  if (status !== 'IN_PROGRESS' || !startedAt) return null;
  const start = new Date(startedAt).getTime();
  if (Number.isNaN(start)) return null;
  const end = workDoneAt ? new Date(workDoneAt).getTime() : now;
  const elapsed = formatElapsed(end - start);

  return (
    <span
      className={
        compact
          ? 'inline-flex items-center gap-1.5 text-xs font-semibold text-brand'
          : 'inline-flex items-center gap-2 rounded-full bg-brand-tint px-3 py-1 text-sm font-semibold text-brand'
      }
      title="Time since the job was started"
    >
      {running && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand" />}
      <span className="tabular-nums">{elapsed}</span>
    </span>
  );
}

/** "Started: …, Finished: …, Duration: Xh Ym" once both timestamps exist. */
export function JobDurationSummary({
  job,
  compact,
}: {
  job: Pick<TimedJob, 'startedAt' | 'workDoneAt'>;
  compact?: boolean;
}) {
  const { startedAt, workDoneAt } = job;
  if (!startedAt || !workDoneAt) return null;
  const duration = formatDuration(startedAt, workDoneAt);
  if (!duration) return null;
  return (
    <p className={compact ? 'text-xs text-ink/60' : 'text-sm text-ink/70'}>
      Started: {formatIstTime(startedAt)}, Finished: {formatIstTime(workDoneAt)}, Duration: {duration}
    </p>
  );
}
