import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Check, ImagePlus, LoaderCircle, Maximize2, Paperclip } from 'lucide-react';
import { LIMITS } from '../../../shared/constants';
import type { LocalTransaction, NoteAttachment } from '../../../shared/types';
import { Button, Textarea } from '../../components/ui/primitives';
import { ConfirmDialog, Modal } from '../../components/ui/overlays';
import { ImageLightbox, openImagePreview } from '../../components/ui/ImageLightbox';
import { MAX_ATTACHMENTS, MAX_ATTACHMENT_BYTES, processImageFile } from '../../lib/image-util';
import './day-tools.css';

export interface NoteSheetProps {
  row?: LocalTransaction | null;
  open?: boolean;
  title?: string;
  description?: string;
  placeholder?: string;
  initialNote?: string | null;
  initialAttachments?: NoteAttachment[];
  onClose: () => void;
  onSave: (note: string | null, attachments: NoteAttachment[]) => void;
  onAutoSave?: (note: string | null, attachments: NoteAttachment[]) => void;
}

export function NoteSheet(props: NoteSheetProps) {
  const isOpen = props.row !== undefined ? Boolean(props.row) : Boolean(props.open);
  // A draft belongs to one editing session. Live ledger refreshes must not reset the cursor or draft.
  return isOpen ? <NoteEditor key={props.row?.id ?? props.title} {...props} /> : null;
}

function NoteEditor({
  row, title, description, placeholder, initialNote, initialAttachments, onClose, onSave, onAutoSave,
}: NoteSheetProps) {
  const [draft, setDraft] = useState({
    text: (row ? row.note : initialNote) ?? '',
    images: (row ? row.attachments : initialAttachments) ?? [],
  });
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<NoteAttachment | null>(null);
  const [processing, setProcessing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  const id = useId();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const debounce = useRef<number>();
  const latest = useRef(draft);
  const lastSaved = useRef(draft);
  const closeAfterUpload = useRef(false);

  // Browser history can unmount a dialog during the debounce window.
  // The callback must still belong to the original row or day.
  const autoSave = useRef(onAutoSave);
  useLayoutEffect(() => { autoSave.current = onAutoSave; });
  useEffect(() => savePending, []);

  function savePending() {
    window.clearTimeout(debounce.current);
    if (!autoSave.current) return;
    const { text, images } = latest.current;
    if (text.trim() !== lastSaved.current.text.trim() || images !== lastSaved.current.images) {
      autoSave.current(text.trim() || null, images);
      lastSaved.current = latest.current;
    }
  }

  function flushAutoSave() {
    savePending();
    setSyncStatus('saved');
  }

  // Every change replaces the draft. Flushing an image edit cancels stale text-only callbacks.
  function update(next: typeof draft, immediate = false) {
    latest.current = next;
    setDraft(next);
    if (!onAutoSave) return;
    window.clearTimeout(debounce.current);
    if (immediate) flushAutoSave();
    else {
      setSyncStatus('saving');
      debounce.current = window.setTimeout(flushAutoSave, 750);
    }
  }

  function close() {
    if (processing) {
      closeAfterUpload.current = true;
      return;
    }
    flushAutoSave();
    onClose();
  }

  function save() {
    if (processing) return;
    window.clearTimeout(debounce.current);
    lastSaved.current = draft;
    onSave(draft.text.trim() || null, draft.images);
  }

  async function attach(files: FileList | null) {
    if (!files?.length || processing) return;
    const available = MAX_ATTACHMENTS - draft.images.length;
    const selected = Array.from(files).slice(0, available);
    let error = files.length > available ? `Each note can hold up to ${MAX_ATTACHMENTS} images.` : null;
    const processed: NoteAttachment[] = [];
    setProcessing(true);
    setUploadError(null);
    for (const file of selected) {
      try {
        processed.push(await processImageFile(file));
      } catch (err) {
        error = err instanceof Error ? err.message : 'Could not process the image.';
      }
    }
    if (processed.length) {
      const { text, images } = latest.current;
      update({ text, images: [...images, ...processed] }, true);
    }
    if (fileInput.current) fileInput.current.value = '';
    setProcessing(false);
    setUploadError(error);
    if (closeAfterUpload.current && !error) {
      flushAutoSave();
      onClose();
    }
    closeAfterUpload.current = false;
  }

  function restoreEditorFocus() {
    // A deletion can remove the thumbnail that had focus before the dialog opened.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) textarea.current?.focus();
    });
  }

  function remove(id: string) {
    update({ ...draft, images: draft.images.filter((image) => image.id !== id) }, true);
    setPendingDelete(null);
    setUploadError(null);
    restoreEditorFocus();
  }

  const modalTitle = title ?? (row?.customerNameSnapshot ? `Note · ${row.customerNameSnapshot}` : 'Transaction note');
  const remaining = LIMITS.noteMax - draft.text.length;
  const count = draft.images.length;

  return (
    <>
      <Modal
        open
        onClose={close}
        title={modalTitle}
        description={description ?? (row ? `Row ${row.srNumber}` : undefined)}
        footer={
          <>
            {(draft.text.length > 0 || count > 0) && (
              <Button variant="ghost" className="note-clear" disabled={processing}
                onClick={() => {
                  update({ text: '', images: [] }, true);
                  setUploadError(null);
                  textarea.current?.focus();
                }}>
                Clear all
              </Button>
            )}
            <Button variant="ghost" onClick={close} data-close>Close</Button>
            <Button variant="primary" onClick={save} disabled={processing}>Save note</Button>
          </>
        }
      >
        <div className="note-editor" data-drag={dragging || undefined}
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes('Files')) return;
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(e) => {
            if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setDragging(false);
          }}
          onDrop={(e) => {
            setDragging(false);
            if (!e.dataTransfer.files.length) return;
            e.preventDefault();
            void attach(e.dataTransfer.files);
          }}
          onPaste={(e) => {
            if (e.clipboardData.files.length) {
              e.preventDefault();
              void attach(e.clipboardData.files);
            }
          }}>
          <div>
            <div className="note-editor-row">
              <label htmlFor={id}>Note</label>
              {onAutoSave && (
                <span role="status" data-saved={syncStatus === 'saved' || undefined}>
                  {syncStatus === 'idle' && 'Autosave on'}
                  {syncStatus === 'saving' && <><LoaderCircle size={14} className="animate-spin-slow" aria-hidden />Saving…</>}
                  {syncStatus === 'saved' && <><Check size={15} aria-hidden />Auto-saved</>}
                </span>
              )}
            </div>
            <Textarea id={id} ref={textarea} rows={5} value={draft.text} maxLength={LIMITS.noteMax}
              onChange={(e) => update({ ...draft, text: e.target.value })}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  save();
                }
              }}
              placeholder={placeholder ?? 'Add a reminder or transaction details…'}
              aria-label="Note text" aria-describedby={id + '-count'} />
            <p className="note-count tabular-nums" id={id + '-count'} data-short={remaining < 50 || undefined}>
              {remaining} character{remaining === 1 ? '' : 's'} left
            </p>
          </div>
          <section aria-label="Note attachments">
            <div className="note-editor-row">
              <h3>Attachments <span className="num">{count} / {MAX_ATTACHMENTS}</span></h3>
              {count > 0 && (
                <Button size="sm" disabled={count >= MAX_ATTACHMENTS} loading={processing}
                  onClick={() => fileInput.current?.click()}>
                  {!processing && <Paperclip size={15} aria-hidden />}Attach image
                </Button>
              )}
            </div>
            <input ref={fileInput} type="file" accept="image/*" multiple hidden
              onChange={(e) => void attach(e.target.files)} />
            {count > 0 ? (
              <>
                <div className="ledger-gallery">
                  {draft.images.map((image, i) => (
                    <Thumbnail key={image.id} image={image} index={i} disabled={processing}
                      onOpen={() => setLightboxIndex(i)} onRemove={() => setPendingDelete(image)} />
                  ))}
                </div>
                <p>Open to preview. Hold or press Delete to remove.</p>
              </>
            ) : (
              <button type="button" className="note-upload"
                disabled={processing} aria-busy={processing} onClick={() => fileInput.current?.click()}>
                {processing ? <LoaderCircle size={22} aria-hidden className="animate-spin-slow" />
                  : <ImagePlus size={22} aria-hidden />}
                {processing ? 'Preparing images…' : 'Attach image'}
                <span>Choose, drop or paste images up to {MAX_ATTACHMENT_BYTES / 1024 ** 2} MB each.</span>
              </button>
            )}
            {uploadError && <p role="alert">{uploadError}</p>}
          </section>
        </div>
      </Modal>

      <ConfirmDialog open={!!pendingDelete} onClose={() => setPendingDelete(null)}
        title="Remove screenshot?" description={pendingDelete?.name} destructive confirmLabel="Remove"
        onConfirm={() => { if (pendingDelete) remove(pendingDelete.id); }} />

      <ImageLightbox open={lightboxIndex !== null} images={draft.images}
        initialIndex={lightboxIndex ?? 0} onDelete={remove}
        onClose={() => { setLightboxIndex(null); restoreEditorFocus(); }} />
    </>
  );
}

