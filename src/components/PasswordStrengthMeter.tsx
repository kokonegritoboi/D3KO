'use client';

import { Check, X } from 'lucide-react';

export interface PasswordCheckResult {
  score: number; // 0..4
  isValid: boolean;
  label: string;
  rules: { ok: boolean; text: string }[];
}

export function evaluatePassword(password: string): PasswordCheckResult {
  const rules = [
    { ok: password.length >= 8, text: 'Mínimo 8 caracteres' },
    { ok: /[A-Z]/.test(password), text: 'Al menos 1 letra mayúscula' },
    { ok: /[0-9]/.test(password), text: 'Al menos 1 número' },
    { ok: /[^A-Za-z0-9]/.test(password), text: 'Al menos 1 símbolo (ej. !@#$._)' },
  ];
  const score = rules.filter((r) => r.ok).length;
  const label =
    score <= 1 ? 'Débil' : score === 2 ? 'Media' : score === 3 ? 'Fuerte' : 'Muy fuerte';

  return {
    score,
    isValid: score >= 3 && password.length >= 8,
    label,
    rules,
  };
}

export function PasswordStrengthMeter({ password }: { password: string }) {
  if (!password) return null;
  const { score, label, rules } = evaluatePassword(password);

  const barColor =
    score <= 1
      ? 'bg-[#FF4D2E]'
      : score === 2
      ? 'bg-[#BD9945]'
      : score === 3
      ? 'bg-[#6ABD45]'
      : 'bg-[#C9F72D]';

  return (
    <div className="rounded-xl border border-white/10 bg-black/60 p-3 space-y-2">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[#EBF1FF]/65">Seguridad de la contraseña</span>
        <span className="font-bold text-[#EBF1FF]">{label}</span>
      </div>
      <div className="grid grid-cols-4 gap-1">
        {[1, 2, 3, 4].map((step) => (
          <div
            key={step}
            className={`h-1.5 rounded-full transition ${
              score >= step ? barColor : 'bg-white/15'
            }`}
          />
        ))}
      </div>
      <ul className="space-y-1 pt-1 text-[11px]">
        {rules.map((r) => (
          <li
            key={r.text}
            className={`flex items-center gap-1.5 ${
              r.ok ? 'text-[#6ABD45]' : 'text-[#EBF1FF]/55'
            }`}
          >
            {r.ok ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
            <span>{r.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
