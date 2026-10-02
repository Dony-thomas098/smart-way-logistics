/**
 * Stepper Progress Bar matching target booking wizard design
 * @param {number} currentStep - 1-based index (1 to totalSteps)
 * @param {number} totalSteps - default 4
 * @param {string[]} stepLabels - labels for each step
 * @param {number} maxReachedStep - highest step reached so far
 * @param {function} onStepClick - click handler to jump to a reached step
 */
export default function Stepper({
  currentStep = 1,
  totalSteps = 4,
  stepLabels = ['Route', 'Parties', 'Parcel', 'Review'],
  maxReachedStep = 1,
  onStepClick,
}) {
  return (
    <div className="w-full">
      {/* Segmented bar */}
      <div className="flex gap-2">
        {Array.from({ length: totalSteps }).map((_, idx) => {
          const stepNum = idx + 1;
          const isComplete = stepNum < currentStep;
          const isCurrent = stepNum === currentStep;
          const isClickable = stepNum <= maxReachedStep && onStepClick;

          return (
            <div
              key={stepNum}
              onClick={() => isClickable && onStepClick(stepNum)}
              className={`flex-1 h-1.5 rounded-full overflow-hidden transition-all duration-200 ${
                isClickable ? 'cursor-pointer hover:opacity-80' : ''
              } ${
                isCurrent
                  ? 'bg-[#1E2A42]'
                  : isComplete
                  ? 'bg-[#1E2A42]'
                  : 'bg-[#1E2A42]/50'
              }`}
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isCurrent
                    ? 'w-full bg-[#22D3EE] shadow-[0_0_8px_rgba(34,211,238,0.6)]'
                    : isComplete
                    ? 'w-full bg-[#22D3EE]'
                    : 'w-0'
                }`}
              />
            </div>
          );
        })}
      </div>

      {/* Step labels */}
      <div className="grid grid-cols-4 mt-2">
        {stepLabels.map((label, idx) => {
          const stepNum = idx + 1;
          const isCurrent = stepNum === currentStep;
          const isPassed = stepNum < currentStep;

          return (
            <span
              key={label}
              className={`text-[10px] font-bold tracking-wider uppercase transition-colors ${
                idx === 0 ? 'text-left' : idx === stepLabels.length - 1 ? 'text-right' : 'text-center'
              } ${
                isCurrent
                  ? 'text-[#22D3EE]'
                  : isPassed
                  ? 'text-[#8A99B3]'
                  : 'text-[#5C6B87]'
              }`}
            >
              {label}
            </span>
          );
        })}
      </div>
    </div>
  );
}