function Thumbnail({ image, index, disabled, onOpen, onRemove }: {
  image: NoteAttachment;
  index: number;
  disabled: boolean;
  onOpen: () => void;
  onRemove: () => void;
}) {
  const timer = useRef<number>();
  const held = useRef(false);
  const cancel = () => window.clearTimeout(timer.current);
  useEffect(() => cancel, []);

  return (
    <button type="button" className="ledger-image" disabled={disabled} aria-haspopup="dialog"
      aria-label={`Preview ${image.name || 'image ' + (index + 1)}`} aria-keyshortcuts="Delete"
      onClick={(e) => { if (!held.current || e.detail === 0) openImagePreview(e.currentTarget, onOpen); }}
      onKeyDown={(e) => { if (e.key === 'Delete') onRemove(); }}
      onPointerDown={(e) => {
        if (e.button !== 0 || disabled) return;
        held.current = false;
        timer.current = window.setTimeout(() => {
          held.current = true;
          navigator.vibrate?.(50);
          onRemove();
        }, 500);
      }}
      onPointerLeave={cancel} onPointerUp={cancel} onPointerCancel={cancel}
      onContextMenu={(e) => { e.preventDefault(); cancel(); if (!disabled) onRemove(); }}>
      <img src={image.dataUrl} alt="" draggable={false} />
      <span aria-hidden><Maximize2 size={20} /></span>
    </button>
  );
}
