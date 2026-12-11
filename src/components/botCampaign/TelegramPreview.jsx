import { useEffect, useState } from 'react';
import { Img } from '@/components/Img';
import { normalizeTelegramHtml, buttonRows, textPlacement } from '@/lib/botCampaign';

/*
 * Telegram shaxsiy chatidagi ko'rinish — mijoz aynan nimani ko'rishini ko'rsatadi:
 * izoh media ostidami yoki alohida xabardami, tugmalar qaysi qatorda.
 */

function toPreviewHtml(text) {
  const r = normalizeTelegramHtml(text);
  if (!r.ok) return null;
  return r.html
    .replace(/<tg-spoiler>/g, '<span class="tgp-spoiler">').replace(/<\/tg-spoiler>/g, '</span>')
    .replace(/<span class="tg-spoiler">/g, '<span class="tgp-spoiler">')
    .replace(/<a href=/g, '<a target="_blank" rel="noopener noreferrer" href=');
}

function Text({ text }) {
  const html = toPreviewHtml(text);
  if (html === null) return <div className="text-[13px] text-red-500 whitespace-pre-wrap">{text}</div>;
  return (
    <div
      className="text-[13.5px] text-gray-900 whitespace-pre-wrap break-words leading-snug [&_a]:text-[#3a8bd9] [&_blockquote]:border-l-[3px] [&_blockquote]:border-[#3a8bd9] [&_blockquote]:pl-2 [&_blockquote]:my-1 [&_code]:bg-gray-100 [&_code]:px-1 [&_code]:rounded [&_.tgp-spoiler]:bg-gray-300 [&_.tgp-spoiler]:text-transparent [&_.tgp-spoiler]:rounded-sm"
      dangerouslySetInnerHTML={{ __html: html || '<span style="color:#9ca3af">Matn...</span>' }}
    />
  );
}

function VideoThumb({ file }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!file) return undefined;
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  if (!file) {
    return <div className="aspect-video bg-gray-800 flex items-center justify-center text-white/70 text-sm"><i className="ti ti-video text-2xl mr-1" /> Video</div>;
  }
  return <div className="flex justify-center bg-black"><video src={url} muted playsInline preload="metadata" controls className="block" style={{ maxWidth: '100%', maxHeight: 320 }} /></div>;
}

/** Bo'shliqsiz to'r: 2 yoki 3 ustun, ortib qolgan joyni birinchi (muqova) rasm egallaydi. */
export function albumLayout(n) {
  const cols = n <= 1 ? 1 : n <= 4 ? 2 : 3;
  const span = n % cols === 0 ? 1 : cols - (n % cols) + 1;
  return { cols, span };
}

function Album({ photos }) {
  const { cols, span } = albumLayout(photos.length);
  return (
    <div className="grid gap-0.5 bg-white" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {photos.map((p, i) => (
        <Img key={`${p}-${i}`} src={p} w={400} className={`w-full object-cover ${i === 0 && span > 1 ? 'h-40' : 'h-24'}`} style={i === 0 && span > 1 ? { gridColumn: `span ${span} / span ${span}` } : undefined} />
      ))}
    </div>
  );
}

function Keyboard({ buttons }) {
  const rows = buttonRows(buttons.filter((b) => b.text.trim()));
  if (!rows.length) return null;
  return (
    <div className="mt-1 grid grid-cols-1 gap-1 max-w-[88%] w-full">
      {rows.map((row, r) => (
        <div key={r} className="grid gap-1" style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}>
          {row.map((b, i) => (
            <div key={i} className="bg-black/25 backdrop-blur-sm text-white text-[12.5px] font-medium rounded-lg px-2 py-2 text-center truncate relative" title={b.kind === 'app' ? 'LokmaGo ilovasi ochiladi' : b.url}>
              {b.text}
              <i className={`ti ${b.kind === 'app' ? 'ti-app-window' : 'ti-arrow-up-right'} absolute top-1 right-1 text-[10px] opacity-80`} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

const Bubble = ({ children }) => (
  <div className="bg-white rounded-2xl rounded-bl-md shadow-sm overflow-hidden max-w-[88%]">
    {children}
    <div className="px-3 pb-1.5 -mt-0.5 text-right text-[10px] text-gray-400">12:00</div>
  </div>
);

export function TelegramPreview({ kind, text, photos, videoFile, buttons }) {
  const hasButtons = buttons.some((b) => b.text.trim());
  const place = textPlacement(kind, text, hasButtons);
  const media = kind === 'photo' ? (photos[0] ? <Img src={photos[0]} w={800} className="w-full object-cover" style={{ maxHeight: 260 }} /> : <div className="aspect-video bg-gray-100 flex items-center justify-center text-gray-400 text-sm"><i className="ti ti-photo text-2xl mr-1" /> Rasm</div>)
    : kind === 'video' ? <VideoThumb file={videoFile} />
      : kind === 'album' ? (photos.length ? <Album photos={photos} /> : <div className="aspect-video bg-gray-100 flex items-center justify-center text-gray-400 text-sm"><i className="ti ti-photos text-2xl mr-1" /> Albom</div>)
        : null;

  return (
    <div className="rounded-xl p-3 min-h-[260px] flex flex-col gap-1.5 justify-end" style={{ background: 'linear-gradient(160deg,#cfe3b4 0%,#9ec58f 55%,#88b6a0 100%)' }} data-testid="tg-preview">
      <div className="self-center text-[11px] text-white/90 bg-black/15 rounded-full px-2.5 py-0.5 mb-1">LokmaGo bot</div>
      {media && (
        <>
          <Bubble>
            {media}
            {place === 'caption' && <div className="px-3 pt-2"><Text text={text} /></div>}
          </Bubble>
          {place !== 'separate' && kind !== 'album' && <Keyboard buttons={buttons} />}
        </>
      )}
      {(place === 'message' || place === 'separate') && (
        <>
          <Bubble><div className="px-3 pt-2"><Text text={text} /></div></Bubble>
          <Keyboard buttons={buttons} />
        </>
      )}
      {place === 'separate' && kind !== 'album' && (
        <div className="text-[11px] text-white/95 bg-black/20 rounded-lg px-2 py-1 self-start">Izoh 1024 belgidan uzun — matn va tugmalar media ostida alohida xabar bo‘lib ketadi</div>
      )}
      {kind === 'album' && hasButtons && (
        <div className="text-[11px] text-white/95 bg-black/20 rounded-lg px-2 py-1 self-start">Telegram albomga tugma qo‘yishga ruxsat bermaydi — matn va tugmalar albom ostida keladi</div>
      )}
    </div>
  );
}
