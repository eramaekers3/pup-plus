import { Icon } from './ui.jsx';
import { clock, hhmmLabel } from '../lib/dates.js';

/**
 * Meals, walk and sleep as tiles that show how things stand and log when you tap them (Mist and Glow).
 * A walk or nap in progress lights its tile up, and tapping it ends it.
 */
export default function HomeTiles({ off, meals, walk, sleep, small }) {
  const right = [!off.walk && <Tile key="walk" id="walk" {...walk} />, !off.sleep && <Tile key="sleep" id="sleep" {...sleep} />].filter(Boolean);
  return (
    <>
      <div className="tiles">
        {!off.meal && <MealTile {...meals} />}
        {right.length > 0 && <div className="tiles-side">{right}</div>}
      </div>
      {small.length > 0 && (
        <div className="rounds">
          {small.map((b) => (
            <button key={b.id} className={`rd-${b.id}${b.on ? ' on' : ''}`} onClick={b.onTap}>
              <span><Icon name={b.icon} size={23} /></span>
              {b.name}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function Tile({ id, icon, label, value, sub, on, onTap }) {
  return (
    <button className={`tile tl-${id}${on ? ' on' : ''}`} onClick={onTap}>
      <span className="tl-top">
        {label}
        <span className="tl-ic"><Icon name={icon} size={20} /></span>
      </span>
      <b>{value}</b>
      <small>{sub}</small>
    </button>
  );
}

function MealTile({ since, plan, nextId, onLog, onOpen }) {
  return (
    <div className="tile tl-meal">
      <span className="tl-top">
        Meals
        <span className="tl-ic"><Icon name="bowl" size={20} /></span>
      </span>
      <b>{since}</b>
      <div className="tl-meals">
        {plan.map(({ m, fed, late }) => (
          <button key={m.id} className={`${fed ? 'fed' : ''}${late ? ' late' : ''}${m.id === nextId ? ' next' : ''}`} onClick={() => (fed ? onOpen(fed) : onLog(m.id))}>
            <i>{fed && <Icon name="check" size={13} />}</i>
            <span>{m.label}</span>
            <small>{fed ? clock(fed.at) : hhmmLabel(m.time)}</small>
          </button>
        ))}
        {!nextId && (
          <button className="next" onClick={() => onLog()}>
            <i><Icon name="plus" size={13} /></i>
            <span>{plan.length ? 'Extra meal' : 'Log a meal'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
