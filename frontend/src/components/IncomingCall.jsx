import { Phone, PhoneOff } from 'lucide-react';
import { useCall } from '../context/CallContext.jsx';

export default function IncomingCall() {
  const { call, acceptCall, finishCall } = useCall();
  if (!call || call.phase !== 'incoming') return null;
  return (
    <>
      <button className="control reject" onClick={() => finishCall(true, 'Call declined')}><PhoneOff/><span>Decline</span></button>
      <button className="control accept" onClick={acceptCall}><Phone/><span>Accept</span></button>
    </>
  );
}
