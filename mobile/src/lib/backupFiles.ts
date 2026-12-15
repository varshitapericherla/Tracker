// Full backup: one JSON file with your categories, entries (with tags) and budget settings.
// On the phone it opens the share menu, so you can pick Google Drive (or Files, email…).
// Restoring reads that file back, picked from Drive or anywhere else.
import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { api, getText } from '@/api/client';
import { isoDate } from './format';

export interface RestoreResult {
  restored: number;
  skipped: number;
  categoriesCreated: number;
  habitsCreated?: number;
  habitDaysRestored?: number;
}

export async function saveBackup(): Promise<void> {
  const json = await getText('/api/backup');
  const name = `daywise-backup-${isoDate(new Date())}.json`;

  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(json);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save backup', UTI: 'public.json' });
}

/** Opens the file picker (Drive shows up there). null = cancelled. */
export async function pickAndRestore(): Promise<RestoreResult | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  const text = asset.file ? await asset.file.text() : await new File(asset.uri).text();
  try {
    const parsed = JSON.parse(text);
    if (parsed?.format !== 'tracker-backup') throw new Error();
  } catch {
    throw new Error("That file isn't a Daywise backup. Choose a daywise-backup-….json (or older tracker-backup-….json) file.");
  }
  return api<RestoreResult>('/api/backup/restore', { method: 'POST', body: text });
}
