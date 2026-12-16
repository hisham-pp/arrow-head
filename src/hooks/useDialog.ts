import { useEffect, useRef } from 'react';

interface UseDialogOptions {
  isOpen: boolean;
  onClose: () => void;
  closeOnBackdrop?: boolean;
}

/**
 * Synchronizes a native `<dialog>` element with React open state via `showModal()`
 * and handles cross-browser light-dismiss fallback when `closedBy` is unsupported.
 */
export function useDialog({
  isOpen,
  onClose,
  closeOnBackdrop = true,
}: UseDialogOptions) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };

    dialog.addEventListener('close', handleClose);

    // Fallback light-dismiss for browsers lacking `closedby="any"` (e.g. Safari).
    const supportsClosedBy = 'closedBy' in HTMLDialogElement.prototype;
    let cleanupBackdrop: (() => void) | undefined;

    if (closeOnBackdrop && !supportsClosedBy) {
      const isOutsideDialog = (e: PointerEvent): boolean => {
        const r = dialog.getBoundingClientRect();
        return (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        );
      };

      let pressedOutside = false;
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutsideDialog(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutsideDialog(e)) {
          dialog.close();
        }
        pressedOutside = false;
      };

      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupBackdrop = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupBackdrop?.();
    };
  }, [onClose, closeOnBackdrop]);

  return dialogRef;
}
