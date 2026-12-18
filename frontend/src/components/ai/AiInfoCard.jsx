import { AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { formatCollege } from '../../utils/datetime.js';

const TAB_CLS = (on) => `rounded-md px-3 py-1.5 text-xs font-medium ${on ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`;

/** Small badge used in lists and headers. */
export function AiBadge({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700 ring-1 ring-violet-200 ${className}`}>
      <Sparkles className="h-3 w-3" aria-hidden /> AI-assisted
    </span>
  );
}

/**
 * Shows the AI provenance of an announcement for authors and approvers: the original
 * instruction, both language versions, warnings and whether a person confirmed the review.
 */
export default function AiInfoCard({ announcement: a }) {
  const versions = a?.languageVersions || {};
  const langs = ['en', 'te'].filter((l) => versions[l]);
  const [tab, setTab] = useState(langs[0] || 'en');
  if (!a || (!a.generatedByAI && !langs.length)) return null;
  const m = a.aiGenerationMetadata || {};
  const v = versions[tab];

  return (
    <section className="rounded-xl border border-violet-100 bg-white p-4 shadow-sm" aria-label="AI assistance details">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          {a.generatedByAI ? <AiBadge /> : null} Language versions
        </h2>
        {a.generatedByAI &&
          (m.humanVerifiedAt ? (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Reviewed by a person {formatCollege(m.humanVerifiedAt)}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Not yet confirmed as reviewed
            </span>
          ))}
      </div>

      {a.originalText && (
        <div className="mt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Original instruction{m.inputMode === 'voice' ? ' (spoken)' : ''}</p>
          <p className="mt-1 whitespace-pre-wrap rounded-lg bg-slate-50 p-2.5 text-sm text-slate-700">{a.originalText}</p>
        </div>
      )}

      {langs.length > 0 && (
        <div className="mt-3">
          <div className="flex gap-1" role="tablist" aria-label="Language">
            {langs.map((l) => (
              <button key={l} type="button" role="tab" aria-selected={tab === l} className={TAB_CLS(tab === l)} onClick={() => setTab(l)}>
                {l === 'en' ? 'English' : 'తెలుగు'}
              </button>
            ))}
          </div>
          {v && (
            <div className="mt-2 space-y-1.5 text-sm" lang={tab}>
              <p className="font-semibold text-slate-900">{v.title}</p>
              {v.description && <p className="whitespace-pre-wrap text-slate-700">{v.description}</p>}
              {v.text && <p className="rounded bg-black px-2 py-1 font-mono text-xs text-amber-300">{v.text}</p>}
            </div>
          )}
        </div>
      )}

      {a.generatedByAI && (m.warnings?.length > 0 || m.missingInformation?.length > 0) && (
        <ul className="mt-3 space-y-1 text-xs text-amber-800">
          {(m.missingInformation || []).map((q) => <li key={`q-${q}`}>Missing at generation: {q}</li>)}
          {(m.warnings || []).map((w) => <li key={`w-${w}`}>Warning at generation: {w}</li>)}
        </ul>
      )}
      {a.generatedByAI && (
        <p className="mt-3 text-[11px] text-slate-400">
          Drafted with {m.provider || 'AI'}{m.model ? ` (${m.model})` : ''}{m.editedAfterGeneration ? ', then edited by a person' : ''}. AI never approves or publishes announcements.
        </p>
      )}
    </section>
  );
}
