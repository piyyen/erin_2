export type RecordItem = { id: number; spent_on: string; item_name: string; amount: number; note: string; record_type: 'expense' | 'income' }
type Props = { records: RecordItem[]; loading: boolean; error: string; onDelete: (id: number) => void }
const formatDate = (date: string) => new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' }).format(new Date(`${date}T12:00:00`))
export default function RecordList({ records, loading, error, onDelete }: Props) {
  return <section className="records-section" aria-labelledby="records-title">
    <div className="records-heading"><div><p className="eyebrow">수입 · 지출 타임라인</p><h2 id="records-title">기록 내역 <span>{records.length}</span></h2></div><p>최근 날짜부터 표시돼요</p></div>
    {loading && <div className="state-card">기록을 불러오는 중이에요…</div>}
    {error && <div className="state-card error-state" role="alert">{error}</div>}
    {!loading && !error && !records.length && <div className="state-card empty-state"><span>🪄</span><strong>아직 기록이 없어요</strong><p>위에서 첫 수입 또는 지출을 기록해 보세요.</p></div>}
    <div className="record-grid">
      {records.map((record) => {
        const isIncome = record.record_type === 'income'
        return <article className={`record-card ${isIncome ? 'income-card' : 'expense-card'}`} key={record.id}>
          <div className="record-top"><time dateTime={record.spent_on}>{formatDate(record.spent_on)}</time><button className="delete-button" type="button" onClick={() => { if (window.confirm('이 기록을 삭제할까요?')) onDelete(record.id) }} aria-label={`${record.item_name} 기록 삭제`}>×</button></div>
          <div className="record-amount"><b className="item-icon" aria-hidden="true">{isIncome ? '+' : '−'}</b><div><span>{isIncome ? '수입' : '지출'}</span><strong>{record.item_name}</strong></div></div>
          <p className="price">{isIncome ? '+' : '−'}{record.amount.toLocaleString()}원</p>
          <p className={record.note ? 'note' : 'note muted'}>{record.note || '메모 없음'}</p>
        </article>
      })}
    </div>
  </section>
}
