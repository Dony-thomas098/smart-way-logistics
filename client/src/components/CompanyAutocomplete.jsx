import React, { useState, useEffect, useRef } from 'react';
import { getCompanies } from '../api/companiesApi';

export default function CompanyAutocomplete({
  name,
  value,
  onChange,
  onSelectCompany,
  placeholder = 'Search business name...',
  className = '',
  error,
  partyType = 'business'
}) {
  const [searchTerm, setSearchTerm] = useState(value || '');
  const [filteredResults, setFilteredResults] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [justSelected, setJustSelected] = useState(false);
  
  const wrapperRef = useRef(null);
  const inputRef = useRef(null);
  const debounceRef = useRef(null);
  const reqIdRef = useRef(0);
  const isTouchScrollingRef = useRef(false);
  const touchStartPosRef = useRef({ x: 0, y: 0, time: 0 });
  const scrollTimeoutRef = useRef(null);

  const handleTouchStart = (e) => {
    if (e.touches && e.touches[0]) {
      touchStartPosRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        time: Date.now(),
      };
    }
    isTouchScrollingRef.current = false;
  };

  const handleTouchMove = (e) => {
    if (e.touches && e.touches[0]) {
      const deltaX = Math.abs(e.touches[0].clientX - touchStartPosRef.current.x);
      const deltaY = Math.abs(e.touches[0].clientY - touchStartPosRef.current.y);
      if (deltaX > 14 || deltaY > 14) {
        isTouchScrollingRef.current = true;
      }
    }
  };

  // Sync internal search term when external value changes
  useEffect(() => {
    setSearchTerm(value || '');
  }, [value]);

  // Cleanup pending debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, []);

  // Close dropdown on click outside or Escape key
  useEffect(() => {
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Fetch companies list from server matching query
  const fetchCompanies = async (query = '') => {
    const trimmed = query.trim();
    if (!trimmed) {
      setFilteredResults([]);
      setLoading(false);
      setIsOpen(false);
      return;
    }

    const currentReqId = ++reqIdRef.current;
    setLoading(true);

    try {
      const data = await getCompanies({ search: trimmed, partyType });
      // Only process response if this is still the latest active request
      if (currentReqId === reqIdRef.current) {
        if (Array.isArray(data)) {
          setFilteredResults(data);
          setIsOpen(true);
        } else {
          setFilteredResults([]);
        }
      }
    } catch (err) {
      console.error('Failed to fetch businesses:', err);
      if (currentReqId === reqIdRef.current) {
        setFilteredResults([]);
      }
    } finally {
      if (currentReqId === reqIdRef.current) {
        setLoading(false);
      }
    }
  };

  const handleFocus = () => {
    if (searchTerm.trim().length > 0 && !justSelected) {
      if (filteredResults.length > 0) {
        setIsOpen(true);
      } else {
        fetchCompanies(searchTerm);
      }
    }
  };

  const handleChange = (e) => {
    const val = e.target.value;
    setSearchTerm(val);
    setJustSelected(false);

    // Synchronize parent form state immediately
    onChange({ target: { name: name || e.target.name, value: val } });
    if (onSelectCompany) {
      onSelectCompany(null);
    }

    // Cancel previous pending search requests
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    const trimmed = val.trim();
    if (trimmed.length > 0) {
      debounceRef.current = setTimeout(() => {
        fetchCompanies(trimmed);
      }, 150);
    } else {
      reqIdRef.current++;
      setFilteredResults([]);
      setIsOpen(false);
      setLoading(false);
    }
  };

  const handleSelect = (company) => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    reqIdRef.current++;
    setSearchTerm(company.name);
    setFilteredResults([]);
    setIsOpen(false);
    setJustSelected(true);
    setTimeout(() => setJustSelected(false), 2000);

    onChange({ target: { name: name || 'business_name', value: company.name } });
    if (onSelectCompany) {
      onSelectCompany(company);
    }
  };

  const handleClear = () => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    reqIdRef.current++;
    setSearchTerm('');
    setIsOpen(false);
    setFilteredResults([]);
    setJustSelected(false);
    setLoading(false);

    onChange({ target: { name: name || 'business_name', value: '' } });
    if (onSelectCompany) onSelectCompany(null);
    inputRef.current?.focus();
  };

  return (
    <div className="relative w-full" ref={wrapperRef}>
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          type="text"
          name={name}
          value={searchTerm}
          onChange={handleChange}
          onFocus={handleFocus}
          placeholder={placeholder}
          autoComplete="off"
          className={`${className} pr-10`}
        />

        <div className="absolute right-2.5 flex items-center gap-1.5 z-10 pointer-events-auto">
          {loading && (
            <svg
              className="animate-spin h-4 w-4 text-cyan-400"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              ></circle>
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              ></path>
            </svg>
          )}

          {justSelected && !loading && (
            <span
              title="Details auto-filled"
              className="text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.5 rounded font-medium flex items-center gap-1"
            >
              ✓
            </span>
          )}

          {searchTerm && !loading && !justSelected && (
            <button
              type="button"
              onClick={handleClear}
              className="text-slate-400 hover:text-white p-1 rounded-md transition-colors"
              title="Clear"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fillRule="evenodd"
                  d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Dropdown Menu - active when searching */}
      {isOpen && searchTerm.trim().length > 0 && !justSelected && (
        <div className="absolute top-full left-0 right-0 mt-1.5 bg-[#0D1527] border border-[#1E2A42] rounded-xl shadow-2xl overflow-hidden z-[100] max-h-60 flex flex-col backdrop-blur-xl animate-in fade-in slide-in-from-top-1 duration-150">
          <div className="overflow-y-auto divide-y divide-[#1E2A42]/60">
            {filteredResults.length > 0 ? (
              filteredResults.map((c, idx) => (
                <div
                  key={c.id || `${c.name}-${idx}`}
                  onMouseDown={(e) => {
                    // Immediate selection on desktop mousedown to avoid blur/scroll race condition
                    e.preventDefault();
                    handleSelect(c);
                  }}
                  onTouchStart={handleTouchStart}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={(e) => {
                    if (!isTouchScrollingRef.current) {
                      e.preventDefault();
                      handleSelect(c);
                    }
                  }}
                  onClick={(e) => {
                    e.preventDefault();
                    handleSelect(c);
                  }}
                  className="px-4 py-2.5 hover:bg-[#22D3EE]/10 active:bg-[#22D3EE]/20 cursor-pointer text-sm text-[#EEF2F7] hover:text-[#22D3EE] transition-colors flex flex-col gap-0.5"
                >
                  <div className="font-semibold text-sm flex items-center justify-between gap-2">
                    <span className="truncate">
                      {c.name}
                      {c.district && (
                        <span className="ml-1.5 text-xs font-medium text-cyan-400/90 bg-cyan-950/60 border border-cyan-500/20 px-1.5 py-0.5 rounded">
                          {c.district}
                        </span>
                      )}
                    </span>
                    {c.is_account && (
                      <span className="text-[10px] bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 px-1.5 py-0.2 rounded shrink-0">
                        Account
                      </span>
                    )}
                  </div>
                  {(c.phone || c.address) && (
                    <div className="text-xs text-slate-400 truncate">
                      {[c.phone, c.address].filter(Boolean).join(' • ')}
                    </div>
                  )}
                </div>
              ))
            ) : !loading ? (
              <div className="px-4 py-3 text-xs text-slate-400 text-center">
                No business found matching &quot;{searchTerm.trim()}&quot;
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
