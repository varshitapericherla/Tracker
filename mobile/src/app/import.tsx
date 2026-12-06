// Import an old CSV (Tappy format) into History: pick → map categories → import → undo if needed.
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useCategories, useImportBatches, useImportCsv, usePreviewImport, useUndoImport } from '@/api/hooks';
import type { ImportMapping, ImportPreview, ImportResult } from '@/api/types';
import { Screen, Muted } from '@/components/Screen';
import { BackHeader, Button, Card, Chip, EmojiCircle, ErrorText, SectionLabel } from '@/components/ui';
import { pickCsv, type PickedCsv } from '@/lib/csvFiles';
import { money, parseIsoDate, shortDate } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { chartColors, fonts } from '@/theme/tokens';

const NEW = 'new';

export default function ImportScreen() {
  const { theme } = useTheme();
  const { data: categories = [] } = useCategories();
  const preview = usePreviewImport();
  const doImport = useImportCsv();
  const undo = useUndoImport();
  const { data: batches = [] } = useImportBatches();

  const [file, setFile] = useState<PickedCsv | null>(null);
  const [plan, setPlan] = useState<ImportPreview | null>(null);
  const [choice, setChoice] = useState<Record<string, string>>({}); // csv name -> category id or NEW
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const [confirmUndo, setConfirmUndo] = useState<string | null>(null);

  const choose = async () => {
    setPickError(null);
    setResult(null);
    try {
      const picked = await pickCsv();
      if (!picked) return;
      const p = await preview.mutateAsync(picked.text);
      setFile(picked);
      setPlan(p);
      setChoice(Object.fromEntries(p.categories.map((c) => [c.name, c.suggestedCategoryId ?? NEW])));
    } catch (e) {
      setPickError(e instanceof Error ? e.message : "Couldn't read that file");
    }
  };

  const run = async () => {
    if (!file || !plan) return;
    let colour = 0;
    const mapping: ImportMapping[] = plan.categories.map((c) =>
      choice[c.name] === NEW
        ? { csvName: c.name, create: { name: c.name, emoji: c.suggestedEmoji, color: chartColors.dark[colour++ % chartColors.dark.length] } }
        : { csvName: c.name, categoryId: choice[c.name] },
    );
    const r = await doImport.mutateAsync({ fileName: file.name, csv: file.text, mapping });
    setResult(r);
    setPlan(null);
    setFile(null);
  };

  const undoBatch = (id: string) => {
    if (confirmUndo !== id) return setConfirmUndo(id);
    setConfirmUndo(null);
    undo.mutate(id, { onSuccess: () => result?.batchId === id && setResult(null) });
  };

  const range = useMemo(() => {
    if (!plan?.from || !plan.to) return '';
    const a = parseIsoDate(plan.from);
    const b = parseIsoDate(plan.to);
    return `${shortDate(a)} ${a.getFullYear()} – ${shortDate(b)} ${b.getFullYear()}`;
  }, [plan]);

  const newRows = plan ? plan.rows - plan.likelyDuplicates : 0;

  return (
    <Screen>
      <BackHeader label="Settings" />
      <Text style={[styles.title, { color: theme.text }]}>Import CSV</Text>

      {result ? (
        <Card style={{ gap: 10 }}>
          <Text style={[styles.big, { color: theme.text }]}>
            {result.imported > 0 ? `Imported ${result.imported} entries` : 'Nothing new to import'}
          </Text>
          <Muted>
            {[
              result.skipped ? `${result.skipped} already in History, skipped` : null,
              result.categoriesCreated ? `${result.categoriesCreated} new ${result.categoriesCreated === 1 ? 'category' : 'categories'}` : null,
              result.errorRows ? `${result.errorRows} unreadable ${result.errorRows === 1 ? 'row' : 'rows'} left out` : null,
            ]
              .filter(Boolean)
              .join(' · ') || 'All done.'}
          </Muted>
          {result.imported > 0 ? <Button label="See History" onPress={() => router.navigate('/history')} /> : null}
          {result.batchId ? (
            <Button
              label={confirmUndo === result.batchId ? 'Tap again to remove these entries' : 'Undo this import'}
              kind="danger"
              loading={undo.isPending}
              onPress={() => undoBatch(result.batchId!)}
            />
          ) : null}
        </Card>
      ) : null}

      {!plan ? (
        <Card style={{ gap: 12 }}>
          <Muted>
            Bring your old history in. Works with Tappy exports and any CSV with the columns Date, Time, Category, Amount, Note.
            Importing the same file twice is safe: entries you already have are skipped.
          </Muted>
          <Button label="Choose CSV file" onPress={choose} loading={preview.isPending} />
          <ErrorText>{pickError}</ErrorText>
        </Card>
      ) : (
        <>
          <Card style={{ gap: 6 }}>
            <Text style={[styles.big, { color: theme.text }]}>{plan.rows} entries</Text>
            <Muted>{file?.name}{range ? ` · ${range}` : ''}</Muted>
            {plan.likelyDuplicates > 0 ? (
              <Muted>{plan.likelyDuplicates} already in History will be skipped.</Muted>
            ) : null}
            {plan.errorCount > 0 ? (
              <View style={{ gap: 2, marginTop: 4 }}>
                <Text style={[styles.warn, { color: theme.danger }]}>
                  {plan.errorCount} {plan.errorCount === 1 ? 'row' : 'rows'} can't be read and will be left out:
                </Text>
                {plan.errors.map((e) => (
                  <Text key={e} style={[styles.small, { color: theme.muted }]}>{e}</Text>
                ))}
              </View>
            ) : null}
          </Card>

          <SectionLabel>WHERE SHOULD EACH CATEGORY GO?</SectionLabel>
          {plan.categories.map((c) => {
            const picked = choice[c.name];
            const target = categories.find((x) => x.id === picked);
            return (
              <Card key={c.name} style={{ gap: 10 }}>
                <View style={styles.catTop}>
                  <EmojiCircle emoji={target?.emoji ?? c.suggestedEmoji} onCard size={40} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.catName, { color: theme.text }]}>{c.name}</Text>
                    <Text style={[styles.small, { color: theme.muted }]}>
                      {c.rows} {c.rows === 1 ? 'entry' : 'entries'} · {money(c.total)}
                    </Text>
                  </View>
                  <Text style={[styles.small, { color: theme.muted }]}>
                    → {picked === NEW ? `new "${c.name}"` : target?.name}
                  </Text>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  <Chip label={`+ New`} selected={picked === NEW} onPress={() => setChoice({ ...choice, [c.name]: NEW })} />
                  {/* the suggested match first, so it's visible without scrolling */}
                  {[...categories]
                    .sort((a, b) => Number(b.id === c.suggestedCategoryId) - Number(a.id === c.suggestedCategoryId))
                    .map((cat) => (
                    <Chip
                      key={cat.id}
                      label={cat.name}
                      left={<Text>{cat.emoji}</Text>}
                      selected={picked === cat.id}
                      onPress={() => setChoice({ ...choice, [c.name]: cat.id })}
                    />
                  ))}
                </ScrollView>
              </Card>
            );
          })}

          <ErrorText>{doImport.error?.message}</ErrorText>
          <Button
            label={newRows > 0 ? `Import ${newRows} ${newRows === 1 ? 'entry' : 'entries'}` : 'Import'}
            onPress={run}
            loading={doImport.isPending}
          />
          <Button label="Cancel" kind="outline" onPress={() => setPlan(null)} />
        </>
      )}

      {batches.length > 0 ? (
        <>
          <SectionLabel>PAST IMPORTS</SectionLabel>
          <Card style={{ paddingVertical: 4 }}>
            {batches.map((b, i) => (
              <View key={b.id} style={[styles.batch, i > 0 && { borderTopWidth: 1, borderTopColor: theme.divider }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.catName, { color: theme.text }]} numberOfLines={1}>{b.fileName}</Text>
                  <Text style={[styles.small, { color: theme.muted }]}>
                    {shortDate(new Date(b.createdAt))} · {b.rowsImported} entries
                  </Text>
                </View>
                <Pressable onPress={() => undoBatch(b.id)} accessibilityRole="button" hitSlop={8}>
                  <Text style={[styles.undo, { color: theme.danger }]}>{confirmUndo === b.id ? 'Tap again' : 'Undo'}</Text>
                </Pressable>
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.extrabold, fontSize: 26, letterSpacing: -0.5 },
  big: { fontFamily: fonts.extrabold, fontSize: 20 },
  warn: { fontFamily: fonts.bold, fontSize: 13 },
  small: { fontFamily: fonts.medium, fontSize: 12 },
  catTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  catName: { fontFamily: fonts.bold, fontSize: 15 },
  batch: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  undo: { fontFamily: fonts.bold, fontSize: 14 },
});
