import React, { useState, useMemo, useRef, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Search, X, ChevronDown } from "lucide-react";
import { useTranslation } from '@/components/TranslationContext';

export default function EmployeeSearchSelect({ employees, value, onChange, placeholder, disabled }) {
  const { t, language } = useTranslation();
  const isRTL = language === 'ar';
  const [search, setSearch] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  const selectedEmployee = employees.find(e => e.id === value);

  const filtered = useMemo(() => {
    const activeEmployees = employees.filter(e => e.status === 'active');
    if (!search.trim()) return activeEmployees;
    const term = search.toLowerCase();
    return activeEmployees.filter(e =>
      `${e.first_name} ${e.last_name}`.toLowerCase().includes(term) ||
      (e.employee_id || '').toLowerCase().includes(term) ||
      (e.department || '').toLowerCase().includes(term) ||
      (e.job_title || '').toLowerCase().includes(term) ||
      (e.email || '').toLowerCase().includes(term)
    );
  }, [employees, search]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (emp) => {
    onChange(emp.id);
    setIsOpen(false);
    setSearch('');
  };

  const handleClear = () => {
    onChange('');
    setSearch('');
  };

  return (
    <div className="relative" ref={containerRef}>
      {selectedEmployee ? (
        <div className="flex items-center justify-between w-full h-12 px-3 border border-slate-200 rounded-lg bg-white">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-sm font-bold shrink-0">
              {selectedEmployee.first_name?.[0]}{selectedEmployee.last_name?.[0]}
            </div>
            <div className="min-w-0">
              <p className="font-medium text-sm text-slate-900 truncate">
                {selectedEmployee.first_name} {selectedEmployee.last_name}
              </p>
              <p className="text-xs text-slate-500 truncate">
                {selectedEmployee.employee_id} • {selectedEmployee.department || 'N/A'}
              </p>
            </div>
          </div>
          {!disabled && (
            <button type="button" onClick={handleClear} className="text-slate-400 hover:text-red-600 p-1 shrink-0">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      ) : (
        <div className="relative">
          <Search className={`absolute top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 ${isRTL ? 'right-3' : 'left-3'}`} />
          <Input
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setIsOpen(true); }}
            onFocus={() => setIsOpen(true)}
            placeholder={placeholder || (isRTL ? 'ابحث بالاسم أو الرقم...' : 'Search by name, ID, department...')}
            className={`h-12 ${isRTL ? 'pr-10 pl-10' : 'pl-10 pr-10'}`}
            disabled={disabled}
          />
          <ChevronDown className={`absolute top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 ${isRTL ? 'left-3' : 'right-3'} pointer-events-none`} />
        </div>
      )}

      {isOpen && !selectedEmployee && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-72 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-4 text-center text-sm text-slate-500">
              {search ? (isRTL ? 'لا توجد نتائج' : 'No matching employees') : (isRTL ? 'لا يوجد موظفون' : 'No employees')}
            </div>
          ) : (
            filtered.map(emp => (
              <button
                key={emp.id}
                type="button"
                onClick={() => handleSelect(emp)}
                className="w-full flex items-center gap-3 p-3 hover:bg-emerald-50 transition-colors text-left border-b border-slate-100 last:border-0"
              >
                <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-slate-700 text-sm font-bold shrink-0">
                  {emp.first_name?.[0]}{emp.last_name?.[0]}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sm text-slate-900 truncate">
                    {emp.first_name} {emp.last_name}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {emp.employee_id} • {emp.department || 'N/A'} {emp.job_title ? `• ${emp.job_title}` : ''}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}