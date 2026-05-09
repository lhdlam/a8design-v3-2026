
import React, { useState, useCallback, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom/client';
import type { 
    RenderHistoryItem, SourceImage, EditHistoryItem, 
    ImageEditorState, VirtualTourState, ImproveRenderState, ImproveRenderSubState,
    MergeFurnitureState, ChangeMaterialState, CropToEditState, ReplaceModelState,
    UtilitiesState, MoodBoardState, VideoUtilityState, MapTo3DState, InsertBuildingState,
    CharacterSyncState, ModelConfig, UpscaleState, PerspectiveSyncState, NoteEditState,
    CanvasState, ColorizeFloorplanState, AddObjectState
} from './types';
import { generateImages, upscaleImage, analyzeFloorplan, analyzeMasterplan, analyze3DFloorplan } from './services/geminiService';
import { Icon } from './components/icons';
import { ImageEditor } from './components/ImageEditor';
import { UtilitiesTab } from './components/UtilitiesTab';
import { PerspectiveSyncUtility } from './components/PerspectiveSyncUtility';
import { CharacterSyncUtility } from './components/CharacterSyncUtility';
import { ImproveRenderTab } from './components/ImproveRenderTab';
import { MergeFurnitureTab } from './components/MergeFurnitureTab';
import { ChangeMaterialTab } from './components/ChangeMaterialTab';
import { UpscaleTab } from './components/UpscaleTab';
import { CropToEditTab } from './components/CropToEditTab';
import { ReplaceModelTab } from './components/ReplaceModelTab';
import { NoteEditTab } from './components/NoteEditTab';
import { ImageAdjustmentModal } from './components/ImageAdjustmentModal';
import { CanvasTab } from './components/CanvasTab';
import { AddObjectTab } from './components/AddObjectTab';

type RenderTab = 'exterior' | 'interior' | 'floorplan' | 'masterplan' | '3d_floorplan';
type AppTab = 'render' | 'perspective_sync' | 'edit' | 'utilities' | 'improve_render' | 'upscale' | 'canvas';
type EditType = 'add_remove' | 'change_material' | 'crop_to_edit' | 'replace_model' | 'note_edit' | 'add_object';
type Theme = 'dark' | 'light' | 'orange' | 'green' | 'christmas' | 'tet' | 'beach';
type SketchStyle = 'watercolor' | 'pencil' | 'oil';
type SyncType = 'architectural' | 'character';

interface RenderTabState {
  sourceImage: SourceImage | null;
  referenceImage: SourceImage | null;
  generatedImages: string[];
  selectedImageIndex: number;
  // Interior specific
  interiorSketchImage?: SourceImage | null;
  isGeneratingSketch?: boolean;
  interiorFunction?: string;
  interiorCustomFunction?: string;
  interiorStyle?: string;
  interiorCustomStyle?: string;
  interiorLighting?: string;
  interiorCustomLighting?: string;
  interiorCustomPrompt?: string;
  // Floorplan specific
  isAnalyzingFloorplan?: boolean;
  // Masterplan specific
  isAnalyzingMasterplan?: boolean;
  // 3D Floorplan specific
  isAnalyzing3DFloorplan?: boolean;
  floorplan3DBuildingStyle?: string;
  floorplan3DStyle?: string;
  floorplan3DLighting?: string;
  floorplan3DViewType?: string;
}

const initialTabState: RenderTabState = {
  sourceImage: null,
  referenceImage: null,
  generatedImages: [],
  selectedImageIndex: 0,
  interiorSketchImage: null,
  isGeneratingSketch: false,
  isAnalyzingFloorplan: false,
  isAnalyzingMasterplan: false,
  isAnalyzing3DFloorplan: false,
};

const floorplan3DViewOptions = [
    { value: 'Isometric', label: 'Phối cảnh Trục đo (Isometric)' },
    { value: 'Top-down', label: 'Top-down View' }
];

const ImageViewerModal: React.FC<{ images: string[]; startIndex: number; onClose: () => void }> = ({ images, startIndex, onClose }) => {
    const [currentIndex, setCurrentIndex] = useState(startIndex);
    
    // Handle Escape key to close
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    return (
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center">
            <button onClick={onClose} className="absolute top-4 right-4 text-white p-2 hover:bg-white/10 rounded-full"><Icon name="x-mark" className="w-8 h-8" /></button>
            <div className="flex-1 w-full flex items-center justify-center relative px-12">
                {currentIndex > 0 && <button onClick={() => setCurrentIndex(i => i - 1)} className="absolute left-4 text-white p-2 hover:bg-white/10 rounded-full"><Icon name="chevron-left" className="w-8 h-8" /></button>}
                <img src={images[currentIndex]} alt={`View ${currentIndex}`} className="max-h-[85vh] max-w-full object-contain shadow-2xl" />
                {currentIndex < images.length - 1 && <button onClick={() => setCurrentIndex(i => i + 1)} className="absolute right-4 text-white p-2 hover:bg-white/10 rounded-full"><Icon name="chevron-right" className="w-8 h-8" /></button>}
            </div>
            <div className="h-24 w-full flex gap-2 overflow-x-auto p-4 justify-center">
                {images.map((img, idx) => (
                    <button key={idx} onClick={() => setCurrentIndex(idx)} className={`flex-shrink-0 h-full aspect-square border-2 rounded-md overflow-hidden ${idx === currentIndex ? 'border-[var(--bg-interactive)]' : 'border-transparent opacity-50'}`}>
                        <img src={img} alt="" className="w-full h-full object-cover" />
                    </button>
                ))}
            </div>
        </div>
    );
};

// --- MODERN SPINNER COMPONENT ---
const ModernSpinner = () => (
  <div className="flex flex-col items-center justify-center p-6 bg-[var(--bg-surface-1)]/80 backdrop-blur-sm rounded-xl border border-[var(--border-1)] shadow-2xl">
    <div className="relative w-20 h-20">
      {/* Outer Ring */}
      <div className="absolute inset-0 rounded-full border-4 border-[var(--bg-surface-3)] opacity-30"></div>
      <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-[var(--text-accent)] animate-spin"></div>
      
      {/* Inner Ring */}
      <div className="absolute inset-3 rounded-full border-4 border-[var(--bg-surface-3)] opacity-30"></div>
      <div className="absolute inset-3 rounded-full border-4 border-transparent border-b-[var(--bg-interactive)] animate-spin [animation-duration:1.5s]"></div>
      
      {/* Center Icon */}
      <div className="absolute inset-0 flex items-center justify-center">
         <Icon name="sparkles" className="w-6 h-6 text-[var(--text-primary)] animate-pulse" />
      </div>
    </div>
    
    <div className="mt-4 text-center">
        <h3 className="text-lg font-bold text-[var(--text-primary)] tracking-widest animate-pulse">RENDERING</h3>
        <p className="text-xs text-[var(--text-secondary)] mt-1">AI đang kiến tạo không gian...</p>
    </div>
  </div>
);

// --- QUICK TRANSFER BAR ---
const QuickTransferBar: React.FC<{
    activeType: EditType;
    currentImage: SourceImage | null;
    onTransfer: (target: EditType) => void;
}> = ({ activeType, currentImage, onTransfer }) => {
    if (!currentImage) return null;
    
    const tools: {id: EditType, label: string, icon: string}[] = [
        { id: 'add_remove', label: 'Sửa Tổng Thể', icon: 'brush' },
        { id: 'crop_to_edit', label: 'Crop Sửa', icon: 'cursor-arrow-rays' },
        { id: 'replace_model', label: 'Thay Model', icon: 'cube' },
        { id: 'add_object', label: 'Thêm Đối Tượng', icon: 'users' },
        { id: 'change_material', label: 'Đổi Vật Liệu', icon: 'arrows-right-left' },
        { id: 'note_edit', label: 'Ghi Chú', icon: 'pencil' },
    ];

    return (
        <div className="flex items-center gap-3 mb-6 p-2 bg-[var(--bg-surface-2)] rounded-lg overflow-x-auto border border-[var(--border-2)] animate-fade-in shadow-md w-max mx-auto max-w-full">
            <span className="text-xs font-bold text-[var(--text-secondary)] whitespace-nowrap px-2 flex items-center gap-1">
                <Icon name="arrow-right-circle" className="w-4 h-4" />
                Chuyển ảnh này sang:
            </span>
            {tools.filter(t => t.id !== activeType).map(t => (
                <button
                    key={t.id}
                    onClick={() => onTransfer(t.id)}
                    className="flex items-center gap-2 px-3 py-1.5 bg-[var(--bg-surface-3)] hover:bg-[var(--bg-interactive)] text-[var(--text-primary)] hover:text-white rounded-md text-xs font-medium transition-colors whitespace-nowrap border border-[var(--border-1)] hover:border-transparent"
                >
                    <Icon name={t.icon} className="w-3 h-3" />
                    {t.label}
                </button>
            ))}
        </div>
    );
};

const ModelSelector: React.FC<{
  config: ModelConfig;
  onChange: (newConfig: ModelConfig) => void;
}> = ({ config, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);

  const res = (config.resolution || "2K") as "1K" | "2K" | "4K";

  const togglePro = () => {
    const next = !config.usePro;
    if (next) {
      onChange({ ...config, usePro: true, resolution: config.resolution || "2K" });
    } else {
      onChange({ ...config, usePro: false });
      setIsOpen(false);
    }
  };

  const pickRes = (r: "1K" | "2K" | "4K") => {
    onChange({ ...config, usePro: true, resolution: r });
    setIsOpen(false);
  };

  return (
    <div className="relative inline-flex items-center gap-2 z-40">
      {/* PRO pill */}
      <button
        onClick={togglePro}
        className="px-2.5 py-1 rounded-md text-[11px] font-extrabold border transition-colors shadow-md"
        style={{
          background: config.usePro ? "rgba(180,120,255,0.35)" : "rgba(255,255,255,0.08)",
          borderColor: config.usePro ? "rgba(180,120,255,0.55)" : "rgba(255,255,255,0.14)",
          color: config.usePro ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.75)",
          backdropFilter: "blur(10px)",
          WebkitBackdropFilter: "blur(10px)",
        }}
        aria-pressed={config.usePro}
        aria-label="Toggle Pro"
        title="Pro"
      >
        PRO
      </button>

      {/* Resolution dropdown button */}
      <div className="relative">
        <button
          onClick={() => {
            if (!config.usePro) return; // ✅ không active thì không click
            setIsOpen((v) => !v);
          }}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-bold transition-colors shadow-md"
          style={{
            background: "rgba(255,255,255,0.08)",
            borderColor: "rgba(255,255,255,0.14)",
            color: "rgba(255,255,255,0.9)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            opacity: config.usePro ? 1 : 0.45, // ✅ disabled look
            cursor: config.usePro ? "pointer" : "not-allowed",
          }}
          aria-disabled={!config.usePro}
          title={config.usePro ? "Select resolution" : "Enable PRO to choose"}
        >
          <span>{res}</span>
          <Icon name={isOpen ? "chevron-up" : "chevron-down"} className="w-3.5 h-3.5 opacity-80" />
        </button>

        {/* dropdown */}
        {isOpen && config.usePro && (
          <div
            className="absolute right-0 mt-1 w-[56px] rounded-md border shadow-2xl overflow-hidden"
            style={{
              background: "rgba(255,255,255,0.92)",
              borderColor: "rgba(0,0,0,0.08)",
            }}
          >
            {(["1K", "2K", "4K"] as const).map((r) => (
              <button
                key={r}
                onClick={() => pickRes(r)}
                className="w-full px-2 py-1.5 text-left text-[11px] font-bold transition-colors"
                style={{
                  color: "rgba(0,0,0,0.85)",
                  background: res === r ? "rgba(0,0,0,0.06)" : "transparent",
                }}
                onMouseEnter={(e) => {
                  if (res !== r) (e.currentTarget.style.background = "rgba(0,0,0,0.04)");
                }}
                onMouseLeave={(e) => {
                  if (res !== r) (e.currentTarget.style.background = "transparent");
                }}
              >
                {r}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};



const QuickLinkButton: React.FC<{
  label: string;
  icon: string;
  onClick: () => void;
}> = ({ label, icon, onClick }) => (
  <button
    onClick={onClick}
    className="group relative flex flex-col items-center justify-center transition-all duration-300"
  >
    <div className="p-2.5 bg-[var(--bg-surface-3)]/60 border border-[var(--border-2)] rounded-full group-hover:bg-[var(--bg-interactive)]/20 group-hover:border-[var(--border-interactive)] group-hover:scale-110 transition-all duration-300">
      <Icon name={icon} className="w-5 h-5 text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]" />
    </div>
    <span className="absolute top-full mt-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300 text-[10px] font-semibold tracking-wide text-[var(--text-primary)] bg-black/60 px-2 py-1 rounded whitespace-nowrap backdrop-blur-sm pointer-events-none transform translate-y-1 group-hover:translate-y-0">
      {label}
    </span>
  </button>
);

const SantaHat = () => (
    <svg
      width="80"
      height="80"
      viewBox="0 0 100 100"
      className="absolute -top-16 -right-9 transform rotate-[25deg] drop-shadow-lg pointer-events-none"
      style={{ filter: 'drop-shadow(2px 2px 2px rgba(0,0,0,0.5))' }}
    >
      <path
        d="M20,80 Q50,30 80,80 L90,90 A20,20 0 0,1 70,100 L30,100 A20,20 0 0,1 10,90 Z"
        fill="#fff"
      />
      <path
        d="M20,80 Q50,30 80,80 Z"
        fill="#B91C1C"
      />
      <circle cx="85" cy="75" r="15" fill="#fff" />
    </svg>
);

const ApricotBlossom = () => (
    <svg 
      width="70" 
      height="70" 
      viewBox="0 0 100 100" 
      className="absolute -top-10 -right-8 transform rotate-[15deg] pointer-events-none"
      style={{ filter: 'drop-shadow(3px 3px 3px rgba(0,0,0,0.4))' }}
    >
        <defs>
            <radialGradient id="blossomGradient" cx="50%" cy="50%" r="50%">
                <stop offset="20%" stopColor="#FEF3C7" /> {/* amber-100 */}
                <stop offset="90%" stopColor="#FBBF24" /> {/* amber-400 */}
                <stop offset="100%" stopColor="#D97706" /> {/* amber-600 */}
            </radialGradient>
             <filter id="blossomGlow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur in="SourceAlpha" stdDeviation="2" result="blur" />
                <feFlood floodColor="#FBBF24" floodOpacity="0.7" result="color" />
                <feComposite in="color" in2="blur" operator="in" result="glow" />
                <feMerge>
                    <feMergeNode in="glow" />
                    <feMergeNode in="SourceGraphic" />
                </feMerge>
            </filter>
        </defs>
        
        <g style={{ filter: 'url(#blossomGlow)' }}>
            <path d="M50,45 C35,30 30,15 50,5 C70,15 65,30 50,45 Z" fill="url(#blossomGradient)" transform="rotate(0, 50, 50)" />
            <path d="M50,45 C35,30 30,15 50,5 C70,15 65,30 50,45 Z" fill="url(#blossomGradient)" transform="rotate(72, 50, 50)" />
            <path d="M50,45 C35,30 30,15 50,5 C70,15 65,30 50,45 Z" fill="url(#blossomGradient)" transform="rotate(144, 50, 50)" />
            <path d="M50,45 C35,30 30,15 50,5 C70,15 65,30 50,45 Z" fill="url(#blossomGradient)" transform="rotate(216, 50, 50)" />
            <path d="M50,45 C35,30 30,15 50,5 C70,15 65,30 50,45 Z" fill="url(#blossomGradient)" transform="rotate(288, 50, 50)" />

            <circle cx="50" cy="50" r="12" fill="#B45309" /> {/* amber-800 */}
            <circle cx="50" cy="50" r="8" fill="#F59E0B" /> {/* amber-500 */}
        </g>
    </svg>
);


const LandingPage: React.FC<{
  onEnter: () => void;
  onQuickLink: (tab: AppTab | RenderTab) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  lang: "vi" | "en";
  toggleLanguage: () => void;
}> = ({ onEnter, onQuickLink, theme, setTheme, lang, toggleLanguage }) => {

  const [isExiting, setIsExiting] = useState(false);

  const handleEnter = () => {
    setIsExiting(true);
    setTimeout(onEnter, 500); // Match animation duration
  };

  const handleQuickLinkClick = (tab: AppTab | RenderTab) => {
    setIsExiting(true);
    setTimeout(() => onQuickLink(tab), 500); // Match animation duration
  };
  
  const themes: { name: Theme; color: string; title: string }[] = [
      { name: 'christmas', color: 'bg-red-600', title: 'Christmas' },
      { name: 'tet', color: 'bg-amber-400', title: 'Tết' },
      { name: 'dark', color: 'bg-slate-700', title: 'Dark' },
      { name: 'light', color: 'bg-slate-200', title: 'Light' },
      { name: 'beach', color: 'bg-cyan-400', title: 'Beach' },
      { name: 'orange', color: 'bg-orange-500', title: 'Orange' },
      { name: 'green', color: 'bg-lime-500', title: 'Green' },
  ];

  return (
    <div className={`fixed inset-0 flex flex-col items-center justify-center p-8 z-50 transition-opacity duration-500 ${isExiting ? 'opacity-0' : 'opacity-100'}`}>
        <header className="absolute top-0 left-0 right-0 p-6 z-10">
        <div className="max-w-6xl mx-auto flex justify-center items-center gap-6 md:gap-8 relative">
            <QuickLinkButton label="Render" icon="photo" onClick={() => handleQuickLinkClick('exterior')} />
            <QuickLinkButton label="Cải thiện" icon="beaker" onClick={() => handleQuickLinkClick('improve_render')} />
            <QuickLinkButton label="Upscale" icon="arrows-pointing-out" onClick={() => handleQuickLinkClick('upscale')} />
            <QuickLinkButton label="Đồng bộ" icon="viewfinder" onClick={() => handleQuickLinkClick('perspective_sync')} />
            <QuickLinkButton label="Chỉnh sửa" icon="brush" onClick={() => handleQuickLinkClick('edit')} />
            <QuickLinkButton label="Tiện ích" icon="bookmark" onClick={() => handleQuickLinkClick('utilities')} />
            <QuickLinkButton label="Canvas" icon="squares-plus" onClick={() => handleQuickLinkClick('canvas')} />

             <button
  onClick={toggleLanguage}
  className="absolute top-full mt-3"
  style={{ left: "50%", transform: "translateX(-50%)" }}
  aria-label="Toggle language"
>
  <div
    className="relative w-[68px] h-[30px] rounded-full border backdrop-blur-md transition-all"
    style={{
      background: "rgba(255,255,255,0.10)",
      borderColor: "rgba(255,255,255,0.22)",
      boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
    }}
  >
    {/* active fill */}
    <div
      className="absolute inset-[3px] rounded-full transition-all duration-300"
      style={{
        background:
          lang === "en"
            ? "rgba(255,255,255,0.18)"
            : "rgba(0,0,0,0.12)",
      }}
    />

    {/* knob */}
    <div
      className="absolute top-[4px] left-[4px] w-[22px] h-[22px] rounded-full transition-transform duration-300"
      style={{
        transform: lang === "vi" ? "translateX(0px)" : "translateX(36px)",
        background: "rgba(255,255,255,0.92)",
        boxShadow: "0 6px 14px rgba(0,0,0,0.28)",
      }}
    />

    {/* text */}
    <div className="absolute inset-0 flex items-center justify-between px-2 text-[10px] font-semibold">
      <span style={{ color: lang === "vi" ? "white" : "rgba(255,255,255,0.55)" }}>
        VI
      </span>
      <span style={{ color: lang === "en" ? "white" : "rgba(255,255,255,0.55)" }}>
        EN
      </span>
    </div>
  </div>
</button>


        </div>
        </header>

      
      <main className="flex flex-col items-center justify-center text-center z-10">
        
        <div className="relative inline-block">
            <h1 className="text-5xl md:text-7xl font-bold tracking-wider uppercase font-montserrat text-white">
            A8DESIGN<span className="text-[var(--text-accent)]">.WORK</span>
            </h1>
            {theme === 'christmas' && <SantaHat />}
            {theme === 'tet' && <ApricotBlossom />}
        </div>
        <p className="mt-2 max-w-3xl text-xl md:text-2xl font-medium text-[var(--text-secondary)] leading-relaxed tracking-wide">
          Dịch vụ render AI hàng đầu Việt Nam
        </p>
        <button
          onClick={handleEnter}
          className="mt-12 bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] text-white font-bold py-3 px-10 rounded-full text-lg flex items-center gap-2 transition-transform duration-300 ease-in-out hover:scale-105 shadow-[0_0_20px_rgba(220,38,38,0.5)]"
        >
          Vào App <span className="text-2xl leading-none">&rsaquo;</span>
        </button>
      </main>

       <footer className="absolute bottom-6 text-xs text-[var(--text-secondary)] z-10 w-full px-8">
          <div className="max-w-md mx-auto flex flex-col items-center gap-4">
            <div className="flex items-center gap-3 bg-[var(--bg-surface-1)]/50 backdrop-blur-sm p-2 rounded-full shadow-lg">
              {themes.map((th) => (
                <button
                  key={th.name}
                  onClick={() => setTheme(th.name)}
                  className={`w-6 h-6 rounded-full ${th.color} transition-transform duration-200 hover:scale-110 focus:outline-none ${
                    theme === th.name ? 'ring-2 ring-offset-2 ring-white ring-offset-[var(--bg-gradient-end)]' : ''
                  }`}
                  aria-label={`Select ${th.name} theme`}
                  title={th.title}
                />
              ))}
            </div>
          </div>
       </footer>
    </div>
  );
};

// Reusable Components
const Section: React.FC<{ title: string; children: React.ReactNode; titleExtra?: React.ReactNode }> = ({ title, children, titleExtra }) => (
  <div className="bg-[var(--bg-surface-1)] backdrop-blur-lg border border-[var(--border-1)] shadow-2xl shadow-[var(--shadow-color)] p-6 rounded-xl">
    <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">{title}</h2>
        {titleExtra}
    </div>
    {children}
  </div>
);

const TabButton = React.forwardRef<HTMLButtonElement, { label: string; icon: string; isActive: boolean; onClick: () => void }>(
  ({ label, icon, isActive, onClick }, ref) => (
    <button
      ref={ref}
      onClick={onClick}
      className={`relative z-10 flex items-center gap-2 px-6 py-2.5 rounded-full font-bold text-sm transition-all duration-300 ${
        isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
      }`}
    >
      <Icon name={icon} className={`w-4 h-4 transition-transform duration-300 ${isActive ? 'scale-110' : ''}`} />
      {label}
    </button>
  )
);
TabButton.displayName = 'TabButton';

const ImageUpload: React.FC<{
  sourceImage: SourceImage | null;
  onImageUpload: (image: SourceImage) => void;
  onRemove: () => void;
}> = ({ sourceImage, onImageUpload, onRemove }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const processFile = (file: File) => {
    if (file && file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const base64 = (e.target?.result as string).split(',')[1];
            if (base64) {
              onImageUpload({ base64, mimeType: file.type });
            }
        };
        reader.readAsDataURL(file);
    } else {
        alert("Vui lòng tải lên một tệp ảnh hợp lệ (PNG, JPG, WEBP).");
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) processFile(file);
  };

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setIsDraggingOver(true); }}
      onDragLeave={(e) => { e.preventDefault(); setIsDraggingOver(false); }}
      onDrop={(e) => { e.preventDefault(); setIsDraggingOver(false); if(e.dataTransfer.files[0]) processFile(e.dataTransfer.files[0]); }}
      className={`relative group border-2 border-dashed rounded-lg p-4 flex items-center justify-center h-64 mb-4 transition-colors cursor-pointer ${isDraggingOver ? 'border-[var(--border-interactive)] bg-[var(--bg-surface-2)]' : 'border-[var(--border-2)] hover:border-[var(--border-interactive)]'}`}
      onClick={() => !sourceImage && fileInputRef.current?.click()}
    >
      {sourceImage ? (
        <>
          <img src={`data:${sourceImage.mimeType};base64,${sourceImage.base64}`} alt="Source" className="max-h-full max-w-full object-contain rounded" />
          <button onClick={(e) => { e.stopPropagation(); onRemove(); }} className="absolute top-2 right-2 bg-black/60 text-white p-2 rounded-full hover:bg-red-600 transition-colors">
            <Icon name="trash" className="w-5 h-5" />
          </button>
        </>
      ) : (
        <div className="text-center text-[var(--text-secondary)] pointer-events-none">
          <Icon name="photo" className="w-12 h-12 mx-auto mb-2 opacity-50" />
          <p>Kéo thả hoặc nhấp để tải ảnh lên</p>
          <p className="text-xs text-[var(--text-tertiary)] mt-1">PNG, JPG, WEBP</p>
        </div>
      )}
      <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept="image/png, image/jpeg, image/webp" />
    </div>
  );
};

const ReferenceImageUpload: React.FC<{
  image: SourceImage | null;
  onUpload: (image: SourceImage) => void;
  onRemove: () => void;
}> = ({ image, onUpload, onRemove }) => {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isDraggingOver, setIsDraggingOver] = useState(false);
    
    const processFile = (file: File) => {
        if (file && file.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onload = (e) => {
                const base64 = (e.target?.result as string).split(',')[1];
                if (base64) onUpload({ base64, mimeType: file.type });
            };
            reader.readAsDataURL(file);
        }
    };

    const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingOver(true);
    };

    const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingOver(false);
    };

    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file) {
            processFile(file);
        }
    };

    return (
        <div className="mb-4">
            <label className="block text-sm font-medium text-[var(--text-secondary)] mb-2">Ảnh tham khảo (Style/Structure)</label>
            <div 
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => !image && fileInputRef.current?.click()}
                className={`relative border-2 border-dashed rounded-lg h-24 flex items-center justify-center cursor-pointer transition-colors 
                    ${isDraggingOver ? 'border-[var(--border-interactive)] bg-[var(--bg-surface-2)]' : 'border-[var(--border-2)] hover:border-[var(--border-interactive)]'}
                    ${image ? 'border-solid border-[var(--border-interactive)]' : ''}`}
            >
                {image ? (
                    <>
                        <img src={`data:${image.mimeType};base64,${image.base64}`} className="h-full object-contain rounded" alt="Reference" />
                        <button onClick={(e) => { e.stopPropagation(); onRemove(); }} className="absolute top-1 right-1 bg-black/50 text-white p-1 rounded-full hover:bg-red-600"><Icon name="x-mark" className="w-3 h-3"/></button>
                    </>
                ) : (
                    <span className="text-xs text-[var(--text-tertiary)] flex items-center gap-1"><Icon name="photo" className="w-4 h-4"/> {isDraggingOver ? 'Thả ảnh vào đây' : 'Tải ảnh tham khảo'}</span>
                )}
                <input type="file" ref={fileInputRef} onChange={(e) => e.target.files?.[0] && processFile(e.target.files[0])} className="hidden" accept="image/*" />
            </div>
        </div>
    );
}

