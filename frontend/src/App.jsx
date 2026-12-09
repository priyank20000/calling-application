import { CallProvider, useCall } from './context/CallContext.jsx';
import Login from './pages/Login.jsx';
import Calls from './pages/Calls.jsx';

function Screens() {
  const { joined } = useCall();
  return joined ? <Calls/> : <Login/>;
}

export default function App() {
  return (
    <CallProvider>
      <Screens/>
    </CallProvider>
  );
}
