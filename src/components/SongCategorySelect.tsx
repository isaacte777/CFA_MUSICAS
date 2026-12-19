import { songCategories, songCategory, songCategoryLabels, type SongCategory } from '@/lib/song-category';
import './song-category.css';

export function SongCategorySelect({ value, onChange, label = 'Categoría', emptyLabel = 'Sin categoría' }: {
  value: SongCategory | undefined;
  onChange: (category: SongCategory | undefined) => void;
  label?: string;
  emptyLabel?: string | undefined;
}) {
  return <label className="song-category-field">
    <span>{label}</span>
    <select value={value ?? ''} onChange={event => onChange(songCategory(event.currentTarget.value))}>
      <option value="">{emptyLabel}</option>
      {songCategories.map(category => <option key={category} value={category}>{songCategoryLabels[category]}</option>)}
    </select>
  </label>;
}
