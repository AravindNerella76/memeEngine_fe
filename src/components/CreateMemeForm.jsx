import React, { useEffect, useRef, useState } from 'react';
import { ACCEPT_PICTURES, isHeicFile, toBrowserImages } from '../lib/heic';
import { Link } from 'react-router-dom';
import { markReactionUsed } from '../lib/reactionLibrary';
import { findInstagramLink, instagramPictureFile, isTypingTarget } from '../lib/instagramLink';
import ReactionPicker from './reactions/ReactionPicker';
import ReactionFraming from './reactions/ReactionFraming';
import ReactionSize, { REACTION_SIZE } from './create/ReactionSize';
import { framingToSend } from '../lib/reactionFraming';
import { ArrowLeft, ArrowRight, Check, Eye, Film, GripVertical, Plus, Sparkles, Trash2, Upload, Wand2, X } from 'lucide-react';
import { SAMPLE_TEMPLATES } from './SampleTemplates';
import { API_BASE, apiFetch } from '../api';
import { cachedJSON } from '../lib/queryCache';
import { ColorField, NumberField, Segmented, SelectField } from './settings/controls';
import LivePreview from './create/LivePreview';
import TextFromImage from './create/TextFromImage';
import { KeyCaps, press, useShortcuts } from '../app/shortcuts';
import { useManualPreview } from './create/useManualPreview';
import { clearDraft, loadDraft, saveDraft } from './create/draft';
import { Alert, Badge, Button, Card, Dialog, Field, ImageDrop, Input, PageHeader, PhoneUploadButton, Textarea, cn, isImageFile, makeImageItem, useDocumentTitle, useImageSlot, useAvailability, useToast } from '../ui';

/** Shown in the preview until the person types theirs (never sent for a real meme). */

const MEME_TYPES = [
  { id: 'facts_collage', title: 'Facts / Collage', desc: 'Grid arrangement with individual cell labels' },
  { id: 'comparison', title: 'Comparison', desc: 'Side-by-side columns or stacked rows' },
  { id: 'trending_news', title: 'Trending News', desc: 'Hero image + statement overlay' },
  { id: 'movie_update', title: 'Movie Review / Censor', desc: 'Seamless poster collage + review bullet points' },
  { id: 'custom', title: 'Custom Meme', desc: 'Dynamic split based on materials' }
];

