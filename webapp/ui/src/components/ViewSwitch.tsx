import './view-switch.css';

/* The one control shared by both designs. It changes how the console looks,
 * never what was planned: the plan and the settings stay as they are. */

export function ViewSwitch({ simple, onChange }: {
  simple: boolean; onChange: (simple: boolean) => void;
}) {
  return (
    <button type="button" role="switch" aria-checked={simple}
      className="view-switch" onClick={() => onChange(!simple)}
      title={simple ? 'Return to the standard design' : 'Switch to a plain black and white design'}>
      <span className="view-switch-track" aria-hidden="true" />
      Simple view
    </button>
  );
}
