import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search, X, Loader2, ChevronRight, Users, Building2, Network,
  FolderKanban, Calendar, DollarSign, Plane, Package, UserPlus,
  GraduationCap, TrendingUp, FileText, Shield, BarChart3, Sparkles
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { createPageUrl } from '@/utils';

const TYPE_CONFIG = {
  employee: { icon: Users, label: 'Employees', color: 'text-blue-600 bg-blue-50' },
  department: { icon: Building2, label: 'Departments', color: 'text-emerald-600 bg-emerald-50' },
  company: { icon: Building2, label: 'Companies', color: 'text-indigo-600 bg-indigo-50' },
  position: { icon: Network, label: 'Positions', color: 'text-cyan-600 bg-cyan-50' },
  project: { icon: FolderKanban, label: 'Projects', color: 'text-purple-600 bg-purple-50' },
  leave: { icon: Calendar, label: 'Leave Requests', color: 'text-amber-600 bg-amber-50' },
  loan: { icon: DollarSign, label: 'Loans', color: 'text-orange-600 bg-orange-50' },
  travel: { icon: Plane, label: 'Travel', color: 'text-sky-600 bg-sky-50' },
  asset: { icon: Package, label: 'Assets', color: 'text-teal-600 bg-teal-50' },
  candidate: { icon: UserPlus, label: 'Candidates', color: 'text-pink-600 bg-pink-50' },
  requisition: { icon: UserPlus, label: 'Job Requisitions', color: 'text-rose-600 bg-rose-50' },
  training: { icon: GraduationCap, label: 'Training', color: 'text-violet-600 bg-violet-50' },
  budget: { icon: TrendingUp, label: 'Budgets', color: 'text-green-600 bg-green-50' },
  expense: { icon: DollarSign, label: 'Expenses', color: 'text-red-600 bg-red-50' },
  document: { icon: FileText, label: 'Documents', color: 'text-slate-600 bg-slate-50' },
  insurance: { icon: Shield, label: 'Insurance', color: 'text-blue-600 bg-blue-50' },
  performance: { icon: BarChart3, label: 'Performance', color: 'text-fuchsia-600 bg-fuchsia-50' },
};

const SUGGESTIONS = [
  'Employees on leave',
  'Pending approvals',
  'Active loans',
  'All departments',
  'Open job requisitions',
  'Available assets',
];

