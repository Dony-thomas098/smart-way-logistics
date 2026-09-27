import { useRef, useEffect } from 'react';

export default function AutoResizingTextarea({
  value = '',
  onChange,
  className = '',
  minRows = 2,
  minHeight = 64,
  ...props
}) {
  const textareaRef = useRef(null);

  const adjustHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const newHeight = Math.max(minHeight, el.scrollHeight);
    el.style.height = `${newHeight}px`;
  };

  useEffect(() => {
    adjustHeight();
  }, [value]);

  useEffect(() => {
    window.addEventListener('resize', adjustHeight);
    return () => window.removeEventListener('resize', adjustHeight);
  }, []);

  return (
    <textarea
      ref={textareaRef}
      value={value}
      onChange={(e) => {
        adjustHeight();
        if (onChange) onChange(e);
      }}
      rows={minRows}
      className={`overflow-hidden resize-none transition-[height] duration-100 ease-out ${className}`}
      {...props}
    />
  );
}
