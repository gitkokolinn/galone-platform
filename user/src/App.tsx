import Streamer from "./components/streamer";
import Lobby from "./pages/lobby";


export default function AnimalDraw() {

  return (
    <>


      <div data-game-layout className="flex-1 flex overflow-scroll flex-col lg:flex-row">
        <Streamer isRegistered={true}/>
        <Lobby />
      </div>
    </>
  );
}
