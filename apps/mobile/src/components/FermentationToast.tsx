import { useEffect } from 'react';

export default function FermentationToast({ onDismiss }: { onDismiss: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, 2000);
    return () => clearTimeout(timer);
  }, [onDismiss]);
  return <p className="fermentation-toast" role="status" aria-live="polite" aria-atomic="true">已加入发酵</p>;
}
