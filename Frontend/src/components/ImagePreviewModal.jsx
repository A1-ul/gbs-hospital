import React, { useState, useEffect, useCallback } from 'react';
import { X, ZoomIn, ZoomOut, RotateCw, RefreshCw, Download, ExternalLink, Image as ImageIcon } from 'lucide-react';

/**
 * GBS HOSPITAL MANAGEMENT SYSTEM
 * Global Click-to-Preview Image Lightbox Modal (Folder 9 Requirement)
 *
 * Allows any meaningful system image (hospital banners, logos, portraits,
 * radiology/dental/eye imaging thumbnails, ID crests, documents) to open in
 * a high-contrast zoomable preview modal on click, without blocking interactive
 * dashboard cards or buttons. Zero hover tooltip attributes or native dialogs.
 */
export default function ImagePreviewModal() {
  const [preview, setPreview] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  const closePreview = useCallback(() => {
    setPreview(null);
    setZoom(1);
    setRotation(0);
  }, []);

  const openImage = useCallback((imgEl) => {
    if (!imgEl || !imgEl.src) return;
    setPreview({
      src: imgEl.currentSrc || imgEl.src,
      alt: (imgEl.getAttribute('alt') || 'GBS Hospital Image Preview').trim(),
      naturalWidth: imgEl.naturalWidth || 0,
      naturalHeight: imgEl.naturalHeight || 0
    });
    setZoom(1);
    setRotation(0);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;

    // Expose programmatic helper for cards & gallery thumbnails
    window.gbsOpenImagePreview = (src, alt = 'Image Preview') => {
      if (!src) return;
      setPreview({ src, alt, naturalWidth: 0, naturalHeight: 0 });
      setZoom(1);
      setRotation(0);
    };

    const handleDocumentClick = (event) => {
      const target = event.target;
      if (!target || target.tagName !== 'IMG') return;
      if (target.closest?.('[data-image-preview-modal="true"]')) return;
      if (target.getAttribute('data-no-preview') === 'true' || target.closest?.('[data-no-preview="true"]')) {
        return;
      }
      // Do not hijack button clicks if an icon/avatar sits inside an action control unless explicitly marked previewable
      const insideButtonOrLink = target.closest?.('button, a');
      if (insideButtonOrLink && target.getAttribute('data-previewable') !== 'true') {
        return;
      }
      const rect = target.getBoundingClientRect ? target.getBoundingClientRect() : { width: 100, height: 100 };
      if (rect.width > 0 && rect.height > 0 && rect.width <= 22 && rect.height <= 22 && target.getAttribute('data-previewable') !== 'true') {
        return;
      }
      event.stopPropagation();
      openImage(target);
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        closePreview();
      } else if (event.key === '+' || event.key === '=') {
        setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))));
      } else if (event.key === '-') {
        setZoom((z) => Math.max(0.25, Number((z - 0.25).toFixed(2))));
      }
    };

    document.addEventListener('click', handleDocumentClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('click', handleDocumentClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [closePreview, openImage]);

  if (!preview) return null;

  return (
    <div
      data-image-preview-modal="true"
      role="dialog"
      aria-modal="true"
      aria-label={preview.alt || 'Full Image Preview'}
      onClick={closePreview}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(5, 11, 22, 0.92)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '16px'
      }}
    >
      {/* Top Toolbar */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '1120px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
          padding: '10px 16px',
          borderRadius: '10px',
          background: 'rgba(9, 24, 48, 0.95)',
          border: '1px solid rgba(194, 155, 79, 0.5)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#E7CF88', fontWeight: 700, fontSize: '0.88rem' }}>
          <ImageIcon size={18} />
          <span>{preview.alt || 'GBS System Image Preview'}</span>
          {preview.naturalWidth > 0 && (
            <span style={{ fontSize: '0.74rem', color: '#BAA479', fontFamily: 'var(--font-mono)' }}>
              ({preview.naturalWidth} x {preview.naturalHeight}px)
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.25).toFixed(2))))}
            className="btn-outline-gold"
            style={{ padding: '6px 10px', fontSize: '0.78rem' }}
          >
            <ZoomOut size={14} /> Zoom Out
          </button>
          <span style={{ fontSize: '0.76rem', color: '#F7F5EF', fontWeight: 700, minWidth: '48px', textAlign: 'center' }}>
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
            className="btn-outline-gold"
            style={{ padding: '6px 10px', fontSize: '0.78rem' }}
          >
            <ZoomIn size={14} /> Zoom In
          </button>
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="btn-outline-gold"
            style={{ padding: '6px 10px', fontSize: '0.78rem' }}
          >
            <RotateCw size={14} /> Rotate
          </button>
          <button
            type="button"
            onClick={() => { setZoom(1); setRotation(0); }}
            className="btn-outline-gold"
            style={{ padding: '6px 10px', fontSize: '0.78rem' }}
          >
            <RefreshCw size={14} /> Reset
          </button>
          <a
            href={preview.src}
            download
            target="_blank"
            rel="noopener noreferrer"
            className="btn-outline-gold"
            style={{ padding: '6px 10px', fontSize: '0.78rem', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
          >
            <Download size={14} /> Save
          </a>
          <a
            href={preview.src}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-outline-gold"
            style={{ padding: '6px 10px', fontSize: '0.78rem', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
          >
            <ExternalLink size={14} /> Open
          </a>
          <button
            type="button"
            onClick={closePreview}
            aria-label="Close image preview"
            className="btn-gold"
            style={{ padding: '6px 14px', fontSize: '0.8rem', fontWeight: 800 }}
          >
            <X size={15} /> Close
          </button>
        </div>
      </div>

      {/* Main Preview Canvas */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          flex: 1,
          width: '100%',
          maxWidth: '1120px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'auto',
          WebkitOverflowScrolling: 'touch',
          padding: '16px'
        }}
      >
        <img
          src={preview.src}
          alt={preview.alt}
          data-no-preview="true"
          style={{
            maxWidth: zoom === 1 ? '100%' : 'none',
            maxHeight: zoom === 1 ? '76vh' : 'none',
            objectFit: 'contain',
            borderRadius: '10px',
            border: '2px solid rgba(194, 155, 79, 0.55)',
            boxShadow: '0 20px 56px rgba(0, 0, 0, 0.72)',
            transform: `scale(${zoom}) rotate(${rotation}deg)`,
            transformOrigin: 'center center',
            transition: 'transform 0.16s ease'
          }}
        />
      </div>

      {/* Footer Hint */}
      <div style={{ fontSize: '0.74rem', color: '#BAA479', textAlign: 'center' }}>
        Click anywhere outside the image or press Escape to close • Use + / - keys to zoom
      </div>
    </div>
  );
}
