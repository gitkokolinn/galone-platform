import LobbyPreview from './lobbyPreview';
import StreamerPreview from '../components/streamerPreview';
import {useOutletContext} from 'react-router-dom';
import {PreviewGameProvider} from '../hooks/previewUseGame';
import type {PreviewOutletContext} from './preview';
export default function AppPreview(){
 const{openLogin,openRegister}=useOutletContext<PreviewOutletContext>();
 return <PreviewGameProvider><div data-preview-layout className="flex-1 flex overflow-scroll flex-col lg:flex-row"><StreamerPreview isRegistered={false}/><LobbyPreview onOpenLogin={openLogin} onOpenRegister={openRegister}/></div></PreviewGameProvider>;
}
