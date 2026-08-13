import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [message, setMessage] = useState('');
  const [visible, setVisible] = useState(false);
  const timerRef = useRef(null);

  const showToast = useCallback((msg, duration = 2600) => {
    clearTimeout(timerRef.current);
    setMessage(msg);
    setVisible(true);
    timerRef.current = setTimeout(() => setVisible(false), duration);
  }, []);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      {/* aria-live so the message reaches a screen reader — it's the only
          feedback several actions give. Dismissable because a long message can
          sit over the bottom-right of the page for a couple of seconds. */}
      <div className={`toast${visible ? ' show' : ''}`} role="status" aria-live="polite">
        <span>{message}</span>
        {visible && (
          <button
            type="button"
            className="toast-close"
            aria-label="Dismiss notification"
            onClick={() => {
              clearTimeout(timerRef.current);
              setVisible(false);
            }}
          >
            <X size={13} />
          </button>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
