import { Check } from 'lucide-react';

/**
 * Where am I in the three-step round trip.
 *
 * The two lanes below say what's outstanding, but they don't say how much of
 * the whole thing is left — and the middle step is one the app can't perform,
 * so people need to know it's theirs before they start looking for a button.
 *
 * `current` is 1-based and points at the step still to be done; everything
 * before it is complete. Step 3 with `done` set is the terminal state.
 */
const STEPS = [
  { label: 'Upload RFP', hint: 'Done here' },
  { label: 'Add to OneDrive', hint: 'You do this' },
  { label: 'Get results', hint: 'Automatic' }
];

export default function HandoffSteps({ current = 1, done = false }) {
  return (
    <div className="steps-card" role="group" aria-label={`Step ${current} of ${STEPS.length}`}>
      <div className="step-bar">
        {STEPS.map((step, i) => {
          const n = i + 1;
          const isDone = done || n < current;
          const isActive = !done && n === current;
          return (
            <div className="step-item" key={step.label}>
              <div className="step-col">
                <div className={`step-circle${isDone ? ' done' : isActive ? ' active' : ''}`}>
                  {isDone ? <Check size={15} strokeWidth={3} /> : n}
                </div>
                <div className={`step-lbl${isDone ? ' done' : isActive ? ' active' : ''}`}>{step.label}</div>
                {/* Only under the step being worked on — three hints at once is
                    just more text to read past. */}
                {isActive && <div className="step-hint">{step.hint}</div>}
              </div>
              {n < STEPS.length && <div className={`step-line${isDone ? ' done' : ''}`} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
