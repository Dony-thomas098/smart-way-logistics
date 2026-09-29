export default function Card({ children, className = '', onClick, tap = false }) {
  return (
    <div
      onClick={onClick}
      className={`bg-[#141B2E] border border-[#1E2A42] rounded-2xl p-4 transition-all duration-200 ${
        tap || onClick ? 'cursor-pointer hover:border-[#22D3EE]/40 hover:bg-[#141B2E]/90 active:scale-[0.99]' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}
