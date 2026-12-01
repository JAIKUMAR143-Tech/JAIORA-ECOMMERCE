import React from 'react';
import { useApp } from '../context/AppContext';

export function Footer() {
  const { navigate } = useApp();

  const shopLinks = [
    { label: 'All Products', path: '/catalog' },
    { label: 'Mobiles', path: '/catalog?category=mobiles' },
    { label: 'Electronics', path: '/catalog?category=electronics' },
    { label: "Men's Fashion", path: '/catalog?category=mens-fashion' },
    { label: "Women's Fashion", path: '/catalog?category=womens-fashion' },
    { label: 'Kitchen & Dining', path: '/catalog?category=kitchen-dining' },
  ];

  const platformLinks = [
    { label: 'Sell on JAIORA', path: '/seller' },
    { label: 'Seller Terms & Conditions', path: '/info/seller_terms' },
    { label: 'Support Tickets', path: '/support' },
    { label: 'Frequently Asked Questions', path: '/info/faq' },
    { label: 'My Orders & Tracking', path: '/orders' },
    { label: 'Admin Console', path: '/admin' },
  ];

  const policyLinks = [
    { label: 'About JAIORA', path: '/info/about' },
    { label: 'Contact Us', path: '/info/contact' },
    { label: 'Privacy Policy', path: '/info/privacy' },
    { label: 'Terms & Conditions', path: '/info/terms' },
    { label: 'Shipping Policy', path: '/info/shipping' },
    { label: 'Cancellation Policy', path: '/info/cancellation' },
    { label: 'Return & Refund Policy', path: '/info/returns' },
  ];

  return (
    <footer className="bg-[#F6F7F9] border-t border-[#E5E7EB] mt-20">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          <div>
            <div className="flex items-center gap-2.5 text-[#111318]">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect width="24" height="24" rx="5" fill="#111318" />
                <path
                  d="M14.5 6.5V14.2C14.5 16.02 13.02 17.5 11.2 17.5C9.65 17.5 8.5 16.58 8.2 15.2"
                  stroke="#FFFFFF"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
                <circle cx="14.5" cy="6.5" r="1.4" fill="#60A5FA" />
              </svg>
              <span className="font-display text-lg font-extrabold tracking-[-0.03em]">
                JAIORA
              </span>
            </div>
            <p className="text-sm font-medium text-[#111318] mt-3">
              Discover More. Shop Better.
            </p>
            <p className="text-sm text-[#525866] mt-2 leading-relaxed max-w-xs">
              India&apos;s multi-vendor marketplace connecting buyers with verified sellers across electronics, handloom fashion, and modern homeware.
            </p>
            <p className="text-xs text-[#6B7280] mt-4">
              Currency: INR (₹) · Language: English (Additional Indian languages planned)
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#111318] mb-3.5">Marketplace</h3>
            <ul className="space-y-2.5">
              {shopLinks.map((link) => (
                <li key={link.path}>
                  <button
                    type="button"
                    onClick={() => navigate(link.path)}
                    className="text-sm text-[#525866] hover:text-[#111318] transition-colors text-left"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#111318] mb-3.5">Sellers & Support</h3>
            <ul className="space-y-2.5">
              {platformLinks.map((link) => (
                <li key={link.path}>
                  <button
                    type="button"
                    onClick={() => navigate(link.path)}
                    className="text-sm text-[#525866] hover:text-[#111318] transition-colors text-left"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#111318] mb-3.5">Company & Policies</h3>
            <ul className="space-y-2.5">
              {policyLinks.map((link) => (
                <li key={link.path}>
                  <button
                    type="button"
                    onClick={() => navigate(link.path)}
                    className="text-sm text-[#525866] hover:text-[#111318] transition-colors text-left"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-[#E5E7EB] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#6B7280]">
          <p>© {new Date().getFullYear()} JAIORA Commerce Technologies. All rights reserved.</p>
          <p>
            Phase 1 uses JAIORA Simulated Online Payments &amp; Cash on Delivery. Planned roadmap: multi-language UI &amp; partner logistics APIs (Coming Soon).
          </p>
        </div>
      </div>
    </footer>
  );
}