const ResultDisplay: React.FC<{
    sourceImage: SourceImage | null;
    images: string[];
    isLoading: boolean;
    onUpscale: (index: number, res: '2k' | '4k') => void;
    upscalingIndex: number | null;
    onEditRequest: (url: string) => void;
    selectedImageIndex: number;
    onSelectImageIndex: (index: number) => void;
    onChangeAngle: (index: number) => void;
    onFullscreen: (index: number) => void;
    onCreateVideoRequest: (url: string) => void;
    onAdjustRequest: (url: string) => void;
    showChangeAngleButton?: boolean;
}> = ({ sourceImage, images, isLoading, onUpscale, upscalingIndex, onEditRequest, selectedImageIndex, onSelectImageIndex, onChangeAngle, onFullscreen, onCreateVideoRequest, onAdjustRequest, showChangeAngleButton = false }) => {
    if (!sourceImage && images.length === 0 && !isLoading) {
        return (
            <div className="bg-[var(--bg-surface-1)] border border-[var(--border-1)] rounded-xl h-full min-h-[500px] flex flex-col items-center justify-center text-[var(--text-tertiary)]">
                <Icon name="photo" className="w-24 h-24 mb-4 opacity-20" />
                <p className="text-lg">Kết quả render sẽ hiển thị ở đây</p>
            </div>
        );
    }

    const currentImage = images[selectedImageIndex];

    return (
        <div className="bg-[var(--bg-surface-1)] border border-[var(--border-1)] rounded-xl p-6 shadow-xl h-full flex flex-col">
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-semibold text-[var(--text-primary)]">Kết Quả</h2>
                {images.length > 0 && <span className="text-sm text-[var(--text-secondary)]">{selectedImageIndex + 1} / {images.length}</span>}
            </div>
            
            <div className={`flex-grow bg-black/20 rounded-lg relative overflow-hidden min-h-[75vh] group ${
                isLoading ? "flex items-center justify-center" : ""
              }`}
            >
              {isLoading ? (
                <ModernSpinner />
              ) : currentImage ? (
                <>
                  <img src={currentImage} alt="Result" className="w-full h-full object-contain shadow-lg" />

                  <div className="absolute top-4 right-4 flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                    <button onClick={() => onFullscreen(selectedImageIndex)} className="p-2 bg-black/60 text-white rounded-md hover:bg-black/80" title="Phóng to">
                      <Icon name="arrows-expand" className="w-5 h-5" />
                    </button>
                    <button onClick={() => onEditRequest(currentImage)} className="p-2 bg-black/60 text-white rounded-md hover:bg-black/80" title="Chỉnh sửa">
                      <Icon name="brush" className="w-5 h-5" />
                    </button>
                    {showChangeAngleButton && (
                      <button onClick={() => onChangeAngle(selectedImageIndex)} className="p-2 bg-black/60 text-white rounded-md hover:bg-black/80" title="Đổi góc chụp">
                        <Icon name="viewfinder" className="w-5 h-5" />
                      </button>
                    )}
                    <button onClick={() => onCreateVideoRequest(currentImage)} className="p-2 bg-black/60 text-white rounded-md hover:bg-black/80" title="Tạo Video">
                      <Icon name="film" className="w-5 h-5" />
                    </button>
                    <button onClick={() => onAdjustRequest(currentImage)} className="p-2 bg-black/60 text-white rounded-md hover:bg-black/80" title="Chỉnh màu">
                      <Icon name="adjustments" className="w-5 h-5" />
                    </button>
                    <a href={currentImage} download={`render-${Date.now()}.png`} className="p-2 bg-black/60 text-white rounded-md hover:bg-black/80" title="Tải về">
                      <Icon name="download" className="w-5 h-5" />
                    </a>
                  </div>

                  <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-3 opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
                </>
              ) : null}
            </div>


            {images.length > 1 && (
                <div className="flex gap-2 mt-4 overflow-x-auto pb-2">
                    {images.map((img, idx) => (
                        <button 
                            key={idx} 
                            onClick={() => onSelectImageIndex(idx)}
                            className={`relative w-20 h-20 flex-shrink-0 rounded-md overflow-hidden border-2 transition-all ${selectedImageIndex === idx ? 'border-[var(--bg-interactive)]' : 'border-transparent opacity-60 hover:opacity-100'}`}
                        >
                            <img src={img} className="w-full h-full object-cover" alt={`Thumb ${idx}`} />
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

const HistoryPanel: React.FC<{
    title: string;
    history: RenderHistoryItem[];
    onClear: () => void;
    onSelect: (item: RenderHistoryItem) => void;
    emptyText?: string;
}> = ({ title, history, onClear, onSelect, emptyText = "Chưa có lịch sử." }) => {
    return (
        <div className="bg-[var(--bg-surface-1)] border border-[var(--border-1)] rounded-xl p-6 shadow-xl max-h-[500px] flex flex-col">
            <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-[var(--text-primary)]">{title}</h3>
                {history.length > 0 && (
<button
  type="button"
 
  onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
  onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); onClear(); }}
  onTouchEnd={(e) => { e.preventDefault(); e.stopPropagation(); onClear(); }}
  onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClear(); }}
  className="relative z-50 cursor-pointer pointer-events-auto text-[var(--text-danger)] text-sm hover:underline flex items-center gap-1"
>
  <Icon name="trash" className="w-4 h-4" />
  Xóa
</button>


)}

            </div>
              <div className="overflow-x-auto custom-scrollbar flex-grow pb-2">
                {history.length === 0 ? (
                  <p className="text-[var(--text-tertiary)] text-center text-sm py-4">{emptyText}</p>
                ) : (
                  <div className="flex gap-4 min-w-max">
                    {history.map(item => (
                      <div
                        key={item.id}
                        onClick={() => onSelect(item)}
                        className="w-[260px] flex-shrink-0 bg-[var(--bg-surface-2)] p-3 rounded-lg cursor-pointer hover:bg-[var(--bg-surface-3)] transition-colors border border-[var(--border-2)] group"
                      >
                        <div className="mb-3">
  {(() => {
    const imgs = item.images ?? [];
    const hero = imgs[0];
    const more = Math.max(0, imgs.length - 1);

    if (!hero) {
      return (
        <div className="w-full h-[150px] rounded-lg bg-black/20 flex items-center justify-center text-xs text-[var(--text-tertiary)]">
          No image
        </div>
      );
    }

    return (
      <div className="relative w-full h-[150px] rounded-lg overflow-hidden bg-black/20">
        <img
          src={hero}
          alt="History thumbnail"
          className="w-full h-full object-cover"
          loading="lazy"
        />

        {/* badge số lượng ảnh trong 1 lần render */}
        {more > 0 && (
          <div className="absolute top-2 left-2 px-2 py-1 rounded-md text-[11px] font-bold bg-black/60 text-white">
            +{more}
          </div>
        )}

        {/* hint nhỏ góc phải dưới */}
        <div className="absolute bottom-2 right-2 px-2 py-1 rounded-md text-[10px] bg-black/50 text-white opacity-80">
          {imgs.length} ảnh
        </div>
      </div>
    );
  })()}
</div>


                        <div className="flex justify-between items-start">
                          <p
                            className="text-xs text-[var(--text-secondary)] line-clamp-2 flex-grow mr-2"
                            title={item.prompt}
                          >
                            {item.prompt}
                          </p>
                          <span className="text-[10px] text-[var(--text-tertiary)] whitespace-nowrap">
                            {item.timestamp}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

        </div>
    );
};

const EditHistoryPanel: React.FC<{
    history: EditHistoryItem[];
    onClear: () => void;
    onSelect: (item: EditHistoryItem) => void;
}> = ({ history, onClear, onSelect }) => {
    // Similar to HistoryPanel but for edits
    return (
        <div className="bg-[var(--bg-surface-1)] border border-[var(--border-1)] rounded-xl p-6 shadow-xl max-h-[500px] flex flex-col">
            <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-[var(--text-primary)]">Lịch Sử Chỉnh Sửa</h3>
                {history.length > 0 && (
<button
  type="button"
  // ✅ fix: đảm bảo click/touch luôn ăn (kể cả mobile/overlay)
  onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
  onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); onClear(); }}
  onTouchEnd={(e) => { e.preventDefault(); e.stopPropagation(); onClear(); }}
  onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClear(); }}
  className="relative z-50 cursor-pointer pointer-events-auto text-[var(--text-danger)] text-sm hover:underline flex items-center gap-1"
>
  <Icon name="trash" className="w-4 h-4" />
  Xóa
</button>


)}


            </div>
            <div className="overflow-y-auto custom-scrollbar flex-grow pr-2">
                {history.length === 0 ? (
                    <p className="text-[var(--text-tertiary)] text-center text-sm py-4">Chưa có lịch sử chỉnh sửa.</p>
                ) : (
                    <div className="flex flex-wrap gap-4">
                        {history.map(item => (
                            <div key={item.id} onClick={() => onSelect(item)} className="w-[135px] bg-[var(--bg-surface-2)] p-3 rounded-lg cursor-pointer hover:bg-[var(--bg-surface-3)] transition-colors border border-[var(--border-2)]">
                                <div className="flex gap-2 mb-2 items-center">
                                    <img src={`data:${item.sourceImage.mimeType};base64,${item.sourceImage.base64}`} className="w-12 h-12 object-cover rounded" title="Gốc" alt="Source"/>
                                    <Icon name="arrow-right-circle" className="w-4 h-4 text-[var(--text-tertiary)]" />
                                    <img src={item.resultImage} className="w-12 h-12 object-cover rounded" title="Kết quả" alt="Result"/>
                                </div>
                                <div className="flex justify-between items-start">
                                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2 flex-grow mr-2">{item.prompt}</p>
                                    <span className="text-[10px] text-[var(--text-tertiary)] whitespace-nowrap">{item.timestamp}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

const UpscaleModal: React.FC<{ imageUrl: string; onClose: () => void }> = ({ imageUrl, onClose }) => {
    return (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md flex items-center justify-center z-50 p-4" onClick={onClose}>
            <div className="bg-[var(--bg-surface-4)] border border-[var(--border-1)] rounded-2xl shadow-2xl p-2 relative max-w-7xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
                <button onClick={onClose} className="absolute -top-4 -right-4 bg-white text-black p-2 rounded-full hover:bg-gray-200 z-10"><Icon name="x-mark" className="w-6 h-6"/></button>
                <div className="overflow-auto flex-grow flex items-center justify-center bg-black/50 rounded-lg">
                    <img src={imageUrl} className="max-w-full max-h-[85vh] object-contain" alt="Upscaled" />
                </div>
                <div className="mt-4 flex justify-end gap-4 px-4 pb-2">
                    <a href={imageUrl} download={`upscaled-${Date.now()}.png`} className="bg-[var(--bg-interactive)] text-white px-6 py-2 rounded-lg font-bold shadow-lg hover:bg-[var(--bg-interactive-hover)] flex items-center gap-2">
                        <Icon name="download" className="w-5 h-5"/> Tải Ảnh Về
                    </a>
                </div>
            </div>
        </div>
    );
};

const initialImageEditorState: ImageEditorState = {
  sourceImage: null,
  prompt: '',
  brushSize: 40,
  resultImage: null,
  isLoading: false,
  drawingHistory: [],
  maskImageForHistory: null,
};

const initialVirtualTourState: VirtualTourState = {
  currentImage: null,
  undoStack: [],
  redoStack: [],
  isLoading: false,
  loadingMessage: '',
  magnitude: 30,
};

const initialImproveRenderSubState: ImproveRenderSubState = {
    sourceImage: null,
    step1Image: null,
    step2Image: null,
    finalImages: [],
    isLoading: false,
    loadingMessage: '',
    currentStep: 0,
    isGeneratingFinal: false,
    customPrompt: '',
    context: '',
    lighting: '',
    roomType: 'living_room',
    roomStyle: 'modern',
    interiorLighting: '',
    finalPrompt: '',
};

const initialImproveRenderState: ImproveRenderState = {
    exterior: { ...initialImproveRenderSubState, finalImages: [] },
    interior: { ...initialImproveRenderSubState, finalImages: [] },
};

const initialMergeFurnitureState: MergeFurnitureState = {
    roomImage: null,
    furnitureImage: null,
    prompt: 'Place all these furniture into the scene in img1',
    resultImage: null,
    isLoading: false,
};

const initialReplaceModelState: ReplaceModelState = {
    sourceImage: null,
    referenceImage: null,
    prompt: '',
    resultImage: null,
    isLoading: false,
};

const initialAddObjectState: AddObjectState = {
    sourceImage: null,
    referenceImage: null,
    prompt: '',
    resultImage: null,
    isLoading: false,
};

const initialChangeMaterialState: ChangeMaterialState = {
    sourceImage: null,
    referenceImage: null,
    prompt: '',
    resultImage: null,
    isLoading: false,
};

const initialCharacterSyncState: CharacterSyncState = {
    sceneImages: [],
    characterImage: null,
    characterPrompt: 'a young Vietnamese woman, smiling, wearing casual clothes, full body shot',
    characterInputMethod: 'upload',
    results: {},
    isLoading: false,
    statusMessage: '',
    isGeneratingCharacter: false,
    scenePrompts: {},
};

const initialUpscaleState: UpscaleState = {
    sourceImage: null,
    resultImage: null,
    isLoading: false,
    currentResolution: null,
};

const initialCropToEditState: CropToEditState = {
    sourceImage: null,
    selection: null,
    prompt: '',
    resultImage: null,
    isLoading: false,
    croppedPreview: null,
};

const initialNoteEditState: NoteEditState = {
    sourceImage: null,
    resultImage: null,
    isLoading: false,
};

const initialCanvasState: CanvasState = {
    sourceImage: null,
    generatedAssets: [],
    isGenerating: {
        board: false,
        overall: false,
        layout: false,
        interior_moodboard: false,
        layout_2: false
    },
    selectedStyle: 'Minimalist (Tối giản)'
};

const initialColorizeFloorplanState: ColorizeFloorplanState = {
    sourceImage: null,
    results: [],
    selectedStyle: 'modern',
    isLoading: false,
    customPrompt: '',
};

const initialUtilitiesState: UtilitiesState = {
    moodBoard: {
        sourceImage: null,
        results: [],
        isLoading: false,
    },
    video: {
        sourceImage: null,
        prompt: 'An epic cinematic shot of this building, drone flying around it, 4k photorealistic',
        generatedVideoUrl: null,
        isGenerating: false,
        status: '',
    },
    mapTo3D: {
        sourceImage: null,
        resultImage: null,
        isLoading: false,
        customPrompt: '',
    },
    insertBuilding: {
        siteImage: null,
        buildingImage: null,
        prompt: '',
        resultImage: null,
        isLoading: false,
    },
    characterSync: initialCharacterSyncState,
    virtualTour: initialVirtualTourState,
    colorizeFloorplan: initialColorizeFloorplanState,
};

 
const saveToLocalStorage = (key: string, data: any) => {
  try {
    const HEAVY_KEYS = [
      'exteriorRenderHistory',
      'interiorRenderHistory',
      'floorplanHistory',
      'floorplan3DHistory',
      'masterplanHistory',
      'editHistory',
      'mergeFurnitureHistory',
      'replaceModelHistory',
      'changeMaterialHistory',
      'syncHistory', // Added syncHistory
    ];

    let payload = data;

    
    if (HEAVY_KEYS.includes(key) && Array.isArray(data)) {
      payload = data.map((item: any) => ({
        ...item,
        images: [], 
      }));
    }

    localStorage.setItem(key, JSON.stringify(payload));
  } catch (e) {
    console.warn(`Failed to save ${key} to localStorage (Quota Exceeded). Data not persisted.`);
  }
};
;

export default function App() {
  const [showApp, setShowApp] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>('render');
  const [activeRenderType, setActiveRenderType] = useState<RenderTab>('exterior');
  const [activeEditType, setActiveEditType] = useState<EditType>('add_remove');
  const [activeSyncType, setActiveSyncType] = useState<SyncType>('architectural');
  const [theme, setTheme] = useState<Theme>('christmas');
  const [isThemeSelectorOpen, setIsThemeSelectorOpen] = useState(false);
    
    type Lang = "vi" | "en";
    const [lang, setLang] = useState<Lang>(() => {
    const saved = localStorage.getItem("lang");
    return saved === "en" || saved === "vi" ? saved : "vi";
    });
    useEffect(() => {
    localStorage.setItem("lang", lang);
    }, [lang]);
    const toggleLanguage = () => {
    setLang(prev => (prev === "vi" ? "en" : "vi"));
    };


    const VI_EN: Record<string, string> = {
 ". Bám sát bố trí nội thất trong ảnh.": "Follow the interior layout in the image.",
  ". Biến bản vẽ mặt bằng tổng thể này thành ảnh phối cảnh 3D thực tế từ trên cao.": "Convert this master floor plan into a realistic 3D aerial rendering.",
  // ... (rest of the mappings)
  "Ảnh chụp thực tế công trình.": "Real-life photo of the building.",
  "Biến bản vẽ mặt bằng tổng thể này thành ảnh phối cảnh 3D thực tế từ trên cao.": "Transform this master floor plan into a realistic aerial 3D rendering."
};

const applyLangToDOM = useCallback(() => {
  const root = document.body;

  // build map theo lang
  const enMap = VI_EN;
  const viMap: Record<string, string> = {};
  for (const [vi, en] of Object.entries(enMap)) viMap[en] = vi;
  const map = lang === "en" ? enMap : viMap;

  // normalize mạnh hơn (tránh dính ký tự ẩn)
  const norm = (s: string) =>
    s
      .normalize("NFC")
      .replace(/[\u200B-\u200D\uFEFF]/g, "") // zero-width
      .replace(/\u00A0/g, " ")              // nbsp
      .replace(/\s+/g, " ")
      .trim();

  const translateExact = (s: string) => {
    const k = norm(s);
    return k && map[k] ? map[k] : null;
  };

  // ✅ NEW: dịch “chuỗi ghép” (prompt) bằng cách tách theo , và . rồi dịch từng mảnh
  const translateSmart = (s: string) => {
    const exact = translateExact(s);
    if (exact) return exact;

    const original = s;

    // 1) tách theo dấu phẩy: "a, b, c"
    if (original.includes(",")) {
      const parts = original.split(",").map(p => p.trim());
      const out = parts.map(p => translateExact(p) ?? p).join(", ");
      if (out !== original) return out;
    }

    // 2) tách theo ". " (câu)
    if (original.includes(". ")) {
      const parts = original.split(". ").map(p => p.trim());
      const out = parts.map(p => translateExact(p) ?? p).join(". ");
      if (out !== original) return out;
    }

    // 3) thử dịch các đoạn có dấu chấm đầu câu (case của bạn: ". giữ chính xác...")
    //    nếu trong chuỗi có đoạn " . giữ ..." hoặc ". giữ ..."
    const dotKey = ". " + original.split(". ").slice(-1)[0];
    const dotTranslated = translateExact(dotKey);
    if (dotTranslated && original.includes(dotKey)) {
      return original.replace(dotKey, dotTranslated);
    }

    return null;
  };

  // ===== 1) TEXT NODES =====
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Node | null = walker.nextNode();
  while (node) {
    const t = node as Text;
    const raw = t.nodeValue || "";
    const to = translateSmart(raw);
    if (to) t.nodeValue = to;
    node = walker.nextNode();
  }

  // ===== 2) ATTRIBUTES (placeholder/title/aria-label) =====
  const attrNames = ["placeholder", "title", "aria-label"] as const;
  const els = root.querySelectorAll<HTMLElement>("[placeholder],[title],[aria-label]");
  els.forEach((el) => {
    attrNames.forEach((attr) => {
      const v = el.getAttribute(attr);
      if (!v) return;
      const to = translateSmart(v);
      if (to) el.setAttribute(attr, to);
    });
  });

  // ===== 3) INPUT / TEXTAREA VALUE (prompt box) =====
  const inputs = root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea");

  // setter native để React nhận thay đổi
  const setNativeValue = (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, "value");
    const setter = desc?.set;
    if (setter) setter.call(el, value);
    else (el as any).value = value;

    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };

  inputs.forEach((el) => {
    if (document.activeElement === el) return;
    
    if (!el.value) return;
    const to = translateSmart(el.value);
    if (to && to !== el.value) setNativeValue(el, to);
  });
}, [lang]);



const isApplyingLangRef = useRef(false);
const rafIdRef = useRef<number | null>(null);

useEffect(() => {
  applyLangToDOM();

  const root = document.getElementById("root");
  if (!root) return;

  const scheduleApply = () => {
    if (isApplyingLangRef.current) return;

    if (rafIdRef.current != null) cancelAnimationFrame(rafIdRef.current);

    rafIdRef.current = requestAnimationFrame(() => {
      isApplyingLangRef.current = true;
      try {
        applyLangToDOM();
      } finally {
        isApplyingLangRef.current = false;
      }
    });
  };

  const obs = new MutationObserver(scheduleApply);

  // ✅ bỏ characterData để tránh loop khi chính mình sửa text node
  obs.observe(root, { childList: true, subtree: true });

  return () => {
    obs.disconnect();
    if (rafIdRef.current != null) cancelAnimationFrame(rafIdRef.current);
  };
}, [applyLangToDOM]);

    

  // --- Model Config State ---
  const [modelConfig, setModelConfig] = useState<ModelConfig>({ usePro: true, resolution: '2K' });
  const [renderStyle, setRenderStyle] = useState('Ảnh chụp thực tế công trình');
  const [floorplanRenderStyle, setFloorplanRenderStyle] = useState('Phối cảnh thực tế');

  // --- LIFTED STATES ---
  const [imageEditorState, setImageEditorState] = useState<ImageEditorState>(initialImageEditorState);
  const [improveRenderState, setImproveRenderState] = useState<ImproveRenderState>(initialImproveRenderState);
  const [mergeFurnitureState, setMergeFurnitureState] = useState<MergeFurnitureState>(initialMergeFurnitureState);
  const [replaceModelState, setReplaceModelState] = useState<ReplaceModelState>(initialReplaceModelState);
  const [addObjectState, setAddObjectState] = useState<AddObjectState>(initialAddObjectState);
  const [changeMaterialState, setChangeMaterialState] = useState<ChangeMaterialState>(initialChangeMaterialState);
  const [utilitiesState, setUtilitiesState] = useState<UtilitiesState>(initialUtilitiesState);
  const [upscaleState, setUpscaleState] = useState<UpscaleState>(initialUpscaleState);
  const [cropToEditState, setCropToEditState] = useState<CropToEditState>(initialCropToEditState);
  const [noteEditState, setNoteEditState] = useState<NoteEditState>(initialNoteEditState);
  const [canvasState, setCanvasState] = useState<CanvasState>(initialCanvasState);
  const [perspectiveSyncState, setPerspectiveSyncState] = useState<PerspectiveSyncState>({
        sourceImage: null,
        generatedPrompts: null,
        isLoadingPrompts: false,
        generatedImages: {},
        isLoadingImages: {},
    });
  
  // --- END LIFTED STATES ---

  const [tabStates, setTabStates] = useState<Record<RenderTab, RenderTabState>>({
    exterior: { ...initialTabState },
    interior: { 
        ...initialTabState,
        interiorFunction: 'living_room',
        interiorCustomFunction: '',
        interiorStyle: 'modern',
        interiorCustomStyle: '',
        interiorLighting: 'natural_daylight',
        interiorCustomLighting: '',
        interiorCustomPrompt: '',
    },
    floorplan: { ...initialTabState, isAnalyzingFloorplan: false },
    masterplan: { ...initialTabState, isAnalyzingMasterplan: false },
    '3d_floorplan': { 
        ...initialTabState, 
        isAnalyzing3DFloorplan: false,
        floorplan3DBuildingStyle: 'Căn hộ',
        floorplan3DStyle: 'Hiện đại (Modern)',
        floorplan3DLighting: 'Có nắng',
        floorplan3DViewType: 'Isometric'
    },
  });

  const activeTabState = tabStates[activeRenderType];
  
  const updateActiveTabState = (update: Partial<RenderTabState>) => {
    setTabStates(prev => ({
      ...prev,
      [activeRenderType]: { ...prev[activeRenderType], ...update }
    }));
  };

  const { sourceImage, referenceImage, generatedImages, selectedImageIndex } = activeTabState;
  const setSourceImage = (img: SourceImage | null) => updateActiveTabState({ sourceImage: img });
  const setReferenceImage = (img: SourceImage | null) => updateActiveTabState({ referenceImage: img });
  const setGeneratedImages = (imgs: string[]) => updateActiveTabState({ generatedImages: imgs });
  const setSelectedImageIndex = (idx: number) => updateActiveTabState({ selectedImageIndex: idx });
  
  // Render options
  const [numImages, setNumImages] = useState(4);
  const [aspectRatio, setAspectRatio] = useState('Auto');

  // Exterior prompts state management
  const [exteriorCustomPrompt, setExteriorCustomPrompt] = useState('');
  const [exteriorContext, setExteriorContext] = useState('');
  const [exteriorLighting, setExteriorLighting] = useState('');
  const [exteriorTone, setExteriorTone] = useState('');
  const [exteriorPrompt, setExteriorPrompt] = useState('Ảnh chụp thực tế công trình');

  const exteriorContextOptions = ["Trên một con phố ở Việt Nam", "Tại vùng nông thôn Việt Nam", "Trong khu đô thị cao cấp ở Việt Nam", "Ở ngã 4 của đường phố Việt Nam", "Trong khu vườn nhiệt đới thuộc miền quê Việt Nam", "Nằm cạnh con đường làng Việt Nam, bao quanh bởi cây xanh hai bên ngôi nhà", "Bên trong khu vườn kiểu châu Âu rộng rãi, sang trọng", "Trên vùng đồi núi có cảnh quan thơ mộng"];
  const exteriorLightingOptions = ["Ánh sáng hoàng hôn, đèn nội thất bên trong nhà sáng nhẹ", "Bầu trời u ám, ánh sáng overcast, không xuất hiện bóng gắt", "Trời vừa mưa xong, mặt đường còn ướt, không khí trong lành", "Bình minh buổi sáng với ánh sáng trong trẻo", "Ánh sáng ban đêm, trời có trăng sáng", "Ánh sáng tự nhiên ban ngày, buổi trưa nắng gắt", "Sương mù dày vào buổi sáng sớm, mơ hồ và huyền ảo", "Ánh sáng lúc hoàng hôn, đổ bóng kéo dài"];
  const exteriorToneOptions = ["Đen trắng (Monochrome)", "Tone điện ảnh (Cinematic)", "Tone tự nhiên – thực tế", "Tone ấm áp (Warm & Cozy)", "Tone lạnh hiện đại", "Vintage / Retro", "Tone pastel / mood board", "Tone tương lai (Futuristic / Sci-fi)", "Tone tạp chí thập niên 90"];

  // Interior prompts
  const [interiorPrompt, setInteriorPrompt] = useState('');
  const roomTypeOptions = [{ value: 'living_room', label: 'Phòng khách' }, { value: 'bedroom', label: 'Phòng ngủ' }, { value: 'kitchen', label: 'Nhà bếp' }, { value: 'bathroom', label: 'Phòng tắm / WC' }, { value: 'balcony', label: 'Ban công' }, { value: 'office', label: 'Phòng làm việc' }, { value: 'dining_room', label: 'Phòng ăn' }, { value: 'entryway', label: 'Lối vào' }];
  const interiorStyleOptions = [{ value: 'modern', label: 'Hiện đại' }, { value: 'minimalism', label: 'Tối giản' }, { value: 'scandinavian', label: 'Bắc Âu (Scandinavian)' }, { value: 'indochine', label: 'Đông Dương (Indochine)' }, { value: 'wabi_sabi', label: 'Wabi-sabi' }, { value: 'neoclassical', label: 'Tân cổ điển' }, { value: 'luxury', label: 'Sang trọng (Luxury)' }, { value: 'bohemian', label: 'Bohemian' }];
  const interiorLightingOptions = [{ value: 'natural_daylight', label: 'Ánh sáng tự nhiên ban ngày' }, { value: 'warm_evening', label: 'Ánh sáng vàng ấm buổi tối' }, { value: 'overcast', label: 'Ánh sáng dịu (trời nhiều mây)' }, { value: 'studio', label: 'Ánh sáng studio' }, { value: 'sunrise', label: 'Ánh sáng bình minh' }, { value: 'neon', label: 'Ánh sáng neon' }];
  
  // Floorplan state
  const [floorplanPrompt, setFloorplanPrompt] = useState('');
  const [roomType, setRoomType] = useState('living_room');
  const [roomStyle, setRoomStyle] = useState('modern');
  const roomStyleOptions = [
      { value: 'modern', label: 'Hiện đại' },
      { value: 'luxury', label: 'Sang trọng (Luxury)' },
      { value: 'neoclassical', label: 'Tân cổ điển' },
      { value: 'wabi_sabi', label: 'Wabi-sabi' },
      { value: 'minimalism', label: 'Tối giản (Minimalism)' },
      { value: 'scandinavian', label: 'Bắc Âu (Scandinavian)' },
      { value: 'indochine', label: 'Đông Dương (Indochine)' },
      { value: 'industrial', label: 'Công nghiệp (Industrial)' },
      { value: 'bohemian', label: 'Bohemian' },
      { value: 'vintage', label: 'Vintage' },
      { value: 'mediterranean', label: 'Địa Trung Hải (Mediterranean)' },
      { value: 'rustic', label: 'Mộc mạc (Rustic)' },
      { value: 'japandi', label: 'Japandi' },
      { value: 'modern_classic', label: 'Modern Classic' },
      { value: 'modern_minimalist', label: 'Modern Minimalist' }
  ];

  // 3D Floorplan Options
  const floorplan3DBuildingStyles = ['Nhà ở', 'Căn hộ', 'Trung tâm thương mại'];
  const floorplan3DLightingOptions = ['Có nắng', 'Studio', 'Ban đêm có đánh đèn', 'Ánh sáng dịu'];
  const [floorplan3DPrompt, setFloorplan3DPrompt] = useState('');

  // Masterplan state
  const [masterplanPrompt, setMasterplanPrompt] = useState('');

  const angleOptionsData = {
    exterior: [{ value: "front_view", label: "Góc chụp trực diện toàn cảnh mặt tiền căn nhà" }, { value: "3_4_left", label: "Góc chụp 3/4 bên trái, thể hiện cả mặt tiền và hông nhà" }, { value: "3_4_right", label: "Góc chụp 3/4 bên phải, lấy được chiều sâu công trình" }, { value: "drone_view", label: "Góc chụp từ trên cao nhìn xuống (drone view) toàn cảnh khuôn viên" }, { value: "low_angle", label: "Góc chụp từ dưới lên (low angle), nhấn mạnh chiều cao và sự bề thế" }, { value: "close_up_door", label: "Góc chụp cận cảnh chi tiết cửa chính và vật liệu mặt tiền" }, { value: "through_trees", label: "Góc chụp xuyên qua hàng cây/cảnh quan để tạo khung tự nhiên" }, { value: "from_inside_out", label: "Góc chụp từ trong nhà nhìn ra sân vườn hoặc cổng" }, { value: "night_shot", label: "Góc chụp ban đêm với ánh sáng nhân tạo, nhấn mạnh hệ thống đèn" }, { value: "panorama", label: "Góc chụp panorama quét ngang, bao trọn bối cảnh và môi trường xung quanh" }, { value: "top_down", label: "Góc chụp từ trên xuống (Top-down) như một bản vẽ mặt bằng kiến trúc" }, { value: "material_detail", label: "Góc chụp cận cảnh chi tiết vật liệu đặc trưng" }, { value: "reflection", label: "Góc chụp phản chiếu công trình trên mặt nước" }, { value: "through_window", label: "Góc chụp qua khung cửa sổ nhà đối diện" }, { value: "from_balcony", label: "Góc chụp từ ban công nhà đối diện, có các chậu cây làm tiền cảnh" }, { value: "from_cafe", label: "Góc chụp từ người ngồi uống cà phê bên kia đường" }, { value: "close_shot", label: "Close shot of this image" }],
    interior: [{ value: "top_down_full", label: "Góc chụp từ trên cao nhìn xuống toàn bộ không gian phòng" }, { value: "3_4_left_room", label: "Góc chụp góc 3/4 bên trái bao quát cả căn phòng" }, { value: "3_4_right_room", label: "Góc chụp góc 3/4 bên phải bao quát cả căn phòng" }, { value: "front_center", label: "Góc chụp góc chính diện thẳng vào trung tâm phòng" }, { value: "from_doorway", label: "Góc chụp góc chéo từ cửa ra vào nhìn vào trong phòng" }, { value: "from_sofa_to_window", label: "Góc chụp từ phía sau sofa nhìn về hướng cửa sổ" }, { value: "from_inside_to_door", label: "Góc chụp từ trong phòng nhìn ngược ra cửa chính" }, { value: "low_ceiling", label: "Góc chụp từ trần nhà thấp xuống tạo chiều sâu không gian" }, { value: "symmetrical", label: "Góc chụp đối xứng cân bằng toàn bộ phòng" }, { value: "from_corner", label: "Góc chụp từ một góc tường chéo tạo cảm giác rộng" }, { value: "sofa_area", label: "Góc chụp khu vực sofa và bàn trà từ góc nhìn ngang" }, { value: "tv_wall", label: "Góc chụp khu vực kệ tivi và tường trang trí từ góc chính diện" }, { value: "dining_table", label: "Góc chụp bàn ăn và ghế từ góc nghiêng 45 độ" }, { value: "window_light", label: "Góc chụp cửa sổ lớn và ánh sáng tự nhiên tràn vào phòng" }, { value: "art_wall", label: "Góc chụp góc tường trang trí với tranh nghệ thuật và đèn hắt sáng" }, { value: "open_kitchen", label: "Góc chụp góc nhìn về khu vực bếp liên thông với phòng khách" }, { value: "reading_nook", label: "Góc chụp khu vực đọc sách với kệ sách và ghế đơn" }, { value: "rug_detail", label: "Góc chụp thảm trải sàn bao quanh bàn trà" }, { value: "curtain_detail", label: "Góc chụp khu vực treo rèm cửa và ánh sáng chiếu vào" }, { value: "ceiling_lights", label: "Góc chụp chi tiết trần nhà và hệ thống đèn trang trí" }, { value: "sofa_texture", label: "Góc chụp cận cảnh sofa với chất liệu vải hoặc da" }, { value: "table_texture", label: "Góc chụp cận cảnh bàn trà với mặt kính hoặc gỗ" }, { value: "chandelier_detail", label: "Góc chụp cận cảnh đèn chùm pha lê hoặc đèn thả trần" }, { value: "cushion_detail", label: "Góc chụp cận cảnh gối trang trí nhiều màu sắc trên sofa" }, { value: "rug_pattern", label: "Góc chụp cận cảnh thảm trải sàn với hoa văn rõ nét" }, { value: "curtain_fabric", label: "Góc chụp cận cảnh rèm cửa với chất liệu mỏng nhẹ" }, { value: "plant_detail", label: "Góc chụp cận cảnh chậu cây xanh trang trí trong phòng" }, { value: "shelf_decor", label: "Góc chụp cận cảnh kệ tivi và đồ trang trí nhỏ" }, { value: "chair_armrest", label: "Góc chụp cận cảnh tay vịn ghế và chất liệu gỗ" }, { value: "wall_molding", label: "Góc chụp cận cảnh bề mặt tường với hoa văn hoặc phào chỉ" }],
  };
  
  const angleOptions = (activeRenderType === 'interior' || activeRenderType === 'floorplan' || activeRenderType === '3d_floorplan') ? angleOptionsData.interior : angleOptionsData.exterior;
  const [anglePrompt, setAnglePrompt] = useState(angleOptions[0].label);
  const angleSectionRef = React.useRef<HTMLDivElement>(null);



  // History states
  const [exteriorHistory, setExteriorHistory] = useState<RenderHistoryItem[]>([]);
  const [interiorHistory, setInteriorHistory] = useState<RenderHistoryItem[]>([]);
  const [floorplanHistory, setFloorplanHistory] = useState<RenderHistoryItem[]>([]);
  const [floorplan3DHistory, setFloorplan3DHistory] = useState<RenderHistoryItem[]>([]);
  const [masterplanHistory, setMasterplanHistory] = useState<RenderHistoryItem[]>([]);
  const [editHistory, setEditHistory] = useState<EditHistoryItem[]>([]);
  const [mergeFurnitureHistory, setMergeFurnitureHistory] = useState<RenderHistoryItem[]>([]);
  const [replaceModelHistory, setReplaceModelHistory] = useState<RenderHistoryItem[]>([]);
  const [changeMaterialHistory, setChangeMaterialHistory] = useState<RenderHistoryItem[]>([]);
  const [utilitiesHistory, setUtilitiesHistory] = useState<RenderHistoryItem[]>([]);
  // NEW: Separate sync history state
  const [syncHistory, setSyncHistory] = useState<RenderHistoryItem[]>([]);
  const [improveRenderHistory, setImproveRenderHistory] = useState<RenderHistoryItem[]>([]);
  const lastImproveHistoryKeyRef = useRef<string | null>(null);
  const [upscaleHistory, setUpscaleHistory] = useState<RenderHistoryItem[]>([]);
  const lastUpscaleRef = useRef<string | null>(null);
  const skipExteriorPromptRecalcRef = useRef(false);
  const skipInteriorPromptRecalcRef = useRef(false);

  
  const [isLoading, setIsLoading] = useState(false);
  const [upscalingIndex, setUpscalingIndex] = useState<number | null>(null);
  const [upscaledImageForModal, setUpscaledImageForModal] = useState<string | null>(null);
  const [fullscreenState, setFullscreenState] = useState<{ images: string[]; startIndex: number } | null>(null);
  const [imageToAdjust, setImageToAdjust] = useState<string | null>(null);

  // State for deep linking into Utilities tab
  const [initialUtility, setInitialUtility] = useState<string | null>(null);

  const handleQuickLink = (tab: AppTab | RenderTab) => {
    if (['exterior', 'interior', 'floorplan', 'masterplan', '3d_floorplan'].includes(tab)) {
        setActiveTab('render');
        setActiveRenderType(tab as RenderTab);
    } else {
        setActiveTab(tab as AppTab);
    }
    setShowApp(true);
  };

  // --- Sliding Tab Indicator Logic ---
  // ... (rest of sliding logic)
  const tabsRef = useRef<HTMLDivElement>(null);
  const tabRefs = {
      render: useRef<HTMLButtonElement>(null),
      perspective_sync: useRef<HTMLButtonElement>(null),
      edit: useRef<HTMLButtonElement>(null),
      utilities: useRef<HTMLButtonElement>(null),
      improve_render: useRef<HTMLButtonElement>(null),
      upscale: useRef<HTMLButtonElement>(null),
      canvas: useRef<HTMLButtonElement>(null),
  };
  const [sliderStyle, setSliderStyle] = useState({ left: 0, width: 0 });

  useEffect(() => {
    const calculateSlider = () => {
        requestAnimationFrame(() => {
            const activeTabRef = tabRefs[activeTab]?.current;
            const tabsContainerRef = tabsRef.current;

            if (activeTabRef && tabsContainerRef) {
                const tabsRect = tabsContainerRef.getBoundingClientRect();
                const activeTabRect = activeTabRef.getBoundingClientRect();
                
                setSliderStyle({
                    left: activeTabRect.left - tabsRect.left,
                    width: activeTabRect.width,
                });
            }
        });
    };

    calculateSlider();
    
    window.addEventListener('resize', calculateSlider);
    return () => window.removeEventListener('resize', calculateSlider);
  }, [activeTab]);

  
  // --- Theme Management ---
  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    if (['dark', 'light', 'orange', 'green', 'christmas', 'tet', 'beach'].includes(savedTheme || '')) {
      setTheme(savedTheme as Theme);
    } else {
      setTheme('christmas');
    }
  }, []);

  useEffect(() => {
    document.body.classList.remove('light', 'orange', 'green', 'christmas', 'tet', 'beach');
    if (theme !== 'dark') {
        document.body.classList.add(theme);
    }
    localStorage.setItem('theme', theme);
  }, [theme]);
  
  useEffect(() => {
 
  document.body.classList.toggle('home', !showApp);

   
  document.body.classList.toggle('inner', showApp);
}, [showApp]);
  // Effect to combine exterior prompt parts
  useEffect(() => {
    if (activeRenderType === 'exterior') {
      if (skipExteriorPromptRecalcRef.current) {
        skipExteriorPromptRecalcRef.current = false;
        return;
      }
        const base = renderStyle;
        const additionalParts = [
            exteriorCustomPrompt,
            exteriorContext,
            exteriorLighting,
            exteriorTone
        ].filter(p => p && p.trim() !== '');

        let finalPrompt = base;
        if (additionalParts.length > 0) {
            finalPrompt += ', ' + additionalParts.join(', ');
        }
        
        finalPrompt += '. giữ chính xác góc chụp 100% như ảnh đưa vào';
        
        setExteriorPrompt(finalPrompt);
    }
  }, [exteriorCustomPrompt, exteriorContext, exteriorLighting, exteriorTone, activeRenderType, renderStyle]);
  
  // Effect to combine interior prompt parts
  useEffect(() => {
    if (activeRenderType === 'interior') {
      if (skipInteriorPromptRecalcRef.current) {
        skipInteriorPromptRecalcRef.current = false;
        return;
      }
        const {
            interiorFunction, interiorStyle, interiorLighting,
            interiorCustomPrompt, interiorCustomFunction, interiorCustomStyle, interiorCustomLighting
        } = tabStates.interior;

        const functionText = interiorFunction === 'other'
            ? interiorCustomFunction
            : roomTypeOptions.find(o => o.value === interiorFunction)?.label;

        const styleText = interiorStyle === 'other'
            ? interiorCustomStyle
            : interiorStyleOptions.find(o => o.value === interiorStyle)?.label;
        
        const lightingText = interiorLighting === 'other'
            ? interiorCustomLighting
            : interiorLightingOptions.find(o => o.value === interiorLighting)?.label;

        const base = renderStyle;
        const parts = [
            functionText,
            styleText ? `phong cách ${styleText}` : '',
            lightingText ? `với ${lightingText}` : '',
            interiorCustomPrompt
        ].filter(p => p && p.trim() !== '');

        setInteriorPrompt(`${base} ${parts.join(', ')}. giữ chính xác góc chụp 100% như ảnh đưa vào`);
    }
  }, [activeRenderType, tabStates.interior, renderStyle]);

  // Effect to combine masterplan prompt parts
  useEffect(() => {
      if (activeRenderType === 'masterplan') {
          // If the prompt is currently empty or just the style prefix, we can try to compose it
          // But usually, masterplan prompt is set by the analyzer. 
          // We'll append style/lighting context if user adds it via dropdowns manually *after* analysis
          // Or if analysis hasn't run, we just use the manual inputs.
      }
  }, [activeRenderType]);


  useEffect(() => {
    try {
      const storedExteriorHistory = localStorage.getItem('exteriorRenderHistory');
      if (storedExteriorHistory) setExteriorHistory(JSON.parse(storedExteriorHistory));

      const storedInteriorHistory = localStorage.getItem('interiorRenderHistory');
      if (storedInteriorHistory) setInteriorHistory(JSON.parse(storedInteriorHistory));

      const storedFloorplanHistory = localStorage.getItem('floorplanHistory');
      if (storedFloorplanHistory) setFloorplanHistory(JSON.parse(storedFloorplanHistory));

      const storedFloorplan3DHistory = localStorage.getItem('floorplan3DHistory');
      if (storedFloorplan3DHistory) setFloorplan3DHistory(JSON.parse(storedFloorplan3DHistory));

      const storedMasterplanHistory = localStorage.getItem('masterplanHistory');
      if (storedMasterplanHistory) setMasterplanHistory(JSON.parse(storedMasterplanHistory));

      const storedEditHistory = localStorage.getItem('editHistory');
      if (storedEditHistory) setEditHistory(JSON.parse(storedEditHistory));
      
      const storedMergeFurnitureHistory = localStorage.getItem('mergeFurnitureHistory');
      if (storedMergeFurnitureHistory) setMergeFurnitureHistory(JSON.parse(storedMergeFurnitureHistory));
      
      const storedReplaceModelHistory = localStorage.getItem('replaceModelHistory');
      if (storedReplaceModelHistory) setReplaceModelHistory(JSON.parse(storedReplaceModelHistory));
      
      const storedChangeMaterialHistory = localStorage.getItem('changeMaterialHistory');
      if (storedChangeMaterialHistory) setChangeMaterialHistory(JSON.parse(storedChangeMaterialHistory));

      const storedImproveRenderHistory = localStorage.getItem('improveRenderHistory');
      if (storedImproveRenderHistory) setImproveRenderHistory(JSON.parse(storedImproveRenderHistory));

      const storedSyncHistory = localStorage.getItem('syncHistory');
      if (storedSyncHistory) setSyncHistory(JSON.parse(storedSyncHistory));

      // We explicitly don't load 'utilitiesHistory' here to avoid confusion if we are splitting it, 
      // but if we want to persist general utilities, we can keep it separate.
      // const storedUtilitiesHistory = localStorage.getItem('utilitiesHistory');
      // if (storedUtilitiesHistory) setUtilitiesHistory(JSON.parse(storedUtilitiesHistory));

    } catch (error) {
      console.error("Failed to load data from localStorage", error);
    }
  }, []);

  useEffect(() => { saveToLocalStorage('exteriorRenderHistory', exteriorHistory.slice(0, 5)); }, [exteriorHistory]);
  useEffect(() => { saveToLocalStorage('interiorRenderHistory', interiorHistory.slice(0, 5)); }, [interiorHistory]);
  useEffect(() => { saveToLocalStorage('floorplanHistory', floorplanHistory.slice(0, 5)); }, [floorplanHistory]);
  useEffect(() => { saveToLocalStorage('floorplan3DHistory', floorplan3DHistory.slice(0, 5)); }, [floorplan3DHistory]);
  useEffect(() => { saveToLocalStorage('masterplanHistory', masterplanHistory.slice(0, 5)); }, [masterplanHistory]);
  useEffect(() => { saveToLocalStorage('editHistory', editHistory.slice(0, 3)); }, [editHistory]);
  useEffect(() => { saveToLocalStorage('mergeFurnitureHistory', mergeFurnitureHistory.slice(0, 5)); }, [mergeFurnitureHistory]);
  useEffect(() => { saveToLocalStorage('replaceModelHistory', replaceModelHistory.slice(0, 5)); }, [replaceModelHistory]);
  useEffect(() => { saveToLocalStorage('changeMaterialHistory', changeMaterialHistory.slice(0, 5)); }, [changeMaterialHistory]);
  useEffect(() => { saveToLocalStorage('improveRenderHistory', improveRenderHistory.slice(0, 20)); }, [improveRenderHistory]);
  useEffect(() => { saveToLocalStorage('syncHistory', syncHistory.slice(0, 20)); }, [syncHistory]);
      // useEffect(() => { try { localStorage.setItem('utilitiesHistory', JSON.stringify(utilitiesHistory)); } catch (e) { console.error(e); } }, [utilitiesHistory]);

  // ... (Improve Render History effects)
  // ===== Improve Render History (auto-push when finalImages ready) =====
  useEffect(() => {
    const sub = improveRenderState.exterior;
    const imgs = sub.finalImages || [];
    if (!imgs.length) return;
    if (sub.isGeneratingFinal || sub.isLoading) return;

    const key = `exterior:${imgs.join('|')}`;
    if (lastImproveHistoryKeyRef.current === key) return;
    lastImproveHistoryKeyRef.current = key;

    const newItem: RenderHistoryItem = {
      id: Date.now(),
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      images: imgs,
      prompt: sub.finalPrompt || sub.customPrompt || '',
      renderType: 'exterior',
      snapshot: {
        // giữ lại toàn bộ setting của improve render để restore khi click lịch sử
        ...sub,
      },
    };

    setImproveRenderHistory(prev => [newItem, ...prev]);
  }, [improveRenderState.exterior.finalImages, improveRenderState.exterior.isGeneratingFinal, improveRenderState.exterior.isLoading, improveRenderState.exterior.finalPrompt, improveRenderState.exterior.customPrompt]);

  useEffect(() => {
    const sub = improveRenderState.interior;
    const imgs = sub.finalImages || [];
    if (!imgs.length) return;
    if (sub.isGeneratingFinal || sub.isLoading) return;

    const key = `interior:${imgs.join('|')}`;
    if (lastImproveHistoryKeyRef.current === key) return;
    lastImproveHistoryKeyRef.current = key;

    const newItem: RenderHistoryItem = {
      id: Date.now(),
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      images: imgs,
      prompt: sub.finalPrompt || sub.customPrompt || '',
      renderType: 'interior',
      snapshot: {
        ...sub,
      },
    };

    setImproveRenderHistory(prev => [newItem, ...prev]);
  }, [improveRenderState.interior.finalImages, improveRenderState.interior.isGeneratingFinal, improveRenderState.interior.isLoading, improveRenderState.interior.finalPrompt, improveRenderState.interior.customPrompt]);

  // ... (Prompt update effects)
  // Update anglePrompt when switching render types
  useEffect(() => {
    const newAngleOptions = (activeRenderType === 'interior' || activeRenderType === 'floorplan' || activeRenderType === '3d_floorplan') ? angleOptionsData.interior : angleOptionsData.exterior;
    setAnglePrompt(newAngleOptions[0].label);
  }, [activeRenderType]);

  // Automatically update the floorplan prompt when room type or style changes (Only if not manually analyzed/edited significantly)
  useEffect(() => {
    if (activeRenderType === 'floorplan') {
        const roomTypeText = roomTypeOptions.find(o => o.value === roomType)?.label || '';
        const roomStyleText = roomStyleOptions.find(o => o.value === roomStyle)?.label || '';
        
        let prefix = '';
        switch (floorplanRenderStyle) {
            case 'Phối cảnh render vray':
                prefix = "Ảnh render Vray nội thất của";
                break;
            case 'Phối cảnh thực tế':
            default:
                prefix = "Ảnh chụp thực tế không gian nội thất";
                break;
        }

        setFloorplanPrompt(`${prefix} ${roomTypeText} phong cách ${roomStyleText}. Bám sát bố trí nội thất trong ảnh.`);
    }
  }, [roomType, roomStyle, activeRenderType, floorplanRenderStyle]);

  // Automatically init masterplan prompt
  useEffect(() => {
      if (activeRenderType === 'masterplan' && masterplanPrompt === '') {
          setMasterplanPrompt(`${renderStyle}. Biến bản vẽ mặt bằng tổng thể này thành ảnh phối cảnh 3D thực tế từ trên cao.`);
      }
  }, [activeRenderType, renderStyle]);

  const handleImageUpload = (image: SourceImage) => {
    setSourceImage(image);
     if (activeRenderType === 'interior') {
        updateActiveTabState({
            interiorSketchImage: null,
            generatedImages: [],
            selectedImageIndex: 0,
        });
    }
  };
  
  const handleRemoveImage = () => {
    setSourceImage(null);
    setReferenceImage(null); // Also clear reference image
  }

  const handleGeneration = useCallback(async (prompt: string, renderType: RenderTab, isAnglePrompt: boolean) => {
    // ... (same as before)
    const tabState = tabStates[renderType];
    
    let imageToUse = tabState.sourceImage;

    // For interior renders, prioritize the sketch if it exists and it's not an angle change.
    if (renderType === 'interior' && tabState.interiorSketchImage && !isAnglePrompt) {
        imageToUse = tabState.interiorSketchImage;
    }

    if (!imageToUse || !prompt) {
      alert("Vui lòng tải lên ảnh nguồn và nhập prompt.");
      return;
    }
    setIsLoading(true);
    setGeneratedImages([]);
    setSelectedImageIndex(0);
    try {
      const refImage = isAnglePrompt ? null : referenceImage;
      // Pass modelConfig to generateImages
      const images = await generateImages(
          imageToUse, 
          prompt, 
          renderType, 
          numImages, 
          aspectRatio, 
          refImage, 
          isAnglePrompt, 
          false, 
          false,
          modelConfig
      );
      setGeneratedImages(images);
      
      const tabStateSnapshot = {
        sourceImage: tabState.sourceImage,
        referenceImage: tabState.referenceImage,

        interiorFunction: tabState.interiorFunction,
        interiorCustomFunction: tabState.interiorCustomFunction,
        interiorStyle: tabState.interiorStyle,
        interiorCustomStyle: tabState.interiorCustomStyle,
        interiorLighting: tabState.interiorLighting,
        interiorCustomLighting: tabState.interiorCustomLighting,
        interiorCustomPrompt: tabState.interiorCustomPrompt,
        interiorSketchImage: tabState.interiorSketchImage,

        isAnalyzingFloorplan: (tabState as any).isAnalyzingFloorplan,
        isAnalyzingMasterplan: (tabState as any).isAnalyzingMasterplan,
        isAnalyzing3DFloorplan: (tabState as any).isAnalyzing3DFloorplan,
        floorplan3DBuildingStyle: (tabState as any).floorplan3DBuildingStyle,
        floorplan3DStyle: (tabState as any).floorplan3DStyle,
        floorplan3DLighting: (tabState as any).floorplan3DLighting,
        floorplan3DViewType: (tabState as any).floorplan3DViewType,
    
        exteriorContext,
        exteriorLighting,
        exteriorTone,
        exteriorCustomPrompt,
      };


     const newHistoryItem: RenderHistoryItem = {
        id: Date.now(),
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        images,
        prompt,

        renderType,
        snapshot: tabStateSnapshot,
        global: {
          numImages,
          aspectRatio,
          renderStyle,
          floorplanRenderStyle,
        },
      };


      if (renderType === 'exterior') setExteriorHistory(prev => [newHistoryItem, ...prev]);
      else if (renderType === 'interior') setInteriorHistory(prev => [newHistoryItem, ...prev]);
      else if (renderType === 'floorplan') setFloorplanHistory(prev => [newHistoryItem, ...prev]);
      else if (renderType === '3d_floorplan') setFloorplan3DHistory(prev => [newHistoryItem, ...prev]);
      else if (renderType === 'masterplan') setMasterplanHistory(prev => [newHistoryItem, ...prev]);


    } catch (error: any) {
      console.error("Lỗi tạo ảnh:", error);
      alert(
        "Đã xảy ra lỗi khi tạo ảnh:\n" +
        (error?.message || "Lỗi không xác định")
      );
    } finally {
      setIsLoading(false);
    }
  }, [sourceImage, referenceImage, numImages, aspectRatio, setGeneratedImages, setSelectedImageIndex, tabStates, modelConfig]);

  const dataUrlToSourceImage = (dataUrl: string): SourceImage | null => {
    const match = dataUrl.match(/^data:(image\/[a-z]+);base64,(.+)$/);
    if (match && match[1] && match[2]) {
        return { mimeType: match[1], base64: match[2] };
    }
    return null;
  }
  
  // (Removed handleGenerateInteriorSketch)

  const handleUpscale = async (index: number, target: '2k' | '4k') => {
      // ... (same as before)
      const sourceDataUrl = generatedImages[index];
      if (!sourceDataUrl) return;

      const imageToUpscale = dataUrlToSourceImage(sourceDataUrl);
      if (!imageToUpscale) {
          alert("Định dạng ảnh không hợp lệ để upscale.");
          return;
      }

      setUpscalingIndex(index);
      try {
          // Use the new upscale logic supporting Pro model
          const upscaledImage = await upscaleImage(imageToUpscale, target, { usePro: true, resolution: target.toUpperCase() as '2K' | '4K' });
          if (upscaledImage) {
              const newGeneratedImages = [...generatedImages];
              newGeneratedImages[index] = upscaledImage;
              setGeneratedImages(newGeneratedImages);
              setUpscaledImageForModal(upscaledImage);
              
              const historyUpdaters = [setExteriorHistory, setInteriorHistory, setFloorplanHistory, setFloorplan3DHistory, setMasterplanHistory];
              historyUpdaters.forEach(setter => {
                  setter(prev => prev.map(item => ({
                      ...item,
                      images: item.images.map(img => img === sourceDataUrl ? upscaledImage : img)
                  })));
              });

          } else {
              throw new Error("Quá trình upscale không trả về ảnh nào.");
          }
      } catch (error: any) {
          console.error(`Lỗi upscale lên ${target}:`, error);
          alert(`Đã xảy ra lỗi khi upscale ảnh lên ${target.toUpperCase()}.\nLỗi: ${error?.message || "Lỗi không xác định"}`);
      } finally {
          setUpscalingIndex(null);
      }
  };

 const clearRenderHistory = (type: RenderTab) => {
  if (!window.confirm("Bạn có chắc muốn xóa toàn bộ lịch sử?")) return;

  const map: Record<RenderTab, string> = {
    exterior: 'exteriorRenderHistory',
    interior: 'interiorRenderHistory',
    floorplan: 'floorplanHistory',
    '3d_floorplan': 'floorplan3DHistory',
    masterplan: 'masterplanHistory',
  };

  try {
    localStorage.removeItem(map[type]);  
  } catch {}

  if (type === 'exterior') setExteriorHistory([]);
  if (type === 'interior') setInteriorHistory([]);
  if (type === 'floorplan') setFloorplanHistory([]);
  if (type === '3d_floorplan') setFloorplan3DHistory([]);
  if (type === 'masterplan') setMasterplanHistory([]);
};

  
const handleSelectRenderHistoryItem = (item: RenderHistoryItem, type: RenderTab) => {
  // ... (same as before)
  // 1) restore global
  if (item.global?.numImages != null) setNumImages(item.global.numImages);
  if (item.global?.aspectRatio != null) setAspectRatio(item.global.aspectRatio);
  if (item.global?.renderStyle != null) setRenderStyle(item.global.renderStyle);
  if (item.global?.floorplanRenderStyle != null) {
    setFloorplanRenderStyle(item.global.floorplanRenderStyle);
  }

  const snap: any = item.snapshot || {};

  // 2) bật cờ skip để không bị useEffect ghép prompt ghi đè
  if (type === 'exterior') skipExteriorPromptRecalcRef.current = true;
  if (type === 'interior') skipInteriorPromptRecalcRef.current = true;

  // 3) restore dropdown (EXTERIOR)
  if (type === 'exterior') {
    if (snap.exteriorContext != null) setExteriorContext(snap.exteriorContext);
    if (snap.exteriorLighting != null) setExteriorLighting(snap.exteriorLighting);
    if (snap.exteriorTone != null) setExteriorTone(snap.exteriorTone);
    if (snap.exteriorCustomPrompt != null) setExteriorCustomPrompt(snap.exteriorCustomPrompt);
  }

  // (nếu sau này bạn muốn restore dropdown interior thì thêm tương tự ở đây)

  // 4) restore tab state + ảnh
  setTabStates(prev => ({
    ...prev,
    [type]: {
      ...prev[type],
      ...(item.snapshot || {}),
      generatedImages: item.images,
      selectedImageIndex: 0,
    }
  }));

  // 5) restore prompt text cho textbox
  if (type === 'exterior') setExteriorPrompt(item.prompt);
  else if (type === 'interior') setInteriorPrompt(item.prompt);
  else if (type === 'floorplan') setFloorplanPrompt(item.prompt);
  else if (type === '3d_floorplan') setFloorplan3DPrompt(item.prompt);
  else if (type === 'masterplan') setMasterplanPrompt(item.prompt);

  // 6) chuyển tab
  setActiveTab('render');
  setActiveRenderType(type);

  window.scrollTo({ top: 0, behavior: 'smooth' });
};

// ===== Improve Render History actions =====
const clearImproveRenderHistory = () => {
  if (!window.confirm("Bạn có chắc muốn xóa toàn bộ lịch sử cải thiện render?")) return;
  setImproveRenderHistory([]);
  localStorage.removeItem("improveRenderHistory");
};


const handleSelectImproveRenderHistoryItem = (item: RenderHistoryItem) => {
  const mode: 'exterior' | 'interior' = item.renderType === 'interior' ? 'interior' : 'exterior';
  // restore substate snapshot + final images
  const snap: any = item.snapshot || {};
  setImproveRenderState(prev => ({
    ...prev,
    [mode]: {
      ...prev[mode],
      ...snap,
      finalImages: item.images,
      // đảm bảo UI không bị kẹt loading khi restore
      isLoading: false,
      loadingMessage: '',
      isGeneratingFinal: false,
    }
  }));

  setActiveTab('improve_render');
  window.scrollTo({ top: 0, behavior: 'smooth' });
};



  const handleEditRequest = (imageUrl: string) => {
      const imageToEdit = dataUrlToSourceImage(imageUrl);
      if (imageToEdit) {
          setImageEditorState(prev => ({ ...initialImageEditorState, sourceImage: imageToEdit }));
          setActiveTab('edit');
          setActiveEditType('add_remove');
          window.scrollTo({ top: 0, behavior: 'smooth' });
      }
  };

  const handleChangeAngle = (index: number) => {
    const imageUrl = generatedImages[index];
    if (!imageUrl) return;
    
    const imageToUse = dataUrlToSourceImage(imageUrl);
    if (imageToUse) {
        setSourceImage(imageToUse);
        setReferenceImage(null);
        angleSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleFullscreen = (index: number) => {
    if (generatedImages.length > 0) {
      setFullscreenState({ images: generatedImages, startIndex: index });
    }
  };

  const handleCreateVideoRequest = (imageUrl: string) => {
    const imageToUse = dataUrlToSourceImage(imageUrl);
    if (imageToUse) {
        setUtilitiesState(prev => ({ ...prev, video: { ...prev.video, sourceImage: imageToUse } }));
        setInitialUtility('create_video');
        setActiveTab('utilities');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };
  
  const handleStartNewRenderFlow = (image: SourceImage) => {
    setActiveTab('render');
    setActiveRenderType('exterior');
    setTabStates(prev => ({ ...prev, exterior: { ...initialTabState, sourceImage: image } }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEditComplete = (details: Omit<EditHistoryItem, 'id' | 'timestamp'>) => {
    const newHistoryItem: EditHistoryItem = { id: Date.now(), timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }), ...details };
    setEditHistory(prev => [newHistoryItem, ...prev]);
  };

  const clearEditHistory = () => {
    if(window.confirm('Bạn có chắc muốn xóa toàn bộ lịch sử chỉnh sửa?')) {
        setEditHistory([]);
    }
  };

  const handleSelectEditHistoryItem = (item: EditHistoryItem) => {
    setImageEditorState({
        sourceImage: item.sourceImage,
        prompt: item.prompt,
        resultImage: item.resultImage,
        maskImageForHistory: item.maskImage,
        brushSize: 40,
        isLoading: false,
        drawingHistory: [],
    });
    setActiveTab('edit');
    setActiveEditType('add_remove');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

    const handleUtilitiesGenerationComplete = (details: { prompt: string, images: string[] } & Omit<RenderHistoryItem, "id" | "timestamp" | "prompt" | "images">) => {
        const newHistoryItem: RenderHistoryItem = {
          id: Date.now(),
          timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
          ...details,
        };
        setUtilitiesHistory(prev => [newHistoryItem, ...prev]);
    };

    const handleSyncGenerationComplete = (details: { prompt: string, images: string[] }) => {
        const newHistoryItem: RenderHistoryItem = {
            id: Date.now(),
            timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
            ...details
        };
        setSyncHistory(prev => [newHistoryItem, ...prev]);
    };


    useEffect(() => {
      const img = upscaleState.resultImage;
      if (!img) return;
      if (lastUpscaleRef.current === img) return;
      lastUpscaleRef.current = img;
      const prompt = `Upscale • ${upscaleState.currentResolution ?? "N/A"}`;
      const item: RenderHistoryItem = {
        id: Date.now(),
        timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
        images: [img],
        prompt,
      };
      setUpscaleHistory((prev) => [item, ...prev]);
    }, [upscaleState.resultImage, upscaleState.currentResolution]);

  const clearUtilitiesHistory = () => {
    if (window.confirm('Bạn có chắc muốn xóa toàn bộ lịch sử tiện ích?')) {
      setUtilitiesHistory([]);
    }
  };

  const clearSyncHistory = () => {
      if (window.confirm('Bạn có chắc muốn xóa toàn bộ lịch sử đồng bộ?')) {
          setSyncHistory([]);
      }
  };

  const handleMergeFurnitureGenerationComplete = (prompt: string, images: string[]) => {
    const newHistoryItem: RenderHistoryItem = { 
        id: Date.now(), 
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }), 
        images, 
        prompt
    };
    setMergeFurnitureHistory(prev => [newHistoryItem, ...prev]);
  };

  const clearMergeFurnitureHistory = () => {
    if (window.confirm('Bạn có chắc muốn xóa toàn bộ lịch sử ghép nội thất?')) {
      setMergeFurnitureHistory([]);
    }
  };

  const handleReplaceModelGenerationComplete = (prompt: string, images: string[]) => {
    const newHistoryItem: RenderHistoryItem = { id: Date.now(), timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }), images, prompt, };
    setReplaceModelHistory(prev => [newHistoryItem, ...prev]);
  };

  const clearReplaceModelHistory = () => {
    if (window.confirm('Bạn có chắc muốn xóa toàn bộ lịch sử thay thế model?')) {
      setReplaceModelHistory([]);
    }
  };
  
  const handleChangeMaterialGenerationComplete = (prompt: string, images: string[]) => {
    const newHistoryItem: RenderHistoryItem = { id: Date.now(), timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }), images, prompt, };
    setChangeMaterialHistory(prev => [newHistoryItem, ...prev]);
  };

  const clearChangeMaterialHistory = () => {
    if (window.confirm('Bạn có chắc muốn xóa toàn bộ lịch sử đổi vật liệu?')) {
      setChangeMaterialHistory([]);
    }
  };

  const handleAnglePresetChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedAngleText = event.target.value;
    if (selectedAngleText) {
        setAnglePrompt(selectedAngleText);
    }
  };

  const handleAnalyzeFloorplan = async () => {
      const { sourceImage } = tabStates.floorplan;
      if (!sourceImage) {
          alert("Vui lòng tải lên ảnh floorplan trước.");
          return;
      }
      
      const roomTypeText = roomTypeOptions.find(o => o.value === roomType)?.label || roomType;
      const roomStyleText = roomStyleOptions.find(o => o.value === roomStyle)?.label || roomStyle;

      updateActiveTabState({ isAnalyzingFloorplan: true });
      try {
          const generatedPrompt = await analyzeFloorplan(sourceImage, roomTypeText, roomStyleText);
          
          let prefix = '';
          switch (floorplanRenderStyle) {
              case 'Phối cảnh render vray': prefix = "Ảnh render Vray nội thất của"; break;
              case 'Phối cảnh thực tế':
              default: prefix = "Ảnh chụp thực tế không gian nội thất"; break;
          }
          
          setFloorplanPrompt(`${prefix} ${generatedPrompt}`);
      } catch (error: any) {
          console.error("Lỗi phân tích mặt bằng:", error);
          alert(`Không thể phân tích mặt bằng.\nLỗi: ${error?.message || "Lỗi không xác định"}`);
      } finally {
          updateActiveTabState({ isAnalyzingFloorplan: false });
      }
  };

  const handleAnalyze3DFloorplan = async () => {
      const { sourceImage, floorplan3DBuildingStyle, floorplan3DStyle, floorplan3DLighting, floorplan3DViewType } = tabStates['3d_floorplan'];
      if (!sourceImage) {
          alert("Vui lòng tải lên ảnh mặt bằng 2D trước.");
          return;
      }

      updateActiveTabState({ isAnalyzing3DFloorplan: true });
      try {
          const generatedPrompt = await analyze3DFloorplan(
              sourceImage, 
              floorplan3DBuildingStyle || '', 
              floorplan3DStyle || '', 
              floorplan3DLighting || '',
              floorplan3DViewType || 'Isometric'
          );
          setFloorplan3DPrompt(generatedPrompt);
      } catch (error: any) {
          console.error("Lỗi phân tích mặt bằng 3D:", error);
          alert(`Không thể phân tích mặt bằng 3D.\nLỗi: ${error?.message || "Lỗi không xác định"}`);
      } finally {
          updateActiveTabState({ isAnalyzing3DFloorplan: false });
      }
  };

  const handleAnalyzeMasterplan = async () => {
      const { sourceImage } = tabStates.masterplan;
      if (!sourceImage) {
          alert("Vui lòng tải lên ảnh masterplan trước.");
          return;
      }

      updateActiveTabState({ isAnalyzingMasterplan: true });
      try {
          const generatedPrompt = await analyzeMasterplan(sourceImage);
          // Combine with current style/context settings if needed, but analysis usually provides full detail.
          // We prepend the style to ensure consistency.
          setMasterplanPrompt(`${renderStyle}. ${generatedPrompt}`);
      } catch (error: any) {
          console.error("Lỗi phân tích quy hoạch tổng thể:", error);
          alert(`Không thể phân tích mặt bằng tổng thể.\nLỗi: ${error?.message || "Lỗi không xác định"}`);
      } finally {
          updateActiveTabState({ isAnalyzingMasterplan: false });
      }
  };

  const getCurrentEditImage = () => {
    switch (activeEditType) {
        case 'add_remove': return imageEditorState.sourceImage;
        case 'crop_to_edit': return cropToEditState.sourceImage;
        case 'replace_model': return replaceModelState.sourceImage;
        case 'add_object': return addObjectState.sourceImage;
        case 'change_material': return changeMaterialState.sourceImage;
        case 'note_edit': return noteEditState.sourceImage;
        default: return null;
    }
  };

  const handleQuickTransfer = (target: EditType) => {
    const imageToTransfer = getCurrentEditImage();
    if (!imageToTransfer) return;

    // Reset target state and inject image
    switch (target) {
        case 'add_remove':
            setImageEditorState({ ...initialImageEditorState, sourceImage: imageToTransfer });
            break;
        case 'crop_to_edit':
            setCropToEditState({ ...initialCropToEditState, sourceImage: imageToTransfer });
            break;
        case 'replace_model':
            setReplaceModelState({ ...initialReplaceModelState, sourceImage: imageToTransfer });
            break;
        case 'add_object':
            setAddObjectState({ ...initialAddObjectState, sourceImage: imageToTransfer });
            break;
        case 'change_material':
            setChangeMaterialState({ ...initialChangeMaterialState, sourceImage: imageToTransfer });
            break;
        case 'note_edit':
            setNoteEditState({ ...initialNoteEditState, sourceImage: imageToTransfer });
            break;
    }
    setActiveEditType(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isBusy = isLoading || upscalingIndex !== null;
  const selectCommonStyles = "w-full bg-[var(--bg-surface-3)] p-3 rounded-md text-sm focus:ring-2 focus:ring-[var(--ring-focus)] focus:outline-none appearance-none";
  
  const renderOptionsUI = (
    <div className="grid grid-cols-2 gap-4 my-4">
        <div>
            <label className="block text-sm font-medium text-[var(--text-secondary)] mb-2">Số lượng ảnh</label>
            <div className="flex items-center gap-2 bg-[var(--bg-surface-3)] rounded-md p-1">
                {[1, 2, 4].map(n => (
                    <button 
                        key={n}
                        onClick={() => setNumImages(n)}
                        className={`w-full text-sm font-semibold py-1.5 rounded-md transition-colors ${numImages === n ? 'bg-[var(--bg-interactive)] text-[var(--text-interactive)] shadow' : 'bg-transparent text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)]'}`}
                    >
                        {n}
                    </button>
                ))}
            </div>
        </div>
        <div>
            <label className="block text-sm font-medium text-[var(--text-secondary)] mb-2">Tỷ lệ khung hình</label>
            <select 
                value={aspectRatio} 
                onChange={(e) => setAspectRatio(e.target.value)} 
                className={selectCommonStyles}
                style={{ backgroundImage: 'var(--select-arrow-svg)', backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.5em 1.5em', }}
            >
                <option value="Auto">Tự động</option>
                <option value="1:1">1:1 (Vuông)</option>
                <option value="16:9">16:9 (Ngang)</option>
                <option value="9:16">9:16 (Dọc)</option>
                <option value="4:3">4:3 (Ngang)</option>
                <option value="3:4">3:4 (Dọc)</option>
            </select>
        </div>
    </div>
  );

  return (
    <>
      {!showApp && <LandingPage onEnter={() => setShowApp(true)} onQuickLink={handleQuickLink} theme={theme} setTheme={setTheme} lang={lang} toggleLanguage={toggleLanguage} />
}
      {showApp &&
      <div className="min-h-screen p-8 fade-in-up">
        {/* ... (rest of the JSX remains the same as provided App.tsx) */}
        <header className="text-center mb-10 relative">
            {/* ... (header content) */}
            <div className="absolute top-1/2 left-0 -translate-y-1/2 flex items-center gap-2">
            {/* Back */}
            <button
              onClick={() => setShowApp(false)}
              className="w-10 h-10 flex items-center justify-center rounded-full border border-[var(--border-1)] bg-[var(--bg-surface-1)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-interactive)] hover:bg-[var(--bg-surface-2)] transition-all duration-300 shadow-md"
              aria-label="Quay lại trang bìa"
              title="Quay lại trang bìa"
            >
              <Icon name="arrow-uturn-left" className="w-5 h-5" />
            </button>

            {/* Lang switch (mini) */}
            <button
              onClick={toggleLanguage}
              className="relative w-[68px] h-[30px] rounded-full border backdrop-blur-md transition-all"
              style={{
                background: "rgba(255,255,255,0.10)",
                borderColor: "rgba(255,255,255,0.22)",
                boxShadow: "0 8px 24px rgba(0,0,0,0.20)",
              }}
              aria-label="Toggle language"
              title="VI / EN"
            >
              {/* active fill */}
              <div
                className="absolute inset-[3px] rounded-full transition-all duration-300"
                style={{
                  background:
                    lang === "en" ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.12)",
                }}
              />

              {/* knob */}
              <div
                className="absolute top-[4px] left-[4px] w-[22px] h-[22px] rounded-full transition-transform duration-300"
                style={{
                  transform: lang === "vi" ? "translateX(0px)" : "translateX(36px)",
                  background: "rgba(255,255,255,0.92)",
                  boxShadow: "0 6px 14px rgba(0,0,0,0.28)",
                }}
              />

              {/* text */}
              <div className="absolute inset-0 flex items-center justify-between px-2 text-[10px] font-semibold">
                <span style={{ color: lang === "vi" ? "white" : "rgba(255,255,255,0.55)" }}>
                  VI
                </span>
                <span style={{ color: lang === "en" ? "white" : "rgba(255,255,255,0.55)" }}>
                  EN
                </span>
              </div>
            </button>
          </div>

          <h1 className="text-3xl md:text-4xl font-bold tracking-wider text-[var(--text-primary)] uppercase font-montserrat">
            <span className="text-[var(--text-accent)]">A8DESIGN.WORK</span> RENDERING
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-3 tracking-widest">Liên hệ: 091.268.5283</p>
          <div className="flex items-center justify-center gap-4 mt-4">
            <a href="/" target="_blank" rel="noopener noreferrer" className="text-[var(--text-secondary)] hover:text-[var(--text-interactive)] transition-colors" title="Website">
                <Icon name="globe" className="w-6 h-6" />
            </a>
            <a href="https://www.facebook.com/" target="_blank" rel="noopener noreferrer" className="text-[var(--text-secondary)] hover:text-[#1877F2] transition-colors" title="Facebook">
                <Icon name="facebook" className="w-6 h-6" />
            </a>
            <a href="https://www.tiktok.com/" target="_blank" rel="noopener noreferrer" className="text-[var(--text-secondary)] hover:text-[#ff0050] transition-colors" title="TikTok">
                <Icon name="tiktok" className="w-6 h-6" />
            </a>
          </div>
          <div className="absolute top-0 right-0 flex flex-col items-end gap-3">
              <div onMouseLeave={() => setIsThemeSelectorOpen(false)}>
                  <div className="flex items-center justify-end bg-[var(--bg-surface-1)] border border-[var(--border-1)] rounded-full shadow-lg">
                      <div 
                          className={`flex items-center transition-all duration-300 ease-in-out overflow-hidden ${isThemeSelectorOpen ? 'max-w-3xl' : 'max-w-0'}`}
                      >
                          <div className="flex items-center gap-1 pl-3 pr-2 whitespace-nowrap">
                              <button onClick={() => setTheme('dark')} className="group flex items-center gap-1.5 p-2 rounded-full hover:bg-[var(--bg-surface-2)] text-left text-[var(--text-primary)] transition-colors">
                                  <Icon name="moon" className="w-5 h-5 text-indigo-400 transition-transform duration-200 ease-in-out group-hover:scale-125" />
                              </button>
                              <button onClick={() => setTheme('light')} className="group flex items-center gap-1.5 p-2 rounded-full hover:bg-[var(--bg-surface-2)] text-left text-[var(--text-primary)] transition-colors">
                                  <Icon name="sun" className="w-5 h-5 text-amber-500 transition-transform duration-200 ease-in-out group-hover:scale-125" />
                              </button>
                              <button onClick={() => setTheme('beach')} className="group flex items-center gap-1.5 p-2 rounded-full hover:bg-[var(--bg-surface-2)] text-left text-[var(--text-primary)] transition-colors">
                                  <Icon name="sparkles" className="w-5 h-5 text-cyan-400 transition-transform duration-200 ease-in-out group-hover:scale-125" />
                              </button>
                              <button onClick={() => setTheme('orange')} className="group flex items-center gap-1.5 p-2 rounded-full hover:bg-[var(--bg-surface-2)] text-left text-[var(--text-primary)] transition-colors">
                                  <Icon name="sparkles" className="w-5 h-5 text-orange-400 transition-transform duration-200 ease-in-out group-hover:scale-125" />
                              </button>
                              <button onClick={() => setTheme('green')} className="group flex items-center gap-1.5 p-2 rounded-full hover:bg-[var(--bg-surface-2)] text-left text-[var(--text-primary)] transition-colors">
                                  <Icon name="beaker" className="w-5 h-5 text-lime-400 transition-transform duration-200 ease-in-out group-hover:scale-125" />
                              </button>
                              <button onClick={() => setTheme('christmas')} className="group flex items-center gap-1.5 p-2 rounded-full hover:bg-[var(--bg-surface-2)] text-left text-[var(--text-primary)] transition-colors">
                                  <Icon name="snowflake" className="w-5 h-5 text-sky-300 transition-transform duration-200 ease-in-out group-hover:scale-125" />
                              </button>
                              <button onClick={() => setTheme('tet')} className="group flex items-center gap-1.5 p-2 rounded-full hover:bg-[var(--bg-surface-2)] text-left text-[var(--text-primary)] transition-colors">
                                  <Icon name="sparkles" className="w-5 h-5 text-amber-400 transition-transform duration-200 ease-in-out group-hover:scale-125" />
                              </button>
                          </div>
                      </div>
                      <button
                          className="p-3 rounded-full hover:bg-[var(--bg-surface-2)] transition-colors flex-shrink-0 z-10"
                          aria-label="Đổi chủ đề"
                          onMouseEnter={() => setIsThemeSelectorOpen(true)}
                      >
                          {theme === 'dark' && <Icon name="moon" className="w-6 h-6 text-indigo-400" />}
                          {theme === 'light' && <Icon name="sun" className="w-6 h-6 text-amber-500" />}
                          {theme === 'beach' && <Icon name="sparkles" className="w-6 h-6 text-cyan-400" />}
                          {theme === 'orange' && <Icon name="sparkles" className="w-6 h-6 text-orange-400" />}
                          {theme === 'green' && <Icon name="beaker" className="w-6 h-6 text-lime-400" />}
                          {theme === 'christmas' && <Icon name="snowflake" className="w-6 h-6 text-sky-300" />}
                          {theme === 'tet' && <Icon name="sparkles" className="w-6 h-6 text-amber-400" />}
                      </button>
                  </div>
              </div>
              <ModelSelector config={modelConfig} onChange={setModelConfig} />
          </div>
        </header>

        <div className="max-w-[1920px] mx-auto">
            <div className="mb-8 overflow-x-auto pb-2">
                <nav ref={tabsRef} className="relative w-max mx-auto flex items-center gap-2 bg-[var(--bg-surface-1)]/60 backdrop-blur-sm p-1.5 rounded-full border border-[var(--border-1)] shadow-lg">
                    <div
                        className={`absolute h-[calc(100%-0.75rem)] top-[0.375rem] bg-[var(--bg-surface-3)] rounded-full transition-all duration-300 ease-in-out ${sliderStyle.width > 0 ? 'opacity-100' : 'opacity-0'}`}
                        style={{
                            left: `${sliderStyle.left}px`,
                            width: `${sliderStyle.width}px`,
                        }}
                    />
                    <TabButton ref={tabRefs.render} label="Render" icon="photo" isActive={activeTab === 'render'} onClick={() => setActiveTab('render')} />
                    <TabButton ref={tabRefs.improve_render} label="Cải Thiện Render" icon="beaker" isActive={activeTab === 'improve_render'} onClick={() => setActiveTab('improve_render')} />
                    <TabButton ref={tabRefs.upscale} label="Upscale" icon="arrows-pointing-out" isActive={activeTab === 'upscale'} onClick={() => setActiveTab('upscale')} />
                    <TabButton ref={tabRefs.perspective_sync} label="Đồng Bộ" icon="viewfinder" isActive={activeTab === 'perspective_sync'} onClick={() => setActiveTab('perspective_sync')} />
                    <TabButton ref={tabRefs.edit} label="Chỉnh sửa" icon="brush" isActive={activeTab === 'edit'} onClick={() => setActiveTab('edit')} />
                    <TabButton ref={tabRefs.canvas} label="Canvas" icon="squares-plus" isActive={activeTab === 'canvas'} onClick={() => setActiveTab('canvas')} />
                    <TabButton ref={tabRefs.utilities} label="Tiện Ích Khác" icon="bookmark" isActive={activeTab === 'utilities'} onClick={() => { setActiveTab('utilities'); setInitialUtility(null); }} />
                </nav>
            </div>

          <main>
            <div className={activeTab === 'render' ? 'fade-in-up' : 'hidden'}>
              <div className="mb-6 flex justify-center items-center gap-2 p-1.5 bg-[var(--bg-surface-2)]/50 rounded-full w-max mx-auto overflow-x-auto">
                  <button onClick={() => setActiveRenderType('exterior')} className={`px-5 py-2 text-sm font-semibold rounded-full transition-colors flex items-center gap-2 flex-shrink-0 ${activeRenderType === 'exterior' ? 'bg-[var(--bg-surface-3)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                      <Icon name="photo" className="w-5 h-5" /> Render Ngoại Thất
                  </button>
                  <button onClick={() => setActiveRenderType('interior')} className={`px-5 py-2 text-sm font-semibold rounded-full transition-colors flex items-center gap-2 flex-shrink-0 ${activeRenderType === 'interior' ? 'bg-[var(--bg-surface-3)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                      <Icon name="home" className="w-5 h-5" /> Render Nội Thất
                  </button>
                  <button onClick={() => setActiveRenderType('floorplan')} className={`px-5 py-2 text-sm font-semibold rounded-full transition-colors flex items-center gap-2 flex-shrink-0 ${activeRenderType === 'floorplan' ? 'bg-[var(--bg-surface-3)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                      <Icon name="cube" className="w-5 h-5" /> Floorplan to 3D
                  </button>
                  <button onClick={() => setActiveRenderType('3d_floorplan')} className={`px-5 py-2 text-sm font-semibold rounded-full transition-colors flex items-center gap-2 flex-shrink-0 ${activeRenderType === '3d_floorplan' ? 'bg-[var(--bg-surface-3)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                      <Icon name="cube" className="w-5 h-5" /> Floorplan to 3D Floorplan
                  </button>
                  <button onClick={() => setActiveRenderType('masterplan')} className={`px-5 py-2 text-sm font-semibold rounded-full transition-colors flex items-center gap-2 flex-shrink-0 ${activeRenderType === 'masterplan' ? 'bg-[var(--bg-surface-3)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                      <Icon name="arrows-expand" className="w-5 h-5" /> Masterplan to 3D
                  </button>
              </div>

              {/* Exterior Tab Content */}
              <div className={activeRenderType === 'exterior' ? 'fade-in-up' : 'hidden'}>
                <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
                  <div className="xl:col-span-1 flex flex-col gap-6">
                    <Section title="1. Tải Lên Ảnh Ngoại Thất">
                      <ImageUpload sourceImage={tabStates.exterior.sourceImage} onImageUpload={(img) => setTabStates(p => ({...p, exterior: {...p.exterior, sourceImage: img, referenceImage: null}}))} onRemove={() => setTabStates(p => ({...p, exterior: {...p.exterior, sourceImage: null, referenceImage: null}}))} />
                    </Section>
                    <Section title="2. Mô Tả & Tùy Chọn">
                        <div className="space-y-4">
                            <ReferenceImageUpload image={tabStates.exterior.referenceImage} onUpload={(img) => setTabStates(p => ({...p, exterior: {...p.exterior, referenceImage: img}}))} onRemove={() => setTabStates(p => ({...p, exterior: {...p.exterior, referenceImage: null}}))} />
                            <textarea value={exteriorCustomPrompt} onChange={(e) => setExteriorCustomPrompt(e.target.value)} placeholder="Thêm mô tả tùy chỉnh (ví dụ: nhà 1 tầng, có gara...)" className="w-full bg-[var(--bg-surface-3)] p-2 rounded-md h-20 resize-none text-sm focus:ring-2 focus:ring-[var(--ring-focus)] focus:outline-none" />
                            <div className="grid grid-cols-2 gap-3">
                              <div className="col-span-2">
                                <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Style ảnh</label>
                                <select 
                                    value={renderStyle} 
                                    onChange={(e) => setRenderStyle(e.target.value)} 
                                    className={`${selectCommonStyles} pr-8 text-xs`}
                                    style={{backgroundImage: 'var(--select-arrow-svg)', backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.2em 1.2em'}}
                                >
                                    <option value="Ảnh chụp thực tế công trình">Ảnh chụp thực tế công trình</option>
                                    <option value="Ảnh render Vray">Ảnh render Vray</option>
                                </select>
                              </div>
                              <div className="col-span-2">
                                  <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Bối cảnh</label>
                                  <select onChange={(e) => setExteriorContext(e.target.value)} value={exteriorContext} className={`${selectCommonStyles} pr-8 text-xs`} style={{backgroundImage: 'var(--select-arrow-svg)', backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.2em 1.2em'}}>
                                      <option value="">Chọn bối cảnh...</option>
                                      {exteriorContextOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                  </select>
                              </div>
                              <div>
                                  <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Ánh sáng</label>
                                  <select onChange={(e) => setExteriorLighting(e.target.value)} value={exteriorLighting} className={`${selectCommonStyles} pr-8 text-xs`} style={{backgroundImage: 'var(--select-arrow-svg)', backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.2em 1.2em'}}>
                                      <option value="">Chọn ánh sáng...</option>
                                      {exteriorLightingOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                  </select>
                              </div>
                              <div>
                                  <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Tone màu</label>
                                  <select onChange={(e) => setExteriorTone(e.target.value)} value={exteriorTone} className={`${selectCommonStyles} pr-8 text-xs`} style={{backgroundImage: 'var(--select-arrow-svg)', backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.2em 1.2em'}}>
                                      <option value="">Chọn tone...</option>
                                      {exteriorToneOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                  </select>
                              </div>
                            </div>
                            <div className="pt-2">
                                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Prompt cuối cùng:</label>
                                <div className="bg-[var(--bg-surface-4)]/50 p-2 rounded-md text-xs text-[var(--text-primary)] border border-[var(--border-2)] min-h-[4rem] max-h-[6rem] overflow-y-auto select-all">{exteriorPrompt}</div>
                            </div>
                            {renderOptionsUI}
                            <button onClick={() => handleGeneration(exteriorPrompt, 'exterior', false)} disabled={isBusy || !tabStates.exterior.sourceImage} className="w-full bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] text-[var(--text-interactive)] font-bold py-3 px-4 rounded transition-colors flex items-center justify-center gap-2 disabled:bg-[var(--bg-disabled)] disabled:cursor-not-allowed">
                              <Icon name="sparkles" className="w-5 h-5" /> Tạo Ảnh Thực Tế
                            </button>
                        </div>
                    </Section>
                    <div ref={angleSectionRef}>
                      <Section title="3. Đổi Góc Chụp">
                        <div className="space-y-3">
                            <textarea value={anglePrompt} onChange={(e) => setAnglePrompt(e.target.value)} placeholder="Ví dụ: Góc chụp từ dưới lên (low angle)..." className="w-full bg-[var(--bg-surface-3)] p-2 rounded-md h-20 resize-none text-sm focus:ring-2 focus:ring-[var(--ring-focus)] focus:outline-none" />
                            <select onChange={handleAnglePresetChange} value="" className={`${selectCommonStyles} text-xs`} style={{backgroundImage: 'var(--select-arrow-svg)', backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.2em 1.2em', paddingRight: '2rem'}}>
                              <option value="" disabled>Hoặc chọn một góc chụp có sẵn</option>
                              {angleOptions.map(option => <option key={option.value} value={option.label}>{option.label}</option>)}
                            </select>
                            <button onClick={() => handleGeneration(anglePrompt, 'exterior', true)} disabled={isBusy || !tabStates.exterior.sourceImage} className="w-full bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] text-[var(--text-interactive)] font-bold py-3 px-4 rounded transition-colors flex items-center justify-center gap-2 disabled:bg-[var(--bg-disabled)] disabled:cursor-not-allowed">
                              <Icon name="sparkles" className="w-5 h-5" /> Tạo Góc Chụp Mới
                            </button>
                        </div>
                      </Section>
                    </div>
                  </div>
                  <div className="xl:col-span-3 flex flex-col gap-6">
                    <ResultDisplay sourceImage={tabStates.exterior.sourceImage} images={tabStates.exterior.generatedImages} isLoading={isLoading} onUpscale={handleUpscale} upscalingIndex={upscalingIndex} onEditRequest={handleEditRequest} selectedImageIndex={tabStates.exterior.selectedImageIndex} onSelectImageIndex={(idx) => setTabStates(p => ({...p, exterior: {...p.exterior, selectedImageIndex: idx}}))} onChangeAngle={handleChangeAngle} onFullscreen={handleFullscreen} onCreateVideoRequest={handleCreateVideoRequest} onAdjustRequest={setImageToAdjust} showChangeAngleButton={true} />
                    <HistoryPanel title="Lịch Sử Render Ngoại Thất" history={exteriorHistory} onClear={() => clearRenderHistory('exterior')} onSelect={(item) => handleSelectRenderHistoryItem(item, 'exterior')} emptyText="Chưa có lịch sử render ngoại thất."/>
                  </div>
                </div>
              </div>
              
              {/* Interior Tab Content */}
              <div className={activeRenderType === 'interior' ? 'fade-in-up' : 'hidden'}>
                <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
                  <div className="xl:col-span-1 flex flex-col gap-6">
                    <Section title="1. Tải Lên Ảnh Nội Thất">
                      <ImageUpload sourceImage={tabStates.interior.sourceImage} onImageUpload={handleImageUpload} onRemove={() => setTabStates(p => ({...p, interior: {...initialTabState, interiorFunction: 'living_room', interiorStyle: 'modern', interiorLighting: 'natural_daylight', interiorCustomPrompt: ''}}))} />
                    </Section>

                    <Section title="2. Mô Tả & Tùy Chọn">
                      <div className="space-y-4 disabled:opacity-50">
                        <ReferenceImageUpload image={tabStates.interior.referenceImage} onUpload={(img) => setTabStates(p => ({...p, interior: {...p.interior, referenceImage: img}}))} onRemove={() => setTabStates(p => ({...p, interior: {...p.interior, referenceImage: null}}))} />
                        <div className="mb-3">
                            <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Style ảnh</label>
                            <select 
                                value={renderStyle} 
                                onChange={(e) => setRenderStyle(e.target.value)} 
                                className={`${selectCommonStyles} text-xs`}
                                style={{backgroundImage: 'var(--select-arrow-svg)', backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.2em 1.2em'}}
                            >
                                <option value="Ảnh chụp thực tế công trình">Ảnh chụp thực tế công trình</option>
                                <option value="Ảnh render Vray">Ảnh render Vray</option>
                            </select>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="col-span-2">
                                <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Chức năng phòng</label>
                                <select value={tabStates.interior.interiorFunction} onChange={(e) => updateActiveTabState({ interiorFunction: e.target.value })} className={`${selectCommonStyles} text-xs`}>
                                    {roomTypeOptions.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                                    <option value="other">Khác (Tự nhập)...</option>
                                </select>
                                {tabStates.interior.interiorFunction === 'other' && (
                                    <input
                                        type="text"
                                        value={tabStates.interior.interiorCustomFunction}
                                        onChange={(e) => updateActiveTabState({ interiorCustomFunction: e.target.value })}
                                        placeholder="Nhập chức năng phòng..."
                                        className="w-full bg-[var(--bg-surface-3)] p-2 rounded-md text-xs focus:ring-2 focus:ring-[var(--ring-focus)] focus:outline-none mt-2"
                                    />
                                )}
                            </div>
                             <div>
                                <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Phong cách</label>
                                <select value={tabStates.interior.interiorStyle} onChange={(e) => updateActiveTabState({ interiorStyle: e.target.value })} className={`${selectCommonStyles} text-xs`}>
                                    {interiorStyleOptions.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                                    <option value="other">Khác...</option>
                                </select>
                                {tabStates.interior.interiorStyle === 'other' && (
                                    <input
                                        type="text"
                                        value={tabStates.interior.interiorCustomStyle}
                                        onChange={(e) => updateActiveTabState({ interiorCustomStyle: e.target.value })}
                                        placeholder="Nhập phong cách..."
                                        className="w-full bg-[var(--bg-surface-3)] p-2 rounded-md text-xs focus:ring-2 focus:ring-[var(--ring-focus)] focus:outline-none mt-2"
                                    />
                                )}
                            </div>
                             <div>
                                <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Ánh sáng</label>
                                <select value={tabStates.interior.interiorLighting} onChange={(e) => updateActiveTabState({ interiorLighting: e.target.value })} className={`${selectCommonStyles} text-xs`}>
                                    {interiorLightingOptions.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                                    <option value="other">Khác...</option>
                                </select>
                                {tabStates.interior.interiorLighting === 'other' && (
                                    <input
                                        type="text"
                                        value={tabStates.interior.interiorCustomLighting}
                                        onChange={(e) => updateActiveTabState({ interiorCustomLighting: e.target.value })}
                                        placeholder="Nhập loại ánh sáng..."
                                        className="w-full bg-[var(--bg-surface-3)] p-2 rounded-md text-xs focus:ring-2 focus:ring-[var(--ring-focus)] focus:outline-none mt-2"
                                    />
                                )}
                            </div>
                        </div>
                        <textarea value={tabStates.interior.interiorCustomPrompt} onChange={(e) => updateActiveTabState({ interiorCustomPrompt: e.target.value })} placeholder="Thêm mô tả tùy chỉnh..." className="w-full bg-[var(--bg-surface-3)] p-2 rounded-md h-20 resize-none text-sm focus:ring-2 focus:ring-[var(--ring-focus)] focus:outline-none" />
                        <div className="pt-2">
                            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Prompt cuối cùng:</label>
                            <div className="bg-[var(--bg-surface-4)]/50 p-2 rounded-md text-xs text-[var(--text-primary)] border border-[var(--border-2)] min-h-[4rem] max-h-[6rem] overflow-y-auto select-all">{interiorPrompt}</div>
                        </div>
                        {renderOptionsUI}
                        <button onClick={() => handleGeneration(interiorPrompt, 'interior', false)} disabled={isBusy || !tabStates.interior.sourceImage} className="w-full bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] text-[var(--text-interactive)] font-bold py-3 px-4 rounded transition-colors flex items-center justify-center gap-2 disabled:bg-[var(--bg-disabled)] disabled:cursor-not-allowed">
                            <Icon name="sparkles" className="w-5 h-5" /> Tạo Ảnh Thực Tế
                        </button>
                      </div>
                    </Section>
                    
                    <div ref={angleSectionRef}>
                      <Section title="3. Đổi Góc Chụp (Tùy chọn)">
                        <div className="space-y-3">
                            <p className="text-xs text-center text-[var(--text-secondary)]">Sử dụng ảnh gốc bạn đã tải lên.</p>
                            <textarea value={anglePrompt} onChange={(e) => setAnglePrompt(e.target.value)} placeholder="Ví dụ: Góc chụp từ dưới lên (low angle)..." className="w-full bg-[var(--bg-surface-3)] p-2 rounded-md h-20 resize-none text-sm focus:ring-2 focus:ring-[var(--ring-focus)] focus:outline-none" />
                            <select onChange={handleAnglePresetChange} value="" className={`${selectCommonStyles} text-xs`} style={{backgroundImage: 'var(--select-arrow-svg)', backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.2em 1.2em', paddingRight: '2rem'}}>
                              <option value="" disabled>Hoặc chọn một góc chụp có sẵn</option>
                              {angleOptions.map(option => <option key={option.value} value={option.label}>{option.label}</option>)}
                            </select>
                            <button onClick={() => handleGeneration(anglePrompt, 'interior', true)} disabled={isBusy || !tabStates.interior.sourceImage} className="w-full bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] text-[var(--text-interactive)] font-bold py-3 px-4 rounded transition-colors flex items-center justify-center gap-2 disabled:bg-[var(--bg-disabled)] disabled:cursor-not-allowed">
                              <Icon name="sparkles" className="w-5 h-5" /> Tạo Góc Chụp Mới
                            </button>
                        </div>
                      </Section>
                    </div>
                  </div>
                  <div className="xl:col-span-3 flex flex-col gap-6">
                    <ResultDisplay sourceImage={tabStates.interior.sourceImage} images={tabStates.interior.generatedImages} isLoading={isLoading} onUpscale={handleUpscale} upscalingIndex={upscalingIndex} onEditRequest={handleEditRequest} selectedImageIndex={tabStates.interior.selectedImageIndex} onSelectImageIndex={(idx) => setTabStates(p => ({...p, interior: {...p.interior, selectedImageIndex: idx}}))} onChangeAngle={handleChangeAngle} onFullscreen={handleFullscreen} onCreateVideoRequest={handleCreateVideoRequest} onAdjustRequest={setImageToAdjust} showChangeAngleButton={true} />
                    <HistoryPanel title="Lịch Sử Render Nội Thất" history={interiorHistory} onClear={() => clearRenderHistory('interior')} onSelect={(item) => handleSelectRenderHistoryItem(item, 'interior')} emptyText="Chưa có lịch sử render nội thất."/>
                  </div>
                </div>
              </div>

              {/* Floorplan Tab Content */}
              <div className={activeRenderType === 'floorplan' ? 'fade-in-up' : 'hidden'}>
                <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
                  <div className="xl:col-span-1 flex flex-col gap-6">
                    <Section title="1. Tải Lên Floorplan">
                      <ImageUpload sourceImage={tabStates.floorplan.sourceImage} onImageUpload={(img) => setTabStates(p => ({...p, floorplan: {...p.floorplan, sourceImage: img}}))} onRemove={() => setTabStates(p => ({...p, floorplan: {...p.floorplan, sourceImage: null, referenceImage: null}}))} />
                    </Section>
                    <Section title="2. Mô Tả & Tùy Chọn">
                        <div className="space-y-4">
                            <ReferenceImageUpload image={tabStates.floorplan.referenceImage} onUpload={(img) => setTabStates(p => ({...p, floorplan: {...p.floorplan, referenceImage: img}}))} onRemove={() => setTabStates(p => ({...p, floorplan: {...p.floorplan, referenceImage: null}}))} />
                            <div className="mb-3">
                                <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Style render</label>
                                <select 
                                    value={floorplanRenderStyle} 
                                    onChange={(e) => setFloorplanRenderStyle(e.target.value)} 
                                    className={`${selectCommonStyles} text-xs`}
                                    style={{backgroundImage: 'var(--select-arrow-svg)', backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.2em 1.2em'}}
                                >
                                    <option value="Phối cảnh thực tế">Phối cảnh thực tế</option>
                                    <option value="Phối cảnh render vray">Phối cảnh render vray</option>
                                </select>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Loại phòng</label>
                                    <select value={roomType} onChange={(e) => setRoomType(e.target.value)} className={`${selectCommonStyles} text-xs`} >
                                        {roomTypeOptions.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Phong cách</label>
                                    <select value={roomStyle} onChange={(e) => setRoomStyle(e.target.value)} className={`${selectCommonStyles} text-xs`}>
                                        {roomStyleOptions.map(opt => <option key={opt.value} value={opt.label}>{opt.label}</option>)}
                                    </select>
                                </div>
                            </div>
                            
                            <button
                                onClick={handleAnalyzeFloorplan}
                                disabled={tabStates.floorplan.isAnalyzingFloorplan || !tabStates.floorplan.sourceImage}
                                className="w-full bg-[var(--bg-surface-3)] hover:bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-semibold py-2 px-4 rounded transition-colors text-xs flex items-center justify-center gap-2 border border-[var(--border-interactive)] disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {tabStates.floorplan.isAnalyzingFloorplan ? (
                                    <>
                                        <div className="animate-spin rounded-full h-3 w-3 border-2 border-b-0 border-[var(--text-primary)]"></div>
                                        Đang phân tích...
                                    </>
                                ) : (
                                    <>
                                        <Icon name="sparkles" className="w-4 h-4 text-amber-400" />
                                        Phân Tích & Hoàn Thiện Prompt
                                    </>
                                )}
                            </button>

                            <textarea value={floorplanPrompt} onChange={(e) => setFloorplanPrompt(e.target.value)} className="w-full bg-[var(--bg-surface-3)] p-2 rounded-md h-32 resize-none text-sm focus:ring-2 focus:ring-[var(--ring-focus)] focus:outline-none" placeholder="Mô tả chi tiết nội thất, vật liệu, ánh sáng..."/>
                            {renderOptionsUI}
                            <button onClick={() => handleGeneration(floorplanPrompt, 'floorplan', false)} disabled={isBusy || !tabStates.floorplan.sourceImage} className="w-full bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] text-[var(--text-interactive)] font-bold py-3 px-4 rounded transition-colors flex items-center justify-center gap-2 disabled:bg-[var(--bg-disabled)] disabled:cursor-not-allowed">
                              <Icon name="sparkles" className="w-5 h-5" /> Tạo Ảnh 3D
                            </button>
                        </div>
                    </Section>
                    <div ref={angleSectionRef}>
                      <Section title="3. Đổi Góc Chụp">
                        <div className="space-y-3">
                            <textarea value={anglePrompt} onChange={(e) => setAnglePrompt(e.target.value)} placeholder="Ví dụ: Góc chụp từ dưới lên (low angle)..." className="w-full bg-[var(--bg-surface-3)] p-2 rounded-md h-20 resize-none text-sm focus:ring-2 focus:ring-[var(--ring-focus)] focus:outline-none" />
                            <select onChange={handleAnglePresetChange} value="" className={`${selectCommonStyles} text-xs`} style={{backgroundImage: 'var(--select-arrow-svg)', backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.2em 1.2em', paddingRight: '2rem'}}>
                              <option value="" disabled>Hoặc chọn một góc chụp có sẵn</option>
                              {angleOptions.map(option => <option key={option.value} value={option.label}>{option.label}</option>)}
                            </select>
                            <button onClick={() => handleGeneration(anglePrompt, 'floorplan', true)} disabled={isBusy || !tabStates.floorplan.sourceImage} className="w-full bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] text-[var(--text-interactive)] font-bold py-3 px-4 rounded transition-colors flex items-center justify-center gap-2 disabled:bg-[var(--bg-disabled)] disabled:cursor-not-allowed">
                              <Icon name="sparkles" className="w-5 h-5" /> Tạo Góc Chụp Mới
                            </button>
                        </div>
                      </Section>
                    </div>
                  </div>
                  <div className="xl:col-span-3 flex flex-col gap-6">
                    <ResultDisplay sourceImage={tabStates.floorplan.sourceImage} images={tabStates.floorplan.generatedImages} isLoading={isLoading} onUpscale={handleUpscale} upscalingIndex={upscalingIndex} onEditRequest={handleEditRequest} selectedImageIndex={tabStates.floorplan.selectedImageIndex} onSelectImageIndex={(idx) => setTabStates(p => ({...p, floorplan: {...p.floorplan, selectedImageIndex: idx}}))} onChangeAngle={handleChangeAngle} onFullscreen={handleFullscreen} onCreateVideoRequest={handleCreateVideoRequest} onAdjustRequest={setImageToAdjust} showChangeAngleButton={true} />
                    <HistoryPanel title="Lịch Sử Floorplan 3D" history={floorplanHistory} onClear={() => clearRenderHistory('floorplan')} onSelect={(item) => handleSelectRenderHistoryItem(item, 'floorplan')} emptyText="Chưa có lịch sử floorplan."/>
                  </div>
                </div>
              </div>

              {/* 3D Floorplan Tab Content */}
              <div className={activeRenderType === '3d_floorplan' ? 'fade-in-up' : 'hidden'}>
                <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
                  <div className="xl:col-span-1 flex flex-col gap-6">
                    <Section title="1. Tải Lên Floorplan">
                      <ImageUpload sourceImage={tabStates['3d_floorplan'].sourceImage} onImageUpload={(img) => setTabStates(p => ({...p, '3d_floorplan': {...p['3d_floorplan'], sourceImage: img}}))} onRemove={() => setTabStates(p => ({...p, '3d_floorplan': {...p['3d_floorplan'], sourceImage: null, referenceImage: null}}))} />
                    </Section>
                    <Section title="2. Tùy Chọn & Phân Tích">
                        <div className="space-y-4">
                            <ReferenceImageUpload image={tabStates['3d_floorplan'].referenceImage} onUpload={(img) => setTabStates(p => ({...p, '3d_floorplan': {...p['3d_floorplan'], referenceImage: img}}))} onRemove={() => setTabStates(p => ({...p, '3d_floorplan': {...p['3d_floorplan'], referenceImage: null}}))} />
                            
                            <div className="grid grid-cols-1 gap-3">
                                <div>
                                    <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Style công trình</label>
                                    <select 
                                        value={tabStates['3d_floorplan'].floorplan3DBuildingStyle} 
                                        onChange={(e) => updateActiveTabState({ floorplan3DBuildingStyle: e.target.value })} 
                                        className={`${selectCommonStyles} text-xs`}
                                    >
                                        {floorplan3DBuildingStyles.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Style góc chụp</label>
                                    <select 
                                        value={tabStates['3d_floorplan'].floorplan3DViewType} 
                                        onChange={(e) => updateActiveTabState({ floorplan3DViewType: e.target.value })} 
                                        className={`${selectCommonStyles} text-xs`}
                                    >
                                        {floorplan3DViewOptions.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Phong cách</label>
                                    <select 
                                        value={tabStates['3d_floorplan'].floorplan3DStyle} 
                                        onChange={(e) => updateActiveTabState({ floorplan3DStyle: e.target.value })} 
                                        className={`${selectCommonStyles} text-xs`}
                                    >
                                        {roomStyleOptions.map(opt => <option key={opt.value} value={opt.label}>{opt.label}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Ánh sáng</label>
                                    <select 
                                        value={tabStates['3d_floorplan'].floorplan3DLighting} 
                                        onChange={(e) => updateActiveTabState({ floorplan3DLighting: e.target.value })} 
                                        className={`${selectCommonStyles} text-xs`}
                                    >
                                        {floorplan3DLightingOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                    </select>
                                </div>
                            </div>
                            
                            <button
                                onClick={handleAnalyze3DFloorplan}
                                disabled={tabStates['3d_floorplan'].isAnalyzing3DFloorplan || !tabStates['3d_floorplan'].sourceImage}
                                className="w-full bg-[var(--bg-surface-3)] hover:bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-semibold py-2 px-4 rounded transition-colors text-xs flex items-center justify-center gap-2 border border-[var(--border-interactive)] disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {tabStates['3d_floorplan'].isAnalyzing3DFloorplan ? (
                                    <>
                                        <div className="animate-spin rounded-full h-3 w-3 border-2 border-b-0 border-[var(--text-primary)]"></div>
                                        Đang phân tích...
                                    </>
                                ) : (
                                    <>
                                        <Icon name="sparkles" className="w-4 h-4 text-amber-400" />
                                        Phân Tích & Hoàn Thiện Prompt
                                    </>
                                )}
                            </button>

                            <textarea 
                                value={floorplan3DPrompt} 
                                onChange={(e) => setFloorplan3DPrompt(e.target.value)} 
                                className="w-full bg-[var(--bg-surface-3)] p-2 rounded-md h-40 resize-none text-sm focus:ring-2 focus:ring-[var(--ring-focus)] focus:outline-none custom-scrollbar" 
                                placeholder="Bấm phân tích để tạo prompt..."
                            />
                            {renderOptionsUI}
                            <button onClick={() => handleGeneration(floorplan3DPrompt, '3d_floorplan', false)} disabled={isBusy || !tabStates['3d_floorplan'].sourceImage} className="w-full bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] text-[var(--text-interactive)] font-bold py-3 px-4 rounded transition-colors flex items-center justify-center gap-2 disabled:bg-[var(--bg-disabled)] disabled:cursor-not-allowed">
                              <Icon name="sparkles" className="w-5 h-5" /> Tạo Ảnh 3D Floorplan
                            </button>
                        </div>
                    </Section>
                  </div>
                  <div className="xl:col-span-3 flex flex-col gap-6">
                    <ResultDisplay sourceImage={tabStates['3d_floorplan'].sourceImage} images={tabStates['3d_floorplan'].generatedImages} isLoading={isLoading} onUpscale={handleUpscale} upscalingIndex={upscalingIndex} onEditRequest={handleEditRequest} selectedImageIndex={tabStates['3d_floorplan'].selectedImageIndex} onSelectImageIndex={(idx) => setTabStates(p => ({...p, '3d_floorplan': {...p['3d_floorplan'], selectedImageIndex: idx}}))} onChangeAngle={handleChangeAngle} onFullscreen={handleFullscreen} onCreateVideoRequest={handleCreateVideoRequest} onAdjustRequest={setImageToAdjust} />
                    <HistoryPanel title="Lịch Sử 3D Floorplan" history={floorplan3DHistory} onClear={() => clearRenderHistory('3d_floorplan')} onSelect={(item) => handleSelectRenderHistoryItem(item, '3d_floorplan')} emptyText="Chưa có lịch sử 3D floorplan."/>
                  </div>
                </div>
              </div>

              {/* Masterplan Tab Content */}
              <div className={activeRenderType === 'masterplan' ? 'fade-in-up' : 'hidden'}>
                <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
                  <div className="xl:col-span-1 flex flex-col gap-6">
                    <Section title="1. Tải Lên Masterplan">
                      <ImageUpload sourceImage={tabStates.masterplan.sourceImage} onImageUpload={(img) => setTabStates(p => ({...p, masterplan: {...p.masterplan, sourceImage: img, referenceImage: null}}))} onRemove={() => setTabStates(p => ({...p, masterplan: {...p.masterplan, sourceImage: null, referenceImage: null}}))} />
                    </Section>
                    <Section title="2. Mô Tả & Tùy Chọn">
                        <div className="space-y-4">
                            <ReferenceImageUpload image={tabStates.masterplan.referenceImage} onUpload={(img) => setTabStates(p => ({...p, masterplan: {...p.masterplan, referenceImage: img}}))} onRemove={() => setTabStates(p => ({...p, masterplan: {...p.masterplan, referenceImage: null}}))} />
                            <div className="mb-3">
                                <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Style ảnh</label>
                                <select 
                                    value={renderStyle} 
                                    onChange={(e) => setRenderStyle(e.target.value)} 
                                    className={`${selectCommonStyles} text-xs`}
                                    style={{backgroundImage: 'var(--select-arrow-svg)', backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.2em 1.2em'}}
                                >
                                    <option value="Ảnh chụp thực tế công trình">Ảnh chụp thực tế công trình</option>
                                    <option value="Ảnh render Vray">Ảnh render Vray</option>
                                </select>
                            </div>
                            
                            <button
                                onClick={handleAnalyzeMasterplan}
                                disabled={tabStates.masterplan.isAnalyzingMasterplan || !tabStates.masterplan.sourceImage}
                                className="w-full bg-[var(--bg-surface-3)] hover:bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-semibold py-2 px-4 rounded transition-colors text-xs flex items-center justify-center gap-2 border border-[var(--border-interactive)] disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {tabStates.masterplan.isAnalyzingMasterplan ? (
                                    <>
                                        <div className="animate-spin rounded-full h-3 w-3 border-2 border-b-0 border-[var(--text-primary)]"></div>
                                        Đang phân tích...
                                    </>
                                ) : (
                                    <>
                                        <Icon name="sparkles" className="w-4 h-4 text-amber-400" />
                                        Phân Tích & Hoàn Thiện Prompt
                                    </>
                                )}
                            </button>

                            <textarea value={masterplanPrompt} onChange={(e) => setMasterplanPrompt(e.target.value)} className="w-full bg-[var(--bg-surface-3)] p-2 rounded-md h-32 resize-none text-sm focus:ring-2 focus:ring-[var(--ring-focus)] focus:outline-none" placeholder="Mô tả chi tiết phân khu, công trình, cảnh quan..."/>
                            
                            <div className="grid grid-cols-2 gap-3">
                              <div className="col-span-2">
                                  <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Bối cảnh</label>
                                  <select onChange={(e) => setExteriorContext(e.target.value)} value={exteriorContext} className={`${selectCommonStyles} pr-8 text-xs`} style={{backgroundImage: 'var(--select-arrow-svg)', backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.2em 1.2em'}}>
                                      <option value="">Chọn bối cảnh...</option>
                                      {exteriorContextOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                  </select>
                              </div>
                              <div>
                                  <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Ánh sáng</label>
                                  <select onChange={(e) => setExteriorLighting(e.target.value)} value={exteriorLighting} className={`${selectCommonStyles} pr-8 text-xs`} style={{backgroundImage: 'var(--select-arrow-svg)', backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.2em 1.2em'}}>
                                      <option value="">Chọn ánh sáng...</option>
                                      {exteriorLightingOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                  </select>
                              </div>
                              <div>
                                  <label className="block text-sm font-medium text-[var(--text-secondary)] mb-1">Tone màu</label>
                                  <select onChange={(e) => setExteriorTone(e.target.value)} value={exteriorTone} className={`${selectCommonStyles} pr-8 text-xs`} style={{backgroundImage: 'var(--select-arrow-svg)', backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.2em 1.2em'}}>
                                      <option value="">Chọn tone...</option>
                                      {exteriorToneOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                  </select>
                              </div>
                            </div>

                            {renderOptionsUI}
                            <button onClick={() => handleGeneration(masterplanPrompt + (exteriorContext ? `, ${exteriorContext}` : '') + (exteriorLighting ? `, ${exteriorLighting}` : '') + (exteriorTone ? `, ${exteriorTone}` : ''), 'masterplan', false)} disabled={isBusy || !tabStates.masterplan.sourceImage} className="w-full bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] text-[var(--text-interactive)] font-bold py-3 px-4 rounded transition-colors flex items-center justify-center gap-2 disabled:bg-[var(--bg-disabled)] disabled:cursor-not-allowed">
                              <Icon name="sparkles" className="w-5 h-5" /> Tạo Phối Cảnh Tổng Thể
                            </button>
                        </div>
                    </Section>
                    <div ref={angleSectionRef}>
                      <Section title="3. Đổi Góc Chụp">
                        <div className="space-y-3">
                            <textarea value={anglePrompt} onChange={(e) => setAnglePrompt(e.target.value)} placeholder="Ví dụ: Góc chụp từ dưới lên (low angle)..." className="w-full bg-[var(--bg-surface-3)] p-2 rounded-md h-20 resize-none text-sm focus:ring-2 focus:ring-[var(--ring-focus)] focus:outline-none" />
                            <select onChange={handleAnglePresetChange} value="" className={`${selectCommonStyles} text-xs`} style={{backgroundImage: 'var(--select-arrow-svg)', backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.2em 1.2em', paddingRight: '2rem'}}>
                              <option value="" disabled>Hoặc chọn một góc chụp có sẵn</option>
                              {angleOptions.map(option => <option key={option.value} value={option.label}>{option.label}</option>)}
                            </select>
                            <button onClick={() => handleGeneration(anglePrompt, 'masterplan', true)} disabled={isBusy || !tabStates.masterplan.sourceImage} className="w-full bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] text-[var(--text-interactive)] font-bold py-3 px-4 rounded transition-colors flex items-center justify-center gap-2 disabled:bg-[var(--bg-disabled)] disabled:cursor-not-allowed">
                              <Icon name="sparkles" className="w-5 h-5" /> Tạo Góc Chụp Mới
                            </button>
                        </div>
                      </Section>
                    </div>
                  </div>
                  <div className="xl:col-span-3 flex flex-col gap-6">
                    <ResultDisplay sourceImage={tabStates.masterplan.sourceImage} images={tabStates.masterplan.generatedImages} isLoading={isLoading} onUpscale={handleUpscale} upscalingIndex={upscalingIndex} onEditRequest={handleEditRequest} selectedImageIndex={tabStates.masterplan.selectedImageIndex} onSelectImageIndex={(idx) => setTabStates(p => ({...p, masterplan: {...p.masterplan, selectedImageIndex: idx}}))} onChangeAngle={handleChangeAngle} onFullscreen={handleFullscreen} onCreateVideoRequest={handleCreateVideoRequest} onAdjustRequest={setImageToAdjust} showChangeAngleButton={true} />
                    <HistoryPanel title="Lịch Sử Masterplan 3D" history={masterplanHistory} onClear={() => clearRenderHistory('masterplan')} onSelect={(item) => handleSelectRenderHistoryItem(item, 'masterplan')} emptyText="Chưa có lịch sử masterplan."/>
                  </div>
                </div>
              </div>
            </div>
            
            <div className={activeTab === 'improve_render' ? 'fade-in-up' : 'hidden'}>
              <div className="grid grid-cols-1 gap-6">
                <div className="w-full">
                  <ImproveRenderTab
                    state={improveRenderState}
                    setState={setImproveRenderState}
                    modelConfig={modelConfig}
                    onAdjustRequest={setImageToAdjust}
                  />
                </div>

                {/* Lịch sử nằm ngay dưới phần Render Lại Với Prompt Tùy Chỉnh (bên trong ImproveRenderTab) */}
                <div className="w-full">
                  <HistoryPanel
                    title="Lịch Sử Cải Thiện Render"
                    history={improveRenderHistory}
                    onClear={clearImproveRenderHistory}
                    onSelect={handleSelectImproveRenderHistoryItem}
                    emptyText="Chưa có lịch sử cải thiện render."
                  />
                </div>
              </div>
            </div>


            <div className={activeTab === "upscale" ? "" : "hidden"}>
              <div className="grid grid-cols-1 gap-6">
                <div className="w-full">
                  <UpscaleTab state={upscaleState} setState={setUpscaleState} />
                </div>

                <div className="w-full">
                  <HistoryPanel
                    title="Lịch Sử Upscale"
                    history={upscaleHistory}
                    onClear={() => {
                      if (window.confirm("Bạn có chắc muốn xóa toàn bộ lịch sử Upscale?")) setUpscaleHistory([]);
                    }}
                    onSelect={(item) => setFullscreenState({ images: item.images, startIndex: 0 })}
                    emptyText="Chưa có lịch sử Upscale."
                  />
                </div>
              </div>
            </div>


            <div className={activeTab === "perspective_sync" ? "" : "hidden"}>
              <div className="grid grid-cols-1 gap-6">
                <div className="w-full">
                  <div className="mb-6 flex justify-center items-center gap-2 p-1.5 bg-[var(--bg-surface-2)]/50 rounded-full w-max mx-auto overflow-x-auto">
                    <button
                      onClick={() => setActiveSyncType("architectural")}
                      className={`px-5 py-2 text-sm font-semibold rounded-full transition-colors flex items-center gap-2 flex-shrink-0 ${
                        activeSyncType === "architectural"
                          ? "bg-[var(--bg-surface-3)] text-[var(--text-primary)]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <Icon name="viewfinder" className="w-5 h-5" /> Đồng Bộ Công Trình
                    </button>

                    <button
                      onClick={() => setActiveSyncType("character")}
                      className={`px-5 py-2 text-sm font-semibold rounded-full transition-colors flex items-center gap-2 flex-shrink-0 ${
                        activeSyncType === "character"
                          ? "bg-[var(--bg-surface-3)] text-[var(--text-primary)]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <Icon name="users" className="w-5 h-5" /> Đồng Bộ Nhân Vật
                    </button>
                  </div>

                  {activeSyncType === "architectural" && (
                    <PerspectiveSyncUtility
                      state={perspectiveSyncState}
                      setState={setPerspectiveSyncState}
                      onGenerationComplete={(prompt, images) => handleSyncGenerationComplete({ prompt, images })}
                      modelConfig={modelConfig}
                      onAdjustRequest={setImageToAdjust}
                    />
                  )}

                  {activeSyncType === "character" && (
                    <CharacterSyncUtility
                      onGenerationComplete={(prompt, images) => handleSyncGenerationComplete({ prompt, images })}
                      state={utilitiesState.characterSync}
                      setState={(update) =>
                        setUtilitiesState((prev) => ({
                          ...prev,
                          characterSync: { ...prev.characterSync, ...update },
                        }))
                      }
                      modelConfig={modelConfig}
                    />
                  )}
                </div>

                <div className="w-full">
                  <HistoryPanel
                    title="Lịch Sử Đồng Bộ"
                    history={syncHistory}
                    onClear={clearSyncHistory}
                    onSelect={(item) => setFullscreenState({ images: item.images, startIndex: 0 })}
                    emptyText="Chưa có lịch sử đồng bộ."
                  />
                </div>
              </div>
            </div>



            <div className={activeTab === 'edit' ? 'fade-in-up' : 'hidden'}>
              <div className="grid grid-cols-1 gap-6">

              <div className="mb-6 flex justify-center items-center gap-2 p-1.5 bg-[var(--bg-surface-2)]/50 rounded-full w-max mx-auto overflow-x-auto">
                  <button onClick={() => setActiveEditType('add_remove')} className={`px-5 py-2 text-sm font-semibold rounded-full transition-colors flex items-center gap-2 flex-shrink-0 ${activeEditType === 'add_remove' ? 'bg-[var(--bg-surface-3)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                      <Icon name="brush" className="w-5 h-5" /> Sửa Tổng Thể
                  </button>
                  <button onClick={() => setActiveEditType('crop_to_edit')} className={`px-5 py-2 text-sm font-semibold rounded-full transition-colors flex items-center gap-2 flex-shrink-0 ${activeEditType === 'crop_to_edit' ? 'bg-[var(--bg-surface-3)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                      <Icon name="cursor-arrow-rays" className="w-5 h-5" /> Crop để sửa
                  </button>
                  <button onClick={() => setActiveEditType('replace_model')} className={`px-5 py-2 text-sm font-semibold rounded-full transition-colors flex items-center gap-2 flex-shrink-0 ${activeEditType === 'replace_model' ? 'bg-[var(--bg-surface-3)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                      <Icon name="cube" className="w-5 h-5" /> Thay Thế Model
                  </button>
                  <button onClick={() => setActiveEditType('add_object')} className={`px-5 py-2 text-sm font-semibold rounded-full transition-colors flex items-center gap-2 flex-shrink-0 ${activeEditType === 'add_object' ? 'bg-[var(--bg-surface-3)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                      <Icon name="users" className="w-5 h-5" /> Thêm Đối Tượng
                  </button>
                  <button onClick={() => setActiveEditType('change_material')} className={`px-5 py-2 text-sm font-semibold rounded-full transition-colors flex items-center gap-2 flex-shrink-0 ${activeEditType === 'change_material' ? 'bg-[var(--bg-surface-3)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                      <Icon name="arrows-right-left" className="w-5 h-5" /> Đổi Vật Liệu
                  </button>
                  <button onClick={() => setActiveEditType('note_edit')} className={`px-5 py-2 text-sm font-semibold rounded-full transition-colors flex items-center gap-2 flex-shrink-0 ${activeEditType === 'note_edit' ? 'bg-[var(--bg-surface-3)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                      <Icon name="pencil" className="w-5 h-5" /> Ghi Chú
                  </button>
              </div>

              <QuickTransferBar 
                  activeType={activeEditType} 
                  currentImage={getCurrentEditImage()} 
                  onTransfer={handleQuickTransfer} 
              />

                      <div className={activeEditType === 'add_remove' ? 'fade-in-up' : 'hidden'}>
                <div className="w-full">
                  <ImageEditor 
                    state={imageEditorState}
                    setState={setImageEditorState}
                    onEditComplete={handleEditComplete}
                    onCreateVideoRequest={handleCreateVideoRequest}
                    modelConfig={modelConfig}
                    onAdjustRequest={setImageToAdjust}
                  />
                </div>
              </div>


                          <div className={activeEditType === 'crop_to_edit' ? 'fade-in-up' : 'hidden'}>
                <div className="w-full">
                  <CropToEditTab 
                    state={cropToEditState}
                    setState={setCropToEditState}
                    onGenerationComplete={(prompt, img) => {
                      const newHistoryItem: EditHistoryItem = { 
                        id: Date.now(), 
                        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }), 
                        sourceImage: cropToEditState.sourceImage!, 
                        maskImage: cropToEditState.sourceImage!,
                        prompt, 
                        resultImage: img 
                      };
                      setEditHistory(prev => [newHistoryItem, ...prev]);
                    }}
                    onCreateVideoRequest={handleCreateVideoRequest}
                    modelConfig={modelConfig}
                    onAdjustRequest={setImageToAdjust}
                  />
                </div>
              </div>


          <div className={activeEditType === 'replace_model' ? 'fade-in-up' : 'hidden'}>
            <div className="w-full">
              <ReplaceModelTab 
                state={replaceModelState}
                setState={setReplaceModelState}
                onGenerationComplete={handleReplaceModelGenerationComplete}
                modelConfig={modelConfig}
                onAdjustRequest={setImageToAdjust}
              />
            </div>
          </div>


              <div className={activeEditType === 'add_object' ? 'fade-in-up' : 'hidden'}>
                <div className="w-full">
                  <AddObjectTab 
                    state={addObjectState}
                    setState={setAddObjectState}
                    onGenerationComplete={(prompt, imgs) => {
                      const newHistoryItem: EditHistoryItem = { 
                        id: Date.now(), 
                        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }), 
                        sourceImage: addObjectState.sourceImage!, 
                        maskImage: addObjectState.sourceImage!,
                        prompt, 
                        resultImage: imgs[0]
                      };
                      setEditHistory(prev => [newHistoryItem, ...prev]);
                    }}
                    modelConfig={modelConfig}
                    onAdjustRequest={setImageToAdjust}
                    onCreateVideoRequest={handleCreateVideoRequest}
                  />
                </div>
              </div>


              <div className={activeEditType === 'change_material' ? 'fade-in-up' : 'hidden'}>
                <div className="w-full">
                  <ChangeMaterialTab 
                    state={changeMaterialState}
                    setState={setChangeMaterialState}
                    onGenerationComplete={handleChangeMaterialGenerationComplete}
                    modelConfig={modelConfig}
                    onAdjustRequest={setImageToAdjust}
                  />
                </div>
              </div>


          <div className={activeEditType === 'note_edit' ? 'fade-in-up' : 'hidden'}>
            <div className="w-full">
              <NoteEditTab 
                state={noteEditState}
                setState={setNoteEditState}
                onGenerationComplete={(prompt, img) => {
                  const newHistoryItem: EditHistoryItem = { 
                    id: Date.now(),
                    timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
                    sourceImage: noteEditState.sourceImage!,
                    maskImage: noteEditState.sourceImage!,
                    prompt,
                    resultImage: img
                  };
                  setEditHistory(prev => [newHistoryItem, ...prev]);
                }}
                modelConfig={modelConfig}
                onAdjustRequest={setImageToAdjust}
              />
            </div>
          </div>
          <div className="w-full">
            <EditHistoryPanel
              history={editHistory}
              onClear={clearEditHistory}
              onSelect={handleSelectEditHistoryItem}
            />
          </div>
              </div>     
            </div>
            
            <div className={activeTab === 'canvas' ? 'fade-in-up' : 'hidden'}>
                <CanvasTab state={canvasState} setState={setCanvasState} modelConfig={modelConfig} />
            </div>

            <div className={activeTab === 'utilities' ? 'fade-in-up' : 'hidden'}>
              <UtilitiesTab 
                state={utilitiesState}
                setState={setUtilitiesState}
                onEditRequest={handleEditRequest}
                onStartNewRenderFlow={handleStartNewRenderFlow}
                history={utilitiesHistory}
                onClearHistory={clearUtilitiesHistory}
                onGenerationComplete={(prompt, images) => handleUtilitiesGenerationComplete({ prompt, images })}
                initialUtility={initialUtility}
                setInitialUtility={setInitialUtility}
                modelConfig={modelConfig}
                onAdjustRequest={setImageToAdjust}
                mergeFurnitureState={mergeFurnitureState}
                setMergeFurnitureState={setMergeFurnitureState}
                onMergeFurnitureGenerationComplete={handleMergeFurnitureGenerationComplete}
              />
            </div>
          </main>
        </div>
        
        {upscaledImageForModal && (
          <UpscaleModal imageUrl={upscaledImageForModal} onClose={() => setUpscaledImageForModal(null)} />
        )}
        {fullscreenState && (
          <ImageViewerModal images={fullscreenState.images} startIndex={fullscreenState.startIndex} onClose={() => setFullscreenState(null)} />
        )}
        {imageToAdjust && (
            <ImageAdjustmentModal imageUrl={imageToAdjust} onClose={() => setImageToAdjust(null)} />
        )}
      </div>
    }
  </>
  );
}
