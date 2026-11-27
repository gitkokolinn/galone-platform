import {useAdminAlerts} from '../../shared/AlertProvider';
import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import { Gem, LoaderCircle } from 'lucide-react'
import { useLoginMutation } from '../services/adminApi'
import { credentialsSet } from '../features/auth/authSlice'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [login, { isLoading, error }] = useLoginMutation()
  const alerts=useAdminAlerts();
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const location = useLocation()

  async function handleSubmit(e) {
    e.preventDefault()
    try {
      const result = await login({ email, password }).unwrap()
      alerts.enable();
      dispatch(credentialsSet({ token: result.token, admin: result.admin }))
      const requested=location.state?.from
      const redirectTo=typeof requested==='string'&&/^\/(?!\/)/.test(requested)&&!/[\\\r\n]/.test(requested)?requested:'/'
      navigate(redirectTo, { replace: true,state:location.state?.returnState })
    } catch {
      // error is already surfaced via the `error` object below
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-ink px-4">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="w-12 h-12 rounded-xl bg-gold/15 flex items-center justify-center mb-3">
            <Gem size={22} className="text-gold" />
          </div>
          <h1 className="font-display font-semibold text-[22px]">ဂလုံးဂလုံး စီမံခန့်ခွဲရေး</h1>
          <p className="text-[12.5px] text-text-faint mt-1">စီမံခန့်ခွဲရေးအကောင့် ဝင်ပါ</p>
        </div>

        <form onSubmit={handleSubmit} className="rounded-xl bg-panel border border-line p-6 flex flex-col gap-4">
          <div>
            <label className="text-[11.5px] text-text-dim block mb-1">အီးမေးလ်</label>
            <input
              type="email"
              required
              autoFocus
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-panel-raised border border-line text-[13.5px] focus:outline-none focus:border-gold-dim"
              placeholder="အီးမေးလ်လိပ်စာ"
            />
          </div>
          <div>
            <label className="text-[11.5px] text-text-dim block mb-1">စကားဝှက်</label>
            <input
              type="password"
              required
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-panel-raised border border-line text-[13.5px] focus:outline-none focus:border-gold-dim"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p className="text-[12.5px] text-coral">
              {error.data?.detail || "ဆောင်ရွက်မရသေးပါ။ ပြန်စမ်းပေးပါ။"}
            </p>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="h-10 rounded-lg bg-gold text-ink text-[13.5px] font-medium hover:bg-gold/90 disabled:opacity-50 transition-colors flex items-center justify-center gap-2 mt-1"
          >
            {isLoading && <LoaderCircle size={15} className="animate-spin" />}
            {isLoading ? "ဝင်နေသည်…" : "အကောင့်ဝင်မည်"}
          </button>
        </form>
      </div>
    </div>
  )
}

