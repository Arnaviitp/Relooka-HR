import React, { useState, useRef, useEffect } from 'react';
import {
  Bot,
  Send,
  Sparkles,
  X,
  KeyRound,
  ArrowUpRight,
  Loader2,
} from 'lucide-react';
import type { AgentMessage, HrDatabase, ModuleId } from '../../shared/types';
import { sendAgentMessage } from '../lib/api';

function SimpleMarkdown({ text }: { text: string }) {
  const lines = text.split('\n');
  const formatInline = (line: string) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
    return parts.map((p, idx) => {
      if (p.startsWith('**') && p.endsWith('**')) {
        return (
          <strong key={idx} className="font-semibold text-slate-900">
            {p.slice(2, -2)}
          </strong>
        );
      }
      if (p.startsWith('`') && p.endsWith('`')) {
        return (
          <code
            key={idx}
            className="px-1.5 py-0.5 rounded bg-slate-100 text-indigo-700 font-mono text-[11px]"
          >
            {p.slice(1, -1)}
          </code>
        );
      }
      if (p.startsWith('*') && p.endsWith('*') && p.length > 2) {
        return (
          <em key={idx} className="italic text-slate-600">
            {p.slice(1, -1)}
          </em>
        );
      }
      return <React.Fragment key={idx}>{p}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-slate-700">
      {lines.map((line, i) => {
        if (line.startsWith('### ')) {
          return (
            <h4 key={i} className="font-semibold text-slate-900 text-xs pt-1">
              {line.slice(4)}
            </h4>
          );
        }
        if (line.trim().startsWith('- ')) {
          return (
            <div key={i} className="flex gap-1.5 pl-1">
              <span className="text-indigo-500 font-bold">•</span>
              <span>{formatInline(line.trim().slice(2))}</span>
            </div>
          );
        }
        if (!line.trim()) return <div key={i} className="h-1" />;
        return <p key={i}>{formatInline(line)}</p>;
      })}
    </div>
  );
}

export function AgentDrawer({
  open,
  onClose,
  onNavigate,
  onDbUpdate,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate: (mod: ModuleId) => void;
  onDbUpdate: (db: HrDatabase) => void;
}) {
  const [messages, setMessages] = useState<AgentMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      content:
        'Hello! I am **Relooka HR AI Agent**. I can analyze live retention risks, KPIs, recruitment (Kamini & Rahul), succession gaps, or execute actions like creating an Onboarding Charter or awarding recognition points.',
      suggestedPrompts: [
        'Give me an executive HR brief',
        'Who is at high attrition risk?',
        'Check recruitment status for Kamini & Rahul',
        'Create onboarding charter for Rahul as Marketing Associate',
      ],
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [showKeyInput, setShowKeyInput] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  if (!open) return null;

  const handleSend = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || loading) return;
    setInput('');

    const userMsg: AgentMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: prompt,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const res = await sendAgentMessage(prompt, apiKey);
      if (res.db) {
        onDbUpdate(res.db);
      }
      const botMsg: AgentMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        actions: res.actions,
        suggestedPrompts: res.suggestedPrompts,
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: 'Unable to reach the HR Agent API. Please verify the backend server is running.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <aside className="fixed inset-y-0 right-0 z-40 w-full sm:w-[420px] bg-white border-l border-slate-200 shadow-2xl flex flex-col">
      {/* Header */}
      <div className="px-4 py-3.5 bg-slate-900 text-white flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center">
            <Bot className="w-4 h-4 text-indigo-300" />
          </div>
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              Relooka HR AI Agent
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            </h3>
            <p className="text-[11px] text-slate-400">
              Live PeopleOS Copilot • Action-Enabled
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setShowKeyInput((v) => !v)}
            title="Optional OpenAI API Key"
            className={`p-1.5 rounded-lg transition-colors ${
              apiKey ? 'text-emerald-300 bg-emerald-500/10' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <KeyRound className="w-4 h-4" />
          </button>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showKeyInput && (
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200">
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            Optional OpenAI API Key (works offline without one)
          </label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="sk-..."
            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${
              msg.role === 'user' ? 'items-end' : 'items-start'
            }`}
          >
            <div
              className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 ${
                msg.role === 'user'
                  ? 'bg-indigo-600 text-white text-xs'
                  : 'bg-white border border-slate-200 shadow-xs'
              }`}
            >
              {msg.role === 'user' ? (
                <p className="leading-relaxed">{msg.content}</p>
              ) : (
                <SimpleMarkdown text={msg.content} />
              )}

              {msg.actions && msg.actions.length > 0 && (
                <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
                  {msg.actions.map((act, idx) => (
                    <button
                      key={idx}
                      onClick={() => act.module && onNavigate(act.module)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-medium transition-colors"
                    >
                      {act.label}
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {msg.role === 'assistant' && msg.suggestedPrompts && msg.suggestedPrompts.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5 max-w-[95%]">
                {msg.suggestedPrompts.map((sp, i) => (
                  <button
                    key={i}
                    onClick={() => handleSend(sp)}
                    className="text-[11px] px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-600 hover:border-indigo-300 hover:text-indigo-700 transition-colors text-left"
                  >
                    {sp}
                  </button>
                ))}
              </div>
            )}
            <span className="mt-1 text-[10px] text-slate-400 px-1">
              {msg.timestamp}
            </span>
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
            Analyzing Relooka HR data...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask HR AI Agent or issue a command..."
          className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="p-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 transition-colors"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </aside>
  );
}
