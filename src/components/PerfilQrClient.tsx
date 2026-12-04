'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { QrCodeBox } from '@/components/QrCodeBox';
import {
  Check,
  Crop,
  ImagePlus,
  Loader2,
  Maximize2,
  Move,
  RotateCcw,
  RotateCw,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

const EDITOR_VIEWPORT = 272;
const EXPORT_SIZE = 512;

interface CropState {
  zoom: number;
  offsetX: number;
  offsetY: number;
  rotation: number; // 0 | 90 | 180 | 270
}

const DEFAULT_CROP: CropState = {
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  rotation: 0,
};

function computeBaseDimensions(
  naturalW: number,
  naturalH: number,
  rotation: number,
  viewport: number
) {
  const isRotated = rotation % 180 !== 0;
  const effW = isRotated ? naturalH : naturalW;
  const effH = isRotated ? naturalW : naturalH;
  // Cover-fit: el lado menor cubre exactamente el viewport cuadrado
  const scale = viewport / Math.max(1, Math.min(effW, effH));
  return {
    baseScale: scale,
    drawW: naturalW * scale,
    drawH: naturalH * scale,
    effW: effW * scale,
    effH: effH * scale,
  };
}

function clampOffsets(
  offsetX: number,
  offsetY: number,
  zoom: number,
  naturalW: number,
  naturalH: number,
  rotation: number,
  viewport: number
) {
  const { effW, effH } = computeBaseDimensions(naturalW, naturalH, rotation, viewport);
  const maxX = Math.max(0, (effW * zoom - viewport) / 2);
  const maxY = Math.max(0, (effH * zoom - viewport) / 2);
  return {
    offsetX: Math.max(-maxX, Math.min(maxX, offsetX)),
    offsetY: Math.max(-maxY, Math.min(maxY, offsetY)),
  };
}

async function renderCroppedBlob(
  img: HTMLImageElement,
  crop: CropState,
  viewport: number,
  outSize: number
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo inicializar el editor de imagen');

  const ratio = outSize / viewport;
  const { drawW, drawH } = computeBaseDimensions(
    img.naturalWidth,
    img.naturalHeight,
    crop.rotation,
    viewport
  );

  ctx.fillStyle = '#020804';
  ctx.fillRect(0, 0, outSize, outSize);

  ctx.save();
  ctx.translate(outSize / 2 + crop.offsetX * ratio, outSize / 2 + crop.offsetY * ratio);
  ctx.rotate((crop.rotation * Math.PI) / 180);
  ctx.scale(crop.zoom, crop.zoom);
  ctx.drawImage(
    img,
    (-drawW * ratio) / 2,
    (-drawH * ratio) / 2,
    drawW * ratio,
    drawH * ratio
  );
  ctx.restore();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('No se pudo exportar la foto recortada'));
        else resolve(blob);
      },
      'image/jpeg',
      0.88
    );
  });
}

