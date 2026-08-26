import { FormEvent, useState } from 'react'

type Props = { onAuthenticated: (token: string, nickname: string) => void }

export default function AccountGate({ onAuthenticated }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [nickname, setNickname] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (nickname.trim().length < 2) return setError('별명은 2글자 이상 입력해 주세요.')
    if (password.length < 4) return setError('비밀번호는 4글자 이상 입력해 주세요.')
    setLoading(true)
    setError('')
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}api/auth/${mode === 'login' ? 'login' : 'register'}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname, password }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || '처리하지 못했어요.')
      onAuthenticated(data.token, data.nickname)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '처리 중 문제가 생겼어요.')
    } finally {
      setLoading(false)
    }
  }

  return <main className="account-shell">
    <section className="account-card" aria-labelledby="account-title">
      <div className="brand-mark" aria-hidden="true">✦</div>
      <p className="eyebrow">ERIN LEDGER</p>
      <h1 id="account-title">에린 가계부</h1>
      <p className="account-description">나만의 별명으로 시작하면 기록이 개인별로 안전하게 분리돼요.</p>
      <div className="account-tabs" role="tablist" aria-label="계정 선택">
        <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError('') }}>로그인</button>
        <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => { setMode('register'); setError('') }}>처음 시작</button>
      </div>
      <form onSubmit={submit} className="account-form">
        <label>별명<input value={nickname} maxLength={20} autoComplete="username" placeholder="나만의 별명" onChange={(e) => setNickname(e.target.value)} /></label>
        <label>비밀번호<input value={password} type="password" minLength={4} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="4글자 이상" onChange={(e) => setPassword(e.target.value)} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" disabled={loading}>{loading ? '확인 중…' : mode === 'login' ? '내 가계부 열기' : '내 가계부 만들기'}</button>
      </form>
      <p className="account-note">별명과 비밀번호는 다른 사람과 공유하지 마세요.</p>
    </section>
  </main>
}
