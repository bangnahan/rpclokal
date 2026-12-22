import { useState } from 'react';
import { Eye, EyeOff, LockKeyhole } from 'lucide-react';
import type { Role } from '../types';

interface LoginViewProps {
  eventName: string;
  onLogin: (role: Role) => void;
}

export function LoginView({ eventName, onLogin }: LoginViewProps) {
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gagal masuk.');
        return;
      }
      onLogin(data.role);
    } catch {
      setError('Gagal menghubungi server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="mb-4 inline-flex rounded-xl bg-indigo-600 p-2.5 text-white">
          <LockKeyhole className="h-5 w-5" />
        </div>
        <h1 className="text-lg font-extrabold text-slate-900">{eventName}</h1>
        <p className="mt-1 text-xs text-slate-500">
          Khusus panitia. Masukkan kata sandi panitia atau admin.
        </p>
        <label htmlFor="password" className="mb-1 mt-5 block text-xs font-semibold text-slate-700">
          Kata Sandi
        </label>
        <div className="relative">
        <input
          id="password"
          type={visible ? 'text' : 'password'}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="current-password"
          autoFocus
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-xl border border-slate-300 py-2.5 pl-3.5 pr-12 text-sm focus:border-indigo-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-500"
        >
          {visible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
        </button>
        </div>
        {error && (
          <p role="alert" className="mt-2 text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="mt-4 w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {submitting ? 'Memeriksa...' : 'Masuk'}
        </button>
      </form>
    </div>
  );
}
