import React, { useState, useEffect } from 'react';
import { Phone, MessageCircle, X, Copy, Check } from 'lucide-react';

interface CustomerPhoneActionProps {
  phone: string;
  customerName?: string;
  firmName?: string;
  dueAmount?: number;
  companyName?: string;
  whatsappMessage?: string;
  variant?: 'inline' | 'badge';
  className?: string;
}

export function normalizeIndianPhone(phone: string): {
  digits: string;
  telHref: string;
  waPhone: string;
  display: string;
} {
  const digits = (phone || '').replace(/\D/g, '');
  const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
  const waPhone = last10.length === 10 ? `91${last10}` : digits;
  const telHref = last10.length === 10 ? `tel:+91${last10}` : `tel:${digits}`;
  const display = last10 ? `+91 ${last10}` : phone || '-';
  return { digits, telHref, waPhone, display };
}

export const CustomerPhoneAction: React.FC<CustomerPhoneActionProps> = ({
  phone,
  customerName,
  firmName,
  dueAmount,
  companyName = 'Shri Tej Food Products',
  whatsappMessage,
  variant = 'inline',
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!phone || !phone.trim()) {
    return <span className="text-slate-400 text-xs">-</span>;
  }

  const { telHref, waPhone, display } = normalizeIndianPhone(phone);

  const defaultMsg = whatsappMessage
    ? whatsappMessage
    : `नमस्ते ${firmName ? `${firmName} (` : ''}${customerName ? `श्री ${customerName}` : 'जी'}${firmName ? ')' : ''}! 🙏\n*${companyName}* की ओर से संपर्क किया गया है।` +
      (typeof dueAmount === 'number' && dueAmount > 0
        ? `\nआपका वर्तमान बकाया ₹${dueAmount.toLocaleString('en-IN')} है।`
        : '');

  const waHref = `https://wa.me/${waPhone}?text=${encodeURIComponent(defaultMsg)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(display);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        title="कॉल या WhatsApp करने के लिए नंबर पर क्लिक करें"
        className={
          variant === 'badge'
            ? `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 font-mono text-xs font-bold transition cursor-pointer ${className}`
            : `inline-flex items-center gap-1 font-mono font-semibold text-slate-900 hover:text-amber-700 hover:underline underline-offset-2 transition cursor-pointer text-left ${className}`
        }
      >
        <Phone className="w-3 h-3 text-emerald-600 shrink-0" />
        <span>{display}</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 no-print"
          onClick={() => setOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-xs w-full shadow-2xl border border-slate-200 overflow-hidden text-xs text-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-900 text-white px-4 py-3 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 block">
                  ग्राहक संपर्क विकल्प (Call / WhatsApp)
                </span>
                <p className="font-bold text-sm truncate mt-0.5">
                  {firmName || customerName || 'ग्राहक खाता'}
                </p>
                {firmName && customerName && (
                  <p className="text-[11px] text-slate-300 truncate">श्री {customerName}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between">
                <span className="font-mono font-black text-base text-slate-950">
                  {display}
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span className="text-emerald-700">कॉपी हुआ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>कॉपी</span>
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2">
                <a
                  href={telHref}
                  onClick={() => setOpen(false)}
                  className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-xs transition"
                >
                  <Phone className="w-4 h-4" />
                  <span>सीधे कॉल करें (Call Now)</span>
                </a>

                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-xs transition"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp मैसेज भेजें</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
