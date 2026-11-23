import AuthForm from '../authForm';
export default function RegisterCard({onSwitchToLogin,onSuccess}:{onSwitchToLogin:()=>void;onSuccess?:()=>void}){return <AuthForm mode="register" embedded onSwitch={onSwitchToLogin} onSuccess={onSuccess}/>}
