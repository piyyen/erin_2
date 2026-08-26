import { useCallback, useEffect, useMemo, useState } from 'react'
import AccountGate from './components/AccountGate'
import ExpenseForm from './components/ExpenseForm'
import RecordList, { RecordItem } from './components/RecordList'
import { api } from './lib/api'

type NewEntry = { item_name: string; amount: number; note: string; spent_on: string; record_type: 'expense' | 'income' }
type Account = { token: string; nickname: string }

export default function App() {
  const [account, setAccount] = useState<Account | null>(() => {
    try {
      const saved = sessionStorage.getItem('erin-ledger-account')
      return saved ? JSON.parse(saved) as Account : null
    } catch { return null }
  })
  const [records, setRecords] = useState<RecordItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const authHeaders = useCallback(() => account ? { Authorization: `Bearer ${account.token}` } : {}, [account])

  const loadRecords = useCallback(async () => {
    if (!account) return
    setLoading(true); setError('')
    try {
      const response = await api('records', { headers: authHeaders() })
      if (response.status === 401) throw new Error('로그인 정보가 만료되었어요. 다시 로그인해 주세요.')
      if (!response.ok) throw new Error('기록을 불러오지 못했어요. 새로고침 후 다시 확인해 주세요.')
      setRecords(await response.json())
    } catch (reason) { setError(reason instanceof Error ? reason.message : '기록을 불러오지 못했어요.') }
    finally { setLoading(false) }
  }, [account, authHeaders])

  useEffect(() => { loadRecords() }, [loadRecords])
  const authenticated = (token: string, nickname: string) => {
    const next = { token, nickname }
    sessionStorage.setItem('erin-ledger-account', JSON.stringify(next))
    setAccount(next)
  }
  const logout = async () => {
    if (account) await api('auth/session', { method: 'DELETE', headers: authHeaders() }).catch(() => undefined)
    sessionStorage.removeItem('erin-ledger-account')
    setRecords([]); setAccount(null)
  }
  const saveEntry = async (entry: NewEntry) => {
    setSaving(true)
    try {
      const response = await api('records', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify(entry) })
      if (!response.ok) throw new Error('failed')
      const created = await response.json() as RecordItem
      setRecords((current) => [created, ...current].sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.id - a.id))
    } finally { setSaving(false) }
  }
  const deleteRecord = async (id: number) => {
    try {
      const response = await api(`records/${id}`, { method: 'DELETE', headers: authHeaders() })
      if (!response.ok) throw new Error('failed')
      setRecords((current) => current.filter((record) => record.id !== id))
    } catch { setError('기록을 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.') }
  }
  const totals = useMemo(() => records.reduce((summary, record) => ({ ...summary, [record.record_type]: summary[record.record_type] + record.amount }), { income: 0, expense: 0 }), [records])
  const weeklyTotals = useMemo(() => {
    const now = new Date(); const day = now.getDay()
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (day === 0 ? 6 : day - 1)); monday.setHours(0, 0, 0, 0)
    return records.reduce((summary, record) => {
      if (new Date(`${record.spent_on}T00:00:00`) >= monday) summary[record.record_type] += record.amount
      return summary
    }, { income: 0, expense: 0 })
  }, [records])

  if (!account) return <AccountGate onAuthenticated={authenticated} />
  return <div className="app-shell">
    <header className="hero"><div className="brand-mark" aria-hidden="true">✦</div><div><p className="eyebrow">ERIN LEDGER</p><h1>에린 가계부</h1></div><div className="header-actions"><div className="summary-pill"><span>이번 주는?</span><strong>{(totals.income - totals.expense).toLocaleString()}원</strong><small>수입 {totals.income.toLocaleString()}원 · 지출 {totals.expense.toLocaleString()}원</small></div><button className="logout-button" type="button" onClick={logout}>{account.nickname} · 나가기</button></div></header>
    <section className="weekly-summary" aria-label="이번 주 수입과 지출"><p>이번 주</p><div><div><span>+</span><small>수입</small><strong>{weeklyTotals.income.toLocaleString()}원</strong></div><div><span>−</span><small>지출</small><strong>{weeklyTotals.expense.toLocaleString()}원</strong></div></div></section>
    <main><ExpenseForm onSave={saveEntry} saving={saving} /><RecordList records={records} loading={loading} error={error} onDelete={deleteRecord} /></main>
  </div>
}
