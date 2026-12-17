// The money bot: chat about your spending. The AI looks numbers up with tools on the server
// (totals, entries, your budget month), so answers come from your real data.
import { useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAiStatus, useAsk, useInsights, useMe } from '@/api/hooks';
import type { ChatTurn, Insights } from '@/api/types';
import { BackHeader } from '@/components/ui';
import { BotAvatar } from '@/components/BotAvatar';
import { addDays, isoDate, money, MONTHS_LONG, parseIsoDate } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

type Message = ChatTurn & { error?: boolean };

/** The chat survives leaving and reopening the bot while the app is open. */
let savedChat: Message[] = [];

/** Questions built from your own numbers, so they're worth asking. */
function buildSuggestions(month?: Insights, last?: Insights): string[] {
  const out: string[] = ["Today's stats", 'How are my habits going this week?'];
  const monthName = month ? MONTHS_LONG[parseIsoDate(month.start).getMonth()] : 'this month';
  const lastName = last ? MONTHS_LONG[parseIsoDate(last.start).getMonth()] : 'last month';
  const top = month?.byCategory[0];
  if (top) out.push(`How does ${top.name} this month compare to ${lastName}?`);
  out.push(`What were my 5 biggest expenses in ${monthName}?`);
  if (month?.budget) out.push(`Am I on track with my ${money(month.budget)} budget?`);
  else out.push('How much am I spending per day this month?');
  if (month?.owedToYou) out.push('Who did I lend money to recently, and how much?');
  const lastSecond = last?.byCategory[1] ?? last?.byCategory[0];
  if (lastSecond) out.push(`How much did I spend on ${lastSecond.name} in ${lastName}?`);
  out.push('Which day did I spend the most this month?');
  out.push('How many no-spend days did I have this month?');
  out.push('Where could I cut back next month?');
  return out;
}

function BotLine({ children, error }: { children: string; error?: boolean }) {
  const { theme } = useTheme();
  return (
    <View style={styles.botRow}>
      <BotAvatar size={30} />
      <View style={[styles.bubble, { backgroundColor: theme.card }]}>
        <Text style={[styles.bubbleText, { color: error ? theme.danger : theme.text }]}>{children}</Text>
      </View>
    </View>
  );
}