export function PerfilQrClient({
  authUserId,
  miembroId,
  qrToken,
  folio,
  estadoAcceso,
  estadoPago,
  initialQrBgUrl,
}: {
  authUserId: string;
  miembroId: string;
  qrToken: string;
  folio: string;
  estadoAcceso: string;
  estadoPago: string;
  initialQrBgUrl: string | null;
}) {
  const supabase = createClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImgRef = useRef<HTMLImageElement | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);

  const [bgUrl, setBgUrl] = useState<string | null>(initialQrBgUrl);
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Estado del editor interactivo (mover / agrandar / rotar / recortar)
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorSrc, setEditorSrc] = useState<string | null>(null);
  const [editorIsBlob, setEditorIsBlob] = useState(false);
  const [editorReady, setEditorReady] = useState(false);
  const [showQrGuide, setShowQrGuide] = useState(true);
  const [crop, setCrop] = useState<CropState>(DEFAULT_CROP);

  const closeEditor = useCallback(() => {
    setEditorOpen(false);
    setEditorReady(false);
    loadedImgRef.current = null;
    activePointersRef.current.clear();
    dragStartRef.current = null;
    pinchStartRef.current = null;
    if (editorIsBlob && editorSrc) {
      URL.revokeObjectURL(editorSrc);
    }
    setEditorSrc(null);
    setEditorIsBlob(false);
  }, [editorIsBlob, editorSrc]);

  // Carga imagen en memoria cuando se abre el editor
  useEffect(() => {
    if (!editorOpen || !editorSrc) return;
    let cancelled = false;
    setEditorReady(false);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      loadedImgRef.current = img;
      setCrop(DEFAULT_CROP);
      setEditorReady(true);
    };
    img.onerror = () => {
      if (cancelled) return;
      setErrorMsg('No se pudo cargar la imagen para editar.');
      setEditorOpen(false);
    };
    img.src = editorSrc;

    return () => {
      cancelled = true;
    };
  }, [editorOpen, editorSrc]);

  // Dibuja la vista previa en vivo dentro del canvas cuadrado del editor
  useEffect(() => {
    if (!editorOpen || !editorReady || !loadedImgRef.current || !editorCanvasRef.current) return;
    const canvas = editorCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = loadedImgRef.current;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = EDITOR_VIEWPORT * dpr;
    canvas.height = EDITOR_VIEWPORT * dpr;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#020804';
    ctx.fillRect(0, 0, EDITOR_VIEWPORT, EDITOR_VIEWPORT);

    const { drawW, drawH } = computeBaseDimensions(
      img.naturalWidth,
      img.naturalHeight,
      crop.rotation,
      EDITOR_VIEWPORT
    );

    ctx.save();
    ctx.translate(EDITOR_VIEWPORT / 2 + crop.offsetX, EDITOR_VIEWPORT / 2 + crop.offsetY);
    ctx.rotate((crop.rotation * Math.PI) / 180);
    ctx.scale(crop.zoom, crop.zoom);
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    // Cuadrícula de encuadre sutil (regla de tercios)
    ctx.strokeStyle = 'rgba(235, 241, 255, 0.22)';
    ctx.lineWidth = 1;
    const third = EDITOR_VIEWPORT / 3;
    ctx.beginPath();
    ctx.moveTo(third, 0);
    ctx.lineTo(third, EDITOR_VIEWPORT);
    ctx.moveTo(third * 2, 0);
    ctx.lineTo(third * 2, EDITOR_VIEWPORT);
    ctx.moveTo(0, third);
    ctx.lineTo(EDITOR_VIEWPORT, third);
    ctx.moveTo(0, third * 2);
    ctx.lineTo(EDITOR_VIEWPORT, third * 2);
    ctx.stroke();

    // Guía opcional de las 3 esquinas del QR para que no tapen la cara/logo
    if (showQrGuide) {
      const m = 12;
      const box = 54;
      const corners = [
        [m, m],
        [EDITOR_VIEWPORT - m - box, m],
        [m, EDITOR_VIEWPORT - m - box],
      ];
      corners.forEach(([x, y]) => {
        ctx.fillStyle = 'rgba(2, 8, 4, 0.55)';
        ctx.fillRect(x, y, box, box);
        ctx.strokeStyle = 'rgba(201, 247, 45, 0.85)';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x + 2, y + 2, box - 4, box - 4);
        ctx.fillStyle = 'rgba(201, 247, 45, 0.65)';
        ctx.fillRect(x + 15, y + 15, box - 30, box - 30);
      });
    }

    ctx.restore();
  }, [editorOpen, editorReady, crop, showQrGuide]);

  const updateZoom = (nextZoom: number) => {
    const img = loadedImgRef.current;
    const clampedZoom = Math.max(1, Math.min(3, Number(nextZoom.toFixed(2))));
    if (!img) {
      setCrop((c) => ({ ...c, zoom: clampedZoom }));
      return;
    }
    setCrop((prev) => {
      const clamped = clampOffsets(
        prev.offsetX,
        prev.offsetY,
        clampedZoom,
        img.naturalWidth,
        img.naturalHeight,
        prev.rotation,
        EDITOR_VIEWPORT
      );
      return { ...prev, zoom: clampedZoom, ...clamped };
    });
  };

  const rotate90 = () => {
    const img = loadedImgRef.current;
    setCrop((prev) => {
      const nextRot = (prev.rotation + 90) % 360;
      if (!img) return { ...prev, rotation: nextRot, offsetX: 0, offsetY: 0 };
      const clamped = clampOffsets(
        0,
        0,
        prev.zoom,
        img.naturalWidth,
        img.naturalHeight,
        nextRot,
        EDITOR_VIEWPORT
      );
      return { ...prev, rotation: nextRot, ...clamped };
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 1) {
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        ox: crop.offsetX,
        oy: crop.offsetY,
      };
      pinchStartRef.current = null;
    } else if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartRef.current = { dist: Math.max(10, dist), zoom: crop.zoom };
      dragStartRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const img = loadedImgRef.current;
    if (!img) return;

    if (activePointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const scaleFactor = dist / pinchStartRef.current.dist;
      updateZoom(pinchStartRef.current.zoom * scaleFactor);
      return;
    }

    if (activePointersRef.current.size === 1 && dragStartRef.current) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      const nextX = dragStartRef.current.ox + dx;
      const nextY = dragStartRef.current.oy + dy;
      setCrop((prev) => {
        const clamped = clampOffsets(
          nextX,
          nextY,
          prev.zoom,
          img.naturalWidth,
          img.naturalHeight,
          prev.rotation,
          EDITOR_VIEWPORT
        );
        return { ...prev, ...clamped };
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (activePointersRef.current.size === 0) {
      dragStartRef.current = null;
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    const blobUrl = URL.createObjectURL(file);
    setEditorSrc(blobUrl);
    setEditorIsBlob(true);
    setEditorOpen(true);
  };

  const handleEditCurrentPhoto = () => {
    if (!bgUrl) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setEditorSrc(bgUrl);
    setEditorIsBlob(false);
    setEditorOpen(true);
  };

  const handleSaveCroppedPhoto = async () => {
    const img = loadedImgRef.current;
    if (!img) return;
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const blob = await renderCroppedBlob(img, crop, EDITOR_VIEWPORT, EXPORT_SIZE);
      const storagePath = `${authUserId}/qr-bg.jpg`;

      const { error: uploadErr } = await supabase.storage
        .from('qr-avatars')
        .upload(storagePath, blob, {
          contentType: 'image/jpeg',
          upsert: true,
        });

      if (uploadErr) throw uploadErr;

      const { data: pubData } = supabase.storage
        .from('qr-avatars')
        .getPublicUrl(storagePath);

      const finalUrl = `${pubData.publicUrl}?v=${Date.now()}`;

      const { error: updateErr } = await supabase
        .from('miembros')
        .update({ qr_bg_url: finalUrl })
        .eq('id', miembroId);

      if (updateErr) throw updateErr;

      setBgUrl(finalUrl);
      closeEditor();
      setStatusMsg('Foto guardada en tu QR');
      window.setTimeout(() => setStatusMsg(null), 2600);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al guardar la foto');
    } finally {
      setSaving(false);
    }
  };

  const handleRemovePhoto = async () => {
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const storagePath = `${authUserId}/qr-bg.jpg`;
      await supabase.storage.from('qr-avatars').remove([storagePath]);

      const { error: updateErr } = await supabase
        .from('miembros')
        .update({ qr_bg_url: null })
        .eq('id', miembroId);

      if (updateErr) throw updateErr;

      setBgUrl(null);
      setStatusMsg('QR restaurado a clásico');
      window.setTimeout(() => setStatusMsg(null), 2400);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo quitar la foto');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="flex flex-col items-center gap-2.5 w-full sm:w-auto">
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="group relative focus:outline-none"
          title="Toca para ampliar tu QR"
        >
          <QrCodeBox
            value={qrToken}
            size={240}
            label={folio}
            shareable={Boolean(bgUrl)}
            backgroundImage={bgUrl}
            bitSize={38}
            quietZone={2}
          />
          <span className="mt-1.5 flex items-center justify-center gap-1 text-[10px] font-bold tracking-widest text-[#EBF1FF]/60 group-hover:text-[#C9F72D] transition">
            <Maximize2 className="h-3 w-3" />
            TOCA EL QR PARA AMPLIAR
          </span>
        </button>

        <span className="text-[10px] font-bold tracking-widest text-[#6ABD45]">
          {estadoAcceso} · {estadoPago}
        </span>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            disabled={saving}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#C9F72D]/70 bg-[#C9F72D]/10 px-4 py-2.5 text-xs font-bold tracking-wider text-[#C9F72D] hover:bg-[#C9F72D] hover:text-black transition disabled:opacity-50"
          >
            {saving && !editorOpen ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ImagePlus className="h-4 w-4" />
            )}
            <span>{bgUrl ? 'Cambiar foto' : 'Personalizar con foto'}</span>
          </button>

          {bgUrl && (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={handleEditCurrentPhoto}
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[#6ABD45]/70 bg-[#6ABD45]/10 px-4 py-2.5 text-xs font-bold tracking-wider text-[#6ABD45] hover:bg-[#6ABD45] hover:text-black transition disabled:opacity-50"
              >
                <Crop className="h-4 w-4" />
                <span>Editar encuadre</span>
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={handleRemovePhoto}
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-xs font-bold tracking-wider text-[#EBF1FF]/80 hover:border-red-400/60 hover:text-red-300 transition disabled:opacity-50"
                title="Volver al QR clásico"
              >
                <Trash2 className="h-4 w-4" />
                <span>Quitar</span>
              </button>
            </>
          )}
        </div>

        {statusMsg && (
          <p className="inline-flex items-center gap-1 text-xs font-bold text-[#6ABD45]">
            <Check className="h-4 w-4" />
            {statusMsg}
          </p>
        )}
        {errorMsg && (
          <p className="text-xs text-red-400 text-center max-w-[280px]">{errorMsg}</p>
        )}
      </div>

      {/* Modal Editor de Foto QR (mover, hacer zoom, rotar y recortar 1:1) */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-4 backdrop-blur-sm overflow-y-auto"
          onClick={closeEditor}
        >
          <div
            className="relative flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border border-[#C9F72D]/60 bg-[#020804] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex w-full items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Crop className="h-4 w-4 text-[#C9F72D]" />
                <span className="text-xs font-bold tracking-widest text-[#C9F72D]">
                  EDITAR FOTO DEL QR
                </span>
              </div>
              <button
                type="button"
                onClick={closeEditor}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-[#EBF1FF] hover:bg-white/25"
                aria-label="Cerrar editor"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="flex items-center gap-1.5 text-[11px] text-[#EBF1FF]/70 text-center">
              <Move className="h-3.5 w-3.5 text-[#6ABD45] shrink-0" />
              Arrastra para mover · Pellizca o usa el zoom para agrandar
            </p>

            {/* Área de recorte interactiva 1:1 */}
            <div
              className="relative overflow-hidden rounded-xl border-2 border-[#6ABD45] bg-black shadow-[0_0_24px_rgba(106,189,69,0.25)]"
              style={{ width: EDITOR_VIEWPORT, height: EDITOR_VIEWPORT }}
            >
              <canvas
                ref={editorCanvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{
                  width: EDITOR_VIEWPORT,
                  height: EDITOR_VIEWPORT,
                  touchAction: 'none',
                  cursor: 'grab',
                }}
              />
              {!editorReady && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/80 text-xs font-bold text-[#C9F72D]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Cargando foto...
                </div>
              )}
            </div>

            {/* Controles de Zoom */}
            <div className="w-full space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#EBF1FF]/75">
                <span>ZOOM</span>
                <span className="text-[#C9F72D]">{Math.round(crop.zoom * 100)}%</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateZoom(crop.zoom - 0.15)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/5 text-[#EBF1FF] hover:border-[#C9F72D]"
                  aria-label="Alejar"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.02}
                  value={crop.zoom}
                  onChange={(e) => updateZoom(parseFloat(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-[#C9F72D]"
                />
                <button
                  type="button"
                  onClick={() => updateZoom(crop.zoom + 0.15)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/5 text-[#EBF1FF] hover:border-[#C9F72D]"
                  aria-label="Acercar"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Controles secundarios: Rotar, Centrar, Guía QR */}
            <div className="grid w-full grid-cols-3 gap-2">
              <button
                type="button"
                onClick={rotate90}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-2 text-xs font-bold text-[#EBF1FF] hover:border-[#6ABD45]"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span>Rotar</span>
              </button>
              <button
                type="button"
                onClick={() => setCrop(DEFAULT_CROP)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-2 text-xs font-bold text-[#EBF1FF] hover:border-[#6ABD45]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Centrar</span>
              </button>
              <button
                type="button"
                onClick={() => setShowQrGuide((v) => !v)}
                className={`inline-flex min-h-[44px] items-center justify-center rounded-xl border px-2 text-xs font-bold transition ${
                  showQrGuide
                    ? 'border-[#C9F72D] bg-[#C9F72D]/15 text-[#C9F72D]'
                    : 'border-white/20 bg-white/5 text-[#EBF1FF]/70'
                }`}
              >
                Guía QR
              </button>
            </div>

            {errorMsg && <p className="text-xs text-red-400 text-center">{errorMsg}</p>}

            {/* Botones de acción final */}
            <div className="grid w-full grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={closeEditor}
                className="min-h-[48px] rounded-xl border border-white/20 bg-white/5 px-4 text-xs font-bold uppercase tracking-wider text-[#EBF1FF]/80 hover:bg-white/10"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={saving || !editorReady}
                onClick={handleSaveCroppedPhoto}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#C9F72D] px-4 text-xs font-bold uppercase tracking-wider text-black transition active:scale-[0.98] disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                <span>{saving ? 'Guardando...' : 'Guardar QR'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal QR Ampliado para escaneo rápido */}
      {expanded && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/95 p-4 backdrop-blur-sm"
          onClick={() => setExpanded(false)}
        >
          <div
            className="relative flex flex-col items-center gap-4 rounded-2xl border border-[#6ABD45]/60 bg-[#020804] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex w-full items-center justify-between gap-4">
              <span className="text-[11px] font-bold tracking-widest text-[#C9F72D]">
                [ PASE DE ACCESO · {folio} ]
              </span>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-[#EBF1FF] hover:bg-white/25"
                aria-label="Cerrar QR ampliado"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <QrCodeBox
              value={qrToken}
              size={310}
              label={folio}
              shareable={Boolean(bgUrl)}
              backgroundImage={bgUrl}
              bitSize={38}
              quietZone={2}
            />

            <p className="text-[11px] tracking-wider text-[#EBF1FF]/70 text-center">
              Sube el brillo de tu pantalla para escaneo rápido
            </p>
          </div>
        </div>
      )}
    </>
  );
}
