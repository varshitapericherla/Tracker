import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useAiStatus, useCategories, useMe, useUpdateMe } from '@/api/hooks';
import type { User } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { Screen } from '@/components/Screen';
import { Chevron, Segmented, SectionLabel } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { money } from '@/lib/format';
import { exportCsv } from '@/lib/csvFiles';
import { pickAndRestore, saveBackup } from '@/lib/backupFiles';

function Group({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  return <View style={[styles.group, { backgroundColor: theme.card }]}>{children}</View>;
}

function Row({ label, value, sub, onPress, danger, first, right }: { label: string; value?: string; sub?: string; onPress?: () => void; danger?: boolean; first?: boolean; right?: ReactNode }) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.row, !first && { borderTopWidth: 1, borderTopColor: theme.divider }, pressed && { opacity: 0.7 }]}
    >
      <View style={{ flex: 1, paddingVertical: 8 }}>
        <Text style={[styles.rowLabel, { color: danger ? theme.danger : theme.text }]}>{label}</Text>
        {sub ? <Text style={[styles.rowSub, { color: theme.muted }]}>{sub}</Text> : null}
      </View>
      {right}
      {value ? <Text style={[styles.rowValue, { color: theme.muted }]}>{value}</Text> : null}
      {onPress && !danger ? <Chevron color={theme.muted} /> : null}
    </Pressable>
  );
}

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