export default function AskScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const ask = useAsk();
  const { data: ai } = useAiStatus();
  const { data: me } = useMe();
  const { data: month } = useInsights('MONTH', isoDate(new Date()));
  const { data: last } = useInsights('MONTH', month ? isoDate(addDays(parseIsoDate(month.start), -1)) : isoDate(new Date()));
  const [turns, setTurnsState] = useState<Message[]>(savedChat);
  const [text, setText] = useState('');
  const scroll = useRef<ScrollViewInstance>(null);

  const setTurns = (update: (cur: Message[]) => Message[]) =>
    setTurnsState((cur) => {
      savedChat = update(cur);
      return savedChat;
    });

  const suggestions = useMemo(() => buildSuggestions(month, month ? last : undefined), [month, last]);
  const asked = new Set(turns.filter((t) => t.role === 'user').map((t) => t.text));
  const fresh = suggestions.filter((s) => !asked.has(s));

  const send = (question: string) => {
    const q = question.trim();
    if (!q || ask.isPending) return;
    const history = turns.filter((t) => !t.error).map(({ role, text: t }) => ({ role, text: t }));
    setTurns((cur) => [...cur, { role: 'user', text: q }]);
    setText('');
    ask.mutate(
      { question: q, history },
      {
        onSuccess: (r) => setTurns((cur) => [...cur, { role: 'assistant', text: r.answer }]),
        onError: (e) => setTurns((cur) => [...cur, { role: 'assistant', text: e.message, error: true }]),
      },
    );
  };

  const left = ai ? Math.max(0, ai.dailyLimit - ai.usedToday) : null;
  const firstName = me?.name?.split(/\s+/)[0];
  const lastIsAnswer = turns.length > 0 && turns[turns.length - 1].role === 'assistant' && !ask.isPending;

  const chips = (items: string[]) => (
    <View style={styles.chips}>
      {items.map((s) => (
        <Pressable
          key={s}
          onPress={() => send(s)}
          disabled={ask.isPending}
          accessibilityRole="button"
          style={({ pressed }) => [styles.chip, { borderColor: theme.line, opacity: pressed ? 0.6 : 1 }]}
        >
          <Text style={[styles.chipText, { color: theme.text }]}>{s}</Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <BackHeader
          label="Back"
          right={
            turns.length > 0 ? (
              <Pressable onPress={() => setTurns(() => [])} accessibilityRole="button" hitSlop={8}>
                <Text style={[styles.clear, { color: theme.muted }]}>New chat</Text>
              </Pressable>
            ) : undefined
          }
        />
        <View style={styles.titleRow}>
          <BotAvatar size={44} />
          <View>
            <Text style={[styles.title, { color: theme.text }]}>Money bot</Text>
            <Text style={[styles.sub, { color: theme.muted }]}>
              Reads your real entries{left != null ? ` · ${left} questions left today` : ''}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={styles.messages}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        keyboardShouldPersistTaps="handled"
      >
        <BotLine>
          {`Hi${firstName ? ` ${firstName}` : ''}! Ask me anything about your spending and I'll look it up in your entries. Here are some ideas:`}
        </BotLine>
        {turns.length === 0 ? chips(fresh.slice(0, 5)) : null}

        {turns.map((t, i) =>
          t.role === 'user' ? (
            <View key={i} style={[styles.bubble, styles.userBubble, { backgroundColor: theme.accent }]}>
              <Text style={[styles.bubbleText, { color: theme.onAccent }]}>{t.text}</Text>
            </View>
          ) : (
            <BotLine key={i} error={t.error}>
              {t.text}
            </BotLine>
          ),
        )}

        {ask.isPending ? <BotLine>Looking at your numbers…</BotLine> : null}
        {lastIsAnswer && fresh.length > 0 ? (
          <>
            <Text style={[styles.more, { color: theme.muted }]}>You could also ask</Text>
            {chips(fresh.slice(0, 3))}
          </>
        ) : null}

        <Text style={[styles.note, { color: theme.muted }]}>
          AI can make mistakes; check big decisions in Insights. Questions and the entries it reads (with notes) go to Google Gemini.
        </Text>
      </ScrollView>

      <View style={[styles.inputBar, { paddingBottom: Math.max(insets.bottom, 12), borderTopColor: theme.divider }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Ask about your spending"
          placeholderTextColor={theme.muted}
          style={[styles.input, { backgroundColor: theme.card, color: theme.text }]}
          maxLength={500}
          returnKeyType="send"
          onSubmitEditing={() => send(text)}
          accessibilityLabel="Question"
        />
        <Pressable
          onPress={() => send(text)}
          disabled={!text.trim() || ask.isPending}
          accessibilityRole="button"
          accessibilityLabel="Send"
          style={[styles.send, { backgroundColor: theme.accent, opacity: !text.trim() || ask.isPending ? 0.4 : 1 }]}
        >
          <Text style={[styles.sendText, { color: theme.onAccent }]}>↑</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 20, gap: 6, paddingBottom: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontFamily: fonts.extrabold, fontSize: 24, letterSpacing: -0.5 },
  sub: { fontFamily: fonts.medium, fontSize: 12 },
  clear: { fontFamily: fonts.bold, fontSize: 14 },
  messages: { padding: 20, gap: 10, paddingBottom: 24 },
  botRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, maxWidth: '92%' },
  bubble: { flexShrink: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  userBubble: { alignSelf: 'flex-end', maxWidth: '85%' },
  bubbleText: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21 },
  chips: { gap: 8, paddingLeft: 38 },
  chip: { alignSelf: 'flex-start', borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  chipText: { fontFamily: fonts.semibold, fontSize: 14 },
  more: { fontFamily: fonts.bold, fontSize: 12, paddingLeft: 38, marginTop: 4 },
  note: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 16, textAlign: 'center', marginTop: 12 },
  inputBar: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: 1 },
  input: { flex: 1, height: 46, borderRadius: 16, paddingHorizontal: 14, fontFamily: fonts.medium, fontSize: 15 },
  send: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  sendText: { fontFamily: fonts.extrabold, fontSize: 20 },
});
