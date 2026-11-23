import LobbyPreview from './lobbyPreview';
import StreamerPreview from '../components/streamerPreview';
import {PreviewGameProvider} from '../hooks/previewUseGame';
import type {PreviewOutletContext} from './preview';
export default function AppPreview({routeActive=true,actions}:{routeActive?:boolean;actions:PreviewOutletContext}){
 const openLogin=()=>{if(routeActive)actions.openLogin()},openRegister=()=>{if(routeActive)actions.openRegister()};
 return <PreviewGameProvider><div data-preview-layout className="flex-1 flex overflow-scroll flex-col lg:flex-row"><StreamerPreview isRegistered={false} routeActive={routeActive}/><LobbyPreview routeActive={routeActive} onOpenLogin={openLogin} onOpenRegister={openRegister}/></div></PreviewGameProvider>;
}
