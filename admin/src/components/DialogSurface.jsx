import{useEffect,useRef}from'react';
export default function DialogSurface({children,onClose,busy=false,label='အသေးစိတ် ဆောင်ရွက်ရန်'}){const ref=useRef(null);useEffect(()=>{ref.current?.showModal()},[]);return <dialog ref={ref} className="admin-confirm-dialog" aria-label={label} onCancel={e=>{e.preventDefault();if(!busy)onClose()}}>{children}</dialog>}
