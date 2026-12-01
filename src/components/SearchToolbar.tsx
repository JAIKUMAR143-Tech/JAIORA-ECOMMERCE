import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { formatInr } from '../types/jaiora';

interface SuggestionResponse {
  products: Array<{
    id: number;
    name: string;
    slug: string;
    brand: string;
    discountedPrice: number;
    primaryImage: string;
  }>;
  categories: Array<{ id: number; name: string; slug: string }>;
  brands: string[];
}

export function SearchToolbar({ initialQuery = '' }: { initialQuery?: string }) {
  const { navigate, deliveryPincode, setDeliveryPincode, toast } = useApp();
  const [query, setQuery] = useState(initialQuery);
  const [suggestions, setSuggestions] = useState<SuggestionResponse | null>(null);
  const [open, setOpen] = useState(false);
  const [editingPin, setEditingPin] = useState(false);
  const [pinInput, setPinInput] = useState(deliveryPincode);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest<SuggestionResponse>(
          `/api/catalog/search/suggestions?q=${encodeURIComponent(trimmed)}`,
          { skipAuth: true }
        );
        setSuggestions(res);
      } catch {
        setSuggestions(null);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setOpen(false);
    const trimmed = query.trim();
    navigate(trimmed ? `/catalog?q=${encodeURIComponent(trimmed)}` : '/catalog');
  };

  const handlePinSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(pinInput.trim())) {
      toast('Enter a valid 6-digit Indian PIN code.', 'error');
      return;
    }
    setDeliveryPincode(pinInput.trim());
    setEditingPin(false);
    toast(`Delivery location updated to PIN ${pinInput.trim()}.`, 'success');
  };

  return (
    <div className="bg-[#F6F7F9] border-b border-[#E5E7EB]">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 justify-between">
        {/* Live Autocomplete Search */}
        <div className="relative flex-1 max-w-2xl" ref={wrapperRef}>
          <form onSubmit={handleSubmit} className="relative flex items-center">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              value={query}
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpen(true);
              }}
              placeholder="Search mobiles, headphones, handloom fashion, homeware..."
              className="w-full h-10 pl-10 pr-24 bg-white border border-[#D1D5DB] rounded-lg text-sm text-[#111318] placeholder:text-[#6B7280] focus:outline-none focus:border-[#1E40AF] focus:ring-2 focus:ring-[#1E40AF]/15"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSuggestions(null);
                }}
                className="absolute right-20 p-1 text-[#6B7280] hover:text-[#111318]"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              className="absolute right-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#111318] text-white rounded-md hover:bg-[#1E40AF] transition-colors"
            >
              Search
            </button>
          </form>

          {open && suggestions && (suggestions.products.length > 0 || suggestions.categories.length > 0) && (
            <div className="absolute left-0 right-0 mt-1.5 bg-white border border-[#E5E7EB] rounded-xl shadow-lg z-30 overflow-hidden">
              {suggestions.categories.length > 0 && (
                <div className="px-4 py-2.5 border-b border-[#F3F4F6]">
                  <p className="text-[11px] font-semibold text-[#6B7280] mb-1.5">Categories</p>
                  <div className="flex flex-wrap gap-3">
                    {suggestions.categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          navigate(`/catalog?category=${cat.slug}`);
                        }}
                        className="text-xs font-medium text-[#1E40AF] hover:underline"
                      >
                        {cat.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {suggestions.products.length > 0 && (
                <div className="divide-y divide-[#F3F4F6]">
                  {suggestions.products.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        navigate(`/product/${p.slug}`);
                      }}
                      className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[#F6F7F9] text-left transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={p.primaryImage}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-md object-cover bg-[#F3F4F6] shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#111318] truncate">{p.name}</p>
                          <p className="text-xs text-[#525866]">{p.brand}</p>
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-xs font-semibold text-[#111318] shrink-0">
                        {formatInr(p.discountedPrice)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Indian Delivery PIN Selector */}
        <div className="flex items-center gap-2 text-xs text-[#525866] shrink-0">
          <MapPin className="w-4 h-4 text-[#1E40AF] shrink-0" />
          {editingPin ? (
            <form onSubmit={handlePinSave} className="flex items-center gap-1.5">
              <input
                type="text"
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="6-digit PIN"
                className="w-24 h-8 px-2 bg-white border border-[#D1D5DB] rounded text-xs font-mono text-[#111318]"
              />
              <button
                type="submit"
                className="px-2.5 h-8 bg-[#1E40AF] text-white rounded text-xs font-medium"
              >
                Apply
              </button>
              <button
                type="button"
                onClick={() => setEditingPin(false)}
                className="px-2 h-8 text-xs text-[#525866] hover:text-[#111318]"
              >
                Cancel
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setPinInput(deliveryPincode);
                setEditingPin(true);
              }}
              className="hover:text-[#111318] transition-colors whitespace-nowrap"
            >
              Delivering across India · PIN{' '}
              <span className="font-mono font-semibold text-[#111318]">{deliveryPincode}</span>{' '}
              <span className="text-[#1E40AF] underline ml-1">Change</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
