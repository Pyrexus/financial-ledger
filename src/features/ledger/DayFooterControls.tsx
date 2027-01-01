import { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Check, FileText, ImagePlus, Pencil, Plus } from 'lucide-react';
import type { LocalLedgerDay, NoteAttachment } from '../../../shared/types';
import { Button, Input, Label } from '../../components/ui/primitives';
import { IconChip } from '../../components/ui/shell-primitives';
import { ImageLightbox, openImagePreview } from '../../components/ui/ImageLightbox';
import './day-tools.css';

interface DayFooterControlsProps {
  day: LocalLedgerDay | null;
  readOnly?: boolean;
  issuedUsdt?: number;
  onUpdateUsdtRate: (rate: number) => void;
  onUpdateUsdtPurchased: (purchased: number) => void;
  onOpenDayNote: () => void;
}

const formatUsdt = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function DayFooterControls({
  day,
  readOnly = false,
  issuedUsdt = 0,
  onUpdateUsdtRate,
  onUpdateUsdtPurchased,
  onOpenDayNote,
}: DayFooterControlsProps) {
  const currentRate = day?.usdtRate ?? 0;
  const currentPurchased = day?.usdtPurchased ?? 0;
  const [rateInput, setRateInput] = useState(String(currentRate));
  const [purchasedInput, setPurchasedInput] = useState(String(currentPurchased));
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const savedTimer = useRef<number>();

  useEffect(() => { setRateInput(String(currentRate)); }, [currentRate, day?.id]);
  useEffect(() => { setPurchasedInput(String(currentPurchased)); }, [currentPurchased, day?.id]);
  useEffect(() => {
    setSavedSuccess(false);
    setPreviewIndex(null);
    return () => window.clearTimeout(savedTimer.current);
  }, [day?.id]);

  function commit(input: string, current: number, setInput: (next: string) => void,
    onUpdate: (value: number) => void) {
    const parsed = input.trim() === '' ? 0 : Number(input.trim());
    const safe = isNaN(parsed) || parsed < 0 ? 0 : parsed;
    setInput(String(safe));
    if (safe === current) return;
    onUpdate(safe);
    window.clearTimeout(savedTimer.current);
    setSavedSuccess(true);
    savedTimer.current = window.setTimeout(() => setSavedSuccess(false), 2000);
  }

  const hasDayNote = Boolean(day?.note?.trim());
  const attachments: NoteAttachment[] = day?.attachments ?? [];
  const hasContent = hasDayNote || attachments.length > 0;
  const numPurchased = Number(purchasedInput) || 0;
  const issued = Number(issuedUsdt) || 0;
  const remaining = Math.round((numPurchased - issued) * 100) / 100;
  const balance = remaining > 0 ? 'Surplus' : remaining < 0 ? 'Deficit' : 'Balanced';

  return (
    <div className="ledger-day-tools no-print">
      <section className="card ledger-usdt" aria-labelledby="ledger-reconciliation-heading">
        <header>
          <h2 id="ledger-reconciliation-heading">
            <IconChip size="sm"><ArrowLeftRight size={17} /></IconChip>
            USDT reconciliation
          </h2>
          <div role="status">
            {savedSuccess && <span className="ledger-saved"><Check size={15} aria-hidden />Saved</span>}
          </div>
        </header>
        <div className="ledger-rates"
          data-wide={Math.max(String(currentRate).length, String(currentPurchased).length) > 8 || undefined}>
          <div>
            <Label htmlFor="day-usdt-rate">USDT rate</Label>
            <div className="ledger-rate">
              <span aria-hidden>₹</span>
              <Input id="day-usdt-rate" className="num" type="number" step="any" min="0"
                inputMode="decimal" aria-label="Today's USDT rate" disabled={readOnly}
                value={rateInput} onChange={(e) => setRateInput(e.target.value)}
                onBlur={() => commit(rateInput, currentRate, setRateInput, onUpdateUsdtRate)}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
            </div>
          </div>
          <div>
            <Label htmlFor="day-usdt-purchased">USDT purchased</Label>
            <div className="ledger-rate">
              <span aria-hidden>$</span>
              <Input id="day-usdt-purchased" className="num" type="number" step="any" min="0"
                inputMode="decimal" aria-label="USDT purchased today" disabled={readOnly}
                value={purchasedInput} onChange={(e) => setPurchasedInput(e.target.value)}
                onBlur={() => commit(purchasedInput, currentPurchased, setPurchasedInput, onUpdateUsdtPurchased)}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
            </div>
          </div>
        </div>
        <dl className="ledger-reconciliation">
          <div>
            <dt>Issued to customers</dt>
            <dd className="num">{formatUsdt.format(issued)} <small>USDT</small></dd>
          </div>
          <div aria-live="polite" aria-atomic="true">
            <dt>{balance}</dt>
            <dd className="num" data-balance={balance.toLowerCase()}>
              {remaining > 0 && '+'}{formatUsdt.format(remaining || 0)} <small>USDT</small>
            </dd>
          </div>
        </dl>
      </section>

      <section className="card" aria-labelledby="ledger-day-note-heading">
        <header>
          <h2 id="ledger-day-note-heading">
            <IconChip size="sm"><FileText size={17} /></IconChip>
            Day note
          </h2>
          <Button type="button" size="sm" variant={hasContent ? 'secondary' : 'subtle'}
            aria-haspopup="dialog" onClick={onOpenDayNote}>
            {hasContent ? <Pencil size={14} aria-hidden /> : <Plus size={15} aria-hidden />}
            {hasContent ? 'Edit day note' : 'Add day note'}
          </Button>
        </header>
        <button type="button" className="ledger-day-copy" data-empty={!hasDayNote || undefined}
          aria-haspopup="dialog" onClick={onOpenDayNote}>
          {hasDayNote ? <span>{day?.note}</span> : (
            <>
              <ImagePlus size={21} aria-hidden />
              <span>Add closing details or attach a receipt.</span>
            </>
          )}
        </button>
        {attachments.length > 0 && (
          <div className="ledger-day-images">
            <span>{attachments.length} {attachments.length === 1 ? 'image' : 'images'}</span>
            <div className="ledger-gallery">
              {attachments.map((image, index) => (
                <button key={image.id} type="button" className="ledger-image" aria-haspopup="dialog"
                  aria-label={`Preview ${image.name || 'image ' + (index + 1)}`}
                  onClick={(e) => openImagePreview(e.currentTarget, () => setPreviewIndex(index))}>
                  <img src={image.dataUrl} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          </div>
        )}
        <ImageLightbox open={previewIndex !== null} images={attachments}
          initialIndex={previewIndex ?? 0} onClose={() => setPreviewIndex(null)} />
      </section>
    </div>
  );
}
