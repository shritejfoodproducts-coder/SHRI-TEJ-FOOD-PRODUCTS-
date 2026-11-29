import React, { useState, useEffect, useRef } from 'react';
import { Order, CompanySettings } from '../types/erp';
import {
  Printer,
  Share2,
  X,
  Phone,
  MapPin,
  QrCode,
  Upload,
  Image as ImageIcon,
  Sliders,
  Save,
  Download,
  ArrowLeft,
  IndianRupee,
  Loader2,
} from 'lucide-react';
import QRCode from 'qrcode';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { CustomerPhoneAction, normalizeIndianPhone } from './CustomerPhoneAction';

interface InvoiceModalProps {
  order: Order | null;
  settings: CompanySettings;
  onSaveSettings?: (settings: CompanySettings) => void;
  onBackToCreateOrder?: () => void;
  onAddPayment?: (order: Order) => void;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  order,
  settings,
  onSaveSettings,
  onBackToCreateOrder,
  onAddPayment,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const invoiceDocRef = useRef<HTMLDivElement>(null);

  const savedBase64 = settings.qrCodeBase64 || settings.customQrCodeUrl || '';
  const [qrMode, setQrMode] = useState<'dynamic_upi' | 'custom_image'>(
    settings.qrCodeType || (savedBase64 ? 'custom_image' : 'dynamic_upi')
  );
  const [customQrImage, setCustomQrImage] = useState<string>(savedBase64);
  const [includeAmountInQr, setIncludeAmountInQr] = useState<boolean>(true);
  const [dynamicQrDataUrl, setDynamicQrDataUrl] = useState<string>('');
  const [showQrControls, setShowQrControls] = useState<boolean>(false);
  const [savedSettingsSuccess, setSavedSettingsSuccess] = useState<boolean>(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const payableAmount = order
    ? order.dueAmount > 0
      ? order.dueAmount
      : order.totalAmount
    : 0;

  useEffect(() => {
    if (!order) return;
    const generateUpiQr = async () => {
      try {
        const upiId = (settings.upiId || 'shritejfood@sbi').trim();
        const payeeName = settings.companyName || 'Shri Tej Food Products';
        const note = `Invoice ${order.invoiceNumber}`;

        let upiUrl = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&cu=INR&tn=${encodeURIComponent(note)}`;
        if (includeAmountInQr && payableAmount > 0) {
          upiUrl += `&am=${payableAmount.toFixed(2)}`;
        }

        const dataUrl = await QRCode.toDataURL(upiUrl, {
          width: 300,
          margin: 1,
          color: {
            dark: '#0f172a',
            light: '#ffffff',
          },
          errorCorrectionLevel: 'M',
        });
        setDynamicQrDataUrl(dataUrl);
      } catch (err) {
        console.error('Error generating UPI QR code:', err);
      }
    };

    generateUpiQr();
  }, [settings.upiId, settings.companyName, order, payableAmount, includeAmountInQr]);

  if (!order) return null;

  const isGst = order.billType === 'gst';

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setActionError('कृपया केवल इमेज (JPG, PNG, WebP) फ़ाइल चुनें।');
      return;
    }

    setActionError(null);
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      if (result) {
        setCustomQrImage(result);
        setQrMode('custom_image');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveQrToSettings = () => {
    if (!onSaveSettings) return;
    const updated: CompanySettings = {
      ...settings,
      qrCodeBase64: customQrImage,
      customQrCodeUrl: customQrImage,
      qrCodeType: qrMode,
    };
    onSaveSettings(updated);
    setSavedSettingsSuccess(true);
    setTimeout(() => setSavedSettingsSuccess(false), 2500);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (!invoiceDocRef.current || isDownloadingPdf) return;
    setActionError(null);
    setIsDownloadingPdf(true);
    try {
      const dataUrl = await toPng(invoiceDocRef.current, {
        backgroundColor: '#ffffff',
        pixelRatio: 2,
        cacheBust: true,
        filter: (node) =>
          !(node instanceof HTMLElement && node.classList.contains('no-print')),
      });

      const img = new Image();
      img.src = dataUrl;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('बिल इमेज लोड नहीं हो सकी।'));
      });

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 8;
      const maxW = pageWidth - margin * 2;
      const maxH = pageHeight - margin * 2;

      let renderW = maxW;
      let renderH = (img.height * renderW) / img.width;
      if (renderH > maxH) {
        const scale = maxH / renderH;
        renderW *= scale;
        renderH = maxH;
      }

      const xOffset = (pageWidth - renderW) / 2;
      pdf.addImage(dataUrl, 'PNG', xOffset, margin, renderW, renderH, undefined, 'FAST');

      const safeInvoiceNo = (order.invoiceNumber || order.id).replace(/[^a-zA-Z0-9_-]/g, '_');
      pdf.save(`TEJ_Bill_${safeInvoiceNo}.pdf`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF जनरेट नहीं हो सका';
      setActionError(`PDF डाउनलोड त्रुटि: ${msg} — आप "प्रिंट" विकल्प से Save as PDF भी कर सकते हैं।`);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const buildWhatsAppHref = () => {
    const totalBags = order.items.reduce((s, i) => s + i.quantity, 0);
    const itemListText = order.items
      .map((i) => `• ${i.productName} (${i.bagSize} KG) x ${i.quantity} बैग = ₹${i.totalAmount}`)
      .join('\n');

    const upiLink = `upi://pay?pa=${settings.upiId}&pn=${encodeURIComponent(settings.companyName)}&am=${payableAmount}&cu=INR`;

    const msg =
      `*${settings.companyName}* - ${settings.brandName}\n` +
      `🧾 *${isGst ? 'टैक्स इनवॉइस' : 'डिलीवरी चालान'}*: ${order.invoiceNumber}\n` +
      `📅 *तारीख*: ${order.date}\n` +
      `👤 *ग्राहक*: ${order.customerFirm} (${order.customerName})\n` +
      `--------------------------------\n` +
      `📦 *सामान विवरण (कुल ${totalBags} बैग)*:\n${itemListText}\n` +
      `--------------------------------\n` +
      `💰 *कुल बिल*: ₹${order.totalAmount}\n` +
      `✅ *प्राप्त राशि*: ₹${order.paidAmount}\n` +
      `⚠️ *शेष बकाया राशि*: ₹${order.dueAmount}\n` +
      `--------------------------------\n` +
      `🏦 *बैंक खाता विवरण (Bank Details)*:\n` +
      `बैंक: ${settings.bankName}\n` +
      `A/C: ${settings.accountNumber} | IFSC: ${settings.ifscCode}\n` +
      `📱 *UPI ID*: ${settings.upiId}\n` +
      `🔗 *UPI भुगतान लिंक*: ${upiLink}\n\n` +
      `धन्यवाद! 🙏 *${settings.companyName}*`;

    const { waPhone } = normalizeIndianPhone(order.customerPhone);
    return `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
  };

  const activeQrSrc = qrMode === 'custom_image' && customQrImage ? customQrImage : dynamicQrDataUrl;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 print-modal-root">
      <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden print:shadow-none print:rounded-none my-auto">
        {/* Modal Action Bar (Hidden in Print) */}
        <div className="bg-slate-900 text-white px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2 no-print border-b border-slate-800">
          <div className="flex items-center gap-2 flex-wrap">
            {onBackToCreateOrder && (
              <button
                type="button"
                onClick={onBackToCreateOrder}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-xs font-black transition cursor-pointer shadow-xs"
                title="वापस नया ऑर्डर बनाने पर जाएं"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>बैक (नया ऑर्डर)</span>
              </button>
            )}
            <span
              className={`px-2.5 py-1 text-[11px] font-bold rounded-full ${
                isGst ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40' : 'bg-emerald-600 text-white'
              }`}
            >
              {isGst ? 'GST INVOICE' : 'CHALLAN'}
            </span>
            <span className="text-xs sm:text-sm font-mono font-semibold text-slate-200">
              #{order.invoiceNumber}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {onAddPayment && order.status !== 'cancelled' && (
              <button
                type="button"
                onClick={() => onAddPayment(order)}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg text-xs font-black transition shadow-xs cursor-pointer"
                title="इस ऑर्डर पर पेमेंट दर्ज करें"
              >
                <IndianRupee className="w-3.5 h-3.5" />
                <span>पेमेंट जोड़ें</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowQrControls(!showQrControls)}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                showQrControls
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                  : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30'
              }`}
              title="कस्टम QR कोड जोड़ें या बदलें"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">QR</span>
            </button>

            <a
              href={buildWhatsAppHref()}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition shadow-xs"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isDownloadingPdf}
              className="flex items-center gap-1 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
              title="बिल को PDF फॉर्मेट में डाउनलोड करें"
            >
              {isDownloadingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{isDownloadingPdf ? 'PDF बन रहा है...' : 'PDF डाउनलोड'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>प्रिंट</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
              aria-label="बंद करें"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Inline Error Banner (Hidden in Print) */}
        {actionError && (
          <div className="bg-rose-50 border-b border-rose-200 px-4 py-2 text-xs text-rose-800 font-semibold flex items-center justify-between gap-2 no-print">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-rose-700 hover:text-rose-950 font-bold"
            >
              बंद करें
            </button>
          </div>
        )}

        {/* QR Code Dynamic Customizer Toolbar (Hidden in Print) */}
        {showQrControls && (
          <div className="bg-amber-50 border-b border-amber-200 p-4 no-print text-xs text-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-amber-700" />
                <span className="font-bold text-amber-900 text-sm">
                  भुगतान QR कोड कस्टमाइज़ेशन (Customer Payment QR)
                </span>
              </div>
              <span className="text-[11px] text-amber-800 font-medium">
                बैंक: {settings.bankName.split(' ')[0]} | UPI:{' '}
                <strong className="font-mono">{settings.upiId}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Option 1: Dynamic UPI QR */}
              <button
                type="button"
                onClick={() => setQrMode('dynamic_upi')}
                className={`p-2.5 rounded-xl border text-left transition flex flex-col justify-between ${
                  qrMode === 'dynamic_upi'
                    ? 'bg-white border-amber-500 ring-2 ring-amber-500/30 text-amber-950 font-bold'
                    : 'bg-white/60 border-slate-200 text-slate-600 hover:bg-white'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <QrCode className="w-4 h-4 text-amber-600" />
                  <span className="font-bold text-xs">ऑटो डायनामिक UPI QR</span>
                </div>
                <p className="text-[10px] text-slate-500 mt-1 font-normal">
                  सेटिंग्स के UPI ID ({settings.upiId}) व इनवॉइस राशि से स्वतः तैयार होता है।
                </p>
              </button>

              {/* Option 2: Upload Custom QR image */}
              <div
                className={`p-2.5 rounded-xl border transition flex flex-col justify-between ${
                  qrMode === 'custom_image'
                    ? 'bg-white border-amber-500 ring-2 ring-amber-500/30 text-amber-950 font-bold'
                    : 'bg-white/60 border-slate-200 text-slate-600'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-purple-600" />
                    <span className="font-bold text-xs">कस्टम QR फोटो</span>
                  </div>
                  {customQrImage && (
                    <button
                      type="button"
                      onClick={() => setQrMode('custom_image')}
                      className="text-[10px] text-amber-800 bg-amber-100 hover:bg-amber-200 px-1.5 py-0.5 rounded font-bold"
                    >
                      सक्रिय करें
                    </button>
                  )}
                </div>

                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1 px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-bold transition"
                  >
                    <Upload className="w-3 h-3 text-amber-400" />
                    <span>{customQrImage ? 'नया QR फोटो चुनें' : 'QR फोटो अपलोड करें'}</span>
                  </button>
                </div>
              </div>

              {/* Option 3: Amount toggle and Save */}
              <div className="bg-white/80 p-2.5 rounded-xl border border-slate-200 flex flex-col justify-between space-y-1.5">
                <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={includeAmountInQr}
                    onChange={(e) => setIncludeAmountInQr(e.target.checked)}
                    className="rounded text-amber-600 focus:ring-amber-500 w-3.5 h-3.5"
                  />
                  <span>QR में राशि (₹{payableAmount}) जोड़ें</span>
                </label>

                {onSaveSettings && customQrImage && (
                  <button
                    type="button"
                    onClick={handleSaveQrToSettings}
                    className="w-full flex items-center justify-center gap-1 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold transition"
                  >
                    <Save className="w-3 h-3" />
                    <span>सेटिंग्स में डिफ़ॉल्ट सेव करें</span>
                  </button>
                )}

                {savedSettingsSuccess && (
                  <span className="text-[10px] text-emerald-700 font-bold text-center block">
                    ✓ सेटिंग्स में सुरक्षित!
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Printable Invoice Document */}
        <div ref={invoiceDocRef} className="p-6 sm:p-8 text-slate-800 text-sm bg-white print-area">
          {/* Header */}
          <div className="border-b-2 border-slate-900 pb-5">
            <div className="flex justify-between items-start gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <img
                    src="/logo.png"
                    alt="TEJ FOOD PRODUCTS Logo"
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-xl object-cover shadow-xs bg-[#08172E] border border-amber-400/50 shrink-0"
                  />
                  <div>
                    <h1 className="text-xl font-bold tracking-tight text-slate-950">
                      {settings.companyName}
                    </h1>
                    <p className="text-xs font-semibold text-amber-700 uppercase tracking-wider">
                      {settings.brandName} आटा एवं फूड प्रोडक्ट्स
                    </p>
                  </div>
                </div>

                <div className="mt-2.5 text-xs text-slate-600 space-y-0.5">
                  <p className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>{settings.address}</span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>मो: {settings.phone} | ई-मेल: {settings.email}</span>
                  </p>
                  {isGst && (
                    <p className="font-semibold text-slate-800">
                      GSTIN: <span className="font-mono">{settings.gstin}</span> | FSSAI:{' '}
                      <span className="font-mono">{settings.fssaiNumber}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="inline-block bg-slate-100 border border-slate-300 rounded-lg px-4 py-2 text-center">
                  <span className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    {isGst ? 'टैक्स इनवॉइस / TAX INVOICE' : 'डिलीवरी चालान / DELIVERY CHALLAN'}
                  </span>
                  <span className="font-mono font-bold text-base text-slate-900">
                    {order.invoiceNumber}
                  </span>
                  <span className="block text-xs text-slate-600 mt-0.5">
                    तारीख: {order.date}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Customer / Bill To Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 border-b border-slate-200 text-xs">
            <div className="bg-slate-50/80 p-3 rounded-lg border border-slate-200">
              <span className="font-bold text-slate-500 uppercase tracking-wider block text-[10px] mb-1">
                क्रेता विवरण (Billed To):
              </span>
              <p className="font-bold text-sm text-slate-900">{order.customerFirm}</p>
              <p className="text-slate-700 font-medium">श्री {order.customerName}</p>
              <p className="text-slate-600 mt-1">{order.customerAddress}</p>
              <div className="mt-1">
                <CustomerPhoneAction
                  phone={order.customerPhone}
                  customerName={order.customerName}
                  firmName={order.customerFirm}
                  dueAmount={order.dueAmount}
                  companyName={settings.companyName}
                />
              </div>
            </div>

            <div className="bg-slate-50/80 p-3 rounded-lg border border-slate-200 flex flex-col justify-between">
              <div>
                <span className="font-bold text-slate-500 uppercase tracking-wider block text-[10px] mb-1">
                  डिस्पैच व ट्रांसपोर्ट विवरण:
                </span>
                <p className="text-slate-700">
                  गाड़ी नं:{' '}
                  <span className="font-bold font-mono text-slate-900">
                    {order.vehicleNumber || 'RJ-14-GA-4521'}
                  </span>
                </p>
                <p className="text-slate-700">
                  ड्राइवर:{' '}
                  <span className="font-medium text-slate-900">
                    {order.deliveryStaffName || 'सोनू सैनी'}
                  </span>
                </p>
              </div>
              <div className="mt-2 text-[11px]">
                <span className="text-slate-500">स्थिति: </span>
                <span className="font-bold text-emerald-700 uppercase">{order.status}</span>
              </div>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-xs uppercase font-bold border-y border-slate-300">
                  <th className="py-2.5 px-3 w-10 text-center">क्र.</th>
                  <th className="py-2.5 px-3">विवरण / Product Description</th>
                  {isGst && <th className="py-2.5 px-2 text-center">HSN</th>}
                  <th className="py-2.5 px-2 text-center">पैकिंग</th>
                  <th className="py-2.5 px-2 text-center">बैग (Qty)</th>
                  <th className="py-2.5 px-3 text-right">दर (₹/बैग)</th>
                  <th className="py-2.5 px-3 text-right">कुल (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {order.items.map((item, index) => (
                  <tr key={index} className="hover:bg-slate-50/50">
                    <td className="py-2.5 px-3 text-center text-slate-500 font-mono">
                      {index + 1}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">
                      {item.productName}
                    </td>
                    {isGst && (
                      <td className="py-2.5 px-2 text-center text-slate-500 font-mono">1101</td>
                    )}
                    <td className="py-2.5 px-2 text-center font-medium bg-amber-50/50 text-amber-900">
                      {item.bagSize} KG
                    </td>
                    <td className="py-2.5 px-2 text-center font-bold text-slate-900">
                      {item.quantity}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      ₹{item.ratePerBag.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-900 font-mono">
                      ₹{item.totalAmount.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Summary & Calculations with Customized Dynamic QR Code */}
          <div className="mt-4 pt-3 border-t border-slate-300 grid grid-cols-1 sm:grid-cols-2 gap-6">
            {/* Left Bank Details & Payment QR Code Box */}
            <div className="text-xs space-y-3">
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 flex-1">
                    <p className="font-bold text-slate-900 uppercase text-[10px] tracking-wider mb-1 flex items-center gap-1">
                      <span>बैंक खाता विवरण (Bank Details)</span>
                    </p>
                    <p className="text-slate-700">
                      <span className="text-slate-500">बैंक: </span>
                      <strong className="text-slate-900">{settings.bankName}</strong>
                    </p>
                    <p className="text-slate-700 font-mono">
                      <span className="text-slate-500">A/C: </span>
                      <strong className="text-slate-900 font-bold">{settings.accountNumber}</strong>
                    </p>
                    <p className="text-slate-700 font-mono">
                      <span className="text-slate-500">IFSC: </span>
                      <strong className="text-slate-900 font-bold">{settings.ifscCode}</strong>
                    </p>
                    <p className="text-slate-800 font-mono pt-0.5">
                      <span className="text-slate-500">UPI ID: </span>
                      <strong className="text-purple-700 font-bold">{settings.upiId}</strong>
                    </p>
                    <p className="text-[10px] text-slate-500 font-medium pt-1">
                      खाताधारक: {settings.companyName}
                    </p>
                  </div>

                  {/* Dynamic / Customized QR Code Box */}
                  <div className="flex flex-col items-center bg-white p-2 rounded-xl border border-slate-300 shadow-xs shrink-0 w-28">
                    {activeQrSrc ? (
                      <img
                        src={activeQrSrc}
                        alt="Payment QR Code"
                        className="w-24 h-24 object-contain rounded-md"
                      />
                    ) : (
                      <div className="w-24 h-24 flex items-center justify-center bg-slate-100 rounded-md text-slate-400">
                        <QrCode className="w-8 h-8" />
                      </div>
                    )}
                    <span className="text-[9px] font-black uppercase text-slate-800 text-center mt-1 leading-tight">
                      SCAN & PAY
                    </span>
                    <span className="text-[8px] font-mono text-purple-700 font-bold text-center">
                      BHIM • GPay • UPI
                    </span>
                    {payableAmount > 0 && includeAmountInQr && qrMode === 'dynamic_upi' && (
                      <span className="text-[8px] bg-emerald-100 text-emerald-800 font-bold font-mono px-1 rounded-sm mt-0.5">
                        ₹{payableAmount.toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                </div>

                {/* Subtext under QR box */}
                <div className="mt-2.5 pt-2 border-t border-slate-200/80 flex items-center justify-between text-[10px] text-slate-500">
                  <span>ग्राहक किसी भी UPI ऐप (PhonePe, GPay, Paytm) से सीधे स्कैन कर सकते हैं।</span>
                  <button
                    type="button"
                    onClick={() => setShowQrControls(!showQrControls)}
                    className="no-print text-amber-700 hover:text-amber-800 font-bold underline cursor-pointer"
                  >
                    {qrMode === 'custom_image' ? 'कस्टम QR सक्रिय' : 'QR बदलें'}
                  </button>
                </div>
              </div>

              {order.notes && (
                <p className="text-slate-500 italic text-[11px]">* विशेष नोट: {order.notes}</p>
              )}
            </div>

            {/* Right Totals */}
            <div className="space-y-1.5 text-xs text-slate-700">
              <div className="flex justify-between py-1">
                <span>सामान सबटोटल (Subtotal):</span>
                <span className="font-mono font-semibold">₹{order.subtotal.toFixed(2)}</span>
              </div>

              {isGst && (
                <>
                  <div className="flex justify-between py-1 text-slate-600">
                    <span>CGST @ 2.5%:</span>
                    <span className="font-mono">₹{(order.taxAmount / 2).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between py-1 text-slate-600">
                    <span>SGST @ 2.5%:</span>
                    <span className="font-mono">₹{(order.taxAmount / 2).toFixed(2)}</span>
                  </div>
                </>
              )}

              {order.freightCharges > 0 && (
                <div className="flex justify-between py-1">
                  <span>ट्रांसपोर्ट भाड़ा (Freight):</span>
                  <span className="font-mono">₹{order.freightCharges.toFixed(2)}</span>
                </div>
              )}

              {order.discount > 0 && (
                <div className="flex justify-between py-1 text-emerald-700">
                  <span>व्यापारिक छूट (Discount):</span>
                  <span className="font-mono">-₹{order.discount.toFixed(2)}</span>
                </div>
              )}

              <div className="flex justify-between py-2 border-t-2 border-slate-900 text-sm font-bold text-slate-950">
                <span>कुल बिल राशि (Grand Total):</span>
                <span className="font-mono text-base text-amber-700">
                  ₹{order.totalAmount.toFixed(2)}
                </span>
              </div>

              <div className="flex justify-between py-1 text-emerald-700 font-medium">
                <span>जमा भुगतान (Paid):</span>
                <span className="font-mono">₹{order.paidAmount.toFixed(2)}</span>
              </div>

              <div
                className={`flex justify-between py-1 font-bold ${
                  order.dueAmount > 0 ? 'text-rose-600' : 'text-slate-500'
                }`}
              >
                <span>शेष बकाया राशि (Balance Due):</span>
                <span className="font-mono">₹{order.dueAmount.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* Footer Signature */}
          <div className="mt-8 pt-6 border-t border-slate-200 flex justify-between items-end text-xs text-slate-500">
            <div className="text-center w-40">
              <div className="h-10"></div>
              <p className="border-t border-slate-400 pt-1">प्राप्तकर्ता के हस्ताक्षर</p>
            </div>
            <div className="text-center w-48">
              <p className="font-semibold text-slate-800 mb-6">कृते, {settings.companyName}</p>
              <p className="border-t border-slate-400 pt-1 font-medium text-slate-700">
                अधिकृत हस्ताक्षरकर्ता
              </p>
            </div>
          </div>
        </div>

        {/* Sticky Bottom Quick Footer (Hidden in Print) */}
        <div className="bg-slate-50 border-t border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 no-print">
          <div>
            {onBackToCreateOrder && (
              <button
                type="button"
                onClick={onBackToCreateOrder}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-amber-400" />
                <span>वापस क्रिएट ऑर्डर पर जाएं</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isDownloadingPdf}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PDF डाउनलोड</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>प्रिंट करें</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
