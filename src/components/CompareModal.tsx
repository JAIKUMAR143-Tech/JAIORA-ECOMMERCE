import React, { useState } from 'react';
import { GitCompareArrows, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatInr } from '../types/jaiora';

export function CompareModal() {
  const { compareList, toggleCompare, clearCompare, navigate, addToCart } = useApp();
  const [open, setOpen] = useState(false);

  if (compareList.length === 0) return null;

  return (
    <>
      <div className="fixed bottom-4 right-4 z-40 bg-[#111318] text-white rounded-xl shadow-lg px-4 py-3 flex items-center gap-4 border border-white/10">
        <div className="flex items-center gap-2 text-sm">
          <GitCompareArrows className="w-4 h-4 text-[#60A5FA]" />
          <span>Compare ({compareList.length}/3)</span>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="px-3 py-1.5 text-xs font-semibold bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-md whitespace-nowrap"
        >
          Compare Now
        </button>
        <button
          type="button"
          onClick={clearCompare}
          aria-label="Clear comparison"
          className="text-white/70 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-5xl w-full max-h-[88vh] overflow-auto border border-[#E5E7EB] shadow-xl">
            <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between sticky top-0 bg-white">
              <h2 className="font-display text-lg font-bold text-[#111318]">
                Side-by-Side Product Comparison
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-2 rounded-lg hover:bg-[#F6F7F9]"
                aria-label="Close comparison"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7EB]">
                    <th className="py-3 pr-4 text-left text-xs font-semibold text-[#525866] w-36">
                      Attribute
                    </th>
                    {compareList.map((p) => (
                      <th key={p.id} className="py-3 px-4 text-left align-top min-w-[220px]">
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => toggleCompare(p)}
                            className="absolute top-0 right-0 text-xs text-[#6B7280] hover:text-[#B91C1C]"
                          >
                            Remove
                          </button>
                          <img
                            src={p.primaryImage}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            className="w-full aspect-[4/3] object-cover rounded-lg bg-[#F6F7F9] mb-2.5"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setOpen(false);
                              navigate(`/product/${p.slug}`);
                            }}
                            className="font-semibold text-[#111318] hover:text-[#1E40AF] text-left line-clamp-2"
                          >
                            {p.name}
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  <tr>
                    <td className="py-3 pr-4 text-xs font-medium text-[#525866]">Price (INR)</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="py-3 px-4 font-mono tabular-nums font-semibold">
                        {formatInr(p.discountedPrice)}{' '}
                        <span className="text-xs font-normal text-[#15803D] ml-1">
                          ({p.discountPercent}% off)
                        </span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-xs font-medium text-[#525866]">Brand</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="py-3 px-4">
                        {p.brand}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-xs font-medium text-[#525866]">Rating</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="py-3 px-4 font-mono tabular-nums">
                        {p.ratingAvg.toFixed(1)} / 5 ({p.ratingCount} reviews)
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-xs font-medium text-[#525866]">Seller</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="py-3 px-4">
                        {p.sellerName}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-xs font-medium text-[#525866]">Availability</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="py-3 px-4">
                        {p.stock > 0 ? `In Stock (${p.stock})` : 'Out of Stock'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 text-xs font-medium text-[#525866]">Action</td>
                    {compareList.map((p) => (
                      <td key={p.id} className="py-3 px-4">
                        <button
                          type="button"
                          disabled={p.stock <= 0}
                          onClick={() => addToCart(p.id)}
                          className="px-4 py-2 text-xs font-medium bg-[#1E40AF] text-white rounded-lg hover:bg-[#1E3A8A] disabled:opacity-40"
                        >
                          Add to Bag
                        </button>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
