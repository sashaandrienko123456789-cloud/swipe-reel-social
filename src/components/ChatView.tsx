import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, SendHorizonal } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { timeAgo } from '@/lib/format';
import type { ChatPeer } from '@/lib/chats';

type Message = { id: string; body: string; created_at: string; sender_id: string };

type Props = { me: string; peer: ChatPeer; onClose: () => void };

export default function ChatView({ me, peer, onClose }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    supabase
      .from('messages')
      .select('id, body, created_at, sender_id')
      .or(`and(sender_id.eq.${me},recipient_id.eq.${peer.id}),and(sender_id.eq.${peer.id},recipient_id.eq.${me})`)
      .order('created_at', { ascending: false })
      .limit(200)
      .then(({ data, error: loadError }) => {
        if (cancelled) return;
        if (loadError) {
          console.error('messages load failed', loadError);
          setError('Не удалось загрузить сообщения.');
        }
        setMessages([...((data ?? []) as Message[])].reverse());
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [me, peer.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    const { data, error: sendError } = await supabase
      .from('messages')
      .insert({ sender_id: me, recipient_id: peer.id, body })
      .select('id, body, created_at, sender_id')
      .single();
    if (sendError || !data) {
      console.error('message send failed', sendError);
      setError('Не удалось отправить сообщение.');
    } else {
      setMessages((current) => [...current, data as Message]);
      setText('');
    }
    setSending(false);
  }

  return (
    <div className="absolute inset-0 z-50 flex flex-col bg-neutral-950" data-testid="chat">
      <div className="flex items-center gap-3 border-b border-white/10 px-3 py-3">
        <button onClick={onClose} aria-label="Назад к сообщениям" className="rounded-full p-1 text-white">
          <ChevronLeft className="h-6 w-6" />
        </button>
        <span className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-neutral-700">
          {peer.avatar_url && <img src={peer.avatar_url} alt="" className="h-full w-full object-cover" />}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-white">{peer.display_name}</p>
          <p className="truncate text-xs text-neutral-400">@{peer.username}</p>
        </div>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto px-4 py-4">
        {loading && <p className="py-6 text-center text-sm text-neutral-500">Загрузка…</p>}
        {!loading && messages.length === 0 && <p className="py-6 text-center text-sm text-neutral-500">Напишите первое сообщение.</p>}
        {messages.map((message) => {
          const mine = message.sender_id === me;
          return (
            <div key={message.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[78%] rounded-2xl px-3.5 py-2 ${mine ? 'rounded-br-sm bg-rose-500 text-white' : 'rounded-bl-sm bg-neutral-800 text-white'}`}>
                <p className="text-sm break-words whitespace-pre-wrap">{message.body}</p>
                <p className={`mt-0.5 text-[10px] ${mine ? 'text-white/70' : 'text-neutral-400'}`}>{timeAgo(message.created_at)}</p>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {error && <p className="px-4 pb-1 text-xs text-rose-400">{error}</p>}
      <div className="flex items-center gap-2 border-t border-white/10 px-3 py-3">
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && void send()}
          maxLength={2000}
          placeholder="Сообщение…"
          aria-label="Сообщение"
          className="flex-1 rounded-full bg-neutral-800 px-4 py-2.5 text-sm text-white outline-hidden placeholder:text-neutral-500 focus:ring-2 focus:ring-rose-400"
        />
        <button onClick={() => void send()} disabled={!text.trim() || sending} aria-label="Отправить сообщение" className="rounded-full bg-rose-500 p-2.5 text-white transition-opacity disabled:opacity-40">
          <SendHorizonal className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