/** Tiny sketch of each layout, so the choice is visual. */
function LayoutGlyph({ type }) {
  const bar = (x, y, w, h) => <rect x={x} y={y} width={w} height={h} rx="1.5" fill="rgb(var(--marker))" stroke="currentColor" strokeWidth="1.6" />;
  const box = (x, y, w, h) => <rect x={x} y={y} width={w} height={h} rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.6" />;
  return (
    <svg viewBox="0 0 40 50" className="h-[52px] w-10 shrink-0" aria-hidden="true">
      {type === 'facts_collage' && (
        <>
          {bar(3, 3, 34, 6)}
          {box(3, 12, 16, 12)}
          {box(21, 12, 16, 12)}
          {box(3, 26, 16, 12)}
          {box(21, 26, 16, 12)}
          {bar(3, 41, 34, 6)}
        </>
      )}
      {type === 'comparison' && (
        <>
          {bar(3, 3, 34, 6)}
          {box(3, 12, 10, 26)}
          {box(15, 12, 10, 26)}
          {box(27, 12, 10, 26)}
          {bar(3, 41, 34, 6)}
        </>
      )}
      {type === 'trending_news' && (
        <>
          {box(3, 3, 16, 22)}
          {box(21, 3, 16, 22)}
          {bar(3, 27, 34, 10)}
          {bar(3, 41, 34, 6)}
        </>
      )}
      {type === 'movie_update' && (
        <>
          {bar(3, 3, 34, 6)}
          {box(3, 12, 16, 14)}
          {box(21, 12, 16, 14)}
          <path d="M5 30h30M5 34h24M5 38h28" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          {bar(3, 41, 34, 6)}
        </>
      )}
      {type === 'three_band' && (
        <>
          {bar(3, 3, 34, 5)}
          {box(3, 10, 10.5, 16)}
          {box(14.75, 10, 10.5, 16)}
          {box(26.5, 10, 10.5, 16)}
          {bar(3, 28, 34, 7)}
          {box(3, 37, 34, 10)}
        </>
      )}
      {type === 'feature_band' && (
        <>
          {bar(3, 3, 34, 5)}
          {box(3, 10, 18, 16)}
          {box(23, 10, 14, 8.5)}
          {box(23, 20, 14, 6)}
          {bar(3, 28, 34, 7)}
          {box(3, 37, 34, 10)}
        </>
      )}
      {type === 'two_reactions' && (
        <>
          {box(3, 3, 16, 22)}
          {box(21, 3, 16, 22)}
          {bar(6, 18, 28, 5)}
          {box(3, 28, 16, 19)}
          {box(21, 28, 16, 19)}
        </>
      )}
      {type === 'two_captions' && (
        <>
          {box(3, 3, 16, 26)}
          {box(21, 3, 16, 26)}
          {bar(5, 23, 12, 4)}
          {bar(23, 23, 12, 4)}
          {box(3, 32, 34, 15)}
        </>
      )}
      {type === 'pair_rows' && (
        <>
          {box(3, 3, 16, 9)}
          {box(21, 3, 16, 9)}
          {bar(8, 9, 24, 3)}
          {box(3, 14, 16, 9)}
          {box(21, 14, 16, 9)}
          {bar(8, 20, 24, 3)}
          {box(3, 25, 16, 9)}
          {box(21, 25, 16, 9)}
          {bar(8, 31, 24, 3)}
          {box(3, 37, 34, 10)}
        </>
      )}
      {type === 'custom' && (
        <>
          <rect x="3" y="3" width="34" height="44" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="3 3" />
          <path d="M20 15l2.4 6.2 6.2 2.4-6.2 2.4L20 32l-2.4-6-6.2-2.4 6.2-2.4z" fill="rgb(var(--marker))" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}

function Step({ n, title, hint, children, done }) {
  return (
    <Card as="section">
      <div className="mb-5 flex items-start gap-4">
        <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded border-2 border-ink font-display text-[18px] font-extrabold', done ? 'bg-marker shadow-hard-sm' : 'bg-surface')} aria-hidden="true">
          {done ? <Check className="h-5 w-5" strokeWidth={3} /> : n}
        </span>
        <div>
          <h2 className="text-[18px] font-bold leading-snug">{title}</h2>
          {hint && <p className="mt-1 max-w-prose text-[13px] leading-relaxed text-muted">{hint}</p>}
        </div>
      </div>
      {children}
    </Card>
  );
}

/** How many subject pictures a layout takes, in words ("3 pictures", "2 to 8 pictures, in pairs"). */
function pictureNeed(pick) {
  if (!pick) return null;
  if (pick.kind === 'saved') return { min: pick.item.slotCount, max: pick.item.slotCount, text: `${pick.item.slotCount} picture${pick.item.slotCount === 1 ? '' : 's'}` };
  const p = pick.item;
  if (p.slots) return { min: p.slots, max: p.slots, text: `${p.slots} pictures` };
  return { min: p.minSlots, max: p.maxSlots, text: `${p.minSlots} to ${p.maxSlots} pictures${p.rowCaptions ? ', in pairs' : ''}` };
}

/** One choice in the layout list: a sketch (or the example it was learned from), its name and what it needs. */
function LayoutChoice({ active, onPick, glyph, title, desc, need, warn }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onPick}
      className={cn(
        'flex items-start gap-3 rounded-lg border p-3.5 text-left transition-all duration-150',
        active ? 'border-ink bg-marker-soft shadow-hard-sm' : 'border-line-strong bg-surface hover:border-ink'
      )}
    >
      {glyph}
      <span className="min-w-0">
        <span className="block text-[13.5px] font-bold leading-tight">{title}</span>
        <span className="mt-1 block text-[12px] leading-snug text-muted">{desc}</span>
        {need && <span className={cn('mt-1.5 block font-mono text-[11.5px] font-semibold', warn ? 'text-bad' : 'text-ink/70')}>{need}</span>}
      </span>
    </button>
  );
}

export default function CreateMemeForm({ onGenerated }) {
  useDocumentTitle('Create Meme');
  const toast = useToast();
  const net = useAvailability(); // building a meme by hand needs the engine, not the internet

  // Meme Information
  const [topic, setTopic] = useState('');
  const [headline, setHeadline] = useState('');
  const [statement, setStatement] = useState('');
  const [bulletPoints, setBulletPoints] = useState([]);
  const [reactionContext, setReactionContext] = useState('');
  const [punchline, setPunchline] = useState('');

  // Assets
  const [subjectFiles, setSubjectFiles] = useState([]); // [{ id, file, preview, label }]
  const [reactionFile, setReactionFile] = useImageSlot(); // { file, preview, name }
  const [framing, setFraming] = useState(null); // how the reaction picture is framed; null = not decided
  const [needsChoice, setNeedsChoice] = useState(false); // a stacked reaction picture: the owner has not yet said which frame
  const [reactionSize, setReactionSize] = useState(null); // the reaction panel's share of the height in percent; null = automatic
  useEffect(() => setFraming(null), [reactionFile?.file]);
  const [dropOver, setDropOver] = useState(false);

  // Meme Type
  const [memeType, setMemeType] = useState('facts_collage');
  // an exact layout instead of an automatic arrangement: 'page:<id>' (a ready-made page layout), 'saved:<id>', or ''
  const [layoutPick, setLayoutPick] = useState('');
  const [reactionFile2, setReactionFile2] = useState(null); // the right-hand reaction picture of a two-reaction layout
  const [catalog, setCatalog] = useState({ pageLayouts: [], formats: [], loaded: false });

  // Design Specifications
  const [fontFamily, setFontFamily] = useState('Arial Black');
  const [teluguFontFamily, setTeluguFontFamily] = useState('Ramabhadra');
  const [primaryTextColor, setPrimaryTextColor] = useState('#FFE500');
  const [secondaryTextColor, setSecondaryTextColor] = useState('#FFFFFF');
  const [outlineColor, setOutlineColor] = useState('#000000');
  const [outlineThickness, setOutlineThickness] = useState(7);
  const [fontSizeScale, setFontSizeScale] = useState(1.0);
  const [shadowBlur, setShadowBlur] = useState(8);
  const [canvasPreset, setCanvasPreset] = useState('portrait_4_5');
  const [subjectFit, setSubjectFit] = useState('cover'); // 'cover' | 'contain'
  const [logoPlace, setLogoPlace] = useState(''); // '' = as in Settings; else auto | top-left | ... | none

  // Status
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false); // the preview as a sheet (phones; large screens show it beside the form)
  const [dragFrom, setDragFrom] = useState(null); // index of the subject tile being dragged
  const [dragOverIndex, setDragOverIndex] = useState(null);

  // An unfinished meme comes back after a refresh: the words only (pictures cannot be kept by the browser)
  const [draftRestored, setDraftRestored] = useState(false);
  const draftReady = useRef(false);
  useEffect(() => {
    const d = loadDraft();
    if (d) {
      setTopic(d.topic);
      setHeadline(d.headline);
      setStatement(d.statement);
      setBulletPoints(d.bulletPoints);
      setReactionContext(d.reactionContext);
      setPunchline(d.punchline);
      if (MEME_TYPES.some(t => t.id === d.memeType)) setMemeType(d.memeType);
      if (/^(page|saved):[\w-]{1,64}$/.test(d.layoutPick)) setLayoutPick(d.layoutPick);
      const size = Number(d.reactionSize);
      if (size >= REACTION_SIZE.min && size <= REACTION_SIZE.max) setReactionSize(size);
      setDraftRestored(true);
    }
    draftReady.current = true;
  }, []);
  useEffect(() => {
    if (!draftReady.current) return undefined;
    const t = setTimeout(() => saveDraft({ topic, headline, statement, bulletPoints, reactionContext, punchline, memeType, layoutPick, reactionSize: reactionSize ? String(reactionSize) : '' }), 500);
    return () => clearTimeout(t);
  }, [topic, headline, statement, bulletPoints, reactionContext, punchline, memeType, layoutPick, reactionSize]);
  const startFresh = () => {
    clearDraft();
    setTopic('');
    setHeadline('');
    setStatement('');
    setBulletPoints([]);
    setReactionContext('');
    setPunchline('');
    setLayoutPick('');
    setReactionSize(null);
    setDraftRestored(false);
  };

  // Installed fonts and the saved Settings (the design fields below start from them)
  const [fonts, setFonts] = useState({
    english: ['Poppins Black', 'Arial Black', 'Anton', 'Impact', 'Intrepid ExtraBold', 'Intrepid'],
    telugu: ['Ramabhadra', 'Mandali', 'Noto Sans Telugu', 'Anek Telugu']
  });
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    cachedJSON('/api/settings', { ttl: 60_000 })
      .then(j => {
        if (!alive || !j?.settings) return;
        const s = j.settings;
        const heading = s.typography.roles.heading;
        const punch = s.typography.roles.punchline;
        const fx = s.effects.roles.punchline;
        if (j.fonts) setFonts(j.fonts);
        setFontFamily(heading.englishFont);
        setTeluguFontFamily(punch.teluguFont);
        setPrimaryTextColor(fx.highlight.color);
        setSecondaryTextColor(fx.fill.color);
        setOutlineColor(fx.stroke.color);
        setOutlineThickness(fx.stroke.enabled ? fx.stroke.width : 0);
        setShadowBlur(fx.shadow.blur);
        setFontSizeScale(s.typography.fontSizeScale);
        setCanvasPreset(s.canvas.aspect);
        if (s.imageProcessing?.subjectFit) setSubjectFit(s.imageProcessing.subjectFit);
        setSettingsLoaded(true);
      })
      .catch(() => {
        /* older backend: keep the built-in defaults */
      });
    return () => {
      alive = false;
    };
  }, []);

  // The ready-made page layouts and the layouts taught from examples (Layouts page)
  useEffect(() => {
    let alive = true;
    cachedJSON('/api/formats', { ttl: 60_000 })
      .then(j => alive && setCatalog({ pageLayouts: j?.pageLayouts || [], formats: j?.formats || [], loaded: true }))
      .catch(() => alive && setCatalog(c => ({ ...c, loaded: true })));
    return () => {
      alive = false;
    };
  }, []);

  const pick = (() => {
    const [kind, id] = layoutPick.split(':');
    const item = kind === 'page' ? catalog.pageLayouts.find(p => p.id === id) : kind === 'saved' ? catalog.formats.find(f => f.formatId === id) : null;
    return item ? { kind, id, item } : null;
  })();
  // a saved layout that was deleted meanwhile: back to the automatic arrangement
  useEffect(() => {
    if (catalog.loaded && layoutPick && !pick) setLayoutPick('');
  }, [catalog.loaded, layoutPick, Boolean(pick)]); // eslint-disable-line react-hooks/exhaustive-deps
  const need = pictureNeed(pick);
  // the reaction panel: the owner's size, else the chosen layout's, else decided by the picture's shape
  const layoutPercent = pick?.item.reactionHeightRatio ? Math.round(pick.item.reactionHeightRatio * 100) : null;
  const panelPercent = reactionSize ?? layoutPercent;
  const canvasHeight = { portrait_4_5: 1350, square_1_1: 1080, story_9_16: 1920 }[canvasPreset] || 1350;
  const framingPanelHeight = panelPercent ? Math.round((canvasHeight * panelPercent) / 100) : null;
  const twoReactions = pick?.kind === 'page' && pick.item.reactions === 2;
  const rowCaptions = pick?.kind === 'page' && pick.item.rowCaptions;
  const countProblem =
    need && subjectFiles.length > 0 && (subjectFiles.length < need.min || subjectFiles.length > need.max)
      ? `This layout takes ${need.text}; you have ${subjectFiles.length}. ${subjectFiles.length < need.min ? `Add ${need.min - subjectFiles.length} more` : `Remove ${subjectFiles.length - need.max}`}, or pick another layout.`
      : null;

  // free the browser's preview URLs when the page closes
  const subjectsRef = useRef([]);
  subjectsRef.current = subjectFiles;
  useEffect(() => () => subjectsRef.current.forEach(s => URL.revokeObjectURL(s.preview)), []);

  // Quick demo template loader
  const handleLoadTemplate = async template => {
    setTopic(template.topic || '');
    setHeadline(template.headline || '');
    setStatement(template.statement || '');
    setBulletPoints(template.bulletPoints || []);
    setReactionContext(template.reactionContext || '');
    setPunchline(template.punchline || '');
    setMemeType(template.memeType);
    setLayoutPick('');
    setReactionSize(null);

    // Fetch sample assets and convert to File objects
    try {
      setLoading(true);
      setError(null);
      const newSubjectFiles = [];

      for (let i = 0; i < template.sampleAssets.subjects.length; i++) {
        const assetName = template.sampleAssets.subjects[i];
        const fileRes = await fetch(`/samples/${template.id === 'facts_collage' ? 'phase2-facts-collage.png' : 'phase1-reference-standard.png'}`);
        const blob = await fileRes.blob();
        const file = new File([blob], assetName, { type: 'image/jpeg' });
        newSubjectFiles.push({
          id: String(Date.now() + i),
          file,
          preview: URL.createObjectURL(blob),
          label: template.labels[i] || ''
        });
      }
      subjectFiles.forEach(s => URL.revokeObjectURL(s.preview));
      setSubjectFiles(newSubjectFiles);

      // Reaction
      const rxRes = await fetch(`/samples/phase1-reference-standard.png`);
      const rxBlob = await rxRes.blob();
      setReactionFile({
        file: new File([rxBlob], template.sampleAssets.reaction, { type: 'image/jpeg' }),
        preview: URL.createObjectURL(rxBlob),
        name: template.sampleAssets.reaction
      });
      toast.success(`Loaded the “${template.name}” sample.`);
    } catch (err) {
      console.warn('Template asset notice:', err);
    } finally {
      setLoading(false);
    }
  };

  // Multiple subject images (picked or dropped)
  const addSubjects = async fileList => {
    const files = Array.from(fileList || []);
    const pictures = files.filter(isImageFile);
    if (files.length && pictures.length < files.length) toast.error('Some files were skipped because they are not images.');
    if (!pictures.length) return;
    // iPhone photos (HEIC) become JPEGs first: browsers other than Safari cannot show them
    const heic = pictures.filter(isHeicFile).length;
    if (heic) toast.info(`Converting ${heic === 1 ? 'an iPhone photo' : `${heic} iPhone photos`}…`);
    const { files: images, failed } = await toBrowserImages(pictures);
    if (failed.length) toast.error(failed.length === 1 ? `"${failed[0].name}": ${failed[0].reason}` : `${failed.length} iPhone photos could not be converted: ${failed[0].reason}`);
    if (!images.length) return;

    const newItems = images.map((file, idx) => ({
      id: `${Date.now()}-${idx}-${Math.random()}`,
      file,
      preview: URL.createObjectURL(file),
      label: ''
    }));
    setSubjectFiles(prev => [...prev, ...newItems]);
  };

  // An Instagram post link: the post's picture is added as one more subject image
  const [subjectLink, setSubjectLink] = useState('');
  const [subjectLinkBusy, setSubjectLinkBusy] = useState(false);
  const addInstagramSubject = async link => {
    setSubjectLinkBusy(true);
    try {
      const { file, note } = await instagramPictureFile(link);
      await addSubjects([file]);
      setSubjectLink('');
      toast.success('Added the picture of that Instagram post.');
      if (note) toast.info(note);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubjectLinkBusy(false);
    }
  };

  // Reorder subject image
  const moveSubject = (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= subjectFiles.length) return;
    const updated = [...subjectFiles];
    const temp = updated[index];
    updated[index] = updated[targetIdx];
    updated[targetIdx] = temp;
    setSubjectFiles(updated);
  };

  // Drag a tile by its grip to a new place (the arrows do the same for keyboard and touch)
  const dropSubject = to => {
    if (dragFrom !== null && to !== null && dragFrom !== to) {
      setSubjectFiles(prev => {
        const next = [...prev];
        const [moved] = next.splice(dragFrom, 1);
        next.splice(to, 0, moved);
        return next;
      });
    }
    setDragFrom(null);
    setDragOverIndex(null);
  };

  // Remove subject image
  const removeSubject = index => {
    URL.revokeObjectURL(subjectFiles[index]?.preview);
    setSubjectFiles(prev => prev.filter((_, i) => i !== index));
  };

  // Update subject label
  const updateSubjectLabel = (index, label) => {
    setSubjectFiles(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], label };
      return copy;
    });
  };

  // Bullet points
  const addBulletPoint = () => setBulletPoints(prev => [...prev, '']);
  const updateBulletPoint = (index, text) => {
    setBulletPoints(prev => {
      const copy = [...prev];
      copy[index] = text;
      return copy;
    });
  };
  const removeBulletPoint = index => setBulletPoints(prev => prev.filter((_, i) => i !== index));

  // What the engine is asked for: the same body for the real meme and for the preview
  const buildPayload = punchlineText => ({
    content: {
      topic,
      headline: headline.trim() || undefined,
      statement: statement.trim() || undefined,
      bulletPoints: bulletPoints.filter(b => b.trim().length > 0),
      reactionContext: reactionContext.trim() || undefined,
      punchline: punchlineText,
      itemLabels: subjectFiles.map(s => s.label.trim())
    },
    layout: {
      memeType,
      arrangement: 'auto',
      ...(reactionSize ? { reactionHeightRatio: reactionSize / 100 } : {}),
      ...(pick?.kind === 'page' ? { preset: pick.id } : pick?.kind === 'saved' ? { formatId: pick.id } : {})
    },
    design: {
      fontFamily,
      teluguFontFamily,
      primaryTextColor,
      secondaryTextColor,
      outlineColor,
      outlineThickness: Number(outlineThickness),
      fontSizeScale: Number(fontSizeScale),
      shadowBlur: Number(shadowBlur),
      canvasPreset,
      subjectFit,
      watermarkPosition: logoPlace || undefined,
      reactionFraming: framingToSend(framing) || undefined
    },
    subjectLabels: subjectFiles.map(s => s.label.trim())
  });

  // The live preview: drawn by the engine exactly as the meme will be, a moment after you stop changing things
  const previewReason = subjectFiles.length === 0 ? 'Add a subject image and your meme appears here, redrawn as you type.' : countProblem;
  const preview = useManualPreview({
    enabled: !previewReason,
    subjectFiles,
    reactionFile,
    reactionFile2: twoReactions ? reactionFile2 : null,
    payload: buildPayload(punchline.trim())
  });

  // Several pictures at once from the clipboard (Ctrl+V) become subject images
  useEffect(() => {
    const onPaste = e => {
      const files = [...(e.clipboardData?.files || [])].filter(isImageFile);
      if (!files.length) {
        // text pasted into a field is none of our business; an Instagram post link pasted elsewhere becomes a subject image
        const link = findInstagramLink(e.clipboardData?.getData('text'));
        if (!link || isTypingTarget(e.target)) return;
        e.preventDefault();
        addInstagramSubject(link);
        return;
      }
      e.preventDefault();
      addSubjects(files);
      toast.success(files.length === 1 ? 'Pasted as a subject image.' : `Pasted ${files.length} subject images.`);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast]);

  // Submit & generate meme
  const handleGenerate = async () => {
    setError(null);

    // Validation (every text is optional: a meme can be pictures only)
    if (subjectFiles.length === 0) {
      setError('Add at least one subject image.');
      return;
    }
    if (countProblem) {
      setError(countProblem);
      return;
    }
    if (!reactionFile) {
      setError(twoReactions ? 'Add your two reaction pictures (left and right).' : 'Add your reaction image.');
      return;
    }
    if (twoReactions && !reactionFile2) {
      setError('This layout has two reaction pictures side by side. Add the right-hand one.');
      return;
    }
    if (needsChoice && !twoReactions) {
      setError('Your reaction picture has more than one frame. Choose which frame to use (under the reaction image) and try again.');
      return;
    }

    try {
      setLoading(true);

      const formData = new FormData();

      // Append subject images
      subjectFiles.forEach(item => {
        formData.append('subjectImages', item.file);
      });

      // Append reaction image
      if (reactionFile && reactionFile.file) {
        formData.append('reactionImage', reactionFile.file);
        if (reactionFile.libraryId) markReactionUsed(reactionFile.libraryId);
      }
      if (twoReactions && reactionFile2?.file) {
        formData.append('reactionImage2', reactionFile2.file);
        if (reactionFile2.libraryId) markReactionUsed(reactionFile2.libraryId);
      }

      formData.append('payload', JSON.stringify(buildPayload(punchline.trim())));

      const res = await apiFetch(`${API_BASE}/api/memes/upload-and-generate`, {
        method: 'POST',
        body: formData
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.message || `Server error (${res.status})`);
      }

      const memeRecord = await res.json();
      clearDraft(); // it is a meme now, not a draft
      onGenerated(memeRecord);
    } catch (err) {
      console.error('Generation error:', err);
      setError(err.message || 'Failed to generate meme. Please verify backend is running.');
    } finally {
      setLoading(false);
    }
  };

  const errorRef = useRef(null);
  useEffect(() => {
    if (error && errorRef.current) errorRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [error]);

  useShortcuts([
    { keys: 'mod+enter', label: 'Generate meme', inFields: true, when: !loading, run: () => void press('create-generate') },
    // only where the preview is not already beside the form
    { keys: 'p', label: 'Show the preview', hidden: true, run: () => press('create-preview') }
  ]);

  const textDone = Boolean(topic || headline || statement || punchline);

  return (
    <div className="pb-4">
      <PageHeader
        eyebrow="Studio · manual"
        title="Create a meme"
        description="Build a meme yourself from your own pictures and words. Would you rather the engine find the pictures? Use Viral Adaptation."
        actions={
          <Button as={Link} to="/" variant="secondary" rightIcon={<ArrowRight className="h-4 w-4" />}>
            Viral Adaptation
          </Button>
        }
      />

      {/* Samples */}
      <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-lg border border-dashed border-line-strong bg-surface/60 px-4 py-3">
        <span className="inline-flex items-center gap-2 text-[13px] font-semibold">
          <Sparkles className="h-4 w-4" aria-hidden="true" /> Try a sample layout
        </span>
        <div className="flex flex-wrap gap-2">
          {SAMPLE_TEMPLATES.map(tmpl => (
            <button
              key={tmpl.id}
              type="button"
              disabled={loading}
              onClick={() => handleLoadTemplate(tmpl)}
              className="inline-flex h-9 items-center gap-2 rounded-full border border-line-strong bg-surface px-3.5 text-[13px] font-semibold transition-all hover:border-ink hover:bg-marker-soft disabled:cursor-not-allowed disabled:opacity-50"
            >
              {tmpl.name}
              <span className="text-[11px] font-normal text-muted">{tmpl.badge}</span>
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div ref={errorRef} className="mb-6">
          <Alert tone="bad" className="animate-slide-in">
            {error}
          </Alert>
        </div>
      )}

      {draftRestored && (
        <Alert
          tone="info"
          compact
          className="mb-6"
          action={
            <Button size="sm" variant="secondary" onClick={startFresh}>
              Start fresh
            </Button>
          }
        >
          <strong className="font-bold">Your unfinished words are back.</strong> Pictures can&rsquo;t be kept by the browser, so add them again.
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="min-w-0 space-y-5">
        {/* 1. Layout: chosen first, the rest of the form follows it */}
        <Step
          n={1}
          title="Layout"
          hint="Pick a meme type and the engine arranges your pictures, or pick an exact layout: one the pages use, or one you taught it."
          done={!countProblem}
        >
          <div role="radiogroup" aria-label="Layout" className="space-y-5">
            <div>
              <h3 className="mb-2 text-[12px] font-bold uppercase tracking-wide text-muted">Arranged for you</h3>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-3">
                {MEME_TYPES.map(type => (
                  <LayoutChoice
                    key={type.id}
                    active={!pick && memeType === type.id}
                    onPick={() => {
                      setMemeType(type.id);
                      setLayoutPick('');
                    }}
                    glyph={<LayoutGlyph type={type.id} />}
                    title={type.title}
                    desc={type.desc}
                  />
                ))}
              </div>
            </div>

            {catalog.pageLayouts.length > 0 && (
              <div>
                <h3 className="mb-2 text-[12px] font-bold uppercase tracking-wide text-muted">Page layouts</h3>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-3">
                  {catalog.pageLayouts.map(p => {
                    const active = pick?.kind === 'page' && pick.id === p.id;
                    const n = pictureNeed({ kind: 'page', item: p });
                    return (
                      <LayoutChoice
                        key={p.id}
                        active={active}
                        onPick={() => setLayoutPick(`page:${p.id}`)}
                        glyph={<LayoutGlyph type={p.id} />}
                        title={p.name}
                        desc={p.description}
                        need={`${n.text}${p.reactions === 2 ? ' + 2 reactions' : ''}`}
                        warn={active && Boolean(countProblem)}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-[12px] font-bold uppercase tracking-wide text-muted">Your saved layouts</h3>
                <Link to="/layouts" className="text-[12.5px] font-semibold text-ink underline decoration-marker decoration-2 underline-offset-2 hover:decoration-ink">
                  Teach it a new layout
                </Link>
              </div>
              {catalog.formats.length ? (
                <div className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-3">
                  {catalog.formats.map(f => {
                    const active = pick?.kind === 'saved' && pick.id === f.formatId;
                    return (
                      <LayoutChoice
                        key={f.formatId}
                        active={active}
                        onPick={() => setLayoutPick(`saved:${f.formatId}`)}
                        glyph={
                          f.thumbnailUrl ? (
                            <img src={`${API_BASE}${f.thumbnailUrl}`} alt="" loading="lazy" className="h-[52px] w-10 shrink-0 rounded-sm border border-line-strong bg-ink object-cover" />
                          ) : (
                            <LayoutGlyph type="custom" />
                          )
                        }
                        title={f.displayName}
                        desc={f.description}
                        need={pictureNeed({ kind: 'saved', item: f }).text}
                        warn={active && Boolean(countProblem)}
                      />
                    );
                  })}
                </div>
              ) : (
                <p className="text-[13px] text-muted">{catalog.loaded ? 'None yet. Show it an example meme on the Layouts page and it keeps the structure.' : 'Loading…'}</p>
              )}
            </div>
          </div>
        </Step>

        {/* 2. Text */}
        <Step n={2} title="Words" hint="What the meme says. Everything here is optional. The scan button next to a field reads its words from a screenshot." done={textDone}>
          <div className="space-y-5">
            <div className="grid gap-5 md:grid-cols-2">
              <Field label="Subject / topic" optional hint="For your gallery and the caption; not drawn on the meme." right={<TextFromImage field="topic" what="the topic" onText={setTopic} />}>
                {({ id }) => <Input id={id} value={topic} onChange={e => setTopic(e.target.value)} placeholder="e.g. Lord Vishnu facts / net worth comparison" />}
              </Field>
              <Field label="Top headline banner" optional hint="Shown in the header bar. Wrap words in *stars* to make them yellow." right={<TextFromImage field="headline" what="the headline" onText={setHeadline} />}>
                {({ id }) => <Input id={id} value={headline} onChange={e => setHeadline(e.target.value)} placeholder="e.g. OG CENSOR REPORT" className="font-semibold" />}
              </Field>
            </div>

            <Field label="Statement / news quote" optional hint="For Trending News memes. The AI picks the yellow words; to pick them yourself, wrap them in *stars*." right={<TextFromImage field="statement" what="the statement" onText={setStatement} />}>
              {({ id }) => (
                <Textarea id={id} rows={2} value={statement} onChange={e => setStatement(e.target.value)} placeholder="e.g. CHIRANJEEVI GAVE UP REMUNERATION FOR BHOLA SHANKAR… - PRODUCER ANIL SUNKARA" />
              )}
            </Field>

            {/* Dynamic bullet points */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[13px] font-semibold">
                  Review bullet points <span className="ml-1 font-normal text-muted">optional · for movie updates</span>
                </span>
                <Button variant="ghost" size="sm" onClick={addBulletPoint} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                  Add point
                </Button>
              </div>
              <div className="space-y-2">
                {bulletPoints.map((pt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-5 text-right font-mono text-[12px] font-semibold text-muted">{idx + 1}</span>
                    <Input value={pt} onChange={e => updateBulletPoint(idx, e.target.value)} placeholder={`Point ${idx + 1} (e.g. DECENT 1ST HALF)`} aria-label={`Bullet point ${idx + 1}`} className="!py-2" />
                    <Button variant="ghost" size="icon-sm" onClick={() => removeBulletPoint(idx)} aria-label={`Remove point ${idx + 1}`}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <Field label="Reaction tag" optional hint="A short caption on the reaction panel." right={<TextFromImage field="context" what="the reaction tag" onText={setReactionContext} />}>
                {({ id }) => <Input id={id} value={reactionContext} onChange={e => setReactionContext(e.target.value)} placeholder="e.g. * BOSS AND AKHIL or * THEATRE AUDIENCE" />}
              </Field>
              <Field
                label="Punchline"
                optional
                hint="Telugu or English. Used exactly as typed. Leave it empty for the reaction picture alone."
                right={
                  <span className="flex items-center gap-1">
                    <span className="tabular font-mono text-[12px] text-muted" aria-live="off">{punchline.length} chars</span>
                    <TextFromImage field="punchline" what="the punchline" onText={setPunchline} />
                  </span>
                }
              >
                {({ id }) => (
                  <Textarea
                    id={id}
                    rows={2}
                    value={punchline}
                    onChange={e => setPunchline(e.target.value)}
                    placeholder="e.g. చిన్న పాజిటివ్ టాక్ వచ్చినా 500 CR కొట్టే దాకా ఆగదు!"
                    className="telugu-input font-semibold"
                  />
                )}
              </Field>
            </div>
          </div>
        </Step>

        {/* 3. Subject images */}
        <Step
          n={3}
          title={`Subject images${subjectFiles.length ? ` (${subjectFiles.length})` : ''}`}
          hint={
            need
              ? `Your layout takes ${need.text}, in order: left to right, top to bottom.${rowCaptions ? ' One caption per row: type it on the left picture of each pair.' : ' Add a caption to any tile.'}`
              : 'Usually 3:4 or 2:3 portraits. Re-order them, and add a caption for each tile. Faces are kept in view when cropping, and nothing is stretched.'
          }
          done={subjectFiles.length > 0 && !countProblem}
        >
          <label
            onDragEnter={e => {
              e.preventDefault();
              setDropOver(true);
            }}
            onDragOver={e => e.preventDefault()}
            onDragLeave={() => setDropOver(false)}
            onDrop={e => {
              e.preventDefault();
              setDropOver(false);
              addSubjects(e.dataTransfer.files);
            }}
            className={cn(
              'group flex cursor-pointer flex-col items-center gap-3 rounded-lg border-2 border-dashed px-6 py-8 text-center transition-all focus-within:ring-[3px] focus-within:ring-marker',
              dropOver ? 'scale-[1.01] border-ink bg-marker-soft' : 'border-line-strong bg-paper/50 hover:border-ink hover:bg-marker-soft/50'
            )}
          >
            <input
              type="file"
              multiple
              accept={ACCEPT_PICTURES}
              className="sr-only"
              onChange={e => {
                addSubjects(e.target.files);
                e.target.value = '';
              }}
            />
            <span className="grid h-12 w-12 place-items-center rounded-md border-2 border-ink bg-marker shadow-hard-sm transition-transform group-hover:-rotate-3" aria-hidden="true">
              <Upload className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-[15px] font-semibold">{dropOver ? 'Drop them here' : subjectFiles.length ? 'Add more pictures' : 'Drop pictures here, or browse'}</span>
              <span className="mt-0.5 block text-[13px] text-muted">Select 1 to 4 or more photos: characters, movie scenes, collage items.</span>
            </span>
          </label>
          <div className="mt-2">
            <PhoneUploadButton multiple onPick={addSubjects} />
          </div>
          <form
            className="mt-2.5 flex gap-2"
            onSubmit={e => {
              e.preventDefault();
              if (subjectLink.trim()) addInstagramSubject(subjectLink.trim());
            }}
          >
            <Input
              type="url"
              inputMode="url"
              value={subjectLink}
              onChange={e => setSubjectLink(e.target.value)}
              placeholder="…or paste an Instagram post link"
              aria-label="Add the picture of an Instagram post"
              className="min-w-0 flex-1 !py-2 font-mono !text-[13px]"
              disabled={subjectLinkBusy}
            />
            <Button type="submit" variant="dark" size="sm" className="h-[42px]" loading={subjectLinkBusy} disabled={!subjectLink.trim()}>
              Add
            </Button>
          </form>

          {countProblem && (
            <Alert tone="warn" compact className="mt-4">
              {countProblem}
            </Alert>
          )}

          {subjectFiles.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface p-3">
              <div>
                <span className="text-[13px] font-semibold text-ink">Subject Framing & Fit:</span>
                <span className="ml-2 text-[12px] text-muted">
                  {subjectFit === 'contain'
                    ? 'Fit whole image (perfect for tweets, news screenshots & quotes — nothing cut off)'
                    : 'Fill & crop (standard for full-bleed photos and character portraits)'}
                </span>
              </div>
              <div className="inline-flex rounded-lg border border-line-strong bg-paper p-0.5 text-[12px] font-medium shadow-xs">
                <button
                  type="button"
                  onClick={() => setSubjectFit('cover')}
                  className={cn(
                    'rounded-md px-3 py-1 transition-all',
                    subjectFit === 'cover' ? 'bg-ink font-semibold text-paper shadow-sm' : 'text-muted hover:text-ink'
                  )}
                >
                  Fill & Crop
                </button>
                <button
                  type="button"
                  onClick={() => setSubjectFit('contain')}
                  className={cn(
                    'rounded-md px-3 py-1 transition-all',
                    subjectFit === 'contain' ? 'bg-ink font-semibold text-paper shadow-sm' : 'text-muted hover:text-ink'
                  )}
                >
                  Fit Whole Image (No Crop)
                </button>
              </div>
            </div>
          )}

          {subjectFiles.length > 0 && (
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 md:grid-cols-4">
              {subjectFiles.map((item, idx) => (
                <li
                  key={item.id}
                  onDragOver={e => {
                    if (dragFrom === null) return;
                    e.preventDefault();
                    setDragOverIndex(idx);
                  }}
                  onDrop={e => {
                    e.preventDefault();
                    dropSubject(idx);
                  }}
                  className={cn(
                    'flex animate-pop flex-col overflow-hidden rounded-lg border bg-surface transition-[opacity,box-shadow,border-color]',
                    dragFrom === idx ? 'border-line-strong opacity-50' : 'border-line-strong',
                    dragFrom !== null && dragOverIndex === idx && dragFrom !== idx && 'border-ink shadow-hard-sm'
                  )}
                >
                  <div className="relative aspect-square bg-ink">
                    <img
                      src={item.preview}
                      alt={`Subject ${idx + 1}`}
                      className={cn('h-full w-full', subjectFit === 'contain' ? 'object-contain p-1.5' : 'object-cover')}
                    />
                    <Badge tone="ink" mono size="sm" className="absolute left-2 top-2">
                      Slot {idx + 1}
                    </Badge>
                    <button
                      type="button"
                      onClick={() => removeSubject(idx)}
                      aria-label={`Remove subject ${idx + 1}`}
                      className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded bg-surface/95 text-bad shadow transition-colors hover:bg-bad hover:text-white"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="space-y-2.5 p-3">
                    {rowCaptions && idx % 2 === 1 ? (
                      <p className="flex h-[38px] items-center rounded border border-dashed border-line-strong px-2.5 text-[12px] text-muted">
                        Row caption is on picture {idx}
                      </p>
                    ) : (
                      <div className="flex items-center gap-1">
                        <Input
                          value={item.label}
                          onChange={e => updateSubjectLabel(idx, e.target.value)}
                          placeholder={rowCaptions ? `Row ${idx / 2 + 1} caption` : 'Caption (e.g. 7 GATES OF VAIKUNTAM)'}
                          aria-label={rowCaptions ? `Caption for row ${idx / 2 + 1}` : `Caption for subject ${idx + 1}`}
                          className="!py-2 !text-[13px]"
                        />
                        <TextFromImage field="label" what={rowCaptions ? `the row ${idx / 2 + 1} caption` : `the caption of subject ${idx + 1}`} onText={t => updateSubjectLabel(idx, t)} />
                      </div>
                    )}
                    <div className="flex items-center justify-between border-t border-line pt-2">
                      <span className="flex items-center gap-1 font-mono text-[11.5px] text-muted">
                        {subjectFiles.length > 1 && (
                          <span
                            draggable
                            onDragStart={e => {
                              setDragFrom(idx);
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', String(idx));
                              const tile = e.currentTarget.closest('li');
                              if (tile) e.dataTransfer.setDragImage(tile, 24, 24);
                            }}
                            onDragEnd={() => {
                              setDragFrom(null);
                              setDragOverIndex(null);
                            }}
                            title="Drag to change the order"
                            aria-hidden="true"
                            className="-ml-1 grid h-7 w-6 cursor-grab place-items-center rounded text-muted hover:bg-ink/[0.07] hover:text-ink active:cursor-grabbing"
                          >
                            <GripVertical className="h-4 w-4" />
                          </span>
                        )}
                        Order {idx + 1}
                      </span>
                      <span className="flex gap-1">
                        <Button variant="ghost" size="icon-sm" disabled={idx === 0} onClick={() => moveSubject(idx, -1)} aria-label="Move earlier">
                          <ArrowLeft className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon-sm" disabled={idx === subjectFiles.length - 1} onClick={() => moveSubject(idx, 1)} aria-label="Move later">
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Step>

        {/* 4. Reaction image */}
        <Step
          n={4}
          title={twoReactions ? 'Reaction scenes' : 'Reaction scene'}
          hint={twoReactions ? 'Two pictures side by side in the bottom panel; the punchline runs across both.' : "Usually a 16:9 cinematic scene. The panel fits the picture on its own, or set its size below."}
          done={Boolean(reactionFile) && (!twoReactions || Boolean(reactionFile2))}
        >
          <ImageDrop
            value={reactionFile}
            onChange={setReactionFile}
            onReject={m => toast.error(m)}
            icon={Film}
            title="Drop your reaction image here, or browse"
            hint="A Telugu reaction face: e.g. Rao Ramesh, Suriya, Sunil, Srikanth, Brahmanandam."
            thumbClass="h-[72px] w-32"
            note={twoReactions ? 'The left half of the bottom panel.' : 'Goes in the bottom punchline section.'}
          />
          <ReactionSize value={reactionSize} onChange={setReactionSize} layoutPercent={layoutPercent} />
          {reactionFile?.file && !twoReactions && <ReactionFraming file={reactionFile.file} framing={framing} onFraming={setFraming} onNeedsChoice={setNeedsChoice} panelHeight={framingPanelHeight} />}
          <ReactionPicker
            disabled={loading}
            punchline={punchline}
            headline={headline}
            context={reactionContext}
            onPick={({ file, image }) => {
              const item = { ...makeImageItem(file), libraryId: image.imageId };
              // a two-reaction layout: the library fills the left side first, then the right
              if (twoReactions && reactionFile && !reactionFile2) setReactionFile2(item);
              else setReactionFile(item);
            }}
          />
          {twoReactions && (
            <div className="mt-4">
              <ImageDrop
                value={reactionFile2}
                onChange={setReactionFile2}
                onReject={m => toast.error(m)}
                icon={Film}
                title="Drop the right-hand reaction picture, or browse"
                hint="Shown beside the first one."
                thumbClass="h-[72px] w-32"
                note="The right half of the bottom panel."
              />
            </div>
          )}
        </Step>

        {/* 5. Design */}
        <Step
          n={5}
          title="Style"
          hint={
            <>
              {settingsLoaded ? 'Starts from your ' : 'Defaults come from '}
              <Link to="/settings" className="font-semibold text-ink underline decoration-marker decoration-2 underline-offset-2 hover:decoration-ink">
                Settings
              </Link>
              . A change here applies to every text element of this meme only.
            </>
          }
          done
        >
          <div className="space-y-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <SelectField label="English font" value={fontFamily} onChange={setFontFamily} options={fonts.english.map(f => ({ value: f, label: f }))} />
              <SelectField label="Telugu font" value={teluguFontFamily} onChange={setTeluguFontFamily} options={fonts.telugu.map(f => ({ value: f, label: f }))} />
            </div>
            <div className="grid gap-5 sm:grid-cols-3">
              <ColorField label="Highlight colour" value={primaryTextColor} onChange={setPrimaryTextColor} />
              <ColorField label="Text colour" value={secondaryTextColor} onChange={setSecondaryTextColor} />
              <ColorField label="Outline colour" value={outlineColor} onChange={setOutlineColor} />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <NumberField label="Outline thickness" value={outlineThickness} onChange={setOutlineThickness} spec={{ min: 0, max: 24, step: 1, unit: 'px' }} />
              <NumberField label="Font size scale" value={fontSizeScale} onChange={setFontSizeScale} spec={{ min: 0.6, max: 1.6, step: 0.05 }} format={v => `${v}×`} />
            </div>
            <Segmented
              label="Canvas size"
              value={canvasPreset}
              onChange={setCanvasPreset}
              options={[
                { value: 'portrait_4_5', label: '4:5', hint: '1080 × 1350' },
                { value: 'square_1_1', label: '1:1', hint: '1080 × 1080' },
                { value: 'story_9_16', label: '9:16', hint: '1080 × 1920' }
              ]}
            />
            <Segmented
              label="Logo"
              value={logoPlace}
              onChange={setLogoPlace}
              options={[
                { value: '', label: 'As in Settings' },
                { value: 'auto', label: 'Automatic', hint: 'Centre, above the text' },
                { value: 'top-left', label: 'Top left' },
                { value: 'top-right', label: 'Top right' },
                { value: 'bottom-left', label: 'Bottom left' },
                { value: 'bottom-right', label: 'Bottom right' },
                { value: 'none', label: 'No logo' }
              ]}
              columns="grid-cols-2 sm:grid-cols-4"
            />
          </div>
        </Step>
      </div>

      {/* Large screens: the meme beside the form, following you down it */}
      <aside className="hidden lg:sticky lg:top-8 lg:block" aria-label="Preview">
        <LivePreview preview={preview} reason={previewReason} />
      </aside>
      </div>

      {/* Generate bar */}
      <div className="sticky bottom-[84px] z-30 mt-6 flex items-center justify-between gap-3 rounded-lg border-2 border-ink bg-surface p-3 shadow-hard sm:p-3.5 md:bottom-6">
        {/* the count is for roomy screens; on a phone the two buttons need the whole bar. An offline notice always shows. */}
        <p className={cn('min-w-0 text-[13px]', net.ok ? 'hidden text-muted sm:block' : 'font-semibold text-bad')}>
          {net.ok ? (
            <>
              <strong className="tabular font-mono text-ink">{subjectFiles.length}</strong> subject {subjectFiles.length === 1 ? 'image' : 'images'} + <strong className="tabular font-mono text-ink">{(reactionFile ? 1 : 0) + (twoReactions && reactionFile2 ? 1 : 0)}</strong> reaction {twoReactions ? 'images' : 'image'}
            </>
          ) : (
            net.reason
          )}
        </p>
        <div className={cn('flex min-w-0 items-center gap-2', net.ok ? 'w-full sm:w-auto' : 'shrink-0')}>
          <Button variant="secondary" size="lg" className="shrink-0 lg:hidden" onClick={() => setPreviewOpen(true)} leftIcon={<Eye className="h-[18px] w-[18px]" />} aria-label="Show the preview" data-key-action="create-preview">
            Preview
          </Button>
          <Button variant="primary" size="lg" className="min-w-0 flex-1 sm:flex-none" loading={loading} disabled={!net.ok} onClick={handleGenerate} leftIcon={<Wand2 className="h-[18px] w-[18px]" />} data-key-action="create-generate" aria-keyshortcuts="Control+Enter Meta+Enter">
            {loading ? 'Making the meme…' : 'Generate meme'}
            {!loading && <KeyCaps keys="mod+enter" tone="marker" className="ml-1 hidden opacity-80 sm:inline-flex" />}
          </Button>
        </div>
      </div>

      {/* Phones: the same preview as a sheet */}
      <Dialog open={previewOpen} onClose={() => setPreviewOpen(false)} title="Preview" description="Your meme, drawn the way it will be made." size="md" bodyClassName="!p-0">
        <LivePreview preview={preview} reason={previewReason} className="!rounded-none !border-0 !shadow-none" />
      </Dialog>
    </div>
  );
}
