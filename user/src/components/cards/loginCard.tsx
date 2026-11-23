import AuthForm from '../authForm';
export default function LoginCard({onSwitchToRegister,onSuccess}:{onSwitchToRegister:()=>void;onSuccess?:()=>void}){return <AuthForm mode="login" embedded onSwitch={onSwitchToRegister} onSuccess={onSuccess}/>}
