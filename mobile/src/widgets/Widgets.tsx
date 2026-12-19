'use no memo';
// The three home-screen widgets. Widget code can only use the widget library's building
// blocks (no hooks, no normal React Native views); they're drawn as an image on the phone.
import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import type { WidgetSnapshot } from './data';

const BG = '#0E1014';
const CARD = '#262A31';
const TEXT = '#F2F4F7';
const MUTED = '#9AA1AD';
const LIME = '#D7F56B';
const RED = '#FF8F84';
const BOLD = 'JakartaExtraBold';
const SEMI = 'JakartaSemiBold';

export const WIDGET_NAMES = { spent: 'SpentMonth', add: 'QuickAdd', habits: 'TodayHabits' } as const;

function rupees(n: number) {
  const neg = n < 0;
  const s = Math.round(Math.abs(n)).toString();
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${neg ? '−' : ''}₹${rest ? rest + ',' + last3 : last3}`;
}

const CLOVER =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-52 -52 104 104"><g fill="' + LIME + '">' +
  [0, 90, 180, 270]
    .map((r) => `<path transform="rotate(${r})" d="M0 -2 C-26 -18 -28 -46 -12 -48 C-5 -49 0 -43 0 -37 C0 -43 5 -49 12 -48 C28 -46 26 -18 0 -2 Z"/>`)
    .join('') +
  '<circle r="15"/></g><path d="M6 6 C14 24 22 34 34 42" fill="none" stroke="' + LIME + '" stroke-width="7" stroke-linecap="round"/></svg>';

function ring(fraction: number, size: number) {
  const r = 40;
  const c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, fraction));
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">` +
    `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${CARD}" stroke-width="12"/>` +
    (f > 0
      ? `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${LIME}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${c * f} ${c}" transform="rotate(-90 50 50)"/>`
      : '') +
    '</svg>'
  );
}

export function SpentWidget({ snap }: { snap: WidgetSnapshot | null }) {
  const m = snap?.month;
  const over = m?.left != null && m.left < 0;
  const frac = m?.budget ? Math.min(1, Math.max(0, m.spent / m.budget)) : 0;
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'tracker:///insights' }}
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: BG, borderRadius: 24, padding: 16, justifyContent: 'space-between' }}
      accessibilityLabel="Daywise: spent this month"
    >
      <TextWidget text={m ? `Spent in ${m.name}` : 'Daywise'} style={{ fontSize: 13, fontFamily: SEMI, color: MUTED }} />
      <TextWidget text={m ? rupees(m.spent) : 'Open the app once'} style={{ fontSize: m ? 30 : 16, fontFamily: BOLD, color: TEXT }} />
      {m?.budget ? (
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'column', flexGap: 6 }}>
          <FlexWidget style={{ width: 'match_parent', height: 8, borderRadius: 4, backgroundColor: CARD, flexDirection: 'row' }}>
            {frac > 0 ? <FlexWidget style={{ flex: frac, height: 8, borderRadius: 4, backgroundColor: over ? RED : LIME }} /> : <FlexWidget style={{ flex: 0, height: 8 }} />}
            {frac < 1 ? <FlexWidget style={{ flex: 1 - frac, height: 8 }} /> : <FlexWidget style={{ flex: 0, height: 8 }} />}
          </FlexWidget>
          <TextWidget
            text={`${rupees(m.left ?? 0)} left of ${rupees(m.budget)}`}
            style={{ fontSize: 13, fontFamily: SEMI, color: over ? RED : MUTED }}
          />
        </FlexWidget>
      ) : (
        <TextWidget text="No monthly budget set" style={{ fontSize: 12, fontFamily: SEMI, color: MUTED }} />
      )}
    </FlexWidget>
  );
}

export function QuickAddWidget() {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'tracker:///' }}
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: BG, borderRadius: 24, padding: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexGap: 10 }}
      accessibilityLabel="Daywise: add an expense"
    >
      <SvgWidget svg={CLOVER} style={{ height: 40, width: 40 }} />
      <FlexWidget style={{ flexDirection: 'column' }}>
        <TextWidget text="Add expense" style={{ fontSize: 16, fontFamily: BOLD, color: TEXT }} />
        <TextWidget text="Tap to open the keypad" style={{ fontSize: 11, fontFamily: SEMI, color: MUTED }} />
      </FlexWidget>
    </FlexWidget>
  );
}

export function HabitsWidget({ snap }: { snap: WidgetSnapshot | null }) {
  const h = snap?.habits;
  const total = h?.total ?? 0;
  const done = h?.done ?? 0;
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'tracker:///habits' }}
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: BG, borderRadius: 24, padding: 14, flexDirection: 'row', alignItems: 'center', flexGap: 14 }}
      accessibilityLabel={`Daywise habits: ${done} of ${total} done today`}
    >
      <SvgWidget svg={ring(total ? done / total : 0, 84)} style={{ height: 84, width: 84 }} />
      <FlexWidget style={{ flexDirection: 'column', flexGap: 2 }}>
        <TextWidget text={h ? `${done}/${total} today` : 'Habits'} style={{ fontSize: 22, fontFamily: BOLD, color: TEXT }} />
        <TextWidget
          text={!h ? 'Open the app once' : total === 0 ? 'Nothing due today' : done === total ? 'All done 🎉' : `${total - done} to go`}
          style={{ fontSize: 13, fontFamily: SEMI, color: MUTED }}
        />
        {h && h.bestStreak > 0 ? (
          <TextWidget text={`🔥 ${h.bestStreak} · ${h.bestName ?? ''}`} style={{ fontSize: 12, fontFamily: SEMI, color: LIME }} maxLines={1} />
        ) : (
          <TextWidget text=" " style={{ fontSize: 12 }} />
        )}
      </FlexWidget>
    </FlexWidget>
  );
}
