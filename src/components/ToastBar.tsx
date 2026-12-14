import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, AlertTriangle, X } from "lucide-react";

export interface ToastMessage {
  id: number;
  text: string;
  tone: "success" | "warning" | "error";
}

interface ToastBarProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function ToastBar({ toast, onDismiss }: ToastBarProps) {
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id}
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.98 }}
          transition={{ duration: 0.16 }}
          className="fixed bottom-5 right-5 z-50 max-w-md"
        >
          <div
            className="flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-lg text-xs font-medium"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-strong)",
              color: "var(--text-primary)",
            }}
          >
            {toast.tone === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: "var(--ok)" }} />
            ) : (
              <AlertTriangle
                className="w-4 h-4 shrink-0"
                style={{
                  color: toast.tone === "warning" ? "var(--warn)" : "var(--danger)",
                }}
              />
            )}
            <span className="leading-snug">{toast.text}</span>
            <button
              onClick={onDismiss}
              className="ml-1 opacity-60 hover:opacity-100 transition cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
