import { Sheet } from './ui.jsx';
import SortableList from './SortableList.jsx';
import { FontPick, LookPick, ShapePick, Switch } from './LookOptions.jsx';
import { ACCENTS, setTheme, useSkin, useThemePrefs } from '../lib/theme.js';
import { fontFor, lookById } from '../lib/looks.js';
import { BUTTONS, orderedParts } from '../lib/homeLayout.js';
import { pupName } from '../session.js';

/** Everything about how pup+ looks for you. Changes show right away behind the sheet. */
export default function CustomizeSheet({ onClose }) {
  const t = useThemePrefs();
  const look = lookById(t.look);
  const skin = useSkin();
  const isPreset = ACCENTS.some((a) => a.hex === t.accent);
  const hidden = t.hidden || {};
  const off = t.buttonsOff || {};
  return (
    <Sheet title="Customize" onClose={onClose} actions={(close) => <button className="btn primary" onClick={close}>Done</button>}>
      <LookPick matches={t.accent === look.accent && fontFor(t).id === look.font} onMatch={() => setTheme({ accent: look.accent, font: null })} />

      <section className="set-group">
        <h3>Accent color</h3>
        <div className="swatches">
          {ACCENTS.map((a) => (
            <button key={a.id} className={`swatch${t.accent === a.hex ? ' on' : ''}`} style={{ '--c': a.hex }} onClick={() => setTheme({ accent: a.hex })} aria-label={a.name} title={a.name} aria-pressed={t.accent === a.hex} />
          ))}
          <label className={`swatch any${isPreset ? '' : ' on'}`} title="Pick any color">
            <input type="color" value={t.accent} onChange={(e) => setTheme({ accent: e.target.value })} aria-label="Pick any accent color" />
          </label>
        </div>
      </section>

      <FontPick sample={pupName()} />

      <ShapePick>
        <div className="cus-row">
          <span>Names under every tab</span>
          <Switch on={!!t.tabNames} label="Names under every tab" onChange={(v) => setTheme({ tabNames: v })} />
        </div>
      </ShapePick>

      <section className="set-group">
        <h3>Today page</h3>
        <p className="muted small">Drag to reorder, or turn off what you don’t use. Nothing you’ve logged is deleted.</p>
        <SortableList items={orderedParts(t.order, skin)} onReorder={(list) => setTheme({ order: list.map((x) => x.id) })} className="arrange-list" rowClass={() => 'cus-row'}>
          {(p, grip) => (
            <>
              <span className={hidden[p.id] ? 'off' : ''}>{p.title}</span>
              <Switch on={!hidden[p.id]} label={`Show ${p.title}`} onChange={(v) => setTheme({ hidden: { ...hidden, [p.id]: !v } })} />
              {grip}
            </>
          )}
        </SortableList>
        <button className="link-btn" onClick={() => setTheme({ order: null, hidden: {} })}>Put everything back</button>
      </section>

      <section className="set-group">
        <h3>Quick buttons</h3>
        <div className="chips">
          {BUTTONS.map((b) => (
            <button key={b.id} className={`chip${off[b.id] ? '' : ' on'}`} aria-pressed={!off[b.id]} onClick={() => setTheme({ buttonsOff: { ...off, [b.id]: !off[b.id] } })}>
              {b.title}
            </button>
          ))}
        </div>
      </section>
    </Sheet>
  );
}