export default function SmartSearch({ isRTL = false }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [intent, setIntent] = useState('');
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [error, setError] = useState(false);
  const navigate = useNavigate();
  const debounceRef = useRef(null);
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  const performSearch = useCallback(async (searchQuery) => {
    if (searchQuery.trim().length < 2) {
      setResults([]);
      setIntent('');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(false);
    try {
      const response = await base44.functions.invoke('smartSearch', { query: searchQuery });
      setResults(response.data?.results || []);
      setIntent(response.data?.intent || '');
      setOpen(true);
    } catch (e) {
      setResults([]);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (query.trim().length < 2) {
      setResults([]);
      setIntent('');
      setOpen(false);
      setLoading(false);
      return;
    }
    debounceRef.current = setTimeout(() => performSearch(query), 500);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query, performSearch]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Keyboard shortcut: Cmd/Ctrl + K
  useEffect(() => {
    const handleKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setShowSuggestions(true);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const handleNavigate = (result) => {
    if (!result) return;
    // Dispatch a cancelable event so the current page can handle the
    // selection contextually (e.g. filter by that employee) instead of
    // being redirected to the entity's default page.
    const event = new CustomEvent('smartSearchSelect', {
      detail: result,
      cancelable: true,
    });
    const wasHandled = !window.dispatchEvent(event);

    setOpen(false);
    setShowSuggestions(false);
    setQuery('');
    setResults([]);
    inputRef.current?.blur();

    // Fall back to navigation only if no page handled the event.
    if (!wasHandled && result.page) {
      navigate(createPageUrl(result.page));
    }
  };

  const handleKeyDown = (e) => {
    if (!open || results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(prev => Math.min(prev + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(prev => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault();
      handleNavigate(results[activeIndex]);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setShowSuggestions(false);
    }
  };

  const grouped = results.reduce((acc, r) => {
    if (!acc[r.entity_type]) acc[r.entity_type] = [];
    acc[r.entity_type].push(r);
    return acc;
  }, {});

  const flatResults = results;

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative">
        <Search className={`absolute top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 ${isRTL ? 'right-3' : 'left-3'}`} />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (results.length > 0) setOpen(true);
            if (query.trim().length < 2) setShowSuggestions(true);
          }}
          placeholder={isRTL ? 'ابحث في كل شيء... (Ctrl+K)' : 'Search anything... (Ctrl+K)'}
          className={`w-full ${isRTL ? 'pr-10 pl-20' : 'pl-10 pr-20'} py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400 transition-all placeholder:text-slate-400`}
        />
        {query ? (
          <button
            onClick={() => { setQuery(''); setResults([]); setOpen(false); setShowSuggestions(true); inputRef.current?.focus(); }}
            className={`absolute top-1/2 -translate-y-1/2 ${isRTL ? 'left-3' : 'right-3'} hover:bg-slate-100 rounded-md p-0.5 transition-colors`}
          >
            <X className="w-4 h-4 text-slate-400" />
          </button>
        ) : (
          <kbd className={`absolute top-1/2 -translate-y-1/2 ${isRTL ? 'left-3' : 'right-3'} hidden sm:flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium text-slate-400 bg-slate-100 border border-slate-200 rounded`}>
            ⌘K
          </kbd>
        )}
      </div>

      {/* Dropdown */}
      {(open || showSuggestions) && (
        <div className={`absolute top-full mt-2 w-full bg-white rounded-xl shadow-2xl border border-slate-100 max-h-[420px] overflow-y-auto z-50 ${isRTL ? 'text-right' : 'text-left'}`}>
          {loading ? (
            <div className="p-8 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mx-auto" />
              <p className="text-xs text-slate-500 mt-2">{isRTL ? 'جاري البحث في جميع البيانات...' : 'Searching across all data...'}</p>
            </div>
          ) : query.trim().length < 2 ? (
            /* Suggestions */
            <div className="p-3">
              <div className={`flex items-center gap-1.5 px-2 py-1.5 text-xs font-semibold text-slate-400 uppercase ${isRTL ? 'flex-row-reverse' : ''}`}>
                <Sparkles className="w-3 h-3" />
                {isRTL ? 'اقتراحات' : 'Try searching for'}
              </div>
              <div className="flex flex-wrap gap-1.5 p-2">
                {SUGGESTIONS.map(s => (
                  <button
                    key={s}
                    onClick={() => { setQuery(s); setShowSuggestions(false); }}
                    className="px-2.5 py-1 text-xs font-medium text-slate-600 bg-slate-50 hover:bg-emerald-50 hover:text-emerald-700 border border-slate-200 rounded-lg transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : error ? (
            <div className="p-6 text-center">
              <p className="text-sm text-slate-500">{isRTL ? 'حدث خطأ. حاول مرة أخرى.' : 'Something went wrong. Try again.'}</p>
            </div>
          ) : results.length === 0 ? (
            <div className="p-6 text-center">
              <Search className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm text-slate-400">{isRTL ? `لا نتائج لـ "${query}"` : `No results found for "${query}"`}</p>
            </div>
          ) : (
            <>
              {intent && (
                <div className={`px-4 py-2 bg-emerald-50/50 border-b border-slate-100 ${isRTL ? 'flex-row-reverse' : ''} flex items-center gap-1.5`}>
                  <Sparkles className="w-3 h-3 text-emerald-600 shrink-0" />
                  <p className="text-xs text-emerald-700 font-medium truncate">{intent}</p>
                </div>
              )}
              {Object.entries(grouped).map(([type, items]) => {
                const config = TYPE_CONFIG[type] || { icon: Search, label: type, color: 'text-slate-600 bg-slate-50' };
                const Icon = config.icon;
                return (
                  <div key={type}>
                    <div className={`px-4 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50/50 ${isRTL ? 'text-right' : ''}`}>
                      {config.label} ({items.length})
                    </div>
                    {items.map((r) => {
                      const flatIdx = flatResults.indexOf(r);
                      const isActive = activeIndex === flatIdx;
                      return (
                        <button
                          key={`${r.entity_type}-${r.entity_id}`}
                          onClick={() => handleNavigate(r)}
                          onMouseEnter={() => setActiveIndex(flatIdx)}
                          className={`w-full flex items-center gap-3 px-4 py-2.5 transition-colors text-left ${isRTL ? 'flex-row-reverse text-right' : ''} ${isActive ? 'bg-emerald-50' : 'hover:bg-slate-50'}`}
                        >
                          <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${config.color}`}>
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-800 truncate">{r.title}</p>
                            <p className="text-xs text-slate-500 truncate">{r.subtitle}</p>
                          </div>
                          <ChevronRight className={`w-4 h-4 text-slate-300 shrink-0 ${isRTL ? 'rotate-180' : ''}`} />
                        </button>
                      );
                    })}
                  </div>
                );
              })}
              <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/30">
                <p className="text-[10px] text-slate-400 text-center">
                  {isRTL ? 'استخدم الأسهم للتنقل و Enter للفتح' : 'Use ↑↓ to navigate, Enter to open'}
                </p>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}