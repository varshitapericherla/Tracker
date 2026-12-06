import { useState } from 'react';
import { useMergeCategory } from '@/api/hooks';
import type { Category } from '@/api/types';
import { CategorySheet } from './CategorySheet';

/** Pick a category to move every entry of `source` into. `source` is removed afterwards. */
export function MergeSheet({ source, visible, onClose, onMerged }: { source: Category; visible: boolean; onClose: () => void; onMerged: () => void }) {
  const merge = useMergeCategory();
  const [error, setError] = useState('');
  return (
    <CategorySheet
      visible={visible}
      title={`Merge ${source.emoji} ${source.name} into…`}
      sub={`All its entries move to the category you pick, then ${source.name} is removed.`}
      excludeId={source.id}
      actionLabel={(c) => `Merge into ${c.name}`}
      loading={merge.isPending}
      error={error}
      onClose={onClose}
      onConfirm={(target) =>
        merge.mutate(
          { id: source.id, targetId: target.id },
          { onSuccess: () => { onClose(); onMerged(); }, onError: (e) => setError(e.message) },
        )
      }
    />
  );
}
