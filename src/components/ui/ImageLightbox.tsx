import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { ChevronLeft, ChevronRight, Download, Trash2, X } from 'lucide-react';
import type { NoteAttachment } from '../../../shared/types';
import { downloadAttachment } from '../../lib/image-util';
import { ConfirmDialog, useDialog } from './overlays';
import { Button } from './primitives';
import './lightbox.css';

/** Expand the actual thumbnail into its preview. All navigation and edits
 * stay independent of the animation, even if a second action interrupts it. */
export function openImagePreview(button: HTMLButtonElement, open: () => void) {
  const image = button.querySelector('img');
  if (!image || !document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    open();
    return;
  }
  image.style.viewTransitionName = 'ledger-attachment';
  const transition = document.startViewTransition(() => {
    image.style.viewTransitionName = '';
    flushSync(open);
  });
  // A superseded transition can be skipped. Its update callback still runs.
  void transition.ready.catch(() => undefined);
}

export function ImageLightbox({
  open,
  images,
  initialIndex = 0,
  onClose,
  onDelete,
}: {
  open: boolean;
  images: NoteAttachment[];
  initialIndex?: number;
  onClose: () => void;
  onDelete?: (id: string) => void;
}) {
  const [index, setIndex] = useState(initialIndex);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const visible = open && images.length > 0;
  useDialog(visible, panel, onClose);

  useLayoutEffect(() => {
    setIndex(initialIndex);
    setConfirmDelete(false);
  }, [initialIndex, visible]);

  if (!visible) return null;
  const active = Math.max(0, Math.min(index, images.length - 1));
  const current = images[active];
  const name = current.name || 'Screenshot';
  const multiple = images.length > 1;

  function changeBy(delta: number) {
    setIndex((active + delta + images.length) % images.length);
  }

  return (
    <>
      {createPortal(
        <div
          ref={panel}
          className="image-viewer"
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          tabIndex={-1}
          onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') changeBy(-1);
            else if (e.key === 'ArrowRight') changeBy(1);
            else if (e.key === 'Delete' && onDelete) setConfirmDelete(true);
            else return;
            e.preventDefault();
          }}
        >
          <header className="elevated-glass" role="presentation">
            <span className="image-viewer-name" title={name} aria-live="polite">{name}</span>
            {multiple && <span className="num">{active + 1} / {images.length}</span>}
            <Button type="button" size="sm" variant="secondary" aria-label="Download image"
              title="Download image" onClick={() => downloadAttachment(current)}>
              <Download size={17} aria-hidden />
              <span className="hidden sm:inline">Download</span>
            </Button>
            {onDelete && (
              <Button type="button" size="sm" className="image-delete" variant="ghost"
                aria-label="Delete screenshot" title="Delete screenshot" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={17} aria-hidden />
                <span className="hidden sm:inline">Delete</span>
              </Button>
            )}
            <Button type="button" variant="ghost" size="icon" data-close
              title="Close (Esc)" aria-label="Close" onClick={onClose}>
              <X size={20} aria-hidden />
            </Button>
          </header>
          <img key={current.id} src={current.dataUrl} alt={name} />
          {multiple && (
            <nav className="elevated-glass" aria-label="Image navigation">
              <Button type="button" variant="ghost" size="icon"
                aria-label="Previous image" onClick={() => changeBy(-1)}>
                <ChevronLeft size={21} aria-hidden />
              </Button>
              {images.map((image, i) => (
                <button key={image.id} type="button" className="image-viewer-thumb"
                  aria-current={i === active || undefined} aria-label={`Show image ${i + 1}`}
                  onClick={() => setIndex(i)}>
                  <img src={image.dataUrl} alt="" />
                </button>
              ))}
              <Button type="button" variant="ghost" size="icon"
                aria-label="Next image" onClick={() => changeBy(1)}>
                <ChevronRight size={21} aria-hidden />
              </Button>
            </nav>
          )}
        </div>,
        document.body,
      )}
      {onDelete && (
        <ConfirmDialog
          open={confirmDelete}
          title="Remove screenshot?"
          description={name}
          confirmLabel="Remove"
          destructive
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => {
            setConfirmDelete(false);
            onDelete(current.id);
            if (!multiple) onClose();
            else setIndex(Math.min(active, images.length - 2));
          }}
        />
      )}
    </>
  );
}
