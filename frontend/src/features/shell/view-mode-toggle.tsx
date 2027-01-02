import './view-mode-toggle.css'
import { tx } from '../../shared/i18n/i18n.tsx'

export function ViewModeToggle({
  listActive,
  onList,
  onBlocks,
}: {
  listActive: boolean
  onList: () => void
  onBlocks: () => void
}) {
  return (
    <div className="hisp-view-toggle" role="group" aria-label={tx('Cambiar vista')}>
      <button
        type="button"
        className={listActive ? 'active' : ''}
        title={tx('Vista de lista')}
        aria-label={tx('Vista de lista')}
        aria-pressed={listActive}
        onClick={onList}
      >
        ☷
      </button>
      <button
        type="button"
        className={listActive ? '' : 'active'}
        title={tx('Vista de bloques')}
        aria-label={tx('Vista de bloques')}
        aria-pressed={!listActive}
        onClick={onBlocks}
      >
        ▦
      </button>
    </div>
  )
}
