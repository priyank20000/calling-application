import { useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { useCall } from '@/context/CallContext.jsx';
import ParticipantTile from './ParticipantTile.jsx';

export default function MinimizedCall({ onExpand }) {
    const { call, remoteStreams, activeSpeakers } = useCall();
    const [position, setPosition] = useState(null);
    const [dragging, setDragging] = useState(false);
    const dragRef = useRef(null);

    if (!call) return null;

    function startDrag(event) {
        if (event.target.closest('button')) return;
        const rect = event.currentTarget.getBoundingClientRect();
        dragRef.current = {
            offsetX: event.clientX - rect.left,
            offsetY: event.clientY - rect.top
        };
        setPosition({ x: rect.left, y: rect.top });
        setDragging(true);
        event.currentTarget.setPointerCapture(event.pointerId);
    }

    function moveDrag(event) {
        if (!dragging || !dragRef.current) return;
        const width = event.currentTarget.offsetWidth;
        const height = event.currentTarget.offsetHeight;
        const x = Math.max(8, Math.min(window.innerWidth - width - 8, event.clientX - dragRef.current.offsetX));
        const y = Math.max(8, Math.min(window.innerHeight - height - 8, event.clientY - dragRef.current.offsetY));
        setPosition({ x, y });
    }

    function stopDrag(event) {
        if (!dragging) return;
        setDragging(false);
        dragRef.current = null;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
    }

    const participants = call.participants.slice(0, 2);

    return (
        <div
            className={`fixed z-50 w-[188px] touch-none select-none overflow-hidden rounded-[18px] border border-white/15 bg-[#151518]/95 p-2 shadow-[0_18px_50px_rgba(0,0,0,0.55)] backdrop-blur-xl ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
            style={position ? { left: position.x, top: position.y } : { right: 20, bottom: 92 }}
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
        >
            <div className="mb-1 flex items-center justify-between px-1">
                <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-accent-300">Voice call</span>
                <button
                    type="button"
                    onClick={onExpand}
                    aria-label="Return to full call"
                    title="Return to full call"
                    className="grid h-7 w-7 place-items-center rounded-full text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                    <Maximize2 size={14} />
                </button>
            </div>
            <div className="flex flex-col gap-1.5">
                {participants.map((participant) => (
                    <ParticipantTile
                        key={participant}
                        peer={participant}
                        stream={remoteStreams[participant]}
                        compact
                        speaking={activeSpeakers.includes(participant)}
                    />
                ))}
            </div>
        </div>
    );
}
