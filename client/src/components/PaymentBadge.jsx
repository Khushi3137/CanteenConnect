import React from 'react';
import { Banknote, CheckCircle2, Clock } from 'lucide-react';

const paymentConfig = {
  Pending: {
    bg: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: Clock,
    label: 'Pending',
  },
  Paid: {
    bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: CheckCircle2,
    label: 'Paid',
  },
};

const PaymentBadge = ({ status = 'Pending', showPrefix = false, size = 'md' }) => {
  const config = paymentConfig[status] || {
    bg: 'bg-slate-100 text-slate-600 border-slate-200',
    icon: Banknote,
    label: status || 'Pending',
  };

  const Icon = config.icon;
  const sizeClasses =
    size === 'sm' ? 'px-2 py-0.5 text-xs font-semibold' : 'px-3 py-1 text-sm font-medium';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border ${config.bg} ${sizeClasses}`}
    >
      <Icon className={size === 'sm' ? 'w-3 h-3' : 'w-4 h-4'} />
      <span>{showPrefix ? `Payment: ${config.label}` : config.label}</span>
    </span>
  );
};

export default PaymentBadge;
