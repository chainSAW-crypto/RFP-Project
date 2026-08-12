import { Check, X } from 'lucide-react';

/**
 * One artefact in the handoff pipeline.
 *
 * `state` drives both the colour and the glyph, so the two lanes can be read at
 * a glance without parsing any text:
 *   done   ✓  finished
 *   active ⟳  in progress, nothing for you to do
 *   attn   !  waiting on you
 *   idle   ○  not started yet
 *   failed ✕  went wrong
 */
const GLYPH = {
  done: <Check size={15} strokeWidth={3} />,
  active: <span className="spin" />,
  attn: '!',
  idle: '',
  failed: <X size={15} strokeWidth={3} />
};

export default function PipelineLane({ state = 'idle', title, subtitle, children, actions }) {
  return (
    <div className={`lane ${state}`}>
      <div className="lane-icon">{GLYPH[state]}</div>
      <div className="lane-body">
        <div className="lane-title">{title}</div>
        {subtitle && <div className="lane-sub">{subtitle}</div>}
        {children}
        {actions && <div className="lane-actions">{actions}</div>}
      </div>
    </div>
  );
}