export default function SettingsScreen() {
  const { theme, palette, setPalette, modeSetting, setModeSetting } = useTheme();
  const { signOut } = useAuth();
  const { data: me } = useMe();
  const { data: categories } = useCategories();
  const updateMe = useUpdateMe();
  const { data: ai } = useAiStatus();

  const setTheme = (t: User['theme']) => {
    setModeSetting(t);
    updateMe.mutate({ theme: t });
  };
  const setAccent = (a: User['accent']) => {
    setPalette(a);
    updateMe.mutate({ accent: a });
  };
  const [exportState, setExportState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const doExport = async () => {
    if (exportState === 'busy') return;
    setExportState('busy');
    try {
      await exportCsv();
      setExportState('done');
    } catch {
      setExportState('error');
    }
  };
  const qc = useQueryClient();
  const [backupState, setBackupState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const doBackup = async () => {
    if (backupState === 'busy') return;
    setBackupState('busy');
    try {
      await saveBackup();
      setBackupState('done');
    } catch {
      setBackupState('error');
    }
  };
  const [restore, setRestore] = useState<{ busy?: boolean; text?: string; error?: boolean }>({});
  const doRestore = async () => {
    if (restore.busy) return;
    setRestore({ busy: true });
    try {
      const r = await pickAndRestore();
      if (!r) return setRestore({});
      await qc.invalidateQueries();
      const extra = [r.skipped ? `${r.skipped} already here` : '', r.categoriesCreated ? `${r.categoriesCreated} categories added` : '', r.habitsCreated ? `${r.habitsCreated} habits added` : '']
        .filter(Boolean)
        .join(', ');
      setRestore({ text: `Restored ${r.restored} entries${extra ? ` (${extra})` : ''}` });
    } catch (e) {
      setRestore({ text: e instanceof Error ? e.message : "Couldn't restore", error: true });
    }
  };
  const initials = (me?.name ?? '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

  return (
    <Screen title="Settings">
      <Pressable onPress={() => router.push('/profile')} accessibilityRole="button" style={[styles.profile, { backgroundColor: theme.card }]}>
        <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
          <Text style={[styles.avatarText, { color: theme.onAccent }]}>{initials}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: theme.text }]}>{me?.name ?? ' '}</Text>
          <Text style={[styles.rowSub, { color: theme.muted }]}>{me?.email ?? ' '}</Text>
        </View>
        <Text style={[styles.rowValue, { color: theme.muted }]}>Edit</Text>
      </Pressable>

      <SectionLabel>BUDGET</SectionLabel>
      <Group>
        <Row first label="Monthly budget" value={me?.monthlyBudget != null ? money(me.monthlyBudget) : 'Not set'} onPress={() => router.push('/profile')} />
        <Row label="Cycle starts on" value={me ? ordinal(me.cycleStartDay) : ''} onPress={() => router.push('/profile')} />
        <Row label="Categories & limits" value={categories ? String(categories.length) : ''} onPress={() => router.push('/categories')} />
      </Group>

      <SectionLabel>APPEARANCE</SectionLabel>
      <Group>
        <View style={styles.inlineRow}>
          <Text style={[styles.rowLabel, { color: theme.text }]}>Theme</Text>
          <Segmented options={[{ id: 'dark', label: 'Dark' }, { id: 'light', label: 'Light' }, { id: 'auto', label: 'Auto' }] as const} value={modeSetting} onChange={setTheme} />
        </View>
        <View style={[styles.inlineRow, { borderTopWidth: 1, borderTopColor: theme.divider }]}>
          <Text style={[styles.rowLabel, { color: theme.text }]}>Accent colour</Text>
          <Segmented options={[{ id: 'lime', label: 'Lime' }, { id: 'lavender', label: 'Lavender' }] as const} value={palette} onChange={setAccent} />
        </View>
      </Group>

      <SectionLabel>DATA</SectionLabel>
      <Group>
        <Row first label="Import from CSV" sub="Tappy export or any CSV" onPress={() => router.push('/import')} />
        <Row
          label="Export to CSV"
          sub={exportState === 'error' ? "Couldn't export. Check your connection." : 'All entries, same format as Tappy'}
          value={exportState === 'busy' ? 'Preparing…' : exportState === 'done' ? 'Done' : undefined}
          onPress={doExport}
        />
      </Group>

      <SectionLabel>BACKUP</SectionLabel>
      <Group>
        <Row
          first
          label="Back up to Google Drive"
          sub={
            backupState === 'error'
              ? "Couldn't make the backup. Check your connection."
              : 'Everything in one file: entries, tags, categories, budget. Choose Drive in the share menu.'
          }
          value={backupState === 'busy' ? 'Preparing…' : backupState === 'done' ? 'Done' : undefined}
          onPress={doBackup}
        />
        <Row
          label="Restore from backup"
          sub={restore.text ?? 'Pick your Daywise backup file from Drive or Files. Entries already here are skipped.'}
          value={restore.busy ? 'Restoring…' : undefined}
          onPress={doRestore}
        />
      </Group>

      <SectionLabel>AI</SectionLabel>
      <Group>
        <Row
          first
          label={`AI · ${ai?.provider ?? 'Google Gemini'}`}
          value={ai ? (ai.enabled ? `${ai.usedToday} of ${ai.dailyLimit} used today` : 'Off') : ''}
          sub={
            ai && !ai.enabled
              ? 'Switched off on the server (no API key). Everything else works.'
              : 'Type-to-add (✨ on Home), monthly review and Ask my money. Free tier: Google may use what you send to improve its products.'
          }
        />
      </Group>

      <SectionLabel>ACCOUNT</SectionLabel>
      <Group>
        <Row first label="Sign out" danger onPress={() => void signOut()} />
      </Group>

      <Text style={[styles.version, { color: theme.muted }]}>Version 0.6</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 22 },
  avatar: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.extrabold, fontSize: 18 },
  name: { fontFamily: fonts.bold, fontSize: 16 },
  group: { borderRadius: 20, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 16 },
  inlineRow: { paddingHorizontal: 16, paddingVertical: 12, gap: 10 },
  rowLabel: { fontFamily: fonts.semibold, fontSize: 15 },
  rowSub: { fontFamily: fonts.medium, fontSize: 12, marginTop: 1 },
  rowValue: { fontFamily: fonts.medium, fontSize: 14 },
  version: { alignSelf: 'center', fontFamily: fonts.medium, fontSize: 12, marginTop: 8 },
});
