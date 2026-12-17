import React from 'react';
import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ label = 'Loading...', fullHeight = false }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-3 ${fullHeight ? 'min-h-[60vh]' : 'py-12'}`}>
      <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
      <p className="text-sm text-slate-500 font-medium">{label}</p>
    </div>
  );
}
