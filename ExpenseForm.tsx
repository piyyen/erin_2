import { FormEvent, useState } from 'react'
type RecordType = 'expense' | 'income'
type Draft = { item_name: string; amount: string; spent_on: string; note: string; record_type: RecordType }
type NewEntry = { item_name: string; amount: number; note: string; spent_on: string; record_type: RecordType }
type Props = { onSave: (entry: NewEntry) => Promise<void>; saving: boolean }
const today = () => new Date().toLocaleDateString('en-CA')
export default function ExpenseForm({ onSave, saving }: Props) {
  const [draft, setDraft] = useState<Draft>({ item_name: '', amount: '', spent_on: today(), note: '', record_type: 'expense' })
  const [error, setError] = useState('')
  const update = (key: keyof Draft, value: string) => setDraft((current) => ({ ...current, [key]: value }))
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!draft.item_name.trim()) return setError('아이템명을 입력해 주세요.')
    if (!draft.spent_on) return setError('기록 날짜를 선택해 주세요.')
    if (!Number.isInteger(Number(draft.amount)) || Number(draft.amount) <= 0) return setError('금액을 1원 이상 입력해 주세요.')
    setError('')
    try {
      await onSave({ item_name: draft.item_name, amount: Number(draft.amount), note: draft.note, spent_on: draft.spent_on, record_type: draft.record_type })
      setDraft({ item_name: '', amount: '', spent_on: today(), note: '', record_type: draft.record_type })
    } catch {
      setError('저장 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.')
    }
  }
  const label = draft.record_type === 'income' ? '수입' : '지출'
  return <section className="entry-card" aria-label="새 수입 또는 지출 기록">
    <form onSubmit={submit}>
      <fieldset className="type-selector" aria-label="수입 또는 지출 선택"><div><button type="button" className={draft.record_type === 'expense' ? 'type-button selected' : 'type-button'} onClick={() => update('record_type', 'expense')} aria-label="지출 선택" aria-pressed={draft.record_type === 'expense'}>−</button><button type="button" className={draft.record_type === 'income' ? 'type-button selected' : 'type-button'} onClick={() => update('record_type', 'income')} aria-label="수입 선택" aria-pressed={draft.record_type === 'income'}>+</button></div></fieldset>
      <div className="item-fields">
        <label>아이템명<input maxLength={80} placeholder="예: 8단계 푸른 개조석" value={draft.item_name} onChange={(e) => update('item_name', e.target.value)} required /></label>
        <label>금액<input type="number" min="1" step="1" inputMode="numeric" placeholder="0" value={draft.amount} onChange={(e) => update('amount', e.target.value)} required /></label>
      </div>
      <label>날짜<input type="date" value={draft.spent_on} onChange={(e) => update('spent_on', e.target.value)} required /></label>
      <label>메모 <span className="optional">선택</span><input maxLength={120} placeholder={draft.record_type === 'income' ? '예: 퀘스트 보상' : '예: 이벤트 상점에서 구매'} value={draft.note} onChange={(e) => update('note', e.target.value)} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-footer"><div className="total"><span>이번 {label}</span><strong>{(Number(draft.amount) || 0).toLocaleString()} <small>원</small></strong></div><button type="submit" disabled={saving}>{saving ? '저장 중…' : `${label} 기록하기`}</button></div>
    </form>
  </section>
}
