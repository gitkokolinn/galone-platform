import { useDispatch } from 'react-redux'
import { useMemo } from 'react'
import { toastPushed } from '../features/toast/toastSlice'
import { adminRequestError } from './adminText'

// const toast = useToast();  toast.success('Saved'); toast.error(err)
export function errorMessage(err, fallback = "ဆောင်ရွက်မရသေးပါ။ ပြန်စမ်းပေးပါ။") {
  return err ? adminRequestError(err) : fallback
}

export function useToast() {
  const dispatch = useDispatch()
  return useMemo(() => ({
    success: (title, body) => dispatch(toastPushed({ kind: 'success', title, body })),
    info: (title, body) => dispatch(toastPushed({ kind: 'info', title, body })),
    error: (errOrTitle, fallback) =>
      dispatch(toastPushed({
        kind: 'error',
        title: typeof errOrTitle === 'string' ? errOrTitle : (fallback || "ဆောင်ရွက်မရသေးပါ"),
        body: typeof errOrTitle === 'string' ? '' : errorMessage(errOrTitle, ''),
      })),
  }), [dispatch])
}

