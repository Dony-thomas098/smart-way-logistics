export default function Field({
  label,
  error,
  required = false,
  hint,
  children,
  className = '',
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-bold text-[#8A99B3] uppercase tracking-wider">
            {label}
            {required && <span className="text-[#22D3EE] ml-1">*</span>}
          </label>
          {hint && <span className="text-[10px] text-[#5C6B87]">{hint}</span>}
        </div>
      )}
      {children}
      {error && <p className="text-xs text-[#F87171] font-medium mt-0.5">{error}</p>}
    </div>
  );
}
